/* Madar service worker: offline fallback for the app shell only.
   - HTML, CSS, JS, data: network-first (always the deployed version when online; cache only when offline).
   - Fonts, icons, category art (fixed file names that never change in place): cache-first.
   - /api/*, cross-origin requests, non-GET: never touched.
   Bump VERSION to drop every old cache on the next visit. */
const VERSION = 'madar-v2-2026-12-05a';
const SHELL = ['/', '/index.html', '/signing.html', '/sources.html', '/news.html', '/settings.html', '/css/app.css', '/fonts/fonts.css', '/js/boot.js', '/js/shell.js'];
const STATIC = /^\/(fonts|icons|img)\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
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
