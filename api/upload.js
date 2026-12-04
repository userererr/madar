// Moved: signed IPAs are now uploaded to Madar's Cloudflare Worker (cloudflare/worker.js, /upload)
// and served from there with the install manifest. Vercel Blob keeps only the catalog JSON.
import { json } from './_lib/guard.js';

export function OPTIONS() { return new Response(null, { status: 410 }); }
export function POST() { return json(410, { error: 'moved', to: 'https://madar-ipa.getd7app.workers.dev/upload' }); }
