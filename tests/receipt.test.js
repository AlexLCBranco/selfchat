const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-33: "Paste receipt" on a batch divider reads the RECEIPT block Claude chat sends back; each
// numbered item then shows what it became (BT-88, I-11, "question") and the divider says
// "5 sent · 5 accounted for", or which numbers have no line. A newer receipt replaces the tags.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 850 }) {
  const root = tempDir("receipt");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport });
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

const bubble = text => `#messageList .message:has(.message-text:text-is("${text}"))`;
const tagsOf = text => page => page.locator(`${bubble(text)} .receipt-tag`).allTextContents();
const divider = page => page.locator("#messageList .batch-divider").first();

async function pasteReceipt(page, text) {
  await divider(page).locator("[data-batch-receipt]").click();
  await page.waitForSelector("#receiptDialog[open]");
  await page.fill("#receiptInput", text);
  await page.click('#receiptForm button[type="submit"]');
}

const ITEMS = ["one", "two", "three", "four", "five"];
const FULL = [
  "| # | Item | Became |",
  "|---|---|---|",
  "| 1 | one | BT-88 |",
  "",
  "```",
  "RECEIPT 2026-12-10",
  "1 → bettracker BT-88",
  "2 → calendarkit I-11",
  "3 → not recorded: question",
  "4 → calendarkit CK-55, footykit FK-113, gauntlet GT-41",
  "5 → gauntlet GT-42",
  "```"
].join("\n");

test("SC-33: a pasted receipt tags each of 5 items, the divider counts them, a newer receipt replaces the tags, reload keeps them", async t => {
  const { page, errors, server } = await openApp(t);
  await sendText(page, "before the batch");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ITEMS) await sendText(page, text);
  assert.equal(await divider(page).locator(".batch-receipt").isHidden(), true, "no receipt yet: no count");

  await pasteReceipt(page, FULL);
  await page.waitForSelector("#receiptDialog", { state: "hidden" });
  await page.waitForSelector(`${bubble("five")} .receipt-tag`);
  assert.deepEqual(await tagsOf("one")(page), ["BT-88"]);
  assert.deepEqual(await tagsOf("two")(page), ["I-11"]);
  assert.deepEqual(await tagsOf("three")(page), ["question"]);
  assert.deepEqual(await tagsOf("four")(page), ["CK-55", "FK-113", "GT-41"]);
  assert.deepEqual(await tagsOf("five")(page), ["GT-42"]);
  assert.equal(await page.getAttribute(`${bubble("four")} .receipt-tag >> nth=0`, "title"), "calendarkit CK-55");
  assert.equal(await page.locator(`${bubble("before the batch")} .receipt-tag`).count(), 0);
  assert.equal(await divider(page).locator(".batch-receipt").textContent(), "5 sent · 5 accounted for");
  assert.equal(await divider(page).locator(".batch-receipt.complete").count(), 1);
  assert.match(await page.textContent("#toast"), /Receipt read · 5 sent · 5 accounted for/);

  // Stored on the messages: the outcome on each item, the day on the divider.
  let exported = (await request(server, "GET", "/api/export")).json.messages;
  assert.equal(exported.find(message => message.text === "four").became, "calendarkit CK-55, footykit FK-113, gauntlet GT-41");
  assert.equal(exported.find(message => message.text === "three").became, "not recorded: question");
  assert.equal(exported.find(message => message.type === "divider").receiptDay, "2026-12-10");

  // A newer receipt with no line for item 3: it replaces every tag, and says which number is missing.
  await pasteReceipt(page, "RECEIPT 2026-12-11\n1 → bettracker BT-90\n2 → calendarkit I-12\n4 → not recorded: duplicate\n5 → gauntlet GT-43");
  await page.waitForFunction(() => document.querySelector("#messageList .batch-divider .batch-receipt")?.textContent === "5 sent · 4 accounted for · 3 not accounted for");
  assert.deepEqual(await tagsOf("one")(page), ["BT-90"]);
  assert.deepEqual(await tagsOf("three")(page), [], "item 3's old tag is gone");
  assert.deepEqual(await tagsOf("four")(page), ["duplicate"]);
  assert.equal(await divider(page).locator(".batch-receipt.complete").count(), 0);
  exported = (await request(server, "GET", "/api/export")).json.messages;
  assert.equal("became" in exported.find(message => message.text === "three"), false);

  await page.reload();
  await openNba(page);
  await page.waitForSelector(`${bubble("five")} .receipt-tag`);
  assert.deepEqual(await tagsOf("five")(page), ["GT-43"]);
  assert.deepEqual(await tagsOf("three")(page), []);
  assert.equal(await divider(page).locator(".batch-receipt").textContent(), "5 sent · 4 accounted for · 3 not accounted for");
  assert.equal(await divider(page).locator(".batch-receipt").getAttribute("title"), "Receipt 2026-12-11");

  // An item written after the receipt is not accounted for yet.
  await sendText(page, "six");
  await page.waitForFunction(() => document.querySelector("#messageList .batch-divider .batch-receipt")?.textContent === "6 sent · 4 accounted for · 3, 6 not accounted for");
  assert.deepEqual(errors, []);
});

test("SC-33: a text that is not a receipt changes nothing and says so; Cancel and Escape close; the same receipt twice changes nothing", async t => {
  const { page, errors, server } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ITEMS.slice(0, 2)) await sendText(page, text);
  const before = JSON.stringify((await request(server, "GET", "/api/export")).json.messages);

  await pasteReceipt(page, "1. one\n2. two\nThanks, recorded both.");
  await page.waitForSelector("#receiptError:not([hidden])");
  assert.match(await page.textContent("#receiptError"), /not a receipt.*Nothing changed/);
  assert.equal(await page.isVisible("#receiptDialog"), true, "the dialog stays open with the text");
  assert.equal(await page.inputValue("#receiptInput"), "1. one\n2. two\nThanks, recorded both.");
  assert.equal(await page.locator("#messageList .receipt-tag").count(), 0);
  assert.equal(await divider(page).locator(".batch-receipt").isHidden(), true);
  assert.equal(JSON.stringify((await request(server, "GET", "/api/export")).json.messages), before, "nothing was saved");

  await page.click("#cancelReceiptButton");
  await page.waitForSelector("#receiptDialog", { state: "hidden" });
  await divider(page).locator("[data-batch-receipt]").click();
  await page.waitForSelector("#receiptDialog[open]");
  assert.equal(await page.inputValue("#receiptInput"), "", "opens empty");
  assert.equal(await page.isHidden("#receiptError"), true);
  await page.keyboard.press("Escape");
  await page.waitForSelector("#receiptDialog", { state: "hidden" });

  // A receipt line for a number the batch does not have is mentioned, not used.
  await pasteReceipt(page, "RECEIPT 2026-12-10\n1 → bettracker BT-1\n2 → bettracker BT-2\n3 → bettracker BT-3");
  await page.waitForSelector(`${bubble("two")} .receipt-tag`);
  assert.match(await page.textContent("#toast"), /2 sent · 2 accounted for · 3 not in this batch/);
  await pasteReceipt(page, "RECEIPT 2026-12-10\n1 → bettracker BT-1\n2 → bettracker BT-2");
  await page.waitForFunction(() => /Receipt already read/.test(document.querySelector("#toast")?.textContent || ""));
  assert.deepEqual(errors, []);
});

test("SC-33 phone width: the divider's receipt count and the tags fit the screen", async t => {
  const { page, errors } = await openApp(t);
  await page.setViewportSize({ width: 412, height: 860 });
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ITEMS) await sendText(page, text);
  await sendText(page, "a much longer sixth item, so that the list of missing numbers is long");
  await pasteReceipt(page, "RECEIPT 2026-12-10\n4 → calendarkit CK-55, footykit FK-113, gauntlet GT-41, bettracker BT-200, statmusebuilder SM-31");
  await page.waitForSelector(`${bubble("four")} .receipt-tag`);
  assert.equal(await divider(page).locator(".batch-receipt").textContent(), "6 sent · 1 accounted for · 1, 2, 3, 5, 6 not accounted for");
  const wide = await page.evaluate(() => [...document.querySelectorAll("#messageList .batch-receipt, #messageList .receipt-tag, #messageList [data-batch-receipt]")]
    .filter(element => { const box = element.getBoundingClientRect(); return box.right > window.innerWidth + 0.5 || box.left < -0.5; }).map(element => element.textContent));
  assert.deepEqual(wide, []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual(errors, []);
});

test("SC-58: a receipt line's note shows whole under the item's tags, survives a reload, is not in Copy batch, and a newer receipt drops it", async t => {
  const { page, errors, server } = await openApp(t);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const text of ["one", "two"]) await sendText(page, text);
  const note = "Option A: a header line per rung, <b>3 → 4</b> rungs, " + "and some more words to make it wrap ".repeat(4).trim();
  await pasteReceipt(page, `RECEIPT 2026-12-24\n1 → bettracker BT-205 | ${note}\n2 → not recorded: question`);
  const shown = page.locator(`${bubble("one")} .receipt-note`);
  await shown.waitFor();
  const check = async width => {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(await shown.textContent(), note);
    assert.deepEqual(await tagsOf("one")(page), ["BT-205"]);
    assert.equal(await page.locator("#messageList .receipt-note").count(), 1, "only the noted item has a note");
    const box = await shown.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const article = element.closest(".message").getBoundingClientRect();
      const tag = element.closest(".message").querySelector(".receipt-tag").getBoundingClientRect();
      const meta = element.closest(".message").querySelector(".message-meta").getBoundingClientRect();
      return {
        whole: element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 1,
        lines: rect.height > 20, inside: rect.left >= article.left && rect.right <= article.right + 0.5 && article.right <= innerWidth,
        underTags: rect.top >= tag.bottom, aboveTime: meta.top >= rect.bottom - 0.5
      };
    });
    assert.deepEqual(box, { whole: true, lines: true, inside: true, underTags: true, aboveTime: true }, `at ${width}px`);
    if (process.env.SC58_SHOTS) await page.screenshot({ path: `${process.env.SC58_SHOTS}/note-${width}.png` });
  };
  await check(1300);
  assert.equal(await divider(page).locator(".batch-receipt").textContent(), "2 sent · 2 accounted for");
  assert.equal((await request(server, "GET", "/api/export")).json.messages.find(message => message.text === "one").becameNote, note);
  await page.reload();
  await openNba(page);
  await shown.waitFor();
  await check(1300);
  await check(412);
  await page.setViewportSize({ width: 1300, height: 850 });

  await divider(page).locator("[data-batch-copy]").click();
  await page.waitForFunction(() => /^Sent/.test(document.querySelector("#messageList .batch-divider .batch-state")?.textContent || ""));
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /1\. one/);
  assert.doesNotMatch(copied, /Option A/);

  await pasteReceipt(page, "RECEIPT 2026-12-24\n1 → bettracker BT-205\n2 → not recorded: question");
  await shown.waitFor({ state: "detached" });
  assert.deepEqual(await tagsOf("one")(page), ["BT-205"]);
  assert.deepEqual(errors, []);
});
