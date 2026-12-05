/* Madar tweaks: read tweak files picked by the user before signing (on the device, nothing uploaded).
   - .dylib: checked to be an arm64 Mach-O dynamic library.
   - .deb: unpacked (ar + tar, data.tar.gz / .xz / .zst / plain), every .dylib inside is taken
     (tweaks from Library/MobileSubstrate/DynamicLibraries, rootful or rootless /var/jb, plus the
     helper libraries they ship).
   - prepare(): fixes the libraries a tweak loads so they resolve inside the app: other picked
     dylibs and a substrate provider (ElleKit / CydiaSubstrate / libsubstrate) are pointed at
     @loader_path/<name> (zsign puts every injected file in the app root, side by side). Rewrites are in place in the
     load command (the new path is shorter), so nothing else in the file moves.
   Pure functions; runs in the page and in the signer worker. */
(function (root) {
  'use strict';
  var td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  var te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  var MAX_ONE = 64 * 1024 * 1024, MAX_DEB = 128 * 1024 * 1024;
  var LOADS = { 0xc: 1, 0x80000018: 1, 0x8000001f: 1, 0x20: 1, 0x80000023: 1 };
  var SUBSTRATE = /(^|\/)(CydiaSubstrate|libsubstrate\.dylib|libellekit\.dylib|ellekit(\.dylib)?|libhooker\.dylib|libsubstitute\.dylib|libsubstitute\.0\.dylib)$/i;
  var PROVIDER = /^(libellekit|ellekit|libsubstrate|CydiaSubstrate|libsubstitute)(\.dylib)?$/i;

  function fail(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  function be32(u, o) { return ((u[o] << 24) >>> 0) + (u[o + 1] << 16) + (u[o + 2] << 8) + u[o + 3]; }
  function le32(u, o) { return (u[o] | (u[o + 1] << 8) | (u[o + 2] << 16)) + u[o + 3] * 16777216; }
  function wle32(u, o, v) { u[o] = v & 255; u[o + 1] = (v >>> 8) & 255; u[o + 2] = (v >>> 16) & 255; u[o + 3] = (v >>> 24) & 255; }
  function base(p) { return String(p).split('/').pop(); }
  function str(u, a, b) { var e = a; while (e < b && u[e]) e++; return td ? td.decode(u.subarray(a, e)) : ''; }

  /* every thin slice of a Mach-O: [{off, size, cpu}] or null when not a Mach-O */
  function slices(u) {
    if (!u || u.length < 32) return null;
    var m = be32(u, 0);
    if (m === 0xcafebabe || m === 0xcafebabf) {
      var n = be32(u, 4), w = m === 0xcafebabf ? 32 : 20, out = [];
      if (n < 1 || n > 16) return null;
      for (var i = 0; i < n; i++) {
        var o = 8 + i * w, cpu = be32(u, o), off, size;
        if (m === 0xcafebabf) { off = be32(u, o + 8) * 4294967296 + be32(u, o + 12); size = be32(u, o + 16) * 4294967296 + be32(u, o + 20); }
        else { off = be32(u, o + 8); size = be32(u, o + 12); }
        if (off + 32 > u.length) return null;
        out.push({ off: off, size: size, cpu: cpu });
      }
      return out;
    }
    var lm = le32(u, 0);
    if (lm === 0xfeedfacf || lm === 0xfeedface) return [{ off: 0, size: u.length, cpu: le32(u, 4) }];
    return null;
  }

  /* load commands of one slice that name a library: [{at (absolute offset of the command), size, nameAt, path}] */
  function loads(u, s) {
    var o = s.off, is64 = le32(u, o) === 0xfeedfacf, ncmds = le32(u, o + 16), p = o + (is64 ? 32 : 28), out = [], ft = le32(u, o + 12);
    var end = o + (is64 ? 32 : 28) + le32(u, o + 20);
    for (var i = 0; i < ncmds && p + 8 <= end && p + 8 <= u.length; i++) {
      var cmd = le32(u, p), sz = le32(u, p + 4); if (sz < 8 || p + sz > u.length) break;
      if (LOADS[cmd]) { var no = le32(u, p + 8); out.push({ at: p, size: sz, nameAt: p + no, path: str(u, p + no, p + sz) }); }
      p += sz;
    }
    return { filetype: ft, deps: out };
  }

  /* inspect one dylib: { arm64, dylib, deps: [paths] } */
  function inspect(u8) {
    var sl = slices(u8);
    if (!sl) return null;
    var arm64 = false, dylib = true, deps = [], seen = {};
    sl.forEach(function (s) {
      if (s.cpu === 0x0100000c) arm64 = true;
      var l = loads(u8, s);
      if (l.filetype !== 6) dylib = false;   // MH_DYLIB
      l.deps.forEach(function (d) { if (!seen[d.path]) { seen[d.path] = 1; deps.push(d.path); } });
    });
    return { arm64: arm64, dylib: dylib, deps: deps };
  }

  function isSystem(p) { return /^\/(usr\/lib|System\/Library)\//.test(p) && !SUBSTRATE.test(p); }
  function isProvider(name) { return PROVIDER.test(String(name)); }

  /* ---------- .deb (ar archive) ---------- */
  function arMembers(u) {
    if (u.length < 8 || str(u, 0, 7) !== '!<arch>') throw fail('deb');
    var p = 8, out = [];
    while (p + 60 <= u.length) {
      var name = str(u, p, p + 16).trim().replace(/\/$/, ''), size = parseInt(str(u, p + 48, p + 58).trim(), 10);
      if (!isFinite(size) || size < 0 || p + 60 + size > u.length) throw fail('deb');
      out.push({ name: name, data: u.subarray(p + 60, p + 60 + size) });
      p += 60 + size + (size & 1);
    }
    return out;
  }
  function oct(u, a, n) {
    if (u[a] & 0x80) { var v = 0; for (var i = a + 1; i < a + n; i++) v = v * 256 + u[i]; return v; }  // GNU base-256
    var s = str(u, a, a + n).replace(/[^0-7]/g, ''); return s ? parseInt(s, 8) : 0;
  }
  /* tar entries: [{path, type ('file'|'link'|'dir'), data}] */
  function untar(u) {
    var p = 0, out = [], longName = null, pax = null;
    while (p + 512 <= u.length) {
      var h = u.subarray(p, p + 512), empty = true;
      for (var i = 0; i < 512; i++) if (h[i]) { empty = false; break; }
      if (empty) break;
      var name = str(h, 0, 100), size = oct(h, 124, 12), type = String.fromCharCode(h[156] || 48), prefix = str(h, 345, 500);
      if (str(h, 257, 262) === 'ustar' && prefix) name = prefix + '/' + name;
      var data = u.subarray(p + 512, p + 512 + size);
      if (p + 512 + size > u.length) throw fail('deb');
      p += 512 + Math.ceil(size / 512) * 512;
      if (type === 'L') { longName = str(data, 0, data.length); continue; }
      if (type === 'x') {
        var txt = td ? td.decode(data) : '', m = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(txt);
        pax = m ? m[1] : null; continue;
      }
      if (type === 'g') continue;
      if (pax) { name = pax; pax = null; } else if (longName) { name = longName; longName = null; }
      name = name.replace(/^\.?\//, '');
      out.push({ path: name, type: type === '0' || type === '\0' || type === '7' ? 'file' : type === '5' ? 'dir' : 'link', data: data });
    }
    return out;
  }
  async function streamAll(rs) {
    var r = rs.getReader(), parts = [], n = 0;
    for (;;) { var x = await r.read(); if (x.done) break; parts.push(x.value); n += x.value.length; if (n > MAX_DEB * 4) throw fail('debbig'); }
    var out = new Uint8Array(n), o = 0; parts.forEach(function (c) { out.set(c, o); o += c.length; }); return out;
  }
  /* decompress data.tar.*; loaders: { xz(): Promise<XzReadableStream class>, zstd(): Promise<fzstd> } */
  async function inflateData(name, data, loaders) {
    if (/\.tar$/.test(name)) return data;
    if (/\.gz$/.test(name)) return root.fflate.gunzipSync(data);
    if (/\.xz$/.test(name)) {
      var Xz = await loaders.xz();
      var src = new ReadableStream({ start: function (c) { c.enqueue(data); c.close(); } });
      return streamAll(new Xz(src));
    }
    if (/\.zst$/.test(name)) { var z = await loaders.zstd(); return z.decompress(data); }
    throw fail('debfmt', name);
  }
  /* all dylibs inside a .deb: [{name, data (Uint8Array), path, tweak (in DynamicLibraries)}] */
  async function fromDeb(u8, loaders) {
    if (u8.length > MAX_DEB) throw fail('debbig');
    var ms = arMembers(u8), dm = null;
    for (var i = 0; i < ms.length; i++) if (/^data\.tar(\.|$)/.test(ms[i].name)) { dm = ms[i]; break; }
    if (!dm) throw fail('deb');
    var tar = await inflateData(dm.name, dm.data, loaders), out = [], names = {};
    untar(tar).forEach(function (e) {
      if (e.type !== 'file' || !/\.dylib$/i.test(e.path) || !e.data.length) return;
      if (e.data.length > MAX_ONE) throw fail('tweakbig');
      var info = inspect(e.data);
      if (!info) return;
      var n = base(e.path);
      if (names[n.toLowerCase()]) return;
      names[n.toLowerCase()] = 1;
      out.push({ name: n, data: e.data.slice(), path: e.path, tweak: /MobileSubstrate\/DynamicLibraries\//i.test(e.path), info: info });
    });
    if (!out.length) throw fail('debnone');
    // tweaks first, helper libraries after
    out.sort(function (a, b) { return (b.tweak ? 1 : 0) - (a.tweak ? 1 : 0); });
    return out;
  }

  /* one picked file -> list of dylib entries. file: {name, data(Uint8Array)} */
  async function read(file, loaders) {
    var n = String(file.name || ''), u = file.data;
    if (/\.deb$/i.test(n)) return fromDeb(u, loaders);
    if (!/\.dylib$/i.test(n)) throw fail('tweaktype');
    if (u.length > MAX_ONE) throw fail('tweakbig');
    var info = inspect(u);
    if (!info || !info.dylib) throw fail('tweakbad');
    return [{ name: safeName(n), data: u, path: n, tweak: true, info: info }];
  }
  function safeName(n) {
    n = base(String(n)).replace(/[^\w.+@-]+/g, '_');
    if (!/\.dylib$/i.test(n)) n += '.dylib';
    return n.slice(-120);
  }

  /* what a set of tweaks still needs that is not in the set: { substrate: bool, missing: [names] } */
  function needs(list, appHas) {
    var have = {}, provider = null, res = { substrate: false, missing: [] }, miss = {};
    list.forEach(function (t) { have[t.name.toLowerCase()] = 1; if (isProvider(t.name)) provider = t; });
    list.forEach(function (t) {
      var info = t.info || inspect(t.data); if (!info) return;
      info.deps.forEach(function (d) {
        if (isSystem(d)) return;
        var b = base(d);
        if (SUBSTRATE.test(d)) { if (!provider && !(appHas && appHas('Frameworks/CydiaSubstrate.framework/CydiaSubstrate'))) res.substrate = true; return; }
        if (have[b.toLowerCase()]) return;
        if (/^@(rpath|executable_path|loader_path)\//.test(d)) return;   // resolved inside the app
        if (!miss[b]) { miss[b] = 1; res.missing.push(b); }
      });
    });
    return res;
  }

  /* rewrite one load command path in place (all slices). Returns true if changed. */
  function rewrite(u8, from, to) {
    var sl = slices(u8), changed = false, bytes = te.encode(to);
    if (!sl) return false;
    sl.forEach(function (s) {
      loads(u8, s).deps.forEach(function (d) {
        if (d.path !== from) return;
        var room = d.at + d.size - d.nameAt;
        if (bytes.length + 1 > room) throw fail('tweakpath', from);
        u8.fill(0, d.nameAt, d.at + d.size);
        u8.set(bytes, d.nameAt);
        changed = true;
      });
    });
    return changed;
  }

  /* ready the picked tweaks for zsign: returns [{name, data}] with dependencies pointed inside the app.
     appHas(relPath) says whether the app bundle already holds a file. */
  function prepare(list, appHas) {
    var have = {}, provider = null, appSub = appHas && appHas('Frameworks/CydiaSubstrate.framework/CydiaSubstrate');
    list.forEach(function (t) { have[t.name.toLowerCase()] = t.name; if (isProvider(t.name) && !provider) provider = t; });
    return list.map(function (t) {
      var u = t.data instanceof Uint8Array ? t.data.slice() : new Uint8Array(t.data), info = inspect(u);
      if (!info || !info.dylib) throw fail('tweakbad', t.name);
      if (!info.arm64) throw fail('tweakarch', t.name);
      info.deps.forEach(function (d) {
        if (isSystem(d)) return;
        var b = base(d), to = null;
        if (SUBSTRATE.test(d) && t !== provider) {
          if (provider) to = '@loader_path/' + provider.name;
          else if (appSub && !/^@rpath\/CydiaSubstrate\.framework\//.test(d)) to = '@rpath/CydiaSubstrate.framework/CydiaSubstrate';
        } else if (have[b.toLowerCase()] && have[b.toLowerCase()] !== t.name) to = '@loader_path/' + have[b.toLowerCase()];
        if (to && to !== d) rewrite(u, d, to);
      });
      return { name: t.name, data: u };
    });
  }

  /* tweaks already injected into an app's main binary: load paths that point inside the app at a
     non-Swift .dylib or a known hooking framework -> [{path, file (relative to the .app) }] */
  var TWEAK_FW = /^(cydiasubstrate|substrate|substitute|ellekit|libhooker|orion|cephei|cepheiui|cepheiprefs|altlist|rocketbootstrap)$/i;
  function injected(exeBytes) {
    var sl = slices(exeBytes); if (!sl) return [];
    var out = [], seen = {};
    loads(exeBytes, sl[0]).deps.forEach(function (d) {
      var p = d.path, m = /^@(executable_path|rpath|loader_path)\/(.+)$/.exec(p); if (!m || seen[p]) return;
      var rel = m[2], file = null;
      if (/\.dylib$/i.test(rel) && !/(^|\/)libswift[^/]*\.dylib$/i.test(rel)) file = m[1] === 'rpath' ? 'Frameworks/' + rel : rel;
      else { var f = /^([^/]+)\.framework\/[^/]+$/.exec(rel); if (f && TWEAK_FW.test(f[1])) file = (m[1] === 'rpath' ? 'Frameworks/' : '') + f[1] + '.framework'; }
      if (file && !/\.\./.test(file)) { seen[p] = 1; out.push({ path: p, file: file }); }
    });
    return out;
  }

  var api = { read: read, inspect: inspect, needs: needs, prepare: prepare, rewrite: rewrite, injected: injected, isProvider: isProvider, untar: untar, arMembers: arMembers, MAX_ONE: MAX_ONE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MadarTweaks = api;
})(typeof self !== 'undefined' ? self : this);
