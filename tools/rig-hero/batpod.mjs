// node tools/rig-hero/batpod.mjs : builds client/games/rig-hero/models/batpod.glb.
// The Batpod: what is left to ride when the Tumbler is ejected from (rigs.js POD). Its two tyres are the Tumbler's
// The right nodes carry full tyres. The left nodes carry the axle stubs.
import { racingWheel, metalwork, finish } from "./pursuit.mjs";
import { T, kit, line, mat } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { POD as rig } from "../../client/games/rig-hero/js/rigs.js";
const { PI } = Math;
const v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  zF = -v.a,
  zR = v.b,
  r = v.r;
const M = {
  paint: mat("Paint", 0x242428, 0.24, 0.73, { clearcoat: 0.6, clearcoatRoughness: 0.79 }),
  plate: mat("Armour", 0x343438, 0.33, 0.69),
  glass: mat("Glass", 0x0b1014, 0.4, 0.05, { transparent: true, opacity: 0.96 }),
  trim: mat("Trim", 0x101113, 0.2, 0.7),
  rubber: mat("Rubber", 0x2a2929, 0, 0.92),
  steel: mat("Gunmetal", 0x3b3e43, 0.75, 0.4),
  alloy: mat("Alloy", 0x8d9298, 0.9, 0.32),
  rim: mat("Rim", 0x111113, 0.24, 0.74),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.4 }),
  suit: mat("Suit", 0x191a1e, 0.1, 0.62),
  cape: mat("Cape", 0x101116, 0, 0.9),
  skin: mat("Skin", 0x93664e, 0, 0.8),
};
const flatLine = line([
  [0, 1],
  [L, 1],
]);
const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
const { solid, box, rod, meshes } = K;
const HW = 0.235; // half the tyre's width: the frame runs outside this

const metal = metalwork(K, M);
const leather = mat("Leather", 0x151619, 0.13, 0.44),
  brass = mat("Clasp", 0x7f6a4b, 0.77, 0.45);
const vec = (p) => new T.Vector3(...p);
function oval(m, p, dim, angle = 0) {
  solid(m, new T.SphereGeometry(1, 16, 10).scale(...dim).rotateX(angle), ...p);
}
function taper(m, a, b, r1, r2, n = 12) {
  const A = vec(a),
    d = vec(b).sub(A);
  const g = new T.CylinderGeometry(r2, r1, d.length(), n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
  solid(m, g, ...A.addScaledVector(d, 0.5).toArray());
}
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function cable(m, pts, radius) {
  solid(m, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(vec)), 15, radius, 6, false));
}
// The low cradle, exposed frame, torque links and hub bearings.
for (const s of [-1, 1]) {
  for (let j = 0; j < 2; j++) taper(M.rim, [s * 0.16, 0.329, 0.093 + j * 0.086], [s * 0.188, 0.598, -0.113 + j * 0.081], 0.068, 0.081);
  for (let j = 0; j < 6; j++) box(M.steel, s * 0.184, 0.41 + j * 0.022, 0.133 - j * 0.012, 0.144, 0.012, 0.194, -0.13);
  cable(
    M.steel,
    [
      [s * 0.235, 0.373, -0.11],
      [s * 0.293, 0.331, 0.06],
      [s * 0.248, 0.301, 0.345],
      [s * 0.241, 0.353, 0.47],
    ],
    0.021,
  );
}
box(M.trim, 0, 0.403, 0.017, 0.332, 0.234, 0.803);
box(M.steel, 0, v.hBelly + 0.022, 0, 0.334, 0.044, 0.807);
oval(leather, [0, 0.64, 0.123], [0.185, 0.079, 0.345], -0.095);
oval(M.rim, [0, 0.565, -0.182], [0.171, 0.125, 0.311], 0.18);
for (const s of [-1, 1]) {
  const x = HW + 0.041,
    p = (x, y, z) => [s * x, y, z];
  const bar = (m, a, b, d, n = 10) => rod(m, p(...a), p(...b), d, n);
  const flank = (m, q, d = 0.033, bolts = false) =>
    metal(
      m,
      q.map((a) => p(...a)),
      [s, 0, 0],
      d,
      bolts,
    );
  for (const z of [zF, zR]) {
    const dir = z === zF ? 1 : -1;
    const q = (h, y, d) => [h, y, z + dir * d];
    for (const [d, H, offset] of [
      [0.046, 0.523, 0.018],
      [0.033, 0.328, -0.014],
    ]) {
      bar(M.steel, q(x, r + offset, 0), q(x, H, 0.49), d);
      bar(M.rim, q(x, H, 0.49), q(0.157, 0.357, 0.771), d);
    }
    bar(M.steel, q(x, 0.326, 0.469), q(x, 0.515, 0.491), 0.027);
    bar(M.rim, q(0.12, r, 0), q(0.316, r, 0), 0.095, 26);
    bar(M.steel, q(0.316, r, 0), q(0.338, r, 0), 0.066, 24);
    bar(M.trim, q(0.338, r, 0), q(0.352, r, 0), 0.037, 8);
    solid(M.alloy, new T.TorusGeometry(0.081, 0.006, 6, 32).rotateY(PI / 2), s * 0.319, r, z);
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4,
        y = r + 0.053 * Math.cos(a),
        dz = 0.053 * Math.sin(a);
      bar(M.alloy, q(0.334, y, dz), q(0.346, y, dz), 0.007, 6);
    }
    flank(M.paint, [q(0.309, 0.484, 0.044), q(0.3, 0.566, 0.498), q(0.303, 0.402, 0.58), q(0.313, 0.36, 0.244)], 0.025, true);
    cable(
      M.trim,
      [p(0.321, 0.491, z), p(0.335, 0.561, z + 0.287 * dir), p(0.266, 0.59, z + 0.522 * dir), p(0.189, 0.534, z + 0.712 * dir)],
      0.009,
    );
  }
  for (let j = 0; j < 7; j++) box(M.steel, ...p(0.176, 0.406, -0.289 + j * 0.054), 0.062, 0.146, 0.023, 0.16);
  flank(
    M.plate,
    [
      [0.268, 0.32, -0.203],
      [0.277, 0.522, -0.388],
      [0.204, 0.596, -0.12],
      [0.234, 0.416, 0.195],
    ],
    0.041,
    true,
  );
  flank(
    M.paint,
    [
      [0.271, 0.289, 0.018],
      [0.24, 0.501, 0.04],
      [0.26, 0.568, 0.361],
      [0.293, 0.316, 0.439],
    ],
    0.035,
    true,
  );
  bar(M.alloy, [0.18, 0.354, 0.217], [0.267, 0.435, 0.756], 0.028);
  bar(M.trim, [0.219, 0.393, 0.425], [0.267, 0.435, 0.756], 0.042);
  for (let j = 0; j < 8; j++) {
    const a = [0.214, 0.38, 0.384],
      b = [0.261, 0.43, 0.733];
    bar(M.steel, mix(a, b, j / 9), mix(a, b, (j + 0.39) / 9), 0.053);
  }
  bar(M.steel, [0.22, 0.4, 0.516], [0.433, 0.4, 0.516], 0.022);
  for (let j = 0; j < 7; j++) bar(M.trim, [0.305 + 0.014 * j, 0.4, 0.516], [0.314 + 0.014 * j, 0.4, 0.516], 0.026);
  // Paired forward pods, with shrouded optics and staggered collars.
  const X = 0.371;
  bar(M.rim, [0.26, r, zF], [0.42, r, zF], 0.084, 16);
  flank(
    M.paint,
    [
      [0.445, 0.355, zF - 0.27],
      [0.434, 0.538, zF - 0.238],
      [0.423, 0.552, zF + 0.084],
      [0.364, 0.46, zF + 0.375],
      [0.405, 0.344, zF + 0.175],
    ],
    0.099,
    true,
  );
  flank(
    M.plate,
    [
      [0.456, 0.414, zF - 0.244],
      [0.447, 0.522, zF - 0.234],
      [0.436, 0.504, zF + 0.093],
      [0.447, 0.427, zF + 0.143],
    ],
    0.021,
    true,
  );
  for (let i = 0; i < 6; i++) box(M.trim, ...p(0.456, 0.45, zF - 0.119 + i * 0.032), 0.014, 0.066, 0.017, 0.31);
  for (const [y, len] of [
    [0.39, 0.58],
    [0.477, 0.494],
  ]) {
    bar(M.steel, [X, y, zF + 0.109], [X, y, zF - len], 0.032, 16);
    for (const d of [0.247, 0.323, len - 0.029]) bar(M.rim, [X, y, zF - d], [X, y, zF - d - 0.033], 0.041, 12);
    bar(M.trim, [X, y, zF - len], [X, y, zF - len - 0.006], 0.024, 14);
  }
  bar(M.rim, [0.334, 0.558, zF - 0.047], [0.334, 0.558, zF - 0.231], 0.055, 20);
  bar(M.glass, [0.334, 0.558, zF - 0.23], [0.334, 0.558, zF - 0.245], 0.045, 20);
  bar(M.day, [0.334, 0.558, zF - 0.244], [0.334, 0.558, zF - 0.248], 0.032, 16);
  bar(M.tail, [0.285, 0.481, zR + 0.091], [0.285, 0.481, zR + 0.141], 0.024, 12);
  bar(M.rim, [0.272, 0.416, zR], [0.285, 0.481, zR + 0.091], 0.026);
  bar(M.steel, [0.255, 0.477, -0.315], [0.291, 0.731, -0.401], 0.033);
  bar(M.rim, [0.277, 0.732, -0.436], [0.304, 0.765, -0.496], 0.027);
  bar(M.steel, [0.207, 0.794, -0.516], [0.35, 0.794, -0.516], 0.019);
  cable(M.trim, [p(0.344, 0.783, -0.514), p(0.373, 0.671, -0.537), p(0.356, 0.594, -0.731), p(0.342, 0.542, -0.855)], 0.011);
}
// Reshape the supplied rider around the controls, with elbows out, bent
// knees and soles resting on the rear pegs. The neck follows the spine.
taper(M.suit, [0, 0.753, 0.223], [0, 0.88, -0.264], 0.135, 0.164);
oval(M.suit, [0, 0.76, 0.208], [0.184, 0.127, 0.186]);
oval(leather, [0, 0.87, -0.2], [0.233, 0.136, 0.234], 0.217);
oval(M.suit, [0, 0.948, -0.324], [0.098, 0.119, 0.131]);
for (const s of [-1, 1]) {
  const p = (x, y, z) => [s * x, y, z];
  const shell = (m, q, d = 0.013) =>
    metal(
      m,
      q.map((a) => p(...a)),
      [s, 0.2, 0],
      d,
    );
  const arm = p(0.199, 0.908, -0.246),
    elbow = p(0.349, 0.767, -0.139),
    wrist = p(0.294, 0.802, -0.451);
  const hip = p(0.133, 0.741, 0.217),
    knee = p(0.324, 0.532, -0.034),
    heel = p(0.344, 0.512, 0.562);
  for (const [a, b, w, h] of [
    [arm, elbow, 0.085, 0.066],
    [elbow, wrist, 0.067, 0.043],
    [hip, knee, 0.115, 0.079],
    [knee, heel, 0.079, 0.055],
  ]) {
    taper(M.suit, a, b, w, h);
    oval(M.suit, a, [w, w, w]);
    oval(M.suit, b, [h, h, h]);
  }
  oval(M.paint, arm, [0.118, 0.094, 0.114], 0.2);
  oval(leather, p(0.308, 0.821, -0.185), [0.081, 0.078, 0.094]);
  shell(
    M.paint,
    [
      [0.14, 0.949, -0.353],
      [0.253, 0.975, -0.326],
      [0.319, 0.939, -0.274],
      [0.293, 0.874, -0.327],
      [0.203, 0.861, -0.358],
    ],
    0.021,
  );
  shell(
    leather,
    [
      [0.078, 0.879, -0.379],
      [0.176, 0.886, -0.36],
      [0.186, 0.805, -0.309],
      [0.052, 0.777, -0.332],
    ],
    0.018,
  );
  for (let j = 0; j < 3; j++) {
    const y = 0.923 - 0.025 * j,
      z = -0.292 + 0.031 * j;
    shell(
      M.paint,
      [
        [0.284, y, z],
        [0.305, y + 0.027, z + 0.082],
        [0.348, y - 0.033, z + 0.102],
        [0.323, y - 0.044, z + 0.029],
      ],
      0.016,
    );
  }
  oval(M.rim, elbow, [0.072, 0.068, 0.068]);
  taper(leather, mix(elbow, wrist, 0.14), wrist, 0.076, 0.051);
  shell(M.plate, [
    [0.414, 0.764, -0.212],
    [0.387, 0.828, -0.257],
    [0.352, 0.838, -0.434],
    [0.36, 0.783, -0.46],
    [0.392, 0.735, -0.336],
  ]);
  for (let i = 0; i < 3; i++) {
    const z = -0.236 - i * 0.056,
      x = 0.394 - i * 0.009;
    shell(
      M.paint,
      [
        [x, 0.783, z],
        [x + 0.047, 0.867, z + 0.048],
        [x, 0.827, z - 0.048],
      ],
      0.008,
    );
  }
  oval(leather, p(0.289, 0.797, -0.502), [0.067, 0.053, 0.072]);
  for (let i = 0; i < 4; i++) oval(M.suit, p(0.253 + i * 0.024, 0.783, -0.547), [0.014, 0.03, 0.025]);
  oval(leather, p(0.324, 0.535, -0.079), [0.08, 0.072, 0.078]);
  shell(
    M.paint,
    [
      [0.377, 0.584, -0.129],
      [0.394, 0.539, -0.14],
      [0.397, 0.483, -0.088],
      [0.389, 0.518, -0.006],
    ],
    0.028,
  );
  shell(
    M.paint,
    [
      [0.284, 0.737, 0.19],
      [0.364, 0.632, 0.053],
      [0.397, 0.556, -0.017],
      [0.357, 0.539, 0.086],
      [0.273, 0.633, 0.247],
    ],
    0.034,
  );
  oval(M.rim, knee, [0.087, 0.082, 0.104]);
  taper(leather, p(0.332, 0.539, 0.154), heel, 0.082, 0.058);
  shell(
    M.paint,
    [
      [0.414, 0.55, 0.111],
      [0.399, 0.565, 0.447],
      [0.405, 0.478, 0.406],
      [0.407, 0.46, 0.149],
    ],
    0.027,
  );
  oval(leather, p(0.351, 0.478, 0.49), [0.077, 0.059, 0.147], 0.053);
  oval(M.trim, p(0.351, 0.44, 0.489), [0.079, 0.022, 0.146]);
  for (let i = 0; i < 4; i++) oval(M.rim, p(0.342, 0.513, 0.287 + i * 0.038), [0.069, 0.064, 0.017]);
  box(brass, ...p(0.158, 0.713, 0.174), 0.05, 0.079, 0.074, 0.19);
  box(brass, ...p(0.176, 0.738, 0.087), 0.046, 0.073, 0.068, 0.19);
}
// Shaped cowl, raised brow planes, exposed lower face and swept ear tips.
const head = (x, y, z) => [x, 1.059 + y, -0.405 + z];
oval(M.suit, head(0, 0.009, 0.004), [0.105, 0.128, 0.131], 0.12);
// Flattened jaw sections keep the cowl opening and lips on the same surface.
const jaw = [
  [0.052, -0.037, -0.124],
  [0.055, -0.063, -0.136],
  [0.047, -0.092, -0.135],
  [0.033, -0.113, -0.13],
  [0.024, -0.123, -0.109],
];
for (let i = 1; i < jaw.length; i++) {
  const row = ([w, y, z], u) => head(u * w, y, z + 0.033 * u * u);
  for (let k = -5; k < 5; k++)
    K.flat(M.skin, [row(jaw[i - 1], k / 5), row(jaw[i - 1], (k + 1) / 5), row(jaw[i], (k + 1) / 5), row(jaw[i], k / 5)]);
}
oval(M.skin, head(0, -0.078, -0.081), [0.049, 0.045, 0.032]);
cable(
  M.trim,
  [-1, -0.6, 0, 0.6, 1].map((u) => head(0.027 * u, -0.076 - 0.003 * Math.abs(u), -0.136 + 0.008 * u * u)),
  0.0019,
);
oval(M.skin, head(0, -0.084, -0.135), [0.018, 0.004, 0.0024]);

for (const s of [-1, 1]) {
  const p = (x, y, z) => head(x * s, y, z);
  const panel = (m, points, n) =>
    metal(
      m,
      points.map((a) => p(...a)),
      [s * n[0], n[1], n[2]],
      0.004,
    );
  panel(
    leather,
    [
      [0.052, 0.066, -0.021],
      [0.083, 0.207, 0.027],
      [0.105, 0.054, 0.037],
      [0.096, 0.013, -0.047],
    ],
    [1, 0.1, -0.2],
  );
  panel(
    M.suit,
    [
      [0.052, 0.066, -0.021],
      [0.083, 0.207, 0.027],
      [0.079, 0.079, 0.073],
    ],
    [0, 1, 1],
  );
  panel(
    M.suit,
    [
      [0.105, 0.054, 0.037],
      [0.083, 0.207, 0.027],
      [0.079, 0.079, 0.073],
    ],
    [1, 0, 1],
  );
  panel(
    M.suit,
    [
      [0.001, 0.003, -0.144],
      [0.014, 0.039, -0.129],
      [0.075, 0.037, -0.099],
      [0.084, 0.012, -0.111],
      [0.021, -0.005, -0.145],
    ],
    [0.3, 0.3, -1],
  );
  panel(
    leather,
    [
      [0.084, 0.012, -0.111],
      [0.075, 0.037, -0.099],
      [0.105, 0.026, -0.053],
      [0.092, -0.014, -0.075],
    ],
    [1, 0, -0.5],
  );
  panel(
    M.suit,
    [
      [0.011, -0.019, -0.144],
      [0.073, -0.006, -0.116],
      [0.082, -0.036, -0.101],
      [0.041, -0.039, -0.126],
    ],
    [0.4, 0, -1],
  );
  panel(
    leather,
    [
      [0.041, -0.039, -0.126],
      [0.082, -0.036, -0.101],
      [0.094, -0.014, -0.064],
      [0.074, -0.083, -0.064],
      [0.047, -0.1, -0.11],
    ],
    [1, 0, -0.45],
  );
  panel(
    M.rim,
    [
      [0, 0.033, -0.13],
      [0.024, -0.022, -0.142],
      [0, -0.047, -0.164],
    ],
    [0.5, 0.1, -1],
  );
  oval(M.trim, p(0.044, -0.005, -0.121), [0.03, 0.012, 0.011]);
  oval(M.skin, p(0.042, -0.006, -0.132), [0.015, 0.0038, 0.004]);
  oval(M.trim, p(0.044, -0.006, -0.135), [0.004, 0.004, 0.002]);
}
// Continuous drape. Raise the middle folds above the back tyre, with a
// scalloped trailing edge and shorter outside corners clear of the hubs.
const fabric = [],
  idx = [],
  rows = 32,
  cols = 64;
for (let j = 0; j <= rows; j++)
  for (let i = 0; i <= cols; i++) {
    const t = j / rows,
      u = (2 * i) / cols - 1,
      a = Math.abs(u);
    const z = -0.306 + t * 1.563 - 0.12 * a * t - 0.096 * Math.abs(Math.sin(u * PI * 4)) * t ** 5;
    const width = 0.173 + 0.267 * Math.sin(1.54 * t) + 0.048 * Math.sin(PI * t);
    const y =
      1.04 -
      0.119 * Math.sin(PI * t * 0.98) -
      0.058 * t +
      0.103 * Math.exp(-((t - 0.75) ** 2) / 0.026) -
      a ** 2 * (0.052 + 0.14 * t) +
      (0.013 + 0.019 * t) * Math.cos(8 * PI * u + 0.72 * t) * Math.sin(PI * t * 0.93);
    fabric.push(u * width, y, z);
    const k = j * (cols + 1) + i;
    if (i < cols && j < rows) idx.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
  }
const cloth = new T.BufferGeometry();
cloth.setAttribute("position", new T.Float32BufferAttribute(fabric, 3));
cloth.setIndex(idx);
cloth.computeVertexNormals();
M.cape.side = T.DoubleSide;
solid(M.cape, cloth);
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

{
  // The right-hand node carries the whole tyre, centred on the rig; the left-hand node only an axle stub inside it,
  // so the two never fight for the same surface.
  const full = new T.Group();
  for (const m of racingWheel(K, M, r)) {
    m.geometry.translate(-rig.track / 2, 0, 0);
    full.add(m);
  }
  for (const [i, wh] of v.wheels.entries()) {
    let node;
    if (wh.left) {
      solid(M.steel, new T.CylinderGeometry(r * 0.25, r * 0.25, 0.02, 16).rotateZ(PI / 2));
      node = new T.Group();
      for (const m of meshes("Wheel")) node.add(m);
      node.rotation.y = PI;
    } else {
      node = full.clone();
    }
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    root.add(node);
  }
}
await finish(root, rig);
