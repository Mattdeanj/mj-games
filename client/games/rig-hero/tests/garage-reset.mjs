// node tests/garage-reset.mjs
// The Garage's "Reset to factory" key takes every mod and every gear card off the rig picked, after a confirm, and leaves
// other rigs' mods alone. And picking another rig changes the picture, the numbers, the mods and the gear in the same tap:
// the old rig's model is never left on screen while the new one is built.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { RIGS } from "../js/rigs.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SHOT = process.env.SHOT;
const main = RIGS.filter(r => !r.off && r.tab === "offroad"), A = main.find(r => r.id === "jeep-wrangler-jl") || main[0], B = main.find(r => r !== A && !(r.comes || []).length), C = RIGS.find(r => !r.off && (r.comes || []).length);
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  const start = { rig: A.id, gear: ["winch"], gearMine: 1, fit: { [A.id]: { tire: A.tire + 2, lift: 2, susp: "crawl" }, [B.id]: { lift: 1 } } };
  await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify(start));
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.save);
  await page.evaluate(() => { window.__rh.garage(false); window.__rh.garagePlace("shop"); }); await page.waitForSelector(".fit-reset");
  const live = () => page.waitForFunction(() => { const c = document.querySelector(".rig-live"); return c && !c.hidden && !!c.dataset.rig; }, null, { timeout: 60000 });
  await live();
  const fit = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__rh.save.fit)));
  const key = page.locator(".fit-reset button");
  // ---- reset
  assert.match(await page.locator(".fit-reset span").textContent(), /^3 mods and 1 gear card on this rig$/, "the row counts the mods");
  assert.equal(await key.count(), 1); assert.equal(await key.textContent(), "Reset to factory");
  await key.scrollIntoViewIfNeeded(); await key.tap();
  assert.deepEqual(await fit(), start.fit, "the first tap only asks");
  assert.match(await page.locator(".fit-reset span").textContent(), /^Take 3 mods and 1 gear card off the .+\?$/);
  if (SHOT) await page.screenshot({ path: SHOT + "/reset-ask.png" });
  await page.locator(".fit-reset button", { hasText: "Keep" }).tap();
  assert.deepEqual(await fit(), start.fit, "Keep keeps them"); assert.equal(await key.count(), 1, "and the key is back");
  await key.tap(); await page.locator(".fit-reset-yes").tap();
  assert.deepEqual(await fit(), { [B.id]: { lift: 1 } }, "Reset takes every mod off this rig and leaves the other rig's");
  assert.deepEqual(await page.evaluate(() => window.__rh.save.gear.slice()), [], "and every gear card");
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.gear-pick[aria-pressed="true"]')].map(c => c.dataset.id)), [], "no gear card shows as picked");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("rig-hero-v1")).gear), [], "saved");
  assert.ok(!(await page.evaluate(() => window.__rh.build())).some(id => /^(tire|lift|susp|axle|eng|tune|ind|tread)-/.test(id)), "the build carries no mod");
  assert.equal(await key.isDisabled(), true, "nothing left to reset"); assert.match(await page.locator(".fit-reset span").textContent(), /^As it left the factory$/);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.fit-row')].slice(0, 2).map(r => r.querySelector('[aria-checked="true"] small').textContent)), ["stock", "stock"], "tires and lift read stock");
  // a gear card alone is enough to reset
  await page.locator('.bay-key[data-bay="gear"]').tap(); await page.locator('.gear-pick[data-id="winch"]').tap(); await page.locator('.bay-key[data-bay="rig"]').tap();
  assert.match(await page.locator(".fit-reset span").textContent(), /^1 gear card on this rig$/); assert.equal(await key.isDisabled(), false);
  await key.scrollIntoViewIfNeeded(); await key.tap(); await page.locator(".fit-reset-yes").tap();
  assert.deepEqual(await page.evaluate(() => window.__rh.save.gear.slice()), [], "a gear card alone can be reset");
  await page.reload(); await page.waitForFunction(() => window.__rh && window.__rh.save);
  assert.deepEqual(await fit(), { [B.id]: { lift: 1 } }, "and it is kept over a reload"); assert.deepEqual(await page.evaluate(() => window.__rh.save.gear.slice()), []);
  if (SHOT) { await page.evaluate(() => { window.__rh.garage(false); window.__rh.garagePlace("shop"); }); await live(); await page.locator(".fit-reset").scrollIntoViewIfNeeded(); await page.screenshot({ path: SHOT + "/reset-done.png" }); }
  // ---- changing rig: everything on screen changes in the same tap
  await page.evaluate(() => { window.__rh.garage(false); window.__rh.garagePlace("shop"); }); await page.waitForSelector(".fit-reset"); await live();
  const seen = (id) => page.evaluate((id) => { document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click();
    const c = document.querySelector(".rig-live"), a = window.__rh;
    return { modelHidden: !c.dataset.rig, label: c.getAttribute("aria-label"), print: document.querySelector(".rig-pic img").getAttribute("src"), name: document.querySelector(".rig-detail h3").textContent,
      reset: document.querySelector(".fit-reset span").textContent, lift: document.querySelectorAll(".fit-row")[1].querySelector('[aria-checked="true"] b').textContent,
      fitted: [...document.querySelectorAll(".gear-pick.fitted")].map(x => x.dataset.id), rig: a.save.rig }; }, id);
  let o = await seen(B.id);
  assert.equal(o.rig, B.id); assert.equal(o.name, B.name, "the numbers are the new rig's");
  assert.equal(o.modelHidden, true, "the old rig's model is gone in the same tap"); assert.ok(o.print.includes(B.id), "and the new rig's print shows: " + o.print);
  assert.equal(o.reset, "1 mod on this rig", "the mods are the new rig's"); assert.equal(o.lift, "+1\u2033");
  await live(); assert.equal(await page.locator(".rig-live").getAttribute("aria-label"), B.name + " as built", "then its model comes in");
  if (C) { await page.evaluate(() => { document.querySelector('.lot-tab[data-show="street"]').click(); });
    o = await seen(C.id); assert.deepEqual(o.fitted.sort(), C.comes.slice().sort(), "the gear cards show what the new rig comes with, at once");
    o = await seen(A.id); assert.deepEqual(o.fitted, [], "and stop showing it when it is left"); }
  // the numbers: a rig as it left the factory reads as stock, gear it comes with included, and only what is added shows
  await page.evaluate(() => { window.__rh.save.gear.splice(0); });
  const nums = id => page.evaluate(id => { document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click(); return { ci: document.querySelector(".ci .sub").textContent, changed: document.querySelectorAll(".rig-detail .stat.changed").length }; }, id);
  for (const cap of [false, true]) {
    await page.evaluate(c => document.querySelectorAll(".stock-pick button")[c ? 0 : 1].click(), cap);
    for (const r of RIGS.filter(r => !r.off && !r.slinger && r.id !== B.id)) assert.deepEqual(await nums(r.id), { ci: "stock build", changed: 0 }, r.name + " with nothing added is stock" + (cap ? ", Stock capability" : ", Full off-road kit"));
  }
  if (C) { await nums(C.id); if (SHOT) await page.locator(".rig-detail").screenshot({ path: SHOT + "/comes-stock.png" });
    await page.evaluate(() => document.querySelectorAll(".fit-row")[1].querySelectorAll(".fit-key")[1].click());
    assert.ok(await page.locator(".rig-detail .stat.changed").count() > 0, "a lift on top still shows as a change"); assert.match(await page.locator(".ci .sub").textContent(), /^stock \d+, [+-]\d+ from gear$/); }
  // three rigs picked one straight after another: the last one is what ends up in the picture
  await page.evaluate(([a, b]) => { for (const id of [b, a, b, a]) document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click(); }, [A.id, B.id]);
  await live(); await page.waitForTimeout(1500);
  assert.equal(await page.locator(".rig-live").getAttribute("aria-label"), A.name + " as built"); assert.equal(await page.locator(".rig-detail h3").textContent(), A.name);
  // a mod on the same rig keeps the model in view while the new one is built (no flash of the print)
  assert.equal(await page.evaluate(() => { document.querySelectorAll(".fit-row")[1].querySelectorAll(".fit-key")[1].click(); return !document.querySelector(".rig-live").dataset.rig; }), false, "a mod does not blank the picture");
  assert.deepEqual(errs, [], "no page errors"); await ctx.close();
  console.log("Garage reset check passed.");
} finally { await browser.close(); s.close && s.close(); }
