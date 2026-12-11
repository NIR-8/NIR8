/* NIR8 service worker
   - Pages: network first (so admin/config/page updates show immediately), cache as the offline fallback.
   - Heavy static files (3D library, model data, fonts, Decimal): cache first, saved the first time they are used.
   - Everything else on this site (js/css/icons/manifest): served from cache, refreshed in the background.
   - Never touched: other websites (Firestore, web3forms), /admin and /vault pages, non-GET requests.
   When you change fonts, Three.js or anatomy-data.js, bump VERSION so devices re-download them. */
const VERSION = 'nir8-v4';   // keep in step with BUILD in index.html when you ship a new release
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';

const PRECACHE = [
  '/', '/index.html', '/manifest.json', '/favicon.svg', '/favicon.ico',
  '/assets/js/decimal.min.js',
  '/assets/fonts/inter-v19-latin-regular.woff2', '/assets/fonts/inter-v19-latin-500.woff2',
  '/assets/fonts/inter-v19-latin-600.woff2', '/assets/fonts/inter-v19-latin-700.woff2',
  '/icons/icon-192.png', '/icons/icon-512.png'
];
const CACHE_FIRST = [/^\/assets\/fonts\//, /^\/assets\/js\/three\//, /^\/assets\/js\/anatomy-data\.js$/, /^\/assets\/js\/decimal\.min\.js$/];
const NEVER = [/^\/admin(\.html)?$/, /^\/vault(\.html)?$/, /^\/vault-admin\.html$/];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))   // one missing file never blocks the install
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const offlinePage = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NIR8 offline</title>' +
  '<body style="font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;background:#f4f7f6;color:#0a1628;text-align:center">' +
  '<div style="padding:24px"><h1 style="margin:0 0 8px">You are offline</h1><p style="margin:0 0 16px">This page has not been saved on this device yet.</p>' +
  '<a href="/" style="color:#157347;font-weight:600">Open the calculator</a></div></body>',
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

const keep = (cacheName, req, res) => {
  if (res && res.ok && res.type === 'basic' && res.status === 200) {
    const copy = res.clone();
    caches.open(cacheName).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                         // other sites: leave to the browser
  if (NEVER.some((r) => r.test(url.pathname))) return;                // admin + vault: always live
  if (req.cache === 'no-store' || req.cache === 'reload') return;     // explicit "get it fresh" requests
  if (req.headers.has('range')) return;

  // Pages: network first, cache as the offline fallback
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith(
      fetch(req).then((res) => keep(SHELL, req, res)).catch(() =>
        caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || offlinePage()))
    );
    return;
  }

  // Heavy static files: cache first
  if (CACHE_FIRST.some((r) => r.test(url.pathname))) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(RUNTIME, req, res)))
    );
    return;
  }

  // Other same-site files: cache now, refresh in the background
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => keep(RUNTIME, req, res)).catch(() => hit);
      return hit || net;
    })
  );
});
