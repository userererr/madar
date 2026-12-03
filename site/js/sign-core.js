/* Madar signer core: stream-unzip an IPA into zsign's in-memory FS, apply options,
   sign every bundle (app, frameworks, plugins) with zsign (WebAssembly), verify the
   CMS signature, and stream-zip the result. Runs in a Web Worker (or Node for tests).
   Needs globals: fflate, createZsignModule, MadarPlist. */
(function (root) {
  'use strict';
  var fflate = root.fflate, Plist = root.MadarPlist;
  var mod = null, api = null;

  var ERR = {
    '-203': 'cert', '-5': 'cert', '-202': 'cert', '-2': 'cert', '-302': 'cert',
    '-201': 'bundle', '-301': 'bundle', '-1': 'bundle', '-204': 'sign', '-6': 'sign'
  };
  function fail(code, msg) { var e = new Error(msg || code); e.code = code; return e; }

  async function init(wasmUrl) {
    if (mod) return;
    var opts = { print: function () {}, printErr: function () {} };
    if (wasmUrl) opts.locateFile = function (p) { return p.endsWith('.wasm') ? wasmUrl : p; };
    mod = await root.createZsignModule(opts);
    api = {
      version: mod.cwrap('zsign_version', 'string', []),
      setLog: mod.cwrap('zsign_set_log_level', 'number', ['number']),
      signBundle: mod.cwrap('zsign_sign_bundle', 'number', ['string', 'string', 'string', 'string', 'string', 'string', 'string', 'string', 'string', 'number', 'number', 'number', 'number', 'number'])
    };
    try { api.setLog(0); } catch (e) {}
  }

  function FS() { return mod.FS; }
  function exists(p) { try { FS().stat(p); return true; } catch (e) { return false; } }
  function isDir(p) { try { return FS().isDir(FS().stat(p).mode); } catch (e) { return false; } }
  function rmrf(p) {
    if (!exists(p)) return;
    if (isDir(p)) {
      FS().readdir(p).forEach(function (n) { if (n !== '.' && n !== '..') rmrf(p + '/' + n); });
      FS().rmdir(p);
    } else FS().unlink(p);
  }
  function mkdirp(p) { try { FS().mkdirTree(p); } catch (e) {} }
  function walk(dir, cb, rel) {
    rel = rel || '';
    FS().readdir(dir).forEach(function (n) {
      if (n === '.' || n === '..') return;
      var abs = dir + '/' + n, r = rel ? rel + '/' + n : n;
      if (isDir(abs)) { cb(abs, r, true); walk(abs, cb, r); } else cb(abs, r, false);
    });
  }
  function concat(chunks, len) {
    if (chunks.length === 1) return chunks[0];
    var out = new Uint8Array(len), o = 0;
    for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], o); o += chunks[i].length; }
    return out;
  }
  function safeName(name) {
    var n = String(name).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!n || n.split('/').some(function (s) { return s === '..'; })) return null;
    if (/^__MACOSX\//.test(n) || /(^|\/)\.DS_Store$/.test(n)) return null;
    return n;
  }

  /* ---------- 1. unzip (random access over a Blob, via the central directory) ---------- */
  async function bytes(blob, a, b) { return new Uint8Array(await blob.slice(a, b).arrayBuffer()); }
  function u16(u, o) { return u[o] | (u[o + 1] << 8); }
  function u32(u, o) { return (u[o] | (u[o + 1] << 8) | (u[o + 2] << 16)) + u[o + 3] * 16777216; }
  function u64(u, o) { return u32(u, o) + u32(u, o + 4) * 4294967296; }

  async function listZip(blob) {
    var size = blob.size, tailLen = Math.min(size, 65557), tail = await bytes(blob, size - tailLen, size), eo = -1;
    for (var i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eo = i; break; }
    if (eo < 0) throw fail('notipa');
    var count = u16(tail, eo + 10), cdSize = u32(tail, eo + 12), cdOff = u32(tail, eo + 16);
    if (count === 0xffff || cdOff === 0xffffffff || cdSize === 0xffffffff) {
      var lo = eo - 20;
      if (lo < 0 || u32(tail, lo) !== 0x07064b50) throw fail('zip', 'zip64 locator');
      var z = await bytes(blob, u64(tail, lo + 8), u64(tail, lo + 8) + 56);
      if (u32(z, 0) !== 0x06064b50) throw fail('zip', 'zip64 eocd');
      count = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48);
    }
    if (cdOff + cdSize > size || count > 200000) throw fail('zip', 'cd');
    var cd = await bytes(blob, cdOff, cdOff + cdSize), out = [], p = 0, dec = new TextDecoder('utf-8');
    for (var k = 0; k < count; k++) {
      if (u32(cd, p) !== 0x02014b50) throw fail('zip', 'cd entry');
      var method = u16(cd, p + 10), csize = u32(cd, p + 20), usize = u32(cd, p + 24);
      var nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32), lho = u32(cd, p + 42);
      var name = dec.decode(cd.subarray(p + 46, p + 46 + nl));
      var x = p + 46 + nl, xe = x + xl;
      while (x + 4 <= xe) {
        var id = u16(cd, x), l = u16(cd, x + 2), q = x + 4;
        if (id === 1) {
          if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
          if (csize === 0xffffffff) { csize = u64(cd, q); q += 8; }
          if (lho === 0xffffffff) { lho = u64(cd, q); q += 8; }
        }
        x += 4 + l;
      }
      out.push({ name: name, method: method, csize: csize, usize: usize, off: lho });
      p = xe + cl;
    }
    return out;
  }

  async function unzipInto(blob, dest, onProgress) {
    var entries = await listZip(blob), done = 0, count = 0, payload = false, total = 0;
    entries.forEach(function (e) { total += e.csize; });
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], name = safeName(e.name);
      done += e.csize;
      if (!name) continue;
      if (/^Payload\//.test(name)) payload = true;
      if (name.endsWith('/')) { mkdirp(dest + '/' + name.slice(0, -1)); continue; }
      var lh = await bytes(blob, e.off, e.off + 30);
      if (u32(lh, 0) !== 0x04034b50) throw fail('zip', 'local header');
      var start = e.off + 30 + u16(lh, 26) + u16(lh, 28);
      var raw = await bytes(blob, start, start + e.csize), data;
      if (e.method === 0) data = raw;
      else if (e.method === 8) data = fflate.inflateSync(raw, { out: new Uint8Array(e.usize) });
      else throw fail('zip', 'method ' + e.method);
      if (data.length !== e.usize) throw fail('zip', 'size');
      raw = null;
      var path = dest + '/' + name;
      mkdirp(path.slice(0, path.lastIndexOf('/')));
      FS().writeFile(path, data);
      count++;
      if (onProgress && (count % 10 === 0 || i === entries.length - 1)) onProgress(done, total);
    }
    if (!payload || !count) throw fail('notipa');
    return count;
  }

  /* ---------- 2. bundle helpers ---------- */
  function findApp(root) {
    var pay = root + '/Payload';
    if (!isDir(pay)) throw fail('notipa');
    var apps = FS().readdir(pay).filter(function (n) { return /\.app$/i.test(n) && isDir(pay + '/' + n); });
    if (!apps.length) throw fail('notipa');
    return pay + '/' + apps[0];
  }
  function readInfo(app) { return Plist.parse(FS().readFile(app + '/Info.plist')); }
  function writeInfo(app, obj) { FS().writeFile(app + '/Info.plist', Plist.toXML(obj)); }

  function applyOptions(app, o) {
    var changed = false, info = readInfo(app);
    if (o.removeExtensions) { rmrf(app + '/PlugIns'); rmrf(app + '/Extensions'); }
    if (o.removeWatch) { rmrf(app + '/Watch'); rmrf(app + '/com.apple.WatchPlaceholder'); }
    if (o.minOS) { info.MinimumOSVersion = String(o.minOS); changed = true; }
    if (o.removeSupportedDevices && 'UISupportedDevices' in info) { delete info.UISupportedDevices; changed = true; }
    if (o.fileSharing) { info.UIFileSharingEnabled = true; info.LSSupportsOpeningDocumentsInPlace = true; changed = true; }
    if (changed) writeInfo(app, info);
  }

  /* ---------- 3. verify a CMS signature exists in a Mach-O ---------- */
  function hasCMS(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    function slice(off) {
      var magic = dv.getUint32(off, true), le = true;
      if (magic !== 0xfeedfacf && magic !== 0xfeedface) return null;
      var is64 = magic === 0xfeedfacf, ncmds = dv.getUint32(off + 16, le), p = off + (is64 ? 32 : 28);
      for (var i = 0; i < ncmds; i++) {
        var cmd = dv.getUint32(p, le), size = dv.getUint32(p + 4, le);
        if (cmd === 0x1d) {
          var sb = off + dv.getUint32(p + 8, le);
          if (dv.getUint32(sb) !== 0xfade0cc0) return false;
          var count = dv.getUint32(sb + 8);
          for (var k = 0; k < count; k++) {
            var type = dv.getUint32(sb + 12 + k * 8), bo = dv.getUint32(sb + 16 + k * 8);
            if (type === 0x10000) return dv.getUint32(sb + bo) === 0xfade0b01 && dv.getUint32(sb + bo + 4) > 8;
          }
          return false;
        }
        p += size;
      }
      return false;
    }
    var m = dv.getUint32(0);
    if (m === 0xcafebabe || m === 0xcafebabf) {
      var n = dv.getUint32(4), ok = n > 0, w = m === 0xcafebabf ? 32 : 20;
      for (var i = 0; i < n; i++) {
        var off = m === 0xcafebabf ? Number(dv.getBigUint64(8 + i * w + 8)) : dv.getUint32(8 + i * w + 8);
        if (!slice(off)) ok = false;
      }
      return ok;
    }
    return !!slice(0);
  }
  function isMachO(u8) {
    if (u8.length < 4) return false;
    var a = u8[0], b = u8[1], c = u8[2], d = u8[3];
    return (a === 0xcf && b === 0xfa && c === 0xed && d === 0xfe) || (a === 0xce && b === 0xfa && c === 0xed && d === 0xfe) ||
      (a === 0xca && b === 0xfe && c === 0xba && d === 0xbe);
  }

  /* ---------- 4. zip (streaming, unix modes kept) ---------- */
  function zipFolder(dir, onProgress) {
    return new Promise(function (resolve, reject) {
      var parts = [], size = 0, entries = [];
      walk(dir, function (abs, rel, d) { entries.push({ abs: abs, rel: rel, dir: d }); });
      var zip = new fflate.Zip(function (err, data, final) {
        if (err) { reject(err); return; }
        parts.push(data); size += data.length;
        if (final) resolve({ parts: parts, size: size });
      });
      var done = 0, totalFiles = entries.length;
      try {
        entries.forEach(function (e) {
          if (e.dir) {
            var d = new fflate.ZipPassThrough(e.rel + '/');
            d.os = 3; d.attrs = ((0o40755 << 16) | 0x10) >>> 0;
            zip.add(d); d.push(new Uint8Array(0), true);
          } else {
            var data = FS().readFile(e.abs);
            var mode = isMachO(data) ? 0o100755 : 0o100644;
            var f = data.length > 16 * 1024 * 1024 || /\.(png|jpe?g|car|mp3|m4a|mp4|zip|gz)$/i.test(e.rel)
              ? new fflate.ZipDeflate(e.rel, { level: 1 }) : new fflate.ZipDeflate(e.rel, { level: 6 });
            f.os = 3; f.attrs = (mode << 16) >>> 0;
            zip.add(f); f.push(data, true);
            FS().unlink(e.abs);
          }
          done++;
          if (onProgress && (done % 25 === 0 || done === totalFiles)) onProgress(done, totalFiles);
        });
        zip.end();
      } catch (e) { reject(e); }
    });
  }

  /* ---------- main ---------- */
  async function signIpa(job, progress) {
    progress = progress || function () {};
    var ws = '/w' + Date.now().toString(36), input = ws + '/in', assets = ws + '/a';
    mkdirp(input); mkdirp(assets);
    try {
      progress('read', 0);
      await unzipInto(job.blob, input, function (r, t) { progress('read', t ? r / t : 0, r); });
      var app = findApp(input);
      var before = readInfo(app);
      applyOptions(app, job.options || {});

      progress('sign', 0);
      var o = job.options || {};
      FS().writeFile(assets + '/k.p12', new Uint8Array(job.p12));
      FS().writeFile(assets + '/p.mobileprovision', new Uint8Array(job.prov));
      var ent = '';
      if (o.entitlements) { ent = assets + '/e.plist'; FS().writeFile(ent, new Uint8Array(o.entitlements)); }
      var ret;
      try {
        ret = api.signBundle(app, '', assets + '/k.p12', assets + '/p.mobileprovision', job.password || '', ent,
          o.bundleId || '', o.version || '', o.name || '', 0, o.sha256Only ? 1 : 0, 1, 0, 0);
      } finally { rmrf(assets); }
      if (ret !== 0) throw fail(ERR[String(ret)] || 'sign', 'zsign ' + ret);

      var info = readInfo(app);
      var exe = app + '/' + (info.CFBundleExecutable || '');
      if (!info.CFBundleExecutable || !exists(exe)) throw fail('bundle');
      if (!hasCMS(FS().readFile(exe))) throw fail('issuer');
      if (!exists(app + '/embedded.mobileprovision') || !exists(app + '/_CodeSignature/CodeResources')) throw fail('sign');
      progress('sign', 1);

      progress('pack', 0);
      var zipped = await zipFolder(input, function (d, t) { progress('pack', d / t); });
      progress('pack', 1);
      return {
        parts: zipped.parts, size: zipped.size,
        meta: {
          bundleId: String(info.CFBundleIdentifier || ''),
          version: String(info.CFBundleShortVersionString || info.CFBundleVersion || ''),
          build: String(info.CFBundleVersion || ''),
          name: String(info.CFBundleDisplayName || info.CFBundleName || before.CFBundleName || 'App'),
          executable: String(info.CFBundleExecutable)
        }
      };
    } finally { try { rmrf(ws); } catch (e) {} }
  }

  root.MadarSignCore = { init: init, signIpa: signIpa, hasCMS: hasCMS, version: function () { return api && api.version(); } };
})(typeof self !== 'undefined' ? self : globalThis);
