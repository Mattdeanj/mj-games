/* Naval Warfare offline worker.
 *
 * Keeps a copy of everything a local game needs (the page, rules, shared
 * scripts, pictures) so the game opens and plays with no connection.
 * Served by the server at <base>/offline-sw.js with the build version filled
 * in, so each deploy installs a fresh copy. Online-only requests (sign-in,
 * rooms, push, socket traffic) are never cached.
 */
const OFFLINE_VERSION = '__OFFLINE_VERSION__';
const CACHE_PREFIX = 'nw-offline-';
const CACHE_NAME = `${CACHE_PREFIX}${OFFLINE_VERSION}`;
const BASE = new URL('./', self.location).pathname; // e.g. "/" or "/navalwarfare/"
// The game also opens at the base without its trailing slash ("/navalwarfare").
const BASE_ROOT = BASE.length > 1 ? BASE.slice(0, -1) : BASE;
const NETWORK_TIMEOUT_MS = 3500;

// Paths (under BASE) that are safe to keep offline.
const STATIC_PREFIXES = ['client/', 'rules/', 'shared/'];
const STATIC_FILES = ['socket.io/socket.io.js'];

function relativePath(url) {
  if (url.pathname === BASE_ROOT) return '';
  return url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null;
}

function isPagePath(path) {
  return path === '' || path === 'index.html';
}

function isStaticPath(path) {
  return STATIC_PREFIXES.some((prefix) => path.startsWith(prefix)) || STATIC_FILES.includes(path);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch(`${BASE}offline-manifest.json`, { cache: 'no-store' });
    const { files = [] } = await response.json();
    // One file failing (a flaky network) shouldn't block the rest.
    await Promise.all(files.map(async (file) => {
      try {
        const fileResponse = await fetch(file, { cache: 'reload' });
        if (fileResponse.ok) await cache.put(file, fileResponse);
      } catch {
        // Picked up later by the fetch handler.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

/** Fresh copy when online (and keep it); the saved copy when offline or slow. */
async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await withTimeout(fetch(request), NETWORK_TIMEOUT_MS);
    if (response.ok) cache.put(cacheKey, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(cacheKey, { ignoreSearch: true });
    if (cached) return cached;
    throw error;
  }
}

/** Pictures and icons only change with a deploy, which refreshes the whole cache. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = relativePath(url);
  if (path === null) return;

  if (request.mode === 'navigate' && isPagePath(path)) {
    event.respondWith(networkFirst(request, BASE));
    return;
  }
  if (!isStaticPath(path)) return; // sign-in, rooms, push, socket traffic: network only
  if (path.startsWith('client/assets/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  // Rules and shared scripts must match the page's code, so prefer the network.
  event.respondWith(networkFirst(request, url.pathname));
});
