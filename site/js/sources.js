/* Madar sources page: add / remove app sources (stored on this device), browse their apps
   merged or per source, open details, sign. Source JSON is read directly when the host allows
   it (CORS), otherwise through /api/source (JSON only). Madar adds no sources by itself. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc, S = window.MadarSources;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'madar.sources', PAGE = 40;
  // Open-source sources from the AltStore / SideStore projects themselves (one tap to add).
  var SUGGEST = [
    { url: 'https://community-apps.sidestore.io/sidecommunity.json', name: 'SideStore Team Picks' },
    { url: 'https://cdn.altstore.io/file/altstore/apps.json', name: 'AltStore' }
  ];
  var srcs = M.json(KEY, []), data = {}, active = '', shown = 0, result = [];
  function save() { M.setJson(KEY, srcs.map(function (s) { return { url: s.url, name: s.name, icon: s.icon, count: s.count }; })); }

  function load(url) {
    var get = function (u, cors) { return fetch(u, { mode: cors ? 'cors' : 'same-origin', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }); };
    return get(url, true).catch(function () { return get('/api/source?u=' + encodeURIComponent(url), false); })
      .then(function (j) { return S.parse(j, url); });
  }
  function norm(u) {
    u = String(u || '').trim(); if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    return S.https(u);
  }

  function renderSources() {
    var box = $('mine');
    $('mineH').hidden = !srcs.length; box.hidden = !srcs.length;
    box.innerHTML = srcs.map(function (s, i) {
      var st = data[s.url];
      var sub = st && st.err ? T('src.fail') : st && st.apps ? M.num(st.apps.length) + ' ' + T('lib.apps') : T('src.loading');
      return '<div class="cell">' + M.ico(s.icon, s.name || S.hostOf(s.url), 'tile') + '<span class="t"><b>' + esc(s.name || S.hostOf(s.url)) + '</b><small dir="ltr" style="text-align:start">' + esc(S.hostOf(s.url)) + ' · ' + esc(sub) + '</small></span>' +
        '<button class="icon-btn" type="button" data-rm="' + i + '" aria-label="' + esc(T('src.remove')) + '">' + M.icon('trash', 1.9) + '</button></div>';
    }).join('');
    var sug = SUGGEST.filter(function (x) { return !srcs.some(function (s) { return s.url === x.url; }); });
    $('sugH').hidden = !sug.length; $('sug').hidden = !sug.length;
    $('sug').innerHTML = sug.map(function (x) {
      return '<div class="cell"><span class="tile">' + M.icon('layers') + '</span><span class="t"><b>' + esc(x.name) + '</b><small dir="ltr" style="text-align:start">' + esc(S.hostOf(x.url)) + '</small></span><button class="pill" type="button" data-add="' + esc(x.url) + '">' + esc(T('src.add')) + '</button></div>';
    }).join('');
    $('none').hidden = !!srcs.length;
    renderChips(); renderList();
  }
  function allApps() {
    var out = [];
    srcs.forEach(function (s) { var d = data[s.url]; if (d && d.apps && (!active || active === s.url)) out = out.concat(d.apps); });
    return out;
  }
  function renderChips() {
    var ok = srcs.filter(function (s) { return data[s.url] && data[s.url].apps; });
    $('appsSec').hidden = !ok.length;
    if (active && !ok.some(function (s) { return s.url === active; })) active = '';
    var total = 0; ok.forEach(function (s) { total += data[s.url].apps.length; });
    $('chips').innerHTML = ok.length > 1 ? '<button class="chip' + (!active ? ' on' : '') + '" type="button" data-s="">' + M.icon('star') + esc(T('cat.all')) + '<b>' + M.num(total) + '</b></button>' + ok.map(function (s) {
      return '<button class="chip' + (active === s.url ? ' on' : '') + '" type="button" data-s="' + esc(s.url) + '">' + esc(s.name || S.hostOf(s.url)) + '<b>' + M.num(data[s.url].apps.length) + '</b></button>';
    }).join('') : '';
    $('chips').hidden = ok.length < 2;
  }
  function row(a) {
    var v = a.version ? String(a.version).slice(0, 16) : '';
    return '<div class="row" role="button" tabindex="0" data-k="' + esc(a.k) + '">' + M.ico(a.icon, a.name) + '<span class="info"><span class="name">' + esc(a.name) + '</span><span class="sub"><span class="c">' + esc(multi ? a.srcName : (a.developer || a.srcName)) + '</span>' +
      (v ? '<i>·</i><bdi dir="ltr">' + esc(v) + '</bdi>' : '') + '</span></span><button class="pill" type="button" data-get>' + esc(T('get')) + '</button></div>';
  }
  var byK = {}, multi = false;
  function renderList() {
    multi = srcs.filter(function (x) { return data[x.url] && data[x.url].apps; }).length > 1 && !active;
    var s = $('q').value.trim().toLowerCase();
    var apps = allApps(); byK = {}; apps.forEach(function (a) { byK[a.k] = a; });
    result = s ? apps.filter(function (a) { return (a.name + ' ' + a.developer + ' ' + a.id + ' ' + a.section).toLowerCase().indexOf(s) >= 0; }) : apps;
    shown = Math.min(PAGE, result.length);
    $('list').innerHTML = result.slice(0, shown).map(row).join('');
    $('list').hidden = !result.length; $('empty').hidden = !!result.length || !apps.length;
    $('appsN').textContent = M.num(result.length);
  }
  function more() { if (shown >= result.length) return; var f = shown; shown = Math.min(result.length, shown + PAGE); $('list').insertAdjacentHTML('beforeend', result.slice(f, shown).map(row).join('')); }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (e[0].isIntersecting) more(); }, { root: M.scroller, rootMargin: '0px 0px 1400px 0px' }).observe($('sentinel'));

  function fetchOne(s) {
    data[s.url] = {};
    return load(s.url).then(function (r) {
      data[s.url] = { apps: r.apps }; s.name = s.name || r.name; if (r.name) s.name = r.name; s.icon = r.icon || s.icon; s.count = r.apps.length; save(); renderSources();
      return r;
    }, function () { data[s.url] = { err: 1 }; renderSources(); });
  }
  function add(raw, openId) {
    var url = norm(raw);
    if (!url) { showErr(T('src.bad')); return; }
    if (srcs.some(function (s) { return s.url === url; })) { showErr(T('src.dup')); return; }
    showErr('');
    var btn = $('addBtn'); btn.disabled = true;
    load(url).then(function (r) {
      var s = { url: url, name: r.name, icon: r.icon, count: r.apps.length };
      srcs.unshift(s); data[url] = { apps: r.apps }; save(); $('url').value = ''; renderSources();
      if (openId) { var a = r.apps.filter(function (x) { return x.id === openId; })[0]; if (a) M.openApp(a, false); }
    }, function () { showErr(T('src.fail')); }).then(function () { btn.disabled = false; });
  }
  function showErr(t) { $('err').hidden = !t; $('err').textContent = t || ''; }

  $('addForm').addEventListener('submit', function (e) { e.preventDefault(); add($('url').value); });
  $('mine').addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]'); if (!b) return;
    var s = srcs.splice(Number(b.dataset.rm), 1)[0]; if (s) delete data[s.url];
    save(); renderSources();
  });
  $('sug').addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) add(b.dataset.add); });
  $('chips').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; active = b.dataset.s; renderChips(); renderList(); });
  var t; $('q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(renderList, 120); });
  $('list').addEventListener('click', function (e) {
    var r = e.target.closest('[data-k]'); if (!r) return; var a = byK[r.dataset.k]; if (!a) return;
    if (e.target.closest('[data-get]')) M.pickApp(a); else M.openApp(a);
  });
  $('list').addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-k]')) { e.preventDefault(); var a = byK[e.target.dataset.k]; if (a) M.openApp(a); } });

  renderSources();
  Promise.all(srcs.map(fetchOne)).then(function () {
    var p = new URLSearchParams(location.search), addU = p.get('add'), app = p.get('app');
    if (addU) {
      var u = norm(addU), have = srcs.some(function (s) { return s.url === u; });
      if (!have) add(addU, app);
      else if (app && data[u] && data[u].apps) { var a = data[u].apps.filter(function (x) { return x.id === app; })[0]; if (a) M.openApp(a, false); }
    }
  });
})();
