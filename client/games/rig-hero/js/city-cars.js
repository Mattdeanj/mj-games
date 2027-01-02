// Rig Hero: the everyday cars of a city, parked and moving: which ones stand where, how finely each is drawn, and their paint.
// What they look like is in js/street-cars.js. Nose toward -z, wheels on y = 0.
import * as THREE from "../vendor/three.module.min.js";
import { POCKET } from "./quality.js";
import { LONDON, ROOF, SIZE, STREET, streetCar } from "./street-cars.js";
export { ROOF, SIZE, STREET };

// Each shape is worked out once for a page, at each level it is asked for, and every place gets a body of its own round the same numbers, to let go of when it is left.
const made = new Map();
const shape = (kind, lv) => { const k = kind + lv; let g = made.get(k); if (!g) made.set(k, g = streetCar(kind, lv)); const c = new THREE.BufferGeometry(); for (const a in g.attributes) c.setAttribute(a, g.attributes[a]); return c; };
// One car by its old, plain name (a race day's car park, the desert town)
const PLAIN = { saloon: "sedan", suv: "cross", pickup: "truck", coupe: "hatch" };
export const cityCar = (kind, low = false) => shape(PLAIN[kind] || kind, low ? 0 : 1);

// Paint takes the car's own colour; glass, tires and lamps keep theirs. `moving`: the cars that drive have their lamps on after dark, wheels
// that turn and brake lights (the `drive` of each: how far round its wheels are, and how hard it brakes).
export function carPaint(night, moving = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.1 }); m.userData.night = { value: night }; if (moving) m.defines = { ...m.defines, MOVING: "" };
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
attribute float own; varying float vOwn;
#ifdef MOVING
attribute vec2 hub; attribute vec2 drive; varying float vBrake;
vec3 turned(vec3 q) { float c = cos(drive.x / max(hub.y, 0.1)), s = sin(drive.x / max(hub.y, 0.1)); return vec3(q.x, q.y * c + q.z * s, q.z * c - q.y * s); }
#endif`).replace("#include <color_vertex>", "#include <color_vertex>\nvOwn = own;\nif (own > 0.5) vColor.xyz = color.xyz;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n#ifdef MOVING\nvBrake = drive.y; if (hub.y > 0.0) objectNormal = turned(objectNormal);\n#endif")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef MOVING\nif (hub.y > 0.0) { vec3 o = vec3(0.0, hub.y, hub.x); transformed = turned(transformed - o) + o; }\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vOwn;\nuniform float uNight;\n#ifdef MOVING\nvarying float vBrake;\n#endif")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vOwn > 5.5) roughnessFactor = 0.3; else if (vOwn > 4.5) roughnessFactor = 0.2; else if (vOwn > 3.5) roughnessFactor = 0.25; else if (vOwn > 1.5) roughnessFactor = 0.08; else if (vOwn > 0.5) roughnessFactor = 0.8;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nif (vOwn > 3.5 && vOwn < 4.5) metalnessFactor = 0.9; else if (vOwn > 0.5) metalnessFactor = 0.0;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
#ifdef MOVING
if (vOwn > 4.5 && vOwn < 5.5) totalEmissiveRadiance += vColor.rgb * (0.1 + 0.9 * uNight + 2.4 * vBrake); else if (vOwn > 2.5 && vOwn < 3.5) totalEmissiveRadiance += vColor.rgb * (0.4 + 2.2 * uNight);
#else
if (vOwn > 2.5 && vOwn < 3.5) totalEmissiveRadiance += vColor.rgb * 0.06;
#endif`);
  };
  m.customProgramCacheKey = () => "city car" + moving; return m;
}
// how near a car must be for each finer level, m, and how many may have it at once
const REACH = low => low ? { close: 0, mid: 34, nClose: 0, nMid: 6 } : POCKET ? { close: 0, mid: 52, nClose: 0, nMid: 18 } : { close: 30, mid: 95, nClose: 14, nMid: 56 };
const Z = new THREE.Matrix4().makeScale(0, 0, 0);

// A parked car from across town: a body, the glass over it, a roof and four tires, 50 faces in place of 1,300.
const FAR = 190, speck = new Map();
function farCar(kind) {
  let g = speck.get(kind); if (g) return g; const s = shape(kind, 0); s.computeBoundingBox(); const b = s.boundingBox, W = b.max.x * 0.94, H = b.max.y, z0 = b.min.z, L = b.max.z - z0, p = [], n = [], c = [], own = [], truck = kind === "truck" || kind === "work", van = kind === "suv" || kind === "van7";
  const hull = (rings, col, o) => { const P = (r, i) => [r[0] * [-1, 1, 1, -1][i], r[1], i < 2 ? r[2] : r[3]], tri = (A, B, C) => { const u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1; for (const v of [A, B, C]) { p.push(...v); n.push(...N.map(q => q / l)); c.push(...col); own.push(o); } };
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(P(rings[k - 1], i), P(rings[k], i), P(rings[k], j)); tri(P(rings[k - 1], i), P(rings[k], j), P(rings[k - 1], j)); } const t = rings[rings.length - 1]; tri(P(t, 0), P(t, 3), P(t, 2)); tri(P(t, 0), P(t, 2), P(t, 1)); };
  const belt = H * (truck ? 0.56 : 0.6), at = (q) => z0 + L * q, a0 = van ? 0.2 : 0.26, a1 = truck ? 0.66 : van ? 0.97 : 0.86;
  hull([[W * 0.94, H * 0.17, at(0.01), at(0.99)], [W, H * 0.36, at(0), at(1)], [W * 0.95, belt, at(0.03), at(0.985)]], [1, 1, 1], 0);
  hull([[W * 0.9, belt, at(a0), at(a1)], [W * 0.76, H * 0.95, at(a0 + 0.14), at(a1 - (truck ? 0.03 : van ? 0.05 : 0.13))]], [0.02, 0.025, 0.03], 2); hull([[W * 0.77, H * 0.945, at(a0 + 0.135), at(a1 - (truck ? 0.025 : van ? 0.045 : 0.125))], [W * 0.72, H, at(a0 + 0.17), at(a1 - (truck ? 0.05 : van ? 0.07 : 0.16))]], [1, 1, 1], 0);
  for (const q of [0.19, 0.81]) hull([[W * 0.98, 0, at(q) - 0.2, at(q) + 0.2], [W * 0.99, 0.34, at(q) - 0.33, at(q) + 0.33], [W * 0.98, 0.62, at(q) - 0.2, at(q) + 0.2]], [0.02, 0.02, 0.02], 1);
  g = new THREE.BufferGeometry(); for (const [k, A, m] of [["position", p, 3], ["normal", n, 3], ["color", c, 3], ["own", own, 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(A), m)); speck.set(kind, g); return g;
}
const farShape = kind => { const g = farCar(kind), c = new THREE.BufferGeometry(); for (const a in g.attributes) c.setAttribute(a, g.attributes[a]); return c; };

// A street's worth of drawing: one batch for each shape at each level, filled afresh. o: { group, mat, geos, room, shadow, moving }
class Batch {
  constructor(kind, lv, o) {
    const geo = shape(kind, lv); o.geos.push(geo); if (o.moving) geo.setAttribute("drive", this.drive = new THREE.InstancedBufferAttribute(new Float32Array(o.room * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const m = this.m = new THREE.InstancedMesh(geo, o.mat, o.room); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.castShadow = o.shadow; m.receiveShadow = true; m.count = 0; m.visible = false; o.group.add(m);
  }
  clear() { this.m.count = 0; }
  put(M, c, roll, brake) { const m = this.m, i = m.count++; m.setMatrixAt(i, M); m.instanceColor.setXYZ(i, c[0], c[1], c[2]); if (this.drive) this.drive.setXY(i, roll, brake); }
  done() { const m = this.m; m.visible = m.count > 0; if (!m.count) return; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; if (this.drive) this.drive.needsUpdate = true; }
}
// Cars that drive: js/city-traffic.js says where each is, this draws it as finely as it is near.
export class Moving {
  constructor(city, paint) { this.reach = REACH(city.low); this.o = { group: city.group, geos: city.geos, mat: paint, room: 12, shadow: !city.low, moving: true }; this.b = new Map(); for (const k of STREET) if (!LONDON.includes(k) || city.data.town === "london") for (const lv of this.reach.nClose ? [0, 1, 2] : [0, 1]) this.b.set(k + lv, new Batch(k, lv, this.o)); }      // (all made while the place loads, so that nothing stutters later)
  begin() { for (const b of this.b.values()) b.clear(); this.n = 0; }
  put(kind, M, colour, d, roll, brake) { const r = this.reach, lv = d < r.close && this.n < r.nClose ? 2 : d < r.mid ? 1 : 0, k = kind + lv; if (lv === 2) this.n++; let b = this.b.get(k); if (!b) this.b.set(k, b = new Batch(kind, lv, this.o)); if (b.m.count < this.o.room) b.put(M, colour, roll, brake); }
  end() { for (const b of this.b.values()) b.done(); }
}
// Parked cars: the plain shape by the square, as they stand; the nearest few are taken out of their square and drawn better.
export class Parked {
  // cars: [{ x, y, z, yaw, r (0 to 1: which), paint }]
  constructor(city, cars, mat) {
    const low = city.low; this.parkfar = (city.data.parkfar || 0) * (low ? 0.6 : 1); const R = this.reach = REACH(low), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), cells = this.cells = new Map(); this.at = null; this.near = [];
    for (const c of cars) { const k = Math.floor(c.x / 96) + "," + Math.floor(c.z / 96); let q = cells.get(k); if (!q) cells.set(k, q = { x: (Math.floor(c.x / 96) + 0.5) * 96, z: (Math.floor(c.z / 96) + 0.5) * 96, cars: [] }); q.cars.push(c); }
    // (four shapes at most in a square, so that seven shapes cost little more to draw than three did)
    const big = new Map(); for (const q of cells.values()) { const K = Math.floor(q.x / 192) + "," + Math.floor(q.z / 192), s0 = ["sedan", "hatch"], s1 = ["cross", "suv", "van7"], g = Math.floor(Math.floor(q.x / 192) * 3 + Math.floor(q.z / 192) * 5); const mod = n => ((g % n) + n) % n;
      let L = big.get(K); if (!L) big.set(K, L = { kinds: [s0[mod(2)], s1[mod(3)], s1[(mod(3) + 1) % 3], mod(7) < 2 ? "work" : "truck"], lists: [[], [], [], []] });
      for (const c of q.cars) { const i = c.r < 0.4 ? 0 : c.r < 0.66 ? 1 : c.r < 0.84 ? 2 : 3; c.kind = L.kinds[i]; L.lists[i].push(c); Q.setFromAxisAngle(up, c.yaw); c.M = new THREE.Matrix4().compose(P.set(c.x, c.y, c.z), Q, S); } }
    this.pairs = []; const geos = {}; for (const L of big.values()) L.lists.forEach((list, i) => { if (!list.length) return; const k = L.kinds[i], geo = geos[k] || (geos[k] = shape(k, 0)); if (!city.geos.includes(geo)) city.geos.push(geo);
      const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((c, j) => { m.setMatrixAt(j, c.M); m.setColorAt(j, new THREE.Color(...c.paint)); c.m = m; c.j = j; }); m.computeBoundingSphere(); m.castShadow = !low; m.receiveShadow = true; city.group.add(m);
      // (the same cars from further off: the two share where each stands and its paint)
      const f = geos[k + "far"] || (geos[k + "far"] = farShape(k)); if (!city.geos.includes(f)) city.geos.push(f); const d = new THREE.InstancedMesh(f, mat, 0); d.instanceMatrix = m.instanceMatrix; d.instanceColor = m.instanceColor; d.count = list.length; d.boundingSphere = m.boundingSphere; d.visible = false; city.group.add(d); this.pairs.push([m, d]); });
    this.o = { group: city.group, geos: city.geos, mat, room: Math.max(R.nClose, R.nMid, 1), shadow: !low }; this.b = new Map();
  }
  step(x, z) {
    const A = this.at, R = this.reach; if (A && Math.hypot(A[0] - x, A[1] - z) < 2.5) return; this.at = [x, z]; const L = []; for (const [m, d] of this.pairs) { const B = m.boundingSphere, far = Math.hypot(B.center.x - x, B.center.z - z) - B.radius > FAR; m.visible = !far; d.visible = far && Math.hypot(B.center.x - x, B.center.z - z) < this.parkfar; }
    for (const q of this.cells.values()) if (Math.hypot(q.x - x, q.z - z) < R.mid + 68) for (const c of q.cars) { c.d = Math.hypot(c.x - x, c.z - z) - (c.fine ? 3 : 0); if (c.d < R.mid) L.push(c); }
    L.sort((a, b) => a.d - b.d); L.length = Math.min(L.length, R.nMid); const was = this.near, now = new Set(L), dirty = new Set(); this.near = L;
    for (const c of was) if (!now.has(c)) { c.fine = false; c.m.setMatrixAt(c.j, c.M); dirty.add(c.m); } for (const c of L) if (!c.fine) { c.fine = true; c.m.setMatrixAt(c.j, Z); dirty.add(c.m); } for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    for (const b of this.b.values()) b.clear(); L.forEach((c, i) => { const lv = i < R.nClose && c.d < R.close ? 2 : 1, k = c.kind + lv; let b = this.b.get(k); if (!b) this.b.set(k, b = new Batch(c.kind, lv, this.o)); b.put(c.M, c.paint); }); for (const b of this.b.values()) b.done();
  }
}
