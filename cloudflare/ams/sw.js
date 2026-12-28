/* TOEFL House AMS service worker.
 * Only same-origin static application assets are cached. API responses and
 * authenticated user data always stay on the network and are never cached.
 */
const CACHE = 'toefl-ams-static-v8';
const ASSET_BASE = new URL('./', self.location.href);
const assetUrl = (path) => new URL(path, ASSET_BASE).href;
const ASSETS = [
  './', 'index.html', 'styles.css', 'ams.js', 'data.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png'
].map(assetUrl);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing asset must not block installation of the whole shell.
    await Promise.allSettled(ASSETS.map((asset) => cache.add(asset)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function networkFirst(request, fallback) {
  try {
    // Navigation responses are not cached: the install-time shell is enough for
    // offline use, and authenticated responses never enter Cache Storage.
    return await fetch(request);
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (fallback) {
      const shell = await caches.match(fallback);
      if (shell) return shell;
    }
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const scopedApiPath = new URL('api/', ASSET_BASE).pathname;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') ||
      url.pathname === scopedApiPath.slice(0, -1) || url.pathname.startsWith(scopedApiPath)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, assetUrl('index.html')));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});
