// node tools/rig-hero/tumbler.mjs : builds client/games/rig-hero/models/tumbler.glb.
import { metalwork, racingWheel, finish } from "./pursuit.mjs";
import { T, kit, line, mat } from "./bodykit.mjs";
import { drawTyre } from "./detail.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI } = Math;
const rig = RIGS.find((r) => r.id === "tumbler"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r,
  [kF, kR] = rig.wheelScale;
// The model was first laid out from a nose 0.62 m ahead of the front axle. The film car's nose is far shorter, so
// lengths below are measured from that datum, F0, and the hull starts at the axle line. All that reaches the
// datum is the low carrier plate between the tyres, which is also what the approach angle is measured to.
const F0 = -v.a - 0.62,
  D = F - F0;

const M = {
  paint: mat("Paint", 0x242428, 0.24, 0.73, { clearcoat: 0.6, clearcoatRoughness: 0.79 }),
  plate: mat("Armour", 0x343438, 0.33, 0.69),
  glass: mat("Glass", 0x393739, 0.43, 0.082, { transparent: true, opacity: 0.96 }),
  trim: mat("Trim", 0x101113, 0.2, 0.7),
  rubber: mat("Rubber", 0x2a2929, 0, 0.92),
  steel: mat("Gunmetal", 0x3f3a37, 0.51, 0.54),
  alloy: mat("Alloy", 0x857b70, 0.7, 0.47),
  rim: mat("Rim", 0x111113, 0.24, 0.74),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.4 }),
  burn: mat("Afterburner", 0x2a1206, 0.3, 0.5, { emissive: 0xff6a1a, emissiveIntensity: 0.9 }),
  cabin: mat("Cabin", 0x0c0d0e, 0, 0.9),
};
const flatLine = line([
  [0, 1],
  [L, 1],
]);
const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
const { both, solid, box, rod, meshes } = K;

// Stations are metres aft of the approach plate. The only structure forward
// of the tyre contact centres is the small carrier and its pivot hardware.
const yA = v.hApp,
  yB = v.hBelly,
  yD = v.hDep,
  IN = 0.284;
const armour = metalwork(K, M);
const P = (x, y, z) => [x, y, F + z];
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const up = [0, 1, 0],
  fore = [0, 0, -1];
function pair(m, pts, n, d, bolts) {
  for (const s of [-1, 1])
    armour(
      m,
      pts.map(([x, y, z]) => P(s * x, y, z)),
      [s * n[0], n[1], n[2]],
      d,
      bolts,
    );
}
const side = [1, 0, 0];
box(M.trim, 0, yA + 0.023, F + 0.304, 0.418, 0.046, 0.608);
box(M.paint, 0, yA + 0.075, F + 0.232, 0.369, 0.097, 0.369);
armour(
  M.plate,
  [P(-0.198, yA + 0.052, 0.005), P(0.198, yA + 0.052, 0.005), P(0.147, 0.77, 0.363), P(-0.147, 0.77, 0.363)],
  up,
  0.035,
  true,
);
box(M.steel, 0, yA + 0.048, F + 0.003, 0.28, 0.051, 0.012);
box(M.steel, 0, yB + 0.022, F + 2.1, 1.115, 0.044, 1.69);
box(M.cabin, 0, 0.658, F + 2.081, 1.448, 0.56, 1.773);
box(M.trim, 0, 0.838, F + 1.347, 0.839, 0.243, 0.612);
box(M.trim, 0, 0.878, F + 3.42, 0.877, 0.534, 1.497);
box(M.paint, 0, (yD + 1.062) / 2, F + L - 0.255, 0.806, 1.062 - yD, 0.51);
for (const s of [-1, 1]) {
  const p = (x, y, z) => P(x * s, y, z);
  const bar = (m, a, b, r, n = 8) => rod(m, p(...a), p(...b), r, n);
  // Forked leading links, double shear bosses and damper barrels.
  for (const h of [0.336, 0.538]) {
    bar(M.steel, [0.417, h, 0.62], [0.174, h + 0.103, 1.347], 0.055);
    bar(M.trim, [0.404, h, 0.62], [0.129, h + 0.153, 0.51], 0.046);
    bar(M.alloy, [0.418, h, 0.616], [0.465, h, 0.616], 0.057, 12);
  }
  bar(M.steel, [0.39, 0.293, 0.62], [0.39, 0.616, 0.62], 0.068, 10);
  bar(M.steel, [0.325, 0.42, 0.62], [0.519, 0.42, 0.62], 0.105, 14);
  bar(M.alloy, [0.363, 0.354, 0.656], [0.268, 0.87, 1.146], 0.032, 12);
  bar(M.rim, [0.326, 0.562, 0.857], [0.268, 0.87, 1.146], 0.064, 12);
  for (let i = 0; i < 6; i++) {
    const t = 0.46 + i * 0.075;
    bar(
      M.steel,
      mix([0.363, 0.354, 0.656], [0.268, 0.87, 1.146], t),
      mix([0.363, 0.354, 0.656], [0.268, 0.87, 1.146], t + 0.025),
      0.073,
      12,
    );
  }
  bar(M.steel, [0.092, 0.79, 0.791], [0.291, 0.879, 1.17], 0.049);
  bar(M.trim, [0.18, 0.564, 0.234], [0.344, 0.542, 0.62], 0.039);
  bar(M.alloy, [0.171, 0.604, 0.164], [0.223, 0.604, 0.164], 0.024);
  bar(M.steel, [0.81, 0.429, 0.62], [1.033, 0.429, 0.62], 0.068, 16);
  bar(M.alloy, [1.023, 0.429, 0.62], [1.088, 0.429, 0.62], 0.039, 8);
  bar(M.steel, [0.986, 0.413, 0.632], [0.998, 0.6, 1.31], 0.052);
  bar(M.steel, [0.986, 0.413, 0.632], [0.932, 0.276, 1.414], 0.048);
  bar(M.trim, [0.161, 0.739, 0.412], [0.391, 0.947, 1.222], 0.045);
  for (let i = 0; i < 4; i++) box(M.steel, s * 0.16, 0.721 + 0.041 * i, F + 0.556 + 0.067 * i, 0.089, 0.016, 0.076);
}
// Deep exterior uprights and chamfered lower return. The wide end grows
// directly into the flank instead of a fender over the tyre.
pair(
  M.paint,
  [
    [1.006, 0.314, 0.62],
    [1.071, 0.535, 0.61],
    [1.146, 0.824, 1.361],
    [1.115, 0.343, 1.577],
  ],
  side,
  0.094,
  true,
);
pair(
  M.plate,
  [
    [1.071, 0.535, 0.61],
    [0.977, 0.565, 0.702],
    [0.893, 0.985, 1.356],
    [1.146, 0.824, 1.361],
  ],
  up,
  0.056,
  true,
);
pair(
  M.trim,
  [
    [1.006, 0.314, 0.62],
    [1.115, 0.343, 1.577],
    [0.937, 0.217, 1.409],
    [0.96, 0.237, 0.859],
  ],
  side,
  0.05,
);
pair(
  M.steel,
  [
    [1.058, 0.401, 0.594],
    [1.062, 0.513, 0.638],
    [1.073, 0.48, 0.742],
    [1.062, 0.372, 0.72],
  ],
  side,
  0.043,
  true,
);
// Flank folds: each ridge has a distinct top, outer face and shadow return.
pair(
  M.paint,
  [
    [0.886, 0.219, 1.274],
    [1.109, 0.322, 1.477],
    [1.156, 0.369, 2.71],
    [0.813, 0.218, 2.943],
  ],
  side,
  0.086,
);
pair(
  M.plate,
  [
    [1.132, 0.327, 1.418],
    [1.155, 0.847, 1.377],
    [1.193, 0.939, 1.919],
    [1.171, 0.575, 1.81],
  ],
  side,
  0.067,
  true,
);
pair(
  M.paint,
  [
    [1.156, 0.845, 1.366],
    [0.882, 1.015, 1.342],
    [0.913, 1.004, 1.981],
    [1.19, 0.948, 1.931],
  ],
  up,
  0.058,
  true,
);
pair(
  M.paint,
  [
    [1.153, 0.348, 1.472],
    [1.182, 0.572, 1.823],
    [1.207, 0.914, 1.978],
    [1.197, 0.388, 2.222],
  ],
  side,
  0.074,
);
pair(
  M.trim,
  [
    [1.115, 0.39, 1.94],
    [1.117, 0.92, 1.968],
    [1.119, 1.015, 2.823],
    [1.108, 0.449, 2.913],
  ],
  side,
  0.296,
);
pair(
  M.plate,
  [
    [1.215, 0.566, 1.865],
    [1.22, 0.957, 1.963],
    [1.208, 1.032, 2.7],
    [1.213, 0.481, 2.409],
  ],
  side,
  0.093,
  true,
);
pair(
  M.paint,
  [
    [1.227, 0.494, 2.415],
    [1.224, 1.037, 2.738],
    [1.265, 0.863, 2.992],
    [1.234, 0.437, 2.892],
  ],
  side,
  0.118,
  true,
);
pair(
  M.trim,
  [
    [1.263, 0.89, 2.847],
    [1.264, 0.922, 3.041],
    [1.26, 0.351, 3.033],
    [1.258, 0.4, 2.805],
  ],
  side,
  0.082,
);
pair(
  M.paint,
  [
    [0.843, 0.974, 1.816],
    [1.225, 0.965, 1.975],
    [1.21, 1.042, 2.71],
    [0.734, 1.188, 2.611],
  ],
  up,
  0.079,
  true,
);
pair(
  M.plate,
  [
    [0.723, 1.202, 2.624],
    [1.23, 1.055, 2.734],
    [1.255, 1.005, 3.029],
    [0.574, 1.317, 3.211],
  ],
  up,
  0.08,
  true,
);
for (const s of [-1, 1]) {
  box(M.trim, s * 1.187, 0.403, F + 2.484, 0.081, 0.108, 0.551);
  for (let j = 0; j < 5; j++) box(M.steel, s * 1.252, 0.554 + 0.051 * j, F + 2.699, 0.039, 0.019, 0.201, 0, -0.106 * s);
  for (let j = 0; j < 2; j++) box(M.steel, s * 1.302, 0.486 + 0.321 * j, F + 2.972, 0.11, 0.051, 0.141);
}
// Low split canopy. The glass and inner edge of the seal share the same plane.
const sill = [0.035, 0.938, 0.865],
  outer = [0.779, 0.991, 1.348],
  corner = [0.627, 1.39, 1.902],
  peak = [0.039, 1.409, 1.454];
function pane(q, n) {
  const centre = q.reduce((p, a) => p.map((x, i) => x + a[i] / 4), [0, 0, 0]);
  const rim = (t, h) => q.map((a) => mix(a, centre, t).map((x, i) => x + h * n[i]));
  pair(M.glass, rim(0.018, 0), n, 0.019);
  for (const [m, a, b, h, k] of [
    [M.trim, 0.084, -0.01, 0.007, 0.017],
    [M.paint, -0.012, -0.167, 0.016, 0.054],
    [M.plate, -0.171, -0.238, 0.043, 0.04],
  ]) {
    const inside = rim(a, h),
      outside = rim(b, k);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      pair(m, [inside[i], inside[j], outside[j], outside[i]], n, 0.031, m === M.paint);
    }
  }
}
pane([sill, outer, corner, peak], [0.31, 0.75, -0.577]);
pane(
  [
    [0.925, 1.038, 1.54],
    [0.994, 1.061, 2.354],
    [0.718, 1.382, 2.533],
    [0.75, 1.386, 1.979],
  ],
  [1, 0.43, 0],
);

pair(
  M.trim,
  [
    [0, 0.825, 0.897],
    [0.717, 0.895, 1.278],
    [0.766, 0.986, 1.413],
    [0, 0.934, 0.827],
  ],
  fore,
  0.145,
);
pair(
  M.paint,
  [
    [0.754, 0.971, 1.314],
    [0.967, 1.028, 1.531],
    [0.729, 1.453, 1.989],
    [0.61, 1.408, 1.863],
  ],
  side,
  0.076,
  true,
);
pair(
  M.plate,
  [
    [0.907, 1.01, 2.208],
    [0.678, 1.414, 2.341],
    [0.744, 1.394, 2.737],
    [1.006, 1.097, 2.967],
  ],
  side,
  0.094,
  true,
);
pair(
  M.paint,
  [
    [0.755, 1.414, 2.707],
    [0.969, 1.077, 2.927],
    [0.641, 1.203, 3.283],
    [0.448, 1.356, 3.062],
  ],
  side,
  0.085,
);
pair(
  M.trim,
  [
    [0, 1.4, 1.446],
    [0.682, 1.368, 1.888],
    [0.746, 1.354, 2.786],
    [0, 1.334, 3.233],
  ],
  up,
  0.166,
);
pair(
  M.paint,
  [
    [0, 1.496, 1.285],
    [0.732, 1.486, 1.674],
    [0.75, 1.464, 2.463],
    [0, 1.46, 2.578],
  ],
  up,
  0.079,
);
pair(
  M.plate,
  [
    [0, 1.46, 2.588],
    [0.75, 1.456, 2.48],
    [0.665, 1.418, 2.893],
    [0, 1.402, 3.026],
  ],
  up,
  0.065,
  true,
);
pair(
  M.paint,
  [
    [0, 1.492, 1.278],
    [0.748, 1.483, 1.659],
    [0.739, 1.466, 1.848],
    [0, 1.484, 1.425],
  ],
  up,
  0.069,
);
pair(
  M.paint,
  [
    [0, 1.384, 3.034],
    [0.648, 1.418, 2.899],
    [0.519, 1.279, 3.418],
    [0, 1.273, 3.605],
  ],
  up,
  0.11,
  true,
);
// Split blades above the wheels leave daylight under the leading edges.
pair(
  M.plate,
  [
    [0.417, 0.935, 0.481],
    [1.063, 0.923, 0.522],
    [1.034, 1.015, 1.174],
    [0.778, 1.057, 1.401],
  ],
  up,
  0.043,
  true,
);
pair(
  M.paint,
  [
    [0.436, 0.945, 0.491],
    [0.612, 0.941, 0.506],
    [0.922, 1.033, 1.196],
    [0.827, 1.076, 1.333],
  ],
  up,
  0.036,
);
pair(
  M.paint,
  [
    [1.063, 0.926, 0.52],
    [1.101, 0.864, 0.609],
    [1.013, 0.93, 1.197],
    [0.996, 1.014, 1.235],
  ],
  side,
  0.041,
);
for (const s of [-1, 1]) {
  for (const x of [0.654, 0.753]) {
    rod(M.trim, P(s * x, 0.875, 0.636), P(s * x, 0.878, 0.785), 0.049, 12);
    rod(M.alloy, P(s * x, 0.875, 0.629), P(s * x, 0.875, 0.64), 0.035, 12);
    rod(M.day, P(s * x, 0.875, 0.622), P(s * x, 0.875, 0.63), 0.017, 12);
  }
  for (let j = 0; j < 2; j++) {
    const x = s * (0.657 + j * 0.082);
    rod(M.steel, P(x, 1.379, 1.728), P(x, 1.378, 1.859), 0.038, 10);
    rod(M.day, P(x, 1.379, 1.723), P(x, 1.379, 1.735), 0.018, 10);
  }
  rod(M.steel, P(0.702 * s, 1.453, 2.423), P(0.491 * s, 1.517, 3.771), 0.023);
  rod(M.trim, P(1.063 * s, 1.103, 2.911), P(0.459 * s, 1.473, 3.546), 0.042);
  for (let j = 0; j < 6; j++) box(M.steel, 0.376 * s, 1.231, F + 3.325 + j * 0.098, 0.225, 0.034, 0.056, -0.15);
}
// ---------------------------------------------------------------- pods, wings and flaps round the rear tyres
const zR = F + aR,
  rr = r * kR, // drawn rear tyre radius
  topR = 2 * rr;
{
  // Mudguard plates over each rear pair, cranked like the film car's: a front plate rising from the pod, a top plate, a rear lip.
  const x0 = 0.5,
    x1 = 1.4;
  const g = [
    [
      [x0, 1.06, F0 + 2.9],
      [x1 - 0.05, 0.98, F0 + 2.9],
      [x1, topR + 0.1, zR - 0.42],
      [x0, topR + 0.2, zR - 0.42],
    ],
    [
      [x0, topR + 0.2, zR - 0.42],
      [x1, topR + 0.1, zR - 0.42],
      [x1, topR + 0.07, zR + 0.36],
      [x0, topR + 0.17, zR + 0.36],
    ],
    [
      [x0, topR + 0.17, zR + 0.36],
      [x1, topR + 0.07, zR + 0.36],
      [x1 - 0.06, topR - 0.1, zR + 0.74],
      [x0, topR - 0.02, zR + 0.74],
    ],
  ];
  for (const q of g) {
    both(M.paint, q);
    both(M.paint, q.map((p) => [p[0], p[1] - 0.035, p[2]]).reverse());
    for (let j = 0; j < 4; j++) {
      const a = q[j],
        b = q[(j + 1) % 4];
      both(M.paint, [a, [a[0], a[1] - 0.035, a[2]], [b[0], b[1] - 0.035, b[2]], b]);
    }
  }
  // Armour on the top plate and its hinge line.
  both(M.plate, [
    [x0 + 0.06, topR + 0.215, zR - 0.36],
    [x1 - 0.06, topR + 0.125, zR - 0.36],
    [x1 - 0.06, topR + 0.095, zR + 0.3],
    [x0 + 0.06, topR + 0.185, zR + 0.3],
  ]);
  for (const sx of [-1, 1]) rod(M.steel, [sx * x0, topR + 0.2, zR - 0.42], [sx * x1, topR + 0.1, zR - 0.42], 0.016, 6);
  // The rear flaps: three a side, fanned, standing off the tail.
  for (const sx of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const x = sx * (0.6 + j * 0.27),
        tilt = -0.55 - j * 0.12;
      const f = new T.BoxGeometry(0.24, 0.025, 0.5).rotateX(tilt).rotateZ(-sx * 0.1);
      solid(M.plate, f, x, topR + 0.2 - j * 0.03, zR + 0.62);
      rod(M.steel, [x, topR - 0.02, zR + 0.5], [x, topR + 0.16 - j * 0.03, zR + 0.56], 0.012, 6);
    }
  // Top wing across the spine, on two posts.
  box(M.paint, 0, 1.33, F0 + 4.28, 0.82, 0.03, 0.34, -0.2);
  box(M.plate, 0, 1.347, F0 + 4.28, 0.7, 0.012, 0.26, -0.2);
  for (const sx of [-1, 1]) rod(M.steel, [sx * 0.28, 1.14, F0 + 4.22], [sx * 0.28, 1.32, F0 + 4.3], 0.018, 6);
  for (const sx of [-1, 1]) {
    rod(M.steel, [sx * 0.34, 1.22, F0 + 3.3], [sx * 0.5, 1.52, F0 + 3.75], 0.016, 6);
    rod(M.steel, [sx * 0.5, 1.52, F0 + 3.75], [sx * 0.56, 1.5, F0 + 4.5], 0.016, 6);
    rod(M.steel, [sx * 0.56, 1.5, F0 + 4.5], [sx * 0.5, topR + 0.18, zR + 0.3], 0.016, 6);
  }
}
// ---------------------------------------------------------------- tail: the jet nozzle and lamps
{
  const zT = F + L;
  solid(M.steel, new T.CylinderGeometry(0.2, 0.24, 0.34, 20, 1, true).rotateX(PI / 2), 0, 0.86, zT + 0.05);
  solid(M.alloy, new T.TorusGeometry(0.2, 0.014, 6, 20), 0, 0.86, zT + 0.22);
  solid(M.burn, new T.CircleGeometry(0.19, 20), 0, 0.86, zT + 0.04);
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4;
    solid(
      M.steel,
      new T.BoxGeometry(0.012, 0.19, 0.2).rotateZ(a),
      0.1 * Math.cos(a + PI / 2),
      0.86 + 0.1 * Math.sin(a + PI / 2),
      zT + 0.1,
    );
  }
  for (const sx of [-1, 1]) {
    box(M.tail, sx * 0.34, 1.0, zT + 0.004, 0.08, 0.035, 0.01);
    box(M.tail, sx * 0.34, 0.94, zT + 0.004, 0.08, 0.02, 0.01);
    // Exhaust stubs beside the nozzle.
    rod(M.steel, [sx * 0.3, 0.78, zT - 0.1], [sx * 0.3, 0.78, zT + 0.08], 0.035, 8);
  }
  box(M.trim, 0, 0.696, zT + 0.004, 0.3, 0.054, 0.004);
}
// Knee plates and lower return. Separate gussets run down to the hub journals.
pair(
  M.trim,
  [
    [1.131, 0.326, 1.455],
    [1.174, 0.427, 2.197],
    [1.13, 0.256, 2.399],
    [1.035, 0.229, 1.743],
  ],
  side,
  0.137,
);
pair(
  M.paint,
  [
    [1.154, 0.289, 1.929],
    [1.166, 0.458, 2.323],
    [1.167, 0.439, 2.821],
    [1.107, 0.296, 2.944],
  ],
  side,
  0.096,
  true,
);

pair(
  M.paint,
  [
    [1.116, 0.519, 0.603],
    [1.203, 0.789, 1.351],
    [1.206, 0.459, 1.486],
    [1.146, 0.33, 0.879],
  ],
  side,
  0.052,
  true,
);
pair(
  M.paint,
  [
    [1.193, 0.576, 1.846],
    [1.238, 0.975, 1.967],
    [1.235, 0.742, 2.31],
    [1.236, 0.484, 2.386],
  ],
  side,
  0.039,
  true,
);
pair(
  M.plate,
  [
    [1.172, 0.875, 1.374],
    [1.239, 0.955, 1.971],
    [1.151, 1.086, 2.203],
    [0.939, 1.039, 1.581],
  ],
  up,
  0.048,
  true,
);
pair(
  M.paint,
  [
    [1.17, 1.098, 2.331],
    [1.242, 1.078, 2.703],
    [1.209, 0.831, 2.569],
    [1.215, 0.776, 2.321],
  ],
  side,
  0.046,
  true,
);
pair(
  M.plate,
  [
    [1.188, 1.108, 2.29],
    [1.223, 1.107, 2.767],
    [0.867, 1.266, 2.962],
    [0.79, 1.308, 2.701],
  ],
  up,
  0.05,
);
pair(
  M.paint,
  [
    [0.805, 1.008, 1.372],
    [0.975, 0.993, 1.445],
    [1.125, 0.932, 1.213],
    [1.008, 0.994, 0.938],
  ],
  up,
  0.058,
);
pair(
  M.plate,
  [
    [0.333, 0.913, 0.428],
    [1.103, 0.925, 0.508],
    [0.915, 1.064, 1.08],
    [0.701, 1.051, 1.028],
  ],
  up,
  0.04,
  true,
);
pair(
  M.paint,
  [
    [0.339, 0.922, 0.433],
    [1.108, 0.926, 0.503],
    [1.054, 0.954, 0.654],
    [0.511, 0.974, 0.713],
  ],
  up,
  0.039,
);
pair(
  M.plate,
  [
    [1.107, 0.928, 0.503],
    [1.173, 0.802, 0.574],
    [1.093, 0.912, 0.992],
    [1.049, 0.95, 0.633],
  ],
  side,
  0.036,
);
pair(
  M.paint,
  [
    [1.197, 0.788, 1.362],
    [1.219, 0.921, 1.381],
    [1.23, 0.951, 1.926],
    [1.221, 0.61, 1.782],
  ],
  side,
  0.072,
  true,
);
pair(
  M.trim,
  [
    [0.757, 0.993, 1.372],
    [0.912, 1.017, 1.494],
    [1.095, 0.913, 1.418],
    [1.014, 0.847, 1.215],
  ],
  fore,
  0.125,
);
pair(
  M.plate,
  [
    [1.183, 0.787, 1.376],
    [1.219, 0.943, 1.392],
    [1.199, 0.865, 1.097],
    [1.111, 0.633, 0.875],
  ],
  side,
  0.069,
);
pair(
  M.paint,
  [
    [1.218, 0.605, 1.744],
    [1.196, 0.382, 1.548],
    [1.178, 0.251, 1.892],
    [1.195, 0.366, 2.136],
  ],
  side,
  0.063,
);
pair(
  M.paint,
  [
    [1.107, 0.224, 2.3],
    [1.216, 0.409, 2.345],
    [1.207, 0.429, 2.789],
    [1.023, 0.227, 2.923],
  ],
  side,
  0.129,
);
pair(
  M.trim,
  [
    [0.657, 1.387, 1.834],
    [0.814, 1.371, 1.882],
    [0.996, 1.072, 1.505],
    [0.833, 1.036, 1.298],
  ],
  fore,
  0.064,
);
for (const s of [-1, 1]) {
  for (const dx of [0, 0.074]) {
    const x = s * (0.721 + dx);
    rod(M.trim, P(x, 1.352, 1.674), P(x, 1.352, 1.951), 0.047, 10);
    rod(M.steel, P(x, 1.352, 1.663), P(x, 1.352, 1.674), 0.034, 10);
    rod(M.day, P(x, 1.352, 1.655), P(x, 1.352, 1.667), 0.019, 10);
  }
}
pair(
  M.trim,
  [
    [0.286, 0.867, 0.607],
    [0.935, 0.882, 0.638],
    [0.816, 0.878, 1.219],
    [0.415, 0.852, 1.075],
  ],
  up,
  0.024,
);
pair(
  M.paint,
  [
    [0.104, 0.71, 0.52],
    [0.204, 0.8, 0.821],
    [0.38, 0.886, 1.035],
    [0.139, 0.907, 0.917],
  ],
  fore,
  0.067,
);
pair(
  M.plate,
  [
    [0, 0.902, 0.729],
    [0.163, 0.935, 0.831],
    [0.117, 1.456, 1.431],
    [0, 1.471, 1.351],
  ],
  fore,
  0.064,
  true,
);
pair(
  M.paint,
  [
    [0, 0.899, 0.723],
    [0.168, 0.927, 0.832],
    [0.14, 0.701, 0.548],
    [0, 0.605, 0.363],
  ],
  fore,
  0.039,
);
pair(
  M.paint,
  [
    [0.637, 1.45, 1.671],
    [0.841, 1.439, 1.826],
    [0.988, 1.033, 1.359],
    [0.879, 1.002, 1.227],
  ],
  side,
  0.065,
  true,
);
// Recessed roof vents, blast shields and their supports.
for (const s of [-1, 1]) {
  const p = (x, y, z) => P(x * s, y, z);
  const bar = (m, a, b, r, n = 8) => rod(m, p(...a), p(...b), r, n);
  for (let j = 0; j < 2; j++) {
    const y = 0.355 + 0.127 * j;
    bar(M.steel, [1.034, y, 0.62], [1.094, y, 0.62], 0.054, 12);
    bar(M.alloy, [1.092, y, 0.62], [1.108, y, 0.62], 0.021, 6);
    bar(M.rim, [1.052, y, 0.623], [1.088, y - 0.036, 0.879], 0.024);
  }
  bar(M.trim, [0.97, 0.428, 0.618], [1.081, 0.428, 0.618], 0.092, 12);
  bar(M.steel, [1.076, 0.428, 0.618], [1.114, 0.428, 0.618], 0.046, 8);
  bar(M.trim, [0.544, 1.444, 2.29], [0.663, 1.464, 3.204], 0.026);
  bar(M.steel, [0.937, 1.21, 2.712], [1.126, 1.351, 3.254], 0.027);
  bar(M.steel, [1.172, 1.069, 2.879], [1.126, 1.351, 3.254], 0.029);
  bar(M.alloy, [0.989, 1.174, 2.812], [1.121, 1.325, 3.208], 0.014);
  box(M.trim, ...p(0.403, 1.467, 2.57), 0.324, 0.026, 0.404);
  for (let j = 0; j < 6; j++) box(M.plate, ...p(0.403, 1.484, 2.383 + j * 0.065), 0.312, 0.018, 0.046, 0.279);
  box(M.rim, ...p(0.422, 1.476, 3.166), 0.279, 0.217, 0.069, -0.421);
  box(M.trim, ...p(0.422, 1.491, 3.196), 0.241, 0.132, 0.078, -0.421);
  for (let j = 0; j < 3; j++) {
    const x = 0.599 + j * 0.272;
    bar(M.steel, [x, 1.171, 4.206], [x, 1.349 - j * 0.03, 4.253], 0.028);
    bar(M.alloy, [x - 0.074, 1.291 - j * 0.024, 4.119], [x + 0.074, 1.291 - j * 0.024, 4.119], 0.014);
  }
}

const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

// ---------------------------------------------------------------- wheels
// Every wheel node is built at the driving model's radius; the game draws the fronts at kF and the rears at kR
// of that (rigs.js wheelScale), so widths and offsets here are divided by those.
function centre(h, deep) {
  const { solid: put } = K;
  const lathe = (m, pts, n = 48) =>
    put(
      m,
      new T.LatheGeometry(
        pts.map(([a, b]) => new T.Vector2(r * a, h * b)),
        n,
      ).rotateZ(-PI / 2),
    );
  lathe(M.rim, [
    [0.5, 0.98],
    [0.53, 1.0],
    [0.535, 0.86],
    [0.47, 0.8],
    [0.47, -0.95],
    [0.53, -1.0],
    [0.5, -0.98],
    [0.43, -0.9],
    [0.43, 0.7],
    [0.5, 0.98],
  ]);
  lathe(
    M.rim,
    [
      [0.47, 0.8],
      [0.4, deep + 0.1],
      [0.2, deep],
      [0, deep],
    ],
    32,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    put(
      M.cabin,
      new T.CylinderGeometry(r * 0.05, r * 0.05, 0.012, 10)
        .rotateZ(PI / 2)
        .translate(h * (deep + 0.06), r * 0.3 * Math.cos(a), r * 0.3 * Math.sin(a)),
    );
    put(
      M.alloy,
      new T.CylinderGeometry(0.012, 0.012, 0.02, 6)
        .rotateZ(PI / 2)
        .translate(h * deep + 0.01, r * 0.13 * Math.cos(a), r * 0.13 * Math.sin(a)),
    );
  }
  put(M.steel, new T.CylinderGeometry(r * 0.09, r * 0.1, 0.04, 16).rotateZ(-PI / 2), h * deep + 0.02, 0, 0);
}
function frontWheel() {
  const ms = racingWheel(K, M, r, kF);
  for (const m of ms) m.geometry.translate(-IN / kF, 0, 0);
  return ms;
}
// A swamp tyre: the detail kit's carcass with its moulded sidewall, under deep staggered paddles that wrap the shoulder.
// The carcass stands at 0.965 of the tyre, below the paddles, and `wall: 0` keeps its bulge inside the shoulder blocks.
function swampTyre(tw, rimR) {
  const h = tw / 2,
    n = 22,
    { solid } = K,
    low = 0.965 / 0.988; // the kit's plain carcass runs out to 0.988 of the radius it is given
  drawTyre((g) => solid(M.rubber, g), { R: r * low, tw, rimR: rimR / low, tread: "plain", wall: 0 });
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const a = ((i + (s > 0 ? 0 : 0.5)) * 2 * PI) / n;
      solid(M.rubber, new T.BoxGeometry(h * 1.05, r * 0.05, r * 0.11).rotateY(s * 0.42).translate(s * h * 0.46, r * 0.972, 0).rotateX(a));
      solid(M.rubber, new T.BoxGeometry(0.03, r * 0.16, r * 0.1).translate(s * h * 0.97, r * 0.86, 0).rotateX(a));
    }
  return h;
}
function rearPair() {
  const g = new T.Group(),
    tw = 0.44 / kR,
    off = 0.24 / kR;
  for (const s of [-1, 1]) {
    const h = swampTyre(tw, 0.5);
    centre(h, s > 0 ? 0.1 : 0.5);
    for (const m of meshes("Wheel")) {
      m.geometry.translate(s * off, 0, 0);
      g.add(m);
    }
  }
  return g;
}
{
  const front = new T.Group();
  for (const m of frontWheel()) front.add(m);
  const rear = rearPair();
  for (const [i, wh] of v.wheels.entries()) {
    const node = (i < 2 ? front : rear).clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
}
await finish(root, rig);
