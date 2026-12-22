// SC-54, the ringing end to end: the real app served by the Worker in the local Cloudflare runtime
// (wrangler dev, with the Durable Object's real alarm), a phone-sized browser, and a small local
// server in place of the browser maker's push service. Playwright's Chromium has no push service,
// so the browser's own subscription is replaced and the push event is started by the test.
// Throwaway data in a temp folder, deleted after.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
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
const PUSH_KEY = JSON.stringify(crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }));
let dir, server, browser, api, pushService, endpoint;
const pushes = [];
const errors = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function eventually(check, what, timeout = 20000) {
  for (const deadline = Date.now() + timeout; ;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${what}`);
    await sleep(100);
  }
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc54-"));
  pushService = http.createServer((request, response) => {
    let body = "";
    request.on("data", part => { body += part; });
    request.on("end", () => { pushes.push({ path: request.url, body, headers: request.headers, at: Date.now() }); response.writeHead(201).end(); });
  });
  await new Promise(resolve => pushService.listen(0, "127.0.0.1", resolve));
  const pushOrigin = `http://127.0.0.1:${pushService.address().port}`;
  endpoint = `${pushOrigin}/phone`;
  execFileSync(process.execPath, [path.join(root, "scripts", "copy-app.mjs")], { stdio: "pipe" });
  const passwordHash = await hashPassword(PASSWORD);
  execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "selfchat", "--local", "--persist-to", path.join(dir, "state")], { cwd: root, stdio: "pipe", env: { ...process.env, CI: "1" } });
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"),
    "--var", `OWNER_PASSWORD_HASH:${passwordHash}`, "--var", `PUSH_KEY:${PUSH_KEY}`, "--var", `PUSH_TEST_ORIGIN:${pushOrigin}`, "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe" });
  let log = "";
  server.stdout.on("data", d => { log += d; });
  server.stderr.on("data", d => { log += d; });
  for (const deadline = Date.now() + 120000; ;) {
    try { if ((await fetch(`${BASE}/api/head`)).status === 401) break; } catch (_) {}
    if (Date.now() > deadline) throw new Error(`wrangler dev did not start:\n${log}`);
    await sleep(300);
  }
  api = makeClient(fetch, BASE);
  for (const action of ["list", "add", "phone", "forget", "take"]) assert.equal((await api.request(`/api/reminders/${action}`, { method: "POST", json: {} })).status, 401, `${action} needs a login`);
  assert.equal((await api.request("/api/reminders")).status, 401);
  assert.equal((await api.login()).status, 200);
  assert.equal((await api.commit([{ op: "put", store: "chats", value: { id: "todo", name: "To do", emoji: "✅", todo: true, createdAt: new Date().toISOString() } }])).status, 200);
  // The full browser without a window: Playwright's small headless one always blocks notifications.
  browser = await chromium.launch({ channel: "chromium" });
});

after(async () => {
  await browser?.close();
  if (server) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch (_) {} } else server.kill("SIGKILL");
    await exited;
  }
  await new Promise(resolve => pushService ? pushService.close(resolve) : resolve());
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const todo = (id, text, seconds) => ({ op: "put", store: "messages", value: { id, chatId: "todo", text, createdAt: new Date().toISOString(), editedAt: null, remindAt: new Date(Date.now() + seconds * 1000).toISOString() } });

test("the phone rings at the time with SelfChat closed, names the to-do, opens it, and stops when turned off", async () => {
  const context = await browser.newContext({ ...devices["Pixel 7"], permissions: ["notifications"] });
  await context.addInitScript(address => {
    // Kept over a reload, as the browser does.
    const read = () => {
      const key = JSON.parse(localStorage.getItem("test-push") || "null");
      return key && { endpoint: address, options: { applicationServerKey: new Uint8Array(key).buffer }, unsubscribe: async () => { localStorage.removeItem("test-push"); return true; } };
    };
    PushManager.prototype.getSubscription = async () => read();
    PushManager.prototype.subscribe = async options => {
      window.pushOptions = { visible: options.userVisibleOnly, key: options.applicationServerKey.length };
      localStorage.setItem("test-push", JSON.stringify([...options.applicationServerKey]));
      return read();
    };
  }, endpoint);
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(BASE);
  await page.fill("#password", PASSWORD);
  await page.press("#password", "Enter");
  const ready = target => target.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true && document.querySelector("[data-chat-open-id]"), null, { timeout: 30000 });
  await ready(page);
  await page.evaluate(() => navigator.serviceWorker.ready);

  // Turned on in Settings.
  await page.evaluate(() => document.querySelector("#settingsButton").click());
  const button = page.locator("#phoneRemindersButton");
  await button.waitFor({ state: "visible" });
  assert.equal(await button.locator("b").textContent(), "Off");
  await button.click();
  await page.waitForFunction(() => document.querySelector("#phoneRemindersButton b").textContent === "On");
  assert.deepEqual(await page.evaluate(() => window.pushOptions), { visible: true, key: 65 });
  await page.click("#closeSettingsButton");

  // Written on another device; this one, open, sends the new list. Then SelfChat is closed.
  const due = Date.now() + 6000;
  assert.equal((await api.commit([todo("m-ring", "call the bank", 6), todo("m-ticked", "never rings", 6)])).status, 200);
  const listed = page.waitForResponse(response => response.url().endsWith("/api/reminders/list") && response.request().postData().includes("never rings"));
  assert.equal((await listed).status(), 200);
  const ticked = todo("m-ticked", "never rings", 6);
  ticked.value.doneAt = new Date().toISOString();
  const again = page.waitForResponse(response => response.url().endsWith("/api/reminders/list") && !response.request().postData().includes("never rings"));
  assert.equal((await api.commit([ticked])).status, 200);
  assert.equal((await again).status(), 200);
  assert.equal(pushes.length, 0, "not before its time");
  await page.close();

  await eventually(() => pushes.length, "the push");
  assert.equal(pushes[0].path, "/phone");
  assert.ok(pushes[0].at - due > -1000 && pushes[0].at - due < 10000, `rang ${pushes[0].at - due} ms after its time`);
  assert.equal(pushes[0].body, "", "no message text leaves SelfChat");
  assert.match(pushes[0].headers.authorization, /^vapid t=.+, k=.+/);

  // The phone wakes: the service worker asks SelfChat what is due and shows it.
  const [worker] = context.serviceWorkers();
  const shown = await worker.evaluate(async address => {
    self.registration.pushManager.getSubscription = async () => ({ endpoint: address });
    const event = new ExtendableEvent("push");
    let done;
    event.waitUntil = promise => { done = promise; };
    self.dispatchEvent(event);
    await done;
    return (await self.registration.getNotifications()).map(item => ({ title: item.title, body: item.body, id: item.data.id }));
  }, endpoint);
  assert.deepEqual(shown, [{ title: "To-do due", body: "call the bank", id: "m-ring" }]);
  await sleep(1500);
  assert.equal(pushes.length, 1, "rings once, and not for the ticked one");

  // Tapping it opens that message; with SelfChat already open, without a reload.
  const reopened = await context.newPage();
  reopened.on("pageerror", error => errors.push(error.message));
  await reopened.goto(BASE);
  await ready(reopened);
  await worker.evaluate(async () => {
    for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage({ type: "open-message", id: "m-ring" });
  });
  await reopened.waitForSelector('#messageList [data-message-id="m-ring"]', { state: "visible" });

  // Turned off: nothing rings here any more.
  await reopened.evaluate(() => document.querySelector("#settingsButton").click());
  await reopened.waitForFunction(() => document.querySelector("#phoneRemindersButton b").textContent === "On");
  await reopened.click("#phoneRemindersButton");
  await reopened.waitForFunction(() => document.querySelector("#phoneRemindersButton b").textContent === "Off");
  await reopened.click("#closeSettingsButton");
  const sent = reopened.waitForResponse(response => response.url().endsWith("/api/reminders/list") && response.request().postData().includes("silent now"));
  assert.equal((await api.commit([todo("m-off", "silent now", 3)])).status, 200);
  await sent;
  await sleep(4500);
  assert.equal(pushes.length, 1);
  await context.close();
  assert.deepEqual(errors, []);
});

test("a to-do sent by the service worker with SelfChat closed still rings", async () => {
  assert.equal((await api.request("/api/reminders/phone", { method: "POST", json: { endpoint } })).status, 200);
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.fill("#password", PASSWORD);
  await page.press("#password", "Enter");
  await page.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true && document.querySelector("[data-chat-open-id]"), null, { timeout: 30000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The browser would start its own background send at any moment; here only the test starts it.
  await page.evaluate(() => { SyncManager.prototype.register = async () => {}; });
  await page.evaluate(() => selectChat("todo"));
  await page.route("**/api/commit", route => route.abort("connectionreset")); // the page cannot send it
  await page.fill("#messageInput", "ring the plumber in 1 minute");
  await page.press("#messageInput", "Enter");
  await eventually(() => page.evaluate(async () => (await SelfChatDevice.outboxAll()).length === 1), "the message waits in the queue");
  const item = await page.evaluate(async () => (await SelfChatDevice.outboxAll())[0]);
  assert.equal(item.reminder.text, "ring the plumber in 1 minute");
  await page.close();
  const before = pushes.length;
  const [worker] = context.serviceWorkers();
  // Its time is brought near, so the test need not wait a minute.
  const result = await worker.evaluate(async () => {
    const [waiting] = await SelfChatDevice.outboxAll();
    waiting.reminder.at = new Date(Date.now() + 2500).toISOString();
    await SelfChatDevice.outboxPut(waiting);
    return (await sendQueued()).sent;
  });
  assert.equal(result, 1);
  await eventually(() => pushes.length > before, "the push");
  await context.close();
});
