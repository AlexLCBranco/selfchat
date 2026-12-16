const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, makeBacklogChat } = require("./helpers");

// SC-44: the copy button sat inside the bubble at its top right (top 2px, right 29px) and the time
// and tick at its bottom right, so on a short one-line bubble (about 32px tall) the copy button
// landed on "21:00 ✓✓". The buttons now sit in the gutter left of the bubble: they never cover or
// touch the time, the tick or the text, in any kind of bubble, at any width, and the bubble keeps
// its size.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport) {
  const root = tempDir("copy-button-place");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource|ERR_CONNECTION_REFUSED|EventSource/.test(entry.text())) errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.setViewportSize(viewport);
  await page.waitForSelector("#messageInput", { state: "visible" });
  return { page, errors };
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent === sent && item.closest(".message").querySelector(".delivery-status.seen")), text);
}

async function sendPicture(page, caption) {
  const b64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 240; canvas.height = 160;
    const context = canvas.getContext("2d");
    context.fillStyle = "#c0392b"; context.fillRect(0, 0, 240, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.setInputFiles("#imageInput", { name: "play.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(text => [...document.querySelectorAll("#messageList .image-caption")].some(item => item.textContent === text && item.closest(".message").querySelector(".delivery-status.seen")), caption);
}

// Hovers the message, then measures the copy button(s), the menu button, the time, the tick and the
// text; the bubble's box hovered and not hovered.
async function measure(page, article) {
  await page.mouse.move(1, 1);
  await article.scrollIntoViewIfNeeded();
  const before = await article.boundingBox();
  await article.hover({ position: { x: 4, y: 4 } });
  const after = await article.boundingBox();
  const parts = await article.evaluate(message => {
    const rect = box => ({ left: box.left, top: box.top, right: box.right, bottom: box.bottom });
    const textRects = node => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()].filter(r => r.width > 0).map(rect); };
    const out = { buttons: {}, time: [], tick: [], text: [] };
    for (const [name, selector] of [["copy", ":scope > .message-copy-trigger"], ["menu", ":scope > .message-menu-trigger"], ["caption copy", ".caption-copy-trigger"]]) {
      const button = message.querySelector(selector);
      if (!button) continue;
      const box = button.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      out.buttons[name] = { ...rect(box), visible: getComputedStyle(button).opacity === "1", onTop: button.contains(top) };
    }
    const meta = message.querySelector(":scope > .message-foot > .message-meta");
    for (const node of meta.childNodes) if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) out.time.push(...textRects(node));
    out.tick.push(rect(meta.querySelector(".delivery-status").getBoundingClientRect()));
    const walker = document.createTreeWalker(message.querySelector(".message-content"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (walker.currentNode.textContent.trim() && !walker.currentNode.parentElement.closest("button")) out.text.push(...textRects(walker.currentNode));
    const quote = message.querySelector(".reply-quote");
    if (quote) out.text.push(rect(quote.getBoundingClientRect()));
    const sticker = message.querySelector(".sticker-art");
    if (sticker) out.text.push(rect(sticker.getBoundingClientRect()));
    out.viewport = { width: innerWidth };
    return out;
  });
  return { before, after, ...parts };
}

// Touching counts: boxes must be at least 1px apart.
const touch = (a, b) => a.left < b.right + 1 && b.left < a.right + 1 && a.top < b.bottom + 1 && b.top < a.bottom + 1;

function check(label, m) {
  const names = Object.keys(m.buttons);
  assert.ok(names.includes("copy") && names.includes("menu"), `${label}: has copy and menu buttons`);
  const others = [...m.time.map(r => ["time", r]), ...m.tick.map(r => ["tick", r]), ...m.text.map(r => ["text", r])];
  assert.ok(m.time.length && m.tick.length, `${label}: time and tick measured`);
  for (const name of names) {
    const button = m.buttons[name];
    assert.equal(button.visible, true, `${label}: ${name} button shows on hover`);
    assert.equal(button.onTop, true, `${label}: ${name} button is not under something else`);
    assert.ok(button.left >= 0 && button.right <= m.viewport.width, `${label}: ${name} button is inside the window`);
    for (const [what, box] of others) assert.equal(touch(button, box), false, `${label}: ${name} button touches the ${what} (${JSON.stringify(button)} vs ${JSON.stringify(box)})`);
    for (const otherName of names) if (otherName !== name) assert.equal(touch(button, m.buttons[otherName]), false, `${label}: ${name} and ${otherName} buttons touch`);
  }
  for (const time of m.time) for (const tick of m.tick) assert.ok(!(time.left < tick.right && tick.left < time.right && time.top < tick.bottom && tick.top < time.bottom), `${label}: time and tick overlap`);
  assert.deepEqual(m.after, m.before, `${label}: hover does not change the bubble's size`);
}

const LONG = "This line is long enough to wrap in a narrow window and to fill the bubble to its widest at every size of the window we test, " .repeat(2).trim();

for (const viewport of [{ width: 360, height: 760 }, { width: 800, height: 800 }, { width: 1600, height: 900 }]) {
  test(`SC-44 at ${viewport.width}px: copy and menu never cover or touch the time, the tick or the text`, async t => {
    const { page, errors } = await openApp(t, viewport);
    await sendText(page, "ok!");
    await sendText(page, "One short line of text");
    await sendText(page, LONG);
    await sendText(page, "first line\nsecond line\nthird line");
    await sendPicture(page, "a caption");
    await page.click('#messageList article:has(.message-text:text-is("ok!"))', { button: "right" });
    await page.click('#messageContextMenu [data-action="reply"]');
    await sendText(page, "a reply");
    await page.click("#stickerButton");
    await page.locator("#stickerGrid [data-sticker-id]").first().click();
    await page.waitForSelector("#messageList .sticker-message .delivery-status.seen");

    const list = page.locator("#messageList");
    const cases = [
      ["3-character message", list.locator('article:has(.message-text:text-is("ok!"))').first()],
      ["one-line message", list.locator('article:has(.message-text:text-is("One short line of text"))')],
      ["long line", list.locator(`article:has(.message-text:text-is("${LONG}"))`)],
      ["many lines", list.locator("article.text-message").filter({ hasText: "third line" })],
      ["picture with a caption", list.locator('article:has(.image-caption:text-is("a caption"))')],
      ["reply", list.locator('article:has(.message-text:text-is("a reply"))')],
      ["sticker", list.locator("article.sticker-message").last()]
    ];
    for (const [label, article] of cases) {
      const m = await measure(page, article);
      check(`${viewport.width}px ${label}`, m);
      if (label === "3-character message") assert.ok(m.before.height <= 40, `${label}: the bubble stays one short row (${m.before.height}px)`);
    }
    assert.deepEqual(errors, []);
  });
}

test("SC-44 at 360px: a numbered batch item in the Backlog chat keeps its number, copy and menu apart", async t => {
  const { page, errors } = await openApp(t, { width: 1300, height: 900 });
  await makeBacklogChat(page, "NBA");
  await page.setViewportSize({ width: 360, height: 760 });
  await page.waitForSelector("#dividerButton", { state: "visible" });
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "ok!");
  await sendText(page, LONG);
  for (const text of ["ok!", LONG]) {
    const article = page.locator(`#messageList article:has(.message-text:text-is("${text}"))`);
    await page.waitForFunction(t => [...document.querySelectorAll("#messageList .message")].some(m => m.querySelector(".message-text")?.textContent === t && !m.querySelector(".batch-number").hidden), text);
    const m = await measure(page, article);
    const number = await article.locator(".batch-number").evaluate(node => { const b = node.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; });
    m.text.push(number);
    check(`360px batch item "${text.slice(0, 10)}"`, m);
  }
  assert.deepEqual(errors, []);
});
