// SC-40 and SC-41, end to end: the real app served by the Worker in the local Cloudflare runtime
// (wrangler dev: workerd, local D1, the Durable Object), driven by Playwright with a phone-sized
// touch screen. Several pictures in one message, stored all or nothing, online and offline.
// Throwaway data in a temp folder, deleted after.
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
const PORT = 9090 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const READER_TOKEN = crypto.randomBytes(32).toString("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PHONE = { ...devices["Pixel 7"] };
let dir, server, browser, api;
const errors = [];

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc40-"));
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

// Three different pictures, made in the page; new ones on every call (the cloud keeps one copy of a file).
let drawn = 0;
async function pictures(page) {
  drawn += 1;
  const list = await page.evaluate(seed => ["#c0392b", "#27ae60", "#2980b9"].map(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = 40 + seed; canvas.height = 30;
    const context = canvas.getContext("2d");
    context.fillStyle = colour; context.fillRect(0, 0, 40 + seed, 30);
    return canvas.toDataURL("image/png").split(",")[1];
  }), drawn);
  return list.map((b64, index) => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(b64, "base64") }));
}

const allOps = all => all.flatMap(record => record.ops);
const messagePuts = (all, caption) => all.filter(record => record.ops.some(op => op.op === "put" && op.store === "messages" && op.value.caption === caption));
const gridCount = (page, caption) => page.locator(`#messageList .image-message:has(.image-caption:text-is("${caption}")) .message-media-grid .message-media`).count();

async function sendPictures(page, caption) {
  await page.setInputFiles("#imageInput", await pictures(page));
  await page.waitForSelector("#imagePreviewTray:not([hidden])");
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .image-caption:text-is("${caption}")`);
}

// The record that stored the message holds the message and all three files: one change, all or nothing.
function assertStoredWhole(all, caption) {
  const records = messagePuts(all, caption);
  assert.equal(records.length, 1, "stored exactly once");
  const message = records[0].ops.find(op => op.op === "put").value;
  assert.deepEqual(message.images.map(image => image.imageName), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  const files = new Set(records[0].ops.filter(op => op.op === "attachment").map(op => op.value.id));
  assert.deepEqual(message.images.map(image => files.has(image.imageId)), [true, true, true], "the same record holds every file");
  return message;
}

test("SC-40 online: text + 3 pictures is one message with one clock, stored in one record with its 3 files; reopening shows 3 pictures in order", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  await page.route("**/api/commit", async route => { await new Promise(resolve => setTimeout(resolve, 600)); await route.continue(); });
  await sendPictures(page, "online three");
  assert.equal(await page.locator('#messageList .image-message:has(.image-caption:text-is("online three")) .delivery-status.pending').count(), 1, "one clock for the whole message");
  await page.waitForSelector('#messageList .image-message:has(.image-caption:text-is("online three")) .delivery-status.seen', { timeout: 30000 });
  await page.unroute("**/api/commit");
  assertStoredWhole(await records(), "online three");
  await page.reload();
  await appReady(page);
  await page.waitForFunction(caption => [...document.querySelectorAll("#messageList .image-message")].find(article => article.querySelector(".image-caption")?.textContent === caption)?.querySelectorAll(".message-media-grid .message-media:not([hidden])").length === 3, "online three", { timeout: 15000 });
  assert.deepEqual(await page.$$eval("#messageList .message-media-grid .message-media", images => images.map(image => image.alt)), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-40 offline: text + 3 pictures waits as one message with its clock, survives a restart, and is stored whole when the connection returns", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "online before");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  await readyForOffline(page);
  await context.setOffline(true);
  await sendPictures(page, "offline three");
  assert.equal(await gridCount(page, "offline three"), 3);
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 1, "one clock");
  const queued = await page.evaluate(async () => (await SelfChatDevice.outboxAll()).map(item => item.files.length));
  assert.deepEqual(queued, [3], "one queued item carrying all three files");

  await page.reload();
  await appReady(page);
  await page.waitForSelector('#messageList .image-caption:text-is("offline three")');
  await page.waitForFunction(caption => [...document.querySelectorAll("#messageList .image-message")].find(article => article.querySelector(".image-caption")?.textContent === caption)?.querySelectorAll(".message-media-grid .message-media:not([hidden])").length === 3, "offline three", { timeout: 15000 });
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 1, "still one clock after reopening");
  assert.equal(messagePuts(await records(), "offline three").length, 0, "nothing reached the cloud while offline");

  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  assertStoredWhole(await records(), "offline three");
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-40 all or nothing: an upload cut after the first picture leaves the whole message queued and nothing stored; it then stores whole", async () => {
  const { context, page } = await signedInPhone({ serviceWorkers: "block" });
  let uploads = 0;
  let cut = true;
  await page.route("**/api/att/**", async route => {
    if (route.request().method() === "PUT" && cut && ++uploads > 1) return route.abort("connectionreset");
    await route.continue();
  });
  await sendPictures(page, "cut three");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 1);
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.ok(uploads > 1, "the second upload was cut");
  assert.equal(messagePuts(await records(), "cut three").length, 0, "no message with some pictures missing");
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 1, "the whole message still waits");
  assert.deepEqual(await page.evaluate(async () => (await SelfChatDevice.outboxAll()).map(item => item.files.length)), [3]);
  cut = false;
  await page.evaluate(() => runOutbox());
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  assertStoredWhole(await records(), "cut three");
  await context.close();
  assert.deepEqual(errors, []);
});

// SC-41: a sticker on a picture message.
const storedMessage = async caption => {
  const puts = allOps(await records()).filter(op => op.op === "put" && op.store === "messages" && op.value.caption === caption);
  return puts.at(-1)?.value || null;
};

test("SC-41 offline: a picture + sticker sent together waits as one message, survives a reload, and is stored with its sticker", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "online first");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");
  await readyForOffline(page);
  await context.setOffline(true);
  const [one] = await pictures(page);
  await page.setInputFiles("#imageInput", [one]);
  await page.click("#stickerButton");
  const stickerId = await page.locator("#stickerGrid [data-sticker-id]").first().getAttribute("data-sticker-id");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await page.waitForSelector("#imagePreviewList .pending-sticker");
  await page.fill("#messageInput", "sticker offline");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .image-message:has(.image-caption:text-is("sticker offline")) .picture-sticker[data-picture-sticker="${stickerId}"]`);
  assert.equal(await page.locator("#messageList .sticker-message").count(), 0, "no separate sticker message");
  await page.reload();
  await appReady(page);
  await page.waitForSelector(`#messageList .image-message:has(.image-caption:text-is("sticker offline")) .picture-sticker[data-picture-sticker="${stickerId}"]`);
  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  assert.equal((await storedMessage("sticker offline")).stickerId, stickerId);
  await page.reload();
  await appReady(page);
  await page.waitForSelector(`#messageList .image-message:has(.image-caption:text-is("sticker offline")) .picture-sticker[data-picture-sticker="${stickerId}"]`);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-41 afterwards: a sticker added to a stored picture message is stored on it; offline the add is refused and nothing changes", async () => {
  const { context, page } = await signedInPhone();
  const [one] = await pictures(page);
  await page.setInputFiles("#imageInput", [one]);
  await page.fill("#messageInput", "sticker later");
  await page.press("#messageInput", "Enter");
  const message = page.locator('#messageList .image-message:has(.image-caption:text-is("sticker later"))');
  await message.locator(".delivery-status.seen").waitFor({ timeout: 30000 });
  await readyForOffline(page);

  // Offline: an edit, so it is refused and the message stays as it was.
  await context.setOffline(true);
  await message.locator(".message-menu-trigger").click({ force: true });
  await page.click('#messageContextMenu [data-action="sticker"]');
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await page.waitForFunction(() => /Sticker not added/.test(document.body.textContent));
  assert.equal(await message.locator(".picture-sticker").count(), 0);
  await context.setOffline(false);
  await page.waitForFunction(() => !/Offline/.test(document.querySelector(".local-status")?.textContent || ""), null, { timeout: 30000 });

  await message.locator(".message-menu-trigger").click({ force: true });
  await page.click('#messageContextMenu [data-action="sticker"]');
  const stickerId = await page.locator("#stickerGrid [data-sticker-id]").nth(1).getAttribute("data-sticker-id");
  await page.locator("#stickerGrid [data-sticker-id]").nth(1).click();
  await message.locator(`.picture-sticker[data-picture-sticker="${stickerId}"]`).waitFor();
  for (const deadline = Date.now() + 15000; (await storedMessage("sticker later"))?.stickerId !== stickerId;) {
    if (Date.now() > deadline) throw new Error("the sticker was not stored");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  await page.reload();
  await appReady(page);
  await page.locator(`#messageList .image-message:has(.image-caption:text-is("sticker later")) .picture-sticker[data-picture-sticker="${stickerId}"]`).waitFor();
  await context.close();
  assert.deepEqual(errors, []);
});
