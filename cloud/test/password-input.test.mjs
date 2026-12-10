import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyKeys } from "../password-input.mjs";

test("typed characters are kept and Enter finishes", () => {
  assert.deepEqual(applyKeys({ text: "" }, "abc def\r"), { text: "abc def", done: true, rest: "" });
});

test("Backspace removes one character, also across chunks", () => {
  let s = applyKeys({ text: "" }, "abcd");
  s = applyKeys(s, "\u007f\u007f");
  assert.equal(s.text, "ab");
  assert.equal(applyKeys(s, "x\b\n").text, "ab");
});

test("Ctrl+C cancels and other control keys are ignored", () => {
  assert.equal(applyKeys({ text: "" }, "a\u001bb\tc\r").text, "abc");
  assert.equal(applyKeys({ text: "abc" }, "\u0003").cancelled, true);
});

test("the prompt shows a dot per character instead of hiding input", () => {
  const src = readFileSync(new URL("../hash-password.mjs", import.meta.url), "utf8");
  assert.match(src, /"•"\.repeat/);
  assert.doesNotMatch(src, /_writeToOutput/);
});

test("keys after Enter are kept for the next prompt", () => {
  assert.deepEqual(applyKeys({ text: "" }, "first\r\nsecond\r"), { text: "first", done: true, rest: "second\r" });
});
