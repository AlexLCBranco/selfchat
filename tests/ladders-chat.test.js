const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const core = require("../app-core");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-60: one chat is the Ladders chat; above its typing box, the ladders alive and the ones that ended
// today (bettracker BT-263, faked in the browser here). The chip that is on ties every message sent; a
// message's tag opens the ladder's view; its menu opens the ladder in bettracker or its board; the
// SC-46 picker changes the ladder. ?ramble=ladder:<id> opens the view, also for a ladder that is over.

const board = id => `https://gauntlet-home.vercel.app/?ladder=${id}`;
const JOKIC = { id: "l-jokic", name: "Ladder ×2 · Jokic 10+ ast → Celtics ML", status: "alive", rung: 2, board: board("l-jokic") };
const LONG = { id: "l-long", name: "Road to 10k · Tatum 30+ → Heat ML → Over 228.5 → Nets +7.5 → Suns ML", status: "waiting", rung: 5, board: board("l-long") };
const DEAD = { id: "l-dead", name: "Ladder ×2 · Heat ML → Nets ML", status: "dead", rung: 3, board: board("l-dead") };
const listFor = date => ({ date, games: [], nbaSchedule: "ok", ladders: [JOKIC, LONG, DEAD] });

test("SC-60: the list keeps a ladder's id, name, state, rung and https board only; an older feed has no ladders", () => {
  const list = core.normalizeRambleList({ date: "2026-12-28", games: [], ladders: [
    { ...JOKIC, stake: 777, money: "real" }, { name: "no id" }, null,
    { id: "x", name: " ", status: "odd", rung: "2", board: "javascript:alert(1)" }
  ] });
  assert.deepEqual(list.ladders, [JOKIC, { id: "x", name: "Ladder", status: "alive", rung: 1 }]);
  assert.equal("ladders" in core.normalizeRambleList({ date: "2026-12-28", games: [] }), false);
  assert.equal(core.ladderRungText(JOKIC), "rung 2");
  assert.equal(core.ladderRungText(DEAD), "rung 3 · dead");
});

test("SC-60: the address, the field, the view and its title; games and bets stay as they were", () => {
  assert.deepEqual(core.parseRambleAddress("ladder:l 1"), { kind: "ladder", ladder: "l 1" });
  assert.equal(core.parseRambleAddress("ladder:"), null);
  assert.deepEqual(core.parseRambleAddress("bet:b1"), { kind: "bet", bet: "b1" });
  assert.equal(core.ladderPageUrl("l 1"), "https://gauntlet-home.vercel.app/bets/ladders?sel=rollover%3Al%201");
  const tie = core.ladderFieldFor(JOKIC);
  assert.deepEqual(tie, { ladder: JOKIC.id, ladderName: JOKIC.name, board: JOKIC.board });
  assert.equal(core.normalizeRamble(tie), null, "a ladder tie is never read as a game");
  const messages = [
    { id: "1", ramble: { ...tie, ladderName: "Ladder ×1" }, createdAt: "2026-12-01T10:00:00Z" },
    { id: "2", ramble: tie, createdAt: "2026-12-02T10:00:00Z" },
    { id: "3", ramble: { date: "2026-12-02", game: "g", gameName: "G" } }, { id: "4" }
  ];
  const view = { kind: "ladder", ladder: JOKIC.id };
  assert.deepEqual(messages.filter(core.rambleViewMatcher(view, messages)).map(message => message.id), ["1", "2"]);
  assert.equal(core.rambleViewTitle(view, messages), JOKIC.name, "the last message's name");
  assert.equal(core.rambleViewTitle(view, messages, [{ date: "2026-12-03", games: [], ladders: [{ ...JOKIC, name: "Now" }] }]), "Now");
  const message = { id: "5" };
  assert.equal(core.setMessageRamble(message, tie), true);
  assert.deepEqual(message.ramble, tie);
  assert.equal(core.setMessageRamble(message, tie), false);
});

test("SC-60: a chat is the Bets chat or the Ladders chat, never both", () => {
  const chats = [{ id: "a", bets: true }, { id: "b", ladders: true }];
  assert.deepEqual(core.setChatPower("ladders", chats, "a", true, "2026-12-28T10:00:00Z").map(chat => chat.id), ["b", "a"]);
  assert.deepEqual(chats.map(chat => [chat.bets, chat.ladders]), [[undefined, true], [undefined, undefined]]);
  core.setChatPower("backlog", chats, "a", true);
  assert.equal(chats[0].ladders, true, "other powers can share a chat with it");
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function startApp(t) {
  const root = tempDir("ladders");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  t.after(async () => {
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  return server;
}

async function openDevice(t, server, { viewport = { width: 1300, height: 850 }, touch = false, list = listFor, path: at = "/" } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  t.after(() => context.close());
  const requests = [];
  await context.route("**/api/ramble?**", route => {
    const date = new URL(route.request().url()).searchParams.get("date");
    requests.push(date);
    return route.fulfill({ json: list(date) });
  });
  await context.route("https://gauntlet-home.vercel.app/**", route => route.fulfill({ contentType: "text/html", body: "ok" }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(`${server.url}${at}`);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  return { context, page, requests, errors };
}

const chatRow = (page, name) => page.locator(`[data-chat-open-id]:has(.chat-row-name:text-is("${name}"))`);
async function openChat(page, name) {
  await chatRow(page, name).click();
  await page.waitForFunction(chat => document.querySelector("#activeChatName")?.textContent === chat, name);
}
async function givePower(page, name, power, toast) {
  await chatRow(page, name).click({ button: "right" });
  await page.click(`#chatContextMenu [data-chat-action="${power}"]`);
  await page.waitForFunction(words => document.querySelector(".toast")?.textContent.includes(words), `${name} is the ${toast}`);
}
async function send(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(sent)), text);
}
const chip = id => `#rambleGames [data-ramble-ladder="${id}"]`;
const bubble = (page, text) => page.locator(`#messageList [data-message-id]:has(.message-text:text-is("${text}"))`);
const tagOf = (page, text) => bubble(page, text).evaluate(article => article.querySelector(".ramble-tag")?.textContent.trim() ?? null);
const shownTexts = page => page.$$eval("#messageList [data-message-id] .message-text", items => items.map(item => item.textContent.trim()));
const stored = async server => (await request(server, "GET", "/api/state")).json.state;

test("SC-60: chips with name and rung; the one that is on ties messages; tag, menu, picker, reload; other chats untouched", async t => {
  const server = await startApp(t);
  const { context, page, requests, errors } = await openDevice(t, server);
  await openChat(page, "NBA");
  assert.equal(await page.isVisible("#rambleBar"), false);
  await givePower(page, "NBA", "ladders", "Ladders chat");
  await page.waitForSelector(chip(JOKIC.id));
  assert.equal(requests.length, 1);
  assert.deepEqual(await page.$$eval("#rambleGames .ramble-chip", items => items.map(item => [item.querySelector(".ladder-name").textContent, item.querySelector("small").textContent])),
    [[JOKIC.name, "rung 2"], [LONG.name, "rung 5 · waiting"], [DEAD.name, "rung 3 · dead"]]);
  // A long name is cut, the rung is not.
  assert.ok(await page.$eval(chip(LONG.id), item => {
    const rung = item.querySelector("small").getBoundingClientRect();
    return item.querySelector(".ladder-name").scrollWidth > item.querySelector(".ladder-name").clientWidth && rung.right <= item.getBoundingClientRect().right;
  }));

  await send(page, "plain");
  await page.click(chip(JOKIC.id));
  assert.equal(await page.getAttribute("#messageInput", "placeholder"), `About ${JOKIC.name}`);
  await send(page, "jokic one");
  await send(page, "jokic two");
  await page.click(chip(DEAD.id));
  await send(page, "that one died");
  await page.click(chip(DEAD.id));
  await send(page, "plain after");
  assert.equal(await tagOf(page, "plain after"), null);
  assert.equal(await tagOf(page, "jokic one"), `Ladder${JOKIC.name}`);
  assert.deepEqual((await stored(server)).messages.find(item => item.text === "jokic one").ramble, { ladder: JOKIC.id, ladderName: JOKIC.name, board: JOKIC.board });

  // The menu opens both addresses.
  for (const [action, address] of [["open-ladder", core.ladderPageUrl(JOKIC.id)], ["open-board", JOKIC.board]]) {
    await bubble(page, "jokic one").locator(".ramble-tag").click({ button: "right" });
    const [popup] = await Promise.all([context.waitForEvent("page"), page.click(`#messageContextMenu [data-action="${action}"]`)]);
    await popup.waitForURL(address);
    await popup.close();
  }
  await bubble(page, "plain").click({ button: "right" });
  assert.equal(await page.isVisible('#messageContextMenu [data-action="open-ladder"]'), false);
  assert.equal(await page.isVisible('#messageContextMenu [data-action="open-board"]'), false);
  assert.equal(await page.textContent('#messageContextMenu [data-action="retag"]'), "Add ladder");
  await page.keyboard.press("Escape");

  // The tag opens the ladder's view; in the view it opens the picker.
  await bubble(page, "jokic one").locator(".ramble-tag").click();
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal(await page.textContent("#rambleViewKind"), "Ladder");
  assert.equal(await page.textContent("#rambleViewTitle"), JOKIC.name);
  assert.deepEqual(await shownTexts(page), ["jokic one", "jokic two"]);
  await bubble(page, "jokic one").locator(".ramble-tag").click();
  await page.waitForSelector("#retagPicker:not([hidden])");
  assert.equal(await page.getAttribute(`#retagPicker [data-retag-ladder="${JOKIC.id}"]`, "aria-pressed"), "true");
  await page.click(`#retagPicker [data-retag-ladder="${LONG.id}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList [data-message-id] .message-text").length === 1);
  assert.deepEqual(await shownTexts(page), ["jokic two"]);
  await page.click("#closeRambleView");
  assert.equal(await tagOf(page, "jokic one"), `Ladder${LONG.name}`);

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  assert.equal(await tagOf(page, "jokic one"), `Ladder${LONG.name}`);
  const message = (await stored(server)).messages.find(item => item.text === "jokic one");
  assert.equal(message.ramble.ladder, LONG.id);
  assert.equal(message.editedAt, null, "no edited mark");

  await openChat(page, "Soccer");
  assert.equal(await page.isVisible("#rambleBar"), false, "no chips in another chat");
  assert.deepEqual(errors, []);
});

test("SC-60: several selected messages get a ladder from the bar; None takes it off; a Bets chat made the Ladders chat changes its row and closes its view", async t => {
  const server = await startApp(t);
  const { page, errors } = await openDevice(t, server);
  await openChat(page, "NBA");
  await givePower(page, "NBA", "bets", "Bets chat");
  await send(page, "one");
  await send(page, "two");
  await page.evaluate(() => openRambleView({ kind: "bet", bet: "nothing" }));
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
  await givePower(page, "NBA", "ladders", "Ladders chat");
  await page.waitForSelector(chip(JOKIC.id));
  assert.equal(await page.isVisible("#rambleViewStatus"), false);
  assert.deepEqual(await shownTexts(page), ["one", "two"]);
  const chat = (await stored(server)).chats.find(item => item.name === "NBA");
  assert.deepEqual([chat.bets, chat.ladders], [undefined, true]);

  const select = async text => {
    await bubble(page, text).click({ button: "right" });
    await page.click('#messageContextMenu [data-action="select"]');
  };
  await select("one");
  await select("two");
  assert.equal(await page.textContent("#retagSelectedButton"), "Ladder");
  await page.click("#retagSelectedButton");
  assert.match(await page.textContent("#retagPicker .retag-head"), /Ladder of 2 messages/);
  await page.click(`#retagPicker [data-retag-ladder="${JOKIC.id}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .ramble-tag-ladder").length === 2);
  await bubble(page, "one").click({ button: "right" });
  assert.equal(await page.textContent('#messageContextMenu [data-action="retag"]'), "Change ladder");
  await page.click('#messageContextMenu [data-action="retag"]');
  await page.click("#retagPicker [data-retag-none]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .ramble-tag-ladder").length === 1);
  assert.equal("ramble" in (await stored(server)).messages.find(item => item.text === "one"), false);
  assert.deepEqual(errors, []);
});

test("SC-60: ?ramble=ladder:<id> opens the view of a ladder that is over and no longer listed, at phone size; no Ladders chat says so", async t => {
  const server = await startApp(t);
  const first = await openDevice(t, server, { path: "/?ramble=ladder:l-dead" });
  await first.page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("No Ladders chat yet"));
  await openChat(first.page, "NBA");
  await givePower(first.page, "NBA", "ladders", "Ladders chat");
  await first.page.click(chip(DEAD.id));
  await send(first.page, "it died");
  await first.page.click(chip(DEAD.id));
  await send(first.page, "plain");

  const { page, errors } = await openDevice(t, server, { viewport: { width: 412, height: 850 }, touch: true, list: date => ({ date, games: [], ladders: [JOKIC, LONG] }), path: "/?ramble=ladder:l-dead" });
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal(await page.textContent("#rambleViewTitle"), DEAD.name);
  assert.deepEqual(await shownTexts(page), ["it died"]);
  assert.equal(new URL(page.url()).search, "");
  await page.waitForSelector(chip(JOKIC.id));
  assert.equal(await page.locator(chip(DEAD.id)).count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "nothing is wider than the phone");
  if (process.env.SC60_SHOT) await page.screenshot({ path: `${process.env.SC60_SHOT}-phone.png` });
  assert.deepEqual(errors, []);
  if (process.env.SC60_SHOT) {
    await first.page.click(chip(JOKIC.id));
    await first.page.screenshot({ path: `${process.env.SC60_SHOT}-pc.png` });
  }
});
