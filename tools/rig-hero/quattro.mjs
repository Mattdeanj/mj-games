// node tools/rig-hero/quattro.mjs : builds client/games/rig-hero/models/audi-quattro-s1.glb.
// Audi Sport Quattro S1 E2, the short Group B car: the boxed arches, the snow-plough front dam with its winglets, the
// huge two-level rear wing, white with yellow, grey and red bands. Built on coupe.mjs; the lines are an estimate.
import { T, PI, mat, coupe } from "./coupe.mjs";
import { curve } from "./loft.mjs";
const L = 4.24, COWL = 1.38, PEAK = 1.95, BACK = 2.85, DECK = 3.6;
const WHITE = [0.93, 0.93, 0.9], YEL = [0.98, 0.78, 0.05], GREY = [0.3, 0.31, 0.33], RED = [0.72, 0.08, 0.08];
await coupe("audi-quattro-s1", {
  mats: { paint: mat("Paint", 0xf2f0e8, 0.3, 0.36, { clearcoat: 0.8, clearcoatRoughness: 0.2 }), red: mat("Flap", 0xb01818, 0, 0.8), white: mat("Rim", 0xf4f4f0, 0.3, 0.4), by: mat("Yellow", 0xf5c20a, 0.2, 0.4), bg: mat("Grey", 0x4a4d52, 0.2, 0.4), br: mat("Red", 0xb81616, 0.2, 0.4), yellow: mat("Lamp", 0xfff2b0, 0.1, 0.2, { emissive: 0xffe9a0, emissiveIntensity: 1.6 }) },
  lines: {
    yTop: curve([[0, 0.74], [0.08, 0.84], [0.5, 0.9], [COWL, 0.97], [PEAK, 1.32], [2.4, 1.344], [BACK, 1.32], [DECK, 1.04], [L, 1.02]]),
    yDeck: curve([[0, 0.68], [0.08, 0.78], [0.5, 0.85], [COWL, 0.92], [2.4, 0.95], [DECK, 0.98], [L, 0.97]]),
    xDeck: curve([[0, 0.8], [0.15, 0.86], [0.6, 0.89], [2.4, 0.89], [3.8, 0.88], [L, 0.84]]),
    plan: (s) => (s < 0.12 ? 0.93 + 0.07 * (s / 0.12) : 1),
  },
  COWL, PEAK, BACK, DECK, quarter: 2.5, door: [COWL + 0.12, 2.52],
  shell: { tuck: [0.84, 0.74], waist: (s, yd) => yd - 0.3, bulge: 0.04, crown: [0.82, 0.98] },
  wheel: { spokes: 12, spokeW: 0.07, rimR: 0.62, rim: "white", dish: true, widths: [0.25, 0.25], tyre: { blocks: 34, lug: 0.7 } },
  build({ F, v, r, aF, aR, M, box, rod, solid, surf, atY, level, band, inArch, RA }) {
    // The works colours: yellow, grey and red bands that climb from the sill behind the front wheel to the tail.
    const base = (s) => 0.36 + Math.max(0, s - 1.3) * 0.14;
    band(M.by, base, (s) => base(s) + 0.1, 1.32, L - 0.02, inArch);
    band(M.bg, (s) => base(s) + 0.1, (s) => base(s) + 0.14, 1.32, L - 0.02, inArch);
    band(M.br, (s) => base(s) + 0.14, (s) => base(s) + 0.18, 1.32, L - 0.02, inArch);
    // The front: twin rectangular lamps each side of a slim grille with the four rings, and the deep dam below.
    const z = F - 0.004;
    box(M.cabin, 0, 0.72, z, 1.62, 0.15, 0.02);
    for (const sx of [-1, 1]) for (const k of [0, 1]) { box(M.chrome, sx * (0.44 + k * 0.21), 0.72, z - 0.006, 0.19, 0.12, 0.02); box(M.day, sx * (0.44 + k * 0.21), 0.72, z - 0.012, 0.17, 0.1, 0.02); }
    for (let i = 0; i < 4; i++) solid(M.chrome, new T.TorusGeometry(0.035, 0.007, 6, 18), -0.085 + i * 0.057, 0.72, z - 0.014);
    box(M.paint, 0, 0.44, F - 0.1, 1.84, 0.34, 0.22); // the dam
    box(M.cabin, 0, 0.47, F - 0.215, 1.1, 0.2, 0.02); // its intake
    for (let i = 0; i < 3; i++) box(M.trim, 0, 0.41 + i * 0.06, F - 0.222, 1.1, 0.012, 0.02);
    for (const sx of [-1, 1]) { box(M.paint, sx * 0.96, 0.52, F - 0.02, 0.04, 0.3, 0.4, 0.2); box(M.yellow, sx * 0.72, 0.47, F - 0.216, 0.16, 0.12, 0.02); } // winglets, driving lamps
    box(M.trim, 0, v.hApp + 0.015, F - 0.1, 1.86, 0.03, 0.3); // splitter
    // bonnet vents and the roof scoop
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) box(M.cabin, sx * 0.36, 0.925 + i * 0.008, F + 0.7 + i * 0.09, 0.34, 0.012, 0.05, -0.1);
    box(M.paint, 0, 1.37, F + 2.25, 0.5, 0.06, 0.4); box(M.cabin, 0, 1.37, F + 2.045, 0.44, 0.045, 0.02);
    // boxed arch extensions and the sill between them
    for (const [za, w] of [[aF, 0.06], [aR, 0.075]]) for (const sx of [-1, 1]) { const n = 9; for (let i = 0; i < n; i++) { const a = (i + 0.5) * (PI / n), R1 = RA + 0.03; box(M.paint, sx * (0.93 + w / 2), r + R1 * Math.sin(a), F + za - R1 * Math.cos(a), w + 0.04, 0.07, (PI * R1) / n + 0.02, -(PI / 2 - a)); } }
    for (const sx of [-1, 1]) box(M.paint, sx * 0.95, 0.3, F + (aF + aR) / 2, 0.08, 0.14, aR - aF - 2 * RA);
    // the rear: the lamp band, a mesh panel for the coolers, and the wing on its tall end plates
    const zt = F + L + 0.004;
    box(M.cabin, 0, 0.84, zt - 0.006, 1.66, 0.16, 0.02);
    for (const sx of [-1, 1]) { box(M.tail, sx * 0.62, 0.84, zt, 0.4, 0.12, 0.02); box(M.amber, sx * 0.36, 0.84, zt, 0.1, 0.12, 0.02); }
    box(M.cabin, 0, 0.58, zt - 0.004, 1.3, 0.26, 0.02);
    for (let i = 0; i < 6; i++) box(M.steel, 0, 0.48 + i * 0.04, zt, 1.3, 0.008, 0.02);
    box(M.paint, 0, v.hDep + 0.07, F + L - 0.08, 1.8, 0.14, 0.2);
    for (const sx of [-1, 1]) { box(M.paint, sx * 0.9, 1.22, F + L - 0.18, 0.03, 0.46, 0.62); box(M.red, sx * 0.86, 0.26, F + aR + RA + 0.06, 0.28, 0.3, 0.02); box(M.red, sx * 0.86, 0.26, F + aF + RA + 0.06, 0.26, 0.26, 0.02); }
    box(M.paint, 0, 1.42, F + L - 0.14, 1.8, 0.03, 0.46, -0.16); box(M.paint, 0, 1.2, F + L - 0.06, 1.8, 0.03, 0.4, -0.3);
    box(M.paint, 0, 1.47, F + L + 0.06, 1.8, 0.09, 0.02); // the gurney lip
    // mirrors, bonnet pins, tow loop, twin tail pipes
    for (const sx of [-1, 1]) { const p = surf(COWL + 0.32, 5.05); box(M.paint, sx * (p[0] + 0.09), p[1] + 0.06, p[2], 0.14, 0.09, 0.06); solid(M.chrome, new T.CylinderGeometry(0.014, 0.014, 0.012, 8), sx * 0.6, 0.905, F + 0.25); }
    for (const x of [0.3, 0.42]) rod(M.steel, [x, 0.3, F + L - 0.1], [x, 0.3, F + L + 0.05], 0.035, 10);
  },
});
