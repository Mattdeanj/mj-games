// node tools/rig-hero/gt3rs.mjs : builds client/games/rig-hero/models/porsche-gt3-rs.glb.
// Porsche 911 GT3 RS (992): the 911 teardrop with everything the RS adds: nostrils in the bonnet for the centre
// radiator, louvres over the front wheels, side blades, the swan-neck wing taller than the roof, centre-lock wheels.
// Built on coupe.mjs; the lines are an estimate from photographs.
import { T, PI, mat, coupe } from "./coupe.mjs";
import { curve } from "./loft.mjs";
const L = 4.572, COWL = 1.42, PEAK = 2.12, BACK = 2.75, DECK = 3.85;
await coupe("porsche-gt3-rs", {
  mats: { paint: mat("Paint", 0xf3f3f1, 0.3, 0.3, { clearcoat: 1, clearcoatRoughness: 0.08 }), carbon: mat("Carbon", 0x17181a, 0.4, 0.35, { clearcoat: 0.6 }), accent: mat("Accent", 0xc8102e, 0.3, 0.4), gold: mat("Rim", 0x2a2b2e, 0.85, 0.3), cal: mat("Caliper", 0xf2c40e, 0.3, 0.4) },
  lines: {
    yTop: curve([[0, 0.52], [0.1, 0.62], [0.6, 0.74], [COWL, 0.92], [PEAK, 1.28], [2.45, 1.322], [BACK, 1.3], [3.3, 1.16], [DECK, 1.0], [L - 0.12, 0.9], [L, 0.82]]),
    yDeck: curve([[0, 0.5], [0.1, 0.6], [0.6, 0.72], [COWL, 0.86], [2.4, 0.9], [3.4, 0.93], [DECK, 0.92], [L, 0.78]]),
    xDeck: curve([[0, 0.74], [0.25, 0.88], [0.9, 0.93], [1.8, 0.9], [2.6, 0.92], [3.5, 0.95], [L - 0.2, 0.93], [L, 0.86]]),
    plan: (s) => (s < 0.35 ? 0.86 + 0.14 * Math.sin((PI / 2) * (s / 0.35)) : L - s < 0.3 ? 0.9 + 0.1 * Math.sin((PI / 2) * ((L - s) / 0.3)) : 1),
  },
  COWL, PEAK, BACK, DECK, quarter: 2.55, door: [COWL + 0.14, 2.6], archGap: 0.035,
  shell: { tuck: [0.82, 0.68], waist: (s, yd) => yd - 0.26, bulge: 0.03, crown: [0.78, 0.97] },
  wheel: { spokes: 10, spokeW: 0.06, rimR: 0.74, rim: "gold", widths: [0.275, 0.335], caliper: "cal", tyre: { blocks: 80, lug: 0 } },
  build({ F, v, r, aF, aR, M, box, rod, solid, surf, atY, level, band, inArch, RA, patch }) {
    // front: oval lamps with four-point lights, the wide lower intake, splitter and side blades
    // the 911 face: wings that stand above the bonnet, each ending in an upright oval lamp
    for (const sx of [-1, 1]) {
      const p = surf(0.75, 6.0);
      solid(M.paint, new T.SphereGeometry(1, 24, 14).scale(0.2, 0.085, 0.72), sx * 0.64, p[1] - 0.012, F + 0.86);
      solid(M.glass, new T.SphereGeometry(1, 20, 12).scale(0.115, 0.07, 0.17).rotateX(0.5), sx * 0.64, p[1] - 0.03, F + 0.3);
      for (const [dx, dz] of [[-0.045, -0.05], [0.045, -0.05], [-0.045, 0.05], [0.045, 0.05]]) solid(M.day, new T.SphereGeometry(0.02, 8, 6), sx * 0.64 + dx, p[1] + 0.005 - dz * 0.5, F + 0.3 + dz);
      box(M.carbon, sx * 0.93, 0.34, F + 0.3, 0.03, 0.2, 0.46); // dive blade
    }
    box(M.cabin, 0, 0.33, F - 0.006, 1.46, 0.15, 0.03); box(M.carbon, 0, 0.33, F - 0.016, 1.46, 0.012, 0.02);
    box(M.carbon, 0, v.hApp + 0.012, F - 0.05, 1.86, 0.025, 0.3);
    // bonnet nostrils and the fins that guide the hot air off to the sides
    for (const sx of [-1, 1]) { box(M.cabin, sx * 0.24, 0.775, F + 0.72, 0.34, 0.012, 0.32, -0.16); box(M.carbon, sx * 0.47, 0.8, F + 0.95, 0.02, 0.05, 0.5, -0.16); }
    box(M.accent, 0, 0.68, F + 0.2, 0.06, 0.008, 0.2, -0.3);
    // louvres over the front wheels, and the cut-out behind them
    for (const sx of [-1, 1]) { for (let i = 0; i < 5; i++) { const p = surf(aF - 0.16 + i * 0.08, 5.6); box(M.cabin, sx * (p[0] - 0.1), p[1] + 0.012, p[2], 0.26, 0.01, 0.045, -0.3); } const q = atY(aF + RA + 0.16, 0.5); box(M.cabin, sx * (q[0] + 0.004), 0.5, q[2], 0.012, 0.3, 0.2); }
    // side skirts with their blade, the intake ahead of the rear wheel, and the red stripe low on the door
    for (const sx of [-1, 1]) { box(M.carbon, sx * 0.94, 0.16, F + (aF + aR) / 2, 0.1, 0.05, aR - aF - 2 * RA); box(M.carbon, sx * 0.985, 0.24, F + aR - RA - 0.2, 0.02, 0.2, 0.3); const q = atY(aR - RA - 0.14, 0.62); box(M.cabin, sx * (q[0] + 0.004), 0.62, q[2], 0.012, 0.22, 0.14); }
    band(M.accent, 0.3, 0.36, aF + RA + 0.2, aR - RA - 0.35);
    // roof: the two ribs; engine lid: mesh grille
    for (const sx of [-1, 1]) box(M.carbon, sx * 0.3, 1.325, F + 2.45, 0.02, 0.02, 0.6);
    patch(M.cabin, DECK + 0.02, L - 0.42, 6.3, 8, 0.004, [1, -1], 10, 6);
    for (let i = 0; i < 6; i++) { const p = surf(DECK + 0.06 + i * 0.05, 8); box(M.carbon, 0, p[1] + 0.012, p[2], 0.8, 0.008, 0.02); }
    // the swan-neck wing: two uprights hanging the main plane from above, end plates, the upper flap
    const zw = F + L - 0.34, yw = 1.4;
    for (const sx of [-1, 1]) { rod(M.carbon, [sx * 0.42, 0.92, zw - 0.2], [sx * 0.42, yw + 0.08, zw - 0.28], 0.022, 8); rod(M.carbon, [sx * 0.42, yw + 0.08, zw - 0.28], [sx * 0.42, yw + 0.03, zw - 0.02], 0.022, 8); box(M.carbon, sx * 0.93, yw - 0.02, zw + 0.02, 0.02, 0.26, 0.46); }
    box(M.carbon, 0, yw, zw, 1.86, 0.035, 0.34, -0.12); box(M.carbon, 0, yw + 0.075, zw + 0.2, 1.86, 0.025, 0.16, -0.5);
    box(M.paint, 0, yw + 0.02, zw - 0.02, 0.5, 0.006, 0.3, -0.12);
    // tail: the light bar across, the diffuser, two centre pipes
    const zt = F + L;
    box(M.tail, 0, 0.84, zt - 0.03, 1.66, 0.03, 0.03); box(M.cabin, 0, 0.8, zt - 0.02, 1.7, 0.03, 0.03);
    box(M.cabin, 0, v.hDep + 0.13, zt - 0.01, 1.5, 0.26, 0.03); for (let i = -3; i <= 3; i++) box(M.carbon, i * 0.2, 0.34, zt - 0.02, 0.016, 0.1, 0.16);
    for (const x of [-0.09, 0.09]) rod(M.chrome, [x, 0.46, zt - 0.1], [x, 0.46, zt + 0.03], 0.045, 12);
    for (const sx of [-1, 1]) { const p = surf(COWL + 0.34, 5.05); rod(M.carbon, [sx * p[0], p[1], p[2]], [sx * (p[0] + 0.1), p[1] + 0.05, p[2]], 0.012, 6); box(M.carbon, sx * (p[0] + 0.15), p[1] + 0.08, p[2] + 0.01, 0.14, 0.08, 0.06); }
  },
});
