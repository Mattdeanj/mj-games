// Rig Hero: the bodies of the police cars (owner, 2027-01-01: "these cop cars should be Dodge Chargers and the Ford Explorers"): a Dodge
// Charger Pursuit of the 2015 to 2023 shape and a Ford Police Interceptor Utility (the 2020 on Explorer), at their real sizes, drawn by eye
// with js/car-shape.js. js/police-model.js puts the lights, the lettering and the wheels on them. `ink`: the livery.
import { Body, CHROME, GLASS, GLOSS, INK, LAMP, MATTE, PAINT, TAIL, curve, disc, line } from "./car-shape.js";

const { DARK, BLACK, GLASSY } = INK;
export const COP_SIZE = {
  charger: { ax: 1.525, r: 0.362, tw: 0.245, out: 0.935, len: [-2.47, 2.56], roof: 1.48, bar: [1.455, 0.3], doors: [-0.86, 1.06], word: [-0.84, 0.47, 1.0, 0.82], tail: [0.34, 0.72, 0.82] },
  explorer: { ax: 1.5125, r: 0.382, tw: 0.255, out: 0.985, len: [-2.44, 2.6], roof: 1.76, bar: [1.725, 0.12], doors: [-0.84, 1.1], word: [-0.84, 0.6, 1.02, 0.97], tail: [0.42, 0.98, 1.05] }
};
// what the police bolt on: a push bar on the nose (a ram right across it on the armored one), the foot of the light bar, a spot lamp and aerials
export function kitOut(b, k, heavy) {
  const B = COP_SIZE[k], n = B.len[0], low = k === "charger" ? 0.34 : 0.42, top = k === "charger" ? 0.86 : 1.06, mid = (low + top) / 2, bar = b.region([0.022, 0.022, 0.024], GLOSS), steel = b.region([0.13, 0.135, 0.14], GLOSS), cloth = b.region([0.012, 0.012, 0.013]);
  for (const s of [-1, 1]) b.rod([[s * 0.34, low, n + 0.06], [s * 0.34, low + 0.03, n - 0.1], [s * 0.34, mid, n - 0.13], [s * 0.34, top - 0.05, n - 0.1], [s * 0.3, top, n - 0.02]], 0.028, bar);
  for (const y of [low + 0.07, mid, top - 0.08]) b.rod([[-0.34, y, n - 0.115], [0.34, y, n - 0.115]], 0.022, bar); b.pod([0, mid + 0.1, n - 0.135], [0.62, 0.11, 0.03], cloth, { n: 6, lv: 1 });
  if (heavy) { b.pod([0, low + 0.07, n - 0.17], [1.62, 0.22, 0.13], b.region([0.05, 0.052, 0.055], GLOSS), { n: 6 }); for (const s of [-1, 1]) { b.rod([[s * 0.36, top - 0.09, n - 0.1], [s * 0.72, top - 0.1, n - 0.05], [s * 0.94, top - 0.14, n + 0.16]], 0.026, bar); b.rod([[s * 0.72, top - 0.1, n - 0.05], [s * 0.76, low + 0.1, n - 0.1]], 0.024, bar); } }
  const [y, z] = B.bar; b.pod([0, y + 0.045, z], [1.24, 0.035, 0.3], cloth, { n: 6 }); b.pod([0, y + 0.095, z], [0.16, 0.085, 0.26], steel, { n: 6 }); for (const s of [-1, 1]) b.block([s * 0.52, y + 0.012, z], [0.05, 0.07, 0.16], cloth, false, 1);
  const [sx, sy, sz] = k === "charger" ? [-0.92, 1.07, -0.74] : [-0.95, 1.27, -0.84]; b.pod([sx, sy, sz], [0.13, 0.13, 0.13], bar, { n: 2.4, lv: 1 }); b.pod([sx, sy, sz - 0.062], [0.105, 0.105, 0.02], b.region([0.85, 0.87, 0.88], LAMP), { n: 2, lv: 1 });
  for (const [x, l] of [[-0.24, 0.4], [0.2, 0.28]]) b.rod([[x, y - 0.03, B.bar[1] + 0.7], [x, y + l, B.bar[1] + 0.74]], 0.006, cloth, false, 1); return b;
}
// the gap round a wheel, a dark tub behind it
function arch(b, ax, y, R, depth) { const way = p => [-Math.sign(p[0]), 0, 0]; for (const z of [-ax, ax]) b.cut("side", disc(z, y, R, [10, 18, 32][b.lv]), b.region(DARK, MATTE, { push: depth, way, wall: DARK })); }

export function charger(lv, ink) {
  const b = new Body(lv), paint = b.region(ink.a, PAINT), side = b.region(ink.b, PAINT), gap = b.region(DARK), trim = b.region(BLACK), gloss = b.region([0.018, 0.018, 0.02], GLOSS), glass = b.region(GLASSY, GLASS);
  const top = curve([[-2.47, 0.84], [-2.34, 0.875], [-2.0, 0.92], [-1.4, 0.955], [-0.85, 0.975], [0, 0.975], [0.8, 0.985], [1.3, 1.03], [1.8, 1.07], [2.3, 1.075], [2.56, 1.06]]), w = curve([[-2.1, 0.915], [-1.6, 0.95], [-0.8, 0.94], [0.2, 0.938], [1.1, 0.95], [1.6, 0.962], [2.1, 0.93]]);
  const flare = (z, y) => { let d = 0; for (const a of [-1.525, 1.525]) { const q = Math.hypot(z - a, y - 0.36); d += 0.02 * Math.exp(-Math.pow((q - 0.42) / 0.11, 2)); } return d + 0.016 * Math.exp(-Math.pow((y - 0.86) / 0.06, 2)) * Math.max(0, Math.min(1, (z - 0.4) / 0.6)) - 0.02 * Math.exp(-Math.pow((y - 0.6) / 0.1, 2)) * Math.max(0, Math.min(1, (1.0 - z) / 1.0)) * Math.max(0, Math.min(1, (z + 1.0) / 0.3)); };
  b.shell({ zf: curve([[0.16, -2.36], [0.3, -2.45], [0.45, -2.47], [0.66, -2.47], [0.78, -2.45], [0.83, -2.41], [0.86, -2.34]]), zb: curve([[0.2, 2.38], [0.36, 2.52], [0.6, 2.555], [0.85, 2.545], [1.0, 2.56], [1.07, 2.52]]), n0: -2.47, n1: 2.55, bot: curve([[-2.47, 0.17], [-2.2, 0.15], [-1.4, 0.18], [1.4, 0.18], [2.1, 0.22], [2.55, 0.27]]), top, w, ef: 0.5, eb: 0.42, nf: 2.9, nb: 3.4,
    sec: [[0, 0.925, 1], [0.06, 0.965], [0.22, 0.985], [0.42, 0.996, 1], [0.6, 1], [0.76, 0.99, 1], [0.86, 0.965], [0.94, 0.915, 1], [1, 0.84, 1]], bump: flare, crown: curve([[-2.4, 0.02], [-1.6, 0.05], [-0.8, 0.065], [2.0, 0.05], [2.55, 0.03]]), floor: true,
    deck: (x, z) => z < -0.95 ? 0.014 * Math.exp(-Math.pow((x - 0.42) / 0.09, 2)) * Math.min(1, (z + 2.3) * 2) - 0.01 * Math.exp(-Math.pow(x / 0.3, 2)) : 0 }, paint);
  // the cabin: a long roof that runs down to the boot like a coupe's
  b.shell({ zf: curve([[0.86, -0.98], [1.0, -0.8], [1.2, -0.5], [1.36, -0.2], [1.43, 0.02]]), zb: curve([[0.86, 2.02], [1.06, 1.94], [1.2, 1.62], [1.33, 1.24], [1.43, 0.86]]), n0: -0.1, n1: 1.0, bot: () => 0.86, top: curve([[-0.1, 1.385], [0.05, 1.415], [0.35, 1.438], [0.7, 1.425], [1.0, 1.375]]), w: curve([[-0.9, 0.8], [0, 0.845], [0.8, 0.845], [1.4, 0.81], [2.0, 0.72]]), ef: 0.34, eb: 0.34, nf: 2.5, nb: 2.6,
    sec: [[0, 1, 1], [0.2, 0.985, 1], [0.5, 0.915], [0.75, 0.84, 1], [0.9, 0.78], [0.96, 0.74, 1], [1, 0.69, 1]], crown: curve([[-0.1, 0], [0.15, 0.035], [0.4, 0.05], [0.8, 0.045], [1.05, 0]]) }, paint);
  // glass: the screen, the back light and the side windows, black round their edges
  b.cut("front", [[-0.01, 0.98], [0.74, 0.96], [0.72, 1.06], [0.575, 1.35], [0.3, 1.37], [-0.01, 1.376]], gloss, { on: r => r === paint, slope: 0.15, z: [-3, 0.1] }); b.cut("front", [[-0.01, 1.0], [0.7, 0.99], [0.685, 1.07], [0.55, 1.33], [0.3, 1.35], [-0.01, 1.356]], glass, { on: r => r === gloss, slope: 0.15 });
  b.cut("back", [[-0.01, 1.075], [0.66, 1.08], [0.545, 1.34], [-0.01, 1.36]], glass, { on: r => r === paint, slope: 0.12, z: [0.9, 1.97] });
  const win = [[[-0.7, 1.005], [0.28, 1.01], [0.28, 1.395], [0.02, 1.38], [-0.16, 1.325]], [[0.28, 1.01], [0.95, 1.04], [1.3, 1.1], [1.18, 1.245], [0.86, 1.36], [0.6, 1.4], [0.28, 1.395]]]; b.cut("side", win, trim, { on: r => r === paint });
  b.cut("side", [[[-0.62, 1.025], [0.21, 1.03], [0.21, 1.375], [0.03, 1.36], [-0.13, 1.31]], [[0.31, 1.03], [0.89, 1.055], [0.89, 1.33], [0.62, 1.38], [0.31, 1.378]], [[0.93, 1.06], [1.22, 1.11], [1.14, 1.225], [0.93, 1.315]]], glass, { on: r => r === trim });
  // the doors in the second colour, and the roof too
  if (ink.doors) { b.cut("side", [[-0.86, 0.24], [0.98, 0.24], [1.07, 0.6], [1.07, 0.985], [0.2, 0.972], [-0.86, 0.966]], side, { on: r => r === paint, slope: 0.35 }); b.cut("top", [[-0.01, -0.4], [0.45, -0.3], [0.6, -0.1], [0.72, 0.15], [0.72, 1.0], [-0.01, 1.1]], side, { on: r => r === paint }); }
  const body = r => r === paint || r === side;
  if (ink.band) b.cut("side", [[-1.1, 0.33], [1.1, 0.36], [1.1, 0.45], [-1.1, 0.42]], b.region(ink.band, PAINT), { on: body });
  // the scoops pressed into the doors and the line over the back wheel
  const press = b.region(ink.b.map(c => c * 0.55), PAINT); b.cut("side", line([[-0.72, 0.66], [-0.3, 0.77], [0.28, 0.79], [0.98, 0.8]], 0.006), press, { lv: 2, on: r => r === side });
  // gaps: doors, bonnet, boot, bumpers, filler
  const G = 0.009; b.cut("side", [...line([[-0.86, 1.0], [-0.88, 0.7], [-0.84, 0.25]], G), ...line([[0.245, 1.01], [0.245, 0.25]], G), ...line([[1.08, 1.03], [1.08, 0.72], [0.98, 0.46], [0.94, 0.25]], G), ...line([[-0.84, 0.25], [0.94, 0.25]], G)], gap, { lv: 1, on: body });
  b.cut("side", [...line([[-2.02, 0.86], [-1.97, 0.62], [-1.93, 0.5]], G), ...line([[2.06, 1.0], [2.02, 0.72], [1.97, 0.5]], G)], gap, { lv: 2, on: body }); b.cut("top", [...line([[0.74, -2.18], [0.775, -1.6], [0.765, -0.96]], G), ...line([[-0.01, -2.35], [0.4, -2.33], [0.74, -2.18]], G)], gap, { lv: 1, on: body }); b.cut("top", [...line([[0.62, 1.93], [0.7, 2.2], [0.71, 2.5]], G)], gap, { lv: 2, on: body });
  b.cut("side", line(disc(1.72, 0.9, 0.08, 14).concat([[1.8, 0.9]]), 0.006), gap, { lv: 2, on: body });
  // the nose: one dark slot from lamp to lamp, a grille with its bar, a wide lower mouth
  b.cut("wrap", [[[-0.01, 0.6], [0.6, 0.605], [1.02, 0.655], [1.1, 0.76], [1.06, 0.812], [0.62, 0.802], [-0.01, 0.802]]], gloss, { on: body });
  b.cut("front", [[-0.01, 0.625], [0.5, 0.63], [0.575, 0.71], [0.52, 0.782], [-0.01, 0.784]], b.region([0.012, 0.012, 0.013], MATTE, { push: -0.045, way: () => [0, 0, -1], wall: [0.03, 0.03, 0.032], wallf: GLOSS }), { on: r => r === gloss });
  b.cut("front", [[-0.01, 0.235], [0.52, 0.235], [0.68, 0.31], [0.62, 0.45], [-0.01, 0.47]], b.region(DARK, MATTE, { push: -0.05, way: () => [0, 0, -1], wall: BLACK }), { lv: 1, on: body });
  b.cut("wrap", [[0.78, 0.3], [0.94, 0.28], [0.96, 0.42], [0.8, 0.44]], trim, { lv: 2, on: body }); b.pod([0.74, 0.345, -2.335], [0.1, 0.07, 0.05], b.region([0.75, 0.77, 0.78], LAMP), { lv: 2, both: true, n: 2.4 });
  for (let i = 0; i < 6; i++) b.block([0, 0.645 + i * 0.024, -2.432], [1.02 - Math.abs(i - 2.5) * 0.02, 0.006, 0.012], gloss, false, 2); for (let i = 0; i < 4; i++) b.block([0, 0.275 + i * 0.045, -2.4], [1.1 + i * 0.02, 0.01, 0.012], gloss, false, 2);
  b.block([0, 0.705, -2.445], [0.44, 0.026, 0.02], b.region([0.3, 0.31, 0.32], CHROME), false, 2);
  // head lamps: two eyes in a dark housing, a light line bent round them
  const lens = b.region([0.8, 0.83, 0.86], LAMP), eye = b.region([0.35, 0.37, 0.4], CHROME); b.cut("wrap", [...line([[0.68, 0.788], [1.0, 0.795], [1.075, 0.76], [1.02, 0.68], [0.9, 0.655]], 0.018)], lens, { on: r => r === gloss }); b.cut("wrap", [disc(0.745, 0.715, 0.047, [6, 8, 16][lv]), disc(0.9, 0.725, 0.047, [6, 8, 16][lv])], eye, { lv: 1, on: r => r === gloss }); b.cut("wrap", [disc(0.745, 0.715, 0.026, 12), disc(0.9, 0.725, 0.026, 12)], lens, { on: r => r === eye || lv < 1 && r === gloss });
  // the tail: one lamp from side to side, a ring of light round the edge of it
  const red = b.region([0.22, 0.008, 0.008], TAIL), hot = b.region([0.62, 0.02, 0.015], TAIL); b.cut("tail", [[-0.01, 0.84], [0.7, 0.84], [1.12, 0.865], [1.17, 0.94], [1.1, 0.995], [-0.01, 0.99]], gloss, { on: body }); b.cut("tail", [[-0.01, 0.855], [0.7, 0.855], [1.09, 0.878], [1.145, 0.94], [1.08, 0.982], [-0.01, 0.976]], red, { on: r => r === gloss });
  b.cut("tail", [...line([[-0.01, 0.966], [1.06, 0.97], [1.12, 0.935], [1.07, 0.89], [0.7, 0.869], [-0.01, 0.868]], 0.016)], hot, { lv: 1, on: r => r === red });
  b.cut("back", [[-0.01, 0.2], [0.78, 0.2], [0.72, 0.4], [-0.01, 0.42]], trim, { on: body }); b.cut("back", [[-0.01, 0.56], [0.17, 0.56], [0.17, 0.69], [-0.01, 0.69]], trim, { lv: 1, on: body }); b.block([0, 0.625, 2.556], [0.305, 0.152, 0.012], b.region([0.62, 0.63, 0.62]), false, 1);
  for (const s of [-1, 1]) b.rod([[s * 0.6, 0.265, 2.3], [s * 0.6, 0.262, 2.53]], 0.042, b.region([0.3, 0.3, 0.31], CHROME), false, 1);
  b.cut("side", [[-1.2, 0.12], [1.2, 0.12], [1.2, 0.232], [-1.2, 0.232]], trim, { lv: 1, on: body });
  arch(b, 1.525, 0.36, 0.405, 0.3);
  // mirrors, handles, a spot lamp at the driver's pillar, the fuel door is above
  b.pod([0.965, 1.055, -0.56], [0.2, 0.135, 0.115], paint, { both: true, n: 3.2, shape: p => [p[0], p[1], p[2] + Math.abs(p[0]) * 0.25] }); b.block([0.87, 1.0, -0.56], [0.12, 0.035, 0.06], trim, true, 1); b.block([0.97, 1.055, -0.492], [0.155, 0.1, 0.008], glass, true, 2);
  for (const z of [0.1, 0.94]) { b.pod([0.945, 0.865, z], [0.03, 0.026, 0.2], side, { both: true, n: 3, lv: 1 }); }
  b.coat = k => { paint.col = k.a; side.col = k.b; press.col = k.b.map(c => c * 0.55); return b; }; return b;
}

export function explorer(lv, ink) {
  const b = new Body(lv), paint = b.region(ink.a, PAINT), side = b.region(ink.b, PAINT), gap = b.region(DARK), trim = b.region(BLACK), gloss = b.region([0.018, 0.018, 0.02], GLOSS), glass = b.region(GLASSY, GLASS);
  const flare = (z, y) => { let d = 0; for (const a of [-1.5125, 1.5125]) { const q = Math.hypot(z - a, y - 0.39); d += 0.022 * Math.exp(-Math.pow((q - 0.45) / 0.1, 2)); } return d + 0.012 * Math.exp(-Math.pow((y - 1.02) / 0.05, 2)) - 0.022 * Math.exp(-Math.pow((y - 0.62) / 0.14, 2)) * Math.max(0, Math.min(1, (1.05 - z) / 0.3)) * Math.max(0, Math.min(1, (z + 1.05) / 0.3)); };
  b.shell({ zf: curve([[0.2, -2.28], [0.36, -2.41], [0.6, -2.44], [0.9, -2.43], [1.01, -2.39], [1.07, -2.28]]), zb: curve([[0.24, 2.42], [0.42, 2.56], [0.7, 2.59], [0.95, 2.57], [1.2, 2.53]]), n0: -2.43, n1: 2.57, bot: curve([[-2.44, 0.26], [-2.1, 0.22], [-1.4, 0.23], [1.5, 0.24], [2.1, 0.28], [2.6, 0.33]]), top: curve([[-2.44, 1.04], [-2.25, 1.08], [-1.8, 1.115], [-1.2, 1.135], [-0.8, 1.14], [0.5, 1.145], [1.6, 1.165], [2.6, 1.18]]), w: curve([[-2.1, 0.965], [-1.55, 0.995], [-0.7, 0.985], [1.0, 0.985], [1.6, 1.0], [2.2, 0.965]]), ef: 0.42, eb: 0.36, nf: 3.2, nb: 3.8,
    sec: [[0, 0.935, 1], [0.06, 0.97], [0.22, 0.985], [0.45, 0.992, 1], [0.66, 1], [0.8, 0.99, 1], [0.89, 0.965], [0.95, 0.925, 1], [1, 0.865, 1]], bump: flare, crown: curve([[-2.4, 0.02], [-1.6, 0.055], [-0.8, 0.07], [2.6, 0.03]]), floor: true,
    deck: (x, z) => z < -1.0 ? 0.02 * Math.exp(-Math.pow((x - 0.55) / 0.1, 2)) * Math.min(1, (z + 2.25) * 2) : 0 }, paint);
  b.shell({ zf: curve([[1.02, -1.14], [1.16, -0.97], [1.4, -0.62], [1.6, -0.32], [1.68, -0.14]]), zb: curve([[1.02, 2.5], [1.16, 2.5], [1.4, 2.43], [1.62, 2.32], [1.7, 2.24]]), n0: -0.24, n1: 2.34, bot: () => 1.02, top: curve([[-0.24, 1.645], [0, 1.68], [0.5, 1.71], [1.2, 1.708], [1.9, 1.68], [2.34, 1.645]]), w: curve([[-1, 0.84], [0, 0.882], [1.2, 0.885], [2.0, 0.865], [2.5, 0.83]]), ef: 0.36, eb: 0.28, nf: 2.7, nb: 3.2,
    sec: [[0, 1, 1], [0.2, 0.985, 1], [0.5, 0.94], [0.75, 0.888, 1], [0.9, 0.842], [0.96, 0.805, 1], [1, 0.755, 1]], crown: curve([[-0.24, 0], [0.1, 0.035], [0.5, 0.05], [1.9, 0.045], [2.34, 0.01]]) }, paint);
  b.cut("front", [[-0.01, 1.15], [0.79, 1.12], [0.775, 1.24], [0.655, 1.64], [-0.01, 1.66]], gloss, { on: r => r === paint }); b.cut("front", [[-0.01, 1.18], [0.755, 1.16], [0.735, 1.25], [0.625, 1.615], [-0.01, 1.635]], glass, { on: r => r === gloss });
  // side glass: front door, back door, and the last pane that runs round to the tailgate behind a black pillar
  b.cut("side", [[[-0.86, 1.165], [0.3, 1.175], [0.3, 1.66], [-0.08, 1.645], [-0.28, 1.58]], [[0.3, 1.175], [1.2, 1.195], [1.2, 1.655], [0.3, 1.66]], [[1.2, 1.195], [2.5, 1.235], [2.38, 1.6], [2.0, 1.635], [1.2, 1.655]]], gloss, { on: r => r === paint });
  b.cut("side", [[[-0.77, 1.185], [0.19, 1.195], [0.19, 1.64], [-0.07, 1.625], [-0.25, 1.565]], [[0.3, 1.195], [1.1, 1.212], [1.1, 1.637], [0.3, 1.642]], [[1.3, 1.22], [2.2, 1.245], [2.16, 1.59], [1.94, 1.617], [1.24, 1.635]]], glass, { on: r => r === gloss });
  b.cut("back", [[-0.01, 1.2], [0.84, 1.22], [0.76, 1.6], [-0.01, 1.62]], gloss, { on: r => r === paint || r === gloss }); b.cut("back", [[-0.01, 1.225], [0.69, 1.24], [0.63, 1.58], [-0.01, 1.6]], glass, { on: r => r === gloss });
  if (ink.doors) { b.cut("side", [[-0.84, 0.36], [1.02, 0.36], [1.12, 0.75], [1.12, 1.148], [-0.84, 1.13]], side, { on: r => r === paint, slope: 0.35 }); b.cut("top", [[-0.01, -0.6], [0.77, -0.5], [0.77, 2.3], [-0.01, 2.5]], side, { on: r => r === paint }); }
  const body = r => r === paint || r === side, G = 0.009;
  b.cut("side", [...line([[-0.84, 1.15], [-0.87, 0.8], [-0.83, 0.37]], G), ...line([[0.245, 1.17], [0.245, 0.37]], G), ...line([[1.13, 1.19], [1.13, 0.86], [1.04, 0.58], [1.0, 0.37]], G)], gap, { lv: 1, on: body });
  b.cut("side", [...line([[-2.0, 1.03], [-1.98, 0.8], [-1.95, 0.6]], G), ...line([[2.12, 0.84], [2.02, 0.6]], G), ...line(disc(1.75, 0.98, 0.085, 14).concat([[1.835, 0.98]]), 0.006)], gap, { lv: 2, on: body }); b.cut("top", [...line([[-0.01, -2.27], [0.5, -2.25], [0.79, -2.08], [0.84, -1.6], [0.83, -1.04]], G)], gap, { lv: 1, on: body });
  if (ink.band) b.cut("side", [[-1.06, 0.44], [1.06, 0.47], [1.06, 0.57], [-1.06, 0.54]], b.region(ink.band, PAINT), { on: body });
  // the lower edge in black plastic, all the way round
  b.cut("wrap", [[-0.01, 0.1], [9, 0.1], [9, 0.375], [1.0, 0.375], [0.8, 0.43], [-0.01, 0.43]], trim, { on: body }); b.cut("tail", [[-0.01, 0.1], [9, 0.1], [9, 0.375], [1.1, 0.375], [0.9, 0.5], [-0.01, 0.5]], trim, { on: body });
  // the face: a tall six-sided grille, slim lamps beside its top, a silver plate under it
  const way = () => [0, 0, -1]; b.cut("front", [[-0.01, 0.62], [0.5, 0.62], [0.65, 0.79], [0.59, 1.0], [-0.01, 1.01]], gloss, { on: body }); b.cut("front", [[-0.01, 0.645], [0.485, 0.645], [0.615, 0.795], [0.565, 0.975], [-0.01, 0.985]], b.region(DARK, MATTE, { push: -0.05, way, wall: [0.03, 0.03, 0.032], wallf: GLOSS }), { on: r => r === gloss });
  for (let i = 0; i < 4; i++) b.block([0, 0.69 + i * 0.075, -2.4], [1.06 + (i === 1 || i === 2 ? 0.08 : 0), 0.016, 0.014], gloss, false, 1); for (let i = -7; i <= 7; i++) b.block([i * 0.074, 0.81, -2.396], [0.008, 0.3, 0.01], gloss, false, 2); b.pod([0, 0.815, -2.425], [0.19, 0.08, 0.03], b.region([0.008, 0.035, 0.14], GLOSS), { n: 2, lv: 1 }); b.pod([0, 0.815, -2.421], [0.205, 0.094, 0.03], b.region([0.5, 0.51, 0.53], CHROME), { n: 2, lv: 2 });
  b.cut("front", [[-0.01, 0.43], [0.62, 0.43], [0.7, 0.53], [-0.01, 0.55]], b.region(DARK, MATTE, { push: -0.04, way, wall: BLACK }), { lv: 1, on: body }); b.cut("front", [[-0.01, 0.28], [0.5, 0.28], [0.56, 0.35], [-0.01, 0.36]], b.region([0.3, 0.31, 0.32], GLOSS), { lv: 1, on: r => r === trim });
  const lens = b.region([0.8, 0.83, 0.86], LAMP), eye = b.region([0.35, 0.37, 0.4], CHROME); b.cut("wrap", [[0.64, 0.91], [0.68, 0.84], [1.02, 0.87], [1.22, 0.94], [1.27, 1.01], [0.67, 1.0]], gloss, { on: body }); b.cut("wrap", [...line([[0.68, 0.987], [1.22, 0.996]], 0.016), ...line([[1.22, 0.996], [1.17, 0.94]], 0.016)], lens, { on: r => r === gloss }); b.cut("wrap", [[[0.7, 0.900], [0.78, 0.885], [0.79, 0.960], [0.7, 0.965]], [[0.83, 0.895], [0.91, 0.905], [0.91, 0.965], [0.83, 0.960]], [[0.95, 0.912], [1.02, 0.922], [1.02, 0.967], [0.95, 0.965]]], eye, { lv: 1, on: r => r === gloss }); b.cut("wrap", [disc(0.743, 0.926, 0.022, 10), disc(0.868, 0.932, 0.02, 10)], lens, { lv: 1, on: r => r === eye });
  b.cut("wrap", [[0.84, 0.5], [1.02, 0.52], [1.03, 0.62], [0.86, 0.6]], trim, { lv: 1, on: body }); b.pod([0.77, 0.545, -2.3], [0.1, 0.05, 0.05], lens, { lv: 2, both: true, n: 3 });
  // the back: lamps that wrap the corners, a bar between them, the plate in the gate
  const red = b.region([0.24, 0.008, 0.008], TAIL), hot = b.region([0.62, 0.02, 0.015], TAIL); b.cut("tail", [[0.56, 0.93], [0.98, 0.9], [1.3, 0.93], [1.36, 1.09], [0.98, 1.1], [0.56, 1.06]], red, { on: body }); b.cut("tail", [...line([[0.6, 1.035], [0.98, 1.075], [1.31, 1.065], [1.27, 0.955], [0.98, 0.925], [0.6, 0.95]], 0.018)], hot, { lv: 1, on: r => r === red }); b.cut("tail", [[0.62, 0.975], [0.9, 0.965], [0.9, 1.01], [0.62, 1.01]], b.region([0.6, 0.6, 0.58], GLOSS), { lv: 2, on: r => r === red });
  b.cut("back", [[-0.01, 1.06], [0.56, 1.05], [0.56, 1.085], [-0.01, 1.095]], gloss, { lv: 1, on: body }); b.cut("back", [[-0.01, 0.8], [0.19, 0.8], [0.19, 0.97], [-0.01, 0.97]], trim, { lv: 1, on: body }); b.block([0, 0.885, 2.588], [0.305, 0.152, 0.012], b.region([0.62, 0.63, 0.62]), false, 1); b.cut("back", [...line([[-0.01, 0.6], [0.74, 0.62], [0.8, 0.85], [0.84, 1.2]], G)], gap, { lv: 2, on: body });
  for (const s of [-1, 1]) for (const d of [0, 0.1]) b.rod([[s * (0.56 + d), 0.335, 2.3], [s * (0.56 + d), 0.33, 2.5]], 0.036, b.region([0.3, 0.3, 0.31], CHROME), false, 1);
  arch(b, 1.5125, 0.385, 0.43, 0.3);
  for (const z of [-1.5125, 1.5125]) for (let i = 0, n = [0, 10, 18][lv]; i < n; i++) { const a = -0.05 + i / n * 3.25, c = -0.05 + (i + 1) / n * 3.25, q = (t, r) => [z + Math.cos(t) * r, 0.385 + Math.sin(t) * r]; b.cut("side", [q(a, 0.43), q(c, 0.43), q(c, 0.475), q(a, 0.475)], trim, { on: body }); }
  // spoiler over the back glass, rails, mirrors, handles, a lower roof rack is not on the police car
  b.pod([0, 1.655, 2.33], [1.3, 0.04, 0.3], ink.doors ? side : paint, { n: 5 }); b.pod([1.01, 1.225, -0.72], [0.21, 0.175, 0.125], paint, { both: true, n: 3.4, shape: p => [p[0], p[1], p[2] + Math.abs(p[0]) * 0.25] }); b.block([0.91, 1.16, -0.72], [0.13, 0.04, 0.07], trim, true, 1); b.block([1.015, 1.225, -0.645], [0.165, 0.13, 0.008], glass, true, 2);
  for (const z of [0.1, 0.98]) b.pod([0.995, 1.03, z], [0.03, 0.03, 0.21], side, { both: true, n: 3, lv: 1 });
  b.coat = k => { paint.col = k.a; side.col = k.b; return b; }; return b;
}
