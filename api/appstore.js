// GET /api/appstore?id=<bundle id>&name=<app name>   → screenshots for the app sheet
// GET /api/appstore?appid=<numeric App Store id>&cc=<country> → name, bundle id, icon of a pasted App Store link
//   (metadata only: nothing is ever downloaded or converted from the App Store)
// Real App Store screenshots for an app sheet, from Apple's free public iTunes Lookup API.
// 1) lookup by exact bundle id; 2) only if that finds nothing, a search by name that is accepted
// only when the App Store title matches the cleaned name exactly (case-insensitive) AND the
// bundle id shares its vendor prefix. Nothing is invented: no match → { shots: [] }.
// Returns up to 4 iPhone screenshots as { t: small thumb url, f: full-size url, w, h }.
// Same-site only, rate-limited, cached in memory and on the CDN for a day.
import { json, clientIp, checkOrigin, cors, rateLimit, env, RE } from './_lib/guard.js';

const cache = new Map();
export function OPTIONS(req) {
  const o = checkOrigin(req);
  return new Response(null, { status: o ? 204 : 403, headers: cors(o) });
}
async function get(url) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 7000);
  try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok) throw new Error('http ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
const clean = (s) => String(s || '').replace(/\(.*?\)|\[.*?\]|\b(v?\d+(\.\d+)+)\b|\b(ipa|cracked|premium|plus|mod(ded)?|tweaked|unlocked|patched|not patched|ipavault|tubevault)\b|[-–:|+]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const vendor = (b) => String(b || '').split('.').slice(0, 2).join('.').toLowerCase();
// mzstatic image urls end in "<w>x<h>bb.<ext>"; rewrite the size for a thumb and a full image
function sized(u, w) { return /\/\d+x\d+bb\.(jpg|png|webp)$/.test(u) ? u.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, `/${w}x0w.webp`) : u; }
function shape(r) {
  const list = (r.screenshotUrls && r.screenshotUrls.length ? r.screenshotUrls : r.ipadScreenshotUrls || []).slice(0, 4);
  return list.filter((u) => /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(u)).map((u) => {
    const m = /\/(\d+)x(\d+)bb\.\w+$/.exec(u);
    return { t: sized(u, 300), f: sized(u, 1290), w: m ? +m[1] : 392, h: m ? +m[2] : 696 };
  });
}

export async function GET(req) {
  const origin = checkOrigin(req);
  if (!origin) return json(403, { error: 'origin' });
  const h = cors(origin);
  const sp = new URL(req.url).searchParams;
  if (sp.has('appid')) return byAppId(req, sp, h);
  const id = sp.get('id') || '', name = clean(sp.get('name')).slice(0, 80);
  if (!RE.bundle.test(id)) return json(400, { error: 'input' }, h);
  const key = id + '|' + name;
  let out = cache.get(key);
  if (!out) {
    if (!(await rateLimit('as', clientIp(req), Number(env('RATE_APPSTORE_PER_10MIN', 60)), 600))) return json(429, { error: 'rate' }, h);
    try {
      let r = (await get(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(id)}&country=us&entity=software`)).results?.[0];
      let via = 'bundle';
      if (!r && name.length >= 3) {
        const res = (await get(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&country=us&entity=software&limit=10`)).results || [];
        r = res.find((x) => clean(x.trackName) === name && vendor(x.bundleId) === vendor(id));
        via = 'name';
      }
      out = r ? { shots: shape(r), via, trackId: r.trackId } : { shots: [] };
    } catch { return json(502, { error: 'upstream', shots: [] }, h); }
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    cache.set(key, out);
  }
  return json(200, out, { ...h, 'cache-control': 'public, max-age=86400', 'cdn-cache-control': 'public, s-maxage=86400, stale-while-revalidate=604800' });
}

async function byAppId(req, sp, h) {
  const appid = sp.get('appid') || '', cc = (sp.get('cc') || 'us').toLowerCase();
  if (!/^\d{5,12}$/.test(appid) || !/^[a-z]{2}$/.test(cc)) return json(400, { error: 'input' }, h);
  const key = 'app:' + appid + ':' + cc;
  let out = cache.get(key);
  if (!out) {
    if (!(await rateLimit('as', clientIp(req), Number(env('RATE_APPSTORE_PER_10MIN', 60)), 600))) return json(429, { error: 'rate' }, h);
    try {
      let r = (await get(`https://itunes.apple.com/lookup?id=${appid}&country=${cc}&entity=software`)).results?.[0];
      if (!r && cc !== 'us') r = (await get(`https://itunes.apple.com/lookup?id=${appid}&country=us&entity=software`)).results?.[0];
      const icon = r && [r.artworkUrl512, r.artworkUrl100, r.artworkUrl60].find((u) => /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(u || ''));
      const url = r && /^https:\/\/apps\.apple\.com\//.test(r.trackViewUrl || '') ? r.trackViewUrl.split('?')[0] : `https://apps.apple.com/${cc}/app/id${appid}`;
      out = r ? { app: { id: r.trackId, name: String(r.trackName || '').slice(0, 120), bundleId: String(r.bundleId || ''), developer: String(r.artistName || '').slice(0, 80), icon: icon ? sized(icon, 256).replace(/\/256x0w\.webp$/, '/256x256bb.png') : '', url } } : { app: null, url };
    } catch { return json(502, { error: 'upstream' }, h); }
    if (cache.size > 2000) cache.delete(cache.keys().next().value);
    cache.set(key, out);
  }
  return json(200, out, { ...h, 'cache-control': 'public, max-age=86400', 'cdn-cache-control': 'public, s-maxage=86400, stale-while-revalidate=604800' });
}
