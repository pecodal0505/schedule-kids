/* ============================================================
   비스킷 스크래치 — 고양이 소파 긁기 리듬게임
   ------------------------------------------------------------
   · Web Audio (currentTime 기준 lookahead 스케줄러) 로 멜로디·반주·효과음 합성
   · 노트·카운트인·박자 클릭·마디 계산은 모두 곡별 박자(chart.beatsPerBar,
     chart.beat, chart.leadIn, chart.countLabels)를 따른다 (4/4 하드코딩 없음)
   · 두 앞발(왼발/오른발) 노트를 박자에 맞춰 누르면 소파 등받이에 흠집(스크래치)이 쌓인다
   · 80점 이상 클리어 → 소파가 명화(모노크롬 스크래치 판화)로 반짝 변신 + 명화 갤러리에 저장
   · 저장 키(bs_*): bs_player, bs_muted, bs_best_<player>_<songId>, bs_art_<songId>
     (앱이 켜질 때 기본값을 localStorage 에 쓰지 않는다 — 사용자가 바꿀 때만 기록)
   ============================================================ */
(function () {
  'use strict';
  var BS = window.BS = window.BS || {};

  /* ============================== 작은 도우미 ============================== */
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function frac(x) { return x - Math.floor(x); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function easeIn(t) { t = clamp(t, 0, 1); return t * t; }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function rrPath(ctx, x, y, w, h, r) {
    var tl, tr, br, bl;
    if (Object.prototype.toString.call(r) === '[object Array]') { tl = r[0]; tr = r[1]; br = r[2]; bl = r[3]; }
    else { tl = tr = br = bl = r; }
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br); ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h); ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }
  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ============================== 저장소 (bs_*) ============================== */
  var KEYS = {
    player: 'bs_player',
    muted: 'bs_muted',
    best: function (player, songId) { return 'bs_best_' + player + '_' + songId; },
    art: function (songId) { return 'bs_art_' + songId; }
  };
  function readStr(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function readNum(k, dflt) { var v = parseInt(readStr(k), 10); return isNaN(v) ? dflt : v; }
  function store(k, v) {
    try {
      window.localStorage.setItem(k, String(v));
      if (window.PWASync && typeof window.PWASync.localWrite === 'function') window.PWASync.localWrite(k);
    } catch (e) {}
  }

  var PLAYERS = { rye: { name: '려은' }, yeo: { name: '여립' } };
  var LEVEL_CLASS = { easy: 'easy', medium: 'medium', hard: 'hard' };
  var LEVEL_ICON = { easy: '🌱', medium: '⭐', hard: '🔥' };

  var state = {
    screen: 'title',
    player: 'rye',
    muted: false,
    level: 'easy'
  };

  /* ============================== 오디오 엔진 ============================== */
  var Audio = (function () {
    var AC = window.AudioContext || window.webkitAudioContext || null;
    var ctx = null, master = null, musicBus = null, sfxBus = null, comp = null;
    var noiseBuf = null, runGain = null, muted = false;
    var hold = false; /* 일시정지 중에는 자동 resume 금지 */
    var lastMissAt = -1;

    /* iOS 16.4+/17+ Safari: audio session 기본값('auto' → 'ambient')은 아이폰의
       무음 스위치(또는 iPhone 15+ 무음 모드)가 켜져 있으면 Web Audio 를 통째로 음소거한다.
       'playback' 으로 선언해야 음악 앱처럼 무음 모드에서도 소리가 난다. */
    function setPlaybackSession() {
      try {
        if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
          navigator.audioSession.type = 'playback';
        }
      } catch (e) {}
    }

    /* iOS 고전 언락: suspended/interrupted 에서 1프레임짜리 무음 버퍼를 한 번 흘려보내
       오디오 하드웨어를 깨운다. (소리는 들리지 않음) */
    function kickSilentBuffer() {
      if (!ctx) return;
      try {
        var b = ctx.createBuffer(1, 1, 22050);
        var s = ctx.createBufferSource();
        if (!b || !s) return;
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) {}
    }

    /* iOS Safari 는 백그라운드·전화 후에 'suspended' 가 아니라 'interrupted' 상태가 된다 */
    function isSuspended() { return !!ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted'); }
    function isRunning() { return !!ctx && ctx.state === 'running'; }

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
          comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
          master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
          master.connect(comp); comp.connect(ctx.destination);
          musicBus = ctx.createGain(); musicBus.gain.value = 1.25; musicBus.connect(master);
          sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
          var len = Math.floor(ctx.sampleRate * 0.6);
          noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          ctx.onstatechange = function () { if (isRunning()) hideAudioTip(); };
        } catch (e) { ctx = null; master = null; }
      }
      if (isSuspended() && !hold) tryResume();
      return ctx;
    }
    function hasCtx() { return !!ctx; }
    function now() {
      if (ctx) return ctx.currentTime;
      return (window.performance && performance.now ? performance.now() : Date.now()) / 1000;
    }
    function setMuted(m) {
      muted = !!m;
      if (master && ctx) {
        try { master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02); } catch (e) { master.gain.value = muted ? 0 : 0.9; }
      }
    }
    function isMuted() { return muted; }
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

    function beginRun() {
      if (!ensure()) return null;
      if (runGain) { try { runGain.disconnect(); } catch (e) {} }
      runGain = ctx.createGain(); runGain.gain.value = 1.0; runGain.connect(musicBus);
      return runGain;
    }
    function endRun() {
      if (runGain && ctx) {
        var node = runGain; runGain = null;
        try { node.gain.setTargetAtTime(0, ctx.currentTime, 0.03); } catch (e) {}
        setTimeout(function () { try { node.disconnect(); } catch (e) {} }, 320);
      }
    }

    function blip(f0, f1, t0, dur, type, vol, bus, delay) {
      if (!ctx) return;
      var t = t0 + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.04);
    }

    /* ---------- 악기 ---------- */
    function playMel(t0, midi, dur) {
      if (!ctx) return;
      var f = 440 * Math.pow(2, (midi - 69) / 12);
      var bus = runGain || musicBus;
      var hold = Math.max(0.14, Math.min(dur * 1.25, 1.5));
      var o1 = ctx.createOscillator(), g1 = ctx.createGain();
      o1.type = 'triangle'; o1.frequency.setValueAtTime(f, t0);
      g1.gain.setValueAtTime(0.0001, t0);
      g1.gain.linearRampToValueAtTime(0.19, t0 + 0.012);
      g1.gain.exponentialRampToValueAtTime(0.10, t0 + Math.min(hold * 0.45, 0.32));
      g1.gain.exponentialRampToValueAtTime(0.0001, t0 + hold);
      o1.connect(g1); g1.connect(bus); o1.start(t0); o1.stop(t0 + hold + 0.05);
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.setValueAtTime(f * 2, t0);
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.linearRampToValueAtTime(0.055, t0 + 0.008);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.min(hold * 0.7, 0.55));
      o2.connect(g2); g2.connect(bus); o2.start(t0); o2.stop(t0 + hold + 0.05);
    }
    function playBass(t0, midi, dur) {
      if (!ctx) return;
      var f = 440 * Math.pow(2, (midi - 69) / 12);
      var bus = runGain || musicBus;
      var d = Math.max(0.16, dur * 1.15);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.17, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + d + 0.04);
      var o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o2.type = 'sine'; o2.frequency.setValueAtTime(f, t0);
      g2.gain.setValueAtTime(0.0001, t0); g2.gain.linearRampToValueAtTime(0.095, t0 + 0.012); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + d * 0.9);
      o2.connect(g2); g2.connect(bus); o2.start(t0); o2.stop(t0 + d + 0.04);
    }
    function playChord(t0, midis, dur) {
      if (!ctx) return;
      var bus = runGain || musicBus;
      var d = Math.max(0.1, dur);
      for (var i = 0; i < midis.length; i++) {
        var f = 440 * Math.pow(2, (midis[i] - 69) / 12);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.04, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d * 1.2);
        o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + d * 1.2 + 0.04);
      }
    }
    function playKick(t0) {
      if (!ctx) return;
      var bus = runGain || musicBus;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(46, t0 + 0.11);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.14, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + 0.18);
    }
    function playTick(t0, accent) {
      if (!ctx || !noiseBuf) return;
      var bus = runGain || musicBus;
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = accent ? 6800 : 8200;
      var g = ctx.createGain();
      var v = accent ? 0.045 : 0.028;
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.035);
      src.connect(hp); hp.connect(g); g.connect(bus);
      src.start(t0, Math.random() * 0.3); src.stop(t0 + 0.06);
    }
    function playCount(t0, last) {
      if (!ctx) return;
      var bus = runGain || musicBus;
      var f = last ? 1560 : 1040;
      blip(f, f, t0, 0.09, 'square', 0.05, bus);
      blip(f * 2, f * 2, t0, 0.05, 'sine', 0.04, bus);
    }
    function playEvent(ev, t0) {
      if (!ctx) return;
      if (ev.k === 'mel') playMel(t0, ev.midi, ev.dur);
      else if (ev.k === 'bass') playBass(t0, ev.midi, ev.dur);
      else if (ev.k === 'chord') playChord(t0, ev.midis, ev.dur);
      else if (ev.k === 'kick') playKick(t0);
      else if (ev.k === 'tick') playTick(t0, ev.accent);
      else if (ev.k === 'count') playCount(t0, ev.last);
    }

    /* ---------- 효과음 ---------- */
    function sfx(name, a, b) {
      if (hold) return;
      if (!ensure() || muted) return;
      var t0 = ctx.currentTime + 0.004;
      var bus = sfxBus;
      if (name === 'scratch') {
        var lane = a | 0, qual = b || 'perfect';
        var base = (lane === 0 ? 2350 : 2950) * (qual === 'great' ? 0.94 : qual === 'good' ? 0.86 : 1);
        if (noiseBuf) {
          var src = ctx.createBufferSource(); src.buffer = noiseBuf;
          var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5;
          bp.frequency.setValueAtTime(base * 0.75, t0);
          bp.frequency.exponentialRampToValueAtTime(base * 1.55, t0 + 0.045);
          bp.frequency.exponentialRampToValueAtTime(base * 0.62, t0 + 0.15);
          var g = ctx.createGain();
          var vol = qual === 'perfect' ? 0.14 : qual === 'great' ? 0.11 : 0.08;
          g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
          src.connect(bp); bp.connect(g); g.connect(bus);
          src.start(t0, Math.random() * 0.25); src.stop(t0 + 0.2);
        }
        var o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(lane === 0 ? 980 : 1180, t0);
        o.frequency.exponentialRampToValueAtTime(240, t0 + 0.07);
        og.gain.setValueAtTime(0.0001, t0); og.gain.linearRampToValueAtTime(0.026, t0 + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
        o.connect(og); og.connect(bus); o.start(t0); o.stop(t0 + 0.1);
      } else if (name === 'miss') {
        var tNow = ctx.currentTime;
        if (lastMissAt >= 0 && tNow - lastMissAt < 0.1) return;
        lastMissAt = tNow;
        var mo = ctx.createOscillator(), mg = ctx.createGain();
        mo.type = 'sine'; mo.frequency.setValueAtTime(210, t0); mo.frequency.exponentialRampToValueAtTime(95, t0 + 0.16);
        mg.gain.setValueAtTime(0.0001, t0); mg.gain.linearRampToValueAtTime(0.06, t0 + 0.01); mg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        mo.connect(mg); mg.connect(bus); mo.start(t0); mo.stop(t0 + 0.2);
      } else if (name === 'click') {
        blip(620, 800, t0, 0.07, 'sine', 0.06, bus);
      } else if (name === 'select') {
        blip(523, 523, t0, 0.1, 'triangle', 0.08, bus);
        blip(784, 784, t0, 0.16, 'triangle', 0.08, bus, 0.08);
      } else if (name === 'goal') {
        var gs = [1047, 1319, 1568, 2093];
        for (var gi = 0; gi < gs.length; gi++) {
          blip(gs[gi], gs[gi], t0, 0.28, 'triangle', 0.1, bus, gi * 0.06);
          blip(gs[gi] * 2, gs[gi] * 2, t0, 0.2, 'sine', 0.04, bus, gi * 0.06);
        }
      } else if (name === 'win') {
        var ws = [523, 659, 784, 1047, 1319, 1568, 2093];
        for (var wi = 0; wi < ws.length; wi++) {
          blip(ws[wi], ws[wi], t0, 0.42, 'triangle', 0.11, bus, wi * 0.085);
          blip(ws[wi] * 2, ws[wi] * 2, t0, 0.3, 'sine', 0.045, bus, wi * 0.085);
        }
      } else if (name === 'fail') {
        var fs = [392, 330, 262];
        for (var fi = 0; fi < fs.length; fi++) blip(fs[fi], fs[fi], t0, 0.3, 'triangle', 0.09, bus, fi * 0.16);
      }
    }

    /* 스크립트가 로드되는 즉시(가능한 환경이면) 재생용 오디오 세션으로 선언 */
    setPlaybackSession();

    return {
      ensure: ensure, hasCtx: hasCtx, now: now, setMuted: setMuted, isMuted: isMuted,
      suspend: suspend, resume: resume, beginRun: beginRun, endRun: endRun,
      isRunning: isRunning, setPlaybackSession: setPlaybackSession,
      playEvent: playEvent, sfx: sfx
    };
  })();

  /* ============================== 캔버스 & 소파 씬 ============================== */
  var view = { W: 0, H: 0, dpr: 1, L: null, cv: null, ctx: null };
  var sofaCv = null, sofaCtx = null, weaveCanvas = null;

  function computeLayout(W, H) {
    var topH = Math.round(H * 0.205);
    var sofa = {
      x: Math.round(W * 0.035), y: topH,
      w: Math.round(W * 0.93), h: H - topH,
      r: Math.round(Math.min(W, H) * 0.06)
    };
    var hitY = Math.round(H * 0.795);
    var laneX = [Math.round(W * 0.27), Math.round(W * 0.73)];
    var tokenR = Math.round(Math.max(15, Math.min(W * 0.056, 26)));
    var catR = Math.round(Math.min(W * 0.108, H * 0.083));
    var cat = { x: W / 2, y: sofa.y - catR * 0.30, r: catR };
    var artS = Math.round(Math.min(sofa.w - 18, sofa.h - 18));
    var art = {
      x: Math.round(sofa.x + (sofa.w - artS) / 2),
      y: Math.round(sofa.y + (sofa.h - artS) / 2),
      s: artS
    };
    return { W: W, H: H, sofa: sofa, hitY: hitY, laneX: laneX, tokenR: tokenR, cat: cat, art: art };
  }

  function makeWeaveTile() {
    var c = document.createElement('canvas'); c.width = 24; c.height = 24;
    var x = c.getContext('2d');
    for (var i = 0; i < 24; i += 4) {
      x.fillStyle = 'rgba(255,240,214,0.11)'; x.fillRect(0, i, 24, 1.6);
      x.fillStyle = 'rgba(90,55,25,0.10)'; x.fillRect(0, i + 2.2, 24, 1.2);
    }
    for (var j = 0; j < 24; j += 6) {
      x.fillStyle = 'rgba(255,240,214,0.07)'; x.fillRect(j, 0, 1.5, 24);
      x.fillStyle = 'rgba(80,48,20,0.075)'; x.fillRect(j + 3, 0, 1.2, 24);
    }
    return c;
  }

  function buildSofaLayer() {
    if (!sofaCtx) return;
    var ctx = sofaCtx, W = view.W, H = view.H, L = view.L, sofa = L.sofa;
    ctx.clearRect(0, 0, W, H);

    /* 벽지 */
    var wg = ctx.createLinearGradient(0, 0, 0, sofa.y + 24);
    wg.addColorStop(0, '#fbf3e3'); wg.addColorStop(1, '#f0dfc5');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, W, sofa.y + 30);
    for (var sx = -18; sx < W + 18; sx += 34) {
      ctx.fillStyle = 'rgba(210,176,128,0.18)';
      ctx.fillRect(sx, 0, 13, sofa.y + 30);
    }
    ctx.fillStyle = 'rgba(190,150,98,0.25)';
    ctx.fillRect(0, sofa.y - 5, W, 5);

    /* 벽 장식: 왼쪽 액자 / 오른쪽 작은 선반 위 화분 */
    var fw = Math.min(56, W * 0.14), fh = fw * 0.74;
    var fx = Math.round(W * 0.07), fy = Math.round(sofa.y * 0.16);
    ctx.save();
    ctx.fillStyle = '#b8864f';
    rrPath(ctx, fx, fy, fw, fh, 6); ctx.fill();
    ctx.fillStyle = '#fbf2de';
    rrPath(ctx, fx + 4, fy + 4, fw - 8, fh - 8, 4); ctx.fill();
    drawPaw(ctx, fx + fw / 2, fy + fh / 2 + 1, fw * 0.30, '#d9775a', 1);
    ctx.restore();
    /* 오른쪽: 작은 창가 화분 그림자 */
    ctx.save();
    var lx = W * 0.86, ly = sofa.y * 0.24;
    var lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, fw * 0.9);
    lg.addColorStop(0, 'rgba(255,214,120,0.55)'); lg.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, fw * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e6b04a'; ctx.beginPath(); ctx.arc(lx, ly, fw * 0.20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a86f22'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    /* 소파 등받이 */
    ctx.save();
    rrPath(ctx, sofa.x, sofa.y, sofa.w, sofa.h + sofa.r, [sofa.r, sofa.r, 0, 0]);
    ctx.clip();
    var sg = ctx.createLinearGradient(0, sofa.y, 0, H);
    sg.addColorStop(0, '#d8ad7a'); sg.addColorStop(0.35, '#c7955f'); sg.addColorStop(1, '#a97845');
    ctx.fillStyle = sg; ctx.fillRect(sofa.x, sofa.y, sofa.w, sofa.h + sofa.r);
    if (!weaveCanvas) weaveCanvas = makeWeaveTile();
    var pat = ctx.createPattern(weaveCanvas, 'repeat');
    if (pat) { ctx.fillStyle = pat; ctx.fillRect(sofa.x, sofa.y, sofa.w, sofa.h + sofa.r); }
    /* 좌우 어두운 결 */
    var vg = ctx.createLinearGradient(sofa.x, 0, sofa.x + sofa.w, 0);
    vg.addColorStop(0, 'rgba(72,42,16,0.30)'); vg.addColorStop(0.10, 'rgba(72,42,16,0)');
    vg.addColorStop(0.90, 'rgba(72,42,16,0)'); vg.addColorStop(1, 'rgba(72,42,16,0.30)');
    ctx.fillStyle = vg; ctx.fillRect(sofa.x, sofa.y, sofa.w, sofa.h + sofa.r);
    /* 아래쪽 그늘 */
    var bg = ctx.createLinearGradient(0, H * 0.70, 0, H);
    bg.addColorStop(0, 'rgba(58,32,10,0)'); bg.addColorStop(1, 'rgba(58,32,10,0.34)');
    ctx.fillStyle = bg; ctx.fillRect(sofa.x, sofa.y, sofa.w, sofa.h + sofa.r);
    ctx.restore();

    /* 소파 윗단 파이핑 */
    ctx.save();
    rrPath(ctx, sofa.x, sofa.y, sofa.w, 13, [sofa.r, sofa.r, 0, 0]);
    ctx.fillStyle = '#e8c69a'; ctx.fill();
    ctx.strokeStyle = 'rgba(110,72,36,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(118,78,42,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sofa.x + sofa.r * 0.8, sofa.y + 7); ctx.lineTo(sofa.x + sofa.w - sofa.r * 0.8, sofa.y + 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function layout() {
    var wrap = $('stage-wrap');
    if (!wrap) return;
    var rect = wrap.getBoundingClientRect();
    var W = Math.max(240, Math.round(rect.width));
    var H = Math.max(260, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var cv = $('stage');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sofaCv = document.createElement('canvas');
    sofaCv.width = cv.width; sofaCv.height = cv.height;
    sofaCtx = sofaCv.getContext('2d');
    sofaCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view = { W: W, H: H, dpr: dpr, L: computeLayout(W, H), cv: cv, ctx: ctx };
    buildSofaLayer();
    if (g) draw(currentCt());
  }

  /* ---------- 발바닥 아이콘 ---------- */
  function drawPaw(ctx, cx, cy, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(cx, cy + size * 0.16, size * 0.44, size * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    var toes = [[-0.46, -0.20, 0.20], [0, -0.42, 0.21], [0.46, -0.20, 0.20]];
    for (var i = 0; i < toes.length; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + toes[i][0] * size, cy + toes[i][1] * size, size * toes[i][2], size * (toes[i][2] + 0.03), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- 흠집(스크래치) ---------- */
  function strokeCurve(ctx, x, y, angle, len, bow) {
    var dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
    var nx = -Math.sin(angle), ny = Math.cos(angle);
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.quadraticCurveTo(x + nx * bow, y + ny * bow, x + dx, y + dy);
    ctx.stroke();
  }

  function drawScratchCluster(ctx, x, y, angle, quality, rng, L) {
    var cfg;
    if (quality === 'perfect') cfg = { n: 4, len: L.sofa.w * 0.115, gap: 9, w: 3.0, col: 'rgba(255,246,221,0.96)', sh: 'rgba(58,32,10,0.55)', bow: 7 };
    else if (quality === 'great') cfg = { n: 3, len: L.sofa.w * 0.085, gap: 8, w: 2.5, col: 'rgba(255,242,208,0.88)', sh: 'rgba(58,32,10,0.50)', bow: 5 };
    else if (quality === 'good') cfg = { n: 2, len: L.sofa.w * 0.055, gap: 7, w: 2.0, col: 'rgba(247,231,196,0.72)', sh: 'rgba(58,32,10,0.40)', bow: 4 };
    else {
      /* MISS: 어질러진 낙서 */
      var m = 5;
      for (var q = 0; q < m; q++) {
        var a = rng() * Math.PI * 2;
        var l = L.sofa.w * (0.03 + rng() * 0.045);
        var ox = (rng() - 0.5) * L.sofa.w * 0.05, oy = (rng() - 0.5) * L.sofa.w * 0.05;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(58,32,10,0.45)'; ctx.lineWidth = 2.4;
        strokeCurve(ctx, x + ox + 1.4, y + oy + 1.4, a, l, (rng() - 0.5) * 18);
        ctx.strokeStyle = q % 2 === 0 ? 'rgba(72,44,22,0.78)' : 'rgba(255,240,214,0.52)';
        ctx.lineWidth = q % 2 === 0 ? 2.1 : 1.7;
        strokeCurve(ctx, x + ox, y + oy, a, l, (rng() - 0.5) * 16);
        ctx.restore();
      }
      return;
    }
    var half = (cfg.n - 1) / 2;
    ctx.save();
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var k = 0; k < cfg.n; k++) {
        var off = (k - half) * cfg.gap + (rng() - 0.5) * 2.2;
        var nx = -Math.sin(angle), ny = Math.cos(angle);
        var sx = x + nx * off + Math.cos(angle) * (rng() - 0.5) * cfg.len * 0.16;
        var sy = y + ny * off + Math.sin(angle) * (rng() - 0.5) * cfg.len * 0.16;
        var len = cfg.len * (0.82 + rng() * 0.3);
        var a2 = angle + (rng() - 0.5) * 0.10;
        if (pass === 0) {
          ctx.strokeStyle = cfg.sh; ctx.lineWidth = cfg.w + 1.6;
          ctx.save(); ctx.translate(1.5, 1.7);
          strokeCurve(ctx, sx, sy, a2, len, cfg.bow * (0.7 + rng() * 0.6));
          ctx.restore();
        } else {
          ctx.strokeStyle = cfg.col; ctx.lineWidth = cfg.w * (0.8 + rng() * 0.35);
          strokeCurve(ctx, sx, sy, a2, len, cfg.bow * (0.7 + rng() * 0.6));
        }
      }
    }
    ctx.restore();
  }

  /* 노트 i 에 대한 소파 위 흠집 위치 — 황금비 저불일치 산포 */
  function anchorFor(songId, idx, L) {
    var rng = mulberry32((hashStr(songId) ^ Math.imul(idx + 1, 2654435761)) >>> 0);
    var ax = L.sofa.x + L.sofa.w * (0.07 + 0.86 * frac(idx * 0.6180339 + 0.17));
    var ay = L.sofa.y + 20 + (L.sofa.h - 40) * (0.04 + 0.92 * frac(idx * 0.3819660 + 0.41));
    var ang = -0.62 + (rng() - 0.5) * 0.5;
    if (idx % 2 === 1) ang = -0.86 + (rng() - 0.5) * 0.4;
    return { x: ax, y: ay, angle: ang };
  }

  function addScratch(note, quality) {
    if (!g || !sofaCtx) return { x: view.W / 2, y: view.H / 2 };
    var L = view.L;
    var a = anchorFor(g.song.id, note.i, L);
    var rng = mulberry32((hashStr(g.song.id) ^ Math.imul(note.i + 7, 40503)) >>> 0);
    drawScratchCluster(sofaCtx, a.x, a.y, a.angle, quality, rng, L);
    return a;
  }

  /* ---------- 고양이 비스킷 ---------- */
  function drawEar(ctx, ex, ey, R, dir) {
    ctx.beginPath();
    ctx.moveTo(ex - R * 0.34, ey + R * 0.32);
    ctx.quadraticCurveTo(ex - dir * R * 0.08, ey - R * 0.48, ex + dir * R * 0.14, ey - R * 0.62);
    ctx.quadraticCurveTo(ex + dir * R * 0.50, ey - R * 0.22, ex + R * 0.34, ey + R * 0.32);
    ctx.closePath();
    ctx.fillStyle = '#9b6c3f'; ctx.fill();
    ctx.lineWidth = Math.max(2, R * 0.045); ctx.strokeStyle = '#5d3b20'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex - R * 0.19, ey + R * 0.22);
    ctx.quadraticCurveTo(ex - dir * R * 0.02, ey - R * 0.26, ex + dir * R * 0.08, ey - R * 0.34);
    ctx.quadraticCurveTo(ex + dir * R * 0.28, ey - R * 0.08, ex + R * 0.19, ey + R * 0.22);
    ctx.closePath();
    ctx.fillStyle = '#e9a48c'; ctx.fill();
  }

  function drawCat(ctx, ct) {
    var L = view.L, R = L.cat.r, cx = L.cat.x;
    var beat = g && g.chart ? g.chart.beat : 0.6;
    var phase = (g && g.chart ? (ct - g.chart.leadIn) / beat : ct / beat);
    var bob = Math.sin(phase * Math.PI * 2) * 1.7;
    var cy = L.cat.y + bob;

    /* 어깨·가슴 (소파 위로 살짝) */
    ctx.fillStyle = '#8d5e36';
    ctx.beginPath(); ctx.ellipse(cx, L.sofa.y + R * 0.22, R * 1.16, R * 0.62, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = Math.max(2, R * 0.045); ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.ellipse(cx, L.sofa.y + R * 0.04, R * 0.48, R * 0.30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = Math.max(1.8, R * 0.04); ctx.stroke();

    /* 귀 */
    drawEar(ctx, cx - R * 0.66, cy - R * 0.52, R, -1);
    drawEar(ctx, cx + R * 0.66, cy - R * 0.52, R, 1);

    /* 머리 */
    ctx.fillStyle = '#9b6c3f';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx.clip();
    /* 주황 패치 */
    ctx.fillStyle = '#d97b2f';
    ctx.beginPath(); ctx.ellipse(cx - R * 0.66, cy - R * 0.50, R * 0.56, R * 0.40, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + R * 0.74, cy - R * 0.06, R * 0.30, R * 0.46, 0.3, 0, Math.PI * 2); ctx.fill();
    /* 흰 뾰족 얼굴 (입 주변) */
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.44, R * 0.60, R * 0.44, 0, 0, Math.PI * 2); ctx.fill();
    /* 이마 M 무늬 + 줄무늬 */
    ctx.strokeStyle = '#3a251c'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, R * 0.068);
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.26, cy - R * 0.40);
    ctx.lineTo(cx - R * 0.17, cy - R * 0.64);
    ctx.lineTo(cx - R * 0.05, cy - R * 0.44);
    ctx.lineTo(cx + R * 0.07, cy - R * 0.64);
    ctx.lineTo(cx + R * 0.18, cy - R * 0.44);
    ctx.lineTo(cx + R * 0.27, cy - R * 0.40);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.8, R * 0.05);
    ctx.beginPath(); ctx.moveTo(cx - R * 0.54, cy - R * 0.56); ctx.lineTo(cx - R * 0.44, cy - R * 0.26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + R * 0.54, cy - R * 0.56); ctx.lineTo(cx + R * 0.44, cy - R * 0.26); ctx.stroke();
    ctx.restore();

    /* 머리 테두리 */
    ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = Math.max(2, R * 0.045);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    /* 눈 (라임옐로우) */
    var blink = (ct % 3.3) < 0.12 ? 0.12 : 1;
    for (var e = -1; e <= 1; e += 2) {
      var ex = cx + e * R * 0.40, ey = cy - R * 0.02;
      ctx.fillStyle = '#d3dd5e';
      ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.225, R * 0.215 * blink, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = Math.max(1.6, R * 0.05); ctx.strokeStyle = '#3a251c'; ctx.stroke();
      if (blink > 0.5) {
        ctx.fillStyle = '#281814';
        ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.065, R * 0.16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.beginPath(); ctx.arc(ex - R * 0.07, ey - R * 0.075, R * 0.048, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* 코 */
    ctx.fillStyle = '#e9a48c';
    ctx.beginPath();
    ctx.moveTo(cx, cy + R * 0.40);
    ctx.lineTo(cx - R * 0.11, cy + R * 0.275);
    ctx.quadraticCurveTo(cx, cy + R * 0.235, cx + R * 0.11, cy + R * 0.275);
    ctx.closePath(); ctx.fill();
    /* 입 */
    ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = Math.max(1.5, R * 0.045); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy + R * 0.40); ctx.lineTo(cx, cy + R * 0.49);
    ctx.quadraticCurveTo(cx - R * 0.12, cy + R * 0.60, cx - R * 0.22, cy + R * 0.48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + R * 0.49);
    ctx.quadraticCurveTo(cx + R * 0.12, cy + R * 0.60, cx + R * 0.22, cy + R * 0.48); ctx.stroke();

    /* 수염 */
    ctx.strokeStyle = 'rgba(255,250,240,0.88)'; ctx.lineWidth = Math.max(1.2, R * 0.028);
    for (var s = -1; s <= 1; s += 2) {
      for (var wi = 0; wi < 3; wi++) {
        var ky = 0.34 + wi * 0.11;
        ctx.beginPath();
        ctx.moveTo(cx + s * R * 0.34, cy + R * ky);
        ctx.lineTo(cx + s * R * (1.04 + wi * 0.04), cy + R * (ky - 0.10 + wi * 0.11));
        ctx.stroke();
      }
    }
  }

  /* 두 앞발(팔) — 소파 위를 짚고 있다가, 노트를 치면 아래로 길게 뻗어 긁는다 */
  function drawPawLane(ctx, lane, ct) {
    var L = view.L, R = L.cat.r;
    var now = Audio.now();
    var sw = g ? g.swipes[lane] : { t0: -9 };
    var restX = L.cat.x + (lane === 0 ? -1 : 1) * view.W * 0.155;
    var restY = L.sofa.y + R * 0.30;
    var tx = L.laneX[lane], ty = L.hitY - L.tokenR * 0.15;
    var p = sw.t0 > 0 ? (now - sw.t0) / 0.27 : 9;
    var k = 0;
    if (p < 0.34) k = easeOut(clamp(p / 0.34, 0, 1));
    else if (p < 1) k = 1 - easeIn(clamp((p - 0.34) / 0.66, 0, 1));
    var px = lerp(restX, tx, k), py = lerp(restY, ty, k);
    var shX = L.cat.x + (lane === 0 ? -1 : 1) * R * 0.84, shY = L.sofa.y + R * 0.14;
    var midX = (shX + px) / 2 + (lane === 0 ? -1 : 1) * R * 0.30 * (1 - k * 0.6);
    var midY = (shY + py) / 2 + R * 0.16;

    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = R * 0.50 + 3.5;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(midX, midY, px, py); ctx.stroke();
    ctx.strokeStyle = '#9b6c3f'; ctx.lineWidth = R * 0.50;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(midX, midY, px, py); ctx.stroke();
    /* 팔의 주황 줄무늬 */
    ctx.strokeStyle = '#d97b2f'; ctx.lineWidth = R * 0.12;
    for (var t = 0.32; t <= 0.72; t += 0.2) {
      var qx = (1 - t) * (1 - t) * shX + 2 * (1 - t) * t * midX + t * t * px;
      var qy = (1 - t) * (1 - t) * shY + 2 * (1 - t) * t * midY + t * t * py;
      ctx.beginPath(); ctx.moveTo(qx - R * 0.14, qy + 2); ctx.lineTo(qx + R * 0.14, qy - 2); ctx.stroke();
    }

    /* 앞발 (흰 발) */
    var pr = R * 0.46;
    ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#5d3b20'; ctx.lineWidth = Math.max(2, R * 0.05);
    ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f0ae9c';
    ctx.beginPath(); ctx.ellipse(px, py + pr * 0.18, pr * 0.42, pr * 0.33, 0, 0, Math.PI * 2); ctx.fill();
    var beans = [[-0.44, -0.28], [0, -0.46], [0.44, -0.28]];
    for (var b = 0; b < beans.length; b++) {
      ctx.beginPath(); ctx.arc(px + beans[b][0] * pr, py + beans[b][1] * pr, pr * 0.20, 0, Math.PI * 2); ctx.fill();
    }

    /* 긁기 발톱 번쩍임 */
    if (p < 0.6) {
      var a = 1 - p / 0.6;
      ctx.globalAlpha = a;
      /* 발톱 */
      ctx.fillStyle = '#fff8e4';
      for (var c = -1; c <= 1; c++) {
        var cxx = px + c * pr * 0.34, cyy = py + pr * 0.72;
        ctx.beginPath(); ctx.moveTo(cxx - pr * 0.08, cyy); ctx.lineTo(cxx, cyy + pr * 0.42); ctx.lineTo(cxx + pr * 0.08, cyy); ctx.closePath(); ctx.fill();
      }
      /* 발톱 자국 섬광 (3줄 대각선) */
      ctx.lineCap = 'round';
      var col = lane === 0 ? '#ffd9c9' : '#c8f4ef';
      for (var f = -1; f <= 1; f++) {
        var ox = f * L.tokenR * 0.55;
        ctx.strokeStyle = 'rgba(50,26,8,0.55)'; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(px + ox - L.tokenR * 1.15 + 2, py + L.tokenR * 0.5 + 3);
        ctx.lineTo(px + ox + L.tokenR * 0.9 + 2, py - L.tokenR * 0.95 + 3);
        ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px + ox - L.tokenR * 1.15, py + L.tokenR * 0.5);
        ctx.lineTo(px + ox + L.tokenR * 0.9, py - L.tokenR * 0.95);
        ctx.stroke();
      }
      /* 타격 지점 링 */
      ctx.strokeStyle = lane === 0 ? 'rgba(255,140,110,' + a + ')' : 'rgba(80,200,192,' + a + ')';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(tx, ty, L.tokenR * (1.1 + p * 1.3), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 레인 · 노트 ---------- */
  function drawLanes(ctx, ct) {
    var L = view.L, R = L.tokenR, chart = g.chart;
    var bp = ((ct - chart.leadIn) / chart.beat) % 1; if (bp < 0) bp += 1;
    var pulse = 1 + 0.07 * Math.sin(bp * Math.PI * 2);
    for (var lane = 0; lane < 2; lane++) {
      var x = L.laneX[lane];
      var col = lane === 0 ? '#e0654f' : '#2c8a84';
      /* 레인 길 안내 */
      var gg = ctx.createLinearGradient(0, L.sofa.y + 12, 0, L.hitY);
      gg.addColorStop(0, 'rgba(255,248,230,0)');
      gg.addColorStop(0.75, 'rgba(255,248,230,0.10)');
      gg.addColorStop(1, 'rgba(255,248,230,0.22)');
      ctx.fillStyle = gg;
      var bw = R * 2.5;
      rrPath(ctx, x - bw / 2, L.sofa.y + 10, bw, L.hitY - L.sofa.y - 10 + R, [bw / 2, bw / 2, R * 0.8, R * 0.8]);
      ctx.fill();
      /* 타격 지점 */
      ctx.save();
      ctx.fillStyle = 'rgba(255,248,230,0.16)';
      ctx.beginPath(); ctx.arc(x, L.hitY, R * 1.2 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(x, L.hitY, R * 1.2 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.85;
      drawPaw(ctx, x, L.hitY + R * 0.04, R * 0.86, col, 0.85);
      ctx.restore();
    }
  }

  function drawToken(ctx, x, y, r, lane, alpha, dt) {
    var col = lane === 0 ? '#e0654f' : '#2c8a84';
    var colDeep = lane === 0 ? '#a83c26' : '#165450';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(48,26,8,0.35)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + r * 0.82, r * 0.9, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6e2';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(3, r * 0.24); ctx.strokeStyle = col; ctx.stroke();
    drawPaw(ctx, x, y + r * 0.05, r * 0.66, colDeep, 1);
    if (Math.abs(dt) < 0.13) {
      ctx.globalAlpha = alpha * (1 - Math.abs(dt) / 0.13) * 0.65;
      ctx.fillStyle = '#fffdf2';
      ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawNotes(ctx, ct) {
    var L = view.L, R = L.tokenR, chart = g.chart;
    var approach = 1.45;
    var y0 = L.sofa.y + 10;
    for (var lane = 0; lane < 2; lane++) {
      var arr = chart.lanes[lane], ptr = g.ptr[lane];
      for (var p = ptr; p < arr.length; p++) {
        var n = arr[p];
        if (n.judged) continue;
        var dt = n.t - ct;
        if (dt > approach) break;
        var prog = 1 - dt / approach;
        var y = y0 + (L.hitY - y0) * prog;
        var a = clamp(prog * 7, 0, 1);
        drawToken(ctx, L.laneX[lane], y, R, lane, a, dt);
      }
    }
  }

  /* ---------- 반짝임(명화) 변신 ---------- */
  function drawReveal(ctx, now) {
    var L = view.L, art = L.art, rv = g.reveal;
    if (!rv) return;
    var p = rv.progress;
    if (p <= 0) return;
    ctx.save();
    rrPath(ctx, art.x, art.y, art.s, art.s, 16); ctx.clip();
    ctx.fillStyle = 'rgba(28,16,6,' + (0.5 * p) + ')';
    ctx.fillRect(art.x, art.y, art.s, art.s);
    if (rv.img && rv.img.complete && rv.img.naturalWidth) {
      ctx.globalAlpha = clamp(p * 1.3, 0, 1);
      ctx.drawImage(rv.img, art.x, art.y, art.s, art.s);
      ctx.globalAlpha = 1;
    }
    /* 대각선 섬광 훑기 */
    var sw = (now * 0.55) % 1.6;
    var bandX = art.x - art.s * 0.5 + (art.s * 2.0) * (p < 1 ? p : clamp(sw, 0, 1));
    var sh = ctx.createLinearGradient(bandX - art.s * 0.28, art.y, bandX + art.s * 0.28, art.y + art.s);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.5, 'rgba(255,250,214,' + (0.5 * (1 - Math.abs(p - 0.55) * 1.4)) + ')');
    sh.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh; ctx.fillRect(art.x, art.y, art.s, art.s);
    ctx.restore();

    /* 금빛 테두리 + 반짝 별 */
    ctx.save();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,224,150,' + (0.95 * p) + ')';
    ctx.shadowColor = 'rgba(255,206,100,' + (0.95 * p) + ')'; ctx.shadowBlur = 22 * p;
    rrPath(ctx, art.x, art.y, art.s, art.s, 16); ctx.stroke();
    ctx.shadowBlur = 0;
    for (var i = 0; i < 12; i++) {
      var ang = i * 1.9 + now * 0.8;
      var rr = art.s * 0.56 + Math.sin(now * 3 + i) * art.s * 0.05;
      var sx = art.x + art.s / 2 + Math.cos(ang) * rr;
      var sy = art.y + art.s / 2 + Math.sin(ang) * rr;
      var tw = 0.4 + 0.6 * Math.abs(Math.sin(now * 4 + i * 1.7));
      var sz = 3 + tw * 4;
      ctx.globalAlpha = p * tw;
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sz); ctx.lineTo(sx + sz * 0.28, sy - sz * 0.28); ctx.lineTo(sx + sz, sy); ctx.lineTo(sx + sz * 0.28, sy + sz * 0.28);
      ctx.lineTo(sx, sy + sz); ctx.lineTo(sx - sz * 0.28, sy + sz * 0.28); ctx.lineTo(sx - sz, sy); ctx.lineTo(sx - sz * 0.28, sy - sz * 0.28);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function addChaosScribble() {
    if (!sofaCtx) return;
    var L = view.L;
    var x = L.sofa.x + L.sofa.w * (0.08 + Math.random() * 0.84);
    var y = L.sofa.y + 20 + (L.sofa.h - 40) * Math.random();
    var a = Math.random() * Math.PI;
    var rng = mulberry32((Math.random() * 1e9) | 0);
    drawScratchCluster(sofaCtx, x, y, a, 'miss', rng, L);
  }

  /* ============================== 게임 상태 ============================== */
  var g = null;
  var judgmentPopTimer = null;
  var goalBannerTimer = null;

  function makeRun(chart, song) {
    return {
      chart: chart, song: song, level: chart.level,
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      score: 0, combo: 0, maxCombo: 0, judgedCount: 0,
      ptr: [0, 0],
      goalHit: false,
      startAt: 0, evIdx: 0, schedTimer: 0, rafId: 0,
      lastCt: 0, lastTs: 0,
      swipes: [{ t0: -9 }, { t0: -9 }],
      particles: [],
      artImg: null, artReady: false,
      reveal: null, result: null, resultTimer: 0,
      finishing: false, finished: false, resultShown: false,
      paused: false, pausedAt: 0,
      cdShown: null
    };
  }

  function currentCt() {
    if (!g) return 0;
    return Audio.now() - g.startAt;
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    if (!g) return;
    var s = g.score;
    $('live-score').textContent = String(s);
    $('meter-fill').style.width = clamp(s, 0, 100) + '%';
    $('score-wrap').classList.toggle('over', s >= BS.PASS_SCORE);
    var cb = $('combo-badge');
    if (g.combo >= 3) {
      cb.textContent = '🔥 ' + g.combo + ' 콤보';
      cb.classList.remove('hidden');
      cb.classList.toggle('hot', g.combo >= 10);
    } else {
      cb.classList.add('hidden');
    }
  }

  function showJudge(kind) {
    var el = $('judge-pop');
    if (!el) return;
    el.textContent = kind === 'perfect' ? 'PERFECT!' : kind === 'great' ? 'GREAT!' : kind === 'good' ? 'GOOD' : 'MISS';
    el.className = 'judge-pop ' + kind;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(judgmentPopTimer);
    judgmentPopTimer = setTimeout(function () { el.classList.remove('show'); }, 460);
  }

  function showGoalBanner() {
    var el = $('goal-banner');
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
    clearTimeout(goalBannerTimer);
    goalBannerTimer = setTimeout(function () { el.classList.add('hidden'); }, 1900);
  }

  function updateCountdown(ct) {
    var el = $('countdown');
    if (!el || !g) return;
    var chart = g.chart;
    var txt = '';
    if (!g.finishing && ct < chart.leadIn + 0.001) {
      /* 박자표에 맞춘 카운트인: 4/4 [3,2,1,고!], 3/4 [3,2,고!], 2/4 [3,고!] */
      var idx = Math.floor(Math.max(0, ct) / chart.beat);
      var labels = chart.countLabels || ['3', '2', '1', '고!'];
      txt = labels[clamp(idx, 0, labels.length - 1)] || labels[0] || '3';
    }
    if (txt !== g.cdShown) {
      g.cdShown = txt;
      if (txt) { el.textContent = txt; el.classList.remove('hidden'); el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
      else el.classList.add('hidden');
    }
  }

  /* ---------- 파티클 ---------- */
  function spawnFluff(x, y, n, dark) {
    if (!g) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 24 + Math.random() * 80;
      g.particles.push({
        x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(a) * sp * 0.7, vy: -18 - Math.random() * 70,
        life: 0, max: 0.45 + Math.random() * 0.5,
        len: 3 + Math.random() * 5, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
        col: dark ? (Math.random() < 0.5 ? '#6b452a' : '#d9c19a') : (Math.random() < 0.5 ? '#fff6dd' : '#f3dfb6')
      });
    }
    if (g.particles.length > 220) g.particles.splice(0, g.particles.length - 220);
  }

  function updateParticles(dt) {
    if (!g) return;
    var arr = g.particles;
    for (var i = arr.length - 1; i >= 0; i--) {
      var p = arr[i];
      p.life += dt;
      if (p.life >= p.max) { arr.splice(i, 1); continue; }
      p.x += p.vx * dt; p.vy += 150 * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.vx *= 0.985;
    }
  }

  function drawParticles(ctx) {
    if (!g || !g.particles.length) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 2;
    for (var i = 0; i < g.particles.length; i++) {
      var p = g.particles[i];
      var k = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, k) * 0.92;
      ctx.strokeStyle = p.col;
      var c = Math.cos(p.rot) * p.len, s = Math.sin(p.rot) * p.len;
      ctx.beginPath(); ctx.moveTo(p.x - c, p.y - s); ctx.lineTo(p.x + c, p.y + s); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 판정 ---------- */
  function flushMisses(ct) {
    if (!g || g.finishing) return;
    var w = g.level.windows;
    for (var lane = 0; lane < 2; lane++) {
      var arr = g.chart.lanes[lane];
      while (g.ptr[lane] < arr.length && ct - arr[g.ptr[lane]].t > w.good) {
        var n = arr[g.ptr[lane]++];
        if (!n.judged) { n.judged = true; registerJudgement(n, 'miss', ct); }
      }
    }
  }

  function registerJudgement(n, kind, ct) {
    g.counts[kind]++;
    if (kind === 'miss') g.combo = 0;
    else { g.combo++; if (g.combo > g.maxCombo) g.maxCombo = g.combo; }
    g.judgedCount++;
    g.score = BS.scoreOf(g.chart.totalNotes, g.counts);

    var anchor = addScratch(n, kind);
    var L = view.L;

    if (kind === 'miss') {
      showJudge('miss');
      Audio.sfx('miss');
      spawnFluff(anchor.x, anchor.y, 3, true);
    } else {
      g.swipes[n.lane].t0 = Audio.now();
      Audio.sfx('scratch', n.lane, kind);
      showJudge(kind);
      spawnFluff(anchor.x, anchor.y, kind === 'perfect' ? 7 : kind === 'great' ? 5 : 3, false);
      spawnFluff(L.laneX[n.lane], L.hitY - L.tokenR, kind === 'perfect' ? 6 : 4, false);
    }
    updateHud();

    if (!g.goalHit && g.score >= BS.PASS_SCORE) {
      g.goalHit = true;
      Audio.sfx('goal');
      showGoalBanner();
      spawnFluff(L.art.x + L.art.s / 2, L.art.y + L.art.s / 2, 16, false);
    }
  }

  function pressLane(lane) {
    if (!g || state.screen !== 'play' || g.paused || g.finishing || g.resultShown) return;
    var ct = currentCt();
    g.swipes[lane].t0 = Audio.now();
    if (ct < 0) return;
    flushMisses(ct);
    if (!g || g.finishing) return;
    var arr = g.chart.lanes[lane];
    var idx = g.ptr[lane];
    if (idx >= arr.length) return;
    var n = arr[idx];
    if (n.judged) { g.ptr[lane]++; return; }
    var dt = ct - n.t;
    var adt = Math.abs(dt);
    var kind = BS.judgeFor(g.level, adt);
    if (!kind) return; /* 아직 너무 이름 — 발만 살짝 긁고 지나감 */
    n.judged = true;
    g.ptr[lane]++;
    registerJudgement(n, kind, ct);
  }

  /* ---------- 오디오 도움말 (iPhone 이 아직 오디오를 안 깨웠을 때) ---------- */
  var audioTipTimer = null;
  function hideAudioTip() {
    if (audioTipTimer) { try { clearTimeout(audioTipTimer); } catch (e) {} audioTipTimer = null; }
    var el = $('audio-tip');
    if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
  }
  function resetAudioTip() {
    if (audioTipTimer) { try { clearTimeout(audioTipTimer); } catch (e) {} audioTipTimer = null; }
    var el = $('audio-tip');
    if (el) el.classList.add('hidden');
  }
  /* startRun 뒤 ~600ms 동안 AudioContext 가 running 이 아니면 살짝 도움말을 띄운다.
     상태가 running 이 되는 순간(다음 프레임/statechange) 스스로 숨긴다. */
  function updateAudioTip() {
    if (!g || g.paused || g.finishing) { hideAudioTip(); return; }
    if (Audio.isRunning()) { hideAudioTip(); return; }
    var el = $('audio-tip');
    if (!el) return;
    if (!audioTipTimer && el.classList.contains('hidden')) {
      audioTipTimer = setTimeout(function () {
        audioTipTimer = null;
        var e2 = $('audio-tip');
        if (!e2) return;
        if (g && !g.paused && !g.finishing && !Audio.isRunning()) e2.classList.remove('hidden');
      }, 600);
    }
  }

  /* ---------- 스케줄러 & 프레임 ---------- */
  function scheduleTick() {
    if (!g || g.paused || g.finishing || g.finished) return;
    var evs = g.chart.events;
    var now = Audio.now();
    var horizon = now + 0.16;
    while (g.evIdx < evs.length && g.startAt + evs[g.evIdx].t < horizon) {
      var ev = evs[g.evIdx++];
      var t0 = g.startAt + ev.t;
      if (t0 >= now - 0.04) Audio.playEvent(ev, t0);
    }
  }

  function frame() {
    if (!g) return;
    var ct = currentCt();
    var now = Audio.now();
    if (!g.paused) {
      updateAudioTip();
      if (!g.finishing) {
        flushMisses(ct);
        if (ct >= g.chart.endTime) finishRun();
      } else if (g.reveal) {
        updateReveal(now, ct);
      }
      var dtF = clamp(ct - g.lastCt, 0, 0.05);
      updateParticles(dtF);
      g.lastCt = ct;
      updateCountdown(ct);
    }
    draw(ct);
    g.rafId = requestAnimationFrame(frame);
  }

  function draw(ct) {
    if (!view.ctx) return;
    var ctx = view.ctx, W = view.W, H = view.H, L = view.L;
    ctx.clearRect(0, 0, W, H);
    if (sofaCv) ctx.drawImage(sofaCv, 0, 0, W, H);
    if (!g) return;
    if (!g.finishing) drawLanes(ctx, ct);
    drawNotes(ctx, ct);
    drawCat(ctx, ct);
    drawPawLane(ctx, 0, ct);
    drawPawLane(ctx, 1, ct);
    drawParticles(ctx);
    if (g.reveal && g.reveal.progress > 0 && g.reveal.img) drawReveal(ctx, Audio.now());
  }

  /* ---------- 명화 변신 / 낙서 업데이트 ---------- */
  function updateReveal(now, ct) {
    var rv = g.reveal;
    if (!rv) return;
    var dur = rv.img ? 1.35 : 0.9;
    rv.progress = clamp((now - rv.t0) / dur, 0, 1);
    if (!rv.img) {
      var target = Math.floor(rv.progress * 26);
      while ((rv.scribbles || 0) < target) {
        rv.scribbles = (rv.scribbles || 0) + 1;
        addChaosScribble();
      }
    }
  }

  /* ---------- 시작 / 종료 / 일시정지 ---------- */
  function stopRun() {
    if (!g) return;
    try { clearInterval(g.schedTimer); } catch (e) {}
    try { cancelAnimationFrame(g.rafId); } catch (e) {}
    try { clearTimeout(g.resultTimer); } catch (e) {}
    Audio.endRun();
    Audio.resume();
    resetAudioTip();
    $('pause-overlay').classList.add('hidden');
    $('result-overlay').classList.add('hidden');
    $('countdown').classList.add('hidden');
    $('judge-pop').classList.remove('show');
    $('goal-banner').classList.add('hidden');
    g = null;
  }

  function startRun(song) {
    stopRun();
    showScreen('play');
    state.songId = song.id;
    $('hud-art-name').textContent = song.art;
    $('hud-song-name').textContent = song.title;
    $('score-wrap').classList.remove('over');
    $('meter-fill').style.width = '0%';
    $('live-score').textContent = '0';
    $('combo-badge').classList.add('hidden');

    var chart = BS.buildChart(song);
    g = makeRun(chart, song);
    $('judge-pop').textContent = '';
    $('judge-pop').className = 'judge-pop';
    layout();
    g.lastCt = 0;

    /* 명화 미리 불러오기 */
    var img = new Image();
    img.onload = function () { if (g && g.song === song) { g.artImg = img; g.artReady = true; } };
    img.src = song.artFile;

    Audio.ensure();
    Audio.beginRun();
    Audio.resume();
    g.startAt = Audio.now() + 0.4;
    g.evIdx = 0;
    Audio.sfx('select');
    scheduleTick();
    resetAudioTip();
    updateAudioTip();
    g.schedTimer = setInterval(scheduleTick, 25);
    g.rafId = requestAnimationFrame(frame);
  }

  function setPaused(p) {
    if (!g || g.finishing || g.resultShown || g.paused === p) return;
    g.paused = p;
    $('pause-overlay').classList.toggle('hidden', !p);
    if (p) {
      if (Audio.hasCtx()) Audio.suspend(); else g.pausedAt = Audio.now();
      resetAudioTip();
      Audio.sfx('click');
    } else {
      if (Audio.hasCtx()) Audio.resume(); else g.startAt += Audio.now() - g.pausedAt;
      g.lastCt = currentCt();
      Audio.sfx('click');
    }
  }

  function finishRun() {
    if (!g || g.finishing) return;
    g.finishing = true;
    g.finished = true;
    clearInterval(g.schedTimer);
    Audio.endRun();
    resetAudioTip();

    var score = BS.scoreOf(g.chart.totalNotes, g.counts);
    g.score = score;
    var song = g.song, player = state.player;
    var bk = KEYS.best(player, song.id);
    var prev = readNum(bk, -1);
    var isNewBest = score > prev;
    if (isNewBest) store(bk, String(score));
    var passed = score >= BS.PASS_SCORE;
    if (passed) {
      var ak = KEYS.art(song.id);
      if (readStr(ak) !== '1') store(ak, '1');
    }
    g.result = { score: score, passed: passed, isNewBest: isNewBest, prevBest: prev };
    updateHud();

    var now = Audio.now();
    if (passed) {
      g.reveal = { t0: now, img: g.artReady ? g.artImg : null, progress: 0 };
      Audio.sfx('win');
      spawnFluff(view.L.art.x + view.L.art.s / 2, view.L.art.y + view.L.art.s / 2, 22, false);
    } else {
      g.reveal = { t0: now, img: null, progress: 0, scribbles: 0 };
      Audio.sfx('fail');
    }
    g.resultTimer = setTimeout(showResult, passed ? 1450 : 1050);
  }

  /* ---------- 결과 카드 ---------- */
  function statChip(kind, label, n) {
    var e = mk('div', 'stat ' + kind);
    e.appendChild(mk('span', 'stat-n', String(n)));
    e.appendChild(mk('span', 'stat-l', label));
    return e;
  }

  function showResult() {
    if (!g || !g.result) return;
    g.resultShown = true;
    var res = g.result, song = g.song, lvl = g.level;
    var ov = $('result-overlay');
    ov.innerHTML = '';
    var card = mk('div', 'result-card ' + (res.passed ? 'win' : 'lose'));

    if (res.passed) {
      card.appendChild(mk('div', 'result-badge', '👑 명화 완성!'));
      var frame = mk('div', 'art-frame');
      var img = document.createElement('img');
      img.src = song.artFile; img.alt = song.art + ' 명화';
      frame.appendChild(img);
      card.appendChild(frame);
      card.appendChild(mk('div', 'art-name', song.art));
      card.appendChild(mk('div', 'art-sub', song.artBy + ' · ' + song.title + ' (' + lvl.name + ')'));
    } else {
      card.appendChild(mk('div', 'result-emoji', '😿'));
      card.appendChild(mk('div', 'result-title', '아쉬워요! 소파가 낙서판이 됐어요'));
      var snapWrap = mk('div', 'art-frame lose-frame');
      var snap = document.createElement('img');
      try { snap.src = view.cv.toDataURL('image/jpeg', 0.72); snap.alt = '어질러진 소파'; } catch (e) { snap.style.display = 'none'; }
      snapWrap.appendChild(snap);
      card.appendChild(snapWrap);
      var need = BS.PASS_SCORE - res.score;
      card.appendChild(mk('div', 'lose-msg', need > 0 ? ('80점까지 ' + need + '점 남았어요! 조금만 더 힘내요 💪') : ''));
      var pm = mk('div', 'lose-meter');
      var pf = mk('div', 'lose-meter-fill'); pf.style.width = clamp(res.score, 0, 100) + '%';
      pm.appendChild(pf);
      var pg = mk('span', 'lose-meter-goal', '80'); pm.appendChild(pg);
      card.appendChild(pm);
    }

    var scoreRow = mk('div', 'result-score');
    scoreRow.appendChild(mk('span', 'num', String(res.score)));
    scoreRow.appendChild(mk('span', 'unit', '점'));
    if (res.isNewBest) scoreRow.appendChild(mk('span', 'new-best', 'NEW!'));
    card.appendChild(scoreRow);

    var stats = mk('div', 'result-stats');
    stats.appendChild(statChip('perfect', 'PERFECT', g.counts.perfect));
    stats.appendChild(statChip('great', 'GREAT', g.counts.great));
    stats.appendChild(statChip('good', 'GOOD', g.counts.good));
    stats.appendChild(statChip('miss', 'MISS', g.counts.miss));
    card.appendChild(stats);

    var bestNow = readNum(KEYS.best(state.player, song.id), res.score);
    card.appendChild(mk('div', 'result-meta',
      PLAYERS[state.player].name + ' · 최고 ' + bestNow + '점 · 최대 콤보 ' + g.maxCombo + ' · ' + song.title));

    var btns = mk('div', 'result-btns');
    var bRetry = mk('button', 'big-btn primary', '🐾 다시 도전!');
    bRetry.type = 'button';
    bRetry.addEventListener('click', function () { Audio.sfx('click'); startRun(song); });
    btns.appendChild(bRetry);

    if (res.passed) {
      var nextSong = nextInLevel(song);
      if (nextSong) {
        var bNext = mk('button', 'big-btn teal', '다음 곡 ▶');
        bNext.type = 'button';
        bNext.addEventListener('click', function () { Audio.sfx('select'); startRun(nextSong); });
        btns.appendChild(bNext);
      }
    }
    var bList = mk('button', 'ghost-btn', '곡 목록으로');
    bList.type = 'button';
    bList.addEventListener('click', function () { Audio.sfx('click'); stopRun(); showScreen('title'); });
    btns.appendChild(bList);

    if (res.passed) {
      var bGal = mk('button', 'ghost-btn', '🖼 명화 갤러리');
      bGal.type = 'button';
      bGal.addEventListener('click', function () { Audio.sfx('click'); stopRun(); showScreen('gallery'); });
      btns.appendChild(bGal);
    }
    card.appendChild(btns);
    ov.appendChild(card);
    ov.classList.remove('hidden');
  }

  function nextInLevel(song) {
    var list = BS.songsOfLevel(song.level);
    for (var i = 0; i < list.length; i++) if (list[i].id === song.id) return list[(i + 1) % list.length];
    return null;
  }

  /* ============================== 화면 UI ============================== */
  function songCard(song) {
    var unlocked = readStr(KEYS.art(song.id)) === '1';
    var best = readNum(KEYS.best(state.player, song.id), -1);
    var card = mk('button', 'song-card lv-' + LEVEL_CLASS[song.level] + (unlocked ? ' unlocked' : ''));
    card.type = 'button';
    card.setAttribute('data-song', song.id);
    card.setAttribute('aria-label', song.title + ' 플레이 — 명화 ' + song.art);

    card.appendChild(mk('span', 'song-no', String(song.no)));

    var thumb = mk('span', 'song-thumb' + (unlocked ? ' has-art' : ''));
    if (unlocked) {
      var im = document.createElement('img');
      im.src = song.artFile; im.alt = song.art; im.loading = 'lazy';
      thumb.appendChild(im);
      var crown = mk('span', 'crown', '👑'); thumb.appendChild(crown);
    } else {
      thumb.appendChild(mk('span', 'thumb-lock', '🔒'));
    }
    card.appendChild(thumb);

    var main = mk('span', 'song-main');
    main.appendChild(mk('span', 'song-title', song.title));
    main.appendChild(mk('span', 'song-art', '🖼 ' + song.art + (unlocked ? '' : ' — 80점 도전!')));
    var metaTxt = best >= 0 ? ('최고 ' + best + '점' + (best >= BS.PASS_SCORE ? ' · 명화 완성' : ' · 80점까지 ' + (BS.PASS_SCORE - best) + '점')) : '아직 기록 없음 · 첫 도전!';
    main.appendChild(mk('span', 'song-meta', metaTxt));
    card.appendChild(main);

    card.appendChild(mk('span', 'song-go', '▶'));

    card.addEventListener('click', function () {
      Audio.ensure();
      startRun(song);
    });
    return card;
  }

  function renderTitle() {
    document.body.classList.toggle('who-rye', state.player === 'rye');
    document.body.classList.toggle('who-yeo', state.player === 'yeo');
    $('pick-rye').classList.toggle('on', state.player === 'rye');
    $('pick-yeo').classList.toggle('on', state.player === 'yeo');
    $('pick-rye').setAttribute('aria-pressed', state.player === 'rye' ? 'true' : 'false');
    $('pick-yeo').setAttribute('aria-pressed', state.player === 'yeo' ? 'true' : 'false');

    var tabs = document.querySelectorAll('.lvl-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-level') === state.level;
      tabs[i].classList.toggle('on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }

    var list = $('song-list');
    list.innerHTML = '';
    BS.songsOfLevel(state.level).forEach(function (song) { list.appendChild(songCard(song)); });

    var cnt = 0;
    BS.SONGS.forEach(function (s) { if (readStr(KEYS.art(s.id)) === '1') cnt++; });
    $('gallery-count').textContent = cnt + '/15';
    $('btn-gallery').classList.toggle('complete', cnt === 15);
    $('title-hint').textContent = cnt === 15 ? '모든 명화를 완성했어요! 최고 고양이 스크래처 🐾' : '80점을 넘기면 소파가 명화로 변신해요!';
  }

  function renderGallery() {
    var grid = $('gal-grid');
    grid.innerHTML = '';
    var unlockedCount = 0;
    BS.LEVELS.forEach(function (lvl) {
      var songs = BS.songsOfLevel(lvl.id);
      songs.forEach(function (song) {
        var unlocked = readStr(KEYS.art(song.id)) === '1';
        if (unlocked) unlockedCount++;
        var best = readNum(KEYS.best(state.player, song.id), -1);
        var card = mk(unlocked ? 'button' : 'div', 'gal-card lv-' + LEVEL_CLASS[song.level] + (unlocked ? ' unlocked' : ' locked'));
        if (unlocked) card.type = 'button';
        var art = mk('div', 'gal-art');
        if (unlocked) {
          var im = document.createElement('img');
          im.src = song.artFile; im.alt = song.art; im.loading = 'lazy';
          art.appendChild(im);
        } else {
          art.appendChild(mk('span', 'gal-lock', '🔒'));
        }
        card.appendChild(art);
        var body = mk('div', 'gal-body');
        body.appendChild(mk('div', 'gal-name', unlocked ? song.art : '???'));
        body.appendChild(mk('div', 'gal-song', '#' + song.no + ' ' + song.title + ' · ' + lvl.name));
        body.appendChild(mk('div', 'gal-meta', unlocked ? (song.artBy + (best >= 0 ? ' · 최고 ' + best + '점' : '')) : '80점을 넘기면 열려요'));
        card.appendChild(body);
        if (unlocked) {
          card.addEventListener('click', function () { Audio.sfx('click'); openLightbox(song); });
        }
        grid.appendChild(card);
      });
    });
    $('gal-count').textContent = unlockedCount + ' / 15';
    $('gal-progress').style.width = Math.round(unlockedCount / 15 * 100) + '%';
  }

  function openLightbox(song) {
    var best = readNum(KEYS.best(state.player, song.id), -1);
    var body = $('lb-body');
    body.innerHTML = '';
    var im = document.createElement('img');
    im.src = song.artFile; im.alt = song.art; im.className = 'lb-art';
    body.appendChild(im);
    body.appendChild(mk('div', 'lb-badge', '👑 명화 완성!'));
    body.appendChild(mk('div', 'lb-name', song.art));
    body.appendChild(mk('div', 'lb-sub', song.artBy + ' · ' + song.title + ' (' + state.levelName(song.level) + ')'));
    body.appendChild(mk('div', 'lb-best', PLAYERS[state.player].name + ' 최고 ' + (best >= 0 ? best + '점' : '기록 없음')));
    var btns = mk('div', 'result-btns');
    var go = mk('button', 'big-btn primary', '🐾 이 곡에 도전하기');
    go.type = 'button';
    go.addEventListener('click', function () { Audio.sfx('select'); $('lightbox').classList.add('hidden'); startRun(song); });
    btns.appendChild(go);
    var close = mk('button', 'ghost-btn', '닫기');
    close.type = 'button';
    close.addEventListener('click', function () { Audio.sfx('click'); $('lightbox').classList.add('hidden'); });
    btns.appendChild(close);
    body.appendChild(btns);
    $('lightbox').classList.remove('hidden');
  }

  state.levelName = function (id) { return BS.levelOf(id).name; };

  function showScreen(name) {
    state.screen = name;
    document.body.classList.toggle('mode-play', name === 'play');
    $('screen-title').classList.toggle('hidden', name !== 'title');
    $('screen-play').classList.toggle('hidden', name !== 'play');
    $('screen-gallery').classList.toggle('hidden', name !== 'gallery');
    if (name === 'title') renderTitle();
    if (name === 'gallery') renderGallery();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function setMuted(m) {
    state.muted = !!m;
    Audio.setMuted(state.muted);
    ['btn-mute-title', 'btn-mute-play'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.classList.toggle('muted', state.muted);
      b.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      b.setAttribute('aria-label', state.muted ? '소리 켜기' : '소리 끄기');
      b.innerHTML = state.muted
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.2 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
    });
  }

  /* ============================== 이벤트 연결 ============================== */
  function bindEvents() {
    /* 첫 터치에 오디오 깨우기 (iOS) — pointerdown 뿐 아니라 touchstart·click 도 */
    document.addEventListener('pointerdown', function () { Audio.ensure(); }, { passive: true });
    document.addEventListener('touchstart', function () { Audio.ensure(); }, { passive: true });
    document.addEventListener('click', function () { Audio.ensure(); }, { passive: true });

    /* 제목 화면 */
    $('pick-rye').addEventListener('click', function () { state.player = 'rye'; store(KEYS.player, 'rye'); Audio.sfx('click'); renderTitle(); });
    $('pick-yeo').addEventListener('click', function () { state.player = 'yeo'; store(KEYS.player, 'yeo'); Audio.sfx('click'); renderTitle(); });

    var tabs = document.querySelectorAll('.lvl-tab');
    for (var i = 0; i < tabs.length; i++) {
      (function (tab) {
        tab.addEventListener('click', function () {
          state.level = tab.getAttribute('data-level');
          Audio.sfx('click');
          renderTitle();
        });
      })(tabs[i]);
    }

    $('btn-gallery').addEventListener('click', function () { Audio.sfx('click'); showScreen('gallery'); });
    $('btn-mute-title').addEventListener('click', function () { setMuted(!state.muted); store(KEYS.muted, state.muted ? '1' : '0'); if (!state.muted) Audio.sfx('click'); });
    $('btn-mute-play').addEventListener('click', function () { setMuted(!state.muted); store(KEYS.muted, state.muted ? '1' : '0'); if (!state.muted) Audio.sfx('click'); });

    /* 플레이 화면 */
    $('btn-pause').addEventListener('click', function () { setPaused(true); });
    $('btn-resume').addEventListener('click', function () { setPaused(false); });
    $('btn-quit').addEventListener('click', function () { Audio.sfx('click'); stopRun(); showScreen('title'); });

    /* 발바닥 버튼 (포인터) */
    function bindPad(el, lane) {
      var down = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        el.classList.add('down');
        pressLane(lane);
      };
      var up = function () { el.classList.remove('down'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    bindPad($('paw-left'), 0);
    bindPad($('paw-right'), 1);

    /* 캔버스 직접 탭 (왼쪽 절반 = 왼발, 오른쪽 절반 = 오른발) */
    var stage = $('stage');
    stage.addEventListener('pointerdown', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var rect = stage.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var lane = x < rect.width / 2 ? 0 : 1;
      var btn = lane === 0 ? $('paw-left') : $('paw-right');
      btn.classList.add('down');
      setTimeout(function () { btn.classList.remove('down'); }, 110);
      pressLane(lane);
    });
    stage.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* 키보드: ←/→ 또는 A/L, Esc/P = 일시정지 */
    document.addEventListener('keydown', function (e) {
      if (state.screen !== 'play' || !g) return;
      if (e.repeat) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); pressLane(0); }
      else if (k === 'ArrowRight' || k === 'l' || k === 'L') { e.preventDefault(); pressLane(1); }
      else if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); setPaused(!g.paused); }
    });

    /* 갤러리 */
    $('btn-gal-back').addEventListener('click', function () { Audio.sfx('click'); showScreen('title'); });
    $('lightbox').addEventListener('click', function (e) { if (e.target === $('lightbox')) $('lightbox').classList.add('hidden'); });

    /* 창 크기 변경 */
    window.addEventListener('resize', function () {
      if (state.screen === 'play' && g) layout();
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { if (state.screen === 'play' && g) layout(); }, 260);
    });

    /* 화면 가리면 자동 일시정지 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state.screen === 'play' && g && !g.paused && !g.finishing) setPaused(true);
    });
  }

  /* ============================== 부팅 ============================== */
  function boot() {
    /* 저장된 값 읽기만 — 부팅 시 기본값을 쓰지 않는다 */
    state.player = readStr(KEYS.player) === 'yeo' ? 'yeo' : 'rye';
    state.muted = readStr(KEYS.muted) === '1';
    Audio.setMuted(state.muted);
    bindEvents();
    setMuted(state.muted);
    showScreen('title');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 테스트·디버그용 (읽기 전용 참조) */
  window.BS_GAME = {
    state: state,
    audio: Audio,
    startRun: startRun,
    stopRun: stopRun,
    pressLane: pressLane,
    showScreen: showScreen
  };
})();
