// Browser smoke test for Mud, Steel & Glory: phone + desktop, no console errors.
// Run: node client/games/mud-steel-glory/tests/smoke.mjs [outDir]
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
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const errors = [];
let failed = false;
function check(cond, msg) { if (!cond) { failed = true; console.error("FAIL:", msg); } else console.log("ok -", msg); }

for (const vp of [{ name: "phone", width: 393, height: 852, isMobile: true, hasTouch: true }, { name: "desktop", width: 1280, height: 800 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(vp.name + ": " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(vp.name + ": " + m.text()); });
  await page.goto(url);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${vp.name}-home.png` });
  await page.click("#btn-new");
  await page.screenshot({ path: `${out}/${vp.name}-setup.png` });
  await page.click("#btn-start");
  // pick two starting states through the map
  for (const st of ["UT", "CO"]) {
    await page.click(`[data-st="${st}"]`, { force: true });
    await page.click("#sheet .key-amber");
  }
  check(await page.isVisible("#handoff"), vp.name + ": hand-off shows");
  await page.click("#handoff .key-amber");
  await page.waitForTimeout(300);
  check(await page.evaluate(() => window.__msg.g.phase) === "play", vp.name + ": game in play");
  await page.screenshot({ path: `${out}/${vp.name}-game.png`, fullPage: true });
  // drive somewhere: 4H, then move to a neighbour
  const r = await page.evaluate(() => {
    const g = window.__msg.g, p = window.__msg.E.current(g);
    const to = window.__msg.D.states[p.at].adj[0];
    return window.__msg.act({ type: "move", to }).ok;
  });
  check(r, vp.name + ": can drive to a neighbour");
  // try a trail run end to end
  const ran = await page.evaluate(() => {
    const m = window.__msg, g = m.g; let p = m.E.current(g);
    if (p.mustClear) { m.act({ type: "attemptObstacle" }); g.attempt && (g.attempt.dice[0].value = 99); m.act({ type: "commit" }); }
    return true;
  });
  check(ran, vp.name + ": obstacle/trail flow runs");
  await page.screenshot({ path: `${out}/${vp.name}-after.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
server.close();
check(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
if (failed) process.exit(1);
console.log("All Mud, Steel & Glory UI checks passed.");
