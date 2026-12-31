/* ============================================================
   🐱 비스킷 테트리스 (고양이 블록 특별판) — game.js
   ------------------------------------------------------------
   · 규칙은 core.js (window.BTCore), 도트 그림은 sprites.js (window.BTSprites)
   · 이 파일: 화면 · 입력(터치 버튼 DAS/ARR + 스와이프 + 키보드) ·
     사운드(Web Audio 합성, iOS Safari 무음 스위치 대응) · BGM · 연출
   · 저장 키(bt_* — sync.js 가 가족 동기화):
       bt_player, bt_muted, bt_bgm, bt_best_rye, bt_best_yeo, bt_best_all
     (앱이 켜질 때 기본값을 localStorage 에 쓰지 않는다 — 사용자가 바꿀 때만)
   ============================================================ */
(function () {
  'use strict';

  var Core = window.BTCore;
  var SP = window.BTSprites;
  if (!Core || !SP) return;

  /* ============================== 저장소 (bt_*) ============================== */
  var KEYS = {
    player: 'bt_player',
    muted: 'bt_muted',
    bgm: 'bt_bgm',
    best: function (p) { return 'bt_best_' + p; },
    all: 'bt_best_all'
  };
  var PLAYERS = {
    rye: { name: '려은', color: '#ff6b81' },
    yeo: { name: '여립', color: '#5aa9ff' }
  };

  function readStr(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function readNum(k) { var n = parseInt(readStr(k), 10); return isNaN(n) ? 0 : n; }
  function store(k, v) {
    try {
      window.localStorage.setItem(k, String(v));
      if (window.PWASync && typeof window.PWASync.localWrite === 'function') window.PWASync.localWrite(k);
    } catch (e) {}
  }
  function readSession(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }

  /* ============================== 상태 ============================== */
  var state = {
    screen: 'title',
    phase: 'title',        /* title | playing | paused | over */
    player: 'rye',
    muted: false,
    bgmOn: true
  };
  var game = null;

  /* ============================== 사운드 엔진 ============================== */
  function hideAudioTip() {
    var tip = $('audio-tip');
    if (tip) tip.classList.add('hidden');
  }

  var Sound = (function () {
    var AC = window.AudioContext || window.webkitAudioContext || null;
    var ctx = null, master = null, sfxBus = null, musicBus = null, comp = null, noiseBuf = null;
    var muted = false, bgmOn = true, hold = false;
    var bgmTimer = null, bgmNext = 0, bgmStep = 0, bgmActive = false;

    /* iOS 16.4+ Safari: audioSession 을 'playback' 으로 선언해야
       아이폰 무음 스위치가 켜져 있어도 Web Audio 소리가 난다 */
    function setPlaybackSession() {
      try {
        if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
          navigator.audioSession.type = 'playback';
        }
      } catch (e) {}
    }

    /* iOS 고전 언락: 1프레임짜리 무음 버퍼를 흘려 오디오 하드웨어를 깨운다 */
    function kickSilentBuffer() {
      if (!ctx) return;
      try {
        var b = ctx.createBuffer(1, 1, 22050);
        var s = ctx.createBufferSource();
        if (!b || !s) return;
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) {}
    }

    /* iOS Safari 는 백그라운드·전화 후에 'suspended' 가 아니라 'interrupted' 상태가 된다 */
    function isSuspended() { return !!ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted'); }
    function isRunning() { return !!ctx && ctx.state === 'running'; }
    function hasContext() { return !!ctx; }

    function tryResume() {
      if (!ctx || !ctx.resume || hold) return;
      kickSilentBuffer();
      try {
        var p = ctx.resume();
        if (p && typeof p.then === 'function') p.then(function () { if (isRunning()) hideAudioTip(); }, function () {});
      } catch (e) {}
    }

    function ensure() {
      if (!AC) return null;
      setPlaybackSession();
      if (!ctx) {
        try {
          ctx = new AC();
          comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 5;
          comp.attack.value = 0.004; comp.release.value = 0.2;
          master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
          master.connect(comp); comp.connect(ctx.destination);
          musicBus = ctx.createGain(); musicBus.gain.value = 0.62; musicBus.connect(master);
          sfxBus = ctx.createGain(); sfxBus.gain.value = 1.0; sfxBus.connect(master);
          var len = Math.floor(ctx.sampleRate * 0.5);
          noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          ctx.onstatechange = function () {
            if (isRunning()) hideAudioTip();
            else if (isSuspended() && !hold) tryResume();
          };
        } catch (e) { ctx = null; master = null; }
      }
      if (isSuspended() && !hold) tryResume();
      return ctx;
    }

    function unlock() {
      setPlaybackSession();
      var c = ensure();
      if (!c) return;
      if (isSuspended() && !hold) tryResume();
    }

    function setMuted(m) {
      muted = !!m;
      if (master && ctx) {
        try { master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02); }
        catch (e) { master.gain.value = muted ? 0 : 0.9; }
      }
    }
    function setBgmOn(b) { bgmOn = !!b; }
    function setHold(h) {
      hold = !!h;
      if (hold) stopBgmTimer();
    }
    function suspend() { hold = true; if (ctx && ctx.suspend) { try { ctx.suspend(); } catch (e) {} } }
    function resume() {
      hold = false;
      if (!ctx || !ctx.resume) return;
      kickSilentBuffer();
      try {
        var p = ctx.resume();
        if (p && typeof p.then === 'function') p.then(function () { if (isRunning()) hideAudioTip(); }, function () {});
      } catch (e) {}
    }

    /* ---------- 기본 합성 도우미 ---------- */
    function tone(f0, f1, t0, dur, type, vol, delay) {
      if (!ctx) return;
      var t = t0 + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) {
        if (o.frequency.exponentialRampToValueAtTime) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        else o.frequency.setValueAtTime(f1, t + dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
    }

    function noise(t0, dur, vol, freq, q, delay) {
      if (!ctx || !noiseBuf) return;
      var t = t0 + (delay || 0);
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = q || 1;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(sfxBus);
      src.start(t, Math.random() * 0.15); src.stop(t + dur + 0.03);
    }

    /* 고양이 울음 "냥/뾰롱" 합성: 미 → 야~옹 으로 미끄러지는 삼각파 + 배음 */
    function meow(t0, base, dur, vol) {
      if (!ctx) return;
      dur = dur || 0.26;
      vol = vol || 0.28;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(base * 0.78, t0);
      o.frequency.exponentialRampToValueAtTime(base * 1.28, t0 + dur * 0.35);
      o.frequency.exponentialRampToValueAtTime(base * 0.86, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      g.gain.setValueAtTime(vol, t0 + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + dur + 0.06);

      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(base * 1.56, t0);
      o2.frequency.exponentialRampToValueAtTime(base * 2.56, t0 + dur * 0.35);
      o2.frequency.exponentialRampToValueAtTime(base * 1.72, t0 + dur);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1200, base * 4);
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.linearRampToValueAtTime(vol * 0.22, t0 + 0.02);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o2.connect(lp); lp.connect(g2); g2.connect(sfxBus); o2.start(t0); o2.stop(t0 + dur + 0.06);
    }

    /* ---------- 효과음 ---------- */
    function sfx(name, n, combo) {
      if (!ctx || muted) return;
      if (ctx.state !== 'running' && ctx.state !== 'interrupted' && ctx.state !== 'suspended') return;
      var t = ctx.currentTime + 0.004;
      if (name === 'move') {
        tone(340, 300, t, 0.035, 'square', 0.07);
      } else if (name === 'rotate') {
        tone(520, 700, t, 0.055, 'triangle', 0.12);
        tone(780, 1040, t, 0.04, 'sine', 0.05, 0.02);
      } else if (name === 'lock') {
        tone(210, 140, t, 0.07, 'triangle', 0.18);
        noise(t, 0.05, 0.10, 500, 1.2);
      } else if (name === 'harddrop') {
        noise(t, 0.09, 0.22, 320, 0.9);
        tone(165, 70, t, 0.11, 'square', 0.14);
      } else if (name === 'hold') {
        tone(420, 620, t, 0.08, 'triangle', 0.14);
        tone(620, 620, t, 0.05, 'sine', 0.06, 0.06);
      } else if (name === 'clear') {
        var lines = n || 1;
        var cb = Math.max(1, Math.min(combo || 1, 6));
        var base = 560 * Math.pow(1.12, (lines - 1) + (cb - 1) * 0.5);
        meow(t, base, 0.24 + lines * 0.02, 0.26);
        var notes = lines >= 3 ? [1.5, 2, 2.5, 3] : lines === 2 ? [1.5, 2, 2.5] : [1.5, 2];
        for (var i = 0; i < notes.length; i++) {
          tone(notes[i] * base, notes[i] * base * 1.01, t, 0.09, 'square', 0.075, 0.06 + i * 0.055);
        }
      } else if (name === 'tetris') {
        meow(t, 660, 0.34, 0.3);
        var arp = [523, 659, 784, 1047, 1319, 1568, 2093];
        for (var j = 0; j < arp.length; j++) {
          tone(arp[j], arp[j], t, 0.16, j % 2 ? 'triangle' : 'square', 0.11, 0.08 + j * 0.06);
        }
        noise(t, 0.2, 0.10, 3000, 0.8, 0.05);
        for (var k = 0; k < 6; k++) tone(1500 + Math.random() * 1200, 2400 + Math.random() * 1200, t, 0.12, 'sine', 0.045, 0.5 + k * 0.055);
      } else if (name === 'levelup') {
        var lv = [392, 523, 659, 784, 1047, 1319];
        for (var a = 0; a < lv.length; a++) tone(lv[a], lv[a], t, 0.14, 'triangle', 0.13, a * 0.065);
      } else if (name === 'gameover') {
        meow(t, 430, 0.42, 0.24);
        meow(t + 0.3, 330, 0.55, 0.2);
        var dn = [392, 330, 262, 196];
        for (var b = 0; b < dn.length; b++) tone(dn[b], dn[b], t, 0.2, 'triangle', 0.1, 0.55 + b * 0.13);
      } else if (name === 'record') {
        var rf = [523, 659, 784, 1047, 1319, 1568, 2093];
        for (var r = 0; r < rf.length; r++) tone(rf[r], rf[r], t, 0.16, r % 2 ? 'square' : 'triangle', 0.12, r * 0.07);
      } else if (name === 'click') {
        tone(660, 880, t, 0.05, 'square', 0.1);
      } else if (name === 'select') {
        tone(587, 587, t, 0.05, 'triangle', 0.16);
        tone(880, 880, t, 0.07, 'triangle', 0.16, 0.05);
      } else if (name === 'pause') {
        tone(520, 392, t, 0.08, 'triangle', 0.14);
      }
    }

    /* ---------- 8비트 아케이드 BGM (자체 작곡 · 8마디 64스텝) ---------- */
    var MELODY = [
      76, 0, 79, 76, 84, 0, 83, 79,
      81, 0, 79, 76, 77, 79, 81, 0,
      79, 0, 76, 72, 74, 76, 79, 0,
      81, 79, 77, 74, 76, 0, 72, 0,
      76, 0, 79, 76, 84, 0, 86, 88,
      86, 0, 84, 81, 79, 81, 84, 0,
      81, 0, 77, 81, 79, 0, 76, 79,
      77, 76, 74, 71, 72, 0, 0, 0
    ];
    var BASS_ROOTS = [48, 41, 48, 43, 48, 41, 41, 43];  /* C F C G C F F G */
    var STEP_SEC = 60 / 128 / 2;                        /* 128 BPM 8분음표 */

    function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

    function scheduleBgmStep(step, time) {
      if (!ctx) return;
      var m = MELODY[step];
      if (m) {
        var f = midiFreq(m);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(f, time);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(0.062, time + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SEC * 0.92);
        o.connect(g); g.connect(musicBus); o.start(time); o.stop(time + STEP_SEC);
        var o2 = ctx.createOscillator(), g2 = ctx.createGain();
        o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2, time);
        g2.gain.setValueAtTime(0.0001, time);
        g2.gain.linearRampToValueAtTime(0.028, time + 0.008);
        g2.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SEC * 0.6);
        o2.connect(g2); g2.connect(musicBus); o2.start(time); o2.stop(time + STEP_SEC);
      }
      var bar = Math.floor(step / 8), inBar = step % 8;
      var root = BASS_ROOTS[bar % BASS_ROOTS.length];
      var bf = midiFreq(root + (inBar % 2 === 0 ? 0 : 7));
      var bo = ctx.createOscillator(), bg = ctx.createGain();
      bo.type = 'triangle'; bo.frequency.setValueAtTime(bf, time);
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.linearRampToValueAtTime(0.105, time + 0.008);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + STEP_SEC * 0.85);
      bo.connect(bg); bg.connect(musicBus); bo.start(time); bo.stop(time + STEP_SEC);

      if (inBar % 2 === 1 && noiseBuf) {
        var ns = ctx.createBufferSource(); ns.buffer = noiseBuf;
        var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(0.03, time); ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
        ns.connect(hp); hp.connect(ng); ng.connect(musicBus);
        ns.start(time, Math.random() * 0.1); ns.stop(time + 0.04);
      }
      if (inBar === 0 || inBar === 4) {
        var ko = ctx.createOscillator(), kg = ctx.createGain();
        ko.type = 'sine'; ko.frequency.setValueAtTime(140, time);
        ko.frequency.exponentialRampToValueAtTime(45, time + 0.1);
        kg.gain.setValueAtTime(0.0001, time);
        kg.gain.linearRampToValueAtTime(0.15, time + 0.005);
        kg.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
        ko.connect(kg); kg.connect(musicBus); ko.start(time); ko.stop(time + 0.15);
      }
    }

    function bgmPump() {
      if (!ctx || !bgmOn || muted || hold) return;
      if (ctx.state !== 'running') return;
      var horizon = ctx.currentTime + 0.14;
      if (bgmNext < ctx.currentTime - 0.05) bgmNext = ctx.currentTime + 0.05;
      var guard = 0;
      while (bgmNext < horizon && guard++ < 12) {
        scheduleBgmStep(bgmStep, bgmNext);
        bgmNext += STEP_SEC;
        bgmStep = (bgmStep + 1) % MELODY.length;
      }
    }

    function stopBgmTimer() {
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
      bgmActive = false;
      bgmNext = 0;
      bgmStep = 0;
    }

    function setBgmPlaying(on) {
      if (on) {
        if (!ctx || bgmActive) return;
        if (!bgmOn || muted || hold) return;
        bgmActive = true;
        if (!bgmNext || bgmNext < ctx.currentTime) { bgmNext = ctx.currentTime + 0.07; bgmStep = 0; }
        bgmTimer = setInterval(bgmPump, 30);
        bgmPump();
      } else {
        stopBgmTimer();
      }
    }

    return {
      unlock: unlock,
      ensure: ensure,
      sfx: sfx,
      meow: meow,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      setBgmOn: setBgmOn,
      isBgmOn: function () { return bgmOn; },
      setBgmPlaying: setBgmPlaying,
      isBgmActive: function () { return bgmActive; },
      setHold: setHold,
      suspend: suspend,
      resume: resume,
      isSuspended: isSuspended,
      isRunning: isRunning,
      hasContext: hasContext,
      hasAudio: function () { return !!AC; }
    };
  })();

  /* ============================== 캔버스 · 그리기 ============================== */
  var ART = { boardW: 120, boardH: 240, cell: 12, prevW: 32, nextH: 104, catW: 40, catH: 34, catOffX: 4, catOffY: 6 };

  var boardCv = $('board'), boardCtx = boardCv.getContext('2d');
  var holdCv = $('hold-canvas'), holdCtx = holdCv.getContext('2d');
  var nextCv = $('next-canvas'), nextCtx = nextCv.getContext('2d');
  var catCv = $('cat-canvas'), catCtx = catCv.getContext('2d');
  var titleCatCv = $('title-cat'), titleCatCtx = titleCatCv.getContext('2d');

  var dpr = function () { return Math.min(window.devicePixelRatio || 1, 3); };

  var boardS = 0, blockSet = null;
  var prevS = 0, prevSet = null;
  var catS = 0, catSet = null, catCollar = null;
  var titleCatS = 0, titleCatSet = null;

  function setupBoardCanvas() {
    var rect = boardCv.getBoundingClientRect();
    var cssW = rect.width > 10 ? rect.width : 240;
    var S = Math.max(2, Math.round(cssW * dpr() / ART.boardW));
    boardS = S;
    boardCv.width = ART.boardW * S;
    boardCv.height = ART.boardH * S;
    boardCtx.setTransform(S, 0, 0, S, 0, 0);
    boardCtx.imageSmoothingEnabled = false;
    blockSet = SP.makeBlockSet(S);
  }

  function setupPreviewCanvases() {
    var rect = holdCv.getBoundingClientRect();
    var cssW = rect.width > 10 ? rect.width : 48;
    var S = Math.max(2, Math.round(cssW * dpr() / ART.prevW));
    prevS = S;
    holdCv.width = ART.prevW * S; holdCv.height = ART.prevW * S;
    nextCv.width = ART.prevW * S; nextCv.height = ART.nextH * S;
    holdCtx.setTransform(S, 0, 0, S, 0, 0);
    nextCtx.setTransform(S, 0, 0, S, 0, 0);
    holdCtx.imageSmoothingEnabled = false;
    nextCtx.imageSmoothingEnabled = false;
    prevSet = SP.makeBlockSet(S);
  }

  function setupCatCanvas() {
    var rect = catCv.getBoundingClientRect();
    var cssW = rect.width > 10 ? rect.width : 46;
    var S = Math.max(2, Math.round(cssW * dpr() / ART.catW));
    catS = S;
    catCv.width = ART.catW * S; catCv.height = ART.catH * S;
    if (catSet && catCollar === PLAYERS[state.player].color) return;
    catCollar = PLAYERS[state.player].color;
    catSet = SP.makeCatSet(S, catCollar);
  }

  function setupTitleCat() {
    var rect = titleCatCv.getBoundingClientRect();
    var cssW = rect.width > 10 ? rect.width : 120;
    var S = Math.max(2, Math.round(cssW * dpr() / ART.catW));
    if (S === titleCatS && titleCatSet) return;
    titleCatS = S;
    titleCatCv.width = ART.catW * S; titleCatCv.height = ART.catH * S;
    titleCatSet = SP.makeCatSet(S, PLAYERS[state.player].color);
    titleCatCtx.imageSmoothingEnabled = false;
  }

  function setupAllCanvases() {
    setupBoardCanvas();
    setupPreviewCanvases();
    setupCatCanvas();
    prevDirty = true;
  }

  /* 타이틀 화면 아래 고양이 블록 7종 미리보기 */
  function buildTitleBlocks() {
    var wrap = $('title-blocks');
    if (!wrap || wrap.childNodes.length) return;
    var set = SP.makeBlockSet(2);
    SP.TYPES.forEach(function (t) {
      var cv = document.createElement('canvas');
      cv.width = 24; cv.height = 24;
      var ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(set.blocks[t], 0, 0, 24, 24);
      wrap.appendChild(cv);
    });
  }

  /* ---------- 파티클 ---------- */
  var particles = [];
  var PARTICLE_COLORS = ['#FFE066', '#FF9FB4', '#8BF1C0', '#C9A9FF', '#FFB57F', '#96D5FF', '#FFF4EE'];

  function spawnClearParticles(rows, tetris) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      for (var c = 0; c < 10; c++) {
        var n = tetris ? 2 : 1;
        for (var k = 0; k < n; k++) {
          var roll = Math.random();
          var kind = roll < 0.5 ? 'paw' : (roll < 0.82 ? 'star' : 'heart');
          particles.push({
            x: c * 12 + 6 + (Math.random() - 0.5) * 8,
            y: r * 12 + 6 + (Math.random() - 0.5) * 4,
            vx: (Math.random() - 0.5) * 80,
            vy: -34 - Math.random() * 78,
            g: 170,
            life: 0,
            max: 0.55 + Math.random() * 0.55,
            kind: kind,
            color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
            size: 1.5 + Math.random() * 1.2
          });
        }
      }
    }
    if (particles.length > 260) particles.splice(0, particles.length - 260);
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life += dt;
      if (p.life >= p.max) { particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawParticles(ctx) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var k = p.life / p.max;
      ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, (1 - k) / 0.3);
      ctx.fillStyle = p.color;
      var s = p.size;
      if (p.kind === 'star') {
        ctx.fillRect(p.x - s * 1.5, p.y - s * 0.5, s * 3, s);
        ctx.fillRect(p.x - s * 0.5, p.y - s * 1.5, s, s * 3);
        ctx.fillRect(p.x - s * 0.9, p.y - s * 0.9, s * 1.8, s * 1.8);
      } else if (p.kind === 'paw') {
        ctx.fillRect(p.x - s, p.y - s * 0.1, s * 2, s * 1.3);
        ctx.fillRect(p.x - s * 1.6, p.y - s * 1.1, s * 0.8, s * 0.8);
        ctx.fillRect(p.x - s * 0.35, p.y - s * 1.65, s * 0.8, s * 0.8);
        ctx.fillRect(p.x + s * 0.8, p.y - s * 1.1, s * 0.8, s * 0.8);
      } else {
        ctx.fillRect(p.x - s * 1.2, p.y - s * 0.95, s * 0.95, s * 0.95);
        ctx.fillRect(p.x + s * 0.25, p.y - s * 0.95, s * 0.95, s * 0.95);
        ctx.fillRect(p.x - s * 1.2, p.y - s * 0.1, s * 2.4, s * 0.85);
        ctx.fillRect(p.x - s * 0.75, p.y + s * 0.75, s * 1.5, s * 0.65);
        ctx.fillRect(p.x - s * 0.3, p.y + s * 1.4, s * 0.6, s * 0.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 보드 그리기 ---------- */
  function renderBoard(time) {
    var ctx = boardCtx;
    if (!boardS || !blockSet) return;
    ctx.setTransform(boardS, 0, 0, boardS, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#100b24';
    ctx.fillRect(0, 0, ART.boardW, ART.boardH);

    /* 은은한 체커 무늬 + 격자선 */
    ctx.fillStyle = 'rgba(255,255,255,0.024)';
    for (var rr = 0; rr < 20; rr++) {
      for (var cc = 0; cc < 10; cc++) {
        if ((rr + cc) % 2 === 0) ctx.fillRect(cc * 12, rr * 12, 12, 12);
      }
    }
    ctx.strokeStyle = 'rgba(160,130,255,0.085)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (var i = 1; i < 10; i++) { ctx.moveTo(i * 12, 0); ctx.lineTo(i * 12, 240); }
    for (var j = 1; j < 20; j++) { ctx.moveTo(0, j * 12); ctx.lineTo(120, j * 12); }
    ctx.stroke();

    if (game) {
      var blocks = blockSet.blocks, ghosts = blockSet.ghosts;
      var clearingRows = game.clearing ? game.clearing.rows : null;

      for (var r = 0; r < 20; r++) {
        var isClearing = clearingRows && clearingRows.indexOf(r) !== -1;
        for (var c = 0; c < 10; c++) {
          var t = game.board[r][c];
          if (!t) continue;
          ctx.drawImage(blocks[t], c * 12, r * 12, 12, 12);
          if (isClearing) {
            var k = 0.5 + 0.5 * Math.sin(time / 24 + c * 0.7);
            ctx.fillStyle = 'rgba(255,252,230,' + (0.22 + k * 0.68).toFixed(3) + ')';
            ctx.fillRect(c * 12, r * 12, 12, 12);
          }
        }
      }

      if (game.cur && !game.clearing) {
        var cur = game.cur;
        var gy = game.ghostY();
        var cs = Core.SHAPES[cur.type][cur.rot];
        var idx;
        if (gy !== cur.y) {
          for (idx = 0; idx < cs.length; idx++) {
            var gyRow = gy + cs[idx][1];
            if (gyRow >= 0) ctx.drawImage(ghosts[cur.type], (cur.x + cs[idx][0]) * 12, gyRow * 12, 12, 12);
          }
        }
        for (idx = 0; idx < cs.length; idx++) {
          var pyRow = cur.y + cs[idx][1];
          if (pyRow >= 0) ctx.drawImage(blocks[cur.type], (cur.x + cs[idx][0]) * 12, pyRow * 12, 12, 12);
        }
      }
    }

    drawParticles(ctx);
  }

  /* ---------- 홀드 · 넥스트 미리보기 ---------- */
  var prevDirty = true;

  function drawMiniPiece(ctx, type, cx, cy, cell) {
    if (!type || !prevSet) return;
    var blocks = prevSet.blocks;
    var cells = Core.SHAPES[type][0];
    var minX = 9, maxX = -9, minY = 9, maxY = -9;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i][0] < minX) minX = cells[i][0];
      if (cells[i][0] > maxX) maxX = cells[i][0];
      if (cells[i][1] < minY) minY = cells[i][1];
      if (cells[i][1] > maxY) maxY = cells[i][1];
    }
    var w = (maxX - minX + 1) * cell, h = (maxY - minY + 1) * cell;
    var ox = Math.round(cx - w / 2 - minX * cell);
    var oy = Math.round(cy - h / 2 - minY * cell);
    for (var j = 0; j < cells.length; j++) {
      ctx.drawImage(blocks[type], ox + cells[j][0] * cell, oy + cells[j][1] * cell, cell, cell);
    }
  }

  function renderPreviews() {
    if (!prevDirty || !prevSet) return;
    prevDirty = false;

    holdCtx.setTransform(prevS, 0, 0, prevS, 0, 0);
    holdCtx.imageSmoothingEnabled = false;
    holdCtx.clearRect(0, 0, ART.prevW, ART.prevW);
    if (game && game.hold) drawMiniPiece(holdCtx, game.hold, 16, 16, 8);

    nextCtx.setTransform(prevS, 0, 0, prevS, 0, 0);
    nextCtx.imageSmoothingEnabled = false;
    nextCtx.clearRect(0, 0, ART.prevW, ART.nextH);
    if (game) {
      var nx = game.nextPreview(3);
      if (nx[0]) drawMiniPiece(nextCtx, nx[0], 16, 17, 8);
      if (nx[1]) drawMiniPiece(nextCtx, nx[1], 16, 53, 7);
      if (nx[2]) drawMiniPiece(nextCtx, nx[2], 16, 86, 7);
    }
  }

  /* ---------- 비스킷 고양이 ---------- */
  var catAnim = { mode: 'idle', t: 0, dur: 0 };

  function setCatAnim(mode, dur) {
    catAnim.mode = mode;
    catAnim.t = 0;
    catAnim.dur = dur || 0.6;
  }
  function updateCatAnim(dt) {
    if (catAnim.mode !== 'idle') {
      catAnim.t += dt;
      if (catAnim.t >= catAnim.dur) { catAnim.mode = 'idle'; catAnim.t = 0; }
    }
  }

  function drawCatFrame(ctx, cv, catSetRef, S, time, anim) {
    if (!catSetRef || !cv) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.imageSmoothingEnabled = false;

    var bt = time % 2900;
    var frame = (bt > 2700 && bt < 2860) ? catSetRef.idle1 : catSetRef.idle0;
    var ox = ART.catOffX, oy = ART.catOffY;

    var cw = SP.CAT.w, chh = SP.CAT.h;
    if (anim && anim.mode === 'happy') {
      var k = Math.min(1, anim.t / anim.dur);
      var hop = Math.sin(k * Math.PI) * 4;
      var tilt = Math.sin(k * Math.PI * 2) * 0.12;
      var squash = 1 + Math.sin(k * Math.PI) * 0.09;   /* 귀 쫑긋! */
      ctx.save();
      ctx.translate(ox + 16, oy + 26 - hop);
      ctx.rotate(tilt);
      ctx.scale(1, squash);
      ctx.drawImage(frame, -16, -26, cw, chh);
      ctx.restore();
    } else if (anim && anim.mode === 'dance') {
      var hop2 = Math.abs(Math.sin(anim.t * 9)) * 4;
      var tilt2 = Math.sin(anim.t * 9) * 0.16;
      ctx.save();
      ctx.translate(ox + 16, oy + 26 - hop2);
      ctx.rotate(tilt2);
      ctx.drawImage(frame, -16, -26, cw, chh);
      ctx.restore();
    } else {
      var breathe = Math.sin(time / 520) * 0.45;
      ctx.drawImage(frame, ox, oy + breathe, cw, chh);
    }
  }

  /* ---------- HUD · 말풍선 · 배너 · 화면 효과 ---------- */
  function updateHud() {
    if (!game) return;
    var bestKey = readNum(KEYS.best(state.player));
    var bestAll = readNum(KEYS.all);
    var best = Math.max(bestKey, bestAll, game.score);
    $('hud-score').textContent = fmt(game.score);
    $('hud-level').textContent = String(game.level);
    $('hud-lines').textContent = String(game.lines);
    $('hud-best').textContent = fmt(best);
    $('combo-val').textContent = String(game.combo || 0);
    var holdBox = $('hold-box');
    holdBox.classList.toggle('used', !game.canHold);
    holdBox.setAttribute('aria-pressed', game.hold ? 'true' : 'false');
  }

  function pulseStat(cls) {
    var el = document.querySelector('.hud .stat.' + cls);
    if (!el) return;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }

  var bubbleTimer = null;
  function showBubble(text, big, ms) {
    var b = $('bubble');
    b.textContent = text;
    b.classList.toggle('big', !!big);
    b.classList.remove('hidden');
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { b.classList.add('hidden'); }, ms || 950);
  }

  var bannerTimer = null;
  function showBanner(text, cls, ms) {
    var el = $('banner');
    el.className = 'banner' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.add('hidden'); }, ms || 900);
  }

  var flashTimer = null;
  function flashScreen() {
    var f = $('flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { f.classList.remove('on'); }, 400);
  }

  var shakeTimer = null;
  function addShake() {
    var w = $('board-wrap');
    w.classList.remove('shake');
    void w.offsetWidth;
    w.classList.add('shake');
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(function () { w.classList.remove('shake'); }, 320);
  }

  /* ============================== 게임 이벤트 ============================== */
  function handleEvent(type, data) {
    if (type === 'move') {
      Sound.sfx('move');
    } else if (type === 'rotate') {
      Sound.sfx('rotate');
    } else if (type === 'softdrop') {
      /* 소프트 드롭은 조용히 */
    } else if (type === 'harddrop') {
      Sound.sfx('harddrop');
      addShake();
    } else if (type === 'lock') {
      Sound.sfx('lock');
    } else if (type === 'hold') {
      Sound.sfx('hold');
      prevDirty = true;
    } else if (type === 'spawn') {
      prevDirty = true;
    } else if (type === 'clear') {
      onClear(data);
    } else if (type === 'levelup') {
      Sound.sfx('levelup');
    } else if (type === 'over') {
      onGameOver(data);
    }
    updateHud();
  }

  function onClear(d) {
    prevDirty = true;
    spawnClearParticles(d.rows, d.tetris);
    pulseStat('score');

    if (d.tetris) {
      Sound.sfx('tetris');
      flashScreen();
      addShake();
      showBanner('비스킷 퍼팩트냥!', '', 1300);
      showBubble(d.combo >= 2 ? ('콤보 ×' + d.combo + ' 퍼팩트냥!!') : '퍼팩트냥!!', true, 1400);
      setCatAnim('dance', 2.3);
    } else {
      Sound.sfx('clear', d.lines, d.combo);
      setCatAnim('happy', 0.62);
      var msgs = {
        1: ['야옹!', '냥!', '옹!', '냥냥!'],
        2: ['냥냥!', '야옹야옹!', '두 줄 냥!'],
        3: ['냥! 냥! 냥!', '세 줄 냥냥!', '야옹~ 냥!']
      };
      var arr = msgs[d.lines] || ['야옹!'];
      var txt = arr[Math.floor(Math.random() * arr.length)];
      if (d.combo >= 2) txt = '콤보 ×' + d.combo + ' ' + txt;
      showBubble(txt, d.lines >= 3, 1000);
      if (d.lines === 1) showBanner('+' + fmt(d.gain), 'small', 720);
      else if (d.lines === 2) showBanner('냥냥! +' + fmt(d.gain), 'mid', 900);
      else showBanner('냥냥냥! +' + fmt(d.gain), 'mid', 1000);
      if (d.lines >= 3) flashScreen();
    }
    if (d.comboBonus > 0) pulseStat('score');
    updateHud();
  }

  function onGameOver(d) {
    state.phase = 'over';
    clearInputs();
    Sound.setBgmPlaying(false);
    Sound.sfx('gameover');
    setCatAnim('idle', 0);
    showBubble('냐아~', false, 1600);

    var key = KEYS.best(state.player);
    var prevBest = readNum(key);
    var isRecord = d.score > prevBest && d.score > 0;
    if (isRecord) {
      store(key, d.score);
      if (d.score > readNum(KEYS.all)) store(KEYS.all, d.score);
      setTimeout(function () { if (state.phase === 'over') Sound.sfx('record'); }, 620);
    }
    $('new-record').classList.toggle('hidden', !isRecord);
    $('over-title').textContent = isRecord ? '신기록이다냥!' : '게임 끝!';
    $('over-score').textContent = fmt(d.score);
    $('over-meta').textContent = '줄 ' + d.lines + ' · 레벨 ' + d.level;
    $('over-best').textContent = fmt(Math.max(prevBest, d.score));
    $('over-msg').textContent = isRecord
      ? '비스킷이 신나서 춤추고 있어!'
      : (d.score >= prevBest && d.score > 0 ? '최고점이랑 같아! 대단해!' : '냐아~ 다음엔 더 잘할 수 있어!');
    $('over-overlay').classList.remove('hidden');
    refreshTitleBests();
    updateHud();
  }

  /* ============================== 입력 ============================== */
  var input = { left: false, right: false, down: false };
  var DAS = 170, ARR = 55;
  var dasDir = 0, dasTimer = 0, arrTimer = 0;

  function clearInputs() {
    input.left = input.right = input.down = false;
    dasDir = 0; dasTimer = 0; arrTimer = 0;
    var btns = document.querySelectorAll('.pad-btn.down-active');
    for (var i = 0; i < btns.length; i++) btns[i].classList.remove('down-active');
    if (game) game.softDropping = false;
  }

  /* 한 번 누를 때(빠른 탭 포함) 즉시 한 칸 이동 + 그 자리에서 DAS/ARR 시작 */
  function pressDir(dir) {
    if (dir < 0) input.left = true; else input.right = true;
    dasDir = dir; dasTimer = 0; arrTimer = 0;
    if (game && state.phase === 'playing') game.move(dir);
  }

  function updateDAS(dtMs) {
    var dir = input.left && !input.right ? -1 : (input.right && !input.left ? 1 : 0);
    if (dir !== dasDir) {
      dasDir = dir; dasTimer = 0; arrTimer = 0;
      if (dir !== 0 && game) game.move(dir);
    } else if (dir !== 0) {
      var prev = dasTimer;
      dasTimer += dtMs;
      if (dasTimer >= DAS) {
        if (prev < DAS) arrTimer = ARR;
        else arrTimer += dtMs;
        var guard = 0;
        while (arrTimer >= ARR && guard++ < 10) {
          arrTimer -= ARR;
          if (game) game.move(dir);
        }
      }
    }
    if (game) game.softDropping = input.down;
  }

  function bindHoldButton(btn, onDown, onUp) {
    if (!btn) return;
    btn.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      try { if (btn.setPointerCapture && ev.pointerId != null) btn.setPointerCapture(ev.pointerId); } catch (e) {}
      btn.classList.add('down-active');
      onDown(ev);
    });
    var end = function (ev) {
      btn.classList.remove('down-active');
      if (onUp) onUp(ev);
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function bindPad() {
    bindHoldButton($('pad-left'), function () { Sound.unlock(); pressDir(-1); }, function () { input.left = false; });
    bindHoldButton($('pad-right'), function () { Sound.unlock(); pressDir(1); }, function () { input.right = false; });
    bindHoldButton($('pad-down'), function () {
      Sound.unlock();
      input.down = true;
      if (game && state.phase === 'playing') game.stepDown();
    }, function () { input.down = false; });

    var rot = $('pad-rot');
    rot.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      rot.classList.add('down-active');
      Sound.unlock();
      if (game && state.phase === 'playing') game.rotate(1);
    });
    var rotEnd = function () { rot.classList.remove('down-active'); };
    rot.addEventListener('pointerup', rotEnd);
    rot.addEventListener('pointercancel', rotEnd);
    rot.addEventListener('pointerleave', rotEnd);
    rot.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    var drop = $('pad-drop');
    drop.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      drop.classList.add('down-active');
      Sound.unlock();
      if (game && state.phase === 'playing') game.hardDrop();
    });
    var dropEnd = function () { drop.classList.remove('down-active'); };
    drop.addEventListener('pointerup', dropEnd);
    drop.addEventListener('pointercancel', dropEnd);
    drop.addEventListener('pointerleave', dropEnd);
    drop.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    var hold = $('hold-box');
    hold.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      Sound.unlock();
      if (game && state.phase === 'playing') game.holdPiece();
    });
    hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* 보드 위 스와이프: 좌우 = 이동, 아래로 끌기 = 소프트 드롭, 탭 = 회전, 빠른 아래 스와이프 = 하드 드롭 */
  function bindBoardTouch() {
    var el = $('board-wrap');
    var t = null;

    el.addEventListener('pointerdown', function (ev) {
      if (state.phase !== 'playing') return;
      if (t) return;
      t = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, lx: ev.clientX, ly: ev.clientY, st: nowMs(), moved: false };
      try { if (el.setPointerCapture && ev.pointerId != null) el.setPointerCapture(ev.pointerId); } catch (e) {}
      ev.preventDefault();
    });

    el.addEventListener('pointermove', function (ev) {
      if (!t || ev.pointerId !== t.id || !game) return;
      var CELL = 22;
      var dx = ev.clientX - t.lx, dy = ev.clientY - t.ly;
      var guard = 0;
      while (Math.abs(dx) >= CELL && guard++ < 5) {
        var s = dx > 0 ? 1 : -1;
        if (game.move(s)) { t.moved = true; t.lx += s * CELL; dx = ev.clientX - t.lx; }
        else { t.lx = ev.clientX - s * (CELL - 1); break; }
      }
      while (dy >= CELL && guard++ < 10) {
        if (game.stepDown()) { t.moved = true; t.ly += CELL; dy = ev.clientY - t.ly; }
        else { t.ly = ev.clientY; break; }
      }
      if (dy < -CELL) t.ly = ev.clientY;
    });

    function end(ev) {
      if (!t || ev.pointerId !== t.id) return;
      var dur = nowMs() - t.st;
      var dx = ev.clientX - t.sx, dy = ev.clientY - t.sy;
      if (t.moved) {
        if (dy > 46 && dur < 300 && Math.abs(dx) < 40 && game) game.hardDrop();
      } else if (dur < 280 && Math.abs(dx) < 14 && Math.abs(dy) < 14) {
        if (game) game.rotate(1);
      }
      t = null;
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', function (ev) { if (t && ev.pointerId === t.id) t = null; });
  }

  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function bindKeyboard() {
    window.addEventListener('keydown', function (ev) {
      if (state.screen !== 'play') return;
      var k = ev.key;
      var handled = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'x', 'X', 'z', 'Z', 'c', 'C', 'Shift', 'p', 'P', 'Escape'];
      if (handled.indexOf(k) === -1) return;
      if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;

      if (k === ' ' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'ArrowLeft' || k === 'ArrowRight') ev.preventDefault();

      if (state.phase === 'paused') {
        if (k === 'p' || k === 'P' || k === 'Escape' || k === ' ') { if (!ev.repeat) resumeGame(); }
        return;
      }
      if (state.phase === 'over') {
        if ((k === ' ' || k === 'Enter') && !ev.repeat) startGame();
        return;
      }
      if (state.phase !== 'playing' || !game) return;
      Sound.unlock();

      if (k === 'ArrowLeft') { if (!input.left) pressDir(-1); }
      else if (k === 'ArrowRight') { if (!input.right) pressDir(1); }
      else if (k === 'ArrowDown') {
        if (!input.down) { input.down = true; game.stepDown(); }
      } else if (k === 'ArrowUp' || k === 'x' || k === 'X') {
        if (!ev.repeat) game.rotate(1);
      } else if (k === 'z' || k === 'Z') {
        if (!ev.repeat) game.rotate(-1);
      } else if (k === ' ') {
        if (!ev.repeat) game.hardDrop();
      } else if (k === 'c' || k === 'C' || k === 'Shift') {
        if (!ev.repeat) game.holdPiece();
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (!ev.repeat) pauseGame();
      }
    });

    window.addEventListener('keyup', function (ev) {
      if (ev.key === 'ArrowLeft') input.left = false;
      else if (ev.key === 'ArrowRight') input.right = false;
      else if (ev.key === 'ArrowDown') input.down = false;
    });
    window.addEventListener('blur', function () { clearInputs(); });
  }

  /* ============================== 화면 전환 · 게임 진행 ============================== */
  function refreshTitleBests() {
    $('best-rye').textContent = fmt(readNum(KEYS.best('rye')));
    $('best-yeo').textContent = fmt(readNum(KEYS.best('yeo')));
    $('best-all').textContent = fmt(readNum(KEYS.all));
  }

  function applyPlayerUi() {
    document.body.classList.toggle('who-rye', state.player === 'rye');
    document.body.classList.toggle('who-yeo', state.player === 'yeo');
    $('pick-rye').classList.toggle('on', state.player === 'rye');
    $('pick-yeo').classList.toggle('on', state.player === 'yeo');
    $('pick-rye').setAttribute('aria-pressed', state.player === 'rye' ? 'true' : 'false');
    $('pick-yeo').setAttribute('aria-pressed', state.player === 'yeo' ? 'true' : 'false');
  }

  function setPlayer(p) {
    if (p !== 'rye' && p !== 'yeo') return;
    var changed = state.player !== p;
    state.player = p;
    applyPlayerUi();
    store(KEYS.player, p);
    if (changed) {
      catCollar = null;
      titleCatSet = null;
      if (state.screen === 'play') { setupCatCanvas(); }
      else setupTitleCat();
      if (state.phase === 'playing' || state.phase === 'paused') {
        /* 타이틀로 돌아가지 않고는 바뀌지 않지만, 안전하게 최고점만 갱신 */
        updateHud();
      }
    }
    refreshTitleBests();
  }

  function showScreen(name) {
    var title = $('screen-title'), play = $('screen-play');
    if (name === 'play') {
      title.classList.add('hidden');
      play.classList.remove('hidden');
      state.screen = 'play';
      setupAllCanvases();
    } else {
      play.classList.add('hidden');
      title.classList.remove('hidden');
      state.screen = 'title';
      titleCatSet = null;
      setupTitleCat();
      refreshTitleBests();
    }
  }

  function startGame() {
    Sound.unlock();
    $('pause-overlay').classList.add('hidden');
    $('over-overlay').classList.add('hidden');
    $('banner').classList.add('hidden');
    $('bubble').classList.add('hidden');
    $('audio-tip').classList.add('hidden');
    particles.length = 0;
    clearInputs();
    catAnim.mode = 'idle'; catAnim.t = 0;

    if (state.screen !== 'play') showScreen('play');
    else { setupAllCanvases(); }
    setupCatCanvas();

    game = new Core.Tetris({ onEvent: handleEvent });
    state.phase = 'playing';
    game.start();
    prevDirty = true;
    updateHud();
    renderPreviews();
    Sound.setHold(false);
    Sound.unlock();
    syncBgm();
    Sound.sfx('select');
    maybeShowAudioTip();
  }

  function pauseGame() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    clearInputs();
    Sound.sfx('pause');
    Sound.setHold(true);
    Sound.setBgmPlaying(false);
    $('pause-overlay').classList.remove('hidden');
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    Sound.setHold(false);
    Sound.unlock();
    $('pause-overlay').classList.add('hidden');
    syncBgm();
    maybeShowAudioTip();
  }

  function quitToTitle() {
    state.phase = 'title';
    clearInputs();
    Sound.setBgmPlaying(false);
    Sound.setHold(false);
    $('pause-overlay').classList.add('hidden');
    $('over-overlay').classList.add('hidden');
    $('banner').classList.add('hidden');
    $('bubble').classList.add('hidden');
    game = null;
    particles.length = 0;
    showScreen('title');
  }

  /* ---------- 소리 토글 ---------- */
  function applyMuteUi() {
    var btns = document.querySelectorAll('#btn-mute, #btn-mute-title');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('muted', state.muted);
      btns[i].setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      btns[i].setAttribute('aria-label', state.muted ? '소리 켜기' : '소리 끄기');
    }
  }

  function syncBgm() {
    var want = state.phase === 'playing' && state.bgmOn && !state.muted;
    Sound.setBgmPlaying(want);
  }

  function setMuted(m) {
    state.muted = !!m;
    Sound.setMuted(state.muted);
    store(KEYS.muted, state.muted ? '1' : '0');
    applyMuteUi();
    if (!state.muted) Sound.unlock();
    syncBgm();
  }

  function setBgmOn(b) {
    state.bgmOn = !!b;
    Sound.setBgmOn(state.bgmOn);
    store(KEYS.bgm, state.bgmOn ? '1' : '0');
    var btn = $('btn-bgm');
    btn.classList.toggle('off', !state.bgmOn);
    btn.setAttribute('aria-pressed', state.bgmOn ? 'true' : 'false');
    btn.setAttribute('aria-label', state.bgmOn ? '음악 끄기' : '음악 켜기');
    Sound.unlock();
    syncBgm();
  }

  var tipTimer = null;
  function maybeShowAudioTip() {
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () {
      if (state.phase === 'playing' && !state.muted && Sound.hasAudio() && !Sound.isRunning()) {
        $('audio-tip').classList.remove('hidden');
      }
    }, 800);
  }

  /* ============================== 메인 루프 ============================== */
  var lastTs = 0;

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dtMs = Math.min(60, Math.max(0, ts - lastTs));
    lastTs = ts;
    var dt = dtMs / 1000;

    if (state.screen === 'title') {
      drawCatFrame(titleCatCtx, titleCatCv, titleCatSet, titleCatS, ts, null);
    } else {
      if (state.phase === 'playing' && game) {
        updateDAS(dtMs);
        game.tick(dtMs);
      }
      updateParticles(dt);
      updateCatAnim(dt);
      renderBoard(ts);
      renderPreviews();
      drawCatFrame(catCtx, catCv, catSet, catS, ts, catAnim);
    }
    requestAnimationFrame(loop);
  }

  /* ============================== 초기화 ============================== */
  function init() {
    /* 저장된 설정 읽기 (없으면 기본값 유지 — 저장소에 쓰지 않음) */
    var sessPlayer = readSession('bt_player');
    var savedPlayer = readStr(KEYS.player);
    state.player = (sessPlayer === 'yeo' || sessPlayer === 'rye') ? sessPlayer
      : (savedPlayer === 'yeo' || savedPlayer === 'rye') ? savedPlayer : 'rye';
    state.muted = readStr(KEYS.muted) === '1';
    state.bgmOn = readStr(KEYS.bgm) !== '0';

    Sound.setMuted(state.muted);
    Sound.setBgmOn(state.bgmOn);
    applyMuteUi();
    applyPlayerUi();
    var bgmBtn = $('btn-bgm');
    bgmBtn.classList.toggle('off', !state.bgmOn);
    bgmBtn.setAttribute('aria-pressed', state.bgmOn ? 'true' : 'false');
    refreshTitleBests();
    buildTitleBlocks();
    setupTitleCat();

    /* 타이틀 버튼 */
    $('pick-rye').addEventListener('click', function () { Sound.unlock(); Sound.sfx('select'); setPlayer('rye'); });
    $('pick-yeo').addEventListener('click', function () { Sound.unlock(); Sound.sfx('select'); setPlayer('yeo'); });
    $('btn-play').addEventListener('click', function () { startGame(); });
    $('btn-mute-title').addEventListener('click', function () { Sound.unlock(); setMuted(!state.muted); });
    $('btn-mute').addEventListener('click', function () { Sound.unlock(); setMuted(!state.muted); });
    $('btn-bgm').addEventListener('click', function () { setBgmOn(!state.bgmOn); });
    $('btn-pause').addEventListener('click', function () { Sound.unlock(); pauseGame(); });
    $('btn-back-title').addEventListener('click', function () { Sound.sfx('click'); quitToTitle(); });
    $('btn-resume').addEventListener('click', function () { resumeGame(); });
    $('btn-quit').addEventListener('click', function () { Sound.sfx('click'); quitToTitle(); });
    $('btn-retry').addEventListener('click', function () { startGame(); });
    $('btn-home').addEventListener('click', function () { Sound.sfx('click'); quitToTitle(); });

    bindPad();
    bindBoardTouch();
    bindKeyboard();

    /* 첫 터치/키로 오디오 잠금 해제 (iOS) */
    var unlockOnce = function () { Sound.unlock(); };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce);
    window.addEventListener('touchend', unlockOnce, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (state.phase === 'playing') pauseGame();
      } else {
        Sound.unlock();
        if (state.phase === 'playing') syncBgm();
      }
    });
    window.addEventListener('pageshow', function () { Sound.unlock(); if (state.phase === 'playing') syncBgm(); });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.screen === 'play') {
          var oldCollar = catCollar;
          setupBoardCanvas();
          setupPreviewCanvases();
          catCollar = null; catSet = null;
          setupCatCanvas();
          prevDirty = true;
          renderPreviews();
        } else {
          titleCatSet = null;
          setupTitleCat();
        }
      }, 120);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 200);
    });

    requestAnimationFrame(loop);
  }

  /* 테스트·점검용 손잡이 (화면에는 보이지 않음) */
  window.BTGame = {
    state: state,
    core: function () { return game; },
    start: startGame,
    pause: pauseGame,
    resume: resumeGame,
    quit: quitToTitle,
    setPlayer: setPlayer,
    setMuted: setMuted,
    setBgmOn: setBgmOn,
    redraw: function () { prevDirty = true; updateHud(); },
    sound: Sound,
    keys: KEYS
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
