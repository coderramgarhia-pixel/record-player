const CACHE = 'record-player-web-1';
const FILES = ['./', 'style.css', 'tags.js', 'app.js', 'manifest.webmanifest', 'icon-512.png', '../bricolage.woff2', '../icon.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Serve from the cache straight away, refresh it in the background: an edit shows up on the second load.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fresh = fetch(e.request).then(async r => {
    if (r.status === 200) await (await caches.open(CACHE)).put(e.request, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fresh));
});
