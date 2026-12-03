// GET /api/proxy?u=<https url of a catalog IPA>
// Streams an IPA from a catalog host that does not send CORS headers, so the browser
// can sign it locally. Not an open proxy: first hop must be a catalog host, every hop
// must be public HTTPS, size is capped, callers are same-site and rate-limited.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { readFileSync } from 'node:fs';
import { json, env, clientIp, checkOrigin, cors, rateLimit } from './_lib/guard.js';

const CATALOG_HOSTS = new Set(JSON.parse(readFileSync(new URL('./_lib/catalog-hosts.json', import.meta.url), 'utf8')));
const extra = () => env('PROXY_EXTRA_HOSTS', '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

function privateIp(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:') || v.startsWith('64:ff9b');
}
async function publicHttps(u) {
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  if (isIP(u.hostname.replace(/^\[|\]$/g, ''))) return false;
  if (!u.hostname.includes('.') || /\.(local|internal|localhost)$/i.test(u.hostname)) return false;
  try {
    const addrs = await lookup(u.hostname, { all: true });
    return addrs.length > 0 && addrs.every((a) => !privateIp(a.address));
  } catch { return false; }
}

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  if (env('PROXY_ENABLED', '1') !== '1') return json(501, { error: 'disabled' }, h);
  if (!(await rateLimit('px', clientIp(req), Number(env('RATE_PROXY_PER_HOUR', 20)), 3600))) return json(429, { error: 'rate' }, h);

  const raw = new URL(req.url).searchParams.get('u') || '';
  let url;
  try { url = new URL(raw); } catch { return json(400, { error: 'url' }, h); }
  if (raw.length > 2048) return json(400, { error: 'url' }, h);
  const host = url.hostname.toLowerCase();
  if (!CATALOG_HOSTS.has(host) && !extra().includes(host)) return json(403, { error: 'host' }, h);

  const max = Number(env('MAX_IPA_BYTES', 2 * 1024 ** 3));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!(await publicHttps(url))) return json(403, { error: 'target' }, h);
      res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': 'Madar-Signer/1.0', accept: '*/*' } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location'), url);
        try { await res.body?.cancel(); } catch {}
        continue;
      }
      break;
    }
  } catch { return json(502, { error: 'upstream' }, h); }
  finally { clearTimeout(timer); }
  if (!res || res.status >= 300) return json(502, { error: 'upstream', status: res?.status || 0 }, h);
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
  return new Response(capped, { status: 200, headers });
}
