// node tests/winch-convoy.mjs [picture.png] : your winch line on the convoy rig (js/tie.js). Prints "Winch convoy check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw, pic = process.argv[2];
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage(); page.on("pageerror", e => ok(false, "page error: " + e.message + e.stack));
await page.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: q } })), process.env.QUALITY || "low");
await page.goto(s.url + "?trail=t34&hook=1&rig=jeep-wrangler-jl&convoy=ford-bronco&gear=winch"); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running && __rh.game.convoy, null, { timeout: 120000 });
await page.evaluate(() => {
  const g = __rh.game; g.running = false; const T = window.T = { g, HOLD: { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }, OFF: { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false } }; T.inp = T.HOLD; __rh.hooks = { input: () => T.inp };
  T.run = n => { for (let i = 0; i < n; i++) { g.tick(1 / 60); g._camera(1 / 60); } g.camera.updateMatrixWorld(); g.recovery.update(g.veh, g.world); };
  T.gap = () => Math.hypot(...[0, 1, 2].map(i => g.veh.p[i] - g.convoy.veh.p[i]));
  // the convoy rig d metres ahead, both on their brakes
  T.set = d => { if (g.veh.winch) g.useGear("winch"); T.inp = T.HOLD; g._spawn(300, true); const c = g.convoy; c.mode = "follow"; const p = g.world.pathAt(g.s + d, {}); c.unwinch(); c.veh.place(p.x, p.z, Math.atan2(p.hx, -p.hz)); c.drag = () => T.HOLD; T.run(90); c.drag = null; };
  T.tap = () => { const p = g.convoy.veh.p, q = g._look.clone().set(p[0], p[1] + 0.3, p[2]).project(g.camera), r = g.app.canvas.getBoundingClientRect(); return { x: (q.x + 1) / 2 * r.width, y: (1 - q.y) / 2 * r.height }; };
  T.look = () => { const A = g.aimer, p = g.convoy.veh.p; A.x = p[0] - g.veh.p[0]; A.z = p[2] - g.veh.p[2]; T.run(50); };
});
const hook = async () => { await page.evaluate(() => { T.g.useGear("winch"); T.run(50); T.look(); }); const q = await page.evaluate(() => T.tap()); await page.touchscreen.tap(q.x, q.y); return page.evaluate(() => { const v = T.g.veh; return { on: !!T.g.convoy.line, rig: !!(v.winch && v.winch.rig), ext: !!(v.winch && v.winch.ext), aim: T.g.aim, say: T.g.hud.hint.textContent, gap: T.gap() }; }); };
await page.evaluate(() => T.set(20)); let h = await hook(); ok(h.on && h.rig && !h.aim, "a tap on the convoy rig hooks the line to it: " + h.say);
if (pic) { await page.evaluate(() => { for (let i = 0; i < 40; i++) T.g.view.update(T.g.veh.p[0], T.g.veh.p[2], 8, T.g.q); T.run(60); T.g.render(); T.g.render(); }); await page.screenshot({ path: pic }); }
const pull = hold => page.evaluate(hold => { const g = T.g, me = [...g.veh.p], it = [...g.convoy.veh.p], g0 = T.gap(), d = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])); T.inp = hold ? T.HOLD : T.OFF; if (!g.veh.winch.auto) g.useGear("winch-pull"); let most = 0; for (let i = 0; i < 12 && g.convoy.line; i++) { T.run(60); if (g.veh.winch) most = Math.max(most, g.veh.winch.tension); } return { g0, gap: T.gap(), me: d(me, g.veh.p), it: d(it, g.convoy.veh.p), most, up: [g.veh.upY, g.convoy.veh.upY], fast: Math.max(g.veh.speed, g.convoy.veh.speed) }; }, hold);
const say = p => "the two went from " + p.g0.toFixed(1) + " to " + p.gap.toFixed(1) + " m apart; you moved " + p.me.toFixed(1) + " m, it moved " + p.it.toFixed(1) + " m, " + Math.round(p.most) + " N at most";
let p = await pull(true); ok(p.it > 5 && p.me < p.it * 0.25 && p.up.every(u => u > 0.7), "brake held, it comes to you: " + say(p));
await page.evaluate(() => T.set(20)); h = await hook(); p = await pull(false); ok(h.on && p.me > 5 && p.it < p.me * 0.25 && p.up.every(u => u > 0.7), "brake off, you go to it: " + say(p));
// all the way in: the rig that was pulled is not let go of, and with your brake held the convoy rig drives on by itself
const end = await page.evaluate(() => { for (let i = 0; i < 30 && !T.g.veh.winch.held; i++) T.run(60); T.run(300); const c = T.g.convoy; return { on: !!T.g.veh.winch && !!c.line && !T.g.veh.winch.auto, gap: T.gap(), say: T.g.hud.hint.textContent, v: T.g.veh.speed }; }); ok(end.on && end.gap > 4 && end.v < 1, "all the way in, the line stays on and holds, " + end.gap.toFixed(1) + " m apart: " + end.say);
const go = await page.evaluate(() => { T.inp = T.HOLD; T.run(30); const c = T.g.convoy; return !T.g.veh.winch && !c.line && !c.veh.strap2; }); ok(go, "brake on, and it comes off both");
await page.evaluate(() => T.set(42)); h = await hook(); ok(h.on && h.ext, "at 42 m the extension goes on"); const un = await page.evaluate(() => { T.g.useGear("winch"); T.run(3); return !T.g.convoy.line && !T.g.convoy.veh.strap2; }); ok(un, "Unhook lets the convoy rig go");
await page.evaluate(() => T.set(52)); h = await hook(); ok(!h.on && h.aim && /Too far/.test(h.say), "at 52 m it is too far: " + h.say); await page.evaluate(() => { T.g.useGear("winch"); T.set(20); T.g.useGear("winch"); T.run(50); __rh.padUI._aimAhead(); }); ok(await page.evaluate(() => !!T.g.convoy.line), "a controller hooks a rig that is straight ahead");
const re = await page.evaluate(() => { T.g._spawn(100); T.run(5); return !T.g.convoy.line && !T.g.convoy.veh.strap2 && !T.g.veh.winch; }); ok(re, "a reset takes the line off both");
// on climbs (Hell's Revenge, 4 and 6 m up in 20): whoever is pulled up stays up, and the game does not put the convoy rig back while the line is on it
for (const s0 of [1234, 1284]) for (const mine of [false, true]) {
  const r = await page.evaluate(([s0, mine]) => { const g = T.g, c = g.convoy, p = g.world.pathAt(mine ? s0 + 20 : s0, {}); if (g.veh.winch) g.useGear("winch"); T.inp = T.HOLD; g._spawn(mine ? s0 : s0 + 20, true); c.mode = mine ? "lead" : "follow"; c.unwinch(); c.veh.place(p.x, p.z, Math.atan2(p.hx, -p.hz)); c.drag = () => T.HOLD; T.run(90); c.drag = null;
    g._hookRig(c); g.useGear("winch-pull"); if (mine) T.inp = T.OFF; let far = 0, up = 0; const v = mine ? g.veh : c.veh, y0 = v.p[1]; for (let k = 0; k < 40; k++) { const q = [...v.p]; T.run(60); far = Math.max(far, Math.hypot(v.p[0] - q[0], v.p[2] - q[2])); } up = v.p[1] - y0; return { gap: T.gap(), up, far, on: !!c.line }; }, [s0, mine]);
  ok(r.up > 1.5 && r.gap < 9 && r.far < 2.5 && r.on === mine, (mine ? "you, below, are pulled up to it and held there" : "it, below, comes up to you, and stays there on its brakes") + ": " + r.up.toFixed(1) + " m up, " + r.gap.toFixed(1) + " m apart, never faster than " + r.far.toFixed(1) + " m/s"); }
await b.close(); s.close(); console.log(bad ? bad + " failed." : "Winch convoy check passed."); process.exit(bad ? 1 : 0);
