// How the Coppersmith moves when he fights: every blow, every guard and every drawing of a weapon, as a few poses each and the times between them. The physics and the picture both ask
// `Puppet` below, so the steel that is seen is the steel that hits (js/coppersmith-combat.js sweeps it, js/coppersmith-model.js draws it). No numbers of damage here, and no drawing.
//
// A pose is written down the way a fencing master would say it, in angles round his own chest, and the arms find their own way there (two bones and a target: `limb`):
//   R, L   each hand: [round, out, up, way, tip, roll]. round: degrees to the right of straight ahead of his chest; out: m from his spine; up: m above the ground as he stands at rest.
//          way and tip: where the weapon (or the fist) points, degrees to the right and above level; past 90 it points back over his head. roll: which way its edge looks: 0 down, 90 to his left, -90 right.
//          L: "two" puts the left hand on the same handle, and keeps it there.
//   c      the chest: [lean ahead, turn to the right, tip over to the right], degrees. p: the hips: [turn, tip]. All of a blow starts there.
//   at     the hips moved: [right, up, ahead], m. f: how far ahead of its own hip each foot is set, [left, right], m. js/legs.js takes the step.
import * as THREE from "../vendor/three.module.min.js";
import { bones, SHOOT } from "./coppersmith-pose.js";
import { ATTACH } from "./coppersmith-attachments.js";
import { ARM, SHAPE } from "./coppersmith-weapons.js";

const D = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, wrap = a => a - 360 * Math.round(a / 360);
const key = (t, R, L, c, p = [0, 0], at = [0, 0, 0], f = [0, 0]) => ({ t, R, L, c, p, at, f });
// The other hand's: everything left for right.
const flip = k => ({ ...k, R: turnH(k.L), L: turnH(k.R), c: [k.c[0], -k.c[1], -k.c[2]], p: [-k.p[0], -k.p[1]], at: [-k.at[0], k.at[1], k.at[2]], f: [k.f[1], k.f[0]] }), turnH = h => [-h[0], h[1], h[2], -h[3], h[4], -h[5]];

// ---------------------------------------------------------------- how he stands with each
const REST_L = [-16, 1.75, 4.55, 4, 28, -80], STAND = [0.34, -0.3];
export const STANCE = {
  cannon: null,      // (the arm that shoots is laid by js/coppersmith-pose.js, SHOOT)
  fists: key(0, [20, 1.7, 4.85, -8, 30, 84], [-10, 2.0, 4.95, 8, 28, -84], [7, 8, 0], [6, 0], [0, -0.06, 0.04], STAND),
  axe: key(0, [72, 2.2, 4.45, 46, 42, 24], REST_L, [6, 10, 0], [8, 0], [0.04, -0.06, 0.02], STAND),
  blades: key(0, [64, 2.15, 4.3, 46, 16, 60], [-56, 2.2, 4.4, -40, 18, -60], [10, 4, 0], [4, 0], [0, -0.1, 0.06], STAND),
  broad: key(0, [42, 1.5, 4.5, 34, 64, 20], "two", [5, 20, 0], [8, 0], [0, -0.08, 0], [0.42, -0.38]),
  hooks: key(0, [60, 2.05, 4.4, 34, 14, 84], [-54, 2.1, 4.45, -30, 14, -84], [7, 2, 0], [0, 0], [0, -0.06, 0.03], STAND),
  energy: key(0, [70, 2.1, 4.5, 38, 62, 20], REST_L, [6, 12, 0], [8, 0], [0.03, -0.06, 0.02], STAND),
  shield: key(0, [30, 1.6, 4.5, -6, 22, 84], [-22, 1.95, 4.7, 30, 8, -90], [7, -4, 0], [-6, 0], [0, -0.07, 0.03], [0.26, -0.18]),
};
// The left arm with the shield up, over whatever else he does.
export const GUARDED = { L: [-9, 2.15, 4.55, 62, 12, -90], c: [9, 0, 0], at: [0, -0.16, 0.08] }, PARRY = key(0, [22, 1.75, 5.1, -72, 14, 8], "two", [4, 4, 0], [0, 0], [0, -0.16, -0.04], [0.26, -0.26]);

// ---------------------------------------------------------------- the blows
// hit: from when to when the steel hurts. hold: where a key that is kept down keeps it. next: from when the next blow may begin. at: when what it sends off leaves (a wave, a ring). from: where in its own time it starts when it follows another.
const S = STANCE, cut = (w, o) => ({ ...o, keys: [{ ...S[w], t: 0 }, ...o.keys, { ...S[w], t: o.over }] }), other = (c, w) => ({ ...c, keys: c.keys.map(flip) });
const OFF = [-34, 1.6, 4.7, -24, 30, -80], BACKL = [-62, 1.75, 4.5, -40, 10, -80];
export const CLIPS = {
  // fists: the whole side of him goes in behind each
  jab: cut("fists", { over: 0.5, hit: [0.1, 0.2], next: 0.26, from: 0.02, keys: [key(0.08, [26, 1.6, 4.8, -14, 30, 84], [-34, 1.45, 4.75, 10, 8, -84], [4, -18, 0], [-8, 0], [0, -0.05, -0.1], STAND), key(0.18, [34, 1.5, 4.9, -24, 34, 84], [-16, 2.7, 3.95, -22, -24, -84], [22, 26, 4], [12, 3], [0, -0.3, 0.4], [0.59, -0.3]), key(0.24, [34, 1.5, 4.9, -24, 34, 84], [-16, 2.62, 4, -22, -24, -84], [20, 24, 4], [11, 3], [0, -0.28, 0.38], [0.59, -0.3])] }),
  cross: cut("fists", { over: 0.62, hit: [0.17, 0.29], next: 0.36, from: 0.04, keys: [key(0.13, [52, 1.35, 4.9, -36, 12, 84], [-12, 2.0, 5.0, 4, 30, -84], [2, 34, 3], [16, 2], [0.08, -0.04, -0.16], [0.43, -0.3]), key(0.26, [12, 2.78, 3.75, 28, -28, 84], [-38, 1.45, 5.0, 24, 36, -84], [26, -34, -5], [-18, -4], [-0.06, -0.38, 0.5], [0.43, 0.11]), key(0.34, [12, 2.68, 3.8, 28, -28, 84], [-38, 1.45, 5.0, 24, 36, -84], [25, -33, -5], [-18, -4], [-0.06, -0.36, 0.48], [0.43, 0.11])] }),
  hookL: cut("fists", { over: 0.6, hit: [0.15, 0.3], next: 0.36, from: 0.03, keys: [key(0.13, [20, 1.6, 5.0, 0, 34, 84], [-72, 2.1, 4.5, -40, -6, -60], [8, -36, -4], [-16, -3], [-0.1, -0.14, 0], STAND), key(0.22, [30, 1.5, 5.0, -16, 36, 84], [-22, 2.5, 3.9, 40, -18, -60], [20, 10, 3], [6, 2], [0, -0.3, 0.3], [0.51, -0.17]), key(0.31, [36, 1.5, 5.0, -24, 36, 84], [10, 2.15, 4.2, 78, -4, -60], [16, 38, 6], [18, 4], [0.08, -0.24, 0.3], [0.51, -0.17])] }),
  upper: cut("fists", { over: 0.82, hit: [0.24, 0.4], next: 0.56, from: 0.05, keys: [key(0.2, [44, 1.75, 2.95, 4, -52, 40], [-16, 1.8, 5.2, 8, 36, -84], [24, 36, 6], [16, 4], [0.1, -0.5, -0.02], [0.48, -0.33]), key(0.32, [14, 2.35, 3.7, 14, 10, 150], [-30, 1.5, 5.0, 16, 34, -84], [14, -12, -2], [-8, -2], [0, -0.28, 0.4], [0.48, 0.13]), key(0.44, [2, 1.75, 7.0, 20, 76, 180], [-44, 1.5, 4.7, 24, 30, -84], [-10, -34, -5], [-18, -4], [-0.06, 0.1, 0.42], [0.48, 0.13])] }),
  // the axe: slower to start, and it takes him with it
  chopR: cut("axe", { over: 1.06, hit: [0.36, 0.56], next: 0.7, from: 0.1, keys: [key(0.32, [66, 1.9, 7.0, 76, 62, 50], [-20, 2.1, 5.0, 10, 24, -80], [-6, 44, 5], [20, 3], [0.14, 0.02, -0.16], [0.48, -0.44]), key(0.45, [24, 2.5, 5.1, 20, -8, 55], OFF, [16, -2, -2], [-4, -2], [0.02, -0.32, 0.3], [0.48, -0.03]), key(0.56, [-20, 2.1, 3.5, -38, -44, 60], BACKL, [26, -40, -7], [-20, -4], [-0.1, -0.5, 0.46], [0.48, 0.21]), key(0.7, [-26, 1.9, 3.45, -58, -44, 64], BACKL, [24, -45, -7], [-22, -4], [-0.1, -0.48, 0.42], [0.48, 0.21])] }),
  chopL: cut("axe", { over: 1.06, hit: [0.34, 0.54], next: 0.7, from: 0.08, keys: [key(0.3, [-38, 1.75, 6.5, -70, 58, -50], [-60, 1.7, 4.3, -30, 0, -80], [-2, -42, -4], [-20, -3], [-0.12, 0, -0.1], [0.17, 0.24]), key(0.43, [12, 2.5, 4.9, -2, -10, -60], OFF, [16, 2, 2], [0, 0], [0, -0.32, 0.3], [0.43, 0.11]), key(0.54, [54, 2.3, 3.7, 46, -36, -66], [-14, 1.6, 4.8, 10, 24, -80], [22, 38, 6], [18, 4], [0.12, -0.46, 0.4], [0.51, -0.17]), key(0.68, [62, 2.1, 3.7, 66, -34, -70], [-14, 1.6, 4.8, 10, 24, -80], [20, 43, 6], [20, 4], [0.12, -0.42, 0.36], [0.51, -0.17])] }),
  axesweep: cut("axe", { over: 1.24, hit: [0.42, 0.68], next: 0.84, from: 0.14, keys: [key(0.38, [78, 2.25, 4.6, 104, -4, 90], [-10, 2.0, 4.9, 20, 20, -80], [8, 52, 6], [24, 4], [0.16, -0.2, -0.1], [0.43, -0.44]), key(0.54, [22, 2.6, 3.9, 14, -26, 90], OFF, [26, -2, 0], [-2, 0], [0, -0.5, 0.34], [0.51, -0.17]), key(0.68, [-24, 2.2, 4.0, -66, -20, 90], BACKL, [20, -54, -6], [-26, -4], [-0.12, -0.46, 0.34], [0.51, 0.16]), key(0.84, [-32, 1.95, 4.3, -104, -2, 90], BACKL, [14, -62, -6], [-28, -4], [-0.12, -0.36, 0.26], [0.51, 0.16])] }),
  smash: cut("axe", { over: 1.5, hit: [0.6, 0.78], next: 1.16, from: 0.12, blast: 0.74, keys: [key(0.34, [30, 1.5, 7.2, 20, 110, 0], [-14, 1.5, 7.1, 20, 100, 0], [-10, 12, 0], [6, 0], [0, 0.06, -0.14], [0.43, -0.44]), key(0.52, [14, 1.15, 7.9, 6, 150, 0], [-12, 1.2, 7.7, 10, 120, 0], [-20, 6, 0], [4, 0], [0, 0.1, -0.26], [0.43, -0.44]), key(0.66, [8, 2.4, 6.1, 0, 20, 0], [-20, 2.0, 5.4, 6, 20, 0], [12, 0, 0], [0, 0], [0, -0.2, 0.3], [0.69, -0.17]), key(0.76, [4, 2.35, 3.3, 0, -62, 0], [-30, 1.9, 3.9, 0, -20, -40], [40, -6, 0], [-4, 0], [0, -0.72, 0.56], [0.69, -0.17]), key(1.02, [4, 2.25, 3.35, 0, -60, 0], [-30, 1.9, 3.9, 0, -20, -40], [38, -5, 0], [-4, 0], [0, -0.7, 0.5], [0.69, -0.17])] }),
  // the blades: quick, low, always on the way to the next
  slashR: cut("blades", { over: 0.58, hit: [0.13, 0.28], next: 0.3, from: 0.03, keys: [key(0.11, [62, 2.05, 6.2, 50, 50, 60], [-26, 1.95, 4.4, -14, 16, -60], [4, 32, 4], [14, 2], [0.08, -0.06, -0.08], STAND), key(0.19, [20, 2.6, 4.7, 4, -22, 62], [-40, 1.8, 4.3, -40, 4, -60], [20, -6, -2], [-4, -2], [0, -0.32, 0.34], [0.3, 0.24]), key(0.28, [-24, 2.2, 3.7, -50, -38, 66], [-56, 1.8, 4.3, -66, -6, -60], [22, -38, -5], [-18, -3], [-0.08, -0.38, 0.4], [0.3, 0.32]), key(0.34, [-26, 2.1, 3.7, -58, -38, 66], [-56, 1.8, 4.3, -66, -6, -60], [21, -40, -5], [-18, -3], [-0.08, -0.36, 0.38], [0.3, 0.32])] }),
  stab: cut("blades", { over: 0.68, hit: [0.16, 0.32], next: 0.38, from: 0.04, keys: [key(0.14, [68, 1.45, 4.5, -32, 0, 70], [-16, 2.1, 4.9, 0, 20, -60], [4, 40, 2], [18, 2], [0.06, -0.14, -0.16], [0.51, -0.44]), key(0.27, [8, 2.8, 3.95, 20, -22, 74], [-62, 1.8, 4.4, -70, 0, -60], [28, -28, -3], [-16, -3], [-0.04, -0.52, 0.72], [0.85, -0.3]), key(0.36, [8, 2.74, 3.95, 20, -22, 74], [-62, 1.8, 4.4, -70, 0, -60], [27, -27, -3], [-16, -3], [-0.04, -0.5, 0.7], [0.85, -0.3])] }),
  crossed: cut("blades", { over: 0.82, hit: [0.24, 0.42], next: 0.5, from: 0.05, keys: [key(0.2, [76, 2.2, 6.3, 64, 40, 64], [-76, 2.2, 6.3, -64, 40, -64], [-12, 0, 0], [0, 0], [0, 0.04, -0.2], STAND), key(0.31, [30, 2.6, 4.9, 6, -18, 70], [-30, 2.6, 4.7, -6, -24, -70], [18, 0, 0], [0, 0], [0, -0.34, 0.36], [0.56, 0.11]), key(0.42, [-14, 2.2, 4.1, -52, -26, 74], [14, 2.35, 3.8, 52, -32, -74], [26, 0, 0], [0, 0], [0, -0.44, 0.46], [0.56, 0.11]), key(0.52, [-18, 2.1, 4.1, -60, -24, 74], [18, 2.25, 3.8, 60, -30, -74], [25, 0, 0], [0, 0], [0, -0.42, 0.44], [0.56, 0.11])] }),
  spin: cut("blades", { over: 1.28, hit: [0.24, 0.94], next: 1.04, from: 0.06, whirl: true, keys: [key(0.24, [52, 2.0, 4.3, 60, -12, 84], [-26, 2.1, 4.4, 30, -10, 84], [12, 44, 4], [22, 2], [0, -0.3, 0], [0.17, -0.17]), key(0.44, [74, 2.55, 3.8, 82, -22, 88], [-74, 2.55, 3.8, -82, -22, 92], [14, -70, 0], [0, 0], [0, -0.52, 0], [0.17, -0.17]), key(0.8, [74, 2.55, 3.8, 82, -22, 88], [-74, 2.55, 3.8, -82, -22, 92], [14, -290, 0], [-8, 0], [0, -0.52, 0], [0.17, -0.17]), key(1.0, [46, 2.2, 4.1, 30, -4, 70], [-50, 2.2, 4.1, -50, -4, -70], [12, -382, -4], [-16, -2], [0, -0.34, 0], [0.17, -0.17])] }),
  // the broadsword: both hands, and the weight of it carries on
  sweepL: cut("broad", { over: 1.42, hit: [0.48, 0.76], next: 0.94, from: 0.16, hold: 0.4, keys: [key(0.4, [44, 1.5, 4.9, 92, 20, 84], "two", [2, 50, 6], [24, 4], [0.18, -0.16, -0.18], [0.51, -0.49]), key(0.61, [10, 1.9, 4.15, 8, -19, 90], "two", [20, 0, 0], [0, 0], [0, -0.46, 0.28], [0.59, -0.22]), key(0.76, [-22, 1.65, 4.3, -64, -14, 92], "two", [16, -46, -6], [-24, -4], [-0.14, -0.4, 0.3], [0.59, 0.11]), key(0.96, [-30, 1.4, 4.6, -112, 6, 92], "two", [10, -58, -7], [-28, -5], [-0.16, -0.28, 0.2], [0.59, 0.11])] }),
  sweepR: cut("broad", { over: 1.42, hit: [0.46, 0.74], next: 0.94, from: 0.14, hold: 0.38, keys: [key(0.38, [-26, 1.45, 4.9, -96, 16, -86], "two", [4, -50, -6], [-24, -4], [-0.16, -0.16, -0.1], [0.43, 0.11]), key(0.59, [10, 1.9, 4.15, -6, -19, -90], "two", [20, 0, 0], [0, 0], [0, -0.46, 0.28], [0.56, -0.03]), key(0.74, [32, 1.75, 4.3, 62, -14, -92], "two", [16, 44, 6], [24, 4], [0.14, -0.4, 0.28], [0.59, -0.25]), key(0.94, [44, 1.55, 4.6, 106, 6, -92], "two", [10, 56, 7], [28, 5], [0.16, -0.28, 0.18], [0.59, -0.25])] }),
  fell: cut("broad", { over: 1.66, hit: [0.62, 0.84], next: 1.24, from: 0.16, hold: 0.52, blast: 0.8, keys: [key(0.32, [14, 1.45, 6.6, 2, 84, 0], "two", [-8, 4, 0], [4, 0], [0, 0.02, -0.14], [0.48, -0.44]), key(0.54, [6, 1.15, 7.75, 0, 136, 0], "two", [-20, 2, 0], [0, 0], [0, 0.1, -0.3], [0.48, -0.44]), key(0.7, [4, 2.0, 6.5, 0, 34, 0], "two", [10, 0, 0], [0, 0], [0, -0.14, 0.26], [0.77, -0.17]), key(0.81, [2, 1.95, 4.0, 0, -36, 0], "two", [34, -2, 0], [0, 0], [0, -0.64, 0.56], [0.77, -0.17]), key(1.1, [2, 1.9, 4.05, 0, -35, 0], "two", [32, -2, 0], [0, 0], [0, -0.62, 0.5], [0.77, -0.17])] }),
  cleave: cut("broad", { over: 1.72, hit: [0.62, 0.96], next: 1.2, from: 0.1, hold: 0.52, keys: [key(0.5, [48, 1.45, 5.3, 112, 30, 80], "two", [-4, 62, 8], [32, 5], [0.24, -0.3, -0.3], [0.69, -0.6]), key(0.77, [10, 1.95, 4.1, 10, -20, 90], "two", [22, 0, 0], [0, 0], [0, -0.52, 0.4], [0.69, -0.17]), key(0.95, [-22, 1.65, 4.3, -70, -12, 92], "two", [16, -56, -8], [-30, -5], [-0.18, -0.44, 0.42], [0.69, 0.24]), key(1.2, [-30, 1.4, 4.8, -126, 14, 92], "two", [6, -70, -9], [-34, -6], [-0.2, -0.28, 0.26], [0.69, 0.24])] }),
  thrust: cut("broad", { over: 1.3, hit: [0.44, 0.66], next: 0.92, from: 0.12, keys: [key(0.36, [42, 1.35, 4.5, -36, -2, 80], "two", [2, 42, 4], [20, 2], [0.12, -0.18, -0.3], [0.56, -0.52]), key(0.58, [4, 2.2, 4.25, 14, -19, 84], "two", [26, -14, -2], [-10, -2], [-0.02, -0.56, 0.74], [0.95, -0.35]), key(0.78, [4, 2.1, 4.25, 14, -18, 84], "two", [25, -13, -2], [-10, -2], [-0.02, -0.54, 0.7], [0.95, -0.35])] }),
  // the energy sword: one hand, the other out for balance; the big ones with two
  cutR: cut("energy", { over: 0.92, hit: [0.25, 0.44], next: 0.54, from: 0.08, hold: 0.22, keys: [key(0.22, [62, 2.0, 6.7, 58, 66, 52], [-22, 2.0, 5.0, 8, 26, -80], [-4, 40, 5], [18, 3], [0.12, 0, -0.14], [0.46, -0.41]), key(0.34, [22, 2.55, 5.0, 10, -12, 62], OFF, [16, -2, -2], [-2, -1], [0, -0.3, 0.28], [0.46, -0.03]), key(0.44, [-20, 2.15, 3.9, -52, -32, 68], BACKL, [20, -42, -6], [-20, -4], [-0.1, -0.4, 0.36], [0.46, 0.19]), key(0.56, [-26, 2.0, 3.95, -78, -26, 72], BACKL, [18, -48, -6], [-22, -4], [-0.1, -0.36, 0.32], [0.46, 0.19])] }),
  cutL: cut("energy", { over: 0.92, hit: [0.25, 0.44], next: 0.54, from: 0.07, hold: 0.22, keys: [key(0.22, [-34, 1.6, 4.6, -104, -2, -84], [-64, 1.7, 4.4, -40, 0, -80], [8, -44, -5], [-20, -3], [-0.12, -0.2, -0.06], [0.25, 0.19]), key(0.34, [14, 2.55, 4.1, -6, -24, -88], OFF, [20, 0, 2], [0, 1], [0, -0.38, 0.28], [0.43, 0.05]), key(0.44, [56, 2.5, 4.9, 48, -2, -90], [-12, 1.7, 4.8, 12, 24, -80], [12, 40, 6], [20, 4], [0.12, -0.26, 0.28], [0.48, -0.19]), key(0.56, [66, 2.3, 5.5, 84, 22, -88], [-12, 1.7, 4.8, 12, 24, -80], [6, 46, 6], [22, 4], [0.12, -0.16, 0.22], [0.48, -0.19])] }),
  cutD: cut("energy", { over: 1.1, hit: [0.36, 0.54], next: 0.74, from: 0.08, hold: 0.3, keys: [key(0.32, [12, 1.2, 7.6, 4, 128, 0], "two", [-16, 6, 0], [4, 0], [0, 0.08, -0.22], [0.43, -0.38]), key(0.44, [8, 2.2, 6.3, 0, 30, 0], "two", [8, 0, 0], [0, 0], [0, -0.14, 0.22], [0.64, -0.17]), key(0.53, [4, 2.05, 4.0, 0, -40, 0], "two", [32, -2, 0], [0, 0], [0, -0.56, 0.46], [0.64, -0.17]), key(0.72, [4, 2.0, 4.0, 0, -40, 0], "two", [30, -2, 0], [0, 0], [0, -0.54, 0.42], [0.64, -0.17])] }),
  wave: cut("energy", { over: 1.3, hit: [0.5, 0.74], next: 0.96, from: 0.08, hold: 0.42, emit: 0.62, keys: [key(0.4, [66, 2.0, 5.9, 96, 44, 70], [-16, 2.1, 5.0, 16, 22, -80], [-6, 54, 7], [26, 4], [0.2, -0.2, -0.26], [0.61, -0.54]), key(0.62, [18, 2.6, 4.7, 8, -12, 88], OFF, [20, -2, 0], [0, 0], [0, -0.44, 0.36], [0.66, -0.17]), key(0.75, [-22, 2.2, 4.5, -62, -6, 92], BACKL, [14, -52, -7], [-28, -5], [-0.14, -0.36, 0.36], [0.66, 0.19]), key(0.94, [-30, 1.95, 4.9, -104, 14, 92], BACKL, [6, -62, -8], [-32, -5], [-0.16, -0.24, 0.24], [0.66, 0.19])] }),
  quake: cut("energy", { over: 2.1, hit: [0.66, 0.9], next: 1.66, from: 0.08, hold: 0.56, emit: 0.84, blast: 0.84, keys: [key(0.34, [16, 1.4, 6.9, 4, 90, 0], "two", [-10, 4, 0], [4, 0], [0, 0.04, -0.16], [0.56, -0.44]), key(0.58, [6, 1.1, 7.95, 0, 118, 0], "two", [-24, 2, 0], [0, 0], [0, 0.16, -0.34], [0.56, -0.44]), key(0.74, [4, 2.1, 6.5, 0, 24, 0], "two", [14, 0, 0], [0, 0], [0, -0.2, 0.34], [0.82, -0.17]), key(0.85, [2, 1.9, 3.35, 0, -52, 0], "two", [42, -2, 0], [0, 0], [0, -0.85, 0.6], [0.82, -0.17]), key(1.5, [2, 1.85, 3.4, 0, -50, 0], "two", [40, -2, 0], [0, 0], [0, -0.83, 0.54], [0.82, -0.17])] }),
  // the shield goes in with his shoulder behind it
  bash: cut("shield", { over: 0.78, hit: [0.17, 0.34], next: 0.48, from: 0.04, keys: [key(0.15, [34, 1.6, 4.6, -10, 24, 84], [-40, 1.6, 4.8, 44, 12, -90], [2, -34, -3], [-16, -2], [-0.08, -0.12, -0.16], [0.43, -0.35]), key(0.27, [48, 1.5, 4.6, -30, 20, 84], [-10, 2.65, 4.0, 28, -6, -90], [24, 24, 4], [12, 3], [0.02, -0.42, 0.66], [0.87, -0.38]), key(0.38, [48, 1.5, 4.6, -30, 20, 84], [-10, 2.55, 4.05, 28, -6, -90], [22, 22, 4], [11, 3], [0.02, -0.4, 0.62], [0.87, -0.38])] }),
};
{ const K = CLIPS.spin.keys, e = K[K.length - 1]; e.c = [e.c[0], e.c[1] - 360, e.c[2]]; }      // (all the way round, and not back again)
CLIPS.straight = { ...CLIPS.cross, next: 0.5 };
CLIPS.slashL = { ...CLIPS.slashR, keys: CLIPS.slashR.keys.map((k, i, a) => i && i < a.length - 1 ? flip(k) : k) };
// Bringing one out: from 0 (bare hands) to 1 (as he stands with it). `take`: from when it is in the hand and not where it is kept.
const FREE = key(0, [26, 1.75, 4.5, -2, 24, 84], REST_L, [5, 4, 0], [4, 0], [0, -0.05, 0], STAND), draw = (w, take, ...keys) => ({ take, keys: [FREE, ...keys, { ...S[w], t: 1 }] });
export const DRAWS = {
  axe: draw("axe", 0, key(0.35, [14, 2.05, 5.0, -30, 62, 60], REST_L, [3, 14, 2], [6, 0], [0, -0.04, -0.04], STAND), key(0.72, [22, 2.1, 5.1, -18, 68, 50], REST_L, [2, 18, 3], [8, 0], [0.03, -0.02, -0.06], STAND)),
  blades: draw("blades", 0, key(0.5, [58, 2.2, 3.9, 50, -30, 70], [-58, 2.2, 3.9, -50, -30, -70], [12, 0, 0], [0, 0], [0, -0.16, 0.06], STAND)),
  broad: draw("broad", 0.36, key(0.34, [112, 1.05, 7.0, 150, 66, 100], [-26, 1.8, 4.6, 0, 20, -80], [-4, 26, 4], [14, 2], [0.06, 0, -0.1], [0.24, -0.2]), key(0.62, [40, 1.7, 7.3, 40, 96, 40], [-20, 1.9, 5.3, 20, 50, -60], [-6, 20, 3], [10, 2], [0.04, 0.02, -0.12], [0.24, -0.2])),
  energy: draw("energy", 0.34, key(0.32, [-52, 1.35, 4.15, -120, -18, 60], [-70, 1.5, 4.2, -30, 0, -80], [10, -26, -4], [-10, 0], [0, -0.1, 0], STAND), key(0.66, [24, 2.1, 5.2, 10, 72, 50], REST_L, [4, 16, 2], [8, 0], [0.03, -0.04, -0.02], STAND)),
  fists: draw("fists", 0, key(0.5, [12, 2.1, 5.2, -36, 48, 84], [-12, 2.1, 5.2, 36, 48, -84], [2, 0, 0], [0, 0], [0, -0.02, -0.05], STAND)),
  hooks: draw("hooks", 0), shield: draw("shield", 0, key(0.45, [30, 1.6, 4.5, -6, 22, 84], [-50, 2.3, 4.9, -20, 30, -90], [5, 14, 2], [6, 0], [0, -0.05, -0.02], STAND)), cannon: null,
};
// The hooks: arms out as they fly, then the haul, and the yank to one side.
const THROWN = key(0, [14, 2.6, 4.6, 0, -6, 84], [-14, 2.6, 4.6, 0, -6, -84], [16, 0, 0], [0, 0], [0, -0.24, 0.3], [0.44, -0.2]), COCKED = key(0, [40, 1.5, 4.9, -6, 8, 84], [-40, 1.5, 4.9, 6, 8, -84], [-4, 0, 0], [0, 0], [0, -0.06, -0.12], STAND);
const HAULED = key(0, [22, 1.75, 4.1, -4, 4, 84], [-22, 1.9, 4.2, 4, 4, -84], [-16, 0, 0], [0, 0], [0, -0.42, -0.34], [0.55, -0.1]), YANKED = key(0, [62, 1.9, 4.4, -46, 4, 84], [30, 1.9, 4.3, -52, 4, -84], [-6, 58, 8], [28, 4], [0.3, -0.34, -0.1], [0.3, -0.34]);

// ---------------------------------------------------------------- between the keys
// Every number of a clip on a curve of its own that never runs past a key (Fritsch and Carlson's), so an arm stops where it is told to.
const N = 22, flat = (k, o, i) => { const two = k.L === "two"; o.set(k.R, i); o.set(two ? k.R : k.L, i + 6); o.set(k.c, i + 12); o.set(k.p, i + 15); o.set(k.at, i + 17); o.set(k.f, i + 20); return two ? 1 : 0; };
function make(C) {
  const K = C.keys, n = K.length, T = new Float64Array(n), V = new Float64Array(n * N), S_ = new Float64Array(n * N), two = new Float64Array(n); K.forEach((k, i) => { T[i] = k.t; two[i] = flat(k, V, i * N); });
  // (the left hand coming off a handle, or to it, goes from where the other one is)
  for (let j = 0; j < N; j++) { const d = i => (V[(i + 1) * N + j] - V[i * N + j]) / (T[i + 1] - T[i]); for (let i = 1; i < n - 1; i++) { const a = d(i - 1), b = d(i); S_[i * N + j] = a * b <= 0 ? 0 : 2 * a * b / (a + b) * (Math.min(Math.abs(a), Math.abs(b)) * 3 > Math.abs(2 * a * b / (a + b)) ? 1 : 0.8); } }
  C.T = T; C.V = V; C.S = S_; C.two = two; return C;
}
export function sample(C, t, out) {
  if (!C.T) make(C); const T = C.T, V = C.V, S_ = C.S, n = T.length; if (t <= T[0] || n < 2) { for (let j = 0; j < N; j++) out[j] = V[j]; out.two = C.two[0]; return out; } let i = 0; while (i < n - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = clamp((t - T[i]) / h, 0, 1), u2 = u * u, u3 = u2 * u, a = i * N, b = a + N;
  for (let j = 0; j < N; j++) out[j] = V[a + j] * (2 * u3 - 3 * u2 + 1) + S_[a + j] * h * (u3 - 2 * u2 + u) + V[b + j] * (3 * u2 - 2 * u3) + S_[b + j] * h * (u3 - u2); out.two = mix(C.two[i], C.two[i + 1], u); return out;
}
for (const k in CLIPS) make(CLIPS[k]); for (const k in DRAWS) if (DRAWS[k]) make(DRAWS[k]); const still = k => make({ keys: [k] }), STILL = {}; for (const w in S) if (S[w]) STILL[w] = still(S[w]); const HOOKS = { thrown: still(THROWN), cocked: still(COCKED), hauled: still(HAULED), yanked: still(YANKED) }, PARRIED = still(PARRY);

// ---------------------------------------------------------------- the old ones, by the joint: the cannon's guard, and a rig in both hands (the owner knows these; they are as they were)
export const PUNCH = { back: 0.16, hit: 0.27, over: 0.6 }, GRAB = { reach: 0.34, lift: 0.95 }, TOSS = { go: 0.26, over: 0.6 };
const JOINTS = ["chest", "head", "uarm", "farm", "hand", "uarmL", "farmL", "handL"], GUARD = { chest: [-3, 0, 0], head: [0, 0, 0], hand: [0, 0, 0], handL: [0, 0, 0], uarm: [SHOOT.lift, 0, 4], farm: [90 - SHOOT.lift, 0, 0], uarmL: [22, 0, -11], farmL: [72, 0, 0] };

// ---------------------------------------------------------------- the puppet
const SH = [1.72, 5.85, 0], WR = [1.86, 3.05, 0], EL = [1.86, 4.6, 0], L1 = Math.hypot(0.14, 1.25), L2 = 1.55, v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion(), m4 = () => new THREE.Matrix4();
const X = v3(), Y = v3(), Z = v3(), A = v3(), C_ = v3(), M = m4(), M2 = m4(), Q = q4(), qa = q4(), E1 = new THREE.Euler();
// (turning what a hand holds into how the hand is turned)
const GRIPQ = [0, 1].map(l => [ATTACH.handRight, l ? ATTACH.gripLeft : ATTACH.gripRight].map((m, g) => q4().setFromRotationMatrix(g ? m.rest : ATTACH.handRight.rest).invert())), HOLDS = [0, 1].map(l => [l ? ATTACH.handLeft : ATTACH.handRight, l ? ATTACH.gripLeft : ATTACH.gripRight].map(m => new THREE.Vector3(m.p[0] - (l ? -1 : 1) * WR[0], m.p[1] - WR[1], m.p[2])));
function aimQ(way, tip, roll, out) { const a = way * D, e = tip * D, r = roll * D, sa = Math.sin(a), ca = Math.cos(a), se = Math.sin(e), ce = Math.cos(e), sr = Math.sin(r), cr = Math.cos(r); Y.set(sa * ce, se, -ca * ce); X.set(sa * se * cr - ca * sr, -ce * cr, -ca * se * cr - sa * sr); Z.crossVectors(X, Y); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); }
// A straight limb from `from` to `to`, its own front as near `front` as it goes, for one that rests from `a` to `b` with its front ahead.
const R1 = m4(), R2 = m4();
function frame(out, from, to, front) { Y.subVectors(from, to).normalize(); Z.copy(front).addScaledVector(Y, -front.dot(Y)).normalize().negate(); X.crossVectors(Y, Z); return out.makeBasis(X, Y, Z); }
const LIMBS = [0, 1].map(l => { const s = l ? -1 : 1, a = new THREE.Vector3(s * SH[0], SH[1], 0), e = new THREE.Vector3(s * EL[0], EL[1], 0), w = new THREE.Vector3(s * WR[0], WR[1], 0), f = new THREE.Vector3(0, 0, -1); return { a, e, w, up: frame(m4(), a, e, f).transpose(), fore: frame(m4(), e, w, f).transpose() }; });
const lay = (out, rest, inv, from, to, front) => { frame(out, from, to, front).multiply(inv).multiply(M2.makeTranslation(-rest.x, -rest.y, -rest.z)); const e = out.elements; e[12] += from.x; e[13] += from.y; e[14] += from.z; return out; };

const arm = () => ({ h: v3(), q: q4(), e: v3() });
export class Puppet {
  constructor() {
    this.B = {}; this.fk = {}; this.pose = {}; this.now = [arm(), arm()]; this.want = [arm(), arm()]; this.off = [arm(), arm()]; this.body = new Float64Array(12); this.go = new Float64Array(12); this.gap = new Float64Array(12); this.fade = 0; this.T = 0.2; this.set = false; this.s = new Float64Array(N); this.s2 = new Float64Array(N); this.tag = ""; this.bob = 0; this.run = 0; this.t = 0; this.feet = [0, 0];
    for (const j of JOINTS) this.pose[j] = [0, 0, 0]; this.pose.pelvis = [0, 0, 0]; this.pose.at = [0, 0, 0]; this.joint = Object.fromEntries(JOINTS.map(j => [j, [0, 0, 0]]));
  }
  // A new thing begins: whatever is left between where he is and where it has him is let go over `T` seconds, so nothing jumps.
  blend(T = 0.16) { this.fade = 1; this.T = T; this.fresh = true; }

  // The joints of the old poses. yaw, el: where the gun looks, degrees.
  _old(f, yaw, el) {
    const W = this.joint, put = (j, x, y = 0, z = 0) => { const w = W[j]; w[0] = x; w[1] = y; w[2] = z; }, arms = (x, z, k) => { put("uarm", x, 0, z); put("uarmL", x, 0, -z); put("farm", k); put("farmL", k); }, t = f.t; for (const j of JOINTS) for (let i = 0; i < 3; i++) W[j][i] = GUARD[j][i]; const k0 = f.kick || 0;
    W.chest[1] = 0; W.farm[0] += el + 16 * k0; W.uarm[0] -= 10 * k0; W.chest[0] += 5 * k0; W.uarmL[0] += this.bob * -20; W.farmL[0] += Math.max(0, -this.bob) * 12;
    if (f.mode === "grab") { const k = smooth(0, GRAB.reach, t); arms(mix(30, 74, k), mix(14, 10, k), mix(50, 22, k)); W.chest[0] = -16 * k; }
    else if (f.mode === "hold") { const k = smooth(0, GRAB.lift, t); arms(mix(74, 158, k), mix(10, 12, k), mix(22, 24, k)); W.chest[0] = mix(-16, 4, k); }
    else if (f.mode === "throw" || f.mode === "back" && f.threw) { const k = smooth(0.06, TOSS.go, t), o = f.mode === "back" ? smooth(TOSS.go, TOSS.over, t) : 0, w = smooth(0, 0.1, t) * (1 - k); arms(mix(mix(158, 172, w), 72, k), 10, mix(24, 4, k)); W.chest[0] = mix(4 + 12 * w, -26, k); if (o) for (const j of JOINTS) for (let i = 0; i < 3; i++) W[j][i] = mix(W[j][i], GUARD[j][i], o); }
    const B = bones({ uarm: W.uarm, farm: W.farm, hand: W.hand, uarmL: W.uarmL, farmL: W.farmL, handL: W.handL }, this.fk);
    for (let l = 0; l < 2; l++) { const o = this.want[l], s = l ? "L" : "", x = l ? -1 : 1; o.h.set(x * WR[0], WR[1], 0).applyMatrix4(B["farm" + s]); o.e.set(x * EL[0], EL[1], 0).applyMatrix4(B["uarm" + s]); o.q.setFromRotationMatrix(B["hand" + s]); }
    const g = this.go; g[0] = W.chest[0]; g[1] = 0; g[2] = 0; g[3] = g[4] = g[5] = g[6] = g[7] = 0; g[8] = g[9] = 0;
    if (f.mode === "hold" || f.mode === "throw") { g[6] = -0.05; g[8] = 0.2; g[9] = -0.2; }
  }
  // A hand from six numbers. held: how it is to be turned: 0 the fist, 1 a handle
  _hand(o, l, s, i, grip, two) {
    const a = s[i] * D; o.h.set(Math.sin(a) * s[i + 1], s[i + 2], -Math.cos(a) * s[i + 1]); aimQ(s[i + 3], s[i + 4], s[i + 5], Q); A.set(0, 1, 0).applyQuaternion(Q); if (two) o.h.addScaledVector(A, -two); o.q.copy(Q).multiply(GRIPQ[l][grip ? 1 : 0]); o.h.sub(C_.copy(HOLDS[l][grip ? 1 : 0]).applyQuaternion(o.q));
    // the elbow: down and out behind a handle; behind the fist itself when that is what strikes, so that forearm, wrist and weapon are one line
    const x = l ? -1 : 1; if (grip) o.e.set(x * 2.5, Math.min(4.4, o.h.y - 0.9) + Math.max(0, o.h.y - 6) * 0.9, 0.5); else o.e.copy(o.h).addScaledVector(A, -L2).add(C_.set(x * 0.35, -0.3, 0.1));
  }
  // Where everything belongs at this moment. f: what js/coppersmith-combat.js says he is at: { mode, t, weapon, out, move, charge, guard, high, kick, hook, hookT, side }
  _want(f, yaw, el) {
    const s = this.s, w = f.weapon, AW = ARM[w], g = this.go; let C = null, pair = w === "blades" && f.fit === 2, grip = AW.hand === "grip" || pair;
    if (f.mode === "swing" && CLIPS[f.move]) { C = sample(CLIPS[f.move], f.t, s); grip = CLIPS[f.move].keys[1].L === "two" || AW.hand === "grip" || pair; }
    else if (f.mode === "hook") C = sample(HOOKS[f.hook], 0, s);
    else if (f.mode !== "rest" && !(f.mode === "back" && !f.threw)) return this._old(f, yaw, el);
    else if (f.out < 1 && DRAWS[w]) { C = sample(DRAWS[w], f.out, s); grip = grip && f.out >= DRAWS[w].take * 0.5; }
    else if (!STILL[w]) { this._old({ mode: "rest", t: 0, kick: f.kick }, yaw, el); return this._shield(f); }
    else C = sample(f.guard > 0 && AW.two ? PARRIED : STILL[w], 0, s);
    // somebody tall is struck higher up: the same blow, tipped
    const hi = f.mode === "swing" ? f.high || 0 : 0; if (hi) { s[2] += 0.9 * hi; s[4] += Math.abs(s[4]) < 90 ? 20 * hi : 0; s[8] += 0.9 * hi; s[10] += Math.abs(s[10]) < 90 ? 20 * hi : 0; s[12] -= 13 * hi; s[18] += 0.2 * hi; }
    if (f.mode === "rest") { const q = Math.sin(this.t * 1.7) * 0.03, k = this.bob; s[2] += q - Math.abs(k) * 0.05; s[8] += q - Math.abs(k) * 0.05; s[1] += 0.1 * k; s[7] -= 0.1 * k; s[4] += 5 * k; if (this.run > 0.5 && grip) { s[3] += 16 * (this.run - 0.5); s[0] += 10 * (this.run - 0.5); } }
    if (f.charge > 0) { const q = f.charge * 0.022; s[2] += Math.sin(this.t * 61) * q; s[0] += Math.sin(this.t * 47) * q * 20; s[18] -= 0.12 * f.charge; }      // it strains
    this._hand(this.want[0], 0, s, 0, grip, 0); const two = C.two; this.both = two > 0.99; if (two > 0.99) this._hand(this.want[1], 1, s, 0, true, w === "broad" ? SHAPE.broad.hand2 : SHAPE.energy.hand2); else { this._hand(this.want[1], 1, s, 6, pair, 0); if (two > 0) { const o = this.off2 || (this.off2 = arm()); this._hand(o, 1, s, 0, true, SHAPE.energy.hand2); this.want[1].h.lerp(o.h, two); this.want[1].q.slerp(o.q, two); this.want[1].e.lerp(o.e, two); } }
    for (let i = 0; i < 10; i++) g[i] = s[12 + i]; g[0] = -g[0]; g[1] = -g[1]; g[2] = -g[2]; g[3] = -g[3]; g[4] = -g[4]; if (f.mode === "rest") g[0] -= el * 0.15; return this._shield(f);
  }
  _shield(f) {
    const k = f.guard || 0; if (!(k > 0) || ARM[f.weapon].two || f.mode === "hook") return; const s = this.s2, g = this.go; for (let i = 0; i < 6; i++) s[i] = GUARDED.L[i]; const o = this.off2 || (this.off2 = arm()); this._hand(o, 1, s, 0, false, 0); const W = this.want[1]; W.h.lerp(o.h, k); W.q.slerp(o.q, k); W.e.lerp(C_.set(-2.5, 3.9, -0.4), k); if (f.mode === "rest") { g[0] = mix(g[0], -GUARDED.c[0], k); g[6] = mix(g[6], GUARDED.at[1], k); g[7] = mix(g[7], GUARDED.at[2], k); }
  }
  // dt further. T: the tool (js/coppersmith-combat.js). Leaves the bones in B, in the robot's own space, as far as the legs: those follow the feet (js/coppersmith-model.js).
  step(dt, f, yaw, el) {
    this.t += dt; const both = this.both; this.both = false; if (f.tag !== this.tag) { this.tag = f.tag; this.had = both; if (this.set) this.blend(f.ease); } this._want(f, yaw, el); const g = this.go, b = this.body, d = this.gap;
    g[10] = f.look || 0; g[11] = 0;
    if (this.fresh) { this.fresh = false; for (let i = 0; i < 12; i++) d[i] = i > 0 && i < 5 ? wrap(b[i] - g[i]) : b[i] - g[i]; for (let l = 0; l < 2; l++) { const o = this.off[l], n = this.now[l], w = this.want[l]; o.h.subVectors(n.h, w.h); o.e.subVectors(n.e, w.e); o.q.copy(w.q).invert().premultiply(n.q); } }
    this.fade = this.fade > 0 ? Math.max(0, this.fade - dt / this.T) : 0; const u = this.fade, k = u * u * (3 - 2 * u); for (let i = 0; i < 12; i++) b[i] = g[i] + d[i] * k;
    for (let l = 0; l < 2; l++) { const o = this.off[l], n = this.now[l], w = this.want[l]; n.h.copy(w.h).addScaledVector(o.h, k); n.e.copy(w.e).addScaledVector(o.e, k); n.q.copy(w.q); if (k > 0) n.q.premultiply(qa.identity().slerp(o.q, k)); }
    if (this.both) this._both();
    this.set = true; this.feet[0] = b[8]; this.feet[1] = b[9]; this.yaw = yaw; this.el = el; return this.bones(yaw, el, f);
  }
  // Two hands on one handle. The left one goes where the handle goes, and where one of them cannot reach that far the whole weapon is held closer in, so that neither ever lets go.
  _both() {
    const a = this.now[0], b = this.now[1], A0 = this.want[0], B0 = this.want[1]; if (this.had || !(this.fade > 0)) { Q.copy(A0.q).invert(); b.h.subVectors(B0.h, A0.h).applyQuaternion(Q).applyQuaternion(a.q).add(a.h); b.q.copy(a.q).multiply(qa.copy(Q).multiply(B0.q)); }
    for (let n = 0; n < 6; n++) { let far = 0; for (let l = 0; l < 2; l++) { A.subVectors(this.now[l].h, LIMBS[l].a); const d = A.length() - (L1 + L2 - 0.02); if (d > 0) { far = 1; A.setLength(d); a.h.sub(A); b.h.sub(A); } } if (!far) break; }
  }
  // The bones from where the hands and the body are. live: how much of it (the change of form lets go of it).
  bones(yaw, el, f = {}, live = 1, extra = null) {
    const b = this.body, P = this.pose, B = this.B, x = extra || ZERO; P.at[0] = b[5] * live + x.ax; P.at[1] = b[6] * live + x.ay; P.at[2] = -b[7] * live; P.pelvis[0] = 0; P.pelvis[1] = b[3] * live + x.py; P.pelvis[2] = b[4] * live + x.pz;
    P.chest[0] = b[0] * live + x.cx; P.chest[1] = (b[1] - b[3] - yaw) * live + x.cy; P.chest[2] = (b[2] - b[4]) * live + x.cz; P.head[0] = clamp(el * 0.5 - b[0] * 0.55 + b[10], -40, 40) * live; P.head[1] = -55 * Math.sin(b[1] * D) * live; P.head[2] = 0;
    for (const j of ["uarm", "farm", "hand", "uarmL", "farmL", "handL"]) P[j][0] = P[j][1] = P[j][2] = 0; bones(P, B);
    if (live > 0) for (let l = 0; l < 2; l++) this._arm(l, live); return B;
  }
  _arm(l, live) {
    const B = this.B, n = this.now[l], s = l ? "L" : "", J = LIMBS[l], S0 = J.a, W = X2.copy(n.h), Ek = X3; if (live < 1) W.lerp(J.w, 1 - live);
    A.subVectors(W, S0); let d = A.length(); const most = L1 + L2 - 0.012; if (d > most) { A.multiplyScalar(most / d); W.copy(S0).add(A); d = most; } else if (d < 0.55) { A.multiplyScalar(0.55 / (d || 1)); W.copy(S0).add(A); d = 0.55; } A.divideScalar(d);
    const g = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - g * g)); C_.copy(n.e); if (live < 1) C_.lerp(J.e, 1 - live); C_.sub(S0); C_.addScaledVector(A, -C_.dot(A)); if (C_.lengthSq() < 1e-4) C_.set(l ? -0.4 : 0.4, -0.3, 1).addScaledVector(A, -C_.dot(A)); C_.normalize(); Ek.copy(S0).addScaledVector(A, g).addScaledVector(C_, h);
    // an elbow is a hinge: both halves' fronts look away from the way it points
    const F = X4.copy(C_).negate(); lay(M, J.a, J.up, S0, Ek, F); B["uarm" + s].multiplyMatrices(B.chest, M); lay(M, J.e, J.fore, Ek, W, F); B["farm" + s].multiplyMatrices(B.chest, M);
    R1.makeRotationFromQuaternion(live < 1 ? qb.identity().slerp(n.q, live) : n.q); R2.makeTranslation(-J.w.x, -J.w.y, -J.w.z); M.multiplyMatrices(R1, R2); const e = M.elements; e[12] += W.x; e[13] += W.y; e[14] += W.z; B["hand" + s].multiplyMatrices(B.chest, M);
  }
}
const X2 = v3(), X3 = v3(), X4 = v3(), qb = q4(), ZERO = { ax: 0, ay: -SHOOT.drop, py: 0, pz: 0, cx: 0, cy: 0, cz: 0 };
