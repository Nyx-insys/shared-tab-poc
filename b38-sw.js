// Scoped to ./b38.html only. No file messages, storage or asset caching.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  const url = new URL(req.url);
  url.search = url.hash = "";
  if (url.href !== self.registration.scope) return;
  event.respondWith((async () => {
    const res = await fetch(req);
    if (!res.ok || res.redirected || res.type !== "basic") return res;
    const headers = new Headers(res.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    headers.set("Permissions-Policy", "fullscreen=()");
    headers.set("Content-Security-Policy", "frame-ancestors 'none'");
    return new Response(res.body, {status:res.status, headers});
  })());
});
