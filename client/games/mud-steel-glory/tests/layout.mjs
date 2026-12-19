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
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome" });
for (const vp of [{ n: "phone", width: 393, height: 852, isMobile: true, hasTouch: true }, { n: "short", width: 393, height: 660, isMobile: true, hasTouch: true }, { n: "land", width: 852, height: 393, isMobile: true, hasTouch: true }, { n: "tabp", width: 820, height: 1180, isMobile: true, hasTouch: true }, { n: "tabl", width: 1180, height: 820, isMobile: true, hasTouch: true }, { n: "lap", width: 1280, height: 800 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: 1.5 });
  await ctx.addInitScript(() => { localStorage.setItem("msg-tips", "9"); });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/games/mud-steel-glory/?hook=1&nosw=1`);
  const check = (ok, msg) => {
    if (!ok) failed = true;
    console.log(ok ? "ok -" : "FAIL:", vp.n, msg);
  };
  page.on("pageerror", error => check(false, error.message));
  const fits = selector => page.evaluate(q => {
    const e = document.querySelector(q), r = e && e.getBoundingClientRect();
    if (!r || r.width < 1 || r.height < 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) return false;
    for (let n = e.parentElement; n; n = n.parentElement) {
      const a = n.getBoundingClientRect();
      if (/auto|scroll|hidden/.test(getComputedStyle(n).overflowY) && (r.top < a.top - 1 || r.bottom > a.bottom + 1)) return false;
    }
    return true;
  }, selector);
  const screen = async id => {
    const ok = await page.evaluate(q => {
      const e = document.querySelector(q);
      return e.scrollWidth <= e.clientWidth + 1 && Array.from(e.querySelectorAll("button,input")).every(b => {
        const r = b.getBoundingClientRect();
        return !r.width || (r.width >= 44 && r.height >= 44);
      });
    }, id);
    check(ok, id + " fits horizontally with 44px controls");
  };
  check(await page.locator("#home-land path").count() === 48 && await page.locator(".hp-name .badge").count() === 3, "atlas and badges");
  await screen("#screen-home");
  check(await fits("#btn-new"), "New game is above the fold");
  await page.screenshot({ path: path.join(out, vp.n + "-atlas.png") });
  await page.click("#btn-new");
  await screen("#screen-setup");
  await page.screenshot({ path: path.join(out, vp.n + "-seats.png") });
  await page.click('[data-count="4"]');
  check(await page.locator(".seat").count() === 4 && await page.inputValue("#target-score") === "25", "four seats and default target");
  await page.locator(".rig-change").last().click();
  check(await page.locator(".rig-row .rig-pick").count() === 16, "rig strip");
  await page.locator(".rig-row .rig-pick").first().click();
  await page.click('[data-count="2"]');
  await page.locator(".seat").nth(1).locator(".seat-kind .chip").first().click(); await page.click('.setup-mode [data-mode="points"]'); await page.click("#btn-start");
  for (const st of ["NH", "NH"]) { if (await page.evaluate(() => window.__msg.g.phase !== "setup")) break; await page.click(`[data-st="${st}"]`, { force: true }); await page.click("#sheet .key-amber"); }
  if (await page.isVisible("#handoff")) await page.click("#handoff .key-amber");
  await page.waitForTimeout(1500);
  if (vp.width === 393) {
    check(await fits("#map-wrap") && await fits("#dock"), "portrait map and dock");
    await ctx.close();
    continue;
  }
  if (vp.n === "land") {
    await page.click('[data-panel="rig"]');
    const r = await page.evaluate(() => { const d = document.querySelector(".dash").getBoundingClientRect(); return { bottom: d.bottom, h: innerHeight }; });
    if (r.bottom > r.h + 1) { failed = true; console.error("FAIL:", vp.n, "dashboard runs off screen", r); } else console.log("ok -", vp.n, "dashboard fits");
    // Switch views during a roll without discarding the held dice.
    await page.evaluate(() => { const m = window.__msg, g = m.g, p = m.E.current(g); p.at = "UT"; p.mustClear = false; p.doneHere = null; g.t.used = 0; m.refresh(); m.act({ type: "attemptTrail", trail: m.D.states.UT.trails[0] }); });
    await page.waitForTimeout(2500);
    check(await fits("#map-wrap") && await fits(".tray-keys"), "landscape keeps map and run keys on screen");
    await page.locator(".dice .die").first().click();
    await page.click('[data-panel="rig"]');
    check(await fits(".dash-svg") && await fits("#map-wrap"), "landscape rig and map");
    await page.click('[data-panel="play"]');
    check(await page.locator(".die.held").count() === 1, "the selected die survives the Rig tab");
  } else {
    if (vp.n !== "tabp") {
      check(await fits(".dash-svg") && await fits("#map-wrap"), "dashboard and board visible together");
      await page.click('[data-panel="gear"]');
      check(await page.isVisible(".gear-card"), "Gear panel");
      await page.click('[data-panel="log"]');
      check(await page.isVisible(".log-card"), "Log panel");
      await page.click('[data-panel="play"]');
      check(await fits("#side .here-card .trail .key-amber, #side .here-card .obs-go"), "first action is inside the card viewport");
    }
    const k = await page.evaluate(() => { const b = document.querySelector("#side .here-card .trail .key-amber, #side .here-card .obs-go"); const r = b && b.getBoundingClientRect(); return r ? { bottom: r.bottom, h: innerHeight } : null; });
    if (!k || (vp.n !== "tabp" && k.bottom > k.h + 1)) { failed = true; console.error("FAIL:", vp.n, "Here card's key is below the fold", k); } else console.log("ok -", vp.n, "Here card's key on screen (" + Math.round(k.bottom) + " of " + k.h + ")");
    const r = await page.evaluate(() => { const d = document.querySelector(".dash"); d.scrollIntoView({ block: "end" }); const b = d.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight }; });
    if (r.bottom > r.h + 1 || r.top < 0) { failed = true; console.error("FAIL:", vp.n, "dashboard doesn't fit on screen", r); } else console.log("ok -", vp.n, "dashboard fits once scrolled to");
  }
  await page.screenshot({ path: path.join(out, vp.n + "-board.png") });
  await ctx.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);

