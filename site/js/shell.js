/* Madar app shell (every page): large title that shrinks on scroll, glass bars,
   image fade-in, toasts, bottom sheets (drag to dismiss), shared icons and
   on-device lists (favorites, install history, recent). Needs boot.js. */
(function () {
  'use strict';
  var M = window.Madar, d = document.documentElement;
  var sc = document.getElementById('scroller');

  /* ---------- icons (vector only) ---------- */
  var P = {
    star: '<path d="M12 3.5c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6z"/><path d="M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2.2"/>',
    game: '<path d="M7.5 7h9a4.5 4.5 0 0 1 4.4 5.4l-.8 4a2.6 2.6 0 0 1-4.4 1.3L13.6 16h-3.2l-2.1 1.7a2.6 2.6 0 0 1-4.4-1.3l-.8-4A4.5 4.5 0 0 1 7.5 7z"/><path d="M8 10.2v3M6.5 11.7h3"/><circle cx="15.5" cy="11" r=".6" fill="currentColor"/><circle cx="17" cy="12.8" r=".6" fill="currentColor"/>',
    chat: '<path d="M20 11.5c0 4-3.6 7-8 7-1.1 0-2.2-.2-3.1-.5L4.5 19.5l1.2-3.4C4.6 14.8 4 13.2 4 11.5c0-4 3.6-7 8-7s8 3 8 7z"/>',
    tv: '<rect x="3" y="5" width="18" height="12.5" rx="3"/><path d="m10.5 9 4 2.25-4 2.25z"/><path d="M8.5 20.5h7"/>',
    cam: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.3" r="3.4"/>',
    music: '<path d="M9 18V6.2l10-2.2v11.8"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15.8" r="2.5"/>',
    todo: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="m8 9 1.6 1.6L12.5 7.7M8 15l1.6 1.6 2.9-2.9M14.5 9.5H16M14.5 15.5H16"/>',
    tool: '<path d="M14.6 6.3a4 4 0 0 0-5.3 5.3l-5 5a1.9 1.9 0 0 0 2.7 2.7l5-5a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.3-.4-.4-2.3z"/>',
    heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
    pulse: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M7 12h2.4l1.3-2 2 4 1.3-2H17"/>',
    edu: '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c0 1.3 2.5 2.8 5.5 2.8s5.5-1.5 5.5-2.8v-4.2M21.5 9.5v5"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    bag: '<path d="M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
    dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
    shield: '<path d="M12 3.5 5 6.3v5.2c0 4.3 3 7.7 7 9 4-1.3 7-4.7 7-9V6.3z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    news: '<rect x="3.5" y="4.5" width="14" height="15" rx="2.5"/><path d="M17.5 8.5h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-1M7 8.5h7M7 12h7M7 15.5h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    share: '<path d="M12 15V3.5m0 0L8 7.5m4-4 4 4"/><path d="M8 11H6.5A2.5 2.5 0 0 0 4 13.5v4A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-4a2.5 2.5 0 0 0-2.5-2.5H16"/>',
    box: '<path d="M12 3.2 19.5 7.4v9.2L12 20.8l-7.5-4.2V7.4z"/><path d="m4.8 7.6 7.2 4.1 7.2-4.1M12 11.7v9"/>',
    down: '<path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6 0 2 2"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4.5" rx="1.5"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5M12 8v12.5M12 8C10 4 6.5 4.5 7 7c.3 1.2 2.5 1 5 1zm0 0c2-4 5.5-3.5 5-1-.3 1.2-2.5 1-5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.5"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.5"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.5"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    sparkle: '<path d="M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z"/>',
    home: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19z"/>',
    bookmark: '<path d="M7 3.5h10a1 1 0 0 1 1 1v16l-6-4-6 4v-16a1 1 0 0 1 1-1z"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8.5"/><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 14.6 4.5l1.4-2"/><path d="M20 20v-4.5h-4.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-8.5 8.5"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1l8 8a1.5 1.5 0 0 1 0 2.1l-6 6a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.5"/>',
    layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>'
  };
  var CAT = { 'الكل': 'star', 'التطبيقات': 'grid', 'الألعاب': 'game', 'تواصل': 'chat', 'ترفيه': 'tv', 'صور وفيديو': 'cam', 'موسيقى': 'music', 'إنتاجية': 'todo', 'أدوات': 'tool', 'صحة ولياقة': 'pulse', 'تعليم': 'edu', 'سفر وملاحة': 'compass', 'تسوق': 'bag', 'أخرى': 'dots', 'المفضلة': 'heart' };
  function icon(n, w) { var p = P[CAT[n] || n]; return p ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>' : ''; }

  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (v) { try { var u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } };
  // Library names often carry build tags; show a clean name.
  var clean = function (n) {
    var o = String(n || '');
    return o.replace(/\s*\([^)]*(?:\d|patched|ipavault|nfb|testflight|tweak)[^)]*\)/ig, '').replace(/\s*(?:[-–]|·)\s*(?:patched|not patched|ipavault|testflight|nfb|tubevault).*$/i, '').replace(/\s+v?\d+(?:\.\d+){1,}(?:[_-][\w.-]+)?$/i, '').trim() || o;
  };
  var letter = function (n) { return esc(clean(n).trim().slice(0, 1).toUpperCase() || '?'); };
  function ico(src, name, cls) {
    var u = /^blob:/.test(src || '') ? src : safeUrl(src || '');
    cls = 'ico' + (cls ? ' ' + cls : '');
    return u ? '<img class="' + cls + '" src="' + esc(u) + '" alt="" loading="lazy" decoding="async" data-l="' + letter(name) + '">' : '<span class="' + cls + ' fb">' + letter(name) + '</span>';
  }
  document.addEventListener('load', function (e) { var i = e.target; if (i.tagName === 'IMG' && i.classList.contains('ico')) i.classList.add('ok'); }, true);
  document.addEventListener('error', function (e) {
    var i = e.target;
    if (i.tagName === 'IMG' && i.dataset.l !== undefined) { var s = document.createElement('span'); s.className = i.className.replace(/\bok\b/, '') + ' fb'; s.textContent = i.dataset.l; i.replaceWith(s); }
    else if (i.tagName === 'IMG' && i.dataset.hide !== undefined) i.remove();
  }, true);

  /* ---------- scroll: large title, glass bar, sticky search ---------- */
  var lt = document.querySelector('.lt'), raf = 0;
  function onScroll() {
    raf = 0;
    var y = sc ? sc.scrollTop : 0;
    d.classList.toggle('scrolled', y > 6);
    if (lt) lt.style.setProperty('--k', Math.max(0, Math.min(1, y / 70)).toFixed(3));
  }
  if (sc) { sc.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(onScroll); }, { passive: true }); onScroll(); }
  /* keep each tab's scroll position for this session (restored once its content is tall enough) */
  if (sc) {
    var sKey = 'madar.y:' + location.pathname.replace(/index\.html$/, '');
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    var want = 0; try { want = +sessionStorage.getItem(sKey) || 0; } catch (e) {}
    if (want > 0 && !/[?#]/.test(location.search + location.hash)) {
      var tries = 0, done = false;
      sc.addEventListener('touchstart', function () { done = true; }, { passive: true, once: true });
      sc.addEventListener('wheel', function () { done = true; }, { passive: true, once: true });
      (function restore() {
        if (done) return;
        if (sc.scrollHeight - sc.clientHeight >= want - 4) { sc.scrollTop = want; onScroll(); return; }
        if (++tries < 40) setTimeout(restore, 50);
      })();
    }
    addEventListener('pagehide', function () { try { sessionStorage.setItem(sKey, String(Math.round(sc.scrollTop))); } catch (e) {} });
  }
  /* service worker: offline app shell only (network-first, see sw.js) */
  if ('serviceWorker' in navigator && location.protocol === 'https:') addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  // iOS ignores user-scalable=no; block pinch on the shell (double-tap zoom is off via touch-action)
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });

  /* ---------- search field (App Store style): ⓧ clears, Cancel shows while focused ---------- */
  (function () {
    var bar = document.querySelector('.sbar'), q = document.getElementById('q'), clr = document.getElementById('qClr'), cn = document.getElementById('qCancel');
    if (!bar || !q) return;
    function fire() { q.dispatchEvent(new Event('input', { bubbles: true })); }
    q.addEventListener('focus', function () { bar.classList.add('on'); });
    q.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== q && !q.value) bar.classList.remove('on'); }, 150); });
    q.addEventListener('input', function () { if (clr) clr.hidden = !q.value; });
    if (clr && !clr.dataset.own) clr.addEventListener('click', function () { if (!q.value) return; q.value = ''; clr.hidden = true; fire(); q.focus(); });
    bar.addEventListener('submit', function (e) { e.preventDefault(); fire(); q.blur(); });
    if (cn) { cn.addEventListener('pointerdown', function (e) { e.preventDefault(); }); cn.addEventListener('click', function () { q.value = ''; if (clr) clr.hidden = true; fire(); q.blur(); bar.classList.remove('on'); }); }
  })();

  /* ---------- offline: install/sign actions need the network ---------- */
  document.addEventListener('click', function (e) {
    if (navigator.onLine) return;
    var t = e.target.closest && e.target.closest('[data-sign],#asSign,#asIpa,[data-old],[data-pick],[data-lget],[data-get],[data-renew],#signBtn');
    if (t) { e.preventDefault(); e.stopPropagation(); toast(M.T('off.need')); }
  }, true);

  /* ---------- Web Push: update alerts for favorites (iOS 16.4+ Home Screen app) ---------- */
  var push = {
    standalone: function () { return !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)); },
    supported: function () {
      var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (!ios || push.standalone());
    },
    favIds: function () { return M.json('madar.favs', []).map(function (f) { return f.id; }).filter(function (id) { return /^[A-Za-z0-9.-]{1,155}$/.test(id || ''); }); },
    send: function (sub) { return fetch('/api/push', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sub: sub, favs: push.favIds(), lang: M.lang }) }).then(function (r) { if (!r.ok) throw new Error('err'); }); },
    enable: function () {
      if (!push.supported()) return Promise.reject(new Error(push.standalone() ? 'no' : 'a2hs'));
      return Notification.requestPermission().then(function (p) {
        if (p !== 'granted') throw new Error('denied');
        return Promise.all([navigator.serviceWorker.ready, fetch('/api/push', { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('no'); return r.json(); })]);
      }).then(function (x) {
        var reg = x[0], key = x[1].key, raw = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((key.length + 3) % 4)), u8 = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
        return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8 }); });
      }).then(function (sub) { return push.send(sub.toJSON()); }).then(function () { M.set('madar.push', '1'); });
    },
    disable: function () {
      M.set('madar.push', '0');
      if (!('serviceWorker' in navigator)) return Promise.resolve();
      return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (s) {
        if (!s) return; var ep = s.endpoint;
        return s.unsubscribe().catch(function () {}).then(function () { return fetch('/api/push', { method: 'DELETE', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: ep }) }); });
      }).catch(function () {});
    },
    // keep the server's copy of favorite ids current (debounced)
    sync: function () {
      if (M.get('madar.push', '0') !== '1' || !('serviceWorker' in navigator)) return;
      clearTimeout(push._t);
      push._t = setTimeout(function () { navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (s) { if (s) return push.send(s.toJSON()); }).catch(function () {}); }, 800);
    }
  };
  M.push = push;
  document.addEventListener('madar:favs', function () { push.sync(); });

  /* ---------- toast ---------- */
  var tEl = null, tT = 0;
  function toast(msg) {
    if (!tEl) { tEl = document.createElement('div'); tEl.className = 'toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); }
    tEl.textContent = msg; tEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { tEl.classList.remove('on'); }, 1800);
  }

  /* ---------- sheets ---------- */
  var scrim = null, openSheet = null, lastFocus = null;
  function sheet(el, onClose) {
    if (!scrim) { scrim = document.createElement('div'); scrim.className = 'scrim'; document.body.appendChild(scrim); scrim.addEventListener('click', function () { close(); }); }
    var grab = el.querySelector('.grab'), body = el.querySelector('.sheet-body');
    function open(push) {
      if (openSheet && openSheet !== api) openSheet.close(true);
      lastFocus = document.activeElement;
      openSheet = api; el.hidden = false; void el.offsetHeight;
      el.classList.add('open'); scrim.classList.add('open'); el.setAttribute('aria-hidden', 'false');
      if (body) body.scrollTop = 0;
      if (push !== false && history.pushState) history.pushState({ sheet: el.id }, '', push || location.href);
      el.focus({ preventScroll: true });
    }
    function close(silent) {
      if (openSheet !== api) return;
      openSheet = null; el.classList.remove('open'); scrim.classList.remove('open'); el.setAttribute('aria-hidden', 'true');
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      if (onClose) onClose();
      if (!silent && history.state && history.state.sheet === el.id) history.back();
    }
    // drag down to dismiss (phones)
    var y0 = null, dy = 0, t0 = 0;
    function down(e) { if (innerWidth >= 900) return; if (e.target.closest('.grab') || (body && body.scrollTop <= 0)) { y0 = e.touches ? e.touches[0].clientY : e.clientY; dy = 0; t0 = Date.now(); } }
    function move(e) {
      if (y0 == null) return; var y = e.touches ? e.touches[0].clientY : e.clientY; dy = Math.max(0, y - y0);
      if (dy > 4) { el.classList.add('drag'); el.style.transform = 'translate3d(0,' + dy + 'px,0)'; if (e.cancelable) e.preventDefault(); }
    }
    function up() {
      if (y0 == null) return; y0 = null; el.classList.remove('drag'); el.style.transform = '';
      if (dy > 110 || (dy > 40 && Date.now() - t0 < 250)) close();
    }
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
    if (grab) grab.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') { down(e); var mm = function (ev) { move(ev); }, mu = function () { up(); removeEventListener('pointermove', mm); removeEventListener('pointerup', mu); }; addEventListener('pointermove', mm); addEventListener('pointerup', mu); } });
    var x = el.querySelector('.x'); if (x) x.addEventListener('click', function () { close(); });
    var api = { open: open, close: close, el: el };
    return api;
  }
  addEventListener('popstate', function () { if (openSheet) openSheet.close(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openSheet) openSheet.close(); });

  /* ---------- on-device lists ---------- */
  var favs = {
    all: function () { return M.json('madar.favs', []); },
    has: function (k) { return favs.all().some(function (f) { return f.k === k; }); },
    toggle: function (item) {
      var l = favs.all(), i = l.findIndex(function (f) { return f.k === item.k; });
      if (i >= 0) l.splice(i, 1); else l.unshift(item);
      M.setJson('madar.favs', l.slice(0, 200)); return i < 0;
    }
  };
  var later = {
    all: function () { return M.json('madar.later', []); },
    has: function (k) { return later.all().some(function (f) { return f.k === k; }); },
    toggle: function (item) {
      var l = later.all(), i = l.findIndex(function (f) { return f.k === item.k; });
      if (i >= 0) l.splice(i, 1); else l.unshift(item);
      M.setJson('madar.later', l.slice(0, 100)); return i < 0;
    },
    remove: function (k) { M.setJson('madar.later', later.all().filter(function (f) { return f.k !== k; })); }
  };
  var hist = {
    all: function () { return M.json('madar.history', []); },
    add: function (e) { var l = hist.all(); l.unshift(e); M.setJson('madar.history', l.slice(0, 60)); },
    // newest entry per catalog id
    byId: function () { var m = {}; hist.all().forEach(function (h) { if (h.id && !m[h.id]) m[h.id] = h; }); return m; }
  };
  // simple version compare for "update available" badges
  function vparts(v) { return String(v || '').split(/[^0-9]+/).filter(Boolean).slice(0, 6).map(Number); }
  function newerVersion(a, b) {
    var x = vparts(a), y = vparts(b); if (!x.length || !y.length) return false;
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var df = (x[i] || 0) - (y[i] || 0); if (df) return df > 0; }
    return false;
  }

  /* ---------- anonymous download counter: one tap on Install / Download IPA = +1 for that app id ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-track]'); if (!t) return;
    var id = t.getAttribute('data-track'); if (!/^[A-Za-z0-9.-]{1,155}$/.test(id || '')) return;
    var body = JSON.stringify({ id: id });
    try { if (navigator.sendBeacon && navigator.sendBeacon('/api/stats', new Blob([body], { type: 'application/json' }))) return; } catch (x) {}
    fetch('/api/stats', { method: 'POST', body: body, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'omit' }).catch(function () {});
  }, true);

  /* ---------- certificate expiry banner (reads the profile summary kept in this browser only) ---------- */
  function certBanner(host, link) {
    if (!host || !window.MadarCerts) return;
    MadarCerts.info().catch(function () { return null; }).then(function (info) {
      var t = info && info.expires ? new Date(info.expires).getTime() : NaN;
      if (!isFinite(t)) return;
      var d = Math.ceil((t - Date.now()) / 864e5), exp = t <= Date.now();
      if (!exp && d > 7) return;
      var title = exp ? M.T('left.exp') : d <= 1 ? M.T('left.today') : d === 2 ? M.T('left.2') : M.T(d <= 10 ? 'left.n' : 'left.nn', { n: d });
      var b = document.createElement('div'); b.className = 'cban lux' + (exp ? ' exp' : ''); b.setAttribute('role', 'status');
      b.innerHTML = '<span class="tile">' + icon(exp ? 'shield' : 'clock') + '</span><span class="t"><b>' + esc(title) + '</b><small>' + esc(M.T(exp ? 'cb.subx' : 'cb.sub')) + '</small></span>' +
        (link ? '<a class="btn sm" href="settings.html">' + esc(M.T('cb.go')) + '</a>' : '');
      host.insertAdjacentElement('afterbegin', b);
    });
  }

  Object.assign(M, { certBanner: certBanner, icon: icon, esc: esc, safeUrl: safeUrl, clean: clean, ico: ico, toast: toast, sheet: sheet, favs: favs, later: later, hist: hist, newerVersion: newerVersion, scroller: sc });
})();
