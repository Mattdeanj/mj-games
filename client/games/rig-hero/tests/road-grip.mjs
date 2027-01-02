// node tests/road-grip.mjs : every rig, full pedal then full brake on a smooth straight (Le Mans). No tyre may leave the
// road or go light, and the stop from 60 mph has to be near the real figure. It caught the low, stiff cars shaking their
// own wheels off the road: the 911 took 53 m to stop (33 m is right) and nothing else here had noticed.
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";

const w = await loadWorld("k3"), o = {}; w.pathAt(300, o); let bad = 0;
const STOP = { "porsche-gt3-rs": 35, "corvette-zr1x": 36, "red-bull-rb1": 34, "toyota-supra-mk4": 40, "jeep-wrangler-jl": 47, "ford-bronco": 47, "suzuki-jimny": 47, "dune-buggy": 65 };      // metres from 60 mph
for (const id in RIG) { if (RIG[id].beast) continue;      // (an animal has no tyres: tests/beasts.mjs)
  if (RIG[id].tracks && (RIG[id].tracks.legs || RIG[id].tracks.rotor) || RIG[id].slinger) continue;      // (nor has a walker, a helicopter or someone on foot: tests/walker.mjs, tests/chopper.mjs, tests/character.mjs)
  w.restore(); const v = new Vehicle(RIG[id], [], w, {}); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz));
  let light = 0, n = 0, t = 0; const go = (drive, brake) => {
    v.step(1 / 60, { drive, brake, steer: 0, reverse: false, handbrake: false }); t += 1 / 60;
    if (v.fwdSpeed > 5) { n++; if (v.wheels.some(q => q.N < 0.03 * v.mass * 9.81)) light++; }
  };
  while (v.fwdSpeed < 26.82 && t < 12) go(1, 0);
  const v0 = v.fwdSpeed, x = v.p[0], z = v.p[2], from = t; while (v.fwdSpeed > 0.3 && t < from + 10) go(0, 1);
  const stop = Math.hypot(v.p[0] - x, v.p[2] - z), ok = light / n < 0.04 && !(v0 > 26 && stop > (STOP[id] || 60)); if (!ok) bad++;
  console.log((ok ? "ok   " : "FAIL ") + id.padEnd(20) + " a tyre light or off the road " + (light / n * 100).toFixed(0).padStart(3) + "% of the way, " + (v0 * 2.237).toFixed(0) + " mph to 0 in " + stop.toFixed(1) + " m" + (v0 > 26 ? ", 0 to 60 in " + from.toFixed(1) + " s" : ""));
}
console.log(bad ? bad + " failed." : "Road grip check passed."); process.exit(bad ? 1 : 0);
