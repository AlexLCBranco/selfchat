const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-57: a click on a file waiting in the "ready to send" tray opens it in the picture viewer.
// Nothing is sent by looking, and the caption is left alone. Throwaway data, deleted after.
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const dir = tempDir("selfchat-pending-viewer-");
  const server = await startServer({ dataDir: path.join(dir, "data"), backupDir: path.join(dir, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  t.after(async () => { await context.close(); await stopServer(server); removeDir(dir); });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  const files = await page.evaluate(() => ["#c0392b", "#27ae60"].map(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200; canvas.height = 800;
    const context = canvas.getContext("2d");
    context.fillStyle = colour; context.fillRect(0, 0, 1200, 800);
    return canvas.toDataURL("image/png").split(",")[1];
  }));
  const [one, two] = files.map((b64, index) => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(b64, "base64") }));
  const notes = { name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(2048, 1) };
  const state = async () => (await request(server, "GET", "/api/state")).json.state;
  const closed = async () => {
    await page.waitForSelector("#imageViewerDialog", { state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "messageInput");
  };
  return { page, errors, one, two, notes, state, closed, sent: (await state()).messages.length };
}
const title = page => page.textContent("#imageViewerTitle");

test("a click on the waiting picture shows it big; Esc and a click outside close it, the caption stays and has the focus", async t => {
  const { page, errors, one, state, closed, sent } = await openApp(t);
  await page.setInputFiles("#imageInput", [one]);
  await page.fill("#messageInput", "look at this");
  await page.click('#imagePreviewList img[alt="shot 1.png"]');
  await page.waitForSelector("#imageViewerDialog[open]");
  await page.waitForFunction(() => document.querySelector("#imageViewerImage").naturalWidth === 1200);
  assert.ok((await page.locator("#imageViewerImage").boundingBox()).width > 800, "big");
  assert.equal(await title(page), "shot 1.png");
  assert.equal(await page.isDisabled("#previousViewerImage"), true);
  assert.equal(await page.isDisabled("#nextViewerImage"), true);
  await page.keyboard.press("Escape");
  await closed();
  assert.equal(await page.inputValue("#messageInput"), "look at this");

  await page.click('#imagePreviewList img[alt="shot 1.png"]');
  await page.waitForSelector("#imageViewerDialog[open]");
  await page.locator(".image-viewer-stage").click({ position: { x: 5, y: 5 } });
  await closed();
  assert.equal(await page.inputValue("#messageInput"), "look at this");
  assert.equal(await page.locator("#imagePreviewList .pending-image").count(), 1);
  assert.equal((await state()).messages.length, sent, "looking sends nothing");

  // It still sends, and the sent picture still opens as before.
  await page.keyboard.press("Enter");
  await page.waitForSelector('#messageList .image-caption:text-is("look at this")');
  await page.locator("#messageList .message-media:not([hidden])").last().click();
  await page.waitForSelector("#imageViewerDialog[open]");
  assert.equal(await page.textContent("#imageViewerCaption"), "look at this");
  assert.deepEqual(errors, []);
});

test("arrows go through the waiting pictures only; a file that is not a picture shows its name and size; × still removes", async t => {
  const { page, errors, one, two, notes, state, closed, sent } = await openApp(t);
  await page.setInputFiles("#imageInput", [one, notes, two]);
  await page.click('#imagePreviewList img[alt="shot 1.png"]');
  await page.waitForSelector("#imageViewerDialog[open]");
  assert.equal(await title(page), "shot 1.png · 1 of 2");
  await page.keyboard.press("ArrowRight");
  assert.equal(await title(page), "shot 2.png · 2 of 2", "the PDF between them is passed over");
  assert.equal(await page.isDisabled("#nextViewerImage"), true);
  await page.click("#previousViewerImage");
  assert.equal(await title(page), "shot 1.png · 1 of 2");
  await page.click("#closeImageViewer");
  await closed();

  await page.click("#imagePreviewList .pending-file strong");
  await page.waitForSelector("#imageViewerFile", { state: "visible" });
  assert.equal(await page.textContent("#imageViewerFile strong"), "notes.pdf");
  assert.match(await page.textContent("#imageViewerFile small"), /^2(\.0)? KB$/);
  assert.equal(await page.isVisible("#imageViewerImage"), false);
  await page.click("#nextViewerImage");
  assert.equal(await title(page), "shot 2.png · 2 of 2");
  assert.equal(await page.isVisible("#imageViewerFile"), false);
  assert.equal(await page.isVisible("#imageViewerImage"), true);
  await page.keyboard.press("Escape");
  await closed();

  await page.locator("#imagePreviewList .pending-image [data-remove-pending-image]").first().click();
  assert.equal(await page.isVisible("#imageViewerDialog"), false, "× does not open the picture");
  assert.deepEqual(await page.$$eval("#imagePreviewList img", images => images.map(image => image.alt)), ["shot 2.png"]);
  await page.click("#imagePreviewList .pending-file [data-remove-pending-image]");
  assert.equal(await page.locator("#imagePreviewList .pending-file").count(), 0);
  assert.equal((await state()).messages.length, sent);
  assert.deepEqual(errors, []);
});
