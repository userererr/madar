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
  function signHref(a) { return 'signing.html?app=' + encodeURIComponent(a.id); }

  function pick(a) {
    try { sessionStorage.setItem('madar.pick', JSON.stringify({ id: a.id, k: a.k, name: a.name, icon: a.icon, url: a.url, size: a.size || 0, version: a.version || '', src: a.src || '', srcName: a.srcName || '', lib: !!a.lib })); } catch (e) {}
    location.href = 'signing.html?pick=1';
  }

  function render(a, d) {
    d = d || {};
    var desc = d.desc || a.desc || '', sub = d.sub || a.sub || '';
    var shots = (d.shots || a.shots || []).filter(M.safeUrl).slice(0, 8);
    var vers = d.vers || a.vers || [], builds = d.builds || [];
    var fav = M.favs.has(a.k), h = a.id && M.hist.byId()[a.id];
    var html = '<div class="ah">' + M.ico(a.icon, a.name) + '<div style="min-width:0"><h2 id="asName">' + esc(M.clean(a.name)) + '</h2>' +
      (a.developer || sub ? '<span class="dev">' + esc(a.developer || sub) + '</span>' : '') + '</div></div>' +
      '<div class="ah-acts"><a class="btn primary" id="asSign" href="' + (a.lib && !a.alt ? esc(signHref(a)) : '#') + '">' + M.icon('down', 2.2) + esc(T('a.sign')) + '</a>' +
      '<button class="icon-btn' + (fav ? ' on' : '') + '" id="asFav" type="button" aria-label="' + esc(T(fav ? 'a.unfav' : 'a.fav')) + '" aria-pressed="' + fav + '">' + M.icon('heart', 2) + '</button>' +
      '<button class="icon-btn" id="asShare" type="button" aria-label="' + esc(T('a.share')) + '">' + M.icon('share', 2) + '</button></div>';
    var st = stat('a.version', ver(a.version), 1) + stat('a.size', a.size ? M.size(a.size) : '', 1) + stat('a.ios', a.minOS ? a.minOS + '+' : '', 1) + stat('a.date', a.date ? M.date(a.date, { month: 'short', day: 'numeric' }) : '');
    if (st) html += '<div class="stats">' + st + '</div>';
    if (h) html += '<p class="note">' + esc(T('a.signed')) + ' <bdi dir="ltr">' + esc(ver(h.version)) + '</bdi> · ' + esc(M.date(h.at)) + '</p>';
    if (desc) html += '<div class="blk"><h3>' + esc(T('a.about')) + '</h3><p class="desc clamp" id="asDesc">' + esc(desc) + '</p><button class="desc-more" id="asMore" type="button" hidden>' + esc(T('a.more')) + '</button></div>';
    if (shots.length) html += '<div class="blk"><h3>' + esc(T('a.shots')) + '</h3><div class="shots">' + shots.map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy" decoding="async" data-hide>'; }).join('') + '</div></div>';
    if (builds.length) html += '<div class="blk"><h3>' + esc(T('a.builds')) + '</h3><div class="ilist">' + builds.map(function (b, i) {
      var meta = [ver(b.v) ? '<bdi dir="ltr">' + esc(ver(b.v)) + '</bdi>' : '', b.size ? '<bdi dir="ltr">' + esc(M.size(b.size)) + '</bdi>' : '', b.date ? esc(M.date(b.date)) : ''].filter(Boolean).join(' · ');
      return '<div class="irow">' + M.ico(b.icon || a.icon, b.name || a.name) + '<span class="t"><b>' + esc(M.clean(b.name || a.name)) + '</b><small>' + meta + '</small></span><button class="pill" type="button" data-build="' + i + '">' + esc(T('get')) + '</button></div>';
    }).join('') + '</div></div>';
    if (vers.length > 1) html += '<div class="blk"><h3>' + esc(T('a.history')) + '</h3><div class="ilist">' + vers.slice(0, 8).map(function (v) {
      return '<div class="vh"><div class="top"><bdi dir="ltr">' + esc(v.v || v.version) + '</bdi><small>' + esc(v.date ? M.date(v.date) : '') + '</small></div>' + (v.notes ? '<p>' + esc(v.notes) + '</p>' : '') + '</div>';
    }).join('') + '</div></div>';
    var info = irow('a.dev', a.developer) + irow('a.cat', a.category ? T('c.' + a.category) : '') + irow('a.bundle', a.id, true) + irow('a.source', a.srcName || '') + irow('a.size', a.size ? M.size(a.size) : '');
    if (info) html += '<div class="blk"><h3>' + esc(T('a.info')) + '</h3><div class="ilist">' + info + '</div></div>';
    body.innerHTML = html;

    var dEl = body.querySelector('#asDesc'), more = body.querySelector('#asMore');
    if (dEl && more) requestAnimationFrame(function () { if (dEl.scrollHeight > dEl.clientHeight + 2) more.hidden = false; });
    if (more) more.onclick = function () { dEl.classList.remove('clamp'); more.hidden = true; };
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
    body.querySelectorAll('[data-build]').forEach(function (b) {
      b.onclick = function () {
        var x = builds[Number(b.dataset.build)];
        pick({ id: a.id, k: a.k + '#' + b.dataset.build, name: x.name || a.name, icon: x.icon || a.icon, url: x.url, size: x.size, version: x.v, lib: !!a.lib, src: a.src, srcName: a.srcName });
      };
    });
  }
  function recordView() {}

  /* a: normalized app; lib apps get details fetched */
  function open(a, push) {
    cur = a;
    render(a, null);
    sh.open(push);
    if (a.lib) detail(a.id).then(function (d) { if (cur === a && d) { var y = el.querySelector('.sheet-body').scrollTop; render(a, d); el.querySelector('.sheet-body').scrollTop = y; } });
  }
  M.openApp = open;
  M.appDetail = detail;
  M.pickApp = pick;
})();
