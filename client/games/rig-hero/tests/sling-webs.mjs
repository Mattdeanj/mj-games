// node tests/sling-webs.mjs
// Kestrel's Snare and Burst in a real demolition, with the real keys: a rig that is snared stands still with webs over it, and a burst throws, hurts and ties
// up who is near. Then a rig of your own that is webbed: it says so, does not drive, and comes loose. SHOTS=dir saves pictures.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, SHOTS = process.env.SHOTS;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async q => {
  const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.message + (e.stack || "").split("\n")[1]));
  await page.goto(s.url + q + "&hook=1&q=" + (SHOTS ? "medium" : "low")); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 90000 }); await page.evaluate(() => { const g = window.__rh.game; g._frame = () => {}; for (let i = 0; i < 360 && g.derby.state !== "run"; i++) g.tick(1 / 60); }); return page;
};
const shot = async (page, name) => { if (!SHOTS) return; await page.evaluate(() => { const g = window.__rh.game; g.render(); }); await page.screenshot({ path: SHOTS + "/" + name + ".png" }); };
const his = async () => {
  const page = await open("?trail=k4&mode=derby&rig=kestrel");
  const ready = key => page.evaluate(key => { const g = window.__rh.game, v = g.veh, [a, b] = g.derby.cars.filter(c => !c.you && !c.dmg.dead); window.__a = a; window.__b = b; v.place(0, 6, 0); a.veh.place(0.5, -12, 1); b.veh.place(7, -14, 2); for (let i = 0; i < 20; i++) g.tick(1 / 60);
    const C = g.sling.combat; C.cool = C.reload = 0; const look = () => { const q = a.veh.p; g.camYaw = Math.atan2(q[0] - v.p[0], -(q[2] - v.p[2])); g.sling.pitch = -0.02; }; window.__go = n => { for (let i = 0; i < n; i++) { look(); g.tick(1 / 60); } g.render(); };      // (drawn once: software drawing is slow)
    window.__was = [a.dmg.taken, b.dmg.taken]; look(); g.input.keys.add(key); __go(4); g.input.keys.delete(key); __go(2); }, key);
  await ready("KeyF"); let r = await page.evaluate(() => { __go(40); const from = [...__a.veh.p], t = __a.veh.webbed; __go(150); return { t, tapes: window.__rh.game.ties.n, far: Math.hypot(__a.veh.p[0] - from[0], __a.veh.p[2] - from[2]), still: __a.veh.webbed }; });
  await shot(page, "snared"); console.log("snare", r); assert(r.t > 4 && r.still > 1 && r.far < 0.8 && r.tapes > 300, JSON.stringify(r));
  await page.evaluate(() => __go(330)); await ready("KeyG");
  for (let i = 0; i < 90 && !(await page.evaluate(() => { __go(1); return window.__rh.game.sling.combat.flash?.life > 0; })); i++); await page.evaluate(() => __go(7)); await shot(page, "burst");
  r = await page.evaluate(() => { __go(60); return [__a, __b].map((c, i) => ({ hurt: c.dmg.taken - __was[i], web: c.veh.webbed || 0 })); }); await shot(page, "burst-after"); console.log("burst", r);
  assert(r[0].hurt > 8 && r[0].web > 0.5, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.close();
};
const yours = async () => {
  const page = await open("?trail=k4&mode=derby&rig=jeep-wrangler-jl");
  const r = await page.evaluate(async () => { const g = window.__rh.game, v = g.veh, { web, SNARED } = await import("./js/webbed.js"); v.place(0, 6, 0); g.tick(1 / 60); web(v, SNARED); g.input.touch.gas = 1; const go = n => { for (let i = 0; i < n; i++) { for (const c of g.derby.cars) if (!c.you) c.veh.place(30, c.k * 3, 0); g.tick(1 / 60); } g.render(); }, a = [...v.p]; go(200);
    const held = Math.hypot(v.p[0] - a[0], v.p[2] - a[2]), said = g.hud.root.textContent.includes("webbed"); go(330); return { held, said, free: v.speed, web: v.webbed, left: g.ties.n }; });
  console.log("webbed yourself", r); assert(r.held < 0.5 && r.free > 1 && !(r.web > 0) && r.left === 0, JSON.stringify(r)); assert(r.said); assert.deepEqual(page.errs, []);
};
const only = process.argv[2]; await Promise.all([only !== "yours" && his(), only !== "his" && yours()]);
await browser.close(); s.close && s.close(); console.log("sling-webs passed"); process.exit(0);
