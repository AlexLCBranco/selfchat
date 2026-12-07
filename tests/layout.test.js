const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");
const { PNG } = require("./fixtures");

// SC-24: the layout adapts to any window size. Nothing may scroll sideways or be cut off from 360px up.
const WIDTHS = [360, 500, 700, 900, 1100, 1400, 1920];
const NARROW_BELOW = 700;
const SPLIT_FROM = 1000;
const HEIGHT = 800;

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function app(t, width = 1400) {
  const root = tempDir("layout");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width, height: HEIGHT } });
  const errors = [];
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  return { page, errors };
}

async function send(page, text) {
  const before = await page.locator("#messageList .message").count();
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(count => document.querySelectorAll("#messageList .message").length > count, before);
}

async function resize(page, width) {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

// Returns a list of problems: sideways page scroll, controls outside the window, content wider than its box.
function problems(page, { inside = [], fits = [], within = [] } = {}) {
  return page.evaluate(({ inside, fits, within }) => {
    const out = [];
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const shown = element => element.checkVisibility({ visibilityProperty: true }) && element.getBoundingClientRect().width > 0;
    const name = element => element.id ? `#${element.id}` : `${element.tagName.toLowerCase()}.${[...element.classList].join(".")}`;
    if (document.documentElement.scrollWidth > vw) out.push(`page is ${document.documentElement.scrollWidth}px wide in a ${vw}px window`);
    if (document.body.getBoundingClientRect().width > vw + 0.5) out.push(`body is ${document.body.getBoundingClientRect().width}px wide in a ${vw}px window`);
    for (const selector of inside) {
      const elements = [...document.querySelectorAll(selector)].filter(shown);
      if (!elements.length) out.push(`${selector} is not visible`);
      for (const element of elements) {
        const r = element.getBoundingClientRect();
        if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) out.push(`${name(element)} is outside the window (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} in ${vw}x${vh})`);
      }
    }
    for (const selector of fits) {
      for (const element of [...document.querySelectorAll(selector)].filter(shown)) {
        if (element.scrollWidth > element.clientWidth + 1) out.push(`${name(element)} content is ${element.scrollWidth}px in a ${element.clientWidth}px box`);
      }
    }
    for (const [selector, boxSelector] of within) {
      for (const element of [...document.querySelectorAll(selector)].filter(shown)) {
        const box = element.closest(boxSelector).getBoundingClientRect();
        const r = element.getBoundingClientRect();
        if (r.left < box.left - 0.5 || r.right > box.right + 0.5) out.push(`${name(element)} (${Math.round(r.left)} to ${Math.round(r.right)}) sticks out of ${boxSelector} (${Math.round(box.left)} to ${Math.round(box.right)})`);
      }
    }
    return out;
  }, { inside, fits, within });
}

const CONVERSATION = {
  inside: [".conversation-header", ".conversation-header .icon-button", "#activeChatName", "#composer", "#messageInput", "#sendButton", "#imageButton", "#stickerButton"],
  fits: [".app", ".conversation", ".conversation-header", ".message-stage", "#composer"],
  within: [["#messageList .message", ".message-stage"], ["#messageList .message-code-block", ".message"], ["#messageList .file-card", ".message"]]
};
const SIDEBAR = {
  inside: [".sidebar-header", "#newChatButton", "#settingsButton", "#chatFilterInput", ".chat-row-main", ".sidebar-foot", ".app-version"],
  fits: [".sidebar", ".chat-list", ".data-status-panel"]
};

async function seed(page) {
  await page.click('[data-chat-open-id] .chat-row-name:text-is("NBA")');
  await send(page, "short");
  await send(page, "a long line that has to wrap inside its bubble instead of pushing the conversation wider than the window ".repeat(4));
  await send(page, "```js\nconst value = someFunction(withAVeryLongArgumentName, anotherVeryLongArgumentName, yetAnotherVeryLongArgumentName);\n```");
  await send(page, `https://example.com/${"averylongpathsegmentwithoutanybreaks".repeat(6)}`);
  await page.setInputFiles("#imageInput", { name: "a-file-with-a-really-long-name-that-should-be-shortened.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList .file-card");
}

async function contextAction(page, text, action) {
  await page.click(`#messageList article:has(.message-text:text-is("${text}"))`, { button: "right" });
  await page.click(`#messageContextMenu [data-action="${action}"]`);
}

test("no sideways scroll or clipped controls at any window width", async t => {
  const { page, errors } = await app(t);
  await seed(page);
  await contextAction(page, "short", "pin");
  await page.waitForSelector("#pinnedMessageBanner:not([hidden])");

  for (const width of WIDTHS) {
    await resize(page, width);
    const narrow = width < NARROW_BELOW;
    const label = `at ${width}px`;

    // The conversation is always usable.
    assert.deepEqual(await problems(page, CONVERSATION), [], `conversation ${label}`);
    assert.deepEqual(await problems(page, { inside: ["#pinnedMessageBanner", "#pinnedMessageBanner button"], fits: ["#pinnedMessageBanner"] }), [], `pinned banner ${label}`);
    assert.equal(await page.isVisible("#backToChatsButton"), narrow, `back arrow ${label}`);
    assert.equal(await page.isVisible(".sidebar"), !narrow, `chat list beside the conversation ${label}`);
    if (!narrow) assert.deepEqual(await problems(page, SIDEBAR), [], `sidebar ${label}`);

    // Message search bar.
    await page.click("#messageSearchButton");
    await page.fill("#messageSearchInput", "short");
    assert.deepEqual(await problems(page, { inside: ["#messageSearchPanel", "#messageSearchPanel input", "#messageSearchPanel select", "#messageSearchPanel button"], fits: ["#messageSearchPanel", ".conversation"] }), [], `search bar ${label}`);
    assert.deepEqual(await problems(page, CONVERSATION), [], `conversation with search open ${label}`);
    await page.click("#closeMessageSearch");

    // Selection bar.
    await contextAction(page, "short", "select");
    assert.deepEqual(await problems(page, { inside: ["#selectionBar", "#selectionBar button"], fits: ["#selectionBar", ".conversation"] }), [], `selection bar ${label}`);
    await page.click("#cancelSelectionButton");

    // Inline edit.
    await contextAction(page, "short", "edit");
    await page.waitForSelector(".inline-message-edit textarea");
    assert.deepEqual(await problems(page, { inside: [".inline-message-edit textarea", ".inline-message-edit button"], within: [["#messageList .message", ".message-stage"]], fits: [".message-stage"] }), [], `inline edit ${label}`);
    await page.press(".inline-message-edit textarea", "Escape");

    // A dialog.
    await page.click("#chatMenuButton");
    assert.deepEqual(await problems(page, { inside: ["#chatOptionsDialog", "#chatOptionsDialog button"], fits: ["#chatOptionsDialog"] }), [], `chat options ${label}`);
    await page.click("#closeOptionsButton");
  }
  assert.deepEqual(errors, []);
});

test("a narrow window shows one pane at a time with a back arrow", async t => {
  const { page, errors } = await app(t, 500);
  // The active chat is open and ready to type in, exactly as in a wide window.
  assert.equal(await page.isVisible("#composer"), true);
  assert.equal(await page.isVisible(".sidebar"), false);
  await send(page, "typed in a narrow window");

  await page.click("#backToChatsButton");
  assert.equal(await page.isVisible(".sidebar"), true);
  assert.equal(await page.isVisible(".conversation"), false);
  for (const width of [360, 500, 699]) {
    await resize(page, width);
    assert.deepEqual(await problems(page, SIDEBAR), [], `chat list at ${width}px`);
    const sidebar = await page.locator(".sidebar").boundingBox();
    assert.equal(Math.round(sidebar.width), width, `chat list is full width at ${width}px`);
  }

  await page.click('[data-chat-open-id] .chat-row-name:text-is("Soccer")');
  await page.waitForSelector('#activeChatName:text-is("Soccer")');
  assert.equal(await page.isVisible(".sidebar"), false);
  assert.equal(await page.isVisible("#composer"), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "messageInput", "ready to type after opening a chat");

  // Ctrl+K reaches the chat filter; Escape returns to the conversation.
  await page.keyboard.press("Control+k");
  assert.equal(await page.isVisible(".sidebar"), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "chatFilterInput");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible("#composer"), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "messageInput");

  // All Messages and a new chat also open the conversation pane.
  await page.click("#backToChatsButton");
  await page.click("[data-global-view-open]");
  await page.waitForSelector('#activeChatName:text-is("All Messages")');
  assert.equal(await page.isVisible(".sidebar"), false);
  assert.deepEqual(await problems(page, { inside: [".conversation-header", ".conversation-header .icon-button"], fits: [".conversation", ".message-stage"], within: [["#messageList .message", ".message-stage"]] }), [], "All Messages at 699px");
  await resize(page, 360);
  assert.deepEqual(await problems(page, { inside: [".conversation-header", ".conversation-header .icon-button"], fits: [".conversation", ".message-stage"], within: [["#messageList .message", ".message-stage"]] }), [], "All Messages at 360px");
  await page.click("#backToChatsButton");
  await page.click("#newChatButton");
  assert.deepEqual(await problems(page, { inside: ["#chatDialog", "#chatDialog button", "#chatNameInput"], fits: ["#chatDialog"] }), [], "new chat dialog at 360px");
  await page.fill("#chatNameInput", "Narrow");
  await page.click('#chatForm button[type="submit"]');
  await page.waitForSelector('#activeChatName:text-is("Narrow")');
  assert.equal(await page.isVisible("#composer"), true);

  // Widening shows both panes again, with the same chat open.
  await resize(page, 1100);
  assert.equal(await page.isVisible(".sidebar"), true);
  assert.equal(await page.isVisible("#composer"), true);
  assert.equal(await page.isVisible("#backToChatsButton"), false);
  assert.equal(await page.textContent("#activeChatName"), "Narrow");
  assert.deepEqual(errors, []);
});

test("the chat keeps its scroll position while the window is resized through every layout", async t => {
  const { page } = await app(t, 1400);
  await page.click('[data-chat-open-id] .chat-row-name:text-is("NBA")');
  for (let i = 0; i < 40; i += 1) await send(page, `line ${i}`);
  // The app scrolls to the newest message a frame after a send; let that finish before scrolling up.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.evaluate(() => { document.querySelector("#messageStage").scrollTop = 300; });
  await resize(page, 500);
  await page.click("#backToChatsButton");
  await resize(page, 1400);
  const scrollTop = await page.evaluate(() => document.querySelector("#messageStage").scrollTop);
  assert.ok(Math.abs(scrollTop - 300) < 150, `scroll position kept (was 300, now ${scrollTop})`);
});

test("split view fits when there is room and collapses to one conversation when there is not", async t => {
  const { page, errors } = await app(t, 1400);
  await seed(page);
  await page.click("#splitViewButton");
  await page.waitForSelector("#splitConversation:not([hidden])");
  const split = {
    inside: [".split-conversation-header", "#splitChatSelect", "#openSplitAsPrimaryButton", "#closeSplitViewButton", "#splitPrimaryAction"],
    fits: [".split-conversation", "#splitMessageStage"],
    within: [["#splitMessageList .message", ".message-stage"]]
  };
  for (const width of WIDTHS) {
    await resize(page, width);
    const fitsSplit = width >= SPLIT_FROM;
    assert.equal(await page.isVisible("#splitConversation"), fitsSplit, `split pane at ${width}px`);
    assert.equal(await page.isVisible("#splitViewButton"), fitsSplit, `split button at ${width}px`);
    assert.deepEqual(await problems(page, CONVERSATION), [], `conversation with split view on at ${width}px`);
    if (fitsSplit) {
      assert.deepEqual(await problems(page, split), [], `split pane at ${width}px`);
      assert.deepEqual(await problems(page, SIDEBAR), [], `sidebar with split view at ${width}px`);
      const conversation = await page.locator(".conversation").boundingBox();
      assert.ok(conversation.width >= 300, `conversation keeps ${Math.round(conversation.width)}px beside the split pane at ${width}px`);
    }
  }
  // Still split after coming back to a wide window.
  await resize(page, 1400);
  assert.equal(await page.isVisible("#splitConversation"), true);
  assert.deepEqual(errors, []);
});

test("dialogs, the sticker panel and the image viewer fit a 360px window", async t => {
  const { page, errors } = await app(t, 360);
  await send(page, "hello");
  // Chat options, then each dialog reachable from it or from Settings.
  await page.click("#chatMenuButton");
  assert.deepEqual(await problems(page, { inside: ["#chatOptionsDialog", "#chatOptionsDialog button"], fits: ["#chatOptionsDialog"] }), [], "chat options");
  await page.click("#chatNotesOptionsButton");
  await page.waitForSelector("#chatNotesDialog[open]");
  assert.deepEqual(await problems(page, { inside: ["#chatNotesDialog", "#chatNotesDialog button", "#chatNotesInput"], fits: ["#chatNotesDialog"] }), [], "chat notes");
  await page.click("#cancelChatNotesButton");
  if (await page.isVisible("#chatOptionsDialog")) await page.click("#closeOptionsButton");

  await page.click("#chatMenuButton");
  await page.click("#mediaGalleryButton");
  await page.waitForSelector("#mediaGalleryDialog[open]");
  assert.deepEqual(await problems(page, { inside: ["#mediaGalleryDialog", "#mediaGalleryDialog button"], fits: ["#mediaGalleryDialog"] }), [], "gallery");
  await page.click("#closeMediaGalleryButton");
  if (await page.isVisible("#chatOptionsDialog")) await page.click("#closeOptionsButton");

  await page.click("#stickerButton");
  assert.deepEqual(await problems(page, { inside: ["#stickerPanel", "#stickerPanel button"], fits: ["#stickerPanel", ".conversation"] }), [], "sticker panel");
  await page.click("#createStickerButton");
  assert.deepEqual(await problems(page, { inside: ["#stickerDialog", "#stickerDialog button", "#stickerNameInput"], fits: ["#stickerDialog"] }), [], "sticker dialog");
  await page.click("#cancelStickerButton");

  await page.setInputFiles("#imageInput", { name: "pixel.png", mimeType: "image/png", buffer: PNG });
  await page.press("#messageInput", "Enter");
  await page.waitForSelector("#messageList img.message-media:not([hidden])");
  assert.deepEqual(await problems(page, CONVERSATION), [], "conversation with an image");
  await page.click("#messageList img.message-media");
  await page.waitForSelector("#imageViewerDialog[open]");
  assert.deepEqual(await problems(page, { inside: ["#imageViewerDialog", "#imageViewerImage", "#closeImageViewer"], fits: ["#imageViewerDialog", ".image-viewer-stage"] }), [], "image viewer");
  await page.click("#closeImageViewer");

  await page.click("#backToChatsButton");
  await page.click("#settingsButton");
  assert.deepEqual(await problems(page, { inside: ["#settingsDialog"], fits: ["#settingsDialog"] }), [], "settings");
  await page.click("#openTrashButton");
  await page.waitForSelector("#trashDialog[open]");
  assert.deepEqual(await problems(page, { inside: ["#trashDialog", "#trashDialog button"], fits: ["#trashDialog"] }), [], "trash");
  assert.deepEqual(errors, []);
});
