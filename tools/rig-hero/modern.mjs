// The parts every modern truck here shares, drawn panel by panel on panels.mjs: wings with a rolled shoulder, doors cut
// round the arches, swellings over the wheels, a glasshouse with set-in panes, bowed screen, clamshell bonnet, roof, open
// or covered bed, mirrors and forged wheels. A rig file gives the lines and outlines, then draws its own face and tail.
// Used by the F-150 Raptor R, 4Runner TRD Pro, R1T and Hummer EV. s is metres back from the nose, y height, x half width.
import { mix, clamp, smooth, seq, rect, fillet, circle, T, PI } from "./truck.mjs";
import { panels, thrifty, grow } from "./panels.mjs";
export { mix, clamp, smooth, seq, rect, fillet, circle, grow, T, PI };
const { sin, cos, abs, sqrt, min, max, hypot } = Math;
export const UP = [0, 1, 0], FW = [0, 0, -1], BK = [0, 0, 1], both = [-1, 1];
export const arcIn = (t, r) => r * (1 - sqrt(max(0, 1 - (1 - clamp(t)) ** 2))); // how far a rounded corner has drawn in, t from its start (0) to its end (1)
export const fine = (a, b, st) => { const n = max(1, Math.round((b - a) / st)); return seq(n + 1, (i) => a + ((b - a) * i) / n); };
const flip = (l) => [...l.map((x) => -x).reverse(), ...l];
export const mirrorX = (o) => o.map(([x, y]) => [-x, y]);

// A cast or forged wheel face: n spokes (each split in two when `split` > 0), widths as shares of the rim, an optional
// machined skin on top of each, a hub with its cap and nuts.
export function forged(M, { n = 6, split = 0, w0 = 0.2, w1 = 0.14, twist = 0, mat = M.rim, skin = null, cap = M.black, capR = 0.42, lugs = 6, deep = 1, web = 0, hubR = 0.27, ring = null } = {}) {
  return ({ put, lathe, xf, inR }) => {
    const hub = inR * hubR, spoke = (a, a0, a1, o0, o1, m, lift, shrink) => {
      const g = new T.BoxGeometry(1, 1, 1, 2, 8, 1), p = g.attributes.position; // y along the spoke, x across it, z its depth
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, rad = mix(hub * 0.8, inR + (lift ? -0.006 : 0.003), t), w = mix(a0, a1, t) * shrink, top = p.getZ(i) > 0, k = abs(p.getX(i)) * 2; p.setXYZ(i, p.getX(i) * w * (top ? 0.8 : 1) + mix(o0, o1, smooth(0.05, 1, t)) + twist * inR * sin(t * PI) * 0.5, rad, top ? (0.036 * (1 - t) ** 1.7 + 0.016 * (1 - 0.25 * k * k)) * deep + lift : (-0.024 + 0.012 * (1 - t)) * deep + lift); }
      g.computeVertexNormals(); put(m, g.rotateY(PI / 2).rotateX(a), xf, 0, 0);
    };
    for (let i = 0; i < n; i++) for (const o of split ? both : [0]) {
      const a = (i * 2 * PI) / n;
      spoke(a, inR * w0, inR * w1, o * inR * split * 0.45, o * inR * split, mat, 0, 1);
      if (skin) spoke(a, inR * w0, inR * w1, o * inR * split * 0.45, o * inR * split, skin, 0.0022, 0.8);
    }
    if (web) for (let i = 0; i < n; i++) put(mat, new T.BoxGeometry(0.02, inR * 0.05, inR * web).translate(xf + 0.004, inR * 0.7, 0).rotateX(((i + 0.5) * 2 * PI) / n));
    lathe(mat, [[hub * 0.42, xf + 0.03 * deep], [hub * 0.9, xf + 0.047 * deep], [hub * 1.12, xf + 0.039 * deep], [hub * 1.18, xf - 0.02]], { n: 36 });
    lathe(cap, [[0, xf + 0.056 * deep], [hub * capR * 0.9, xf + 0.055 * deep], [hub * (capR + 0.04), xf + 0.046 * deep], [hub * (capR + 0.04), xf + 0.02]], { n: 26 });
    if (ring) lathe(ring, [[hub * capR * 0.62, xf + 0.0572 * deep], [hub * capR * 0.72, xf + 0.0572 * deep]], { n: 24, face: "out" });
    for (let i = 0; i < lugs; i++) put(M.steel, new T.CylinderGeometry(0.0095, 0.011, 0.018, 6).rotateZ(-PI / 2).translate(xf + 0.046 * deep, hub * 0.72, 0).rotateX(((i + 0.5) * 2 * PI) / lugs));
  };
}

// o: F0 nose of the wings · fr, fd length and depth of the rounded front corner · TAIL, rr, rd the same at the back · flank(s, y) half
//    width · flare { d, a, b } how far the arches swell, where they start to fall and how far they reach (one, or one per
//    axle) · CL top of the sill cladding · belt(s) · BELT the height the glass leans in from · GUT roof edge · lean, inset of
//    the glass · hood { BX, BF, BB, y(s), roll, rollIn, edge, crown, lead(x), relief(x, s), gx, gs } · WR shoulder radius of the
//    wings · scr { s0, s1, y0, y1, bow } the windscreen, on the centre line
export function modern(c, o) {
  const { S, M, v, zs, archPt, arches } = c, P = panels(S), { panel, band, gap, letters } = P; thrifty(S);
  const flares = Array.isArray(o.flare) ? o.flare : [o.flare, o.flare], { F0, TAIL, CL, belt, BELT, GUT, hood: H, scr: W } = o;
  const plan = o.plan || ((s) => arcIn((s - F0) / o.fr, o.fd) + arcIn((TAIL - s) / o.rr, o.rd));
  // distance out from an arch's edge, near enough
  const off = (s, y, i) => { const a = arches[i], p = abs(s - a.c) / a.W, q = max(0, y - v.r) / a.H; return ((p ** a.n + q ** a.n) ** (1 / a.n) - 1) * (a.W + a.H) * 0.5; };
  const flare = (s, y) => { let t = 0; for (const i of [0, 1]) { const f = flares[i]; t = max(t, f.d * (1 - smooth(f.a, f.b, off(s, y, i)))); } return t; };
  const base = (s, y) => o.flank(s, y) - plan(s), side = (s, y) => [base(s, y), y, zs(s)], swollen = (s, y) => [base(s, y) + flare(s, y), y, zs(s)]; // side: the panels, which stop where a swelling starts; swollen: with it, for what sits on one
  const glX = (s, y) => o.flank(s, BELT) - o.inset - plan(s) * 0.8 - o.lean * max(0, (y - BELT) / (GUT - BELT)) ** 1.15, glass = (s, y) => [glX(s, y), y, zs(s)];
  const archCut = (i, d, keep, n = 40) => seq(n + 1, (k) => archPt(arches[i], (k / n) * PI)).map(([s, y]) => { const u = [s - arches[i].c, y - v.r], l = hypot(...u); return [s + (u[0] / l) * d, y + (u[1] / l) * d]; }).filter(keep);
  // where the arch edge, d out from it, stands at height y (e: -1 its front leg, 1 its back one)
  const foot = (i, e, y, d = 0) => { const a = arches[i], at = (phi) => { const [s, h] = archPt(a, phi), u = [s - a.c, h - v.r], l = hypot(...u); return [s + (u[0] / l) * d, h + (u[1] / l) * d]; }; let lo = 0.0001, hi = PI / 2; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (at(m)[1] < y) lo = m; else hi = m; } const s = at(lo)[0]; return e < 0 ? s : 2 * a.c - s; };

  // --- the front wings -------------------------------------------------------------------------------------------
  const BX = typeof H.BX === "function" ? H.BX : () => H.BX, WR = o.WR, arc = (WR * PI) / 2, v0 = o.v0;
  // the bonnet's edge beside the wing at s: the wing's top runs to it, so that the shut line stays even right to the nose
  const edgeY = (s) => { let a = H.BF + 0.001, b = H.BB, x = BX(s) - 0.002; for (let i = 0; i < 24; i++) { const q = (a + b) / 2; if (q + lead(x) * (1 - smooth(0.1, 0.8, q)) < s) a = q; else b = q; } return bon(x, a)[1]; };
  const wing = (s, t) => { const y1 = H.y(s) - (o.wingDrop ?? 0.02) - WR - arcIn((s - F0) / 0.12, o.noseDrop ?? 0.04), lift = (y1 - v0) * smooth(v0 - 0.035, v0, t); if (t < v0) { const p = side(s, t); return [p[0], t + lift, p[2]]; } const a = min((t - v0) / WR, PI / 2), x = side(s, v0)[0]; return [x - WR + WR * cos(a) - max(0, t - v0 - arc), mix(y1 + WR * sin(a), edgeY(s), smooth(0.45 * arc, arc + max(0.004, x - WR - BX(s) - 0.004), t - v0)), zs(s)]; };
  // D0: where the front door starts. low: how far down the wing goes ahead of the wheel. cut: extra outline ahead of the lamp.
  function frontWing({ D0, low, cut = null, m = M.paint, holes = [] }) {
    const f = flares[0], wx = (s) => v0 + arc + max(0.004, side(s, v0)[0] - WR - BX(s) - 0.004), end = D0 - 0.004;
    const rear = foot(0, 1, CL, f.b), tail = rear < end - 0.02 ? [[rear, CL], [end, CL]] : [[end, archCut(0, f.b, ([s]) => s > end).at(0)?.[1] ?? CL]];
    const gv = [...fine(max(low, 0.5), v0 - 0.05, 0.05), v0 - 0.035, v0 - 0.026, v0 - 0.017, v0 - 0.009, ...seq(6, (i) => v0 + (arc * i) / 5)];
    panel(m, [...seq(14, (i) => { const s = mix(end, F0, i / 13); return [s, wx(s)]; }), ...(cut || [[F0, low]]), [foot(0, -1, low, f.b), low], ...archCut(0, f.b, ([s, y]) => (s < arches[0].c ? s > F0 + 0.004 && y > low + 0.02 : y > CL + 0.02 && s < end - 0.004)), ...tail], wing, { gu: [...[0.015, 0.035, 0.06, 0.09, 0.13, 0.18].map((e) => F0 + e), ...fine(F0 + 0.25, 1.9, 0.1)], gv, out: [1, 0.5, 0], r: 0.003, holes });
  }
  // The top of the wing behind the door's front edge, beside the bonnet, up to the foot of the screen.
  function shoulderCap(D0, s1 = W.s0 + 0.14, m = M.paint) { const s = (D0 + s1) / 2, xo = side(s, BELT - 0.03)[0] - 0.012, xi = BX(s) + 0.004, y = H.y(D0) - (o.wingDrop ?? 0.02); S.box(m, (xo + xi) / 2, y - 0.03, zs(s), xo - xi, 0.06, s1 - D0 + 0.004, { b: 0.006, two: true }); }
  // The swelling over each wheel, drawn round the arch so that it runs true with it. m: paint or black plastic; `rim`: a raised
  // edge where a plastic one meets the paint. s0, s1: where the panel it belongs to ends.
  function swell(i, m = M.paint, { lowF = CL, lowR = CL, s0 = 0, s1 = 99, rim = 0, n = 72, ds = null } = {}) {
    const a = arches[i], f = flares[i], D = ds || [-0.004, ...fine(0.01, f.b - 0.008, 0.0125), f.b + 0.0015], rows = [];
    const at = (s, y, d) => { const q = side(clamp(s, s0, s1), y); return [q[0] + f.d * (1 - smooth(f.a, f.b, d)) + rim * (1 - smooth(f.b - 0.006, f.b, d)) + 0.0012 * (d < f.b ? 1 : -1), q[1], q[2]]; };
    const row = (e, low) => D.map((d) => at(foot(i, e, low, d), low, d));
    rows.push(row(-1, lowF));
    for (let k = 0; k <= n; k++) { const [s, y] = archPt(a, (k / n) * PI), u = [s - a.c, y - v.r], l = hypot(...u) || 1, low = s < a.c ? lowF : lowR; if (y < low + 0.004) continue; rows.push(D.map((d) => at(s + (u[0] / l) * d, max(low, y + (u[1] / l) * d), d))); }
    rows.push(row(1, lowR));
    S.sheet(m, rows, { two: true, from: [0.4, v.r + 0.2, zs(a.c)] });
    if (rim) S.sheet(m, rows.map((r) => { const p = r.at(-1); return [p, [p[0] - 0.012, p[1], p[2]]]; }), { two: true, from: [0.4, v.r + 0.2, zs(a.c)] });
  }
  // The black lip round each arch.
  function lip(m = M.trim, { w = 0.04, d = 0.014, low = 0.5, which = [0, 1] } = {}) {
    for (const i of which) {
      const prof = [[-0.018, -0.05], [-0.018, 0], [-0.012, d * 0.8], [0, d], [w - 0.01, d * 0.93], [w - 0.002, d * 0.55], [w, -0.004]], rows = [];
      for (let k = 0; k <= 48; k++) { const phi = mix(0.01, 0.99, k / 48) * PI, [s, y] = archPt(arches[i], phi), p0 = archPt(arches[i], phi - 1e-3), p1 = archPt(arches[i], phi + 1e-3); let ns = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const l = hypot(ns, ny); ns /= l; ny /= l; if (ns * (s - arches[i].c) + ny * (y - v.r) < 0) (ns = -ns), (ny = -ny); if (y < (low.call ? low(s) : low)) continue; rows.push(prof.map(([u, q]) => [swollen(s + ns * max(u, 0.004), y + ny * max(u, 0.004))[0] + q, y + ny * u, zs(s + ns * u)])); }
      S.sheet(m, rows, { two: true, from: [0.5, v.r, zs(arches[i].c)] });
    }
  }
  // A strap handle in its recess, or a flush one.
  function handle(s, y, { m = M.paint, w = 0.19, h = 0.044, flush = false } = {}) {
    if (flush) { panel(M.black, rect(s, y, w + 0.008, h + 0.008, h * 0.4, 4), side, { lift: 0.0008, th: 0.002, r: 0.0005, gu: 9, gv: 9 }); panel(m, rect(s, y, w, h, h * 0.4, 4), side, { lift: 0.003, th: 0.003, r: 0.0015, gu: 9, gv: 9 }); return; }
    panel(M.black, rect(s, y, w, h, h * 0.45, 5), side, { lift: 0.001, th: 0.002, r: 0.0005, gu: 9, gv: 9 });
    panel(m, rect(s - 0.006, y + 0.002, w - 0.02, h * 0.62, h * 0.28, 4), side, { lift: 0.024, th: 0.02, r: 0.006, gu: 9, gv: 9 });
  }

  // --- the glasshouse --------------------------------------------------------------------------------------------
  // frame: its outline on the glass surface; dlo: the opening in it; inner: the black band inside that, with panes let into it.
  const gg = o.gg || { gu: 0.4, gv: 0.16 };
  function glasshouse({ frame, m = M.paint, dlo, panes, back = M.cabin, holes = null }) {
    panel(m, frame, glass, { ...gg, holes: holes || [dlo], th: 0.02, r: 0.004, back });
    panel(M.gloss, grow(dlo, 0.004), glass, { ...gg, holes: panes.map(([w]) => w), lift: -0.006, th: 0.012, r: 0.002, back });
    for (const [w, g] of panes) { panel(g, w, glass, { ...gg, th: 0, r: 0, lift: -0.01 }); band(M.seal, w, glass, 0.006, 0.002, { ...gg, lift: -0.0045, r: 0.001, th: 0.006 }); }
  }
  // a hairline drawn on a surface, where a door's frame meets the next panel
  const hair = (p, surf = glass, w = 0.007, two = true, out) => gap(M.black, p, surf, { w, deep: -0.0012, two, out });
  const scrS = (y, x) => mix(W.s0, W.s1, (y - W.y0) / (W.y1 - W.y0)) - W.bow * (1 - (x / W.w) ** 2) + W.bow, scr = (x, y) => [x, y, zs(scrS(y, x))], fx = (y) => glX(W.s1 + 0.1, y) - 0.006;
  const post = (y) => scrS(y, fx(y)); // where the screen meets the side
  function screen({ m = M.gloss, side: inset = 0.07, top = 0.05, foot: ft = 0.045, wipers = null } = {}) {
    const fr = [[-fx(W.y0), W.y0 - 0.01], [fx(W.y0), W.y0 - 0.01], ...fine(W.y0, W.y1, 0.12).slice(1).map((y) => [fx(y), y]), ...fine(W.y0, W.y1, 0.12).slice(1).reverse().map((y) => [-fx(y), y])], pane = fillet([[-fx(W.y0) + inset, W.y0 + ft], [fx(W.y0) - inset, W.y0 + ft], [fx(W.y1) - inset + 0.01, W.y1 - top], [-fx(W.y1) + inset - 0.01, W.y1 - top]], 0.035, 5), so = { two: false, out: FW, gu: 0.12, gv: 0.3 };
    panel(m, fr, scr, { ...so, holes: [pane], th: 0.04, r: 0.006, back: M.cabin }); panel(M.glass, pane, scr, { ...so, th: 0, r: 0, lift: -0.002 }); band(M.seal, pane, scr, 0.005, 0.002, { ...so, lift: 0.001, r: 0.001 });
    // the cowl and its louvres, two wipers
    const cy = H.y(H.BB) - 0.02; S.box(M.trim, 0, cy, zs((H.BB + W.s0) / 2 + 0.02), 2 * fx(W.y0) + 0.05, 0.012, W.s0 - H.BB + 0.16); for (let i = 0; i < 24; i++) S.box(M.black, mix(-0.62, 0.62, i / 23), cy + 0.007, zs(H.BB + 0.025), 0.022, 0.003, 0.036);
    const n = (x, y, d) => { const p = scr(x, y); return [p[0], p[1], p[2] - d]; };
    for (const [x, tx] of wipers || [[-0.14, -0.66], [0.54, 0.02]]) { const y = W.y0; S.disc(M.black, x, y + 0.004, zs(scrS(y, x) - 0.035), 0.018, 0.03, { axis: "y", n: 12 }); S.rod(M.black, [x, y + 0.016, zs(scrS(y, x) - 0.035)], n(tx + 0.1, y + 0.15, 0.022), 0.007, { n: 6 }); S.bar(M.black, n(tx - 0.14, y + 0.06, 0.012), n(tx + 0.36, y + 0.26, 0.012), 0.01, 0.018, { bev: 0 }); }
  }

  // --- the bonnet ------------------------------------------------------------------------------------------------
  const lead = H.lead || (() => 0), bon = (x, q) => { const s = q + lead(x) * (1 - smooth(0.1, 0.8, q)), e = BX(s), k = abs(x); return [x, H.y(s) - arcIn((q - H.BF) / H.roll, H.rollIn) - arcIn((e - k) / 0.05, H.edge ?? 0.014) - (H.crown ?? 0.02) * (k / e) ** 3 + (H.relief ? H.relief(k, s) : 0), zs(s)]; };
  function bonnet(m = M.paint, { holes = [] } = {}) {
    const n = 12, e = (q) => BX(q) - 0.0005, eo = [...seq(n + 1, (i) => { const q = mix(H.BF, H.BB, i / n); return [e(q), q]; }), ...seq(n + 1, (i) => { const q = mix(H.BB, H.BF, i / n); return [-e(q), q]; })], b0 = min(BX(0.3), BX(1.6));
    panel(m, eo, bon, { two: false, out: UP, holes, gu: flip([0.09, ...H.gx, b0 - 0.05, b0 - 0.03, b0 - 0.015]), gv: [...seq(8, (i) => H.BF + 0.002 + (i * H.roll) / 7), ...H.gs], th: 0.03, r: 0.003 });
    gap(M.black, fine(H.BF + 0.04, H.BB, 0.2).map((s) => [BX(s) + 0.002, s]), (x, s) => { const p = bon(min(x, BX(s) - 0.001), s); return [x, p[1], p[2]]; }, { w: 0.04, deep: 0.022, out: UP });
  }

  // --- the roof --------------------------------------------------------------------------------------------------
  // rise: how far its middle stands above the roof edge; R0, R1: its front and back edges at the sides; cut: openings (s, t).
  function lid({ m = M.paint, R0 = W.s1 - 0.005, R1, rise = 0.08, round = 0.05, front = rise - 0.016, back = 0.03, holes = [], gs = 0.4 } = {}) {
    const mid = (R0 + R1) / 2, XG = glX(mid, GUT) + 0.003, half = new T.CatmullRomCurve3([[XG, GUT - 0.012], [XG - 0.006, GUT + round * 0.4], [XG - round * 0.55, GUT + round], [XG - round * 1.7, GUT + rise * 0.74], [XG - 0.22, GUT + rise * 0.86], [XG - 0.45, GUT + rise * 0.965], [0, GUT + rise]].map((p) => new T.Vector3(...p, 0)), false, "centripetal"), LEN = half.getLength(), memo = new Map(), along = (t) => { const k = t.toFixed(5); if (!memo.has(k)) memo.set(k, half.getPointAt(clamp(t / LEN))); return memo.get(k); };
    const roof = (s, t) => { const p = along(clamp(t, 0, LEN)), e = (arcIn((s - R0) / 0.2, front) + arcIn((R1 - s) / 0.1, back)) * smooth(0, 0.09, t), bow = W.bow * (1 - (p.x / XG) ** 2) * smooth(0.6, 0, s - R0); return [p.x - 0.8 * (plan(s) - plan(mid)) * (1 - smooth(0.1, 0.3, t)), p.y - e, zs(s - bow)]; };
    const re = [0.004, 0.012, 0.024, 0.04, 0.06, 0.09, 0.13, 0.17, 0.21], rb = [0.004, 0.012, 0.024, 0.04, 0.06, 0.09, 0.12];
    panel(m, [[R0, 0], [R1, 0], [R1, LEN], [R0, LEN]], roof, { out: [0.5, 1, 0], holes, gu: [...re.map((e) => R0 + e), ...(Array.isArray(gs) ? gs : fine(R0 + 0.35, R1 - 0.35, gs)), ...rb.map((e) => R1 - e).reverse()], gv: [0.012, 0.024, 0.036, 0.048, 0.06, 0.075, 0.09, 0.11, 0.14, 0.2, 0.3, 0.45], r: 0.0005, th: 0.004 });
    S.sheet(M.cabin, seq(7, (i) => { const s = mix(R0 + 0.05, R1 - 0.03, i / 6); return both.flatMap((sx) => { const row = [0.02, 0.06, 0.1, 0.2, 0.5, LEN].map((t) => { const p = along(t); return [sx * (p.x - 0.03), p.y - 0.035, zs(s)]; }); return sx < 0 ? row : row.reverse(); }); }), { inside: true, from: [0, 1.4, zs(mid)] });
    for (const s of [R0 + 0.003, R1 - 0.003]) { const p = seq(12, (i) => roof(s, LEN * (i / 11) ** 1.6)), ring = [...p, ...p.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])]; S.sheet(m, [ring, ring.map(([x, y, z]) => [x * 0.99, GUT - 0.03, z])], { from: [0, GUT, zs(mid)] }); }
    return { roof, LEN, XG, top: (s, x) => { let a = 0, b = LEN; for (let i = 0; i < 24; i++) { const t = (a + b) / 2; if (along(t).x > x) a = t; else b = t; } return roof(s, a)[1]; } };
  }
  // The back wall of a pickup's cab: s at the belt and at the roof, with its window.
  function cabBack({ s0, s1, m = M.paint, pane, y0 = BELT - 0.06, glass: g = M.privacy, split = false }) {
    const surf = (x, y) => [x, y, zs(mix(s0, s1, clamp((y - BELT) / (GUT - BELT), -0.2, 1.1)) - 0.03 * (abs(x) / 0.9) ** 4)], e = (y) => glX(s0, max(y, BELT)) - 0.004, bo = { two: false, out: BK, gu: 0.12, gv: 0.12 };
    panel(m, [[-e(y0), y0], [e(y0), y0], ...fine(BELT, GUT + 0.004, 0.1).map((y) => [e(y), y]), ...fine(BELT, GUT + 0.004, 0.1).reverse().map((y) => [-e(y), y])], surf, { ...bo, holes: [pane], r: 0.012, th: 0.03, back: M.cabin });
    panel(g, pane, surf, { ...bo, th: 0, r: 0, lift: -0.003 }); band(M.seal, pane, surf, 0.012, 0.002, { ...bo, lift: 0.002, r: 0.001 });
    if (split) for (const x of [-split, split]) S.box(M.seal, x, (pane[0][1] + pane.at(-1)[1]) / 2, surf(x, BELT + 0.2)[2] + 0.001, 0.02, pane.at(-1)[1] - pane[0][1] - 0.02, 0.008, { rx: Math.atan2(s0 - s1, GUT - BELT) * -1 });
    return surf;
  }

  // --- the bed ---------------------------------------------------------------------------------------------------
  // s0..s1 the opening; rail(s) its height; w how wide the rails are; floor height, or cover: a slatted lid instead.
  function bed({ s0, s1, w = 0.09, y, floor = null, cap = M.trim, liner = M.liner, cover = null, slats = 14 }) {
    const out = (s) => side(s, y - 0.02)[0], xi = min(out(s0 + 0.05), out(s1 - 0.05), out((s0 + s1) / 2)) - w, mid = (s0 + s1) / 2, len = s1 - s0;
    // the rail tops, with their caps
    panel(cap, [[s0, 0], [s1, 0], [s1, 1], [s0, 1]], (s, t) => { const xo = out(s) - 0.004, x = mix(xo, xi, t); return [x, y - arcIn((xo - x) / 0.018, 0.014) + 0.002, zs(s)]; }, { out: UP, gu: 0.2, gv: [0.02, 0.05, 0.1, 0.15, 0.2, 0.6], r: 0, th: 0 });
    if (cover) {
      S.box(cover, 0, y - 0.03, zs(mid), 2 * xi, 0.012, len); for (let i = 0; i < slats; i++) S.box(cover, 0, y - 0.017, zs(s0 + ((i + 0.5) * len) / slats), 2 * xi - 0.05, 0.016, len / slats - 0.012, { b: 0.005 });
      for (const sx of both) S.box(M.black, sx * (xi - 0.012), y - 0.014, zs(mid), 0.022, 0.024, len, { b: 0.004 });
      return xi;
    }
    const h = y - floor, wall = (sx) => S.sheet(liner, fine(s0, s1, len / 8).map((s) => [[sx * xi, y - 0.004, zs(s)], [sx * (xi + 0.012), y - 0.05, zs(s)], [sx * (xi + 0.02), y - 0.1, zs(s)], [sx * (xi + 0.02), floor, zs(s)]]), { inside: true, from: [0, floor + 0.2, zs(mid)] });
    for (const sx of both) { wall(sx); for (let i = 0; i < 5; i++) S.box(liner, sx * (xi + 0.012), floor + h * 0.45, zs(mix(s0 + 0.12, s1 - 0.12, i / 4)), 0.016, h * 0.8, 0.07, { b: 0.006 }); S.box(liner, sx * (xi - 0.09), floor + 0.12, zs(arches[1].c), 0.24, 0.27, 2 * v.r + 0.12, { b: 0.05, seg: 3 }); for (const s of [s0 + 0.14, s1 - 0.14]) { S.box(M.black, sx * (xi - 0.004), y - 0.13, zs(s), 0.012, 0.05, 0.05, { b: 0.005 }); S.ring(M.steel, sx * (xi - 0.016), y - 0.14, zs(s), 0.018, 0.005, { axis: "x", n: 14 }); } }
    S.box(liner, 0, floor - 0.01, zs(mid), 2 * xi + 0.05, 0.02, len + 0.02); for (let i = 0; i < 13; i++) S.box(liner, mix(-xi + 0.16, xi - 0.16, i / 12), floor + 0.004, zs(mid), 0.05, 0.014, len - 0.08, { b: 0.005 });
    S.box(liner, 0, floor + h / 2, zs(s0) + 0.006, 2 * xi + 0.04, h, 0.014); for (let i = 0; i < 7; i++) S.box(liner, mix(-xi + 0.12, xi - 0.12, i / 6), floor + h / 2, zs(s0) + 0.014, 0.09, h * 0.84, 0.012, { b: 0.005 });
    return xi;
  }
  // The edge of a panel seen end-on: from the body side in to x = to, at one station.
  const endWall = (m, s, y0, y1, to, dir) => S.sheet(m, fine(y0, y1, 0.05).map((y) => { const p = swollen(s, y); return [[p[0] - 0.002, y, p[2]], [to, y, p[2]]]; }), { two: true, from: [0.6, (y0 + y1) / 2, zs(s) - dir] });

  // --- a door mirror ---------------------------------------------------------------------------------------------
  function mirrors({ s, y, w = 0.22, h = 0.16, out = 0.05, shell = M.gloss, foot: ft = M.black, low = null, amber = true }) {
    for (const sx of both) {
      const x = glX(s, max(y - h / 2, BELT)) + 0.008, X = x + out + w / 2, Y = y, Z = zs(s), ry = sx * 0.14;
      S.box(ft, sx * (x + out / 2), y - h / 2 + 0.012, Z + 0.012, out + 0.09, 0.034, 0.07, { b: 0.012 }); S.box(ft, sx * (x - 0.004), y - h / 2, Z + 0.02, 0.016, 0.07, 0.13, { b: 0.007 });
      S.box(shell, sx * X, Y, Z - 0.004, w, h, 0.1, { b: 0.04, seg: 4, ry }); if (low) S.box(low, sx * X, Y - h * 0.36, Z - 0.002, w * 0.96, h * 0.3, 0.1, { b: 0.028, seg: 3, ry });
      S.box(M.black, sx * X, Y, Z + 0.045, w - 0.012, h - 0.012, 0.008, { b: 0.003, ry }); S.box(M.chrome, sx * X, Y, Z + 0.0505, w - 0.036, h - 0.036, 0.003, { ry }); if (amber) S.box(M.amber, sx * (X + w * 0.3), Y - h * 0.18, Z - 0.053, w * 0.28, 0.01, 0.012, { ry });
    }
  }
  // Raised letters along the body side, each set on the surface where it stands: parts [[text, material], ...], centred on s.
  function sideText(parts, s, y, size, { gapX = size * 0.12, depth = 0.003, surf = side, off = 0.0005 } = {}) {
    const wide = { I: 0.4, 1: 0.7 }, list = parts.flatMap(([w, m]) => [...w].map((ch) => [ch, m, (wide[ch] ?? 0.86) * size * 0.95 + gapX])), all = list.reduce((a, l) => a + l[2], 0);
    for (const sx of both) { let d = -all / 2; for (const [ch, m, w] of list) { const q = s - sx * (d + w / 2), p = surf(q, y), a = surf(q - 0.01, y), b = surf(q + 0.01, y), e = surf(q, y - 0.01), f = surf(q, y + 0.01); d += w; if (ch !== " ") letters(m, ch, [sx * (p[0] + off), y, p[2]], { size, depth, right: [a[0] - b[0], 0, -sx * 0.02], up: [sx * (f[0] - e[0]), 0.02, 0] }); } }
  }
  // Wire mesh behind an opening of the face: on a surface surf(x, y), d behind it.
  function grid(surf, x0, x1, ya, yb, nx, ny, { m = M.trim, d = 0.03, t = 0.0055, slant = 0 } = {}) {
    const at = (x, y) => { const p = surf(x, y); return [p[0], p[1], p[2] + d]; };
    for (let i = 0; i <= nx; i++) { const x = mix(x0, x1, i / nx); S.bar(m, at(x - slant, ya), at(x + slant, yb), t, 0.008, { bev: 0 }); }
    for (let i = 0; i <= ny; i++) { const y = mix(ya, yb, i / ny), n = 8; for (let k = 0; k < n; k++) S.bar(m, at(mix(x0, x1, k / n), y), at(mix(x0, x1, (k + 1) / n), y), t, 0.008, { bev: 0, up: UP }); }
  }
  // The chassis rails and their cross members, kept clear of both ends.
  const rails = (s0, s1, y, x = abs(v.wheels[0].lx) - 0.34) => { for (const sx of both) S.box(M.black, sx * x, y, zs((s0 + s1) / 2), 0.07, 0.11, s1 - s0, { b: 0.01 }); for (const t of [0.02, 0.27, 0.5, 0.74, 0.98]) S.box(M.black, 0, y, zs(mix(s0, s1, t)), 2 * x, 0.07, 0.07, { b: 0.01 }); };
  return { ...P, side, swollen, rails, base, glass, glX, wing, archCut, foot, frontWing, shoulderCap, swell, lip, handle, glasshouse, hair, screen, scr, scrS, post, bon, edgeY, bonnet, lid, cabBack, bed, endWall, mirrors, grid, sideText };
}
