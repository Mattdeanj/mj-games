// node tools/rig-hero/rigs/defender-classic.mjs : builds client/games/rig-hero/models/defender-classic.glb.
// Land Rover Defender 90 station wagon, Td5 years. Its body is drawn panel by panel (panels.mjs): flat aluminium sides that
// roll in at the shoulder, wings that roll over to flat tops with the bonnet standing above them, doors on outside hinges,
// a two-piece side with the capping and its rivets between, alpine lights in the curve of the roof, the flat riveted tail.
// Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
const { sin, cos, abs, sqrt, min, max, hypot } = Math;
const L = 4.0;
const HW = 0.8, BELT = 1.265, GUT = 1.872; // half width of the body, the waist, the roof gutter
const TAIL = 3.75, WS0 = 1.455, WS1 = 1.575, SCR0 = 1.262, SCR1 = 1.868; // the tail; foot and head of the windscreen

// the heavy-duty steel wheel: a dished disc with round holes, five nuts and the drive flange of a live axle
const wheels = (M) => ({
  tw: 0.235, rimR: 0.5, tread: "mt", rimMat: M.wheel, dish: 0.27, lip: 0.03,
  face: ({ put, lathe, xf, inR, h }) => {
    const n = 10, rc = inR * 0.77, holes = seq(n, (i) => { const a = (i + 0.5) * 2 * PI / n; return new T.Path(circle(rc * cos(a), rc * sin(a), inR * 0.095, 14).map((p) => new T.Vector2(...p))); });
    const sh = new T.Shape(circle(0, 0, inR + 0.004, 56).map((p) => new T.Vector2(...p))); sh.holes = [...holes, new T.Path(circle(0, 0, inR * 0.6, 44).map((p) => new T.Vector2(...p)))];
    // the pressing in rings: a flat outer land with the holes, a rolled swage, the flat the nuts sit on
    const g = new T.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 });
    const rise = (t) => h * 0.26 * (1 - smooth(0.46, 0.63, t));
    put(M.wheel, g.rotateY(PI / 2), xf, 0, 0);
    lathe(M.wheel, seq(10, (i) => { const t = mix(0.34, 0.65, i / 9); return [inR * t, xf + 0.0088 + rise(t)]; }), { n: 44, face: "out" });
    const x = xf + rise(0) + 0.008;
    lathe(M.hub, [[0, x + 0.048], [0.022, x + 0.048], [0.026, x + 0.042], [0.026, x + 0.03], [0.048, x + 0.028], [0.052, x + 0.02], [0.052, x - 0.01], [inR * 0.36, x - 0.012]], { n: 28 });
    for (let i = 0; i < 5; i++) put(M.hub, new T.CylinderGeometry(0.0055, 0.0055, 0.01, 6).rotateZ(-PI / 2).translate(x + 0.031, 0.038, 0).rotateX(i * 2 * PI / 5));
    for (let i = 0; i < 5; i++) { put(M.hub, new T.CylinderGeometry(0.0125, 0.015, 0.022, 6).rotateZ(-PI / 2).translate(x + 0.01, inR * 0.45, 0).rotateX((i + 0.5) * 2 * PI / 5)); }
  },
});

await truck("defender-classic", {
  skin: false,
  spareOut: 0.24,
  mats: (mat) => ({
    // cellulose over aluminium: no metal flake, and only a soft shine
    wheel: mat("Rim", 0xdedcd3, 0.05, 0.42, { clearcoat: 0.3, clearcoatRoughness: 0.4 }),
    hub: mat("Hub", 0x55585a, 0.75, 0.42),
    galv: mat("Galv", 0x8d9191, 0.65, 0.52),
    seal: mat("Seal", 0x101112, 0, 0.72),
    plate: mat("Plate", 0xe9e9e2, 0, 0.5), plateR: mat("PlateRear", 0xe3b21c, 0, 0.5),
    badge: mat("Badge", 0x0c4a2c, 0.1, 0.35, { clearcoat: 0.6 }),
    silver: mat("Silver", 0xc3c7c8, 0.6, 0.35),
  }),
  body: { s0: 0.08, s1: TAIL, plan: () => HW, shoulder: () => BELT - 0.01, top: () => BELT, rocker: (s) => (s < 0.5 ? 0.655 : s > 3.2 ? 0.65 : 0.6), waist: 0.9, tuck: 0, tumble: 0.03, rs: 0.02, lip: 0.05 },
  arch: { W: 0.495, H: 0.485, n: 2.8 },
  wheels,
  draw(c) {
    const { S, M, v, zs, archPt, arches } = c, K = panels(S), { panel, band, gap, rivets, letters } = K, AX = [1, 0, 0], UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1];
    Object.assign(M.paint, { metalness: 0, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3 }); Object.assign(M.roof, { metalness: 0, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.45 });
    const both = [-1, 1]; thrifty(S);
    // ------------------------------------------------------------------ the surfaces
    // the side below the waist: flat, then rolling in at the shoulder; above it the glass leans in
    const sideX = (y) => y < 1.09 ? HW : y < BELT ? HW - 0.042 * ((y - 1.09) / (BELT - 1.09)) ** 2 : HW - 0.056 - 0.052 * (y - BELT) / (GUT - BELT);
    const side = (s, y) => [sideX(y), y, zs(s)];
    // a front wing: up the flat side, over a rolled edge and in along the flat top
    const WR = 0.065, WT = (s) => 1.128 + 0.022 * clamp(s / 1.4), arc = WR * PI / 2, v0 = 1.05;
    const wing = (s, t) => { const lift = (WT(s) - WR - v0) * smooth(0.9, v0, t); if (t < v0) return [HW, t + lift, zs(s)]; const a = (t - v0) / WR; if (a < PI / 2) return [HW - WR + WR * cos(a), v0 + lift + WR * sin(a), zs(s)]; return [HW - WR - (t - v0 - arc), v0 + lift + WR, zs(s)]; };
    const wingIn = v0 + arc + (HW - WR - 0.592); // where the wing top meets the bonnet
    const arch = (i, a = 0, b = 1, d = 0, n = 26) => { const pts = seq(n + 1, (k) => archPt(arches[i], mix(a, b, k / n) * PI)); return d ? pts.map(([s, y]) => { const u = [s - arches[i].c, y - v.r], l = hypot(...u); return [s + u[0] / l * d, y + u[1] / l * d]; }) : pts; };
    const cut = (i, y0, y1) => arch(i, 0, 1, 0, 40).filter(([s, y]) => y > (s < arches[i].c ? y0 : y1));
    // ------------------------------------------------------------------ the front wings
    const W0 = 0.082, W1 = 1.335, SILL = 0.595;
    panel(M.paint, [...fillet([[W0, wingIn], [W0, 0.665]], 0), ...cut(0, 0.665, SILL), [W1, SILL], [W1, wingIn]], wing, { gu: 0.12, gv: [0.7, 0.9, 0.95, 1.0, ...seq(7, (i) => v0 + arc * i / 6)], out: [1, 0.6, 0], r: 0.004 });
    // the front of each wing, turned in round the lamp panel
    const nose = (x, y) => [x, y, zs(W0 - 0.002)];
    panel(M.paint, fillet([[0.776, 0.665, 0.004], [0.798, 0.665, 0.004], [0.798, 1.052, 0.004], [0.779, 1.1, 0.02], [0.735, 1.12, 0.02], [0.6, 1.12, 0.004], [0.6, 1.105, 0.004], [0.755, 1.105, 0.012], [0.776, 1.085, 0.012]], 0.004, 4), nose, { out: FW, th: 0.03, r: 0.003 });
    // the strip behind the wing that carries the door hinges
    panel(M.paint, [[W1 + 0.006, SILL], [1.427, SILL], [1.427, BELT - 0.004], [W1 + 0.006, BELT - 0.004]], side, { gv: 0.03, r: 0.003 });
    gap(M.black, [[W1 + 0.003, SILL], [W1 + 0.003, 1.13]], side);
    // rivets along the wing's edges
    rivets(M.paint, [...seq(9, (i) => [0.2 + i * 0.13, v0 + arc + 0.02]), ...seq(6, (i) => [W1 - 0.022, 0.66 + i * 0.075])], wing, { out: [1, 1, 0] });
    // ------------------------------------------------------------------ doors
    const D0 = 1.435, D1 = 2.318, DB = 0.605, TOP = 1.85, lean = (y) => D0 + 0.018 + (WS1 - WS0) * clamp((y - BELT) / (SCR1 - BELT)) + 0.028 * smooth(BELT - 0.02, BELT + 0.02, y);
    const door = fillet([[D0, DB, 0.012], [D1, DB, 0.05], [D1, TOP, 0.03], [lean(TOP), TOP, 0.03], [lean(BELT + 0.012), BELT + 0.012, 0.01], [D0, BELT - 0.004, 0.008]], 0, 5);
    const win = fillet([[lean(1.325) + 0.052, 1.325, 0.035], [D1 - 0.055, 1.325, 0.05], [D1 - 0.055, 1.798, 0.055], [lean(1.798) + 0.05, 1.798, 0.045]], 0, 5);
    const vs = [0.66, 0.95, 1.09, 1.12, 1.15, 1.18, 1.21, 1.24, BELT - 0.001, BELT + 0.001, 1.5];
    panel(M.paint, door, side, { holes: [win], gu: 0.1, gv: [...vs, 1.3, 1.4, 1.6, 1.7, 1.8, 1.825], back: M.cabin, th: 0.026, r: 0.0045 });
    band(M.seal, win, side, 0.014, 0.004, { gv: vs, lift: 0.003 }); panel(M.glass, win, side, { th: 0, r: 0, lift: -0.012, gu: 9, gv: 9 });
    band(M.trim, grow(win, -0.004), side, 0.012, 0, { gv: vs, lift: -0.02 });
    // the ledge along the door at the waist, and the scrape rubber on it
    panel(M.seal, [[D0 + 0.075, BELT + 0.02], [D1 - 0.04, BELT + 0.02], [D1 - 0.04, BELT + 0.036], [D0 + 0.075, BELT + 0.036]], side, { lift: 0.007, r: 0.002, th: 0.01 });
    gap(M.black, [[D1 + 0.004, 0.6], [D1 + 0.004, TOP]], side); gap(M.black, [[1.431, 0.6], [1.431, BELT]], side); gap(M.black, [[1.42, 0.597], [2.34, 0.597]], side, { w: 0.03 });
    // outside hinges: the strap on the door, the knuckle, the leaf on the pillar
    for (const y of [0.78, 1.12]) {
      const x = sideX(y); S.box(M.paint, x + 0.006, y, zs(D0 + 0.05), 0.012, 0.046, 0.09, { b: 0.004, two: true }); S.box(M.paint, x + 0.006, y, zs(D0 - 0.045), 0.012, 0.05, 0.058, { b: 0.004, two: true });
      S.rod(M.paint, [x + 0.014, y - 0.03, zs(D0 - 0.004)], [x + 0.014, y + 0.03, zs(D0 - 0.004)], 0.0105, { n: 10, two: true }); for (const ds of [0.03, 0.075, -0.045]) S.disc(M.hub, x + 0.0135, y, zs(D0 + ds), 0.0065, 0.004, { axis: "x", n: 8, two: true });
    }
    // the handle: a lift-up paddle in its black surround, and the lock below
    const hy = 1.135; S.box(M.black, sideX(hy) + 0.002, hy, zs(2.225), 0.02, 0.062, 0.128, { b: 0.008, two: true }); S.box(M.trim, sideX(hy) + 0.019, hy + 0.008, zs(2.222), 0.014, 0.03, 0.108, { b: 0.006, two: true, rz: 0.12 }); S.disc(M.hub, sideX(1.07) + 0.002, 1.07, zs(2.235), 0.0115, 0.006, { axis: "x", n: 12, two: true });
    // ------------------------------------------------------------------ the tub behind the doors, and the upper side with its long sliding window
    const T0 = D1 + 0.008, T1 = TAIL - 0.02;
    panel(M.paint, [[T0, SILL], ...cut(1, SILL, 0.655), [T1, 0.655], [T1, BELT - 0.012], [T0, BELT - 0.012]], side, { gu: 0.16, gv: vs, r: 0.004 });
    const U0 = BELT + 0.014, sw = rect((2.445 + 3.52) / 2, (1.36 + 1.785) / 2, 3.52 - 2.445, 0.425, 0.075, 7);
    panel(M.paint, fillet([[T0, U0], [T1, U0], [T1, GUT - 0.012], [T0, GUT - 0.012]], 0.004, 2), side, { holes: [sw], gu: 0.07, gv: 0.045, back: M.cabin, th: 0.022 });
    band(M.seal, sw, side, 0.02, 0.008, { lift: 0.006, r: 0.004 }); panel(M.privacy, sw, side, { th: 0, r: 0, lift: -0.012, gu: 9, gv: 9 });
    // the sliding panes meet in two dark bars; the catch
    for (const [s, w, l] of [[2.975, 0.022, 0.0], [3.005, 0.016, -0.008]]) panel(M.trim, rect(s, 1.572, w, 0.4, 0.002, 1), side, { lift: l, r: 0.002, th: 0.014, gu: 9, gv: 9 }); S.box(M.black, sideX(1.55) + 0.002, 1.55, zs(2.95), 0.014, 0.05, 0.018, { b: 0.004, two: true });
    // the capping between them, riveted down
    for (const sx of both) S.box(M.paint, sx * (sideX(BELT) - 0.002), BELT + 0.001, zs((T0 + T1) / 2), 0.03, 0.026, T1 - T0, { b: 0.006 });
    rivets(M.paint, seq(18, (i) => [mix(T0 + 0.04, T1 - 0.04, i / 17), BELT + 0.001]), (s, y) => [sideX(BELT) + 0.013, y, zs(s)]);
    rivets(M.paint, [...seq(7, (i) => [T0 + 0.022, 0.65 + i * 0.09]), ...seq(6, (i) => [T1 - 0.025, 0.72 + i * 0.09]), ...seq(16, (i) => [mix(T0 + 0.04, T1 - 0.04, i / 15), BELT - 0.032]), ...seq(16, (i) => [mix(T0 + 0.04, T1 - 0.04, i / 15), GUT - 0.03])], side);
    // the corner post: a rounded galvanised-and-painted angle down the back edge
    for (const sx of both) { S.sheet(M.paint, seq(5, (i) => { const a = i / 4 * PI / 2; return [0.655, 1.09, 1.15, 1.2, BELT, BELT + 0.001, 1.6, GUT - 0.012].map((y) => [sx * (sideX(y) - 0.022 + 0.022 * cos(a)), y, zs(TAIL - 0.022 + 0.022 * sin(a))]); }), { from: [0, 1.2, 0] }); }
    gap(M.black, [[T0, BELT], [T1, BELT]], side, { w: 0.05, deep: 0.02 });
    // fuel cap on the right; side repeater lamps; the air intake on the left wing and its blank on the right
    S.disc(M.black, sideX(1.0) + 0.001, 1.0, zs(2.455), 0.058, 0.012, { axis: "x", n: 28 }); S.disc(M.trim, sideX(1.0) + 0.014, 1.0, zs(2.455), 0.043, 0.026, { axis: "x", n: 24, r2: 0.038 }); S.box(M.trim, sideX(1.0) + 0.028, 1.0, zs(2.455), 0.012, 0.016, 0.064, { b: 0.004 });
    S.disc(M.trim, HW + 0.003, 0.965, zs(1.27), 0.026, 0.008, { axis: "x", n: 20, two: true }); S.ball(M.amber, HW + 0.007, 0.965, zs(1.27), 0.021, { sx: 0.45, two: true, n: 12 });
    S.box(M.trim, HW + 0.004, 1.0, zs(1.12), 0.012, 0.1, 0.21, { b: 0.006, two: true }); for (let i = 0; i < 6; i++) S.box(M.black, HW + 0.011, 0.96 + i * 0.016, zs(1.12), 0.006, 0.0065, 0.18, { two: true });
    // ------------------------------------------------------------------ the black eyebrows over the wheels
    for (const i of [0, 1]) {
      const a = arches[i], prof = [[-0.012, -0.03], [-0.014, 0.05], [-0.01, 0.079], [0.0, 0.088], [0.014, 0.089], [0.028, 0.08], [0.04, 0.056], [0.048, 0.024], [0.054, 0.004], [0.056, -0.004]], rows = [];
      for (let k = 0; k <= 44; k++) { const phi = mix(0.035, 0.965, k / 44) * PI, [s, y] = archPt(a, phi), p0 = archPt(a, phi - 1e-3), p1 = archPt(a, phi + 1e-3); let ns = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const l = hypot(ns, ny); ns /= l; ny /= l; if (ns * (s - a.c) + ny * (y - v.r) < 0) ns = -ns, ny = -ny; if (y < (i === 0 && s < a.c ? 0.655 : i && s > a.c ? 0.65 : 0.6)) continue; rows.push(prof.map(([u, w]) => [HW + w, y + ny * u, zs(s + ns * u)])); }
      S.sheet(M.trim, rows, { two: true, from: [0.4, v.r, zs(a.c)] });
      for (const e of [rows[0], rows.at(-1)]) { const g = [], q = e.reduce((t, p) => t.map((x, k) => x + p[k] / e.length), [0, 0, 0]); for (let k = 0; k < e.length - 1; k++) g.push(...q, ...e[k], ...e[k + 1], ...q, ...e[k + 1], ...e[k]); const G = new T.BufferGeometry(); G.setAttribute("position", new T.Float32BufferAttribute(g, 3)); G.computeVertexNormals(); S.both(M.trim, G); }
      for (let k = 0; k < 9; k++) { const p = rows[Math.round(mix(2, rows.length - 3, k / 8))][7]; S.ball(M.black, p[0] - 0.001, p[1], p[2], 0.008, { two: true, n: 6 }); }
    }
    // ------------------------------------------------------------------ bonnet
    const BX = 0.586, B0 = 0.075, B1 = 1.36, bon = (x, s) => { const e = clamp((s - B0) / 0.05), nosedip = 0.035 * (1 - sqrt(max(0, 1 - (1 - e) ** 2))), t = clamp((BX - abs(x)) / 0.02); return [x, 1.158 + 0.034 * clamp((s - B0) / 1.3) - nosedip - 0.012 * (1 - sqrt(max(0, 1 - (1 - t) ** 2))) + 0.028 * smooth(0.45, 0.385, abs(x)) * smooth(B0 + 0.09, B0 + 0.17, s) * smooth(B1 - 0.02, B1 - 0.09, s), zs(s)]; };
    const bx = [0.05, 0.2, 0.37, 0.385, 0.4, 0.417, 0.433, 0.45, 0.47, 0.564, 0.572, 0.58]; panel(M.paint, rect(0, (B0 + B1) / 2, 2 * BX, B1 - B0, 0.02, 4), bon, { two: false, out: UP, gu: [...bx.map((x) => -x).reverse(), ...bx], gv: [...seq(8, (i) => B0 + 0.004 + i * 0.007), 0.165, 0.18, 0.195, 0.21, 0.225, 0.245, 0.5, 0.8, 1.1, 1.27, 1.285, 1.3, 1.315, 1.34], th: 0.03, r: 0.004 });
    // the front lip of the bonnet with the name across it
    panel(M.paint, [[-BX, 1.095], [BX, 1.095], [BX, 1.126], [-BX, 1.126]], (x, y) => [x, y, zs(B0 + 0.002)], { two: false, out: FW, th: 0.03, r: 0.004 });
    { const p = bon(0, 0.128), q = bon(0, 0.15), d = [0, q[1] - p[1], q[2] - p[2]], l = hypot(...d); letters(M.black, "DEFENDER", [0, p[1] - 0.001, p[2]], { size: 0.052, depth: 0.004, gapX: 0.034, right: [-1, 0, 0], up: d.map((x) => x / l) }); }
    // chequer plate on the wing tops
    const top = (s, x) => { const q = wing(s, v0 + arc + (HW - WR - x)); return [q[0], q[1], q[2]]; };
    panel(M.trim, rect(0.76, 0.667, 1.12, 0.12, 0.012, 3), top, { gu: 9, gv: 9, out: UP, lift: 0.004, th: 0.006, r: 0.002 });
    for (let i = 0; i < 36; i++) for (let j = 0; j < 4; j++) { const s = 0.225 + i * 0.0305, x = 0.622 + j * 0.03, q = top(s, x); S.box(M.trim, x, q[1] + 0.005, q[2], 0.005, 0.003, 0.022, { ry: (i + j) % 2 ? 0.7 : -0.7, two: true }); }
    for (const s of [0.25, 0.76, 1.27]) for (const x of [0.62, 0.713]) S.disc(M.hub, x, top(s, x)[1] + 0.006, zs(s), 0.0065, 0.004, { axis: "y", n: 8, two: true });
    gap(M.black, [[W0, 0.589], [W1 + 0.05, 0.589]], top, { w: 0.05, deep: 0.02, out: UP });
    // ------------------------------------------------------------------ the bulkhead under the screen, its two vent flaps
    const HB = 0.752, bulk = (x, y) => [x, y, zs(WS0 - 0.055 + (y - 1.15) * 0.19)];
    panel(M.paint, [[-HB, 1.14], [HB, 1.14], [HB, SCR0 - 0.006], [-HB, SCR0 - 0.006]], bulk, { two: false, out: FW, th: 0.06, r: 0.006 });
    for (const sx of both) { panel(M.paint, rect(sx * 0.36, 1.222, 0.5, 0.05, 0.008, 3), bulk, { two: false, out: FW, lift: 0.012, th: 0.014, r: 0.004 }); panel(M.black, rect(sx * 0.36, 1.222, 0.524, 0.068, 0.008, 3), bulk, { two: false, out: FW, lift: 0.001, th: 0.002, r: 0.0005 }); for (const o of [-0.17, 0.17]) S.box(M.paint, sx * 0.36 + o, 1.25, bulk(0, 1.25)[2] - 0.012, 0.03, 0.014, 0.016, { b: 0.003 }); }
    panel(M.black, [[-0.59, B1 - 0.02], [0.59, B1 - 0.02], [0.59, 1.43], [-0.59, 1.43]], (x, s) => [x, 1.175, zs(s)], { two: false, out: UP, th: 0, r: 0 }); panel(M.paint, [[0.594, W1 + 0.006], [0.757, W1 + 0.006], [0.757, 1.425], [0.594, 1.425]], (x, s) => [x, 1.15, zs(s)], { out: UP, th: 0.01 });
    // the bulkhead corners up to the waist, closed over the hinge strip
    for (const sx of both) S.box(M.paint, sx * 0.737, 1.199, zs(1.384), 0.074, 0.118, 0.085, { b: 0.008 });
    // ------------------------------------------------------------------ the windscreen in its frame
    const scrS = (y) => WS0 + (WS1 - WS0) * (y - SCR0) / (SCR1 - SCR0), scr = (x, y) => [x, y, zs(scrS(y))], fx = (y) => sideX(max(y, BELT + 0.001)) - 0.002;
    const frame = [[-fx(SCR0), SCR0], [fx(SCR0), SCR0], [fx(SCR1), SCR1], [-fx(SCR1), SCR1]], glass = fillet([[-0.668, SCR0 + 0.075], [0.668, SCR0 + 0.075], [0.636, SCR1 - 0.052], [-0.636, SCR1 - 0.052]], 0.05, 6);
    panel(M.paint, fillet(frame, 0.02, 3), scr, { two: false, out: FW, holes: [glass], th: 0.05, r: 0.01, rs: 3, back: M.cabin, gu: 0.08, gv: 0.06 }); band(M.seal, glass, scr, 0.018, 0.008, { two: false, out: FW, lift: 0.005, gu: 9, gv: 9 }); panel(M.glass, glass, scr, { two: false, out: FW, th: 0, r: 0, lift: -0.006, gu: 9, gv: 9 });
    // the pillar's side, between the frame and the door
    panel(M.paint, [[scrS(SCR0 + 0.01) + 0.002, SCR0 + 0.006], [lean(SCR0 + 0.02) - 0.006, SCR0 + 0.006], [lean(TOP) - 0.006, TOP], [scrS(TOP) + 0.002, TOP]], side, { gu: 9, gv: 0.2, r: 0.002 });
    gap(M.black, [[lean(BELT + 0.02) - 0.003, BELT + 0.01], [lean(TOP) - 0.003, TOP]], side, { w: 0.04 });
    // wipers: spindles through the bulkhead, short arms, blades lying on the glass
    for (const [x, tx] of [[-0.31, -0.5], [0.3, 0.11]]) { const n = (xx, y, o) => [xx, y, zs(scrS(y)) - o]; S.disc(M.black, x, SCR0 + 0.024, zs(scrS(SCR0 + 0.024)) - 0.012, 0.015, 0.03, { n: 12 }); S.rod(M.black, n(x, SCR0 + 0.024, 0.026), n(tx, SCR0 + 0.29, 0.02), 0.0055, { n: 6 }); S.bar(M.black, n(tx - 0.075, SCR0 + 0.105, 0.012), n(tx + 0.05, SCR0 + 0.475, 0.012), 0.009, 0.016, { bev: 0 }); }
    for (const sx of both) S.box(M.black, sx * 0.13, B1 * 0 + bon(0, 1.3)[1] + 0.002, zs(1.3), 0.03, 0.012, 0.022, { b: 0.004 });
    // ------------------------------------------------------------------ the roof: gutter, a steep shoulder carrying the alpine lights, a nearly flat top with long swages
    const XG = sideX(GUT) + 0.012, R0 = WS1 - 0.05, R1 = TAIL - 0.005, half = new T.CatmullRomCurve3([[XG, GUT + 0.012], [XG - 0.012, GUT + 0.034], [XG - 0.052, GUT + 0.078], [XG - 0.11, GUT + 0.108], [XG - 0.2, GUT + 0.124], [XG - 0.4, GUT + 0.137], [0, GUT + 0.142]].map((p) => new T.Vector3(p[0], p[1], 0)), false, "centripetal"), LEN = half.getLength(); half.arcLengthDivisions = 400;
    const memo = new Map(), along = (t) => { const k = t.toFixed(5); if (!memo.has(k)) memo.set(k, half.getPointAt(clamp(t / LEN))); return memo.get(k); };
    const roof = (s, t) => { const p = along(clamp(t, 0, LEN)), e = clamp(min(s - R0, R1 - s) / 0.06), drop = (1 - sqrt(max(0, 1 - (1 - e) ** 2))) * 0.055 * smooth(0, 0.12, t); let y = p.y - drop; for (const x of [0.13, 0.33, 0.5]) y += 0.006 * max(0, 1 - ((p.x - x) / 0.018) ** 2) * smooth(R0 + 0.12, R0 + 0.16, s) * smooth(R1 - 0.12, R1 - 0.16, s); return [p.x, max(y, GUT + 0.012), zs(s)]; };
    const tAt = (x) => { let a = 0, b = LEN; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (along(m).x > x) a = m; else b = m; } return a; };
    const alp = rect(3.0, 0.083, 0.78, 0.082, 0.036, 6), gvR = [0.012, 0.025, 0.04, 0.055, 0.07, 0.085, 0.1, 0.12, 0.14, 0.17, 0.2, ...[0.5, 0.33, 0.13].flatMap((x) => [0.018, 0, -0.018].map((d) => tAt(x + d))).sort((a, b) => a - b)], ends = [0.003, 0.008, 0.016, 0.028, 0.044, 0.06, 0.12, 0.14, 0.16];
    panel(M.roof, [[R0, 0], [R1, 0], [R1, LEN], [R0, LEN]], roof, { out: [0.5, 1, 0], holes: [alp], gu: [...ends.map((e) => R0 + e), 2.6, 3.0, 3.4, ...ends.map((e) => R1 - e).reverse()], gv: gvR, r: 0.0005, th: 0.004 });
    band(M.seal, alp, roof, 0.012, 0.007, { out: [1, 1, 0], lift: 0.004, gu: 0.2, gv: 0.02 }); panel(M.privacy, alp, roof, { out: [1, 1, 0], th: 0, r: 0, lift: -0.004, gv: 0.02 });
    S.sheet(M.cabin, seq(9, (i) => { const s = mix(R0 + 0.06, R1 - 0.03, i / 8); return [-1, 1].flatMap((sx) => { const row = [0.02, 0.06, 0.1, 0.16, 0.3, 0.5, LEN].map((t) => { const p = along(t); return [sx * (p.x - 0.03), p.y - 0.028, zs(s)]; }); return sx < 0 ? row : row.reverse(); }); }), { inside: true, from: [0, 1.5, 0.3] });
    for (const sx of both) { S.box(M.roof, sx * (XG + 0.004), GUT + 0.004, zs((R0 + R1) / 2), 0.034, 0.012, R1 - R0, { b: 0.004 }); S.box(M.roof, sx * (XG + 0.019), GUT + 0.013, zs((R0 + R1) / 2), 0.006, 0.02, R1 - R0, { b: 0.002 }); }
    S.box(M.black, 0, GUT - 0.012, zs(TAIL - 0.03), 1.38, 0.05, 0.03); for (const sx of both) S.box(M.black, sx * (sideX(GUT) - 0.03), GUT - 0.01, zs((WS1 + TAIL) / 2), 0.03, 0.05, TAIL - WS1 - 0.04); // the frame the roof sits on
    S.box(M.roof, 0, GUT + 0.004, zs(R0 + 0.012), 2 * XG, 0.014, 0.03, { b: 0.004 }); S.box(M.roof, 0, GUT + 0.004, zs(R1 - 0.01), 2 * XG, 0.014, 0.03, { b: 0.004 });
    for (const s of [R0 + 0.004, R1 - 0.004]) { const o = [...seq(12, (i) => { const q = roof(s, LEN * (i / 11) ** 1.5); return [q[0], q[1] - 0.002]; }), [0, GUT]]; S.extrude(M.roof, [...o, ...o.slice(0, -1).reverse().map(([x, y]) => [-x, y])].filter((p, i, l) => i === 0 || hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-4), 0.006, { at: zs(s) - 0.003 }); }
    // ------------------------------------------------------------------ the rack: a tube frame on gutter legs with a slatted floor
    const ry = 2.062, rx = 0.655, r0 = 1.72, r1 = 3.7, corner = (y, i) => [...both.flatMap((sx) => (sx < 0 ? [[r1, 1], [r0, 0]] : [[r0, 0], [r1, 1]]).flatMap(([s, e]) => { const k = 0.09, d = e ? -1 : 1; const a = [sx * (rx - i), y, zs(s + d * k)], b = [sx * (rx - i - 0.028), y, zs(s + d * 0.028)], cc = [sx * (rx - i - k), y, zs(s)]; return (sx < 0) === (e === 1) ? [cc, b, a] : [a, b, cc]; }))];
    for (const [y, q] of [[ry, 0.012], [ry + 0.085, 0.0145]]) { const pts = corner(y, 0); const loop = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; loop.push(a); if (i % 3 === 2) for (const f of [0.25, 0.5, 0.75]) loop.push(a.map((x, k) => mix(x, b[k], f))); } S.tube(M.black, loop, q, { closed: true, n: 6, seg: 76 }); }
    for (const sx of both) { for (const f of seq(6, (i) => i / 5)) { const s = mix(r0 + 0.16, r1 - 0.16, f); S.rod(M.black, [sx * rx, ry, zs(s)], [sx * rx, ry + 0.085, zs(s)], 0.009, { n: 6 }); } for (const f of seq(4, (i) => i / 3)) { const s = mix(r0 + 0.2, r1 - 0.2, f); S.bar(M.black, [sx * rx, ry, zs(s)], [sx * (XG + 0.012), GUT + 0.02, zs(s)], 0.012, 0.034, { bev: 0.003 }); S.box(M.hub, sx * (XG + 0.016), GUT + 0.012, zs(s), 0.026, 0.05, 0.05, { b: 0.004 }); } }
    for (const x of [-0.33, 0, 0.33]) S.box(M.black, x, ry - 0.012, zs((r0 + r1) / 2), 0.022, 0.018, r1 - r0, {}); for (let i = 0; i < 17; i++) S.box(M.black, 0, ry + 0.002, zs(mix(r0 + 0.06, r1 - 0.06, i / 16)), 2 * rx, 0.014, 0.034);
    // ------------------------------------------------------------------ the face
    const zf = zs(0.086), f = (x, y) => [x, y, zf];
    S.box(M.black, 0, 0.87, zf + 0.05, 1.5, 0.46, 0.02);
    // the lamp panels
    const LX = 0.612, LY = 0.985, lp = fillet([[0.452, 0.775], [0.77, 0.775], [0.77, 1.075], [0.745, 1.1], [0.452, 1.1]], 0.014, 4);
    panel(M.trim, lp, f, { out: FW, holes: [circle(LX, LY, 0.094, 32), circle(0.545, 0.832, 0.037, 20), circle(0.694, 0.832, 0.037, 20)], th: 0.03, r: 0.004, gu: 9, gv: 9 });
    S.lathe(M.black, [[0.094, zf - 0.002], [0.09, zf + 0.03], [0, zf + 0.034]], { axis: "z", n: 32, x: LX, y: LY, two: true, face: "in" }); lamp(LX, LY, zf - 0.008, 0.083);
    function lamp(x, y, z, q) {
      S.ring(M.chrome, x, y, z + 0.002, q + 0.004, 0.0055, { n: 36, k: 6, two: true });
      // a deep bowl behind a ribbed domed glass, the bulb and its shield in the middle
      const bowl = seq(8, (i) => { const t = i / 7; return [q * (0.12 + 0.88 * t), z + 0.05 * (1 - t * t)]; }), g = new T.LatheGeometry(bowl.map(([a, b]) => new T.Vector2(a, b)), 32).rotateX(PI / 2);
      const N = g.attributes.normal; let d = 0; for (let i = 0; i < N.count; i++) d += N.getZ(i); if (d > 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
      S.both(M.bowl, g, x, y, 0); S.ball(M.day, x, y, z + 0.024, 0.017, { two: true, n: 12 }); S.disc(M.hub, x, y, z + 0.006, 0.019, 0.004, { n: 18, two: true });
      S.ball(M.lens, x, y, z + 0.006, q, { sz: 0.24, two: true, n: 24 }); for (let i = -4; i <= 4; i++) { const xx = i * q * 0.2, hh = sqrt(q * q - xx * xx); S.box(M.bowl, x + xx, y, z - 0.0165 + 0.012 * (xx / q) ** 2, 0.0012, hh * 1.5, 0.0015, { two: true }); }
    }
    for (const [x, m] of [[0.545, M.bowl], [0.694, M.amber]]) { S.ring(M.black, x, 0.832, zf - 0.003, 0.036, 0.005, { n: 22, k: 5, two: true }); S.ball(m, x, 0.832, zf + 0.002, 0.034, { sz: 0.42, two: true, n: 16 }); if (m === M.bowl) S.ball(M.lens, x, 0.832, zf - 0.001, 0.035, { sz: 0.45, two: true, n: 16 }); }
    for (const [x, y] of [[0.468, 0.79], [0.755, 0.79], [0.468, 1.084], [0.735, 1.084], [0.62, 0.79]]) S.disc(M.hub, x, y, zf - 0.002, 0.006, 0.005, { n: 8, two: true });
    // the grille: a moulded frame, seven bars, fine uprights behind, the oval badge
    const GX = 0.443; panel(M.trim, rect(0, 0.9375, 2 * GX, 0.325, 0.012, 3), f, { two: false, out: FW, holes: [rect(0, 0.9375, 2 * GX - 0.05, 0.275, 0.01, 3)], th: 0.035, r: 0.005, lift: 0.006, gu: 9, gv: 9 });
    for (let i = 0; i < 7; i++) S.box(M.trim, 0, 0.82 + i * 0.0392, zf + 0.004, 2 * GX - 0.05, 0.013, 0.02, { b: 0.004, seg: 1 }); for (let i = 0; i < 27; i++) S.box(M.black, mix(-0.4, 0.4, i / 26), 0.9375, zf + 0.022, 0.006, 0.28, 0.014);
    S.put(M.silver, new T.CylinderGeometry(1, 1, 0.01, 32).rotateX(PI / 2).scale(0.055, 0.031, 1), 0.3, 0.885, zf - 0.008); S.put(M.badge, new T.CylinderGeometry(1, 1, 0.012, 32).rotateX(PI / 2).scale(0.05, 0.0265, 1), 0.3, 0.885, zf - 0.009); letters(M.silver, "LAND", [0.3, 0.891, zf - 0.015], { size: 0.0125, depth: 0.0015, gapX: 0.002, right: [-1, 0, 0] }); letters(M.silver, "ROVER", [0.3, 0.876, zf - 0.015], { size: 0.0125, depth: 0.0015, gapX: 0.002, right: [-1, 0, 0] });
    // the apron, set back under them
    panel(M.paint, fillet([[-0.79, 0.668], [0.79, 0.668], [0.79, 0.768], [-0.79, 0.768]], 0.008), (x, y) => [x, y, zs(0.112)], { two: false, out: FW, th: 0.03 }); for (let i = 0; i < 5; i++) S.box(M.black, 0, 0.69 + i * 0.014, zs(0.111) - 0.001, 0.5, 0.006, 0.006);
    // ------------------------------------------------------------------ the front bumper: a pressed steel channel, end caps, lashing rings, plate, winch-style bolts
    const by = v.hApp, bz = 0.052; S.box(M.black, 0, by + 0.066, zs(bz), 1.62, 0.132, 0.104, { b: 0.012, seg: 3 }); for (const sx of both) { S.box(M.trim, sx * 0.832, by + 0.066, zs(bz + 0.012), 0.05, 0.128, 0.124, { b: 0.02, seg: 3 }); for (const x of [0.33, 0.4]) S.disc(M.hub, sx * x, by + 0.066, zs(0), 0.012, 0.01, { n: 6 }); S.box(M.black, sx * 0.365, by + 0.02, zs(0.03), 0.05, 0.07, 0.05, { b: 0.005 }); S.ring(M.hub, sx * 0.365, by - 0.012, zs(0.03), 0.034, 0.0085, { axis: "x", n: 20 }); }
    plate(M.plate, -1, 0, by + 0.066, zs(0) - 0.004);
    function plate(m, dir, x, y, z) { S.box(m, x, y, z, 0.42, 0.092, 0.006, { b: 0.0025 }); letters(M.black, "D90 TD5", [x, y, z + dir * 0.003], { size: 0.06, depth: 0.0015, gapX: 0.006, right: [dir, 0, 0] }); }
    // ------------------------------------------------------------------ the tail
    const back = (x, y) => [x, y, zs(TAIL)], DX = 0.462, q0 = 0.635;
    const xr = (y) => sideX(y) - 0.021;
    // side pieces, each with its narrow corner window
    const cw = rect(0.6, 1.572, 0.13, 0.36, 0.045, 6);
    panel(M.paint, [[DX + 0.006, q0], [xr(0.7), q0], ...[1.09, 1.15, 1.2, BELT - 0.001, BELT + 0.001, GUT - 0.012].map((y) => [xr(y), y]), [DX + 0.006, GUT - 0.012]], back, { out: BK, holes: [cw], th: 0.02, back: M.cabin, gu: 0.045, gv: 0.06 });
    band(M.seal, cw, back, 0.014, 0.008, { out: BK, lift: 0.005, gu: 9, gv: 9 }); panel(M.privacy, cw, back, { out: BK, th: 0, r: 0, lift: -0.008, gu: 9, gv: 9 });
    for (const sx of both) S.box(M.paint, sx * 0.6, BELT + 0.001, zs(TAIL) + 0.003, 0.27, 0.026, 0.012, { b: 0.004 });
    rivets(M.paint, [...seq(8, (i) => [0.748, 0.68 + i * 0.055]), ...seq(6, (i) => [0.5 + i * 0.04, BELT + 0.001]), ...seq(6, (i) => [0.5 + i * 0.035, GUT - 0.03])], (x, y) => [x, y, zs(TAIL) + (abs(y - BELT) < 0.01 ? 0.009 : 0)], { out: BK });
    // the lamps, a column of small rounds
    for (const [y, m] of [[1.165, M.amber], [1.065, M.tail], [0.85, M.tail]]) { S.disc(M.trim, 0.664, y, zs(TAIL) + 0.007, 0.046, 0.014, { n: 26, two: true }); S.ball(m, 0.664, y, zs(TAIL) + 0.014, 0.039, { sz: 0.5, two: true, n: 18 }); S.ring(M.black, 0.664, y, zs(TAIL) + 0.015, 0.039, 0.0035, { n: 24, k: 5, two: true }); }
    S.box(M.ruby, 0.664, 0.75, zs(TAIL) + 0.005, 0.07, 0.034, 0.01, { b: 0.003, two: true });
    // the door on its three hinges, its window behind the spare
    const rw = rect(0, 1.572, 0.72, 0.4, 0.06, 6), rd = fillet([[-DX, 0.655], [DX, 0.655], [DX, GUT - 0.022], [-DX, GUT - 0.022]], 0.03, 4);
    panel(M.paint, rd, back, { two: false, out: BK, holes: [rw], th: 0.03, r: 0.005, back: M.cabin, lift: 0.004, gu: 0.07, gv: 0.07 }); band(M.seal, rw, back, 0.018, 0.01, { two: false, out: BK, lift: 0.01, gu: 9, gv: 9 }); panel(M.privacy, rw, back, { two: false, out: BK, th: 0, r: 0, lift: -0.006, gu: 9, gv: 9 });
    for (const x of [-0.12, 0.12]) S.box(M.privacy, x, 1.572, zs(TAIL) + 0.0, 0.0015, 0.36, 0.001);
    S.box(M.paint, 0, BELT + 0.001, zs(TAIL) + 0.007, 2 * DX - 0.03, 0.026, 0.01, { b: 0.004 }); for (const p of [[[DX + 0.003, 0.65], [DX + 0.003, GUT - 0.02]], [[-DX - 0.003, 0.65], [-DX - 0.003, GUT - 0.02]], [[-DX, 0.648], [DX, 0.648]]]) gap(M.black, p, back, { two: false, out: BK, w: 0.035 });
    for (const y of [0.76, 1.2, 1.72]) { S.box(M.paint, DX - 0.045, y, zs(TAIL) + 0.01, 0.085, 0.042, 0.012, { b: 0.004 }); S.box(M.paint, DX + 0.042, y, zs(TAIL) + 0.007, 0.055, 0.046, 0.012, { b: 0.004 }); S.rod(M.paint, [DX + 0.003, y - 0.028, zs(TAIL) + 0.016], [DX + 0.003, y + 0.028, zs(TAIL) + 0.016], 0.01, { n: 10 }); for (const x of [-0.065, -0.03, 0.05]) S.disc(M.hub, DX + x, y, zs(TAIL) + 0.0165, 0.006, 0.004, { n: 8 }); }
    S.box(M.black, -DX + 0.055, 1.05, zs(TAIL) + 0.01, 0.052, 0.15, 0.02, { b: 0.008 }); S.box(M.trim, -DX + 0.055, 1.055, zs(TAIL) + 0.03, 0.026, 0.11, 0.014, { b: 0.006 }); S.box(M.black, 0, 1.812, zs(TAIL) + 0.014, 0.24, 0.036, 0.026, { b: 0.008 }); S.box(M.tail, 0, 1.812, zs(TAIL) + 0.028, 0.21, 0.02, 0.004);
    S.disc(M.black, 0.02, 1.385, zs(TAIL) + 0.022, 0.018, 0.04, { n: 14 }); S.rod(M.black, [0.02, 1.385, zs(TAIL) + 0.044], [-0.2, 1.57, zs(TAIL) + 0.03], 0.0055, { n: 6 }); S.bar(M.black, [-0.3, 1.44, zs(TAIL) + 0.014], [-0.11, 1.71, zs(TAIL) + 0.014], 0.009, 0.014, { bev: 0 });
    letters(M.black, "DEFENDER", [0.24, 0.735, zs(TAIL) + 0.009], { size: 0.026, depth: 0.003, gapX: 0.006 }); 
    // the spare on its carrier
    const SY = 1.2105; S.spare({ ...wheels(M) }, [0.03, SY, zs(TAIL) + 0.172]); S.disc(M.black, 0.03, SY, zs(TAIL) + 0.05, 0.11, 0.09, { n: 24 }); for (let i = 0; i < 3; i++) S.box(M.black, 0.03 + 0.12 * cos(i * 2.094 + 0.52), SY + 0.12 * sin(i * 2.094 + 0.52), zs(TAIL) + 0.02, 0.09, 0.05, 0.03, { b: 0.005, rz: i * 2.094 + 0.52 });
    // the galvanised crossmember, its holes and bumperettes, the tow jaw and socket, plate and its lamp
    const cy = 0.555; S.box(M.galv, 0, cy, zs(TAIL - 0.035), 1.5, 0.145, 0.07, { b: 0.006 }); for (const x of [0.17, 0.3, 0.44]) S.disc(M.black, x, cy, zs(TAIL) + 0.0005, 0.024, 0.004, { n: 18, two: true }); for (const sx of both) { S.box(M.black, sx * 0.645, cy + 0.0, zs(TAIL) + 0.025, 0.2, 0.125, 0.05, { b: 0.01 }); S.box(M.trim, sx * 0.645, cy + 0.066, zs(TAIL) + 0.025, 0.18, 0.008, 0.046, { b: 0.002 }); }
    S.box(M.black, 0, cy - 0.02, zs(TAIL) + 0.03, 0.12, 0.1, 0.06, { b: 0.006 }); for (const y of [-0.045, 0.012]) S.box(M.black, 0, cy + y, zs(TAIL) + 0.09, 0.09, 0.016, 0.1, { b: 0.004 }); S.rod(M.hub, [0, cy - 0.075, zs(TAIL) + 0.11], [0, cy + 0.05, zs(TAIL) + 0.11], 0.011, { n: 10 });
    S.disc(M.black, -0.36, cy + 0.0, zs(TAIL) + 0.014, 0.036, 0.03, { n: 18 }); plate(M.plateR, 1, -0.285, 0.705, zs(TAIL) + 0.012); S.box(M.black, -0.285, 0.762, zs(TAIL) + 0.02, 0.12, 0.018, 0.03, { b: 0.004 });
    // ------------------------------------------------------------------ what hangs on it: mirrors, sills, flaps, aerial
    for (const sx of both) {
      const y = 1.4, s = 1.555, x = sideX(1.3); S.box(M.black, sx * (x + 0.008), 1.315, zs(1.53), 0.02, 0.07, 0.04, { b: 0.005 }); S.tube(M.black, [[sx * x, 1.315, zs(1.53)], [sx * (x + 0.08), 1.32, zs(1.515)], [sx * (x + 0.135), 1.36, zs(1.505)], [sx * (x + 0.14), 1.4, zs(1.505)]], 0.0085, { n: 8, seg: 16 });
      S.box(M.trim, sx * (x + 0.14), y + 0.02, zs(1.5), 0.145, 0.205, 0.045, { b: 0.02, seg: 4, ry: sx * 0.12 }); S.box(M.chrome, sx * (x + 0.138), y + 0.02, zs(1.5) + 0.0235, 0.122, 0.18, 0.003, { ry: sx * 0.12 });
      S.box(M.black, sx * 0.72, 0.545, zs(1.85), 0.1, 0.07, 1.26, { b: 0.012 }); S.box(M.trim, sx * 0.78, 0.587, zs(1.85), 0.03, 0.02, 1.0, { b: 0.005 });
      S.box(M.seal, sx * 0.745, 0.47, zs(3.56), 0.24, 0.32, 0.01, { b: 0.003, rx: 0.06 }); S.box(M.seal, sx * 0.745, 0.5, zs(1.2), 0.24, 0.22, 0.01, { b: 0.003, rx: 0.1 });
    }
    S.disc(M.black, -0.68, 1.155, zs(1.28), 0.016, 0.02, { axis: "y", n: 12 }); S.rod(M.black, [-0.68, 1.16, zs(1.28)], [-0.7, 1.98, zs(1.5)], 0.0035, { n: 5, r2: 0.0015 });
    // ------------------------------------------------------------------ inside, and what is dark behind the panels
    S.box(M.black, 0, 0.86, zs(0.76), 1.08, 0.48, 1.18); S.box(M.black, 0, 0.86, zs(1.375), 1.5, 0.56, 0.07);
    c.drawCabin({ s0: 1.46, s1: TAIL - 0.02, rows: [[1.93, "pair"]], cargo: [2.55, TAIL - 0.03, 0.12] });
    for (const sx of both) { S.box(M.cabin, sx * 0.56, 0.84, zs(3.1), 0.3, 0.42, 1.2, { b: 0.02 }); for (const s of [2.82, 3.34]) { S.box(M.leather, sx * 0.48, 1.07, zs(s), 0.36, 0.08, 0.42, { b: 0.03 }); S.box(M.leather, sx * 0.67, 1.27, zs(s), 0.07, 0.36, 0.42, { b: 0.03 }); } S.box(M.cabin, sx * 0.735, 1.2, zs(3.0), 0.02, 0.16, 1.45); }
    S.box(M.cabin, 0, 1.83, zs(1.68), 1.2, 0.03, 0.16, { b: 0.01 }); S.box(M.black, 0, 1.76, zs(1.64), 0.24, 0.065, 0.02, { b: 0.01 });
    c.drawUnder({ exhaust: "left" });
  },
});
