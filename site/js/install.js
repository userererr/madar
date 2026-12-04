/* Madar install landing (opened from the QR on another device): shows one Install button
   for a signed, expiring manifest link from Madar's file worker (or, for old links, this site).
   Nothing else is accepted. */
(function () {
  'use strict';
  var M = window.Madar, $ = function (id) { return document.getElementById(id); };
  var m = new URLSearchParams(location.search).get('m') || '', u = null;
  try { u = new URL(m, location.origin); } catch (e) {}
  var files = ((window.MADAR_CONFIG && window.MADAR_CONFIG.files) || 'https://madar-ipa.getd7app.workers.dev').replace(/\/+$/, '');
  var ok = u && ((u.origin === files && u.pathname === '/manifest') || (u.origin === location.origin && u.pathname === '/api/manifest'));
  if (ok) {
    var b = $('iBtn'); b.href = 'itms-services://?action=download-manifest&url=' + encodeURIComponent(u.href); b.hidden = false;
    var t = u.searchParams.get('t'); if (t) $('iName').textContent = t.slice(0, 64);
  } else $('iNote').textContent = M.T('e.gone');
})();
