// GET /api/catalog — the latest published library (catalog.json in Blob), CDN-cached.
// GET /api/catalog?d=NN — one shard (00–31) of per-app details (about, screenshots, versions,
// other builds), cut from catalog-detail.json. 404 when nothing is published yet; the site then
// falls back to the bundled catalog-data.js / data/detail/NN.json.
import { json } from './_lib/guard.js';
import { blobToken, readStream, readJson } from './_lib/blob.js';
import { shardOf, SHARDS } from './_lib/catalog.js';

let cache = { at: 0, shards: null };
export function resetDetailCache() { cache = { at: 0, shards: null }; }
async function shards() {
  if (cache.shards && Date.now() - cache.at < 15 * 60 * 1000) return cache.shards;
  const d = await readJson('catalog-detail.json');
  if (!d || !d.details) return null;
  const out = Array.from({ length: SHARDS }, () => ({}));
  for (const [id, v] of Object.entries(d.details)) out[shardOf(id)][id] = v;
  cache = { at: Date.now(), shards: out };
  return out;
}
const CDN = { 'cache-control': 'public, max-age=300', 'cdn-cache-control': 'public, s-maxage=1800, stale-while-revalidate=86400' };

export async function GET(req) {
  if (!blobToken()) return json(404, { error: 'none' });
  const d = new URL(req.url).searchParams.get('d');
  if (d !== null) {
    if (!/^\d{2}$/.test(d) || Number(d) >= SHARDS) return json(400, { error: 'shard' });
    const s = await shards().catch(() => null);
    if (!s) return json(404, { error: 'none' });
    return json(200, s[Number(d)], CDN);
  }
  const r = await readStream('catalog.json');
  if (!r) return json(404, { error: 'none' });
  return new Response(r.stream, {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CDN, 'x-content-type-options': 'nosniff' },
  });
}
