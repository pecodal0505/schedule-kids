/* ============================================================
   🐱 비스킷 테트리스 — 도트 스프라이트 (sprites.js)
   ------------------------------------------------------------
   · 고양이 간식 테마 블록 7종 (12×12 픽셀 칸):
       I 츄르/연어 스틱(코랄 핑크) · O 참치캔/쿠키(골드 옐로우)
       T 발바닥 젤리(라벤더 퍼플) · S 캣닢 잎사귀(민트 그린)
       Z 실뭉치(오렌지) · J 생선뼈(스카이 블루) · L 고양이 방울(웜 앰버)
   · 비스킷 도트 고양이 (비스킷 점프와 같은 32×26 픽셀 고양이 —
     갈색·검정 태비 + 주황 패치, 흰 턱시도 앞가슴, 흰 양말,
     연두빛 노란 눈, 플레이어 색 목걸이)
   · 캔버스는 devicePixelRatio 에 맞춰 정수배(S)로 미리 그려 둔다.
   ============================================================ */
(function (root) {
  'use strict';
  var BT = root.BTSprites = root.BTSprites || {};

  BT.TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  BT.PALETTE = {
    I: { base: '#FF5C7A', hi: '#FF9FB4', shade: '#C22F52', line: '#5C0F22', icon: '#FFF4EE', ink: '#7A1830', name: '츄르 스틱' },
    O: { base: '#FFD23F', hi: '#FFEE9A', shade: '#D09800', line: '#5C3A00', icon: '#FFFBE8', ink: '#7A5200', name: '참치캔' },
    T: { base: '#A26BF5', hi: '#C9A9FF', shade: '#6C3DC6', line: '#2A125E', icon: '#FFE3F0', ink: '#4A238F', name: '발바닥 젤리' },
    S: { base: '#2FD48A', hi: '#8BF1C0', shade: '#10985E', line: '#073D27', icon: '#F0FFF7', ink: '#0C5C3B', name: '캣닢' },
    Z: { base: '#FF7A2F', hi: '#FFB57F', shade: '#C64908', line: '#5C2000', icon: '#FFF1DE', ink: '#7A3300', name: '실뭉치' },
    J: { base: '#38A8F0', hi: '#96D5FF', shade: '#0E6EB5', line: '#063259', icon: '#F2FBFF', ink: '#0A4C7E', name: '생선뼈' },
    L: { base: '#E8A317', hi: '#FFD36B', shade: '#A36700', line: '#4B2C00', icon: '#FFF6D2', ink: '#6B4400', name: '방울' }
  };

  /* 칸 가운데 6×6 아이콘 (행 3~8, 열 3~8). w=밝은 아이콘색, k=진한 아이콘색, .=그대로 */
  var ICONS = {
    I: [ /* 츄르/연어 스틱 */
      '....ww',
      '...wwk',
      '..wwk.',
      '.wwk..',
      'wwk...',
      'wk....'
    ],
    O: [ /* 참치캔 뚜껑 */
      '.wwww.',
      'wkkkkw',
      'wkwwkw',
      'wkwwkw',
      'wkkkkw',
      '.wwww.'
    ],
    T: [ /* 발바닥 */
      'w.w.w.',
      'w.w.w.',
      '......',
      '.wwww.',
      'wwwwww',
      '.wwww.'
    ],
    S: [ /* 캣닢 잎사귀 */
      '.....w',
      '...www',
      '..wwkw',
      '.wwkww',
      '.wkww.',
      'wkw...'
    ],
    Z: [ /* 실뭉치 */
      '.wwww.',
      'wkwwkw',
      'wwkkww',
      'wwkkww',
      'wkwwkw',
      '.wwww.'
    ],
    J: [ /* 생선뼈 */
      'w.w.w.',
      'wwwwww',
      'w.w.w.',
      '.w.w..',
      '..w...',
      '......'
    ],
    L: [ /* 고양이 방울 */
      '..ww..',
      '.wwww.',
      '.wwww.',
      'wwwwww',
      'wwwwww',
      '..kk..'
    ]
  };

  /* 12×12 칸 그림: 1px 외곽선(o) + 위·왼 하이라이트(h) + 아래·오른 그림자(s) */
  function buildGrid(type) {
    var g = [];
    var r, c;
    for (r = 0; r < 12; r++) {
      g.push([]);
      for (c = 0; c < 12; c++) g[r].push('b');
    }
    for (c = 0; c < 12; c++) { g[0][c] = 'o'; g[11][c] = 'o'; }
    for (r = 0; r < 12; r++) { g[r][0] = 'o'; g[r][11] = 'o'; }
    g[0][0] = g[0][11] = g[11][0] = g[11][11] = null;  /* 둥근 모서리(투명) */
    for (c = 1; c <= 10; c++) { g[1][c] = 'h'; g[10][c] = 's'; }
    for (r = 1; r <= 10; r++) { g[r][1] = 'h'; g[r][10] = 's'; }
    g[1][10] = 'h';
    g[10][1] = 's';

    var icon = ICONS[type] || [];
    for (r = 0; r < 6; r++) {
      for (c = 0; c < 6; c++) {
        var ch = icon[r] && icon[r][c];
        if (ch === 'w') g[3 + r][3 + c] = 'w';
        else if (ch === 'k') g[3 + r][3 + c] = 'k';
      }
    }
    return g;
  }

  var GRIDS = {};
  BT.TYPES.forEach(function (t) { GRIDS[t] = buildGrid(t); });

  function charColor(p, ch) {
    if (ch === 'o') return p.line;
    if (ch === 'h') return p.hi;
    if (ch === 's') return p.shade;
    if (ch === 'w') return p.icon;
    if (ch === 'k') return p.ink;
    return p.base;
  }

  function hexToRgba(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* 칸 하나를 12*S 픽셀 캔버스로 그린다. ghost=true 면 반투명 + 점선 테두리 */
  function makeCell(type, S, ghost) {
    var p = BT.PALETTE[type];
    var grid = GRIDS[type];
    var cv = document.createElement('canvas');
    cv.width = 12 * S; cv.height = 12 * S;
    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    if (!ghost) {
      for (var r = 0; r < 12; r++) {
        for (var c = 0; c < 12; c++) {
          var ch = grid[r][c];
          if (!ch) continue;
          ctx.fillStyle = charColor(p, ch);
          ctx.fillRect(c * S, r * S, S, S);
        }
      }
      return cv;
    }

    /* 고스트: 칸 안쪽 반투명 채움 + 점선 외곽 */
    ctx.fillStyle = hexToRgba(p.base, 0.2);
    ctx.fillRect(2 * S, 2 * S, 8 * S, 8 * S);
    ctx.fillStyle = hexToRgba(p.hi, 0.78);
    for (var i = 1; i <= 10; i += 2) {
      ctx.fillRect(i * S, 0, S, S);
      ctx.fillRect(i * S, 11 * S, S, S);
      ctx.fillRect(0, i * S, S, S);
      ctx.fillRect(11 * S, i * S, S, S);
    }
    /* 모서리 점 */
    ctx.fillStyle = hexToRgba(p.hi, 0.78);
    ctx.fillRect(2 * S, 2 * S, S, S);
    ctx.fillRect(9 * S, 2 * S, S, S);
    ctx.fillRect(2 * S, 9 * S, S, S);
    ctx.fillRect(9 * S, 9 * S, S, S);
    return cv;
  }

  /* S(픽셀 배율)에 맞춘 블록·고스트 캔버스 묶음. S 가 바뀌면 다시 만든다. */
  BT.makeBlockSet = function (S) {
    var blocks = {}, ghosts = {};
    BT.TYPES.forEach(function (t) {
      blocks[t] = makeCell(t, S, false);
      ghosts[t] = makeCell(t, S, true);
    });
    return { S: S, blocks: blocks, ghosts: ghosts };
  };

  /* ============================== 비스킷 고양이 ============================== */
  /* 32×26 — 비스킷 점프의 idle0/idle1 과 같은 도트 고양이 */
  BT.CAT = {
    w: 32, h: 26,
    idle0: [
      '..........KK........KK..........',
      '.........KddK......KddK.........',
      '........KdppdK....KdppdK........',
      '.......KdpppdK....KdpppdK.......',
      '......KdpppddddddddddpppdK......',
      '.....KdppbdbdbddddbdbdbppdK.....',
      '....KdbbbbdbdbbddbbdbdbbbbdK....',
      '....KdbbggdbdbbddbbdbdggbbdK....',
      '....KdbKKKKKdbbbbbbdKKKKKbdK....',
      '....KdbeeKehdbbbbbbdheKeebdK....',
      '....KdbeeKeedbbddbbdeeKeebdK....',
      '..wwKbgggggbbbbbbbbbbgggggbKww..',
      'w...KoogggbwwwnnnnwwwbgggooK...w',
      '..w.KdoggbwwwwwmmwwwwwbggodK.w..',
      '.....KdogbwwwwmwwmwwwwbgodK.KKK.',
      '......KdbdwwwwwwwwwwwwdbdK.KdbK.',
      '.......KbdbccccyyccccbdbK..KbdbK',
      '.......KdbdwwwwwwwwwwdbdK...KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KbdK',
      '.....KdbdbdswwwwwwwwsdbdbdK.KdbK',
      '.....KdbdbdKKKKKKKKKKdbdbdK.KbdK',
      '.....KdbdbdKwwwKKwwwKdbdbdKKdbdK',
      '.....KdbdbdKwwsKKswwKdbdbdKbdbdK',
      '......KKKKKKwswKKwswKKKKKKKdbdK.'
    ],
    idle1: [
      '..........KK........KK..........',
      '.........KddK......KddK.........',
      '........KdppdK....KdppdK........',
      '.......KdpppdK....KdpppdK.......',
      '......KdpppddddddddddpppdK......',
      '.....KdppbdbdbddddbdbdbppdK.....',
      '....KdbbbbdbdbbddbbdbdbbbbdK....',
      '....KdbbggdbdbbddbbdbdggbbdK....',
      '....KdbbbbbbdbbbbbbdbbbbbbdK....',
      '....KdbddddddbbbbbbddddddbdK....',
      '....KdbbbbbbdbbddbbdbbbbbbdK....',
      '..wwKbgggggbbbbbbbbbbgggggbKww..',
      'w...KoogggbwwwnnnnwwwbgggooK...w',
      '..w.KdoggbwwwwwmmwwwwwbggodK.w..',
      '.....KdogbwwwwmwwmwwwwbgodK.KKK.',
      '......KdbdwwwwwwwwwwwwdbdK.KdbK.',
      '.......KbdbccccyyccccbdbK..KbdbK',
      '.......KdbdwwwwwwwwwwdbdK...KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KbdK',
      '.....KdbdbdswwwwwwwwsdbdbdK.KdbK',
      '.....KdbdbdKKKKKKKKKKdbdbdK.KbdK',
      '.....KdbdbdKwwwKKwwwKdbdbdKKdbdK',
      '.....KdbdbdKwwsKKswwKdbdbdKbdbdK',
      '......KKKKKKwswKKwswKKKKKKKdbdK.'
    ]
  };

  BT.CAT_COLORS = {
    K: '#2b1a14', d: '#5a3820', b: '#8d5e36', l: '#b17e4d', o: '#d97b2f', g: '#ee9f4e',
    w: '#fffaf0', s: '#e2d4bf', e: '#d3dd5e', h: '#f7f5b0', p: '#e9a48c', n: '#8c4436',
    m: '#3a251c', y: '#ffd76a', c: '#ff6b81'
  };

  /* 고양이 프레임(idle0/idle1)을 32*S × 26*S 캔버스로 미리 그린다 */
  BT.makeCatSet = function (S, collar) {
    var out = {};
    var colors = {};
    for (var k in BT.CAT_COLORS) colors[k] = BT.CAT_COLORS[k];
    if (collar) colors.c = collar;
    ['idle0', 'idle1'].forEach(function (name) {
      var rows = BT.CAT[name];
      var cv = document.createElement('canvas');
      cv.width = BT.CAT.w * S; cv.height = BT.CAT.h * S;
      var ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        for (var c = 0; c < row.length; c++) {
          var ch = row[c];
          if (ch === '.') continue;
          var col = colors[ch];
          if (!col) continue;
          ctx.fillStyle = col;
          ctx.fillRect(c * S, r * S, S, S);
        }
      }
      out[name] = cv;
    });
    return out;
  };

  BT.hexToRgba = hexToRgba;
})(typeof window !== 'undefined' ? window : this);
