// Sign an IPA with the browser signer core in Node and report peak memory.
//   node scripts/sign-bench.cjs <in.ipa> <out.ipa> <cert.p12> <profile.mobileprovision> [password]
// FREEZE=1 pins the clock so two builds can be compared byte-for-byte (see verify-ipa.py).
// INPUT=mem holds the IPA in an in-memory Blob instead of a file-backed one.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const [ipa, out, p12, prov, password = ''] = process.argv.slice(2);
if (!prov) { console.error('usage: sign-bench.cjs <in.ipa> <out.ipa> <cert.p12> <profile> [password]'); process.exit(2); }
const site = path.join(__dirname, '..', 'site');
globalThis.self = globalThis; globalThis.require = require; globalThis.__dirname = __dirname;
if (process.env.FREEZE) { const T = 1764720000000; Date.now = () => T; }
for (const f of ['vendor/fflate/fflate.min.js', 'vendor/zsign/zsign-wasm.js', 'js/plist.js', 'js/sign-core.js'])
  vm.runInThisContext(fs.readFileSync(path.join(site, f), 'utf8'), { filename: f });
const hwm = () => Number(/VmHWM:\s+(\d+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1]) * 1024;
const MB = (x) => Math.round(x / 1048576);
(async () => {
  await MadarSignCore.init(path.join(site, 'vendor/zsign/zsign-wasm.wasm'));
  const base = process.memoryUsage().rss, t0 = process.hrtime.bigint(), phases = {};
  let blob = process.env.INPUT === 'mem' ? new Blob([fs.readFileSync(ipa)]) : await fs.openAsBlob(ipa);
  const fd = fs.openSync(ipa, 'r');
  const readSync = (a, b) => { const u = new Uint8Array(b - a); fs.readSync(fd, u, 0, b - a, a); return u; };
  const res = await MadarSignCore.signIpa({
    blob, readSync, p12: fs.readFileSync(p12), prov: fs.readFileSync(prov), password,
    options: process.env.OPTS ? JSON.parse(process.env.OPTS) : {}
  }, (p) => { phases[p] = Math.max(phases[p] || 0, MB(process.memoryUsage().rss)); });
  blob = null;
  const outBlob = new Blob(res.parts); res.parts = null;
  const peak = hwm(), ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const o = fs.openSync(out, 'w');
  for (let i = 0; i < outBlob.size; i += 8 << 20) fs.writeSync(o, new Uint8Array(await outBlob.slice(i, i + (8 << 20)).arrayBuffer()));
  fs.closeSync(o);
  console.log(JSON.stringify({ ipaMB: MB(fs.statSync(ipa).size), outMB: MB(outBlob.size), baseRssMB: MB(base), peakRssMB: MB(peak), rssByPhaseMB: phases, ms: Math.round(ms), meta: res.meta }));
})().catch((e) => { console.error(e.code || '', e.message); process.exit(1); });
