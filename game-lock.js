/* ============================================================
   아이들 일정 · 비스킷 — 어제 일과 보상 게임 잠금 (game-lock.js)
   ------------------------------------------------------------
   · 아이별 독립 판정: 어제(오늘-1일, Asia/Seoul)의
       영어 완료 · 한자(여립은 국어·한자) 완료 ·
       매일 과목 과제(없음 제외 전부 '함') ·
       어제 이미 있던 단발 과제(전부 체크)
     를 모두 채우면 오늘 게임 열림, 하나라도 빠지면 잠김.
   · 부모 오버라이드(오늘 하루만):
       kidschk_game_override_{child}_{YYYY-MM-DD} = 'open' | 'lock'
     (값이 없으면 자동. 날짜가 들어가서 다음 날 자동 복귀)
   · data.js(APP_DATA) 가 먼저 로드되어 있어야 한다.
   ============================================================ */
(function (global) {
  'use strict';

  var NS = 'kidschk_';
  var ANCHOR = '2026-12-29';
  var DAY_MS = 86400000;

  var SUBJ = {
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

  function raw(k) {
    try { return global.localStorage.getItem(NS + k); } catch (e) { return null; }
  }
  function rawKeys() {
    var out = [];
    try {
      for (var i = 0; i < global.localStorage.length; i++) {
        var k = global.localStorage.key(i);
        if (k && k.indexOf(NS) === 0) out.push(k.slice(NS.length));
      }
    } catch (e) {}
    return out;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
  }
  function s2d(s) { var p = String(s).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function d2s(d) { return d.toISOString().slice(0, 10); }
  function addDays(s, n) { return d2s(new Date(s2d(s).getTime() + n * DAY_MS)); }
  function diffDays(a, b) { return Math.round((s2d(b).getTime() - s2d(a).getTime()) / DAY_MS); }

  /* ---------- 어제 학습 완료 (app.js 와 같은 키 규칙) ---------- */
  function engDone(child, date) {
    if (child === 'ryeoeun') {
      var seen = parseInt(raw('eng_seen_ryeoeun_' + date) || '0', 10) || 0;
      return seen >= 20 && !!raw('eng_test_ryeoeun_' + date);
    }
    return [0, 1, 2].every(function (i) { return raw('eng3_yeorip_' + date + '_' + i) != null; });
  }
  function hanjaBank() {
    var D = global.APP_DATA;
    return (D && D.HANJA && D.HANJA.length) ? D.HANJA : null;
  }
  function hanjaForDay(child, date) {
    var bank = hanjaBank();
    if (!bank) return [];
    var n = bank.length;
    var di = diffDays(ANCHOR, date);
    var base = (((di * 2) % n) + n) % n;
    var pick = [];
    var wrong = bank.filter(function (h) { return raw('hanja_review_' + child + '_' + h.char) === '1'; });
    if (wrong.length) pick.push(wrong[((di % wrong.length) + wrong.length) % wrong.length]);
    for (var k = 0; pick.length < 2 && k < n; k++) {
      var cand = bank[(base + k) % n];
      if (pick.indexOf(cand) < 0) pick.push(cand);
    }
    return pick;
  }
  function hanjaCharDone(child, date, ch) {
    return !!raw('hanja_card_' + child + '_' + date + '_' + ch.char)
      && !!raw('hanja_write_' + child + '_' + date + '_' + ch.char)
      && raw('hjq_' + child + '_' + date + '_' + ch.char) != null;
  }
  function korDoneCount(child, date) {
    return [0, 1].filter(function (i) { return raw('kor_' + child + '_' + date + '_' + i) != null; }).length;
  }
  function hanjaDone(child, date) {
    var chars = hanjaForDay(child, date);
    if (!chars.length) return false;
    if (!chars.every(function (h) { return hanjaCharDone(child, date, h); })) return false;
    return child === 'yeorip' ? korDoneCount(child, date) >= 2 : true;
  }

  /* ---------- 어제 있던 단발 과제 ---------- */
  function hwItems(child) {
    var pre = 'hw_' + child + '_';
    var out = [];
    rawKeys().forEach(function (k) {
      if (k.indexOf(pre) !== 0) return;
      var id = k.slice(pre.length);
      var title = raw(k);
      if (id && title) out.push({ id: id, title: title });
    });
    return out;
  }
  function hwCreatedAt(id) {
    var t = parseInt(String(id).slice(0, 8), 36);
    return isFinite(t) && t > 1500000000000 ? t : 0;
  }
  function hwDone(child, date, id) { return raw('hw_done_' + child + '_' + date + '_' + id) === '1'; }

  /* ---------- 어제 완료 판정 ---------- */
  function status(child, today) {
    today = today || todayStr();
    var y = addDays(today, -1);
    var missing = [];
    var detail = {};

    var eng = engDone(child, y);
    detail.eng = eng;
    if (!eng) missing.push('영어');

    var hanja = hanjaDone(child, y);
    detail.hanja = hanja;
    if (!hanja) missing.push(child === 'yeorip' ? '국어·한자' : '한자');

    /* 매일 과목: '없음' 제외 모든 과목이 '함' (미체크·안함이 있으면 미완료)
       모든 과목이 '없음'이면 통과 */
    var subjMiss = [];
    (SUBJ[child] || []).forEach(function (s) {
      var v = raw('subj_hw_' + child + '_' + y + '_' + s.key);
      if (v !== 'done' && v !== 'none') subjMiss.push(s.label + ' 과제');
    });
    detail.subjects = subjMiss;
    missing = missing.concat(subjMiss);

    /* 어제 이미 만들어져 있던 단발 과제는 어제 체크되어 있어야 한다 */
    var yEnd = s2d(y).getTime() + DAY_MS - 1;
    var hwMiss = [];
    hwItems(child).forEach(function (it) {
      var created = hwCreatedAt(it.id);
      if (!created || created > yEnd) return;
      if (!hwDone(child, y, it.id)) hwMiss.push(it.title);
    });
    detail.hw = hwMiss;
    missing = missing.concat(hwMiss);

    var autoOpen = missing.length === 0;
    var ov = raw('game_override_' + child + '_' + today);
    if (ov !== 'open' && ov !== 'lock') ov = null;
    var source = ov === 'open' ? 'open' : ov === 'lock' ? 'lock' : 'auto';
    var open = ov === 'open' ? true : ov === 'lock' ? false : autoOpen;

    return {
      kid: child, today: today, yesterday: y,
      override: ov, source: source, open: open, autoOpen: autoOpen,
      missing: missing, detail: detail
    };
  }

  function overrideKey(child, date) { return 'game_override_' + child + '_' + date; }

  function setOverride(child, value, date) {
    date = date || todayStr();
    var key = NS + overrideKey(child, date);
    try {
      if (value === 'open' || value === 'lock') global.localStorage.setItem(key, value);
      else global.localStorage.removeItem(key);
      if (global.PWASync && global.PWASync.localWrite) global.PWASync.localWrite(key);
    } catch (e) {}
  }

  function statusLabel(st) {
    if (st.source === 'open') return '오늘만 열기';
    if (st.source === 'lock') return '오늘만 잠그기';
    return st.open ? '오늘 열림' : '어제 미완료 잠김';
  }

  global.KidsGameLock = {
    todayStr: todayStr,
    addDays: addDays,
    status: status,
    setOverride: setOverride,
    overrideKey: overrideKey,
    statusLabel: statusLabel,
    SUBJ: SUBJ
  };
})(typeof window !== 'undefined' ? window : this);
