/* Madar signer core: index an IPA into zsign's in-memory FS (files inflated lazily), apply options,
   sign every bundle (app, frameworks, plugins) with zsign (WebAssembly), verify the
   CMS signature, and zip the result (untouched files copied as-is). Runs in a Web Worker (or Node for tests).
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

  var logTail = [];
  async function init(wasmUrl) {
    if (mod) return;
    var keep = function (t) { logTail.push(String(t)); if (logTail.length > 40) logTail.shift(); };
    var opts = { print: keep, printErr: keep, noInitialRun: true };
    if (wasmUrl && typeof wasmUrl !== 'string') opts.wasmBinary = wasmUrl;   // bytes (tests)
    else if (wasmUrl) opts.locateFile = function (p) { return p.endsWith('.wasm') ? wasmUrl : p; };
    mod = await root.createZsignModule(opts);
    if (typeof mod.cwrap === 'function' && mod._zsign_sign_bundle) {
      api = {
        version: mod.cwrap('zsign_version', 'string', []),
        setLog: mod.cwrap('zsign_set_log_level', 'number', ['number']),
        signBundle: mod.cwrap('zsign_sign_bundle', 'number', ['string', 'string', 'string', 'string', 'string', 'string', 'string', 'string', 'string', 'number', 'number', 'number', 'number', 'number'])
      };
      try { api.setLog(0); } catch (e) {}
    } else if (typeof mod.callMain === 'function') {
      // zsign's command line entry (Sylva Signer build): can inject / remove dylibs
      api = { cli: true, version: function () { return 'zsign-inject'; } };
    } else throw fail('sign', 'zsign runtime');
  }

  /* run zsign's command line on the unpacked app; returns its exit code */
  function runCli(args) {
    logTail = [];
    var code;
    try { code = mod.callMain(args); }
    catch (e) { if (e && typeof e.status === 'number') code = e.status; else throw e; }
    return typeof code === 'number' ? code : 0;
  }
  function cliError(code) {
    var t = logTail.join('\n');
    if (/Dylib file not found|Invalid dylib|Can't find free space|inject/i.test(t)) return fail('tweakfail', t.slice(-300));
    if (/password|p12|private key|certificate|PKCS|provision|Can't load|not match/i.test(t)) return fail('cert', t.slice(-300));
    if (/Can't find app folder|Info\.plist|BundleExecute/i.test(t)) return fail('bundle', t.slice(-300));
    return fail('sign', 'zsign ' + code + ' ' + t.slice(-300));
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
  function safeName(name) {
    var n = String(name).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!n || n.split('/').some(function (s) { return s === '..'; })) return null;
    if (/^__MACOSX\//.test(n) || /(^|\/)\.DS_Store$/.test(n)) return null;
    return n;
  }

  /* ---------- 1. index the IPA (random access over a Blob, via the central directory) ----------
     Nothing is inflated up front. Every file becomes a "lazy" node in zsign's in-memory FS that
     knows where its compressed bytes sit in the IPA; it is inflated only while zsign has it open
     and dropped again on close unless zsign wrote to it. Small entries keep their compressed
     bytes in memory (read in a few large slices); big ones are read on demand with a synchronous
     reader (FileReaderSync in the worker). Peak memory stays near the largest file instead of the
     whole unpacked app. */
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
      var made = cd[p + 5], method = u16(cd, p + 10), crc = u32(cd, p + 16), csize = u32(cd, p + 20), usize = u32(cd, p + 24);
      var nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32), attr = u32(cd, p + 38), lho = u32(cd, p + 42);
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
      out.push({ name: name, method: method, crc: crc, csize: csize, usize: usize, off: lho,
        mode: made === 3 ? Math.floor(attr / 65536) : 0 });
      p = xe + cl;
    }
    return out;
  }

  var SMALL = 256 * 1024, KEEP_MAX = 64 * 1024 * 1024, WIN = 8 * 1024 * 1024;
  var EMPTY = new Uint8Array(0), LAZY = null, src = null;
  var blobSync = null;   // whole-Blob synchronous reader (FileReaderSync), worker only

  /* lazy file nodes: same MEMFS storage, but contents === null until opened */
  var STEP = 4 * 1024 * 1024;
  function inflateEntry(e) {
    var data;
    if (!e.raw && !e.blob && e.method === 8 && e.csize > STEP) {
      // big entry: stream it through the inflater in slices, so the compressed bytes never
      // sit in memory next to the inflated file
      data = new Uint8Array(e.usize);
      var o = 0, inf = new fflate.Inflate(function (chunk) {
        if (o + chunk.length > data.length) throw fail('zip', 'size');
        data.set(chunk, o); o += chunk.length;
      });
      for (var p = 0; p < e.csize; p += STEP) {
        var q = Math.min(e.csize, p + STEP), part = src.readSync(e.data + p, e.data + q);
        if (part.length !== q - p) throw fail('zip', 'short read');
        inf.push(part, q === e.csize);
      }
      if (o !== e.usize) throw fail('zip', 'size');
      return data;
    }
    var raw = e.raw || (e.blob ? blobSync(e.blob) : src.readSync(e.data, e.data + e.csize));
    if (raw.length !== e.csize) throw fail('zip', 'short read');
    if (e.method === 0) data = e.raw ? raw.slice() : raw;   // own copy: zsign may write to it
    else data = fflate.inflateSync(raw, { out: new Uint8Array(e.usize) });
    if (data.length !== e.usize) throw fail('zip', 'size');
    return data;
  }
  function load(n) {
    if (n.zent && n.contents === null) {
      n.contents = inflateEntry(n.zent);
      if (n.zmacho === undefined) n.zmacho = isMachO(n.contents);
    }
  }
  function dirty(n) { if (n.zent) { load(n); uncache(n); n.zent = null; } }

  /* zsign opens most binaries several times; keep the last few unpacked files (up to
     CLEAN_MAX) so they are not inflated again on every open */
  var CLEAN_MAX = 48 * 1024 * 1024, cached = [], cachedBytes = 0;
  function uncache(n) {
    if (!n.zcache) return;
    var i = cached.indexOf(n); if (i >= 0) cached.splice(i, 1);
    cachedBytes -= n.zcache; n.zcache = 0;
  }
  function release(n) {
    uncache(n);
    if (n.usedBytes > CLEAN_MAX / 2) { n.contents = null; return; }
    n.zcache = n.usedBytes; cached.push(n); cachedBytes += n.zcache;
    while (cachedBytes > CLEAN_MAX && cached.length) {
      var o = cached.shift(); cachedBytes -= o.zcache; o.zcache = 0;
      if (o.zent && !o.zopen) o.contents = null;
    }
  }

  /* Files zsign has written (signed binaries, new CodeResources...) would otherwise stay
     unpacked in memory until the final zip. Once more than DIRTY_MAX of them sit closed, the
     oldest are deflated right away and become lazy nodes over their in-memory compressed
     bytes, which the zip step then copies as-is. */
  var DIRTY_MAX = 48 * 1024 * 1024, DIRTY_MIN = 256 * 1024, parked = [], parkedBytes = 0;
  function level(name, len) { return len > 16 * 1024 * 1024 || /\.(png|jpe?g|car|mp3|m4a|mp4|zip|gz)$/i.test(name) ? 1 : 6; }
  function bytesOf(n) { return new Uint8Array(n.contents.buffer, n.contents.byteOffset, n.usedBytes); }
  function linked(n) { return n.parent && n.parent.contents && n.parent.contents[n.name] === n; }
  function unpark(n) {
    if (!n.zpark) return;
    var i = parked.indexOf(n); if (i >= 0) parked.splice(i, 1);
    parkedBytes -= n.zpark; n.zpark = 0;
  }
  function compressNode(n) {
    var data = bytesOf(n), comp = fflate.deflateSync(data, { level: level(n.name, data.length) }), method = 8;
    if (comp.length >= data.length) { comp = data.slice(); method = 0; }
    n.zmacho = isMachO(data);
    var z = { method: method, crc: crc32(data), csize: comp.length, usize: data.length, mem: true };
    // in a worker the compressed bytes go into a Blob, which the browser keeps outside the page's heap
    if (blobSync) { z.blob = new Blob([comp]); z.data = 0; } else z.raw = comp;
    n.zent = z; n.contents = null;
  }
  function park(n) {
    if (n.zent || !n.contents || n.usedBytes < DIRTY_MIN || !FS().isFile(n.mode)) return;
    unpark(n);
    n.zpark = n.usedBytes; parked.push(n); parkedBytes += n.zpark;
    while (parkedBytes > DIRTY_MAX && parked.length) {
      var o = parked.shift(); parkedBytes -= o.zpark; o.zpark = 0;
      if (!o.zent && o.contents && !o.zopen && linked(o)) compressNode(o);
    }
  }
  function lazyOps() {
    if (LAZY) return LAZY;
    // patch MEMFS's shared file ops in place, so every file node (ours and zsign's) goes through them
    var probe = '/.madar-probe';
    FS().writeFile(probe, new Uint8Array(1));
    var pn = FS().lookupPath(probe).node, S = pn.stream_ops, N = pn.node_ops;
    FS().unlink(probe);
    var o = { read: S.read, write: S.write, mmap: S.mmap, msync: S.msync, open: S.open, close: S.close, setattr: N.setattr };
    N.setattr = function (n, attr) {
      if (attr && attr.size !== undefined && n.zent) {
        if (attr.size === 0) { n.zent = null; n.contents = EMPTY; n.usedBytes = 0; } else dirty(n);
      }
      return o.setattr(n, attr);
    };
    S.open = function (st) {
      var n = st.node;
      unpark(n); uncache(n);
      if (n.zent) load(n);
      n.zopen = (n.zopen || 0) + 1; st.zcount = true;
      if (o.open) o.open(st);
    };
    S.close = function (st) {
      var n = st.node;
      if (o.close) o.close(st);
      if (!st.zcount) return;
      st.zcount = false;
      if (--n.zopen > 0) return;
      n.zopen = 0;
      if (n.zent) { if (src) release(n); else n.contents = null; } else if (src) park(n);
    };
    S.read = function (st, buf, off, len, pos) { load(st.node); return o.read(st, buf, off, len, pos); };
    S.write = function (st, buf, off, len, pos, own) { dirty(st.node); return o.write(st, buf, off, len, pos, own); };
    S.mmap = function (st, len, pos, prot, flags) { load(st.node); return o.mmap(st, len, pos, prot, flags); };
    S.msync = function (st, buf, off, len, fl) { dirty(st.node); return o.msync(st, buf, off, len, fl); };
    LAZY = true;
    return LAZY;
  }

  async function indexInto(blob, dest, readSync, onProgress) {
    var entries = await listZip(blob), count = 0, payload = false, total = blob.size, files = [], order = [], kept = 0;
    lazyOps();
    src = { blob: blob, readSync: readSync };
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i], name = safeName(e.name);
      if (!name) continue;
      e.name = name;
      if (/^Payload\//.test(name)) payload = true;
      order.push(e);
      if (name.endsWith('/')) continue;
      if (e.method !== 0 && e.method !== 8) throw fail('zip', 'method ' + e.method);
      files.push(e);
    }
    // resolve where each entry's data starts (local header), keeping small entries' bytes
    files.sort(function (x, y) { return x.off - y.off; });
    var j = 0;
    while (j < files.length) {
      var a = files[j].off, buf = await bytes(blob, a, Math.min(blob.size, a + WIN)), start = j;
      while (j < files.length) {
        var f = files[j], lo = f.off - a;
        if (lo + 30 > buf.length) break;
        if (u32(buf, lo) !== 0x04034b50) throw fail('zip', 'local header');
        f.data = f.off + 30 + u16(buf, lo + 26) + u16(buf, lo + 28);
        if (f.data + f.csize > blob.size) throw fail('zip', 'entry');
        var keep = !readSync || (f.csize <= SMALL && kept + f.csize <= KEEP_MAX);
        if (keep && f.csize) {
          if (f.data + f.csize - a > buf.length) {
            if (j > start) break;                       // re-read from this entry
            f.raw = await bytes(blob, f.data, f.data + f.csize);
          } else f.raw = buf.slice(f.data - a, f.data - a + f.csize);
          kept += f.csize;
        }
        j++;
      }
      if (j === start) {                                // local header straddles the window end
        var h = await bytes(blob, files[j].off, files[j].off + 30), g = files[j];
        if (u32(h, 0) !== 0x04034b50) throw fail('zip', 'local header');
        g.data = g.off + 30 + u16(h, 26) + u16(h, 28);
        if (!readSync && g.csize) g.raw = await bytes(blob, g.data, g.data + g.csize);
        j++;
      }
      buf = null;
      if (onProgress) onProgress(Math.min(total, a + WIN), total);
    }
    files = null;
    for (var k = 0; k < order.length; k++) {
      var e2 = order[k], path = dest + '/' + e2.name;
      if (e2.name.endsWith('/')) { mkdirp(path.slice(0, -1)); continue; }
      mkdirp(path.slice(0, path.lastIndexOf('/')));
      if (exists(path)) rmrf(path);
      var node = FS().mknod(path, 0o100644, 0);
      if (e2.usize) { node.zent = e2; node.contents = null; node.usedBytes = e2.usize; }
      count++;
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
    if (o.icon && o.icon.files) { setIcon(app, info, o.icon.files); changed = true; }
    if (changed) writeInfo(app, info);
  }

  /* new app icon (PNG files made on the device): written beside the binary and referenced by
     CFBundleIconFiles; CFBundleIconName is removed so iOS stops taking the icon from Assets.car */
  var ICON_BASE = 'MadarIcon';
  function setIcon(app, info, files) {
    var names = Object.keys(files).filter(function (n) { return /^MadarIcon[\w.@~-]*\.png$/.test(n); });
    if (!names.length) return;
    names.forEach(function (n) { FS().writeFile(app + '/' + n, new Uint8Array(files[n])); });
    var phone = [ICON_BASE + '60x60'], pad = [ICON_BASE + '60x60', ICON_BASE + '76x76', ICON_BASE + '83.5x83.5'];
    function prim(list, old) { var p = Object.assign({}, (old && old.CFBundlePrimaryIcon) || {}); delete p.CFBundleIconName; p.CFBundleIconFiles = list; p.UIPrerenderedIcon = false; return Object.assign({}, old || {}, { CFBundlePrimaryIcon: p }); }
    info.CFBundleIcons = prim(phone, info.CFBundleIcons);
    info['CFBundleIcons~ipad'] = prim(pad, info['CFBundleIcons~ipad']);
    info.CFBundleIconFiles = phone.slice();
    delete info.CFBundleIconFile; delete info.CFBundleIconName;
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

  /* ---------- 4. zip (unix modes kept). Files zsign did not touch are copied as their original
     compressed bytes, as Blob slices of the IPA (no inflate, no deflate, no copy); only files that
     changed are deflated. The result is a list of parts for new Blob(parts). ---------- */
  var CRC = null;
  function crc32(u8) {
    if (!CRC) { CRC = new Int32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; } }
    var crc = -1;
    for (var i = 0, l = u8.length; i < l; i++) crc = CRC[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }
  function dosTime(d) {
    return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      d: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  }
  function w16(u, o, v) { u[o] = v & 255; u[o + 1] = (v >>> 8) & 255; }
  function w32(u, o, v) { u[o] = v & 255; u[o + 1] = (v >>> 8) & 255; u[o + 2] = (v >>> 16) & 255; u[o + 3] = (v >>> 24) & 255; }
  function w64(u, o, v) { w32(u, o, v % 4294967296); w32(u, o + 4, Math.floor(v / 4294967296)); }

  function zipFolder(dir, blob, onProgress) {
    var parts = [], cds = [], off = 0, cdLen = 0, enc = new TextEncoder(), now = dosTime(new Date());
    var entries = [];
    walk(dir, function (abs, rel, d) { entries.push({ abs: abs, rel: rel, dir: d }); });
    function add(rel, method, crc, csize, usize, mode, isDir, data) {
      var name = enc.encode(rel), utf = /[^\x00-\x7f]/.test(rel) ? 0x800 : 0;
      if (off > 0xfffffffe || csize > 0xfffffffe || usize > 0xfffffffe) throw fail('toobig');
      var lh = new Uint8Array(30 + name.length);
      w32(lh, 0, 0x04034b50); w16(lh, 4, 20); w16(lh, 6, utf); w16(lh, 8, method); w16(lh, 10, now.t); w16(lh, 12, now.d);
      w32(lh, 14, crc); w32(lh, 18, csize); w32(lh, 22, usize); w16(lh, 26, name.length); w16(lh, 28, 0); lh.set(name, 30);
      var ch = new Uint8Array(46 + name.length);
      w32(ch, 0, 0x02014b50); w16(ch, 4, 0x0314); w16(ch, 6, 20); w16(ch, 8, utf); w16(ch, 10, method); w16(ch, 12, now.t); w16(ch, 14, now.d);
      w32(ch, 16, crc); w32(ch, 20, csize); w32(ch, 24, usize); w16(ch, 28, name.length);
      w32(ch, 38, ((mode << 16) | (isDir ? 0x10 : 0)) >>> 0); w32(ch, 42, off); ch.set(name, 46);
      parts.push(lh); if (csize) parts.push(blobSync && data instanceof Uint8Array && data.length > 65536 ? new Blob([data]) : data);
      cds.push(ch); cdLen += ch.length; off += lh.length + csize;
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.dir) add(e.rel + '/', 0, 0, 0, 0, 0o40755, true, null);
      else {
        var node = FS().lookupPath(e.abs).node, z = node.zent;
        if (z) {
          // untouched: original compressed bytes, straight from the IPA
          if (node.zmacho === undefined) {
            // never opened by zsign (e.g. SwiftSupport/): sniff it once so the mode matches
            var had = node.contents !== null; load(node); if (!had) node.contents = null;
          }
          var exe = node.zmacho;
          add(e.rel, z.method, z.crc, z.csize, z.usize, exe ? 0o100755 : 0o100644, false, z.mem ? z.blob || z.raw : blob.slice(z.data, z.data + z.csize));
        } else {
          load(node);
          // MEMFS may hold an Int8Array (a slice of the wasm heap): view it as bytes
          var data = bytesOf(node);
          var mode = isMachO(data) ? 0o100755 : 0o100644, comp = EMPTY, method = 0;
          if (data.length) {
            comp = fflate.deflateSync(data, { level: level(e.rel, data.length) }); method = 8;
          }
          add(e.rel, method, data.length ? crc32(data) : 0, comp.length, data.length, mode, false, comp);
          data = comp = null;
        }
        uncache(node); unpark(node); node.zent = null; node.contents = EMPTY;
        FS().unlink(e.abs);
      }
      if (onProgress && (i % 25 === 0 || i === entries.length - 1)) onProgress(i + 1, entries.length);
    }
    var n = cds.length, zip64 = n >= 0xffff || off > 0xfffffffe || cdLen > 0xfffffffe;
    for (var c = 0; c < n; c++) parts.push(cds[c]);
    cds = null;
    if (zip64) {
      var z64 = new Uint8Array(56 + 20);
      w32(z64, 0, 0x06064b50); w64(z64, 4, 44); w16(z64, 12, 0x0314); w16(z64, 14, 45);
      w64(z64, 24, n); w64(z64, 32, n); w64(z64, 40, cdLen); w64(z64, 48, off);
      w32(z64, 56, 0x07064b50); w64(z64, 64, off + cdLen); w32(z64, 72, 1);
      parts.push(z64);
    }
    var eo = new Uint8Array(22);
    w32(eo, 0, 0x06054b50); w16(eo, 8, Math.min(n, 0xffff)); w16(eo, 10, Math.min(n, 0xffff));
    w32(eo, 12, zip64 ? 0xffffffff : cdLen); w32(eo, 16, zip64 ? 0xffffffff : off);
    parts.push(eo);
    return { parts: parts, size: off + cdLen + (zip64 ? 76 : 0) + 22 };
  }

  /* ---------- main ---------- */
  async function signIpa(job, progress) {
    progress = progress || function () {};
    var ws = '/w' + Date.now().toString(36), input = ws + '/in', assets = ws + '/a';
    mkdirp(input); mkdirp(assets);
    try {
      progress('read', 0);
      var readSync = job.readSync || syncReader(job.blob);
      if (typeof root.FileReaderSync === 'function') {
        var frs = new root.FileReaderSync();
        blobSync = function (b) { return new Uint8Array(frs.readAsArrayBuffer(b)); };
      }
      await indexInto(job.blob, input, readSync, function (r, t) { progress('read', t ? r / t : 0, r); });
      progress('read', 1);
      var app = findApp(input);
      var before = readInfo(app);
      if (job.onCheck && root.MadarIpaCheck) {   // quick file check on the untouched app, before any change
        try {
          job.onCheck(root.MadarIpaCheck.check(app, before, {
            list: function (d) { try { return isDir(d) ? FS().readdir(d).filter(function (n) { return n !== '.' && n !== '..'; }) : []; } catch (e) { return []; } },
            read: function (p) { try { return exists(p) && !isDir(p) ? FS().readFile(p) : null; } catch (e) { return null; } }
          }, Plist, job.expect || null));
        } catch (e) {}
      }
      applyOptions(app, job.options || {});

      progress('sign', 0);
      var o = job.options || {};
      if (o.clone) {   // second copy beside the original: new bundle id (zsign carries it into plugins) + name
        o = Object.assign({}, o);
        var bid0 = String(before.CFBundleIdentifier || '');
        if (!o.bundleId && bid0) o.bundleId = bid0 + '.copy';
        if (!o.name) o.name = String(before.CFBundleDisplayName || before.CFBundleName || 'App').slice(0, 60) + ' 2';
      }
      FS().writeFile(assets + '/k.p12', new Uint8Array(job.p12));
      FS().writeFile(assets + '/p.mobileprovision', new Uint8Array(job.prov));
      if (o.randomBundle && !o.bundleId) {   // PPQ-style: random suffix on the bundle id (zsign carries it into plugins)
        var bid1 = String(before.CFBundleIdentifier || '');
        if (bid1) o = Object.assign({}, o, { bundleId: bid1 + '.' + Math.random().toString(36).slice(2, 8) });
      }
      var ent = '';
      if (o.entitlements) { ent = assets + '/e.plist'; FS().writeFile(ent, new Uint8Array(o.entitlements)); }
      var ret, tw = job.tweaks || [], rmOld = !!o.removeTweaks;
      if ((tw.length || rmOld) && !api.cli) throw fail('engine');
      if (api.cli) {
        var args = ['-f', '-k', assets + '/k.p12', '-m', assets + '/p.mobileprovision', '-p', job.password || ''];
        if (ent) args.push('-e', ent);
        if (o.bundleId) args.push('-b', o.bundleId);
        if (o.name) args.push('-n', o.name);
        if (o.version) args.push('-r', o.version);
        if (o.sha256Only) args.push('-2');
        var addNames = {};
        if (tw.length) {
          var T = root.MadarTweaks, rel = function (r) { return exists(app + '/' + r); };
          var ready = T.prepare(tw, rel), tdir = assets + '/t';
          mkdirp(tdir);
          ready.forEach(function (t) {
            FS().writeFile(tdir + '/' + t.name, t.data);
            args.push('-l', tdir + '/' + t.name); addNames[t.name] = 1;
          });
          if (o.weakTweaks) args.push('-w');
        }
        if (rmOld) {
          var exeName = String(readInfo(app).CFBundleExecutable || ''), exePath = app + '/' + exeName;
          if (exeName && exists(exePath)) {
            root.MadarTweaks.injected(FS().readFile(exePath)).forEach(function (x) {
              if (x.file === String(x.file).split('/').pop() && addNames[x.file]) return;   // being replaced by a new pick
              args.push('-D', x.path);
              try { rmrf(app + '/' + x.file); } catch (e) {}
            });
          }
        }
        args.push(app);
        mkdirp(ws + '/.zsign_cache'); mkdirp('/tmp');
        var cwd = FS().cwd();
        try { FS().chdir(ws); ret = runCli(args); }
        finally { try { FS().chdir(cwd); } catch (e) {} rmrf(assets); rmrf(ws + '/.zsign_cache'); }
        if (ret !== 0) throw cliError(ret);
      } else {
        try {
          ret = api.signBundle(app, '', assets + '/k.p12', assets + '/p.mobileprovision', job.password || '', ent,
            o.bundleId || '', o.version || '', o.name || '', 0, o.sha256Only ? 1 : 0, 1, 0, 0);
        } finally { rmrf(assets); }
        if (ret !== 0) throw fail(ERR[String(ret)] || 'sign', 'zsign ' + ret);
      }

      var info = readInfo(app);
      var exe = app + '/' + (info.CFBundleExecutable || '');
      if (!info.CFBundleExecutable || !exists(exe)) throw fail('bundle');
      if (!hasCMS(FS().readFile(exe))) throw fail('issuer');
      if (!exists(app + '/embedded.mobileprovision') || !exists(app + '/_CodeSignature/CodeResources')) throw fail('sign');
      var injectedNow = [];
      if (tw.length) {   // every picked tweak must be in the app and loaded by the main binary
        var loadsNow = root.MadarTweaks.injected(FS().readFile(exe)).map(function (x) { return x.path; });
        tw.forEach(function (t) {
          if (!exists(app + '/' + t.name) || loadsNow.indexOf('@executable_path/' + t.name) < 0) throw fail('tweakfail', t.name);
          if (!hasCMS(FS().readFile(app + '/' + t.name))) throw fail('tweakfail', 'unsigned ' + t.name);
          injectedNow.push(t.name);
        });
      }
      progress('sign', 1);

      progress('pack', 0);
      var zipped = zipFolder(input, job.blob, function (d, t) { progress('pack', d / t); });
      progress('pack', 1);
      return {
        parts: zipped.parts, size: zipped.size,
        meta: {
          bundleId: String(info.CFBundleIdentifier || ''),
          version: String(info.CFBundleShortVersionString || info.CFBundleVersion || ''),
          build: String(info.CFBundleVersion || ''),
          name: String(info.CFBundleDisplayName || info.CFBundleName || before.CFBundleName || 'App'),
          executable: String(info.CFBundleExecutable),
          tweaks: injectedNow
        }
      };
    } finally { try { rmrf(ws); } catch (e) {} src = null; blobSync = null; parked = []; parkedBytes = 0; cached = []; cachedBytes = 0; }
  }

  /* synchronous slice reader for a Blob/File (Web Worker only); null elsewhere */
  function syncReader(blob) {
    if (typeof root.FileReaderSync !== 'function') return null;
    var fr = new root.FileReaderSync();
    return function (a, b) { return new Uint8Array(fr.readAsArrayBuffer(blob.slice(a, b))); };
  }

  root.MadarSignCore = { init: init, signIpa: signIpa, hasCMS: hasCMS, canInject: function () { return !!(api && api.cli); }, version: function () { return api && api.version(); } };
})(typeof self !== 'undefined' ? self : globalThis);
