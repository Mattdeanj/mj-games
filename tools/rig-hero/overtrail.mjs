// GX 550 Overtrail in metres. Local front is -Z, axle positions follow the rig card.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const { sin, cos, PI, abs, pow } = Math,
  tau = PI * 2;
const sides = [-1, 1],
  seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const mix = T.MathUtils.lerp,
  smooth = T.MathUtils.smoothstep;
export function buildGX({
  rig,
  v,
  root,
  body,
  wheel,
  detail,
  paint,
  trim,
  black,
  steel,
  alloy,
  glass,
  tint,
  leather,
  roof,
  lens,
  crystal,
  rim,
  rubber,
  red,
  white,
  orange,
  ruby,
  satin,
  gasket,
  stitch,
  put,
  flush,
  box,
  beam,
  disc,
  ring,
  tube,
  line,
  sheet,
  fillet,
  polygon,
  side,
  front,
  rr,
  lettering,
  punched,
}) {
  const { noseZ: F, tailZ: Z, r, hApp: app, hDep: dep, hBelly: belly } = v;
  const A = -v.a,
    D = v.b,
    R = rig.roof,
    B = rig.belt,
    W = rig.w / 2;

  paint.color.set(rig.color);
  paint.metalness = 0.34;
  paint.roughness = 0.239;
  roof.color.set(0x15181d);
  roof.clearcoat = 0.94;
  roof.roughness = 0.216;
  trim.color.set(0x28292a);
  rim.color.set(0x404143);
  glass.opacity = 0.54;
  tint.opacity = 0.838;
  leather.color.set(0x372e28);
  stitch.color.set(0xb19269);
  const nose = F + 0.123,
    end = Z - 0.118,
    ws = A + rig.ws - 0.055,
    top = ws + 0.465,
    upper = R - 0.072;
  const outline = (m, p, t) => line(m, [...p, p[0]], t);
  const curve = (p, x) => {
    for (let i = 1; i < p.length; i++) {
      let [a, b] = p[i - 1],
        [c, d] = p[i];
      if (x <= c) return mix(b, d, Math.max(0, (x - a) / (c - a)));
    }
    return p.at(-1)[1];
  };
  const flare = (z) => 1 - smooth(Math.min(abs(z - A), abs(z - D)), 0.46, 0.877);
  const contour = [
    [0, 0.897],
    [0.46, 0.91],
    [0.57, 0.919],
    [0.65, 0.92],
    [0.725, 0.927],
    [0.75, 0.935],
    [0.77, 0.936],
    [1.11, 0.933],
    [1.185, 0.944],
    [1.202, 0.943],
    [1.225, 0.933],
    [1.25, 0.909],
    [1.28, 0.887],
  ];
  function width(z, y) {
    return (
      W -
      1 +
      curve(contour, y) +
      flare(z) *
        curve(
          [
            [0, 0.042],
            [0.986, 0.043],
            [1.087, 0.04],
            [1.164, 0.009],
            [1.23, 0],
          ],
          y,
        ) -
      0.078 * (1 - smooth(z, nose, nose + 0.25)) -
      0.049 * smooth(z, end - 0.237, end)
    );
  }
  // Polygonal arch shoulders, with a projecting lip, inside returns and wheel tub.
  const profile = [
    [0, 1.012],
    [0.203, 1.001],
    [0.265, 0.984],
    [0.458, 0.849],
    [0.491, 0.807],
    [0.558, 0.503],
    [0.571, 0.404],
  ];
  const floor = (z) => {
    const d = Math.min(abs(z - A), abs(z - D));
    return Math.max(0.454, curve(profile, d), 0.567 - 0.37 * (z - nose), 0.595 - 0.43 * (end - z));
  };
  const belt = (z) => B - 0.059 * (1 - smooth(z, nose, ws));
  const sampleZ = seq(detail ? 161 : 76, (i) => mix(nose, end, i / (detail ? 160 : 75)));
  for (const a of [A, D]) for (const s of sides) for (const [d] of profile) sampleZ.push(a + s * d);
  const zs = [...new Set(sampleZ)].sort((a, b) => a - b);
  for (const s of sides) {
    const skin = (z, y, t = 0) => [s * (width(z, y) + t), y, z];
    const ys = [0.454, 0.57, 0.65, 0.725, 0.75, 0.77, 0.95, 1.09, 1.11, 1.185, 1.202, 1.225, 1.25, B];
    sheet(
      paint,
      zs.length - 1,
      ys.length - 1,
      (_, __, i, k) => {
        const z = zs[i],
          y = Math.min(belt(z), Math.max(ys[k], floor(z)));
        return skin(z, y);
      },
      s > 0,
    );
    sheet(
      black,
      zs.length - 1,
      1,
      (_, u, i) => {
        const z = zs[i],
          y = floor(z);
        return [s * mix(0.57, width(z, y), u), y, z];
      },
      s > 0,
    );
    for (const a of [A, D]) {
      const arch = fillet(
        [
          ...profile
            .slice(1)
            .reverse()
            .map(([d, y]) => [-d, y]),
          ...profile,
        ],
        0.026,
        detail ? 6 : 3,
      );
      const lip = (i, k) => {
        const [d, y] = arch[i],
          z = a + d,
          angle = Math.atan2(y - r, d);
        const [grow, offset] = [
          [0, -0.31],
          [0, 0.011],
          [0.012, 0.023],
          [0.079, 0.021],
          [0.088, 0.016],
          [0.094, -0.003],
        ][k];
        const zz = z + grow * cos(angle),
          yy = y + grow * sin(angle);
        return skin(zz, yy, offset);
      };
      for (const k of [0, 1, 2, 3, 4]) sheet(k === 0 ? black : trim, arch.length - 1, 1, (_, __, i, j) => lip(i, k + j), s > 0);
      line(
        gasket,
        arch.map((_, i) => lip(i, 4)),
        0.004,
      );
      side(
        black,
        arch.map(([d, y]) => [a + d, y]),
        0.648 * s,
        0.026,
      );
    }
    // Two door shuts per side. The rear edge follows the wheel cutout.
    for (const p of [
      [
        [ws - 0.027, 1.28],
        [-0.535, 1.118],
        [-0.63, 0.801],
        [-0.642, 0.539],
        [0.421, 0.539],
        [0.421, 1.28],
      ],
      [
        [0.421, 0.539],
        [0.802, 0.539],
        [0.92, 0.879],
        [1.205, 1.089],
        [1.246, 1.28],
      ],
    ]) {
      for (let i = 1; i < p.length; i++)
        line(
          gasket,
          seq(13, (j) => skin(...p[i - 1].map((x, k) => mix(x, p[i][k], j / 12)), 0.001)),
          0.0032,
        );
    }
    for (const z of [0.241, 1.076]) {
      const x = width(z, 1.154);
      box(gasket, s * x, 1.151, z, 0.019, 0.057, 0.179, 0.009);
      box(roof, s * (x + 0.025), 1.16, z, 0.047, 0.043, 0.203, 0.018);
      box(satin, s * (x + 0.049), 1.168, z - 0.01, 0.003, 0.005, 0.141);
    }
    box(trim, 0.898 * s, 0.452, 0.024, 0.106, 0.121, 1.819, 0.021);
    box(black, 0.892 * s, 0.379, 0.022, 0.233, 0.067, 1.785, 0.024);
    for (let k = 0; k < 4; k++) box(steel, s * (0.932 + 0.02 * k), 0.413, 0.022, 0.01, 0.008, 1.691);
    box(satin, s * 1.006, 0.383, 0.022, 0.009, 0.016, 1.65);
    for (const z of [-0.57, 0.53]) box(steel, 0.724 * s, 0.368, z, 0.443, 0.048, 0.088, 0.009);
    if (s < 0)
      outline(
        gasket,
        rr(1.895, 1.105, 0.177, 0.128, 0.029).map(([z, y]) => skin(z, y, 0.003)),
        0.0026,
      );
  }
  box(black, 0, 0.671, 0.156, 1.315, 0.498, 4.501, 0.055);
  box(steel, 0, belly + 0.041, 0.023, 0.864, 0.082, 1.62, 0.02);
  for (const s of sides) box(black, 0.482 * s, 0.415, 0.128, 0.118, 0.162, 4.04, 0.027);
  box(trim, 0, 1.07, 0.152, 1.754, 0.302, 4.666, 0.061);
  box(leather, 0, 1.222, 1.035, 1.755, 0.081, 2.909, 0.023);
  // Hood peaks and recessed centre, flowing into the cowl.
  const hood = (u, t) => {
    const z = mix(nose, ws + 0.042, t),
      x = u * width(z, belt(z));
    const crown = curve(
      [
        [0, 0.04],
        [0.49, 0.037],
        [0.564, 0.04],
        [0.6, 0.048],
        [0.672, 0.083],
        [0.71, 0.086],
        [0.755, 0.082],
        [0.807, 0.055],
        [0.857, 0.038],
        [0.889, 0],
      ],
      abs(x),
    );
    return [x, belt(z) + crown * (1 - pow(abs(u), 22)) - 0.011 * (1 - smooth(t, 0, 0.113)), z];
  };
  sheet(paint, detail ? 114 : 62, 26, (u, t) => hood(2 * u - 1, t), true);
  sheet(
    paint,
    64,
    1,
    (u, t) => {
      const [x, y, z] = hood(2 * u - 1, 0);
      return [x, mix(1.103, y, t), z];
    },
    true,
  );
  for (const s of sides)
    line(
      gasket,
      seq(30, (i) => hood(s * 0.916, i / 29)),
      0.0035,
    );

  // Spindle grille with staggered trapezoid vanes and polished leading edges.
  const face = F + 0.057;
  box(paint, 0, 0.89, nose + 0.055, 1.739, 0.659, 0.218, 0.064);
  const grille = fillet(
    [
      [-0.622, 0.657],
      [-0.459, 1.138],
      [-0.404, 1.161],
      [0.404, 1.161],
      [0.459, 1.138],
      [0.622, 0.657],
    ],
    0.028,
    5,
  );
  front(black, grille, face, 0.046, 0.007);
  outline(
    steel,
    grille.map(([x, y]) => [x, y, face - 0.03]),
    0.009,
  );
  for (let i = 0; i < 8; i++) {
    const y = 0.688 + 0.059 * i,
      w = 0.588 - 0.0199 * i;
    front(
      steel,
      [
        [-w, y - 0.01],
        [w, y - 0.01],
        [w - 0.008, y + 0.009],
        [-w + 0.008, y + 0.009],
      ],
      face - 0.029,
      0.021,
      0.002,
    );
    box(satin, 0, y + 0.009, face - 0.039, 2 * w - 0.018, 0.004, 0.004);
    const count = Math.floor(w / 0.061);
    for (let j = -count; j <= count; j++) {
      const x = j * 0.058 + (i % 2 ? 0.014 : -0.014);
      if (abs(x) > w - 0.036) continue;
      box(trim, x, y + 0.027, face - 0.024, 0.012, 0.05, 0.014, 0, 0, 0, j < 0 ? -0.59 : 0.59);
    }
  }
  // Oval with inset oblique L and a glazed backing.
  const oval = (m, z, scale) => {
    const g = new T.CylinderGeometry(1, 1, 0.013, 64).rotateX(PI / 2).scale(0.113 * scale, 0.081 * scale, 1);
    put(m, g, 0, 0.975, z);
  };
  oval(alloy, F + 0.009, 1);
  oval(lens, F + 0.002, 0.905);
  const emblem = [
    [0.022, 0.071],
    [-0.056, -0.022],
    [-0.045, -0.04],
    [0.087, -0.04],
    [0.075, -0.023],
    [-0.028, -0.019],
    [0.032, 0.069],
  ];
  front(
    alloy,
    emblem.map(([x, y]) => [x, y + 0.975]),
    F - 0.007,
    0.006,
    0.002,
  );
  for (const s of sides) {
    const shard = (m, p, z, d, b = 0.002) =>
      front(
        m,
        p.map(([x, y]) => [s * x, y]),
        z,
        d,
        b,
      );
    shard(
      roof,
      [
        [0.456, 1.154],
        [0.852, 1.152],
        [0.878, 1.083],
        [0.807, 1.017],
        [0.519, 1.006],
      ],
      face + 0.002,
      0.07,
      0.008,
    );
    shard(
      lens,
      [
        [0.49, 1.133],
        [0.857, 1.132],
        [0.812, 1.038],
        [0.535, 1.028],
      ],
      face - 0.034,
      0.008,
    );
    for (let j = 0; j < 3; j++) {
      const x = s * (0.593 + 0.082 * j);
      box(steel, x, 1.091, face - 0.043, 0.075, 0.06, 0.023, 0.009);
      box(crystal, x, 1.092, face - 0.061, 0.059, 0.044, 0.024, 0.011);
      box(white, x, 1.096, face - 0.064, 0.039, 0.014, 0.008, 0.003);
    }
    shard(
      white,
      [
        [0.479, 1.146],
        [0.518, 1.014],
        [0.82, 1.03],
        [0.871, 1.087],
        [0.786, 1.056],
        [0.531, 1.038],
      ],
      face - 0.069,
      0.008,
    );
    shard(
      roof,
      [
        [0.823, 1.012],
        [0.883, 1.083],
        [0.872, 0.786],
        [0.805, 0.762],
      ],
      face + 0.018,
      0.042,
    );
    for (let j = 0; j < 6; j++) box(steel, 0.846 * s, 0.798 + j * 0.036, face - 0.007, 0.058, 0.013, 0.019, 0, 0, 0, 0.07 * s);
    // Back the wraparound turn signal and the L-shaped running light.
    box(roof, s * 0.847, 1.096, nose - 0.012, 0.076, 0.119, 0.184, 0.018);
    box(lens, s * 0.845, 0.891, nose - 0.022, 0.061, 0.233, 0.079, 0.021);
    shard(
      roof,
      [
        [0.483, 1.149],
        [0.51, 1.009],
        [0.823, 1.022],
        [0.877, 1.094],
        [0.783, 1.066],
        [0.537, 1.042],
      ],
      face - 0.048,
      0.035,
    );
    box(orange, 0.876 * s, 1.103, nose + 0.028, 0.02, 0.045, 0.114, 0.007);
    shard(
      paint,
      [
        [0.501, 1.004],
        [0.785, 1.005],
        [0.77, 0.739],
        [0.61, 0.68],
      ],
      face + 0.009,
      0.064,
      0.011,
    );
    box(trim, s * 0.762, 0.632, face + 0.072, 0.297, 0.139, 0.216, 0.033);
    box(gasket, s * 0.76, 0.658, face - 0.039, 0.194, 0.065, 0.048, 0.02);
    for (let j = 0; j < 2; j++) box(crystal, s * (0.718 + 0.079 * j), 0.655, face - 0.065, 0.065, 0.033, 0.022, 0.011);
    box(white, s * 0.756, 0.657, face - 0.073, 0.106, 0.009, 0.004);
    disc(black, s * 0.684, 0.842, face - 0.028, 0.016, 0.012);
  }
  box(trim, 0, app + 0.091, F + 0.131, 1.706, 0.182, 0.262, 0.041);
  box(satin, 0, app + 0.068, F + 0.106, 1.179, 0.136, 0.212, 0.026);
  front(
    alloy,
    [
      [-0.611, 0.459],
      [-0.511, 0.686],
      [0.511, 0.686],
      [0.611, 0.459],
    ],
    F + 0.026,
    0.04,
    0.005,
  );
  for (let i = 0; i < 2; i++)
    for (let j = -2; j <= 2; j++) box(black, 0.2 * j, 0.557 + 0.066 * i, F + 0.005, 0.178, 0.048, 0.018, 0.008);
  for (const s of sides) {
    box(black, 0.749 * s, 0.506, F + 0.042, 0.184, 0.061, 0.019, 0.009);
    box(trim, 0.771 * s, 0.55, F + 0.208, 0.298, 0.166, 0.259, 0.052);
  }
  // Upper structure. Side frame cut from one panel so the stepped quarter
  // window has a continuous border under the sloping rear pillar.
  const gx = (y) => 0.888 - (y - B) * 0.137;
  const windows = [
    [
      [ws + 0.091, B + 0.037],
      [top + 0.062, upper - 0.04],
      [0.354, upper - 0.04],
      [0.354, B + 0.037],
    ],
    [
      [0.481, B + 0.037],
      [0.481, upper - 0.04],
      [1.261, upper - 0.04],
      [1.261, B + 0.056],
      [1.188, B + 0.037],
    ],
    [
      [1.328, B + 0.075],
      [1.328, upper - 0.04],
      [2.024, upper - 0.04],
      [2.12, B + 0.144],
      [2.054, B + 0.112],
      [1.509, B + 0.112],
    ],
  ].map((p) => fillet(p, 0.047, 5));
  for (const s of sides) {
    const panel = fillet(
      [
        [ws - 0.032, B - 0.019],
        [top - 0.023, upper + 0.012],
        [end - 0.214, upper + 0.012],
        [end, B + 0.014],
        [end, B - 0.019],
      ],
      0.02,
    );
    const skew = (g) => {
      g.rotateY(-PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + s * (gx(p.getY(i)) - 0.023));
      g.computeVertexNormals();
    };
    punched(paint, panel, windows, 0.046, 0.004, skew);
    windows.forEach((p, i) => {
      const g = polygon(p, 0.006);
      skew(g);
      put(i ? tint : glass, g, s * 0.015);
      outline(
        roof,
        p.map(([z, y]) => [s * gx(y), y, z]),
        0.018,
      );
      outline(
        gasket,
        p.map(([z, y]) => [s * (gx(y) + 0.013), y, z]),
        0.005,
      );
    });
    for (const [z, w] of [
      [0.417, 0.11],
      [1.296, 0.062],
    ]) {
      const g = polygon(rr(z, 1.57, w, 0.514, 0.008), 0.01);
      skew(g);
      put(roof, g, s * 0.027);
    }
    line(
      roof,
      [
        [s * 0.89, B + 0.012, ws + 0.075],
        [s * 0.89, B + 0.012, 1.165],
        [s * 0.88, B + 0.088, 1.512],
        [s * 0.88, B + 0.088, 2.061],
      ],
      0.014,
    );
    beam(roof, [s * 0.894, B + 0.034, ws + 0.074], [s * 0.817, upper, top + 0.046], 0.023);
    box(roof, 0.81 * s, upper + 0.009, 1.221, 0.083, 0.063, 2.431, 0.026);
    // Mirror with separate rim, indicator repeater and reflective insert.
    beam(gasket, [0.885 * s, 1.288, -0.225], [1.049 * s, 1.373, -0.212], 0.038);
    box(roof, 1.046 * s, 1.426, -0.21, 0.237, 0.175, 0.156, 0.047);
    box(gasket, 1.046 * s, 1.426, -0.134, 0.226, 0.161, 0.031, 0.014);
    box(alloy, 1.046 * s, 1.427, -0.119, 0.205, 0.14, 0.01, 0.005);
    box(crystal, 1.085 * s, 1.412, -0.288, 0.137, 0.017, 0.014, 0.006);
  }
  for (const rear of [false, true]) {
    const pane = (u, t) => [
      u * gx(mix(B, upper, t)),
      mix(B, upper, t),
      rear ? end - 0.205 * t + 0.038 * (1 - u * u) : mix(ws - 0.038, top - 0.024, t) - 0.061 * (1 - u * u),
    ];
    sheet(rear ? tint : glass, 32, 12, (u, t) => pane(2 * u - 1, t), !rear);
    for (const s of sides) {
      line(
        rear ? paint : roof,
        seq(10, (i) => pane(s, i / 9)),
        rear ? 0.056 : 0.04,
      );
      line(
        gasket,
        seq(10, (i) => pane(s * 0.943, i / 9)),
        0.012,
      );
    }
    for (const t of [0, 1])
      line(
        roof,
        seq(36, (i) => pane((2 * i) / 35 - 1, t)),
        0.034,
      );
    if (rear && detail)
      for (let i = 1; i < 14; i++)
        line(
          steel,
          seq(13, (j) => pane(j / 7 - 0.86, i / 15)),
          0.00075,
        );
  }
  for (const s of sides) {
    beam(trim, [s * 0.409, 1.301, ws - 0.083], [s * 0.409 - 0.236, 1.375, ws - 0.036], 0.009);
    beam(gasket, [s * 0.411 - 0.37, 1.364, ws - 0.042], [s * 0.411 + 0.159, 1.372, ws - 0.04], 0.012);
  }
  box(roof, 0, R - 0.044, 1.199, 1.672, 0.088, 2.419, 0.044);
  box(lens, 0, R - 0.002, 0.629, 1.238, 0.011, 0.774, 0.005);
  for (let i = -3; i <= 3; i++) box(roof, i * 0.185, R, 1.703, 0.062, 0.017, 1.203, 0.008);
  for (const s of sides) {
    for (const z of [0.265, 1.23, 2.179]) box(trim, 0.737 * s, R + 0.031, z, 0.082, 0.072, 0.156, 0.022);
    box(roof, 0.737 * s, R + 0.073, 1.226, 0.068, 0.063, 2.105, 0.03);
    box(steel, 0.771 * s, R + 0.074, 1.226, 0.007, 0.021, 1.917, 0.003);
  }
  box(roof, 0, 1.876, 2.388, 1.704, 0.095, 0.338, 0.041, 0.056);
  box(red, 0, 1.856, 2.558, 0.435, 0.019, 0.015, 0.006);

  // Liftgate with recessed plate, wraparound lamps and bright lettering.
  box(paint, 0, 0.933, end - 0.05, 1.793, 0.729, 0.195, 0.067);
  box(paint, 0, 0.971, end + 0.041, 1.387, 0.592, 0.063, 0.03);
  box(roof, 0, 1.238, end + 0.066, 1.822, 0.139, 0.098, 0.031);
  box(ruby, 0, 1.273, end + 0.114, 1.801, 0.045, 0.027, 0.013);
  box(red, 0, 1.278, end + 0.128, 1.787, 0.016, 0.011, 0.005);
  lettering(alloy, "LEXUS", 0.57, 0.051, 0.0048, (x, y) => [x, 1.213 + y, end + 0.119]);
  lettering(satin, "GX 550", 0.247, 0.036, 0.003, (x, y) => [x + 0.493, 0.773 + y, end + 0.076]);
  box(satin, 0, 0.967, end + 0.073, 0.562, 0.292, 0.021, 0.009);
  box(gasket, 0, 0.966, end + 0.086, 0.467, 0.224, 0.014, 0.005);
  box(steel, 0, 0.966, end + 0.095, 0.432, 0.196, 0.008, 0.003);
  lettering(alloy, "GX-550", 0.367, 0.084, 0.006, (x, y) => [x, 0.967 + y, end + 0.102]);
  box(roof, 0, 1.129, end + 0.083, 0.541, 0.032, 0.051, 0.012);
  beam(roof, [0.139, 1.363, end + 0.038], [0.499, 1.411, end + 0.001], 0.014);
  beam(trim, [0.254, 1.413, end + 0.007], [0.733, 1.404, end - 0.013], 0.011);
  for (const s of sides) {
    box(roof, s * 0.87, 1.237, end - 0.055, 0.101, 0.134, 0.294, 0.033);
    box(ruby, s * 0.894, 1.251, end - 0.064, 0.061, 0.078, 0.293, 0.023);
    box(red, s * 0.92, 1.272, end - 0.062, 0.013, 0.021, 0.259, 0.006);
    box(ruby, s * 0.791, 1.222, end + 0.118, 0.221, 0.084, 0.039, 0.017);
    box(red, s * 0.795, 1.238, end + 0.14, 0.186, 0.018, 0.008, 0.004);
    box(crystal, s * 0.801, 1.196, end + 0.14, 0.163, 0.026, 0.008, 0.004);
    line(
      gasket,
      [
        [s * 0.718, 1.172, end + 0.05],
        [s * 0.673, 0.741, end + 0.069],
        [s * 0.613, 0.697, end + 0.068],
        [0, 0.697, end + 0.068],
      ],
      0.004,
    );
    box(trim, s * 0.817, 0.673, end + 0.029, 0.218, 0.106, 0.179, 0.039);
    box(ruby, s * 0.821, 0.678, end + 0.117, 0.163, 0.04, 0.027, 0.009);
    box(trim, s * 0.803, 0.54, end - 0.205, 0.288, 0.187, 0.549, 0.042);
  }
  box(trim, 0, dep + 0.102, Z - 0.132, 1.827, 0.204, 0.264, 0.048);
  box(steel, 0, dep + 0.067, Z - 0.095, 1.37, 0.134, 0.19, 0.031);
  for (const s of sides) box(alloy, s * 0.434, dep + 0.068, Z - 0.039, 0.45, 0.109, 0.084, 0.019);
  box(black, 0, dep + 0.067, Z - 0.042, 0.401, 0.126, 0.079, 0.022);
  box(steel, 0, dep + 0.072, Z, 0.103, 0.092, 0.042, 0.012);
  box(black, 0, dep + 0.072, Z + 0.021, 0.067, 0.064, 0.012);
  for (let i = -9; i <= 9; i++) box(gasket, 0.066 * i, 0.64, Z - 0.047, 0.044, 0.016, 0.085, 0.005);
  // Dual-row cabin, saddle leather and floating centre display.
  box(leather, 0, 1.201, ws + 0.184, 1.728, 0.272, 0.453, 0.054);
  box(black, 0, 1.261, ws + 0.417, 1.606, 0.161, 0.079, 0.026);
  box(satin, 0, 1.158, ws + 0.453, 1.604, 0.012, 0.022);
  box(roof, 0, 1.248, ws + 0.475, 0.426, 0.271, 0.064, 0.026);
  box(lens, 0, 1.25, ws + 0.51, 0.389, 0.225, 0.013, 0.005);
  box(leather, 0, 0.91, 0.372, 0.293, 0.249, 0.762, 0.037);
  for (const s of sides) {
    for (const z of [0.493, 1.551]) {
      const x = 0.414 * s;
      box(leather, x, 0.866, z - 0.202, 0.509, 0.157, 0.505, 0.069);
      box(leather, x, 1.166, z, 0.508, 0.62, 0.178, 0.079, 0.151);
      for (const d of sides) {
        box(trim, x + 0.202 * d, 1.182, z - 0.066, 0.107, 0.538, 0.159, 0.048, 0.151);
        disc(satin, x + 0.076 * d, 1.487, z + 0.05, 0.009, 0.155, "y", 12);
        if (detail || z < 1)
          tube(
            stitch,
            [
              [x + 0.162 * d, 0.923, z - 0.172],
              [x + 0.162 * d, 1.248, z - 0.126],
              [x + 0.157 * d, 1.416, z - 0.105],
            ],
            0.003,
            detail ? 24 : 6,
          );
      }
      box(leather, x, 1.611, z + 0.067, 0.298, 0.208, 0.166, 0.068, 0.122);
      if (detail) for (let i = -4; i <= 4; i++) box(trim, x + 0.031 * i, 1.186, z - 0.09, 0.007, 0.379, 0.014, 0, 0.151);
    }
    disc(gasket, -0.404 + s * 0.077, 1.275, 0.029, 0.066, 0.04);
    ring(satin, -0.404 + s * 0.077, 1.275, 0.053, 0.057, 0.004);
    beam(white, [-0.404 + s * 0.077, 1.275, 0.056], [-0.431 + s * 0.077, 1.305, 0.056], 0.002);
    beam(steel, [-0.409, 1.23, 0.143], [-0.409 + 0.16 * s, 1.25, 0.138], 0.019);
  }
  beam(black, [-0.409, 1.177, 0.006], [-0.409, 1.234, 0.148], 0.046);
  put(leather, new T.TorusGeometry(0.177, 0.018, 10, 48).rotateX(-0.31), -0.409, 1.234, 0.148);
  box(trim, -0.409, 1.234, 0.148, 0.146, 0.115, 0.082, 0.033);
  box(roof, 0, 1.722, top + 0.067, 0.261, 0.077, 0.062, 0.024);
  beam(black, [0, 1.722, top + 0.067], [0, upper, top + 0.081], 0.014);
  // Rear bumper sensors and the machined tread plates below the doors.
  for (const s of sides) {
    for (const x of [0.32, 0.739]) {
      disc(black, s * x, 0.586, Z, 0.015, 0.007);
      disc(steel, s * x, 0.586, Z + 0.004, 0.011, 0.005);
    }
    for (let i = 0; i < 36; i++) box(gasket, s * 0.959, 0.42, -0.778 + 0.046 * i, 0.077, 0.005, 0.016, 0, 0, 0.21 * s);
    if (detail)
      for (let i = 0; i < 3; i++) {
        const x = s * (0.593 + 0.082 * i);
        ring(satin, x, 1.091, face - 0.068, 0.022, 0.002, "z", 20);
        disc(crystal, x, 1.091, face - 0.07, 0.018, 0.006, "z", 24);
      }
    for (const z of [0.265, 1.23, 2.179]) {
      box(roof, s * 0.737, R + 0.008, z, 0.104, 0.021, 0.206, 0.01);
      disc(steel, s * 0.78, R + 0.031, z, 0.012, 0.009, "x", 12);
    }
  }
  flush(body);
  // Six split spokes, machined facets and all-terrain shoulder blocks.
  const spin = (m, p) =>
    put(
      m,
      new T.LatheGeometry(
        p.map(([x, y]) => new T.Vector2(y, x)),
        detail ? 132 : 64,
      ).rotateZ(-PI / 2),
    );
  spin(rubber, [
    [-0.115, 0.219],
    [-0.131, 0.265],
    [-0.136, 0.317],
    [-0.13, 0.364],
    [-0.116, 0.391],
    [-0.094, r - 0.015],
    [0, r - 0.012],
    [0.094, r - 0.015],
    [0.116, 0.391],
    [0.13, 0.364],
    [0.136, 0.317],
    [0.131, 0.265],
    [0.115, 0.219],
  ]);
  for (const [x, y] of [
    [0.127, 0.254],
    [0.131, 0.273],
    [0.134, 0.343],
    [0.131, 0.359],
  ])
    ring(rubber, x, 0, 0, y, 0.0025, "x", 54);
  for (let i = 0; i < 52; i++)
    for (const s of sides) {
      const a = (tau * (i + (s > 0 ? 0.47 : 0))) / 52;
      for (const j of [0, 1]) {
        const b = a + 0.036 * j,
          x = s * (0.028 + j * 0.059),
          y = r - 0.008 - 0.004 * j;
        const block = polygon(
          [
            [-0.029, -0.013],
            [-0.014, -0.02],
            [0.027, -0.018],
            [0.028, 0.014],
            [0.009, 0.02],
            [-0.027, 0.013],
          ],
          detail ? 0.013 : 0.015,
          detail ? 0.0015 : 0,
        )
          .rotateX(-PI / 2)
          .rotateY(s * (j ? 0.256 : -0.283))
          .rotateZ(-s * j * 0.149)
          .translate(x, y, 0)
          .rotateX(b);
        put(rubber, block);
        if (detail)
          for (const d of sides)
            put(
              rubber,
              new T.BoxGeometry(0.044, 0.002, 0.002)
                .rotateY(s * 0.25)
                .translate(x, y + 0.007, d * 0.008)
                .rotateX(b),
            );
      }
      put(
        rubber,
        polygon(
          fillet(
            [
              [-0.012, -0.019],
              [0.005, -0.017],
              [0.012, -0.008],
              [0.011, 0.018],
              [-0.009, 0.016],
            ],
            0.003,
            detail ? 4 : 1,
          ),
          0.03,
          detail ? 0.0012 : 0,
        )
          .rotateZ(0.36 * s)
          .translate(0.116 * s, r - 0.033, 0)
          .rotateX(a + 0.036),
      );
      if (detail)
        put(
          rubber,
          new RoundedBoxGeometry(0.008, 0.033, 0.019, 1, 0.003)
            .rotateZ(0.24 * s)
            .translate(0.13 * s, r - 0.06, 0.006)
            .rotateX(a + 0.036),
        );
    }
  for (const s of sides)
    lettering(trim, s === 1 ? "ALL TERRAIN" : "OVERTRAIL", 0.529, 0.037, 0.0036, (u, y) => {
      const a = (s > 0 ? 0 : PI) - u / 0.309;
      return [0.136, (0.308 + y) * cos(a), (0.308 + y) * sin(a)];
    });
  // Molded radial ribs outside the tyre lettering, plus valve, lug seats and rotor.
  for (let i = 0; i < 104; i++) {
    const a = (tau * i) / 104;
    put(rubber, new T.BoxGeometry(0.003, 0.016, i % 4 ? 0.003 : 0.007).rotateZ(-0.086).translate(0.133, 0.35, 0).rotateX(a));
    if (detail) put(rubber, new T.BoxGeometry(0.003, 0.013, 0.003).rotateZ(0.12).translate(0.131, 0.268, 0).rotateX(a));
  }
  for (let i = 0; i < 42; i++) {
    const a = (tau * i) / 42;
    disc(gasket, 0.048, 0.149 * cos(a), 0.149 * sin(a), 0.0038, 0.003, "x", detail ? 10 : 6);
    if (detail) disc(gasket, 0.048, 0.13 * cos(a + 0.069), 0.13 * sin(a + 0.069), 0.003, 0.003, "x", 8);
  }
  disc(gasket, 0.125, 0.171, 0.09, 0.007, 0.032, "x", 10);
  disc(satin, 0.144, 0.171, 0.09, 0.006, 0.008, "x", 8);
  ring(steel, 0.05, 0, 0, 0.115, 0.003, "x", 48);
  ring(rim, 0.125, 0, 0, 0.205, 0.005, "x", 56);
  spin(rim, [
    [-0.116, 0.226],
    [-0.106, 0.234],
    [0.115, 0.235],
    [0.13, 0.227],
    [0.13, 0.203],
    [0.101, 0.194],
    [-0.108, 0.211],
    [-0.116, 0.226],
  ]);
  ring(satin, 0.13, 0, 0, 0.224, 0.004, "x", 64);
  disc(steel, 0.019, 0, 0, 0.174, 0.032, "x", 64);
  disc(satin, 0.041, 0, 0, 0.163, 0.012, "x", 64);
  box(trim, 0.061, 0.013, -0.146, 0.037, 0.131, 0.056, 0.014);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    for (const d of sides) {
      const spoke = (m, p, x, h) =>
        put(
          m,
          polygon(
            p.map(([u, y]) => [d * u, y]),
            h,
            0.002,
          )
            .rotateY(PI / 2)
            .rotateZ(-0.14)
            .translate(x, 0, 0)
            .rotateX(a),
        );
      spoke(
        rim,
        [
          [0.001, 0.048],
          [0.034, 0.05],
          [0.057, 0.138],
          [0.09, 0.19],
          [0.047, 0.21],
          [0.009, 0.139],
        ],
        0.077,
        0.034,
      );
      spoke(
        satin,
        [
          [0.013, 0.084],
          [0.031, 0.089],
          [0.077, 0.191],
          [0.061, 0.196],
        ],
        0.097,
        0.004,
      );
    }
    disc(gasket, 0.113, 0.071 * cos(a), 0.071 * sin(a), 0.016, 0.013, "x", 12);
    disc(alloy, 0.122, 0.071 * cos(a), 0.071 * sin(a), 0.01, 0.014, "x", 6);
  }
  disc(rim, 0.084, 0, 0, 0.089, 0.049, "x", 48);
  disc(roof, 0.116, 0, 0, 0.045, 0.016, "x", 36);
  ring(satin, 0.125, 0, 0, 0.042, 0.003, "x", 36);
  line(
    alloy,
    [
      [0.128, 0.038, -0.01],
      [0.128, -0.017, 0.021],
      [0.128, -0.017, -0.031],
    ],
    0.004,
  );
  flush(wheel);
  for (const [i, w] of v.wheels.entries()) {
    const hub = wheel.clone();
    hub.name = ["FL", "FR", "RL", "RR"][i];
    hub.position.set(w.lx, r, w.lz);
    if (w.left) hub.rotation.y = PI;
    root.add(hub);
  }
  const spare = wheel.clone();
  spare.name = "Spare";
  spare.rotation.z = -PI / 2;
  spare.position.set(0, 0.508, D + 0.591);
  body.add(spare);
  return root;
}
