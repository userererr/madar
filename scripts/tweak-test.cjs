// Inject tweaks into an IPA with the browser signer core (zsign-inject engine) in Node.
//   node scripts/tweak-test.cjs <in.ipa> <out.ipa> <cert.p12> <profile> <password> [tweak.dylib|.deb ...]
// OPTS='{"removeTweaks":true}' to also remove tweaks already in the app.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const [ipa, out, p12, prov, password, ...tw] = process.argv.slice(2);
const site = path.join(__dirname, '..', 'site');
globalThis.self = globalThis; globalThis.WorkerGlobalScope = function () {}; globalThis.location = { href: 'file://' + site + '/js/signer-worker.js' };
for (const f of ['vendor/fflate/fflate.min.js', 'vendor/zsign-inject/zsign-inject.js', 'js/plist.js', 'js/tweaks.js', 'js/sign-core.js'])
  vm.runInThisContext(fs.readFileSync(path.join(site, f), 'utf8'), { filename: f });
vm.runInThisContext(fs.readFileSync(path.join(site, 'vendor/xz/xz-decompress.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(site, 'vendor/fzstd/fzstd.js'), 'utf8'));
const loaders = { xz: async () => globalThis['xz-decompress'].XzReadableStream, zstd: async () => globalThis.fzstd };
(async () => {
  await MadarSignCore.init(fs.readFileSync(path.join(site, 'vendor/zsign-inject/zsign-inject.wasm')));
  let tweaks = [];
  for (const t of tw) {
    const list = await MadarTweaks.read({ name: path.basename(t), data: new Uint8Array(fs.readFileSync(t)) }, loaders);
    console.log('picked', path.basename(t), '->', list.map((x) => x.name + (x.tweak ? '' : ' (lib)')).join(', '));
    tweaks = tweaks.concat(list);
  }
  console.log('needs', JSON.stringify(MadarTweaks.needs(tweaks)));
  const blob = await fs.openAsBlob(ipa), fd = fs.openSync(ipa, 'r');
  const readSync = (a, b) => { const u = new Uint8Array(b - a); fs.readSync(fd, u, 0, b - a, a); return u; };
  const t0 = Date.now();
  const res = await MadarSignCore.signIpa({ blob, readSync, p12: fs.readFileSync(p12), prov: fs.readFileSync(prov), password,
    tweaks: tweaks.map((t) => ({ name: t.name, data: t.data })), options: process.env.OPTS ? JSON.parse(process.env.OPTS) : {} }, () => {});
  const ob = new Blob(res.parts);
  fs.writeFileSync(out, new Uint8Array(await ob.arrayBuffer()));
  console.log(JSON.stringify({ ok: true, ms: Date.now() - t0, size: ob.size, meta: res.meta, peakMB: Math.round(Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1]) / 1024) }));
})().catch((e) => { console.error('FAIL', e.code, e.message); process.exit(1); });
