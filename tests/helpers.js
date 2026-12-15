"use strict";
// Shared helpers for tests that run the real server as a child process.
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");

const ROOT = path.join(__dirname, "..");
// Test files run in parallel, one process each. Each server gets a port the system says is free (in its dynamic range,
// far from the real app's port 47832), and a restarted server asks for its old port back. Fixed blocks numbered by
// NODE_TEST_WORKER_ID were used before; the runner can give two files that run at the same time the same number, so one
// file's restart found its port taken by the other (seen 2026-12-14, "server exited early (0)").
const net = require("net");
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function tempDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `selfchat-${label}-`));
}

function removeDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

// server.js exits with code 0 when its port is taken; another free port is then tried (a port asked for is never changed).
async function startServer(options = {}) {
  if (options.port !== undefined) return startServerOnce(options);
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await startServerOnce({ ...options, port: await freePort() });
    } catch (error) {
      if (!error.portInUse || attempt >= 20) throw error;
    }
  }
}

function startServerOnce({ dataDir, backupDir, port, env = {} }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, "server.js")], {
      cwd: ROOT,
      env: { ...process.env, SELFCHAT_PORT: String(port), SELFCHAT_DATA_DIR: dataDir, SELFCHAT_BACKUP_DIR: backupDir, ...env },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    const onData = chunk => {
      output += chunk;
      if (output.includes("SelfChat is running at")) {
        child.stdout.off("data", onData);
        resolve({ child, port, url: `http://127.0.0.1:${port}`, output: () => output });
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", chunk => { output += chunk; });
    child.once("exit", code => {
      const error = new Error(`server on port ${port} exited early (${code}): ${output}`);
      error.portInUse = code === 0 && !output.trim();
      reject(error);
    });
  });
}

function stopServer(server, { hard = false } = {}) {
  return new Promise(resolve => {
    if (!server || server.child.exitCode !== null || server.child.signalCode !== null) return resolve();
    server.child.once("exit", () => resolve());
    // On Windows both signals end the process immediately (TerminateProcess): no cleanup runs.
    server.child.kill(hard ? "SIGKILL" : "SIGTERM");
  });
}

function request(server, method, route, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    const req = http.request({
      host: "127.0.0.1", port: server.port, method, path: route,
      headers: { ...(method === "GET" ? {} : { "X-SelfChat": "1" }), ...(payload && !Buffer.isBuffer(body) ? { "Content-Type": "application/json" } : {}), ...headers }
    }, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => {
        const raw = Buffer.concat(chunks);
        let json = null;
        try { json = JSON.parse(raw.toString("utf8")); } catch (_) {}
        resolve({ status: response.statusCode, json, raw, headers: response.headers });
      });
    });
    req.on("error", reject);
    req.end(payload || undefined);
  });
}

function message(id, chatId = "nba", text = `text ${id}`, createdAt = new Date().toISOString()) {
  return { id, chatId, text, createdAt, editedAt: null };
}

// SC-42: the batch tools are in the Backlog chat only. Makes the named chat the Backlog chat from
// its chat menu (the chat list must be visible); does nothing if it already is.
async function makeBacklogChat(page, name) {
  await page.locator(`[data-chat-open-id]:has(.chat-row-name:text-is("${name}"))`).click({ button: "right" });
  const item = page.locator('#chatContextMenu [data-chat-action="backlog"]');
  if ((await item.textContent()) === "Not the Backlog chat") {
    await page.keyboard.press("Escape");
    await page.waitForSelector("#chatContextMenu", { state: "hidden" });
    return;
  }
  await item.click();
  await page.waitForFunction(chat => document.querySelector(".toast")?.textContent.includes(`${chat} is the Backlog chat`), name);
}

module.exports = { freePort, ROOT, tempDir, removeDir, startServer, stopServer, request, message, makeBacklogChat };
