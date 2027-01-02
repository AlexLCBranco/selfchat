(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SelfChatDevice = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // What this device keeps for itself (SC-22d), in the browser's IndexedDB. Never a source of
  // truth and never uploaded as such:
  //   records  the cloud log records this device has already read and verified (offline reading,
  //            and a fast start: only newer records are read from the cloud)
  //   files    attachment files already read and checked against their SHA-256
  //   outbox   messages sent on this device and not yet confirmed stored by the cloud (the clock).
  //            Each keeps its own change ID, so sending it again can never store it twice; an
  //            item leaves the outbox only after the cloud confirms it.
  //   shares   what another phone app shared to SelfChat, until a chat is chosen for it
  // The page and the service worker (background send) share this file. If IndexedDB cannot be
  // opened (some private windows), everything is kept in memory for this page only.

  const DB_NAME = "selfchat-device-v1";
  const DB_VERSION = 1;
  const STORES = { records: "seq", files: "hash", outbox: "id", shares: "id" };
  const GENESIS_HASH = "0".repeat(64);
  const LOCK_NAME = "selfchat-outbox";

  let dbPromise = null;
  const memory = Object.fromEntries(Object.keys(STORES).map(name => [name, new Map()]));

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(resolve => {
      if (typeof indexedDB === "undefined") return resolve(null);
      let request;
      try { request = indexedDB.open(DB_NAME, DB_VERSION); } catch (_) { return resolve(null); }
      request.onupgradeneeded = () => {
        const db = request.result;
        Object.entries(STORES).forEach(([name, keyPath]) => { if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath }); });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
    return dbPromise;
  }

  async function run(store, mode, work) {
    const db = await openDb();
    if (!db) return work(null, memory[store]);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const objectStore = tx.objectStore(store);
      let result;
      Promise.resolve(work(objectStore, null)).then(value => { result = value; }, reject);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Device storage write was aborted"));
    });
  }

  const req = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  const keyOf = (store, value) => value[STORES[store]];

  function getAll(store) {
    return run(store, "readonly", (objectStore, map) => map ? [...map.values()] : req(objectStore.getAll()));
  }
  function get(store, key) {
    return run(store, "readonly", (objectStore, map) => map ? map.get(key) : req(objectStore.get(key)));
  }
  function putMany(store, values) {
    return run(store, "readwrite", (objectStore, map) => {
      values.forEach(value => { if (map) map.set(keyOf(store, value), value); else objectStore.put(value); });
    });
  }
  function remove(store, key) {
    return run(store, "readwrite", (objectStore, map) => { if (map) map.delete(key); else objectStore.delete(key); });
  }
  function clear(store) {
    return run(store, "readwrite", (objectStore, map) => { if (map) map.clear(); else objectStore.clear(); });
  }

  // ---- Log records -----------------------------------------------------------------------------

  // The longest stretch from record 1 that still continues the chain (seq and prev). The records
  // were verified when they were read from the cloud; this catches a copy that is incomplete.
  function continuousPrefix(records) {
    const sorted = [...(records || [])].filter(record => record && Number.isSafeInteger(record.seq)).sort((a, b) => a.seq - b.seq);
    const out = [];
    let seq = 0;
    let hash = GENESIS_HASH;
    for (const record of sorted) {
      if (record.seq !== seq + 1 || record.prev !== hash || typeof record.hash !== "string") break;
      out.push(record);
      seq = record.seq;
      hash = record.hash;
    }
    return out;
  }

  async function loadRecords() {
    return continuousPrefix(await getAll("records"));
  }
  const saveRecords = records => putMany("records", records);
  const clearRecords = () => clear("records");

  // ---- Files -------------------------------------------------------------------------------------

  const getFile = hash => get("files", hash);
  const putFile = (hash, blob) => putMany("files", [{ hash, blob, type: blob.type, at: new Date().toISOString() }]);
  const clearFiles = () => clear("files");

  // ---- Outbox ------------------------------------------------------------------------------------

  async function outboxAll() {
    return (await getAll("outbox")).sort((a, b) => String(a.queuedAt).localeCompare(String(b.queuedAt)) || String(a.id).localeCompare(String(b.id)));
  }
  const outboxPut = item => putMany("outbox", [item]);
  const outboxDelete = id => remove("outbox", id);

  // Waiting is right for a lost connection, a signed-out device (it sends after signing in), the
  // free plan's daily cap, a busy or unavailable store, or any server error: the message is not
  // refused, it is just not stored yet. Anything else is the cloud refusing this exact message.
  function shouldWait(error) {
    const status = Number(error?.status) || 0;
    if (!status) return true;
    if (["UNREACHABLE", "LOGIN_REQUIRED", "DAILY_LIMIT", "STORAGE_UNAVAILABLE", "BUSY", "LOCKED_OUT"].includes(error?.code)) return true;
    return status >= 500 || status === 401 || status === 408 || status === 429;
  }

  function withLock(work) {
    const locks = typeof navigator !== "undefined" ? navigator.locks : null;
    return locks?.request ? locks.request(LOCK_NAME, work) : work();
  }

  // Sends every queued item in order, one at a time, under one lock shared by the page and the
  // service worker. Files first (stored by checksum; the same file twice is stored once), then
  // the message with its own change ID. Stops at the first item that has to wait.
  async function flushOutbox({ uploadFile, commit, onSent = () => {}, onRefused = () => {} }) {
    return withLock(async () => {
      let sent = 0;
      for (const item of await outboxAll()) {
        if (item.refused) continue;
        try {
          for (const file of item.files || []) {
            const stored = await uploadFile(file.blob);
            if (stored.hash !== file.hash) {
              const error = new Error("A file changed on this device after it was sent; it was not stored.");
              error.status = 400;
              error.code = "FILE_CHANGED";
              throw error;
            }
          }
          const result = await commit(item);
          await outboxDelete(item.id);
          sent += 1;
          await onSent(item, result);
        } catch (error) {
          if (shouldWait(error)) return { waiting: true, sent, error };
          const refused = { code: error.code || null, message: String(error.message || error).slice(0, 500), at: new Date().toISOString() };
          await outboxPut({ ...item, refused });
          await onRefused({ ...item, refused }, error);
        }
      }
      return { waiting: false, sent };
    });
  }

  // ---- Shares (SC-26) ------------------------------------------------------------------------

  const sharePut = share => putMany("shares", [share]);
  const shareGet = id => get("shares", id);
  const shareDelete = id => remove("shares", id);
  const clearShares = () => clear("shares");

  // ---- The batches folder (SC-66) --------------------------------------------------------------

  // The folder the owner picked for copied batches (a FileSystemDirectoryHandle). It has a small
  // database of its own: a new store in the one above would need a version change, which waits for
  // every open tab and the service worker, and the send queue must never wait for that.
  const FOLDER_DB_NAME = "selfchat-batch-folder-v1";
  let folderInMemory = null;

  function folderDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(FOLDER_DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("folder");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function withFolderStore(mode, work) {
    const db = await folderDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("folder", mode);
        const request = work(tx.objectStore("folder"));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  async function getBatchFolder() {
    if (folderInMemory) return folderInMemory;
    try { folderInMemory = await withFolderStore("readonly", store => store.get("batches")) || null; } catch (_) {}
    return folderInMemory;
  }
  // null forgets it. Returns false when this browser could only keep it until the page closes.
  async function setBatchFolder(handle) {
    folderInMemory = handle || null;
    try {
      await withFolderStore("readwrite", store => handle ? store.put(handle, "batches") : store.delete("batches"));
      return true;
    } catch (_) { return false; }
  }

  // The text a share becomes in the composer: the text, then the link if the text lacks it.
  function shareText({ title = "", text = "", url = "" } = {}) {
    const body = String(text || "").trim() || String(title || "").trim();
    const link = String(url || "").trim();
    return [body, link && !body.includes(link) ? link : ""].filter(Boolean).join("\n");
  }

  return {
    DB_NAME, GENESIS_HASH, openDb,
    continuousPrefix, loadRecords, saveRecords, clearRecords,
    getFile, putFile, clearFiles,
    outboxAll, outboxPut, outboxDelete, shouldWait, flushOutbox,
    sharePut, shareGet, shareDelete, clearShares, shareText,
    getBatchFolder, setBatchFolder,
    _memory: memory
  };
});
