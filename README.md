# مَدار — Madar

IPA library (`site/index.html`) and an in-browser IPA signer (`site/signing.html`).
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

Local: `npm i && node scripts/dev-server.mjs`
