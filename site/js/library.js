/* Madar library page: updates for apps you signed, newest carousel, categories,
   favorites, guides, then every app with search suggestions and infinite scroll. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var $ = function (id) { return document.getElementById(id); };
  var PAGE = 40;
  /* 3D category art: site/img/categories/<slug>-192|384.webp */
  var CAT_IMG = { 'الألعاب': 'games', 'تواصل': 'social', 'ترفيه': 'entertainment', 'صور وفيديو': 'photo', 'موسيقى': 'music', 'إنتاجية': 'productivity', 'أدوات': 'utilities', 'صحة ولياقة': 'health', 'تعليم': 'education', 'سفر وملاحة': 'travel', 'تسوق': 'shopping', 'أخرى': 'other' };
  var ORDER = ['الألعاب', 'تواصل', 'ترفيه', 'صور وفيديو', 'موسيقى', 'إنتاجية', 'أدوات', 'صحة ولياقة', 'تعليم', 'سفر وملاحة', 'تسوق', 'أخرى'];

  M.Catalog = window.MadarCatalog;
  window.MadarCatalog.load().catch(function () { return { apps: [] }; }).then(function (cat) {
    var apps = ((cat && cat.apps) || []).map(function (a) {
      return { k: 'lib:' + a.id, id: a.id, name: a.name, icon: a.icon, version: a.version, size: a.size, minOS: a.minOS, developer: a.developer, category: a.category, date: a.date, url: a.url, lib: true, desc: a.description || '', _s: (M.clean(a.name) + ' ' + a.name + ' ' + (a.developer || '') + ' ' + a.id).toLowerCase() };
    });
    var byId = {}; apps.forEach(function (a) { byId[a.id] = a; });
    var list = $('list'), q = $('q'), more = $('sentinel');
    var active = 'الكل', shown = 0, result = [];
    $('total').textContent = M.num(apps.length) + ' ' + T('lib.apps');

    function row(a, upd) {
      var v = a.version && a.version !== '—' ? String(a.version).slice(0, 16) : '';
      return '<div class="row" role="button" tabindex="0" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + (upd ? '<i class="bdg" aria-hidden="true"></i>' : '') +
        '<span class="info"><span class="name">' + esc(M.clean(a.name)) + '</span><span class="sub">' + M.icon(a.category) + '<span class="c">' + esc(T('c.' + a.category)) + '</span>' +
        (v ? '<i>·</i><bdi dir="ltr">' + esc(v) + '</bdi>' : '') + '</span></span>' +
        '<a class="pill' + (upd ? ' up' : '') + '" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign>' + esc(T(upd ? 'update' : 'get')) + '</a></div>';
    }

    /* ---------- updates: newest catalog version vs the version you signed ---------- */
    var signed = M.hist.byId(), updates = [];
    Object.keys(signed).forEach(function (id) { var a = byId[id]; if (a && M.newerVersion(a.version, signed[id].version)) updates.push(a); });
    var updSet = {}; updates.forEach(function (a) { updSet[a.id] = 1; });
    if (updates.length) {
      $('secUpd').hidden = false;
      $('upd').innerHTML = updates.slice(0, 12).map(function (a) { return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<i class="bdg">' + esc(T('update')) + '</i><span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
    }

    /* ---------- newest carousel ---------- */
    var fresh = apps.map(function (a, i) { return [a, i]; }).filter(function (x) { return x[0].date; })
      .sort(function (x, y) { return String(y[0].date).localeCompare(String(x[0].date)) || x[1] - y[1]; }).slice(0, 10).map(function (x) { return x[0]; });
    var rail = $('rail');
    if (fresh.length) {
      rail.removeAttribute('aria-busy');
      rail.innerHTML = fresh.map(function (a) {
        var u = M.safeUrl(a.icon);
        return '<div class="fc" role="button" tabindex="0" data-id="' + esc(a.id) + '">' + (u ? '<i class="bg" style="background-image:url(&quot;' + esc(u) + '&quot;)"></i>' : '<i class="bg" style="background:radial-gradient(circle at 30% 20%,#e7b77d,#2a2026)"></i>') +
          '<span class="tag">' + esc(T('c.' + a.category)) + '</span><div class="row-in">' + M.ico(a.icon, a.name) + '<span class="t"><b>' + esc(M.clean(a.name)) + '</b><small>' + esc(a.developer || '') + (a.date ? ' · ' + esc(M.date(a.date, { month: 'short', day: 'numeric' })) : '') + '</small></span>' +
          '<a class="pill" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign>' + esc(T('get')) + '</a></div></div>';
      }).join('');
    } else $('secNew').hidden = true;

    /* ---------- categories ---------- */
    var counts = {}; apps.forEach(function (a) { counts[a.category] = (counts[a.category] || 0) + 1; });
    var cats = ORDER.filter(function (c) { return counts[c]; });
    $('cats').innerHTML = cats.map(function (c) {
      var f = CAT_IMG[c], img = f ? '<img src="img/categories/' + f + '-192.webp" srcset="img/categories/' + f + '-192.webp 192w, img/categories/' + f + '-384.webp 384w" sizes="46px" width="46" height="46" loading="lazy" decoding="async" alt="' + esc(T('c.' + c)) + '">' : M.icon(c);
      return '<button class="ct lux" type="button" data-cat="' + esc(c) + '"><span class="g' + (f ? ' im' : '') + '">' + img + '</span><span><b>' + esc(T('c.' + c)) + '</b><small>' + M.num(counts[c]) + '</small></span></button>';
    }).join('');

    /* ---------- favorites ---------- */
    function renderFavs() {
      var f = M.favs.all().filter(function (x) { return x.lib && byId[x.id]; });
      $('secFav').hidden = !f.length;
      $('favs').innerHTML = f.slice(0, 20).map(function (x) { var a = byId[x.id]; return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
      renderChips();
    }
    document.addEventListener('madar:favs', renderFavs);

    /* ---------- chips + list ---------- */
    function renderChips() {
      var favN = M.favs.all().filter(function (x) { return x.lib && byId[x.id]; }).length;
      var tabs = [['الكل', apps.length], ['التطبيقات', apps.length - (counts['الألعاب'] || 0)]];
      if (favN) tabs.push(['المفضلة', favN]);
      cats.forEach(function (c) { tabs.push([c, counts[c]]); });
      if (active === 'المفضلة' && !favN) active = 'الكل';
      $('chips').innerHTML = tabs.map(function (t) {
        var lbl = t[0] === 'الكل' ? T('cat.all') : t[0] === 'التطبيقات' ? T('cat.apps') : t[0] === 'المفضلة' ? T('cat.fav') : T('c.' + t[0]);
        return '<button class="chip' + (t[0] === active ? ' on' : '') + '" type="button" role="tab" aria-selected="' + (t[0] === active) + '" data-f="' + esc(t[0]) + '">' + M.icon(t[0]) + esc(lbl) + '<b>' + M.num(t[1]) + '</b></button>';
      }).join('');
    }
    function match(a, s) {
      if (active === 'التطبيقات' && a.category === 'الألعاب') return false;
      if (active === 'المفضلة' && !M.favs.has(a.k)) return false;
      if (active !== 'الكل' && active !== 'التطبيقات' && active !== 'المفضلة' && a.category !== active) return false;
      return !s || a._s.indexOf(s) >= 0;
    }
    function render() {
      var s = q.value.trim().toLowerCase();
      $('home').hidden = !!s;
      $('allT').textContent = s ? T('sec.results') : T('sec.all');
      result = apps.filter(function (a) { return match(a, s); });
      if (s) result.sort(function (x, y) { return rank(x, s) - rank(y, s); });
      shown = Math.min(PAGE, result.length);
      list.removeAttribute('aria-busy');
      list.innerHTML = result.slice(0, shown).map(function (a) { return row(a, updSet[a.id]); }).join('');
      $('empty').hidden = !!result.length; list.hidden = !result.length;
      $('allN').textContent = M.num(result.length);
    }
    function rank(a, s) { var n = M.clean(a.name).toLowerCase(); return n.indexOf(s) === 0 ? 0 : n.indexOf(s) > 0 ? 1 : 2; }
    function appendMore() {
      if (shown >= result.length) return;
      var f = shown; shown = Math.min(result.length, shown + PAGE);
      list.insertAdjacentHTML('beforeend', result.slice(f, shown).map(function (a) { return row(a, updSet[a.id]); }).join(''));
    }
    // infinite scroll: load the next page well before the end
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { if (e[0].isIntersecting) appendMore(); }, { root: M.scroller, rootMargin: '0px 0px 1400px 0px' }).observe(more);

    /* ---------- search suggestions ---------- */
    var sug = $('sugg'), sIdx = -1, sItems = [];
    function suggest() {
      var s = q.value.trim().toLowerCase();
      if (!s) { sug.hidden = true; return; }
      sItems = apps.filter(function (a) { return a._s.indexOf(s) >= 0; }).sort(function (x, y) { return rank(x, s) - rank(y, s); }).slice(0, 6);
      sIdx = -1;
      sug.hidden = !sItems.length;
      sug.innerHTML = sItems.map(function (a, i) { return '<button type="button" role="option" data-i="' + i + '">' + M.ico(a.icon, a.name) + '<span>' + esc(M.clean(a.name)) + '</span><small>' + esc(T('c.' + a.category)) + '</small></button>'; }).join('');
    }
    sug.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    sug.addEventListener('click', function (e) { var b = e.target.closest('[data-i]'); if (b) { sug.hidden = true; M.openApp(sItems[Number(b.dataset.i)]); } });
    q.addEventListener('keydown', function (e) {
      if (sug.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sIdx = (sIdx + (e.key === 'ArrowDown' ? 1 : -1) + sItems.length) % sItems.length; sug.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', i === sIdx); }); }
      else if (e.key === 'Enter') { if (sIdx >= 0) { e.preventDefault(); sug.hidden = true; M.openApp(sItems[sIdx]); } else { sug.hidden = true; q.blur(); } }
    });
    q.addEventListener('blur', function () { setTimeout(function () { sug.hidden = true; }, 120); });
    var t;
    q.addEventListener('input', function () { $('qClr').hidden = !q.value; suggest(); clearTimeout(t); t = setTimeout(render, 120); });
    $('qClr').addEventListener('click', function () { q.value = ''; $('qClr').hidden = true; sug.hidden = true; render(); q.focus(); });

    /* ---------- events ---------- */
    function openId(id) { var a = byId[id]; if (a) M.openApp(a); }
    function onTap(e) {
      if (e.target.closest('[data-sign]')) return;
      var r = e.target.closest('[data-id]'); if (r) openId(r.dataset.id);
    }
    [list, rail, $('upd'), $('favs')].forEach(function (x) {
      x.addEventListener('click', onTap);
      x.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-id]')) { e.preventDefault(); openId(e.target.dataset.id); } });
    });
    $('chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      active = b.dataset.f; renderChips(); render();
      var on = $('chips').querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    $('cats').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cat]'); if (!b) return;
      active = b.dataset.cat; renderChips(); render();
      $('secAll').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });

    renderChips(); renderFavs(); render();
    var deep = new URLSearchParams(location.search).get('app');
    if (deep && byId[deep]) M.openApp(byId[deep], false);
  });
})();
