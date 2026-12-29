const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-34: each batch divider says whether its batch was sent: "Open", or "Sent 14 Dec" once
// "Copy batch" was used (one click on it, or Undo in the toast, takes it back), and how many items
// were written after the last send ("1 new since sent"). Stored as `sentAt` on the divider.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 850 }) {
  const root = tempDir("batch-sent");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => window.__copied.at(-1) || "", write: async () => {} } });
  });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await openNba(page, server.url);
  return { page, errors, server };
}

async function openNba(page, url) {
  if (url) await page.goto(url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

const divider = page => page.locator("#messageList .batch-divider").first();
const stateText = page => divider(page).locator(".batch-state").textContent();
const visible = (page, selector) => divider(page).locator(selector).isVisible();
const today = page => page.evaluate(() => SelfChatAppCore.chatDayDate(new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
const storedDivider = async server => (await request(server, "GET", "/api/export")).json.messages.find(message => message.type === "divider");
const waitForState = (page, text) => page.waitForFunction(expected => document.querySelector("#messageList .batch-divider .batch-state")?.textContent === expected, text);
const waitForNew = (page, text) => page.waitForFunction(expected => {
  const element = document.querySelector("#messageList .batch-divider .batch-new");
  return expected ? element?.textContent === expected && !element.hidden : element?.hidden;
}, text);

async function copyBatch(page) {
  await divider(page).locator("[data-batch-copy]").click();
  await page.waitForFunction(() => /Batch copied/.test(document.querySelector("#toast")?.textContent || ""));
}

test("SC-34: Copy batch marks the batch sent with the day; a later item shows \"1 new since sent\"; reload keeps it; copying again clears it", async t => {
  const { page, errors, server } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  assert.equal(await stateText(page), "Open", "a new batch is open");
  assert.equal(await visible(page, ".batch-state"), true);
  for (const text of ["one", "two", "three"]) await sendText(page, text);
  assert.equal(await stateText(page), "Open");
  assert.equal(await visible(page, ".batch-new"), false);

  await copyBatch(page);
  const sent = `Sent ${await today(page)}`;
  await waitForState(page, sent);
  assert.match(await page.textContent("#toast"), /Batch copied · 3 items · marked sent/);
  assert.equal(await page.locator("#toast button").textContent(), "Undo");
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. one\n2. two\n3. three");
  const first = (await storedDivider(server)).sentAt;
  assert.ok(Date.parse(first) > 0, "the send time is stored on the divider");
  assert.equal(await visible(page, ".batch-new"), false, "nothing new yet");

  await sendText(page, "four");
  await waitForNew(page, "1 new since sent");
  assert.equal(await stateText(page), sent);

  await page.reload();
  await openNba(page);
  await waitForState(page, sent);
  await waitForNew(page, "1 new since sent");

  // Copying again is a newer send: nothing is new since it.
  await page.waitForTimeout(5);
  await copyBatch(page);
  await waitForNew(page, "");
  assert.ok(Date.parse((await storedDivider(server)).sentAt) > Date.parse(first));
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. one\n2. two\n3. three\n4. four");
  assert.deepEqual(errors, []);
});

test("SC-34: undo: the toast's Undo puts back the earlier send; one click on \"Sent\" marks it open, and its Undo marks it sent again", async t => {
  const { page, errors, server } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ["one", "two"]) await sendText(page, text);

  // The first copy undone: open again, and nothing stored.
  await copyBatch(page);
  const sent = `Sent ${await today(page)}`;
  await waitForState(page, sent);
  await page.click("#toast button");
  await waitForState(page, "Open");
  assert.equal("sentAt" in await storedDivider(server), false);

  // A second copy undone puts back the first one, so the later item is new again.
  await copyBatch(page);
  await waitForState(page, sent);
  const first = (await storedDivider(server)).sentAt;
  await sendText(page, "three");
  await waitForNew(page, "1 new since sent");
  await copyBatch(page);
  await waitForNew(page, "");
  await page.click("#toast button");
  await waitForNew(page, "1 new since sent");
  assert.equal((await storedDivider(server)).sentAt, first);

  // One click on "Sent …" marks the batch open; the toast can take that back too.
  const button = divider(page).locator("button.batch-state");
  assert.match(await button.getAttribute("title"), /click to mark it not sent/);
  await button.click();
  await waitForState(page, "Open");
  assert.equal(await visible(page, ".batch-new"), false, "an open batch has no \"new since sent\"");
  assert.equal(await button.isDisabled(), true, "\"Open\" is not a button to press");
  assert.equal("sentAt" in await storedDivider(server), false);
  assert.match(await page.textContent("#toast"), /Batch marked open/);
  await page.click("#toast button");
  await waitForState(page, sent);
  await waitForNew(page, "1 new since sent");
  assert.equal((await storedDivider(server)).sentAt, first);

  await page.reload();
  await openNba(page);
  await waitForState(page, sent);
  assert.deepEqual(errors, []);
});

test("SC-34 with a receipt (SC-33): one row, no fact twice; a batch with a receipt but no stored send says no \"Open\"", async t => {
  const { page, errors } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ["one", "two", "three"]) await sendText(page, text);
  const paste = async text => {
    await divider(page).locator("[data-batch-receipt]").click();
    await page.waitForSelector("#receiptDialog[open]");
    await page.fill("#receiptInput", text);
    await page.click('#receiptForm button[type="submit"]');
    await page.waitForSelector("#receiptDialog", { state: "hidden" });
  };

  // A receipt read before any send (as for batches from before SC-34): the count, no "Open".
  await paste("RECEIPT 2026-12-14\n1 → selfchat SC-40\n2 → selfchat SC-41\n3 → not recorded: question");
  await page.waitForFunction(() => document.querySelector("#messageList .batch-divider .batch-receipt")?.textContent === "3 sent · 3 accounted for");
  assert.equal(await visible(page, ".batch-state"), false);

  // Sent, then a new item: "Sent 14 Dec · 1 new since sent · 3 accounted for" — the item is not also listed as not accounted for.
  await copyBatch(page);
  const sent = `Sent ${await today(page)}`;
  await waitForState(page, sent);
  await sendText(page, "four");
  await waitForNew(page, "1 new since sent");
  assert.equal(await divider(page).locator(".batch-receipt").textContent(), "3 accounted for");
  assert.equal(await divider(page).locator(".batch-receipt.complete").count(), 1);
  // The row as drawn: each shown part, with the separator CSS puts before it.
  const row = await divider(page).locator(".batch-status").evaluate(element => [...element.children].filter(child => !child.hidden)
    .map(child => getComputedStyle(child, "::before").content.replace(/^"|"$/g, "").replace(/^none$/, "") + child.textContent).join(""));
  assert.equal(row, `${sent} · 1 new since sent · 3 accounted for`);
  assert.equal(await divider(page).locator(".batch-status").evaluate(element => element.getBoundingClientRect().height < 24), true, "one line");
  assert.deepEqual(errors, []);
});

test("SC-34 phone width: the status row fits the screen", async t => {
  const { page, errors } = await openApp(t);
  await page.setViewportSize({ width: 412, height: 860 });
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ["one", "two"]) await sendText(page, text);
  await copyBatch(page);
  await sendText(page, "three");
  await waitForNew(page, "1 new since sent");
  const wide = await page.evaluate(() => [...document.querySelectorAll("#messageList .batch-status, #messageList .batch-status > *")]
    .filter(element => { const box = element.getBoundingClientRect(); return box.width && (box.right > window.innerWidth + 0.5 || box.left < -0.5); }).map(element => element.textContent));
  assert.deepEqual(wide, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual(errors, []);
});
