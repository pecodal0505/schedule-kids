/* ============================================================
   비스킷 스크래치 — 곡 목록 · 악보 · 리듬 차트
   ------------------------------------------------------------
   · 15곡 모두 퍼블릭 도메인 클래식/동요 멜로디를 Web Audio 로 직접 합성
     (외부 음원 파일 없음 → 100% 오프라인, 저작권 문제 없음)
   · 각 곡은 원곡의 박자(timeSig: 4/4, 3/4, 3/8, 2/4 …)와 리듬(점음표·쉼표·
     셋잇단·아우프탁트)을 그대로 적는다. melody 의 숫자는 그 박자의 기본
     박(4분음표 또는 3/8 의 8분음표)을 1 로 센 길이다. 1/3 같은 분수도 된다.
   · 노트(두 앞발 타격 지점)는 고정 박자 격자가 아니라 **실제 멜로디가 울리는
     시점**에서만 난다 → 쉼표 위에는 노트가 없다.
       초급: 긴 음·강박 중심 (최소 1박 간격)
       중급: 멜로디 리듬 대부분 + 긴 음 강박에 두 발 동시(double)
       고급: 빠른 멜로디·싱코페이션·점음표까지 충실히 + 강한 프레이즈에 double
   · 브라우저(window.BS) 와 Node 테스트(globalThis.BS) 에서 모두 동작
   ============================================================ */
(function (root) {
  'use strict';
  var BS = root.BS = root.BS || {};

  /* ---------- 난이도 ---------- */
  BS.LEVELS = [
    { id: 'easy',   name: '초급', en: 'EASY',   desc: '느긋하게 한 박자씩!',
      windows: { perfect: 0.085, great: 0.16,  good: 0.24  } },
    { id: 'medium', name: '중급', en: 'MEDIUM', desc: '살짝 빠르게, 가끔 두 발로!',
      windows: { perfect: 0.070, great: 0.135, good: 0.20  } },
    { id: 'hard',   name: '고급', en: 'HARD',   desc: '빠른 달리기와 두 발 콤보!',
      windows: { perfect: 0.055, great: 0.105, good: 0.16  } }
  ];

  /* ---------- 15곡: 초급 5 · 중급 5 · 고급 5 ----------
     · timeSig: [분자, 분모] — beatsPerBar = 분자, beatUnit = 분모
     · bpm: 1분 동안의 기본 박(분모 음표) 수
     · bars: 카운트인 뒤 실제로 연주하는 마디 수 (charts 는 melody 를 반복해 채운다)
     · melody: '음이름:박수' (R = 쉼표). 박수는 기본 박 단위, 분수(1/3) 가능.
       한 사이클의 총 박수는 반드시 beatsPerBar 의 배수여야 한다(마디 정렬).
     · chords: 마디별 코드(반복). 한 마디에 두 코드면 'D A' 처럼 공백으로 구분. */
  BS.SONGS = [
    /* ================= 초급 ================= */
    {
      id: 'starry-night', level: 'easy', no: 1,
      title: '반짝반짝 작은 별', composer: 'Twinkle Twinkle Little Star',
      art: '별이 빛나는 밤', artBy: '빈센트 반 고흐', artEn: 'The Starry Night',
      artFile: 'art/starry-night.webp',
      timeSig: [4, 4], bpm: 88, bars: 12,
      melody: 'C5:1 C5:1 G5:1 G5:1 A5:1 A5:1 G5:2 ' +
              'F5:1 F5:1 E5:1 E5:1 D5:1 D5:1 C5:2 ' +
              'G5:1 G5:1 F5:1 F5:1 E5:1 E5:1 D5:2 ' +
              'G5:1 G5:1 F5:1 F5:1 E5:1 E5:1 D5:2 ' +
              'C5:1 C5:1 G5:1 G5:1 A5:1 A5:1 G5:2 ' +
              'F5:1 F5:1 E5:1 E5:1 D5:1 D5:1 C5:2',
      chords: ['C', 'F', 'F', 'C', 'G', 'C', 'G', 'C', 'C', 'F', 'F', 'C']
    },
    {
      id: 'sunflowers', level: 'easy', no: 2,
      title: '나비야', composer: '독일 민요 (Hänschen klein)',
      art: '해바라기', artBy: '빈센트 반 고흐', artEn: 'Sunflowers',
      artFile: 'art/sunflowers.webp',
      timeSig: [4, 4], bpm: 100, bars: 16,
      melody: 'G4:1 E4:1 E4:2 ' +
              'F4:1 D4:1 D4:2 ' +
              'C4:1 D4:1 E4:1 F4:1 ' +
              'G4:1 G4:1 G4:2 ' +
              'G4:1 E4:1 E4:2 ' +
              'F4:1 D4:1 D4:2 ' +
              'C4:1 E4:1 G4:1 G4:1 ' +
              'C4:4 ' +
              'D4:1 D4:1 D4:1 D4:1 ' +
              'D4:1 E4:1 F4:2 ' +
              'E4:1 E4:1 E4:1 E4:1 ' +
              'E4:1 F4:1 G4:2 ' +
              'G4:1 E4:1 E4:2 ' +
              'F4:1 D4:1 D4:2 ' +
              'C4:1 E4:1 G4:1 G4:1 ' +
              'C4:4',
      chords: ['C', 'G', 'C', 'C', 'C', 'G', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C']
    },
    {
      id: 'pyramids-sphinx', level: 'easy', no: 3,
      title: '오! 수재나', composer: 'S. Foster',
      art: '피라미드와 스핑크스', artBy: '고대 이집트', artEn: 'Pyramids & Sphinx',
      artFile: 'art/pyramids-sphinx.webp',
      timeSig: [2, 4], bpm: 106, bars: 34,
      /* 2/4 · 아우프탁트(1박 쉼표 뒤 8분음표 두 개) → 16마디 절+후렴 한 사이클(17마디) */
      melody: 'R:1 C4:0.5 D4:0.5 ' +
              'E4:0.5 G4:0.5 G4:0.5 A4:0.5 ' +
              'G4:0.5 E4:0.5 C4:0.5 D4:0.5 ' +
              'E4:0.5 E4:0.5 D4:0.5 C4:0.5 ' +
              'D4:0.5 C4:0.5 D4:1 ' +
              'E4:0.5 G4:0.5 G4:0.5 A4:0.5 ' +
              'G4:0.5 E4:0.5 C4:0.5 D4:0.5 ' +
              'E4:0.5 E4:0.5 D4:0.5 D4:0.5 ' +
              'C4:2 ' +
              'F4:1 F4:1 ' +
              'A4:1 A4:1 ' +
              'G4:0.5 G4:0.5 E4:0.5 C4:0.5 ' +
              'D4:0.5 C4:0.5 D4:1 ' +
              'E4:0.5 G4:0.5 G4:0.5 A4:0.5 ' +
              'G4:0.5 E4:0.5 C4:0.5 D4:0.5 ' +
              'E4:0.5 E4:0.5 D4:0.5 D4:0.5 ' +
              'C4:2',
      chords: ['C', 'C', 'G', 'C', 'G', 'C', 'C', 'G', 'C', 'F', 'F', 'C', 'G', 'C', 'C', 'G', 'C']
    },
    {
      id: 'mona-lisa', level: 'easy', no: 4,
      title: '환희의 송가', composer: 'L. v. Beethoven',
      art: '모나리자', artBy: '레오나르도 다 빈치', artEn: 'Mona Lisa',
      artFile: 'art/mona-lisa.webp',
      timeSig: [4, 4], bpm: 84, bars: 16,
      melody: 'E5:1 E5:1 F5:1 G5:1 ' +
              'G5:1 F5:1 E5:1 D5:1 ' +
              'C5:1 C5:1 D5:1 E5:1 ' +
              'E5:1.5 D5:0.5 D5:2 ' +
              'E5:1 E5:1 F5:1 G5:1 ' +
              'G5:1 F5:1 E5:1 D5:1 ' +
              'C5:1 C5:1 D5:1 E5:1 ' +
              'D5:1.5 C5:0.5 C5:2 ' +
              'D5:1 D5:1 E5:1 C5:1 ' +
              'D5:1 E5:0.5 F5:0.5 E5:1 C5:1 ' +
              'D5:1 E5:0.5 F5:0.5 E5:1 D5:1 ' +
              'C5:1 D5:1 G4:2 ' +
              'E5:1 E5:1 F5:1 G5:1 ' +
              'G5:1 F5:1 E5:1 D5:1 ' +
              'C5:1 C5:1 D5:1 E5:1 ' +
              'D5:1.5 C5:0.5 C5:2',
      chords: ['C', 'G', 'C', 'G', 'C', 'G', 'C', 'C', 'G', 'C', 'G', 'G', 'C', 'G', 'C', 'C']
    },
    {
      id: 'eiffel-tower', level: 'easy', no: 5,
      title: '징글벨', composer: 'J. Pierpont',
      art: '에펠탑', artBy: '파리', artEn: 'Eiffel Tower',
      artFile: 'art/eiffel-tower.webp',
      timeSig: [4, 4], bpm: 100, bars: 16,
      melody: 'E5:1 E5:1 E5:2 ' +
              'E5:1 E5:1 E5:2 ' +
              'E5:1 G5:1 C5:1.5 D5:0.5 ' +
              'E5:4 ' +
              'F5:1 F5:1 F5:1.5 F5:0.5 ' +
              'F5:1 E5:1 E5:1 E5:0.5 E5:0.5 ' +
              'E5:1 D5:1 D5:1 E5:1 ' +
              'D5:2 G5:2 ' +
              'E5:1 E5:1 E5:2 ' +
              'E5:1 E5:1 E5:2 ' +
              'E5:1 G5:1 C5:1.5 D5:0.5 ' +
              'E5:4 ' +
              'F5:1 F5:1 F5:1.5 F5:0.5 ' +
              'F5:1 E5:1 E5:1 E5:0.5 E5:0.5 ' +
              'G5:1 G5:1 F5:1 D5:1 ' +
              'C5:4',
      chords: ['C', 'C', 'C', 'C', 'F', 'C', 'G', 'G', 'C', 'C', 'C', 'C', 'F', 'C', 'G', 'C']
    },

    /* ================= 중급 ================= */
    {
      id: 'pearl-earring-girl', level: 'medium', no: 6,
      title: '엘리제를 위하여', composer: 'L. v. Beethoven',
      art: '진주 귀걸이를 한 소녀', artBy: '요하네스 베르메르', artEn: 'Girl with a Pearl Earring',
      artFile: 'art/pearl-earring-girl.webp',
      timeSig: [3, 8], bpm: 112, bars: 24,
      /* 원곡 3/8 A단조 — 8분음표가 기본 박(16분=0.5박). 8마디(24박) 사이클 × 3 = 24마디.
         A구절 정확히: E-D#-E-B-D-C | A R C E A | B R E G# B | C R E E D# ... | B R E C B | A (끝에 E-D# 픽업).
         D#5 는 E5 로 향하는 반음권 장식음(원곡 필수), 나머지는 A단조 음계+선도음 G#. */
      melody: 'E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 ' +
              'A4:1 R:0.5 C4:0.5 E4:0.5 A4:0.5 ' +
              'B4:1 R:0.5 E4:0.5 G#4:0.5 B4:0.5 ' +
              'C5:1 R:0.5 E4:0.5 E5:0.5 D#5:0.5 ' +
              'E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 ' +
              'A4:1 R:0.5 C4:0.5 E4:0.5 A4:0.5 ' +
              'B4:1 R:0.5 E4:0.5 C5:0.5 B4:0.5 ' +
              'A4:1 R:1 E5:0.5 D#5:0.5',
      chords: ['Am', 'Am', 'E', 'Am', 'Am', 'Am', 'E', 'Am']
    },
    {
      id: 'the-thinker', level: 'medium', no: 7,
      title: '터키 행진곡', composer: 'W. A. Mozart',
      art: '생각하는 사람', artBy: '오귀스트 로댕', artEn: 'The Thinker',
      artFile: 'art/the-thinker.webp',
      timeSig: [2, 4], bpm: 110, bars: 32,
      /* 원곡 2/4 A단조 Rondo Alla Turca(K.331 3악장) — 16분=0.25박.
         16마디(32박) 사이클 × 2 = 32마디.
         A테마 8마디(Am · Em · B7 · Em) + C장조 중간부 8마디(C F · G C · Am · E Am · E7),
         마지막 마디 끝의 B-A-G#-A 16분음표가 다음 마디 C5 로 이어진다. 임시표 D#·G#·F# 유지. */
      melody: 'C5:0.5 R:0.5 D5:0.25 C5:0.25 B4:0.25 C5:0.25 ' +
              'E5:0.5 R:0.5 F5:0.25 E5:0.25 D#5:0.25 E5:0.25 ' +
              'B5:0.25 A5:0.25 G#5:0.25 A5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 ' +
              'C6:1 A5:0.5 C6:0.5 ' +
              'B5:0.5 A5:0.5 G5:0.5 A5:0.5 ' +
              'B5:0.5 A5:0.5 G5:0.5 A5:0.5 ' +
              'B5:0.5 A5:0.5 G5:0.5 F#5:0.5 ' +
              'E5:1 E5:0.5 F5:0.5 ' +
              'G5:0.5 G5:0.5 A5:0.25 G5:0.25 F5:0.25 E5:0.25 ' +
              'D5:1 E5:0.5 F5:0.5 ' +
              'G5:0.5 G5:0.5 A5:0.25 G5:0.25 F5:0.25 E5:0.25 ' +
              'D5:1 C5:0.5 D5:0.5 ' +
              'E5:0.5 E5:0.5 F5:0.25 E5:0.25 D5:0.25 C5:0.25 ' +
              'B4:1 C5:0.5 D5:0.5 ' +
              'E5:0.5 E5:0.5 F5:0.25 E5:0.25 D5:0.25 C5:0.25 ' +
              'B4:1 B4:0.25 A4:0.25 G#4:0.25 A4:0.25',
      chords: ['Am', 'Am', 'E', 'Am', 'Em', 'Em', 'B7', 'Em',
               'C F', 'G C', 'C F', 'G C', 'Am', 'E Am', 'Am', 'E7']
    },
    {
      id: 'statue-of-liberty', level: 'medium', no: 8,
      title: '파헬벨의 카논', composer: 'J. Pachelbel',
      art: '자유의 여신상', artBy: '뉴욕', artEn: 'Statue of Liberty',
      artFile: 'art/statue-of-liberty.webp',
      timeSig: [4, 4], bpm: 112, bars: 21,
      /* 원곡 4/4 D장조 — 2박(반마디)씩 8개 코드 진행 D A Bm F#m G D G A.
         바이올린 주제(2박 음표) → 흐르는 4분음표 변주 → 주제 반복. */
      melody: 'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 ' +
              'D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2 ' +
              'D4:1 F#4:1 A4:1 G4:1 ' +
              'F#4:1 D4:1 F#4:1 E4:1 ' +
              'D4:1 B3:1 D4:1 A4:1 ' +
              'G4:1 B4:1 A4:1 G4:1 ' +
              'F#4:4 ' +
              'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 ' +
              'D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2',
      chords: ['D A', 'Bm F#m', 'G D', 'G A', 'D A', 'Bm F#m', 'G D', 'G A',
               'D A', 'Bm F#m', 'G D', 'G A', 'D A',
               'D A', 'Bm F#m', 'G D', 'G A', 'D A', 'Bm F#m', 'G D', 'G A']
    },
    {
      id: 'water-lilies', level: 'medium', no: 9,
      title: '사랑의 인사', composer: 'E. Elgar',
      art: '수련 연못', artBy: '클로드 모네', artEn: 'Water Lilies',
      artFile: 'art/water-lilies.webp',
      timeSig: [2, 4], bpm: 84, bars: 28,
      /* 원곡 2/4 E장조(샵 4개: F# C# G# D#) — Salut d'Amour 주제.
         14마디(28박) 사이클 × 2 = 28마디.
         G#-B-A-G# | F#-E | G#-B-C#-B | A ... | G#-B-A-G# | A-G#-F#-E | F#-G# | E.
         조표 밖의 음(내추럴 F·C·G·D)은 하나도 없다. */
      melody: 'G#5:1 B5:1 ' +
              'A5:1 G#5:1 ' +
              'F#5:2 ' +
              'E5:2 ' +
              'G#5:1 B5:1 ' +
              'C#6:1 B5:1 ' +
              'A5:1.5 R:0.5 ' +
              'G#5:1 B5:1 ' +
              'A5:1 G#5:1 ' +
              'A5:1 G#5:1 ' +
              'F#5:1 E5:1 ' +
              'F#5:1.5 G#5:0.5 ' +
              'E5:2 ' +
              'R:1 E5:1',
      chords: ['E', 'A E', 'B', 'E', 'E', 'A E', 'A', 'E',
               'A E', 'A E', 'B E', 'B E', 'E', 'E']
    },
    {
      id: 'the-scream', level: 'medium', no: 10,
      title: '디 엔터테이너', composer: 'S. Joplin',
      art: '절규', artBy: '에드바르 뭉크', artEn: 'The Scream',
      artFile: 'art/the-scream.webp',
      timeSig: [2, 4], bpm: 80, bars: 34,
      /* 원곡 2/4 래그타임 — 당김음(긴 음이 박자 앞/뒤에 걸침)과 16분음표 장식.
         첫 마디는 1.5박 쉼표 뒤 D-D# 16분음표 픽업. 17마디 사이클 × 2. */
      melody: 'R:1.5 D5:0.25 D#5:0.25 ' +
              'E5:0.5 C6:0.5 E5:0.25 C6:0.25 E5:0.25 C6:0.25 ' +
              'C6:1.5 D6:0.25 D#6:0.25 ' +
              'E6:0.5 C6:0.25 D6:0.25 E6:0.25 B5:0.25 D6:0.5 ' +
              'C6:1.5 D5:0.25 D#5:0.25 ' +
              'E5:0.5 C6:0.5 E5:0.25 C6:0.25 E5:0.25 C6:0.25 ' +
              'C6:1 A5:0.5 G5:0.5 ' +
              'F#5:0.25 A5:0.25 C6:0.25 E6:0.25 D6:0.25 C6:0.25 A5:0.5 ' +
              'D6:1.5 D5:0.25 D#5:0.25 ' +
              'E5:0.5 C6:0.5 E5:0.25 C6:0.25 E5:0.25 C6:0.25 ' +
              'C6:1.5 D6:0.25 D#6:0.25 ' +
              'E6:0.5 C6:0.25 D6:0.25 E6:0.25 B5:0.25 D6:0.5 ' +
              'C6:1.5 C6:0.25 D6:0.25 ' +
              'E6:0.25 C6:0.25 D6:0.25 E6:0.25 C6:0.25 D6:0.25 C6:0.5 ' +
              'E6:0.25 C6:0.25 D6:0.25 E6:0.25 C6:0.25 D6:0.25 C6:0.5 ' +
              'E6:0.5 C6:0.25 D6:0.25 E6:0.25 B5:0.25 D6:0.5 ' +
              'C6:2',
      chords: ['C', 'C', 'C', 'C', 'C', 'C', 'F', 'F', 'G', 'C', 'C', 'C',
               'C', 'C', 'C', 'G', 'C']
    },

    /* ================= 고급 ================= */
    {
      id: 'creation-hands', level: 'hard', no: 11,
      title: '사계: 봄', composer: 'A. Vivaldi',
      art: '천지창조 (맞닿은 두 손)', artBy: '미켈란젤로', artEn: 'The Creation of Adam',
      artFile: 'art/creation-hands.webp',
      timeSig: [4, 4], bpm: 100, bars: 16,
      /* 원곡 4/4 E장조 Allegro RV269 1악장 주제 — 8마디(32박) × 2 = 16마디.
         G# G# G# F# E | B (길게) B A | G# G# G# F# E | B (길게) B A |
         G# A B G# A F# E | B A G# B C# B A | E B A G# B A C# B | E C# B A G# F# E.
         모든 마디 정확히 4.0박 · 조표(F# C# G# D#) 밖의 음 없음 · 강박은 모두 코드음. */
      melody: 'G#5:1 G#5:1 G#5:1 F#5:0.5 E5:0.5 ' +
              'B5:3 B5:0.5 A5:0.5 ' +
              'G#5:1 G#5:1 G#5:1 F#5:0.5 E5:0.5 ' +
              'B5:3 B5:0.5 A5:0.5 ' +
              'G#5:1 A5:0.5 B5:0.5 G#5:0.5 A5:0.5 F#5:0.5 E5:0.5 ' +
              'B5:1 A5:0.5 G#5:0.5 B5:0.5 C#6:0.5 B5:0.5 A5:0.5 ' +
              'E5:0.5 B5:0.5 A5:0.5 G#5:0.5 B5:0.5 A5:0.5 C#6:0.5 B5:0.5 ' +
              'E5:0.5 C#6:0.5 B5:0.5 A5:0.5 G#5:0.5 F#5:0.5 E5:1 ' +
              'G#5:1 G#5:1 G#5:1 F#5:0.5 E5:0.5 ' +
              'B5:3 B5:0.5 A5:0.5 ' +
              'G#5:1 G#5:1 G#5:1 F#5:0.5 E5:0.5 ' +
              'B5:3 B5:0.5 A5:0.5 ' +
              'G#5:1 A5:0.5 B5:0.5 G#5:0.5 A5:0.5 F#5:0.5 E5:0.5 ' +
              'B5:1 A5:0.5 G#5:0.5 B5:0.5 C#6:0.5 B5:0.5 A5:0.5 ' +
              'E5:0.5 B5:0.5 A5:0.5 G#5:0.5 B5:0.5 A5:0.5 C#6:0.5 B5:0.5 ' +
              'E5:0.5 C#6:0.5 B5:0.5 A5:0.5 G#5:0.5 F#5:0.5 E5:1',
      chords: ['E', 'E', 'E', 'E B7', 'E', 'E', 'E', 'E',
               'E', 'E', 'E', 'E B7', 'E', 'E', 'E', 'E']
    },
    {
      id: 'great-wave', level: 'hard', no: 12,
      title: '헝가리 무곡 5번', composer: 'J. Brahms',
      art: '가나가와 해변의 높은 파도', artBy: '가쓰시카 호쿠사이', artEn: 'The Great Wave',
      artFile: 'art/great-wave.webp',
      timeSig: [2, 4], bpm: 92, bars: 32,
      /* 원곡 2/4 A단조 — 점음표(1.5)+8분음표와 16분음표 장식, 강약의 차르다시 리듬.
         16마디 사이클 × 2. */
      melody: 'E4:1.5 A4:0.5 ' +
              'C5:1.5 A4:0.5 ' +
              'G#4:1.5 A4:0.25 B4:0.25 ' +
              'A4:2 ' +
              'F4:1.5 G#4:0.25 A4:0.25 ' +
              'E4:2 ' +
              'D4:0.25 C4:0.25 C4:0.25 B3:0.25 B3:0.75 E4:0.25 ' +
              'A3:2 ' +
              'E4:1.5 A4:0.5 ' +
              'C5:1.5 A4:0.5 ' +
              'G#4:1.5 A4:0.25 B4:0.25 ' +
              'A4:2 ' +
              'F4:1.5 G#4:0.25 A4:0.25 ' +
              'E4:2 ' +
              'D4:0.25 C4:0.25 C4:0.25 B3:0.25 B3:0.75 E4:0.25 ' +
              'A3:2',
      chords: ['Am', 'Am', 'E', 'Am', 'Dm', 'Am', 'E', 'Am',
               'Am', 'Am', 'E', 'Am', 'Dm', 'Am', 'E', 'Am']
    },
    {
      id: 'van-gogh-self-portrait', level: 'hard', no: 13,
      title: '왕벌의 비행', composer: 'N. Rimsky-Korsakov',
      art: '고흐 자화상', artBy: '빈센트 반 고흐', artEn: 'Van Gogh Self-Portrait',
      artFile: 'art/van-gogh-self-portrait.webp',
      timeSig: [2, 4], bpm: 104, bars: 34,
      /* 원곡 2/4 A단조 Presto — 쉬지 않는 반음계 16분음표(0.25박) 질주.
         17마디 사이클(마지막 A4:2) × 2 = 34마디, 코드는 Am · Dm · E 단조 화성.
         bpm 78 → 104 상향(16분 = 0.144s, 고급 판정 최소 간격 0.14s 안 걸리게 유지). */
      melody:
        'E5:0.25 D#5:0.25 D5:0.25 C#5:0.25 D5:0.25 C#5:0.25 C5:0.25 B4:0.25 ' +
        'C5:0.25 B4:0.25 A#4:0.25 A4:0.25 G#4:0.25 G4:0.25 F#4:0.25 F4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 D4:0.25 C#4:0.25 C4:0.25 B3:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 D4:0.25 C#4:0.25 C4:0.25 B3:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 C4:0.25 F4:0.25 E4:0.25 D#4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 C4:0.25 C#4:0.25 D4:0.25 D#4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 C4:0.25 F4:0.25 E4:0.25 D#4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 C4:0.25 C#4:0.25 D4:0.25 D#4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 D4:0.25 C#4:0.25 C4:0.25 B3:0.25 ' +
        'C4:0.25 C#4:0.25 D4:0.25 D#4:0.25 E4:0.25 F4:0.25 E4:0.25 D#4:0.25 ' +
        'E4:0.25 D#4:0.25 D4:0.25 C#4:0.25 D4:0.25 C#4:0.25 C4:0.25 B3:0.25 ' +
        'C4:0.25 C#4:0.25 D4:0.25 D#4:0.25 E4:0.25 F#4:0.25 G4:0.25 G#4:0.25 ' +
        'A4:0.25 G#4:0.25 G4:0.25 F#4:0.25 F4:0.25 A#4:0.25 A4:0.25 G#4:0.25 ' +
        'A4:0.25 G#4:0.25 G4:0.25 F#4:0.25 F4:0.25 F#4:0.25 G4:0.25 G#4:0.25 ' +
        'A4:0.25 G#4:0.25 G4:0.25 F#4:0.25 F4:0.25 A#4:0.25 A4:0.25 G#4:0.25 ' +
        'A4:0.25 G#4:0.25 G4:0.25 F#4:0.25 F4:0.25 F#4:0.25 G4:0.25 G#4:0.25 ' +
        'A4:2',
      chords: ['Am', 'Am', 'Am', 'Am', 'Dm', 'Dm', 'Dm', 'Dm', 'E', 'Am', 'E', 'Am',
               'Dm', 'Dm', 'Dm', 'Dm', 'Am']
    },
    {
      id: 'napoleon-alps', level: 'hard', no: 14,
      title: '윌리엄 텔 서곡', composer: 'G. Rossini',
      art: '알프스를 넘는 나폴레옹', artBy: '자크루이 다비드', artEn: 'Napoleon Crossing the Alps',
      artFile: 'art/napoleon-alps.webp',
      timeSig: [2, 4], bpm: 96, bars: 34,
      /* 원곡 Finale(갈롭) — 친근한 C장조 이조. 17마디(34박) 사이클 × 2 = 34마디.
         갤롭 리듬(16-16-8 = 0.25,0.25,0.5)으로 G G G G G | G G | G C D E G G | ...
         원곡 음정: G-G | G-G-G G G | C D E G G | G G G C E | D B G G G | G G G G G | C D E C E | G(길게) F E D | C E C.
         모든 마디 정확히 2.0박, C장조 스케일+코드 일치. */
      melody:
        'G4:0.25 G4:0.25 G4:0.5 G4:0.25 G4:0.25 G4:0.5 ' +
        'G4:1 G4:0.5 G4:0.5 ' +
        'G4:1 G4:1 ' +
        'C5:1 D5:1 ' +
        'E5:1 G4:0.5 G4:0.5 ' +
        'G4:1 G4:0.5 G4:0.5 ' +
        'C5:1 E5:1 ' +
        'D5:1 B4:1 ' +
        'G4:1 G4:0.5 G4:0.5 ' +
        'G4:1 G4:0.5 G4:0.5 ' +
        'G4:1 G4:1 ' +
        'C5:1 D5:1 ' +
        'E5:1 C5:0.5 E5:0.5 ' +
        'G5:2 ' +
        'G5:0.5 F5:0.5 E5:0.5 D5:0.5 ' +
        'C5:1 E5:1 ' +
        'C5:2',
      chords: ['C', 'C', 'C', 'C G', 'C', 'C', 'C', 'G7', 'G7', 'C', 'C', 'C G', 'C', 'G7', 'G7 C', 'C', 'C']
    },
    {
      id: 'biscuit-mona-lisa', level: 'hard', no: 15,
      title: '파자마 파티즈의 노래', composer: '치이카와 OST (A. Tateyama)',
      art: '모나리스 비스킷', artBy: '고양이 패러디 명화', artEn: 'Biscuit Mona Lisa',
      artFile: 'art/biscuit-mona-lisa.webp',
      timeSig: [4, 4], bpm: 154, bars: 28,
      /* 치이카와(먼작귀) OST 「パジャマパーティーズのうた」(파자마 파티즈의 노래) — 원곡 C장조 4/4 · 154 BPM.
         인트로 4마디(C / Csus4 / C / Csus4) → 사비 8마디(C·C/E·F·Gsus4 G·Dm7 G·Em7 Am·Dm7 Bb·G)
         → 후반 사비 8마디(C·F·Dm·Dm7 E7·F G C·F G Am7·C·F G C) → 사비 8마디 = 28마디(45.2초).
         통통 튀는 싱코페이션과 8분 쉼표("탁!")로 끊어지는 멜로디 · 모든 강박 코드음. */
      melody:
        'G4:0.5 R:0.5 A4:0.5 C5:0.5 R:0.5 C5:0.5 A4:0.5 R:0.5 ' +
        'G4:0.5 R:0.5 A4:0.5 F4:0.5 R:0.5 F4:0.5 G4:0.5 R:0.5 ' +
        'G4:0.5 R:0.5 A4:0.5 C5:0.5 R:0.5 C5:0.5 A4:0.5 R:0.5 ' +
        'G4:0.5 R:0.5 A4:0.5 F4:0.5 R:0.5 F4:0.5 G4:0.5 R:0.5 ' +
        'E5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 G5:0.5 E5:0.5 R:0.5 ' +
        'C5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 E5:0.5 C5:0.5 R:0.5 ' +
        'A4:0.5 R:0.5 A4:0.5 C5:0.5 A4:0.5 R:0.5 F4:0.5 R:0.5 ' +
        'G4:0.5 R:0.5 C5:0.5 G4:0.5 B4:0.5 R:0.5 D5:0.5 R:0.5 ' +
        'D5:0.5 R:0.5 F5:0.5 D5:0.5 B4:0.5 D5:0.5 G5:0.5 R:0.5 ' +
        'E5:0.5 R:0.5 G5:0.5 B4:0.5 C5:0.5 E5:0.5 A4:0.5 R:0.5 ' +
        'F5:0.5 R:0.5 D5:0.5 A4:0.5 D5:0.5 F5:0.5 D5:0.5 R:0.5 ' +
        'B4:0.5 D5:0.5 G5:0.5 R:0.5 G5:0.5 R:0.5 D5:0.5 R:0.5 ' +
        'C5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 G5:0.5 E5:0.5 R:0.5 ' +
        'A4:0.5 R:0.5 C5:0.5 F5:0.5 R:0.5 F5:0.5 C5:0.5 R:0.5 ' +
        'D5:0.5 R:0.5 F5:0.5 A5:0.5 R:0.5 A5:0.5 F5:0.5 R:0.5 ' +
        'F5:0.5 R:0.5 D5:0.5 A4:0.5 B4:0.5 G#4:0.5 E4:0.5 R:0.5 ' +
        'A4:0.5 R:0.5 C5:0.5 B4:0.5 D5:0.5 R:0.5 E5:0.5 G5:0.5 ' +
        'A4:0.5 R:0.5 C5:0.5 D5:0.5 B4:0.5 R:0.5 C5:0.5 E5:0.5 ' +
        'G5:0.5 R:0.5 E5:0.5 C5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 ' +
        'A4:0.5 R:0.5 C5:0.5 B4:0.5 D5:0.5 R:0.5 E5:0.5 C5:0.5 ' +
        'E5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 G5:0.5 E5:0.5 R:0.5 ' +
        'C5:0.5 R:0.5 E5:0.5 G5:0.5 R:0.5 E5:0.5 C5:0.5 R:0.5 ' +
        'A4:0.5 R:0.5 A4:0.5 C5:0.5 A4:0.5 R:0.5 F4:0.5 R:0.5 ' +
        'G4:0.5 R:0.5 C5:0.5 G4:0.5 B4:0.5 R:0.5 D5:0.5 R:0.5 ' +
        'D5:0.5 R:0.5 F5:0.5 D5:0.5 B4:0.5 D5:0.5 G5:0.5 R:0.5 ' +
        'E5:0.5 R:0.5 G5:0.5 B4:0.5 C5:0.5 E5:0.5 A4:0.5 R:0.5 ' +
        'F5:0.5 R:0.5 D5:0.5 A4:0.5 D5:0.5 F5:0.5 D5:0.5 R:0.5 ' +
        'B4:0.5 D5:0.5 G5:0.5 R:0.5 G5:0.5 R:0.5 D5:0.5 R:0.5',
      chords: ['C', 'Csus4', 'C', 'Csus4',
               'C', 'C/E', 'F', 'Gsus4 G', 'Dm7 G', 'Em7 Am', 'Dm7 Bb', 'G',
               'C', 'F', 'Dm', 'Dm7 E7', 'F G C', 'F G Am7', 'C', 'F G C',
               'C', 'C/E', 'F', 'Gsus4 G', 'Dm7 G', 'Em7 Am', 'Dm7 Bb', 'G']
    }
  ];

  /* ---------- 음이름 → MIDI ---------- */
  var SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

  BS.noteToMidi = function (name) {
    var m = /^([A-G][#b]?)(-?\d)$/.exec(name);
    if (!m) return null;
    return SEMI[m[1]] + 12 * (parseInt(m[2], 10) + 1);
  };

  /* ---------- 코드 이름 → 구성음 ----------
     · 기본: 메이저(0,4,7) / m(0,3,7) / 7(0,4,10) / m7(0,3,10) / maj7(0,4,11)
     · sus4(0,5,7) / dim(0,3,6) / aug(0,4,8) / 6(0,4,9)
     · 슬래시 코드 'C/E' → 베이스만 E(4)로, 3화음은 C 기준.
     반주는 항상 3음(베이스 + 화음 3개) → 7th 코드는 [근음, 3도, 7도] 보이싱. */
  BS.parseChord = function (name) {
    var raw = String(name == null ? '' : name).trim();
    var bassPc = null;
    var slash = raw.indexOf('/');
    if (slash >= 0) {
      var b = raw.slice(slash + 1).trim();
      raw = raw.slice(0, slash).trim();
      if (SEMI[b] != null) bassPc = SEMI[b];
    }
    var m = /^([A-G][#b]?)(.*)$/.exec(raw);
    var root = m ? m[1] : 'C';
    var q = m ? m[2] : '';
    var pc = SEMI[root];
    if (pc == null) pc = 0;
    var third = 4, fifth = 7, minor = false, ints = [0, 4, 7];
    if (q === 'm') { third = 3; fifth = 7; minor = true; ints = [0, 3, 7]; }
    else if (q === 'm7') { third = 3; fifth = 10; minor = true; ints = [0, 3, 7, 10]; }
    else if (q === 'maj7') { third = 4; fifth = 11; ints = [0, 4, 7, 11]; }
    else if (q === '7') { third = 4; fifth = 10; ints = [0, 4, 7, 10]; }
    else if (q === 'sus4') { third = 5; fifth = 7; ints = [0, 5, 7]; }
    else if (q === 'dim') { third = 3; fifth = 6; ints = [0, 3, 6]; }
    else if (q === 'aug') { third = 4; fifth = 8; ints = [0, 4, 8]; }
    else if (q === '6') { third = 4; fifth = 9; ints = [0, 4, 7, 9]; }
    return { pc: pc, bassPc: bassPc, minor: minor, third: third, fifth: fifth, ints: ints, name: raw };
  };

  function numBeats(s) {
    if (s.indexOf('/') >= 0) {
      var ab = s.split('/');
      return parseFloat(ab[0]) / parseFloat(ab[1]);
    }
    return parseFloat(s);
  }

  BS.parseMelody = function (str) {
    var out = [], tot = 0;
    String(str).trim().split(/\s+/).forEach(function (tok) {
      var p = tok.split(':');
      var beats = p.length > 1 ? numBeats(p[1]) : 1;
      if (!isFinite(beats) || beats <= 0) beats = 1;
      out.push({ midi: p[0] === 'R' ? null : BS.noteToMidi(p[0]), beats: beats, rest: p[0] === 'R' });
      tot += beats;
    });
    return { notes: out, beats: tot };
  };

  /* 박자표 [분자, 분모] → { beatsPerBar, beatUnit, num, den } */
  BS.timeSigOf = function (song) {
    var ts = song && song.timeSig;
    var num = 4, den = 4;
    if (Object.prototype.toString.call(ts) === '[object Array]' && ts.length >= 2) {
      num = parseInt(ts[0], 10) || 4;
      den = parseInt(ts[1], 10) || 4;
    } else if (typeof ts === 'string') {
      var m = /^(\d+)\s*\/\s*(\d+)$/.exec(ts.trim());
      if (m) { num = parseInt(m[1], 10); den = parseInt(m[2], 10); }
    } else if (song && song.beatsPerBar) {
      num = parseInt(song.beatsPerBar, 10) || 4;
    }
    return { num: num, den: den, beatsPerBar: num, beatUnit: den };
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

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* 강박 위치: 4/4 = 0, 2박 / 3/4·3/8 = 0 (으뜸박) / 2/4 = 0, 1박 */
  function isStrongPos(barPos, beatsPerBar) {
    if (Math.abs(barPos) < 1e-6) return true;
    if (beatsPerBar === 2) return Math.abs(barPos - 1) < 1e-6;
    if (beatsPerBar === 4) return Math.abs(barPos - 2) < 1e-6;
    return false;
  }

  /* ---------- 차트 생성 ---------- */
  BS.buildChart = function (song) {
    var level = BS.levelOf(song.level);
    var ts = BS.timeSigOf(song);
    var beatsPerBar = ts.beatsPerBar, beatUnit = ts.beatUnit;
    var beat = 60 / song.bpm;
    var barDur = beat * beatsPerBar;
    var leadIn = barDur;
    var bars = song.bars;
    var totalBeats = bars * beatsPerBar;
    var mel = BS.parseMelody(song.melody);
    var events = [], melEvents = [], restSpans = [];
    var i, b, c, cur, posB, mn, dBeats;

    /* 1) 멜로디 이벤트 (곡 길이만큼 반복) + 쉼표 구간 기록 */
    var cycles = Math.ceil(totalBeats / mel.beats - 1e-9);
    for (c = 0; c < cycles; c++) {
      cur = 0;
      for (i = 0; i < mel.notes.length; i++) {
        mn = mel.notes[i];
        posB = c * mel.beats + cur;
        if (posB >= totalBeats - 1e-9) break;
        var endB = Math.min(posB + mn.beats, totalBeats);
        if (mn.midi != null) {
          dBeats = endB - posB;
          var ev = {
            t: leadIn + posB * beat, k: 'mel', midi: mn.midi, dur: dBeats * beat,
            beats: mn.beats, posB: posB, bar: Math.floor(posB / beatsPerBar + 1e-9),
            barPos: posB - Math.floor(posB / beatsPerBar + 1e-9) * beatsPerBar
          };
          events.push(ev);
          melEvents.push(ev);
        } else {
          restSpans.push({ b0: posB, b1: endB, t0: leadIn + posB * beat, t1: leadIn + endB * beat });
        }
        cur += mn.beats;
      }
    }
    melEvents.sort(function (a, b2) { return a.t - b2.t; });

    /* 2) 노트 — 실제 멜로디 온셋에서만 생성 (쉼표 위에는 절대 안 떨어진다) */
    var selected = []; /* { ev, double } */
    var lastDoublePos = -1e9;
    var minGapBeats;

    if (level.id === 'easy') {
      /* 주요 음(긴 음·강박)만, 최소 1박 간격 */
      minGapBeats = 1.0;
      var lastPos = -1e9;
      for (i = 0; i < melEvents.length; i++) {
        var e = melEvents[i];
        var strong = isStrongPos(e.barPos, beatsPerBar);
        var ok = (e.beats >= 1 - 1e-9) || (strong && e.beats >= 0.5 - 1e-9);
        if (!ok) continue;
        if (e.posB - lastPos < minGapBeats - 1e-6) continue;
        selected.push({ ev: e, double: false });
        lastPos = e.posB;
      }
    } else if (level.id === 'medium') {
      /* 멜로디 리듬 대부분 — 긴 음·강박은 반드시, 나머지는 약 0.28초 간격 이상으로 채움 */
      minGapBeats = clamp(0.28 / beat, 0.25, 0.5);
      var mark = [];
      for (i = 0; i < melEvents.length; i++) {
        var me = melEvents[i];
        if (me.beats >= 0.5 - 1e-9 || isStrongPos(me.barPos, beatsPerBar)) mark[i] = true;
      }
      var picked = [];
      for (i = 0; i < melEvents.length; i++) if (mark[i]) picked.push(melEvents[i]);
      for (i = 0; i < melEvents.length; i++) {
        if (mark[i]) continue;
        var cand = melEvents[i], near = false, j;
        for (j = 0; j < picked.length; j++) {
          if (Math.abs(cand.posB - picked[j].posB) < minGapBeats - 1e-6) { near = true; break; }
        }
        if (!near) { picked.push(cand); mark[i] = true; }
      }
      picked.sort(function (a, b2) { return a.posB - b2.posB; });
      for (i = 0; i < picked.length; i++) {
        var pe = picked[i];
        var dbl = false;
        if (pe.beats >= 1 - 1e-9 && pe.posB - lastDoublePos >= 8 - 1e-6) {
          dbl = true; lastDoublePos = pe.posB;
        }
        selected.push({ ev: pe, double: dbl });
      }
    } else {
      /* 고급 — 멜로디의 모든 음(16분·셋잇단·싱코페이션 포함)을 충실히 */
      for (i = 0; i < melEvents.length; i++) {
        var he = melEvents[i];
        var hdbl = false;
        if ((he.beats >= 1 - 1e-9 || Math.abs(he.barPos) < 1e-6) && he.posB - lastDoublePos >= 8 - 1e-6) {
          hdbl = true; lastDoublePos = he.posB;
        }
        selected.push({ ev: he, double: hdbl });
      }
    }

    /* 3) 레인 배치: 단음은 왼발/오른발 번갈아, 두 발 동시(double)는 양쪽 레인 */
    var notes = [], nextLane = 0, k = 0;
    for (i = 0; i < selected.length; i++) {
      var s = selected[i], ev = s.ev;
      if (s.double) {
        notes.push({ i: k++, t: ev.t, lane: 0, double: true, beats: ev.beats, posB: ev.posB, bar: ev.bar, barPos: ev.barPos, midi: ev.midi });
        notes.push({ i: k++, t: ev.t, lane: 1, double: true, beats: ev.beats, posB: ev.posB, bar: ev.bar, barPos: ev.barPos, midi: ev.midi });
        nextLane = 1 - nextLane;
      } else {
        notes.push({ i: k++, t: ev.t, lane: nextLane, double: false, beats: ev.beats, posB: ev.posB, bar: ev.bar, barPos: ev.barPos, midi: ev.midi });
        nextLane = 1 - nextLane;
      }
    }
    notes.sort(function (a, b2) { return a.t - b2.t || a.lane - b2.lane; });
    for (i = 0; i < notes.length; i++) notes[i].i = i;

    var lanes = [[], []];
    for (i = 0; i < notes.length; i++) {
      notes[i].lanePos = lanes[notes[i].lane].length;
      lanes[notes[i].lane].push(notes[i]);
    }

    /* 4) 준비 박자(카운트인) — 곡의 박자(beatsPerBar)에 맞춰 한 마디 */
    var countLabels;
    if (beatsPerBar >= 4) countLabels = ['3', '2', '1', '고!'];
    else if (beatsPerBar === 3) countLabels = ['3', '2', '고!'];
    else if (beatsPerBar === 2) countLabels = ['3', '고!'];
    else countLabels = ['3', '고!'];
    for (i = 0; i < beatsPerBar; i++) {
      events.push({ t: i * beat, k: 'count', last: i === beatsPerBar - 1, label: countLabels[Math.min(i, countLabels.length - 1)] });
    }

    /* 5) 반주 — 베이스·코드·박자 클릭 모두 beatsPerBar 기준 (4 하드코딩 없음) */
    for (b = 0; b < bars; b++) {
      var chSpec = String(song.chords[b % song.chords.length]).trim();
      var segs = chSpec.split(/\s+/);
      var bt = leadIn + b * barDur;
      if (segs.length === 1) {
        var ch = BS.parseChord(segs[0]);
        var bass = 36 + (ch.bassPc != null ? ch.bassPc : ch.pc);
        var base = 48 + ch.pc;
        var triad = [base, base + ch.third, base + ch.fifth];
        events.push({ t: bt, k: 'bass', midi: bass, dur: beat * 0.9 });
        if (beatsPerBar === 4) {
          events.push({ t: bt + beat * 2, k: 'bass', midi: bass, dur: beat * 0.9 });
          events.push({ t: bt + beat, k: 'chord', midis: triad, dur: beat * 0.42 });
          events.push({ t: bt + beat * 3, k: 'chord', midis: triad, dur: beat * 0.42 });
        } else if (beatsPerBar === 3) {
          /* 3박 계열: 1박 베이스, 2·3박 가벼운 코드 */
          events.push({ t: bt + beat, k: 'chord', midis: triad, dur: beat * 0.42 });
          events.push({ t: bt + beat * 2, k: 'chord', midis: triad, dur: beat * 0.42 });
        } else {
          /* 2/4: 1박 베이스, 2박 코드 */
          events.push({ t: bt + beat, k: 'chord', midis: triad, dur: beat * 0.42 });
        }
      } else {
        /* 한 마디에 여러 코드(예: 4/4 의 반마디 코드 진행 'D A') */
        var segDur = barDur / segs.length;
        for (var sg = 0; sg < segs.length; sg++) {
          var c2 = BS.parseChord(segs[sg]);
          var bass2 = 36 + (c2.bassPc != null ? c2.bassPc : c2.pc);
          var base2 = 48 + c2.pc;
          var triad2 = [base2, base2 + c2.third, base2 + c2.fifth];
          var st = bt + sg * segDur;
          events.push({ t: st, k: 'bass', midi: bass2, dur: segDur * 0.85 });
          events.push({ t: st + segDur * 0.5, k: 'chord', midis: triad2, dur: Math.min(beat * 0.42, segDur * 0.4) });
        }
      }
      /* 박자 클릭: 분모가 8인 곡(3/8)은 8분음표마다, 그 밖은 반 박마다 갈라친다 */
      var sub = (beatUnit === 8) ? 1 : 0.5;
      var steps = Math.round(beatsPerBar / sub);
      for (i = 0; i < steps; i++) {
        var bp2 = i * sub;
        var onBeat = Math.abs(bp2 - Math.round(bp2)) < 1e-9;
        var kickHere = (i === 0) || (beatsPerBar === 4 && Math.abs(bp2 - 2) < 1e-9);
        if (kickHere) events.push({ t: bt + bp2 * beat, k: 'kick' });
        else events.push({ t: bt + bp2 * beat, k: 'tick', accent: onBeat });
      }
    }

    events.sort(function (a, b2) { return a.t - b2.t; });

    return {
      song: song, level: level, bpm: song.bpm,
      timeSig: ts, beatsPerBar: beatsPerBar, beatUnit: beatUnit,
      beat: beat, barDur: barDur, leadIn: leadIn, bars: bars,
      countLabels: countLabels,
      duration: leadIn + bars * barDur,
      endTime: leadIn + bars * barDur + 0.9,
      notes: notes, lanes: lanes, events: events,
      melEvents: melEvents, restSpans: restSpans,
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
