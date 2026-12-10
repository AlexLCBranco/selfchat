importScripts("service-worker-core.js?v=4", "store-core.js?v=2", "cloud-client.js?v=2", "device-store.js?v=1");

const CACHE_NAME = "selfchat-v70";
const FILES = ["./", "index.html", "styles.css?v=46", "storage-core.js?v=11", "store-core.js?v=2", "cloud-client.js?v=2", "device-store.js?v=1", "app-core.js?v=16", "app.js?v=56", "service-worker-core.js?v=4", "icon.svg?v=3", "icon-192.png?v=1", "icon-512.png?v=1", "manifest.webmanifest"];
self.addEventListener("install", event => event.waitUntil(Promise.all([
  caches.open(CACHE_NAME).then(cache => cache.addAll(FILES)),
  self.skipWaiting()
])));
self.addEventListener("activate", event => event.waitUntil(Promise.all([
  caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))),
  self.clients.claim()
])));
self.addEventListener("fetch", event => {
  // SC-26: another app shared something to SelfChat. It waits on this device until a chat is chosen.
  if (SelfChatServiceWorkerCore.isShareTarget(event.request, self.location.origin)) {
    event.respondWith(receiveShare(event.request));
    return;
  }
  if (event.request.method !== "GET") return;
  // Data never comes from a cache: /api/ requests always go to the server.
  if (!SelfChatServiceWorkerCore.isAppShellRequest(event.request, self.location.origin)) return;
  if (SelfChatServiceWorkerCore.isVersionedAsset(event.request, self.location.origin)) {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (SelfChatServiceWorkerCore.shouldCacheResponse(event.request, response, self.location.origin)) {
        const cacheCopy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, cacheCopy)));
      }
      return response;
    })));
    return;
  }
  event.respondWith(fetch(event.request).then(response => {
    if (SelfChatServiceWorkerCore.shouldCacheResponse(event.request, response, self.location.origin)) {
      const cacheCopy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, cacheCopy)));
    }
    return response;
  }).catch(async () => {
    let cached = await caches.match(SelfChatServiceWorkerCore.fallbackRequest(event.request));
    if (cached?.redirected) cached = new Response(await cached.blob(), { status: cached.status, statusText: cached.statusText, headers: cached.headers });
    return cached || new Response("Offline asset unavailable", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});

async function receiveShare(request) {
  const id = `share-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  try {
    const form = await request.formData();
    const files = form.getAll("files").filter(file => file && typeof file === "object" && file.size > 0)
      .map(file => ({ name: file.name || "Shared file", type: file.type || "application/octet-stream", blob: file }));
    await SelfChatDevice.sharePut({ id, title: String(form.get("title") || ""), text: String(form.get("text") || ""), url: String(form.get("url") || ""), files, at: new Date().toISOString() });
    return Response.redirect(new URL(`./?share=${encodeURIComponent(id)}`, self.registration.scope).href, 303);
  } catch (_) {
    return Response.redirect(new URL("./?share=failed", self.registration.scope).href, 303);
  }
}

// SC-22d: messages waiting in this device's send queue are sent when the connection returns,
// even with SelfChat closed (Background Sync; Android). The same queue, lock and change IDs as
// the page, so a message can never be stored twice.
function sendQueued() {
  return SelfChatDevice.flushOutbox({
    uploadFile: blob => SelfChatCloud.uploadFile(blob),
    commit: item => SelfChatCloud.commit(item.ops, { clientId: item.clientId, origin: item.origin })
  });
}
self.addEventListener("sync", event => {
  if (event.tag !== "selfchat-outbox") return;
  event.waitUntil(sendQueued().then(result => {
    if (result.waiting) throw new Error("Still waiting for the connection; the browser will try again");
  }));
});
