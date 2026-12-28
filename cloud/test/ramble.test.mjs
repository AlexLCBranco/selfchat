// SC-39: the Bets chat's list of a day's games and bets, read from bettracker (BT-105) by the cloud
// server with its own key (the RAMBLE_KEY secret). In process, over the D1 stand-in, with
// bettracker replaced by a stub of fetch. The key goes to bettracker only, never to the browser.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handle, RAMBLE_SOURCE } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { createD1 } from "./d1-node.mjs";
import { makeClient, PASSWORD } from "./client.mjs";

const BASE = "https://selfchat.test";
const KEY = "ramble-key-for-tests-0123456789abcdef";
const passwordHash = await hashPassword(PASSWORD);
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

// What bettracker answers, with fields SelfChat must not pass on (money, book, notes).
const DAY = {
  date: "2026-12-14",
  games: [{
    key: "nba|nuggets|lakers", sport: "Basketball", name: "Nuggets @ Lakers", stake: 50, book: "Bet365",
    bets: [{ id: "b-1", kind: "bet", text: "Jokic 10+ assists", odds: "1.90", settled: false, stake: 20, notes: "gut feeling", profit: 18 }]
  }]
};

function bettracker(answer = () => Response.json(DAY)) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), key: new Headers(init.headers).get("x-ramble-key") });
    return answer(url, init);
  };
  return calls;
}

async function signedIn(extraEnv = { RAMBLE_KEY: KEY }) {
  const env = { DB: createD1(), OWNER_PASSWORD_HASH: passwordHash, ...extraEnv };
  const client = makeClient((url, init) => handle(new Request(url, init), env, { waitUntil() {} }), BASE);
  assert.equal((await client.login()).status, 200);
  return { env, client };
}

test("SC-39: the list comes from bettracker with SelfChat's key; the browser gets the chips' fields only, never the key", async () => {
  const calls = bettracker();
  const { client } = await signedIn();
  const response = await client.request("/api/ramble?date=2026-12-14");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { date: "2026-12-14", games: [{ key: "nba|nuggets|lakers", sport: "Basketball", name: "Nuggets @ Lakers", hasBet: true, bets: [{ id: "b-1", kind: "bet", text: "Jokic 10+ assists", odds: "1.90", settled: false }] }] });
  assert.ok(!text.includes(KEY), "the key is not in the answer");
  assert.ok(![...response.headers.values()].some(value => value.includes(KEY)), "the key is not in a header");
  assert.doesNotMatch(text, /stake|Bet365|gut feeling|profit/);
  assert.deepEqual(calls, [{ url: `${RAMBLE_SOURCE}?date=2026-12-14`, key: KEY }]);
});

test("SC-39: no list without a sign-in, for a read-only token, or with a bad date; bettracker is not asked", async () => {
  const calls = bettracker();
  const env = { DB: createD1(), OWNER_PASSWORD_HASH: passwordHash, RAMBLE_KEY: KEY };
  const anonymous = makeClient((url, init) => handle(new Request(url, init), env, { waitUntil() {} }), BASE);
  assert.equal((await anonymous.request("/api/ramble?date=2026-12-14")).status, 401);
  const reader = await handle(new Request(`${BASE}/api/ramble?date=2026-12-14`, { headers: { authorization: "Bearer not-a-token" } }), env, {});
  assert.equal(reader.status, 401);
  const { client } = await signedIn();
  for (const date of ["", "2026-1-4", "today", "2026-12-14&x=1"]) {
    const response = await client.request(`/api/ramble?date=${encodeURIComponent(date)}`);
    assert.equal(response.status, 400, date);
  }
  assert.equal(calls.length, 0);
});

test("SC-39: without the key, or when bettracker refuses it or fails, the answer says so and holds no key", async () => {
  const calls = bettracker();
  const unset = await signedIn({});
  let response = await unset.client.request("/api/ramble?date=2026-12-14");
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, "RAMBLE_NOT_SET");
  const short = await signedIn({ RAMBLE_KEY: "too-short" });
  assert.equal((await (await short.client.request("/api/ramble?date=2026-12-14")).json()).error.code, "RAMBLE_NOT_SET");
  assert.equal(calls.length, 0);

  const { client } = await signedIn();
  for (const [answer, code] of [
    [() => Response.json({ error: "Wrong or missing ramble key" }, { status: 401 }), "RAMBLE_KEY_REFUSED"],
    [() => new Response("down", { status: 500 }), "RAMBLE_UNAVAILABLE"],
    [() => new Response("not json"), "RAMBLE_UNAVAILABLE"],
    [() => Response.json({ ...DAY, date: "2026-12-13" }), "RAMBLE_UNAVAILABLE"],
    [() => { throw new TypeError("fetch failed"); }, "RAMBLE_UNREACHABLE"]
  ]) {
    bettracker(answer);
    response = await client.request("/api/ramble?date=2026-12-14");
    const text = await response.text();
    assert.equal(response.status, 502);
    assert.equal(JSON.parse(text).error.code, code);
    assert.ok(!text.includes(KEY));
  }
});

test("SC-39: RAMBLE_URL points the server at another bettracker (tests, a preview)", async () => {
  const calls = bettracker();
  const { client } = await signedIn({ RAMBLE_KEY: KEY, RAMBLE_URL: "http://127.0.0.1:9/bets/api/ramble" });
  assert.equal((await client.request("/api/ramble?date=2026-12-14")).status, 200);
  assert.equal(calls[0].url, "http://127.0.0.1:9/bets/api/ramble?date=2026-12-14");
});

test("SC-43: bettracker's whole NBA slate (BT-113) passes through: hasBet and nbaSchedule kept, games with a bet first", async () => {
  bettracker(() => Response.json({ date: "2026-12-14", nbaSchedule: "ok", games: [
    { key: "nba|raptors|hornets", sport: "NBA", name: "Raptors @ Hornets", hasBet: false, bets: [] },
    { ...DAY.games[0], hasBet: true }
  ] }));
  const { client } = await signedIn();
  const body = await (await client.request("/api/ramble?date=2026-12-14")).json();
  assert.equal(body.nbaSchedule, "ok");
  assert.deepEqual(body.games.map(game => [game.name, game.hasBet]), [["Nuggets @ Lakers", true], ["Raptors @ Hornets", false]]);
});

test("SC-60: bettracker's ladders (BT-263) pass through with their name, state, rung and board only", async () => {
  const ladder = { id: "l-1", name: "Ladder ×2 · Jokic", status: "alive", rung: 2, board: "https://gauntlet-home.vercel.app/?ladder=l-1" };
  bettracker(() => Response.json({ ...DAY, ladders: [{ ...ladder, stake: 777, amount: 1000 }] }));
  const { client } = await signedIn();
  const text = await (await client.request("/api/ramble?date=2026-12-14")).text();
  assert.deepEqual(JSON.parse(text).ladders, [ladder]);
  assert.doesNotMatch(text, /777|1000|stake|amount/);
});
