// node tests/shelves.mjs : shelf roads (meta.shelf, js/world.js `_shelfTile`) are wide enough for a rig, the line's own rise and fall
// is the surveyed one, and named obstacles and the ground a few metres off are not touched.
import fs from "node:fs";
import path from "node:path";
import { ROOT, makeRig, Autopilot } from "./harness.mjs";
import { World } from "../js/world.js";
let bad = 0;
for (const id of fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f))) {
  const dir = path.join(ROOT, "data", id), meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")); if (!meta.shelf) continue;
  const make = async m => { const w = new World(m, async f => fs.readFileSync(path.join(dir, f))); await w.init(); await w.loadAll(); return w; };
  const w = await make(meta), raw = await make({ ...meta, shelf: undefined }), o = {}; let n = 0, was = 0, now = 0, line = 0, far = 0, ob = 0;
  const level = (g, x, z, hx, hz) => { const y = g.ground(x, z); return [-1.3, 1.3].every(q => Math.abs(g.ground(x - hz * q, z + hx * q) - y) < 0.35); };      // under both tyres of the widest truck
  for (const q of meta.shelf) for (let i = q[0] + 3; i < q[0] + q.length - 4; i++) {
    w.pathAt(w.ps[i], o); n++; was += level(raw, o.x, o.z, o.hx, o.hz); now += level(w, o.x, o.z, o.hx, o.hz);
    line = Math.max(line, Math.abs(w.ground(o.x, o.z) - raw.ground(o.x, o.z)));
  }
  for (const b of w.obstacles) for (let s = b.s0 - 10; s < b.s1 + 10; s += 2) { w.pathAt(Math.max(0, Math.min(w.length, s)), o); for (const q of [-1.5, 0, 1.5]) ob = Math.max(ob, Math.abs(w.ground(o.x - o.hz * q, o.z + o.hx * q) - raw.ground(o.x - o.hz * q, o.z + o.hx * q))); }
  for (const t of w.near.values()) { const r = raw.near.get((t.tx + 32768) * 65536 + t.tz + 32768); for (let k = 0; k < t.h.length; k += 7) if (t.h[k] !== r.h[k]) { const x = t.tx * w.NS + k % w.NN, z = t.tz * w.NS + Math.floor(k / w.NN); w.nearestOnPath(x, z, -1, 200); far = Math.max(far, w.nd); } }
  const ok = now >= 0.95 * n && line < 0.35 && far < 8 && ob < 0.01; if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${id.padEnd(4)} level under a wide truck at ${(now / n * 100).toFixed(0)}% of ${n} points (surveyed ${(was / n * 100).toFixed(0)}%) · the line moved ${line.toFixed(2)} m at most, nothing past ${far.toFixed(1)} m, obstacles ${ob.toFixed(3)} m`);
}
// The places eased by hand (meta.ease, tools/rig-hero/ease.mjs): level across, and an aired-down rig drives over each without help. Obstacles untouched.
for (const id of fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f))) {
  const dir = path.join(ROOT, "data", id), meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")); if (!meta.ease) continue;
  const make = async m => { const w = new World(m, async f => fs.readFileSync(path.join(dir, f))); await w.init(); await w.loadAll(); return w; };
  const w = await make(meta), raw = await make({ ...meta, ease: undefined }), o = {}; let ob = 0;
  for (const b of w.obstacles) for (let s = b.s0 - 10; s < b.s1 + 10; s += 2) { w.pathAt(Math.max(0, Math.min(w.length, s)), o); ob = Math.max(ob, Math.abs(w.ground(o.x, o.z) - raw.ground(o.x, o.z))); }
  for (const q of meta.ease) {
    let lean = 0; for (let i = q[0] + 3; i < q[0] + q.length - 4; i++) { w.pathAt(w.ps[i], o); lean = Math.max(lean, Math.abs(Math.atan2(w.ground(o.x - o.hz * 0.8, o.z + o.hx * 0.8) - w.ground(o.x + o.hz * 0.8, o.z - o.hx * 0.8), 1.6)) * 57.3); }
    const past = []; for (const rig of ["willys-mb", "suzuki-jimny", "gmc-hummer-ev"]) {
      w.restore(); const from = w.ps[q[0]] - 12, end = w.ps[q[0] + q.length - 2], v = makeRig(w, rig, ["air-lockers"], from), ap = new Autopilot(w, v); ap.i = Math.round(from / meta.pathStep); v.pressure = 2;
      for (let t = 0; t < 45 && v.upY > 0.35; t += 1 / 60) { const inp = ap.input(1 / 60); v.step(1 / 60, inp); if (inp.s > end) { past.push(rig); break; } }
    }
    const ok = lean < 14 && past.length === 3 && ob < 0.01; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id.padEnd(4)} eased at ${w.ps[q[0]].toFixed(0)} m: leans ${lean.toFixed(0)} degrees at most, ${past.length} of 3 rigs drive over it, obstacles ${ob.toFixed(3)} m`);
  }
}
if (bad) process.exit(1);
console.log("Shelf road check passed.");
