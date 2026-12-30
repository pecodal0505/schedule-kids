/* 비스킷 점프 — 도트 아케이드 미니앱 (endless vertical jumper)
   - 논리 해상도 180x384, 정수 픽셀 fillRect/drawImage 만 사용
   - 바닥: 책장 선반(방) -> 구름(하늘/노을/밤) 테마가 고도에 따라 부드럽게 바뀐다
   - 저장: bj_best_rye / bj_best_yeo / bj_best_all / bj_muted  (게임이 끝났을 때 / 설정이 바뀌었을 때만 기록)
*/
(function () {
  'use strict';
  var BJ = window.BJ = window.BJ || {};

  /* ============================== 상수 ============================== */
  var W = 180, H = 384;
  var METER = 10;                    // 논리 픽셀 10 = 1m
  var GRAVITY = 1150;                // px/s^2
  var JUMP_V = 520;                  // 일반 점프 (최고 ~117.6px)
  var SPRING_V = 860;                // 쿠션 스프링 메가 점프 (~321px)
  var CHURU_V = 790;                 // 츄르 부스트 (~271px)
  var MAX_FALL = 900;
  var FOLLOW = 22;                   // 손가락 추적 계수(부드러운 1:1)
  var KEY_SPEED = 170;
  var CAM_LINE = 0.62;               // 화면 아래에서 62% 지점을 넘어서면 카메라가 따라 올라감
  var HALF_W = 9;                    // 착지 판정 반폭
  var JUMP_H = JUMP_V * JUMP_V / (2 * GRAVITY);   // 117.56
  var STEP = 1 / 120;                // 고정 물리 스텝
  var BLEND = 80;                    // 테마 전환 구간(m)

  var KEYS = { rye: 'bj_best_rye', yeo: 'bj_best_yeo', all: 'bj_best_all', muted: 'bj_muted' };
  var NAMES = { rye: '려은', yeo: '여립' };

  /* ============================== 작은 도우미 ============================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mix(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function css(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function hash(n) { var s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
  function rect(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /* ============================== 테마 ==============================
     플랫폼은 모든 테마에서 '진한 외곽선 + 밝은 상판 하이라이트 + 어두운 아래 립'을
     가진다. 배경(방 소품·구름)은 채도/대비를 낮춰 플랫폼보다 뒤로 물린다. */
  var THEMES = [
    { id: 'room', start: 0,
      sky: [[255, 241, 214], [255, 228, 188], [250, 206, 158]],
      plat: { hi: [255, 246, 214], top: [250, 216, 152], body: [214, 150, 84], shade: [154, 92, 46],
              edge: [58, 32, 16], outline: [52, 28, 14], lip: [84, 44, 20], rim: [255, 236, 190] } },
    { id: 'sky', start: 300,
      sky: [[82, 178, 255], [138, 214, 255], [198, 240, 255]],
      plat: { hi: [255, 255, 255], top: [244, 251, 255], body: [216, 238, 255], shade: [158, 206, 246],
              edge: [28, 70, 140], outline: [22, 56, 126], lip: [112, 166, 222], rim: [210, 238, 255] } },
    { id: 'sunset', start: 850,
      sky: [[255, 108, 96], [255, 158, 110], [255, 214, 142]],
      plat: { hi: [255, 252, 238], top: [255, 240, 216], body: [255, 214, 178], shade: [238, 150, 116],
              edge: [92, 34, 76], outline: [84, 30, 70], lip: [176, 82, 92], rim: [255, 228, 210] } },
    { id: 'night', start: 1600,
      sky: [[8, 12, 48], [22, 28, 88], [46, 44, 118]],
      plat: { hi: [226, 232, 255], top: [176, 188, 250], body: [112, 124, 214], shade: [72, 80, 170],
              edge: [10, 12, 44], outline: [6, 8, 34], lip: [44, 48, 116], rim: [160, 182, 255] } }
  ];

  function palette(m) {
    var i = 0, k;
    for (k = 0; k < THEMES.length; k++) if (m >= THEMES[k].start) i = k;
    var next = Math.min(i + 1, THEMES.length - 1);
    var t = next === i ? 0 : clamp((m - (THEMES[next].start - BLEND)) / BLEND, 0, 1);
    var A = THEMES[i], B = THEMES[next];
    var pal = { sky: [], plat: {}, w: [0, 0, 0, 0], i: t < 0.5 ? i : next };
    pal.w[i] = 1 - t;
    if (next !== i) pal.w[next] = t;
    for (k = 0; k < 3; k++) pal.sky.push(mix(A.sky[k], B.sky[k], t));
    for (var key in A.plat) pal.plat[key] = mix(A.plat[key], B.plat[key], t);
    return pal;
  }

  /* ============================== 게임 상태 ============================== */
  function Game() {
    this.state = 'title';
    this.time = 0;
    this.playerId = 'rye';
    this.platforms = [];
    this.items = [];
    this.particles = [];
    this.popups = [];
    this.player = { x: W / 2, y: 0, vy: 0, sqT: 0, sqDur: 0.14, sqKind: 1 };
    this.camY = 0; this.maxY = 0; this.bonus = 0; this.score = 0; this.meters = 0;
    this.genY = 0; this.genIndex = 0; this.lastKind = 'start'; this.nonSolid = 0; this.lastSpring = -99;
    this.turbo = 0; this.shake = 0; this.trailT = 0;
    this.targetX = null; this.keyDir = 0; this.inputMode = 'pointer';
    this.startDelay = 0;
    this.itemsGot = { fish: 0, churu: 0, star: 0 };
    this.onGameOver = null;
    this.sfx = function () {};
    this.rng = Math.random;
  }

  Game.prototype.reset = function (playerId) {
    if (playerId) this.playerId = playerId;
    this.platforms = [];
    this.items = [];
    this.particles = [];
    this.popups = [];
    this.bonus = 0; this.score = 0; this.meters = 0; this.maxY = 0;
    this.camY = -H * 0.28;
    this.genY = 0; this.genIndex = 0; this.lastKind = 'start'; this.nonSolid = 0; this.lastSpring = -99;
    this.turbo = 0; this.shake = 0; this.trailT = 0;
    this.targetX = null; this.keyDir = 0; this.inputMode = 'pointer';
    this.startDelay = 0.5;
    this.itemsGot = { fish: 0, churu: 0, star: 0 };
    var p = this.player;
    p.x = W / 2; p.y = 0; p.vy = 0; p.sqT = 0; p.sqKind = 1;
    this.platforms.push({ x: W / 2 - 34, y: 0, w: 68, type: 'start', spring: false, broken: false, seed: 0.37, springAnim: 0 });
    this.generate();
  };

  Game.prototype.generate = function () {
    var ceiling = this.camY + H + 70;
    var guard = 0;
    while (this.genY < ceiling && guard < 40) { this.spawnNext(); guard++; }
  };

  /* 다음 발판 하나 생성 (닿지 못하는 세로 간격은 절대 만들지 않는다) */
  Game.prototype.spawnNext = function () {
    var rnd = this.rng;
    var idx = this.genIndex + 1;
    var m = this.genY / METER;
    var d = clamp(m / 2200, 0, 1);
    var ease = d * d * (3 - 2 * d);

    var gapMin = 30 + 12 * ease;
    var gapMax = Math.min(56 + 34 * ease, JUMP_H - 16);
    var dy = gapMin + rnd() * (gapMax - gapMin);
    var y = this.genY + dy;

    /* 종류: solid / moving / fragile */
    var kind = 'solid';
    var canFragile = m >= 70 && this.lastKind !== 'fragile' && this.nonSolid < 2;
    var canMoving = m >= 180 && this.lastKind !== 'moving' && this.nonSolid < 2;
    var pFrag = canFragile ? 0.07 + 0.07 * ease : 0;
    var pMove = canMoving ? 0.06 + 0.13 * ease : 0;
    var r = rnd();
    if (r < pFrag) kind = 'fragile';
    else if (r < pFrag + pMove) kind = 'moving';

    /* 너비 / 가로 위치 */
    var w = kind === 'solid' ? 30 : 34;
    if (kind === 'solid' && d > 0.55) w = 28;
    var margin = 4;
    var x, baseX = 0, amp = 0, spd = 0, phase = 0;
    if (kind === 'moving') {
      amp = Math.min(14 + 16 * ease + rnd() * 6, (W - margin * 2 - w) / 2);
      spd = 0.9 + 0.9 * ease + rnd() * 0.4;
      baseX = margin + amp + rnd() * Math.max(0, W - margin * 2 - w - amp * 2);
      phase = rnd() * 6.283;
      x = baseX + Math.sin(phase) * amp;
    } else if (idx <= 10) {
      var prev = this.platforms[this.platforms.length - 1];
      var px = prev.x + prev.w / 2;
      var cx = clamp(px + (rnd() * 2 - 1) * 46, margin + w / 2, W - margin - w / 2);
      x = Math.round(cx - w / 2);
    } else {
      x = Math.round(margin + rnd() * (W - margin * 2 - w));
    }

    /* 스프링 쿠션 */
    var spring = false;
    if (kind === 'solid') {
      if (idx === 5) spring = true;
      else if (m >= 45) {
        var sinceS = idx - this.lastSpring;
        spring = rnd() < (sinceS >= 16 ? 0.5 : 0.03);
      }
    }
    if (spring) this.lastSpring = idx;

    /* 아이템 */
    var itemType = null;
    if (kind !== 'fragile' && !spring) {
      if (idx === 3) itemType = 'fish';
      else if (idx === 7) itemType = 'churu';
      else if (rnd() < 0.36) {
        var r2 = rnd();
        var pStar = m >= 120 ? 0.035 + 0.015 * ease : 0;
        var pChuru = m >= 40 ? 0.07 : 0;
        if (r2 < pStar) itemType = 'star';
        else if (r2 < pStar + pChuru) itemType = 'churu';
        else itemType = 'fish';
      }
    }

    var pl = { x: x, y: y, w: w, type: kind, spring: spring, broken: false, seed: rnd(), springAnim: 0,
               baseX: baseX, amp: amp, spd: spd, phase: phase };
    this.platforms.push(pl);

    if (itemType) {
      this.items.push({ x: pl.x + w / 2, y: y + (itemType === 'churu' ? 26 : 24), type: itemType,
                        taken: false, pl: kind === 'moving' ? pl : null, bob: rnd() * 6.283 });
    }

    this.genY = y;
    this.genIndex = idx;
    this.lastKind = kind;
    this.nonSolid = kind === 'solid' ? 0 : this.nonSolid + 1;
  };

  /* ============================== 물리 한 스텝 ============================== */
  Game.prototype.step = function (dt) {
    if (this.state !== 'play') return;
    this.time += dt;
    var p = this.player, i, pl, it;

    /* 움직이는 발판 */
    for (i = 0; i < this.platforms.length; i++) {
      pl = this.platforms[i];
      if (pl.type === 'moving' && !pl.broken) {
        pl.phase += pl.spd * dt;
        pl.x = pl.baseX + Math.sin(pl.phase) * pl.amp;
      }
      if (pl.springAnim > 0) { pl.springAnim -= dt; if (pl.springAnim < 0) pl.springAnim = 0; }
    }

    /* 좌우 이동 */
    if (this.inputMode === 'keys' && this.keyDir !== 0) {
      p.x += this.keyDir * KEY_SPEED * dt;
    } else if (this.targetX != null) {
      var dx = this.targetX - p.x;
      dx -= W * Math.round(dx / W);
      if (Math.abs(dx) > 0.3) p.x += dx * (1 - Math.exp(-FOLLOW * dt));
    }
    p.x = ((p.x % W) + W) % W;

    /* 시작 직후 첫 점프 */
    if (this.startDelay > 0) {
      this.startDelay -= dt;
      p.vy = 0;
      if (this.startDelay <= 0) {
        this.startDelay = 0;
        p.vy = JUMP_V;
        this.sq(-1, 0.12);
        this.sfx('jump');
      }
      this.updateFx(dt);
      return;
    }

    /* 세로 운동 */
    var prevY = p.y;
    p.vy -= GRAVITY * dt;
    if (p.vy < -MAX_FALL) p.vy = -MAX_FALL;
    p.y += p.vy * dt;

    /* 착지 (내려오는 중에만) */
    if (p.vy < 0) {
      for (i = 0; i < this.platforms.length; i++) {
        pl = this.platforms[i];
        if (pl.broken) continue;
        if (prevY >= pl.y - 0.5 && p.y <= pl.y) {
          var dxp = p.x - (pl.x + pl.w / 2);
          if (Math.abs(dxp) <= pl.w / 2 + HALF_W - 2) { this.land(pl); break; }
        }
      }
    }

    /* 아이템 획득 */
    for (i = 0; i < this.items.length; i++) {
      it = this.items[i];
      if (it.taken) continue;
      if (it.pl) it.x = it.pl.x + it.pl.w / 2;
      var ddx = it.x - p.x;
      ddx -= W * Math.round(ddx / W);
      if (Math.abs(ddx) < 15 && Math.abs(it.y - (p.y + 9)) < 16) this.collect(it);
    }

    /* 높이 / 점수 */
    if (p.y > this.maxY) this.maxY = p.y;
    this.meters = Math.floor(this.maxY / METER);
    this.score = Math.floor(this.maxY / 2) + this.bonus;

    /* 카메라: 위로만 부드럽게 따라간다 */
    var line = this.camY + H * CAM_LINE;
    if (p.y > line) this.camY = p.y - H * CAM_LINE;

    /* 떨어져서 화면 밖으로 */
    if (p.y < this.camY - 26) { this.die(); return; }

    this.updateFx(dt);
    this.generate();
    this.cull();
  };

  Game.prototype.cull = function () {
    var cut = this.camY - 60, i;
    while (this.platforms.length && this.platforms[0].y < cut) this.platforms.shift();
    for (i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].taken || this.items[i].y < cut) this.items.splice(i, 1);
    }
  };

  Game.prototype.sq = function (kind, dur) {
    this.player.sqKind = kind;
    this.player.sqDur = dur;
    this.player.sqT = dur;
  };

  Game.prototype.land = function (pl) {
    var p = this.player;
    p.y = pl.y;
    var pal = palette(this.maxY / METER);
    if (pl.type === 'fragile') {
      p.vy = JUMP_V;
      pl.broken = true;
      p.x = p.x;
      this.sq(1, 0.12);
      this.sfx('brk');
      this.debris(pl, pal);
    } else if (pl.spring) {
      p.vy = SPRING_V;
      pl.springAnim = 0.3;
      this.sq(-1, 0.22);
      this.shake = Math.max(this.shake, 4);
      this.sfx('spring');
      this.sparkle(pl.x + pl.w / 2, pl.y + 6, ['#ffe066', '#ff9db0', '#ffffff'], 10, 110);
    } else {
      p.vy = JUMP_V;
      this.sq(1, 0.13);
      this.sfx('jump');
      this.dust(p.x, pl.y, pal);
    }
  };

  Game.prototype.collect = function (it) {
    it.taken = true;
    var p = this.player;
    if (it.type === 'fish') {
      this.bonus += 100; this.itemsGot.fish++;
      this.popup(it.x, it.y, '+100', '#ffd35c');
      this.sparkle(it.x, it.y, ['#ffb14a', '#ffe3a8', '#ffffff'], 6, 70);
      this.sfx('fish');
    } else if (it.type === 'churu') {
      this.bonus += 300; this.itemsGot.churu++;
      p.vy = Math.max(p.vy, CHURU_V);
      this.turbo = 1.25;
      this.sq(-1, 0.18);
      this.popup(it.x, it.y, '+300', '#ff9db5');
      this.sparkle(it.x, it.y, ['#ff8fb0', '#ffd778', '#ffffff'], 12, 100);
      this.shake = Math.max(this.shake, 3);
      this.sfx('churu');
    } else {
      this.bonus += 500; this.itemsGot.star++;
      this.popup(it.x, it.y, '+500', '#fff07a');
      this.sparkle(it.x, it.y, ['#ffe066', '#fff6b0', '#ffffff'], 12, 100);
      this.shake = Math.max(this.shake, 3);
      this.sfx('star');
    }
  };

  Game.prototype.die = function () {
    this.state = 'over';
    this.sfx('gameover');
    if (this.onGameOver) this.onGameOver(this);
  };

  /* ============================== 효과 ============================== */
  Game.prototype.addP = function (q) {
    this.particles.push(q);
    if (this.particles.length > 140) this.particles.splice(0, this.particles.length - 140);
  };

  Game.prototype.sparkle = function (x, y, cols, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * 6.283, sp = (speed || 80) * (0.35 + this.rng() * 0.9);
      this.addP({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: 120,
                  life: 0.3 + this.rng() * 0.3, max: 0.6, size: this.rng() < 0.35 ? 2 : 1,
                  col: cols[Math.floor(this.rng() * cols.length)] });
    }
  };

  Game.prototype.dust = function (x, y, pal) {
    var c = pal.i === 0 ? '#f7e2bf' : '#ffffff';
    for (var i = 0; i < 4; i++) {
      this.addP({ x: x + (i - 1.5) * 4, y: y + 1, vx: (i - 1.5) * 22, vy: 14 + this.rng() * 26, grav: 30,
                  life: 0.22 + this.rng() * 0.12, max: 0.34, size: 2, col: c });
    }
  };

  Game.prototype.debris = function (pl, pal) {
    var wood = pal.i === 0;
    var cols = wood ? ['#e8c48a', '#c99558', '#a6723c'] : [css(pal.plat.body), css(pal.plat.shade), css(pal.plat.top)];
    for (var i = 0; i < 8; i++) {
      this.addP({ x: pl.x + 3 + (pl.w - 6) * (i / 7), y: pl.y + 2, vx: (this.rng() - 0.5) * 70, vy: 10 + this.rng() * 40,
                  grav: 480, life: 0.5 + this.rng() * 0.25, max: 0.75, size: this.rng() < 0.5 ? 3 : 2,
                  col: cols[i % cols.length] });
    }
  };

  Game.prototype.trail = function () {
    var p = this.player;
    this.addP({ x: p.x + (this.rng() - 0.5) * 14, y: p.y - 2 + this.rng() * 10, vx: (this.rng() - 0.5) * 24, vy: -20 - this.rng() * 40,
                grav: 0, life: 0.32, max: 0.32, size: 2,
                col: this.rng() < 0.5 ? '#ffe066' : (this.rng() < 0.5 ? '#ff9db5' : '#fff7c8') });
  };

  Game.prototype.popup = function (x, y, text, col) {
    this.popups.push({ x: x, y: y + 6, text: text, col: col, life: 0.9, max: 0.9 });
  };

  Game.prototype.confetti = function () {
    var cols = ['#ff6f61', '#4a90ff', '#ffe066', '#8be08b', '#ff9db5', '#ffffff'];
    for (var i = 0; i < 46; i++) {
      this.addP({ x: this.rng() * W, y: this.camY + H - this.rng() * 40, vx: (this.rng() - 0.5) * 40, vy: 40 + this.rng() * 90,
                  grav: -40, life: 1.0 + this.rng() * 0.8, max: 1.8, size: this.rng() < 0.5 ? 3 : 2,
                  col: cols[Math.floor(this.rng() * cols.length)] });
    }
  };

  Game.prototype.updateFx = function (dt) {
    var i, q;
    for (i = this.particles.length - 1; i >= 0; i--) {
      q = this.particles[i];
      q.life -= dt;
      if (q.life <= 0) { this.particles.splice(i, 1); continue; }
      q.vy -= (q.grav || 0) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
    }
    for (i = this.popups.length - 1; i >= 0; i--) {
      q = this.popups[i];
      q.life -= dt;
      if (q.life <= 0) this.popups.splice(i, 1);
    }
    if (this.shake > 0) { this.shake -= dt * 22; if (this.shake < 0) this.shake = 0; }
    if (this.turbo > 0) {
      this.turbo -= dt;
      this.trailT += dt;
      if (this.trailT > 0.04) { this.trailT = 0; this.trail(); }
      if (this.turbo < 0) this.turbo = 0;
    }
    if (this.player.sqT > 0) { this.player.sqT -= dt; if (this.player.sqT < 0) this.player.sqT = 0; }
  };

  /* 논플레이 상태(타이틀/게임오버)에서도 시간·파티클은 흐른다 */
  Game.prototype.tickIdle = function (dt) {
    this.time += dt;
    this.updateFx(dt);
  };

  /* ============================== 배경 ============================== */
  function puff(ctx, cx, cy, s, colTop, colBot) {
    var w1 = 44 * s, h = Math.max(3, 6 * s);
    rect(ctx, cx - w1 / 2 - 4 * s, cy + h * 0.5, w1 + 8 * s, h * 0.5, colBot);
    rect(ctx, cx - w1 / 2, cy, w1, h, colBot);
    rect(ctx, cx - w1 * 0.34, cy - h, w1 * 0.68, h, colTop);
    rect(ctx, cx + w1 * 0.04, cy - h * 1.7, w1 * 0.38, h * 1.2, colTop);
    rect(ctx, cx - w1 * 0.46, cy - h * 0.45, w1 * 0.3, h * 0.9, colTop);
  }

  function disc(ctx, cx, cy, r, colTop, colBot) {
    for (var dy = -r; dy <= r; dy++) {
      var half = Math.sqrt(r * r - dy * dy);
      var t = (dy + r) / (2 * r);
      rect(ctx, cx - half, cy + dy, half * 2 + 1, 1, t < 0.55 ? colTop : colBot);
    }
  }

  var BOOK_COLS = ['#4f8f8b', '#c9853f', '#8a6bb0', '#d05b5b', '#5f9e57', '#3f6fa8'];
  /* 배경(뒤로 물린) 책 색 — 채도를 낮춘 파스텔 톤 */
  var BOOK_BG = ['#adc0bc', '#d8b994', '#bdb2cd', '#dbb0ab', '#b4c8b1', '#aebccd'];

  function decorRoom(ctx, g, pal, camY, time, a) {
    ctx.globalAlpha = a;
    var x;
    /* 벽지 세로 줄무늬 — 아주 옅게 (플랫폼보다 뒤로) */
    for (x = 3; x < W; x += 18) rect(ctx, x, 0, 8, H, 'rgba(255,255,255,0.13)');
    /* 허공에 떠 있는 먼지/반짝임 — 은은하게 */
    for (var i = 0; i < 14; i++) {
      var h1 = hash(i * 7 + 1), h2 = hash(i * 13 + 5);
      var my = H - ((i * 53 + h2 * 40 - camY * 0.85) % (H + 40) + H + 40) % (H + 40) + 20;
      var mx = (h1 * W + Math.sin(time * 0.6 + i) * 8 + W) % W;
      var tw = 0.2 + 0.15 * Math.sin(time * 1.8 + i * 2.1);
      ctx.globalAlpha = a * tw;
      rect(ctx, mx, my, 2, 2, '#fffbf1');
    }
    /* 벽에 걸린 액자 / 작은 벽 선반 (패럴랙스 0.5) — 파스텔 + 낮은 불투명도로 뒤로 물린다 */
    ctx.globalAlpha = a * 0.55;
    var par = camY * 0.5;
    var cell = 150;
    var first = Math.floor((par - 60) / cell);
    for (var ci = first; ci <= first + 4; ci++) {
      for (var k = 0; k < 3; k++) {
        var seed = ci * 7 + k * 13 + 2;
        var hs = hash(seed);
        var cx = 20 + k * 56 + hs * 16;
        var wy = ci * cell + 24 + k * 44 + hs * 26;
        var sy = H - (wy - par);
        if (sy < -30 || sy > H + 30) continue;
        if (hs < 0.5) {
          /* 액자 — 옅은 나무틀 + 파스텔 그림 */
          rect(ctx, cx, sy, 16, 18, '#dcc0a0');
          rect(ctx, cx + 2, sy + 2, 12, 14, '#f8efdf');
          rect(ctx, cx + 3, sy + 3, 10, 12, hs < 0.25 ? '#d9e4e8' : '#e0e8d8');
          rect(ctx, cx + 4, sy + 12, 8, 3, '#c4d6be');
          rect(ctx, cx + 10, sy + 5, 2, 2, '#eedfb8');
        } else {
          /* 작은 벽 선반 + 옅은 책들 */
          rect(ctx, cx, sy, 28, 2, '#d8bd9c');
          rect(ctx, cx + 1, sy + 2, 2, 2, '#bda184');
          rect(ctx, cx + 25, sy + 2, 2, 2, '#bda184');
          var nb = 3 + Math.floor(hs * 10) % 3;
          for (var b = 0; b < nb; b++) {
            var bh = 5 + Math.floor(hash(seed + b * 3) * 4);
            rect(ctx, cx + 3 + b * 3, sy - bh, 2, bh, BOOK_BG[(b + ci + k) % BOOK_BG.length]);
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function decorSky(ctx, g, pal, camY, time, a) {
    ctx.globalAlpha = a;
    var par = camY * 0.35 + time * 5;
    var cell = 120;
    var first = Math.floor((par - 50) / cell);
    for (var ci = first; ci <= first + 4; ci++) {
      for (var k = 0; k < 2; k++) {
        var seed = ci * 17 + k * 31 + 5;
        var hs = hash(seed + 1), hs2 = hash(seed + 2);
        var cx = -20 + hash(seed) * (W + 40) + k * 34;
        var cy = H - ((ci * cell + k * 58 + hs * 30) - par);
        if (cy < -30 || cy > H + 34) continue;
        /* 배경 구름은 하늘빛으로 눌러 낮은 대비로 — 발판 구름(흰색 + 진한 외곽선)과 확실히 구분 */
        puff(ctx, cx, cy, 0.75 + hs2 * 0.7, 'rgba(226,242,255,0.52)', 'rgba(178,216,246,0.38)');
      }
    }
    /* 멀리 날아가는 새 */
    ctx.globalAlpha = a * 0.75;
    for (var b = 0; b < 3; b++) {
      var bx = ((time * (9 + b * 4) + b * 67) % (W + 30)) - 15;
      var by = Math.round(H * 0.2 + b * 34 + Math.sin(time * 0.9 + b) * 5);
      var flap = (Math.sin(time * 9 + b * 2) > 0) ? 0 : 1;
      rect(ctx, bx, by + flap, 1, 1, 'rgba(50,80,120,0.8)');
      rect(ctx, bx + 1, by, 1, 1, 'rgba(50,80,120,0.8)');
      rect(ctx, bx + 2, by, 1, 1, 'rgba(50,80,120,0.8)');
      rect(ctx, bx + 3, by + flap, 1, 1, 'rgba(50,80,120,0.8)');
    }
    ctx.globalAlpha = 1;
  }

  /* 반원 겹침으로 만든 부드러운 구름 실루엣 (노을 배경용) */
  function dome(ctx, cx, cy, rx, ry, col) {
    for (var dy = -ry; dy <= 0; dy++) {
      var k = dy / ry;
      var half = rx * Math.sqrt(Math.max(0, 1 - k * k));
      rect(ctx, cx - half, cy + dy, half * 2, 1, col);
    }
  }

  function softCloud(ctx, cx, cy, s, col) {
    var parts = [[-17, 9, 15], [1, 14, 17], [19, 9, 13]];
    for (var i = 0; i < parts.length; i++) dome(ctx, cx + parts[i][0] * s, cy, parts[i][2] * s, parts[i][1] * s, col);
    rect(ctx, cx - 31 * s, cy - 1, 64 * s, 3, col);
  }

  /* 노을 구름 banks: 실루엣 색 구름 덩어리를 패럴랙스로 흘려보낸다 */
  function cloudBank(ctx, par, cell, col, scale, density, a) {
    ctx.globalAlpha = a;
    var first = Math.floor((par - 70) / cell);
    for (var ci = first; ci <= first + 4; ci++) {
      for (var k = 0; k < 2; k++) {
        var seed = ci * 29 + k * 53 + 7;
        if (hash(seed + 11) > density) continue;
        var cx = -30 + hash(seed) * (W + 60) + k * 56;
        var cy = H - ((ci * cell + k * 72 + hash(seed + 3) * 44) - par);
        if (cy < -26 || cy > H + 34) continue;
        softCloud(ctx, cx, cy, scale * (0.8 + hash(seed + 5) * 0.5), col);
      }
    }
    ctx.globalAlpha = 1;
  }

  function decorSunset(ctx, g, pal, camY, time, a) {
    /* 해: 노을 구간을 오르는 동안 천천히 아래로 지는 해 */
    var sunX = W * 0.66, sunY = 413 - 0.114 * (camY - 8600);
    if (sunY > -46 && sunY < H + 46) {
      ctx.globalAlpha = a * 0.14;
      disc(ctx, sunX, sunY, 42, '#fff3c4', '#ffd58a');
      ctx.globalAlpha = a * 0.85;
      disc(ctx, sunX, sunY, 31, '#fff0b0', '#ffb86a');
      disc(ctx, sunX, sunY, 23, '#fff6c8', '#ffd28a');
    }
    /* 멀리 구름 실루엣 두 겹 — 밝고 옅은 파스텔로 뒤로 물린다 (발판은 진한 자주 외곽선) */
    var farCol = css(mix(pal.sky[2], [224, 168, 172], 0.55));
    var nearCol = css(mix(pal.sky[1], [206, 132, 146], 0.45));
    cloudBank(ctx, camY * 0.28 + time * 3, 150, farCol, 1.9, 0.85, a * 0.5);
    cloudBank(ctx, camY * 0.44 + time * 6, 175, nearCol, 1.25, 0.7, a * 0.34);
    /* 새 실루엣 */
    ctx.globalAlpha = a * 0.5;
    for (var b = 0; b < 4; b++) {
      var bx = ((time * (11 + b * 3) + b * 49) % (W + 30)) - 15;
      var by = Math.round(H * 0.16 + b * 26 + Math.sin(time * 0.8 + b * 1.7) * 6);
      var flap = (Math.sin(time * 8 + b * 2) > 0) ? 0 : 1;
      rect(ctx, bx, by + flap, 2, 1, 'rgba(70,30,70,0.8)');
      rect(ctx, bx + 2, by, 2, 1, 'rgba(70,30,70,0.8)');
      rect(ctx, bx + 4, by + flap, 2, 1, 'rgba(70,30,70,0.8)');
    }
    ctx.globalAlpha = 1;
  }

  function decorNight(ctx, g, pal, camY, time, a) {
    var par = camY * 0.18;
    var cell = 24;
    var y0 = Math.floor((par - 10) / cell), y1 = Math.floor((par + H + 10) / cell);
    for (var cy = y0; cy <= y1; cy++) {
      for (var cx = 0; cx < 8; cx++) {
        var h1 = hash(cx * 53 + cy * 131 + 11);
        if (h1 > 0.6) continue;
        var h2 = hash(cx * 31 + cy * 77 + 3), h3 = hash(cx * 19 + cy * 41 + 7);
        var sx = Math.round(cx * 24 + h2 * 22);
        var sy = H - (cy * cell + h3 * 22 - par);
        if (sy < -4 || sy > H + 4) continue;
        var tw = 0.5 + 0.5 * Math.sin(time * 2.6 + h1 * 50);
        ctx.globalAlpha = a * 0.8 * (0.3 + 0.6 * tw);
        if (h1 < 0.07) {
          rect(ctx, sx - 1, sy, 3, 1, '#fff8d0'); rect(ctx, sx, sy - 1, 1, 3, '#fff8d0'); rect(ctx, sx, sy, 1, 1, '#ffffff');
        } else {
          rect(ctx, sx, sy, 1, 1, h1 < 0.3 ? '#ffffff' : '#cfd8ff');
        }
      }
    }
    /* 달 */
    var moonX = 38, moonY = H * 0.22 + (camY - 16000) * 0.03;
    if (moonY > -30 && moonY < H + 30) {
      ctx.globalAlpha = a * 0.12;
      disc(ctx, moonX, moonY, 21, '#fff6c8', '#fff6c8');
      ctx.globalAlpha = a * 0.9;
      disc(ctx, moonX, moonY, 14, '#fff6cc', '#f4e4a8');
      rect(ctx, moonX - 6, moonY - 4, 4, 3, '#e8d596');
      rect(ctx, moonX + 3, moonY + 2, 5, 4, '#e8d596');
      rect(ctx, moonX - 2, moonY + 6, 3, 2, '#e8d596');
    }
    /* 별똥별 */
    var ph = time % 7.5;
    if (ph < 0.55) {
      var pr = ph / 0.55;
      var qx = 26 + pr * 96, qy = 34 + pr * 44;
      ctx.globalAlpha = a * (1 - pr);
      for (var t = 0; t < 6; t++) rect(ctx, qx - t * 3, qy - t * 1.4, 2, 1, t < 2 ? '#ffffff' : '#cfd8ff');
    }
    ctx.globalAlpha = 1;
  }

  function drawBackground(ctx, g, pal, camY, time) {
    var grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, css(pal.sky[0]));
    grd.addColorStop(0.55, css(pal.sky[1]));
    grd.addColorStop(1, css(pal.sky[2]));
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    var w = pal.w;
    if (w[0] > 0.01) decorRoom(ctx, g, pal, camY, time, w[0]);
    if (w[1] > 0.01) decorSky(ctx, g, pal, camY, time, w[1]);
    if (w[2] > 0.01) decorSunset(ctx, g, pal, camY, time, w[2]);
    if (w[3] > 0.01) decorNight(ctx, g, pal, camY, time, w[3]);
    ctx.globalAlpha = 1;
  }

  /* ============================== 발판 그리기 ==============================
     모든 발판: 1px 진한 도트 외곽선 + 밝은 상판 하이라이트(2px) + 어두운 아래 그림자 립.
     · room  = 나무 책장 선반 (진한 흑갈색 외곽선 + 크림/허니 상판)
     · sky   = 구름 (진한 청남색 외곽선 + 흰 상판)
     · sunset= 구름 (짙은 자주/갈색 외곽선 + 크림 상판)
     · night = 구름 (짙은 남색 외곽선 + 옅은 발광 테두리)
     · fragile: room = 주황 택배 상자(테이프·균열), 그 밖 = 반투명 보라 위스프(점선 테두리) */
  function drawShelf(ctx, sx, sy, w, pl, pal) {
    var c = pal.plat;
    var line = css(c.outline);

    /* 책장 선반 위 소품: 양 끝에만 작게 (고양이 발자리와 겹치지 않게) */
    var seed = pl.seed * 977;
    var nb = 1 + Math.floor(hash(seed) * 2.2);
    for (var b = 0; b < nb; b++) {
      var bh = 4 + Math.floor(hash(seed + b * 3.1) * 3);
      rect(ctx, sx + 1 + b * 3, sy - bh, 2, bh, BOOK_COLS[Math.floor(hash(seed + b * 7.7) * BOOK_COLS.length)]);
      rect(ctx, sx + 1 + b * 3, sy - 1, 2, 1, 'rgba(0,0,0,0.15)');
    }
    var deco = hash(seed + 5.5);
    if (deco < 0.35) {
      /* 작은 화분 */
      rect(ctx, sx + w - 5, sy - 3, 3, 3, '#c96f4a');
      rect(ctx, sx + w - 6, sy - 6, 5, 3, '#5f9e57');
      rect(ctx, sx + w - 4, sy - 7, 1, 2, '#7fbf72');
    } else if (deco < 0.7) {
      /* 책 한 권 누워있기 */
      rect(ctx, sx + w - 7, sy - 2, 5, 2, BOOK_COLS[Math.floor(hash(seed + 2.2) * BOOK_COLS.length)]);
    }

    /* 1px 진한 외곽선 사각 실루엣 (위 sy-1 ~ 아래 sy+6) */
    rect(ctx, sx, sy - 1, w, 1, line);
    rect(ctx, sx, sy, 1, 7, line);
    rect(ctx, sx + w - 1, sy, 1, 7, line);
    rect(ctx, sx, sy + 6, w, 1, line);
    /* 밝은 크림/허니 상판 2px 하이라이트 */
    rect(ctx, sx + 1, sy, w - 2, 1, css(c.hi));
    rect(ctx, sx + 1, sy + 1, w - 2, 1, css(c.top));
    /* 몸통 */
    rect(ctx, sx + 1, sy + 2, w - 2, 2, css(c.body));
    rect(ctx, sx + 1, sy + 4, w - 2, 1, css(c.shade));
    /* 짙은 아래 그림자 립 */
    rect(ctx, sx + 1, sy + 5, w - 2, 1, css(c.lip));
    /* 나무 결/못 */
    rect(ctx, sx + 5, sy + 2, 1, 2, css(c.shade));
    rect(ctx, sx + w - 6, sy + 2, 1, 2, css(c.shade));

    if (pl.type === 'start') {
      /* 시작 발판: 밝은 상판을 더 밝게 + 양 끝 주황 리본으로 한눈에 구분 */
      rect(ctx, sx + 2, sy, w - 4, 2, '#fffbe6');
      rect(ctx, sx, sy + 2, 2, 4, '#e0654f');
      rect(ctx, sx + w - 2, sy + 2, 2, 4, '#e0654f');
      rect(ctx, sx, sy + 2, 1, 4, line);
      rect(ctx, sx + w - 1, sy + 2, 1, 4, line);
    }

    if (pl.type === 'moving') {
      /* 움직이는 발판 표시: 양쪽 화살표 촉 */
      rect(ctx, sx - 4, sy + 3, 3, 1, line);
      rect(ctx, sx + w + 1, sy + 3, 3, 1, line);
      rect(ctx, sx - 3, sy + 2, 1, 1, line);
      rect(ctx, sx - 3, sy + 4, 1, 1, line);
      rect(ctx, sx + w + 2, sy + 2, 1, 1, line);
      rect(ctx, sx + w + 2, sy + 4, 1, 1, line);
      rect(ctx, sx + 3, sy + 6, 3, 2, line);
      rect(ctx, sx + w - 6, sy + 6, 3, 2, line);
    }
  }

  function drawCloud(ctx, sx, sy, w, pl, pal) {
    var c = pal.plat;
    var line = css(c.outline);
    var nightTheme = pal.i === 3;
    var seed = pl.seed * 977;

    /* 밤 테마: 바깥쪽 옅은 발광 후광 */
    if (nightTheme) {
      ctx.globalAlpha = 0.22;
      rect(ctx, sx + 2, sy - 3, 8, 1, css(c.rim));
      rect(ctx, sx + w - 10, sy - 3, 8, 1, css(c.rim));
      rect(ctx, sx - 1, sy - 1, 1, 9, css(c.rim));
      rect(ctx, sx + w, sy - 1, 1, 9, css(c.rim));
      rect(ctx, sx + 2, sy + 8, w - 4, 1, css(c.rim));
      ctx.globalAlpha = 1;
    }

    /* 1px 진한 외곽선 구름 실루엣: 위 두 봉우리 + 둥근 모서리 */
    rect(ctx, sx + 3, sy - 2, 6, 1, line);
    rect(ctx, sx + w - 9, sy - 2, 6, 1, line);
    rect(ctx, sx + 1, sy - 1, w - 2, 1, line);
    rect(ctx, sx, sy, w, 7, line);            /* sy ~ sy+6 */
    rect(ctx, sx + 1, sy + 7, w - 2, 1, line);

    /* 상단 밝은 하이라이트 (2px) + 봉우리 안쪽 */
    if (nightTheme) {
      rect(ctx, sx + 4, sy - 1, 4, 1, css(c.hi));
      rect(ctx, sx + w - 8, sy - 1, 4, 1, css(c.hi));
    }
    rect(ctx, sx + 1, sy, w - 2, 1, css(c.hi));
    rect(ctx, sx + 1, sy + 1, w - 2, 1, css(c.top));
    /* 몸통 */
    rect(ctx, sx + 1, sy + 2, w - 2, 2, css(c.body));
    /* 하단 볼륨 음영 + 짙은 그림자 립 */
    rect(ctx, sx + 1, sy + 4, w - 2, 1, css(c.shade));
    rect(ctx, sx + 1, sy + 5, w - 2, 1, css(c.lip));
    rect(ctx, sx + 2, sy + 6, w - 4, 1, css(c.lip));

    if (nightTheme) {
      /* 밤: 상판 아래 옅은 발광 테두리 (안쪽 1px) */
      rect(ctx, sx + 1, sy + 1, 1, 5, css(c.rim));
      rect(ctx, sx + w - 2, sy + 1, 1, 5, css(c.rim));
      rect(ctx, sx + 2, sy + 1, w - 4, 1, css(c.rim));
    }

    /* 작은 구름 꼬리 디테일 (일반 발판 구분용) */
    if (seed > 0.5) {
      rect(ctx, sx + 7, sy + 3, 3, 1, css(c.shade));
      rect(ctx, sx + w - 11, sy + 3, 3, 1, css(c.shade));
    }

    if (pl.type === 'moving') {
      /* 움직이는 발판 표시: 양쪽 화살표 촉 */
      rect(ctx, sx - 4, sy + 3, 3, 1, line);
      rect(ctx, sx + w + 1, sy + 3, 3, 1, line);
      rect(ctx, sx - 3, sy + 2, 1, 1, line);
      rect(ctx, sx - 3, sy + 4, 1, 1, line);
      rect(ctx, sx + w + 2, sy + 2, 1, 1, line);
      rect(ctx, sx + w + 2, sy + 4, 1, 1, line);
    }
  }

  function drawBox(ctx, sx, sy, w) {
    /* 부서지는 택배 상자 (방 테마): 주황 + 크림 테이프 + 짙은 균열 + 외곽선 */
    var line = '#4a230f';
    /* 1px 외곽선 */
    rect(ctx, sx, sy - 1, w, 1, line);
    rect(ctx, sx, sy, 1, 7, line);
    rect(ctx, sx + w - 1, sy, 1, 7, line);
    rect(ctx, sx, sy + 6, w, 1, line);
    /* 밝은 상판 하이라이트 (주황 계열) */
    rect(ctx, sx + 1, sy, w - 2, 1, '#ffe4b8');
    rect(ctx, sx + 1, sy + 1, w - 2, 1, '#ffc274');
    /* 본체 주황 */
    rect(ctx, sx + 1, sy + 2, w - 2, 2, '#f29a44');
    rect(ctx, sx + 1, sy + 4, w - 2, 1, '#c96e28');
    rect(ctx, sx + 1, sy + 5, w - 2, 1, '#8a4316');
    /* 가운데 포장 테이프 */
    var mx = sx + Math.round(w / 2) - 3;
    rect(ctx, mx, sy, 6, 2, '#fff3cf');
    rect(ctx, mx, sy + 2, 6, 3, '#f2d89a');
    rect(ctx, mx + 5, sy + 2, 1, 4, '#c39a54');
    rect(ctx, mx + 1, sy + 2, 1, 4, '#fff8e0');
    /* 뚜렷한 지그재그 균열 */
    rect(ctx, sx + 4, sy + 1, 1, 2, '#6e3412');
    rect(ctx, sx + 5, sy + 3, 1, 1, '#6e3412');
    rect(ctx, sx + 6, sy + 4, 1, 2, '#6e3412');
    rect(ctx, sx + w - 6, sy + 2, 1, 2, '#6e3412');
    rect(ctx, sx + w - 7, sy + 4, 1, 1, '#6e3412');
    rect(ctx, sx + w - 8, sy + 5, 1, 1, '#6e3412');
    /* 찢어진 모서리 */
    rect(ctx, sx + 1, sy + 5, 3, 1, '#ffe9c4');
    rect(ctx, sx + w - 4, sy + 1, 3, 1, '#ffe9c4');
  }

  function drawWisp(ctx, sx, sy, w, pal) {
    /* 부서지는 위스프 구름: 반투명 보랏빛 + 보라/하늘 점선 테두리 + 꼬리 */
    var outA = '#7a5ce0';
    var outB = '#46c8ff';
    /* 반투명 몸통 */
    ctx.globalAlpha = 0.5;
    rect(ctx, sx + 3, sy - 1, w - 6, 1, '#f4eeff');
    rect(ctx, sx + 1, sy, w - 2, 2, '#d8ccff');
    rect(ctx, sx + 1, sy + 2, w - 2, 2, '#b7a4f5');
    rect(ctx, sx + 2, sy + 4, w - 4, 1, '#9d84e8');
    ctx.globalAlpha = 0.85;
    /* 위스프 꼬리 (양쪽으로 흐르는 가는 선) */
    rect(ctx, sx - 3, sy + 2, 3, 1, outB);
    rect(ctx, sx - 5, sy + 4, 2, 1, outA);
    rect(ctx, sx + w, sy + 2, 3, 1, outB);
    rect(ctx, sx + w + 3, sy + 4, 2, 1, outA);
    /* 점선 테두리 (보라 ↔ 하늘 번갈아, 2px 칸 + 2px 틈) */
    var dx, dy;
    for (dx = 1; dx < w - 1; dx += 4) {
      var seg = Math.min(2, w - 1 - dx);
      var c1 = (Math.floor((dx - 1) / 4) % 2 === 0) ? outA : outB;
      var c2 = c1 === outA ? outB : outA;
      rect(ctx, sx + dx, sy - 2, seg, 1, c1);
      rect(ctx, sx + dx, sy + 5, seg, 1, c2);
    }
    for (dy = 0; dy < 6; dy += 2) {
      var cs = (dy % 4 === 0) ? outA : outB;
      var cs2 = cs === outA ? outB : outA;
      rect(ctx, sx, sy + dy, 1, 1, cs);
      rect(ctx, sx + w - 1, sy + dy, 1, 1, cs2);
    }
    /* 밝은 반투명 하이라이트 + 작은 구멍 */
    ctx.globalAlpha = 0.9;
    rect(ctx, sx + 4, sy, w - 8, 1, '#ffffff');
    rect(ctx, sx + Math.round(w * 0.3), sy + 2, 2, 1, '#ffffff');
    rect(ctx, sx + Math.round(w * 0.65), sy + 3, 2, 1, '#ffffff');
    ctx.globalAlpha = 1;
  }

  function drawSpring(ctx, cx, sy, anim) {
    var ext = 0;
    if (anim > 0.16) ext = -2;        /* 눌린 상태 */
    else if (anim > 0) ext = 2;       /* 튀어 오른 상태 */
    var base = sy - 2;                /* 플랫폼 윗면 외곽선 바로 위에 앉는다 */
    var pad = base - 7 + ext;
    var line = '#4c1d34';
    /* 코일: 밝은/어두운 줄무늬 + 양옆 짙은 외곽선 */
    for (var ry = pad + 5; ry < base; ry++) {
      rect(ctx, cx - 4, ry, 1, 1, line);
      rect(ctx, cx + 3, ry, 1, 1, line);
      rect(ctx, cx - 3, ry, 6, 1, ((base - ry) % 2 === 0) ? '#eef1ff' : '#7b82aa');
    }
    /* 쿠션 패드: 짙은 외곽선 + 밝은 윗면 + 핑크 몸통 + 진한 밑면 */
    rect(ctx, cx - 6, pad, 12, 1, line);
    rect(ctx, cx - 7, pad + 1, 14, 3, line);
    rect(ctx, cx - 6, pad + 4, 12, 1, line);
    rect(ctx, cx - 6, pad + 1, 12, 1, '#ffe3ea');
    rect(ctx, cx - 6, pad + 2, 12, 1, '#ff7d96');
    rect(ctx, cx - 6, pad + 3, 12, 1, '#c93a62');
  }

  function drawPlatform(ctx, pl, camY, pal) {
    var sx = Math.round(pl.x);
    var sy = Math.round(H - (pl.y - camY));
    if (sy < -24 || sy > H + 24) return;
    var wood = pal.i === 0;
    var w = pl.w;
    if (pl.type === 'fragile') {
      if (wood) drawBox(ctx, sx, sy, w);
      else drawWisp(ctx, sx, sy, w, pal);
    } else if (wood) {
      drawShelf(ctx, sx, sy, w, pl, pal);
    } else {
      drawCloud(ctx, sx, sy, w, pl, pal);
    }
    if (pl.spring) drawSpring(ctx, sx + Math.round(w / 2), sy, pl.springAnim);
  }

  /* ============================== 아이템 / 고양이 / 파티클 ============================== */
  function drawItems(ctx, g, camY, spr) {
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.taken) continue;
      var sy = H - (it.y - camY);
      if (sy < -30 || sy > H + 30) continue;
      var img = spr[it.type];
      var iw = img.width, ih = img.height;
      var bob = Math.round(Math.sin(g.time * 3 + it.bob) * 1.5);
      var px = Math.round(it.x - iw / 2), py = Math.round(sy - ih / 2) + bob;
      ctx.globalAlpha = 0.2 + 0.08 * Math.sin(g.time * 5 + it.bob);
      ctx.fillStyle = it.type === 'fish' ? '#ffd27a' : (it.type === 'churu' ? '#ffa8c0' : '#fff08a');
      ctx.fillRect(px - 2, py - 2, iw + 4, ih + 4);
      ctx.globalAlpha = 1;
      ctx.drawImage(img, px, py);
      /* 반짝임 */
      var tw = Math.sin(g.time * 4 + it.bob * 2);
      if (tw > 0.82) {
        rect(ctx, px - 1, py + 1, 1, 1, '#ffffff');
        rect(ctx, px + iw, py + ih - 2, 1, 1, '#ffffff');
      }
    }
  }

  function drawPlayer(ctx, g, camY, spr) {
    var p = g.player;
    var frame = g.turbo > 0 ? spr.boost : (p.vy > 30 ? spr.jump : (p.vy < -30 ? spr.fall : spr.idle0));
    var w = frame.width, h = frame.height;
    var baseX = Math.round(p.x) - w / 2;
    var footY = Math.round(H - (p.y - camY));
    var dy = footY - h + 1;
    var sx = 1, sy = 1;
    if (p.sqT > 0 && p.sqDur > 0) {
      var e = p.sqT / p.sqDur;
      if (p.sqKind > 0) { sx = 1 + 0.16 * e; sy = 1 - 0.13 * e; }
      else { sx = 1 - 0.08 * e; sy = 1 + 0.11 * e; }
    }
    if (g.turbo > 0) {
      var pulse = 0.5 + 0.5 * Math.sin(g.time * 22);
      ctx.globalAlpha = 0.09 + 0.04 * pulse;
      ctx.fillStyle = '#ffe66b';
      ctx.fillRect(baseX - 7, dy - 5, w + 14, h + 9);
      ctx.globalAlpha = 0.12 + 0.05 * pulse;
      ctx.fillRect(baseX - 3, dy - 2, w + 6, h + 4);
      ctx.globalAlpha = 1;
    }
    for (var k = -1; k <= 1; k++) {
      var ox = baseX + k * W;
      if (ox > W + 2 || ox + w < -2) continue;
      ctx.save();
      ctx.translate(ox + w / 2, footY + 1);
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
      ctx.drawImage(frame, -w / 2, -h);
      ctx.restore();
    }
  }

  function drawParticles(ctx, g, camY) {
    for (var i = 0; i < g.particles.length; i++) {
      var q = g.particles[i];
      var sy = H - (q.y - camY);
      if (sy < -6 || sy > H + 6) continue;
      ctx.globalAlpha = clamp(q.life / (q.max * 0.5), 0, 1);
      ctx.fillStyle = q.col;
      ctx.fillRect(Math.round(q.x), Math.round(sy), q.size, q.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawBitmap(ctx, text, cx, cy, col, shadowCol) {
    var DIG = BJ.DIGITS;
    var total = text.length * 4 - 1;
    var x0 = Math.round(cx - total / 2), y0 = Math.round(cy);
    for (var pass = 0; pass < 2; pass++) {
      var ox = pass === 0 ? 1 : 0, oy = pass === 0 ? 1 : 0;
      ctx.fillStyle = pass === 0 ? shadowCol : col;
      if (pass === 0) ctx.globalAlpha = 0.5;
      for (var i = 0; i < text.length; i++) {
        var gl = DIG[text.charAt(i)];
        if (!gl) continue;
        for (var r = 0; r < 5; r++) {
          for (var c = 0; c < 3; c++) {
            if (gl[r].charAt(c) === '1') ctx.fillRect(x0 + i * 4 + c + ox, y0 + r + oy, 1, 1);
          }
        }
      }
      if (pass === 0) ctx.globalAlpha = 1;
    }
  }

  function drawPopups(ctx, g, camY) {
    for (var i = 0; i < g.popups.length; i++) {
      var q = g.popups[i];
      var t = 1 - q.life / q.max;
      var sy = H - (q.y + t * 26 - camY);
      ctx.globalAlpha = q.life < 0.25 ? q.life / 0.25 : 1;
      drawBitmap(ctx, q.text, q.x, sy, q.col, '#2b1a14');
      ctx.globalAlpha = 1;
    }
  }

  /* ============================== 장면 ============================== */
  function drawWorld(ctx, g, spr) {
    var camY = g.camY;
    var pal = palette(g.maxY / METER);
    ctx.save();
    if (g.shake > 0.2) {
      ctx.translate(Math.round(Math.sin(g.time * 90) * g.shake), Math.round(Math.cos(g.time * 70) * g.shake * 0.6));
    }
    drawBackground(ctx, g, pal, camY, g.time);
    for (var i = 0; i < g.platforms.length; i++) {
      var pl = g.platforms[i];
      if (pl.broken) continue;
      drawPlatform(ctx, pl, camY, pal);
    }
    drawItems(ctx, g, camY, spr);
    drawPlayer(ctx, g, camY, spr);
    drawParticles(ctx, g, camY);
    drawPopups(ctx, g, camY);
    ctx.restore();
  }

  /* 타이틀 화면: 방 안 선반 위에 앉아 깜빡이는 비스킷 + 둥둥 뜬 간식들 */
  var TITLE = { shelfY: 268, catX: 90 };

  function drawTitleScene(ctx, g, spr, time) {
    var pal = palette(0);
    drawBackground(ctx, g, pal, -H * 0.30, time);

    /* 방 바닥 */
    rect(ctx, 0, 300, W, H - 300, '#e9b782');
    rect(ctx, 0, 300, W, 2, '#c98f58');
    rect(ctx, 0, 302, W, 6, '#f3d0a2');

    /* 커다란 책장 선반 (플랫폼과 같은 외곽선 + 밝은 상판 + 그림자 립) */
    var sy = TITLE.shelfY, sx = 12, sw = W - 24;
    var c = pal.plat;
    var lineT = css(c.outline);
    rect(ctx, sx, sy - 1, sw, 1, lineT);
    rect(ctx, sx, sy, 1, 8, lineT);
    rect(ctx, sx + sw - 1, sy, 1, 8, lineT);
    rect(ctx, sx, sy + 7, sw, 1, lineT);
    rect(ctx, sx + 1, sy, sw - 2, 1, css(c.hi));
    rect(ctx, sx + 1, sy + 1, sw - 2, 1, css(c.top));
    rect(ctx, sx + 1, sy + 2, sw - 2, 3, css(c.body));
    rect(ctx, sx + 1, sy + 5, sw - 2, 1, css(c.shade));
    rect(ctx, sx + 1, sy + 6, sw - 2, 1, css(c.lip));
    /* 양 끝 책과 화분 */
    for (var b = 0; b < 4; b++) {
      var bh = 8 + Math.floor(hash(b * 3.1 + 1) * 6);
      rect(ctx, sx + 2 + b * 4, sy - bh, 3, bh, BOOK_COLS[b % BOOK_COLS.length]);
      rect(ctx, sx + 2 + b * 4, sy - bh + 2, 3, 1, 'rgba(255,255,255,0.25)');
    }
    for (b = 0; b < 4; b++) {
      var bh2 = 8 + Math.floor(hash(b * 5.3 + 9) * 6);
      rect(ctx, sx + sw - 5 - b * 4, sy - bh2, 3, bh2, BOOK_COLS[(b + 2) % BOOK_COLS.length]);
      rect(ctx, sx + sw - 5 - b * 4, sy - bh2 + 2, 3, 1, 'rgba(255,255,255,0.25)');
    }
    /* 선반 지지대 */
    rect(ctx, sx + 10, sy + 8, 4, 10, css(c.shade));
    rect(ctx, sx + sw - 14, sy + 8, 4, 10, css(c.shade));
    rect(ctx, sx + 10, sy + 8, 1, 10, lineT);
    rect(ctx, sx + 13, sy + 8, 1, 10, lineT);
    rect(ctx, sx + sw - 14, sy + 8, 1, 10, lineT);
    rect(ctx, sx + sw - 11, sy + 8, 1, 10, lineT);

    /* 둥둥 뜬 간식들 */
    var items = [
      { img: spr.fish, x: 30, y: 232, ph: 0 },
      { img: spr.churu, x: 152, y: 222, ph: 1.7 },
      { img: spr.star, x: 148, y: 178, ph: 3.1 }
    ];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var bob = Math.round(Math.sin(time * 2.6 + it.ph) * 2.5);
      var px = Math.round(it.x - it.img.width / 2), py = Math.round(it.y - it.img.height / 2) + bob;
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(time * 4 + it.ph);
      ctx.fillStyle = '#fff3c0';
      ctx.fillRect(px - 2, py - 2, it.img.width + 4, it.img.height + 4);
      ctx.globalAlpha = 1;
      ctx.drawImage(it.img, px, py);
      var tw = (time * 1.3 + it.ph) % 2.4;
      if (tw < 0.3) {
        rect(ctx, px - 3, py + 2, 1, 1, '#ffffff');
        rect(ctx, px + it.img.width + 1, py + it.img.height - 3, 1, 1, '#ffffff');
      }
    }

    /* 비스킷: 숨쉬듯 아주 살짝 흔들리며 깜빡인다 */
    var blinkPhase = time % 3.4;
    var frame = blinkPhase > 3.26 ? spr.idle1 : spr.idle0;
    var cw = frame.width, ch = frame.height;
    var sway = (Math.sin(time * 1.4) > 0.92) ? 1 : 0;
    ctx.drawImage(frame, Math.round(TITLE.catX - cw / 2) + sway * 0, sy - ch + 1);

    /* 발밑 반짝이 */
    for (var k = 0; k < 5; k++) {
      var pt = (time * 0.5 + k * 0.37) % 1;
      var sx2 = 24 + k * 33, sy2 = 304 - pt * 30;
      ctx.globalAlpha = (1 - pt) * 0.7;
      rect(ctx, sx2, sy2, 1, 1, '#fff6c8');
    }
    ctx.globalAlpha = 1;
  }

  /* ============================== 부트 (DOM) ============================== */
  function $(id) { return document.getElementById(id); }
  function hasClass(el, c) { return !!(el && el.classList && el.classList.contains(c)); }

  function readNum(k) {
    try { var n = parseInt(window.localStorage.getItem(k), 10); return isNaN(n) ? 0 : n; } catch (e) { return 0; }
  }
  function readFlag(k) {
    try { return window.localStorage.getItem(k) === '1'; } catch (e) { return false; }
  }
  function write(k, v) {
    try { window.localStorage.setItem(k, String(v)); if (window.PWASync) window.PWASync.localWrite(k); } catch (e) {}
  }
  function readSession(k) {
    try { return window.sessionStorage.getItem(k); } catch (e) { return null; }
  }
  function writeSession(k, v) {
    try { window.sessionStorage.setItem(k, String(v)); } catch (e) {}
  }
  function fmt(n) {
    var s = String(Math.max(0, Math.floor(n)));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pad5(n) {
    var s = String(Math.max(0, Math.floor(n)));
    while (s.length < 5) s = '0' + s;
    return s;
  }

  function boot() {
    var canvas = $('game');
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    var els = {
      screen: $('screen'),
      hud: $('hud'), title: $('title'), pause: $('pause'), over: $('over'),
      score: $('score'), height: $('height'),
      btnMute: $('btn-mute'), btnPause: $('btn-pause'),
      pickRye: $('pick-rye'), pickYeo: $('pick-yeo'), btnPlay: $('btn-play'),
      bestRye: $('best-rye'), bestYeo: $('best-yeo'), bestAll: $('best-all'),
      btnResume: $('btn-resume'), btnQuit: $('btn-quit'),
      overScore: $('over-score'), overBest: $('over-best'), overMeta: $('over-meta'), newRecord: $('new-record'),
      btnRetry: $('btn-retry'), btnHome: $('btn-home'), probe: $('probe'), back: $('back-link')
    };

    var sprites = { rye: BJ.buildSprites(BJ.ACCENTS.rye), yeo: BJ.buildSprites(BJ.ACCENTS.yeo) };
    var best = { rye: readNum(KEYS.rye), yeo: readNum(KEYS.yeo), all: readNum(KEYS.all) };
    var muted = readFlag(KEYS.muted);

    var g = new Game();
    g.state = 'title';
    g.playerId = readSession('bj_player') === 'yeo' ? 'yeo' : 'rye';
    g.sfx = function (name) { if (BJ.sound && BJ.sound.play) BJ.sound.play(name); };
    if (BJ.sound) BJ.sound.setMuted(muted);

    var last = 0, acc = 0, rafId = 0, dragging = false;

    /* ---------- 레이어 / HUD ---------- */
    function show(el, on) {
      if (!el || !el.classList) return;
      if (on) el.classList.remove('hidden'); else el.classList.add('hidden');
    }
    var lastScoreTxt = '', lastHeightTxt = '';
    function updateHud(force) {
      var s = pad5(g.score);
      if (force || s !== lastScoreTxt) { if (els.score) els.score.textContent = s; lastScoreTxt = s; }
      var h = String(g.meters);
      if (force || h !== lastHeightTxt) { if (els.height) els.height.textContent = h; lastHeightTxt = h; }
    }
    function refreshTitle() {
      if (els.bestRye) els.bestRye.textContent = fmt(best.rye);
      if (els.bestYeo) els.bestYeo.textContent = fmt(best.yeo);
      if (els.bestAll) els.bestAll.textContent = fmt(best.all);
      var isRye = g.playerId === 'rye';
      if (els.pickRye && els.pickRye.classList) els.pickRye.classList.toggle('is-on', isRye);
      if (els.pickYeo && els.pickYeo.classList) els.pickYeo.classList.toggle('is-on', !isRye);
      if (els.screen && els.screen.classList) {
        els.screen.classList.toggle('who-rye', isRye);
        els.screen.classList.toggle('who-yeo', !isRye);
      }
    }
    function refreshMute() {
      if (els.btnMute && els.btnMute.classList) els.btnMute.classList.toggle('is-muted', muted);
      if (els.btnMute && els.btnMute.setAttribute) els.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
    function toTitle() {
      g.state = 'title';
      show(els.hud, false); show(els.pause, false); show(els.over, false); show(els.title, true); show(els.back, true);
      refreshTitle();
    }
    function startGame() {
      if (BJ.sound && BJ.sound.unlock) BJ.sound.unlock();
      g.reset(g.playerId);
      g.state = 'play';
      last = 0; acc = 0; dragging = false;
      show(els.title, false); show(els.pause, false); show(els.over, false); show(els.hud, true); show(els.back, false);
      updateHud(true);
      if (BJ.sound) BJ.sound.play('click');
    }
    function pauseGame() {
      if (g.state !== 'play') return;
      g.state = 'paused';
      show(els.pause, true); show(els.back, true);
      if (BJ.sound) BJ.sound.play('pause');
    }
    function resumeGame() {
      if (g.state !== 'paused') return;
      g.state = 'play';
      last = 0; acc = 0; dragging = false;
      show(els.pause, false); show(els.back, false);
      if (BJ.sound) BJ.sound.play('click');
    }

    /* 가족 동기화: 다른 기기에서 기록·음소거가 바뀌어 들어오면 타이틀 화면에 반영 */
    function refreshFromStorage() {
      best.rye = readNum(KEYS.rye);
      best.yeo = readNum(KEYS.yeo);
      best.all = readNum(KEYS.all);
      muted = readFlag(KEYS.muted);
      if (BJ.sound) BJ.sound.setMuted(muted);
      refreshTitle();
      refreshMute();
    }
    if (window.addEventListener) window.addEventListener('pwasync:changed', refreshFromStorage);

    g.onGameOver = function (game) {
      var id = game.playerId, s = game.score;
      var record = s > best[id] && s > 0;
      if (s > best[id]) { best[id] = s; write(KEYS[id], s); }
      if (s > best.all) { best.all = s; write(KEYS.all, s); }
      if (els.overScore) els.overScore.textContent = fmt(s);
      if (els.overBest) els.overBest.textContent = fmt(best[id]);
      if (els.overMeta) els.overMeta.textContent = '높이 ' + game.meters + 'm · ' + NAMES[id] + (record ? '' : '');
      show(els.newRecord, record);
      if (record) { game.confetti(); game.sfx('record'); }
      show(els.over, true);
      show(els.back, true);
      updateHud(true);
    };

    /* ---------- 버튼 ---------- */
    function on(el, ev, fn) { if (el && el.addEventListener) el.addEventListener(ev, fn); }

    on(els.pickRye, 'click', function () {
      if (g.state !== 'title') return;
      g.playerId = 'rye'; writeSession('bj_player', 'rye'); refreshTitle();
      if (BJ.sound) { BJ.sound.unlock(); BJ.sound.play('select'); }
    });
    on(els.pickYeo, 'click', function () {
      if (g.state !== 'title') return;
      g.playerId = 'yeo'; writeSession('bj_player', 'yeo'); refreshTitle();
      if (BJ.sound) { BJ.sound.unlock(); BJ.sound.play('select'); }
    });
    on(els.btnPlay, 'click', function () { startGame(); });
    on(els.btnPause, 'click', function () { pauseGame(); });
    on(els.btnResume, 'click', function () { resumeGame(); });
    on(els.btnQuit, 'click', function () { if (BJ.sound) BJ.sound.play('click'); toTitle(); });
    on(els.btnRetry, 'click', function () { startGame(); });
    on(els.btnHome, 'click', function () { if (BJ.sound) BJ.sound.play('click'); toTitle(); });
    on(els.btnMute, 'click', function () {
      muted = !muted;
      if (BJ.sound) { BJ.sound.setMuted(muted); BJ.sound.unlock(); }
      write(KEYS.muted, muted ? '1' : '0');
      refreshMute();
      if (BJ.sound) BJ.sound.play('click');
    });

    /* ---------- 입력: 캔버스 드래그(어디서나 좌우로) + 키보드 ---------- */
    function pointerLogicalX(ev) {
      var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!r || !r.width) return clamp(ev.clientX / (window.innerWidth || 1) * W, 0, W);
      return clamp((ev.clientX - r.left) / r.width * W, 0, W);
    }
    on(canvas, 'pointerdown', function (ev) {
      if (g.state !== 'play') return;
      if (BJ.sound && BJ.sound.unlock) BJ.sound.unlock();
      g.inputMode = 'pointer';
      g.targetX = pointerLogicalX(ev);
      dragging = true;
      if (canvas.setPointerCapture && ev.pointerId != null) { try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} }
      if (ev.preventDefault) ev.preventDefault();
    });
    on(canvas, 'pointermove', function (ev) {
      if (!dragging || g.state !== 'play') return;
      g.targetX = pointerLogicalX(ev);
      if (ev.preventDefault) ev.preventDefault();
    });
    function endDrag() { if (dragging) dragging = false; }
    on(canvas, 'pointerup', endDrag);
    on(canvas, 'pointercancel', endDrag);
    on(canvas, 'lostpointercapture', endDrag);

    on(window, 'keydown', function (ev) {
      var k = ev.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { g.keyDir = -1; g.inputMode = 'keys'; if (ev.preventDefault) ev.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { g.keyDir = 1; g.inputMode = 'keys'; if (ev.preventDefault) ev.preventDefault(); }
      else if (k === ' ' || k === 'Enter') {
        if (g.state === 'title' || g.state === 'over') startGame();
        else if (g.state === 'paused') resumeGame();
        if (ev.preventDefault) ev.preventDefault();
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (g.state === 'play') pauseGame(); else if (g.state === 'paused') resumeGame();
      }
    });
    on(window, 'keyup', function (ev) {
      var k = ev.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { if (g.keyDir < 0) g.keyDir = 0; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { if (g.keyDir > 0) g.keyDir = 0; }
    });
    on(document, 'visibilitychange', function () {
      if (document.hidden && g.state === 'play') pauseGame();
    });

    /* ---------- 화면 맞춤 ---------- */
    function fit() {
      var root = document.documentElement;
      var ins = { t: 0, r: 0, b: 0, l: 0 };
      if (els.probe && window.getComputedStyle) {
        try {
          var cs = window.getComputedStyle(els.probe);
          ins.t = parseFloat(cs.paddingTop) || 0;
          ins.r = parseFloat(cs.paddingRight) || 0;
          ins.b = parseFloat(cs.paddingBottom) || 0;
          ins.l = parseFloat(cs.paddingLeft) || 0;
        } catch (e) {}
      }
      var vw = window.innerWidth || 390, vh = window.innerHeight || 844;
      var narrow = vw < 560;
      var padX = narrow ? 0 : 36, padY = narrow ? 0 : 46;
      var availW = Math.max(120, vw - ins.l - ins.r - padX * 2);
      var availH = Math.max(200, vh - ins.t - ins.b - padY * 2);
      var scale = Math.min(availW / W, availH / H);
      if (scale > 4) scale = 4;
      if (!(scale > 0)) scale = 1;
      var sw = Math.round(W * scale), sh = Math.round(H * scale);
      if (root && root.style) {
        root.style.setProperty('--u', String(Math.round(scale * 10000) / 10000));
        root.style.setProperty('--sw', sw + 'px');
        root.style.setProperty('--sh', sh + 'px');
      }
      if (root && root.classList) root.classList.toggle('narrow', narrow);
    }
    on(window, 'resize', fit);
    on(window, 'orientationchange', fit);

    /* ---------- 메인 루프 ---------- */
    function render() {
      var spr = sprites[g.playerId] || sprites.rye;
      ctx.imageSmoothingEnabled = false;
      if (g.state === 'title') drawTitleScene(ctx, g, spr, g.time);
      else drawWorld(ctx, g, spr);
    }

    function frame(ts) {
      rafId = window.requestAnimationFrame(frame);
      if (!last) last = ts;
      var dt = (ts - last) / 1000;
      last = ts;
      if (dt < 0) dt = 0;
      if (dt > 0.1) dt = 0.1;
      if (g.state === 'play') {
        acc += dt;
        var n = 0;
        while (acc >= STEP && n < 14) {
          g.step(STEP);
          acc -= STEP; n++;
          if (g.state !== 'play') { acc = 0; break; }
        }
        if (acc > STEP) acc = 0;
        updateHud(false);
      } else if (g.state !== 'paused') {
        g.tickIdle(dt);
      }
      render();
    }

    refreshTitle();
    refreshMute();
    show(els.hud, false); show(els.pause, false); show(els.over, false); show(els.title, true); show(els.back, true);
    fit();
    rafId = window.requestAnimationFrame(frame);

    /* 테스트/디버그용 핸들 (앱 동작에는 영향 없음) */
    BJ._app = { g: g, best: best, sprites: sprites, fit: fit, frame: frame, startGame: startGame, pauseGame: pauseGame,
                resumeGame: resumeGame, toTitle: toTitle, refreshTitle: refreshTitle, els: els, getMuted: function () { return muted; } };
  }

  BJ.Game = Game;
  BJ.palette = palette;
  BJ.THEMES = THEMES;
  BJ.consts = { W: W, H: H, METER: METER, GRAVITY: GRAVITY, JUMP_V: JUMP_V, SPRING_V: SPRING_V, CHURU_V: CHURU_V,
                JUMP_H: JUMP_H, CAM_LINE: CAM_LINE, HALF_W: HALF_W, STEP: STEP, KEYS: KEYS };
  BJ.drawTitleScene = drawTitleScene;
  BJ.drawWorld = drawWorld;

  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('game')) boot();
})();
