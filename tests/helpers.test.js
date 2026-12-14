const test = require("node:test");
const assert = require("node:assert/strict");
const net = require("net");
const path = require("path");
const { freePort, tempDir, removeDir, startServer, stopServer } = require("./helpers");

test("test servers get free ports away from the real app port, and a taken port is skipped", async t => {
  const ports = new Set();
  for (let i = 0; i < 20; i += 1) ports.add(await freePort());
  assert.ok(ports.size > 1, "the system hands out different ports");
  assert.ok(!ports.has(47832), "never the real app port");

  // A port that is already taken when the server starts: the helper moves on instead of failing the test.
  const root = tempDir("helpers");
  const blocker = net.createServer();
  await new Promise(resolve => blocker.listen(0, "127.0.0.1", resolve));
  const taken = blocker.address().port;
  t.after(() => { blocker.close(); removeDir(root); });
  await assert.rejects(startServer({ dataDir: path.join(root, "a"), backupDir: path.join(root, "ab"), port: taken }), error => error.portInUse === true, "a port asked for is never changed");
  const server = await startServer({ dataDir: path.join(root, "b"), backupDir: path.join(root, "bb") });
  assert.notEqual(server.port, taken);
  await stopServer(server, { hard: true });
});
