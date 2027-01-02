// node tests/city-race.mjs [cities] : a race against the computer in the two cities, with their real walls and traffic and no screen. Three
// rivals run the first 1.5 km; the cars live round the one in front, as they do round you. Counts seconds spent inside a car or a wall, and
// how hard they run into things.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld } from "./harness.mjs";
// the city paints a few signs on a canvas: nothing here looks at them
const paint = new Proxy({}, { set: () => true, get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray(4 * (c || a) * (d || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { fonts: { load: async () => [], check: () => true }, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint, append() {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {} }) };
globalThis.window = globalThis; globalThis.location ||= { search: "", href: "http://localhost/" }; globalThis.matchMedia ||= () => ({ matches: false });
globalThis.location = { search: "" }; globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false }));
const THREE = await import("../vendor/three.module.min.js"), { City } = await import("../js/city.js"), { Racer, shove, gridSlot } = await import("../js/race-core.js"), { RIG } = await import("../js/rigs.js");
const DT = 1 / 60, MPH = 0.447;
export async function cityRace(id, level, rigs, dist = 1500) {
  const w = await loadWorld(id); w.restore(); const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), city = new City(new THREE.Scene(), w, data, "low", null), T = city.traffic;
  const all = [], cars = rigs.map((q, k) => new Racer(w, RIG[q], [], level, { finish: dist, seed: k + 1, line: city.raceLine(), others: () => all.concat(T.along(w)) })); all.push(...cars);
  cars.forEach((r, k) => { const q = gridSlot(k, rigs.length); r.stand(q.s, q.lat); });
  const g = { world: w, scene: new THREE.Scene(), veh: cars[0].veh, rig: cars[0].rig, gear: new Set(), s: 0, pi: 0, done: false, race: { cars, _mine: () => true }, city }, st = { inside: 0, hits: [], resets: 0, time: 0, t: 0 };
  for (; st.t < 420 && !cars.every(r => r.done); st.t += DT) {
    const lead = cars.filter(r => !r.done).sort((a, b) => b.s - a.s)[0] || cars[0]; g.veh = lead.veh; g.rig = lead.rig; g.s = lead.s;
    shove(cars.map(r => r.veh)); for (const r of cars) if (r.step(DT, st.t)) st.resets++;
    const was = cars.map(r => Math.hypot(r.veh.v[0], r.veh.v[2])); city.step(g, DT); city.solid(g);
    cars.forEach((r, k) => {
      const v = r.veh, lost = was[k] - Math.hypot(v.v[0], v.v[2]); const touch = r._x !== undefined && lost > 0.02 && !r.done, now = Math.hypot(v.v[0], v.v[2]);
      // one knock: from the first touch, the most speed gone within a second of it (a wall that drags a rig to a stop counts as much as one that stops it)
      if (r._k) { r._k.low = Math.min(r._k.low, now); if ((r._k.t += DT) > 1) { if (r._k.from - r._k.low > 1) st.hits.push((r._k.from - r._k.low) / MPH); r._k = null; } } else if (touch) r._k = { from: was[k], low: now, t: 0 }; r._x = 1; v.events.length = 0; if (r.done) return;
      if (T.cars.some(c => c.on && [-1.3, 0, 1.3].some(a => [-0.35, 0, 0.35].some(b => Math.hypot(c.x + c.tx * a - v.p[0] + v.m[6] * v.L * b, c.z + c.tz * a - v.p[2] + v.m[8] * v.L * b) < 1.5)))) st.inside += DT;
    });
  }
  st.times = cars.map(r => r.done ? r.time : 999); st.hits.sort((a, b) => b - a); return st;
}
// One rival alone, no traffic, the whole route: whatever it runs into is its own line's fault. Seconds against a wall, knocks over 10 mph, resets.
export async function cityAlone(id, level, rig) {
  const w = await loadWorld(id); w.restore(); const city = new City(new THREE.Scene(), w, JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), "low", null), st = { rub: 0, big: 0, resets: 0 };
  const r = new Racer(w, RIG[rig], [], level, { finish: w.length - 40, seed: 1, line: city.raceLine(), others: () => [] }), v = r.veh; r.stand(10, 0); for (const c of city.traffic.cars) c.on = false;
  let t = 0, k = null; for (; t < 900 && !r.done; t += DT) {
    city.t += DT; if (r.step(DT, t)) st.resets++; const was = Math.hypot(v.v[0], v.v[2]), x = v.p[0], z = v.p[2]; city.collide(v, r.rig.w * 0.55); const now = Math.hypot(v.v[0], v.v[2]), hit = Math.hypot(v.p[0] - x, v.p[2] - z) > 1e-4; v.events.length = 0;
    if (hit) st.rub += DT; if (k) { k.low = Math.min(k.low, now); if ((k.t += DT) > 1) { if (k.from - k.low > 10 * MPH) st.big++; k = null; } } else if (hit) k = { from: was, low: now, t: 0 };
  }
  st.time = r.done ? t : 999; return st;
}
// A rig beside the route, 0.3 m or more clear of every wall, post and parked car: nothing may push it. (A wall's far face used to.) Returns [places tried, places pushed].
export async function cityClear(id) {
  const w = await loadWorld(id), city = new City(new THREE.Scene(), w, JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), "low", null), v = new Racer(w, RIG["jeep-wrangler-jl"], [], "easy").veh, W = v.rig.w * 0.55, o = {}; let n = 0, bad = 0;
  for (const c of city.traffic.cars) c.on = false;
  const gap = (x, z) => { let b = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = city.grid.get((Math.floor(x / 16) + i + 32768) * 65536 + Math.floor(z / 16) + j + 32768); if (!c) continue; const g = c.seg, D = c.dot;
    for (let q = 0; q < g.length; q += 7) { const dx = g[q + 2] - g[q], dz = g[q + 3] - g[q + 1], t = Math.max(0, Math.min(1, ((x - g[q]) * dx + (z - g[q + 1]) * dz) / (dx * dx + dz * dz))); b = Math.min(b, Math.hypot(x - g[q] - dx * t, z - g[q + 1] - dz * t)); }
    for (let q = 0; q < D.length; q += 4) b = Math.min(b, Math.hypot(D[q] - x, D[q + 1] - z) - D[q + 2]); } return b; };
  for (let s = 2; s < w.length - 4; s += 2) for (let q = -5; q <= 5; q++) {
    w.pathAt(s, o); const x = o.x - o.hz * q, z = o.z + o.hx * q, y = w.height(x, z), a = -Math.atan2(o.hx, -o.hz) / 2; if (city.sight(o.x, o.z, x, z, y) < 1 || [-0.5, 0, 0.5].some(k => gap(x + o.hx * v.L * k, z + o.hz * v.L * k) < W + 0.3)) continue;
    n++; v.p[0] = x; v.p[1] = y + v.cgH; v.p[2] = z; v.q[0] = v.q[2] = 0; v.q[1] = Math.sin(a); v.q[3] = Math.cos(a); v._basis(); city.collide(v, W); if (Math.hypot(v.p[0] - x, v.p[2] - z) > 0.05) bad++;
  }
  return [n, bad];
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  // (the limits are for knocks measured over a second, run 46: by that measure the code before it scored up to 1, 6 and 7)
  let bad = 0;
  for (const id of (process.argv[2] || "k20,k21").split(",")) for (const level of ["easy", "medium", "hard"]) {
    const r = await cityRace(id, level, ["jeep-wrangler-jl", "ford-bronco", "toyota-supra-mk4"]), big = r.hits.filter(h => h > 10).length, ok = r.inside < 1 && big <= { easy: 2, medium: 6, hard: 12 }[level] && r.resets <= 1 && Math.max(...r.times) < 400; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id} ${level}: inside a city car ${r.inside.toFixed(1)} s, ran into something ${r.hits.length} times (${big} over 10 mph, worst ${(r.hits[0] || 0).toFixed(0)}), set back ${r.resets} times, 1.5 km in ${r.times.map(t => t.toFixed(0)).join(", ")} s`);
  }
  for (const [id, rig] of [["k20", "jeep-wrangler-jl"], ["k22", "jeep-wrangler-jl"], ["k22", "toyota-supra-mk4"], ["k21", "jeep-wrangler-jl"], ["k21", "toyota-supra-mk4"], ["k21", "unimog"]]) {
    if (process.argv[2] && !process.argv[2].includes(id)) continue; const r = await cityAlone(id, "hard", rig), ok = r.time < 700 && r.big <= 1 && r.resets === 0 && r.rub < 20; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id} the whole route alone, ${rig}: ${r.time.toFixed(0)} s, against a wall ${r.rub.toFixed(1)} s, knocks over 10 mph ${r.big}, set back ${r.resets} times`);
  }
  for (const id of (process.argv[2] || "k20,k21").split(",")) { const [n, k] = await cityClear(id); if (k || n < 1000) bad++; console.log(`${k || n < 1000 ? "FAIL" : "ok  "} ${id} clear of the walls, nothing pushes: ${k} of ${n} places do`); }
  if (bad) process.exit(1); console.log("City race check passed.");
}
