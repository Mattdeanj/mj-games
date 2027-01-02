// node tests/small-chip.mjs : on Windows, on the small chip of a two-chip laptop, the game says once how to get the gaming
// card, names the browser it is open in, and Settings shows the same. In a tab and as an installed app. On a good chip, or in the
// Windows app on a computer with that one chip only: nothing. And a first-time player starts on Low only on an older built-in chip.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SMALL = "ANGLE (AMD, AMD Radeon(TM) 780M Graphics (0x00001900) Direct3D11 vs_5_0 ps_5_0, D3D11)", OLD = "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)", BIG = "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)";
const run = async ([name, chip, app, chips, start]) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36" }), page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(String(e)));
  await page.addInitScript(([chip, app, chips]) => {
    if (chips) window.rigHeroApp = { version: "1", chips };
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    const was = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (k) { return k === 0x9246 ? chip : was.call(this, k); };
    if (app) { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode: standalone/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q); }
  }, [chip, app, chips]);
  const open = async () => { await page.goto(s.url + "?hook=1"); await page.waitForSelector(".spot", { timeout: 60000 }); await page.waitForTimeout(500); return page.evaluate(() => { const q = document.querySelector("#sheet"); return q.hidden ? "" : q.innerText; }); };
  const first = await open();
  if (chip === BIG || chips === 1) assert.equal(first, "", name + ": nothing to say");
  else { assert.match(first, /Radeon 780M Graphics/, name); assert.match(first, /Add Google Chrome/, name); assert.equal(/app runs inside/.test(first), app, name); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + name + ".png" }); assert.equal(await open(), "", name + ": said once"); }
  assert.equal(await page.evaluate(() => window.__rh.settings.quality), start, name + ": what it starts on");
  // put on Low for the small chip, then the gaming card is switched on: Medium again. Low picked by hand stays.
  if (start === "low") {
    const swap = async pick => { const q = await ctx.newPage(); await q.addInitScript(([chip]) => { Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }); const was = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (k) { return k === 0x9246 ? chip : was.call(this, k); }; }, [BIG]); await q.goto(s.url + "?hook=1"); await q.waitForFunction(() => window.__rh && window.__rh.state === "menu"); const v = await q.evaluate(p => { const a = window.__rh, was = a.settings.quality; if (p) { a.settingsSheet(); document.querySelector('[data-set="quality"] button').click(); } return was; }, pick); await q.close(); return v; };
    await page.evaluate(() => window.__rh.persist()); assert.equal(await swap(true), "medium", name + ": the gaming card switched on later"); assert.equal(await swap(false), "low", name + ": Low picked by hand stays");
  }
  const set = await page.evaluate(() => { const a = window.__rh; a.settingsSheet(); const tab = [...document.querySelectorAll("#sheet button")].find(b => b.textContent === "Picture"); if (tab) tab.click(); return [...document.querySelectorAll("#sheet .row, #menu .row")].map(r => r.textContent).filter(t => /^(Opened in|Graphics chip)/.test(t)); });
  assert.equal(set.length, 2, name + ": both lines in Settings, got " + set); assert.equal(/installed app/.test(set[1]), app, name);
  assert.deepEqual(errs, []); await ctx.close(); console.log(name + ": ok");
};
try { await Promise.all([["tab", SMALL, false, 0, "medium"], ["app", SMALL, true, 0, "medium"], ["gaming-card", BIG, false, 0, "medium"], ["one-old-chip", OLD, false, 1, "low"]].map(run)); console.log("Small chip check passed."); } finally { await browser.close(); s.close(); }
