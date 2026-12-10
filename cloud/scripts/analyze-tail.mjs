// Real CPU time per kind of request, from `wrangler tail --format json` output.
// Usage: node scripts/analyze-tail.mjs tail.jsonl [limit-ms] [since-epoch-ms]
import fs from "node:fs";

const [file, limitArg, sinceArg] = process.argv.slice(2);
const since = Number(sinceArg || 0);
const limit = Number(limitArg || 10);
const text = fs.readFileSync(file, "utf8");
// The output is pretty-printed JSON objects one after another.
const events = [];
let depth = 0, start = -1, inString = false, escaped = false;
for (let i = 0; i < text.length; i += 1) {
  const c = text[i];
  if (inString) { if (escaped) escaped = false; else if (c === "\\") escaped = true; else if (c === "\"") inString = false; continue; }
  if (c === "\"") inString = true;
  else if (c === "{") { if (depth === 0) start = i; depth += 1; }
  else if (c === "}") { depth -= 1; if (depth === 0) { try { events.push(JSON.parse(text.slice(start, i + 1))); } catch (_) {} } }
}

const groups = new Map();
for (const e of events) {
  if (!e.event?.request || e.eventTimestamp < since) continue;
  const url = new URL(e.event.request.url);
  const key = `${e.event.request.method} ${url.pathname.replace(/[0-9a-f]{64}/g, ":hash").replace(/\/stage\/[^/]+/, "/stage/:id").replace(/\/\d+$/, "/:idx")}`;
  if (!groups.has(key)) groups.set(key, { cpu: [], outcomes: {} });
  const g = groups.get(key);
  g.cpu.push(e.cpuTime);
  g.outcomes[e.outcome] = (g.outcomes[e.outcome] || 0) + 1;
}
let over = 0;
const rows = [...groups].map(([key, g]) => {
  const s = g.cpu.slice().sort((a, b) => a - b);
  const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  over += s.filter(v => v > limit).length;
  return { request: key, count: s.length, "p50 ms": q(0.5), "p99 ms": q(0.99), "max ms": s[s.length - 1], "over 5 ms": s.filter(v => v > 5).length, outcomes: JSON.stringify(g.outcomes) };
});
console.log(`${events.length} events`);
console.table(rows);
console.log(over ? `${over} request(s) over ${limit} ms` : `no request over ${limit} ms`);
