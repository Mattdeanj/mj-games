// node tools/rig-hero/tumbler.mjs : builds client/games/rig-hero/models/tumbler.glb.
// The Tumbler from the Dark Knight films. The hull is lofted through ten cross-sections, flat shaded, so every
// face is an armour facet; plates, glass, flaps and the jet nozzle are laid on those facets. Two front wheels on
// open arms, and a pair of 44 in tyres each side at the back (one wheel node holds each pair).
// Sizes the films published: 15 ft 2 in long, 9 ft 4 in across the rear tyres. The rest is read off its proportions.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI } = Math;
const rig = RIGS.find((r) => r.id === "tumbler"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r,
  [kF, kR] = rig.wheelScale;

const M = {
  paint: mat("Paint", 0x1b1c1f, 0.55, 0.5, { clearcoat: 0.6, clearcoatRoughness: 0.55 }),
  plate: mat("Armour", 0x2a2c30, 0.7, 0.42),
  glass: mat("Glass", 0x0b1014, 0.4, 0.05, { transparent: true, opacity: 0.96 }),
  trim: mat("Trim", 0x101113, 0.2, 0.7),
  rubber: mat("Rubber", 0x1a1a1c, 0, 0.92),
  steel: mat("Gunmetal", 0x3b3e43, 0.75, 0.4),
  alloy: mat("Alloy", 0x8d9298, 0.9, 0.32),
  rim: mat("Rim", 0x232427, 0.7, 0.4),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.4 }),
  burn: mat("Afterburner", 0x2a1206, 0.3, 0.5, { emissive: 0xff6a1a, emissiveIntensity: 0.9 }),
  cabin: mat("Cabin", 0x0c0d0e, 0, 0.9),
};
const flatLine = line([[0, 1], [L, 1]]);
const K = kit({ F, yU: flatLine, xU: flatLine, yC: flatLine, xC: flatLine });
const { flat, both, solid, box, rod, meshes } = K;

// ---------------------------------------------------------------- the hull
// Each section, from the keel round to the spine: keel, bottom edge, chine, shoulder, top edge, spine.
const yA = v.hApp,
  yD = v.hDep,
  yB = v.hBelly;
const SEC = [
  [0.0, [[0, yA], [0.2, yA], [0.26, 0.6], [0.24, 0.7], [0.12, 0.75], [0, 0.77]]],
  [0.16, [[0, yA], [0.26, yA], [0.33, 0.62], [0.31, 0.77], [0.15, 0.84], [0, 0.86]]],
  [aF, [[0, 0.4], [0.3, 0.4], [0.42, 0.6], [0.4, 0.85], [0.2, 0.94], [0, 0.96]]],
  [1.3, [[0, yB], [0.45, yB], [0.62, 0.58], [0.6, 0.93], [0.3, 1.03], [0, 1.05]]],
  [1.75, [[0, yB], [0.6, yB], [1.06, 0.55], [1.1, 0.95], [0.44, 1.29], [0, 1.31]]],
  [2.1, [[0, yB], [0.62, yB], [1.13, 0.55], [1.16, 1.0], [0.5, 1.48], [0, rig.roof]]],
  [2.88, [[0, yB], [0.62, yB], [1.12, 0.58], [1.13, 1.05], [0.48, 1.45], [0, 1.47]]],
  [3.04, [[0, 0.4], [0.4, 0.4], [0.47, 0.6], [0.47, 1.05], [0.4, 1.36], [0, 1.38]]],
  [4.2, [[0, 0.6], [0.38, 0.6], [0.46, 0.7], [0.46, 1.0], [0.38, 1.16], [0, 1.18]]],
  [4.45, [[0, yD], [0.37, yD], [0.44, 0.72], [0.44, 0.97], [0.36, 1.1], [0, 1.12]]],
  [L, [[0, yD], [0.36, yD], [0.42, 0.72], [0.42, 0.95], [0.34, 1.05], [0, 1.06]]],
];
const P = (k, i) => [SEC[k][1][i][0], SEC[k][1][i][1], F + SEC[k][0]];
for (let k = 0; k < SEC.length - 1; k++)
  for (let i = 0; i < 5; i++) {
    const a = P(k, i),
      b = P(k, i + 1),
      c = P(k + 1, i + 1),
      d = P(k + 1, i);
    // Two triangles per facet, split the way that keeps the armour creases running back and out.
    both(M.paint, [a, b, c]);
    both(M.paint, [a, c, d]);
  }
// Close the nose and the tail.
for (const k of [0, SEC.length - 1]) {
  const pts = SEC[k][1].map((_, i) => P(k, i));
  const fan = k === 0 ? pts.slice().reverse() : pts;
  for (let i = 1; i < fan.length - 1; i++) both(M.paint, [fan[0], fan[i], fan[i + 1]]);
}

// A point on a hull facet: between sections k and k+1 (u 0..1 along the rig), between ring points i and i+1 (t 0..1).
const lerp = (a, b, t) => a.map((x, j) => x + (b[j] - x) * t);
const on = (k, i, u, t) => lerp(lerp(P(k, i), P(k, i + 1), t), lerp(P(k + 1, i), P(k + 1, i + 1), t), u);
// A plate laid on a facet, proud by `off`, with its edges walled back to the hull. corners: [u, t] in order.
function plate(m, k, i, corners, off = 0.02) {
  const base = corners.map(([u, t]) => on(k, i, u, t));
  let pts = base;
  // Make the winding face outward: outward is up for the top facets, out for the sides, down for the bottom.
  const out = new T.Vector3(i >= 1 ? 0.6 : 0, i >= 3 ? 1 : i === 0 ? -1 : 0.1, 0).normalize();
  const nn = new T.Vector3(...base[1]).sub(new T.Vector3(...base[0])).cross(new T.Vector3(...base[2]).sub(new T.Vector3(...base[0]))).normalize();
  if (nn.dot(out) < 0) pts = base.slice().reverse();
  const N = new T.Vector3(...pts[1]).sub(new T.Vector3(...pts[0])).cross(new T.Vector3(...pts[2]).sub(new T.Vector3(...pts[0]))).normalize();
  const up = pts.map((p) => [p[0] + N.x * off, p[1] + N.y * off, p[2] + N.z * off]);
  both(m, up);
  for (let j = 0; j < pts.length; j++) {
    const q = (j + 1) % pts.length;
    both(m, [pts[j], pts[q], up[q], up[j]]);
  }
}

// ---------------------------------------------------------------- armour, glass and lamps
// Nose plates and the split prow.
plate(M.plate, 0, 4, [[0.15, 0.1], [0.95, 0.1], [0.95, 0.9], [0.15, 0.9]], 0.015);
plate(M.plate, 1, 4, [[0.08, 0.12], [0.92, 0.12], [0.92, 0.92], [0.08, 0.92]], 0.018);
plate(M.plate, 1, 3, [[0.1, 0.15], [0.9, 0.15], [0.9, 0.9], [0.1, 0.9]], 0.015);
plate(M.plate, 2, 4, [[0.06, 0.1], [0.9, 0.1], [0.9, 0.95], [0.06, 0.95]], 0.02);
plate(M.plate, 2, 3, [[0.08, 0.1], [0.92, 0.1], [0.92, 0.92], [0.08, 0.92]], 0.018);
plate(M.plate, 2, 2, [[0.1, 0.15], [0.9, 0.15], [0.9, 0.9], [0.1, 0.9]], 0.015);
// Headlamps: two stacked pairs low on the nose cheeks.
for (const [u, t] of [[0.35, 0.3], [0.35, 0.68]]) plate(M.day, 0, 2, [[u, t - 0.12], [u + 0.45, t - 0.12], [u + 0.45, t + 0.12], [u, t + 0.12]], 0.012);
plate(M.trim, 0, 2, [[0.25, 0.05], [0.9, 0.05], [0.9, 0.95], [0.25, 0.95]], 0.006);
// Windscreen: a pane each side of the spine, and the small side lights on the shoulder slope.
plate(M.glass, 3, 4, [[0.2, 0.14], [1.0, 0.1], [1.0, 0.9], [0.2, 0.82]], 0.012);
plate(M.glass, 4, 4, [[0.0, 0.1], [0.7, 0.14], [0.7, 0.9], [0.0, 0.9]], 0.012);
plate(M.trim, 3, 4, [[0.1, 0.06], [1.0, 0.04], [1.0, 0.96], [0.1, 0.9]], 0.004);
plate(M.trim, 4, 4, [[0.0, 0.04], [0.78, 0.08], [0.78, 0.96], [0.0, 0.96]], 0.004);
plate(M.glass, 4, 3, [[0.3, 0.45], [0.95, 0.3], [0.95, 0.88], [0.3, 0.88]], 0.012);
plate(M.trim, 4, 3, [[0.22, 0.38], [1.0, 0.22], [1.0, 0.94], [0.22, 0.94]], 0.004);
// Cabin roof, shoulder and flank armour.
plate(M.plate, 5, 4, [[0.05, 0.08], [0.95, 0.08], [0.95, 0.95], [0.05, 0.95]], 0.025);
plate(M.plate, 5, 3, [[0.06, 0.1], [0.5, 0.1], [0.5, 0.9], [0.06, 0.9]], 0.022);
plate(M.plate, 5, 3, [[0.56, 0.1], [0.95, 0.1], [0.95, 0.9], [0.56, 0.9]], 0.022);
plate(M.plate, 3, 3, [[0.1, 0.12], [0.95, 0.12], [0.95, 0.9], [0.1, 0.9]], 0.02);
plate(M.plate, 4, 2, [[0.1, 0.15], [0.95, 0.15], [0.95, 0.88], [0.1, 0.88]], 0.02);
plate(M.plate, 5, 2, [[0.05, 0.14], [0.45, 0.14], [0.45, 0.88], [0.05, 0.88]], 0.02);
// Flank intake: a dark slot with vanes.
plate(M.cabin, 5, 2, [[0.52, 0.2], [0.95, 0.2], [0.95, 0.82], [0.52, 0.82]], 0.006);
for (let j = 0; j < 4; j++) plate(M.steel, 5, 2, [[0.54, 0.26 + j * 0.14], [0.93, 0.26 + j * 0.14], [0.93, 0.33 + j * 0.14], [0.54, 0.33 + j * 0.14]], 0.02);
plate(M.plate, 3, 2, [[0.1, 0.15], [0.9, 0.15], [0.9, 0.88], [0.1, 0.88]], 0.018);
// Engine deck between the rear tyres.
plate(M.plate, 7, 4, [[0.05, 0.1], [0.5, 0.1], [0.5, 0.95], [0.05, 0.95]], 0.02);
plate(M.plate, 7, 4, [[0.55, 0.1], [0.97, 0.1], [0.97, 0.95], [0.55, 0.95]], 0.02);
plate(M.plate, 7, 3, [[0.05, 0.15], [0.95, 0.15], [0.95, 0.9], [0.05, 0.9]], 0.015);
// Vents on the engine deck.
for (let j = 0; j < 5; j++) plate(M.cabin, 7, 4, [[0.1 + j * 0.075, 0.25], [0.15 + j * 0.075, 0.25], [0.15 + j * 0.075, 0.8], [0.1 + j * 0.075, 0.8]], 0.024);

// ---------------------------------------------------------------- pods, wings and flaps round the rear tyres
const zR = F + aR,
  rr = r * kR, // drawn rear tyre radius
  topR = 2 * rr;
{
  // Mudguard plates over each rear pair, cranked like the film car's: a front plate rising from the pod, a top plate, a rear lip.
  const x0 = 0.5,
    x1 = 1.4;
  const g = [
    [[x0, 1.06, F + 2.9], [x1 - 0.05, 0.98, F + 2.9], [x1, topR + 0.1, zR - 0.42], [x0, topR + 0.2, zR - 0.42]],
    [[x0, topR + 0.2, zR - 0.42], [x1, topR + 0.1, zR - 0.42], [x1, topR + 0.07, zR + 0.36], [x0, topR + 0.17, zR + 0.36]],
    [[x0, topR + 0.17, zR + 0.36], [x1, topR + 0.07, zR + 0.36], [x1 - 0.06, topR - 0.1, zR + 0.74], [x0, topR - 0.02, zR + 0.74]],
  ];
  for (const q of g) {
    both(M.paint, q);
    both(M.paint, q.map((p) => [p[0], p[1] - 0.035, p[2]]).reverse());
    for (let j = 0; j < 4; j++) {
      const a = q[j],
        b = q[(j + 1) % 4];
      both(M.paint, [a, [a[0], a[1] - 0.035, a[2]], [b[0], b[1] - 0.035, b[2]], b]);
    }
  }
  // Armour on the top plate and its hinge line.
  both(M.plate, [[x0 + 0.06, topR + 0.215, zR - 0.36], [x1 - 0.06, topR + 0.125, zR - 0.36], [x1 - 0.06, topR + 0.095, zR + 0.3], [x0 + 0.06, topR + 0.185, zR + 0.3]]);
  for (const sx of [-1, 1]) rod(M.steel, [sx * x0, topR + 0.2, zR - 0.42], [sx * x1, topR + 0.1, zR - 0.42], 0.016, 6);
  // The rear flaps: three a side, fanned, standing off the tail.
  for (const sx of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const x = sx * (0.6 + j * 0.27),
        tilt = -0.55 - j * 0.12;
      const f = new T.BoxGeometry(0.24, 0.025, 0.5).rotateX(tilt).rotateZ(-sx * 0.1);
      solid(M.plate, f, x, topR + 0.2 - j * 0.03, zR + 0.62);
      rod(M.steel, [x, topR - 0.02, zR + 0.5], [x, topR + 0.16 - j * 0.03, zR + 0.56], 0.012, 6);
    }
  // Top wing across the spine, on two posts.
  box(M.paint, 0, 1.33, F + 4.28, 0.82, 0.03, 0.34, -0.2);
  box(M.plate, 0, 1.347, F + 4.28, 0.7, 0.012, 0.26, -0.2);
  for (const sx of [-1, 1]) rod(M.steel, [sx * 0.28, 1.14, F + 4.22], [sx * 0.28, 1.32, F + 4.3], 0.018, 6);
}
// ---------------------------------------------------------------- tail: the jet nozzle and lamps
{
  const zT = F + L;
  solid(M.steel, new T.CylinderGeometry(0.2, 0.24, 0.34, 20, 1, true).rotateX(PI / 2), 0, 0.86, zT + 0.05);
  solid(M.alloy, new T.TorusGeometry(0.2, 0.014, 6, 20), 0, 0.86, zT + 0.22);
  solid(M.burn, new T.CircleGeometry(0.19, 20), 0, 0.86, zT + 0.04);
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4;
    solid(M.steel, new T.BoxGeometry(0.012, 0.19, 0.2).rotateZ(a), 0.1 * Math.cos(a + PI / 2), 0.86 + 0.1 * Math.sin(a + PI / 2), zT + 0.1);
  }
  for (const sx of [-1, 1]) {
    box(M.tail, sx * 0.34, 1.0, zT + 0.004, 0.08, 0.035, 0.01);
    box(M.tail, sx * 0.34, 0.94, zT + 0.004, 0.08, 0.02, 0.01);
    // Exhaust stubs beside the nozzle.
    rod(M.steel, [sx * 0.3, 0.78, zT - 0.1], [sx * 0.3, 0.78, zT + 0.08], 0.035, 8);
  }
  box(M.alloy, 0, 0.71, zT + 0.004, 0.3, 0.07, 0.004); // number plate, for the sake of the law
}
// ---------------------------------------------------------------- front arms
for (const sx of [-1, 1]) {
  const hub = [sx * (v.wheels[1].lx - 0.2), r * kF, F + aF],
    hi = [sx * 0.4, 0.84, 0],
    lo = [sx * 0.41, 0.52, 0];
  for (const dz of [-0.22, 0.2]) {
    rod(M.steel, [hi[0], hi[1], F + aF + dz], [hub[0], hub[1] + 0.13, hub[2]], 0.024, 8);
    rod(M.steel, [lo[0], lo[1], F + aF + dz * 1.3], [hub[0], hub[1] - 0.14, hub[2]], 0.03, 8);
  }
  rod(M.alloy, [sx * 0.4, 0.7, F + aF - 0.26], [hub[0], hub[1], hub[2] - 0.12], 0.014, 6); // steering link
  rod(M.steel, [hub[0], hub[1] - 0.16, hub[2]], [hub[0], hub[1] + 0.16, hub[2]], 0.035, 8); // upright
  // Long-travel damper leaning in to the top of the nose.
  rod(M.alloy, [sx * 0.33, 0.93, F + aF + 0.06], [hub[0] - sx * 0.08, hub[1] - 0.1, hub[2] + 0.02], 0.03, 10);
  rod(M.trim, [sx * 0.33, 0.93, F + aF + 0.06], [sx * (0.33 + (Math.abs(hub[0]) - 0.41) * 0.5), (0.93 + hub[1] - 0.1) / 2, F + aF + 0.04], 0.045, 10);
}
// Belly pan under the cabin.
box(M.steel, 0, yB + 0.012, F + 2.1, 1.0, 0.02, 1.4);

const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

// ---------------------------------------------------------------- wheels
// Every wheel node is built at the driving model's radius; the game draws the fronts at kF and the rears at kR
// of that (rigs.js wheelScale), so widths and offsets here are divided by those.
function centre(h, deep) {
  const { solid: put } = K;
  const lathe = (m, pts, n = 48) => put(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  lathe(M.rim, [[0.5, 0.98], [0.53, 1.0], [0.535, 0.86], [0.47, 0.8], [0.47, -0.95], [0.53, -1.0], [0.5, -0.98], [0.43, -0.9], [0.43, 0.7], [0.5, 0.98]]);
  lathe(M.rim, [[0.47, 0.8], [0.4, deep + 0.1], [0.2, deep], [0, deep]], 32);
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    put(M.cabin, new T.CylinderGeometry(r * 0.05, r * 0.05, 0.012, 10).rotateZ(PI / 2).translate(h * (deep + 0.06), r * 0.3 * Math.cos(a), r * 0.3 * Math.sin(a)));
    put(M.alloy, new T.CylinderGeometry(0.012, 0.012, 0.02, 6).rotateZ(PI / 2).translate(h * deep + 0.01, r * 0.13 * Math.cos(a), r * 0.13 * Math.sin(a)));
  }
  put(M.steel, new T.CylinderGeometry(r * 0.09, r * 0.1, 0.04, 16).rotateZ(-PI / 2), h * deep + 0.02, 0, 0);
}
function frontWheel() {
  const { h } = tyre(K, M, r, 0.31 / kF, { blocks: 36, rimR: 0.52 });
  centre(h, 0.35);
  return meshes("Wheel");
}
function rearPair() {
  const g = new T.Group(),
    tw = 0.44 / kR,
    off = 0.24 / kR;
  for (const s of [-1, 1]) {
    const { h } = tyre(K, M, r, tw, { blocks: 22, lug: 2, rimR: 0.5 });
    centre(h, s > 0 ? 0.1 : 0.5);
    for (const m of meshes("Wheel")) {
      m.geometry.translate(s * off, 0, 0);
      g.add(m);
    }
  }
  return g;
}
{
  const front = new T.Group();
  for (const m of frontWheel()) front.add(m);
  const rear = rearPair();
  for (const [i, wh] of v.wheels.entries()) {
    const node = (i < 2 ? front : rear).clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
}
await save(root, rig);
