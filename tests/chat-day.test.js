const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-51: a chat's day turns at 06:00 local time, not at midnight, in every place that shows a day.
// The page's clock and time zone are fixed, so the result does not depend on when the test runs.

const TIME_ZONE = "America/Sao_Paulo"; // UTC-3 all year
const local = text => new Date(`${text}:00-03:00`).toISOString();

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, { now, ops }) {
  const root = tempDir("chat-day");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, timezoneId: TIME_ZONE, locale: "en-US" });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const saved = await request(server, "POST", "/api/commit", { ops });
  assert.equal(saved.status, 200);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  const openAt = async when => {
    await page.clock.setFixedTime(new Date(local(when)));
    await page.goto(server.url);
    await page.waitForSelector("#storageScreen", { state: "hidden" });
    await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
    await page.waitForSelector("#messageList [data-message-id]");
  };
  await openAt(now);
  return { page, errors, openAt };
}

const put = (id, when, extra = {}) => ({ op: "put", store: "messages", value: { id, chatId: "nba", text: id, createdAt: local(when), editedAt: null, ...extra } });

// Day lines, section lines and message ids in the order they show.
const timeline = (page, list = "#messageList") => page.evaluate(selector => [...document.querySelectorAll(`${selector} .day-divider, ${selector} .section-divider, ${selector} [data-message-id]`)]
  .map(item => item.matches(".day-divider") ? `-- ${item.textContent}` : item.matches(".section-divider") ? "[section]" : item.dataset.messageId), list);

const NIGHT = [put("m2358", "2026-12-18T23:58"), put("m0004", "2026-12-19T00:04"), put("m0559", "2026-12-19T05:59"), put("m0600", "2026-12-19T06:00")];

test("SC-51: 23:58, 00:04 and 05:59 share one day line, 06:00 starts the next; the same in All Messages and the split view", async t => {
  const { page, errors } = await openApp(t, { now: "2026-12-19T12:00", ops: NIGHT });
  const expected = ["-- Yesterday", "m2358", "m0004", "m0559", "-- Today", "m0600"];
  assert.deepEqual(await timeline(page), expected);
  // The message's own time stays the real one.
  assert.match(await page.locator('#messageList [data-message-id="m0004"] .message-meta').innerText(), /12:04\sAM/);

  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Soccer")`);
  await page.click("#splitViewButton");
  await page.waitForSelector("#splitMessageList", { state: "attached" });
  if (await page.locator("#splitMessageList [data-message-id]").count() === 0) await page.selectOption("#splitChatSelect", "nba");
  assert.deepEqual(await timeline(page, "#splitMessageList"), expected);

  await page.evaluate(() => openGlobalView());
  await page.waitForSelector("#messageList .global-message-group");
  assert.deepEqual(await timeline(page), expected);
  assert.deepEqual(errors, []);
});

test("SC-51: \"Today\" and \"Yesterday\" at 02:00 and at 07:00, in the chat and the chat list", async t => {
  const { page, errors, openAt } = await openApp(t, { now: "2026-12-19T02:00", ops: [put("thu", "2026-12-17T22:00"), ...NIGHT.slice(0, 2)] });
  const rowTime = () => page.evaluate(() => formatSidebarTime(messagesFor("nba").at(-1).createdAt));
  const rowText = () => page.locator('[data-chat-open-id="nba"]').innerText();
  // 02:00: the night still belongs to Friday the 18th.
  assert.deepEqual(await timeline(page), ["-- Yesterday", "thu", "-- Today", "m2358", "m0004"]);
  assert.match(await rowTime(), /^12:04\sAM$/);
  assert.match(await rowText(), /12:04\sAM/);
  await openAt("2026-12-19T07:00");
  assert.deepEqual(await timeline(page), ["-- Dec 17", "thu", "-- Yesterday", "m2358", "m0004"]);
  assert.equal(await rowTime(), "Dec 18");
  assert.match(await rowText(), /Dec 18/);
  assert.deepEqual(errors, []);
});

test("SC-51: a message at 01:00 on 1 January belongs to 31 December of the year before", async t => {
  const { page, errors, openAt } = await openApp(t, { now: "2027-01-01T01:30", ops: [put("eve", "2026-12-31T22:00"), put("ny", "2027-01-01T01:00")] });
  assert.deepEqual(await timeline(page), ["-- Today", "eve", "ny"]);
  await openAt("2027-01-03T12:00");
  assert.deepEqual(await timeline(page), ["-- Dec 31, 2026", "eve", "ny"]);
  assert.deepEqual(errors, []);
});

test("SC-51: a section line and the labels of deleted and starred messages follow the same day", async t => {
  const { page, errors } = await openApp(t, {
    now: "2026-12-19T12:00",
    ops: NIGHT
  });
  // A section placed at 03:00 belongs to the night before: no day line of its own.
  const withSection = await page.evaluate(at => {
    activeChat().sections = [{ id: "s1", name: "", at }];
    refreshDayDividers();
    return [...document.querySelectorAll("#messageList .day-divider, #messageList .section-divider")].map(item => item.matches(".day-divider") ? item.textContent : "[section]");
  }, local("2026-12-19T03:00"));
  assert.deepEqual(withSection, ["Yesterday", "[section]", "Today"]);
  // Trash, starred, the gallery and the picture viewer all write the day with formatDay.
  assert.deepEqual(await page.evaluate(values => values.map(formatDay), [local("2026-12-19T00:04"), local("2026-12-19T06:00"), local("2026-12-18T05:59")]), ["Yesterday", "Today", "Dec 17"]);
  assert.deepEqual(errors, []);
});
