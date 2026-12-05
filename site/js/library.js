/* Madar library page: updates for apps you signed, newest carousel, categories,
   favorites, guides, then every app with search suggestions and infinite scroll. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var $ = function (id) { return document.getElementById(id); };
  var PAGE = 40;
  /* category glyph tint: one muted hue per category [hue, saturation] */
  var CAT_HUE = { 'الألعاب': [262, 32], 'تواصل': [208, 38], 'ترفيه': [345, 30], 'صور وفيديو': [32, 38], 'موسيقى': [325, 28], 'إنتاجية': [152, 26], 'أدوات': [220, 14], 'صحة ولياقة': [4, 34], 'تعليم': [44, 34], 'سفر وملاحة': [186, 30], 'تسوق': [22, 32], 'أخرى': [240, 6] };
  var ORDER = ['الألعاب', 'تواصل', 'ترفيه', 'صور وفيديو', 'موسيقى', 'إنتاجية', 'أدوات', 'صحة ولياقة', 'تعليم', 'سفر وملاحة', 'تسوق', 'أخرى'];

  M.Catalog = window.MadarCatalog;
  var statsP = fetch('/api/stats', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : { top: [] }; }).catch(function () { return { top: [] }; });
  window.MadarCatalog.load().catch(function () { return { apps: [] }; }).then(function (cat) {
    var srcApps = [];
    var apps = ((cat && cat.apps) || []).map(function (a) {
      return { k: 'lib:' + a.id, id: a.id, name: a.name, icon: a.icon, version: a.version, size: a.size, minOS: a.minOS, developer: a.developer, category: a.category, date: a.date, url: a.url, lib: true, desc: a.description || '', _s: (M.clean(a.name) + ' ' + a.name + ' ' + (a.developer || '') + ' ' + a.id).toLowerCase() };
    });
    var byId = {}, byK = {}; apps.forEach(function (a) { byId[a.id] = a; });
    M.libApps = apps;
    M.certBanner(document.getElementById('banner'), true);
    var list = $('list'), q = $('q'), more = $('sentinel');
    var active = 'الكل', shown = 0, result = [];
    $('total').textContent = M.num(apps.length) + ' ' + T('lib.apps');

    var OFF = !navigator.onLine;
    function getLbl(upd) { return OFF ? T('off.need') : T(upd ? 'update' : 'get'); }
    function row(a, upd) {
      var v = a.version && a.version !== '—' ? String(a.version).slice(0, 16) : '';
      var key = a.lib ? a.id : a.k;
      return '<div class="row" role="button" tabindex="0" data-id="' + esc(key) + '">' + M.ico(a.icon, a.name) + (upd ? '<i class="bdg" aria-hidden="true"></i>' : '') +
        '<span class="info"><span class="name">' + esc(M.clean(a.name)) + '</span><span class="sub">' + M.icon(a.category) + '<span class="c">' + esc(T('c.' + a.category)) + '</span>' +
        (v ? '<i>·</i><bdi dir="ltr">' + esc(v) + '</bdi>' : '') + '</span></span>' +
        '<button class="fav-t' + (M.favs.has(a.k) ? ' on' : '') + '" type="button" data-fav aria-pressed="' + M.favs.has(a.k) + '" aria-label="' + esc(T(M.favs.has(a.k) ? 'a.unfav' : 'a.fav')) + '">' + M.icon('heart') + '</button>' +
        (a.lib ? '<a class="pill' + (upd ? ' up' : '') + '" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign data-track="' + esc(a.id) + '">' + esc(getLbl(upd)) + '</a>' : '<button class="pill" type="button" data-pick>' + esc(getLbl()) + '</button>') + '</div>';
    }

    /* ---------- updates: newest catalog version vs the version you signed ---------- */
    var signed = M.hist.byId(), updates = [];
    Object.keys(signed).forEach(function (id) { var a = byId[id]; if (a && M.newerVersion(a.version, signed[id].version)) updates.push(a); });
    var updSet = {}; updates.forEach(function (a) { updSet[a.id] = 1; });
    if (updates.length) {
      $('secUpd').hidden = false;
      $('upd').innerHTML = updates.slice(0, 12).map(function (a) { return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<i class="bdg">' + esc(T('update')) + '</i><span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
    }

    /* ---------- offline: cached list + small note ---------- */
    function offNote() {
      OFF = !navigator.onLine; d.classList.toggle('offline', OFF);
      var n = $('offN'), when = cat && (cat.built || cat.at);
      n.hidden = !OFF; if (OFF) n.textContent = T('off.note', { d: when ? M.date(when, { month: 'short', day: 'numeric' }) : '—' });
    }
    var d = document.documentElement;
    function reOff() { offNote(); render(); renderLater(); renderMine(); }
    addEventListener('online', reOff); addEventListener('offline', reOff);
    offNote();

    /* ---------- My library: apps you signed, days left on the profile used, renew with a newer certificate ---------- */
    var curCert = null;
    function daysLeft(iso) { var t = iso ? new Date(iso).getTime() : NaN; return isFinite(t) ? Math.ceil((t - Date.now()) / 864e5) : null; }
    function leftTxt(n) { return n == null ? '' : n <= 0 ? T('left.exp') : n === 1 ? T('left.today') : n === 2 ? T('left.2') : T(n <= 10 ? 'left.n' : 'left.nn', { n: n }); }
    function canRenew(h) {
      if (!curCert || !curCert.expires) return false;
      var cid = (curCert.teamId || curCert.team || '') + '|' + curCert.expires;
      if (h.cert && h.cert === cid) return false;
      return !h.exp || new Date(curCert.expires) > new Date(h.exp);
    }
    function mineList() {
      var seen = {}, out = [];
      M.hist.all().forEach(function (h) { var k = h.id || h.bundle || h.name; if (!k || seen[k]) return; seen[k] = 1; out.push(h); });
      return out.slice(0, 8);
    }
    function renewItem(h) { var a = h.id ? byId[h.id] : null; return { id: h.id || '', bundle: h.bundle || '', name: h.name, icon: h.icon || (a && a.icon) || '', lib: !!(a || h.lib), url: h.url || '', src: h.src || '', srcName: h.srcName || '' }; }
    function renewable(h) { return !!((h.id && byId[h.id]) || (h.url && M.safeUrl(h.url))); }
    function renderMine() {
      var l = mineList(); $('secMine').hidden = !l.length; if (!l.length) return;
      var any = 0;
      $('mine').innerHTML = l.map(function (h, i) {
        var n = daysLeft(h.exp), bad = n != null && n <= 7, ok = canRenew(h) && renewable(h) && !OFF;
        if (ok) any++;
        var act = !renewable(h) ? '<a class="txt-btn" href="signing.html">' + esc(T('my.reup')) + '</a>' :
          ok ? '<button class="pill" type="button" data-renew="' + i + '">' + M.icon('refresh', 2) + esc(T('my.renew')) + '</button>' : '';
        return '<div class="row my" data-mi="' + i + '">' + M.ico(h.icon || (byId[h.id] && byId[h.id].icon), h.name) + '<span class="info"><span class="name">' + esc(M.clean(h.name)) + '</span><span class="sub">' +
          (h.version ? '<bdi dir="ltr">' + esc(String(h.version).slice(0, 16)) + '</bdi>' : '') + (n != null ? '<i>·</i><span class="c' + (bad ? ' bad' : '') + '">' + esc(leftTxt(n)) + '</span>' : '') + '</span></span>' + act + '</div>';
      }).join('');
      $('renewAll').hidden = any < 2;
      $('mine').onclick = function (e) {
        var b = e.target.closest('[data-renew]'); if (!b || b.disabled) return;
        startRenew([renewItem(l[+b.dataset.renew])]);
      };
      $('renewAll').onclick = function () { startRenew(l.filter(function (h) { return canRenew(h) && renewable(h); }).map(renewItem)); };
    }
    function startRenew(q) { if (!q.length) return; try { sessionStorage.setItem('madar.renew', JSON.stringify({ q: q, i: 0, res: [] })); } catch (e) {} location.href = 'signing.html?renew=1'; }
    if (window.MadarCerts) MadarCerts.info().catch(function () { return null; }).then(function (c) { curCert = c; renderMine(); }); else renderMine();

    /* ---------- Install later ---------- */
    function renderLater() {
      var l = M.later.all(); $('secLater').hidden = !l.length; $('laterN').textContent = l.length ? M.num(l.length) : '';
      $('later').innerHTML = l.map(function (x, i) {
        var a = x.lib ? byId[x.id] : null, v = (a ? a.version : x.version) || '';
        return '<div class="row" data-li="' + i + '">' + M.ico(x.icon, x.name) + '<span class="info"><span class="name">' + esc(M.clean(x.name)) + '</span><span class="sub"><span class="c">' + esc(a ? T('c.' + a.category) : (x.srcName || '')) + '</span>' + (v && v !== '—' ? '<i>·</i><bdi dir="ltr">' + esc(String(v).slice(0, 16)) + '</bdi>' : '') + '</span></span>' +
          '<button class="fav-t" type="button" data-lrm aria-label="' + esc(T('remove')) + '">' + M.icon('x', 2) + '</button>' +
          (x.lib ? '<a class="pill" href="signing.html?app=' + encodeURIComponent(x.id) + '" data-sign data-track="' + esc(x.id) + '">' + esc(getLbl()) + '</a>' : '<button class="pill" type="button" data-lget>' + esc(getLbl()) + '</button>') + '</div>';
      }).join('');
    }
    $('later').addEventListener('click', function (e) {
      var r = e.target.closest('[data-li]'); if (!r) return; var x = M.later.all()[+r.dataset.li]; if (!x) return;
      if (e.target.closest('[data-lrm]')) { M.later.remove(x.k); renderLater(); return; }
      if (e.target.closest('[data-lget]')) { if (!OFF) M.pickApp(x); return; }
      if (e.target.closest('[data-sign]')) return;
      var a = x.lib ? byId[x.id] : null; M.openApp(a || x);
    });
    document.addEventListener('madar:later', renderLater);
    renderLater();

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
          '<a class="pill" href="signing.html?app=' + encodeURIComponent(a.id) + '" data-sign data-track="' + esc(a.id) + '">' + esc(getLbl()) + '</a></div></div>';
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
      var h = CAT_HUE[c] || [230, 8];
      return '<button class="ct lux" type="button" data-cat="' + esc(c) + '"><span class="g" style="--h:' + h[0] + ';--s:' + h[1] + '%">' + M.icon(c, 1.75) + '</span><span><b>' + esc(T('c.' + c)) + '</b><small>' + M.num(counts[c]) + '</small></span></button>';
    }).join('');

    /* ---------- favorites ---------- */
    function renderFavs() {
      var f = M.favs.all().filter(function (x) { return x.lib && byId[x.id]; });
      $('secFav').hidden = !f.length;
      $('favs').innerHTML = f.slice(0, 20).map(function (x) { var a = byId[x.id]; return '<button class="mi" type="button" data-id="' + esc(a.id) + '">' + M.ico(a.icon, a.name) + '<span>' + esc(M.clean(a.name)) + '</span></button>'; }).join('');
      renderChips();
    }
    // keep the page still when a favorite changes: the favorites row can appear or vanish above
    // the list, so pin whatever row the user was looking at and keep the chip bar's scroll.
    function pinRow() {
      var a = document.activeElement, r = a && a.closest && a.closest('.row[data-id]');
      if (!r || !list.contains(r)) {
        var rows = list.querySelectorAll('.row[data-id]'), top = M.scroller.getBoundingClientRect().top;
        for (var i = 0; i < rows.length; i++) { if (rows[i].getBoundingClientRect().bottom > top) { r = rows[i]; break; } }
      }
      return r ? { el: r, y: r.getBoundingClientRect().top } : null;
    }
    document.addEventListener('madar:favs', function () {
      var pin = pinRow(), ch = $('chips'), cx = ch.scrollLeft;
      renderFavs();
      ch.scrollLeft = cx;
      if (pin && pin.el.isConnected) M.scroller.scrollTop += pin.el.getBoundingClientRect().top - pin.y;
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
    function openId(id) { var a = byId[id] || byK[id]; if (a) M.openApp(a); }
    function onTap(e) {
      if (e.target.closest('[data-sign]')) return;
      var pk = e.target.closest('[data-pick]');
      if (pk) { var sa = byK[pk.closest('[data-id]').dataset.id]; if (sa && !OFF) M.pickApp(sa); return; }
      var fb = e.target.closest('[data-fav]');
      if (fb) {
        var fid = fb.closest('[data-id]').dataset.id, a = byId[fid] || byK[fid]; if (!a) return;
        var on = M.favs.toggle({ k: a.k, id: a.id, name: a.name, icon: a.icon, lib: !!a.lib, src: a.src || '' });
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

    /* ---------- apps from the sources you added (Sources tab) merged into the library ---------- */
    var mySrc = M.json('madar.sources', []);
    if (window.MadarSources && Array.isArray(mySrc) && mySrc.length && !OFF) {
      Promise.all(mySrc.slice(0, 10).map(function (sr) {
        var get = function (u, c) { return fetch(u, { mode: c ? 'cors' : 'same-origin', credentials: 'omit' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); };
        return get(sr.url, true).catch(function () { return get('/api/source?u=' + encodeURIComponent(sr.url), false); }).then(function (j) { return MadarSources.parse(j, sr.url).apps; }).catch(function () { return []; });
      })).then(function (lists) {
        var add = [];
        lists.forEach(function (l) { l.forEach(function (x) { if (byK[x.k]) return; x.lib = false; x.category = 'أخرى'; x._s = (x.name + ' ' + (x.developer || '') + ' ' + (x.id || '') + ' ' + (x.srcName || '')).toLowerCase(); byK[x.k] = x; add.push(x); }); });
        if (!add.length) return;
        apps = apps.concat(add); M.libApps = apps.filter(function (x) { return x.lib; });
        $('total').textContent = M.num(apps.length) + ' ' + T('lib.apps');
        renderChips(); if (!isLink(q.value)) render();
      });
    }
    var deep = new URLSearchParams(location.search).get('app');
    if (deep && byId[deep]) M.openApp(byId[deep], false);
  });
})();
