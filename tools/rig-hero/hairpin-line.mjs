// node tools/rig-hero/hairpin-line.mjs [trails] : the mapped line of a trail often cuts across the inside of a switchback, where
// the survey shows the level turning pad beside it. Within 18 m either side of each hairpin this moves the line's points to
// where a rig can go round: the widest arc over level ground. A bend is only changed if its tightest part opens up and the
// ground under the line is no more tilted. Everything given in metres along the line (obstacles, zones, signs, tile packs) is
// moved with it, finely, and
// `moved` on an obstacle says how far: the test driver reads the ground a metre at a time and must read it at the same places
// as when the obstacle was graded. Bends near a named obstacle are left alone. Run once after a bake, before shelves.mjs and
// obstacles-grade.mjs; `turned` in the trail file says it has been done. DRY=1 only reports.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
import { World } from "../../client/games/rig-hero/js/world.js";
import { hairpins } from "../../client/games/rig-hero/js/coach.js";
const ids = (process.argv[2] || fs.readdirSync(path.join(ROOT, "data")).filter(f => /^t\d+$/.test(f)).join()).split(",");
const REACH = 18, CLEAR = 12, WANT = 6, FAR = 7;      // m: how much of the line either side may move; kept off obstacles; the radius looked for; the furthest a point moves
let sum = 0;
for (const id of ids) {
  const file = path.join(ROOT, "data", id, "meta.json"), text = fs.readFileSync(file, "utf8"), meta = JSON.parse(text);
  if (meta.turned) { console.log(id, "done before"); continue; }
  delete meta.shelf;
  const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(ROOT, "data", id, f))); await w.init(); await w.loadAll();
  const ps0 = Float64Array.from(w.ps), n = w.px.length, X = Float64Array.from(w.px), Z = Float64Array.from(w.pz), g = (x, z) => w.ground(x, z), notes = [];
  // how good points a..b of the line are: how tight, how tilted across, how steep, and how even
  const score = (px, pz, a, b) => {
    let c = 0, tight = 0, tilt = 0;
    for (let i = a; i <= b; i++) {
      const ux = px[i] - px[i - 1], uz = pz[i] - pz[i - 1], vx = px[i + 1] - px[i], vz = pz[i + 1] - pz[i], u = Math.hypot(ux, uz) || 1e-3, v = Math.hypot(vx, vz) || 1e-3;
      const k = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) / ((u + v) / 2) * WANT; tight = Math.max(tight, k); c += Math.pow(Math.max(0, k - 0.6), 2) * 4;
      c += Math.pow((u - v) / 2, 2) * 2 + Math.pow(Math.max(0, Math.abs(u - 2) - 0.7), 2) * 6;
      const hx = (px[i + 1] - px[i - 1]) / (u + v), hz = (pz[i + 1] - pz[i - 1]) / (u + v), y = g(px[i], pz[i]);
      for (const q of [-1.6, -0.9, 0.9, 1.6]) { const d = Math.abs(g(px[i] - hz * q, pz[i] + hx * q) - y); tilt += d; c += d * d * 5 + Math.max(0, d - 0.35) * 3; }
      const grade = Math.abs(g(px[i + 1], pz[i + 1]) - y) / v; c += Math.pow(Math.max(0, grade - 0.25), 2) * 30;
    }
    return { c, tight, tilt: tilt / (b - a + 1) / 4 };
  };
  for (const h of hairpins(w)) {
    if (w.obstacles.some(o => h.s > o.s0 - REACH - CLEAR && h.s < o.s1 + REACH + CLEAR) || h.s < 40 || h.s > w.length - 40) continue;
    let a = 0; while (ps0[a] < h.s - REACH) a++; let b = a; while (ps0[b] < h.s + REACH) b++;
    const px = X.slice(), pz = Z.slice(), was = score(X, Z, a, b); let now = was;
    // each point in turn, and stretches of the line together, tried a little to every side, in smaller and smaller steps
    for (const step of [1.2, 0.8, 0.5, 0.3, 0.15]) for (let pass = 0; pass < 30; pass++) {
      let moved = false;
      for (const wide of [5, 3, 1.5, 0.3]) for (let i = a + 1; i < b; i++) for (let q = 0; q < 8; q++) {
        const dx = Math.cos(q * Math.PI / 4) * step, dz = Math.sin(q * Math.PI / 4) * step, keep = []; let ok = true;
        for (let j = a + 1; j < b; j++) { const f = Math.exp(-(((j - i) / wide) ** 2)) * Math.min(1, (j - a) / 3, (b - j) / 3); if (f < 0.02) continue; keep.push([j, px[j], pz[j]]); px[j] += dx * f; pz[j] += dz * f; if (Math.hypot(px[j] - X[j], pz[j] - Z[j]) > FAR) ok = false; }
        const t = ok ? score(px, pz, a, b) : null;
        if (t && t.c < now.c - 1e-3) { now = t; moved = true; } else for (const [j, x, z] of keep) { px[j] = x; pz[j] = z; }
      }
      if (!moved) break;
    }
    if (now.tight > was.tight * 0.85 || now.tilt > was.tilt * 1.05 + 0.02) continue;
    let far = 0; for (let j = a; j <= b; j++) { far = Math.max(far, Math.hypot(px[j] - X[j], pz[j] - Z[j])); X[j] = Math.round(px[j] * 10) / 10; Z[j] = Math.round(pz[j] * 10) / 10; }
    notes.push(h.s); console.log(`${id.padEnd(4)} ${String(Math.round(h.s)).padStart(6)} m: tightest radius ${(WANT / was.tight).toFixed(1)} -> ${(WANT / now.tight).toFixed(1)} m, tilt ${was.tilt.toFixed(2)} -> ${now.tilt.toFixed(2)}, moved ${far.toFixed(1)} m`);
  }
  if (!notes.length) continue;
  sum += notes.length;
  const ps1 = new Float32Array(n);      // added up in 32 bits, as World does: over 20 km that drifts 0.2 m from the exact sum
  for (let i = 1; i < n; i++) ps1[i] = ps1[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
  let k = 0; const at = s => { if (s <= 0) return s; if (s >= ps0[n - 1]) return s + ps1[n - 1] - ps0[n - 1]; k = 0; let hi = n - 1; while (hi - k > 1) { const m = (k + hi) >> 1; if (ps0[m] <= s) k = m; else hi = m; } return ps1[k] + (s - ps0[k]) / (ps0[k + 1] - ps0[k] || 1) * (ps1[k + 1] - ps1[k]); };
  const move = (o, keys) => { for (const q of keys) if (typeof o[q] === "number") o[q] = Math.round(at(o[q]) * 1e4) / 1e4; };
  for (const o of meta.obstacles || []) { const was = o.s0; move(o, ["s0", "s1"]); const d = o.s0 - was; if (Math.abs(d) > 1e-3) o.moved = Math.round(d * 1e4) / 1e4; } for (const o of meta.zones || []) move(o, ["s0", "s1"]); for (const o of meta.marks || []) move(o, ["s"]);
  for (const o of meta.near.packs) move(o, ["s0"]); for (const o of meta.stages || []) move(o, ["s", "s0", "s1"]);
  meta.length = Math.round(ps1[n - 1]); meta.path = Array.from(X, (x, i) => [Math.round(x * 10), Math.round(Z[i] * 10)]); meta.turned = notes.length;
  if (!process.env.DRY) fs.writeFileSync(file, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
}
console.log(sum + " hairpins opened up");
