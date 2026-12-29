// The driver: the figure in models/driver.glb (tools/rig-hero/driver.mjs), sat in a rig's seat with both hands on its
// wheel. Hands go round with the steering, the head turns into a bend, back over a shoulder in reverse, and the body
// gives with the ground. One skinned mesh, so one draw call a rig, with a plain one further off and none far away.
// SEATS says where each rig's seat and wheel are; a rig that is not in it has nobody drawn in it.
import * as THREE from "../vendor/three.module.min.js";
import { BIND, LEN, WRIST, ELBOW, KNEE, bend } from "./driver-pose.js";

// Metres in the rig's model (ground 0, front -Z), the same numbers its tools/rig-hero file builds the cabin with.
//   wheel [x, y, z, radius]: middle of the steering wheel's rim · seat [x, y, z]: top of the cushion, and the z of the
//   face of the backrest just above it · roof: lowest thing over the head (left out: open) · floor: under the heels
//   tilt, rake: how far the wheel's face looks up and the backrest leans, if not 0.42 and 0.22 · open: no roof, though the head stays under that height · legs: how far off the feet are, if not 0.8 m
//   back: how far the drawn seat is slid back on its rails for somebody tall (less than nothing: forward), m
// Not here on purpose: the Tumbler, the Batpod and its rider, the tank, the F1 car (its own helmet), and the living cars.
const kit = (wx, wy, wz, sx, sy, sz, roof, o) => Object.assign({ wheel: [wx, wy, wz, 0.185], seat: [sx, sy + 0.33, sz + 0.435], floor: sy, roof }, o);      // a seat from the shared kit (detail.mjs)
export const SEATS = {
  "willys-mb": { wheel: [-0.33, 1.06, 0.115, 0.2], tilt: 0.62, seat: [-0.34, 0.83, 0.51], rake: 0.12, floor: 0.5, legs: 0.6 },
  "toyota-fj40": kit(-0.341, 1.12, 0.198, -0.352, 0.57, 0.108, 1.86),
  "chevy-k5": kit(-0.433, 1.12, 0.192, -0.452, 0.54, 0.152, 1.83),
  "chevy-c10": kit(-0.433, 0.96, 0.089, -0.452, 0.38, 0.049, 1.67),
  "defender-classic": kit(-0.358, 1.205, 0.124, -0.37, 0.67, 0.094, 1.95),
  "toyota-older": kit(-0.384, 1.12, 0.123, -0.398, 0.52, 0.123, 1.8),
  "humvee": { wheel: [-0.48, 1.25, 0.24, 0.185], seat: [-0.49, 0.87, 0.58], floor: 0.69, roof: 1.74 },
  "jeep-wrangler-jl": { wheel: [-0.378, 1.281, -0.075, 0.176], tilt: -0.348, seat: [-0.376, 1.024, 0.144], rake: 0.12, back: 0.15, floor: 0.62, roof: 1.79 },
  "ford-bronco": { wheel: [-0.378, 1.321, 0.004, 0.176], tilt: -0.348, seat: [-0.376, 1.064, 0.223], rake: 0.12, back: 0.15, floor: 0.66, roof: 1.85 },
  "toyota-trd-pro": kit(-0.404, 1.11, 0.103, -0.42, 0.54, 0.134, 1.78),
  "lexus-gx": { wheel: [-0.409, 1.234, 0.148, 0.177], tilt: 0.31, seat: [-0.414, 0.944, 0.404], rake: 0.15, back: 0.13, floor: 0.56, roof: 1.83 },
  "suzuki-jimny": { wheel: [-0.319, 1.075, 0.137, 0.156], tilt: 0.32, seat: [-0.329, 0.848, 0.31], rake: 0.12, back: 0.14, floor: 0.5, roof: 1.6 },
  "mercedes-g-class": { wheel: [-0.409, 1.234, 0.148, 0.177], tilt: 0.31, seat: [-0.376, 0.944, 0.404], rake: 0.15, back: 0.13, floor: 0.56, roof: 1.88 },
  "defender-new": kit(-0.412, 1.22, 0.01, -0.429, 0.57, 0.09, 1.9),
  "rivian-r1t": kit(-0.414, 1.12, -0.27, -0.431, 0.57, -0.171, 1.79),
  "gmc-hummer-ev": kit(-0.448, 1.22, -0.136, -0.468, 0.67, -0.136, 1.93),
  "cybertruck": { wheel: [-0.4, 1.265, -0.73, 0.165], tilt: 0.38, seat: [-0.4, 1.13, -0.2], floor: 0.8, roof: 1.75 },
  "ineos-grenadier": kit(-0.394, 1.2, -0.071, -0.409, 0.59, -0.031, 1.93),
  "ford-ranger-raptor": { wheel: [-0.437, 1.179, -0.288, 0.171], seat: [-0.435, 0.906, -0.065], rake: 0.146, back: 0.1, floor: 0.6, roof: 1.84 },
  "ford-f150-raptor-r": kit(-0.427, 1.38, -0.288, -0.445, 0.67, -0.153, 1.97),
  "toyota-supra-mk4": { wheel: [-0.36, 0.736, -0.081, 0.151], seat: [-0.384, 0.489, 0.34], rake: 0.163, floor: 0.3, roof: 1.2 },
  "aston-db5": { wheel: [0.304, 0.852, 0.12, 0.185], seat: [0.31, 0.58, 0.585], rake: 0.32, floor: 0.31, roof: 1.29 },      // right-hand drive, with the ejector seat on the left
  "tesla-roadster": { wheel: [-0.383, 0.608, -0.417, 0.14], seat: [-0.385, 0.42, 0.31], rake: 0.31, floor: 0.25, back: -0.12, roof: 1.09 },
  "delorean": { wheel: [-0.36, 0.74, -0.252, 0.175], seat: [-0.38, 0.395, 0.115], rake: 0.43, floor: 0.2, roof: 1.08 },
  "grave-digger": { wheel: [0, 2.33, -0.293, 0.171], tilt: 0, seat: [0, 1.92, 0.2], rake: 0.14, floor: 1.6, roof: 2.9 },
  "unimog": kit(-0.497, 1.757, -0.986, -0.521, 1.07, -0.946, 2.7),
  "dune-buggy": kit(-0.289, 0.824, 0.04, -0.34, 0.45, -0.12, 1.6, { open: true }),
  "audi-quattro-s1": { wheel: [-0.36, 0.86, -0.01, 0.175], seat: [-0.36, 0.54, 0.43], rake: 0.36, floor: 0.27, roof: 1.325 },
  "lancia-delta-s4": { wheel: [-0.36, 0.86, -0.226, 0.175], seat: [-0.36, 0.54, 0.214], rake: 0.36, floor: 0.27, roof: 1.304 },
  "porsche-gt3-rs": { wheel: [-0.36, 0.79, -0.284, 0.175], seat: [-0.36, 0.46, 0.166], rake: 0.38, floor: 0.2, roof: 1.234 },
  "corvette-zr1x": { wheel: [-0.37, 0.745, -0.594, 0.175], seat: [-0.37, 0.42, -0.144], rake: 0.42, floor: 0.2, roof: 1.192 },
};

// ---------------------------------------------------------------------------------------------------- the model
let asset = null, plain = false;
const url = new URL("../models/driver.glb", import.meta.url);
// Asked for with the rig's own model. Without it a rig is driven empty, as before; it is asked for again next time.
export function loadDriver(rig) {
  return SEATS[rig.id] ? loadFigure() : Promise.resolve(null);
}
export function loadFigure() {
  return asset ||= (async () => {
    const [{ GLTFLoader }, { MeshoptDecoder }, data] = await Promise.all([import("../vendor/GLTFLoader.js"), import("../vendor/meshopt_decoder.module.js"),
      fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })]);
    return readDriver((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "")).scene);
  })().catch(e => { console.warn("No driver:", e.message); asset = null; return null; });
}
export function readDriver(scene) {
  const mesh = name => { const n = scene.getObjectByName(name); let m = null; n.traverse(o => { if (o.isSkinnedMesh) m = o; }); return m; };
  scene.updateMatrixWorld(true); return { near: mesh("Near"), far: mesh("Far") };
}
export function plainDrivers(on) { plain = on; }      // Low graphics: the plain figure at any distance

// ---------------------------------------------------------------------------------------------------- where the body goes
const B = BIND.joints, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], CROWN = B.head[1] - B.neck[1] + 0.232;      // from the bottom of the neck to the top of the hair
const NECK = Math.hypot(B.neck[1], B.neck[2]), SHOULDER = 0.487, SIT = 0.07, BACK = 0.155, BACK_UP = 0.125;      // how far a hip joint is above a cushion, and it and a shoulder are ahead of a backrest
const FAR = 0.52, CLOSE = 0.34, SOFT = 0.03, DEEP = 0.12;      // the most and the least an arm reaches, how far a backrest gives, and the least a hip joint is above the floor, m
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Somebody this tall has to fit under the roof and reach the wheel. For the roof: sit deep in the seat, then lean back,
// then sit deeper (the seat hides what goes into it). For the wheel: against the backrest, or as far ahead of it as the
// arms need.
export function fit(S) {
  const tilt = S.tilt ?? BIND.tilt, rake = S.rake ?? 0.22, room = S.roof ? S.roof - 0.025 : 99, sz = S.seat[2] + (S.back || 0); let hy = S.seat[1] + SIT, lean = Math.min(BIND.lean, rake + 0.02);
  let k = 1; const crown = () => hy + k * (NECK * Math.cos(lean) + CROWN), low = d => { hy -= clamp(Math.min(d, hy - S.floor - DEEP), 0, Math.max(0, crown() - room)); }, tip = to => { while (crown() > room && lean < to) lean += 0.01; };
  low(0.16); tip(rake + 0.06); low(0.4); tip(0.52); if (crown() > room) k = (room - hy) / (crown() - hy);      // and in the lowest cars he is drawn a little smaller, rather than through the roof
  const sh = SHOULDER * k, sy = hy + sh * Math.cos(lean), sb = sh * Math.sin(lean), z = Math.min(sz - BACK * k, sz + rake * (sy - S.seat[1]) - BACK_UP * k - sb), hip = [S.seat[0], hy, z];
  const far = () => Math.hypot(S.wheel[1] + 0.045 - sy, S.wheel[2] + 0.11 - hip[2] - sb, 0.03) / k;
  while (far() > FAR && hip[2] > z - 0.6) hip[2] -= 0.01;
  while (far() < CLOSE && hip[2] < z + SOFT) hip[2] += 0.01;
  return { hip, lean, tilt, size: k, crown: crown(), reach: far(), ahead: z - hip[2] };
}
// Slide the drawn driver's seat along its rails: what is upholstery or its frame, inside the seat's own box, in the body
// (`shell`) of a model just read. Every level of detail of a rig is read apart, so each is slid as it comes.
const SEATING = /^(Leather|Trim|Shadow|Satin|Stitch|Cabin|Gasket|Interior|Lava|Chrome|Seat|Upholstery|Black|Gunmetal|Alloy|Lens|Optic)$/, slid = new WeakSet();
export function slideSeat(id, shell) {
  const S = SEATS[id]; if (!S || !S.back || slid.has(shell)) return; slid.add(shell); const [x, y, z] = S.seat, p = new THREE.Vector3();
  for (const o of shell.children) {
    if (!o.isMesh || !SEATING.test(o.material.name)) continue; o.updateMatrix(); const a = o.geometry.attributes.position, by = S.back / o.scale.z;
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(o.matrix); const up = p.y - y; if (Math.abs(p.x - x) > 0.275 || up < -0.32 || up > 0.86) continue;
      if (up > 0.04 ? p.z > z - 0.09 && p.z < z + 0.24 + Math.max(0, up) * 0.24 : p.z > z - 0.5 && p.z < z + 0.24) a.setZ(i, a.getZ(i) + by);
    }
    a.needsUpdate = true;
  }
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), m1 = new THREE.Matrix4(), q1 = new THREE.Quaternion();
// The turn of a frame given by a direction and a second one beside it.
function frame(dir, side, out) { v1.set(...dir).normalize(); v3.crossVectors(v1, v2.set(...side)).normalize(); v2.crossVectors(v3, v1); return out.setFromRotationMatrix(m1.makeBasis(v1, v2, v3)); }
// The plane a limb is bent in, as the figure was drawn, undone.
const limbOf = (a, b, c) => ({ up: frame(sub(b, a), sub(c, a), new THREE.Quaternion()).invert(), low: frame(sub(c, b), sub(a, b), new THREE.Quaternion()).invert() });
export const SIDES = [["L", -1], ["R", 1]], LIMB = {};
for (const [k] of SIDES) { LIMB["arm" + k] = limbOf(B["arm" + k], B["fore" + k], B["hand" + k]); LIMB["thigh" + k] = limbOf(B["thigh" + k], B["shin" + k], B["foot" + k]); }
// The wheel's rim at angle a: axes and a point given in them (outwards, round it, towards the driver).
export function rim(wheel, rad, tilt, a, side, q, wrist) {
  const ca = Math.cos(a), sa = Math.sin(a), C = Math.cos(tilt), S = Math.sin(tilt), [o, t, n] = WRIST;
  if (wrist) { const x = ca * (rad + o) - side * sa * t, u = sa * (rad + o) + side * ca * t; wrist[0] = wheel[0] + x; wrist[1] = wheel[1] + u * C + n * S; wrist[2] = wheel[2] - u * S + n * C; }
  return q.setFromRotationMatrix(m1.makeBasis(v1.set(ca, sa * C, -sa * S), v2.set(-sa, ca * C, -ca * S), v3.set(0, S, C)));
}
export const HELD = {}; for (const [k, side] of SIDES) HELD[k] = rim(BIND.wheel, BIND.rad, BIND.tilt, side > 0 ? BIND.hold : Math.PI - BIND.hold, side, new THREE.Quaternion()).invert();

const TURN = 1.0, NEAR = 13, GONE = 110;      // how far the hands go round at full lock, rad; how far off, m, the plain figure takes over, and nobody is drawn
// The figure on a skeleton of its own; the two meshes' shapes are shared by everyone. Joints (`pos`) and turns (`rot`) are
// all in the group's axes, whose origin is where the hips are when it sits.
export class Figure {
  constructor(model, shade, shadow) {
    const g = this.group = new THREE.Group(); this.bones = {}; this.pos = {}; this.rot = {}; this._w = [0, 0, 0];
    for (const b of model.near.skeleton.bones) { const n = new THREE.Bone(); n.name = b.name; g.add(n); this.bones[b.name] = n; this.rot[b.name] = n.quaternion; this.pos[b.name] = B[b.name].slice(); }
    const lod = this.lod = new THREE.LOD(); this.skeletons = [];
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.75 * shade }); this.material.name = "Driver"; this.material.color.setScalar(shade);
    // how rough each spot is comes with its colour
    this.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor *= vColor.a;"); };
    this.material.customProgramCacheKey = () => "driver";
    const add = (m, d) => {
      const o = new THREE.SkinnedMesh(m.geometry, this.material), order = m.skeleton.bones.map(b => this.bones[b.name]), sk = new THREE.Skeleton(order, m.skeleton.boneInverses); this.skeletons.push(sk);
      o.bind(sk, m.bindMatrix); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.2), 1.35); o.castShadow = o.receiveShadow = shadow; lod.addLevel(o, d); };
    if (!plain) add(model.near, 0); add(model.far, plain ? 0 : NEAR); lod.addLevel(new THREE.Object3D(), GONE);
    g.add(lod);
  }
  // Where `child` goes when its parent has moved and turned from how the figure was drawn.
  _hang(child, parent) { const p = this.pos[child], o = this.pos[parent], b = B[child], c = B[parent]; v1.set(b[0] - c[0], b[1] - c[1], b[2] - c[2]).applyQuaternion(this.rot[parent]); p[0] = o[0] + v1.x; p[1] = o[1] + v1.y; p[2] = o[2] + v1.z; }
  _limb(top, mid, end, side, l1, l2, pole, target) {
    const a = this.pos[top + side], b = this.pos[mid + side], c = this.pos[end + side], s = side === "L" ? -1 : 1, L = LIMB[top + side];
    const d = Math.hypot(target[0] - a[0], target[1] - a[1], target[2] - a[2]), k = Math.min(1, (l1 + l2) * 0.998 / d); for (let i = 0; i < 3; i++) c[i] = a[i] + (target[i] - a[i]) * k;
    this._pole ||= [0, 0, 0]; this._pole[0] = pole[0] * s; this._pole[1] = pole[1]; this._pole[2] = pole[2]; bend(a, c, l1, l2, this._pole, b);
    frame(sub(b, a), sub(c, a), this.rot[top + side]).multiply(L.up); frame(sub(c, b), sub(a, b), this.rot[mid + side]).multiply(L.low);
  }
  _place() { for (const n in this.bones) this.bones[n].position.fromArray(this.pos[n]); }
  dispose() { for (const s of this.skeletons) s.dispose(); this.material.dispose(); }
}
export class Driver extends Figure {
  constructor(rig, model, seat = SEATS[rig.id]) {
    const open = !seat.roof || !!seat.open; super(model, seat.shade ?? (open ? 1 : 1.6), open);
    this.seat = seat; this.lock = rig.steer * Math.PI / 180; this.at = fit(seat);
    const g = this.group, k = this.at.size; g.name = "Driver"; g.position.set(...this.at.hip); g.scale.setScalar(k);
    this.wheel = sub(seat.wheel, this.at.hip).map(v => v / k); this.rad = seat.wheel[3] / k; this.floor = (seat.floor + 0.1 - this.at.hip[1]) / k;
    this.turn = this.yaw = this.roll = this.nod = this.dip = 0; this.a = [0, 0, 0]; this.v = null; this.pose();
  }
  pose() {
    const R = this.rot, P = this.pos, L = this.at.lean - BIND.lean;
    R.hips.setFromAxisAngle(X, L * 0.6); this._hang("spine", "hips");
    R.spine.setFromAxisAngle(X, L + this.nod * 0.4).multiply(q1.setFromAxisAngle(Z, this.roll * 0.5)); this._hang("chest", "spine");
    R.chest.setFromAxisAngle(X, L + this.nod).multiply(q1.setFromAxisAngle(Z, this.roll)).multiply(q1.setFromAxisAngle(Y, this.yaw * 0.16)); this._hang("neck", "chest");
    R.neck.setFromAxisAngle(X, L * 0.45 + this.nod * 0.6).multiply(q1.setFromAxisAngle(Z, this.roll * 0.4)).multiply(q1.setFromAxisAngle(Y, this.yaw * 0.5)); this._hang("head", "neck");
    R.head.setFromAxisAngle(Y, this.yaw).multiply(q1.setFromAxisAngle(X, 0.03 + this.nod * 0.3)).multiply(q1.setFromAxisAngle(Z, this.roll * 0.2)); P.head[1] += this.dip * 0.4;
    const w = this._w, tilt = this.at.tilt, rad = this.rad;
    for (const [k, side] of SIDES) {
      this._hang("arm" + k, "chest");
      rim(this.wheel, rad, tilt, (side > 0 ? BIND.hold : Math.PI - BIND.hold) - this.turn, side, R["hand" + k], w).multiply(HELD[k]); this._limb("arm", "fore", "hand", k, LEN.arm, LEN.fore, ELBOW, w);
      this._hang("thigh" + k, "hips");
      // heels on the floor, as far ahead as the legs go with the knees still bent
      const t = P["thigh" + k], fy = this.floor, reach = this.seat.legs || 0.8; w[0] = side * 0.13; w[1] = Math.max(fy, -0.62); w[2] = t[2] - Math.sqrt(Math.max(0.1, reach * reach - (w[1] - t[1]) ** 2)); this._limb("thigh", "shin", "foot", k, LEN.thigh, LEN.shin, KNEE, w);
      R["foot" + k].identity();
    }
    this._place();
  }
  // Once a frame, after the rig has moved.
  sync(veh, dt) {
    const m = veh.m, V = veh.v, a = this.a, first = !this.v; if (first) this.v = [V[0], V[1], V[2]];
    if (dt > 0) { const k = 1 - Math.exp(-dt * 7); for (let i = 0; i < 3; i++) { a[i] += (clamp((V[i] - this.v[i]) / dt, -25, 25) - a[i]) * k; this.v[i] = V[i]; } }
    // what the body feels, in the rig's own axes: gravity (from how the rig leans) and being thrown about
    const right = a[0] * m[0] + (a[1] + 9.81) * m[1] + a[2] * m[2], back = a[0] * m[6] + (a[1] + 9.81) * m[7] + a[2] * m[8], up = a[0] * m[3] + (a[1] + 9.81) * m[4] + a[2] * m[5];
    const ease = (now, want, rate) => first ? want : now + (want - now) * (1 - Math.exp(-dt * rate));
    const turn = clamp((veh.steer || 0) / this.lock, -1, 1), rev = veh.fwdSpeed < -0.6;
    this.turn = ease(this.turn, turn * TURN, 14); this.yaw = ease(this.yaw, rev ? -1.05 : -turn * 0.42, rev ? 5 : 4);
    this.roll = ease(this.roll, clamp(right * 0.013, -0.13, 0.13), 6); this.nod = ease(this.nod, clamp(-back * 0.012, -0.13, 0.03), 6); this.dip = ease(this.dip, clamp((9.81 - up) * 0.0022, -0.02, 0.02), 12);
    this.pose();
  }
}
