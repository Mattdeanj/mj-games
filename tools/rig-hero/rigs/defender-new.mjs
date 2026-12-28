// node tools/rig-hero/rigs/defender-new.mjs : builds client/games/rig-hero/models/defender-new.glb.
// Land Rover Defender 110 OCTA, drawn panel by panel (panels.mjs): the upright rounded face with its lamps under the edge of
// a clamshell bonnet, smooth sides that swell into squared arches, a black glasshouse with the body-colour square set in
// it, the floating roof with its alpine lights, the flat tail with small square lamps and the spare, four exhausts.
// Overall sizes are the published ones; the shapes between them are drawn by eye, not measured.
import { truck, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { panels, thrifty, grow } from "../panels.mjs";
const { sin, cos, abs, sqrt, min, max, hypot, sign } = Math;
const L = 4.92, TAIL = 4.8, BELT = 1.27, GUT = 1.888, FACE = 0.055;
const WS0 = 1.8, WS1 = 2.12, SCR0 = 1.262, SCR1 = 1.878;

// the forged 20-inch wheel: seven split spokes, machined thin
const wheels = (M) => ({
  tw: 0.28, rimR: 0.6, tread: "at", rimMat: M.rim, dish: 0.12, lip: 0.022,
  face: ({ put, lathe, xf, inR, h }) => {
    const hub = inR * 0.27, spoke = (a, w0, w1, twist) => {
      const g = new T.BoxGeometry(1, 1, 1, 1, 7, 1), p = g.attributes.position; // y along the spoke, x across it, z its depth
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, rad = mix(hub * 0.8, inR + 0.003, t), w = mix(w0, w1, smooth(0, 0.8, t)), top = p.getZ(i) > 0, z = top ? 0.034 * (1 - t) ** 1.6 + 0.014 : -0.022 + 0.012 * (1 - t); p.setXYZ(i, p.getX(i) * w * (top ? 0.74 : 1) + twist * smooth(0.12, 1, t), rad, z); }
      g.computeVertexNormals(); put(M.rim, g.rotateY(PI / 2).rotateX(a), xf, 0, 0);
    };
    for (let i = 0; i < 7; i++) for (const o of [-1, 1]) spoke((i * 2 * PI) / 7, inR * 0.115, inR * 0.105, o * inR * 0.18);
    lathe(M.rim, [[hub * 0.42, xf + 0.03], [hub * 0.9, xf + 0.046], [hub * 1.12, xf + 0.038], [hub * 1.18, xf - 0.02]], { n: 36 });
    lathe(M.black, [[0, xf + 0.05], [hub * 0.4, xf + 0.05], [hub * 0.45, xf + 0.044], [hub * 0.45, xf + 0.02]], { n: 24 }); lathe(M.silver, [[hub * 0.24, xf + 0.0515], [hub * 0.3, xf + 0.0515]], { n: 24, face: "out" });
    for (let i = 0; i < 5; i++) put(M.steel, new T.CylinderGeometry(0.0095, 0.011, 0.016, 6).rotateZ(-PI / 2).translate(xf + 0.046, hub * 0.72, 0).rotateX(((i + 0.5) * 2 * PI) / 5));
  },
});

await truck("defender-new", {
  skin: false,
  spareOut: 0.26,
  mats: (mat) => ({
    rim: mat("Rim", 0x5d6064, 0.75, 0.38), silver: mat("Silver", 0xc3c7c8, 0.75, 0.3), bronze: mat("Bronze", 0xa8683a, 0.85, 0.34), skid: mat("Skid", 0x8f9294, 0.75, 0.42),
    gloss: mat("Gloss", 0x0b0c0d, 0.1, 0.18, { clearcoat: 1, clearcoatRoughness: 0.08 }), seal: mat("Seal", 0x101112, 0, 0.7), plate: mat("Plate", 0xe9e9e2, 0, 0.5), plateR: mat("PlateRear", 0xe3b21c, 0, 0.5), badge: mat("Badge", 0x0c4a2c, 0.1, 0.35, { clearcoat: 0.6 }),
  }),
  body: { s0: 0.1, s1: TAIL - 0.06, plan: () => 0.95, shoulder: () => BELT, top: () => BELT, rocker: (s) => s < 0.6 || s > 4.1 ? 0.61 : 0.5, waist: 0.8, tuck: 0.02, tumble: 0.03, rs: 0.04, lip: 0.07 },
  arch: { W: 0.52, H: 0.505, n: 3.3 },
  wheels,
  draw(c) {
    const { S, M, v, zs, archPt, arches } = c, { panel, band, gap, letters } = panels(S), UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1], both = [-1, 1]; thrifty(S);
    Object.assign(M.paint, { metalness: 0.45, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.16 }); Object.assign(M.roof, { metalness: 0.05, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 });
    // ------------------------------------------------------------------ the surfaces
    const arcIn = (t, r) => r * (1 - sqrt(max(0, 1 - (1 - clamp(t)) ** 2))); // how far a rounded corner has drawn in, t from its start (0) to its end (1)
    const plan = (s) => arcIn((s - 0.15) / 0.3, 0.085) + 0.012 * (1 - smooth(0.3, 1.4, s)) + arcIn((TAIL - s) / 0.16, 0.06) + 0.012 * smooth(3.9, 4.8, s);
    // distance out from a wheel arch's edge, near enough
    const off = (s, y) => { let d = 9; for (const a of arches) { const p = abs(s - a.c) / a.W, q = max(0, y - v.r) / a.H, k = (p ** a.n + q ** a.n) ** (1 / a.n); d = min(d, (k - 1) * 0.51); } return d; };
    const AR = 0.137, flare = (s, y) => 0.06 * (1 - smooth(0.036, AR, off(s, y))); // the squared swelling over each wheel, and how far it reaches
    const flank = (y) => 0.955 - 0.03 * clamp((0.95 - y) / 0.45) ** 2 - 0.006 * smooth(0.95, 1.13, y) - 0.05 * clamp((y - 1.13) / (BELT - 1.13)) ** 2.2;
    const side = (s, y) => [flank(y) - plan(s) + flare(s, y) * (1 - smooth(1.0, 1.1, y)), y, zs(s)];
    const glX = (s, y) => flank(BELT) - 0.012 - plan(s) * 0.8 - 0.108 * max(0, (y - BELT) / (GUT - BELT)) ** 1.15, glass = (s, y) => [glX(s, max(y, BELT)), y, zs(s)];
    // the bonnet: nearly flat, a raised middle, its front edge rolled over
    const BX = 0.835, BF = 0.062, BB = 1.76, hood = (s) => 1.182 + 0.075 * smooth(0, 1.9, s) + 0.0075 * s;
    const lead = (x) => 0.1 * (abs(x) / 0.87) ** 5, edge = () => BX; // lead: the front edge runs back toward the corners, as the face does
    const bon = (x, q) => { const s = q + lead(x) * (1 - smooth(0.1, 0.7, q)), e = BX, k = abs(x); return [x, hood(s) - arcIn((q - BF) / 0.1, 0.062) - arcIn((e - k) / 0.06, 0.02) - 0.02 * (k / e) ** 3 + 0.02 * smooth(0.6, 0.55, k) * smooth(0.18, 0.3, q) - 0.012 * smooth(0.43, 0.39, k) * smooth(0.36, 0.44, s) * smooth(1.6, 1.52, s), zs(s)]; };
    // a front wing: up the side, over a rolled shoulder, in to the bonnet
    const WR = 0.075, arc = WR * PI / 2, v0 = 1.1, wing = (s, t) => { const y1 = hood(s) - 0.03 - WR - arcIn((s - 0.155) / 0.12, 0.05), lift = (y1 - v0) * smooth(1.066, v0, t); if (t < v0) { const p = side(s, t); return [p[0], t + lift, p[2]]; } const a = min((t - v0) / WR, PI / 2), x = side(s, v0)[0]; return [x - WR + WR * cos(a) - max(0, t - v0 - arc), y1 + WR * sin(a), zs(s)]; };
    const face = (x, y) => [x, y, zs(FACE + 0.1 * (abs(x) / 0.87) ** 5 + 0.05 * max(0, y - 0.98))];
    const archCut = (i, d, keep) => seq(41, (k) => archPt(arches[i], (k / 40) * PI)).map(([s, y]) => { const u = [s - arches[i].c, y - v.r], n = hypot(...u); return [s + (u[0] / n) * d, y + (u[1] / n) * d]; }).filter(keep);
    const foot = (i, e, y, d) => arches[i].c + e * (arches[i].W * (1 - ((y - v.r) / arches[i].H) ** arches[i].n) ** (1 / arches[i].n) + d); // where the arch edge, d out, stands at height y
    const CL = 0.592; // top of the black cladding
    // ------------------------------------------------------------------ front wings
    const F0 = 0.155, D0 = 1.7, D1 = 2.8, D2 = 3.735, fine = (a, b, st) => seq(Math.round((b - a) / st) + 1, (i) => a + i * st);
    const wv = [...fine(0.6, 1.04, 0.05), 1.066, 1.075, 1.083, 1.091, ...seq(6, (i) => v0 + (arc * i) / 5)];
    const wx = (s) => v0 + arc + max(0.004, side(s, v0)[0] - WR - edge(s) - 0.004);
    panel(M.paint, [...seq(14, (i) => { const s = mix(D0 - 0.004, F0, i / 13); return [s, wx(s)]; }), [F0, 0.82], [foot(0, -1, 0.82, AR), 0.82], ...archCut(0, AR, ([s, y]) => (s < 0.85 ? s > F0 + 0.004 && y > 0.84 : y > CL + 0.02)), [foot(0, 1, CL, AR), CL], [D0 - 0.004, CL]], wing, { gu: [0.17, 0.19, 0.21, 0.24, 0.28, 0.33, ...fine(0.4, 1.6, 0.1)], gv: wv, out: [1, 0.5, 0], r: 0.003 });
    // ------------------------------------------------------------------ doors, rear quarter
    const gv = [...fine(0.64, 1.12, 0.05), 1.15, 1.18, 1.205, 1.225, 1.245], top = BELT - 0.004;
    panel(M.paint, fillet([[D0, CL], [D1 - 0.003, CL], [D1 - 0.003, top], [D0, top]], 0.018, 4), side, { gu: [1.75, 1.8, 2.2], gv, r: 0.004 });
    const RD = [[foot(1, -1, CL, AR + 0.004), CL], ...archCut(1, AR + 0.004, ([s, y]) => s < D2 - 0.003 && y > CL + 0.02)]; // the back door is cut round the arch
    panel(M.paint, fillet([[D1 + 0.003, CL, 0.018], ...RD, [D2, RD.at(-1)[1] + 0.002], [D2, top, 0.012], [D1 + 0.003, top, 0.018]], 0, 4), side, { gu: [3.2, 3.4, 3.6], gv, r: 0.004 });
    const Q1 = TAIL - 0.012, RQ = archCut(1, AR - 0.004, ([s, y]) => s > D2 + 0.006 && y > 0.79);
    panel(M.paint, [[D2 + 0.006, RQ[0][1] - 0.002], ...RQ.filter(([, y]) => y > 0.82), [foot(1, 1, 0.78, AR - 0.004), 0.78], [Q1, 0.78], [Q1, top], [D2 + 0.006, top]], side, { gu: [...fine(3.9, 4.6, 0.1), 4.64, 4.68, 4.71, 4.74, 4.765, 4.78], gv, r: 0.003 });
    // the swelling over each wheel, drawn round the arch so that it runs true with it, laid over the edge of the panel beside it
    for (const i of [0, 1]) {
      const a = arches[i], ds = [-0.004, 0.01, 0.025, 0.037, 0.047, 0.057, 0.067, 0.077, 0.087, 0.097, 0.107, 0.117, 0.128, AR + 0.0015], rows = [];
      for (let k = 0; k <= 72; k++) { const [s, y] = archPt(a, (k / 72) * PI), u = [s - a.c, y - v.r], n = hypot(...u) || 1, low = (s < a.c) === !i ? 0.815 : CL; if (y < low) continue; rows.push(ds.map((d) => { const ss = clamp(s + (u[0] / n) * d, F0 + 0.001, 9), yy = max(low, y + (u[1] / n) * d), q = side(ss, yy); return [q[0] + 0.0012 * (d < AR ? 1 : -1), q[1], q[2]]; })); }
      // its two feet, cut level
      for (const e of [0, 1]) { const low = (e === 0) === !i ? 0.815 : CL, row = ds.map((d) => { const q = side(clamp(foot(i, e ? 1 : -1, low, d), F0 + 0.001, 9), low); return [q[0] + 0.0012 * (d < AR ? 1 : -1), q[1], q[2]]; }); e ? rows.push(row) : rows.unshift(row); }
      S.sheet(M.paint, rows, { two: true, from: [0.4, v.r + 0.2, zs(a.c)] });
    }
    for (const p of [[[D0 - 0.002, CL], [D0 - 0.002, 1.25]], [[D1, CL], [D1, top]], [[D2 + 0.003, 1.11], [D2 + 0.003, top]], [...RD, [D2, 1.11]].filter((_, i) => i % 3 === 0)]) gap(M.black, p, side, { w: 0.04, deep: 0.014 });
    // the lip of each arch and the cladding along the sill, in black
    for (const i of [0, 1]) {
      const prof = [[-0.018, -0.05], [-0.018, 0.0], [-0.012, 0.011], [0.0, 0.014], [0.03, 0.013], [0.038, 0.008], [0.04, -0.004]], rows = [];
      for (let k = 0; k <= 48; k++) { const phi = mix(0.02, 0.98, k / 48) * PI, [s, y] = archPt(arches[i], phi), p0 = archPt(arches[i], phi - 1e-3), p1 = archPt(arches[i], phi + 1e-3); let ns = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const l = hypot(ns, ny); ns /= l; ny /= l; if (ns * (s - arches[i].c) + ny * (y - v.r) < 0) (ns = -ns), (ny = -ny); if (y < 0.5) continue; rows.push(prof.map(([u, w]) => [side(s + ns * max(u, 0.004), y + ny * max(u, 0.004))[0] + w, y + ny * u, zs(s + ns * u)])); }
      S.sheet(M.trim, rows, { two: true, from: [0.5, v.r, zs(arches[i].c)] });
    }
    const sill = (s, y) => { const p = side(s, y); return [p[0] + 0.01, y, p[2]]; };
    panel(M.trim, [[1.395, 0.49], [3.325, 0.49], [3.325, CL - 0.005], [1.395, CL - 0.005]], sill, { gu: [1.45, 1.5, 1.55, 3.18, 3.23, 3.28], gv: 0.05, th: 0.06, r: 0.008 });
    // handles in their recesses, side vents with the name, the charge of small things on the flanks
    for (const s of [2.63, 3.565]) { const y = 1.145, o = rect(s, y, 0.19, 0.044, 0.02, 5); panel(M.black, grow(o, 0.004), side, { lift: 0.001, th: 0.002, r: 0.0005, gu: 9, gv: 9 }); panel(M.paint, rect(s - 0.012, y, 0.15, 0.026, 0.012, 4), side, { lift: 0.02, th: 0.018, r: 0.006, gu: 9, gv: 9 }); }
    { const o = rect(1.592, 1.02, 0.15, 0.115, 0.016, 4); panel(M.gloss, o, side, { lift: 0.006, th: 0.01, r: 0.003, holes: [rect(1.592, 1.034, 0.12, 0.058, 0.008, 3)], gu: 9, gv: 9 }); for (let i = 0; i < 4; i++) S.box(M.black, side(1.59, 1.03)[0] + 0.002, 1.012 + i * 0.0145, zs(1.592), 0.006, 0.006, 0.12, { two: true }); for (const sx of both) { const p = side(1.592, 0.983); letters(M.silver, "OCTA", [sx * (p[0] + 0.007), 0.982, p[2]], { size: 0.018, depth: 0.0012, gapX: 0.006, right: [0, 0, -sx] }); } }
    panel(M.amber, rect(0.255, 0.985, 0.075, 0.02, 0.006, 3), side, { lift: 0.004, th: 0.006, r: 0.002, gu: 0.02, gv: 9 });
    // ------------------------------------------------------------------ the glasshouse: one black band, its panes nearly flush, the painted square between them
    const gl = (y) => WS0 + 0.075 + (WS1 - WS0) * ((y - SCR0) / (SCR1 - SCR0)), G0 = BELT + 0.006, G1 = GUT - 0.012, y0 = 1.302, y1 = 1.845;
    const w1 = fillet([[gl(y0) + 0.04, y0], [2.752, y0], [2.752, y1], [gl(y1) + 0.045, y1]], 0.022, 4), w2 = fillet([[2.852, y0], [3.62, y0], [3.62, y1], [2.852, y1]], 0.022, 4), w3 = fillet([[4.2, y0], [4.7, y0], [4.68, y1], [4.2, y1]], 0.022, 4), sq = fillet([[3.69, G0 + 0.006], [4.14, G0 + 0.006], [4.14, G1 - 0.01], [3.69, G1 - 0.01]], 0.012, 3);
    const ov = { gu: [2.4, 3.2, 4.0, 4.6, 4.66, 4.7, 4.74, 4.77], gv: 0.16 };
    panel(M.gloss, [[gl(G0) - 0.03, G0], [Q1, G0], [Q1, G1], [gl(G1) - 0.03, G1]], glass, { ...ov, holes: [w1, w2, w3], th: 0.02, back: M.cabin });
    for (const [w, m] of [[w1, M.glass], [w2, M.privacy], [w3, M.privacy]]) { panel(m, w, glass, { ...ov, th: 0, r: 0, lift: -0.004 }); band(M.seal, w, glass, 0.007, 0.002, { ...ov, lift: 0.0015, r: 0.001 }); }
    panel(M.paint, sq, glass, { ...ov, lift: 0.014, th: 0.014, r: 0.005 });
    gap(M.black, [[D1, G0], [D1, G1]], glass, { w: 0.007, deep: -0.0015 }); gap(M.black, [[3.655, G0], [3.655, G1]], glass, { w: 0.007, deep: -0.0015 });
    // the diamond in its ring on the square
    for (const sx of both) { const p = glass(3.915, 1.575), x = p[0] + 0.0155, tilt = -0.19 * sx, ctr = [sx * x, 1.575, p[2]]; const lay = (g, d) => g.rotateY((sx * PI) / 2).rotateZ(-tilt).translate(ctr[0] + sx * d, ctr[1], ctr[2]); S.put(M.silver, lay(new T.CylinderGeometry(0.046, 0.048, 0.006, 36).rotateX(PI / 2), 0)); S.put(M.gloss, lay(new T.CylinderGeometry(0.028, 0.028, 0.006, 4).rotateX(PI / 2), 0.0025)); }
    // the belt seal
    panel(M.seal, [[gl(G0) - 0.03, BELT - 0.003], [Q1, BELT - 0.003], [Q1, BELT + 0.011], [gl(G0) - 0.03, BELT + 0.011]], (s, y) => [mix(side(s, BELT)[0] - 0.002, glX(s, BELT) + 0.004, (y - BELT + 0.003) / 0.014), y, zs(s)], { ...ov, th: 0.004, r: 0.001, out: [1, 1, 0] });
    // ------------------------------------------------------------------ the windscreen, its black surround, the cowl and wipers
    const scrS = (y, x) => WS0 + 0.045 + (WS1 - WS0) * ((y - SCR0) / (SCR1 - SCR0)) - 0.06 * (1 - (x / 0.85) ** 2), scr = (x, y) => [x, y, zs(scrS(y, x))], fx = (y) => glX(2.2, y) - 0.004;
    const fr = [[-fx(SCR0), SCR0 - 0.01], [fx(SCR0), SCR0 - 0.01], [fx(SCR1), SCR1], [-fx(SCR1), SCR1]], pane = fillet([[-fx(SCR0) + 0.075, SCR0 + 0.045], [fx(SCR0) - 0.075, SCR0 + 0.045], [fx(SCR1) - 0.07, SCR1 - 0.045], [-fx(SCR1) + 0.07, SCR1 - 0.045]], 0.035, 5), so = { two: false, out: FW, gu: 0.12, gv: 0.3 };
    panel(M.gloss, fillet(fr, 0.01, 2), scr, { ...so, holes: [pane], th: 0.045, r: 0.008, back: M.cabin }); panel(M.glass, pane, scr, { ...so, th: 0, r: 0, lift: -0.002 }); band(M.seal, pane, scr, 0.005, 0.002, { ...so, lift: 0.001, r: 0.001 });
    panel(M.gloss, [[scrS(G0, 0.85) - 0.0, G0 - 0.004], [gl(G0) - 0.024, G0 - 0.004], [gl(G1) - 0.024, G1], [scrS(G1, 0.78), G1]], glass, { gu: 9, gv: 0.16, r: 0.002, lift: 0.0005 });
    panel(M.trim, [[-0.84, BB - 0.03], [0.84, BB - 0.03], [0.86, 1.91], [-0.86, 1.91]], (x, s) => [x, 1.246, zs(s)], { two: false, out: UP, th: 0.01 }); for (let i = 0; i < 26; i++) S.box(M.black, mix(-0.66, 0.66, i / 25), 1.247, zs(1.775), 0.02, 0.003, 0.036);
    for (const sx of both) S.box(M.paint, sx * 0.862, 1.225, zs(1.74), 0.06, 0.07, 0.1, { b: 0.02 });
    for (const [x, tx] of [[-0.12, -0.66], [0.56, 0.02]]) { const n = (xx, y, o) => { const p = scr(xx, y); return [p[0], p[1], p[2] - o]; }; S.disc(M.black, x, 1.262, zs(1.775), 0.018, 0.03, { axis: "y", n: 12 }); S.rod(M.black, [x, 1.275, zs(1.77)], n(tx + 0.1, SCR0 + 0.17, 0.022), 0.007, { n: 6 }); S.bar(M.black, n(tx - 0.14, SCR0 + 0.075, 0.012), n(tx + 0.36, SCR0 + 0.285, 0.012), 0.01, 0.018, { bev: 0 }); }
    // ------------------------------------------------------------------ the bonnet
    const bx = [0.1, 0.36, 0.39, 0.41, 0.43, 0.46, 0.55, 0.567, 0.583, 0.6, 0.7, 0.76, 0.78, 0.8, 0.815, 0.828], bs = [...seq(8, (i) => BF + 0.003 + i * 0.012), 0.18, 0.21, 0.24, 0.27, 0.3, 0.36, 0.38, 0.4, 0.42, 0.44, 0.7, 1.0, 1.3, 1.52, 1.54, 1.56, 1.58, 1.6, 1.7];
    const eo = [[BX, BB], [BX, 1.1], [BX, 0.5], [BX, BF]]; panel(M.paint, rect(0, (BB + BF) / 2, 2 * BX, BB - BF, 0.012, 3), bon, { two: false, out: UP, gu: [...bx.map((x) => -x).reverse(), 0, ...bx], gv: bs, th: 0.03, r: 0.003 });
    gap(M.black, eo.map(([x, s]) => [x + 0.002, s]), (x, s) => { const p = bon(min(x, edge(s) - 0.001), s); return [x, p[1], p[2]]; }, { w: 0.04, deep: 0.022, out: UP });
    // the front lip below the bonnet's roll, the name along it
    const lipTop = bon(0, BF)[1]; panel(M.paint, fillet([[-0.862, 1.088], [0.862, 1.088], [0.862, lipTop + 0.004], [-0.862, lipTop + 0.004]], 0.004, 2), (x, y) => { const p = face(x, y); return [x, y - 0.02 * (abs(x) / BX) ** 3, p[2] - 0.004 * clamp((lipTop - y) / 0.03)]; }, { two: false, out: FW, gu: 0.08, gv: 0.015, r: 0.004, th: 0.04 });
    letters(M.gloss, "DEFENDER", [0, 1.113, face(0, 1.11)[2] - 0.004], { size: 0.034, depth: 0.004, gapX: 0.03, right: [-1, 0, 0] });
    // black inserts in the bonnet's hollows, washer jets
    for (const sx of both) panel(M.trim, rect(sx * 0.68, 1.0, 0.1, 0.62, 0.014, 3), bon, { two: false, out: UP, lift: 0.004, th: 0.006, r: 0.0015, gu: 0.05, gv: 0.2 }); for (const sx of both) for (let i = 0; i < 20; i++) for (let j = 0; j < 3; j++) { const s = 0.72 + i * 0.0296, x = sx * (0.65 + j * 0.03), p = bon(x, s); S.box(M.trim, x, p[1] + 0.005, p[2], 0.005, 0.003, 0.021, { ry: (i + j) % 2 ? 0.7 : -0.7 }); }
    // ------------------------------------------------------------------ the face
    const fo = { out: FW, gu: 0.08, gv: 0.1 }, mid = { ...fo, two: false }, at = (x, y, d = 0) => { const p = face(x, y); return [x, y, p[2] - d]; };
    S.box(M.black, 0, 0.88, zs(0.24), 1.5, 0.5, 0.08); S.box(M.black, 0.79, 0.95, zs(0.225), 0.13, 0.34, 0.06, { two: true });
    // lamps: a round light under the edge of the bonnet, two small squares beside it, all in one dark unit
    const unit = fillet([[0.545, 0.928], [0.855, 0.928], [0.862, 1.078], [0.775, 1.094], [0.545, 1.094]], 0.022, 5), LX = 0.752, LY = 1.011;
    panel(M.gloss, unit, face, { ...fo, holes: [circle(LX, LY, 0.064, 30), rect(0.612, 1.05, 0.052, 0.046, 0.009, 3), rect(0.6125, 0.985, 0.0525, 0.046, 0.009, 3)], lift: -0.012, th: 0.04, r: 0.003 });
    { const z = at(LX, LY)[2] + 0.012; S.ring(M.day, LX, LY, z - 0.002, 0.0575, 0.0055, { n: 34, k: 6, two: true }); S.lathe(M.bowl, [[0.05, z + 0.004], [0.04, z + 0.03], [0.018, z + 0.045], [0, z + 0.047]], { axis: "z", n: 28, x: LX, y: LY, two: true, face: "in" }); S.disc(M.black, LX, LY, z + 0.02, 0.0655, 0.03, { n: 30, two: true, r2: 0.0655 }); S.ball(M.bowl, LX, LY, z + 0.006, 0.034, { sz: 0.55, two: true, n: 18 }); S.ball(M.lens, LX, LY, z + 0.004, 0.063, { sz: 0.3, two: true, n: 22 });
      for (const y of [1.05, 0.985]) { const zz = at(0.612, y)[2] + 0.018; S.box(M.bowl, 0.612, y, zz + 0.01, 0.052, 0.046, 0.02, { two: true }); S.box(M.day, 0.612, y, zz, 0.03, 0.026, 0.012, { two: true }); S.box(M.lens, 0.612, y, zz - 0.012, 0.05, 0.044, 0.004, { two: true }); } }
    // the slim upper grille between them, a painted bar floating in it, the oval badge
    const slot = fillet([[-0.528, 0.945], [0.528, 0.945], [0.528, 1.08], [-0.528, 1.08]], 0.02, 4); panel(M.trim, slot, face, { ...mid, holes: [fillet([[-0.505, 0.962], [0.505, 0.962], [0.505, 1.064], [-0.505, 1.064]], 0.012, 3)], lift: -0.006, th: 0.014, r: 0.003 });
    mesh(-0.505, 0.505, 0.958, 1.068, 36, 5, 0.03); panel(M.paint, rect(0, 1.013, 0.99, 0.046, 0.008, 3), face, { ...mid, lift: -0.002, th: 0.02, r: 0.004 }); badge(0.36, 1.013, 0.004);
    function mesh(x0, x1, ya, yb, nx, ny, d) { for (let i = 0; i <= nx; i++) { const x = mix(x0, x1, i / nx), p = at(x, 0); S.box(M.trim, x, (ya + yb) / 2, at(x, (ya + yb) / 2)[2] + d, 0.0055, yb - ya, 0.008); } for (let i = 0; i <= ny; i++) { const y = mix(ya, yb, i / ny), n = 8; for (let k = 0; k < n; k++) { const xa = mix(x0, x1, k / n), xb = mix(x0, x1, (k + 1) / n), a = at(xa, y), b = at(xb, y); S.bar(M.trim, [xa, y, a[2] + d], [xb, y, b[2] + d], 0.0055, 0.008, { bev: 0, up: UP }); } } }
    function badge(x, y, d) { const z = at(x, y)[2] - d; S.put(M.silver, new T.CylinderGeometry(1, 1, 0.006, 30).rotateX(PI / 2).scale(0.043, 0.0215, 1), x, y, z); S.put(M.badge, new T.CylinderGeometry(1, 1, 0.008, 30).rotateX(PI / 2).scale(0.039, 0.018, 1), x, y, z); letters(M.silver, "LAND", [x, y + 0.004, z - 0.004], { size: 0.0085, depth: 0.001, gapX: 0.0015, right: [-1, 0, 0] }); letters(M.silver, "ROVER", [x, y - 0.006, z - 0.004], { size: 0.0085, depth: 0.001, gapX: 0.0015, right: [-1, 0, 0] }); }
    // the painted bumper: a band across under the lamps, and the corners down each side of the big intake
    const nose = [[-0.87, 0.825], [-0.71, 0.825], [-0.655, 0.862], [0.655, 0.862], [0.71, 0.825], [0.87, 0.825], [0.87, 0.936], [-0.87, 0.936]];
    panel(M.paint, fillet(nose, 0.012, 3), face, { ...mid, gu: 0.05, gv: 0.04, lift: 0.004, th: 0.05, r: 0.008, rs: 3 });
    // the lower face in black: the wide intake with its bars, corner ducts, fog lamps
    const low = (x, y) => { const p = face(x, y); return [x, y, p[2] - 0.006 * smooth(0.8, 0.72, y) + 0.05 * clamp((0.68 - y) / 0.12) ** 2]; };
    const intake = fillet([[-0.6, 0.7], [0.6, 0.7], [0.64, 0.845], [-0.64, 0.845]], 0.02, 4), duct = [[0.7, 0.7], [0.8, 0.7], [0.82, 0.8], [0.7, 0.8]];
    panel(M.trim, fillet([[-0.8, v.hApp + 0.012], [0.8, v.hApp + 0.012], [0.87, 0.66], [0.87, 0.818], [0.7, 0.818], [0.66, 0.874], [-0.66, 0.874], [-0.7, 0.818], [-0.87, 0.818], [-0.87, 0.66]], 0.01, 3), low, { ...mid, holes: [intake, fillet(duct, 0.012, 3), fillet(duct.map(([x, y]) => [-x, y]), 0.012, 3)], gu: 0.05, gv: 0.04, th: 0.05, r: 0.006 });
    mesh(-0.63, 0.63, 0.7, 0.845, 44, 6, 0.04); for (const y of [0.745, 0.8]) for (let k = 0; k < 10; k++) { const a = at(mix(-0.62, 0.62, k / 10), y), b = at(mix(-0.62, 0.62, (k + 1) / 10), y); S.bar(M.black, [a[0], y, a[2] + 0.018], [b[0], y, b[2] + 0.018], 0.014, 0.03, { bev: 0, up: UP }); }
    for (const sx of both) for (let i = 0; i < 4; i++) S.box(M.black, sx * 0.755, 0.718 + i * 0.022, at(0.755, 0.75)[2] + 0.02, 0.11, 0.007, 0.03, { ry: -sx * 0.3 });
    // the front corners behind the bumper, down to the arch
    panel(M.trim, [[F0, v.hApp + 0.05], [0.345, v.hApp + 0.02], [0.345, 0.812], [F0, 0.812]], side, { gu: [0.17, 0.19, 0.21, 0.24, 0.28, 0.32], gv: 0.08, r: 0.003 });
    // the alloy bash plate, and the two forged eyes beside it; the plate
    S.sheet(M.skid, seq(6, (i) => { const t = i / 5; return seq(9, (j) => { const x = mix(-0.4, 0.4, j / 8), p = low(x, 0.68); return [x * (1 - 0.1 * t), 0.682 - 0.07 * t - 0.022 * t * t, p[2] - 0.012 + 0.13 * t * t]; }); }), { from: [0, 1, 0] });
    S.box(M.skid, 0, v.hApp + 0.006, zs(0.13), 0.7, 0.012, 0.2); for (const x of [-0.28, -0.14, 0, 0.14, 0.28]) S.box(M.black, x, 0.655, at(x, 0.655)[2] - 0.011, 0.07, 0.013, 0.012, { b: 0.004 });
    for (const sx of both) { const z = at(0.5, 0.65)[2]; S.box(M.black, sx * 0.5, 0.648, z + 0.01, 0.1, 0.075, 0.05, { b: 0.01 }); S.ring(M.bronze, sx * 0.5, 0.646, z - 0.016, 0.029, 0.009, { axis: "x", n: 22 }); }
    const num = (m, dir, x, y, z) => { S.box(m, x, y, z, 0.42, 0.092, 0.006); letters(M.black, "D110 V8", [x, y, z + dir * 0.003], { size: 0.057, depth: 0.0015, gapX: 0.004, right: [dir, 0, 0] }); }; num(M.plate, -1, 0, 0.772, at(0, 0.77)[2] - 0.004);
    // ------------------------------------------------------------------ the roof: a black lid with rounded shoulders, alpine lights let into them
    const XG = glX(3, GUT) + 0.004, R0 = WS1 - 0.005, R1 = TAIL - 0.02, half = new T.CatmullRomCurve3([[XG, GUT - 0.012], [XG - 0.006, GUT + 0.02], [XG - 0.03, GUT + 0.052], [XG - 0.075, GUT + 0.071], [XG - 0.2, GUT + 0.082], [XG - 0.45, GUT + 0.09], [0, GUT + 0.093]].map((p) => new T.Vector3(...p, 0)), false, "centripetal"), LEN = half.getLength(), memo = new Map(), along = (t) => { const k = t.toFixed(5); if (!memo.has(k)) memo.set(k, half.getPointAt(clamp(t / LEN))); return memo.get(k); };
    const roof = (s, t) => { const p = along(clamp(t, 0, LEN)), e = arcIn(min(s - R0, R1 - s) / 0.09, 0.055) * smooth(0, 0.09, t), bow = 0.06 * (1 - (p.x / XG) ** 2) * smooth(0.6, 0, s - R0); return [p.x - 0.8 * (plan(s) - plan(3)) * (1 - smooth(0.1, 0.3, t)), p.y - e, zs(s - bow)]; };
    const alp = rect(4.1, 0.083, 0.7, 0.07, 0.02, 5), pan = fillet([[2.42, 0.31], [3.5, 0.31], [3.5, LEN + 0.01], [2.42, LEN + 0.01]], 0.0), re = [0.004, 0.012, 0.024, 0.04, 0.06, 0.09];
    panel(M.roof, [[R0, 0], [R1, 0], [R1, LEN], [R0, LEN]], roof, { out: [0.5, 1, 0], holes: [alp], gu: [...re.map((e) => R0 + e), 2.4, 2.7, 3.2, 3.7, 4.2, 4.6, ...re.map((e) => R1 - e).reverse()], gv: [0.015, 0.03, 0.045, 0.06, 0.075, 0.09, 0.105, 0.125, 0.16, 0.25, 0.45], r: 0.0005, th: 0.004 });
    panel(M.privacy, alp, roof, { out: [1, 1, 0], th: 0, r: 0, lift: -0.002, gv: 0.02 }); band(M.seal, alp, roof, 0.006, 0.003, { out: [1, 1, 0], lift: 0.002, gu: 0.2, gv: 0.02 });
    panel(M.gloss, fillet([[-0.56, 2.42], [0.56, 2.42], [0.56, 3.46], [-0.56, 3.46]], 0.05, 5), (x, s) => [x, GUT + 0.094 - 0.012 * (x / 0.6) ** 2, zs(s)], { two: false, out: UP, th: 0.012, r: 0.003, gu: 0.14, gv: 9 });
    S.sheet(M.cabin, seq(7, (i) => { const s = mix(R0 + 0.05, R1 - 0.03, i / 6); return both.flatMap((sx) => { const row = [0.02, 0.06, 0.1, 0.2, 0.5, LEN].map((t) => { const p = along(t); return [sx * (p.x - 0.03), p.y - 0.035, zs(s)]; }); return sx < 0 ? row : row.reverse(); }); }), { inside: true, from: [0, 1.5, 0.3] });
    for (const s of [R0 + 0.003, R1 - 0.003]) { const p = seq(12, (i) => { const q = roof(s, LEN * (i / 11) ** 1.6); return [q[0], q[1], q[2]]; }), ring = [...p, ...p.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])]; S.sheet(M.roof, [ring, ring.map(([x, y, z]) => [x * 0.99, GUT - 0.03, z])], { from: [0, 1.9, zs(3.4)] }); }
    // the platform rack: a shallow frame of black extrusions on feet
    const ry = 2.05, rx = 0.68, r0 = 2.42, r1 = 4.6; for (const sx of both) { S.box(M.black, sx * rx, ry, zs((r0 + r1) / 2), 0.034, 0.05, r1 - r0, { b: 0.008 }); S.box(M.trim, sx * (rx + 0.018), ry, zs((r0 + r1) / 2), 0.003, 0.012, r1 - r0 - 0.06); for (const s of [2.62, 3.25, 3.88, 4.42]) { S.box(M.trim, sx * (rx - 0.002), ry - 0.055, zs(s), 0.036, 0.07, 0.11, { b: 0.01 }); S.disc(M.steel, sx * (rx + 0.018), ry - 0.05, zs(s), 0.009, 0.006, { axis: "x", n: 6 }); } }
    for (const s of [r0, r1]) S.box(M.black, 0, ry, zs(s), 2 * rx + 0.03, 0.05, 0.034, { b: 0.008 }); for (let i = 0; i < 15; i++) S.box(M.black, 0, ry + 0.012, zs(mix(r0 + 0.12, r1 - 0.12, i / 14)), 2 * rx, 0.02, 0.05, { b: 0.004 });
    // ------------------------------------------------------------------ the tail
    const back = (x, y) => [x, y, zs(TAIL - 0.035 * (abs(x) / 0.9) ** 4)], bo = { out: BK, gu: 0.055, gv: 0.06 }, bm = { ...bo, two: false }, DX = 0.668, zr = zs(TAIL), ex = (y) => side(Q1, y)[0] - 0.003, gx = (y) => glX(Q1, y) - 0.003;
    // the corners with their square lamps, painted below the waist and black above
    const lampsAt = [[1.2, 0.058, M.amber], [1.103, 0.086, M.tail], [0.994, 0.086, M.tail], [0.897, 0.058, M.bowl]], LXR = 0.792, holes = lampsAt.map(([y, w]) => rect(LXR, y, w + 0.014, w + 0.014, 0.014, 3));
    panel(M.paint, [[DX + 0.006, 0.78], [ex(0.8), 0.78], ...[0.95, 1.1, 1.16, 1.2, 1.24, top].map((y) => [ex(y), y]), [DX + 0.006, top]], back, { ...bo, holes, r: 0.004, th: 0.03 });
    panel(M.gloss, [[DX + 0.006, G0], [gx(G0), G0], [gx(1.55), 1.55], [gx(G1), G1], [DX + 0.006, G1]], back, { ...bo, r: 0.004, back: M.cabin });
    for (const [y, w, m] of lampsAt) { const z = back(LXR, y)[2]; S.box(M.black, LXR, y, z - 0.014, w + 0.02, w + 0.02, 0.02, { two: true }); S.box(M.ruby, LXR, y, z - 0.002, w + 0.004, w + 0.004, 0.014, { b: 0.005, two: true }); S.box(m, LXR, y, z + 0.004, w * 0.72, w * 0.72, 0.006, { two: true }); S.box(M.lens, LXR, y, z + 0.008, w + 0.006, w + 0.006, 0.006, { two: true }); }
    // the door: painted below, a black band round the window above, hinges on the right
    panel(M.paint, fillet([[-DX, 0.792], [DX, 0.792], [DX, top], [-DX, top]], 0.014, 3), back, { ...bm, r: 0.005, th: 0.03, lift: 0.003, gu: 0.1, gv: 0.08 }); const rw = fillet([[-0.555, 1.335], [0.555, 1.335], [0.535, 1.8], [-0.535, 1.8]], 0.03, 4);
    panel(M.gloss, fillet([[-DX, G0], [DX, G0], [DX, G1], [-DX, G1]], 0.012, 3), back, { ...bm, holes: [rw], r: 0.005, th: 0.03, lift: 0.003, back: M.cabin }); panel(M.privacy, rw, back, { ...bm, th: 0, r: 0 }); band(M.seal, rw, back, 0.007, 0.002, { ...bm, lift: 0.004, r: 0.001 }); S.box(M.seal, 0, BELT + 0.003, zr - 0.006, 1.7, 0.014, 0.012);
    for (const x of [DX + 0.003, -DX - 0.003]) gap(M.black, [[x, 0.79], [x, G1]], back, { ...bm, w: 0.035, gu: undefined }); for (const y of [0.92, 1.19]) S.box(M.paint, DX + 0.004, y, zr + 0.002, 0.075, 0.05, 0.024, { b: 0.008 });
    S.box(M.black, -0.59, 1.06, zr + 0.004, 0.056, 0.17, 0.014, { b: 0.005 }); S.box(M.trim, -0.588, 1.06, zr + 0.022, 0.026, 0.14, 0.022, { b: 0.008 });
    letters(M.gloss, "DEFENDER", [-0.5, 0.835, zr + 0.002], { size: 0.03, depth: 0.004, gapX: 0.007 }); letters(M.gloss, "110", [0.555, 0.835, zr + 0.002], { size: 0.034, depth: 0.004, gapX: 0.004 });
    S.box(M.black, 0, GUT + 0.012, zr - 0.004, 0.42, 0.024, 0.03, { b: 0.006 }); S.box(M.tail, 0, GUT + 0.012, zr + 0.012, 0.38, 0.012, 0.004);
    S.disc(M.black, 0, 1.765, zr + 0.016, 0.02, 0.03, { n: 14 }); S.bar(M.black, [0.0, 1.765, zr + 0.032], [-0.42, 1.735, zr + 0.022], 0.012, 0.02, { bev: 0 });
    // the spare on the door, body lamps and the camera above it
    const SX = 0.0, SY = 1.211; S.spare(wheels(M), [SX, SY, zr + 0.17]); S.disc(M.black, SX, SY, zr + 0.055, 0.16, 0.1, { n: 26 }); S.box(M.black, SX, SY, zr + 0.02, 0.44, 0.34, 0.036, { b: 0.012 });
    // the lower rear: a black bumper wrapped round the corners, four exhausts, reflectors, plate, bronze eyes, the alloy skid between
    const RY0 = 0.52, RY1 = 0.782, rb = seq(17, (i) => mix(-1, 1, i / 16)), out = (x, y) => [x * (0.955 - 0.012 * clamp((y - 0.7) / 0.1)), y, zs(TAIL + 0.05 - 0.2 * abs(x) ** 7 - 0.12 * clamp((0.64 - y) / 0.13) ** 2)];
    panel(M.trim, [[-1, 0.6], [-0.82, RY0], [0.82, RY0], [1, 0.6], [1, RY1], [-1, RY1]], out, { two: false, out: BK, gu: [-0.97, -0.94, -0.9, -0.85, -0.8, -0.7, -0.5, 0.5, 0.7, 0.8, 0.85, 0.9, 0.94, 0.97], gv: [0.55, 0.58, 0.61, 0.64], holes: [rect(-0.655, 0.612, 0.27, 0.105, 0.03, 4), rect(0.655, 0.612, 0.27, 0.105, 0.03, 4)], th: 0.08, r: 0.008 });
    panel(M.trim, [[4.37, 0.63], [4.665, 0.6], [4.665, RY1], [4.37, RY1]], side, { gu: 0.08, gv: 0.08, r: 0.004, lift: 0.004 }); S.box(M.trim, 0, RY1 + 0.002, zs(TAIL + 0.012), 1.72, 0.01, 0.06);
    for (const sx of both) { S.box(M.black, sx * 0.655, 0.612, zr - 0.05, 0.28, 0.12, 0.05); for (const o of [-0.055, 0.055]) { const x = sx * 0.655 + o; S.lathe(M.steel, [[0.03, zr - 0.05], [0.041, zr - 0.05], [0.043, zr + 0.036], [0.041, zr + 0.041], [0.037, zr + 0.041], [0.035, zr + 0.03], [0.034, zr - 0.04]], { axis: "z", n: 26, x, y: 0.612 }); S.disc(M.black, x, 0.612, zr - 0.02, 0.034, 0.01, { n: 20 }); } S.box(M.ruby, sx * 0.72, 0.725, out(0.76, 0.725)[2] + 0.001, 0.15, 0.026, 0.01, { b: 0.003, ry: sx * 0.12 }); S.ring(M.bronze, sx * 0.4, 0.57, zr + 0.022, 0.028, 0.009, { axis: "x", n: 22 }); }
    S.box(M.skid, 0, 0.548, zr + 0.02, 0.62, 0.05, 0.02, { b: 0.006, rx: -0.5 }); num(M.plateR, 1, 0, 0.69, zr + 0.052);
    // ------------------------------------------------------------------ mirrors, inside, and what is dark behind the panels
    for (const sx of both) { const x = side(2.0, 1.25)[0]; S.box(M.gloss, sx * (x + 0.012), 1.285, zs(1.99), 0.1, 0.03, 0.07, { b: 0.01 }); S.box(M.gloss, sx * (x + 0.135), 1.375, zs(1.975), 0.215, 0.15, 0.085, { b: 0.036, seg: 4, ry: sx * 0.14 }); S.box(M.trim, sx * (x + 0.135), 1.307, zs(1.975), 0.19, 0.02, 0.075, { b: 0.008, ry: sx * 0.14 }); S.box(M.chrome, sx * (x + 0.132), 1.377, zs(1.975) + 0.0435, 0.18, 0.118, 0.004, { ry: sx * 0.14 }); S.box(M.amber, sx * (x + 0.215), 1.33, zs(1.975) - 0.034, 0.05, 0.009, 0.02, { ry: sx * 0.14 }); }
    S.box(M.black, 0, 0.86, zs(0.95), 1.3, 0.5, 1.3); S.box(M.black, 0, 0.86, zs(1.7), 1.7, 0.6, 0.1); { const p = [-0.07, 4.36]; S.box(M.black, p[0] * 0, GUT + 0.1, zs(4.7), 0.035, 0.05, 0.12, { b: 0.012 }); }
    c.drawCabin({ s0: 1.84, s1: TAIL - 0.04, rows: [[2.42, "pair"], [3.32, "bench"]], cargo: [4.12, TAIL - 0.05, 0.3] });
    for (const sx of both) S.box(M.cabin, sx * 0.8, 1.2, zs(4.2), 0.06, 0.14, 1.1);
    c.drawUnder({ exhaust: null, skid: M.skid });
    for (const sx of both) S.tube(M.steel, [[sx * 0.3, 0.52, zs(2.9)], [sx * 0.42, 0.55, zs(3.45)], [sx * 0.5, 0.68, zs(3.87)], [sx * 0.55, 0.62, zs(4.3)], [sx * 0.625, 0.6, zs(4.7)]], 0.032, { n: 10, seg: 24 });
  },
});
