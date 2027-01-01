// Rig Hero: how the cars that are not rigs are drawn (city traffic, parked cars, the police). No files: every body is worked out here when
// a place is loaded, from a handful of curves (the line of the bonnet, the roof, the nose and the tail seen from the side, the plan).
// A body is a `shell`: a skin wrapped round the sides, nose and tail, closed over the top. Everything on it (glass, lamps, grille, gaps,
// wheel arches) is then cut into that skin along its own outline, so edges are crisp while the light still runs smoothly over the body.
// Nose toward -z, wheels on y = 0, metres. `lv`: 2 up close, 1 down the street, 0 far off or on Low.
import * as THREE from "../vendor/three.module.min.js";

// what a surface is made of (the `own` attribute, read by js/city-cars.js: carPaint)
export const PAINT = 0, MATTE = 1, GLASS = 2, LAMP = 3, CHROME = 4, TAIL = 5, GLOSS = 6;
const DARK = [0.012, 0.012, 0.013], BLACK = [0.02, 0.02, 0.021], GLASSY = [0.012, 0.015, 0.018];

// a smooth curve through points, that never swings past them
export const curve = P => {
  const n = P.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, s = 1 - t;
    return P[i][1] * (1 + 2 * t) * s * s + m[i] * h * t * s * s + P[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * s; };
};
const lerp = (a, b, t) => a + (b - a) * t, norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b, c) => { const u0 = b[0] - a[0], u1 = b[1] - a[1], u2 = b[2] - a[2], v0 = c[0] - a[0], v1 = c[1] - a[1], v2 = c[2] - a[2]; return [u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0]; };

// A corner is [x, y, z, s, nx, ny, nz]; s: how far round the body from the middle of the nose (or, past halfway, from the middle of the tail: negative).
// A face is { v: [three corners], r: what it is made of }.
export class Body {
  constructor(lv) { this.lv = lv; this.out = []; this.skin = []; }
  region(col, f = MATTE, o) { return Object.assign({ col, f }, o); }
  // the skin: see the top of this file. o: zf, zb (height to where the nose and tail are), bot, top, w (along the car: under edge, shoulder, half width),
  // sec [[up 0..1, share of the width]], ef, eb, nf, nb (how deep the nose and tail curve, and how square), crown, n0, n1 (nose and tail for top and bot)
  shell(o, r) {
    const lv = this.lv, NE = o.ne ? o.ne[lv] : [3, 5, 9][lv], NS = o.ns ? o.ns[lv] : [5, 12, 26][lv], NX = [2, 4, 10][lv], sec = lv ? o.sec : o.sec.filter((q, i, a) => i === 0 || i === a.length - 1 || q[2]), sc = curve(o.sec), loop = [], ef = o.ef, eb = o.eb;
    for (let i = 0; i <= NE; i++) { const a = i / NE * Math.PI / 2; loop.push([0, 1 - Math.pow(Math.cos(a), 2 / o.nf), Math.pow(Math.sin(a), 2 / o.nf)]); }
    for (let i = 1; i < NS; i++) loop.push([1, i / NS, 1]);
    for (let i = NE; i >= 0; i--) { const a = i / NE * Math.PI / 2; loop.push([2, 1 - Math.pow(Math.cos(a), 2 / o.nb), Math.pow(Math.sin(a), 2 / o.nb)]); }
    const at = (q, y) => { const a = o.zf(y), b = o.zb(y); return q[0] === 0 ? a + ef * q[1] : q[0] === 2 ? b - eb * q[1] : lerp(a + ef, b - eb, q[1]); };
    const nom = q => q[0] === 0 ? o.n0 + ef * q[1] : q[0] === 2 ? o.n1 - eb * q[1] : lerp(o.n0 + ef, o.n1 - eb, q[1]);
    const rows = sec.map(([v]) => loop.map(q => { const z0 = nom(q), y = lerp(o.bot(z0), o.top(z0), v), z = at(q, y), x = o.w(q[0] === 0 ? o.zf(y) + ef : q[0] === 2 ? o.zb(y) - eb : z) * sc(v) * q[2]; return [x + (o.bump && x > 0.3 ? o.bump(z, y) : 0), y, z, 0]; }));
    const half = Math.floor(loop.length / 2), mid = rows[Math.floor(rows.length / 2)], S = [0]; for (let i = 1; i < loop.length; i++) S.push(S[i - 1] + Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][2] - mid[i - 1][2]));
    for (const R of rows) R.forEach((p, i) => { p[3] = S[i]; }); if (!this.round) this.round = S[S.length - 1];      // (the lower body is made first: that is the one lamps and bumpers are measured round)
    const F = [], tri = (a, b, c) => { const n = cross(a, b, c); if (Math.hypot(...n) > 1e-9) F.push({ v: [a, b, c], r }); }, both = (a, b, c) => { tri(a, b, c); tri([-a[0], a[1], a[2], a[3]], [-c[0], c[1], c[2], c[3]], [-b[0], b[1], b[2], b[3]]); };
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < loop.length - 1; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i]; both(a, d, b); both(b, d, c); }
    // over the top: rows straight across from one shoulder to the other, a little higher in the middle
    const T = rows[rows.length - 1], deck = T.map(p => { const R = []; for (let k = 0; k <= NX / 2; k++) { const s = 1 - k / (NX / 2), x = p[0] * s; R.push([x, p[1] + o.crown(p[2]) * (1 - s * s) * Math.min(1, p[0] / 0.35) + (o.deck ? o.deck(x, p[2]) * Math.min(1, (1 - s) * 5) : 0), p[2], p[3]]); } return R; });
    for (let i = 0; i < deck.length - 1; i++) for (let k = 0; k < NX / 2; k++) { const a = deck[i][k], b = deck[i + 1][k], c = deck[i + 1][k + 1], d = deck[i][k + 1]; both(a, d, b); both(b, d, c); }
    if (o.floor) { const B = rows[0], fl = { col: DARK, f: MATTE }; for (let i = 0; i < B.length - 1; i++) { const a = B[i], b = B[i + 1], c = [0, b[1], b[2], 0], d = [0, a[1], a[2], 0], n0 = F.length; both(a, b, d); both(b, c, d); for (let k = n0; k < F.length; k++) F[k].r = fl; } }
    if (!this.nose) this.nose = (x, y) => { const q = Math.min(0.999, x / (o.w(o.zf(y) + ef) * sc((y - o.bot(o.n0)) / (o.top(o.n0) - o.bot(o.n0))))); return o.zf(y) + ef * (1 - Math.pow(1 - Math.pow(Math.abs(q), o.nf), 1 / o.nf)); };      // where the nose is at x, y
    smooth(F, o.crease || 0.72); this.skin = this.skin.concat(F); return this;
  }
  // Cut an outline into the skin and make what is inside it of `r`. view: "side" (z, y), "front"/"back" (|x|, y), "top" (|x|, z), "wrap" (s from the nose, y),
  // "tail" (s from the tail, y). polys: one outline without dents, or several. Both sides of the car get it.
  // o: on (only over what is made of this), lv (left out below this level), slope (how squarely a face must look that way), z [from, to]
  cut(view, polys, r, o = {}) {
    if (this.lv < (o.lv || 0)) return this; if (typeof polys[0][0] === "number") polys = [polys];
    const R = this.round, g = view === "side" ? p => [p[2], p[1]] : view === "top" ? p => [Math.abs(p[0]), p[2]] : view === "wrap" ? p => [p[3], p[1]] : view === "tail" ? p => [R - p[3], p[1]] : p => [Math.abs(p[0]), p[1]];
    const ok = f => { const n = f.n || (f.n = norm(cross(...f.v))); return view === "side" ? Math.abs(n[0]) > (o.slope || 0.3) : view === "top" ? n[1] > (o.slope || 0.4) : view === "front" ? n[2] < -(o.slope || 0.25) : view === "back" ? n[2] > (o.slope || 0.25) : view === "wrap" ? n[1] < 0.93 && f.v[0][3] < R * 0.6 : n[1] < 0.93 && f.v[0][3] > R * 0.4; };
    for (const P0 of polys.flatMap(convex)) {
      let area = 0; P0.forEach((p, i) => { const q = P0[(i + 1) % P0.length]; area += p[0] * q[1] - q[0] * p[1]; }); const P = area > 0 ? P0 : P0.slice().reverse();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const next = [], ia = view === "side" ? 2 : view === "wrap" || view === "tail" ? 3 : 0, ib = view === "top" ? 2 : 1, flip = view === "tail", ab = ia === 0;
      for (const f of this.skin) { const V = f.v; let a0 = V[0][ia], a1 = V[1][ia], a2 = V[2][ia]; if (ab) { a0 = Math.abs(a0); a1 = Math.abs(a1); a2 = Math.abs(a2); } else if (flip) { a0 = R - a0; a1 = R - a1; a2 = R - a2; } const c0 = V[0][ib], c1 = V[1][ib], c2 = V[2][ib];
        if (a0 <= x0 && a1 <= x0 && a2 <= x0 || a0 >= x1 && a1 >= x1 && a2 >= x1 || c0 <= y0 && c1 <= y0 && c2 <= y0 || c0 >= y1 && c1 >= y1 && c2 >= y1 || f.r.shut || o.on && !o.on(f.r) || o.z && (V[0][2] < o.z[0] || V[0][2] > o.z[1]) || !ok(f)) { next.push(f); continue; }
        // take away what lies outside each edge in turn; what is left is inside
        let inn = f.v; const rest = []; for (let i = 0; i < P.length && inn.length > 2; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], k = 1 / (Math.hypot(ex, ey) || 1), D = inn.map(p => { const q = g(p); return (ex * (q[1] - a[1]) - ey * (q[0] - a[0])) * k; });
          if (D.every(d => d >= -1e-5)) continue; const I = [], X = []; for (let j = 0; j < inn.length; j++) { const p = inn[j], q = inn[(j + 1) % inn.length], d = D[j], e = D[(j + 1) % inn.length]; if (d >= -1e-5) I.push(p); if (d <= 1e-5) X.push(p); if (d > 1e-5 && e < -1e-5 || d < -1e-5 && e > 1e-5) { const t = d / (d - e), m = p.map((c, n) => lerp(c, q[n], t)); I.push(m); X.push(m); } } inn = I; rest.push(X); }
        if (inn.length < 3) { next.push(f); continue; } const fan = (Q, r2) => { for (let i = 1; i < Q.length - 1; i++) next.push({ v: [Q[0], Q[i], Q[i + 1]], r: r2, n: f.n }); }; for (const X of rest) fan(X, f.r); fan(inn, r);
      } this.skin = next;
    }
    if (r.push) this._push(r); return this;
  }
  // Sink (or raise) everything made of r by r.push, straight in from where it faces (or along r.way), with walls round it in r.wall.
  _push(r) {
    if (!this.lv) { r.push = 0; return; }      // (far off, a dark patch is enough)
    const E = new Map(), key = p => Math.round(p[0] * 4000) + "," + Math.round(p[1] * 4000) + "," + Math.round(p[2] * 4000), faces = this.skin.filter(f => f.r === r);
    for (const f of faces) for (let i = 0; i < 3; i++) { const a = f.v[i], b = f.v[(i + 1) % 3], ka = key(a), kb = key(b); if (E.has(kb + "|" + ka)) E.delete(kb + "|" + ka); else E.set(ka + "|" + kb, [a, b]); }
    const mv = p => { const w = r.way ? r.way(p) : [p[4], p[5], p[6]]; return [p[0] + w[0] * r.push, p[1] + w[1] * r.push, p[2] + w[2] * r.push, ...p.slice(3)]; }, wall = { col: r.wall || r.col, f: r.wallf || (r.wall ? MATTE : r.f), shut: true };
    for (const [a, b] of E.values()) { const c = mv(b), d = mv(a), n = norm(cross(a, b, c)), w = p => [p[0], p[1], p[2], p[3], ...n]; this.skin.push({ v: [w(a), w(b), w(c)], r: wall }, { v: [w(a), w(c), w(d)], r: wall }); }
    for (const f of faces) { f.v = f.v.map(mv); } r.push = 0;
  }
  // a rounded block: centre, size, how square (2 an egg, 8 nearly a box); `both`: one each side
  pod(c, size, r, o = {}) {
    if (this.lv < (o.lv || 0)) return this; const n = o.n || 4, U = (o.u || [6, 8, 14])[this.lv], V = (o.v || [4, 4, 8])[this.lv], F = [], sg = (q, e) => Math.sign(q) * Math.pow(Math.abs(q), e), G = [];
    for (let j = 0; j <= V; j++) { const b = -Math.PI / 2 + Math.PI * j / V, cb = sg(Math.cos(b), 2 / n), sb = sg(Math.sin(b), 2 / n); G.push(Array.from({ length: U }, (_, i) => { const a = (i + 0.5) / U * Math.PI * 2; let p = [sg(Math.cos(a), 2 / n) * cb * size[0] / 2, sb * size[1] / 2, sg(Math.sin(a), 2 / n) * cb * size[2] / 2]; if (o.shape) p = o.shape(p); return [p[0] + c[0], p[1] + c[1], p[2] + c[2], 0]; })); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = G[j][i], b = G[j][(i + 1) % U], d = G[j + 1][i], e = G[j + 1][(i + 1) % U]; for (const t of [[a, d, b], [b, d, e]]) if (Math.hypot(...cross(...t)) > 1e-10) F.push({ v: t, r }); }
    smooth(F, o.crease || 0.5); return this.add(F, o.both);
  }
  // flat-sided piece: an outline in the (a, b) plane pushed out from `from` to `to` along the axis
  slab(axis, P, from, to, r, both, lv = 0) {
    if (this.lv < lv) return this; const F = [], at = (p, k) => axis === "x" ? [k, p[1], p[0], 0] : axis === "y" ? [p[0], k, p[1], 0] : [p[0], p[1], k, 0], n = P.length, A = P.map(p => at(p, from)), B = P.map(p => at(p, to)), mid = A.concat(B).reduce((s, p) => [s[0] + p[0] / n / 2, s[1] + p[1] / n / 2, s[2] + p[2] / n / 2], [0, 0, 0]);
    const t = (a, b, c) => { const m = cross(a, b, c); if (m[0] * (a[0] - mid[0]) + m[1] * (a[1] - mid[1]) + m[2] * (a[2] - mid[2]) < 0) [b, c] = [c, b]; F.push({ v: [a, b, c], r }); };
    for (let i = 1; i < n - 1; i++) { t(A[0], A[i], A[i + 1]); t(B[0], B[i], B[i + 1]); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; t(A[i], A[j], B[j]); t(A[i], B[j], B[i]); } smooth(F, 0.9); return this.add(F, both);
  }
  block(c, s, r, both, lv = 0) { return this.slab("y", [[c[0] - s[0] / 2, c[2] - s[2] / 2], [c[0] + s[0] / 2, c[2] - s[2] / 2], [c[0] + s[0] / 2, c[2] + s[2] / 2], [c[0] - s[0] / 2, c[2] + s[2] / 2]], c[1] - s[1] / 2, c[1] + s[1] / 2, r, both, lv); }
  // a bent rod through points
  rod(P, rad, r, both, lv = 0) {
    if (this.lv < lv) return this; const U = [3, 5, 8][this.lv], F = [], R = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), h = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = norm([d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]), y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
      return Array.from({ length: U }, (_, k) => { const t = k / U * 6.28319, c = Math.cos(t) * rad, s = Math.sin(t) * rad; return [p[0] + x[0] * c + y[0] * s, p[1] + x[1] * c + y[1] * s, p[2] + x[2] * c + y[2] * s, 0]; }); });
    for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < U; k++) { const a = R[i][k], b = R[i][(k + 1) % U], c = R[i + 1][(k + 1) % U], d = R[i + 1][k]; F.push({ v: [a, b, c], r }, { v: [a, c, d], r }); } for (const Q of [R[0], R[R.length - 1]]) for (let k = 1; k < U - 1; k++) F.push({ v: Q === R[0] ? [Q[0], Q[k + 1], Q[k]] : [Q[0], Q[k], Q[k + 1]], r });
    smooth(F, 0.4); return this.add(F, both);
  }
  add(F, both) { for (const f of F) { this.out.push(f); if (both) this.out.push({ v: [f.v[0], f.v[2], f.v[1]].map(p => [-p[0], p[1], p[2], p[3], -p[4], p[5], p[6]]), r: f.r }); } return this; }
  // four wheels at +-ax, their outer faces at x = out
  wheels(W, ax, out, r, mid = 0) { for (const z of [mid - ax, mid + ax]) for (const s of [-1, 1]) for (const f of W) { const v = f.v.map(p => { const k = s < 0 ? -1 : 1; return [k * (out + p[0] * r), r + p[1] * r, z + p[2] * r, 0, k * p[4], p[5], p[6]]; }); this.out.push({ v: s < 0 ? [v[0], v[2], v[1]] : v, r: f.r, hub: [z, r] }); } return this; }
  // A picture laid on the skin: the piece of it inside the box [a0, y0, a1, y1] of a view, lifted off by a hair, with the picture the right way round on both sides.
  decal(view, [a0, y0, a1, y1]) {
    const t = new Body(this.lv), r = { f: PAINT, col: [1, 1, 1] }, P = [], N = [], U = []; t.skin = this.skin.slice(); t.round = this.round; t.cut(view, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], r, { slope: 0.6 });
    for (const f of t.skin) if (f.r === r) for (const p of f.v) { P.push(p[0] + p[4] * 0.004, p[1] + p[5] * 0.004, p[2] + p[6] * 0.004); N.push(p[4], p[5], p[6]); const u = view === "side" ? (p[2] - a0) / (a1 - a0) : (p[0] + a1) / 2 / a1, m = f.v[0][0] + f.v[1][0] + f.v[2][0]; U.push(view === "side" && m > 0 ? 1 - u : u, (p[1] - y0) / (y1 - y0)); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); return g;
  }
  geometry() {
    const F = this.skin.concat(this.out), n = F.length * 3, P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint16Array(n * 4), O = new Uint8Array(n * 4), H = new Float32Array(n * 2); let i = 0;
    for (const f of F) for (const p of f.v) { P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; N[i * 4] = p[4] * 127; N[i * 4 + 1] = p[5] * 127; N[i * 4 + 2] = p[6] * 127; const c = f.r.col, k = f.r.f === PAINT ? 0.62 + 0.38 * Math.min(1, Math.max(0, (p[1] - 0.16) / 0.38)) : 1; C[i * 4] = c[0] * k * 65535; C[i * 4 + 1] = c[1] * k * 65535; C[i * 4 + 2] = c[2] * k * 65535; C[i * 4 + 3] = 65535; O[i * 4] = f.r.f; if (f.hub) { H[i * 2] = f.hub[0]; H[i * 2 + 1] = f.hub[1]; } i++; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); const il = (A, k, norm) => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(A, 4), k, 0, norm); g.setAttribute("normal", il(N, 3, true)); g.setAttribute("color", il(C, 3, true)); g.setAttribute("own", il(O, 1, false)); g.setAttribute("hub", new THREE.BufferAttribute(H, 2)); return g;
  }
}
// Each corner's way of facing: the faces that meet there, unless they meet at an edge.
function smooth(F, lim) {
  const at = new Map(), fn = F.map(f => cross(...f.v)), un = fn.map(norm), K = p => (Math.round(p[0] * 2000) + 20000) * 4e9 + (Math.round(p[1] * 2000) + 20000) * 6e4 + Math.round(p[2] * 2000) + 20000;
  F.forEach((f, i) => { f.k = f.v.map(K); for (const k of f.k) { const a = at.get(k); a ? a.push(i) : at.set(k, [i]); } });
  F.forEach((f, i) => { const u = un[i]; f.n = u; f.v = f.v.map((p, j) => { let x = 0, y = 0, z = 0; for (const q of at.get(f.k[j])) { const w = un[q]; if (w[0] * u[0] + w[1] * u[1] + w[2] * u[2] > lim) { x += fn[q][0]; y += fn[q][1]; z += fn[q][2]; } } return [p[0], p[1], p[2], p[3] || 0, ...norm([x, y, z])]; }); delete f.k; });
}
// A wheel, 1 in radius, its outer face at x = 0 and the rest behind it. o: w width, rim (share of the radius), n spokes, look: "twin", "blade", "steel", "cap"; col, f
export function wheel(lv, o) {
  const b = new Body(lv), N = o.seg || [10, 18, 36][lv], T = { col: [0.022, 0.022, 0.023], f: MATTE }, M = { col: o.col || [0.42, 0.43, 0.45], f: o.f == null ? CHROME : o.f }, D = { col: [0.015, 0.015, 0.016], f: MATTE }, F = [], W = o.w, R = o.rim;
  const ring = (x0, r0, x1, r1, r) => { for (let i = 0; i < N; i++) { const a = i / N * 6.28319, c = (i + 1) / N * 6.28319, p = (x, q, t) => [x, Math.cos(t) * q, Math.sin(t) * q, 0], A = p(x0, r0, a), B = p(x0, r0, c), E = p(x1, r1, a), G = p(x1, r1, c); if (r0 > 1e-4) F.push({ v: [A, E, B], r }); if (r1 > 1e-4) F.push({ v: [B, E, G], r }); } };
  // from the hub out over the sidewall and back across the tread
  const dish = o.look === "steel" ? -0.2 : -0.3; if (lv) { ring(dish, 0, dish, R * 0.86, D); ring(dish, R * 0.86, -0.06, R * 0.93, { col: [0.05, 0.05, 0.053], f: MATTE }); } else ring(0, 0, 0, R, M);
  if (!lv) { ring(0, R, 0, 1, T); ring(0, 1, -W, 1, T); smooth(F, 0.75); return b.add(F).out; }
  ring(-0.06, R * 0.93, -0.045, R * 1.01, M); ring(-0.045, R * 1.01, 0, lerp(R, 1, 0.45), T); ring(0, lerp(R, 1, 0.45), -0.06, 0.965, T); ring(-0.06, 0.965, -0.13, 1, T); ring(-0.13, 1, -W + 0.1, 1, T); ring(-W + 0.1, 1, -W, 0.9, T); if (lv) ring(-W, 0.9, -W, 0, T);
  b.add((smooth(F, 0.75), F));
  if (lv) { const n = o.n || 5, spoke = (a, r0, r1, w0, w1, x0, x1, r) => { const c = Math.cos(a), s = Math.sin(a), q = (rr, w, x) => [x, c * rr - s * w, s * rr + c * w, 0], E = 0.05, A = [q(r0, -w0, x0), q(r0, w0, x0), q(r1, w1, x1), q(r1, -w1, x1)], B = [q(r0, -w0 * 1.3, x0 - E * 2), q(r0, w0 * 1.3, x0 - E * 2), q(r1, w1 * 1.25, x1 - E * 2), q(r1, -w1 * 1.25, x1 - E * 2)], G = []; G.push({ v: [A[0], A[2], A[1]], r }, { v: [A[0], A[3], A[2]], r }); for (const [i, j] of [[1, 2], [3, 0]]) G.push({ v: [A[i], B[j], B[i]], r }, { v: [A[i], A[j], B[j]], r }); smooth(G, 0.9); b.add(G); };
    if (o.look === "steel") { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28319; spoke(a, R * 0.42, R * 0.86, 0.035, 0.075, -0.1, -0.14, M); } const cap = { col: [0.5, 0.51, 0.53], f: CHROME }; F.length = 0; ring(-0.07, R * 0.42, -0.11, R * 0.5, M); ring(-0.05, R * 0.3, -0.07, R * 0.42, M); ring(-0.02, R * 0.2, -0.06, R * 0.28, cap); ring(-0.005, 0, -0.02, R * 0.2, cap); smooth(F, 0.8); b.add(F.slice()); }
    else { for (let i = 0; i < n; i++) { const a = i / n * 6.28319; if (o.look === "twin") { spoke(a - 0.13, 0.1, R * 0.92, 0.035, 0.032, -0.08, -0.06, M); spoke(a + 0.13, 0.1, R * 0.92, 0.035, 0.032, -0.08, -0.06, M); } else spoke(a, 0.09, R * 0.92, 0.055, o.look === "blade" ? 0.1 : 0.045, -0.08, -0.06, M); } F.length = 0; ring(-0.065, R * 0.2, -0.085, R * 0.27, M); ring(-0.055, 0, -0.065, R * 0.2, { col: [0.06, 0.06, 0.065], f: GLOSS }); smooth(F, 0.8); b.add(F.slice()); } }
  return b.out;
}
// an outline with a dent in it, as pieces without
function convex(P) {
  const n = P.length; if (n < 4) return [P]; let area = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }); const Q = area > 0 ? P : P.slice().reverse(), turn = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  for (let i = 0; i < n; i++) { const b = Q[i], a = Q[(i + n - 1) % n], c = Q[(i + 1) % n]; if (turn(a, b, c) > -1e-7) continue;
    // split from the dent to the corner that leaves both sides most nearly even, and try again
    let best = null; for (let k = 2; k < n - 1; k++) { const d = Q[(i + k) % n]; if (turn(a, b, d) < -1e-7 && turn(b, c, d) < 0 || turn(b, c, d) < -1e-7 && turn(a, b, d) < 0) continue; const v = Math.abs(k - n / 2); if (!best || v < best[0]) best = [v, k]; } if (!best) return [Q]; const k = best[1], A = [], B = []; for (let j = 0; j <= k; j++) A.push(Q[(i + j) % n]); for (let j = k; j <= n; j++) B.push(Q[(i + j) % n]); return [...convex(A), ...convex(B)]; }
  return [Q];
}
// outlines: a circle as an even polygon; a thin line along points, as one four-sided piece each
export const disc = (x, y, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.28319) * r, y + Math.sin(i / n * 6.28319) * r]);
export const line = (P, w) => P.slice(1).map((b, i) => { const a = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, x = -dy / l * w / 2, y = dx / l * w / 2, e = w * 0.3 / l; return [[a[0] + x - dx * e, a[1] + y - dy * e], [b[0] + x + dx * e, b[1] + y + dy * e], [b[0] - x + dx * e, b[1] - y + dy * e], [a[0] - x - dx * e, a[1] - y - dy * e]]; });
export const INK = { DARK, BLACK, GLASSY };
