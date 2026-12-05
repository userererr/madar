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
  // one source per page: sources.html lists them; sources.html?s=<url> shows that source's apps
  var ONE = new URLSearchParams(location.search).get('s') || '';
  if (ONE && !srcs.some(function (s) { return s.url === ONE; })) { location.replace('sources.html'); return; }
  active = ONE;
  function openSrc(url) { location.href = 'sources.html?s=' + encodeURIComponent(url); }
  function save() { M.setJson(KEY, srcs.map(function (s) { return { url: s.url, name: s.name, icon: s.icon, count: s.count }; })); }

  function load(url) {
    var get = function (u, cors) { return fetch(u, { mode: cors ? 'cors' : 'same-origin', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); }); };
    return get(url, true).catch(function () { return get('/api/source?u=' + encodeURIComponent(url), false); })
      .catch(function () { throw new Error('http'); })
      .then(function (t) { var j; try { j = JSON.parse(t); } catch (e) { throw new Error('json'); } var r; try { r = S.parse(j, url); } catch (e) { throw new Error('json'); } if (!r.apps.length) throw new Error('empty'); return r; });
  }
  function errText(e) { var c = e && e.message; return T(c === 'json' ? 'src.badjson' : c === 'empty' ? 'src.empty' : 'src.http'); }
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
      return '<div class="swr"><button class="swdel" type="button" data-rm="' + i + '" tabindex="-1">' + esc(T('src.remove')) + '</button><div class="cell srow" role="link" tabindex="0" data-open="' + i + '">' + M.ico(s.icon, s.name || S.hostOf(s.url), 'tile') + '<span class="t"><b>' + esc(s.name || S.hostOf(s.url)) + '</b>' + (st && st.err ? '<small>' + esc(T('src.fail')) + '</small>' : '') + '</span>' +
        '<span class="go" aria-hidden="true">' + M.icon('chev', 2.2) + '</span></div></div>';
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
    $('appsSec').hidden = !ok.length || (!ONE && !$('q').value.trim());
    if (active && !ok.some(function (s) { return s.url === active; })) active = '';
    var total = 0; ok.forEach(function (s) { total += data[s.url].apps.length; });
    $('chips').innerHTML = ok.length > 1 ? '<button class="chip' + (!active ? ' on' : '') + '" type="button" data-s="">' + M.icon('star') + esc(T('cat.all')) + '<b>' + M.num(total) + '</b></button>' + ok.map(function (s) {
      return '<button class="chip' + (active === s.url ? ' on' : '') + '" type="button" data-s="' + esc(s.url) + '">' + esc(s.name || S.hostOf(s.url)) + '<b>' + M.num(data[s.url].apps.length) + '</b></button>';
    }).join('') : '';
    $('chips').hidden = true; $('chips').innerHTML = '';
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
  /* add by link: validate → preview (name + app count) → confirm. One-tap sources skip the preview. */
  var pending = null;
  function commit(url, r, openId) {
    var s = { url: url, name: r.name, icon: r.icon, count: r.apps.length };
    srcs.unshift(s); data[url] = { apps: r.apps }; save(); $('url').value = ''; pending = null; preview(null); renderSources();
    if (openId) { var a = r.apps.filter(function (x) { return x.id === openId; })[0]; if (a) M.openApp(a, false); }
  }
  function preview(p) {
    var box = $('srcPrev'); box.hidden = !p; if (!p) { box.innerHTML = ''; return; }
    box.innerHTML = M.ico(p.r.icon, p.r.name, 'lic') + '<span class="lt2"><b>' + esc(p.r.name) + '</b><small>' + M.num(p.r.apps.length) + ' ' + esc(T('lib.apps')) + ' · <bdi dir="ltr">' + esc(S.hostOf(p.url)) + '</bdi></small></span><button class="btn primary sm" type="button" id="srcOk">' + esc(T('src.confirm')) + '</button>';
    $('srcOk').onclick = function () { if (pending) commit(pending.url, pending.r, pending.openId); };
  }
  function add(raw, openId, direct) {
    var url = norm(raw); preview(null); pending = null;
    if (!url) { showErr(T('src.bad')); return; }
    if (srcs.some(function (s) { return s.url === url; })) { showErr(T('src.dup')); return; }
    showErr('');
    var btn = $('addBtn'), lbl = btn.querySelector('span'); btn.disabled = true; lbl.textContent = T('src.checking');
    load(url).then(function (r) {
      if (direct) return commit(url, r, openId);
      pending = { url: url, r: r, openId: openId }; preview(pending);
    }, function (e) { showErr(errText(e)); }).then(function () { btn.disabled = false; lbl.textContent = T('src.check'); });
  }
  function showErr(t) { $('err').hidden = !t; $('err').textContent = t || ''; }

  $('addForm').addEventListener('submit', function (e) { e.preventDefault(); add($('url').value); });
  // swipe a source row (like iOS Mail) to reveal Delete; a long swipe deletes it
  (function () {
    var box = $('mine'), W = 84, cur = null, x0 = 0, y0 = 0, dx = 0, base = 0, mode = 0, moved = false;
    var dir = document.documentElement.dir === 'rtl' ? 1 : -1; // RTL: swipe right; LTR: swipe left
    function rowOf(el) { return el && el.closest && el.closest('.swr'); }
    function set(r, v, anim) { var c = r.querySelector('.srow'); c.style.transition = anim ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none'; c.style.transform = v ? 'translateX(' + (v * dir) + 'px)' : ''; r.classList.toggle('open', v >= W); }
    function closeAll(except) { box.querySelectorAll('.swr.open').forEach(function (r) { if (r !== except) set(r, 0, true); }); }
    box.addEventListener('pointerdown', function (e) { var r = rowOf(e.target); if (!r || e.target.closest('.swdel')) return; cur = r; x0 = e.clientX; y0 = e.clientY; dx = 0; mode = 0; moved = false; base = r.classList.contains('open') ? W : 0; });
    box.addEventListener('pointermove', function (e) {
      if (!cur) return; var mx = (e.clientX - x0) * dir, my = e.clientY - y0;
      if (!mode) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; mode = Math.abs(mx) > Math.abs(my) ? 1 : 2; if (mode === 1) { closeAll(cur); try { cur.setPointerCapture(e.pointerId); } catch (_) {} } }
      if (mode !== 1) return; moved = true; e.preventDefault();
      dx = Math.max(0, base + mx); var full = cur.offsetWidth; if (dx > W) dx = W + (dx - W) * (dx > full * .55 ? 1 : .6);
      set(cur, dx, false); cur.classList.toggle('far', dx > full * .55);
    });
    function end() {
      if (!cur) return; var r = cur; cur = null; if (mode !== 1) return;
      if (r.classList.contains('far')) { r.classList.remove('far'); r.querySelector('.swdel').click(); return; }
      set(r, dx > W * .5 ? W : 0, true);
    }
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    box.addEventListener('click', function (e) { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; return; } var r = rowOf(e.target); if (r && r.classList.contains('open') && !e.target.closest('.swdel')) { e.stopImmediatePropagation(); set(r, 0, true); } }, true);
    document.addEventListener('pointerdown', function (e) { if (!box.contains(e.target)) closeAll(); });
  })();
  $('mine').addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]');
    if (!b) { var o = e.target.closest('[data-open]'); if (o && srcs[o.dataset.open]) openSrc(srcs[o.dataset.open].url); return; }
    var s = srcs.splice(Number(b.dataset.rm), 1)[0]; if (s) delete data[s.url];
    save(); renderSources();
  });
  $('sug').addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) add(b.dataset.add, null, true); });
  $('url').addEventListener('input', function () { if (pending) { pending = null; preview(null); } showErr(''); });
  $('chips').addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (!b) return; active = b.dataset.s; renderChips(); renderList(); });
  var t; $('q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { if (!ONE) { var on = !!$('q').value.trim(); document.querySelector('.narrow-in').hidden = on; renderChips(); } renderList(); }, 120); });
  // list page: one search box over every source; results replace the list while typing
  if (!ONE) {
    var sb = document.querySelector('#appsSec .sbar'); document.querySelector('.lt').after(sb); sb.classList.add('src-search'); sb.hidden = !srcs.length;
    document.querySelector('#appsSec .sec-h').style.display = 'none'; $('appsSec').classList.add('one');
    $('q').addEventListener('search', function () { if (!$('q').value) { document.querySelector('.narrow-in').hidden = false; renderChips(); renderList(); } });
  }
  $('list').addEventListener('click', function (e) {
    var r = e.target.closest('[data-k]'); if (!r) return; var a = byK[r.dataset.k]; if (!a) return;
    if (e.target.closest('[data-get]')) M.pickApp(a); else M.openApp(a);
  });
  $('list').addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-k]')) { e.preventDefault(); var a = byK[e.target.dataset.k]; if (a) M.openApp(a); } });

  $('mine').addEventListener('keydown', function (e) { var o = e.target.closest && e.target.closest('[data-open]'); if (o && e.target === o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openSrc(srcs[o.dataset.open].url); } });
  if (ONE) {
    var me = srcs.filter(function (s) { return s.url === ONE; })[0];
    ['addForm', 'none', 'mineH', 'mine', 'sugH', 'sug'].forEach(function (id) { $(id).style.display = 'none'; });
    document.querySelector('#appsSec .sec-h').style.display = 'none';
    var h1 = document.querySelector('.lt h1'); h1.removeAttribute('data-i18n'); h1.textContent = me.name || S.hostOf(me.url);
    var bk = document.createElement('button'); bk.className = 'icon-btn sback'; bk.type = 'button'; bk.setAttribute('aria-label', T('a.back')); bk.innerHTML = M.icon('chev', 2.2);
    bk.onclick = function () { if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back(); else location.href = 'sources.html'; };
    h1.parentNode.insertBefore(bk, h1); h1.parentNode.classList.add('lt-back'); $('appsSec').classList.add('one');
  }
  renderSources();
  Promise.all(srcs.filter(function (s) { return !ONE || s.url === ONE; }).map(fetchOne)).then(function () {
    var p = new URLSearchParams(location.search), addU = p.get('add'), app = p.get('app');
    if (addU) {
      var u = norm(addU), have = srcs.some(function (s) { return s.url === u; });
      if (!have) add(addU, app, true);
      else if (app && data[u] && data[u].apps) { var a = data[u].apps.filter(function (x) { return x.id === app; })[0]; if (a) M.openApp(a, false); }
    }
  });
})();
