/* Madar signer page controller: pick an IPA (library, a source, or your own file), add a
   certificate (kept only on this device), sign in a Web Worker, upload for OTA install.
   Progress: icon with a ring that follows its shape, percent, speed, steps that check off. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var CFG = window.MADAR_CONFIG || { api: '/api', maxIpaMB: 2048 };
  var FILES = (CFG.files || CFG.api).replace(/\/+$/, '');
  var $ = function (id) { return document.getElementById(id); };
  var LTR = function (x) { return '\u2066' + x + '\u2069'; };
  var mb = function (n) { return LTR(M.size(n)); };
  var safeUrl = M.safeUrl;
  var msg = function (c) { var k = 'e.' + c, s = T(k); return s === k ? T('e.sign') : s; };

  var state = { ipa: null, app: null, p12: null, prov: null, ent: null, saved: null, worker: null, url: null, icon: null, install: '' };

  /* ---------- recent library / source apps (this device only) ---------- */
  var RK = 'madar.recent';
  function recentList() { var l = M.json(RK, []); return Array.isArray(l) ? l : []; }
  function saveRecent(l) { M.setJson(RK, l.slice(0, 8)); }
  function addRecent(a) {
    if (!a || !(a.id || a.url)) return;
    var key = a.lib ? String(a.id) : 'u:' + a.url;
    var l = recentList().filter(function (x) { return (x.key || x.id) !== key; });
    l.unshift({ key: key, id: String(a.id || ''), name: String(a.name || '').slice(0, 60), icon: safeUrl(a.icon || ''), lib: !!a.lib, url: a.lib ? '' : a.url, src: a.src || '', size: a.size || 0, version: a.version || '' });
    saveRecent(l);
  }
  function renderRecent() {
    var l = state.ipa || state.app ? [] : recentList(), box = $('recent');
    $('recentBox').hidden = !l.length;
    box.innerHTML = l.map(function (x, i) { return '<button class="mi" type="button" data-i="' + i + '">' + M.ico(x.icon, x.name) + '<span>' + esc(M.clean(x.name)) + '</span></button>'; }).join('');
  }
  $('recent').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-i]'); if (!b) return;
    var x = recentList()[Number(b.dataset.i)]; if (!x) return;
    var a = x.lib === false && x.url ? { id: x.id, name: x.name, icon: x.icon, url: x.url, size: x.size, version: x.version, src: x.src, lib: false } : await loadCatalogApp(x.id);
    if (a && safeUrl(a.url)) { state.ipa = null; setIcon(null); state.app = a; showErr(''); showSource(); }
    else { saveRecent(recentList().filter(function (y) { return y !== x && (y.key || y.id) !== (x.key || x.id); })); renderRecent(); }
  });

  function setIcon(u) { if (state.icon && state.icon !== u) URL.revokeObjectURL(state.icon); state.icon = u; }

  /* ---------- source: catalog app or own file ---------- */
  function showSource() {
    var has = !!(state.ipa || state.app);
    $('ipaDrop').hidden = has; $('ipaChosen').hidden = !has; renderRecent();
    if (state.app) {
      var a = state.app;
      $('ipaIcon').innerHTML = M.ico(a.icon, a.name);
      $('ipaName').textContent = M.clean(a.name);
      $('ipaSub').textContent = (a.lib ? T('sg.fromLib') : (a.srcName || T('sg.fromSrc'))) + (a.version && a.version !== '—' ? ' · ' + LTR(a.version) : '') + (a.size ? ' · ' + mb(a.size) : '');
    } else if (state.ipa) {
      $('ipaIcon').innerHTML = state.icon ? M.ico(state.icon, 'IPA') : '<span class="ico fb">IPA</span>';
      $('ipaName').textContent = state.ipa.name;
      $('ipaSub').textContent = mb(state.ipa.size);
    }
    refresh();
  }
  $('ipaInput').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/\.ipa$/i.test(f.name)) { showErr(msg('notipa')); this.value = ''; return; }
    if (f.size > CFG.maxIpaMB * 1048576) { showErr(msg('toobig')); this.value = ''; return; }
    state.ipa = f; state.app = null; showErr(''); setIcon(null); showSource();
    if (window.MadarIpaIcon && window.fflate) MadarIpaIcon.extract(f).then(function (u) { if (state.ipa === f) { setIcon(u); showSource(); } else if (u) URL.revokeObjectURL(u); });
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  });
  $('ipaClear').addEventListener('click', function () {
    state.ipa = null; state.app = null; setIcon(null); $('ipaInput').value = ''; showSource();
    if (history.replaceState && location.search) history.replaceState(null, '', location.pathname);
  });
  dropify('ipaDrop', 'ipaInput');

  function loadCatalogApp(id) {
    return window.MadarCatalog.load().then(function (cat) {
      var apps = (cat && cat.apps) || [];
      for (var i = 0; i < apps.length; i++) if (String(apps[i].id) === String(id)) { var a = apps[i]; return { id: a.id, name: a.name, icon: a.icon, url: a.url, size: a.size, version: a.version, lib: true }; }
      return null;
    }, function () { return null; });
  }

  /* ---------- certificate ---------- */
  function readBuf(f) { return f.arrayBuffer(); }
  function setDrop(dropId, file) {
    var d = $(dropId), sm = d.querySelector('small');
    d.classList.toggle('has', !!file);
    if (!sm.dataset.def) sm.dataset.def = sm.textContent;
    sm.textContent = file ? file.name : sm.dataset.def; sm.style.color = '';
  }
  $('p12Input').addEventListener('change', function () { state.p12 = this.files[0] || null; setDrop('p12Drop', state.p12); refresh(); });
  $('provInput').addEventListener('change', async function () {
    var f = this.files[0] || null; state.prov = null; setDrop('provDrop', null);
    if (f) {
      try {
        var pi = MadarCerts.describe(await readBuf(f)); state.prov = f; setDrop('provDrop', f); showErr('');
        var l = left(pi && pi.expires), sm = $('provDrop').querySelector('small');
        if (l) { sm.textContent = l.t; sm.style.color = l.c; }
      } catch (e) { showErr(msg('profile')); this.value = ''; }
    }
    refresh();
  });
  dropify('p12Drop', 'p12Input'); dropify('provDrop', 'provInput');

  /* days left on the certificate (from the profile's ExpirationDate) */
  function left(iso) {
    var t = iso ? new Date(iso).getTime() : NaN; if (!isFinite(t)) return null;
    var d = Math.ceil((t - Date.now()) / 86400000);
    if (t <= Date.now()) return { t: T('left.exp'), c: 'var(--bad)' };
    var n = d <= 1 ? T('left.today') : d === 2 ? T('left.2') : T(d <= 10 ? 'left.n' : 'left.nn', { n: d });
    return { t: n, c: d <= 7 ? 'var(--warn)' : 'var(--ok)' };
  }
  function showSaved(info) {
    state.saved = info;
    $('certSaved').hidden = !info; $('certForm').hidden = !!info;
    if (info) {
      $('certTeam').textContent = info.team || info.name || T('sg.saved');
      var l = left(info.expires);
      $('certSub').textContent = l ? l.t : T('sg.onDevice');
      $('certSub').style.color = l ? l.c : '';
    }
    refresh();
  }
  $('certSaveBtn').addEventListener('click', async function () {
    if (!(state.p12 && state.prov)) return; var b = this; b.disabled = true; showErr('');
    try { showSaved(await MadarCerts.save({ p12: await readBuf(state.p12), prov: await readBuf(state.prov), password: $('pw').value })); M.toast && M.toast(T('sg.savedOk')); }
    catch (e) { showErr(msg('cert')); b.disabled = false; }
  });
  $('certRemove').addEventListener('click', async function () { await MadarCerts.clear(); showSaved(null); });

  /* ---------- defaults from settings ---------- */
  $('tClone').checked = M.get('madar.defClone', '0') === '1';
  $('tRand').checked = M.get('madar.defRand', '0') === '1';

  /* ---------- advanced ---------- */
  $('oEnt').addEventListener('change', function () {
    state.ent = this.files[0] || null;
    $('oEntName').textContent = state.ent ? state.ent.name : T('sg.ent');
  });
  /* ---------- new icon: square-cropped and resized on the device to the iOS icon sizes ---------- */
  var ICONS = [['MadarIcon60x60@2x.png', 120], ['MadarIcon60x60@3x.png', 180], ['MadarIcon76x76@2x~ipad.png', 152], ['MadarIcon83.5x83.5@2x~ipad.png', 167]];
  state.iconFiles = null;
  function iconPreview(url) {
    var pv = $('oIconPrev'); pv.hidden = !url; $('oIconClr').hidden = !url;
    pv.innerHTML = url ? '<img src="' + esc(url) + '" alt="">' : '';
  }
  async function makeIcons(file) {
    var bmp = await createImageBitmap(file);
    var side = Math.min(bmp.width, bmp.height); if (side < 60) throw code('icon');
    var sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2, files = {}, prev = '';
    for (var i = 0; i < ICONS.length; i++) {
      var n = ICONS[i][1], c = document.createElement('canvas'); c.width = c.height = n;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);   // iOS icons have no transparency
      g.imageSmoothingQuality = 'high'; g.drawImage(bmp, sx, sy, side, side, 0, 0, n, n);
      var b = await new Promise(function (r) { c.toBlob(r, 'image/png'); });
      if (!b) throw code('icon');
      files[ICONS[i][0]] = await b.arrayBuffer();
      if (n === 120) prev = URL.createObjectURL(b);
    }
    if (bmp.close) bmp.close();
    return { files: files, preview: prev };
  }
  $('oIcon').addEventListener('change', async function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { showErr(T('e.icon')); this.value = ''; return; }
    try { var r = await makeIcons(f); state.iconFiles = r.files; iconPreview(r.preview); showErr(''); }
    catch (e) { state.iconFiles = null; iconPreview(''); showErr(T('e.icon')); }
    this.value = '';
  });
  $('oIconClr').addEventListener('click', function () { state.iconFiles = null; iconPreview(''); });

  /* ---------- tweaks: .dylib / .deb picked on the device, injected by the signer worker before signing ---------- */
  state.tweaks = [];
  var TW_MAX = 12, TW_TOTAL = 160 * 1048576;
  function loadScript(src, get) {
    return new Promise(function (res, rej) {
      var have = get(); if (have) return res(have);
      var sc = document.createElement('script'); sc.src = src;
      sc.onload = function () { var v = get(); v ? res(v) : rej(code('debfmt')); };
      sc.onerror = function () { rej(code('debfmt')); };
      document.head.appendChild(sc);
    });
  }
  var twLoaders = {
    xz: function () { return loadScript('vendor/xz/xz-decompress.js', function () { var x = window['xz-decompress']; return x && x.XzReadableStream; }); },
    zstd: function () { return loadScript('vendor/fzstd/fzstd.js', function () { return window.fzstd; }); }
  };
  var TW_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4.5a2 2 0 1 1 4 0V6h3a1 1 0 0 1 1 1v3h-1.5a2 2 0 1 0 0 4H18v3a1 1 0 0 1-1 1h-3v-1.5a2 2 0 1 0-4 0V18H7a1 1 0 0 1-1-1v-3h1.5a2 2 0 1 0 0-4H6V7a1 1 0 0 1 1-1h3z"/></svg>';
  var LIB_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>';
  function renderTweaks() {
    var g = $('twGroup'), drop = $('twDrop');
    Array.prototype.slice.call(g.querySelectorAll('.tw-item')).forEach(function (n) { n.remove(); });
    var html = state.tweaks.map(function (t, i) {
      var sub = [M.size(t.size)];
      if (t.from) sub.push(t.from);
      if (MadarTweaks.isProvider(t.name)) sub.push(T('sg.tw.sub'));
      else if (!t.tweak) sub.push(T('sg.tw.lib'));
      return '<div class="cell tw-item"><span class="tile' + (t.tweak && !MadarTweaks.isProvider(t.name) ? ' gold' : '') + '">' + (t.tweak ? TW_ICON : LIB_ICON) + '</span>' +
        '<span class="t"><b dir="ltr">' + esc(t.name) + '</b><small>' + sub.map(function (x) { return '<bdi>' + esc(x) + '</bdi>'; }).join(' · ') + '</small></span>' +
        '<button class="icon-btn icn-x" type="button" data-tw="' + i + '" aria-label="' + esc(T('sg.remove')) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';
    }).join('');
    drop.insertAdjacentHTML('beforebegin', html);
    $('twDrop').querySelector('b').textContent = T(state.tweaks.length ? 'sg.tw.more' : 'sg.tw.add');
    var w = state.tweaks.length ? MadarTweaks.needs(state.tweaks) : { substrate: false, missing: [] }, lines = [];
    if (w.substrate) lines.push(T('tw.substrate'));
    if (w.missing.length) lines.push(T('tw.missing') + ' ' + w.missing.slice(0, 4).join('، '));
    $('twWarn').hidden = !lines.length; $('twWarn').textContent = lines.join(' ');
  }
  $('twGroup').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tw]'); if (!b) return;
    e.preventDefault();
    state.tweaks.splice(Number(b.dataset.tw), 1); renderTweaks();
  });
  $('twInput').addEventListener('change', async function () {
    var files = Array.prototype.slice.call(this.files || []); this.value = '';
    if (!files.length) return;
    showErr('');
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      try {
        if (!/\.(dylib|deb)$/i.test(f.name)) throw code('tweaktype');
        if (f.size > 128 * 1048576) throw code('tweakbig');
        var list = await MadarTweaks.read({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }, twLoaders);
        list.forEach(function (t) {
          if (!t.info || !t.info.arm64) throw code('tweakarch');
          var x = { name: t.name, data: t.data, size: t.data.length, tweak: t.tweak, info: t.info, from: /\.deb$/i.test(f.name) ? f.name : '' };
          var at = -1; state.tweaks.forEach(function (y, k) { if (y.name === x.name) at = k; });
          if (at >= 0) state.tweaks[at] = x; else state.tweaks.push(x);
        });
        var tot = state.tweaks.reduce(function (n, t) { return n + t.size; }, 0);
        if (state.tweaks.length > TW_MAX || tot > TW_TOTAL) { state.tweaks.length = Math.min(state.tweaks.length, TW_MAX); throw code('tweakmany'); }
      } catch (e) { showErr(f.name + ' — ' + msg(e && e.code || 'tweakbad')); }
    }
    renderTweaks();
  });
  (function () {   // drag & drop several files onto the tweak row
    var d = $('twDrop');
    ['dragenter', 'dragover'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); d.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { d.addEventListener(t, function () { d.classList.remove('over'); }); });
    d.addEventListener('drop', function (e) {
      e.preventDefault(); var fl = e.dataTransfer.files; if (!fl || !fl.length) return;
      var inp = $('twInput'), dt = new DataTransfer(); Array.prototype.forEach.call(fl, function (x) { dt.items.add(x); }); inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    });
  })();

  /* ---------- quick file check card (from the signer worker, before signing) ---------- */
  function checkHtml(r) {
    var items = [];
    if (r.encrypted) items.push(['w', T('ck.enc')]);
    if (r.mismatch) items.push(['w', T('ck.mis', { n: r.mismatch })]);
    if (r.ents.length) items.push(['w', T('ck.ent') + ' <code>' + r.ents.slice(0, 3).map(esc).join(', ') + '</code>']);
    if (r.tweaks.length) items.push(['', T('ck.tweak') + ' <code>' + r.tweaks.slice(0, 5).map(esc).join(', ') + '</code>']);
    if (!items.length) items.push(['', T('ck.clean')]);
    return '<div class="ck-h"><span class="ck-id"><b>' + esc(r.name || '—') + '</b><small>' + esc(r.bundleId) + (r.version ? ' · ' + esc(r.version) : '') + '</small></span><span class="ck-b">' + esc(T(r.level === 'ok' ? 'ck.ok' : 'ck.warn')) + '</span></div>' +
      '<ul>' + items.map(function (x) { return '<li class="' + x[0] + '">' + x[1] + '</li>'; }).join('') + '</ul><p class="ck-n">' + esc(T('ck.note')) + '</p>';
  }
  function showCheck(r) {
    state.check = r;
    ['ckBusy', 'ckDone'].forEach(function (id) { var el = $(id); if (!r) { el.hidden = true; el.innerHTML = ''; return; } el.className = 'ckc ' + r.level; el.innerHTML = checkHtml(r); el.hidden = false; });
  }

  async function readOptions() {
    var o = {}, v;
    v = $('oBundle').value.trim(); if (v) { if (!/^[A-Za-z0-9.-]{1,155}$/.test(v)) throw code('input'); o.bundleId = v; }
    v = $('oName').value.trim(); if (v) o.name = v.replace(/[\u0000-\u001f]/g, '').slice(0, 64);
    v = $('oVersion').value.trim(); if (v) { if (!/^[0-9A-Za-z.-]{1,32}$/.test(v)) throw code('input'); o.version = v; }
    v = $('oMinOS').value.trim(); if (v) { if (!/^\d{1,2}(\.\d{1,2}){0,2}$/.test(v)) throw code('input'); o.minOS = v; }
    if (state.ent) o.entitlements = await readBuf(state.ent);
    o.removeExtensions = $('tExt').checked; o.removeWatch = $('tWatch').checked;
    o.removeSupportedDevices = $('tDevices').checked; o.fileSharing = $('tFiles').checked; o.sha256Only = $('tSha').checked;
    o.clone = $('tClone').checked; o.randomBundle = $('tRand').checked;
    if (state.iconFiles) o.icon = { files: state.iconFiles };
    if ($('tRmTw').checked) o.removeTweaks = true;
    return o;
  }
  function code(c) { var e = new Error(c); e.code = c; return e; }

  /* ---------- button state ---------- */
  function hasCert() { return !!state.saved || !!(state.p12 && state.prov); }
  function refresh() {
    $('certSaveBtn').disabled = !(state.p12 && state.prov);
    var b = $('signBtn');
    var ready = (state.ipa || state.app) && hasCert();
    b.disabled = false; b.classList.toggle('wait', !ready);
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12.2 2.3 2.3 4.3-4.6"/></svg><span>' + T('sg.go') + '</span>';
  }
  function showErr(t) { $('formErr').hidden = !t; $('formErr').textContent = t || ''; }
  function view(name) {
    ['form', 'busy', 'done'].forEach(function (v) { $(v).hidden = v !== name; });
    var card = $('card'), sc = M.scroller;
    if (name !== 'form' && sc) { var top = card.getBoundingClientRect().top; if (top < 40 || top > innerHeight * .5) card.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  }

  /* ---------- progress ---------- */
  var ORDER = ['download', 'read', 'sign', 'pack', 'upload'];
  var WEIGHT = { download: 30, read: 15, sign: 20, pack: 15, upload: 20 };
  var skip = {}, failed = {}, speed = { t: 0, b: 0, v: 0, phase: '' };
  function rate(phase, bytes) {
    var now = performance.now();
    if (speed.phase !== phase || bytes < speed.b) { speed = { t: now, b: bytes, v: 0, phase: phase }; return 0; }
    var dt = (now - speed.t) / 1000;
    if (dt >= 0.5) { var inst = (bytes - speed.b) / dt; speed.v = speed.v ? speed.v * 0.6 + inst * 0.4 : inst; speed.t = now; speed.b = bytes; }
    return speed.v;
  }
  function progress(phase, frac, bytes, total) {
    var tot = 0, sum = 0, cur = ORDER.indexOf(phase);
    ORDER.forEach(function (p, i) {
      if (skip[p]) return; tot += WEIGHT[p];
      if (i < cur) sum += WEIGHT[p]; else if (i === cur) sum += WEIGHT[p] * Math.max(0, Math.min(1, frac || 0));
    });
    var pct = Math.min(100, Math.round(sum / tot * 100));
    $('bPct').textContent = pct;
    $('pgRing').style.strokeDashoffset = String(100 - pct);
    $('bPhase').textContent = T('ph.' + phase);
    var sp = '';
    if (bytes && (phase === 'download' || phase === 'upload')) {
      var v = rate(phase, bytes);
      sp = M.size(bytes) + (total ? ' / ' + M.size(total) : '') + (v > 0 ? ' · ' + M.size(v) + '/s' : '');
    }
    $('bSpeed').textContent = sp;
    Array.prototype.forEach.call($('steps').children, function (li) {
      var s = li.dataset.s, i = ORDER.indexOf(s);
      li.hidden = !!skip[s];
      li.className = failed[s] ? 'fail' : i < cur ? 'ok' : i === cur ? (frac >= 1 && s !== 'upload' ? 'ok' : 'on') : '';
    });
  }
  function allDone() {
    Array.prototype.forEach.call($('steps').children, function (li) { if (!failed[li.dataset.s]) li.className = 'ok'; });
    $('bPct').textContent = 100; $('pgRing').style.strokeDashoffset = '0'; $('bPhase').textContent = T('ph.ready'); $('bSpeed').textContent = '';
  }

  /* ---------- sign ---------- */
  $('signBtn').addEventListener('click', function () {
    var b = $('signBtn');
    if (!state.ipa && !state.app) { nudge('ipaDrop', 'sg.needIpa'); return; }
    if (!hasCert()) { nudge('p12Drop', 'sg.needCert'); return; }
    start();
  });
  function nudge(id, key) {
    var el = $(id); if (!el || !el.offsetParent) el = $('card');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge');
    if (M.toast) M.toast(T(key));
  }
  $('cancelBtn').addEventListener('click', function () { stopWorker(); view('form'); });
  $('againBtn').addEventListener('click', function () {
    if (state.url) { URL.revokeObjectURL(state.url); state.url = null; }
    view('form');
  });
  /* per-host memory of whether a direct (CORS) download works, so a host without CORS
     goes straight to the proxy next time. Re-checked after a week. */
  var CORS_KEY = 'madar.cors', CORS_TTL = 7 * 864e5;
  function corsMap() { return M.json(CORS_KEY, {}) || {}; }
  function corsGet(url) {
    try { var h = new URL(url).hostname, v = corsMap()[h]; return v && Date.now() - v.t < CORS_TTL ? !!v.ok : undefined; } catch (e) { return undefined; }
  }
  function corsSet(host, ok) {
    if (!host) return;
    var m = corsMap(), keys = Object.keys(m);
    if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(function (k) { delete m[k]; });
    m[host] = { ok: !!ok, t: Date.now() };
    M.setJson(CORS_KEY, m);
  }
  function stopWorker() { if (state.worker) { state.worker.terminate(); state.worker = null; } }

  async function start() {
    showErr('');
    var opts, cert;
    try { opts = await readOptions(); } catch (e) { showErr(msg('input')); return; }
    try {
      if (state.saved) cert = await MadarCerts.load();
      else cert = { p12: await readBuf(state.p12), prov: await readBuf(state.prov), password: $('pw').value };
      if (!cert) throw code('cert');
    } catch (e) { showErr(msg('cert')); return; }

    skip = { download: !!state.ipa }; failed = {}; speed = { t: 0, b: 0, v: 0, phase: '' };
    var a = state.app;
    $('bApp').innerHTML = a ? M.ico(a.icon, a.name) : (state.icon ? M.ico(state.icon, 'IPA') : '<span class="ico fb">IPA</span>');
    $('bName').textContent = a ? M.clean(a.name) : state.ipa.name;
    view('busy'); progress(skip.download ? 'read' : 'download', 0);

    var w = new Worker('js/signer-worker.js');
    state.worker = w;
    var firstSave = false;
    w.onmessage = async function (ev) {
      var m = ev.data;
      if (m.type === 'cors') { corsSet(m.host, m.ok); return; }
      if (m.type === 'check') { showCheck(m.r); return; }
      if (m.type === 'progress') progress(m.phase, m.frac, m.bytes, m.total);
      else if (m.type === 'error') { stopWorker(); if (renewFail(msg(m.code))) return; view('form'); showErr(msg(m.code)); }
      else if (m.type === 'done') {
        stopWorker();
        if (firstSave) { try { showSaved(await MadarCerts.save(cert)); } catch (e) {} }
        cert = null;
        await finish(m.blob, m.meta);
      }
    };
    w.onerror = function () { stopWorker(); if (renewFail(msg('memory'))) return; view('form'); showErr(msg('memory')); };
    try { state.certInfo = state.saved || MadarCerts.describe(cert.prov); } catch (e) { state.certInfo = null; }
    showCheck(null);
    var job = { type: 'sign', p12: cert.p12, prov: cert.prov, password: cert.password, options: opts, proxy: FILES + '/proxy', expect: a && a.id ? { id: a.id, name: M.clean(a.name) } : null };
    if (state.tweaks.length) job.tweaks = state.tweaks.map(function (t) { return { name: t.name, data: t.data.slice() }; });
    if (state.ipa) job.file = state.ipa;
    else { job.url = a.url; job.size = a.size || 0; job.direct = corsGet(a.url); if (!a.lib && a.src) job.src = a.src; }
    w.postMessage(job);
  }

  /* ---------- upload + install ---------- */
  // itms-services:// installs only work from Safari on iOS; other iOS browsers (Chrome, Firefox,
  // Edge, in-app browsers…) ignore the link, so point those users to Safari.
  function iosNotSafari() {
    var ua = navigator.userAgent || '';
    var ios = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios && /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|GSA\/|DuckDuckGo|Brave|FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter|MicroMessenger|TikTok|musical_ly/i.test(ua);
  }
  // The signed IPA goes straight from the browser to Madar's file worker (Cloudflare) in fixed-size
  // parts, using the one-file upload token minted by /upload (exact size, expires with the link).
  function putPart(url, body, onProgress) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = function (e) { onProgress(e.loaded || 0); };
      x.onload = function () { x.status >= 200 && x.status < 300 ? resolve() : reject(code(x.status === 429 ? 'rate' : 'upload')); };
      x.onerror = x.ontimeout = function () { reject(code('upload')); };
      x.send(body);
    });
  }
  async function uploadBlob(u, blob) {
    var up = u && u.upload;
    if (!up || !up.base || !up.partSize) throw code('upload');
    var total = blob.size, n = up.parts, done = new Array(n).fill(0), next = 0;
    function report() { var got = 0; for (var i = 0; i < n; i++) got += done[i]; progress('upload', got / total, got, total); }
    async function lane() {
      while (next < n) {
        var i = next++, a = i * up.partSize, part = blob.slice(a, Math.min(total, a + up.partSize));
        for (var t = 0; ; t++) {
          try { await putPart(up.base + i + '?' + up.query, part, function (l) { done[i] = l; report(); }); break; }
          catch (e) { done[i] = 0; if (e.code === 'rate' || t >= 2) throw e; await new Promise(function (r) { setTimeout(r, 600 * (t + 1)); }); }
        }
        done[i] = part.size; report();
      }
    }
    var lanes = []; for (var k = 0; k < Math.min(3, n); k++) lanes.push(lane());
    await Promise.all(lanes);
    var r = await fetch(up.base + 'done?' + up.query, { method: 'POST', credentials: 'omit' });
    if (!r.ok) throw code('upload');
  }
  async function finish(blob, meta) {
    var a = state.app;
    if (a) addRecent(a);
    var ci = state.certInfo || {};
    M.hist.add({ id: a && a.lib ? String(a.id) : '', name: (a && a.name) || meta.name, icon: a ? safeUrl(a.icon || '') : '', version: (a && a.lib && a.version) || meta.version, bundle: meta.bundleId, at: Date.now(),
      exp: ci.expires || '', cert: ci.expires ? (ci.teamId || ci.team || '') + '|' + ci.expires : '', lib: !!(a && a.lib), url: a && !a.lib && safeUrl(a.url) ? a.url : '', src: (a && a.src) || '', srcName: (a && a.srcName) || '' });
    if (state.url) URL.revokeObjectURL(state.url);
    state.url = URL.createObjectURL(blob);
    var fname = (meta.name || 'app').replace(/[^\w\u0600-\u06FF.-]+/g, '_').slice(0, 60) + '-signed.ipa';
    $('dlBtn').href = state.url; $('dlBtn').setAttribute('download', fname);
    $('dApp').innerHTML = a ? M.ico(a.icon, meta.name) : (state.icon ? M.ico(state.icon, meta.name) : '<span class="ico fb">' + esc(String(meta.name).slice(0, 1)) + '</span>');
    $('dName').textContent = meta.name;
    var sub = $('dSub'); sub.textContent = '';
    [['bid', meta.bundleId], ['', meta.version], ['', M.size(blob.size)], ['tw', meta.tweaks && meta.tweaks.length ? T('sg.tw.done', { n: meta.tweaks.length }) : '']].forEach(function (p, i) {
      if (!p[1]) return;
      if (sub.childNodes.length) { var dd = document.createElement('span'); dd.className = 'sep'; dd.textContent = '·'; sub.appendChild(dd); }
      var e = document.createElement('bdi'); e.dir = p[0] === 'tw' ? 'auto' : 'ltr'; if (p[0]) e.className = p[0]; e.textContent = p[1]; sub.appendChild(e);
    });
    var install = $('installBtn'); install.hidden = true; $('qrBtn').hidden = true; state.install = '';

    progress('upload', 0);
    try {
      var r = await fetch(FILES + '/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit',
        body: JSON.stringify({ size: blob.size, bundleId: meta.bundleId, version: meta.version, name: meta.name })
      });
      if (r.status === 429) throw code('rate');
      if (r.status === 413) throw code('toobig');
      if (!r.ok) throw code(r.status === 404 || r.status === 501 ? 'off' : 'upload');
      var u = await r.json();
      await uploadBlob(u, blob);
      install.href = u.installUrl; install.hidden = false;
      state.install = u.manifestUrl || ''; $('qrBtn').hidden = !state.install;
      $('dNote').textContent = '';
      allDone();
    } catch (e) {
      failed.upload = true; progress('upload', 0);
      $('dNote').textContent = e.code === 'off' ? T('e.off') : msg(e.code || 'upload') + ' · ' + T('e.dlInstead');
    }
    await new Promise(function (r) { setTimeout(r, 450); });   // let the last step tick in
    renewDone(true, '');
    view('done');
  }

  /* ---------- renew queue (from «مكتبتي»): re-sign each app with the current certificate, same bundle id ---------- */
  var RQ = 'madar.renew';
  function rq() { try { return JSON.parse(sessionStorage.getItem(RQ) || 'null'); } catch (e) { return null; } }
  function rqSave(q) { try { if (q) sessionStorage.setItem(RQ, JSON.stringify(q)); else sessionStorage.removeItem(RQ); } catch (e) {} }
  function rqLabel(q) { return T('my.of', { i: q.i + 1, n: q.q.length }); }
  async function renewRun() {
    var q = rq(); if (!q || q.i >= q.q.length) { rqSave(null); $('bQueue').hidden = true; return false; }
    var it = q.q[q.i], a = null;
    if (it.lib && it.id) a = await loadCatalogApp(it.id);
    else if (safeUrl(it.url)) a = { id: it.id, name: it.name, icon: it.icon, url: it.url, src: it.src, srcName: it.srcName, lib: false };
    $('bQueue').textContent = rqLabel(q); $('bQueue').hidden = false;
    if (!a || !safeUrl(a.url)) { renewSkip(T('e.gone')); return true; }
    state.ipa = null; state.app = a; showSource();
    $('oBundle').value = it.bundle || '';            // same bundle id, so the app's data stays
    $('tClone').checked = false; $('tRand').checked = false;
    state.tweaks = []; $('tRmTw').checked = false; renderTweaks();   // renewing re-signs as is, no tweaks
    if (!state.saved) { view('form'); showErr(T('my.need')); return true; }
    start(); return true;
  }
  function renewNextBtn(q) {
    var more = q && q.i + 1 < q.q.length, b = $('nextBtn');
    b.hidden = !q; if (!q) return;
    b.textContent = more ? T('my.next') + ' · ' + T('my.of', { i: q.i + 2, n: q.q.length }) : T('my.done');
    b.onclick = function () { var x = rq(); if (!x) return; x.i++; rqSave(x); if (x.i < x.q.length) renewRun(); else { rqSave(null); b.hidden = true; $('bQueue').hidden = true; location.href = './'; } };
  }
  function renewDone(ok, why) { var q = rq(); if (!q) return; q.res = q.res || []; q.res[q.i] = ok ? 'ok' : why; rqSave(q); renewNextBtn(q); $('dNote').textContent = ok ? $('dNote').textContent : why; }
  function renewSkip(why) { var q = rq(); if (!q) return; M.toast(T('my.failed', { r: why })); q.res = q.res || []; q.res[q.i] = why; q.i++; rqSave(q); if (q.i < q.q.length) setTimeout(renewRun, 900); else { rqSave(null); view('form'); $('bQueue').hidden = true; } }
  function renewFail(why) { if (!rq()) return false; renewSkip(why); return true; }

  /* ---------- QR: install on another device ---------- */
  var qrSheet = M.sheet($('qrSheet'));
  $('qrBtn').addEventListener('click', function () {
    if (!state.install) return;
    var link = location.origin + '/install.html?m=' + encodeURIComponent(state.install);
    function draw() {
      var q = qrcode(0, 'M'); q.addData(link); q.make();
      $('qrBox').innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      qrSheet.open(false);
    }
    if (window.qrcode) draw();
    else { var s = document.createElement('script'); s.src = 'vendor/qrcode/qrcode.js'; s.onload = draw; document.head.appendChild(s); }
  });

  /* ---------- drag & drop ---------- */
  function dropify(dropId, inputId) {
    var d = $(dropId);
    ['dragenter', 'dragover'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); d.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { d.addEventListener(t, function () { d.classList.remove('over'); }); });
    d.addEventListener('drop', function (e) {
      e.preventDefault();
      var f = e.dataTransfer.files; if (!f || !f.length) return;
      var inp = $(inputId), dt = new DataTransfer(); dt.items.add(f[0]); inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    });
  }

  /* ---------- init ---------- */
  (async function () {
    try { showSaved(await MadarCerts.info()); } catch (e) { showSaved(null); }
    var p = new URLSearchParams(location.search), id = p.get('app');
    if (p.get('renew') && rq()) { renderRecent(); refresh(); renewRun(); return; }
    if (p.get('pick')) {
      var x = null; try { x = JSON.parse(sessionStorage.getItem('madar.pick') || 'null'); } catch (e) {}
      if (x && safeUrl(x.url)) { state.app = { id: x.id, name: x.name, icon: x.icon, url: x.url, size: x.size, version: x.version, src: x.src, srcName: x.srcName, lib: !!x.lib && !x.src }; showSource(); }
    } else if (id) {
      var a = await loadCatalogApp(id);
      if (a && safeUrl(a.url)) { state.app = a; showSource(); }
    }
    renderRecent(); refresh();
  })();
})();
