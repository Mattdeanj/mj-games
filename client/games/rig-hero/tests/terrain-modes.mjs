// node tests/terrain-modes.mjs : full throttle through every stretch of mud, sand and snow on a few real trails, aired
// down in 4 low with both lockers in, on Auto and in the terrain mode made for the ground. The right mode must get
// through at least as many as Auto on each kind, and more in all; and it must change nothing on hard ground.
import { loadWorld, makeRig } from "./harness.mjs";
import { SURFACES, MODES, SAND, MUD, SNOW } from "../js/surfaces.js";
const RIGS = (process.argv[2] || "jeep-wrangler-jl,ford-bronco,suzuki-jimny").split(","), TRAILS = (process.argv[3] || "t9,t10,t21,t25").split(",");
const KINDS = ["M", "S", "N"], modeFor = k => MODES.find(m => m.matches.indexOf(k) >= 0).id, res = {};
let bad = 0; const check = (name, ok, note) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + name + " · " + note); };

function drive(w, rig, from, to, mode) {
  w.restore(); const v = makeRig(w, rig, ["air-lockers"], 0), o = {};
  w.pathAt(from, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); v.setTC("4L"); v.rearLock = v.frontLock = true; v.pressure = 1; v.mode = mode;
  let i = Math.round(from / w.meta.pathStep), dug = 0;
  for (let t = 0; t < 60; t += 1 / 60) {
    i = w.nearestOnPath(v.p[0], v.p[2], i, 60); const s = w.ns; if (s > to) return { through: true, t, dug };
    w.pathAt(s + 4, o); let e = Math.atan2(o.x - v.p[0], -(o.z - v.p[2])) - v.heading(); e = Math.atan2(Math.sin(e), Math.cos(e));
    v.step(1 / 60, { drive: v.fwdSpeed > 3 ? 0 : 1, brake: 0, steer: Math.max(-1, Math.min(1, e * 2.2)), reverse: false, handbrake: false });
    for (const wh of v.wheels) dug = Math.max(dug, wh.sink + wh.rut);
  }
  return { through: false, t: 60, dug };
}
for (const id of TRAILS) {
  const w = await loadWorld(id);
  for (const z of w.meta.zones) {
    if (KINDS.indexOf(z.kind) < 0 || z.s0 < 8 || z.s1 > w.length - 20) continue;
    for (const rig of RIGS) for (const mode of ["auto", modeFor(z.kind)]) {
      const r = drive(w, rig, z.s0 - 4, z.s1 + 4, mode), k = res[z.kind] || (res[z.kind] = { n: 0, auto: 0, mode: 0 });
      if (mode === "auto") k.n++; if (r.through) k[mode === "auto" ? "auto" : "mode"]++;
    }
  }
}
let a = 0, m = 0, n = 0;
for (const k of Object.keys(res)) { const r = res[k]; a += r.auto; m += r.mode; n += r.n; check(`full throttle through ${SURFACES.find(s => s.terrain === k).name.toLowerCase()}`, r.mode >= r.auto && r.mode >= r.n * 0.85, `${modeFor(k)} mode ${r.mode} of ${r.n}, Auto ${r.auto}`); }
check("the right mode gets a rig through more of it", m > a, `${m} of ${n}, Auto ${a}`);
{ // hard ground: the soft-ground modes leave a rig exactly as Auto does, but for how an open axle shares its drive
  const w = await loadWorld("k3"), run = mode => { w.restore(); const v = makeRig(w, "jeep-wrangler-jl", ["air-lockers"], 0); v.setTC("4L"); v.rearLock = v.frontLock = true; v.mode = mode; for (let i = 0; i < 240; i++) v.step(1 / 60, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false }); return v.fwdSpeed; };
  const base = run("auto"), out = ["mud", "sand", "slippery"].map(run); check("no change on hard ground", out.every(x => Math.abs(x - base) < 0.01), `${base.toFixed(2)} m/s after 4 s, ${out.map(x => x.toFixed(2)).join(", ")}`); }
{ // steering without the gas: on flat snow, sand and mud a coasting or braking rig turns nearly as far as one held at speed, and the handbrake brings the tail round
  const w = await loadWorld("p1"), V = 35 * 0.447, flat = surf => Object.assign(Object.create(w), { height: () => 0, normal: (x, z, o) => { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface: () => surf, waterDepth: () => 0, feats: [], rocks: [], hasRocks: false });
  const turn = (surf, rig, how) => {
    w.restore(); const v = makeRig(flat(surf), rig, [], 0); v.place(0, 0, 0); v.setTC("4H"); v.pressure = 0; v.v[2] = -V; for (const wh of v.wheels) wh.w = V / v.r;
    const step = (n, k) => { for (let i = 0; i < n; i++) v.step(1 / 60, { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...k() }); };
    step(18, () => ({ drive: 0.4 })); const h0 = v.heading(); let slide = 0;
    step(90, () => { const p = Math.atan2(v.v[0], -v.v[2]) - v.heading(); if (Math.hypot(v.v[0], v.v[2]) > 2) slide = Math.max(slide, Math.abs(Math.atan2(Math.sin(p), Math.cos(p))) * 57.3);
      return how === "gas" ? { steer: 0.6, drive: Math.max(0, Math.min(1, (V - v.fwdSpeed) * 0.8)) } : how === "brake" ? { steer: 0.6, brake: 0.5 } : how === "hand" ? { steer: 1, handbrake: true } : { steer: 0.6 }; });
    const d = v.heading() - h0; return how === "hand" ? slide : Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3; };
  for (const [name, surf] of [["snow", SNOW], ["sand", SAND], ["mud", MUD]]) {
    const rows = [...RIGS, "gmc-hummer-ev"].map(r => ["gas", "coast", "brake", "hand"].map(h => turn(surf, r, h)));
    check("steers off the gas in " + name, rows.every(r => r[1] > r[0] * 0.85 && r[2] > r[0] * 0.85), rows.map(r => r.slice(0, 3).map(x => x.toFixed(0)).join("/")).join(", ") + " degrees on the gas/coasting/braking");
    check("the handbrake slides the tail in " + name, rows.every(r => r[3] > 15), rows.map(r => r[3].toFixed(0)).join(", ") + " degrees"); } }
if (bad) { console.log(bad + " check(s) failed"); process.exit(1); }
console.log("Terrain mode checks passed.");
