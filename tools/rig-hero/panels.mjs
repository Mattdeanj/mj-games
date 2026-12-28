// Bodywork as a real truck has it: separate panels with thickness, rolled edges, true gaps between them and window
// openings cut through. truck.mjs draws a body as one pressed skin with dark lines printed on it; a rig that sets
// `skin: false` there draws its own body with these. Used by the two Defenders.
//
// A surface is a function (u, v) => [x, y, z]; an outline is drawn in (u, v), in metres along the surface. The panel is
// that outline cut out of the surface, cut into a grid fine enough to follow its curve, with smooth normals taken from
// the surface itself, so a pressed line needs no extra shading.
import * as T from "three";
import fs from "node:fs";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
const { PI, hypot, max, min, ceil, floor, sin, cos, abs } = Math;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const area = (p) => { let t = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; t += a[0] * b[1] - b[0] * a[1]; } return t / 2; };
const tidy = (p) => p.filter((q, i) => { const w = p[(i + p.length - 1) % p.length]; return hypot(q[0] - w[0], q[1] - w[1]) > 2e-4; }).map((q) => [q[0], q[1]]);
// Extra points along the long edges, so an edge follows a curved surface.
const divide = (p, step) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], n = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / step)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); });
// The outward direction at each corner of a counter-clockwise outline, lengthened so that every side moves by the same amount.
const outward = (p) => p.map((q, i) => {
  const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], d0 = [q[0] - a[0], q[1] - a[1]], d1 = [b[0] - q[0], b[1] - q[1]], l0 = hypot(...d0), l1 = hypot(...d1);
  const n0 = [d0[1] / l0, -d0[0] / l0], n1 = [d1[1] / l1, -d1[0] / l1], m = [n0[0] + n1[0], n0[1] + n1[1]], k = 2 / max(0.7, m[0] * m[0] + m[1] * m[1]);
  return [m[0] * k, m[1] * k];
});
// An outline made larger (d > 0) or smaller all round.
export function grow(p, d) { const q = tidy(p), s = area(q) > 0 ? 1 : -1; if (s < 0) q.reverse(); const n = outward(q); return q.map((a, i) => [a[0] + n[i][0] * d, a[1] + n[i][1] * d]); }
const clip = (poly, axis, at, keep) => {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[axis] - at) * keep, db = (b[axis] - at) * keep;
    if (da >= 0) out.push(a);
    if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
};
const lines = (g, lo, hi) => { if (Array.isArray(g)) return [-1e9, ...g.filter((x) => x > lo + 1e-4 && x < hi - 1e-4).sort((a, b) => a - b), 1e9]; const out = [-1e9]; for (let x = ceil(lo / g) * g; x < hi - 1e-4; x += g) if (x > lo + 1e-4) out.push(x); return [...out, 1e9]; };

// A rig drawn in this much detail has hundreds of small boxes: one facet on an edge is enough, and none on the thinnest.
export function thrifty(S) { const box = S.box; S.box = (m, x, y, z, w, h, d, o = {}) => box(m, x, y, z, w, h, d, { seg: 1, ...o, b: min(w, h, d) < 0.0125 ? 0 : o.b || 0 }); }

export function panels(S) {
  // th: how deep its edge goes. r: radius of the rolled edge. gu, gv: grid step along u and v (or a list of lines).
  // out: roughly which way it faces (or, for a panel that wraps round a corner, a function: of u and v when it takes two, of the point when it takes one). lift: how far proud of the surface. back: a material for its inner face.
  function panel(m, outline, surf, { holes = [], th = 0.018, r = 0.004, gu = 0.08, gv = 0.08, two = true, out = [1, 0, 0], lift = 0, back = null, step = 0.05, rs = 2 } = {}) {
    const e = 5e-4, frame = (u, v) => {
      const a = surf(u + e, v), b = surf(u - e, v), c = surf(u, v + e), d = surf(u, v - e), du = unit([a[0] - b[0], a[1] - b[1], a[2] - b[2]]), dv = unit([c[0] - d[0], c[1] - d[1], c[2] - d[2]]);
      let n = unit(cross(du, dv)); const w = typeof out === "function" ? out.length > 1 ? out(u, v) : out(surf(u, v)) : out; if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) n = n.map((x) => -x); return { p: surf(u, v), n, du, dv };
    };
    const rings = [outline, ...holes].map((p, i) => { const q = tidy(p); if (area(q) > 0 !== (i === 0)) q.reverse(); return divide(q, step); });
    const norm = rings.map(outward), inner = rings.map((p, i) => p.map((a, k) => [a[0] - norm[i][k][0] * r, a[1] - norm[i][k][1] * r]));
    const pos = [], nor = [], at = (f, d) => [f.p[0] + f.n[0] * d, f.p[1] + f.n[1] * d, f.p[2] + f.n[2] * d];
    const flip = (() => { const f = frame(...inner[0][0]), c = cross(f.du, f.dv); return c[0] * f.n[0] + c[1] * f.n[1] + c[2] * f.n[2] < 0; })();
    const tri = (P, N, a, b, c, turn = flip) => { for (const k of turn ? [a, c, b] : [a, b, c]) { pos.push(...P[k]); nor.push(...N[k]); } };
    const V = inner.map((p) => p.map((q) => new T.Vector2(...q))), all = inner.flat();
    // the outline cut into flat pieces along the grid lines
    const seen = new Map(), key = (q) => { const k = q[0].toFixed(5) + "," + q[1].toFixed(5); let f = seen.get(k); if (!f) seen.set(k, (f = frame(...q))); return f; };
    const cutUp = (gu, gv) => {
      const U = lines(gu, min(...all.map((q) => q[0])), max(...all.map((q) => q[0]))), W = lines(gv, min(...all.map((q) => q[1])), max(...all.map((q) => q[1])));
      const pieces = [];
      for (const f of T.ShapeUtils.triangulateShape(V[0], V.slice(1))) {
        let t = f.map((i) => all[i]); if (area(t) < 0) t.reverse();
        const v0 = min(...t.map((q) => q[1])), v1 = max(...t.map((q) => q[1])), u0 = min(...t.map((q) => q[0])), u1 = max(...t.map((q) => q[0]));
        for (let j = 0; j < W.length - 1; j++) {
          if (W[j + 1] < v0 || W[j] > v1) continue; const row = clip(clip(t, 1, W[j], 1), 1, W[j + 1], -1); if (row.length < 3) continue;
          for (let i = 0; i < U.length - 1; i++) { if (U[i + 1] < u0 || U[i] > u1) continue; const c = clip(clip(row, 0, U[i], 1), 0, U[i + 1], -1); if (c.length > 2 && abs(area(c)) > 1e-8) pieces.push(c); }
        }
      }
      return pieces;
    }, pieces = cutUp(gu, gv);
    // a triangulation that lost a piece (holes that touch) would leave a hole in the bodywork: say so
    const want = V.reduce((t, p) => t + area(p.map((q) => [q.x, q.y])), 0), got = pieces.reduce((t, p) => t + area(p), 0); if (abs(want - got) > 0.002 * want + 1e-5) console.warn("  !! a panel at " + inner[0][0].map((x) => x.toFixed(2)) + " is missing " + ((100 * (want - got)) / want).toFixed(1) + "% of its area, line " + new Error().stack.split("\n").find((l) => l.includes("rigs/"))?.match(/:(\d+):\d+\)?$/)?.[1]);
    for (const c of pieces) { const F = c.map(key), P = F.map((f) => at(f, lift)), N = F.map((f) => f.n); for (let k = 1; k < c.length - 1; k++) tri(P, N, 0, k, k + 1); }
    if (th > 0) for (let i = 0; i < rings.length; i++) {
      const p = rings[i], cols = p.map((q, k) => {
        const o = norm[i][k], f = frame(...q), O = unit([0, 1, 2].map((a) => f.du[a] * o[0] + f.dv[a] * o[1])), list = [];
        for (let a = 0; a <= rs; a++) { const w = (a / rs) * (PI / 2), g = frame(q[0] - o[0] * r * (1 - sin(w)), q[1] - o[1] * r * (1 - sin(w))); list.push([at(g, lift - r * (1 - cos(w))), unit([0, 1, 2].map((x) => f.n[x] * cos(w) + O[x] * sin(w)))]); }
        list.push([at(f, lift - th), O]); return list;
      });
      for (let k = 0; k < cols.length; k++) { const a = cols[k], b = cols[(k + 1) % cols.length]; for (let j = 0; j < a.length - 1; j++) { const P = [a[j][0], b[j][0], b[j + 1][0], a[j + 1][0]], N = [a[j][1], b[j][1], b[j + 1][1], a[j + 1][1]]; tri(P, N, 0, 2, 1); tri(P, N, 0, 3, 2); } }
    }
    const send = (mm, P, N) => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); (two ? S.both : S.put)(mm, g); };
    send(m, pos, nor);
    if (back) { pos.length = nor.length = 0; for (const c of cutUp(0.4, 0.2)) { // seen only through glass: coarser
      const F = c.map(key), P = F.map((f) => at(f, lift - th)), N = F.map((f) => f.n.map((x) => -x)); for (let k = 1; k < c.length - 1; k++) tri(P, N, 0, k, k + 1, !flip); } send(back, pos, nor); }
  }
  // A band round an outline (a window's rubber, a lamp's frame): from `a` inside it to `b` outside it.
  const band = (m, outline, surf, a, b, o = {}) => panel(m, grow(outline, b), surf, { holes: [grow(outline, -a)], r: 0.003, th: 0.012, rs: 1, ...o });
  // The dark behind a gap: a strip along a path in (u, v), sunk behind the panels.
  function gap(m, path, surf, { w = 0.05, deep = 0.016, two = true, out } = {}) {
    for (let i = 0; i < path.length - 1; i++) { const [a, b] = [path[i], path[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), n = [(-(b[1] - a[1]) / l) * w * 0.5, ((b[0] - a[0]) / l) * w * 0.5]; panel(m, [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]], surf, { th: 0, r: 0, lift: -deep, two, out }); }
  }
  // Rivets or bolt heads on a surface.
  function rivets(m, list, surf, { rad = 0.006, h = 0.003, n = 6, two = true, out = [1, 0, 0] } = {}) {
    for (const [u, v] of list) {
      const e = 1e-3, p = surf(u, v), a = surf(u + e, v), b = surf(u, v + e); let N = unit(cross([a[0] - p[0], a[1] - p[1], a[2] - p[2]], [b[0] - p[0], b[1] - p[1], b[2] - p[2]])); if (N[0] * out[0] + N[1] * out[1] + N[2] * out[2] < 0) N = N.map((x) => -x);
      const g = new T.ConeGeometry(rad, h, n, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...N))); (two ? S.both : S.put)(m, g, p[0] + N[0] * h * 0.5, p[1] + N[1] * h * 0.5, p[2] + N[2] * h * 0.5);
    }
  }
  // Raised letters: centred on `at`, `right` the way they read, `up` the way they stand.
  let font = null;
  function letters(m, text, at, { size = 0.05, depth = 0.004, right = [1, 0, 0], up = [0, 1, 0], gapX = 0, two = false } = {}) {
    font ??= new FontLoader().parse(JSON.parse(fs.readFileSync(new URL("./node_modules/three/examples/fonts/helvetiker_bold.typeface.json", import.meta.url), "utf8")));
    const X = new T.Vector3(...right).normalize(), Y = new T.Vector3(...up).normalize(), Z = new T.Vector3().crossVectors(X, Y), basis = new T.Matrix4().makeBasis(X, Y, Z).setPosition(...at);
    let x = 0; const glyphs = [];
    for (const ch of text) { const adv = (font.data.glyphs[ch]?.ha ?? 300) * (size / font.data.resolution); if (ch !== " ") glyphs.push([new T.ExtrudeGeometry(font.generateShapes(ch, size), { depth, bevelEnabled: false, curveSegments: 3 }), x]); x += adv + gapX; }
    for (const [g, dx] of glyphs) (two ? S.both : S.put)(m, g.translate(dx - (x - gapX) / 2, -size * 0.36, 0).applyMatrix4(basis));
  }
  return { panel, band, gap, rivets, letters };
}
