// GET /api/catalog — the latest published library (catalog.json in Blob), CDN-cached.
// 404 when nothing is published yet; the site then falls back to the bundled catalog-data.js.
import { json } from './_lib/guard.js';
import { blobToken, readStream } from './_lib/blob.js';

export async function GET() {
  if (!blobToken()) return json(404, { error: 'none' });
  const r = await readStream('catalog.json');
  if (!r) return json(404, { error: 'none' });
  return new Response(r.stream, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
      'cdn-cache-control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}
