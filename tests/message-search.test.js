const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// Message search in a long chat. Every key used to redraw the whole chat (3–10 s a key with the
// owner's 2,290-message NBA chat); now only the bubbles whose highlight changes are redrawn.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

function longChatBackup(count) {
  const start = Date.UTC(2026, 0, 1, 12);
  const messages = Array.from({ length: count }, (_, index) => ({
    id: `m-${index}`,
    chatId: "nba",
    text: index % 500 === 7 ? `LeBron note ${index}` : `game recap ${index}`,
    createdAt: new Date(start + index * 3 * 60 * 60 * 1000).toISOString(),
    editedAt: null
  }));
  return {
    schemaVersion: 4,
    exportedAt: new Date(start).toISOString(),
    activeChatId: "nba",
    chats: [
      { id: "unsorted", name: "Unsorted", emoji: "📥", createdAt: "2026-01-01T00:00:03.000Z", permanent: true },
      { id: "nba", name: "NBA", emoji: "🏀", createdAt: "2026-01-01T00:00:02.000Z" }
    ],
    messages, customStickers: [], trash: [], deletedChatIds: [], deletedMessageIds: [], drafts: {}, attachments: []
  };
}

test("message search in a long chat redraws only matching bubbles, highlights, navigates and clears", async t => {
  const root = tempDir("search");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const imported = await request(server, "POST", "/api/import", longChatBackup(2000));
  assert.equal(imported.status, 200, JSON.stringify(imported.json));

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.waitForSelector("#activeChatName:text-is(\"NBA\")");
  // Only the newest page is drawn (SC-36).
  assert.equal(await page.locator("#messageList [data-message-id]").count(), 120);

  await page.click("#messageSearchButton");
  await page.fill("#messageSearchInput", "lebron");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 4\")");
  // The first match is the oldest one, so everything from it down is drawn now.
  assert.equal(await page.locator("#messageList [data-message-id]").count(), 2000);
  const dividers = await page.locator("#messageList .day-divider").count();

  // Mark a bubble that never matches; a full redraw would replace it.
  await page.evaluate(() => { document.querySelector('[data-message-id="m-100"]').dataset.keep = "1"; });
  await page.fill("#messageSearchInput", "lebron no");
  await page.fill("#messageSearchInput", "lebron");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 4\")");
  assert.equal(await page.locator("#messageList mark.highlight").count(), 4);
  assert.equal(await page.locator('[data-message-id="m-7"].search-match-active').count(), 1);
  assert.equal(await page.locator('[data-message-id="m-100"][data-keep="1"]').count(), 1, "a bubble that does not match was redrawn");

  // Enter moves to the next match; Shift+Enter back.
  await page.press("#messageSearchInput", "Enter");
  await page.waitForSelector("#searchResultCount:text-is(\"2 of 4\")");
  assert.equal(await page.locator('[data-message-id="m-507"].search-match-active').count(), 1);
  assert.equal(await page.locator("#messageList .search-match-active").count(), 1);
  await page.press("#messageSearchInput", "Shift+Enter");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 4\")");

  // Narrowing the query drops highlights that no longer match.
  await page.fill("#messageSearchInput", "lebron note 15");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 1\")");
  assert.equal(await page.locator("#messageList mark.highlight").count(), 1);
  assert.equal(await page.locator('[data-message-id="m-1507"].search-match-active').count(), 1);

  // No match.
  await page.fill("#messageSearchInput", "zzz");
  await page.waitForSelector("#searchResultCount:text-is(\"0 found\")");
  assert.equal(await page.locator("#messageList mark.highlight, #messageList .search-match-active").count(), 0);

  // Escape closes search and leaves the chat as it was, with every bubble and date divider.
  await page.fill("#messageSearchInput", "lebron");
  await page.waitForSelector("#searchResultCount:text-is(\"1 of 4\")");
  await page.press("#messageSearchInput", "Escape");
  assert.equal(await page.isHidden("#messageSearchPanel"), true);
  assert.equal(await page.locator("#messageList mark.highlight, #messageList .search-match-active").count(), 0);
  assert.equal(await page.locator("#messageList [data-message-id]").count(), 2000);
  assert.equal(await page.locator("#messageList .day-divider").count(), dividers);
  assert.equal(await page.locator('[data-message-id="m-100"][data-keep="1"]').count(), 1);
  assert.deepEqual(errors, []);
});
