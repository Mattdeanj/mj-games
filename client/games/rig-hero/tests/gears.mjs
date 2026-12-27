// node tests/gears.mjs : the automatic changing gear on a real road (js/gearbox.js). A computer driver whose pedal is on or off, as a thumb's is,
// drives two minutes of the Transfagarasan. Counts the changes, and those taken back within 2.5 seconds. Then a kickdown and a quiet cruise: holding
// a gear after a lift must not cost either. Before run 57: 43 changes a minute, 21 of them taken back. Ends "Gear change check passed."
import { loadWorld } from "./harness.mjs";
import { rig } from "./track.mjs";
import { Racer } from "../js/race-core.js";
import { RIG } from "../js/rigs.js";
import { ASPHALT } from "../js/surfaces.js";
const DT = 1 / 60, MPH = 0.447; let bad = 0; const check = (ok, text) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + text); };
const IN = (d, b = 0) => ({ drive: d, brake: b, steer: 0, reverse: false, handbrake: false });
export function hunt(w, id, secs = 120) {
  w.restore(); w._rig = q => RIG[q]; const q = new Racer(w, RIG[id], [], "medium", { finish: 6000 }); q.stand(20, 0); const v = q.veh, step = v.step.bind(v); let on = 0, hold = 0;
  v.step = (dt, i) => { if ((hold -= dt) <= 0) { const want = i.drive > 0.45 ? 1 : 0; if (want !== on) { on = want; hold = 0.25; } } return step(dt, i.reverse ? i : { ...i, drive: on }); };
  let g = v.gearNo, last = -9, way = 0, n = 0, back = 0; for (let t = 0; t < secs; t += DT) { q.step(DT, t); if (v.gearNo !== g) { const d = Math.sign(v.gearNo - g); n++; if (d !== way && t - last < 2.5) back++; way = d; last = t; g = v.gearNo; } }
  return { n: n * 60 / secs, back: back * 60 / secs };
}
const w = await loadWorld("k6"); for (const id of ["jeep-wrangler-jl", "ford-f150-raptor-r", "porsche-gt3-rs"]) { const r = hunt(w, id); check(r.n < 22 && r.back < 9, `${id}: ${r.n.toFixed(0)} changes a minute, ${r.back.toFixed(0)} taken back within 2.5 s`); }
for (const id of ["jeep-wrangler-jl", "ford-bronco", "porsche-gt3-rs"]) {
  const v = rig(id, ASPHALT, 3); while (v.fwdSpeed < 50 * MPH) v.step(DT, IN(1)); const hard = v.gearNo; for (let t = 0; t < 8; t += DT) v.step(DT, IN(Math.max(0, Math.min(0.4, (50 * MPH - v.fwdSpeed) * 0.5 + 0.12))));
  const quiet = v.gearNo, s = v.fwdSpeed; for (let t = 0; t < 0.7; t += DT) v.step(DT, IN(1)); check(quiet > hard && v.gearNo < quiet, `${id} at 50 mph: gear ${hard} flat out, ${quiet} once it cruises, ${v.gearNo} within 0.7 s of flooring it (+${((v.fwdSpeed - s) / MPH).toFixed(1)} mph)`);
}
if (bad) process.exit(1); console.log("Gear change check passed.");
