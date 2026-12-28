// node tools/rig-hero/rigs/ineos-grenadier.mjs : builds client/games/rig-hero/models/ineos-grenadier.glb.
// Ineos Grenadier Station Wagon, drawn panel by panel (panels.mjs, parts.mjs): slab sides that lean in above one pressed
// line, flat wing tops with the bonnet standing between them, round lamps in a black face, the slotted utility rails on
// the doors, a contrast roof with its two safari windows, doors split 30/70 at the back with the spare on the wide one
// and the ladder on the narrow one. Overall sizes are Ineos's; the shapes between them are drawn by eye.
import { truck, curve, line, mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "../truck.mjs";
import { parts, grow, UP, FW, BK } from "../parts.mjs";
const { sin, cos, abs, sqrt, min, max, hypot } = Math;
const L = 4.7, a0 = 1.66, a1 = 1.9, b0 = 4.56, b1 = 4.6, BELT = 1.3, GUT = 1.9, TAIL = 4.62;
// the 17 inch steel wheel: eight rounded windows round a dished centre, six nuts, a plain black cap
const wheels = (M) => ({
  tw: 0.265, rimR: 0.55, tread: "at", rimMat: M.wheel, dish: 0.4, lip: 0.032,
  face: ({ put, lathe, xf, inR, h }) => {
    const n = 8, holes = seq(n, (i) => { const a = (i + 0.5) * 2 * PI / n, o = rect(0, 0, inR * 0.34, inR * 0.2, inR * 0.09, 4); return new T.Path(o.map(([x, y]) => new T.Vector2((inR * 0.76 + y) * cos(a) - x * sin(a), (inR * 0.76 + y) * sin(a) + x * cos(a)))); });
    const sh = new T.Shape(circle(0, 0, inR + 0.004, 56).map((p) => new T.Vector2(...p))); sh.holes = [...holes, new T.Path(circle(0, 0, inR * 0.585, 40).map((p) => new T.Vector2(...p)))];
    put(M.wheel, new T.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).rotateY(PI / 2), xf, 0, 0);
    const rise = (t) => h * 0.24 * (1 - smooth(0.44, 0.62, t)); lathe(M.wheel, seq(11, (i) => { const t = mix(0.3, 0.63, i / 10); return [inR * t, xf + 0.0105 + rise(t)]; }), { n: 44, face: "out" });
    const x = xf + rise(0) + 0.0105; lathe(M.trim, [[0, x + 0.034], [inR * 0.18, x + 0.033], [inR * 0.235, x + 0.026], [inR * 0.25, x + 0.004], [inR * 0.31, x]], { n: 30 }); lathe(M.steel, [[0, x + 0.0355], [inR * 0.085, x + 0.0355], [inR * 0.09, x + 0.033]], { n: 20 });
    for (let i = 0; i < 6; i++) put(M.nut, new T.CylinderGeometry(0.0105, 0.0135, 0.024, 6).rotateZ(-PI / 2).translate(x + 0.01, inR * 0.4, 0).rotateX(i * PI / 3));
  },
});
await truck("ineos-grenadier", {
  skin: false, spareOut: 0.26,
  mats: (mat, led) => ({ wheel: mat("Rim", 0x2a2c2f, 0.35, 0.42, { clearcoat: 0.3, clearcoatRoughness: 0.4 }), nut: mat("Nut", 0x83868a, 0.8, 0.35), skid: mat("Skid", 0xb9bcbf, 0.8, 0.35), seal: mat("Seal", 0x0f1011, 0, 0.75), plate: mat("Plate", 0xe9e9e2, 0, 0.5), silver: mat("Silver", 0xd0d3d5, 0.6, 0.35), hook: mat("Hook", 0xa81d18, 0.15, 0.45), halo: led("Halo", 0xeaf2ff, 1.5, 0xffffff) }),
  body: {
    s0: 0.12, s1: TAIL, plan: curve([[0.12, 0.875], [0.24, 0.908], [0.6, 0.915], [4.4, 0.915], [TAIL, 0.915]]),
    shoulder: line([[0.12, 1.19], [a0 - 0.02, 1.225], [a0 + 0.04, 1.3], [L, 1.3]]), top: line([[0.12, 1.2], [a0 - 0.02, 1.25], [a0 + 0.04, 1.3], [L, 1.3]]),
    rocker: 0.52, waist: 0.75, tuck: 0.015, tumble: 0.01, rs: 0.03, crownP: 6, lip: 0.09,
  },
  arch: { W: 0.5, H: 0.49, n: 3.2 },
  cab: () => ({ a0, a1, b0, b1, rail: 1.93, crown: 0.03, roofR: 0.06, tumble: 0.07, inset: 0.02, bow: 0.02, pillars: [] }),
  wheels,
  draw(c) {
    const { S, M, v, zs, arches } = c, P = parts(c), { panel, band, gap, rivets, letters, pane, archLine, flare } = P, both = [-1, 1];
    Object.assign(M.paint, { metalness: 0.12, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.14 }); Object.assign(M.roof, { metalness: 0, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    // ------------------------------------------------------------------ surfaces
    // the side: upright to the pressed line at 1.07, leaning in above it, the glass leaning a little more
    const plan = c.B.plan, off = (y) => (y < 0.72 ? 0.02 * ((0.72 - y) / 0.2) ** 2 : 0) + (y < 1.055 ? 0 : y < 1.085 ? 0.009 * smooth(1.055, 1.085, y) : y < BELT ? 0.009 + 0.026 * ((y - 1.085) / (BELT - 1.085)) ** 1.4 : 0.035 + 0.062 * (y - BELT) / (GUT - BELT));
    const X = (s, y) => plan(s) - off(y), side = (s, y) => [X(s, y), y, zs(s)], VS = [0.56, 0.64, 0.72, 0.85, 0.95, 1.05, 1.06, 1.07, 1.08, 1.09, 1.14, 1.2, 1.25, BELT - 0.001, BELT + 0.001, 1.45, 1.6, 1.75];
    const WT = (s) => 1.188 + 0.03 * clamp(s / 1.6), WR = 0.034, arc = WR * PI / 2, v0 = 1.1, XI = 0.606;
    const wing = (s, t) => { const h = WT(s) - WR - v0, y = t < v0 ? t + h * smooth(0.9, v0, t) : 0, x0 = X(s, WT(s) - WR); if (t < v0) return [X(s, y), y, zs(s)]; const a = (t - v0) / WR; if (a < PI / 2) return [x0 - WR + WR * cos(a), v0 + h + WR * sin(a), zs(s)]; return [x0 - WR - (t - v0 - arc), v0 + h + WR, zs(s)]; };
    const topIn = (s) => v0 + arc + X(s, WT(s) - WR) - WR - XI;
    const cut = (i, y0, y1, d = 0) => archLine(i, 0, 1, d, 40).filter(([s, y]) => y > (s < arches[i].c ? y0 : y1));
    // ------------------------------------------------------------------ front wings
    const W0 = 0.124, W1 = 1.598, SILL = 0.545;
    panel(M.paint, [[W0, 0.7], ...cut(0, 0.7, SILL), [W1, SILL], [W1, v0 + arc + 0.22], ...seq(8, (i) => { const s = mix(W1, W0, i / 7); return [s, topIn(s)]; })], wing, { out: [1, 0.5, 0], gu: [0.13, 0.145, 0.16, 0.18, 0.2, 0.24, 0.35, 0.6, 0.9, 1.2, 1.45], gv: [0.72, 0.85, 0.95, 1.0, 1.02, 1.04, 1.06, 1.08, ...seq(7, (i) => v0 + arc * i / 6)] });
    for (const sx of both) S.box(M.paint, sx * 0.86, 0.943, zs(0.145), 0.026, 0.482, 0.03); // the wing's front edge, turned in
    // the vent in the wing's flank, with the name plate on it
    panel(M.trim, rect(1.36, 1.03, 0.3, 0.085, 0.012, 3), side, { lift: 0.008, th: 0.01, r: 0.003 }); for (let i = 0; i < 4; i++) S.box(M.black, X(1.36, 1.03) + 0.009, 1.002 + i * 0.018, zs(1.41), 0.004, 0.008, 0.15, { two: true });
    // ------------------------------------------------------------------ doors
    const TOP = 1.875, A = (y) => a0 + (a1 - a0) * (y - BELT) / (1.93 - BELT), lean = (y) => A(y) + 0.082, D0 = 1.606, DM = 2.804, D1 = 3.735;
    const doorF = fillet([[D0, SILL, 0.012], [DM - 0.003, SILL, 0.02], [DM - 0.003, TOP, 0.02], [lean(TOP), TOP, 0.03], [lean(BELT + 0.015), BELT + 0.015, 0.012], [D0, BELT - 0.012, 0.01]], 0, 5);
    const winF = fillet([[lean(1.36) + 0.052, 1.36, 0.035], [DM - 0.06, 1.36, 0.04], [DM - 0.06, 1.822, 0.045], [lean(1.822) + 0.05, 1.822, 0.045]], 0, 5);
    const ra = archLine(1, 0, 0.36, 0.024, 18).filter(([, y]) => y > SILL), doorR = [[DM + 0.004, SILL], ...ra, ...fillet([[3.66, 0.99], [D1, 1.06, 0.04], [D1, TOP, 0.03], [DM + 0.004, TOP, 0.02]], 0, 5)];
    const winR = rect((DM + 0.06 + D1 - 0.055) / 2, 1.591, D1 - DM - 0.115, 0.462, 0.042, 5);
    for (const [d, w] of [[doorF, winF], [doorR, winR]]) { panel(M.paint, d, side, { holes: [w], gu: 0.1, gv: VS, back: M.cabin, th: 0.026, r: 0.005 }); pane(w, side, { gv: 0.3, sg: 0.3 }); }
    gap(M.black, [[DM, SILL], [DM, TOP]], side); gap(M.black, [[W1 + 0.004, SILL], [W1 + 0.004, BELT - 0.02]], side); gap(M.black, [[D1 + 0.004, 1.03], [D1 + 0.004, TOP]], side); gap(M.black, [[3.64, 0.965], [D1 + 0.004, 1.05]], side, { w: 0.03 }); gap(M.black, [[W1, SILL - 0.004], [3.24, SILL - 0.004]], side, { w: 0.03 });
    // the panel ahead of the door's glass and the screen pillar
    panel(M.paint, [[A(BELT + 0.006) + 0.004, BELT + 0.006], [lean(BELT + 0.02) - 0.006, BELT + 0.006], [lean(TOP) - 0.006, TOP], [A(TOP) + 0.004, TOP]], side, { gu: 9, gv: 0.2, r: 0.002 }); gap(M.black, [[lean(BELT + 0.02) - 0.003, BELT + 0.01], [lean(TOP) - 0.003, TOP]], side, { w: 0.04 });
    // handles: a push button at the end of a fixed bar over a scoop
    for (const s of [DM - 0.13, D1 - 0.15]) { const y = 1.19, x = X(s, y); S.box(M.black, x + 0.001, y, zs(s), 0.012, 0.07, 0.17, { b: 0.012, seg: 3, two: true }); S.box(M.trim, x + 0.026, y + 0.004, zs(s), 0.016, 0.03, 0.165, { b: 0.007, two: true }); for (const d of [-0.07, 0.07]) S.box(M.trim, x + 0.014, y + 0.004, zs(s + d), 0.026, 0.028, 0.024, { b: 0.005, two: true }); S.disc(M.steel, x + 0.034, y + 0.004, zs(s + 0.068), 0.0085, 0.005, { axis: "x", n: 12, two: true }); }
    // the utility rail across both doors, its slots and bolts
    for (const [s0, s1] of [[1.72, 2.72], [2.88, 3.6]]) { const n = Math.round((s1 - s0) / 0.085); panel(M.trim, rect((s0 + s1) / 2, 0.985, s1 - s0, 0.052, 0.01, 3), side, { lift: 0.02, th: 0.024, r: 0.005, gu: 9, gv: 9, holes: seq(n, (i) => rect(mix(s0 + 0.06, s1 - 0.06, i / (n - 1)), 0.985, 0.05, 0.02, 0.009, 3)) }); panel(M.black, rect((s0 + s1) / 2, 0.985, s1 - s0 - 0.03, 0.03, 0, 1), side, { lift: 0.008, th: 0, r: 0, gu: 9, gv: 9 }); for (const s of [s0 + 0.017, s1 - 0.017]) S.disc(M.steel, X(s, 0.985) + 0.021, 0.985, zs(s), 0.007, 0.004, { axis: "x", n: 6, two: true }); }
    // ------------------------------------------------------------------ rear quarter, with its own window
    const T0 = D1 + 0.009, T1 = TAIL - 0.026, rb = archLine(1, 0.4, 1, 0.0, 26).filter(([s, y]) => y > 0.66), qw = fillet([[T0 + 0.075, 1.36, 0.04], [T1 - 0.085, 1.36, 0.04], [T1 - 0.085, 1.822, 0.045], [T0 + 0.075, 1.822, 0.045]], 0, 5);
    panel(M.paint, [[3.655, 0.972], ...rb.filter(([s]) => s > 3.66), [T1, 0.66], [T1, GUT - 0.014], [T0, GUT - 0.014], [T0, 1.055]], side, { holes: [qw], gu: 0.1, gv: VS, back: M.cabin, r: 0.004 }); pane(qw, side, { glass: M.privacy, gv: 0.3, sg: 0.3 });
    panel(M.paint, fillet([[T0 + 0.24, 1.09], [T0 + 0.43, 1.09], [T0 + 0.43, 1.26], [T0 + 0.24, 1.26]], 0.02, 4), side, { two: false, lift: 0.0025, th: 0.006, r: 0.002 }); // the filler flap, right side
    for (const sx of both) S.sheet(M.paint, seq(5, (i) => { const a = i / 4 * PI / 2; return [0.66, 0.8, 1.05, 1.065, 1.08, 1.15, 1.22, BELT, 1.6, GUT - 0.014].map((y) => [sx * (X(TAIL, y) - 0.028 + 0.028 * cos(a)), y, zs(TAIL - 0.028 + 0.028 * sin(a))]); }), { from: [0, 1.2, 0] });
    for (const sx of both) S.box(M.paint, sx * (X(3, GUT - 0.01) - 0.012), 1.886, zs((a1 + TAIL) / 2), 0.022, 0.02, TAIL - a1 - 0.03); // the rail the doors shut against
    // ------------------------------------------------------------------ flares, sills
    const prof = [[-0.012, -0.03], [-0.014, 0.03], [-0.008, 0.046], [0.012, 0.05], [0.05, 0.047], [0.064, 0.036], [0.078, 0.01], [0.082, -0.004]]; flare(M.trim, 0, prof, X, { ymin: [0.7, 0.55], bolts: 7, boltAt: 4 }); flare(M.trim, 1, prof, X, { ymin: [0.55, 0.66], bolts: 7, boltAt: 4 });
    for (const sx of both) { S.box(M.trim, sx * 0.885, 0.525, zs(2.26), 0.07, 0.062, 1.9, { b: 0.014 }); S.rod(M.black, [sx * 0.93, 0.47, zs(1.36)], [sx * 0.93, 0.47, zs(3.16)], 0.026, { n: 12 }); for (const s of [1.42, 2.26, 3.1]) S.bar(M.black, [sx * 0.7, 0.49, zs(s)], [sx * 0.93, 0.47, zs(s)], 0.03, 0.04, { up: [0, 0, 1] }); for (const s of [1.36, 3.16]) S.ball(M.black, sx * 0.93, 0.47, zs(s), 0.026, { n: 10 }); }
    // ------------------------------------------------------------------ bonnet between the wings
    const BX = 0.598, B0 = 0.128, B1 = 1.585, bon = (x, s) => { const e = clamp((s - B0) / 0.05), t = clamp((BX - abs(x)) / 0.026); return [x, 1.226 + 0.032 * clamp(s / 1.6) - 0.036 * (1 - sqrt(max(0, 1 - (1 - e) ** 2))) - 0.016 * (1 - sqrt(max(0, 1 - (1 - t) ** 2))) + 0.02 * smooth(0.44, 0.38, abs(x)) * smooth(B0 + 0.05, B0 + 0.16, s) - 0.008 * smooth(0.13, 0.1, abs(x)) * smooth(0.5, 0.56, s), zs(s)]; };
    const bx = [0.05, 0.1, 0.115, 0.13, 0.25, 0.38, 0.395, 0.41, 0.425, 0.44, 0.52, 0.572, 0.58, 0.589]; panel(M.paint, rect(0, (B0 + B1) / 2, 2 * BX, B1 - B0, 0.012, 3), bon, { two: false, out: UP, gu: [...bx.map((x) => -x).reverse(), 0, ...bx], gv: [...seq(8, (i) => B0 + 0.004 + i * 0.007), 0.19, 0.21, 0.23, 0.25, 0.27, 0.29, 0.5, 0.53, 0.56, 0.8, 1.1, 1.4], th: 0.03, r: 0.004 });
    panel(M.paint, [[-BX, 1.168], [BX, 1.168], [BX, 1.196], [-BX, 1.196]], (x, y) => [x, y, zs(B0 + 0.001)], { two: false, out: FW, th: 0.03, r: 0.003 }); // the lip at its front
    for (const sx of both) { S.box(M.black, sx * 0.602, 1.186, zs(0.86), 0.02, 0.03, 1.44); S.box(M.trim, sx * 0.63, 1.2, zs(0.75), 0.03, 0.03, 0.12, { b: 0.006 }); S.box(M.trim, sx * 0.603, 1.226, zs(0.75), 0.05, 0.012, 0.03, { b: 0.004 }); } // rubber catches
    // walk-on strips on the wing tops
    for (const s of [0.42, 1.1]) { panel(M.trim, rect(s + 0.02, (v0 + arc + topIn(0.8)) / 2 + 0.004, 0.52, 0.15, 0.02, 4), wing, { out: UP, lift: 0.005, th: 0.006, r: 0.002, gu: 9, gv: 9 }); for (let i = 0; i < 12; i++) S.box(M.black, 0.752, WT(s) + 0.0058, zs(s - 0.21 + i * 0.042), 0.12, 0.002, 0.012, { two: true }); }
    // ------------------------------------------------------------------ scuttle, screen
    panel(M.trim, [[-0.8, B1 - 0.02], [0.8, B1 - 0.02], [0.8, a0 + 0.03], [-0.8, a0 + 0.03]], (x, s) => [x, 1.232 + 0.06 * smooth(B1, a0 + 0.02, s), zs(s)], { two: false, out: UP, th: 0.03, r: 0.004, gu: 9, gv: 0.015 }); for (let i = 0; i < 26; i++) S.box(M.black, mix(-0.62, 0.62, i / 25), 1.262, zs(1.626), 0.03, 0.006, 0.03, { rx: 0.6 });
    for (const sx of both) S.box(M.paint, sx * 0.832, 1.252, zs(1.632), 0.09, 0.09, 0.075, { b: 0.012 });
    const C0 = BELT - 0.006, C1 = 1.915, scr = (x, y) => [x, y, zs(A(y) - 0.02 * (1 - (x / 0.86) ** 2))], fx = (y) => X(2, max(y, BELT + 0.001)) - 0.003, glass = fillet([[-0.772, C0 + 0.05], [0.772, C0 + 0.05], [0.728, C1 - 0.06], [-0.728, C1 - 0.06]], 0.05, 6);
    panel(M.paint, fillet([[-fx(C0), C0], [fx(C0), C0], [fx(C1), C1], [-fx(C1), C1]], 0.02, 3), scr, { two: false, out: FW, holes: [glass], th: 0.05, r: 0.01, rs: 3, back: M.cabin, gu: 0.09, gv: 0.07 }); pane(glass, scr, { two: false, out: FW, w: 0.03, o: 0.006, lift: 0.004, gu: 0.15, gv: 9, sg: 0.12 });
    P.wiper(scr, [-0.2, C0 + 0.02], [-0.47, C0 + 0.27], { len: 0.46, lean: 0.35 }); P.wiper(scr, [0.42, C0 + 0.02], [0.16, C0 + 0.27], { len: 0.46, lean: 0.35 }); for (const x of [-0.3, 0.3]) S.box(M.black, x, bon(x, 1.46)[1] + 0.004, zs(1.46), 0.03, 0.012, 0.022, { b: 0.004 });
    // ------------------------------------------------------------------ roof
    const XG = X(3, GUT) + 0.012, R0 = a1 - 0.055, R1 = TAIL - 0.004, half = new T.CatmullRomCurve3([[XG, GUT], [XG - 0.004, GUT + 0.028], [XG - 0.022, GUT + 0.066], [XG - 0.06, GUT + 0.092], [XG - 0.14, GUT + 0.103], [XG - 0.4, GUT + 0.115], [0, GUT + 0.12]].map((p) => new T.Vector3(p[0], p[1], 0)), false, "centripetal"); half.arcLengthDivisions = 400; const LEN = half.getLength(), memo = new Map(), along = (t) => { const k = t.toFixed(5); if (!memo.has(k)) memo.set(k, half.getPointAt(clamp(t / LEN))); return memo.get(k); };
    const ribs = [0.1, 0.27, 0.44, 0.61], roof = (s, t) => { const q = along(clamp(t, 0, LEN)), p = { x: t > LEN ? LEN - t : q.x, y: q.y }, e = clamp(min(s - R0, R1 - s) / 0.07); let y = p.y - (1 - sqrt(max(0, 1 - (1 - e) ** 2))) * 0.07 * smooth(0, 0.1, t); for (const x of ribs) y += 0.007 * smooth(0.05, 0.034, abs(p.x - x)) * smooth(2.66, 2.7, s) * smooth(R1 - 0.12, R1 - 0.16, s); return [p.x, max(y, GUT), zs(s)]; };
    const tAt = (x) => { let a = 0, b = LEN; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (along(m).x > x) a = m; else b = m; } return a; };
    const saf = [[2.06, tAt(0.6)], [2.52, tAt(0.6)], [2.52, tAt(0.12)], [2.06, tAt(0.12)]], sf = fillet(saf, 0.05, 5), ends = [0.003, 0.009, 0.018, 0.03, 0.046, 0.07, 0.12, 0.16];
    const whole = (s, q) => { const p = roof(s, LEN - abs(q)); return [q < 0 ? -p[0] : p[0], p[1], p[2]]; }, flip = (o) => o.map(([s, t]) => [s, LEN - t]), across = (l) => [...l.map((t) => t - LEN), 0, ...l.map((t) => LEN - t)];
    panel(M.roof, [[R0, -LEN], [R1, -LEN], [R1, LEN], [R0, LEN]], whole, { two: false, out: UP, holes: [flip(sf), flip(sf).map(([s, q]) => [s, -q])], gu: [...ends.map((e) => R0 + e), 2.2, 2.3, 2.4, 2.6, 2.66, 2.7, ...seq(14, (i) => 2.82 + i * 0.12), ...ends.map((e) => R1 - e).reverse()], gv: across([0.012, 0.026, 0.04, 0.055, 0.07, 0.09, 0.11, 0.14, 0.18, ...ribs.flatMap((x) => [0.05, 0.034, -0.034, -0.05].map((d) => tAt(x + d)))].sort((a, b) => a - b)), r: 0.0005, th: 0.004 });
    band(M.trim, sf, roof, 0.02, 0.025, { out: UP, lift: 0.016, th: 0.02, r: 0.005, gu: 0.2, gv: 0.2 }); panel(M.privacy, sf, roof, { out: UP, lift: 0.01, th: 0, r: 0, gu: 0.2, gv: 0.2 });
    S.sheet(M.cabin, seq(9, (i) => { const s = mix(R0 + 0.06, R1 - 0.03, i / 8); return both.flatMap((sx) => { const row = [0.02, 0.06, 0.1, 0.16, 0.3, 0.5, LEN].map((t) => { const p = along(t); return [sx * (p.x - 0.03), p.y - 0.03, zs(s)]; }); return sx < 0 ? row : row.reverse(); }); }), { inside: true, from: [0, 1.5, 0.3] });
    for (const sx of both) S.box(M.roof, sx * (XG + 0.004), GUT + 0.001, zs((R0 + R1) / 2), 0.022, 0.016, R1 - R0, { b: 0.005 }); for (const s of [R0 + 0.01, R1 - 0.008]) S.box(M.roof, 0, GUT + 0.001, zs(s), 2 * XG, 0.018, 0.03, { b: 0.005 });
    for (const s of [R0 + 0.003, R1 - 0.003]) { const o = [...seq(12, (i) => { const q = roof(s, LEN * (i / 11) ** 1.5); return [q[0], q[1] - 0.001]; }), [0, GUT]]; S.extrude(M.roof, [...o, ...o.slice(0, -1).reverse().map(([x, y]) => [-x, y])].filter((p, i, l) => i === 0 || hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-4), 0.005, { at: zs(s) - 0.0025 }); }
    // fixed rails and three load bars, on feet
    for (const sx of both) { const x = 0.735, y = 2.036; S.tube(M.black, [[sx * x, 1.995, zs(2.0)], [sx * x, y, zs(2.07)], [sx * x, y, zs(3.2)], [sx * x, y, zs(4.42)], [sx * x, 1.995, zs(4.5)]], 0.014, { n: 8, seg: 40 }); for (const s of [2.7, 3.25, 3.85]) S.box(M.black, sx * x, 2.013, zs(s), 0.032, 0.03, 0.07, { b: 0.006 }); }
    for (const s of [2.72, 3.42, 4.12]) { S.box(M.black, 0, 2.058, zs(s), 1.5, 0.022, 0.06, { b: 0.008, seg: 2 }); S.box(M.seal, 0, 2.0695, zs(s), 1.46, 0.003, 0.022); for (const sx of both) S.box(M.trim, sx * 0.735, 2.05, zs(s), 0.05, 0.034, 0.075, { b: 0.008 }); }
    // ------------------------------------------------------------------ the face
    const FZ = 0.12, f = (x, y) => [x, y, zs(FZ + 0.006 * smooth(0.72, 0.87, abs(x)))], HX = 0.655, HY = 1.012, IX = 0.43;
    S.box(M.black, 0, 0.97, zs(FZ + 0.1), 1.66, 0.42, 0.02);
    panel(M.trim, fillet([[-0.868, 0.842], [0.868, 0.842], [0.868, 1.162], [-0.868, 1.162]], 0.03, 5), f, { two: false, out: FW, th: 0.05, r: 0.008, gu: 0.06, gv: 9, holes: [rect(0, 1.0, 0.66, 0.225, 0.018, 4), ...both.flatMap((sx) => [circle(sx * HX, HY, 0.108, 32), circle(sx * IX, HY, 0.058, 24)])] });
    for (const sx of both) { P.lamp(sx * HX, HY, zs(FZ) + 0.004, 0.098, { two: false, rim: M.black, led: M.halo, deep: 0.045 }); P.lamp(sx * IX, HY, zs(FZ) + 0.004, 0.049, { two: false, rim: M.black, rimW: 0.004, deep: 0.03 }); S.box(M.amber, sx * 0.79, 0.874, zs(FZ - 0.004), 0.095, 0.02, 0.02, { b: 0.004, ry: -sx * 0.2 }); }
    for (let i = 0; i < 3; i++) S.box(M.trim, 0, 0.926 + i * 0.074, zs(FZ + 0.012), 0.66, 0.026, 0.03, { b: 0.008 }); for (let i = 0; i < 21; i++) S.box(M.black, mix(-0.31, 0.31, i / 20), 1.0, zs(FZ + 0.04), 0.007, 0.22, 0.016);
    letters(M.silver, "INEOS", [0, 1.0, zs(FZ - 0.0035)], { size: 0.036, depth: 0.004, gapX: 0.012, right: [-1, 0, 0] });
    panel(M.paint, fillet([[-0.872, 0.7], [0.872, 0.7], [0.872, 0.835], [-0.872, 0.835]], 0.012), (x, y) => [x, y, zs(FZ + 0.012 + 0.006 * smooth(0.72, 0.87, abs(x)))], { two: false, out: FW, th: 0.03, gu: 0.08, gv: 9, holes: [rect(0, 0.768, 1.0, 0.06, 0.012, 3)] }); for (let i = 0; i < 3; i++) S.box(M.black, 0, 0.75 + i * 0.018, zs(FZ + 0.035), 1.0, 0.007, 0.02);
    panel(M.paint, [[-0.873, 1.168], [-0.6, 1.168], [-0.6, 1.186], [-0.873, 1.186]], f, { two: true, out: FW, th: 0.02, gu: 0.06, gv: 9, r: 0.003 });
    // ------------------------------------------------------------------ steel bumper in three pieces
    const by = v.hApp; S.extrude(M.black, [[-0.56, zs(0.0)], [0.56, zs(0.0)], [0.56, zs(0.13)], [-0.56, zs(0.13)]], 0.196, { plane: "xz", at: by, bevel: 0.012 });
    for (const sx of both) { const o = [[0.566, 0.004], [0.8, 0.03], [0.925, 0.085], [0.945, 0.17], [0.945, 0.24], [0.88, 0.24], [0.86, 0.15], [0.566, 0.13]].map(([x, s]) => [sx * x, zs(s)]); S.extrude(M.trim, sx > 0 ? o : o.reverse(), 0.2, { plane: "xz", at: by - 0.0 + 0.004, bevel: 0.012 }); P.lamp(sx * 0.7, by + 0.105, zs(0.012), 0.04, { two: false, rim: M.black, deep: 0.022, ry: -sx * 0.1 }); for (const [x, y] of [[0.49, 0.03], [0.49, 0.166], [0.23, 0.166], [0.23, 0.03]]) S.disc(M.steel, sx * x, by + y, zs(-0.001), 0.009, 0.006, { n: 6 }); S.box(M.black, sx * 0.4, by + 0.1, zs(-0.004), 0.1, 0.1, 0.012, { b: 0.004 }); S.rod(M.hook, [sx * 0.4 - 0.032, by + 0.1, zs(-0.008)], [sx * 0.4 + 0.032, by + 0.1, zs(-0.008)], 0.009, { n: 8 }); S.ring(M.hook, sx * 0.4, by + 0.078, zs(-0.02), 0.028, 0.0085, { axis: "x", n: 20 }); }
    P.plate(M.plate, "GR3N", 0, by + 0.1, zs(0) - 0.012, { frame: M.black }); S.box(M.skid, 0, by + 0.07, zs(0.2), 0.7, 0.012, 0.16, { rx: -0.25 }); for (let i = 0; i < 5; i++) S.box(M.black, -0.24 + i * 0.12, by + 0.0795, zs(0.2), 0.05, 0.006, 0.09, { rx: -0.25 });
    // ------------------------------------------------------------------ the tail: 30/70 doors, lamps in black columns
    const back = (x, y) => [x, y, zs(TAIL)], Q0 = 0.665, SP = -0.262, DE = 0.775, xr = (y) => X(TAIL, y) - 0.027;
    panel(M.paint, [[DE + 0.005, Q0], [xr(0.7), Q0], ...[1.05, 1.085, 1.18, BELT, GUT - 0.012].map((y) => [xr(y), y]), [DE + 0.005, GUT - 0.012]], back, { out: BK, gu: 9, gv: 0.08, th: 0.02 });
    for (const [y, m] of [[1.17, M.tail], [1.055, M.amber], [0.94, M.tail]]) P.signal(m, 0.832, y, zs(TAIL) + 0.004, 0.038, { seat: M.black }); S.box(M.ruby, 0.832, 0.86, zs(TAIL) + 0.004, 0.05, 0.05, 0.008, { b: 0.004, two: true });
    const wide = fillet([[SP + 0.004, Q0], [DE, Q0], [DE, GUT - 0.02], [SP + 0.004, GUT - 0.02]], 0.02, 4), slim = fillet([[-DE, Q0], [SP - 0.004, Q0], [SP - 0.004, GUT - 0.02], [-DE, GUT - 0.02]], 0.02, 4), wW = rect((SP + DE) / 2 + 0.005, 1.6, DE - SP - 0.13, 0.42, 0.04, 5), wS = rect((SP - DE) / 2, 1.6, DE + SP - 0.13, 0.42, 0.04, 5);
    for (const [d, w] of [[wide, wW], [slim, wS]]) { panel(M.paint, d, back, { two: false, out: BK, holes: [w], th: 0.03, r: 0.005, back: M.cabin, gu: 0.08, gv: 0.08, lift: 0.003 }); pane(w, back, { two: false, out: BK, glass: M.privacy, w: 0.02, o: 0.008, lift: 0.008 }); }
    for (const p of [[[SP, Q0], [SP, GUT - 0.02]], [[DE + 0.003, Q0], [DE + 0.003, GUT - 0.02]], [[-DE - 0.003, Q0], [-DE - 0.003, GUT - 0.02]], [[-DE, GUT - 0.017], [DE, GUT - 0.017]]]) gap(M.black, p, back, { two: false, out: BK, w: 0.035 });
    for (const sx of both) for (const y of [0.78, 1.26, 1.72]) { S.box(M.paint, sx * (DE - 0.04), y, zs(TAIL) + 0.009, 0.075, 0.046, 0.013, { b: 0.004 }); S.rod(M.paint, [sx * (DE + 0.003), y - 0.032, zs(TAIL) + 0.014], [sx * (DE + 0.003), y + 0.032, zs(TAIL) + 0.014], 0.0105, { n: 10 }); for (const x of [0.02, 0.055]) S.disc(M.steel, sx * (DE - x), y, zs(TAIL) + 0.0165, 0.006, 0.004, { n: 6 }); }
    S.box(M.black, SP + 0.1, 0.79, zs(TAIL) + 0.012, 0.15, 0.06, 0.02, { b: 0.008 }); S.box(M.trim, SP + 0.1, 0.795, zs(TAIL) + 0.03, 0.13, 0.026, 0.014, { b: 0.006 });
    // the ladder on its stand-offs
    const lx = [-0.715, -0.415], lz = zs(TAIL) + 0.07; for (const x of lx) { S.tube(M.black, [[x, 0.74, zs(TAIL) + 0.01], [x, 0.76, lz], [x, 1.2, lz], [x, 1.84, lz], [x, 2.02, zs(TAIL) + 0.035], [x, 2.045, zs(TAIL - 0.09)]], 0.0125, { n: 8, seg: 40 }); S.rod(M.black, [x, 1.33, zs(TAIL)], [x, 1.33, lz], 0.009, { n: 8 }); } for (let i = 0; i < 5; i++) { S.rod(M.black, [lx[0], 0.84 + i * 0.235, lz], [lx[1], 0.84 + i * 0.235, lz], 0.011, { n: 8 }); S.box(M.trim, (lx[0] + lx[1]) / 2, 0.852 + i * 0.235, lz, 0.24, 0.006, 0.026, { b: 0.002 }); }
    // spare on its carrier; name, third stop lamp, wiper
    const SY = 1.09, SX = 0.3; S.spare(wheels(M), [SX, SY, zs(TAIL) + 0.172]); S.disc(M.black, SX, SY, zs(TAIL) + 0.05, 0.12, 0.09, { n: 24 }); for (let i = 0; i < 4; i++) S.box(M.black, SX + 0.14 * cos(i * PI / 2 + PI / 4), SY + 0.14 * sin(i * PI / 2 + PI / 4), zs(TAIL) + 0.018, 0.12, 0.05, 0.03, { b: 0.005, rz: i * PI / 2 + PI / 4 });
    S.box(M.black, 0.26, 1.852, zs(TAIL) + 0.014, 0.26, 0.032, 0.026, { b: 0.008 }); S.box(M.tail, 0.26, 1.852, zs(TAIL) + 0.028, 0.23, 0.016, 0.004); S.disc(M.black, 0.6, 1.4, zs(TAIL) + 0.02, 0.016, 0.03, { n: 12 }); S.bar(M.black, [0.59, 1.41, zs(TAIL) + 0.022], [0.24, 1.47, zs(TAIL) + 0.018], 0.01, 0.01, { bev: 0 }); letters(M.silver, "GRENADIER", [-0.565, 1.3, zs(TAIL) + 0.006], { size: 0.028, depth: 0.003, gapX: 0.006 });
    P.plate(M.plate, "GR3N", -0.52, 0.8, zs(TAIL) + 0.03, { dir: 1, w: 0.36, h: 0.08, size: 0.05, frame: M.black }); S.box(M.black, -0.52, 0.86, zs(TAIL) + 0.028, 0.14, 0.018, 0.04, { b: 0.004 });
    // rear bumper: steel centre with the receiver, corner steps
    const ry = v.hDep; S.box(M.black, 0, ry + 0.06, zs(TAIL + 0.02), 1.2, 0.12, 0.11, { b: 0.01 }); for (const sx of both) { const o = [[0.606, 4.694], [0.85, 4.688], [0.935, 4.65], [0.945, 4.56], [0.945, 4.4], [0.89, 4.4], [0.86, 4.56], [0.606, 4.57]].map(([x, s]) => [sx * x, zs(s)]); S.extrude(M.trim, sx > 0 ? o.reverse() : o, 0.15, { plane: "xz", at: ry, bevel: 0.012 }); for (let i = 0; i < 4; i++) S.box(M.black, sx * 0.75, ry + 0.1505, zs(4.635 + i * 0.014), 0.22, 0.003, 0.006); S.box(M.ruby, sx * 0.76, ry + 0.075, zs(4.694), 0.12, 0.03, 0.006, { b: 0.002 }); P.shackle(M.hook, sx * 0.44, ry + 0.075, zs(4.678), { dir: 1 }); }
    S.box(M.steel, 0, ry + 0.045, zs(4.665), 0.09, 0.075, 0.07, { b: 0.006 }); S.box(M.black, 0, ry + 0.045, zs(4.698), 0.056, 0.05, 0.006); S.disc(M.trim, 0.2, ry + 0.07, zs(4.678), 0.034, 0.03, { n: 16 });
    // ------------------------------------------------------------------ mirrors, flaps, aerial
    for (const sx of both) { const s = 1.86, x = X(s, 1.36); S.box(M.black, sx * (x + 0.006), 1.36, zs(s), 0.02, 0.08, 0.11, { b: 0.008 }); S.bar(M.black, [sx * x, 1.365, zs(s)], [sx * (x + 0.11), 1.385, zs(s - 0.03)], 0.05, 0.034, { up: [0, 0, 1] }); S.box(M.trim, sx * (x + 0.165), 1.43, zs(s - 0.05), 0.18, 0.235, 0.085, { b: 0.03, seg: 4, ry: sx * 0.12 }); S.box(M.chrome, sx * (x + 0.16), 1.43, zs(s - 0.05) + 0.0435, 0.15, 0.2, 0.003, { ry: sx * 0.12 }); S.box(M.amber, sx * (x + 0.19), 1.35, zs(s - 0.095), 0.09, 0.012, 0.008, { ry: sx * 0.12 });
      S.box(M.seal, sx * 0.82, 0.47, zs(4.27), 0.26, 0.34, 0.01, { b: 0.003, rx: 0.08 }); S.box(M.seal, sx * 0.82, 0.46, zs(1.33), 0.26, 0.24, 0.01, { b: 0.003, rx: 0.12 }); }
    S.disc(M.black, 0.76, WT(1.45) + 0.008, zs(1.5), 0.015, 0.02, { axis: "y", n: 12 }); S.rod(M.black, [0.76, 1.23, zs(1.5)], [0.78, 1.95, zs(1.7)], 0.0032, { n: 5, r2: 0.0015 });
    // ------------------------------------------------------------------ the dark behind, and inside
    S.box(M.black, 0, 0.9, zs(0.86), 1.1, 0.5, 1.4); S.box(M.black, 0, 0.88, zs(1.6), 1.72, 0.66, 0.05); S.box(M.black, 0, 0.67, zs(4.6), 1.7, 0.1, 0.03);
    c.drawCabin({ rows: [[2.2, "pair"], [3.1, "bench"]], cargo: [3.8, 4.58, 0.3] }); S.box(M.cabin, 0, 1.905, zs(2.02), 1.3, 0.03, 0.12, { b: 0.01 }); S.box(M.black, 0, 1.82, zs(1.98), 0.25, 0.07, 0.02, { b: 0.01 });
    c.drawUnder({ exhaust: "left", skid: M.skid });
  },
});
