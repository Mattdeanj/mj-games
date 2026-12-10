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
for (const vp of [{ n: "land", width: 852, height: 393, isMobile: true, hasTouch: true }, { n: "tabp", width: 820, height: 1180, isMobile: true, hasTouch: true }, { n: "tabl", width: 1180, height: 820, isMobile: true, hasTouch: true }, { n: "lap", width: 1280, height: 800 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: 1.5 });
  await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`);
  await page.click("#btn-new"); await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click("#btn-start");
  for (const st of ["NH", "NH"]) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click(`[data-st="${st}"]`, { force: true }); await page.click("#sheet .key-amber"); }
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.waitForTimeout(1500);
  if (vp.n === "land") {
    const r = await page.evaluate(() => { const d = document.querySelector(".dash").getBoundingClientRect(); return { bottom: d.bottom, h: innerHeight }; });
    if (r.bottom > r.h + 1) { failed = true; console.error("FAIL:", vp.n, "dashboard runs off screen", r); } else console.log("ok -", vp.n, "dashboard fits");
    // chunk 108: mid-run the whole tray (down to its odds line) and the dashboard with its caption fit the column
    await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; g.t.used = 0; m.refresh(); m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); });
    await page.waitForTimeout(2500);
    const f = await page.evaluate(() => { const s = document.querySelector(".side").getBoundingClientRect().bottom, b = (q) => { const e = document.querySelector(q); return e ? Math.round(e.getBoundingClientRect().bottom) : null; }; return { side: Math.round(s), tray: b(".side > .tray"), dash: b(".side > .dash-card") }; });
    if (!f.tray || f.tray > f.side + 1 || f.dash > f.side + 1) { failed = true; console.error("FAIL:", vp.n, "run tray or dashboard needs a scroll", f); } else console.log("ok -", vp.n, "run tray and dashboard fit without a scroll");
  } else {
    // chunk 73: tablets and laptops show the Here card's next-move key (Run / Attempt) without a scroll,
    // and the dashboard still fits on screen whole once the column is scrolled to it
    const k = await page.evaluate(() => { const b = document.querySelector("#side .here-card .trail .key-amber, #side .here-card .obs-go"); const r = b && b.getBoundingClientRect(); return r ? { bottom: r.bottom, h: innerHeight } : null; });
    if (!k || (vp.n !== "tabp" && k.bottom > k.h + 1)) { failed = true; console.error("FAIL:", vp.n, "Here card's key is below the fold", k); } else console.log("ok -", vp.n, "Here card's key on screen (" + Math.round(k.bottom) + " of " + k.h + ")");
    const r = await page.evaluate(() => { const d = document.querySelector(".dash"); d.scrollIntoView({ block: "end" }); const b = d.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight }; });
    if (r.bottom > r.h + 1 || r.top < 0) { failed = true; console.error("FAIL:", vp.n, "dashboard doesn't fit on screen", r); } else console.log("ok -", vp.n, "dashboard fits once scrolled to");
  }
  await ctx.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);

