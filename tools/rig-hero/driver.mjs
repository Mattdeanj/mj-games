// node tools/rig-hero/driver.mjs : builds client/games/rig-hero/models/driver.glb, the person behind the wheel.
// A figure drawn as rounded solids melted together (signed distances) and meshed here, shaped by eye to look
// like the owner; no picture or scan is in this file or in the model. Metres, Y up, facing -Z, origin at the hip joint, sitting with both hands on a
// wheel. Colours are in the vertices; the alpha of a colour is how rough that spot is. Two meshes on one skeleton: Near
// and Far. Every bone is a direct child of the root with no turn of its own, so js/driver.js can pose each one outright.
// Needs three@0.160.0, gltfpack@0.24.0 and meshoptimizer@0.22.0 in tools/rig-hero (see docs/rig-hero.md, "The driver").
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { MeshoptSimplifier } from "meshoptimizer";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BIND } from "../../client/games/rig-hero/js/driver-pose.js";
globalThis.FileReader ??= class { async readAsArrayBuffer(b) { this.result = await b.arrayBuffer(); this.onloadend(); } };
await MeshoptSimplifier.ready;
const { min, max, abs, sqrt, hypot, sin, cos, exp, PI, floor } = Math;
const clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------------------------------------ distances
const ball = (p, c, r) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
const egg = (p, c, r) => {
  const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
  const k0 = hypot(x / r[0], y / r[1], z / r[2]), k1 = hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1;
};
const along = (p, a, b) => {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  return clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (x * x + y * y + z * z));
};
const limb = (p, a, b, ra, rb = ra) => { const t = along(p, a, b); return hypot(p[0] - mix(a[0], b[0], t), p[1] - mix(a[1], b[1], t), p[2] - mix(a[2], b[2], t)) - mix(ra, rb, t); };
const slab = (p, c, h, r) => { const x = abs(p[0] - c[0]) - h[0] + r, y = abs(p[1] - c[1]) - h[1] + r, z = abs(p[2] - c[2]) - h[2] + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - (h * h * k) / 4; };
const cut = (a, b, k) => -join(-a, b, k);      // a with b taken away
const lump = (x, y, z) => sin(x * 61 + sin(y * 47) * 1.7) * sin(y * 53 + sin(z * 41) * 1.9) * sin(z * 59 + sin(x * 37) * 1.3);

// ------------------------------------------------------------------------------------------------ the body, in place
const J = BIND.joints, V = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const add = (a, b) => a.map((x, i) => x + b[i]);
const LEAN = BIND.lean, cl = cos(LEAN), sl = sin(LEAN);
const torso = (p) => [p[0], p[1] * cl + p[2] * sl, p[2] * cl - p[1] * sl];      // into the leant-back trunk's own upright axes
const headAt = (p) => [p[0] - J.head[0], p[1] - J.head[1] - 0.098, p[2] - J.head[2] + 0.018];      // origin in the middle of the skull

// The skull and face. f is how far in front of the middle of the head.
function skin(p) {
  const x = abs(p[0]), y = p[1], z = p[2], q = [x, y, z];
  let d = egg(q, [0, 0.026, 0.012], [0.0805, 0.094, 0.1]);
  d = join(d, egg(q, [0, -0.026, -0.026], [0.0725, 0.084, 0.064]), 0.03);
  d = join(d, limb(q, [0.0525, -0.057, -0.004], [0.019, -0.097, -0.06], 0.0285, 0.0255), 0.034);      // the jaw, wide and square
  d = join(d, ball(q, [0, -0.1, -0.067], 0.021), 0.022);
  d = join(d, ball(q, [0.042, -0.031, -0.05], 0.031), 0.024);      // cheeks, up with the smile
  d = join(d, limb(q, [0.008, 0.026, -0.079], [0.042, 0.027, -0.062], 0.0125, 0.0115), 0.014);      // brow
  d = cut(d, ball(q, [0.031, 0.005, -0.0985], 0.0165), 0.012);      // the sockets
  d = join(d, limb(q, [0, 0.014, -0.0815], [0, -0.026, -0.0985], 0.0085, 0.0105), 0.011);      // nose
  d = join(d, ball(q, [0, -0.0315, -0.1], 0.0125), 0.007);
  d = join(d, ball(q, [0.0118, -0.0345, -0.0905], 0.0082), 0.006);
  d = cut(d, ball(q, [0.0058, -0.0425, -0.096], 0.0032), 0.003);
  // lids: a skin over the eye with a slot in it
  const lid = max(ball(q, [0.031, 0.005, -0.0715], 0.0148), z + 0.066);
  d = join(d, lid, 0.005);
  const slot = hypot((x - 0.031) / 0.0126, (y - 0.0042 + 9 * (x - 0.031) ** 2) / 0.0041) - 1;
  d = max(d, -max(slot * 0.0041, z + 0.0735));
  // mouth: lips round an open smile, its corners up
  const lift = 5.2 * x * x, my = -0.0655 + lift;
  const lipU = max(hypot((y - my - 0.0052 + x * 0.02) / 0.004, (z + 0.0905 - 15 * x * x) / 0.0085) - 1, (x - 0.031) / 0.006) * 0.0055;
  const lipL = max(hypot((y - my + 0.0068 - x * 0.05) / 0.0052, (z + 0.0885 - 15 * x * x) / 0.0085) - 1, (x - 0.029) / 0.006) * 0.006;
  d = join(d, min(lipU, lipL), 0.008);
  const gap = max(hypot(x / 0.026, (y - my + 0.0002) / 0.0046) - 1, -1) * 0.0046;
  d = max(d, -max(gap, z + 0.0725 - 6 * x * x));
  d = cut(d, limb(q, [0.021, -0.036, -0.0905], [0.0385, -0.062, -0.0755], 0.0022), 0.012);      // the smile's crease
  d = join(d, ear(p), 0.008);
  // the neck, down into the collar
  return join(d, limb([p[0], y, z], [0, -0.055, 0.022], [0, -0.2, 0.036], 0.0645, 0.064), 0.03);
}
function ear(p) {
  const x = abs(p[0]), y = p[1], z = p[2];
  const e = egg([x, y + 0.004, z - 0.014 - (y + 0.004) * 0.25], [0.0835, 0, 0], [0.0088, 0.032, 0.019]);
  return cut(e, egg([x, y - 0.002, z - 0.011], [0.092, 0, 0], [0.006, 0.02, 0.0105]), 0.005);
}
// Where hair grows: over the top from a straight, slightly high hairline, down in front of and behind the ears.
function scalp(p) {
  const x = abs(p[0]), y = p[1], z = p[2];
  const front = 0.0725 + 0.007 * step(0.02, 0.044, x) - step(0.049, 0.064, x) * 0.036;      // a little back at the temples
  const line = front - step(-0.05, -0.026, z) * 0.052 - step(0.014, 0.034, z) * 0.034 - step(0.03, 0.075, z) * 0.02;      // the sideburn, then the nape
  return line + 0.0016 * sin(x * 900 + z * 700) - y;      // less than nothing: hair
}
function hair(p) {
  const s = scalp(p), t = step(0.045, 0.095, p[1]), thick = mix(0.0022, 0.0085 + 0.0016 * lump(p[0] * 4, p[1] * 4, p[2] * 2), t);
  return max(skin(p) - thick * step(0.001, -0.011, s), s, 0.0035 - ear(p));
}
function brow(p) {
  const x = abs(p[0]), y = p[1];
  const mid = 0.0235 + 0.0035 * step(0.012, 0.036, x) - 0.005 * step(0.038, 0.052, x), half = mix(0.0034, 0.0017, step(0.03, 0.052, x));
  return max(skin(p) - 0.0018, abs(y - mid) - half, 0.0115 - x, x - 0.0515, p[2] + 0.03);
}
const teeth = (p) => { const x = abs(p[0]), my = -0.0655 + 5.2 * x * x; return max(hypot(p[0], p[2] + 0.052) - 0.0335 - 0.0004 * sin(p[0] * 780), abs(p[1] - my - 0.001) - 0.0062, x - 0.027, p[2] + 0.055); };

// Hands: drawn once in the wheel rim's axes (o outwards, t round it, n towards the driver), for the right side.
const finger = [[0.032, -0.008], [0.013, -0.0285], [-0.017, -0.0225], [-0.0262, -0.003]];
function grip(o, t, n) {
  const p = [o, t, n]; let d = 9;
  d = slab([o - 0.0395 + 0.1 * (n - 0.03) + 5 * t * t, t + 0.002, n], [0, 0, 0.04], [0.0152, 0.039, 0.045], 0.0151);
  for (let i = 0; i < 4; i++) d = join(d, ball(p, [0.0345, 0.0318 - 0.0212 * i, 0.0], 0.0128), 0.012);
  d = join(d, limb(p, [0.041, -0.01, 0.07], [0.047, -0.014, 0.125], 0.027, 0.0275), 0.02);
  for (let i = 0; i < 4; i++) {
    const at = 0.0318 - 0.0212 * i, s = [1, 1.05, 1, 0.9][i], r = [0.0096, 0.01, 0.0096, 0.0084][i]; let f = 9;
    for (let k = 0; k < 3; k++) f = min(f, limb(p, [finger[k][0], at, finger[k][1] * s], [finger[k + 1][0], at, finger[k + 1][1] * s], r + 0.0012 - k * 0.0009, r + 0.0003 - k * 0.0009));
    d = join(d, f, 0.0055);
  }
  let th = limb(p, [0.036, 0.026, 0.056], [0.014, 0.041, 0.031], 0.0155, 0.0118);
  th = join(th, limb(p, [0.014, 0.041, 0.031], [-0.0135, 0.05, 0.0255], 0.0112, 0.0095), 0.004);
  return join(d, th, 0.013);
}
const rimAxes = (side) => { const a = side > 0 ? BIND.hold : PI - BIND.hold, c = cos(BIND.tilt), s = sin(BIND.tilt); const U = [0, c, -s];
  return { at: [BIND.wheel[0] + BIND.rad * cos(a), BIND.wheel[1] + BIND.rad * sin(a) * U[1], BIND.wheel[2] + BIND.rad * sin(a) * U[2]], O: [cos(a), sin(a) * U[1], sin(a) * U[2]], T: [-sin(a) * side, cos(a) * side * U[1], cos(a) * side * U[2]], N: [0, s, c] }; };
const RIM = { R: rimAxes(1), L: rimAxes(-1) };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hand = (k) => (p) => { const f = RIM[k], q = [p[0] - f.at[0], p[1] - f.at[1], p[2] - f.at[2]]; return grip(dot(q, f.O), dot(q, f.T), dot(q, f.N)); };

// Clothes. Every piece says which bone it hangs on, so the weights come from the same shapes as the surface.
const cuff = (s) => V(J["fore" + s], J["hand" + s], 0.97);
const TOP = [
  ["hips", (p, q) => egg(q, [0, 0.045, -0.012], [0.19, 0.125, 0.148])],
  ["spine", (p, q) => egg(q, [0, 0.165, -0.036], [0.188, 0.175, 0.157])],
  ["chest", (p, q) => join(egg(q, [0, 0.375, -0.014], [0.204, 0.195, 0.146]), limb(q, [-0.158, 0.492, 0.012], [0.158, 0.492, 0.012], 0.068), 0.09)],
  ["neck", (p, q) => limb(q, [0, 0.5, 0.012], [0, 0.565, 0.006], 0.088, 0.073)],
  ...["L", "R"].flatMap((s) => [
    ["arm" + s, (p) => limb(p, J["arm" + s], J["fore" + s], 0.08, 0.059)],
    ["fore" + s, (p) => limb(p, J["fore" + s], cuff(s), 0.057, 0.0425)],
  ]),
];
const folds = (p, s) => { const a = J["arm" + s], b = J["fore" + s], c = cuff(s), near = exp(-(((hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2])) / 0.075) ** 2)), t = along(p, b, c), low = exp(-(((t - 0.9) / 0.13) ** 2)) * (along(p, a, b) > 0.99 ? 1 : 0);
  return near * 0.0042 * sin(p[2] * 170 + p[1] * 120) + low * 0.0034 * sin(t * 62); };
function top(p) {
  const q = torso(p); let d = 9;
  for (const [n, f] of TOP) d = join(d, f(p, q), n.startsWith("arm") ? 0.055 : n.startsWith("fore") ? 0.03 : 0.06);
  d += folds(p, "L") + folds(p, "R");
  const waist = exp(-(((q[1] - 0.06) / 0.05) ** 2)); d += 0.004 * waist * sin(q[1] * 150 + 2 * sin(q[0] * 14));
  d -= 0.0022 * sin(q[1] * 38 + q[0] * 17) * step(0.32, 0.12, q[1]);
  for (const s of ["L", "R"]) { const c = cuff(s), b = J["fore" + s], l = hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), u = [(c[0] - b[0]) / l, (c[1] - b[1]) / l, (c[2] - b[2]) / l], e = dot([p[0] - c[0], p[1] - c[1], p[2] - c[2]], u); if (hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < 0.09) d = max(d, e - 0.004); }
  return max(d, 0.004 - (q[1] + 0.02));
}
// The stand-up collar, open at the front where the short zip is down a little.
function collar(p) {
  const q = torso(p), y = q[1], tilt = y - 0.572 - 0.2 * q[2], r = hypot(q[0] / 0.96, q[2] - 0.004), R = 0.0785 - (y - 0.55) * 0.09;
  let d = max(abs(r - R) - 0.0052, abs(tilt + 0.008) - 0.044);
  const v = 0.006 + max(0, y - 0.535) * 0.42;      // the opening
  return q[2] < 0 ? max(d, v - abs(q[0])) : d;
}
const lining = (p) => { const q = torso(p), y = q[1], r = hypot(q[0] / 0.96, q[2] - 0.004), R = 0.0785 - (y - 0.55) * 0.09, v = 0.008 + max(0, y - 0.535) * 0.42; const d = max(abs(r - R + 0.0062) - 0.0022, abs(y - 0.572 - 0.2 * q[2]) - 0.0345); return q[2] < 0 ? max(d, v - abs(q[0])) : d; };
const tee = (p) => { const q = torso(p), r = hypot(q[0], q[2] - 0.006); return max(abs(r - 0.069) - 0.004, abs(q[1] - 0.548 - 0.26 * q[2]) - 0.022); };
const zip = (p) => { const q = torso(p); return max(top(p) - 0.0026, abs(q[0]) - 0.0058, 0.33 - q[1], q[1] - 0.552, q[2]); };
const pocket = (p) => { const q = torso(p); return max(top(p) - 0.0018, abs(q[0] + 0.064 + (q[1] - 0.44) * 0.12) - 0.003, abs(q[1] - 0.44) - 0.043, q[2]); };
const hem = (p) => { const q = torso(p); return max(top(p) - 0.0015, abs(q[1] + 0.004) - 0.012); };
// The belt: over the door-side shoulder, across to the other hip, and across the lap.
const strap = (p) => { const q = torso(p), a = [-0.108, 0.545], b = [0.148, 0.03], l = hypot(b[0] - a[0], b[1] - a[1]); const e = ((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l; return max(top(p) - 0.0045, abs(e) - 0.0235, 0.0 - q[1], q[2] - 0.05, q[1] - 0.56); };

const LEGS = [
  ["hips", (p) => egg(p, [0, 0.01, -0.02], [0.188, 0.11, 0.145])],
  ...["L", "R"].flatMap((s) => [
    ["thigh" + s, (p) => limb(p, J["thigh" + s], J["shin" + s], 0.099, 0.0665)],
    ["shin" + s, (p) => join(limb(p, J["shin" + s], J["foot" + s], 0.0655, 0.056), ball(p, add(V(J["shin" + s], J["foot" + s], 0.32), [0, 0, 0.018]), 0.058), 0.05)],
  ]),
];
function jeans(p) {
  let d = 9;
  for (const [n, f] of LEGS) d = join(d, f(p), n.startsWith("shin") ? 0.024 : 0.045);
  for (const s of ["L", "R"]) { const k = J["shin" + s], a = J["foot" + s], t = along(p, k, a); d += exp(-(((hypot(p[0] - k[0], p[1] - k[1], p[2] - k[2])) / 0.08) ** 2)) * 0.0035 * sin(p[2] * 130 - p[1] * 90) + exp(-(((t - 0.93) / 0.1) ** 2)) * 0.0035 * sin(t * 48); if (hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < 0.11) d = max(d, a[1] - 0.012 - p[1]); }
  return d;
}
const footAxes = (p, s) => { const a = J["foot" + s], c = cos(BIND.toe), k = sin(BIND.toe), y = p[1] - a[1], z = p[2] - a[2]; return [abs(p[0] - a[0]), y * c + z * k, z * c - y * k]; };
const shoe = (s) => (p) => { const q = footAxes(p, s); let d = join(egg(q, [0, -0.042, 0.004], [0.043, 0.05, 0.062]), egg(q, [0, -0.052, -0.105], [0.049, 0.036, 0.098]), 0.05); d = join(d, limb(q, [0, -0.02, 0.008], [0, 0.03, 0.012], 0.042), 0.03); return max(d, -0.073 - q[1]); };
const sole = (s) => (p) => { const q = footAxes(p, s); const w = 0.045 + 0.006 * step(0.02, -0.1, q[2]); return max(hypot(q[0] / w, (q[2] + 0.068) / 0.142) ** 1 * 0.05 - 0.05, abs(q[1] + 0.078) - 0.013 + 0.004 * step(0.4, 1, abs(sin(q[2] * 95)))); };

// ------------------------------------------------------------------------------------------------ colours
const hex = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const TONE = { skin: hex(0xd4a68f), red: hex(0xc77d68), lip: hex(0xbd7565), hair: hex(0x3a2b21), brow: hex(0x3f2d22), wool: hex(0x4b4b41), dark: hex(0x17181a), tee: hex(0x7d8894), denim: hex(0x3a5877), worn: hex(0x6c8aa6), shoe: hex(0x3a3e48), sole: hex(0x272a30), strap: hex(0x1b1c1f), tooth: hex(0xe9e4da), eye: hex(0xe8e3dc), iris: hex(0x5b5a3c) };
function skinTone(p) {
  const x = abs(p[0]), y = p[1], z = p[2]; let c = TONE.skin;
  c = blend(c, TONE.red, 0.5 * exp(-(((x - 0.043) / 0.022) ** 2) - ((y + 0.03) / 0.022) ** 2) * (z < 0 ? 1 : 0));
  c = blend(c, TONE.red, 0.4 * exp(-((x / 0.014) ** 2) - ((y + 0.033) / 0.014) ** 2) * (z < -0.08 ? 1 : 0));
  c = blend(c, TONE.red, 0.45 * step(0.074, 0.086, x) * (abs(y) < 0.04 ? 1 : 0));
  c = blend(c, hex(0xa98474), 0.34 * step(-0.045, -0.075, y) * step(0.03, -0.02, z) * step(-0.14, -0.115, y));      // a clean shave
  const my = -0.0655 + 5.2 * x * x;
  if (z < -0.065 && x < 0.03) { const e = hypot(x / 0.031, (y - my + 0.001) / 0.0118); c = blend(c, TONE.lip, 0.7 * step(1.04, 0.84, e)); }
  if (z < -0.055) c = blend(c, hex(0x8a5a49), 0.4 * exp(-(((x - 0.031) / 0.013) ** 2) - ((y - 0.0105) / 0.0036) ** 2));      // lash line
  return [...c, 0.62];
}
const heather = (p, c, k) => { const n = sin(p[0] * 911 + p[1] * 1573) * sin(p[1] * 1217 + p[2] * 733) * sin(p[2] * 1409 + p[0] * 577); return c.map((v) => v * (1 + k * n)); };
const denim = (p) => { let w = 0; for (const s of ["L", "R"]) { const t = along(p, J["thigh" + s], J["shin" + s]); if (p[0] * J["shin" + s][0] > 0) w = max(w, step(0.25, 0.75, t) * 0.75); } return [...heather(p, blend(TONE.denim, TONE.worn, w), 0.09), 0.92]; };
const flat = (c, r) => () => [...c, r];

// ------------------------------------------------------------------------------------------------ the mesher (surface nets)
function net(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const d = new Float32Array(n[0] * n[1] * n[2]);
  // in blocks: one whose middle is far from the surface is filled with that distance and not looked into
  const B = 6, far = (B * h * sqrt(3)) / 2;
  for (let K = 0; K < n[2]; K += B) for (let M = 0; M < n[1]; M += B) for (let L = 0; L < n[0]; L += B) {
    const mid = f([lo[0] + (L + (B - 1) / 2) * h, lo[1] + (M + (B - 1) / 2) * h, lo[2] + (K + (B - 1) / 2) * h]), skip = abs(mid) > far * 1.6 + 0.004;
    for (let k = K; k < min(K + B, n[2]); k++) for (let j = M; j < min(M + B, n[1]); j++) for (let i = L; i < min(L + B, n[0]); i++) d[id(i, j, k)] = skip ? mid : f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  }
  const vert = new Int32Array(d.length).fill(-1), pos = [], tri = [];
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = (a) => d[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]; let m = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) { const u = c(a), v = c(b); if (u < 0 === v < 0) continue; const t = u / (u - v); m++; x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); }
    if (m) { vert[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = d[id(i, j, k)] < 0;
    for (let x = 0; x < 3; x++) {
      const e = [0, 0, 0]; e[x] = 1; if (s === d[id(i + e[0], j + e[1], k + e[2])] < 0) continue;
      const u = [0, 0, 0], v = [0, 0, 0]; u[(x + 1) % 3] = 1; v[(x + 2) % 3] = 1; const g = (a, b) => vert[id(i - a * u[0] - b * v[0], j - a * u[1] - b * v[1], k - a * u[2] - b * v[2])];
      const q = [g(1, 1), g(0, 1), g(0, 0), g(1, 0)]; if (!s) q.reverse(); tri.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const N = new Float32Array(pos.length), P = Float32Array.from(pos), e = min(0.0012, h * 0.4);
  for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) {
    const p = [P[i], P[i + 1], P[i + 2]], g = [0, 1, 2].map((a) => { const q = [...p], w = [...p]; q[a] += e; w[a] -= e; return f(q) - f(w); }), l = hypot(...g) || 1;
    for (let a = 0; a < 3; a++) N[i + a] = g[a] / l;
    if (r < 2) { const v = clamp(f(p), -h * 0.6, h * 0.6); for (let a = 0; a < 3; a++) P[i + a] -= (g[a] / l) * v * 0.8; }
  }
  return { P, N, I: Uint32Array.from(tri) };
}
function thin({ P, N, I }, error, floorTris = 0) {
  const [out] = MeshoptSimplifier.simplify(I, P, 3, max(3, floorTris * 3), error, ["ErrorAbsolute"]);
  const map = new Map(), p = [], n = [], t = []; for (const v of out) { if (!map.has(v)) { map.set(v, map.size); p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); } t.push(map.get(v)); }
  return { P: p, N: n, I: t };
}

// ------------------------------------------------------------------------------------------------ put together
const NAMES = Object.keys(J), one = (b) => () => [[b, 1]];
const soft = (set, k = 34) => (p) => { const q = torso(p); return set.map(([n, f]) => [n, exp(-k * max(f(p, q), -0.03))]); };
const headBox = [[-0.11, -0.14, -0.13], [0.11, 0.14, 0.135]].map((b) => [b[0] + J.head[0], b[1] + J.head[1] + 0.098, b[2] + J.head[2] - 0.018]);
const inHead = (f) => (p) => f(headAt(p));
const around = (pts, r) => [[0, 1, 2].map((i) => min(...pts.map((p) => p[i])) - r), [0, 1, 2].map((i) => max(...pts.map((p) => p[i])) + r)];
const trunk = around([[-0.2, 0, 0], [0.2, 0, 0], J.neck], 0.17), upper = around([J.hips, J.neck, J.armL, J.armR, J.foreL, J.foreR, J.handL, J.handR], 0.17);
const neckW = (p) => { const t = step(-0.075, -0.15, headAt(p)[1]); return [["head", 1 - t], ["neck", t]]; };
const collarBox = around([J.neck], 0.14);
// part: shape, box, colour, weights, [cell, allowed error] near and far (none: left out)
const PARTS = [
  [inHead(skin), [headBox[0], headBox[1]].map((b, i) => (i ? b : [b[0], b[1] - 0.05, b[2]])), (p) => skinTone(headAt(p)), neckW, [0.0021, 0.00042], [0.005, 0.0014]],
  [inHead(hair), headBox, (p) => { const h = headAt(p); return [...heather(p, blend(blend(TONE.hair, TONE.skin, 0.2 * step(0.055, 0.0, h[1])), hex(0x54402f), 0.5 * step(0.06, 0.11, h[1]) * clamp(0.5 + lump(h[0] * 3, 0.3, h[2] * 1.3))), 0.18), 0.8]; }, one("head"), [0.0027, 0.0007], [0.006, 0.002]],
  [inHead(brow), headBox, flat(TONE.brow, 0.9), one("head"), [0.0019, 0.0004], null],
  [inHead(teeth), headBox, flat(TONE.tooth, 0.35), one("head"), [0.002, 0.0004], [0.004, 0.001]],
  [top, upper, (p) => [...heather(p, TONE.wool, 0.2), 0.97], soft(TOP), [0.0085, 0.0016], [0.018, 0.005]],
  [collar, collarBox, (p) => [...heather(p, TONE.wool, 0.2), 0.97], one("neck"), [0.0036, 0.0007], [0.009, 0.003]],
  [lining, collarBox, flat(TONE.dark, 0.9), one("neck"), [0.0026, 0.0008], null],
  [tee, collarBox, flat(TONE.tee, 0.9), one("neck"), [0.004, 0.0009], null],
  [zip, trunk, flat(TONE.dark, 0.5), soft(TOP), [0.0034, 0.0008], null],
  [pocket, trunk, flat(TONE.dark, 0.5), soft(TOP), [0.0028, 0.0008], null],
  [strap, trunk, flat(TONE.strap, 0.55), soft(TOP), [0.0048, 0.0008], [0.01, 0.004]],
  [jeans, around([J.hips, J.shinL, J.shinR, J.footL, J.footR], 0.2), denim, soft(LEGS), [0.0095, 0.0015], [0.022, 0.007]],
  ...["L", "R"].flatMap((s) => [
    [hand(s), around([J["hand" + s], RIM[s].at], 0.085), (p) => [...blend(TONE.skin, TONE.red, 0.2), 0.62], one("hand" + s), [0.0028, 0.0009], [0.007, 0.0026]],
    [shoe(s), around([J["foot" + s]], 0.24), flat(TONE.shoe, 0.85), one("foot" + s), [0.006, 0.0012], [0.016, 0.005]],
    [sole(s), around([J["foot" + s]], 0.24), flat(TONE.sole, 0.9), one("foot" + s), [0.006, 0.0012], null],
  ]),
];
// An eye: rings round the way it looks, so white, iris and pupil have clean edges.
function eye(sx, n = 18) {
  const P = [], N = [], I = [], C = [], c = [J.head[0] + sx * 0.031, J.head[1] + 0.098 + 0.005, J.head[2] - 0.018 - 0.0715], R = 0.0131;
  const rings = [[0, "pupil"], [0.17, "pupil"], [0.17, "iris"], [0.47, "iris"], [0.5, "edge"], [0.52, "eye"], [1.0, "eye"], [1.5, "eye"]], tone = { pupil: hex(0x0a0908), iris: TONE.iris, edge: hex(0x2c2a1c), eye: TONE.eye };
  for (const [a, m] of rings) for (let i = 0; i < n; i++) { const b = (i / n) * 2 * PI, d = [sin(a) * cos(b), sin(a) * sin(b), -cos(a)]; P.push(...d.map((v, k) => c[k] + v * R)); N.push(...d); C.push(...tone[m], 0.12); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); I.push(a, b, b + n, a, b + n, a + n); }
  return { P, N, I, C };
}
function build(level) {
  const pos = [], nor = [], col = [], ind = [], si = [], sw = [];
  const push = ({ P, N, I, C }, paint, weigh) => {
    const base = pos.length / 3;
    for (let i = 0; i < P.length; i += 3) {
      const p = [P[i], P[i + 1], P[i + 2]]; pos.push(...p); nor.push(N[i], N[i + 1], N[i + 2]); col.push(...(C ? C.slice((i / 3) * 4, (i / 3) * 4 + 4) : paint(p)));
      const w = weigh(p).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, e) => a + e[1], 0); while (w.length < 4) w.push([w[0][0], 0]);
      si.push(...w.map((e) => NAMES.indexOf(e[0]))); sw.push(...w.map((e) => e[1] / sum));
    }
    for (const i of I) ind.push(base + i);
  };
  for (const [f, box, paint, weigh, ...lod] of PARTS) if (lod[level]) { const [h, e] = lod[level], m = thin(net(f, box[0], box[1], h), e); push(m, paint, weigh); if (process.env.COUNT) console.log(level, f.name || "part", m.I.length / 3); }
  for (const s of [-1, 1]) push(eye(s, level ? 8 : 18), null, one("head"));
  const g = new T.BufferGeometry(), A = (a, n, K = Float32Array) => new T.BufferAttribute(K.from(a), n);
  g.setAttribute("position", A(pos, 3)); g.setAttribute("normal", A(nor, 3)); g.setAttribute("color", A(col.map((v) => clamp(v)), 4)); g.setAttribute("skinIndex", A(si, 4, Uint16Array)); g.setAttribute("skinWeight", A(sw, 4)); g.setIndex(ind);
  return g;
}
const root = new T.Group(); root.name = "driver";
const bones = NAMES.map((n) => { const b = new T.Bone(); b.name = n; b.position.fromArray(J[n]); root.add(b); return b; });
root.updateMatrixWorld(true);
const skeleton = new T.Skeleton(bones), out = fileURLToPath(new URL("../../client/games/rig-hero/models/driver.glb", import.meta.url));
for (const [i, name] of ["Near", "Far"].entries()) {
  const m = new T.SkinnedMesh(build(i), Object.assign(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), { name })); m.name = name; root.add(m); m.bind(skeleton, new T.Matrix4());
  console.log(name, m.geometry.index.count / 3, "triangles", m.geometry.attributes.position.count, "points");
}
const tmp = fs.mkdtempSync(os.tmpdir() + "/driver-");
try {
  fs.writeFileSync(tmp + "/source.glb", Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true })));
  execFileSync(process.execPath, [fileURLToPath(new URL("./node_modules/gltfpack/cli.js", import.meta.url)), "-i", tmp + "/source.glb", "-o", out, "-cc", "-kn", "-km", "-vp", "14", "-vn", "10", "-vc", "8"]);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log("driver.glb", fs.statSync(out).size, "bytes");
