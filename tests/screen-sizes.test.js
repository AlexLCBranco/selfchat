const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");
const { fixtureBackup, PNG } = require("./fixtures");
const { fit } = require("./fit");

// SC-65: every kind of chat, with the lists and bars it adds, at the sizes of the owner's windows: no sideways
// scroll, no text over other text, every control reachable (tests/fit.js). Made-up data in a temp folder.

const SIZES = [
  [1280, 889], // the small monitor (1280 x 1024), a maximised Chrome window, as measured for CalendarKit's CK-201
  [1280, 650],
  [960, 870], [960, 650], // half of the big screen
  [640, 870], [640, 650], // half of the small one
  [1900, 870], // the big window
  [1536, 890], [1366, 890], [1000, 870], [700, 870], [480, 800], [360, 740]
];
const SHOTS = process.env.SELFCHAT_SHOTS; // a folder: one picture per size and state, to look at
const SPLIT_FROM = 1000;
const TWO_PANES_FROM = 700;

const DAY = "2026-12-28";
const at = minutes => new Date(Date.parse(`${DAY}T13:00:00Z`) + minutes * 60000).toISOString();
const LONG = "a long line that has to wrap inside its bubble instead of pushing the conversation wider than the window ".repeat(3).trim();
const CHATS = ["plain", "backlog", "bets", "ladders", "todo"];
const GAME = { key: "nba|nuggets|lakers", sport: "Basketball", name: "Denver Nuggets @ Los Angeles Lakers" };
const BETS = [
  { id: "b1", kind: "bet", text: "Jokic 10+ assists and Nuggets to win by 6 or more", odds: "1.90", settled: false },
  ...["Over 228.5", "Murray 25+", "Lakers +4.5", "LeBron 8+ rebounds", "Under 110.5 first half"].map((text, i) => ({ id: `b${i + 2}`, kind: "bet", text, odds: "1.85", settled: i === 2 }))
];
const LADDER = { id: "l1", name: "Road to 10k · Tatum 30+ → Heat ML → Over 228.5 → Nets +7.5 → Suns ML", status: "waiting", rung: 5, board: "https://gauntlet-home.vercel.app/?ladder=l1" };
const LIST = {
  games: [{ ...GAME, bets: BETS }, ...["Celtics @ Warriors", "Heat @ Nets", "Suns @ Mavericks", "Arsenal v Chelsea", "Flamengo v Palmeiras", "Bucks @ Knicks"].map((name, i) => ({ key: `g${i}`, sport: "Basketball", name, bets: [] }))],
  ladders: [LADDER, { id: "l2", name: "Ladder ×2 · Jokic 10+ ast → Celtics ML", status: "alive", rung: 2 }, { id: "l3", name: "Ladder ×2 · Heat ML → Nets ML", status: "dead", rung: 3 }]
};

function seedOps() {
  const ops = [];
  CHATS.forEach((id, i) => ops.push({ op: "put", store: "chats", value: {
    id, name: id === "plain" ? "A chat with a name that is as long as names may be" : id, emoji: "🧪", createdAt: at(-900 + i),
    ...(id === "plain" ? { pinnedAt: at(-1), note: "a note", sections: [{ id: "s1", name: "A section with a fairly long name, sixty characters at most", at: at(3) }, { id: "s2", name: "", at: at(5) }] } : { [id]: true })
  } }));
  let minute = 0;
  const add = (chatId, id, value) => ops.push({ op: "put", store: "messages", value: { id: `${chatId}-${id}`, chatId, text: "", createdAt: at(minute += 1), editedAt: null, ...value } });
  const picture = { type: "image", imageId: "pic", imageName: "wide.png", imageType: "image/png" };
  const common = (chatId, extra = () => ({})) => {
    add(chatId, "short", { text: "ok", ...extra(0) });
    add(chatId, "long", { text: LONG, starredAt: at(0), pinnedAt: at(0), editedAt: at(1), title: "A title on a message that is long enough to need two lines on a phone", tags: ["work", "a much longer tag name"], ...extra(1) });
    add(chatId, "link", { text: `https://example.com/${"averylongpathsegmentwithoutanybreaks".repeat(5)}`, ...extra(2) });
    add(chatId, "code", { text: "```js\nconst value = someFunction(withAVeryLongArgumentName, anotherVeryLongArgumentName, yetAnotherVeryLongArgumentName);\n```", ...extra(3) });
    add(chatId, "reply", { text: "yes", replyToId: `${chatId}-long`, replyPreview: LONG, ...extra(4) });
    add(chatId, "file", { type: "file", attachmentId: "doc", fileName: "a-file-with-a-really-long-name-that-should-be-shortened.txt", fileType: "text/plain", fileSize: 11, caption: "a caption for it", ...extra(5) });
    add(chatId, "picture", { ...picture, caption: LONG.slice(0, 130), ...extra(6) });
    add(chatId, "bare", { ...picture, ...extra(7) });
    add(chatId, "grid", { ...picture, images: [1, 2, 3].map(() => ({ imageId: "pic", imageName: "wide.png", imageType: "image/png" })), caption: "three", ...extra(8) });
    add(chatId, "sticker", { type: "sticker", stickerId: "fire", ...extra(9) });
    add(chatId, "last", { text: "the last one", ...extra(10) });
  };
  common("plain");
  add("backlog", "line", { type: "divider", sentAt: at(20) });
  common("backlog", i => ({
    ...(i % 3 !== 2 ? { project: i % 2 ? "Gauntlet" : "A project with a long name", projectAt: at(1) } : {}),
    ...(i % 3 === 0 ? { kind: "question" } : {}),
    ...(i % 2 ? { became: "GT-14; GT-15; already in the backlog as BL-120", becameNote: "a short note that explains what was done with it and why" } : {})
  }));
  add("backlog", "line2", { type: "divider" });
  for (let i = 0; i < 12; i += 1) add("backlog", `n${i}`, { text: `item ${i}` });
  common("bets", i => i % 2 ? { ramble: { date: DAY, game: GAME.key, gameName: GAME.name, ...(i % 4 === 1 ? { bet: "b1", betText: BETS[0].text } : {}) } } : {});
  common("ladders", i => i % 2 ? { ramble: { ladder: LADDER.id, ladderName: LADDER.name, board: LADDER.board } } : {});
  minute = -2000;
  add("todo", "old", { text: "an open one of an earlier day" });
  add("todo", "old-done", { text: "done that day", doneAt: at(-1900) });
  minute = 0;
  common("todo", i => i === 2 ? { doneAt: at(30) } : {});
  add("todo", "timed", { text: "take out the trash at 9pm", repeat: { every: "day", from: DAY } });
  add("todo", "due", { text: "call at 8am" });
  return ops;
}

let browser, server, root;
test.before(async () => {
  browser = await chromium.launch();
  root = tempDir("sizes");
  server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  await request(server, "GET", "/api/state");
  // A wide picture, drawn by the browser itself.
  const page = await browser.newPage();
  await page.setViewportSize({ width: 900, height: 500 });
  await page.setContent("<body style='margin:0;background:linear-gradient(45deg,#357,#a63)'>");
  const wide = await page.screenshot();
  await page.close();
  for (const [id, name, type, body] of [["pic", "wide.png", "image/png", wide], ["doc", "notes.txt", "text/plain", Buffer.from("hello notes")]]) {
    const saved = await request(server, "POST", `/api/attachments?id=${id}&name=${name}&type=${encodeURIComponent(type)}`, body, { "Content-Type": type });
    assert.ok(saved.status < 300, JSON.stringify(saved.json));
  }
  const saved = await request(server, "POST", "/api/commit", { ops: seedOps() });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
});
test.after(async () => {
  await browser?.close();
  await stopServer(server, { hard: true });
  removeDir(root);
});

async function open(t, [width, height]) {
  const phone = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, timezoneId: "America/Sao_Paulo", locale: "en-US" });
  t.after(() => context.close());
  await context.route("**/api/ramble?**", route => route.fulfill({ json: { date: new URL(route.request().url()).searchParams.get("date"), nbaSchedule: "ok", ...LIST } }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.clock.setFixedTime(new Date(`${DAY}T20:00:00Z`));
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  const found = [];
  // Checks what is open now; the problems of all states of a size are reported together.
  const check = async (state, at = "#app") => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForTimeout(60);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${width}x${height}-${state.replace(/\W+/g, "-")}.png`) }); }
    (await fit(page, at)).forEach(problem => found.push(`${state}: ${problem}`));
  };
  return { page, errors, check, found };
}
const show = async (page, id) => {
  await page.evaluate(chat => selectChat(chat), id);
  await page.waitForSelector(`#messageList [data-message-id="${id}-last"]`);
};
const toTop = page => page.evaluate(() => { document.querySelector("#messageStage").scrollTop = 0; });

for (const size of SIZES) {
  const [width, height] = size;
  test(`SC-65: everything fits in ${width} x ${height}`, async t => {
    const { page, errors, check, found } = await open(t, size);

    for (const id of CHATS) {
      await show(page, id);
      if (id === "bets") {
        await page.click('#rambleGames [data-ramble-game]');
        await page.waitForSelector("#rambleBets .ramble-chip");
      }
      if (id === "ladders") await page.waitForSelector("#rambleGames [data-ramble-ladder]");
      await check(`${id}, newest`);
      await toTop(page);
      await check(`${id}, oldest`);
      // The menu opened at a message's right edge, low in the window.
      const last = page.locator(`#messageList [data-message-id="${id}-last"]`);
      await last.click({ button: "right", position: { x: (await last.boundingBox()).width - 3, y: 3 } });
      await check(`${id}, message menu`, "#messageContextMenu");
      await page.keyboard.press("Escape");
      // The bars over the messages and over the typing box.
      await page.click("#messageSearchButton");
      await page.fill("#messageSearchInput", "a");
      await check(`${id}, search`);
      await page.click("#closeMessageSearch");
      await page.evaluate(message => beginReply(message), `${id}-long`).catch(() => {});
      await page.setInputFiles("#imageInput", [1, 2, 3, 4, 5, 6, 7].map(n => ({ name: `picture-with-a-long-name-${n}.png`, mimeType: "image/png", buffer: PNG })));
      await page.waitForSelector("#imagePreviewTray:not([hidden])");
      await check(`${id}, pictures to send`);
      await page.click("#clearImagePreviews");
      await page.click("#stickerButton");
      await check(`${id}, stickers`, "#stickerPanel");
      await page.click("#stickerButton");
      await page.click(`#messageList [data-message-id="${id}-last"]`, { button: "right", position: { x: 3, y: 3 } });
      await page.click('#messageContextMenu [data-action="select"]');
      await check(`${id}, selecting`);
      await page.click("#cancelSelectionButton");
    }

    await page.evaluate(() => openGlobalView());
    await page.waitForSelector("#messageList .global-message-group");
    await check("All Messages");

    if (width < TWO_PANES_FROM) {
      await page.click("#backToChatsButton");
      await check("chat list");
    }
    await page.locator('[data-chat-id="todo"]').click({ button: "right" });
    await check("chat menu", "#chatContextMenu");
    await page.keyboard.press("Escape");

    for (const dialog of await page.$$eval("dialog[id]:not(#imageViewerDialog)", items => items.map(item => item.id))) {
      await page.evaluate(id => document.getElementById(id).showModal(), dialog);
      await check(dialog, `#${dialog}`);
      await page.evaluate(id => document.getElementById(id).close(), dialog);
    }

    if (width >= SPLIT_FROM) {
      for (const id of CHATS) {
        await show(page, id);
        await page.evaluate(chat => openSplitView(chat), CHATS[(CHATS.indexOf(id) + 1) % CHATS.length]);
        await page.waitForSelector("#splitConversation:not([hidden])");
        await check(`split view, ${id}`);
        await toTop(page);
        await page.evaluate(() => { document.querySelector("#splitMessageStage").scrollTop = 0; });
        await check(`split view, ${id}, oldest`);
      }
    }
    assert.equal(found.length, 0, `${found.length} problems\n${found.join("\n")}`);
    assert.deepEqual(errors, []);
  });
}

const middle = async (page, selector) => {
  const box = await page.locator(selector).first().boundingBox();
  return box.y + box.height / 2;
};

// What fits but reads badly: judged by the conversation's width, not the window's.
test("SC-65: beside the chat list or the split view, the batch line, the search bar and the typing box keep their shape", async t => {
  for (const [size, split] of [[[700, 870], false], [[1280, 889], true], [[640, 870], false]]) {
    const label = `${size.join(" x ")}${split ? ", split view" : ""}`;
    const { page } = await open(t, size);
    await show(page, "backlog");
    if (split) {
      await page.evaluate(() => openSplitView("plain"));
      await page.waitForSelector("#splitConversation:not([hidden])");
    }
    await toTop(page);
    const line = '#messageList [data-message-id="backlog-line"]';
    const buttons = await page.$$eval(`${line} .batch-action`, items => items.filter(item => item.checkVisibility()).map(item => Math.round(item.getBoundingClientRect().top)));
    assert.equal(buttons.length, 3, label);
    assert.equal(new Set(buttons).size, 1, `the batch's buttons are on one row at ${label}: ${buttons}`);

    await page.click("#messageSearchButton");
    assert.ok(Math.abs(await middle(page, "#closeMessageSearch") - await middle(page, "#messageSearchInput")) < 6, `× is beside the search words at ${label}`);
    await page.click("#closeMessageSearch");
  }
  // Every control of the search bar stays on one row where there is room.
  const { page } = await open(t, [1280, 889]);
  await show(page, "plain");
  await page.click("#messageSearchButton");
  assert.ok(Math.abs(await middle(page, "#messageTypeFilter") - await middle(page, "#closeMessageSearch")) < 6);
});

test("SC-65: the typing box goes back to one line after a chat whose hint took two", async t => {
  const { page } = await open(t, [360, 740]);
  const height = () => page.$eval("#messageInput", item => item.offsetHeight);
  await show(page, "plain");
  const one = await height();
  await show(page, "bets");
  await page.click("#rambleGames [data-ramble-game]");
  await page.waitForFunction(() => document.querySelector("#messageInput").placeholder.startsWith("About"));
  await show(page, "plain");
  assert.equal(await height(), one);
});
