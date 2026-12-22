// SC-54: makes the key that signs to-do notifications and stores it as the Worker secret PUSH_KEY.
// The key is never shown or written to a file. It refuses to replace a key that is already set,
// because every device would have to turn notifications on again (--replace does it anyway).
import crypto from "node:crypto";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args, input) => spawnSync(process.execPath, [path.join(root, "node_modules", "wrangler", "bin", "wrangler.js"), ...args], { cwd: root, input, encoding: "utf8" });

const listed = run(["secret", "list"]);
if (listed.status !== 0) throw new Error(`Could not read the names of the secrets:\n${listed.stderr || listed.stdout}`);
if (/"PUSH_KEY"/.test(listed.stdout) && !process.argv.includes("--replace")) {
  console.log("PUSH_KEY is already set; nothing changed.");
} else {
  const key = JSON.stringify(crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }));
  const stored = run(["secret", "put", "PUSH_KEY"], key);
  if (stored.status !== 0) throw new Error(`The key was not stored:\n${stored.stderr || stored.stdout}`);
  console.log("PUSH_KEY is set.");
}
