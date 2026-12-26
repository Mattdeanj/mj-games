// Roadster Thrust. Metres in vehicle space, with the front towards -Z.
// The outer crease, window sill and glass crown have independent longitudinal sections.
import { RIG, jetPoints } from "../../../client/games/rig-hero/js/rigs.js";
import { studio, curve, seq, mix, smooth, clamp, T, PI, rect } from "../detail.mjs";
const S = studio("tesla-roadster", {
  mats: (mat) => ({
    insert: mat("Aero", 0xc5c7cc, 0.49, 0.28),
    carbon: mat("Carbon", 0x16191e, 0.44, 0.27, { clearcoat: 0.92, clearcoatRoughness: 0.14 }),
    glass: mat("Glass", 0x112137, 0.28, 0.085, { transparent: true, opacity: 0.755, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
    rim: mat("Rim", 0x373a42, 0.8, 0.32),
    caliper: mat("Caliper", 0xb4190e, 0.38, 0.31),
    hot: mat("Inconel", 0xb59876, 0.85, 0.27),
    seat: mat("Upholstery", 0xc6c4be, 0.09, 0.53),
    screen: mat("Display", 0x132034, 0.21, 0.13, { emissive: 0x0c2435 }),
    cover: mat("SmokedLens", 0x49576b, 0.35, 0.09, { transparent: true, opacity: 0.24, clearcoat: 1 }),
  }),
});
const { v, M, F, Z, A, D, r, sheet, tube, disc, box, lathe, extrude, node, flush, put } = S;
const { sin, cos, min, max, abs, sqrt } = Math;
const rig = RIG["tesla-roadster"],
  jets = jetPoints(rig, F, Z);
const range = (a, b, n) => seq(n + 1, (i) => mix(a, b, i / n));
const both = { two: true },
  up = { ...both, from: [0, -2, 0] },
  side = { ...both, from: [-3, 0.5, 0] };
const seam = (pts, rad = 0.0025) => tube(M.trim, pts, rad, { ...both, n: 4, seg: Math.max(6, pts.length) });
const start = -2.105,
  end = 2.07;
const width = curve([
  [start, 0.824],
  [-1.87, 0.945],
  [A, 0.977],
  [-0.48, 0.941],
  [0.05, 0.931],
  [0.62, 0.964],
  [D, 0.996],
  [1.88, 0.992],
  [end, 0.956],
]);
const shoulder = curve([
  [-2.35, 0.33],
  [start, 0.455],
  [-1.76, 0.689],
  [A, 0.805],
  [-1.04, 0.795],
  [-0.2, 0.756],
  [0.25, 0.757],
  [1.24, 0.858],
  [1.75, 0.871],
  [end, 0.86],
]);
const liftPocket = (z) => 1 - smooth(0.044, 0.101, abs(z - jets.lift[0][2]));
const sill = curve([
  [start, 0.241],
  [-1.7, 0.242],
  [-0.95, 0.227],
  [-0.44, 0.211],
  [0.7, 0.269],
  [1.2, 0.317],
  [1.91, 0.313],
  [end, 0.373],
]);

const belt = curve([
  [start, 0.44],
  [-1.23, 0.739],
  [-1, 0.764],
  [-0.27, 0.794],
  [0.6, 0.83],
  [1.32, 0.887],
  [end, 0.866],
]);
const inner = curve([
  [start, 0.635],
  [-1.23, 0.621],
  [-1.01, 0.729],
  [-0.51, 0.838],
  [0.1, 0.849],
  [0.86, 0.779],
  [1.4, 0.618],
  [1.74, 0.532],
  [end, 0.81],
]);
const crown = curve([
  [-2.45, 0.314],
  [start, 0.448],
  [-1.24, 0.728],
  [-1.08, 0.776],
  [-0.63, 0.985],
  [-0.27, 1.089],
  [0.18, 1.14],
  [0.47, 1.128],
  [0.99, 1.04],
  [1.7, 0.901],
  [1.93, 0.88],
  [end, 0.877],
]);
const roofWidth = curve([
  [-1.23, 0.621],
  [-1, 0.637],
  [-0.41, 0.615],
  [0.16, 0.603],
  [0.72, 0.565],
  [1.23, 0.511],
  [1.7, 0.533],
]);
const bow = (z) =>
  -0.11 * Math.exp(-(((z + 1.23) / 0.34) ** 2)) +
  0.1 * Math.exp(-(((z - 1.7) / 0.26) ** 2)) +
  (F - start) * clamp((-1.55 - z) / (-1.55 - start)) ** 2 +
  0.125 * clamp((z - 1.65) / (end - 1.65)) ** 2;
const gap = (z) => min(abs(z - A), abs(z - D));
const waist = (z) => smooth(-1, -0.66, z) * (1 - smooth(0.64, 1.04, z));
function skin(z, y) {
  const t = clamp((y - sill(z)) / (shoulder(z) - sill(z)));
  return [
    width(z) +
      (z < A ? 0.019 : 0.01) * liftPocket(z) * (1 - t) ** 2 -
      (0.012 + 0.049 * waist(z)) * (1 - t) ** 2 -
      0.068 * waist(z) * sin(PI * t) ** 2 * (0.57 + 0.43 * smooth(-0.42, 0.69, z)),
    y,
    z,
  ];
}
// Sample a semicircle exactly, including both vertical tangents.
const arch = 0.391;
const stations = [
  start,
  ...range(start, A - arch, 32).slice(1),
  ...range(-PI / 2, PI / 2, 38)
    .slice(1)
    .map((a) => A + arch * sin(a)),
  ...range(A + arch, D - arch, 48).slice(1),
  ...range(-PI / 2, PI / 2, 38)
    .slice(1)
    .map((a) => D + arch * sin(a)),
  ...range(D + arch, end, 32).slice(1),
];
const bottom = (z) => (gap(z) <= arch + 1e-6 ? r + sqrt(max(0, arch ** 2 - gap(z) ** 2)) : sill(z));
const lines = [];
for (const z of stations) {
  const edge = gap(z) - arch;
  if (abs(edge) < 1e-6 && gap(z - 0.001) > arch) lines.push([z, sill(z)]);
  lines.push([z, bottom(z)]);
  if (abs(edge) < 1e-6 && gap(z + 0.001) > arch) lines.push([z, sill(z)]);
}
sheet(
  M.paint,
  lines.map(([z, y]) => range(y, shoulder(z), 8).map((h) => skin(z, h))),
  side,
);
for (const axle of [A, D]) {
  const path = lines.filter(([z]) => abs(z - axle) < arch + 0.0001).map(([z, y]) => skin(z, y));
  sheet(
    M.trim,
    path.map(([x, y, z]) => [
      [x, y, z],
      [x - 0.046, y, z],
      [0.685, y - (axle === A ? 0.068 : 0) * clamp((y - 0.58) / 0.13), z],
    ]),
    { ...both, from: [0.8, r, axle], inside: true },
  );
  seam(path, 0.004);
}
const onDeck = (z, t) => [t * inner(z), crown(z) - 0.008 * t * t, z + bow(z) * (1 - t * t)];
// The central glass contracts towards the roof. Its outer sections roll over into the side windows.
const first = -1.23,
  last = 1.7;
const rail = (z) => min(inner(z), roofWidth(z));
function roof(z, u) {
  const drop = 0.055 * smooth(first, -0.28, z) * (1 - smooth(0.64, last, z)) + 0.008;
  return [rail(z) * u, crown(z) - drop * (0.4 * u * u + 0.6 * u ** 6), z + bow(z) * (1 - u * u)];
}
function ledge(z) {
  if (z <= first || z >= last) return onDeck(z, 1);
  const p = roof(z, 1);
  return [inner(z), mix(p[1], belt(z), smooth(first, -0.895, z) * (1 - smooth(1.26, last, z))), z];
}
const glass = (z, t) => {
  const a = roof(z, 1),
    b = ledge(z);
  return [mix(a[0], b[0], t) + 0.018 * sin(PI * t) * smooth(0, 0.12, b[0] - a[0]), mix(a[1], b[1], t), z];
};
const glassZ = range(first, last, 56);
const wingRise = (z, t) => (0.009 + 0.042 * Math.exp(-(((z - A) / 0.37) ** 2))) * sin(PI * t);
const zs = [...range(start, first, 24).slice(0, -1), ...glassZ, ...range(last, end, 12).slice(1)];
sheet(
  M.paint,
  zs.map((z) =>
    range(0, 1, 7).map((t) => {
      const [x, y] = ledge(z);
      return [mix(x, width(z), t), mix(y, shoulder(z), t) + wingRise(z, t), z];
    }),
  ),
  up,
);
for (const [a, b] of [
  [start, first],
  [last, end],
])
  sheet(
    M.paint,
    range(a, b, 24).map((z) => range(0, 1, 12).map((t) => onDeck(z, t))),
    up,
  );
sheet(
  M.glass,
  glassZ.map((z) => range(-1, 1, 30).map((u) => roof(z, u))),
  { from: [0, -3, 0] },
);
sheet(
  M.paint,
  glassZ.map((z) => [roof(z, 1), glass(z, 0.133)]),
  up,
);
sheet(
  M.glass,
  glassZ.map((z) => range(0.133, 1, 8).map((t) => glass(z, t))),
  side,
);
seam(
  glassZ.map((z) => glass(z, 0.134)),
  0.006,
);
seam(glassZ.map(ledge), 0.005);
seam(
  glassZ.map((z) => roof(z, 1)),
  0.004,
);
for (const z of [first, -0.16, 0.735, last])
  seam(
    range(0, 1, 18).map((u) => roof(z, u)),
    0.004,
  );
for (const [z, lean, rad] of [
  [-0.72, -0.14, 0.004],
  [0.62, 0.11, 0.01],
  [1.22, 0.12, 0.009],
])
  seam(
    range(0.133, 1, 8).map((t) => glass(z + lean * t, t)),
    rad,
  );
seam(range(start, first, 21).map((z) => onDeck(z, 1)));
seam(range(0, 1, 12).map((u) => onDeck(-1.375, u)));
sheet(
  M.carbon,
  range(-1.31, -1.228, 4).map((z) => range(0, 1, 15).map((u) => onDeck(z, u).map((a, i) => (i === 1 ? a + 0.003 : a)))),
  up,
);
// Door aperture, recessed scoop with a rolled lip and an undercut rocker.
const flank = (z, t, dx = 0) => {
  const p = skin(z, mix(sill(z), shoulder(z), t));
  p[0] += dx;
  return p;
};
for (const z of [-0.86, 0.695])
  seam(
    range(0, 1, 10).map((t) => {
      const [x, y] = ledge(z);
      return [mix(x, width(z), t), mix(y, shoulder(z), t) + wingRise(z, t), z];
    }),
  );
seam([
  ...range(1, 0, 16).map((t) => flank(-0.86 + 0.084 * sin(PI * t) + 0.085 * (1 - t) ** 5, t, 0.001)),
  ...range(-0.74, 0.503, 18).map((z) => flank(z, 0.013, 0.001)),
  ...range(0.02, 1, 20).map((t) => flank(0.535 + 0.16 * t + 0.028 * sin(PI * t), t, 0.001)),
]);
const scoop = (z, t) => flank(z, 0.033 + (0.008 + 0.403 * smooth(0.22, 0.83, z)) * t, 0.002);
sheet(
  M.black,
  range(0.27, 0.842, 20).map((z) => range(0, 1, 9).map((t) => scoop(z, t))),
  side,
);
sheet(
  M.paint,
  range(0, 1, 11).map((t) => {
    const p = scoop(0.842, t);
    return [
      [p[0], p[1], 0.84],
      [p[0] + 0.049 * sin(PI * t), p[1], 0.814],
      flank(0.88, 0.032 + 0.505 * t, 0.025 * sin(PI * t)),
      flank(1.037, 0.03 + 0.782 * t, 0.001),
    ];
  }),
  side,
);
for (const z of [0.713, 0.76, 0.803])
  seam(
    range(0.08, 0.92, 6).map((t) => scoop(z, t)),
    0.006,
  );
seam(
  range(0.412, 0.579, 6).map((z) => flank(z, 0.887, 0.003)),
  0.011,
);
seam(
  range(0.274, 0.842, 18).map((z) => scoop(z, 1)),
  0.004,
);
const hatch = rect(1.864, 0.682, 0.141, 0.124, 0.027, 3).map(([z, y]) => skin(z, y));
tube(M.trim, hatch, 0.0025, { ...both, closed: true, seg: 26, n: 5 });

extrude(
  M.carbon,
  [
    [-0.983, 0.671],
    [-0.832, 0.696],
    [-0.834, 0.631],
    [-0.96, 0.636],
  ],
  0.046,
  { plane: "zy", at: 0.916, bevel: 0.007, ...both },
);
disc(M.bowl, 0.95, 0.663, -0.831, 0.014, 0.005, both);
disc(M.glass, 0.95, 0.663, -0.827, 0.011, 0.004, both);
box(M.amber, 0.963, 0.657, -0.905, 0.003, 0.006, 0.084, both);
for (const [a, b] of [
  [start, A - arch],
  [A + arch, D - arch],
  [D + arch, end],
]) {
  const h = (z) => (z < A ? v.hApp : z > D ? v.hDep : v.hBelly);
  sheet(
    M.carbon,
    range(a, b, 32).map((z) => {
      const [x, y] = skin(z, sill(z)),
        k = h(z),
        w = mix(width(z), 0.817, liftPocket(z));
      const pocket = liftPocket(z),
        lip = mix(y - 0.022, 0.328, pocket);
      return [
        [x, y, z],
        [x + 0.007, y - 0.009, z],
        [mix(w - 0.004, 0.929, pocket), y - 0.016, z],
        [mix(w - 0.007, 0.929, pocket), lip, z],
        [w - 0.012, lip, z],
        [w - 0.022, k + 0.042, z],
        [w, k + 0.022, z],
        [w, k, z],
        [0.62, k + 0.003, z],
      ];
    }),
    { ...both, from: [0.49, 0.51, 0] },
  );
  seam(
    range(a, b, 35).map((z) => skin(z, sill(z))),
    0.003,
  );
}

// End caps follow the deck in plan. Separate returns give the openings real depth.
const front = { ...both, from: [0, 0.45, 1] },
  rear = { ...both, from: [0, 0.45, -1] };
const mouth = (u) => F + 0.139 * u * u;
const nose = range(0, 1, 24);
sheet(
  M.carbon,
  nose.map((u) => [onDeck(start, u), [0.637 * u, 0.422, mouth(u)], [0.666 * u, 0.312, mouth(u) + 0.046], [0.674 * u, 0.289, mouth(u) + 0.048]]),
  front,
);
sheet(
  M.black,
  nose.map((u) => [
    [0.674 * u, 0.289, mouth(u) + 0.048],
    [0.686 * u, 0.264, mouth(u) + 0.132],
    [0.69 * u, 0.177, mouth(u) + 0.132],
    [0.693 * u, 0.162, mouth(u) + 0.02],
  ]),
  front,
);
for (let i = -10; i <= 10; i++) {
  const u = i / 12;
  box(M.trim, u * 0.681, 0.225, mouth(u) + 0.09, 0.007, 0.114, 0.079, { ry: -u * 0.34 });
}
for (const y of [0.197, 0.235, 0.27])
  sheet(
    M.trim,
    nose.map((u) => [
      [u * 0.68, y, mouth(u) + 0.06],
      [u * 0.68, y + 0.009, mouth(u) + 0.115],
    ]),
    up,
  );
function corner(z, u) {
  const [x, y] = onDeck(z, 1);
  return [mix(x, width(z), u), mix(y, shoulder(z), u) + wingRise(z, u), z];
}
sheet(
  M.paint,
  nose.map((u) => [
    corner(start, u),
    [mix(0.666, skin(start, 0.312)[0], u), 0.312, start + 0.046 * (1 - u) - 0.029 * sin(u * PI)],
    [mix(0.685, skin(start, sill(start))[0], u), sill(start), start + 0.066 * (1 - u)],
  ]),
  front,
);
sheet(
  M.carbon,
  nose.map((u) => [
    [mix(0.685, skin(start, sill(start))[0], u), sill(start), start + 0.066 * (1 - u)],
    [mix(0.693, width(start), u), 0.162, start + 0.02 * (1 - u)],
  ]),
  front,
);
// Returns behind the painted cheeks close the ends of the inlet.
sheet(
  M.trim,
  [
    [
      [0.666, 0.312, start + 0.046],
      [0.674, 0.289, start + 0.048],
      [0.686, 0.264, start + 0.132],
    ],
    [
      [0.685, sill(start), start + 0.066],
      [0.687, 0.232, start + 0.081],
      [0.688, 0.23, start + 0.132],
    ],
    [
      [0.693, 0.162, start + 0.02],
      [0.692, 0.17, start + 0.06],
      [0.69, 0.177, start + 0.132],
    ],
  ],
  { ...both, from: [2, 0.24, start] },
);
const lip = (u) => F + 0.139 * u * u + 0.032 * smooth(0.74, 1, u);
sheet(
  M.carbon,
  nose.map((u) => [
    [0.835 * u, 0.164, -1.913],
    [0.835 * u, 0.167 + 0.004 * cos(PI * u), lip(u) + 0.014],
    [0.835 * u, 0.152, lip(u)],
    [0.835 * u, v.hApp, lip(u) + 0.004],
    [0.835 * u, v.hApp, -1.92],
  ]),
  { ...both, from: [0, 0.149, -1.95] },
);
// Narrow triangular recesses in the fender shoulders and internal LED blades.
const lamp = (t, u, h) => {
  const p = corner(start + 0.017 + 0.346 * t, 0.016 + 0.015 * t + (0.066 + 0.218 * t) * u);
  p[1] += h;
  return p;
};
for (const [m, a, b, h] of [
  [M.carbon, 0, 1, 0.003],
  [M.bowl, 0.1, 0.87, 0.005],
  [M.day, 0.12, 0.53, 0.008],
  [M.cover, 0, 1, 0.011],
]) {
  sheet(
    m,
    range(0, 1, 12).map((t) => range(a, b, 4).map((u) => lamp(t, u, h + 0.002 * sin(u * PI)))),
    up,
  );
}
tube(
  M.day,
  range(0.07, 0.965, 16).map((t) => lamp(t, 0.26, 0.012)),
  0.004,
  { ...both, n: 5, seg: 16 },
);
for (const t of [0.62, 0.77, 0.92]) seam([lamp(t, 0.52, 0.008), lamp(t, 0.95, 0.008)], 0.004);
const tailZ = (u) => 2.206 - 0.132 * u ** 4;
const bar = (u, y, d = 0) => [0.813 * u, y - 0.012 * u * u, tailZ(u) + d];
sheet(
  M.paint,
  nose.map((u) => [onDeck(end, u), bar(u, 0.855), bar(u, 0.847)]),
  rear,
);
sheet(
  M.carbon,
  nose.map((u) => [bar(u, 0.847), bar(u, 0.837, -0.011), bar(u, 0.776, -0.011), bar(u, 0.761), bar(u, 0.749, -0.014)]),
  rear,
);
for (const [m, y, h, d] of [
  [M.ruby, 0.813, 0.038, -0.005],
  [M.tail, 0.814, 0.014, 0.002],
  [M.cover, 0.813, 0.036, 0.006],
]) {
  sheet(
    m,
    nose.map((u) => [bar(u, y + h / 2, d - 0.007), bar(u, y + h * 0.39, d), bar(u, y - h * 0.39, d), bar(u, y - h / 2, d - 0.008)]),
    rear,
  );
}
// Recess the centre panel behind the bar. The plate sits inside a bevelled surround.
sheet(M.paint, nose.map(u => [
  bar(u, .749, -.014), [.805*u, .725, 2.169-.108*u**4],
  [.796*u, .644, 2.142-.077*u**4], [.785*u, .613, 2.153-.078*u**4],
]), rear);
box(M.trim,0,.683,2.161,.351,.148,.03,{b:.013,seg:1});
box(M.paint,0,.683,2.175,.317,.119,.012,{b:.005,seg:1});
disc(M.steel,.141,.725,2.181,.005,.003,{...both,n:8});
box(M.carbon,0,.755,2.188,.054,.014,.024,{b:.005,seg:1});
sheet(M.paint,nose.map(u=>[
  corner(end,u), [mix(.813,width(end),u),.738,2.06+.028*sin(PI*u)],
  [mix(.785,skin(end,.59)[0],u),.59+.087*u,2.075-.005*u]
]),rear);
sheet(M.carbon,nose.map(u=>[
  [mix(.785,skin(end,.59)[0],u),.59+.087*u,2.075-.005*u],
  [mix(.621,skin(end,.42)[0],u),.43,2.111-.041*u],
  [mix(.621,.931,u),.399,2.117-.047*u],
  [mix(.621,.931,u),.396,1.994]
]),rear);
tube(M.ruby,[[.786,.589,2.081],[.864,.627,2.08],[.949,.67,2.074]],.007,{...both,n:5,seg:6});

// A single chamfered frame, with a shallow return around the common jet rail.
const fans = jets.fans,
  fy = jets.fanY,
  fz = Z - 0.084;
const floor = v.hDep,
  half = fans[3] + 0.143,
  shelf = fy + 0.131;
const frame = [
  [0, floor],
  [half - 0.07, floor],
  [half, floor + 0.063],
  [half, 0.534],
  [half - 0.097, 0.624],
  [0, 0.624],
];
const edge = frame.map(([x, y]) => [x * 0.951, mix(y, 0.411, 0.092)]);
const outline = (pts) => [
  ...pts,
  ...pts
    .slice(1, -1)
    .reverse()
    .map(([x, y]) => [-x, y]),
];
extrude(M.carbon, outline(frame), 0.182, { holes: [outline(edge)], at: Z - 0.193, bevel: 0.005, bs: 1 });
// Close the shoulders behind the chamfers, leaving the lift pipes unobstructed.
extrude(
  M.black,
  outline([
    [0, floor],
    [0.62, floor],
    [0.712, 0.307],
    [0.712, 0.421],
    [0.815, 0.429],
    [0.815, 0.625],
    [0, 0.625],
  ]),
  0.022,
  { at: Z - 0.162 },
);
box(M.carbon, 0, floor + 0.031, Z - 0.059, 1.064, 0.062, 0.076, { b: 0.008, seg: 1 });
box(M.carbon, 0.646, 0.386, Z - 0.143, 0.102, 0.175, 0.109, { ...both, b: 0.021, seg: 1 });
box(M.carbon, 0, shelf, Z - 0.074, half * 1.91, 0.012, 0.118);
box(M.carbon, 0, 0.617, 2.101, 1.591, 0.026, 0.102, { b: 0.009, seg: 1 });
for (const x of [1, 2, 3].map((i) => (fans[i - 1] + fans[i]) / 2)) {
  box(M.carbon, x, (shelf + floor) / 2, Z - 0.079, 0.021, shelf - floor - 0.015, 0.134, { b: 0.008, seg: 1 });
}
for (const x of fans) {
  const opts = { axis: "z", x, y: fy, n: 32 };
  lathe(
    M.trim,
    [
      [0.107, Z - 0.14],
      [0.107, Z - 0.059],
      [0.113, Z - 0.038],
      [0.122, Z - 0.038],
      [0.13, Z - 0.14],
      [0.107, Z - 0.14],
    ],
    opts,
  );
  disc(M.black, x, fy, Z - 0.134, 0.111, 0.009);
  for (const a of range(0, PI, 3).slice(1)) box(M.trim, x, fy, Z - 0.051, 0.223, 0.005, 0.008, { rz: a });
  lathe(
    M.steel,
    [
      [0.014, Z - 0.022],
      [0.023, Z - 0.022],
      [0.04, Z - 0.041],
      [0.045, Z - 0.058],
      [0.042, Z - 0.061],
    ],
    opts,
  );
  disc(M.black, x, fy, Z - 0.028, 0.021, 0.006, { n: 16 });
}
// Keep the departure plane continuous under the rotor cells.
sheet(
  M.carbon,
  nose.map((u) => [
    [0.64 * u, floor, 1.93],
    [0.64 * u, floor, Z - 0.019],
    [0.64 * u, floor + 0.018, Z - 0.019],
  ]),
  { ...both, from: [0, 0.5, 1.7] },
);
for (const x of [0.298, 0.566]) box(M.trim, x, floor + 0.017, 2.018, 0.012, 0.034, 0.321, both);
function nozzle(x, y, z, axis, size) {
  const opt = { axis, x, y, z, ...both, n: 24 },
    k = axis === "y" ? -1 : 1;
  const shell = (m, pts) =>
    lathe(
      m,
      pts.map(([r, d]) => [r * size, d * size * k]),
      opt,
    );
  shell(M.steel, [
    [1.33, -1.65],
    [1.28, -0.68],
    [1.11, -0.46],
    [1.11, -0.14],
    [0.95, -0.09],
    [0.95, -1.65],
    [1.33, -1.65],
  ]);
  shell(M.hot, [
    [0.52, -1.24],
    [0.7, -0.5],
    [0.88, 0],
    [1, 0],
    [1, -0.08],
    [0.85, -0.67],
    [0.84, -1.3],
    [0.52, -1.24],
  ]);
  disc(M.black, x - (axis === "x" ? size : 0), y + (axis === "y" ? size : 0), z - (axis === "z" ? size : 0), size * 0.73, 0.01, opt);
}
for (const [x, y] of rig.jets.rear) nozzle(x, y, Z, "z", 0.046);
for (const [x, y, z] of rig.jets.roll) {
  disc(M.carbon, x - 0.065, y, z, 0.057, 0.082, { axis: "x", ...both, r2: 0.044 });
  nozzle(x, y, z, "x", 0.033);
}
for (const [x, y, z] of jets.lift) {
  if (x < 0) continue; // mirrored by nozzle()
  if (z > 0) {
    disc(M.carbon, x, 0.489, z - 0.041, 0.079, 0.145, { axis: "y", ...both });
    disc(M.alloy, x, 0.385, z, 0.056, 0.057, { axis: "y", ...both });
    disc(M.steel, x, 0.393, z, 0.059, 0.012, { axis: "y", ...both });
    lathe(
      M.steel,
      [
        [0.043, y + 0.058],
        [0.048, y + 0.072],
        [0.046, 0.383],
        [0.056, 0.39],
        [0.056, 0.433],
      ],
      { axis: "y", x, z, n: 24, ...both },
    );
    disc(M.hot, x, y + 0.092, z, 0.052, 0.01, { axis: "y", ...both });
  }
  nozzle(x, y, z, "y", z > 0 ? 0.043 : 0.028);
}
// Flat undertray with wheel cut-outs, removable battery cover and transverse seal channels.
const floorY = curve([
  [F, v.hApp],
  [A - 0.36, v.hApp],
  [A + 0.43, v.hBelly],
  [D - 0.4, v.hBelly],
  [D + 0.44, v.hDep],
  [Z, v.hDep],
]);
sheet(
  M.trim,
  range(-1.92, 1.94, 48).map((z) => range(-0.625, 0.625, 8).map((x) => [x, floorY(z), z])),
  { from: [0, 2, 0] },
);
for (const [a, b] of [
  [-1.92, A - arch],
  [A + arch, D - arch],
  [D + arch, 1.944],
])
  sheet(
    M.steel,
    range(a, b, 12).map((z) => [
      [0.625, floorY(z), z],
      [z < A || z > D ? 0.81 : 0.907, floorY(z), z],
    ]),
    { ...both, from: [0, 2, 0] },
  );
for (const x of [0.588, 0.794]) box(M.steel, x, v.hBelly, 0.024, 0.014, 0.008, 1.711, both);
for (const z of [-1.68, 1.61]) box(M.steel, 0, floorY(z) - 0.002, z, 1.153, 0.012, 0.075);
for (const z of [-0.895, 0.944]) box(M.black, 0, v.hBelly - 0.001, z, 1.757, 0.006, 0.048);
for (const x of [0.869, 0.59, 0.556]) box(M.black, x, v.hBelly - 0.001, 0.025, x > 0.8 ? 0.05 : 0.008, 0.005, 1.868, both);
for (const z of range(-0.77, 0.77, 6)) {
  box(M.black, 0, v.hBelly - 0.0004, z, 1.109, 0.002, 0.007);
  for (const x of [0.527, 0.646, 0.81]) disc(M.alloy, x, v.hBelly - 0.002, z, 0.008, 0.005, { axis: "y", two: true, n: 6 });
}
for (const z of [-1.32, 1.261]) for (let i = 0; i < 6; i++) box(M.carbon, 0.315, floorY(z + i * 0.043), z + i * 0.043, 0.466, 0.017, 0.024, { ...both, rx: 0.22 });
// Low cockpit. Keep head restraint tops below the glass, including the outer bolsters.
box(M.cabin, 0, 0.264, 0.12, 1.53, 0.11, 2.82);
box(M.cabin, 0, 0.535, -0.874, 1.46, 0.306, 0.43, { b: 0.061 });
box(M.trim, 0, 0.658, -0.811, 1.496, 0.069, 0.37, { b: 0.03 });
box(M.alloy, 0, 0.604, -0.655, 1.44, 0.009, 0.04);
box(M.cabin, 0, 0.532, 1.09, 1.28, 0.462, 0.37, { b: 0.05 });
box(M.cabin, 0, 0.748, 1.34, 1.16, 0.134, 0.71, { b: 0.051 });
box(M.trim, 0, 0.394, 0.015, 0.222, 0.175, 1.4, { b: 0.047 });
box(M.carbon, 0, 0.559, -0.509, 0.238, 0.351, 0.036, { b: 0.016, rx: -0.58 });
box(M.screen, 0, 0.561, -0.492, 0.219, 0.327, 0.01, { rx: -0.58 });
S.steering([-0.383, 0.608, -0.417], { rad: 0.14, spokes: 2 });
for (const x of [-0.385, 0.385]) {
  box(M.seat, x, 0.366, 0.114, 0.486, 0.107, 0.532, { b: 0.051 });
  box(M.seat, x, 0.63, 0.421, 0.438, 0.563, 0.122, { b: 0.055, rx: 0.31 });
  box(M.seat, x, 0.909, 0.513, 0.26, 0.178, 0.133, { b: 0.06, rx: 0.31 });
  for (const s of [-1, 1]) box(M.leather, x + s * 0.203, 0.604, 0.356, 0.087, 0.439, 0.174, { b: 0.042, rx: 0.31 });
  box(M.cabin, x * 1.92, 0.508, 0.038, 0.08, 0.38, 1.714, { b: 0.038 });
}
// Inboard wheelhouse walls close off the cabin when viewed from below.
for (const z of [A, D]) box(M.cabin, 0.616, 0.316, z, 0.014, 0.36, 0.802, both);
// Faceted fairings around the bronze throats and channels for the wing stays.
for (const [x, y] of rig.jets.rear)
  lathe(
    M.carbon,
    [
      [0.065, -0.109],
      [0.062, -0.053],
      [0.054, -0.025],
      [0.048, -0.03],
      [0.048, -0.109],
      [0.065, -0.109],
    ],
    { ...both, axis: "z", x, y, z: Z, n: 24 },
  );
box(M.carbon, 0.452, 0.879, 2.017, 0.048, 0.009, 0.15, { ...both, b: 0.004, seg: 1 });
// Recessed center vent, perimeter rails and service fixings beneath the rear floor.
for (const z of [A, D]) {
  lathe(
    M.steel,
    [
      [0.138, 0.003],
      [0.146, -0.004],
      [0.157, -0.005],
      [0.166, 0.003],
    ],
    { axis: "y", y: floorY(z), z, n: 32 },
  );
  for (const a of range(0, 2 * PI, 8).slice(1)) disc(M.alloy, 0.151 * cos(a), floorY(z) - 0.005, z + 0.151 * sin(a), 0.007, 0.005, { axis: "y", n: 6 });
}
const body = flush(node("Body"));
function moving(name, origin, draw) {
  draw();
  const group = flush(node(name));
  group.position.set(...origin);
  body.add(group);
  if (!process.env.DRAFT) S.bake(group);
}
for (const x of fans)
  moving("Fan", [x, fy, fz], () => {
    for (const a of range(0, 2 * PI, 11).slice(1)) {
      sheet(
        M.steel,
        range(0, 1, 5).map((t) =>
          range(0, 1, 3).map((u) => {
            const phi = a + 0.51 * t * t + 0.49 * u,
              rad = 0.026 + 0.079 * t;
            return [cos(phi) * rad, sin(phi) * rad, 0.025 * (u - 0.5) + 0.006 * t];
          }),
        ),
        { from: [0, 0, -2] },
      );
    }
    disc(M.steel, 0, 0, 0, 0.041, 0.042, { r2: 0.029 });
  });
moving("Skirts", [0, 0, 0], () => {
  for (const z of [-0.895, 0.944]) box(M.trim, 0, v.hBelly + 0.045, z, 1.75, 0.07, 0.018);
  box(M.trim, 0.869, v.hBelly + 0.045, 0.025, 0.017, 0.07, 1.84, both);
});
moving("Wing", [0, 0.895, 2.041], () => {
  sheet(
    M.carbon,
    range(-1, 1, 30).map((u) =>
      [
        [-0.062, 0],
        [-0.05, 0.009],
        [0.038, 0.014],
        [0.145, 0.024],
        [0.156, 0.025],
        [0.156, 0.015],
        [0.04, -0.003],
        [-0.051, -0.007],
        [-0.062, 0],
      ].map(([z, y]) => [u * 0.844, y - 0.008 * u * u, z - 0.049 * u ** 4]),
    ),
    { from: [0, 0.006, 0.05] },
  );
  extrude(
    M.carbon,
    [
      [-0.113, -0.008],
      [-0.11, 0.019],
      [0.105, 0.041],
      [0.11, -0.012],
    ],
    0.012,
    { ...both, plane: "zy", at: 0.841 },
  );
  extrude(
    M.steel,
    [
      [-0.026, 0],
      [0.067, 0],
      [0.027, -0.047],
      [0.031, -0.252],
      [-0.009, -0.252],
      [0.003, -0.049],
    ],
    0.022,
    { ...both, plane: "zy", at: 0.441 },
  );
  disc(M.alloy, 0.451, -0.021, 0.018, 0.012, 0.028, { ...both, axis: "x", n: 10 });
});
// Use only the barrel, hub and brakes from the kit. The custom ribs below replace its spokes.
const wheel = (tw) => ({ tw, rimR: 0.728, tread: "road", pitches: 38, n: 0, dish: 0.15, cap: M.steel, lugs: 5, capR: 0.13 });

// Build a concave forged face onto the kit's bead seats. Six pairs of ribs
// carry contrasting swept aero inserts, leaving the rotor visible between them.
function spokes(tw) {
  const h = tw / 2;
  for (let i = 0; i < 6; i++) {
    const angle = (i * PI) / 3;
    function vane(m, pts, depth, x) {
      const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([u, v]) => new T.Vector2(u, v))), {
        depth,
        bevelSize: 0.002,
        bevelThickness: 0.002,
        bevelSegments: 1,
      });
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const t = clamp((p.getY(j) - 0.046) / 0.2);
        p.setZ(j, p.getZ(j) + x + 0.022 * sin(PI * t) + 0.008 * t);
      }
      g.computeVertexNormals();
      put(m, g.rotateY(PI / 2).rotateX(angle));
    }
    for (const s of [-1, 1])
      vane(
        M.rim,
        [
          [0, 0.042],
          [s * 0.018, 0.046],
          [s * 0.066, 0.226],
          [s * 0.044, 0.237],
          [s * 0.011, 0.115],
        ],
        0.019,
        0.58 * h,
      );
    vane(
      M.insert,
      [
        [-0.01, 0.09],
        [0.084, 0.224],
        [0, 0.245],
        [-0.082, 0.226],
      ],
      0.005,
      0.79 * h,
    );
    for (let j = 0; j < 5; j++)
      put(
        M.black,
        new T.CylinderGeometry(0.004, 0.004, 0.003, 7)
          .rotateZ(PI / 2)
          .translate(0.015 + h * 0.05, 0.166 + (j % 2) * 0.016, 0)
          .rotateX(angle + 0.185 * j),
      );
  }
  lathe(
    M.steel,
    [
      [0.24, 0.802 * h],
      [0.245, 0.824 * h],
      [0.255, 0.834 * h],
      [0.257, 0.814 * h],
    ],
    { n: 52 },
  );
  const group = flush(node("Forging"));
  if (!process.env.DRAFT) S.bake(group);
  return group;
}
const frontWheel = wheel(0.267),
  rearWheel = wheel(0.31);
const faces = [spokes(frontWheel.tw), spokes(rearWheel.tw)];
await S.save(body, {
  front: frontWheel,
  rear: rearWheel,
  after(root) {
    for (const name of ["FL", "FR", "RL", "RR"]) {
      const target = root.getObjectByName(name);
      for (const mesh of faces[name[0] === "F" ? 0 : 1].children) target.add(mesh.clone());
    }
  },
});
