/* Madar app details sheet: name, version, size, developer/bundle, about, screenshots,
   other builds, version history and a clear Sign button. Shows only what the data has.
   Library apps load their details on demand (32 shards); source apps carry their own. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var SHARDS = 32, shardCache = {};
  function shardOf(id) {
    var h = 0x811c9dc5, s = String(id).toLowerCase();
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h % SHARDS;
  }
  function detail(id) {
    var n = shardOf(id), k = (n < 10 ? '0' : '') + n;
    if (!shardCache[k]) {
      var get = function (u) { return fetch(u, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }); };
      shardCache[k] = get('/api/catalog?d=' + k).then(function (j) { if (!j || !j[id]) return get('data/detail/' + k + '.json'); return j; })
        .catch(function () { return get('data/detail/' + k + '.json'); }).catch(function () { delete shardCache[k]; return {}; });
    }
    return shardCache[k].then(function (j) { return (j && j[id]) || null; });
  }

  var el = document.createElement('div');
  el.className = 'sheet'; el.id = 'appSheet'; el.hidden = true; el.tabIndex = -1;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'asName');
  el.innerHTML = '<div class="grab" aria-hidden="true"><i></i></div><button class="icon-btn x" type="button" aria-label="' + esc(T('close')) + '">' + M.icon('x', 2.6) + '</button><div class="sheet-body" id="asBody"></div>';
  document.body.appendChild(el);
  var body = el.querySelector('#asBody'), cur = null;
  var sh = M.sheet(el, function () { cur = null; });

  function stat(k, v, ltr) { return v ? '<div><small>' + esc(T(k)) + '</small><b>' + (ltr ? '<bdi dir="ltr">' + esc(v) + '</bdi>' : esc(v)) + '</b></div>' : ''; }
  function irow(k, v, ltr) { return v ? '<div class="irow"><span>' + esc(T(k)) + '</span><b' + (ltr ? ' dir="ltr"' : '') + '>' + esc(v) + '</b></div>' : ''; }
  function ver(v) { return v && v !== '—' ? String(v).slice(0, 24) : ''; }
  // the original unsigned .ipa straight from its source host (plain link: no signing, no proxy)
  function ipaUrl(a) { var u = M.safeUrl(a.url || ''); return u && /^https:\/\//i.test(u) && !/^blob:/.test(u) ? u : ''; }
  function signHref(a) { return 'signing.html?app=' + encodeURIComponent(a.id); }

  function pick(a) {
    try { sessionStorage.setItem('madar.pick', JSON.stringify({ id: a.id, k: a.k, name: a.name, icon: a.icon, url: a.url, size: a.size || 0, version: a.version || '', src: a.src || '', srcName: a.srcName || '', lib: !!a.lib })); } catch (e) {}
    location.href = 'signing.html?pick=1';
  }

  /* ---------- translate the description into the UI language (free /api/translate) ---------- */
  var TR_MAX = 1800;
  function needsTr(t) {
    var ar = (t.match(/[\u0600-\u06FF]/g) || []).length, la = (t.match(/[A-Za-z]/g) || []).length;
    if (ar + la < 12) return false;
    return M.lang === 'ar' ? ar / (ar + la) < 0.5 : la / (ar + la) < 0.5;
  }
  function translateDesc(btn, el, err, orig, more) {
    var lbl = btn.querySelector('span');
    if (btn.getAttribute('aria-pressed') === 'true') {
      el.textContent = orig; btn.setAttribute('aria-pressed', 'false'); lbl.textContent = T('a.tr'); el.removeAttribute('dir'); return;
    }
    var q = orig.slice(0, TR_MAX), key = 'madar.tr:' + M.lang + ':' + q.length + ':' + q.slice(0, 40) + q.slice(-40);
    function show(text) {
      el.textContent = text + (orig.length > TR_MAX ? '…' : ''); el.setAttribute('dir', 'auto');
      el.classList.remove('clamp'); if (more) more.hidden = true;
      btn.setAttribute('aria-pressed', 'true'); lbl.textContent = T('a.orig'); err.hidden = true;
    }
    var c = null; try { c = sessionStorage.getItem(key); } catch (e) {}
    if (c) return show(c);
    btn.disabled = true; btn.classList.add('busy'); lbl.textContent = T('a.trBusy'); err.hidden = true;
    fetch('/api/translate?to=' + M.lang + '&q=' + encodeURIComponent(q), { headers: { accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (!d || !d.text) throw new Error('empty'); try { sessionStorage.setItem(key, d.text); } catch (e) {} show(d.text); })
      .catch(function () { lbl.textContent = T('a.tr'); err.textContent = T('a.trErr'); err.hidden = false; })
      .then(function () { btn.disabled = false; btn.classList.remove('busy'); });
  }

  /* ---------- screenshot gallery: only real screenshots ----------
     1) screenshots carried by the source entry; 2) else Apple's public iTunes lookup by bundle id
     through /api/appstore (small thumbs in the strip, full size only in the viewer). Hidden when none. */
  var galCache = {};
  function storeShots(a) {
    if (!a.id || !/^[A-Za-z0-9.-]{1,155}$/.test(a.id)) return Promise.resolve([]);
    if (!galCache[a.id]) galCache[a.id] = fetch('/api/appstore?id=' + encodeURIComponent(a.id) + '&name=' + encodeURIComponent(M.clean(a.name || '')), { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : { shots: [] }; }).then(function (j) { return (j && j.shots || []).filter(function (x) { return M.safeUrl(x.t) && M.safeUrl(x.f); }); })
      .catch(function () { delete galCache[a.id]; return []; });
    return galCache[a.id];
  }
  function tiles(list) {
    var land = list.length && list.every(function (x) { return x.w > x.h; });
    return '<div class="gal' + (land ? ' land' : '') + '">' + list.map(function (x, i) {
      return '<button type="button" data-gi="' + i + '" style="aspect-ratio:' + (x.w || 392) + '/' + (x.h || 696) + '" aria-label="' + esc(T('a.shots')) + ' ' + (i + 1) + '"><img src="' + esc(x.t) + '" alt="" loading="lazy" decoding="async"></button>';
    }).join('') + '</div>';
  }
  function galleryHtml(a, own) {
    var c = galCache[a.id] && galCache[a.id].done;
    if (own.length) return '<div class="blk gal-blk" id="asGal"><h3>' + esc(T('a.shots')) + '</h3>' + tiles(own.map(function (u) { return { t: u, f: u, w: 392, h: 696 }; })) + '</div>';
    if (c && !c.length) return '';
    if (c) return '<div class="blk gal-blk" id="asGal"><h3>' + esc(T('a.shots')) + '</h3>' + tiles(c) + '</div>';
    if (!a.lib && !a.id) return '';
    return '<div class="blk gal-blk" id="asGal" aria-busy="true"><h3>' + esc(T('a.shots')) + '</h3><div class="gal sk"><i></i><i></i><i></i></div></div>';
  }
  function bindGallery(box, list) {
    box.querySelectorAll('[data-gi]').forEach(function (b) {
      b.onclick = function () { viewer(list, +b.dataset.gi); };
      var im = b.querySelector('img');
      if (im) im.addEventListener('error', function () { b.remove(); if (!box.querySelector('[data-gi]')) box.remove(); });
    });
  }
  function fillGallery(a, own) {
    var box = body.querySelector('#asGal');
    if (!box) return;
    if (own.length) return bindGallery(box, own.map(function (u) { return { t: u, f: u }; }));
    var p = storeShots(a);
    p.then(function (list) {
      p.done = list;
      if (cur !== a) return;
      var bx = body.querySelector('#asGal'); if (!bx) return;
      if (!list.length) { bx.remove(); return; }
      if (bx.getAttribute('aria-busy')) { bx.removeAttribute('aria-busy'); bx.querySelector('.gal').outerHTML = tiles(list); }
      bindGallery(bx, list);
    });
  }
  var vw = null;
  function viewer(list, i) {
    if (!vw) {
      vw = document.createElement('div'); vw.className = 'gview'; vw.setAttribute('role', 'dialog'); vw.setAttribute('aria-modal', 'true');
      vw.innerHTML = '<button class="icon-btn x" type="button" aria-label="' + esc(T('close')) + '">' + M.icon('x', 2.6) + '</button><div class="gv-track"></div>';
      document.body.appendChild(vw);
      vw.querySelector('.x').onclick = function () { vw.hidden = true; };
      vw.addEventListener('click', function (e) { if (e.target === vw || e.target.classList.contains('gv-track')) vw.hidden = true; });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !vw.hidden) vw.hidden = true; });
    }
    var tr = vw.querySelector('.gv-track');
    tr.innerHTML = list.map(function (x) { return '<div class="gv-item"><img src="' + esc(x.f) + '" alt="" decoding="async"></div>'; }).join('');
    vw.hidden = false;
    requestAnimationFrame(function () { var it = tr.children[i]; if (it) it.scrollIntoView({ inline: 'start', block: 'nearest' }); });
  }

  /* similar apps from the library: same category first (newest first), then same developer; max 10 */
  function similar(a) {
    var L = M.libApps; if (!L || !L.length) return [];
    var seen = {}, out = [], me = M.clean(a.name || '').toLowerCase(), dev = String(a.developer || '').toLowerCase();
    seen[a.id] = 1;
    function take(x) { var n = M.clean(x.name).toLowerCase(); if (seen[x.id] || seen['n:' + n] || n === me) return; seen[x.id] = seen['n:' + n] = 1; out.push(x); }
    if (a.category) L.filter(function (x) { return x.category === a.category; }).sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); }).slice(0, 40).forEach(function (x) { if (out.length < 10) take(x); });
    if (dev && out.length < 10) L.forEach(function (x) { if (out.length < 10 && String(x.developer || '').toLowerCase() === dev) take(x); });
    return out.slice(0, 10);
  }

  /* ---------- developer: all library apps by the same developer (case/space-insensitive) ---------- */
  function devKey(v) { return String(v || '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function devApps(a) {
    var L = M.libApps, k = devKey(a.developer); if (!L || !k) return [];
    return L.filter(function (x) { return devKey(x.developer) === k; });
  }
  function renderDev(a, list) {
    body.innerHTML = '<div class="dvh"><button class="icon-btn" type="button" id="dvBack" aria-label="' + esc(T('a.back')) + '">' + M.icon('chev', 2.2) + '</button><div style="min-width:0"><h2 id="asName">' + esc(a.developer) + '</h2><small>' + M.num(list.length) + ' ' + esc(T('lib.apps')) + '</small></div></div>' +
      '<div class="ilist dvl">' + list.map(function (x, i) {
        var v = ver(x.version);
        return '<div class="irow" role="button" tabindex="0" data-dv="' + i + '">' + M.ico(x.icon, x.name) + '<span class="t"><b>' + esc(M.clean(x.name)) + '</b><small>' + esc(T('c.' + x.category)) + (v ? ' · <bdi dir="ltr">' + esc(v) + '</bdi>' : '') + '</small></span><a class="pill" href="' + esc(signHref(x)) + '" data-sign data-track="' + esc(x.id) + '">' + esc(T('get')) + '</a></div>';
      }).join('') + '</div>';
    body.scrollTop = 0;
    body.querySelector('#dvBack').onclick = function () { open(a, false, true); };
    body.querySelectorAll('[data-dv]').forEach(function (r) { r.onclick = function (e) { if (e.target.closest('[data-sign]')) return; var x = list[+r.dataset.dv]; if (x) open(x, false, true); }; });
  }

  /* previous versions: other builds of the same bundle id in the catalog + versions[] with their own link */
  function olderOf(a, d) {
    var cur = ver(a.version), seen = {}, out = [];
    function add(x) { var v = ver(x.v); if (!x.url || !M.safeUrl(x.url) || (v && v === cur && x.url === a.url)) return; var k = v + '|' + x.url; if (seen[k]) return; seen[k] = 1; out.push(x); }
    ((d && d.builds) || []).forEach(function (b) { add({ v: b.v, url: b.url, size: b.size, date: b.date, name: b.name, icon: b.icon }); });
    ((d && d.vers) || a.vers || []).forEach(function (v) { add({ v: v.v || v.version, url: v.url, size: v.size, date: v.date }); });
    out.sort(function (x, y) { return M.newerVersion(x.v, y.v) ? -1 : M.newerVersion(y.v, x.v) ? 1 : String(y.date || '').localeCompare(String(x.date || '')); });
    return out.slice(0, 12);
  }

  function render(a, d) {
    d = d || {};
    var desc = d.desc || a.desc || '', sub = d.sub || a.sub || '';
    var own = (d.shots || a.shots || []).map(function (x) { return typeof x === 'string' ? x : x && (x.imageURL || x.url); }).filter(M.safeUrl).slice(0, 6);
    var vers = d.vers || a.vers || [];
    var fav = M.favs.has(a.k), later = M.later.has(a.k), h = a.id && M.hist.byId()[a.id], devL = a.lib ? devApps(a) : [], devN = devL.length, older = olderOf(a, d);
    var html = '<div class="ah">' + M.ico(a.icon, a.name) + '<div style="min-width:0"><h2 id="asName">' + esc(M.clean(a.name)) + '</h2>' +
      (a.developer && devN > 1 ? '<button class="dev lnk" type="button" id="asDev">' + esc(a.developer) + M.icon('chev', 2.4) + '</button>' : a.developer || sub ? '<span class="dev">' + esc(a.developer || sub) + '</span>' : '') + '</div></div>' +
      '<div class="ah-acts"><a class="btn primary" id="asSign" data-track="' + esc(a.id || '') + '" href="' + (a.lib && !a.alt ? esc(signHref(a)) : '#') + '">' + M.icon('down') + esc(T('a.sign')) + '</a>' +
      (ipaUrl(a) ? '<a class="btn ipa" id="asIpa" data-track="' + esc(a.id || '') + '" href="' + esc(ipaUrl(a)) + '" download target="_blank" rel="noopener noreferrer" title="' + esc(T('a.ipaT')) + '">' + M.icon('box') + '<span dir="auto">' + esc(T('a.ipa')) + '</span></a>' : '') +
      '<button class="icon-btn' + (fav ? ' on' : '') + '" id="asFav" type="button" aria-label="' + esc(T(fav ? 'a.unfav' : 'a.fav')) + '" aria-pressed="' + fav + '">' + M.icon('heart', 2) + '</button>' +
      '<button class="icon-btn' + (later ? ' on' : '') + '" id="asLater" type="button" aria-label="' + esc(T(later ? 'a.unlater' : 'a.later')) + '" aria-pressed="' + later + '">' + M.icon('bookmark', 2) + '</button>' +
      '<button class="icon-btn" id="asShare" type="button" aria-label="' + esc(T('a.share')) + '">' + M.icon('share', 2) + '</button></div>';
    var st = stat('a.version', ver(a.version), 1) + stat('a.size', a.size ? M.size(a.size) : '', 1) + stat('a.ios', a.minOS ? a.minOS + '+' : '', 1) + stat('a.date', a.date ? M.date(a.date, { month: 'short', day: 'numeric' }) : '');
    if (st) html += '<div class="stats">' + st + '</div>';
    if (h) html += '<p class="note">' + esc(T('a.signed')) + ' <bdi dir="ltr">' + esc(ver(h.version)) + '</bdi> · ' + esc(M.date(h.at)) + '</p>';
    html += galleryHtml(a, own);
    var trOk = desc && needsTr(desc);
    if (desc) html += '<div class="blk"><div class="blk-h"><h3>' + esc(T('a.about')) + '</h3>' + (trOk ? '<button class="pill tr" id="asTr" type="button" aria-pressed="false">' + M.icon('globe', 2) + '<span>' + esc(T('a.tr')) + '</span></button>' : '') + '</div><p class="desc clamp" id="asDesc">' + esc(desc) + '</p><p class="tr-err" id="asTrErr" role="status" hidden></p><button class="desc-more" id="asMore" type="button" hidden>' + esc(T('a.more')) + '</button></div>';
    if (older.length) html += '<details class="blk older"><summary class="ilist"><span class="irow"><span>' + esc(T('a.older')) + '</span><b>' + M.num(older.length) + '</b>' + M.icon('chev', 2.2) + '</span></summary><div class="ilist">' + older.map(function (b, i) {
      var meta = [b.size ? '<bdi dir="ltr">' + esc(M.size(b.size)) + '</bdi>' : '', b.date ? esc(M.date(b.date)) : ''].filter(Boolean).join(' · ');
      return '<div class="irow"><span class="t"><b dir="ltr">' + esc(ver(b.v) || M.clean(b.name || a.name)) + '</b><small>' + meta + '</small></span><button class="pill" type="button" data-old="' + i + '">' + esc(T('get')) + '</button></div>';
    }).join('') + '</div></details>';
    else if (vers.length > 1) html += '<div class="blk"><h3>' + esc(T('a.history')) + '</h3><div class="ilist">' + vers.slice(0, 8).map(function (v) {
      return '<div class="vh"><div class="top"><bdi dir="ltr">' + esc(v.v || v.version) + '</bdi><small>' + esc(v.date ? M.date(v.date) : '') + '</small></div>' + (v.notes ? '<p>' + esc(v.notes) + '</p>' : '') + '</div>';
    }).join('') + '</div></div>';
    var sim = similar(a);
    if (sim.length) html += '<div class="blk"><h3>' + esc(T('a.similar')) + '</h3><div class="mini sim">' + sim.map(function (x, i) { return '<button class="mi" type="button" data-sim="' + i + '">' + M.ico(x.icon, x.name) + '<span>' + esc(M.clean(x.name)) + '</span></button>'; }).join('') + '</div></div>';
    var info = irow('a.dev', a.developer) + irow('a.cat', a.category ? T('c.' + a.category) : '') + irow('a.bundle', a.id, true) + irow('a.source', a.srcName || '') + irow('a.size', a.size ? M.size(a.size) : '');
    if (info) html += '<div class="blk"><h3>' + esc(T('a.info')) + '</h3><div class="ilist">' + info + '</div></div>';
    body.innerHTML = html;

    var dEl = body.querySelector('#asDesc'), more = body.querySelector('#asMore');
    if (dEl && more) requestAnimationFrame(function () { if (dEl.scrollHeight > dEl.clientHeight + 2) more.hidden = false; });
    if (more) more.onclick = function () { dEl.classList.remove('clamp'); more.hidden = true; };
    fillGallery(a, own);
    body.querySelectorAll('[data-sim]').forEach(function (b) { b.onclick = function () { var x = sim[+b.dataset.sim]; if (x) open(x, false, true); }; });
    var trB = body.querySelector('#asTr');
    if (trB) trB.onclick = function () { translateDesc(trB, dEl, body.querySelector('#asTrErr'), desc, more); };
    body.querySelector('#asSign').onclick = function (e) {
      if (a.lib && !a.alt) { recordView(a); return; }
      e.preventDefault(); pick(a);
    };
    body.querySelector('#asFav').onclick = function () {
      var on = M.favs.toggle({ k: a.k, id: a.id, name: a.name, icon: a.icon, lib: !!a.lib, src: a.src || '' });
      this.classList.toggle('on', on); this.setAttribute('aria-pressed', on); this.setAttribute('aria-label', T(on ? 'a.unfav' : 'a.fav'));
      document.dispatchEvent(new CustomEvent('madar:favs'));
    };
    body.querySelector('#asShare').onclick = function () {
      var url = a.lib ? location.origin + '/?app=' + encodeURIComponent(a.id) : location.origin + '/sources.html?add=' + encodeURIComponent(a.src || '') + '&app=' + encodeURIComponent(a.id || '');
      var data = { title: M.clean(a.name), url: url };
      if (navigator.share) navigator.share(data).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { M.toast(T('a.copied')); });
    };
    body.querySelectorAll('[data-old]').forEach(function (b) {
      b.onclick = function () {
        var x = older[Number(b.dataset.old)];
        pick({ id: a.id, k: a.k + '#v' + b.dataset.old, name: a.name, icon: x.icon || a.icon, url: x.url, size: x.size, version: x.v, lib: !!a.lib, src: a.src, srcName: a.srcName });
      };
    });
    var dvB = body.querySelector('#asDev'); if (dvB) dvB.onclick = function () { renderDev(a, devL); };
    body.querySelector('#asLater').onclick = function () {
      var on = M.later.toggle({ k: a.k, id: a.id, name: a.name, icon: a.icon, lib: !!a.lib, url: a.url, src: a.src || '', srcName: a.srcName || '', version: a.version || '', size: a.size || 0 });
      this.classList.toggle('on', on); this.setAttribute('aria-pressed', on); this.setAttribute('aria-label', T(on ? 'a.unlater' : 'a.later'));
      M.toast(T(on ? 'later.added' : 'later.removed'));
      document.dispatchEvent(new CustomEvent('madar:later'));
    };
  }
  function recordView() {}

  /* a: normalized app; lib apps get details fetched */
  function open(a, push, inside) {
    cur = a;
    render(a, M.appDetailCache && M.appDetailCache[a.id] || null);
    if (inside) body.scrollTop = 0; else sh.open(push);
    if (a.lib) detail(a.id).then(function (d) { if (d) (M.appDetailCache = M.appDetailCache || {})[a.id] = d; if (cur === a && d) { var y = el.querySelector('.sheet-body').scrollTop; render(a, d); el.querySelector('.sheet-body').scrollTop = y; } });
  }
  M.openApp = open;
  M.appDetail = detail;
  M.pickApp = pick;
})();
