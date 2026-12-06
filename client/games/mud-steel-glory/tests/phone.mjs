// Phone play (393x852 portrait): full-screen map, dock tabs, pull-up drawer, camera follow.
// Run: node client/games/mud-steel-glory/tests/phone.mjs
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
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false;
function check(c, m) { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); }
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
const page = await ctx.newPage();
const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url);
await page.click("#btn-new"); await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click("#btn-start");
for (let i = 0; i < 2; i++) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click('[data-st="NH"]', { force: true }); await page.click("#sheet .key-amber"); }
if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
await page.waitForTimeout(1800);
check(await page.evaluate(() => document.body.classList.contains("phone")), "phone layout is on");
check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 2), "no page scroll during play");
const mapH = await page.evaluate(() => document.querySelector(".map").getBoundingClientRect().height);
check(mapH > 600, "map fills the screen (" + Math.round(mapH) + "px tall)");
const ny = await page.locator('[data-st="NH"] path.fill').boundingBox();
check(ny && ny.width > 12, "camera frames the driver's region (NH " + (ny ? Math.round(ny.width) : 0) + "px wide)");
await page.screenshot({ path: "/tmp/msg-shots/phone2-map.png" });
await page.click('.dock-tab[data-tab="rig"]');
await page.waitForTimeout(400);
check(await page.locator("#side.open .dash").isVisible(), "Rig tab opens the dashboard drawer");
const db = await page.locator("#side .dash").boundingBox();
check(db && db.y + db.height <= 852 - 60, "dashboard fits above the dock");
await page.screenshot({ path: "/tmp/msg-shots/phone2-rig.png" });
await page.click('.dock-tab[data-tab="here"]');
await page.waitForTimeout(400);
check(await page.locator("#side .here-card").isVisible(), "Here tab shows the state card");
await page.screenshot({ path: "/tmp/msg-shots/phone2-here.png" });
await page.click('.dock-tab[data-tab="here"]');
await page.waitForTimeout(400);
check(await page.evaluate(() => !document.querySelector("#side").classList.contains("open")), "tapping the open tab closes the drawer");
const t0 = await page.evaluate(() => window.__msg.g.turn);
await page.click(".dock-end");
await page.waitForFunction(() => window.__msg.g.turn !== 0 || window.__msg.g.round > 1, null, { timeout: 30000 });
check(true, "End turn in the dock passes the turn");
check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
