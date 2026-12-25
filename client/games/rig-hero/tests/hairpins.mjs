// node tests/hairpins.mjs : how tight a rig turns with turn assist (and, for the record, with its lockers in), and whether it gets round the real hairpins.
import { loadWorld, makeRig } from "./harness.mjs";
import { hairpins, beforeBend } from "../js/coach.js";
let bad = 0; const check = (name, ok, note) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + name + " · " + note); };
const KIT = { open: v => v.setTC("4H"), assist: v => { v.setTC("4H"); v.turnAssist = true; }, rear: v => { v.setTC("4L"); v.rearLock = true; }, front: v => { v.setTC("4L"); v.frontLock = true; }, both: v => { v.setTC("4L"); v.rearLock = v.frontLock = true; } };

// 1. the turning circle on flat dirt, full lock at 1.5 m/s
const flat = await loadWorld("k3"); flat.height = () => 0; flat.surface = () => 0; flat.rockAt = () => 0;
for (const rig of ["jeep-wrangler-jl", "suzuki-jimny", "ford-f150-raptor-r"]) {
  const d = {};
  for (const kit in KIT) {
    const v = makeRig(flat, rig, [], 0); v.place(0, 0, 0); KIT[kit](v); let x0 = 1e9, x1 = -1e9;
    for (let t = 0; t < 70; t += 1 / 60) { v.step(1 / 60, { drive: v.fwdSpeed < 1.5 ? 0.35 : 0, brake: 0, steer: 1, reverse: false, handbrake: false }); if (t > 8) { x0 = Math.min(x0, v.p[0]); x1 = Math.max(x1, v.p[0]); } }
    d[kit] = x1 - x0;
  }
  check(`${rig} turn assist tightens the turn by a quarter to a half`, d.assist < 0.75 * d.open && d.assist > 0.5 * d.open, Object.keys(d).map(k => k + " " + d[k].toFixed(1) + " m").join(", "));
  check(`${rig} comes round with the lockers in, but wider than without`, d.front > 1.2 * d.open && d.front < 1.8 * d.open && d.both > 1.5 * d.open && d.both < 2.4 * d.open, `front ${(d.front / d.open).toFixed(2)}, both ${(d.both / d.open).toFixed(2)} times the open circle`);
}
// 2. round every hairpin of three trails at trail pace, as a player who follows the hint and as one who leaves the lockers in.
//    (Not all of them can be made in one go: Black Bear Pass has switchbacks that turn 90 degrees in 4 m, which take a
//    wide swing or a three-point turn, as they do in life. This driver does neither.)
const turn = (w, b, set) => {
  const v = makeRig(w, "jeep-wrangler-jl", ["air-lockers"], b.s - 22), o = {}; set(v, b); let i = Math.round((b.s - 22) / w.meta.pathStep), wide = 0;
  for (let t = 0; t < 40; t += 1 / 60) {
    i = w.nearestOnPath(v.p[0], v.p[2], i, 30); w.pathAt(w.ns, o); const s = w.ns; wide = Math.max(wide, w.nd); if (s > b.s + 16) return wide <= 3.2; if (wide > 6 || v.upY < 0.35) return false;
    w.pathAt(s + 3.5 + Math.abs(v.fwdSpeed) * 0.9, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e)); const tg = Math.abs(e) > 0.35 ? 2 : 4;
    v.step(1 / 60, { drive: v.fwdSpeed < tg ? 1 : 0, brake: v.fwdSpeed > tg + 0.5 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, e * 2.2)), reverse: false, handbrake: false });
  }
  return false;
};
const locked = v => { v.setTC("4L"); v.rearLock = v.frontLock = true; }, does = { unlock: v => { v.frontLock = v.rearLock = false; }, assist: v => { v.turnAssist = true; } };
let n = 0, left = 0, told = 0;
for (const id of (process.argv[2] || "t9,t6,t35").split(",")) {
  const w = await loadWorld(id);
  for (const b of hairpins(w)) { if (b.s < 24) continue; n++; if (turn(w, b, locked)) left++; if (turn(w, b, v => { locked(v); for (let k = 0, a; k < 3 && (a = beforeBend(v, b)) && does[a.do]; k++) does[a.do](v); })) told++; }
}
check("the hints bring a locked rig round the hairpins", told >= left * 2 && told >= 0.6 * n, `${told} of ${n} as told, ${left} with the lockers left in`);
// 3. down a steep grade in low range, dabbing the pedal at full lock: the rig must still turn
{
  flat.height = (x, z) => z * 0.25; const v = makeRig(flat, "jeep-wrangler-jl", [], 0); v.place(0, 0, 0); v.setTC("4L"); let d = 0, turned = 0, last = v.heading();
  for (let t = 0; t < 30 && Math.abs(turned) < 1; t += 1 / 60) { const x = v.p[0], z = v.p[2]; v.step(1 / 60, { drive: v.fwdSpeed < 2.4 ? 0.4 : 0, brake: 0, steer: t < 1.5 ? 0 : 1, reverse: false, handbrake: false }); if (t >= 1.5) d += Math.hypot(v.p[0] - x, v.p[2] - z); const q = v.heading() - last; turned += Math.atan2(Math.sin(q), Math.cos(q)); last = v.heading(); }
  check("it answers the wheel down a 25% grade in low range", Math.abs(turned) >= 1 && d < 8, `57 degrees in ${d.toFixed(1)} m`);
}
if (bad) { console.log(bad + " check(s) failed"); process.exit(1); }
console.log("Hairpin check passed.");
