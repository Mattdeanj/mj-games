// A80 targa. s is distance aft of the nose, in metres. Axles stay at .94 and 3.49.
// Run with node tools/rig-hero/rigs/toyota-supra-mk4.mjs. supra-art.png is the source
// atlas, including masked graphics and plate from the supplied side and rear photos.
import { truck, curve, mix, seq, PI, T, smooth } from "../truck.mjs";
import { vinyl, embedArt } from "./stock-art.mjs";
const { sin, cos, max } = Math;
const range = (a, b, n) => seq(n + 1, (i) => mix(a, b, i / n)),
  both = { two: true },
  up = { ...both, from: [0, -2, 0] };
const shoulder = curve([
  [0.16, 0.565],
  [0.37, 0.655],
  [0.62, 0.752],
  [0.94, 0.808],
  [1.55, 0.856],
  [2.18, 0.88],
  [2.76, 0.894],
  [3.52, 0.953],
  [4, 0.976],
  [4.26, 0.936],
  [4.4, 0.83],
]);
const wheel = (tw, rimR) => ({ tw, rimR, tread: "slick", n: 5, dish: 0.14, lugs: 5, capR: 0.13, lip: 0.045 });
const art = vinyl({ alphaTest: 0.25, roughness: 0.29, metalness: 0.13 });
await truck("toyota-supra-mk4", {
  mats: (mat) => ({
    paint: mat("Paint", 0xff6412, 0.29, 0.245, { clearcoat: 1, clearcoatRoughness: 0.08 }),
    rim: mat("Rim", 0xe6e6e3, 0.68, 0.21),
    glass: mat("Glass", 0x243048, 0.32, 0.09, { transparent: true, opacity: 0.54, clearcoat: 1, side: T.DoubleSide }),
    cover: mat("ClearOptics", 0xbac8db, 0.18, 0.085, { clearcoat: 1, transparent: true, opacity: 0.155, depthWrite: false }),
    amber: mat("Amber", 0xf58b1b, 0.25, 0.26),
    blue: mat("Cobalt", 0x164b9e, 0.22, 0.4),
    red: mat("Harness", 0xba1016, 0.12, 0.4),
    caliper: mat("Caliper", 0x373a41, 0.56, 0.31),
  }),
  openNose: true,
  body: {
    s0: 0.55,
    s1: 4.322,
    plan: curve([
      [0.16, 0.666],
      [0.28, 0.793],
      [0.53, 0.873],
      [0.95, 0.902],
      [1.38, 0.878],
      [2.22, 0.868],
      [2.84, 0.896],
      [3.48, 0.924],
      [3.94, 0.903],
      [4.24, 0.863],
      [4.4, 0.765],
    ]),
    shoulder,
    top: (s) =>
      shoulder(s) +
      curve([
        [0.16, 0.019],
        [0.88, -0.012],
        [1.47, 0.012],
        [3.8, 0.016],
        [4.22, 0.049],
        [4.4, 0.032],
      ])(s),
    rocker: curve([
      [0.16, 0.208],
      [0.57, 0.18],
      [1.28, 0.17],
      [2.34, 0.196],
      [3.1, 0.167],
      [3.89, 0.18],
      [4.4, 0.293],
    ]),
    waist: 0.59,
    tuck: 0.054,
    tumble: 0.024,
    rs: 0.073,
    crownP: 2.6,
    open: [[1.53, 3.92]],
    lip: 0.058,
    crease: [
      { y: (s) => 0.564 + 0.054 * s, w: 0.032, d: 0.006 },
      { y: (s) => 0.275, w: 0.03, d: -0.014, fade: (s) => smooth(1.3, 1.6, s) * (1 - smooth(2.75, 3.09, s)) },
    ],
    step: 0.061,
    flankSteps: 10,
    cornerSteps: 5,
    crownSteps: 8,
  },
  arch: { W: 0.365, H: 0.364, n: 2.08, rear: { W: 0.38, H: 0.374 } },
  wheel: wheel(0.259, 0.764),
  rearWheel: wheel(0.286, 0.722),
  draw(c) {
    const { S, M, v, zs: z, flankX: X, topAt: hood, seam, seamTop } = c;
    const { box, ball, sheet, tube, disc, rod, ring, extrude } = S;
    const P = M.paint,
      K = M.black,
      B = M.trim,
      C = M.chrome,
      G = M.glass;
    const grid = (m, a, b, n, h, k, fn, o = up) =>
      sheet(
        m,
        range(a, b, n).map((s) => range(0, h, k).map((t) => fn(s, t))),
        o,
      );
    const line = (m, pts, r = 0.003, n = 6, two = true) => tube(m, pts, r, { n, two, seg: max(5, pts.length - 1) });
    c.archTrim(P, [
      [-0.004, -0.026],
      [-0.004, 0.002],
      [0.003, 0.01],
      [0.014, 0.011],
      [0.03, -0.003],
    ]);
    c.drawUnder({ rails: false, exhaust: false });
    // Curved sill extension, narrowing under the centre of the door
    sheet(
      P,
      range(1.304, 3.11, 38).map((s) => {
        const lift = 0.038 * sin((PI * (s - 1.304)) / 1.806) ** 0.63;
        return [
          [0.802, 0.286],
          [0.881, 0.273],
          [0.889, 0.252],
          [0.87, 0.161 + lift],
          [0.897, 0.145 + lift],
          [0.892, 0.141 + lift],
          [0.806, 0.14 + lift],
        ].map(([x, y]) => [x, y, z(s)]);
      }),
      both,
    );
    seam(
      [
        [1.57, 0.85],
        [1.521, 0.744],
        [1.493, 0.47],
        [1.46, 0.313],
        [1.49, 0.281],
        [2.713, 0.281],
        [2.79, 0.318],
        [2.9, 0.58],
        [2.892, 0.787],
        [2.813, 0.893],
      ],
      0.005,
      K,
      0.005,
    );
    seamTop(
      [
        [0.55, 0.457],
        [0.62, 0.469],
        [1.08, 0.554],
        [1.51, 0.646],
      ],
      0.005,
    );
    // A-pillar and header share the outside edge of the bowed windscreen.
    function screen(u, t) {
      const s = 1.416 + 0.86 * t + 0.174 * u * u * (1 - 0.72 * t);
      return [0.714 * u * (1 - 0.204 * t), 0.861 + 0.388 * t + 0.041 * sin(t * PI) - 0.035 * u * u, z(s)];
    }
    grid(G, -1, 1, 28, 1, 14, screen, { from: [0, 0, 1] });
    line(
      K,
      range(-1, 1, 28).map((u) => screen(u, 0)),
      0.022,
      8,
      false,
    );
    line(
      B,
      range(0, 1, 18).map((t) => screen(0.98, t)),
      0.035,
      10,
    );
    line(
      P,
      range(0, 1, 18).map((t) => screen(1.01, t)),
      0.029,
      12,
    );
    line(
      P,
      range(-1, 1, 28).map((u) => screen(u, 1)),
      0.039,
      12,
      false,
    );
    line(
      B,
      range(-1, 1, 28).map((u) => screen(u, 1.04)),
      0.028,
      8,
      false,
    );
    const belt = (s) => [0.735 - 0.014 * (s - 2), shoulder(s) - 0.009, z(s)];
    line(K, range(1.54, 3.57, 28).map(belt), 0.022, 8);
    const roof = curve([
      [2.752, 1.261],
      [2.94, 1.249],
      [3.23, 1.186],
      [3.6, 1.071],
      [3.97, 0.993],
    ]);
    const rw = (s) => 0.571 + 0.036 * (s - 2.75);
    function hatch(s, u) {
      return [rw(s) * u, roof(s) - 0.044 * u * u, z(s - 0.087 * u * u * smooth(3.55, 4, s))];
    }
    grid(P, 2.752, 2.886, 5, 1, 18, hatch);
    grid(G, 2.886, 3.97, 22, 1, 18, hatch);
    line(
      K,
      range(2.84, 3.97, 24).map((s) => hatch(s, 1)),
      0.015,
    );
    line(
      B,
      range(-1, 1, 24).map((u) => hatch(2.76, u)),
      0.029,
      8,
      false,
    );
    for (const s of [2.89, 3.965])
      line(
        K,
        range(-1, 1, 24).map((u) => hatch(s, u)),
        0.013,
        6,
        false,
      );
    function sail(s, t) {
      const [x, y, l] = hatch(s, 1),
        k = sin((t * PI) / 2);
      return [mix(x, 0.755, k), mix(y, shoulder(s) - 0.024, t ** 1.33), mix(l, z(s + 0.058 - 0.14 * smooth(3.45, 3.96, s)), t)];
    }
    grid(P, 2.752, 3.972, 34, 1, 12, sail, both);
    line(
      B,
      range(0, 1, 14).map((t) => sail(2.756, t)),
      0.029,
      8,
    );
    function quarter(a, b) {
      const t = mix(0.24 + 0.36 * a ** 4, 0.96 - 0.18 * a ** 5, b);
      let [x, y, l] = sail(2.828 + 0.614 * a, t);
      return [x + 0.016, y + 0.009, l];
    }
    grid(M.privacy, 0, 1, 22, 1, 10, quarter, both);
    for (let j of [0, 1])
      line(
        K,
        range(0, 1, 22).map((a) => quarter(a, j)),
        0.009,
      );
    line(
      K,
      range(0, 1, 8).map((b) => quarter(1, b)),
      0.009,
    );
    box(K, 0, 0.244, z(2.55), 1.44, 0.044, 2);
    box(B, 0.72, 0.533, z(2.265), 0.074, 0.65, 1.51, both);
    // One continuous bumper coordinate wraps from the centre to the arch.
    // q follows the surface, y is height, d is distance into a duct.
    const face = { ...both, from: [0, 0.37, 0] },
      side = { ...both, from: [0, 0.34, z(0.55)] };
    const fx = curve([
      [0, 0],
      [0.36, 0.36],
      [0.61, 0.608],
      [0.75, 0.742],
      [0.823, 0.799],
      [0.89, 0.836],
      [0.978, 0.858],
      [1.076, 0.869],
      [1.19, 0.875],
    ]);
    const fs = curve([
      [0, 0.032],
      [0.24, 0.041],
      [0.47, 0.069],
      [0.655, 0.11],
      [0.76, 0.15],
      [0.847, 0.21],
      [0.928, 0.285],
      [1.04, 0.401],
      [1.19, 0.55],
    ]);
    const flank = (s) => smooth(0.752, 0.972, s);
    const inset = curve([
      [0.155, -0.035],
      [0.18, -0.029],
      [0.221, 0.008],
      [0.292, 0.025],
      [0.382, 0.021],
      [0.445, 0.007],
      [0.478, 0],
      [0.506, 0.012],
      [0.541, 0.042],
    ]);
    const xAt = (q) => (q < 0.36 ? q : fx(q));
    const bumper = (q, y, d = 0) => {
      const f = flank(q),
        e = inset(y) + d;
      return [mix(xAt(q) - f * (e - 0.034 * smooth(0.48, 0.54, y)), X(0.55, y), smooth(1.08, 1.19, q)), y, z(fs(q) + e * (1 - f))];
    };
    const strip = (rows) =>
      sheet(
        P,
        range(0, 1.19, 41).map((q) => rows.map(([y, d]) => bumper(q, y, d))),
        face,
      );
    strip([
      [v.hApp, 0.19],
      [v.hApp, 0.018],
      [0.166, 0.001],
      [0.18, 0],
      [0.194, 0],
      [0.207, 0],
      [0.22, 0],
    ]);
    strip([
      [0.443, 0],
      [0.46, 0],
      [0.476, 0],
      [0.494, 0],
      [0.513, 0],
      [0.54, 0],
    ]);
    // Loft a rolled aperture into the surrounding painted sheet. Four corners
    // of each outer rectangle remain shared, including across the side return.
    const signed = (x, n) => Math.sign(x) * Math.abs(x) ** n;
    function duct(a, b, lo, hi, rx, ry, taper, depth, center = false) {
      const mid = (a + b) / 2,
        cy = (lo + hi) / 2;
      const pts = range(center ? -PI / 2 : -PI / 4, center ? PI / 2 : (PI * 7) / 4, center ? 24 : 32);
      const loop = (grow, d, outer = false) =>
        pts.map((angle) => {
          const x = cos(angle),
            y = sin(angle),
            scale = max(Math.abs(x), Math.abs(y));
          const q = outer ? mid + ((b - a) * x) / (2 * scale) : mid + (rx + grow + taper * y) * signed(x, 0.44);
          const h = outer ? cy + ((hi - lo) * y) / (2 * scale) : cy + (ry + grow) * signed(y, 0.48);
          return bumper(max(0, q), h, d);
        });
      sheet(
        P,
        [loop(0, 0, true), loop(0.009, -0.002), loop(0.003, 0.001), loop(0, 0.009), loop(-0.004, depth * 0.57), loop(-0.01, depth)],
        face,
      );
      if (!center)
        sheet(K, [loop(-0.009, depth - 0.002), pts.map((a) => bumper(mid + 0.0001 * cos(a), cy + 0.0001 * sin(a), depth + 0.004))], face);
    }
    duct(-0.434, 0.434, 0.22, 0.443, 0.39, 0.098, 0.022, 0.098, true);
    duct(0.434, 0.811, 0.292, 0.443, 0.168, 0.064, 0.003, 0.077);
    duct(0.434, 0.811, 0.22, 0.292, 0.157, 0.025, 0.008, 0.063);
    grid(P, 0.811, 0.978, 7, 0.223, 6, (q, t) => bumper(q, 0.22 + t), face);
    duct(0.978, 1.139, 0.22, 0.443, 0.061, 0.052, 0.014, 0.055);
    grid(P, 1.139, 1.19, 4, 0.223, 6, (q, t) => bumper(q, 0.22 + t), side);
    box(K, 0, 0.33, z(0.237), 0.91, 0.264, 0.051);
    for (let i = 0; i < 16; i++) box(i % 2 ? M.disc : M.steel, 0, 0.229 + i * 0.0135, z(0.201), 0.827, 0.014, 0.021);
    for (let i = -18; i <= 18; i++)
      for (const j of [-1, 1])
        rod(B, [i * 0.021 - 0.044 * j, 0.237, z(0.184)], [i * 0.021 + 0.044 * j, 0.426, z(0.184)], 0.0018, { n: 3 });
    const circle = (m, x, y, l, r, depth, n = 18) => disc(m, x, y, l, r, depth, { ...both, n });
    circle(B, 0.521, 0.361, z(0.153), 0.057, 0.063);
    circle(C, 0.521, 0.361, z(0.125), 0.047, 0.02);
    circle(M.steel, 0.521, 0.361, z(0.109), 0.04, 0.007);
    ball(M.day, 0.521, 0.361, z(0.108), 0.02, { ...both, sz: 0.41, n: 10 });
    box(B, 0.703, 0.382, z(0.193), 0.156, 0.087, 0.062, { ...both, b: 0.021, ry: -0.4, seg: 1 });
    box(M.amber, 0.699, 0.389, z(0.162), 0.127, 0.052, 0.04, { ...both, b: 0.016, ry: -0.4, seg: 1 });
    box(M.amber, 0.861, 0.465, z(0.435), 0.029, 0.034, 0.11, { ...both, b: 0.014, ry: 0.086, seg: 2 });
    // Blend the rounded leading edge into the actual transverse section of
    // the front wings. Interpolate between stations so the sheet turns down at the ends.
    const edge = c
      .section(c.B.s0)
      .reverse()
      .filter((p) => p[1] > 0.54);
    edge.push([X(0.55, 0.54), 0.54]);
    const endAt = (q) => {
      const i = q < 0.8 ? (q * c.B.crownSteps) / 0.8 : c.B.crownSteps + ((q - 0.8) / 0.39) * (edge.length - c.B.crownSteps - 1),
        j = Math.min(Math.floor(i), edge.length - 2);
      return edge[j].map((p, k) => mix(p, edge[j + 1][k], i - j));
    };
    function bonnet(q, t, d = 0) {
      const [a, , l] = bumper(q, 0.54),
        [b, h] = endAt(q);
      const s = mix(l, z(0.55), 0.65 * t + 0.35 * t * t);
      return [
        mix(a, b, t) + 0.002 * sin(PI * t) * flank(q) * (1 - smooth(1, 1.19, q)),
        mix(0.54, h, t + 0.42 * t * (1 - t)) + 0.012 * sin(PI * t) * smooth(0.23, 0.58, q) * (1 - smooth(0.79, 1.15, q)) + d,
        s - d * 0.72,
      ];
    }
    grid(P, 0, 1.189, 50, 1, 13, bonnet, { ...both, from: [0, -1, 0] });
    const shut = (q, t) => bonnet(q, t, 0.003);
    line(
      B,
      range(0, 0.36, 12).map((q) => shut(q, 0.09)),
      0.002,
    );
    line(
      B,
      range(0, 1, 12).map((t) => shut(0.36 + 0.103 * t, 0.09 + 0.91 * t)),
      0.002,
    );
    // Swept, asymmetric lenses. The bezels and the three optical elements
    // follow the compound curvature instead of a flat plane through the fender.
    const polar = (n, fn) => range(0, PI * 2, n).map(fn);
    const lampLoop = (k, d) =>
      polar(40, (a) => {
        const x = signed(cos(a), 0.59),
          y = signed(sin(a), 0.66);
        return bonnet(0.604 + k * (0.208 * x + 0.055 * y * (1 - x * 0.65)), 0.345 + k * (0.283 * y * (1 + 0.2 * x) + 0.052 * x), d);
      });
    sheet(K, [lampLoop(1.025, 0.001), lampLoop(1, 0.009), lampLoop(0.965, 0.01), lampLoop(0.65, 0.009), lampLoop(0.025, 0.009)], up);
    sheet(M.alloy, [lampLoop(0.92, 0.011), lampLoop(0.84, 0.0115)], up);
    sheet(M.steel, [lampLoop(0.966, 0.011), lampLoop(0.91, 0.012)], up);
    for (const [q, t, w, h] of [
      [0.471, 0.262, 0.066, 0.131],
      [0.614, 0.288, 0.058, 0.157],
      [0.745, 0.32, 0.056, 0.168],
    ]) {
      const rim = (r, d) => polar(20, (a) => bonnet(q + w * r * cos(a), t + h * r * sin(a), d));
      sheet(C, [rim(1.05, 0.01), rim(0.98, 0.022), rim(0.84, 0.021), rim(0.66, 0.012)], up);
      sheet(B, [rim(0.826, 0.018), rim(0.53, 0.019)], up);
      sheet(M.steel, [rim(0.55, 0.018), rim(0.401, 0.017), rim(0.348, 0.019)], up);
      sheet(M.alloy, [rim(0.718, 0.019), rim(0.602, 0.022)], up);
      sheet(q < 0.5 ? M.alloy : M.day, [rim(0.388, 0.021), rim(0.25, 0.022), rim(0.006, 0.023)], up);
    }
    sheet(
      M.steel,
      range(0.45, 0.71, 14).map((q) => [bonnet(q, 0.118, 0.012), bonnet(q, 0.134, 0.012)]),
      up,
    );
    sheet(M.cover, [lampLoop(1, 0.01), lampLoop(0.915, 0.024), lampLoop(0.66, 0.033), lampLoop(0.34, 0.035), lampLoop(0.002, 0.038)], up);
    // Recessed TRD scoops with tapered mouths and a rolled rear edge.
    for (const [x, w, s, len] of [
      [0.061, 0.21, 0.642, 0.192],
      [0.302, 0.121, 0.599, 0.249],
    ]) {
      const vent = (u, t, d = 0) =>
        hood(s + len * t + 0.056 * u ** 2 + 0.033 * (1 - u) ** 2 * t, x + w * (u + 0.266 * t - 0.235 * u * t), 0.003 + 0.006 * t + d);
      grid(K, 0, 1, 7, 1, 6, vent);
      for (let i = 1; i < 7; i++)
        line(
          M.steel,
          range(0.06, 0.94, 4).map((u) => vent(u, i / 7)),
          0.0027,
          3,
        );
      sheet(
        P,
        range(0, 1, 9).map((u) => [
          vent(u, 0.971, -0.004),
          vent(u, 0.997, 0.004),
          vent(u, 1.04, 0.003),
          vent(u, 1.13, 0),
          vent(u, 1.26, -0.017),
        ]),
        up,
      );
    }
    // Thin swept pinstripes on the leading edge of the bonnet.
    for (const [a, b, h] of [
      [0.002, 0.043, 0.404],
      [0.008, 0.029, 0.431],
      [0.014, 0.002, 0.421],
    ])
      sheet(
        B,
        range(0, 1, 6).map((t) =>
          [0, 0.006].map((w) => bonnet(mix(a, b, t) + w * (0.1 + sin(PI * t) ** 0.4), 0.236 + (h - 0.236) * t, 0.004)),
        ),
        up,
      );
    // Tail cap and recess, with an arched shoulder above the lamp housings
    const rear = (x, y, s) => [x, y, z(s - 0.106 * (x / 0.84) ** 4)];
    sheet(
      P,
      [...range(0, 1, 38), 1.025, 1.05, 1.075, 1.1].map((u) =>
        [
          [v.hDep, 4.32, 0.76],
          [v.hDep, 4.47, 0.8],
          [0.292, 4.483, 0.837],
          [0.331, 4.492, 0.84],
          [0.394, 4.482, 0.844],
          [0.579, 4.51, 0.849],
          [0.62, 4.495, 0.847],
          [0.656, 4.458, 0.832],
          [0.673, 4.424, 0.824],
          [0.742, 4.412, 0.813],
          [0.814, 4.403, 0.809],
          [0.848, 4.392, 0.801],
          [0.881, 4.375, 0.783],
          [0.916, 4.337, 0.758],
          [0.944, 4.276, 0.724],
        ].map(([y, s, w]) => {
          if (u <= 1) return rear(w * u, y, s - (y > 0.39 && y < 0.58 ? 0.092 * (1 - smooth(0.32, 0.48, w * u)) : 0));
          // Roll the last part of the bumper back into the quarter without a separate cap.
          const t = (u - 1) * 10;
          const [, , start] = rear(w, y, s);
          return [
            mix(w, X(4.236, y) - 0.014 + 0.026 * (1 - smooth(0.34, 0.44, y)) - 0.043 * smooth(0.84, 0.95, y), t * t) + 0.01 * sin(PI * t),
            y - 0.048 * t * smooth(0.845, 0.95, y),
            mix(start, z(4.236), t),
          ];
        }),
      ),
      both,
    );
    box(K, 0, 0.49, z(4.431), 0.397, 0.183, 0.034, { b: 0.013 });
    box(M.alloy, 0, 0.49, z(4.45), 0.366, 0.155, 0.008);
    // Flush A80 rear clusters. A compound cover encloses all four reflectors.
    // Keep only the two red cores on the brake-light material.
    const tailFace = { ...both, from: [0, 0.73, z(3.5)] };
    const onTail = (x, y, d) => rear(x, y, 4.427 + d - 0.052 * (y - 0.735));
    const surround = (k, d) =>
      polar(48, (a) => {
        const u = signed(cos(a), 0.56),
          w = signed(sin(a), 0.69);
        return onTail(0.504 + k * (0.284 * u - 0.016 * w * (u + 0.15)), 0.727 + k * (0.079 * w + 0.006 * u + 0.011 * (1 - u * u)), d);
      });
    sheet(P, [surround(1.11, -0.019), surround(1.07, 0.001), surround(1.026, 0.006)], tailFace);
    sheet(
      K,
      [surround(1.03, 0.006), surround(0.99, 0.011), surround(0.96, 0.005), surround(0.49, 0.004), surround(0.001, 0.005)],
      tailFace,
    );
    sheet(M.alloy, [surround(0.99, 0.011), surround(0.958, 0.012)], tailFace);
    for (const [x, y, r, m] of [
      [0.309, 0.732, 0.061, M.alloy],
      [0.44, 0.74, 0.063, M.tail],
      [0.571, 0.741, 0.063, M.tail],
      [0.699, 0.735, 0.059, M.amber],
    ]) {
      const lens = (f, d) => polar(24, (a) => onTail(x + r * f * cos(a), y + r * f * sin(a), d));
      sheet(C, [lens(1.08, 0.009), lens(1.02, 0.016), lens(0.952, 0.017), lens(0.917, 0.014)], tailFace);
      const bezel = m === M.tail ? M.ruby : m === M.amber ? M.amber : M.steel;
      sheet(bezel, [lens(0.925, 0.015), lens(0.84, 0.019), lens(0.705, 0.018), lens(0.68, 0.02)], tailFace);
      sheet(
        m,
        [lens(0.7, 0.019), lens(0.614, 0.022), lens(0.5, 0.02), lens(0.477, 0.023), lens(0.244, 0.024), lens(0.001, 0.024)],
        tailFace,
      );
      sheet(bezel, [lens(0.535, 0.022), lens(0.5, 0.023)], tailFace);
    }
    sheet(
      M.cover,
      [surround(1, 0.012), surround(0.91, 0.026), surround(0.74, 0.032), surround(0.46, 0.035), surround(0.002, 0.036)],
      tailFace,
    );
    box(B, 0, 0.902, z(4.359), 0.351, 0.034, 0.036, { b: 0.015, seg: 2 });
    box(M.tail, 0, 0.902, z(4.376), 0.317, 0.017, 0.016, { b: 0.007, seg: 1 });
    for (const [sx, sy] of [
      [1, 0.65],
      [0.39, 0.64],
      [0.69, 0.23],
    ])
      S.put(K, new T.TorusGeometry(0.042, 0.003, 4, 24).scale(sx, sy, 1), 0, 0.784, z(4.421));
    line(
      B,
      range(0, 0.235, 12).map((x) => rear(x, 0.678, 4.433)),
      0.003,
    );
    box(M.ruby, 0.878, 0.491, z(4.15), 0.026, 0.038, 0.118, { ...both, b: 0.01, seg: 1, ry: -0.19 });
    // Single left exit, following the same path as the nitrous plume.
    tube(
      M.steel,
      [
        [0, 0.18, z(0.86)],
        [0.19, 0.17, z(2.6)],
        [-0.27, 0.228, z(3.44)],
        [-0.615, 0.233, z(4.2)],
      ],
      0.039,
      { seg: 18 },
    );
    disc(M.steel, -0.615, 0.221, z(4.08), 0.097, 0.424, { n: 20 });
    disc(C, -0.615, 0.218, z(4.381), 0.073, 0.236);
    disc(K, -0.615, 0.218, z(4.502), 0.065, 0.008);
    ring(C, -0.615, 0.218, z(4.507), 0.068, 0.004, { n: 26, k: 5 });
    // Twin foil wing with tapered endplates and triangulated supports
    for (let i = 0; i < 2; i++) {
      const l = z(4.17 + i * 0.192),
        y = 1.312 + i * 0.027;
      sheet(
        M.alloy,
        range(-0.91, 0.91, 12).map((x) =>
          range(0, 2 * PI, 18).map((a) => [x, y + 0.016 * sin(a) + 0.012 * cos(a) + 0.012 * x * x, l + 0.119 * cos(a)]),
        ),
        { from: [0, y, l] },
      );
    }
    const fin = (m, x, pts, d) =>
      extrude(
        m,
        pts.map(([s, y]) => [z(s), y]),
        d,
        { plane: "zy", at: x, two: true },
      );
    fin(
      B,
      0.908,
      [
        [4.008, 1.222],
        [4.04, 1.323],
        [4.424, 1.405],
        [4.465, 1.4],
        [4.43, 1.207],
        [4.398, 1.186],
        [4.03, 1.188],
      ],
      0.014,
    );
    for (let i = 0; i < 2; i++) {
      const a = 3.89 + i * 0.184;
      fin(
        M.alloy,
        0.416,
        [
          [a, 0.982],
          [a + 0.032, 0.982],
          [a + 0.175, 1.31],
          [a + 0.121, 1.31],
        ],
        0.018,
      );
      box(M.steel, 0.424, 0.994, z(a + 0.023), 0.073, 0.026, 0.117, { ...both, b: 0.008, seg: 1 });
      rod(M.alloy, [0.424, 1.045 + i * 0.12, z(3.945 + i * 0.05)], [0.424, 1.145 + i * 0.118, z(4.165 + i * 0.05)], 0.009, both);
      disc(C, 0.926, 1.276 + i * 0.05, z(4.131 + i * 0.192), 0.012, 0.008, { ...both, n: 8, axis: "x" });
    }
    ball(P, 0.98, 0.961, z(1.811), 0.108, { ...both, sy: 0.56, sz: 0.68 });
    ball(M.steel, 0.98, 0.963, z(1.858), 0.09, { ...both, sy: 0.55, sz: 0.31 });
    rod(P, [0.8, 0.836, z(1.77)], [0.935, 0.947, z(1.81)], 0.039, { ...both, n: 12 });
    ball(K, X(2.636, 0.786), 0.786, z(2.636), 0.047, { ...both, sx: 0.26, sy: 0.61, sz: 2.72, n: 12 });
    ball(P, X(2.636, 0.79) + 0.012, 0.795, z(2.636), 0.043, { ...both, sx: 0.38, sy: 0.49, sz: 2.76, n: 12 });
    ball(K, X(2.96, 0.422) + 0.005, 0.422, z(2.96), 0.064, { ...both, sx: 0.23, sy: 1.06, sz: 0.7, n: 12 });
    // CABIN
    // Sculpted dash, driver-facing cluster, centre stack and tunnel
    const soft = (m, x, y, s, a, b, d, r = 0.018, rx = 0, two = false) => box(m, x, y, z(s), a, b, d, { b: r, seg: 1, rx, two });
    soft(B, 0, 0.697, 1.634, 1.45, 0.279, 0.47, 0.076);
    soft(K, -0.361, 0.804, 1.806, 0.469, 0.183, 0.245, 0.067);
    soft(B, 0, 0.418, 2.326, 0.27, 0.32, 1.37, 0.047);
    soft(M.steel, -0.036, 0.663, 1.946, 0.26, 0.31, 0.095, 0.026, -0.24);
    soft(K, -0.036, 0.675, 2, 0.218, 0.099, 0.018, 0.006, -0.24);
    soft(M.blue, -0.036, 0.675, 2.011, 0.167, 0.069, 0.009, 0.002, -0.24);
    for (let i = -1; i <= 1; i++) disc(M.alloy, i * 0.069 - 0.036, 0.593, z(2.026), 0.023, 0.024, { n: 12 });
    soft(B, 0, 0.69, 3.842, 1.408, 0.396, 0.173, 0.025);
    soft(B, 0, 0.585, 1.469, 1.371, 0.546, 0.16, 0.025);
    S.steering([-0.36, 0.736, z(2.108)], { rad: 0.151 });
    for (let i = 0; i < 5; i++) {
      const x = i < 3 ? -0.36 + 0.126 * (i - 1) : 0.144 * (i - 3),
        y = i < 3 ? 0.803 : 0.873,
        l = z(i < 3 ? 1.943 : 1.786),
        r = i === 1 ? 0.064 : 0.046;
      disc(M.alloy, x, y, l, r, 0.055, { n: 16 });
      disc(B, x, y, l + 0.03, r * 0.9, 0.01, { n: 16 });
      for (let a of range(-0.76 * PI, 0.76 * PI, 10))
        rod(
          M.day,
          [x + sin(a) * r * 0.69, y + cos(a) * r * 0.69, l + 0.036],
          [x + sin(a) * r * 0.84, y + cos(a) * r * 0.84, l + 0.036],
          0.0018,
          { n: 3 },
        );
      rod(M.red, [x, y, l + 0.038], [x + sin(i - 2) * r * 0.7, y + cos(i - 2) * r * 0.7, l + 0.039], 0.0029, { n: 5 });
    }
    disc(K, -0.045, 0.597, z(2.247), 0.073, 0.069, { axis: "y", r2: 0.021, n: 12 });
    rod(C, [-0.045, 0.614, z(2.247)], [-0.055, 0.71, z(2.28)], 0.011);
    ball(M.alloy, -0.055, 0.71, z(2.28), 0.034, { n: 10 });
    soft(K, 0.072, 0.596, 2.428, 0.04, 0.038, 0.261, 0.013, 0.19);
    soft(B, 0, 1.132, 2.156, 0.247, 0.068, 0.029);
    soft(M.steel, 0, 1.132, 2.173, 0.223, 0.053, 0.008, 0.003);
    rod(K, [0, 1.123, z(2.147)], [0, 1.158, z(2.011)], 0.011);
    for (let sign of [-1, 1]) {
      const x = 0.384 * sign;
      soft(M.blue, x, 0.422, 2.341, 0.473, 0.134, 0.507, 0.06);
      soft(B, x, 0.714, 2.62, 0.457, 0.615, 0.148, 0.064, 0.163);
      soft(M.blue, x, 0.735, 2.575, 0.367, 0.56, 0.114, 0.053, 0.163);
      soft(B, x, 1.011, 2.649, 0.318, 0.211, 0.104, 0.051, 0.163);
      for (const side of [-1, 1]) {
        soft(B, x + side * 0.198, 0.685, 2.508, 0.092, 0.475, 0.214, 0.042, 0.19);
        soft(B, x + side * 0.191, 0.477, 2.351, 0.094, 0.123, 0.466, 0.042);
        soft(K, x + side * 0.076, 0.934, 2.543, 0.094, 0.055, 0.053, 0.02);
        const strap = [
          [0.081, 0.934, 2.513],
          [0.102, 0.813, 2.502],
          [0.078, 0.631, 2.448],
          [0.036, 0.529, 2.401],
        ];
        sheet(
          M.red,
          strap.map(([dx, y, s]) => [-0.024, 0.024].map((w) => [x + side * dx + w, y, z(s)])),
          { from: [0, 0.6, 1.5] },
        );
      }
      soft(M.alloy, x, 0.529, 2.39, 0.093, 0.054, 0.038, 0.01);
      soft(B, sign * 0.669, 0.661, 2.361, 0.104, 0.073, 0.4, 0.026);
      soft(M.alloy, sign * 0.678, 0.753, 2.224, 0.037, 0.045, 0.16, 0.012);
    }
    line(
      M.alloy,
      [
        [0, 1.184, z(2.827)],
        [0.48, 1.17, z(2.827)],
        [0.59, 1.093, z(2.827)],
        [0.666, 0.782, z(2.811)],
        [0.666, 0.316, z(2.814)],
      ],
      0.023,
      8,
    );
    rod(M.alloy, [0.581, 1.092, z(2.816)], [0.475, 0.562, z(3.646)], 0.022, both);
    rod(M.alloy, [-0.579, 1.091, z(2.827)], [0.617, 0.451, z(2.849)], 0.019);
    soft(B, 0, 0.472, 3.4, 1.41, 0.172, 1.135, 0.046);
    disc(M.blue, 0.129, 0.676, z(3.286), 0.104, 0.565, { ...both, n: 18 });
    ball(M.blue, 0.129, 0.676, z(3.006), 0.103, { ...both, n: 10 });
    for (const s of [3.111, 3.469]) disc(M.alloy, 0.129, 0.676, z(s), 0.109, 0.036, { ...both, n: 16 });
    disc(C, 0.129, 0.676, z(2.91), 0.031, 0.093, { ...both, n: 10 });
    rod(M.red, [0.129, 0.686, z(2.88)], [0.129, 0.741, z(2.88)], 0.016, both);
    line(
      B,
      [
        [0.13, 0.674, z(2.87)],
        [0.237, 0.672, z(2.87)],
        [0.38, 0.57, z(2.88)],
      ],
      0.009,
    );
    for (const s of [0.94, 3.49]) {
      rod(M.steel, [0.24, 0.174, z(s - 0.16)], [0.66, 0.244, z(s)], 0.022, both);
      rod(M.steel, [0.24, 0.174, z(s + 0.16)], [0.66, 0.244, z(s)], 0.022, both);
    }
    // Side elevation calibrated at the photographed wheel centres (1234 and 409 px).
    // Only the figure mirrors. Readable text keeps its handedness on both doors.
    const px = (s) => 1234 - ((s - 0.94) * 825) / 2.55;
    for (const sign of [-1, 1]) {
      const decal = (a, b, top, low, n, k, letter = false, skirt = false) => {
        const flip = letter && sign < 0;
        art.add([px(flip ? a : b) - 100, top - 420, (px(a) - px(b)) * (flip ? -1 : 1), low - top], n, k, (u, t) => {
          const s = mix(b, a, u),
            y = skirt ? 0.264 - 0.055 * t : (746 - mix(top, low, t)) / 323;
          return [sign * (skirt ? 0.893 : a < 0.6 ? bumper(1.04 + s - 0.401, y)[0] + 0.006 : X(s, y) + 0.007), y, z(s)];
        });
      };
      decal(1.19, 3.125, 504, 641, 53, 9);
      decal(2.78, 3.12, 467, 504, 10, 3);
      decal(3.12, 3.86, 457, 511, 24, 6);
      decal(3.86, 4.326, 462, 571, 18, 7);
      decal(3.93, 4.215, 589, 660, 10, 6, true);
      decal(1.351, 2.985, 654, 675, 30, 2, true, true);
      decal(0.268, 0.331, 611, 647, 8, 3, true);
      decal(0.321, 0.512, 671, 696, 6, 2, true);
      art.add([603, 338, 100, 38], 1, 1, (u, t) => [sign * 0.93, 1.328 - t * 0.079, z(4.242 - sign * (u - 0.5) * 0.184)]);
      art.add([1098, 332, 191, 45], 6, 2, (u, t) => rear(sign * 0.649 + 0.164 * (u - 0.5), 0.37 - 0.046 * t, 4.496));
      art.add([797, 334, 213, 43], 2, 1, (u, t) => [sign * 0.384 + 0.144 * (u - 0.5), 1.061 - 0.032 * t, z(2.586 + 0.006 * t)]);
    }
    art.add([1461, 11, 334, 142], 1, 1, (u, t) => [(u - 0.5) * 0.364, 0.567 - 0.154 * t, z(4.456)]);
    art.add([441, 417, 200, 40], 3, 1, (u, t) => [(u - 0.5) * 0.36, 0.366 - 0.056 * t, z(4.5)]);
    art.add([14, 331, 295, 49], 6, 2, (u, t) => rear(0.311 + 0.34 * u, 0.891 - 0.054 * t, 4.403));
    art.add([363, 335, 180, 42], 5, 1, (u, t) => rear(-0.59 + 0.206 * u, 0.877 - 0.041 * t, 4.401));
    art.add([12, 417, 331, 42], 20, 2, (u, t) => {
      const p = screen(u - 0.5, 0.884 - 0.096 * t);
      p[1] += 0.004;
      return p;
    });
    // Flap on the passenger side follows the same quarter curvature as the vinyl.
    line(
      B,
      range(0, 2 * PI, 24).map((a) => {
        const s = 3.93 + 0.092 * cos(a),
          y = 0.746 + 0.07 * sin(a);
        return [X(s, y) + 0.01, y, z(s)];
      }),
      0.0024,
      4,
      false,
    );
    for (let i = 0; i < 2; i++)
      line(
        B,
        range(0, 1, 9).map((t) => {
          let p = screen(-0.87 + 0.85 * i + 0.7 * t, 0.051 + 0.066 * t);
          p[1] += 0.01;
          return p;
        }),
        0.007,
        5,
        false,
      );
  },
  prepareGLB: (glb) => embedArt(glb, new URL("supra-art.png", import.meta.url)),
  after(root, { S, M }) {
    root.getObjectByName("Body").add(art.mesh());
    // Turned lips, recessed hub and split-rim hardware in wheel space.
    for (const name of ["FL", "FR", "RL", "RR"]) {
      const front = name[0] === "F",
        h = front ? 0.1295 : 0.143,
        rr = 0.3302 * (front ? 0.764 : 0.722);
      S.lathe(
        M.alloy,
        [
          [rr - 0.014, 0.745 * h],
          [rr - 0.009, 0.86 * h],
          [rr, 0.867 * h],
          [rr + 0.002, 0.8 * h],
        ],
        { n: 42 },
      );
      S.lathe(
        M.rim,
        [
          [0, 0.939 * h],
          [0.032, 0.935 * h],
          [0.041, 0.859 * h],
          [0.055, 0.848 * h],
          [0.059, 0.754 * h],
        ],
        { n: 28 },
      );
      for (let i = 0; i < 25; i++) {
        const a = (i * PI * 2) / 25;
        S.put(M.black, new T.CircleGeometry(0.0038, 6).rotateY(PI / 2), h * 0.88, (rr - 0.009) * cos(a), (rr - 0.009) * sin(a));
        for (const rad of [0.147, 0.17])
          S.put(M.black, new T.CircleGeometry(0.004, 5).rotateY(PI / 2), 0.05 * h + 0.015, rad * cos(a + rad), rad * sin(a + rad));
      }
      S.ring(M.chrome, h * 0.94, 0, 0, 0.029, 0.003, { axis: "x", n: 20, k: 4 });
      S.ring(M.steel, h * 0.856, 0, 0, 0.055, 0.0025, { axis: "x", n: 24, k: 4 });
      S.disc(M.alloy, h * 0.948, 0, 0, 0.015, 0.005, { axis: "x", n: 14 });
      const g = S.flush(S.node("Polish"));
      for (const mesh of g.children) mesh.scale.setScalar(1 / (front ? 0.97 : 1.03));
      root.getObjectByName(name).add(...[...g.children]);
    }
  },
});
