(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SelfChatServiceWorkerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function isAppShellRequest(request, origin) {
    try {
      const url = new URL(request.url);
      return url.origin === origin && !url.pathname.startsWith("/api/") && url.pathname !== "/share-target";
    } catch (_) {
      return false;
    }
  }

  function shouldCacheResponse(request, response, origin) {
    if (!request || !response || request.method !== "GET" || !response.ok) return false;
    return isAppShellRequest(request, origin);
  }

  function fallbackRequest(request) {
    // "./" and not "index.html": the cloud answers /index.html with a redirect, and a redirected
    // response cannot answer a page load.
    return request?.mode === "navigate" ? "./" : request;
  }

  // A file named with its version (app.js?v=56) never changes: it can come from this device's
  // cache without asking the server. The page itself always asks first, so a new version (new
  // ?v= names) and a signed-out device are seen at once.
  function isVersionedAsset(request, origin) {
    try {
      const url = new URL(request.url);
      return request.method === "GET" && request.mode !== "navigate" && isAppShellRequest(request, origin) && url.searchParams.has("v");
    } catch (_) {
      return false;
    }
  }

  // SC-26: the phone's share menu posts here (manifest share_target).
  function isShareTarget(request, origin) {
    try {
      const url = new URL(request.url);
      return request.method === "POST" && url.origin === origin && url.pathname === "/share-target";
    } catch (_) {
      return false;
    }
  }

  return { isAppShellRequest, shouldCacheResponse, fallbackRequest, isShareTarget, isVersionedAsset };
});
