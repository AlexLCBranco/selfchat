const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-32: next to the project chip, each numbered batch item has a kind chip. Build is the start
// value and is not shown; one tap moves it on: Idea, Question, then back to Build. "Copy batch"
// writes the kind after the project ("7. [Gauntlet] [question] ..."); Build writes nothing.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("kind");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 } });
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
  await openNba(page, server.url);
  return { page, errors, server };
}

async function openNba(page, url) {
  if (url) await page.goto(url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
  await makeBacklogChat(page, "NBA");
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

const bubble = text => `#messageList .message:has(.message-text:text-is("${text}"))`;
const kindChip = text => `${bubble(text)} > .message-foot > [data-kind-chip]`;
const projectChip = text => `${bubble(text)} > .message-foot > [data-project-chip]`;

async function tapKind(page, text, expected) {
  await page.click(kindChip(text));
  if (expected === "Build") await page.waitForSelector(`${kindChip(text)}:not(.set)`, { state: "attached" });
  else await page.waitForSelector(`${kindChip(text)}.set:text-is("${expected}")`);
}

async function copyBatch(page) {
  await page.locator("#messageList .batch-divider").first().locator("[data-batch-copy]").click();
  return page.evaluate(() => window.__copied.at(-1));
}

test("SC-32: one tap moves a kind chip Build → Idea → Question → Build; Copy batch writes it after the project; reload keeps it", async t => {
  const { page, errors, server } = await openApp(t);
  await sendText(page, "before the batch");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "one");
  await sendText(page, "two");
  await sendText(page, "three");

  // Only numbered items have a kind chip; Build is not shown (an empty "+ Kind" appears on hover).
  assert.equal(await page.isHidden(kindChip("before the batch")), true);
  assert.equal(await page.textContent(kindChip("one")), "+ Kind");
  assert.equal(await page.$eval(kindChip("one"), chip => getComputedStyle(chip).opacity), "0", "Build is not shown at rest");
  await page.hover(bubble("one"));
  assert.equal(await page.$eval(kindChip("one"), chip => getComputedStyle(chip).opacity), "1", "the empty chip shows on hover");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. one\n2. two\n3. three", "Build writes nothing");

  // Each kind, one tap at a time, and back to Build.
  await tapKind(page, "one", "Idea");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [idea] one\n2. two\n3. three");
  await tapKind(page, "one", "Question");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [question] one\n2. two\n3. three");
  await tapKind(page, "one", "Build");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. one\n2. two\n3. three");

  // Next to the project chip, on the same line: the kind comes after the project.
  await tapKind(page, "two", "Idea");
  await tapKind(page, "three", "Idea");
  await tapKind(page, "three", "Question");
  await page.click(projectChip("three"));
  await page.click('#projectPicker [data-project-choice="Gauntlet"]');
  await page.waitForSelector(`${projectChip("three")}.set:text-is("Gauntlet")`);
  const [project, kind] = await Promise.all([page.$eval(projectChip("three"), el => el.getBoundingClientRect().toJSON()), page.$eval(kindChip("three"), el => el.getBoundingClientRect().toJSON())]);
  assert.ok(Math.abs(project.top - kind.top) < 2 && kind.left > project.right, "the kind chip sits right after the project chip");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. one\n2. [idea] two\n3. [Gauntlet] [question] three");

  // Stored on the message itself; Build leaves no field.
  const exported = (await request(server, "GET", "/api/export")).json.messages;
  assert.equal(exported.find(message => message.text === "one").kind, undefined);
  assert.equal(exported.find(message => message.text === "two").kind, "idea");
  assert.equal(exported.find(message => message.text === "three").kind, "question");

  await page.reload();
  await openNba(page);
  await page.waitForSelector(`${kindChip("three")}.set:text-is("Question")`);
  assert.equal(await page.textContent(kindChip("two")), "Idea");
  assert.equal(await page.isHidden(kindChip("one")), false);
  assert.equal(await page.$eval(kindChip("one"), chip => chip.classList.contains("set")), false);
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. one\n2. [idea] two\n3. [Gauntlet] [question] three");
  assert.deepEqual(errors, []);
});

test("SC-32: the keyboard moves the kind, quick taps are each saved in turn, a reply's kind joins its item's line", async t => {
  const { page, errors, server } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "alpha");
  await page.click(bubble("alpha"), { button: "right" });
  await page.click('#messageContextMenu [data-action="reply"]');
  await sendText(page, "alpha follow-up");

  // Keyboard: the chip is a button; Enter moves it on and the focus stays on it.
  await page.focus(kindChip("alpha"));
  await page.keyboard.press("Enter");
  await page.waitForSelector(`${kindChip("alpha")}.set:text-is("Idea")`);
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute("data-kind-chip")), true);

  // Two quick taps on the reply: both are saved, one after the other.
  await page.click(kindChip("alpha follow-up"));
  await page.click(kindChip("alpha follow-up"));
  await page.waitForSelector(`${kindChip("alpha follow-up")}.set:text-is("Question")`);
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [idea] [question] alpha alpha follow-up");
  const exported = (await request(server, "GET", "/api/export")).json.messages;
  assert.equal(exported.find(message => message.text === "alpha follow-up").kind, "question");

  // A read-only view (All Messages) shows a set kind as a label, not a button.
  await page.click("[data-global-view-open]");
  await page.waitForSelector('#messageList span.kind-chip.set:text-is("Question")');
  assert.equal(await page.locator("#messageList [data-kind-chip]").count(), 0);
  assert.deepEqual(errors, []);
});
