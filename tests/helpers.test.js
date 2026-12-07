const test = require("node:test");
const assert = require("node:assert/strict");
const { PORT_BLOCK, firstPort } = require("./helpers");

test("parallel test files get separate port blocks that avoid the real app port", () => {
  assert.ok(process.env.NODE_TEST_WORKER_ID, "the test runner numbers parallel test processes");
  const firsts = [];
  for (let worker = 0; worker <= 64; worker += 1) firsts.push(firstPort(worker));
  firsts.forEach((first, worker) => {
    assert.ok(first >= 1024 && first + PORT_BLOCK <= 47832, `worker ${worker}: block ${first} is below the real app port`);
    if (worker) assert.equal(first - firsts[worker - 1], PORT_BLOCK, `worker ${worker}: blocks do not overlap`);
  });
  assert.equal(firstPort(undefined), firstPort(0), "a file run on its own still gets a block");
});
