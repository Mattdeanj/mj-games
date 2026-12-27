// node tests/kid-fly.mjs [trails]
// Kid controls in the air: rigs with thrusters flown by children who hold Fly, tap it, hold Go, and pull the wheel about.
// It has to go up when asked, stay near the trail, come down softly on it with nothing held, and drive on. Prints "Kid flying check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { KidHelp } from "../js/kid.js";
import { setDown } from "../js/set-down.js";
const DT = 1 / 60; let bad = 0, seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, fail = m => { bad++; console.log("FAIL " + m); };
for (const id of (process.argv[2] || "t34,t9,t17,k6").split(",")) {
  const w = await loadWorld(id);
  for (const [rig, gear] of [["tesla-roadster", []], ["jeep-wrangler-jl", ["thrusters"]], ["delorean", []]]) for (const [kid, up, go] of [["one press", 4, 0], ["a tap", 0.2, 0], ["held with Go", 6, 1], ["pulled about", 5, 0.5]]) for (const at of [120, 900, 1800]) {
    const v = makeRig(w, rig, gear), k = new KidHelp(w, v), what = `${id} ${rig} ${kid} at ${at}`; k.moved(setDown(w, v, at, 1));
    let top = 0, wide = 0, hit = 0, down = 0, off = 0, fast = 0, turn = 0, tn = 0, was = false, put = "", s0 = k.s, t = 0;
    const alt = () => v.p[1] - v.cgH - w.ground(v.p[0], v.p[2]);
    for (; t < 90; t += DT) {
      if (kid === "pulled about" && t >= tn) { tn = t + 0.5 + rnd() * 2; turn = Math.floor(rnd() * 3) - 1; } if (t > 25) turn = 0;
      const push = t > 1 && t < 1 + up, inp = { drive: t < 16 ? go : 0, brake: 0, steer: turn, reverse: false, handbrake: false, climb: 0 };
      if (push && !v.man && !was) v.man = rig === "delorean" ? { t: 0, hover: true, alt: 2.2 } : (v.v[1] += 6, { t: 0, hover: true, alt: 3.4, ang: 0, total: Math.PI * 2, T: 1.25, axis: 2, dir: 1 });
      let out; if (v.man && v.man.hover) { was = true; out = k.fly(DT, inp, push); if (k.land) v.man = { t: 1, land: true }; } else out = k.step(DT, inp, !!v.man);
      const vy = v.v[1], fl = !!v.man; v.step(DT, out); if (fl) { top = Math.max(top, alt()); w.nearestOnPath(v.p[0], v.p[2]); wide = Math.max(wide, w.nd); fast = Math.max(fast, v.speed); }
      if (fl && t > 3 && v.wheels.some(q => q.contact)) hit = Math.max(hit, -vy);
      if (was && !v.man && !down) { down = t; w.nearestOnPath(v.p[0], v.p[2]); off = w.nd; }
      if (k.why) { put = k.why + (v.man ? " in the air" : ""); break; } if (down && t > down + 8) break;
    }
    if (process.env.V) console.log(what.padEnd(48), "up", top.toFixed(0), "m, off", wide.toFixed(0), "m, down at", down.toFixed(0), "s,", off.toFixed(1), "m off,", hit.toFixed(1), "m/s, on", (k.s - s0).toFixed(0), "m", put);
    if (!was || top < (up > 1 ? 12 : 3)) fail(what + ": only got up to " + top.toFixed(1) + " m"); if (put) fail(what + ": had to be put back, " + put);
    if (!down) fail(what + ": never came down"); else if (off > 4) fail(what + ": came down " + off.toFixed(1) + " m off the trail"); if (hit > 4.5) fail(what + ": came down at " + hit.toFixed(1) + " m/s");
    if (wide > 50) fail(what + ": wandered " + wide.toFixed(0) + " m off"); if (fast > 24) fail(what + ": " + (fast * 2.237).toFixed(0) + " mph"); if (v.upY < 0.6) fail(what + ": ended on its side");
  }
}
if (bad) { console.log(bad + " failed."); process.exit(1); } console.log("Kid flying check passed.");
