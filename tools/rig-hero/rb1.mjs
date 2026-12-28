// node tools/rig-hero/rb1.mjs : builds client/games/rig-hero/models/red-bull-rb1.glb.
// Red Bull RB1, the 2005 car and the team's only V10, drawn shell by shell on the detail kit: a high needle nose over the
// front wing, the narrow tub with the driver's helmet in the open cockpit, the airbox and the falling engine cover, undercut
// sidepods drawn in to a coke-bottle tail, bargeboards, wishbones in the open, a tall narrow rear wing. Dark blue with a
// yellow nose and red and silver flashes. Overall sizes are the car's; the shapes between them are drawn by eye.
import * as T from "three";
import { studio, mix, clamp, smooth, seq, curve, circle, fillet, PI } from "./detail.mjs";
import { panels, thrifty, grow } from "./panels.mjs";
import { loft, dense, airfoil, plane, write } from "./coupe.mjs";
const { sin, cos, abs, max, min, sign, hypot } = Math;
const S = studio("red-bull-rb1", { mats: (mat) => ({
  yellow: mat("Yellow", 0xf5b90a, 0.1, 0.32, { clearcoat: 1, clearcoatRoughness: 0.08 }), red: mat("Red", 0xd0122c, 0.1, 0.32, { clearcoat: 1, clearcoatRoughness: 0.08 }), silver: mat("Silver", 0xb4b9c0, 0.75, 0.3, { clearcoat: 0.8 }),
  carbon: mat("Carbon", 0x1a1b1e, 0.2, 0.5, { clearcoat: 0.15, clearcoatRoughness: 0.35 }), helmet: mat("Helmet", 0x1c2f6e, 0.2, 0.2, { clearcoat: 1, clearcoatRoughness: 0.05 }), visor: mat("Visor", 0x14181c, 0.6, 0.08, { clearcoat: 1 }), rim: mat("Rim", 0x3c3e42, 0.8, 0.32),
}) });
const { M, v, F, L, A, D, r } = S, P = panels(S), { panel, band } = P, zs = (s) => F + s, aF = A - F, aR = D - F, both = [-1, 1], UP = [0, 1, 0], HX = abs(v.wheels[0].lx); thrifty(S);
Object.assign(M.paint, { metalness: 0.25, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 });
const sp = (x, e) => sign(x) * abs(x) ** e, fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);

// ---------------------------------------------------------------- a closed shell: bottom, top, half width, how high it is widest, how square it is
const shell = ({ yb, yt, w, m = () => 0.5, nt = () => 2.4, nb = () => 2.6, x = 0 }) => (s, a) => { const c = cos(a), q = sin(a), b = yb(s), t = yt(s), h = mix(b, t, m(s)), n = q > 0 ? nt(s) : nb(s); return [x + w(s) * sp(c, 2 / n), h + (q > 0 ? t - h : h - b) * sp(q, 2 / n), zs(s)]; };
// (its v is an angle: 0 at the side, 90 degrees on top, on round to the other side)
const H = PI / 2, rim = (a, b, n) => seq(n + 1, (i) => mix(a, b, i / n));
const tubW = curve([[0.004, 0.004], [0.015, 0.03], [0.04, 0.052], [0.09, 0.072], [0.2, 0.092], [0.45, 0.122], [aF, 0.18], [1.5, 0.245], [1.85, 0.285], [2.2, 0.305], [2.6, 0.31]]);
const tubT = curve([[0.004, 0.262], [0.015, 0.282], [0.04, 0.3], [0.09, 0.318], [0.2, 0.342], [0.45, 0.388], [aF, 0.468], [1.5, 0.548], [1.85, 0.59], [2.1, 0.622], [2.35, 0.655], [2.6, 0.66]]);
const tubB = curve([[0.004, 0.258], [0.015, 0.238], [0.04, 0.226], [0.09, 0.219], [0.2, 0.216], [0.45, 0.225], [aF, 0.225], [1.4, 0.18], [1.8, 0.115], [2.6, 0.1]]);
const tub = shell({ yb: tubB, yt: tubT, w: tubW, nt: curve([[0, 2], [0.4, 2.5], [1.2, 3.1], [2.6, 3.2]]), nb: curve([[0, 2], [0.4, 2.6], [1.2, 3.2], [2.6, 3.6]]), m: () => 0.52 });
const out = (y) => (p) => [p[0], p[1] - y, 0], wrap = { two: false, gu: 0.09, gv: PI / 13, r: 0.0015, th: 0.012, step: 0.12 }, full = (s0, s1) => [[s0, -H], [s1, -H], [s1, 3 * H], [s0, 3 * H]];
const skin = (m, f, s0, s1, y, o = {}) => panel(m, full(s0, s1), f, { ...wrap, out: (p) => [p[0], p[1] - (typeof y === "function" ? y(p[2] - F) : y), 0], ...o });
const mid = (s) => mix(tubB(s), tubT(s), 0.52);
skin(M.yellow, tub, 0.004, 0.235, mid, { gu: [0.01, 0.015, 0.025, 0.04, 0.06, 0.09, 0.13, 0.18] }); S.ball(M.yellow, 0, 0.26, zs(0.012), 0.012, { n: 10 });
skin(M.silver, tub, 0.238, 0.262, mid); skin(M.paint, tub, 0.265, 0.80, mid); skin(M.paint, tub, 0.804, 1.52, mid);
// the cockpit's opening: a long rounded one, its rim padded
const open = fillet([[1.8, H - 0.62], [2.34, H - 0.62], [2.36, H + 0.62], [1.8, H + 0.62], [1.72, H]], 0.06, 4);
panel(M.paint, full(1.524, 2.44), tub, { ...wrap, holes: [open], out: (p) => [p[0], p[1] - mid(p[2] - F), 0], gu: 0.07, gv: PI / 18 }); band(M.cabin, open, tub, 0.02, 0.012, { two: false, out: UP, lift: 0.006, th: 0.05, r: 0.005, gu: 0.09, gv: 0.12 });
// silver lines running back along the edge of the nose
for (const k of both) panel(M.silver, dense([[0.3, H + k * 0.98], [1.7, H + k * 0.86], [1.7, H + k * 0.79], [0.3, H + k * 0.8]], 0.1), tub, { two: false, out: UP, lift: 0.001, th: 0, r: 0 });
// ---------------------------------------------------------------- inside it: seat, wheel, the driver's helmet and shoulders, the collar
{
  const w = (s) => tubW(s) - 0.03; S.sheet(M.cabin, seq(7, (i) => { const s = mix(1.7, 2.42, i / 6); return seq(9, (k) => { const a = PI + (k * PI) / 8; return [w(s) * 0.98 * cos(a), 0.56 + 0.36 * sin(a), zs(s)]; }); }), { two: true, from: [0, 0.9, zs(2.05)] });
  for (const s of [1.7, 2.42]) S.box(M.cabin, 0, 0.38, zs(s), 2 * w(s), 0.44, 0.01);
  S.steering([0, 0.535, zs(1.86)], { rad: 0.1, m: M.black, spokes: 2, tilt: 0.3 }); S.box(M.carbon, 0, 0.535, zs(1.866), 0.15, 0.07, 0.02, { b: 0.006, rx: -0.3 });
  const y = 0.7, s = 2.13; S.ball(M.cabin, 0, 0.49, zs(2.2), 0.19, { sy: 0.55, sz: 0.62, n: 18 }); for (const sx of both) S.ball(M.paint, sx * 0.15, 0.49, zs(2.16), 0.09, { sy: 0.7, n: 12 });
  const cap = (m, th0, th1, ph0, ph1, k = 1, nu = 14, nv = 7) => S.sheet(m, seq(nu + 1, (i) => seq(nv + 1, (j) => { const a = mix(th0, th1, i / nu), b = mix(ph0, ph1, j / nv), R = 0.128 * k, bulge = 1 + 0.12 * smooth(0.1, -0.9, sin(b)) * max(0, cos(a)); return [R * 0.92 * sin(a) * cos(b), y + R * 1.02 * sin(b), zs(s) - R * 1.1 * cos(a) * cos(b) * bulge]; })), { from: [0, y, zs(s)] });
  cap(M.helmet, -PI, PI, -1.0, H, 1, 28, 12); cap(M.visor, -1.25, 1.25, -0.12, 0.34, 1.012); cap(M.silver, -1.3, 1.3, 0.34, 0.4, 1.016, 14, 1); cap(M.yellow, -PI, PI, 0.72, 0.86, 1.006, 28, 1); cap(M.red, -PI, PI, 0.88, 0.96, 1.006, 28, 1); cap(M.silver, -1.2, 1.2, -0.62, -0.5, 1.008, 14, 1);
  // the padded collar round the back of the helmet
  const cl = seq(17, (i) => { const a = mix(-0.35, PI + 0.35, i / 16); return [0.2 * cos(a), 0, 0.17 * sin(a)]; }); S.tube(M.cabin, cl.map(([x, , z]) => [x, 0.665 + 0.02 * max(0, z / 0.17), zs(2.17) + z]), 0.036, { n: 8 });
}
// the low clear deflector ahead of him, and the mirrors on their stalks
S.sheet(M.glass, seq(11, (i) => { const a = mix(-1, 1, i / 10), z = zs(1.68 + 0.13 * a * a), x = a * 0.2, y = tub(1.68 + 0.13 * a * a, H - a * 0.62)[1]; return [[x, y - 0.004, z], [x * 1.02, y + 0.05 - 0.012 * a * a, z + 0.035]]; }), { two: true, from: [0, 0.5, zs(2)] });
for (const sx of both) { S.bar(M.carbon, [sx * 0.24, 0.575, zs(1.7)], [sx * 0.42, 0.65, zs(1.7)], 0.03, 0.007, { bev: 0, up: UP }); S.box(M.paint, sx * 0.475, 0.665, zs(1.69), 0.14, 0.06, 0.055, { b: 0.02, seg: 3 }); S.box(M.chrome, sx * 0.475, 0.665, zs(1.719), 0.115, 0.042, 0.003); }
// ---------------------------------------------------------------- engine cover: a spine falling from the airbox to the gearbox
const covT = curve([[2.44, 0.785], [2.65, 0.835], [2.8, 0.852], [3.0, 0.8], [3.4, 0.63], [3.8, 0.48], [4.2, 0.37]]), covW = curve([[2.44, 0.31], [2.8, 0.3], [3.2, 0.25], [3.6, 0.17], [4.0, 0.12], [4.2, 0.105]]), covB = curve([[2.44, 0.1], [3.2, 0.1], [3.7, 0.15], [4.2, 0.22]]);
const cover = shell({ yb: covB, yt: covT, w: covW, m: curve([[2.44, 0.45], [3.0, 0.42], [3.8, 0.45], [4.2, 0.5]]), nt: curve([[2.44, 0.92], [2.8, 0.98], [3.2, 1.25], [3.8, 1.8], [4.2, 2.2]]) });
const cy = (s) => mix(covB(s), covT(s), 0.42); skin(M.paint, cover, 2.446, 4.16, cy, { gv: PI / 18, gu: 0.08 });
for (const k of both) panel(M.red, dense([[2.72, H + k * 0.5], [3.1, H + k * 0.42], [3.72, H + k * 0.55], [3.95, H + k * 0.95], [3.5, H + k * 1.08], [3.05, H + k * 1.0]], 0.08), cover, { two: false, out: (p) => [p[0], p[1] - cy(p[2] - F), 0], lift: 0.0015, th: 0, r: 0, gu: 0.08, gv: PI / 18 });
// the airbox: its mouth over the helmet, fading into the spine
{
  const bx = curve([[2.4, 0.1], [2.5, 0.104], [2.7, 0.092], [3.0, 0.055], [3.2, 0.02]]), t = curve([[2.4, 0.965], [2.52, 0.985], [2.7, 0.965], [3.0, 0.83], [3.2, 0.725]]), b = curve([[2.4, 0.775], [2.7, 0.77], [3.0, 0.72], [3.2, 0.68]]), air = shell({ yb: b, yt: t, w: bx, nt: () => 2.3, nb: () => 1.5, m: () => 0.55 }), ac = (s) => mix(b(s), t(s), 0.55);
  skin(M.paint, air, 2.4, 3.2, ac, { gu: 0.07, th: 0.014, r: 0.006, rs: 3 }); S.sheet(M.black, [2.405, 2.52, 2.62].map((s, i) => seq(21, (k) => { const p = air(s, (k / 20) * 2 * PI), q = 0.9 - 0.2 * i; return [p[0] * q, ac(s) + (p[1] - ac(s)) * q, p[2]]; })), { two: true, inside: true, from: [0, 0.87, zs(2.5)] }); S.disc(M.black, 0, 0.87, zs(2.6), 0.09, 0.01, { n: 18 });
  S.extrude(M.paint, fillet([[zs(2.3), 0.63], [zs(2.52), 0.63], [zs(2.55), 0.775], [zs(2.43), 0.775]], 0.02, 3), 0.17, { plane: "zy", at: -0.085, bevel: 0.01 }); // the roll hoop's foot
  S.bar(M.carbon, [0, 0.975, zs(2.56)], [0, 1.0, zs(2.56)], 0.02, 0.02); S.box(M.yellow, 0, 1.012, zs(2.56), 0.03, 0.028, 0.11, { b: 0.01, seg: 2 }); S.ball(M.day, 0, 1.012, zs(2.502), 0.009, { n: 8 }); // the camera pod on top
  for (const sx of both) { const sec = airfoil(0.16, 0.1, 0.05, 8), g = seq(5, (i) => { const x = mix(0.05, 0.24, i / 4); return [...sec, sec[0]].map(([a, c]) => [sx * x, 0.9 + 0.045 * (i / 4) ** 2 + c + a * 0.12, zs(2.72 + a + 0.05 * (i / 4))]); }); S.sheet(M.paint, g, { two: true, from: [sx * 0.14, 0.915, zs(2.8)] }); }
}
// ---------------------------------------------------------------- sidepods
const px = curve([[1.95, 0.69], [2.3, 0.705], [2.7, 0.68], [3.1, 0.58], [3.45, 0.42], [3.8, 0.28], [4.05, 0.21]]), pt = curve([[1.95, 0.505], [2.4, 0.515], [2.8, 0.49], [3.2, 0.425], [3.6, 0.35], [4.05, 0.29]]);
const inX = curve([[1.95, 0.265], [2.4, 0.285], [2.6, 0.22], [3.0, 0.08], [4.1, 0.08]]), pod = loft({ zs, lens: [0.16, 0.2, 0.12, 0.08, 0.3], points: (s) => { const x = px(s), t = pt(s), u = 0.17 * smooth(3.3, 2.0, s); return [[x - u, 0.1], [x - u * 0.55, 0.2], [x, mix(0.1, t, 0.66)], [x - 0.012, t - 0.05], [x - 0.055, t - 0.008], [inX(s), t + 0.02]]; } });
const po = { out: [1, 0.7, 0], gu: 0.085, gv: 0.05, r: 0.002, th: 0.014 }, PE = pod.END, xi = 0.31;
const chim = [[2.98, pod.at[4] + 0.04], [3.16, pod.at[4] + 0.05], [3.14, pod.at[4] + 0.15], [3.0, pod.at[4] + 0.15]];
panel(M.paint, dense([[1.96, 0], [4.02, 0], [4.02, PE], [1.96, PE]], 0.12), pod.surf, { ...po, holes: [fillet(chim, 0.03, 4)] });
panel(M.red, dense([[2.02, 0.375], [2.5, 0.37], [3.1, 0.33], [3.55, 0.27], [3.55, 0.255], [3.1, 0.3], [2.5, 0.335], [2.02, 0.345]], 0.08), pod.surf, { ...po, lift: 0.0015, th: 0, r: 0 });
panel(M.silver, dense([[2.02, 0.333], [2.5, 0.323], [3.1, 0.288], [3.1, 0.28], [2.5, 0.313], [2.02, 0.323]], 0.08), pod.surf, { ...po, lift: 0.0015, th: 0, r: 0 });
for (const sx of both) write(P, M.silver, "RB1", (k) => { const s = 2.52 - sx * k, p = pod.surf(s, 0.2), q = pod.surf(s, 0.23); return { p: [sx * (p[0] + 0.002), p[1], p[2]], right: [0, 0, -sx], up: [sx * (q[0] - p[0]), q[1] - p[1], 0] }; }, { size: 0.15, gapX: 0.012, depth: 0.003 });
for (const sx of both) {
  // its mouth: a rounded lip, the duct behind it and the radiator's face
  const ring = [...seq(13, (i) => pod.surf(1.96, pod.V(1.96, 0.13, 4) + (i / 12) * (pod.Vx(1.96, xi + 0.03, 3) - pod.V(1.96, 0.13, 4)))), [xi, 0.49, 0], [xi, 0.4, 0], [xi, 0.25, 0], [xi, 0.14, 0], [xi + 0.05, 0.125, 0]].map((p) => [p[0], p[1]]), cx = 0.5, my = 0.32, at = (k, s) => [...ring, ring[0]].map(([x, y]) => [sx * (cx + (x - cx) * k), my + (y - my) * k, zs(s)]);
  S.sheet(M.paint, [at(1, 1.96), at(0.992, 1.948), at(0.965, 1.942), at(0.94, 1.95), at(0.93, 1.975)], { two: false, from: [sx * cx, my, zs(2.3)] }); S.sheet(M.black, [at(0.93, 1.97), at(0.6, 2.2)], { two: false, inside: true, from: [sx * cx, my, zs(2.05)] }); S.box(M.trim, sx * cx, my, zs(2.2), 0.23, 0.23, 0.01, { two: false }); for (let i = 0; i < 9; i++) S.box(M.steel, sx * (0.4 + i * 0.025), my, zs(2.192), 0.004, 0.21, 0.006, { two: false });
}
// chimney and the flick ahead of the rear tyre
S.sheet(M.black, seq(5, (i) => seq(5, (j) => { const p = pod.surf(mix(2.97, 3.17, i / 4), mix(pod.at[4] + 0.03, pod.at[4] + 0.16, j / 4)); return [p[0] * 0.97, p[1] - 0.055, p[2]]; })), { two: true, from: [0.4, 0, zs(3.1)] });
{ const q = fillet(chim, 0.03, 4).map(([s, w]) => pod.surf(s, w)); S.sheet(M.paint, [0, 0.05, 0.1].map((h) => [...q, q[0]].map((p) => [p[0] + h * 0.15, p[1] + h - 0.004, p[2] + h * 0.5])), { two: true, from: [0.42, 0.45, zs(3.08)] }); S.sheet(M.black, [0.1, 0.02].map((h) => [...q, q[0]].map((p) => [p[0] + h * 0.15, p[1] + h - 0.005, p[2] + h * 0.5])), { two: true, inside: true, from: [0.42, 0.5, zs(3.1)] }); }
S.sheet(M.paint, seq(9, (i) => { const t = i / 8, s = mix(2.98, 3.56, t), p = pod.surf(min(s, 3.3), pod.at[3]), y = p[1] + 0.02 + 0.17 * t * t; return [[p[0] - 0.05, y - 0.01, zs(s)], [0.7, y + 0.01, zs(s)]]; }), { two: true, from: [0.6, 0, zs(3.2)] }); S.sheet(M.carbon, seq(9, (i) => { const t = i / 8, s = mix(2.98, 3.56, t), p = pod.surf(min(s, 3.3), pod.at[3]), y = p[1] + 0.012 + 0.17 * t * t; return [[p[0] - 0.05, y - 0.01, zs(s)], [0.7, y + 0.01, zs(s)]]; }), { two: true, from: [0.6, 2, zs(3.2)] });
for (const sx of both) S.extrude(M.paint, fillet([[zs(2.95), 0.1], [zs(3.5), 0.1], [zs(3.6), 0.3], [zs(3.6), 0.62], [zs(3.45), 0.62], [zs(3.2), 0.46], [zs(3.0), 0.3]], 0.03, 3), 0.008, { plane: "zy", at: sx * 0.704 - 0.004, bevel: 0.002 });
// ---------------------------------------------------------------- the floor, its plank, bargeboards
{
  const half = [[1.42, 0.14], [1.78, 0.2], [1.92, 0.52], [2.05, 0.69], [3.5, 0.69], [3.62, 0.6], [3.72, 0.4], [4.2, 0.4]]; S.extrude(M.carbon, [...half.map(([s, x]) => [x, zs(s)]), ...half.slice().reverse().map(([s, x]) => [-x, zs(s)])], 0.014, { plane: "xz", at: v.hBelly + 0.012, bevel: 0.002 });
  S.box(M.trim, 0, v.hBelly + 0.007, zs(2.72), 0.34, 0.014, 2.5);
  for (const sx of both) {
    const board = (list, m = M.carbon) => { S.sheet(m, list.map(([s, x, y0, y1, lean = 0]) => seq(5, (k) => [sx * (x + lean * (k / 4) ** 2), mix(y0, y1, k / 4), zs(s)])), { two: false, from: [0, 0.2, zs(1.6)] }); S.sheet(m, list.map(([s, x, y0, y1, lean = 0]) => seq(5, (k) => [sx * (x + 0.006 + lean * (k / 4) ** 2), mix(y0, y1, k / 4), zs(s)])), { two: false, from: [sx * 2, 0.2, zs(1.6)] }); };
    board([[1.36, 0.27, 0.14, 0.34, 0.02], [1.5, 0.31, 0.11, 0.4, 0.03], [1.65, 0.38, 0.1, 0.42, 0.04], [1.8, 0.48, 0.1, 0.38, 0.05], [1.92, 0.6, 0.1, 0.3, 0.05]], M.paint); board([[1.66, 0.52, 0.1, 0.24, 0.01], [1.8, 0.62, 0.1, 0.27, 0.02], [1.98, 0.71, 0.1, 0.24, 0.02]]);
    S.bar(M.carbon, [sx * 0.2, 0.2, zs(1.55)], [sx * 0.35, 0.22, zs(1.6)], 0.05, 0.008, { bev: 0, up: UP });
  }
}
// ---------------------------------------------------------------- front wing: hung from the nose, two elements, end plates
{
  const spoon = (x) => [0.03 * (abs(x) / 0.7) ** 2, -0.03 * smooth(0.42, 0.18, abs(x))], y = 0.178;
  plane(S, M.paint, zs, 0.69, 0.03, y, airfoil(0.25, 0.09, 0.07), 0.06, spoon, 24);
  for (const sx of both) { const sec = airfoil(0.17, 0.1, 0.07, 9), g = seq(13, (i) => { const x = mix(0.17, 0.688, i / 12), t = mix(0.3, 0.52, smooth(0.17, 0.5, x)), k = mix(0.75, 1, smooth(0.17, 0.4, x)); return [...sec, sec[0]].map(([a, b]) => [sx * x, y + 0.03 + spoon(x)[1] + k * (a * sin(t) + b * cos(t)), zs(0.245 + 0.03 * (x / 0.7) ** 2 + k * (a * cos(t) - b * sin(t)))]); }); S.sheet(M.silver, g, { two: false, from: [sx * 0.43, y + 0.045, zs(0.33)] });
    S.extrude(M.paint, fillet([[zs(-0.0), 0.135], [zs(0.44), 0.125], [zs(0.47), 0.2], [zs(0.45), 0.33], [zs(0.27), 0.335], [zs(0.06), 0.235]], 0.03, 4), 0.01, { plane: "zy", at: sx * 0.695 - 0.005, bevel: 0.002 }); S.extrude(M.red, fillet([[zs(0.13), 0.19], [zs(0.41), 0.19], [zs(0.4), 0.29], [zs(0.28), 0.29]], 0.015, 3), 0.0125, { plane: "zy", at: sx * 0.6955 - 0.00625, bevel: 0 }); S.box(M.carbon, sx * 0.72, 0.13, zs(0.24), 0.05, 0.006, 0.42);
    // its pylon, foot at the height the game drives the nose at
    S.extrude(M.paint, fillet([[zs(0.09), 0.16], [zs(0.24), 0.16], [zs(0.27), 0.245], [zs(0.13), 0.245]], 0.01, 3), 0.01, { plane: "zy", at: sx * 0.062 - 0.005, bevel: 0.002 }); S.box(M.carbon, sx * 0.15, v.hApp + 0.012, zs(0.09), 0.02, 0.024, 0.12); }
}
// ---------------------------------------------------------------- gearbox, crash structure and light, diffuser, exhausts, rear wing
{
  const gb = shell({ yb: curve([[3.7, 0.15], [4.2, 0.215], [4.58, 0.26]]), yt: curve([[3.7, 0.42], [4.2, 0.355], [4.58, 0.335]]), w: curve([[3.7, 0.15], [4.2, 0.092], [4.58, 0.055]]), nt: () => 3, nb: () => 3 }); skin(M.carbon, gb, 3.7, 4.575, 0.29); S.box(M.carbon, 0, 0.298, zs(4.572), 0.1, 0.07, 0.01); S.box(M.tail, 0, 0.298, zs(4.583), 0.07, 0.1, 0.022, { b: 0.006, two: false }); for (let i = 0; i < 4; i++) S.box(M.ruby, 0, 0.262 + i * 0.024, zs(4.595), 0.064, 0.003, 0.002);
  const roof = (s) => mix(0.1, 0.27, smooth(3.85, 4.75, s)); S.sheet(M.carbon, seq(9, (i) => { const s = mix(3.8, 4.4, i / 8); return [[-0.5, roof(s), zs(s)], [0, roof(s) + 0.02, zs(s)], [0.5, roof(s), zs(s)]]; }), { from: [0, 3, zs(4.1)] }); S.sheet(M.carbon, seq(9, (i) => { const s = mix(3.8, 4.4, i / 8); return [[-0.5, roof(s) + 0.008, zs(s)], [0, roof(s) + 0.028, zs(s)], [0.5, roof(s) + 0.008, zs(s)]]; }), { from: [0, -3, zs(4.1)] });
  for (const x of [0.15, 0.32, 0.5]) S.extrude(M.carbon, [[zs(3.95), 0.1], [zs(4.3), v.hDep], [zs(4.58), v.hDep], [zs(4.56), 0.24], [zs(4.35), roof(4.35) + 0.01], [zs(3.95), roof(3.95) + 0.01]], 0.01, { plane: "zy", at: x - 0.005, bevel: 0.001 }), S.extrude(M.carbon, [[zs(3.95), 0.1], [zs(4.3), v.hDep], [zs(4.58), v.hDep], [zs(4.56), 0.24], [zs(4.35), roof(4.35) + 0.01], [zs(3.95), roof(3.95) + 0.01]], 0.01, { plane: "zy", at: -x - 0.005, bevel: 0.001 });
  for (const sx of both) { S.tube(M.steel, [[sx * 0.15, 0.4, zs(3.45)], [sx * 0.165, 0.45, zs(3.58)], [sx * 0.165, 0.475, zs(3.72)]], 0.036, { n: 14 }); S.disc(M.black, sx * 0.165, 0.4765, zs(3.722), 0.03, 0.004, { n: 14, rx: 0.15 }); }
  const zw = 4.2, w = 0.485; plane(S, M.paint, zs, w, zw, 0.868, airfoil(0.24, 0.1, 0.09), 0.2); plane(S, M.silver, zs, w, zw + 0.225, 0.925, airfoil(0.13, 0.1, 0.08, 9), 0.72); plane(S, M.carbon, zs, w, zw + 0.05, 0.47, airfoil(0.17, 0.1, 0.09, 9), 0.2);
  write(P, M.day, "RB1", (k) => ({ p: [k, 0.972, zs(zw + 0.328)], right: [1, 0, 0], up: [0, 0.75, 0.6] }), { size: 0.05, gapX: 0.05, depth: 0.002 });
  for (const sx of both) { S.extrude(M.paint, fillet([[zs(zw - 0.05), 0.42], [zs(zw + 0.2), 0.27], [zs(zw + 0.36), 0.27], [zs(zw + 0.385), 0.6], [zs(zw + 0.385), 1.02], [zs(zw + 0.02), 0.95], [zs(zw - 0.05), 0.86]], 0.03, 4), 0.012, { plane: "zy", at: sx * 0.491 - 0.006, bevel: 0.003 }); S.extrude(M.red, fillet([[zs(zw - 0.02), 0.5], [zs(zw + 0.36), 0.6], [zs(zw + 0.36), 0.76], [zs(zw - 0.02), 0.62]], 0.015, 3), 0.0145, { plane: "zy", at: sx * 0.4913 - 0.00725, bevel: 0 }); for (let i = 0; i < 4; i++) S.box(M.black, sx * 0.4915, 0.965 - i * 0.022, zs(zw + 0.28), 0.0145, 0.005, 0.13, { rx: 0.18, two: false }); }
  for (const sx of both) S.extrude(M.carbon, [[zs(4.12), 0.34], [zs(4.24), 0.34], [zs(4.36), 0.48], [zs(4.26), 0.48]], 0.008, { plane: "zy", at: sx * 0.05 - 0.004, bevel: 0.001 });
}
// ---------------------------------------------------------------- suspension in the open: blades, push rods, brake drums and their ducts
for (const [za, front, xin, yin, sh] of [[aF, true, 0.165, 0.345, 0], [aR, false, 0.13, 0.3, 0.02]]) for (const sx of both) {
  const hub = HX - 0.15, blade = (a, b, w = 0.045, h = 0.012) => S.bar(M.carbon, a, b, w, h, { bev: 0.003, up: UP, two: false });
  for (const [dy, y0, z0, z1] of [[0.115, yin + 0.085, -0.24, 0.26], [-0.12, yin - 0.105, -0.22, 0.3]]) for (const dz of [z0, z1]) blade([sx * hub, r + dy, zs(za)], [sx * (xin - 0.01), y0 - 0.0, zs(za + dz)]);
  if (front) { blade([sx * hub, r - 0.09, zs(za - 0.01)], [sx * (xin - 0.02), yin + 0.1, zs(za + 0.03)], 0.03, 0.02); blade([sx * hub, r + 0.04, zs(za - 0.1)], [sx * (xin - 0.01), yin + 0.02, zs(za - 0.14)], 0.035, 0.012); }
  else { blade([sx * hub, r - 0.08, zs(za)], [sx * xin, yin + 0.13, zs(za - 0.12)], 0.03, 0.02); S.rod(M.steel, [sx * hub, r, zs(za)], [sx * 0.1, r - 0.02, zs(za)], 0.022, { n: 12, two: false }); }
  S.lathe(M.carbon, [[0, hub - 0.03], [r * 0.4, hub - 0.03], [r * 0.5, hub], [r * 0.5, hub + 0.09], [0, hub + 0.09]].map(([a, x]) => [a, sx * x]), { axis: "x", n: 28, y: r, z: zs(za), two: false });
  S.box(M.carbon, sx * (hub - 0.05), r + 0.03, zs(za - 0.13 + sh), 0.07, 0.16, 0.12, { b: 0.02, seg: 2, two: false }); S.box(M.black, sx * (hub - 0.05), r + 0.03, zs(za - 0.192 + sh), 0.052, 0.135, 0.004, { two: false });
}
// ---------------------------------------------------------------- wheels: 13 inch magnesium rims with seven split spokes, one nut
const spin = (tw) => ({ tw, rimR: 0.56, tread: "road", rimMat: M.rim, dish: 0.22, lip: 0.02, calMat: M.black, face: ({ put, lathe, xf, inR }) => {
  const hub = inR * 0.3; for (let i = 0; i < 7; i++) for (const o of both) { const g = new T.BoxGeometry(1, 1, 1, 1, 4, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) + 0.5, top = p.getZ(k) > 0; p.setXYZ(k, p.getX(k) * inR * (top ? 0.055 : 0.09) + o * inR * mix(0.05, 0.19, t), mix(hub * 0.8, inR + 0.003, t), top ? 0.012 * t - 0.004 : -0.035); } g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX((i * 2 * PI) / 7), xf, 0, 0); }
  lathe(M.rim, [[hub * 0.4, xf + 0.002], [hub * 0.95, xf + 0.002], [hub * 1.1, xf - 0.01], [hub * 1.1, xf - 0.05]], { n: 28 }); lathe(M.silver, [[0, xf + 0.03], [hub * 0.3, xf + 0.03], [hub * 0.36, xf + 0.02], [hub * 0.4, xf - 0.01]], { n: 6 });
} });
const body = S.flush(S.node("Body")); body.updateMatrixWorld(true);
for (const [name, z, y] of [["nose", v.noseZ + 0.05, v.hApp], ["tail", v.tailZ - 0.05, v.hDep], ["belly", (v.b - v.a) / 2, v.hBelly]]) { const [hit] = new T.Raycaster(new T.Vector3(0.15, 0, z), new T.Vector3(0, 1, 0)).intersectObject(body); if (!hit || abs(hit.point.y - y) > 0.002) console.warn("  !! red-bull-rb1 underside at the " + name + ": " + (hit ? hit.point.y.toFixed(3) : "nothing") + " but the driving model has " + y.toFixed(3)); }
await S.save(body, { front: spin(0.3), rear: spin(0.36) });
