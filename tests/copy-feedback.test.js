const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, makeBacklogChat } = require("./helpers");

// SC-59: every copy button answers its click: a green tick with a small pop for about a second, then
// the button as before. A failed copy shakes once and shows the error toast. Nothing in the layout
// moves, and with "reduce motion" on the tick comes without the pop.

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const GREEN = "rgb(0, 168, 132)";

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, { viewport = { width: 1300, height: 850 }, reducedMotion = "no-preference" } = {}) {
  const root = tempDir("copy-feedback");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, reducedMotion });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.addInitScript(() => {
    const put = async () => { if (window.__copyFails) throw new Error("refused"); };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: put, write: put } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
  await page.setViewportSize(viewport);

  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  for (const [text, shown] of [["plain words", "plain words"], ["```js\nlet a = 1;\n```", "let a = 1;"]]) {
    await page.fill("#messageInput", text);
    await page.press("#messageInput", "Enter");
    await page.waitForFunction(part => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(part)), shown);
  }
  await page.setInputFiles("#imageInput", { name: "shot.png", mimeType: "image/png", buffer: PNG });
  await page.fill("#messageInput", "a caption");
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .image-message .image-copy-trigger:not([hidden])", { state: "attached" });
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .delivery-status")].every(tick => tick.classList.contains("seen")));
  return { page, errors };
}

const BUTTONS = [
  ["message copy", ".text-message .message-copy-trigger", "Message could not be copied"],
  ["copy text beside a picture", ".caption-copy-trigger", "Message could not be copied"],
  ["picture copy", ".image-copy-trigger", "Image could not be copied"],
  ["Copy batch", "[data-batch-copy]", "Batch could not be copied"],
  ["Copy code", "[data-copy-code-index]", "Code could not be copied"]
];

// Clicks by script, so the mouse's own hover effects stay out of the measurements, and writes down
// every state the button goes through with the time.
const clickAndRecord = (button) => button.evaluate(node => {
  window.__states = [];
  window.__observer?.disconnect();
  const started = performance.now();
  window.__observer = new MutationObserver(() => {
    const state = ["copied", "copy-failed"].find(name => node.classList.contains(name)) || "";
    if (window.__states.at(-1)?.state !== state) window.__states.push({ state, at: performance.now() - started });
  });
  window.__observer.observe(node, { attributes: true, attributeFilter: ["class"] });
  node.click();
});

const box = button => button.evaluate(node => [node.offsetLeft, node.offsetTop, node.offsetWidth, node.offsetHeight, document.querySelector("#messageList").scrollHeight]);

const look = button => button.evaluate(async node => {
  // The picture's button fades in (0.12 s): look at it once it has.
  await Promise.allSettled(node.getAnimations().filter(item => item instanceof CSSTransition).map(item => item.finished));
  const icon = node.querySelector(".message-copy-feedback");
  const drawn = icon ? getComputedStyle(icon) : getComputedStyle(node, "::after");
  return {
    tickShown: drawn.display !== "none" && drawn.content !== "none",
    tickColor: icon ? drawn.color : drawn.borderBottomColor,
    pop: drawn.animationName,
    oldFaceHidden: icon ? getComputedStyle(node.querySelector(".message-copy-icon")).display === "none" : getComputedStyle(node).color === "rgba(0, 0, 0, 0)",
    visible: getComputedStyle(node).opacity === "1",
    shake: getComputedStyle(node).animationName
  };
});

for (const viewport of [{ width: 1300, height: 850 }, { width: 412, height: 800 }]) {
  test(`SC-59 at ${viewport.width}px: every copy button shows a green tick for about a second, then goes back, and nothing moves`, async t => {
    const { page, errors } = await openApp(t, { viewport });
    for (const [name, selector] of BUTTONS) {
      const button = page.locator(`#messageList ${selector}`).first();
      const face = await button.evaluate(node => [node.getAttribute("aria-label"), node.title, node.textContent]);
      if (name === "Copy batch") { // the first copy also writes "Sent <day>" beside it (SC-34); measure the next one
        await clickAndRecord(button);
        await page.waitForFunction(() => document.querySelector(".batch-state")?.textContent.startsWith("Sent") && window.__states.length === 2);
      }
      const before = await box(button);
      await clickAndRecord(button);
      await page.waitForFunction(() => window.__states[0]?.state === "copied");
      const shown = await look(button);
      assert.deepEqual(shown, { tickShown: true, tickColor: GREEN, pop: shown.pop, oldFaceHidden: true, visible: true, shake: "none" }, name);
      assert.match(shown.pop, /^copy-pop/, `${name}: the tick pops`);
      assert.deepEqual(await box(button), before, `${name}: nothing moves`);
      await page.waitForFunction(() => window.__states.length === 2);
      const [on, off] = await page.evaluate(() => window.__states);
      assert.equal(off.state, "", `${name}: back to normal`);
      assert.ok(off.at - on.at >= 900 && off.at - on.at < 2000, `${name}: about a second (${Math.round(off.at - on.at)} ms)`);
      assert.deepEqual(await button.evaluate(node => [node.getAttribute("aria-label"), node.title, node.textContent]), face, `${name}: its label is back`);
    }
    assert.deepEqual(errors, []);
  });
}

test("SC-59: a failed copy shakes the button once, shows no tick, and shows the error toast", async t => {
  const { page, errors } = await openApp(t);
  await page.evaluate(() => { window.__copyFails = true; });
  for (const [name, selector, toast] of BUTTONS) {
    const button = page.locator(`#messageList ${selector}`).first();
    await clickAndRecord(button);
    await page.waitForFunction(() => window.__states[0]?.state === "copy-failed");
    const shown = await look(button);
    assert.equal(shown.shake, "copy-shake", name);
    assert.equal(await button.evaluate(node => getComputedStyle(node).animationIterationCount), "1", `${name}: once`);
    assert.equal(shown.oldFaceHidden, false, `${name}: keeps its icon`);
    await page.waitForFunction(text => document.querySelector(".toast")?.textContent.includes(text), toast);
    await page.waitForFunction(() => window.__states.length === 2);
  }
  assert.deepEqual(errors, []);
});

test("SC-59: clicking again during the tick keeps it for a full second and the label still comes back", async t => {
  const { page } = await openApp(t);
  const button = page.locator("#messageList .text-message .message-copy-trigger").first();
  await button.evaluate(node => node.click());
  await page.waitForSelector("#messageList .message-copy-trigger.copied");
  assert.equal(await button.getAttribute("aria-label"), "Message copied");
  await page.waitForTimeout(600);
  await button.evaluate(node => node.click());
  await page.waitForTimeout(600);
  assert.equal(await button.evaluate(node => node.classList.contains("copied")), true, "the first click's timer does not end the second tick");
  await page.waitForFunction(() => !document.querySelector("#messageList .message-copy-trigger.copied"));
  assert.equal(await button.getAttribute("aria-label"), "Copy message");
  assert.equal(await button.getAttribute("title"), "Copy message");
});

test("SC-59: the Copy of the selection bar and of a section divider answer too", async t => {
  const { page, errors } = await openApp(t);
  await page.locator('#messageList .message-text:text-is("plain words")').click({ modifiers: ["Control"] });
  await page.waitForSelector("#copySelectedButton", { state: "visible" });
  await page.click("#copySelectedButton");
  await page.waitForSelector("#copySelectedButton.copied");
  assert.equal((await look(page.locator("#copySelectedButton"))).tickShown, true);
  await page.waitForSelector("#copySelectedButton:not(.copied)");
  await page.click("#cancelSelectionButton");

  await page.locator('#messageList .message-text:text-is("plain words")').click({ button: "right" });
  await page.click('#messageContextMenu [data-action="section"]');
  const section = page.locator('#messageList [data-section-action="copy"]').first();
  await section.click();
  await page.waitForSelector("#messageList .section-copy.copied");
  assert.equal((await look(section)).tickShown, true);
  await page.waitForSelector("#messageList .section-copy:not(.copied)");
  assert.deepEqual(errors, []);
});

test("SC-59: with reduce motion on, the tick comes without the pop and a failed copy does not shake", async t => {
  const { page } = await openApp(t, { reducedMotion: "reduce" });
  for (const [name, selector] of BUTTONS) {
    const button = page.locator(`#messageList ${selector}`).first();
    await clickAndRecord(button);
    await page.waitForFunction(() => window.__states[0]?.state === "copied");
    const shown = await look(button);
    assert.equal(shown.tickShown, true, name);
    assert.equal(shown.pop, "none", `${name}: no pop`);
  }
  await page.evaluate(() => { window.__copyFails = true; });
  const button = page.locator("#messageList .text-message .message-copy-trigger").first();
  await clickAndRecord(button);
  await page.waitForFunction(() => document.querySelector("#messageList .copy-failed"));
  assert.equal((await look(button)).shake, "none");
});
