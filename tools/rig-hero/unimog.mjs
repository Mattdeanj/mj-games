// node tools/rig-hero/unimog.mjs : builds client/games/rig-hero/models/unimog.glb.
// Mercedes-Benz Unimog U 4023: the short sloping bonnet and tall cab over the front axle, a drop-side bed, the raised
// air intake on the A-pillar, single 365/80 R20 tyres and, underneath, the portal axles that put the axle tubes above
// the wheel centres. Built on loft.mjs. The lines are an estimate from photographs.
import { T, PI, car, line, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs, sqrt } = Math;
const C = car("unimog", {
  paint: mat("Paint", 0x56683f, 0.1, 0.55, { clearcoat: 0.55, clearcoatRoughness: 0.5 }),
  plastic: mat("Plastic", 0x1b1c1e, 0.05, 0.8),
  bed: mat("Bed", 0x4b5a38, 0.2, 0.6),
  frame: mat("Frame", 0x18191b, 0.5, 0.6),
  wood: mat("Wood", 0x6e5a40, 0, 0.85),
  white: mat("White", 0xe9e9e4, 0.1, 0.4),
});
const { rig, v, F, L, aF, aR, r, M, both, solid, box, rod, shell, part, finish } = C;
const CAB = 2.14, // the cab's back wall
  HW = 1.15; // half width

// ---------------------------------------------------------------- the cab and the frame behind it, one surface
const yTop = line([[0, 1.5], [0.05, 1.6], [0.7, 1.86], [1.08, 2.72], [1.3, 2.78], [CAB - 0.1, 2.78], [CAB, 2.7], [CAB + 0.02, 1.3], [L, 1.3]]);
const yDeck = line([[0, 1.42], [0.05, 1.52], [0.7, 1.78], [CAB - 0.02, 1.8], [CAB + 0.02, 1.24], [L, 1.24]]);
const xDeck = line([[0, 1.1], [0.1, 1.13], [CAB - 0.02, 1.13], [CAB + 0.04, 0.46], [L, 0.46]]);
const yBot = line([[0, v.hApp], [0.3, v.hApp], [CAB - 0.05, 0.95], [CAB + 0.05, 1.0], [L - 0.4, 1.0], [L - 0.15, v.hDep], [L, v.hDep]]);
const RA = r + 0.1;
const S = shell({ yTop, yDeck, xDeck, yBot, RA, tuck: [0.93, 0.9], waist: (s, yd) => yd - 0.45, bulge: 0.008, crown: [0.86, 0.985], archUp: 1 });
const { surf, normal, patch } = S;
patch(M.paint, 0, CAB + 0.03, 2, 8, 0, [1, -1], 110, 30);
patch(M.frame, CAB + 0.03, L, 2, 8, 0, [1, -1], 30, 12);
patch(M.frame, 0, L, 0, 2, 0, [1, -1], 90, 4);
S.caps(M.paint, M.frame);
// Glass: the big upright screen, door windows, the small pane behind the door.
patch(M.plastic, 0.72, 1.1, 5.9, 8, 0.004, [1, -1], 12, 12);
patch(M.glass, 0.76, 1.07, 6.02, 8, 0.008, [1, -1], 12, 12);
box(M.plastic, 0, 2.3, F + 0.9, 0.03, 0.9, 0.03, -0.42); // the screen's centre post
patch(M.plastic, 1.16, CAB - 0.1, 5.02, 6.0, 0.004, [1, -1], 16, 6);
patch(M.glass, 1.2, 1.78, 5.12, 5.92, 0.008, [1, -1], 12, 6);
patch(M.glass, 1.84, CAB - 0.14, 5.12, 5.92, 0.008, [1, -1], 6, 6);
// Door shut lines and handle.
for (const s of [1.14, 1.82]) patch(M.cabin, s, s + 0.01, 2.6, 6.0, 0.002, [1, -1], 1, 20);
patch(M.cabin, 1.14, 1.82, 2.6, 2.63, 0.002, [1, -1], 14, 1);
for (const sx of [-1, 1]) { const p = surf(1.72, 4.6); box(M.plastic, sx * (p[0] + 0.012), p[1], p[2], 0.02, 0.035, 0.14); }
// The black grille panel with its star, and the bonnet's centre crease.
{
  const z = F - 0.004;
  box(M.plastic, 0, 1.36, z, 1.5, 0.3, 0.02, 0.1);
  for (let i = 0; i < 4; i++) box(M.cabin, 0, 1.26 + i * 0.065, z - 0.006, 1.36, 0.02, 0.02, 0.1);
  solid(M.chrome, new T.TorusGeometry(0.11, 0.012, 8, 28), 0, 1.37, z - 0.016);
  for (let i = 0; i < 3; i++) { const a = PI / 2 + (i * 2 * PI) / 3; rod(M.chrome, [0, 1.37, z - 0.016], [0.105 * cos(a), 1.37 + 0.105 * sin(a), z - 0.016], 0.009, 6); }
  box(M.cabin, 0, 1.72, F + 0.38, 0.012, 0.012, 0.62, -0.38);
}
// The steel bumper with the lamps set into it, tow pin, and number plate.
{
  const z = F - 0.05;
  box(M.frame, 0, 1.08, z, 2.28, 0.3, 0.14);
  for (const sx of [-1, 1]) {
    box(M.cabin, sx * 0.86, 1.08, z - 0.066, 0.38, 0.18, 0.02);
    solid(M.day, new T.CylinderGeometry(0.075, 0.075, 0.02, 20).rotateX(PI / 2), sx * 0.92, 1.08, z - 0.075);
    solid(M.amber, new T.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateX(PI / 2), sx * 0.76, 1.08, z - 0.075);
    box(M.frame, sx * 0.45, 0.95, z + 0.1, 0.1, 0.12, 0.3); // the brackets down to the frame
  }
  box(M.white, 0, 1.08, z - 0.073, 0.42, 0.11, 0.01);
  rod(M.steel, [0, 0.98, z - 0.1], [0, 1.2, z - 0.1], 0.02, 8);
}
// Front mudguards: black arches over the tyres, and the steps up to the doors.
for (const sx of [-1, 1]) {
  const R1 = RA + 0.02, n = 12;
  for (let i = 0; i < n; i++) {
    const a0 = -0.15 + (i * (PI + 0.3)) / n, a1 = -0.15 + ((i + 1) * (PI + 0.3)) / n, am = (a0 + a1) / 2;
    box(M.plastic, sx * (HW - 0.16), r + R1 * sin(am), F + aF - R1 * cos(am), 0.4, 0.035, R1 * (a1 - a0) + 0.01, -(PI / 2 - am));
  }
  for (const y of [0.62, 0.9]) box(M.frame, sx * (HW - 0.12), y, F + 1.78, 0.26, 0.03, 0.34);
  for (const z of [1.62, 1.94]) rod(M.frame, [sx * (HW - 0.02), 0.6, F + z], [sx * (HW - 0.02), 1.0, F + z], 0.012, 6);
}
// The raised air intake up the right A-pillar, the exhaust stack behind the cab on the left, mirrors on long arms.
{
  const x = HW + 0.05;
  rod(M.plastic, [x, 1.5, F + 1.02], [x, 2.86, F + 1.14], 0.055, 12);
  solid(M.plastic, new T.CylinderGeometry(0.09, 0.075, 0.16, 14), x, 2.93, F + 1.15);
  rod(M.plastic, [x, 1.5, F + 1.02], [x - 0.12, 1.42, F + 0.9], 0.055, 10);
  rod(M.steel, [-(HW - 0.2), 1.2, F + CAB + 0.1], [-(HW - 0.2), 2.86, F + CAB + 0.1], 0.045, 12);
  rod(M.cabin, [-(HW - 0.2), 2.86, F + CAB + 0.1], [-(HW - 0.2), 2.96, F + CAB + 0.16], 0.04, 12);
  for (const sx of [-1, 1]) {
    rod(M.plastic, [sx * HW, 2.3, F + 1.08], [sx * (HW + 0.22), 2.32, F + 1.0], 0.012, 6);
    rod(M.plastic, [sx * HW, 1.9, F + 1.0], [sx * (HW + 0.22), 1.92, F + 1.0], 0.012, 6);
    box(M.plastic, sx * (HW + 0.24), 2.1, F + 1.0, 0.05, 0.42, 0.2);
  }
  for (const sx of [-1, 1]) solid(M.amber, new T.CylinderGeometry(0.05, 0.05, 0.07, 12), sx * 0.7, 2.83, F + 1.5); // beacons
}
// ---------------------------------------------------------------- the drop-side bed
{
  const s0 = CAB + 0.14, s1 = L - 0.02, zc = F + (s0 + s1) / 2, len = s1 - s0, y0 = 1.34, h = 0.5;
  box(M.wood, 0, y0 + 0.03, zc, 2 * HW - 0.08, 0.06, len - 0.04);
  for (let i = 0; i < 7; i++) box(M.frame, 0, y0 - 0.03, F + s0 + 0.2 + (i * (len - 0.4)) / 6, 2 * HW - 0.1, 0.07, 0.07); // cross members
  for (const sx of [-1, 1]) {
    box(M.bed, sx * (HW - 0.02), y0 + h / 2 + 0.04, zc, 0.04, h, len);
    for (let i = 0; i < 9; i++) box(M.bed, sx * (HW + 0.005), y0 + h / 2 + 0.04, F + s0 + 0.1 + (i * (len - 0.2)) / 8, 0.03, h, 0.05);
    box(M.frame, sx * (HW + 0.005), y0 + h + 0.03, zc, 0.05, 0.04, len);
    for (const z of [s0 + 0.5, (s0 + s1) / 2, s1 - 0.5]) box(M.steel, sx * (HW + 0.02), y0 + h - 0.06, F + z, 0.03, 0.1, 0.05); // latches
  }
  box(M.bed, 0, y0 + 0.5, F + s0 + 0.02, 2 * HW, 0.92, 0.04); // headboard
  for (let i = 0; i < 6; i++) box(M.frame, 0, y0 + 1.0 + i * 0.09, F + s0 + 0.02, 2 * HW - 0.2, 0.02, 0.03); // its guard bars
  for (const sx of [-1, 1]) box(M.frame, sx * (HW - 0.06), y0 + 1.2, F + s0 + 0.02, 0.05, 0.6, 0.05);
  box(M.bed, 0, y0 + h / 2 + 0.04, F + s1, 2 * HW, h, 0.04); // tailgate
  for (let i = 0; i < 5; i++) box(M.bed, -HW + 0.3 + i * ((2 * HW - 0.6) / 4), y0 + h / 2 + 0.04, F + s1 + 0.022, 0.05, h, 0.03);
  // rear mudguards, lamps, underrun bar
  for (const sx of [-1, 1]) {
    box(M.plastic, sx * (HW - 0.2), r + RA * 0.98, F + aR, 0.44, 0.035, 1.0);
    box(M.plastic, sx * (HW - 0.2), r + RA * 0.8, F + aR - 0.6, 0.44, 0.035, 0.36, 0.9);
    box(M.plastic, sx * (HW - 0.2), r + RA * 0.8, F + aR + 0.6, 0.44, 0.035, 0.36, -0.9);
    box(M.cabin, sx * 0.86, 1.1, F + L - 0.03, 0.36, 0.14, 0.06);
    box(M.tail, sx * 0.92, 1.1, F + L + 0.004, 0.16, 0.1, 0.02);
    box(M.amber, sx * 0.76, 1.1, F + L + 0.004, 0.1, 0.1, 0.02);
  }
  box(M.frame, 0, v.hDep + 0.05, F + L - 0.05, 2.0, 0.1, 0.08);
  box(M.white, 0, 1.12, F + L + 0.004, 0.42, 0.11, 0.01);
}
// Between the axles: fuel tank on the left, battery and tool box on the right, air tanks.
box(M.steel, -(HW - 0.32), 0.86, F + 3.0, 0.56, 0.44, 1.1);
for (const z of [2.7, 3.3]) box(M.frame, -(HW - 0.32), 0.86, F + z, 0.58, 0.46, 0.04);
box(M.frame, HW - 0.32, 0.9, F + 2.75, 0.56, 0.4, 0.6);
for (const y of [0.78, 0.98]) rod(M.steel, [HW - 0.3, y, F + 3.2], [HW - 0.3, y, F + 3.9], 0.09, 12);
// ---------------------------------------------------------------- portal axles
// The tube sits above the wheel centre; a gear case at each hub drops the drive down to it. Coil springs, torque tube.
for (const [za, front] of [[F + aF, true], [F + aR, false]]) {
  const yA = r + 0.14, xw = v.wheels[1].lx;
  rod(M.frame, [-(xw - 0.2), yA, za], [xw - 0.2, yA, za], 0.075, 12);
  solid(M.frame, new T.SphereGeometry(0.2, 16, 12).scale(1, 0.95, 1.05), 0.12, yA - 0.02, za);
  for (const sx of [-1, 1]) {
    box(M.frame, sx * (xw - 0.22), r + 0.06, za, 0.12, 0.34, 0.24); // the portal gear case
    rod(M.steel, [sx * 0.62, yA + 0.05, za], [sx * 0.62, 1.04, za], 0.07, 10); // coil spring
    for (let i = 0; i < 5; i++) solid(M.cabin, new T.TorusGeometry(0.072, 0.012, 6, 14).rotateX(PI / 2), sx * 0.62, yA + 0.12 + i * 0.06, za);
    rod(M.steel, [sx * 0.8, yA, za + 0.12], [sx * 0.7, 1.05, za + 0.2], 0.025, 8); // damper
    rod(M.frame, [sx * 0.5, yA - 0.02, za], [sx * 0.42, 0.95, za + (front ? 1.1 : -1.1)], 0.03, 8); // trailing arm
  }
  rod(M.frame, [0.12, yA, za], [0.1, 0.92, za + (front ? 1.25 : -1.25)], 0.06, 10); // torque tube
  if (front) rod(M.steel, [-(xw - 0.3), yA - 0.1, za + 0.22], [xw - 0.3, yA - 0.1, za + 0.22], 0.018, 8); // track rod
}
box(M.frame, 0.1, v.hBelly + 0.21, F + (aF + aR) / 2, 0.46, 0.42, 0.8);
rod(M.frame, [0.1, v.hBelly + 0.3, F + aF + 1.2], [0.1, v.hBelly + 0.3, F + aR - 1.2], 0.05, 10); // prop shafts in their tubes // gearbox and transfer case
// ---------------------------------------------------------------- wheels: steel discs with the hub reduction cap
function wheel(tw) {
  const { h } = tyre(C.K, M, r, tw, { blocks: 26, lug: 1.5, rimR: 0.5 });
  const la = (m, pts, n = 40) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  la(M.rim, [[0.5, 0.98], [0.53, 1.0], [0.535, 0.9], [0.49, 0.84], [0.49, -0.95], [0.53, -1.0], [0.5, -0.98], [0.46, -0.9], [0.46, 0.5], [0.5, 0.98]]);
  la(M.rim, [[0.47, 0.52], [0.34, 0.62], [0.2, 0.44], [0, 0.44]], 32);
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5;
    solid(M.chrome, new T.CylinderGeometry(0.014, 0.014, 0.03, 6).rotateZ(PI / 2), h * 0.52, r * 0.26 * cos(a), r * 0.26 * sin(a));
    if (i % 2) solid(M.cabin, new T.CylinderGeometry(r * 0.04, r * 0.04, 0.012, 10).rotateZ(PI / 2), h * 0.6, r * 0.4 * cos(a), r * 0.4 * sin(a));
  }
  la(M.frame, [[0.17, 0.44], [0.15, 0.78], [0.08, 0.86], [0, 0.86]], 20); // the hub reduction cap
}
await finish(wheel, { widths: [0.37, 0.37] });
