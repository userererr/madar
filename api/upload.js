// POST /api/upload  {size, bundleId, version, name}
// -> { blob: {pathname, token, multipart}, installUrl, manifestUrl, expiresAt }
// Mints a Vercel Blob client token for ONE signed IPA (fixed pathname, size cap, 15 min)
// and a signed, expiring itms-services install link. Never sees the certificate.
import { randomBytes } from 'node:crypto';
import { blobToken, clientToken, ttlSeconds, sweep } from './_lib/blob.js';
import { json, env, clientIp, checkOrigin, cors, rateLimit, linkSecret, signParams, RE, cleanTitle } from './_lib/guard.js';

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

export async function POST(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  const secret = linkSecret();
  if (!blobToken() || !secret) return json(501, { error: 'not_configured' }, h);
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json(415, { error: 'type' }, h);
  if (!(await rateLimit('up', clientIp(req), Number(env('RATE_UPLOADS_PER_HOUR', 12)), 3600))) return json(429, { error: 'rate' }, h);

  let body;
  try {
    const text = await req.text();
    if (text.length > 2048) return json(413, { error: 'body' }, h);
    body = JSON.parse(text);
  } catch { return json(400, { error: 'json' }, h); }

  const max = Number(env('MAX_IPA_BYTES', 1024 ** 3));
  const size = Number(body?.size);
  if (!Number.isSafeInteger(size) || size < 1024 || size > max) return json(413, { error: 'size', max }, h);
  const bundleId = String(body.bundleId || ''), version = String(body.version || '1.0');
  if (!RE.bundle.test(bundleId) || !RE.version.test(version)) return json(400, { error: 'meta' }, h);
  const title = cleanTitle(body.name);

  // Opportunistic cleanup of expired files (the cron job is the guaranteed path).
  try { await Promise.race([sweep(ttlSeconds(), 2000), new Promise((r) => setTimeout(r, 2500))]); } catch {}

  const now = Math.floor(Date.now() / 1000), exp = now + ttlSeconds();
  const id = randomBytes(16).toString('base64url');
  let token;
  try { token = await clientToken({ id, size }); } catch { return json(502, { error: 'storage' }, h); }

  const params = { k: id, e: String(exp), b: bundleId, v: version, t: title };
  const s = signParams(params, secret);
  const base = (env('PUBLIC_BASE_URL', '') || new URL(req.url).origin).replace(/\/+$/, '');
  const manifestUrl = `${base}/api/manifest?` + new URLSearchParams({ ...params, s }).toString();
  return json(200, {
    blob: { pathname: `tmp/${id}.ipa`, token, multipart: size > 64 * 1024 * 1024 },
    manifestUrl,
    installUrl: 'itms-services://?action=download-manifest&url=' + encodeURIComponent(manifestUrl),
    expiresAt: exp * 1000,
  }, h);
}
