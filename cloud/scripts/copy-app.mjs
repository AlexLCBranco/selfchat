// Copies the app (the buildless files at the repository root) into public/, which the Worker
// serves to signed-in devices only (wrangler.jsonc: assets, run_worker_first). The copy of
// index.html is marked data-backend="cloud" so the app talks to the cloud API.
// Run before every deploy: npm run copy-app
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const out = path.resolve(here, "..", "public");
const FILES = ["index.html", "styles.css", "app.js", "app-core.js", "storage-core.js", "store-core.js", "cloud-client.js", "service-worker.js", "service-worker-core.js", "device-store.js", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "manifest.webmanifest"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const file of FILES) {
  let bytes = fs.readFileSync(path.join(root, file));
  if (file === "index.html") {
    const text = bytes.toString("utf8");
    if (!text.includes('<html lang="en">')) throw new Error("index.html: <html lang=\"en\"> not found");
    bytes = Buffer.from(text.replace('<html lang="en">', '<html lang="en" data-backend="cloud">'), "utf8");
  }
  fs.writeFileSync(path.join(out, file), bytes);
}
console.log(`copied ${FILES.length} files to ${out}`);
