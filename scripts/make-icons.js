// Draws the PNG app icons from icon.svg (SC-22d: phones want PNG icons to install the app).
// Run after changing icon.svg: node scripts/make-icons.js
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const svg = fs.readFileSync(path.join(root, "icon.svg"), "utf8");
// The artwork without its rounded square, for icons the phone shapes itself (maskable, Apple).
const art = svg.replace(/<rect[^>]*\/>/, "");
const square = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ffd60a"/><g transform="translate(${256 - 256 * inner} ${256 - 256 * inner}) scale(${inner})">${art.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "")}</g></svg>`;

const ICONS = [
  { file: "icon-192.png", size: 192, svg },
  { file: "icon-512.png", size: 512, svg },
  { file: "icon-maskable-512.png", size: 512, svg: square(0.8) },
  { file: "apple-touch-icon.png", size: 180, svg: square(0.92) }
];

(async () => {
  const browser = await chromium.launch();
  try {
    for (const icon of ICONS) {
      const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
      await page.setContent(`<html><body style="margin:0;background:transparent">${icon.svg.replace("<svg ", `<svg width="${icon.size}" height="${icon.size}" `)}</body></html>`);
      await page.screenshot({ path: path.join(root, icon.file), omitBackground: true, clip: { x: 0, y: 0, width: icon.size, height: icon.size } });
      await page.close();
      console.log(`${icon.file} ${icon.size}x${icon.size}`);
    }
  } finally {
    await browser.close();
  }
})();
