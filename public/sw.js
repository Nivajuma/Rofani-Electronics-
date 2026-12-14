const SW_APP_VERSION = '__ROFANI_APP_VERSION__';
const SW_BUILD_ID = '__ROFANI_BUILD_ID__';
const CACHE_NAME = `rofani-pos-offline-${SW_APP_VERSION}-${SW_BUILD_ID}`;
const ASSETS_TO_CACHE = ['/', '/index.html', '/manifest.json'];

const isDevHost = () => {
  const host = self.location.hostname || '';
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-')
  );
};

const shouldBypassRequest = (url) => {
  if (url.origin !== self.location.origin) return true;
  if (isDevHost()) return true;
  const p = url.pathname;
  if (
    p === '/version.json' ||
    p === '/sw.js' ||
    p.startsWith('/api/') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/@vite') ||
    p.startsWith('/@react-refresh') ||
    p.startsWith('/@fs/') ||
    p.startsWith('/@id/')
  ) {
    return true;
  }
  if (url.searchParams.has('v') || url.searchParams.has('t') || url.searchParams.has('import')) {
    return true;
  }
  return false;
};

self.addEventListener('install', (event) => {
  // Always activate the latest Vercel deployment immediately
  self.skipWaiting();
  if (!isDevHost()) {
    event.waitUntil(
      caches
        .open(CACHE_NAME)
        .then((cache) =>
          cache.addAll(
            ASSETS_TO_CACHE.map((assetUrl) => new Request(assetUrl, { cache: 'reload' }))
          )
        )
        .catch(() => {})
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map((cache) => {
            if (isDevHost() || cache !== CACHE_NAME) {
              return caches.delete(cache);
            }
            return Promise.resolve(false);
          })
        );
      } catch {
        // Ignore cache cleanup errors
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  if (shouldBypassRequest(url)) {
    return;
  }

  const isNavigation = event.request.mode === 'navigate';
  const networkRequest = isNavigation
    ? new Request(event.request, { cache: 'no-cache' })
    : event.request;

  event.respondWith(
    fetch(networkRequest)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }
        if (isNavigation) {
          const indexFallback = await caches.match('/index.html');
          if (indexFallback) {
            return indexFallback;
          }
        }
        return Response.error();
      })
  );
});
