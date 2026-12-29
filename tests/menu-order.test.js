const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium, devices } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, makeBacklogChat } = require("./helpers");

// SC-64: as in WhatsApp, "Edit message" sits right above "Delete" in a message's menu. Nothing else moved.

const PLAIN = ["Reply", "Copy", "Copy message link", "Star message", "Pin message", "Add message title", "Edit tags", "Duplicate message", "Add section above", "Select", "Move", "Edit message", "Delete"];
const BACKLOG = PLAIN.flatMap(name => name === "Add section above" ? ["Set project", name] : [name]);

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

for (const [name, options] of [["PC", { viewport: { width: 1300, height: 900 } }], ["phone", { ...devices["Pixel 7"] }]]) {
  test(`SC-64 ${name}: "Edit message" is right above "Delete", the rest keeps its place, and it still edits`, async t => {
    const root = tempDir("menu-order");
    const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
    const context = await browser.newContext(options);
    t.after(async () => {
      await context.close();
      await stopServer(server, { hard: true });
      removeDir(root);
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(server.url);
    await page.waitForSelector("#storageScreen", { state: "hidden" });
    if (await page.locator('[data-chat-open-id="nba"]').isVisible()) await page.click('[data-chat-open-id="nba"]');
    const send = async text => {
      await page.fill("#messageInput", text);
      await page.press("#messageInput", "Enter");
      await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
    };
    const openMenu = async text => {
      await page.evaluate(wanted => {
        const article = [...document.querySelectorAll("#messageList .message")].find(item => item.querySelector(".message-text")?.textContent === wanted);
        openMessageContextMenu(article, 100, 100);
      }, text);
      return page.$$eval("#messageContextMenu > button:not([hidden])", buttons => buttons.map(button => button.textContent.trim()));
    };
    await send("plain");
    assert.deepEqual(await openMenu("plain"), PLAIN);
    await page.click('#messageContextMenu [data-action="edit"]');
    assert.equal(await page.inputValue(".inline-message-edit textarea"), "plain");
    await page.fill(".inline-message-edit textarea", "changed");
    await page.click('.inline-message-edit button[type="submit"]');
    await page.waitForSelector('#messageList .message-text:text-is("changed")');

    if (name === "PC") {
      await makeBacklogChat(page, "NBA");
      await page.click("#dividerButton");
      await send("item");
      assert.deepEqual(await openMenu("item"), BACKLOG);
    }
    assert.deepEqual(errors, []);
  });
}
