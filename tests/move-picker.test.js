const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-61: the "Move to" list (one message or several) shows the chats as the chat list does: pinned
// ones first with a pin mark, then the others, without the chat the messages are in. The split
// view's chat list has the same order and mark.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("move-picker");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  // Names chosen so that neither pinned chat would be first by name.
  await page.evaluate(async () => {
    const at = "2026-12-01T12:00:00.000Z";
    for (const [id, name] of [["zulu", "Zulu"], ["yankee", "Yankee"], ["alpha", "Alpha"]]) {
      state.chats.push({ id, name, emoji: "💬", createdAt: at, updatedAt: at });
    }
    for (const id of ["zulu", "yankee"]) SelfChatAppCore.setChatPinned(state.chats.find(chat => chat.id === id), true, new Date().toISOString());
    await saveState();
    render();
  });
  await openChat(page, "NBA");
  return { page, errors, stored: async () => (await request(server, "GET", "/api/state")).json.state };
}

async function openChat(page, name) {
  await page.locator(`[data-chat-open-id]:has(.chat-row-name:text-is("${name}"))`).click();
  await page.waitForFunction(chat => document.querySelector("#activeChatName")?.textContent === chat, name);
}

async function send(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(sent)), text);
}

const bubble = (page, text) => page.locator(`#messageList [data-message-id]:has(.message-text:text-is("${text}"))`);
const listed = page => page.$$eval("[data-chat-open-id] .chat-row-name", names => names.map(name => name.textContent.trim()));
const choices = (page, select) => page.$$eval(`${select} option`, options => options.map(option => option.textContent));

async function openMove(page, text) {
  await bubble(page, text).click({ button: "right" });
  await page.click('#messageContextMenu [data-action="move"]');
  await page.waitForSelector("#moveMessagesDialog[open]");
}

test("SC-61: the pinned chats are the first choices of Move to, in the chat list's order, and the message goes to the one shown", async t => {
  const { page, errors, stored } = await openApp(t);
  await send(page, "move me");
  await openMove(page, "move me");
  const shown = await choices(page, "#moveDestinationSelect");
  const inList = (await listed(page)).filter(name => name !== "NBA");
  assert.deepEqual(shown.slice(0, 2).sort(), ["📌 Yankee", "📌 Zulu"]);
  assert.deepEqual(shown.map(name => name.replace("📌 ", "")), inList);
  assert.equal(shown.filter(name => name.startsWith("📌")).length, 2);

  // The first pinned chat is chosen already; Move sends the message there.
  const target = await page.$eval("#moveDestinationSelect", select => select.value);
  assert.equal(target, await page.$eval("[data-chat-open-id]", row => row.dataset.chatOpenId));
  await page.click("#confirmMoveButton");
  await page.waitForSelector("#moveMessagesDialog", { state: "hidden" });
  assert.equal((await stored()).messages.find(message => message.text === "move me").chatId, target);
  assert.deepEqual(errors, []);
});

test("SC-61: several selected messages, and the split view's list, get the same order; a message in a pinned chat leaves that one out", async t => {
  const { page, errors } = await openApp(t);
  await send(page, "one");
  await send(page, "two");
  await page.evaluate(() => openMoveDialog(state.messages.filter(message => ["one", "two"].includes(message.text)).map(message => message.id)));
  assert.equal(await page.textContent("#moveMessagesTitle"), "Move 2 messages");
  const several = await choices(page, "#moveDestinationSelect");
  assert.deepEqual(several.slice(0, 2).sort(), ["📌 Yankee", "📌 Zulu"]);
  await page.click("#cancelMoveButton");

  await page.click("#splitViewButton");
  await page.waitForSelector("#splitChatSelect", { state: "visible" });
  assert.deepEqual(await choices(page, "#splitChatSelect"), several);
  await page.click("#splitViewButton");

  await openChat(page, "Zulu");
  await send(page, "in zulu");
  await openMove(page, "in zulu");
  const fromPinned = await choices(page, "#moveDestinationSelect");
  assert.equal(fromPinned[0], "📌 Yankee");
  assert.ok(!fromPinned.some(name => name.includes("Zulu")));
  assert.deepEqual(errors, []);
});
