// GET /api/news — iOS / sideloading / signing / jailbreak headlines from public RSS feeds.
// Each item: title, source, date, image, link (the original article), topic, top.
// Nothing is written or invented: if every feed fails the list is empty.
// CDN-cached for an hour (stale-while-revalidate a day), so feeds are hit rarely.
import { json } from './_lib/guard.js';

const FEEDS = [
  { src: '9to5Mac', url: 'https://9to5mac.com/feed/' },
  { src: '9to5Mac', url: 'https://9to5mac.com/guides/sideloading/feed/', topic: 'sideload' },
  { src: 'MacRumors', url: 'https://www.macrumors.com/macrumors.xml' },
  { src: 'AppleInsider', url: 'https://appleinsider.com/rss/news/' },
  { src: 'iDownloadBlog', url: 'https://www.idownloadblog.com/feed/' },
  { src: 'iDownloadBlog', url: 'https://www.idownloadblog.com/category/jailbreak/feed/', topic: 'jailbreak' },
  { src: 'iDownloadBlog', url: 'https://www.idownloadblog.com/tag/altstore/feed/', topic: 'sideload' },
];
const RX = {
  signing: /certificate|code[- ]sign|\bsigning\b|stops signing|no longer signing|revok|provisioning profile|developer account|enterprise cert|testflight|notariz|downgrade/i,
  jailbreak: /\bjailbr[eo]a?k|\btweaks?\b|dopamine|palera1n|checkm8|trollstore|sileo|cydia|rootless|unc0ver|kernel exploit/i,
  sideload: /side-?load|altstore|sidestore|third-party app (?:store|marketplace)|alternative app (?:store|marketplace)|app marketplace|web distribution|epic games store|\bDMA\b|digital markets act/i,
  ios: /\biOS \d+(?:\.\d+)*|\biPadOS\b/i,
};
// an iOS story only when it is about a release, update, beta or fix
const IOS_NEWS = /\b(update|updates|beta|released?|release candidate|now available|out now|security|fix(es|ed)?|patch|features)\b/i;
const WEIGHT = { jailbreak: 3, sideload: 3, signing: 3, ios: 1 };
const MAX_AGE = { jailbreak: 540, sideload: 540, signing: 540, ios: 45 }; // days

const ent = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e]));
const tag = (x, t) => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(x); return m ? ent(m[1]).trim() : ''; };
const https = (u) => { try { const v = new URL(ent(u).trim()); return v.protocol === 'https:' ? v.href : ''; } catch { return ''; } };

function imageOf(x) {
  const m = /<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i.exec(x) || /<enclosure[^>]+url="([^"]+)"[^>]*type="image/i.exec(x) ||
    /<img[^>]+src=["']([^"']+)["']/i.exec(ent(x));
  return m ? https(m[1]) : '';
}

function parse(xml, feed) {
  const out = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const x = m[0];
    const title = tag(x, 'title').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 220);
    const link = https(tag(x, 'link').split('?utm_')[0]);
    const date = new Date(tag(x, 'pubDate') || tag(x, 'dc:date'));
    if (!title || !link || !isFinite(date)) continue;
    const cats = [...x.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map((c) => ent(c[1])).join(' ');
    const text = `${title} ${cats} ${tag(x, 'description').replace(/<[^>]+>/g, ' ').slice(0, 400)}`;
    let topic = null, best = 0;
    for (const [k, re] of Object.entries(RX)) {
      const hit = k === 'ios' ? re.test(title) && IOS_NEWS.test(title) : re.test(k === 'signing' ? title : text);
      if (hit && WEIGHT[k] > best) { topic = k; best = WEIGHT[k]; }
    }
    if (feed.topic && topic !== 'signing') topic = feed.topic;
    if (!topic) continue;
    out.push({ title, link, date: date.toISOString(), image: imageOf(x), source: feed.src, topic });
  }
  return out;
}

async function get(feed) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(feed.url, { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Madar-News/1.0)', accept: 'application/rss+xml, application/xml, text/xml' } });
    if (!r.ok) return [];
    const text = await r.text();
    return text.length > 4e6 ? [] : parse(text, feed);
  } catch { return []; } finally { clearTimeout(t); }
}

let cache = { at: 0, body: null };
export async function build(now = Date.now()) {
  const all = (await Promise.all(FEEDS.map(get))).flat();
  const seen = new Set(), items = [];
  for (const it of all.sort((a, b) => b.date.localeCompare(a.date))) {
    const key = it.link.replace(/\/$/, '');
    const age = (now - Date.parse(it.date)) / 864e5;
    if (seen.has(key) || age > MAX_AGE[it.topic] || age < -1) continue;
    seen.add(key);
    const boost = /released?|now available|out now|stops? signing|available now|launch/i.test(it.title) ? 1 : 0;
    it.score = WEIGHT[it.topic] + boost + Math.max(0, 3 - age / 3);
    items.push(it);
  }
  const top = items.filter((i) => (now - Date.parse(i.date)) / 864e5 < 21).sort((a, b) => b.score - a.score).slice(0, 3);
  top.forEach((i) => { i.top = true; });
  return { at: new Date(now).toISOString(), items: items.slice(0, 80).map(({ score, ...i }) => i) };
}

export async function GET() {
  if (!cache.body || Date.now() - cache.at > 30 * 60 * 1000) {
    const b = await build();
    if (b.items.length || !cache.body) cache = { at: Date.now(), body: b };
  }
  return json(200, cache.body, { 'cache-control': 'public, max-age=900', 'cdn-cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' });
}
