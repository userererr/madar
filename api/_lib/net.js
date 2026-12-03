// Outbound URL safety shared by the proxy and the catalog link checker:
// only public HTTPS hosts on port 443, never IP literals or private/reserved addresses.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function privateIp(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('::ffff:') || v.startsWith('64:ff9b');
}

/** Hostname shape only (no DNS): what may ever be put on the proxy allowlist. */
export function plausibleHost(h) {
  h = String(h || '').toLowerCase();
  return h.length <= 253 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) &&
    !isIP(h) && !/\.(local|internal|localhost|lan|home|arpa)$/.test(h) && !/^\d+(\.\d+)*$/.test(h);
}

/** Full check incl. DNS. `cache` (Map host -> Promise<boolean>) avoids repeat lookups in one run. */
export async function publicHttps(u, cache) {
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return false;
  if (!host.includes('.') || /\.(local|internal|localhost)$/i.test(host)) return false;
  const run = async () => {
    try {
      const addrs = await lookup(host, { all: true });
      return addrs.length > 0 && addrs.every((a) => !privateIp(a.address));
    } catch { return false; }
  };
  if (!cache) return run();
  if (!cache.has(host)) cache.set(host, run());
  return cache.get(host);
}
