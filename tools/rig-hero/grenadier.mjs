// node tools/rig-hero/grenadier.mjs : builds client/games/rig-hero/models/ineos-grenadier.glb.
// The Ineos Grenadier Station Wagon, built with the panel method of bodykit.mjs: a square body with a
// clamshell bonnet between flat-topped wings, an upright screen, barn doors split 30/70 at the back with the
// spare on the wide one and a ladder on the narrow one, round lamps, steel wheels and the black rails along the doors.
import { T, kit, line, mat, tyre, save } from "./bodykit.mjs";
import { Vehicle } from "../../client/games/rig-hero/js/physics.js";
import { RIGS } from "../../client/games/rig-hero/js/rigs.js";
const { PI, min } = Math;
const rig = RIGS.find((r) => r.id === "ineos-grenadier"),
  v = new Vehicle(rig, []);
const F = v.noseZ,
  L = v.tailZ - F,
  aF = -v.a - F,
  aR = v.b - F,
  r = v.r;

const M = {
  paint: mat("Paint", rig.color, 0.15, 0.55, { clearcoat: 0.7, clearcoatRoughness: 0.3 }),
  top: mat("Top", rig.top, 0.1, 0.5, { clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  glass: mat("Glass", 0x121a1f, 0.3, 0.06, { transparent: true, opacity: 0.88 }),
  trim: mat("Trim", 0x17181b, 0.1, 0.62),
  rubber: mat("Rubber", 0x1c1c1e, 0, 0.92),
  steel: mat("Gunmetal", 0x3b3e43, 0.7, 0.42),
  alloy: mat("Alloy", 0xc3c7cc, 0.9, 0.28),
  rim: mat("Rim", 0x2b2d31, 0.6, 0.45),
  tail: mat("Tail", 0xff1420, 0.15, 0.2, { emissive: 0xff1420, emissiveIntensity: 0.62 }),
  day: mat("Daylight", 0xeaf6ff, 0.1, 0.2, { emissive: 0xe4f3ff, emissiveIntensity: 2.2 }),
  amber: mat("Amber", 0xff9a1f, 0.1, 0.3, { emissive: 0xff8a10, emissiveIntensity: 0.5 }),
  cabin: mat("Cabin", 0x1d1f22, 0, 0.85),
  seat: mat("Seat", 0x4a4138, 0, 0.75),
  red: mat("Recovery", 0xc8201c, 0.4, 0.45),
};

// ---------------------------------------------------------------- the body lines
const BASE = aF + rig.ws, // foot of the windscreen
  PEAK = BASE + rig.rake, // its top
  ROOF = rig.roof - 0.02;
const yU = line([[0, 1.2], [BASE, rig.hood + 0.02], [PEAK, ROOF], [L, ROOF]]),
  xU = line([[0, 0.74], [BASE, 0.8], [PEAK, 0.79], [L, 0.79]]),
  yC = line([[0, 1.13], [L, 1.17]]),
  xC = line([[0, 0.9], [0.22, 0.93], [L - 0.2, 0.93], [L, 0.915]]);
const Y_LOW = 0.54,
  Y_ROCK = v.hBelly + 0.06;
const K = kit({ F, yU, xU, yC, xC, KINKS: [0.22, BASE, PEAK, L - 0.2], Y_LOW, IN_LOW: 0.025 });
const { flat, both, solid, box, rod, panel, topStrip, side, meshes } = K;
const yBelt = (s) => yC(s) + 0.13,
  yHead = (s) => ROOF - 0.1;
const C = (s) => [s, yC(s)],
  U = (s, d = 0) => [s, yU(s) - d],
  Bt = (s) => [s, yBelt(s)],
  Hd = (s) => [s, yHead(s)];

// ---------------------------------------------------------------- body sides
// Wheel openings: square-shouldered arches under bolt-on black flares.
const ARCH_TOP = 2 * r + 0.1,
  FLARE_TOP = ARCH_TOP + 0.075;
const arch = (ax) => ({
  inF: [ax - 0.56, Y_LOW], inTF: [ax - 0.38, ARCH_TOP], inTR: [ax + 0.38, ARCH_TOP], inR: [ax + 0.56, Y_LOW],
  outF: [ax - 0.65, Y_LOW], outTF: [ax - 0.45, FLARE_TOP], outTR: [ax + 0.45, FLARE_TOP], outR: [ax + 0.65, Y_LOW],
});
const fa = arch(aF),
  ra = arch(aR);
const BUMP = 0.8;
const onLeg = (p, q, y) => p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
const DOOR_F = BASE - 0.06,
  PILLAR_B = 2.74,
  DOOR_R = 3.52,
  GAP = 0.004;
const lowerPanels = [
  [[0, BUMP], [onLeg(fa.outF, fa.outTF, BUMP), BUMP], fa.outTF, [fa.outTF[0], yC(fa.outTF[0])], C(0)], // wing ahead of the wheel
  [fa.outTF, fa.outTR, C(fa.outTR[0]), C(fa.outTF[0])], // over the front wheel
  [fa.outR, [DOOR_F - GAP, Y_LOW], C(DOOR_F - GAP), C(fa.outTR[0]), fa.outTR], // wing behind the wheel
  [[DOOR_F + GAP, Y_LOW], [PILLAR_B - GAP, Y_LOW], C(PILLAR_B - GAP), C(DOOR_F + GAP)], // front door
  [[PILLAR_B + GAP, Y_LOW], ra.outF, ra.outTF, C(ra.outTF[0]), C(PILLAR_B + GAP)], // rear door, up to the arch
  [ra.outTF, [DOOR_R - GAP, FLARE_TOP], C(DOOR_R - GAP), C(ra.outTF[0])], // rear door, over the arch
  [[DOOR_R + GAP, FLARE_TOP], ra.outTR, C(ra.outTR[0]), C(DOOR_R + GAP)], // quarter, over the wheel
  [ra.outTR, [onLeg(ra.outR, ra.outTR, BUMP), BUMP], [L, BUMP], C(L), C(ra.outTR[0])], // tail corner
];
for (const p of lowerPanels) panel(M.paint, "l", p);
// Greenhouse: pillars, belt and header round three side windows.
const W1 = [BASE + 0.1, PEAK + 0.07, PILLAR_B - 0.06], // front door glass: foot, top front, back
  W2 = [PILLAR_B + 0.06, DOOR_R - 0.07],
  W3 = [DOOR_R + 0.08, L - 0.2];
const upperPanels = [
  [C(0), C(BASE), U(BASE), U(0)], // wing shoulder
  [C(BASE), C(L), Bt(L), Bt(BASE)], // belt
  [Bt(BASE), Bt(W1[0]), Hd(W1[1]), [PEAK, yHead(PEAK)]], // screen pillar foot
  [[BASE, yBelt(BASE)], [PEAK, yHead(PEAK)], U(PEAK), U(BASE)], // screen pillar
  [Hd(PEAK), Hd(L), U(L), U(PEAK)], // header rail
  [Bt(W1[2]), Bt(W2[0]), Hd(W2[0]), Hd(W1[2])], // B pillar
  [Bt(W2[1]), Bt(W3[0]), Hd(W3[0]), Hd(W2[1])], // C pillar
  [Bt(W3[1]), Bt(L), Hd(L), Hd(W3[1])], // D pillar
];
for (const p of upperPanels) panel(M.paint, "u", p);
const windows = [
  [Bt(W1[0]), Bt(W1[2]), Hd(W1[2]), Hd(W1[1])],
  [Bt(W2[0]), Bt(W2[1]), Hd(W2[1]), Hd(W2[0])],
  [Bt(W3[0]), Bt(W3[1]), Hd(W3[1]), Hd(W3[0])],
];
for (const w of windows) {
  panel(M.glass, "u", w, { off: -0.006 });
  // Black rubber surround, proud of the glass.
  const [a, b, c, d] = w,
    t = 0.022;
  panel(M.trim, "u", [a, b, [b[0], b[1] + t], [a[0] + (d[0] - a[0]) * (t / (d[1] - a[1])), a[1] + t]], { off: 0.001 });
  panel(M.trim, "u", [[d[0], d[1] - t], [c[0], c[1] - t], c, d], { off: 0.001 });
  panel(M.trim, "u", [[b[0] - t, b[1]], b, c, [c[0] - t, c[1]]], { off: 0.001 });
  panel(M.trim, "u", [a, [a[0] + t, a[1]], [d[0] + t, d[1]], d], { off: 0.001 });
}
// Shut lines.
for (const s of [DOOR_F, PILLAR_B]) {
  panel(M.trim, "l", [[s - GAP, Y_LOW], [s + GAP, Y_LOW], C(s + GAP), C(s - GAP)], { off: -0.004 });
  panel(M.trim, "u", [C(s - GAP), C(s + GAP), Bt(s + GAP), Bt(s - GAP)], { off: -0.004 });
}
panel(M.trim, "l", [[DOOR_R - GAP, FLARE_TOP], [DOOR_R + GAP, FLARE_TOP], C(DOOR_R + GAP), C(DOOR_R - GAP)], { off: -0.004 });
panel(M.trim, "u", [C(DOOR_R - GAP), C(DOOR_R + GAP), Bt(DOOR_R + GAP), Bt(DOOR_R - GAP)], { off: -0.004 });
// Cabin lining behind the paint.
for (const p of upperPanels.slice(1)) panel(M.cabin, "u", p, { off: -0.02, inside: true });
panel(M.cabin, "l", [[BASE, 0.74], [L - 0.05, 0.74], C(L - 0.05), C(BASE)], { off: -0.03, inside: true });
// Flares.
for (const a of [fa, ra]) {
  const f = { off: 0.04, thick: 0.04 };
  panel(M.trim, "l", [a.outF, a.inF, a.inTF, a.outTF], f);
  panel(M.trim, "l", [a.outTF, a.inTF, a.inTR, a.outTR], f);
  panel(M.trim, "l", [a.outTR, a.inTR, a.inR, a.outR], f);
}
// Sill, the rock slider under it, and the bumper ends wrapping the corners.
panel(M.trim, "l", [[fa.outR[0] - 0.02, Y_ROCK + 0.04], [ra.outF[0] + 0.02, Y_ROCK + 0.04], [ra.outF[0], Y_LOW], [fa.outR[0], Y_LOW]], { off: 0.006, thick: 0.03 });
for (const sx of [-1, 1]) {
  rod(M.trim, [sx * 0.99, Y_ROCK + 0.07, F + fa.outR[0] + 0.06], [sx * 0.99, Y_ROCK + 0.07, F + ra.outF[0] - 0.06], 0.032, 10);
  for (const s of [fa.outR[0] + 0.12, (fa.outR[0] + ra.outF[0]) / 2, ra.outF[0] - 0.12]) rod(M.trim, [sx * 0.99, Y_ROCK + 0.07, F + s], [sx * 0.86, Y_ROCK + 0.1, F + s], 0.022, 6);
}
// The utility rails along the doors, door handles, and the indicator on the wing.
{
  const yr = (s) => yC(s) - 0.2;
  for (const [a, b] of [[DOOR_F + 0.1, PILLAR_B - 0.1], [PILLAR_B + 0.1, DOOR_R - 0.14]]) {
    panel(M.trim, "l", [[a, yr(a) - 0.022], [b, yr(b) - 0.022], [b, yr(b) + 0.022], [a, yr(a) + 0.022]], { off: 0.02, thick: 0.02 });
    for (const s of [a + 0.04, (a + b) / 2, b - 0.04]) panel(M.alloy, "l", [[s - 0.009, yr(s) - 0.009], [s + 0.009, yr(s) - 0.009], [s + 0.009, yr(s) + 0.009], [s - 0.009, yr(s) + 0.009]], { off: 0.0215 });
  }
  for (const s of [PILLAR_B - 0.22, DOOR_R - 0.2]) panel(M.trim, "l", [[s, yC(s) - 0.075], [s + 0.16, yC(s) - 0.075], [s + 0.16, yC(s) - 0.04], [s, yC(s) - 0.04]], { off: 0.022, thick: 0.022 });
  const si = fa.outTR[0] + 0.14;
  panel(M.amber, "l", [[si, yC(si) - 0.1], [si + 0.07, yC(si) - 0.1], [si + 0.07, yC(si) - 0.07], [si, yC(si) - 0.07]], { off: 0.006, thick: 0.006 });
  // Wing-top air intake grille on the driver's side shoulder, both sides for symmetry.
  panel(M.trim, "u", [[BASE - 0.5, yC(BASE) + 0.012], [BASE - 0.14, yC(BASE) + 0.012], [BASE - 0.14, yU(BASE) - 0.022], [BASE - 0.5, yU(BASE - 0.5) - 0.02]], { off: 0.004 });
}

// ---------------------------------------------------------------- the top
const SCUT = BASE - 0.1;
topStrip(M.paint, 0, SCUT, { across: true }); // bonnet
topStrip(M.trim, SCUT, BASE + 0.03, { across: true }); // scuttle and wiper tray
topStrip(M.paint, BASE + 0.03, PEAK + 0.02, { inset: 0, to: 0.055 }); // screen pillars
topStrip(M.glass, BASE + 0.03, PEAK - 0.03, { inset: 0.055, across: true }); // windscreen
topStrip(M.trim, BASE + 0.03, BASE + 0.06, { inset: 0.055, across: true, lift: 0.002 });
topStrip(M.trim, BASE + 0.06, PEAK - 0.03, { inset: 0.055, to: 0.08, lift: 0.002 });
topStrip(M.paint, PEAK - 0.03, PEAK + 0.02, { inset: 0.055, across: true }); // header
topStrip(M.top, PEAK + 0.02, L, { across: true }); // roof
{
  // Raised centre of the clamshell bonnet, its shut lines, and the two safari windows in the roof.
  const z0 = F + 0.06,
    z1 = F + SCUT - 0.05,
    slope = Math.atan2(yU(SCUT) - yU(0), SCUT);
  const bon = new T.BoxGeometry(1.0, 0.03, z1 - z0).rotateX(slope);
  solid(M.paint, bon, 0, (yU(0.06) + yU(SCUT - 0.05)) / 2 + 0.008, (z0 + z1) / 2);
  for (const sx of [-1, 1]) box(M.trim, sx * 0.66, (yU(0.06) + yU(SCUT - 0.05)) / 2 + 0.001, (z0 + z1) / 2, 0.008, 0.004, z1 - z0, slope);
  for (const sx of [-1, 1]) {
    box(M.glass, sx * 0.4, ROOF + 0.004, F + PEAK + 0.5, 0.42, 0.006, 0.5);
    box(M.trim, sx * 0.4, ROOF + 0.002, F + PEAK + 0.5, 0.47, 0.006, 0.55);
  }
  // Rain gutters, roof ribs and the roof rails.
  for (const sx of [-1, 1]) {
    box(M.top, sx * 0.795, ROOF - 0.004, F + (PEAK + L) / 2, 0.03, 0.02, L - PEAK - 0.04);
    rod(M.trim, [sx * 0.7, ROOF + 0.05, F + PEAK + 0.25], [sx * 0.7, ROOF + 0.05, F + L - 0.25], 0.014, 8);
    for (const s of [PEAK + 0.3, (PEAK + L) / 2, L - 0.3]) box(M.trim, sx * 0.7, ROOF + 0.025, F + s, 0.03, 0.05, 0.07);
  }
  for (let s = PEAK + 1.0; s < L - 0.3; s += 0.22) box(M.top, 0, ROOF + 0.004, F + s, 1.3, 0.008, 0.06);
  // Wipers.
  for (const x of [-0.42, 0.12]) {
    rod(M.trim, [x, yU(BASE) + 0.025, F + BASE + 0.02], [x + 0.36, yU(BASE + 0.07) + 0.012, F + BASE + 0.085], 0.008, 6);
    box(M.trim, x, yU(BASE) + 0.015, F + BASE + 0.01, 0.04, 0.03, 0.04);
  }
}

// ---------------------------------------------------------------- nose
{
  const zN = F,
    xc0 = xC(0),
    xu0 = xU(0),
    yc0 = yC(0),
    yu0 = yU(0);
  flat(M.paint, [[-xc0, BUMP, zN], [-xc0, yc0, zN], [xc0, yc0, zN], [xc0, BUMP, zN]]);
  flat(M.paint, [[-xc0, yc0, zN], [-xu0, yu0, zN], [xu0, yu0, zN], [xc0, yc0, zN]]);
  // Grille: a black panel with three bars between the lamps.
  box(M.trim, 0, 0.99, zN - 0.006, 1.02, 0.25, 0.014);
  for (let i = 0; i < 3; i++) box(M.steel, 0, 0.915 + i * 0.075, zN - 0.017, 0.98, 0.022, 0.012);
  for (const x of [-0.25, 0, 0.25]) box(M.steel, x, 0.99, zN - 0.014, 0.018, 0.24, 0.012);
  box(M.alloy, 0, 1.085, zN - 0.022, 0.18, 0.03, 0.006); // maker's badge
  for (const sx of [-1, 1]) {
    // Main round lamp in a black bezel with a bright ring, and the small round lamp set in the grille beside it.
    const lamp = (x, y, rad, glow) => {
      solid(M.trim, new T.CylinderGeometry(rad + 0.018, rad + 0.022, 0.03, 28).rotateX(PI / 2), x, y, zN - 0.012);
      solid(M.alloy, new T.TorusGeometry(rad, 0.007, 6, 28), x, y, zN - 0.028);
      solid(glow, new T.SphereGeometry(rad, 20, 10, 0, 2 * PI, 0, PI / 2).rotateX(-PI / 2).scale(1, 1, 0.28), x, y, zN - 0.026);
    };
    lamp(sx * 0.7, 0.99, 0.095, M.day);
    lamp(sx * 0.42, 0.99, 0.045, M.day);
    box(M.amber, sx * 0.7, 0.855, zN - 0.006, 0.16, 0.035, 0.012); // indicator
  }
  // Bumper: a steel beam with a centre skid, tow eyes and fog lamps. Its underside is the approach point.
  const yb = v.hApp,
    prof = [[-0.06, BUMP - 0.02], [-0.07, 0.68], [-0.015, yb], [0.1, yb], [0.3, yb + 0.05], [0.3, BUMP - 0.02]];
  const beam = new T.ExtrudeGeometry(new T.Shape(prof.map(([z, y]) => new T.Vector2(z, y))), { depth: 2 * xc0 + 0.06, bevelEnabled: false });
  beam.translate(0, 0, -xc0 - 0.03).rotateY(-PI / 2);
  solid(M.trim, beam, 0, 0, zN);
  box(M.steel, 0, 0.63, zN - 0.072, 0.8, 0.16, 0.012); // centre plate
  for (const sx of [-1, 1]) {
    solid(M.red, new T.TorusGeometry(0.035, 0.012, 6, 14).rotateY(PI / 2), sx * 0.3, 0.62, zN - 0.09);
    solid(M.day, new T.CylinderGeometry(0.04, 0.04, 0.012, 16).rotateX(PI / 2), sx * 0.68, 0.7, zN - 0.072);
    solid(M.trim, new T.CylinderGeometry(0.052, 0.052, 0.012, 16).rotateX(PI / 2), sx * 0.68, 0.7, zN - 0.068);
  }
  box(M.alloy, 0, 0.74, zN - 0.074, 0.34, 0.09, 0.004); // number plate
  flat(M.steel, [[-0.55, yb - 0.002, zN + 0.11], [0.55, yb - 0.002, zN + 0.11], [0.55, yb - 0.05, zN + 0.5], [-0.55, yb - 0.05, zN + 0.5]]);
}

// ---------------------------------------------------------------- tail: barn doors split 30/70
{
  const zT = F + L,
    xc1 = xC(L),
    xu1 = xU(L),
    yc1 = yC(L),
    yb1 = yBelt(L),
    yh = ROOF - 0.1;
  const xb = side("u", L, yb1)[0],
    xh = side("u", L, yh)[0];
  flat(M.paint, [[xc1, BUMP, zT], [xc1, yc1, zT], [-xc1, yc1, zT], [-xc1, BUMP, zT]]);
  flat(M.paint, [[xc1, yc1, zT], [xb, yb1, zT], [-xb, yb1, zT], [-xc1, yc1, zT]]);
  flat(M.paint, [[xh, yh, zT], [xu1, ROOF, zT], [-xu1, ROOF, zT], [-xh, yh, zT]]);
  // Corner posts and the post between the doors, then the two panes.
  const SPLIT = -0.3, // the narrow door is on the left of the rig (x < SPLIT)
    post = 0.07;
  flat(M.paint, [[xb, yb1, zT], [xh, yh, zT], [xh - post, yh, zT], [xb - post, yb1, zT]]);
  flat(M.paint, [[-xb + post, yb1, zT], [-xh + post, yh, zT], [-xh, yh, zT], [-xb, yb1, zT]]);
  flat(M.paint, [[SPLIT + 0.04, yb1, zT], [SPLIT + 0.04, yh, zT], [SPLIT - 0.04, yh, zT], [SPLIT - 0.04, yb1, zT]]);
  flat(M.glass, [[xb - post, yb1, zT - 0.004], [xh - post, yh, zT - 0.004], [SPLIT + 0.04, yh, zT - 0.004], [SPLIT + 0.04, yb1, zT - 0.004]]);
  flat(M.glass, [[SPLIT - 0.04, yb1, zT - 0.004], [SPLIT - 0.04, yh, zT - 0.004], [-xh + post, yh, zT - 0.004], [-xb + post, yb1, zT - 0.004]]);
  flat(M.cabin, [[-xb, yb1, zT - 0.03], [-xc1, BUMP, zT - 0.03], [xc1, BUMP, zT - 0.03], [xb, yb1, zT - 0.03]]);
  // Shut lines, hinges and the handle.
  box(M.trim, SPLIT, (BUMP + yh) / 2, zT + 0.0006, 0.008, yh - BUMP - 0.02, 0.003);
  box(M.trim, 0, BUMP + 0.03, zT + 0.0006, 2 * xc1 - 0.1, 0.008, 0.003);
  for (const sx of [-1, 1]) for (const y of [0.95, 1.6]) box(M.trim, sx * (xc1 - 0.06), y, zT + 0.012, 0.05, 0.1, 0.024);
  box(M.trim, SPLIT + 0.12, 1.08, zT + 0.014, 0.05, 0.13, 0.028);
  box(M.alloy, -0.62, 0.92, zT + 0.003, 0.3, 0.09, 0.004); // number plate on the narrow door
  box(M.alloy, 0.62, 1.2, zT + 0.004, 0.22, 0.028, 0.004); // lettering strip
  // Ladder on the narrow door.
  for (const x of [-0.72, -0.5]) rod(M.trim, [x, 1.06, zT + 0.06], [x, ROOF + 0.02, zT + 0.06], 0.013, 8);
  for (let y = 1.14; y < ROOF - 0.05; y += 0.2) rod(M.trim, [-0.72, y, zT + 0.06], [-0.5, y, zT + 0.06], 0.011, 6);
  for (const x of [-0.72, -0.5]) for (const y of [1.08, ROOF - 0.02]) rod(M.trim, [x, y, zT], [x, y, zT + 0.06], 0.011, 6);
  // Round stacked tail lamps on the corners.
  for (const sx of [-1, 1])
    for (const [y, m, rad] of [[1.07, M.tail, 0.05], [0.95, M.amber, 0.042], [0.845, M.day, 0.036]]) {
      solid(M.trim, new T.CylinderGeometry(rad + 0.014, rad + 0.014, 0.03, 20).rotateX(PI / 2), sx * (xc1 - 0.1), y, zT + 0.012);
      solid(m, new T.SphereGeometry(rad, 16, 8, 0, 2 * PI, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.3), sx * (xc1 - 0.1), y, zT + 0.026);
    }
  box(M.tail, 0, ROOF - 0.045, zT + 0.004, 0.3, 0.022, 0.008); // high brake light
  // Bumper: its underside is the departure point.
  const yb = v.hDep,
    prof = [[0.07, BUMP - 0.02], [0.08, 0.7], [0.02, yb], [-0.12, yb], [-0.3, yb + 0.05], [-0.3, BUMP - 0.02]];
  const beam = new T.ExtrudeGeometry(new T.Shape(prof.map(([z, y]) => new T.Vector2(z, y))), { depth: 2 * xc1 + 0.06, bevelEnabled: false });
  beam.translate(0, 0, -xc1 - 0.03).rotateY(-PI / 2);
  solid(M.trim, beam, 0, 0, zT);
  box(M.steel, 0, BUMP - 0.014, zT + 0.03, 1.2, 0.012, 0.09);
  for (const sx of [-1, 1]) solid(M.red, new T.TorusGeometry(0.035, 0.012, 6, 14).rotateY(PI / 2), sx * 0.45, 0.66, zT + 0.1);
  box(M.cabin, 0, 0.66, zT + 0.075, 0.1, 0.1, 0.03); // hitch
}

// ---------------------------------------------------------------- underneath
{
  box(M.cabin, 0, (Y_ROCK + 1.0) / 2, F + L / 2, 1.0, 1.0 - Y_ROCK, L - 0.5);
  box(M.steel, 0, v.hBelly + 0.03, F + (aF + aR) / 2, 0.8, 0.06, aR - aF - 1.2);
  for (const sx of [-1, 1]) box(M.steel, sx * 0.48, v.hBelly + 0.11, F + L / 2, 0.09, 0.14, L - 0.4); // ladder frame rails
  for (const a of [fa, ra]) {
    const well = [a.inF, a.inTF, a.inTR, a.inR];
    for (const sx of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const o = (pt) => { const w = side("l", pt[0], pt[1]); return [sx * (w[0] + 0.01), w[1], w[2]]; },
          inn = (pt) => [sx * 0.5, pt[1], F + pt[0]];
        const quad = [o(well[i]), o(well[i + 1]), inn(well[i + 1]), inn(well[i])];
        flat(M.cabin, sx > 0 ? quad.reverse() : quad);
      }
  }
  // Coil springs standing on the axles (the game draws the axles and dampers).
  for (const ax of [aF, aR]) for (const sx of [-1, 1]) solid(M.red, new T.CylinderGeometry(0.06, 0.06, 0.3, 10), sx * 0.52, r + 0.22, F + ax);
  // Exhaust tail pipe at the right rear.
  rod(M.steel, [0.6, v.hDep + 0.1, F + L - 0.5], [0.6, v.hDep + 0.1, F + L + 0.03], 0.03, 10);
}

// ---------------------------------------------------------------- mirrors
for (const sx of [-1, 1]) {
  const foot = side("u", BASE + 0.16, yBelt(BASE) + 0.06);
  rod(M.trim, [sx * foot[0], foot[1], foot[2]], [sx * (foot[0] + 0.13), foot[1] + 0.03, foot[2] - 0.02], 0.016, 6);
  box(M.trim, sx * (foot[0] + 0.2), foot[1] + 0.07, foot[2] - 0.02, 0.17, 0.23, 0.08);
  box(M.alloy, sx * (foot[0] + 0.2), foot[1] + 0.07, foot[2] + 0.021, 0.14, 0.2, 0.004);
}

// ---------------------------------------------------------------- cabin
{
  const z = (s) => F + s,
    FLOOR = 0.74;
  box(M.cabin, 0, FLOOR - 0.01, z((BASE + L) / 2 - 0.1), 1.74, 0.02, L - BASE);
  const dashY = yBelt(BASE) - 0.02;
  box(M.cabin, 0, (FLOOR + dashY) / 2, z(BASE + 0.2), 1.66, dashY - FLOOR, 0.42);
  box(M.cabin, 0, dashY + 0.07, z(BASE + 0.36), 0.3, 0.17, 0.03, -0.15); // centre screen
  rod(M.cabin, [-0.4, dashY - 0.06, z(BASE + 0.36)], [-0.4, dashY + 0.02, z(BASE + 0.56)], 0.02, 6);
  solid(M.cabin, new T.TorusGeometry(0.17, 0.017, 6, 20).rotateX(-0.4), -0.4, dashY + 0.03, z(BASE + 0.58));
  box(M.cabin, 0, FLOOR + 0.18, z(BASE + 1.0), 0.26, 0.34, 1.1);
  // Overhead switch panel, like an aircraft's.
  box(M.cabin, 0, ROOF - 0.05, z(PEAK + 0.3), 0.3, 0.04, 0.4);
  const chair = (x, s, w) => {
    box(M.seat, x, FLOOR + 0.3, z(s), w, 0.13, 0.5);
    box(M.cabin, x, FLOOR + 0.13, z(s), w - 0.04, 0.22, 0.44);
    box(M.seat, x, FLOOR + 0.62, z(s + 0.29), w, 0.56, 0.12, 0.16);
    box(M.seat, x, FLOOR + 0.96, z(s + 0.35), min(w, 0.3) - 0.04, 0.16, 0.09, 0.1);
  };
  chair(-0.4, BASE + 0.85, 0.5);
  chair(0.4, BASE + 0.85, 0.5);
  box(M.seat, 0, FLOOR + 0.3, z(BASE + 1.75), 1.4, 0.13, 0.48);
  box(M.cabin, 0, FLOOR + 0.13, z(BASE + 1.75), 1.36, 0.22, 0.42);
  box(M.seat, 0, FLOOR + 0.6, z(BASE + 2.03), 1.4, 0.5, 0.11, 0.12);
  for (const x of [-0.48, 0, 0.48]) box(M.seat, x, FLOOR + 0.9, z(BASE + 2.08), 0.22, 0.14, 0.08, 0.08);
}

// ---------------------------------------------------------------- assemble
const root = Object.assign(new T.Group(), { name: rig.id }),
  body = Object.assign(new T.Group(), { name: "Body" });
root.add(body);
body.add(...meshes("Body"));

// ---------------------------------------------------------------- wheels: 265/70R17 on steel wheels
function wheelParts(tw) {
  const { h, lathe } = tyre(K, M, r, tw, { rimR: 0.55 });
  lathe(M.rim, [[0.53, 0.98], [0.56, 1.0], [0.565, 0.86], [0.5, 0.8], [0.5, -0.95], [0.56, -1.0], [0.53, -0.98], [0.46, -0.9], [0.46, 0.7], [0.53, 0.98]], 56);
  const face = h * 0.62;
  // Dished steel centre with ten round holes, the hub and its nuts.
  lathe(M.rim, [[0.5, 0.8], [0.44, 0.6], [0.3, 0.58], [0.2, 0.72], [0, 0.72]], 40);
  for (let i = 0; i < 10; i++) {
    const a = (i * 2 * PI) / 10;
    solid(M.cabin, new T.CylinderGeometry(r * 0.045, r * 0.045, 0.012, 12).rotateZ(PI / 2).translate(face - 0.004, r * 0.37 * Math.cos(a), r * 0.37 * Math.sin(a)));
  }
  solid(M.steel, new T.CylinderGeometry(r * 0.13, r * 0.15, 0.05, 20).rotateZ(-PI / 2), h * 0.74, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * PI) / 5 + 0.3;
    solid(M.alloy, new T.CylinderGeometry(0.011, 0.011, 0.02, 6).rotateZ(PI / 2).translate(h * 0.76, r * 0.2 * Math.cos(a), r * 0.2 * Math.sin(a)));
  }
  solid(M.cabin, new T.CylinderGeometry(r * 0.46, r * 0.46, 0.012, 30).rotateZ(PI / 2), -h * 0.2, 0, 0);
  return meshes("Wheel");
}
{
  const wheel = new T.Group();
  for (const m of wheelParts(0.27)) wheel.add(m);
  for (const [i, wh] of v.wheels.entries()) {
    const node = wheel.clone();
    node.name = ["FL", "FR", "RL", "RR"][i];
    node.position.set(wh.lx, r, wh.lz);
    if (wh.left) node.rotation.y = PI;
    root.add(node);
  }
  // The spare on the wide door, under a hard cover.
  const spare = Object.assign(wheel.clone(), { name: "Spare" });
  spare.rotation.y = -PI / 2;
  spare.position.set(0.28, 1.18, F + L + 0.17);
  body.add(spare);
  const cover = new T.Mesh(new T.CylinderGeometry(r * 0.56, r * 0.56, 0.03, 32).rotateX(PI / 2), M.trim);
  cover.position.set(0.28, 1.18, F + L + 0.3);
  body.add(cover);
}
await save(root, rig);
