const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-18 (named timeline sections) and SC-25 (shortcut list and bindings).

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function app(t, viewport = { width: 1300, height: 850 }) {
  const root = tempDir("sections");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const errors = [];
  const newPage = async () => {
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
    await page.goto(server.url);
    await page.waitForSelector("#storageScreen", { state: "hidden" });
    return page;
  };
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  return { server, newPage, errors, state: async () => (await request(server, "GET", "/api/state")).json.state };
}

async function openChat(page, name) {
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("${name}")`);
  await page.waitForSelector(`#activeChatName:text-is("${name}")`);
}

async function send(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

// The timeline as the user sees it: message texts, and dividers as [name] ([] when unnamed).
function timeline(page, list = "#messageList") {
  return page.evaluate(selector => [...document.querySelector(selector).children]
    .filter(node => node.matches("[data-message-id], .section-divider"))
    .map(node => node.matches(".section-divider")
      ? `[${node.classList.contains("unnamed") ? "" : node.querySelector(".section-name")?.textContent || ""}]`
      : node.querySelector(".message-text").textContent), list);
}

// Windows hands clipboard text back with CRLF line ends.
const clipboard = async page => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");

async function messageMenu(page, text, action) {
  await page.click(`#messageList article:has(.message-text:text-is("${text}"))`, { button: "right" });
  await page.click(`#messageContextMenu [data-action="${action}"]`);
}

async function waitForToast(page, text) {
  await page.waitForSelector(`#toast.show:has-text("${text}")`);
}

test("section dividers: add at end or above a message, copy everything below, rename, delete, persist", async t => {
  const h = await app(t);
  const page = await h.newPage();
  await openChat(page, "NBA");
  for (const text of ["a", "b", "c"]) await send(page, text);

  // At the end: one click from Chat options, no name asked.
  await page.click("#chatMenuButton");
  await page.click("#addSectionButton");
  await waitForToast(page, "Section divider added");
  assert.deepEqual(await timeline(page), ["a", "b", "c", "[]"]);
  assert.equal(await page.isVisible("#chatOptionsDialog"), false);

  // Nothing below it yet; the composer still works and new messages land below it.
  await page.click('.section-divider [data-section-action="copy"]');
  await waitForToast(page, "Nothing below this divider yet");
  await send(page, "d");
  await send(page, "e");
  assert.deepEqual(await timeline(page), ["a", "b", "c", "[]", "d", "e"]);
  await page.click('.section-divider [data-section-action="copy"]');
  await waitForToast(page, "2 messages copied");
  assert.equal(await clipboard(page), "d\n\ne");

  // Above an existing message.
  await messageMenu(page, "b", "section");
  await waitForToast(page, "Section divider added");
  assert.deepEqual(await timeline(page), ["a", "[]", "b", "c", "[]", "d", "e"]);
  // Copy stops at the next divider.
  await page.locator('.section-divider [data-section-action="copy"]').first().click();
  await waitForToast(page, "2 messages copied");
  assert.equal(await clipboard(page), "b\n\nc");

  // Rename: click the divider, type, Enter. Cancel and Escape change nothing.
  await page.locator(".section-divider").first().hover();
  await page.locator('.section-divider [data-section-action="rename"]').first().click();
  await page.waitForSelector("#sectionDialog[open]");
  await page.fill("#sectionNameInput", "nope");
  await page.click("#cancelSectionButton");
  assert.deepEqual(await timeline(page), ["a", "[]", "b", "c", "[]", "d", "e"]);
  await page.locator('.section-divider [data-section-action="rename"]').first().click();
  await page.fill("#sectionNameInput", "Sent to work");
  await page.press("#sectionNameInput", "Enter");
  await page.waitForSelector("#sectionDialog", { state: "hidden" });
  assert.deepEqual(await timeline(page), ["a", "[Sent to work]", "b", "c", "[]", "d", "e"]);

  // One date separator, as before.
  assert.equal(await page.locator("#messageList .day-divider").count(), 1);

  // A second tab shows the same dividers; the split view and a reload do too.
  const second = await h.newPage();
  await openChat(second, "NBA");
  assert.deepEqual(await timeline(second), ["a", "[Sent to work]", "b", "c", "[]", "d", "e"]);
  await openChat(second, "Soccer");
  await second.click("#splitViewButton");
  await second.selectOption("#splitChatSelect", { label: "NBA" });
  await second.waitForSelector("#splitMessageList .section-divider");
  assert.deepEqual(await timeline(second, "#splitMessageList"), ["a", "[Sent to work]", "b", "c", "[]", "d", "e"]);
  assert.equal(await second.locator("#splitMessageList .section-divider button").count(), 0, "the companion chat is read-only");
  await second.close();

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await openChat(page, "NBA");
  assert.deepEqual(await timeline(page), ["a", "[Sent to work]", "b", "c", "[]", "d", "e"]);

  // Deleting the message a divider was created above moves nothing else.
  await messageMenu(page, "b", "delete");
  await page.waitForSelector('#messageList .message-text:text-is("b")', { state: "detached" });
  assert.deepEqual(await timeline(page), ["a", "[Sent to work]", "c", "[]", "d", "e"]);

  // Delete a divider, undo, delete again.
  const deleteLast = async () => {
    await page.locator(".section-divider").last().hover();
    await page.locator('.section-divider [data-section-action="delete"]').last().click();
    await waitForToast(page, "Section divider deleted");
  };
  await deleteLast();
  assert.deepEqual(await timeline(page), ["a", "[Sent to work]", "c", "d", "e"]);
  await page.click('#toast button:text-is("Undo")');
  await page.waitForFunction(() => document.querySelectorAll("#messageList .section-divider").length === 2);
  assert.deepEqual(await timeline(page), ["a", "[Sent to work]", "c", "[]", "d", "e"]);
  await deleteLast();

  // On disk: the dividers live on the chat; no message was changed by any of this.
  const state = await h.state();
  const nba = state.chats.find(chat => chat.id === "nba");
  assert.deepEqual(nba.sections.map(section => section.name), ["Sent to work"]);
  assert.deepEqual(state.messages.filter(message => message.chatId === "nba").map(message => [message.text, message.editedAt]).sort(), [["a", null], ["c", null], ["d", null], ["e", null]]);
  assert.equal(state.messages.some(message => message.type === "section"), false);
  // Backups carry the dividers.
  const exported = await request(h.server, "GET", "/api/export");
  assert.deepEqual(exported.json.chats.find(chat => chat.id === "nba").sections.map(section => section.name), ["Sent to work"]);

  // All Messages stays a plain chronological view, and offers no "Add section above".
  await page.click("[data-global-view-open]");
  await page.waitForSelector('#activeChatName:text-is("All Messages")');
  assert.equal(await page.locator("#messageList .section-divider").count(), 0);
  await page.click('#messageList article:has(.message-text:text-is("a"))', { button: "right" });
  assert.equal(await page.isVisible('#messageContextMenu [data-action="section"]'), false);
  await page.keyboard.press("Escape");

  // A divider in an empty chat is visible, and the first message lands below it.
  await openChat(page, "Soccer");
  await page.click("#chatMenuButton");
  await page.click("#addSectionButton");
  await page.waitForSelector("#messageList .section-divider");
  assert.equal(await page.isVisible("#emptyState"), false);
  await send(page, "kickoff");
  assert.deepEqual(await timeline(page), ["[]", "kickoff"]);
  assert.deepEqual(h.errors, []);
});

test("section dividers fit a narrow window and never start a drag selection", async t => {
  const h = await app(t, { width: 360, height: 800 });
  const page = await h.newPage();
  await send(page, "one");
  await page.click("#chatMenuButton");
  await page.click("#addSectionButton");
  await page.waitForSelector("#messageList .section-divider");
  await page.locator('.section-divider [data-section-action="rename"]').click({ force: true });
  await page.fill("#sectionNameInput", "A section name that is as long as the sixty characters allowed");
  await page.press("#sectionNameInput", "Enter");
  await page.waitForSelector("#sectionDialog", { state: "hidden" });
  const boxes = await page.evaluate(() => {
    const stage = document.querySelector("#messageStage").getBoundingClientRect();
    return [...document.querySelectorAll(".section-divider, .section-divider button")].map(node => {
      const r = node.getBoundingClientRect();
      return { inside: r.left >= stage.left - 0.5 && r.right <= stage.right + 0.5, width: r.width };
    });
  });
  assert.ok(boxes.length === 4 && boxes.every(box => box.inside && box.width > 0), JSON.stringify(boxes));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  // Dragging across a divider does not start the selection rectangle.
  const divider = await page.locator(".section-divider").boundingBox();
  await page.mouse.move(divider.x + 4, divider.y + divider.height / 2);
  await page.mouse.down();
  await page.mouse.move(divider.x + 120, divider.y + 60, { steps: 4 });
  assert.equal(await page.evaluate(() => document.body.classList.contains("marquee-selecting")), false);
  await page.mouse.up();
  assert.deepEqual(h.errors, []);
});

test("the shortcut list opens from Settings and with ?, and every shortcut in it works", async t => {
  const h = await app(t);
  const page = await h.newPage();
  await openChat(page, "NBA");
  await send(page, "first");

  // From Settings.
  await page.click("#settingsButton");
  await page.click("#shortcutsButton");
  await page.waitForSelector("#shortcutsDialog[open]");
  assert.equal(await page.isVisible("#settingsDialog"), false);
  const listed = await page.$$eval("#shortcutList dt", nodes => nodes.map(node => node.textContent.replace(/\s+/g, " ").trim()));
  assert.deepEqual(listed, ["Enter", "Shift + Enter", "↑ in an empty message box", "Ctrl + Enter", "Ctrl + K", "Ctrl + F", "Ctrl + [ or ]", "Alt + 1–9", "Alt + P", "Esc", "?"]);
  assert.equal(listed.some(text => /Ctrl \+ 1|Ctrl \+ Alt/.test(text)), false, "bindings Chrome keeps for itself are not listed");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#shortcutsDialog", { state: "hidden" });

  // "?" opens it only when not typing.
  await page.fill("#messageInput", "");
  await page.type("#messageInput", "why?");
  assert.equal(await page.isVisible("#shortcutsDialog"), false);
  assert.equal(await page.inputValue("#messageInput"), "why?");
  await page.fill("#messageInput", "");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("?");
  await page.waitForSelector("#shortcutsDialog[open]");
  await page.click("#closeShortcutsButton");

  // Shift+Enter: new line. Enter: send.
  await page.click("#messageInput");
  await page.keyboard.type("line one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("line two");
  assert.equal(await page.inputValue("#messageInput"), "line one\nline two");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList .message-text")].some(node => node.textContent === "line one\nline two"));
  assert.equal(await page.inputValue("#messageInput"), "");

  // Up in an empty box edits the last message; Ctrl+Enter saves; Esc cancels.
  await page.keyboard.press("ArrowUp");
  await page.waitForSelector(".inline-message-edit textarea:focus");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".inline-message-edit", { state: "detached" });
  await page.click("#messageInput");
  await page.keyboard.press("ArrowUp");
  await page.waitForSelector(".inline-message-edit textarea:focus");
  await page.fill(".inline-message-edit textarea", "edited by keyboard");
  await page.keyboard.press("Control+Enter");
  await page.waitForSelector('#messageList .message-text:text-is("edited by keyboard")');

  // Ctrl+F opens search in this chat; Esc closes it.
  await page.keyboard.press("Control+f");
  await page.waitForSelector("#messageSearchPanel:not([hidden])");
  assert.equal(await page.evaluate(() => document.activeElement.id), "messageSearchInput");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#messageSearchPanel", { state: "hidden" });

  // Ctrl+K focuses the chat filter.
  await page.keyboard.press("Control+k");
  assert.equal(await page.evaluate(() => document.activeElement.id), "chatFilterInput");
  await page.keyboard.press("Escape");

  // Alt+1–9 opens the chat at that position; Ctrl+[ and ] step through the list.
  const names = await page.$$eval("[data-chat-open-id] .chat-row-name", nodes => nodes.map(node => node.textContent));
  assert.ok(names.length >= 3);
  await page.keyboard.press("Alt+3");
  await page.waitForSelector(`#activeChatName:text-is("${names[2]}")`);
  await page.keyboard.press("Alt+1");
  await page.waitForSelector(`#activeChatName:text-is("${names[0]}")`);
  await page.keyboard.press("Control+]");
  await page.waitForSelector(`#activeChatName:text-is("${names[1]}")`);
  await page.keyboard.press("Control+[");
  await page.waitForSelector(`#activeChatName:text-is("${names[0]}")`);

  // Alt+P pins and unpins the open chat; the old Ctrl+Alt+Shift+P does nothing.
  const openId = async () => (await page.getAttribute(".chat-row.active", "data-chat-id"));
  const pinned = async id => Boolean((await h.state()).chats.find(chat => chat.id === id).pinnedAt);
  const id = await openId();
  await page.keyboard.press("Alt+p");
  await page.waitForSelector(".chat-row.active .chat-row-pin");
  assert.equal(await pinned(id), true);
  assert.match(await page.getAttribute("#pinChatButton", "title"), /Alt\+P/);
  await page.keyboard.press("Control+Alt+Shift+P");
  await page.waitForTimeout(300);
  assert.equal(await pinned(id), true, "the old binding is gone");
  await page.keyboard.press("Alt+p");
  await page.waitForSelector(".chat-row.active .chat-row-pin", { state: "detached" });
  assert.equal(await pinned(id), false);

  // The hint under the composer names only working bindings.
  const hint = await page.textContent("#keyboardHint");
  assert.match(hint, /Alt\+1–9/);
  assert.doesNotMatch(hint, /Ctrl\+1/);
  assert.deepEqual(h.errors, []);
});

test("the shortcut list fits a 360px window", async t => {
  const h = await app(t, { width: 360, height: 700 });
  const page = await h.newPage();
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("?");
  await page.waitForSelector("#shortcutsDialog[open]");
  const fit = await page.evaluate(() => {
    const dialog = document.querySelector("#shortcutsDialog");
    const r = dialog.getBoundingClientRect();
    return { left: r.left, right: r.right, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: dialog.scrollWidth, client: dialog.clientWidth };
  });
  assert.ok(fit.left >= 0 && fit.right <= fit.vw && fit.bottom <= fit.vh && fit.scroll <= fit.client + 1, JSON.stringify(fit));
  await page.locator("#closeShortcutsButton").scrollIntoViewIfNeeded();
  await page.click("#closeShortcutsButton");
  assert.deepEqual(h.errors, []);
});
