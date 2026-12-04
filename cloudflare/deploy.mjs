// Deploys cloudflare/worker.js as the "madar-ipa" Worker via the Cloudflare API (no wrangler needed).
//   CLOUDFLARE_API_TOKEN=... CF_ACCOUNT_ID=... node cloudflare/deploy.mjs [--first]
// (behind an HTTP proxy run with NODE_USE_ENV_PROXY=1)
// --first: create the Durable Object classes (migration v1) and a fresh LINK_SECRET.
// Later deploys keep the existing secret. The catalog host list is copied from api/_lib/catalog-hosts.json.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const ACCOUNT = process.env.CF_ACCOUNT_ID || 'a99e8628a90aaf86214cb60c2cbbef92';
const NAME = process.env.CF_WORKER_NAME || 'madar-ipa';
const first = process.argv.includes('--first');
const dir = new URL('.', import.meta.url);
const api = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${NAME}`;
const auth = { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` };

const bindings = [
  { type: 'durable_object_namespace', name: 'FILES', class_name: 'IpaFile' },
  { type: 'durable_object_namespace', name: 'HOSTS', class_name: 'CatalogHosts' },
  { type: 'plain_text', name: 'ALLOWED_ORIGINS', text: 'https://madar.qbb.dpdns.org,https://madar-ipa.vercel.app' },
  { type: 'plain_text', name: 'CATALOG_URL', text: 'https://madar.qbb.dpdns.org/api/catalog' },
];
if (first) bindings.push({ type: 'secret_text', name: 'LINK_SECRET', text: randomBytes(32).toString('base64url') });
const metadata = {
  main_module: 'worker.js',
  compatibility_date: '2025-06-01',
  bindings,
  ...(first ? { migrations: { new_tag: 'v1', new_sqlite_classes: ['IpaFile', 'CatalogHosts'] } } : { keep_bindings: ['secret_text'] }),
  observability: { enabled: true },
};
const fd = new FormData();
fd.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
fd.append('worker.js', new Blob([readFileSync(new URL('worker.js', dir))], { type: 'application/javascript+module' }), 'worker.js');
const hosts = 'export default ' + JSON.stringify(JSON.parse(readFileSync(new URL('../api/_lib/catalog-hosts.json', dir), 'utf8'))) + ';\n';
fd.append('hosts.js', new Blob([hosts], { type: 'application/javascript+module' }), 'hosts.js');
const r = await fetch(api, { method: 'PUT', headers: auth, body: fd });
const out = await r.json();
console.log('deploy', r.status, out.success, JSON.stringify(out.errors), out.result && out.result.etag ? 'etag ok' : '');
if (!out.success) process.exit(1);
const s = await fetch(api + '/subdomain', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true, previews_enabled: false }) });
console.log('workers.dev', s.status, (await s.json()).success);
