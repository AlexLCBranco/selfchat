process.env.TZ = "America/Sao_Paulo"; // UTC-3 all year; the page gets the same zone below
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const core = require("../app-core");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-54: times read from a to-do's text, the time chip, "Due", snooze and repeat, with a fake clock.
// The ringing itself: cloud/test/reminders.test.mjs and reminders-e2e.test.mjs.

const TIME_ZONE = "America/Sao_Paulo";
const local = text => new Date(`${text}:00-03:00`).toISOString();
const NOW = "2026-12-22T15:00"; // a Tuesday

test("SC-54: the time is read from the text", () => {
  const read = (text, written = NOW) => core.readTodoTime(text, local(written));
  const expected = {
    "call the bank at 4ish pm": "2026-12-22T16:00",
    "buy bread tomorrow": "2026-12-23T09:00",
    "dentist friday 10am": "2026-12-25T10:00",
    "take the cake out in 2 hours": "2026-12-22T17:00",
    "watch the game tonight": "2026-12-22T20:00",
    "send it 4 jan at 14:30": "2027-01-04T14:30",
    "tuesday 9am": "2026-12-29T09:00",
    "call mom at 7": "2026-12-22T19:00",
    "at 2pm": "2026-12-23T14:00"
  };
  Object.entries(expected).forEach(([text, when]) => assert.equal(read(text), local(when), text));
  // Written at 01:00, "tomorrow" is the day after the night it still belongs to (SC-51).
  assert.equal(read("tomorrow", "2026-12-23T01:00"), local("2026-12-23T09:00"));
  ["buy milk", "look at 3 videos", "won 110-98 yesterday at 4pm", "sat down for 5 minutes", "https://x.com/at/4pm", "do it today", ""].forEach(text => assert.equal(read(text), null, text));
});

test("SC-54: snooze and repeat work out the right days", () => {
  const until = (choice, now) => core.todoSnoozeFields(choice, local(now)).snoozedUntil;
  assert.equal(until("later", NOW), local("2026-12-22T18:00"));
  assert.equal(until("later", "2026-12-22T21:00"), local("2026-12-22T23:00"));
  assert.equal(until("later", "2026-12-23T00:30"), local("2026-12-23T01:30"));
  assert.equal(until("tomorrow", NOW), local("2026-12-23T09:00"));
  assert.equal(until("week", NOW), local("2026-12-29T09:00"));

  const item = { id: "a", text: "gym friday 10am", createdAt: local(NOW) };
  core.applyFields(item, core.todoRepeatFields(item, "week", local(NOW)));
  // Ticked early, on Thursday: this week's is done, the next is the Friday after.
  core.applyFields(item, core.todoTickFields(item, local("2026-12-24T12:00")));
  assert.equal(core.isTodoOpen(item, local("2026-12-25T12:00")), false);
  assert.equal(core.isTodoOpen(item, local("2027-01-01T07:00")), true);
  assert.equal(core.todoDueAt(item), local("2027-01-01T10:00"));
  // Ticked again and unticked: open as before, not due since the first week.
  core.applyFields(item, core.todoTickFields(item, local("2027-01-01T08:00")));
  assert.equal(core.isTodoDone(item, local("2027-01-01T08:01")), true);
  core.applyFields(item, core.todoTickFields(item, local("2027-01-01T08:02")));
  assert.equal(core.isTodoOpen(item, local("2027-01-01T08:03")), true);
  assert.equal(core.isTodoDue(item, local("2027-01-01T08:03")), false);
  // Ending the repeat keeps it open.
  core.applyFields(item, core.todoRepeatFields(item, null, local("2027-01-01T08:04")));
  assert.equal(core.isTodoOpen(item, local("2027-01-01T08:05")), true);
  assert.equal(core.todoDueAt(item), local("2027-01-01T10:00"));
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const put = (id, when, text) => ({ op: "put", store: "messages", value: { id, chatId: "nba", text, createdAt: local(when), editedAt: null } });

async function openApp(t, ops) {
  const root = tempDir("todo-times");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, timezoneId: TIME_ZONE, locale: "en-US" });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  assert.equal((await request(server, "POST", "/api/commit", { ops })).status, 200);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.clock.install({ time: new Date(local(NOW)) });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.evaluate(() => selectChat("nba"));
  await page.evaluate(() => toggleChatPower("todo", "nba"));
  await page.waitForSelector("#messageList .todo-tick");
  const goTo = async when => {
    await page.clock.setSystemTime(new Date(local(when)));
    await page.clock.runFor(11000);
  };
  return { page, errors, server, goTo };
}

const drawn = page => page.evaluate(() => [...document.querySelector("#messageList").children].map(item => item.dataset.messageId || `[${item.textContent}]`));
const chip = (page, id) => page.locator(`#messageList [data-message-id="${id}"] .todo-time`);
const text = async locator => (await locator.textContent()).replace(/\s/g, " ");
async function menu(page, id, ...actions) {
  await page.click(`#messageList [data-message-id="${id}"] .message-text`, { button: "right" });
  for (const action of actions) await page.click(`#messageContextMenu [data-action="${action}"]`);
}

test("SC-54: the chip shows the time, changes and removes it; \"Remind me\" is there only without one", async t => {
  const { page, errors, server } = await openApp(t, [put("bank", "2026-12-22T14:00", "call the bank at 4ish pm"), put("milk", "2026-12-22T14:10", "buy milk")]);
  assert.equal(await text(chip(page, "bank")), "Today 4:00 PM");
  assert.equal(await chip(page, "milk").count(), 0);
  await menu(page, "bank");
  assert.equal(await page.isVisible('[data-action="todo-remind"]'), false);
  assert.equal(await page.isVisible('[data-action="todo-snooze-later"]'), false, "the choices open with Snooze");
  await page.keyboard.press("Escape");

  await chip(page, "bank").click();
  assert.equal(await page.inputValue("#todoTimeInput"), "2026-12-22T16:00");
  await page.fill("#todoTimeInput", "2026-12-23T10:30");
  await page.click('#todoTimeForm button[type="submit"]');
  assert.equal(await text(chip(page, "bank")), "Tomorrow 10:30 AM");
  await chip(page, "bank").click();
  await page.click("#removeTodoTimeButton");
  assert.equal(await chip(page, "bank").count(), 0, "removed, though the text still names a time");

  await menu(page, "milk", "todo-remind");
  assert.equal(await page.inputValue("#todoTimeInput"), "2026-12-22T16:00", "the next full hour");
  await page.click('#todoTimeForm button[type="submit"]');
  assert.equal(await text(chip(page, "milk")), "Today 4:00 PM");
  await page.clock.runFor(2000);
  for (const deadline = Date.now() + 10000; ;) {
    const { messages } = (await request(server, "GET", "/api/state")).json.state;
    const bank = messages.find(message => message.id === "bank");
    if (bank.remindAt === "" && messages.find(message => message.id === "milk").remindAt === local("2026-12-22T16:00")) {
      assert.equal(bank.editedAt, null);
      break;
    }
    assert.ok(Date.now() < deadline, "stored");
    await page.clock.runFor(1000);
  }
  await page.reload();
  await page.waitForSelector("#messageList .todo-tick");
  assert.equal(await chip(page, "bank").count(), 0);
  assert.deepEqual(errors, []);
});

test("SC-54: at its time an item is \"Due\" at the top of Open; snooze sends it back", async t => {
  const { page, errors, goTo } = await openApp(t, [put("edited", "2026-12-22T14:20", "bread at 5pm"), put("old", "2026-12-20T10:00", "renew passport"), put("milk", "2026-12-22T14:00", "buy milk"), put("bank", "2026-12-22T14:10", "call the bank at 4ish pm")]);
  // Editing the text reads its time again.
  await page.evaluate(() => { startInlineMessageEdit("edited"); });
  await page.clock.runFor(100); // the box places its cursor a frame later
  await page.waitForFunction(() => document.activeElement?.matches(".inline-message-edit textarea")); // the box places its cursor a frame later
  await page.fill(".inline-message-edit textarea", "bread at 9pm");
  await page.click('.inline-message-edit button[type="submit"]');
  await page.waitForFunction(() => /9:00/.test(document.querySelector('[data-message-id="edited"] .todo-time').textContent));
  await page.click('#messageList [data-message-id="edited"] > .todo-tick');
  assert.deepEqual(await drawn(page), ["[Open · 3]", "old", "[Today]", "[Done · 1]", "milk", "bank"]);
  await goTo("2026-12-22T15:59");
  assert.equal((await drawn(page)).at(-1), "bank");
  await goTo("2026-12-22T16:00");
  assert.deepEqual(await drawn(page), ["[Open · 3]", "bank", "old", "[Today]", "[Done · 1]", "milk"]);
  assert.equal(await text(chip(page, "bank")), "Due · Today 4:00 PM");
  await menu(page, "bank", "todo-snooze", "todo-snooze-later");
  assert.equal(await text(chip(page, "bank")), "Today 7:00 PM");
  assert.equal((await drawn(page)).at(-1), "bank");
  await menu(page, "milk", "todo-snooze", "todo-snooze-tomorrow");
  assert.equal(await text(chip(page, "milk")), "Tomorrow 9:00 AM");
  await menu(page, "old", "todo-snooze", "todo-snooze-week");
  assert.match(await text(chip(page, "old")), /^Dec 29 9:00 AM$/);
  await goTo("2026-12-22T19:00");
  assert.equal((await drawn(page))[1], "bank");
  await page.click('#messageList [data-message-id="bank"] > .todo-tick');
  assert.equal((await drawn(page)).includes("bank"), false);
  assert.deepEqual(errors, []);
});

test("SC-54: a repeating item comes back open on its next day", async t => {
  const { page, errors, goTo } = await openApp(t, [put("plants", "2026-12-22T14:00", "water the plants at 6pm"), put("milk", "2026-12-22T14:10", "buy milk")]);
  await menu(page, "plants", "todo-repeat", "todo-repeat-day");
  assert.equal(await text(page.locator(".todo-repeat")), "↻ Every day");
  await page.click('#messageList [data-message-id="plants"] > .todo-tick');
  assert.deepEqual(await drawn(page), ["[Open · 1]", "[Today]", "[Done · 1]", "milk"]);
  await goTo("2026-12-23T05:59");
  assert.equal(await page.locator('[data-chat-id="nba"] .chat-row-preview').textContent(), "1 open");
  await goTo("2026-12-23T06:00");
  assert.equal(await page.locator('[data-chat-id="nba"] .chat-row-preview').textContent(), "2 open");
  assert.equal(await text(chip(page, "plants")), "Today 6:00 PM");
  await goTo("2026-12-23T18:00");
  assert.equal(await text(chip(page, "plants")), "Due · Today 6:00 PM");
  await menu(page, "plants", "todo-repeat", "todo-repeat-none");
  assert.equal(await page.locator(".todo-repeat").count(), 0);
  assert.equal(await page.locator('#messageList [data-message-id="plants"]').count(), 1, "still open");
  assert.deepEqual(errors, []);
});

test("what the phone rings for: open to-dos with a time to come, and a ticked repeating one at its next time", () => {
  const now = new Date("2026-12-22T12:00:00-03:00");
  const make = (id, fields) => ({ id, chatId: "todo", createdAt: "2026-12-22T11:00:00-03:00", ...fields });
  const list = core.todoReminders([
    make("evening", { text: "call mum at 5pm" }),
    make("none", { text: "buy milk" }),
    make("ticked", { text: "pay at 3pm", doneAt: "2026-12-22T11:30:00-03:00" }),
    make("daily", { text: "vitamins at 10am", createdAt: "2026-12-21T08:00:00-03:00", repeat: { every: "day", from: "2026-12-21" }, doneAt: "2026-12-22T10:05:00-03:00" }),
    make("removed", { text: "shop at 4pm", remindAt: "" }),
    make("snoozed", { text: "email", snoozedUntil: "2026-12-22T15:00:00-03:00" }),
    make("divider", { type: "divider", text: "at 5pm" }),
    make("justDue", { text: "x", remindAt: "2026-12-22T11:59:00-03:00" }),
    make("longPast", { text: "x", remindAt: "2026-12-20T11:59:00-03:00" })
  ], now);
  assert.deepEqual(list.map(item => [item.id, new Date(item.at).toISOString()]), [
    ["justDue", "2026-12-22T14:59:00.000Z"], ["snoozed", "2026-12-22T18:00:00.000Z"], ["evening", "2026-12-22T20:00:00.000Z"], ["daily", "2026-12-23T13:00:00.000Z"]
  ]);
  assert.equal(list[2].text, "call mum at 5pm");
  assert.equal(core.todoReminders([make("long", { text: `at 5pm ${"a".repeat(300)}` })], now)[0].text.length, 120);
});
