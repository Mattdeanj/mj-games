// Full-game regression: a 2-player game (seat 1 human, played by script through the real UI's act(),
// seat 2 computer) runs to the finish screen at 393x852 (phone) and 1280x800 (laptop) with no errors.
// Run: node client/games/mud-steel-glory/tests/fullgame.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.."); // client/
const out = process.argv[2] || "/tmp/msg-shots";
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.PLAYWRIGHT_MODULE || "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(pathToFileURL(pwPath).href);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const f = path.join(root, u.endsWith("/") ? u + "index.html" : u);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
let failed = false;
function check(c, m) { if (!c) { failed = true; console.error("FAIL:", m); } else console.log("ok -", m); }

for (const [name, vp, mobile] of [["phone", { width: 393, height: 852 }, true], ["laptop", { width: 1280, height: 800 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-mute", "1"); });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url);
  await page.click("#btn-new");
  await page.locator(".seat").nth(1).locator(".seat-kind .chip").nth(1).click(); // seat 2: computer
  await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  const t0 = Date.now();
  let steps = 0, stuck = 0, lastSig = "";
  while (Date.now() - t0 < 300000) {
    const st = await page.evaluate(() => {
      const m = window.__msg, g = m.g;
      if (!g) return "none";
      if (g.phase === "over") return "over";
      const vis = (s) => { const n = document.querySelector(s); return n && !n.hidden && n.offsetParent !== null; };
      if (vis("#handoff")) { document.querySelector("#handoff .key-amber").click(); return "handoff"; }
      const cer = document.querySelector(".ceremony button"); if (cer) { cer.click(); return "ceremony"; }
      const cur = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : m.E.current(g);
      if (cur.cpu) { const skip = [...document.querySelectorAll(".cpu-bar button")].find((b) => b.textContent === "Skip"); if (skip) skip.click(); return "cpu"; }
      if (vis("#sheet")) { const c = document.querySelector("#sheet .close"); if (c) c.click(); }
      const a = window.MSGAI.next(g, "boss");
      const r = m.act(a);
      return (r && r.ok === false ? "bad:" + a.type + ":" + r.error : "act:" + a.type) + "|" + g.round + ":" + g.turn + ":" + g.log.length;
    });
    if (st === "over") break;
    if (st.startsWith("bad:")) { stuck++; if (stuck > 50) { check(false, name + ": the script's action keeps failing (" + st + ")"); break; } }
    if (st === lastSig) { stuck++; if (stuck > 400) { check(false, name + ": game stalled at " + st); break; } } else if (!st.startsWith("bad:")) stuck = 0;
    lastSig = st; steps++;
    await page.waitForTimeout(st === "cpu" ? 120 : 30);
  }
  const over = await page.evaluate(() => window.__msg.g.phase === "over");
  check(over, name + ": the game reached the finish (" + steps + " steps, " + Math.round((Date.now() - t0) / 1000) + "s)");
  await page.waitForTimeout(600);
  const last = page.locator(".ceremony button"); if (await last.count()) await last.first().click(); // "See the finish"
  await page.waitForTimeout(1200);
  check(await page.locator(".finish-podium").first().isVisible().catch(() => false), name + ": the finish screen shows");
  await page.screenshot({ path: path.join(out, "fullgame-" + name + ".png") });
  // the replay scrubs: round 0 shows only the starts, mid-game shows fewer claim pins than the end
  const pins = async () => page.locator("#sheet .fm-claim").count();
  const endPins = await pins();
  const rng = page.locator('#sheet input[aria-label="Replay round"]');
  check(await rng.count() === 1 && endPins > 0, name + ": the replay scrubber shows claim pins (" + endPins + ")");
  if (await rng.count()) {
    await rng.fill("0"); await rng.dispatchEvent("input");
    check(await pins() === 0, name + ": round 0 shows no claims");
    const mid = await page.evaluate(() => Math.floor(window.__msg.g.round / 2));
    await rng.fill(String(mid)); await rng.dispatchEvent("input");
    const mp = await pins(); check(mp <= endPins, name + ": mid-game shows " + mp + " of " + endPins + " claims");
    await page.screenshot({ path: path.join(out, "fullgame-" + name + "-replay.png") });
  }
  check(errors.length === 0, name + ": no console errors" + (errors.length ? " (" + errors.slice(0, 3).join(" | ") + ")" : ""));
  await ctx.close();
}
await browser.close();
server.close();
if (failed) process.exit(1);
console.log("Full-game checks passed.");
