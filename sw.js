/* PTSR Digital Journal – offline service worker (no build step, no network after first load) */
const CACHE = 'ptsr-shell-v1';
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './assets/college-logo.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './fonts/NotoSerif-Regular.ttf', './fonts/NotoSerif-Bold.ttf', './fonts/NotoSansDevanagari-Regular.ttf'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function notify(msg) {
  const cs = await self.clients.matchAll({ includeUncontrolled: true });
  cs.forEach((c) => c.postMessage(msg));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/index.html');
  if (isNav) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./index.html', { ignoreSearch: true }) || await cache.match(req, { ignoreSearch: true });
      const refresh = fetch(req).then(async (res) => {
        if (res && res.ok) {
          const copy = res.clone();
          if (cached) {
            const [a, b] = await Promise.all([cached.clone().text(), res.clone().text()]);
            if (a !== b) notify({ type: 'UPDATE_READY' });
          }
          await cache.put('./index.html', copy);
        }
        return res;
      }).catch(() => null);
      if (cached) { e.waitUntil(refresh); return cached; }
      const res = await refresh;
      return res || new Response('Offline', { status: 503 });
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('', { status: 504 });
    }
  })());
});
