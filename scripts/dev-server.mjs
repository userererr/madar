// Local dev server: serves site/ with the same security headers as vercel.json and
// routes /api/<name> to api/<name>.js (Web-standard GET/POST/OPTIONS handlers).
// Usage: PORT=8787 node scripts/dev-server.mjs   (env vars as in .env.example)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { Readable } from 'node:stream';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');
const vercel = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
const baseHeaders = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
// Local only: allow e.g. a local S3 emulator (http://127.0.0.1:4569) in connect-src.
if (process.env.DEV_EXTRA_CONNECT) baseHeaders['Content-Security-Policy'] = baseHeaders['Content-Security-Policy'].replace("connect-src 'self' https:", "connect-src 'self' https: " + process.env.DEV_EXTRA_CONNECT);
delete baseHeaders['Strict-Transport-Security'];
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const PORT = Number(process.env.PORT || 8787);

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://${req.headers.host}`);
    const m = u.pathname.match(/^\/api\/([a-z]+)$/);
    if (m) {
      const mod = await import(pathToFileURL(path.join(root, 'api', m[1] + '.js')).href).catch(() => null);
      const fn = mod && mod[req.method];
      if (!fn) { res.writeHead(mod ? 405 : 404); return res.end(); }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(',') : v);
      headers.set('x-forwarded-for', req.socket.remoteAddress || '127.0.0.1');
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req);
      const r = await fn(new Request(u, { method: req.method, headers, body, duplex: 'half' }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      if (r.body) Readable.fromWeb(r.body).on('error', () => res.destroy()).pipe(res); else res.end();
      return;
    }
    let p = path.normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(site, p);
    if (!file.startsWith(site)) { res.writeHead(403); return res.end(); }
    const st = await stat(file).catch(() => null);
    if (!st || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { ...baseHeaders, 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-length': st.size });
    res.end(await readFile(file));
  } catch (e) { console.error(e); res.writeHead(500); res.end(); }
}).listen(PORT, () => console.log(`madar dev on http://localhost:${PORT}`));
