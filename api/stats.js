// Anonymous download counter for the "Most downloaded" row.
// POST /api/stats  {"id":"<bundle id>"}  → +1 for that app (on an Install / Download IPA tap)
// GET  /api/stats                         → { top: [{ id, n }] } top 10 by real count
// Stores ONLY app id → count. No IP, user agent, cookie or timestamp is stored. The per-IP rate
// limit key is a salted hash that expires with its 10-minute window.
// Storage: Upstash Redis sorted set when configured (atomic), else a small JSON doc in Vercel Blob
// (read-modify-write: concurrent taps can rarely lose an increment; fine for a popularity row).
import { createHash } from 'node:crypto';
import { json, clientIp, checkOrigin, cors, rateLimit, env, RE } from './_lib/guard.js';
import { readJson, writeJson, blobToken } from './_lib/blob.js';

const DOC = 'stats/downloads.json', ZKEY = 'madar:dl', MAX_IDS = 5000;
const redis = () => { const u = env('UPSTASH_REDIS_REST_URL'), t = env('UPSTASH_REDIS_REST_TOKEN'); return u && t ? { u: u.replace(/\/+$/, ''), t } : null; };
async function rcmd(r, cmds) {
  const res = await fetch(r.u + '/pipeline', { method: 'POST', headers: { authorization: `Bearer ${r.t}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!res.ok) throw new Error('redis ' + res.status);
  return res.json();
}

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  let top = [];
  try {
    const r = redis();
    if (r) {
      const out = await rcmd(r, [['ZREVRANGE', ZKEY, '0', '9', 'WITHSCORES']]);
      const a = out?.[0]?.result || [];
      for (let i = 0; i < a.length; i += 2) top.push({ id: a[i], n: Number(a[i + 1]) });
    } else if (blobToken()) {
      const d = (await readJson(DOC)) || {};
      top = Object.entries(d.c || {}).map(([id, n]) => ({ id, n: Number(n) })).sort((x, y) => y.n - x.n).slice(0, 10);
    }
  } catch { top = []; }
  top = top.filter((x) => x.n > 0 && RE.bundle.test(x.id));
  return json(200, { top }, { ...h, 'cache-control': 'public, max-age=60', 'cdn-cache-control': 'public, s-maxage=300, stale-while-revalidate=600' });
}

export async function POST(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  let id = '';
  try { const b = JSON.parse((await req.text()).slice(0, 400)); id = String(b.id || ''); } catch {}
  if (!RE.bundle.test(id)) return json(400, { error: 'input' }, h);
  const who = createHash('sha256').update(env('STATS_SALT', 'madar') + clientIp(req)).digest('base64url').slice(0, 16);
  if (!(await rateLimit('dl', who, 20, 600))) return new Response(null, { status: 204, headers: h });
  try {
    const r = redis();
    if (r) await rcmd(r, [['ZINCRBY', ZKEY, '1', id]]);
    else if (blobToken()) {
      const d = (await readJson(DOC)) || { c: {} };
      d.c = d.c || {};
      d.c[id] = (Number(d.c[id]) || 0) + 1;
      const ids = Object.keys(d.c);
      if (ids.length > MAX_IDS) ids.sort((x, y) => d.c[x] - d.c[y]).slice(0, ids.length - MAX_IDS).forEach((k) => delete d.c[k]);
      await writeJson(DOC, d, 60);
    } else return new Response(null, { status: 204, headers: h });
  } catch { return json(502, { error: 'store' }, h); }
  return new Response(null, { status: 204, headers: h });
}
