/* ============================================================
   아이들 일정 · 비스킷 — Service Worker (sw.js)
   ------------------------------------------------------------
   · 같은 출처(앱 파일·아이콘·MP3 스프라이트)만 캐시합니다.
   · Supabase 등 외부 API 와 /rest/v1 요청은 절대 가로채거나 캐시하지 않습니다.
   · 모든 경로는 self.registration.scope 기준 상대 경로 → GitHub Pages 의
     /<repo>/ 하위 경로와 루트 도메인 모두에서 그대로 동작합니다.
   · 앱 파일을 수정해 배포할 때는 아래 VERSION 을 올려 주세요.
     (브라우저가 sw.js 변경을 감지해 새 캐시로 교체합니다)
   ============================================================ */
'use strict';

/* v1.6.2: 려은 1/4(월) 필독서 보강 17:10–18:40 추가 (rye_reading_jan4) */
/* v1.6.1: 려은 1/5(화) 할아버지수학 17:00–19:00 추가 (rye_grandmath_jan5 · 종료 시각 확인 필요) */
/* v1.6.0: 🐱 비스킷 테트리스 (고양이 블록 특별판) 추가 — biscuit-tetris/ (core.js·sprites.js·game.js·styles.css) · 메인/려은/여립 화면에 게임 버튼 추가 · bt_* 동기화 */
/* v1.5.7: 여립 할아버지수학 구간별 시간(1/4·1/6 15:00–17:00 · 1/8~2/26 평일 10:00–12:00 · 3/1~ 월·수 15:30–17:30) · 2027년 공식 공휴일 24일 빨간날 표시 + 공휴일 전체 학원 자동 휴강 */
/* v1.5.6: 려은 할아버지수학 1/1·1/6 제외 · 논술2 1/6부터 수 17:10(1/7 목 삭제) · 1/2(토) 미술 14:00–16:00 · 1/11(월) 영어글쓰기 보강 17:10–18:40 · 2/23(화) 영어글쓰기·2/24(수) 논술2 휴강 */
/* v1.5.5: 주간 캘린더 일~토 7일 한 화면에 맞춤 (min-width 500 제거 · 시간축 22px · 간격 2px · 긴 제목 자동 축소) */
/* v1.5.4: 주간 캘린더 요일 헤더를 가로 스크롤 영역 안으로 옮겨 컬럼과 0px 오차로 정렬 (gap 3px 통일) · 1/30~2/1 스키장(려은·여립) · 1/30 미술·야구 휴강 · 2/1 논술1·할아버지수학 휴강 · 여립 야구 토 10:00–12:00 추가 */
/* v1.5.3: 려은 논술2 12/31(목)·1/7(목) 15:30–17:00(1/7 휴강) · 1/2(토) 영어글쓰기 09:30–11:00·필독서 11:30–13:00 · 1/7(목) 반송여중 예비소집일 14:00–15:00 추가 */
/* v1.5.2: 홈 화면 아이콘을 비스킷 실제 사진 얼굴 크롭으로 교체 */
/* v1.5.1: 여립 1/3부터 올림영어 화·목·금 15:00–17:00 · 할아버지수학 월·수 15:00–17:00 */
const VERSION = 'v1.6.2';
const CACHE_PREFIX = 'pwa-kids-';
const CACHE = CACHE_PREFIX + VERSION;

const ASSETS = [
  './',
  './index.html',
  './rye.html',
  './yeo.html',
  './styles.css',
  './config.js',
  './sync.js',
  './data.js',
  './game-lock.js',
  './game-gate.js',
  './hanja-strokes.js',
  './audio.js',
  './sound.js',
  './stroke-lab.js',
  './app.js',
  './manifest.json',
  './manifest-rye.json',
  './manifest-yeo.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png',
  './audio/rye_words.mp3',
  './audio/yeo_pron_us.mp3',
  './audio/yeo_pron_gb.mp3',
  './audio/yeo_pron_in.mp3',
  './audio/yeo_words.mp3',
  './biscuit-jump/',
  './biscuit-jump/index.html',
  './biscuit-jump/styles.css',
  './biscuit-jump/sprites.js',
  './biscuit-jump/sound.js',
  './biscuit-jump/game.js',
  './biscuit-scratch/',
  './biscuit-scratch/index.html',
  './biscuit-scratch/styles.css',
  './biscuit-scratch/songs.js',
  './biscuit-scratch/game.js',
  './biscuit-scratch/art/starry-night.webp',
  './biscuit-scratch/art/sunflowers.webp',
  './biscuit-scratch/art/pyramids-sphinx.webp',
  './biscuit-scratch/art/mona-lisa.webp',
  './biscuit-scratch/art/eiffel-tower.webp',
  './biscuit-scratch/art/pearl-earring-girl.webp',
  './biscuit-scratch/art/the-thinker.webp',
  './biscuit-scratch/art/statue-of-liberty.webp',
  './biscuit-scratch/art/water-lilies.webp',
  './biscuit-scratch/art/the-scream.webp',
  './biscuit-scratch/art/creation-hands.webp',
  './biscuit-scratch/art/great-wave.webp',
  './biscuit-scratch/art/van-gogh-self-portrait.webp',
  './biscuit-scratch/art/napoleon-alps.webp',
  './biscuit-scratch/art/biscuit-mona-lisa.webp',
  './biscuit-tetris/',
  './biscuit-tetris/index.html',
  './biscuit-tetris/styles.css',
  './biscuit-tetris/core.js',
  './biscuit-tetris/sprites.js',
  './biscuit-tetris/game.js'
];

function absolute(path) {
  return new URL(path, self.registration.scope).href;
}

/* ---------- install: 셸 자산 미리 받아 두기 ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(async (path) => {
      const url = absolute(path);
      try {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res.clone());
      } catch (e) { /* 한 파일이 실패해도 나머지는 캐시 */ }
    }));
    await self.skipWaiting();
  })());
});

/* ---------- activate: 예전 버전 캐시 정리 ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event && event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/* ---------- fetch ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* 외부 출처(Supabase·폰트 CDN 등)와 동기화 API는 손대지 않고 그대로 통과 */
  if (url.origin !== self.location.origin) return;
  if (/(^|\/)(rest|auth|realtime|storage)\/v1\//.test(url.pathname)) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  /* 페이지 이동(HTML): 네트워크 우선 → 오프라인이면 캐시 셸 */
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (e) {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const shell = await cache.match(absolute('./index.html'));
        if (shell) return shell;
        return new Response(
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<body style="font-family:-apple-system,\'Apple SD Gothic Neo\',sans-serif;padding:40px 24px;text-align:center;color:#133c3c;background:#f4f5f2">' +
          '<h2 style="margin:0 0 8px">오프라인이에요</h2><p style="color:#6b7876">처음 한 번은 인터넷에 연결해 앱을 열어 주세요.</p></body>',
          { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  /* 정적 자산: 캐시 우선(빠른 실행) + 뒤에서 조용히 갱신 */
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      /* 주의: event.waitUntil 은 dispatch 가 끝난 뒤(await 다음) 호출하면
         InvalidStateError 가 날 수 있으므로 여기서는 기다리지 않고 조용히 갱신만 한다 */
      try {
        fetch(req).then((fresh) => {
          if (fresh && fresh.ok) return cache.put(req, fresh.clone());
          return null;
        }).catch(() => {});
      } catch (e) {}
      return hit;
    }
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) cache.put(req, fresh.clone()).catch(() => {});
      return fresh;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
