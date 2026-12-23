// Service worker: app shell from the cache, data (/v2/) and pages network first,
// offline the last version from the cache.
const VERSION = 'wx-v2-3';
const FRESH_MS = 30_000; // data this young comes from the cache (uploads come at most once a minute)
const DATA = /\/(v2\/|llms\.txt)/;
const STATIC = /\/(assets|fonts)\/|\/img\/(?!cam\/)/; // webcam (/img/cam/) never from the cache

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()),
));

/** Put a response into the cache. The copy must be made at once, before the page reads the body. */
function store(req, res) {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (DATA.test(req.url)) {
    // data: < 30 s old → straight from the cache, else network first, offline the cache
    e.respondWith(caches.match(req).then((hit) => {
      const age = hit ? Date.now() - Date.parse(hit.headers.get('date') || 0) : Infinity;
      if (hit && age < FRESH_MS) return hit;
      return fetch(req).then((res) => store(req, res)).catch(() => hit || Response.error());
    }));
  } else if (req.mode === 'navigate') {
    // network first, cache as fallback (offline)
    e.respondWith(fetch(req).then((res) => store(req, res)).catch(() => caches.match(req)));
  } else if (STATIC.test(req.url)) {
    // hashed/static files: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => store(req, res))));
  }
});
