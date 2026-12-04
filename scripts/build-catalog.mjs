// Rebuilds the bundled fallback catalog (site/catalog-data.js) and the static proxy host list
// with the same code the daily cron uses.
//   node scripts/build-catalog.mjs [--src repo.json] [--no-check] [--health health.json]
// With BLOB_READ_WRITE_TOKEN in the environment and --publish, also publishes to Blob.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fetchSource, buildCatalog, checkLinks, dropDead, pruneHealth, hostsOf, shardDetails, SOURCE_URL } from '../api/_lib/catalog.js';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const has = (k) => process.argv.includes(k);
const root = new URL('../', import.meta.url);

const src = arg('--src') ? JSON.parse(readFileSync(arg('--src'), 'utf8')) : await fetchSource();
const built = buildCatalog(src, SOURCE_URL);
const hpath = arg('--health');
const prev = hpath && existsSync(hpath) ? JSON.parse(readFileSync(hpath, 'utf8')) : {};
let health = prev.urls || {}, stats = null;
if (!has('--no-check')) {
  const r = await checkLinks(built.apps, health, { budgetMs: Number(arg('--budget') || 900) * 1000, concurrency: 48, perHost: 8 });
  health = r.health; stats = { ...r.stats, ms: r.ms };
}
const { apps, dropped } = dropDead(built.apps, health);
const { details, ...index } = built;
const catalog = { ...index, count: apps.length, apps };
const hosts = hostsOf(apps, details);
// per-app details (about, screenshots, versions, other builds), loaded on demand by the app sheet
const shards = shardDetails(details, new Set(apps.map((a) => a.id)));
mkdirSync(new URL('site/data/detail/', root), { recursive: true });
shards.forEach((sh, i) => writeFileSync(new URL(`site/data/detail/${String(i).padStart(2, '0')}.json`, root), JSON.stringify(sh)));
if (hpath) writeFileSync(hpath, JSON.stringify({ v: 1, at: built.built, count: apps.length, urls: pruneHealth(health, built.apps), dropped }));
writeFileSync(new URL('site/catalog-data.js', root), 'window.MADAR_CATALOG = ' + JSON.stringify(catalog) + ';\n');
const staticHosts = new Set(JSON.parse(readFileSync(new URL('api/_lib/catalog-hosts.json', root), 'utf8')));
hosts.forEach((h) => staticHosts.add(h));
writeFileSync(new URL('api/_lib/catalog-hosts.json', root), JSON.stringify([...staticHosts].sort(), null, 1) + '\n');

if (has('--publish')) {
  const { writeJson } = await import('../api/_lib/blob.js');
  await writeJson('catalog.json', catalog, 300);
  const keep = {}; for (const a of apps) if (details[a.id]) keep[a.id] = details[a.id];
  await writeJson('catalog-detail.json', { v: 1, at: built.built, details: keep }, 300);
  await writeJson('catalog-hosts.json', { at: built.built, hosts }, 300);
  await writeJson('catalog-health.json', { v: 1, at: built.built, count: apps.length, urls: pruneHealth(health, built.apps), dropped: dropped.slice(0, 500) }, 0);
}
console.log(JSON.stringify({ source: built.apps.length, count: apps.length, dropped: dropped.length, check: stats, hosts: hosts.length }));
