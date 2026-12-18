const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-50: a reply's quote shows up to 3 lines, as wide as the bubble allows, and only then ends with
// "…", after a whole word; a short quote keeps one line. The same in the "Replying to" box.

const LONG = "ok i have an idea instead of this library being placed on top of the gauntlet lets try to make a version of the whole thing that sits beside it, with its own little page for every project and a list of what each one still needs before it can ship, and then we look at it again tomorrow morning when there is time to think about the order of everything and who reads the receipts at the end of the week, and if that still feels wrong we can drop the whole library idea and go back to the plain list we had before the gauntlet even existed, which honestly worked fine for months and nobody complained about it once";
const SHORT = "short original";

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport) {
  const root = tempDir("reply-quote");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const at = seconds => new Date(Date.now() - 600000 + seconds * 1000).toISOString();
  const messages = [
    { id: "long", chatId: "nba", text: LONG, createdAt: at(0), editedAt: null },
    { id: "short", chatId: "nba", text: SHORT, createdAt: at(1), editedAt: null },
    ...Array.from({ length: 12 }, (_, index) => ({ id: `filler-${index}`, chatId: "nba", text: `filler ${index}`, createdAt: at(2 + index), editedAt: null })),
    { id: "reply-long", chatId: "nba", text: "yes", createdAt: at(20), editedAt: null, replyToId: "long", replyPreview: LONG.slice(0, 240) },
    { id: "reply-short", chatId: "nba", text: "fine", createdAt: at(21), editedAt: null, replyToId: "short", replyPreview: SHORT }
  ];
  const saved = await request(server, "POST", "/api/commit", { ops: messages.map(value => ({ op: "put", store: "messages", value })) });
  assert.equal(saved.status, 200);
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
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  if (await page.isVisible("#backToChatsButton")) await page.click("#backToChatsButton");
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.waitForSelector('#messageList [data-message-id="reply-short"]');
  return { page, errors, server };
}

// Lines the element's text takes, its text, and whether the time box overlaps the quote box.
function quoteFacts(page, selector, articleId = null) {
  return page.evaluate(({ selector, articleId }) => {
    const element = document.querySelector(selector);
    const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size;
    let overlap = null;
    if (articleId) {
      const article = document.querySelector(`[data-message-id="${articleId}"]`);
      const quote = article.querySelector(".reply-quote").getBoundingClientRect();
      const meta = article.querySelector(".message-meta").getBoundingClientRect();
      overlap = !(meta.bottom <= quote.top || meta.top >= quote.bottom || meta.right <= quote.left || meta.left >= quote.right);
    }
    return { text: element.textContent, lines, height: element.getBoundingClientRect().height, lineHeight, overlap };
  }, { selector, articleId });
}

// The shown text is a whole-word start of the original followed by "…".
function assertCutAtWord(text, original) {
  assert.ok(text.endsWith("…"), `ends with …: ${text}`);
  const kept = text.slice(0, -1);
  assert.ok(original.startsWith(kept), `a start of the original: ${kept}`);
  assert.equal(original[kept.length], " ", `cut after a whole word: "${kept.slice(-12)}" + "${original.slice(kept.length, kept.length + 12)}"`);
}

for (const [name, viewport] of [["desktop", { width: 1300, height: 850 }], ["390px", { width: 390, height: 844 }]]) {
  test(`SC-50 ${name}: a long quote takes 3 lines and ends at a word; a short one takes 1; the time stays off it; the composer box does the same`, async t => {
    const { page, errors } = await openApp(t, viewport);
    const longQuote = '[data-message-id="reply-long"] .reply-quote > span';
    await page.waitForFunction(selector => document.querySelector(selector)?.dataset.fullText !== undefined, longQuote);
    const long = await quoteFacts(page, longQuote, "reply-long");
    assert.equal(long.lines, 3, JSON.stringify(long));
    assert.ok(long.height <= long.lineHeight * 3 + 1);
    assertCutAtWord(long.text, LONG);
    assert.ok(long.text.length > 40, "more than a few words");
    assert.equal(long.overlap, false, "the time does not sit on the quote");

    const short = await quoteFacts(page, '[data-message-id="reply-short"] .reply-quote > span', "reply-short");
    assert.equal(short.lines, 1);
    assert.equal(short.text, SHORT);
    assert.equal(short.overlap, false);

    // The quote is as wide as the bubble lets it be.
    const widths = await page.evaluate(() => {
      const article = document.querySelector('[data-message-id="reply-long"]');
      const quote = article.querySelector(".reply-quote").getBoundingClientRect().width;
      const bubble = article.querySelector(".reply-quote").parentElement.getBoundingClientRect().width;
      return { quote, bubble, max: parseFloat(getComputedStyle(article.querySelector(".reply-quote")).maxWidth) };
    });
    assert.ok(widths.quote >= Math.min(widths.max, widths.bubble - 30), JSON.stringify(widths));

    // The "Replying to" box above the composer.
    await page.click('#messageList [data-message-id="long"]', { button: "right" });
    await page.click('#messageContextMenu [data-action="reply"]');
    await page.waitForSelector("#replyComposerPreview:not([hidden])");
    const box = await quoteFacts(page, "#replyComposerText");
    assert.equal(box.lines, 3, JSON.stringify(box));
    assertCutAtWord(box.text, LONG);
    await page.click("#cancelReplyButton");
    await page.click('#messageList [data-message-id="short"]', { button: "right" });
    await page.click('#messageContextMenu [data-action="reply"]');
    const boxShort = await quoteFacts(page, "#replyComposerText");
    assert.deepEqual([boxShort.lines, boxShort.text], [1, SHORT]);

    // A click on the quote still jumps to the original.
    await page.evaluate(() => { document.querySelector("#messageStage").scrollTop = document.querySelector("#messageStage").scrollHeight; });
    await page.click('[data-message-id="reply-long"] .reply-quote');
    await page.waitForFunction(() => {
      const rect = document.querySelector('[data-message-id="long"]').getBoundingClientRect();
      const stage = document.querySelector("#messageStage").getBoundingClientRect();
      return rect.top >= stage.top - 1 && rect.bottom <= stage.bottom + 1;
    });
    assert.deepEqual(errors, []);
  });
}

test("SC-50: a narrower window fits the quote again; a reply sent now keeps up to 400 characters of the original", async t => {
  const { page, errors, server } = await openApp(t, { width: 1300, height: 850 });
  const longQuote = '[data-message-id="reply-long"] .reply-quote > span';
  await page.waitForFunction(selector => document.querySelector(selector)?.dataset.fullText !== undefined, longQuote);
  const wide = await quoteFacts(page, longQuote);
  await page.setViewportSize({ width: 700, height: 850 });
  await page.waitForFunction(({ selector, before }) => document.querySelector(selector).textContent !== before, { selector: longQuote, before: wide.text });
  const narrow = await quoteFacts(page, longQuote);
  assert.equal(narrow.lines, 3);
  assertCutAtWord(narrow.text, LONG);
  assert.ok(narrow.text.length < wide.text.length);

  await page.click('#messageList [data-message-id="long"]', { button: "right" });
  await page.click('#messageContextMenu [data-action="reply"]');
  await page.fill("#messageInput", "new reply");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("new reply")');
  const stored = (await request(server, "GET", "/api/export")).json.messages.find(message => message.text === "new reply");
  assert.equal(stored.replyPreview, LONG.slice(0, 400));
  assert.deepEqual(errors, []);
});
