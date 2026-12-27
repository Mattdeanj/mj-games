// node tests/garage-reset.mjs
// The Garage's "Reset to factory" key takes every mod off the rig picked, after a confirm, and leaves other rigs and the
// gear cards alone. And picking another rig changes the picture, the numbers, the mods and the gear in the same tap:
// the old rig's model is never left on screen while the new one is built.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
import { RIGS } from "../js/rigs.js";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SHOT = process.env.SHOT;
const main = RIGS.filter(r => !r.off && !r.more), A = main.find(r => r.id === "jeep-wrangler-jl") || main[0], B = main.find(r => r !== A && !(r.comes || []).length), C = RIGS.find(r => !r.off && (r.comes || []).length);
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  const start = { rig: A.id, gear: ["winch"], gearMine: 1, fit: { [A.id]: { tire: A.tire + 2, lift: 2, susp: "crawl" }, [B.id]: { lift: 1 } } };
  await page.addInitScript(v => { if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", v); }, JSON.stringify(start));
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.save);
  await page.evaluate(() => window.__rh.garage(false)); await page.waitForSelector(".fit-reset");
  const live = () => page.waitForFunction(() => { const c = document.querySelector(".rig-live"); return c && !c.hidden; }, null, { timeout: 60000 });
  await live();
  const fit = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__rh.save.fit)));
  const key = page.locator(".fit-reset button");
  // ---- reset
  assert.match(await page.locator(".fit-reset span").textContent(), /^3 mods on this rig$/, "the row counts the mods");
  assert.equal(await key.count(), 1); assert.equal(await key.textContent(), "Reset to factory");
  await key.scrollIntoViewIfNeeded(); await key.tap();
  assert.deepEqual(await fit(), start.fit, "the first tap only asks");
  assert.match(await page.locator(".fit-reset span").textContent(), /^Take all 3 mods off the .+\? Gear cards stay\.$/);
  if (SHOT) await page.screenshot({ path: SHOT + "/reset-ask.png" });
  await page.locator(".fit-reset button", { hasText: "Keep" }).tap();
  assert.deepEqual(await fit(), start.fit, "Keep keeps them"); assert.equal(await key.count(), 1, "and the key is back");
  await key.tap(); await page.locator(".fit-reset-yes").tap();
  assert.deepEqual(await fit(), { [B.id]: { lift: 1 } }, "Reset takes every mod off this rig and leaves the other rig's");
  assert.deepEqual(await page.evaluate(() => window.__rh.save.gear.slice()), ["winch"], "gear cards stay");
  assert.ok(!(await page.evaluate(() => window.__rh.build())).some(id => /^(tire|lift|susp|axle|eng|tune|ind|tread)-/.test(id)), "the build carries no mod");
  assert.equal(await key.isDisabled(), true, "nothing left to reset"); assert.match(await page.locator(".fit-reset span").textContent(), /^As it left the factory$/);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.fit-row')].slice(0, 2).map(r => r.querySelector('[aria-checked="true"] small').textContent)), ["stock", "stock"], "tires and lift read stock");
  await page.reload(); await page.waitForFunction(() => window.__rh && window.__rh.save);
  assert.deepEqual(await fit(), { [B.id]: { lift: 1 } }, "and it is kept over a reload");
  if (SHOT) { await page.evaluate(() => window.__rh.garage(false)); await live(); await page.locator(".fit-reset").scrollIntoViewIfNeeded(); await page.screenshot({ path: SHOT + "/reset-done.png" }); }
  // ---- changing rig: everything on screen changes in the same tap
  await page.evaluate(() => window.__rh.garage(false)); await page.waitForSelector(".fit-reset"); await live();
  const seen = (id) => page.evaluate((id) => { document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click();
    const c = document.querySelector(".rig-live"), a = window.__rh;
    return { modelHidden: c.hidden, label: c.getAttribute("aria-label"), print: document.querySelector(".rig-pic img").getAttribute("src"), name: document.querySelector(".rig-detail h3").textContent,
      reset: document.querySelector(".fit-reset span").textContent, lift: document.querySelectorAll(".fit-row")[1].querySelector('[aria-checked="true"] b').textContent,
      fitted: [...document.querySelectorAll(".gear-pick.fitted")].map(x => x.dataset.id), rig: a.save.rig }; }, id);
  let o = await seen(B.id);
  assert.equal(o.rig, B.id); assert.equal(o.name, B.name, "the numbers are the new rig's");
  assert.equal(o.modelHidden, true, "the old rig's model is gone in the same tap"); assert.ok(o.print.includes(B.id), "and the new rig's print shows: " + o.print);
  assert.equal(o.reset, "1 mod on this rig", "the mods are the new rig's"); assert.equal(o.lift, "+1\u2033");
  await live(); assert.equal(await page.locator(".rig-live").getAttribute("aria-label"), B.name + " as built", "then its model comes in");
  if (C) { await page.evaluate(() => { const m = document.querySelector(".more-rigs"); if (m && m.getAttribute("aria-expanded") === "false") m.click(); });
    o = await seen(C.id); assert.deepEqual(o.fitted.sort(), C.comes.slice().sort(), "the gear cards show what the new rig comes with, at once");
    o = await seen(A.id); assert.deepEqual(o.fitted, [], "and stop showing it when it is left"); }
  // three rigs picked one straight after another: the last one is what ends up in the picture
  await page.evaluate(([a, b]) => { for (const id of [b, a, b, a]) document.querySelector('.rig-grid .card-pick[data-id="' + id + '"]').click(); }, [A.id, B.id]);
  await live(); await page.waitForTimeout(1500);
  assert.equal(await page.locator(".rig-live").getAttribute("aria-label"), A.name + " as built"); assert.equal(await page.locator(".rig-detail h3").textContent(), A.name);
  // a mod on the same rig keeps the model in view while the new one is built (no flash of the print)
  assert.equal(await page.evaluate(() => { document.querySelectorAll(".fit-row")[1].querySelectorAll(".fit-key")[1].click(); return document.querySelector(".rig-live").hidden; }), false, "a mod does not blank the picture");
  assert.deepEqual(errs, [], "no page errors"); await ctx.close();
  console.log("Garage reset check passed.");
} finally { await browser.close(); s.close && s.close(); }
