/* 우리 가족 달력(출시판) — /family-calendar-app/ 범위에서만 동작하는 오프라인 캐시
   ⚠️ 캐시 이름 접두사(fc-app-)를 라이브 앱(family-calendar-)과 다르게 두어,
      같은 도메인에 함께 올라가도 서로의 오프라인 캐시를 지우지 않게 했습니다. */
const CACHE_PREFIX = 'fc-app-';
const CACHE = CACHE_PREFIX + 'v3';
const ASSETS = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js',
  'styles.css', 'extra.css', 'polish.css', 'app.js', 'cloud.js',
  'extra-cloud.js', 'extra.js', 'voice.js', 'paste.js', 'media.js', 'lunar.js', 'vaccines.js',
  'neis-config.js', 'neis.js', 'share.js', 'ics.js',
  'notice-cloud.js', 'notice.js', 'notice.css', 'firebase-config.js', 'privacy.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== 'opaque') cache.put(request, response.clone());
      return response;
    } catch (err) {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const fallback = await cache.match(new URL('index.html', self.registration.scope).href);
        if (fallback) return fallback;
      }
      return Response.error();
    }
  })());
});
