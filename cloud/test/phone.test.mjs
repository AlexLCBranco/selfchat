// SC-22d, the phone, end to end: the real app served by the Worker in the local Cloudflare runtime
// (wrangler dev: workerd, local D1, the Durable Object), driven by Playwright with a phone-sized
// touch screen. Offline send queue, offline reading, the same message sent twice, share to
// SelfChat, safety ticks, opening ready to type. Throwaway data in a temp folder, deleted after.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/auth.js";
import { makeClient, PASSWORD } from "./client.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(path.join(root, "..", "package.json"));
const { chromium, devices } = require("playwright");
const PORT = 8890 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const READER_TOKEN = crypto.randomBytes(32).toString("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PHONE = { ...devices["Pixel 7"] };
let dir, server, browser, api;
const errors = [];

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc22d-phone-"));
  execFileSync(process.execPath, [path.join(root, "scripts", "copy-app.mjs")], { stdio: "pipe" });
  const passwordHash = await hashPassword(PASSWORD);
  const readerTokens = JSON.stringify({ "pc-copy": crypto.createHash("sha256").update(READER_TOKEN).digest("hex") });
  execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "selfchat", "--local", "--persist-to", path.join(dir, "state")], { cwd: root, stdio: "pipe", env: { ...process.env, CI: "1" } });
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"), "--var", `OWNER_PASSWORD_HASH:${passwordHash}`, "--var", `READER_TOKENS:${readerTokens}`, "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe" });
  let log = "";
  server.stdout.on("data", d => { log += d; });
  server.stderr.on("data", d => { log += d; });
  for (const deadline = Date.now() + 120000; ;) {
    try { if ((await fetch(`${BASE}/api/head`)).status === 401) break; } catch (_) {}
    if (Date.now() > deadline) throw new Error(`wrangler dev did not start:\n${log}`);
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  api = makeClient(fetch, BASE);
  assert.equal((await api.login()).status, 200);
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (server) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch (_) {} } else server.kill("SIGKILL");
    await exited;
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

function watch(page) {
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => {
    if (entry.type() === "error" && !/Failed to load resource|WebSocket|ERR_INTERNET_DISCONNECTED|net::/.test(entry.text())) errors.push(entry.text());
  });
}

const appReady = page => page.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true && document.querySelector("[data-chat-open-id]"), null, { timeout: 30000 });

async function signedInPhone(options = {}) {
  const context = await browser.newContext({ ...PHONE, ...options });
  const page = await context.newPage();
  watch(page);
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  return { context, page };
}

// The offline app needs the service worker in control and this device's copy of the log written.
async function readyForOffline(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) {
    await page.reload();
    await appReady(page);
  }
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await until(page, async () => (await SelfChatDevice.loadRecords()).length > 0);
}

// Playwright's waitForFunction treats a promise as already true, so async conditions poll here.
// SC-42: the divider button is in the Backlog chat only; makes the open chat the Backlog chat
// (through the chat menu's own function: the phone shows no chat list beside the chat).
async function ensureBacklogChat(page) {
  if (await page.locator("#dividerButton").isVisible()) return;
  await page.evaluate(() => toggleChatPower("backlog", state.activeChatId));
  await page.waitForSelector("#dividerButton", { state: "visible" });
}

async function until(page, condition, arg, timeout = 15000) {
  for (const deadline = Date.now() + timeout; ;) {
    if (await page.evaluate(condition, arg).catch(() => false)) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${condition}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function records() {
  return (await api.loadAll()).records;
}
const putsOf = (all, id) => all.filter(record => record.ops.some(op => op.op === "put" && op.store === "messages" && op.value.id === id));
const messageIdOf = (page, text) => page.locator(`#messageList .message:has(.message-text:text-is("${text}"))`).getAttribute("data-message-id");

test("offline: messages and pictures sent with no connection show a clock, survive closing the app, and are stored once when the connection returns", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "before going offline");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  await readyForOffline(page);

  await context.setOffline(true);
  await page.fill("#messageInput", "typed on the train");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("typed on the train")');
  assert.equal(await page.inputValue("#messageInput"), "", "the composer is empty at once");
  await page.setInputFiles("#imageInput", { name: "dot.png", mimeType: "image/png", buffer: PNG });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .image-message img[src^='blob:']", { timeout: 10000 });
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 2, "both wait with a clock");
  const textId = await messageIdOf(page, "typed on the train");

  // Closing and reopening the app with no connection: the app and the chats come from this device.
  await page.reload();
  await appReady(page);
  await page.waitForSelector('#messageList .message-text:text-is("before going offline")');
  await page.waitForSelector('#messageList .message-text:text-is("typed on the train")');
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 2, "still waiting after reopening");
  assert.match(await page.textContent(".local-status"), /Offline/);
  assert.equal(putsOf(await records(), textId).length, 0, "nothing reached the cloud while offline");

  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  assert.doesNotMatch(await page.textContent(".local-status"), /Offline/);
  const all = await records();
  assert.equal(putsOf(all, textId).length, 1, "stored exactly once");
  const image = all.flatMap(record => record.ops).find(op => op.op === "put" && op.store === "messages" && op.value.type === "image");
  assert.ok(image, "the picture message is stored");
  assert.ok(all.flatMap(record => record.ops).some(op => op.op === "attachment" && op.value.id === image.value.imageId), "with its file");
  assert.equal(await page.evaluate(async () => (await SelfChatDevice.outboxAll()).length), 0, "the queue is empty");
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-53: a tick made offline shows its clock, is kept after a reload, and joins a change made meanwhile on another device", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "call the dentist");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  const id = await messageIdOf(page, "call the dentist");
  await page.evaluate(() => toggleChatPower("todo", state.activeChatId));
  await page.waitForSelector(`[data-message-id="${id}"] > .todo-tick`);
  await readyForOffline(page);
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.store === "chats" && op.value?.todo)));
  const stored = async () => putsOf(await records(), id).at(-1).ops.find(op => op.value?.id === id).value;

  await context.setOffline(true);
  await page.click(`[data-message-id="${id}"] > .todo-tick`);
  await page.waitForSelector(`.todo-fold:text-is("Done · 1")`);
  // A message written and ticked with no connection: both wait.
  await page.fill("#messageInput", "written on the train");
  await page.press("#messageInput", "Enter");
  const second = await messageIdOf(page, "written on the train");
  await page.click(`[data-message-id="${second}"] > .todo-tick`);
  await page.reload();
  await appReady(page);
  await page.click(`.todo-fold:text-is("Done · 2")`);
  assert.equal(await page.locator("#messageList .todo-done .delivery-status.pending").count(), 2, "both ticks are still here, with a clock");
  assert.equal("doneAt" in await stored(), false, "nothing reached the cloud");

  // Meanwhile another device changes the text of the same message.
  const changed = { ...await stored(), text: "call the dentist at 9", editedAt: new Date().toISOString() };
  assert.equal((await api.commit([{ op: "put", store: "messages", value: changed }], { clientId: `other-device-${id}` })).status, 200);
  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 40000 });
  const final = await stored();
  assert.ok(final.doneAt, "the tick is stored");
  assert.equal(final.text, "call the dentist at 9", "the other device's edit is kept");
  assert.ok(putsOf(await records(), second).at(-1).ops[0].value.doneAt);
  await page.waitForSelector(`[data-message-id="${id}"] .message-text:text-is("call the dentist at 9")`);
  assert.equal(await page.evaluate(() => localStorage.getItem("selfchat-queued-edits-v1")), null, "nothing waits any more");
  await page.evaluate(() => toggleChatPower("todo", state.activeChatId));
  await page.waitForSelector(".todo-tick", { state: "detached" });
  await context.close();
  assert.deepEqual(errors, []);
});

test("background send: with SelfChat closed, the service worker sends what waits once the connection returns", async () => {
  const { context, page } = await signedInPhone();
  await readyForOffline(page);
  // The browser would start its own background send at any moment; here only the test starts it.
  await page.evaluate(() => { SyncManager.prototype.register = async () => {}; });
  await context.setOffline(true);
  await page.fill("#messageInput", "sent while closed");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.pending");
  const id = await messageIdOf(page, "sent while closed");
  await page.close(); // SelfChat is closed; only its service worker remains
  await context.setOffline(false);
  const [worker] = context.serviceWorkers();
  assert.ok(worker, "the service worker is running");
  // What the browser's Background Sync event runs.
  const result = await worker.evaluate(() => sendQueued().then(value => ({ waiting: value.waiting, sent: value.sent })));
  assert.deepEqual(result, { waiting: false, sent: 1 });
  assert.equal(putsOf(await records(), id).length, 1, "stored once");
  assert.equal(await worker.evaluate(async () => (await SelfChatDevice.outboxAll()).length), 0);
  const reopened = await context.newPage();
  watch(reopened);
  await reopened.goto(BASE);
  await appReady(reopened);
  await reopened.waitForSelector(`#messageList [data-message-id="${id}"] .delivery-status.seen`);
  await context.close();
  assert.deepEqual(errors, []);
});

test("the same message sent twice is stored once: the cloud stored it but the answer was lost", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  let lost = 0;
  await page.route("**/api/commit", async route => {
    if (lost === 0 && route.request().postData()?.includes("answer lost")) {
      lost += 1;
      await route.fetch(); // the cloud stores it...
      await route.abort("connectionreset"); // ...and the answer never arrives
      return;
    }
    await route.continue();
  });
  await page.fill("#messageInput", "answer lost");
  await page.press("#messageInput", "Enter");
  const id = await messageIdOf(page, "answer lost");
  await page.waitForSelector("#messageList .delivery-status.pending");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  assert.equal(lost, 1);
  assert.equal(putsOf(await records(), id).length, 1, "one record, not two");
  await context.close();
  assert.deepEqual(errors, []);
});

test("a message waiting with its clock cannot be edited or deleted until it is stored", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  await context.setOffline(true);
  await page.fill("#messageInput", "not stored yet");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.pending");
  const id = await messageIdOf(page, "not stored yet");
  await page.evaluate(messageId => {
    state.messages = state.messages.map(message => message.id === messageId ? { ...message, text: "changed" } : message);
    return saveState().catch(error => error.code);
  }, id).then(code => assert.equal(code, "QUEUED"));
  assert.equal(await page.locator('#messageList .message-text:text-is("not stored yet")').count(), 1, "the waiting message is unchanged");
  await context.close();
});

test("share to SelfChat: shared text, link and picture land in the chosen chat's composer, ready to send", async () => {
  const { context, page } = await signedInPhone();
  await readyForOffline(page);
  const target = await page.evaluate(async png => {
    const form = new FormData();
    form.append("title", "A page");
    form.append("text", "look at this");
    form.append("url", "https://example.com/story");
    form.append("files", new File([Uint8Array.from(atob(png), c => c.charCodeAt(0))], "shared.png", { type: "image/png" }));
    const response = await fetch("/share-target", { method: "POST", body: form });
    return response.url;
  }, PNG.toString("base64"));
  assert.match(target, /\?share=share-/);
  await page.goto(target);
  await appReady(page);
  await page.waitForSelector("#shareDialog[open]");
  assert.match(await page.textContent("#shareSummary"), /1 file/);
  await page.click('[data-share-chat-id="unsorted"]');
  await page.waitForFunction(() => !document.querySelector("#shareDialog").open);
  assert.equal(await page.inputValue("#messageInput"), "look at this\nhttps://example.com/story");
  await page.waitForSelector("#imagePreviewTray:not([hidden]) .pending-image img");
  assert.ok(!page.url().includes("share="), "the share id leaves the address");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .image-message")].some(article => article.textContent.includes("look at this")), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 15000 });
  assert.equal(await page.evaluate(async () => (await SelfChatDevice.outboxAll()).length), 0);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-30: a batch divider sent with no connection waits with a clock, numbers what follows, and is stored once as a message", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "online before the batch");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  await ensureBacklogChat(page);
  await readyForOffline(page);

  await context.setOffline(true);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider .delivery-status.pending");
  await page.fill("#messageInput", "batch item offline");
  await page.press("#messageInput", "Enter");
  const id = await messageIdOf(page, "batch item offline");
  assert.equal(await page.textContent(`#messageList [data-message-id="${id}"] > .batch-number`), "1");
  assert.equal(await page.textContent("#messageList .batch-divider .batch-summary"), "Batch · 1 item");

  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const dividers = (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.type === "divider");
  assert.equal(dividers.length, 1, "the divider is stored once");
  await page.reload();
  await appReady(page);
  await page.waitForSelector('#messageList .message-text:text-is("batch item offline")');
  assert.equal(await page.textContent(`#messageList [data-message-id="${id}"] > .batch-number`), "1");
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-31: a project chip set on the phone is stored on the message, kept offline and after reopening, and copied with the batch", async () => {
  const context = await browser.newContext({ ...PHONE });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
  });
  const page = await context.newPage();
  watch(page);
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  await ensureBacklogChat(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .batch-divider")].at(-1)?.querySelector(".delivery-status.seen"), null, { timeout: 30000 });
  for (const text of ["chip item a", "chip item b"]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const a = await messageIdOf(page, "chip item a");
  const b = await messageIdOf(page, "chip item b");
  const chipOf = id => `#messageList [data-message-id="${id}"] > .message-foot > [data-project-chip]`;
  const copy = async () => {
    await page.locator("#messageList .batch-divider").last().locator("[data-batch-copy]").click();
    return page.evaluate(() => window.__copied.at(-1));
  };

  // One tap on the chip (shown without hover on a touch screen), one tap on the project.
  assert.equal(await page.$eval(chipOf(a), chip => getComputedStyle(chip).opacity !== "0"), true, "the empty chip is visible on a phone");
  await page.tap(chipOf(a));
  await page.tap('#projectPicker [data-project-choice="Gauntlet"]');
  await page.waitForSelector(`${chipOf(a)}.set:text-is("Gauntlet")`);
  for (const deadline = Date.now() + 10000; ;) {
    const stored = (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.id === a).at(-1);
    if (stored?.value.project === "Gauntlet") break;
    if (Date.now() > deadline) throw new Error("the project was not stored on the message");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.equal(await copy(), "new feature backlog batch\n\n1. [Gauntlet] chip item a\n2. chip item b");

  // Offline and reopened: the chip comes from this device's copy and is still copied.
  await readyForOffline(page);
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.project === "Gauntlet")));
  await context.setOffline(true);
  await page.reload();
  await appReady(page);
  await page.waitForSelector(`${chipOf(a)}.set:text-is("Gauntlet")`);
  assert.equal(await copy(), "new feature backlog batch\n\n1. [Gauntlet] chip item a\n2. chip item b");
  // Offline is send-only: a chip cannot be set until the connection returns, and does not pretend it was.
  await page.tap(chipOf(b));
  await page.tap('#projectPicker [data-project-choice="FootyKit"]');
  await page.waitForFunction(() => /could not be saved/.test(document.querySelector("#toast")?.textContent || ""));
  assert.equal(await page.locator(`${chipOf(b)}.set`).count(), 0);
  await context.setOffline(false);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-32: a kind chip tapped on the phone is stored on the message, kept offline and after reopening, and copied after the project", async () => {
  const context = await browser.newContext({ ...PHONE });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
  });
  const page = await context.newPage();
  watch(page);
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  await ensureBacklogChat(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .batch-divider")].at(-1)?.querySelector(".delivery-status.seen"), null, { timeout: 30000 });
  for (const text of ["kind item a", "kind item b", "kind item c"]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const a = await messageIdOf(page, "kind item a");
  const b = await messageIdOf(page, "kind item b");
  const c = await messageIdOf(page, "kind item c");
  const kindOf = id => `#messageList [data-message-id="${id}"] > .message-foot > [data-kind-chip]`;
  const copy = async () => {
    await page.locator("#messageList .batch-divider").last().locator("[data-batch-copy]").click();
    return page.evaluate(() => window.__copied.at(-1));
  };
  const storedKind = async id => (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.id === id).at(-1)?.value.kind;

  // Build is the start value: the empty chip is there to tap on a touch screen, and copies as nothing.
  assert.equal(await page.$eval(kindOf(a), chip => getComputedStyle(chip).opacity !== "0"), true, "the empty kind chip is visible on a phone");
  assert.equal(await copy(), "new feature backlog batch\n\n1. kind item a\n2. kind item b\n3. kind item c");
  // One tap each: a → Idea; b → Idea → Question (with a project); c Idea → Question → Build.
  await page.tap(kindOf(a));
  await page.waitForSelector(`${kindOf(a)}.set:text-is("Idea")`);
  await page.tap(`#messageList [data-message-id="${b}"] > .message-foot > [data-project-chip]`);
  await page.tap('#projectPicker [data-project-choice="Gauntlet"]');
  await page.waitForSelector(`#messageList [data-message-id="${b}"] > .message-foot > [data-project-chip].set`);
  await page.tap(kindOf(b));
  await page.waitForSelector(`${kindOf(b)}.set:text-is("Idea")`);
  await page.tap(kindOf(b));
  await page.waitForSelector(`${kindOf(b)}.set:text-is("Question")`);
  for (const label of ["Idea", "Question"]) {
    await page.tap(kindOf(c));
    await page.waitForSelector(`${kindOf(c)}.set:text-is("${label}")`);
  }
  await page.tap(kindOf(c));
  await page.waitForSelector(`${kindOf(c)}:not(.set)`, { state: "attached" });
  for (const deadline = Date.now() + 10000; ;) {
    if (await storedKind(a) === "idea" && await storedKind(b) === "question" && (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.value?.id === c).length >= 4) break;
    if (Date.now() > deadline) throw new Error("the kinds were not stored on the messages");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.equal(await storedKind(c), undefined, "Build is stored as no field");
  assert.equal(await copy(), "new feature backlog batch\n\n1. [idea] kind item a\n2. [Gauntlet] [question] kind item b\n3. kind item c");

  // Offline and reopened: the kinds come from this device's copy and are still copied.
  await readyForOffline(page);
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.kind === "question")));
  await context.setOffline(true);
  await page.reload();
  await appReady(page);
  await page.waitForSelector(`${kindOf(b)}.set:text-is("Question")`);
  assert.equal(await page.textContent(kindOf(a)), "Idea");
  assert.equal(await copy(), "new feature backlog batch\n\n1. [idea] kind item a\n2. [Gauntlet] [question] kind item b\n3. kind item c");
  // Offline is send-only: a kind cannot be set until the connection returns, and does not pretend it was.
  await page.tap(kindOf(c));
  await page.waitForFunction(() => /Kind could not be saved/.test(document.querySelector("#toast")?.textContent || ""));
  assert.equal(await page.locator(`${kindOf(c)}.set`).count(), 0);
  await context.setOffline(false);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-33: a receipt pasted on the phone tags each item, is stored on the messages, and shows offline after reopening; offline it is refused", async () => {
  const { context, page } = await signedInPhone();
  await ensureBacklogChat(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .batch-divider")].at(-1)?.querySelector(".delivery-status.seen"), null, { timeout: 30000 });
  for (const text of ["receipt item a", "receipt item b", "receipt item c"]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const ids = await Promise.all(["a", "b", "c"].map(letter => messageIdOf(page, `receipt item ${letter}`)));
  const dividerId = await page.locator("#messageList .batch-divider").last().getAttribute("data-message-id");
  const tagsOf = id => page.locator(`#messageList [data-message-id="${id}"] .receipt-tag`).allTextContents();
  const status = () => page.locator("#messageList .batch-divider").last().locator(".batch-receipt");
  const paste = async text => {
    await page.locator("#messageList .batch-divider").last().locator("[data-batch-receipt]").tap();
    await page.waitForSelector("#receiptDialog[open]");
    await page.fill("#receiptInput", text);
    await page.tap('#receiptForm button[type="submit"]');
  };
  const stored = async id => (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.id === id).at(-1)?.value;

  await paste("Done, here is the table.\n\nRECEIPT 2026-12-14\n1 → selfchat SC-40\n3 → not recorded: question");
  await page.waitForSelector("#receiptDialog", { state: "hidden" });
  await page.waitForSelector(`#messageList [data-message-id="${ids[2]}"] .receipt-tag`);
  assert.deepEqual(await tagsOf(ids[0]), ["SC-40"]);
  assert.deepEqual(await tagsOf(ids[1]), []);
  assert.deepEqual(await tagsOf(ids[2]), ["question"]);
  assert.equal(await status().textContent(), "3 sent · 2 accounted for · 2 not accounted for");
  for (const deadline = Date.now() + 10000; ;) {
    if ((await stored(ids[0]))?.became === "selfchat SC-40" && (await stored(ids[2]))?.became === "not recorded: question" && (await stored(dividerId))?.receiptDay === "2026-12-14") break;
    if (Date.now() > deadline) throw new Error("the receipt was not stored on the messages");
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  // Offline and reopened: the tags and the count come from this device's copy.
  await readyForOffline(page);
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.receiptDay === "2026-12-14")));
  await context.setOffline(true);
  await page.reload();
  await appReady(page);
  await page.waitForSelector(`#messageList [data-message-id="${ids[0]}"] .receipt-tag`);
  assert.deepEqual(await tagsOf(ids[2]), ["question"]);
  assert.equal(await status().textContent(), "3 sent · 2 accounted for · 2 not accounted for");
  // Offline is send-only: a newer receipt is refused, says so, and nothing changes.
  await paste("RECEIPT 2026-12-15\n1 → selfchat SC-41\n2 → selfchat SC-42\n3 → selfchat SC-43");
  await page.waitForSelector("#receiptError:not([hidden])");
  assert.match(await page.textContent("#receiptError"), /could not be saved/);
  assert.deepEqual(await tagsOf(ids[0]), ["SC-40"]);
  assert.deepEqual(await tagsOf(ids[1]), []);
  await context.setOffline(false);
  await context.close();
  assert.equal((await stored(ids[0])).became, "selfchat SC-40");
  assert.deepEqual(errors, []);
});

test("SC-34: Copy batch on the phone marks the batch sent in the cloud log; offline it shows sent and \"1 new since sent\"; offline marks are refused", async () => {
  const context = await browser.newContext({ ...PHONE });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
  });
  const page = await context.newPage();
  watch(page);
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  await ensureBacklogChat(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .batch-divider")].at(-1)?.querySelector(".delivery-status.seen"), null, { timeout: 30000 });
  const last = () => page.locator("#messageList .batch-divider").last();
  const dividerId = await last().getAttribute("data-message-id");
  assert.equal(await last().locator(".batch-state").textContent(), "Open");
  for (const text of ["sent item a", "sent item b"]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const stored = async () => (await records()).flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.id === dividerId).at(-1)?.value;
  const day = await page.evaluate(() => SelfChatAppCore.chatDayDate(new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
  const stateIs = text => page.waitForFunction(([id, expected]) => document.querySelector(`#messageList [data-message-id="${id}"] .batch-state`)?.textContent === expected, [dividerId, text]);

  await last().locator("[data-batch-copy]").tap();
  await stateIs(`Sent ${day}`);
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. sent item a\n2. sent item b");
  for (const deadline = Date.now() + 10000; ;) {
    if (Date.parse((await stored())?.sentAt) > 0) break;
    if (Date.now() > deadline) throw new Error("the send was not stored on the divider");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const sentAt = (await stored()).sentAt;
  await page.fill("#messageInput", "sent item c");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  await page.waitForFunction(id => document.querySelector(`#messageList [data-message-id="${id}"] .batch-new`)?.textContent === "1 new since sent", dividerId);

  // Offline and reopened: the state comes from this device's copy.
  await readyForOffline(page);
  await until(page, async sent => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.sentAt === sent)), sentAt);
  // The device copy catches up on its own: wait for the item written after the send too.
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.text === "sent item c")));
  await context.setOffline(true);
  await page.reload();
  await appReady(page);
  await stateIs(`Sent ${day}`);
  assert.equal(await last().locator(".batch-new").textContent(), "1 new since sent");
  // Offline: the batch is still copied, but not marked sent, and says so; "Sent" cannot be undone either.
  await last().locator("[data-batch-copy]").tap();
  await page.waitForFunction(() => /not marked sent/.test(document.querySelector("#toast")?.textContent || ""));
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. sent item a\n2. sent item b\n3. sent item c");
  assert.equal(await last().locator(".batch-new").textContent(), "1 new since sent");
  await last().locator("button.batch-state").tap();
  await page.waitForFunction(() => /Could not be marked open/.test(document.querySelector("#toast")?.textContent || ""));
  await stateIs(`Sent ${day}`);
  await context.setOffline(false);
  await context.close();
  assert.equal((await stored()).sentAt, sentAt);
  assert.deepEqual(errors, []);
});

test("SC-63: on the phone Copy batch also saves the pictures; offline it saves what this device holds and says the batch was not marked sent", async () => {
  const context = await browser.newContext({ ...PHONE, acceptDownloads: true });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
  });
  const page = await context.newPage();
  watch(page);
  const names = [];
  page.on("download", download => names.push(download.suggestedFilename()));
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  await ensureBacklogChat(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .batch-divider")].at(-1)?.querySelector(".delivery-status.seen"), null, { timeout: 30000 });
  await page.setInputFiles("#imageInput", { name: "dot.png", mimeType: "image/png", buffer: PNG });
  await page.fill("#messageInput", "phone shot");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("phone shot")');
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const last = () => page.locator("#messageList .batch-divider").last();
  const toastIs = text => page.waitForFunction(expected => document.querySelector("#toast span")?.textContent === expected, text);
  const list = "new feature backlog batch\n\n1. phone shot (img 1)";

  await last().locator("[data-batch-copy]").tap();
  await toastIs("Copied 1 item · saved 1 picture to Downloads: drag it into the chat together");
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), list);
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png"]);

  // Reopened once online, so this device keeps the picture; then offline and reopened: the list and
  // the picture come from its own copy.
  await readyForOffline(page);
  await page.reload();
  await appReady(page);
  await until(page, async () => {
    const message = state.messages.find(item => item.caption === "phone shot");
    const file = attachmentIndex()[SelfChatAppCore.messageImages(message)[0].imageId];
    return Boolean((await SelfChatDevice.getFile(file.hash))?.blob);
  });
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => record.ops.some(op => op.op === "put" && op.value?.caption === "phone shot")));
  await context.setOffline(true);
  await page.reload();
  await appReady(page);
  await last().locator("[data-batch-copy]").tap();
  await toastIs("Copied 1 item · saved 1 picture to Downloads: drag it into the chat together · not marked sent (needs a connection)");
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), list);
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png", "img 1.png"]);
  await context.setOffline(false);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-35: on the phone a key asks before it is saved, also offline and for shared text; Don't save keeps it in the composer and nothing reaches the cloud, Save anyway queues it", async () => {
  const { fake } = require("./tests/fake-keys.js");
  const kept = fake.github();
  const saved = fake.cloudflare();
  const shared = fake.slack();
  const { context, page } = await signedInPhone();
  const dialogOpen = () => page.evaluate(() => document.querySelector("#confirmationDialog").open);
  const closed = () => page.waitForFunction(() => !document.querySelector("#confirmationDialog").open);

  await page.fill("#messageInput", "Lakers 118-112, LeBron 40");
  await page.press("#messageInput", "Enter");
  assert.equal(await page.inputValue("#messageInput"), "", "an ordinary message leaves the composer in the same key press");
  assert.equal(await dialogOpen(), false);
  await page.waitForSelector('#messageList .message:has(.message-text:text-is("Lakers 118-112, LeBron 40")) .delivery-status.seen');
  await readyForOffline(page);

  await context.setOffline(true);
  await page.fill("#messageInput", `github ${kept}`);
  await page.tap("#sendButton");
  await page.waitForSelector("#confirmationDialog[open]");
  assert.equal(await page.textContent("#confirmationTitle"), "This looks like a password or key");
  assert.equal(await page.textContent("#confirmActionButton"), "Save anyway");
  await page.tap("#cancelConfirmationButton");
  await closed();
  assert.equal(await page.inputValue("#messageInput"), `github ${kept}`, "Don't save keeps the text");
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 0);
  assert.equal(await page.evaluate(async () => (await SelfChatDevice.outboxAll()).length), 0, "nothing queued");

  await page.fill("#messageInput", saved);
  await page.tap("#sendButton");
  await page.waitForSelector("#confirmationDialog[open]");
  await page.tap("#confirmActionButton");
  await page.waitForSelector(`#messageList .message:has(.message-text:text-is("${saved}")) .delivery-status.pending`);
  assert.equal(await page.inputValue("#messageInput"), "");
  assert.equal(await page.evaluate(async () => (await SelfChatDevice.outboxAll()).length), 1, "queued offline");

  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const id = await messageIdOf(page, saved);
  assert.equal(putsOf(await records(), id).length, 1, "stored once, unchanged");

  // Shared text (SC-26) lands in the composer; sending it asks.
  await page.fill("#messageInput", "");
  await page.waitForTimeout(700);
  const target = await page.evaluate(async text => {
    const form = new FormData();
    form.append("text", text);
    return (await fetch("/share-target", { method: "POST", body: form })).url;
  }, `slack bot ${shared}`);
  await page.goto(target);
  await appReady(page);
  await page.waitForSelector("#shareDialog[open]");
  await page.click('[data-share-chat-id="unsorted"]');
  await page.waitForFunction(() => !document.querySelector("#shareDialog").open);
  assert.equal(await page.inputValue("#messageInput"), `slack bot ${shared}`);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#confirmationDialog[open]");
  await page.keyboard.press("Escape");
  await closed();
  assert.equal(await page.inputValue("#messageInput"), `slack bot ${shared}`, "Escape keeps the shared text");

  await page.waitForTimeout(1000);
  const log = JSON.stringify(await records());
  assert.equal(log.includes(kept), false, "the key from Don't save is not in the cloud log, not even as a draft");
  assert.equal(log.includes(shared), false, "the shared key is not in the cloud log, not even as a draft");
  await context.close();
  assert.deepEqual(errors, []);
});

test("ticks (SC-29): a yellow clock until stored, then the yellow double seen tick, on text and pictures; no other tick", async () => {
  const YELLOW = "rgb(255, 213, 79)";
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  // Slow the cloud down so the clock can be seen before the cloud confirms.
  await page.route("**/api/commit", async route => { await new Promise(resolve => setTimeout(resolve, 800)); await route.continue(); });
  await page.fill("#messageInput", "tick check");
  await page.press("#messageInput", "Enter");
  const id = await messageIdOf(page, "tick check");
  const meta = `#messageList [data-message-id="${id}"] .delivery-status`;
  await page.waitForSelector(`${meta}.pending`);
  assert.equal(await page.$eval(`${meta}.pending`, item => getComputedStyle(item).color), YELLOW, "the clock is yellow");
  await page.waitForSelector(`${meta}.seen`);
  assert.equal(await page.$eval(`${meta}.seen`, item => getComputedStyle(item).color), YELLOW, "the seen tick is yellow");
  assert.equal(await page.$eval(`${meta}.seen`, item => item.querySelectorAll("path").length), 2, "a double tick");
  assert.equal(await page.getAttribute(`${meta}.seen`, "aria-label"), "Seen");

  // A picture gets the same two states.
  await page.setInputFiles("#imageInput", { name: "dot.png", mimeType: "image/png", buffer: PNG });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .image-message .delivery-status.pending");
  await page.waitForSelector("#messageList .image-message .delivery-status.seen");
  await page.unroute("**/api/commit");

  // A backup outside the cloud catching up changes nothing: still the same seen tick.
  const head = await api.head();
  const response = await fetch(`${BASE}/api/reader/synced`, { method: "POST", headers: { authorization: `Bearer ${READER_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ seq: head.seq, hash: head.hash }) });
  assert.equal(response.status, 200);
  await page.evaluate(() => refreshServerStatus());
  await page.waitForTimeout(300);
  assert.equal(await page.locator(`${meta}.seen`).count(), 1);

  // No other tick style anywhere: on the page, and in the stylesheet.
  assert.equal(await page.locator("#messageList .delivery-status:not(.pending):not(.seen)").count(), 0);
  const selectors = await page.evaluate(() => [...document.styleSheets].flatMap(sheet => [...sheet.cssRules].flatMap(function walk(rule) {
    return [rule.selectorText || "", ...[...(rule.cssRules || [])].flatMap(walk)];
  })).filter(selector => selector.includes("delivery-status")));
  assert.ok(selectors.length > 0);
  selectors.forEach(selector => assert.match(selector, /^\.message-meta \.delivery-status(\.pending|\.seen)?$/, `unexpected tick style: ${selector}`));
  await context.close();
  assert.deepEqual(errors, []);
});

test("opens ready to type: the last chat with the composer focused; the app is installable", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  await page.evaluate(() => {
    const chat = { id: "phone-chat", name: "Phone", emoji: "📱", createdAt: new Date().toISOString() };
    state.chats.push(chat);
    return saveState().then(() => renderChats());
  });
  await page.click("#backToChatsButton");
  await page.click('[data-chat-open-id="phone-chat"]');
  await page.reload();
  await appReady(page);
  // If the new chat was not yet in this device's copy, the app opens it as soon as the cloud has answered.
  await page.waitForFunction(() => state.activeChatId === "phone-chat", null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => document.activeElement?.id), "messageInput");
  assert.equal(await page.getAttribute("#messageInput", "enterkeyhint"), "send");
  assert.equal(await page.isVisible("#messageInput"), true, "the composer is on screen at phone width");
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href, { credentials: "include" })).json());
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.type === "image/png"));
  assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"));
  assert.equal(manifest.share_target.action, "./share-target");
  for (const icon of ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"]) {
    const status = await page.evaluate(async file => (await fetch(file)).status, `${icon}?v=1`);
    assert.equal(status, 200, icon);
  }
  await context.close();
  assert.deepEqual(errors, []);
});

test("the phone layout fits: nothing wider than the screen, the composer above the bottom edge", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `page is ${overflow}px wider than the screen`);
  const composer = await page.locator(".composer").boundingBox();
  const viewport = page.viewportSize();
  assert.ok(composer && composer.y + composer.height <= viewport.height + 1, "composer inside the screen");
  const font = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#messageInput")).fontSize));
  assert.ok(font >= 16, "16px text so the phone does not zoom into the box");
  // SELFCHAT_SHOT_DIR=<folder> keeps screenshots to look at (conversation and chat list).
  const shots = process.env.SELFCHAT_SHOT_DIR;
  if (shots) {
    await page.fill("#messageInput", "A message on the phone, long enough to wrap onto a second line in the bubble");
    await page.press("#messageInput", "Enter");
    await page.waitForSelector("#messageList .delivery-status.seen");
    await page.screenshot({ path: path.join(shots, "phone-conversation.png") });
    await page.click("#backToChatsButton");
    await page.screenshot({ path: path.join(shots, "phone-chats.png") });
  }
  await context.close();
});

test("with a slow cloud (1 s per request) a sent message shows at once and a reopened app shows its chats without waiting for the cloud", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  await page.fill("#messageInput", "warm up");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  await until(page, async () => (await SelfChatDevice.loadRecords()).length >= (await (await fetch("/api/head")).json()).seq);
  await page.route("**/api/**", async route => { await new Promise(resolve => setTimeout(resolve, 1000)); await route.continue().catch(() => {}); });

  const sendMs = await page.evaluate(() => new Promise(resolve => {
    const box = document.querySelector("#messageInput");
    box.value = "slow cloud send";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    const start = performance.now();
    const seen = new MutationObserver(() => {
      if ([...document.querySelectorAll("#messageList .message-text")].some(node => node.textContent === "slow cloud send")) { seen.disconnect(); resolve(performance.now() - start); }
    });
    seen.observe(document.querySelector("#messageList"), { childList: true, subtree: true });
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  }));
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  await until(page, async () => (await SelfChatDevice.loadRecords()).some(record => JSON.stringify(record.ops).includes("slow cloud send")));

  const start = Date.now();
  await page.reload({ waitUntil: "commit" });
  const shown = () => page.evaluate(() => [...document.querySelectorAll("#messageList .message-text")].some(node => node.textContent === "slow cloud send") && document.querySelector("#storageScreen").hidden).catch(() => false);
  while (!await shown()) {
    if (Date.now() - start > 30000) throw new Error("the reopened app never showed the message");
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const openMs = Date.now() - start;
  console.log(`slow cloud: message shown ${Math.round(sendMs)} ms after Enter; chats shown ${openMs} ms after reopening`);
  assert.ok(sendMs < 200, `sent message took ${Math.round(sendMs)} ms to show`);
  assert.ok(openMs < 1500, `reopened app took ${openMs} ms to show its chats (each cloud request takes 1 s)`);
  await context.close();
});

// SC-56: sending on the phone. The keyboard is up (a short screen); every painted frame is watched.
// The on-screen keyboard closes the moment the typing box loses focus, so a blur, even one that is
// put right a few milliseconds later, is the keyboard closing and opening again.
async function watchSending(page) {
  await page.evaluate(() => {
    const stage = document.querySelector("#messageStage");
    const list = document.querySelector("#messageList");
    const box = document.querySelector("#messageInput");
    const seen = window.__sending = { blurs: 0, gaps: [], tops: [], doubles: 0, removed: 0, on: true };
    box.addEventListener("blur", () => { if (seen.on) seen.blurs += 1; });
    new MutationObserver(changes => changes.forEach(change => change.removedNodes.forEach(node => { if (seen.on && node.matches?.("[data-message-id]")) seen.removed += 1; }))).observe(list, { childList: true });
    const frame = () => {
      if (!seen.on) return;
      // After the frame's own callbacks: what was painted.
      setTimeout(() => {
        seen.gaps.push(Math.round(stage.scrollHeight - stage.scrollTop - stage.clientHeight));
        seen.tops.push(Math.round(stage.scrollTop));
        const ids = [...list.querySelectorAll("[data-message-id]")].map(node => node.dataset.messageId);
        if (new Set(ids).size !== ids.length) seen.doubles += 1;
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

test("SC-56: sending on the phone keeps the keyboard open and the list still at the bottom, online and offline, with the button and with Enter", async () => {
  const { context, page } = await signedInPhone();
  for (let index = 1; index <= 14; index += 1) {
    await page.fill("#messageInput", `history ${index}`);
    await page.press("#messageInput", "Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0);
  await readyForOffline(page);
  const full = page.viewportSize();
  const bottomGap = () => page.evaluate(() => { const stage = document.querySelector("#messageStage"); return Math.round(stage.scrollHeight - stage.scrollTop - stage.clientHeight); });

  // The keyboard comes up: the page gets shorter and the newest message must stay in view.
  assert.ok(await bottomGap() <= 1);
  await page.tap("#messageInput");
  await page.setViewportSize({ width: full.width, height: full.height - 330 });
  await page.waitForTimeout(300);
  const afterKeyboard = await bottomGap();

  const results = {};
  for (const mode of ["online", "offline"]) {
    await context.setOffline(mode === "offline");
    for (const how of ["button", "enter"]) {
      await page.evaluate(() => { const stage = document.querySelector("#messageStage"); stage.scrollTop = stage.scrollHeight; });
      await watchSending(page);
      const texts = [1, 2, 3].map(index => `${mode} ${how} ${index}${index === 2 ? " with enough words to need more lines in the box and a tall bubble".repeat(4) : ""}`);
      for (const text of texts) {
        await page.locator("#messageInput").pressSequentially(text.slice(0, 9));
        await page.waitForTimeout(600); // a pause while typing: the draft is saved
        await page.locator("#messageInput").pressSequentially(text.slice(9));
        if (how === "button") await page.tap("#sendButton"); else await page.keyboard.press("Enter");
      }
      await page.waitForTimeout(1500); // the answer, the tick and the draft save after it
      const seen = await page.evaluate(() => { window.__sending.on = false; return window.__sending; });
      results[`${mode} ${how}`] = {
        blurs: seen.blurs, worstGap: Math.max(...seen.gaps), upwards: seen.tops.filter((top, index) => index && top < seen.tops[index - 1] - 1).length, doubles: seen.doubles, removed: seen.removed,
        focus: await page.evaluate(() => document.activeElement?.id), gap: await bottomGap(),
        copies: await Promise.all(texts.map(text => page.locator(`#messageList .message-text:text-is("${text}")`).count()))
      };
    }
  }
  if (process.env.SC56_LOG) console.log("after keyboard", afterKeyboard, JSON.stringify(results, null, 1));
  assert.ok(afterKeyboard <= 1, `the keyboard covers ${afterKeyboard}px of the newest messages`);
  for (const [name, result] of Object.entries(results)) {
    assert.deepEqual({ ...result, worstGap: result.worstGap <= 1, gap: result.gap <= 1 }, { blurs: 0, worstGap: true, upwards: 0, doubles: 0, removed: 0, focus: "messageInput", gap: true, copies: [1, 1, 1] }, name);
  }
  await context.close();
});
