const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-63: one click on "Copy batch" copies the list with "new feature backlog batch" as its first
// line and also saves the batch's pictures as img 1, img 2, …; the toast says what was really done.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("batch-copy-pictures");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { if (window.__copyFails) throw new Error("refused"); window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
  });
  const page = await context.newPage();
  const errors = [];
  const names = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource/.test(entry.text())) errors.push(entry.text()); });
  page.on("download", download => names.push(download.suggestedFilename()));
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  return { page, errors, names, server };
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

// Different small pictures (the same bytes twice would be one stored file), sent as one message.
async function sendPictures(page, caption, count) {
  const shown = await page.locator("#messageList .message-media").count();
  const files = await page.evaluate(total => Array.from({ length: total }, (_, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = 40 + index; canvas.height = 30;
    canvas.getContext("2d").fillRect(0, 0, 20, 20);
    return canvas.toDataURL("image/png").split(",")[1];
  }), count);
  await page.setInputFiles("#imageInput", files.map((data, index) => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(total => document.querySelectorAll("#messageList .message-media:not([hidden])").length === total, shown + count);
}

const copyButton = page => page.locator("#messageList .batch-divider [data-batch-copy]").first();
const toastIs = (page, text) => page.waitForFunction(expected => document.querySelector("#toast span")?.textContent === expected, text);
const sentAt = async server => (await request(server, "GET", "/api/export")).json.messages.find(message => message.type === "divider").sentAt;

test("SC-63: one click copies the headed list and downloads every picture by its number; Undo takes back the Sent mark", async t => {
  const { page, errors, names, server } = await openApp(t);
  await sendText(page, "one");
  await sendPictures(page, "many shots", 10);
  await sendPictures(page, "more shots", 13); // over 20: Chrome drops downloads after the 10th in a second
  await copyButton(page).click();
  await toastIs(page, "Copied 3 items · saved 23 pictures to Downloads: drag them into the chat together");
  const all = Array.from({ length: 23 }, (_, index) => `img ${index + 1}`);
  const lines = (await page.evaluate(() => window.__copied.at(-1))).split("\n");
  assert.deepEqual(lines, ["new feature backlog batch", "", "1. one", `2. many shots (${all.slice(0, 10).join(", ")})`, `3. more shots (${all.slice(10).join(", ")})`]);
  await page.waitForTimeout(500);
  assert.deepEqual(names, all.map(name => `${name}.png`));

  assert.ok(Date.parse(await sentAt(server)) > 0, "marked sent");
  await page.click("#toast button");
  await page.waitForFunction(() => document.querySelector(".batch-state")?.textContent === "Open");
  assert.equal(await sentAt(server), undefined);

  // "Save pictures" is still its own button and copies nothing.
  names.length = 0;
  await page.click("#messageList .batch-divider [data-batch-pictures]");
  await toastIs(page, "23 pictures saved");
  await page.waitForTimeout(500);
  assert.equal(names.length, 23);
  assert.equal(await page.evaluate(() => window.__copied.length), 1);
  assert.deepEqual(errors, []);
});

test("SC-63: a batch without pictures downloads nothing and keeps its toast; an empty batch copies nothing", async t => {
  const { page, errors, names } = await openApp(t);
  await copyButton(page).click();
  await toastIs(page, "Nothing in this batch yet");
  assert.equal(await page.evaluate(() => window.__copied.length), 0);
  await sendText(page, "one");
  await copyButton(page).click();
  await toastIs(page, "Batch copied · 1 item · marked sent");
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. one");
  await page.waitForTimeout(300);
  assert.deepEqual(names, []);
  assert.deepEqual(errors, []);
});

test("SC-63: the toast never claims more than was done: some or all pictures unreadable, or the copy itself refused", async t => {
  const { page, errors, names } = await openApp(t);
  await sendPictures(page, "two shots", 2);
  const ids = await page.$$eval("#messageList .message-media", images => images.map(image => image.dataset.imageId));
  await page.route(`**/api/attachments/${ids[0]}`, route => route.fulfill({ status: 404, body: "" }));
  await copyButton(page).click();
  await toastIs(page, "Copied 1 item · saved 1 of 2 pictures to Downloads: drag it into the chat together");
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 2.png"]);

  await page.route(`**/api/attachments/${ids[1]}`, route => route.fulfill({ status: 404, body: "" }));
  await copyButton(page).click();
  await toastIs(page, "Copied 1 item · pictures could not be saved");

  // Refused by the clipboard: nothing is saved either.
  await page.unrouteAll();
  await page.evaluate(() => { window.__copyFails = true; });
  await copyButton(page).click();
  await toastIs(page, "Batch could not be copied");
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 2.png"]);
  assert.deepEqual(errors, []);
});
