// node tests/guide-line.mjs [trails] : is the line to follow (js/guide-line.js) laid where it should be?
// Every row on the ground on the trail's own line, in order from the rig on, wherever the rig is put and whichever way it drives. Ends "Guide line check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { GuideLine } from "../js/guide-line.js";
let bad = 0; const check = (ok, t) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + t); };
for (const id of (process.argv[2] || "t10,t34,k7,k5,k11,k12").split(",")) {
  const w = await loadWorld(id), G = new GuideLine(w), K = G.look, L = w.lapL, N = K.rows, lift = 0.05 + (w.trackLift || 0), o = {}, on = s => G.loop ? (s % L + L) % L : s;
  const v = makeRig(w, "jeep-wrangler-jl", [], 20), forward = v.heading();
  const wrong = (s, dir) => {      // how many rows are not where they should be
    let n = 0; const at = [...G.at].sort((a, b) => dir * (a - b)), first = dir * (at[0] * K.step - s); if (first > 0.01 || first < -K.step) n++;
    for (let i = 1; i < N; i++) if (at[i] - at[i - 1] !== dir) n++;
    for (let r = 0; r < N; r++) { const p = G.pos, a = r * 9 + 3; w.pathAt(on(G.at[r] * K.step), o); if (Math.hypot(p[a] - o.x, p[a + 2] - o.z) > 0.01 || Math.abs(p[a + 1] - w.height(o.x, o.z) - lift) > 0.01 || Math.abs(G.along[r * 3 + 1] - G.at[r] * K.step) > 0.01) n++; }
    return n;
  };
  let n = 0; const drive = (from, to, by) => { for (let s = from; by > 0 ? s < to : s > to; s += by) { G.update(s, true, null); n += wrong(s, 1); } };
  drive(20, 260, 7.3); drive(260, 90, -5.1); for (const s of [L - 6, 3, L / 2]) { G.update(s, true, null); n += wrong(s, 1); }
  check(n === 0, `${id}: driven on, backed up and set down elsewhere, ${n} rows out of place`);
  { const s = L * 0.3, near = w.near; w.near = new Map(); w._lk = null; G.update(s, true, null); w.near = near; w._lk = null; G.update(s, true, null); check(wrong(s, 1) === 0, `${id}: laid before its ground had come down, it is laid again when it has`); }
  check(!(K.far > (N - 2) * K.step), `${id}: the line has faded out before its last row`);
  if (!w.meta.paved) continue;
  const pace = (s, mps, dir) => { w.pathAt(s, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz) + (dir < 0 ? Math.PI : 0)); v._basis(); Object.defineProperty(v, "fwdSpeed", { value: mps, configurable: true, writable: true }); G.update(s, true, v); };
  const hot = () => Math.max(...G.heat), mid = L * 0.4;
  pace(mid, 3, 1); check(hot() === 0 && wrong(mid, 1) === 0, `${id}: all green at a walk`);
  let top = 0; for (let k = 1; k < 10; k++) { pace(L * k / 10, 70, 1); top = Math.max(top, hot()); } check(top === 1, `${id}: red for the bends at 157 mph`);
  pace(mid, 30, -1); check(G.u.uDir.value === -1 && wrong(mid, -1) === 0, `${id}: turned round, it points back the way the rig is going`);
  G.update(mid, true, null); check(hot() === 0 && G.u.uPlain.value === 1 && wrong(mid, 1) === 0, `${id}: the setting off, it is the plain line`);
}
console.log(bad ? bad + " failed" : "Guide line check passed."); process.exit(bad ? 1 : 0);
