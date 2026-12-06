// Mud, Steel & Glory home-screen icon: a drawn rig cresting a ridge at golden hour.
// Writes client/games/mud-steel-glory/assets/app/{icon.svg, icon-180.png, icon-192.png, icon-512.png, icon-maskable-512.png}.
// Usage: node tools/msg-appicon.mjs   (needs Playwright + Chrome, like the tests)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const game = path.join(repo, "client/games/mud-steel-glory");
const R = require(path.join(game, "js/rigs.js"));
const out = path.join(game, "assets/app");
fs.mkdirSync(out, { recursive: true });

function art(rigId, pad) {
  // pad: fraction of the canvas kept clear around the art (maskable icons need ~10% each side)
  const rig = R.svg(rigId, { bare: true }).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const s = 512, inner = s * (1 - pad * 2), o = s * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c27a"/><stop offset=".55" stop-color="#e9925a"/><stop offset="1" stop-color="#b9583a"/></linearGradient>
    <linearGradient id="ridge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a2e"/><stop offset="1" stop-color="#3d2816"/></linearGradient>
  </defs>
  <rect width="${s}" height="${s}" fill="url(#sky)"/>
  <g>
    <circle cx="372" cy="150" r="58" fill="#fde7b0" opacity=".9"/>
    <path d="M0 300 L70 236 L130 268 L210 188 L300 250 L370 206 L512 286 V512 H0Z" fill="#9a5a3c" opacity=".75"/>
    <path d="M0 360 C90 330 160 352 240 330 S400 300 512 322 V512 H0Z" fill="url(#ridge)"/>
    <path d="M0 440 C120 410 260 420 512 392" stroke="#d9b98a" stroke-width="10" stroke-dasharray="22 16" fill="none" opacity=".55"/>
  </g>
  <g transform="translate(${o + inner * 0.11} ${s * 0.38 + pad * 150}) scale(${inner / s})">
    <svg width="400" height="168" viewBox="18 40 290 120" preserveAspectRatio="xMidYMax meet">${rig}</svg>
  </g>
</svg>`;
}

fs.writeFileSync(path.join(out, "icon.svg"), art("jeep-wrangler-jl", 0));
fs.writeFileSync(path.join(out, "icon-maskable.svg"), art("jeep-wrangler-jl", 0.12));
const pw = process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(pw).href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const page = await browser.newPage();
for (const [file, src, size] of [["icon-180.png", "icon.svg", 180], ["icon-192.png", "icon.svg", 192], ["icon-512.png", "icon.svg", 512], ["icon-maskable-512.png", "icon-maskable.svg", 512]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${fs.readFileSync(path.join(out, src), "utf8").replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: path.join(out, file), clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log("Wrote icons to " + path.relative(repo, out));
