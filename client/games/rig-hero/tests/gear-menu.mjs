// node tests/gear-menu.mjs      ("Gear menu check passed.")
// The gear menu is short: traction control, launch control, Night and Change rig are in the pause menu and act at once from
// there (the owner, 2026-12-28); the convoy command stays a gear key; the drag strip and the lap circuits keep traction and
// launch control as gear keys too. Also with a controller, in Kid controls, in a race, and the keyboard's 4, 5 and 0.
// SHOTS=dir saves pictures.
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (q, view = { width: 393, height: 852 }, touch = true) => {
  const ctx = await b.newContext({ viewport: view, isMobile: touch, hasTouch: touch, deviceScaleFactor: SHOTS ? 2 : 1 }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.message));
  await page.goto(s.url + q + "&hook=1"); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running && !(__rh.game.busy > 0), null, { timeout: 120000 }); return page;
};
const keys = page => page.evaluate(() => { __rh.game.hud.showActs(true, true); __rh.game.hud.sync(); return [...document.querySelectorAll(".actions .key")].filter(k => !k.hidden && k.offsetParent).map(k => k.firstChild.textContent); });
const wheel = page => page.evaluate(() => __rh.padUI._items().map(i => i.label));
const rows = page => page.evaluate(() => [...document.querySelectorAll("#sheet [data-set]")].map(r => r.dataset.set));
const press = (page, set, name) => page.locator('#sheet [data-set="' + set + '"] button', { hasText: name }).click();
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + n + ".png" }); };
const done = async (page, n) => { assert.deepEqual(page.errs, [], n + ": page errors"); await page.context().close(); };
try {
  // a trail, with a convoy
  let p = await open("?trail=t34&rig=jeep-wrangler-jl&gear=winch,traction-boards&convoy=ford-bronco"), k = await keys(p);
  for (const n of [/^TC/, /^Launch/, /^Night|^Day/, /^Change rig/]) { assert.ok(!k.some(x => n.test(x)), n + " has left the gear menu: " + k); assert.ok(!(await wheel(p)).some(x => n.test(x)), n + " has left the rig wheel"); }
  for (const n of [/^Convoy · /, /^Strap/, /^Jump to convoy/, /^Winch/, /^Camera/]) assert.ok(k.some(x => n.test(x)), n + " is still there: " + k);
  await shot(p, "trail");
  const was = await p.evaluate(() => __rh.game.convoy.mode); await p.locator(".actions .key", { hasText: "Convoy ·" }).tap(); assert.notEqual(await p.evaluate(() => __rh.game.convoy.mode), was, "the convoy key still sends it");
  await p.locator(".pause").tap(); const r = await rows(p); for (const n of ["aids", "launch", "night"]) assert.ok(r.includes(n), n + " is in the pause menu"); await shot(p, "pause");
  await press(p, "aids", "Sport"); await press(p, "launch", "Off"); await press(p, "night", "On");
  await p.locator('#sheet [data-set="aids"]').scrollIntoViewIfNeeded(); await shot(p, "pause-rows");
  assert.deepEqual(await p.evaluate(() => { const g = __rh.game, S = JSON.parse(localStorage.getItem("rig-hero-v1")).settings; return [g.veh.aidMode, g.veh.launchOn, g.night.on, S.aids, S.launchOff]; }), [1, false, true, 1, true], "each acts at once, and the first two are kept");
  await p.evaluate(() => __rh.game.togglePause()); await p.keyboard.press("4"); await p.keyboard.press("5"); await p.keyboard.press("0");
  await p.waitForFunction(() => { const g = __rh.game; return g.veh.aidMode === 2 && g.veh.launchOn && !g.night.on; }, null, { timeout: 20000 });
  await p.locator(".pause").tap(); assert.deepEqual(await p.evaluate(() => ["aids", "launch", "night"].map(n => document.querySelector('#sheet [data-set="' + n + '"] [aria-pressed="true"]').textContent)), ["Off", "On", "Off"], "the rows show what the keyboard did");
  await p.locator("#sheet button", { hasText: "Change rig" }).tap(); await p.waitForFunction(() => __rh._swap && !document.getElementById("menu").hidden); assert.ok(await p.evaluate(() => document.getElementById("sheet").hidden && __rh.game.paused), "the garage opens over the waiting drive");
  await p.evaluate(() => __rh.swapDone()); assert.ok(await p.evaluate(() => !__rh.game.paused && !__rh.hudEl.hidden), "and the drive goes on");
  // Kid controls keep the aids on; what is picked meanwhile counts once they are off
  await p.evaluate(() => { const a = __rh; a.settings.kid = true; a.game.setKid(true); a.game.togglePause(); }); await press(p, "aids", "Sport"); assert.equal(await p.evaluate(() => __rh.game.veh.aidMode), 0);
  await press(p, "kid", "Off"); assert.equal(await p.evaluate(() => __rh.game.veh.aidMode), 1); await done(p, "trail");
  // the main menu's Settings: how the rig drives, but nothing that needs a drive
  p = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); await p.goto(s.url + "?hook=1"); await p.locator(".tile", { hasText: "Settings" }).click();
  const h = await rows(p); assert.ok(h.includes("aids") && h.includes("launch") && !h.includes("night")); await press(p, "aids", "Off"); assert.equal(await p.evaluate(() => __rh.settings.aids), 2); await done(p, "home");
  // where traction and launch control are gear keys as well
  for (const [t, on] of [["k3", true], ["k1", true], ["k5", true], ["k7", false], ["k20", false], ["k4", false], ["p1", false]]) {
    p = await open("?trail=" + t + "&rig=porsche-gt3-rs"); k = await keys(p); assert.equal(k.some(x => /^TC/.test(x)) && k.includes("Launch"), on, t + ": " + k); if (t === "k3") await shot(p, "drag");
    if (on) { const m = await p.evaluate(() => __rh.game.veh.aidMode); await p.evaluate(() => __rh.game.hud.act.aids.click()); assert.equal(await p.evaluate(() => __rh.game.veh.aidMode), (m + 1) % 3); }
    await p.evaluate(() => __rh.game.togglePause()); assert.equal((await rows(p)).includes("night"), t !== "k4", t + ": Night, but not in the arena"); await done(p, t);
  }
  // a race: no new rig half way
  p = await open("?trail=k5&mode=race&rig=porsche-gt3-rs"); await p.evaluate(() => __rh.game.togglePause()); assert.equal(await p.locator("#sheet button", { hasText: "Change rig" }).count(), 0); await done(p, "race");
  // a phone on its side: the menu fits
  p = await open("?trail=t34&rig=jeep-wrangler-jl", { width: 852, height: 393 }); await p.locator(".pause").tap(); await shot(p, "pause-side"); await p.locator('#sheet [data-set="night"]').scrollIntoViewIfNeeded();
  const wide = await p.evaluate(() => { const x = document.querySelector("#sheet .sheet-box"); return x.scrollWidth - x.clientWidth; }); assert.ok(wide <= 1, "nothing runs off the side"); await done(p, "side");
  console.log("Gear menu check passed.");
} finally { await b.close(); s.close(); }
