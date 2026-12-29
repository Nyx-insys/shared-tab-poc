// Only add isolation headers to this project's own HTML navigations.
const root = self.registration.scope;
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = url.hash = "";
  if (url.href !== root && url.href !== root + "index.html") return;
  event.respondWith((async () => {
    const response = await fetch(request);
    if (!response.ok || response.redirected || response.type !== "basic") return response;
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    return new Response(response.body, { status: response.status, headers });
  })());
});
