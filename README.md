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
- `/api/proxy` streams catalog IPAs from listed hosts only (not an open proxy).

Local: `npm i && node scripts/dev-server.mjs`
