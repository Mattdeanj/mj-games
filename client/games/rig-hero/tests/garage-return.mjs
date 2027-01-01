// node tests/garage-return.mjs
// The Garage goes back where it was opened from: the derby and the race get you back, with their choices kept, by every way out;
// from the camp it still leads on to the trails. SHOT=dir keeps pictures. The rig is its print here: this is about the keys, and the
// 3D garage (tests/workshop.mjs) takes a second or more a frame without a graphics chip. LIVE=1 has it in 3D, slowly.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), SHOT = process.env.SHOT;
await Promise.all([["phone", 393, 852], ["small", 375, 667], ["side", 852, 393]].map(async ([view, W, H]) => {      // side by side: each has its own browser window
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.addInitScript(() => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: "low" } })); });
  if (!process.env.LIVE) await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) && this.className === "rig-live" ? null : g.call(this, t, ...a); }; });
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.state);
  const key = t => page.locator("#menu button:visible, #sheet button:visible").getByText(t, { exact: true }).first(), tap = t => key(t).tap(), shot = n => SHOT ? page.screenshot({ path: SHOT + "/" + n + "-" + view + ".png" }) : null;
  const seen = t => page.locator("#menu button:visible", { hasText: t }).count();
  const whole = async t => assert.ok(await page.evaluate(t => { const k = [...document.querySelectorAll("#menu button")].find(b => b.textContent === t && b.getClientRects().length), r = k.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && k.scrollWidth <= k.clientWidth + 1 && k.scrollHeight <= k.clientHeight + 1; }, t), view + ": \"" + t + "\" is whole and on the screen");
  const swap = () => page.evaluate(() => { const c = [...document.querySelectorAll(".card-pick:not(.gear-pick)")].find(c => !c.hidden && !c.disabled && c.dataset.id !== window.__rh.save.rig); c.click(); return c.dataset.id; });
  for (const [mode, name, title, go] of [["derby", "Back to the derby", "Demolition derby", "Into the pit"], ["race", "Back to the race", "Race", "Pick a track"]]) {
    const at = () => page.evaluate(() => ({ h: document.querySelector("#menu h2").textContent, mode: window.__rh.mode, n: window.__rh.save[window.__rh.mode]?.n, level: window.__rh.save[window.__rh.mode]?.level, rig: window.__rh.save.rig, top: document.getElementById("menu").scrollTop }));
    const back = async (rig, top, how) => { await key("Change your rig").waitFor(); const a = await at(), say = view + " " + mode + ", " + how; assert.deepEqual([a.h, a.mode, a.n, a.level, a.rig], [title, mode, 3, "hard", rig], say); assert.ok(Math.abs(a.top - top) < 4, say + ": where it was on the page, " + a.top + " for " + top); assert.ok((await page.locator(".race-car").first().textContent()).includes(await page.evaluate(() => window.__rh.rigName(window.__rh.save.rig))), say + ": the new rig is on your card"); assert.equal(await seen(go), 1, say + ": the way on is there"); };
    await page.evaluate(() => window.__rh.home()); await page.evaluate(m => window.__rh.goTo(m), mode); await page.locator(".spot", { hasText: "Opponents" }).tap();
    await page.locator('[aria-label="Computer opponents"] button').nth(2).tap(); await page.locator('[aria-label="Difficulty"] button').nth(2).tap();
    const enter = async () => { await key("Change your rig").scrollIntoViewIfNeeded(); const top = (await at()).top; await tap("Change your rig"); await key(name).waitFor(); assert.equal(await seen("Continue to trails"), 0, view + " " + mode + ": no way on to the trails"); return top; };
    let top = await enter(); assert.equal(await page.locator('.lot-tab[aria-pressed="true"]').getAttribute("data-show"), mode === "race" ? "street" : "heavy", view + " " + mode + ": the tab that fits it"); let rig = await swap(); await whole(name); await shot("lot-" + mode); await tap(name); await back(rig, top, "from the lot"); await shot("back-" + mode);
    top = await enter(); rig = await swap(); await tap("Back"); await back(rig, top, "the Back key");
    top = await enter(); await page.evaluate(() => window.__rh.padUI._back(document.getElementById("menu"))); await back(rig, top, "a controller's back button");
    top = await enter(); await tap("Mods and gear"); await key(name).scrollIntoViewIfNeeded(); await whole(name); await shot("foot-" + mode); await tap(name); await back(rig, top, "from the foot of the mods");
    // by way of the convoy rig's own setup
    top = await enter(); await tap("Mods and gear"); await page.selectOption(".convoy-pick select", { index: 2 }); await tap("Gear and mods"); await tap("Done"); await key(name).waitFor(); assert.equal(await seen("Continue to trails"), 0); await key(name).scrollIntoViewIfNeeded(); await tap(name); await back(rig, top, "after the convoy rig");
  }
  // from the camp: on to the trails, and home again
  await page.evaluate(() => { window.__rh.home(); window.__rh.garage(); }); assert.equal(await seen("Continue to trails"), 1, view + ": from the camp"); assert.equal(await seen("Back to the"), 0); await tap("Back"); assert.ok(await page.evaluate(() => document.getElementById("menu").classList.contains("camp")), view + ": Back goes to the camp");
  assert.deepEqual(errs, []); console.log(view + ": derby, race and camp"); await ctx.close();
}));
await browser.close(); s.close?.(); console.log("Garage return check passed."); process.exit(0);
