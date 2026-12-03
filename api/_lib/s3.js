// Minimal AWS SigV4 query-string presigner for S3-compatible storage (Cloudflare R2).
// No SDK, no secrets leave the server: only time-limited presigned URLs are returned.
import { createHmac, createHash } from 'node:crypto';

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
const sha256hex = (d) => createHash('sha256').update(d).digest('hex');

export function storageConfig(env = process.env) {
  const accountId = env.R2_ACCOUNT_ID;
  const endpoint = env.S3_ENDPOINT || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
  const cfg = {
    endpoint: endpoint.replace(/\/+$/, ''),
    region: env.S3_REGION || 'auto',
    bucket: env.R2_BUCKET,
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  };
  return cfg.endpoint && cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey ? cfg : null;
}

/**
 * presign({ method, key, expires, headers, date }) -> URL string
 * headers: extra headers that the client MUST send with these exact values (e.g. content-length).
 */
export function presign(cfg, { method, key, expires, headers = {}, query: extraQuery = {}, date = new Date() }) {
  const u = new URL(cfg.endpoint);
  const path = '/' + [cfg.bucket, ...key.split('/')].map(enc).join('/');
  const amzDate = date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${cfg.region}/s3/aws4_request`;
  const hdrs = { host: u.host };
  for (const [k, v] of Object.entries(headers)) hdrs[k.toLowerCase()] = String(v).trim();
  const signedHeaders = Object.keys(hdrs).sort().join(';');
  const q = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Content-Sha256': 'UNSIGNED-PAYLOAD',
    'X-Amz-Credential': `${cfg.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.max(1, Math.min(604800, Math.floor(expires)))),
    'X-Amz-SignedHeaders': signedHeaders,
    ...extraQuery,
  };
  const query = Object.keys(q).sort().map((k) => `${enc(k)}=${enc(q[k])}`).join('&');
  const canonHeaders = Object.keys(hdrs).sort().map((k) => `${k}:${hdrs[k]}\n`).join('');
  const canonical = [method, path, query, canonHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonical)].join('\n');
  let k = hmac('AWS4' + cfg.secretAccessKey, day);
  k = hmac(k, cfg.region); k = hmac(k, 's3'); k = hmac(k, 'aws4_request');
  const sig = createHmac('sha256', k).update(toSign).digest('hex');
  return `${u.protocol}//${u.host}${path}?${query}&X-Amz-Signature=${sig}`;
}
