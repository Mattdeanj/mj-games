// node tests/drive.mjs [trail] [rig] [metres] : drive a trail with the autopilot and print how it went.
import { loadWorld, makeRig, Autopilot, run } from "./harness.mjs";
const [id = "t34", rig = "jeep-wrangler-jl", dist = "2000", s0 = "0"] = process.argv.slice(2);
const w = await loadWorld(id);
const v = makeRig(w, rig, ["air-lockers"], +s0);
const ap = new Autopilot(w, v); ap.i = Math.round(+s0 / 2);
let next = 0, last = { s: +s0, t: 0 };
const t0 = Date.now();
const r = run(w, v, ap, 3600, Math.min(+s0 + +dist, w.length - 5), (t, inp) => {
  if (t >= next) {
    next += 20;
    console.log(`t=${t.toFixed(0).padStart(4)}s s=${inp.s.toFixed(0).padStart(5)} off=${inp.off.toFixed(1)} v=${(v.fwdSpeed * 3.6).toFixed(1)}km/h pitch=${(v.pitch * 57.3).toFixed(0)} roll=${(v.roll * 57.3).toFixed(0)} ${v.tc}${v.frontLock ? " F" : ""}${v.rearLock ? " R" : ""}${v.sway ? " sway" : ""} dmg=${v.damage.toFixed(0)} y=${v.p[1].toFixed(1)} up=${v.upY.toFixed(2)} recov=${ap.recov}`);
    if (t > 60 && inp.s - last.s < 2) { console.log("  no progress"); }
    last = { s: inp.s, t };
  }
});
console.log("done", r, "damage", v.damage.toFixed(1), "sim speed x" + (r.t / ((Date.now() - t0) / 1000)).toFixed(0));
