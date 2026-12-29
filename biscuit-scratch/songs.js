/* ============================================================
   비스킷 스크래치 — 곡 목록 · 악보 · 리듬 차트
   ------------------------------------------------------------
   · 15곡 모두 퍼블릭 도메인 클래식/동요 멜로디를 Web Audio 로 직접 합성
     (외부 음원 파일 없음 → 100% 오프라인, 저작권 문제 없음)
   · 노트(두 앞발 타격 지점)는 BPM 박자 격자에서 난이도별 패턴으로 생성
   · 브라우저(window.BS) 와 Node 테스트(globalThis.BS) 에서 모두 동작
   ============================================================ */
(function (root) {
  'use strict';
  var BS = root.BS = root.BS || {};

  /* ---------- 난이도 ---------- */
  BS.LEVELS = [
    { id: 'easy',   name: '초급', en: 'EASY',   desc: '느긋하게 한 박자씩!',      bars: 14,
      windows: { perfect: 0.085, great: 0.16,  good: 0.24  } },
    { id: 'medium', name: '중급', en: 'MEDIUM', desc: '살짝 빠르게, 가끔 두 발로!', bars: 18,
      windows: { perfect: 0.070, great: 0.135, good: 0.20  } },
    { id: 'hard',   name: '고급', en: 'HARD',   desc: '빠른 달리기와 두 발 콤보!',  bars: 24,
      windows: { perfect: 0.055, great: 0.105, good: 0.16  } }
  ];

  /* ---------- 박자별 타격 패턴: [마디 안 박 위치(0~3.5), 두 발 동시(1)] ---------- */
  BS.PATTERNS = {
    easy: [
      [[0, 0], [1, 0], [2, 0], [3, 0]]
    ],
    medium: [
      [[0, 0], [0.5, 0], [1, 0], [2, 0], [2.5, 0], [3, 0]],
      [[0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 1], [2.5, 0], [3.5, 0]],
      [[0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 0], [2.5, 0], [3, 0]],
      [[0, 1], [0.5, 0], [1, 0], [2, 0], [2.5, 0], [3, 0], [3.5, 0]]
    ],
    hard: [
      [[0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 0], [2.5, 0], [3, 0], [3.5, 0]],
      [[0, 1], [0.5, 0], [1.5, 0], [2, 0], [2.5, 0], [3, 0], [3.5, 0]],
      [[0.5, 0], [1, 0], [1.5, 0], [2, 0], [2.5, 0], [3, 1], [3.5, 0]],
      [[0, 0], [0.5, 0], [1, 0], [1.5, 0], [2, 1], [2.5, 0], [3, 0], [3.5, 0]]
    ]
  };

  /* ---------- 15곡: 초급 5 · 중급 5 · 고급 5 ---------- */
  BS.SONGS = [
    /* ===== 초급 ===== */
    {
      id: 'starry-night', level: 'easy', no: 1,
      title: '반짝반짝 작은 별', composer: 'Twinkle Twinkle Little Star',
      art: '별이 빛나는 밤', artBy: '빈센트 반 고흐', artEn: 'The Starry Night',
      artFile: 'art/starry-night.webp', bpm: 88,
      melody: 'C5:1 C5:1 G5:1 G5:1 A5:1 A5:1 G5:2 F5:1 F5:1 E5:1 E5:1 D5:1 D5:1 C5:2',
      chords: ['C', 'C', 'F', 'C']
    },
    {
      id: 'sunflowers', level: 'easy', no: 2,
      title: '나비야', composer: '독일 민요',
      art: '해바라기', artBy: '빈센트 반 고흐', artEn: 'Sunflowers',
      artFile: 'art/sunflowers.webp', bpm: 92,
      melody: 'G4:1 E4:1 E4:0.5 F4:0.5 D4:0.5 D4:0.5 C4:0.5 D4:0.5 E4:0.5 F4:0.5 G4:0.5 G4:0.5 G4:1 ' +
              'G4:1 E4:1 E4:0.5 E4:0.5 F4:0.5 D4:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 E4:0.5 E4:0.5 E4:1',
      chords: ['C', 'C', 'F', 'C']
    },
    {
      id: 'pyramids-sphinx', level: 'easy', no: 3,
      title: '오! 수재나', composer: 'S. Foster',
      art: '피라미드와 스핑크스', artBy: '고대 이집트', artEn: 'Pyramids & Sphinx',
      artFile: 'art/pyramids-sphinx.webp', bpm: 96,
      melody: 'C4:0.5 D4:0.5 E4:0.5 G4:0.5 G4:0.5 A4:0.5 G4:0.5 E4:0.5 ' +
              'C4:0.5 D4:0.5 E4:0.5 E4:0.5 D4:0.5 C4:0.5 D4:0.5 C4:0.5 ' +
              'D4:0.5 E4:0.5 G4:0.5 G4:0.5 A4:0.5 G4:0.5 E4:0.5 C4:0.5 ' +
              'D4:0.5 E4:0.5 E4:0.5 D4:0.5 D4:1 C4:1 ' +
              'F4:0.5 F4:0.5 A4:0.5 A4:0.5 A4:0.5 G4:0.5 G4:0.5 E4:0.5 ' +
              'C4:0.5 D4:0.5 C4:0.5 D4:0.5 E4:0.5 G4:0.5 G4:0.5 A4:0.5 ' +
              'G4:0.5 E4:0.5 C4:0.5 D4:0.5 E4:0.5 E4:0.5 D4:0.5 D4:0.5 ' +
              'C4:2 R:2',
      chords: ['C', 'C', 'G', 'C', 'F', 'C', 'G', 'C']
    },
    {
      id: 'mona-lisa', level: 'easy', no: 4,
      title: '환희의 송가', composer: 'L. v. Beethoven',
      art: '모나리자', artBy: '레오나르도 다 빈치', artEn: 'Mona Lisa',
      artFile: 'art/mona-lisa.webp', bpm: 84,
      melody: 'E5:1 E5:1 F5:1 G5:1 G5:1 F5:1 E5:1 D5:1 C5:1 C5:1 D5:1 E5:1 E5:1.5 D5:0.5 D5:2',
      chords: ['C', 'G', 'C', 'G']
    },
    {
      id: 'eiffel-tower', level: 'easy', no: 5,
      title: '징글벨', composer: 'J. Pierpont',
      art: '에펠탑', artBy: '파리', artEn: 'Eiffel Tower',
      artFile: 'art/eiffel-tower.webp', bpm: 100,
      melody: 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 ' +
              'E5:1 G5:1 C5:1 D5:1 E5:4 ' +
              'F5:1 F5:1 F5:1.5 F5:0.5 F5:1 E5:1 E5:1 E5:0.5 E5:0.5 ' +
              'E5:1 D5:1 D5:1 E5:1 D5:2 G5:2',
      chords: ['C', 'C', 'C', 'C', 'F', 'C', 'G', 'G']
    },

    /* ===== 중급 ===== */
    {
      id: 'pearl-earring-girl', level: 'medium', no: 6,
      title: '엘리제를 위하여', composer: 'L. v. Beethoven',
      art: '진주 귀걸이를 한 소녀', artBy: '요하네스 베르메르', artEn: 'Girl with a Pearl Earring',
      artFile: 'art/pearl-earring-girl.webp', bpm: 104,
      melody: 'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 ' +
              'A4:1 C4:0.5 E4:0.5 A4:0.5 B4:1 R:0.5 ' +
              'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 ' +
              'A4:1 C4:0.5 E4:0.5 A4:0.5 B4:1 E4:0.5',
      chords: ['Am', 'Am', 'Am', 'E']
    },
    {
      id: 'the-thinker', level: 'medium', no: 7,
      title: '터키 행진곡', composer: 'W. A. Mozart',
      art: '생각하는 사람', artBy: '오귀스트 로댕', artEn: 'The Thinker',
      artFile: 'art/the-thinker.webp', bpm: 112,
      melody: 'B4:0.5 A4:0.5 G#4:0.5 A4:0.5 C5:0.5 D5:0.5 C5:0.5 B4:0.5 ' +
              'C5:0.5 E5:0.5 F5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 A4:0.5 ' +
              'G#4:0.5 A4:0.5 B4:0.5 A4:0.5 G#4:0.5 A4:0.5 C5:0.5 A4:0.5 ' +
              'C5:0.5 B4:0.5 A4:0.5 G#4:0.5 A4:2',
      chords: ['Am', 'Am', 'E', 'Am']
    },
    {
      id: 'statue-of-liberty', level: 'medium', no: 8,
      title: '파헬벨의 카논', composer: 'J. Pachelbel',
      art: '자유의 여신상', artBy: '뉴욕', artEn: 'Statue of Liberty',
      artFile: 'art/statue-of-liberty.webp', bpm: 116,
      melody: 'F#5:1 E5:1 D5:1 C#5:1 B4:1 A4:1 B4:1 C#5:1 D5:1 C#5:1 B4:1 A4:1 G4:1 F#4:1 G4:1 E4:1 ' +
              'F#5:1 E5:1 D5:1 C#5:1 B4:1 A4:1 B4:1 C#5:1 D5:1 F#5:1 A5:1 G5:1 F#5:1 D5:1 F#5:1 E5:1',
      chords: ['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A']
    },
    {
      id: 'water-lilies', level: 'medium', no: 9,
      title: '사랑의 인사', composer: 'E. Elgar',
      art: '수련 연못', artBy: '클로드 모네', artEn: 'Water Lilies',
      artFile: 'art/water-lilies.webp', bpm: 120,
      melody: 'E5:1 G5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 C5:0.5 F5:1 F5:1 F5:0.5 G5:0.5 R:1 ' +
              'E5:1 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 C5:0.5 D5:1 D5:1 D5:0.5 D#5:0.5 R:1 ' +
              'E5:1 G5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 C5:0.5 A5:1 A5:1 A5:0.5 G5:0.5 F5:1 ' +
              'E5:1 D5:0.5 C5:0.5 B4:0.5 C5:0.5 A4:1 C5:2 R:2',
      chords: ['C', 'C', 'G', 'G', 'C', 'F', 'C', 'C']
    },
    {
      id: 'the-scream', level: 'medium', no: 10,
      title: '디 엔터테이너', composer: 'S. Joplin',
      art: '절규', artBy: '에드바르 뭉크', artEn: 'The Scream',
      artFile: 'art/the-scream.webp', bpm: 124,
      melody: 'D5:0.5 E5:0.5 C5:0.5 A4:0.5 B4:0.5 G4:0.5 D5:0.5 E5:0.5 ' +
              'C5:0.5 A4:0.5 B4:0.5 G4:0.5 D4:0.5 D#4:0.5 E4:1 ' +
              'E4:0.5 C5:0.5 E4:0.5 C5:0.5 E4:0.5 C5:0.5 C5:0.5 D5:0.5 ' +
              'D#5:0.5 E5:0.5 C5:0.5 D5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5',
      chords: ['C', 'C', 'C', 'G']
    },

    /* ===== 고급 ===== */
    {
      id: 'creation-hands', level: 'hard', no: 11,
      title: '사계: 봄', composer: 'A. Vivaldi',
      art: '천지창조 (맞닿은 두 손)', artBy: '미켈란젤로', artEn: 'The Creation of Adam',
      artFile: 'art/creation-hands.webp', bpm: 126,
      melody: 'E5:1 G#5:1 G#5:1 G#5:1 F#5:1 E5:1 B5:1 B5:1 A5:1 G#5:1 F#5:1 E5:1 D#5:1 B4:1 E5:2',
      chords: ['E', 'E', 'A', 'B']
    },
    {
      id: 'great-wave', level: 'hard', no: 12,
      title: '헝가리 무곡 5번', composer: 'J. Brahms',
      art: '가나가와 해변의 높은 파도', artBy: '가쓰시카 호쿠사이', artEn: 'The Great Wave',
      artFile: 'art/great-wave.webp', bpm: 132,
      melody: 'E4:1.5 A4:0.5 C5:1.5 A4:0.5 G#4:1.5 A4:0.25 B4:0.25 A4:2 ' +
              'F4:1.5 G#4:0.25 A4:0.25 E4:2 D4:0.25 C4:0.25 C4:0.25 B3:0.25 B3:0.75 E4:0.25 A3:2',
      chords: ['Am', 'E', 'Dm', 'E']
    },
    {
      id: 'van-gogh-self-portrait', level: 'hard', no: 13,
      title: '왕벌의 비행', composer: 'N. Rimsky-Korsakov',
      art: '고흐 자화상', artBy: '빈센트 반 고흐', artEn: 'Van Gogh Self-Portrait',
      artFile: 'art/van-gogh-self-portrait.webp', bpm: 138,
      melody: 'E5:0.5 D#5:0.5 D5:0.5 C#5:0.5 D5:0.5 C#5:0.5 C5:0.5 B4:0.5 ' +
              'C5:0.5 B4:0.5 A#4:0.5 A4:0.5 G#4:0.5 G4:0.5 F#4:0.5 F4:0.5 ' +
              'E4:0.5 D#4:0.5 D4:0.5 C#4:0.5 D4:0.5 C#4:0.5 C4:0.5 B3:0.5 ' +
              'C4:0.5 C#4:0.5 D4:0.5 D#4:0.5 E4:0.5 F#4:0.5 G4:0.5 G#4:0.5',
      chords: ['Am', 'Am', 'Am', 'E']
    },
    {
      id: 'napoleon-alps', level: 'hard', no: 14,
      title: '윌리엄 텔 서곡', composer: 'G. Rossini',
      art: '알프스를 넘는 나폴레옹', artBy: '자크루이 다비드', artEn: 'Napoleon Crossing the Alps',
      artFile: 'art/napoleon-alps.webp', bpm: 144,
      melody: 'G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 C5:0.5 D5:0.5 ' +
              'E5:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 C5:0.5 E5:0.5 ' +
              'E5:0.5 D5:0.5 B4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 G4:0.5 ' +
              'G4:0.5 G4:0.5 G4:0.5 G4:0.5 C5:0.5 D5:0.5 E5:0.5 C5:0.5',
      chords: ['C', 'C', 'G', 'C']
    },
    {
      id: 'biscuit-mona-lisa', level: 'hard', no: 15,
      title: '월광 소나타 (3악장풍)', composer: 'L. v. Beethoven',
      art: '모나리자 비스킷', artBy: '고양이 패러디 명화', artEn: 'Biscuit Mona Lisa',
      artFile: 'art/biscuit-mona-lisa.webp', bpm: 150,
      melody: 'G#4:0.5 C#5:0.5 E5:0.5 G#5:0.5 C#5:0.5 E5:0.5 G#5:0.5 C#5:0.5 ' +
              'E5:0.5 G#5:0.5 C#6:0.5 G#5:0.5 E5:0.5 C#5:0.5 G#4:0.5 C#5:0.5 ' +
              'G#5:0.5 G#5:0.5 A5:0.5 G#5:0.5 B5:0.5 G#5:0.5 C#5:0.5 G#5:0.5 ' +
              'D#5:0.5 G#5:0.5 C#5:0.5 G#5:0.5 F#5:0.5 G#5:0.5 E5:0.5 G#5:0.5',
      chords: ['C#m', 'C#m', 'C#m', 'G#m']
    }
  ];

  /* ---------- 음이름 → MIDI ---------- */
  var SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

  BS.noteToMidi = function (name) {
    var m = /^([A-G][#b]?)(-?\d)$/.exec(name);
    if (!m) return null;
    return SEMI[m[1]] + 12 * (parseInt(m[2], 10) + 1);
  };

  BS.parseChord = function (name) {
    var minor = /m$/.test(name);
    var root = name.replace(/m$/, '');
    return { pc: SEMI[root], minor: minor, third: minor ? 3 : 4, fifth: 7 };
  };

  BS.parseMelody = function (str) {
    var out = [], tot = 0;
    String(str).trim().split(/\s+/).forEach(function (tok) {
      var p = tok.split(':');
      var beats = p.length > 1 ? parseFloat(p[1]) : 1;
      out.push({ midi: p[0] === 'R' ? null : BS.noteToMidi(p[0]), beats: beats });
      tot += beats;
    });
    return { notes: out, beats: tot };
  };

  BS.levelOf = function (id) {
    for (var i = 0; i < BS.LEVELS.length; i++) if (BS.LEVELS[i].id === id) return BS.LEVELS[i];
    return BS.LEVELS[0];
  };
  BS.songById = function (id) {
    for (var i = 0; i < BS.SONGS.length; i++) if (BS.SONGS[i].id === id) return BS.SONGS[i];
    return null;
  };
  BS.songsOfLevel = function (levelId) {
    return BS.SONGS.filter(function (s) { return s.level === levelId; });
  };

  /* ---------- 차트 생성 ---------- */
  BS.buildChart = function (song) {
    var level = BS.levelOf(song.level);
    var beat = 60 / song.bpm, barDur = beat * 4, leadIn = barDur, bars = level.bars;
    var notes = [], k = 0, nextLane = 0, b, j, i;
    var pat = BS.PATTERNS[song.level];

    for (b = 0; b < bars; b++) {
      var row = pat[b % pat.length];
      for (j = 0; j < row.length; j++) {
        var off = row[j][0], dbl = !!row[j][1];
        var t = leadIn + b * barDur + off * beat;
        if (dbl) {
          notes.push({ i: k++, t: t, lane: 0 });
          notes.push({ i: k++, t: t, lane: 1 });
        } else {
          notes.push({ i: k++, t: t, lane: nextLane });
          nextLane = 1 - nextLane;
        }
      }
    }

    var lanes = [[], []];
    for (i = 0; i < notes.length; i++) {
      notes[i].lanePos = lanes[notes[i].lane].length;
      lanes[notes[i].lane].push(notes[i]);
    }

    var mel = BS.parseMelody(song.melody);
    var events = [];

    /* 준비 박자: 메트로놈 카운트 4박 */
    for (i = 0; i < 4; i++) events.push({ t: i * beat, k: 'count', last: i === 3 });

    /* 멜로디 (곡 길이만큼 반복) */
    var totalBeats = bars * 4;
    var cycles = Math.ceil(totalBeats / mel.beats);
    for (var c = 0; c < cycles; c++) {
      var cur = 0;
      for (i = 0; i < mel.notes.length; i++) {
        var mn = mel.notes[i];
        var posB = c * mel.beats + cur;
        if (posB >= totalBeats) break;
        if (mn.midi != null) {
          var dBeats = Math.min(mn.beats, totalBeats - posB);
          events.push({ t: leadIn + posB * beat, k: 'mel', midi: mn.midi, dur: dBeats * beat });
        }
        cur += mn.beats;
      }
    }

    /* 반주: 베이스(1·3박) + 가벼운 코드(2·4박) + 박자 클릭 */
    for (b = 0; b < bars; b++) {
      var ch = BS.parseChord(song.chords[b % song.chords.length]);
      var bass = 36 + ch.pc;
      var base = 48 + ch.pc;
      var bt = leadIn + b * barDur;
      events.push({ t: bt, k: 'bass', midi: bass, dur: beat * 0.9 });
      events.push({ t: bt + beat * 2, k: 'bass', midi: bass, dur: beat * 0.9 });
      var triad = [base, base + ch.third, base + ch.fifth];
      events.push({ t: bt + beat, k: 'chord', midis: triad, dur: beat * 0.42 });
      events.push({ t: bt + beat * 3, k: 'chord', midis: triad, dur: beat * 0.42 });
      for (i = 0; i < 8; i++) {
        events.push({ t: bt + i * beat / 2, k: i % 4 === 0 ? 'kick' : 'tick', accent: i % 2 === 0 });
      }
    }
    events.sort(function (a, b2) { return a.t - b2.t; });

    return {
      song: song, level: level, bpm: song.bpm,
      beat: beat, barDur: barDur, leadIn: leadIn, bars: bars,
      duration: leadIn + bars * barDur,
      endTime: leadIn + bars * barDur + 0.9,
      notes: notes, lanes: lanes, events: events,
      melodyBeats: mel.beats, totalNotes: notes.length
    };
  };

  /* ---------- 판정 · 점수 ---------- */
  BS.WEIGHTS = { perfect: 1, great: 0.7, good: 0.4, miss: 0 };
  BS.PASS_SCORE = 80;

  BS.judgeFor = function (level, adt) {
    var w = level.windows;
    if (adt <= w.perfect) return 'perfect';
    if (adt <= w.great) return 'great';
    if (adt <= w.good) return 'good';
    return null;
  };

  BS.scoreOf = function (total, counts) {
    if (!total) return 0;
    var sum = counts.perfect * BS.WEIGHTS.perfect + counts.great * BS.WEIGHTS.great + counts.good * BS.WEIGHTS.good;
    /* 내림(floor): 100점은 정말 전부 PERFECT 일 때만 나온다 */
    return Math.floor(100 * sum / total + 1e-9);
  };
})(typeof window !== 'undefined' ? window : globalThis);
