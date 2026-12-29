const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-38: a message with a picture and text under it has a copy-text button beside the text. The
// old copy button sits at the top of the picture and hides while the mouse is over the picture, so
// on a tall picture it vanished on the way up to it (and could be scrolled out of view). The new one
// stays visible while the mouse is on the message, also over the picture, is in view whenever the
// text is, and copies the text only. On the phone the message menu says "Copy text".

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 850 }) {
  const root = tempDir("caption-copy");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport });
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
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  if (viewport.width >= 700) await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  return { page, errors };
}

const TEXT = "Gauntlet: the run summary is wrong\nit counts retries twice";

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(sent)), text);
}

// A screenshot far taller than the window, with two lines of text under it.
async function sendTallPicture(page, caption = TEXT) {
  const b64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900; canvas.height = 4000;
    const context = canvas.getContext("2d");
    context.fillStyle = "#35577a"; context.fillRect(0, 0, 900, 4000);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.setInputFiles("#imageInput", { name: "tall.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(text => [...document.querySelectorAll("#messageList .image-caption")].some(item => item.textContent === text), caption);
  await page.waitForSelector("#messageList .image-message .message-media:not([hidden])");
}

const picture = page => page.locator("#messageList .image-message").last();

// Visible (not faded out), inside the message list's visible area, and the topmost thing at its centre.
async function reachable(page, selector) {
  return page.evaluate(selector => {
    const button = [...document.querySelectorAll(selector)].pop();
    if (!button) return { exists: false };
    const box = button.getBoundingClientRect();
    const list = document.querySelector("#messageList").getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return {
      exists: true,
      visible: getComputedStyle(button).opacity === "1" && box.width > 0,
      inView: box.top >= list.top && box.bottom <= list.bottom,
      onTop: button.contains(top)
    };
  }, selector);
}

test("SC-38: a tall picture with text under it: the copy-text button stays beside the text, visible over the picture and with the top scrolled away, and copies exactly the text", async t => {
  const { page, errors } = await openApp(t);
  await sendTallPicture(page);
  await sendText(page, "after one");
  await sendText(page, "after two");

  const caption = picture(page).locator(".image-caption");
  await caption.scrollIntoViewIfNeeded();
  // The top of the message (and the old copy button) is scrolled out of the list's view.
  const topHidden = await page.evaluate(() => {
    const message = [...document.querySelectorAll("#messageList .image-message")].pop();
    return message.getBoundingClientRect().top < document.querySelector("#messageList").getBoundingClientRect().top;
  });
  if (!topHidden) {
    await page.evaluate(() => {
      const list = document.querySelector("#messageList");
      const message = [...list.querySelectorAll(".image-message")].pop();
      list.scrollTop += message.getBoundingClientRect().top - list.getBoundingClientRect().top + 120;
    });
  }
  await caption.hover();
  assert.deepEqual(await reachable(page, "#messageList .image-message .caption-copy-trigger"), { exists: true, visible: true, inView: true, onTop: true }, "copy-text button beside the text, mouse on the text");

  // Moving onto the picture does not hide it (the old top button did hide).
  const pictureBox = await picture(page).locator(".message-media").boundingBox();
  const captionBox = await caption.boundingBox();
  await page.mouse.move(pictureBox.x + 40, captionBox.y - 30);
  assert.equal((await reachable(page, "#messageList .image-message .caption-copy-trigger")).visible, true, "still visible while the mouse crosses the picture");

  await caption.hover();
  await picture(page).locator(".caption-copy-trigger").click();
  assert.deepEqual(await page.evaluate(() => window.__copied), [TEXT], "the clipboard holds exactly the text, not the picture's name");
  await page.waitForSelector("#messageList .image-message .caption-copy-trigger.copied");
  assert.equal(await picture(page).locator(".caption-copy-trigger").getAttribute("aria-label"), "Text copied");
  // The picture keeps its own copy button.
  assert.equal(await picture(page).locator(".image-copy-trigger").count(), 1);
  // Clicking the button did not select the message or open the viewer.
  assert.equal(await page.locator("#messageList .message.selected").count(), 0);
  assert.equal(await page.evaluate(() => document.querySelector("#imageViewer")?.open || false), false);
  assert.deepEqual(errors, []);
});

test("SC-38: the copy-text button survives an edited caption and a reload; text-only messages and pictures without text are unchanged", async t => {
  const { page, errors } = await openApp(t);
  await sendText(page, "plain text message");
  await sendTallPicture(page, "first caption");

  await picture(page).click({ button: "right", position: { x: 30, y: 30 } });
  assert.equal(await page.textContent('#messageContextMenu [data-action="copy"]'), "Copy text");
  await page.click('#messageContextMenu [data-action="edit"]');
  await page.waitForSelector(".inline-message-edit textarea:focus");
  await page.fill(".inline-message-edit textarea", "edited caption");
  await page.click('.inline-message-edit button[type="submit"]');
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .image-caption")].some(item => item.textContent === "edited caption"));
  await picture(page).locator(".image-caption").hover();
  await picture(page).locator(".caption-copy-trigger").click();
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "edited caption");

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .image-caption")].some(item => item.textContent === "edited caption"));
  assert.equal(await picture(page).locator(".caption-copy-trigger").count(), 1, "still there after reload");

  // A text-only message: same top copy button as before, no copy-text button.
  const plain = page.locator('#messageList .text-message:has(.message-text:text-is("plain text message"))');
  assert.equal(await plain.locator(".caption-copy-trigger").count(), 0);
  await plain.hover();
  await plain.locator(".message-copy-trigger").click();
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), "plain text message");
  await plain.click({ button: "right" });
  assert.equal(await page.textContent('#messageContextMenu [data-action="copy"]'), "Copy");
  await page.keyboard.press("Escape");

  // A picture without text has no copy-text button.
  await page.setInputFiles("#imageInput", { name: "bare.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .image-message").length === 2);
  assert.equal(await picture(page).locator(".image-caption").count(), 0);
  assert.equal(await picture(page).locator(".caption-copy-trigger").count(), 0);
  assert.deepEqual(errors, []);
});

test("SC-38 phone: the message menu of a picture with text says Copy text and copies exactly the text", async t => {
  const { page, errors } = await openApp(t, { width: 375, height: 760 });
  await sendTallPicture(page);
  await picture(page).locator(".image-caption").click({ button: "right" });
  await page.waitForSelector("#messageContextMenu:not([hidden])");
  assert.equal(await page.textContent('#messageContextMenu [data-action="copy"]'), "Copy text");
  await page.click('#messageContextMenu [data-action="copy"]');
  assert.deepEqual(await page.evaluate(() => window.__copied), [TEXT]);
  assert.deepEqual(errors, []);
});

test("SC-62: the menu says \"Edit message\" on a text, a picture (with and without text) and a file, and still edits the text under a picture", async t => {
  const { page, errors } = await openApp(t);
  const menuLine = async article => {
    await article.click({ button: "right", position: { x: 12, y: 12 } });
    const text = await page.textContent('#messageContextMenu [data-action="edit"]');
    await page.keyboard.press("Escape");
    return text;
  };
  await sendText(page, "plain text message");
  assert.equal(await menuLine(page.locator("#messageList .text-message").last()), "Edit message");

  await page.setInputFiles("#imageInput", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .file-message");
  assert.equal(await menuLine(page.locator("#messageList .file-message").last()), "Edit message");

  await page.setInputFiles("#imageInput", { name: "bare.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .image-message .message-media:not([hidden])");
  assert.equal(await menuLine(picture(page)), "Edit message");
  await sendTallPicture(page, "under the picture");
  assert.equal(await menuLine(picture(page)), "Edit message");

  await picture(page).click({ button: "right", position: { x: 12, y: 12 } });
  await page.click('#messageContextMenu [data-action="edit"]');
  assert.equal(await page.inputValue(".inline-message-edit textarea"), "under the picture");
  assert.deepEqual(errors, []);
});
