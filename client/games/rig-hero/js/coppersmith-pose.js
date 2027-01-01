// The Coppersmith's two forms, truck and robot (the owner, 2026-12-31: "a semi-truck that transforms into a robot fighter"). Every piece of the truck is one solid that never
// changes size: this table says where its pivot `p` is in the truck and where that lands in the standing robot `q`, turned by `r` (degrees, x then y then z), on which bone it rides,
// and which part of the change it moves in (`t`). Metres, Y up, nose toward -Z, ground Y = 0. Right-hand pieces are drawn; `two` means there is a left one too, its mirror image.
// `ride`: it goes along with that piece until its own time comes (the fists inside the forearms, the head in the chest).
// The truck is the robot lying on its front with its arms ahead of it: the rear frame is the legs, the sleeper the back, the nose the chest, the doors the shoulders,
// the front fenders with their wheels the forearms. tools/rig-hero/rigs/coppersmith.mjs draws the pieces.
import * as THREE from "../vendor/three.module.min.js";

// Joints of the robot as it stands: [parent, x, y, z], the right side's.
export const BONES = {
  pelvis: [null, 0, 3.95, 0], chest: ["pelvis", 0, 4.45, 0], head: ["chest", 0, 6.3, -0.1],
  uarm: ["chest", 1.72, 5.85, 0], farm: ["uarm", 1.86, 4.6, 0], hand: ["farm", 1.86, 3.05, 0],
  thigh: ["pelvis", 0.72, 3.85, 0], shin: ["thigh", 0.72, 2.3, 0], foot: ["shin", 0.72, 0.42, 0.05],
};
export const PAIRED = new Set(["uarm", "farm", "hand", "thigh", "shin", "foot"]);
const UP = [90, 0, 0];      // the truck reared up on its tail: its nose to the sky, its belly to the front
export const PARTS = {
  Core: { p: [0, 0.95, -1.2], q: [0, 5.3, -0.08], r: UP, bone: "chest", t: [0.12, 0.5] },
  Pelvis: { p: [0, 0.9, 0.1], q: [0, 3.95, 0], r: UP, bone: "pelvis", t: [0.1, 0.46] },
  SleeperLow: { p: [0, 1.3, 0.25], q: [0, 4.95, -0.1], r: UP, bone: "chest", t: [0.12, 0.52] },
  SleeperTop: { p: [0, 2.2, 0.25], q: [0, 4.9, 0.14], r: UP, bone: "chest", t: [0.14, 0.6] },
  Cab: { p: [0, 1.3, -1.45], q: [0, 5.45, -0.5], r: UP, bone: "chest", t: [0.1, 0.5] },
  Nose: { p: [0, 1.6, -4.1], q: [0, 5.42, -0.72], r: [0, 0, 0], bone: "chest", t: [0.2, 0.66], via: [0, 0.3, -1.0] },
  Belt: { p: [0, 0.65, -4.4], q: [0, 3.98, -0.56], r: [0, 0, 0], bone: "pelvis", t: [0.16, 0.6], via: [0, 0, -0.9] },
  Head: { p: [0, 1.95, -1.3], q: [0, 6.3, -0.16], r: [0, 0, 0], ride: "Core", bone: "head", t: [0.55, 0.85] },
  Door: { two: true, p: [1.08, 2.05, -1.46], q: [2.16, 5.72, 0], r: [0, 0, 16], bone: "uarm", t: [0.05, 0.72], via: [0.9, 0, 0] },
  Mirror: { two: true, p: [1.08, 2.45, -1.93], q: [2.09, 6.1, -0.45], r: [0, -96, 16], bone: "uarm", t: [0.05, 0.72], via: [0.9, 0, 0] },
  Shoulder: { two: true, p: [0.62, 1.55, -1.3], q: [1.5, 5.85, 0], r: [0, 0, 0], bone: "chest", t: [0.2, 0.6] },
  UpperArm: { two: true, p: [0.62, 1.42, -1.05], q: [1.72, 5.85, 0], r: [-90, 0, 0], bone: "uarm", t: [0.15, 0.68], via: [0.6, 0, -0.6] },
  Forearm: { two: true, p: [0.72, 1.3, -2.3], q: [1.9, 4.6, 0], r: [-90, 0, 0], bone: "farm", t: [0.05, 0.7], via: [0.9, 0.2, -0.7] },
  WheelF: { two: true, p: [0.72, 1.3, -2.3], q: [1.9, 4.6, 0], r: [-90, 0, 0], bone: "farm", t: [0.05, 0.7], via: [0.9, 0.2, -0.7] },
  Hood: { two: true, p: [0.6, 1.9, -3.03], q: [1.04, 6.0, -0.52], r: [0, 90, -13], bone: "chest", t: [0.0, 0.74], via: [0.5, 1.2, -0.4] },
  Hand: { two: true, p: [0.44, 1.25, -3.05], q: [1.9, 3.06, 0], r: [-90, 0, 0], ride: "Forearm", bone: "hand", t: [0.6, 0.86] },
  Knuckle: { two: true, p: [0.95, 0.75, -4.4], q: [1.9, 2.86, -0.52], r: [0, 0, 0], ride: "Forearm", bone: "hand", t: [0.62, 0.9], via: [0, 0, -0.5] },
  Canister: { two: true, p: [1.17, 1.95, -2.28], q: [1.62, 4.1, -0.72], r: [180, 0, 0], ride: "Forearm", bone: "farm", t: [0.5, 0.82], via: [0, 0, -0.4] },
  Barrel: { p: [1.17, 1.95, -2.28], q: [1.62, 3.62, -0.72], r: [180, 0, 0], ride: "Canister", bone: "farm", t: [0.8, 1], via: [0, 0, 0] },
  Stack: { two: true, p: [1.13, 0.95, -0.6], q: [0.92, 5.7, 1.25], r: [158, 0, 8], bone: "chest", t: [0.2, 0.75], via: [0.3, 0, 0.5] },
  Thigh: { two: true, p: [0.5, 0.95, 0.2], q: [0.72, 3.85, 0], r: UP, bone: "thigh", t: [0.1, 0.5] },
  Shin: { two: true, p: [0.5, 0.9, 1.75], q: [0.72, 2.3, 0], r: UP, bone: "shin", t: [0.08, 0.5] },
  WheelM: { two: true, p: [0.5, 0.9, 1.75], q: [0.72, 2.3, 0], r: UP, bone: "shin", t: [0.08, 0.5] },
  WheelR: { two: true, p: [0.5, 0.9, 1.75], q: [0.72, 2.3, 0], r: UP, bone: "shin", t: [0.08, 0.5] },
  Foot: { two: true, p: [0.45, 0.24, 3.35], q: [0.74, 0, 0.1], r: [0, 0, 0], bone: "foot", t: [0.1, 0.55] },
  ToeOut: { two: true, p: [0.45, 0.24, 3.1], q: [0.95, 0, -0.1], r: [0, -14, 0], ride: "Foot", bone: "foot", t: [0.5, 0.75] },
  ToeIn: { two: true, p: [0.45, 0.24, 3.1], q: [0.53, 0, -0.1], r: [0, 14, 0], ride: "Foot", bone: "foot", t: [0.5, 0.75] },
};
const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), ease = (x) => x * x * x * (x * (6 * x - 15) + 10), clamp = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
for (const k in PARTS) { const P = PARTS[k]; P.P = V(P.p); P.Q = V(P.q); P.R = new THREE.Quaternion().setFromEuler(new THREE.Euler(P.r[0] * D, P.r[1] * D, P.r[2] * D, "ZYX")); P.W = V(P.via || [0, 0, 0]); }

// Where each bone has gone from its place at rest, as a matrix in the robot's own space. pose: { bone or boneL: [x, y, z] degrees }, and `at`, the pelvis moved.
export function bones(pose = {}, out = {}) {
  for (const s of ["", "L"]) for (const b in BONES) {
    if (s && !PAIRED.has(b)) continue; const [par, x, y, z] = BONES[b], sx = s ? -1 : 1, a = pose[b + s] || [0, 0, 0], m = out[b + s] || (out[b + s] = new THREE.Matrix4());
    m.makeRotationFromEuler(E1.set(a[0] * D, a[1] * D, a[2] * D, "YXZ")); m.setPosition(x * sx, y, z); m.multiply(M1.makeTranslation(-x * sx, -y, -z));
    if (par) m.premultiply(out[PAIRED.has(par) ? par + s : par]); else if (pose.at) m.premultiply(M1.makeTranslation(pose.at[0], pose.at[1], pose.at[2]));
  }
  return out;
}
const E1 = new THREE.Euler(), M1 = new THREE.Matrix4();
const MIR = new THREE.Matrix4().makeScale(-1, 1, 1), ONE = new THREE.Vector3(1, 1, 1), Qt = new THREE.Quaternion(), to = new THREE.Vector3(), back = new THREE.Matrix4(), mine = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, hosts = [0, 1].map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));
// Where a piece's pivot is and how it is turned, k of the way.
function spot(P, k, B, left, out, deep = 0) {
  const u = ease(clamp((k - P.t[0]) / (P.t[1] - P.t[0]))), sx = left ? -1 : 1, bone = B[P.bone + (left && PAIRED.has(P.bone) ? "L" : "")];
  if (P.ride) { const H = PARTS[P.ride], host = hosts[deep]; spot(H, k, B, left, host, deep + 1); out.p.copy(P.P).sub(H.P); out.p.x *= sx; out.p.applyQuaternion(host.q).add(host.p); out.q.copy(host.q); } else { out.p.copy(P.P); out.p.x *= sx; out.q.identity(); }
  if (!u) return out;
  to.copy(P.Q); Qt.copy(P.R); if (left) { to.x = -to.x; Qt.y = -Qt.y; Qt.z = -Qt.z; }
  to.applyMatrix4(bone); turn.setFromRotationMatrix(bone).multiply(Qt); const arc = 4 * u * (1 - u);
  out.p.lerp(to, u); out.p.x += P.W.x * arc * sx; out.p.y += P.W.y * arc; out.p.z += P.W.z * arc; out.q.slerp(turn, u); return out;
}
const turn = new THREE.Quaternion();
// One piece, k of the way from truck (0) to robot (1), as the matrix its drawing takes. B: from bones().
export function place(name, k, B, left, out) { const P = PARTS[name]; spot(P, k, B, left, mine); out.compose(mine.p, mine.q, ONE); if (left) out.multiply(MIR); return out.multiply(back.makeTranslation(-P.P.x, -P.P.y, -P.P.z)); }
// When each piece locks home on the way up, [how far through, its name], for the sound and the sparks.
export const LATCHES = Object.keys(PARTS).filter(n => !/^(Mirror|WheelF|WheelM|WheelR|SleeperLow|ToeOut|Hood)$/.test(n)).map(n => [PARTS[n].t[1], n]);
// The cannon on the right forearm: the elbow it swings about at rest (the robot's own axes, from the ground), how the upper arm is held to shoot (degrees forward), and how far along the
// forearm and above it the muzzle is once that lies level. js/cannon.js sends the shell from there, js/coppersmith-model.js lays the arm there.
export const SHOOT = { shoulder: [1.72, 5.85], upper: 1.258, lift: 38, out: 1.35, over: 0.72, in: -0.24, drop: 0.22 };
