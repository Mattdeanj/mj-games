// node tests/brake-line.mjs [trails] [rigs] : is the braking line on a paved road (js/brake-line.js) worth following?
// A driver with a person's hands: sees 0.22 s late, takes 0.2 s from centre to full lock, gas on or off, and slows only for a red line.
// It has to keep every rig on the road, and not by crawling. Ends "Braking line check passed."
import { loadWorld, makeRig } from "./harness.mjs";
import { BrakeLine, POINTS } from "../js/brake-line.js";
const trails = (process.argv[2] || "k7,k6,k1,k5").split(","), rigs = (process.argv[3] || "jeep-wrangler-jl,ford-f150-raptor-r,unimog,porsche-gt3-rs").split(",");
const DT = 1 / 60, MPH = 0.44704; let bad = 0;
const check = (ok, t) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + t); };
const least = { k7: [34, 27], k6: [36, 27], k1: [45, 36], k5: [32, 25] };      // mph on average: a rig, and the Unimog
for (const id of trails) {
  const w = await loadWorld(id), top = 40;
  for (const rig of rigs) {
    const v = makeRig(w, rig, [], 20), B = new BrakeLine(w), o = {}, late = []; let i = w.nearestOnPath(v.p[0], v.p[2], -1, 200), s = w.ns, s0 = s, read = -99, t = 0, st = 0, gas = 0, off = 0, was = 0, rolled = 0, red = 0;
    for (; t < 150 && s < w.length - 80; t += DT) {
      i = w.stayOnPath(v.p[0], v.p[2], i, 60); s = w.ns; const off1 = w.nd, sp = Math.max(0, v.fwdSpeed), h = v.heading();
      if (Math.abs(s - read) > 1.5) { B.read(v, s); read = s; }
      const hot = B.now(sp, s - read); if (hot > 0.5) red += DT;
      w.pathAt(s + 3 + sp * 0.75, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - h; e = Math.atan2(Math.sin(e), Math.cos(e));
      late.push([e, hot]); const [e1, h1] = late.length > 13 ? late.shift() : late[0];
      const want = Math.max(-1, Math.min(1, Math.max(Math.abs(e1) * 1.6, 2 * sp * sp * Math.abs(Math.sin(e1)) / (3 + sp * 0.75) / 7) * Math.sign(e1))); st += Math.max(-5 * DT, Math.min(5 * DT, want - st));
      gas = h1 > 0.05 || sp > top ? 0 : 1;
      v.step(DT, { drive: gas, brake: h1 > 0.5 ? Math.min(1, 0.35 + h1 * 0.65) : 0, steer: st, reverse: false, handbrake: false });
      const out = off1 > w.halfAt(Math.min(w.px.length - 1, i)) + 4; if (out && !was) off++; was = out; if (v.upY < 0.5) { rolled++; break; }
    }
    const mph = (s - s0) / t / MPH, need = (least[id] || [25, 20])[rig === "unimog" ? 1 : 0];
    check(!off && !rolled && mph >= need, `${id} ${rig.padEnd(18)} ${mph.toFixed(0)} mph on average (${need} at least), off the road ${off} times${rolled ? ", rolled over" : ""}, line red ${(red / t * 100).toFixed(0)}% of the time`);
  }
  // it reads both ways along the road, and a wet road is slower
  const v = makeRig(w, rigs[0], [], 600), B = new BrakeLine(w), sum = q => { let t = 0; for (let k = 0; k < POINTS; k++) t += Math.min(60, q.v[k]); return t / POINTS; };
  for (let k = 0; k < 60; k++) v.step(DT, { drive: 0, brake: 1, steer: 0 }); w.nearestOnPath(v.p[0], v.p[2], -1, 200); const s = w.ns, dry = sum(B.read(v, s)); check(B.dir === 1 && B.s[5] > s, `${id} reads ahead`);
  v.rain = true; for (let k = 0; k < 60; k++) v.step(DT, { drive: 0, brake: 1, steer: 0 }); const wet = sum(new BrakeLine(w).read(v, s)); check(wet <= dry, `${id} in the rain: ${(wet / MPH).toFixed(0)} mph, dry ${(dry / MPH).toFixed(0)}`);
  const o = {}; w.pathAt(s, o); v.place(o.x, o.z, Math.atan2(-o.hx, o.hz)); B.read(v, s); check(B.dir === -1 && B.s[5] < s, `${id} turned round, it reads the road the other way`);
}
console.log(bad ? `\n${bad} failed.` : "\nBraking line check passed."); process.exit(bad ? 1 : 0);
