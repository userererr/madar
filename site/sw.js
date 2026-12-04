/* Madar service worker: offline fallback for the app shell only.
   - HTML, CSS, JS, data: network-first (always the deployed version when online; cache only when offline).
   - Fonts, icons, category art (fixed file names that never change in place): cache-first.
   - /api/catalog: network-first with the last copy kept for offline. App icons (other hosts): small cache-first store.
   - Web Push: shows update alerts for favorites; a tap opens the app.
   - other /api/*, other cross-origin requests, non-GET: never touched.
   Bump VERSION to drop every old cache on the next visit. */
const VERSION = 'madar-v2-2026-12-05d';
const DATA = 'madar-data-v1', IMG = 'madar-img-v1', IMG_MAX = 400;
const SHELL = ['/', '/index.html', '/signing.html', '/sources.html', '/news.html', '/settings.html', '/css/app.css', '/fonts/fonts.css', '/js/boot.js', '/js/shell.js', '/js/catalog-load.js', '/js/library.js', '/js/appsheet.js', '/js/sources-core.js', '/js/certstore.js', '/js/sky.js'];
const STATIC = /^\/(fonts|icons|img)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== DATA && k !== IMG).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trimImg() { try { const c = await caches.open(IMG), ks = await c.keys(); for (let i = 0; i < ks.length - IMG_MAX; i++) await c.delete(ks[i]); } catch {} }
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  // last catalog (list + detail shards): network-first, the cached copy when offline
  if (r.method === 'GET' && u.origin === location.origin && u.pathname === '/api/catalog') {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const c = res.clone(); caches.open(DATA).then((x) => x.put(r, c)); } return res; }).catch(() => caches.match(r, { cacheName: DATA }).then((hit) => hit || Response.error())));
    return;
  }
  // app icons from other hosts: cache-first (kept small), so the list still has its icons offline
  if (r.method === 'GET' && u.origin !== location.origin && r.destination === 'image' && u.protocol === 'https:') {
    e.respondWith(caches.open(IMG).then((c) => c.match(r).then((hit) => hit || fetch(r).then((res) => { if (res.ok || res.type === 'opaque') { c.put(r, res.clone()).then(trimImg).catch(() => {}); } return res; }))));
    return;
  }
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/_vercel/') || u.pathname.endsWith('.ipa')) return;
  if (STATIC.test(u.pathname)) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then((x) => x.put(r, c)); } return res; })));
    return;
  }
  e.respondWith(fetch(r).then((res) => {
    if (res.ok && res.type === 'basic') { const c = res.clone(); caches.open(VERSION).then((x) => x.put(r, c)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then((hit) => hit || (r.mode === 'navigate' ? caches.match('/index.html') : Response.error()))));
});

/* ---------- Web Push: "a favorite has a new version" ---------- */
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const title = d.title || 'مدار', url = d.url || '/';
  e.waitUntil(self.registration.showNotification(title, { body: d.body || '', icon: d.icon || '/icons/apple-touch-icon.png', badge: '/icons/favicon-32.png', tag: d.tag || 'madar-upd', data: { url } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => { for (const w of ws) if ('focus' in w) { w.navigate(url).catch(() => {}); return w.focus(); } return self.clients.openWindow(url); }));
});
