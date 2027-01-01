// node tests/walker-ui.mjs : the walker in its own driver's hands (the owner, 2026-12-28: one stick that goes every way, a thing to drag that aims, three weapons).
// Real fingers on a phone, a made-up controller, and keys. SHOTS=<dir> keeps pictures. Prints "Walker controls check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, SHOTS = process.env.SHOTS, ONLY = process.env.ONLY;
const s = await serve(), browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let fail = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fail++; };
const SIZES = [["phone", 393, 852], ["short phone", 393, 660], ["phone on its side", 852, 393], ["tablet", 1024, 768]].filter(q => !ONLY || q[0] === ONLY);
await Promise.all(SIZES.map(async ([name, w, h], n) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), page = await ctx.newPage(); page.on("pageerror", e => ok(false, name + ": page error: " + e.message + (e.stack || "").split("\n")[1]));
  await page.addInitScript(() => { window.__pads = []; navigator.getGamepads = () => window.__pads; localStorage.setItem("rig-hero-v1", JSON.stringify({ rig: "ibex-walker", gear: [], gearMine: 1, settings: { quality: "low", sound: false, weather: "clear", time: "trail" } })); });
  await page.goto(s.url + "?trail=t34&rig=ibex-walker&hook=1"); await page.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 110000 });
  // the clock is ours: a second of the game is sixty steps of it, however slowly the picture is drawn
  await page.evaluate(() => { const g = window.__rh.game, v = g.veh; g.running = false; const w = g.world, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); window.T = {
    go(sec) { for (let t = 0; t < sec; t += 1 / 60) { g.running = false; if (g.input.pads) g.input.pads.poll(performance.now()); g.tick(1 / 60); g._camera(1 / 60); g.camera.updateMatrixWorld(); if (g.cannon) g.cannon.draw(); } g.clock = 0; },
    view: () => g.camYaw + g.orbit, wrap, at() { return { x: v.p[0], z: v.p[2], view: this.view(), hd: v.heading(), sp: Math.hypot(v.v[0], v.v[2]) * 2.237, touch: { ...g.input.touch } }; } };
    // a flat open floor under it, so that the way it goes is its own doing
    const y = w.height(v.p[0], v.p[2]); w.height = w.ground = () => y; w.normal = (x, z, o) => { o[0] = o[2] = 0; o[1] = 1; return o; }; w.surface = () => 0; if (w.shown) w.shown = () => 0; g.view.update = () => true; for (const q of ["_spawn"]) g[q] = () => {}; T.go(1); });
  const cdp = await ctx.newCDPSession(page), down = new Map(), send = type => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: [...down].map(([id, p]) => ({ id, x: p.x, y: p.y })) });
  const press = (id, x, y) => { down.set(id, { x, y }); return send("touchStart"); }, move = (id, x, y) => { down.set(id, { x, y }); return send("touchMove"); }, lift = id => { const p = down.get(id); down.delete(id); return cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ id, x: p.x, y: p.y }] }); };
  const box = q => page.evaluate(q => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: r.width }; }, q), at = () => page.evaluate(() => T.at()), go = t => page.evaluate(t => T.go(t), t), shot = tag => SHOTS && page.evaluate(() => window.__rh.game.render()).then(() => page.screenshot({ path: SHOTS + "/" + name.replace(/ /g, "-") + "-" + tag + ".jpg", type: "jpeg", quality: 88 }));
  const S = await box(".wstick.go"), A = await box(".wstick.sights"), keys = await page.evaluate(() => [...document.querySelectorAll(".fireb")].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, l: r.left, t: r.top, r: r.right, b: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }));
  ok(S && A && !(await box(".pedal.gas")) && !(await box(".steer")), name + ": two sticks, no pedals and no steering pad"); if (!S || !A) return;
  const apart = (a, b) => a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, all = [S, A, ...keys]; ok(keys.length === 3 && all.every((a, i) => a.l >= 0 && a.r <= w && a.b <= h && all.every((b, j) => j <= i || apart(a, b))), name + ": both sticks and three weapon keys on the screen, none over another (sticks " + Math.round(S.w) + " px)");
  await shot("still");

  // every way it is pushed, it goes, as the view has it, straight away and to a stop
  const res = []; for (const [what, dx, dy] of [["ahead", 0, -1], ["ahead and right", 0.71, -0.71], ["right", 1, 0], ["back and right", 0.71, 0.71], ["back", 0, 1], ["left", -1, 0], ["ahead and left", -0.71, -0.71]]) {
    await page.evaluate(() => { const g = window.__rh.game; g.camYaw = g.veh.heading(); g.orbit = 0; T.go(0.3); }); const a = await at(); await press(1, S.x, S.y); await move(1, S.x + dx * S.w * 0.5, S.y + dy * S.w * 0.5); await go(0.75); const b = await at(); await go(1.2); const c = await at(); if (what === "right") await shot("right"); await lift(1); await go(2.6); const d = await at();
    const way = Math.atan2(b.x - a.x, -(b.z - a.z)), off = Math.atan2(Math.sin(way - a.view - Math.atan2(dx, -dy)), Math.cos(way - a.view - Math.atan2(dx, -dy))) * 57.3; res.push({ what, off, sp: c.sp, end: d.sp, left: d.touch.wayX || d.touch.wayY, turned: Math.atan2(Math.sin(c.view - a.view), Math.cos(c.view - a.view)) * 57.3 }); }
  ok(res.every(r => Math.abs(r.off) < 14 && r.sp > 7 && r.end < 0.4 && !r.left), name + ": it goes the way it is pushed: " + res.map(r => r.what + " " + r.off.toFixed(0) + "° off, " + r.sp.toFixed(0) + " mph").join("; "));
  ok(["right", "left", "back", "ahead"].every(q => Math.abs(res.find(r => r.what === q).turned) < 6) && Math.abs(res.find(r => r.what === "ahead and right").turned) > 12, name + ": the view stays put going sideways and back, and comes round on a curve (" + res.map(r => r.turned.toFixed(0)).join(" ") + "°)");
  // a little is a walk
  await press(1, S.x, S.y); await move(1, S.x, S.y - S.w * 0.12); await go(2); const slow = (await at()).sp; await lift(1); await go(1.5); ok(slow > 1 && slow < 9, name + ": pushed a little, it walks (" + slow.toFixed(1) + " mph)");

  // the aiming stick
  const a0 = await at(); await press(2, A.x, A.y); await move(2, A.x + A.w * 0.5, A.y); await go(0.8); if (n === 0) await shot("aim"); const a1 = await at(); await lift(2); await go(0.4); const a2 = await at(); await go(2.5); const a3 = await at(), gun = await page.evaluate(() => window.__rh.game.veh.gun.yaw * 57.3);
  const turn = (a1.view - a0.view) * 57.3; ok(turn > 60 && turn < 170 && Math.abs(a2.view - a1.view) < 0.02, name + ": the aiming stick turns the view " + turn.toFixed(0) + "° in 0.8 s, and stops with it"); ok(Math.abs(Math.sin(a3.view - a3.hd)) < 0.95 && Math.abs(gun) < 71 && Math.hypot(a3.x - a0.x, a3.z - a0.z) < 0.6, name + ": and it turns on the spot to face there");
  const p0 = await page.evaluate(() => window.__rh.game.camPitch); await press(2, A.x, A.y); await move(2, A.x, A.y + A.w * 0.4); await go(0.4); const p1 = await page.evaluate(() => window.__rh.game.camPitch); await move(2, A.x, A.y - A.w * 0.4); await go(0.4); await lift(2); ok(p1 > p0 + 0.1, name + ": down looks down, up looks up");
  // walking and aiming at once: backwards from what it is shooting at
  await press(1, S.x, S.y); await move(1, S.x, S.y + S.w * 0.5); await press(2, A.x, A.y); await move(2, A.x + A.w * 0.2, A.y); await go(1.5); const both = await at(); await lift(1); await lift(2); await go(2); ok(both.sp > 6, name + ": both thumbs at once: " + both.sp.toFixed(0) + " mph backwards while it aims");

  // the weapons
  const fired = {}; for (const id of ["shell", "lasers", "rocket"]) { const K = keys.find(k => k.id === id); await page.evaluate(() => { const g = window.__rh.game, c = g.cannon; g.veh.gun.load = 0; T.log = []; if (!T.on) { T.on = 1; const right = p => { const v = g.veh, yw = v.heading() + v.gun.yaw, x = p[0] - v.p[0], z = p[2] - v.p[2]; return x * Math.cos(yw) + z * Math.sin(yw); }, B = c._beam.bind(c), b = c._bolt.bind(c), L = c.lob.bind(c), U = c.burst.bind(c); c._beam = (v, o, ...a) => { T.log.push(["beam", right(o)]); return B(v, o, ...a); }; c._bolt = (o, ...a) => { T.log.push(["bolt", right(o)]); return b(o, ...a); }; c.lob = v => { const q = L(v); T.aim = [...v.gun.aim]; T.log.push(["grenade", right(q.p)]); return q; }; c.burst = (p, o) => { T.log.push(["burst", Math.hypot(p[0] - T.aim[0], p[2] - T.aim[2]), o.size]); return U(p, o); }; } });
    await press(3, K.x, K.y); await go(0.35); if (n === 0 || n === 2) await shot(id); await lift(3); await go(id === "rocket" ? 9 : 1); fired[id] = await page.evaluate(() => T.log); }
  ok(fired.shell.length === 1 && fired.shell[0][0] === "beam" && Math.abs(fired.shell[0][1]) < 0.15, name + ": Heavy: one red beam from the middle (" + (fired.shell[0] || [])[1]?.toFixed(2) + " m off it)");
  ok(fired.lasers.length >= 2 && fired.lasers.every(q => q[0] === "bolt" && q[1] < -0.9), name + ": Lasers: " + fired.lasers.length + " green bolts from its left");
  const G = fired.rocket; ok(G.length === 2 && G[0][0] === "grenade" && G[0][1] > 0.9 && G[1][0] === "burst" && G[1][1] < 3.5, name + ": Grenade: one, from its right, bursting " + (G[1] || [])[1]?.toFixed(1) + " m from the mark");

  // keys and a controller, once
  if (n) return ctx.close();
  await page.keyboard.down("w"); await page.keyboard.down("d"); await page.evaluate(() => { const g = window.__rh.game; g.camYaw = g.veh.heading(); }); const k0 = await at(); await go(0.8); const k1 = await at(); await page.keyboard.up("w"); await page.keyboard.up("d"); await go(1.5); const kw = Math.atan2(k1.x - k0.x, -(k1.z - k0.z)) - k0.view; ok(Math.abs(Math.atan2(Math.sin(kw), Math.cos(kw)) * 57.3 - 45) < 16, name + ": W and D together walk it to the front right (" + (Math.atan2(Math.sin(kw), Math.cos(kw)) * 57.3).toFixed(0) + "°)");
  await page.keyboard.down("ArrowRight"); const v0 = (await at()).view; await go(0.6); const v1 = (await at()).view; await page.keyboard.up("ArrowRight"); ok(v1 > v0 + 0.2, name + ": the arrow keys aim");
  const pad = (axes, btn = []) => page.evaluate(([axes, btn]) => { window.__pads = [{ connected: true, index: 0, id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", mapping: "standard", axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: btn.includes(i), value: btn.includes(i) ? 1 : 0 })) }]; }, [axes, btn]);
  await pad([0, 0, 0, 0], [16]); await go(0.05); await pad([0, 0, 0, 0]); await go(0.3); const c0 = await at(); await pad([-1, 0, 0, 0]); await go(0.8); const c1 = await at(); await pad([0, 0, 0.9, 0.5]); await go(0.7); const c2 = await at(), pitch = await page.evaluate(() => window.__rh.game.camPitch); await pad([0, 0, 0, 0]); await go(1.5);
  const cw = Math.atan2(c1.x - c0.x, -(c1.z - c0.z)) - c0.view; ok(Math.abs(Math.atan2(Math.sin(cw), Math.cos(cw)) * 57.3 + 90) < 14 && c2.view > c1.view + 0.5 && pitch > 0.05, name + ": a Switch controller: left stick walks it left, right stick aims both ways");
  const B = await page.evaluate(() => { const g = window.__rh.game; return [g.sight.buttons(), g.input.pads.label("gas"), g.input.pads.label("up"), g.input.pads.label("down"), window.__rh.padUI ? 1 : 0]; }); ok(B[0].gas === 0 && B[0].brake === 1 && B[0].up === 2, name + ": right trigger heavy, left trigger lasers, right bumper grenade (" + JSON.stringify(B) + ")");
  await ctx.close();
}));
await browser.close(); s.close(); console.log(fail ? fail + " failed" : "Walker controls check passed."); process.exitCode = fail ? 1 : 0;
