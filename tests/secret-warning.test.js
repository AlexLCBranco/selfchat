const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");
const { fake } = require("./fake-keys.js");

// SC-35: a message, caption or edit that looks like a password or key asks first: "This looks like
// a password or key. Save it as a message?" with "Save anyway" and "Don't save". Don't save (or
// Escape) keeps the text where it was and saves nothing, not even as a draft. Ordinary messages
// send exactly as before. Keys are fakes built at run time (tests/fake-keys.js).

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 850 }, contextOptions = {}) {
  const root = tempDir("secret-warning");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport, ...contextOptions });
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
  // At phone width SelfChat opens straight into a chat (SC-28); any chat will do there.
  if (viewport.width >= 700) await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  return { page, errors, server };
}

const exported = async server => (await request(server, "GET", "/api/export")).json;
const dialogOpen = page => page.evaluate(() => document.querySelector("#confirmationDialog").open);
const waitDialog = page => page.waitForSelector("#confirmationDialog[open]");
const waitClosed = page => page.waitForFunction(() => !document.querySelector("#confirmationDialog").open);
const anywhereStored = async (server, key) => JSON.stringify(await exported(server)).includes(key);
const draftSettles = page => page.waitForTimeout(700); // drafts save 400 ms after the last key

async function assertWarning(page) {
  await waitDialog(page);
  assert.equal(await page.textContent("#confirmationTitle"), "This looks like a password or key");
  assert.equal(await page.textContent("#confirmationMessage"), "Save it as a message?");
  assert.equal(await page.textContent("#confirmActionButton"), "Save anyway");
  assert.equal(await page.textContent("#cancelConfirmationButton"), "Don't save");
}

test("SC-35: ordinary messages send at once with Enter and never ask; a key asks, and Don't save, Escape and Enter on the warning keep the text and save nothing, not even as a draft", async t => {
  const { page, errors, server } = await openApp(t);
  for (const text of [
    "LeBron 40 pts 12 reb, Lakers 118-112",
    "https://www.nba.com/game/lal-vs-den-0022600412/box-score",
    "#NBAFinals2026GameSevenRecap BT-88 IMG_20261214_153012.jpg 87d22d9a1c0b3f4e5d6c7b8a9f0e1d2c3b4a5f6e"
  ]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
    assert.equal(await dialogOpen(page), false, `no warning for: ${text}`);
    await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message")].some(item => item.textContent.includes(sent)), text);
  }

  const key = fake.github();
  const text = `github token ${key}`;
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await assertWarning(page);
  assert.equal(await page.evaluate(() => document.activeElement?.id), "cancelConfirmationButton", "the safe choice has the focus");
  await page.click("#cancelConfirmationButton");
  await waitClosed(page);
  assert.equal(await page.inputValue("#messageInput"), text, "Don't save keeps the text");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "messageInput");

  await page.press("#messageInput", "Enter");
  await waitDialog(page);
  await page.keyboard.press("Escape");
  await waitClosed(page);
  assert.equal(await page.inputValue("#messageInput"), text, "Escape keeps the text");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "messageInput");

  await page.press("#messageInput", "Enter");
  await waitDialog(page);
  await page.keyboard.press("Enter");
  await waitClosed(page);
  assert.equal(await page.inputValue("#messageInput"), text, "Enter on the warning is Don't save");

  await draftSettles(page);
  assert.equal(await page.locator(`#messageList .message-text:has-text("${key}")`).count(), 0);
  assert.equal(await anywhereStored(server, key), false, "neither a message nor a draft holds the key");

  // A draft that only becomes key-like keeps the earlier stored draft.
  await page.fill("#messageInput", "half typed");
  await draftSettles(page);
  assert.equal((await exported(server)).drafts.nba, "half typed");
  await page.fill("#messageInput", `half typed ${key}`);
  await draftSettles(page);
  assert.equal((await exported(server)).drafts.nba, "half typed");
  assert.equal(await anywhereStored(server, key), false);

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  assert.equal(await page.locator(`#messageList .message-text:has-text("${key}")`).count(), 0);
  assert.deepEqual(errors, []);
});

test("SC-35: Save anyway sends the text unchanged (by click or keyboard) and it stays after reload", async t => {
  const { page, errors, server } = await openApp(t);
  const key = fake.cloudflare();
  await page.fill("#messageInput", key);
  await page.press("#messageInput", "Enter");
  await assertWarning(page);
  await page.click("#confirmActionButton");
  await waitClosed(page);
  await page.waitForSelector(`#messageList .message-text:text-is("${key}")`);
  assert.equal(await page.inputValue("#messageInput"), "");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "messageInput");
  assert.equal((await exported(server)).messages.filter(message => message.text === key).length, 1, "stored once, unchanged");

  const second = `aws ${fake.aws()}`;
  await page.fill("#messageInput", second);
  await page.press("#messageInput", "Enter");
  await waitDialog(page);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "confirmActionButton");
  await page.keyboard.press("Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${second}")`);
  assert.equal(await dialogOpen(page), false);

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForSelector(`#messageList .message-text:text-is("${second}")`);
  assert.deepEqual(errors, []);
});

test("SC-35: a picture's caption that looks like a key asks; Don't save keeps the picture and caption ready, Save anyway sends both", async t => {
  const { page, errors, server } = await openApp(t);
  const key = fake.openai();
  await page.setInputFiles("#imageInput", { name: "shot.png", mimeType: "image/png", buffer: PNG });
  await page.waitForSelector("#imagePreviewTray:not([hidden]) .pending-image");
  await page.fill("#messageInput", `api key ${key}`);
  await page.press("#messageInput", "Enter");
  await assertWarning(page);
  await page.click("#cancelConfirmationButton");
  await waitClosed(page);
  assert.equal(await page.inputValue("#messageInput"), `api key ${key}`);
  assert.equal(await page.locator("#imagePreviewTray .pending-image").count(), 1, "the picture is still ready to send");
  assert.equal(await page.locator("#messageList .image-message").count(), 0);
  await draftSettles(page);
  assert.equal(await anywhereStored(server, key), false);

  await page.click("#sendButton");
  await waitDialog(page);
  await page.click("#confirmActionButton");
  await page.waitForFunction(text => [...document.querySelectorAll("#messageList .image-caption")].some(caption => caption.textContent === text), `api key ${key}`);
  assert.equal((await exported(server)).messages.filter(message => message.type === "image" && message.caption === `api key ${key}`).length, 1);
  assert.deepEqual(errors, []);
});

test("SC-35: editing a message to add a key asks; Don't save and Escape keep the edit box and the old text; Save anyway saves the edit; a key already there does not ask again", async t => {
  const { page, errors, server } = await openApp(t);
  await page.fill("#messageInput", "cloudflare token below");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector('#messageList .message-text:text-is("cloudflare token below")');
  const key = fake.cloudflare();

  await page.press("#messageInput", "ArrowUp");
  await page.waitForSelector("#messageList .inline-message-edit textarea");
  await page.fill("#messageList .inline-message-edit textarea", `cloudflare token ${key}`);
  await page.press("#messageList .inline-message-edit textarea", "Control+Enter");
  await assertWarning(page);
  await page.keyboard.press("Escape");
  await waitClosed(page);
  assert.equal(await page.locator("#messageList .inline-message-edit").count(), 1, "the edit box stays open");
  assert.equal(await page.inputValue("#messageList .inline-message-edit textarea"), `cloudflare token ${key}`);
  assert.equal(await page.evaluate(() => document.activeElement?.closest(".inline-message-edit") !== null), true);

  await page.click('#messageList .inline-message-edit button[type="submit"]');
  await waitDialog(page);
  await page.click("#cancelConfirmationButton");
  await waitClosed(page);
  assert.equal(await page.locator("#messageList .inline-message-edit").count(), 1);
  assert.equal(await anywhereStored(server, key), false, "nothing saved");

  await page.click('#messageList .inline-message-edit button[type="submit"]');
  await waitDialog(page);
  await page.click("#confirmActionButton");
  await page.waitForSelector(`#messageList .message-text:text-is("cloudflare token ${key}")`);
  assert.equal(await page.locator("#messageList .inline-message-edit").count(), 0);
  assert.equal((await exported(server)).messages.filter(message => message.text === `cloudflare token ${key}`).length, 1);

  // Editing that message again without a new key saves with no question.
  await page.press("#messageInput", "ArrowUp");
  await page.waitForSelector("#messageList .inline-message-edit textarea");
  await page.fill("#messageList .inline-message-edit textarea", `cloudflare token ${key} (rotated)`);
  await page.press("#messageList .inline-message-edit textarea", "Control+Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("cloudflare token ${key} (rotated)")`);
  assert.equal(await dialogOpen(page), false);
  assert.deepEqual(errors, []);
});

test("SC-35: at phone width the warning fits the screen and both buttons work by tap", async t => {
  const { page, errors, server } = await openApp(t, { width: 412, height: 860 }, { hasTouch: true, isMobile: true });
  const key = fake.password();
  await page.fill("#messageInput", key);
  await page.tap("#sendButton");
  await assertWarning(page);
  const box = await page.locator("#confirmationDialog .dialog-card").boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 412 && box.y >= 0 && box.y + box.height <= 860, JSON.stringify(box));
  for (const id of ["cancelConfirmationButton", "confirmActionButton"]) {
    const button = await page.locator(`#${id}`).boundingBox();
    assert.ok(button.height >= 36 && button.x >= 0 && button.x + button.width <= 412, `${id} ${JSON.stringify(button)}`);
  }
  await page.tap("#cancelConfirmationButton");
  await waitClosed(page);
  assert.equal(await page.inputValue("#messageInput"), key);
  await page.tap("#sendButton");
  await waitDialog(page);
  await page.tap("#confirmActionButton");
  await page.waitForSelector(`#messageList .message-text:text-is("${key}")`);
  assert.equal((await exported(server)).messages.filter(message => message.text === key).length, 1);
  assert.deepEqual(errors, []);
});

test("SC-35: other confirmations keep their Cancel label after the warning", async t => {
  const { page } = await openApp(t);
  await page.fill("#messageInput", fake.npm());
  await page.press("#messageInput", "Enter");
  await waitDialog(page);
  await page.keyboard.press("Escape");
  await waitClosed(page);
  await page.evaluate(() => { void requestConfirmation({ title: "Other", message: "x" }); });
  await waitDialog(page);
  assert.equal(await page.textContent("#cancelConfirmationButton"), "Cancel");
  assert.equal(await page.textContent("#confirmActionButton"), "Continue");
});
