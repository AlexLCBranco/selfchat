importScripts("service-worker-core.js?v=4", "store-core.js?v=3", "cloud-client.js?v=2", "device-store.js?v=1");

const CACHE_NAME = "selfchat-v101";
const FILES = ["./", "index.html", "styles.css?v=67", "storage-core.js?v=12", "store-core.js?v=3", "cloud-client.js?v=2", "device-store.js?v=1", "app-core.js?v=31", "app.js?v=82", "service-worker-core.js?v=4", "icon.svg?v=3", "icon-192.png?v=1", "icon-512.png?v=1", "manifest.webmanifest"];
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
    commit: async item => {
      const result = await SelfChatCloud.commit(item.ops, { clientId: item.clientId, origin: item.origin });
      // SC-54: SelfChat may be closed, so the to-do's time is set from here. The message is stored
      // either way; without this its time is set when SelfChat next opens.
      if (item.reminder && result.record) await SelfChatCloud.request("/api/reminders/add", { method: "POST", json: { seq: result.record.seq, reminder: item.reminder } }).catch(() => {});
      return result;
    }
  });
}
self.addEventListener("sync", event => {
  if (event.tag !== "selfchat-outbox") return;
  event.waitUntil(sendQueued().then(result => {
    if (result.waiting) throw new Error("Still waiting for the connection; the browser will try again");
  }));
});

// SC-54: a to-do is due. The push has no text; what is due is read from SelfChat itself, so the
// browser's push service never sees a message. A push must always show something.
async function ring() {
  const show = (id, text, quiet = false) => self.registration.showNotification("To-do due", {
    body: text, tag: id ? `todo-${id}` : "todo", renotify: !quiet, silent: quiet, icon: "icon-192.png?v=1", data: { id }
  });
  let due = null;
  try {
    const endpoint = (await self.registration.pushManager.getSubscription())?.endpoint;
    due = await SelfChatCloud.request("/api/reminders/take", { method: "POST", json: { endpoint } });
  } catch (_) {}
  if (!due) return show(null, "Open SelfChat to see it");
  if (due.items.length) return Promise.all(due.items.map(item => show(item.id, item.text)));
  return due.again ? show(due.again.id, due.again.text, true) : show(null, "It was ticked or moved meanwhile", true);
}
self.addEventListener("push", event => event.waitUntil(ring()));
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const id = event.notification.data?.id;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window" });
    if (!open) return self.clients.openWindow(id ? `./#message=${encodeURIComponent(id)}` : "./");
    await open.focus();
    if (id) open.postMessage({ type: "open-message", id });
  })());
});
