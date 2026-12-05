# مَدار — Madar

IPA library (`site/index.html`), app sources (`sources.html`), an in-browser IPA signer (`signing.html`),
news (`news.html`) and settings (`settings.html`). Pages are generated from one shell by
`python3 scripts/build-pages.py` (edit the script, not the HTML). UI strings (AR/EN) live in `site/js/boot.js`.
Signing runs entirely in the browser (zsign → WebAssembly); certificates never leave the device.

## Deploy (Vercel Hobby)
- Static site from `site/`, functions in `api/`.
- Connect a **public** Vercel Blob store to the project (adds `BLOB_READ_WRITE_TOKEN`). It now holds only the catalog JSON.
- Env: `SIGN_LINK_SECRET` (≥32 chars), `CRON_SECRET` (≥16 chars). Optional settings in `.env.example`.
- **IPA bytes never pass through Vercel.** Downloads, temp storage and installs run on a Cloudflare Worker
  (`cloudflare/worker.js`, free plan, no card): `https://madar-ipa.getd7app.workers.dev` (`files` in `site/js/config.js`).
  - `/proxy?u=` streams catalog IPAs (Range aware, listed hosts / live catalog hosts / `s=` source only; not an open proxy).
  - `/upload` reserves one temp file and returns 8 MiB part URLs + an HMAC-signed install link; the browser PUTs the parts.
  - Files live in a SQLite Durable Object per file (5 GB free storage) and delete themselves with an alarm 12 h after upload.
  - `/manifest` + `/f/<id>/<exp>/<sig>/app.ipa` serve the OTA manifest and the IPA (HTTPS, Range, Content-Length).
  - Deploy: `CLOUDFLARE_API_TOKEN=... node cloudflare/deploy.mjs` (`--first` only once: creates the DO classes + `LINK_SECRET`).
- `/api/proxy` and `/api/upload` are stubs answering `410 moved`. `/api/manifest` + `/api/cleanup` only serve/sweep
  install links minted before the move (Blob); both can go once those have expired.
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

## Tweaks (dylib injection)

The signing page has an optional **Tweaks** step: pick one or more `.dylib` or `.deb` files
(every `.dylib` inside a `.deb` is taken; `data.tar.gz`, `.xz`, `.zst` and plain `.tar` are
supported) and, optionally, **remove tweaks already in the app**. Everything happens on the
device (`site/js/tweaks.js`, `site/js/sign-core.js`); no tweak or IPA bytes go to Vercel.

- Injected files go to the app root and are loaded from `@executable_path/<name>`.
- Dependencies between the picked files, and on a substrate (ElleKit / CydiaSubstrate /
  libsubstrate), are re-pointed to `@loader_path/<name>` so they resolve inside the app. Add
  ElleKit (its `.deb` or `libellekit.dylib`) when a tweak needs it; the page warns.
- Signing without tweaks still uses `site/vendor/zsign/`. Only tweak jobs load
  `site/vendor/zsign-inject/`.
- Tests: `node scripts/tweak-test.cjs in.ipa out.ipa cert.p12 profile.mobileprovision pass a.dylib b.deb`,
  then `python3 scripts/verify-tweaks.py out.ipa a.dylib ...` (needs `pip install macholib`) and
  `python3 scripts/verify-ipa.py out.ipa`.

## Third-party code

- **Sylva Signer** by AntonP29 (MIT) — https://github.com/AntonP29/SylvaSigner — the WebAssembly
  build of zsign with dylib injection in `site/vendor/zsign-inject/` (see its `NOTICE.md` and
  license files: Sylva Signer MIT, zsign MIT, OpenSSL Apache-2.0).
- **zsign** by zhlynn (MIT) — https://github.com/zhlynn/zsign.
- **xz-decompress** (MIT; xz-embedded public domain) in `site/vendor/xz/` and **fzstd** (MIT) in
  `site/vendor/fzstd/`, loaded only to unpack `.deb` files.
