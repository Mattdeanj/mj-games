// node tests/playground.mjs [rig] [gear,gear] : a driver takes each Playground obstacle on its own, start to end.
// OPEN=1 keeps both lockers off. With no arguments it runs the check: a stock rig on open diffs is beaten by a good part
// of them, a built rig gets through most but not all, the fives made of rock stop a Wrangler on locked 35s and let a built
// one through, the oval can be lapped, and the ground is what the layout says it is.
// Rock is driven by the trail test driver (driver.mjs: it reads the ground, picks a line and crawls). Sand, snow, mud, water
// and the bare climbs want speed and hardly any line, so there a plain driver holds a pace and takes a run at it.
import { loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { SURFACES } from "../js/surfaces.js";

const w = await loadWorld("p1"), P = w.meta.play;
const ROCK = new Set(["waterfall", "notch", "slab", "ledges", "boulders", "pit"]);
// The world with a straight lane for its route, from 6 m behind an obstacle's start to 14 m past its end, for the trail driver.
function laneOf(sp) {
  const l = Object.create(w), len = Math.hypot(sp.ex - sp.x, sp.ez - sp.z), hx = (sp.ex - sp.x) / len, hz = (sp.ez - sp.z) / len;
  l.px = []; l.pz = []; l.ps = [];
  for (let i = 0; i < len + 21; i++) { l.px.push(sp.x + hx * (i - 6)); l.pz.push(sp.z + hz * (i - 6)); l.ps.push(i); }
  l.meta = { ...w.meta, pathStep: 1 }; l.length = l.ps[l.ps.length - 1];
  return l;
}
// Crawls a rock obstacle, starting `line` metres to the right of the middle.
function crawl(sp, rigId, gear, open, line = 0) {
  if (w.restore) w.restore();       // every drive starts on fresh ground: no ruts from the one before
  const l = laneOf(sp), v = new Vehicle(RIG[rigId], gear, l, {}), ap = new Autopilot(l, v), len = Math.hypot(sp.ex - sp.x, sp.ez - sp.z), dt = 1 / 60;
  v.place(sp.x + Math.cos(sp.hd) * line, sp.z + Math.sin(sp.hd) * line, sp.hd); ap.i = 6;
  let t = 0, got = 0, roll = 0, down = 0, ok = false;
  for (; t < 150 && down < 2 && isFinite(v.p[1]); t += dt) {
    const inp = ap.input(dt); v.step(dt, inp); if (open) v.rearLock = v.frontLock = false;
    got = Math.max(got, inp.s - 6); roll = Math.max(roll, Math.abs(v.roll)); down = v.upY < 0.3 ? down + dt : 0;
    if ((inp.s - 6 > len - 2 || Math.hypot(sp.ex - v.p[0], sp.ez - v.p[2]) < 4.5) && v.upY > 0.4) { ok = true; break; }
  }
  return { ok, t, got, len, roll, over: v.upY < 0.3, v };
}
// Drives at a point: holds a pace, and works through the rig card when it stops moving, as the trail autopilot does.
function attempt(sp, rigId, gear, open) {
  if (w.restore) w.restore(); const v = new Vehicle(RIG[rigId], gear, w, {}); v.place(sp.x, sp.z, sp.hd);
  const soft = sp.kind === "wash" || sp.kind === "drift" || sp.kind === "bog", pace = soft ? 9 : sp.kind === "climb" ? 4 : 2.2;
  if (soft) v.pressure = 2;
  let stuck = 0, tries = 0, back = 0, charge = 0, t = 0, roll = 0, best = Infinity;
  const len = Math.hypot(sp.ex - sp.x, sp.ez - sp.z), dt = 1 / 60;
  for (; t < 150; t += dt) {
    const dx = sp.ex - v.p[0], dz = sp.ez - v.p[2], d = Math.hypot(dx, dz); best = Math.min(best, d);
    if (d < 4.5 || !isFinite(v.p[1])) break;
    let err = Math.atan2(dx, -dz) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    let drive = Math.max(-1, Math.min(1, (pace - v.fwdSpeed) * 0.9 + Math.max(0, v.pitch) * 1.4)), brake = 0, steer = Math.max(-1, Math.min(1, err * 2.2));
    if (v.fwdSpeed > pace + 1.5) { drive = 0; brake = Math.min(1, (v.fwdSpeed - pace) * 0.4); }
    if (charge > 0 && back <= 0) { charge -= dt; drive = Math.max(drive, 0.85); }
    if (back > 0) { back -= dt; steer = -steer; drive = v.fwdSpeed > -1.5 ? -0.6 : 0; }
    else if (v.fwdSpeed < 0.3 && drive > 0.3) {
      stuck += dt;
      if (stuck > 1.5) {
        if (v.tc !== "4L") v.setTC("4L"); else if (!open && !v.rearLock) v.rearLock = true; else if (!open && !v.frontLock) v.frontLock = true;
        else if (!v.sway) v.sway = true; else if (v.pressure < 2) v.pressure = 2;
        else if (++tries > 2) { back = 2.5; charge = 3.5; tries = 0; }
        stuck = 0.6;
      }
    } else stuck = Math.max(0, stuck - dt);
    v.step(dt, { drive, brake, steer, reverse: drive < 0, handbrake: false });
    roll = Math.max(roll, Math.abs(v.roll));
    if (v.upY < 0.3) break;
  }
  const d = Math.hypot(sp.ex - v.p[0], sp.ez - v.p[2]);
  return { ok: d < 4.5 && v.upY > 0.4, t, got: len - best, len, roll, over: v.upY < 0.3, v };
}
function all(rigId, gear, open, quiet) {
  let pass = 0; const out = [];
  for (const sp of P.spots) {
    if (sp.ex == null || sp.rating > 6) continue;      // Devil's Backbone has its own check
    const r = (ROCK.has(sp.kind) ? crawl : attempt)(sp, rigId, sp.kind === "wash" && gear.length ? [...gear, "tread-sand"] : gear, open); if (r.ok) pass++;
    out.push(`${r.ok ? "pass" : "FAIL"} ${sp.name.padEnd(16)} ${"◆".repeat(sp.rating)}  ${r.t.toFixed(0).padStart(3)} s, ${r.got.toFixed(0)} of ${r.len.toFixed(0)} m, roll ${(r.roll * 57.3).toFixed(0)}${r.over ? " (rolled over)" : ""} ${r.v.tc}${r.v.rearLock ? " RL" : ""}${r.v.frontLock ? " FL" : ""}`);
  }
  if (!quiet) console.log(`${rigId} [${gear}]${open ? " open diffs" : ""}: ${pass}/${out.length}\n  ` + out.join("\n  "));
  return { pass, n: out.length };
}

const [rig, gear = ""] = process.argv.slice(2);
if (rig) { all(rig, gear ? gear.split(",") : [], !!process.env.OPEN); process.exit(0); }

let bad = 0; const check = (name, ok, detail) => { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; };
// the ground is what the layout says
const at = (x, z) => SURFACES[w.surface(x, z)].id, names = new Set();
for (const [x, z] of [[0, 120], [-232, 0], [-160, 0], [0, -66], [0, 68], [112, 6], [250, 80], [0, 0], [-20, 300], [-58, 0], [0, 105]]) names.add(at(x, z));
check("every kind of ground is there", ["asphalt", "snow", "rock", "mud", "bed", "sand", "dirt", "gravel", "grass"].every(n => names.has(n)), [...names].join(" "));
{ const hw = P.oval.hw, x = P.oval.a + P.oval.r, bank = Math.atan((w.height(x + hw - 1, 0) - w.height(x - hw + 1, 0)) / (2 * hw - 2)) * 57.3;
  check("the turns are banked", bank > 12 && bank < 16, bank.toFixed(1) + " degrees"); }
check("the pond is deep and the lake is deeper", w.waterDepth(0, 68, w.height(0, 68)) > 1 && w.waterDepth(-20, 318, w.height(-20, 318)) > 3, w.waterDepth(0, 68, w.height(0, 68)).toFixed(2) + " m, " + w.waterDepth(-20, 318, w.height(-20, 318)).toFixed(2) + " m");
// a lap of the oval
{ const v = makeRig(w, "jeep-wrangler-jl", [], 0), ap = new Autopilot(w, v, { cruise: 24 }); v.setTC("2H");
  const r = run(w, v, ap, 240, w.length - 12);
  check("the oval can be lapped", r.s >= w.length - 12 && r.maxOff < 6 && v.upY > 0.9, `${r.t.toFixed(0)} s, ${r.maxOff.toFixed(1)} m off the line at most`); }
// harder than the trails, and not impossible
const BUILT = ["40s-with-a-lift", "axle-5.13", "air-lockers", "beadlock-wheels", "re-gear-kit", "coilovers", "skid-plates"];
const stock = all("suzuki-jimny", [], true), built = all("jeep-wrangler-jl", BUILT, false);
check("a stock rig on open diffs is beaten by a good part of it", stock.n - stock.pass >= 5 && stock.pass < built.pass, `passes ${stock.pass} of ${stock.n}`);
check("a built rig gets through most of it, not all", built.pass >= built.n * 0.69 && built.pass < built.n, `passes ${built.pass} of ${built.n}`);
// the owner's rule for the hardest obstacles: 35s do not get up them, bigger tyres do. Five starting lines each.
for (const sp of P.spots) if (sp.rating >= 5) {
  const n = (gear, id = "jeep-wrangler-jl", lines = [-0.8, -0.4, 0, 0.4, 0.8]) => lines.filter(line => crawl(sp, id, gear, false, line).ok).length, on35 = n([]), big = n(BUILT);
  if (sp.rating > 5) { const gd = n([], "grave-digger"); check(`${sp.name} is past a five, and can be done`, on35 === 0 && big <= (sp.rating > 6 ? 0 : 3) && gd >= 4, `locked 35s ${on35} of 5, built ${big} of 5, Grave Digger ${gd} of 5`); continue; }
  // (three of five is a near miss: which boulder it meets first decides it, so it is asked again from eleven lines, four fifths of them to go)
  if (big === 3) { const more = n(BUILT, undefined, [-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1]); check(`${sp.name} needs more than 35s`, on35 <= 1 && more >= 9, `locked 35s ${on35} of 5, built ${big} of 5 and ${more} of 11`); continue; }
  check(`${sp.name} needs more than 35s`, on35 <= 1 && big >= 4, `locked 35s ${on35} of 5, built ${big} of 5`);
}
// speed is no use if the foot of the climb stops the rig dead: full pedal at The Wall, stock and on 40s with a lift
{ const sp = P.spots.find(q => q.id === "wall"), up = gear => { if (w.restore) w.restore(); const v = new Vehicle(RIG["jeep-wrangler-jl"], gear, w, {}); v.place(sp.x, sp.z, sp.hd); v.setTC("4L"); let x = sp.x; for (let t = 0; t < 20 && x < sp.ex - 4; t += 1 / 60) { v.step(1 / 60, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); x = Math.max(x, v.p[0]); } return x >= sp.ex - 4 && v.upY > 0.9; };
  const a = up([]), b = up(["tire-40", "lift-3", "axle-5.13"]); check("a run at The Wall goes up it", a && b, `35s ${a}, 40s ${b}`); }
console.log(bad ? bad + " check(s) failed" : "Playground check passed.");
process.exit(bad ? 1 : 0);
