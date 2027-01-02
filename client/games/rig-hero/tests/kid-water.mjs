// node tests/kid-water.mjs [part,part] : Kid controls and the water (js/kid.js). Parts: swim, game, pause.
//   swim: in the Playground's lake, Lost Basin's lagoon and the Kingdom's moat a child steers a car, a tank, a walker and animals in and out again, with and
//     without Go: it gets in, it does not sink (the hippo means to, and climbs the banks from the bottom), it stays level, it is out on land again, and it is not put back. With nobody steering it stays out.
//   game: the same in the browser, by touch, and a rig that has to be fetched out is set down on the bank it came from.
//   pause: one press of a controller's menu button pauses, and another drives on, on each make, with Kid controls on and off, on rigs of every kind.
// SHOTS=dir saves pictures. Prints "Kid water check passed."
import { loadWorld } from "./harness.mjs"; import { RIG } from "../js/rigs.js"; import { Vehicle } from "../js/physics.js"; import { KidHelp } from "../js/kid.js"; import { serve } from "./serve.mjs";
const only = process.argv[2] ? process.argv[2].split(",") : null, part = n => !only || only.includes(n), DT = 1 / 60; let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), PLACE = { p1: [[-20, 318], [-20, 200]], p2: [[60, 90], [60, 10]], p3: [[90, -130], [70, -20]] };

if (part("swim")) for (const [id, [lake, land]] of Object.entries(PLACE)) {
  const w = await loadWorld(id);
  const ride = (rig, go, hands) => {
    const v = new Vehicle(RIG[rig], new Set(), w, {}), k = new KidHelp(w, v, { free: true, water: true }), r = { wet: 0, sunk: 9, low: 1, why: [], out: false, near: 1e9 }; v.place(...land, Math.atan2(lake[0] - land[0], land[1] - lake[1])); k.moved(0);
    for (let t = 0, back = false; t < (hands ? 75 : 40); t += DT) {
      if (r.wet > 8) back = true; const to = back ? land : lake, d = wrap(Math.atan2(to[0] - v.p[0], v.p[2] - to[1]) - v.heading());
      v.step(DT, k.step(DT, { drive: go, brake: 0, steer: !hands || Math.abs(d) < 0.15 ? 0 : Math.sign(d), reverse: false, handbrake: false, climb: 0 }, false)); if (k.why) { r.why.push(k.why); break; }
      if (k.deep > 0.8) { r.wet += DT; r.sunk = Math.min(r.sunk, v.p[1] - v.cgH - k.wl); r.low = Math.min(r.low, v.upY); } if (back && k.deep < 0.05) { r.out = true; break; }
    } return r; };
  for (const rig of ["jeep-wrangler-jl", "m1-abrams", "ibex-walker", "princess", "hippo", "t-rex"]) for (const go of [0, 1]) { const r = ride(rig, go, true);
    ok(r.wet > 8 && r.out && !r.why.length && (rig === "hippo" || r.low > 0.75) && (rig === "hippo" || r.sunk > -RIG[rig].roof * 0.95), `${id} ${rig}${go ? " with Go" : ""}: in the water and out again, ${r.sunk.toFixed(1)} m under, upright ${r.low.toFixed(2)}, ${r.wet.toFixed(0)} s${r.out ? "" : ", not out"} ${r.why}`); }
  const r = ride("jeep-wrangler-jl", 0, false); ok(r.wet === 0, id + ": with nobody steering it keeps out");
}

if (part("game") || part("pause")) {
  const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright").catch(() => import("/opt/node22/lib/node_modules/playwright/index.mjs")), { chromium } = pw.default || pw;
  const s = await serve(), b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const open = async (q, pad = false) => { const p = await (await b.newContext({ viewport: { width: 852, height: 393 }, hasTouch: true })).newPage(); p.on("pageerror", e => ok(false, q + ": " + e.message)); if (!pad) await p.addInitScript(() => { window.__off = true; });
    await p.addInitScript(() => { const P = window.__p = { id: "Xbox Wireless Controller", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => window.__off ? [] : [P, null, null, null]; localStorage.setItem("rig-hero-v1", JSON.stringify({ gear: [], gearMine: 1, settings: { quality: "low", sound: false, weather: "clear", time: "trail" } })); });
    await p.goto(s.url + q + "&hook=1&post=0"); await p.waitForFunction(() => window.__rh?.game?.running, null, { timeout: 110000 }); await p.evaluate(() => { window.__rh.game.running = false; }); return p; };
  if (part("game")) await Promise.all([["p3", "princess"], ["p1", "jeep-wrangler-jl"]].map(async ([id, rig]) => {
    const p = await open("?trail=" + id + "&rig=" + rig), [lake, land] = PLACE[id]; const r = await p.evaluate(async ([lake, land]) => {
      const g = window.__rh.game, v = g.veh, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); g.setKid(true); g.play._put(...land, Math.atan2(lake[0] - land[0], land[1] - lake[1])); g.kid.help.moved(0); const n0 = g.resets; let wet = 0, n = 0;
      while (wet < 10 && n++ < 60 * 30) { const d = wrap(Math.atan2(lake[0] - v.p[0], v.p[2] - lake[1]) - v.heading()); g.input.touch.steer = Math.abs(d) < 0.15 ? 0 : Math.sign(d); g.input.touch.gas = 1; g.tick(1 / 30); if (g.kid.help.deep > 0.8) wet += 1 / 30; if (n % 20 === 0) await new Promise(r => setTimeout(r, 0)); }
      const o = { wet, stalled: v.stalled > 0, lifts: g.resets - n0 }; for (let i = 0; i < 40; i++) g.view.update(v.p[0], v.p[2], 8, g.q); g._camera(1, true); g.render(); return o; }, [lake, land]);
    ok(r.wet >= 10 && !r.stalled && !r.lifts, `${id} ${rig}: ten seconds in the water by touch ${JSON.stringify(r)}`); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/water-" + id + ".png" });
    const q = await p.evaluate(land => { const g = window.__rh.game, v = g.veh, w = g.world, at = v.p.slice(), S = g.kid.help.shore.map(q => q.slice()); g.kid._lift("stuck"); return { S, far: Math.hypot(v.p[0] - at[0], v.p[2] - at[2]), home: Math.hypot(v.p[0] - S[0][0], v.p[2] - S[0][1]), deep: w.waterDepth(v.p[0], v.p[2], w.height(v.p[0], v.p[2])) }; }, land);
    ok(q.home < 3 && q.deep < 0.1 && q.far < 130, `${id} ${rig}: fetched out, it is on the bank it came from, ${q.far.toFixed(0)} m away`); await p.context().close(); }));
  if (part("pause")) await Promise.all(["jeep-wrangler-jl", "princess", "ibex-walker", "apache"].map(async rig => {
    const p = await open("?trail=p3&rig=" + rig, true), r = await p.evaluate(() => { const rh = window.__rh, g = rh.game, P = window.__p, out = []; let t = performance.now() + 1e6; const f = n => { for (let i = 0; i < n; i++) { rh.padUI.frame(t += 33); if (!g.paused) g.tick(1 / 30); } }, press = on => { P.buttons[9].value = on ? 1 : 0; P.buttons[9].pressed = on; };
      for (const kid of [false, true]) { g.setKid(kid); for (const id of ["Xbox Wireless Controller", "DualSense Wireless Controller", "Nintendo Switch Pro Controller"]) { P.id = id; f(5); const a = g.paused; press(true); f(3); const b = g.paused; press(false); f(3); const c = g.paused; press(true); f(3); press(false); f(3); if (a || !b || !c || g.paused) out.push([kid, id, a, b, c, g.paused]); } } return out; });
    ok(!r.length, `${rig}: one press pauses, the next drives on, Kid controls off and on ${r.length ? JSON.stringify(r) : ""}`); await p.context().close(); }));
  await b.close(); s.close();
}
if (bad) { console.log(bad + " failed"); process.exit(1); } console.log("Kid water check passed."); process.exit(0);
