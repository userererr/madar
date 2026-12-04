/* Madar settings: theme, language, signing defaults, saved certificate, install history
   (with update badges), and clearing what this device keeps. */
(function () {
  'use strict';
  var M = window.Madar, T = M.T, esc = M.esc;
  var $ = function (id) { return document.getElementById(id); };

  function seg(id, key, cur, fn) {
    var el = $(id);
    el.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.v === cur); b.setAttribute('aria-pressed', b.dataset.v === cur);
      b.onclick = function () { el.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); fn(b.dataset.v); };
    });
  }
  seg('segTheme', 'madar.theme', M.get('madar.theme', 'dark'), function (v) { M.setTheme(v); });
  seg('segLang', 'madar.lang', M.lang, function (v) { if (v !== M.lang) M.setLang(v); });

  [['defClone', 'madar.defClone', '0'], ['defSave', 'madar.defSave', '1'], ['defRand', 'madar.defRand', '0']].forEach(function (x) {
    var el = $(x[0]); el.checked = M.get(x[1], x[2]) === '1';
    el.onchange = function () { M.set(x[1], el.checked ? '1' : '0'); };
  });

  /* certificate */
  function left(iso) {
    var t = iso ? new Date(iso).getTime() : NaN; if (!isFinite(t)) return null;
    var d = Math.ceil((t - Date.now()) / 864e5);
    if (t <= Date.now()) return { t: T('left.exp'), c: 'var(--bad)' };
    return { t: d <= 1 ? T('left.today') : d === 2 ? T('left.2') : T(d <= 10 ? 'left.n' : 'left.nn', { n: d }), c: d <= 7 ? 'var(--warn)' : 'var(--ok)' };
  }
  function cert() {
    (window.MadarCerts ? MadarCerts.info() : Promise.resolve(null)).catch(function () { return null; }).then(function (info) {
      $('certName').textContent = info ? (info.team || info.name || T('sg.saved')) : T('s.noCert');
      var l = info && left(info.expires);
      $('certSub').textContent = info ? (l ? l.t : T('sg.onDevice')) : '';
      $('certSub').style.color = l ? l.c : '';
      $('certDel').hidden = !info; $('certAdd').hidden = !!info;
    });
  }
  $('certDel').onclick = function () { MadarCerts.clear().then(function () { cert(); M.toast(T('s.done')); }); };
  cert();
  M.certBanner(document.getElementById('banner'), false);

  /* install history + update badges */
  function hist() {
    var h = M.hist.all();
    $('histEmpty').hidden = !!h.length; $('hist').hidden = !h.length; $('clrHistory').disabled = !h.length;
    $('hist').innerHTML = h.slice(0, 30).map(function (x) {
      return '<a class="cell" href="' + (x.id ? '/?app=' + encodeURIComponent(x.id) : '#') + '" data-id="' + esc(x.id || '') + '">' + M.ico(x.icon, x.name, 'tile') + '<span class="t"><b>' + esc(M.clean(x.name)) + '</b><small><bdi dir="ltr">' + esc(x.version || '') + '</bdi> · ' + esc(M.date(x.at)) + '</small></span><span class="upd" data-up="' + esc(x.id || '') + '" hidden></span></a>';
    }).join('');
    if (!h.length || !window.MadarCatalog) return;
    MadarCatalog.load().then(function (cat) {
      var by = {}; (cat.apps || []).forEach(function (a) { by[a.id] = a; });
      var latest = M.hist.byId();
      $('hist').querySelectorAll('[data-up]').forEach(function (s) {
        var a = by[s.dataset.up], me = latest[s.dataset.up];
        if (a && me && M.newerVersion(a.version, me.version)) { s.hidden = false; s.className = 'pill up'; s.textContent = T('update'); }
      });
    }).catch(function () {});
  }
  hist();

  function done() { M.toast(T('s.done')); }
  $('clrRecent').onclick = function () { M.set('madar.recent', '[]'); done(); };
  $('clrHistory').onclick = function () { M.set('madar.history', '[]'); hist(); done(); };
  $('clrFavs').onclick = function () { M.set('madar.favs', '[]'); done(); };
  $('clrCache').onclick = function () {
    try { localStorage.removeItem('madar.cors'); } catch (e) {}
    var p = window.caches ? caches.keys().then(function (k) { return Promise.all(k.map(function (x) { return caches.delete(x); })); }) : Promise.resolve();
    p.catch(function () {}).then(done);
  };
  var sa = window.navigator.standalone || (matchMedia && matchMedia('(display-mode: standalone)').matches);
  $('a2hs').hidden = !!sa;
})();
