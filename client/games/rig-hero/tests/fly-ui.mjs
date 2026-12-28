// node tests/fly-ui.mjs : on a phone, the steering pad of a rig that can fly goes up and down as well. Sliding it up
// while driving takes off, sliding up and down in the air climbs and descends, and held down at the bottom it lands.
// A rig that cannot fly has the plain pad, and steering across a flying rig's pad does not take off.
// SHOTS=dir saves pictures. Prints "Fly controls check passed."
import fs from "node:fs";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw;
const SHOTS = process.env.SHOTS || ""; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let fail = 0; const bad = m => { fail++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);
const open = async (ctx, q) => { const page = await ctx.newPage(); page.on("pageerror", e => bad("page error: " + e.message)); await page.goto(s.url + q + "&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 120000 }); await page.waitForTimeout(1500); return page; };
const state = page => page.evaluate(() => { const g = window.__rh.game, v = g.veh, p = g.hud.pad, r = p.getBoundingClientRect(); return { air: p.classList.contains("air"), flying: p.classList.contains("flying"), hover: !!(v.man && v.man.hover), man: !!v.man, alt: v.p[1] - v.cgH - g.world.ground(v.p[0], v.p[2]), want: v.man ? v.man.alt : 0, h: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, label: g.hud.ground.textContent, dn: +getComputedStyle(p.querySelector(".dn")).opacity }; });
// a thumb on the pad: down at (dx, dy) from its middle, slide to (ex, ey), hold, lift
const thumb = async (page, dx, dy, ex, ey, ms) => { const a = await state(page), cdp = await page.context().newCDPSession(page), pt = (x, y) => [{ x: a.x + x, y: a.y + y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(dx, dy) });
  for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(dx + (ex - dx) * i / 6, dy + (ey - dy) * i / 6) });
  await page.waitForTimeout(ms); const mid = await state(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await cdp.detach(); return mid; };
const phone = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true });
for (const [name, q] of [["Roadster", "?trail=t34&rig=tesla-roadster"], ["DeLorean", "?trail=t34&rig=delorean"], ["Wrangler with the Thrusters card", "?trail=t34&rig=jeep-wrangler-jl&gear=thrusters"], ["Tumbler with the Thrusters card", "?trail=t34&rig=tumbler&gear=thrusters"], ["DB5 with the Thrusters card", "?trail=t34&rig=aston-db5&gear=thrusters"]]) {
  if (process.env.ONLY && !process.env.ONLY.split(",").some(o => name.startsWith(o))) continue;      // ONLY=Roadster,DB5 (or keys) for a part of it
  const page = await open(phone, q); let a = await state(page);
  if (!a.air || a.h < 110) bad(name + ": the pad is not the tall one (" + a.h + " px)"); if (a.dn > 0.5) bad(name + ": the down arrow is lit on the ground");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/fly-" + name.split(" ")[0].toLowerCase() + "-ground.png" });
  // steering hard across the pad, a little off level, must not take off; nor may pulling it down on the ground
  await thumb(page, 0, 0, a.w / 2, -10, 700); await thumb(page, 0, 0, -a.w / 2, 8, 700); await thumb(page, 0, -20, 0, 40, 700); a = await state(page);
  if (a.man) bad(name + ": steering took off");
  // slide up: off it goes, and keeps climbing while held
  const up = await thumb(page, 0, 20, 0, -40, 2500); if (!up.hover || !up.flying) bad(name + ": sliding up did not take off"); else if (up.want < 3.5) bad(name + ": held up, it wants only " + up.want.toFixed(1) + " m");
  if (up.dn < 0.9) bad(name + ": the down arrow is not lit in the air");
  await page.waitForTimeout(2500); a = await state(page); const high = a.alt;
  if (!a.hover || Math.abs(a.alt - a.want) > 1.5) bad(name + ": does not hold the height it was left at (" + a.alt.toFixed(1) + " of " + a.want.toFixed(1) + " m)");
  if (!/^Flying · \d+ ft$/.test(a.label)) bad(name + ": the gauges read \"" + a.label + "\"");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/fly-" + name.split(" ")[0].toLowerCase() + "-air.png" });
  // a trick from its key while flying: round it goes, and it is still flying after
  if (await page.evaluate(() => !!window.__rh.game.gadgets.keys.back)) {
    // (not before the take-off roll is over: one trick at a time, and a slow browser can still be in it)
    await page.waitForFunction(() => { const m = window.__rh.game.veh.man; return !m || m.axis == null || m.ang >= m.total; }, null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => window.__rh.game.gadgets.keys.back.click());
    const round = await page.waitForFunction(() => { const m = window.__rh.game.veh.man; return m && m.hover && m.axis === 0 && m.ang >= m.total && window.__rh.game.veh.upY > 0.98; }, null, { timeout: 180000 }) /* (the test browser draws slowly: 60 s was not always enough, on main either) */.then(() => true, () => false);
    if (!round) bad(name + ": a backflip in flight did not come round, or ended the flight");
    a = await state(page);
  }
  // slide down a little: lower, still flying
  const dn = await thumb(page, 0, -20, 0, 40, 1000); await page.waitForTimeout(800); a = await state(page);
  if (!a.hover || !(a.want < high - 1.5)) bad(name + ": sliding down did not descend (" + high.toFixed(1) + " to " + a.want.toFixed(1) + " m)");
  // hold it down: all the way to the ground
  await thumb(page, 0, -20, 0, 40, 5000); await page.waitForTimeout(3000); a = await state(page);
  if (a.man || a.flying || a.alt > 0.8) bad(name + ": held down, it did not land (" + a.alt.toFixed(1) + " m up)"); else ok(name + ": took off on the pad, climbed to " + high.toFixed(1) + " m, came down and landed");
  // the wheels: flat in flight (the time machine), and back where the rig's wheels are once it has landed
  const wh = await page.evaluate(() => { const g = window.__rh.game, T = window.__rh.THREE, o = []; ["FL", "FR", "RL", "RR"].forEach((n, i) => { const m = g.model.root.getObjectByName(n), w = g.veh.wheels[i], p = m.getWorldPosition(m.position.clone()); o.push(Math.hypot(p.x - w.cx, p.y - w.cy, p.z - w.cz), m.position.length()); }); return { off: Math.max(...o), fold: g.gadgets.foldK || 0 }; });
  if (wh.off > 0.25 || wh.fold > 0.1) bad(name + ": the wheels are not back in place after landing (" + wh.off.toFixed(2) + " m out, fold " + wh.fold.toFixed(2) + ")");
  await page.close();
}
if (!process.env.ONLY || process.env.ONLY.includes("keys")) { const page = await open(phone, "?trail=t34&rig=jeep-wrangler-jl"), a = await state(page);
  if (a.air || a.h > 90) bad("a rig that cannot fly has the tall pad"); const up = await thumb(page, 0, 20, 0, -40, 800); if (up.man) bad("a rig that cannot fly took off"); else ok("Wrangler without thrusters: the plain pad, and it stays on the ground");
  await page.close(); }
await phone.close();
// keys on a desktop: Page Up takes off and climbs, Page Down descends and lands
if (!process.env.ONLY || process.env.ONLY.includes("keys")) { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await open(ctx, "?trail=t34&rig=tesla-roadster");
  const until = f => page.waitForFunction(f, null, { timeout: 180000 }).then(() => true, () => false);      // the test browser draws slowly (a landing from 10 m took 70 s with the new trees), so wait on the game, not the clock
  await page.keyboard.down("PageUp"); const up = await until(() => { const m = window.__rh.game.veh.man; return m && m.hover && m.alt > 10; }); await page.keyboard.up("PageUp");
  if (!up) bad("keys: Page Up did not take off and climb");
  await page.keyboard.down("PageDown"); const dn = await until(() => { const g = window.__rh.game, v = g.veh; return !v.man && v.wheels.some(w => w.contact); }); await page.keyboard.up("PageDown");
  if (!dn) bad("keys: Page Down did not land"); else if (up) ok("keys: Page Up takes off and climbs, Page Down comes down and lands");
  await ctx.close(); }
await browser.close(); s.close();
console.log(fail ? fail + " failed." : "Fly controls check passed."); process.exit(fail ? 1 : 0);
