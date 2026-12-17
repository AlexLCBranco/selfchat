const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-47: the Bets chat's games row (and the bets row under it) never hides a game: ‹ › arrows at
// its ends show when chips are hidden on that side, the mouse wheel scrolls it sideways, it can be
// dragged, and on the phone it swipes; a thin bar shows while it scrolls. The active game's chip is
// brought into view when it becomes active and when the chat opens. The reload button stays at the
// left. The row never gets taller.

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

const NAMES = ["Wizards @ Celtics", "Jazz @ Bulls", "Heat @ Grizzlies", "Raptors @ Hornets", "Bucks @ Pacers", "Kings @ Clippers",
  "Spurs @ Thunder", "Nets @ Knicks", "Hawks @ Magic", "Suns @ Pelicans", "Pistons @ Cavaliers", "Mavericks @ Timberwolves"];
const twelve = date => ({
  date, nbaSchedule: "ok",
  games: NAMES.map((name, i) => ({
    key: `g${i}`, sport: "NBA", name, hasBet: i < 2,
    bets: i === 1 ? Array.from({ length: 8 }, (_, b) => ({ id: `b${b}`, kind: "bet", text: `Anthony Edwards over ${20 + b}.5 points and rebounds`, odds: "1.90", settled: false })) : []
  }))
});
const two = date => ({ ...twelve(date), games: twelve(date).games.slice(0, 2) });

async function openApp(t, { width = 1366, height = 850, touch = false, list = twelve } = {}) {
  const root = tempDir("ramble-scroll");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, hasTouch: touch, isMobile: touch });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  let current = list;
  await context.route("**/api/ramble?**", route => route.fulfill({ json: current(new URL(route.request().url()).searchParams.get("date")) }));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error") errors.push(entry.text()); });
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.locator('[data-chat-open-id]:has(.chat-row-name:text-is("NBA"))').click();
  await page.waitForFunction(() => document.querySelector("#activeChatName")?.textContent === "NBA");
  if (width !== 1366) {
    await page.setViewportSize({ width, height });
    await page.waitForSelector("#messageInput", { state: "visible" });
  }
  await page.evaluate(async () => {
    SelfChatAppCore.setChatPower("bets", state.chats, "nba", true, new Date().toISOString(), state.messages);
    await saveState();
    render();
  });
  await page.waitForSelector('[data-ramble-game="g0"]');
  return { page, errors, setList: next => { current = next; } };
}

// The part of the row that can be seen: the row's box less any arrow shown over it.
const visibleOf = (page, rowId, selector) => page.evaluate(({ rowId, selector }) => {
  const row = document.getElementById(rowId);
  const box = row.getBoundingClientRect();
  let left = box.left, right = box.right;
  const wrap = row.closest(".ramble-scroll");
  for (const arrow of wrap?.querySelectorAll(".ramble-arrow") || []) {
    if (arrow.hidden || getComputedStyle(arrow).display === "none" || getComputedStyle(arrow).visibility === "hidden") continue;
    const a = arrow.getBoundingClientRect();
    if (a.left <= box.left + 1) left = Math.max(left, a.right);
    else right = Math.min(right, a.left);
  }
  const chip = document.querySelector(selector).getBoundingClientRect();
  return { inside: chip.left >= left - 0.5 && chip.right <= right + 0.5, chipLeft: chip.left, chipRight: chip.right, left, right };
}, { rowId, selector });

const arrows = (page, rowId) => page.evaluate(rowId => {
  const wrap = document.getElementById(rowId).closest(".ramble-scroll");
  const shown = side => {
    const arrow = wrap?.querySelector(`.ramble-arrow[data-side="${side}"]`);
    return Boolean(arrow && !arrow.hidden && getComputedStyle(arrow).display !== "none");
  };
  return { left: shown("left"), right: shown("right") };
}, rowId);

const stripHeight = page => page.evaluate(() => Math.round(document.querySelector("#rambleGames").closest(".ramble-strip, .ramble-row").getBoundingClientRect().height));
const scrollLeft = (page, rowId = "rambleGames") => page.evaluate(id => document.getElementById(id).scrollLeft, rowId);

test("SC-47: desktop 1366px, 12 games: the last chip is reached with the arrow, the wheel and a drag; the reload button stays; the row is no taller", async t => {
  const { page, errors } = await openApp(t);
  const height = await stripHeight(page);
  const refreshX = (await page.locator("[data-ramble-refresh]").boundingBox()).x;
  const first = await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]');
  assert.equal(first.inside, false, `the last game starts hidden ${JSON.stringify(first)} ${await page.evaluate(() => { const r = document.getElementById("rambleGames"); return [r.scrollWidth, r.clientWidth, r.scrollLeft]; })}`);
  assert.deepEqual(await arrows(page, "rambleGames"), { left: false, right: true });

  // The arrow.
  for (let i = 0; i < 12 && !(await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside; i++) {
    await page.click('.ramble-arrow[data-side="right"]');
    await page.waitForTimeout(450);
  }
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside, true, "the arrow reaches the last game");
  assert.deepEqual(await arrows(page, "rambleGames"), { left: true, right: false });
  assert.equal(await stripHeight(page), height, "no taller while scrolled (the thin bar included)");
  await page.click('.ramble-arrow[data-side="left"]');
  await page.waitForSelector(".ramble-strip .ramble-scrollbar.show", { timeout: 2000 });
  assert.equal(await stripHeight(page), height, "the thin bar shows while it moves, and adds no height");
  await page.waitForSelector(".ramble-strip .ramble-scrollbar:not(.show)", { timeout: 3000 });
  for (let i = 0; i < 3 && !(await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside; i++) {
    await page.click('.ramble-arrow[data-side="right"]');
    await page.waitForTimeout(450);
  }
  assert.equal((await page.locator("[data-ramble-refresh]").boundingBox()).x, refreshX, "the reload button stays at the left");
  await page.click('[data-ramble-game="g11"]');
  assert.equal(await page.getAttribute('[data-ramble-game="g11"]', "aria-pressed"), "true");
  await page.click('[data-ramble-game="g11"]'); // off again

  // The wheel (a mouse's up/down wheel) over the row.
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  await page.waitForTimeout(100);
  const box = await page.locator("#rambleGames").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 300);
  await page.waitForTimeout(400);
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside, true, "the wheel reaches the last game");
  await page.click('[data-ramble-game="g11"]');
  assert.equal(await page.getAttribute('[data-ramble-game="g11"]', "aria-pressed"), "true");
  await page.click('[data-ramble-game="g11"]');

  // A drag, starting on a chip: the row moves, and the chip is not switched on by the drag.
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  await page.waitForTimeout(100);
  const start = await page.locator('[data-ramble-game="g4"]').boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  for (let x = 0; x <= 900; x += 60) await page.mouse.move(start.x + start.width / 2 - x, start.y + start.height / 2);
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert.ok(await scrollLeft(page) > 300, "the drag scrolled the row");
  assert.equal(await page.getAttribute('[data-ramble-game="g4"]', "aria-pressed"), "false", "a drag is not a tap");
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside, true, "the drag reaches the last game");
  await page.click('[data-ramble-game="g11"]');
  assert.equal(await page.getAttribute('[data-ramble-game="g11"]', "aria-pressed"), "true");

  // The bets row of the active game scrolls the same way.
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  await page.click('[data-ramble-game="g1"]');
  await page.waitForSelector('[data-ramble-bet="b7"]');
  assert.equal((await visibleOf(page, "rambleBets", '[data-ramble-bet="b7"]')).inside, false);
  for (let i = 0; i < 20 && !(await visibleOf(page, "rambleBets", '[data-ramble-bet="b7"]')).inside; i++) {
    await page.locator("#rambleBets").locator("xpath=..").locator('.ramble-arrow[data-side="right"]').click();
    await page.waitForTimeout(450);
  }
  assert.equal((await visibleOf(page, "rambleBets", '[data-ramble-bet="b7"]')).inside, true, "the arrow reaches the last bet");
  await page.click('[data-ramble-bet="b7"]');
  assert.equal(await page.getAttribute('[data-ramble-bet="b7"]', "aria-pressed"), "true");
  assert.deepEqual(errors, []);
});

test("SC-47: the active game's chip is in view when the chat opens (after a reload too); a row that fits shows no arrows and has the same height", async t => {
  const { page, errors, setList } = await openApp(t);
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 1e6; });
  await page.click('[data-ramble-game="g10"]');
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  // Another chat, then back: the active chip is brought into view.
  await page.locator('[data-chat-open-id]:has(.chat-row-name:text-is("Soccer"))').click();
  await page.locator('[data-chat-open-id]:has(.chat-row-name:text-is("NBA"))').click();
  await page.waitForSelector('[data-ramble-game="g10"][aria-pressed="true"]');
  await page.waitForTimeout(300);
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g10"]')).inside, true, "in view when the chat opens");
  await page.reload();
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.waitForSelector('[data-ramble-game="g10"][aria-pressed="true"]');
  await page.waitForTimeout(300);
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g10"]')).inside, true, "in view after a reload");
  const tall = await stripHeight(page);

  setList(two);
  await page.click("[data-ramble-refresh]");
  await page.waitForFunction(() => document.querySelectorAll("#rambleGames [data-ramble-game]").length === 3); // 2 + the active one kept
  assert.deepEqual(await arrows(page, "rambleGames"), { left: false, right: false });
  assert.equal(await stripHeight(page), tall, "the same height with or without overflow");
  assert.deepEqual(errors, []);
});

test("SC-47: phone width 360px: a swipe reaches the last chip; the active chip is in view when it becomes active; the page never scrolls sideways", async t => {
  const { page, errors } = await openApp(t, { width: 360, height: 760, touch: true });
  const height = await stripHeight(page);
  const box = await page.locator("#rambleGames").boundingBox();
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 14 && !(await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside; i++) {
    // A finger swipe right to left (real touch events, so the browser scrolls the row itself).
    const y = box.y + box.height / 2;
    const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await touch("touchStart", box.x + box.width - 40);
    for (let x = box.x + box.width - 40; x >= box.x + 40; x -= 20) { await touch("touchMove", x); await page.waitForTimeout(16); }
    await page.waitForTimeout(300); // the finger rests before it lifts: no fling
    await touch("touchEnd");
    // Wait for the fling to stop (a tap during it only stops it, as on a real phone).
    for (let last = -1, now = await scrollLeft(page); now !== last; last = now, await page.waitForTimeout(150), now = await scrollLeft(page));
  }
  assert.equal((await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]')).inside, true, `a swipe reaches the last game ${JSON.stringify(await visibleOf(page, "rambleGames", '[data-ramble-game="g11"]'))} ${await scrollLeft(page)} ${JSON.stringify(box)}`);
  await page.tap('[data-ramble-game="g11"]');
  assert.equal(await page.getAttribute('[data-ramble-game="g11"]', "aria-pressed"), "true");
  assert.equal(await stripHeight(page), height);
  // The arrow on the phone too.
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  await page.waitForTimeout(150);
  assert.equal((await arrows(page, "rambleGames")).right, true);
  await page.tap('.ramble-arrow[data-side="right"]');
  await page.waitForTimeout(450);
  assert.ok(await scrollLeft(page) > 0);
  // Tapping a chip that is half hidden at the edge brings it fully into view.
  await page.evaluate(() => { document.getElementById("rambleGames").scrollLeft = 0; });
  await page.waitForTimeout(150);
  const partly = await page.evaluate(() => {
    const row = document.getElementById("rambleGames").getBoundingClientRect();
    return [...document.querySelectorAll("#rambleGames [data-ramble-game]")].find(chip => { const b = chip.getBoundingClientRect(); return b.left < row.right - 20 && b.right > row.right; })?.dataset.rambleGame;
  });
  assert.ok(partly, "a chip is cut at the right edge");
  await page.locator(`[data-ramble-game="${partly}"]`).tap({ position: { x: 8, y: 10 } });
  await page.waitForTimeout(450);
  assert.equal((await visibleOf(page, "rambleGames", `[data-ramble-game="${partly}"]`)).inside, true, "the chip made active is in view");
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});
