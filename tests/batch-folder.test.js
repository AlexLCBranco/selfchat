const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { chromium } = require("playwright");
const { tempDir, removeDir, startServer, stopServer, makeBacklogChat } = require("./helpers");
const { batchFolderName, batchPictureFileName } = require("../app-core");

// SC-66: with a batches folder chosen, "Copy batch" writes the batch into a new folder of its own.
// The folder here is a real folder handle from the browser's private file system (throwaway, gone
// with the test's browser profile); only the picker and Chrome's permission question are stubbed.

test("SC-66: the folder is named by local day and minute, a taken name gets a number; pictures keep their type", () => {
  const date = new Date(2027, 0, 1, 7, 5);
  assert.equal(batchFolderName(date), "2027-01-01 0705");
  assert.equal(batchFolderName(date, 2), "2027-01-01 0705 (2)");
  assert.equal(batchPictureFileName(1, "shot.PNG", "image/png"), "img 1.png");
  assert.equal(batchPictureFileName(2, "pasted", "image/jpeg"), "img 2.jpeg");
  assert.equal(batchPictureFileName(3, "", ""), "img 3.png");
});

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser?.close(); });

async function openApp(t, { picker = true } = {}) {
  const root = tempDir("batch-folder");
  const server = await startServer({ dataDir: path.join(root, "data"), backupDir: path.join(root, "backups") });
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
  t.after(async () => {
    await context.close();
    await stopServer(server, { hard: true });
    removeDir(root);
  });
  await context.addInitScript(hasPicker => {
    window.__copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__copied.push(text); }, readText: async () => "", write: async () => {} } });
    if (!hasPicker) { delete window.showDirectoryPicker; return; }
    window.showDirectoryPicker = async options => {
      window.__pickerOptions = options;
      if (window.__cancelPicker) throw new DOMException("closed", "AbortError");
      return (await navigator.storage.getDirectory()).getDirectoryHandle("batches", { create: true });
    };
    // What Chrome says about access: "granted", or "prompt" and then the owner's answer.
    window.__access = { now: "granted", answer: "granted", asked: 0 };
    FileSystemHandle.prototype.queryPermission = async () => window.__access.now;
    FileSystemHandle.prototype.requestPermission = async () => {
      window.__access.asked += 1;
      window.__access.active = navigator.userActivation.isActive;
      return window.__access.now = window.__access.answer;
    };
  }, picker);
  const page = await context.newPage();
  const errors = [];
  const names = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", entry => { if (entry.type() === "error" && !/Failed to load resource/.test(entry.text())) errors.push(entry.text()); });
  page.on("download", download => names.push(download.suggestedFilename()));
  await page.goto(server.url);
  await openNba(page);
  await makeBacklogChat(page, "NBA");
  await page.click("#dividerButton");
  await page.waitForSelector("#messageList .batch-divider");
  return { page, errors, names };
}

async function openNba(page) {
  await page.waitForSelector("#storageScreen", { state: "hidden" });
  await page.click(`[data-chat-open-id] .chat-row-name:text-is("NBA")`);
}

async function chooseFolder(page) {
  await page.evaluate(() => document.querySelector("#settingsDialog").showModal());
  await page.click("#batchFolderButton");
  await page.click("#chooseBatchFolderButton");
  await toastLike(page, /^Copy batch now saves in batches$/);
}

async function sendText(page, text) {
  await page.fill("#messageInput", text);
  await page.press("#messageInput", "Enter");
  await page.waitForSelector(`#messageList .message-text:text-is("${text}")`);
}

async function sendPictures(page, caption, count) {
  const shown = await page.locator("#messageList .message-media").count();
  const files = await page.evaluate(total => Array.from({ length: total }, (_, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = 40 + index; canvas.height = 30;
    canvas.getContext("2d").fillRect(0, 0, 20, 20);
    return canvas.toDataURL("image/png").split(",")[1];
  }), count);
  await page.setInputFiles("#imageInput", files.map((data, index) => ({ name: `shot ${index + 1}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
  await page.fill("#messageInput", caption);
  await page.press("#messageInput", "Enter");
  await page.waitForFunction(total => document.querySelectorAll("#messageList .message-media:not([hidden])").length === total, shown + count);
}

const copyBatch = page => page.locator("#messageList .batch-divider [data-batch-copy]").last().click();

async function toastLike(page, pattern) {
  await page.waitForFunction(source => new RegExp(source).test(document.querySelector("#toast.show span")?.textContent || ""), pattern.source);
  return page.textContent("#toast span");
}

// { "<folder>": { "<file>": text, or the picture's width } }
const written = page => page.evaluate(async () => {
  const batches = await (await navigator.storage.getDirectory()).getDirectoryHandle("batches", { create: true });
  const out = {};
  for await (const [name, folder] of batches.entries()) {
    out[name] = {};
    for await (const [file, handle] of folder.entries()) {
      const blob = await handle.getFile();
      out[name][file] = file.endsWith(".txt") ? await blob.text() : (await createImageBitmap(blob)).width;
    }
  }
  return out;
});

const FOLDER = "\\d{4}-\\d{2}-\\d{2} \\d{4}( \\(2\\))?";

test("SC-66: a batch's pictures and batch.txt go into a folder of their own, the next batch into a second one, also after a reload", async t => {
  const { page, errors, names } = await openApp(t);
  await chooseFolder(page);
  assert.equal(await page.evaluate(() => window.__pickerOptions.mode), "readwrite");
  await sendText(page, "one");
  await sendPictures(page, "three shots", 3);
  await copyBatch(page);
  const toast = await toastLike(page, new RegExp(`^Copied 2 items · saved 3 pictures in batches\\\\${FOLDER}$`));
  const first = await written(page);
  const [firstName] = Object.keys(first);
  assert.ok(toast.endsWith(`batches\\${firstName}`));
  assert.deepEqual(first, { [firstName]: {
    "batch.txt": "new feature backlog batch\n\n1. one\n2. three shots (img 1, img 2, img 3)",
    "img 1.png": 40, "img 2.png": 41, "img 3.png": 42
  } });
  assert.equal(await page.evaluate(() => window.__copied.at(-1)), first[firstName]["batch.txt"]);

  // The folder is remembered by the device; the second batch leaves the first folder as it was.
  await page.reload();
  await openNba(page);
  await page.click("#dividerButton");
  await page.waitForFunction(() => document.querySelectorAll("#messageList .batch-divider").length === 2);
  await sendText(page, "two");
  await copyBatch(page);
  await toastLike(page, new RegExp(`^Batch copied · 1 item · saved in batches\\\\${FOLDER} · marked sent$`));
  const both = await written(page);
  assert.equal(Object.keys(both).length, 2);
  assert.deepEqual(both[firstName], first[firstName]);
  const secondName = Object.keys(both).find(name => name !== firstName);
  assert.deepEqual(both[secondName], { "batch.txt": "new feature backlog batch\n\n1. two" });
  assert.deepEqual(names, [], "nothing was downloaded");
  assert.deepEqual(errors, []);
});

test("SC-66: Chrome asks again: asked within the click; yes writes the folder, no downloads and says why", async t => {
  const { page, errors, names } = await openApp(t);
  await chooseFolder(page);
  await sendPictures(page, "two shots", 2);
  await page.evaluate(() => { window.__access.now = "prompt"; });
  await copyBatch(page);
  await toastLike(page, /^Copied 1 item · saved 2 pictures in batches/);
  assert.deepEqual(await page.evaluate(() => [window.__access.asked, window.__access.active]), [1, true]);
  assert.equal(Object.keys(await written(page)).length, 1);
  assert.deepEqual(names, []);

  await page.evaluate(() => { window.__access.now = "prompt"; window.__access.answer = "denied"; });
  await copyBatch(page);
  await toastLike(page, /^Copied 1 item · saved 2 pictures to Downloads: drag them into the chat together · batches folder not used: Chrome has no access to it$/);
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png", "img 2.png"]);
  assert.equal(Object.keys(await written(page)).length, 1);
  assert.deepEqual(errors, []);
});

test("SC-66: a folder that is gone falls back to Downloads; an unreadable picture is not counted", async t => {
  const { page, errors, names } = await openApp(t);
  await chooseFolder(page);
  await sendPictures(page, "two shots", 2);
  const ids = await page.$$eval("#messageList .message-media", images => images.map(image => image.dataset.imageId));
  await page.route(`**/api/attachments/${ids[0]}`, route => route.fulfill({ status: 404, body: "" }));
  await copyBatch(page);
  await toastLike(page, /^Copied 1 item · saved 1 of 2 pictures in batches/);
  assert.deepEqual(Object.keys(Object.values(await written(page))[0]).sort(), ["batch.txt", "img 2.png"]);
  await page.unrouteAll();

  await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("batches", { recursive: true }));
  await copyBatch(page);
  await toastLike(page, /^Copied 1 item · saved 2 pictures to Downloads: .* · batches folder not found: choose it again in Settings$/);
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png", "img 2.png"]);
  assert.deepEqual(errors, []);
});

test("SC-66: closing the picker changes nothing; Stop using it goes back to Downloads; no folder access, no setting", async t => {
  const { page, errors, names } = await openApp(t);
  await chooseFolder(page);
  await page.evaluate(() => { window.__cancelPicker = true; document.querySelector("#settingsDialog").showModal(); });
  await page.click("#batchFolderButton");
  await page.click("#chooseBatchFolderButton");
  assert.equal(await page.textContent("#batchFolderName"), "batches");
  await page.click("#forgetBatchFolderButton");
  await toastLike(page, /^Copy batch saves pictures to Downloads again$/);
  await page.reload();
  await openNba(page);
  await sendPictures(page, "one shot", 1);
  await copyBatch(page);
  await toastLike(page, /^Copied 1 item · saved 1 picture to Downloads: drag it into the chat together$/);
  assert.deepEqual(await written(page), {});
  await page.waitForTimeout(300);
  assert.deepEqual(names, ["img 1.png"]);
  assert.deepEqual(errors, []);

  const phone = await openApp(t, { picker: false });
  assert.equal(await phone.page.$eval("#batchFolderButton", button => button.hidden), true);
  assert.deepEqual(phone.errors, []);
});

test("SC-66: twenty large pictures are written without the page standing still", async t => {
  const { page, errors } = await openApp(t);
  await chooseFolder(page);
  const files = await page.evaluate(() => Promise.all(Array.from({ length: 20 }, async (_, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = 700 + index; canvas.height = 500;
    const context = canvas.getContext("2d");
    const noise = context.createImageData(canvas.width, canvas.height);
    for (let at = 0; at < noise.data.length; at += 1) noise.data[at] = at % 4 === 3 ? 255 : Math.random() * 256;
    context.putImageData(noise, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  })));
  for (let at = 0; at < 20; at += 10) {
    await page.setInputFiles("#imageInput", files.slice(at, at + 10).map((data, index) => ({ name: `big ${at + index}.png`, mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
    await page.fill("#messageInput", `big ${at}`);
    await page.press("#messageInput", "Enter");
    await page.waitForFunction(total => document.querySelectorAll("#messageList .message-media:not([hidden])").length === total, at + 10);
  }
  await page.evaluate(() => {
    window.__longest = 0;
    let last = performance.now();
    (function frame() { const now = performance.now(); window.__longest = Math.max(window.__longest, now - last); last = now; requestAnimationFrame(frame); })();
  });
  const started = Date.now();
  await copyBatch(page);
  await toastLike(page, /^Copied 2 items · saved 20 pictures in batches/);
  const longest = await page.evaluate(() => window.__longest);
  t.diagnostic(`20 pictures in ${Date.now() - started} ms, longest frame ${Math.round(longest)} ms`);
  assert.ok(longest < 1000, `the page stood still for ${Math.round(longest)} ms`);
  assert.deepEqual(errors, []);
});
