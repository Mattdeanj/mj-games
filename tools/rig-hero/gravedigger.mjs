// node tools/rig-hero/gravedigger.mjs. Local Y is up, nose toward -Z.
import fs from "node:fs";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { studio, T, curve, rect, pack, seq, mix, smooth } from "./detail.mjs";
import { artwork } from "./gravedigger-art.mjs";
const { PI, sin, cos, abs, sqrt, max, min } = Math;
const { v, F, Z, A, D, r, box, rod, tube, disc, ring, lathe, sheet, extrude, ball, flush, node, bake } = studio("grave-digger");
const root = node("grave-digger"),
  body = node("Body");
root.add(body);
const material = (name, color, roughness, metalness, extra = {}) => new T.MeshPhysicalMaterial({ name, color, roughness, metalness, ...extra });
const clear = { clearcoat: 0.62, clearcoatRoughness: 0.31, side: T.DoubleSide };
const paint = material("Paint", 0x15171e, 0.35, 0.06, { ...clear, emissive: 0x090b10 }),
  mural = material("Mural", 0xffffff, 0.35, 0.06, clear),
  hood = material("Bonnet", 0xffffff, 0.35, 0.06, clear);
const glass = material("Glass", 0x557286, 0.16, 0.12, { transparent: true, opacity: 0.31, side: T.DoubleSide, depthWrite: false });
const trim = material("Trim", 0x171820, 0.56, 0.12),
  steel = material("Gunmetal", 0x626673, 0.34, 0.71),
  chrome = material("Brightwork", 0xe7ebef, 0.21, 0.84),
  green = material("Chassis", 0x22c626, 0.33, 0.24);
const light = material("Daylight", 0xff0d10, 0.2, 0.22, { emissive: 0xff0004, emissiveIntensity: 1.48 }),
  tail = material("Tail", 0xd50917, 0.21, 0.22, { emissive: 0xef0311 });
const rubber = material("Rubber", 0x19191d, 0.74, 0),
  rim = material("Rim", 0xffffff, 0.3, 0.65),
  moving = material("Suspension", 0xffffff, 0.38, 0.61);
const two = { two: true },
  steps = (n, f) => seq(n + 1, (i) => f(i / n)),
  bb = { b: 0.015, seg: 1 },
  pair = { ...bb, ...two };
const rail = (m, p, w = 0.011, mirror = true, closed = false) => tube(m, p, w, { n: 6, seg: max(8, p.length * 2), two: mirror, closed });
const skin = (m, n, k, f, from = [0, 2.24, 0], mirror = true) =>
  sheet(
    m,
    steps(n, (t) => steps(k, (u) => f(t, u))),
    { two: mirror, from },
  );
const backZ = (y) => Z - 0.133 * smooth(2.27, 3.12, y);
const width = (z, y) =>
  0.944 -
  0.056 * smooth(2.29, 3.02, y) -
  0.065 * smooth(2.26, 2.5, z) -
  0.019 * (y - 2.16) ** 2 +
  0.052 * Math.exp(-(((z - D) / 0.536) ** 2 + ((y - 1.99) / 0.346) ** 2));
const arch = (z) => 1.56 + 0.461 * Math.sqrt(max(0, 1 - ((z - D) / 0.907) ** 2));
const point = (z, y, x = 0) => [width(z, y) + x, y, z];
const post = (t) => -0.774 + 0.459 * t;
// Pressed side panels, flared rear wheel housings and open side lights.
skin(mural, 94, 10, (t, u) => {
  let z = mix(-0.79, Z, t);
  return point(z, mix(arch(z), 2.38, u));
});
skin(mural, 55, 10, (t, u) => {
  let y = 2.38 + 0.605 * u;
  return point(mix(0.246, backZ(y), t), y);
});
// Black inner liners keep the opposite mural out of the cab.
skin(
  trim,
  24,
  5,
  (t, u) => {
    let y = 2.375 + 0.61 * u;
    return point(mix(0.247, backZ(y), t), y, -0.021);
  },
  [1.8, 2.54, 0.98],
);
skin(trim, 16, 5, (t, u) => point(mix(-0.77, 0.75, t), 1.644 + 0.73 * u, -0.023), [1.8, 1.84, 0]);
skin(glass, 10, 8, (t, u) => point(mix(post(u), 0.246, t), 2.38 + 0.605 * u, -0.009));
skin(paint, 4, 10, (t, u) => point(post(u) - 0.052 * t, 2.38 + 0.605 * u));
rail(
  trim,
  steps(36, (t) => {
    let z = mix(0.89, Z, t);
    return point(z, arch(z), -0.01);
  }),
  0.026,
);
rail(
  trim,
  [...steps(6, (t) => point(post(t), 2.38 + 0.605 * t)), point(0.246, 2.985), point(0.246, 2.38), point(-0.774, 2.38)].slice(0, 7),
  0.028,
);
for (let z of [0.246, 0.314, -0.782])
  rail(trim, [point(z, 1.563), point(z, 2), point(z, 2.38), ...(z < 0 ? [] : [point(z, 2.69), point(z, 2.984)])], z === 0.246 ? 0.024 : 0.006);
rail(
  trim,
  steps(35, (t) => point(mix(-0.78, backZ(2.38), t), 2.38)),
  0.012,
);
rail(
  paint,
  steps(34, (t) => point(mix(-0.78, backZ(2.36), t), 2.361, 0.008)),
  0.014,
);
box(chrome, 0.96, 2.283, 0.132, 0.034, 0.028, 0.15, pair);
disc(steel, 0.957, 2.24, 0.19, 0.018, 0.026, { axis: "x", ...two, n: 10 });
for (let y of [1.715, 2.202]) box(steel, 0.948, y, -0.755, 0.027, 0.064, 0.033, two);
box(trim, 0, 1.586, 0.027, 1.87, 0.048, 1.61);
box(trim, 0, 2.01, 0.47, 1.787, 0.06, 1.41);
box(trim, 0, 2.018, 1.812, 1.76, 0.07, 1.27);
// Curved drip rail, gently crowned roof and raked split windscreen.
const screen = (t, u) => [mix(0.933, 0.87, u) * t, 2.38 + 0.605 * u, post(u) - 0.049 - 0.108 * (1 - t)];
skin(glass, 9, 9, screen);
for (let t of [0, 1])
  rail(
    paint,
    steps(5, (u) => screen(t, u)),
    t ? 0.046 : 0.021,
    !!t,
  );
for (let u of [0, 1])
  rail(
    trim,
    steps(8, (t) => screen(t, u)),
    0.028,
  );
const roof = (t, u) => {
  let a = (t * PI) / 2,
    x = Math.sin(a) ** 0.59,
    z = mix(screen(x, 1)[2], backZ(2.985), u);
  return [x * width(z, 2.985), 2.985 + (0.205 - 0.077 * (2 * u - 1) ** 6) * max(0, cos(a)) ** 0.71, z];
};
skin(hood, 24, 36, roof);
for (let u of [0, 1])
  skin(paint, 24, 2, (t, k) => {
    let [x, y, z] = roof(t, u);
    return [x, mix(2.98, y, k), z];
  });
rail(
  paint,
  steps(28, (u) => roof(1, u)),
  0.023,
);
rail(
  steel,
  steps(28, (u) => {
    let [x, y, z] = roof(1, u);
    return [x + 0.019, y + 0.005, z];
  }),
  0.006,
);
rail(
  paint,
  steps(20, (t) => screen(t, 1)),
  0.046,
);
// Rear barn doors with genuinely open apertures.
for (let y of [0, 1]) {
  let lo = y ? 2.82 : v.hDep,
    hi = y ? 2.985 : 2.365;
  skin(paint, 9, 8, (t, u) => {
    let h = mix(lo, hi, u);
    return [t * width(backZ(h), h), h, backZ(h)];
  });
}
for (let [l, b] of [
  [0, 0.103],
  [0.725, null],
])
  skin(paint, 4, 10, (t, u) => {
    let y = mix(2.365, 2.82, u);
    return [mix(l, b || width(backZ(y), y), t), y, backZ(y)];
  });
skin(glass, 6, 8, (t, u) => {
  let y = mix(2.365, 2.82, u);
  return [mix(0.103, 0.725, t), y, backZ(y) - 0.006];
});
rail(
  trim,
  rect(0.414, 2.5925, 0.624, 0.456, 0.045).map(([x, y]) => [x, y, backZ(y)]),
  0.032,
  true,
  true,
);
for (let x of [0, 0.775])
  rail(
    steel,
    steps(18, (u) => {
      let y = mix(1.55, 2.984, u);
      return [x, y, backZ(y) + 0.003];
    }),
    0.009,
    x > 0,
  );
for (let y of [1.79, 2.69]) {
  box(steel, 0.774, y, backZ(y) + 0.018, 0.131, 0.043, 0.034, pair);
  disc(chrome, 0.78, y, backZ(y) + 0.033, 0.018, 0.085, { axis: "y", ...two, n: 10 });
}
box(chrome, 0.09, 2.25, Z + 0.028, 0.124, 0.021, 0.032, bb);
disc(steel, 0.053, 2.22, Z + 0.02, 0.024, 0.052);
disc(trim, 0.69, 1.678, Z, 0.096, 0.055, two);
ring(chrome, 0.69, 1.678, Z + 0.036, 0.076, 0.011, two);
disc(tail, 0.69, 1.678, Z + 0.041, 0.069, 0.022, two);
for (let h of [0.037, 0.057]) ring(tail, 0.69, 1.678, Z + 0.052, h, 0.004, { two: true, n: 20, k: 4 });
box(trim, 0, v.hDep + 0.018, Z - 0.07, 1.78, 0.036, 0.146);
box(paint, 0, 2.084, Z - 0.03, 1.72, 0.043, 0.085, bb);
box(trim, 0, 1.845, Z + 0.013, 0.39, 0.187, 0.024, bb);
box(steel, 0, 1.845, Z + 0.028, 0.354, 0.158, 0.009);
for (let y of [1.79, 1.9]) disc(chrome, 0.155, y, Z + 0.035, 0.009, 0.008, { ...two, n: 6 });
for (let h of [2.135, 2.901])
  rail(
    paint,
    steps(12, (t) => [0.035 + 0.73 * t, h, backZ(h) + 0.004]),
    0.011,
  );
// Rounded centre hood with a folded spine and raised pontoon wings.
const cap = curve([
  [F, 2.033],
  [F + 0.12, 2.226],
  [-1.98, 2.325],
  [-1.15, 2.393],
  [-0.76, 2.38],
]);
const hw = (z) => 0.445 + 0.101 * smooth(F, -1.31, z) + 0.39 * smooth(-1.16, -0.78, z);
const bonnet = (t, u) => {
  let z = mix(F, -0.776, t);
  return [hw(z) * sin((u * PI) / 2), cap(z) - 0.193 * (1 - cos((u * PI) / 2)) * (1 - smooth(-1.18, -0.79, z)), z];
};
skin(hood, 39, 12, bonnet);
rail(
  paint,
  steps(40, (t) => bonnet(t, 0)),
  0.014,
  false,
);
skin(
  trim,
  18,
  7,
  (t, u) => {
    let [x, y, z] = bonnet(t, u);
    return [x, y - 0.031, z];
  },
  [0, 3, -1.6],
);
for (let z of [-1.99, -1.61, -1.27]) rod(steel, [-0.428, 2.113, z], [0.428, 2.113, z], 0.019);

skin(mural, 39, 5, (t, u) => {
  let [x, y, z] = bonnet(t, 1);
  return [x, mix(y, 1.583, u), z];
});
const crown = curve([
  [F + 0.02, 2.04],
  [-2.22, 2.16],
  [A, 2.228],
  [-1.36, 2.174],
  [-0.79, 1.937],
]);
const lip = curve([
  [F + 0.02, 1.7],
  [-2.22, 1.81],
  [A, 2.022],
  [-1.16, 1.864],
  [-0.79, 1.56],
]);
const wing = (t, u) => {
  let z = mix(F + 0.02, -0.79, t),
    w = 0.995 - 0.055 * smooth(-1.16, -0.79, z) - 0.037 * (1 - smooth(F, -2.2, z));
  return [mix(0.396, w, sin(PI * 0.5 * u)), mix(lip(z), crown(z), cos(u * PI * 0.5) ** 0.68), z];
};
skin(mural, 41, 12, wing, [0.55, 1.65, A]);
rail(
  paint,
  steps(35, (t) => wing(t, 1)),
  0.02,
);
skin(mural, 14, 3, (t, u) => {
  let [x, y, z] = wing(0, t);
  return [x, mix(1.703, y, u), z];
});
skin(mural, 12, 3, (t, u) => {
  let [x, y, z] = wing(1, t);
  return [x, mix(1.56, y, u), z];
});
skin(paint, 14, 3, (t, u) => {
  let [x, y, z] = bonnet(0, t);
  return [x, mix(1.79, y, u), z];
});
box(trim, 0, v.hApp + 0.26, F + 0.068, 1.07, 0.52, 0.157, { ...bb, b: 0.05 });
for (let i = 0; i < 5; i++) {
  let y = 1.578 + i * 0.096,
    k = 0.546 - 0.042 * abs(i - 2);
  rail(
    chrome,
    steps(14, (t) => [k * t, y + 0.022 * t * t, F - 0.055 + 0.079 * t * t]),
    0.027,
  );
}
for (let x of [0.093, 0.226, 0.362]) rod(steel, [x, 1.551, F - 0.034], [x, 1.99, F - 0.034], 0.012, two);
for (let [m, d, rad] of [
  [paint, 0.034, 0.177],
  [trim, 0.006, 0.136],
  [light, -0.016, 0.098],
])
  disc(m, 0.744, 1.93, F + d, rad, 0.092, { ...two, n: 32 });
ring(chrome, 0.744, 1.93, F - 0.026, 0.113, 0.019, two);
ball(light, 0.744, 1.93, F - 0.061, 0.097, { ...two, sz: 0.36 });
ring(light, 0.744, 1.93, F - 0.088, 0.065, 0.005, { ...two, k: 4 });
// Rolled edge to the grille and recessed sealed-beam buckets.
rail(
  steel,
  rect(0, 1.777, 1.09, 0.511, 0.084).map(([x, y]) => [x, y, F - 0.032 + 0.075 * x * x]),
  0.014,
  false,
  true,
);
for (let h of [1.592, 1.955]) rod(green, [0.381, h, F + 0.061], [0.505, 1.606, -2.042], 0.033, two);

for (let y of [1.72, 1.78, 1.84]) rod(steel, [0.56, y, F + 0.027], [0.883, y, F + 0.027], 0.008, two);
// Door stampings, reveal beads and check straps.
rail(
  paint,
  rect(0.387, 1.947, 0.693, 0.722, 0.062).map(([x, y]) => [x, y, backZ(y) + 0.002]),
  0.013,
  true,
  true,
);
rail(
  steel,
  steps(9, (t) => [0.013, mix(1.59, 2.946, t), backZ(mix(1.59, 2.946, t)) + 0.011]),
  0.006,
  false,
);
rod(chrome, [0.072, 2.25, Z + 0.04], [0.072, 2.185, Z + 0.04], 0.013);
for (let y of [1.79, 2.69]) for (let x of [0.731, 0.819]) disc(chrome, x, y, backZ(y) + 0.036, 0.01, 0.012, { ...two, n: 6 });
// Cab and seat cage.
const H = v.hBelly;
for (const path of [
  [
    [0.53, H + 0.06, -0.59],
    [0.53, H + 0.05, 0.62],
    [0.58, 1.47, 1.48],
    [0.55, 1.66, 2.35],
  ],
  [
    [0.53, H + 0.06, -0.59],
    [0.57, 1.53, -1.45],
    [0.54, 1.6, -2.16],
  ],
  [
    [0.57, 1.55, -2.16],
    [0.64, 1.69, -0.68],
    [0.64, 1.69, 0.73],
    [0.56, 1.68, 2.32],
  ],
  [
    [0.59, 1.28, -0.93],
    [0.58, 2.09, -1.58],
    [0.45, 2.09, -1.95],
    [0.55, 1.58, -2.14],
  ],
  [
    [0.53, 1.16, 0.64],
    [0.59, 2.22, 1.68],
    [0.58, 2.17, 2.02],
    [0.55, 1.68, 2.33],
  ],
  [
    [0.62, 1.4, -0.8],
    [0.74, 2.31, -0.765],
    [0.69, 2.9, -0.266],
    [0.69, 2.94, 0.425],
    [0.67, 1.6, 0.71],
  ],
  [
    [0.7, 2.92, 0.43],
    [0.64, 2.03, 1.6],
  ],
  [
    [0.55, 1.13, -0.56],
    [0.67, 1.68, 0.42],
  ],
  [
    [0.53, 1.13, 0.58],
    [0.65, 1.68, -0.47],
  ],
  [
    [0.58, 2.09, -1.59],
    [0.62, 1.64, -0.61],
  ],
  [
    [0.55, 1.67, 2.3],
    [0.18, 2.93, 0.42],
  ],
]) {
  for (let i = 1; i < path.length; i++) rod(green, path[i - 1], path[i], 0.044, { two: true, n: 10 });
}
for (let [z, y, w] of [
  [-0.57, H + 0.07, 0.56],
  [0.59, H + 0.07, 0.56],
  [-2.14, 1.59, 0.57],
  [2.31, 1.68, 0.6],
  [-1.65, 2.09, 0.6],
  [1.77, 2.18, 0.6],
  [-0.266, 2.9, 0.7],
  [0.425, 2.94, 0.7],
  [0.66, 1.72, 0.64],
]) {
  rod(green, [-w, y, z], [w, y, z], 0.043);
  disc(steel, w, y, z, 0.058, 0.024, { axis: "x", ...two, n: 10 });
}
rod(green, [-0.64, 1.75, 0.6], [0.66, 2.9, 0.41], 0.037);
rod(green, [0.64, 1.75, 0.6], [-0.66, 2.9, 0.41], 0.037);
box(trim, 0, 1.84, 0.041, 0.543, 0.155, 0.58, { ...bb, b: 0.071 });
box(trim, 0, 2.26, 0.285, 0.46, 0.86, 0.119, { ...bb, b: 0.05, rx: 0.14 });
box(trim, 0, 2.665, 0.339, 0.29, 0.297, 0.15, { ...bb, b: 0.07 });
for (let x of [-0.234, 0.234]) box(trim, x, 2.16, 0.184, 0.1, 0.565, 0.26, { ...bb, b: 0.047, rx: 0.14 });
for (let x of [-1, 1]) {
  rod(green, [0.141 * x, 2.553, 0.224], [0.091 * x, 1.946, 0.043], 0.033);
  box(chrome, 0.129 * x, 2.31, 0.15, 0.072, 0.049, 0.031, { rx: 0.3 });
}
box(steel, 0, 1.978, 0.058, 0.166, 0.092, 0.043, bb);
box(trim, 0, 2.316, -0.659, 1.21, 0.174, 0.347, { ...bb, b: 0.054 });
for (let i = -2; i <= 2; i++) {
  disc(chrome, 0.134 * i, 2.331, -0.473, 0.059, 0.024);
  disc(trim, 0.134 * i, 2.331, -0.458, 0.049, 0.016);
  rod(light, [0.134 * i, 2.331, -0.448], [0.134 * i + 0.022, 2.36, -0.448], 0.004);
}
rod(steel, [0, 2.105, -0.605], [0, 2.33, -0.293], 0.032);
ring(trim, 0, 2.33, -0.293, 0.171, 0.021);
for (let a of [0, PI, PI * 1.5]) rod(steel, [0, 2.33, -0.293], [cos(a) * 0.171, 2.33 + sin(a) * 0.171, -0.293], 0.015);
// Transfer case, skid runners, fuel tank and blown V8 with paired collectors.
box(steel, 0, H + 0.043, 0, 0.963, 0.086, 1.15, { ...bb, b: 0.034 });
for (let x of [-0.42, 0, 0.42]) box(trim, x, H + 0.005, 0, 0.048, 0.01, 1.04);
for (let z of [-0.46, -0.19, 0.19, 0.46]) disc(chrome, 0.354, H + 0.001, z, 0.022, 0.012, { axis: "y", n: 6, ...two });
box(trim, 0, 1.285, -0.036, 0.487, 0.347, 0.622, { ...bb, b: 0.061 });
disc(steel, 0, 1.248, -0.294, 0.166, 0.156);
box(steel, 0, 1.604, 1.948, 0.783, 0.49, 0.57, { ...bb, b: 0.052 });
for (let z of [1.74, 2.12]) box(trim, 0, 1.606, z, 0.806, 0.505, 0.046, bb);
box(steel, 0, 1.487, 0.832, 0.562, 0.519, 0.792, { ...bb, b: 0.06 });
box(chrome, 0.309, 1.69, 0.818, 0.19, 0.23, 0.801, { ...pair, rz: -0.54 });
box(steel, 0, 1.863, 0.807, 0.353, 0.251, 0.628, bb);
for (let x of [-0.122, 0, 0.122]) disc(trim, x, 1.91, 0.478, 0.057, 0.1);
for (let i = 0; i < 4; i++) {
  let z = 0.56 + i * 0.149;
  rail(
    chrome,
    [
      [0.326, 1.61, z],
      [0.505, 1.588, z],
      [0.581, 1.377, z],
      [0.693, 1.34, 0.53 + i * 0.113],
      [0.77, 1.363, 0.472 + i * 0.103],
    ],
    0.046,
  );
  rod(trim, [0.731, 1.35, 0.472 + i * 0.103], [0.783, 1.37, 0.472 + i * 0.103], 0.035, two);
}
for (let z of [A, D]) {
  let s = Math.sign(z);
  rod(green, [0.55, 1.4, z - s * 0.49], [0.59, 2.071, z], 0.039, two);
  rod(green, [0.61, 1.531, z - s * 0.7], [0.44, 1.531, z + s * 0.34], 0.038, two);
  for (let x of [-0.37, 0.37]) rod(steel, [x, 1.431, z - s * 0.29], [x, 1.581, z - s * 0.72], 0.031);
}
flush(body);
if (!process.env.DRAFT) bake(body, { strength: 0.54, reach: 0.235, rays: 20 });
// Combine different finishes on each moving part with vertex tints, keeping
// one draw per pivot. The tyre stays a separate mesh for airing down.
function tinted(group, m) {
  const tmp = flush(node("parts")),
    pieces = [];
  for (let part of tmp.children) {
    let a = part.geometry.clone(),
      c = part.material.color;
    const colors = new Float32Array(a.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    a.setAttribute("color", new T.BufferAttribute(colors, 3));
    pieces.push(a);
  }
  m.vertexColors = true;
  group.add(new T.Mesh(mergeGeometries(pieces), m));
}
const vec = (a) => new T.Vector3(...a),
  up = new T.Vector3(0, 1, 0);
for (let z of [A, D]) {
  const key = z === A ? "F" : "R",
    s = Math.sign(z),
    ax = node("Axle" + key);
  ax.position.set(0, r, z);
  body.add(ax);
  const axle = (m, x, rad, w, opts = {}) => disc(m, x, 0, 0, rad, w, { axis: "x", n: 16, ...opts });
  axle(trim, 0, 0.118, 2.473);
  ball(steel, 0, 0, 0, 0.226, { sx: 1.26, sy: 0.93, n: 18 });
  disc(trim, 0, 0, 0.12 * s, 0.179, 0.165, { n: 14, r2: 0.159 });
  for (let i = 0; i < 10; i++) {
    let a = (2 * PI * i) / 10;
    disc(chrome, 0.142 * cos(a), 0.142 * sin(a), 0.208 * s, 0.015, 0.02, { n: 6 });
  }
  for (let [x, R, w, m] of [
    [0.288, 0.151, 0.071, steel],
    [0.577, 0.144, 0.069, steel],
    [0.775, 0.163, 0.086, trim],
    [1.045, 0.15, 0.252, steel],
    [1.169, 0.204, 0.19, trim],
    [1.286, 0.161, 0.132, steel],
  ])
    axle(m, x, R, w, two);
  rod(chrome, [-0.965, 0.04, 0.212 * s], [0.965, 0.04, 0.212 * s], 0.031);
  rod(trim, [-0.447, 0.04, 0.212 * s], [0.447, 0.04, 0.212 * s], 0.067);
  rod(steel, [0.926, 0.04, 0.212 * s], [1.075, 0, 0], 0.042, two);
  rod(green, [-0.72, 0.156, 0], [0.72, 0.156, 0], 0.022);
  rod(green, [0.72, 0.156, 0], [0.72, 0.082, -s * 0.271], 0.022, two);
  box(steel, 0.572, 0.111, 0, 0.134, 0.195, 0.368, pair);
  tinted(ax, moving);
  // Each link runs from the origin to local +Y=1. Its rest transform
  // therefore gives both mounting points to the renderer without a lookup table.
  function link(name, a, b, draw) {
    const group = node("Link" + key + name),
      d = vec(b).sub(vec(a)),
      len = d.length();
    draw(len);
    tinted(group, moving);
    group.children[0].geometry.scale(1, 1 / len, 1);
    group.position.copy(vec(a));
    group.scale.y = len;
    group.quaternion.setFromUnitVectors(up, d.normalize());
    body.add(group);
  }
  for (let sign of [-1, 1]) {
    const label = sign > 0 ? "R" : "L";
    for (let high of [0, 1])
      link(
        label + high,
        [sign * (high ? 0.39 : 0.565), high ? 1.421 : H + 0.093, s * (high ? 0.491 : 0.532)],
        [sign * (high ? 0.323 : 0.721), r + (high ? 0.141 : -0.061), z - 0.049 * s],
        (len) => {
          rod(high ? steel : green, [0, 0.039, 0], [0, len - 0.039, 0], 0.039, { n: 10 });
          for (let y of [0, len]) {
            ball(steel, 0, y, 0, 0.061, { n: 9 });
            disc(chrome, 0, y, 0, 0.028, 0.137, { axis: "x", n: 6 });
            disc(trim, 0, y ? len - 0.105 : 0.105, 0, 0.048, 0.061, { axis: "y", n: 10 });
          }
        },
      );
    link(label + "Shock", [sign * 0.578, 2.074, z - 0.046 * s], [sign * 0.611, r + 0.117, z], (len) => {
      for (let e of [-1, 1]) {
        let dz = 0.091 * e;
        for (let [start, end, w, m] of [
          [0, 1, 0.028, chrome],
          [0.025, 0.57, 0.055, trim],
          [0.086, 0.515, 0.051, steel],
          [0.048, 0.103, 0.059, green],
          [0.508, 0.55, 0.061, green],
          [0.9, 0.969, 0.039, trim],
        ])
          disc(m, 0, (len * (start + end)) / 2, dz, w, len * (end - start), { axis: "y", n: 12 });
        for (let y of [0, len]) disc(steel, 0, y, dz, 0.055, 0.106, { axis: "x", n: 12 });
        disc(steel, sign * 0.1, 0.304, dz, 0.04, 0.384, { axis: "y", n: 10 });
        for (let y of [0.143, 0.453]) rod(trim, [0, y, dz], [sign * 0.103, y, dz], 0.025);
      }
    });
  }
  link("Drive", [0, 1.24, 0.304 * s], [0, r, z - 0.11 * s], (len) => {
    disc(steel, 0, len / 2, 0, 0.056, len, { axis: "y", n: 12 });
    for (let y of [0.072, len - 0.072]) {
      disc(trim, 0, y, 0, 0.081, 0.126, { axis: "y", n: 12 });
      disc(chrome, 0, y, 0, 0.041, 0.174, { axis: "x", n: 8 });
    }
  });
}
// Smooth moulded shoulders and alternating swept chevrons. The bars follow
// the casing around the corners rather than ending on a cylindrical drum.
const wheel = node("Wheel");
const profile = [
  [0.319, 0.499],
  [0.342, 0.519],
  [0.369, 0.52],
  [0.381, 0.507],
  [0.406, 0.511],
  [0.457, 0.526],
  [0.529, 0.537],
  [0.583, 0.534],
  [0.649, 0.521],
  [0.693, 0.498],
  [0.726, 0.451],
  [0.751, 0.389],
  [0.764, 0.303],
  [0.769, 0],
];
lathe(
  rubber,
  [
    ...profile,
    ...profile
      .slice(0, -1)
      .reverse()
      .map(([a, b]) => [a, -b]),
  ],
  { n: 64 },
);
for (let [radius, x, w] of [
  [0.391, 0.509, 0.009],
  [0.435, 0.524, 0.006],
  [0.49, 0.535, 0.004],
  [0.622, 0.527, 0.007],
  [0.656, 0.522, 0.009],
  [0.705, 0.483, 0.01],
])
  ring(rubber, x, 0, 0, radius, w, { axis: "x", n: 56, k: 5 });
for (let i = 0; i < 48; i++) {
  const a = (PI * i) / 24;
  rod(rubber, [0.531, 0.527 * cos(a), 0.527 * sin(a)], [0.53, 0.615 * cos(a + 0.058), 0.615 * sin(a + 0.058)], 0.008, { n: 5 });
}
for (let i = 0; i < 16; i++)
  for (let sign of [-1, 1]) {
    const angle = (2 * PI * i) / 16 + (sign < 0 ? 0.048 : 0);
    const rows = [
      [0.002, 0.757, 0.767, 0],
      [0.022, 0.761, r, 0.007],
      [0.23, 0.751, r, 0.112],
      [0.372, 0.738, 0.825, 0.194],
      [0.442, 0.71, 0.799, 0.233],
      [0.491, 0.681, 0.766, 0.254],
      [0.517, 0.654, 0.719, 0.271],
      [0.542, 0.607, 0.676, 0.28],
      [0.545, 0.591, 0.617, 0.281],
      [0.532, 0.57, 0.589, 0.28],
    ].map(([x, inner, outer, a]) => {
      const w = 0.085 * (1 - 0.5 * smooth(0.5, 0.55, x));
      return [
        [inner, -w - 0.02],
        [outer - 0.012, -w],
        [outer, -w + 0.016],
        [outer, w - 0.016],
        [outer - 0.012, w],
        [inner, w + 0.02],
        [inner, -w - 0.02],
      ].map(([R, d]) => [x * sign, cos(angle + a + d) * R, sin(angle + a + d) * R]);
    });
    // Orient the tread faces from their local radial direction; in
    // particular keep both the leading and trailing walls visible.
    for (let j = 0; j < 6; j++) {
      const outward = j === 2,
        a = angle + 0.18;
      const source = outward ? [0, 0, 0] : [0.26 * sign, 0.784 * cos(a), 0.784 * sin(a)];
      sheet(
        rubber,
        rows.map((row) => row.slice(j, j + 2)),
        { from: source },
      );
    }
    for (let k of [0, rows.length - 1])
      sheet(
        rubber,
        [
          [rows[k][0], rows[k][1], rows[k][2]],
          [rows[k][5], rows[k][4], rows[k][3]],
        ],
        { from: rows[3][1] },
      );
  }
flush(wheel);
if (!process.env.DRAFT) bake(wheel, { reach: 0.076, strength: 0.58, rays: 12 });
lathe(steel, [
  [0.319, -0.511],
  [0.292, -0.48],
  [0.259, -0.104],
  [0.265, 0.229],
  [0.297, 0.486],
  [0.317, 0.516],
  [0.352, 0.522],
  [0.352, -0.51],
  [0.319, -0.511],
]);
lathe(green, [
  [0.285, 0.515],
  [0.289, 0.537],
  [0.349, 0.537],
  [0.356, 0.522],
  [0.355, 0.5],
  [0.285, 0.515],
]);
lathe(trim, [
  [0.091, 0.113],
  [0.174, 0.127],
  [0.256, 0.217],
  [0.271, 0.216],
  [0.276, 0.1],
  [0.098, 0.08],
  [0.091, 0.113],
]);
for (let [x, R, w, m] of [
  [0.076, 0.172, 0.094, steel],
  [0.141, 0.134, 0.055, trim],
  [0.164, 0.088, 0.063, chrome],
  [0.194, 0.069, 0.022, trim],
])
  disc(m, x, 0, 0, R, w, { axis: "x", n: 24 });
for (let [n, x, R, w, m] of [
  [26, 0.541, 0.322, 0.012, chrome],
  [10, 0.15, 0.114, 0.014, chrome],
  [10, 0.187, 0.218, 0.035, steel],
]) {
  for (let i = 0; i < n; i++) {
    let a = (2 * PI * i) / n;
    disc(m, x, R * cos(a), R * sin(a), w, 0.018, { axis: "x", n: 6 });
  }
}
tinted(wheel, rim);
for (let [i, w] of v.wheels.entries()) {
  let n = wheel.clone();
  n.name = ["FL", "FR", "RL", "RR"][i];
  n.position.set(w.lx, r, w.lz);
  if (w.left) n.rotation.y = PI;
  root.add(n);
}
// UVs are assigned after welding and ambient occlusion, before meshopt packing.
for (let m of body.children) {
  if (m.material !== hood && m.material !== mural) continue;
  let g = m.geometry,
    p = g.attributes.position,
    uv = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    if (m.material === hood) {
      if (y > 2.9) uv.push((782 + (z + 0.501) * 392) / 2048, (1793 + x * 252) / 2048);
      else uv.push((30 + (z - F) * 410) / 2048, (1793 + x * 241) / 2048);
    } else uv.push((x > 0 ? Z - z : z - F) / (Z - F), ((3.3 - y) * 418 + (x > 0 ? 0 : 768)) / 2048);
  }
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
}
// Append one JPEG to the exporter's binary chunk. No browser canvas or
// external image dependency is required by the loader.
function embed(buffer, image) {
  const size = buffer.readUInt32LE(12),
    json = JSON.parse(buffer.subarray(20, 20 + size)),
    bin = buffer.subarray(28 + size);
  const view = json.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: image.length }) - 1;
  json.images = [{ bufferView: view, mimeType: "image/jpeg" }];
  json.textures = [{ source: 0 }];
  for (let m of json.materials) if ([hood.name, mural.name].includes(m.name)) m.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  const payload = Buffer.concat([bin, image, Buffer.alloc((4 - (image.length % 4)) % 4)]);
  json.buffers[0].byteLength = payload.length;
  let data = Buffer.from(JSON.stringify(json));
  data = Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4, 32)]);
  const out = Buffer.concat([buffer.subarray(0, 20), data, buffer.subarray(20 + size, 28 + size), payload]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(data.length, 12);
  out.writeUInt32LE(payload.length, 20 + data.length);
  return out;
}
const bytes = Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }));
const image = artwork(),
  out = pack(embed(bytes, image));
console.log("Grave Digger", out.length, "bytes including", image.length, "bytes of artwork");
fs.writeFileSync(new URL("../../client/games/rig-hero/models/grave-digger.glb", import.meta.url), out);
