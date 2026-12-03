// GET /api/cleanup — called by Vercel Cron (vercel.json) with "Authorization: Bearer $CRON_SECRET".
// Deletes temporary IPAs older than FILE_TTL_HOURS so no file outlives its install link.
import { blobToken, ttlSeconds, sweep } from './_lib/blob.js';
import { json, env } from './_lib/guard.js';
import { timingSafeEqual } from 'node:crypto';

export async function GET(req) {
  const secret = env('CRON_SECRET', '');
  const got = Buffer.from(req.headers.get('authorization') || '');
  const want = Buffer.from('Bearer ' + secret);
  if (secret.length < 16 || got.length !== want.length || !timingSafeEqual(got, want)) return json(401, { error: 'auth' });
  if (!blobToken()) return json(501, { error: 'not_configured' });
  try { return json(200, { deleted: await sweep(ttlSeconds(), 50000) }); }
  catch { return json(502, { error: 'storage' }); }
}
