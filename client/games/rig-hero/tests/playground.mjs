// node tests/playground.mjs [rig] [gear,gear] : a driver takes each Playground obstacle on its own, start to end.
// OPEN=1 keeps both lockers off. With no arguments it runs the check: a stock rig on open diffs is beaten by a good part
// of them, a built rig gets through most but not all, the oval can be lapped, and the ground is what the layout says it is.
import { loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { SURFACES } from "../js/surfaces.js";

const w = await loadWorld("p1"), P = w.meta.play;
// Drives at a point: holds a pace, and works through the rig card when it stops moving, as the trail autopilot does.
function attempt(sp, rigId, gear, open) {
  const v = new Vehicle(RIG[rigId], gear, w, {}); v.place(sp.x, sp.z, sp.hd);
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
    if (sp.ex == null) continue;
    const r = attempt(sp, rigId, gear, open); if (r.ok) pass++;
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
const stock = all("suzuki-jimny", [], true), built = all("jeep-wrangler-jl", ["40s-with-a-lift", "air-lockers", "beadlock-wheels", "re-gear-kit", "coilovers", "skid-plates"], false);
check("a stock rig on open diffs is beaten by a good part of it", stock.n - stock.pass >= 5 && stock.pass < built.pass, `passes ${stock.pass} of ${stock.n}`);
check("a built rig gets through most of it, not all", built.pass >= built.n * 0.69 && built.pass < built.n, `passes ${built.pass} of ${built.n}`);
console.log(bad ? bad + " check(s) failed" : "Playground check passed.");
process.exit(bad ? 1 : 0);
