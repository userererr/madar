/* Madar sources: reads app source JSON in the common formats into one app shape.
   AltStore (legacy + 2.0) and Feather use the AltStore format; ESign uses apps[] with
   `down`/`icon`; Scarlet uses META + arrays per section (Tweaked, Games, …).
   Pure functions, also loaded by node tests. */
(function (root) {
  'use strict';
  function https(v) { try { var u = new URL(String(v || '').trim()); return u.protocol === 'https:' ? u.href : ''; } catch (e) { return ''; } }
  function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n || 200); }
  function num(v) { var n = Math.floor(Number(v) || 0); return n > 0 ? n : 0; }
  function date(v) { var s = str(v, 40); if (!s) return ''; var t = Date.parse(s); return isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; }
  function shotsOf(a) {
    var raw = [].concat(a.screenshotURLs || [], a.screenshots && !Array.isArray(a.screenshots) && typeof a.screenshots === 'object' ? [].concat(a.screenshots.iphone || [], a.screenshots.ipad || []) : a.screenshots || [], a.screenshot || []);
    var out = [];
    raw.forEach(function (x) { var u = https(typeof x === 'string' ? x : x && (x.imageURL || x.url)); if (u && out.indexOf(u) < 0 && out.length < 8) out.push(u); });
    return out;
  }

  function one(a, section) {
    if (!a || typeof a !== 'object') return null;
    var vs = Array.isArray(a.versions) ? a.versions.filter(function (v) { return v && typeof v === 'object'; }) : [];
    var v0 = vs[0] || {};
    var url = https(a.downloadURL || a.down || a.download || a.url || v0.downloadURL);
    if (!url || !/^https:/.test(url)) return null;
    var id = str(a.bundleIdentifier || a.bundleID || a.bundleId || a.bundle || '', 155);
    var name = str(a.name || a.title, 120) || id || 'App';
    var vers = vs.slice(0, 8).map(function (v) {
      return { v: str(v.version, 40), date: date(v.date || v.versionDate), size: num(v.size), notes: str(v.localizedDescription || v.changelog, 300), url: https(v.downloadURL) };
    }).filter(function (v) { return v.v; });
    return {
      id: id, name: name,
      icon: https(a.iconURL || a.icon || a.image),
      version: str(a.version || v0.version, 40),
      date: date(a.versionDate || v0.date || a.date),
      size: num(a.size || v0.size),
      minOS: str(a.minOSVersion || v0.minOSVersion || a.minOS, 16),
      developer: str(a.developerName || a.dev || a.developer, 80),
      sub: str(a.subtitle, 120),
      desc: str(a.localizedDescription || a.description || v0.localizedDescription, 3000),
      shots: shotsOf(a), vers: vers.length > 1 ? vers : [],
      section: str(section || a.category || '', 40), url: url
    };
  }

  /** Returns { name, icon, apps: [...] } or throws Error('format'). */
  function parse(data, srcUrl) {
    if (!data || typeof data !== 'object') throw new Error('format');
    var meta = data.META || data.meta || {};
    var name = str(data.name || meta.repoName || meta.name || '', 80);
    var icon = https(data.iconURL || data.icon || meta.repoIcon || meta.icon);
    var list = [];
    if (Array.isArray(data.apps)) data.apps.forEach(function (a) { list.push([a, '']); });
    else Object.keys(data).forEach(function (k) {   // Scarlet: one array per section
      if (k === 'META' || k === 'news' || !Array.isArray(data[k])) return;
      data[k].forEach(function (a) { if (a && typeof a === 'object' && (a.down || a.downloadURL)) list.push([a, k]); });
    });
    var seen = {}, apps = [];
    list.forEach(function (p) {
      var a = one(p[0], p[1]); if (!a) return;
      var key = (a.id || a.name) + '|' + a.url;
      if (seen[key]) return; seen[key] = 1;
      a.k = 'src:' + srcUrl + '#' + (a.id || a.name); if (seen[a.k]) a.k += '#' + apps.length; seen[a.k] = 1;
      a.src = srcUrl; a.srcName = name || hostOf(srcUrl);
      apps.push(a);
      if (apps.length >= 5000) return;
    });
    if (!apps.length && !Array.isArray(data.apps)) throw new Error('format');
    return { name: name || hostOf(srcUrl), icon: icon, apps: apps };
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

  var api = { parse: parse, https: https, hostOf: hostOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MadarSources = api;
})(typeof self !== 'undefined' ? self : this);
