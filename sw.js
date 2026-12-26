const CACHE = 'solnechny-park-v2';
const CORE = ['park.html', 'park-menu.css', 'park-photo.css', 'park-world.css', 'park/albedo.webp', 'park/ground.png?v=20261020-approach2'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const isFresh = /\.(html|js|css|json)$/.test(url.pathname) || url.pathname.endsWith('/');
  if (isFresh) {
    e.respondWith(
      fetch(e.request).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone())).catch(() => {});
        return res;
      }).catch(() => caches.match(e.request))
    );
    return;
  }
  const immutable = /\.(webp|png|jpg|mp3|bin\.gz)$/.test(url.pathname);
  if (!immutable) return;
  e.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        if (res && res.ok) cache.put(e.request, res.clone());
        return res;
      }))
    )
  );
});
