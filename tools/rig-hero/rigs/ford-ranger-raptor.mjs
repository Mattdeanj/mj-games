// US Ranger Raptor. Stations run aft from the approach face, heights from the ground.
// Axle centres, rocker checks and bumper planes use the same Vehicle as the trail.
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { panels } from "../panels.mjs";
import { studio, T, seq, mix, smooth, curve, rect, fillet, circle, PI } from "../detail.mjs";
const S = studio("ford-ranger-raptor");
const { M, v, r, F, Z, L, A, D, rig, mat, box, disc, rod, ring, ball, extrude, sheet, tube, lathe, put, both } = S;
const { panel, band } = panels(S);
const { abs, sin, cos, sqrt, max, min, hypot } = Math;
const z = (s) => F + s,
  ax = [A - F, D - F],
  signs = [-1, 1],
  pair = { two: true };
const range = (a, b, n) => seq(n + 1, (i) => mix(a, b, i / n));
const soft = (b = 0.008, opts = {}) => ({ b, seg: 1, ...opts });
const pipe = (m, pts, radius, opts = {}) => tube(m, pts, radius, { n: 5, seg: Math.max(5, pts.length), ...opts });
const plate = (m, pts, at, d, b = 0, opts = {}) => extrude(m, pts, d, { at, bevel: b, bs: 1, ...opts });
const { paint: P, black: K, trim: B, steel: G, alloy: Al, glass: V, day: LED, tail: Tl, rubber: Rub, rim: R } = M;
Object.assign(P, { metalness: 0.43, roughness: 0.32, clearcoat: 0.54, clearcoatRoughness: 0.315 });
Object.assign(V, { opacity: 0.32, metalness: 0.15, clearcoat: 0.24, roughness: 0.12 });
Object.assign(R, { metalness: 0.58, roughness: 0.35 });
R.color.set(0x52545a);
B.color.set(0x303339);
Rub.color.set(0x2b2c2d);
Rub.roughness = 0.72;
const orange = mat("Lava", 0xf14a13, 0.15, 0.4),
  liner = mat("Liner", 0x25272a, 0.04, 0.84);
Tl.emissive.set(0xb50003);
Tl.color.set(0x720106);
M.amber.emissive.set(0xb63700);
// Forward of `front` the shell is one surface that turns the corner from the grille into the wing (see `corner`).
const nose = 0.168,
  front = 0.55,
  end = L - 0.204,
  split = 3.63,
  sill = 0.491;
const shoulder = curve([
  [nose, 1.207],
  [0.3, 1.232],
  [0.96, 1.267],
  [1.55, 1.302],
  [2.63, 1.32],
  [split, 1.39],
  [4.2, 1.395],
  [end, 1.389],
]);
const waist = curve([
  [0.3, 0.949],
  [0.8, 0.967],
  [1.26, 0.95],
  [1.64, 0.916],
  [2.31, 0.921],
  [3.23, 0.919],
  [3.56, 0.93],
  [3.65, 0.944],
  [4.18, 0.966],
  [4.72, 0.956],
  [end, 0.916],
]);
const opening = 0.537,
  rise = 0.541;
const delta = (s) => min(...ax.map((a) => abs(s - a)));
const lower = (s) => (delta(s) < opening ? r + rise * sqrt(1 - (delta(s) / opening) ** 2) : sill);
const edge = (s) => shoulder(s) - 0.072;
function side0(s, y) {
  const q = shoulder(s),
    d = delta(s),
    a = hypot(d, y - r);
  const wing = smooth(0.82, 0.59, a),
    door = smooth(1.31, 1.69, s) * smooth(3.61, 3.22, s);
  return (
    waist(s) -
    0.056 * smooth(0.81, 0.48, y) -
    0.021 * smooth(q - 0.155, q, y) +
    0.028 * wing +
    0.014 * smooth(0.69, 0.58, a) +
    0.006 * smooth(q - 0.22, q - 0.161, y) * smooth(q - 0.101, q - 0.161, y) -
    door *
      (0.026 * smooth(0.65, 0.89, y + 0.058 * (2.48 - s)) * smooth(1.063, 0.914, y + 0.058 * (2.48 - s)) +
        0.019 * smooth(0.51, 0.581, y) * smooth(0.66, 0.58, y))
  );
}
// The front corner in plan: a squircle that leaves the centre line square to the road and runs out tangent to the wing.
// The upper body turns over 0.44 m, the bumper more tightly, and the face leans back a little towards the bonnet.
const lean = (y) => 0.05 + 0.042 * smooth(0.78, 1.2, y),
  turn = (y) => mix(0.3, 0.44, smooth(0.66, 0.9, y)),
  square = 3.1;
const corner = (t) => (t >= 1 ? 1 : t <= 0 ? 0 : (1 - (1 - t) ** 2) ** (1 / square));
const skin = (s, y) => side0(s, y) * corner((s - lean(y)) / turn(y));
const flank = (s, y, o = 0) => [skin(s, y) + o, y, z(s)];
const cut = (s) => side0(s, edge(s)) - 0.065;
const hood = (s, u) =>
  shoulder(s) +
  0.015 * (1 - u * u) * smooth(0.17, 0.28, s) +
  (0.051 * smooth(0.745, 0.565, u) - 0.024 * smooth(0.6, 0.77, u) * smooth(0.987, 0.78, u)) *
    smooth(0.15, 0.51, s) *
    smooth(1.67, 1.36, s);
for (const [lo, hi] of [
  [front, 1.54],
  [1.54, split - 0.014],
  [split + 0.013, end],
]) {
  const st = [
    ...new Set([
      ...range(lo, hi, Math.ceil((hi - lo) / 0.06)),
      ...ax.flatMap((a) => range(0, PI, 36).map((t) => a + opening * cos(t))),
    ]),
  ]
    .filter((s) => s >= lo && s <= hi)
    .sort((a, b) => a - b);
  const rows = st.map((s) => {
    const h = max(sill, lower(s)),
      e = edge(s),
      q = shoulder(s),
      c = cut(s);
    const ys = [0.49, 0.53, 0.581, 0.63, 0.72, 0.806, 0.89, 0.917, 0.972, q - 0.22, q - 0.18, q - 0.151, q - 0.122, e].sort(
      (a, b) => a - b,
    );
    return [
      [skin(s, h) - 0.09, h, z(s)],
      ...ys.map((y) => flank(s, min(e, max(h, y)))),
      ...range(0, PI / 2, 5)
        .slice(1)
        .map((t) => [c + 0.065 * cos(t), e + 0.072 * sin(t), z(s)]),
      ...(hi === 1.54
        ? [0.95, 0.89, 0.82, 0.775, 0.735, 0.68, 0.64, 0.59, 0.54, 0.41, 0.27, 0.14, 0].map((u) => [c * u, hood(s, u), z(s)])
        : [
            [0.77, q, z(s)],
            [0.76, q - 0.047, z(s)],
          ]),
    ];
  });
  bodyGrid(rows);
}
// An actual cab-to-bed reveal. Close the inner faces of the two stampings.
for (const s of [split - 0.014, split + 0.013, end]) {
  const q = shoulder(s),
    h = max(sill, lower(s));
  sheet(
    P,
    range(h, edge(s), 12)
      .map((y) => [flank(s, y), [0, y, z(s)]])
      .concat(
        range(0, PI / 2, 5)
          .slice(1)
          .map((t) => [
            [cut(s) + 0.065 * cos(t), edge(s) + 0.072 * sin(t), z(s)],
            [0, edge(s) + 0.072 * sin(t), z(s)],
          ]),
      ),
    { two: true, from: [0, 0.9, z(s + (s > split && s < end ? 0.3 : -0.3))] },
  );
}
box(K, 0, 1.1, z(split), 1.72, 0.55, 0.03);
for (const a of ax) {
  const arc = range(0.115, PI - 0.115, 42);
  const path = (t, d) => [a - (opening + d) * cos(t), r + (rise + d) * sin(t)];
  sheet(
    B,
    arc.map((t) =>
      [
        [-0.006, -0.032],
        [-0.007, 0.015],
        [0, 0.029],
        [0.023, 0.033],
        [0.064, 0.022],
        [0.091, 0.009],
        [0.098, -0.004],
      ].map(([d, o]) => {
        const [s, y] = path(t, d);
        return flank(s, y, o);
      }),
    ),
    { two: true, from: [0, r, z(a)] },
  );
  sheet(
    K,
    arc.map((t) => {
      const [s, y] = path(t, 0);
      return [flank(s, y, -0.012), [0.659, y, z(s)], [0.659, 0.476, z(mix(s, a, 0.14))]];
    }),
    { inside: true, two: true, from: [0.73, r, z(a)] },
  );
}
// Bowed glass with a radiused roof return, broad C posts and a separate B pillar.
const rail = curve([
  [2.12, 1.756],
  [2.26, 1.799],
  [2.57, 1.822],
  [3.24, 1.821],
  [3.51, 1.796],
]);
const side = (s, y, o = 0) => [0.858 - 0.223 * (y - 1.31) - 0.087 * (y - 1.31) ** 2 + o, y, z(s)];
const roof = range(2.12, 3.51, 30).map((s) => {
  const y = rail(s),
    x = side(s, y)[0],
    c = x - 0.08;
  return [
    [x, y - 0.02, z(s)],
    ...range(0, PI / 2, 6).map((t) => [c + 0.08 * cos(t), y + 0.071 * sin(t), z(s)]),
    ...range(0.88, 0, 7).map((u) => [u * c, y + 0.071 + 0.026 * (1 - u * u), z(s)]),
  ];
});
sheet(P, roof, pair);
sheet(
  M.cabin,
  roof.map((row) => row.map(([x, y, z]) => [x * 0.975, y - 0.03, z])),
  { ...pair, inside: true },
);
for (const i of [0, roof.length - 1])
  sheet(P, [roof[i], roof[i].map(([x, y, z]) => [x * 0.98, y - 0.064, z])], { ...pair, from: [0, 1.8, z(2.84)] });
for (const rear of [false, true]) {
  const a = rear ? split - 0.019 : 1.54,
    b = rear ? 3.51 : 2.14;
  const wind = (t, u) => {
    const s = mix(a, b, t) - (rear ? -0.018 : 0.105) * (1 - u * u) * (1 - 0.79 * t),
      y = mix(shoulder(a) - 0.012, rail(b) + 0.015, t) + 0.019 * sin(t * PI);
    return [u * (side(s, y)[0] - 0.022), y, z(s)];
  };
  sheet(
    V,
    range(0, 1, 10).map((t) => range(-1, 1, 20).map((u) => wind(t, u))),
    { from: [0, 1.48, z(2.66)] },
  );
  for (const t of [0, 1])
    pipe(
      B,
      range(-1, 1, 16).map((u) => wind(t, u)),
      0.015,
    );
  for (const u of [1, -1])
    pipe(
      K,
      range(0, 1, 8).map((t) => wind(t, u)),
      0.018,
    );
}
const windowShape = (t) => [1.54 + 0.591 * t, 2.586 + 0.029 * t, 3.609 - 0.099 * t];
const point = (s, t, o = 0) => side(s, mix(shoulder(s) - 0.012, rail(s), t), o);
function ribbon(m, left, right, t0, t1, o, n = 14) {
  sheet(
    m,
    range(t0, t1, 10).map((t) => range(left(t), right(t), n).map((s) => point(s, t, o))),
    pair,
  );
}
for (let i = 0; i < 2; i++) {
  const left = (t) => windowShape(t)[i] + (i ? 0.056 : 0.089) + 0.074 * smooth(0.71, 1, t) ** 2;
  const right = (t) => windowShape(t)[i + 1] - (i ? 0.137 : 0.057) - 0.06 * smooth(0.77, 1, t) ** 2;
  ribbon(V, left, right, 0, 1, -0.009);
  ribbon(P, (t) => windowShape(t)[i] - 0.009, left, 0, 1, 0.005, 4);
  ribbon(P, right, (t) => windowShape(t)[i + 1] + 0.006, 0, 1, 0.005, 4);
  ribbon(P, left, right, 0.919, 1.06, 0.005);
  ribbon(B, left, right, 0.887, 0.923, 0.007);
  ribbon(B, left, right, 0, 0.044, 0.006);
  for (const f of [left, right])
    pipe(
      K,
      range(0.015, 0.912, 12).map((t) => point(f(t), t, 0.002)),
      0.011,
      pair,
    );
}
ribbon(
  K,
  (t) => windowShape(t)[1] - 0.065,
  (t) => windowShape(t)[1] + 0.066,
  0,
  0.949,
  0.011,
  4,
);
for (const [a, b] of [
  [1.54, 2.12],
  [3.609, 3.51],
]) {
  const col = range(0, 1, 12).map((t) => point(mix(a, b, t), t, -0.017));
  pipe(P, col, 0.035, { ...pair, n: 9 });
}
box(Tl, 0, 1.785, z(3.531), 0.31, 0.037, 0.058, soft());
for (const [s, q] of [
  [2.133, 1.765],
  [3.507, 1.799],
]) {
  box(P, 0, q, z(s), 1.462, 0.064, 0.066, soft(0.024));
  ball(P, 0.711, q - 0.002, z(s), 0.042, { ...pair, sy: 1.1, sz: 1.07, n: 12 });
}
box(B, 0, 1.296, z(1.522), 1.69, 0.037, 0.182, soft());
// Unequal station spacing near the arch tangencies can bias area-weighted
// normals toward the longer triangle. Differentiate the station curves instead.
function bodyGrid(rows) {
  const points = rows.map((row) => row.map((p) => new T.Vector3(...p)));
  const index = [],
    normals = [],
    n = rows[0].length;
  for (let i = 0; i < rows.length; i++)
    for (let j = 0; j < n; j++) {
      const k = i * n + j,
        p = points[i][j];
      if (i && j) index.push(k - n - 1, k - n, k, k - n - 1, k, k - 1);
      const along = points[min(i + 1, rows.length - 1)][j].clone().sub(points[max(i - 1, 0)][j]);
      let lo = j,
        hi = j;
      while (lo > 0 && p.distanceToSquared(points[i][lo]) < 1e-10) lo--;
      while (hi < n - 1 && p.distanceToSquared(points[i][hi]) < 1e-10) hi++;
      const up = points[i][hi].clone().sub(points[i][lo]);
      const normal = up.cross(along).normalize();
      if (j === n - 1 && p.x === 0) normal.setX(0).normalize();
      normals.push(...normal.toArray());
    }
  const g = new T.BufferGeometry().setFromPoints(points.flat());
  g.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  both(P, g);
}
// The nose. `wrap(u, y)` walks round that corner: u is the distance along the face from the centre line, so an
// outline drawn in (u, y) bends round into the wing with the bodywork. Negative u is the other side.
const grille = mat("Grille", 0x242629, 0.12, 0.57),
  optic = mat("Optic", 0x74808a, 0.37, 0.09, { transparent: true, opacity: 0.17 });
const face = (m, pts, s, d = 0.03, b = 0.003, opts = {}) => plate(m, pts, z(s), d, b, opts);
const walk = [[0, 0]]; // [distance, how far through the turn]
for (let i = 1, x0 = 0, s0 = 0; i <= 400; i++) {
  const x = i / 400,
    t = 1 - sqrt(max(0, 1 - x ** square)),
    d = hypot((x - x0) * 0.965, (t - s0) * 0.44);
  walk.push([walk[i - 1][0] + d, t]);
  (x0 = x), (s0 = t);
}
const round = walk[400][0];
const lookup = (v, a, b) => {
  let lo = 0,
    hi = 400;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (walk[m][a] <= v) lo = m;
    else hi = m;
  }
  return mix(walk[lo][b], walk[hi][b], (v - walk[lo][a]) / (walk[hi][a] - walk[lo][a] || 1));
};
function wrap(u, y) {
  const a = abs(u),
    past = max(0, a - round),
    t = past ? 1 : lookup(a, 0, 1),
    s = lean(y) + turn(y) * t + past;
  // across the middle x follows u itself; `corner` is too steep there to read it back from s
  const x = past ? 1 : (1 - (1 - t) ** 2) ** (1 / square);
  return [Math.sign(u) * x * side0(s, y), y, z(s)];
}
const along = (s, y) => {
  const t = (s - lean(y)) / turn(y);
  return t >= 1 ? round + s - lean(y) - turn(y) : lookup(t, 1, 0);
};
const facing = { two: false, out: [0, 0, -1] },
  sided = { two: true, out: [0.7, 0, -0.7] };
// Leading edge: the shoulder's rolled lip carried across the front, then the bonnet back to the first body station.
const crown = (x, s) => hood(s, min(1, abs(x) / cut(s)));
const lipSteps = [...range(0, 0.603, 9), ...range(0.603, along(front, edge(front)), 21).slice(1)];
const lipAt = (u) => {
  let e = 1.135,
    q;
  for (let i = 0; i < 4; i++) {
    const p = wrap(u, e),
      a = wrap(u + 1e-3, e),
      b = wrap(max(0, u - 1e-3), e),
      l = hypot(a[0] - b[0], a[2] - b[2]);
    q = { p, n: [-(a[2] - b[2]) / l, (a[0] - b[0]) / l] };
    if (u < 1e-6) q.n = [0, 1];
    e = crown(p[0] + q.n[0] * 0.065, p[2] + q.n[1] * 0.065 - F) - 0.072;
  }
  return { ...q, e };
};
{
  const knots = [0, 0.14, 0.27, 0.41, 0.54, 0.59, 0.64, 0.68, 0.735, 0.775, 0.82, 0.89, 0.95, 1];
  const rows = lipSteps.map((u) => {
    const { p, n, e } = lipAt(u),
      at = (d, y) => [max(0, p[0] + n[0] * d), y, p[2] + n[1] * d],
      lip = range(0, PI / 2, 6).map((t) => at(0.065 * (1 - cos(t)), e + 0.072 * sin(t)));
    // the last station is drawn by the body as straight pieces between these knots: end on them, so nothing gaps
    const c = cut(front),
      f = min(1, lip[6][0] / c),
      k = max(1, knots.findIndex((q) => q >= f - 1e-9)),
      w = (f - knots[k - 1]) / (knots[k] - knots[k - 1]),
      yEnd = mix(hood(front, knots[k - 1]), hood(front, knots[k]), w);
    return [
      ...lip,
      ...range(0, 1, 8)
        .slice(1)
        .map((t) => {
          const zz = mix(lip[6][2], z(front), t),
            x = mix(lip[6][0], c * f, t);
          return [x, t === 1 ? yEnd : crown(x, zz - F), zz];
        }),
    ];
  });
  sheet(P, rows, { ...pair, from: [0, 0.4, z(0.9)] });
  // its folded underside, over the top of the grille
  sheet(
    K,
    lipSteps.filter((u) => u < 0.603).map((u) => {
      const { p, n, e } = lipAt(u);
      return [p, [p[0], e - 0.004, p[2]], [max(0, p[0] + n[0] * 0.09), e - 0.006, p[2] + n[1] * 0.09]].map((q, i) => (i ? q : [q[0], e, q[2]]));
    }),
    { ...pair, from: [0, 2, z(0.05)] },
  );
  // bonnet shut line, over the lip and down to the lamp
  const u0 = lipSteps.reduce((a, u) => (abs(lipAt(u).p[0] - 0.765) < abs(lipAt(a).p[0] - 0.765) ? u : a), 0.6),
    { p, n, e } = lipAt(u0);
  const over = range(0, PI / 2, 5).map((t) => [p[0] + n[0] * 0.065 * (1 - cos(t)), e + 0.072 * sin(t) + 0.001, p[2] + n[1] * 0.065 * (1 - cos(t))]);
  const last = [cut(front) * 0.8, hood(front, 0.8) + 0.002, z(front)],
    from = over[5];
  pipe(
    K,
    [wrap(u0, 1.124), ...over, ...range(0, 1, 8).slice(1).map((t) => {
      const x = mix(from[0], last[0], t),
        zz = mix(from[2], last[2], t);
      return [x, t === 1 ? last[1] : crown(x, zz - F) + 0.002, zz];
    })],
    0.0035,
    pair,
  );
}
// The wing round the lamp: from the bonnet lip to the arch, with the lamp let into it.
const brow = 0.8,
  lampLine = fillet(
    [
      [0.612, 0.832],
      [0.612, 1.119],
      [1.005, 1.121],
      [1.062, 1.094],
      [1.03, 0.905],
      [0.962, 0.832],
    ],
    0.03,
    4,
  );
{
  const top = lipSteps.slice(9).map((u) => [u, lipAt(u).e]);
  const h0 = lower(front),
    arch = range(h0, brow, 6).map((y) => [along(ax[0] - opening * sqrt(1 - ((y - r) / rise) ** 2), y), y]);
  panel(P, [[0.603, brow], ...top, ...[1.12, 1.095, 1.067, 1.037, 0.972, 0.917, 0.89, h0].map((y) => [along(front, y), y]), ...arch.slice(1)], wrap, {
    ...sided,
    holes: [lampLine],
    th: 0,
    r: 0,
    gu: 0.065,
    gv: 0.055,
  });
}
const font = {
  F: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0.73],
      [0.25, 0.73],
      [0.25, 0.55],
      [0.83, 0.55],
      [0.83, 0.32],
      [0.25, 0.32],
      [0.25, 0],
    ],
  ],
  O: [
    [
      [0.1, 0],
      [0, 0.15],
      [0, 0.85],
      [0.1, 1],
      [0.9, 1],
      [1, 0.85],
      [1, 0.15],
      [0.9, 0],
    ],
    rect(0.5, 0.5, 0.52, 0.47, 0.042, 1),
  ],
  D: [
    [
      [0, 0],
      [0, 1],
      [0.8, 1],
      [1, 0.76],
      [1, 0.24],
      [0.8, 0],
    ],
    [
      [0.24, 0.26],
      [0.24, 0.74],
      [0.68, 0.74],
      [0.765, 0.63],
      [0.765, 0.37],
      [0.68, 0.26],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 1],
      [0.89, 1],
      [1, 0.83],
      [1, 0.49],
      [0.88, 0.34],
      [0.69, 0.34],
      [1, 0],
      [0.65, 0],
      [0.36, 0.35],
      [0.24, 0.35],
      [0.24, 0],
    ],
    rect(0.495, 0.671, 0.52, 0.198),
  ],
  A: [
    [
      [0, 0],
      [0.36, 1],
      [0.65, 1],
      [1, 0],
      [0.74, 0],
      [0.68, 0.2],
      [0.32, 0.2],
      [0.25, 0],
    ],
    [
      [0.41, 0.42],
      [0.5, 0.73],
      [0.59, 0.42],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 1],
      [0.23, 1],
      [0.78, 0.35],
      [0.78, 1],
      [1, 1],
      [1, 0],
      [0.78, 0],
      [0.22, 0.64],
      [0.22, 0],
    ],
  ],
  G: [
    [
      [0.09, 0],
      [0, 0.15],
      [0, 0.85],
      [0.1, 1],
      [1, 1],
      [1, 0.77],
      [0.23, 0.77],
      [0.23, 0.23],
      [0.77, 0.23],
      [0.77, 0.4],
      [0.5, 0.4],
      [0.5, 0.59],
      [1, 0.59],
      [1, 0],
    ],
  ],
  E: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0.78],
      [0.23, 0.78],
      [0.23, 0.6],
      [0.89, 0.6],
      [0.89, 0.4],
      [0.23, 0.4],
      [0.23, 0.22],
      [1, 0.22],
      [1, 0],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 1],
      [0.89, 1],
      [1, 0.83],
      [1, 0.49],
      [0.88, 0.34],
      [0.24, 0.34],
      [0.24, 0],
    ],
    rect(0.495, 0.671, 0.52, 0.198),
  ],
  T: [
    [
      [0.38, 0],
      [0.38, 0.76],
      [0, 0.76],
      [0, 1],
      [1, 1],
      [1, 0.76],
      [0.62, 0.76],
      [0.62, 0],
    ],
  ],
};
function type(word, step, w, h, fn) {
  [...word].forEach((ch, i) => {
    const [out, ...holes] = font[ch].map((path) =>
      path.map(([x, y]) => [(i - (word.length - 1) / 2) * step + (x - 0.5) * w, (y - 0.5) * h]),
    );
    fn(out, holes, i);
  });
}
const graphite = mat("Graphite", 0x54565a, 0.3, 0.44);
// Grille: a framed opening between the lamps, honeycomb above and below, and the beam that carries the name. All of it
// bows with the face.
const mouth = fillet(
  [
    [-0.6, 0.812],
    [0.6, 0.812],
    [0.6, 1.138],
    [-0.6, 1.138],
  ],
  0.026,
  3,
);
panel(K, mouth, wrap, { ...facing, lift: -0.075, th: 0, r: 0, gu: 0.12, gv: 0.4 });
band(grille, mouth, wrap, 0.026, 0, { ...facing, lift: 0.012, th: 0.085, r: 0.006, gu: 0.15, gv: 0.3, step: 0.12 });
{
  const hex = (x, y, a, b) =>
    [
      [-0.32, -0.5],
      [0.32, -0.5],
      [0.5, 0],
      [0.32, 0.5],
      [-0.32, 0.5],
      [-0.5, 0],
    ].map(([u, v]) => [x + u * a, y + v * b]);
  for (const [lo, hi] of [
    [0.832, 0.94],
    [1.044, 1.12],
  ]) {
    const rows = hi - lo > 0.09 ? [0.25, 0.75] : [0.5],
      h = (hi - lo) / rows.length;
    const holes = rows.flatMap((q, j) =>
      range(-6, 6, 12)
        .map((i) => (i + (j ? 0.5 : 0)) * 0.089)
        .filter((x) => abs(x) < 0.55)
        .map((x) => hex(x, mix(lo, hi, q), 0.079, h - 0.012)),
    );
    panel(grille, rect(0, (lo + hi) / 2, 1.172, hi - lo, 0), wrap, { ...facing, holes, lift: -0.02, th: 0.022, r: 0.002, rs: 1, gu: 0.3, gv: 1, step: 0.3 });
  }
}
panel(grille, rect(0, 0.992, 1.19, 0.118, 0.01, 2), wrap, { ...facing, lift: 0.004, th: 0.05, r: 0.006, rs: 1, gu: 0.12, gv: 1, step: 0.12 });
// The beam runs on into each lamp, where the running light closes round it.
panel(grille, fillet([[0.59, 0.94], [0.735, 0.947], [0.752, 0.965], [0.752, 1.019], [0.735, 1.037], [0.59, 1.044]], 0.008, 2), wrap, {
  ...sided,
  lift: -0.014,
  th: 0.04,
  r: 0.006,
});
type("FORD", 0.268, 0.243, 0.13, (out, holes) => {
  const pos = (path) => path.map(([x, y]) => [-x, y + 0.992]);
  panel(graphite, pos(out), wrap, { ...facing, holes: holes.map(pos), lift: 0.03, th: 0.03, r: 0.004, rs: 1, gu: 0.09, gv: 1 });
});
disc(K, 0, 0.914, z(0.05), 0.019, 0.05, { n: 14 });
disc(Al, 0, 0.914, z(0.024), 0.009, 0.003, { n: 10 });
// Lamps: a deep dark bowl under a clear cover that lies flush with the wing. The running light is a C drawn on the
// same surface, so its back turns the corner and is seen from the side.
panel(K, lampLine, wrap, { ...sided, lift: -0.075, th: 0, r: 0, gu: 0.09, gv: 1 });
band(K, lampLine, wrap, 0.011, 0.002, { ...sided, lift: 0.001, th: 0.078, r: 0.004, gu: 0.09, gv: 1, step: 0.09 });
{
  const C = fillet(
    [
      [0.634, 1.106],
      [0.978, 1.107],
      [1.004, 1.082],
      [0.985, 0.915],
      [0.94, 0.848],
      [0.634, 0.848],
      [0.634, 0.868],
      [0.928, 0.868],
      [0.96, 0.924],
      [0.976, 1.071],
      [0.969, 1.087],
      [0.634, 1.086],
    ],
    0.007,
    2,
  );
  panel(LED, C, wrap, { ...sided, lift: -0.012, th: 0.016, r: 0.003, rs: 1, gu: 0.07, gv: 0.09, step: 0.07 });
  // a graphite step inside the C
  panel(graphite, fillet([[0.77, 0.888], [0.915, 0.888], [0.944, 0.93], [0.957, 1.066], [0.77, 1.066]], 0.014, 2), wrap, {
    ...sided, lift: -0.052, th: 0.02, r: 0.004, rs: 1, gu: 0.06 });
  panel(M.amber, fillet([[1.015, 0.95], [1.029, 0.95], [1.046, 1.075], [1.024, 1.075]], 0.003, 1), wrap, { ...sided, lift: -0.012, th: 0.02, r: 0.002, rs: 1 });
  panel(optic, lampLine, wrap, { ...sided, lift: -0.002, th: 0, r: 0, gu: 0.06, gv: 0.12 });
}
for (const f of signs)
  for (const y of [0.932, 1.024]) {
    const [x, , zz] = wrap(f * 0.835, y);
    box(K, x, y, zz + 0.05, 0.096, 0.082, 0.05, soft(0.012));
    ring(Al, x, y, zz + 0.026, 0.031, 0.005, { n: 18, k: 4 });
    ball(M.lens, x, y, zz + 0.03, 0.027, { sz: 0.6, n: 12 });
    disc(LED, x, y, zz + 0.022, 0.016, 0.006, { n: 12 });
  }
const app = v.hApp;
// Bumper: one moulding from arch to arch on its own fuller surface, standing proud of the grille and tucked under at
// the chin. Its ends stop at the wheel arch trim.
const bulge = (y) => 0.034 * smooth(0.83, 0.765, y) * (1 - 0.35 * smooth(0.66, 0.5, y));
const bump = (u, y) => {
  const [x, , zz] = wrap(u, y),
    a = abs(u),
    q = wrap(a + 1e-3, y),
    p = wrap(max(0, a - 1e-3), y),
    l = hypot(q[0] - p[0], q[2] - p[2]),
    o = bulge(y);
  return [x + ((Math.sign(u) || 0) * o * (q[2] - p[2])) / l, y, zz - (o * (q[0] - p[0])) / l];
};
const archTrim = (y) => along(ax[0] - (opening + 0.092) * sqrt(max(0, 1 - ((y - r) / (rise + 0.092)) ** 2)), y);
{
  const half = [
    [0.56, 0.612],
    [0.625, 0.535],
    [0.7, 0.545],
    [0.88, 0.568],
    [archTrim(0.6) - 0.03, 0.592],
    ...range(0.612, 0.795, 7).map((y) => [archTrim(y), y]),
    [archTrim(0.8) - 0.03, 0.806],
    [0.74, 0.806],
    [0.6, 0.812],
  ];
  const all = [...half, ...half.map(([u, y]) => [-u, y]).reverse()];
  const intake = fillet(
      [
        [-0.55, 0.64],
        [0.55, 0.64],
        [0.5, 0.742],
        [-0.5, 0.742],
      ],
      0.018,
      3,
    ),
    fog = (f) =>
      fillet(
        [
          [0.7, 0.632],
          [0.885, 0.65],
          [0.945, 0.748],
          [0.665, 0.738],
        ].map(([u, y]) => [f * u, y]),
        0.016,
        3,
      );
  panel(B, all, bump, { ...facing, holes: [intake, fog(1), fog(-1)], th: 0.05, r: 0.01, gu: 0.075, gv: 0.06, step: 0.09 });
  panel(K, all, bump, { ...facing, lift: -0.062, th: 0, r: 0, gu: 0.12, gv: 1, step: 0.2 });
  for (const u of range(-0.5, 0.5, 20)) {
    const [x, , zz] = bump(u, 0.69);
    box(grille, x, 0.69, zz + 0.04, 0.008, 0.104, 0.02);
  }
  for (const y of [0.665, 0.69, 0.716]) panel(grille, rect(0, y, 1.06, 0.009), bump, { ...facing, lift: -0.026, th: 0.012, r: 0.001, rs: 1, gu: 0.2, gv: 1, step: 0.2 });
  // a raised brow along the top edge and the fog lamps, each turned with the corner
  panel(
    B,
    fillet([[-0.6, 0.762], [0.6, 0.762], [0.63, 0.783], [0.6, 0.806], [-0.6, 0.806], [-0.63, 0.783]], 0.006, 1),
    bump,
    { ...facing, lift: 0.014, th: 0.03, r: 0.006, rs: 1, gu: 0.1, gv: 1 },
  );
  panel(graphite, rect(0.795, 0.692, 0.17, 0.062, 0.014, 2), bump, { ...sided, lift: -0.034, th: 0.02, r: 0.004, rs: 1 });
  for (const u of [0.744, 0.795, 0.846]) panel(LED, rect(u, 0.692, 0.036, 0.03, 0.006, 1), bump, { ...sided, lift: -0.028, th: 0.01, r: 0.002, rs: 1 });
  for (const u of [0.645, 0.93]) {
    const [x, , zz] = bump(u, 0.772);
    disc(K, x, 0.772, zz, 0.012, 0.012, { n: 10, two: true });
  }
}
const skid = mat("Skid", 0xc3c7c9, 0.68, 0.41);
// Bash plate: starts at the approach point itself.
const chin = (u, y) => [u, y, z(0.003 + 0.05 * (abs(u) / 0.6) ** 2.6 + 0.02 * smooth(0.55, 0.64, y))];
panel(
  skid,
  fillet(
    [
      [-0.534, app],
      [0.534, app],
      [0.6, 0.624],
      [-0.6, 0.624],
    ],
    0.025,
    3,
  ),
  chin,
  { ...facing, holes: signs.map((f) => rect(0.401 * f, 0.559, 0.192, 0.069, 0.016, 2)), th: 0.05, r: 0.009, rs: 1, gu: 0.07, gv: 0.05, step: 0.07 },
);
for (const f of signs) {
  face(K, rect(f * 0.401, 0.558, 0.21, 0.08, 0.012, 2), 0.045, 0.022);
  ring(G, f * 0.513, 0.49, z(0.09), 0.033, 0.011, { axis: "x", n: 12, k: 5 });
  for (const x of [0.103, 0.244, 0.516]) disc(G, f * x, 0.588, chin(x, 0.588)[2], 0.009, 0.007, { n: 6 });
}
box(skid, 0, app - 0.029, z(0.248), 0.931, 0.041, 0.34, { rx: 0.33 });
for (const f of signs) {
  const path = range(front, 1.51, 24).map((s) => [f * cut(s) * 0.8, hood(s, 0.8) + 0.002, z(s)]);
  pipe(K, path, 0.0035);
  for (let i = 0; i < 6; i++) {
    const s = 0.898 + i * 0.045;
    box(B, 0.374 * f, hood(s, 0.374 / cut(s)) + 0.004, z(s), 0.137, 0.011, 0.039, { rx: -0.122, ry: f * 0.063 });
  }
}
// Shut lines, pulls and sail vents follow the wing cross sections.
function trace(points, rad = 0.004, m = K, off = 0.004) {
  const p = points.flatMap(([s, y], i) => {
    if (!i) return [];
    const [a, b] = points[i - 1];
    return range(0, 1, Math.ceil(hypot(a - s, b - y) / 0.058))
      .slice(1)
      .map((t) => flank(mix(a, s, t), mix(b, y, t), off));
  });
  pipe(m, [flank(...points[0], off), ...p], rad, pair);
}
trace([
  [1.537, 1.299],
  [1.47, 1.155],
  [1.478, 0.811],
  [1.516, 0.565],
  [1.567, 0.532],
  [3.372, 0.532],
  [3.442, 0.59],
  [3.465, 0.739],
  [3.529, 0.903],
  [3.54, 1.37],
]);
trace([
  [2.59, 1.314],
  [2.565, 0.872],
  [2.588, 0.537],
]);
trace(
  [
    [1.5, 1.226],
    [2.56, 1.248],
    [3.524, 1.308],
  ],
  0.003,
  P,
  0.002,
);
for (const [s, y] of [
  [2.38, 1.175],
  [3.333, 1.223],
]) {
  const x = skin(s, y);
  ball(B, x - 0.004, y, z(s), 0.101, { ...pair, sx: 0.144, sy: 0.458, n: 12 });
  box(P, x + 0.027, y, z(s), 0.046, 0.034, 0.179, soft(0.014, pair));
  box(K, x + 0.05, y, z(s + 0.048), 0.005, 0.012, 0.023, pair);
}
const vent = fillet(
  [
    [1.157, 1.141],
    [1.34, 1.108],
    [1.425, 0.964],
    [1.371, 0.951],
  ],
  0.022,
  3,
);
for (const [m, k, x] of [
  [G, 1, 0.941],
  [K, 0.822, 0.965],
]) {
  plate(
    m,
    vent.map(([s, y]) => [z(1.298 + (s - 1.298) * k), 1.074 + (y - 1.074) * k]),
    x,
    0.024,
    0.005,
    { plane: "zy", ...pair },
  );
}
for (let i = 0; i < 4; i++)
  box(G, 0.991, 1.087 - i * 0.024, z(1.304 + i * 0.026), 0.005, 0.009, 0.091 - i * 0.017, { ...pair, rx: 0.21 });
// The marker sits flush with the tapered lower end of the arch.
{
  const x = skin(0.311, 0.666);
  box(B, x + 0.012, 0.666, z(0.311), 0.05, 0.149, 0.042, { ...pair, rx: -0.382, ry: 0.2 });
  box(M.amber, x + 0.036, 0.666, z(0.309), 0.006, 0.107, 0.022, { ...pair, rx: -0.382, ry: 0.2 });
}
for (const f of signs) {
  box(B, 0.948 * f, 0.46, z(2.482), 0.208, 0.056, 2.091, soft(0.017));
  for (let j = 0; j < 3; j++) box(K, f * (0.942 + 0.035 * j), 0.492, z(2.48), 0.018, 0.008, 1.997);
  for (let i = 0; i < 44; i++) box(B, 0.977 * f, 0.495, z(1.5 + i * 0.045), 0.133, 0.009, 0.015, { ry: f * 0.31 });
  for (const s of [1.726, 2.472, 3.274]) box(G, f * 0.774, 0.439, z(s), 0.426, 0.048, 0.063);
  for (const a of ax) box(B, f * 0.864, 0.422, z(a + 0.555), 0.25, 0.207, 0.022, { rx: -0.086 });
  const x = 1.063 * f;
  rod(B, [0.83 * f, 1.341, z(1.691)], [x, 1.389, z(1.768)], 0.032);
  box(K, x, 1.438, z(1.762), 0.238, 0.17, 0.146, soft(0.049, { ry: f * 0.2, seg: 2 }));
  box(P, x, 1.469, z(1.741), 0.239, 0.118, 0.133, soft(0.042, { ry: f * 0.2, seg: 2 }));
  box(G, x + f * 0.014, 1.443, z(1.834), 0.197, 0.113, 0.009, soft(0.004, { ry: f * 0.2 }));
  box(M.lens, x, 1.427, z(1.67), 0.201, 0.014, 0.019, soft(0.006, { ry: f * 0.2 }));
}
pipe(
  K,
  circle(4.853, 1.066, 0.089, 32).map(([s, y]) => {
    const [x, h, b] = flank(s, y, 0.004);
    return [-x, h, b];
  }),
  0.004,
  { closed: true },
);
box(B, 0, 1.317, z(1.472), 1.463, 0.024, 0.105, soft(0.01));
for (const x of [-0.427, 0.272]) {
  rod(K, [x + 0.185, 1.329, z(1.462)], [x, 1.371, z(1.535)], 0.008);
  pipe(
    B,
    range(-0.279, 0.279, 10).map((q) => [x + q, 1.377 + q * 0.051, z(1.515 + 0.115 * (x + q) ** 2)]),
    0.01,
  );
}
ball(B, 0, 1.903, z(3.318), 0.058, { sy: 0.41, sz: 1.41, n: 12 });
rod(B, [0, 1.919, z(3.318)], [0, 2.064, z(3.395)], 0.007, { r2: 0.003 });
// Offset the dark ink above a silver keyline and bend the marking onto each quarter.
function graphic(f) {
  const panel = (m, path, o) => {
    const g = new T.ShapeGeometry(new T.Shape(path.map(([s, y]) => new T.Vector2(s, y))));
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const s = p.getX(j),
        y = p.getY(j);
      p.setXYZ(j, f * (skin(s, y) + o), y, z(s));
    }
    const a = g.index.array;
    if (f > 0) for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    g.computeVertexNormals();
    put(m, g);
  };
  for (const [s, w, y] of [
    [3.727, 0.046, 0.904],
    [3.814, 0.162, 1.025],
    [4.015, 0.035, 1.081],
    [4.084, 0.063, 1.12],
  ]) {
    // Subdivide where the belt crease crosses the graphic.
    for (let i = 0; i < 18; i++) {
      const lineAt = (t) => [s + 0.258 * t, mix(y, 1.357, t)];
      const [u, v] = lineAt(i / 18),
        [a, b] = lineAt((i + 1) / 18);
      panel(
        B,
        [
          [u, v],
          [u + w, v],
          [a + w, b],
          [a, b],
        ],
        0.005,
      );
    }
  }
  type("RAPTOR", 0.118, 0.103, 0.076, (out, holes, i) => {
    const mark = (p, k) => p.map(([x, y]) => [4.61 - f * ((i - 2.5) * 0.118 + (x - (i - 2.5) * 0.118) * k + y * 0.22), 1.235 + y * k]);
    panel(K, mark(out, 1.36), 0.012);
    panel(Al, mark(out, 1.16), 0.016);
    panel(K, mark(out, 0.92), 0.02);
    for (const hole of holes) panel(Al, mark(hole, 0.92), 0.023);
  });
}
for (const f of signs) graphic(f);
// Open box, bed ribs, tilted tubs, rail caps and inner gate.
const bedStart = split + 0.055,
  bedEnd = end - 0.057,
  mid = z((bedStart + bedEnd) / 2),
  length = bedEnd - bedStart;
box(liner, 0, 0.834, mid, 1.61, 0.074, length);
for (let i = -10; i <= 10; i++) box(liner, i * 0.071, 0.88, mid, 0.041, 0.024, length - 0.05, soft(0.007));
for (const s of [bedStart, bedEnd]) {
  box(liner, 0, 1.115, z(s), 1.569, 0.513, 0.041);
  for (const x of range(-0.65, 0.65, 9)) box(B, x, 1.119, z(s) + Math.sign(mid - z(s)) * 0.019, 0.081, 0.329, 0.022, soft());
}
for (const f of signs) {
  box(liner, 0.789 * f, 1.115, mid, 0.064, 0.514, length);
  box(B, 0.816 * f, 1.394, mid, 0.129, 0.029, length + 0.099, soft(0.011));
  box(B, 0.747 * f, 1.224, mid, 0.04, 0.047, length);
  for (const s of [3.838, 4.985]) {
    ring(G, 0.742 * f, 1.16, z(s), 0.032, 0.007, { axis: "x", n: 12, k: 5 });
    box(M.lens, 0.746 * f, 1.302, z(s), 0.019, 0.038, 0.092);
  }
}
plate(
  liner,
  fillet(
    [
      [D - 0.432, 0.871],
      [D - 0.279, 1.021],
      [D + 0.288, 1.021],
      [D + 0.429, 0.871],
    ],
    0.06,
    3,
  ),
  0.566,
  0.211,
  0.018,
  { plane: "zy", ...pair },
);
box(B, 0, 1.391, z(bedStart), 1.632, 0.027, 0.068, soft());
box(K, 0, 1.391, z(end - 0.013), 1.741, 0.029, 0.078, soft());
for (const x of [-0.254, 0.254]) box(K, x, 1.595, z(3.553), 0.019, 0.363, 0.033, { rx: -0.242 });
box(B, 0, 1.78, z(3.503), 0.497, 0.065, 0.103, soft(0.019));
const aft = z(end);
const gate = (m, p, o, d, b = 0.003, opts = {}) => plate(m, p, aft + o, d, b, opts);
gate(K, rect(0, 1.039, 1.538, 0.703, 0.018), -0.018, 0.038);
gate(P, rect(0, 1.038, 1.518, 0.683, 0.016), 0.016, 0.035, 0.009);
const ridge = fillet(
  [
    [-0.756, 0.848],
    [-0.617, 0.97],
    [0.617, 0.97],
    [0.756, 0.848],
    [0.756, 1.355],
    [-0.756, 1.355],
  ],
  0.042,
  4,
);
gate(P, ridge, 0.038, 0.053, 0.018);
type("RANGER", 0.209, 0.139, 0.076, (out, holes) => {
  const fit = (path) => path.map(([x, y]) => [x, 0.838 + y]);
  gate(P, fit(out), 0.049, 0.012, 0.003, { holes: holes.map(fit) });
});
gate(
  K,
  fillet(
    [
      [-0.201, 1.386],
      [0.201, 1.386],
      [0.172, 1.265],
      [-0.177, 1.265],
    ],
    0.02,
    3,
  ),
  0.069,
  0.043,
  0.008,
);
box(B, 0, 1.326, aft + 0.119, 0.229, 0.033, 0.03, soft());
disc(Al, 0.141, 1.311, aft + 0.114, 0.014, 0.009, { n: 10 });
disc(K, 0.141, 1.311, aft + 0.121, 0.009, 0.008, { n: 10 });
const oval = mat("Enamel", 0x081933, 0.39, 0.22);
for (const [m, rad, d] of [
  [K, 0.164, 0.09],
  [Al, 0.151, 0.099],
  [oval, 0.14, 0.107],
])
  ball(m, 0, 1.136, aft + d, rad, { sy: 0.441, sz: 0.119, n: 20 });
// Hand-drawn connected script within the oval.
const script = (path) =>
  pipe(
    Al,
    path.map(([x, y]) => [x * 0.001, 1.136 + y * 0.001, aft + 0.125 - 0.009 * (x / 119) ** 2]),
    0.0033,
    { seg: path.length * 2 },
  );
script([
  [-85, 12],
  [-84, 22],
  [-59, 31],
  [-21, 28],
  [25, 24],
  [57, 32],
]);
script([
  [-19, 28],
  [-43, 12],
  [-60, -16],
  [-82, -24],
  [-91, -15],
  [-82, -6],
]);
script([
  [-64, -2],
  [-31, 2],
  [-28, 8],
  [-35, 4],
  [-25, -1],
]);
script([
  [-6, 5],
  [-17, 8],
  [-32, -6],
  [-31, -18],
  [-19, -19],
  [-7, -7],
  [-6, 5],
  [1, -1],
  [16, 6],
  [3, -19],
  [23, 3],
  [29, 7],
  [30, 0],
  [43, 3],
]);
script([
  [65, 3],
  [53, 8],
  [37, -5],
  [37, -19],
  [49, -18],
  [67, 4],
  [84, 26],
  [57, -16],
  [65, -19],
  [86, -6],
]);
type("RAPTOR", 0.055, 0.05, 0.038, (out, holes) => {
  const fit = (path) => path.map(([x, y]) => [x + 0.519 + y * 0.22, 1.216 + y]);
  gate(G, fit(out), 0.09, 0.011, 0.001, { holes: holes.map(fit) });
});
for (const f of signs) {
  const x = 0.846 * f;
  box(P, x, 1.009, aft + 0.018, 0.184, 0.63, 0.112, soft(0.029));
  box(M.ruby, 0.937 * f, 1.07, aft - 0.006, 0.025, 0.361, 0.156, soft(0.01));
  box(K, x, 1.069, aft - 0.011, 0.184, 0.429, 0.191, soft(0.027, { seg: 2 }));
  box(M.ruby, x, 1.07, aft + 0.078, 0.166, 0.392, 0.042, soft(0.019));
  box(K, x + 0.036 * f, 1.064, aft + 0.101, 0.083, 0.129, 0.018, soft(0.009));
  const tailPath = [
    [0.781, 1.241],
    [0.89, 1.241],
    [0.911, 1.219],
    [0.911, 1.166],
    [0.852, 1.119],
    [0.852, 1.024],
    [0.91, 0.99],
    [0.91, 0.929],
    [0.892, 0.904],
    [0.78, 0.904],
  ];
  pipe(
    Tl,
    fillet(tailPath, 0.011, 2, true).map(([w, y]) => [w * f, y, aft + 0.11]),
    0.012,
    { n: 6, seg: 33 },
  );
  for (const [y, w, h] of [
    [1.184, 0.087, 0.063],
    [1.077, 0.034, 0.078],
    [0.946, 0.092, 0.029],
  ]) {
    box(Al, f * (0.774 + w / 2), y, aft + 0.104, w, h, 0.019, soft(0.005));
    box(M.lens, f * (0.774 + w / 2), y, aft + 0.116, w, h, 0.008);
  }
  for (const y of [1.213, 0.941]) box(Tl, 0.951 * f, y, aft - 0.012, 0.012, 0.04, 0.145, soft(0.005));
}
const dep = v.hDep;
gate(
  B,
  fillet(
    [
      [-0.896, dep + 0.034],
      [0.896, dep + 0.034],
      [0.896, 0.673],
      [0.39, 0.673],
      [0.321, dep + 0.125],
      [-0.321, dep + 0.125],
      [-0.39, 0.673],
      [-0.896, 0.673],
    ],
    0.025,
    3,
  ),
  0.075,
  0.097,
  0.012,
);
box(B, 0, dep + 0.083, Z - 0.12, 1.831, 0.166, 0.24, soft(0.024));
box(K, 0, dep + 0.11, Z - 0.007, 0.653, 0.139, 0.021, soft());
for (const f of signs) {
  const x = 0.612 * f;
  box(graphite, x, dep + 0.098, Z - 0.063, 0.542, 0.161, 0.136, soft(0.033));
  for (const j of range(0, 0.128, 6)) box(K, x, dep + 0.182, Z - 0.031 - j, 0.518, 0.019, 0.012);
  for (const dx of [0.45, 0.793]) disc(K, f * dx, dep + 0.096, Z + 0.007, 0.015, 0.013, { n: 10 });
  ring(G, 0.491 * f, dep + 0.009, Z - 0.064, 0.047, 0.012, { axis: "x", n: 12, k: 5 });
  const exhaust = 0.795 * f;
  lathe(
    Al,
    [
      [0.054, -0.174],
      [0.054, 0],
      [0.049, 0.004],
      [0.045, 0],
      [0.045, -0.135],
    ],
    { axis: "z", x: exhaust, y: dep - 0.049, z: Z - 0.028, n: 24 },
  );
  disc(K, exhaust, dep - 0.049, Z - 0.069, 0.045, 0.01, { n: 20 });
}
plate(G, rect(0, dep - 0.013, 0.096, 0.082, 0.009, 2), Z - 0.223, 0.22, 0.003, { holes: [rect(0, dep - 0.013, 0.059, 0.054)] });
// Crew cab, instrument panel and seats. A low binnacle keeps the view open.
const leather = M.leather,
  screen = mat("Display", 0x152b3c, 0.23, 0.29, { emissive: 0x154376, emissiveIntensity: 0.45 });
box(M.cabin, 0, 0.552, z(2.55), 1.646, 0.101, 2.05);
box(M.cabin, 0, 0.946, z(1.572), 1.663, 0.748, 0.119);
box(M.cabin, 0, 1.026, z(3.557), 1.662, 0.73, 0.124);
box(B, 0, 1.155, z(1.738), 1.667, 0.238, 0.433, soft(0.059, { seg: 2 }));
box(leather, 0, 1.187, z(1.949), 1.554, 0.111, 0.049, soft(0.021));
box(K, 0, 0.939, z(1.815), 0.428, 0.455, 0.349, soft(0.049));
box(K, 0, 1.116, z(2.019), 0.238, 0.39, 0.052, soft(0.021));
box(screen, 0, 1.147, z(2.047), 0.208, 0.288, 0.006);
for (const x of [-0.073, 0, 0.073]) disc(G, x, 0.96, z(2.052), 0.021, 0.02, { n: 12 });
for (const x of [-0.719, -0.182, 0.182, 0.719]) {
  box(orange, x, 1.164, z(1.99), 0.109, 0.192, 0.046, soft(0.018));
  box(K, x, 1.164, z(2.006), 0.088, 0.168, 0.021, soft(0.009));
  for (let i = 0; i < 6; i++) box(G, x, 1.094 + i * 0.026, z(2.021), 0.079, 0.007, 0.012);
}
box(K, -0.437, 1.227, z(1.938), 0.372, 0.169, 0.139, soft(0.034));
box(screen, -0.437, 1.227, z(2.009), 0.321, 0.111, 0.013);
for (const x of [-0.528, -0.346]) {
  ring(Al, x, 1.226, z(2.018), 0.043, 0.003, { n: 20, k: 4 });
  rod(orange, [x, 1.226, z(2.019)], [x - 0.029, 1.236, z(2.02)], 0.002);
}
S.steering([-0.437, 1.179, z(2.174)], { rad: 0.171, m: leather });
box(orange, -0.437, 1.334, z(2.104), 0.023, 0.034, 0.035, soft());
box(B, -0.437, 1.185, z(2.19), 0.18, 0.098, 0.057, soft(0.023, { rx: -0.42 }));
ball(Al, -0.437, 1.196, z(2.221), 0.034, { sy: 0.42, sz: 0.29, n: 10 });
box(B, 0, 0.748, z(2.423), 0.318, 0.342, 0.913, soft(0.041));
box(leather, 0, 0.93, z(2.709), 0.314, 0.108, 0.394, soft(0.039));
box(G, -0.062, 0.923, z(2.278), 0.124, 0.021, 0.233, soft());
box(K, -0.061, 0.987, z(2.28), 0.068, 0.141, 0.085, soft(0.026, { rx: -0.19 }));
disc(G, 0.071, 0.936, z(2.359), 0.047, 0.047, { axis: "y", n: 16 });
// Navigation, shortcut row, climate readouts and ribbed controls. The screen
// shares the cluster backlight. Its marks stay opaque behind the windshield.
for (const [x, y, w, h, a] of [
  [-0.031, 1.217, 0.138, 0.004, 0.64],
  [0.041, 1.187, 0.114, 0.004, -0.91],
  [-0.045, 1.169, 0.127, 0.003, -0.37],
  [0.034, 1.239, 0.112, 0.003, 0.34],
  [0, 1.138, 0.19, 0.002, 0],
  [0, 1.269, 0.19, 0.002, 0],
])
  box(G, x, y, z(2.052), w, h, 0.002, { rz: a });
for (const [x, y, l, a] of [
  [-0.038, 1.182, 0.087, 0.81],
  [0.026, 1.211, 0.072, 0.04],
  [0.076, 1.232, 0.052, 0.855],
])
  box(Al, x, y, z(2.054), l, 0.005, 0.002, { rz: a });
plate(
  orange,
  [
    [-0.019, 1.189],
    [0, 1.22],
    [0.005, 1.184],
    [-0.006, 1.194],
  ],
  z(2.056),
  0.002,
);
for (const f of signs) {
  box(Al, f * 0.078, 1.28, z(2.053), 0.033, 0.004, 0.002);
  for (let i = 0; i < 4; i++) box(i === 1 ? orange : Al, f * (0.053 + 0.012 * i), 1.033, z(2.053), 0.008, 0.007, 0.002);
  // Paddle, spoke bezel and thumb switches.
  box(G, -0.437 + f * 0.115, 1.218, z(2.102), 0.039, 0.153, 0.017, soft(0.007, { rx: -0.42, rz: -0.21 * f }));
  box(G, -0.437 + f * 0.108, 1.197, z(2.18), 0.074, 0.059, 0.028, soft(0.01, { rx: -0.42 }));
  for (const y of [1.186, 1.209]) {
    const at = 2.197 - (y - 1.197) * 0.45;
    box(K, -0.437 + f * 0.11, y, z(at), 0.056, 0.019, 0.011, { rx: -0.42 });
    for (const x of [0.098, 0.122]) box(Al, -0.437 + f * x, y + 0.002, z(at + 0.006), 0.009, 0.003, 0.002);
  }
  for (let i = 0; i < 11; i++) {
    const a = i * PI * 0.15 - 0.25 * PI;
    box(i > 8 ? orange : Al, -0.437 + f * 0.091 + 0.037 * cos(a), 1.226 + 0.037 * sin(a), z(2.019), 0.006, 0.0015, 0.002, { rz: a });
  }
}
ball(oval, -0.437, 1.196, z(2.225), 0.029, { sy: 0.413, sz: 0.27, n: 10 });
for (let i = 0; i < 5; i++) {
  const x = (i - 2) * 0.04;
  box(K, x, 1.095, z(2.052), 0.034, 0.051, 0.003);
  disc(i === 2 ? orange : Al, x, 1.102, z(2.055), 0.009, 0.003, { n: 8 });
  box(Al, x, 1.079, z(2.055), 0.024, 0.002, 0.002);
}
for (const x of [-0.073, 0, 0.073]) {
  ring(Al, x, 0.96, z(2.062), 0.019, 0.002, { n: 14, k: 4 });
  disc(K, x, 0.96, z(2.063), 0.015, 0.006, { n: 12 });
  box(Al, x, 0.972, z(2.067), 0.002, 0.008, 0.003);
}
box(G, -0.061, 1.048, z(2.279), 0.05, 0.015, 0.068, soft(0.005, { rx: -0.19 }));
ring(Al, 0.071, 0.958, z(2.359), 0.044, 0.003, { axis: "y", n: 18, k: 4 });
disc(K, 0.071, 0.961, z(2.359), 0.038, 0.008, { axis: "y", n: 18 });
for (let j = 0; j < 4; j++) {
  const a = (j * PI) / 2;
  box(j === 0 ? orange : Al, 0.071 + 0.027 * sin(a), 0.966, z(2.359 + 0.027 * cos(a)), 0.016, 0.002, 0.005, { ry: a });
}
for (let i = 0; i < 3; i++) box(K, 0.071, 0.922, z(2.152 + i * 0.046), 0.077, 0.014, 0.035, soft(0.005));
for (const q of [1.546, 2.562, 3.454]) box(K, 0.803, 1.186, z(q), 0.074, 0.23, 0.084, pair);
for (const f of signs) {
  for (const s of [2.08, 3.043]) {
    box(leather, 0.805 * f, 0.954, z(s), 0.088, 0.68, 0.932, soft(0.04));
    box(B, 0.745 * f, 1.036, z(s), 0.092, 0.071, 0.517, soft(0.028));
    box(Al, 0.751 * f, 1.17, z(s - 0.124), 0.024, 0.029, 0.131, soft());
    box(K, 0.746 * f, 1.042, z(s + 0.419), 0.049, 0.929, 0.026, { rx: -0.093 });
  }
  const x = 0.435 * f;
  for (const [s, w, y] of [
    [2.516, 0.51, 1.185],
    [3.363, 0.671, 1.153],
  ]) {
    box(leather, x, 0.823, z(s - 0.178), w, 0.167, 0.504, soft(0.065));
    box(leather, x, y, z(s), w, 0.64, 0.155, soft(0.064, { rx: 0.146, seg: 2 }));
    box(leather, x, y + 0.409, z(s + 0.077), 0.257, 0.216, 0.156, soft(0.058, { rx: 0.13, seg: 2 }));
    for (const d of signs) {
      box(B, x + 0.388 * d * w, y, z(s - 0.052), 0.106, 0.565, 0.181, soft(0.046, { rx: 0.156 }));
      box(orange, x + 0.299 * d * w, y + 0.054, z(s - 0.092), 0.017, 0.41, 0.038, soft(0.007, { rx: 0.156 }));
    }
    box(orange, x, y + 0.28, z(s - 0.039), 0.177, 0.014, 0.011);
  }
}
box(leather, 0, 1.136, z(3.366), 0.271, 0.663, 0.163, soft(0.047));
box(leather, 0, 1.497, z(3.423), 0.238, 0.176, 0.143, soft(0.042));
rod(K, [0, 1.757, z(2.131)], [0, 1.663, z(2.237)], 0.016);
box(B, 0, 1.656, z(2.232), 0.261, 0.086, 0.043, soft(0.014));
box(Al, 0, 1.656, z(2.256), 0.234, 0.066, 0.006);
// Box rails, crossmembers and bash trays. Keep the measured contact planes.
const belly = v.hBelly;
box(G, 0.441, 0.527, z(2.642), 0.096, 0.144, 4.703, pair);
for (const s of [0.475, 1.235, 2.18, 3.1, 3.78, 4.65, 5.092]) box(G, 0, 0.544, z(s), 1.288, 0.091, 0.076);
box(B, 0, 0.671, z(0.838), 1.391, 0.349, 1.247);
box(B, 0.575, 0.482, z(0.929), 0.241, 0.122, 0.83, pair);
box(B, 0, 0.691, z(4.331), 1.383, 0.169, 1.509);
box(G, 0, belly + 0.035, z(2.58), 0.603, 0.07, 0.947, soft(0.022));
// The lip overlaps the bumper shield. Mounts and bolt heads follow its slope.
box(skid, 0, belly + 0.054, z(1.06), 0.69, 0.052, 1.26, { rx: 0.102 });
for (const f of signs) {
  box(G, f * 0.343, 0.411, A, 0.105, 0.18, 0.539, soft(0.013));
  rod(G, [f * 0.114, r, A], [f * 0.357, r, A], 0.041);
  for (const d of signs) disc(B, f * 0.345, r - 0.073, A + d * 0.198, 0.053, 0.069, { axis: "x", n: 10 });
}
box(G, 0, belly + 0.054, z(1.873), 0.572, 0.062, 0.604);
for (const f of signs) {
  for (const s of [0.67, 1.15, 1.5, 2.227, 2.907])
    disc(B, f * 0.239, belly + (s < 1.7 ? 0.028 + 0.102 * (1.06 - s) : s < 2 ? 0.022 : 0), z(s), 0.019, 0.014, { axis: "y", n: 6 });
  for (const s of [2.272, 2.45, 2.63, 2.81]) box(B, 0.094 * f, belly, z(s), 0.112, 0.009, 0.036, soft(0.004));
  for (let j = 0; j < 4; j++) box(B, 0.118 * f, belly - 0.005 + 0.014 * j, z(1.354 - j * 0.137), 0.157, 0.014, 0.053, { rx: 0.126 });
}
box(B, -0.331, 0.434, z(3.416), 0.315, 0.168, 0.748, soft(0.049));
for (const s of [3.215, 3.604]) box(G, -0.332, 0.355, z(s), 0.287, 0.021, 0.044);
box(G, 0, 0.465, z(2.025), 0.386, 0.18, 0.591, soft(0.064));
ball(G, 0, 0.515, A, 0.14, { sx: 1.24, n: 12 });
rod(G, [0, 0.465, z(2.25)], [0, r, D], 0.047);
rod(G, [0, 0.455, z(2.19)], [0, 0.48, A], 0.04);
for (const f of signs) {
  pipe(
    G,
    [
      [f * 0.214, 0.501, z(1.267)],
      [0.31, 0.424, z(2.278)],
      [0.314, 0.426, z(3.667)],
      [f * 0.557, 0.614, D],
      [f * 0.649, 0.531, z(4.739)],
      [f * 0.795, dep - 0.049, Z - 0.161],
    ],
    0.034,
    { n: 8, seg: 20 },
  );
  if (f === 1) disc(Al, 0.331, 0.443, z(3.175), 0.073, 0.491, { n: 12 });
  disc(orange, f * 0.465, 0.646, A + 0.171, 0.041, 0.253, { axis: "y", n: 10 });
  disc(orange, f * 0.517, 0.647, D - 0.154, 0.041, 0.253, { axis: "y", n: 10 });
}
// Spare is fixed to the frame, so it must never receive the contact patch deformation.
const spareZ = Z - 0.553;
lathe(
  liner,
  [
    [0.21, 0.1],
    [0.302, 0.125],
    [0.384, 0.095],
    [0.398, 0.07],
    [0.398, -0.07],
    [0.384, -0.095],
    [0.302, -0.125],
    [0.21, -0.1],
    [0.21, 0.1],
  ],
  { axis: "y", y: 0.574, z: spareZ, n: 40 },
);
for (const a of range(0, 2 * PI, 34).slice(1)) box(B, 0.398 * sin(a), 0.574, spareZ + 0.398 * cos(a), 0.051, 0.177, 0.026, { ry: a });
disc(G, 0, 0.541, spareZ, 0.219, 0.112, { axis: "y", n: 28 });
for (const a of range(0, 2 * PI, 8).slice(1))
  disc(K, 0.154 * sin(a), 0.483, spareZ + 0.154 * cos(a), 0.031, 0.009, { axis: "y", n: 8 });
disc(Al, 0, 0.471, spareZ, 0.056, 0.031, { axis: "y", n: 8 });
for (const f of signs) {
  rod(G, [0, r, A], [f * 0.338, r, A], 0.038);
  rod(G, [0, r + 0.018, A + 0.108], [f * 0.331, r + 0.018, A + 0.108], 0.024);
}
// Each rear strut is a unit Y segment with a body pin and an axle pin.
// The front wishbones share inner hinge lines but have independent hub heights.
function suspension(body) {
  const node = (name, origin) => {
    const part = S.flush(S.node(name));
    part.position.set(...origin);
    for (const m of part.children) m.geometry.translate(...origin.map((n) => -n));
    body.add(part);
    return part;
  };
  const half = rig.track / 2;
  rod(G, [-half, r, D], [half, r, D], 0.058, { n: 14 });
  ball(G, 0, r, D, r - rig.clr, { sx: 1.24, sz: 1.08, n: 16 });
  disc(G, 0, r, D + 0.114, 0.108, 0.068, { n: 12 });
  for (const [x, y] of circle(0, r, 0.094, 10)) disc(G, x, y, D + 0.151, 0.012, 0.012, { n: 6 });
  rod(G, [-0.024, r - 0.082, D + 0.166], [0.024, r + 0.089, D + 0.166], 0.025);
  node("AxleR", [0, r, D]);
  function link(name, a, b, rad, spring = false) {
    const diff = new T.Vector3(...b).sub(new T.Vector3(...a)),
      len = diff.length();
    rod(G, [0, 0, 0], [0, len, 0], rad);
    if (spring) {
      rod(G, [0.053, 0.036, 0], [0.101, 0.036, 0], 0.016);
      rod(orange, [0.098, 0.008, 0], [0.098, 0.16, 0], 0.026, { n: 10 });
      for (const y of [0.018, 0.15]) disc(G, 0.098, y, 0, 0.029, 0.019, { axis: "y", n: 10 });
      rod(orange, [0, 0, 0], [0, len * 0.55, 0], 0.041, { n: 10 });
      pipe(
        G,
        range(0, 12 * PI, 63).map((t) => [0.063 * cos(t), len * (0.073 + (0.83 * t) / (12 * PI)), 0.063 * sin(t)]),
        0.009,
        { n: 5, seg: 63 },
      );
      for (const y of [0.065, 0.905]) disc(G, 0, len * y, 0, 0.072, 0.018, { axis: "y", n: 12 });
    }
    const n = node(name, [0, 0, 0]);
    if (spring) combine(n, [G, orange], damper);
    for (const m of n.children) m.geometry.scale(1, 1 / len, 1);
    n.position.set(...a);
    n.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), diff.normalize());
    n.scale.y = len;
  }
  for (const f of signs) {
    const side = f === 1 ? "R" : "L";
    link("LinkRWatts" + side, [f * 0.471, r + 0.076 * f, D + 0.161], [f * 0.024, r + 0.082 * f, D + 0.166], 0.017);
    link("LinkRTrail" + side, [f * 0.433, 0.446, D - 0.733], [f * 0.573, r - 0.016, D], 0.032);
    link("LinkRCoil" + side, [f * 0.492, 0.824, D - 0.074], [f * 0.596, r, D], 0.022, true);
    const x = f * 0.711;
    for (const y of [r - 0.069, r + 0.121]) {
      for (const d of signs) rod(G, [f * 0.331, y, A + d * 0.198], [x, y, A], y < r ? 0.035 : 0.022);
      disc(G, x, y, A, 0.043, 0.049, { axis: "y", n: 10 });
    }
    rod(G, [x, r - 0.07, A], [x, r + 0.121, A], 0.038);
    rod(G, [f * 0.331, r, A], [f * half, r, A], 0.024);
    rod(G, [f * 0.331, r + 0.018, A + 0.108], [x, r + 0.028, A + 0.07], 0.016);
    for (let i = 0; i < 5; i++) disc(G, f * (0.616 + 0.018 * i), r, A, 0.048 - i * 0.002, 0.013, { axis: "x", n: 10 });
    node("Arms" + side, [f * 0.331, r, A]);
    link("Coil" + side, [f * 0.517, 0.848, A], [f * 0.627, r - 0.068, A], 0.022, true);
  }
}
// One master wheel, shared four times. The rubber stays in one draw including
// the staggered shoulder armour, stepped bead and fine mould ridges.
function roadWheel() {
  const bead = (0.0254 * 17) / 2,
    h = 0.285 / 2;
  const side = [
    [bead - 0.005, 0.099],
    [bead, 0.119],
    [0.226, 0.124],
    [0.231, 0.13],
    [0.238, 0.131],
    [0.241, 0.127],
    [0.257, 0.133],
    [0.286, 0.139],
    [0.315, 0.14],
    [0.349, 0.133],
    [0.37, 0.125],
    [0.389, 0.114],
    [0.399, 0.097],
    [r - 0.016, 0.069],
  ];
  lathe(Rub, [...side.map(([q, x]) => [q, -x]), ...side.slice().reverse()], { n: 64 });
  const radial = (m, g, x, y, a) => put(m, g.translate(x, y, 0).rotateX(a));
  for (const [rad, x, t] of [
    [0.251, 0.132, 0.003],
    [0.271, 0.137, 0.0018],
    [0.307, 0.14, 0.002],
    [0.319, 0.14, 0.002],
    [0.35, 0.133, 0.0028],
  ])
    ring(Rub, x, 0, 0, rad, t, { axis: "x", k: 4, n: 54 });
  for (let j = 0; j < 36; j++) {
    const a = (j * PI) / 18;
    for (const f of signs) {
      const u = a + (f === 1 ? 0.043 : 0);
      radial(Rub, S.block(0.069, 0.022, 0.046, 0.81).rotateY(f * 0.32), f * 0.036, r - 0.012, u);
      radial(
        Rub,
        S.block(0.069, 0.026, 0.049, 0.87)
          .rotateY(-f * 0.21)
          .rotateZ(-f * 0.19),
        f * 0.095,
        r - 0.021,
        u + 0.02,
      );
      radial(Rub, S.block(0.038, 0.022, 0.045, 0.85).rotateZ(-f * 0.93), f * 0.122, 0.378, u + 0.017);
    }
    radial(
      Rub,
      S.block(0.044, 0.009, 0.037, 0.72)
        .rotateZ(-1.83)
        .rotateX(j % 2 ? 0.22 : -0.21),
      0.135,
      0.343,
      a + 0.058,
    );
    radial(
      Rub,
      S.block(j % 3 ? 0.027 : 0.045, 0.005, 0.012, 0.68)
        .rotateZ(-PI / 2)
        .rotateX(0.32),
      0.14,
      0.291,
      a,
    );
    radial(Rub, new T.BoxGeometry(0.005, 0.022, 0.005).rotateX(0.32), 0.14, 0.289, a + 0.042);
  }
  lathe(
    R,
    [
      [0.22, -0.108],
      [0.22, 0.109],
      [0.216, 0.121],
      [0.204, 0.121],
      [0.199, 0.107],
      [0.194, 0.052],
      [0.194, -0.096],
      [0.208, -0.108],
      [0.22, -0.108],
    ],
    { n: 48 },
  );
  const axis = { axis: "x", n: 32 };
  ring(Rub, 0.136, 0, 0, 0.268, 0.0025, { axis: "x", k: 4, n: 60 });
  for (let i = 0; i < 36; i++) {
    const a = (PI * i) / 18;
    radial(Rub, S.block(0.007, 0.041, 0.013, 0.84).rotateX(i % 2 ? 0.48 : -0.48), 0.138, 0.333, a + 0.125);
  }

  disc(M.disc, 0.015, 0, 0, 0.166, 0.021, axis);
  disc(R, 0.048, 0, 0, 0.079, 0.055, axis);
  disc(G, 0.082, 0, 0, 0.043, 0.029, axis);
  ring(G, 0.115, 0, 0, 0.214, 0.003, { ...axis, k: 5, n: 48 });
  for (let j = 0; j < 6; j++) {
    const a = (PI * j) / 3;
    for (const f of signs) {
      const profile = [
        [0.052, 0.064, 0.011],
        [0.088, 0.094, 0.022],
        [0.149, 0.105, 0.022],
        [0.201, 0.096, 0.027],
      ];
      const row = profile.map(([y, x, w], i) =>
        [
          [x - 0.026, -w],
          [x - 0.005, -w],
          [x, -w + 0.005],
          [x, w - 0.005],
          [x - 0.005, w],
          [x - 0.026, w],
          [x - 0.026, -w],
        ].map(([l, d]) => [l, y, d + f * [0.01, 0.021, 0.052, 0.072][i]]),
      );
      const rot = ([x, y, q]) => [x, y * cos(a) - q * sin(a), y * sin(a) + q * cos(a)];
      sheet(
        R,
        row.map((p) => p.map(rot)),
        { from: rot([0.07, 0.128, 0.041 * f]) },
      );
      radial(G, new T.BoxGeometry(0.005, 0.094, 0.009).rotateX(f * 0.365), 0.105, 0.142, a + f * 0.334);
    }
    disc(G, 0.081, 0.06 * cos(a), 0.06 * sin(a), 0.011, 0.024, { axis: "x", n: 6 });
  }
  box(M.caliper, 0.023, 0.009, -0.146, 0.069, 0.133, 0.058, soft(0.016));
  rod(G, [0.111, 0.18, 0.07], [0.133, 0.171, 0.067], 0.004, { n: 6 });
  const wheel = S.flush(S.node("Wheel"));
  if (!process.env.DRAFT) S.bake(wheel, { reach: 0.054, strength: 0.62, rays: 18 });
  const tyre = wheel.children.find((m) => m.material === Rub).geometry;
  tyre.computeBoundingBox();
  const bb = tyre.boundingBox,
    k = r / max(bb.max.y, bb.max.z, -bb.min.y, -bb.min.z);
  tyre.scale(0.285 / (bb.max.x - bb.min.x), k, k);
  combine(wheel, [G, M.disc], mat("Rotor", 0xffffff, 0.73, 0.4));
  return wheel;
}
// Batch pieces with similar finishes. Keep AO and tint in vertex colours,
// and leave animated lamps, trail dirt and recolourable rims independent.
const damper = mat("Damper", 0xffffff, 0.46, 0.38);
function combine(node, materials, target) {
  const meshes = node.children.filter((o) => materials.includes(o.material));
  const geometries = meshes.map((m) => {
    const g = m.geometry,
      c = g.attributes.color,
      col = m.material.color;
    const data = new Float32Array(3 * g.attributes.position.count);
    for (let i = 0; i < data.length / 3; i++)
      col
        .clone()
        .multiplyScalar(c ? c.getX(i) : 1)
        .toArray(data, 3 * i);
    g.setAttribute("color", new T.BufferAttribute(data, 3));
    node.remove(m);
    return g;
  });
  target.vertexColors = true;
  node.add(Object.assign(new T.Mesh(mergeGeometries(geometries), target), { name: node.name + "_" + target.name }));
}

const body = S.flush(S.node("Body"));
const master = roadWheel();
await S.save(body, {
  front: { tread: "slick", pitches: 8 },
  after(root) {
    combine(body, [M.cabin, leather, liner], mat("Interior", 0xffffff, 0.025, 0.74));
    suspension(body);
    for (const name of ["FL", "FR", "RL", "RR"]) {
      const w = root.getObjectByName(name);
      w.clear();
      for (const m of master.children) w.add(Object.assign(m.clone(), { name: name + "_" + m.material.name }));
    }
  },
});
