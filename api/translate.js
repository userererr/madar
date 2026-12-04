// GET /api/translate?to=ar|en&q=<text>
// Free, keyless translation of an app description for the details sheet.
// Upstream: Google's public web endpoint (client=gtx), MyMemory as a fallback. No API keys.
// Same-site callers only, rate-limited per IP, text capped at MAX chars, 8 s timeout,
// in-memory cache per instance + CDN cache for a week (same text → same answer).
import { json, clientIp, checkOrigin, cors, rateLimit, env } from './_lib/guard.js';
import { createHash } from 'node:crypto';

const MAX = 1800;
const LANGS = new Set(['ar', 'en']);
const cache = new Map(); // key -> { text, from }

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

async function timed(url, init = {}, ms = 8000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...init, signal: ac.signal }); } finally { clearTimeout(t); }
}

async function google(q, to) {
  const r = await timed(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: 'q=' + encodeURIComponent(q),
  });
  if (!r.ok) throw new Error('g' + r.status);
  const d = await r.json();
  const text = (d?.[0] || []).map((p) => p?.[0] || '').join('');
  if (!text) throw new Error('g-empty');
  return { text, from: typeof d?.[2] === 'string' ? d[2] : '' };
}

async function mymemory(q, to) {
  // MyMemory caps each request at ~500 chars: translate paragraph chunks in order.
  const parts = q.match(/[\s\S]{1,480}(?=\s|$)|[\s\S]{1,480}/g) || [];
  const from = /[\u0600-\u06FF]/.test(q) && to === 'en' ? 'ar' : 'en';
  let out = '';
  for (const p of parts) {
    const r = await timed(`https://api.mymemory.translated.net/get?langpair=${from}|${to}&q=${encodeURIComponent(p)}`);
    if (!r.ok) throw new Error('m' + r.status);
    const d = await r.json();
    if (Number(d?.responseStatus) !== 200 || !d?.responseData?.translatedText) throw new Error('m-bad');
    out += d.responseData.translatedText;
  }
  return { text: out, from };
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  const sp = new URL(req.url).searchParams;
  const to = sp.get('to') || '';
  const q = String(sp.get('q') || '').replace(/\r/g, '').trim();
  if (!LANGS.has(to) || !q) return json(400, { error: 'input' }, h);
  if (q.length > MAX) return json(413, { error: 'size', max: MAX }, h);
  const key = to + ':' + createHash('sha256').update(q).digest('base64url');
  let hit = cache.get(key);
  if (!hit) {
    if (!(await rateLimit('tr', clientIp(req), Number(env('RATE_TRANSLATE_PER_10MIN', 30)), 600))) return json(429, { error: 'rate' }, h);
    try { hit = await google(q, to); } catch { try { hit = await mymemory(q, to); } catch { return json(502, { error: 'upstream' }, h); } }
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    cache.set(key, hit);
  }
  return json(200, { text: hit.text, from: hit.from, to }, { ...h, 'cache-control': 'public, max-age=86400', 'cdn-cache-control': 'public, s-maxage=604800, stale-while-revalidate=86400' });
}
