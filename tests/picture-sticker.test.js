const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");
const core = require("../app-core.js");

// SC-41: a message with pictures can carry a sticker: picked from the sticker panel while pictures
// wait in the tray (before, the sticker was sent at once as its own message and the pictures stayed
// in the tray), or added to a picture message already sent (message menu → Add sticker). The sticker
// is a field on the message, not a second message; it survives a caption edit, Trash and restore,
// and works on the phone. Throwaway data in a temp folder, deleted after.

test("the sticker rides on the pictures message of a send", () => {
  let n = 0;
  const batch = core.createAttachmentBatch([{ name: "a.png", type: "image/png" }, { name: "b.png", type: "image/png" }], {
    chatId: "nba", caption: "hi", createId: () => `id-${++n}`, now: Date.now, stickerId: "fire"
  });
  assert.equal(batch.messages.length, 1);
  assert.equal(batch.messages[0].stickerId, "fire");
  const none = core.createAttachmentBatch([{ name: "a.png", type: "image/png" }], { chatId: "nba", createId: () => `x-${++n}`, now: Date.now });
  assert.equal("stickerId" in none.messages[0], false);
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 900 }) {
  const root = tempDir("picture-sticker");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, hasTouch: viewport.width < 700 });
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
  if (viewport.width < 700) {
    await page.setViewportSize(viewport);
    await page.waitForSelector("#messageInput", { state: "visible" });
  }
  return { page, errors, state: async () => (await request(server, "GET", "/api/state")).json.state };
}

async function picture(page, colour = "#c0392b") {
  const b64 = await page.evaluate(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = 240; canvas.height = 160;
    const context = canvas.getContext("2d");
    context.fillStyle = colour; context.fillRect(0, 0, 240, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  }, colour);
  return { name: "play.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}

const pictureMessage = (page, caption) => page.locator(`#messageList .image-message:has(.image-caption:text-is("${caption}"))`);

test("a sticker picked while a picture waits goes on that picture's message, not as a message of its own; reload keeps both", async t => {
  const { page, errors, state } = await openApp(t);
  const before = (await state()).messages.length;
  await page.setInputFiles("#imageInput", [await picture(page)]);
  await page.waitForSelector("#imagePreviewTray:not([hidden])");
  await page.click("#stickerButton");
  const stickerId = await page.locator("#stickerGrid [data-sticker-id]").first().getAttribute("data-sticker-id");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  assert.equal(await page.isHidden("#stickerPanel"), true, "the panel closes");
  await page.waitForSelector("#imagePreviewList .pending-sticker");
  assert.equal((await state()).messages.length, before, "nothing was sent yet");

  // Removing it from the tray and picking it again.
  await page.click("#imagePreviewList [data-remove-pending-sticker]");
  assert.equal(await page.locator("#imagePreviewList .pending-sticker").count(), 0);
  await page.click("#stickerButton");
  await page.locator(`#stickerGrid [data-sticker-id="${stickerId}"]`).click();
  await page.waitForSelector("#imagePreviewList .pending-sticker");

  await page.fill("#messageInput", "and one");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("and one")');
  const saved = await state();
  assert.equal(saved.messages.length, before + 1, "one message: the picture with its sticker");
  assert.equal(saved.messages.at(-1).stickerId, stickerId);
  assert.equal(saved.messages.filter(message => message.type === "sticker").length, 0);
  assert.equal(await pictureMessage(page, "and one").locator(`.picture-sticker[data-picture-sticker="${stickerId}"]`).count(), 1);
  assert.equal(await page.locator("#imagePreviewList .pending-sticker").count(), 0, "the tray is empty after sending");

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForSelector(`#messageList .image-message .picture-sticker[data-picture-sticker="${stickerId}"]`);
  await page.waitForSelector("#messageList .image-message .message-media:not([hidden])");

  // With no picture in the tray the sticker panel still sends a sticker message, as before.
  await page.click("#stickerButton");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await page.waitForSelector("#messageList .sticker-message");
  assert.deepEqual(errors, []);
});

test("a sticker added to a picture message already sent: change, caption edit, Trash and restore keep it; remove takes it off", async t => {
  const { page, errors, state } = await openApp(t);
  await page.setInputFiles("#imageInput", [await picture(page, "#27ae60")]);
  await page.fill("#messageInput", "sent earlier");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("sent earlier")');
  const message = pictureMessage(page, "sent earlier");

  await message.click({ button: "right", position: { x: 30, y: 30 } });
  assert.equal(await page.textContent('#messageContextMenu [data-action="sticker"]'), "Add sticker");
  assert.equal(await page.isHidden('#messageContextMenu [data-action="remove-sticker"]'), true);
  await page.click('#messageContextMenu [data-action="sticker"]');
  await page.waitForSelector("#stickerPanel:not([hidden])");
  assert.equal(await page.textContent("#stickerPanelTitle"), "Sticker for this picture");
  const [first, second] = await page.locator("#stickerGrid [data-sticker-id]").evaluateAll(buttons => buttons.slice(0, 2).map(button => button.dataset.stickerId));
  await page.locator(`#stickerGrid [data-sticker-id="${first}"]`).click();
  await message.locator(`.picture-sticker[data-picture-sticker="${first}"]`).waitFor();
  assert.equal(await page.textContent("#stickerPanelTitle"), "Stickers", "the panel is back to normal");
  let saved = await state();
  assert.equal(saved.messages.find(item => item.caption === "sent earlier").stickerId, first);
  assert.equal(saved.messages.filter(item => item.type === "sticker").length, 0, "no sticker message was sent");

  // Change it.
  await message.click({ button: "right", position: { x: 30, y: 30 } });
  assert.equal(await page.textContent('#messageContextMenu [data-action="sticker"]'), "Change sticker");
  await page.click('#messageContextMenu [data-action="sticker"]');
  await page.locator(`#stickerGrid [data-sticker-id="${second}"]`).click();
  await message.locator(`.picture-sticker[data-picture-sticker="${second}"]`).waitFor();

  // Editing the caption keeps it.
  await message.click({ button: "right", position: { x: 30, y: 30 } });
  await page.click('#messageContextMenu [data-action="edit"]');
  const editor = page.locator("#messageList .inline-message-edit textarea");
  await page.waitForFunction(() => document.activeElement?.matches(".inline-message-edit textarea")); // the box places its cursor a frame later
  await editor.fill("sent earlier, edited");
  await editor.press("Control+Enter");
  const edited = pictureMessage(page, "sent earlier, edited");
  await edited.locator(`.picture-sticker[data-picture-sticker="${second}"]`).waitFor();

  // Trash and restore keep it.
  await edited.click({ button: "right", position: { x: 30, y: 30 } });
  await page.click('#messageContextMenu [data-action="delete"]');
  await page.waitForFunction(() => !document.querySelector("#messageList .picture-sticker"));
  await page.click("#settingsButton");
  await page.click("#openTrashButton");
  await page.waitForSelector("#trashDialog[open]");
  await page.click('.trash-row:has-text("sent earlier, edited") [data-trash-action="restore"]');
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await edited.locator(`.picture-sticker[data-picture-sticker="${second}"]`).waitFor();
  saved = await state();
  assert.equal(saved.messages.find(item => item.caption === "sent earlier, edited").stickerId, second);

  // Remove it.
  await edited.click({ button: "right", position: { x: 30, y: 30 } });
  await page.click('#messageContextMenu [data-action="remove-sticker"]');
  await page.waitForFunction(() => !document.querySelector("#messageList .picture-sticker"));
  saved = await state();
  assert.equal("stickerId" in saved.messages.find(item => item.caption === "sent earlier, edited"), false);
  assert.deepEqual(errors, []);
});

test("on the phone the message menu adds a sticker to a picture and the tray sticker fits", async t => {
  const { page, errors, state } = await openApp(t, { width: 390, height: 844 });
  await page.setInputFiles("#imageInput", [await picture(page)]);
  await page.click("#stickerButton");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await page.waitForSelector("#imagePreviewList .pending-sticker");
  await page.fill("#messageInput", "phone");
  await page.click("#sendButton");
  await page.waitForSelector('#messageList .image-caption:text-is("phone")');
  const message = pictureMessage(page, "phone");
  await message.locator(".picture-sticker").waitFor();
  const fits = await message.evaluate(article => {
    const box = article.getBoundingClientRect();
    const sticker = article.querySelector(".picture-sticker").getBoundingClientRect();
    return sticker.left >= box.left && sticker.right <= box.right && box.right <= window.innerWidth;
  });
  assert.equal(fits, true, "the sticker stays inside the bubble, the bubble inside the screen");

  await page.setInputFiles("#imageInput", [await picture(page, "#2980b9")]);
  await page.fill("#messageInput", "phone two");
  await page.click("#sendButton");
  await page.waitForSelector('#messageList .image-caption:text-is("phone two")');
  const second = pictureMessage(page, "phone two");
  await second.locator(".message-menu-trigger").click({ force: true });
  await page.click('#messageContextMenu [data-action="sticker"]');
  await page.locator("#stickerGrid [data-sticker-id]").nth(1).click();
  await second.locator(".picture-sticker").waitFor();
  const saved = await state();
  assert.ok(saved.messages.find(item => item.caption === "phone two").stickerId);
  assert.deepEqual(errors, []);
});
