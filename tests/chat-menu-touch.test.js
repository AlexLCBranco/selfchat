const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// On a phone a long press on a chat moves it, so the chat's menu needs a button that always shows.
test("on a touch screen every chat has a visible options button that opens its menu", async t => {
  const dir = tempDir("selfchat-chat-menu-touch-");
  const server = await startServer({ dataDir: path.join(dir, "data"), backupDir: path.join(dir, "backups") });
  let browser;
  t.after(async () => { await browser?.close(); await stopServer(server); removeDir(dir); });
  const now = new Date().toISOString();
  const chat = (id, name, more = {}) => ({ op: "put", store: "chats", value: { id, name, emoji: "💬", createdAt: now, ...more } });
  const saved = await request(server, "POST", "/api/commit", { ops: [
    chat("one", "Errands"), chat("two", "Pinned", { pinnedAt: now }),
    { op: "put", store: "messages", value: { id: "m1", chatId: "two", text: "a long last message that has to stop before the button ".repeat(3), createdAt: now, editedAt: null } }
  ] });
  assert.equal(saved.status, 200);
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.port}/`);
  await page.waitForFunction(() => document.querySelector("#storageScreen")?.hidden === true);
  page.setDefaultTimeout(8000);
  if (await page.isVisible("#backToChatsButton")) await page.tap("#backToChatsButton");
  await page.waitForSelector('[data-chat-open-id="one"]', { state: "visible" });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  for (const id of ["one", "two"]) {
    const box = await page.locator(`[data-chat-menu-id="${id}"]`).boundingBox();
    assert.ok(box && box.width >= 40 && box.height >= 40, `${id}: big enough for a finger`);
    assert.ok(box.x + box.width <= 390, `${id}: on the screen`);
  }
  const button = await page.locator('[data-chat-menu-id="two"]').boundingBox();
  for (const part of [".chat-row-pin", ".chat-row-preview"]) {
    const box = await page.locator(`[data-chat-id="two"] ${part}`).boundingBox();
    assert.ok(box.x + box.width <= button.x + 6, `${part} is clear of the button`);
  }

  await page.tap('[data-chat-menu-id="one"]');
  await page.waitForSelector("#chatContextMenu", { state: "visible" });
  await page.tap('#chatContextMenu [data-chat-power="todo"]');
  await page.waitForFunction(() => state.chats.find(item => item.id === "one").todo === true);
});
