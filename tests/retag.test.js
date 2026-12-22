const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, request } = require("./helpers");

// SC-46: in the Bets chat a sent message's game or bet can be changed: a click on its tag, or
// "Change game / bet" ("Add game / bet" when it has none) in its menu, opens the day's games and
// bets; Save or None rewrites only the message's `ramble` field. The message leaves the old view
// and shows in the new one at once, and after a reload. Offline the action is disabled.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const LAKERS = { key: "nba|nuggets|lakers", sport: "NBA", name: "Nuggets @ Lakers" };
const WARRIORS = { key: "nba|celtics|warriors", sport: "NBA", name: "Celtics @ Warriors" };
const BET_A = { id: "bet-jokic", kind: "bet", text: "Jokic 10+ assists", odds: "1.90", settled: false };
const BET_B = { id: "bet-tatum", kind: "bet", text: "Tatum 30+", odds: "2.40", settled: false };
const listFor = date => ({ date, games: [{ ...LAKERS, bets: [BET_A] }, { ...WARRIORS, bets: [BET_B] }] });

async function openApp(t, { viewport = { width: 1366, height: 850 }, touch = false } = {}) {
  const root = tempDir("retag");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, hasTouch: touch, isMobile: touch });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.route("**/api/ramble?**", route => route.fulfill({ json: listFor(new URL(route.request().url()).searchParams.get("date")) }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.locator('[data-chat-open-id]:has(.chat-row-name:text-is("NBA"))').click();
  await page.waitForFunction(() => document.querySelector("#activeChatName")?.textContent === "NBA");
  if (viewport.width !== 1366) {
    await page.setViewportSize(viewport);
    await page.waitForSelector("#messageInput", { state: "visible" });
  }
  await page.evaluate(async () => {
    SelfChatAppCore.setChatPower("bets", state.chats, state.chats.find(chat => chat.name === "NBA").id, true, new Date().toISOString(), state.messages);
    await saveState();
    render();
  });
  await page.waitForSelector(`#rambleGames [data-ramble-game="${LAKERS.key}"]`);
  return { page, errors, stored: async () => (await request(server, "GET", "/api/state")).json.state };
}

async function send(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(sent => [...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes(sent)), text);
}

const bubble = (page, text) => page.locator(`#messageList [data-message-id]:has(.message-text:text-is("${text}"))`);
const tagOf = (page, text) => bubble(page, text).evaluate(article => article.querySelector(".ramble-tag")?.textContent.trim() ?? null);
const shownTexts = page => page.$$eval("#messageList [data-message-id] .message-text", items => items.map(item => item.textContent.trim()));

async function openView(page, view) {
  await page.evaluate(view => openRambleView(view), view);
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
}

test("SC-46: a message tied to bet A is changed to bet B by its tag: it leaves A's view at once, shows in B's, also after a reload", async t => {
  const { page, errors, stored } = await openApp(t);
  await page.click(`[data-ramble-game="${LAKERS.key}"]`);
  await page.click(`[data-ramble-bet="${BET_A.id}"]`);
  await send(page, "jokic is cooking");
  await send(page, "stays on A");
  assert.equal(await tagOf(page, "jokic is cooking"), `Bet${BET_A.text}`);

  // In A's view, change the first message to bet B of the other game.
  await openView(page, { kind: "bet", bet: BET_A.id });
  assert.deepEqual(await shownTexts(page), ["jokic is cooking", "stays on A"]);
  await bubble(page, "jokic is cooking").locator(".ramble-tag").click();
  await page.waitForSelector("#retagPicker:not([hidden])");
  assert.equal(await page.getAttribute(`#retagPicker [data-retag-game="${LAKERS.key}"]`, "aria-pressed"), "true", "the picker starts on the message's own game");
  assert.equal(await page.getAttribute(`#retagPicker [data-retag-bet="${BET_A.id}"]`, "aria-pressed"), "true", "and on its bet");
  await page.click(`#retagPicker [data-retag-game="${WARRIORS.key}"]`);
  assert.equal(await page.locator(`#retagPicker [data-retag-bet="${BET_A.id}"]`).count(), 0, "the bets row follows the game picked");
  await page.click(`#retagPicker [data-retag-bet="${BET_B.id}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForSelector("#retagPicker", { state: "hidden" });
  await page.waitForFunction(() => ![...document.querySelectorAll("#messageList .message-text")].some(item => item.textContent.includes("jokic is cooking")));
  assert.deepEqual(await shownTexts(page), ["stays on A"], "it leaves A's view at once");
  assert.match(await page.textContent("#rambleViewCount"), /^1 message/);

  await openView(page, { kind: "bet", bet: BET_B.id });
  assert.deepEqual(await shownTexts(page), ["jokic is cooking"]);
  assert.equal(await tagOf(page, "jokic is cooking"), `Bet${BET_B.text}`);
  const message = (await stored()).messages.find(item => item.text === "jokic is cooking");
  assert.deepEqual({ game: message.ramble.game, gameName: message.ramble.gameName, bet: message.ramble.bet, betText: message.ramble.betText },
    { game: WARRIORS.key, gameName: WARRIORS.name, bet: BET_B.id, betText: BET_B.text }, "stored on the server");
  assert.equal(message.editedAt, null, "no edited mark");

  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await openView(page, { kind: "bet", bet: BET_A.id });
  assert.deepEqual(await shownTexts(page), ["stays on A"], "after a reload, not under A");
  await openView(page, { kind: "bet", bet: BET_B.id });
  assert.deepEqual(await shownTexts(page), ["jokic is cooking"], "after a reload, under B");
  assert.equal(await bubble(page, "jokic is cooking").locator(".message-edited, .edited-label").count(), 0);

  // The picker's Show button opens the tag's view, as the tag did before.
  await page.click("#closeRambleView");
  await bubble(page, "stays on A").locator(".ramble-tag").click();
  await page.click("#retagPicker [data-retag-show]");
  await page.waitForFunction(() => document.querySelector("#rambleViewTitle")?.textContent === "Jokic 10+ assists");
  assert.deepEqual(errors, []);
});

test("SC-46: the menu adds a game to a plain message, changes it, removes it (None); Escape and Cancel change nothing; pictures, stickers and several selected messages too", async t => {
  const { page, errors, stored } = await openApp(t);
  await send(page, "plain one");
  await send(page, "plain two");
  assert.equal(await tagOf(page, "plain one"), null);

  const menu = async text => {
    await bubble(page, text).click({ button: "right" });
    await page.waitForSelector("#messageContextMenu:not([hidden])");
    return page.locator('#messageContextMenu [data-action="retag"]');
  };
  let item = await menu("plain one");
  assert.equal(await item.textContent(), "Add game / bet");
  await item.click();
  await page.waitForSelector("#retagPicker:not([hidden])");
  assert.equal(await page.isDisabled("#retagPicker [data-retag-save]"), true, "nothing picked yet");
  assert.equal(await page.locator("#retagPicker [data-retag-none]").count(), 0, "no None for a message with no tag");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#retagPicker", { state: "hidden" });

  item = await menu("plain one");
  await item.click();
  await page.click(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.click("#retagPicker [data-retag-cancel]");
  assert.equal(await tagOf(page, "plain one"), null, "Cancel changes nothing");

  // game only
  item = await menu("plain one");
  await item.click();
  await page.click(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelector("#messageList .ramble-tag"));
  assert.equal(await tagOf(page, "plain one"), `Game${LAKERS.name}`);
  // the bet only (same game)
  item = await menu("plain one");
  assert.equal(await item.textContent(), "Change game / bet");
  await item.click();
  await page.click(`#retagPicker [data-retag-bet="${BET_A.id}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(text => document.querySelector("#messageList .ramble-tag-bet")?.textContent.includes(text), BET_A.text);
  // None
  item = await menu("plain one");
  await item.click();
  await page.click("#retagPicker [data-retag-none]");
  await page.waitForFunction(() => !document.querySelector("#messageList .ramble-tag"));
  const plain = (await stored()).messages.find(message => message.text === "plain one");
  assert.equal("ramble" in plain, false, "None removes the field");
  assert.equal(plain.editedAt, null);

  // Several selected messages in one go.
  await page.evaluate(() => {
    state.messages.filter(message => message.text === "plain one" || message.text === "plain two").forEach(message => selectedMessageIds.add(message.id));
    updateSelectionUi();
  });
  item = await menu("plain two");
  assert.equal(await item.textContent(), "Change game / bet of 2 messages");
  await item.click();
  await page.click(`#retagPicker [data-retag-game="${WARRIORS.key}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .ramble-tag").length === 2);
  const both = (await stored()).messages.filter(message => message.text?.startsWith("plain "));
  assert.deepEqual(both.map(message => message.ramble?.game), [WARRIORS.key, WARRIORS.key]);
  await page.keyboard.press("Escape");

  // A sticker and a picture with a caption.
  await page.click("#stickerButton");
  await page.locator("#stickerGrid [data-sticker-id]").first().click();
  await page.waitForSelector("#messageList .sticker-message");
  await page.locator("#messageList .sticker-message").last().click({ button: "right" });
  await page.click('#messageContextMenu [data-action="retag"]');
  await page.click(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelector("#messageList .sticker-message .ramble-tag"));

  const b64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120; canvas.height = 80;
    canvas.getContext("2d").fillRect(0, 0, 120, 80);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.setInputFiles("#imageInput", [{ name: "a.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") }]);
  await page.fill("#messageInput", "pic caption");
  await page.press("#messageInput", "Enter");
  const pictureMessage = page.locator('#messageList .image-message:has(.image-caption:text-is("pic caption"))');
  await pictureMessage.waitFor();
  await pictureMessage.locator(".image-caption").click({ button: "right" });
  await page.click('#messageContextMenu [data-action="retag"]');
  await page.click(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.click(`#retagPicker [data-retag-bet="${BET_A.id}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await pictureMessage.locator(".ramble-tag-bet").waitFor();
  const saved = await stored();
  assert.equal(saved.messages.find(message => message.type === "sticker").ramble.game, LAKERS.key);
  assert.equal(saved.messages.find(message => message.caption === "pic caption").ramble.bet, BET_A.id);
  assert.deepEqual(errors, []);
});

test("SC-46: offline the menu entry is disabled with the hint, and the tag's picker cannot save (its Show still works)", async t => {
  const { page, errors, stored } = await openApp(t);
  await page.click(`[data-ramble-game="${LAKERS.key}"]`);
  await send(page, "tied while online");
  await page.evaluate(() => setServerReachable(false));

  await bubble(page, "tied while online").click({ button: "right" });
  const item = page.locator('#messageContextMenu [data-action="retag"]');
  assert.equal(await item.isDisabled(), true);
  assert.equal(await item.getAttribute("title"), "Needs a connection");
  await page.keyboard.press("Escape");

  await bubble(page, "tied while online").locator(".ramble-tag").click();
  await page.waitForSelector("#retagPicker:not([hidden])");
  assert.match(await page.textContent("#retagPicker .retag-blocked"), /needs a connection/);
  assert.equal(await page.isDisabled("#retagPicker [data-retag-save]"), true);
  assert.equal(await page.isDisabled("#retagPicker [data-retag-none]"), true);
  // Back online: the open picker can save again.
  await page.evaluate(() => setServerReachable(true));
  assert.equal(await page.isDisabled("#retagPicker [data-retag-none]"), false);
  await page.evaluate(() => setServerReachable(false));
  await page.click("#retagPicker [data-retag-show]");
  await page.waitForSelector("#rambleViewStatus:not([hidden])");
  assert.equal((await stored()).messages.find(message => message.text === "tied while online").ramble.game, LAKERS.key, "nothing changed");
  assert.deepEqual(errors.filter(text => !/not reachable/.test(text)), []);
});

test("SC-46: phone width: a tap on the tag opens the picker as a sheet inside the screen; every game reachable; saving works", async t => {
  const { page, errors } = await openApp(t, { viewport: { width: 390, height: 780 }, touch: true });
  await page.tap(`[data-ramble-game="${LAKERS.key}"]`);
  await send(page, "from the phone");
  await bubble(page, "from the phone").locator(".ramble-tag").tap();
  await page.waitForSelector("#retagPicker.sheet:not([hidden])");
  const box = await page.locator("#retagPicker").boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390.5 && box.y >= 0 && box.y + box.height <= 780.5, JSON.stringify(box));
  for (const game of [LAKERS, WARRIORS]) assert.equal(await page.locator(`#retagPicker [data-retag-game="${game.key}"]`).isVisible(), true);
  await page.tap(`#retagPicker [data-retag-game="${WARRIORS.key}"]`);
  await page.tap("#retagPicker [data-retag-save]");
  await page.waitForFunction(text => document.querySelector("#messageList .ramble-tag")?.textContent.includes(text), WARRIORS.name);
  assert.deepEqual(errors, []);
});

// ---- SC-52: the selection bar's "Game / bet" button ----------------------------------------------

async function selectMessages(page, texts) {
  await bubble(page, texts[0]).click({ button: "right" });
  await page.click('#messageContextMenu [data-action="select"]');
  for (const text of texts.slice(1)) await bubble(page, text).click({ modifiers: ["Control"] });
  await page.waitForFunction(count => document.querySelector("#selectionCount")?.textContent === `${count} selected`, texts.length);
}

test("SC-52: three selected messages get one game from the selection bar's button, before Move; it is absent in a normal chat and in All Messages", async t => {
  const { page, errors, stored } = await openApp(t);
  for (const text of ["one", "two", "three", "left alone"]) await send(page, text);
  await selectMessages(page, ["three", "one", "two"]);
  const button = page.locator("#retagSelectedButton");
  assert.equal(await button.isVisible(), true);
  assert.equal(await button.textContent(), "Game / bet");
  assert.equal(await button.evaluate(item => item.nextElementSibling.id), "moveSelectedButton");
  await button.click();
  await page.waitForSelector("#retagPicker:not([hidden])");
  assert.match(await page.textContent("#retagPicker .retag-head"), /Game or bet of 3 messages/);

  // Cancel changes nothing and keeps the selection.
  await page.click("#retagPicker [data-retag-cancel]");
  assert.equal(await page.textContent("#selectionCount"), "3 selected");
  assert.equal(await page.locator("#messageList .ramble-tag").count(), 0);

  await button.click();
  await page.click(`#retagPicker [data-retag-game="${WARRIORS.key}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .ramble-tag").length === 3);
  await page.waitForSelector("#selectionBar", { state: "hidden" });
  for (const text of ["one", "two", "three"]) assert.equal(await tagOf(page, text), `Game${WARRIORS.name}`);
  assert.equal(await tagOf(page, "left alone"), null);
  const saved = (await stored()).messages;
  for (const text of ["one", "two", "three"]) {
    const message = saved.find(item => item.text === text);
    assert.equal(message.ramble.game, WARRIORS.key);
    assert.equal(message.editedAt, null);
  }

  // A game's view: messages changed to another game leave it, and none stays selected out of sight.
  await openView(page, { kind: "game", date: saved.find(item => item.text === "one").ramble.date, game: WARRIORS.key });
  await selectMessages(page, ["one", "two"]);
  await button.click();
  await page.click(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.click("#retagPicker [data-retag-save]");
  await page.waitForFunction(() => document.querySelectorAll("#messageList [data-message-id]").length === 1);
  assert.deepEqual(await shownTexts(page), ["three"]);
  assert.equal(await page.evaluate(() => selectedMessageIds.size), 0);
  await page.click("#closeRambleView");

  // All Messages, then a chat that is not the Bets chat.
  await page.evaluate(() => { selectedMessageIds.add(state.messages[0].id); updateSelectionUi(); });
  assert.equal(await button.isVisible(), true);
  await page.evaluate(() => { globalViewOpen = true; updateSelectionUi(); });
  assert.equal(await page.isVisible("#selectionBar"), true);
  assert.equal(await button.isVisible(), false);
  await page.evaluate(() => { globalViewOpen = false; clearMessageSelection(); });
  await page.locator('[data-chat-open-id]:not(:has(.chat-row-name:text-is("NBA")))').first().click();
  await page.waitForFunction(() => document.querySelector("#activeChatName")?.textContent !== "NBA");
  await send(page, "elsewhere");
  await selectMessages(page, ["elsewhere"]);
  assert.equal(await page.isVisible("#moveSelectedButton"), true);
  assert.equal(await button.isVisible(), false);
  assert.deepEqual(errors, []);
});

test("SC-52: offline the button is disabled with the hint, and works again when the connection returns", async t => {
  const { page } = await openApp(t);
  await send(page, "one");
  await selectMessages(page, ["one"]);
  const button = page.locator("#retagSelectedButton");
  assert.equal(await button.isDisabled(), false);
  await page.evaluate(() => setServerReachable(false));
  assert.equal(await button.isDisabled(), true);
  assert.equal(await button.getAttribute("title"), "Needs a connection");
  await page.evaluate(() => setServerReachable(true));
  assert.equal(await button.isDisabled(), false);
  assert.equal(await button.getAttribute("title"), "");
});

test("SC-52: phone width: every selection bar button is inside the screen and the picker opens as a sheet", async t => {
  const { page, errors } = await openApp(t, { viewport: { width: 360, height: 780 }, touch: true });
  await send(page, "one");
  await page.evaluate(() => { selectedMessageIds.add(state.messages.find(item => item.text === "one").id); updateSelectionUi(); });
  for (const box of await page.$$eval("#selectionBar button:not([hidden])", items => items.map(item => item.getBoundingClientRect().toJSON()))) {
    assert.ok(box.left >= 0 && box.right <= 360.5, JSON.stringify(box));
  }
  await page.tap("#retagSelectedButton");
  await page.waitForSelector("#retagPicker.sheet:not([hidden])");
  await page.tap(`#retagPicker [data-retag-game="${LAKERS.key}"]`);
  await page.tap("#retagPicker [data-retag-save]");
  await page.waitForSelector("#messageList .ramble-tag");
  await page.waitForSelector("#selectionBar", { state: "hidden" });
  assert.deepEqual(errors, []);
});
