/* Admin-only, network-only. No CacheStorage, background sync or private data persistence. */
const OFFLINE_HTML = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>F.E.K Werkstatt – Offline</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101820;color:#fff;font:16px system-ui}main{box-sizing:border-box;width:min(92%,420px);padding:30px;border:1px solid #53606a;border-radius:20px}strong{color:#f65b5b;letter-spacing:2px}h1{font-size:26px;margin:16px 0}p{line-height:1.55;color:#cbd5e1}a{display:block;text-align:center;padding:14px;background:white;color:#101820;border-radius:10px;font-weight:700;text-decoration:none;margin-top:24px}</style></head><body><main><strong>F.E.K WERKSTATT</strong><h1>Keine Verbindung</h1><p>Für Werkstattdaten ist eine Internetverbindung erforderlich. Es werden keine Kundendaten offline gespeichert.</p><a href="/admin">Erneut versuchen</a></main></body></html>';
self.addEventListener("install", event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", event => { event.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !["/admin", "/admin/"].includes(url.pathname)) return;
  event.respondWith(fetch(request, {cache:"no-store"}).catch(() => new Response(OFFLINE_HTML, {
    status:503,
    headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'","X-Content-Type-Options":"nosniff"}
  })));
});
