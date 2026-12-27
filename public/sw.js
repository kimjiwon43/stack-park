/* global self, caches, fetch, URL */
// Stack Park PWA shell: scoped to this deployment, never intercepts other apps or third-party requests.
const scope = new URL(self.registration.scope);
const cachePrefix = 'stack-park-pwa-' + encodeURIComponent(scope.pathname) + '-';
const cacheName = cachePrefix + '1';
const shell = ['.', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'].map(path =>
  new URL(path, scope).href
);
const inScope = url => url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
const isBuiltAsset = url => inScope(url) && url.pathname.slice(scope.pathname.length).startsWith('assets/');
const isShell = url => shell.includes(url.href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const response = await fetch(shell[0], { cache: 'reload' });
    if (!response.ok) throw new Error('Stack Park shell unavailable');
    // Vite writes fingerprinted same-origin JS and CSS URLs into the generated HTML.
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
      .map(match => new URL(match[1], scope)).filter(isBuiltAsset).map(url => url.href);
    await cache.addAll([...shell.slice(1), ...new Set(assets)]);
    await cache.put(shell[0], response);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !inScope(url)) return;
  if (request.mode === 'navigate') {
    // Only the game entry point is an offline navigation; privacy and other pages remain untouched.
    if (url.pathname !== scope.pathname && url.pathname !== new URL('index.html', scope).pathname) return;
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(request);
        if (!url.search && response.ok) await cache.put(shell[0], response.clone()).catch(() => {});
        return response;
      } catch (error) {
        return (await cache.match(shell[0])) || Promise.reject(error);
      }
    })());
    return;
  }
  if (!isBuiltAsset(url) && !isShell(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      return (await cache.match(request)) || Promise.reject(error);
    }
  })());
});
