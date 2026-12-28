// node tests/winch-aim.mjs [folder for pictures] : placing the winch line, with real fingers on a phone-sized screen.
// The view leaves the rig: one finger slides the ground, two pinch nearer and farther, a drag or a pinch never hooks the
// line and a tap does; the ring stands where the line runs out; the usual view and zoom come back afterwards; a
// controller slides the view and hooks to the middle of it. Prints "Winch aim check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, dir = process.argv[2];
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); page.on("pageerror", e => ok(false, "page error: " + e.message));
await page.addInitScript(q => localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: q } })), process.env.QUALITY || "low");
await page.goto(s.url + (process.env.Q || "?trail=t34&hook=1&rig=jeep-wrangler-jl&gear=winch")); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
await page.evaluate(at => {
  const g = __rh.game; g.running = false; __rh.hooks = { input: () => ({ drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }) }; g._spawn(at);
  window.T = { run(n) { for (let i = 0; i < n; i++) { g.tick(1 / 60); g._camera(1 / 60); } g.camera.updateMatrixWorld(); g.aimer.update(); },
    draw() { for (let i = 0; i < 30; i++) g.view.update(g.veh.p[0], g.veh.p[2], 8, g.q); g.render(); g.render(); },
    // the ground under a point of the screen, from the rig: metres ahead (behind is minus)
    ahead(x, y) { const [a, c] = g.aimer._at(x, y), v = g.veh; return -a * v.m[6] - c * v.m[8]; },
    // where on the screen the ground so far ahead is
    px(m) { const v = g.veh, l = Math.hypot(v.m[6], v.m[8]), x = v.p[0] - v.m[6] / l * m, z = v.p[2] - v.m[8] / l * m, q = g._look.clone().set(x, g.world.height(x, z) + 0.1, z).project(g.camera), r = g.app.canvas.getBoundingClientRect(); return { x: (q.x + 1) / 2 * r.width, y: (1 - q.y) / 2 * r.height, z: q.z }; } };
  // the view slid to the ground so far ahead, and where that is on the screen
  T.look = m => { const v = g.veh, l = Math.hypot(v.m[6], v.m[8]), A = g.aimer; A.x = -v.m[6] / l * m; A.z = -v.m[8] / l * m; A.dist = 30; T.run(60); return T.px(m); };
  T.run(90);
}, +(process.env.AT || 300));
const shot = async n => { if (!dir) return; await page.evaluate(() => T.draw()); await page.screenshot({ path: dir + "/" + n + ".png" }); };
const cdp = await page.context().newCDPSession(page), P = (...a) => a.map(([x, y], id) => ({ x, y, id }));
const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: P(...pts) });
// fingers from one set of places to another, in steps, with the game running between them
const slide = async (from, to, n = 8) => { await touch("touchStart", from); for (let i = 1; i <= n; i++) { await touch("touchMove", from.map((f, k) => [f[0] + (to[k][0] - f[0]) * i / n, f[1] + (to[k][1] - f[1]) * i / n])); await page.evaluate(() => T.run(2)); } await touch("touchEnd", []); await page.evaluate(() => T.run(40)); };
const st = () => page.evaluate(() => { const g = __rh.game, v = g.veh, A = g.aimer, c = g.camera.position; return { aim: g.aim, ring: A.ring.visible, x: A.x, z: A.z, dist: A.dist, yaw: A.yaw, zoom: g.zoom, orbit: g.orbit, winch: v.winch && { d: v.winch.dist, end: v.winch.end, ext: !!v.winch.ext }, cam: [c.x - v.p[0], c.y - v.p[1], c.z - v.p[2]], ahead: -A.x * v.m[6] - A.z * v.m[8], hint: g.hud.hint.textContent }; });

await page.evaluate(() => { const g = __rh.game; g.zoom = 1.3; g._look_by(0.4, 0.1); T.run(120); }); const before = await st(); await shot("0-before");
await page.evaluate(() => { __rh.game.useGear("winch"); T.run(60); }); const a0 = await st(); await shot("1-winch-pressed");
ok(a0.aim && a0.ring, "Winch pressed: the view is free and the ring is on the ground: " + a0.hint);
const ring = await page.evaluate(() => { const g = __rh.game, v = g.veh, a = g.aimer.ring.geometry.attributes.position, f = v.hook(1, []), k = v.hook(-1, []); let lo = 99, hi = 0; for (let i = 1; i < a.count; i += 4) { const x = (a.getX(i) + a.getX(i + 1)) / 2, z = (a.getZ(i) + a.getZ(i + 1)) / 2, H = (x - v.p[0]) * -v.m[6] + (z - v.p[2]) * -v.m[8] >= 0 ? f : k, d = Math.hypot(x - H[0], g.world.height(x, z) - H[1], z - H[2]); lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; });
ok(ring[0] > 44.5 && ring[1] < 47.2, "the ring is " + ring.map(x => x.toFixed(1)).join(" to ") + " m of line out, all the way round");

const g0 = await page.evaluate(() => T.ahead(196, 300)); await slide([[196, 300]], [[196, 480]]); const g1 = await page.evaluate(() => T.ahead(196, 480)), a1 = await st();
ok(a1.aim && !a1.winch, "dragging does not hook the line"); ok(a1.ahead > a0.ahead + 3, "a drag down the screen brings ground farther ahead: the middle went from " + a0.ahead.toFixed(1) + " to " + a1.ahead.toFixed(1) + " m ahead");
ok(Math.abs(g1 - g0) < 1.5, "the ground stays under the finger (" + g0.toFixed(1) + " and " + g1.toFixed(1) + " m ahead)"); await shot("2-dragged-ahead");
await slide([[120, 330], [270, 330]], [[170, 330], [220, 330]]); const a2 = await st(); await shot("3-pinched-out");
ok(a2.dist > a1.dist * 2 && a2.aim && !a2.winch, "two fingers together zoom out (" + a1.dist.toFixed(0) + " to " + a2.dist.toFixed(0) + " m) and hook nothing"); ok(Math.abs(a2.yaw - a1.yaw) < 0.02, "a straight pinch does not turn the view");
await slide([[170, 330], [220, 330]], [[60, 330], [330, 330]]); const a3 = await st(); ok(a3.dist < a2.dist / 3, "fingers apart zoom in (" + a3.dist.toFixed(0) + " m)");
await slide([[120, 330], [270, 330]], [[195, 255], [195, 405]]); const a4 = await st(); ok(Math.abs(a4.yaw - a3.yaw) > 0.8, "a twist turns the view (" + ((a4.yaw - a3.yaw) * 57.3).toFixed(0) + " degrees)");
await page.evaluate(() => { const g = __rh.game; g.useGear("winch"); T.run(120); }); const back = await st();
ok(!back.aim && !back.ring && Math.abs(back.zoom - before.zoom) < 1e-6 && Math.abs(back.orbit - before.orbit) < 1e-6 && Math.hypot(...back.cam.map((x, i) => x - before.cam[i])) < 0.3, "Cancel puts the view back where it was, zoom and all");

// behind: slide the view back past the rig and tap 20 m behind
await page.evaluate(() => { __rh.game.useGear("winch"); T.run(60); }); for (let i = 0; i < 3; i++) await slide([[196, 480]], [[196, 200]]);
const c0 = await st(); ok(c0.ahead < -8, "the view slides behind the rig too (" + (-c0.ahead).toFixed(1) + " m behind)"); await shot("4-behind");
for (let i = 0; i < 9; i++) await slide([[196, 480]], [[196, 200]], 3); const lim = await st(); ok(Math.hypot(lim.x, lim.z) < 53.8, "it stops a little past the ring (" + Math.hypot(lim.x, lim.z).toFixed(0) + " m from the rig)");
const far = await page.evaluate(() => { return T.look(-51); }); await page.touchscreen.tap(far.x, far.y); const f1 = await st(); ok(f1.aim && !f1.winch && /Too far/.test(f1.hint), "a tap outside the ring is turned down: " + f1.hint);
const spot = await page.evaluate(() => T.look(-20)); await page.touchscreen.tap(spot.x, spot.y); const w1 = await st();
ok(!w1.aim && w1.winch && w1.winch.end === -1 && Math.abs(w1.winch.d - 17.6) < 2, "a tap 20 m behind hooks the line there" + (w1.winch ? " (" + w1.winch.d.toFixed(1) + " m of line)" : "")); await page.evaluate(() => T.run(90)); await shot("5-hooked-behind");

// past the rope on the drum the extension goes on
await page.evaluate(() => { const g = __rh.game; if (g.aim || g.veh.winch) g.useGear("winch"); g.useGear("winch"); T.run(60); }); const ext = await page.evaluate(() => T.look(41)); await page.touchscreen.tap(ext.x, ext.y); const w2 = await st();
ok(w2.winch && w2.winch.d > 33 && w2.winch.end === 1 && /extension/.test(w2.hint), "a tap 41 m ahead hooks it with the extension rope: " + w2.hint); await page.evaluate(() => T.run(60)); await shot("6-extension");
const dbl = await page.evaluate(() => { const g = __rh.game, W = g.veh.winch, R = {}, was = W.dist; g.useGear("winch-double"); R.far = [!!W.double, g.hud.hint.textContent];
  W.dist = 20; g.useGear("winch-double"); R.mid = [!!W.double, W.ext, g.hud.hint.textContent]; g.recovery.update(g.veh, g.world); R.seen = g.recovery.ext.visible; g.useGear("winch-double"); R.off = [!!W.double, W.ext];
  W.dist = 12; g.useGear("winch-double"); R.near = [!!W.double, W.ext]; g.useGear("winch-double"); W.dist = was; W.ext = true; return R; });
ok(!w1.winch.ext && w2.winch.ext, "no extension at 17 m, on at 39 m"); ok(!dbl.far[0], "39 m is too far to double: " + dbl.far[1]);
ok(dbl.mid[0] && dbl.mid[1] && dbl.seen && !dbl.off[1], "doubled at 20 m the extension goes on, and comes off with the block: " + dbl.mid[2]); ok(dbl.near[0] && !dbl.near[1], "doubled at 12 m the winch's own rope is enough");
const pull = await page.evaluate(() => { const g = __rh.game, h = __rh.hooks.input, d = g.veh.winch.dist; __rh.hooks.input = () => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); g.useGear("winch-pull"); T.run(1200); const e = g.veh.winch ? g.veh.winch.dist : 0; __rh.hooks.input = h; if (g.veh.winch) g.useGear("winch"); g._spawn(300); T.run(60); return [d, e]; });
ok(pull[0] - pull[1] > 8, "and it pulls the rig in from there: " + pull.map(x => x.toFixed(1)).join(" to ") + " m in 20 s");
const ms = await page.evaluate(() => { const g = __rh.game; g.useGear("winch"); T.run(60); let t = performance.now(); for (let i = 0; i < 20; i++) { g.aimer.rx = undefined; g.aimer.update(); } t = (performance.now() - t) / 20; g.useGear("winch"); return t; }); console.log("     drawing the ring again takes " + ms.toFixed(1) + " ms");

// a controller: ahead with nothing touched, else the middle of the view
const pad = await page.evaluate(() => { const g = __rh.game, R = {}; if (g.aim || g.veh.winch) g.useGear("winch"); g.useGear("winch"); T.run(60); __rh.padUI._aimAhead(); R.a = g.veh.winch && g.veh.winch.dist; g.useGear("winch"); g.useGear("winch"); T.run(60); for (let i = 0; i < 40; i++) { g._look_by(0, -0.02); T.run(1); } R.mid = Math.hypot(g.aimer.x, g.aimer.z); __rh.padUI._aimAhead(); R.b = g.veh.winch && g.veh.winch.dist; R.e = g.veh.winch && g.veh.winch.end; return R; });
ok(pad.a > 8 && pad.a < 12, "controller, nothing moved: hooked " + (pad.a || 0).toFixed(1) + " m ahead"); ok(Math.abs(pad.b - (pad.mid - 2.2)) < 1 && pad.b > pad.a + 0.8 && pad.e === 1, "controller, view slid with the stick: hooked to the middle of it, " + (pad.b || 0).toFixed(1) + " m out");
// driving off puts it away
const off = await page.evaluate(() => { const g = __rh.game; g.useGear("winch"); g.useGear("winch"); T.run(5); const on = g.aim; g.veh.v[0] = -g.veh.m[6] * 6; g.veh.v[2] = -g.veh.m[8] * 6; T.run(3); return [on, g.aim]; }); ok(off[0] && !off[1], "driving off puts the winch away and the view back on the rig");
await b.close(); s.close(); console.log(bad ? bad + " failed." : "Winch aim check passed."); process.exit(bad ? 1 : 0);
