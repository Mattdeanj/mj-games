// node tests/loose-gears.mjs : the automatic on loose ground (js/gearbox.js, SPIN_OVER). It read the driven wheels alone, so tyres spinning
// in sand or mud ran it up to third at a walking pace. Floored from a stop with the aids on, it must not be in third below LEAST mph of real
// speed, must not go up, back and up again on gravel, and must shift on pavement as before. Ends "Loose ground gear check passed."
import { rig } from "./track.mjs";
import { ASPHALT, DIRT, ROCK, GRAVEL, SAND, MUD, SNOW } from "../js/surfaces.js";
const DT = 1 / 60, MPH = 0.447; let bad = 0; const check = (ok, text) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + text); };
function floor(id, surf, tc, manual, aids = 0) {
  const v = rig(id, surf, 0, { tc, mode: aids }); v.world = Object.assign(Object.create(v.world), { meta: { ...v.world.meta, paved: false, free: false } }); if (manual) { v.box.manual = true; v.box.g = 3; }
  let g = v.box.g, third = null, downs = 0, over = 0, far = 0; for (let t = 0; t < 10; t += DT) { v.step(DT, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); far += v.fwdSpeed * DT; if (v.box.g < g) downs++; if (v.box.g === 3 && third === null) third = v.fwdSpeed / MPH; g = v.box.g; if (surf !== ASPHALT) over = Math.max(over, v.engV / v.box.vr(g, v.box._top)); }
  return { third, downs, over, far, g };
}
for (const id of ["jeep-wrangler-jl", "mercedes-g-class", "ford-bronco"]) {
  for (const [name, surf] of [["dirt", DIRT], ["rock", ROCK], ["gravel", GRAVEL], ["snow", SNOW], ["sand", SAND], ["mud", MUD]]) for (const [tc, least] of [["4H", 25], ["4L", 6]]) {
    const r = floor(id, surf, tc); check((r.third === null || r.third >= least) && r.downs === 0 && r.over < 1.25, `${id} floored on ${name} in ${tc}: ${r.third === null ? "never in third" : "third at " + r.third.toFixed(0) + " mph"}, ${r.downs} changes taken back, wheels to ${(r.over * 100).toFixed(0)}% of the redline`);
  }
}
{ const g = floor("mercedes-g-class", ASPHALT, "4H"); check(g.third > 54 && g.third < 62, `mercedes-g-class floored on pavement: third at ${g.third.toFixed(0)} mph (second really runs to about 60)`); }
{ const s = floor("jeep-wrangler-jl", SAND, "4L"); check(s.far > 45, `a floored Wrangler in 4L on deep sand gets ${s.far.toFixed(0)} m in ten seconds (15 before)`); }
{ const m = floor("jeep-wrangler-jl", SAND, "4H", true); check(m.g === 3, "in manual mode the gear stays the driver's"); }
// stuck with the aids off, as he drives it: axles in the mud or a tyre polishing rock, it stays down in the box
for (const [name, surf] of [["dirt", DIRT], ["rock", ROCK], ["sand", SAND], ["mud", MUD]]) for (const [tc, least] of [["4H", 25], ["4L", 6]]) { const r = floor("jeep-wrangler-jl", surf, tc, false, 2); check(r.third === null || r.third >= least, `traction control off, floored on ${name} in ${tc}: ${r.third === null ? "never in third" : "third at " + r.third.toFixed(0) + " mph"}`); }
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Loose ground gear check passed.");
