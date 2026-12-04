// Catalog refresh: fetch the source repo.json (AltStore format), rebuild the library in
// the shape the site expects, link-check entries cheaply (1-byte Range GET, no bodies),
// and drop dead ones. Used by /api/catalog-refresh (cron) and scripts/build-catalog.mjs.
import { readFileSync } from 'node:fs';
import { publicHttps, plausibleHost } from './net.js';

export const SOURCE_URL = 'https://fastsign.dev/repo.json';
// fastsign.dev sits behind Cloudflare; generic/curl agents get a 403 challenge page.
const SOURCE_UA = 'AltStore/2.0 (Madar catalog refresh)';
const CHECK_UA = 'Madar-Signer/1.0';

const CATS = JSON.parse(readFileSync(new URL('./catalog-categories.json', import.meta.url), 'utf8'));
const CAT_OF = new Map();
for (const [cat, bundles] of Object.entries(CATS)) for (const b of bundles) CAT_OF.set(b.toLowerCase(), cat);
const GUESS = [
  ['الألعاب', /\b(game|games|gaming|emulat|emu\b|clash|craft|puzzle|racing|shooter|rpg|minecraft|roblox|pokemon|nes|snes|gba|psp|ppsspp|dolphin|retroarch)\b/i],
  ['موسيقى', /\b(music|spotify|soundcloud|radio|podcast|audio|lyrics)\b/i],
  ['صور وفيديو', /\b(photo|camera|cam\b|video|editor|filter|vsco|lightroom|capcut)\b/i],
  ['تواصل', /\b(chat|messenger|whatsapp|telegram|discord|social|instagram|twitter|tiktok|snapchat|reddit|facebook)\b/i],
  ['ترفيه', /\b(youtube|twitch|netflix|stream|anime|movie|tv\b|iptv|manga|comic)\b/i],
  ['صحة ولياقة', /\b(fitness|workout|health|sleep|yoga|diet|meditat)\b/i],
  ['تعليم', /\b(learn|language|study|school|dictionary|quiz)\b/i],
  ['سفر وملاحة', /\b(map|maps|travel|flight|navigation|gps|weather)\b/i],
  ['إنتاجية', /\b(note|notes|todo|calendar|pdf|office|planner|scanner|task)\b/i],
  ['أدوات', /\b(vpn|tool|utility|file|files|manager|keyboard|widget|clean|backup)\b/i],
];
function category(bundle, name, desc) {
  const known = CAT_OF.get(String(bundle).toLowerCase());
  if (known) return known;
  const text = `${name} ${bundle} ${String(desc).slice(0, 200)}`;
  for (const [cat, re] of GUESS) if (re.test(text)) return cat;
  return 'أخرى';
}

const httpsUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' && plausibleHost(u.hostname) ? u.href : ''; } catch { return ''; } };
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const isTv = (a) => /tvos only/i.test(a.name || '') || /(^|\.)tvos(\.|$)/i.test(a.bundleIdentifier || '');

export async function fetchSource(url = SOURCE_URL, { timeoutMs = 60000, maxBytes = 120 * 1024 * 1024 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': SOURCE_UA, accept: 'application/json' } });
    if (!res.ok) throw Object.assign(new Error('source ' + res.status), { code: 'source_http', status: res.status });
    const reader = res.body.getReader(); const parts = []; let n = 0;
    for (;;) { const r = await reader.read(); if (r.done) break; n += r.value.byteLength; if (n > maxBytes) { ctrl.abort(); throw Object.assign(new Error('source too large'), { code: 'source_size' }); } parts.push(r.value); }
    const text = Buffer.concat(parts).toString('utf8');
    let data;
    try { data = JSON.parse(text); } catch { throw Object.assign(new Error('source not json'), { code: 'source_json' }); }
    if (!data || !Array.isArray(data.apps)) throw Object.assign(new Error('source shape'), { code: 'source_shape' });
    return data;
  } finally { clearTimeout(timer); }
}

const vparts = (v) => String(v || '').split(/[^0-9]+/).filter(Boolean).slice(0, 6).map(Number);
function vcmp(a, b) {
  const x = vparts(a), y = vparts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
// Newest build per bundle: release date, then version, then when the source listed it. Ties keep the first.
function newer(a, b) {
  const d = String(a.versionDate || '').localeCompare(String(b.versionDate || ''));
  if (d) return d > 0;
  const v = vcmp(a.version, b.version);
  if (v) return v > 0;
  return String(a.fullDate || '') > String(b.fullDate || '');
}

const fullDesc = (s) => {
  let t = String(s || '').replace(/Get pinged when any of your tweaks update[\s\S]*$/i, '');
  t = t.replace(/https?:\/\/\S+/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > 3000) { t = t.slice(0, 3000); const i = t.lastIndexOf(' '); if (i > 2800) t = t.slice(0, i); t += '…'; }
  return t;
};
const shotsOf = (a) => {
  const raw = [].concat(a.screenshotURLs || [], a.screenshots && !Array.isArray(a.screenshots) ? [].concat(a.screenshots.iphone || [], a.screenshots.ipad || []) : a.screenshots || []);
  const out = [];
  for (const x of raw) { const u = httpsUrl(typeof x === 'string' ? x : x && (x.imageURL || x.url)); if (u && !out.includes(u)) out.push(u); if (out.length >= 8) break; }
  return out;
};
const versOf = (a) => (Array.isArray(a.versions) ? a.versions : []).slice(0, 8).map((v) => ({
  v: str(v.version, 40), date: str(v.date, 10), size: Math.max(0, Math.floor(Number(v.size) || 0)), notes: str(v.localizedDescription, 300),
})).filter((v) => v.v);

/** Detail shard of a bundle id (stable, 32 shards). */
export const SHARDS = 32;
export function shardOf(id) {
  let h = 0x811c9dc5; const s = String(id).toLowerCase();
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h % SHARDS;
}

/** One entry per bundle id (newest build wins), tvOS-only builds removed.
    Returns the list index (apps) and per-app details (full description, screenshots,
    version history, other builds of the same bundle id in the source). */
export function buildCatalog(src, sourceUrl = SOURCE_URL) {
  const best = new Map(); const order = []; const all = new Map();
  for (const a of src.apps) {
    if (!a || typeof a !== 'object' || isTv(a)) continue;
    const bundle = str(a.bundleIdentifier || a.bundleID, 155);
    const url = httpsUrl(a.downloadURL);
    if (!bundle || !url) continue;
    const key = bundle.toLowerCase();
    const prev = best.get(key);
    if (!prev) { best.set(key, a); order.push(key); all.set(key, [a]); }
    else { all.get(key).push(a); if (newer(a, prev)) best.set(key, a); }
  }
  const details = {};
  const apps = order.map((key) => {
    const a = best.get(key);
    const bundle = str(a.bundleIdentifier || a.bundleID, 155);
    const name = str(a.name, 120) || bundle;
    const d = { desc: fullDesc(a.localizedDescription), sub: str(a.subtitle, 120) };
    const shots = shotsOf(a); if (shots.length) d.shots = shots;
    const vers = versOf(a); if (vers.length > 1) d.vers = vers;
    const others = all.get(key).filter((b) => b !== a).sort((x, y) => (newer(x, y) ? -1 : 1)).slice(0, 6)
      .map((b) => ({ name: str(b.name, 120), v: str(b.version, 40), date: str(b.versionDate, 10), size: Math.max(0, Math.floor(Number(b.size) || 0)), dev: str(b.developerName, 80), url: httpsUrl(b.downloadURL), icon: httpsUrl(b.iconURL || b.icon) }))
      .filter((b) => b.url && b.url !== httpsUrl(a.downloadURL));
    if (others.length) d.builds = others;
    if (d.sub && d.desc.startsWith(d.sub)) d.sub = '';
    details[bundle] = d;
    return {
      id: bundle,
      name,
      category: category(bundle, name, a.localizedDescription),
      version: str(a.version, 40) || '—',
      minOS: str(a.minOSVersion, 16),
      developer: str(a.developerName, 80),
      icon: httpsUrl(a.iconURL || a.icon),
      url: httpsUrl(a.downloadURL),
      bundle,
      date: str(a.versionDate, 10),
      size: Math.max(0, Math.floor(Number(a.size) || 0)),
    };
  });
  return { source: sourceUrl, built: new Date().toISOString(), apps, details };
}

/** Splits details into SHARDS objects keyed by shard number. */
export function shardDetails(details, keep) {
  const out = Array.from({ length: SHARDS }, () => ({}));
  for (const [id, d] of Object.entries(details)) if (!keep || keep.has(id)) out[shardOf(id)][id] = d;
  return out;
}

export function hostsOf(apps, details) {
  const s = new Set();
  const add = (u) => { try { const h = new URL(u).hostname.toLowerCase(); if (plausibleHost(h)) s.add(h); } catch {} };
  for (const a of apps) { add(a.url); const d = details && details[a.id]; if (d && d.builds) d.builds.forEach((b) => add(b.url)); }
  return [...s].sort();
}

// ---------- link check ----------
// Result per URL: ok (200/206/416), dead (404/410), unk (401/403/429/anti-bot: says nothing
// about the file), soft (timeout, network, 5xx, unsafe redirect).
async function probe(url, dns, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let u = new URL(url);
    for (let hop = 0; hop < 6; hop++) {
      // A redirect off HTTPS (e.g. a lapsed domain parked on http) can never be fetched by the signer.
      if (hop > 0 && u.protocol !== 'https:') return { s: 'dead', c: 'insecure' };
      if (!(await publicHttps(u, dns))) return { s: 'soft', c: 'target' };
      const res = await fetch(u, { method: 'GET', redirect: 'manual', signal: ctrl.signal, headers: { 'user-agent': CHECK_UA, accept: '*/*', range: 'bytes=0-0' } });
      try { await res.body?.cancel(); } catch {}
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { u = new URL(res.headers.get('location'), u); continue; }
      const c = res.status;
      if (c === 200 || c === 206 || c === 416) return { s: 'ok', c };
      if (c === 404 || c === 410) return { s: 'dead', c };
      if (c === 401 || c === 403 || c === 429 || c === 451 || res.headers.get('cf-mitigated')) return { s: 'unk', c };
      if (c >= 500) return { s: 'soft', c };
      return { s: 'unk', c };
    }
    return { s: 'soft', c: 'hops' };
  } catch { return { s: 'soft', c: 'net' }; }
  finally { clearTimeout(timer); }
}

/**
 * health: { [url]: { s, c, f, t } } from the previous run (f = consecutive soft failures, t = epoch sec).
 * Checks never-seen and stalest URLs first, until budgetMs runs out. Returns { health, stats }.
 */
export async function checkLinks(apps, health = {}, { budgetMs = 200000, concurrency = 32, perHost = 6, timeoutMs = 8000, now = Date.now() } = {}) {
  const t0 = Date.now(), dns = new Map();
  const urls = [...new Set(apps.map((a) => a.url))];
  const prio = (u) => { const h = health[u]; return !h ? -2 : h.s === 'dead' || h.s === 'soft' ? -1 : h.t || 0; };
  urls.sort((a, b) => prio(a) - prio(b));
  const next = {}; for (const u of urls) if (health[u]) next[u] = { ...health[u] };
  const active = new Map(), hostSoft = new Map(), hostDone = new Map(), softNow = [];
  const stats = { checked: 0, ok: 0, dead: 0, soft: 0, unk: 0, skipped: 0 };
  let i = 0;
  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
  async function worker() {
    for (;;) {
      if (Date.now() - t0 > budgetMs) return;
      // pick the next URL whose host is under its concurrency cap
      let k = -1;
      for (let j = i; j < Math.min(urls.length, i + 400); j++) {
        if (urls[j] && (active.get(hostOf(urls[j])) || 0) < perHost) { k = j; break; }
      }
      if (k < 0) { if (i >= urls.length) return; await new Promise((r) => setTimeout(r, 25)); while (i < urls.length && !urls[i]) i++; continue; }
      const u = urls[k]; urls[k] = null; while (i < urls.length && !urls[i]) i++;
      const h = hostOf(u);
      active.set(h, (active.get(h) || 0) + 1);
      const r = await probe(u, dns, timeoutMs);
      active.set(h, active.get(h) - 1);
      const prev = next[u] || { f: 0 };
      next[u] = { s: r.s, c: r.c, f: r.s === 'soft' ? (prev.f || 0) + 1 : r.s === 'ok' ? 0 : (prev.f || 0), t: Math.floor(now / 1000) };
      stats.checked++; stats[r.s]++;
      hostDone.set(h, (hostDone.get(h) || 0) + 1);
      if (r.s === 'soft') { hostSoft.set(h, (hostSoft.get(h) || 0) + 1); softNow.push([u, h, prev.f || 0]); }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  stats.skipped = urls.filter(Boolean).length;
  // A host failing across the board is an outage or a block on us, not dead files: don't count it.
  for (const [u, h, f] of softNow) {
    const s = hostSoft.get(h) || 0, d = hostDone.get(h) || 1;
    if (s >= 10 && s / d > 0.5) next[u].f = f;
  }
  return { health: next, stats, ms: Date.now() - t0 };
}

export const SOFT_LIMIT = 3; // consecutive failed daily checks before an entry is dropped

/** Keeps entries not known dead. Returns { apps, dropped: [{bundle,url,why}] }. */
export function dropDead(apps, health) {
  const keep = [], dropped = [];
  for (const a of apps) {
    const h = health[a.url];
    if (h && h.s === 'dead') dropped.push({ bundle: a.bundle, url: a.url, why: h.c });
    else if (h && (h.f || 0) >= SOFT_LIMIT) dropped.push({ bundle: a.bundle, url: a.url, why: 'fail' + h.f });
    else keep.push(a);
  }
  return { apps: keep, dropped };
}

/** Removes health records for URLs no longer in the source (keeps the blob small). */
export function pruneHealth(health, apps) {
  const live = new Set(apps.map((a) => a.url)); const out = {};
  for (const [u, h] of Object.entries(health)) if (live.has(u)) out[u] = h;
  return out;
}
