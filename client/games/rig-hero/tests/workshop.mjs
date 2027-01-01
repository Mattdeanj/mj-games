// node tests/workshop.mjs
// The Garage: the lot out front, where a rig is picked, and the shop behind it, where it is fitted. On a small phone, a phone on
// its side, an iPad and a laptop: the rig is clear of the menu, a rig is one tap away, the filters and favorites work, Mods takes
// it inside and Back brings it out, each part of the menu lifts the rig and looks at that part, and it all goes when it is left.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const s = await serve(), SHOT = process.env.SHOT;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const VIEWS = [["phone", 393, 660, true], ["side", 852, 393, true], ["ipad", 1024, 1366, true], ["laptop", 1280, 720, false]];
async function check([view, width, height, touch]) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch }), page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.stack));
  await page.emulateMedia({ reducedMotion: view === "laptop" ? "no-preference" : "reduce" });      // the laptop sees it all move, the rest arrive at once
  await page.addInitScript(() => { performance.setResourceTimingBufferSize(4000); if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, recent: ["toyota-trd-pro", "humvee"], settings: { quality: "low" } })); });
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog); await page.evaluate(() => __rh.garage());
  const settled = (at, up) => page.waitForFunction(([at, up]) => { const v = __rh.shopView, i = v && v.model && v.info(); return i && i.at === at && i.home && !i.busy && Math.abs(i.up - up) < 0.04; }, [at, up], { timeout: 30000 }).catch(async e => { throw new Error(view + ": never settled at " + at + " " + up + ": " + await page.evaluate(() => JSON.stringify([__rh.shopView.info(), __rh.shopView.fx]))); }), hit = l => touch ? l.tap() : l.click();
  const inside = () => page.evaluate(() => { const v = __rh.shopView, [x, y, w, h] = v.clear(), W = innerWidth, H = innerHeight; const el = document.elementFromPoint(x + w / 2, y + h / 2); return { w, h, W, H, over: el && el.className, wide: document.documentElement.scrollWidth <= W }; });
  await settled("lot", 0); if (SHOT) await page.screenshot({ path: SHOT + "/lot-" + view + ".png" });
  let f = await inside(); assert.equal(f.over, "rig-live", view + ": the rig is clear of the menu out front"); assert.ok(f.w * f.h > f.W * f.H * 0.28, view + ": and has room (" + [f.w, f.h] + ")"); assert.ok(f.wide, view + ": nothing runs off the side");
  // every key in reach and none cut off
  const cut = () => page.evaluate(() => [...document.querySelectorAll("#menu .lot-acts .key, #menu .bay-key, #menu .shop-bar .key, #menu .lot-star, #menu .lot-tab, #menu .mini-pick")].filter(k => k.getClientRects().length).filter(k => { const r = k.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || k.scrollWidth > k.clientWidth + 2 || r.height < 34; }).map(k => k.textContent)); assert.deepEqual(await cut(), [], view + ": keys");
  // the cards in view are made ready before they are tapped (the browser's own list of files stops at 250 unless it is told otherwise)
  const next = await page.evaluate(() => { const g = document.querySelector(".rig-grid").getBoundingClientRect(), mid = (g.left + g.right) / 2, off = c => { const r = c.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - mid); }; return [...document.querySelectorAll(".rig-grid .card-pick")].filter(c => !c.hidden && c.dataset.id !== __rh.save.rig).sort((a, b) => off(a) - off(b))[0].dataset.id; });
  await page.waitForFunction(id => performance.getEntriesByType("resource").some(e => e.name.includes("/" + id) && /\.glb/.test(e.name)), next, { timeout: 15000 }).catch(() => { throw new Error(view + ": " + next + " is next in view and was not fetched ahead"); });
  // your own row: recents until a star puts a rig at its front; one tap picks there or among the cards
  const list = q => page.evaluate(q => [...document.querySelectorAll(q)].filter(c => !c.hidden).map(c => c.dataset.id), q), first = () => list(".rig-grid .card-pick"), mine = () => list(".mini-pick"), name = id => page.evaluate(id => document.querySelector('.card-pick[data-id="' + id + '"] span').textContent, id);
  assert.deepEqual(await mine(), ["toyota-trd-pro", "humvee"], view + ": the last driven have a row of their own");
  await hit(page.locator('.mini-pick[data-id="humvee"]')); assert.equal(await page.evaluate(() => __rh.save.rig), "humvee"); assert.equal(await page.locator(".lot-name").textContent(), await name("humvee")); assert.equal(await page.locator('.mini-pick[aria-pressed="true"]').getAttribute("data-id"), "humvee"); await settled("lot", 0);
  await hit(page.locator(".lot-star")); assert.deepEqual(await mine(), ["humvee", "toyota-trd-pro"], view + ": the star puts it in front"); assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("rig-hero-v1")).fav), ["humvee"], "and it is kept");
  // the five tabs: the off-road rigs from the camp, every rig in one of them and none in two, none empty
  const T = await page.evaluate(async () => { const { RIGS, TABS } = await import("./js/rigs.js"); return { all: RIGS.map(r => r.id), tabs: TABS.map(t => t.id) }; }), open = () => page.locator('.lot-tab[aria-pressed="true"]').getAttribute("data-show"); assert.equal(T.tabs.length, 5); assert.equal(await open(), "offroad", view + ": from the camp it opens on the off-road rigs");
  const seen = []; for (const t of [...T.tabs.slice(1), T.tabs[0]]) { await hit(page.locator('.lot-tab[data-show="' + t + '"]')); assert.equal(await open(), t); const l = await first(); assert.ok(l.length, t + " has rigs"); seen.push(...l); } assert.deepEqual(seen.sort(), T.all.sort(), "every rig is under one tab");
  await hit(page.locator('.rig-grid .card-pick[data-id="humvee"]')); assert.equal(await page.evaluate(() => __rh.save.rig), "humvee");
  // into the shop
  await hit(page.getByText("Mods and gear", { exact: true })); await settled("rig", 0); if (SHOT) await page.screenshot({ path: SHOT + "/shop-" + view + ".png" }); f = await inside(); assert.equal(f.over, "rig-live", view + ": the rig is clear of the menu in the shop"); assert.deepEqual(await cut(), [], view + ": keys in the shop");
  await hit(page.locator('.bay-key[data-bay="tires"]')); await settled("tires", 0.55); const up = await page.evaluate(() => __rh.shopView.info().wheels); assert.ok(up.every(y => y > 0.1 && y < 0.55), view + ": on the lift the wheels hang clear of the floor, lower than the rig went up: " + up); if (SHOT) await page.screenshot({ path: SHOT + "/tires-" + view + ".png" });
  await hit(page.locator('.fit-row[data-bay="susp"] .fit-key').first()); await settled("susp", 1.32);
  await hit(page.locator('.bay-key[data-bay="engine"]')); await settled("engine", 0); const eng = await page.evaluate(() => __rh.shopView.info().engine); await hit(page.locator(".fit-eng .fit-key", { hasText: "Roadster" })); await page.waitForFunction(e => __rh.shopView.info().engine !== e, eng, { timeout: 30000 }); assert.match(await page.evaluate(() => __rh.shopView.info().engine), /^ev/, "the engine picked is the one on the hoist");
  await hit(page.locator('.bay-key[data-bay="gear"]')); await settled("gear", 0); await hit(page.locator('.gear-pick[data-id="winch"]')); await settled("gear front", 0); assert.equal(await page.locator('.bay-key[data-bay="gear"]').getAttribute("aria-current"), "true"); if (SHOT) await page.screenshot({ path: SHOT + "/winch-" + view + ".png" });
  // the list scrolled by hand takes the camera with it
  await page.waitForTimeout(750); await page.evaluate(() => { const l = document.querySelector(".shop-sheet"), to = document.querySelector('.fit-row[data-bay="lift"]'); l.dispatchEvent(new Event("touchmove")); l.scrollTop += to.getBoundingClientRect().top - l.getBoundingClientRect().top - 4; }); await page.waitForFunction(() => /^(lift|axle|susp)$/.test(__rh.shopView.info().at), null, { timeout: 10000 });
  // and out again, and gone
  await hit(page.locator(".shop-bar .in-shop")); await settled("lot", 0); assert.equal(await page.locator(".lot-worn").textContent(), "Fitted: 2 mods, 1 gear card"); const v = await page.evaluateHandle(() => __rh.shopView); await page.evaluate(() => __rh.trails()); await page.waitForFunction(v => v.dead || v.away, v); await page.evaluate(() => __rh._letGo()); await page.waitForFunction(v => v.dead, v); assert.equal(await page.evaluate(() => document.getElementById("menu").className), "", "the next page is a plain one");
  assert.deepEqual(errs, []); await ctx.close();
}
try {
  const only = process.env.VIEW; for (const v of VIEWS) if (!only || only === v[0]) { await check(v); console.log(v[0] + " ok"); }
  // the walker, taller than the door: its feet go with it, it ducks under the door and the lift's beam, and out front all of it is outside
  if (!only || only === "walker") {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 660 } }), page = await ctx.newPage(); await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ibex-walker", gear: [], gearMine: 1, settings: { quality: "low" } }))); await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog); await page.evaluate(() => __rh.garage()); await page.waitForFunction(() => { const i = __rh.shopView?.model && __rh.shopView.info(); return i && i.home && !i.busy; }, null, { timeout: 30000 });
    const w = await page.evaluate(() => { const v = __rh.shopView, out = v.out, S = v.size, rows = []; v.away = true; for (const [a, b] of [[0, out], [out, 0]]) for (let i = 0; i <= 80; i++) { const z = a + (b - a) * i / 80; v.roll = { a, b, u: 0.5, T: 1 }; v._pose(0, 0, z); rows.push([z, S.y1 - v._down(z), ...v.model.hooves.flatMap(h => [h.position.z - z, h.position.y])]); } v.roll = null; v._pose(0, 0, out); return { out, S, rows, rest: v.model.hooves.map(h => h.position.z - out) }; });
    assert.ok(w.out + w.S.z1 < -8, "out front the walker is clear of the building"); assert.ok(w.rest.every(z => Math.abs(z) < 0.25), "and stands with its feet under it: " + w.rest);
    for (const [z, top, za, ya, zb, yb] of w.rows) { assert.ok(Math.max(Math.abs(za), Math.abs(zb)) < 1, "its feet stay with it at " + z.toFixed(1) + ": " + [za, zb]); assert.ok(Math.min(ya, yb) < 0.36, "one foot is always down"); if (z + w.S.z1 > -7.5) assert.ok(top < 3.75, "it goes under the door: " + top.toFixed(2) + " at " + z.toFixed(1)); }
    await ctx.close(); console.log("walker ok");
  }
  // no WebGL: the print stands in, and everything still works
  if (!only) { const ctx = await browser.newContext({ viewport: { width: 393, height: 660 } }), page = await ctx.newPage(); await page.addInitScript(() => { let n = 0; const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) && this.className === "rig-live" ? null : g.call(this, t, ...a); }; }); await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog); await page.evaluate(() => { __rh.garage(); document.querySelectorAll(".rig-live").length; }); assert.ok(await page.locator(".rig-pic img").isVisible()); await page.getByText("Mods and gear", { exact: true }).click(); await page.locator('.bay-key[data-bay="engine"]').click(); await page.locator(".fit-eng .fit-key").first().click(); await ctx.close(); }
  console.log("Workshop check passed.");
} finally { await browser.close(); s.close(); }
