// node tests/gear-menus.mjs   (ONLY=node for the part without a browser)
// Gear cards belong to menus (GEAR_IN in js/rigs.js): each menu's garage has a Gear tab with its own cards and its own picks,
// every card has a picture on a sheet, and the nine cards that came with the racing, demolition and heist sets do something.
import assert from "node:assert/strict";
import fs from "node:fs";
import { serve } from "./serve.mjs";
import { RIG, RIGS, GEAR, GEAR_BY_ID, GEAR_IN, GEAR_SLOTS, gearArt, fitIds, fitsRig } from "../js/rigs.js";
import { INDEX } from "../js/indexes.js";
// ---- the sets and the sheets
const PLACE = ["crawl", "race", "derby", "heist"], file = f => new URL("../" + f, import.meta.url);
assert.deepEqual(Object.keys(GEAR_IN), PLACE); for (const p of PLACE) { assert.equal(new Set(GEAR_IN[p]).size, GEAR_IN[p].length, p + ": no card twice"); for (const id of GEAR_IN[p]) assert.ok(GEAR_BY_ID[id], p + " names a card that is not there: " + id); assert.ok(GEAR_IN[p].filter(id => !GEAR_BY_ID[id].off).length >= GEAR_SLOTS, p + " can fill its slots"); }
for (const g of GEAR) assert.ok(PLACE.some(p => GEAR_IN[p].includes(g.id)), g.id + " is in no menu");
for (const p of PLACE) assert.ok(GEAR_IN[p].some(id => PLACE.filter(q => GEAR_IN[q].includes(id)).length === 1), p + " has cards of its own");
const spots = GEAR.map(g => { const a = gearArt(g); assert.ok(fs.existsSync(file(a.sheet)), a.sheet); return [a.sheet, a.x, a.y].join(); }); assert.equal(new Set(spots).size, GEAR.length, "every card has its own picture"); assert.equal(fs.readdirSync(file("art/gear")).filter(f => /^sheet-/.test(f) || GEAR_BY_ID[f.slice(0, -5)]).length, Math.ceil(GEAR.length / 8), "and there is no old one left");
// ---- what the new cards do, by the indexes' own tests
const st = (X, id, ...gear) => X.stats(RIG[id], [...fitIds(RIG[id]), ...gear, "stock"]), supra = st(INDEX.race, "toyota-supra-mk4"), wing = st(INDEX.race, "toyota-supra-mk4", "rear-wing"), brakes = st(INDEX.race, "toyota-supra-mk4", "big-brakes"), light = st(INDEX.race, "toyota-supra-mk4", "lightweight-kit");
for (const [k, v] of Object.entries({ wing, brakes, light })) assert.ok(v.score > supra.score, k + " makes a quicker car: " + supra.score + " to " + v.score);
const bronco = st(INDEX.derby, "ford-bronco"), plated = st(INDEX.derby, "ford-bronco", "armor-plating"); assert.ok(plated.score > bronco.score + 20, "armor plating makes a tougher one: " + bronco.score + " to " + plated.score);
for (const r of RIGS.filter(r => r.slinger || r.beast)) assert.ok(!GEAR.some(g => fitsRig(r, g.id)), r.name + " takes no cards"); assert.ok(!fitsRig(RIG["m1-abrams"], "ram-bumper") && fitsRig(RIG["m1-abrams"], "winch"));
console.log("cards: " + GEAR.length + ", Supra " + supra.score + ", wing " + wing.score + ", brakes " + brakes.score + ", light " + light.score + "; Bronco " + bronco.score + ", plated " + plated.score);
if (process.env.ONLY !== "node") {
  const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const open = async (save, w, h) => { const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.message)); await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify({ gearMine: 1, settings: { quality: "low" }, ...save })); await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog && __rh.state === "menu"); return page; };
  const garage = (page, p) => page.evaluate(p => { __rh._in(p); __rh.garage(false); __rh.garagePlace("gear"); }, p), cards = page => page.evaluate(() => [...document.querySelectorAll(".gear-pick")].filter(c => c.getClientRects().length).map(c => c.dataset.id)), on = page => page.evaluate(() => [...document.querySelectorAll('.gear-pick[aria-pressed="true"]')].filter(c => !c.hidden).map(c => c.dataset.id).sort());
  try {
    // an old save: each menu starts with those of its picks that it has
    let page = await open({ rig: "ford-bronco", gear: ["winch", "coilovers", "roll-cage", "nitrous"] }, 393, 660);
    assert.deepEqual(await page.evaluate(() => [__rh.save.gear, __rh.save.kits]), [["winch", "coilovers", "roll-cage", "nitrous"], { race: ["coilovers", "roll-cage", "nitrous"], derby: ["roll-cage", "nitrous"], heist: ["coilovers", "nitrous"] }], "old picks are shared out");
    for (const p of PLACE) {
      await garage(page, p); assert.deepEqual((await cards(page)).sort(), GEAR_IN[p].slice().sort(), p + " shows its own cards, and only those"); assert.match(await page.locator(".bay-key[data-bay=gear]").innerText(), /^gear\s*\d$/i);
      const seen = await page.evaluate(() => ({ other: ["rig-detail", "fit", "stock-row", "convoy-pick"].filter(c => document.querySelector("." + c)?.getClientRects().length), wide: document.querySelector(".shop-sheet").scrollWidth - document.querySelector(".shop-sheet").clientWidth, over: [...document.querySelectorAll(".gear-page b, .gear-page small, .gear-head *, .bay-key")].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(e => e.textContent), h: document.querySelector(".gear-page h3").textContent }));
      assert.deepEqual(seen.other, [], p + ": the Gear tab is a page of its own"); assert.ok(seen.wide <= 0, p + ": nothing runs off the side"); assert.deepEqual(seen.over, [], p + ": no words cut off"); assert.match(seen.h, { crawl: /Trail/, race: /Racing/, derby: /Demolition/, heist: /Heist/ }[p]);
      await page.locator('.bay-key[data-bay="tires"]').tap(); assert.equal((await cards(page)).length, 0, p + ": and the mods have no cards among them"); await page.locator('.bay-key[data-bay="gear"]').tap();
    }
    // a pick in one menu stays there, and is what is driven with on that menu's maps
    await garage(page, "race"); await page.locator('.gear-pick[data-id="rear-wing"]').tap(); assert.deepEqual(await on(page), ["coilovers", "nitrous", "rear-wing", "roll-cage"]); await page.locator('.gear-slot[data-id="roll-cage"]').tap(); assert.deepEqual(await on(page), ["coilovers", "nitrous", "rear-wing"], "a slot takes its card off");
    assert.deepEqual(await page.evaluate(() => [__rh.save.gear, __rh.save.kits.derby]), [["winch", "coilovers", "roll-cage", "nitrous"], ["roll-cage", "nitrous"]], "the other menus keep theirs");
    assert.deepEqual(await page.evaluate(() => ["race", "crawl", "derby", "heist"].map(p => __rh.build(null, p).includes("rear-wing"))), [true, false, false, false]); assert.ok(await page.evaluate(() => { const a = __rh; return a._me("k5").gear.includes("rear-wing") && !a._me("t34").gear.includes("rear-wing") && a._me("k99").gear.includes("roll-cage"); }), "a room is joined with the gear of its map's menu");
    for (const id of ["big-brakes", "lightweight-kit", "trail-lights"]) await page.locator('.gear-pick[data-id="' + id + '"]').tap(); await page.locator('.gear-pick[data-id="roll-cage"]').tap(); assert.equal((await on(page)).length, GEAR_SLOTS, "six at most"); assert.match(await page.locator(".gear-head .sub").textContent(), /slots are full/);
    // Reset takes this menu's cards off and no other's
    await page.locator('.bay-key[data-bay="rig"]').tap(); await page.locator(".fit-reset button").tap(); await page.locator(".fit-reset-yes").tap(); assert.deepEqual(await page.evaluate(() => [__rh.save.kits.race, __rh.save.gear.length, __rh.save.kits.heist.length]), [[], 4, 2]);
    await page.reload(); await page.waitForFunction(() => window.__rh && __rh.catalog); assert.deepEqual(await page.evaluate(() => [__rh.save.kits.race, __rh.save.kits.heist]), [[], ["coilovers", "nitrous"]], "kept");
    // a rival has the racing cards, and what it came with
    await page.evaluate(() => { const a = __rh; a._in("race"); a.garage(false, { build: a.save.race.cars[0], title: "Rival", note: "", back() {} }); a.garagePlace("gear"); }); { const l = await cards(page); assert.ok(l.includes("rear-wing") && l.includes("air-lockers") && !l.includes("winch"), "a rival's cards: " + l); }
    // Hunted is in the heist menu but is a mud road: its garage and its drive take the trail gear
    assert.deepEqual(await page.evaluate(() => { const a = __rh; a._editOff(); a.goTo("heist"); a.huntScreen(); a.save.gear = ["winch"]; a.save.kits.heist = ["nitrous"]; const out = [a.gearOf()]; [...document.querySelectorAll("#menu button")].find(b => b.textContent === "Change your rig").click(); out.push(a.gearOf(), a._me("k98").gear.includes("winch")); a.home(); return [...out, a.gearOf()]; }), [["winch"], ["winch"], true, ["nitrous"]], "Hunted with the trail gear");
    // one that takes no cards says so
    await page.evaluate(() => __rh._editOff()); const bare = RIGS.find(r => r.slinger || r.beast).id; await page.evaluate(r => { __rh.save.rig = r; __rh.garage(false); __rh.garagePlace("gear"); }, bare); assert.equal((await cards(page)).length, 0); assert.ok((await page.locator(".gear-none").innerText()).length > 10);
    assert.deepEqual(page.errs, []); await page.context().close();
    for (const [w, h] of [[852, 393], [1280, 720], [1024, 1366]]) { page = await open({ rig: "ford-bronco", gear: [] }, w, h); await garage(page, "heist"); const q = await page.evaluate(() => { const r = document.querySelector(".gear-pick").getBoundingClientRect(), S = document.querySelector(".shop-sheet"); return { w: r.width, side: S.scrollWidth - S.clientWidth, keys: [...document.querySelectorAll(".bay-key")].every(k => k.getBoundingClientRect().right <= innerWidth + 1 && k.scrollWidth <= k.clientWidth + 1) }; }); assert.ok(q.w > 130 && q.side <= 0 && q.keys, w + "x" + h + ": " + JSON.stringify(q)); assert.deepEqual(page.errs, []); await page.context().close(); }
  } finally { await browser.close(); s.close(); }
}
console.log("Gear menus check passed.");
