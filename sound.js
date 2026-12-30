/* 아이들 일정 앱 — 발음 재생: 로컬 mp3 스프라이트(audio.js)
  ① Web Audio API 우선: mp3 를 통째로 디코딩해 두고 샘플 단위로 잘라 재생
     — iOS <audio> seek + 즉시 play() 시 첫 음절이 잘리던 문제 해결
     — r[0] 앞 40ms 무음 프리롤 + 15ms 예약 여유 + 5ms 페이드로 시작 끊김·팝 제거
  ② 아직 디코딩 전이거나 Web Audio 실패 시 <audio> 폴백 (seeked 이벤트를 기다린 뒤 play)
  ③ 최종 폴백 speechSynthesis
  공개 API: window.Sound = { play, preload, speak, stop } */
(function () {
  'use strict';
  const CLIPS = window.AUDIO_CLIPS || {};
  const AudioCtor = window.AudioContext || window.webkitAudioContext || null;

  /* 재생 파라미터 — 실측(tmp/analyze_full.py): 120개 클립 모두 실제 발성(-40dB)이
     r[0] 보다 21~84ms 뒤에서 시작하고, r[0] 직전 최소 295ms 는 직전 클립과 겹치지 않는 무음.
     → r[0] 앞 40ms 를 프리롤로 당겨도 이전 클립 꼬리와 겹치지 않으며, 디코더 지연 차이도 흡수한다. */
  const START_AHEAD = 0.015; // BufferSource 예약 여유 15ms (출력 파이프라인 깨우기 끊김 방지)
  const LEAD_IN = 0.04;      // r[0] 앞 무음 프리롤 40ms
  const TAIL_PAD = 0.02;     // r[1] 뒤 여운 여유 20ms
  const FADE = 0.005;        // 페이드 인/아웃 5ms (팝 노이즈 방지)
  const MAX_ATTEMPTS = 2;    // 스프라이트당 fetch/decode 최대 시도 횟수

  const buffers = {};   // name -> AudioBuffer
  const loading = {};   // name -> Promise
  const attempts = {};  // name -> 시도 횟수
  const sprites = {};   // name -> <audio> (폴백용)
  let ctx = null;
  let current = null;   // 현재 재생 상태
  let seq = 0;

  /* ---------- iOS 오디오 세션 ---------- */
  function setPlaybackSession() {
    try {
      const s = navigator && navigator.audioSession;
      if (s && s.type !== 'playback') s.type = 'playback';
    } catch (e) {}
  }

  function getCtx() {
    if (ctx) return ctx;
    if (!AudioCtor) return null;
    try { ctx = new AudioCtor(); } catch (e) { ctx = null; }
    return ctx;
  }

  function isSuspended(c) {
    return !!c && (c.state === 'suspended' || c.state === 'interrupted');
  }

  function kickSilentBuffer(c) {
    try {
      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch (e) {}
  }

  function resumeCtx(c) {
    if (!c || !isSuspended(c)) return null;
    try {
      const p = c.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      return p;
    } catch (e) { return null; }
  }

  /* 첫 사용자 제스처에서 오디오 깨우기 (앱은 pointerdown 마다 preload 를 부르지만,
     여기서는 suspended/interrupted 복구까지 담당한다) */
  function onGesture() {
    setPlaybackSession();
    const c = getCtx();
    if (!c) return;
    if (isSuspended(c)) {
      kickSilentBuffer(c);
      resumeCtx(c);
    }
    Object.keys(CLIPS).forEach(function (k) {
      if (!buffers[k] && !loading[k]) ensureLoaded(k);
    });
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(function (t) {
      document.addEventListener(t, onGesture, { passive: true });
    });
  }
  setPlaybackSession();

  /* ---------- mp3 스프라이트 디코딩 ---------- */
  function decodeBuffer(c, ab) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      function ok(buf) { if (!settled) { settled = true; resolve(buf); } }
      function fail(err) { if (!settled) { settled = true; reject(err || new Error('decode failed')); } }
      try {
        const ret = c.decodeAudioData(ab, ok, fail);
        if (ret && typeof ret.then === 'function') ret.then(ok, fail);
      } catch (e) { fail(e); }
    });
  }

  function ensureLoaded(name) {
    if (buffers[name]) return Promise.resolve(buffers[name]);
    if (loading[name]) return loading[name];
    const def = CLIPS[name];
    const c = getCtx();
    if (!def || !c || typeof c.decodeAudioData !== 'function' || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }
    if ((attempts[name] || 0) >= MAX_ATTEMPTS) return Promise.resolve(null);
    attempts[name] = (attempts[name] || 0) + 1;

    let url = def.src;
    try { url = new URL(def.src, window.location.href).href; } catch (e) {}

    const p = fetch(url)
      .then(function (res) {
        if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
        return res.arrayBuffer();
      })
      .then(function (ab) {
        return decodeBuffer(c, ab).then(null, function (e) {
          const err = (e instanceof Error) ? e : new Error('decode failed');
          err.decode = true;
          throw err;
        });
      })
      .then(function (buf) {
        buffers[name] = buf;
        delete loading[name];
        return buf;
      })
      .catch(function (err) {
        delete loading[name];
        /* 네트워크 오류는 다음 기회에 다시 시도, 디코딩 실패만 횟수를 센다 */
        if (!err || !err.decode) attempts[name] = 0;
        return null;
      });
    loading[name] = p;
    return p;
  }

  /* ---------- speechSynthesis 폴백 ---------- */
  function speak(text, lang) {
    try {
      if (!('speechSynthesis' in window)) return false;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-US';
      u.rate = 0.95;
      const voices = (synth.getVoices && synth.getVoices()) || [];
      const want = (lang || 'en-US').toLowerCase();
      let v = voices.filter(function (x) { return x.lang && x.lang.toLowerCase().replace('_', '-') === want; })[0];
      if (!v) v = voices.filter(function (x) { return x.lang && x.lang.toLowerCase().indexOf(want.slice(0, 2)) === 0; })[0];
      if (v) u.voice = v;
      synth.speak(u);
      return true;
    } catch (e) { return false; }
  }

  function fallback(opts) {
    if (opts && opts.text && speak(opts.text, opts.lang)) {
      if (opts.onEnd) opts.onEnd();
      return;
    }
    if (opts && opts.onFail) opts.onFail();
  }

  /* ---------- 재생 상태 정리 ---------- */
  function finish(st, notify) {
    if (!st || st.finished) return;
    st.finished = true;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    if (typeof st.cleanupSeek === 'function') {
      try { st.cleanupSeek(); } catch (e) {}
      st.cleanupSeek = null;
    }
    if (st.el) {
      const el = st.el;
      try { el.pause(); } catch (e) {}
      try {
        (st.listenerSpecs || []).forEach(function (l) { el.removeEventListener(l[0], l[1]); });
      } catch (e) {}
      st.el = null;
    }
    if (st.src) {
      try { st.src.onended = null; } catch (e) {}
      try { st.src.stop(); } catch (e) {}
      try { st.src.disconnect(); } catch (e) {}
      st.src = null;
    }
    if (st.gain) {
      try { st.gain.disconnect(); } catch (e) {}
      st.gain = null;
    }
    if (current === st) current = null;
    if (notify && st.opts && typeof st.opts.onEnd === 'function') {
      try { st.opts.onEnd(); } catch (e) {}
    }
  }

  function stop(notify) {
    if (current) finish(current, !!notify);
  }

  /* ---------- ① Web Audio 재생 ---------- */
  function startWebAudio(st, buf, range, c) {
    let src = null;
    let gain = null;
    try {
      let resumePromise = null;
      if (isSuspended(c)) {
        kickSilentBuffer(c);
        try { resumePromise = c.resume(); } catch (e) { resumePromise = null; }
      }

      const dur = buf.duration;
      const safeStart = Math.max(0, Math.min(range[0] - LEAD_IN, Math.max(0, dur - 0.05)));
      const rawEnd = Math.min(dur, range[1] + TAIL_PAD);
      const safeDur = Math.max(0.05, Math.min(rawEnd - safeStart, dur - safeStart));
      const when = c.currentTime + START_AHEAD;
      const fade = Math.min(FADE, safeDur / 4);

      src = c.createBufferSource();
      src.buffer = buf;

      gain = c.createGain();
      try {
        const g = gain.gain;
        if (g && typeof g.setValueAtTime === 'function') {
          g.setValueAtTime(0.0001, when);
          g.linearRampToValueAtTime(1, when + fade);
          g.setValueAtTime(1, when + Math.max(fade, safeDur - fade));
          g.linearRampToValueAtTime(0.0001, when + safeDur);
        } else if (g) {
          g.value = 1;
        }
      } catch (e) {
        try { gain.gain.value = 1; } catch (e2) {}
      }
      src.connect(gain);
      gain.connect(c.destination);

      st.mode = 'webaudio';
      st.src = src;
      st.gain = gain;
      st.when = when;
      st.offset = safeStart;
      st.duration = safeDur;

      src.onended = function () {
        if (st.finished || current !== st) return;
        finish(st, true);
      };
      src.start(when, safeStart, safeDur);

      /* onended 가 끝내 오지 않는 환경 대비 안전 타이머 */
      st.timer = setTimeout(function () {
        if (!st.finished && current === st) finish(st, true);
      }, Math.ceil((safeDur + START_AHEAD + 0.3) * 1000));

      /* 컨텍스트를 깨우지 못하면(제스처 밖 등) <audio> 폴백으로 전환 */
      if (resumePromise && typeof resumePromise.then === 'function') {
        resumePromise.then(null, function () {
          if (st.finished || current !== st) return;
          if (switchToHtml(st)) return;
          finish(st, false);
          fallback(st.opts);
        });
      }
      return true;
    } catch (e) {
      if (src) { try { src.disconnect(); } catch (e2) {} }
      if (gain) { try { gain.disconnect(); } catch (e2) {} }
      st.src = null;
      st.gain = null;
      st.mode = null;
      return false;
    }
  }

  /* ---------- ② <audio> 폴백 (seeked 대기 후 play) ---------- */
  function getSprite(name, def) {
    if (sprites[name]) return sprites[name];
    let el = null;
    try { el = new Audio(); } catch (e) { return null; }
    if (!el) return null;
    el.preload = 'auto';
    el.src = def.src;
    sprites[name] = el;
    try { el.load(); } catch (e) {}
    return el;
  }

  function startHtmlAudio(st, def, range) {
    const el = getSprite(st.name, def);
    if (!el) return false;

    st.mode = 'audio';
    st.el = el;
    st.listenerSpecs = st.listenerSpecs || [];

    let started = false;
    let seekTimer = null;

    function isCurrent() { return current === st && !st.finished; }

    function cleanupSeek() {
      if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
      try { el.removeEventListener('seeked', onSeeked); } catch (e) {}
    }
    st.cleanupSeek = cleanupSeek;

    function beginPlay() {
      if (started || !isCurrent()) return;
      started = true;
      cleanupSeek();
      let p = null;
      try { p = el.play(); } catch (e) {
        if (isCurrent()) { finish(st, false); fallback(st.opts); }
        return;
      }
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          if (isCurrent()) { finish(st, false); fallback(st.opts); }
        });
      }
    }

    function onSeeked() {
      if (!isCurrent()) { cleanupSeek(); return; }
      beginPlay();
    }

    function requestSeek() {
      if (started || !isCurrent()) return;
      if (Math.abs(el.currentTime - range[0]) < 0.005) { beginPlay(); return; }
      try { el.currentTime = range[0]; } catch (e) { beginPlay(); return; }
      /* iOS: seek 가 끝난 뒤(seeked) play() 해야 앞부분이 잘리지 않는다 */
      el.addEventListener('seeked', onSeeked);
      seekTimer = setTimeout(onSeeked, 250);
    }

    function onLoadedMeta() {
      if (!isCurrent()) return;
      if (!started) requestSeek();
    }

    function onTimeUpdate() {
      if (!isCurrent()) return;
      const t = el.currentTime;
      if (t >= range[1] - 0.02) { finish(st, true); return; }
      if (t < range[0] - 0.4) {
        st.tries = (st.tries || 0) + 1;
        if (st.tries <= 6) { try { el.currentTime = range[0]; } catch (e) {} }
      }
    }

    function onEnded() { if (isCurrent()) finish(st, true); }

    function onError() {
      if (!isCurrent()) return;
      const opts = st.opts;
      finish(st, false);
      fallback(opts);
    }

    st.listenerSpecs = [
      ['loadedmetadata', onLoadedMeta],
      ['timeupdate', onTimeUpdate],
      ['ended', onEnded],
      ['error', onError]
    ];
    st.listenerSpecs.forEach(function (l) { el.addEventListener(l[0], l[1]); });

    if (el.readyState >= 1) requestSeek();
    /* 메타데이터가 끝내 오지 않는 환경 대비: 1.5초 뒤엔 그냥 재생 시도 */
    st.timer = setTimeout(function () {
      if (isCurrent() && !started) beginPlay();
    }, 1500);

    return true;
  }

  function switchToHtml(st) {
    const def = CLIPS[st.name];
    const range = def && def.clips ? def.clips[st.key] : null;
    if (!def || !range) return false;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    if (st.src) {
      try { st.src.onended = null; } catch (e) {}
      try { st.src.stop(); } catch (e) {}
      try { st.src.disconnect(); } catch (e) {}
      st.src = null;
    }
    if (st.gain) { try { st.gain.disconnect(); } catch (e) {} st.gain = null; }
    st.mode = null;
    st.finished = false;
    return startHtmlAudio(st, def, range);
  }

  /* ---------- 공개 API ---------- */
  function play(name, key, opts) {
    opts = opts || {};
    const def = CLIPS[name];
    const range = def && def.clips ? def.clips[key] : null;
    if (!def || !range) { fallback(opts); return false; }

    stop(true);
    setPlaybackSession();

    const st = {
      name: name, key: key, opts: opts, token: ++seq,
      mode: null, src: null, gain: null, el: null, timer: null,
      finished: false, listeners: [], listenerSpecs: [], cleanupSeek: null
    };
    current = st;

    const c = getCtx();
    if (c && buffers[name]) {
      if (startWebAudio(st, buffers[name], range, c)) return true;
      /* Web Audio 실패 → <audio> 폴백으로 진행 */
    } else if (c) {
      /* 아직 디코딩 전: 다음 탭을 위해 백그라운드로 디코딩 시작, 이번 재생은 <audio> 로 */
      ensureLoaded(name);
    }

    if (startHtmlAudio(st, def, range)) return true;

    finish(st, false);
    fallback(opts);
    return false;
  }

  function preload() {
    setPlaybackSession();
    const c = getCtx();
    if (!c) return;
    Object.keys(CLIPS).forEach(function (k) { ensureLoaded(k); });
  }

  window.Sound = {
    play: play,
    preload: preload,
    speak: speak,
    stop: function () {
      stop(true);
      try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
    }
  };
})();
