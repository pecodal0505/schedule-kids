/* 비스킷 점프 — 픽셀 아트 스프라이트 (비스킷 = 갈색+주황 패치 태비, 흰 턱시도 앞가슴과 흰 발)
   그리드 문자 -> 팔레트 문자. 'c' 는 플레이어(려은=코랄 / 여립=블루) 목걸이 색으로 바뀐다. */
(function () {
  'use strict';
  var BJ = window.BJ = window.BJ || {};

  var COLORS = {
    K: '#2b1a14', d: '#5a3820', b: '#8d5e36', l: '#b17e4d', o: '#d97b2f', g: '#ee9f4e',
    w: '#fffaf0', s: '#e2d4bf', e: '#d3dd5e', h: '#f7f5b0', p: '#e9a48c', n: '#8c4436',
    m: '#3a251c', y: '#ffd76a',
    R: '#ff8a3d', r: '#c4541c', q: '#ffd08a', W: '#ffffff', E: '#281814',
    T: '#ffb33b', t: '#ffd778', P: '#ff6b81', B: '#78beff',
    S: '#ffe066', H: '#fff6b0', A: '#b97a00'
  };

  /* 픽셀 스프라이트 정의: idle0/idle1(깜빡임) 32x26, jump 32x30, fall 32x23, boost 32x29,
     아이템: fish 13x8, churu 8x15, star 9x9 */
  var SPR = {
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
      '......KKKKKKwswKKwswKKKKKKKdbdK.',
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
      '......KKKKKKwswKKwswKKKKKKKdbdK.',
    ],
    jump: [
      '..........KK........KK..........',
      '.........KddK......KddK.........',
      '........KdppdK....KdppdK........',
      '.......KdpppdK....KdpppdK.......',
      '......KdpppddddddddddpppdK......',
      '.....KdppbdbdbddddbdbdbppdK.....',
      '....KdbbbbdbdbbddbbdbdbbbbdK....',
      '....KdbbggdbdbbddbbdbdggbbdK.KK.',
      '....KdbKKKKKdbbbbbbdKKKKKbdKKdK.',
      '....KdbeeKehdbbbbbbdheKeebdKKbdK',
      '....KdbeeKeedbbddbbdeeKeebdKKdbK',
      '..wwKbgggggbbbbbbbbbbgggggbKKbdK',
      'w...KoogggbwwwnnnnwwwbgggooKKdbK',
      '..w.KdoggbwwwwwmmwwwwwbggodKKbdK',
      '.....KdogbwwwwmwwmwwwwbgodK.KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '.......KbdbccccyyccccbdbK...KdbK',
      '.......KdbdwwwwwwwwwwdbdK...KbdK',
      '......KbdbdwwwwwwwwwwdbdbK..KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KbdK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KdbK',
      '.....KdbdbdswwwwwwwwsdbdbdKKdbdK',
      '.....KdbdbdKKKKKKKKKKdbdbdKbdbdK',
      '.....KdbdbdKwwwKKwwwKdbdbdKdbdK.',
      '.....KdbdbdKwwsKKswwKdbdbdKKKK..',
      '......KKKKKKwswKKwswKKKKKK......',
    ],
    fall: [
      '..........KK........KK..........',
      '.........KddK......KddK.........',
      '........KdppdK....KdppdK........',
      '.......KdpppdK....KdpppdK....KK.',
      '......KdpppddddddddddpppdK..KdK.',
      '.....KdppbdbdbddddbdbdbppdK.KbdK',
      '....KdbbbbdbdbbddbbdbdbbbbdKKdbK',
      '....KdbbggdbdbbddbbdbdggbbdKKbdK',
      '....KdbheKehdbbbbbbdheKehbdKKdbK',
      '....KdbeeKeedbbddbbdeeKeebdKKbdK',
      '..wwKbgggggbbbbbbbbbbgggggbKKdbK',
      'w...KoogggbwwwnnnnwwwbgggooKKbdK',
      '..w.KdoggbwwwwwmmwwwwwbggodKKdbK',
      '.....KdogbwwwwmwwmwwwwbgodK.KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.......KbdbccccyyccccbdbK...KbdK',
      '.......KdbdwwwwwwwwwwdbdK...KdbK',
      '......KdbdbwwwwwwwwwwbdbdK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdKKdbdK',
      '.....KdbdbdKKKKKKKKKKdbdbdKbdbdK',
      '.....KdbdbdKwwwKKwwwKdbdbdKdbdK.',
      '......KKKKKKwswKKwswKKKKKKKKKK..',
    ],
    boost: [
      '..........KK........KK..........',
      '.........KddK......KddK.........',
      '........KdppdK....KdppdK........',
      '.......KdpppdK....KdpppdK.......',
      '......KdpppddddddddddpppdK......',
      '.....KdppbdbdbddddbdbdbppdK.....',
      '....KdbbbbdbdbbddbbdbdbbbbdK....',
      '....KdbbggdbdbbddbbdbdggbbdK.KK.',
      '....KdbbbKbbdbbbbbbdbbKbbbdKKdK.',
      '....KdbbKbKbdbbbbbbdbKbKbbdKKbdK',
      '....KdbKbbbKdbbddbbdKbbbKbdKKdbK',
      '..wwKbgggggbbbbbbbbbbgggggbKKbdK',
      'w...KoogggbwwwnnnnwwwbgggooKKdbK',
      '.....KdogbwwwwpwwpwwwwbgodK.KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.......KbdbccccyyccccbdbK...KbdK',
      '.......KdbdwwwwwwwwwwdbdK...KdbK',
      '......KbdbdwwwwwwwwwwdbdbK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '......KdbdwwwwwwwwwwwwdbdK..KbdK',
      '......KdbdwwwwwwwwwwwwdbdK..KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KbdK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KdbK',
      '.....KdbdbdwwwwwwwwwwdbdbdK.KbdK',
      '.....KdbdbdswwwwwwwwsdbdbdK.KdbK',
      '.....KdbdbdKKKKKKKKKKdbdbdKKdbdK',
      '.....KdbdbdKwwwKKwwwKdbdbdKbdbdK',
      '.....KdbdbdKwwsKKswwKdbdbdKdbdK.',
      '......KKKKKKwswKKwswKKKKKKKKKK..',
    ],
    fish: [
      '....KKKKK....',
      '..KKRRRRRKKK.',
      '.KRRRRRRRRRRK',
      'KWRERRRRRRRrK',
      'KRRRRRRRRRRrK',
      '.KqqqqqqqrrK.',
      '..KKqqqKKKK..',
      '....KKK......',
    ],
    churu: [
      '..KKKK..',
      '.KBBBBK.',
      '.KBBBBK.',
      '..KKKK..',
      '.KTTTTK.',
      'KTTTTTTK',
      'KtTTTTTK',
      'KPPPPPPK',
      'KPWWWWPK',
      'KPPPPPPK',
      'KtTTTTTK',
      'KTTTTTTK',
      'KTTTTTTK',
      '.KTTTTK.',
      '..KKKK..',
    ],
    star: [
      '....KK...',
      '...KHHK..',
      '...KHSK..',
      'KKKKSSKKK',
      'KHHSSSSSK',
      '.KKSSSSK.',
      '..KSSSK..',
      '.KSSKSSK.',
      '.KK..KK..',
    ],
  };

  /* 점수 팝업용 3x5 비트맵 숫자 */
  var DIGITS = {
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'],
    '7': ['111', '001', '001', '010', '010'],
    '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111'],
    '+': ['000', '010', '111', '010', '000']
  };

  var ACCENTS = { rye: '#ff6f61', yeo: '#4a90ff' };

  function makeSprite(rows, accent) {
    var w = rows[0].length, h = rows.length;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var x = cv.getContext('2d');
    for (var j = 0; j < h; j++) {
      var row = rows[j];
      for (var i = 0; i < w; i++) {
        var ch = row.charAt(i);
        if (ch === '.') continue;
        x.fillStyle = ch === 'c' ? accent : COLORS[ch];
        x.fillRect(i, j, 1, 1);
      }
    }
    return cv;
  }

  /* 플레이어 목걸이 색별로 스프라이트 묶음을 만든다 */
  BJ.buildSprites = function (accent) {
    var out = {};
    for (var k in SPR) {
      if (Object.prototype.hasOwnProperty.call(SPR, k)) out[k] = makeSprite(SPR[k], accent);
    }
    return out;
  };

  BJ.SPR = SPR;
  BJ.COLORS = COLORS;
  BJ.DIGITS = DIGITS;
  BJ.ACCENTS = ACCENTS;
})();
