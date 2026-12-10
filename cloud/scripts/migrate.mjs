// SC-22c migration: copies the PC's SelfChat data up to the cloud and verifies it.
// The PC data folder is only READ (no lock is taken; nothing is written there).
//
//   node scripts/migrate.mjs upload  <data folder> <cloud url>   (password in env SELFCHAT_PASSWORD)
//   node scripts/migrate.mjs verify  <data folder> <cloud url> <report.json>
//
// upload: checks the PC log's checksum chain, uploads every attachment file by its SHA-256, then
// replays every PC record in order as one cloud record (the history is kept; a record over the
// size limit goes as staged parts). Each record carries a change ID "migrate:pc:<seq>", so running
// it again after a cut-off stores nothing twice. The original record number and time are kept in
// the record's origin ("pc#<seq> <time>"); the cloud gives each record its own time.
// verify: rebuilds the state from the cloud log and from the PC log and compares them message by
// message (and chat, Trash item, sticker, draft, setting), downloads every attachment file from the
// cloud and checks it against its SHA-256 and against the PC's file, and lists every message that
// points to an attachment with whether the file exists.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { makeClient } from "../test/client.mjs";
import { projectRecords } from "../src/ops.js";
import { MAX_RECORD_BYTES } from "../src/limits.js";

const require = createRequire(import.meta.url);
const pcStore = require("../../store.js");
const core = require("../../store-core.js");

const [command, dataDir, url, reportFile] = process.argv.slice(2);
if (!["upload", "verify"].includes(command) || !dataDir || !url) throw new Error("usage: migrate.mjs upload|verify <data folder> <cloud url> [report.json]");
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

// The PC log, read only, with its chain checked exactly as store.js does.
function readPcLog() {
  const text = fs.readFileSync(path.join(dataDir, "log.jsonl"), "utf8");
  if (!text.endsWith("\n")) throw new Error("The PC log ends in an incomplete line; stop the PC server cleanly and try again");
  const records = [];
  let prev = pcStore.GENESIS_HASH;
  for (const [i, line] of text.slice(0, -1).split("\n").entries()) {
    const record = JSON.parse(line);
    if (record.seq !== i + 1 || record.prev !== prev || record.hash !== pcStore.recordHash(prev, record)) throw new Error(`PC log record ${i + 1} fails its chain check`);
    core.validateRecordOps(record.ops);
    records.push(record);
    prev = record.hash;
  }
  return records;
}

async function signIn() {
  const client = makeClient(fetch, url.replace(/\/$/, ""));
  if (process.env.SELFCHAT_PASSWORD) {
    const response = await client.login(process.env.SELFCHAT_PASSWORD);
    if (response.status !== 200) throw new Error(`sign-in failed: ${response.status} ${await response.text()}`);
  } else throw new Error("set SELFCHAT_PASSWORD");
  return client;
}

async function retry(what, run) {
  for (let attempt = 1; ; attempt += 1) {
    try { return await run(); } catch (error) {
      if (attempt >= 5) throw new Error(`${what}: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
    }
  }
}

async function upload() {
  const records = readPcLog();
  const client = await signIn();
  console.log(`PC log: ${records.length} records, chain verified`);

  const hashes = new Set();
  records.forEach(record => record.ops.forEach(op => { if (op.op === "attachment") hashes.add(op.value.hash); }));
  let sent = 0;
  for (const hash of hashes) {
    const file = path.join(dataDir, "attachments", hash);
    const bytes = fs.readFileSync(file);
    if (sha256(bytes) !== hash) throw new Error(`PC attachment ${hash} does not match its SHA-256`);
    const known = await client.request(`/api/att/${hash}`);
    if (known.status === 200) continue;
    await retry(`file ${hash}`, () => client.upload(new Uint8Array(bytes)));
    sent += 1;
  }
  console.log(`attachments: ${hashes.size} files, ${sent} uploaded now`);

  let staged = 0;
  for (const record of records) {
    const origin = `pc#${record.seq} ${record.at}`;
    const body = { ops: record.ops, origin, ...(record.label ? { label: record.label } : {}), clientId: `migrate:pc:${record.seq}` };
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_RECORD_BYTES - 1024) {
      const result = await retry(`record ${record.seq}`, () => client.stage(`migrate-pc-${record.seq}`, record.ops, { label: record.label || "import" }));
      if (!result.complete) throw new Error(`record ${record.seq}: stage incomplete`);
      staged += 1;
    } else {
      await retry(`record ${record.seq}`, async () => {
        const response = await client.request("/api/commit", { method: "POST", json: body });
        if (response.status !== 200) {
          const text = await response.text();
          const error = new Error(`HTTP ${response.status} ${text.slice(0, 300)}`);
          if (response.status < 500) { error.fatal = true; console.error(`record ${record.seq} refused: ${text.slice(0, 300)}`); process.exit(1); }
          throw error;
        }
      });
    }
    if (record.seq % 250 === 0) console.log(`  ${record.seq}/${records.length}`);
  }
  console.log(`replayed ${records.length} records (${staged} as staged parts); cloud head ${(await client.head()).seq}`);
}

const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]));
  return value;
}

async function verify() {
  const pcRecords = readPcLog();
  const pcIndex = core.createIndex();
  const pcStaged = new Map();
  pcRecords.forEach(record => core.recordEffect(record, pcStaged).forEach(op => core.applyOpToIndex(pcIndex, op)));
  const pc = core.indexToState(pcIndex);
  const client = await signIn();
  const loaded = await client.loadAll(); // checks the cloud chain
  const cloud = core.indexToState(projectRecords(loaded.records).index);
  const report = { at: new Date().toISOString(), pcRecords: pcRecords.length, cloudRecords: loaded.records.length, stores: {}, mismatches: [], attachments: {}, messagesWithAttachments: [] };

  for (const store of core.RECORD_STORES) {
    const a = new Map(pc[store].map(item => [item.id, item]));
    const b = new Map(cloud[store].map(item => [item.id, item]));
    let matching = 0;
    for (const [id, value] of a) {
      if (!b.has(id)) report.mismatches.push({ store, id, problem: "missing in the cloud" });
      else if (!same(value, b.get(id))) report.mismatches.push({ store, id, problem: "content differs" });
      else matching += 1;
    }
    for (const id of b.keys()) if (!a.has(id)) report.mismatches.push({ store, id, problem: "in the cloud but not on the PC" });
    report.stores[store] = { pc: a.size, cloud: b.size, matching };
  }
  for (const key of ["deletedChatIds", "deletedMessageIds"]) {
    const ok = same([...pc[key]].sort(), [...cloud[key]].sort());
    report.stores[key] = { pc: pc[key].length, cloud: cloud[key].length, ok };
    if (!ok) report.mismatches.push({ store: key, problem: "lists differ" });
  }
  for (const key of ["drafts", "meta"]) {
    const ok = same(pc[key], cloud[key]);
    report.stores[key] = { pc: Object.keys(pc[key]).length, cloud: Object.keys(cloud[key]).length, ok };
    if (!ok) report.mismatches.push({ store: key, problem: "differ" });
  }
  const attachmentOk = same(pc.attachments, cloud.attachments);
  if (!attachmentOk) report.mismatches.push({ store: "attachments", problem: "attachment records differ" });

  // Every attachment file: downloaded from the cloud and checked against its SHA-256 and the PC file.
  const hashes = [...new Set(Object.values(cloud.attachments).map(item => item.hash))];
  let verified = 0;
  const badFiles = [];
  for (const hash of hashes) {
    try {
      const bytes = await retry(`download ${hash}`, () => client.download(hash));
      const pcFile = fs.readFileSync(path.join(dataDir, "attachments", hash));
      if (sha256(bytes) === hash && sha256(pcFile) === hash && Buffer.compare(Buffer.from(bytes), pcFile) === 0) verified += 1;
      else badFiles.push({ hash, problem: "bytes differ" });
    } catch (error) { badFiles.push({ hash, problem: error.message }); }
  }
  report.attachments = { records: Object.keys(cloud.attachments).length, files: hashes.length, verified, badFiles };

  // Every message that points to an attachment, and whether its file exists.
  const files = new Set(hashes.filter(hash => !badFiles.some(bad => bad.hash === hash)));
  for (const message of cloud.messages) {
    for (const id of core.attachmentRefs(message)) {
      const record = cloud.attachments[id];
      report.messagesWithAttachments.push({ message: message.id, chat: message.chatId, createdAt: message.createdAt, attachment: id, fileExists: Boolean(record && files.has(record.hash)), reason: record ? (files.has(record.hash) ? null : "file failed its check") : "no attachment record (missing since before migration)" });
    }
  }
  const missing = report.messagesWithAttachments.filter(item => !item.fileExists);
  report.summary = {
    match: report.mismatches.length === 0 && badFiles.length === 0,
    messages: report.stores.messages,
    chats: report.stores.chats,
    trash: report.stores.trash,
    attachmentFilesVerified: `${verified}/${hashes.length}`,
    messagesWithAttachments: report.messagesWithAttachments.length,
    messagesWhoseFileIsMissing: missing.length,
    missingOnPcToo: missing.filter(item => !pc.attachments[item.attachment]).length
  };
  if (reportFile) fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary, null, 2));
  console.log(report.summary.match ? "RESULT: MATCH" : `RESULT: MISMATCH (${report.mismatches.length} records, ${badFiles.length} files)`);
  if (!report.summary.match) process.exitCode = 1;
}

await (command === "upload" ? upload() : verify());
