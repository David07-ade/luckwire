/* Luckwire service worker. VERSION and SHELL are written by scripts/build.js.
   - Versioned assets (?v=<content hash>): cache first. They never change under
     the same URL, so repeat visits load instantly with no network at all.
   - Pages: network first with a 3 s timeout, then the cached copy (offline or
     on a bad connection the app still opens).
   - Other same-origin files: network first, cache as the offline fallback.
   - /api/*, JSON-RPC and any POST: never cached (always live chain data). */
const VERSION = 'lw-3e08d90e7b';
const SHELL = [
  '/',
  '/docs',
  '/spec',
  '/manifest.webmanifest',
  '/flags.json',
  '/openapi.json',
  '/app.min.css?v=60a2a25285',
  '/docs.min.css?v=fe0731486a',
  '/docs.min.js?v=4564165500',
  '/vendor/ethers.umd.min.js?v=532950515f',
  '/config.js?v=3eb855c58d',
  '/lw.min.js?v=f1cd041bff',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const pageKey = (url) => (url.pathname === '/docs' || url.pathname === '/spec' ? url.pathname : '/');
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/g/')) return; // live data and share links (cards change)
  const fonts = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return; // RPC, explorer, X: straight to network

  if (req.mode === 'navigate') {
    const key = pageKey(url);
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const res = await withTimeout(fetch(req), 3000);
        if (res.ok) c.put(key, res.clone());
        return res;
      } catch {
        return (await c.match(key)) || (await c.match('/')) || Response.error();
      }
    })());
    return;
  }

  const versioned = url.searchParams.has('v');
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    if (versioned || fonts) {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

// a notification click focuses the app on the right page
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const href = (e.notification.data && e.notification.data.href) || '/#/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus().then((c) => c.navigate(href)) : self.clients.openWindow(href))));
});
