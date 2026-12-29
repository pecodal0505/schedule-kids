/* 비스킷 점프 — 칩튠 효과음 (WebAudio 합성, 외부 오디오 파일 없음)
   AudioContext 가 없는 환경(구버전 iOS 등)에서는 조용히 넘어간다. */
(function () {
  'use strict';
  var BJ = window.BJ = window.BJ || {};

  var AC = window.AudioContext || window.webkitAudioContext || null;
  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var muted = false;
  var lastAt = {};

  function unlock() {
    if (!AC) return;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.2;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
        master = null;
        return;
      }
    }
    if (ctx.state === 'suspended' && ctx.resume) {
      try { ctx.resume(); } catch (e2) {}
    }
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  /* 기본 사각/삼각파 음 하나: 시작 주파수 f0 -> 끝 주파수 f1 로 미끄러짐 */
  function tone(f0, f1, dur, type, vol, delay) {
    if (!ctx) return;
    var t0 = now() + (delay || 0);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) {
      if (o.frequency.exponentialRampToValueAtTime) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      else o.frequency.setValueAtTime(f1, t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function getNoise() {
    if (noiseBuf || !ctx) return noiseBuf;
    var len = Math.floor(ctx.sampleRate * 0.4);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  /* 노이즈 버스트 (깨짐/뿌슝) */
  function noise(dur, vol, delay, freq) {
    if (!ctx) return;
    var buf = getNoise();
    if (!buf) return;
    var t0 = now() + (delay || 0);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var g = ctx.createGain();
    var f = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (f) {
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq || 900, t0);
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /* 아르페지오 도우미 */
  function arp(notes, step, dur, type, vol, delay) {
    for (var i = 0; i < notes.length; i++) {
      tone(notes[i], notes[i], dur, type || 'square', vol || 0.28, (delay || 0) + i * step);
    }
  }

  var SFX = {
    jump: function () { tone(430, 700, 0.085, 'square', 0.22); },
    spring: function () { tone(220, 900, 0.16, 'triangle', 0.42); arp([784, 988, 1175, 1568], 0.04, 0.07, 'square', 0.2, 0.04); },
    brk: function () { noise(0.16, 0.35, 0, 1200); tone(300, 90, 0.16, 'square', 0.22); },
    fish: function () { tone(880, 880, 0.06, 'square', 0.24); tone(1320, 1320, 0.09, 'square', 0.24, 0.06); },
    churu: function () { arp([660, 880, 1100, 1320, 1760], 0.045, 0.09, 'square', 0.22); tone(330, 1320, 0.28, 'triangle', 0.3, 0.02); },
    star: function () { arp([1320, 1760, 1320, 2093], 0.055, 0.11, 'triangle', 0.36); arp([660, 880, 660, 1046], 0.055, 0.11, 'square', 0.14); },
    gameover: function () { arp([494, 440, 392, 330, 262], 0.11, 0.16, 'triangle', 0.36); arp([247, 220, 196, 165, 131], 0.11, 0.16, 'square', 0.12); },
    record: function () { arp([523, 659, 784, 1047, 1319, 1568], 0.07, 0.14, 'square', 0.22); arp([262, 330, 392, 523, 659, 784], 0.07, 0.14, 'triangle', 0.28); },
    click: function () { tone(660, 880, 0.05, 'square', 0.18); },
    select: function () { tone(587, 587, 0.05, 'triangle', 0.3); tone(880, 880, 0.07, 'triangle', 0.3, 0.05); },
    pause: function () { tone(520, 392, 0.09, 'triangle', 0.28); },
    fall: function () { tone(600, 120, 0.35, 'triangle', 0.22); }
  };

  /* 같은 소리가 한 프레임에 여러 번 나지 않도록 최소 간격을 둔다 */
  var MIN_GAP = { jump: 0.05, brk: 0.05, fish: 0.03, click: 0.05 };

  BJ.sound = {
    unlock: unlock,
    isMuted: function () { return muted; },
    setMuted: function (m) { muted = !!m; },
    play: function (name) {
      if (muted || !ctx) return;
      var fn = SFX[name];
      if (!fn) return;
      var t = now();
      var gap = MIN_GAP[name] || 0.02;
      if (lastAt[name] != null && t - lastAt[name] < gap) return;
      lastAt[name] = t;
      try { fn(); } catch (e) {}
    }
  };
})();
