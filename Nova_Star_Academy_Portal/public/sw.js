/* Nova Star Academy: network-only portal. Never cache student records,
   staff data, authenticated requests, session details or passwords. */
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
const offlinePage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0b1e42"><title>Nova Star Academy · Offline</title><style>body{margin:0;background:#f4f7fa;color:#0b1e42;font:16px/1.6 system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:22px;box-sizing:border-box}main{background:white;border:1px solid #e0e5eb;border-radius:18px;max-width:420px;padding:30px;box-sizing:border-box}h1{line-height:1.15;font-size:25px}p{color:#52647a}a{display:inline-block;border-radius:8px;background:#0b1e42;color:white;text-decoration:none;padding:10px 16px;font-weight:600}small{display:block;color:#9b762d;font-weight:700;letter-spacing:1px}</style></head><body><main><small>NOVA STAR ACADEMY · I-14</small><h1>You're currently offline</h1><p>Connect to the internet to open your academy portal, view results or save marks. Private student records are not stored for offline use.</p><a href="/">Reconnect</a></main></body></html>`;
self.addEventListener("fetch", event => {
  const req=event.request;
  if(req.method!=="GET" || req.mode!=="navigate" || new URL(req.url).origin!==self.location.origin || new URL(req.url).pathname.startsWith("/api/"))return;
  event.respondWith(fetch(req,{cache:"no-store"}).catch(()=>new Response(offlinePage,{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}})));
});
