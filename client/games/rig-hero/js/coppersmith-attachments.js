// Where things are fixed to the Coppersmith: named mounts on his moving bones. The weapons, the cannon, the blows, the sparks and the sounds all ask here, so a new body needs only
// these numbers changed (docs/coppersmith-reskin.md).
//
// bone: which bone it rides on (js/coppersmith-pose.js, BONES; the left arm's and leg's end in L).
// p: where, in the robot's own space as he stands at rest, arms hanging: x to his right, y up from the ground, -z ahead, m. The left ones are written out, not mirrored, so the two sides may differ.
// r: how it is turned there, degrees about x, y, z. s: its size. face: what a weapon's own axes are on it, before r:
//    "grip"  a handle through the fist: its tip (+Y) goes out on the thumb's side, its edge (+X) the way the fingers' second knuckles look (down the arm)
//    "wrist" it goes on from the forearm: its tip (+Y) down the arm, its edge (+X) to the back (+z), so that it leads in a chop
//    "plain" the robot's own axes: +Y up, -Z ahead
import * as THREE from "../vendor/three.module.min.js";

export const ATTACH = {
  shoulderRight: { bone: "chest", p: [1.72, 5.85, 0], face: "plain" }, shoulderLeft: { bone: "chest", p: [-1.72, 5.85, 0], face: "plain" },
  elbowRight: { bone: "farm", p: [1.86, 4.6, 0], face: "plain" }, elbowLeft: { bone: "farmL", p: [-1.86, 4.6, 0], face: "plain" },
  forearmRight: { bone: "farm", p: [1.9, 3.85, -0.5], face: "wrist" }, forearmLeft: { bone: "farmL", p: [-1.9, 3.85, -0.5], face: "wrist" },
  wristRight: { bone: "hand", p: [1.88, 3.02, 0], face: "wrist" }, wristLeft: { bone: "handL", p: [-1.88, 3.02, 0], face: "wrist" },
  handRight: { bone: "hand", p: [1.9, 2.66, -0.02], face: "wrist" }, handLeft: { bone: "handL", p: [-1.9, 2.66, -0.02], face: "wrist" },
  gripRight: { bone: "hand", p: [1.9, 2.5, 0.1], face: "grip" }, gripLeft: { bone: "handL", p: [-1.9, 2.5, 0.1], face: "grip" },
  bladeRight: { bone: "hand", p: [1.9, 2.75, -0.62], face: "wrist" }, bladeLeft: { bone: "handL", p: [-1.9, 2.75, -0.62], face: "wrist" },      // over the back of the fist, clear of the knuckles
  bladeArmRight: { bone: "farm", p: [2.45, 3.35, 0.05], face: "wrist" }, bladeArmLeft: { bone: "farmL", p: [-2.45, 3.35, 0.05], face: "wrist" },      // (worn along the forearm: the hand is free)
  hookRight: { bone: "farm", p: [2.0, 3.1, -0.5], face: "wrist" }, hookLeft: { bone: "farmL", p: [-2.0, 3.1, -0.5], face: "wrist" },
  axeEmitter: { bone: "hand", p: [1.88, 2.98, 0], face: "wrist" },
  shieldMount: { bone: "handL", p: [-1.9, 3.0, -0.75], face: "plain" },
  cannonMuzzle: { bone: "farm", p: [1.62, 3.2, -0.72], face: "wrist" },
  swordStorage: { bone: "pelvis", p: [-1.05, 4.0, 0.35], r: [0, 0, 155], face: "plain" },      // the energy sword's hilt, at his left hip
  backStorage: { bone: "chest", p: [0.35, 5.6, 1.05], r: [0, 90, -24], face: "plain" },      // the broadsword, across his back
  chestCore: { bone: "chest", p: [0, 5.3, -0.9], face: "plain" },
};
const D = Math.PI / 180, V = THREE.Vector3, FACES = {
  plain: () => new THREE.Matrix4(),
  wrist: () => new THREE.Matrix4().makeBasis(new V(0, 0, 1), new V(0, -1, 0), new V(1, 0, 0)),
  grip: left => left ? new THREE.Matrix4().makeBasis(new V(0, -1, 0), new V(1, 0, 0), new V(0, 0, 1)) : new THREE.Matrix4().makeBasis(new V(0, -1, 0), new V(-1, 0, 0), new V(0, 0, -1)),
};
// From the rest pose to the mount, worked out once and again after a change (`refit`).
export function refit() { for (const k in ATTACH) { const A = ATTACH[k], e = A.r || [0, 0, 0], s = A.s || 1; A.rest = new THREE.Matrix4().compose(new V(...A.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D, e[1] * D, e[2] * D, "XYZ")), new V(s, s, s)).multiply(FACES[A.face](/Left$/.test(k))); } }
refit();
// A mount now, in the robot's own space. B: the bones, from js/coppersmith-pose.js.
export const mount = (name, B, out) => out.multiplyMatrices(B[ATTACH[name].bone], ATTACH[name].rest);
// Robot space (the ground under him is y = 0) to the world, as the physics has him.
export function toWorld(v, x, y, z, out) { const m = v.m, p = v.p, h = y - v.cgH; out[0] = p[0] + m[0] * x + m[3] * h + m[6] * z; out[1] = p[1] + m[1] * x + m[4] * h + m[7] * z; out[2] = p[2] + m[2] * x + m[5] * h + m[8] * z; return out; }
// A point of a mounted thing, in the world. at: [x, y, z] on the mount's own axes.
const M = new THREE.Matrix4();
export function point(v, B, name, at, out) { mount(name, B, M); const e = M.elements, [x, y, z] = at; return toWorld(v, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], out); }
// Which mount a weapon is on: [right hand's, left hand's]. The forearm blades may be worn three ways (the wheel changes it: pick them again): out over the closed fists, along the forearms with
// the hands free, or held like a pair of swords.
export const MOUNTS = { fists: ["handRight", "handLeft"], axe: ["axeEmitter"], blades: ["bladeRight", "bladeLeft"], broad: ["gripRight"], energy: ["gripRight"], hooks: ["hookRight", "hookLeft"], shield: ["shieldMount"] };
export const FITS = [{ id: "fist", name: "Over the fists", on: MOUNTS.blades }, { id: "forearm", name: "Along the forearms", on: ["bladeArmRight", "bladeArmLeft"] }, { id: "grip", name: "In the hands", on: ["gripRight", "gripLeft"] }];
export const mountsOf = (w, fit = 0) => w === "blades" ? (FITS[fit] || FITS[0]).on : MOUNTS[w];
