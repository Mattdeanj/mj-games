// Smooth car bodies for the panel kit (panels.mjs): surfaces that a panel can be cut from. Used by the race cars.
//
//   hull   the sides, wrapped round the nose and the tail. side(s, y) is the half width s metres behind the nose at height y;
//          nose(u, y) and tail(u, y) are the same skin followed round the front or the back, u = 0 on the centre line.
//   loft   the wings, doors and bonnet: a section from the sill over the shoulder to the middle, drawn through a few points
//          whose places change along the car. surf(s, v); V(s, y) and Vx(s, x) say where v is for a height or a width.
//   dome   screen, side glass, pillars and roof in one skin. surf(u, t): t climbs from the belt to the gutter (GT) and on over the
//          roof; u goes from the middle of the screen round the side to the middle of the back. at(s, y), atx(x, y) and
//          atr(x, y) find (u, t) for a point seen from the side, the front and the back.
import { mix, clamp, smooth, PI } from "./detail.mjs";
const { cos, sin, abs, max, min, hypot, atan2, sign, floor } = Math;

// a quarter of a rounded box: from the middle of an end (k = 0) to its side (k = 1). [across, along], both 0..1
const quarter = (k, n) => { const a = cos((k * PI) / 2), b = sin((k * PI) / 2), r = (abs(a) ** n + abs(b) ** n) ** (-1 / n); return [r * b, 1 - r * a]; };
const across = (d, n) => (d <= 0 ? 0 : d >= 1 ? 1 : (1 - (1 - d) ** n) ** (1 / n)); // how wide it is, d along from its end
const memo = (f, key) => { const m = new Map(); return (...a) => { const k = key(...a); let r = m.get(k); if (r === undefined) m.set(k, (r = f(...a))); return r; }; };

// width(s, y): the half width with the ends left square. front, back: { at(y): where that end is, D: how far its rounding
// runs along the car, n: 2 round .. 5 square }
export function hull({ zs, width, front, back }) {
  const side = (s, y) => width(s, y) * across((s - front.at(y)) / front.D, front.n) * across((back.at(y) - s) / back.D, back.n);
  const run = (e, dir) => {
    const step = (e.D * PI) / 2;
    const surf = (u, y) => {
      const k = abs(u) / step; let q, s;
      if (k <= 1) { const [a, d] = quarter(k, e.n); q = a; s = e.at(y) + dir * d * e.D; } else { q = 1; s = e.at(y) + dir * (e.D + (k - 1) * step); }
      return [sign(u) * width(s, y) * q, y, zs(s)];
    };
    const us = (s, y) => { const d = (dir * (s - e.at(y))) / e.D; return d >= 1 ? step * (1 + ((d - 1) * e.D) / step) : step * (atan2(across(d, e.n), 1 - max(0, d)) / (PI / 2)); };
    const ux = (x, y) => { let a = 0, b = step; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (surf(m, y)[0] < abs(x)) a = m; else b = m; } return sign(x) * a; };
    return { surf, us, ux };
  };
  const f = run(front, 1), b = run(back, -1);
  return { side, at: (s, y) => [side(s, y), y, zs(s)], nose: f.surf, noseS: f.us, noseX: f.ux, tail: b.surf, tailS: b.us, tailX: b.ux };
}

// points(s): [[x, y, crease 0..1], ...] from the bottom of the side to the centre line. lens: roughly how long each piece
// between them is, so that v runs in metres. after(s, p): a last change to the point (a swelling over a wheel).
export function loft({ zs, points, lens, after = null }) {
  const at = [0]; for (const l of lens) at.push(at.at(-1) + l);
  const END = at.at(-1), N = lens.length;
  const row = memo((s) => {
    const P = points(s), d = P.slice(1).map((p, i) => max(1e-5, hypot(p[0] - P[i][0], p[1] - P[i][1]))), dir = d.map((l, i) => [(P[i + 1][0] - P[i][0]) / l, (P[i + 1][1] - P[i][1]) / l]);
    const T = P.map((p, i) => {
      if (i === 0) return [dir[0], dir[0]];
      if (i === N) { const e = [-1, 0]; return [e, e]; }
      const w = d[i - 1] + d[i], m = [0, 1].map((k) => (dir[i - 1][k] * d[i] + dir[i][k] * d[i - 1]) / w), c = p[2] || 0;
      return [m.map((x, k) => mix(x, dir[i - 1][k], c)), m.map((x, k) => mix(x, dir[i][k], c))];
    });
    return { P, d, T };
  }, (s) => s.toFixed(5));
  const flat = (s, v) => {
    const { P, d, T } = row(s); let i = 0; while (i < N - 1 && v > at[i + 1]) i++;
    const t = (v - at[i]) / lens[i], t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, (t3 - 2 * t2 + t) * d[i], 3 * t2 - 2 * t3, (t3 - t2) * d[i]], a = P[i], b = P[i + 1], m = T[i][1], n = T[i + 1][0];
    const p = [h[0] * a[0] + h[1] * m[0] + h[2] * b[0] + h[3] * n[0], h[0] * a[1] + h[1] * m[1] + h[2] * b[1] + h[3] * n[1]];
    return after ? after(s, p) : p;
  };
  const surf = (s, v) => { const p = v > END ? flat(s, 2 * END - v).map((q, i) => (i ? q : -q)) : flat(s, v); return [p[0], p[1], zs(s)]; };
  const find = (test) => { let a = 0, b = END; for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (test(m)) a = m; else b = m; } return a; };
  // for a height on the side: looked for below the knot `top` (default: the widest reach of the sides)
  const V = (s, y, top = N) => { let a = 0, b = at[top]; for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (flat(s, m)[1] < y) a = m; else b = m; } return a; };
  const Vx = memo((s, x, from) => { let a = at[from], b = END; for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (flat(s, m)[0] > x) a = m; else b = m; } return a; }, (s, x, f) => s.toFixed(5) + "," + x.toFixed(5) + "," + f);
  // the top seen from above: y for a place x across (either side) and s along
  const top = (from) => (x, s) => { const p = flat(s, Vx(s, abs(x), from)); return [x, p[1], zs(s)]; };
  return { surf, V, Vx: (s, x, from = 0) => Vx(s, x, from), top, at, END, find };
}

// Each of f0, f1 (where the middle of the screen stands), b0, b1 (the middle of the back), X (half width) is given as [at the
// belt, at the gutter], and so are DF, DB. belt(s), gut(s): heights. DF, DB: how far the rounding at front and back runs. crown: how high the roof
// rises above the gutter, p: how flat its middle is, mid: where along the car its highest point is.
export function dome({ zs, f, b, X, xs = () => 1, belt, gut, DF = [0.5, 0.36], DB = [0.5, 0.36], nF = 2.6, nB = 2.6, crown = 0.06, p = 2.6, mid, bowX = 0.012 }) {
  const GT = 0.4, RT = 0.6; // the gutter's t, and how much t the roof takes from there to its middle
  const lerp = (q, k) => mix(q[0], q[1], k);
  const ring = (u, k) => {
    const s0 = lerp(f, k), s1 = lerp(b, k), df = lerp(DF, k), db = lerp(DB, k), W = lerp(X, k) + bowX * 4 * k * (1 - k), a = abs(u); let x, s;
    if (a <= 1) { const [q, d] = quarter(a, nF); x = q; s = s0 + d * df; } else if (a <= 2) { x = 1; s = mix(s0 + df, s1 - db, a - 1); } else { const [q, d] = quarter(3 - a, nB); x = q; s = s1 - d * db; }
    return [(u < 0 ? -1 : 1) * x * W * xs(s, k), s]; // (past u = 3 the quarter itself turns negative: the other side of the back)
  };
  const surf = (u, t) => {
    if (t <= GT) { const k = t / GT, [x, s] = ring(u, k); return [x, mix(belt(s), gut(s), k), zs(s)]; }
    const r = 1 - (t - GT) / RT, [x, s] = ring(u, 1), sm = mid ?? (lerp(f, 1) + lerp(b, 1)) / 2, g = gut(s), top = gut(sm) + crown;
    return [x * r, g + (top - g) * (1 - abs(r) ** p), zs(sm + (s - sm) * r)];
  };
  const F = zs(0);
  const solve = (g, want, u, t) => { for (let i = 0; i < 30; i++) { const e = 1e-4, a = g(u, t), r0 = want[0] - a[0], r1 = want[1] - a[1]; if (abs(r0) + abs(r1) < 1e-7) break; const du = g(u + e, t), dt = g(u, t + e), A = (du[0] - a[0]) / e, B = (dt[0] - a[0]) / e, C = (du[1] - a[1]) / e, D = (dt[1] - a[1]) / e, det = A * D - B * C || 1e-9; u += clamp((r0 * D - B * r1) / det, -0.15, 0.15); t = clamp(t + clamp((A * r1 - C * r0) / det, -0.08, 0.08), -0.05, GT * 1.02); } const q = g(u, t); if (hypot(q[0] - want[0], q[1] - want[1]) > 0.004) console.warn("  !! no place on the cabin for " + want.map((x) => x.toFixed(2)) + " (got " + q.slice(0, 2).map((x) => x.toFixed(2)) + ")"); return [u, t]; };
  return {
    surf, GT, END: GT + RT,
    at: (s, y, u = 1.5) => solve((a, b) => { const p = surf(a, b); return [p[2] - F, p[1]]; }, [s, y], u, GT / 2),
    atx: (x, y) => solve((a, b) => surf(a, b).slice(0, 2), [x, y], sign(x) * 0.5, GT / 2),
    atr: (x, y) => solve((a, b) => surf(a, b).slice(0, 2), [x, y], x < 0 ? 3.5 : 2.5, GT / 2),
  };
}

// The distance of a place on the side from the edge of the nearest wheel arch, near enough (0 on it, more outside).
export const fromArch = (arches, r) => (s, y) => { let d = 9; for (const a of arches) { const p = abs(s - a.c) / a.W, q = max(0, y - r) / a.H; d = min(d, ((p ** a.n + q ** a.n) ** (1 / a.n) - 1) * (a.W + a.H) * 0.5); } return d; };
// The edge of arch i as points [s, y], d metres out from it, from its front foot to its back one, kept where keep(s, y). Below
// the axle it runs straight down.
export const archLine = (c, i, d = 0, keep = () => true, n = 40) => {
  const a = c.arches[i], r = c.v.r, legs = [0, 1, 2, 3, 4].map((k) => 0.1 + (k * (r - 0.1)) / 5), arc = Array.from({ length: n + 1 }, (_, k) => c.archPt(a, (k / n) * PI)).map(([s, y]) => { const u = [s - a.c, y - r], l = hypot(...u); return [s + (u[0] / l) * d, y + (u[1] / l) * d]; });
  return [...legs.map((y) => [a.c - a.W - d, y]), ...arc, ...legs.slice().reverse().map((y) => [a.c + a.W + d, y])].filter(([s, y]) => keep(s, y));
};

const dense = (p, step = 0.05) => p.flatMap((a, i) => { if (i === p.length - 1) return [a]; const b = p[i + 1], n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n }, (_, k) => [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); });
export { dense };
const ring = (p, step) => dense([...p, p[0]], step).slice(0, -1);
// The cabin's skin cut from a dome: one painted (or black) panel for the right half, with the screen, the back window and the
// side windows cut out of it, their glass and their rubbers. screen and back: the right half of the opening as [x, y] from its
// foot on the centre line round to its top there. sides: [{ o: outline as [s, y], glass }]. foot: t of the skin's lower edge.
export function cabin(S, P, D, { paint, seal, glass, inner = null, screen, back = null, backGlass = glass, sides = [], foot = 0, gu = 0.1, gv = 0.05, roofGv = 0.07, th = 0.02, seals = 0.008, black = null, blackW = 0.03 }) {
  const UP = [0.3, 1, 0], POLE = D.END - 0.004, sc = dense(screen).map(([x, y]) => D.atx(x, y)), bk = back ? dense(back).map(([x, y]) => D.atr(x, y)) : null;
  sc[0][0] = 0; sc.at(-1)[0] = 0; if (bk) { bk[0][0] = 3; bk.at(-1)[0] = 3; }
  const wins = sides.map((w) => ({ ...w, uv: ring(w.o).map(([s, y]) => D.at(s, y, w.u)) }));
  const t = [...Array.from({ length: Math.ceil(D.GT / gv) }, (_, i) => i * gv), D.GT - 0.02, D.GT - 0.008, D.GT + 0.006, D.GT + 0.018, D.GT + 0.035, D.GT + 0.06, D.GT + 0.1, ...Array.from({ length: 8 }, (_, i) => D.GT + 0.1 + (i + 1) * roofGv)];
  const o = { two: true, out: UP, gu, gv: t, th, r: 0.003, rs: 1 };
  P.panel(paint, [[0, foot], [3, foot], ...(bk || []), [3, POLE], [0, POLE], ...sc.slice().reverse()], D.surf, { ...o, holes: wins.map((w) => w.uv), back: inner });
  { const c = D.surf(0, D.END - 0.001); S.disc(paint, 0, c[1] - 0.0022, c[2], 0.012, 0.004, { axis: "y", n: 10 }); }
  // glass, a little inside the skin, and the rubber round it
  const half = (h) => [...h.map((q) => q), ...h.slice(1, -1).reverse()];
  const whole = (h, mid) => [...h, ...h.slice(1, -1).reverse().map(([u, tt]) => [2 * mid - u, tt])];
  const one = { two: false, gu: 0.09, gv: 0.05 };
  for (const [h, mid, g] of [[sc, 0, glass], ...(bk ? [[bk, 3, backGlass]] : [])]) {
    const w = whole(h, mid), out = mid ? [0, 1, 1] : [0, 1, -1]; P.panel(g, w, D.surf, { ...one, out, th: 0, r: 0, lift: -0.004 });
    if (black) P.panel(black, w, D.surf, { ...one, out, holes: [inset(w, blackW)], th: 0, r: 0, lift: -0.0025 });
    P.band(seal, w, D.surf, seals, 0.001, { ...one, out, lift: -0.001, th: 0.006, r: 0.001 });
  }
  for (const w of wins) { P.panel(w.glass || glass, w.uv, D.surf, { two: true, gu: 0.09, gv: 0.05, th: 0, r: 0, lift: -0.004 }); P.band(seal, w.uv, D.surf, seals, 0.001, { two: true, gu: 0.09, gv: 0.05, lift: w.sealLift ?? 0.001, th: 0.008, r: 0.001 }); }
  return { screen: sc, back: bk, wins };
}
function inset(p, d) { const c = p.reduce((q, a) => [q[0] + a[0] / p.length, q[1] + a[1] / p.length], [0, 0]); let ar = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; ar += a[0] * b[1] - b[0] * a[1]; } const g = ar > 0 ? 1 : -1; return p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], t = [b[0] - a[0], b[1] - a[1]], l = hypot(...t) || 1; return [q[0] - (g * t[1] / l) * d, q[1] + (g * t[0] / l) * d]; }); }
// Letters that follow a curved side: each stands on its own spot. place(k) gives { p, right, up } k metres along the line.
export function write(P, m, text, place, { size = 0.05, depth = 0.003, gapX = 0.004, widths = 0.72 } = {}) {
  const adv = [...text].map((ch) => (ch === " " ? 0.32 : /[I1.\-]/.test(ch) ? 0.36 : /[MW]/.test(ch) ? 0.95 : widths) * size + gapX), total = adv.reduce((a, b) => a + b, 0); let x = -total / 2;
  [...text].forEach((ch, i) => { if (ch !== " ") { const q = place(x + adv[i] / 2); P.letters(m, ch, q.p, { size, depth, right: q.right, up: q.up || [0, 1, 0] }); } x += adv[i]; });
}

// Where the foot of a dome stands: its half width s metres back.
export const footOf = (D, zs, t = 0) => (s) => { let a = 0, b = 3; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (D.surf(m, t)[2] < zs(s)) a = m; else b = m; } return D.surf(a, t)[0]; };
// The dark behind the panels, seen through the gaps between them, and the cabin's own side of it. It also throws the car's
// shadow, which the game takes from faces that look away from the sun. v1(s): how far up and over it goes.
export function liner(c, Lf, s0, s1, v1, { deep = 0.022, inner = [1, 0], mid = false } = {}) {
  const { S, M, zs, arches, v } = c, n = Math.ceil((s1 - s0) / 0.05), low = (s) => { for (const a of arches) { const p = abs(s - a.c) / a.W; if (p < 1.02) return v.r + a.H * (1 - min(1, p) ** a.n) ** (1 / a.n) + 0.012; } return 0; };
  const row = (s, d) => { const y = low(s), a = y > Lf.surf(s, 0)[1] ? Lf.V(s, y, 4) : 0, b = v1(s); return Array.from({ length: 11 }, (_, i) => { const w = mix(a, b, i / 10), p = Lf.surf(s, w), q = Lf.surf(s, w + 0.004), l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [max(0, p[0] - ((q[1] - p[1]) / l) * d), p[1] + ((q[0] - p[0]) / l) * d, p[2]]; }); };
  const rows = (d, a = s0, b = s1) => Array.from({ length: n + 1 }, (_, i) => row(mix(a, b, i / n), d));
  S.sheet(M.black, rows(deep), { two: true, from: [0, 0.4, zs((s0 + s1) / 2)] });
  S.sheet(M.black, rows(deep + 0.004), { two: true, inside: true, from: [0, 0.4, zs((s0 + s1) / 2)] });
}
// The inside of a two-seat car: floor, door cards, dash, wheel and two bucket seats a driver fits in. All s are metres behind the
// nose. floor, cushion: heights. wheel: [x, y, s]. face: s of the backrest's face just above the cushion. rake: its lean.
export function cockpit(c, { s0, s1, floor, cushion, wheel, face, rake = 0.4, seatX = abs(wheel[0]), door, dashY, dashHalf, trim = c.M.cabin, soft = c.M.leather, shell = c.M.black, belts = null, cage = null, headY = null, wheelRad = 0.175, screenM = c.M.black, passenger = true, dash = true }) {
  const { S, M, zs } = c, both = [-1, 1], n = Math.ceil((s1 - s0) / 0.12), dx = (s, y) => { const q = door(s, y); return Array.isArray(q) ? q[0] : q; };
  S.box(M.cabin, 0, floor - 0.015, zs((s0 + s1) / 2), 2 * dx((s0 + s1) / 2, floor + 0.1) - 0.02, 0.03, s1 - s0);
  S.sheet(trim, Array.from({ length: n + 1 }, (_, i) => { const s = mix(s0, s1, i / n); return Array.from({ length: 7 }, (_, k) => { const y = mix(floor, 1, k / 6), q = door(s, y); return Array.isArray(q) ? [q[0], q[1], zs(s)] : [q, mix(floor, dashY, k / 6), zs(s)]; }); }), { two: true, inside: true, from: [0, 0.9, zs((s0 + s1) / 2)] });
  S.box(M.cabin, 0, (floor + dashY) / 2 - 0.02, zs(s1), 2 * dx(s1, floor + 0.2) - 0.34, dashY - floor, 0.03); S.box(M.cabin, 0, (floor + dashY) / 2, zs(s0 + 0.02), 2 * dashHalf, dashY - floor, 0.04);
  // tunnel, its console, the lever
  const ws = wheel[2]; S.box(trim, 0, floor + 0.12, zs((ws + s1) / 2 - 0.05), 0.24, 0.26, s1 - ws + 0.2, { b: 0.03 }); S.box(shell, 0, floor + 0.256, zs(ws + 0.22), 0.17, 0.02, 0.5, { b: 0.006 }); S.rod(M.steel, [0, floor + 0.25, zs(ws + 0.12)], [0, floor + 0.36, zs(ws + 0.1)], 0.008); S.ball(shell, 0, floor + 0.375, zs(ws + 0.098), 0.022, { n: 12 });
  if (dash) {
    const d0 = s0 + 0.02, d1 = ws - 0.19, prof = [[d0, dashY], [mix(d0, d1, 0.55), dashY + 0.004], [d1 - 0.02, dashY - 0.02], [d1, dashY - 0.05], [d1 - 0.012, dashY - 0.11], [d1 - 0.05, dashY - 0.16], [d1 - 0.12, dashY - 0.25]];
    S.sheet(soft, [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((k) => prof.map(([s, y]) => [k * dashHalf, y, zs(s - 0.1 * k * k)])), { from: [0, dashY - 0.3, zs(s0)] });
    S.box(shell, wheel[0], dashY + 0.012, zs(d1 - 0.08), 0.34, 0.07, 0.2, { b: 0.03, seg: 3 }); S.box(screenM, wheel[0], dashY - 0.004, zs(d1 + 0.012), 0.28, 0.075, 0.02, { rx: -0.2 }); for (const x of [-0.07, 0, 0.07]) S.ring(M.steel, wheel[0] + x, dashY - 0.002, zs(d1 + 0.024), 0.03, 0.0025, { n: 20, k: 4 });
    S.box(screenM, 0, dashY - 0.08, zs(d1 + 0.012), 0.24, 0.1, 0.02, { b: 0.006, rx: -0.2 }); for (const x of [-dashHalf * 0.86, -0.16, 0.16, dashHalf * 0.86]) S.box(shell, x, dashY - 0.055, zs(d1 - (abs(x) > 0.3 ? 0.07 : 0)), 0.09, 0.045, 0.02, { b: 0.008 });
  }
  S.steering([wheel[0], wheel[1], zs(ws)], { rad: wheelRad });
  // a bucket: shell, cushion between its bolsters, the back leaning rake, the head piece in one with it
  const up = (h, o = 0) => [cushion + h * cos(rake) + o * sin(rake), face + h * sin(rake) - o * cos(rake)]; // h up the backrest, o out of it toward the wheel
  for (const x of passenger ? [wheel[0], -wheel[0]] : [wheel[0]]) {
    const X = sign(x) * seatX, put = (m, dx, h, o, w, hh, d, b = 0.03) => { const [y, s] = up(h, o); S.box(m, X + dx, y, zs(s), w, hh, d, { b, rx: rake, seg: 3 }); };
    S.box(soft, X, cushion - 0.05, zs(face - 0.23), 0.34, 0.1, 0.48, { b: 0.035, seg: 3, rx: 0.08 }); for (const sx of both) S.box(shell, X + sx * 0.205, cushion - 0.02, zs(face - 0.2), 0.08, 0.17, 0.5, { b: 0.035, seg: 3 });
    S.box(shell, X, (floor + cushion) / 2 - 0.05, zs(face - 0.2), 0.36, max(0.04, cushion - floor - 0.08), 0.46, { b: 0.02 });
    put(soft, 0, 0.27, -0.045, 0.34, 0.58, 0.09); put(shell, 0, 0.3, -0.1, 0.46, 0.66, 0.05); for (const sx of both) { put(shell, sx * 0.205, 0.28, -0.02, 0.075, 0.5, 0.13); put(shell, sx * 0.2, 0.53, -0.04, 0.09, 0.14, 0.1); }
    const hh = headY ?? 0.66; put(shell, 0, hh, -0.075, 0.3, 0.2, 0.07); put(soft, 0, hh, -0.045, 0.2, 0.15, 0.04);
    if (belts) for (const sx of both) { put(belts, sx * 0.075, 0.3, 0.003, 0.05, 0.52, 0.006, 0); S.box(belts, X + sx * 0.12, cushion + 0.004, zs(face - 0.12), 0.05, 0.006, 0.2, { ry: sx * 0.5 }); }
  }
  if (cage) for (const r of cage) S.tube(M.steel === shell ? M.steel : c.cageM || M.steel, r.map(([x, y, s]) => [x, y, zs(s)]), 0.019, { n: 8, two: r.two });
}
// A flat plate following the bottom of a hull's nose (or tail), filled in behind: a splitter or a diffuser. skin: H.nose or
// H.tail; it runs from -u to u round it and stands `out` metres proud.
export function lip(S, m, skin, y, { yb, h, u, out = 0.03, n = 30, bevel = 0.006 }) {
  const e = skin(u, y)[2], pts = Array.from({ length: n + 1 }, (_, i) => mix(-u, u, i / n)).map((k) => { const p = skin(k, y), a = skin(k - 1e-3, y), b = skin(k + 1e-3, y), t = [b[0] - a[0], b[2] - a[2]], l = hypot(...t); let nx = t[1] / l, nz = -t[0] / l; if (nx * p[0] + nz * (p[2] - e) < 0) (nx = -nx), (nz = -nz); return [p[0] + nx * out, p[2] + nz * out]; });
  S.extrude(m, pts, h, { plane: "xz", at: yb, bevel });
}
// The dark behind a bumper: its skin again, d metres further in.
export function behind(S, m, skin, y0, y1, u, zMid, d = 0.06, nu = 16) {
  S.sheet(m, Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: 5 }, (_, j) => { const p = skin(mix(-u, u, i / nu), mix(y0, y1, j / 4)), l = hypot(p[0], p[2] - zMid); return [p[0] * (1 - d / l), p[1], p[2] - ((p[2] - zMid) * d) / l]; })), { from: [0, (y0 + y1) / 2, zMid] });
}
// A wing's section, chord c: [along (nose at 0), up], cambered so that it pushes down.
export const airfoil = (ch, th = 0.12, camber = 0.05, n = 12) => { const up = [], lo = []; for (let i = 0; i <= n; i++) { const x = max(0, 0.5 - 0.5 * cos((i / n) * PI)), t = 5 * th * (0.2969 * x ** 0.5 - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4), z = -camber * 4 * x * (1 - x); up.push([x * ch, (z + t) * ch]); lo.push([x * ch, (z - t) * ch]); } return [...up, ...lo.slice(1, -1).reverse()]; };
// That section run across the car from -half to half, its nose at [s, y], turned up behind by `tilt`. bend(x): [along, up], how
// far it moves on the way across.
export function plane(S, m, zs, half, s, y, sec, tilt = 0, bend = null, n = bend ? 16 : 1) {
  const cs = cos(tilt), sn = sin(tilt), o = [...sec, sec[0]], at = (x) => { const [ds, dy] = bend ? bend(x) : [0, 0]; return o.map(([a, b]) => [x, y + dy + a * sn + b * cs, zs(s + ds + a * cs - b * sn)]); };
  S.sheet(m, Array.from({ length: n + 1 }, (_, i) => at(mix(-half, half, i / n))), { from: [0, y + sec[0][0] * sn, zs(s + 0.4 * sec[Math.floor(sec.length / 2)][0] * cs)] });
  for (const x of [-half, half]) { const r = at(x), h = Math.floor(r.length / 2), rows = Array.from({ length: h + 1 }, (_, i) => [r[i], r[r.length - 1 - i]]); S.sheet(m, rows, { from: [0, r[0][1], r[0][2]] }); }
}
// Underneath: the flat floor between the wheels, narrower beside them, and the belly at the height the game drives it at.
export function under(c, { s0, s1, half, y, engine = true }) {
  const { S, M, zs, arches, v } = c, [a, b] = arches, mid = (a.c + b.c) / 2, inX = abs(v.wheels[0].lx) - 0.2;
  S.box(M.black, 0, y + 0.012, zs((a.c + a.W + b.c - b.W) / 2), 2 * half, 0.024, b.c - b.W - a.c - a.W - 0.04); S.box(M.black, 0, y + 0.06, zs((s0 + a.c + a.W) / 2), 2 * inX, 0.03, a.c + a.W - s0); S.box(M.black, 0, y + 0.08, zs((b.c - b.W + s1) / 2), 2 * inX, 0.03, s1 - b.c + b.W);
  S.box(M.trim, 0, v.hBelly + 0.012, zs(mid), 0.6, 0.024, b.c - a.c - a.W - b.W - 0.2, { b: 0.004 }); S.box(M.black, 0, (v.hBelly + y) / 2 + 0.01, zs(mid), 0.5, y - v.hBelly + 0.02, 0.9);
  for (const [w, e] of [[a, 0], [b, 1]]) for (const dy of [-0.05, 0.08]) S.rod(M.steel, [inX - 0.06, v.r + dy, zs(w.c + (dy > 0 ? 0.1 : -0.08))], [abs(v.wheels[e * 2].lx) - 0.05, v.r + dy * 0.8, zs(w.c)], 0.013, { n: 6, two: true });
}
// Boxed arches: a flat band w wide standing h proud of the side round arch i, with its edges broken, as a piece of its own.
// skin(s, y) is the side. bands: [{ m, lo(s), hi(s) }] are painted colours that carry on across it.
export function boxed(c, i, skin, m, { h = 0.06, w = 0.08, run = 0.028, bands = [], foot = 0.3, n = 44 } = {}) {
  const { S, zs } = c, a = c.arches[i], rows = (d) => archLine(c, i, d, () => true, n), mid = [0, 0.95, zs(a.c)];
  const prof = [[0, -0.04], [0, h - 0.007], [0.0015, h - 0.002], [0.007, h], [w - 0.012, h], [w - 0.003, h - 0.003], [w + 0.002, h - 0.01], [w + run * 0.75, 0.006], [w + run, -0.004]];
  const at = ([s, y], o) => { const p = skin(s, max(y, 0.2)); return [p[0] + o, y, zs(s)]; };
  const all = prof.map(([d, o]) => rows(d + 0.002).map(([s, y]) => at([s, max(y, foot)], o)));
  S.sheet(m, all, { two: true, from: mid });
  // its ends, closed below
  for (const e of [0, -1]) S.sheet(m, all.slice(1, -1).map((r) => { const q = r.at(e); return [q, [q[0] > 0.1 ? skin(a.c, 0.4)[0] - 0.04 : 0, q[1], q[2]]]; }), { two: true, inside: false, from: [0.8, 1, zs(a.c)] });
  for (const b of bands) for (const side of [0, 1]) {
    const cells = seqd(5, (k) => { const line = rows(mix(0.009, w - 0.012, k / 4)), half = side ? line.slice(line.length >> 1).reverse() : line.slice(0, (line.length >> 1) + 1), cut = (f) => { for (let q = 1; q < half.length; q++) { const A = half[q - 1], B = half[q], u = A[1] - f(A[0]), v = B[1] - f(B[0]); if (u < 0 && v >= 0) { const e = u / (u - v); return q - 1 + e; } } return half[0][1] >= f(half[0][0]) ? 0 : half.length - 1; };
      const end = half.length * 0.8, lo = min(end, cut(b.lo)), hi = max(lo, min(end, cut(b.hi))); return seqd(9, (z) => { const q = mix(lo, hi, z / 8), f = min(half.length - 2, floor(q)), A = half[f], B = half[f + 1]; return at([mix(A[0], B[0], q - f), max(foot, mix(A[1], B[1], q - f))], h + 0.0012); }); });
    if (hypot(...[0, 1, 2].map((k) => cells[2][0][k] - cells[2][8][k])) > 0.01) S.sheet(b.m, cells, { two: true, from: [0, 0.6, zs(a.c)] });
  }
}
const seqd = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// A painted band on a side: from s0 to s1 between two lines lo(s) and hi(s), kept clear of the arches, given to panel() as
// [s, V] outlines (more than one where a wheel cuts it).
export function stripe({ arches, v }, Lf, s0, s1, lo, hi, { clear = 0.012, least = 0.012, knot = 4, step = 0.04 } = {}) {
  const arch = (s) => { for (const a of arches) { const p = abs(s - a.c) / (a.W + clear); if (p < 1) return v.r + (a.H + clear) * (1 - p ** a.n) ** (1 / a.n); } return 0; };
  const n = Math.ceil((s1 - s0) / step), out = []; let run = [];
  for (let i = 0; i <= n; i++) { const s = mix(s0, s1, i / n), a = max(lo(s), arch(s)), b = hi(s); if (b - a > least) run.push([s, Lf.V(s, a, knot), Lf.V(s, b, knot)]); else { if (run.length > 1) out.push(run); run = []; } }
  if (run.length > 1) out.push(run);
  return out.map((q) => [...q.map(([s, a]) => [s, a]), ...q.slice().reverse().map(([s, , b]) => [s, b])]);
}
