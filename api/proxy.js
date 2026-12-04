// Moved: IPA downloads now stream through Madar's Cloudflare Worker (cloudflare/worker.js, /proxy),
// so no IPA bytes pass through Vercel. Kept as a stub so old cached pages get a clear answer.
import { json } from './_lib/guard.js';

export function OPTIONS() { return new Response(null, { status: 410 }); }
export function GET() { return json(410, { error: 'moved', to: 'https://madar-ipa.getd7app.workers.dev/proxy' }); }
