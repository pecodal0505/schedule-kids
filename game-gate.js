/* ============================================================
   아이들 일정 · 비스킷 — 게임 입구 잠금 게이트 (game-gate.js)
   ------------------------------------------------------------
   · 게임 페이지(biscuit-jump, biscuit-scratch, biscuit-tetris)에서 ?kid=rye|yeo 로
     들어온 경우에만 동작한다. (부모님 모드 = kid 파라미터 없음 → 통과)
   · 뒤로 가기 링크를 그 아이 전용 화면(rye.html / yeo.html)으로 바꾼다.
   · 어제 일과가 남아있으면 게임 대신 짧은 잠금 안내를 보여준다.
   · game-lock.js, data.js 가 먼저 로드되어 있어야 한다.
   ============================================================ */
(function () {
  'use strict';
  var search = window.location.search || '';
  var m = /[?&]kid=(rye|yeo|ryeoeun|yeorip)(?:&|$)/.exec(search);
  var parentPass = /[?&]parent=1(?:&|$)/.test(search);
  if (!m && parentPass) return;
  var child = null;
  if (m) child = (m[1] === 'rye' || m[1] === 'ryeoeun') ? 'ryeoeun' : 'yeorip';
  if (!child) {
    try {
      var dev = window.localStorage.getItem('kids_device_kid');
      if (dev === 'ryeoeun' || dev === 'yeorip') child = dev;
    } catch (e) {}
  }
  if (!child) return;   /* 부모님 모드(일반 index.html) → 늘 열림 */
  var backHref = child === 'ryeoeun' ? '../rye.html' : '../yeo.html';

  /* 뒤로 가기 → 자기 전용 화면 */
  var links = document.querySelectorAll('a[href="../index.html"], a[href="./index.html"], a[href="index.html"]');
  for (var i = 0; i < links.length; i++) links[i].setAttribute('href', backHref);

  /* 그 아이 캐릭터가 기본 선택되게 */
  try {
    if (child === 'yeorip') {
      window.sessionStorage.setItem('bj_player', 'yeo');
      window.localStorage.setItem('bs_player', 'yeo');
      window.sessionStorage.setItem('bt_player', 'yeo');
    } else {
      window.sessionStorage.setItem('bj_player', 'rye');
      window.localStorage.setItem('bs_player', 'rye');
      window.sessionStorage.setItem('bt_player', 'rye');
    }
  } catch (e) {}

  var lock = window.KidsGameLock;
  if (!lock) return;
  var st = lock.status(child);
  window.KIDS_GATE = st;
  if (st.open || parentPass) return;

  /* 잠김 화면 */
  var style = document.createElement('style');
  style.id = 'kids-gate-style';
  style.textContent =
    'html.kids-gate-locked,html.kids-gate-locked body{overflow:hidden!important;height:100%;}' +
    'html.kids-gate-locked body > *:not(#kids-gate-overlay){display:none!important;}' +
    '#kids-gate-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;' +
      'padding:calc(env(safe-area-inset-top,0px) + 24px) 22px calc(env(safe-area-inset-bottom,0px) + 24px);' +
      'background:#f4f5f2;color:#133c3c;font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",sans-serif;' +
      'text-align:center;box-sizing:border-box;}' +
    '#kids-gate-overlay .kg-card{width:100%;max-width:340px;}' +
    '#kids-gate-overlay .kg-lock{font-size:52px;line-height:1;margin-bottom:10px;}' +
    '#kids-gate-overlay h1{font-size:21px;font-weight:800;letter-spacing:-0.4px;margin:0 0 14px;line-height:1.35;}' +
    '#kids-gate-overlay .kg-box{background:#fff;border:1px solid #e9ece6;border-radius:18px;padding:14px;margin-bottom:12px;}' +
    '#kids-gate-overlay .kg-box b{display:block;font-size:12.5px;color:#6b7876;font-weight:700;margin-bottom:5px;}' +
    '#kids-gate-overlay .kg-box span{font-size:17px;font-weight:800;line-height:1.45;}' +
    '#kids-gate-overlay .kg-sub{font-size:14px;font-weight:700;color:#33494a;margin:0 0 18px;}' +
    '#kids-gate-overlay a.kg-back{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 22px;' +
      'border-radius:16px;background:#133c3c;color:#fff;text-decoration:none;font-size:15.5px;font-weight:800;}';
  (document.head || document.documentElement).appendChild(style);
  document.documentElement.classList.add('kids-gate-locked');

  var overlay = document.createElement('div');
  overlay.id = 'kids-gate-overlay';
  var card = document.createElement('div');
  card.className = 'kg-card';
  var lockIcon = document.createElement('div');
  lockIcon.className = 'kg-lock';
  lockIcon.textContent = '🔒';
  var title = document.createElement('h1');
  title.textContent = '어제 일과를 마치면 열려요!';
  card.appendChild(lockIcon);
  card.appendChild(title);

  var box = document.createElement('div');
  box.className = 'kg-box';
  var label = document.createElement('b');
  var value = document.createElement('span');
  if (st.source !== 'lock' && st.missing.length) {
    label.textContent = '어제 남은 일과';
    value.textContent = st.missing.join(' · ');
    box.appendChild(label);
    box.appendChild(value);
    card.appendChild(box);
    var sub = document.createElement('p');
    sub.className = 'kg-sub';
    sub.textContent = '다 하면 내일 열려요!';
    card.appendChild(sub);
  } else {
    box.appendChild(value);
    value.textContent = '오늘은 부모님이 게임을 잠갔어요.';
    card.appendChild(box);
  }

  var back = document.createElement('a');
  back.className = 'kg-back';
  back.href = backHref;
  back.textContent = '← 일정으로 돌아가기';
  card.appendChild(back);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
})();
