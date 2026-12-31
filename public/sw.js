// Keeps the app usable offline. Books are not here: they live in the browser's own storage.
const CACHE = 'bookreader-1';
const ENGINE = ['js', 'wasm'].map((ext) => `./engine/stockfish-19-lite-single.${ext}`);

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const html = await (await fetch('./', { cache: 'reload' })).text();
  const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(['./', ...new Set(assets), ...ENGINE]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    // Built assets have a hash in their name, so a saved copy is never stale.
    if (saved && url.pathname.includes('/assets/')) return saved;
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) await cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
