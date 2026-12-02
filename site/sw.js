/* Luckwire service worker.
   - App shell (HTML, CSS, JS, icons, fonts) precached on install.
   - Navigation: network first, cached shell when offline (hash routing means
     every page is index.html, so How it works, the picker form and saved
     proof links render offline; live data waits for the network).
   - Same-origin static: network first (a deploy shows at once), cache when
     offline. Google Fonts: cache first.
   - /api/*, JSON-RPC and any POST: never cached (always live chain data). */
const VERSION = 'lw-2026.12.02-2';
const SHELL = [
  '/', '/index.html', '/app.css', '/app.js', '/config.js', '/flags.json', '/manifest.webmanifest',
  '/vendor/ethers.umd.min.js', '/docs.html', '/docs.css', '/docs.js', '/openapi.json', '/theatre.js', '/gates.js',
  '/core/metrics.js', '/core/rpc.js', '/core/flags.js', '/core/fair.js', '/core/chain.js', '/core/util.js',
  '/core/store.js', '/core/live.js', '/core/notify.js', '/core/wallet.js',
  '/pages/home.js', '/pages/giveaway.js', '/pages/admin.js',
  '/icons/icon-192.png', '/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return; // live data only
  const fonts = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return; // RPC, explorer, X: straight to network

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('/index.html', copy)); return res; })
      .catch(async () => (url.pathname === '/docs' ? caches.match('/docs.html') : null) || caches.match('/index.html')));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (c) => {
    if (fonts) { const hit = await c.match(req); if (hit) return hit; }
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  }));
});

// a notification click focuses the app on the right page
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const href = (e.notification.data && e.notification.data.href) || '/#/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus().then((c) => c.navigate(href)) : self.clients.openWindow(href))));
});
