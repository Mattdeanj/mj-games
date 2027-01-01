// node tests/garages.mjs      ("Garages check passed.")
// Every main menu has its own garage (js/garage-looks.js), and all of them have the same rigs. From each menu's Garage key: the right
// building, the rig in it, every rig on its tabs, a rig too big for the door out on the yard and a small one back in; the one made ready
// ahead is the one of the menu you are in; and going round the menus again and again leaves nothing behind.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), PLACES = ["crawl", "race", "derby", "heist"];
async function visit(quality) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" }), page = await ctx.newPage(), errs = []; page.setDefaultTimeout(60000); page.on("pageerror", e => errs.push(e.stack)); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await page.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, last: "t34", settings: { quality: q } })), quality);
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh && __rh.catalog && __rh.state === "menu"); const all = await page.evaluate(async () => (await import("./js/rigs.js")).RIGS.length);
  const stands = (place, rig) => page.waitForFunction(([p, r]) => { const v = __rh.shopView, i = v && v.model && v.info(); return i && i.place === p && v.canvas.dataset.rig === r && i.home && !i.busy; }, [place, rig]).catch(async () => { throw new Error(quality + ": " + place + " with " + rig + ": " + await page.evaluate(() => JSON.stringify(__rh.shopView && __rh.shopView.model && __rh.shopView.info()))); });
  for (const place of PLACES) {
    await page.evaluate(p => __rh.goTo(p), place); await page.locator('.spot[data-id="garage"]').evaluate(k => k.click()); await stands(place, "ford-bronco");
    assert.equal(await page.locator(".rig-grid .card-pick").count(), all, place + " has every rig"); assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".lot-tab")).color !== ""), true);
    for (const id of ["excavator", "apache", "ford-bronco"]) { await page.locator('.rig-grid .card-pick[data-id="' + id + '"]').evaluate(k => k.click()); await stands(place, id); assert.equal(await page.evaluate(() => __rh.shopView.shop.inYard || false), id !== "ford-bronco", place + ": " + id); }
    await page.getByRole("button", { name: "Mods", exact: true }).evaluate(k => k.click()); await page.waitForFunction(() => { const i = __rh.shopView.info(); return i.at === "rig" && !i.busy; }); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "/" + quality + "-" + place + ".png" });
  }
  if (quality !== "low") {      // (Low keeps no garage between visits)
    const count = []; await page.evaluate(() => { __rh.goTo("crawl"); });
    for (let n = 0; n < 9; n++) { const p = PLACES[n % 4]; count.push(await page.evaluate(async p => { const a = __rh; a.goTo(p); a._shopReady(); const v = a.kept.shop; v.open(a.menu, () => [0, 0, 393, 660]); await new Promise(r => setTimeout(r, 400)); const i = v.info(), one = v === (window.__shop ||= v); v.put(); return [v.place, one, i.textures, i.geometries]; }, p)); assert.equal(count[n][0], p, "the garage made ready is this menu's"); assert.ok(count[n][1], "and the same one, dressed again"); }
    for (let n = 5; n < 9; n++) for (const k of [2, 3]) assert.ok(count[n][k] <= count[n - 4][k] + 1, "going round again leaves nothing behind: " + JSON.stringify(count)); console.log("textures and shapes, twice round:", JSON.stringify(count.map(c => c.slice(2))));
  }
  assert.deepEqual(errs, []); await ctx.close();
}
try { await Promise.all([visit("medium"), visit("low")]); console.log("Garages check passed."); } finally { await browser.close(); s.close(); }
