/* Service Worker do Finanças — Offline-First (App Shell Cache-First + API Network-First).
 *
 * Estratégia:
 *   - /api/auth/*, /api/health, /api/reports/monthly/csv -> sempre rede (nunca cacheados)
 *   - Demais GET /api/* -> Network-First (timeout 4s) com fallback em `financas-api-v1`
 *   - Navegação (SPA)   -> Cache-First (`/index.html`) com revalidação em segundo plano
 *   - Estáticos (/assets/*, ícones, manifest) -> Cache-First em `financas-static-<build>`
 */

const STATIC_CACHE = 'financas-static-__SW_BUILD__';
const API_CACHE = 'financas-api-v1';
const PRECACHE_ASSETS = /*__PRECACHE_ASSETS__*/[];
const API_TIMEOUT_MS = 4000;

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/images/bg-market-bull.jpg',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  ...PRECACHE_ASSETS,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== API_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function withCacheHitHeader(response) {
  const headers = new Headers(response.headers);
  headers.set('X-Financas-Cache', 'HIT');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleApiGet(request, url) {
  try {
    const response = await fetchWithTimeout(request, API_TIMEOUT_MS);
    if (response.ok) {
      const cache = await caches.open(API_CACHE);
      await cache.put(url.href, response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(API_CACHE);
    const cached = await cache.match(url.href, { ignoreVary: true });
    return cached ? withCacheHitHeader(cached) : Response.error();
  }
}

async function handleStatic(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  if (
    url.pathname.startsWith('/api/auth/') ||
    url.pathname === '/api/health' ||
    url.pathname === '/api/reports/monthly/csv'
  ) {
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(handleApiGet(request, url));
    return;
  }

  if (request.mode === 'navigate') {
    const networkPromise = fetch(request)
      .then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          await cache.put('/index.html', response.clone());
        }
        return response;
      })
      .catch(() => null);

    event.waitUntil(networkPromise);
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = (await cache.match('/index.html')) || (await cache.match('/'));
        if (cached) return cached;
        const networkResponse = await networkPromise;
        return networkResponse ?? Response.error();
      }),
    );
    return;
  }

  event.respondWith(handleStatic(request));
});
