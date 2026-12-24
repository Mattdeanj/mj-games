// node tools/rig-hero/rb1.mjs : builds client/games/rig-hero/models/red-bull-rb1.glb.
// Red Bull RB1, the 2005 car and the team's only V10: a needle nose over a raised two-element front wing, the narrow
// tub with the driver's helmet in the open cockpit, airbox and falling engine cover, undercut sidepods drawn in to a
// coke-bottle tail, bargeboards, wishbones in the open, a tall narrow rear wing. Dark blue with a yellow nose and red
// and silver flashes. Built on loft.mjs (two shells: the tub, and the sidepods); the lines are an estimate.
import { T, PI, car, curve, line, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs } = Math;
const C = car("red-bull-rb1", {
  paint: mat("Paint", 0x14224a, 0.4, 0.3, { clearcoat: 1, clearcoatRoughness: 0.08 }),
  yellow: mat("Yellow", 0xf5c20a, 0.3, 0.35, { clearcoat: 0.8 }),
  red: mat("Red", 0xc8102e, 0.3, 0.35, { clearcoat: 0.8 }),
  silver: mat("Silver", 0xb9bec6, 0.7, 0.3, { clearcoat: 0.8 }),
  carbon: mat("Carbon", 0x121315, 0.4, 0.4, { clearcoat: 0.5 }),
  helmet: mat("Helmet", 0x1c2f6e, 0.3, 0.25, { clearcoat: 1 }),
});
const { rig, v, F, L, aF, aR, r, M, both, solid, box, rod, shell, part, finish } = C;
const HX = v.wheels[1].lx; // wheel centre, half track

// ---------------------------------------------------------------- the tub, airbox and engine cover
const A = shell({
  yTop: curve([[0, 0.25], [0.3, 0.31], [aF, 0.43], [1.7, 0.56], [2.38, 0.6], [2.5, 0.9], [2.66, 0.95], [3.0, 0.78], [3.6, 0.54], [4.2, 0.36], [L, 0.3]]),
  yDeck: curve([[0, 0.2], [0.3, 0.25], [aF, 0.34], [1.7, 0.45], [2.4, 0.5], [3.2, 0.44], [4.2, 0.3], [L, 0.26]]),
  xDeck: curve([[0, 0.05], [0.3, 0.09], [aF, 0.18], [1.7, 0.28], [2.3, 0.31], [3.0, 0.25], [4.0, 0.15], [L, 0.1]]),
  yBot: line([[0, 0.17], [0.4, 0.2], [aF, 0.16], [1.5, v.hBelly + 0.02], [3.9, v.hBelly + 0.02], [L, 0.16]]),
  RA: 0, tuck: [0.82, 0.3], waist: (s, yd) => yd - 0.12, bulge: 0.012, crown: [0.8, 0.97],
});
A.patch(M.paint, 0.3, L, 2, 8, 0, [1, -1], 150, 26);
A.patch(M.yellow, 0, 0.3, 2, 8, 0, [1, -1], 14, 26); // the yellow nose
A.patch(M.carbon, 0, L, 0, 2, 0, [1, -1], 100, 4);
A.caps(M.yellow, M.carbon);
A.patch(M.silver, 0.34, aF + 0.5, 7.2, 8, 0.003, [1, -1], 30, 3); // silver along the top of the nose
A.patch(M.red, 2.7, 3.9, 5.2, 6.2, 0.003, [1, -1], 30, 4); // red flash on the engine cover
A.patch(M.cabin, 1.72, 2.34, 6.6, 8, 0.004, [1, -1], 16, 6); // the cockpit opening
solid(M.helmet, new T.SphereGeometry(0.13, 20, 14), 0, 0.66, F + 2.12);
box(M.glass, 0, 0.67, F + 2.03, 0.2, 0.07, 0.06); // visor
box(M.glass, 0, 0.63, F + 1.74, 0.36, 0.07, 0.012, 0.5); // the low wind deflector ahead of the cockpit
for (const sx of [-1, 1]) box(M.carbon, sx * 0.2, 0.6, F + 2.2, 0.08, 0.1, 0.4); // cockpit sides, headrest
solid(M.cabin, new T.CylinderGeometry(0.11, 0.13, 0.02, 16).rotateX(PI / 2 - 0.3), 0, 0.88, F + 2.47); // airbox mouth
box(M.silver, 0, 0.97, F + 2.62, 0.03, 0.06, 0.1); // camera pod
solid(M.day, new T.SphereGeometry(0.012, 8, 6), 0, 0.975, F + 2.568); // its lens (the model checks want a white lamp on every rig)
// ---------------------------------------------------------------- sidepods: a second surface, undercut and waisted
const B = shell({
  yTop: curve([[0, 0.5], [1.9, 0.5], [2.4, 0.54], [3.0, 0.5], [3.7, 0.36], [L, 0.3]]),
  yDeck: curve([[0, 0.44], [1.9, 0.44], [2.4, 0.48], [3.0, 0.44], [3.7, 0.3], [L, 0.26]]),
  xDeck: curve([[0, 0.7], [1.9, 0.7], [2.3, 0.72], [2.9, 0.66], [3.4, 0.46], [3.8, 0.3], [L, 0.2]]),
  yBot: line([[0, 0.1], [L, 0.1]]),
  RA: 0, tuck: [0.9, 0.88], waist: (s, yd) => yd - 0.12, bulge: 0.02, crown: [0.9, 0.99],
});
B.patch(M.paint, 1.92, 3.85, 2, 8, 0, [1, -1], 80, 22);
B.patch(M.red, 2.0, 3.2, 3.2, 4.2, 0.003, [1, -1], 30, 3);
for (const sx of [-1, 1]) { box(M.cabin, sx * 0.52, 0.31, F + 1.925, 0.34, 0.32, 0.02); box(M.paint, sx * 0.52, 0.5, F + 1.93, 0.4, 0.02, 0.05); box(M.paint, sx * 0.71, 0.31, F + 1.93, 0.02, 0.36, 0.05); }
// the floor and its plank, bargeboards, mirrors
box(M.carbon, 0, v.hBelly + 0.012, F + 2.85, 1.4, 0.024, 2.7);
box(M.carbon, 0, v.hBelly + 0.03, F + 1.3, 0.36, 0.02, 0.5);
for (const sx of [-1, 1]) {
  box(M.carbon, sx * 0.42, 0.26, F + 1.62, 0.012, 0.3, 0.5, 0, sx * -0.22);
  box(M.carbon, sx * 0.6, 0.2, F + 1.78, 0.012, 0.2, 0.3, 0, sx * -0.3);
  rod(M.carbon, [sx * 0.28, 0.58, F + 1.72], [sx * 0.46, 0.64, F + 1.72], 0.008, 6); box(M.paint, sx * 0.5, 0.65, F + 1.72, 0.1, 0.055, 0.04);
  box(M.paint, sx * 0.66, 0.6, F + 2.9, 0.012, 0.16, 0.3, 0, sx * 0.2); // the little chimney wing ahead of the rear wheel
}
// ---------------------------------------------------------------- front wing: raised, two elements, end plates
{
  const y = v.hApp, z = F + 0.06;
  box(M.silver, 0, y + 0.012, z, 1.4, 0.024, 0.3, 0.06);
  box(M.paint, 0, y + 0.08, z + 0.17, 1.38, 0.018, 0.16, -0.35);
  for (const sx of [-1, 1]) { box(M.paint, sx * 0.7, y + 0.09, z + 0.06, 0.014, 0.2, 0.46); box(M.red, sx * 0.708, y + 0.09, z + 0.06, 0.004, 0.08, 0.3); rod(M.carbon, [sx * 0.08, y + 0.03, z + 0.02], [sx * 0.05, 0.2, z + 0.06], 0.012, 6); }
}
// ---------------------------------------------------------------- rear wing, beam wing, crash structure and light, diffuser
{
  const z = F + aR + 0.42;
  for (const sx of [-1, 1]) { box(M.paint, sx * 0.5, 0.66, z, 0.014, 0.62, 0.36); box(M.red, sx * 0.508, 0.8, z, 0.004, 0.2, 0.3); }
  box(M.paint, 0, 0.9, z - 0.02, 1.0, 0.02, 0.26, -0.22); box(M.silver, 0, 0.955, z + 0.12, 1.0, 0.016, 0.14, -0.6);
  box(M.carbon, 0, 0.46, z, 1.0, 0.016, 0.2, -0.12);
  box(M.carbon, 0, 0.3, F + L - 0.14, 0.14, 0.14, 0.3); solid(M.tail, new T.BoxGeometry(0.08, 0.12, 0.02), 0, 0.3, F + L + 0.012);
  box(M.carbon, 0, v.hDep + 0.012, F + L - 0.16, 1.0, 0.024, 0.4);
  for (let i = -2; i <= 2; i++) box(M.carbon, i * 0.2, v.hDep + 0.09, F + L - 0.16, 0.012, 0.15, 0.4);
  for (const sx of [-1, 1]) rod(M.steel, [sx * 0.12, 0.5, F + 3.7], [sx * 0.14, 0.52, F + 3.9], 0.04, 10); // exhausts
}
// ---------------------------------------------------------------- suspension in the open: wishbones, push rods, track rods
for (const [za, front, xi, yi] of [[F + aF, true, 0.17, 0.36], [F + aR, false, 0.16, 0.3]])
  for (const sx of [-1, 1]) {
    const hub = [sx * (HX - 0.16), r, za];
    for (const dy of [0.11, -0.11]) for (const dz of [-0.26, 0.22]) rod(M.carbon, [hub[0], r + dy, za], [sx * xi, yi + dy * 0.8, za + dz], 0.011, 6);
    rod(M.carbon, [hub[0], r - 0.1, za], [sx * (xi + 0.02), yi + 0.14, za + 0.02], 0.012, 6); // push rod
    if (front) rod(M.carbon, [hub[0], r + 0.03, za - 0.09], [sx * xi, yi + 0.03, za - 0.12], 0.009, 6); // track rod
    else rod(M.steel, [hub[0], r, za], [sx * 0.1, r - 0.02, za], 0.018, 8); // drive shaft
    solid(M.carbon, new T.CylinderGeometry(r * 0.52, r * 0.52, 0.05, 20).rotateZ(PI / 2), hub[0] + sx * 0.02, r, za); // brake drum shroud
  }
// ---------------------------------------------------------------- wheels: 13 inch magnesium rims, wide tyres
function wheel(tw) {
  const { h } = tyre(C.K, M, r, tw, { blocks: 70, lug: 0, rimR: 0.52 });
  const la = (m, pts, n = 48) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  la(M.rim, [[0.52, 0.98], [0.55, 1.0], [0.555, 0.9], [0.51, 0.84], [0.51, -0.95], [0.55, -1.0], [0.52, -0.98], [0.48, -0.9], [0.48, 0.5], [0.52, 0.98]]);
  for (let i = 0; i < 14; i++) { const a = (i * PI) / 7; solid(M.rim, new T.BoxGeometry(0.014, r * 0.36, r * 0.035).translate(h * 0.5, r * 0.31, 0).rotateX(a)); }
  la(M.rim, [[0.15, 0.46], [0.13, 0.6], [0, 0.6]], 16);
  solid(M.silver, new T.CylinderGeometry(r * 0.07, r * 0.07, 0.03, 6).rotateZ(PI / 2), h * 0.62, 0, 0); // the single wheel nut
  la(M.disc, [[0.44, 0.2], [0.44, 0.1], [0.2, 0.1], [0.2, 0.2], [0.44, 0.2]], 32);
}
await finish(wheel, { widths: [0.3, 0.36] });
