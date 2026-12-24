// node tools/rig-hero/zr1x.mjs : builds client/games/rig-hero/models/corvette-zr1x.glb.
// Chevrolet Corvette ZR1X: the mid-engine C8 wedge with the ZR1's flow-through bonnet, the split rear window with its
// spine, big side intakes, carbon aero and the tall wing of the track pack. Built on coupe.mjs; the lines are an estimate.
import { T, PI, mat, coupe } from "./coupe.mjs";
import { curve } from "./loft.mjs";
const L = 4.702, COWL = 1.45, PEAK = 2.2, BACK = 2.75, DECK = 3.75;
await coupe("corvette-zr1x", {
  mats: { paint: mat("Paint", 0xd7281f, 0.35, 0.28, { clearcoat: 1, clearcoatRoughness: 0.06 }), carbon: mat("Carbon", 0x17181a, 0.4, 0.35, { clearcoat: 0.6 }), dark: mat("Rim", 0x1c1d20, 0.85, 0.3), cal: mat("Caliper", 0x2a5fd0, 0.3, 0.4) },
  lines: {
    yTop: curve([[0, 0.5], [0.1, 0.6], [0.7, 0.74], [COWL, 0.9], [PEAK, 1.2], [2.45, 1.234], [BACK, 1.2], [3.3, 1.06], [DECK, 0.98], [L - 0.1, 0.94], [L, 0.86]]),
    yDeck: curve([[0, 0.44], [0.1, 0.54], [0.7, 0.7], [COWL, 0.84], [2.4, 0.88], [3.3, 0.94], [DECK, 0.94], [L, 0.84]]),
    xDeck: curve([[0, 0.7], [0.3, 0.9], [0.9, 0.97], [1.8, 0.94], [2.7, 0.98], [3.5, 1.0], [L - 0.15, 0.98], [L, 0.93]]),
    plan: (s) => (s < 0.4 ? 0.8 + 0.2 * Math.sin((PI / 2) * (s / 0.4)) : 1),
  },
  COWL, PEAK, BACK, DECK, door: [COWL + 0.16, 2.72], archGap: 0.035,
  shell: { tuck: [0.8, 0.64], waist: (s, yd) => yd - 0.24, bulge: 0.03, crown: [0.78, 0.97] },
  wheel: { spokes: 10, spokeW: 0.07, rimR: 0.76, rim: "dark", widths: [0.275, 0.345], caliper: "cal", tyre: { blocks: 80, lug: 0 } },
  build({ F, v, r, aF, aR, M, box, rod, solid, surf, atY, level, band, inArch, RA, patch }) {
    // front: slim angled lamps, three big intakes, splitter with end plates and dive planes
    for (const sx of [-1, 1]) {
      const p = surf(0.5, 6.0);
      box(M.cabin, sx * 0.68, p[1] + 0.012, F + 0.52, 0.26, 0.02, 0.42, -0.2, sx * 0.25);
      box(M.day, sx * 0.72, p[1] + 0.026, F + 0.42, 0.16, 0.012, 0.05, -0.2, sx * 0.25);
      box(M.cabin, sx * 0.66, 0.34, F + 0.02, 0.44, 0.2, 0.05);
      for (const y of [0.4, 0.52]) box(M.carbon, sx * 0.97, y, F + 0.2, 0.16, 0.012, 0.3, 0.25);
      box(M.carbon, sx * 0.95, v.hApp + 0.07, F - 0.02, 0.02, 0.12, 0.3);
    }
    box(M.cabin, 0, 0.34, F - 0.008, 0.72, 0.18, 0.03);
    box(M.carbon, 0, v.hApp + 0.012, F - 0.06, 1.98, 0.025, 0.34);
    // the flow-through bonnet: a deep duct that lets the radiator's air out over the screen
    box(M.cabin, 0, 0.76, F + 0.86, 0.9, 0.012, 0.5, -0.2); box(M.carbon, 0, 0.8, F + 1.14, 0.96, 0.05, 0.03);
    for (const x of [-0.2, 0.2]) box(M.carbon, x, 0.775, F + 0.86, 0.02, 0.03, 0.5, -0.2);
    // side: the big intake behind the door with its carbon blade, sills
    for (const sx of [-1, 1]) {
      const q = atY(aR - RA - 0.3, 0.6); box(M.cabin, sx * (q[0] + 0.004), 0.6, q[2], 0.014, 0.34, 0.5); box(M.carbon, sx * (q[0] + 0.02), 0.62, q[2] - 0.2, 0.03, 0.42, 0.08, 0, 0, sx * 0.1);
      box(M.carbon, sx * 0.99, 0.15, F + (aF + aR) / 2, 0.1, 0.05, aR - aF - 2 * RA);
      const p = surf(COWL + 0.36, 5.05); rod(M.carbon, [sx * p[0], p[1], p[2]], [sx * (p[0] + 0.1), p[1] + 0.05, p[2]], 0.012, 6); box(M.carbon, sx * (p[0] + 0.15), p[1] + 0.08, p[2] + 0.01, 0.14, 0.08, 0.06);
      // brake cooling duct on top of the rear arch
      const t = surf(aR - 0.3, 5.6); box(M.cabin, sx * (t[0] - 0.12), t[1] + 0.02, t[2], 0.2, 0.03, 0.3, 0.12);
    }
    // roof: the carbon panel; the split rear window: a spine down the middle with heat vents either side
    patch(M.carbon, PEAK + 0.04, BACK - 0.02, 6.4, 8, 0.004, [1, -1], 10, 6);
    for (let i = 0; i < 12; i++) { const p = surf(BACK + 0.1 + i * 0.075, 8); box(M.paint, 0, p[1] + 0.02, p[2], 0.16, 0.03, 0.08); for (const sx of [-1, 1]) box(M.carbon, sx * 0.3, p[1] + 0.004, p[2], 0.4, 0.012, 0.03, -0.3); }
    // the wing on two tall posts, end plates, a gurney; ducktail lip under it
    const zw = F + L - 0.3, yw = 1.32;
    for (const sx of [-1, 1]) { box(M.carbon, sx * 0.46, 1.12, zw - 0.06, 0.03, 0.4, 0.2, 0.1); box(M.carbon, sx * 0.98, yw - 0.03, zw + 0.02, 0.02, 0.26, 0.48); }
    box(M.carbon, 0, yw, zw, 1.96, 0.035, 0.36, -0.14); box(M.carbon, 0, yw + 0.05, zw + 0.19, 1.96, 0.06, 0.015);
    box(M.carbon, 0, 0.99, F + L - 0.05, 1.8, 0.03, 0.12, -0.4);
    // tail: the angular lamps, vents, diffuser, four centre pipes
    const zt = F + L;
    box(M.cabin, 0, 0.76, zt - 0.01, 1.84, 0.2, 0.03);
    for (const sx of [-1, 1]) { box(M.tail, sx * 0.66, 0.78, zt + 0.006, 0.36, 0.05, 0.02, 0, 0, sx * 0.12); box(M.tail, sx * 0.66, 0.71, zt + 0.006, 0.3, 0.035, 0.02, 0, 0, sx * 0.12); box(M.cabin, sx * 0.74, 0.5, zt - 0.006, 0.34, 0.18, 0.03); }
    box(M.carbon, 0, v.hDep + 0.1, zt - 0.04, 1.6, 0.2, 0.1); for (let i = -3; i <= 3; i++) box(M.cabin, i * 0.2, 0.3, zt - 0.02, 0.016, 0.1, 0.16);
    for (const x of [-0.21, -0.07, 0.07, 0.21]) rod(M.chrome, [x, 0.46, zt - 0.1], [x, 0.46, zt + 0.03], 0.05, 12);
  },
});
