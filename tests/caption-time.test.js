const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-48: on a picture with a caption, the time and tick (or the clock) sit at the bubble's bottom
// right on the caption's last line when there is room, and on a line of their own only when there
// is not; never cut, never on the text, the picture or the game tag, never outside the bubble.
// Three caption lengths (short, nearly fills the last line, exactly fills it), in a normal chat and
// in the Bets chat with and without a game tag, at desktop width and on the phone.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const GAME = { key: "nba|spurs|cavs", sport: "NBA", name: "Spurs @ Cavs" };

async function openApp(t, { width, height }) {
  const root = tempDir("caption-time");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, hasTouch: width < 700 });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.route("**/api/ramble?**", route => route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), games: [{ ...GAME, bets: [] }] } }));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.evaluate(async () => {
    SelfChatAppCore.setChatPower("bets", state.chats, "nba", true, new Date().toISOString(), state.messages);
    await saveState();
    render();
  });
  if (width !== 1366) await page.setViewportSize({ width, height });
  return { page, errors };
}

async function openChat(page, name) {
  if (await page.isVisible("#backToChatsButton")) await page.click("#backToChatsButton");
  await page.locator(`[data-chat-open-id]:has(.chat-row-name:text-is("${name}"))`).click();
  await page.waitForFunction(chat => document.querySelector("#activeChatName")?.textContent === chat, name);
  await page.waitForSelector("#messageInput", { state: "visible" });
}

async function picture(page) {
  const b64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 600; canvas.height = 300;
    const context = canvas.getContext("2d");
    context.fillStyle = "#2c3e50"; context.fillRect(0, 0, 600, 300);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "subs.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
}

async function sendPicture(page, caption) {
  const matching = page.locator(`#messageList .image-message:has(.image-caption:text-is(${JSON.stringify(caption)}))`);
  const before = await matching.count();
  await page.setInputFiles("#imageInput", [await picture(page)]);
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(([selector, count]) => document.querySelectorAll(selector).length > count, [`#messageList .image-message`, await page.locator("#messageList .image-message").count()]).catch(() => {});
  const bubble = matching.nth(before);
  await bubble.locator(".message-media").waitFor();
  return bubble;
}

// Captions whose last line is short, nearly fills the line (less room than the time needs) and
// exactly fills it, for this bubble: measured with the caption's own font and width.
async function captionsFor(page) {
  const probe = await sendPicture(page, "probe");
  return probe.evaluate(bubble => {
    const caption = bubble.querySelector(".image-caption");
    const style = getComputedStyle(caption);
    const width = caption.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const context = document.createElement("canvas").getContext("2d");
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const words = "Substitutions Edwards out Reid in Gobert out Conley in McDaniels out Alexander-Walker in".split(" ");
    const fill = target => {
      let text = "";
      for (let i = 0; ; i++) {
        const next = text ? `${text} ${words[i % words.length]}` : words[0];
        if (context.measureText(next).width > target) break;
        text = next;
      }
      // Top up with single letters to get as close to the target as possible.
      while (context.measureText(`${text}x`).width <= target) text += "x";
      return text;
    };
    return { short: "Subs at the half", nearly: fill(width - 22), exactly: fill(width - 0.5), width };
  });
}

// Boxes of one picture message: the bubble, the time, the picture(s), the tag, and each line of
// the caption's text (from a Range over its text, not the caption box with its padding).
const boxesOf = bubble => bubble.evaluate(async article => {
  // Off-screen bubbles skip layout (SC-36): measure it in view.
  article.scrollIntoView({ block: "center" });
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const box = element => { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const caption = article.querySelector(".image-caption");
  const range = document.createRange();
  const walker = document.createTreeWalker(caption, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (!node.parentElement.closest("button") && node.textContent.trim()) texts.push(node);
  range.setStart(texts[0], 0);
  range.setEnd(texts.at(-1), texts.at(-1).textContent.length);
  const lines = [...range.getClientRects()].filter(r => r.width > 1).map(r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));
  const meta = article.querySelector(".message-meta");
  return {
    bubble: box(article), meta: box(meta),
    metaParts: [...meta.querySelectorAll("time, span, svg")].map(box),
    pictures: [...article.querySelectorAll(".message-media, .message-media-frame")].map(box),
    tag: article.querySelector(".ramble-tag") ? box(article.querySelector(".ramble-tag")) : null,
    lines
  };
});

const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

// Every rule broken, by case (all are listed, not only the first).
function check(problems, boxes, label, { lastLineRoom }) {
  const ok = (condition, what) => { if (!condition) problems.push(`${label}: ${what}`); };
  const { bubble, meta, metaParts, pictures, tag, lines } = boxes;
  ok(meta.width > 10 && meta.height > 8, "the time shows");
  for (const part of [meta, ...metaParts]) {
    ok(part.left >= bubble.left - 0.5 && part.right <= bubble.right + 0.5 && part.top >= bubble.top - 0.5 && part.bottom <= bubble.bottom + 0.5, `the time is inside the bubble, not cut (part ${JSON.stringify(part)} bubble ${JSON.stringify(bubble)})`);
  }
  ok(!lines.some(line => overlaps(meta, line)), "the time is on the text");
  ok(!pictures.some(pictureBox => overlaps(meta, pictureBox)), "the time is on the picture");
  if (tag) ok(!overlaps(meta, tag), "the time is on the game tag");
  if (lastLineRoom && !tag) {
    // Room on the last line: the time is on it (its middle within the line), not on a line of its own.
    const last = lines.at(-1);
    const middle = (meta.top + meta.bottom) / 2;
    ok(middle > last.top && middle < last.bottom + 2, `the time is on a line of its own though the last line has room (time ${Math.round(meta.top)}-${Math.round(meta.bottom)}, line ${Math.round(last.top)}-${Math.round(last.bottom)})`);
    ok(bubble.bottom - last.bottom < 16, `an empty strip of ${Math.round(bubble.bottom - last.bottom)}px under the caption`);
  }
}

for (const viewport of [{ width: 1366, height: 850, name: "desktop" }, { width: 390, height: 800, name: "phone" }]) {
  test(`SC-48 (${viewport.name}): picture + caption, short / nearly / exactly fills, in a normal chat and the Bets chat with and without a game tag`, async t => {
    const { page, errors } = await openApp(t, viewport);
    const problems = [];
    // A normal chat.
    await openChat(page, "Soccer");
    const captions = await captionsFor(page);
    for (const [kind, text] of Object.entries(captions).filter(([kind]) => kind !== "width")) {
      check(problems, await boxesOf(await sendPicture(page, text)), `${viewport.name} normal ${kind}`, { lastLineRoom: kind === "short" });
    }
    // The Bets chat, no tag, then with the game on.
    await openChat(page, "NBA");
    await page.waitForSelector(`[data-ramble-game="${GAME.key}"]`);
    for (const [kind, text] of Object.entries(captions).filter(([kind]) => kind !== "width")) {
      check(problems, await boxesOf(await sendPicture(page, `${text} `.trimEnd())), `${viewport.name} bets untagged ${kind}`, { lastLineRoom: kind === "short" });
    }
    await page.click(`[data-ramble-game="${GAME.key}"]`);
    for (const [kind, text] of Object.entries(captions).filter(([kind]) => kind !== "width")) {
      const bubble = await sendPicture(page, `${text}.`.slice(0, -1) + "");
      const boxes = await boxesOf(bubble);
      assert.ok(boxes.tag, "tagged");
      check(problems, boxes, `${viewport.name} bets tagged ${kind}`, { lastLineRoom: kind === "short" });
    }
    // The clock while queued, starred and pinned, edited: the same rules.
    const flagged = await sendPicture(page, captions.short + " star");
    await page.evaluate(async () => {
      const message = state.messages.findLast(item => item.caption?.endsWith(" star"));
      message.starredAt = message.pinnedAt = new Date().toISOString();
      const wide = new Date(message.createdAt); wide.setHours(12, 58); message.createdAt = wide.toISOString(); // the widest time
      await saveState();
      renderMessages({ scroll: "preserve" });
    });
    await page.click(`[data-ramble-game="${GAME.key}"]`); // off: untagged
    const plain = await sendPicture(page, captions.short + " edit");
    await page.evaluate(async () => {
      const message = state.messages.findLast(item => item.caption?.endsWith(" edit"));
      message.editedAt = new Date().toISOString();
      const wide = new Date(message.createdAt); wide.setHours(12, 58); message.createdAt = wide.toISOString();
      message.starredAt = message.pinnedAt = new Date().toISOString();
      await saveState();
      renderMessages({ scroll: "preserve" });
      pendingSends.set(message.id, structuredClone(message));
      updateMessageMeta(message.id);
    });
    check(problems, await boxesOf(flagged), `${viewport.name} starred+pinned tagged`, { lastLineRoom: true });
    check(problems, await boxesOf(plain), `${viewport.name} edited+starred+pinned with the clock`, { lastLineRoom: true });
    assert.equal(await plain.locator(".delivery-status.pending").count(), 1, "the clock shows");
    await page.evaluate(() => { pendingSends.clear(); });
    assert.deepEqual(problems, []);
    assert.deepEqual(errors, []);
  });
}
