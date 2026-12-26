// Jumps: three ramps at 35 to 65 mph with the pedal off, part way and flat in the air. How often does a rig go over after it lands,
// and how long does it bounce back into the air?
//   node tests/jumps.mjs [rig,rig]
import assert from "node:assert/strict";
import { loadWorld, makeRig } from "./harness.mjs";
import { DIRT } from "../js/surfaces.js";
const rigs = (process.argv[2] || "jeep-wrangler-jl,ford-bronco,suzuki-jimny,willys-mb").split(","), w = await loadWorld("p1");
const RAMPS = [[8, 1.6], [12, 1.8], [5, 1]], MPH = 0.447, I = o => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...o });
function jump(id, [len, high], mph, air) {      // air: [gas, brake] while no tyre is down. Returns whether it went over, and the nose as it lands
  const L = Object.assign(Object.create(w), { surface: () => DIRT, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false,
    height: (x, z) => { const d = -z - 40; return d < 0 ? 0 : d < len ? high * (d / len) ** 2 : d < len + 1 ? high : 0; },
    normal: (x, z, o) => { const d = -z - 40, g = d > 0 && d < len ? 2 * high * d / len / len : 0, l = Math.hypot(1, g); o[0] = 0; o[1] = 1 / l; o[2] = g / l; return o; } });
  w.restore(); const v = makeRig(L, id, [], 0); v.place(0, 0, 0); v.setTC("4H"); v.v[2] = -mph * MPH; for (const q of v.wheels) q.w = mph * MPH / v.r;
  let nose = null, flew = 0, hop = 0, cur = 0;
  for (let i = 0; i < 60 * 8.5; i++) {
    const up = -v.p[2] > 40 + len && !v.wheels.some(q => q.contact); if (up) flew += 1 / 60; else if (flew > 0.5 && nose === null) nose = v.pitch * 57.3;
    if (nose !== null && !v.wheels.some(q => q.contact)) { cur += 1 / 60; hop = Math.max(hop, cur); } else cur = 0;
    v.step(1 / 60, I(up ? { drive: air[0], brake: air[1] } : { drive: Math.max(0, Math.min(1, (mph - v.fwdSpeed / MPH) * 0.15 + 0.15)) }));
    if (v.upY < 0.2) return { over: true, nose, hop };
  }
  return { over: false, nose, hop };
}
let n = 0, over = 0, hops = 0;
for (const id of rigs) {
  let mine = 0, tries = 0, up = 0; for (const r of RAMPS) for (const mph of [35, 45, 55, 65]) for (const gas of [0, 0.4, 1]) { const j = jump(id, r, mph, [gas, 0]); tries++; up += j.hop; if (j.over) mine++; }
  const g = jump(id, RAMPS[0], 45, [1, 0]).nose, b = jump(id, RAMPS[0], 45, [0, 1]).nose;
  console.log(id.padEnd(20), `over ${mine} of ${tries} · back in the air ${(up / tries).toFixed(2)} s · nose at landing: gas ${g.toFixed(0)}, brake ${b.toFixed(0)} degrees`);
  assert.ok(g > b + 3, id + ": the brake should bring the nose down in the air, and the gas hold it up");
  n += tries; over += mine; hops += up;
}
console.log(`${over} of ${n} went over.`); assert.ok(over <= n * 0.08, "too many rigs flip after a jump");
assert.ok(hops / n < 0.4, "a landing should settle, not bounce: " + (hops / n).toFixed(2) + " s back in the air");
console.log("Jump check passed.");
