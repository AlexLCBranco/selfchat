const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../service-worker-core.js");

test("offline cache accepts only successful same-origin GET responses", () => {
  const origin = "https://selfchat.example";
  assert.equal(core.shouldCacheResponse(
    { method: "GET", url: `${origin}/app.js` },
    { ok: true },
    origin
  ), true);
  assert.equal(core.shouldCacheResponse(
    { method: "POST", url: `${origin}/app.js` },
    { ok: true },
    origin
  ), false);
  assert.equal(core.shouldCacheResponse(
    { method: "GET", url: `${origin}/missing.js` },
    { ok: false },
    origin
  ), false);
  assert.equal(core.shouldCacheResponse(
    { method: "GET", url: "https://cdn.example/file.js" },
    { ok: true },
    origin
  ), false);
});

test("data requests are never served from or stored in the offline cache", () => {
  const origin = "http://127.0.0.1:47832";
  assert.equal(core.isAppShellRequest({ method: "GET", url: `${origin}/api/state` }, origin), false);
  assert.equal(core.shouldCacheResponse({ method: "GET", url: `${origin}/api/state` }, { ok: true }, origin), false);
  assert.equal(core.shouldCacheResponse({ method: "GET", url: `${origin}/api/attachments/a1` }, { ok: true }, origin), false);
  assert.equal(core.isAppShellRequest({ method: "GET", url: `${origin}/app.js` }, origin), true);
});

test("the share menu's post is answered by the service worker, never cached", () => {
  const origin = "https://selfchat.example";
  assert.equal(core.isShareTarget({ method: "POST", url: `${origin}/share-target` }, origin), true);
  assert.equal(core.isShareTarget({ method: "GET", url: `${origin}/share-target` }, origin), false);
  assert.equal(core.isShareTarget({ method: "POST", url: "https://other.example/share-target" }, origin), false);
  assert.equal(core.isAppShellRequest({ method: "POST", url: `${origin}/share-target` }, origin), false);
});

test("only files named with their version come from the device cache first; pages and data never do", () => {
  const origin = "https://selfchat.example";
  assert.equal(core.isVersionedAsset({ method: "GET", mode: "no-cors", url: `${origin}/app.js?v=56` }, origin), true);
  assert.equal(core.isVersionedAsset({ method: "GET", mode: "no-cors", url: `${origin}/app.js` }, origin), false);
  assert.equal(core.isVersionedAsset({ method: "GET", mode: "navigate", url: `${origin}/?v=1` }, origin), false);
  assert.equal(core.isVersionedAsset({ method: "GET", mode: "cors", url: `${origin}/api/log?v=1` }, origin), false);
  assert.equal(core.isVersionedAsset({ method: "GET", mode: "cors", url: "https://other.example/app.js?v=1" }, origin), false);
});

test("offline navigation falls back to the cached app shell", () => {
  const navigation = { mode: "navigate", url: "https://selfchat.example/chat" };
  const asset = { mode: "cors", url: "https://selfchat.example/app.js" };
  assert.equal(core.fallbackRequest(navigation), "./");
  assert.equal(core.fallbackRequest(asset), asset);
});
