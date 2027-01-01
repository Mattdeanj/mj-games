// Rig Hero: the everyday cars of a city, parked and moving: which ones stand where, how finely each is drawn, and their paint.
// What they look like is in js/street-cars.js. Nose toward -z, wheels on y = 0.
import * as THREE from "../vendor/three.module.min.js";
import { POCKET } from "./quality.js";
import { ROOF, SIZE, STREET, streetCar } from "./street-cars.js";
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
  constructor(city, paint) { this.reach = REACH(city.low); this.o = { group: city.group, geos: city.geos, mat: paint, room: 12, shadow: !city.low, moving: true }; this.b = new Map(); for (const k of STREET) for (const lv of this.reach.nClose ? [0, 1, 2] : [0, 1]) this.b.set(k + lv, new Batch(k, lv, this.o)); }      // (all made while the place loads, so that nothing stutters later)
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
    const geos = {}; for (const L of big.values()) L.lists.forEach((list, i) => { if (!list.length) return; const k = L.kinds[i], geo = geos[k] || (geos[k] = shape(k, 0)); if (!city.geos.includes(geo)) city.geos.push(geo);
      const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((c, j) => { m.setMatrixAt(j, c.M); m.setColorAt(j, new THREE.Color(...c.paint)); c.m = m; c.j = j; }); m.computeBoundingSphere(); m.castShadow = !low; m.receiveShadow = true; city.group.add(m); if (city.data.parkfar) { const b = m.boundingSphere, s = new THREE.Vector3().setFromMatrixPosition(list[0].M); m.userData.at = b ? b.center : s; (this.far || (this.far = [])).push(m); } });
    this.o = { group: city.group, geos: city.geos, mat, room: Math.max(R.nClose, R.nMid, 1), shadow: !low }; this.b = new Map();
  }
  step(x, z) {
    const A = this.at, R = this.reach; if (A && Math.hypot(A[0] - x, A[1] - z) < 2.5) return; this.at = [x, z]; const L = []; if (this.far) for (const m of this.far) m.visible = Math.hypot(m.userData.at.x - x, m.userData.at.z - z) < this.parkfar;
    for (const q of this.cells.values()) if (Math.hypot(q.x - x, q.z - z) < R.mid + 68) for (const c of q.cars) { c.d = Math.hypot(c.x - x, c.z - z) - (c.fine ? 3 : 0); if (c.d < R.mid) L.push(c); }
    L.sort((a, b) => a.d - b.d); L.length = Math.min(L.length, R.nMid); const was = this.near, now = new Set(L), dirty = new Set(); this.near = L;
    for (const c of was) if (!now.has(c)) { c.fine = false; c.m.setMatrixAt(c.j, c.M); dirty.add(c.m); } for (const c of L) if (!c.fine) { c.fine = true; c.m.setMatrixAt(c.j, Z); dirty.add(c.m); } for (const m of dirty) m.instanceMatrix.needsUpdate = true;
    for (const b of this.b.values()) b.clear(); L.forEach((c, i) => { const lv = i < R.nClose && c.d < R.close ? 2 : 1, k = c.kind + lv; let b = this.b.get(k); if (!b) this.b.set(k, b = new Batch(c.kind, lv, this.o)); b.put(c.M, c.paint); }); for (const b of this.b.values()) b.done();
  }
}
