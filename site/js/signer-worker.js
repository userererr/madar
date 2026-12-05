/* Madar signer worker: fetch (direct or via proxy) or read the IPA, sign it with
   zsign (WebAssembly) using the user's certificate, return the signed IPA as a Blob.
   The certificate only exists in this worker's memory and is dropped with it. */
'use strict';
importScripts('../vendor/fflate/fflate.min.js', 'plist.js', 'ipa-check.js', 'tweaks.js', 'sign-core.js');

/* Two zsign builds: the usual one, and (only when tweaks are added or removed) Sylva Signer's
   build of zsign's command line, which can inject dylibs. Loaded on demand; one per worker. */
var ENGINES = {
  std: { js: '../vendor/zsign/zsign-wasm.js', wasm: '../vendor/zsign/zsign-wasm.wasm' },
  inject: { js: '../vendor/zsign-inject/zsign-inject.js', wasm: '../vendor/zsign-inject/zsign-inject.wasm' }
};
function loadEngine(name) {
  var e = ENGINES[name];
  importScripts(e.js);
  return MadarSignCore.init(new URL(e.wasm, self.location.href).href);
}
var MAX_BYTES = 2 * 1024 * 1024 * 1024;

function post(type, data) { self.postMessage(Object.assign({ type: type }, data || {})); }
function err(code, detail) { var e = new Error(detail || code); e.code = code; return e; }

/* ---------- download: direct if the host allows CORS, else the proxy in parallel Range chunks ---------- */
var CHUNK = 8 * 1024 * 1024, PARALLEL = 5, DIRECT_PARALLEL = 4, TRIES = 4, STALL_MS = 30000, SLOW_AFTER_MS = 2500, SLOW_RATIO = 0.3;

function proxyUrl(proxy, url, src) { return proxy + (proxy.indexOf('?') < 0 ? '?' : '&') + 'u=' + encodeURIComponent(url) + (src ? '&s=' + encodeURIComponent(src) : ''); }
function proxyErr(res) {
  if (res.status === 429) return err('rate');
  if (res.status === 413) return err('toobig');
  if (res.status === 410) return err('gone');
  return err('fetch', String(res.status));
}
function size(parts) { var n = 0; for (var i = 0; i < parts.length; i++) n += parts[i].length; return n; }
function hostOf(url) { try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; } }

function Progress(total, via) {
  this.got = 0; this.total = total; this.via = via; this.last = 0; this.t0 = Date.now();
}
Progress.prototype.add = function (n) {
  this.got += n;
  if (this.got > MAX_BYTES) throw err('toobig');
  var now = Date.now();
  if (now - this.last > 120) {
    this.last = now;
    post('progress', { phase: 'download', frac: this.total ? Math.min(1, this.got / this.total) : 0, bytes: this.got, total: this.total, via: this.via });
  }
};

/* Read a response body into parts, aborting if no bytes arrive for STALL_MS. With `want`
   (bytes this request should deliver), a request running far slower than the other lanes
   is aborted too, so the retry (resuming where it stopped) gets a fresh connection
   instead of one straggler holding up the whole file. */
async function drain(res, prog, ctrl, parts, want) {
  var reader = res.body.getReader(), timer = null, got = 0, t0 = Date.now();
  function arm() { clearTimeout(timer); timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, STALL_MS); }
  try {
    arm();
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      arm();
      parts.push(r.value); got += r.value.length;
      prog.add(r.value.length);
      if (want) {
        var now = Date.now(), el = now - t0, all = now - prog.t0;
        if (el > SLOW_AFTER_MS && all > 0 && want - got > 1048576 &&
            got / el < SLOW_RATIO * (prog.got / all) / PARALLEL) { try { ctrl.abort(); } catch (e) {} want = 0; }
      }
    }
  } finally { clearTimeout(timer); }
  return got;
}

async function single(res, total, via) {
  var prog = new Progress(Number(res.headers.get('content-length')) || total || 0, via), parts = [];
  if (prog.total > MAX_BYTES) throw err('toobig');
  await drain(res, prog, new AbortController(), parts);
  post('progress', { phase: 'download', frac: 1, bytes: prog.got, total: prog.got, via: via });
  var out = new Blob(parts);
  parts.length = 0;   // the chunks now live in the Blob only
  return out;
}

/* One byte range [a, b] through the proxy, retried (resuming from what already arrived). */
async function fetchRange(src, a, b, prog, stop, direct) {
  var parts = [], have = 0, last = null;
  for (var t = 0; t < TRIES; t++) {
    if (stop.err) throw stop.err;
    if (t) await new Promise(function (r) { setTimeout(r, 400 * t * t); });
    var ctrl = new AbortController(); stop.ctrls.add(ctrl);
    var before = have;
    try {
      var res = await fetch(src, { mode: 'cors', credentials: 'omit', signal: ctrl.signal, headers: { range: 'bytes=' + (a + have) + '-' + b } });
      if (res.status === 429 || res.status === 410 || res.status === 413) throw Object.assign(proxyErr(res), { fatal: true });
      if (res.status !== 206) { try { await res.body.cancel(); } catch (e) {} throw err('fetch', String(res.status)); }
      var crh = res.headers.get('content-range'), cr = /bytes (\d+)-(\d+)\//.exec(crh || '');
      // direct CDN hosts often don't expose Content-Range to scripts; then the byte count is the check
      if (crh || !direct) { if (!cr || Number(cr[1]) !== a + have || Number(cr[2]) !== b) { try { await res.body.cancel(); } catch (e) {} throw err('fetch', 'range'); } }
      else if (Number(res.headers.get('content-length')) && Number(res.headers.get('content-length')) !== b - a + 1 - have) { try { await res.body.cancel(); } catch (e) {} throw err('fetch', 'range'); }
      await drain(res, prog, ctrl, parts, b - a + 1 - have);
      have = size(parts);
      if (have === b - a + 1) { var out = new Blob(parts); parts.length = 0; return out; }
      throw err('fetch', 'short');
    } catch (e) {
      if (e && (e.fatal || e.code === 'toobig')) throw e;
      if (stop.err) throw stop.err;
      have = size(parts);   // bytes that did arrive are kept; the retry resumes after them
      last = e;
      if (have > before) t = Math.max(-1, t - 1); // made progress: don't burn a try
    } finally { stop.ctrls.delete(ctrl); }
  }
  throw last && last.code ? last : err('net');
}

/* Parallel Range download: `res` is the open 206 response for bytes 0..CHUNK-1. */
async function parallel(src, res, total, via, lanesN) {
  if (total > MAX_BYTES) { try { await res.body.cancel(); } catch (e) {} throw err('toobig'); }
  var direct = via === 'direct';
  var prog = new Progress(total, via), n = Math.ceil(total / CHUNK), blobs = new Array(n);
  var stop = { err: null, ctrls: new Set() };
  var e0 = Math.min(total, CHUNK) - 1;
  var first = (async function () {
    var parts = [], ctrl = new AbortController(), got = 0;
    stop.ctrls.add(ctrl);
    try { await drain(res, prog, ctrl, parts, e0 + 1); }
    catch (e) { if (stop.err) throw stop.err; if (e && e.code === 'toobig') throw e; }
    finally { stop.ctrls.delete(ctrl); }
    got = size(parts);
    if (got > e0 + 1) throw err('fetch', 'range');
    var whole = new Blob(parts);
    parts.length = 0;
    // first chunk cut short (or smaller than asked): fetch the rest of it as a range
    blobs[0] = got === e0 + 1 ? whole : new Blob([whole, await fetchRange(src, got, e0, prog, stop, direct)]);
  })();
  var next = 1;
  async function lane() {
    while (!stop.err && next < n) {
      var i = next++, a = i * CHUNK, b = Math.min(total, a + CHUNK) - 1;
      blobs[i] = await fetchRange(src, a, b, prog, stop, direct);
    }
  }
  var lanes = [first];
  for (var k = 0; k < Math.min(lanesN - 1, n - 1); k++) lanes.push(lane());
  try {
    await Promise.all(lanes.map(function (p) {
      return p.catch(function (e) { if (!stop.err) { stop.err = e; stop.ctrls.forEach(function (c) { try { c.abort(); } catch (x) {} }); } throw e; });
    }));
  } catch (e) { throw stop.err || e; }
  var out = new Blob(blobs);
  blobs.length = 0; blobs = null;   // one Blob from here on; no per-chunk copies kept
  if (out.size !== total) throw err('fetch', 'size');
  post('progress', { phase: 'download', frac: 1, bytes: total, total: total, via: via });
  return out;
}

async function viaProxy(url, proxy, hint, srcUrl) {
  var src = proxyUrl(proxy, url, srcUrl), res;
  try { res = await fetch(src, { credentials: 'omit', headers: { range: 'bytes=0-' + (CHUNK - 1) } }); }
  catch (e) { throw err('net'); }
  if (!res.ok) throw proxyErr(res);
  var m = res.status === 206 && /bytes 0-(\d+)\/(\d+)/.exec(res.headers.get('content-range') || '');
  if (res.status === 200) return single(res, hint, 'proxy');            // source ignores Range
  if (!m) {                                                               // size unknown: plain single stream
    try { await res.body.cancel(); } catch (e) {}
    try { res = await fetch(src, { credentials: 'omit' }); } catch (e) { throw err('net'); }
    if (!res.ok) throw proxyErr(res);
    return single(res, hint, 'proxy');
  }
  return parallel(src, res, Number(m[2]), 'proxy', PARALLEL);
}

/* Direct from the host (no Vercel hop) when it sends CORS. Tries a Range request first so
   big files come down in parallel lanes; falls back to one plain stream. Returns null when
   the browser may not read the host at all (no CORS). */
async function viaDirect(url, hint) {
  var res = null;
  try { res = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow', headers: { range: 'bytes=0-' + (CHUNK - 1) } }); }
  catch (e) { res = null; }
  if (res && (res.status === 404 || res.status === 410)) { try { await res.body.cancel(); } catch (e) {} throw err('gone', String(res.status)); }
  if (res && res.status === 206) {
    var m = /bytes 0-(\d+)\/(\d+)/.exec(res.headers.get('content-range') || '');
    var total = m ? Number(m[2]) : 0;
    if (total > CHUNK) return parallel(url, res, total, 'direct', DIRECT_PARALLEL);
    if (total && total <= CHUNK) return single(res, total, 'direct');
    // Content-Range not exposed to scripts: keep this first chunk, stream the rest in one request
    var len = Number(res.headers.get('content-length')) || 0;
    var head = await single(res, len, 'direct');
    if (head.size < CHUNK) return head;
    var rest;
    try { rest = await fetch(url, { mode: 'cors', credentials: 'omit', headers: { range: 'bytes=' + CHUNK + '-' } }); } catch (e) { throw err('net'); }
    if (rest.status === 416) return head;
    if (rest.status !== 206) { try { await rest.body.cancel(); } catch (e) {} throw err('fetch', 'range'); }
    var tail = await single(rest, hint ? Math.max(0, hint - CHUNK) : 0, 'direct');
    return new Blob([head, tail]);
  }
  if (res && res.ok) return single(res, hint, 'direct');
  if (res) { try { await res.body.cancel(); } catch (e) {} }
  // a Range header can trip a CORS preflight some hosts reject: one plain try before giving up
  try { res = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow' }); } catch (e) { return null; }
  if (res.status === 404 || res.status === 410) { try { await res.body.cancel(); } catch (e) {} throw err('gone', String(res.status)); }
  if (res.ok) return single(res, hint, 'direct');
  try { await res.body.cancel(); } catch (e) {}
  return null;
}

/* direct: true = host sent CORS last time, false = it did not, undefined = unknown. */
async function download(url, proxy, hint, direct, srcUrl) {
  var host = hostOf(url);
  if (direct !== false) {
    var blob = await viaDirect(url, hint);
    post('cors', { host: host, ok: !!blob });
    if (blob) return blob;
  }
  if (!proxy) throw err('cors');
  return viaProxy(url, proxy, hint, srcUrl);
}

self.onmessage = async function (ev) {
  var m = ev.data || {};
  if (m.type !== 'sign') return;
  try {
    var t0 = Date.now();
    var opt = m.options || {}, tweaks = Array.isArray(m.tweaks) ? m.tweaks : [];
    var initP = loadEngine(tweaks.length || opt.removeTweaks ? 'inject' : 'std');
    initP.catch(function () {});
    var blob = m.file || (m.url ? await download(m.url, m.proxy, m.size, m.direct, m.src) : null);
    if (!blob) throw err('noipa');
    if (blob.size > MAX_BYTES) throw err('toobig');
    await initP;
    var job = { blob: blob, p12: m.p12, prov: m.prov, password: m.password || '', options: opt, tweaks: tweaks, expect: m.expect || null, onCheck: function (r) { post('check', { r: r }); } };
    m.p12 = m.prov = m.password = m.file = m.tweaks = null; blob = null; tweaks = null;
    var res = await MadarSignCore.signIpa(job, function (phase, frac) { post('progress', { phase: phase, frac: frac }); });
    job = null;
    // parts are mostly slices of the downloaded IPA (untouched files) plus the re-signed files
    var out = new Blob(res.parts, { type: 'application/octet-stream' });
    res.parts = null;
    post('done', { blob: out, size: out.size, meta: res.meta, ms: Date.now() - t0 });
  } catch (e) {
    post('error', { code: e && e.code || 'sign', detail: String(e && e.message || e).slice(0, 200) });
  }
};
