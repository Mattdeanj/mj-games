// Shapes the five classic 4x4s share (rigs/willys-mb, toyota-fj40, chevy-k5, toyota-older, humvee), on panels.mjs:
// smooth paths by length, surfaces that wrap a corner or roll over a bonnet's edge, wings swept along a path, lamps,
// windows with their rubbers, hinges, plates, wipers and gauges. Stations s are metres back from the nose, as in truck.mjs.
import * as T from "three";
import { mix, clamp, smooth, seq, circle, rect, fillet, PI } from "./detail.mjs";
import { panels, thrifty, grow } from "./panels.mjs";
const { sin, cos, abs, sqrt, min, max, hypot, ceil } = Math;

// A smooth curve through corners [[a, b, radius], ...], read by its length: { len, at(t) => [a, b], find(k, v) }.
export function path(pts, rad = 0.05, step = 0.03) {
  const f = fillet(pts, rad, 8, true), knots = [f[0]];
  for (let i = 1; i < f.length; i++) { const a = knots.at(-1), b = f[i], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue; const n = l > 0.1 ? ceil(l / step) : 1; for (let k = 1; k <= n; k++) knots.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); }
  const c = new T.CatmullRomCurve3(knots.map((p) => new T.Vector3(p[0], p[1], 0)), false, "centripetal"); c.arcLengthDivisions = knots.length * 8;
  const len = c.getLength(), memo = new Map();
  const at = (t) => {
    if (t < 0 || t > len) { const e = t < 0 ? 0 : len, d = at(t < 0 ? 1e-3 : len - 1e-3), p = at(e), k = (t < 0 ? t : len - t) / 1e-3; return [p[0] + (d[0] - p[0]) * k, p[1] + (d[1] - p[1]) * k]; }
    const k = t.toFixed(6); let p = memo.get(k); if (!p) { const q = c.getPointAt(t / len); memo.set(k, (p = [q.x, q.y])); } return p;
  };
  // the length at which coordinate k (0 or 1) reaches v, on a run where it only grows or only falls
  const find = (k, v, a = 0, b = len) => { const up = at(b)[k] > at(a)[k]; for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (at(m)[k] < v === up) a = m; else b = m; } return a; };
  return { len, at, find };
}

export function classic(c) {
  const { S, M, v, zs, arches, archPt } = c, K = panels(S), { panel, band, gap, letters } = K; thrifty(S);
  const FW = [0, 0, -1], BK = [0, 0, 1], UP = [0, 1, 0], both = [-1, 1];
  // points of wheel arch i above the sill heights y0 (its front foot) and y1 (its back foot), front to back
  const cut = (i, y0, y1 = y0, n = 40) => { const a = arches[i], p = seq(n + 1, (k) => archPt(a, (k / n) * PI)); return p.filter(([s, y]) => y > (s < a.c ? y0 : y1) + 0.004); };
  // the outline of a side panel with a wheel arch in its bottom edge
  const sill = (s0, s1, y0, y1 = y0, i = null) => [[s0, y0], ...(i === null ? [] : cut(i, y0, y1).length ? [[footS(i, y0, 0), y0], ...cut(i, y0, y1), [footS(i, y1, 1), y1]] : []), [s1, y1]];
  const footS = (i, y, end) => { const a = arches[i]; let lo = 0, hi = PI / 2; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (archPt(a, end ? PI - m : m)[1] < y) lo = m; else hi = m; } return archPt(a, end ? PI - lo : lo)[0]; };
  // A body side that turns the back corner: u runs along the side to s1, round radius R, then in along the tail.
  const wrap = (X, s1, R, Zb = () => 0) => (u, y) => { const x = typeof X === "function" ? X(u, y) : X, d = u - (s1 - R); if (d <= 0) return [x, y, zs(u) + Zb(y)]; const a = d / R; return a < PI / 2 ? [x - R + R * cos(a), y, zs(s1 - R + R * sin(a)) + Zb(y)] : [x - R - (d - (R * PI) / 2), y, zs(s1) + Zb(y)]; };
  // A bonnet: (u across, s). w(s) half width, h(s) height at the middle, R the rolled edge, crown the fall to the edge.
  const bonnet = ({ w, h, R = 0.05, crown = 0.02, s0, nose = 0.05, dip = nose, bump = null }) => (u, s) => {
    const W = w(s), f = W - R, a = abs(u), e = clamp((s - s0) / nose), d = dip * (1 - sqrt(max(0, 1 - (1 - e) ** 2))), yc = h(s) - d; let x, y;
    if (a < f) { x = a; y = yc - crown * (a / f) ** 2 + (bump ? bump(a, s) : 0); } else { const t = min((a - f) / R, 1.5); x = f + R * sin(t); y = yc - crown - R * (1 - cos(t)); const rest = a - f - 1.5 * R; if (rest > 0) { y -= rest; x += rest * 0.05; } }
    return [u < 0 ? -x : x, y, zs(s)];
  };
  // A wing swept along a path [s, y] seen from the side: u along it, v from its inner edge out, over a rolled edge of radius R and down a skirt.
  function wing(m, pts, { xin, xout, R = 0.03, skirt = 0.06, crown = 0.006, rad = 0.2, th = 0.012, back = M.black, gu = 0.04, u0 = 0, u1 = null, xi = null, taper = null } = {}) {
    const P = path(pts, rad), arc = (R * PI) / 2, surf = (u, t) => {
      const p = P.at(u), q = P.at(u + 1e-3), l = hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], X0 = xi ? xi(p[0]) : xin, X1 = taper ? taper(p[0]) : xout, flat = X1 - R - X0; let x, d;
      const k = (t / T1) * (flat + arc + skirt);
      if (k < flat) { x = X0 + k; d = -crown * sin((PI * k) / flat); } else if (k < flat + arc) { const a = (k - flat) / R; x = X0 + flat + R * sin(a); d = R * (1 - cos(a)); } else { x = X1; d = R + k - flat - arc; }
      return [x, p[1] + n[1] * d, zs(p[0] + n[0] * d)];
    }, T1 = xout - R - xin + arc + skirt, f = xout - R - xin, e = u1 ?? P.len;
    panel(m, [[u0, 0], [e, 0], [e, T1], [u0, T1]], surf, { out: [0.45, 1, 0], th, r: 0.003, gu, gv: [f * 0.25, f * 0.5, f * 0.75, ...seq(6, (i) => f + (arc * i) / 5), f + arc + skirt / 2], back });
    return { P, surf, T1, f, arc };
  }
  // A strip swept round wheel arch i: profile [[out from the edge, proud of the side], ...]; X(s, y) is the side.
  function lip(m, i, prof, X, { y0, y1 = y0, n = 44, ends = true } = {}) {
    const a = arches[i], rows = [], lo = 0.004;
    for (let k = 0; k <= n; k++) {
      const phi = mix(lo, 1 - lo, k / n) * PI, [s, y] = archPt(a, phi), p0 = archPt(a, phi - 1e-3), p1 = archPt(a, phi + 1e-3); let ns = -(p1[1] - p0[1]), ny = p1[0] - p0[0]; const l = hypot(ns, ny); ns /= l; ny /= l; if (ns * (s - a.c) + ny * (y - v.r) < 0) (ns = -ns), (ny = -ny);
      if (y < (s < a.c ? y0 : y1)) continue; rows.push(prof.map(([u, w]) => { const ss = s + ns * u, yy = y + ny * u; return [X(ss, yy) + w, yy, zs(ss)]; }));
    }
    S.sheet(m, rows, { two: true, from: [0.3, v.r, zs(a.c)] });
    if (ends) for (const e of [rows[0], rows.at(-1)]) cap(m, e);
    return rows;
  }
  // close a swept strip's end, seen from both sides
  function cap(m, e) { const g = [], q = e.reduce((t, p) => t.map((x, k) => x + p[k] / e.length), [0, 0, 0]); for (let k = 0; k < e.length - 1; k++) g.push(...q, ...e[k], ...e[k + 1], ...q, ...e[k + 1], ...e[k]); const G = new T.BufferGeometry(); G.setAttribute("position", new T.Float32BufferAttribute(g, 3)); G.computeVertexNormals(); S.both(m, G); }
  // Glass in its rubber. m the glass, seal the rubber, w its width.
  function pane(m, o, surf, { out = [1, 0, 0], two = true, seal = M.seal, w = 0.014, lift = 0.004, deep = 0.01, g = 9, r = 0.004, over = 0.005 } = {}) { band(seal, o, surf, w, over, { out, two, lift, r, gu: g, gv: g }); panel(m, o, surf, { out, two, th: 0, r: 0, lift: -deep, gu: g, gv: g }); }
  // A round sealed-beam lamp facing along z: a bright ring, a deep bowl behind ribbed domed glass, the bulb's shield.
  function lamp(x, y, z, q, { ring = M.chrome, two = true, ribs = 9, t = 0.0055, glow = M.day } = {}) {
    if (ring) S.ring(ring, x, y, z + 0.002, q + t * 0.7, t, { n: 36, k: 6, two });
    const g = new T.LatheGeometry(seq(8, (i) => { const k = i / 7; return new T.Vector2(q * (0.12 + 0.88 * k), z + 0.05 * (1 - k * k)); }), 32).rotateX(PI / 2), N = g.attributes.normal; let d = 0; for (let i = 0; i < N.count; i++) d += N.getZ(i);
    if (d > 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
    (two ? S.both : S.put)(M.bowl, g, x, y, 0); S.ball(glow, x, y, z + 0.022, q * 0.24, { two, n: 12 }); S.disc(M.bowl, x, y, z + 0.004, q * 0.2, 0.004, { n: 18, two });
    S.ball(M.lens, x, y, z + 0.006, q, { sz: 0.24, two, n: 24 }); for (let i = 0; i < ribs; i++) { const xx = (i - (ribs - 1) / 2) * q * (1.7 / ribs), hh = sqrt(q * q - xx * xx); S.box(M.bowl, x + xx, y, z - 0.0165 + 0.012 * (xx / q) ** 2, 0.0012, hh * 1.5, 0.0015, { two }); }
  }
  // A small round lamp (tail, signal, marker) on a flat face. dir -1 looks forward, 1 back.
  function button(m, x, y, z, q, dir, { base = M.trim, two = true, h = 0.012, dome = 0.5 } = {}) { if (base) S.disc(base, x, y, z + dir * h * 0.5, q * 1.18, h, { n: 24, two }); S.ball(m, x, y, z + dir * h, q, { sz: dome, two, n: 18 }); if (base) S.ring(base, x, y, z + dir * (h + 0.001), q, q * 0.09, { n: 24, k: 5, two }); }
  // A moulded rectangular lamp: housing, ribbed coloured lens.
  function block(m, x, y, z, w, h, dir, { base = M.black, two = true, d = 0.02, ribs = 0, b = 0.004 } = {}) { if (base) S.box(base, x, y, z + dir * d * 0.3, w + 0.012, h + 0.012, d * 0.6, { b, two }); S.box(m, x, y, z + dir * d * 0.5, w, h, d, { b, two }); for (let i = 0; i < ribs; i++) S.box(m, x, y - h / 2 + ((i + 0.5) * h) / ribs, z + dir * (d + 0.0005), w * 0.94, 0.0022, 0.002, { two }); }
  // A strap hinge on a side: leaf either side of the pin at s, bolts through it. X(s, y) is the side.
  function hinge(m, X, s, y, { l0 = 0.05, l1 = 0.09, h = 0.046, t = 0.01, pin = 0.0095, bolts = M.hub || M.steel } = {}) {
    const x = X(s, y); S.box(m, x + t / 2, y, zs(s + l1 / 2 + 0.006), t, h, l1, { b: 0.003, two: true }); S.box(m, x + t / 2, y, zs(s - l0 / 2 - 0.004), t, h * 1.08, l0, { b: 0.003, two: true }); S.rod(m, [x + t, y - h * 0.65, zs(s)], [x + t, y + h * 0.65, zs(s)], pin, { n: 10, two: true });
    for (const d of [l1 * 0.35, l1 * 0.8, -l0 * 0.6]) S.disc(bolts, x + t + 0.001, y, zs(s + d), 0.0058, 0.004, { axis: "x", n: 8, two: true });
  }
  // A number plate, read from outside. dir -1 on the nose, 1 on the tail.
  function plate(m, text, dir, x, y, z, { w = 0.305, h = 0.152, size = 0.062, ink = M.black, gapX = 0.004 } = {}) { S.box(m, x, y, z, w, h, 0.004, { b: 0.0015 }); S.box(ink, x, y, z + dir * 0.0005, w - 0.012, h - 0.012, 0.004); S.box(m, x, y, z + dir * 0.0008, w - 0.017, h - 0.017, 0.004); letters(ink, text, [x, y, z + dir * 0.0028], { size, depth: 0.0012, gapX, right: [dir, 0, 0] }); for (const sx of both) S.disc(M.steel, x + sx * w * 0.36, y + h * 0.4, z + dir * 0.004, 0.005, 0.003, { n: 8 }); }
  // A wiper on a screen given by z = Z(y): pivot, arm end (the blade's middle), blade half length and lean.
  function wiper(Z, [px, py], [bx, by], { half = 0.19, lean = 0.05, off = 0.012, m = M.black } = {}) { const n = (x, y, o) => [x, y, Z(y) - o]; S.disc(m, px, py, Z(py) - off, 0.013, 0.026, { n: 12 }); S.rod(m, n(px, py, off + 0.014), n(bx, by, off + 0.01), 0.005, { n: 6 }); S.bar(m, n(bx - lean, by - half, off), n(bx + lean, by + half, off), 0.008, 0.015, { bev: 0 }); }
  // Round gauges on a panel facing back: [[x, y, radius], ...] at depth z.
  function gauges(list, z, face = M.black, ring = M.steel) { for (const [x, y, q] of list) { S.disc(face, x, y, z + 0.004, q, 0.008, { n: 20 }); S.ring(ring, x, y, z + 0.008, q, 0.0025, { n: 20, k: 5 }); S.box(M.ink || M.chrome, x - q * 0.25, y + q * 0.2, z + 0.0095, q * 0.75, 0.0025, 0.001, { rz: -0.7 }); for (let i = 0; i < 7; i++) { const a = -0.6 + (i * (PI + 1.2)) / 6; S.box(M.ink || M.chrome, x + q * 0.78 * cos(a), y + q * 0.78 * sin(a), z + 0.0088, q * 0.16, 0.002, 0.001, { rz: a }); } } }
  // A pressed bumper: its plan is a bar with bent-back ends, its face a profile [[height, how proud], ...]. dir -1 at the nose, 1 at the tail; s its outermost station.
  function bumper(m, { dir, s, yb, h, hw, back = 0.16, R = 0.07, sweep = 0.03, prof, th = 0.02, lift = 0 }) {
    const P = path([[0, 0], [hw * 0.4, 0, 0.3], [hw, sweep, R], [hw + 0.004, sweep + back]], R, 0.05), pr = prof || [[0, -0.02], [0.12, -0.004], [0.3, 0], [0.7, 0], [0.88, -0.004], [1, -0.02]];
    const surf = (u, t) => { const p = P.at(u), q = P.at(u + 1e-3), l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l, ns = -(q[0] - p[0]) / l; let i = 0; while (i < pr.length - 2 && t / h > pr[i + 1][0]) i++; const k = clamp((t / h - pr[i][0]) / (pr[i + 1][0] - pr[i][0])), o = mix(pr[i][1], pr[i + 1][1], k) + lift; return [p[0] + nx * o, yb + t, zs(s) - dir * (p[1] + ns * o)]; };
    panel(m, [[0, 0], [P.len, 0], [P.len, h], [0, h]], surf, { out: [0.6, 0, dir], th, r: 0.0015, gu: [0.02, 0.08, 0.16, 0.24, 0.32, 0.4, 0.5, 0.6, 0.7, ...seq(9, (i) => P.len - back - R * 0.9 + (i * R * 1.2) / 8)], gv: pr.slice(1, -1).map(([k]) => k * h) });
    S.box(M.black, 0, yb + h * 0.36, zs(s) - dir * (0.02 + sweep + 0.03), 2 * hw - 0.12, h * 0.72, 0.09); return { surf, P };
  }
  // A roof over [s0, s1]: half its cross-section as a path from the gutter to the middle line; it eases down at both ends.
  function roof(m, half, s0, s1, { ease = 0.08, drop = 0.03, holes = [], gu = 0.25, ridge = null, lining = M.cabin, gvN = 26, endsOpen = false, bow = 0 } = {}) {
    const P = path(half, 0.05, 0.05), L = P.len, y0 = half[0][1];
    const surf = (s, t) => { const p = P.at(clamp(t, 0, L)), e = clamp(min(s - s0, s1 - s) / ease), d = (1 - sqrt(max(0, 1 - (1 - e) ** 2))) * drop * smooth(0, 0.14, t), b = bow * (((s - (s0 + s1) / 2) / ((s1 - s0) / 2)) ** 2) * smooth(0, 0.14, t); return [p[0], max(p[1] - d - b + (ridge ? ridge(p[0], s) * smooth(s0 + 0.1, s0 + 0.16, s) * smooth(s1 - 0.1, s1 - 0.16, s) : 0), y0), zs(s)]; };
    const e = [0.002, 0.006, 0.013, 0.024, 0.038, 0.056, 0.08, 0.11, 0.16].map((x) => (x * ease) / 0.08);
    panel(m, [[s0, 0], [s1, 0], [s1, L], [s0, L]], surf, { out: [0.5, 1, 0], holes, r: 0.0004, th: 0.003, gu: [...e.map((x) => s0 + x), ...seq(max(1, ceil((s1 - s0) / gu)) - 1, (i) => s0 + ((i + 1) * (s1 - s0)) / ceil((s1 - s0) / gu)), ...e.map((x) => s1 - x).reverse()].sort((a, b) => a - b), gv: seq(gvN - 1, (i) => L * ((i + 1) / gvN) ** 1.35) });
    if (lining) S.sheet(lining, seq(9, (i) => { const s = mix(s0 + 0.04, s1 - 0.03, i / 8), row = [0.02, 0.06, 0.1, 0.16, 0.3, 0.5, L].map((t) => { const p = surf(s, min(t, L)); return [p[0] - 0.026, p[1] - 0.026, p[2]]; }); return [...row.map(([x, y, z]) => [-x, y, z]), ...row.reverse()]; }), { inside: true, from: [0, y0 - 0.4, zs((s0 + s1) / 2)] });
    if (!endsOpen) for (const s of [s0 + 0.003, s1 - 0.003]) { const o = [...seq(13, (i) => { const q = surf(s, L * (i / 12) ** 1.5); return [q[0], q[1] - 0.0015]; }), [0, y0 - 0.001]]; S.extrude(m, [...o, ...o.slice(0, -1).reverse().map(([x, y]) => [-x, y])].filter((p, i, l) => i === 0 || hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-4), 0.005, { at: zs(s) - 0.0025 }); }
    return { surf, P, L };
  }
  // A wheel centre pressed from sheet: a disc with holes, dished toward the hub. Called from a wheel's `face`.
  return { ...K, S, M, FW, BK, UP, both, cut, sill, footS, wrap, bonnet, wing, lip, cap, pane, lamp, button, block, hinge, plate, wiper, gauges, bumper, roof, grow };
}

// A pressed wheel centre for a wheel's `face` function: holes round it, a swage, a flat for the nuts, and a hub drawn on top.
export function pressed({ put, lathe, xf, inR, h, M }, { drum = true, m, holes = [], rise = 0.26, land = 0.6, depth = 0.005, bev = 0.003, nuts = 5, nutR = 0.45, nut, nutH = 0.02, swell = 0.0088 }) {
  const sh = new T.Shape(circle(0, 0, inR + 0.004, 56).map((p) => new T.Vector2(...p))); sh.holes = [...holes.map((o) => new T.Path(o.map((p) => new T.Vector2(...p)))), new T.Path(circle(0, 0, inR * land, 44).map((p) => new T.Vector2(...p)))];
  put(m, new T.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: bev > 0.003 ? 2 : 1 }).rotateY(PI / 2), xf + 0.005 - depth, 0, 0);
  const up = (t) => h * rise * (1 - smooth(land - 0.16, land + 0.03, t)); lathe(m, seq(12, (i) => { const t = mix(0.2, land + 0.05, i / 11); return [inR * t, xf + swell + up(t)]; }), { n: 44, face: "out" });
  if (drum) lathe(M.disc, [[0, xf - 0.02], [inR * 0.66, xf - 0.02], [inR * 0.7, xf - 0.026], [inR * 0.7, xf - 0.085], [inR * 0.74, xf - 0.088], [inR * 0.74, xf - 0.1], [0, xf - 0.1]], { n: 32 }); // these had drum brakes
  const x = xf + up(0) + swell; for (let i = 0; i < nuts; i++) put(nut, new T.CylinderGeometry(0.0095, 0.012, nutH, 6).rotateZ(-PI / 2).translate(x + nutH * 0.4, inR * nutR, 0).rotateX(((i + 0.5) * 2 * PI) / nuts));
  return x; // where the hub sits
}
export const around = (n, f, a0 = 0) => seq(n, (i) => { const a = a0 + (i * 2 * PI) / n; return f(cos(a), sin(a), i, a); });
// A closed outline turned and set on a circle of radius rc at angle a (its own y runs outward).
export const onCircle = (o, rc, a) => o.map(([x, y]) => [(rc + y) * cos(a) - x * sin(a), (rc + y) * sin(a) + x * cos(a)]);
export { T, PI, mix, clamp, smooth, seq, circle, rect, fillet, grow };
