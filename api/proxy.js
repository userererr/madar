// GET /api/proxy?u=<https url of a catalog IPA>[&s=<https url of a user-added source>]
// Streams an IPA from a catalog host that does not send CORS headers, so the browser
// can sign it locally. Not an open proxy: first hop must be a catalog host, every hop
// must be public HTTPS, size is capped, callers are same-site and rate-limited.
// With s=, the IPA host is allowed only if that exact IPA URL is listed in the source JSON.
import { readFileSync } from 'node:fs';
import { json, env, clientIp, checkOrigin, cors, rateLimit } from './_lib/guard.js';
import { publicHttps, plausibleHost } from './_lib/net.js';
import { blobToken, readJson } from './_lib/blob.js';
import { fetchSourceJson, urlsIn } from './_lib/srcjson.js';

const CATALOG_HOSTS = new Set(JSON.parse(readFileSync(new URL('./_lib/catalog-hosts.json', import.meta.url), 'utf8')));
const extra = () => env('PROXY_EXTRA_HOSTS', '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

// Hosts of the latest refreshed catalog (written by /api/catalog-refresh), cached per instance.
let live = { at: 0, hosts: new Set() };
async function liveHosts() {
  if (Date.now() - live.at < 10 * 60 * 1000 || !blobToken()) return live.hosts;
  live.at = Date.now();
  const d = await readJson('catalog-hosts.json');
  if (d && Array.isArray(d.hosts)) live.hosts = new Set(d.hosts.map((h) => String(h).toLowerCase()).filter(plausibleHost).slice(0, 5000));
  return live.hosts;
}

const hops = new Map(); // first URL -> { at, to } (resolved redirect)

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  if (env('PROXY_ENABLED', '1') !== '1') return json(501, { error: 'disabled' }, h);

  const raw = new URL(req.url).searchParams.get('u') || '';
  let url;
  try { url = new URL(raw); } catch { return json(400, { error: 'url' }, h); }
  if (raw.length > 2048) return json(400, { error: 'url' }, h);
  const host = url.hostname.toLowerCase();
  if (!CATALOG_HOSTS.has(host) && !extra().includes(host) && !(await liveHosts()).has(host)) {
    const s = new URL(req.url).searchParams.get('s');
    if (!s || env('PROXY_SOURCES', '1') !== '1') return json(403, { error: 'host' }, h);
    let listed = false;
    try { const set = urlsIn(await fetchSourceJson(s)); listed = set.has(url.href) || set.has(raw); } catch {}
    if (!listed) return json(403, { error: 'host' }, h);
  }
  const range = /^bytes=\d{1,15}-\d{0,15}$/.test(req.headers.get('range') || '') ? req.headers.get('range') : null;
  // A download = one request from byte 0 (counted in 'px'). The browser then pulls the rest as
  // bounded Range chunks in parallel; those are counted separately with a higher budget.
  const rm = range && /^bytes=(\d+)-(\d*)$/.exec(range);
  const start = rm ? Number(rm[1]) : 0;
  if (start > 0) {
    const end = rm[2] === '' ? NaN : Number(rm[2]);
    if (!(end >= start) || end - start + 1 > 16 * 1024 * 1024) return json(400, { error: 'range' }, h);
    if (!(await rateLimit('pxc', clientIp(req), Number(env('RATE_PROXY_CHUNKS_PER_HOUR', 600)), 3600))) return json(429, { error: 'rate' }, h);
  } else if (!(await rateLimit('px', clientIp(req), Number(env('RATE_PROXY_PER_HOUR', 20)), 3600))) return json(429, { error: 'rate' }, h);

  const max = Number(env('MAX_IPA_BYTES', 2 * 1024 ** 3));
  // Parallel chunks of one file all hit the same redirect (GitHub release -> signed CDN URL);
  // reuse the resolved hop for a few minutes so each chunk saves a round trip.
  const first = url.href, known = hops.get(first);
  if (known && Date.now() - known.at < 4 * 60 * 1000) url = new URL(known.to);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!(await publicHttps(url))) return json(403, { error: 'target' }, h);
      res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': 'Madar-Signer/1.0', accept: '*/*', ...(range ? { range } : {}) } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location'), url);
        if (url.protocol === 'https:') { if (hops.size > 500) hops.clear(); hops.set(first, { at: Date.now(), to: url.href }); }
        try { await res.body?.cancel(); } catch {}
        continue;
      }
      break;
    }
  } catch { return json(502, { error: 'upstream' }, h); }
  finally { clearTimeout(timer); }
  if (res && (res.status === 404 || res.status === 410)) { try { await res.body?.cancel(); } catch {} return json(410, { error: 'gone', status: res.status }, h); }
  if (known && res && (res.status === 401 || res.status === 403)) hops.delete(first);
  if (!res || res.status >= 300) { try { await res?.body?.cancel(); } catch {} return json(502, { error: 'upstream', status: res?.status || 0 }, h); }
  const len = Number(res.headers.get('content-length') || 0);
  if (len > max) { try { await res.body?.cancel(); } catch {} return json(413, { error: 'size', max }, h); }

  let seen = 0;
  const capped = res.body.pipeThrough(new TransformStream({
    transform(chunk, c) {
      seen += chunk.byteLength;
      if (seen > max) { c.error(new Error('too large')); return; }
      c.enqueue(chunk);
    },
  }));
  const headers = {
    ...h,
    'content-type': 'application/octet-stream',
    'content-disposition': 'attachment',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (len && !res.headers.get('content-encoding')) headers['content-length'] = String(len);
  const partial = range && res.status === 206 && res.headers.get('content-range');
  if (partial) headers['content-range'] = res.headers.get('content-range');
  // Streamed through as it arrives (no buffering), so the browser sees progress immediately.
  return new Response(capped, { status: partial ? 206 : 200, headers });
}
