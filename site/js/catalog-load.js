/* Loads the library: the latest refreshed catalog from /api/catalog (dead links removed),
   falling back to the bundled snapshot catalog-data.js if that is unavailable. */
(function () {
  'use strict';
  var p = null;
  function ok(c) { return c && Array.isArray(c.apps) && c.apps.length > 100 ? c : null; }
  function bundled() {
    return new Promise(function (res, rej) {
      if (ok(window.MADAR_CATALOG)) return res(window.MADAR_CATALOG);
      var s = document.createElement('script'); s.src = 'catalog-data.js';
      s.onload = function () { ok(window.MADAR_CATALOG) ? res(window.MADAR_CATALOG) : rej(new Error('catalog')); };
      s.onerror = function () { rej(new Error('catalog')); };
      document.head.appendChild(s);
    });
  }
  function fresh() {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { ctrl && ctrl.abort(); }, 8000);
    return fetch('/api/catalog', { credentials: 'omit', signal: ctrl && ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (c) { clearTimeout(t); if (!ok(c)) throw new Error('shape'); return c; },
            function (e) { clearTimeout(t); throw e; });
  }
  window.MadarCatalog = {
    load: function () { return p || (p = fresh().catch(bundled)); }
  };
})();
