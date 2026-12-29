// node tests/opening.mjs [part of a name]      (name one to run only that)
// The opening (index.html): a start button that answers from the first moment, and waits; pressed, it covers the home screen until
// the camp behind it is there, then hands over, its title landing on the home screen's own. The garage is got ready behind it. A
// tap or a key while it runs ends it as soon as there are keys, and presses nothing behind it; a camp that never comes does not
// hold it up for ever; and a link to a room, a script that fails or a calm screen are not made to sit through it.
// Its sound: tests/menu-music.mjs.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
async function page(o = {}, quality = "low") {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true, ...o }), p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.stack)); p.setDefaultTimeout(40000);
  await p.addInitScript(q => {
    if (!localStorage.getItem("rig-hero-v1")) localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ford-bronco", gear: [], gearMine: 1, last: "t34", settings: { quality: q } }));
    window.log = {}; new MutationObserver(() => {      // what stood behind it when it began to leave, and when it went
      const o = document.getElementById("opening"), t = performance.now(); if (o && !log.up && o.classList.contains("go")) log.up = t; if (o && o.classList.contains("leave") && !log.leave) { log.leave = t; log.camp = !!document.querySelector(".camp-live.up"); log.still = !!document.querySelector(".camp-still[data-key]"); const v = window.__rh && __rh.campView; log.friend = v && v.pal ? v.pull : null; } if (!o && log.up && !log.gone) log.gone = t;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  }, quality); return p;
}
const URL2 = s.url + "?hook=1&opening=1", covered = p => p.evaluate(() => { const o = document.getElementById("opening"); return !!o && !o.hidden && o.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 90)); }), gone = p => p.waitForFunction(() => !document.getElementById("opening"));
const push = async p => { await p.waitForSelector(".op-start"); await p.tap(".op-start"); await p.waitForSelector("#opening.go"); };
const clean = p => p.evaluate(() => { const m = document.getElementById("menu"), h = getComputedStyle(m.querySelector(".camp-top")); return !m.inert && !window.RH_OPENING && h.visibility === "visible" && !m.classList.contains("behind"); });
const CHECKS = {
  async "the camp is there before it leaves"() {
    const p = await page({}, "medium"); await p.goto(URL2); await push(p); assert.ok(await covered(p)); assert.ok(await p.evaluate(() => document.getElementById("menu").inert)); await gone(p); const l = await p.evaluate(() => log); assert.ok(l.camp, "left before the camp was up: " + JSON.stringify(l)); assert.ok(l.leave - l.up >= 4900, "cut short: " + JSON.stringify(l)); assert.ok(!l.friend, "the friend drove up unseen: " + l.friend); await p.waitForFunction(() => __rh.campView.pal && __rh.campView.pull === 1); assert.ok(await clean(p)); await p.locator(".spot", { hasText: "Logbook" }).tap(); assert.equal(await p.locator("#menu h2").first().textContent(), "Logbook"); return p;
  },
  async "it waits for the button, with the garage and the next trail got ready behind it"() {
    const p = await page({}, "medium"), got = []; p.on("request", q => got.push(q.url())); await p.goto(URL2); await p.waitForFunction(() => window.__rh && __rh.kept.shop && __rh.kept.shop.made); assert.ok(await covered(p)); assert.ok(!await p.evaluate(() => log.up || __rh.campView.pull)); await p.waitForTimeout(1500); assert.ok(got.some(u => /data\/t34\/near-00/.test(u)), "the trail's files");
    await push(p); await gone(p); assert.ok(await p.evaluate(() => log.camp && !!__rh.kept.shop.made)); const l = await p.evaluate(() => log); assert.ok(l.leave - l.up < 6500, "all was there: " + JSON.stringify(l)); assert.ok(await clean(p)); return p;
  },
  async "Low: the same, and the second time it takes no longer than it lasts"() {
    const p = await page(); await p.goto(URL2); await push(p); await gone(p); assert.ok(await p.evaluate(() => log.camp || log.still)); await p.waitForFunction(() => document.querySelector(".camp-still[data-key]") && !document.querySelector(".camp-live")); await p.waitForTimeout(600); await p.goto(URL2); await push(p); await gone(p); const l = await p.evaluate(() => log); assert.ok(l.still && l.leave - l.up < 7500, JSON.stringify(l)); return p;
  },
  async "a tap ends it, once there is a home screen, and presses nothing"() {
    const p = await page(); let go; const gate = new Promise(r => { go = r; }); await p.route("**/js/home.js", async r => { await gate; await r.continue(); }); await p.goto(URL2, { waitUntil: "commit" }); await push(p); await p.waitForTimeout(600); await p.touchscreen.tap(196, 560); await p.waitForTimeout(500); assert.ok(await covered(p), "nothing to hand over to yet"); go(); await gone(p);
    assert.ok(await p.evaluate(() => __rh.state === "menu" && !__rh._loading && document.getElementById("sheet").hidden && document.querySelector(".home-drive"))); assert.ok(await clean(p)); return p;
  },
  async "so does a key, with the title landing on the home screen's"() {
    const p = await page({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false }); await p.route("**/models/*.glb", () => {}); await p.goto(URL2); await p.waitForSelector(".home-drive", { state: "attached" }); await p.keyboard.press("Enter"); await p.waitForSelector("#opening.go"); await p.waitForTimeout(600); await p.keyboard.press("Enter"); await p.waitForSelector("#opening.leave");
    const off = await p.evaluate(() => { for (const a of document.getAnimations()) if (a.effect.target.closest(".op-title")) { a.pause(); a.currentTime = 760; } const h = document.querySelector(".camp-top h1"); return [h.firstChild, h.querySelector("span")].map((n, i) => { const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(), q = document.querySelectorAll(".op-title b")[i].getBoundingClientRect(); return Math.hypot(q.left - r.left, q.top + q.height / 2 - r.top - r.height / 2); }); }); assert.ok(off.every(d => d < 2), "the title lands " + off + " px off");
    await gone(p); assert.equal(await p.evaluate(() => __rh.game), null); assert.ok(await clean(p)); return p;
  },
  async "a camp that never comes does not hold it"() { const p = await page(); await p.route("**/models/*.glb", () => {}); await p.goto(URL2); await push(p); await gone(p); const l = await p.evaluate(() => log); assert.ok(l.leave - l.up < 17000 && !l.camp, JSON.stringify(l)); assert.ok(await clean(p)); return p; },
  async "calm: a fade, and nothing flickers"() { const p = await page({ reducedMotion: "reduce" }); await p.goto(URL2); await push(p); assert.deepEqual(await p.evaluate(() => ["op-lamp", "op-tubes", "op-fire", "op-burn", "op-puff", "op-shake", "op-pop", "op-near", "op-sweep", "op-drift", "op-beat"].filter(n => document.getAnimations().some(a => a.animationName === n))), []); await gone(p); assert.ok(await clean(p)); return p; },
  async "a failed script says so"() { const p = await page(); await p.route("**/js/app.js", r => r.abort()); await p.goto(URL2, { waitUntil: "commit" }); await p.getByText("The game didn't load").waitFor(); assert.ok(!await p.evaluate(() => document.getElementById("opening"))); return p; },
  async "a link to a room goes straight there"() { const p = await page(); await p.goto(URL2 + "&room=ABCD"); assert.ok(!await p.evaluate(() => document.getElementById("opening") || document.getElementById("menu").inert)); return p; }
};
try {
  // the first three wait for a camp drawn in software, so each has the machine to itself; the rest go together
  const L = Object.entries(CHECKS), only = process.argv[2]; for (const lot of only ? [L.filter(([n]) => n.includes(only))] : [L.slice(0, 1), L.slice(1, 2), L.slice(2, 3), L.slice(3, 6), L.slice(6)]) await Promise.all(lot.map(async ([n, f]) => { let p; try { p = await f(); } catch (e) { e.message = n + ": " + e.message; throw e; } assert.deepEqual(p.errs, [], n); await p.context().close(); console.log("ok  " + n); })); console.log("Opening sequence check passed.");
} finally { await browser.close(); s.close(); }
