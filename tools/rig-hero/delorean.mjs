// node tools/rig-hero/delorean.mjs : builds client/games/rig-hero/models/delorean.glb.
// The DeLorean time machine: the brushed stainless wedge with its grey bumpers, black louvres over the back window and
// gullwing doors, carrying the film car's machinery: the flux bands round the body (material Coil, which js/gadgets.js
// lights as the car nears 88 mph), cables along the flanks, two reactor vents and Mr. Fusion on the rear deck.
// Built on loft.mjs. The lines are an estimate from photographs.
import { T, PI, car, curve, line, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs } = Math;
const C = car("delorean", {
  paint: mat("Paint", 0xc6c9cc, 1, 0.36, { clearcoat: 0.55, clearcoatRoughness: 0.55 }),
  fascia: mat("Fascia", 0x4a4d52, 0.2, 0.6),
  coil: mat("Coil", 0x9fc8ff, 0.3, 0.3, { emissive: 0x3fa0ff, emissiveIntensity: 0.25 }),
  cable: mat("Cable", 0x23252a, 0.3, 0.6),
  white: mat("White", 0xe9e9e4, 0.1, 0.4),
  brass: mat("Brass", 0xb08a3c, 0.9, 0.35),
});
const { rig, v, F, L, aF, aR, r, M, both, solid, box, rod, shell, part, finish } = C;

// ---------------------------------------------------------------- the body lines
const COWL = 1.3,
  PEAK = 2.12,
  BACK = 2.86, // where the roof ends and the louvres start
  DECK = 3.86;
const yTop = curve([[0, 0.56], [0.12, 0.62], [0.6, 0.72], [COWL, 0.86], [PEAK, 1.13], [2.5, 1.14], [BACK, 1.12], [DECK, 0.93], [L, 0.9]]);
const yDeck = curve([[0, 0.54], [0.12, 0.6], [0.6, 0.69], [COWL, 0.78], [2.4, 0.8], [3.3, 0.84], [DECK, 0.87], [L, 0.86]]);
const xDeck = curve([[0, 0.84], [0.25, 0.93], [0.9, 0.96], [2.4, 0.97], [3.6, 0.98], [L, 0.95]]);
const yBot = line([[0, v.hApp], [0.35, v.hApp], [1.0, v.hBelly], [3.2, v.hBelly], [3.9, v.hDep], [L, v.hDep]]);
const plan = (s) => (s < 0.3 ? 0.9 + 0.1 * sin((PI / 2) * (s / 0.3)) : L - s < 0.25 ? 0.93 + 0.07 * sin((PI / 2) * ((L - s) / 0.25)) : 1);
const RA = r + 0.055;
const S = shell({ yTop, yDeck, xDeck, yBot, plan, RA, tuck: [0.86, 0.6], waist: (s, yd) => min(0.5, yd - 0.16), bulge: 0.012, crown: [0.86, 0.985] });
const { surf, normal, patch } = S;

// ---------------------------------------------------------------- body
patch(M.paint, 0.2, L - 0.2, 2, 8, 0, [1, -1], 170, 28);
patch(M.fascia, 0, 0.2, 2, 8, 0, [1, -1], 10, 28); // the grey nose
patch(M.fascia, L - 0.2, L, 2, 8, 0, [1, -1], 10, 28); // and tail
patch(M.trim, 0, L, 0, 2, 0, [1, -1], 120, 4);
S.caps(M.fascia, M.fascia);
// The black rubbing strip along the flank, and the grooves the panels are pressed with.
// A point on the flank at a given height, so a line can run level from nose to tail.
const atY = (s, y) => { let a = 2, b = 5.2; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (surf(s, m)[1] < y) a = m; else b = m; } return surf(s, (a + b) / 2); };
const level = (m, y, s0, s1, rad, out, skip) => { for (const sx of [1, -1]) { let last = null; for (let i = 0; i <= 90; i++) { const s = s0 + ((s1 - s0) * i) / 90; if (skip && skip(s)) { last = null; continue; } const q = atY(s, y), p = [sx * (q[0] + out), q[1], q[2]]; if (last) rod(m, last, p, rad, 6); last = p; } } };
level(M.trim, 0.56, 0.02, L - 0.02, 0.02, 0.004);
patch(M.cabin, 0.2, L - 0.2, 4.55, 4.6, 0.0015, [1, -1], 120, 1);
// Glass: screen, the door windows with their small opening panes, the quarter windows.
patch(M.trim, COWL + 0.02, PEAK + 0.02, 6.0, 8, 0.003, [1, -1], 14, 10);
patch(M.glass, COWL + 0.06, PEAK - 0.02, 6.1, 8, 0.007, [1, -1], 14, 10);
patch(M.trim, COWL + 0.2, BACK - 0.02, 5.08, 6.0, 0.003, [1, -1], 20, 6);
patch(M.glass, COWL + 0.26, 2.48, 5.18, 5.92, 0.007, [1, -1], 16, 6);
patch(M.glass, 2.54, BACK - 0.08, 5.18, 5.92, 0.007, [1, -1], 8, 6);
patch(M.trim, COWL + 0.5, 2.2, 5.2, 5.24, 0.009, [1, -1], 10, 1); // the toll window's lower bar
// Gullwing doors: shut lines down the flank and across the roof.
for (const s of [COWL + 0.16, BACK - 0.02]) patch(M.cabin, s, s + 0.008, 2.3, 7.3, 0.002, [1, -1], 1, 22);
patch(M.cabin, COWL + 0.16, BACK - 0.02, 7.28, 7.31, 0.002, [1, -1], 24, 1);
patch(M.cabin, COWL + 0.16, BACK - 0.02, 2.3, 2.32, 0.002, [1, -1], 24, 1);
// Bonnet grooves and the flap.
for (const u of [6.6, 7.35]) patch(M.cabin, 0.3, COWL - 0.05, u, u + 0.03, 0.002, [1, -1], 30, 1);
// The louvres over the back window.
{
  patch(M.trim, BACK, DECK - 0.1, 6.0, 8, 0.004, [1, -1], 20, 8);
  for (let i = 0; i < 9; i++) {
    const s = BACK + 0.06 + i * 0.1,
      p = surf(s, 8),
      w = surf(s, 6.3)[0];
    box(M.cabin, 0, p[1] + 0.022, p[2], 2 * w, 0.012, 0.085, -0.5);
  }
}
// Nose: four square lamps, the black grille between with its badge, the lip.
{
  const z = F - 0.003;
  box(M.cabin, 0, 0.5, z + 0.012, 1.5, 0.11, 0.03);
  for (const sx of [-1, 1])
    for (const k of [0, 1]) {
      box(M.chrome, sx * (0.44 + k * 0.2), 0.5, z + 0.004, 0.18, 0.1, 0.02);
      box(M.day, sx * (0.44 + k * 0.2), 0.5, z - 0.002, 0.16, 0.08, 0.02);
    }
  for (let i = 0; i < 4; i++) box(M.trim, 0, 0.465 + i * 0.024, z + 0.002, 0.62, 0.008, 0.02);
  box(M.chrome, 0, 0.5, z - 0.004, 0.13, 0.03, 0.01); // DMC
  box(M.trim, 0, v.hApp + 0.02, F + 0.03, 1.6, 0.04, 0.16);
  for (const sx of [-1, 1]) box(M.amber, sx * 0.78, 0.4, z + 0.004, 0.14, 0.04, 0.02);
}
// Tail: the grid lamps, the black panel between them, the plate.
{
  const z = F + L + 0.003;
  box(M.cabin, 0, 0.7, z - 0.01, 1.74, 0.17, 0.03);
  for (const sx of [-1, 1]) {
    box(M.tail, sx * 0.6, 0.7, z, 0.46, 0.13, 0.02);
    box(M.amber, sx * 0.3, 0.7, z, 0.12, 0.13, 0.02);
    for (let i = 1; i < 4; i++) box(M.cabin, sx * (0.37 + i * 0.115), 0.7, z + 0.004, 0.008, 0.13, 0.02);
    box(M.cabin, sx * 0.54, 0.7, z + 0.004, 0.6, 0.008, 0.02);
  }
  box(M.white, 0, 0.47, z + 0.004, 0.3, 0.15, 0.01);
  box(M.trim, 0, v.hDep + 0.03, F + L - 0.04, 1.6, 0.05, 0.14);
}
// Mirrors.
for (const sx of [-1, 1]) {
  const p = surf(COWL + 0.32, 5.05);
  rod(M.trim, [sx * p[0], p[1], p[2]], [sx * (p[0] + 0.08), p[1] + 0.03, p[2]], 0.012, 6);
  box(M.trim, sx * (p[0] + 0.13), p[1] + 0.05, p[2] + 0.01, 0.12, 0.08, 0.05);
}
// Dark wells behind the wheels.
box(M.cabin, 0, 0.36, F + aF, 2 * (v.wheels[1].lx - 0.14), 0.36, 2 * RA - 0.04);
box(M.cabin, 0, 0.38, F + aR, 2 * (v.wheels[1].lx - 0.16), 0.4, 2 * RA - 0.04);

// ---------------------------------------------------------------- the time machine
// Flux bands: a strip low along each flank, round the nose and round the tail. They glow blue as the car nears 88.
const inArch = (s) => Math.abs(s - aF) < RA + 0.05 || Math.abs(s - aR) < RA + 0.05;
level(M.coil, 0.33, 0.04, L - 0.04, 0.026, 0.012, inArch);
box(M.coil, 0, 0.33, F - 0.014, 1.66, 0.045, 0.02);
box(M.coil, 0, 0.33, F + L + 0.014, 1.7, 0.045, 0.02);
for (const sx of [-1, 1])
  for (const s of [0.12, 1.5, 2.0, 2.6, L - 0.1]) {
    const p = atY(s, 0.33);
    box(M.steel, sx * (p[0] + 0.014), p[1], p[2], 0.03, 0.07, 0.05); // the clamps that hold them
  }
// Cables from the nose to the rear deck, level along the flank above the rubbing strip, with a junction box.
for (const d of [0, 0.035]) level(d ? M.cable : M.brass, 0.66 - d, 0.9, 3.7, d ? 0.012 : 0.009, 0.012);
for (const sx of [-1, 1]) { const p = atY(2.75, 0.65); box(M.steel, sx * (p[0] + 0.02), p[1], p[2], 0.05, 0.08, 0.14); }
// The rear deck: two reactor vents with their fins, Mr. Fusion between them, and the boxes around.
{
  const zs = F + DECK + 0.14,
    y0 = yTop(DECK + 0.14);
  for (const sx of [-1, 1]) {
    const g = new T.CylinderGeometry(0.15, 0.2, 0.26, 4, 1).rotateY(PI / 4);
    solid(M.steel, g, sx * 0.4, y0 + 0.12, zs);
    box(M.cabin, sx * 0.4, y0 + 0.252, zs, 0.2, 0.01, 0.2);
    for (let i = 0; i < 5; i++) box(M.steel, sx * 0.4, y0 + 0.265, zs - 0.08 + i * 0.04, 0.2, 0.03, 0.006, -0.5);
    box(M.steel, sx * 0.72, y0 + 0.05, zs - 0.05, 0.2, 0.1, 0.3);
    rod(M.cable, [sx * 0.72, y0 + 0.1, zs - 0.15], [sx * 0.5, y0 + 0.16, zs - 0.4], 0.016, 6);
  }
  solid(M.white, new T.CylinderGeometry(0.085, 0.1, 0.3, 20), 0, y0 + 0.18, zs + 0.02); // Mr. Fusion
  solid(M.steel, new T.CylinderGeometry(0.1, 0.1, 0.03, 20), 0, y0 + 0.335, zs + 0.02);
  solid(M.white, new T.CylinderGeometry(0.05, 0.085, 0.07, 16), 0, y0 + 0.38, zs + 0.02);
  box(M.steel, 0, y0 + 0.03, zs + 0.02, 0.34, 0.06, 0.3);
  box(M.steel, 0, y0 + 0.02, zs - 0.34, 1.5, 0.035, 0.06); // the bar across the louvres' foot
}
// The plutonium chamber's ring behind the cabin and the "wormhole emitter" strip over the screen.
box(M.steel, 0, yTop(PEAK + 0.1) + 0.02, F + PEAK + 0.1, 0.9, 0.03, 0.08);
box(M.coil, 0, yTop(PEAK + 0.1) + 0.04, F + PEAK + 0.1, 0.8, 0.012, 0.03);

// ---------------------------------------------------------------- wheels: the turbine-vane alloys
function wheel(tw) {
  const { h } = tyre(C.K, M, r, tw, { blocks: 56, lug: 0, rimR: 0.6 });
  const la = (m, pts, n = 48) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  la(M.rim, [[0.6, 0.98], [0.63, 1.0], [0.635, 0.9], [0.59, 0.84], [0.59, -0.95], [0.63, -1.0], [0.6, -0.98], [0.56, -0.9], [0.56, 0.7], [0.6, 0.98]]);
  la(M.rim, [[0.57, 0.72], [0.3, 0.62], [0.16, 0.7], [0, 0.7]], 40);
  for (let i = 0; i < 20; i++) {
    const a = (i * PI) / 10;
    solid(M.cabin, new T.BoxGeometry(0.006, r * 0.2, r * 0.035).translate(h * 0.69, r * 0.42, 0).rotateX(a)); // the vanes' shadows
  }
  la(M.trim, [[0.12, 0.72], [0.1, 0.8], [0, 0.8]], 16);
  la(M.disc, [[0.5, 0.2], [0.5, 0.08], [0.2, 0.08], [0.2, 0.2], [0.5, 0.2]], 32);
}
await finish(wheel, { widths: [0.2, 0.24] });
