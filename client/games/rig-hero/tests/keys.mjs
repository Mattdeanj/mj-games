// node tests/keys.mjs : a made-up driver on the arrow keys, two of them in fact (one looks further ahead), with the wheel turning
// as it does now and as it did (0.4 s to full lock at any speed). They see 0.2 s late, press while the rig is not turning towards a
// point ahead of it as it should, and let go when it is. Counts leaving the road, spins and rolls. Prints "Keys check passed."
import { loadWorld, makeRig } from "./harness.mjs";
globalThis.addEventListener ||= () => {};
const { Input } = await import("../js/input.js");
const DT = 1 / 60, LATE = 12, was = st => (st === 0 ? 4 : 2.6);
let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
function drive(w, rig, old, ahead, secs) {
  w.restore(); const v = makeRig(w, rig, [], 20), I = new Input(), paved = !!w.meta.paved, o = {}, a = {}, b = {}, mu = paved ? 0.95 : 0.55, out = { bad: 0, off: 0 };
  if (old) I._keyRate = was;
  const lat = mu * 9.81 * 0.6 * Math.min(1, v.halfTrack / v.cgH * 0.62 / mu), top = paved ? 40 : 13, dead = paved ? 0.1 : 0.16, B = paved ? 9 : 4;
  let i = w.nearestOnPath(v.p[0], v.p[2], -1, 200), s = w.ns, s0 = s, gas = 0, key = 0, held = 0, yaw = 0, last = -9, still = 0, h0 = v.heading(), Q = [], t = 0;
  for (; t < secs && s < w.length - 80; t += DT) {
    i = w.stayOnPath(v.p[0], v.p[2], i, 60); s = w.ns; const sp = Math.max(0, v.fwdSpeed), D = 4 + sp * 0.8, h = v.heading(); w.pathAt(s + D, o);
    let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - h, r = h - h0; e = Math.atan2(Math.sin(e), Math.cos(e)); r = Math.atan2(Math.sin(r), Math.cos(r)) / DT; h0 = h; yaw += (r - yaw) * 0.2;
    let go = top; for (let d = 6; d < Math.max(20, sp * sp / 6 + 15); d += 6) { w.pathAt(s + d - B, a); w.pathAt(s + d + B, b); const k = Math.abs(Math.atan2(a.hx * b.hz - a.hz * b.hx, a.hx * b.hx + a.hz * b.hz)) / (2 * B); if (k > 0.002) go = Math.min(go, Math.sqrt(lat / k + 2 * (paved ? 4.5 : 2.5) * Math.max(0, d - 6))); }
    Q.push([2 * sp * Math.sin(e) / D - yaw * ahead, e, go]); const [m, e1, g] = Q.length > LATE ? Q.shift() : Q[0], x = sp > 1.5 ? m : e1;
    held += DT; if (held > 0.07) { const to = key ? (x * key < dead * 0.1 ? 0 : key) : Math.abs(x) > dead ? Math.sign(x) : 0; if (to !== key) { key = to; held = 0; } }
    I.keys.clear(); if (key) I.keys.add(key > 0 ? "ArrowRight" : "ArrowLeft");
    if (gas ? sp > g + 0.8 : sp < g - 0.8) gas = 1 - gas; const brake = sp > g + 2 ? Math.min(1, (sp - g) * 0.35) : 0;
    v.step(DT, { drive: gas && !brake ? (paved ? 1 : 0.7) : 0, brake, steer: I.read(DT, v.fwdSpeed, true).steer, reverse: false, handbrake: false });
    const f = v.v[0] * Math.sin(h) - v.v[2] * Math.cos(h), q = v.v[0] * Math.cos(h) + v.v[2] * Math.sin(h), half = paved ? w.halfAt(Math.min(w.px.length - 1, i)) : 3;
    if (w.nd > half + 0.5) out.off += DT; still = sp < 0.4 ? still + DT : 0;
    if ((v.upY < 0.6 || w.nd > half + 4 || still > 5 || sp > 4 && Math.abs(Math.atan2(q, Math.abs(f))) > 0.44) && t - last > 5) { out.bad++; last = t; }
    if (v.upY < 0.3 || still > 6 || w.nd > 25) { w.pathAt(s + 15, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); i = w.nearestOnPath(o.x, o.z, -1, 200); I.steer = key = still = 0; Q = []; h0 = v.heading(); for (let n = 0; n < 30; n++) v.step(DT, { drive: 0, brake: 1, steer: 0 }); }
  }
  out.mph = (s - s0) / t / 0.447; return out;
}
// what the keys do to the wheel, by themselves
const hold = (sp, secs, from = 0, k = "ArrowRight") => { const I = new Input(); I.steer = from; if (k) I.keys.add(k); for (let t = 0; t < secs - 1e-6; t += DT) I.read(DT, sp, true); return I.steer; };
ok(hold(1, 0.4) > 0.99 && hold(0, 0.4) > 0.99, "at a walk full lock still takes 0.4 s");
ok(hold(25, 0.1) < 0.16 && hold(25, 1.5) > 0.99, "at speed a tap is a small correction, and holding the key still gets full lock");
ok(hold(25, 0.18, 1, "") < 0.02 && hold(25, 0.2, 1, "ArrowLeft") < 0, "and it comes back quickly");
const T = { was: { bad: 0, off: 0, mph: 0 }, now: { bad: 0, off: 0, mph: 0 } }; let n = 0;
for (const [id, rigs] of [["k6", ["jeep-wrangler-jl", "porsche-gt3-rs"]], ["k7", ["ford-bronco", "toyota-supra-mk4"]], ["t34", ["jeep-wrangler-jl", "ford-f150-raptor-r"]], ["t38", ["suzuki-jimny", "lexus-gx"]], ["t10", ["jeep-wrangler-jl"]]]) {
  const w = await loadWorld(id);
  for (const rig of rigs) for (const ahead of [0.4, 0.75]) { n++; for (const how of ["was", "now"]) { const r = drive(w, rig, how === "was", ahead, 22); for (const k in r) T[how][k] += r[k]; } }
}
for (const how of ["was", "now"]) console.log(`${how}: ${n} drives, off the road, spun or rolled ${T[how].bad} times, ${T[how].off.toFixed(0)} s off it, ${(T[how].mph / n).toFixed(1)} mph`);
ok(T.now.bad <= 4 && T.now.bad < T.was.bad / 2 && T.now.mph > T.was.mph, "the driver on the keys stays on the road better than before, and is no slower");
// the gas on a key: what it does by itself, then a driver holding a crawl by pressing it and letting go (0.2 s late), with the
// gas building as it does now and all there at once as it was
const press = (secs, set = {}, k = ["ArrowUp"]) => { const I = new Input(); Object.assign(I, set); for (const c of k) I.keys.add(c); let r; for (let t = 0; t < secs - 1e-6; t += DT) r = I.read(DT, set.sp || 0, true); return r.drive; };
ok(press(0.1) < 0.3 && press(0.8) < 0.65 && press(1.8) === 1, "off the pavement the gas key starts gently and still gives all of it, in 1.6 s");
ok(press(0.05, { paved: true }) === 1 && press(0.05, { flying: true }) === 1 && press(0.05, {}, ["ArrowUp", "Space"]) === 1, "on pavement, in the air and with the handbrake it is all there at once");
// pressed again in a paved bend it builds, a key already held down is left alone, and it is all there on a straight or without the aids
ok(press(0.05, { paved: true, bends: true }) === 1, "on a paved straight the gas key is all there at once with the aids On too");
{ const I = new Input(), go = (t, keys, sp = 15) => { I.keys.clear(); for (const k of keys) I.keys.add(k); let r; for (let q = 0; q < t; q += DT) r = I.read(DT, sp, true).drive; return r; };
  I.paved = I.bends = true; go(1, ["ArrowRight"]); const soft = go(0.1, ["ArrowRight", "ArrowUp"]), full = go(1, ["ArrowRight", "ArrowUp"]); go(1, []); go(0.2, ["ArrowUp"]); const held = go(1, ["ArrowRight", "ArrowUp"]);
  go(1, ["ArrowRight"]); I.bends = false; const off = go(0.05, ["ArrowRight", "ArrowUp"]);
  ok(soft < 0.35 && full === 1 && held === 1 && off === 1, "in a paved bend it starts gently when pressed again, is not taken back when held on, and is as before without the aids"); }
ok(press(1.8, {}, ["ArrowUp", "ShiftLeft"]) === 0.18 && press(0.1, { reverse: true }, ["ArrowDown"]) > -0.3 && press(1.8, { reverse: true }, ["ArrowDown"]) === -1, "Shift still creeps, and backing up builds the same way");
const C = { was: { spin: 0, over: 0, m: 0 }, now: { spin: 0, over: 0, m: 0 } };
for (const [id, rig] of [["t34", "jeep-wrangler-jl"], ["t10", "ford-bronco"], ["t22", "suzuki-jimny"]]) {
  const w = await loadWorld(id);
  for (const top of [2, 5]) for (const how of ["was", "now"]) {
    w.restore(); const v = makeRig(w, rig, [], 20), I = new Input(), o = {}, Q = [], S = C[how]; if (how === "was") I.paved = true;
    let i = w.nearestOnPath(v.p[0], v.p[2], -1, 200), st = 0, on = false; const s0 = w.ns;
    for (let t = 0; t < 40; t += DT) {
      i = w.stayOnPath(v.p[0], v.p[2], i, 60); const sp = Math.max(0, v.fwdSpeed); w.pathAt(w.ns + 4 + sp * 0.8, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e));
      Q.push(sp); const q = Q.length > LATE ? Q.shift() : Q[0], band = Math.max(0.3, top * 0.06); st += Math.max(-5 * DT, Math.min(5 * DT, Math.max(-1, Math.min(1, e * 1.8)) - st)); on = on ? q <= top + band : q < top - band;
      I.keys.clear(); if (on) I.keys.add("ArrowUp"); const brake = q > top * 1.25 + 0.6 ? 1 : 0; v.step(DT, { drive: brake ? 0 : I.read(DT, v.fwdSpeed, true).drive, brake, steer: st, reverse: false, handbrake: false });
      if (v.wheels.some(k => k.spin > 1.5)) S.spin += DT; S.over += Math.max(0, sp - top * 1.15) * DT;
    }
    S.m += w.ns - s0;
  }
}
for (const how of ["was", "now"]) console.log(`${how}: holding 4 and 11 mph with the gas key: wheels spinning ${C[how].spin.toFixed(0)} s, ${C[how].over.toFixed(0)} m run past the speed wanted, ${C[how].m.toFixed(0)} m driven`);
ok(C.now.spin < C.was.spin * 0.7 && C.now.over < C.was.over * 0.7 && C.now.m > C.was.m * 0.88, "a crawl on the gas key spins the wheels less and runs away less");
if (bad) { console.log(bad + " keys check(s) failed."); process.exit(1); } console.log("Keys check passed.");
