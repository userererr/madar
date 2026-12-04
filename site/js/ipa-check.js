/* Madar quick file check (on device, nothing uploaded): reads the unpacked app in zsign's FS
   before signing. Reports the real name / bundle id / version, a mismatch with the catalog
   entry, added tweaks (injected dylibs), unusual entitlements and App Store encryption.
   A quick heuristic, not an antivirus. Pure functions over a small fs adapter. */
(function (root) {
  'use strict';
  var td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  function be32(u, o) { return ((u[o] << 24) >>> 0) + (u[o + 1] << 16) + (u[o + 2] << 8) + u[o + 3]; }
  function le32(u, o) { return (u[o] | (u[o + 1] << 8) | (u[o + 2] << 16)) + u[o + 3] * 16777216; }
  var TWEAK_FW = /^(cydiasubstrate|substrate|substitute|ellekit|libhooker|orion|cephei|altlist|rocketbootstrap)$/i;
  var ODD_ENT = /^(com\.apple\.private\.|platform-application$|task_for_pid-allow$|run-unsigned-code$|dynamic-codesigning$|com\.apple\.rootless|com\.apple\.springboard|com\.apple\.system-task-ports|com\.apple\.security\.no-sandbox$|com\.apple\.backboardd|com\.apple\.frontboard)/;

  /* one arm64 (or the first) slice of a Mach-O file */
  function slice(u) {
    if (u.length < 32) return null;
    var m = be32(u, 0);
    if (m === 0xcafebabe || m === 0xcafebabf) {
      var n = be32(u, 4), w = m === 0xcafebabf ? 32 : 20, pick = null;
      for (var i = 0; i < n && i < 16; i++) {
        var o = 8 + i * w, cpu = be32(u, o), off = m === 0xcafebabf ? be32(u, o + 12) : be32(u, o + 8);
        if (!pick || cpu === 0x0100000c) pick = off;
      }
      return pick != null ? u.subarray(pick) : null;
    }
    var lm = le32(u, 0);
    return lm === 0xfeedfacf || lm === 0xfeedface ? u : null;
  }
  function macho(u) {
    var s = slice(u); if (!s) return null;
    var is64 = le32(s, 0) === 0xfeedfacf, ncmds = le32(s, 16), p = is64 ? 32 : 28, out = { dylibs: [], cryptid: 0, ents: null };
    for (var i = 0; i < ncmds && p + 8 <= s.length; i++) {
      var cmd = le32(s, p), sz = le32(s, p + 4); if (sz < 8) break;
      if (cmd === 0xc || cmd === 0x80000018 || cmd === 0x8000001f || cmd === 0x80000023) {
        var no = le32(s, p + 8), e = p + no; while (e < p + sz && s[e]) e++;
        out.dylibs.push(td ? td.decode(s.subarray(p + no, e)) : '');
      } else if (cmd === 0x21 || cmd === 0x2c) {
        out.cryptid = Math.max(out.cryptid, le32(s, p + 16));
      } else if (cmd === 0x1d) {
        var cso = le32(s, p + 8), csz = le32(s, p + 12), cs = s.subarray(cso, cso + csz);
        if (cs.length > 12 && be32(cs, 0) === 0xfade0cc0) {
          var cnt = be32(cs, 8);
          for (var k = 0; k < cnt && k < 32; k++) {
            var bo = be32(cs, 16 + k * 8 + 4);
            if (be32(cs, bo) === 0xfade7171) { out.ents = cs.subarray(bo + 8, bo + be32(cs, bo + 4)); break; }
          }
        }
      }
      p += sz;
    }
    return out;
  }
  function base(p) { return String(p).split('/').pop(); }

  /** fsx: { list(dir) -> names, isDir(path), read(path) -> Uint8Array|null }; plist: MadarPlist; expect: {id, name} */
  function check(app, info, fsx, plist, expect) {
    var r = { name: String(info.CFBundleDisplayName || info.CFBundleName || ''), bundleId: String(info.CFBundleIdentifier || ''), version: String(info.CFBundleShortVersionString || info.CFBundleVersion || ''), tweaks: [], ents: [], encrypted: false, mismatch: '' };
    var seen = {};
    function addTweak(n) { n = base(n).replace(/\.(dylib|framework)$/i, ''); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; r.tweaks.push(n); } }
    // loose dylibs shipped inside the app (Swift runtime libs are normal)
    [app, app + '/Frameworks'].forEach(function (d) {
      (fsx.list(d) || []).forEach(function (n) { if (/\.dylib$/i.test(n) && !/^libswift/i.test(n)) addTweak(n); else if (/\.framework$/i.test(n) && TWEAK_FW.test(n.replace(/\.framework$/i, ''))) addTweak(n); });
    });
    var exe = info.CFBundleExecutable ? app + '/' + info.CFBundleExecutable : '';
    var bin = exe ? fsx.read(exe) : null, mo = bin ? macho(bin) : null;
    if (mo) {
      mo.dylibs.forEach(function (d) {
        if (/^\/(usr\/lib|System)\//.test(d)) return;
        if (/libswift[^/]*\.dylib$/i.test(d)) return;
        if (/^\/Library\/(MobileSubstrate|Frameworks\/CydiaSubstrate)/.test(d) || /\.dylib$/i.test(d)) addTweak(d);
        else if (/\.framework\//.test(d) && TWEAK_FW.test(base(d))) addTweak(d);
      });
      r.encrypted = mo.cryptid > 0;
      var ent = null; try { ent = mo.ents && mo.ents.length ? plist.parse(mo.ents) : null; } catch (e) {}
      if (ent) Object.keys(ent).forEach(function (k) { if (ODD_ENT.test(k)) r.ents.push(k); });
    }
    var prov = fsx.read(app + '/embedded.mobileprovision');
    if (prov) { try { var pe = plist.parseProfile(prov).Entitlements || {}; Object.keys(pe).forEach(function (k) { if (ODD_ENT.test(k) && r.ents.indexOf(k) < 0) r.ents.push(k); }); } catch (e) {} }
    if (expect && expect.id && r.bundleId) {
      var a = String(expect.id).toLowerCase(), b = r.bundleId.toLowerCase();
      if (a !== b && b.indexOf(a + '.') !== 0 && a.indexOf(b + '.') !== 0) r.mismatch = String(expect.name || expect.id);
    }
    r.tweaks = r.tweaks.slice(0, 12); r.ents = r.ents.slice(0, 8);
    r.level = r.encrypted || r.mismatch || r.ents.length ? 'warn' : 'ok';
    return r;
  }

  var api = { check: check, macho: macho };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MadarIpaCheck = api;
})(typeof self !== 'undefined' ? self : this);
