// Keeps the guide usable without a connection. Pages come from the network first, so edits show up at once.
const CACHE = 'guide-{{version}}';
const FILES = {{files}};
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('guide-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // Slow network: show the saved copy after 3 seconds instead of a blank screen.
    e.respondWith((async () => {
      const saved = await caches.match('./');
      const fresh = fetch(request).then(async r => {
        if (r.ok) (await caches.open(CACHE)).put('./', r.clone());
        return r.ok || !saved ? r : saved;
      });
      if (!saved) return fresh;
      fresh.catch(() => {});
      return Promise.race([fresh.catch(() => saved), new Promise(r => setTimeout(r, 3000, saved))]);
    })());
    return;
  }
  e.respondWith(caches.match(request).then(hit => hit || fetch(request)));
});
