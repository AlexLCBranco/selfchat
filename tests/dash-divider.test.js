const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-49: a message whose whole text is 3 or more "-" (spaces around them ignored) is sent as a
// divider: a batch divider in the Backlog chat, the plain line in every other chat. Anything else
// with the dashes, or a picture with them, stays an ordinary message.

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, viewport = { width: 1300, height: 850 }) {
  const root = tempDir("dash-divider");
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
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  return { page, errors, server };
}

// At phone width the app opens in a chat; the chat list is behind the back button.
async function showChatList(page) {
  if (await page.isVisible("#backToChatsButton")) await page.click("#backToChatsButton");
}
async function openChat(page, name) {
  await showChatList(page);
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("${name}")`);
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

// Types the text and presses Enter; waits for one more divider and an empty composer.
async function typeDivider(page, text) {
  const before = await page.locator("#messageList .batch-divider").count();
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(count => document.querySelectorAll("#messageList .batch-divider").length === count + 1, before);
  assert.equal(await page.inputValue("#messageInput"), "", "the composer is empty again");
}

// Each drawn message as "text#number" (or "-" without one), dividers as "|" (plain line "~").
function numbering(page) {
  return page.evaluate(() => [...document.querySelectorAll("#messageList [data-message-id]")].map(article => {
    if (article.classList.contains("batch-divider")) return article.classList.contains("plain-divider") ? "~" : "|";
    const label = article.querySelector(".message-text, .image-caption")?.textContent || "?";
    const badge = article.querySelector(":scope > .batch-number");
    return `${label}#${badge && !badge.hidden ? badge.textContent : "-"}`;
  }));
}

const stored = async server => (await request(server, "GET", "/api/export")).json.messages;

test("SC-49 Backlog chat: --- and 40 dashes become batch dividers that restart the numbering; -- and --- x stay text", async t => {
  const { page, errors, server } = await openApp(t);
  await openChat(page, "NBA");
  await makeBacklogChat(page, "NBA");
  await sendText(page, "before");
  await typeDivider(page, "---");
  await sendText(page, "one");
  await sendText(page, "two");
  await typeDivider(page, `  ${"-".repeat(40)}  `);
  await sendText(page, "three");
  await sendText(page, "--");
  await sendText(page, "--- x");
  assert.deepEqual(await numbering(page), ["before#-", "|", "one#1", "two#2", "|", "three#1", "--#2", "--- x#3"]);

  const messages = (await stored(server)).filter(message => message.chatId === "nba");
  assert.equal(messages.filter(message => message.type === "divider").length, 2, "stored as dividers");
  assert.equal(messages.some(message => /^\s*-{3,}\s*$/.test(message.text || "")), false, "no dash-only text stored");
  assert.deepEqual(messages.filter(message => !message.type).map(message => message.text), ["before", "one", "two", "three", "--", "--- x"]);
  assert.deepEqual(errors, []);
});

test("SC-49 other chats: a typed dash line is the plain line, on the desktop and at 390px; a picture with dashes stays a picture", async t => {
  for (const viewport of [{ width: 1300, height: 850 }, { width: 390, height: 844 }]) {
    const { page, errors, server } = await openApp(t, viewport);
    // Soccer is the Backlog chat (without one set, SC-42 would pick the chat with the most dividers).
    await showChatList(page);
    await makeBacklogChat(page, "Soccer");
    await openChat(page, "NBA");
    await sendText(page, "plain before");
    await typeDivider(page, "-------");
    await sendText(page, "plain after");
    await sendText(page, "--");
    assert.deepEqual(await numbering(page), ["plain before#-", "~", "plain after#-", "--#-"], `at ${viewport.width}px`);
    assert.equal(await page.isVisible("#dividerButton"), false, "no divider button outside the Backlog chat");

    // Dashes as a picture's caption: still a picture with that caption.
    await page.setInputFiles("#imageInput", { name: "shot.png", mimeType: "image/png", buffer: PNG });
    await page.fill("#messageInput", "-----");
    await page.press("#messageInput", "Enter");
    await page.waitForSelector('#messageList .image-caption:text-is("-----")');
    assert.equal(await page.locator("#messageList .batch-divider").count(), 1);

    // After a reload the line is still there.
    await page.reload();
    await page.waitForSelector("#storageScreen", { state: "hidden" });
    await openChat(page, "NBA");
    await page.waitForSelector('#messageList .message-text:text-is("plain after")');
    assert.equal(await page.locator("#messageList .batch-divider.plain-divider").count(), 1);
    const messages = (await stored(server)).filter(message => message.chatId === "nba");
    assert.equal(messages.filter(message => message.type === "divider").length, 1);
    assert.equal(messages.find(message => message.type === "image")?.caption, "-----");
    assert.deepEqual(errors, []);
  }
});
