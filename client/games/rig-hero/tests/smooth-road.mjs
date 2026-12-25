// node tests/smooth-road.mjs [track ...] : pavement is even, and rigs keep their tyres on it in bends at speed.
// 1. no jolt across the line where it goes from one ground tile to the next (every 128 m), on the paved tracks and on t24
//    (t24 is a rough trail: a few of its own bumps fall on a tile edge, as many as half way between two)
// 2. a driver who takes each bend at a set share of a g for 3.5 km: no two tyres go light, and the rig stays on the road
import { loadWorld, makeRig } from "./harness.mjs";

let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + what); };
const RUNS = { k1: [], k2: [["porsche-gt3-rs", 8], ["jeep-wrangler-jl", 4]], k5: [], k6: [["porsche-gt3-rs", 8], ["toyota-supra-mk4", 8], ["jeep-wrangler-jl", 4], ["suzuki-jimny", 6]], t24: [] };
RUNS.k1 = RUNS.k6;
const fs = await import("node:fs"), ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RUNS).filter(id => fs.existsSync(new URL("../data/" + id, import.meta.url)));
for (const id of ids) {
  const w = await loadWorld(id), o = {}, H = s => { w.pathAt(s, o); return w.ground(o.x, o.z); }; let n = 0, over = 0, most = 0, tx, tz;
  for (let s = 12; s < w.length - 12; s += 0.25) {
    w.pathAt(s, o); const a = Math.floor(o.x / w.NS), b = Math.floor(o.z / w.NS);
    if (tx !== undefined && (a !== tx || b !== tz)) { n++; const j = Math.abs(H(s + 1.2) - H(s - 1.2) - (H(s + 9) - H(s - 9)) / 18 * 2.4); most = Math.max(most, j); if (j > 0.1) over++; }
    tx = a; tz = b;
  }
  check(over <= n * 0.1, `${id}: jolts over 10 cm at ${over} of ${n} tile edges, the most ${(most * 100).toFixed(0)} cm`);
  for (const [rig, grip] of RUNS[id] || []) {
    const v = makeRig(w, rig, [], 0), N = w.px.length, st = w.meta.pathStep, sp = new Float32Array(N).fill(40), to = Math.min(3500, w.length - 30);
    for (let i = 3; i < N - 3; i++) {
      const ux = w.px[i] - w.px[i - 3], uz = w.pz[i] - w.pz[i - 3], vx = w.px[i + 3] - w.px[i], vz = w.pz[i + 3] - w.pz[i];
      const k = Math.abs(ux * vz - uz * vx) * 2 / (Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(ux + vx, uz + vz) + 1e-6); sp[i] = Math.min(40, Math.sqrt(grip / Math.max(k, 1e-4)));
    }
    for (let i = N - 2; i >= 0; i--) sp[i] = Math.min(sp[i], Math.sqrt(sp[i + 1] ** 2 + 8 * st));
    let i = 0, t = 0, s = 0, light = 0, off = 0, steps = 0;
    while (s < to && t < 400) {
      i = w.nearestOnPath(v.p[0], v.p[2], i, 60); s = w.ns; if (w.nd > w.halfAt(i)) off++;
      w.pathAt(s + 5 + Math.abs(v.fwdSpeed) * 0.45, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
      const want = sp[Math.min(N - 1, i + 2)], fast = v.fwdSpeed > want + 0.6;
      v.step(1 / 60, { drive: fast ? 0 : Math.max(0, Math.min(1, (want - v.fwdSpeed) * 0.5)), brake: fast ? Math.min(1, (v.fwdSpeed - want) * 0.5) : 0, steer: Math.max(-1, Math.min(1, e * 2.4)), reverse: false, handbrake: false });
      t += 1 / 60; steps++; if (v.wheels.filter(q => q.N < 50).length > 1) light++;
    }
    check(s >= to && off === 0 && light / steps < 0.004, `${id}: ${rig} at ${(grip / 9.81).toFixed(1)} g in the bends, ${(s / t * 2.237).toFixed(0)} mph on average, two tyres light ${(light / steps * 100).toFixed(1)}% of the way, ${(off / steps * 100).toFixed(1)}% off the road`);
  }
}
console.log(bad ? bad + " failed." : "Smooth road check passed."); process.exit(bad ? 1 : 0);
