// node tests/garage-gear.mjs
// The Garage starts with no gear cards picked: a new player, and once a save that still holds the six cards the game
// used to hand out. Cards the player picked themselves are kept.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { DEFAULT_GEAR } from "../js/rigs.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SHOT = process.env.SHOT;
const garage = async (start, shot) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  if (start) await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify(start));
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.save);
  await page.evaluate(() => { window.__rh.garage(false); window.__rh.garagePlace("shop"); }); await page.waitForSelector(".gear-pick");
  const out = await page.evaluate(() => { const a = window.__rh, r = [...document.querySelectorAll(".gear-pick")];
    return { gear: a.save.gear.slice(), build: a.build(), pressed: r.filter(c => c.getAttribute("aria-pressed") === "true").map(c => c.dataset.id), head: [...document.querySelectorAll("*")].map(e => e.childElementCount ? "" : e.textContent).find(t => /^Gear: \d+ of \d+ slots/.test(t)) }; });
  if (SHOT && shot) { await page.locator(".gear-pick").first().scrollIntoViewIfNeeded(); await page.screenshot({ path: SHOT + "/" + shot + ".png" }); }
  // picking a card still works, and it is kept over a reload
  await page.locator('.gear-pick[data-id="winch"]').tap(); out.afterTap = await page.evaluate(() => window.__rh.save.gear.slice());
  await page.reload(); await page.waitForFunction(() => window.__rh && window.__rh.save); out.afterReload = await page.evaluate(() => window.__rh.save.gear.slice());
  assert.deepEqual(errs, [], "no page errors"); await ctx.close(); return out;
};
try {
  let o = await garage(null, "garage-no-gear");
  assert.deepEqual(o.gear, [], "a new player has no gear picked"); assert.deepEqual(o.pressed, [], "no gear card shows as picked"); assert.match(o.head, /^Gear: 0 of/, "the count reads 0: " + o.head);
  assert.ok(!o.build.some(id => DEFAULT_GEAR.includes(id)), "the rig is built with none of the old starting cards");
  assert.deepEqual(o.afterTap, ["winch"], "a tapped card is picked"); assert.deepEqual(o.afterReload, ["winch"], "and kept");
  o = await garage({ rig: "toyota-4runner", gear: DEFAULT_GEAR.slice() });
  assert.deepEqual(o.gear, [], "a save still on the six old starting cards is cleared"); assert.deepEqual(o.afterReload, ["winch"], "once: what is picked after that stays");
  o = await garage({ gear: DEFAULT_GEAR.slice(), gearMine: 1 });
  assert.deepEqual(o.gear, DEFAULT_GEAR, "the same six picked by hand afterwards are kept");
  o = await garage({ gear: ["winch", "air-lockers", "nitrous"] });
  assert.deepEqual(o.gear, ["winch", "air-lockers", "nitrous"], "a player's own picks are kept"); assert.deepEqual(o.pressed.sort(), ["air-lockers", "nitrous", "winch"], "and shown as picked");
  // Stock capability is what a rig drives on until the player picks the full off-road kit; a pick made before that is kept
  const kit = async start => { const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
    if (start) await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify(start));
    const open = async () => { await page.waitForFunction(() => window.__rh && window.__rh.save); await page.evaluate(() => { window.__rh.garage(false); window.__rh.garagePlace("shop"); }); await page.waitForSelector(".stock-pick"); };
    const read = () => page.evaluate(() => { const a = window.__rh, has = l => l.includes("stock"); return { you: has(a.build()), rivals: a.save.race.cars.map(c => has(a.buildOf(c))), convoy: a.convoyGear() && has(a.convoyGear()), derby: a.derbySetup().cars.map(c => has(c.gear)), pick: document.querySelector('.stock-pick [aria-pressed="true"]').textContent }; });
    await page.goto(s.url + "?hook=1"); await open(); const out = await read(); if (SHOT && !start) await page.locator(".stock-row").screenshot({ path: SHOT + "/kit-stock.png" });
    await page.locator(".stock-pick button", { hasText: "Full off-road kit" }).tap(); out.full = await read(); if (SHOT && !start) await page.locator(".stock-row").screenshot({ path: SHOT + "/kit-full.png" }); await page.reload(); await open(); out.kept = await read();
    // the convoy rig set up in the Garage on its own keeps its own pick, and opening its setup picks nothing
    await page.evaluate(() => { const a = window.__rh, b = { rig: "suzuki-jimny", gear: [], fit: {} }; a.save.convoy = "suzuki-jimny"; a.save.convoyBuild = b; a._editOn(b); a.persist(); a._editOff(); }); out.mate = await read();
    assert.deepEqual(errs, [], "no page errors"); await ctx.close(); return out; };
  let k = await kit(null); assert.equal(k.pick, "Stock capability"); assert.ok(k.you && k.rivals.every(Boolean) && k.derby.every(Boolean), "a new player and every computer rig start on stock: " + JSON.stringify(k));
  assert.ok(!k.full.you && k.full.pick === "Full off-road kit", "the full kit can be picked"); assert.ok(!k.kept.you, "and is kept over a reload"); assert.ok(k.mate.convoy === true && !k.mate.you, "the convoy rig has its own pick");
  k = await kit({ rig: "toyota-4runner", gear: ["winch"], gearMine: 1 }); assert.ok(k.you, "a save that never touched the choice goes to stock");
  k = await kit({ gear: [], gearMine: 1, stock: false, convoy: "suzuki-jimny", convoyBuild: { rig: "suzuki-jimny", gear: [], fit: {}, stock: false }, race: { cars: [{ rig: "ford-bronco", gear: [], fit: {}, stock: false }] } });
  assert.ok(!k.you, "one who had switched stock off keeps the full kit"); assert.ok(k.convoy && k.rivals[0], "a computer rig whose false was only ever written for it goes to stock");
  k = await kit({ gear: [], gearMine: 1, stock: true }); assert.ok(k.you, "one who had it on keeps it");
  console.log("Garage gear check passed.");
} finally { await browser.close(); s.close && s.close(); }
