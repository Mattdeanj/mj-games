// node tools/rig-hero/deltas4.mjs : builds client/games/rig-hero/models/lancia-delta-s4.glb.
// Lancia Delta S4, Group B: a Delta-shaped shell over a mid engine. The upright hatchback profile, the bonnet that is
// one big radiator exit, the scoops on the rear pillars and roof for the engine behind the seats, the wing on the roof's
// edge, white with dark blue, light blue and red racing stripes. Built on coupe.mjs; the lines are an estimate.
import { T, PI, mat, coupe } from "./coupe.mjs";
import { curve } from "./loft.mjs";
const L = 3.99, COWL = 1.15, PEAK = 1.72, BACK = 2.95, DECK = 3.6;
await coupe("lancia-delta-s4", {
  mats: { paint: mat("Paint", 0xf4f2ea, 0.3, 0.36, { clearcoat: 0.8, clearcoatRoughness: 0.2 }), red: mat("Red", 0xc4161c, 0.2, 0.4), navy: mat("Navy", 0x14234f, 0.2, 0.4), sky: mat("Sky", 0x4aa3df, 0.2, 0.4), white: mat("Rim", 0xf4f4f0, 0.3, 0.4), flap: mat("Flap", 0xb01818, 0, 0.8), yellow: mat("Lamp", 0xfff2b0, 0.1, 0.2, { emissive: 0xffe9a0, emissiveIntensity: 1.6 }) },
  lines: {
    yTop: curve([[0, 0.72], [0.08, 0.82], [0.5, 0.88], [COWL, 0.95], [PEAK, 1.33], [2.3, 1.36], [BACK, 1.34], [DECK, 1.0], [L, 0.96]]),
    yDeck: curve([[0, 0.66], [0.08, 0.76], [0.5, 0.83], [COWL, 0.9], [2.3, 0.94], [DECK, 0.95], [L, 0.92]]),
    xDeck: curve([[0, 0.8], [0.15, 0.87], [0.6, 0.9], [2.4, 0.91], [3.6, 0.91], [L, 0.86]]),
    plan: (s) => (s < 0.12 ? 0.93 + 0.07 * (s / 0.12) : 1),
  },
  COWL, PEAK, BACK, DECK, quarter: 2.3, door: [COWL + 0.12, 2.32],
  shell: { tuck: [0.86, 0.76], waist: (s, yd) => yd - 0.3, bulge: 0.045, crown: [0.84, 0.985] },
  wheel: { spokes: 5, spokeW: 0.2, rimR: 0.62, rim: "white", widths: [0.25, 0.27], tyre: { blocks: 34, lug: 0.7 } },
  build({ F, v, r, aF, aR, M, box, rod, solid, surf, atY, level, band, inArch, RA }) {
    // the stripes: along the flank at the waist, and over the bonnet and roof down the middle
    band(M.navy, 0.6, 0.66, 0.05, L - 0.03, inArch); band(M.sky, 0.66, 0.7, 0.05, L - 0.03, inArch); band(M.red, 0.7, 0.76, 0.05, L - 0.03, inArch);
    for (const [m, x, w] of [[M.navy, -0.1, 0.1], [M.sky, 0, 0.1], [M.red, 0.1, 0.1]]) { box(m, x, 1.368, F + 2.35, w, 0.006, 1.1); }
    // The front: four round lamps in a black grille, the split grille shield, driving lamps in the dam.
    const z = F - 0.004;
    box(M.cabin, 0, 0.7, z, 1.6, 0.17, 0.02);
    for (const sx of [-1, 1]) for (const k of [0, 1]) { solid(M.chrome, new T.CylinderGeometry(0.075, 0.075, 0.02, 20).rotateX(PI / 2), sx * (0.42 + k * 0.2), 0.7, z - 0.008); solid(k ? M.day : M.yellow, new T.CylinderGeometry(0.064, 0.064, 0.02, 20).rotateX(PI / 2), sx * (0.42 + k * 0.2), 0.7, z - 0.014); }
    box(M.chrome, 0, 0.7, z - 0.008, 0.2, 0.13, 0.02); box(M.cabin, 0, 0.7, z - 0.012, 0.012, 0.13, 0.02);
    box(M.paint, 0, 0.42, F - 0.08, 1.86, 0.32, 0.18); box(M.cabin, 0, 0.46, F - 0.172, 1.2, 0.16, 0.02);
    for (const sx of [-1, 1]) { box(M.paint, sx * 0.97, 0.5, F, 0.04, 0.26, 0.36, 0.25); }
    box(M.trim, 0, v.hApp + 0.015, F - 0.08, 1.9, 0.03, 0.26);
    // the bonnet: the radiator's exit, a wide dark opening with a lip behind it
    box(M.cabin, 0, 0.895, F + 0.62, 1.1, 0.012, 0.42, -0.09); box(M.paint, 0, 0.93, F + 0.86, 1.16, 0.05, 0.03);
    for (let i = 0; i < 4; i++) box(M.steel, 0, 0.9, F + 0.47 + i * 0.1, 1.08, 0.014, 0.012, -0.09);
    // boxed arches and sills
    for (const [za, w] of [[aF, 0.06], [aR, 0.08]]) for (const sx of [-1, 1]) { const n = 9; for (let i = 0; i < n; i++) { const a = (i + 0.5) * (PI / n), R1 = RA + 0.03; box(M.paint, sx * (0.95 + w / 2), r + R1 * Math.sin(a), F + za - R1 * Math.cos(a), w + 0.04, 0.07, (PI * R1) / n + 0.02, -(PI / 2 - a)); } }
    for (const sx of [-1, 1]) box(M.paint, sx * 0.97, 0.29, F + (aF + aR) / 2, 0.08, 0.14, aR - aF - 2 * RA);
    // air for the engine: a scoop on each rear pillar, one on the roof
    for (const sx of [-1, 1]) { const p = surf(2.72, 5.5); box(M.paint, sx * (p[0] + 0.05), p[1] + 0.02, p[2], 0.12, 0.3, 0.46); box(M.cabin, sx * (p[0] + 0.05), p[1] + 0.02, p[2] - 0.232, 0.09, 0.25, 0.01); }
    box(M.paint, 0, 1.4, F + 2.5, 0.7, 0.08, 0.5); box(M.cabin, 0, 1.4, F + 2.245, 0.62, 0.06, 0.01);
    // the wing on the roof's edge and the deflector under it; the tail is mesh, lamps and a big exhaust
    for (const sx of [-1, 1]) box(M.paint, sx * 0.84, 1.36, F + 3.2, 0.03, 0.26, 0.5);
    box(M.paint, 0, 1.48, F + 3.22, 1.72, 0.03, 0.42, -0.18); box(M.paint, 0, 1.53, F + 3.42, 1.72, 0.07, 0.02);
    box(M.paint, 0, 1.06, F + L - 0.1, 1.7, 0.025, 0.3, -0.5);
    const zt = F + L + 0.004;
    box(M.cabin, 0, 0.66, zt - 0.006, 1.66, 0.42, 0.02);
    for (let i = 0; i < 8; i++) box(M.steel, 0, 0.48 + i * 0.045, zt, 1.1, 0.008, 0.02);
    for (const sx of [-1, 1]) { box(M.tail, sx * 0.7, 0.74, zt + 0.002, 0.24, 0.2, 0.02); box(M.amber, sx * 0.7, 0.58, zt + 0.002, 0.24, 0.08, 0.02); box(M.flap, sx * 0.88, 0.25, F + aR + RA + 0.06, 0.28, 0.3, 0.02); box(M.flap, sx * 0.88, 0.25, F + aF + RA + 0.06, 0.26, 0.26, 0.02); }
    box(M.paint, 0, v.hDep + 0.08, F + L - 0.06, 1.84, 0.16, 0.16);
    rod(M.steel, [0.3, 0.36, F + L - 0.1], [0.3, 0.36, F + L + 0.07], 0.05, 12);
    for (const sx of [-1, 1]) { const p = surf(COWL + 0.3, 5.05); box(M.paint, sx * (p[0] + 0.09), p[1] + 0.06, p[2], 0.14, 0.09, 0.06); }
  },
});
