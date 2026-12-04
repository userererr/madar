// GET /api/source?u=<https url of a repo JSON>
// Reads a user-added app source for the browser when the source host sends no CORS headers.
// Returns the JSON only (re-serialized), never anything else. Same-site callers, rate-limited,
// HTTPS + public hosts only, 8 MB cap, 12 s timeout, CDN-cached for 10 minutes.
import { json, clientIp, checkOrigin, cors, rateLimit, env } from './_lib/guard.js';
import { fetchSourceJson } from './_lib/srcjson.js';

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  if (!(await rateLimit('src', clientIp(req), Number(env('RATE_SOURCE_PER_HOUR', 120)), 3600))) return json(429, { error: 'rate' }, h);
  const raw = new URL(req.url).searchParams.get('u') || '';
  try {
    const data = await fetchSourceJson(raw);
    return json(200, data, { ...h, 'cache-control': 'public, max-age=300', 'cdn-cache-control': 'public, s-maxage=600, stale-while-revalidate=3600' });
  } catch (e) {
    const code = e.code || 'net';
    return json(code === 'url' || code === 'target' ? 400 : code === 'size' ? 413 : 502, { error: code }, h);
  }
}
