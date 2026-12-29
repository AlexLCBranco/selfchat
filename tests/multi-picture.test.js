const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");
const core = require("../app-core.js");
const storeCore = require("../store-core.js");
const storageCore = require("../storage-core.js");

// SC-40: text + several pictures sent together are ONE message holding all of them, drawn as a grid;
// each picture opens full size; in a batch each picture keeps its own "img n"; reply, copy text,
// Trash and restore act on the whole message. Before SC-40 the first picture got the text and every
// other picture became a message of its own. Throwaway data in a temp folder, deleted after.

const ids = () => { let n = 0; return () => `id-${++n}`; };
const file = (name, type, size = 10) => ({ name, type, size });

test("one send of three pictures and a caption is one message listing all three, in order; files stay one message each", () => {
  const batch = core.createAttachmentBatch([file("a.png", "image/png"), file("b.jpg", "image/jpeg"), file("notes.pdf", "application/pdf", 34), file("c.png", "image/png")], {
    chatId: "nba", caption: "three shots", reply: { replyToId: "r1", replyPreview: "q" }, createId: ids(), now: () => Date.parse("2026-12-15T10:00:00.000Z")
  });
  assert.equal(batch.attachments.length, 4);
  assert.equal(batch.messages.length, 2, "the pictures are one message, the PDF its own");
  const [pictures, pdf] = batch.messages;
  assert.equal(pictures.type, "image");
  assert.equal(pictures.caption, "three shots");
  assert.equal(pictures.replyToId, "r1");
  assert.deepEqual(pictures.images.map(image => image.imageName), ["a.png", "b.jpg", "c.png"]);
  assert.equal(pictures.imageId, pictures.images[0].imageId, "the first is also imageId, so older copies of the app still show one");
  assert.deepEqual(core.messageImages(pictures).map(image => image.imageId), pictures.images.map(image => image.imageId));
  assert.equal(pdf.type, "file");
  assert.equal(pdf.caption, "");
  assert.equal(pdf.replyToId, undefined);
  // A single picture keeps the old shape.
  const single = core.createAttachmentBatch([file("a.png", "image/png")], { chatId: "nba", caption: "", createId: ids(), now: Date.now });
  assert.equal(single.messages[0].images, undefined);
  assert.equal(core.messageImages(single.messages[0]).length, 1);
});

test("every picture of a message is a reference the cloud and the integrity check require", () => {
  const message = { id: "m", chatId: "unsorted", type: "image", imageId: "i1", images: [{ imageId: "i1" }, { imageId: "i2" }, { imageId: "i3" }] };
  assert.deepEqual(storeCore.attachmentRefs(message), ["i1", "i2", "i3"]);
  const state = { chats: [{ id: "unsorted" }], messages: [message], customStickers: [], trash: [{ entityType: "message", payload: { message: { ...message, id: "t", imageId: "i4", images: [{ imageId: "i4" }, { imageId: "i5" }] } } }] };
  assert.deepEqual([...storageCore.referencedAttachmentIds(state)].sort(), ["i1", "i2", "i3", "i4", "i5"]);
  const result = storageCore.validateState(storageCore.normalizeState({ ...state, chats: [{ id: "unsorted", name: "Unsorted" }], trash: [] }), new Set(["i1", "i3"]));
  assert.equal(result.ok, false);
  assert.ok(result.missingAttachments.some(item => item.imageId === "i2"), "a missing second picture is reported");
});

test("in a batch each picture of a message has its own img number and Copy batch lists them all", () => {
  const at = ms => new Date(Date.UTC(2026, 0, 1) + ms).toISOString();
  const messages = [
    { id: "d", type: "divider", createdAt: at(0) },
    { id: "t", text: "first", createdAt: at(1) },
    { id: "p", type: "image", imageId: "a", images: [{ imageId: "a" }, { imageId: "b" }, { imageId: "c" }], caption: "three shots", createdAt: at(2) },
    { id: "q", type: "image", imageId: "z", caption: "", createdAt: at(1000) }
  ];
  const { numbers } = core.batchNumbers(messages);
  assert.deepEqual(numbers.get("p").imgs, [1, 2, 3]);
  assert.equal(numbers.get("p").item, 2);
  assert.deepEqual(numbers.get("q").imgs, [4]);
  assert.equal(core.batchCopyText(messages, "d"), "new feature backlog batch\n\n1. first\n2. three shots (img 1, img 2, img 3)\n3. (img 4)");
  assert.deepEqual(core.batchImages(messages, "d").map(entry => [entry.image.imageId, entry.img]), [["a", 1], ["b", 2], ["c", 3], ["z", 4]]);
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("multi-picture");
  const dirs = { dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") };
  let server = await startServer(dirs);
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => window.__copied.at(-1) || "", write: async () => {} } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource|ERR_CONNECTION_REFUSED|EventSource/.test(entry.text())) errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
  return {
    page, errors,
    state: async () => (await request(server, "GET", "/api/state")).json.state,
    restart: async () => { await stopServer(server); server = await startServer({ ...dirs, port: server.port }); }
  };
}

// Three different small pictures, made in the page.
async function pictures(page) {
  const colours = await page.evaluate(() => ["#c0392b", "#27ae60", "#2980b9"].map(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = 60; canvas.height = 40;
    const context = canvas.getContext("2d");
    context.fillStyle = colour; context.fillRect(0, 0, 60, 40);
    return canvas.toDataURL("image/png").split(",")[1];
  }));
  return colours.map((b64, index) => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(b64, "base64") }));
}

const drawnNames = page => page.$$eval("#messageList .image-message:last-of-type .message-media", images => images.map(image => image.alt));

test("text + 3 pictures sent together: one message, a grid of 3 in order, each opens full size; reload and restart keep it", async t => {
  const { page, errors, state, restart } = await openApp(t);
  const before = (await state()).messages.length;
  await page.setInputFiles("#imageInput", await pictures(page));
  await page.waitForSelector("#imagePreviewTray:not([hidden])");
  await page.fill("#messageInput", "three angles of the same play");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("three angles of the same play")');
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-media-grid .message-media:not([hidden])").length === 3);

  let saved = await state();
  assert.equal(saved.messages.length, before + 1, "one message, not three");
  const message = saved.messages.at(-1);
  assert.deepEqual(message.images.map(image => image.imageName), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  assert.equal(await page.locator("#messageList .image-message").count(), 1);
  assert.deepEqual(await drawnNames(page), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  const grid = await page.locator("#messageList .message-media-grid").evaluate(element => getComputedStyle(element).display);
  assert.equal(grid, "grid");
  assert.equal(await page.locator("#messageList .delivery-status, #messageList .message-meta").count() >= 1, true);

  // Clicking the second picture opens it; the arrows walk the pictures of the message.
  await page.locator("#messageList .message-media").nth(1).click();
  await page.waitForSelector("#imageViewerDialog[open]");
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 2.png · 2 of 3");
  assert.equal(await page.textContent("#imageViewerCaption"), "three angles of the same play");
  await page.click("#nextViewerImage");
  await page.waitForFunction(() => document.querySelector("#imageViewerTitle").textContent === "shot 3.png · 3 of 3");
  assert.equal(await page.isDisabled("#nextViewerImage"), true);
  await page.click("#previousViewerImage");
  await page.click("#previousViewerImage");
  await page.waitForFunction(() => document.querySelector("#imageViewerTitle").textContent === "shot 1.png · 1 of 3");
  await page.click("#closeImageViewer");

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-media-grid .message-media:not([hidden])").length === 3);
  assert.deepEqual(await drawnNames(page), ["shot 1.png", "shot 2.png", "shot 3.png"]);

  await restart();
  saved = await state();
  assert.deepEqual(saved.messages.at(-1).images.map(image => image.imageName), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  assert.deepEqual(errors, []);
});

test("a picture message in a batch numbers each picture, copies, replies, goes to Trash and comes back whole; Save pictures keeps the order", async t => {
  const { page, errors, state } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await page.fill("#messageInput", "first item");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("first item")');
  await page.setInputFiles("#imageInput", await pictures(page));
  await page.fill("#messageInput", "three shots");
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-media-grid .message-media:not([hidden])").length === 3);
  const article = page.locator("#messageList .image-message").last();
  assert.equal(await article.locator(":scope > .batch-number").textContent(), "2");
  assert.deepEqual(await article.locator(".batch-img").allTextContents(), ["img 1", "img 2", "img 3"]);

  await page.click("#messageList .batch-divider [data-batch-copy]");
  await page.waitForFunction(() => window.__copied.length > 0);
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "new feature backlog batch\n\n1. first item\n2. three shots (img 1, img 2, img 3)");

  await page.waitForFunction(() => /saved 3 pictures to Downloads/.test(document.querySelector("#toast")?.textContent || "")); // SC-63
  await page.waitForTimeout(300);

  // Save pictures: img 1, img 2, img 3 in order.
  const names = [];
  page.on("download", download => names.push(download.suggestedFilename()));
  await page.click("#messageList .batch-divider [data-batch-pictures]");
  await page.waitForFunction(() => /3 pictures saved/.test(document.body.textContent));
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png", "img 2.png", "img 3.png"]);

  // Copy text (SC-38) copies the caption only.
  await article.hover();
  await article.locator(".caption-copy-trigger").click();
  await page.waitForFunction(() => window.__copied.at(-1) === "three shots");

  // Reply quotes the whole message.
  await article.click({ button: "right", position: { x: 20, y: 20 } });
  await page.click('#messageContextMenu [data-action="reply"]');
  await page.fill("#messageInput", "the second one");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message:has(.message-text:text-is("the second one")) .reply-quote');
  assert.match(await page.textContent('#messageList .message:has(.message-text:text-is("the second one")) .reply-quote'), /three shots/);

  // Trash and restore act on the whole message.
  await article.click({ button: "right", position: { x: 20, y: 20 } });
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForFunction(() => !document.querySelector("#messageList .message-media-grid"));
  let saved = await state();
  assert.equal(saved.trash.at(-1).payload.message.images.length, 3);
  await page.click("#settingsButton");
  await page.click("#openTrashButton");
  await page.waitForSelector("#trashDialog[open]");
  await page.click('.trash-row:has-text("three shots") [data-trash-action="restore"]');
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-media-grid .message-media:not([hidden])").length === 3);
  saved = await state();
  assert.deepEqual(saved.messages.find(message => message.caption === "three shots").images.map(image => image.imageName), ["shot 1.png", "shot 2.png", "shot 3.png"]);
  assert.deepEqual(errors, []);
});

test("old messages are not merged: separate picture messages from before stay separate", async t => {
  const { page, errors, state } = await openApp(t);
  const [one, two] = await pictures(page);
  await page.setInputFiles("#imageInput", [one]);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .image-message").length === 1);
  await page.setInputFiles("#imageInput", [two]);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .image-message").length === 2);
  assert.equal(await page.locator("#messageList .message-media-grid").count(), 0);
  assert.equal((await state()).messages.filter(message => message.type === "image").length, 2);
  assert.deepEqual(errors, []);
});
