// GET  /api/push            → { key } VAPID public key (501 when not configured)
// POST /api/push  { sub, favs: [bundle ids], lang }  → save / update this device's subscription
// DELETE /api/push { endpoint }                        → remove it
// Stores only the push endpoint + keys and the favorite app ids. No IP or user agent.
import { json, clientIp, checkOrigin, cors, rateLimit, RE } from './_lib/guard.js';
import { blobToken } from './_lib/blob.js';
import { vapid, subKey, loadSubs, saveSubs, MAX_SUBS, MAX_FAVS } from './_lib/push.js';

export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: { ...cors(o), 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS' } });
}
export async function GET(req) {
  const o = checkOrigin(req); if (!o) return json(403, { error: 'origin' });
  const v = vapid(); if (!v || !blobToken()) return json(501, { error: 'not_configured' }, cors(o));
  return json(200, { key: v.pub }, cors(o));
}
async function body(req) { try { return JSON.parse((await req.text()).slice(0, 20000)); } catch { return null; } }
const okUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:'; } catch { return false; } };

export async function POST(req) {
  const o = checkOrigin(req); if (!o) return json(403, { error: 'origin' });
  const h = cors(o);
  if (!vapid() || !blobToken()) return json(501, { error: 'not_configured' }, h);
  if (!(await rateLimit('push', clientIp(req), 30, 600))) return json(429, { error: 'rate' }, h);
  const b = await body(req), s = b && b.sub;
  if (!s || !okUrl(s.endpoint) || !s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return json(400, { error: 'input' }, h);
  const favs = (Array.isArray(b.favs) ? b.favs : []).map(String).filter((x) => RE.bundle.test(x)).slice(0, MAX_FAVS);
  try {
    const doc = await loadSubs(); doc.subs = doc.subs || {};
    doc.subs[subKey(s.endpoint)] = { sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) } }, favs, lang: b.lang === 'en' ? 'en' : 'ar', at: Date.now() };
    const ks = Object.keys(doc.subs);
    if (ks.length > MAX_SUBS) ks.sort((x, y) => doc.subs[x].at - doc.subs[y].at).slice(0, ks.length - MAX_SUBS).forEach((k) => delete doc.subs[k]);
    await saveSubs(doc);
  } catch { return json(502, { error: 'store' }, h); }
  return json(200, { ok: true }, h);
}
export async function DELETE(req) {
  const o = checkOrigin(req); if (!o) return json(403, { error: 'origin' });
  const h = cors(o);
  if (!vapid() || !blobToken()) return json(501, { error: 'not_configured' }, h);
  const b = await body(req); if (!b || !okUrl(b.endpoint)) return json(400, { error: 'input' }, h);
  try { const doc = await loadSubs(); if (doc.subs) delete doc.subs[subKey(b.endpoint)]; await saveSubs(doc); } catch { return json(502, { error: 'store' }, h); }
  return json(200, { ok: true }, h);
}
