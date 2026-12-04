// Fetches a user-added app source (AltStore / ESign / Scarlet / Feather repo JSON) safely:
// HTTPS only, public hosts only (DNS checked on every hop), 8 MB cap, 12 s timeout,
// JSON only. Cached per instance for 10 minutes. Used by /api/source and /api/proxy.
import { publicHttps } from './net.js';

export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const cache = new Map(); // url -> { at, data }

export async function fetchSourceJson(raw) {
  let url;
  try { url = new URL(raw); } catch { throw Object.assign(new Error('url'), { code: 'url' }); }
  if (url.protocol !== 'https:' || raw.length > 2048) throw Object.assign(new Error('url'), { code: 'url' });
  const key = url.href, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    let res;
    for (let hop = 0; hop < 5; hop++) {
      if (!(await publicHttps(url))) throw Object.assign(new Error('target'), { code: 'target' });
      res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': 'AltStore/2.0 (Madar source reader)', accept: 'application/json' } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { try { await res.body?.cancel(); } catch {} url = new URL(res.headers.get('location'), url); continue; }
      break;
    }
    if (!res || !res.ok) throw Object.assign(new Error('http'), { code: 'http', status: res?.status || 0 });
    if (Number(res.headers.get('content-length') || 0) > MAX_SOURCE_BYTES) throw Object.assign(new Error('size'), { code: 'size' });
    const reader = res.body.getReader(); const parts = []; let n = 0;
    for (;;) {
      const r = await reader.read(); if (r.done) break;
      n += r.value.byteLength;
      if (n > MAX_SOURCE_BYTES) { ctrl.abort(); throw Object.assign(new Error('size'), { code: 'size' }); }
      parts.push(r.value);
    }
    let data;
    try { data = JSON.parse(Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/, '')); } catch { throw Object.assign(new Error('json'), { code: 'json' }); }
    if (!data || typeof data !== 'object') throw Object.assign(new Error('json'), { code: 'json' });
    if (cache.size > 50) cache.clear();
    cache.set(key, { at: Date.now(), data });
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw Object.assign(new Error('timeout'), { code: 'timeout' });
    throw e;
  } finally { clearTimeout(timer); }
}

/** Every https URL string anywhere in the source (used to check an IPA link is really listed). */
export function urlsIn(data, out = new Set(), depth = 0) {
  if (depth > 8 || out.size > 50000) return out;
  if (typeof data === 'string') { if (/^https:\/\//i.test(data)) out.add(data); }
  else if (Array.isArray(data)) for (const x of data) urlsIn(x, out, depth + 1);
  else if (data && typeof data === 'object') for (const v of Object.values(data)) urlsIn(v, out, depth + 1);
  return out;
}
