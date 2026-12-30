// node tools/rig-hero/rigs/aston-db5.mjs : builds client/games/rig-hero/models/aston-db5.glb.
// Aston Martin DB5 in Silver Birch, drawn panel by panel (panels.mjs, parts.mjs): one front clip that wraps from door to
// door round the nose, with the grille and the cowled lamps cut through it, the bonnet with its scoop, the doors, one rear
// clip round the tail, the boot lid, and a roof that runs down into the boot with the back window cut in it. Chrome
// bumpers with over-riders, wire wheels with knock-off spinners, three round lamps a side at the tail, the wheel on the
// right as it was sold in Britain, so the ejector seat is the passenger's. It carries Q Branch's fittings as nodes of
// their own (Shield, Rams, Guns, Minis, Hatch, Passenger, PlateF, PlateR, and a Slasher in each wheel) that
// js/gadgets.js hides, moves and fires. The lines are drawn by eye.
import { MeshoptSimplifier } from "../../../client/games/rig-hero/vendor/meshopt_simplifier.module.js";
import { truck, curve, line, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { parts, grow, AX, UP, FW, BK } from "../parts.mjs";
const { sin, cos, abs, sqrt, min, max, hypot, exp, atan2, sign } = Math;
const a0 = 1.74, a1 = 2.26, b0 = 2.92, b1 = 3.86, DF = 1.668, DR = 2.735; // screen foot and head, back window, the door's edges
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
// a wire wheel: 72 spokes laced from the hub to the rim in two layers, a knock-off cap with two ears
const wire = ({ put, lathe, xf, inR, M }) => {
  const spoke = (r0, x0, t0, r1, x1, t1) => { const a = new T.Vector3(x0, r0 * cos(t0), r0 * sin(t0)), b = new T.Vector3(x1, r1 * cos(t1), r1 * sin(t1)), d = b.clone().sub(a); put(M.rim, new T.CylinderGeometry(0.00235, 0.00235, d.length(), 5, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray())); };
  for (let i = 0; i < 36; i++) { const t = (i * 2 * PI) / 36, k = i % 2 ? 1 : -1; spoke(0.044, xf + 0.05, t, inR * 0.98, xf - 0.012, t + k * 0.42); spoke(0.05, xf - 0.035, t + 0.09, inR * 0.98, xf + 0.012, t + 0.09 - k * 0.42); }
  lathe(M.chrome, [[0.052, xf - 0.05], [0.05, xf - 0.03], [0.04, xf - 0.01], [0.04, xf + 0.045], [0.047, xf + 0.05], [0.047, xf + 0.058], [0.036, xf + 0.072]], { n: 32, face: "out" });
  lathe(M.chrome, [[0.001, xf + 0.088], [0.016, xf + 0.086], [0.028, xf + 0.078], [0.036, xf + 0.072]], { n: 28 });
  for (const k of [0, PI]) put(M.chrome, new T.BoxGeometry(0.012, 0.076, 0.023).translate(0, 0.052, 0).rotateZ(-0.22).translate(xf + 0.07, 0, 0).rotateX(k + 0.5));
};
// A closed bar given as rings of points: smooth all round, capped at both ends.
function wrapBar(S, m, rows) {
  const n = rows.length, k = rows[0].length - 1, P = [], I = []; for (const r of rows) for (let j = 0; j < k; j++) P.push(...r[j]);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + ((j + 1) % k); I.push(a, b, b + k, a, b + k, a + k); }
  for (const i of [0, n - 1]) { const at = P.length / 3; P.push(...[0, 1, 2].map((d) => rows[i].slice(0, k).reduce((t, p) => t + p[d] / k, 0))); for (let j = 0; j < k; j++) { const a = i * k + j, b = i * k + ((j + 1) % k); I.push(...(i ? [at, a, b] : [at, b, a])); } }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setIndex(I); let vol = 0; const q = (i) => P.slice(i * 3, i * 3 + 3); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [q(I[i]), q(I[i + 1]), q(I[i + 2])]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
  if (vol < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); S.put(m, g.toNonIndexed());
}
// Panel clipping produces long runs of coplanar triangles. Keep the boundary
// vertices and constrain normal error so reflections hold across the joined panels.
await MeshoptSimplifier.ready;
function reducePanels(body) {
  MeshoptSimplifier.useExperimentalFeatures = true;
  for (const mesh of body.children) {
    if (!mesh.isMesh || mesh.geometry.index.count < 12000) continue;
    const g = mesh.geometry, { position, normal } = g.attributes;
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
      new Uint32Array(g.index.array), position.array, 3, normal.array, 3, [0.02, 0.02, 0.02],
      null, 3 * Math.floor(g.index.count / 12), 0.00085, ["LockBorder", "ErrorAbsolute"]
    );
    const [remap, count] = MeshoptSimplifier.compactMesh(indices);
    for (const [name, attr] of Object.entries(g.attributes)) {
      const size = attr.itemSize, out = new attr.array.constructor(count * size);
      for (let i = 0; i < remap.length; i++) if (remap[i] < count)
        out.set(attr.array.subarray(i * size, (i + 1) * size), remap[i] * size);
      g.setAttribute(name, new T.BufferAttribute(out, size, attr.normalized));
    }
    g.setIndex(Array.from(indices));
  }
}
await truck("aston-db5", {
  skin: false,
  mats: (mat) => ({
    cowl: mat("Cowl", 0x7395ad, 0.18, 0.055, { clearcoat: 1, transparent: true, opacity: 0.21 }),
    reverse: mat("Reverse", 0xd2d7d8, 0.38, 0.16, { clearcoat: 1 }),
    glass: mat("Glass", 0x24343c, 0.21, 0.065, { clearcoat: 0.6, transparent: true, opacity: 0.39 }),
    paint: mat("Paint", 0xbfc3c5, 0.66, 0.235, { clearcoat: 1, clearcoatRoughness: 0.06 }), rim: mat("Rim", 0xe5e7ea, 0.83, 0.145), suit: mat("Suit", 0x15161a, 0.1, 0.6), skin: mat("Skin", 0x9a7a62, 0, 0.8), leather: mat("Leather", 0x3a1d14, 0, 0.6), wood: mat("Wood", 0x4a2a16, 0, 0.35), mesh: mat("Mesh", 0x202326, 0.6, 0.5) }),
  // what the kit's cabin, floor and wheel wells are fitted to
  body: {
    s0: 0.17, s1: 4.41,
    plan: curve([[0.1, 0.25], [0.3, 0.3], [0.52, 0.62], [0.9, 0.78], [1.7, 0.8], [2.6, 0.8], [3.4, 0.79], [3.8, 0.74], [4.14, 0.42], [4.5, 0.3]]),
    shoulder: curve([[0.1, 0.62], [0.3, 0.72], [0.9, 0.83], [a0, 0.872], [2.6, 0.876], [3.4, 0.88], [4.0, 0.85], [4.4, 0.78], [4.5, 0.74]]),
    top: curve([[0.1, 0.64], [0.3, 0.75], [0.9, 0.85], [a0, 0.9], [2.6, 0.89], [b1 - 0.1, 0.9], [b1 + 0.2, 0.88], [4.4, 0.8], [4.5, 0.76]]),
    rocker: 0.24, waist: 0.55, tuck: 0.08, tumble: 0.05, rs: 0.1, crownP: 2.2,
  },
  arch: { W: 0.382, H: 0.39, n: 2.15 },
  cab: (M) => ({ a0, a1, b0, b1, rail: curve([[a1, 1.255], [2.55, 1.275], [b0, 1.22]]), crown: 0.03, roofR: 0.05, tumble: 0.15, inset: 0.01, bow: 0.1, backBow: 0.05, frame: M.chrome, post: M.chrome, roofMat: M.paint, backFrame: M.paint, pillars: [], pillarW: 0.05, backW: 0.2, privacy: 9, sideGlass: [] }),
  wheels: () => ({ tw: 0.175, rimR: 0.60, tread: "road", face: wire, dish: 0.35 }),
  draw(c) {
    const { S, M, v, zs, part, F, aF, aR, archY, stations } = c, P = parts(c), { panel, band, gap } = P, both = [-1, 1], one = { two: false };
    // ------------------------------------------------------------------ the shape. Seen from above the body is one line, u metres along it from the middle of the nose, back down the side to the middle of the tail
    const plan = new T.CatmullRomCurve3([[0, 0.092], [0.32, 0.102], [0.54, 0.126], [0.665, 0.153], [0.745, 0.196], [0.795, 0.29], [0.824, 0.52], [0.842, 0.92], [0.839, 1.38], [0.831, 1.8], [0.829, 2.3], [0.836, 2.76], [0.845, 3.32], [0.837, 3.86], [0.821, 4.24], [0.802, 4.38], [0.761, 4.45], [0.69, 4.475], [0.48, 4.49], [0, 4.504]].map(([x, s]) => new T.Vector3(x, 0, s)), false, "centripetal");
    const LUT = plan.getPoints(1600), U = [0]; for (let i = 1; i < LUT.length; i++) U.push(U[i - 1] + LUT[i].distanceTo(LUT[i - 1])); const UE = U.at(-1);
    const C = (u) => { u = clamp(u, 0, UE); let a = 0, b = U.length - 1; while (b - a > 1) { const m = (a + b) >> 1; U[m] <= u ? (a = m) : (b = m); } const k = (u - U[a]) / (U[b] - U[a]), p = LUT[a], q = LUT[b]; return [mix(p.x, q.x, k), mix(p.z, q.z, k)]; };
    const uOf = (s) => { let a = 0, b = UE; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; C(m)[1] < s ? (a = m) : (b = m); } return a; };
    const N = (u) => { const e = 0.012, p = C(max(0, u - e)), q = C(min(UE, u + e)), l = hypot(q[0] - p[0], q[1] - p[1]); return u < e / 2 ? [0, 1] : u > UE - e / 2 ? [0, -1] : [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }; // inward
    // the top of the body as a height over (x, s): bonnet crowned in the middle, a shallow valley, then the wing
    // Two distinct wing crests. The headlight fairings stand proud of the
    // bonnet, and the rear wings continue past the falling boot line.
    const yc = curve([[0.05, 0.696], [0.1, 0.728], [0.2, 0.77], [0.35, 0.798], [0.6, 0.823], [0.9, 0.85], [1.3, 0.889], [1.7, 0.924], [2.5, 0.93], [3.4, 0.93], [3.92, 0.917], [4.2, 0.864], [4.4, 0.826], [4.52, 0.799]]);
    const yw = curve([[0.05, 0.74], [0.18, 0.813], [0.31, 0.851], [0.55, 0.873], [0.9, 0.888], [1.3, 0.893], [1.7, 0.892], [2.4, 0.89], [3.0, 0.896], [3.5, 0.907], [3.9, 0.898], [4.3, 0.876], [4.52, 0.853]]);
    const Y = (x, s) => {
      const a = abs(x), wing = max(smooth(1.75, 0.85, s), smooth(3.6, 4.36, s));
      const rise = mix(smooth(0.06, 0.65, a), smooth(0.41, 0.68, a), wing);
      return mix(yc(s), yw(s), rise) - 0.014 * wing * exp(-(((a - 0.47) / 0.095) ** 2)) - 0.033 * (max(0, a - 0.68) / 0.18) ** 2;
    };
    const RO = line([[0, 0.12], [0.5, 0.11], [0.9, 0.08], [1.5, 0.075], [3.2, 0.08], [3.8, 0.1], [4.5, 0.082]]), foot = (s) => max(s < aF ? 0.279 : s > aR ? 0.302 : 0.214, archY(s));
    const inset = (y, s) => 0.074 * (max(0, 0.57 - y) / 0.36) ** 2 + (0.31 + 1.45 * smooth(0.37, 0.18, s) * smooth(0.119, 0.148, s)) * max(0, y - 0.57) ** 2;
    // skin(u, w): w 0 to 1 up the side, 1 to 2 over the shoulder, 2 to 3 across the top to the middle; u < 0 is the other side
    const skin = (u, w) => {
      const sx = u < 0 ? -1 : 1, q = abs(u), [cx, cs] = C(q), n = N(q), R = RO(cs), at = (d) => [max(0, cx + n[0] * d), cs + n[1] * d]; let ys = Y(...at(0.01)) - R, d0 = 0, al = 0; for (let i = 0; i < 5; i++) { d0 = inset(ys, cs); al = Math.atan(0.62 * max(0, ys - 0.57)); ys = Y(...at(d0)) - R * (1 - sin(al)); }
      if (w <= 1) { const y = mix(foot(cs), ys, w), p = at(inset(y, cs)); return [sx * p[0], y, zs(p[1])]; }
      if (w <= 2) { const a = mix(al, PI / 2, w - 1), p = at(d0 + R * (cos(al) - cos(a))); return [sx * p[0], Y(...p) - R * (1 - sin(a)), zs(p[1])]; }
      const e = at(d0 + R * cos(al)), t = [0, clamp(cs, 0.8, 4.05)], x = mix(e[0], t[0], w - 2), s = mix(e[1], t[1], w - 2); return [sx * x, Y(x, s), zs(s)];
    };
    const away = (u, w) => { const p = skin(u, w), s = p[2] - F; return [p[0], (p[1] - 0.4) * 0.6, p[2] - zs(clamp(s, 0.8, 3.9))]; };
    // where on the skin the point is that has these two coordinates (0 x, 1 y, 2 z) looking along the third
    const find = (i, A, j, B, [u0, u1], [w0, w1] = [0, 2]) => { let b = [1e9]; for (let a = 0; a <= 40; a++) for (let k = 0; k <= 40; k++) { const u = mix(u0, u1, a / 40), w = mix(w0, w1, k / 40), p = skin(u, w), d = hypot(p[i] - A, p[j] - B); if (d < b[0]) b = [d, u, w]; } let [, u, w] = b; for (let k = 0; k < 12; k++) { const e = 1e-4, p = skin(u, w), pu = skin(u + e, w), pw = skin(u, w + e), a = (pu[i] - p[i]) / e, bb = (pw[i] - p[i]) / e, cc = (pu[j] - p[j]) / e, d = (pw[j] - p[j]) / e, det = a * d - bb * cc || 1e-9, r = A - p[i], q = B - p[j]; u = clamp(u + clamp((r * d - bb * q) / det, -0.05, 0.05), u0, u1); w = clamp(w + clamp((a * q - cc * r) / det, -0.1, 0.1), w0, w1); } return [u, w]; };
    const front = (l) => l.map(([x, y]) => { const q = find(0, abs(x), 1, y, [0, 1.0]); return [x < 0 ? -q[0] : q[0], q[1]]; }), flank = (l) => l.map(([s, y]) => find(2, zs(s), 1, y, [uOf(max(0.5, s - 0.1)), uOf(min(4.3, s + 0.1))])), rear = (l) => l.map(([x, y]) => { const q = find(0, abs(x), 1, y, [UE - 1.0, UE]); return x < 0 ? [-q[0], q[1]] : q; });
    const mirror = (l) => l.map(([u, w]) => [-u, w]);
    // ------------------------------------------------------------------ the lids, in (s, x)
    const lid = (s0, x0, s1, x1, bow0, bow1, q) => { const l = [...seq(9, (i) => { const k = mix(-1, 1, i / 8); return [s0 + bow0 * k * k, k * x0, abs(k) === 1 ? q : 0]; }), ...seq(9, (i) => { const k = mix(1, -1, i / 8); return [s1 - bow1 * k * k, k * x1, abs(k) === 1 ? q : 0]; })]; return fillet(l, 0, 6, true).length ? fillet(l.map(([a, b, r]) => (r ? [a, b, r] : [a, b, 0.0001])), 0, 6) : l; };
    const bonnet = lid(0.373, 0.386, 1.6, 0.56, 0.1, 0.0, 0.07), boot = lid(3.937, 0.47, 4.4, 0.42, 0, 0.035, 0.06), deck = (s, x) => [x, Y(x, s), zs(s)];
    const XB = curve([[1.7, 0.738], [2.5, 0.742], [3.0, 0.732], [3.4, 0.68], [3.7, 0.6], [3.95, 0.5]]), foots = (x) => 1.69 + 0.21 * (x / 0.738) ** 2;
    const bG = grow(bonnet, 0.0025), tG = grow(boot, 0.004), stopF = (x, s) => (s < 1.63 ? inside(bG, s, x) : s > foots(x) + 0.03), stopR = (x, s) => (s < 3.93 ? abs(x) < XB(s) - 0.045 : inside(tG, s, x));
    const reach = (u, stop) => { let a = 2; for (; a < 3; a += 0.02) { const p = skin(u, a); if (stop(p[0], p[2] - F)) break; } if (a >= 3) return 3; let b = a; a -= 0.02; for (let i = 0; i < 16; i++) { const m = (a + b) / 2, p = skin(u, m); stop(p[0], p[2] - F) ? (b = m) : (a = m); } return a; };
    const st = stations(0.45, 4.2, 0.066).filter((s, i, l) => i === 0 || s - l[i - 1] > 0.006).map(uOf), gu = [...seq(35, (i) => (i * st[0]) / 35), ...st, ...seq(32, (i) => mix(st.at(-1), UE, (i + 1) / 32))], GU = [...gu.map((x) => -x), ...gu], GW = [0.13, 0.27, 0.41, 0.55, 0.69, 0.82, 0.93, ...seq(9, (i) => 1 + i / 8), ...seq(8, (i) => 2.08 + i * 0.115)];
    // ------------------------------------------------------------------ front clip
    const uD = uOf(DF - 0.004), uS = uOf(1.96), topF = seq(70, (i) => { const u = mix(uS, 0, i / 69); return [u, reach(u, stopF)]; }), half = [[0, 0], ...gu.filter((u) => u > 0.02 && u < uD - 0.01).map((u) => [u, 0]), [uD, 0], [uD, 1.972], [uS, 1.972], ...topF];
    const whole = (h) => [...h.slice(1, -1), h.at(-1), ...h.slice(1, -1).reverse().map(([u, w]) => [-u, w])];
    // Broad flat base, dropped shoulders and the shallow arch across the top.
    const halfGrille = [[0.467, 0.429, 0.04], [0.534, 0.434, 0.034], [0.552, 0.505, 0.046], [0.53, 0.544, 0.028], [0.404, 0.586, 0.04], [0.333, 0.651, 0.059], [0.237, 0.668, 0.064]];
    const gr = fillet([...halfGrille, [0, 0.675, 0.1], ...halfGrille.slice().reverse().map(([x,y,r]) => [-x,y,r])], 0.03, 6), grille = front(gr);
    const LX = 0.666, LY = 0.674, eye = seq(44, (i) => { const a = (i * 2 * PI) / 44; return [LX + 0.109 * cos(a), LY + 0.127 * sin(a) + 0.006 * sin(a) ** 2]; }), lampR = front(eye);
    const vent = flank(fillet([[1.375, 0.6], [1.6, 0.585], [1.615, 0.7], [1.375, 0.7]], 0.02, 4));
    panel(M.paint, whole(half), skin, { ...one, out: away, gu: GU, gv: GW, r: 0.003, th: 0.014, step: 0.05, holes: [grille, lampR, mirror(lampR), vent, mirror(vent)] });
    // bonnet, its scoop, the scuttle grille
    panel(M.paint, bonnet, deck, { ...one, out: UP, gu: 0.05, gv: 0.05, r: 0.003, th: 0.014, step: 0.04 });
    const ring = (l, o) => gap(M.black, [...l, l[0]], deck, { ...one, out: UP, w: 0.05, deep: 0.014, ...o }); ring(bonnet); ring(boot);
    const hump = (s, x) => { const w = mix(0.211, 0.12, smooth(0.5, 1.4, s)); return [x, Y(x, s) - 0.002 + 0.043 * smooth(w, w - 0.045, abs(x)) * smooth(1.42, 0.75, s), zs(s)]; };
    const scoop = [...seq(9, (i) => { const k = mix(-1, 1, i / 8); return [0.605 + 0.015 * k * k, 0.211 * k]; }), [1.42, 0.12], [1.42, -0.12]]; panel(M.paint, scoop, hump, { ...one, out: UP, gu: 0.05, gv: 0.017, r: 0.002, th: 0.004, step: 0.03 });
    panel(M.black, [...scoop.slice(0, 9).map(([s, x]) => [s + 0.03, x * 0.86]), [0.7, 0.13], [0.7, -0.13]], (s, x) => { const a = deck(s, x), b = hump(s, x); return [x, mix(a[1] + 0.002, b[1] - 0.004, smooth(0.68, 0.633, s)), a[2]]; }, { ...one, out: FW, th: 0, r: 0, gu: 0.02, gv: 0.03 });
    S.tube(M.chrome, seq(15, (i) => { const k = mix(-0.92, 0.92, i / 14), p = hump(0.605 + 0.015 * k * k, 0.211 * k); return [p[0], p[1] + 0.001, p[2] - 0.001]; }), 0.004, { n: 6, seg: 30 });
    panel(M.black, rect(1.642, 0, 0.04, 0.46, 0.012, 3), deck, { ...one, out: UP, th: 0, r: 0, lift: 0.002, gu: 0.04, gv: 0.04 }); for (let i = 0; i < 23; i++) { const x = mix(-0.21, 0.21, i / 22), p = deck(1.642, x); S.box(M.chrome, x, p[1] + 0.004, p[2], 0.005, 0.004, 0.036); } band(M.chrome, rect(1.642, 0, 0.04, 0.46, 0.012, 3), deck, 0, 0.005, { ...one, out: UP, lift: 0.005, th: 0.006, r: 0.001 });
    // ------------------------------------------------------------------ doors, their gaps, handles, the bright strip on the sill
    const dG = seq(24, (i) => uOf(mix(DF, DR, i / 23)));
    panel(M.paint, fillet([[uOf(DF), 0.155, 0.03], [uOf(DR), 0.155, 0.03], [uOf(DR), 1.965], [uOf(DF), 1.965]], 0, 5), skin, { out: AX, gu: dG, gv: GW, r: 0.003, th: 0.014, step: 0.05 });
    gap(M.black, [[uOf(DF - 0.002), 0.02], [uOf(DF - 0.002), 1], [uOf(DF - 0.002), 1.4], [uOf(DF - 0.002), 1.7], [uOf(DF - 0.002), 2]], skin, { w: 0.04, deep: 0.013 }); gap(M.black, [[uOf(DR + 0.002), 0.02], [uOf(DR + 0.002), 1], [uOf(DR + 0.002), 1.4], [uOf(DR + 0.002), 1.7], [uOf(DR + 0.002), 2]], skin, { w: 0.04, deep: 0.013 }); gap(M.black, dG.map((u) => [u, 0.15]), skin, { w: 0.08, deep: 0.013 });
    panel(M.paint, [[uOf(DF - 0.004), 0], ...dG.map((u) => [u, 0]), [uOf(DR + 0.004), 0], [uOf(DR + 0.004), 0.143], ...dG.map((u) => [u, 0.143]).reverse(), [uOf(DF - 0.004), 0.143]], skin, { out: AX, gu: dG, gv: 0.1, r: 0.002, th: 0.01 });
    { const a = uOf(1.36), b = uOf(2.93), l = seq(20, (i) => mix(a, b, i / 19)); panel(M.chrome, [...l.map((u) => [u, 0.07]), ...l.map((u) => [u, 0.112]).reverse()], skin, { out: AX, gu: l, gv: 0.1, lift: 0.005, th: 0.006, r: 0.002 }); }
    { const p = skin(...flank([[2.62, 0.765]])[0]), q = skin(...flank([[2.5, 0.765]])[0]); S.box(M.chrome, p[0] + 0.006, 0.765, p[2], 0.016, 0.026, 0.026, { b: 0.005, two: true }); S.box(M.chrome, q[0] + 0.004, 0.765, q[2], 0.012, 0.022, 0.022, { b: 0.004, two: true }); S.tube(M.chrome, [[q[0] + 0.004, 0.765, q[2]], [q[0] + 0.03, 0.766, q[2] + 0.016], [p[0] + 0.032, 0.766, p[2] - 0.012], [p[0] + 0.012, 0.765, p[2]]], 0.0075, { n: 8, seg: 18, two: true }); S.disc(M.chrome, p[0] + 0.002, 0.728, p[2], 0.011, 0.008, { axis: "x", n: 14, two: true }); }
    // ------------------------------------------------------------------ rear clip and boot lid
    const uR = uOf(DR + 0.004), topR = seq(70, (i) => { const u = mix(uR, UE, i / 69); return [u, reach(u, stopR)]; }), back = [[UE, 0], ...gu.filter((u) => u > uR + 0.01 && u < UE - 0.02).map((u) => [u, 0]).reverse(), [uR, 0], ...topR];
    // drawn on a line that runs on past the middle of the tail and up the other side
    const round = (u, w) => (u <= UE ? skin(u, w) : skin(-(2 * UE - u), w)), RU = [...gu, ...gu.map((u) => 2 * UE - u)], loopR = [...back.slice(1, -1), back.at(-1), ...back.slice(1, -1).reverse().map(([u, w]) => [2 * UE - u, w])];
    panel(M.paint, loopR, round, { ...one, out: (u, w) => (u <= UE ? away(u, w) : away(-(2 * UE - u), w)), gu: RU, gv: GW, r: 0.003, th: 0.014, step: 0.05 });
    panel(M.paint, boot, deck, { ...one, out: UP, gu: 0.05, gv: 0.05, r: 0.003, th: 0.014, step: 0.04 });
    // the slot the bullet shield comes up through, the boot's handle
    panel(M.black, rect(3.98, 0, 0.026, 0.9, 0.01, 3), deck, { ...one, out: UP, th: 0, r: 0, lift: 0.0015, gu: 0.04, gv: 0.05 }); band(M.chrome, rect(3.98, 0, 0.026, 0.9, 0.01, 3), deck, 0, 0.004, { ...one, out: UP, lift: 0.003, th: 0.004, r: 0.001, gv: 0.05 });
    { const p = deck(4.36, 0); S.box(M.chrome, 0, p[1] + 0.012, p[2], 0.13, 0.016, 0.026, { b: 0.006, rx: 0.4 }); for (const x of [-0.05, 0.05]) S.disc(M.chrome, x, p[1] + 0.004, p[2], 0.011, 0.012, { axis: "y", n: 12 }); }
    // ------------------------------------------------------------------ the wheel arches' rolled lips
    const sideX = (s, y) => { const u = uOf(clamp(s, 0.4, 4.3)), [x, cs] = C(u); return x - inset(y, cs); }, bead = [[-0.012, -0.018], [-0.012, -0.002], [-0.007, 0.004], [0.001, 0.0055], [0.009, 0.003], [0.014, -0.003]]; P.flare(M.paint, 0, bead, sideX, { ymin: [0.36, 0.275], n: 56 }); P.flare(M.paint, 1, bead, sideX, { ymin: [0.275, 0.39], n: 56 });
    // Return the outer arch to the wheel tub, including the vertical ends.
    for (const a of c.arches) {
      const arc = seq(41, i => c.archPt(a, PI * i / 40));
      const rows = [[arc[0][0], foot(arc[0][0] - 0.01)], ...arc, [arc.at(-1)[0], foot(arc.at(-1)[0] + 0.01)]];
      S.sheet(M.black, rows.map(([s,y]) => [[sideX(s,y)-0.008,y,zs(s)], [0.512,y+0.006,zs(s)]]),
        { two:true, inside:true, from:[0.7,v.r,zs(a.c)] });
    }
    // the vent behind the front wheel with its strake
    { const l = grow(flank(fillet([[1.375, 0.6], [1.6, 0.585], [1.615, 0.7], [1.375, 0.7]], 0.02, 4)), 0.02); panel(M.black, l, skin, { out: AX, th: 0, r: 0, lift: -0.035, gu: 0.05, gv: 0.1 }); band(M.chrome, vent, skin, 0.004, 0.003, { out: AX, lift: 0.003, th: 0.012, r: 0.0015 }); for (const y of [0.618, 0.682]) { const a = skin(...flank([[1.39, y]])[0]), b = skin(...flank([[1.6, y]])[0]); S.bar(M.mesh, [a[0] - 0.014, y, a[2]], [b[0] - 0.014, y, b[2]], 0.02, 0.004, { bev: 0, two: true }); }
      const q = seq(7, (i) => { const s = mix(1.36, 1.655, i / 6), p = skin(...flank([[s, 0.65]])[0]); return [p[0] + 0.006 * sin((i / 6) * PI) + 0.001, 0.65, p[2]]; }); S.tube(M.chrome, q, 0.0075, { n: 8, seg: 20, two: true }); }
    // ------------------------------------------------------------------ the grille: bright frame, slats across it, thin uprights behind, dark mesh
    band(M.chrome, grille, skin, 0.004, 0.012, { ...one, out: away, lift: 0.009, th: 0.03, r: 0.004, rs: 2, step: 0.02 });
    const gs = (x) => { const p = skin(...find(0, abs(x), 1, 0.5, [0, 0.65])); return p[2]; }, GZ = seq(17, (i) => gs((i / 16) * 0.56)), gz = (x) => { const k = clamp(abs(x) / 0.56) * 16, i = min(15, Math.floor(k)); return mix(GZ[i], GZ[i + 1], k - i); };
    const span = (y) => { let a = 0; for (let x = 0; x < 0.56; x += 0.004) if (inside(gr, x, y)) a = x; return a; }, rise = (x) => { let a = 1, b = 0; for (let y = 0.41; y < 0.68; y += 0.003) if (inside(gr, x, y)) (a = min(a, y)), (b = max(b, y)); return [a, b]; };
    panel(M.black, grow(gr, 0.02), (x, y) => [x, y, gz(x) + 0.075], { ...one, out: FW, th: 0, r: 0, gu: 0.06, gv: 0.2 });
    for (let i = 0; i < 9; i++) { const y = 0.443 + i * 0.0265, w = span(y); if (w < 0.02) continue; const n = 12; for (let k = 0; k < n; k++) { const a = mix(-w, w, k / n), b = mix(-w, w, (k + 1) / n); S.bar(M.chrome, [a, y, gz(a) + 0.012], [b, y, gz(b) + 0.012], 0.006, 0.014, { bev: 0, up: UP }); } }
    for (let i = -4; i <= 4; i++) { const x = i * 0.129, [a, b] = rise(x); if (b > a) S.box(M.chrome, x, (a + b) / 2, gz(x) + 0.024, 0.0035, b - a, 0.012); }
    for (const side of both) {
      const wing = seq(8, i => { const x = side * i * 0.009, s = 0.26 + 0.016 * (i / 7) ** 2; return [x, Y(x, s) + 0.004, zs(s)]; });
      S.sheet(M.chrome, wing.map(([x,y,z]) => [[x,y,z], [x,y+0.004,z+0.012], [x,y+0.004,z+0.032-abs(x)*0.35]]), { from: [0,0,zs(0.26)] });
    }
    S.box(M.black, 0, Y(0,0.275)+0.009, zs(0.275), 0.043, 0.004, 0.012);
    // ------------------------------------------------------------------ headlamps set back in the wings under clear cowls
    { const e = lampR.map((q) => skin(...q)), deep = e.map(([x, y, z]) => [mix(x, LX, 0.12), mix(y, LY, 0.12), max(z, zs(0.272)) + 0.041]); S.sheet(M.steel, [e, deep].map((r) => [...r, r[0]]), { two: true, inside: true, from: [LX, LY, zs(0.33)] }); S.disc(M.black, LX, LY, zs(0.334), 0.104, 0.004, { n: 28, two: true }); P.lamp(LX, LY - 0.003, zs(0.239), 0.087, { rimW: 0.006, ribs: 13, deep: 0.045, dome: 0.3 }); band(M.chrome, lampR, skin, 0.004, 0.009, { out: away, lift: 0.004, th: 0.014, r: 0.003, step: 0.02 }); panel(M.cowl, lampR, skin, { out: away, th: 0, r: 0, lift: 0.002, gu: 0.03, gv: 0.12 }); }
    // the indicators outboard of the concealed gun mounts
    { const q = front([[0.685, 0.49]])[0], p = skin(...q); P.signal(M.amber, p[0], p[1], p[2] - 0.002, 0.032, { dir: -1, seat: M.chrome, ry: atan2(N(q[0])[0], N(q[0])[1]) }); }
    // ------------------------------------------------------------------ bumpers: a bright bar that follows the body, with over-riders
    const bar = (tail, yb, off, reach) => { const n = 46, H = 0.084, k = (z) => sign(z) * abs(z) ** 0.62; wrapBar(S, M.chrome, seq(n + 1, (i) => { const h = (2 * i) / n - 1, t = sign(h) * reach * (1 - (1 - abs(h)) ** 1.5), q = tail ? UE - abs(t) : abs(t), [x, s] = C(q), m = N(q), e = max(0.02, sqrt(max(0, 1 - abs(t / reach) ** 24))); return seq(15, (j) => { const a = (j * 2 * PI) / 14, d = off + 0.044 * k(cos(a)) * e; return [sign(t) * max(0, x - m[0] * d), yb + H / 2 + H * 0.5 * k(sin(a)) * (0.35 + 0.65 * e), zs(s - m[1] * d)]; }); })); };
    bar(false, v.hApp, 0.052, 1.056); bar(true, v.hDep, 0.026, 1.065);
    const rider = (m, s, y, x, dir) => { for (const sx of both) { S.tube(m, [[0, 0.0], [0.012, 0.03], [0.016, 0.075], [0.008, 0.125], [-0.012, 0.155], [-0.04, 0.166]].map(([d, h]) => [sx * x, y + h - 0.012, zs(s) + dir * d]), 0.031, { n: 14, seg: 22 }); for (const [d, h] of [[0, 0], [-0.04, 0.166]]) S.ball(m, sx * x, y + h - 0.012, zs(s) + dir * d, 0.031, { n: 12 }); } }; rider(M.chrome, 4.539, v.hDep, 0.548, 1);
    for (const sx of both) { S.bar(M.steel, [sx * 0.12, 0.35, zs(0.03)], [sx * 0.12, 0.3, zs(-0.038)], 0.022, 0.006, { bev: 0 }); S.bar(M.steel, [sx * 0.15, 0.625, zs(4.49)], [sx * 0.15, 0.625, zs(4.522)], 0.02, 0.02, { bev: 0 }); }
    // ------------------------------------------------------------------ the tail: three round lamps a side, a reflector, plate lamp, twin pipes
    // Three individual lenses in a common polished escutcheon on each fin.
    const surround = rear(rect(0.722, 0.661, 0.115, 0.315, 0.056, 8));
    panel(M.steel, surround, skin, { out: BK, lift: 0.007, th: 0.014, r: 0.003, gu: 0.015, gv: 0.06 });
    band(M.chrome, surround, skin, 0.004, 0.003, { out: BK, lift: 0.01, th: 0.012, r: 0.002 });
    for (const [y, m] of [[0.761, M.amber], [0.661, M.tail], [0.561, M.reverse]]) {
      const p = skin(...rear([[0.722, y]])[0]);
      P.signal(m, p[0], y, p[2] + 0.015, 0.042, { dir: 1, seat: M.chrome, ry: -0.15 });
      const add = P.place({ x: p[0], y, z: p[2] + 0.015, dir: 1, ry: -0.15 });
      for (const r of [0.014, 0.023, 0.032, 0.039]) add(m, new T.TorusGeometry(r, 0.0011, 4, 24).translate(0, 0, -0.012 - 0.4 * sqrt(0.042 ** 2 - r ** 2)));
    }
    P.signal(M.ruby, 0.742, v.hDep + 0.04, zs(4.51), 0.022, { seat: M.chrome });
    S.ball(M.chrome, 0, 0.742, zs(4.5), 0.163, { sy: 0.185, sz: 0.37, n: 30 });
    S.box(M.black, 0, 0.721, zs(4.516), 0.264, 0.012, 0.056, { b: 0.005 });
    S.box(M.chrome, 0, 0.625, zs(4.512), 0.504, 0.139, 0.029, { b: 0.012, seg: 3 });
    // Stacked DB / 5 script to the right of the number plate.
    const glyphs = [
      [[0,0],[0,7],[2,7],[3,6],[3,1],[2,0],[0,0]],
      [[5,0],[5,7],[7,7],[8,6],[8,4],[5,3.5],[8,3],[8,1],[7,0],[5,0]],
      [[8,-2],[1,-2],[1,-5],[6,-5],[8,-6],[8,-8],[6,-9],[1,-9]]
    ];
    for (const strokes of glyphs) for (let i = 1; i < strokes.length; i++) {
      const point = ([x,y]) => [0.316 + x * 0.005, 0.632 + y * 0.005, zs(4.501)];
      S.rod(M.chrome, point(strokes[i-1]), point(strokes[i]), 0.003, { n: 7 });
    }
    const edge = [[0,0.476], [0.55,0.478], [0.585,0.49], [0.599,0.52], [0.599,0.67], [0.595,0.74], [0.58,0.79]];
    S.tube(M.trim, rear(edge).map(q => skin(...q)), 0.0023, { n: 6, seg: 32, two: true });
    S.disc(M.chrome, 0, 0.46, zs(4.507), 0.014, 0.024, { n: 16 });
    for (const x of [-0.505, -0.435]) {
      S.rod(M.chrome, [x, 0.271, zs(4.1)], [x, 0.236, zs(4.565)], 0.026, { n: 22 });
      S.disc(M.black, x, 0.236, zs(4.566), 0.022, 0.002, { n: 22 });
    }
    // ------------------------------------------------------------------ the glasshouse: one rounded shell, G(s, a), a from the middle of the roof (0) down to the waist (quarter turn)
    const YT = curve([[1.6, 1.28], [2.0, 1.308], [2.2, 1.322], [2.5, 1.343], [2.75, 1.34], [3.0, 1.312], [3.3, 1.226], [3.6, 1.087], [3.8, 0.982], [3.92, 0.926], [4.0, 0.9]]), yb = (s) => Y(XB(s), s) - 0.008, NN = 3.65, up = (s, a) => { const b = yb(s), H = YT(s) - b, q = (abs(cos(a)) ** NN + abs(sin(a)) ** NN) ** (-1 / NN); return [XB(s) * q * sin(a), b + H * q * cos(a)]; };
    const roof = (s, a) => { let [x, y] = up(s, a); const k = smooth(3.62, 3.92, s); y = mix(y, Y(x, s) - (abs(a) > 1.45 ? 0.02 * smooth(1.45, 1.6, abs(a)) : 0), k); x += sign(a) * 0.045 * smooth(3.22, 3.5, s) * (1 - k) * exp(-max(0, y - yb(s)) / 0.04) * smooth(0.5, 1.2, abs(a)); return [x, y, zs(s)]; };
    const aY = (s, y) => { const h = clamp((y - yb(s)) / (YT(s) - yb(s)), 0, 0.9999), x = (1 - h ** NN) ** (1 / NN); return atan2(x, h); }, aX = (s, x) => { let a = 0, b = 1.4; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; roof(s, m)[0] < abs(x) ? (a = m) : (b = m); } return sign(x) * a; }, wall = (s, y) => roof(s, aY(s, y));
    const ST = 2.237, YTOP = 1.258, aA = aY(ST, YTOP), head = (k) => mix(2.082, ST, k * k); // the screen's top corner, the header's line
    const yt = curve([[2.2, 1.252], [ST, YTOP], [2.6, 1.274], [2.85, 1.252], [3.02, 1.195], [3.16, 1.1], [3.25, 0.995], [3.29, 0.9]]);
    const over = seq(22, (i) => { const s = mix(ST, 3.287, sin((i / 21) * PI / 2)); return [s, aY(s, min(YT(s) - 0.02, yt(s) + 0.012))]; }), under = seq(14, (i) => [mix(3.3, 3.926, i / 13), PI / 2 + 0.16]);
    const sideR = [...over, ...under], RF = [...seq(15, (i) => { const k = mix(-1, 1, i / 14); return [head(k), k * aA]; }), ...sideR.slice(1), ...sideR.slice(1).reverse().map(([s, a]) => [s, -a])];
    const bl = rect(3.345, 0, 0.734, 1.062, 0.125, 9).map(([s, x]) => {
      const k = (x / 0.531) ** 2;
      const station = s - 0.054 * k * smooth(3.24, 3.71, s);
      return [station, aX(station, x * (1 - 0.055 * smooth(3.2, 3.71, s)))];
    }), hatch = fillet([[2.36, -0.51], [2.86, -0.51], [2.86, -0.11], [2.36, -0.11]], 0.03, 4).map(([s, x]) => [s, aX(s, x)]);
    const domed = (s, a) => [sin(a), max(0.1, cos(a)), 0];
    panel(M.paint, RF, roof, { ...one, out: domed, gu: [...seq(13, (i) => 2.2 + i * 0.075), ...seq(22, (i) => 3.16 + i * 0.035)], gv: seq(29, (i) => (i - 14) * 0.1235), r: 0.003, th: 0.012, step: 0.03, holes: [bl, grow(hatch, 0.004)] }); panel(M.cabin, RF.map(([s, a]) => [min(s, 3.7), clamp(a, -1.5, 1.5)]), roof, { ...one, out: (s, a) => [-sin(a), -cos(a), 0], lift: 0.016, gu: 0.08, gv: 0.1, th: 0, r: 0, holes: [bl, hatch] });
    gap(M.black, [...hatch, hatch[0]], roof, { ...one, out: UP, w: 0.03, deep: 0.013 });
    P.pane(bl, roof, { ...one, out: UP, seal: M.chrome, w: 0.012, o: 0.004, sink: 0.006, gu: 0.05, gv: 0.08 });
    // the screen: its foot on the scuttle, its head on the roof's edge
    const low = (s) => Y(XB(s), s) + 0.012, foot2 = (p) => { const x = p * 0.728, s = foots(x); return [x, Y(x, s) + 0.002, zs(s)]; }, screen = (p, h) => { const a = foot2(p), b = roof(head(p), p * aA), k = 4 * h * (1 - h), e = wall(mix(1.9, ST, h), mix(low(1.9), YTOP, h))[0] / mix(foot2(1)[0], roof(ST, aA)[0], h); return [mix(a[0], b[0], h) * e, mix(a[1], b[1], h) + 0.012 * k, mix(a[2], b[2], h) - 0.012 * k]; }, sc = fillet([[-0.985, 0.02, 0.05], [0.985, 0.02, 0.05], [0.975, 0.965, 0.06], [-0.975, 0.965, 0.06]], 0.05, 5);
    const upF = [0, 0.4, -1]; P.pane(sc, screen, { ...one, out: upF, seal: M.chrome, w: 0.014, o: 0.012, lift: 0.004, sink: 0.004, gu: 0.1, gv: 0.12 });
    for (const sx of both) S.tube(M.chrome, seq(9, (i) => { const p = screen(sx, i / 8); return [p[0] - sx * 0.004, p[1], p[2] + 0.012]; }), 0.0155, { n: 10, seg: 16 });
    for (const [a, b] of [[-0.07, -0.488], [0.75, 0.37]]) P.wiper((y, x) => screen(x, y), [0.035, a], [0.096, b], { len: 0.72, lean: -0.045, m: M.chrome, off: 0.009 });
    // side glass: quarter-light, door glass, rear quarter window, each in its bright frame
    const sill = (s) => [s, low(s)], pil = (y, d) => mix(1.9, ST, clamp((y - low(1.9)) / (YTOP - low(1.9)))) + 0.024 + d;
    const win = (s0, s1, fr, bk) => { const a = [], b = []; for (let i = 0; i <= 14; i++) { const s = mix(s0, s1, i / 14); a.push(s); } return [...a.map(sill), ...bk, ...a.filter((s) => s > (fr.at(-1)?.[0] ?? s0) + 0.01).reverse().map((s) => [s, yt(s)]), ...fr.slice().reverse()].concat(b); };
    const f1 = seq(8, (i) => { const y = mix(low(1.9) + 0.032, YTOP - 0.004, i / 7); return [pil(y, 0.006), y]; }), W = [win(pil(low(1.9), 0.006), 2.72, f1, []), win(2.745, 3.268, [], [])];
    for (const o of W) P.pane(o, wall, { seal: M.chrome, w: 0.011, o: 0.008, lift: 0.004, sink: 0.004, gu: 0.08, gv: 0.06 });
    panel(M.chrome, [...seq(9, (i) => [2.712, mix(low(2.71), yt(2.71), i / 8)]), ...seq(9, (i) => [2.753, mix(yt(2.75), low(2.75), i / 8)])], wall, { out: AX, lift: 0.001, th: 0.02, r: 0.002, gu: 0.05, gv: 0.06 });
    { const a = wall(2.1, low(2.1)), b = wall(2.16, 1.14); S.bar(M.chrome, a, wall(2.1, 1.1), 0.013, 0.012, { bev: 0.002, two: true }); void b; }
    { const l = seq(30, (i) => mix(1.93, 3.3, i / 29)); S.sheet(M.chrome, l.map((s) => [[-0.004, 0.014], [0.004, 0.016], [0.01, 0.01], [0.012, 0]].map(([d, h]) => { const x = XB(s) + d; return [x, Y(XB(s), s) + h, zs(s)]; })), { two: true, from: [0, 0.5, zs(2.6)] }); }
    S.tube(M.chrome, seq(20, (i) => { const s = mix(ST - 0.02, 3.27, i / 19), p = wall(s, min(YT(s) - 0.02, yt(s) + 0.016)); return [p[0] + 0.004, p[1], p[2]]; }), 0.005, { n: 6, seg: 40, two: true });
    // twin fillers behind the side windows, mirrors out on the wings, the aerial
    { const o = rect(3.44, 0.985, 0.121, 0.09, 0.018, 5), k = (s, y) => wall(s, y); band(M.black, o, k, 0.0025, 0.0025, { out: [1, 0.5, 0], lift: 0.0012, th: 0, r: 0, gu: 0.03, gv: 0.03 }); const p = k(3.452, 0.985); S.ball(M.chrome, p[0] + 0.001, p[1], p[2], 0.007, { two: true, n: 8 }); }
    for (const sx of both) { const x = 0.7, s = 1.18, y = Y(x, s), m = [sx * 0.715, y + 0.09, zs(s)]; S.disc(M.chrome, sx * x, y + 0.002, zs(s), 0.017, 0.008, { axis: "y", n: 14 }); S.rod(M.chrome, [sx * x, y, zs(s)], [m[0], m[1] - 0.02, m[2] - 0.008], 0.006, { n: 8 }); S.lathe(M.chrome, [[0.05, 0.012], [0.052, 0], [0.044, -0.024], [0.026, -0.038], [0.001, -0.043]], { axis: "z", n: 26, x: m[0], y: m[1], z: m[2] }); S.disc(M.bowl, ...m.slice(0, 2), m[2] + 0.012, 0.048, 0.003, { n: 26 }); }
    // ------------------------------------------------------------------ cabin: two front seats, the wheel on the right, small seats and a shelf behind
    c.drawCabin({ rows: [], m: M.leather, lhd: false, wheelY: 0.03 });
    for (const sx of both) { S.seat(sx * 0.31, 0.25, zs(2.265), { w: 0.48, m: M.leather, back: 0.5, rake: 0.32, head: false }); for (let i = 0; i < 6; i++) S.box(M.black, sx * 0.31 + mix(-0.14, 0.14, i / 5), 0.5805, zs(2.5), 0.004, 0.003, 0.36); } S.box(M.cabin, 0, 0.44, zs(2.36), 0.13, 0.26, 0.9, { b: 0.03 }); S.rod(M.chrome, [0, 0.56, zs(2.2)], [0, 0.72, zs(2.15)], 0.008, { n: 8 }); S.ball(M.wood, 0, 0.735, zs(2.146), 0.024);
    for (const sx of both) { S.box(M.leather, sx * 0.3, 0.5, zs(3.0), 0.42, 0.12, 0.36, { b: 0.04, seg: 3 }); S.box(M.leather, sx * 0.3, 0.72, zs(3.22), 0.42, 0.42, 0.1, { b: 0.04, seg: 3, rx: 0.35 }); } S.box(M.cabin, 0, 0.87, zs(3.47), 1.1, 0.02, 0.5); S.box(M.cabin, 0, 0.6, zs(3.3), 1.2, 0.52, 0.03);
    for (const [x, q] of [[0.16, 0.036], [0.06, 0.026], [0.0, 0.026], [-0.06, 0.026]]) { S.disc(M.chrome, x, 0.83, zs(1.752 + 0.37), q * 1.1, 0.01, { n: 20 }); S.disc(M.black, x, 0.83, zs(1.758 + 0.37), q, 0.006, { n: 20 }); }
    c.drawUnder({ exhaust: false, tank: false, rails: false });
    // --- Q Branch (js/gadgets.js moves these).
    part("Shield", () => {
      S.box(M.steel, 0, 0.6, F + 3.98, 0.94, 0.46, 0.02);
      for (const sx of [-1, 1]) S.box(M.trim, sx * 0.44, 0.6, F + 3.995, 0.03, 0.46, 0.012);
    });
    part("Rams", () => {
      rider(M.chrome, 0.018, v.hApp, 0.472, -1); // the front over-riders are the rams
      for (const sx of [-1, 1]) {
        S.rod(M.steel, [sx * 0.472, 0.38, F + 0.03], [sx * 0.472, 0.38, F + 0.36], 0.02);
      }
    });
    part("Guns", () => {
      for (const sx of [-1, 1]) {
        S.rod(M.steel, [sx * 0.5, 0.455, F + 0.3], [sx * 0.5, 0.455, F - 0.24], 0.013);
        S.rod(M.trim, [sx * 0.5, 0.455, F - 0.2], [sx * 0.5, 0.455, F - 0.25], 0.017);
      }
    });
    part("Minis", () => {
      for (const sx of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const a = (j * PI) / 3;
          S.rod(M.steel, [sx * 0.49 + 0.034 * cos(a), 0.6 + 0.034 * sin(a), F + 0.3], [sx * 0.49 + 0.034 * cos(a), 0.6 + 0.034 * sin(a), F - 0.26], 0.009, { n: 6 });
        }
        for (const z of [0.12, -0.05, -0.24]) S.disc(M.trim, sx * 0.49, 0.6, F + z, 0.05, 0.03, { n: 12 });
      }
    });
    const PX = -0.34,
      PZ = 2.5;
    part("Hatch", () => panel(M.paint, hatch, roof, { ...one, out: UP, gu: 0.06, gv: 0.06, r: 0.002, th: 0.012, back: M.cabin }));
    part("Passenger", () => {
      S.box(M.leather, PX, 0.78, F + PZ + 0.2, 0.4, 0.62, 0.09);
      S.box(M.leather, PX, 0.5, F + PZ, 0.4, 0.08, 0.42);
      S.rod(M.suit, [PX, 0.56, F + PZ + 0.1], [PX, 0.98, F + PZ + 0.12], 0.14, { n: 10 });
      S.ball(M.skin, PX, 1.14, F + PZ + 0.1, 0.1);
      for (const sx of [-1, 1]) {
        S.rod(M.suit, [PX + sx * 0.17, 0.92, F + PZ + 0.1], [PX + sx * 0.2, 1.2, F + PZ - 0.08], 0.045);
        S.rod(M.suit, [PX + sx * 0.09, 0.56, F + PZ + 0.05], [PX + sx * 0.1, 0.54, F + PZ - 0.34], 0.06);
      }
    });
  },
  after(root, { M, F, L }) {
    const body = root.getObjectByName("Body");
    reducePanels(body);
    // Number plates: each on its own node and material so the game can turn it and change what it says.
    for (const [name, z] of [["PlateF", F - 0.021], ["PlateR", F + L - 0.041]]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.48, 0.118), new T.MeshStandardMaterial({ name: "Plate", color: 0x111111, roughness: 0.5, side: T.DoubleSide }));
      m.name = name;
      m.position.set(0, name === "PlateF" ? 0.343 : 0.625, z);
      // Gadgets.bind mirrors the front plate at runtime.
      body.add(m);
    }
    // The tyre slasher: a three-bladed cutter that winds out of each hub.
    const h = 0.175 / 2,
      geos = [new T.CylinderGeometry(0.012, 0.012, 0.3, 8).rotateZ(PI / 2).translate(h + 0.15, 0, 0), new T.ConeGeometry(0.02, 0.06, 8).rotateZ(-PI / 2).translate(h + 0.33, 0, 0)];
    for (let j = 0; j < 3; j++) geos.push(new T.BoxGeometry(0.22, 0.004, 0.05).translate(h + 0.17, 0.027, 0).rotateX((j * 2 * PI) / 3));
    for (const n of ["FL", "FR", "RL", "RR"]) {
      const sl = Object.assign(new T.Group(), { name: "Slasher" });
      for (const g of geos) sl.add(new T.Mesh(g, M.chrome));
      root.getObjectByName(n).add(sl);
    }
  },
});
