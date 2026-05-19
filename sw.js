const CACHE_NAME = 'writeverse-v1';
const OFFLINE_URL = '/offline.html';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/login.html',
  '/register.html',
  '/explore.html',
  '/journal.html',
  '/css/global.css',
  '/css/components.css',
  '/css/pages.css',
  '/js/firebase-config.js',
  '/js/auth.js',
  '/js/posts.js',
  '/js/utils.js',
  '/manifest.json',
  '/images/icon-192.png',
  '/images/icon-512.png',
  OFFLINE_URL
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.map((key) => {
        if (key !== CACHE_NAME) return caches.delete(key);
        return Promise.resolve();
      })
    ))).then(() => self.clients.claim())
  );
});

function isStaticResource(request) {
  return /\.(?:js|css|png|jpg|jpeg|svg|gif|woff2?)$/.test(request.url);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Network-first for navigation (HTML) and Firebase API calls
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html') || url.hostname.includes('firebase.googleapis.com')) {
    event.respondWith((async () => {
      try {
        const networkResponse = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, networkResponse.clone().catch(() => {}));
        return networkResponse;
      } catch (err) {
        const cached = await caches.match(request);
        return cached || caches.match(OFFLINE_URL);
      }
    })());
    return;
  }

  // Cache-first for static assets (CSS/JS/images)
  if (isStaticResource(request)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone().catch(() => {}));
        return response;
      } catch (err) {
        return cached || new Response('', { status: 503, statusText: 'Service Unavailable' });
      }
    })());
    return;
  }

  // Default: try network, fall back to cache
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (err) {
      return await caches.match(request) || caches.match(OFFLINE_URL);
    }
  })());
});
const CACHE_NAME = 'writeverse-v1';
const urlsToCache = [
    '/',
    '/index.html',
    '/css/global.css',
    '/css/components.css',
    '/css/pages.css',
    '/js/utils.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(urlsToCache))
    );
});

self.addEventListener('fetch', (event) => {
    event.respondWith(
        caches.match(event.request)
            .then((response) => response || fetch(event.request))
    );
});