// node tools/rig-hero/db5.mjs : builds client/games/rig-hero/models/aston-db5.glb.
// James Bond's Aston Martin DB5. The body is one smooth surface, surf(s, u): s is metres back from the nose and u runs
// round the right-hand half of a cross-section, from the keel (0) by the sill (2), the widest point (3), the bonnet
// edge or window sill (5) and the roof edge (6) to the centre line (8). Glass, the roof hatch and the door lines are
// patches of the same surface, stood a few millimetres off it. The gadget parts are separate named nodes inside Body
// (Shield, Rams, Guns, Minis, Hatch, Passenger, PlateF, PlateR, and a Slasher in each wheel) that js/gadgets.js hides,
// shows and moves.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI, sqrt, max, min, abs } = Math;
const rig = RIGS.find((r) => r.id === "aston-db5"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r;

const M = {
  paint: mat("Paint", 0xb9bdc0, 0.75, 0.3, { clearcoat: 1, clearcoatRoughness: 0.06 }),
  glass: mat("Glass", 0x0d1418, 0.5, 0.04, { transparent: true, opacity: 0.94 }),
  trim: mat("Trim", 0x0e0f10, 0.2, 0.7),
  rubber: mat("Rubber", 0x161617, 0, 0.92),
  steel: mat("Gunmetal", 0x3a3d42, 0.8, 0.38),
  alloy: mat("Chrome", 0xdfe3e6, 1, 0.12),
  rim: mat("Rim", 0xcfd3d6, 1, 0.18),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  amber: mat("Amber", 0xff9a1a, 0.1, 0.3, { emissive: 0xff8a10, emissiveIntensity: 0.4 }),
  day: mat("Daylight", 0xf4f1e4, 0.1, 0.2, { emissive: 0xfff2d0, emissiveIntensity: 2.2 }),
  cabin: mat("Cabin", 0x0a0a0b, 0, 0.9),
  suit: mat("Suit", 0x15161a, 0.1, 0.6),
  skin: mat("Skin", 0x9a7a62, 0, 0.8),
  leather: mat("Leather", 0x3a1d14, 0, 0.6),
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
const yTop = curve([[0, 0.63], [0.2, 0.74], [0.6, 0.85], [1.2, 0.925], [1.72, 0.95], [1.9, 1.07], [2.3, 1.31], [2.6, 1.35], [3.0, 1.3], [3.5, 1.13], [4.0, 0.93], [4.4, 0.83], [L, 0.76]]);
const yDeck = curve([[0, 0.61], [0.3, 0.72], [0.9, 0.81], [1.7, 0.86], [2.6, 0.86], [3.4, 0.86], [4.0, 0.84], [4.4, 0.79], [L, 0.73]]);
const xDeck = curve([[0, 0.56], [0.3, 0.7], [0.9, 0.76], [1.7, 0.78], [2.6, 0.79], [3.4, 0.77], [4.2, 0.68], [L, 0.56]]);
const xWide = curve([[0, 0.62], [0.3, 0.78], [0.9, 0.84], [2.5, 0.84], [3.4, 0.84], [4.2, 0.76], [L, 0.62]]);
const yBot = line([[0, v.hApp], [0.45, v.hApp], [1.36, v.hBelly], [2.9, v.hBelly], [3.86, v.hDep], [L, v.hDep]]);
const RA = r + 0.05; // wheel arch radius
const arch = (s) => {
  for (const z of [aF, aR]) if (abs(s - z) < RA) return r + 0.9 * sqrt(RA * RA - (s - z) * (s - z));
  return 0;
};
const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// The nine points of the cross-section at s.
function ring(s) {
  const yt = yTop(s),
    yd = yDeck(s),
    xd = xDeck(s),
    xw = xWide(s),
    h = max(0.02, yt - yd),
    k = smooth(0.15, 0.4, h),
    ya = arch(s),
    y0 = ya || yBot(s);
  // The corners of the car are rounded in plan: the section narrows over the last few centimetres at each end.
  const e = min(s, L - s),
    f = e < 0.3 ? 0.74 + 0.26 * Math.sin((PI / 2) * (e / 0.3)) : 1;
  const ys = ya ? ya + 0.015 : y0 + 0.06;
  const y3 = min(max(min(0.56, yd - 0.14), ys + 0.03), yd - 0.05),
    y4 = min(max(yd - 0.09, y3 + 0.02), yd - 0.02);
  const x6 = xd * (0.62 + 0.14 * k);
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
patch(M.paint, 0, L, 2, 8, 0, [1, -1], 180, 24);
patch(M.trim, 0, L, 0, 2, 0, [1, -1], 180, 4);
// Nose and tail faces.
for (const s of [0, L]) {
  const pts = [];
  for (let j = 0; j <= 32; j++) pts.push(surf(s, (j / 32) * 8));
  const c = [0, 0.5, F + s];
  for (let j = 0; j < 32; j++) {
    const q = s === 0 ? [c, pts[j + 1], pts[j]] : [c, pts[j], pts[j + 1]];
    both(M.paint, q);
  }
}
// Glass: windscreen, door and quarter windows, the fastback's rear screen. Chrome frames round them.
patch(M.alloy, 1.82, 2.34, 6.02, 8, 0.004);
patch(M.glass, 1.85, 2.31, 6.12, 8, 0.008);
patch(M.alloy, 2.0, 3.36, 5.12, 5.96, 0.004);
patch(M.glass, 2.03, 2.72, 5.2, 5.9, 0.008);
patch(M.glass, 2.78, 3.32, 5.22, 5.86, 0.008);
patch(M.alloy, 3.14, 3.86, 6.1, 8, 0.004);
patch(M.glass, 3.18, 3.82, 6.2, 8, 0.008);
// Door shut lines, bonnet and boot shuts, and the wing vent with its chrome strake.
for (const s of [1.74, 2.76]) patch(M.cabin, s, s + 0.008, 2.2, 5.1, 0.0015, [1, -1], 1, 12);
patch(M.cabin, 0.3, 1.66, 5.5, 5.53, 0.0015, [1, -1], 40, 1);
patch(M.cabin, 1.66, 1.668, 5.5, 8, 0.0015, [1, -1], 1, 10);
patch(M.cabin, 3.92, 3.928, 5.4, 8, 0.0015, [1, -1], 1, 10);
patch(M.cabin, 1.3, 1.62, 3.5, 4.3, 0.002);
patch(M.alloy, 1.28, 1.64, 3.86, 3.94, 0.006, [1, -1], 8, 1);
patch(M.alloy, 2.6, 2.72, 4.55, 4.66, 0.012, [1, -1], 3, 1); // door handles
// Sill trim and the bonnet scoop.
patch(M.alloy, aF + RA + 0.02, aR - RA - 0.02, 2.25, 2.4, 0.004, [1, -1], 30, 1);
patch(M.paint, 0.66, 1.4, 7.25, 8, 0.016, [1, -1], 12, 4);
box(M.cabin, 0, yTop(0.66) + 0.008, F + 0.655, 0.3, 0.016, 0.01);
// Dark wells behind the wheels, so nothing shows through the arches.
for (const z of [aF, aR]) box(M.cabin, 0, 0.5, F + z, 2 * (v.wheels[1].lx - 0.14), 0.36, 2 * RA - 0.04);

// ---------------------------------------------------------------- nose
{
  const z = F - 0.004;
  // The grille: a wide low mouth with a raised centre, chrome surround and bars.
  box(M.cabin, 0, 0.47, z, 0.66, 0.13, 0.01);
  box(M.cabin, 0, 0.555, z, 0.34, 0.06, 0.01);
  for (let j = 0; j < 6; j++) box(M.alloy, 0, 0.42 + j * 0.022, z - 0.006, 0.64, 0.005, 0.006);
  for (let j = 0; j < 9; j++) box(M.alloy, -0.28 + j * 0.07, 0.47, z - 0.007, 0.005, 0.125, 0.006);
  rod(M.alloy, [-0.34, 0.405, z - 0.006], [0.34, 0.405, z - 0.006], 0.009, 6);
  rod(M.alloy, [-0.18, 0.59, z - 0.006], [0.18, 0.59, z - 0.006], 0.009, 6);
  for (const sx of [-1, 1]) {
    rod(M.alloy, [sx * 0.34, 0.405, z - 0.006], [sx * 0.34, 0.535, z - 0.006], 0.009, 6);
    rod(M.alloy, [sx * 0.34, 0.535, z - 0.006], [sx * 0.18, 0.59, z - 0.006], 0.009, 6);
    // Headlamps under their cowls, and the side and indicator lamps the guns hide behind.
    solid(M.alloy, new T.TorusGeometry(0.088, 0.012, 8, 24), sx * 0.49, 0.6, z - 0.004);
    solid(M.day, new T.SphereGeometry(0.084, 20, 10, 0, PI * 2, 0, PI / 2).rotateX(-PI / 2).scale(1, 1, 0.4), sx * 0.49, 0.6, z);
    solid(M.amber, new T.CylinderGeometry(0.03, 0.03, 0.012, 14).rotateX(PI / 2), sx * 0.5, 0.455, z);
    solid(M.alloy, new T.TorusGeometry(0.031, 0.005, 6, 14), sx * 0.5, 0.455, z - 0.004);
  }
  // Front bumper: a slim chrome blade (its over-riders are the rams).
  solid(M.alloy, new T.CapsuleGeometry(0.03, 1.3, 4, 10).rotateZ(PI / 2).scale(1, 1.3, 0.9), 0, 0.36, F - 0.06);
  for (const sx of [-1, 1]) rod(M.steel, [sx * 0.4, 0.36, F - 0.05], [sx * 0.4, 0.36, F + 0.1], 0.015, 6);
}
// ---------------------------------------------------------------- tail
{
  const z = F + L + 0.004;
  for (const sx of [-1, 1]) {
    // Three round lamps a side on a chrome plinth: red, amber, red.
    box(M.alloy, sx * 0.47, 0.6, z, 0.1, 0.24, 0.008);
    for (const [dy, m] of [[0.075, M.tail], [0, M.amber], [-0.075, M.tail]]) solid(m, new T.SphereGeometry(0.032, 12, 8, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.5), sx * 0.47, 0.6 + dy, z + 0.004);
    rod(M.alloy, [sx * 0.26, v.hDep + 0.035, F + L - 0.2], [sx * 0.26, v.hDep + 0.035, F + L + 0.07], 0.028, 10); // exhausts
    rod(M.cabin, [sx * 0.26, v.hDep + 0.035, F + L + 0.05], [sx * 0.26, v.hDep + 0.035, F + L + 0.072], 0.022, 10);
    box(M.alloy, sx * 0.3, 0.42, F + L + 0.075, 0.05, 0.14, 0.06); // rear over-riders
    rod(M.steel, [sx * 0.4, 0.4, F + L - 0.1], [sx * 0.4, 0.4, F + L + 0.05], 0.015, 6);
  }
  solid(M.alloy, new T.CapsuleGeometry(0.03, 1.3, 4, 10).rotateZ(PI / 2).scale(1, 1.3, 0.9), 0, 0.4, F + L + 0.06);
  box(M.alloy, 0, 0.69, z, 0.3, 0.02, 0.012); // boot handle
}
// Wing mirror and wipers.
{
  const p = surf(1.9, 5.05);
  rod(M.alloy, [p[0], p[1], p[2]], [p[0] + 0.07, p[1] + 0.05, p[2]], 0.008, 6);
  solid(M.alloy, new T.SphereGeometry(0.045, 12, 8).scale(0.7, 0.8, 1), p[0] + 0.09, p[1] + 0.07, p[2]);
  for (const x of [-0.3, 0.2]) rod(M.cabin, [x, yTop(1.8) + 0.012, F + 1.8], [x + 0.3, yTop(1.86) - 0.02, F + 1.86], 0.006, 5);
}
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));
const part = (name, build) => {
  build();
  const g = Object.assign(new T.Group(), { name });
  g.add(...meshes(name));
  body.add(g);
  return g;
};

// ---------------------------------------------------------------- the gadgets (js/gadgets.js moves these)
// Rear bulletproof shield: a steel plate that rises out of the boot lid behind the rear screen.
part("Shield", () => {
  box(M.steel, 0, 0.6, F + 3.98, 0.94, 0.46, 0.02);
  for (const sx of [-1, 1]) box(M.trim, sx * 0.44, 0.6, F + 3.995, 0.03, 0.46, 0.012);
});
// Front over-riders on rams.
part("Rams", () => {
  for (const sx of [-1, 1]) {
    box(M.alloy, sx * 0.3, 0.38, F - 0.09, 0.055, 0.15, 0.07);
    rod(M.steel, [sx * 0.3, 0.38, F - 0.06], [sx * 0.3, 0.38, F + 0.36], 0.02, 8);
  }
});
// Machine guns behind the indicator lamps, and the later car's miniguns behind the headlamps.
part("Guns", () => {
  for (const sx of [-1, 1]) {
    rod(M.steel, [sx * 0.5, 0.455, F + 0.05], [sx * 0.5, 0.455, F - 0.24], 0.013, 8);
    rod(M.trim, [sx * 0.5, 0.455, F - 0.2], [sx * 0.5, 0.455, F - 0.25], 0.017, 8);
  }
});
part("Minis", () => {
  for (const sx of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3;
      rod(M.steel, [sx * 0.49 + 0.034 * Math.cos(a), 0.6 + 0.034 * Math.sin(a), F + 0.04], [sx * 0.49 + 0.034 * Math.cos(a), 0.6 + 0.034 * Math.sin(a), F - 0.26], 0.009, 6);
    }
    solid(M.trim, new T.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(PI / 2), sx * 0.49, 0.6, F - 0.12);
    solid(M.trim, new T.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateX(PI / 2), sx * 0.49, 0.6, F - 0.24);
  }
});
// The roof panel over the passenger seat, and the passenger who leaves through it.
const PX = -0.34,
  PZ = 2.62;
part("Hatch", () => patch(M.paint, 2.36, 2.9, 6.25, 7.75, 0.006, [-1]));
part("Passenger", () => {
  box(M.leather, PX, 0.78, F + PZ + 0.2, 0.4, 0.62, 0.09);
  box(M.leather, PX, 0.5, F + PZ, 0.4, 0.08, 0.42);
  rod(M.suit, [PX, 0.56, F + PZ + 0.1], [PX, 0.98, F + PZ + 0.12], 0.14, 10);
  solid(M.skin, new T.SphereGeometry(0.1, 12, 10), PX, 1.14, F + PZ + 0.1);
  for (const sx of [-1, 1]) {
    rod(M.suit, [PX + sx * 0.17, 0.92, F + PZ + 0.1], [PX + sx * 0.26, 1.3, F + PZ + 0.02], 0.045, 8); // arms thrown up
    rod(M.suit, [PX + sx * 0.09, 0.56, F + PZ + 0.05], [PX + sx * 0.1, 0.54, F + PZ - 0.34], 0.06, 8);
  }
});
// Number plates: each on its own node and material so the game can turn it and change what it says.
for (const [name, z, ry] of [["PlateF", F - 0.1, PI], ["PlateR", F + L + 0.012, 0]]) {
  const m = new T.Mesh(new T.PlaneGeometry(0.46, 0.11), new T.MeshStandardMaterial({ name: "Plate", color: 0x111111, roughness: 0.5, side: T.DoubleSide }));
  m.name = name;
  m.position.set(0, name === "PlateF" ? 0.3 : 0.52, z);
  m.rotation.y = ry;
  body.add(m);
}

// ---------------------------------------------------------------- wire wheels
function wheel() {
  const tw = 0.175,
    { h } = tyre(K, M, r, tw, { blocks: 56, lug: 0, rimR: 0.6 });
  const lathe = (m, pts, n = 48) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  lathe(M.rim, [[0.6, 0.98], [0.63, 1.0], [0.635, 0.86], [0.57, 0.8], [0.57, -0.95], [0.63, -1.0], [0.6, -0.98], [0.53, -0.9], [0.53, 0.7], [0.6, 0.98]]);
  // Seventy-two wire spokes in two crossed layers, from the hub shell to the rim.
  for (let i = 0; i < 36; i++)
    for (const [lay, x0, x1] of [[1, 0.75, 0.35], [-1, 0.2, 0.3]]) {
      const a = (i * PI) / 18 + (lay > 0 ? 0 : PI / 36),
        b = a + lay * 0.5;
      rod(M.rim, [h * x0, r * 0.13 * Math.cos(a), r * 0.13 * Math.sin(a)], [h * x1, r * 0.56 * Math.cos(b), r * 0.56 * Math.sin(b)], 0.0035, 4);
    }
  lathe(M.rim, [[0.14, 0.9], [0.13, 0.1], [0.16, 0.1], [0.16, 0.8], [0.1, 0.95], [0, 0.95]], 20);
  lathe(M.cabin, [[0.5, -0.2], [0.3, -0.25], [0, -0.25]], 20); // brake drum behind the wires
  // Two-eared knock-off spinner.
  solid(M.alloy, new T.ConeGeometry(r * 0.09, 0.05, 12).rotateZ(-PI / 2), h * 0.95 + 0.025, 0, 0);
  for (const s of [-1, 1]) solid(M.alloy, new T.BoxGeometry(0.02, 0.016, r * 0.2).translate(h * 0.95 + 0.01, 0, s * r * 0.14));
  const ms = meshes("Wheel");
  for (const m of ms) m.geometry.scale(1 / 0.967, 1 / 0.967, 1 / 0.967);
  // The tyre slasher: a three-bladed cutter that winds out of the hub.
  const g = new T.Group();
  g.add(...ms);
  rod(M.alloy, [h, 0, 0], [h + 0.3, 0, 0], 0.012, 8);
  for (let j = 0; j < 3; j++) {
    const a = (j * 2 * PI) / 3;
    solid(M.alloy, new T.BoxGeometry(0.22, 0.004, 0.05).translate(h + 0.17, 0.027, 0).rotateX(a));
  }
  solid(M.alloy, new T.ConeGeometry(0.02, 0.06, 8).rotateZ(-PI / 2), h + 0.33, 0, 0);
  const sl = Object.assign(new T.Group(), { name: "Slasher" });
  sl.add(...meshes("Slasher"));
  g.add(sl);
  return g;
}
{
  const w = wheel();
  for (const [i, wh] of v.wheels.entries()) {
    const node = w.clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
}
await save(root, rig);
