const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, makeBacklogChat } = require("./helpers");

// SC-45: in the Bets chat the time and the tick (or the clock) were drawn at the bubble's bottom
// right on top of the message's game tag ("GAME Spurs @ Cavs": the tick sat on "@ Cavs"). The tag
// had no room kept for them. Now they never overlap the tag, in any kind of message, at desktop
// width and at the phone's 360px; a long game name is cut with "…" before it reaches them.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const SHORT = { key: "nba|spurs|cavs", sport: "Basketball", name: "Spurs @ Cavs", hasBet: true, bets: [] };
const LONG = { key: "nba|blazers|timberwolves", sport: "Basketball", name: "Portland Trail Blazers @ Minnesota Timberwolves, Western Conference semifinal, game 7, at Target Center in Minneapolis, national TV, late tip-off", hasBet: true, bets: [] };

async function openBetsChat(t) {
  const root = tempDir("ramble-tag-place");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.route("**/api/ramble?**", route => route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), games: [SHORT, LONG] } }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource|ERR_CONNECTION_REFUSED|EventSource/.test(entry.text())) errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  const row = page.locator(`[data-chat-open-id]:has(.chat-row-name:text-is("NBA"))`);
  await row.click();
  await row.click({ button: "right" });
  await page.click('#chatContextMenu [data-chat-action="bets"]');
  await page.waitForSelector(`#rambleGames [data-ramble-game="${SHORT.key}"]`);
  return { page, errors };
}

const pick = async (page, game) => {
  await page.click(`#rambleGames [data-ramble-game="${game.key}"]`);
  await page.waitForFunction(key => document.querySelector(`#rambleGames [data-ramble-game="${key}"]`)?.getAttribute("aria-pressed") === "true", game.key);
};
const count = page => page.locator("#messageList [data-message-id]").count();
const stored = (page, n) => page.waitForFunction(n => document.querySelectorAll("#messageList [data-message-id] .delivery-status.seen").length === n, n);

async function sendText(page, text) {
  const n = await count(page);
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await stored(page, n + 1);
}

async function sendPicture(page, caption) {
  const n = await count(page);
  const b64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 240; canvas.height = 160;
    const context = canvas.getContext("2d");
    context.fillStyle = "#2471a3"; context.fillRect(0, 0, 240, 160);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.setInputFiles("#imageInput", { name: "court.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  if (caption) await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await stored(page, n + 1);
}

async function sendSticker(page) {
  const n = await count(page);
  await page.click("#stickerButton");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await stored(page, n + 1);
  await page.keyboard.press("Escape");
}

async function flagLast(page) {
  for (const action of ["star", "pin"]) {
    const last = page.locator("#messageList [data-message-id]").last();
    await last.hover();
    await last.locator(".message-menu-trigger").click();
    await page.click(`#messageContextMenu [data-action="${action}"]`);
    await page.waitForFunction(() => document.querySelectorAll("#messageList [data-message-id]:last-of-type .message-meta .message-flag").length >= 1);
  }
  await page.waitForFunction(() => [...document.querySelectorAll("#messageList [data-message-id]")].pop().querySelectorAll(".message-meta .message-flag").length === 2);
}

// Every message with a tag: the tag's box, the time-and-tick box and the bubble.
async function measure(page) {
  await page.mouse.move(1, 1);
  const ids = await page.$$eval("#messageList [data-message-id]", items => items.filter(item => item.querySelector(".ramble-tag")).map(item => item.dataset.messageId));
  const out = [];
  for (const id of ids) {
    const article = page.locator(`#messageList [data-message-id="${id}"]`);
    await article.scrollIntoViewIfNeeded();
    out.push(await article.evaluate(message => {
      const rect = node => { const box = node.getBoundingClientRect(); return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }; };
      const tag = message.querySelector(".ramble-tag");
      const name = tag.querySelector("span");
      const kind = message.classList.contains("sticker-message") ? "sticker"
        : message.classList.contains("image-message") ? (message.querySelector(".image-caption") ? "picture with caption" : "picture, no caption")
        : message.querySelector(".delivery-status.pending") ? "queued text (clock)"
        : message.querySelector(".message-flag") ? "starred+pinned text"
        : name.textContent.length > 20 ? "text, long game name" : "one-line text";
      return { kind, tag: rect(tag), meta: rect(message.querySelector(".message-meta")), bubble: rect(message), cut: name.scrollWidth > name.clientWidth + 1 };
    }));
  }
  return out;
}

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

test("SC-45: the time and tick or clock never overlap the game tag, for every kind of message, at desktop and 360px", async t => {
  const { page, errors } = await openBetsChat(t);
  await pick(page, SHORT);
  await sendText(page, "ok");
  await sendPicture(page, "");
  await sendPicture(page, "nice");
  await sendSticker(page);
  await sendText(page, "flagged");
  await flagLast(page);
  await pick(page, LONG);
  await sendText(page, "long one");
  await pick(page, SHORT);

  // A message that waits with the clock. This local server saves before it shows (no clock); the
  // cloud app draws the clock from `pendingSends`, so the message is put there and its time redrawn
  // by the app's own code, as a queued send is.
  await sendText(page, "wait");
  await page.evaluate(() => {
    const message = state.messages.find(item => item.text === "wait");
    pendingSends.set(message.id, structuredClone(message));
    updateMessageMeta(message.id);
  });
  await page.waitForSelector("#messageList .delivery-status.pending");

  for (const viewport of [{ width: 1300, height: 900 }, { width: 360, height: 780 }]) {
    await page.setViewportSize(viewport);
    await page.waitForSelector("#messageInput", { state: "visible" });
    const rows = await measure(page);
    assert.deepEqual(rows.map(row => row.kind).sort(), ["one-line text", "picture with caption", "picture, no caption", "queued text (clock)", "starred+pinned text", "sticker", "text, long game name"].sort(), `every kind is measured at ${viewport.width}px`);
    assert.deepEqual(rows.filter(row => overlaps(row.tag, row.meta)).map(row => row.kind), [], `${viewport.width}px: the time/tick overlaps the game tag on these messages`);
    for (const row of rows) {
      assert.ok(row.tag.right <= row.bubble.right + 0.5 && row.meta.right <= row.bubble.right + 0.5, `${viewport.width}px, ${row.kind}: the tag and the time stay inside the bubble`);
    }
    const long = rows.find(row => row.kind === "text, long game name");
    assert.ok(long.cut, `${viewport.width}px: the long game name is cut with "…"`);
    assert.ok(rows.filter(row => row.kind !== "text, long game name").every(row => !row.cut), `${viewport.width}px: "Spurs @ Cavs" is shown whole`);
  }

  assert.deepEqual(errors, []);
});

test("SC-45: a message with no game tag keeps its size and its time where it was", async t => {
  const { page } = await openBetsChat(t);
  await sendText(page, "no tag here");
  const box = await page.locator("#messageList [data-message-id]").last().evaluate(message => {
    const bubble = message.getBoundingClientRect();
    const meta = message.querySelector(".message-meta").getBoundingClientRect();
    return { height: bubble.height, metaRight: bubble.right - meta.right, metaBottom: bubble.bottom - meta.bottom };
  });
  assert.ok(box.height < 40, `a one-line bubble stays one line (${box.height}px)`);
  assert.ok(Math.abs(box.metaRight - 8) < 1 && Math.abs(box.metaBottom - 5) < 1, `the time sits 8px from the right and 5px from the bottom (${JSON.stringify(box)})`);
});

test("SC-45: in the Backlog chat the time never sits on the project or kind chip, also when starred and pinned, at desktop and 360px", async t => {
  const { page, errors } = await openBetsChat(t);
  await makeBacklogChat(page, "NBA");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  await sendText(page, "x");
  const item = '#messageList .message:has(.message-text:text-is("x"))';
  await page.click(`${item} [data-kind-chip]`);
  await page.waitForSelector(`${item} [data-kind-chip].set`);
  await flagLast(page);
  for (const viewport of [{ width: 1300, height: 900 }, { width: 360, height: 780 }]) {
    await page.setViewportSize(viewport);
    await page.waitForSelector("#messageInput", { state: "visible" });
    const boxes = await page.locator(item).evaluate(message => {
      const rect = node => { const box = node.getBoundingClientRect(); return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }; };
      return { project: rect(message.querySelector("[data-project-chip]")), kind: rect(message.querySelector("[data-kind-chip]")), meta: rect(message.querySelector(".message-meta")), bubble: rect(message) };
    });
    assert.equal(overlaps(boxes.project, boxes.meta), false, `${viewport.width}px: the time sits on the project chip ${JSON.stringify(boxes)}`);
    assert.equal(overlaps(boxes.kind, boxes.meta), false, `${viewport.width}px: the time sits on the kind chip ${JSON.stringify(boxes)}`);
    assert.ok(boxes.meta.right <= boxes.bubble.right + 0.5, `${viewport.width}px: the time stays inside the bubble`);
  }
  assert.deepEqual(errors, []);
});
