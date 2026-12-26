// node tests/city-race.mjs [cities] : a race against the computer in the two cities, with their real walls and traffic and no screen. Three
// rivals run the first 1.5 km; the cars live round the one in front, as they do round you. Counts seconds spent inside a car or a wall, and
// how hard they run into things.
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld } from "./harness.mjs";
// the city paints a few signs on a canvas: nothing here looks at them
const paint = new Proxy({}, { set: () => true, get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray(4 * (c || a) * (d || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint, append() {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {} }) };
globalThis.window = globalThis;
const THREE = await import("../vendor/three.module.min.js"), { City } = await import("../js/city.js"), { Racer, shove, gridSlot } = await import("../js/race-core.js"), { RIG } = await import("../js/rigs.js");
const DT = 1 / 60, MPH = 0.447;
export async function cityRace(id, level, rigs, dist = 1500) {
  const w = await loadWorld(id); w.restore(); const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), city = new City(new THREE.Scene(), w, data, "low", null), T = city.traffic;
  const all = [], cars = rigs.map((q, k) => new Racer(w, RIG[q], [], level, { finish: dist, seed: k + 1, room: s => city.room(s), others: () => all.concat(T.along(w)) })); all.push(...cars);
  cars.forEach((r, k) => { const q = gridSlot(k, rigs.length); r.stand(q.s, q.lat); });
  const g = { world: w, veh: cars[0].veh, rig: cars[0].rig, gear: new Set(), s: 0, pi: 0, done: false, race: { cars }, city }, st = { inside: 0, hits: [], resets: 0, time: 0, t: 0 };
  for (; st.t < 420 && !cars.every(r => r.done); st.t += DT) {
    const lead = cars.filter(r => !r.done).sort((a, b) => b.s - a.s)[0] || cars[0]; g.veh = lead.veh; g.rig = lead.rig; g.s = lead.s;
    shove(cars.map(r => r.veh)); for (const r of cars) if (r.step(DT, st.t)) st.resets++;
    const was = cars.map(r => Math.hypot(r.veh.v[0], r.veh.v[2])); city.step(g, DT);
    cars.forEach((r, k) => {
      const v = r.veh, lost = was[k] - Math.hypot(v.v[0], v.v[2]); const touch = r._x !== undefined && lost > 0.02 && !r.done, now = Math.hypot(v.v[0], v.v[2]);
      // one knock: from the first touch, the most speed gone within a second of it (a wall that drags a rig to a stop counts as much as one that stops it)
      if (r._k) { r._k.low = Math.min(r._k.low, now); if ((r._k.t += DT) > 1) { if (r._k.from - r._k.low > 1) st.hits.push((r._k.from - r._k.low) / MPH); r._k = null; } } else if (touch) r._k = { from: was[k], low: now, t: 0 }; r._x = 1; v.events.length = 0; if (r.done) return;
      if (T.cars.some(c => c.on && [-1.3, 0, 1.3].some(a => [-0.35, 0, 0.35].some(b => Math.hypot(c.x + c.tx * a - v.p[0] + v.m[6] * v.L * b, c.z + c.tz * a - v.p[2] + v.m[8] * v.L * b) < 1.5)))) st.inside += DT;
    });
  }
  st.times = cars.map(r => r.done ? r.time : 999); st.hits.sort((a, b) => b - a); return st;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  // (the limits are for knocks measured over a second, run 46: by that measure the code before it scored up to 1, 6 and 7)
  let bad = 0;
  for (const id of (process.argv[2] || "k20,k21").split(",")) for (const level of ["easy", "medium", "hard"]) {
    const r = await cityRace(id, level, ["jeep-wrangler-jl", "ford-bronco", "toyota-supra-mk4"]), big = r.hits.filter(h => h > 10).length, ok = r.inside < 1 && big <= { easy: 2, medium: 6, hard: 12 }[level] && r.resets <= 1 && Math.max(...r.times) < 400; if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${id} ${level}: inside a city car ${r.inside.toFixed(1)} s, ran into something ${r.hits.length} times (${big} over 10 mph, worst ${(r.hits[0] || 0).toFixed(0)}), set back ${r.resets} times, 1.5 km in ${r.times.map(t => t.toFixed(0)).join(", ")} s`);
  }
  if (bad) process.exit(1); console.log("City race check passed.");
}
