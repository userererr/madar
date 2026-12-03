/* Madar — tiny property-list reader/writer (binary bplist00 + XML in, XML out).
   Works in windows and workers (no DOMParser). MIT, part of Madar. */
(function (root) {
  'use strict';
  var td = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

  function parseBinary(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var n = u8.length;
    var offSize = u8[n - 26], refSize = u8[n - 25];
    var numObjects = Number(dv.getBigUint64(n - 24));
    var topObject = Number(dv.getBigUint64(n - 16));
    var tableOff = Number(dv.getBigUint64(n - 8));
    if (numObjects > 1e6) throw new Error('plist too large');
    function readUInt(pos, size) {
      var v = 0;
      for (var i = 0; i < size; i++) v = v * 256 + u8[pos + i];
      return v;
    }
    var offsets = new Array(numObjects);
    for (var i = 0; i < numObjects; i++) offsets[i] = readUInt(tableOff + i * offSize, offSize);
    var depth = 0;
    function lenAt(pos, info) {
      if (info !== 0xf) return { len: info, start: pos + 1 };
      var m = u8[pos + 1], sz = 1 << (m & 0xf);
      return { len: readUInt(pos + 2, sz), start: pos + 2 + sz };
    }
    function obj(ref) {
      if (++depth > 64) throw new Error('plist too deep');
      try {
        var pos = offsets[ref], marker = u8[pos], type = marker >> 4, info = marker & 0xf, l, out, k;
        switch (type) {
          case 0x0: return info === 8 ? false : info === 9 ? true : null;
          case 0x1: {
            var sz = 1 << info;
            if (sz === 8) return Number(dv.getBigInt64(pos + 1));
            return readUInt(pos + 1, sz);
          }
          case 0x2: return info === 2 ? dv.getFloat32(pos + 1) : dv.getFloat64(pos + 1);
          case 0x3: return { $date: new Date((dv.getFloat64(pos + 1) + 978307200) * 1000).toISOString() };
          case 0x4: l = lenAt(pos, info); return { $data: u8.slice(l.start, l.start + l.len) };
          case 0x5: l = lenAt(pos, info); { var s = ''; for (k = 0; k < l.len; k++) s += String.fromCharCode(u8[l.start + k]); return s; }
          case 0x6: l = lenAt(pos, info); { var cs = []; for (k = 0; k < l.len; k++) cs.push(dv.getUint16(l.start + k * 2)); var str = ''; for (k = 0; k < cs.length; k += 4096) str += String.fromCharCode.apply(null, cs.slice(k, k + 4096)); return str; }
          case 0x8: return readUInt(pos + 1, info + 1);
          case 0xa: case 0xc:
            l = lenAt(pos, info); out = [];
            for (k = 0; k < l.len; k++) out.push(obj(readUInt(l.start + k * refSize, refSize)));
            return out;
          case 0xd:
            l = lenAt(pos, info); out = {};
            for (k = 0; k < l.len; k++) {
              var key = obj(readUInt(l.start + k * refSize, refSize));
              out[key] = obj(readUInt(l.start + (l.len + k) * refSize, refSize));
            }
            return out;
          default: throw new Error('bplist type ' + type);
        }
      } finally { depth--; }
    }
    return obj(topObject);
  }

  function unesc(s) {
    return s.replace(/&(lt|gt|amp|quot|apos|#x[0-9a-fA-F]+|#[0-9]+);/g, function (_, e) {
      if (e === 'lt') return '<'; if (e === 'gt') return '>'; if (e === 'amp') return '&';
      if (e === 'quot') return '"'; if (e === 'apos') return "'";
      return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    });
  }
  function b64dec(s) {
    s = s.replace(/\s+/g, '');
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function b64enc(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function parseXML(text) {
    var re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z]+)(?:\s[^>]*?)?\s*(\/?)>|([^<]+)/g;
    var toks = [], m;
    while ((m = re.exec(text))) {
      if (m[2]) toks.push({ close: !!m[1], name: m[2], empty: !!m[3] });
      else if (m[4] !== undefined && m[4].trim()) toks.push({ text: m[4] });
    }
    var i = 0;
    function textUntil(name) {
      var t = '';
      while (i < toks.length && !(toks[i].close && toks[i].name === name)) { if (toks[i].text !== undefined) t += toks[i].text; i++; }
      i++; return unesc(t);
    }
    function val() {
      var t = toks[i++];
      if (!t || t.close || t.text !== undefined) throw new Error('bad plist xml');
      if (t.empty) {
        if (t.name === 'true') return true; if (t.name === 'false') return false;
        if (t.name === 'string') return ''; if (t.name === 'dict') return {}; if (t.name === 'array') return [];
        if (t.name === 'data') return { $data: new Uint8Array(0) };
        return null;
      }
      switch (t.name) {
        case 'plist': { var v = val(); while (i < toks.length && !(toks[i].close && toks[i].name === 'plist')) i++; i++; return v; }
        case 'dict': {
          var o = {};
          while (!(toks[i].close && toks[i].name === 'dict')) {
            var kt = toks[i++]; if (kt.name !== 'key') throw new Error('plist key');
            var k = kt.empty ? '' : textUntil('key');
            o[k] = val();
          }
          i++; return o;
        }
        case 'array': { var a = []; while (!(toks[i].close && toks[i].name === 'array')) a.push(val()); i++; return a; }
        case 'string': return textUntil('string');
        case 'integer': return parseInt(textUntil('integer'), 10);
        case 'real': return parseFloat(textUntil('real'));
        case 'date': return { $date: textUntil('date').trim() };
        case 'data': return { $data: b64dec(textUntil('data')) };
        case 'true': textUntil('true'); return true;
        case 'false': textUntil('false'); return false;
        default: throw new Error('plist tag ' + t.name);
      }
    }
    return val();
  }

  function parse(u8) {
    if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
    if (u8.length > 8 && String.fromCharCode.apply(null, u8.subarray(0, 8)) === 'bplist00') return parseBinary(u8);
    return parseXML(td ? td.decode(u8) : String.fromCharCode.apply(null, u8));
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function toXML(v) {
    var out = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0">'];
    function w(x, ind) {
      var p = new Array(ind + 1).join('\t');
      if (x === true) out.push(p + '<true/>');
      else if (x === false) out.push(p + '<false/>');
      else if (typeof x === 'number') out.push(p + (Number.isInteger(x) ? '<integer>' + x + '</integer>' : '<real>' + x + '</real>'));
      else if (typeof x === 'string') out.push(p + '<string>' + esc(x) + '</string>');
      else if (Array.isArray(x)) { out.push(p + '<array>'); x.forEach(function (y) { w(y, ind + 1); }); out.push(p + '</array>'); }
      else if (x && x.$date) out.push(p + '<date>' + esc(String(x.$date).replace(/\.\d{3}Z$/, 'Z')) + '</date>');
      else if (x && x.$data) out.push(p + '<data>' + b64enc(x.$data) + '</data>');
      else if (x && typeof x === 'object') {
        out.push(p + '<dict>');
        Object.keys(x).forEach(function (k) { out.push(p + '\t<key>' + esc(k) + '</key>'); w(x[k], ind + 1); });
        out.push(p + '</dict>');
      } else out.push(p + '<string></string>');
    }
    w(v, 0); out.push('</plist>', '');
    return out.join('\n');
  }

  /* Provisioning profiles are CMS-wrapped XML plists: pull the plist out without a CMS parser. */
  function parseProfile(u8) {
    if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
    var s = '', start = -1, end = -1;
    for (var i = 0; i < u8.length - 6; i++) {
      if (start < 0 && u8[i] === 0x3c && u8[i + 1] === 0x3f && u8[i + 2] === 0x78 && u8[i + 3] === 0x6d && u8[i + 4] === 0x6c) start = i;
      if (start >= 0 && u8[i] === 0x3c && u8[i + 1] === 0x2f && u8[i + 2] === 0x70 && u8[i + 3] === 0x6c && u8[i + 4] === 0x69 && u8[i + 5] === 0x73 && u8[i + 6] === 0x74) { end = i + 8; break; }
    }
    if (start < 0 || end < 0) throw new Error('not a provisioning profile');
    return parseXML(td ? td.decode(u8.subarray(start, end)) : String.fromCharCode.apply(null, u8.subarray(start, end)));
  }

  root.MadarPlist = { parse: parse, toXML: toXML, parseProfile: parseProfile };
})(typeof self !== 'undefined' ? self : globalThis);
