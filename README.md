# مَدار — Madar

IPA library (`site/index.html`), app sources (`sources.html`), an in-browser IPA signer (`signing.html`),
news (`news.html`) and settings (`settings.html`). Pages are generated from one shell by
`python3 scripts/build-pages.py` (edit the script, not the HTML). UI strings (AR/EN) live in `site/js/boot.js`.
Signing runs entirely in the browser (zsign → WebAssembly); certificates never leave the device.

## Deploy (Vercel Hobby)
- Static site from `site/`, functions in `api/`.
- Connect a **public** Vercel Blob store to the project (adds `BLOB_READ_WRITE_TOKEN`).
- Env: `SIGN_LINK_SECRET` (≥32 chars), `CRON_SECRET` (≥16 chars). Optional settings in `.env.example`.
- `/api/upload` mints a one-file Blob client token + an HMAC-signed install link;
  the browser uploads the signed IPA directly to Blob.
- `/api/manifest` serves the OTA manifest for valid, unexpired links only.
- `/api/cleanup` (Vercel Cron, every 6 h) deletes temporary IPAs older than `FILE_TTL_HOURS` (12 h),
  so no file lives longer than 24 h.
- `/api/proxy` streams catalog IPAs from listed hosts only (not an open proxy); upstream 404/410 → `410 gone`.
- `/api/catalog-refresh` (Vercel Cron, daily 02:30 UTC) re-fetches `fastsign.dev/repo.json`, rebuilds the library,
  link-checks it with 1-byte Range requests (never full IPAs), drops dead entries (404/410, insecure redirects,
  or 3 failed daily checks) and publishes `catalog.json` + the proxy host list to Blob.
  `/api/catalog` serves it (CDN-cached); the site falls back to the bundled `site/catalog-data.js`.
- Functions run in `fra1` (next to the Blob store; closest Hobby region to the Gulf).
- Rebuild the bundled fallback: `node scripts/build-catalog.mjs [--src repo.json] [--health h.json]`.

- `/api/catalog?d=NN` serves one of 32 per-app detail shards (about, other builds) from `catalog-detail.json`;
  the site falls back to `site/data/detail/NN.json`.
- `/api/source?u=` reads a user-added source JSON when its host sends no CORS (JSON only, https, public hosts, 8 MB, 12 s).
  `/api/proxy?u=&s=` streams an IPA from a non-catalog host only if that exact URL is listed in source `s`.
- `/api/news` builds headlines from public RSS feeds (9to5Mac, MacRumors, AppleInsider, iDownloadBlog), CDN-cached 1 h.

Local: `npm i && node scripts/dev-server.mjs`
