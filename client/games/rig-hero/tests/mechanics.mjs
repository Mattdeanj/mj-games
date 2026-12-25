// node tests/mechanics.mjs : the rig card must matter. Each check drives the same ground with and without one setting.
import { Vehicle } from "../js/physics.js";
import { World } from "../js/world.js";
import { RIG } from "../js/rigs.js";
import { ROCK, SAND, DIRT, MUD, SNOW } from "../js/surfaces.js";

// Made-up ground. It keeps ruts as the real ground does (World's own code, borrowed): soft ground is judged with them.
const P = World.prototype;
function world(base, surf) {
  const heightFn = (x, z) => base(x, z) - (w.rutN ? w.rutAt(x, z) : 0);
  const w = {
    boards: [], waters: [], wl: 0, ruts: new Map(), rutN: 0, _rb: null, _rbk: -1, rutAt: P.rutAt, _rutSet: P._rutSet, press: P.press, fill: P.fill,
    height: heightFn,
    normal(x, z, out, e = 0.35) { const dx = heightFn(x + e, z) - heightFn(x - e, z), dz = heightFn(x, z + e) - heightFn(x, z - e); const l = Math.hypot(dx, 2 * e, dz); out[0] = -dx / l; out[1] = 2 * e / l; out[2] = -dz / l; return out; },
    surface: () => surf, tread: () => 1, board: () => false, waterDepth: () => 0
  };
  return w;
}
// Drive north (-z) for some seconds at a fixed throttle; return metres gained.
function drive(w, setup, secs = 14, throttle = 0.7, rig = "jeep-wrangler-jl", gear = ["air-lockers"]) {
  const v = new Vehicle(RIG[rig], gear, w, {}); v.place(0, 0, 0); setup(v);
  for (let t = 0; t < 2; t += 1 / 60) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false });
  const z0 = v.p[2];
  for (let t = 0; t < secs; t += 1 / 60) v.step(1 / 60, { drive: throttle, brake: 0, steer: 0, reverse: false, handbrake: false });
  return { d: z0 - v.p[2], v };
}
let bad = 0;
function check(name, ok, detail) { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; }

// 1. Cross-axle: opposite corners in holes on a climb. Open diffs spin the light wheels; lockers walk out.
const twist = (x, z) => -z * 0.16 + (z < -3 && z > -40 ? 0.34 * Math.sin(z * 2 * Math.PI / 5.4) * (x > 0 ? 1 : -1) : 0);
{
  const w = world(twist, DIRT);
  const open = drive(w, v => v.setTC("4L")).d;
  const locked = drive(w, v => { v.setTC("4L"); v.frontLock = v.rearLock = true; }).d;
  check("lockers on a cross-axle climb", locked > open + 2 && locked > 8, `open ${open.toFixed(1)} m, locked ${locked.toFixed(1)} m`);
  const stiff = drive(w, v => v.setTC("4L"), 6, 0.35), loose = drive(w, v => { v.setTC("4L"); v.sway = true; }, 6, 0.35);
  const lift = r => Math.min(...r.v.wheels.map(wh => wh.N));
  check("sway bar disconnect keeps tyres loaded", loose.v.wheels.filter(wh => wh.N > 300).length >= stiff.v.wheels.filter(wh => wh.N > 300).length, `lightest tyre ${lift(stiff).toFixed(0)} N connected, ${lift(loose).toFixed(0)} N disconnected`);
}
// 2. Sand hill: street pressure bogs, aired down climbs further.
{
  const w = world((x, z) => -z * 0.2, SAND);
  const street = drive(w, v => v.setTC("4H"), 12, 0.8).d, aired = drive(w, v => { v.setTC("4H"); v.pressure = 2; }, 12, 0.8).d;
  check("airing down in sand", aired > street * 1.25 + 1, `35 psi ${street.toFixed(1)} m, 12 psi ${aired.toFixed(1)} m`);
}
// 2b. Momentum: level sand, mud and snow swallow a rig that crawls in and carry one that arrives with speed.
{
  for (const [name, surf] of [["sand", SAND], ["mud", MUD], ["snow", SNOW]]) {
    const run = (v0, throttle, setup = () => {}, gear = []) => { const v = new Vehicle(RIG["jeep-wrangler-jl"], gear, world(() => 0, surf), {}); v.place(0, 0, 0); v.setTC("4H"); setup(v);
      for (let t = 0; t < 1; t += 1 / 60) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false });
      v.v[0] = 0; v.v[2] = -v0; const z0 = v.p[2];
      for (let t = 0; t < 20; t += 1 / 60) v.step(1 / 60, { drive: throttle, brake: 0, steer: 0, reverse: false, handbrake: false });
      return { d: z0 - v.p[2], speed: v.fwdSpeed }; };
    const crawl = run(0, 0.18), fast = run(9, 0.6);
    console.log(`     ${name}: crawling in ${crawl.d.toFixed(1)} m (ends at ${crawl.speed.toFixed(1)} m/s), with momentum ${fast.d.toFixed(1)} m (ends at ${fast.speed.toFixed(1)} m/s)`);
    if (surf !== SNOW) check("crawling into level " + name + " bogs the rig", crawl.speed < 0.4 && crawl.d < 25, `${crawl.d.toFixed(1)} m, ${crawl.speed.toFixed(2)} m/s`);
    check("momentum carries the rig over level " + name, fast.speed > 4 && fast.d > 80, `${fast.d.toFixed(1)} m, ${fast.speed.toFixed(1)} m/s`);
    if (surf === SAND) { const aired = run(0, 0.18, v => { v.pressure = 2; }); check("aired down, the rig crawls across sand", aired.speed > 0.8, `${aired.d.toFixed(1)} m, ${aired.speed.toFixed(2)} m/s`); }
    if (surf === MUD) { const mt = run(0, 0.3, () => {}, ["tread-mt"]), at = run(0, 0.3); check("mud tyres keep going where all-terrains bog", mt.d > at.d + 5, `all-terrain ${at.d.toFixed(1)} m, mud tyres ${mt.d.toFixed(1)} m`); }
  }
}
// 3. Steep slickrock: high range runs out of torque, low range crawls up. (A 60 hp Willys: the Wrangler's V8 has the
// torque for this slope in either range, and low range no longer hands any engine more than it has.)
{
  const w = world((x, z) => -z * 0.5, ROCK);
  const hi = drive(w, v => v.setTC("4H"), 10, 0.8, "willys-mb", []).d, lo = drive(w, v => v.setTC("4L"), 10, 0.8, "willys-mb", []).d;
  check("low range on a steep climb", lo > hi + 2, `Willys: 4H ${hi.toFixed(1)} m, 4L ${lo.toFixed(1)} m`);
  const two = drive(w, v => v.setTC("2H"), 10, 1).d, four = drive(w, v => v.setTC("4L"), 10, 1).d;
  check("four-wheel drive on a steep climb", four > two + 2, `2H ${two.toFixed(1)} m, 4L ${four.toFixed(1)} m`);
}
// 5. Clearance and angles: the same ground stops a low rig and lets a tall one through.
{
  // a 36 degree step-up face 0.75 m high: under the Wrangler's 47 degree approach, over the GX's 26
  const face = world((x, z) => Math.max(0, Math.min(0.75, (-z - 6) * Math.tan(36 * Math.PI / 180))), ROCK);
  const nose = (rig) => { const v = new Vehicle(RIG[rig], [], face, {}); v.place(0, 0, 0); v.setTC("4L"); let hit = false;
    for (let t = 0; t < 30; t += 1 / 60) { v.step(1 / 60, { drive: v.fwdSpeed < 0.7 ? 0.5 : 0, brake: v.fwdSpeed > 1 ? 0.3 : 0, steer: 0, reverse: false, handbrake: false }); if (v.points.some(p => p.kind === "bumper" && p.z < 0 && p.touching)) hit = true; } return hit; };
  const gx = nose("lexus-gx"), jl = nose("jeep-wrangler-jl");
  check("approach angle on a 36 degree face", gx && !jl, `GX 550 bumper ${gx ? "hits" : "clears"}, Wrangler bumper ${jl ? "hits" : "clears"}`);
  // a 0.3 m high ridge across the trail: under the Hummer EV's belly, into the Land Cruiser 80's
  const hump = h => world((x, z) => { const d = Math.abs(-z - 8); return d < 0.9 ? h * (1 - d / 0.9) : 0; }, ROCK);
  const belly = (rig, h) => { const v = new Vehicle(RIG[rig], [], hump(h), {}); v.place(0, 0, 0); v.setTC("4L"); let hit = false;
    for (let t = 0; t < 30; t += 1 / 60) { v.step(1 / 60, { drive: v.fwdSpeed < 0.7 ? 0.5 : 0, brake: v.fwdSpeed > 1 ? 0.3 : 0, steer: 0, reverse: false, handbrake: false }); if (v.points.some(p => (p.kind === "belly" || p.kind === "diff") && p.touching)) hit = true; } return hit; };
  const lc = belly("toyota-older", 0.34), hm = belly("gmc-hummer-ev", 0.34);
  check("breakover and clearance on a 34 cm ridge", lc && !hm, `Land Cruiser 80 ${lc ? "touches" : "clears"}, Hummer EV ${hm ? "touches" : "clears"}`);
}
if (bad) { console.log(bad + " check(s) failed"); process.exit(1); }
console.log("Rig card checks passed.");
