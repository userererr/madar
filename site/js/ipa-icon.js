/* Reads the app icon straight out of a local .ipa (zip) using File.slice, so the
   whole file is never loaded. Handles Apple's CgBI-optimised PNGs. Returns a
   blob: URL or null. Needs fflate. */
(function () {
  'use strict';
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 16777216; }
  function u64(b, o) { return u32(b, o) + u32(b, o + 4) * 4294967296; }
  async function rd(f, s, n) { return new Uint8Array(await f.slice(s, s + n).arrayBuffer()); }
  var td = new TextDecoder();

  async function entries(f) {
    var tn = Math.min(f.size, 65557), tail = await rd(f, f.size - tn, tn), e = -1;
    for (var i = tn - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
    if (e < 0) return null;
    var cdN = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
    if (cdOff === 0xffffffff || cdN === 0xffff) {
      var lo = e - 20;
      if (lo >= 0 && u32(tail, lo) === 0x07064b50) {
        var z = await rd(f, u64(tail, lo + 8), 56);
        if (u32(z, 0) === 0x06064b50) { cdN = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48); }
      }
    }
    if (cdSize > 64 * 1048576) return null;
    var cd = await rd(f, cdOff, cdSize), p = 0, out = [];
    for (var k = 0; k < cdN && p + 46 <= cd.length && u32(cd, p) === 0x02014b50; k++) {
      var m = u16(cd, p + 10), cs = u32(cd, p + 20), us = u32(cd, p + 24), nl = u16(cd, p + 28), xl = u16(cd, p + 30), cl = u16(cd, p + 32), lo2 = u32(cd, p + 42);
      var name = td.decode(cd.subarray(p + 46, p + 46 + nl));
      if (cs === 0xffffffff || us === 0xffffffff || lo2 === 0xffffffff) {
        var x = p + 46 + nl, xe = x + xl;
        while (x + 4 <= xe) {
          var id = u16(cd, x), sz = u16(cd, x + 2), q = x + 4;
          if (id === 1) { if (us === 0xffffffff) { us = u64(cd, q); q += 8; } if (cs === 0xffffffff) { cs = u64(cd, q); q += 8; } if (lo2 === 0xffffffff) { lo2 = u64(cd, q); } }
          x += 4 + sz;
        }
      }
      out.push({ name: name, m: m, cs: cs, us: us, lo: lo2 });
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  async function data(f, en) {
    var h = await rd(f, en.lo, 30);
    if (u32(h, 0) !== 0x04034b50) return null;
    var raw = await rd(f, en.lo + 30 + u16(h, 26) + u16(h, 28), en.cs);
    if (en.m === 0) return raw;
    if (en.m === 8) return fflate.inflateSync(raw, { out: new Uint8Array(en.us) });
    return null;
  }

  function iconNames(plist) {
    var names = [];
    try {
      var d = (typeof MadarPlist !== 'undefined' && MadarPlist.parse) ? MadarPlist.parse(plist) : null;
      if (!d) return names;
      [d.CFBundleIcons, d['CFBundleIcons~ipad']].forEach(function (ic) {
        var p = ic && ic.CFBundlePrimaryIcon;
        if (p && Array.isArray(p.CFBundleIconFiles)) names.push.apply(names, p.CFBundleIconFiles);
        if (p && typeof p.CFBundleIconName === 'string') names.push(p.CFBundleIconName);
      });
      if (Array.isArray(d.CFBundleIconFiles)) names.push.apply(names, d.CFBundleIconFiles);
      if (typeof d.CFBundleIconFile === 'string') names.push(d.CFBundleIconFile);
    } catch (e) {}
    return names.map(function (n) { return String(n).replace(/\.png$/i, '').toLowerCase(); });
  }

  /* CgBI -> standard RGBA via canvas */
  function decodeCgBI(png) {
    var p = 8, w = 0, h = 0, ct = 6, bd = 8, il = 0, idat = [], tot = 0;
    while (p + 8 <= png.length) {
      var len = ((png[p] << 24) >>> 0) + (png[p + 1] << 16) + (png[p + 2] << 8) + png[p + 3];
      var t = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
      var c = png.subarray(p + 8, p + 8 + len);
      if (t === 'IHDR') { w = ((c[0] << 24) >>> 0) + (c[1] << 16) + (c[2] << 8) + c[3]; h = ((c[4] << 24) >>> 0) + (c[5] << 16) + (c[6] << 8) + c[7]; bd = c[8]; ct = c[9]; il = c[12]; }
      else if (t === 'IDAT') { idat.push(c); tot += c.length; }
      else if (t === 'IEND') break;
      p += 12 + len;
    }
    if (!w || !h || w > 2048 || h > 2048 || bd !== 8 || ct !== 6 || il) return null;
    var cat = new Uint8Array(tot), o = 0; idat.forEach(function (c) { cat.set(c, o); o += c.length; });
    var bpp = 4, stride = w * 4, raw = fflate.inflateSync(cat, { out: new Uint8Array((stride + 1) * h) });
    var px = new Uint8ClampedArray(stride * h), prev = new Uint8Array(stride), cur = new Uint8Array(stride);
    for (var y = 0; y < h; y++) {
      var ft = raw[y * (stride + 1)], s = y * (stride + 1) + 1;
      for (var i = 0; i < stride; i++) {
        var a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], cc = i >= bpp ? prev[i - bpp] : 0, x = raw[s + i], v;
        if (ft === 0) v = x; else if (ft === 1) v = x + a; else if (ft === 2) v = x + b; else if (ft === 3) v = x + ((a + b) >> 1);
        else { var pp = a + b - cc, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - cc); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : cc); }
        cur[i] = v & 255;
      }
      for (var j = 0; j < stride; j += 4) {
        var A = cur[j + 3], k2 = y * stride + j;
        if (A) { px[k2] = cur[j + 2] * 255 / A; px[k2 + 1] = cur[j + 1] * 255 / A; px[k2 + 2] = cur[j] * 255 / A; }
        px[k2 + 3] = A;
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    return new Promise(function (res) { cv.toBlob(function (bl) { res(bl ? URL.createObjectURL(bl) : null); }, 'image/png'); });
  }

  function isCgBI(png) { return png.length > 16 && png[12] === 0x43 && png[13] === 0x67 && png[14] === 0x42 && png[15] === 0x49; }

  async function extract(file) {
    var list = await entries(file); if (!list) return null;
    var appRe = /^Payload\/[^/]+\.app\/([^/]+)$/, plistE = null, pngs = [];
    list.forEach(function (e) {
      var m = appRe.exec(e.name); if (!m) return;
      if (m[1] === 'Info.plist') plistE = e;
      else if (/\.png$/i.test(m[1]) && e.us > 0 && e.us < 4194304) pngs.push({ e: e, base: m[1].replace(/(@[23]x)?(~ip(hone|ad))?\.png$/i, '').toLowerCase(), file: m[1] });
    });
    var names = [];
    if (plistE && plistE.us < 2097152) { var pl = await data(file, plistE); if (pl) names = iconNames(pl); }
    var cand = pngs.filter(function (p) { return names.some(function (n) { return p.base === n || p.base.indexOf(n) === 0; }); });
    if (!cand.length) cand = pngs.filter(function (p) { return /icon/i.test(p.file) && !/(settings|spotlight|small|notification)/i.test(p.file); });
    if (!cand.length) return null;
    cand.sort(function (a, b) { return b.e.us - a.e.us; });
    var png = await data(file, cand[0].e); if (!png) return null;
    if (isCgBI(png)) return decodeCgBI(png);
    return URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  }

  window.MadarIpaIcon = { extract: function (f) { return extract(f).catch(function () { return null; }); } };
})();
