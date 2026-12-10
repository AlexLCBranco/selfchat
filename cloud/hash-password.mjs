// Makes the value for the OWNER_PASSWORD_HASH secret. The password is read from the keyboard,
// shown only as one dot per character, and is never written anywhere.
import { hashPassword } from "./src/auth.js";
import { applyKeys } from "./password-input.mjs";

let pending = "";

function ask(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    process.stdout.write(question);
    let state = { text: "", done: false };
    const onData = chunk => {
      const before = state.text.length;
      state = applyKeys(state, chunk.toString("utf8"));
      if (state.cancelled) { cleanup(); process.stdout.write("\n"); reject(new Error("Cancelled. Nothing was made.")); return; }
      const after = state.text.length;
      if (after > before) process.stdout.write("•".repeat(after - before));
      else if (after < before) process.stdout.write("\b \b".repeat(before - after));
      if (state.done) { pending = state.rest || ""; cleanup(); process.stdout.write("\n"); resolve(state.text); }
    };
    const cleanup = () => { input.off("data", onData); if (input.isTTY) input.setRawMode(false); input.pause(); };
    if (input.isTTY) input.setRawMode(true);
    input.resume();
    input.on("data", onData);
    if (pending) { const keys = pending; pending = ""; onData(Buffer.from(keys)); }
  });
}

try {
  const password = await ask("New SelfChat password (at least 12 characters): ");
  if (password.length < 12) { console.error("Too short: use at least 12 characters."); process.exit(1); }
  if ((await ask("Type it again: ")) !== password) { console.error("The two entries differ. Nothing was made."); process.exit(1); }
  console.log("\nValue for the OWNER_PASSWORD_HASH secret (paste it when `npx wrangler secret put OWNER_PASSWORD_HASH` asks):\n");
  console.log(await hashPassword(password));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
