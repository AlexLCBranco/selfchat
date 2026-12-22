// The app itself in cloud mode (SC-22c), end to end: the real app files served by the Worker in the
// local Cloudflare runtime (wrangler dev: workerd, local D1, the Durable Object), driven by
// Playwright. Throwaway data in a temp folder, deleted afterwards. Nothing leaves this PC.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/auth.js";
import { makeClient, PASSWORD, messageOp, rngFrom, randomBytes } from "./client.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(path.join(root, "..", "package.json"));
const { chromium } = require("playwright");
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const rng = rngFrom(31);
let dir, server, browser, api;
const errors = [];

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc22c-app-"));
  execFileSync(process.execPath, [path.join(root, "scripts", "copy-app.mjs")], { stdio: "pipe" });
  const passwordHash = await hashPassword(PASSWORD);
  execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "selfchat", "--local", "--persist-to", path.join(dir, "state")], { cwd: root, stdio: "pipe", env: { ...process.env, CI: "1" } });
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"), "--var", `OWNER_PASSWORD_HASH:${passwordHash}`, "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe" });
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

async function signedInPage(context) {
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource|WebSocket/.test(entry.text())) errors.push(entry.text()); });
  await page.goto(BASE);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await page.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true && document.querySelector("[data-chat-open-id]"), null, { timeout: 30000 });
  return page;
}

test("signed out, nothing but the sign-in page is served; a wrong password is refused", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const file of ["/", "/app.js", "/index.html"]) assert.equal((await page.goto(`${BASE}${file}`)).status(), 401, file);
  await page.goto(BASE);
  await page.fill("#password", "not the password");
  await page.press("#password", "Enter");
  await page.waitForSelector("#error:text('Wrong password')");
  await context.close();
});

test("a new cloud opens with the Unsorted chat; a message shows at once with a clock, gets its ticks, and survives a reload", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  await page.waitForSelector('[data-chat-open-id="unsorted"]');
  // Slow the cloud down so the clock can be seen before the cloud confirms.
  await page.route("**/api/commit", async route => { await new Promise(resolve => setTimeout(resolve, 800)); await route.continue(); });
  await page.fill("#messageInput", "first cloud message");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("first cloud message")', { timeout: 300 });
  assert.equal(await page.inputValue("#messageInput"), "", "the composer is empty at once");
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 1, "clock while not stored");
  await page.waitForSelector("#messageList .delivery-status.pending", { state: "detached" });
  // SC-29: on the desktop too, once stored it shows the yellow double seen tick.
  assert.equal(await page.locator("#messageList .delivery-status.seen").count(), 1);
  assert.equal(await page.$eval("#messageList .delivery-status.seen", item => getComputedStyle(item).color), "rgb(255, 213, 79)");
  await page.unroute("**/api/commit");
  const head = await api.head();
  const stored = (await api.loadAll()).records.at(-1);
  assert.equal(stored.seq, head.seq);
  assert.equal(stored.ops[0].value.text, "first cloud message");
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForSelector('#messageList .message-text:text-is("first cloud message")');
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 0);
  await context.close();
  assert.deepEqual(errors, []);
});

test("closing the tab while a message shows its clock asks first", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  await page.route("**/api/commit", () => {}); // never answers
  await page.fill("#messageInput", "still sending");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.pending");
  let asked = false;
  page.on("dialog", dialog => { asked = dialog.type() === "beforeunload"; void dialog.dismiss(); });
  await page.close({ runBeforeUnload: true });
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(asked, true);
  await context.close();
});

test("a message the cloud refuses goes back to the composer with the reason; too long offers a file", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  // The composer itself caps text at 20,000 characters (under 100 KB); the server's 100 KB limit is
  // checked here by setting a longer value directly, as a paste through another path could.
  const long = "x".repeat(110 * 1024);
  await page.evaluate(text => { const box = document.querySelector("#messageInput"); box.value = text; box.dispatchEvent(new Event("input", { bubbles: true })); }, long);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("dialog[open]:has-text('Message too long')").catch(async error => { console.log(errors, await page.textContent("#toastRegion, .toast").catch(() => "")); throw error; });
  assert.equal((await page.inputValue("#messageInput")).length, long.length, "the text is back in the box");
  assert.equal(await page.locator("#messageList .delivery-status.pending").count(), 0);
  const before = (await api.head()).seq;
  assert.equal((await api.loadAll()).records.some(record => JSON.stringify(record.ops).length > 100 * 1024), false);
  assert.ok(before >= 1);
  await context.close();
});

test("live updates: a message sent on one device appears on the other", async () => {
  const one = await signedInPage(await browser.newContext());
  const two = await signedInPage(await browser.newContext());
  await one.fill("#messageInput", "from device one");
  await one.press("#messageInput", "Enter");
  await two.waitForSelector('#messageList .message-text:text-is("from device one")', { timeout: 15000 });
  await one.context().close();
  await two.context().close();
});

test("images: stored in the cloud by checksum and shown after a reload; Trash has no erase action", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles("#imageInput", { name: "dot.png", mimeType: "image/png", buffer: png });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList img[src^='blob:']", { timeout: 15000 });
  // SC-22d: a picture shows at once with a clock; it is stored once the clock becomes a tick.
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 15000 });
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForSelector("#messageList img[src^='blob:']", { timeout: 15000 });
  const files = await (await api.request("/api/att")).json();
  assert.ok(files.files.length >= 1);
  await page.click("#settingsButton").catch(() => {});
  await page.evaluate(() => document.querySelector("#trashDialog").showModal());
  assert.equal(await page.locator("#emptyTrashButton").count(), 0);
  assert.equal(await page.locator("[data-trash-action='purge']").count(), 0);
  await context.close();
});

test("a big change made elsewhere (staged import) appears all at once; the data panel shows the backups", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  const ops = [{ op: "put", store: "chats", value: { id: "imported", name: "Imported", emoji: "💬", createdAt: "2026-11-01T00:00:00.000Z" } }];
  for (let i = 0; i < 300; i += 1) ops.push(messageOp(rng, { chatId: "imported", text: `imported ${i} ${"y".repeat(400)}` }));
  const staged = await api.stage("app-test-import", ops);
  assert.ok(staged.parts > 3);
  await page.waitForSelector('[data-chat-open-id="imported"]', { timeout: 15000 });
  assert.match(await page.textContent("#dataFolderStatus"), /cloud/);
  assert.match(await page.textContent("#backupStatus"), /PC copy: never/);
  assert.match(await page.textContent("#dataStatusWarning"), /never synced/);
  await context.close();
});

// The app asks the cloud how long the log is; `answer(real)` is what it is told, and a message is
// stored while that answer is on its way.
async function sendWhileHeadIsOnItsWay(text, answer) {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  await page.waitForFunction(() => !seenAtStart && !gapFillTimer);
  let asked, release;
  const wasAsked = new Promise(resolve => { asked = resolve; });
  const released = new Promise(resolve => { release = resolve; });
  await page.route("**/api/head", async route => {
    const real = await (await route.fetch()).json();
    asked();
    await released;
    await route.fulfill({ json: answer(real) });
  }, { times: 1 });
  await page.evaluate(() => { window.syncResult = syncWithCloud().then(() => "ok", error => error.code); });
  await wasAsked;
  const before = await page.evaluate(() => serverSeq);
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(seq => serverSeq > seq, before);
  release();
  const result = await page.evaluate(() => window.syncResult);
  return { context, page, result };
}

test("a message stored while the app asks how long the log is raises no alarm; a log that is shorter or different still blocks", async () => {
  const stale = await sendWhileHeadIsOnItsWay("stored meanwhile", real => real);
  assert.equal(stale.result, "ok");
  assert.equal(await stale.page.isHidden("#storageScreen"), true);
  await stale.page.waitForSelector('#messageList .message-text:text-is("stored meanwhile")');
  await stale.context.close();

  for (const [name, answer] of [
    ["shorter than when it asked", real => ({ ...real, seq: real.seq - 1 })],
    ["the same length but different", real => ({ ...real, hash: "0".repeat(64) })]
  ]) {
    const { context, page, result } = await sendWhileHeadIsOnItsWay(`sent, ${name}`, answer);
    assert.equal(result, "SHORTER", name);
    await page.waitForSelector("#storageScreen:has-text('returned less than this device saw')");
    assert.equal(await page.isHidden("#app"), true, name);
    await context.close();
  }
});

test("a device that saw more records than the cloud now returns refuses to show anything", async () => {
  const context = await browser.newContext();
  const page = await signedInPage(context);
  await page.evaluate(() => {
    const seen = JSON.parse(localStorage.getItem("selfchat-cloud-head"));
    localStorage.setItem("selfchat-cloud-head", JSON.stringify({ seq: seen.seq + 5, hash: "f".repeat(64) }));
  });
  await page.reload();
  await page.waitForSelector("#storageScreen:has-text('returned less than this device saw')");
  // SC-22d: the app may draw this device's copy first; the blocking screen then hides all of it.
  assert.equal(await page.locator("[data-chat-open-id]:visible").count(), 0, "no chats are shown");
  assert.equal(await page.locator("#app").isHidden(), true);
  await context.close();
});
