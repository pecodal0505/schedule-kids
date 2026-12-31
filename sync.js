/* ============================================================
   아이들 일정 · 비스킷 — 가족 클라우드 동기화 (sync.js)
   ------------------------------------------------------------
   · 의존성 없음. Supabase REST(/rest/v1/app_kv) 만 사용합니다.
   · 동기화 대상: localStorage 키 중 'kidschk_*', 'bj_*', 'bs_*', 'bt_*' 만.
   · config.js 의 supabaseUrl / supabaseAnonKey / familyId 가 모두 비어 있으면
     "로컬 전용 모드" 로 조용히 동작합니다 (네트워크 요청 0회).
   · 충돌 규칙: 키 단위 last-write-wins (updated_at).
     삭제는 value = null 인 "무덤" 행으로 전파합니다.
   · 앱이 로드될 때 기본값을 localStorage 에 쓰지 않습니다.
     (사용자가 무언가 바꿨을 때만 이 모듈의 meta 키를 기록)
   · 앱 쪽 연결 고리:
       - kids app.js  : store.set / store.del → PWASync.localWrite(key)
       - game.js      : write() → PWASync.localWrite(key)
       - 원격 변경 수신: window 'pwasync:changed' 이벤트 → 화면 다시 그리기
   ============================================================ */
(function (global) {
  'use strict';

  var CFG = global.PWA_CONFIG || {};
  var PREFIXES = ['kidschk_', 'bj_', 'bs_', 'bt_'];
  var META_KEY = 'pwasync_meta_v1';     // 이 기기에서 마지막으로 쓴 시각(ms) 맵 — 동기화하지 않음
  var PIN_KEY = 'pwasync_pin';          // 가족 PIN (requirePin=true 일 때만, 이 기기에 저장)
  var UNLOCK_KEY = 'pwasync_unlocked';  // 세션 잠금 해제 표시
  var TABLE = CFG.syncTable || 'app_kv';
  var SUPABASE_URL = String(CFG.supabaseUrl || '').replace(/\/+$/, '');
  var configured = !!(SUPABASE_URL && CFG.supabaseAnonKey && CFG.familyId);
  var API = configured ? SUPABASE_URL + '/rest/v1/' + TABLE : '';
  var POLL_MS = Math.max(10000, Number(CFG.pollMs) || 25000);
  var PUSH_DEBOUNCE = Math.max(100, Number(CFG.pushDebounceMs) || 700);
  var TIMEOUT_MS = 12000;

  /* ---------- 저장소 접근 (원본 메서드만 사용) ---------- */
  function rawGet(k) { try { return global.localStorage.getItem(k); } catch (e) { return null; } }
  function rawSet(k, v) { try { global.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function rawDel(k) { try { global.localStorage.removeItem(k); return true; } catch (e) { return false; } }

  function isTracked(k) {
    if (typeof k !== 'string') return false;
    for (var i = 0; i < PREFIXES.length; i++) if (k.indexOf(PREFIXES[i]) === 0) return true;
    return false;
  }
  function allLocalTrackedKeys() {
    var out = [];
    try {
      for (var i = 0; i < global.localStorage.length; i++) {
        var k = global.localStorage.key(i);
        if (k && isTracked(k)) out.push(k);
      }
    } catch (e) {}
    return out;
  }

  /* ---------- 상태 ---------- */
  var meta = loadMeta();        // { key: ts(ms) } — 0/없음이면 "설정 전부터 있던 값"
  var remoteTs = {};            // { key: ts(ms) } — 서버에서 마지막으로 본 updated_at
  var pending = {};             // { key: true } — 곧 올려야 할 키
  var applying = false;         // 원격 값을 로컬에 쓰는 중(재전송 방지)
  var pulling = false;
  var pushing = false;
  var pullPromise = null;
  var pushTimer = null;
  var pollTimer = null;
  var started = false;
  var status = 'idle';
  var lastSyncAt = 0;
  var lastError = '';
  var badge = null;
  var readyResolve = null;
  var readyPromise = new Promise(function (res) { readyResolve = res; });

  function loadMeta() {
    var raw = rawGet(META_KEY);
    if (!raw) return {};
    try {
      var o = JSON.parse(raw);
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function saveMeta() {
    if (!configured) return;
    try { rawSet(META_KEY, JSON.stringify(meta)); } catch (e) {}
  }

  /* ============================================================
     로컬 쓰기 알림 — 앱이 localStorage 를 바꿀 때 호출
     ============================================================ */
  function localWrite(key) {
    if (!configured || applying || !isTracked(key)) return;
    var ts = Date.now();
    if (meta[key] && meta[key] >= ts) ts = meta[key] + 1;   // 같은 키 연속 변경 시 단조 증가
    meta[key] = ts;
    saveMeta();
    pending[key] = true;
    setStatus('pending');
    schedulePush();
  }

  function schedulePush() {
    if (!configured) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushTimer = null;
      readyPromise.then(function () { pushNow(); });
    }, PUSH_DEBOUNCE);
  }

  /* ============================================================
     서버 통신
     ============================================================ */
  function authHeaders(extra) {
    var h = {
      'apikey': CFG.supabaseAnonKey,
      'Authorization': 'Bearer ' + CFG.supabaseAnonKey,
      'Accept': 'application/json'
    };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function fetchWithTimeout(url, opts) {
    if (typeof global.fetch !== 'function') return Promise.reject(new Error('fetch unavailable'));
    if (typeof global.AbortController !== 'function') return global.fetch(url, opts);
    var ctrl = new global.AbortController();
    var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, TIMEOUT_MS);
    opts.signal = ctrl.signal;
    return global.fetch(url, opts).then(function (res) {
      clearTimeout(timer); return res;
    }, function (err) {
      clearTimeout(timer); throw err;
    });
  }

  function pull() {
    if (!configured) return Promise.resolve(false);
    if (pulling) return pullPromise || Promise.resolve(false);
    pulling = true;
    setStatus('syncing');
    var url = API + '?family_id=eq.' + encodeURIComponent(String(CFG.familyId)) +
              '&select=key,value,updated_at';
    pullPromise = fetchWithTimeout(url, {
      method: 'GET', cache: 'no-store', headers: authHeaders()
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      pulling = false;
      var changed = applyRemote(Array.isArray(rows) ? rows : []);
      lastSyncAt = Date.now();
      lastError = '';
      if (changed.length) emitChanged(changed);
      var dirty = collectDirty();
      if (dirty.length) {
        dirty.forEach(function (k) { pending[k] = true; });
        if (pushing) return true;
        return pushNow().then(function () { return true; });
      }
      if (!pushing) setStatus('ok');
      return true;
    }).catch(function (err) {
      pulling = false;
      lastError = (err && err.message) ? err.message : String(err || 'network');
      setStatus(global.navigator && global.navigator.onLine === false ? 'offline' : 'error');
      return false;
    });
    return pullPromise;
  }

  /* 서버에서 받은 행을 로컬에 반영. 바뀐 키 목록을 돌려준다. */
  function applyRemote(rows) {
    var changed = [];
    var seen = {};
    var metaDirty = false;

    rows.forEach(function (row) {
      if (!row || typeof row.key !== 'string' || !isTracked(row.key)) return;
      var k = row.key;
      var rts = Date.parse(row.updated_at);
      if (!isFinite(rts)) rts = 0;
      seen[k] = true;
      remoteTs[k] = rts;
      var lts = meta[k] || 0;
      if (rts > lts) {
        var cur = rawGet(k);
        var isTomb = (row.value === null || row.value === undefined);
        applying = true;
        try {
          if (isTomb) {
            if (cur !== null) { rawDel(k); changed.push(k); }
          } else {
            var val = String(row.value);
            if (cur !== val) { rawSet(k, val); changed.push(k); }
          }
        } finally { applying = false; }
        if (isTomb) { delete meta[k]; } else { meta[k] = rts; }
        metaDirty = true;
      }
    });

    /* 설정 전부터 이 기기에만 있던 값 → 메타가 없으면 한 번 올리도록 표시 */
    var now = Date.now();
    allLocalTrackedKeys().forEach(function (k) {
      if (meta[k] === undefined && !seen[k]) {
        meta[k] = now;
        pending[k] = true;
        metaDirty = true;
      }
    });

    if (metaDirty) saveMeta();
    return changed;
  }

  function collectDirty() {
    var keys = {};
    allLocalTrackedKeys().forEach(function (k) { keys[k] = true; });
    Object.keys(meta).forEach(function (k) { if (isTracked(k)) keys[k] = true; });
    Object.keys(pending).forEach(function (k) { if (isTracked(k)) keys[k] = true; });
    var out = [];
    Object.keys(keys).forEach(function (k) {
      var lts = meta[k] || 0;
      var rts = remoteTs[k] || 0;
      if (lts > 0 && lts > rts) out.push(k);
    });
    return out;
  }

  function pushNow() {
    if (!configured) return Promise.resolve(false);
    if (pushing) return Promise.resolve(false);
    var keys = collectDirty().filter(function (k) { return meta[k] && meta[k] > (remoteTs[k] || 0); });
    if (!keys.length) {
      if (collectDirty().length === 0) { setStatus('ok'); }
      return Promise.resolve(true);
    }
    pushing = true;
    setStatus('syncing');
    var sent = {};
    var rows = keys.map(function (k) {
      var ts = meta[k];
      sent[k] = ts;
      var v = rawGet(k);
      return {
        family_id: String(CFG.familyId),
        key: k,
        value: (v === null ? null : v),
        updated_at: new Date(ts).toISOString()
      };
    });
    var url = API + '?on_conflict=family_id,key';
    return fetchWithTimeout(url, {
      method: 'POST',
      cache: 'no-store',
      headers: authHeaders({
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      }),
      body: JSON.stringify(rows)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      pushing = false;
      keys.forEach(function (k) {
        if (meta[k] === sent[k]) {
          remoteTs[k] = sent[k];
          delete pending[k];
          if (rawGet(k) === null) delete meta[k];  // 무덤이 서버에 올라갔으면 정리
        }
      });
      saveMeta();
      lastSyncAt = Date.now();
      lastError = '';
      var again = collectDirty().filter(function (k) { return meta[k] && meta[k] > (remoteTs[k] || 0); });
      if (again.length) {
        again.forEach(function (k) { pending[k] = true; });
        pushing = false;
        return pushNow();
      }
      setStatus('ok');
      return true;
    }).catch(function (err) {
      pushing = false;
      lastError = (err && err.message) ? err.message : String(err || 'network');
      setStatus(global.navigator && global.navigator.onLine === false ? 'offline' : 'error');
      return false;
    });
  }

  function syncNow() {
    if (!configured) return Promise.resolve(false);
    return pull().then(function (ok) {
      var dirty = collectDirty();
      if (dirty.length) { dirty.forEach(function (k) { pending[k] = true; }); return pushNow(); }
      return ok;
    });
  }

  function emitChanged(keys) {
    try {
      var ev;
      if (typeof global.CustomEvent === 'function') {
        ev = new global.CustomEvent('pwasync:changed', { detail: { keys: keys } });
      } else if (global.document && global.document.createEvent) {
        ev = global.document.createEvent('CustomEvent');
        ev.initCustomEvent('pwasync:changed', false, false, { keys: keys });
      }
      if (ev) global.dispatchEvent(ev);
    } catch (e) {}
  }

  /* ============================================================
     동기화 상태 배지 (설정된 경우에만 표시)
     ============================================================ */
  var BADGE_TEXT = {
    ok: '동기화됨', syncing: '동기화 중', pending: '저장 중',
    offline: '오프라인', error: '동기화 오류'
  };

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('pwa-sync-style')) return;
    var st = document.createElement('style');
    st.id = 'pwa-sync-style';
    st.textContent =
      '.pwa-sync-badge{position:fixed;left:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);z-index:60;' +
        'display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid rgba(19,60,60,.12);' +
        'border-radius:999px;background:rgba(255,255,255,.88);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
        'font:600 11px/1 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard Variable",sans-serif;color:#33494a;' +
        'box-shadow:0 1px 4px rgba(19,60,60,.08);cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent;}' +
      '.pwa-sync-badge .dot{width:7px;height:7px;border-radius:50%;background:#9aa5a2;flex:0 0 auto;}' +
      '.pwa-sync-badge[data-state="ok"] .dot{background:#22a06b;}' +
      '.pwa-sync-badge[data-state="syncing"] .dot,.pwa-sync-badge[data-state="pending"] .dot{background:#f0a12b;animation:pwaSyncPulse 1s ease-in-out infinite;}' +
      '.pwa-sync-badge[data-state="error"] .dot{background:#d94a31;}' +
      '.pwa-sync-badge[data-state="offline"] .dot{background:#9aa5a2;}' +
      '@keyframes pwaSyncPulse{0%,100%{opacity:1}50%{opacity:.3}}' +
      'html[data-pwa-surface="game"] .pwa-sync-badge{left:8px;bottom:calc(env(safe-area-inset-bottom,0px) + 6px);' +
        'opacity:.5;pointer-events:none;padding:4px 8px;font-size:10px;}' +
      /* 가족 PIN 잠금 화면 */
      'html.pwa-pinned,html.pwa-pinned body{overflow:hidden!important;}' +
      '#pwa-pin-gate{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;' +
        'background:linear-gradient(180deg,#fff6e6 0%,#ffe3c0 100%);' +
        '-webkit-user-select:none;user-select:none;padding:calc(env(safe-area-inset-top,0px) + 16px) 16px calc(env(safe-area-inset-bottom,0px) + 16px);}' +
      '.pwa-pin-card{width:100%;max-width:340px;text-align:center;font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;color:#3b2414;}' +
      '.pwa-pin-paw{font-size:40px;line-height:1;margin-bottom:6px;}' +
      '.pwa-pin-card h1{font-size:22px;font-weight:800;margin:0 0 4px;letter-spacing:-.4px;}' +
      '.pwa-pin-card p{margin:0 0 14px;font-size:14px;font-weight:600;color:#8a6a4c;}' +
      '.pwa-pin-dots{display:flex;justify-content:center;gap:12px;margin:0 0 18px;height:18px;}' +
      '.pwa-pin-dots i{width:16px;height:16px;border-radius:50%;background:#f3d6b0;box-shadow:inset 0 0 0 2px #d9b07c;}' +
      '.pwa-pin-dots i.on{background:#eb5a41;box-shadow:inset 0 0 0 2px #c9473a;}' +
      '.pwa-pin-dots.shake{animation:pwaPinShake .32s ease;}' +
      '.pwa-pin-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}' +
      '.pwa-pin-keys button{height:64px;border-radius:18px;background:#fff;border:1px solid #f0d9b8;' +
        'font-size:24px;font-weight:800;color:#3b2414;box-shadow:0 2px 0 #e9cda6;}' +
      '.pwa-pin-keys button:active{transform:translateY(2px);box-shadow:none;background:#fff1dc;}' +
      '.pwa-pin-keys .sp{visibility:hidden;}' +
      '.pwa-pin-msg{min-height:20px;margin-top:12px;font-size:13px;font-weight:700;color:#c9473a;}' +
      '@keyframes pwaPinShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}';
    (document.head || document.documentElement).appendChild(st);
  }

  function ensureBadge() {
    if (!configured || badge || typeof document === 'undefined' || !document.body) return;
    injectStyle();
    badge = document.createElement('button');
    badge.type = 'button';
    badge.id = 'pwa-sync-badge';
    badge.className = 'pwa-sync-badge';
    badge.setAttribute('aria-live', 'polite');
    badge.setAttribute('aria-label', '가족 동기화 상태');
    badge.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="txt"></span>';
    badge.addEventListener('click', function () { syncNow(); });
    document.body.appendChild(badge);
    renderBadge();
  }

  function renderBadge() {
    if (!badge) return;
    if (status === 'idle' || !BADGE_TEXT[status]) { badge.style.display = 'none'; return; }
    badge.style.display = '';
    badge.setAttribute('data-state', status);
    var txt = badge.querySelector('.txt');
    if (txt) txt.textContent = BADGE_TEXT[status];
    var tip = '가족 동기화 · 누르면 지금 다시 확인';
    if (lastSyncAt && status === 'ok') {
      try { tip = '마지막 동기화 ' + new Date(lastSyncAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) + ' · 누르면 다시 확인'; } catch (e) {}
    }
    if (lastError && (status === 'error' || status === 'offline')) tip = '동기화 오류: ' + lastError;
    badge.setAttribute('title', tip);
  }

  function setStatus(next) {
    status = next;
    renderBadge();
  }

  /* ============================================================
     가족 PIN 잠금 (config.js: requirePin === true 일 때만)
     - 기본값 false → 아무것도 하지 않음 (로컬 테스트를 막지 않음)
     - familyPin 이 비어 있으면 처음 한 번 4자리를 정해 이 기기 localStorage 에 저장
     ============================================================ */
  function pinStorageAvailable() {
    try { global.sessionStorage.setItem('pwasync_t', '1'); global.sessionStorage.removeItem('pwasync_t'); return true; } catch (e) { return false; }
  }

  function initPinGate() {
    if (!CFG.requirePin || typeof document === 'undefined' || !document.body) return;
    injectStyle();
    var expected = CFG.familyPin ? String(CFG.familyPin) : (rawGet(PIN_KEY) || '');
    var unlocked = false;
    try { unlocked = global.sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch (e) {}
    if (unlocked && expected) return;

    var mode = expected ? 'verify' : 'set';
    var tempPin = '';
    var buf = '';

    document.documentElement.classList.add('pwa-pinned');
    var gate = document.createElement('div');
    gate.id = 'pwa-pin-gate';
    gate.innerHTML =
      '<div class="pwa-pin-card" role="dialog" aria-modal="true" aria-labelledby="pwa-pin-title">' +
        '<div class="pwa-pin-paw" aria-hidden="true">🐾</div>' +
        '<h1 id="pwa-pin-title">가족 PIN</h1>' +
        '<p id="pwa-pin-sub"></p>' +
        '<div class="pwa-pin-dots" id="pwa-pin-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<div class="pwa-pin-keys" id="pwa-pin-keys">' +
          '<button type="button" data-pin="1">1</button><button type="button" data-pin="2">2</button><button type="button" data-pin="3">3</button>' +
          '<button type="button" data-pin="4">4</button><button type="button" data-pin="5">5</button><button type="button" data-pin="6">6</button>' +
          '<button type="button" data-pin="7">7</button><button type="button" data-pin="8">8</button><button type="button" data-pin="9">9</button>' +
          '<span class="sp" aria-hidden="true"></span><button type="button" data-pin="0">0</button>' +
          '<button type="button" data-pin="del" aria-label="한 글자 지우기">⌫</button>' +
        '</div>' +
        '<div class="pwa-pin-msg" id="pwa-pin-msg" role="alert"></div>' +
      '</div>';
    document.body.appendChild(gate);

    var subEl = gate.querySelector('#pwa-pin-sub');
    var msgEl = gate.querySelector('#pwa-pin-msg');
    var dotsEl = gate.querySelector('#pwa-pin-dots');
    var dots = dotsEl.querySelectorAll('i');

    function paint() {
      for (var i = 0; i < dots.length; i++) dots[i].className = (i < buf.length) ? 'on' : '';
    }
    function say(text, isHint) {
      msgEl.textContent = text || '';
      msgEl.style.color = isHint ? '#8a6a4c' : '#c9473a';
    }
    function setSubtitle() {
      if (mode === 'set') subEl.textContent = '가족 PIN 4자리를 새로 정해 주세요';
      else if (mode === 'confirm') subEl.textContent = '확인을 위해 한 번 더 눌러 주세요';
      else subEl.textContent = '4자리 숫자를 눌러 주세요';
    }
    function wrong(text) {
      say(text);
      buf = ''; paint();
      dotsEl.classList.remove('shake');
      void dotsEl.offsetWidth;
      dotsEl.classList.add('shake');
    }
    function unlock() {
      try { global.sessionStorage.setItem(UNLOCK_KEY, '1'); } catch (e) {}
      document.documentElement.classList.remove('pwa-pinned');
      if (gate.parentNode) gate.parentNode.removeChild(gate);
      try { global.dispatchEvent(new global.Event('pwasync:unlocked')); } catch (e) {}
    }
    gate.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-pin]') : null;
      if (!btn) return;
      var d = btn.getAttribute('data-pin');
      if (d === 'del') { buf = buf.slice(0, -1); paint(); return; }
      if (buf.length >= 4) return;
      buf += d; paint(); say('');
      if (buf.length < 4) return;
      if (mode === 'set') {
        tempPin = buf; buf = ''; mode = 'confirm'; paint();
        setSubtitle(); say('같은 숫자를 한 번 더 눌러 주세요', true);
      } else if (mode === 'confirm') {
        if (buf === tempPin) {
          rawSet(PIN_KEY, tempPin);
          expected = tempPin;
          unlock();
        } else {
          tempPin = ''; mode = 'set'; setSubtitle();
          wrong('서로 달라요. 처음부터 다시 정해 주세요');
        }
      } else {
        if (buf === expected) unlock();
        else wrong('PIN이 맞지 않아요');
      }
    });
    setSubtitle();
    paint();
  }

  /* ============================================================
     시작
     ============================================================ */
  function attachEvents() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') pull();
      });
    }
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('online', function () { pull(); });
      global.addEventListener('offline', function () { setStatus('offline'); });
      global.addEventListener('pageshow', function (ev) { if (ev && ev.persisted) pull(); });
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(function () {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') pull();
    }, POLL_MS);
  }

  function begin() {
    if (started) return;
    started = true;
    ensureBadge();
    attachEvents();
    setStatus('syncing');
    pull().then(function () {
      if (readyResolve) { readyResolve(); readyResolve = null; }
      startPolling();
    });
  }

  /* PIN 게이트는 동기화 설정과 무관하게 즉시 */
  if (typeof document !== 'undefined' && document.body) {
    initPinGate();
  } else if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initPinGate);
  }

  if (configured) {
    if (typeof document !== 'undefined' && document.readyState === 'complete') {
      setTimeout(begin, 0);
    } else if (typeof document !== 'undefined') {
      var onReady = function () { setTimeout(begin, 0); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
      else setTimeout(begin, 0);
    } else {
      setTimeout(begin, 0);
    }
  } else {
    readyResolve();
  }

  global.PWASync = {
    version: '1.0.0',
    configured: configured,
    localWrite: localWrite,
    pull: pull,
    push: pushNow,
    syncNow: syncNow,
    status: function () { return status; },
    lastSyncAt: function () { return lastSyncAt; }
  };
})(typeof window !== 'undefined' ? window : this);
