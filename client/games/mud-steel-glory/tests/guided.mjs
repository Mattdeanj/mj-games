// Guided first game: offered on home, coach steps advance when the player does the thing.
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
for (const [name, vp, m] of [["phone", { width: 393, height: 852 }, true], ["laptop", { width: 1280, height: 800 }, false]]) {
const ctx = await browser.newContext({ viewport: vp, isMobile: m, hasTouch: m });
await ctx.addInitScript(() => { localStorage.setItem("msg-mute", "1"); });
const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url);
check(await page.isVisible("#btn-guided"), name + ": home offers the guided game");
await page.click("#btn-guided"); await page.waitForTimeout(1200);
const step = async () => page.evaluate(() => (document.querySelector("#guide .coach-k") || {}).textContent || "");
check((await step()).includes("1 of"), name + ": guide starts at step 1");
await page.screenshot({ path: out + "/guide-" + name + "-1.png" });
await page.click("#guide .key-amber"); // next
await page.evaluate(() => window.__msg.act({ type: "shift", to: "4H" })); await page.waitForTimeout(400);
check((await step()).includes("3 of"), name + ": shifting into 4H advances the guide (" + await step() + ")");
await page.click("#guide .key-amber");
await page.evaluate(() => window.__msg.act({ type: "attemptTrail", trail: window.__msg.D.states.TN.trails[0] })); await page.waitForTimeout(500);
check((await step()).includes("5 of"), name + ": running the trail advances (" + await step() + ")");
await page.screenshot({ path: out + "/guide-" + name + "-5.png" });
// fix list: a reload (the offline copy reloads on every publish) keeps the tour's step
await page.reload(); await page.waitForTimeout(1500);
check((await step()).includes("5 of"), name + ": the tour step survives a reload (" + await step() + ")");
check(!/You's|You starts/.test(await page.evaluate(() => document.body.textContent)), name + ": no \"You's turn\" / \"You starts\" wording");
console.log(name, errors);
await ctx.close(); }
await browser.close(); server.close();
if (failed) process.exit(1);
console.log("Guided game checks passed.");
