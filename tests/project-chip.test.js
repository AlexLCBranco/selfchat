const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request, makeBacklogChat } = require("./helpers");

// SC-31: each numbered batch item can carry one project chip, set with one tap from a short row of
// projects (the last one used first; the list is editable in Settings). "Copy batch" starts the
// item's line with it ("3. [Gauntlet] ..."); no chip, no prefix.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t) {
  const root = tempDir("project");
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
const chip = text => `${bubble(text)} > .message-foot > [data-project-chip]`;

async function choices(page) {
  return page.$$eval("#projectPicker:not([hidden]) [data-project-choice]", buttons => buttons.map(button => button.textContent));
}

async function pick(page, text, project) {
  await page.click(chip(text));
  await page.waitForSelector("#projectPicker:not([hidden])");
  await page.click(`#projectPicker [data-project-choice="${project}"]`);
  await page.waitForSelector("#projectPicker", { state: "hidden" });
  if (project) await page.waitForSelector(`${chip(text)}.set:text-is("${project}")`);
  else await page.waitForSelector(`${chip(text)}:not(.set)`, { state: "attached" });
}

async function copyBatch(page) {
  await page.locator("#messageList .batch-divider").first().locator("[data-batch-copy]").click();
  return page.evaluate(() => window.__copied.at(-1));
}

test("SC-31: set, change and clear a project chip; Copy batch starts each line with it; reload keeps it", async t => {
  const { page, errors, server } = await openApp(t);
  await sendText(page, "before the batch");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "one");
  await sendText(page, "two");
  await sendText(page, "three");

  // Only numbered items offer a chip; an unnumbered message has none.
  assert.equal(await page.isHidden(chip("before the batch")), true);
  assert.equal(await page.isHidden(chip("one")), false);
  assert.equal(await page.textContent(chip("one")), "+ Project");

  // One tap opens the row of projects (the owner's list, nothing used yet); one tap sets it.
  await page.click(chip("one"));
  assert.deepEqual(await choices(page), ["BetTracker", "BacklogKit", "FootyKit", "CalendarKit", "Gauntlet", "StatMuse Builder", "SelfChat", "RotationKit", "other"]);
  await page.click('#projectPicker [data-project-choice="Gauntlet"]');
  await page.waitForSelector(`${chip("one")}.set:text-is("Gauntlet")`);

  // The last project used is offered first.
  await page.click(chip("two"));
  assert.equal((await choices(page))[0], "Gauntlet");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#projectPicker", { state: "hidden" });
  await pick(page, "two", "FootyKit");
  await pick(page, "three", "SelfChat");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [Gauntlet] one\n2. [FootyKit] two\n3. [SelfChat] three");

  // Change one, clear another ("No project" shows only when a chip is set).
  await pick(page, "one", "CalendarKit");
  await page.click(chip("two"));
  assert.equal(await page.isVisible('#projectPicker [data-project-choice=""]'), true);
  await page.click('#projectPicker [data-project-choice=""]');
  await page.waitForSelector(`${chip("two")}:not(.set)`, { state: "attached" });
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [CalendarKit] one\n2. two\n3. [SelfChat] three");

  // Stored on the message itself.
  const exported = (await request(server, "GET", "/api/export")).json.messages;
  assert.equal(exported.find(message => message.text === "one").project, "CalendarKit");
  assert.equal(exported.find(message => message.text === "two").project, undefined);

  await page.reload();
  await openNba(page);
  await page.waitForSelector(`${chip("one")}.set:text-is("CalendarKit")`);
  assert.equal(await page.textContent(chip("three")), "SelfChat");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [CalendarKit] one\n2. two\n3. [SelfChat] three");
  assert.deepEqual(errors, []);
});

test("SC-31: the message menu sets a project, a reply's chip joins its item's line, the list is editable in Settings", async t => {
  const { page, errors } = await openApp(t);
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "alpha");
  await page.click(bubble("alpha"), { button: "right" });
  await page.click('#messageContextMenu [data-action="reply"]');
  await sendText(page, "alpha follow-up");

  // From the message menu: "Set project" opens the same row.
  await page.click(bubble("alpha"), { button: "right" });
  assert.equal(await page.textContent('#messageContextMenu [data-action="project"]'), "Set project");
  await page.click('#messageContextMenu [data-action="project"]');
  await page.waitForSelector("#projectPicker:not([hidden])");
  await page.click('#projectPicker [data-project-choice="BetTracker"]');
  await page.waitForSelector(`${chip("alpha")}.set:text-is("BetTracker")`);
  await pick(page, "alpha follow-up", "RotationKit");
  assert.equal(await copyBatch(page), "new feature backlog batch\n\n1. [BetTracker] [RotationKit] alpha alpha follow-up");

  // Settings → Backlog projects: the owner's own list; the last used still comes first, and a
  // project already used stays offered.
  await page.click("#settingsButton");
  await page.click("#projectsButton");
  await page.waitForSelector("#projectsDialog[open]");
  assert.match(await page.inputValue("#projectsInput"), /^BetTracker\nBacklogKit\n/);
  await page.fill("#projectsInput", "Zeta\nEta, Zeta\n  Theta  ");
  await page.click('#projectsForm button[type="submit"]');
  await page.waitForSelector("#projectsDialog", { state: "hidden" });
  await page.click(chip("alpha"));
  assert.deepEqual(await choices(page), ["RotationKit", "Zeta", "Eta", "Theta", "BetTracker", "No project"]);
  await page.click('#projectPicker [data-project-choice="Theta"]');
  await page.waitForSelector(`${chip("alpha")}.set:text-is("Theta")`);

  // "Edit list…" in the row opens the same editor; "Default list" puts the owner's projects back.
  await page.click(chip("alpha"));
  await page.click("#projectPicker [data-project-edit]");
  await page.waitForSelector("#projectsDialog[open]");
  await page.click("#resetProjectsButton");
  await page.click('#projectsForm button[type="submit"]');
  await page.click(chip("alpha"));
  assert.deepEqual((await choices(page)).slice(0, 3), ["Theta", "BetTracker", "BacklogKit"]);
  // Escape closes the row and returns to the chip; nothing changes.
  await page.keyboard.press("Escape");
  await page.waitForSelector("#projectPicker", { state: "hidden" });
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute("data-project-chip")), true);
  assert.equal(await page.textContent(chip("alpha")), "Theta");
  assert.deepEqual(errors, []);
});
