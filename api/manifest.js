// GET /api/manifest?k&e&b&v&t&s -> OTA manifest.plist for itms-services, for install links minted
// BEFORE the move to the Cloudflare Worker (they expire within 12h). New links point at the
// Worker's /manifest; this endpoint can be deleted once the old links have expired.
import { blobToken, blobUrl } from './_lib/blob.js';
import { clientIp, rateLimit, linkSecret, verifyParams, RE, cleanTitle } from './_lib/guard.js';

const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (status, t) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function GET(req) {
  const secret = linkSecret();
  if (!blobToken() || !secret) return text(501, 'not configured');
  if (!(await rateLimit('mf', clientIp(req), 120, 3600))) return text(429, 'rate');
  const q = new URL(req.url).searchParams;
  const p = { k: q.get('k') || '', e: q.get('e') || '', b: q.get('b') || '', v: q.get('v') || '', t: q.get('t') || '' };
  if (!RE.id.test(p.k) || !/^\d{10}$/.test(p.e) || !RE.bundle.test(p.b) || !RE.version.test(p.v) || p.t !== cleanTitle(p.t)) return text(400, 'bad');
  if (!verifyParams(p, q.get('s'), secret)) return text(403, 'sig');
  const left = Number(p.e) - Math.floor(Date.now() / 1000);
  if (left <= 0) return text(410, 'expired');

  const ipaUrl = await blobUrl(p.k);
  if (!ipaUrl) return text(404, 'gone');
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>items</key>
  <array>
    <dict>
      <key>assets</key>
      <array>
        <dict>
          <key>kind</key><string>software-package</string>
          <key>url</key><string>${x(ipaUrl)}</string>
        </dict>
      </array>
      <key>metadata</key>
      <dict>
        <key>bundle-identifier</key><string>${x(p.b)}</string>
        <key>bundle-version</key><string>${x(p.v)}</string>
        <key>kind</key><string>software</string>
        <key>title</key><string>${x(p.t)}</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`;
  return new Response(plist, {
    status: 200,
    headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}
