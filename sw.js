// Service worker: makes the installed game open offline. Registered by src/ui/appShell.js (not on the dev server).
//  - The game's own code and pages: network first, so a new version shows up at once; the saved copy only when offline.
//  - Models, icons, textures: the saved copy at once, refreshed in the background.
//  - Three.js from the CDN: its address holds the version, so a saved copy never goes stale.
const CACHE = 'sgd-v1';
const CDN = 'https://cdn.jsdelivr.net/npm/three@';
const SCOPE = self.registration.scope;

const keepable = (url) => url.startsWith(SCOPE) || url.startsWith(CDN);

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Only our own old caches: other projects on the same github.io address keep theirs.
  for (const k of await caches.keys()) if (k.startsWith('sgd-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// The page sends what it loaded before the worker existed (the first visit).
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(e.data.urls.filter(keepable).map(async (url) => {
      if (await cache.match(url)) return;
      try { const r = await fetch(url); if (r.ok) await cache.put(url, r); } catch { /* offline: next time */ }
    }));
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e, url = request.url;
  if (request.method !== 'GET' || !keepable(url) || request.headers.has('range')) return;
  if (url.startsWith(CDN)) e.respondWith(savedFirst(request));
  else if (url.startsWith(SCOPE + 'assets/') && !url.endsWith('.json')) e.respondWith(savedFirst(request, e));
  else e.respondWith(networkFirst(request));
});

async function load(request, cache) {
  const r = await fetch(request);
  if (r.ok) await cache.put(request, r.clone());
  return r;
}

async function savedFirst(request, refresh) {
  const cache = await caches.open(CACHE), hit = await cache.match(request);
  if (!hit) return load(request, cache);
  refresh?.waitUntil(load(request, cache).catch(() => {}));
  return hit;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try { return await load(request, cache); } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}
