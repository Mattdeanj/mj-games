// Mercedes-AMG G 63 in metres. Front along -Z.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const { sin, cos, PI, abs, pow } = Math,
  tau = PI * 2;
const sides = [-1, 1],
  seq = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const mix = T.MathUtils.lerp,
  smooth = T.MathUtils.smoothstep;
export function buildG63({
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

  paint.metalness = 0.39;
  paint.roughness = 0.201;
  paint.clearcoatRoughness = 0.062;
  roof.color.set(0x12161c);
  roof.roughness = 0.173;
  roof.clearcoat = 0.89;
  alloy.color.set(0xdde0e3);
  alloy.roughness = 0.18;
  satin.color.set(0x878b90);
  glass.opacity = 0.49;
  tint.opacity = 0.78;
  rim.color.set(0x35383e);
  leather.color.set(0x4f2825);
  stitch.color.set(0xb27a60);
  const nose = F + 0.136,
    end = Z - 0.164,
    ws = A + rig.ws,
    top = ws + rig.rake + 0.033,
    upper = R - 0.075;
  const loop = (m, p, t, n = 6) => line(m, [...p, p[0]], t, n);
  const wrap = (p, z) => p.map(([x, y]) => [x, y, z]);
  const wall = 0.884;
  // Flat doors meet the radiused shoulder, with a separate rolled edge on each flare.
  const arch = fillet(
    [
      [-0.534, 0.465],
      [-0.471, 0.805],
      [-0.343, 0.969],
      [-0.248, 1.013],
      [0.248, 1.013],
      [0.343, 0.969],
      [0.471, 0.805],
      [0.534, 0.465],
    ],
    0.069,
    detail ? 9 : 4,
  );
  const cut = (a) => arch.map(([z, y]) => [a + z, y]);
  const bodyLine = [
    [nose, 0.563],
    ...cut(A),
    ...cut(D),
    [end, 0.586],
    [end, B - 0.022],
    [ws, B - 0.022],
    [ws, 1.198],
    [nose, 1.198],
  ];
  box(black, 0, 0.69, 0.108, 1.298, 0.433, 4.178, 0.067);
  box(steel, 0, belly + 0.049, 0.06, 0.945, 0.098, 1.58, 0.025);
  box(black, 0, 1.04, 0.094, 1.663, 0.231, 4.206, 0.053);
  for (const s of sides) {
    box(steel, s * 0.496, 0.441, 0.033, 0.128, 0.161, 4.124, 0.024);
    side(paint, bodyLine, s * (wall - 0.047), 0.082, 0.006);
    for (const a of [A, D]) {
      const section = [
        [0, 0.64],
        [0, W - 0.019],
        [0.006, W - 0.006],
        [0.018, W],
        [0.048, W - 0.002],
        [0.064, W - 0.016],
        [0.073, wall + 0.017],
        [0.076, wall - 0.016],
      ];
      const point = (i, k) => {
        const [z, y] = arch[i],
          [d, x] = section[k],
          angle = Math.atan2(y - r, z);
        return [s * x, y + d * sin(angle), a + z + d * cos(angle)];
      };
      for (let k = 0; k < section.length - 1; k++)
        sheet(k === 0 ? black : k === 1 ? trim : paint, arch.length - 1, 1, (_, __, i, j) => point(i, k + j), s > 0);
      for (const i of [0, arch.length - 1]) {
        const p = section.map((_, k) => point(i, k));
        for (let j = 1; j < 6; j++) beam(trim, p[j], p[j + 1], 0.009);
      }
      line(
        gasket,
        arch.map((_, i) => point(i, 6)),
        0.006,
      );
      side(black, cut(a), s * 0.644, 0.022);
    }
    const trace = (m, p, t, x = wall + 0.001) =>
      line(
        m,
        p.map(([z, y]) => [x * s, y, z]),
        t,
      );
    // Visible door gaps, hinge barrels and the full-length protection strip.
    trace(
      black,
      fillet(
        [
          [ws - 0.039, B],
          [ws - 0.039, 0.553],
          [0.517, 0.553],
          [0.517, B],
        ],
        0.037,
      ).slice(1, -1),
      0.005,
    );
    trace(
      black,
      fillet(
        [
          [0.517, 0.553],
          [0.84, 0.553],
          [0.913, 0.861],
          [1.099, 1.075],
          [1.303, 1.098],
          [1.303, B],
        ],
        0.025,
      ),
      0.0045,
    );
    for (const [l, h] of [
      [nose + 0.02, ws - 0.053],
      [ws - 0.03, 0.507],
      [0.529, 1.294],
      [1.311, end - 0.033],
    ]) {
      box(gasket, s * 0.892, 1.137, (l + h) / 2, 0.035, 0.068, h - l, 0.011);
      box(roof, s * 0.911, 1.137, (l + h) / 2, 0.014, 0.05, h - l - 0.009, 0.006);
      box(satin, s * 0.919, 1.151, (l + h) / 2, 0.004, 0.006, h - l - 0.031);
    }
    for (const z of [ws - 0.039, 0.517])
      for (const y of [0.704, 1.231]) {
        box(paint, s * 0.899, y, z, 0.036, 0.055, 0.115, 0.011);
        disc(roof, s * 0.922, y, z, 0.017, 0.069, "y", 16);
        disc(satin, s * 0.922, y + 0.034, z, 0.011, 0.004, "y", 12);
      }
    for (const z of [0.308, 1.102]) {
      box(trim, s * 0.899, 1.229, z, 0.038, 0.055, 0.206, 0.016);
      box(roof, s * 0.927, 1.232, z, 0.037, 0.041, 0.17, 0.016);
      disc(alloy, s * 0.947, 1.231, z + 0.063, 0.011, 0.004, "x", 16);
    }
    lettering(alloy, "V8 BITURBO", 0.319, 0.032, 0.003, (u, y) => [s * 0.89, 1.024 + y, -0.656 - s * u]);
    if (s === 1)
      loop(
        gasket,
        rr(1.962, 0.997, 0.165, 0.139, 0.023).map(([z, y]) => [s * 0.887, y, z]),
        0.0035,
      );
    box(trim, s * 0.872, 0.478, 0.027, 0.125, 0.088, 1.855, 0.021);
    box(satin, s * 0.885, 0.397, 0.024, 0.221, 0.079, 1.803, 0.021);
    box(alloy, s * 0.992, 0.402, 0.024, 0.013, 0.038, 1.788, 0.006);
    for (let j = 0; j < 4; j++) box(black, s * (0.913 + j * 0.021), 0.437, 0.024, 0.012, 0.009, 1.761, 0.003);
    for (const z of [-0.54, 0.441]) box(steel, s * 0.687, 0.396, z, 0.409, 0.057, 0.089, 0.012);
    // Twin side pipes on both sills. The elliptical rolled lips sit outside the black bores.
    for (const z of [0.627, 0.751]) {
      disc(steel, s * 0.746, 0.323, z, 0.046, 0.411, "x", 32);
      put(alloy, new T.CylinderGeometry(0.053, 0.053, 0.151, 40).rotateZ(PI / 2).scale(1, 0.763, 1.053), s * 0.929, 0.325, z);
      put(black, new T.CylinderGeometry(0.047, 0.047, 0.012, 40).rotateZ(PI / 2).scale(1, 0.752, 1.04), s * 1.004, 0.325, z);
      put(alloy, new T.TorusGeometry(0.051, 0.004, 8, 40).rotateY(PI / 2).scale(1, 0.77, 1.04), s * 1.009, 0.325, z);
    }
  }
  // A steep windshield, straight roof gutter and three separate door apertures.
  const gx = (y) => wall - 0.073 * (y - B);
  const windows = [
    fillet(
      [
        [ws + 0.057, B + 0.03],
        [top + 0.057, upper - 0.048],
        [0.464, upper - 0.048],
        [0.464, B + 0.03],
      ],
      0.073,
      6,
    ),
    rr(0.915, 1.589, 0.684, 0.516, 0.069),
    rr(1.799, 1.589, 0.807, 0.516, 0.075),
  ];
  for (const s of sides) {
    const skew = (g) => {
      g.rotateY(-PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + s * (gx(p.getY(i)) - 0.03));
      g.computeVertexNormals();
    };
    punched(
      paint,
      fillet(
        [
          [ws - 0.039, B - 0.044],
          [top - 0.054, upper + 0.031],
          [end, upper + 0.031],
          [end, B - 0.044],
        ],
        0.026,
      ),
      windows,
      0.054,
      0.004,
      skew,
    );
    windows.forEach((p, i) => {
      const g = polygon(p, 0.008);
      skew(g);
      put(i ? tint : glass, g, s * 0.014);
      loop(
        gasket,
        p.map(([z, y]) => [s * gx(y), y, z]),
        0.019,
      );
      loop(
        roof,
        p.map(([z, y]) => [s * (gx(y) + 0.013), y, z]),
        0.007,
      );
    });
    for (const z of [0.517, 1.303])
      line(
        black,
        [
          [s * gx(B), B, z],
          [s * gx(upper), upper, z],
        ],
        0.004,
      );
    line(
      steel,
      [
        [s * 0.889, B - 0.01, ws],
        [s * 0.889, B - 0.01, end - 0.045],
      ],
      0.004,
    );
    box(paint, s * 0.853, upper + 0.023, 1.004, 0.049, 0.043, 2.615, 0.013);
    box(steel, s * 0.876, upper + 0.034, 1.004, 0.008, 0.014, 2.6, 0.003);
    beam(roof, [s * 0.875, 1.348, ws + 0.131], [s * 1.016, 1.409, ws + 0.158], 0.04);
    box(paint, s * 1.041, 1.474, ws + 0.164, 0.238, 0.187, 0.138, 0.047);
    box(roof, s * 1.041, 1.479, ws + 0.226, 0.235, 0.178, 0.036, 0.017);
    box(lens, s * 1.041, 1.479, ws + 0.245, 0.209, 0.154, 0.011, 0.005);
    box(crystal, s * 1.064, 1.461, ws + 0.095, 0.177, 0.019, 0.011, 0.005);
    box(alloy, s * 1.064, 1.465, ws + 0.09, 0.156, 0.006, 0.004);
  }
  const wind = (u, t) => [
    u * gx(B + (upper - B) * t),
    mix(B - 0.024, upper, t),
    mix(ws - 0.039, top - 0.051, t) - 0.026 * (1 - u * u),
  ];
  sheet(glass, 32, 12, (u, t) => wind(u * 2 - 1, t), true);
  for (const s of sides) {
    line(
      paint,
      seq(8, (i) => wind(s, i / 7)),
      0.038,
    );
    line(
      gasket,
      seq(8, (i) => wind(0.949 * s, i / 7)),
      0.014,
    );
    beam(gasket, [s * 0.393, 1.302, ws - 0.084], [s * 0.393 - 0.206, 1.377, ws - 0.07], 0.01);
    beam(black, [s * 0.393 - 0.317, 1.357, ws - 0.073], [s * 0.393 + 0.261, 1.4, ws - 0.067], 0.011);
  }
  for (const t of [0, 1])
    line(
      paint,
      seq(30, (i) => wind((2 * i) / 29 - 1, t)),
      0.037,
    );
  box(paint, 0, R - 0.047, 1.004, 1.719, 0.094, 2.657, 0.045);
  box(lens, 0, R - 0.002, 0.347, 1.066, 0.012, 0.694, 0.006);
  for (let i = -3; i <= 3; i++) box(paint, 0.19 * i, R, 1.476, 0.06, 0.015, 1.352, 0.007);
  // Raised bonnet and turn-signal pods atop the fenders.
  box(paint, 0, 1.159, (nose + ws) / 2, 1.766, 0.107, ws - nose + 0.023, 0.033);
  box(paint, 0, 1.24, ws - 0.032, 1.758, 0.128, 0.142, 0.034);
  const hood = (u, t) => [
    u * mix(0.594, 0.704, t),
    1.214 + 0.051 * t + 0.05 * (1 - pow(abs(u), 11)) + 0.012 * (1 - u * u),
    mix(nose - 0.015, ws - 0.072, t),
  ];
  sheet(paint, 62, 24, (u, t) => hood(2 * u - 1, t), true);
  sheet(
    paint,
    62,
    1,
    (u, t) => {
      const [x, y, z] = hood(2 * u - 1, 0);
      return [x, mix(1.168, y, t), z];
    },
    true,
  );
  for (const s of sides) {
    sheet(
      paint,
      22,
      1,
      (u, t) => {
        const [x, y, z] = hood(s, u);
        return [x, mix(1.197, y, t), z];
      },
      s > 0,
    );
    line(
      black,
      seq(27, (i) => {
        const [x, y, z] = hood(s, i / 26);
        return [x, 1.213, z];
      }),
      0.005,
    );
    box(gasket, 0.753 * s, 1.217, nose + 0.22, 0.153, 0.029, 0.174, 0.014);
    box(lens, 0.753 * s, 1.245, nose + 0.22, 0.134, 0.049, 0.149, 0.024);
    box(crystal, 0.753 * s, 1.254, nose + 0.221, 0.132, 0.048, 0.15, 0.023);
    box(orange, 0.753 * s, 1.248, nose + 0.145, 0.102, 0.009, 0.005);
    for (let i = -3; i <= 3; i++) box(satin, s * 0.753 + i * 0.013, 1.263, nose + 0.154, 0.004, 0.021, 0.003);
  }

  // Three-pointed badges on the grille and polished spare cover.
  function star(y, z, rad, facing) {
    ring(alloy, 0, y, z, rad, 0.055 * rad, "z", 64);
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3;
      for (const s of sides) {
        const pts = [
          [0, -0.105],
          [s * 0.116, 0.036],
          [0, 0.996],
        ].map(([x, h]) => [rad * (x * cos(a) - h * sin(a)), y + rad * (h * cos(a) + x * sin(a))]);
        front(s === 1 ? alloy : satin, pts, z + facing * 0.003, 0.009, 0.001);
      }
    }
  }
  const face = F + 0.082;
  box(paint, 0, 0.924, nose + 0.013, 1.764, 0.566, 0.156, 0.042);
  front(black, rr(0, 0.97, 1.106, 0.441, 0.065), face - 0.026, 0.022, 0.009);
  loop(roof, wrap(rr(0, 0.97, 1.116, 0.454, 0.074), face - 0.047), 0.015);
  for (let j = -6; j <= 6; j++) box(steel, 0, 0.969 + j * 0.031, face - 0.04, 1.068, 0.006, 0.005);
  for (let i = -6; i <= 6; i++) {
    const x = 0.084 * i;
    box(roof, x, 0.969, face - 0.051, 0.028, 0.41, 0.026, 0.007);
    box(alloy, x, 0.969, face - 0.068, 0.013, 0.401, 0.012, 0.005);
  }
  disc(black, 0, 0.969, face - 0.077, 0.159, 0.02, "z", 64);
  disc(lens, 0, 0.969, face - 0.088, 0.142, 0.009, "z", 64);
  star(0.969, face - 0.098, 0.144, -1);
  box(roof, 0.346, 1.05, face - 0.081, 0.149, 0.044, 0.012, 0.005);
  lettering(alloy, "AMG", 0.096, 0.025, 0.0023, (x, y) => [0.365 - x, 1.05 + y, face - 0.09]);
  for (let i = 0; i < 4; i++) beam(alloy, [0.303 - i * 0.008, 1.038, face - 0.09], [0.291 - i * 0.008, 1.062, face - 0.09], 0.0021);
  for (const s of sides) {
    const x = 0.711 * s;
    disc(paint, x, 0.963, face - 0.03, 0.173, 0.098, "z", 64);
    disc(gasket, x, 0.963, face - 0.082, 0.161, 0.019, "z", 64);
    ring(satin, x, 0.963, face - 0.091, 0.146, 0.007);
    disc(lens, x, 0.963, face - 0.095, 0.137, 0.013, "z", 64);
    ring(white, x, 0.963, face - 0.107, 0.119, 0.01, "z", 64);
    disc(roof, x, 0.964, face - 0.103, 0.096, 0.016);
    ring(steel, x, 0.965, face - 0.116, 0.078, 0.007);
    put(crystal, new T.SphereGeometry(0.072, 32, 18).scale(1, 1, 0.29), x, 0.967, face - 0.119);
    box(white, x, 0.967, face - 0.132, 0.112, 0.013, 0.01, 0.005);
    for (let j = -2; j <= 2; j++) box(alloy, x + 0.025 * j, 0.926, face - 0.121, 0.012, 0.019, 0.008, 0.003);
    box(paint, s * 0.785, 0.663, F + 0.161, 0.259, 0.175, 0.243, 0.045);
  }
  // Three cooling intakes and a brushed guard. Recessed open mesh behind the spars.
  box(paint, 0, app + 0.18, F + 0.143, 1.846, 0.36, 0.286, 0.052);
  box(black, 0, 0.543, F + 0.037, 1.764, 0.268, 0.071, 0.035);
  for (let i = -28; i <= 28; i++) {
    for (let j = -3; j <= 3; j++) {
      const x = i * 0.03 + (j % 2) * 0.015,
        y = 0.547 + 0.031 * j;
      if (abs(x) > 0.848) continue;
      line(
        trim,
        [
          [x - 0.015, y - 0.015, F - 0.002],
          [x, y, F - 0.002],
          [x + 0.015, y - 0.015, F - 0.002],
        ],
        0.0024,
        4,
      );
      if (detail)
        line(
          steel,
          [
            [x - 0.015, y + 0.016, F - 0.003],
            [x, y, F - 0.003],
            [x + 0.015, y + 0.016, F - 0.003],
          ],
          0.0017,
          4,
        );
    }
  }
  for (const s of sides) {
    loop(satin, wrap(rr(0.678 * s, 0.545, 0.446, 0.255, 0.074), F - 0.015), 0.017);
    box(alloy, 0.452 * s, 0.548, F - 0.009, 0.064, 0.299, 0.05, 0.019, 0, 0, 0.095 * s);
    box(steel, 0.672 * s, 0.538, F - 0.023, 0.386, 0.036, 0.047, 0.011);
    disc(black, s * 0.448, 0.586, F - 0.04, 0.015, 0.016);
    box(trim, s * 0.867, 0.623, F + 0.165, 0.143, 0.177, 0.231, 0.038);
  }
  for (const h of [0.414, 0.69]) box(alloy, 0, h, F - 0.018, 0.951, 0.038, 0.05, 0.016);
  box(roof, 0, 0.55, F - 0.012, 0.756, 0.068, 0.043, 0.012);
  box(satin, 0, 0.396, F + 0.093, 1.321, 0.075, 0.148, 0.023);
  // Swing door, inset window and rear lamps below the protection strip.
  const rear = end + 0.036;
  box(paint, 0, 0.917, end - 0.021, 1.759, 0.687, 0.119, 0.043);
  const rearHole = rr(0, 1.584, 1.418, 0.523, 0.081);
  punched(paint, rr(0, 1.563, 1.736, 0.727, 0.043), [rearHole], 0.069, 0.008, (g) => g.translate(0, 0, end - 0.009));
  front(tint, rearHole, rear - 0.016, 0.008);
  loop(gasket, wrap(rearHole, rear), 0.023);
  for (let i = 0; i < 12; i++) box(steel, 0, 1.363 + 0.039 * i, rear - 0.011, 1.364, 0.0016, 0.002);
  box(roof, 0, 1.885, rear, 0.469, 0.047, 0.058, 0.022);
  box(red, 0, 1.886, rear + 0.029, 0.433, 0.019, 0.009, 0.004);
  loop(gasket, wrap(rr(0, 1.29, 1.527, 1.203, 0.045), rear + 0.002), 0.006);
  box(gasket, 0, 1.129, rear + 0.044, 0.566, 0.487, 0.1, 0.042);
  box(paint, 0, dep + 0.089, Z - 0.155, 1.836, 0.178, 0.31, 0.045);
  box(trim, 0, dep + 0.104, Z - 0.095, 1.78, 0.066, 0.195, 0.022);
  box(black, 0, 0.582, Z - 0.005, 0.542, 0.157, 0.038, 0.014);
  lettering(alloy, "G 63", 0.278, 0.076, 0.007, (x, y) => [x, y + 0.585, Z + 0.019]);
  box(steel, 0, dep + 0.029, Z - 0.051, 0.927, 0.056, 0.099, 0.018);
  for (const s of sides) {
    const x = 0.699 * s;
    box(paint, s * 0.836, 0.61, end - 0.091, 0.183, 0.177, 0.349, 0.03);
    box(roof, x, 0.752, rear + 0.019, 0.321, 0.116, 0.068, 0.028);
    box(ruby, x, 0.754, rear + 0.056, 0.304, 0.096, 0.043, 0.021);
    loop(red, wrap(rr(x, 0.758, 0.268, 0.059, 0.027), rear + 0.081), 0.009);
    box(crystal, x, 0.753, rear + 0.079, 0.208, 0.018, 0.008, 0.004);
    for (let i = -6; i <= 6; i++) box(ruby, x + 0.016 * i, 0.754, rear + 0.084, 0.003, 0.019, 0.005);
    box(roof, s * 0.551, 1.138, rear + 0.012, 0.556, 0.061, 0.039, 0.011);
    box(satin, s * 0.551, 1.151, rear + 0.034, 0.544, 0.007, 0.005);
    lettering(alloy, s < 0 ? "AMG" : "G 63", 0.237, 0.048, 0.004, (u, y) => [s * 0.593 + u, 1.211 + y, rear + 0.007]);
  }
  box(roof, -0.621, 1.037, rear + 0.029, 0.191, 0.048, 0.068, 0.017);
  for (const y of [0.944, 1.465]) box(paint, 0.767, y, rear + 0.022, 0.114, 0.059, 0.059, 0.012);
  const spareZ = Z + 0.003,
    spareY = 1.16;
  disc(alloy, 0, spareY, spareZ, 0.428, 0.286, "z", detail ? 144 : 80);
  disc(paint, 0, spareY, spareZ + 0.146, 0.399, 0.021, "z", 96);
  ring(steel, 0, spareY, spareZ + 0.151, 0.399, 0.01, "z", 96);
  for (const d of sides) ring(alloy, 0, spareY, spareZ + 0.139 * d, 0.416, 0.013, "z", 96);
  star(spareY, spareZ + 0.166, 0.114, 1);

  box(leather, 0, 1.201, ws + 0.184, 1.728, 0.272, 0.453, 0.054);
  box(black, 0, 1.261, ws + 0.417, 1.606, 0.161, 0.079, 0.026);
  box(satin, 0, 1.158, ws + 0.453, 1.604, 0.012, 0.022);

  for (const s of sides) {
    for (const z of [0.493, 1.551]) {
      const x = 0.376 * s;
      box(leather, x, 0.866, z - 0.202, 0.48, 0.157, 0.505, 0.069);
      box(leather, x, 1.166, z, 0.48, 0.62, 0.178, 0.079, 0.151);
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

  box(roof, -0.19, 1.29, 0.046, 0.904, 0.207, 0.051, 0.022);
  box(lens, -0.19, 1.288, 0.072, 0.866, 0.172, 0.009, 0.004);
  box(leather, 0, 0.915, 0.302, 0.286, 0.291, 0.71, 0.036);
  for (const x of [-0.664, -0.154, -0.053, 0.048, 0.149, 0.663]) {
    disc(gasket, x, 1.112, 0.077, 0.047, 0.049);
    ring(alloy, x, 1.112, 0.104, 0.044, 0.004);
    for (let i = -2; i <= 2; i++) box(steel, x, 1.112 + i * 0.013, 0.106, 0.067, 0.004, 0.007);
  }
  flush(body);
  // Sport tyre with staggered shoulder blocks and four circumferential grooves.
  const spin = (m, p) =>
    put(
      m,
      new T.LatheGeometry(
        p.map(([x, y]) => new T.Vector2(y, x)),
        detail ? 144 : 64,
      ).rotateZ(-PI / 2),
    );
  spin(rubber, [
    [-0.112, 0.269],
    [-0.132, 0.291],
    [-0.14, 0.337],
    [-0.134, 0.369],
    [-0.119, 0.39],
    [-0.099, r - 0.009],
    [0, r - 0.009],
    [0.099, r - 0.009],
    [0.119, 0.39],
    [0.134, 0.369],
    [0.14, 0.337],
    [0.132, 0.291],
    [0.112, 0.269],
  ]);
  for (const [x, y] of [
    [0.131, 0.292],
    [0.135, 0.306],
    [0.137, 0.356],
    [0.134, 0.367],
  ])
    ring(rubber, x, 0, 0, y, 0.002, "x", 64);
  for (let i = 0; i < 64; i++) {
    const a = (tau * i) / 64;
    for (const j of [-2, -1, 0, 1, 2]) {
      const s = Math.sign(j),
        b = a + j * 0.019;
      const block = polygon(
        [
          [-0.021, -0.012],
          [-0.014, -0.018],
          [0.02, -0.012],
          [0.021, 0.015],
          [0.009, 0.018],
          [-0.02, 0.012],
        ],
        detail ? 0.009 : 0.01,
        detail ? 0.0009 : 0,
      );
      put(
        rubber,
        block
          .rotateX(-PI / 2)
          .rotateY(s * 0.167)
          .rotateZ(-s * (abs(j) === 2 ? 0.173 : 0))
          .translate(0.047 * j, r - (abs(j) === 2 ? 0.008 : 0.005), 0)
          .rotateX(b),
      );
      if (detail)
        for (const d of sides)
          put(
            rubber,
            new T.BoxGeometry(0.031, 0.001, 0.0015)
              .rotateY(0.21 * s)
              .translate(j * 0.047, r - (abs(j) === 2 ? 0.003 : 0), d * 0.007)
              .rotateX(b),
          );
    }
    for (const s of sides) {
      put(
        rubber,
        new T.BoxGeometry(0.016, 0.026, 0.027)
          .rotateZ(s * 0.595)
          .translate(0.123 * s, 0.385, 0)
          .rotateX(a + s * 0.038),
      );
      if (detail)
        put(
          rubber,
          new RoundedBoxGeometry(0.006, 0.021, 0.017, 1, 0.002)
            .rotateZ(0.29 * s)
            .translate(s * 0.134, 0.367, 0)
            .rotateX(a + s * 0.038),
        );
    }
  }
  for (const s of sides)
    lettering(trim, s === 1 ? "SPORT" : "AMG", 0.334, 0.029, 0.0028, (u, y) => {
      const a = (s > 0 ? 0 : PI) - u / 0.331;
      return [0.14, (0.332 + y) * cos(a), (0.332 + y) * sin(a)];
    });
  // Turned rim, cross-drilled rotors and ten twin spokes.
  spin(rim, [
    [-0.109, 0.275],
    [-0.107, 0.283],
    [0.121, 0.282],
    [0.134, 0.277],
    [0.134, 0.255],
    [0.117, 0.247],
    [-0.102, 0.25],
    [-0.109, 0.275],
  ]);
  ring(alloy, 0.134, 0, 0, 0.274, 0.004, "x", 72);
  ring(satin, 0.13, 0, 0, 0.254, 0.0035, "x", 66);
  disc(steel, 0.02, 0, 0, 0.214, 0.031, "x", 56);
  disc(satin, 0.041, 0, 0, 0.203, 0.013, "x", 56);
  for (let i = 0; i < 42; i++)
    for (let j = 0; j < (detail ? 3 : 1); j++) {
      const a = (tau * i) / 42 + 0.044 * j,
        h = 0.187 - 0.019 * j;
      disc(gasket, 0.048, h * cos(a), h * sin(a), 0.004, 0.003, "x", detail ? 9 : 6);
    }
  const caliper = ruby.clone(),
    script = alloy.clone();
  caliper.name = "Caliper";
  script.name = "CaliperScript";
  box(caliper, 0.065, 0.016, -0.171, 0.052, 0.183, 0.061, 0.026);
  lettering(script, "AMG", 0.092, 0.022, 0.002, (u, y) => [0.092, u, -0.171 - y]);
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    for (const d of sides) {
      const blade = (m, p, x, h) =>
        put(
          m,
          polygon(
            p.map(([u, y]) => [d * u, y]),
            h,
            0.0014,
          )
            .rotateY(PI / 2)
            .rotateZ(-0.168)
            .translate(x, 0, 0)
            .rotateX(a),
        );
      blade(
        rim,
        [
          [0, 0.061],
          [0.02, 0.059],
          [0.029, 0.156],
          [0.054, 0.253],
          [0.03, 0.263],
          [0.009, 0.142],
        ],
        0.075,
        0.028,
      );
      blade(
        satin,
        [
          [0.006, 0.079],
          [0.014, 0.082],
          [0.045, 0.25],
          [0.036, 0.251],
        ],
        0.091,
        0.003,
      );
    }
    if (i % 2 === 0) {
      disc(black, 0.109, 0.067 * cos(a), 0.067 * sin(a), 0.015, 0.013, "x", 16);
      disc(alloy, 0.117, 0.067 * cos(a), 0.067 * sin(a), 0.009, 0.009, "x", 6);
    }
  }
  disc(rim, 0.081, 0, 0, 0.085, 0.05, "x", 48);
  disc(black, 0.11, 0, 0, 0.042, 0.015, "x", 36);
  ring(alloy, 0.12, 0, 0, 0.038, 0.002, "x", 36);
  for (let i = 0; i < 3; i++) beam(alloy, [0.12, 0, 0], [0.12, 0.036 * cos((i * tau) / 3), 0.036 * sin((i * tau) / 3)], 0.003);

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
  spare.rotation.y = -PI / 2;
  spare.position.set(0, spareY, spareZ);
  body.add(spare);
  return root;
}
