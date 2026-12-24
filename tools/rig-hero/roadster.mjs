// node tools/rig-hero/roadster.mjs : builds client/games/rig-hero/models/tesla-roadster.glb.
// Tesla's second Roadster, Rocket trim, after the car shown in October 2026: a low white wedge with the bonnet sunk
// between its wings, a narrow gold-glass canopy, wide haunches, a light bar across the tail, four suction fans in the
// rear panel and four of the ten cold-gas nozzles in the diffuser under them. Built like the DB5 (db5.mjs): one smooth
// surface, surf(s, u), with glass and shut lines as patches of it. Nodes js/gadgets.js moves: Skirts (drop when the
// fans run), Wing (rises and tips), Fan (four rotors). The size and the lines are an estimate from the pictures.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI, sqrt, max, min, abs, cos, sin } = Math;
const rig = RIGS.find((r) => r.id === "tesla-roadster"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r;

const M = {
  paint: mat("Paint", 0xeef0f1, 0.35, 0.34, { clearcoat: 0.7, clearcoatRoughness: 0.22 }),
  glass: mat("Glass", 0x9a7426, 1, 0.08, { transparent: true, opacity: 0.95 }),
  trim: mat("Trim", 0x0e0f10, 0.2, 0.7),
  carbon: mat("Carbon", 0x141518, 0.35, 0.42, { clearcoat: 0.8, clearcoatRoughness: 0.2 }),
  rubber: mat("Rubber", 0x161617, 0, 0.92),
  steel: mat("Gunmetal", 0x3a3d42, 0.8, 0.38),
  ti: mat("Titanium", 0x8e8a82, 0.9, 0.3),
  rim: mat("Rim", 0x2a2c30, 0.9, 0.3),
  disc: mat("Disc", 0x6a6d72, 0.9, 0.45),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 1.6 }),
  day: mat("Daylight", 0xf4f6ff, 0.1, 0.2, { emissive: 0xeaf2ff, emissiveIntensity: 2.6 }),
  cabin: mat("Cabin", 0x0a0a0b, 0, 0.9),
};
const flatLine = line([[0, 1], [L, 1]]);
const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
const { both, solid, box, rod, meshes } = K;

// ---------------------------------------------------------------- the body lines
// A smooth curve through points (Catmull-Rom), for the lines along the car.
const curve = (pts) => (s) => {
  let i = 0;
  while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
  const p = (k) => pts[max(0, min(pts.length - 1, k))];
  const [s1, b] = p(i),
    [s2, c] = p(i + 1),
    a = p(i - 1),
    d = p(i + 2);
  const t = max(0, min(1, (s - s1) / (s2 - s1)));
  const m1 = i > 0 ? ((c - a[1]) / (s2 - a[0])) * (s2 - s1) : c - b,
    m2 = i < pts.length - 2 ? ((d[1] - b) / (d[0] - s1)) * (s2 - s1) : c - b;
  const t2 = t * t,
    t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
};
const yTop = curve([[0, 0.4], [0.4, 0.53], [0.9, 0.64], [1.3, 0.7], [1.55, 0.82], [1.95, 1.06], [2.35, 1.14], [2.8, 1.12], [3.3, 1.04], [3.8, 0.95], [4.2, 0.9], [L, 0.86]]);
const yDeck = curve([[0, 0.4], [0.25, 0.6], [0.86, 0.84], [1.5, 0.8], [2.2, 0.79], [3.0, 0.84], [3.685, 0.91], [4.2, 0.9], [L, 0.86]]);
const xDeck = curve([[0, 0.6], [0.3, 0.84], [0.86, 0.95], [1.6, 0.93], [2.4, 0.92], [3.2, 0.96], [3.685, 0.975], [4.2, 0.95], [L, 0.86]]);
const xWide = (s) => min(1.0, xDeck(s) + 0.028);
const yBot = line([[0, v.hApp], [0.4, v.hApp], [1.3, v.hBelly], [3.2, v.hBelly], [4.1, v.hDep], [L, v.hDep]]);
const RA = r + 0.05; // wheel arch radius
const arch = (s) => {
  for (const z of [aF, aR]) if (abs(s - z) < RA) return r + 0.9 * sqrt(RA * RA - (s - z) * (s - z));
  return 0;
};
const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// The nine points of the cross-section at s. Ahead of the screen the centre line runs below the wings (h < 0), so the
// bonnet is a valley between them.
function ring(s) {
  const yt = yTop(s),
    yd = yDeck(s),
    xd = xDeck(s),
    xw = xWide(s),
    h = yt - yd,
    k = smooth(0.12, 0.34, h),
    ya = arch(s),
    y0 = ya || yBot(s);
  // The nose comes to a blunt point in plan; the tail is cut off square with rounded corners.
  const f = s < 1.0 ? 0.42 + 0.58 * sin((PI / 2) * (s / 1.0)) : L - s < 0.25 ? 0.86 + 0.14 * sin((PI / 2) * ((L - s) / 0.25)) : 1;
  const ys = ya ? ya + 0.015 : y0 + 0.06;
  const y3 = min(max(min(0.56, yd - 0.14), ys + 0.03), yd - 0.05),
    y4 = min(max(yd - 0.09, y3 + 0.02), yd - 0.02);
  const x6 = xd * (0.66 - 0.12 * k);
  return [
    [0, y0],
    [(xw - 0.1) * f, y0],
    [(xw - 0.03) * f, ys],
    [xw * f, y3],
    [(xw - 0.012) * f, y4],
    [xd * f, yd],
    [x6 * f, yd + h * (0.8 + 0.12 * k)],
    [x6 * 0.5 * f, yd + h * (0.96 + 0.03 * k)],
    [0, yt],
  ];
}
// A point on the surface. Between ring points the section is a smooth curve, but the floor (u 0..1) stays flat.
function surf(s, u) {
  const R = ring(s),
    i = max(0, min(7, Math.floor(u))),
    t = u - i;
  if (i === 0) return [R[1][0] * t, R[0][1], F + s];
  const p = (k) => R[max(1, min(8, k))];
  const a = p(i - 1),
    b = p(i),
    c = p(i + 1),
    d = p(i + 2);
  const cr = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
  return [i === 7 && t > 0.999 ? 0 : max(0, cr(0)), cr(1), F + s];
}
function normal(s, u) {
  const e = 2e-3,
    du = new T.Vector3(...surf(s, min(8, u + e))).sub(new T.Vector3(...surf(s, max(0, u - e)))),
    ds = new T.Vector3(...surf(min(L, s + e), u)).sub(new T.Vector3(...surf(max(0, s - e), u)));
  const n = du.cross(ds).normalize();
  if (u > 7.99) n.x = 0;
  return n.normalize();
}
// A patch of the surface as a mesh on both sides of the car (or one side), `off` metres proud of it.
function patch(m, s0, s1, u0, u1, off = 0, sides = [1, -1], ns = 0, nu = 0) {
  ns = ns || max(2, Math.ceil((s1 - s0) / 0.03));
  nu = nu || max(2, Math.ceil((u1 - u0) * 3));
  for (const sx of sides) {
    const pos = [],
      nor = [],
      idx = [];
    for (let i = 0; i <= ns; i++)
      for (let j = 0; j <= nu; j++) {
        const s = s0 + ((s1 - s0) * i) / ns,
          u = u0 + ((u1 - u0) * j) / nu,
          p = surf(s, u),
          n = normal(s, u);
        pos.push(sx * (p[0] + n.x * off), p[1] + n.y * off, p[2] + n.z * off);
        nor.push(sx * n.x, n.y, n.z);
      }
    for (let i = 0; i < ns; i++)
      for (let j = 0; j < nu; j++) {
        const a = i * (nu + 1) + j,
          b = a + 1,
          c = a + nu + 1,
          d = c + 1;
        if (sx > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    solid(m, g);
  }
}
// ---------------------------------------------------------------- body
patch(M.paint, 0, L, 2, 8, 0, [1, -1], 190, 28);
patch(M.carbon, 0, L, 0, 2, 0, [1, -1], 190, 4);
for (const s of [0, L]) {
  const pts = [];
  for (let j = 0; j <= 32; j++) pts.push(surf(s, (j / 32) * 8));
  const c = [0, s === 0 ? 0.28 : 0.55, F + s];
  for (let j = 0; j < 32; j++) both(s === 0 ? M.carbon : M.cabin, s === 0 ? [c, pts[j + 1], pts[j]] : [c, pts[j], pts[j + 1]]);
}
// The canopy: screen, roof panels and fastback are one run of gold glass, edged in titanium.
patch(M.ti, 1.4, 3.96, 6.0, 8, 0.003);
patch(M.glass, 1.44, 2.32, 6.1, 8, 0.007);
patch(M.glass, 2.36, 2.92, 6.1, 8, 0.007);
patch(M.glass, 2.96, 3.92, 6.1, 8, 0.007);
patch(M.ti, 1.72, 3.1, 5.1, 5.97, 0.003);
patch(M.glass, 1.76, 3.06, 5.17, 5.92, 0.007);
// Butterfly door shuts, the bonnet's edges and its vent.
for (const s of [1.6, 2.74]) patch(M.cabin, s, s + 0.007, 2.2, 6.0, 0.0015, [1, -1], 1, 14);
patch(M.cabin, 1.6, 2.74, 2.2, 2.215, 0.0015, [1, -1], 30, 1);
patch(M.cabin, 0.3, 1.38, 5.9, 5.93, 0.0015, [1, -1], 40, 1);
patch(M.carbon, 0.8, 1.1, 7.35, 8, 0.004, [1, -1], 12, 4);
for (let j = 0; j < 4; j++) patch(M.cabin, 0.83 + j * 0.068, 0.86 + j * 0.068, 7.42, 8, 0.008, [1, -1], 1, 4);
// Thin headlamp blades along the leading edge of each wing, and the light bar wrapped round the tail.
patch(M.cabin, 0.05, 0.42, 4.86, 5.22, 0.002, [1, -1], 14, 3);
patch(M.day, 0.07, 0.4, 4.98, 5.1, 0.005, [1, -1], 14, 1);
patch(M.tail, L - 0.2, L - 0.004, 4.72, 4.84, 0.004, [1, -1], 8, 1);
box(M.tail, 0, yDeck(L) - 0.075, F + L + 0.004, 2 * xDeck(L) * 0.86 - 0.04, 0.022, 0.012);
// Air through the wing behind the front wheel, and the barge boards that stand out of the sill there.
patch(M.cabin, aF + RA + 0.06, aF + RA + 0.1, 3.3, 4.7, 0.006, [1, -1], 3, 14);
for (const sx of [-1, 1])
  for (let j = 0; j < 3; j++) box(M.carbon, sx * (xWide(1.5) + 0.012 + j * 0.012), 0.33 + j * 0.03, F + 1.42 + j * 0.05, 0.006, 0.2 + j * 0.04, 0.2, 0, sx * 0.12);
// The duct ahead of each rear wheel.
patch(M.cabin, aR - RA - 0.36, aR - RA - 0.12, 3.9, 4.5, 0.006, [1, -1], 12, 10);
// Dark wells behind the wheels.
box(M.cabin, 0, 0.42, F + aF, 2 * (v.wheels[1].lx - 0.16), 0.3, 2 * RA - 0.04);
box(M.cabin, 0, 0.5, F + aR, 2 * (v.wheels[1].lx - 0.18), 0.38, 2 * RA - 0.04);
// Camera pods where mirrors would be, the charge door, and the thruster ports: one at each corner and one on each flank.
for (const sx of [-1, 1]) {
  const p = surf(1.66, 5.02);
  rod(M.carbon, [sx * p[0], p[1], p[2]], [sx * (p[0] + 0.09), p[1] + 0.03, p[2] + 0.02], 0.009, 6);
  solid(M.carbon, new T.SphereGeometry(0.03, 10, 8).scale(0.6, 0.7, 1.8), sx * (p[0] + 0.1), p[1] + 0.035, p[2] + 0.03);
  for (const s of [0.34, 2.2, L - 0.3]) {
    const q = surf(s, 3.6),
      n = normal(s, 3.6);
    const g = new T.CylinderGeometry(0.032, 0.04, 0.03, 16).rotateZ(-PI / 2);
    const m = new T.Mesh(g);
    m.lookAt(new T.Vector3(sx * n.x, n.y, n.z));
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), new T.Vector3(sx * n.x, n.y, n.z)));
    solid(M.steel, g, sx * q[0], q[1], q[2]);
    const g2 = new T.CylinderGeometry(0.024, 0.024, 0.034, 14).rotateZ(-PI / 2);
    g2.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), new T.Vector3(sx * n.x, n.y, n.z)));
    solid(M.cabin, g2, sx * q[0], q[1], q[2]);
  }
}
// ---------------------------------------------------------------- nose: the intake and the five-element front wing
{
  box(M.cabin, 0, 0.25, F + 0.03, 0.74, 0.12, 0.06);
  for (let j = 0; j < 5; j++) box(M.carbon, 0, v.hApp + 0.03 + j * 0.034, F - 0.012 + j * 0.012, 0.86 - j * 0.05, 0.007, 0.09, -0.25 - j * 0.08);
  for (const sx of [-1, 1]) box(M.carbon, sx * 0.43, v.hApp + 0.1, F + 0.02, 0.008, 0.17, 0.13);
  box(M.carbon, 0, v.hApp + 0.008, F + 0.02, 1.0, 0.012, 0.2); // splitter
}
// ---------------------------------------------------------------- tail: fans, diffuser, nozzles
const fanAt = [];
{
  const z = F + L + 0.004,
    yf = 0.56;
  box(M.carbon, 0, yf, z, 1.5, 0.3, 0.008);
  for (const x of [-0.54, -0.18, 0.18, 0.54]) {
    solid(M.steel, new T.TorusGeometry(0.125, 0.014, 8, 28), x, yf, z + 0.006);
    solid(M.cabin, new T.CylinderGeometry(0.12, 0.12, 0.01, 24).rotateX(PI / 2), x, yf, z - 0.002);
    for (const a of [0, PI / 2]) box(M.steel, x, yf, z + 0.012, 0.24, 0.006, 0.004, 0, 0, a + PI / 4); // guard
    fanAt.push([x, yf, z + 0.004]);
  }
  // Diffuser: carbon strakes under the tail, and the four big nozzles between them.
  const yd = v.hDep + 0.012;
  box(M.carbon, 0, yd + 0.1, z, 1.56, 0.2, 0.01);
  for (let j = 0; j < 7; j++) box(M.carbon, -0.72 + j * 0.24, yd + 0.07, F + L - 0.16, 0.008, 0.14, 0.38);
  for (const x of [-0.6, -0.36, 0.36, 0.6]) {
    solid(M.ti, new T.CylinderGeometry(0.055, 0.035, 0.12, 20, 1, true).rotateX(-PI / 2), x, yd + 0.11, z + 0.04);
    solid(M.cabin, new T.CylinderGeometry(0.034, 0.034, 0.01, 16).rotateX(PI / 2), x, yd + 0.11, z + 0.0);
    solid(M.steel, new T.TorusGeometry(0.055, 0.006, 6, 20), x, yd + 0.11, z + 0.1);
  }
}
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));
const part = (name, build, at) => {
  build();
  const g = Object.assign(new T.Group(), { name });
  const ms = meshes(name);
  if (at) {
    g.position.set(...at);
    for (const m of ms) m.geometry.translate(-at[0], -at[1], -at[2]);
  }
  g.add(...ms);
  body.add(g);
  return g;
};
// ---------------------------------------------------------------- the moving parts (js/gadgets.js)
// Four fan rotors, each on its own node at its hub.
for (const p of fanAt)
  part("Fan", () => {
    for (let j = 0; j < 9; j++) solid(M.ti, new T.BoxGeometry(0.1, 0.03, 0.003).translate(0.062, 0, 0).rotateX(0.5).rotateZ((j * 2 * PI) / 9), p[0], p[1], p[2]);
    solid(M.steel, new T.SphereGeometry(0.03, 12, 8).scale(1, 1, 0.6), p[0], p[1], p[2]);
  }, p);
// Skirts: wear strips along each sill and across the nose and tail, tucked up until the fans run.
part("Skirts", () => {
  const y = v.hBelly + 0.045;
  for (const sx of [-1, 1]) box(M.trim, sx * (xWide(2.3) - 0.07), y, F + (aF + aR) / 2, 0.012, 0.07, aR - aF - 2 * RA - 0.06);
  box(M.trim, 0, y, F + aF + RA + 0.06, 2 * (xWide(1.3) - 0.07), 0.07, 0.012);
  box(M.trim, 0, y, F + aR - RA - 0.06, 2 * (xWide(3.2) - 0.07), 0.07, 0.012);
});
// The rear wing: a blade that lies in the tail until it is wanted, on two struts.
{
  const s = L - 0.2,
    y = yDeck(s) + 0.012;
  part("Wing", () => {
    const g = new T.BoxGeometry(2 * xDeck(s) - 0.16, 0.014, 0.26);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > 0) pos.setY(i, pos.getY(i) * 0.3 + 0.004); // a thin trailing edge
    solid(M.carbon, g, 0, y, F + s);
    for (const sx of [-1, 1]) {
      box(M.carbon, sx * (xDeck(s) - 0.085), y, F + s, 0.01, 0.05, 0.27);
      box(M.steel, sx * 0.5, y - 0.09, F + s - 0.02, 0.018, 0.17, 0.05);
    }
  }, [0, y, F + s - 0.1]);
}

// ---------------------------------------------------------------- wheels: thin twin spokes over big discs
function wheel(tw) {
  const { h } = tyre(K, M, r, tw, { blocks: 64, lug: 0, rimR: 0.71 });
  const lathe = (m, pts, n = 56) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  lathe(M.rim, [[0.71, 0.98], [0.74, 1.0], [0.745, 0.88], [0.69, 0.82], [0.69, -0.95], [0.74, -1.0], [0.71, -0.98], [0.66, -0.9], [0.66, 0.74], [0.71, 0.98]]);
  for (let i = 0; i < 10; i++)
    for (const d of [-0.07, 0.07]) {
      const a = (i * PI) / 5 + d,
        b = (i * PI) / 5 + d * 0.35;
      rod(M.rim, [h * 0.72, r * 0.12 * cos(a), r * 0.12 * sin(a)], [h * 0.84, r * 0.68 * cos(b), r * 0.68 * sin(b)], 0.0075, 5);
    }
  lathe(M.rim, [[0.15, 0.8], [0.15, 0.3], [0.17, 0.3], [0.17, 0.7], [0.11, 0.78], [0, 0.78]], 24);
  lathe(M.ti, [[0.05, 0.8], [0.04, 0.84], [0, 0.84]], 12);
  // Brake disc and caliper behind the spokes.
  lathe(M.disc, [[0.6, 0.18], [0.6, 0.06], [0.2, 0.06], [0.2, 0.18], [0.6, 0.18]], 40);
  solid(M.ti, new T.BoxGeometry(h * 0.5, r * 0.2, r * 0.42).translate(h * 0.12, r * 0.5, 0).rotateX(-0.6));
  const ms = meshes("Wheel");
  for (const m of ms) m.geometry.scale(1 / 0.967, 1 / 0.967, 1 / 0.967);
  const g = new T.Group();
  g.add(...ms);
  return g;
}
{
  const wf = wheel(0.25),
    wr = wheel(0.3);
  for (const [i, wh] of v.wheels.entries()) {
    const node = (i < 2 ? wf : wr).clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
}
await save(root, rig);
