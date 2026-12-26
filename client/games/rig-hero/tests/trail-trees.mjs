// node tests/trail-trees.mjs [trails] : the trees along a trail (js/scenery.js plants them, js/contact.js makes them solid).
// Checks: nothing solid grows within 2.5 m of the driven line of any trail or road, at any graphics quality, and a trunk
// stops a race rival as it stops you (its middle never gets inside the bark), whatever the frame rate.
import fs from "node:fs";
import { loadWorld, ROOT } from "./harness.mjs";
import { Forest } from "../js/scenery.js";
import { RIG } from "../js/rigs.js";
import { Racer } from "../js/race-core.js";

const NEAR = 2.5, all = fs.readdirSync(ROOT + "/data").filter(d => /^(t\d+|k[1-7]|p1)$/.test(d)), ids = process.argv[2] ? process.argv[2].split(",") : all;
let bad = 0; const check = (ok, m) => { if (!ok) bad++; console.log((ok ? "ok   " : "FAIL ") + m); };
for (const id of ids) {
  const w = await loadWorld(id); let least = Infinity, where = 0, n = 0;
  for (const q of [0.6, 0.9, 1.25]) {
    const f = new Forest({ add() {}, remove() {} }, w, q);
    for (const t of w.near.values()) {
      if (!f.line.size) break; let close = false;      // only the squares the line runs near
      for (let i = 0; i < w.px.length && !close; i++) close = w.px[i] > t.tx * w.NS - 8 && w.px[i] < (t.tx + 1) * w.NS + 8 && w.pz[i] > t.tz * w.NS - 8 && w.pz[i] < (t.tz + 1) * w.NS + 8;
      if (!close) continue;
      f.add(t); const a = w.trees.get(t); n += a.length / 4;
      for (let i = 0; i < a.length; i += 4) { w.nearestOnPath(a[i], a[i + 1]); const d = w.nd - a[i + 2]; if (d < least) { least = d; where = w.ns; } }
      f.remove(t);
    }
    f.dispose();
  }
  check(least >= NEAR, `${id.padEnd(4)} nearest of ${n} trees to the line: ${isFinite(least) ? least.toFixed(1) + " m, at " + where.toFixed(0) + " m" : "none"}`);
}
{
  const w = await loadWorld("t38"), o = {}; w.pathAt(60, o); const T = [o.x, o.z, 0.25, 1e4]; w.trees = new Map();
  for (const t of w.near.values()) if (Math.floor(o.x / w.NS) === t.tx && Math.floor(o.z / w.NS) === t.tz) w.trees.set(t, T);
  const r = new Racer(w, RIG["jeep-wrangler-jl"], [], "hard", {}); r.stand(20, 0); let least = Infinity, met = false;
  for (let t = 0; t < 14; t += 1 / 60) { r.step(1 / 60, t); const v = r.veh, d = Math.hypot(v.p[0] - T[0], v.p[2] - T[1]); least = Math.min(least, d); met = met || d < v.L / 2 + 0.6; }
  check(w.trees.size === 1 && met && least > 0.9, `a rival driven at a trunk is stopped by it: its middle came no nearer than ${least.toFixed(1)} m`);
}
if (bad) process.exit(1);
console.log("Trail trees check passed.");
