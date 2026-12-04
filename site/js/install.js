/* Madar install landing (opened from the QR on another device): shows one Install button
   for a signed, expiring manifest link on this same site. Nothing else is accepted. */
(function () {
  'use strict';
  var M = window.Madar, $ = function (id) { return document.getElementById(id); };
  var m = new URLSearchParams(location.search).get('m') || '', u = null;
  try { u = new URL(m, location.origin); } catch (e) {}
  if (u && u.origin === location.origin && u.pathname === '/api/manifest') {
    var b = $('iBtn'); b.href = 'itms-services://?action=download-manifest&url=' + encodeURIComponent(u.href); b.hidden = false;
    var t = u.searchParams.get('t'); if (t) $('iName').textContent = t.slice(0, 64);
  } else $('iNote').textContent = M.T('e.gone');
})();
