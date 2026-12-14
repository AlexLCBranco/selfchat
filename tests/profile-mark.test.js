const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-37: the header shows the app's own icon (icon.svg) where the green "S" circle was,
// same size and place, at desktop and phone widths.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

for (const [label, viewport] of [["desktop", { width: 1300, height: 850 }], ["phone", { width: 390, height: 844 }]]) {
  test(`SC-37: the header shows the SelfChat icon, not an "S" (${label})`, async t => {
    const root = tempDir("mark");
    const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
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
    // The phone opens into a chat; the header with the icon is on the chat list.
    if (label === "phone" && !(await page.locator("#app.chat-list-open").count())) {
      await page.click("#backToChatsButton");
      await page.waitForSelector("#app.chat-list-open");
    }

    const mark = await page.locator(".sidebar-header .profile-mark").evaluate(async node => {
      if (node.tagName === "IMG" && !node.complete) await new Promise(done => node.addEventListener("load", done, { once: true }));
      const box = node.getBoundingClientRect();
      return {
        tag: node.tagName,
        src: node.getAttribute("src") || "",
        loaded: node.tagName === "IMG" ? node.naturalWidth > 0 : false,
        text: node.textContent.trim(),
        width: box.width, height: box.height,
        visible: box.width > 0 && getComputedStyle(node).visibility !== "hidden"
      };
    });
    assert.equal(mark.tag, "IMG");
    assert.match(mark.src, /^icon\.svg/);
    assert.equal(mark.loaded, true, "icon.svg loaded");
    assert.equal(mark.text, "", "no S text");
    assert.equal(mark.visible, true);
    assert.equal(mark.width, 40);
    assert.equal(mark.height, 40);
    // The brand text still sits right of the icon, as before.
    const brandLeft = await page.locator(".sidebar-header .brand").evaluate(node => node.getBoundingClientRect().left);
    const markRight = await page.locator(".sidebar-header .profile-mark").evaluate(node => node.getBoundingClientRect().right);
    assert.ok(brandLeft >= markRight, "brand stays to the right of the icon");
    assert.deepEqual(errors, []);
  });
}
