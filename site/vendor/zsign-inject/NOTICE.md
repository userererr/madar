# zsign-inject (WebAssembly zsign with dylib injection)

Used by Madar's signer only when the user adds tweaks (.dylib / .deb) or removes existing ones.
Signing without tweaks keeps using `../zsign/`.

Source: **Sylva Signer** by AntonP29 — https://github.com/AntonP29/SylvaSigner (MIT, see `LICENSE-SylvaSigner`),
commit `f7127d6`, files `public/wasm/zsign-mobile.js` + `public/wasm/zsign.wasm`.

Changes made for Madar (nothing else touched):
- `zsign-mobile.js` (classic Emscripten loader, usable with `importScripts`) renamed to `zsign-inject.js`;
  the wasm file name it loads changed to `zsign-inject.wasm`.
- Paired with Sylva's desktop `zsign.wasm` (2 GiB maximum heap, same objects as the mobile build),
  so the loader's `getHeapMax` was set to 2147483648 to match.

What is inside the wasm (per Sylva's THIRD_PARTY_NOTICES.md / docs/WASM_BUILD.md):
- zsign by zhlynn — https://github.com/zhlynn/zsign — commit `28a6421` with small browser patches — MIT (`LICENSE-zsign`)
- zlib / minizip (vendored in zsign) — zlib license
- OpenSSL 3.5.7 — Apache-2.0 (`LICENSE-OpenSSL`)
- Built with Emscripten 6.0.0 (MIT / NCSA)

Madar calls zsign's command line entry (`callMain`) on the unpacked app folder with
`-l <dylib>` (inject, copied to the app root and loaded from `@executable_path/<name>`) and
`-D <path>` (remove an existing load command).
