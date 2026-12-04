/* Public, non-secret client settings. No keys or tokens belong here. */
window.MADAR_CONFIG = {
  api: '/api',          // Vercel endpoints (catalog, sources, news; no IPA bytes)
  files: 'https://madar-ipa.getd7app.workers.dev', // Cloudflare Worker: IPA proxy, temp upload, install manifest
  maxIpaMB: 2048        // must match MAX_IPA_BYTES on the server
};
