// Offline check: load once, go offline, reload, and a solo game still starts with its art.
// Run: node client/games/mud-steel-glory/tests/offline.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
execFileSync(process.execPath, [path.resolve(here, "../../../../tools/msg-offline.mjs"), "--check"], { cwd: path.resolve(here, "../../../.."), stdio: "inherit" });
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]); const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 } });
const page = await ctx.newPage();
await page.goto(url);
await page.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
await page.waitForTimeout(1500); // let the precache finish
await ctx.setOffline(true);
await page.reload();
let ok = await page.isVisible("#btn-new");
await page.click("#btn-new");
const imgOk = await page.waitForFunction(() => [...document.querySelectorAll(".rig-pick img")].slice(0, 2).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 }).then(() => true, () => false);
const [fleetOk, trailsOk, gearOk] = await page.evaluate(() => {
  async function checkPrints(entries, count, width, height) {
    const paths = entries.map(entry => entry.art);
    if (paths.length !== count || new Set(paths).size !== count) return false;
    return (await Promise.all(paths.map(async src => {
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch { return false; }
      return img.naturalWidth === width && img.naturalHeight === height;
    }))).every(Boolean);
  }
  return Promise.all([
    checkPrints(MSGData.rigs, 16, 960, 540),
    checkPrints(MSGData.trails, 40, 960, 222),
    checkPrints(Object.values(MSGData.gear), 23, 640, 480)
  ]);
});
console.log(gearOk ? "ok - 23 gear prints decode offline" : "FAIL: incomplete offline gear");
console.log(trailsOk ? "ok - 40 trail panoramas decode offline" : "FAIL: incomplete offline scenery");
console.log(fleetOk ? "ok - all 16 full-size prints decode offline" : "FAIL: incomplete offline fleet");
console.log(ok ? "ok - page opens offline" : "FAIL: page didn't open offline");
console.log(imgOk ? "ok - rig art loads offline" : "FAIL: art missing offline");
await browser.close(); server.close();
if (!ok || !imgOk || !fleetOk || !trailsOk || !gearOk) process.exit(1);
console.log("Offline checks passed.");
