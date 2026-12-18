// SC-49, end to end: the real app served by the Worker in the local Cloudflare runtime
// (wrangler dev: workerd, local D1, the Durable Object), driven by Playwright with a phone-sized
// touch screen. A typed line of dashes is sent as a divider, also when it waits in the offline queue.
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
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc49-"));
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

const dividerPuts = all => all.flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.type === "divider").map(op => op.value);
const dashTexts = all => all.flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && /^\s*-{3,}\s*$/.test(op.value.text || ""));

test("SC-49 online and offline: a typed dash line goes out as a divider; offline it waits in the queue, survives reopening, and is stored once as a divider", async () => {
  const { context, page } = await signedInPhone();
  await page.fill("#messageInput", "before the line");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.seen");

  await page.fill("#messageInput", "-----");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .batch-divider");
  assert.equal(await page.inputValue("#messageInput"), "");
  await until(page, async () => (await SelfChatDevice.outboxAll()).length === 0);
  assert.equal(dividerPuts(await records()).length, 1, "stored as a divider");

  await readyForOffline(page);
  await context.setOffline(true);
  await page.fill("#messageInput", "---");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .batch-divider").length === 2);
  assert.equal(await page.inputValue("#messageInput"), "", "the composer is empty at once");
  const queued = await page.evaluate(async () => (await SelfChatDevice.outboxAll()).map(item => item.ops.find(op => op.op === "put").value.type));
  assert.deepEqual(queued, ["divider"], "waits in the queue as a divider");

  await page.reload();
  await appReady(page);
  await page.waitForSelector('#messageList .message-text:text-is("before the line")');
  await page.waitForFunction(() => document.querySelectorAll("#messageList .batch-divider").length === 2);
  assert.equal(dividerPuts(await records()).length, 1, "nothing reached the cloud while offline");

  await context.setOffline(false);
  await until(page, async () => (await SelfChatDevice.outboxAll()).length === 0, undefined, 30000);
  const all = await records();
  assert.equal(dividerPuts(all).length, 2, "both stored as dividers, the queued one once");
  assert.equal(dashTexts(all).length, 0, "no dash-only text stored");
  await context.close();
  assert.deepEqual(errors, []);
});
