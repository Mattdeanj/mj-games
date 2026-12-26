// node tests/camera.mjs [rig] [picture.png] : the chase camera and the touch steering setting at speed, in the real game on the drag strip.
// The camera keeps its distance from the rig whatever the speed (the owner had the speed pull-back removed), looks at a
// point ahead of it, and does not swoop in under braking. Then the same thumb lane change at 70 mph on each "Touch
// steering" setting: calmer turns less, quicker turns more, and all three still reach full lock.
// Prints "Camera check passed."
import { serve } from "./serve.mjs";
const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs"));
const { chromium } = pw.default || pw, [rig = "jeep-wrangler-jl", pic] = process.argv.slice(2);
const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const page = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage();
page.on("pageerror", e => ok(false, "page error: " + e.message));
await page.addInitScript(() => localStorage.setItem("rig-hero-v1", JSON.stringify({ settings: { quality: "low", touchSteer: "quick" } })));
await page.goto(s.url + "?trail=k3&hook=1&rig=" + rig); await page.waitForFunction(() => window.__rh && __rh.game && __rh.game.running, null, { timeout: 120000 });
const r = await page.evaluate(async pic => {
  const g = __rh.game, v = g.veh, w = g.world, c = g.camera, I = g.input; g.running = false;
  let inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }, i = -1; const o = {}, hooks = __rh.hooks = { input: () => inp };
  const step = () => { g.tick(1 / 60); g._camera(1 / 60); };
  const D = () => Math.hypot(c.position.x - v.p[0], c.position.z - v.p[2]), A = () => (g._look.x - v.p[0]) * Math.sin(v.heading()) - (g._look.z - v.p[2]) * Math.cos(v.heading());
  const line = () => { i = w.nearestOnPath(v.p[0], v.p[2], i, 80); w.pathAt(w.ns + 15 + v.fwdSpeed * 0.6, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return Math.max(-1, Math.min(1, e * 2)); };
  for (let k = 0; k < 120; k++) step();
  const R = { feel: I.feel, rest: D(), far: 0, near: 99, ahead: 99, top: 0, zoom: 0 };
  const log = () => { R.far = Math.max(R.far, D()); R.near = Math.min(R.near, D()); R.ahead = Math.min(R.ahead, A()); R.top = Math.max(R.top, v.fwdSpeed * 2.237); };
  for (let k = 0; k < 2400 && v.fwdSpeed * 2.237 < 120; k++) { inp = { drive: 1, brake: 0, steer: line(), reverse: false, handbrake: false }; step(); log(); }
  if (pic) { for (let k = 0; k < 30; k++) g.view.update(v.p[0], v.p[2], 8, g.q); g.hud.update && g.hud.update(1 / 60); g.render(); g.render(); return R; }
  for (let k = 0; k < 600 && v.fwdSpeed > 0.5; k++) { const d = D(); inp = { drive: 0, brake: 1, steer: line(), reverse: false, handbrake: false }; step(); log(); R.zoom = Math.max(R.zoom, (d - D()) * 60); }
  // the thumb: 40% of the pad one way for 0.6 s, the same the other way, back to the middle
  R.lane = {}; R.lock = {};
  for (const f of ["calm", "normal", "quick"]) {
    I.feel = f; I.touch.steer = 1; R.lock[f] = I.read(1 / 60, 30).steer; I.touch.steer = 0; g._spawn(20); i = -1;
    for (let k = 0; k < 2400 && v.fwdSpeed * 2.237 < 70; k++) { inp = { drive: 1, brake: 0, steer: line(), reverse: false, handbrake: false }; g.tick(1 / 60); }
    const h = v.heading(), x = v.p[0], z = v.p[2]; let side = 0, peak = 0;
    for (let k = 0; k < 150; k++) { I.touch.steer = k < 36 ? 0.4 : k < 72 ? -0.4 : 0; const st = I.read(1 / 60, v.fwdSpeed).steer, h0 = v.heading(); inp = { drive: 0.4, brake: 0, steer: st, reverse: false, handbrake: false }; g.tick(1 / 60);
      let dh = v.heading() - h0; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; peak = Math.max(peak, Math.abs(dh * 60 * v.fwdSpeed) / 9.81); side = Math.max(side, Math.abs((v.p[0] - x) * Math.cos(h) + (v.p[2] - z) * Math.sin(h))); }
    I.touch.steer = 0; R.lane[f] = { g: peak, m: side, up: v.upY };
  }
  return R;
}, !!pic);
if (pic) await page.screenshot({ path: pic });
else {
  // the view stays where it is put (the owner, 2026-12-26), in every view that can be turned, and two taps put it back
  const k = await page.evaluate(() => {
    const g = __rh.game, v = g.veh, c = g.camera, R = { names: [], stay: [], bad: [] }; g._spawn(60); __rh.hooks.input = () => ({ drive: 0.3, brake: 0, steer: 0, reverse: false, handbrake: false });
    const side = () => { const h = v.heading(), dx = c.position.x - v.p[0], dz = c.position.z - v.p[2]; return dx * Math.cos(h) + dz * Math.sin(h); };
    g.setCamera(0); const seen = new Set();
    for (let n = 0; n < 8; n++) {
      seen.add(g.cam); R.names.push(g.hud.hint.textContent); g._look_by(0.9, 0.2); const o = g.orbit, pt = g.camPitch;
      for (let i = 0; i < 600; i++) { g.tick(1 / 60); g._camera(1 / 60); }
      if (![c.position.x, c.position.y, c.position.z, g._look.x, g._look.y, g._look.z].every(Number.isFinite)) R.bad.push(g.cam);
      if (c.position.y < g.world.height(c.position.x, c.position.z) + 0.1) R.bad.push("under the ground in " + g.cam);
      R.stay.push(g.orbit === o && g.camPitch === pt); if (g.cam === 0) R.side = side();
      g.nextCamera(); if (g.orbit || g.camPitch) R.bad.push("angle kept into " + g.cam);
    }
    R.count = seen.size; R.back = g.cam; g.setCamera(4); g._camera(1, true); R.up = (c.position.y - v.p[1]) / Math.hypot(c.position.x - v.p[0], c.position.z - v.p[2]);
    g.setCamera(0); g._look_by(1.2, 0.3); return R;
  });
  ok(k.count === 8 && k.back === 0, "the Camera key goes round eight views and back to the first: " + k.names.join(", "));
  ok(k.stay.every(Boolean) && !k.bad.length, "a turned view is still turned 10 s later, in every view" + (k.bad.length ? " (" + k.bad.join("; ") + ")" : ""));
  ok(Math.abs(k.side) > 3, "the chase view turned to the side stays " + Math.abs(k.side).toFixed(1) + " m out to the side while driving");
  ok(k.up > 3, "bird's eye looks down from overhead");
  await page.touchscreen.tap(196, 330); await page.waitForTimeout(450); const one = await page.evaluate(() => __rh.game.orbit);
  await page.touchscreen.tap(196, 330); await page.waitForTimeout(90); await page.touchscreen.tap(198, 332); const two = await page.evaluate(() => [__rh.game.orbit, __rh.game.camPitch]);
  ok(one > 1 && two[0] === 0 && two[1] === 0, "one tap on the view leaves it alone, two quick taps put it back behind the rig");
  ok(r.feel === "quick", "the saved Touch steering setting is in use from the start");
  ok(r.top > 100, "got up to " + Math.round(r.top) + " mph");
  ok(r.far - r.rest < 1.5 && r.rest - r.near < 1.5, "the camera stays " + r.near.toFixed(1) + " to " + r.far.toFixed(1) + " m back at every speed (" + r.rest.toFixed(1) + " m parked)");
  ok(r.ahead > 0.5, "it always looks ahead of the rig (at least " + r.ahead.toFixed(1) + " m)"); ok(r.zoom < 2, "a full stop does not swoop it in (" + r.zoom.toFixed(1) + " m/s)");
  const L = r.lane, t = f => f + " " + L[f].g.toFixed(2) + " g, " + L[f].m.toFixed(1) + " m";
  ok(L.calm.m < L.normal.m * 0.9 && L.quick.m > L.normal.m * 1.1, "thumb lane change at 70 mph: " + ["calm", "normal", "quick"].map(t).join("; "));
  ok(L.quick.up > 0.9, "the quick one stays upright"); ok(Object.values(r.lock).every(x => x > 0.99), "full lock is at the end of the pad on all three");
}
await b.close(); s.close(); if (!pic) console.log(bad ? bad + " failed." : "Camera check passed."); process.exit(bad ? 1 : 0);
