/* Madar signer worker: fetch (direct or via proxy) or read the IPA, sign it with
   zsign (WebAssembly) using the user's certificate, return the signed IPA as a Blob.
   The certificate only exists in this worker's memory and is dropped with it. */
'use strict';
importScripts('../vendor/fflate/fflate.min.js', '../vendor/zsign/zsign-wasm.js', 'plist.js', 'sign-core.js');

var WASM_URL = new URL('../vendor/zsign/zsign-wasm.wasm', self.location.href).href;
var MAX_BYTES = 2 * 1024 * 1024 * 1024;

function post(type, data) { self.postMessage(Object.assign({ type: type }, data || {})); }
function err(code, detail) { var e = new Error(detail || code); e.code = code; return e; }

async function download(url, proxy, hint) {
  var res = null, via = 'direct';
  try {
    res = await fetch(url, { mode: 'cors', credentials: 'omit', redirect: 'follow' });
    if (res.status === 404 || res.status === 410) throw err('gone', String(res.status));
    if (!res.ok) res = null;
  } catch (e) { if (e && e.code === 'gone') throw e; res = null; }
  if (!res && proxy) {
    via = 'proxy';
    try { res = await fetch(proxy + (proxy.indexOf('?') < 0 ? '?' : '&') + 'u=' + encodeURIComponent(url), { credentials: 'omit' }); }
    catch (e) { throw err('net'); }
    if (res.status === 429) throw err('rate');
    if (res.status === 413) throw err('toobig');
    if (res.status === 410) throw err('gone');
    if (!res.ok) throw err('fetch', String(res.status));
  }
  if (!res) throw err('cors');
  var total = Number(res.headers.get('content-length')) || Number(hint) || 0;
  if (total > MAX_BYTES) throw err('toobig');
  var reader = res.body.getReader(), parts = [], got = 0, last = 0;
  for (;;) {
    var r = await reader.read();
    if (r.done) break;
    parts.push(r.value); got += r.value.length;
    if (got > MAX_BYTES) throw err('toobig');
    var now = Date.now();
    if (now - last > 120) { last = now; post('progress', { phase: 'download', frac: total ? Math.min(1, got / total) : 0, bytes: got, total: total, via: via }); }
  }
  post('progress', { phase: 'download', frac: 1, bytes: got, total: got, via: via });
  return new Blob(parts);
}

self.onmessage = async function (ev) {
  var m = ev.data || {};
  if (m.type !== 'sign') return;
  try {
    var t0 = Date.now();
    var initP = MadarSignCore.init(WASM_URL);
    var blob = m.file || (m.url ? await download(m.url, m.proxy, m.size) : null);
    if (!blob) throw err('noipa');
    if (blob.size > MAX_BYTES) throw err('toobig');
    await initP;
    var res = await MadarSignCore.signIpa({
      blob: blob, p12: m.p12, prov: m.prov, password: m.password || '', options: m.options || {}
    }, function (phase, frac) { post('progress', { phase: phase, frac: frac }); });
    m.p12 = m.prov = m.password = null;
    var out = new Blob(res.parts, { type: 'application/octet-stream' });
    post('done', { blob: out, size: out.size, meta: res.meta, ms: Date.now() - t0 });
  } catch (e) {
    post('error', { code: e && e.code || 'sign', detail: String(e && e.message || e).slice(0, 200) });
  }
};
