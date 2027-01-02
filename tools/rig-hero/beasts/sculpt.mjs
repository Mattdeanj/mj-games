// What the animals' generators share: rounded solids melted together (signed distances), meshed by surface nets, painted point by point, and hung on the
// skeleton in js/beast-data.js. A file here makes one models/<id>.glb: two skins on one skeleton, Near and Far. Nothing is taken from a picture or a scan.
// Needs three@0.160.0, gltfpack@0.24.0 and meshoptimizer@0.22.0 in tools/rig-hero, as the driver does.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { MeshoptSimplifier } from "meshoptimizer";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BEASTS } from "../../../client/games/rig-hero/js/beast-data.js";
globalThis.FileReader ??= class { async readAsArrayBuffer(b) { this.result = await b.arrayBuffer(); this.onloadend(); } };
await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const { min, max, abs, sqrt, hypot, sin, cos, exp, PI, floor, pow } = Math;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, t) => a + (b - a) * t;
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------------------------------------ distances
export const ball = (p, c, r) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r;
export const egg = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = hypot(x / r[0], y / r[1], z / r[2]), k1 = hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1; };
export const along = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; return clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (x * x + y * y + z * z)); };
export const limb = (p, a, b, ra, rb = ra) => { const t = along(p, a, b); return hypot(p[0] - mix(a[0], b[0], t), p[1] - mix(a[1], b[1], t), p[2] - mix(a[2], b[2], t)) - mix(ra, rb, t); };
export const join = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - (h * h * k) / 4; };
export const cut = (a, b, k) => -join(-a, b, k);      // a with b taken away
export const spin = (p, c, a) => { const s = sin(a), k = cos(a), y = p[1] - c[1], z = p[2] - c[2]; return [p[0], c[1] + y * k - z * s, c[2] + y * s + z * k]; };      // p turned by a about the x axis through c
// Noise: smooth, -1 to 1
const hash = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
export const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), u = x - i, v = y - j, w = z - k, e = t => t * t * (3 - 2 * t), a = e(u), b = e(v), c = e(w), L = (q, r) => mix(mix(hash(i, j + q, k + r), hash(i + 1, j + q, k + r), a), 0, 0); return mix(mix(L(0, 0), L(1, 0), b), mix(L(0, 1), L(1, 1), b), c); };
export const clouds = (p, f, n = 3) => { let s = 0, a = 1, t = 0; for (let i = 0; i < n; i++) { s += a * noise(p[0] * f + i * 7.1, p[1] * f + i * 3.7, p[2] * f - i * 5.3); t += a; a *= 0.5; f *= 2.1; } return s / t; };

// A body along a bent axis: rows of [x, y, z, half width, up, down, squareness] smoothed (Catmull-Rom) and looked up by the nearest point of the axis.
export function sweep(rows, n = 6) {
  const S = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) { const q = j => rows[clamp(j, 0, rows.length - 1)]; S.push(Array.from({ length: 7 }, (_, e) => { const v = cr(q(i - 1)[e] ?? 2, q(i)[e] ?? 2, q(i + 1)[e] ?? 2, q(i + 2)[e] ?? 2, k / n); return e > 2 && e < 6 ? max(0.004, v) : v; })); } S.push([...rows[rows.length - 1], 2].slice(0, 7));
  const N = S.length, L = S.map((s, i) => i ? hypot(s[1] - S[i - 1][1], s[2] - S[i - 1][2]) : 0), at = L.map((_, i) => L.slice(0, i + 1).reduce((a, v) => a + v, 0));
  const D = S.map((s, i) => { const a = S[max(0, i - 1)], b = S[min(N - 1, i + 1)], l = hypot(b[1] - a[1], b[2] - a[2]); return [(b[1] - a[1]) / l, (b[2] - a[2]) / l]; }), G = (s, e) => { const i = min(N - 2, s | 0); return mix(S[i][e], S[i + 1][e], s - i); }, W = (s, e) => { const i = min(N - 2, s | 0); return mix(D[i][e], D[i + 1][e], s - i); };
  // Where along the axis p is square to it, the axis' own direction turning smoothly from point to point, so that no bend leaves a crease
  const find = (y, z) => { let best = 1e9, s = 0; for (let i = 0; i < N - 1; i++) { const a = S[i], b = S[i + 1], u = b[1] - a[1], v = b[2] - a[2], t = clamp(((y - a[1]) * u + (z - a[2]) * v) / (u * u + v * v)), d = (y - a[1] - u * t) ** 2 + (z - a[2] - v * t) ** 2; if (d < best) { best = d; s = i + t; } } const g = s => (y - G(s, 1)) * W(s, 0) + (z - G(s, 2)) * W(s, 1); let a = max(0, s - 2.5), b = min(N - 1, s + 2.5); if (g(a) <= 0) return a; if (g(b) >= 0) return b; for (let k = 0; k < 14; k++) { const m = (a + b) / 2; g(m) > 0 ? a = m : b = m; } return (a + b) / 2; };
  const f = p => {
    const s = find(p[1], p[2]), dy = p[1] - G(s, 1), dz = p[2] - G(s, 2), ty = W(s, 0), tz = W(s, 1), l = hypot(ty, tz), up = (dz * ty - dy * tz) / l, end = s <= 1e-3 || s >= N - 1 - 1e-3, lay = end ? (dy * ty + dz * tz) / l : 0, w = G(s, 3), h = up > 0 ? G(s, 4) : G(s, 5), e = G(s, 6);
    const o = pow(pow(abs(p[0] - G(s, 0)) / w, e) + pow(abs(up) / h, e), 1 / e), m = min(w, (G(s, 4) + G(s, 5)) / 2), q = lay ? hypot(o, lay / m) : o; return (q - 1) * m;      // the two ends are rounded off
  }; f.at = p => { const s = find(p[1], p[2]), i = min(N - 2, s | 0); return at[i] + (s - i) * L[i + 1]; };
  f.rel = p => { const s = find(p[1], p[2]), i = min(N - 2, s | 0), ty = W(s, 0), tz = W(s, 1), up = ((p[1] - G(s, 1)) * tz - (p[2] - G(s, 2)) * ty) / hypot(ty, tz); return [at[i] + (s - i) * L[i + 1], up, up / (up > 0 ? G(s, 5) : G(s, 4))]; };      // how far along the axis, how far to the back of it (or the belly, less than 0), and that as a share of the body there. For an axis from the head to the tail, whose rows have the belly's side before the back's
  f.axis = d => { let i = 0; while (i < N - 2 && at[i + 1] < d) i++; const t = clamp((d - at[i]) / L[i + 1]), s = i + t, l = hypot(W(s, 0), W(s, 1)); return { y: G(s, 1), z: G(s, 2), up: [W(s, 1) / l, -W(s, 0) / l], back: G(s, 5), belly: G(s, 4) }; };      // the point of the axis that far along it, and which way the back is there (y, z)
  return f;
}

// ------------------------------------------------------------------------------------------------ colours
export const hex = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
export const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], clamp(t)));

// ------------------------------------------------------------------------------------------------ the mesher (surface nets)
// slack: how far the distances may be out, as a share, before a block is filled in unseen
function net(f, lo, hi, h, slack = 2.4) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k), d = new Float32Array(n[0] * n[1] * n[2]), B = 6, far = (B * h * sqrt(3)) / 2;
  for (let K = 0; K < n[2]; K += B) for (let M = 0; M < n[1]; M += B) for (let L = 0; L < n[0]; L += B) {
    const mid = f([lo[0] + (L + (B - 1) / 2) * h, lo[1] + (M + (B - 1) / 2) * h, lo[2] + (K + (B - 1) / 2) * h]), skip = abs(mid) > far * slack + 0.02;
    for (let k = K; k < min(K + B, n[2]); k++) for (let j = M; j < min(M + B, n[1]); j++) for (let i = L; i < min(L + B, n[0]); i++) d[id(i, j, k)] = skip ? mid : f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  }
  const vert = new Int32Array(d.length).fill(-1), pos = [], tri = [], E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = (a) => d[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]; let m = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of E) { const u = c(a), v = c(b); if (u < 0 === v < 0) continue; const t = u / (u - v); m++; x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); }
    if (m) { vert[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const s = d[id(i, j, k)] < 0;
    for (let x = 0; x < 3; x++) { const e = [0, 0, 0]; e[x] = 1; if (s === d[id(i + e[0], j + e[1], k + e[2])] < 0) continue;
      const u = [0, 0, 0], v = [0, 0, 0]; u[(x + 1) % 3] = 1; v[(x + 2) % 3] = 1; const g = (a, b) => vert[id(i - a * u[0] - b * v[0], j - a * u[1] - b * v[1], k - a * u[2] - b * v[2])], q = [g(1, 1), g(0, 1), g(0, 0), g(1, 0)]; if (!s) q.reverse(); tri.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }
  const N = new Float32Array(pos.length), P = Float32Array.from(pos), e = h * 0.35;
  for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) { const p = [P[i], P[i + 1], P[i + 2]], g = [0, 1, 2].map((a) => { const q = [...p], w = [...p]; q[a] += e; w[a] -= e; return f(q) - f(w); }), l = hypot(...g) || 1; for (let a = 0; a < 3; a++) N[i + a] = g[a] / l; if (r < 2) { const v = clamp(f(p) * (2 * e) / l, -h * 0.6, h * 0.6); for (let a = 0; a < 3; a++) P[i + a] -= (g[a] / l) * v * 0.8; } }
  return { P, N, I: Uint32Array.from(tri) };
}
// paint, tint: with these the colours count as well, so that the edge of a stripe or a strap stays where it was drawn
function thin({ P, N, I }, error, most, paint, tint) {
  let A = N, wide = 3, W = [0.02, 0.02, 0.02]; if (tint) { const n = P.length / 3; wide = 6; W = [...W, tint, tint, tint]; A = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const k = i * 3, c = paint([P[k], P[k + 1], P[k + 2]], [N[k], N[k + 1], N[k + 2]]); for (let a = 0; a < 3; a++) { A[i * 6 + a] = N[k + a]; A[i * 6 + 3 + a] = sqrt(clamp(c[a])); } } }
  const to = (n, e) => MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, wide, W, null, n, e, ["ErrorAbsolute"])[0];      // the way it faces counts too, or the light shows every triangle
  let out = to(3, error); if (most && out.length / 3 > most) out = to(most * 3, 1e3);
  const map = new Map(), p = [], n = [], t = []; for (const v of out) { if (!map.has(v)) { map.set(v, map.size); p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); } t.push(map.get(v)); } return { P: p, N: n, I: t };
}

// ------------------------------------------------------------------------------------------------ small hard things: teeth, claws, horns, eyes
// A curved cone: from a along d, bent toward b by the end, r thick at its foot (and flat: how thin side to side)
export function horn(a, d, b, len, r, { n = 7, m = 5, flat = 1, tip = 0.06 } = {}) {
  const P = [], N = [], I = [], D = new T.Vector3(...d).normalize(), B = new T.Vector3(...b), side = new T.Vector3().crossVectors(D, B).normalize(), c = new T.Vector3(...a); let t = D.clone(); const rows = [];
  for (let j = 0; j <= m; j++) { const u = j / m; if (j) { t = D.clone().addScaledVector(B, u).normalize(); c.addScaledVector(t, len / m); } const o = new T.Vector3().crossVectors(t, side).normalize(), R = r * max(tip, pow(1 - u, 0.8)); rows.push([c.clone(), t.clone(), o, R]); }
  rows.forEach(([c, t, o, R]) => { for (let i = 0; i < n; i++) { const g = i / n * 2 * PI, v = o.clone().multiplyScalar(cos(g)).addScaledVector(side, sin(g) * flat), q = c.clone().addScaledVector(v, R); P.push(q.x, q.y, q.z); const w = o.clone().multiplyScalar(cos(g) * flat).addScaledVector(side, sin(g)).addScaledVector(t, r / len).normalize(); N.push(w.x, w.y, w.z); } });
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b, b + n, a, b + n, a + n); } const e = rows[m], k = P.length / 3; P.push(...e[0].clone().addScaledVector(e[1], r * 0.1).toArray()); N.push(...e[1].toArray()); for (let i = 0; i < n; i++) I.push(m * n + i, m * n + (i + 1) % n, k);
  const V = new T.Vector3(), W = new T.Vector3(); V.fromArray(P, 3).sub(W.fromArray(P, 0)); const U = new T.Vector3().fromArray(P, (n + 1) * 3).sub(W), G = new T.Vector3().crossVectors(V, U); if (G.dot(new T.Vector3().fromArray(N, 0)) < 0) for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return { P, N, I };
}
// An eye: rings round the way it looks. slit: a cat's or a crocodile's pupil (0 round, 1 a line)
export function eye(c, d, R, { iris, pupil = 0x060504, white = 0x1c1712, n = 20, slit = 0, size = 0.95 } = {}) {
  const P = [], N = [], I = [], C = [], D = new T.Vector3(...d).normalize(), X = new T.Vector3(0, 1, 0).cross(D).normalize(), Y = new T.Vector3().crossVectors(D, X), tone = { p: hex(pupil), i: hex(iris), e: blend(hex(iris), hex(pupil), 0.7), w: hex(white) }, rings = [[0, "p"], [0.3, "p"], [0.3, "i"], [size * 0.8, "i"], [size, "e"], [size + 0.03, "w"], [1.45, "w"], [1.9, "w"]];
  rings.forEach(([a, m], j) => { for (let i = 0; i < n; i++) { const b = i / n * 2 * PI, k = j < 3 ? mix(1, 0.2, slit * abs(cos(b))) : 1, h = j < 3 ? mix(1, 1.9, slit * abs(sin(b)) ** 3) : 1, s = a * k * h, v = D.clone().multiplyScalar(cos(s)).addScaledVector(X, sin(s) * cos(b)).addScaledVector(Y, sin(s) * sin(b)); P.push(...[0, 1, 2].map(q => c[q] + v.getComponent(q) * R)); N.push(...v.toArray()); C.push(...tone[m], 0.06); } });
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; I.push(a, b, b + n, a, b + n, a + n); } return { P, N, I, C };
}
// An eyelid: a cap of a slightly larger ball, over the top of the eye, turned down to shut it
export function lid(c, R, up, { n = 12, m = 5, span = 1.15 } = {}) { const P = [], N = [], I = [], U = new T.Vector3(...up).normalize(), X = new T.Vector3(1, 0, 0).addScaledVector(U, -U.x).normalize(), Y = new T.Vector3().crossVectors(U, X); for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = j / m * span, b = i / n * 2 * PI, v = U.clone().multiplyScalar(cos(a)).addScaledVector(X, sin(a) * cos(b)).addScaledVector(Y, sin(a) * sin(b)); P.push(...[0, 1, 2].map(q => c[q] + v.getComponent(q) * R)); N.push(...v.toArray()); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, a + n, b + n, a, b + n, b); } return { P, N, I }; }
// A long feather: a leaf from a along d, its flat side toward up, both sides drawn. colour(u): [r, g, b, roughness] along it
export function feather(a, d, up, len, w, { droop = 0, m = 7, colour } = {}) {
  const D = new T.Vector3(...d).normalize(), U = new T.Vector3(...up).addScaledVector(D, -D.dot(new T.Vector3(...up))).normalize(), S = new T.Vector3().crossVectors(D, U), P = [], N = [], I = [], C = [];
  for (const k of [1, -1]) { const base = P.length / 3; for (let j = 0; j <= m; j++) { const u = j / m, h = w / 2 * (u < 0.15 ? 0.35 + u / 0.15 * 0.5 : 0.85 + 0.15 * sin(PI * u)) * sqrt(max(0.004, 1 - max(0, (u - 0.72) / 0.28) ** 2)), c = new T.Vector3(...a).addScaledVector(D, u * len).addScaledVector(U, droop * len * u * u + k * 0.0012); for (const s of [-1, 0, 1]) { const v = c.clone().addScaledVector(S, s * h).addScaledVector(U, s ? -0.12 * h : 0), n = U.clone().multiplyScalar(k).addScaledVector(S, s * 0.25 * k).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(...colour(u)); } } for (let j = 0; j < m; j++) for (let s = 0; s < 2; s++) { const q = base + j * 3 + s; I.push(q, q + 1, q + 4, q, q + 4, q + 3); } }
  return { P, N, I, C };
}
// Every triangle turned to face the way its corners' normals do
const faced = m => { const V = i => new T.Vector3().fromArray(m.P, i * 3), I = Array.from(m.I); for (let i = 0; i < I.length; i += 3) { const a = V(I[i]), g = V(I[i + 1]).sub(a).cross(V(I[i + 2]).sub(a)), n = new T.Vector3(); for (let k = 0; k < 3; k++) n.add(new T.Vector3().fromArray(m.N, I[i + k] * 3)); if (g.dot(n) < 0) [I[i], I[i + 1]] = [I[i + 1], I[i]]; } return { ...m, I }; };
export const flip = ({ P, N, I, C }) => ({ P: P.map((v, i) => i % 3 ? v : -v), N: N.map((v, i) => i % 3 ? v : -v), I: Array.from({ length: I.length }, (_, i) => I[i - i % 3 + [1, 0, 2][i % 3]]), C });

// ------------------------------------------------------------------------------------------------ which bone moves what
// The bones of a chain, as their joints stand along it; half and half at a joint. Returns [bone, share] pairs.
export const follow = (p, pts, names) => { let best = 1e9, s = 0, A = 0; const at = [0]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], t = along(p, a, b), l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = hypot(p[0] - mix(a[0], b[0], t), p[1] - mix(a[1], b[1], t), p[2] - mix(a[2], b[2], t)); if (d < best) { best = d; s = A + t * l; } A += l; at.push(A); }
  const o = []; for (let i = 0; i < names.length; i++) { const L = at[i + 1] - at[i], r = i ? 0.5 * min(L, at[i] - at[i - 1]) : 0, q = i < names.length - 1 ? 0.5 * min(L, at[i + 2] - at[i + 1]) : 0, w = (r ? step(at[i] - r, at[i] + r, s) : 1) * (q ? 1 - step(at[i + 1] - q, at[i + 1] + q, s) : 1); if (w > 0) o.push([names[i], w]); } return o; };
export const other = n => n.endsWith("R") ? n.slice(0, -1) + "L" : n, turned = p => [-p[0], p[1], p[2]];
export function weigher(id, { body, leg, arm, soft = 0.1, jaw }) {
  const B = BEASTS[id].sketch || BEASTS[id], J = B.joints, trunk = [...[...B.tail].reverse(), "pelvis", ...B.spine], pts = [B.tip, ...[...B.tail].reverse().map(n => J[n]), ...B.spine.map(n => J[n]), B.nose];
  const limbs = [...(B.arms && arm ? [{ names: B.arms, pts: [...B.arms.map(n => J[n]), B.armEnd], f: arm, soft: soft * 0.5 }] : []), ...B.legs.map((names, i) => ({ names, pts: [...names.map(n => J[n]), B.ends[i]], f: p => leg(p, i), soft }))];
  return p => {
    const right = p[0] >= 0, q = right ? p : turned(p), out = new Map(), put = (n, w) => w > 0 && out.set(n, (out.get(n) || 0) + w); let left = 1; const b = body(q);
    for (const l of limbs) { const w = left * step(-l.soft, l.soft, b - l.f(q)); if (w > 0.003) { for (const [n, k] of follow(q, l.pts, l.names)) put(right ? n : other(n), k * w); left -= w; } }
    if (left > 0) { const k = jaw ? jaw(p) : 0; if (k) put("jaw", left * k); for (const [n, w] of follow(p, pts, trunk)) put(n, left * (1 - k) * w); } return [...out];
  };
}

// ------------------------------------------------------------------------------------------------ put together
// skins: [{ f, lo, hi, paint, weigh, near: [cell, error, most], far: [...] }], bits: [{ mesh, colour: [r, g, b, roughness], bone (or weigh(p): [[bone, share], ...]), far: also in the far one }]
export async function cast(id, skins, bits, shape) {
  const B = BEASTS[id], K = B.grow || 1, J = B.joints, NAMES = Object.keys(J), root = new T.Group(), out = process.env.OUT || fileURLToPath(new URL("../../../client/games/rig-hero/models/" + id + ".glb", import.meta.url)); root.name = id;
  const bones = NAMES.map((n) => { const b = new T.Bone(); b.name = n; b.position.fromArray(J[n]); root.add(b); return b; }); root.updateMatrixWorld(true); const skeleton = new T.Skeleton(bones);
  for (const [level, name] of ["Near", "Far"].entries()) {
    const pos = [], nor = [], col = [], ind = [], si = [], sw = [], push = ({ P, N, I, C }, paint, weigh) => { const base = pos.length / 3;
      for (let i = 0; i < P.length; i += 3) { const p = [P[i], P[i + 1], P[i + 2]], nn = [N[i], N[i + 1], N[i + 2]]; pos.push(...(shape ? shape(p) : p).map(v => v * K)); nor.push(...nn); col.push(...(C ? C.slice(i / 3 * 4, i / 3 * 4 + 4) : paint(p, nn))); const w = weigh(p).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, e) => a + e[1], 0) || 1; if (!w.length) throw new Error("no bone at " + p); while (w.length < 4) w.push([w[0][0], 0]); si.push(...w.map((e) => NAMES.indexOf(e[0]))); sw.push(...w.map((e) => e[1] / sum)); } for (const i of I) ind.push(base + i); };
    for (const s of skins) { const lod = level ? s.far : s.near; if (!lod) continue; const t = Date.now(), m = thin(net(s.f, s.lo, s.hi, lod[0], s.slack), lod[1], lod[2], s.paint, s.tint); push(m, s.paint, s.weigh); console.log(name, s.name, m.I.length / 3, "triangles", Date.now() - t, "ms"); }
    let n = 0; for (const b of bits) if (!level || b.far) { const mesh = (level && b.farMesh) || b.mesh; push(faced(mesh), () => b.colour, b.weigh || (() => [[b.bone, 1]])); n += mesh.I.length / 3; } console.log(name, "bits", n);
    const g = new T.BufferGeometry(), A = (a, n, K = Float32Array) => new T.BufferAttribute(K.from(a), n); g.setAttribute("position", A(pos, 3)); g.setAttribute("normal", A(nor, 3)); g.setAttribute("color", A(col.map((v) => clamp(v)), 4)); g.setAttribute("skinIndex", A(si, 4, Uint16Array)); g.setAttribute("skinWeight", A(sw, 4)); g.setIndex(ind);
    const m = new T.SkinnedMesh(g, Object.assign(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), { name })); m.name = name; root.add(m); m.bind(skeleton, new T.Matrix4()); console.log(name, ind.length / 3, "triangles", pos.length / 3, "points");
  }
  const tmp = fs.mkdtempSync(os.tmpdir() + "/beast-"); try { fs.writeFileSync(tmp + "/source.glb", Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))); execFileSync(process.execPath, [fileURLToPath(new URL("../node_modules/gltfpack/cli.js", import.meta.url)), "-i", tmp + "/source.glb", "-o", out, "-cc", "-kn", "-km", "-vp", "15", "-vn", "10", "-vc", "8"]); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(out, fs.statSync(out).size, "bytes");
}
export { BEASTS };
