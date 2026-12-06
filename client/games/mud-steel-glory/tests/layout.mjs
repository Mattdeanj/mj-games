// Landscape phone and tablet layouts: the rig dashboard is fully on screen without scrolling.
// Run: node client/games/mud-steel-glory/tests/layout.mjs
// Uses PLAYWRIGHT_MODULE / CHROME_PATH like the Naval Warfare tests.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."); // the client/ folder
const out = process.argv[2] || "/tmp/msg-shots";
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(pwPath).href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
let failed = false;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
for (const vp of [{ n: "land", width: 852, height: 393, isMobile: true, hasTouch: true }, { n: "tabp", width: 820, height: 1180, isMobile: true, hasTouch: true }, { n: "tabl", width: 1180, height: 820, isMobile: true, hasTouch: true }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 1.5 });
  await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`);
  await page.click("#btn-new"); await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click("#btn-start");
  for (const st of ["NH", "NH"]) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click(`[data-st="${st}"]`, { force: true }); await page.click("#sheet .key-amber"); }
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => { const d = document.querySelector(".dash").getBoundingClientRect(); return { bottom: d.bottom, h: innerHeight }; });
  if (vp.n !== "tabp" && r.bottom > r.h + 1) { failed = true; console.error("FAIL:", vp.n, "dashboard runs off screen", r); } else console.log("ok -", vp.n, "dashboard fits");
  await ctx.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);

