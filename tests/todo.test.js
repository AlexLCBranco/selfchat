const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const core = require("../app-core");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-53: the To-do chat, the third chat power: tick boxes, a "Done" fold per day, "N open" in the
// chat list, and every open to-do from earlier days together under "Open". The page's clock and time
// zone are fixed. (The tick made with no connection is tested in cloud/test/phone.test.mjs.)

const TIME_ZONE = "America/Sao_Paulo"; // UTC-3 all year
const local = text => new Date(`${text}:00-03:00`).toISOString();
const NOW = "2026-12-22T15:00";
const put = (id, when, extra = {}) => ({ op: "put", store: "messages", value: { id, chatId: "nba", text: id, createdAt: local(when), editedAt: null, ...extra } });

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, { ops, viewport = { width: 1300, height: 850 }, make = true }) {
  const root = tempDir("todo");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport, timezoneId: TIME_ZONE, locale: "en-US" });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const saved = await request(server, "POST", "/api/commit", { ops });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.clock.setFixedTime(new Date(local(NOW)));
  const open = async () => {
    await page.goto(server.url);
    await page.waitForSelector("#storageScreen", { state: "hidden" });
    await page.evaluate(() => selectChat("nba"));
    await page.waitForSelector("#messageList [data-message-id]");
  };
  await open();
  if (make) {
    await page.evaluate(() => toggleChatPower("todo", "nba"));
    await page.waitForSelector("#messageList .todo-tick");
  }
  const stored = async id => (await request(server, "GET", "/api/state")).json.state.messages.find(message => message.id === id);
  return { page, errors, server, open, stored };
}

// Everything drawn, in order: day lines, folds, the "Open" heading, message ids (✓ = ticked).
const drawn = (page, list = "#messageList") => page.evaluate(selector => [...document.querySelector(selector).children].map(item =>
  item.matches(".day-divider") ? `-- ${item.textContent}`
    : item.matches(".todo-fold, .todo-open-head") ? `[${item.textContent}]`
      : item.matches(".section-divider") ? "[section]"
        : `${item.dataset.messageId}${item.classList.contains("todo-done") ? " ✓" : ""}`), list);
const tick = (page, id) => page.click(`#messageList [data-message-id="${id}"] > .todo-tick`);
const row = page => page.locator('[data-chat-id="nba"] .chat-row-preview').textContent();
async function waitStored(stored, id, check) {
  for (const deadline = Date.now() + 10000; ;) {
    const message = await stored(id);
    if (check(message)) return message;
    if (Date.now() > deadline) throw new Error(`not stored: ${JSON.stringify(message)}`);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

const THREE_DAYS = [
  put("old-open", "2026-12-19T10:00"), put("old-done", "2026-12-19T11:00", { doneAt: local("2026-12-20T09:00") }),
  put("old-sticker", "2026-12-19T12:00", { type: "sticker", stickerId: "fire" }),
  put("yesterday", "2026-12-21T10:00"),
  put("t1", "2026-12-22T09:00"), put("t2", "2026-12-22T10:00")
];

test("SC-53: what is a to-do, and queued fields leave the rest of a message alone", () => {
  assert.equal(core.isTodo({ text: "x" }), true);
  assert.equal(core.isTodo({ type: "image" }), true);
  assert.deepEqual([{ type: "divider" }, { type: "sticker" }, { text: "x", replyToId: "a" }, null].map(core.isTodo), [false, false, false, false]);
  const base = { id: "a", doneAt: "D", text: "old" };
  assert.deepEqual(JSON.stringify(core.withoutFields({ id: "a", text: "new", updatedAt: "U" }, base, { doneAt: null, updatedAt: "U" })), JSON.stringify({ id: "a", doneAt: "D", text: "new" }));
  assert.deepEqual(core.applyFields({ id: "a", doneAt: "D" }, { doneAt: null, x: 1 }), { id: "a", x: 1 });
  assert.equal(core.duplicateMessage(base, "b", "2026-12-22T10:00:00Z").doneAt, undefined, "a copy starts open");
});

test("SC-53: an open item from three days ago is under \"Open\"; tick, untick, the fold's count and the chat list's count", async t => {
  const { page, errors, open, stored } = await openApp(t, { ops: THREE_DAYS });
  assert.deepEqual(await drawn(page), ["-- Dec 19", "[Done · 1]", "old-sticker", "[Open · 4]", "old-open", "yesterday", "-- Today", "t1", "t2"]);
  assert.match(await page.locator('[data-message-id="old-open"] .todo-day').textContent(), /Dec 19/);
  assert.equal(await page.locator('[data-message-id="t1"] .todo-day').count(), 0);
  assert.equal(await row(page), "4 open");
  assert.equal(await page.locator('[data-message-id="old-sticker"] .todo-tick').count(), 0, "a sticker has no tick box");

  await tick(page, "t1");
  assert.deepEqual((await drawn(page)).slice(-3), ["-- Today", "[Done · 1]", "t2"]);
  assert.equal(await row(page), "3 open");
  const after = await waitStored(stored, "t1", message => message.doneAt);
  assert.equal(after.editedAt, null, "no \"edited\" mark");
  assert.equal(after.text, "t1");
  await tick(page, "t2");
  await page.waitForSelector('.todo-fold:text-is("Done · 2")');
  await tick(page, "old-open");
  assert.deepEqual(await drawn(page), ["-- Dec 19", "[Done · 2]", "old-sticker", "[Open · 1]", "yesterday", "-- Today", "[Done · 2]"]);

  // The fold opens and closes; a ticked item is grey and struck through, and unticks.
  await page.click('#messageList [data-todo-fold="2026-12-22"]');
  assert.deepEqual((await drawn(page)).slice(-4), ["-- Today", "[Done · 2]", "t1 ✓", "t2 ✓"]);
  assert.match(await page.locator('[data-message-id="t1"] .message-text').evaluate(item => getComputedStyle(item).textDecorationLine), /line-through/);
  await tick(page, "t1");
  assert.deepEqual((await drawn(page)).slice(-4), ["-- Today", "[Done · 1]", "t2 ✓", "t1"]);
  assert.equal("doneAt" in await waitStored(stored, "t1", message => !message.doneAt), false);

  // After a reload everything is as it was, with the folds closed again.
  await waitStored(stored, "old-open", message => message.doneAt);
  await open();
  assert.deepEqual(await drawn(page), ["-- Dec 19", "[Done · 2]", "old-sticker", "[Open · 2]", "yesterday", "-- Today", "[Done · 1]", "t1"]);
  await tick(page, "t1");
  await tick(page, "yesterday");
  assert.equal(await row(page), "Nothing open");
  assert.equal(await page.locator(".todo-open-head").count(), 0);
  // Undo in the toast.
  await page.click(".toast button");
  assert.equal(await row(page), "1 open");
  assert.deepEqual(errors, []);
});

test("SC-53: sending, replies, dividers, a link into a closed fold, an open edit box, and leaving the power", async t => {
  const { page, errors, stored } = await openApp(t, { ops: [...THREE_DAYS, put("reply", "2026-12-21T11:00", { replyToId: "yesterday", replyPreview: "yesterday" }), put("line", "2026-12-21T12:00", { type: "divider", text: "" })] });
  assert.equal(await page.locator('[data-message-id="reply"] .todo-tick, [data-message-id="line"] .todo-tick').count(), 0);
  assert.deepEqual((await drawn(page)).slice(3, 6), ["-- Yesterday", "reply", "line"], "they stay on their own day");
  // An edit box open in the list survives a tick and a send.
  await page.evaluate(() => startInlineMessageEdit("t2"));
  await page.waitForFunction(() => document.activeElement?.matches(".inline-message-edit textarea")); // the box places its cursor a frame later
  await page.fill(".inline-message-edit textarea", "t2 being written");
  await tick(page, "t1");
  await page.fill("#messageInput", "buy bread");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("buy bread")');
  assert.equal(await page.inputValue(".inline-message-edit textarea"), "t2 being written");
  await page.click('.inline-message-edit button[type="submit"]');
  assert.equal((await waitStored(stored, "t2", message => message.text === "t2 being written")).text, "t2 being written");
  const ids = (await drawn(page)).filter(item => !/^\[|^--/.test(item));
  assert.equal(ids.length, new Set(ids).size, "nothing is drawn twice");
  assert.equal(await page.locator('#messageList > [data-message-id]').last().locator(".message-text").textContent(), "buy bread");
  assert.equal(await row(page), "4 open");
  // Jumping to a ticked message opens its fold.
  await page.evaluate(() => scrollMessageIntoView("old-done"));
  assert.equal(await page.locator('#messageList [data-message-id="old-done"]').count(), 1);
  // Deleting and undoing.
  await page.evaluate(() => deleteMessagesWithUndo(["yesterday"]));
  await page.waitForSelector('#messageList [data-message-id="yesterday"]', { state: "detached" });
  assert.equal(await row(page), "3 open");
  // Not the To-do chat: the ordinary order again; the tick stays stored but is not shown.
  await page.evaluate(() => toggleChatPower("todo", "nba"));
  await page.waitForSelector("#messageList .todo-tick", { state: "detached" });
  assert.equal((await drawn(page))[1], "old-open");
  assert.equal(await page.locator(".todo-done, .todo-fold, .todo-open-head").count(), 0);
  assert.ok((await stored("t1")).doneAt);
  assert.equal(await row(page), "buy bread");
  assert.deepEqual(errors, []);
});

test("SC-53: the chat menu makes one chat the To-do chat; the split view ticks too; All Messages shows no box", async t => {
  const { page, errors, stored } = await openApp(t, { ops: THREE_DAYS, make: false });
  assert.equal(await page.locator(".todo-tick").count(), 0);
  await page.click('[data-chat-open-id="nba"]', { button: "right" });
  await page.click('#chatContextMenu [data-chat-action="todo"]:text-is("Make To-do chat")');
  await page.waitForSelector("#messageList .todo-tick");
  await page.evaluate(() => selectChat("soccer"));
  await page.evaluate(() => openSplitView("nba"));
  await page.waitForSelector("#splitMessageList .todo-tick");
  await page.click('#splitMessageList [data-message-id="t1"] > .todo-tick');
  await waitStored(stored, "t1", message => message.doneAt);
  assert.deepEqual((await drawn(page, "#splitMessageList")).slice(-3), ["-- Today", "[Done · 1]", "t2"]);
  await page.evaluate(() => openGlobalView());
  await page.waitForSelector("#messageList .global-message");
  assert.equal(await page.locator("#messageList .todo-tick").count(), 0);
  assert.equal(await page.locator('#messageList [data-message-id="t1"].todo-done').count(), 1);
  assert.deepEqual(errors, []);
});

test("SC-53: phone width: the tick box is beside the bubble, clear of the edge and of the text", async t => {
  const long = "a long thing to do that needs the whole width of the phone and then some more words ".repeat(3);
  const { page, errors } = await openApp(t, { ops: [put("long", "2026-12-22T09:00", { text: long })], viewport: { width: 360, height: 740 } });
  const box = await page.locator(".todo-tick").boundingBox();
  const bubble = await page.locator('[data-message-id="long"]').boundingBox();
  assert.ok(box.x >= 0, `on screen (${box.x})`);
  assert.ok(box.x + box.width <= bubble.x, "beside the bubble");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});
