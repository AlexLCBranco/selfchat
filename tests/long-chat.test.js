const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { chatDayOf } = require("../app-core.js");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-36: a long chat draws only its newest messages and adds older ones as the list scrolls up.
// Drawing every message of the owner's 2,300-message chat made opening it take 0.5 s on the PC and
// 1.5–2.4 s with a phone's CPU, and every key, send and scroll lay out ~40,000 elements.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const HOUR = 60 * 60 * 1000;
const START = Date.UTC(2026, 0, 1, 12);
const at = index => new Date(START + index * 3 * HOUR).toISOString();

function longChatBackup(count) {
  const words = "pick and roll from the left wing then a corner three that rims out before the putback".split(" ");
  const messages = Array.from({ length: count }, (_, index) => ({
    id: `m-${index}`,
    chatId: "hoops",
    // Varied lengths, like real notes: one line to a short paragraph.
    text: `note ${index} ${index === 5 ? "zebra " : ""}` + Array.from({ length: 4 + (index * 7) % 40 }, (_, w) => words[(index + w) % words.length]).join(" "),
    createdAt: at(index),
    editedAt: null,
    ...(index === count - 2 ? { replyToId: "m-3" } : {})
  }));
  return {
    schemaVersion: 4,
    exportedAt: new Date(START).toISOString(),
    activeChatId: "unsorted",
    chats: [
      { id: "unsorted", name: "Unsorted", emoji: "📥", createdAt: "2026-01-01T00:00:03.000Z", permanent: true },
      {
        id: "hoops", name: "Hoops", emoji: "🏀", createdAt: "2026-01-01T00:00:02.000Z",
        // One divider among the oldest messages, one among the newest.
        sections: [
          { id: "s-old", name: "Old batch", at: new Date(Date.parse(at(10)) - 1000).toISOString() },
          { id: "s-new", name: "New batch", at: new Date(Date.parse(at(count - 5)) - 1000).toISOString() }
        ]
      }
    ],
    messages, customStickers: [], trash: [], deletedChatIds: [], deletedMessageIds: [], drafts: {}, attachments: []
  };
}

async function openApp(t, count, contextOptions = {}) {
  const root = tempDir("long-chat");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, ...contextOptions });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const imported = await request(server, "POST", "/api/import", longChatBackup(count));
  assert.equal(imported.status, 200, JSON.stringify(imported.json));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  return { page, errors };
}

// From the click until the frame after the chat was drawn (layout and paint included).
function timeOpen(page, name) {
  return page.evaluate(async name => {
    const button = [...document.querySelectorAll("[data-chat-open-id]")].find(item => item.querySelector(".chat-row-name").textContent === name);
    const start = performance.now();
    button.click();
    document.body.getBoundingClientRect();
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    return performance.now() - start;
  }, name);
}

test("a chat with 1,000 messages opens in under 300 ms, even with a phone's slower CPU", async t => {
  const { page, errors } = await openApp(t, 1000);
  // A phone is several times slower than this PC: measure with the CPU slowed 4×.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const times = [];
  for (let run = 0; run < 3; run += 1) {
    await timeOpen(page, "Unsorted");
    await page.waitForTimeout(300);
    times.push(await timeOpen(page, "Hoops"));
    await page.waitForTimeout(300);
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const median = times.sort((a, b) => a - b)[1];
  assert.ok(median < 300, `opening the 1,000-message chat took ${times.map(Math.round).join(", ")} ms (median over 300 ms)`);
  assert.deepEqual(errors, []);
});

test("a long chat draws its newest page at the bottom, adds older messages while scrolling up and keeps the view still", async t => {
  const { page, errors } = await openApp(t, 1000);
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Hoops")`);
  await page.waitForSelector("#activeChatName:text-is(\"Hoops\")");
  const drawn = () => page.evaluate(() => [...document.querySelectorAll("#messageList [data-message-id]")].map(item => item.dataset.messageId));
  let ids = await drawn();
  assert.equal(ids.length, 120);
  assert.equal(ids[0], "m-880");
  assert.equal(ids.at(-1), "m-999");
  // Opens at the bottom; the newest section divider is there, the old one is not drawn yet.
  await page.waitForFunction(() => { const stage = document.querySelector("#messageStage"); return stage.scrollHeight - stage.scrollTop - stage.clientHeight < 4; });
  assert.equal(await page.locator('[data-section-id="s-new"]').count(), 1);
  assert.equal(await page.locator('[data-section-id="s-old"]').count(), 0);

  // Scroll to the top: older messages are drawn above, and the message that was at the top stays put.
  const before = await page.evaluate(() => {
    const stage = document.querySelector("#messageStage");
    stage.scrollTop = 0;
    const first = document.querySelector('[data-message-id="m-880"]');
    return first.getBoundingClientRect().top;
  });
  await page.waitForFunction(() => document.querySelectorAll("#messageList [data-message-id]").length > 120);
  ids = await drawn();
  assert.equal(ids[0], `m-${1000 - ids.length}`);
  assert.equal(ids.at(-1), "m-999");
  const after = await page.evaluate(() => document.querySelector('[data-message-id="m-880"]').getBoundingClientRect().top);
  assert.ok(Math.abs(after - before) < 2, `the view jumped by ${after - before} px`);

  // One date divider per day, none repeated where a page of older messages was joined on.
  const days = await page.evaluate(() => [...document.querySelectorAll("#messageList .day-divider")].map(item => item.textContent));
  assert.equal(new Set(days).size, days.length, "a day divider is repeated");
  const allDays = new Set(Array.from({ length: ids.length }, (_, index) => chatDayOf(Date.parse("2026-01-01T12:00:00Z") + (1000 - ids.length + index) * 3 * 3600000)));
  assert.equal(days.length, allDays.size);

  // Keep scrolling up until the oldest message: everything is drawn, with the old divider.
  for (let step = 0; step < 60 && (await drawn())[0] !== "m-0"; step += 1) {
    await page.evaluate(() => { document.querySelector("#messageStage").scrollTop = 0; });
    await page.waitForTimeout(40);
  }
  assert.equal((await drawn()).length, 1000);
  assert.equal(await page.locator('[data-section-id="s-old"]').count(), 1);
  const sectionOrder = await page.evaluate(() => {
    const section = document.querySelector('[data-section-id="s-old"]');
    let next = section.nextElementSibling;
    while (next && !next.dataset.messageId) next = next.nextElementSibling;
    return next?.dataset.messageId;
  });
  assert.equal(sectionOrder, "m-10");
  assert.deepEqual(errors, []);
});

test("jumping to an old message draws it; a new message still shows at the bottom", async t => {
  const { page, errors } = await openApp(t, 1000);
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Hoops")`);
  await page.waitForSelector("#activeChatName:text-is(\"Hoops\")");
  assert.equal(await page.locator('[data-message-id="m-3"]').count(), 0);

  // The reply quote on m-998 points at m-3, which is not drawn yet.
  await page.click('[data-message-id="m-998"] .reply-quote');
  await page.waitForSelector('[data-message-id="m-3"]');
  await page.waitForFunction(() => {
    const target = document.querySelector('[data-message-id="m-3"]').getBoundingClientRect();
    const stage = document.querySelector("#messageStage").getBoundingClientRect();
    return target.top >= stage.top && target.bottom <= stage.bottom;
  });

  // Search for one of the oldest messages: it is drawn and marked.
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Unsorted")`);
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Hoops")`);
  assert.equal(await page.locator("#messageList [data-message-id]").count(), 120);
  await page.click("#messageSearchButton");
  await page.fill("#messageSearchInput", "zebra");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 1\")");
  assert.equal(await page.locator('[data-message-id="m-5"].search-match-active').count(), 1);
  await page.press("#messageSearchInput", "Escape");

  // A result of the sidebar's message search opens the chat at that old message.
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Unsorted")`);
  await page.fill("#chatFilterInput", "zebra");
  await page.click('[data-search-message-id="m-5"]');
  await page.waitForSelector('[data-message-id="m-5"]');
  await page.waitForFunction(() => {
    const target = document.querySelector('[data-message-id="m-5"]').getBoundingClientRect();
    const stage = document.querySelector("#messageStage").getBoundingClientRect();
    return target.top >= stage.top && target.bottom <= stage.bottom;
  });
  await page.fill("#chatFilterInput", "");

  // Sending a message adds it at the bottom, drawn and scrolled to.
  await page.fill("#messageInput", "fresh note");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message:last-of-type .message-text:text-is("fresh note")');
  await page.waitForFunction(() => { const stage = document.querySelector("#messageStage"); return stage.scrollHeight - stage.scrollTop - stage.clientHeight < 4; });

  // After a reload the chat opens with its newest page again.
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Hoops")`);
  await page.waitForSelector('#messageList .message-text:text-is("fresh note")');
  assert.equal(await page.locator("#messageList [data-message-id]").count(), 120);
  assert.deepEqual(errors, []);
});

test("the oldest message of a short chat, restored from Trash, shows again without scrolling (SC-36 regression)", async t => {
  const { page, errors } = await openApp(t, 3);
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("Hoops")`);
  await page.waitForSelector('#messageList [data-message-id="m-0"]');
  await page.click('#messageList [data-message-id="m-0"]', { button: "right" });
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForSelector('#messageList [data-message-id="m-0"]', { state: "detached" });
  await page.click("#settingsButton");
  await page.click("#openTrashButton");
  await page.waitForSelector("#trashDialog[open]");
  await page.click('.trash-row [data-trash-action="restore"]');
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForSelector('#messageList [data-message-id="m-0"]', { timeout: 5000 });
  assert.deepEqual(await page.$$eval("#messageList [data-message-id]", items => items.map(item => item.dataset.messageId)), ["m-0", "m-1", "m-2"]);
  assert.deepEqual(errors, []);
});
