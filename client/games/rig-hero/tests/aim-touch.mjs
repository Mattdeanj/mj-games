// Aiming with a finger on a phone, on every armed rig: the aim goes the way the finger goes, a second finger or a palm does not end it, short
// drags do not put the view back, the finger on a fire key aims too, and the aim holds still while the rig turns. Real multi-touch.
// node tests/aim-touch.mjs      ("Aim touch check passed.")      ONLY=tumbler, aston-db5, m1-abrams or ibex-walker.
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, s = await serve(), fails = [];
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const D = r => (r * 57.3).toFixed(1) + "°";
await Promise.all([["m1-abrams", 393, 852], ["tumbler", 852, 393], ["aston-db5", 393, 660], ["ibex-walker", 393, 852], ["jeep-wrangler-jl", 393, 852]].filter(([r]) => !process.env.ONLY || process.env.ONLY === r).map(async ([rig, W, H]) => {
  const check = (ok, what, detail = "") => { console.log((ok ? "  ok   " : "  FAIL ") + rig + ": " + what + (detail ? "  (" + detail + ")" : "")); if (!ok) fails.push(rig + ": " + what); };
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true }), page = await ctx.newPage(); page.on("pageerror", e => check(false, "page error: " + e.message));
  await page.addInitScript(rig => localStorage.setItem("rig-hero-v1", JSON.stringify({ rig, gear: [], gearMine: 1, settings: { quality: "low", sound: false, weather: "clear", time: "trail" } })), rig);
  await page.goto(s.url + "?trail=p1&rig=" + rig + "&hook=1&post=0"); await page.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 90000 });
  await page.evaluate(() => {
    const g = window.__rh.game; g.running = false; g.hud.root.hidden = false; window.inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true, climb: 0 };
    window.go = (secs, each) => { for (let t = 0; t < secs; t += 1 / 60) { window.__rh.hooks = { input: () => window.inp }; g.tick(1 / 60); g._camera(1 / 60); g.camera.updateMatrixWorld(); if (g.cannon) g.cannon.draw(); if (g.gadgets) g.gadgets.draw(); if (each) each(); } };
    // where the view points: right and down (rad)
    window.at = () => { const e = g.camera.matrixWorld.elements; return { yaw: Math.atan2(-e[8], e[10]), down: Math.asin(e[9]), orbit: g.walks ? Math.atan2(Math.sin(g.orbit + g.camYaw - g.veh.heading()), Math.cos(g.orbit + g.camYaw - g.veh.heading())) : g.orbit, pitch: g.camPitch, zoom: g.zoom }; };
    window.reset = () => { g.setCamera(0); if (g.walks) g.camYaw = g.veh.heading(); g.zoom = 1; go(1.5); return at(); }; go(2);
  });
  const cdp = await ctx.newCDPSession(page), P = new Map(), pts = () => [...P].map(([id, p]) => ({ id, x: p[0], y: p[1] })), now = f => page.evaluate(f), wait = ms => new Promise(r => setTimeout(r, ms));
  const press = async (id, x, y) => { P.set(id, [x, y]); await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts() }); }, lift = async id => { const p = P.get(id); P.delete(id); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [{ id, x: p[0], y: p[1] }] }); await wait(30); };
  const slide = async (id, dx, dy, n = 8, ms = 12) => { const p = [...P.get(id)]; for (let i = 1; i <= n; i++) { P.set(id, [p[0] + dx * i / n, p[1] + dy * i / n]); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts() }); await wait(ms); } };
  const turn = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }, reset = () => now(() => reset()), after = () => now(() => { go(0.7); return at(); });
  const X = W / 2, Y = H * 0.42, X2 = W > H ? X - 70 : X - 90, Y2 = W > H ? Y - 20 : Y + 60, armed = rig !== "jeep-wrangler-jl", sg = armed ? 1 : -1; let a, z;
  check(await page.evaluate(q => q.every(([x, y]) => document.elementFromPoint(x, y).tagName === "CANVAS"), [[X, Y], [X2, Y2]]), "both fingers of this test land on the view");

  a = await reset(); await press(1, X, Y); await slide(1, 70, 0); await lift(1); z = await after(); check(turn(a.yaw, z.yaw) * sg > 0.08, armed ? "a finger to the right aims to the right" : "without weapons the view turns as before", D(turn(a.yaw, z.yaw)));
  a = await reset(); await press(1, X, Y); await slide(1, 0, 60); await lift(1); z = await after(); check(z.down - a.down > 0.03, "a finger down looks down", D(z.down - a.down));
  // a second finger comes and goes, and the first goes on
  a = await reset(); await press(1, X, Y); await slide(1, 20, 0); await press(2, X2, Y2); await lift(2); let m = await now(() => at()); await slide(1, 60, 0); await lift(1); z = await after(); check(Math.abs(z.orbit - m.orbit) > 0.05, "a second finger that lifts does not end the drag", D(z.orbit - m.orbit));
  a = await reset(); await press(2, X2, Y2); await press(1, X, Y); await slide(1, 70, 0); z = await now(() => at()); check(Math.abs(z.orbit) > 0.08 && z.zoom === 1, "a thumb resting on the view does not stop another finger", D(z.orbit) + ", zoom " + z.zoom); await lift(2); await slide(1, 50, 0); m = await now(() => at()); check(Math.abs(m.orbit - z.orbit) > 0.05, "nor does lifting it"); await lift(1);
  await reset(); await press(1, X - 40, Y); await press(2, X + 40, Y); for (let i = 1; i <= 6; i++) { P.set(1, [X - 40 - i * 9, Y]); P.set(2, [X + 40 + i * 9, Y]); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts() }); } m = await now(() => at()); await lift(1); await lift(2); check(m.zoom < 0.8, "two fingers still pinch", "zoom " + m.zoom.toFixed(2));
  // short nudges, one after the other
  await reset(); await press(1, X, Y); await slide(1, 90, 0); await lift(1); for (let i = 0; i < 3; i++) { await press(1, X, Y); await slide(1, 10, 0, 2, 5); await lift(1); } m = await now(() => at()); check(Math.abs(m.orbit) > 0.1, "quick short nudges do not put the view back", D(m.orbit));
  await wait(400); for (let i = 0; i < 2; i++) { await press(1, X, Y); await lift(1); } m = await now(() => at()); check(m.orbit === 0, "two still taps do");
  // a finger the browser lost
  await now(() => { const c = document.querySelector("canvas"); window.__rh.game.pts.set(99, { x: 5, y: 5, x0: 5, y0: 5, at: 0 }); }); await reset(); await press(1, X, Y); await slide(1, 70, 0); await lift(1); m = await now(() => at()); check(Math.abs(m.orbit) > 0.08, "a finger never reported as lifted does not leave the view dead");
  if (armed) {
    // slow is fine, quick is far
    await reset(); await press(1, X, Y); await slide(1, 40, 0, 10, 70); await lift(1); const slow = Math.abs((await now(() => at())).orbit); await reset(); await press(1, X, Y); await slide(1, 40, 0, 2, 0); await lift(1); const quick = Math.abs((await now(() => at())).orbit); check(quick > slow * 1.4 && slow < 0.12, "a slow finger is fine, a quick one far", "40 px: " + D(slow) + " and " + D(quick));
    // no trailing: the view is where the finger put it in the next picture
    a = await reset(); await press(1, X, Y); await slide(1, 60, 0); m = await now(() => { go(1 / 60); return at(); }); z = await after(); await lift(1); check(Math.abs(turn(m.yaw, z.yaw)) < 0.12 * Math.abs(turn(a.yaw, z.yaw)) + 0.005, "the aim does not run on after the finger", D(turn(m.yaw, z.yaw)) + " of " + D(turn(a.yaw, z.yaw)));
    // every key: held it fires, slid it aims, let go it stops
    const keys = await now(() => window.__rh.game.sight.list.map(w => { const r = w.key.getBoundingClientRect(); return [w.id, r.left + r.width / 2, r.top + r.height / 2]; }));
    for (const [id, x, y] of keys) { a = await reset(); await press(1, x, y); await slide(1, 3, 0, 2); const still = await now(() => at()); await slide(1, -80, -20); m = await now(id => at()); const held = await now(() => window.__rh.game.sight.list.some(w => w.touch)); await lift(1); const off = await now(() => !window.__rh.game.sight.list.some(w => w.touch) && !window.__rh.game.sight.aiming); check(Math.abs(still.orbit) < 0.001 && m.orbit < -0.08 && held && off, "sliding on the " + id + " key aims while it is held", D(m.orbit)); }
    // steady: the rig turns under it
    const swing = async hold => { await reset(); if (hold) { await press(1, X, Y); await slide(1, 2, 0, 1); } const r = await now(() => { const g = window.__rh.game, v = g.veh, h0 = v.heading(), y0 = at().yaw; const p = [...v.p]; for (let i = 0; i < 40; i++) { v.place(p[0], p[2], h0 + 0.5 * (i + 1) / 40); go(1 / 60); } go(1.2); const o = [y0, at().yaw]; v.place(p[0], p[2], h0); return o; }); if (hold) await lift(1); return turn(r[0], r[1]); };
    const free = await swing(false), kept = await swing(true); check((rig === "ibex-walker" ? Math.abs(free) < 0.05 : Math.abs(free) > 0.4) && Math.abs(kept) < 0.05, rig === "ibex-walker" ? "its view is its own, and stays as it turns, held or not" : "with a finger on it the aim holds as the rig turns", "rig 28.7°, view " + D(kept) + " held, " + D(free) + " not");
    await now(() => { window.__rh.game.setCamera(3); go(0.5); }); await press(1, X, Y); await slide(1, 60, 0); await lift(1); m = await now(() => [window.__rh.game.cam, at().orbit]); check(m[0] === 0 && Math.abs(m[1]) > 0.05, "from a view fixed to the rig, a drag goes back to one that aims");
  }
  await ctx.close();
}));
// In the derby a rig starts with its back to the wall: the view must still look out across the pit, and a finger down must bring the aim nearer
if (!process.env.ONLY || process.env.ONLY === "derby") await Promise.all([["tumbler", 393, 852], ["m1-abrams", 852, 393]].map(async ([rig, W, H]) => {
  const page = await (await b.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true })).newPage(); await page.goto(s.url + "?hook=1&mode=derby&trail=k4&rig=" + rig); await page.waitForFunction(() => window.__rh?.game?.running && window.__rh.game.sight, null, { timeout: 90000 });
  const r = await page.evaluate(() => { const g = window.__rh.game, v = g.veh; g.running = false; return [-0.15, 0, 0.15].map(q => { g.orbit = 0; g.camPitch = q; for (let i = 0; i < 90; i++) g._camera(1 / 60); g.camera.updateMatrixWorld(); const A = g.guns().look(g.camera), c = g.camera.position; return [Math.hypot(A[0] - v.p[0], A[2] - v.p[2]), g.derby.out(c.x, c.z), c.y - v.p[1]]; }); });
  const ok = r[1][0] > 18 && r[0][0] > r[1][0] && r[1][0] > r[2][0] && r.every(q => q[1] < 0 && q[2] < 8); console.log((ok ? "  ok   " : "  FAIL ") + rig + ": with its back to the derby's wall it aims across the pit  (" + r.map(q => q[0].toFixed(0) + " m").join(", ") + ")"); if (!ok) fails.push("wall " + rig);
}));
await b.close(); s.close(); console.log(fails.length ? fails.length + " failed" : "Aim touch check passed."); process.exit(fails.length ? 1 : 0);
