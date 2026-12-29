const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-30: a divider message numbers every message after it (1, 2, 3, ... restarting at the next
// divider), pictures get their own numbers (img 1, img 2, ...), a reply to an item of the same
// batch shares its number, and "Copy batch" copies the numbered list to paste into Claude chat.

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("batch");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  // What Copy batch puts on the clipboard.
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => window.__copied.at(-1) || "", write: async () => {} } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
  return { page, errors, server };
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

async function sendDivider(page) {
  const before = await page.locator("#messageList .batch-divider").count();
  await page.click("#dividerButton");
  await page.waitForFunction(count => document.querySelectorAll("#messageList .batch-divider").length === count + 1, before);
}

// Each drawn message as "text#number" (or "-" without one), dividers as "|".
function numbering(page) {
  return page.evaluate(() => [...document.querySelectorAll("#messageList [data-message-id]")].map(article => {
    if (article.classList.contains("batch-divider")) return "|";
    const label = article.querySelector(".message-text, .image-caption")?.textContent || "?";
    const badge = article.querySelector(":scope > .batch-number");
    const img = article.querySelector(".batch-img");
    return `${label}#${badge && !badge.hidden ? badge.textContent : "-"}${img && !img.hidden ? `/${img.textContent}` : ""}`;
  }));
}

test("a divider numbers the batch, a reply joins its item, Copy batch gives the numbered list, deletes renumber, reload keeps it", async t => {
  const { page, errors } = await openApp(t);
  await sendText(page, "before the batch");
  await sendDivider(page);
  await sendText(page, "one");
  await page.setInputFiles("#imageInput", { name: "shot.png", mimeType: "image/png", buffer: PNG });
  await page.fill("#messageInput", "two");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("two")');
  // Follow-up: a reply to the picture, from its message menu.
  await page.click('#messageList .message:has(.image-caption:text-is("two"))', { button: "right" });
  await page.click('#messageContextMenu [data-action="reply"]');
  await sendText(page, "follow");
  await sendText(page, "three");
  await sendDivider(page);
  await sendText(page, "next batch");

  const expected = ["before the batch#-", "|", "one#1", "two#2/img 1", "follow#2", "three#3", "|", "next batch#1"];
  assert.deepEqual(await numbering(page), expected);
  assert.equal(await page.locator("#messageList .batch-divider").first().locator(".batch-summary").textContent(), "Batch · 3 items · 1 picture");
  assert.equal(await page.isVisible("#messageList .batch-divider >> nth=0 >> [data-batch-pictures]"), true);
  assert.equal(await page.isVisible("#messageList .batch-divider >> nth=1 >> [data-batch-pictures]"), false, "no pictures in the second batch");

  await page.locator("#messageList .batch-divider").first().locator("[data-batch-copy]").click();
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. one\n2. two (img 1) follow\n3. three");

  await page.waitForFunction(() => /saved 1 picture to Downloads/.test(document.querySelector("#toast")?.textContent || "")); // SC-63

  // Save pictures downloads them named by their number.
  const download = page.waitForEvent("download");
  await page.locator("#messageList .batch-divider").first().locator("[data-batch-pictures]").click();
  assert.equal((await download).suggestedFilename(), "img 1.png");

  // Delete item 1: the rest renumber.
  await page.click('#messageList .message:has(.message-text:text-is("one"))', { button: "right" });
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForSelector('#messageList .message-text:text-is("one")', { state: "detached" });
  assert.deepEqual(await numbering(page), ["before the batch#-", "|", "two#1/img 1", "follow#1", "three#2", "|", "next batch#1"]);

  // Numbers are worked out again after a reload: nothing about them was stored.
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.waitForSelector('#messageList .message-text:text-is("next batch")');
  assert.deepEqual(await numbering(page), ["before the batch#-", "|", "two#1/img 1", "follow#1", "three#2", "|", "next batch#1"]);
  assert.deepEqual(errors, []);
});

test("a divider's menu offers only what applies; deleting it unnumbers its batch; a dash line turns into a divider", async t => {
  const { page, errors, server } = await openApp(t);
  // A dash line sent before SC-49 (typed now, it would become a divider at once): stored as text.
  const old = { id: "old-dashes", chatId: "nba", text: "-------------------------", createdAt: new Date(Date.now() - 60000).toISOString(), editedAt: null };
  assert.equal((await request(server, "POST", "/api/commit", { ops: [{ op: "put", store: "messages", value: old }] })).status, 200);
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.waitForSelector('#messageList .message-text:text-is("-------------------------")');
  await sendText(page, "idea a");
  await sendText(page, "idea b");
  assert.deepEqual(await numbering(page), ["-------------------------#-", "idea a#-", "idea b#-"]);

  // Old typed dashes stay text until turned into a divider from their menu.
  await page.click('#messageList .message:has(.message-text:text-is("-------------------------"))', { button: "right" });
  assert.equal(await page.isVisible('#messageContextMenu [data-action="to-divider"]'), true);
  await page.click('#messageContextMenu [data-action="to-divider"]');
  await page.waitForSelector("#messageList .batch-divider");
  assert.deepEqual(await numbering(page), ["|", "idea a#1", "idea b#2"]);
  // Ordinary text offers no such thing.
  await page.click('#messageList .message:has(.message-text:text-is("idea a"))', { button: "right" });
  assert.equal(await page.isVisible('#messageContextMenu [data-action="to-divider"]'), false);
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);

  // A divider's menu: no reply, copy, edit, star or pin.
  await page.click("#messageList .batch-divider .message-menu-trigger");
  for (const action of ["reply", "copy", "edit", "star", "pin", "duplicate", "to-divider"]) {
    assert.equal(await page.isVisible(`#messageContextMenu [data-action="${action}"]`), false, action);
  }
  assert.equal(await page.isVisible('#messageContextMenu [data-action="delete"]'), true);
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForSelector("#messageList .batch-divider", { state: "detached" });
  assert.deepEqual(await numbering(page), ["idea a#-", "idea b#-"]);
  // In Trash it is named for what it was, not its old dashes; restoring it numbers the batch again.
  await page.click("#settingsButton");
  await page.click("#openTrashButton");
  await page.waitForSelector("#trashDialog[open]");
  assert.equal(await page.textContent(".trash-row strong"), "Batch divider");
  await page.click('.trash-row:has-text("Batch divider") [data-trash-action="restore"]');
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#messageList .batch-divider");
  assert.deepEqual(await numbering(page), ["|", "idea a#1", "idea b#2"]);
  await page.click("#messageList .batch-divider .message-menu-trigger");
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForSelector("#messageList .batch-divider", { state: "detached" });

  // The divider was stored as a message, and the sidebar names it plainly when it is the last one.
  await sendDivider(page);
  assert.equal(await page.textContent('[data-chat-open-id="nba"] .chat-row-preview'), "Batch divider");
  const exported = await request(server, "GET", "/api/export");
  assert.equal(exported.json.messages.filter(message => message.type === "divider").length, 1);
  assert.deepEqual(errors, []);
});
