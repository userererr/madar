// Shared request guards: origin check, CORS, rate limit, JSON helpers, signed links.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const env = (k, d) => (process.env[k] ?? d);

export function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra },
  });
}

export function clientIp(req) {
  const h = req.headers;
  return (h.get('x-vercel-forwarded-for') || h.get('x-forwarded-for') || h.get('x-real-ip') || 'unknown').split(',')[0].trim().slice(0, 64);
}

function allowedOrigins(req) {
  const list = env('ALLOWED_ORIGINS', '').split(',').map((s) => s.trim()).filter(Boolean);
  try { list.push(new URL(req.url).origin); } catch {}
  return list;
}

/** Same-site browser requests only (plus origins listed in ALLOWED_ORIGINS). */
export function checkOrigin(req) {
  const origin = req.headers.get('origin');
  const site = req.headers.get('sec-fetch-site');
  if (origin && origin !== 'null') return allowedOrigins(req).includes(origin) ? origin : false;
  if (site && site !== 'same-origin' && site !== 'none') return false;
  return true;
}

export function cors(origin) {
  return typeof origin === 'string'
    ? { 'access-control-allow-origin': origin, vary: 'Origin', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' }
    : {};
}

// ---- rate limit: Upstash Redis REST if configured, else best-effort in-memory (per instance) ----
const mem = new Map();
export async function rateLimit(name, ip, limit, windowSec) {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const key = `rl:${name}:${ip}:${bucket}`;
  const url = env('UPSTASH_REDIS_REST_URL'), token = env('UPSTASH_REDIS_REST_TOKEN');
  if (url && token) {
    try {
      const r = await fetch(url.replace(/\/+$/, '') + '/pipeline', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify([['INCR', key], ['EXPIRE', key, String(windowSec + 5)]]),
      });
      const out = await r.json();
      return Number(out?.[0]?.result || 0) <= limit;
    } catch { /* fall through to memory */ }
  }
  if (mem.size > 5000) for (const k of mem.keys()) { if (!k.endsWith(':' + bucket)) mem.delete(k); }
  const n = (mem.get(key) || 0) + 1; mem.set(key, n);
  return n <= limit;
}

// ---- signed install links ----
export function linkSecret() {
  const s = env('SIGN_LINK_SECRET', '');
  return s.length >= 32 ? s : null;
}
export function signParams(params, secret) {
  const base = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return createHmac('sha256', secret).update(base).digest('base64url');
}
export function verifyParams(params, sig, secret) {
  const want = Buffer.from(signParams(params, secret));
  const got = Buffer.from(String(sig || ''));
  return want.length === got.length && timingSafeEqual(want, got);
}

export const RE = {
  id: /^[A-Za-z0-9_-]{22}$/,
  bundle: /^[A-Za-z0-9.-]{1,155}$/,
  version: /^[0-9A-Za-z.+-]{1,32}$/,
};
export const cleanTitle = (s) => String(s || 'App').replace(/[\u0000-\u001f\u007f<>&"']/g, '').trim().slice(0, 64) || 'App';

/** Vercel Cron sends "Authorization: Bearer $CRON_SECRET". */
export function cronAuthorized(req) {
  const secret = env('CRON_SECRET', '');
  const got = Buffer.from(req.headers.get('authorization') || '');
  const want = Buffer.from('Bearer ' + secret);
  return secret.length >= 16 && got.length === want.length && timingSafeEqual(got, want);
}
