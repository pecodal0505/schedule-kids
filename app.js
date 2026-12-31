/* 아이들 일정 앱 — app */
(function () {
  'use strict';

  const D = window.APP_DATA;

  /* ================= 아이 정보 ================= */
  const KIDS = {
    ryeoeun: { id: 'ryeoeun', name: '김려은', initial: '은', theme: 'coral', color: '#EB5A41', tag: '예비 중1' },
    yeorip: { id: 'yeorip', name: '김여립', initials: '립', initial: '립', theme: 'blue', color: '#2F7CF6', tag: '' }
  };
  const KID_ORDER = ['ryeoeun', 'yeorip'];

  /* ================= 아이 전용 모드 · 부모 PIN ================= */
  const KID_ALIAS = { rye: 'ryeoeun', ryeoeun: 'ryeoeun', yeo: 'yeorip', yeorip: 'yeorip' };
  function detectDedicated() {
    try {
      if (window.KIDS_DEDICATED && KID_ALIAS[window.KIDS_DEDICATED]) return KID_ALIAS[window.KIDS_DEDICATED];
      const q = new URLSearchParams(window.location.search);
      const k = q.get('kid');
      if (k && KID_ALIAS[k]) return KID_ALIAS[k];
    } catch (e) {}
    return null;
  }
  const DEDICATED = detectDedicated();   // 'ryeoeun' | 'yeorip' | null
  /* 이 기기가 아이 전용 화면으로 열렸는지 기억 (게임 직접 주소 잠금 확인용).
     부모님 기본 주소(index.html)로 열면 지운다. */
  try {
    if (DEDICATED) localStorage.setItem('kids_device_kid', DEDICATED);
    else localStorage.removeItem('kids_device_kid');
  } catch (e) {}
  if (DEDICATED) {
    try {
      const shortName = DEDICATED === 'ryeoeun' ? '려은 일정' : '여립 일정';
      document.title = shortName;
      const at = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (at) at.setAttribute('content', shortName);
      const an = document.querySelector('meta[name="application-name"]');
      if (an) an.setAttribute('content', shortName);
      const mf = document.querySelector('link[rel="manifest"]');
      if (mf) mf.setAttribute('href', DEDICATED === 'ryeoeun' ? './manifest-rye.json' : './manifest-yeo.json');
    } catch (e) {}
  }

  /* 부모 PIN: config.js 의 familyPin(고정) > 이 기기의 kids_parent_pin > 예전 pwasync_pin */
  const PARENT_PIN_KEY = 'kids_parent_pin';
  const LEGACY_PIN_KEY = 'pwasync_pin';
  function configPin() {
    const v = window.PWA_CONFIG && window.PWA_CONFIG.familyPin ? String(window.PWA_CONFIG.familyPin) : '';
    return /^\d{4}$/.test(v) ? v : '';
  }
  function storedPin() {
    try {
      const v = localStorage.getItem(PARENT_PIN_KEY) || localStorage.getItem(LEGACY_PIN_KEY) || '';
      return /^\d{4}$/.test(v) ? v : '';
    } catch (e) { return ''; }
  }
  function parentPin() { return configPin() || storedPin(); }
  function saveParentPin(pin) {
    try { localStorage.setItem(PARENT_PIN_KEY, pin); localStorage.setItem(LEGACY_PIN_KEY, pin); } catch (e) {}
  }
  function clearParentPin() {
    try { localStorage.removeItem(PARENT_PIN_KEY); localStorage.removeItem(LEGACY_PIN_KEY); } catch (e) {}
  }

  /* ================= 저장소 ================= */
  const NS = 'kidschk_';
  const store = {
    get: function (k) { try { return localStorage.getItem(NS + k); } catch (e) { return null; } },
    num: function (k) { const v = this.get(k); return v == null ? 0 : (Number(v) || 0); },
    set: function (k, v) { try { localStorage.setItem(NS + k, String(v)); if (window.PWASync) window.PWASync.localWrite(NS + k); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(NS + k); if (window.PWASync) window.PWASync.localWrite(NS + k); } catch (e) {} },
    keys: function () {
      const out = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.indexOf(NS) === 0) out.push(key.slice(NS.length));
        }
      } catch (e) {}
      return out;
    }
  };
  const sess = {
    get: function (k) { try { return sessionStorage.getItem(NS + k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(NS + k, String(v)); } catch (e) {} },
    num: function (k, d) { const v = this.get(k); return v == null ? (d || 0) : (Number(v) || 0); }
  };

  /* ================= 날짜 · 시간 ================= */
  const DAY_MS = 86400000;
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function todayStr() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      const d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function s2d(s) { const p = String(s).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function d2s(d) { return d.toISOString().slice(0, 10); }
  function addDays(s, n) { return d2s(new Date(s2d(s).getTime() + n * DAY_MS)); }
  function dow(s) { return s2d(s).getUTCDay(); }
  function diffDays(a, b) { return Math.round((s2d(b).getTime() - s2d(a).getTime()) / DAY_MS); }
  function weekStart(s) { return addDays(s, -dow(s)); }
  function monthFirst(s) { return s.slice(0, 7) + '-01'; }
  function fmtDateLong(s) { const d = s2d(s); return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 ' + WEEKDAYS[dow(s)] + '요일'; }
  function fmtDateShort(s) { const d = s2d(s); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '(' + WEEKDAYS[dow(s)] + ')'; }
  function fmtMonthTitle(s) { const d = s2d(s); return d.getUTCFullYear() + '년 ' + (d.getUTCMonth() + 1) + '월'; }

  function toMin(t) { const p = String(t || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function fmtTime(t) {
    const m = toMin(t), h = Math.floor(m / 60), mm = m % 60;
    let hh = h % 12; if (hh === 0) hh = 12;
    return (h < 12 ? '오전 ' : '오후 ') + hh + ':' + pad(mm);
  }
  function fmtTimeShort(t) {
    const m = toMin(t), h = Math.floor(m / 60), mm = m % 60;
    let hh = h % 12; if (hh === 0) hh = 12;
    return hh + ':' + pad(mm);
  }
  function duration(a, b) {
    const m = Math.max(0, toMin(b) - toMin(a));
    const h = Math.floor(m / 60), mm = m % 60;
    if (!h) return mm + '분';
    return mm ? h + '시간 ' + mm + '분' : h + '시간';
  }
  function nowMin() {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      let hh = 0, mm = 0;
      parts.forEach(function (p) { if (p.type === 'hour') hh = +p.value; if (p.type === 'minute') mm = +p.value; });
      return hh * 60 + mm;
    } catch (e) { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  }

  const T = todayStr();
  const ANCHOR = '2026-12-29';
  const DAY_START = 7 * 60, DAY_END = 21 * 60;

  /* ================= 일정 엔진 ================= */
  function customRules() {
    const out = [];
    store.keys().forEach(function (k) {
      if (k.indexOf('custom_') !== 0) return;
      try {
        const r = JSON.parse(store.get(k));
        if (r && r.id && r.title) out.push(r);
      } catch (e) {}
    });
    return out;
  }
  function allRules() { return D.RULES.concat(customRules()); }

  function engwriteUntil() {
    return store.get('engwrite_decision') === 'extend' ? '2027-03-30' : '2027-02-23';
  }
  function occursOn(rule, date) {
    if (rule.dates) return rule.dates.indexOf(date) >= 0;
    if (!rule.days || !rule.days.length) return false;
    if (rule.days.indexOf(dow(date)) < 0) return false;
    const from = rule.from || '2000-01-01';
    let until = rule.until || '2099-12-31';
    if (rule.id === 'rye_engwrite') until = engwriteUntil();
    return date >= from && date <= until;
  }
  function holidayOf(d) { return (D.HOLIDAYS && D.HOLIDAYS[d]) || ''; }
  function holidayShort(name) { return String(name || '').replace(' 대체공휴일', ' 대체'); }
  function isCancelled(rule, date) {
    let c = !!(rule.cancels && rule.cancels.indexOf(date) >= 0);
    if (holidayOf(date) && !rule.allDay) c = true;   /* 공휴일은 학원·수업 자동 휴강 (종일 가족 일정은 유지) */
    if (store.get('off_' + rule.id + '_' + date) === '1') c = true;
    if (store.get('on_' + rule.id + '_' + date) === '1') c = false;
    return c;
  }
  function eventsOn(date, child) {
    const hol = holidayOf(date);
    const out = [];
    allRules().forEach(function (rule) {
      if (child && child !== 'all' && rule.child !== child) return;
      if (!occursOn(rule, date)) return;
      const allDay = !!rule.allDay;
      const cancelled = isCancelled(rule, date);
      out.push({
        key: rule.id + '@' + date,
        rule: rule,
        child: rule.child,
        date: date,
        id: rule.id,
        title: rule.title,
        start: rule.start || '09:00',
        end: rule.end || '10:00',
        place: rule.place || '',
        note: rule.note || '',
        allDay: allDay,
        cancelled: cancelled,
        holiday: !!hol,
        cancelReason: cancelled && hol && !allDay ? hol + ' 휴강' : '',
        custom: !!rule.custom,
        confirm: rule.confirmOn === date
      });
    });
    out.sort(function (a, b) { return toMin(a.start) - toMin(b.start) || a.title.localeCompare(b.title); });
    return out;
  }
  function nextEventFor(child) {
    for (let i = 0; i < 90; i++) {
      const d = addDays(T, i);
      const evs = eventsOn(d, child).filter(function (e) { return !e.cancelled; });
      if (!evs.length) continue;
      if (i === 0) {
        const n = nowMin();
        const up = evs.filter(function (e) { return toMin(e.end) >= n; });
        if (up.length) return { ev: up[0], inDays: 0 };
        continue;
      }
      return { ev: evs[0], inDays: i };
    }
    return null;
  }

  /* ================= 학습 데이터 선택 ================= */
  function dayIndex(date) { return diffDays(ANCHOR, date); }
  function engPoolFor(date) {
    const n = D.ENG_WORDS.length;
    const start = (((dayIndex(date) * 20) % n) + n) % n;
    const out = [];
    for (let i = 0; i < 20; i++) out.push(D.ENG_WORDS[(start + i) % n]);
    return out;
  }
  function engIndexOf(word) { return D.ENG_WORDS.indexOf(word); }
  function hanjaLearnedSet(child) {
    const pre = 'hanja_write_' + child + '_';
    const seen = {};
    store.keys().forEach(function (k) {
      if (k.indexOf(pre) !== 0) return;
      const parts = k.split('_');
      const ch = parts[parts.length - 1];
      if (hanjaOf(ch)) seen[ch] = 1;
    });
    return seen;
  }
  /* 8급 50자를 순서대로 하루 2자씩 내고, 틀린 한자는 먼저 다시 나오게 한다.
     25일이 지나면 50자를 한 바퀴 돌아 배운 한자가 복습으로 다시 나온다. */
  function hanjaForDay(child, date) {
    const bank = D.HANJA;
    const n = bank.length;
    const di = dayIndex(date);
    const base = (((di * 2) % n) + n) % n;
    const pick = [];
    const wrong = bank.filter(function (h) { return store.get('hanja_review_' + child + '_' + h.char) === '1'; });
    if (wrong.length) pick.push(wrong[((di % wrong.length) + wrong.length) % wrong.length]);
    for (let k = 0; pick.length < 2 && k < n; k++) {
      const cand = bank[(base + k) % n];
      if (pick.indexOf(cand) < 0) pick.push(cand);
    }
    return pick;
  }
  function hanjaOf(char) { for (let i = 0; i < D.HANJA.length; i++) if (D.HANJA[i].char === char) return D.HANJA[i]; return null; }
  function korForDay(date) {
    const n = D.KOR_WORDS.length;
    const i = (((dayIndex(date) * 2) % n) + n) % n;
    return [D.KOR_WORDS[i], D.KOR_WORDS[(i + 1) % n]];
  }
  function yeoEngForDay(date) {
    const n = D.YEO_ENG.length;
    return D.YEO_ENG[(((dayIndex(date) % n) + n) % n)];
  }
  function rootForWeek(date) {
    const ws = weekStart(date);
    const n = D.ROOTS.length;
    const i = Math.floor(diffDays('2026-12-27', ws) / 7);
    return D.ROOTS[((i % n) + n) % n];
  }

  /* ================= 영어 상태 ================= */
  function reviewWords(child) {
    const out = [];
    store.keys().forEach(function (k) {
      const pre = 'eng_w_' + child + '_';
      if (k.indexOf(pre) === 0 && store.get(k) === 'review') out.push(k.slice(pre.length));
    });
    return out;
  }
  function engWordOf(w) { for (let i = 0; i < D.ENG_WORDS.length; i++) if (D.ENG_WORDS[i].w === w) return D.ENG_WORDS[i]; return null; }
  function reviewWordsFor(child, date) {
    const todays = engPoolFor(date).map(function (w) { return w.w; });
    return reviewWords(child).filter(function (w) { return todays.indexOf(w) < 0; });
  }
  function engSeen(child, date) { return store.num('eng_seen_' + child + '_' + date); }
  function buildDeck(date) {
    const cards = [];
    reviewWordsFor('ryeoeun', date).slice(0, 6).forEach(function (w) {
      const word = engWordOf(w);
      if (word) cards.push({ kind: 'review', word: word });
    });
    engPoolFor(date).forEach(function (word, i) {
      cards.push({ kind: 'new', word: word, idx: i });
    });
    return cards;
  }
  function cardsFromSlim(slim) {
    let newIdx = 0;
    const out = [];
    slim.forEach(function (s) {
      const cut = s.indexOf(':');
      const kind = s.slice(0, cut);
      const word = engWordOf(s.slice(cut + 1));
      if (!word) return;
      if (kind === 'review') { out.push({ kind: 'review', word: word }); return; }
      const idx = newIdx++;
      out.push({ kind: 'new', word: word, idx: idx });
    });
    return out;
  }
  /* 하루의 카드 순서는 처음 열 때 한 번 정해 두고 그대로 쓴다(복습 카드가 사라져도 순서가 밀리지 않도록) */
  function deckFor(date) {
    const key = 'deck_ryeoeun_' + date;
    const raw = sess.get(key);
    if (raw) {
      try {
        const slim = JSON.parse(raw);
        if (slim && slim.length) {
          const cards = cardsFromSlim(slim);
          if (cards.length) return cards;
        }
      } catch (e) {}
    }
    const cards = buildDeck(date);
    sess.set(key, JSON.stringify(cards.map(function (c) { return c.kind + ':' + c.word.w; })));
    return cards;
  }
  function deckPos() { return sess.num('deckpos_ryeoeun_' + T, 0); }
  function deckSeenAll() { return engSeen('ryeoeun', T) >= 20; }
  function engTestScore(date) { return store.get('eng_test_ryeoeun_' + date); }

  /* ================= 퀴즈 보조 ================= */
  function rng(seed) {
    let a = (seed * 2654435761 + 0x9e3779b9) >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffleSeed(arr, seed) {
    const a = arr.slice();
    const rand = rng(seed + 1);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function meaningQuestion(word, seed) {
    const pool = D.ENG_WORDS;
    const idx = pool.indexOf(word);
    const opts = [word.m];
    let step = 7, p = idx + step, guard = 0;
    while (opts.length < 4 && guard++ < 200) {
      const cand = pool[((p % pool.length) + pool.length) % pool.length].m;
      if (opts.indexOf(cand) < 0) opts.push(cand);
      p += step;
    }
    const picked = shuffleSeed(opts, seed);
    return { options: picked, answer: picked.indexOf(word.m) };
  }
  function hanjaQuestion(ch, seed) {
    const pool = D.HANJA;
    const list = [ch.char];
    /* 1) 같은 소리(음) 글자 → 2) 같은 부수 글자 → 3) 순서대로 채우기 */
    pool.forEach(function (x) { if (list.length < 4 && x.char !== ch.char && x.eum === ch.eum && list.indexOf(x.char) < 0) list.push(x.char); });
    pool.forEach(function (x) { if (list.length < 4 && x.char !== ch.char && x.radical === ch.radical && list.indexOf(x.char) < 0) list.push(x.char); });
    const idx = pool.map(function (x) { return x.char; }).indexOf(ch.char);
    let p = idx + 5, guard = 0;
    while (list.length < 4 && guard++ < 200) {
      const cand = pool[((p % pool.length) + pool.length) % pool.length].char;
      if (list.indexOf(cand) < 0) list.push(cand);
      p += 3;
    }
    const picked = shuffleSeed(list, seed);
    return { options: picked, answer: picked.indexOf(ch.char) };
  }
  function korQuestion(item, seed) {
    const pool = D.KOR_WORDS;
    const opts = [item.meaning];
    (item.wrong || []).forEach(function (w) { if (opts.length < 4 && opts.indexOf(w) < 0) opts.push(w); });
    const idx = pool.indexOf(item);
    let p = idx + 4, guard = 0;
    while (opts.length < 4 && guard++ < 200) {
      const cand = pool[((p % pool.length) + pool.length) % pool.length].meaning;
      if (opts.indexOf(cand) < 0) opts.push(cand);
      p += 3;
    }
    const picked = shuffleSeed(opts, seed);
    return { options: picked, answer: picked.indexOf(item.meaning) };
  }

  /* ================= 스탬프 · 미션 ================= */
  function hanjaCharDone(child, date, ch) {
    return !!store.get('hanja_card_' + child + '_' + date + '_' + ch.char)
      && !!store.get('hanja_write_' + child + '_' + date + '_' + ch.char)
      && store.get('hjq_' + child + '_' + date + '_' + ch.char) != null;
  }
  function hanjaDoneCount(child, date) {
    return hanjaForDay(child, date).filter(function (h) { return hanjaCharDone(child, date, h); }).length;
  }
  function korDoneCount(child, date) {
    return [0, 1].filter(function (i) { return store.get('kor_' + child + '_' + date + '_' + i) != null; }).length;
  }
  function engStudyDone(child, date) {
    if (child === 'ryeoeun') return engSeen('ryeoeun', date) >= 20 && !!store.get('eng_test_ryeoeun_' + date);
    return [0, 1, 2].every(function (i) { return store.get('eng3_' + child + '_' + date + '_' + i) != null; });
  }
  function hanjaStudyDone(child, date) {
    if (!hanjaForDay(child, date).every(function (h) { return hanjaCharDone(child, date, h); })) return false;
    return child === 'yeorip' ? korDoneCount(child, date) >= 2 : true;
  }
  const MISSION_DEFS = {
    ryeoeun: [
      { id: 'eng', title: '영어 공부', tag: '영어', go: 'english', check: function (c, d) { return engStudyDone(c, d); } },
      { id: 'korean', title: '한자', tag: '한자', go: 'korean', check: function (c, d) { return hanjaStudyDone(c, d); } }
    ],
    yeorip: [
      { id: 'eng', title: '영어 공부', tag: '영어', go: 'english', check: function (c, d) { return engStudyDone(c, d); } },
      { id: 'korean', title: '국어·한자', tag: '국어·한자', go: 'korean', check: function (c, d) { return hanjaStudyDone(c, d); } }
    ]
  };
  function studySub(child, date, id) {
    if (id === 'eng') {
      if (child === 'ryeoeun') return '카드 ' + Math.min(20, engSeen('ryeoeun', date)) + '/20 · 시험 ' + (store.get('eng_test_ryeoeun_' + date) ? '완료' : '아직');
      return [0, 1, 2].filter(function (i) { return store.get('eng3_yeorip_' + date + '_' + i) != null; }).length + '/3';
    }
    const hd = hanjaDoneCount(child, date);
    if (child === 'yeorip') return '국어 ' + korDoneCount(child, date) + '/2 · 한자 ' + hd + '/2';
    return '한자 ' + hd + '/2';
  }

  /* 과제 — 키: kidschk_hw_{child}_{id}, kidschk_hw_done_{child}_{date}_{id} */
  function hwItems(child) {
    const pre = 'hw_' + child + '_';
    const out = [];
    store.keys().forEach(function (k) {
      if (k.indexOf(pre) !== 0) return;
      const id = k.slice(pre.length);
      const title = store.get(k);
      if (id && title) out.push({ id: id, title: title });
    });
    out.sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    return out;
  }
  function hwId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function hwDone(child, date, id) { return store.get('hw_done_' + child + '_' + date + '_' + id) === '1'; }

  /* 매일 과제 5과목(려은) · 4과목(여립) — 키: kidschk_subj_hw_{child}_{date}_{key}, kidschk_subj_stamped_{child}_{date}_{key} */
  const SUBJ_HW = {
    ryeoeun: [
      { key: 'science', label: '과학' },
      { key: 'engwrite', label: '영어글쓰기' },
      { key: 'reading', label: '책읽기' },
      { key: 'essay', label: '논술' },
      { key: 'math', label: '수학' }
    ],
    yeorip: [
      { key: 'english', label: '영어' },
      { key: 'math', label: '수학' },
      { key: 'calc', label: '연산' },
      { key: 'hangul', label: '한글' }
    ]
  };
  const SUBJ_STATES = [['done', '함'], ['missed', '안함'], ['none', '없음']];
  function subjList(child) { return SUBJ_HW[child] || []; }
  function subjHwKey(child, date, key) { return 'subj_hw_' + child + '_' + date + '_' + key; }
  function subjStampedKey(child, date, key) { return 'subj_stamped_' + child + '_' + date + '_' + key; }
  function subjHwState(child, date, key) {
    const v = store.get(subjHwKey(child, date, key));
    return v === 'done' || v === 'missed' || v === 'none' ? v : null;
  }
  function subjHwCounts(child, date) {
    let done = 0, missed = 0, none = 0, unset = 0;
    subjList(child).forEach(function (s) {
      const st = subjHwState(child, date, s.key);
      if (st === 'done') done++;
      else if (st === 'missed') missed++;
      else if (st === 'none') none++;
      else unset++;
    });
    return { done: done, missed: missed, none: none, unset: unset, total: done + missed + unset };
  }
  function setSubjHw(child, date, key, next) {
    const cur = subjHwState(child, date, key);
    if (cur === next) next = null;
    if (next) store.set(subjHwKey(child, date, key), next);
    else store.del(subjHwKey(child, date, key));
    const sk = subjStampedKey(child, date, key);
    const had = store.get(sk) === '1';
    const want = next === 'done';
    if (want && !had) {
      store.set(sk, '1');
      store.set('stamp_' + child + '_total', stampTotal(child) + 1);
      store.set('stamp_' + child + '_day_' + date, stampDay(child, date) + 1);
      showStampPop(child);
    } else if (!want && had) {
      store.del(sk);
      store.set('stamp_' + child + '_total', Math.max(0, stampTotal(child) - 1));
      store.set('stamp_' + child + '_day_' + date, Math.max(0, stampDay(child, date) - 1));
    }
  }

  function missionKey(child, date, id) { return 'mission_' + child + '_' + date + '_' + id; }
  function stampedKey(child, date, id) { return 'stamped_' + child + '_' + date + '_' + id; }
  function missionsFor(child, date) {
    const list = [];
    eventsOn(date, child).forEach(function (ev) {
      list.push({
        id: 'sch_' + ev.id, kind: 'schedule', title: ev.title, tag: '일정',
        sub: ev.cancelled ? (ev.cancelReason || '휴강') : fmtTimeShort(ev.start) + ' – ' + fmtTimeShort(ev.end),
        cancelled: ev.cancelled, ev: ev
      });
    });
    (MISSION_DEFS[child] || []).forEach(function (m) {
      list.push({ id: m.id, kind: 'study', title: m.title, tag: m.tag, go: m.go, cancelled: false, check: m.check });
    });
    hwItems(child).forEach(function (h) {
      list.push({ id: 'hw_' + h.id, kind: 'homework', title: h.title, tag: '과제', hwId: h.id });
    });
    return list;
  }
  function missionDone(child, date, m) {
    if (m.cancelled) return false;
    if (m.kind === 'schedule') return store.get(missionKey(child, date, m.id)) === '1';
    if (m.kind === 'homework') return hwDone(child, date, m.hwId);
    return !!m.check(child, date);
  }
  function missionSub(child, date, m) {
    if (m.kind === 'schedule') return m.sub;
    if (m.kind === 'study') return studySub(child, date, m.id);
    return '';
  }
  function missionProgress(child, date) {
    const ms = missionsFor(child, date);
    let total = 0, done = 0;
    ms.forEach(function (m) {
      if (m.cancelled) return;
      total++;
      if (missionDone(child, date, m)) done++;
    });
    const sc = subjHwCounts(child, date);
    done += sc.done;
    total += sc.total;
    return { list: ms, total: total, done: done, subj: sc };
  }
  function stampTotal(child) { return store.num('stamp_' + child + '_total'); }
  function stampDay(child, date) { return store.num('stamp_' + child + '_day_' + date); }
  function stampRedeemed(child) { return store.num('stamp_' + child + '_redeemed'); }
  function boardInfo(child) {
    const total = stampTotal(child);
    const red = stampRedeemed(child);
    const available = Math.max(0, total - red * 30);
    let filled = available % 30;
    if (available > 0 && filled === 0) filled = 30;
    const level = filled >= 20 ? '스탬프 마스터' : filled >= 10 ? '스탬프 탐험가' : '스탬프 새싹';
    const nextLevel = filled >= 20 ? null : filled >= 10 ? '스탬프 마스터' : '스탬프 탐험가';
    const nextAt = filled >= 20 ? 30 : filled >= 10 ? 20 : 10;
    return { total: total, redeemed: red, available: available, filled: filled, level: level, nextLevel: nextLevel, nextAt: nextAt, reward: Math.floor(total / 30) - red };
  }
  function streakOf(child) {
    let d = stampDay(child, T) > 0 ? T : addDays(T, -1);
    let n = 0;
    while (n < 400 && stampDay(child, d) > 0) { n++; d = addDays(d, -1); }
    return n;
  }
  function weekStampsOf(child) {
    const ws = weekStart(T);
    let s = 0;
    for (let i = 0; i < 7; i++) s += stampDay(child, addDays(ws, i));
    return s;
  }
  function syncStamps() {
    const awarded = [];
    KID_ORDER.forEach(function (child) {
      missionsFor(child, T).forEach(function (m) {
        if (m.cancelled) return;
        if (!missionDone(child, T, m)) return;
        if (store.get(stampedKey(child, T, m.id)) === '1') return;
        store.set(stampedKey(child, T, m.id), '1');
        store.set('stamp_' + child + '_total', stampTotal(child) + 1);
        store.set('stamp_' + child + '_day_' + T, stampDay(child, T) + 1);
        awarded.push(child);
      });
    });
    if (awarded.length) showStampPop(awarded[awarded.length - 1]);
    return awarded;
  }
  function unStamp(child, id) {
    const sk = stampedKey(child, T, id);
    if (store.get(sk) !== '1') return;
    store.del(sk);
    store.set('stamp_' + child + '_total', Math.max(0, stampTotal(child) - 1));
    store.set('stamp_' + child + '_day_' + T, Math.max(0, stampDay(child, T) - 1));
  }
  function learnedHanja(child) {
    return Object.keys(hanjaLearnedSet(child)).length;
  }

  /* ================= 화면 상태 ================= */
  const S = {
    mode: DEDICATED ? 'kid' : 'parent',
    locked: !!DEDICATED,
    pin: null,
    parentTab: 'today',
    kid: DEDICATED || 'ryeoeun',
    kidTab: 'today',
    filter: 'all',
    calMode: 'month',
    calMonth: monthFirst(T),
    calAnchor: T,
    flipped: false,
    expanded: false,
    rootsOpen: false,
    modal: null,
    test: null,
    formDays: [1],
    formChild: 'ryeoeun',
    formClosed: false,
    hwEdit: null
  };

  /* ================= DOM helpers ================= */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style') el.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2).toLowerCase(), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (let i = 2; i < arguments.length; i++) {
      const kid = arguments[i];
      if (kid == null || kid === false) continue;
      if (Array.isArray(kid)) { kid.forEach(function (x) { if (x == null || x === false) return; el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); }); }
      else el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return el;
  }

  const SVG_OPEN = '<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const ICONS = {
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    check: '<path d="M4 12.5 9.5 18 20 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5l3.4 2"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    left: '<path d="M15 5 8 12l7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>',
    sound: '<path d="M11 5 6.5 9H3v6h3.5L11 19z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5Z"/><path d="M8 3v18"/>',
    pencil: '<path d="M4 20h4L20 8l-4-4L4 16Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7"/>'
  };
  function icon(name, cls) {
    return h('span', { class: cls || '', html: SVG_OPEN + (ICONS[name] || '') + '</svg>' });
  }

  function showToast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    root.textContent = '';
    const el = h('div', { class: 'toast', text: msg });
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2200);
  }
  function showStampPop(child) {
    const root = document.getElementById('pop-root');
    if (!root) return;
    const wrap = h('div', { class: 'stamp-pop' + (child === 'yeorip' ? ' blue' : '') },
      h('div', null,
        h('div', { class: 'star', text: '⭐' }),
        h('div', { class: 'txt', text: '스탬프 +1 · ' + KIDS[child].name })
      )
    );
    root.appendChild(wrap);
    setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1200);
  }

  /* ================= 발음 재생 ================= */
  const Sound = window.Sound;
  let PLAY = null;
  function clearPlay() {
    if (PLAY && PLAY.btn && PLAY.btn.classList) PLAY.btn.classList.remove('playing');
    PLAY = null;
  }
  function playClip(id, sprite, key, text, lang, btn) {
    if (!Sound) { showToast('소리를 켤 수 없어요'); return; }
    if (PLAY && PLAY.id === id) { Sound.stop(); return; }
    clearPlay();
    PLAY = { id: id, btn: btn || null };
    if (btn) btn.classList.add('playing');
    Sound.play(sprite, key, {
      text: text,
      lang: lang,
      onEnd: function () { if (PLAY && PLAY.id === id) clearPlay(); },
      onFail: function () { if (PLAY && PLAY.id === id) clearPlay(); showToast('소리를 켤 수 없어요'); }
    });
  }

  function focusHwEdit() {
    if (typeof requestAnimationFrame !== 'function') return;
    requestAnimationFrame(function () {
      const inp = document.querySelector('.hw-edit-input');
      if (inp) { try { inp.focus(); inp.select(); } catch (e) {} }
    });
  }

  /* ================= 공통 조각 ================= */
  function childDot(child) { return h('span', { class: 'dot ' + KIDS[child].theme }); }
  function avatar(child, lg) { return h('span', { class: 'avatar ' + KIDS[child].theme + (lg ? ' lg' : ''), text: KIDS[child].initial }); }

  function heroFor(next, childOnly) {
    if (!next) {
      return h('div', { class: 'hero none' },
        h('div', { class: 'hero-kicker', text: '다음 일정' }),
        h('div', { class: 'hero-title', text: '예정된 일정 없음' })
      );
    }
    const ev = next.ev;
    const kid = KIDS[ev.child];
    const kicker = next.inDays === 0 ? '다음 일정' : next.inDays === 1 ? '내일 첫 일정' : next.inDays + '일 뒤 첫 일정';
    const timeText = fmtTime(ev.start) + ' – ' + fmtTime(ev.end);
    const noteText = ev.note || (ev.place || '');
    return h('div', { class: 'hero ' + kid.theme },
      h('div', { class: 'hero-kicker', text: kicker }),
      h('div', { class: 'hero-title' }, ev.title, childOnly ? '' : h('small', { text: kid.name })),
      h('div', { class: 'hero-time', text: timeText }),
      noteText ? h('div', { class: 'hero-note', text: noteText }) : null
    );
  }

  function holidayBadge(d) {
    const name = holidayOf(d);
    if (!name) return null;
    return h('div', { class: 'hol-badge', text: '🇰🇷 ' + name + ' · 공휴일' });
  }

  function eventRow(ev, mode) {
    const cancelled = ev.cancelled;
    const row = h('div', { class: 'ev-card' + (cancelled ? ' cancel' : ''), 'data-act': 'open-event:' + ev.id + ':' + ev.date, role: 'button', tabindex: '0' });
    if (mode === 'parent') {
      row.appendChild(h('div', { class: 'ev-time' },
        h('b', { text: fmtTimeShort(ev.start) }),
        h('span', { text: '- ' + fmtTimeShort(ev.end) })
      ));
    }
    row.appendChild(h('div', { class: 'ev-bar ' + (cancelled ? 'mute' : KIDS[ev.child].theme) }));
    const body = h('div', { class: 'ev-body' });
    const titleRow = h('div', { class: 'ev-title-row' },
      h('div', { class: 'ev-title', text: ev.title }),
      cancelled ? h('span', { class: 'badge-cancel', text: ev.cancelReason || '휴강' }) : null,
      ev.confirm ? h('span', { class: 'badge-note', text: store.get('engwrite_decision') === 'last' ? '마지막 수업' : '확인 필요' }) : null,
      ev.note && !cancelled ? h('span', { class: 'badge-note', text: ev.note }) : null
    );
    body.appendChild(titleRow);
    if (mode === 'parent') {
      body.appendChild(h('div', { class: 'ev-meta' },
        h('span', { text: KIDS[ev.child].name }),
        h('span', { text: duration(ev.start, ev.end) }),
        ev.place ? icon('pin', 'i') : null,
        ev.place ? h('span', { text: ev.place }) : null
      ));
    } else {
      body.appendChild(h('div', { class: 'ev-meta' },
        h('span', { text: fmtTime(ev.start) + ' – ' + fmtTime(ev.end) }),
        ev.place ? h('span', { text: '· ' + ev.place }) : null
      ));
    }
    if (cancelled) {
      if (mode === 'kid') body.appendChild(h('div', { class: 'ev-note-cancel', text: ev.cancelReason ? ev.cancelReason + ' · 오늘은 쉬어요' : '오늘은 쉬어요' }));
    } else if (ev.note && mode === 'kid') {
      body.appendChild(h('div', { class: 'ev-note', text: ev.note }));
    }
    row.appendChild(body);
    return row;
  }

  function daySection(date, child, mode, title) {
    const evs = eventsOn(date, child);
    const wrap = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' },
        h('div', { class: 'sec-title' }, title, evs.length ? h('span', { class: 'count', text: evs.length + '개' }) : null)
      )
    );
    if (!evs.length) {
      wrap.appendChild(h('div', { class: 'ev-empty', text: '일정 없음' }));
      return wrap;
    }
    const list = h('div', { class: 'ev-list' });
    evs.forEach(function (ev) { list.appendChild(eventRow(ev, mode)); });
    wrap.appendChild(list);
    return wrap;
  }

  function stampCard(child) {
    const info = boardInfo(child);
    const wk = weekStampsOf(child);
    const streak = streakOf(child);
    const today = stampDay(child, T);
    const card = h('div', { class: 'stamp-card' + (child === 'yeorip' ? ' blue' : '') });
    card.appendChild(h('div', { class: 'stamp-top' },
      h('div', null,
        h('div', { class: 'stamp-label', text: KIDS[child].name + ' · ' + info.level }),
        h('div', { class: 'stamp-num' }, String(info.filled), h('span', { text: '개' }))
      ),
      h('div', { class: 'stamp-side' },
        h('b', { text: '이번 주 +' + wk + '개' }),
        h('div', { text: '🔥 ' + streak + '일 연속' })
      )
    ));
    const grid = h('div', { class: 'stamp-grid' });
    for (let i = 1; i <= 30; i++) {
      const on = i <= info.filled;
      grid.appendChild(h('div', { class: 'stamp-dot' + (on ? ' on' : ''), text: on ? '★' : String(i) }));
    }
    card.appendChild(grid);
    card.appendChild(h('div', { class: 'stamp-foot', text: '30개 = 보상 1개' + (info.nextLevel ? ' · ' + info.nextLevel + '까지 ' + (info.nextAt - info.filled) + '개' : ' · 최고 등급') }));
    const wd = ['일', '월', '화', '수', '목', '금', '토'];
    const ws = weekStart(T);
    const row = h('div', { class: 'stamp-week' });
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      const c = stampDay(child, d);
      row.appendChild(h('div', { class: 'week-dot' + (d === T ? ' today' : '') },
        h('i', { class: c > 0 ? 'on' : '' }),
        wd[i]
      ));
    }
    card.appendChild(row);
    card.appendChild(h('div', { class: 'stamp-foot', text: '오늘 ' + today + '개 · 모두 ' + info.total + '개' }));
    return card;
  }

  function missionList(child) {
    const p = missionProgress(child, T);
    const wrap = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' },
        h('div', { class: 'sec-title' }, '오늘 미션 ', h('span', { class: 'count', text: p.done + '/' + p.total }))
      )
    );
    const list = h('div', { class: 'mission-list' });
    function appendMission(m) {
      const done = missionDone(child, T, m);
      let act = '';
      if (m.kind === 'schedule') act = m.cancelled ? '' : 'task:' + child + ':' + m.ev.id;
      else if (m.kind === 'homework') act = 'hw-toggle:' + child + ':' + m.hwId;
      else if (m.go) act = 'goto-study:' + child + ':' + m.id;
      const tag = act ? 'button' : 'div';
      const btn = h(tag, { class: 'mission' + (done ? ' done' : '') + (m.cancelled ? ' cancel' : '') + (tag === 'button' ? '' : ' static') });
      if (act) btn.setAttribute('data-act', act);
      if (tag === 'button') btn.setAttribute('type', 'button');
      btn.appendChild(h('div', { class: 'mission-circle' },
        m.cancelled ? h('span', { text: '휴강' }) : (done ? icon('check') : null)
      ));
      const sub = missionSub(child, T, m);
      btn.appendChild(h('div', { class: 'mission-main' },
        h('div', { class: 'mission-title', text: m.title }),
        sub ? h('div', { class: 'mission-sub', text: sub }) : null
      ));
      btn.appendChild(h('div', { class: 'mission-tag', text: m.tag }));
      list.appendChild(btn);
    }
    p.list.forEach(function (m) { if (m.kind !== 'homework') appendMission(m); });
    subjList(child).forEach(function (s) {
      const cur = subjHwState(child, T, s.key);
      const row = h('div', { class: 'mission static subj-mission' + (cur === 'done' ? ' done' : '') },
        h('div', { class: 'mission-main' },
          h('div', { class: 'mission-title', text: s.label })
        ),
        subjSeg(child, T, s)
      );
      list.appendChild(row);
    });
    p.list.forEach(function (m) { if (m.kind === 'homework') appendMission(m); });
    wrap.appendChild(list);
    return wrap;
  }

  /* ---------- 과제 (부모: 추가·수정·삭제·체크 / 아이: 체크) ---------- */
  function subjSeg(child, date, s) {
    const cur = subjHwState(child, date, s.key);
    const box = h('div', { class: 'seg3', role: 'group', 'aria-label': s.label + ' 과제' });
    SUBJ_STATES.forEach(function (st) {
      const on = cur === st[0];
      box.appendChild(h('button', {
        class: 'seg3-btn ' + st[0] + (on ? ' on' : ''),
        type: 'button',
        'data-act': 'subj:' + child + ':' + st[0] + ':' + s.key,
        'aria-pressed': on ? 'true' : 'false',
        text: st[1]
      }));
    });
    return box;
  }
  function subjHwRow(child, date, s) {
    const cur = subjHwState(child, date, s.key);
    return h('div', { class: 'hw-row hw-subj' + (cur === 'done' ? ' done' : '') },
      h('div', { class: 'hw-title', text: s.label }),
      subjSeg(child, date, s)
    );
  }

  function hwBlock(child, mode) {
    const items = hwItems(child);
    const sc = subjHwCounts(child, T);
    const customDone = items.filter(function (it) { return hwDone(child, T, it.id); }).length;
    const total = sc.total + items.length;
    const done = sc.done + customDone;
    const countText = total ? done + '/' + total : '';
    const box = h('div', { class: 'hw-block' });
    if (mode === 'parent') {
      box.appendChild(h('div', { class: 'hw-head' },
        avatar(child),
        h('span', { class: 'hw-name', text: KIDS[child].name }),
        h('span', { class: 'hw-count', text: countText })
      ));
    } else {
      box.appendChild(h('div', { class: 'hw-head' },
        h('span', { class: 'hw-name', text: '내 과제' }),
        h('span', { class: 'hw-count', text: countText })
      ));
    }
    subjList(child).forEach(function (s) { box.appendChild(subjHwRow(child, T, s)); });
    items.forEach(function (it) { box.appendChild(hwRow(child, it, mode)); });
    if (mode === 'parent') {
      box.appendChild(h('div', { class: 'hw-add' },
        h('input', { class: 'input hw-add-input', type: 'text', placeholder: '과제 추가', autocomplete: 'off', 'data-child': child }),
        h('button', { class: 'tiny-btn add', type: 'button', 'data-act': 'hw-add:' + child, text: '추가' })
      ));
    }
    return box;
  }

  function hwRow(child, item, mode) {
    const done = hwDone(child, T, item.id);
    if (S.hwEdit && S.hwEdit.child === child && S.hwEdit.id === item.id) {
      return h('div', { class: 'hw-row editing' },
        h('input', { class: 'input hw-edit-input', type: 'text', value: item.title, autocomplete: 'off', 'aria-label': '과제 이름' }),
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'hw-edit-save:' + child + ':' + item.id, text: '저장' }),
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'hw-edit-cancel', text: '취소' })
      );
    }
    const row = h('div', { class: 'hw-row' + (done ? ' done' : '') });
    row.appendChild(h('button', { class: 'hw-check', type: 'button', 'data-act': 'hw-toggle:' + child + ':' + item.id, 'aria-label': '과제 완료' }, done ? icon('check') : null));
    row.appendChild(h('div', { class: 'hw-title', text: item.title }));
    if (mode === 'parent') {
      row.appendChild(h('button', { class: 'hw-icon', type: 'button', 'data-act': 'hw-edit:' + child + ':' + item.id, 'aria-label': '수정' }, icon('pencil')));
      row.appendChild(h('button', { class: 'hw-icon warn', type: 'button', 'data-act': 'hw-del:' + child + ':' + item.id, 'aria-label': '삭제' }, icon('trash')));
    }
    return row;
  }

  /* ================= 부모 화면 ================= */
  function gameHref(page) {
    if (!DEDICATED) return './' + page;
    return './' + page + '?kid=' + DEDICATED + (S.locked ? '' : '&parent=1');
  }
  function gameLockStatus() {
    if (!window.KidsGameLock) return null;
    try { return window.KidsGameLock.status(S.kid, T); } catch (e) { return null; }
  }
  function gameBlocked() {
    if (!isLockedKid()) return false;
    const st = gameLockStatus();
    return !!(st && !st.open);
  }
  function jumpLink() {
    if (gameBlocked()) {
      return h('button', {
        type: 'button', class: 'jump-link locked', 'data-act': 'game-locked',
        'aria-label': '비스킷 점프 잠김 — 어제 일과 확인'
      }, '🔒 비스킷 점프');
    }
    return h('a', {
      class: 'jump-link', href: gameHref('biscuit-jump/index.html'),
      'aria-label': '비스킷 점프 게임 열기'
    }, '🐾 비스킷 점프');
  }
  function scratchLink() {
    if (gameBlocked()) {
      return h('button', {
        type: 'button', class: 'jump-link scratch-link locked', 'data-act': 'game-locked',
        'aria-label': '비스킷 스크래치 잠김 — 어제 일과 확인'
      }, '🔒 비스킷 스크래치');
    }
    return h('a', {
      class: 'jump-link scratch-link', href: gameHref('biscuit-scratch/index.html'),
      'aria-label': '비스킷 스크래치 리듬게임 열기'
    }, '🎵 비스킷 스크래치');
  }
  function tetrisLink() {
    if (gameBlocked()) {
      return h('button', {
        type: 'button', class: 'jump-link tetris-link locked', 'data-act': 'game-locked',
        'aria-label': '비스킷 테트리스 잠김 — 어제 일과 확인'
      }, '🔒 비스킷 테트리스');
    }
    return h('a', {
      class: 'jump-link tetris-link', href: gameHref('biscuit-tetris/index.html'),
      'aria-label': '비스킷 테트리스 게임 열기'
    }, '🐱 비스킷 테트리스');
  }
  function gameLinks() {
    return h('div', { class: 'head-links' }, jumpLink(), scratchLink(), tetrisLink());
  }
  function parentHead() {
    const right = h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:6px' },
      DEDICATED ? h('button', { class: 'pill-btn lock-btn', type: 'button', 'data-act': 'relock', 'aria-label': '아이 화면으로 다시 잠그기' }, '🔒 다시 잠그기') : null,
      h('button', { class: 'pill-btn', type: 'button', 'data-act': 'to-kid' }, icon('eye'), '아이 보기')
    );
    return h('div', { class: 'page-head' },
      h('div', { class: 'head-top' },
        h('div', null,
          h('div', { class: 'head-date', text: fmtDateLong(T) }),
          h('div', { class: 'head-title', text: '아이들 일정' }),
          gameLinks()
        ),
        right
      )
    );
  }

  function filterRow() {
    const row = h('div', { class: 'filters' });
    row.appendChild(h('button', { class: 'chip' + (S.filter === 'all' ? ' on' : ''), type: 'button', 'data-act': 'set-filter:all' }, '전체'));
    KID_ORDER.forEach(function (c) {
      row.appendChild(h('button', { class: 'chip themed ' + KIDS[c].theme + (S.filter === c ? ' on' : ''), type: 'button', 'data-act': 'set-filter:' + c },
        childDot(c), KIDS[c].name
      ));
    });
    return row;
  }

  function studyMini(child, body, tab) {
    return h('button', { class: 'mini-card', type: 'button', 'data-act': 'open-kid:' + child + ':' + tab },
      h('div', { class: 'mini-head' }, avatar(child), h('span', { class: 'mini-name', text: KIDS[child].name })),
      h('div', { class: 'mini-body', text: body })
    );
  }

  function parentToday() {
    const wrap = h('div');
    wrap.appendChild(filterRow());
    const hol = holidayBadge(T);
    if (hol) wrap.appendChild(hol);
    const child = S.filter === 'all' ? null : S.filter;
    wrap.appendChild(heroFor(nextEventFor(child), false));
    wrap.appendChild(daySection(T, child, 'parent', '오늘 일정'));

    const hwSec = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '오늘 과제' }))
    );
    (child ? [child] : KID_ORDER).forEach(function (c) { hwSec.appendChild(hwBlock(c, 'parent')); });
    wrap.appendChild(hwSec);

    wrap.appendChild(daySection(addDays(T, 1), child, 'parent', '내일 일정'));

    wrap.appendChild(h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '챌린지' })),
      h('div', { class: 'grid2' }, KID_ORDER.map(function (c) {
        const p = missionProgress(c, T);
        return h('button', { class: 'mini-card', type: 'button', 'data-act': 'open-kid:' + c + ':challenge' },
          h('div', { class: 'mini-head' }, avatar(c), h('span', { class: 'mini-name', text: KIDS[c].name }),
            h('span', { class: 'mini-stamp ' + (c === 'yeorip' ? 'blue' : ''), text: '★ ' + stampTotal(c) })),
          h('div', { class: 'mini-body', text: '미션 ' + p.done + '/' + p.total })
        );
      }))
    ));

    wrap.appendChild(h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '오늘 공부' })),
      h('div', { class: 'grid2' },
        studyMini('ryeoeun', '영어 · 카드 ' + Math.min(20, engSeen('ryeoeun', T)) + '/20 · 퀴즈 ' + (engTestScore(T) || '아직'), 'english'),
        studyMini('ryeoeun', '8급 한자 ' + hanjaForDay('ryeoeun', T).map(function (x) { return x.char; }).join(' ') + ' · ' + hanjaDoneCount('ryeoeun', T) + '/2', 'korean'),
        studyMini('yeorip', '영어 · ' + [0, 1, 2].filter(function (i) { return store.get('eng3_yeorip_' + T + '_' + i) != null; }).length + '/3', 'english'),
        studyMini('yeorip', '국어 ' + korDoneCount('yeorip', T) + '/2 · 한자 ' + hanjaDoneCount('yeorip', T) + '/2', 'korean')
      )
    ));
    return wrap;
  }

  /* ================= 캘린더 ================= */
  function seg(items, current, prefix) {
    const box = h('div', { class: 'seg' });
    items.forEach(function (it) {
      box.appendChild(h('button', { type: 'button', class: it[0] === current ? 'on' : '', 'data-act': prefix + ':' + it[0], text: it[1] }));
    });
    return box;
  }
  function layoutLanes(evs) {
    const items = evs.map(function (e) { return { ev: e, start: toMin(e.start), end: toMin(e.end), lane: 0, lanes: 1 }; });
    items.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    const laneEnds = [];
    items.forEach(function (it) {
      let lane = 0;
      while (lane < laneEnds.length && laneEnds[lane] > it.start) lane++;
      it.lane = lane;
      laneEnds[lane] = it.end;
    });
    const lanes = Math.max(1, laneEnds.length);
    items.forEach(function (it) { it.lanes = lanes; });
    return items;
  }
  function layoutLanesAll(evs) {
    const items = evs.map(function (e) { return { ev: e, start: toMin(e.start), end: toMin(e.end), lane: 0, lanes: 1 }; });
    items.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    const laneEnds = [];
    items.forEach(function (it) {
      let lane = 0;
      while (lane < laneEnds.length && laneEnds[lane] > it.start) lane++;
      it.lane = lane;
      laneEnds[lane] = it.end;
    });
    items.forEach(function (it) { it.lanes = Math.max(1, laneEnds.length); });
    return items;
  }
  function pctTop(t) { return Math.max(0, Math.min(100, ((toMin(t) - DAY_START) / (DAY_END - DAY_START)) * 100)); }
  function pctHeight(a, b) { return Math.max(4, Math.min(100, ((toMin(b) - toMin(a)) / (DAY_END - DAY_START)) * 100)); }

  function monthGrid(firstOfMonth) {
    const start = addDays(firstOfMonth, -dow(firstOfMonth));
    const cells = [];
    for (let i = 0; i < 42; i++) cells.push(addDays(start, i));
    if (cells[35].slice(0, 7) !== firstOfMonth.slice(0, 7)) cells.length = 35;
    return cells;
  }

  function monthView(child) {
    const card = h('div', { class: 'cal-card' });
    card.appendChild(h('div', { class: 'cal-month' },
      h('b', { text: fmtMonthTitle(S.calMonth) })
    ));
    const head = h('div', { class: 'cal-week-head' });
    ['일', '월', '화', '수', '목', '금', '토'].forEach(function (w) {
      head.appendChild(h('div', { class: w === '일' ? 'sun' : '', text: w }));
    });
    card.appendChild(head);
    const grid = h('div', { class: 'cal-grid' });
    monthGrid(S.calMonth).forEach(function (d) {
      const inMonth = d.slice(0, 7) === S.calMonth.slice(0, 7);
      const hol = holidayOf(d);
      const cell = h('button', {
        type: 'button',
        class: 'cal-cell' + (inMonth ? '' : ' other') + (d === T ? ' today' : '') + (dow(d) === 0 ? ' sun' : '') + (hol ? ' holiday' : ''),
        'data-act': 'open-day:' + d,
        'aria-label': s2d(d).getUTCMonth() + 1 + '월 ' + s2d(d).getUTCDate() + '일' + (hol ? ' ' + hol : '')
      });
      cell.appendChild(h('div', { class: 'cal-num', text: String(s2d(d).getUTCDate()) }));
      if (hol) cell.appendChild(h('div', { class: 'cal-hol', title: hol, text: holidayShort(hol) }));
      const track = h('div', { class: 'cal-track' });
      layoutLanes(eventsOn(d, child)).forEach(function (item) {
        const ev = item.ev;
        const w = 100 / item.lanes;
        track.appendChild(h('div', {
          class: 'cal-ev ' + (ev.cancelled ? 'off' : KIDS[ev.child].theme),
          style: 'top:' + pctTop(ev.start) + '%;height:' + pctHeight(ev.start, ev.end) + '%;left:' + (item.lane * w) + '%;width:' + (w - 2) + '%',
          text: ev.title
        }));
      });
      cell.appendChild(track);
      grid.appendChild(cell);
    });
    card.appendChild(grid);
    return card;
  }

  function weekView(child) {
    const start = weekStart(S.calAnchor);
    const end = addDays(start, 6);
    const card = h('div', { class: 'cal-card' });
    const m1 = s2d(start).getUTCMonth() + 1, m2 = s2d(end).getUTCMonth() + 1;
    card.appendChild(h('div', { class: 'cal-month' },
      h('b', { text: m1 === m2 ? fmtMonthTitle(start) : m1 + '월 – ' + m2 + '월' }),
      h('span', { text: fmtDateShort(start) + ' – ' + fmtDateShort(end) })
    ));
    const heads = h('div', { class: 'wk-col-heads' });
    heads.appendChild(h('div'));
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      const hol = holidayOf(d);
      heads.appendChild(h('div', { class: (d === T ? 'today' : '') + (dow(d) === 0 ? ' sun' : '') + (hol ? ' hol' : ''), title: hol || null },
        h('b', { text: String(s2d(d).getUTCDate()) }), WEEKDAYS[dow(d)],
        hol ? h('span', { class: 'wk-hol', text: holidayShort(hol) }) : null
      ));
    }
    const inner = h('div', { class: 'wk-inner' });
    inner.appendChild(heads);
    const wrap = h('div', { class: 'wk-wrap' });
    const times = h('div', { class: 'wk-times' });
    for (let m = DAY_START; m <= DAY_END; m += 120) {
      times.appendChild(h('span', { style: 'top:' + (((m - DAY_START) / (DAY_END - DAY_START)) * 100) + '%', text: String(Math.floor(m / 60)) }));
    }
    wrap.appendChild(times);
    const cols = h('div', { class: 'wk-cols' });
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      const col = h('div', { class: 'wk-col' + (d === T ? ' today' : '') });
      const lines = h('div', { class: 'wk-grid-lines' });
      for (let m = DAY_START + 120; m < DAY_END; m += 120) {
        lines.appendChild(h('i', { style: 'top:' + (((m - DAY_START) / (DAY_END - DAY_START)) * 100) + '%' }));
      }
      col.appendChild(lines);
      layoutLanes(eventsOn(d, child)).forEach(function (item) {
        const ev = item.ev;
        const w = 100 / item.lanes;
        col.appendChild(h('button', {
          type: 'button',
          class: 'wk-ev ' + (ev.cancelled ? 'off' : KIDS[ev.child].theme) + (item.lanes >= 3 ? ' lanes-' + Math.min(item.lanes, 5) : ''),
          style: 'top:' + pctTop(ev.start) + '%;height:' + pctHeight(ev.start, ev.end) + '%;left:' + (item.lane * w) + '%;width:' + (w - 3) + '%',
          'data-act': 'open-event:' + ev.id + ':' + d,
          text: ev.title
        }));
      });
      cols.appendChild(col);
    }
    wrap.appendChild(cols);
    inner.appendChild(wrap);
    card.appendChild(h('div', { class: 'wk-scroll' }, inner));
    return card;
  }

  function legend() {
    return h('div', { class: 'cal-legend' },
      h('span', null, h('i', { style: 'background:#EB5A41' }), '김려은'),
      h('span', null, h('i', { style: 'background:#2F7CF6' }), '김여립'),
      h('span', null, h('i', { style: 'background:repeating-linear-gradient(135deg,#B91C1C 0 3px,rgba(185,28,28,.35) 3px 6px)' }), '휴강')
    );
  }

  function parentCalendar() {
    const wrap = h('div');
    wrap.appendChild(filterRow());
    wrap.appendChild(h('div', { class: 'cal-tools' },
      seg([['month', '월간'], ['week', '주간']], S.calMode, 'cal-mode'),
      h('div', { class: 'cal-nav' },
        h('button', { class: 'icon-btn', type: 'button', 'data-act': 'cal-prev', 'aria-label': '이전' }, icon('left')),
        h('button', { class: 'icon-btn', type: 'button', 'data-act': 'cal-next', 'aria-label': '다음' }, icon('right'))
      )
    ));
    const child = S.filter === 'all' ? null : S.filter;
    wrap.appendChild(S.calMode === 'month' ? monthView(child) : weekView(child));
    wrap.appendChild(legend());
    return wrap;
  }

  /* ================= 부모 · 챌린지 ================= */
  function parentChallenge() {
    const wrap = h('div');
    KID_ORDER.forEach(function (c) {
      const p = missionProgress(c, T);
      wrap.appendChild(h('div', { class: 'sec', style: 'margin-top:' + (c === 'ryeoeun' ? '8px' : '26px') },
        stampCard(c),
        h('div', { style: 'display:flex;gap:8px;margin-top:12px' },
          h('button', { class: 'btn ghost sm', type: 'button', 'data-act': 'open-kid:' + c + ':challenge' }, KIDS[c].name + ' 미션 ' + p.done + '/' + p.total),
          h('button', { class: 'btn dark sm', type: 'button', 'data-act': 'redeem:' + c, disabled: boardInfo(c).reward < 1 }, '보상 ' + Math.max(0, boardInfo(c).reward) + '개')
        )
      ));
    });
    return wrap;
  }

  /* ================= 부모 · 영어 ================= */
  function parentEnglish() {
    const wrap = h('div');
    const review = reviewWordsFor('ryeoeun', T).length;
    const score = engTestScore(T);
    wrap.appendChild(h('div', { class: 'sec', style: 'margin-top:8px' },
      h('div', { class: 'hero coral', style: 'margin-top:0' },
        h('div', { class: 'hero-kicker', text: '김려은 · 영어' }),
        h('div', { class: 'hero-title', text: '오늘 영어' }),
        h('div', { class: 'tiles' },
          tile('새 단어', '20개'),
          tile('복습', review + '개'),
          tile('단어 퀴즈', score || '아직')
        ),
        h('div', { class: 'progress-line' }, h('i', { style: 'width:' + Math.min(100, (engSeen('ryeoeun', T) / 20) * 100) + '%' }))
      ),
      h('div', { style: 'margin-top:12px' },
        h('button', { class: 'btn coral', type: 'button', 'data-act': 'open-kid:ryeoeun:english' }, '김려은 영어 열기')
      )
    ));

    const daySet = yeoEngForDay(T);
    const yeoDone = [0, 1, 2].filter(function (i) { return store.get('eng3_yeorip_' + T + '_' + i) != null; }).length;
    wrap.appendChild(h('div', { class: 'sec' },
      h('div', { class: 'hero blue', style: 'margin-top:0' },
        h('div', { class: 'hero-kicker', text: '김여립 · 영어' }),
        h('div', { class: 'hero-title', text: '오늘 표현 3개' }),
        h('div', { class: 'hero-time', text: yeoDone + ' / 3' })
      ),
      h('div', { class: 'mini-card', style: 'margin-top:12px' },
        h('div', { class: 'mini-body', text: '“' + daySet.pron.sentence + '”' })
      ),
      h('div', { style: 'margin-top:12px' },
        h('button', { class: 'btn blue', type: 'button', 'data-act': 'open-kid:yeorip:english' }, '김여립 영어 열기')
      )
    ));
    return wrap;
  }

  /* ================= 부모 · 국어·한자 ================= */
  function parentKorean() {
    const wrap = h('div');
    KID_ORDER.forEach(function (c) {
      const chars = hanjaForDay(c, T);
      const learned = learnedHanja(c);
      const tiles = [];
      if (c === 'yeorip') tiles.push(tile('국어', korDoneCount(c, T) + '/2'));
      tiles.push(tile('한자', hanjaDoneCount(c, T) + '/2'));
      tiles.push(tile('8급 한자', learned + '/' + D.HANJA.length));
      wrap.appendChild(h('div', { class: 'sec', style: 'margin-top:' + (c === 'ryeoeun' ? '8px' : '26px') },
        h('div', { class: 'hero ' + KIDS[c].theme, style: 'margin-top:0' },
          h('div', { class: 'hero-kicker', text: KIDS[c].name + (c === 'ryeoeun' ? ' · 한자 8급' : ' · 국어·한자 8급') }),
          h('div', { class: 'hero-title', text: chars[0].char + ' ' + chars[1].char }),
          h('div', { class: 'tiles' + (c === 'yeorip' ? '' : ' tiles-2') }, tiles)
        ),
        h('div', { style: 'margin-top:12px' },
          h('button', { class: 'btn ' + KIDS[c].theme, type: 'button', 'data-act': 'open-kid:' + c + ':korean' }, KIDS[c].name + (c === 'ryeoeun' ? ' 한자 열기' : ' 국어·한자 열기'))
        )
      ));
    });
    return wrap;
  }

  /* ================= 부모 · 관리 ================= */
  function formMsgNode() { return h('div', { id: 'form-msg', style: 'font-size:13.5px;font-weight:600;color:#b91c1c;margin:-4px 0 10px;min-height:0' }); }

  function formCard() {
    const form = h('form', { id: 'add-form' });
    const childSel = h('select', { class: 'select', name: 'child' });
    KID_ORDER.forEach(function (c) { childSel.appendChild(h('option', { value: c, text: KIDS[c].name })); });
    childSel.value = S.formChild;
    form.appendChild(h('div', { class: 'field' }, h('label', { text: '아이' }), childSel));
    form.appendChild(h('div', { class: 'field' }, h('label', { text: '일정 이름' }), h('input', { class: 'input', name: 'title', type: 'text', placeholder: '예: 태권도', autocomplete: 'off' })));
    const rep = h('select', { class: 'select', name: 'repeat' },
      h('option', { value: 'once', text: '이 날 한 번만' }),
      h('option', { value: 'weekly', text: '매주 반복' })
    );
    form.appendChild(h('div', { class: 'field' }, h('label', { text: '반복' }), rep));
    form.appendChild(h('div', { class: 'field' }, h('label', { text: '날짜' }), h('input', { class: 'input', name: 'date', type: 'date', value: T })));
    const days = h('div', { class: 'field' }, h('label', { text: '요일 (매주 반복일 때)' }));
    const pick = h('div', { class: 'weekday-pick' });
    ['일', '월', '화', '수', '목', '금', '토'].forEach(function (w, i) {
      pick.appendChild(h('button', { type: 'button', class: S.formDays.indexOf(i) >= 0 ? 'on' : '', 'data-act': 'form-day:' + i, text: w }));
    });
    days.appendChild(pick);
    form.appendChild(days);
    form.appendChild(h('div', { class: 'row2' },
      h('div', { class: 'field' }, h('label', { text: '시작' }), h('input', { class: 'input', name: 'start', type: 'time', value: '15:30' })),
      h('div', { class: 'field' }, h('label', { text: '끝' }), h('input', { class: 'input', name: 'end', type: 'time', value: '17:00' }))
    ));
    form.appendChild(h('div', { class: 'field' }, h('label', { text: '장소' }), h('input', { class: 'input', name: 'place', type: 'text', placeholder: '선택', autocomplete: 'off' })));
    form.appendChild(h('div', { class: 'field' },
      h('div', { class: 'switch-row' },
        h('div', { style: 'font-size:15px;font-weight:700', text: '이 날은 휴강' }),
        h('button', { type: 'button', id: 'form-cancel-sw', class: 'switch', 'data-act': 'form-cancel-toggle', 'aria-label': '휴강 여부' }, h('i'))
      )
    ));
    form.appendChild(formMsgNode());
    form.appendChild(h('button', { type: 'submit', class: 'btn dark' }, '일정 추가'));
    return h('div', { class: 'sheet-block', style: 'border-radius:20px;padding:16px;background:#fff' }, form);
  }

  function engwriteCard() {
    const decision = store.get('engwrite_decision');
    const box = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '영어글쓰기 확인' })),
      h('div', { class: 'warn-card' },
        h('div', { style: 'font-weight:800;font-size:15px;color:#6b5626', text: '2/23(화)이 마지막 수업인가요?' })
      )
    );
    if (decision === 'last') {
      box.appendChild(h('div', { class: 'mini-card', style: 'margin-top:10px' }, h('div', { class: 'mini-body', text: '2/23이 마지막 수업' }),
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'engwrite:reset', style: 'margin-top:8px' }, '되돌리기')));
    } else if (decision === 'extend') {
      box.appendChild(h('div', { class: 'mini-card', style: 'margin-top:10px' }, h('div', { class: 'mini-body', text: '3월까지 계속' }),
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'engwrite:reset', style: 'margin-top:8px' }, '되돌리기')));
    } else {
      box.appendChild(h('div', { style: 'display:flex;gap:8px;margin-top:10px' },
        h('button', { class: 'btn ghost sm', type: 'button', 'data-act': 'engwrite:last' }, '2/23이 마지막'),
        h('button', { class: 'btn dark sm', type: 'button', 'data-act': 'engwrite:extend' }, '3월까지 계속')
      ));
    }
    return box;
  }

  function offRow(ev) {
    const row = h('div', { class: 'manage-item' });
    row.appendChild(h('div', { class: 'manage-main' },
      h('div', { class: 'manage-t' }, childDot(ev.child), ' ', ev.title),
      h('div', { class: 'manage-s', text: fmtDateShort(ev.date) + ' ' + fmtTime(ev.start) + ' · ' + KIDS[ev.child].name + (ev.place ? ' · ' + ev.place : '') })
    ));
    row.appendChild(h('button', { type: 'button', class: 'switch' + (ev.cancelled ? ' on' : ''), 'data-act': 'toggle-cancel:' + ev.id + ':' + ev.date, 'aria-label': ev.title + ' 휴강 전환' }, h('i')));
    return row;
  }

  function offManageCard() {
    const wrap = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '휴강 관리 · 2주' }))
    );
    const box = h('div');
    let n = 0;
    for (let i = 0; i < 16 && n < 16; i++) {
      const d = addDays(T, i);
      eventsOn(d).forEach(function (ev) {
        if (n >= 16) return;
        n++;
        box.appendChild(offRow(ev));
      });
    }
    if (!n) box.appendChild(h('div', { class: 'ev-empty', text: '앞으로 2주 일정 없음' }));
    wrap.appendChild(box);
    return wrap;
  }

  function rewardCard() {
    const wrap = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '보상' }))
    );
    KID_ORDER.forEach(function (c) {
      const b = boardInfo(c);
      wrap.appendChild(h('div', { class: 'manage-item' },
        h('div', { class: 'manage-main' },
          h('div', { class: 'manage-t' }, childDot(c), ' ', KIDS[c].name),
          h('div', { class: 'manage-s', text: '스탬프 ' + b.total + '개 · 보상 ' + Math.max(0, b.reward) + '개' })
        ),
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'redeem:' + c, disabled: b.reward < 1 }, b.reward > 0 ? '보상 받기' : '모으는 중')
      ));
    });
    return wrap;
  }

  function customListCard() {
    const rules = customRules();
    if (!rules.length) return h('div');
    const wrap = h('div', { class: 'sec' }, h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '내가 추가한 일정' })));
    rules.forEach(function (r) {
      const when = r.dates ? fmtDateShort(r.dates[0]) : (r.days || []).map(function (d) { return WEEKDAYS[d]; }).join('·') + '요일 · ' + fmtDateShort(r.from) + '부터';
      wrap.appendChild(h('div', { class: 'manage-item' },
        h('div', { class: 'manage-main' },
          h('div', { class: 'manage-t' }, childDot(r.child), ' ', r.title),
          h('div', { class: 'manage-s', text: when + ' ' + fmtTime(r.start) + ' – ' + fmtTime(r.end) + (r.place ? ' · ' + r.place : '') })
        ),
        h('div', { class: 'manage-tools' },
          h('button', { class: 'tiny-btn warn', type: 'button', 'data-act': 'delete-custom:' + r.id }, '삭제')
        )
      ));
    });
    return wrap;
  }

  function resetCard() {
    return h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '데이터' })),
      h('div', { class: 'info-card', style: 'background:#fbf2f0;border-color:#f0d8d2;color:#7a3a2f' },
        h('div', { text: '모든 기록·추가한 일정·과제를 지워요. 되돌릴 수 없어요.' }),
        h('button', { class: 'btn ghost sm', type: 'button', 'data-act': 'reset-ask', style: 'margin-top:10px;background:#fff' }, '데이터 초기화')
      )
    );
  }

  function gameLockCard() {
    const wrap = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '게임 잠금 설정' })),
      h('div', { class: 'info-card', style: 'margin-bottom:10px', text: '어제 영어·한자·과제를 다 하면 오늘 게임이 열려요.' })
    );
    KID_ORDER.forEach(function (c) {
      const st = window.KidsGameLock ? window.KidsGameLock.status(c, T) : { open: false, override: null, source: 'auto', missing: [] };
      const row = h('div', { class: 'manage-item', style: 'flex-direction:column;align-items:stretch;gap:10px' });
      row.appendChild(h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' },
        h('div', { class: 'manage-t' }, childDot(c), ' ', KIDS[c].name),
        h('span', { class: 'lock-badge ' + (st.open ? 'open' : 'locked'), text: window.KidsGameLock ? window.KidsGameLock.statusLabel(st) : '' })
      ));
      if (!st.open && st.source !== 'lock' && st.missing && st.missing.length) {
        row.appendChild(h('div', { class: 'manage-s', text: '어제 남은 일과: ' + st.missing.join(' · ') }));
      }
      const seg = h('div', { class: 'seg3 lock-seg', role: 'group', 'aria-label': KIDS[c].name + ' 게임 잠금 설정' });
      [['auto', '자동 (어제 완료)'], ['open', '오늘만 열기'], ['lock', '오늘만 잠그기']].forEach(function (opt) {
        const on = opt[0] === 'auto' ? !st.override : st.override === opt[0];
        const btn = h('button', {
          type: 'button',
          class: 'seg3-btn ' + opt[0] + (on ? ' on' : ''),
          'data-act': 'game-lock:' + c + ':' + opt[0],
          'aria-pressed': on ? 'true' : 'false',
          text: opt[1]
        });
        seg.appendChild(btn);
      });
      row.appendChild(seg);
      wrap.appendChild(row);
    });
    return wrap;
  }

  function pinCard() {
    const cfg = configPin();
    const has = !!storedPin();
    const card = h('div', { class: 'info-card' });
    if (cfg) {
      card.appendChild(h('div', { text: '가족 PIN이 config.js에 설정되어 있어요.' }));
    } else if (has) {
      card.appendChild(h('div', { text: '부모 PIN 4자리가 설정되어 있어요. 아이 전용 화면에서 🔒 부모를 누르면 PIN을 물어요.' }));
      card.appendChild(h('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' },
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'pin-change' }, 'PIN 변경'),
        h('button', { class: 'tiny-btn warn', type: 'button', 'data-act': 'pin-off-ask' }, 'PIN 끄기')
      ));
    } else {
      card.appendChild(h('div', { text: '부모 PIN이 아직 없어요. 아이 전용 화면에서 🔒 부모를 처음 누를 때 4자리를 정해요.' }));
      card.appendChild(h('div', { style: 'margin-top:10px' },
        h('button', { class: 'tiny-btn', type: 'button', 'data-act': 'pin-set' }, 'PIN 설정')
      ));
    }
    if (DEDICATED) {
      card.appendChild(h('div', { style: 'margin-top:10px' },
        h('button', { class: 'btn ghost sm', type: 'button', 'data-act': 'relock' }, '🔒 지금 다시 잠그기')
      ));
    }
    return h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '부모 PIN' })),
      card,
      h('div', { class: 'info-card', style: 'margin-top:8px' },
        h('div', { text: '아이 폰 홈 화면 주소' }),
        h('div', { text: '려은 · .../schedule-kids/rye.html' }),
        h('div', { text: '여립 · .../schedule-kids/yeo.html' })
      )
    );
  }

  function parentManage() {
    const wrap = h('div');
    wrap.appendChild(h('div', { class: 'sec', style: 'margin-top:8px' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '일정 추가' })),
      formCard()
    ));
    wrap.appendChild(engwriteCard());
    wrap.appendChild(offManageCard());
    wrap.appendChild(rewardCard());
    wrap.appendChild(customListCard());
    wrap.appendChild(gameLockCard());
    wrap.appendChild(pinCard());
    wrap.appendChild(h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title', text: '휴강 · 방학 안내' })),
      h('div', { class: 'info-card' },
        h('div', { text: '· 12/29(화) 려은 과학 · 여립 올림영어 휴강' }),
        h('div', { text: '· 여립 올림영어 1/3부터 화·목·금 15:00–17:00 (첫 수업 1/5 화)' }),
        h('div', { text: '· 여립 할아버지수학 1/3부터 월·수 15:00–17:00 (첫 수업 1/4 월)' }),
        h('div', { text: '· 2/22~28 논술·필독서 방학' }),
        h('div', { text: '· 졸업식 1/7(목) 오전' })
      )
    ));
    wrap.appendChild(resetCard());
    return wrap;
  }

  /* ================= 아이 화면 ================= */
  function isLockedKid() { return !!(DEDICATED && S.locked); }
  function kidHead() {
    const kid = KIDS[S.kid];
    const locked = isLockedKid();
    return h('div', { class: 'page-head' },
      h('div', { class: 'head-top' },
        h('div', null,
          h('div', { class: 'head-date', text: fmtDateLong(T) }),
          h('div', { class: 'head-title' }, h('span', { class: 'who-' + kid.theme, text: kid.name }), '의 일정'),
          gameLinks()
        ),
        locked
          ? h('button', { class: 'pill-btn lock-btn', type: 'button', 'data-act': 'pin-open', 'aria-label': '부모 메뉴 열기 (PIN)' }, '🔒 부모')
          : h('button', { class: 'pill-btn', type: 'button', 'data-act': 'to-parent' }, '부모 보기')
      )
    );
  }
  function kidSwitch() {
    if (isLockedKid()) return h('span');
    const row = h('div', { class: 'filters' });
    KID_ORDER.forEach(function (c) {
      row.appendChild(h('button', {
        class: 'chip themed ' + KIDS[c].theme + (S.kid === c ? ' on' : ''),
        type: 'button', 'data-act': 'set-kid:' + c
      }, childDot(c), KIDS[c].name));
    });
    return row;
  }
  function kidTabs() {
    const tabs = [['today', '오늘'], ['challenge', '챌린지'], ['english', '영어'], ['korean', S.kid === 'yeorip' ? '국어·한자' : '한자']];
    const row = h('div', { class: 'filters compact kid-tabs' });
    tabs.forEach(function (it) {
      row.appendChild(h('button', {
        class: 'chip' + (S.kidTab === it[0] ? ' on' : ''),
        type: 'button', 'data-act': 'kid-tab:' + it[0]
      }, it[1]));
    });
    if (gameBlocked()) {
      row.appendChild(h('button', { class: 'chip jump-chip locked', type: 'button', 'data-act': 'game-locked', 'aria-label': '비스킷 점프 잠김' }, '🔒 비스킷 점프'));
      row.appendChild(h('button', { class: 'chip jump-chip scratch-chip locked', type: 'button', 'data-act': 'game-locked', 'aria-label': '비스킷 스크래치 잠김' }, '🔒 비스킷 스크래치'));
      row.appendChild(h('button', { class: 'chip jump-chip tetris-chip locked', type: 'button', 'data-act': 'game-locked', 'aria-label': '비스킷 테트리스 잠김' }, '🔒 비스킷 테트리스'));
    } else {
      row.appendChild(h('a', {
        class: 'chip jump-chip', href: gameHref('biscuit-jump/index.html'),
        'aria-label': '비스킷 점프 게임 열기'
      }, '🐾 비스킷 점프'));
      row.appendChild(h('a', {
        class: 'chip jump-chip scratch-chip', href: gameHref('biscuit-scratch/index.html'),
        'aria-label': '비스킷 스크래치 리듬게임 열기'
      }, '🎵 비스킷 스크래치'));
      row.appendChild(h('a', {
        class: 'chip jump-chip tetris-chip', href: gameHref('biscuit-tetris/index.html'),
        'aria-label': '비스킷 테트리스 게임 열기'
      }, '🐱 비스킷 테트리스'));
    }
    return row;
  }

  function tile(k, v, s) {
    return h('div', { class: 'tile' },
      h('div', { class: 'tile-k', text: k }),
      h('div', { class: 'tile-v', text: v }),
      s ? h('div', { class: 'tile-s', text: s }) : null
    );
  }
  function block(title, body, italic) {
    return h('div', { class: 'fc-block' },
      h('div', { class: 'fc-block-t', text: title }),
      h('div', { class: italic ? 'fc-ex' : 'fc-block-b', text: body })
    );
  }

  /* ---------- 려은 영어: 1단계 플래시카드 20장 → 2단계 단어 퀴즈 ---------- */
  function posLabel(p) {
    const map = { '형': '형용사', '동': '동사', '명': '명사', '부': '부사', '명·동': '명사·동사', '동·명': '동사·명사', '명·형': '명사·형용사', '동·형': '동사·형용사', '형·동': '형용사·동사' };
    return map[p] || p;
  }

  function flashCard(card, pos, total) {
    const isNew = card.kind === 'new';
    const word = card.word;
    const box = h('div', { class: 'fc-card' });
    box.appendChild(h('div', { class: 'fc-progress' }, h('i', { style: 'width:' + Math.round((pos / total) * 100) + '%' })));
    box.appendChild(h('div', { class: 'fc-meta' },
      h('span', { class: 'fc-count', text: isNew ? (card.idx + 1) + ' / 20' : '복습' })
    ));
    const soundBtn = h('button', { class: 'sound-btn', type: 'button', 'data-act': 'play-word:' + word.w, 'data-play': 'w:' + word.w, 'aria-label': word.w + ' 발음 듣기' }, icon('sound'));
    if (!S.flipped) {
      box.appendChild(h('div', { class: 'fc-face', 'data-act': 'flip' },
        h('div', { class: 'fc-word', text: word.w })
      ));
      box.appendChild(h('div', { class: 'fc-actions' },
        h('button', { class: 'sound-btn wide', type: 'button', 'data-act': 'play-word:' + word.w, 'data-play': 'w:' + word.w, 'aria-label': word.w + ' 발음 듣기' }, icon('sound'), h('span', { text: '듣기' })),
        h('button', { class: 'btn coral', type: 'button', 'data-act': 'flip' }, '뜻 보기')
      ));
    } else {
      const back = h('div', { class: 'fc-face fc-back' });
      back.appendChild(h('div', { class: 'fc-back-word' }, word.w, soundBtn));
      back.appendChild(h('div', { class: 'fc-meaning-big', text: word.m }));
      back.appendChild(h('div', { class: 'fc-pos-big', text: posLabel(word.pos) }));
      if (word.der && word.der.length) back.appendChild(block('파생어', word.der.join('  ·  ')));
      if (word.col && word.col.length) back.appendChild(block('자주 붙는 표현', word.col.join('  ·  ')));
      back.appendChild(block('예문', word.ex, true));
      back.appendChild(h('div', { class: 'fc-ex-ko', text: word.exKo }));
      box.appendChild(back);
      box.appendChild(h('div', { class: 'fc-actions' },
        h('button', { class: 'btn ghost', type: 'button', 'data-act': 'deck-unknown' }, '몰라요'),
        h('button', { class: 'btn coral', type: 'button', 'data-act': 'deck-known' }, '알아요')
      ));
    }
    return box;
  }

  function deckDoneCard() {
    const score = engTestScore(T);
    return h('div', { class: 'fc-card' },
      h('div', { class: 'fc-face' },
        h('div', { class: 'done-badge', text: '1단계 플래시카드 완료' }),
        h('div', { class: 'fc-word', text: '20 / 20' }),
        h('div', { class: 'done-sub', text: score ? '단어 퀴즈 ' + score : '이제 단어 퀴즈로 확인해요' })
      ),
      h('div', { class: 'fc-actions' },
        h('button', { class: 'btn coral big', type: 'button', 'data-act': 'start-test' }, score ? '단어 퀴즈 다시 보기' : '퀴즈 시작')
      ),
      h('div', { class: 'fc-actions' },
        h('button', { class: 'btn ghost', type: 'button', 'data-act': 'deck-restart' }, '처음부터')
      )
    );
  }

  function testQuestions(date) {
    return engPoolFor(date).map(function (w, i) {
      return { word: w, q: meaningQuestion(w, i + 3) };
    });
  }

  function testScreen() {
    const qs = testQuestions(T);
    if (!S.test) S.test = { idx: 0, correct: 0, answered: false };
    const wrap = h('div', { class: 'sec' });
    if (S.test.idx >= qs.length) {
      const score = store.get('eng_test_ryeoeun_' + T) || (S.test.correct + '/' + qs.length);
      wrap.appendChild(h('div', { class: 'fc-card' },
        h('div', { class: 'fc-face' },
          h('div', { class: 'quiz-q', text: '오늘의 단어 퀴즈' }),
          h('div', { class: 'fc-word', text: score }),
          h('div', { class: 'fc-hint', text: S.test.correct >= 16 ? '아주 좋아요!' : '틀린 단어는 복습에 담겼어요' })
        ),
        h('div', { class: 'fc-actions' },
          h('button', { class: 'btn ghost', type: 'button', 'data-act': 'test-restart' }, '다시 보기'),
          h('button', { class: 'btn coral', type: 'button', 'data-act': 'close-test' }, '플래시카드로')
        )
      ));
      return wrap;
    }
    const q = qs[S.test.idx];
    const card = h('div', { class: 'fc-card' });
    card.appendChild(h('div', { class: 'fc-progress' }, h('i', { style: 'width:' + Math.round((S.test.idx / qs.length) * 100) + '%' })));
    card.appendChild(h('div', { class: 'fc-meta' },
      h('span', { class: 'fc-count', text: (S.test.idx + 1) + ' / ' + qs.length }),
      h('span', { class: 'fc-chip', text: '2단계 · 단어 퀴즈' })
    ));
    card.appendChild(h('div', { class: 'fc-face', style: 'min-height:150px' },
      h('div', { class: 'quiz-q', text: '이 단어의 뜻은?' }),
      h('div', { class: 'quiz-word', text: q.word.w })
    ));
    const opts = h('div', { class: 'quiz-opts' });
    q.q.options.forEach(function (o, i) {
      opts.appendChild(h('button', { class: 'opt', type: 'button', 'data-act': 'test-answer:' + i }, o));
    });
    card.appendChild(opts);
    wrap.appendChild(card);
    return wrap;
  }

  function rootsCard() {
    const r = rootForWeek(T);
    const box = h('div', { class: 'fc-card', style: 'margin-top:12px' });
    box.appendChild(h('button', { type: 'button', class: 'mini-head', 'data-act': 'roots-toggle', style: 'width:100%' },
      h('span', { class: 'mini-name', text: '이번 주 어근 · ' + r.root }),
      h('span', { class: 'mini-stamp', style: 'margin-left:auto', text: S.rootsOpen ? '접기' : '보기' })
    ));
    if (S.rootsOpen) {
      box.appendChild(h('div', { class: 'mini-body', text: r.mean }));
      const list = h('div', { style: 'margin-top:10px;display:flex;flex-direction:column;gap:6px' });
      r.words.forEach(function (w) {
        list.appendChild(h('div', { class: 'fc-block', style: 'margin-top:0' },
          h('div', { class: 'fc-block-b', text: w[0] }),
          h('div', { class: 'fc-ex-ko', text: w[1] })
        ));
      });
      box.appendChild(list);
    }
    return box;
  }

  function kidEnglishRyeoeun() {
    const wrap = h('div');
    const seen = Math.min(20, engSeen('ryeoeun', T));
    const review = reviewWordsFor('ryeoeun', T).length;
    const score = engTestScore(T);
    const inQuiz = !!S.test;
    wrap.appendChild(h('div', { class: 'hero coral', style: 'margin-top:12px' },
      h('div', { class: 'hero-kicker', text: '김려은 · 오늘 영어' }),
      h('div', { class: 'hero-title', text: inQuiz ? '2 · 단어 퀴즈' : '1 · 플래시카드' }),
      h('div', { class: 'tiles' },
        tile('플래시카드', seen + '/20'),
        tile('복습', review + '개'),
        tile('단어 퀴즈', score || '아직')
      ),
      h('div', { class: 'progress-line' }, h('i', { style: 'width:' + Math.round(((inQuiz ? 1 : seen / 20) * 100)) + '%' }))
    ));

    if (S.test) {
      wrap.appendChild(testScreen());
      return wrap;
    }

    const cards = deckFor(T);
    const pos = Math.min(deckPos(), cards.length);
    const sec = h('div', { class: 'sec' });
    sec.appendChild(h('div', { class: 'sec-head' },
      h('div', { class: 'sec-title' }, '플래시카드', h('span', { class: 'count', text: seen + '/20' }))
    ));
    sec.appendChild(pos >= cards.length ? deckDoneCard() : flashCard(cards[pos], pos, cards.length));
    wrap.appendChild(sec);
    wrap.appendChild(h('div', { class: 'sec' }, rootsCard()));
    return wrap;
  }

  /* ---------- 여립 영어 ---------- */
  const ACCENTS = [['us', '미국', 'en-US'], ['gb', '영국', 'en-GB'], ['in', '인도', 'en-IN']];
  function maskWord(word) {
    return word.split('').map(function (c, i) {
      return (i % 2 === 0 || i === word.length - 1) ? c : '_';
    }).join('');
  }

  function yeoPronCard(set) {
    const picked = store.get('eng3_yeorip_' + T + '_0');
    const dayIdx = D.YEO_ENG.indexOf(set);
    const box = h('div', { class: 'fc-card', style: 'margin-bottom:12px' });
    box.appendChild(h('div', { class: 'fc-meta' },
      h('span', { class: 'fc-count', text: '1 · 발음 듣기' }),
      picked != null ? h('span', { class: 'fc-chip', text: '완료' }) : null
    ));
    box.appendChild(h('div', { class: 'fc-face', style: 'min-height:130px' },
      h('div', { style: 'font-size:20px;font-weight:800;line-height:1.35;letter-spacing:-0.4px', text: set.pron.sentence })
    ));
    const row = h('div', { class: 'accent-row' });
    ACCENTS.forEach(function (a) {
      row.appendChild(h('button', { class: 'accent-btn', type: 'button', 'data-act': 'play-pron:' + a[0], 'data-play': 'yp:' + a[0] + ':' + dayIdx }, icon('sound'), h('span', { text: a[1] })));
    });
    box.appendChild(row);
    box.appendChild(h('div', { class: 'quiz-q', style: 'margin-top:12px', text: '뜻 고르기' }));
    const opts = h('div', { class: 'quiz-opts' });
    set.pron.choices.forEach(function (c, i) {
      const cls = 'opt' + (picked != null ? (i === set.pron.answer ? ' correct' : (String(picked) === String(i) ? ' wrong' : '')) : '');
      opts.appendChild(h('button', { class: cls, type: 'button', 'data-act': picked != null ? 'noop' : 'yeo-pron:' + i }, c));
    });
    box.appendChild(opts);
    return box;
  }

  function yeoSpellCard(set) {
    const done = store.get('eng3_yeorip_' + T + '_1');
    const dayIdx = D.YEO_ENG.indexOf(set);
    const box = h('div', { class: 'fc-card', style: 'margin-bottom:12px' });
    box.appendChild(h('div', { class: 'fc-meta' },
      h('span', { class: 'fc-count', text: '2 · 스펠' }),
      done ? h('span', { class: 'fc-chip', text: '완료' }) : null
    ));
    box.appendChild(h('div', { class: 'fc-face', style: 'min-height:130px' },
      h('div', { class: 'quiz-q', text: '뜻: ' + set.spell.meaning + ' (' + set.spell.word.length + '글자)' }),
      h('div', { class: 'fc-word', style: 'font-size:32px;letter-spacing:3px', text: maskWord(set.spell.word) }),
      h('button', { class: 'sound-btn blue', type: 'button', 'data-act': 'play-spell', 'data-play': 'ys:' + dayIdx, 'aria-label': '단어 발음 듣기' }, icon('sound'))
    ));
    if (!done) {
      const input = h('input', { class: 'input', id: 'spell-input', type: 'text', placeholder: '철자를 써 보세요', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', style: 'margin-top:12px' });
      box.appendChild(input);
      box.appendChild(h('div', { class: 'fc-actions' },
        h('button', { class: 'btn blue', type: 'button', 'data-act': 'yeo-spell' }, '확인')
      ));
    } else {
      box.appendChild(h('div', { class: 'fc-spell-ans', text: set.spell.word + ' · ' + set.spell.meaning }));
      box.appendChild(h('div', { class: 'fc-ex-ko', text: set.spell.example }));
    }
    return box;
  }

  function yeoExpressCard(set) {
    const picked = store.get('eng3_yeorip_' + T + '_2');
    const box = h('div', { class: 'fc-card', style: 'margin-bottom:12px' });
    box.appendChild(h('div', { class: 'fc-meta' },
      h('span', { class: 'fc-count', text: '3 · 이건 뭐라고 말해?' }),
      picked != null ? h('span', { class: 'fc-chip', text: '완료' }) : null
    ));
    box.appendChild(h('div', { class: 'fc-face', style: 'min-height:120px' },
      h('div', { class: 'quiz-q', text: '상황' }),
      h('div', { style: 'font-size:17px;font-weight:700;margin-top:6px;line-height:1.45;letter-spacing:-0.3px', text: set.express.situation })
    ));
    const opts = h('div', { class: 'quiz-opts' });
    set.express.choices.forEach(function (c, i) {
      const cls = 'opt' + (picked != null ? (i === set.express.answer ? ' correct' : (String(picked) === String(i) ? ' wrong' : '')) : '');
      opts.appendChild(h('button', { class: cls, type: 'button', 'data-act': picked != null ? 'noop' : 'yeo-express:' + i }, c));
    });
    box.appendChild(opts);
    if (picked != null) box.appendChild(h('div', { class: 'fc-ex-ko', text: set.express.note }));
    return box;
  }

  function kidEnglishYeorip() {
    const set = yeoEngForDay(T);
    const done = [0, 1, 2].filter(function (i) { return store.get('eng3_yeorip_' + T + '_' + i) != null; }).length;
    const wrap = h('div');
    wrap.appendChild(h('div', { class: 'hero blue', style: 'margin-top:12px' },
      h('div', { class: 'hero-kicker', text: '김여립 · 오늘 영어' }),
      h('div', { class: 'hero-title', text: done + ' / 3' }),
      h('div', { class: 'progress-line' }, h('i', { style: 'width:' + Math.round((done / 3) * 100) + '%' }))
    ));
    wrap.appendChild(h('div', { class: 'sec' }, yeoPronCard(set), yeoSpellCard(set), yeoExpressCard(set)));
    return wrap;
  }

  /* ---------- 한자 · 국어 ---------- */
  function hanjaHero(child, chars) {
    const learned = learnedHanja(child);
    const tiles = [];
    if (child === 'yeorip') tiles.push(tile('국어', korDoneCount(child, T) + '/2'));
    tiles.push(tile('한자', hanjaDoneCount(child, T) + '/2'));
    tiles.push(tile('8급 한자', learned + '/' + D.HANJA.length));
    return h('div', { class: 'hero ' + KIDS[child].theme, style: 'margin-top:12px' },
      h('div', { class: 'hero-kicker', text: KIDS[child].name + (child === 'ryeoeun' ? ' · 오늘 한자 8급' : ' · 오늘 국어·한자 8급') }),
      h('div', { class: 'hero-title', text: chars[0].char + ' ' + chars[1].char }),
      h('div', { class: 'tiles' + (child === 'yeorip' ? '' : ' tiles-2') }, tiles)
    );
  }

  function hanjaCards(child, chars) {
    const sec = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '오늘의 8급 한자', h('span', { class: 'count', text: '50자' })))
    );
    chars.forEach(function (ch) {
      const done = hanjaCharDone(child, T, ch);
      sec.appendChild(h('button', { type: 'button', class: 'manage-item', style: 'width:100%;text-align:left', 'data-act': 'open-hanja:' + child + ':' + ch.char },
        h('div', { class: 'hj-char-big ' + KIDS[child].theme, style: 'width:54px;height:54px;flex:0 0 54px;border-radius:15px;font-size:29px' }, ch.char),
        h('div', { class: 'manage-main' },
          h('div', { class: 'manage-t', text: ch.hun + ' ' + ch.eum }),
          h('div', { class: 'manage-s', text: '부수 ' + ch.radical + ' · ' + ch.strokes + '획' })
        ),
        h('div', { class: 'mission-tag', text: done ? '완료' : '열기' })
      ));
    });
    return sec;
  }

  function hanjaQuiz(child, chars) {
    const sec = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '한자 퀴즈'))
    );
    chars.forEach(function (ch, qi) {
      const picked = store.get('hjq_' + child + '_' + T + '_' + ch.char);
      const q = hanjaQuestion(ch, qi + dayIndex(T) + 5);
      const box = h('div', { class: 'fc-card', style: 'margin-bottom:10px;padding:14px' });
      box.appendChild(h('div', { class: 'fc-meta' },
        h('span', { class: 'fc-count', text: (qi + 1) + ' / 2' }),
        picked != null ? h('span', { class: 'fc-chip', text: Number(picked) === q.answer ? '정답' : '복습' }) : null
      ));
      box.appendChild(h('div', { class: 'quiz-word', style: 'font-size:24px;margin:6px 0 2px', text: ch.hun + ' ' + ch.eum }));
      const opts = h('div', { class: 'grid2', style: 'margin-top:10px' });
      q.options.forEach(function (o, i) {
        const cls = 'opt' + (picked != null ? (i === q.answer ? ' correct' : (String(picked) === String(i) ? ' wrong' : '')) : '');
        opts.appendChild(h('button', { class: cls, style: 'justify-content:center;font-size:26px;min-height:60px', type: 'button', 'data-act': picked != null ? 'noop' : 'hjq:' + child + ':' + ch.char + ':' + i }, o));
      });
      box.appendChild(opts);
      sec.appendChild(box);
    });
    return sec;
  }

  function learnedGrid(child) {
    const learned = hanjaLearnedSet(child);
    const n = D.HANJA.length;
    const sec = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '8급 한자 ', h('span', { class: 'count', text: '배운 한자 ' + Object.keys(learned).length + '/' + n + '자' })))
    );
    const grid = h('div', { class: 'grid2', style: 'grid-template-columns:repeat(6,1fr);gap:6px' });
    D.HANJA.forEach(function (ch) {
      const on = !!learned[ch.char];
      grid.appendChild(h('button', {
        type: 'button',
        style: 'aspect-ratio:1/1;border-radius:12px;font-size:22px;font-weight:700;display:flex;align-items:center;justify-content:center;' + (on ? 'background:' + KIDS[child].color + ';color:#fff' : 'background:#fff;color:#5c6965;border:1.5px solid #dde4dc'),
        'data-act': 'open-hanja:' + child + ':' + ch.char,
        text: ch.char
      }));
    });
    sec.appendChild(grid);
    return sec;
  }

  function korSection(child) {
    const items = korForDay(T);
    const sec = h('div', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('div', { class: 'sec-title' }, '국어단어 ', h('span', { class: 'count', text: korDoneCount(child, T) + '/2' })))
    );
    items.forEach(function (item, idx) {
      const picked = store.get('kor_' + child + '_' + T + '_' + idx);
      const q = korQuestion(item, idx + dayIndex(T) + 2);
      const box = h('div', { class: 'fc-card', style: 'margin-bottom:10px;padding:14px' });
      box.appendChild(h('div', { class: 'fc-meta' },
        h('span', { class: 'fc-count', text: (idx + 1) + ' / 2' }),
        picked != null ? h('span', { class: 'fc-chip', text: Number(picked) === q.answer ? '정답' : '다시 볼 단어' }) : null
      ));
      box.appendChild(h('div', { class: 'quiz-word', style: 'font-size:30px;margin:8px 0 4px', text: item.word }));
      box.appendChild(h('div', { class: 'fc-hint', style: 'font-size:16px;font-weight:600;color:#33494a;margin-top:4px;max-width:100%', text: item.example }));
      const opts = h('div', { class: 'quiz-opts' });
      q.options.forEach(function (o, i) {
        const cls = 'opt' + (picked != null ? (i === q.answer ? ' correct' : (String(picked) === String(i) ? ' wrong' : '')) : '');
        opts.appendChild(h('button', { class: cls, type: 'button', 'data-act': picked != null ? 'noop' : 'kor:' + child + ':' + idx + ':' + i }, o));
      });
      box.appendChild(opts);
      if (picked != null && Number(picked) === q.answer) {
        box.appendChild(h('div', { class: 'fc-ex-ko', text: '뜻: ' + item.meaning }));
      }
      sec.appendChild(box);
    });
    return sec;
  }

  function kidKorean(child) {
    const chars = hanjaForDay(child, T);
    const wrap = h('div');
    wrap.appendChild(hanjaHero(child, chars));
    if (child === 'yeorip') wrap.appendChild(korSection(child));
    wrap.appendChild(hanjaCards(child, chars));
    wrap.appendChild(hanjaQuiz(child, chars));
    wrap.appendChild(learnedGrid(child));
    return wrap;
  }

  function kidContent() {
    if (S.kidTab === 'today') {
      const wrap = h('div');
      const hol = holidayBadge(T);
      if (hol) wrap.appendChild(hol);
      wrap.appendChild(heroFor(nextEventFor(S.kid), true));
      wrap.appendChild(daySection(T, S.kid, 'kid', '오늘'));
      wrap.appendChild(h('div', { class: 'sec' }, hwBlock(S.kid, 'kid')));
      wrap.appendChild(daySection(addDays(T, 1), S.kid, 'kid', '내일'));
      const p = missionProgress(S.kid, T);
      wrap.appendChild(h('div', { class: 'sec' },
        h('button', { class: 'mini-card', type: 'button', 'data-act': 'kid-tab:challenge', style: 'width:100%;text-align:left' },
          h('div', { class: 'mini-head' },
            avatar(S.kid),
            h('span', { class: 'mini-name', text: '오늘 미션 ' + p.done + '/' + p.total }),
            h('span', { class: 'mini-stamp' + (S.kid === 'yeorip' ? ' blue' : ''), text: '★ ' + stampTotal(S.kid) })
          )
        )
      ));
      return wrap;
    }
    if (S.kidTab === 'challenge') {
      const wrap = h('div', { style: 'margin-top:12px' });
      wrap.appendChild(stampCard(S.kid));
      wrap.appendChild(missionList(S.kid));
      return wrap;
    }
    if (S.kidTab === 'english') {
      return S.kid === 'ryeoeun' ? kidEnglishRyeoeun() : kidEnglishYeorip();
    }
    return kidKorean(S.kid);
  }

  /* ================= 모달 ================= */
  function sheet(children) {
    return h('div', { class: 'backdrop', 'data-act': 'backdrop' },
      h('div', { class: 'sheet', role: 'dialog' },
        h('div', { class: 'sheet-grab' }),
        children
      )
    );
  }
  function sheetHead(title, sub) {
    return h('div', { class: 'sheet-head' },
      h('div', null, h('div', { class: 'sheet-title', text: title }), sub ? h('div', { class: 'sheet-sub', text: sub }) : null),
      h('button', { class: 'sheet-x', type: 'button', 'data-act': 'close-modal', 'aria-label': '닫기' }, icon('x'))
    );
  }

  function daySheet(date) {
    const evs = eventsOn(date);
    const body = h('div');
    body.appendChild(sheetHead(fmtDateLong(date), evs.length ? evs.length + '개 일정' : '일정 없음'));
    const hol = holidayBadge(date);
    if (hol) body.appendChild(hol);
    if (!evs.length) {
      body.appendChild(h('div', { class: 'ev-empty', text: '일정 없음' }));
    } else {
      evs.forEach(function (ev) {
        body.appendChild(offRow(ev));
      });
    }
    return sheet(body);
  }

  function eventSheet(ruleId, date) {
    const evs = eventsOn(date).filter(function (e) { return e.id === ruleId; });
    const body = h('div');
    if (!evs.length) { body.appendChild(sheetHead('일정', '')); body.appendChild(h('div', { class: 'ev-empty', text: '일정을 찾을 수 없어요' })); return sheet(body); }
    const ev = evs[0];
    body.appendChild(sheetHead(ev.title, fmtDateLong(date) + ' · ' + KIDS[ev.child].name));
    body.appendChild(h('div', { class: 'sheet-block' },
      h('h4', { text: '시간' }),
      h('p', { text: fmtTime(ev.start) + ' – ' + fmtTime(ev.end) + ' · ' + duration(ev.start, ev.end) }),
      ev.place ? h('h4', { text: '장소', style: 'margin-top:10px' }, h('p', { text: ev.place })) : null,
      ev.note ? h('h4', { text: '메모', style: 'margin-top:10px' }) : null,
      ev.note ? h('p', { text: ev.note }) : null,
      ev.confirm ? h('p', { text: '2/23 마지막 수업 여부를 관리 탭에서 확인해 주세요.', style: 'color:#a83226;font-weight:700;margin-top:8px' }) : null
    ));
    body.appendChild(h('button', { class: 'btn ' + (ev.cancelled ? 'dark' : 'ghost'), type: 'button', 'data-act': 'toggle-cancel:' + ev.id + ':' + date },
      ev.cancelled ? '수업으로 되돌리기' : '휴강으로 표시'));
    return sheet(body);
  }

  function hanjaSheet(child, char) {
    const ch = hanjaOf(char);
    const body = h('div');
    if (!ch) { body.appendChild(sheetHead('한자', '')); return sheet(body); }
    const wrote = !!store.get('hanja_write_' + child + '_' + T + '_' + char);
    body.appendChild(sheetHead(ch.hun + ' ' + ch.eum, ch.strokes + '획'));
    body.appendChild(h('div', { class: 'hj-hero' },
      h('div', { class: 'hj-char-big ' + KIDS[child].theme, text: ch.char }),
      h('div', { class: 'hj-info' },
        h('div', { class: 'hj-radical', text: '부수 ' + ch.radical + ' ' + ch.radicalHun }),
        h('div', { class: 'hj-words' }, ch.words.map(function (w) {
          return h('span', { class: 'hj-word' }, h('b', { text: w[0] }), w[1]);
        }))
      )
    ));
    body.appendChild(h('div', { class: 'sheet-block' }, h('h4', { text: '부수 이야기' }), h('p', { text: ch.story })));
    body.appendChild(h('div', { class: 'sheet-block' },
      h('h4', { text: '획순' }),
      h('div', { class: 'st-stage ' + KIDS[child].theme, id: 'stroke-anim' })
    ));
    body.appendChild(h('div', { class: 'sheet-block' },
      h('h4', { text: '따라 쓰기' }),
      h('div', { class: 'trace-wrap' }, h('canvas', { id: 'trace-canvas', class: 'trace-canvas' })),
      h('div', { class: 'trace-msg', id: 'trace-msg', text: '1번 획부터 따라 써요' }),
      h('div', { class: 'trace-actions' },
        h('button', { class: 'btn ghost sm', type: 'button', id: 'trace-undo' }, '되돌리기'),
        h('button', { class: 'btn ghost sm', type: 'button', id: 'trace-clear' }, '지우기'),
        h('button', { class: 'btn ' + KIDS[child].theme + ' sm', type: 'button', 'data-act': 'trace-done' }, wrote ? '완료 ✓' : '다 썼어요')
      )
    ));
    return sheet(body);
  }

  function openPin(purpose) {
    const has = !!parentPin();
    let stage = 'new';
    if (purpose === 'change') stage = has ? 'verify' : 'new';
    else if (purpose === 'unlock') stage = has ? 'verify' : 'new';
    S.modal = { type: 'pin' };
    S.pin = { purpose: purpose, stage: stage, buf: '', temp: '', error: '' };
    render();
  }

  function pinSheet() {
    const p = S.pin || { purpose: 'unlock', stage: 'verify', buf: '', temp: '', error: '' };
    let title = p.purpose === 'unlock' ? '부모 PIN' : '지금 PIN 확인';
    let sub = '4자리 숫자를 눌러 주세요';
    if (p.stage === 'new') {
      title = p.purpose === 'unlock' ? '부모 PIN 4자리 처음 설정' : '새 PIN 4자리';
      sub = p.purpose === 'unlock' ? '부모님만 아는 4자리를 정해 주세요' : '새 4자리 숫자를 눌러 주세요';
    } else if (p.stage === 'confirm') {
      title = 'PIN 확인';
      sub = '같은 숫자를 한 번 더 눌러 주세요';
    }
    const dots = h('div', { class: 'pin-dots' + (p.error ? ' shake' : ''), 'aria-hidden': 'true' });
    for (let i = 0; i < 4; i++) dots.appendChild(h('i', { class: i < p.buf.length ? 'on' : '' }));
    const keys = h('div', { class: 'pin-keys', role: 'group', 'aria-label': 'PIN 숫자 패드' });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (n) {
      keys.appendChild(h('button', { type: 'button', 'data-act': 'pin-key:' + n, text: n }));
    });
    keys.appendChild(h('span', { class: 'sp', 'aria-hidden': 'true' }));
    keys.appendChild(h('button', { type: 'button', 'data-act': 'pin-key:0', text: '0' }));
    keys.appendChild(h('button', { type: 'button', 'data-act': 'pin-key:del', 'aria-label': '한 글자 지우기', text: '⌫' }));
    return sheet(h('div', { class: 'pin-sheet' },
      sheetHead(title, sub),
      dots,
      keys,
      h('div', { class: 'pin-msg', role: 'alert', text: p.error || '' })
    ));
  }

  function finishPinUnlock() {
    S.modal = null;
    S.pin = null;
    S.locked = false;
    S.mode = 'parent';
    S.parentTab = 'today';
    if (DEDICATED) S.kid = DEDICATED;
    resetLearnState();
    render();
    showToast('부모 모드로 열었어요');
  }

  function pinKey(d) {
    const p = S.pin;
    if (!p) return;
    if (d === 'del') { p.error = ''; p.buf = p.buf.slice(0, -1); render(); return; }
    if (p.buf.length >= 4) return;
    p.error = '';
    p.buf += d;
    if (p.buf.length < 4) { render(); return; }
    const entered = p.buf;
    p.buf = '';
    if (p.stage === 'verify') {
      if (entered === parentPin()) {
        if (p.purpose === 'unlock') { finishPinUnlock(); return; }
        p.stage = 'new';
        p.temp = '';
        render();
        return;
      }
      p.error = 'PIN이 맞지 않아요';
      render();
      return;
    }
    if (p.stage === 'new') {
      p.temp = entered;
      p.stage = 'confirm';
      render();
      return;
    }
    if (entered === p.temp) {
      saveParentPin(p.temp);
      if (p.purpose === 'unlock') { finishPinUnlock(); return; }
      const msg = p.purpose === 'change' ? '부모 PIN을 바꿨어요' : '부모 PIN을 설정했어요';
      S.modal = null;
      S.pin = null;
      showToast(msg);
      render();
      return;
    }
    p.stage = 'new';
    p.temp = '';
    p.error = '서로 달라요. 처음부터 다시 정해 주세요';
    render();
  }

  function lockAgain() {
    S.locked = true;
    S.mode = 'kid';
    S.kid = DEDICATED || S.kid;
    S.kidTab = 'today';
    S.parentTab = 'today';
    S.modal = null;
    S.pin = null;
    resetLearnState();
    render();
  }

  function gameLockedSheet() {
    const st = gameLockStatus();
    const missing = st ? st.missing : [];
    const body = h('div');
    body.appendChild(sheetHead('🔒 오늘은 게임 잠김', '어제 일과를 다 하면 열려요'));
    if (!(st && st.source === 'lock') && missing.length) {
      body.appendChild(h('div', { class: 'sheet-block' },
        h('h4', { text: '어제 남은 일과' }),
        h('p', { style: 'font-size:17px;font-weight:800;color:#133c3c', text: missing.join(' · ') })
      ));
      body.appendChild(h('div', { class: 'sheet-block' },
        h('p', { text: '다 하면 내일 열려요!' })
      ));
    } else {
      body.appendChild(h('div', { class: 'sheet-block' },
        h('p', { text: '오늘은 부모님이 게임을 잠갔어요.' })
      ));
    }
    body.appendChild(h('button', { class: 'btn dark', type: 'button', 'data-act': 'close-modal' }, '알겠어'));
    return sheet(body);
  }

  function confirmSheet(opts) {
    return sheet(h('div', null,
      sheetHead(opts.title, ''),
      h('div', { class: 'sheet-block' }, h('p', { text: opts.body })),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn ghost', type: 'button', 'data-act': 'close-modal' }, '취소'),
        h('button', { class: 'btn ' + (opts.danger ? 'coral' : 'dark'), type: 'button', 'data-act': opts.act }, opts.okText)
      )
    ));
  }

  function redeemSheet(child) {
    const b = boardInfo(child);
    return confirmSheet({
      title: KIDS[child].name + ' 보상 ' + Math.max(0, b.reward) + '개',
      body: '스탬프 30개를 보상 1개로 바꿔요.' + (b.total ? ' (모은 스탬프 ' + b.total + '개)' : ''),
      okText: '보상으로 바꾸기',
      act: 'redeem-confirm:' + child
    });
  }

  let MODAL_ANIM = null;
  function renderModal() {
    const root = document.getElementById('modal-root');
    if (MODAL_ANIM) { try { MODAL_ANIM.destroy(); } catch (e) {} MODAL_ANIM = null; }
    root.textContent = '';
    if (!S.modal) return;
    const m = S.modal;
    let node = null;
    if (m.type === 'day') node = daySheet(m.date);
    else if (m.type === 'event') node = eventSheet(m.ruleId, m.date);
    else if (m.type === 'hanja') node = hanjaSheet(m.child, m.char);
    else if (m.type === 'redeem') node = redeemSheet(m.child);
    else if (m.type === 'reset') node = confirmSheet({ title: '데이터를 초기화할까요?', body: '모든 기록·추가한 일정·과제를 지워요. 되돌릴 수 없어요.', okText: '초기화', act: 'reset-confirm', danger: true });
    else if (m.type === 'deleteCustom') node = confirmSheet({ title: '일정을 지울까요?', body: '이 일정을 지워요.', okText: '지우기', act: 'delete-custom-ok:' + m.id, danger: true });
    else if (m.type === 'pin') node = pinSheet();
    else if (m.type === 'pinOff') node = confirmSheet({ title: '부모 PIN을 끌까요?', body: '끄면 아이 전용 화면에서 🔒 부모를 누를 때 PIN을 묻지 않고 바로 열려요.', okText: 'PIN 끄기', act: 'pin-off', danger: true });
    else if (m.type === 'gameLocked') node = gameLockedSheet();
    if (node) root.appendChild(node);
    requestAnimationFrame(attachHanja);
  }

  function attachHanja() {
    const m = S.modal;
    if (!m || m.type !== 'hanja') return;
    const ch = hanjaOf(m.char);
    if (!ch) return;
    const theme = KIDS[m.child].theme;
    const color = KIDS[m.child].color;
    const stage = document.getElementById('stroke-anim');
    if (stage && window.StrokeLab) MODAL_ANIM = StrokeLab.mountAnim(stage, m.char, {});
    const canvas = document.getElementById('trace-canvas');
    if (canvas && window.StrokeLab) {
      const msgEl = document.getElementById('trace-msg');
      const ctrl = StrokeLab.mountTrace(canvas, m.char, {
        color: color,
        msgEl: msgEl,
        onDone: function () { onTraceDone(m.child, m.char); }
      });
      const undo = document.getElementById('trace-undo');
      if (undo && ctrl) undo.addEventListener('click', function () { ctrl.undo(); });
      const clear = document.getElementById('trace-clear');
      if (clear && ctrl) clear.addEventListener('click', function () { ctrl.clear(); });
    }
  }

  function onTraceDone(child, char) {
    const first = !store.get('hanja_write_' + child + '_' + T + '_' + char);
    store.set('hanja_write_' + child + '_' + T + '_' + char, '1');
    syncStamps();
    showToast(first ? '한자 완성!' : '다시 완성!');
    const btn = document.querySelector('[data-act="trace-done"]');
    if (btn) btn.textContent = '완료 ✓';
  }

  /* ================= 렌더 ================= */
  function bottomNav() {
    const items = [['today', '오늘'], ['calendar', '캘린더'], ['challenge', '챌린지'], ['english', '영어'], ['korean', '국어·한자'], ['manage', '관리']];
    const nav = h('nav', { class: 'bottomnav' });
    items.forEach(function (it) {
      nav.appendChild(h('button', { type: 'button', class: S.parentTab === it[0] ? 'on' : '', 'data-act': 'parent-tab:' + it[0], text: it[1] }));
    });
    return nav;
  }

  function renderParent() {
    const wrap = h('div');
    wrap.appendChild(parentHead());
    if (S.parentTab === 'calendar') wrap.appendChild(parentCalendar());
    else if (S.parentTab === 'challenge') wrap.appendChild(parentChallenge());
    else if (S.parentTab === 'english') wrap.appendChild(parentEnglish());
    else if (S.parentTab === 'korean') wrap.appendChild(parentKorean());
    else if (S.parentTab === 'manage') wrap.appendChild(parentManage());
    else wrap.appendChild(parentToday());
    return wrap;
  }

  function renderKid() {
    const wrap = h('div');
    wrap.appendChild(kidHead());
    wrap.appendChild(kidSwitch());
    wrap.appendChild(kidTabs());
    wrap.appendChild(kidContent());
    return wrap;
  }

  /* 주간 캘린더: 좁은 7일 칸에서 제목이 잘리면 글자를 조금씩 줄여 최대한 다 보이게 */
  function fitWeekEvents() {
    const evs = document.querySelectorAll('.wk-ev');
    for (let i = 0; i < evs.length; i++) {
      const el = evs[i];
      let fs = parseFloat(getComputedStyle(el).fontSize) || 9.5;
      for (let k = 0; k < 8; k++) {
        if (el.scrollHeight <= el.clientHeight + 0.5 && el.scrollWidth <= el.clientWidth + 0.5) break;
        if (fs <= 5.5) break;
        fs = Math.max(5.5, fs - 0.75);
        el.style.fontSize = fs.toFixed(2) + 'px';
      }
    }
  }

  function render() {
    if (DEDICATED && S.locked) { S.mode = 'kid'; S.kid = DEDICATED; }
    const app = document.getElementById('app');
    const y = window.scrollY || 0;
    app.textContent = '';
    const shell = h('div', { class: 'shell' + (S.mode === 'kid' ? ' kid-view' : '') });
    shell.appendChild(S.mode === 'kid' ? renderKid() : renderParent());
    app.appendChild(shell);
    if (S.mode === 'parent') app.appendChild(bottomNav());
    if (PLAY) {
      const b = app.querySelector('[data-play="' + PLAY.id + '"]');
      if (b) { b.classList.add('playing'); PLAY.btn = b; } else { PLAY.btn = null; }
    }
    fitWeekEvents();
    renderModal();
    window.scrollTo(0, y);
  }

  /* ================= 동적 처리 ================= */
  function resetLearnState() {
    S.flipped = false;
    S.expanded = false;
    S.quizPick = null;
    S.test = null;
    S.rootsOpen = false;
  }
  function toggleCancel(ruleId, date) {
    const ev = eventsOn(date).filter(function (e) { return e.id === ruleId; })[0];
    if (!ev) return;
    if (ev.cancelled) {
      store.del('off_' + ruleId + '_' + date);
      store.del('on_' + ruleId + '_' + date);
      const base = !!(ev.rule.cancels && ev.rule.cancels.indexOf(date) >= 0);
      if (base || (holidayOf(date) && !ev.allDay)) store.set('on_' + ruleId + '_' + date, '1');
    } else {
      store.set('off_' + ruleId + '_' + date, '1');
      store.del('on_' + ruleId + '_' + date);
    }
    showToast(ev.cancelled ? '수업으로 되돌렸어요' : '이 날을 휴강으로 표시했어요');
    render();
  }
  function openHanja(child, char) {
    store.set('hanja_card_' + child + '_' + T + '_' + char, '1');
    S.modal = { type: 'hanja', child: child, char: char };
    syncStamps();
    render();
  }
  function deckAnswer(known) {
    const cards = deckFor(T);
    const pos = deckPos();
    if (pos >= cards.length) return;
    const card = cards[pos];
    store.set('eng_w_ryeoeun_' + card.word.w, known ? 'known' : 'review');
    if (card.kind === 'new') store.set('eng_seen_ryeoeun_' + T, Math.min(20, engSeen('ryeoeun', T) + 1));
    sess.set('deckpos_ryeoeun_' + T, pos + 1);
    S.flipped = false;
    S.expanded = false;
    S.quizPick = null;
    syncStamps();
    render();
  }
  function saveCustom(form) {
    const f = form.elements;
    const title = (f.title.value || '').trim();
    const child = f.child.value;
    const repeat = f.repeat.value;
    const date = f.date.value || T;
    const start = f.start.value;
    const end = f.end.value;
    const msg = document.getElementById('form-msg');
    function fail(text) { if (msg) { msg.textContent = text; msg.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
    if (!title) return fail('일정 이름을 입력해 주세요.');
    if (!start || !end || toMin(end) <= toMin(start)) return fail('끝나는 시간이 시작 시간보다 늦어야 해요.');
    if (repeat === 'weekly' && !S.formDays.length) return fail('반복할 요일을 하나 이상 골라 주세요.');
    const id = 'custom_' + String(Date.now());
    const rule = {
      id: id, child: child, title: title, start: start, end: end,
      place: (f.place.value || '').trim(), note: '내가 추가', custom: true,
      cancels: S.formClosed ? [date] : []
    };
    if (repeat === 'weekly') {
      rule.days = S.formDays.slice().sort();
      rule.from = date;
      rule.until = addDays(date, 182);
    } else {
      rule.dates = [date];
    }
    store.set('custom_' + id, JSON.stringify(rule));
    S.formClosed = false;
    showToast('일정을 추가했어요');
    render();
  }

  function handleAct(act, el, ev) {
    const p = act.split(':');
    const a = p[0];
    /* 잠긴 아이 전용 화면에서는 부모 전환을 PIN 모달로 막는다 */
    if (isLockedKid() && a !== 'pin-open' && a !== 'pin-key' && a !== 'close-modal' && a !== 'backdrop') {
      if (a === 'to-parent' || a === 'set-kid' || a === 'parent-tab' || a === 'open-kid' || a === 'set-filter' || a === 'to-kid') { openPin('unlock'); return; }
      if (a === 'goto-study' && p[1] !== S.kid) { openPin('unlock'); return; }
    }
    switch (a) {
      case 'noop': return;
      case 'backdrop':
        if (ev && ev.target === el) { S.modal = null; S.pin = null; render(); }
        return;
      case 'close-modal': S.modal = null; S.pin = null; render(); return;
      case 'pin-open': openPin('unlock'); return;
      case 'pin-set': openPin('set'); return;
      case 'pin-change': openPin('change'); return;
      case 'pin-key': pinKey(p[1]); return;
      case 'pin-off-ask': S.modal = { type: 'pinOff' }; render(); return;
      case 'pin-off': clearParentPin(); S.modal = null; showToast('부모 PIN을 껐어요'); render(); return;
      case 'relock': lockAgain(); return;
      case 'game-locked': S.modal = { type: 'gameLocked' }; render(); return;
      case 'game-lock': {
        const child = p[1], val = p[2];
        if (!window.KidsGameLock) return;
        window.KidsGameLock.setOverride(child, val === 'auto' ? null : val, T);
        const st = window.KidsGameLock.status(child, T);
        showToast(KIDS[child].name + ' · ' + window.KidsGameLock.statusLabel(st));
        render();
        return;
      }
      case 'to-kid':
        S.mode = 'kid';
        if (S.filter !== 'all') S.kid = S.filter;
        S.kidTab = 'today';
        resetLearnState();
        render(); return;
      case 'to-parent': S.mode = 'parent'; resetLearnState(); render(); return;
      case 'set-filter':
        S.filter = p[1];
        if (p[1] !== 'all') S.kid = p[1];
        render(); return;
      case 'set-kid': S.kid = p[1]; S.kidTab = 'today'; resetLearnState(); render(); return;
      case 'parent-tab': S.parentTab = p[1]; render(); return;
      case 'kid-tab': S.kidTab = p[1]; resetLearnState(); render(); return;
      case 'open-kid':
        S.mode = 'kid'; S.kid = p[1]; S.kidTab = p[2] || 'today';
        resetLearnState(); render(); return;
      case 'open-day': S.modal = { type: 'day', date: p[1] }; render(); return;
      case 'open-event': S.modal = { type: 'event', ruleId: p[1], date: p[2] }; render(); return;
      case 'toggle-cancel': toggleCancel(p[1], p[2]); return;
      case 'task': {
        const child = p[1], ruleId = p[2];
        const key = missionKey(child, T, 'sch_' + ruleId);
        if (store.get(key) === '1') { store.del(key); unStamp(child, 'sch_' + ruleId); }
        else { store.set(key, '1'); syncStamps(); }
        render(); return;
      }
      case 'goto-study': {
        const child = p[1], id = p[2];
        const def = (MISSION_DEFS[child] || []).filter(function (d) { return d.id === id; })[0];
        S.mode = 'kid'; S.kid = child; S.kidTab = (def && def.go) || 'today';
        resetLearnState(); render(); return;
      }
      case 'flip': S.flipped = true; render(); return;
      case 'deck-known': deckAnswer(true); return;
      case 'deck-unknown': deckAnswer(false); return;
      case 'deck-restart': sess.set('deckpos_ryeoeun_' + T, 0); S.flipped = false; render(); return;
      case 'start-test': S.test = { idx: 0, correct: 0 }; render(); return;
      case 'test-restart': S.test = { idx: 0, correct: 0 }; render(); return;
      case 'close-test': S.test = null; render(); return;
      case 'test-answer': {
        const qs = testQuestions(T);
        const st = S.test || { idx: 0, correct: 0 };
        const q = qs[st.idx];
        if (!q) return;
        const pick = Number(p[1]);
        if (pick === q.q.answer) st.correct++;
        else store.set('eng_w_ryeoeun_' + q.word.w, 'review');
        st.idx++;
        S.test = st;
        if (st.idx >= qs.length) {
          store.set('eng_test_ryeoeun_' + T, st.correct + '/' + qs.length);
          syncStamps();
        } else {
          showToast(pick === q.q.answer ? '정답!' : '정답은 “' + q.word.m + '”');
        }
        render(); return;
      }
      case 'roots-toggle':
        S.rootsOpen = !S.rootsOpen;
        render(); return;
      case 'open-hanja': openHanja(p[1], p[2]); return;
      case 'trace-done': {
        const m = S.modal;
        if (!m || m.type !== 'hanja') return;
        store.set('hanja_write_' + m.child + '_' + T + '_' + m.char, '1');
        syncStamps();
        S.modal = null;
        showToast('한자 완성!');
        render(); return;
      }
      case 'play-word': {
        const word = engWordOf(p[1]);
        if (!word) return;
        playClip('w:' + word.w, 'rye_words', word.w, word.w, 'en-US', el);
        return;
      }
      case 'play-pron': {
        const set = yeoEngForDay(T);
        const i = D.YEO_ENG.indexOf(set);
        const acc = p[1];
        const lang = acc === 'gb' ? 'en-GB' : acc === 'in' ? 'en-IN' : 'en-US';
        playClip('yp:' + acc + ':' + i, 'yeo_pron_' + acc, String(i), set.pron.sentence, lang, el);
        return;
      }
      case 'play-spell': {
        const set = yeoEngForDay(T);
        const i = D.YEO_ENG.indexOf(set);
        playClip('ys:' + i, 'yeo_words', String(i), set.spell.word, 'en-US', el);
        return;
      }
      case 'subj': {
        setSubjHw(p[1], T, p[3], p[2]);
        render(); return;
      }
      case 'hw-toggle': {
        const child = p[1], id = p[2];
        if (hwDone(child, T, id)) {
          store.del('hw_done_' + child + '_' + T + '_' + id);
          unStamp(child, 'hw_' + id);
        } else {
          store.set('hw_done_' + child + '_' + T + '_' + id, '1');
          syncStamps();
        }
        render(); return;
      }
      case 'hw-add': {
        const child = p[1];
        const block = el && el.closest ? el.closest('.hw-block') : null;
        const input = (block && block.querySelector('.hw-add-input')) || document.querySelector('.hw-add-input[data-child="' + child + '"]');
        const title = ((input && input.value) || '').trim();
        if (!title) { showToast('과제 이름을 넣어 주세요'); if (input) input.focus(); return; }
        store.set('hw_' + child + '_' + hwId(), title);
        render(); return;
      }
      case 'hw-edit': S.hwEdit = { child: p[1], id: p[2] }; render(); focusHwEdit(); return;
      case 'hw-edit-cancel': S.hwEdit = null; render(); return;
      case 'hw-edit-save': {
        const child = p[1], id = p[2];
        const input = document.querySelector('.hw-edit-input');
        const title = ((input && input.value) || '').trim();
        if (!title) { showToast('과제 이름을 넣어 주세요'); return; }
        store.set('hw_' + child + '_' + id, title);
        S.hwEdit = null;
        render(); return;
      }
      case 'hw-del': {
        const child = p[1], id = p[2];
        if (hwDone(child, T, id)) unStamp(child, 'hw_' + id);
        store.del('hw_' + child + '_' + id);
        store.keys().forEach(function (k) {
          if (k.indexOf('hw_done_' + child + '_') === 0 && k.slice(-(id.length + 1)) === '_' + id) store.del(k);
        });
        if (S.hwEdit && S.hwEdit.id === id) S.hwEdit = null;
        showToast('과제를 지웠어요');
        render(); return;
      }
      case 'hjq': {
        const child = p[1], char = p[2], idx = Number(p[3]);
        const ch = hanjaOf(char);
        if (!ch) return;
        const chars = hanjaForDay(child, T);
        let qi = 0;
        chars.forEach(function (x, i) { if (x.char === char) qi = i; });
        const q = hanjaQuestion(ch, qi + dayIndex(T) + 5);
        store.set('hjq_' + child + '_' + T + '_' + char, String(idx));
        if (idx !== q.answer) store.set('hanja_review_' + child + '_' + char, '1');
        else store.del('hanja_review_' + child + '_' + char);
        syncStamps();
        showToast(idx === q.answer ? '정답!' : '정답은 “' + ch.char + '” (' + ch.hun + ' ' + ch.eum + ')');
        render(); return;
      }
      case 'kor': {
        const child = p[1], idx = Number(p[2]), pick = Number(p[3]);
        const items = korForDay(T);
        const item = items[idx];
        if (!item) return;
        const q = korQuestion(item, idx + dayIndex(T) + 2);
        store.set('kor_' + child + '_' + T + '_' + idx, String(pick));
        syncStamps();
        showToast(pick === q.answer ? '정답!' : '정답은 “' + item.meaning + '”');
        render(); return;
      }
      case 'yeo-pron': {
        const set = yeoEngForDay(T);
        const i = Number(p[1]);
        store.set('eng3_yeorip_' + T + '_0', String(i));
        syncStamps();
        showToast(i === set.pron.answer ? '정답이에요!' : '정답은 “' + set.pron.choices[set.pron.answer] + '”');
        render(); return;
      }
      case 'yeo-express': {
        const set = yeoEngForDay(T);
        const i = Number(p[1]);
        store.set('eng3_yeorip_' + T + '_2', String(i));
        syncStamps();
        showToast(i === set.express.answer ? '정답이에요!' : '정답은 “' + set.express.choices[set.express.answer] + '”');
        render(); return;
      }
      case 'yeo-spell': {
        const set = yeoEngForDay(T);
        const input = document.getElementById('spell-input');
        const val = ((input && input.value) || '').trim().toLowerCase().replace(/\s+/g, '');
        if (!val) { showToast('철자를 써 주세요'); return; }
        if (val === set.spell.word.toLowerCase()) {
          store.set('eng3_yeorip_' + T + '_1', 'ok');
          syncStamps();
          showToast('정확해요!');
          render();
        } else {
          showToast('다시 해 보세요');
        }
        return;
      }
      case 'engwrite': {
        if (p[1] === 'reset') { store.del('engwrite_decision'); showToast('되돌렸어요'); }
        else if (p[1] === 'last') { store.set('engwrite_decision', 'last'); showToast('2/23이 마지막 수업'); }
        else { store.set('engwrite_decision', 'extend'); showToast('3월까지 계속'); }
        render(); return;
      }
      case 'redeem': {
        const child = p[1];
        if (boardInfo(child).reward < 1) { showToast('스탬프 30개 = 보상 1개'); return; }
        S.modal = { type: 'redeem', child: child };
        render(); return;
      }
      case 'redeem-confirm': {
        const child = p[1];
        if (boardInfo(child).reward < 1) { S.modal = null; render(); return; }
        store.set('stamp_' + child + '_redeemed', stampRedeemed(child) + 1);
        S.modal = null;
        showToast(KIDS[child].name + ' 보상 1개를 사용했어요');
        render(); return;
      }
      case 'reset-ask': S.modal = { type: 'reset' }; render(); return;
      case 'delete-custom': S.modal = { type: 'deleteCustom', id: p[1] }; render(); return;
      case 'reset-confirm': {
        store.keys().forEach(function (k) { store.del(k); });
        try {
          const drop = [];
          for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k && k.indexOf(NS) === 0) drop.push(k.slice(NS.length));
          }
          drop.forEach(function (k) {
            try { sessionStorage.removeItem(NS + k); } catch (e) {}
          });
        } catch (e) {}
        S.modal = null;
        showToast('데이터를 초기화했어요');
        render(); return;
      }
      case 'delete-custom-ok': {
        store.del('custom_' + p[1]);
        S.modal = null;
        showToast('일정을 지웠어요');
        render(); return;
      }
      case 'form-day': {
        const n = Number(p[1]);
        const i = S.formDays.indexOf(n);
        if (i >= 0) S.formDays.splice(i, 1); else S.formDays.push(n);
        S.formDays.sort();
        if (el && el.classList) el.classList.toggle('on');
        return;
      }
      case 'form-cancel-toggle':
        S.formClosed = !S.formClosed;
        if (el && el.classList) el.classList.toggle('on');
        return;
      case 'cal-mode': S.calMode = p[1]; if (p[1] === 'week') S.calAnchor = T; render(); return;
      case 'cal-prev':
      case 'cal-next': {
        const dir = a === 'cal-prev' ? -1 : 1;
        if (S.calMode === 'month') {
          const d = s2d(S.calMonth);
          d.setUTCMonth(d.getUTCMonth() + dir);
          S.calMonth = d2s(d);
        } else {
          S.calAnchor = addDays(S.calAnchor, dir * 7);
        }
        render(); return;
      }
      default: return;
    }
  }

  document.addEventListener('click', function (e) {
    const t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    const act = t.getAttribute('data-act');
    if (!act) return;
    if (act === 'backdrop' && e.target !== t) return;
    handleAct(act, t, e);
  });

  document.addEventListener('submit', function (e) {
    if (e.target && e.target.id === 'add-form') {
      e.preventDefault();
      saveCustom(e.target);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (S.modal && S.modal.type === 'pin') {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pinKey(e.key); return; }
      if (e.key === 'Backspace') { e.preventDefault(); pinKey('del'); return; }
      if (e.key === 'Escape') { e.preventDefault(); S.modal = null; S.pin = null; render(); return; }
    }
    if (e.key !== 'Enter' || !e.target) return;
    if (e.target.id === 'spell-input') {
      e.preventDefault();
      handleAct('yeo-spell', e.target);
      return;
    }
    if (e.target.classList && e.target.classList.contains('hw-add-input')) {
      e.preventDefault();
      const child = e.target.getAttribute('data-child');
      const block = e.target.closest ? e.target.closest('.hw-block') : null;
      const btn = block ? block.querySelector('[data-act^="hw-add:"]') : null;
      if (btn) handleAct(btn.getAttribute('data-act'), btn);
      return;
    }
    if (e.target.classList && e.target.classList.contains('hw-edit-input')) {
      e.preventDefault();
      const save = document.querySelector('[data-act^="hw-edit-save:"]');
      if (save) handleAct(save.getAttribute('data-act'), save);
    }
  });

  /* 가족 동기화: 다른 기기에서 바뀐 값이 들어오면 화면을 다시 그린다.
     입력 중이면 포커스를 잃을 때까지 미룬다. */
  let remoteRenderPending = false;
  function isTypingTarget() {
    const a = document.activeElement;
    if (!a || !a.tagName) return false;
    const tag = a.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable === true;
  }
  function renderFromRemote() {
    if (isTypingTarget()) { remoteRenderPending = true; return; }
    render();
  }
  window.addEventListener('pwasync:changed', renderFromRemote);
  document.addEventListener('focusout', function () {
    if (!remoteRenderPending) return;
    setTimeout(function () {
      if (!isTypingTarget()) { remoteRenderPending = false; render(); }
    }, 80);
  });

  if (window.Sound) Sound.preload();
  document.addEventListener('pointerdown', function warm() {
    if (window.Sound) Sound.preload();
    document.removeEventListener('pointerdown', warm);
  });
  render();
})();
