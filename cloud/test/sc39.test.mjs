// SC-39, end to end: the real app served by the Worker in the local Cloudflare runtime (wrangler
// dev), with RAMBLE_KEY set and bettracker replaced by a small local server that answers only that
// key. The list reaches the chips through SelfChat's server; the key reaches no browser; a message
// tied while offline keeps its tie once it sends; a fresh device shows the same tags and views.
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
const { chromium } = require("playwright");
const core = require("./app-core.js");
const PORT = 8990 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const KEY = `ramble-${crypto.randomBytes(24).toString("hex")}`;
const GAME = { key: "nba|nuggets|lakers", sport: "Basketball", name: "Nuggets @ Lakers" };
const LADDER = { id: "l-1", name: "Ladder ×2 · Jokic 10+ ast", status: "alive", rung: 2, board: "https://gauntlet-home.vercel.app/?ladder=l-1" };
let dir, server, browser, api, bettracker, bettrackerCalls = [];
const errors = [];

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc39-"));
  // bettracker's /bets/api/ramble (BT-105): the day's games, for SelfChat's key only.
  bettracker = http.createServer((request, response) => {
    const url = new URL(request.url, "http://x");
    bettrackerCalls.push({ path: url.pathname, date: url.searchParams.get("date"), key: request.headers["x-ramble-key"] });
    if (request.headers["x-ramble-key"] !== KEY) { response.writeHead(401).end("{}"); return; }
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ date: url.searchParams.get("date"), games: [{ ...GAME, stake: 50, bets: [{ id: "b-1", kind: "bet", text: "Jokic 10+ assists", odds: "1.90", settled: false, stake: 20 }] }], ladders: [LADDER] }));
  });
  await new Promise(resolve => bettracker.listen(0, "127.0.0.1", resolve));
  execFileSync(process.execPath, [path.join(root, "scripts", "copy-app.mjs")], { stdio: "pipe" });
  const passwordHash = await hashPassword(PASSWORD);
  execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "selfchat", "--local", "--persist-to", path.join(dir, "state")], { cwd: root, stdio: "pipe", env: { ...process.env, CI: "1" } });
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"),
    "--var", `OWNER_PASSWORD_HASH:${passwordHash}`, "--var", `RAMBLE_KEY:${KEY}`, "--var", `RAMBLE_URL:http://127.0.0.1:${bettracker.address().port}/bets/api/ramble`,
    "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe" });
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
  // The Bets chat, made on another device.
  assert.equal((await api.commit([{ op: "put", store: "chats", value: { id: "bets", name: "Bets", emoji: "🎲", bets: true, createdAt: new Date().toISOString() } }])).status, 200);
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (server) {
    const exited = new Promise(resolve => server.once("exit", resolve));
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch (_) {} } else server.kill("SIGKILL");
    await exited;
  }
  await new Promise(resolve => bettracker?.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

const appReady = page => page.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true && document.querySelector("[data-chat-open-id]"), null, { timeout: 30000 });

// Every answer the browser gets from SelfChat, kept to look for the key.
const bodies = [];
async function device(at = "/") {
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource|WebSocket|ERR_INTERNET_DISCONNECTED|net::/.test(entry.text())) errors.push(entry.text()); });
  page.on("response", async response => {
    if (!response.url().startsWith(BASE)) return;
    bodies.push({ url: response.url(), headers: JSON.stringify(await response.allHeaders()), body: await response.text().catch(() => "") });
  });
  await page.goto(`${BASE}${at}`);
  if (await page.locator("#password").count()) {
    await page.fill("#password", PASSWORD);
    await page.press("#password", "Enter");
  }
  await appReady(page);
  return { context, page };
}

async function until(page, condition, arg, timeout = 15000) {
  for (const deadline = Date.now() + timeout; ;) {
    if (await page.evaluate(condition, arg).catch(() => false)) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${condition}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

const tiedPuts = async text => (await api.loadAll()).records.flatMap(record => record.ops).filter(op => op.op === "put" && op.store === "messages" && op.value.text === text);

test("SC-39: the chips come through SelfChat's server with its key; a message tied offline keeps its tie when it sends; a fresh device shows the same; no browser ever sees the key", async () => {
  const date = core.rambleDayOf();
  const first = await device();
  const { page, context } = first;
  await page.click('[data-chat-open-id="bets"]');
  await page.waitForSelector(`[data-ramble-game="${GAME.key}"]`);
  assert.deepEqual(bettrackerCalls, [{ path: "/bets/api/ramble", date, key: KEY }], "one request, with the key, for today");
  assert.equal(await page.isVisible(`[data-ramble-bet="b-1"]`), false);
  await page.click(`[data-ramble-game="${GAME.key}"]`);
  await page.click(`[data-ramble-bet="b-1"]`);

  // Ready for offline: the service worker in control and this device's copy written.
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) {
    await page.reload();
    await appReady(page);
    await page.click('[data-chat-open-id="bets"]');
  }
  await until(page, async () => (await SelfChatDevice.loadRecords()).length > 0);

  await context.setOffline(true);
  await page.fill("#messageInput", "brick again");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.pending");
  assert.equal(await page.textContent("#messageList .ramble-tag"), "BetJokic 10+ assists");
  assert.equal((await tiedPuts("brick again")).length, 0, "nothing stored while offline");
  // Reopened with no connection: the chips come from this device's copy of the list.
  await page.reload();
  await appReady(page);
  await page.click('[data-chat-open-id="bets"]').catch(() => {});
  await page.waitForSelector(`[data-ramble-game="${GAME.key}"][aria-pressed="true"]`);
  await page.waitForSelector(`[data-ramble-bet="b-1"][aria-pressed="true"]`);
  await page.waitForFunction(() => /Offline/.test(document.querySelector(".ramble-status")?.textContent || ""));
  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const stored = await tiedPuts("brick again");
  assert.equal(stored.length, 1, "stored once");
  assert.deepEqual(stored[0].value.ramble, { date, game: GAME.key, gameName: GAME.name, bet: "b-1", betText: "Jokic 10+ assists" });

  // A plain message in the Bets chat with the game only.
  await page.click(`[data-ramble-bet="b-1"]`);
  await page.fill("#messageInput", "whole game take");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0 && document.querySelectorAll("#messageList .ramble-tag").length === 2);
  const callsBefore = bettrackerCalls.length;

  // A fresh device opened on the bet's ramble link.
  const fresh = await device(`/?ramble=bet:b-1`);
  await fresh.page.waitForSelector("#rambleViewStatus:not([hidden])");
  const view = await fresh.page.$$eval("#messageList [data-message-id]", items => items.map(item => [item.querySelector(".message-text")?.textContent, item.querySelector(".ramble-tag")?.textContent, item.classList.contains("ramble-of-game")]));
  assert.deepEqual(view, [["brick again", "BetJokic 10+ assists", false], ["whole game take", `Game${GAME.name}`, true]]);
  assert.equal(bettrackerCalls.length, callsBefore + 1, "the fresh device asked once");

  // The key went to bettracker only.
  assert.ok(bodies.some(item => item.url.includes("/api/ramble")), "the list answers were looked at");
  for (const item of bodies) assert.ok(!item.body.includes(KEY) && !item.headers.includes(KEY), `the key is in ${item.url}`);
  assert.ok(bodies.filter(item => item.url.includes("/api/ramble")).every(item => !/stake/.test(item.body)), "no stake reaches the browser");
  await first.context.close();
  await fresh.context.close();
  assert.deepEqual(errors, []);
});

test("SC-46: on the cloud, a sent message's game is changed to a bet through the tag: one stored change of its `ramble` field, no edited mark; offline the menu entry is disabled", async () => {
  const { page, context } = await device();
  await page.click('[data-chat-open-id="bets"]');
  await page.waitForSelector(`[data-ramble-game="${GAME.key}"]`);
  const pressed = await page.getAttribute(`[data-ramble-game="${GAME.key}"]`, "aria-pressed");
  if (pressed !== "true") await page.click(`[data-ramble-game="${GAME.key}"]`);
  if (await page.getAttribute(`[data-ramble-bet="b-1"]`, "aria-pressed") === "true") await page.click(`[data-ramble-bet="b-1"]`);
  await page.fill("#messageInput", "retag on the cloud");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0 && [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent === "retag on the cloud"), null, { timeout: 30000 });
  const bubble = page.locator('#messageList [data-message-id]:has(.message-text:text-is("retag on the cloud"))');
  await bubble.locator(".ramble-tag").click();
  await page.click('#retagPicker [data-retag-bet="b-1"]');
  await page.click("#retagPicker [data-retag-save]");
  await bubble.locator(".ramble-tag-bet").waitFor();
  for (const deadline = Date.now() + 15000; (await tiedPuts("retag on the cloud")).length < 2;) {
    if (Date.now() > deadline) throw new Error("the change was not stored");
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const puts = await tiedPuts("retag on the cloud");
  assert.equal(puts.length, 2, "the send and the one change");
  assert.deepEqual(puts[1].value.ramble, { date: core.rambleDayOf(), game: GAME.key, gameName: GAME.name, bet: "b-1", betText: "Jokic 10+ assists" });
  assert.equal(puts[1].value.editedAt ?? null, null, "no edited mark");
  assert.equal(puts[1].value.text, "retag on the cloud");

  await context.setOffline(true);
  await until(page, () => navigator.onLine === false);
  await bubble.click({ button: "right" });
  assert.equal(await page.isDisabled('#messageContextMenu [data-action="retag"]'), true);
  await page.keyboard.press("Escape");
  await context.setOffline(false);
  await context.close();
  assert.deepEqual(errors, []);
});

test("SC-60: on the cloud, a message tied to a ladder offline keeps its tie when it sends, stored once; the chips come from the last list; the ladder cannot be changed offline", async () => {
  assert.equal((await api.commit([{ op: "put", store: "chats", value: { id: "ladders", name: "Ladders", emoji: "🪜", ladders: true, createdAt: new Date().toISOString() } }])).status, 200);
  const { page, context } = await device();
  await page.click('[data-chat-open-id="ladders"]');
  await page.click('[data-ramble-ladder="l-1"]');
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) {
    await page.reload();
    await appReady(page);
    await page.click('[data-chat-open-id="ladders"]');
  }
  await until(page, async () => (await SelfChatDevice.loadRecords()).length > 0);
  await context.setOffline(true);
  await page.fill("#messageInput", "sweating rung two");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .delivery-status.pending");
  assert.equal(await page.textContent("#messageList .ramble-tag"), `Ladder${LADDER.name}`);
  await page.reload();
  await appReady(page);
  await page.click('[data-chat-open-id="ladders"]').catch(() => {});
  await page.waitForSelector('[data-ramble-ladder="l-1"][aria-pressed="true"]');
  await page.waitForFunction(() => /Offline/.test(document.querySelector(".ramble-status")?.textContent || ""));
  await page.locator("#messageList [data-message-id]").click({ button: "right" });
  assert.equal(await page.isDisabled('#messageContextMenu [data-action="retag"]'), true);
  await page.keyboard.press("Escape");
  await context.setOffline(false);
  await page.waitForFunction(() => document.querySelectorAll("#messageList .delivery-status.pending").length === 0, null, { timeout: 30000 });
  const stored = await tiedPuts("sweating rung two");
  assert.equal(stored.length, 1, "stored once");
  assert.deepEqual(stored[0].value.ramble, { ladder: LADDER.id, ladderName: LADDER.name, board: LADDER.board });
  await context.close();
  assert.deepEqual(errors, []);
});
