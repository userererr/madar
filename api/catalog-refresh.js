// GET /api/catalog-refresh — Vercel Cron (daily, vercel.json) with "Authorization: Bearer $CRON_SECRET".
// Re-fetches the source repo.json, rebuilds the library, link-checks it (1-byte Range requests,
// never full IPA bodies), drops dead entries and publishes catalog.json + the proxy host list
// to the project's Blob store. On any failure the previously published catalog stays live.
import { json, cronAuthorized } from './_lib/guard.js';
import { blobToken, readJson, writeJson } from './_lib/blob.js';
import { fetchSource, buildCatalog, checkLinks, dropDead, pruneHealth, hostsOf } from './_lib/catalog.js';
import { notifyUpdates } from './_lib/push.js';

export async function GET(req) {
  if (!cronAuthorized(req)) return json(401, { error: 'auth' });
  if (!blobToken()) return json(501, { error: 'not_configured' });
  const q = new URL(req.url).searchParams;
  const budgetMs = Math.max(0, Math.min(Number(q.get('budget') ?? 210), 230)) * 1000;

  let src;
  try { src = await fetchSource(); }
  catch (e) { return json(502, { error: 'source', code: e.code || 'net', status: e.status || 0 }); }
  const built = buildCatalog(src);
  if (built.apps.length < 100) return json(502, { error: 'source', code: 'too_few', count: built.apps.length });

  const state = (await readJson('catalog-health.json')) || {};
  const { health, stats, ms } = await checkLinks(built.apps, state.urls || {}, { budgetMs });
  const { apps, dropped } = dropDead(built.apps, health);
  const prevCount = Number(state.count) || 0;
  const report = { source: built.apps.length, count: apps.length, dropped: dropped.length, check: stats, checkMs: ms };

  try {
    await writeJson('catalog-health.json', { v: 1, at: built.built, count: prevCount, urls: pruneHealth(health, built.apps), dropped: dropped.slice(0, 500) }, 0);
    // Guard against a broken source or a network blip wiping the library.
    if (prevCount && apps.length < prevCount * 0.6) return json(409, { error: 'shrink', prevCount, ...report });
    const prevCat = await readJson('catalog.json');   // for update alerts (versions before this refresh)
    const { details, ...index } = built;
    const keep = {}; for (const a of apps) if (details[a.id]) keep[a.id] = details[a.id];
    await writeJson('catalog.json', { ...index, count: apps.length, apps }, 300);
    await writeJson('catalog-detail.json', { v: 1, at: built.built, details: keep }, 300);
    await writeJson('catalog-hosts.json', { at: built.built, hosts: hostsOf(apps, details) }, 300);
    await writeJson('catalog-health.json', { v: 1, at: built.built, count: apps.length, urls: pruneHealth(health, built.apps), dropped: dropped.slice(0, 500) }, 0);
    // Web Push: tell devices whose favorites got a new version (best effort, never fails the refresh)
    try { if (prevCat && Array.isArray(prevCat.apps)) report.push = await notifyUpdates(prevCat.apps, apps, { budgetMs: 25000 }); } catch { report.push = { error: 1 }; }
  } catch { return json(502, { error: 'storage', ...report }); }
  return json(200, report);
}
