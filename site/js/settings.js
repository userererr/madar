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

  /* update alerts for favorites (Web Push, Home Screen app) */
  var pt = $('pushT'), ps = $('pushSub');
  function pushNote(k) { ps.textContent = T(k || 's.notify.sub'); ps.style.color = k && k !== 's.notify.sub' ? 'var(--warn)' : ''; }
  pt.checked = M.get('madar.push', '0') === '1';
  if (!M.push.supported()) pushNote(M.push.standalone() ? 's.notify.no' : 's.notify.a2hs');
  pt.onchange = function () {
    if (!pt.checked) { M.push.disable(); pushNote(); return; }
    pt.disabled = true;
    M.push.enable().then(function () { pushNote(); M.toast(T('s.notify.on')); }, function (e) { pt.checked = false; pushNote(e && e.message ? 's.notify.' + e.message : 's.notify.err'); })
      .then(function () { pt.disabled = false; });
  };

  function done() { M.toast(T('s.done')); }
  $('clrRecent').onclick = function () { M.set('madar.recent', '[]'); done(); };
  $('clrHistory').onclick = function () { M.set('madar.history', '[]'); done(); };
  $('clrFavs').onclick = function () { M.set('madar.favs', '[]'); M.push.sync(); done(); };
  $('clrCache').onclick = function () {
    try { localStorage.removeItem('madar.cors'); } catch (e) {}
    var p = window.caches ? caches.keys().then(function (k) { return Promise.all(k.map(function (x) { return caches.delete(x); })); }) : Promise.resolve();
    p.catch(function () {}).then(done);
  };
  var sa = window.navigator.standalone || (matchMedia && matchMedia('(display-mode: standalone)').matches);
  $('a2hs').hidden = !!sa;
})();
