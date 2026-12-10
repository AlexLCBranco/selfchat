// Makes the value for the OWNER_PASSWORD_HASH secret. The password is read from the keyboard
// without being shown, and is never written anywhere.
import readline from "node:readline";
import { hashPassword } from "./src/auth.js";

function ask(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = text => { if (text.includes(question)) process.stdout.write(text); };
    rl.question(question, answer => { rl.close(); process.stdout.write("\n"); resolve(answer); });
  });
}

const password = await ask("New SelfChat password (at least 12 characters): ");
if (password.length < 12) { console.error("Too short: use at least 12 characters."); process.exit(1); }
if ((await ask("Type it again: ")) !== password) { console.error("The two entries differ. Nothing was made."); process.exit(1); }
console.log("\nValue for the OWNER_PASSWORD_HASH secret (paste it when `npx wrangler secret put OWNER_PASSWORD_HASH` asks):\n");
console.log(await hashPassword(password));
