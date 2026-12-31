/* ============================================================
   🐱 비스킷 테트리스 — 순수 게임 규칙 코어 (core.js)
   ------------------------------------------------------------
   · DOM·소리·화면에 의존하지 않는 테트리스 규칙 전체.
     (브라우저에서는 window.BTCore, Node 테스트에서는 module.exports)
   · 10×20 보드, 7종 테트로미노, 7-bag 랜덤(연속 중복 방지),
     SRS 회전 + 벽 킥(월 킥), 고스트, 홀드(턴당 1회),
     줄 클리어 점수·콤보·레벨·낙하 속도, 게임오버 판정.
   · 화면/소리는 onEvent(type, data) 로 알린다:
     spawn, move, rotate, softdrop, harddrop, lock, hold,
     clear, levelup, over
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLS = 10, ROWS = 20;
  var TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  var BOX = { I: 4, O: 2, T: 3, S: 3, Z: 3, J: 3, L: 3 };

  /* SRS 기본(스폰) 모양 — 박스 좌상단 기준 [x, y] */
  var SPAWN = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]],
    O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]]
  };

  function rotCW(cells, n) {
    return cells.map(function (c) { return [n - 1 - c[1], c[0]]; });
  }

  /* 4개 회전 상태 (0=스폰, 1=시계, 2=180, 3=반시계) */
  var SHAPES = {};
  TYPES.forEach(function (t) {
    var n = BOX[t];
    var states = [SPAWN[t].map(function (c) { return c.slice(); })];
    for (var i = 1; i < 4; i++) states.push(rotCW(states[i - 1], n));
    SHAPES[t] = states;
  });

  /* SRS 월 킥 표 — [dx, dyUp] (dyUp 은 위쪽이 +, 화면 y = y - dyUp) */
  var KICKS_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]]
  };
  var KICKS_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]]
  };

  function kicksFor(type, from, to) {
    if (type === 'O') return [[0, 0]];
    var key = from + '>' + to;
    var table = type === 'I' ? KICKS_I : KICKS_JLSTZ;
    return table[key] || [[0, 0]];
  }

  var LOCK_DELAY = 500;       /* 바닥에 닿은 뒤 굳기까지 (ms) */
  var MAX_LOCK_RESETS = 15;   /* 이동·회전으로 굳기 지연을 되돌릴 수 있는 횟수 */
  var CLEAR_MS = 280;         /* 줄 지우기 반짝임 시간 (ms) */
  var SOFT_DROP_MS = 45;      /* 소프트 드롭 한 칸 간격 (ms) */
  var LINES_PER_LEVEL = 10;

  /* 레벨별 낙하 간격 (ms) — 레벨 1: 1000ms, 매 레벨 ×0.82, 최소 70ms */
  function gravityMs(level) {
    var lv = Math.max(1, level | 0);
    return Math.max(70, Math.round(1000 * Math.pow(0.82, lv - 1)));
  }

  /* 점수: 1줄 100 · 2줄 300 · 3줄 500 · 4줄 800 (× 레벨)
     + 4줄 비스킷 보너스 300×레벨, + 연쇄 콤보 50×(콤보-1)×레벨 */
  var LINE_POINTS = [0, 100, 300, 500, 800];
  function clearScore(lines, level, comboCount) {
    var base = (LINE_POINTS[lines] || 0) * level;
    var tetrisBonus = lines === 4 ? 300 * level : 0;
    var comboBonus = comboCount >= 2 ? 50 * (comboCount - 1) * level : 0;
    return { base: base, tetrisBonus: tetrisBonus, comboBonus: comboBonus, gain: base + tetrisBonus + comboBonus };
  }

  /* ============================== 게임 상태 ============================== */
  function Tetris(opts) {
    opts = opts || {};
    this.rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    this.onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : null;
    this.reset();
  }

  Tetris.prototype.emit = function (type, data) {
    if (this.onEvent) { try { this.onEvent(type, data || {}); } catch (e) {} }
  };

  Tetris.prototype.reset = function () {
    this.board = [];
    for (var r = 0; r < ROWS; r++) this.board.push(new Array(COLS).fill(null));
    this.queue = [];
    this._lastBagEnd = null;
    this._fillQueue();
    this.cur = null;
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;          /* 연속으로 줄을 지운 횟수 (콤보 표시 = combo - 1) */
    this.state = 'ready';    /* ready | playing | over */
    this.dropAccum = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.clearing = null;
    this.softDropping = false;
    this.pieces = 0;
    this._spawnNext();
  };

  Tetris.prototype.start = function () {
    this.state = 'playing';
    if (this.cur) this.emit('spawn', { type: this.cur.type });
    return this;
  };

  /* ---------- 7-bag 랜덤 ---------- */
  Tetris.prototype._makeBag = function () {
    var bag = TYPES.slice();
    for (var i = bag.length - 1; i > 0; i--) {
      var j = Math.floor(this.rng() * (i + 1));
      var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
    }
    /* 앞 가방의 마지막 조각과 새 가방의 첫 조각이 겹치지 않게 */
    if (this._lastBagEnd && bag[0] === this._lastBagEnd) {
      var k = 1 + Math.floor(this.rng() * (bag.length - 1));
      var t = bag[0]; bag[0] = bag[k]; bag[k] = t;
    }
    this._lastBagEnd = bag[bag.length - 1];
    return bag;
  };

  Tetris.prototype._fillQueue = function () {
    while (this.queue.length < 6) {
      var bag = this._makeBag();
      for (var i = 0; i < bag.length; i++) this.queue.push(bag[i]);
    }
  };

  Tetris.prototype.nextPreview = function (n) {
    var out = [];
    for (var i = 0; i < (n || 3); i++) out.push(this.queue[i] || null);
    return out;
  };

  /* ---------- 조각 배치 ---------- */
  Tetris.prototype.fits = function (type, rot, px, py) {
    var cells = SHAPES[type][rot];
    for (var i = 0; i < cells.length; i++) {
      var x = px + cells[i][0], y = py + cells[i][1];
      if (x < 0 || x >= COLS || y >= ROWS) return false;
      if (y >= 0 && this.board[y][x]) return false;
    }
    return true;
  };

  Tetris.prototype.cells = function (piece) {
    if (!piece) return [];
    var out = [], cs = SHAPES[piece.type][piece.rot];
    for (var i = 0; i < cs.length; i++) out.push([piece.x + cs[i][0], piece.y + cs[i][1]]);
    return out;
  };

  Tetris.prototype._spawn = function (type) {
    var x = type === 'O' ? 4 : 3;
    var y = 0;
    this.cur = { type: type, rot: 0, x: x, y: y };
    this.dropAccum = 0; this.lockTimer = 0; this.lockResets = 0;
    this.pieces++;
    if (!this.fits(type, 0, x, y)) {
      this.cur = null;
      this.state = 'over';
      this.emit('over', { score: this.score, lines: this.lines, level: this.level });
      return false;
    }
    if (this.state === 'playing') this.emit('spawn', { type: type });
    return true;
  };

  Tetris.prototype._spawnNext = function () {
    this._fillQueue();
    var type = this.queue.shift();
    this._fillQueue();
    return this._spawn(type);
  };

  /* ---------- 고스트 ---------- */
  Tetris.prototype.ghostY = function () {
    if (!this.cur) return 0;
    var y = this.cur.y;
    while (this.fits(this.cur.type, this.cur.rot, this.cur.x, y + 1)) y++;
    return y;
  };

  /* ---------- 이동 · 회전 ---------- */
  Tetris.prototype._isGrounded = function () {
    return !!this.cur && !this.fits(this.cur.type, this.cur.rot, this.cur.x, this.cur.y + 1);
  };

  Tetris.prototype._touchLock = function () {
    if (this._isGrounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  };

  Tetris.prototype.move = function (dx) {
    if (this.state !== 'playing' || !this.cur || this.clearing) return false;
    if (this.fits(this.cur.type, this.cur.rot, this.cur.x + dx, this.cur.y)) {
      this.cur.x += dx;
      this._touchLock();
      this.emit('move', { dx: dx });
      return true;
    }
    return false;
  };

  Tetris.prototype.rotate = function (dir) {
    if (this.state !== 'playing' || !this.cur || this.clearing) return false;
    dir = dir < 0 ? -1 : 1;
    var from = this.cur.rot;
    var to = (from + (dir > 0 ? 1 : 3)) % 4;
    var kicks = kicksFor(this.cur.type, from, to);
    for (var i = 0; i < kicks.length; i++) {
      var nx = this.cur.x + kicks[i][0];
      var ny = this.cur.y - kicks[i][1];
      if (this.fits(this.cur.type, to, nx, ny)) {
        this.cur.rot = to;
        this.cur.x = nx;
        this.cur.y = ny;
        this._touchLock();
        this.emit('rotate', { dir: dir, kick: kicks[i].slice() });
        return true;
      }
    }
    return false;
  };

  Tetris.prototype.stepDown = function () {
    if (this.state !== 'playing' || !this.cur || this.clearing) return false;
    if (this.fits(this.cur.type, this.cur.rot, this.cur.x, this.cur.y + 1)) {
      this.cur.y++;
      this.score += 1;
      this.dropAccum = 0;
      this.lockTimer = 0;
      this.emit('softdrop', {});
      return true;
    }
    return false;
  };

  Tetris.prototype.hardDrop = function () {
    if (this.state !== 'playing' || !this.cur || this.clearing) return false;
    var dist = 0, y = this.cur.y;
    while (this.fits(this.cur.type, this.cur.rot, this.cur.x, y + 1)) { y++; dist++; }
    this.cur.y = y;
    if (dist) this.score += dist * 2;
    this.emit('harddrop', { dist: dist, type: this.cur.type });
    this._lock();
    return true;
  };

  Tetris.prototype.holdPiece = function () {
    if (this.state !== 'playing' || !this.cur || this.clearing || !this.canHold) return false;
    var curType = this.cur.type;
    if (this.hold == null) {
      this.hold = curType;
      this.canHold = false;
      this._spawnNext();
    } else {
      var swap = this.hold;
      this.hold = curType;
      this.canHold = false;
      this._spawn(swap);
    }
    this.emit('hold', { hold: this.hold, type: curType });
    return true;
  };

  /* ---------- 고정 · 줄 클리어 ---------- */
  Tetris.prototype._lock = function () {
    if (!this.cur) return;
    var cells = this.cells(this.cur), type = this.cur.type;
    for (var i = 0; i < cells.length; i++) {
      var x = cells[i][0], y = cells[i][1];
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) this.board[y][x] = type;
    }
    this.cur = null;
    this.canHold = true;
    this.emit('lock', { type: type, cells: cells });

    var rows = [];
    for (var r = 0; r < ROWS; r++) {
      var full = true;
      for (var c = 0; c < COLS; c++) { if (!this.board[r][c]) { full = false; break; } }
      if (full) rows.push(r);
    }

    if (rows.length) {
      this.combo++;
      var sc = clearScore(rows.length, this.level, this.combo);
      this.score += sc.gain;
      this.lines += rows.length;
      var oldLevel = this.level;
      this.level = Math.floor(this.lines / LINES_PER_LEVEL) + 1;
      this.clearing = { rows: rows, t: 0, dur: CLEAR_MS };
      this.emit('clear', {
        lines: rows.length,
        rows: rows,
        base: sc.base,
        tetrisBonus: sc.tetrisBonus,
        comboBonus: sc.comboBonus,
        gain: sc.gain,
        combo: this.combo,
        tetris: rows.length === 4,
        level: this.level,
        levelUp: this.level > oldLevel,
        score: this.score,
        linesTotal: this.lines
      });
      if (this.level > oldLevel) this.emit('levelup', { level: this.level });
    } else {
      this.combo = 0;
      this._spawnNext();
    }
  };

  Tetris.prototype._finishClear = function () {
    var rows = this.clearing.rows;
    this.clearing = null;
    for (var i = rows.length - 1; i >= 0; i--) this.board.splice(rows[i], 1);
    for (var j = 0; j < rows.length; j++) this.board.unshift(new Array(COLS).fill(null));
    if (this.state === 'playing') this._spawnNext();
  };

  /* ---------- 시간 진행 ---------- */
  Tetris.prototype.tick = function (dt) {
    if (dt > 200) dt = 200;
    if (dt < 0) dt = 0;

    if (this.clearing) {
      this.clearing.t += dt;
      if (this.clearing.t >= this.clearing.dur) this._finishClear();
      return;
    }
    if (this.state !== 'playing' || !this.cur) return;

    var g = gravityMs(this.level);
    var interval = this.softDropping ? Math.min(SOFT_DROP_MS, g) : g;
    this.dropAccum += dt;
    var guard = 0;
    while (this.dropAccum >= interval && guard++ < 40) {
      if (this.fits(this.cur.type, this.cur.rot, this.cur.x, this.cur.y + 1)) {
        this.dropAccum -= interval;
        this.cur.y++;
        if (this.softDropping) { this.score += 1; this.emit('softdrop', {}); }
      } else {
        this.dropAccum = 0;
        break;
      }
    }
    if (this.dropAccum > interval) this.dropAccum = interval;

    if (this._isGrounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) {
        this.lockTimer = 0;
        this.dropAccum = 0;
        this._lock();
      }
    } else {
      this.lockTimer = 0;
    }
  };

  return {
    COLS: COLS, ROWS: ROWS, TYPES: TYPES, BOX: BOX, SHAPES: SHAPES,
    KICKS_I: KICKS_I, KICKS_JLSTZ: KICKS_JLSTZ,
    LOCK_DELAY: LOCK_DELAY, MAX_LOCK_RESETS: MAX_LOCK_RESETS,
    CLEAR_MS: CLEAR_MS, SOFT_DROP_MS: SOFT_DROP_MS, LINES_PER_LEVEL: LINES_PER_LEVEL,
    gravityMs: gravityMs, clearScore: clearScore, kicksFor: kicksFor,
    Tetris: Tetris
  };
});
