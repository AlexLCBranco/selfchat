const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-39: rambles. One chat is the Bets chat; above its typing box, today's games that have a bet
// (from bettracker through SelfChat's server; here the answer is faked in the browser) and, under
// the game that is on, its bets. What is on stays on for every message sent; each tied message
// shows a tag; a tag or a chip's "show" shows only that game's or bet's messages. The address
// ?ramble=bet:<id> / ?ramble=game:<date>:<key> opens that view. Other chats load none of this.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const GAME = { key: "nba|nuggets|lakers", sport: "Basketball", name: "Nuggets @ Lakers" };
const BET = { id: "bet-jokic-assists", kind: "bet", text: "Jokic 10+ assists", odds: "1.90", settled: false };
const listFor = date => ({
  date,
  games: [
    { ...GAME, bets: [BET, { id: "bet-over", kind: "bet", text: "Over 228.5", odds: "1.85", settled: true }] },
    { key: "nba|celtics|warriors", sport: "Basketball", name: "Celtics @ Warriors", bets: [{ id: "bet-tatum", kind: "bet", text: "Tatum 30+", odds: "2.40", settled: false }] }
  ]
});

async function startApp(t) {
  const root = tempDir("rambles");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  t.after(async () => {
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  return server;
}

// A device: its own browser context, with bettracker's list faked and every list request counted.
async function openDevice(t, server, { viewport = { width: 1300, height: 850 }, touch = false, list = listFor, path: at = "/" } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  t.after(() => context.close());
  const requests = [];
  await context.route("**/api/ramble?**", route => {
    const url = new URL(route.request().url());
    requests.push(url.searchParams.get("date"));
    return route.fulfill({ json: list(url.searchParams.get("date")) });
  });
  const page = await context.newPage();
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

async function makeBetsChat(page, name) {
  await chatRow(page, name).click({ button: "right" });
  await page.click('#chatContextMenu [data-chat-action="bets"]');
  await page.waitForFunction(chat => window.document.querySelector(".toast")?.textContent.includes(`${chat} is the Bets chat`), name);
}

async function send(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(sent)), text);
}

const shown = page => page.$$eval("#messageList [data-message-id]:not(.batch-divider)", items => items.map(item => ({
  text: item.querySelector(".message-text")?.textContent.trim(),
  tag: item.querySelector(".ramble-tag")?.textContent.trim() || null,
  ofGame: item.classList.contains("ramble-of-game")
})));

async function tapChip(page, selector) {
  await page.click(selector);
}

test("SC-39: tie 3 messages to a game and 2 to one of its bets; the bet view shows 5 with the 3 marked, the game view 5; reload, a fresh device and the address show the same", async t => {
  const server = await startApp(t);
  const { page, requests, errors } = await openDevice(t, server);
  await openChat(page, "NBA");
  assert.equal(await page.isVisible("#rambleBar"), false, "no chips before NBA is the Bets chat");
  await makeBetsChat(page, "NBA");
  await page.waitForSelector(`#rambleGames [data-ramble-game="${GAME.key}"]`);
  assert.equal(requests.length, 1, "the list is asked for once when the Bets chat opens");

  await send(page, "plain before any chip");
  await tapChip(page, `[data-ramble-game="${GAME.key}"]`);
  assert.equal(await page.getAttribute(`[data-ramble-game="${GAME.key}"]`, "aria-pressed"), "true");
  assert.equal(await page.isVisible(`#rambleBets [data-ramble-bet="${BET.id}"]`), true, "the game's bets show under it");
  assert.equal(await page.getAttribute("#messageInput", "placeholder"), `About ${GAME.name}`);
  for (const text of ["game one", "game two", "game three"]) await send(page, text);
  await tapChip(page, `[data-ramble-bet="${BET.id}"]`);
  for (const text of ["bet one", "bet two"]) await send(page, text);
  await tapChip(page, `[data-ramble-bet="${BET.id}"]`); // back to the whole game
  await tapChip(page, `[data-ramble-game="${GAME.key}"]`); // off: a plain message
  await send(page, "plain after");
  assert.equal(requests.length, 1, "sending tied messages asks for nothing more");

  const all = await shown(page);
  assert.deepEqual(all.map(item => [item.text, item.tag]), [
    ["plain before any chip", null],
    ["game one", `Game${GAME.name}`], ["game two", `Game${GAME.name}`], ["game three", `Game${GAME.name}`],
    ["bet one", `Bet${BET.text}`], ["bet two", `Bet${BET.text}`],
    ["plain after", null]
  ]);

  const checkViews = async (p, how) => {
    // The bet's view: its 2 messages and the game's 3, marked as the game's, in time order.
    await p.locator("#messageList .ramble-tag", { hasText: BET.text }).first().click();
    await p.click("#retagPicker [data-retag-show]"); // SC-46: the tag opens the change picker; Show opens the view
    await p.waitForSelector("#rambleViewStatus:not([hidden])");
    let view = await shown(p);
    assert.deepEqual(view.map(item => item.text), ["game one", "game two", "game three", "bet one", "bet two"], how);
    assert.deepEqual(view.filter(item => item.ofGame).map(item => item.text), ["game one", "game two", "game three"], how);
    assert.match(await p.textContent("#rambleViewStatus"), /Bet\s*Jokic 10\+ assists\s*5 messages · 3 of the game/);
    // The game's view: all 5.
    await p.locator("#messageList .ramble-tag", { hasText: GAME.name }).first().click();
    await p.click("#retagPicker [data-retag-show]"); // SC-46: the tag opens the change picker; Show opens the view
    await p.waitForFunction(() => document.querySelector("#rambleViewKind").textContent === "Game");
    view = await shown(p);
    assert.deepEqual(view.map(item => item.text), ["game one", "game two", "game three", "bet one", "bet two"], how);
    assert.equal(view.filter(item => item.ofGame).length, 0);
    await p.click("#closeRambleView");
    await p.waitForSelector("#rambleViewStatus", { state: "hidden" });
    assert.equal((await shown(p)).length, 7, how);
  };
  await checkViews(page, "first device");

  // "show" on a chip opens the same views.
  await tapChip(page, `[data-ramble-game="${GAME.key}"]`);
  await page.click('[data-ramble-show="game"]');
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal((await shown(page)).length, 5);
  await tapChip(page, `[data-ramble-bet="${BET.id}"]`);
  await page.click('[data-ramble-show="bet"]');
  await page.waitForFunction(() => document.querySelector("#rambleViewKind").textContent === "Bet");
  assert.equal((await shown(page)).filter(item => item.ofGame).length, 3);
  // Escape goes back to the whole chat.
  await page.keyboard.press("Escape");
  await page.waitForSelector("#rambleViewStatus", { state: "hidden" });

  // A message sent in a view that it does not belong to is stored, and shows once the view closes.
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await checkViews(page, "after reload");
  assert.equal(await page.getAttribute(`[data-ramble-bet="${BET.id}"]`, "aria-pressed"), "true", "what is on stays on after a reload");

  // A fresh device, opened straight on bettracker's ramble links.
  const date = await page.evaluate(() => SelfChatAppCore.rambleDayOf());
  const fresh = await openDevice(t, server, { path: `/?ramble=${encodeURIComponent(`bet:${BET.id}`)}` });
  await fresh.page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal(await fresh.page.textContent("#activeChatName"), "NBA");
  let view = await shown(fresh.page);
  assert.deepEqual(view.map(item => item.text), ["game one", "game two", "game three", "bet one", "bet two"]);
  assert.equal(view.filter(item => item.ofGame).length, 3);
  assert.equal(new URL(fresh.page.url()).search, "", "the address is cleared once opened");
  await checkViews(fresh.page, "fresh device");

  const byGame = await openDevice(t, server, { path: `/?${new URLSearchParams({ ramble: `game:${date}:${GAME.key}` })}` });
  await byGame.page.waitForSelector("#rambleViewStatus:not([hidden])");
  view = await shown(byGame.page);
  assert.equal(view.length, 5);
  assert.equal(await byGame.page.textContent("#rambleViewTitle"), GAME.name);

  assert.deepEqual([...errors, ...fresh.errors, ...byGame.errors], []);
});

test("SC-39: a tag still reads right when the bet is gone from bettracker's list; the view works from the message alone", async t => {
  const server = await startApp(t);
  let list = listFor;
  const device = await openDevice(t, server, { list: date => list(date) });
  await openChat(device.page, "NBA");
  await makeBetsChat(device.page, "NBA");
  await tapChip(device.page, `[data-ramble-game="${GAME.key}"]`);
  await tapChip(device.page, `[data-ramble-bet="${BET.id}"]`);
  await send(device.page, "about the bet");
  list = date => ({ date, games: [] }); // deleted in bettracker
  await device.page.click("[data-ramble-refresh]");
  await device.page.waitForFunction(() => document.querySelector(".ramble-status")?.textContent === "No games with a bet today" || document.querySelectorAll("[data-ramble-game]").length === 1);
  const fresh = await openDevice(t, server, { list: date => ({ date, games: [] }), path: `/?ramble=bet:${BET.id}` });
  await fresh.page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal(await fresh.page.textContent("#rambleViewTitle"), BET.text);
  assert.deepEqual((await shown(fresh.page)).map(item => [item.text, item.tag]), [["about the bet", `Bet${BET.text}`]]);
});

test("SC-39: a chat that is not the Bets chat asks for no list, shows no chips and ties nothing", async t => {
  const server = await startApp(t);
  const { page, requests } = await openDevice(t, server);
  await openChat(page, "NBA");
  await makeBetsChat(page, "NBA");
  await tapChip(page, `[data-ramble-game="${GAME.key}"]`);
  assert.equal(requests.length, 1);
  await openChat(page, "Soccer");
  assert.equal(await page.isVisible("#rambleBar"), false);
  assert.equal(await page.getAttribute("#messageInput", "placeholder"), "Type a message");
  await send(page, "soccer take");
  assert.equal((await shown(page))[0].tag, null);
  const stored = await page.evaluate(() => state.messages.find(message => message.text === "soccer take"));
  assert.equal(stored.ramble, undefined);
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await openChat(page, "Soccer");
  await page.waitForTimeout(300);
  assert.equal(requests.length, 1, "opening and reloading a chat that is not the Bets chat made no request for the list");
  await openChat(page, "NBA");
  await page.waitForFunction(() => document.querySelector("[data-ramble-game]"));
  // The chips draw from the kept list at once; the request follows.
  for (const deadline = Date.now() + 5000; requests.length < 2 && Date.now() < deadline;) await page.waitForTimeout(50);
  await page.waitForTimeout(300);
  assert.equal(requests.length, 2, "opening the Bets chat again asks once");
  // Only one chat is the Bets chat.
  await makeBetsChat(page, "Soccer");
  assert.deepEqual(await page.evaluate(() => state.chats.filter(chat => chat.bets).map(chat => chat.name)), ["Soccer"]);
});

test("SC-39: phone width: the chips are one thumb-sized row that scrolls sideways; the page never scrolls sideways", async t => {
  const server = await startApp(t);
  const many = date => ({ date, games: Array.from({ length: 12 }, (_, i) => ({ key: `game-${i}`, sport: "Basketball", name: `Team number ${i} @ Other team ${i}`, bets: [{ id: `bet-${i}`, kind: "bet", text: `A rather long bet name number ${i} over 100.5`, odds: "1.90", settled: false }] })) });
  const { page, errors } = await openDevice(t, server, { viewport: { width: 360, height: 760 }, touch: true, list: many });
  if (await page.isVisible("#backToChatsButton")) await page.tap("#backToChatsButton");
  // What a long press does (app.js turns it into this event, with the finger's position).
  await chatRow(page, "NBA").evaluate(row => row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 120, clientY: 200 })));
  await page.tap('#chatContextMenu [data-chat-action="bets"]');
  await chatRow(page, "NBA").tap();
  await page.waitForSelector('[data-ramble-game="game-0"]');
  await page.tap('[data-ramble-game="game-0"]');
  await page.waitForSelector('[data-ramble-bet="bet-0"]');
  const sizes = await page.evaluate(() => {
    const row = document.querySelector("#rambleGames");
    const chip = document.querySelector("[data-ramble-game]").getBoundingClientRect();
    return {
      pageWidth: document.scrollingElement.scrollWidth, viewport: innerWidth,
      rowScrolls: row.scrollWidth > row.clientWidth, rowRight: row.getBoundingClientRect().right,
      chipHeight: chip.height, rows: new Set([...row.querySelectorAll(".ramble-chip")].map(item => Math.round(item.getBoundingClientRect().top))).size
    };
  });
  assert.ok(sizes.pageWidth <= sizes.viewport, `page ${sizes.pageWidth} wider than ${sizes.viewport}`);
  assert.ok(sizes.rowRight <= sizes.viewport);
  assert.equal(sizes.rowScrolls, true);
  assert.equal(sizes.rows, 1, "one row");
  assert.ok(sizes.chipHeight >= 40, `chip ${sizes.chipHeight}px high`);
  await page.fill("#messageInput", "phone ramble");
  await page.tap("#sendButton");
  await page.waitForSelector("#messageList .ramble-tag");
  const after = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(after <= sizes.viewport);
  assert.deepEqual(errors, []);
});

// SC-43 (bettracker BT-113): the feed carries the whole NBA slate. Games with a bet first, then the
// others in tip-off order and a quieter style; a ramble can be tied to any of them; one row.
test("SC-43: 2 games with a bet and 9 others show 11 chips in that order, the 9 quieter; a message ties to a game with no bet; an old feed still works", async t => {
  const server = await startApp(t);
  const others = ["Raptors @ Hornets", "Heat @ Knicks", "Bulls @ Pistons", "Hawks @ Magic", "Bucks @ Pacers", "Jazz @ Suns", "Kings @ Clippers", "Spurs @ Thunder", "Nets @ Wizards"];
  const slate = date => ({
    date, nbaSchedule: "ok",
    games: [
      // bettracker sends the bet games first; one other is put first here to prove the app orders them too
      { key: "nba|raptors|hornets", sport: "NBA", name: others[0], hasBet: false, bets: [] },
      ...listFor(date).games.map(game => ({ ...game, hasBet: true })),
      ...others.slice(1).map(name => ({ key: `nba|${name}`, sport: "NBA", name, hasBet: false, bets: [] }))
    ]
  });
  const { page, errors } = await openDevice(t, server, { list: slate });
  await openChat(page, "NBA");
  await makeBetsChat(page, "NBA");
  await page.waitForSelector("#rambleGames [data-ramble-game]");
  const chips = await page.$$eval("#rambleGames .ramble-chip-group", groups => groups.map(group => ({
    name: group.querySelector(".ramble-chip").textContent, quiet: group.classList.contains("no-bet"),
    top: Math.round(group.getBoundingClientRect().top), color: getComputedStyle(group.querySelector(".ramble-chip")).color
  })));
  assert.deepEqual(chips.map(chip => chip.name), ["Nuggets @ Lakers", "Celtics @ Warriors", ...others]);
  assert.deepEqual(chips.map(chip => chip.quiet), [false, false, ...others.map(() => true)]);
  assert.notEqual(chips[0].color, chips[2].color, "a game with no bet is drawn quieter");
  assert.equal(new Set(chips.map(chip => chip.top)).size, 1, "one row");
  assert.equal(await page.evaluate(() => { const row = document.querySelector("#rambleGames"); return row.scrollWidth > row.clientWidth; }), true, "the row scrolls sideways");

  await tapChip(page, '[data-ramble-game="nba|Heat @ Knicks"]');
  assert.equal(await page.isVisible("#rambleBets"), false, "a game with no bet has no bets row");
  assert.equal(await page.getAttribute("#messageInput", "placeholder"), "About Heat @ Knicks");
  await send(page, "knicks look tired");
  assert.equal((await shown(page)).find(item => item.text === "knicks look tired").tag, "GameHeat @ Knicks");
  const stored = await page.evaluate(() => state.messages.find(message => message.text === "knicks look tired").ramble);
  assert.equal(stored.game, "nba|Heat @ Knicks");
  assert.deepEqual(errors, []);

  // The feed before BT-113: no hasBet, no nbaSchedule: the row is what it was (every chip a bet game).
  const old = await openDevice(t, server, { list: listFor });
  await openChat(old.page, "NBA");
  await old.page.waitForSelector("#rambleGames [data-ramble-game]");
  assert.deepEqual(await old.page.$$eval("#rambleGames .ramble-chip-group", groups => groups.map(group => [group.textContent, group.classList.contains("no-bet")])),
    [["Nuggets @ Lakers", false], ["Celtics @ Warriors", false]]);
  assert.deepEqual(old.errors, []);
});
