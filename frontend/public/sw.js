// Offline navigation serves a small read-only page. Never cache API or auth responses.
const cacheName = 'vaadatrack-public-v1';
const assets = ['/offline.html','/offline.js','/icon-192.png'];
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(assets))
));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('vaadatrack-public-') && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/offline.html',{cacheName})));
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.match(req,{cacheName}).then(hit => hit || fetch(req)));
  }
});
