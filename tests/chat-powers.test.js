const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const core = require("../app-core");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-42: chat powers. The batch tools (divider button, numbering, project and kind chips, Copy batch,
// Save pictures, Paste receipt, the sent / open row) belong to the Backlog chat only, as the games
// row belongs to the Bets chat. One chat at a time has each power. At the update, the chat that
// already holds the batch dividers is the Backlog chat by itself, without anything being written.

const at = ms => new Date(Date.UTC(2026, 11, 1) + ms).toISOString();

test("powers are one list; Backlog is adopted by the chat with the dividers until the owner chooses", () => {
  assert.deepEqual(core.CHAT_POWERS.map(power => power.key), ["bets", "ladders", "backlog", "todo"]);
  const chats = () => [{ id: "a" }, { id: "ideas" }, { id: "misc" }];
  const messages = [
    { id: "d0", chatId: "misc", type: "divider", createdAt: at(0) },
    { id: "d1", chatId: "ideas", type: "divider", createdAt: at(1) },
    { id: "t1", chatId: "ideas", text: "x", createdAt: at(2) },
    { id: "d2", chatId: "ideas", type: "divider", createdAt: at(3) },
    { id: "gone", chatId: "deleted-chat", type: "divider", createdAt: at(4) },
    { id: "gone2", chatId: "deleted-chat", type: "divider", createdAt: at(5) },
    { id: "gone3", chatId: "deleted-chat", type: "divider", createdAt: at(6) }
  ];
  // The update: no chat has the field, so the chat with the most dividers (of chats that exist) has it.
  assert.equal(core.powerChatId("backlog", chats(), messages), "ideas");
  // A tie goes to the chat with the latest divider.
  assert.equal(core.chatWithMostDividers(chats(), [...messages, { id: "d3", chatId: "misc", type: "divider", createdAt: at(9) }]), "misc");
  // No dividers anywhere: no Backlog chat. Bets never adopts.
  assert.equal(core.powerChatId("backlog", chats(), []), null);
  assert.equal(core.powerChatId("bets", chats(), messages), null);
  assert.equal(core.powerChatId("nope", chats(), messages), null);

  // Making another chat the Backlog chat: only it has the power from then on.
  const list = chats();
  const changed = core.setChatPower("backlog", list, "a", true, at(10), messages);
  assert.deepEqual(changed.map(chat => chat.id), ["a"]);
  assert.equal(core.powerChatId("backlog", list, messages), "a");
  // Turning it off writes false, so the chat with the dividers is not adopted again.
  assert.deepEqual(core.setChatPower("backlog", list, "a", false, at(11), messages).map(chat => chat.id), ["a"]);
  assert.equal(list.find(chat => chat.id === "a").backlog, false);
  assert.equal(core.powerChatId("backlog", list, messages), null);

  // Turning off the adopted chat (no field yet) also writes false.
  const adopted = chats();
  assert.deepEqual(core.setChatPower("backlog", adopted, "ideas", false, at(12), messages).map(chat => chat.id), ["ideas"]);
  assert.equal(core.powerChatId("backlog", adopted, messages), null);
  // Turning off a chat that does not have it changes nothing.
  assert.deepEqual(core.setChatPower("backlog", chats(), "misc", false, at(12), messages), []);

  // One at a time: making a second chat takes it from the first; Bets is cleared by deleting the field.
  const bets = [{ id: "a", bets: true }, { id: "b" }];
  assert.deepEqual(core.setChatPower("bets", bets, "b", true, at(13)).map(chat => chat.id), ["a", "b"]);
  assert.deepEqual(bets.map(chat => chat.bets), [undefined, true]);
  assert.equal("bets" in bets[0], false);
  assert.equal(core.setChatPower("bets", bets, "missing", true), null);
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, backup = null) {
  const root = tempDir("powers");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  if (backup) {
    const imported = await request(server, "POST", "/api/import", backup);
    assert.equal(imported.status, 200, JSON.stringify(imported.json));
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  return { page, errors, server, saved: async () => (await request(server, "GET", "/api/state")).json.state };
}

async function openChat(page, name) {
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("${name}")`);
  await page.waitForFunction(chat => document.querySelector("#activeChatName")?.textContent === chat, name);
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

// What batch UI the open chat shows.
function batchUi(page) {
  return page.evaluate(() => {
    const visible = element => Boolean(element) && !element.hidden && element.getClientRects().length > 0;
    const list = document.querySelector("#messageList");
    return {
      dividerButton: visible(document.querySelector("#dividerButton")),
      numbers: [...list.querySelectorAll(".batch-number")].filter(visible).map(item => item.textContent),
      chips: list.querySelectorAll("[data-project-chip], [data-kind-chip]").length,
      receiptTags: list.querySelectorAll(".receipt-tag").length,
      batchActions: list.querySelectorAll("[data-batch-copy], [data-batch-receipt], [data-batch-pictures], [data-batch-state]").length,
      summaries: list.querySelectorAll(".batch-summary").length,
      dividers: list.querySelectorAll(".batch-divider").length
    };
  });
}

test("SC-42: the divider button and every batch tool are only in the Backlog chat; a plain chat has none and gets its space back", async t => {
  const { page, errors, saved, server } = await openApp(t);
  // A dash line in Soccer sent before SC-49 (typed now, it would become a divider): stored as text.
  const old = { id: "old-dashes", chatId: "soccer", text: "----------", createdAt: new Date(Date.now() - 60000).toISOString(), editedAt: null };
  assert.equal((await request(server, "POST", "/api/commit", { ops: [{ op: "put", store: "messages", value: old }] })).status, 200);
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  // Nothing is the Backlog chat yet: no chat has the button.
  await openChat(page, "NBA");
  assert.equal((await batchUi(page)).dividerButton, false);
  const plainWidth = await page.locator("#messageInput").boundingBox().then(box => box.width);

  await makeBacklogChat(page, "NBA");
  assert.equal((await batchUi(page)).dividerButton, true);
  const backlogWidth = await page.locator("#messageInput").boundingBox().then(box => box.width);
  assert.ok(plainWidth > backlogWidth, `a plain chat's typing box is wider (${plainWidth} > ${backlogWidth})`);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider .batch-summary");
  await sendText(page, "first idea");
  await sendText(page, "second idea");
  let ui = await batchUi(page);
  assert.deepEqual(ui.numbers, ["1", "2"]);
  assert.equal(ui.chips, 4, "a project and a kind chip on each item");
  assert.equal(ui.batchActions >= 3, true, "Copy batch, Paste receipt, the sent row");
  // The chat menu says so.
  await page.click('[data-chat-open-id]:has(.chat-row-name:text-is("NBA"))', { button: "right" });
  assert.equal(await page.textContent('#chatContextMenu [data-chat-action="backlog"]'), "Not the Backlog chat");
  assert.equal(await page.textContent('#chatContextMenu [data-chat-action="bets"]'), "Make Bets chat");
  await page.keyboard.press("Escape");

  // A plain chat: no button, no numbers, no chips, a dash line cannot become a divider.
  await openChat(page, "Soccer");
  await page.waitForSelector('#messageList .message-text:text-is("----------")');
  await sendText(page, "plain note");
  ui = await batchUi(page);
  assert.deepEqual({ ...ui, numbers: ui.numbers.length }, { dividerButton: false, numbers: 0, chips: 0, receiptTags: 0, batchActions: 0, summaries: 0, dividers: 0 });
  await page.click('#messageList .message:has(.message-text:text-is("----------"))', { button: "right" });
  assert.equal(await page.isVisible('#messageContextMenu [data-action="to-divider"]'), false);
  assert.equal(await page.isVisible('#messageContextMenu [data-action="project"]'), false);
  await page.keyboard.press("Escape");

  // Making Soccer the Backlog chat takes it from NBA: NBA's divider stays, as a plain line.
  await makeBacklogChat(page, "Soccer");
  assert.equal((await batchUi(page)).dividerButton, true);
  await openChat(page, "NBA");
  ui = await batchUi(page);
  assert.deepEqual({ ...ui, numbers: ui.numbers.length }, { dividerButton: false, numbers: 0, chips: 0, receiptTags: 0, batchActions: 0, summaries: 0, dividers: 1 });
  assert.equal(await page.isVisible("#messageList .batch-divider .message-menu-trigger"), true, "the plain line can still be deleted from its menu");
  assert.deepEqual((await saved()).chats.filter(chat => "backlog" in chat).map(chat => [chat.name, chat.backlog]).sort(), [["NBA", false], ["Soccer", true]]);

  // Not the Backlog chat: no chat has the tools, and the old dividers are not adopted again after a reload.
  await page.click('[data-chat-open-id]:has(.chat-row-name:text-is("Soccer"))', { button: "right" });
  await page.click('#chatContextMenu [data-chat-action="backlog"]');
  await page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("Soccer is no longer the Backlog chat"));
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  for (const name of ["NBA", "Soccer"]) {
    await openChat(page, name);
    assert.equal((await batchUi(page)).dividerButton, false, name);
  }
  assert.deepEqual(errors, []);
});

test("SC-42: at the update the chat holding the batch dividers is the Backlog chat by itself; nothing is written; other chats' dividers are plain lines", async t => {
  const backup = {
    schemaVersion: 4,
    exportedAt: at(0),
    activeChatId: "unsorted",
    chats: [
      { id: "unsorted", name: "Unsorted", emoji: "📥", createdAt: at(0), permanent: true },
      { id: "ideas", name: "Feature backlog", emoji: "💡", createdAt: at(1) },
      { id: "misc", name: "Misc", emoji: "🗒️", createdAt: at(2) }
    ],
    messages: [
      { id: "old-divider", chatId: "misc", type: "divider", createdAt: at(10), editedAt: null },
      { id: "misc-note", chatId: "misc", text: "misc note", project: "Gauntlet", kind: "idea", createdAt: at(11), editedAt: null },
      { id: "d1", chatId: "ideas", type: "divider", sentAt: at(20), receiptDay: "2026-12-01", createdAt: at(12), editedAt: null },
      { id: "i1", chatId: "ideas", text: "item one", project: "Gauntlet", kind: "question", became: "BT-88", createdAt: at(13), editedAt: null },
      { id: "i2", chatId: "ideas", text: "item two", createdAt: at(14), editedAt: null },
      { id: "d2", chatId: "ideas", type: "divider", createdAt: at(30), editedAt: null },
      { id: "i3", chatId: "ideas", text: "item three", createdAt: at(31), editedAt: null }
    ],
    customStickers: [], trash: [], deletedChatIds: [], deletedMessageIds: [], drafts: {}, attachments: []
  };
  const { page, errors, saved } = await openApp(t, backup);
  const before = JSON.stringify((await saved()).chats);

  await openChat(page, "Feature backlog");
  await page.waitForSelector('#messageList .message-text:text-is("item three")');
  const ui = await batchUi(page);
  assert.equal(ui.dividerButton, true);
  assert.deepEqual(ui.numbers, ["1", "2", "1"]);
  assert.equal(ui.summaries, 2);
  assert.equal(ui.receiptTags > 0, true, "the receipt tag still shows");
  assert.match(await page.textContent('#messageList [data-message-id="d1"] .batch-status'), /Sent/);
  assert.equal(await page.isVisible('#messageList [data-message-id="i1"] [data-project-chip]'), true);
  // Copy batch still works there.
  await page.evaluate(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); } } });
  });
  await page.click('#messageList [data-message-id="d2"] [data-batch-copy]');
  await page.waitForFunction(() => window.__copied.length === 1);
  assert.match(await page.evaluate(() => window.__copied[0]), /1\. .*item three/);

  // The other chat's old divider is a plain line, and its message has no chips.
  await openChat(page, "Misc");
  await page.waitForSelector('#messageList .message-text:text-is("misc note")');
  const misc = await batchUi(page);
  assert.deepEqual({ ...misc, numbers: misc.numbers.length }, { dividerButton: false, numbers: 0, chips: 0, receiptTags: 0, batchActions: 0, summaries: 0, dividers: 1 });

  // Opening and reading wrote nothing to the chats (Copy batch only marks the divider sent).
  assert.equal(JSON.stringify((await saved()).chats), before);
  assert.deepEqual(errors, []);
});
