// Web Push for "a favorite app has a new version" (Home Screen PWA, iOS 16.4+).
// Subscriptions (push endpoint + the favorite app ids on that device, nothing else) live in one
// JSON doc in the project's Blob store under a path derived from the VAPID private key.
import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { env } from './guard.js';
import { readJson, writeJson } from './blob.js';

export const vapid = () => {
  const pub = env('VAPID_PUBLIC_KEY', ''), priv = env('VAPID_PRIVATE_KEY', '');
  return pub && priv ? { pub, priv, subject: env('VAPID_SUBJECT', 'mailto:hello@madar.app') } : null;
};
const docPath = () => 'push/' + createHash('sha256').update('madar-push:' + (vapid()?.priv || '')).digest('hex').slice(0, 32) + '.json';
export const subKey = (endpoint) => createHash('sha256').update(String(endpoint)).digest('base64url').slice(0, 22);
export const MAX_SUBS = 5000, MAX_FAVS = 200;

export async function loadSubs() { return (await readJson(docPath())) || { v: 1, subs: {} }; }
export async function saveSubs(doc) { return writeJson(docPath(), doc, 0); }

/** prev/next: arrays of { id, version, name, icon }. Sends one push per device listing its updated favorites. */
export async function notifyUpdates(prev, next, { budgetMs = 20000 } = {}) {
  const v = vapid(); if (!v) return { sent: 0, reason: 'no_vapid' };
  const old = new Map(prev.map((a) => [a.id, a.version]));
  const changed = new Map();
  for (const a of next) { const o = old.get(a.id); if (o && a.version && o !== a.version && a.version !== '—') changed.set(a.id, a); }
  if (!changed.size) return { sent: 0, changed: 0 };
  webpush.setVapidDetails(v.subject, v.pub, v.priv);
  const doc = await loadSubs(), t0 = Date.now();
  let sent = 0, gone = 0;
  for (const [k, s] of Object.entries(doc.subs || {})) {
    if (Date.now() - t0 > budgetMs) break;
    const hits = (s.favs || []).map((id) => changed.get(id)).filter(Boolean);
    if (!hits.length) continue;
    const ar = s.lang !== 'en', first = hits[0];
    const clean = (n) => String(n || '').replace(/\s*\(.*?\)\s*/g, ' ').trim().slice(0, 40);
    const body = hits.length === 1
      ? (ar ? `${clean(first.name)} صار ${first.version}` : `${clean(first.name)} is now ${first.version}`)
      : (ar ? `${clean(first.name)} و${hits.length - 1} من مفضلتك لها تحديث` : `${clean(first.name)} and ${hits.length - 1} more favorites updated`);
    const payload = JSON.stringify({ title: ar ? 'تحديث في مفضلتك' : 'Favorite updated', body, url: hits.length === 1 ? '/?app=' + encodeURIComponent(first.id) : '/', icon: first.icon || '', tag: 'madar-upd' });
    try { await webpush.sendNotification(s.sub, payload, { TTL: 86400, urgency: 'normal' }); sent++; }
    catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) { delete doc.subs[k]; gone++; } }
  }
  if (gone) { try { await saveSubs(doc); } catch {} }
  return { sent, gone, changed: changed.size };
}
