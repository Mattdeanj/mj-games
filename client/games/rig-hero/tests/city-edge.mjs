// node tests/city-edge.mjs [cities] : nobody gets out of a heist city. Rigs are driven, flown and thrown at the edge all the way round, in the
// city itself, with no screen; every street out of town is shut; the police and the traffic have no road past the line. "City edge check passed."
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadWorld, makeRig } from "./harness.mjs";
const paint = new Proxy({}, { set: () => true, get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray(4 * (c || a) * (d || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { fonts: { load: async () => [], check: () => true }, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint, append() {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {} }) };
globalThis.window = globalThis; globalThis.location = { search: "", href: "http://localhost/" }; globalThis.matchMedia ||= () => ({ matches: false });
const THREE = await import("../vendor/three.module.min.js"), { City } = await import("../js/city.js"), { RIM, KEEP } = await import("../js/edge.js"), { CITIES } = await import("../js/heist-cities.js"), { townRoads } = await import("../js/heist-core.js"), { FLY_ALT } = await import("../js/physics.js");
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CITIES), DT = 1 / 60; let fail = 0; const bad = m => { fail++; console.log("FAIL " + m); };
for (const id of ids) {
  const w = await loadWorld(id); w.restore(); const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))), raw = structuredClone(data), scene = new THREE.Scene(), t0 = performance.now(), city = new City(scene, w, data, "low", null), built = performance.now() - t0, E = city.edge, R = city.rim;
  // the line is where the map's own ground ends
  const q = w.meta.near.packs.flatMap(p => p.tiles), N = w.NS, box = [Math.min(...q.map(t => t[0])) * N, Math.min(...q.map(t => t[1])) * N, (Math.max(...q.map(t => t[0])) + 1) * N, (Math.max(...q.map(t => t[1])) + 1) * N];
  if (w.meta.rows) { if (JSON.stringify(w.meta.rows) !== JSON.stringify(CITIES[id].shape)) bad(id + ": its shape in js/heist-cities.js is not the one it was baked with"); } else if (JSON.stringify(box) !== JSON.stringify(data.box)) bad(id + ": the detailed ground " + box + " is not the city's box " + data.box);
  for (const s of w.path || []) if (E.depth(s[0], s[1]) < RIM + 3) { bad(id + ": its own tour runs into the edge at " + s); break; }
  for (const o of [data.sights.map(s => [s[1], s[2]])]) for (const [x, z] of o) if (E.depth(x, z) < RIM) bad(id + ": a sight to jump to is past the edge");
  // nobody else has a road out
  const roads = townRoads(raw, id); for (let i = 0; i < roads.n; i++) if (roads.adj[i].length && E.depth(roads.x[i], roads.z[i]) < KEEP - 0.1) { bad(id + ": the police have a road to the edge at " + roads.x[i] + ", " + roads.z[i]); break; }
  // (a job starts on one of these streets too: in Paris one once began on the strip outside the barriers)
  for (const e of roads.edges) for (const u of [0.2, 0.5, 0.8]) { const x = roads.x[e.a] + (roads.x[e.b] - roads.x[e.a]) * u, z = roads.z[e.a] + (roads.z[e.b] - roads.z[e.a]) * u; if (E.depth(x, z) < RIM + 3) { bad(id + ": a job can start past the edge at " + x.toFixed(0) + ", " + z.toFixed(0)); break; } }
  if (!(roads.n > 50)) bad(id + ": no roads to check");
  for (const c of city.traffic.cars) if (E.depth(c.x, c.z) < RIM) { bad(id + ": a car of the traffic is past the edge"); break; }
  // no house was put on a street, a tour or another house's ground: every new one is outside or on the line
  for (const b of data.buildings) if (b.e) { let x = 0, z = 0; for (let i = 0; i < 8; i += 2) { x += b.p[i] / 40; z += b.p[i + 1] / 40; } if (E.depth(x, z) > 0) { bad(id + ": a house of the edge stands in town at " + x + ", " + z); break; } }
  let least = 1e9, tries = 0, pull = 0, far = 0; const hold = (v, name) => { for (const k of [-0.5, 0, 0.5]) { const d = E.depth(v.p[0] - v.m[6] * v.L * k, v.p[2] - v.m[8] * v.L * k); least = Math.min(least, d); if (!(d > RIM * 0.5)) { bad(id + ": " + name + " got to " + d.toFixed(1) + " m from the edge at " + v.p.map(a => a.toFixed(0))); return false; } } return true; };
  const go = (rig, gear, x, z, yaw, speed, up, secs, name, drive = 1) => { const v = makeRig(w, rig, gear); v.place(x, z, yaw); tries++; if (up) { v.p[1] += up; v.man = { t: 0, hover: true, alt: up }; } const s = Math.sin(yaw), c = -Math.cos(yaw); v.v[0] = s * speed; v.v[2] = c * speed; const inp = { drive, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0 };
    for (let t = 0; t < secs; t += DT) { v.step(DT, inp); if (up) { const was = [v.v[0], v.v[2]]; E.hold(v, v.rig.w * 0.55, up, 0.12, 0.35); if (up > 3 && t > 0.05) pull = Math.max(pull, Math.hypot(v.v[0] - was[0], v.v[2] - was[1]) / DT / 9.81); } city.collide(v, v.rig.w * 0.55); v.events.length = 0; if (!hold(v, name)) return; } far = Math.max(far, E.depth(v.p[0], v.p[2])); };
  const some = (L, n) => L.filter((_, i) => i % Math.max(1, Math.floor(L.length / n)) === 0), out = w => Math.atan2(w.tx, -w.tz);
  for (const s of some(R.ways, 10)) { go("jeep-wrangler-jl", [], s.x - s.tx * 35, s.z - s.tz * 35, out(s), 28, 0, 2.5, "a Jeep on the street"); go("m1-abrams", [], s.x - s.tx * 24, s.z - s.tz * 24, out(s), 18, 0, 2.5, "a tank"); }
  const spots = E.lines.flatMap(l => [0.03, 0.37, 0.71, 0.97].map(u => ({ x: l.ax + (l.bx - l.ax) * u, z: l.az + (l.bz - l.az) * u, tx: l.nx, tz: l.nz })));
  for (const s of some(spots, 12)) { go("tesla-roadster", [], s.x - s.tx * 130, s.z - s.tz * 130, out(s), 60, 170, 5, "a flying car"); go("tumbler", ["thrusters"], s.x - s.tx * 14, s.z - s.tz * 14, out(s), 70, 0, 1.5, "a rig thrown at it"); go("tesla-roadster", [], s.x - s.tx * 40, s.z - s.tz * 40, out(s) + 0.8, 45, FLY_ALT[2], 3, "a flying car at a slant"); go("tesla-roadster", [], s.x - s.tx * 90, s.z - s.tz * 90, out(s) - 0.7, 70, 25, 3, "a low flying car"); }
  // the dragon (js/dragon.js), flown straight at it: high, and low over the houses
  for (const s of some(spots, 6)) for (const up of [70, 12]) { const v = makeRig(w, "caldera", []), x = s.x - s.tx * 60, z = s.z - s.tz * 60, to = out(s), sx = Math.sin(to), sz = -Math.cos(to); tries++; v.place(x, z, to); v.p[1] += up; v.v[0] = sx * 27; v.v[2] = sz * 27; v.tracks._open();
    for (let t = 0; t < 5; t += DT) { v.step(DT, { drive: 1, brake: 0, steer: 0, reverse: false, handbrake: false, climb: 0, stick: { m: 1, to, rel: 0 } }); city.collide(v, v.rig.w * 0.55); v.events.length = 0; if (!hold(v, "a dragon")) break; } }
  const long = city.traffic.lanes.filter(l => l.s1 - l.s0 > 14).length; if (city.traffic.live.length < long * 0.8) bad(id + ": hardly a street left for the traffic");
  // (a hill of one-way streets that all ran down to the edge once lost its traffic with them: where Boston's tour starts)
  if (!city.traffic.live.some(l => Math.hypot(l.mx - w.px[0], l.mz - w.pz[0]) < 210)) bad(id + ": no traffic where the tour starts");
  // what is built
  const kinds = {}; for (const s of R.ways) kinds[s.kind] = (kinds[s.kind] || 0) + 1; if (R.ways.some(s => !s.kind) || !R.blocks.length) bad(id + ": a street out of town is not shut");
  // the helicopter and the roadblock's cars come and go
  const s = R.blocks[0], v = makeRig(w, "jeep-wrangler-jl", []), said = [], g = { veh: v, world: w, scene, city, hud: { call: a => said.push(a), say: a => said.push(a) } }; v.place(s.x - s.tx * 30, s.z - s.tz * 30, out(s)); R.step(g, DT); if (!R.pool.some(p => p.w === s)) bad(id + ": no police cars at the roadblock in front of the rig");
  v.p[1] += 60; v.v[0] = s.nx * 20; v.v[2] = s.nz * 20; R.step(g, DT); if (!R.fly || !said.length) bad(id + ": a flyer at the edge is not warned"); v.place(w.px[w.n >> 1], w.pz[w.n >> 1], 0); for (let t = 0; t < 6; t += DT) R.step(g, DT); if (R.fly) bad(id + ": the helicopter does not leave"); R.dispose();
  let ok = true; try { v.place(s.x - s.tx * 9, s.z - s.tz * 9, out(s)); } catch { ok = false; } if (ok && !R.strips_(v.p[0], v.p[2]).includes(s)) bad(id + ": no spikes in front of the roadblock");
  if (pull > 12) bad(id + ": the wind hits like a wall, " + pull.toFixed(0) + " g");
  console.log(`${id}: ${city.traffic.live.length} of ${long} lanes driven, ${tries} tries, nearest ${least.toFixed(1)} m from the edge, hardest wind ${pull.toFixed(1)} g, streets shut ${JSON.stringify(kinds)}, ${data.buildings.filter(b => b.e).length} houses on the edge and ${R.far.length} past it, built in ${built.toFixed(0)} ms`);
}
if (fail) { console.log(fail + " failed"); process.exit(1); } console.log("City edge check passed.");
