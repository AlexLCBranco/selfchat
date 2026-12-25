const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer } = require("./helpers");

// SC-55: on a touch screen a swipe flips through the chat's pictures in the viewer, the picture
// follows the finger, a swipe down closes, and pinch zoom stays the browser's own. Real touch
// events (CDP), so the browser's own gesture handling takes part. Throwaway data, deleted after.
async function openPhone(t) {
  const dir = tempDir("selfchat-viewer-swipe-");
  const server = await startServer({ dataDir: path.join(dir, "data"), backupDir: path.join(dir, "backups") });
  let browser;
  t.after(async () => { await browser?.close(); await stopServer(server); removeDir(dir); });
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(server.url);
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  page.setDefaultTimeout(8000);
  if (!await page.isVisible("#messageInput")) await page.tap("[data-chat-open-id]");
  const files = await page.evaluate(() => ["#c0392b", "#27ae60", "#2980b9", "#8e44ad"].map(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = 300; canvas.height = 200;
    const context = canvas.getContext("2d");
    context.fillStyle = colour; context.fillRect(0, 0, 300, 200);
    return canvas.toDataURL("image/png").split(",")[1];
  }));
  const file = index => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(files[index], "base64") });
  // One message with three pictures, then a second message with one: the swipe crosses messages.
  for (const batch of [[0, 1, 2], [3]]) {
    const before = await page.locator("#messageList .image-message").count();
    await page.setInputFiles("#imageInput", batch.map(file));
    await page.waitForSelector("#imagePreviewTray:not([hidden])");
    await page.tap("#sendButton");
    await page.waitForFunction(count => document.querySelectorAll("#messageList .image-message").length === count, before + 1);
  }
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-media:not([hidden])").length === 4);
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const drag = async (from, to, steps = 8) => {
    await touch("touchStart", [from]);
    for (let step = 1; step <= steps; step += 1) await touch("touchMove", [[from[0] + (to[0] - from[0]) * step / steps, from[1] + (to[1] - from[1]) * step / steps]]);
  };
  const swipe = async (from, to) => { await drag(from, to); await touch("touchEnd", []); };
  const title = text => page.waitForFunction(value => document.querySelector("#imageViewerTitle").textContent === value && !viewerSliding, text);
  const offset = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector("#imageViewerImage")).transform));
  // The slide's timer can end a frame before its CSS transition does (0.000007px left), so wait for
  // exactly the middle; a picture that never gets there fails here.
  const centred = () => page.waitForFunction(() => {
    const { e, f } = new DOMMatrix(getComputedStyle(document.querySelector("#imageViewerImage")).transform);
    return e === 0 && f === 0;
  });
  return { page, cdp, touch, drag, swipe, title, offset, centred, errors };
}
const LEFT = [[320, 400], [70, 405]];
const RIGHT = [[70, 400], [320, 405]];

test("a swipe goes through the chat's pictures, does not wrap, and a swipe down closes the viewer", async t => {
  const { page, touch, drag, swipe, title, offset, centred, errors } = await openPhone(t);
  await page.tap('#messageList .message-media[alt="shot 1.png"]');
  await title("shot 1.png · 1 of 3");

  // First picture: a swipe right gives a little and springs back.
  await swipe(...RIGHT);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#imageViewerImage")).transform === "none" || new DOMMatrix(getComputedStyle(document.querySelector("#imageViewerImage")).transform).e === 0);
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 1.png · 1 of 3", "the first does not wrap");

  // The picture is under the finger while it moves; let go after a short way and it returns.
  await drag([320, 400], [260, 400]);
  assert.equal((await offset()).e, -60, "follows the finger");
  await page.waitForTimeout(300); // slow, so it is not a flick
  await touch("touchEnd", []);
  await centred();
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 1.png · 1 of 3");

  await swipe(...LEFT);
  await title("shot 2.png · 2 of 3");
  await centred(); // the next picture ends in the middle
  await swipe(...LEFT);
  await title("shot 3.png · 3 of 3");
  await swipe(...LEFT);
  await title("shot 4.png");
  await swipe(...LEFT);
  await page.waitForTimeout(400);
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 4.png", "the last does not wrap");
  await swipe(...RIGHT);
  await title("shot 3.png · 3 of 3");

  await swipe([200, 500], [200, 200]);
  await page.waitForTimeout(250);
  assert.equal(await page.isVisible("#imageViewerDialog"), true, "a swipe up does nothing");
  await swipe([200, 300], [205, 600]);
  await page.waitForSelector("#imageViewerDialog", { state: "hidden" });

  // Opened again it is in its place.
  await page.tap('#messageList .message-media[alt="shot 2.png"]');
  await title("shot 2.png · 2 of 3");
  await centred();
  assert.deepEqual(errors, []);
});

test("pinch zoom works in the viewer; zoomed in, a swipe moves the picture instead of changing it", async t => {
  const { page, touch, swipe, title, offset, errors } = await openPhone(t);
  await page.tap('#messageList .message-media[alt="shot 2.png"]');
  await title("shot 2.png · 2 of 3");
  const view = () => page.evaluate(() => ({ scale: visualViewport.scale, left: visualViewport.offsetLeft }));

  await touch("touchStart", [[180, 400]]);
  await touch("touchStart", [[180, 400], [220, 400]]);
  for (let step = 1; step <= 10; step += 1) await touch("touchMove", [[180 - step * 8, 400], [220 + step * 8, 400]]);
  await touch("touchEnd", []);
  await page.waitForFunction(() => visualViewport.scale > 1.5);
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 2.png · 2 of 3", "the pinch does not change the picture");

  const before = await view();
  await swipe(...LEFT);
  await page.waitForFunction(left => visualViewport.offsetLeft > left + 20, before.left);
  await page.waitForTimeout(300);
  assert.equal(await page.textContent("#imageViewerTitle"), "shot 2.png · 2 of 3");
  assert.equal((await offset()).e, 0);
  assert.equal(await page.isVisible("#imageViewerDialog"), true);
  assert.deepEqual(errors, []);
});
