// Reload test: a reload mid-game (e.g. the claude.ai artifact republished) lands back in the game.
// Run: node tools/msg-standalone.mjs <dir> && node client/games/mud-steel-glory/tests/reload.mjs <dir> <shotsDir>
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
const root = process.argv[2];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split("?")[0]); const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); });
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?hook=1`;
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs").href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem("msg-tips", "9"); } catch (e) {} });
const page = await ctx.newPage(); const errors = [];
page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
let bad = 0; const check = (c, m) => { console.log((c ? "ok - " : "FAIL: ") + m); if (!c) bad++; };
const vis = (id) => page.evaluate((id) => !document.querySelector(id).hidden, id);
await page.goto(url); await page.waitForTimeout(500);
check(await vis("#screen-home"), "fresh load shows home");
await page.click("#btn-new");
await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start"); // default seats: you vs computer
await page.waitForTimeout(800);
check(await vis("#screen-game"), "game screen after start");
const phase1 = await page.evaluate(() => window.__msg.g.phase), id1 = await page.evaluate(() => window.__msg.g.saveId);
await page.waitForTimeout(1500);
await page.reload(); await page.waitForTimeout(1200);
check(await vis("#screen-game"), "reload mid-game lands back in the game (was phase " + phase1 + ")");
check(await page.evaluate(() => window.__msg.g && window.__msg.g.saveId) === id1, "same game resumed");
check(/Back in your game/.test(await page.textContent("#toast")), "toast says so");
await page.screenshot({ path: process.argv[3] + "/after-reload.png" });
// leave through the menu: Home, then reload stays home with Continue
await page.evaluate(() => { document.querySelector(".handoff:not([hidden]) .key-amber")?.click(); });
await page.click("#btn-menu"); await page.waitForTimeout(200);
await page.locator("#sheet button", { hasText: /^Home$/ }).click(); await page.waitForTimeout(300);
await page.reload(); await page.waitForTimeout(800);
check(await vis("#screen-home"), "after choosing Home, a reload stays on home");
check(await vis("#btn-continue"), "Continue game is offered");
check(!errors.length, "no console errors " + errors.join(" | "));
await browser.close(); server.close(); process.exit(bad ? 1 : 0);
