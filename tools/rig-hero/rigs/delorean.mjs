// node tools/rig-hero/rigs/delorean.mjs : builds client/games/rig-hero/models/delorean.glb.
// The DeLorean time machine. Metres, Y up, front -Z, ground Y = 0. The car's sizes are the DMC-12's published ones
// (docs/rig-hero.md); the lines between them are drawn by eye.
// s is metres behind the nose, x metres from the middle, y height. Unlike the kit's 4x4s (truck.mjs) this body is made the way
// the real one is: separate stainless panels, each with its own turned-in edge, hung with a real gap over a dark liner, so the
// shut lines are gaps and not painted lines. Material Coil is the flux bands (js/gadgets.js lights them near 88 mph).
import { studio, T, PI, seq, mix, clamp, smooth, curve, line, fillet, rect } from "../detail.mjs";
import { brushed, withMaps } from "../brushed.mjs";
const { sin, cos, min, max, abs, sqrt, hypot, pow, ceil } = Math;
const S = studio("delorean", {
  mats: (mat) => ({
    paint: mat("Paint", 0xffffff, 1, 1), // the maps carry the real values
    glass: mat("Glass", 0x141c1f, 0.3, 0.05, { transparent: true, opacity: 0.58 }),
    bowl: mat("Reflector", 0xe2e5e7, 0.45, 0.3),
    fascia: mat("Fascia", 0x46494d, 0.1, 0.62),
    trim: mat("Trim", 0x17181a, 0.05, 0.62),
    rim: mat("Rim", 0x83878b, 0.85, 0.42),
    fin: mat("Fin", 0xc4c7ca, 0.95, 0.26),
    leather: mat("Leather", 0x3b3d40, 0.02, 0.6),
    coil: mat("Coil", 0xa9bccb, 0.2, 0.3, { emissive: 0x3fa0ff, emissiveIntensity: 0.25 }),
    cable: mat("Cable", 0x1d1e21, 0.1, 0.55),
    box: mat("Box", 0x6d7175, 0.75, 0.45),
    white: mat("White", 0xdcdcd6, 0.05, 0.45),
    brass: mat("Brass", 0xa5793a, 0.9, 0.36),
    wire: mat("Wire", 0xa3241c, 0.05, 0.5),
    green: mat("Green", 0x2bff66, 0.1, 0.4, { emissive: 0x18e050, emissiveIntensity: 0.9 }),
  }),
  prepareGLB: (glb) => withMaps(glb, brushed({ rough: 0.4, vary: 0.07 }), { color: [0.35, 0.355, 0.36, 1], grain: 0.1 }),
});
const { rig, v, F, L, r, M, put, both, box, disc, ring, ball, rod, bar, tube, sheet, extrude, lathe, flush, node } = S;
const z = (s) => F + s;
const sq = (x) => x * x;
const two = true;

// ================================================================ the lines of the body
const W = curve([[0.1, 0.87], [0.17, 0.898], [0.3, 0.922], [0.6, 0.94], [1.2, 0.95], [2.6, 0.955], [3.4, 0.955], [3.9, 0.935], [4.2, 0.9]]); // half width at the rubbing strip
const sh = curve([[0.08, 0.613], [0.17, 0.629], [0.6, 0.697], [1, 0.753], [1.44, 0.803], [2.1, 0.839], [2.7, 0.866], [3.3, 0.891], [3.9, 0.904], [4.2, 0.904]]); // the fold along the top of the wings and doors
const xin = curve([[0.1, 0.66], [0.6, 0.675], [1.2, 0.735], [1.44, 0.806], [2.7, 0.816], [3.3, 0.805], [3.8, 0.785], [4.2, 0.765]]); // where the wing tops end: the bonnet, the glass, the back panel
const rail = curve([[2, 1.072], [2.4, 1.092], [2.86, 1.078], [3.3, 0.995], [3.55, 0.952], [3.8, 0.919], [4.2, 0.918]]); // the edge of the roof, then of the sails
const YM = 0.5275,
  Y0 = 0.498,
  Y1 = 0.557,
  SILL = 0.225; // the rubbing strip's middle, foot and head; the bottom of the doors
const sideX = (s, y) => (y >= YM ? W(s) - 0.003 - 0.05 * pow((y - YM) / (sh(s) - YM), 1.7) : W(s) - 0.008 - 0.055 * pow((YM - y) / 0.36, 1.6));
const AR = [{ c: 0.93, y: 0.295, R: 0.347 }, { c: 0.93 + rig.wb, y: 0.33, R: 0.378 }];
const archY = (s) => { for (const a of AR) { const d = s - a.c; if (abs(d) < a.R) return a.y + sqrt(a.R * a.R - d * d); } return 0; };
const reach = (a, y) => sqrt(sq(a.R) - sq(y - a.y)); // how far from its middle an arch is as wide as this at height y
const yb = (s) => sh(s) + 0.012; // the foot of the glass
const G = (s, y, off = 0) => { const h = max(0, y - yb(s)); return [xin(s) + 0.002 - 0.94 * h - 0.25 * h * h + off * 0.75, y + off * 0.65, z(s)]; }; // the side of the cabin, leaning in
const rails = (s0, s1, step = 0.07) => { const t = new Set([s0, s1]); for (let s = s0 + step; s < s1 - step * 0.4; s += step) t.add(s); for (const a of AR) for (let i = 0; i <= 36; i++) { const s = a.c - a.R * 0.9995 * cos((i / 36) * PI); if (s > s0 + 0.004 && s < s1 - 0.004) t.add(s); } return [...t].sort((a, b) => a - b); };

// A pressed panel: its grid of points, plus a turned-in edge (`fold` metres deep) on the sides named: a c first and last row, b d first and last column.
function panel(m, rows, { fold = 0.012, edges = "abcd", mirror = true, from, back = true } = {}) {
  const c = from || [0, 0.4, rows[rows.length >> 1][0][2]], nr = rows.length, nc = rows[0].length;
  const P = (i, j) => new T.Vector3(...rows[i][j]);
  const nrm = (i, j) => {
    const i0 = max(0, i - 1), i1 = min(nr - 1, i + 1), j0 = max(0, j - 1), j1 = min(nc - 1, j + 1);
    let n = P(i1, j).sub(P(i0, j)).cross(P(i, j1).sub(P(i, j0)));
    if (n.lengthSq() < 1e-14) n = P(i, j).sub(new T.Vector3(...c));
    n.normalize();
    return n.dot(P(i, j).sub(new T.Vector3(...c))) < 0 ? n.negate() : n;
  };
  const inn = (i, j) => P(i, j).addScaledVector(nrm(i, j), -fold).toArray();
  let g = rows.map((row, i) => [...(edges.includes("b") ? [inn(i, 0)] : []), ...row, ...(edges.includes("d") ? [inn(i, nc - 1)] : [])]);
  const edge = (i) => { const o = seq(nc, (j) => inn(i, j)); return [...(edges.includes("b") ? [o[0]] : []), ...o, ...(edges.includes("d") ? [o[nc - 1]] : [])]; };
  if (edges.includes("a")) g = [edge(0), ...g];
  if (edges.includes("c")) g = [...g, edge(nr - 1)];
  sheet(m, g, { two: mirror, from: c });
}
// A section swept along a line seen from above (right half, from the middle outwards): prof is [how far out, height].
function sweep(m, path, prof, { mirror = true, inside = false } = {}) {
  const mid = [0, 0, z(L / 2)];
  const rows = path.map(([x, s], i) => {
    const a = path[max(0, i - 1)], b = path[min(path.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), ns = b[0] - a[0];
    if (i === 0) nx = 0;
    const l = hypot(nx, ns) || 1;
    nx /= l; ns /= l;
    if (nx * x + ns * (s - L / 2) < 0) (nx = -nx), (ns = -ns);
    return prof.map(([o, y]) => [i === 0 ? 0 : x + nx * o, y, z(s + ns * o)]);
  });
  sheet(m, rows, { two: mirror, from: [mid[0], prof.reduce((t, p) => t + p[1], 0) / prof.length, mid[2]], inside });
}
const dense = (pts, step = 0.05) => { const o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) o.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); } return o; };
const NOSE = dense(fillet([[0, 0.012], [0.4, 0.022, 0.2], [0.74, 0.062, 0.12], [0.875, 0.13, 0.09], [0.922, 0.3, 0.12], [0.934, 0.45]], 0, 5, true));
const TAIL = dense(fillet([[0, L - 0.012], [0.45, L - 0.022, 0.2], [0.8, L - 0.05, 0.12], [0.9, L - 0.11, 0.08], [0.936, 3.95, 0.12], [0.945, 3.775]], 0, 5, true));
const upTo = (path, x) => { const o = []; for (const p of path) { if (p[0] > x) break; o.push(p); } return o; };

// ================================================================ stainless
const col = (s, lo, hi, n) => seq(n, (k) => { const y = mix(lo, hi, k / (n - 1)); return [sideX(s, y), y, z(s)]; });
// a wing or door from height lo up over the fold and in to the edge of the glass, bonnet or back panel
const upper = (s, off = 0) => {
  const lo = max(Y1, archY(s)), e = sideX(s, sh(s)), h = sh(s), xi = xin(s), p = col(s, lo, h - 0.013, 6);
  for (const a of [0.3, 0.7, 1]) p.push([mix(sideX(s, h - 0.013), e - 0.011, 1 - cos((a * PI) / 2)), h - 0.013 + 0.013 * sin((a * PI) / 2) + 0.001, z(s)]);
  for (const k of [0.35, 0.7, 1]) p.push([mix(e - 0.011, xi, k), h + 0.001 + 0.011 * k, z(s)]);
  const k = 0.06 * (1 - smooth(0.165, 0.55, s)); // the wings' front edges run back toward the corners, as the bonnet's does
  if (k > 0) for (const q of p) q[2] -= k * clamp((0.89 - q[0]) / 0.23);
  return off ? p.map(([x, y, zz]) => [x - off * (y > h - 0.004 ? 0.35 : 1), y - off * (y > h - 0.004 ? 1 : 0.1), zz]) : p;
};
const lower = (s, off = 0) => col(s, min(Y0 - 0.004, max(s < 0.7 ? 0.24 : s > 3.6 ? 0.325 : SILL, archY(s))), Y0, 5).map(([x, y, zz]) => [x - off, y, zz]);
const GAP = 0.0035, D0 = 1.43, D1 = 2.7; // the door's shut lines
function skin() {
  for (const [a, b] of [[0.165, D0 - GAP], [D0 + GAP, D1 - GAP], [D1 + GAP, 4.165]]) panel(M.paint, rails(a, b).map((s) => upper(s)));
  const f = AR[0], q = AR[1], ff = reach(f, Y0 - 0.004), qq = reach(q, Y0 - 0.004);
  for (const [a, b] of [[0.46, f.c - ff], [f.c + ff, D0 - GAP], [D0 + GAP, D1 - GAP], [D1 + GAP, q.c - qq], [q.c + qq, 3.8]]) panel(M.paint, rails(a, b, 0.08).map((s) => lower(s)));
  // the dark liner that shows in the gaps, and the same seen from inside
  sheet(M.black, rails(0.18, 4.15).map((s) => upper(s, 0.014)), { two });
  for (const [a, b] of [[f.c + ff, q.c - qq]]) sheet(M.black, rails(a, b, 0.1).map((s) => lower(s, 0.014)), { two });
  sheet(M.cabin, seq(16, (i) => { const s = mix(1.25, 2.76, i / 15); return seq(6, (k) => { const y = mix(0.18, yb(s) + 0.002, k / 5); return [min(sideX(s, min(y, sh(s))) - 0.06, xin(s) - 0.02), y, z(s)]; }); }), { two, inside: true, from: [0, 0.8, z(2)] });
  // sills
  sheet(M.trim, seq(20, (i) => { const s = mix(f.c + f.R + 0.004, q.c - q.R - 0.004, i / 19); return [[W(s) - 0.066, SILL + 0.012, z(s)], [W(s) - 0.062, SILL - 0.012, z(s)], [W(s) - 0.075, 0.172, z(s)], [W(s) - 0.12, 0.16, z(s)], [0.5, 0.16, z(s)]]; }), { two, from: [0, 0.6, z(2)] });
  // the rolled lips of the wheel arches, and the dark tubs behind them
  for (const a of AR) {
    const lo = -0.12, N = 36, at = (q, d) => [a.c - (a.R + d) * cos(q), a.y + (a.R + d) * sin(q)];
    sheet(M.paint, seq(N + 1, (i) => { const q = mix(lo, PI - (a === AR[1] ? 0 : lo), i / N); return [[0, -0.05], [-0.002, 0.002], [0.003, 0.0085], [0.015, 0.0085], [0.023, 0.0005]].map(([d, o]) => { const [s, y] = at(q, d); return [sideX(s, min(y, sh(s) - 0.02)) + o, y, z(s)]; }); }), { two, from: [0.6, a.y, z(a.c)] });
    sheet(M.black, seq(25, (i) => { const q = mix(-0.14, PI + (a === AR[1] ? 0 : 0.14), i / 24), [s, y] = at(q, 0.004); return [[sideX(s, min(max(y, 0.2), sh(s) - 0.03)) - 0.03, y, z(s)], [0.74, y + 0.012, z(s)], [0.54, y + 0.012, z(s)], [0.54, max(0.24, min(y, 0.3)), z(mix(s, a.c, 0.4))]]; }), { two, inside: true, from: [0.75, a.y, z(a.c)] });
  }
  // the rubbing strip, which the arches cut
  const strip = [[-0.012, Y0 + 0.001], [0.009, Y0 + 0.003], [0.0135, Y0 + 0.01], [0.0135, YM - 0.004], [0.0105, YM - 0.001], [0.0105, YM + 0.002], [0.0135, YM + 0.005], [0.0135, Y1 - 0.01], [0.009, Y1 - 0.003], [-0.012, Y1 - 0.001]];
  const cut = (a) => a.R + 0.02 > 0 && sqrt(sq(a.R + 0.02) - sq(Y0 - a.y));
  for (const [a, b] of [[0.44, f.c - cut(f)], [f.c + cut(f), D0 - GAP], [D0 + GAP, D1 - GAP], [D1 + GAP, q.c - cut(q)], [q.c + cut(q), 3.8]]) panel(M.trim, rails(a, b, 0.1).map((s) => strip.map(([o, y]) => [W(s) + o, y, z(s)])), { edges: "ac", fold: 0.02 });
  sweep(M.trim, NOSE.filter((p) => p[1] > 0.1 && p[0] > 0.8), strip);
  sweep(M.trim, TAIL.filter((p) => p[1] < L - 0.08), strip);

  // the bonnet: a wide flat panel with two pressed lines, its nose bowed as the bumper is
  const front = (x) => 0.05 + 0.06 * sq(x / 0.7), screenFoot = (x) => 1.2 + 0.2 * sq(x / 0.8);
  const cr = curve([[0.08, 0.01], [0.6, 0.027], [1.25, 0.044]]);
  const hoodY = (s, x) => { const k = abs(x) / xin(s); return sh(s) + 0.012 + cr(s) * (1 - pow(min(1, k), 2.4)) + 0.0055 * (1 - smooth(0.555, 0.58, k)) * smooth(0.1, 0.3, s); };
  const ks = [-1, -0.92, -0.82, -0.7, -0.6, -0.58, -0.565, -0.55, -0.4, -0.2, 0, 0.2, 0.4, 0.55, 0.565, 0.58, 0.6, 0.7, 0.82, 0.92, 1];
  const hood = (off, g) => seq(17, (i) => ks.map((k) => { const x0 = k * (0.72 - g), s = mix(front(x0) + g, screenFoot(x0) - 0.05 - g, i / 16), x = k * (xin(s) - g); return [x, hoodY(s, x) - off, z(s)]; }));
  panel(M.paint, hood(0, 0.004), { mirror: false, fold: 0.016, from: [0, 0.2, z(0.7)] });
  sheet(M.black, hood(0.018, -0.02), { from: [0, 0.2, z(0.7)] });
  // the vented strip at the foot of the screen
  const cowl = (k, t) => { const x = k * 0.79, s = screenFoot(x) + mix(-0.055, 0.03, t); return [x, mix(hoodY(screenFoot(x) - 0.055, x) - 0.012, screenBase(x)[1] + 0.002, t), z(s)]; };
  sheet(M.trim, seq(21, (i) => seq(4, (k) => cowl(mix(-1, 1, i / 20), k / 3))), { from: [0, 0.2, z(1)] });
  for (let i = -9; i <= 9; i++) { const p = cowl(i * 0.09, 0.3); box(M.black, p[0], p[1] + 0.004, p[2], 0.045, 0.004, 0.012); }

  // the back panel under the machinery
  const deck = (s, x, off = 0) => [x, yb(s) + 0.006 * (1 - sq(x / 0.8)) - off, z(s)];
  panel(M.paint, seq(5, (i) => seq(13, (j) => { const s = mix(3.8, 4.17, i / 4); return deck(s, mix(-1, 1, j / 12) * (xin(s) - 0.004)); })), { mirror: false, fold: 0.014, from: [0, 0.2, z(4)] });
  sheet(M.black, seq(8, (i) => seq(2, (j) => { const s = mix(2.86, 4.16, i / 7); return [mix(-0.79, 0.79, j), yb(s) - 0.02, z(s)]; })), { from: [0, 0.2, z(3.5)] });
}

// ================================================================ the glasshouse
const screenBase = (x) => [x, 0.838 - 0.026 * sq(x / 0.8), z(1.2 + 0.2 * sq(x / 0.8))];
const screenTop = (x) => [x, 1.108 - 0.028 * sq(x / 0.575), z(1.98 + 0.06 * sq(x / 0.575))];
const screen = (u, t, off = 0) => { const a = screenBase(u * 0.8), b = screenTop(u * 0.575), k = 0.016 * sin(PI * t) * (1 - u * u); return [mix(a[0], b[0], t), mix(a[1], b[1], t) + k + off * 0.9, mix(a[2], b[2], t) - k * 0.4 - off * 0.4]; };
const winF = (t) => 1.455 + 0.5 * t, winR = (t) => 2.645 - 0.045 * t;
const win = (u, t, off = 0) => { const s = mix(winF(t), winR(t), u); return G(s, mix(yb(s) + 0.012, rail(s) - 0.047, t), off); };
const patch = (m, f, u0, u1, t0, t1, nu, nt, o = {}) => sheet(m, seq(nu + 1, (i) => seq(nt + 1, (k) => f(mix(u0, u1, i / nu), mix(t0, t1, k / nt)))), { from: [0, 0.5, z(1.9)], ...o });
function glass() {
  // the screen in its black surround
  patch(M.glass, screen, -0.965, 0.965, 0.03, 0.965, 18, 8);
  const band = (a, b, c, d, nu, nt) => patch(M.trim, (u, t) => screen(u, t, 0.003), a, b, c, d, nu, nt);
  band(-1, 1, 0, 0.045, 18, 1); band(-1, 1, 0.95, 1.01, 18, 1); band(-1, -0.955, 0, 1, 1, 10); band(0.955, 1, 0, 1, 1, 10);
  for (const e of [-1, 1]) sheet(M.trim, seq(9, (i) => { const t = i / 8, a = screen(e, t, 0.003), b = win(-0.012, t, 0.003); b[0] *= e; const c = win(0.02, t, -0.006); c[0] *= e; return [a, [mix(a[0], b[0], 0.5) + e * 0.006, mix(a[1], b[1], 0.5) + 0.006, mix(a[2], b[2], 0.5)], b, c]; }), { from: [0, 0.5, z(1.9)] }); // the pillar
  for (const e of [-1, 1]) sheet(M.cabin, seq(5, (i) => { const t = i / 4, a = screen(e * 0.96, t, -0.01), b = win(0.02, t, -0.012); b[0] *= e; return [a, b]; }), { from: [0, 0.5, z(1.9)], inside: true });
  // the door glass, its rubber, and the small window that opens
  patch(M.glass, (u, t) => win(u, t, -0.007), 0, 1, 0, 1, 14, 5, { two });
  const rub = (a, b, c, d, nu, nt) => patch(M.trim, (u, t) => win(u, t, 0.002), a, b, c, d, nu, nt, { two });
  rub(0, 1, -0.06, 0.05, 14, 1); rub(0, 1, 0.94, 1.03, 14, 1); rub(0.965, 1.07, -0.06, 1.03, 1, 4); rub(-0.012, 0.03, 0, 1.03, 1, 5);
  const hole = [[0.33, 0.12], [0.72, 0.12], [0.72, 0.6], [0.36, 0.6]];
  for (let i = 0; i < 4; i++) { const a = hole[i], b = hole[(i + 1) % 4]; tube(M.trim, seq(5, (k) => win(mix(a[0], b[0], k / 4), mix(a[1], b[1], k / 4), -0.003)), 0.0065, { n: 5, seg: 8, two }); }
  // the roof: a middle spine and the tops of the two gullwing doors
  const over = (s) => { const y = rail(s), a = G(s, y - 0.047), b = G(s, y - 0.015), x = G(s, y)[0], c = x - 0.05, top = (xx) => y + 0.024 + 0.02 * (1 - sq(xx / c)); return [a, b, [x - 0.006, y + 0.004, z(s)], [x - 0.022, y + 0.017, z(s)], [c, y + 0.024, z(s)], ...[0.36, 0.25].map((q) => [q, top(q), z(s)]), [0.152, top(0.152), z(s)], [0.144, top(0.144), z(s)], [0.07, top(0.07), z(s)], [0, top(0), z(s)]]; };
  const up = { from: [0, 0.6, z(2.4)] };
  const head = (x) => 0.055 * sq(min(1, x / 0.575));
  const roof = (a, b, n, c0, c1, m, o) => panel(m, seq(n, (i) => { const s = mix(a, b, i / (n - 1)); return over(s).slice(c0, c1).map(([x, y, zz]) => [x, y, zz + (head(x) - 0.055) * (1 - smooth(1.98, 2.3, s))]); }), { ...up, ...o });
  roof(2.105, D1 - GAP, 9, 0, 8, M.paint, { edges: "abcd" });
  for (const e of [-1, 1]) sheet(M.paint, seq(9, (i) => { const s = mix(2.03, D1 + 0.19, i / 8); return over(s).slice(8).map(([x, y, zz]) => [x * e, y, zz + (head(x) - 0.055) * (1 - smooth(1.98, 2.3, s))]); }), { from: [0, 0.6, z(2.4)] });
  roof(2.03, 2.098, 3, 2, 9, M.paint, { edges: "abc" });
  roof(D1 + GAP, 2.89, 3, 0, 9, M.paint, { edges: "ac" });
  sheet(M.black, seq(9, (i) => { const s = mix(2.03, 2.88, i / 8); return over(s).map(([x, y, zz]) => [max(0, x - 0.008), y - 0.014, zz + (head(x) - 0.055) * (1 - smooth(1.98, 2.3, s))]); }), { two, from: [0, 0.6, z(2.4)] });
  sheet(M.cabin, seq(9, (i) => { const s = mix(2.0, 2.88, i / 8); return over(s).map(([x, y, zz]) => [max(0, x - 0.014), y - 0.024, zz]); }), { two, inside: true, from: [0, 0.6, z(2.4)] });
  // the cant rail over the front half of the door glass runs down to the pillar
  sheet(M.trim, seq(5, (i) => seq(3, (k) => { const q = mix(-0.15, 0.96, k / 2), s = mix(mix(1.94, 2.035, q), 2.112, i / 4); return G(s, rail(s) - 0.047 * (1 - q), 0.0005); })), { two, from: [0, 0.5, z(1.9)] });
  // the quarter window: dark glass, then the slatted air intake, then the stainless sail down to the tail
  const qF = 2.765, qR = (t) => 3.13 - 0.14 * t, quarter = (u, t, off = 0) => { const s = mix(qF, qR(t), u); return G(s, mix(yb(s) + 0.014, rail(s) - 0.043, t), off); };
  patch(M.black, (u, t) => quarter(u, t, -0.03), -0.1, 1.05, 0, 1, 4, 3, { two });
  patch(M.privacy, (u, t) => quarter(u, t, -0.008), 0, 0.56, 0, 1, 4, 3, { two });
  for (let i = 0; i < 6; i++) { const u = 0.62 + i * 0.066; sheet(M.trim, seq(4, (k) => [quarter(u, k / 3, 0.001), quarter(u + 0.034, k / 3, -0.018)]), { two, from: [0, 0.5, z(2.6)] }); }
  const qb = (a, b, c, d, nu, nt) => patch(M.trim, (u, t) => quarter(u, t, 0.002), a, b, c, d, nu, nt, { two });
  qb(-0.12, 0.05, -0.08, 1.05, 1, 4); qb(0, 1, -0.08, 0.06, 5, 1); qb(0, 1, 0.94, 1.05, 5, 1); qb(0.56, 0.61, 0, 1, 1, 4); qb(0.985, 1.03, -0.06, 1.05, 1, 4);
  // the post between the two windows, black over its whole width
  sheet(M.trim, seq(5, (k) => { const t = mix(-0.06, 0.985, k / 4), a = win(1.05, t, 0), b = quarter(-0.1, t, 0); return [a, b]; }), { two, from: [0, 0.5, z(2.6)] });
  // sail: outer face, a flat top, and the black wall down to the louvres
  const sail = (t0, t) => { const y0 = (s) => yb(s) + 0.001, s = mix(qR(t) + 0.012, 3.8, t0); return G(s, mix(y0(s), rail(s), t)); };
  panel(M.paint, seq(12, (i) => seq(5, (k) => sail(i / 11, k / 4))), { edges: "ab", fold: 0.01, from: [0, 0.5, z(3.3)] });
  sheet(M.paint, [2.89, 2.94, 3.038, 3.042, ...seq(12, (i) => mix(3.1, 3.8, i / 11))].map((s) => { const x = G(s, rail(s))[0]; return [G(s, rail(s) - (s < 3.04 ? 0.043 : 0.004)), [x, rail(s), z(s)], [x - 0.012, rail(s) + 0.009, z(s)], [x - 0.055, rail(s) + 0.009, z(s)], [x - 0.062, rail(s) + 0.002, z(s)]]; }), { two, from: [0, 0.5, z(3.3)] });
  sheet(M.black, seq(10, (i) => { const s = mix(2.86, 3.8, i / 9), x = G(s, rail(s))[0] - 0.062; return [[x, rail(s) + 0.004, z(s)], [x, yb(s) - 0.03, z(s)]]; }), { two, inside: true, from: [0, 0.96, z(3.3)] });
  box(M.black, 0, 1.0, z(2.88), 1.04, 0.2, 0.02);
}

// ================================================================ nose and tail
const GLYPH = { D: [[0, 0, 0, 1], [0, 1, 0.75, 1], [0.75, 1, 1, 0.75], [1, 0.75, 1, 0.25], [1, 0.25, 0.75, 0], [0.75, 0, 0, 0]], M: [[0, 0, 0, 1], [0, 1, 0.5, 0.4], [0.5, 0.4, 1, 1], [1, 1, 1, 0]], C: [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]], E: [[1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0.5, 0.8, 0.5]], L: [[0, 1, 0, 0], [0, 0, 1, 0]], O: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], R: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0.5], [1, 0.5, 0, 0.5], [0.4, 0.5, 1, 0]], A: [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [0, 0.5, 1, 0.5]], N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]] };
// raised lettering facing dir (-1 forward) at (x, y, z)
function letters(m, word, x, y, zz, h, w, gap, dir, t = 0.008, d = 0.008) {
  const n = word.length, whole = n * w + (n - 1) * gap;
  [...word].forEach((ch, i) => { for (const [a, b, c, e] of GLYPH[ch] || []) { const x0 = -whole / 2 + i * (w + gap), p = [x + dir * (x0 + a * w), y - h / 2 + b * h], q = [x + dir * (x0 + c * w), y - h / 2 + e * h], l = hypot(q[0] - p[0], q[1] - p[1]), g = new T.BoxGeometry(l + t, t, d); g.rotateZ(Math.atan2(q[1] - p[1], q[0] - p[0])); put(m, g, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, zz); } });
}
const CLIP = (path, y, xs) => { for (const want of xs) { let i = path.findIndex((p) => p[0] >= want.x && (!want.s || (want.s > L / 2 ? p[1] <= want.s : p[1] >= want.s))); if (i < 1) continue; const a = path[i - 1], b = path[min(path.length - 1, i + 1)]; box(M.box, path[i][0], y, z(path[i][1]), 0.05, 0.036, 0.032, { b: 0.005, seg: 1, ry: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), two }); } };
function nose() {
  sweep(M.fascia, NOSE, [[-0.3, v.hApp], [-0.034, v.hApp], [-0.02, v.hApp + 0.011], [-0.012, 0.29], [-0.004, 0.33], [0, 0.375], [0, 0.4], [-0.004, 0.404], [-0.014, 0.405], [-0.014, 0.431], [-0.004, 0.432], [0, 0.436], [-0.003, 0.48], [-0.007, 0.488], [-0.016, 0.493], [-0.12, 0.497]]);
  sweep(M.coil, NOSE.filter((p) => p[1] < 0.44), seq(7, (i) => [-0.012 + 0.013 * sin((i / 6) * PI), 0.418 - 0.01 * cos((i / 6) * PI)]));
  CLIP(NOSE, 0.418, [{ x: 0.33 }, { x: 0.66 }, { x: 0.9, s: 0.24 }, { x: 0.9, s: 0.41 }]);
  // the lamp panel, set back under the lip of the bonnet
  sweep(M.black, NOSE.filter((p) => p[1] < 0.24), [[-0.085, 0.49], [-0.085, 0.64]]);
  sweep(M.trim, NOSE.filter((p) => p[1] < 0.2), [[-0.052, 0.606], [-0.05, 0.62], [-0.09, 0.622]]);
  sweep(M.trim, NOSE.filter((p) => p[1] < 0.2), [[-0.08, 0.499], [-0.03, 0.499], [-0.026, 0.507], [-0.03, 0.512], [-0.08, 0.514]]);
  for (const [x, s, ry] of [[0.505, 0.098, 0.05], [0.71, 0.122, 0.13]]) {
    box(M.trim, x, 0.56, z(s) + 0.012, 0.196, 0.112, 0.04, { b: 0.008, seg: 1, two, ry: -ry });
    const at = (d) => [x + sin(ry) * d, z(s) - cos(ry) * d];
    const slab = (m, w, h, d, k, rad = 0.012) => { const e = new T.ExtrudeGeometry(new T.Shape(rect(0, 0, w, h, rad, 3).map((p) => new T.Vector2(...p))), { depth: k, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 }); e.rotateY(-ry); const [px, pz] = at(d); both(m, e, px, 0.56, pz); };
    slab(M.chrome, 0.176, 0.096, 0.012, 0.008);
    slab(M.bowl, 0.16, 0.081, 0.015, 0.006);
    slab(M.day, 0.075, 0.04, 0.017, 0.006, 0.018);
    slab(M.lens, 0.16, 0.081, 0.02, 0.005);
    for (let i = -4; i <= 4; i++) { const [px, pz] = at(0.0245); box(M.bowl, px + i * 0.017 * cos(ry), 0.56, pz + i * 0.017 * sin(ry), 0.0014, 0.076, 0.002, { two, ry: -ry }); }
  }
  for (let i = 0; i < 6; i++) sweep(M.trim, upTo(NOSE, 0.395), [[-0.078, 0.521 + i * 0.0145], [-0.05, 0.524 + i * 0.0145], [-0.05, 0.529 + i * 0.0145], [-0.078, 0.529 + i * 0.0145]]);
  for (const x of [0.13, 0.27]) box(M.trim, x, 0.562, z(0.08), 0.008, 0.09, 0.03, { two });
  letters(M.fin, "DMC", 0, 0.56, z(0.055), 0.044, 0.05, 0.016, -1, 0.0085, 0.01);
  // amber lamps in the bumper and on its corners
  const zf = z(0.03);
  for (const [w, h, d, m] of [[0.2, 0.05, 0.02, M.trim], [0.186, 0.037, 0.026, M.amber]]) box(m, 0.56, 0.345, zf + 0.005, w, h, d, { b: 0.004, seg: 1, two, ry: -0.09 });
  box(M.trim, 0.916, 0.345, z(0.32), 0.02, 0.05, 0.12, { two, b: 0.004, seg: 1, ry: 0.06 }); box(M.amber, 0.92, 0.345, z(0.32), 0.022, 0.036, 0.105, { two, b: 0.004, seg: 1, ry: 0.06 });
  box(M.black, 0, 0.285, z(0.033), 0.66, 0.07, 0.03); for (let i = 0; i < 4; i++) box(M.trim, 0, 0.26 + i * 0.017, z(0.022), 0.66, 0.005, 0.02);
}
function tail() {
  const h = v.hDep;
  sweep(M.fascia, TAIL, [[-0.26, h], [-0.034, h], [-0.02, h + 0.011], [-0.008, 0.37], [0, 0.41], [0, 0.452], [-0.004, 0.456], [-0.014, 0.457], [-0.014, 0.483], [-0.004, 0.484], [0, 0.488], [-0.003, 0.59], [-0.007, 0.6], [-0.016, 0.606], [-0.12, 0.61]]);
  sweep(M.coil, TAIL.filter((p) => p[1] > 3.79), seq(7, (i) => [-0.012 + 0.013 * sin((i / 6) * PI), 0.47 - 0.01 * cos((i / 6) * PI)]));
  CLIP(TAIL, 0.47, [{ x: 0.4 }, { x: 0.72 }, { x: 0.9, s: 4.08 }, { x: 0.9, s: 3.84 }]);
  letters(M.fascia, "DELOREAN", 0, 0.545, z(L - 0.013), 0.05, 0.062, 0.024, 1, 0.01, 0.008);
  // the lamp panel: a black grid with a lens sunk in each square
  const zt = z(4.155);
  box(M.black, 0, 0.75, zt - 0.03, 1.69, 0.3, 0.03);
  const cx = [0.776, 0.664, 0.552, 0.44], kinds = [[M.tail, M.tail, M.amber, M.white], [M.ruby, M.ruby, M.amber, M.white]];
  for (let i = 0; i <= 4; i++) box(M.trim, 0.832 - i * 0.112, 0.75, zt, 0.017, 0.272, 0.034, { two, b: 0.003, seg: 1 });
  for (let j = 0; j <= 2; j++) box(M.trim, 0.608, 0.622 + j * 0.128, zt, 0.465, 0.017, 0.034, { two, b: 0.003, seg: 1 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const m = kinds[j][i], y = 0.814 - j * 0.128;
    box(m, cx[i], y, zt - 0.008, 0.094, 0.11, 0.022, { two, b: 0.005, seg: 1 });
    for (let k = -2; k <= 2; k++) box(m, cx[i], y + k * 0.02, zt + 0.003, 0.089, 0.011, 0.005, { two, rx: 0.3 });
  }
  box(M.trim, 0, 0.75, zt, 0.74, 0.272, 0.02, { b: 0.006, seg: 1 });
  box(M.fin, 0, 0.745, zt + 0.012, 0.315, 0.162, 0.006, { b: 0.0025, seg: 1 }); box(M.white, 0, 0.745, zt + 0.0145, 0.3, 0.147, 0.006, { b: 0.0025, seg: 1 });
  letters(M.trim, "DMC", 0, 0.74, zt + 0.018, 0.075, 0.05, 0.028, 1, 0.011, 0.004);
  for (const e of [-1, 1]) box(M.white, e * 0.1, 0.843, zt + 0.014, 0.07, 0.018, 0.016, { b: 0.004, seg: 1 });
  box(M.trim, 0, 0.893, zt + 0.002, 1.68, 0.014, 0.03, { b: 0.004, seg: 1 });
  // exhaust under the back bumper
  box(M.steel, 0.1, h + 0.12, z(3.95), 0.9, 0.17, 0.24, { b: 0.06, seg: 2 });
  for (const x of [-0.42, -0.34]) { tube(M.chrome, [[x, h + 0.08, z(3.94)], [x, h - 0.004, z(4.08)], [x, h - 0.01, z(4.225)]], 0.027, { n: 14, seg: 6 }); disc(M.black, x, h - 0.01, z(4.2262), 0.022, 0.002, { n: 14 }); }
}
function fittings() {
  // mirrors, wipers, flush door pulls, side lamps, jacking plates
  const mx = 0.86, my = 0.862;
  bar(M.trim, [mx - 0.05, my - 0.005, z(1.62)], [mx + 0.035, my + 0.03, z(1.6)], 0.05, 0.03, { two, bev: 0.008 });
  both(M.trim, (() => { const g = new T.ExtrudeGeometry(new T.Shape(fillet([[-0.085, -0.052], [0.095, -0.047], [0.082, 0.05], [-0.07, 0.056]], 0.018, 4).map((p) => new T.Vector2(p[0] * 0.82, p[1] * 0.82))), { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.022, bevelSegments: 3 }); return g; })(), mx + 0.095, my + 0.04, z(1.57));
  both(M.chrome, new T.ShapeGeometry(new T.Shape(fillet([[-0.078, -0.046], [0.088, -0.041], [0.076, 0.044], [-0.064, 0.05]], 0.014, 4).map((p) => new T.Vector2(p[0] * 0.82, p[1] * 0.82)))), mx + 0.095, my + 0.04, z(1.57) + 0.0732);
  for (const [x0, u, t, len] of [[0.02, 0.38, 0.13, 0.42], [-0.52, -0.12, 0.13, 0.46]]) {
    const a = [x0, screenBase(x0)[1] + 0.012, screenBase(x0)[2] - 0.02], b = screen(u, t, 0.022);
    disc(M.trim, ...a, 0.018, 0.03, { axis: "y", n: 12 }); bar(M.trim, a, b, 0.014, 0.008, { bev: 0.002 });
    const c = seq(7, (i) => screen(u + (i / 6 - 0.5) * len * 1.25, t - 0.012 + 0.02 * (i / 6), 0.012)); tube(M.black, c, 0.0065, { n: 5, seg: 12 });
  }
  for (const s of [2.42]) { box(M.black, W(s) + 0.006, YM, z(s), 0.018, 0.036, 0.15, { two }); box(M.trim, W(s) + 0.012, YM + 0.006, z(s), 0.01, 0.018, 0.13, { two, b: 0.004, seg: 1 }); }
  box(M.ruby, 0.937, 0.4, z(3.9), 0.016, 0.036, 0.105, { two, b: 0.004, seg: 1, ry: -0.06 });
}

// ================================================================ inside, and underneath
function cabin() {
  const fl = 0.19;
  box(M.cabin, 0, fl, z(2.0), 1.7, 0.03, 1.5);
  sheet(M.cabin, [[[-0.78, 0.2, z(1.24)], [0.78, 0.2, z(1.24)]], [[-0.78, 0.8, z(1.24)], [0.78, 0.8, z(1.24)]]], { from: [0, 0.5, z(0.5)] });
  // dash with its hood, the binnacle, the wheel and the console
  extrude(M.trim, fillet([[z(1.3), 0.56], [z(1.3), 0.815], [z(1.5), 0.83], [z(1.7), 0.8], [z(1.74), 0.74], [z(1.66), 0.56]], 0.03, 3), 1.5, { plane: "zy", at: -0.75, bevel: 0.01 });
  box(M.black, -0.36, 0.845, z(1.63), 0.4, 0.07, 0.2, { b: 0.025, seg: 2 });
  box(M.black, -0.36, 0.81, z(1.735), 0.34, 0.07, 0.01, { rx: -0.2 });
  for (const x of [-0.46, -0.36, -0.26]) ring(M.fin, x, 0.81, z(1.742), 0.024, 0.0025, { n: 16, k: 4 });
  S.steering([-0.36, 0.74, z(1.86)], { rad: 0.175 });
  box(M.trim, 0, 0.42, z(2.0), 0.3, 0.32, 0.95, { b: 0.035, seg: 2 }); box(M.trim, 0, 0.62, z(1.72), 0.3, 0.26, 0.16, { b: 0.03, rx: -0.35, seg: 2 });
  rod(M.fin, [0, 0.57, z(1.94)], [0, 0.68, z(1.92)], 0.008); ball(M.black, 0, 0.69, z(1.92), 0.026, { n: 12 });
  // the time circuits: three rows of figures on the console, and a speed readout on the dash
  box(M.box, 0.0, 0.815, z(1.71), 0.27, 0.17, 0.09, { b: 0.008, seg: 1, rx: -0.3 });
  [[M.tail, 0.05], [M.green, 0], [M.amber, -0.05]].forEach(([m, dy]) => { box(M.black, 0, 0.822 + dy, z(1.764) - dy * -0.3, 0.24, 0.036, 0.006, { rx: -0.3 }); for (let i = 0; i < 9; i++) if (i !== 3 && i !== 5) box(m, -0.1 + i * 0.025, 0.822 + dy, z(1.768) + dy * 0.3, 0.015, 0.02, 0.005, { rx: -0.3 }); });
  box(M.black, -0.12, 0.862, z(1.56), 0.1, 0.05, 0.06, { b: 0.006, seg: 1 });
  // seats, low and leaning back
  for (const x of [-0.38, 0.38]) {
    const sx = (m, y, s, w, h, d, rx, b = 0.045) => box(m, x, y, z(s), w, h, d, { b, rx, seg: 2 });
    sx(M.leather, 0.33, 2.02, 0.4, 0.13, 0.5, 0.14); for (const e of [-1, 1]) box(M.leather, x + e * 0.225, 0.37, z(2.02), 0.08, 0.16, 0.5, { b: 0.035, rx: 0.14, seg: 1 });
    sx(M.leather, 0.6, 2.36, 0.38, 0.52, 0.12, 0.42); for (const e of [-1, 1]) box(M.leather, x + e * 0.21, 0.58, z(2.33), 0.08, 0.46, 0.17, { b: 0.035, rx: 0.42, seg: 1 });
    sx(M.leather, 0.9, 2.5, 0.27, 0.15, 0.09, 0.42, 0.035);
    for (let i = 0; i < 4; i++) box(M.cabin, x, 0.48 + i * 0.085, z(2.265 + i * 0.038), 0.36, 0.006, 0.012, { rx: 0.42 });
  }
  // the bulkhead behind them, and on it the box with the three glowing arms
  box(M.cabin, 0, 0.53, z(2.75), 1.62, 0.66, 0.04); box(M.cabin, 0, 0.95, z(2.77), 1.1, 0.24, 0.04);
  box(M.box, 0, 0.76, z(2.68), 0.24, 0.3, 0.08, { b: 0.01, seg: 1 }); box(M.black, 0, 0.77, z(2.637), 0.18, 0.22, 0.01);
  for (const [x, y] of [[-0.065, 0.075], [0.065, 0.075], [0, -0.085]]) { rod(M.coil, [0, 0.77, z(2.625)], [x, 0.77 + y, z(2.625)], 0.009, { n: 8 }); ball(M.coil, x, 0.77 + y, z(2.625), 0.015, { n: 8 }); }
}
function under() {
  box(M.black, 0, 0.255, z(0.36), 1.5, 0.03, 0.42); box(M.black, 0, 0.27, z(0.93), 1.08, 0.03, 0.8); box(M.black, 0, 0.18, z(2.1), 1.7, 0.03, 1.6); box(M.black, 0, 0.36, z(3.35), 1.08, 0.03, 0.9); box(M.black, 0, h2, z(3.95), 1.72, 0.03, 0.34);
  // the backbone chassis, whose underside is the breakover height, the engine and gearbox behind it
  box(M.steel, 0, v.hBelly + 0.05, z(2.136), 0.44, 0.1, 1.5); box(M.steel, 0, v.hBelly + 0.17, z(3.15), 0.36, 0.26, 0.6, { b: 0.05 }); box(M.steel, 0, 0.42, z(3.7), 0.5, 0.26, 0.45, { b: 0.05 });
  for (const e of [-1, 1]) { bar(M.steel, [e * 0.2, 0.22, z(1.4)], [e * 0.42, 0.29, z(0.62)], 0.07, 0.09, { bev: 0.004 }); bar(M.steel, [e * 0.2, 0.22, z(2.85)], [e * 0.4, 0.36, z(3.9)], 0.07, 0.09, { bev: 0.004 }); }
}
const h2 = v.hDep + 0.035;

// ================================================================ the time machine
function machine() {
  // flux bands along the flanks in clipped alloy channels, two conduits along the sills
  const f = AR[0], q = AR[1], y = 0.452;
  const run = (a, b) => {
    const st = seq(14, (i) => mix(a, b, i / 13)), X = (s, o, yy) => [sideX(s, yy) + o, yy, z(s)];
    panel(M.box, st.map((s) => [[-0.004, y - 0.027], [0.016, y - 0.026], [0.018, y - 0.022], [0.018, y - 0.015], [0.006, y - 0.013], [0.006, y + 0.013], [0.018, y + 0.015], [0.018, y + 0.022], [0.016, y + 0.026], [-0.004, y + 0.027]].map(([o, yy]) => X(s, o, yy))), { edges: "ac", fold: 0.02 });
    tube(M.coil, st.map((s) => X(s, 0.013, y)), 0.0115, { n: 8, seg: 24, two });
  };
  const e1 = f.c - f.R - 0.012, e2 = f.c + f.R + 0.02, e3 = q.c - q.R - 0.02, e4 = q.c + q.R + 0.015;
  run(e2, D0 - 0.006); run(D0 + 0.006, D1 - 0.006); run(D1 + 0.006, e3);
  for (const s of [1.52, 1.93, 2.34, 2.62, 2.8]) { box(M.box, sideX(s, y) + 0.016, y, z(s), 0.024, 0.07, 0.045, { two, b: 0.004, seg: 1 }); for (const d of [-1, 1]) disc(M.steel, sideX(s, y) + 0.029, y + d * 0.024, z(s), 0.005, 0.005, { axis: "x", n: 6, two }); }
  const P = (s, yy, o) => [sideX(s, yy) + o, yy, z(s)];
  for (const [yy, rad] of [[0.262, 0.013], [0.291, 0.0105]]) tube(M.cable, seq(18, (i) => P(mix(e2 + 0.01, e3 - 0.01, i / 17), yy + 0.002 * sin(i * 1.9), rad + 0.004)), rad, { n: 6, seg: 20, two });
  for (const s of [1.38, 1.75, 2.12, 2.5, 2.85]) box(M.box, sideX(s, 0.275) + 0.014, 0.275, z(s), 0.03, 0.07, 0.022, { two, b: 0.004, seg: 1 });
  // hoses from the machinery over the wing and down behind the back wheel
  for (let i = 0; i < 3; i++) { const s = 3.86 + i * 0.042, rad = i === 1 ? 0.016 : 0.012; tube(i === 2 ? M.steel : M.cable, [[0.5, 0.99, z(3.75 + i * 0.03)], [0.66, 0.985, z(3.82 + i * 0.03)], [0.8, 0.945, z(s)], [0.872, 0.915 + rad, z(s)], [sideX(s, 0.86) + rad + 0.004, 0.87, z(s)], P(s, 0.74, rad + 0.002), P(s, 0.62, rad + 0.003), [W(s) + 0.018 + rad, 0.55, z(s)], [W(s) + 0.012 + rad * 0.5, 0.51, z(s)]], rad, { n: 7, seg: 26, two }); }
  for (const yy of [0.8, 0.63]) box(M.box, sideX(3.902, yy) + 0.017, yy, z(3.902), 0.038, 0.024, 0.135, { two, b: 0.005, seg: 1 });

  // louvres between the sails
  const lx = (s) => G(s, rail(s))[0] - 0.066;
  for (let i = 0; i < 8; i++) { const s = 2.925 + i * 0.07, yy = rail(s) - 0.012, w = 2 * lx(s); const g = new T.BoxGeometry(w, 0.007, 0.072); g.rotateX(0.17 - 0.12); put(M.trim, g, 0, yy, z(s)); box(M.trim, 0, yy - 0.014, z(s + 0.032), w, 0.026, 0.006, { rx: 0.2 }); }
  for (const x of [0, 0.3]) bar(M.trim, [x, rail(2.9) + 0.0, z(2.9)], [x, rail(3.45) - 0.004, z(3.45)], 0.022, 0.016, { two: x > 0, bev: 0.002 });
  // a coil on a steel core along each sail
  for (const e of [-1, 1]) {
    const a = new T.Vector3(e * 0.47, rail(2.95) + 0.036, z(2.95)), b = new T.Vector3(e * 0.555, rail(3.5) + 0.05, z(3.5)), d = b.clone().sub(a), len = d.length(), turn = 17, n = turn * 7;
    rod(M.steel, a.toArray(), b.toArray(), 0.015, { n: 8 });
    d.normalize(); const u = new T.Vector3(0, 1, 0).cross(d).normalize(), w = d.clone().cross(u);
    tube(M.brass, seq(n + 1, (i) => { const t = i / n, q2 = t * turn * 2 * PI; return a.clone().addScaledVector(d, len * mix(0.1, 0.9, t)).addScaledVector(u, 0.024 * cos(q2)).addScaledVector(w, 0.024 * sin(q2)).toArray(); }), 0.0055, { n: 4, seg: n });
    for (const t of [0.04, 0.96]) { const p = a.clone().addScaledVector(d, len * t); box(M.box, p.x, p.y - 0.012, p.z, 0.06, 0.066, 0.045, { b: 0.006, seg: 1 }); }
  }
  // the deck: a plate with stepped housings
  const D = 0.918;
  box(M.trim, 0, D + 0.012, z(3.82), 1.3, 0.05, 0.62, { b: 0.012, seg: 1 });
  box(M.box, 0, D + 0.055, z(3.86), 1.1, 0.05, 0.46, { b: 0.008, seg: 1 });
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) disc(M.steel, e * 0.525, D + 0.083, z(3.67 + i * 0.063), 0.007, 0.008, { axis: "y", n: 6 });
  // the two vents: ducts that rise, lean back and open to the rear, ribbed, with a grid in the mouth
  const YV = D + 0.075;
  for (const e of [-1, 1]) {
    const x0 = e * 0.335, w = 0.37, side = (k = 0) => fillet([[z(3.63) - k, YV - 0.01], [z(3.71) - k, YV + 0.13 + k], [z(3.95), YV + 0.245 + k], [z(4.185) + k * 0.3, YV + 0.215 + k], [z(4.235), YV + 0.035], [z(4.05), YV - 0.01]], 0.02, 2);
    extrude(M.trim, side(), w, { plane: "zy", at: x0 - w / 2, bevel: 0.01 });
    for (const t of [-0.5, -0.25, 0, 0.25, 0.5]) extrude(M.box, side(0.011), 0.012, { plane: "zy", at: x0 + t * (w - 0.012) - 0.006, bevel: 0.002, bs: 1 });
    // the mouth lies along the slope from (4.185, top) to (4.235, foot)
    const a = [z(4.187), YV + 0.21], b = [z(4.236), YV + 0.045], tilt = Math.atan2(b[0] - a[0], a[1] - b[1]), m = (t, d = 0) => [mix(a[1], b[1], t) + sin(tilt) * d, mix(a[0], b[0], t) + cos(tilt) * d];
    const slab = (mm, t, h, ww, d, th, dx = 0) => { const [yy, zz] = m(t, d); box(mm, x0 + dx, yy, zz, ww, h, th, { rx: -tilt }); };
    slab(M.black, 0.5, 0.16, w - 0.05, 0.001, 0.006);
    for (const t of [0, 1]) slab(M.fin, t, 0.012, w - 0.02, 0.006, 0.016); for (const dx of [-1, 1]) slab(M.fin, 0.5, 0.172, 0.012, 0.006, 0.016, dx * (w / 2 - 0.016));
    for (let i = 1; i < 8; i++) slab(M.box, i / 8, 0.0045, w - 0.04, 0.006, 0.013); for (let i = 1; i < 6; i++) slab(M.box, 0.5, 0.165, 0.0045, 0.005, 0.01, (i / 6 - 0.5) * (w - 0.04));
    // stays, pipes and a finned cooler beside each
    rod(M.fin, [x0 + e * 0.205, YV - 0.01, z(3.72)], [x0 + e * 0.205, YV + 0.17, z(4.02)], 0.009, { n: 8 }); disc(M.brass, x0 + e * 0.205, YV + 0.17, z(4.02), 0.017, 0.024, { axis: "x", n: 10 });
    for (let i = 0; i < 7; i++) box(M.fin, e * 0.6, D + 0.075, z(3.56 + i * 0.022), 0.085, 0.08, 0.007); box(M.steel, e * 0.6, D + 0.05, z(3.626), 0.06, 0.05, 0.17);
    tube(M.steel, [[e * 0.56, D + 0.09, z(3.7)], [e * 0.56, D + 0.12, z(3.76)], [e * 0.53, D + 0.14, z(3.84)], [e * 0.5, D + 0.12, z(3.93)]], 0.012, { n: 7, seg: 14 });
    tube(M.wire, [[e * 0.12, D + 0.1, z(3.6)], [e * 0.25, D + 0.13, z(3.56)], [e * 0.42, D + 0.1, z(3.57)], [e * 0.56, D + 0.1, z(3.6)]], 0.006, { n: 5, seg: 18 });
    tube(M.brass, [[e * 0.13, D + 0.09, z(3.66)], [e * 0.2, D + 0.16, z(3.6)], [e * 0.33, D + 0.15, z(3.6)], [e * 0.36, D + 0.1, z(3.66)]], 0.008, { n: 6, seg: 18 });
  }
  // the squat drum in front, with a ring of bolts
  disc(M.steel, 0, D + 0.07, z(3.585), 0.095, 0.09, { axis: "y", n: 28 }); disc(M.fin, 0, D + 0.12, z(3.585), 0.08, 0.014, { axis: "y", n: 28 }); for (let i = 0; i < 8; i++) disc(M.trim, 0.062 * cos((i * PI) / 4), D + 0.13, z(3.585) + 0.062 * sin((i * PI) / 4), 0.007, 0.01, { axis: "y", n: 6 }); disc(M.coil, 0, D + 0.13, z(3.585), 0.032, 0.012, { axis: "y", n: 18 });
  // the white reactor between the vents: collar, barrel, bands, hinged cap
  const R0 = z(3.9), up = (m, y0, pts, n = 32) => lathe(m, pts.map(([a, b]) => [a, y0 + b]), { axis: "y", z: R0, n });
  up(M.steel, YV, [[0.0, -0.01], [0.115, -0.01], [0.115, 0.02], [0.095, 0.045], [0.0, 0.045]]);
  up(M.white, YV + 0.04, [[0, 0], [0.074, 0], [0.078, 0.01], [0.078, 0.135], [0.074, 0.145], [0, 0.145]]);
  up(M.trim, YV + 0.075, [[0.07, 0], [0.0815, 0.002], [0.0815, 0.02], [0.07, 0.022]]);
  up(M.fin, YV + 0.183, [[0, 0], [0.084, 0], [0.087, 0.004], [0.087, 0.016], [0.082, 0.02], [0, 0.02]]);
  up(M.white, YV + 0.203, [[0, 0], [0.076, 0], [0.076, 0.03], [0.062, 0.062], [0.045, 0.073], [0, 0.076]]);
  up(M.trim, YV + 0.275, [[0, 0], [0.032, 0], [0.03, 0.016], [0, 0.019]], 20);
  for (const e of [-1, 1]) { box(M.trim, e * 0.09, YV + 0.19, R0, 0.02, 0.05, 0.03, { b: 0.004, seg: 1 }); rod(M.fin, [e * 0.095, YV + 0.02, R0 - 0.05], [e * 0.09, YV + 0.185, R0 - 0.02], 0.006, { n: 6 }); }
  box(M.trim, 0, YV + 0.1, R0 + 0.079, 0.07, 0.035, 0.006, { b: 0.002, seg: 1 });
}

// ================================================================ wheels: the cast turbine
const turbine = ({ R, h, inR, put: p, lathe: lt }) => {
  const x = h * 0.62, hub = inR * 0.53, N = 32;
  lt(M.black, [[0, x - 0.034], [inR, x - 0.034]], { n: 40 });
  lt(M.fin, [[inR * 0.925, x - 0.006], [inR * 0.94, x + 0.004], [inR + 0.002, x + 0.002]], { n: 56 });
  for (let i = 0; i < N; i++) {
    const g = new T.BoxGeometry(0.036, inR * 0.44, inR * 0.074), q = g.attributes.position;
    for (let k = 0; k < q.count; k++) { const out = q.getY(k) > 0; if (!out) q.setZ(k, q.getZ(k) * 0.62); if (q.getX(k) > 0) q.setX(k, q.getX(k) - (out ? 0.004 : -0.004)); }
    g.computeVertexNormals();
    p(M.fin, g.translate(x - 0.018, inR * 0.73, 0).rotateX((i * 2 * PI) / N));
  }
  lt(M.rim, [[0, x + 0.018], [hub * 0.45, x + 0.018], [hub * 0.8, x + 0.014], [hub * 0.94, x + 0.009], [hub, x + 0.001], [hub, x - 0.03]], { n: 48 });
  lt(M.trim, [[0, x + 0.027], [hub * 0.36, x + 0.026], [hub * 0.41, x + 0.022], [hub * 0.42, x + 0.014]], { n: 28 });
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (PI / 2); p(M.black, new T.CylinderGeometry(0.0145, 0.0145, 0.004, 14).rotateZ(-PI / 2).translate(x + 0.0165, hub * 0.66, 0).rotateX(a)); p(M.fin, new T.CylinderGeometry(0.008, 0.009, 0.012, 6).rotateZ(-PI / 2).translate(x + 0.018, hub * 0.66, 0).rotateX(a)); }
};

skin(); glass(); nose(); tail(); fittings(); cabin(); under(); machine();
const body = flush(node("Body"));
const wheel = { tread: "road", face: turbine, lip: 0.045, rimMat: M.fin };
await S.save(body, {
  front: { ...wheel, tw: 0.2, rimR: 0.6 },
  rear: { ...wheel, tw: 0.235, rimR: 0.575 },
  // the steel's grain runs the length of the car: u along it, v round the body
  after: (root) => root.traverse((o) => {
    if (!o.isMesh || o.material !== M.paint) return;
    const p = o.geometry.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getZ(i) / 0.9; uv[2 * i + 1] = (p.getY(i) + abs(p.getX(i))) / 0.16; }
    o.geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  }),
});
