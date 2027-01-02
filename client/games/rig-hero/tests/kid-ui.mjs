// node tests/kid-ui.mjs [filter]
// Kid controls in the browser: the switch in Settings, what is left on the screen (and that nothing sits on anything else or
// hangs off it), real touches on it, and the rig driving itself, coming back from a flip and getting past a wall it is stuck on,
// flying a rig with thrusters,
// on a trail, a road, a city, the places with no trail, and in a race. SHOTS=dir saves pictures.
import assert from "node:assert/strict";
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, filter = process.argv[2] || "", SHOTS = process.env.SHOTS;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (q, W, H, kid = true, extra = {}) => {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +(process.env.DPR || 1), isMobile: true, hasTouch: true }), page = await ctx.newPage(); page.errs = []; page.on("pageerror", e => page.errs.push(e.message + (e.stack || "").split("\n")[1]));
  await page.goto(s.url + "?hook=1"); await page.waitForFunction(() => window.__rh); const key = await page.evaluate(() => { window.__rh.persist(); return "rig-hero-v1"; });
  if (kid) await page.evaluate(([key, extra]) => { const v = JSON.parse(localStorage[key]); Object.assign(v.settings, { kid: true, quality: "low" }, extra); localStorage[key] = JSON.stringify(v); }, [key, extra]);
  if (q) { await page.goto(s.url + q + "&hook=1"); await page.waitForFunction(() => window.__rh && window.__rh.game && window.__rh.game.running, null, { timeout: 150000 }); await page.evaluate(() => { window.__rh.game.running = false; }); }
  return page;
};
// drive by hand: n seconds at 30 frames, loading the ground as it goes
const drive = (page, secs, st = 0, go = 0) => page.evaluate(async ([secs, st, go]) => { const g = window.__rh.game, t = g.input.touch, v = g.veh; let lifts = 0, far = 0, x = v.p[0], z = v.p[2], top = 0, hits = 0, was = v.speed, quiet = 0; const lift0 = g.resets;
  for (let i = 0; i < secs * 30; i++) { t.steer = st; t.gas = go; g.tick(1 / 30); far += Math.hypot(v.p[0] - x, v.p[2] - z); x = v.p[0]; z = v.p[2]; top = Math.max(top, v.fwdSpeed); if (quiet-- <= 0 && was - v.speed > 2.5 && g.resets === lift0 + lifts) { hits++; quiet = 30; } was = v.speed; lifts = g.resets - lift0; if (i % 15 === 0) { await g.world.want(g.s); await new Promise(r => setTimeout(r, 0)); } }
  t.steer = t.gas = 0; return { s: g.s, off: g.offRoad, far, top: top * 2.237, mph: v.fwdSpeed * 2.237, up: v.upY, lifts, hits, tc: v.tc, flying: !!v.man }; }, [secs, st, go]);
const run = async (name, fn) => { if (filter && !name.includes(filter)) return; const t = Date.now(); await fn(); console.log("ok   " + name + " (" + ((Date.now() - t) / 1000).toFixed(0) + " s)"); };

await run("settings", async () => {
  const page = await open("", 393, 852, false), st = () => page.evaluate(() => ({ kid: window.__rh.settings.kid, steer: window.__rh.settings.kidSteer }));
  assert.deepEqual(await st(), { kid: false, steer: "sides" }, "off by default");
  await page.evaluate(() => window.__rh.settingsSheet()); const row = page.locator('[data-set="kid"]');
  assert.equal(await page.locator('[data-set="kidSteer"]').isVisible(), false, "how it steers is not asked while it is off");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/settings-off.png" });
  await row.getByText("On", { exact: true }).tap(); assert.equal((await st()).kid, true); assert.equal(await page.locator('[data-set="kidSteer"]').isVisible(), true);
  const tap = async ok => { await page.evaluate(ok => { DeviceOrientationEvent.requestPermission = async () => ok; }, ok); await page.locator('[data-set="kidSteer"]').getByText("Tilt").tap(); await page.waitForTimeout(100); return (await st()).steer; };
  assert.equal(await tap("denied"), "sides", "not allowed to read the tilt: back to touching a side"); assert.equal(await tap("granted"), "tilt");
  if (SHOTS) await page.screenshot({ path: SHOTS + "/settings-on.png" });
  const tl = await page.evaluate(async () => { const m = await import("./js/kid-ui.js"), f = m.tiltSteer; return { flat: f(60, 0, 0), right: f(60, 20, 0), left: f(60, -20, 0), sideR: f(18, -50, 90), sideL: f(-18, -50, 90), otherR: f(-18, 50, 270) }; });
  assert.equal(tl.flat, 0); assert.ok(tl.right > 0.1 && tl.left < -0.1, "upright: " + JSON.stringify(tl)); assert.ok(tl.sideR > 0.3 && tl.sideL < -0.3 && tl.otherR > 0.3, "on its side: " + JSON.stringify(tl));
  assert.deepEqual(page.errs, []); await page.context().close();
});
for (const [view, W, H] of [["phone", 393, 852], ["phone-short", 393, 660], ["phone-side", 852, 393], ["ipad", 820, 1180], ["ipad-side", 1180, 820]]) await run("screen " + view, async () => {
  const page = await open("?trail=t34&rig=jeep-wrangler-jl&gear=winch,nitrous,thrusters&convoy=ford-bronco", W, H);
  const seen = await page.evaluate(() => { const g = window.__rh.game; g.tick(1 / 30); g.hud.say("hello"); const out = []; for (const e of g.hud.root.querySelectorAll("button, .panel, .hint, .steer")) { const r = e.getBoundingClientRect(); if (r.width > 1 && getComputedStyle(e).visibility !== "hidden") out.push({ n: e.className, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }); }
    for (const e of g.hud.root.querySelectorAll(".kid-side svg")) { const r = e.getBoundingClientRect(); out.push({ n: "arrow", x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }); } return out; });
  assert.equal(seen.length, 9, "only Go, the horn, Fly, Jump, Trick, Boost, Menu and two arrows: " + seen.map(b => b.n)); for (const a of seen) { assert.ok(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= W && a.y1 <= H, a.n + " is on the screen"); for (const b of seen) if (a !== b) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, a.n + " and " + b.n + " overlap"); }
  // real fingers: a side steers, both together the newest wins, Go adds gas, everything lets go
  const cdp = await page.context().newCDPSession(page), T = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }), t = () => page.evaluate(() => { const t = window.__rh.game.input.touch; return [t.steer, t.gas]; });
  const c = n => { const b = seen.find(q => q.n.includes(n)); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }, L = [W * 0.2, H * 0.3, 1], R = [W * 0.8, H * 0.3, 2], GO = [...c("kid-go"), 3];
  await T("touchStart", [L]); assert.deepEqual(await t(), [-1, 0]); await T("touchStart", [L, R]); assert.deepEqual(await t(), [1, 0]); await T("touchEnd", [R]); await page.waitForTimeout(50); assert.equal((await t())[0], -1, "the other finger still steers"); await T("touchEnd", []);
  await T("touchStart", [GO]); assert.deepEqual(await t(), [0, 1], "Go does not steer"); await T("touchStart", [GO, R]); assert.deepEqual(await t(), [1, 1]); await T("touchCancel", []); await page.waitForTimeout(50); assert.deepEqual(await t(), [0, 0], "all let go");
  if (SHOTS) { await drive(page, 14); await page.evaluate(() => { const g = window.__rh.game; for (let i = 0; i < 30; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); }); await page.screenshot({ path: SHOTS + "/" + view + ".png" }); }
  { const go = seen.find(b => b.n.includes("kid-go")), k = (go.y1 - go.y0) / Math.min(W, H); assert.ok(k < (H < 500 ? 0.2 : 0.28), "Go is not too big: " + k.toFixed(2)); }
  // Menu opens the pause sheet, and turning it off there brings the ordinary screen back
  await page.tap(".kid-menu"); assert.equal(await page.evaluate(() => window.__rh.game.paused), true); await page.locator('[data-set="kid"]').getByText("Off", { exact: true }).tap(); await page.getByText("Resume", { exact: true }).tap();
  const back = await page.evaluate(() => { const g = window.__rh.game; return { kid: !!g.kid, cls: g.hud.root.className, gas: !!document.querySelector(".pedal.gas").getClientRects().length, left: document.querySelectorAll(".kidpad").length }; });
  assert.ok(!back.kid && back.gas && !back.left && !back.cls.includes("is-kid"), JSON.stringify(back)); await drive(page, 1); assert.equal(await page.evaluate(() => window.__rh.game.inp.drive), 0, "it no longer drives itself");
  assert.deepEqual(page.errs, []); await page.context().close();
});
// a real finger on Fly: up, held level by Go, down by itself on the trail and away again; a rig that cannot fly has no such button
for (const rig of ["tesla-roadster", "ford-f150-raptor-r&gear=thrusters", "delorean", "tumbler&gear=thrusters"]) await run("fly " + rig.split("&")[0], async () => {
  const page = await open("?trail=t34&rig=" + rig, 852, 393); await drive(page, 6); const cdp = await page.context().newCDPSession(page), T = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  const st = () => page.evaluate(() => { const g = window.__rh.game, v = g.veh; return { up: v.upY, alt: v.p[1] - v.cgH - g.world.ground(v.p[0], v.p[2]), fly: !!(v.man && v.man.hover), lifts: g.resets, off: g.offRoad, s: g.s }; }), a = await st();
  const b = await page.locator(".kid-fly").boundingBox(); await T("touchStart", [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }]); await drive(page, 4); let r = await st(); assert.ok(r.fly && r.alt > 12 && r.up > 0.9, "up: " + JSON.stringify(r));
  if (SHOTS) { await page.evaluate(() => { const g = window.__rh.game; for (let i = 0; i < 30; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); }); await page.screenshot({ path: SHOTS + "/fly-" + rig.split("&")[0] + ".png" }); }
  await T("touchEnd", []); const h = r.alt; await drive(page, 6, 0, 1); r = await st(); assert.ok(r.fly && r.alt > h - 9, "level with Go held: " + JSON.stringify(r)); const w = await drive(page, 5, 1, 1); assert.ok(w.off < 45, "steered in the air: " + w.off);
  let t = 0; do { await drive(page, 3); t += 3; r = await st(); } while (r.fly && t < 75); await drive(page, 2); const c = await st(), e = await drive(page, 8); assert.ok(!r.fly && c.off < 5 && c.up > 0.8 && e.far > 8, "down on the trail and away: " + JSON.stringify([t, r, c, e])); assert.equal(c.lifts, a.lifts, "nobody had to put it back");
  assert.deepEqual(page.errs, []); await page.context().close();
});
// flying where there are walls, cars, ramps, no trail, or rivals
for (const [name, q] of [["slc", "k20"], ["boston", "k21"], ["playground", "p1"], ["town", "k30"], ["arena", "k4"], ["circuit", "k5"], ["strip", "k3"], ["race", "t34&mode=race"]]) await run("over " + name, async () => {
  const page = await open("?trail=" + q + "&rig=tesla-roadster", 852, 393); await drive(page, 10); const fly = on => page.evaluate(on => { window.__rh.game.kid.up = on; }, on), air = () => page.evaluate(() => { const g = window.__rh.game, v = g.veh; return { fly: !!v.man, alt: v.p[1] - v.cgH - g.world.ground(v.p[0], v.p[2]), lifts: g.resets }; });
  await fly(true); await drive(page, 0.3); await fly(false); let t = 0, r; const n = (await air()).lifts; do { await drive(page, 3, t < 6 ? 1 : 0); t += 3; r = await air(); } while (r.fly && t < 75); const low = t;
  await drive(page, 3); await fly(true); await drive(page, 4, 1, 1); r = await air(); const up = r.alt; assert.ok(r.fly && up > 8, name + " goes up: " + JSON.stringify(r)); await fly(false); await drive(page, 8, -1, 1); t = 0; do { await drive(page, 3); t += 3; r = await air(); } while (r.fly && t < 90);
  const e = await drive(page, 14); console.log("     " + name + ": a tap, down in " + low + " s; up " + up.toFixed(0) + " m, down in " + t + " s, set down " + (r.lifts - n) + " times, then drove " + e.far.toFixed(0) + " m");
  assert.ok(!r.fly && e.far > 10 && e.up > 0.6 && r.lifts - n < 2, name + ": down and away: " + JSON.stringify([r, e])); assert.deepEqual(page.errs, []); await page.context().close();
});
// Kid controls switched off in the air: it goes on as an ordinary flight, up, held, and down to land; and switched on in the air, it brings the rig home
await run("fly handover", async () => {
  const page = await open("?trail=t34&rig=tesla-roadster", 852, 393); await drive(page, 6); await page.evaluate(() => { window.__rh.game.kid.up = true; }); await drive(page, 4);
  const air = () => page.evaluate(() => { const g = window.__rh.game, v = g.veh; return { kid: !!g.kid, fly: !!(v.man && v.man.hover), alt: v.p[1] - v.cgH - g.world.ground(v.p[0], v.p[2]), pressed: g.gadgets.on.fly, up: v.upY, lifts: g.resets }; }), stick = (c, secs) => page.evaluate(async ([c, secs]) => { const g = window.__rh.game; for (let i = 0; i < secs * 30; i++) { g.input.touch.climb = c; g.tick(1 / 30); } g.input.touch.climb = 0; }, [c, secs]);
  await page.evaluate(() => window.__rh.game.setKid(false)); let r = await air(); const h = r.alt; assert.ok(!r.kid && r.fly && r.pressed, JSON.stringify(r));
  await page.evaluate(() => { const g = window.__rh.game; g.veh.v[0] = g.veh.v[2] = 0; }); await stick(0, 4); r = await air(); assert.ok(r.fly && r.alt > h - 3, "it stays up by itself, as flying does: " + JSON.stringify([h, r])); await stick(1, 2); const a = await air(); assert.ok(a.alt > r.alt + 8, "climbs on the pad"); await stick(-0.7, 25); r = await air(); assert.ok(!r.fly && r.alt < 1.5 && r.up > 0.7, "and lands on it: " + JSON.stringify(r));
  await page.evaluate(() => window.__rh.game.gadgets.use("fly")); await stick(1, 4); await page.evaluate(() => window.__rh.game.setKid(true)); r = await air(); assert.ok(r.kid && r.fly && r.alt > 12, JSON.stringify(r));
  let t = 0; do { await drive(page, 3); t += 3; r = await air(); } while (r.fly && t < 75); assert.ok(!r.fly, "brought down"); r = await drive(page, 10); assert.ok(r.off < 5 && r.far > 10, JSON.stringify(r)); assert.deepEqual(page.errs, []); await page.context().close();
});
// held where it is in the air, by something: put back on the trail
await run("fly stuck", async () => {
  const page = await open("?trail=t34&rig=tesla-roadster", 852, 393); await drive(page, 6); await page.evaluate(() => { window.__rh.game.kid.up = true; }); await drive(page, 2); await page.evaluate(() => { window.__rh.game.kid.up = false; });
  const r = await page.evaluate(() => { const g = window.__rh.game, v = g.veh, p = [...v.p], n = g.resets; let t = 0; for (; t < 30 && g.resets === n; t += 1 / 30) { g.tick(1 / 30); if (g.resets === n) { for (const i of [0, 1, 2]) { v.p[i] = p[i]; v.v[i] = 0; } } } return { t, fly: !!v.man, on: g.gadgets.on.fly }; }); assert.ok(r.t > 10 && r.t < 18 && !r.fly && !r.on, JSON.stringify(r));
  const e = await drive(page, 10); assert.ok(e.far > 10 && e.off < 4, JSON.stringify(e)); assert.deepEqual(page.errs, []); await page.context().close();
});
await run("trail", async () => {
  const page = await open("?trail=t34&rig=jeep-wrangler-jl", 393, 852); let r = await drive(page, 14); assert.ok(r.s > 40 && r.top > 8 && r.top < 13, "hands off it goes along at 10 mph: " + JSON.stringify(r)); assert.equal(await page.locator(".kid-fly").count(), 0, "no Fly button on a rig that cannot");
  r = await drive(page, 10, 0, 1); assert.ok(r.top > 16, "Go is quicker: " + r.top); r = await drive(page, 12, 1); assert.ok(r.off < 4.5 && r.far > 15, "held hard over it stays on the trail: " + JSON.stringify(r));
  // on its roof: stood up again by itself, no time added, and away
  const clock = await page.evaluate(() => { const g = window.__rh.game, v = g.veh, [x, y, z, w] = v.q; v.q = [y, -x, w, -z]; v._basis(); v.p[1] += 1.2; return g.penalty; });
  r = await drive(page, 12); assert.ok(r.lifts >= 1 && r.up > 0.7 && r.far > 8, "back on its wheels and driving: " + JSON.stringify(r)); assert.equal(await page.evaluate(() => window.__rh.game.penalty), clock);
  // held where it is: a push, then set down further on
  r = await page.evaluate(async () => { const g = window.__rh.game, v = g.veh, s0 = g.s, n0 = g.resets, x = v.p[0], z = v.p[2]; let t = 0; for (; t < 20 && g.resets === n0; t += 1 / 30) { g.tick(1 / 30); if (g.resets === n0) { v.p[0] = x; v.p[2] = z; v.v[0] = v.v[2] = 0; } } return { t, on: g.s - s0 }; });
  assert.ok(r.t > 5 && r.t < 11 && r.on > 5, "pushed, then hopped past: " + JSON.stringify(r));
  // the brake stops it and it does not back up
  r = await page.evaluate(() => { const g = window.__rh.game; for (let i = 0; i < 120; i++) { g.input.touch.brake = 1; g.tick(1 / 30); } const a = g.s, v = g.veh.fwdSpeed; g.input.touch.brake = 0; for (let i = 0; i < 90; i++) g.tick(1 / 30); return { v, on: g.s - a }; }); assert.ok(Math.abs(r.v) < 0.2 && r.on > 2, "stops for the brake, and goes again: " + JSON.stringify(r));
  // keys and a controller: arrows, Space and the horn; nothing else gets through
  r = await page.evaluate(() => { const g = window.__rh.game, tc = g.veh.tc, l = g.veh.frontLock, cam = g.cam; for (const c of ["KeyF", "KeyC", "Digit1", "KeyO", "Backspace", "KeyI"]) g._key(c); for (const a of ["front", "rear", "winch", "camera", "special", "rig"]) window.__rh.padUI._drive(a); return g.veh.tc === tc && g.veh.frontLock === l && g.cam === cam && !window.__rh.padUI.wheel; }); assert.ok(r, "no other key does anything");
  // it counts for nothing in the logbook
  r = await page.evaluate(() => { const g = window.__rh.game; g._finish(); const q = g.result; return { sk: q.skipped, kid: q.kid }; }); assert.deepEqual(r, { sk: true, kid: true });
  assert.deepEqual(page.errs, []); await page.context().close();
});
for (const [name, q, secs, min] of [["road", "?trail=k6&rig=ford-bronco", 40, 120], ["circuit", "?trail=k5&rig=porsche-gt3-rs", 40, 120], ["slc", "?trail=k20&rig=jeep-wrangler-jl", 50, 70], ["boston", "?trail=k21&rig=jeep-wrangler-jl", 50, 70], ["york", "?trail=k22&rig=jeep-wrangler-jl", 50, 70], ["london", "?trail=k25&rig=jeep-wrangler-jl", 50, 70], ["town", "?trail=k30&rig=jeep-wrangler-jl", 50, 90], ["playground", "?trail=p1&rig=jeep-wrangler-jl", 50, 90], ["arena", "?trail=k4&rig=grave-digger", 40, 50], ["strip", "?trail=k3&rig=porsche-gt3-rs", 30, 80], ["race", "?trail=t34&mode=race&rig=jeep-wrangler-jl", 30, 40], ["dunes", "?trail=k8&rig=dune-buggy", 30, 60], ["ice", "?trail=k9&rig=jeep-wrangler-jl", 30, 60], ["mud", "?trail=k10&rig=jeep-wrangler-jl", 40, 50], ["rally", "?trail=k50&rig=audi-quattro-s1", 30, 60], ["flyer", "?trail=t34&rig=tesla-roadster&gear=thrusters", 20, 40]]) await run("place " + name, async () => {
  const page = await open(q, 852, 393), a = await drive(page, secs); let b = await drive(page, 14, 1), c = await drive(page, 14, -1);
  assert.ok(a.far > min && a.top < 14, name + " hands off: " + JSON.stringify(a)); for (const r of [b, c]) assert.ok(r.far > 14 && r.up > 0.5 && !r.flying, name + " held over: " + JSON.stringify(r));
  console.log("     " + name + ": hands off " + a.far.toFixed(0) + " m (" + a.lifts + " set down), held right " + b.far.toFixed(0) + " m (" + b.lifts + "), held left " + c.far.toFixed(0) + " m (" + c.lifts + ")");
  // Go held down: flat out where it is straight, and it still gets round, stops for what is in the way and stays on its wheels
  const d = await drive(page, 24, 0, 1); let e = { far: 0, top: 0, lifts: 0, hits: 0 }; for (const st of [1, 0, -1, 0, 1, -1]) { const q = await drive(page, 3, st, 1); e.far += q.far; e.top = Math.max(e.top, q.top); e.lifts += q.lifts; e.hits += q.hits; }
  const say = r => r.far.toFixed(0) + " m, top " + r.top.toFixed(0) + " mph, " + r.lifts + " set down, " + r.hits + " knocks"; console.log("     " + name + ": Go held " + say(d) + "; Go and swerving " + say(e));
  assert.ok(d.top > 14 && d.lifts + e.lifts < 4, name + " with Go held: " + JSON.stringify([d, e]));
  assert.deepEqual(page.errs, []); await page.context().close();
});
await browser.close(); s.close(); console.log("Kid screen check passed.");
