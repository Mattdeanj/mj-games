// node tests/open.mjs
// Opening the game, packed as the website and the phone copy have it (tools/rig-hero/pack.mjs): one script comes down, not
// ninety; there is something to see before it is there, and the second time that is the home screen as it was left; a key
// tapped on it early is pressed once the game can answer; a trail drives, with its worker; and a failed load says so.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./harness.mjs";
import { serve } from "./serve.mjs";
import { pack } from "../../../../tools/rig-hero/pack.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const base = fs.mkdtempSync(path.join(os.tmpdir(), "rh-open-")), dir = path.join(base, "rig-hero"); fs.mkdirSync(dir);
for (const d of ["js", "vendor", "css", "index.html"]) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true });
for (const d of ["art", "data", "models", "textures", "sounds", "icons", "manifest.webmanifest"]) fs.symlinkSync(path.join(ROOT, d), path.join(dir, d)); fs.symlinkSync(path.join(ROOT, "../mud-steel-glory"), path.join(base, "mud-steel-glory"));
assert.ok(await pack(dir), "esbuild is installed (npm ci --ignore-scripts)"); assert.deepEqual(fs.readdirSync(path.join(dir, "js")).sort(), ["app.js", "decode-worker.js", "voice-worklet.js"]);
const s = await serve(0, base), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = [], got = []; page.setDefaultTimeout(25000); page.on("pageerror", e => errs.push(e.stack)); page.on("request", r => got.push(r.url()));
  await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, settings: { quality: "low" } })); });
  // the script is held back until it is let through, as on a slow line
  let letGo = null; const hold = () => { let go; const p = new Promise(r => { go = r; }); letGo = go; return p; }; let gate = hold(); await page.route("**/js/app.js", async r => { await gate; await r.continue(); });
  const open = () => page.goto(s.url + "?hook=1", { waitUntil: "commit" }), shut = () => page.evaluate(() => document.getElementById("loading").hidden);
  await open(); await page.getByText("Getting the game ready").waitFor(); assert.match(await page.locator("h1").textContent(), /Rig Hero/); letGo(); await page.locator(".tile", { hasText: "Garage" }).waitFor(); assert.ok(await shut());
  assert.equal(new Set(got.filter(u => /\.js(\?|$)/.test(u) && !/decode-worker/.test(u))).size, 1, "one script opens the game");
  await page.waitForSelector(".camp-still[data-key]"); await page.waitForTimeout(600); /* the browser writes what is kept a moment later: opened again at once on a busy machine, the page can find the copy from before the picture */ gate = hold(); await open(); const tile = page.locator(".tile", { hasText: "Settings" }); await tile.waitFor(); assert.ok(!await page.evaluate(() => window.__rh), "the home screen is there before the game");
  assert.ok(await page.evaluate(() => { const i = document.querySelector(".camp-still"), W = innerWidth, H = innerHeight; return i && i.getAttribute("src").startsWith("data:image/jpeg") && [...document.querySelectorAll(".spot")].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H; }); }), "with the camp as it was left, and every label on the screen");
  await tile.tap(); assert.ok(!await shut(), "an early tap shows it was felt"); letGo(); await page.waitForFunction(() => window.__rh && document.getElementById("loading").hidden); assert.match(await page.locator("#menu").innerText() + await page.locator("#sheet").innerText(), /Graphics/i, "and is answered");
  await page.goto(s.url + "?hook=1&trail=p1"); await page.waitForFunction(() => __rh.game && __rh.game.running, null, { timeout: 60000 }); assert.ok(await page.evaluate(() => document.getElementById("loading").hidden && __rh.menu.hidden)); assert.ok(got.some(u => /decode-worker\.js/.test(u)), "its worker came with it"); assert.deepEqual(errs, []);
  await page.route("**/js/app.js", r => r.abort()); await open(); await page.getByText("The game didn't load").waitFor();
  console.log("Opening check passed.");
} finally { await browser.close(); s.close(); fs.rmSync(base, { recursive: true, force: true }); }
