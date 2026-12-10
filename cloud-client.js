(function (root, factory) {
  const api = factory(root.SelfChatStoreCore || (typeof require === "function" ? require("./store-core") : null));
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SelfChatCloud = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (core) {
  "use strict";

  // The app's side of the cloud server (SC-22c). The browser keeps no authoritative copy: it reads
  // the whole checksum-chained log in pages, verifies the chain, and rebuilds the state the same way
  // the PC does (store-core.js, including staged parts). Every change is sent as explicit
  // operations; big ones (restores, imports) go as staged parts that take effect all at once.

  const GENESIS_HASH = "0".repeat(64);
  const CHUNK_BYTES = 256 * 1024;
  const RECORD_LIMIT = 100 * 1024; // the server refuses a change bigger than this
  const STAGE_PART_BYTES = 20 * 1024; // SC-22c gate: parts this size stay within 5 ms CPU
  const encoder = new TextEncoder();

  function hex(buffer) {
    return [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function sha256Hex(data) {
    const bytes = typeof data === "string" ? encoder.encode(data) : data instanceof Blob ? await data.arrayBuffer() : data;
    return hex(await crypto.subtle.digest("SHA-256", bytes));
  }

  function recordBody(record) {
    return { seq: record.seq, at: record.at, ops: record.ops, ...(record.origin ? { origin: record.origin } : {}), ...(record.label ? { label: record.label } : {}) };
  }

  function newId(prefix) {
    const random = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    return `${prefix}-${random}`;
  }

  class CloudError extends Error {
    constructor(message, { status = 0, code = null, extra = {} } = {}) {
      super(message);
      this.status = status;
      this.code = code;
      Object.assign(this, extra);
    }
  }

  // One request. A lost connection is UNREACHABLE (nothing was saved); a signed-out device is
  // LOGIN_REQUIRED, which the app answers by showing the sign-in page.
  async function request(path, { method = "GET", json, body, headers = {}, raw = false, keepalive = false } = {}) {
    let response;
    try {
      response = await fetch(path, {
        method,
        cache: "no-store",
        credentials: "same-origin",
        keepalive,
        headers: { ...(method === "GET" ? {} : { "x-selfchat": "1" }), ...(json !== undefined ? { "content-type": "application/json" } : {}), ...headers },
        body: json !== undefined ? JSON.stringify(json) : body
      });
    } catch (_) {
      throw new CloudError("The SelfChat cloud is not reachable. Nothing was saved.", { code: "UNREACHABLE" });
    }
    if (raw && response.ok) return response;
    const data = raw ? null : await response.clone().json().catch(() => null);
    if (!response.ok) {
      const error = data?.error || (await response.json().catch(() => null))?.error || {};
      throw new CloudError(error.message || `SelfChat cloud error ${response.status}`, { status: response.status, code: error.code || (response.status === 401 ? "LOGIN_REQUIRED" : null), extra: error });
    }
    return data;
  }

  // Reads records after `seq`, checking that they continue the chain from (seq, hash).
  // With `until` (the head the cloud just reported) it stops there instead of asking for one more,
  // empty page: one round trip fewer for every update.
  async function readLog({ seq = 0, hash = GENESIS_HASH, until = Infinity } = {}) {
    const records = [];
    while (seq < until) {
      const response = await request(`/api/log?after=${seq}`, { raw: true });
      const text = await response.text();
      if (!text) break;
      for (const line of text.replace(/\n$/, "").split("\n")) {
        const record = JSON.parse(line);
        if (record.seq !== seq + 1) throw new CloudError(`The cloud log skips from record ${seq} to ${record.seq}.`, { code: "INTEGRITY" });
        if (record.prev !== hash) throw new CloudError(`The cloud log's checksum chain is broken at record ${record.seq}.`, { code: "INTEGRITY" });
        if (record.hash !== await sha256Hex(`${hash}|${JSON.stringify(recordBody(record))}`)) throw new CloudError(`Cloud log record ${record.seq} fails its checksum.`, { code: "INTEGRITY" });
        core.validateRecordOps(record.ops);
        records.push(record);
        seq = record.seq;
        hash = record.hash;
      }
    }
    return { records, seq, hash };
  }

  // Rebuilds the state from records (staged parts take effect only at their commit).
  function project(records, upTo = Infinity) {
    const index = core.createIndex();
    const staged = new Map();
    for (const record of records) {
      if (record.seq > upTo) break;
      core.recordEffect(record, staged).forEach(op => core.applyOpToIndex(index, op));
    }
    return core.indexToState(index);
  }

  const bodyBytes = value => encoder.encode(JSON.stringify(value)).length;

  // Splits operations into staged parts of at most STAGE_PART_BYTES.
  function splitOps(ops, limit = STAGE_PART_BYTES - 1024) {
    const parts = [];
    let current = [];
    let size = 0;
    for (const op of ops) {
      const opSize = bodyBytes(op) + 1;
      if (current.length && size + opSize > limit) { parts.push(current); current = []; size = 0; }
      current.push(op);
      size += opSize;
    }
    if (current.length) parts.push(current);
    return parts;
  }

  // Sends one change. Returns { record } for an ordinary change, or { seq } for a staged one (its
  // parts and commit arrive through the log). A single operation over the limit is refused, as a
  // message over 100 KB must be; a change made of many small operations is staged instead.
  async function commit(ops, { origin = null, label = null, clientId = newId("change"), keepalive = false } = {}) {
    const body = { ops, clientId, ...(origin ? { origin } : {}), ...(label ? { label } : {}) };
    if (bodyBytes(body) > RECORD_LIMIT - 512 && ops.length > 1) return stage(ops, { label: label || "change" });
    const result = await request("/api/commit", { method: "POST", json: body, keepalive });
    return { record: JSON.parse(result.line), duplicate: result.duplicate };
  }

  // A big change in parts, all or nothing: nothing shows until the commit record. A cut-off
  // upload resumes from the parts the server already has.
  async function stage(ops, { label = "import", stageId = newId("stage"), onProgress = () => {} } = {}) {
    const parts = splitOps(ops);
    const status = await request(`/api/stage/${encodeURIComponent(stageId)}`);
    const stored = new Set(status.parts.map(item => item.part));
    for (let i = 0; i < parts.length; i += 1) {
      if (!stored.has(i)) await request(`/api/stage/${encodeURIComponent(stageId)}/part`, { method: "POST", json: { part: i, ops: parts[i], label } });
      onProgress(i + 1, parts.length);
    }
    const result = await request(`/api/stage/${encodeURIComponent(stageId)}/commit`, { method: "POST", json: { parts: parts.length, label } });
    return { seq: result.seq, staged: true, parts: parts.length };
  }

  // Stores a file by its SHA-256, in 256 KB chunks; the file exists only once every chunk matches.
  async function uploadFile(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = await sha256Hex(bytes);
    const known = await request(`/api/att/${hash}`).catch(error => { if (error.status === 404) return null; throw error; });
    if (known && known.size === bytes.length) return { hash, size: bytes.length };
    const chunks = [];
    for (let offset = 0, idx = 0; offset < bytes.length || idx === 0; offset += CHUNK_BYTES, idx += 1) {
      const part = bytes.subarray(offset, offset + CHUNK_BYTES);
      const sha = await sha256Hex(part);
      await request(`/api/att/${hash}/${idx}`, { method: "PUT", body: part, headers: { "x-chunk-sha256": sha, "content-type": "application/octet-stream" } });
      chunks.push(sha);
      if (offset + CHUNK_BYTES >= bytes.length) break;
    }
    await request(`/api/att/${hash}/commit`, { method: "POST", json: { size: bytes.length, chunks } });
    return { hash, size: bytes.length };
  }

  // Reads a file back and checks it against its SHA-256 before anything shows it.
  const fileCache = new Map();
  async function downloadFile(hash, type = "application/octet-stream") {
    if (fileCache.has(hash)) return fileCache.get(hash);
    const job = (async () => {
      const info = await request(`/api/att/${hash}`);
      const out = new Uint8Array(info.size);
      for (let idx = 0; idx < info.chunks; idx += 1) {
        const chunk = new Uint8Array(await (await request(`/api/att/${hash}/${idx}`, { raw: true })).arrayBuffer());
        out.set(chunk, idx * info.chunkSize);
      }
      if (await sha256Hex(out) !== hash) throw new CloudError("A downloaded file does not match its checksum", { code: "FILE_CHECKSUM" });
      return new Blob([out], { type });
    })();
    fileCache.set(hash, job);
    job.catch(() => fileCache.delete(hash));
    return job;
  }

  // Live updates: the server sends { seq } after every append. Reconnects by itself; after a
  // reconnect the app reads whatever it missed from the log.
  function connectLive({ onSeq, onState }) {
    let socket = null;
    let delay = 1000;
    let stopped = false;
    const open = () => {
      if (stopped) return;
      socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live`);
      socket.onopen = () => { delay = 1000; onState(true); };
      socket.onmessage = event => { try { onSeq(JSON.parse(event.data).seq); } catch (_) {} };
      socket.onclose = () => {
        onState(false);
        if (!stopped) setTimeout(open, delay);
        delay = Math.min(delay * 2, 30000);
      };
    };
    open();
    return { close() { stopped = true; socket?.close(); } };
  }

  function localDay(iso) {
    const date = new Date(iso);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  // Recovery points derived from the log, as on the PC (store.js recoveryPoints).
  function recoveryPoints(records, maxDays = 30) {
    const boundaries = [];
    let previousDay = null;
    records.forEach(record => {
      if (record.label === "first-run defaults" || record.ops[0]?.op === "staged") return;
      const day = localDay(record.at);
      if (record.label === "restore") boundaries.push({ seq: record.seq - 1, createdAt: record.at, label: "Before restore", day });
      else if (day !== previousDay) boundaries.push({ seq: record.seq - 1, createdAt: record.at, label: "Daily recovery point", day });
      previousDay = day;
    });
    const daily = new Set();
    const selected = [];
    boundaries.slice().reverse().forEach(point => {
      if (point.label === "Daily recovery point") {
        if (daily.has(point.day) || daily.size >= maxDays) return;
        daily.add(point.day);
      }
      selected.push(point);
    });
    const wanted = new Map(selected.map(point => [point.seq, point]));
    const index = core.createIndex();
    const staged = new Map();
    const result = [];
    const capture = point => result.push({ id: String(point.seq), seq: point.seq, createdAt: point.createdAt, label: point.label, messageCount: index.messages.size, chatCount: index.chats.size });
    if (wanted.has(0)) capture(wanted.get(0));
    records.forEach(record => {
      core.recordEffect(record, staged).forEach(op => core.applyOpToIndex(index, op));
      if (wanted.has(record.seq)) capture(wanted.get(record.seq));
    });
    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.seq - a.seq);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // The same JSON backup format the PC exports (transfer.js backupPayload, schemaVersion 4).
  async function exportPayload(state, head) {
    const attachments = [];
    for (const attachment of Object.values(state.attachments || {})) {
      const type = attachment.type || "application/octet-stream";
      const blob = await downloadFile(attachment.hash, type);
      attachments.push({ id: attachment.id, name: attachment.name || "Attachment", type, data: await blobToDataUrl(blob) });
    }
    return {
      schemaVersion: 4,
      exportedAt: new Date().toISOString(),
      activeChatId: state.chats.find(chat => chat.id !== "unsorted")?.id || state.chats[0]?.id || "unsorted",
      chats: state.chats,
      messages: state.messages,
      customStickers: state.customStickers,
      trash: state.trash,
      deletedChatIds: state.deletedChatIds,
      deletedMessageIds: state.deletedMessageIds,
      drafts: state.drafts,
      attachments,
      selfchatLog: head
    };
  }

  // ---- Import of a JSON backup: the same merge rules as the PC (transfer.js importBackup). ----
  const SUPPORTED_SCHEMAS = [undefined, 1, 2, 3, 4];
  const newerEntityTime = record => record?.updatedAt || record?.createdAt || "";
  const messageVersionTime = message => [message?.movedAt, message?.editedAt, message?.updatedAt, message?.createdAt, ""].filter(Boolean).sort().at(-1) || "";

  function parseBackup(value) {
    if (!value || typeof value !== "object" || !SUPPORTED_SCHEMAS.includes(value.schemaVersion) || !Array.isArray(value.chats) || !Array.isArray(value.messages)) {
      throw new CloudError("This is not a SelfChat backup (missing chats/messages or unknown schemaVersion).", { status: 400, code: "INVALID" });
    }
    const list = key => Array.isArray(value[key]) ? value[key] : [];
    return {
      chats: list("chats"), messages: list("messages"), customStickers: list("customStickers"), trash: list("trash"),
      deletedChatIds: list("deletedChatIds").filter(id => typeof id === "string"),
      deletedMessageIds: list("deletedMessageIds").filter(id => typeof id === "string"),
      drafts: value.drafts && typeof value.drafts === "object" && !Array.isArray(value.drafts) ? value.drafts : {},
      attachments: Array.isArray(value.attachments) ? value.attachments : list("images")
    };
  }

  function decodeDataUrl(value) {
    const match = /^data:([^;,]*)(;base64)?,([\s\S]*)$/.exec(value || "");
    if (!match) throw new Error("Attachment data is not a data URL");
    const bytes = match[2] ? Uint8Array.from(atob(match[3]), c => c.charCodeAt(0)) : encoder.encode(decodeURIComponent(match[3]));
    return { type: match[1] || "application/octet-stream", bytes };
  }

  function trashMessageIds(trash) {
    const ids = new Set();
    trash.forEach(item => {
      if (item?.entityType === "message") ids.add(item.entityId);
      (item?.payload?.messages || []).forEach(message => { if (message?.id) ids.add(message.id); });
    });
    return ids;
  }

  // Plans an import against the current state. Attachment files are not uploaded here.
  async function planImport(raw, before) {
    const parsed = parseBackup(raw);
    const report = {
      backup: { chats: parsed.chats.length, messages: parsed.messages.length, attachments: parsed.attachments.length, trash: parsed.trash.length },
      added: { chats: 0, messages: 0, attachments: 0, trash: 0, customStickers: 0 },
      updated: { chats: 0, messages: 0, customStickers: 0, trash: 0 },
      unchanged: { chats: 0, messages: 0, attachments: 0, trash: 0, customStickers: 0 },
      skipped: [], warnings: []
    };
    const files = [];
    for (const [position, attachment] of parsed.attachments.entries()) {
      if (!attachment || typeof attachment.id !== "string" || !attachment.id) { report.skipped.push(`attachment #${position + 1}: missing id`); continue; }
      let decoded;
      try { decoded = decodeDataUrl(attachment.data); } catch (error) { report.skipped.push(`attachment ${attachment.id}: ${error.message}`); continue; }
      const hash = await sha256Hex(decoded.bytes);
      const existing = before.attachments[attachment.id];
      if (existing) {
        if (existing.hash !== hash) report.warnings.push(`attachment ${attachment.id}: a different file with this id already exists; kept the existing one`);
        report.unchanged.attachments += 1;
        continue;
      }
      files.push({ id: attachment.id, name: String(attachment.name || "Attachment").slice(0, 300), type: String(attachment.type || decoded.type).slice(0, 200), bytes: decoded.bytes, hash });
      report.added.attachments += 1;
    }
    const ops = [];
    const currentTrashMessageIds = trashMessageIds(before.trash);
    const currentTombstones = new Set(before.deletedMessageIds);
    const plan = (store, records, compareTime, extraSkip = () => null) => {
      const existing = new Map(before[store].map(item => [item.id, item]));
      const seen = new Set();
      records.forEach((record, position) => {
        if (!record || typeof record !== "object" || typeof record.id !== "string" || !record.id) { report.skipped.push(`${store} #${position + 1}: missing id`); return; }
        if (seen.has(record.id)) { report.skipped.push(`${store} ${record.id}: duplicate id inside the backup`); return; }
        seen.add(record.id);
        const op = { op: "put", store, value: record };
        try { core.validateOp(op); } catch (error) { report.skipped.push(`${store} ${record.id}: ${error.message}`); return; }
        const reason = extraSkip(record);
        if (reason) { report.skipped.push(`${store} ${record.id}: ${reason}`); return; }
        const current = existing.get(record.id);
        if (!current) { ops.push(op); report.added[store] += 1; }
        else if (JSON.stringify(current) !== JSON.stringify(record) && compareTime(record) > compareTime(current)) { ops.push(op); report.updated[store] += 1; }
        else report.unchanged[store] += 1;
      });
    };
    plan("chats", parsed.chats, newerEntityTime);
    plan("messages", parsed.messages, messageVersionTime, message => (!before.messages.some(item => item.id === message.id) && currentTrashMessageIds.has(message.id) && currentTombstones.has(message.id)) ? "already in this store's Trash" : null);
    plan("customStickers", parsed.customStickers, () => "");
    plan("trash", parsed.trash, item => item.deletedAt || "");
    const tombstones = (ids, kind, existing) => ids.filter(id => !existing.includes(id)).map(id => ({ op: "tombstone", kind, id, present: true }));
    ops.push(...tombstones(parsed.deletedChatIds, "chat", before.deletedChatIds));
    ops.push(...tombstones(parsed.deletedMessageIds, "message", before.deletedMessageIds));
    Object.entries(parsed.drafts).forEach(([chatId, text]) => { if (typeof text === "string" && text && !before.drafts[chatId]) ops.push({ op: "draft", chatId, text }); });
    const available = new Set([...Object.keys(before.attachments), ...files.map(file => file.id)]);
    ops.forEach(op => {
      if (op.op !== "put" || op.store === "trash") return;
      core.attachmentRefs(op.value).forEach(id => { if (!available.has(id)) report.warnings.push(`${op.store} ${op.value.id} references attachment ${id}, which is not in the backup or the store`); });
    });
    report.operations = ops.length + files.length;
    return { parsed, report, files, ops };
  }

  // Uploads the files, then makes the whole import take effect at once.
  async function runImport({ files, ops }, { onProgress = () => {} } = {}) {
    const attachmentOps = [];
    for (const file of files) {
      await uploadFile(new Blob([file.bytes], { type: file.type }));
      attachmentOps.push({ op: "attachment", value: { id: file.id, hash: file.hash, name: file.name, type: file.type, size: file.bytes.length, addedAt: new Date().toISOString() } });
    }
    const all = [...attachmentOps, ...ops];
    if (!all.length) return null;
    return stage(all, { label: "import", onProgress });
  }

  function verifyImport(state, parsed) {
    const chats = new Set(state.chats.map(item => item.id));
    const messages = new Set(state.messages.map(item => item.id));
    const inTrash = trashMessageIds(state.trash);
    const trash = new Set(state.trash.map(item => item.id));
    const attachments = new Set(Object.keys(state.attachments));
    const idOf = item => (item && typeof item.id === "string" ? item.id : null);
    const missing = {
      chats: parsed.chats.map(idOf).filter(id => id && !chats.has(id) && !state.deletedChatIds.includes(id)),
      messages: parsed.messages.map(idOf).filter(id => id && !messages.has(id) && !inTrash.has(id)),
      attachments: parsed.attachments.map(idOf).filter(id => id && !attachments.has(id)),
      trash: parsed.trash.map(idOf).filter(id => id && !trash.has(id))
    };
    const found = Object.fromEntries(Object.entries(missing).map(([key, list]) => [key, parsed[key].length - list.length]));
    return { ok: Object.values(missing).every(list => list.length === 0), found, missing };
  }

  return {
    GENESIS_HASH, CHUNK_BYTES, RECORD_LIMIT, STAGE_PART_BYTES, CloudError,
    sha256Hex, request, readLog, project, splitOps, commit, stage, uploadFile, downloadFile, connectLive,
    recoveryPoints, exportPayload, planImport, runImport, verifyImport, newId
  };
});
