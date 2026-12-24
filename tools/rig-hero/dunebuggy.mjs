// node tools/rig-hero/dunebuggy.mjs : builds client/games/rig-hero/models/dune-buggy.glb.
// A Manx-style dune buggy on a shortened Beetle floorpan with a V8 hung out the back: the one-piece fibreglass tub in
// metalflake orange, bug-eye lamps on the nose, a flat screen, a roll hoop, the engine in the open with eight pipes,
// skinny ribbed tyres in front and wide paddle tyres behind. Built on loft.mjs; the lines are an estimate.
import { T, PI, car, curve, line, mat, tyre } from "./loft.mjs";
const { sin, cos, min, max, abs } = Math;
const C = car("dune-buggy", {
  paint: mat("Paint", 0xf07c12, 0.55, 0.3, { clearcoat: 1, clearcoatRoughness: 0.08 }),
  seat: mat("Seat", 0x1a1a1c, 0, 0.7),
  block: mat("Block", 0xd25a12, 0.4, 0.5),
  white: mat("White", 0xe9e9e4, 0.1, 0.4),
});
const { rig, v, F, L, aF, aR, r, M, both, solid, box, rod, shell, part, finish } = C;
const END = aR + 0.12; // the tub stops just behind the rear axle; the engine carries on from there
const COWL = 1.1, BACK = 2.02;

// ---------------------------------------------------------------- the tub
const yTop = curve([[0, 0.74], [0.1, 0.84], [0.45, 0.93], [COWL, 0.96], [1.5, 0.9], [BACK, 0.94], [2.4, 0.98], [END, 0.9], [L, 0.9]]);
const yDeck = curve([[0, 0.66], [0.1, 0.74], [0.45, 0.82], [COWL, 0.86], [1.5, 0.84], [BACK, 0.86], [2.4, 0.88], [END, 0.82], [L, 0.82]]);
const xDeck = curve([[0, 0.42], [0.2, 0.62], [0.62, 0.8], [1.0, 0.72], [1.6, 0.74], [2.3, 0.9], [END, 0.88], [L, 0.88]]);
const yBot = line([[0, v.hApp], [0.2, v.hApp], [0.95, v.hBelly], [2.5, v.hBelly], [END, 0.46], [L, 0.46]]);
const plan = (s) => (s < 0.25 ? 0.8 + 0.2 * sin((PI / 2) * (s / 0.25)) : 1);
const RA = r + 0.07;
const S = shell({ yTop, yDeck, xDeck, yBot, plan, RA, tuck: [0.8, 0.7], waist: (s, yd) => yd - 0.2, bulge: 0.02, crown: [0.75, 0.97] });
const { surf, normal, patch } = S;
patch(M.paint, 0, END, 2, 8, 0, [1, -1], 130, 28);
patch(M.trim, 0, END, 0, 2, 0, [1, -1], 80, 4);
{ // close the tub's ends
  const cap = (s, m, flip) => { const pts = []; for (let u = 0; u <= 8.001; u += 0.25) pts.push(surf(s, u)); for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], q = [[a[0], a[1], a[2]], [b[0], b[1], b[2]], [-b[0], b[1], b[2]], [-a[0], a[1], a[2]]]; C.K.flat ? C.K.flat(m, flip ? q.reverse() : q) : box(m, 0, (a[1] + b[1]) / 2, a[2], 2 * max(a[0], b[0]), abs(b[1] - a[1]) + 0.002, 0.004); } };
  cap(0.001, M.paint, false); cap(END - 0.001, M.trim, true);
}
// The cockpit: a dark well cut into the top, two bucket seats, the wheel and the shifter.
patch(M.cabin, COWL + 0.08, BACK - 0.02, 6.05, 8, 0.004, [1, -1], 20, 8);
for (const sx of [-1, 1]) {
  box(M.seat, sx * 0.3, 0.8, F + 1.55, 0.42, 0.1, 0.46);
  box(M.seat, sx * 0.3, 1.08, F + 1.86, 0.42, 0.62, 0.1, -0.22);
  box(M.seat, sx * 0.3, 1.42, F + 1.95, 0.24, 0.16, 0.08, -0.22);
}
solid(M.trim, new T.TorusGeometry(0.17, 0.016, 8, 24).rotateX(-0.5), -0.3, 1.04, F + 1.34);
rod(M.steel, [-0.3, 1.04, F + 1.34], [-0.3, 0.86, F + 1.12], 0.014, 6);
rod(M.chrome, [0.02, 0.8, F + 1.5], [0.02, 1.0, F + 1.46], 0.01, 6);
solid(M.white, new T.SphereGeometry(0.03, 10, 8), 0.02, 1.01, F + 1.46);
// The flat screen in its chrome frame.
{
  const z0 = F + COWL + 0.02, z1 = z0 + 0.16, y0 = yTop(COWL) - 0.01, y1 = y0 + 0.46, x = 0.6;
  for (const sx of [-1, 1]) rod(M.chrome, [sx * x, y0, z0], [sx * x, y1, z1], 0.014, 8);
  rod(M.chrome, [-x, y1, z1], [x, y1, z1], 0.014, 8);
  rod(M.chrome, [-x, y0 + 0.02, z0 + 0.006], [x, y0 + 0.02, z0 + 0.006], 0.012, 8);
  both(M.glass, [[0, y0 + 0.02, z0 + 0.006], [x, y0 + 0.02, z0 + 0.006], [x, y1, z1], [0, y1, z1]]);
}
// Bug-eye headlamps on the nose, the front bumper hoop, turn lamps.
for (const sx of [-1, 1]) {
  const p = surf(0.3, 7.0), zz = p[2];
  solid(M.chrome, new T.SphereGeometry(0.085, 16, 12).scale(1, 1, 1.25), sx * 0.3, p[1] + 0.1, zz + 0.02);
  solid(M.day, new T.CylinderGeometry(0.072, 0.072, 0.02, 20).rotateX(PI / 2), sx * 0.3, p[1] + 0.1, zz - 0.09);
  rod(M.chrome, [sx * 0.3, p[1] - 0.02, zz + 0.03], [sx * 0.3, p[1] + 0.05, zz + 0.03], 0.02, 8);
  solid(M.amber, new T.SphereGeometry(0.035, 10, 8), sx * 0.52, yDeck(0.4) + 0.05, F + 0.36);
  rod(M.chrome, [sx * 0.34, 0.6, F - 0.1], [sx * 0.3, 0.62, F + 0.25], 0.018, 8);
}
rod(M.chrome, [-0.34, 0.6, F - 0.1], [0.34, 0.6, F - 0.1], 0.018, 8);
rod(M.chrome, [-0.34, 0.74, F - 0.08], [0.34, 0.74, F - 0.08], 0.018, 8);
for (const sx of [-1, 1]) rod(M.chrome, [sx * 0.34, 0.6, F - 0.1], [sx * 0.34, 0.74, F - 0.08], 0.018, 8);
// The front beam and its trailing arms, out in the open ahead of the tub as on a Beetle.
for (const y of [0.42, 0.52]) rod(M.steel, [-0.5, y, F + aF - 0.04], [0.5, y, F + aF - 0.04], 0.028, 10);
for (const sx of [-1, 1]) {
  rod(M.steel, [sx * 0.5, 0.47, F + aF - 0.04], [sx * (v.wheels[1].lx - 0.12), r * 0.88, F + aF], 0.02, 8);
  rod(M.chrome, [sx * 0.46, 0.5, F + aF + 0.02], [sx * 0.4, 0.8, F + aF + 0.08], 0.022, 8); // shock
}
// The roll hoop with its braces back to the frame.
{
  const z = F + BACK + 0.06, x = 0.66, y1 = rig.roof;
  for (const sx of [-1, 1]) {
    rod(M.chrome, [sx * x, 0.86, z], [sx * (x - 0.06), y1 - 0.08, z], 0.024, 10);
    rod(M.chrome, [sx * (x - 0.06), y1 - 0.08, z], [sx * (x - 0.16), y1, z], 0.024, 10);
    rod(M.chrome, [sx * (x - 0.1), y1 - 0.04, z], [sx * 0.5, 0.92, F + END - 0.1], 0.02, 8);
  }
  rod(M.chrome, [-(x - 0.16), y1, z], [x - 0.16, y1, z], 0.024, 10);
  for (let i = 0; i < 4; i++) solid(M.day, new T.CylinderGeometry(0.055, 0.055, 0.05, 14).rotateX(PI / 2), -0.36 + i * 0.24, y1 + 0.08, z - 0.01); // the light bar
}
// ---------------------------------------------------------------- the V8, out in the open
{
  const z0 = F + END + 0.02, zc = z0 + 0.27, y0 = 0.72;
  box(M.steel, 0, y0 - 0.1, zc - 0.36, 0.3, 0.3, 0.36); // the transaxle ahead of it
  box(M.block, 0, y0 + 0.02, zc, 0.36, 0.3, 0.5); // the block
  box(M.steel, 0, y0 - 0.15, zc - 0.04, 0.3, 0.06, 0.4); // sump
  for (const sx of [-1, 1]) {
    box(M.block, sx * 0.23, y0 + 0.17, zc, 0.2, 0.16, 0.48, 0, 0, sx * -0.75); // the heads, in a V
    box(M.chrome, sx * 0.3, y0 + 0.28, zc, 0.17, 0.06, 0.46, 0, 0, sx * -0.75); // rocker covers
    // four pipes a side sweeping up and back into the open
    for (let i = 0; i < 4; i++) {
      const z = zc - 0.18 + i * 0.12, a = [sx * 0.36, y0 + 0.12, z], b = [sx * 0.52, y0 + 0.2, z + 0.03], c = [sx * 0.58, y0 + 0.58, z + 0.16 + i * 0.02];
      rod(M.chrome, a, b, 0.024, 8); rod(M.chrome, b, c, 0.024, 8);
      solid(M.chrome, new T.SphereGeometry(0.024, 8, 6), ...b);
    }
  }
  // intake: a tunnel ram with two carburettors and a scoop
  box(M.chrome, 0, y0 + 0.3, zc, 0.2, 0.14, 0.4);
  for (const dz of [-0.11, 0.11]) { box(M.steel, 0, y0 + 0.42, zc + dz, 0.16, 0.1, 0.16); solid(M.chrome, new T.CylinderGeometry(0.1, 0.1, 0.07, 18), 0, y0 + 0.51, zc + dz); }
  // front pulleys and belt (at the tail end here), fan
  solid(M.steel, new T.CylinderGeometry(0.09, 0.09, 0.03, 16).rotateX(PI / 2), 0, y0 - 0.02, zc + 0.265);
  solid(M.steel, new T.CylinderGeometry(0.06, 0.06, 0.03, 14).rotateX(PI / 2), 0.15, y0 + 0.2, zc + 0.265);
  solid(M.steel, new T.CylinderGeometry(0.05, 0.05, 0.03, 14).rotateX(PI / 2), -0.15, y0 + 0.2, zc + 0.265);
  for (const [a, b] of [[[0, y0 - 0.02], [0.15, y0 + 0.2]], [[0.15, y0 + 0.2], [-0.15, y0 + 0.2]], [[-0.15, y0 + 0.2], [0, y0 - 0.02]]]) rod(M.rubber, [a[0], a[1], zc + 0.275], [b[0], b[1], zc + 0.275], 0.012, 6);
  // the cage that guards it, and the tail lamps on it
  for (const sx of [-1, 1]) {
    rod(M.steel, [sx * 0.5, 0.92, F + END - 0.1], [sx * 0.42, 0.9, F + L - 0.03], 0.02, 8);
    rod(M.steel, [sx * 0.42, 0.9, F + L - 0.03], [sx * 0.36, v.hDep + 0.03, F + L - 0.03], 0.02, 8);
    rod(M.steel, [sx * 0.36, v.hDep + 0.03, F + L - 0.03], [sx * 0.3, 0.5, F + END], 0.02, 8);
    solid(M.tail, new T.CylinderGeometry(0.05, 0.05, 0.03, 14).rotateX(PI / 2), sx * 0.7, 0.8, F + END + 0.012);
  }
  rod(M.steel, [-0.42, 0.9, F + L - 0.03], [0.42, 0.9, F + L - 0.03], 0.02, 8);
  box(M.steel, 0, v.hDep + 0.02, F + L - 0.06, 0.76, 0.04, 0.12);
  // swing axles out to the rear wheels
  for (const sx of [-1, 1]) { rod(M.steel, [sx * 0.15, y0 - 0.12, zc - 0.36], [sx * (v.wheels[3].lx - 0.2), r, F + aR], 0.03, 10); rod(M.chrome, [sx * 0.5, r + 0.02, F + aR - 0.1], [sx * 0.45, 0.84, F + aR - 0.2], 0.03, 8); }
}
// ---------------------------------------------------------------- wheels: chrome steelies; ribbed fronts, paddles behind
function wheel(tw) {
  const rear = tw > 0.3;
  const { h } = tyre(C.K, M, r, tw, rear ? { blocks: 40, lug: 0, rimR: 0.52 } : { blocks: 60, lug: 0, rimR: 0.52 });
  const la = (m, pts, n = 40) => solid(m, new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(r * a, h * b)), n).rotateZ(-PI / 2));
  if (rear) for (let i = 0; i < 14; i++) { // the paddles: scoops standing across the tread
    const a = (i * 2 * PI) / 14, g = new T.BoxGeometry(tw * 0.98, r * 0.11, 0.035).rotateX(0.35).translate(0, r * 0.985, 0).rotateX(a);
    solid(M.rubber, g);
  } else for (const b of [-0.5, 0, 0.5]) la(M.rubber, [[0.955, b - 0.12], [0.985, b - 0.08], [0.985, b + 0.08], [0.955, b + 0.12]], 48); // three ribs
  la(M.chrome, [[0.52, 0.98], [0.55, 1.0], [0.555, 0.9], [0.51, 0.84], [0.51, -0.95], [0.55, -1.0], [0.52, -0.98], [0.48, -0.9], [0.48, 0.6], [0.52, 0.98]]);
  la(M.chrome, [[0.49, 0.62], [0.3, rear ? 0.2 : 0.5], [0.16, rear ? 0.26 : 0.6], [0, rear ? 0.26 : 0.6]], 32);
  for (let i = 0; i < 5; i++) { const a = (i * 2 * PI) / 5; solid(M.steel, new T.CylinderGeometry(0.012, 0.012, 0.03, 6).rotateZ(PI / 2), h * (rear ? 0.3 : 0.64), r * 0.12 * cos(a), r * 0.12 * sin(a)); }
  la(M.rim, [[0.07, rear ? 0.3 : 0.64], [0.05, rear ? 0.4 : 0.76], [0, rear ? 0.4 : 0.76]], 14);
}
await finish(wheel, { widths: [0.17, 0.44] });
