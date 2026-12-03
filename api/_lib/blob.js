// Temporary storage for signed IPAs on Vercel Blob (the project's connected Blob store).
// The read-write token stays on the server; browsers only get a one-file client token.
import { head, list, del, put, get } from '@vercel/blob';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { env } from './guard.js';

export const blobToken = () => env('BLOB_READ_WRITE_TOKEN', '') || null;
export const ttlSeconds = () => Math.max(1, Math.min(Number(env('FILE_TTL_HOURS', 12)) || 12, 24)) * 3600;
export const keyFor = (id) => `tmp/${id}.ipa`;

export function clientToken({ id, size }) {
  return generateClientTokenFromReadWriteToken({
    token: blobToken(),
    pathname: keyFor(id),
    maximumSizeInBytes: size,
    allowedContentTypes: ['application/octet-stream'],
    validUntil: Date.now() + 15 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: false,
    cacheControlMaxAge: 60,
    ttlDays: 1, // platform backstop; the cleanup job deletes far sooner
  });
}

export async function blobUrl(id) {
  try {
    const h = await head(keyFor(id), { token: blobToken() });
    return h && h.url ? h.url : null;
  } catch { return null; }
}

/** Deletes every tmp/ blob uploaded more than maxAgeSec ago. Returns the count. */
export async function sweep(maxAgeSec, budgetMs = 8000) {
  const t0 = Date.now(), cutoff = Date.now() - maxAgeSec * 1000;
  let cursor, n = 0;
  do {
    const page = await list({ prefix: 'tmp/', cursor, limit: 1000, token: blobToken() });
    const old = page.blobs.filter((b) => new Date(b.uploadedAt).getTime() < cutoff).map((b) => b.url);
    if (old.length) { await del(old, { token: blobToken() }); n += old.length; }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor && Date.now() - t0 < budgetMs);
  return n;
}

// ---- small JSON documents (catalog, its link-health state, proxy host list) ----
export async function readJson(pathname) {
  try {
    const r = await get(pathname, { access: 'public', token: blobToken(), useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch { return null; }
}
export async function readStream(pathname) {
  try {
    const r = await get(pathname, { access: 'public', token: blobToken() });
    return r && r.statusCode === 200 ? r : null;
  } catch { return null; }
}
export async function writeJson(pathname, data, maxAge = 60) {
  return put(pathname, JSON.stringify(data), {
    access: 'public', token: blobToken(), contentType: 'application/json; charset=utf-8',
    addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: maxAge,
  });
}
