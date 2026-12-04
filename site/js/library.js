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
  var statsP = fetch('/api/stats', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : { top: [] }; }).catch(function () { return { top: [] }; });
  window.MadarCatalog.load().catch(function () { return { apps: [] }; }).then(function (cat) {
    var apps = ((cat && cat.apps) || []).map(function (a) {
      return { k: 'lib:' + a.id, id: a.id, name: a.name, icon: a.icon, version: a.version, size: a.size, minOS: a.minOS, developer: a.developer, category: a.category, date: a.date, url: a.url, lib: true, desc: a.description || '', _s: (M.clean(a.name) + ' ' + a.name + ' ' + (a.developer || '') + ' ' + a.id).toLowerCase() };
    });
    var byId = {}; apps.forEach(function (a) { byId[a.id] = a; });
    M.libApps = apps;
    M.certBanner(document.getElementById('banner'), true);
    var list = $('list'), q = $('q'), more = $('sentinel');
    var active = 'الكل', shown = 0, result = [];
    $('total').textContent = M.num(apps.length) + ' ' + T('lib.apps');

    function row(a, upd) {
      var v = a.version && a.version !== '—' ? String(a.version).slice(0, 16) : '';
      return '<div class="row" role="button" tabindex="0" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + (upd ? '<i class="bdg" aria-hidden="true"></i>' : '') +
        '<span class="info"><span class="name">' + esc(M.clean(a.name)) + '</span><span class="sub">' + M.icon(a.category) + '<span class="c">' + esc(T('c.' + a.category)) + '</span>' +
        (v ? '<i>·</i><bdi dir="ltr">' + esc(v) + '</bdi>' : '') + '</span></span>' +
        '<button class="fav-t' + (M.favs.has(a.k) ? ' on' : '') + '" type="button" data-fav aria-pressed="' + M.favs.has(a.k) + '" aria-label="' + esc(T(M.favs.has(a.k) ? 'a.unfav' : 'a.fav')) + '">' + M.icon('heart') + '</button>' +
        '<a class="pill' + (upd ? ' up' : '') + '" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign data-track="' + esc(a.id) + '">' + esc(T(upd ? 'update' : 'get')) + '</a></div>';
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
          '<a class="pill" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign data-track="' + esc(a.id) + '">' + esc(T('get')) + '</a></div></div>';
      }).join('');
    } else $('secNew').hidden = true;

    /* ---------- most downloaded: real anonymous counts only; hidden until there are any ---------- */
    statsP.then(function (st) {
      var top = ((st && st.top) || []).filter(function (x) { return x && x.n > 0 && byId[x.id]; }).slice(0, 10);
      if (!top.length) return;
      $('top').innerHTML = top.map(function (x) { var a = byId[x.id]; return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
      $('secTop').hidden = false;
    });

    /* ---------- categories ---------- */
    var counts = {}; apps.forEach(function (a) { counts[a.category] = (counts[a.category] || 0) + 1; });
    var cats = ORDER.filter(function (c) { return counts[c]; });
    $('cats').innerHTML = cats.map(function (c) {
      var f = CAT_IMG[c], img = f ? '<img src="img/categories/' + f + '-192.webp" srcset="img/categories/' + f + '-192.webp 192w, img/categories/' + f + '-384.webp 384w" sizes="44px" width="44" height="44" loading="lazy" decoding="async" alt="' + esc(T('c.' + c)) + '">' : M.icon(c);
      return '<button class="ct lux" type="button" data-cat="' + esc(c) + '"><span class="g' + (f ? ' im' : '') + '">' + img + '</span><span><b>' + esc(T('c.' + c)) + '</b><small>' + M.num(counts[c]) + '</small></span></button>';
    }).join('');

    /* ---------- favorites ---------- */
    function renderFavs() {
      var f = M.favs.all().filter(function (x) { return x.lib && byId[x.id]; });
      $('secFav').hidden = !f.length;
      $('favs').innerHTML = f.slice(0, 20).map(function (x) { var a = byId[x.id]; return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
      renderChips();
    }
    document.addEventListener('madar:favs', function () {
      renderFavs();
      list.querySelectorAll('.row[data-id]').forEach(function (r) { var a = byId[r.dataset.id], b = r.querySelector('[data-fav]'); if (a && b) { var on = M.favs.has(a.k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } });
    });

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
      if (isLink(q.value)) return;
      $('secAll').hidden = false;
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
    q.addEventListener('input', function () {
      $('qClr').hidden = !q.value; clearTimeout(t);
      if (isLink(q.value)) { sug.hidden = true; t = setTimeout(function () { linkLookup(q.value); }, 150); return; }
      lbox.hidden = true; linkRes = null; suggest(); t = setTimeout(render, 120);
    });
    $('qClr').addEventListener('click', function () { q.value = ''; $('qClr').hidden = true; sug.hidden = true; lbox.hidden = true; linkRes = null; render(); q.focus(); });

    /* ---------- pasted App Store link → is it in the Madar library? (metadata lookup only) ---------- */
    var lbox = document.createElement('div'); lbox.className = 'lbox'; lbox.hidden = true; lbox.setAttribute('aria-live', 'polite');
    document.querySelector('.sbar').insertAdjacentElement('afterend', lbox);
    var linkRes = null, linkSeq = 0;
    function isLink(v) { return /^\s*(https?:\/\/)?(apps|itunes)\.apple\.com\//i.test(v); }
    function parseLink(v) {
      try {
        var u = new URL(/^https?:/i.test(v.trim()) ? v.trim() : 'https://' + v.trim());
        if (!/^(apps|itunes)\.apple\.com$/i.test(u.hostname)) return null;
        var m = /\/id(\d{5,12})(?:\/|$)/.exec(u.pathname) || /^(\d{5,12})$/.exec(u.searchParams.get('id') || '');
        var cc = (/^\/([a-z]{2})\//i.exec(u.pathname) || [])[1];
        return m ? { id: m[1], cc: (cc || 'us').toLowerCase() } : null;
      } catch (e) { return null; }
    }
    function lcard(html) { lbox.innerHTML = '<div class="lcard lux">' + html + '</div>'; lbox.hidden = false; }
    function showList(arr) {
      $('home').hidden = true; $('allT').textContent = T('sec.results');
      result = arr; shown = Math.min(PAGE, arr.length); list.removeAttribute('aria-busy');
      list.innerHTML = arr.slice(0, shown).map(function (a) { return row(a, updSet[a.id]); }).join('');
      $('empty').hidden = true; list.hidden = !arr.length; $('secAll').hidden = !arr.length; $('allN').textContent = M.num(arr.length);
    }
    function linkLookup(v) {
      var p = parseLink(v), seq = ++linkSeq;
      $('secAll').hidden = false;
      if (!p) { showList([]); lcard('<p class="lmsg bad">' + esc(T('lk.bad')) + '</p>'); return; }
      showList([]);
      lcard('<span class="lic sk"></span><span class="lt2"><b class="sk-t"></b><small>' + esc(T('lk.busy')) + '</small></span>');
      fetch('/api/appstore?appid=' + p.id + '&cc=' + p.cc, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
        if (seq !== linkSeq) return;
        var x = j && j.app;
        if (!x) { lcard('<p class="lmsg">' + esc(T('lk.none')) + '</p>' + (M.safeUrl(j && j.url) ? '<a class="btn sm" href="' + esc(j.url) + '" target="_blank" rel="noopener">' + esc(T('lk.open')) + '</a>' : '')); return; }
        var b = String(x.bundleId || '').toLowerCase(), n = M.clean(x.name || '').toLowerCase();
        var hit = apps.filter(function (a) { return String(a.id).toLowerCase() === b; });
        if (!hit.length && n.length >= 3) {
          var byName = apps.filter(function (a) { return M.clean(a.name).toLowerCase() === n; });
          if (byName.length === 1) hit = byName;
        }
        var head = (M.safeUrl(x.icon) ? '<img class="lic" src="' + esc(x.icon) + '" alt="" width="52" height="52" decoding="async">' : '<span class="lic sk"></span>') +
          '<span class="lt2"><b>' + esc(x.name) + '</b><small>' + esc(x.developer || '') + '</small></span>';
        if (hit.length) {
          lcard(head + '<span class="ltag ok">' + esc(T('lk.found')) + '</span>');
          showList(hit); M.openApp(hit[0]);
        } else {
          lcard(head + '<p class="lmsg">' + esc(T('lk.none')) + '</p><a class="btn sm" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(T('lk.open')) + '</a>');
        }
      }).catch(function () { if (seq === linkSeq) lcard('<p class="lmsg bad">' + esc(T('lk.err')) + '</p>'); });
    }

    /* ---------- events ---------- */
    function openId(id) { var a = byId[id]; if (a) M.openApp(a); }
    function onTap(e) {
      if (e.target.closest('[data-sign]')) return;
      var fb = e.target.closest('[data-fav]');
      if (fb) {
        var a = byId[fb.closest('[data-id]').dataset.id]; if (!a) return;
        var on = M.favs.toggle({ k: a.k, id: a.id, name: a.name, icon: a.icon, lib: true, src: '' });
        fb.classList.toggle('on', on); fb.setAttribute('aria-pressed', on); fb.setAttribute('aria-label', T(on ? 'a.unfav' : 'a.fav'));
        document.dispatchEvent(new CustomEvent('madar:favs')); return;
      }
      var r = e.target.closest('[data-id]'); if (r) openId(r.dataset.id);
    }
    [list, rail, $('upd'), $('favs'), $('top')].forEach(function (x) {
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
