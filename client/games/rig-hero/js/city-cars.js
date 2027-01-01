// Rig Hero: the everyday cars of a city, parked and moving. Three made-up bodies (saloon, SUV, pickup), each lofted from
// a handful of cross-sections, with glass, wheels, arches, lamps and a grille. Nose toward -z, wheels on y = 0.
import * as THREE from "../vendor/three.module.min.js";

// stations: [z, bottom, top, half width]; cab: windscreen foot, roof front, roof back, rear glass foot (z), belt and roof heights, half widths
const BODY = {
  saloon: { st: [[-2.36, 0.36, 0.71, 0.76], [-2.26, 0.26, 0.78, 0.86], [-1.9, 0.21, 0.85, 0.91], [-0.95, 0.2, 0.93, 0.92], [0.2, 0.2, 0.95, 0.93], [1.35, 0.2, 0.98, 0.92], [2.02, 0.22, 1.0, 0.89], [2.28, 0.3, 0.96, 0.83], [2.36, 0.44, 0.84, 0.72]], cab: [-1.02, -0.18, 0.86, 1.72, 0.92, 1.44, 0.82, 0.6], ax: 1.4, r: 0.335 },
  suv: { st: [[-2.36, 0.42, 0.93, 0.83], [-2.28, 0.33, 1.0, 0.91], [-1.95, 0.28, 1.05, 0.96], [-0.95, 0.27, 1.09, 0.97], [0.3, 0.27, 1.11, 0.97], [1.6, 0.27, 1.13, 0.96], [2.2, 0.31, 1.12, 0.93], [2.36, 0.46, 1.02, 0.84]], cab: [-1.12, -0.42, 1.98, 2.26, 1.07, 1.72, 0.87, 0.7], ax: 1.42, r: 0.38 },
  pickup: { st: [[-2.75, 0.46, 1.01, 0.88], [-2.67, 0.37, 1.08, 0.95], [-2.3, 0.33, 1.11, 0.98], [-1.2, 0.32, 1.13, 0.99], [0.1, 0.32, 1.15, 0.99], [0.98, 0.32, 1.16, 0.99], [2.6, 0.36, 1.17, 0.98], [2.75, 0.46, 1.14, 0.95]], cab: [-1.3, -0.62, 0.62, 0.86, 1.12, 1.84, 0.89, 0.72], ax: 1.72, r: 0.41, bed: [1.06, 2.6] }
};

// o: a body of its own to loft (o.body, as above; `kind` still says how its doors and lamps go), its paint by where on it (o.tint(y, z): a colour), no wheels
// in the arches (o.bare: they are drawn by themselves), and more to add to it (o.more(tools)). The police cars are made this way (js/police-model.js).
export function cityCar(kind, low = false, o = {}) {
  const B = o.body || BODY[kind], P = [], C = [], F = [];      // F: 0 paint, 1 keeps its own colour, 2 glass, 3 lamp
  const tri = (a, b, c, col, f) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { C.push(col[0], col[1], col[2]); F.push(f); } };
  const own = o.tint; const quad = (a, b, c, d, col, f) => { if (own && col === paint) col = own((a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4); tri(a, b, c, col, f); tri(a, c, d, col, f); };
  const paint = [1, 1, 1], ends = own ? own(0.6, 9) : paint, black = [0.018, 0.018, 0.02], glass = [0.02, 0.026, 0.032], sill = [0.03, 0.03, 0.032], seam = [0.02, 0.02, 0.022];
  // the body shell: each station a half ring, mirrored
  const ring = ([z, y0, y1, w]) => { const h = y1 - y0, R = [[w * 0.86, y0], [w * 0.98, y0 + h * 0.2], [w, y0 + h * 0.5], [w * 0.975, y0 + h * 0.8], [w * 0.88, y1 - 0.015], [w * 0.45, y1 + 0.018]]; return [...R.map(q => [q[0], q[1], z]), ...R.slice().reverse().map(q => [-q[0], q[1], z])]; };
  const S = B.st.map(ring), m = S[0].length;
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, a = j === 0 || j === m - 2, under = j === m - 1; quad(S[i][k], S[i + 1][k], S[i + 1][j], S[i][j], under || a ? sill : paint, under || a ? 1 : 0); }
  for (const [s, flip] of [[S[0], 0], [S[S.length - 1], 1]]) for (let j = 1; j < m - 1; j++) flip ? tri(s[0], s[j], s[j + 1], ends, 0) : tri(s[0], s[j + 1], s[j], ends, 0);
  // the cabin: painted pillars and roof, glass let into every side
  const [zw, zf, zb, zr, yb, yr, wb, wr] = B.cab, side = x => [[x * wb, yb, zw], [x * wr, yr, zf], [x * wr, yr, zb], [x * wb, yb, zr]], L = side(-1), Rr = side(1);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // every cabin panel is turned to face away from the middle of the cabin, whichever way its corners were listed
  const mid = [0, (yb + yr) / 2, (zf + zb) / 2];
  const nrm = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map(q => q / l); };
  const outward = (a, n) => n[0] * (a[0] - mid[0]) + n[1] * (a[1] - mid[1]) + n[2] * (a[2] - mid[2]) > 0;
  const ctri = (a, b, c, col, f) => outward(a, nrm(a, b, c)) ? tri(a, b, c, col, f) : tri(a, c, b, col, f), cquad = (a, b, c, d, col, f) => { ctri(a, b, c, col, f); ctri(a, c, d, col, f); };
  // a pane inside the face a b c d (a, d at the belt; b, c at the roof), `u` along it and `v` up it, lifted off by a hair
  const pane = (a, b, c, d, u0, u1, v0, v1) => { const at = (u, v) => mix(mix(a, d, u), mix(b, c, u), v), q = [at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)]; let n = nrm(q[0], q[1], q[2]); if (!outward(q[0], n)) n = n.map(t => -t);
    const o = q.map(p => p.map((t, i) => t + n[i] * 0.009)); cquad(o[0], o[1], o[2], o[3], glass, 2); };
  const faces = [[Rr[0], Rr[1], L[1], L[0]], [L[3], L[2], Rr[2], Rr[3]], [L[0], L[1], L[2], L[3]], [Rr[0], Rr[1], Rr[2], Rr[3]]];      // screen, rear glass, the two sides front to back
  for (const f of faces) cquad(f[0], f[1], f[2], f[3], paint, 0);
  { const c = 0.045, a = [0, yr + c, zf + 0.12], b = [0, yr + c, zb - 0.12];      // a roof with a little crown to it
    const top = own ? own(yr, (zf + zb) / 2) : paint; ctri(Rr[1], a, L[1], top, 0); ctri(L[2], b, Rr[2], top, 0); cquad(Rr[1], Rr[2], b, a, paint, 0); cquad(L[2], L[1], a, b, paint, 0); }
  pane(...faces[0], 0.05, 0.95, 0.06, 0.94); pane(...faces[1], 0.07, 0.93, 0.12, 0.92);
  const cuts = low ? [[0.06, 0.94]] : kind === "suv" ? [[0.05, 0.37], [0.4, 0.7], [0.73, 0.95]] : kind === "pickup" ? [[0.07, 0.53], [0.565, 0.93]] : kind === "coupe" ? [[0.06, 0.6], [0.635, 0.9]] : [[0.07, 0.5], [0.54, 0.93]];
  for (const [a, b] of cuts) { pane(...faces[2], a, b, 0.08, 0.9); pane(...faces[3], a, b, 0.08, 0.9); }
  // door seams and handles, laid on the side of the shell
  if (!low) {
    const skin = z => { let i = 0; while (i < B.st.length - 2 && B.st[i + 1][0] < z) i++; const a = B.st[i], b = B.st[i + 1], t = (z - a[0]) / (b[0] - a[0]); return ring(a.map((q, k) => q + (b[k] - q) * t)).slice(1, 5); };
    const strip = (z, w, k0, k1, col) => { const a = skin(z), b = skin(z + w); for (let k = k0; k < k1; k++) for (const sx of [-1, 1]) { const P4 = [a[k], a[k + 1], b[k + 1], b[k]].map(q => [sx * (q[0] + 0.005), q[1], q[2]]); sx > 0 ? quad(...P4, col, 1) : quad(P4[3], P4[2], P4[1], P4[0], col, 1); } };
    const len = zr - zw, doors = kind === "suv" ? [0.13, 0.42, 0.72] : kind === "pickup" ? [0.1, 0.56, 0.97] : kind === "coupe" ? [0.1, 0.56] : [0.12, 0.5, 0.86];
    for (const d of doors) strip(zw + len * d, 0.014, 0, 3, seam);
    for (const d of doors.slice(1)) { const z = zw + len * d - 0.2, a = skin(z)[2], b = skin(z + 0.14)[2]; for (const sx of [-1, 1]) { const Q = [[a, -0.045], [a, -0.018], [b, -0.018], [b, -0.045]].map(([q, y]) => [sx * (q[0] + 0.02), q[1] + y, q[2]]); sx > 0 ? quad(...Q, seam, 1) : quad(Q[3], Q[2], Q[1], Q[0], seam, 1); } }
  }
  // wheels in dark arches
  const seg = low ? 8 : 16, wid = 0.23, hw = Math.max(...B.st.map(q => q[3]));
  const disc = (x, y, z, r, sx, col, f, n = seg) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = [x, y + Math.cos(a) * r, z + Math.sin(a) * r], q = [x, y + Math.cos(b) * r, z + Math.sin(b) * r]; sx > 0 ? tri([x, y, z], p, q, col, f) : tri([x, y, z], q, p, col, f); } };
  for (const z of [-B.ax, B.ax]) for (const sx of [-1, 1]) {
    const x = sx * (hw + 0.012), r = B.r;
    disc(sx * (hw + 0.004), r + 0.02, z, r + 0.065, sx, black, 1, o.bare ? seg * 2 : seg); if (o.bare) continue;
    for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, xi = x - sx * wid, p = (X, t) => [X, r + Math.cos(t) * r, z + Math.sin(t) * r]; sx > 0 ? quad(p(x, a), p(xi, a), p(xi, b), p(x, b), [0.022, 0.022, 0.023], 1) : quad(p(x, b), p(xi, b), p(xi, a), p(x, a), [0.022, 0.022, 0.023], 1); }
    disc(x, r, z, r, sx, [0.022, 0.022, 0.023], 1);
    disc(x + sx * 0.004, r, z, r * 0.66, sx, [0.36, 0.37, 0.39], 1);
    if (!low) { for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.35; disc(x + sx * 0.007, r + Math.cos(a) * r * 0.4, z + Math.sin(a) * r * 0.4, r * 0.15, sx, black, 1, 6); } disc(x + sx * 0.008, r, z, r * 0.12, sx, [0.1, 0.1, 0.11], 1, 6); }
  }
  // lamps, grille, bumpers, plates: flat pieces just proud of the nose and tail
  const s0 = B.st[0], s1 = B.st[1], e0 = B.st[B.st.length - 1], e1 = B.st[B.st.length - 2], y = s1[2];
  const front = (x0, x1, y0, y1, z, col, f) => quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col, f), back = (x0, x1, y0, y1, z, col, f) => quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col, f);
  const zf0 = s0[0] - 0.012, zb0 = e0[0] + 0.012, wf = s0[3], we = e0[3], top = s0[2], ty = e0[2];
  front(-wf * 0.6, wf * 0.6, top - 0.2, top - 0.05, zf0, black, 1); front(-wf * 0.8, wf * 0.8, s0[1] - 0.06, s0[1] + 0.03, zf0, black, 1);
  for (const sx of [-1, 1]) {
    const a = sx * wf * 0.63, b = sx * wf * 1.0; front(Math.min(a, b), Math.max(a, b), top - 0.17, top - 0.04, zf0, [0.85, 0.87, 0.84], 3);
    const c = sx * we * (kind === "pickup" ? 0.86 : 0.58), d = sx * we * 0.99; back(Math.min(c, d), Math.max(c, d), ty - (kind === "saloon" ? 0.16 : 0.34), ty - 0.04, zb0, [0.42, 0.012, 0.01], 3);
    if (!low) { const mz = zw + 0.34, mx = sx * (wb + 0.05), g = new THREE.BoxGeometry(0.2, 0.13, 0.1).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i += 3) tri(...[0, 1, 2].map(q => [g.getX(i + q) + mx + sx * 0.06, g.getY(i + q) + yb + 0.1, g.getZ(i + q) + mz]), ends, 0); }
  }
  back(-0.17, 0.17, e0[1] + 0.06, e0[1] + 0.16, zb0 + 0.002, [0.7, 0.7, 0.68], 1); back(-we * 0.85, we * 0.85, e0[1] - 0.07, e0[1] + 0.03, zb0, black, 1);
  if (B.bed) { const [b0, b1] = B.bed, w = 0.8, h = e1[2] + 0.024; quad([-w, h, b0], [-w, h, b1], [w, h, b1], [w, h, b0], [0.02, 0.02, 0.021], 1); }
  if (o.more) o.more({ tri, quad, box: (x, y, z, w, h, d, col, f = 1) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().attributes.position; for (let i = 0; i < g.count; i += 3) tri(...[0, 1, 2].map(q => [g.getX(i + q) + x, g.getY(i + q) + y, g.getZ(i + q) + z]), col, f); } });
  return finish(P, C, F);
}
// Smooth where two faces of the same kind meet gently, a hard edge where they do not.
function finish(P, C, F) {
  const n = P.length / 3, N = new Float32Array(n * 3), fn = [], at = new Map();
  for (let t = 0; t < n; t += 3) { const i = t * 3, ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
    const v = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], l = Math.hypot(...v) || 1; fn.push([v[0] / l, v[1] / l, v[2] / l, l]);
    for (let q = 0; q < 3; q++) { const k = F[t] + "|" + [0, 1, 2].map(d => Math.round(P[i + q * 3 + d] * 500)).join(); let a = at.get(k); if (!a) at.set(k, a = []); a.push([t / 3, t + q]); } }
  for (const list of at.values()) for (const [t, v] of list) { let x = 0, y = 0, z = 0; const a = fn[t]; for (const [u] of list) { const b = fn[u]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > 0.75) { x += b[0] * b[3]; y += b[1] * b[3]; z += b[2] * b[3]; } } const l = Math.hypot(x, y, z) || 1; N[v * 3] = x / l; N[v * 3 + 1] = y / l; N[v * 3 + 2] = z / l; }
  const g = new THREE.BufferGeometry(), set = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
  set("position", P, 3); set("normal", N, 3); set("color", C, 3); set("own", F, 1); return g;
}
// Paint takes the car's own colour; glass, tyres and lamps keep theirs, and the lamps glow a little after dark.
export function carPaint(night) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 }); m.userData.night = { value: night };
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float own;\nvarying float vOwn;").replace("#include <color_vertex>", "#include <color_vertex>\nvOwn = own;\nif (own > 0.5) vColor.xyz = color.xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vOwn;\nuniform float uNight;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vOwn > 1.5) roughnessFactor = 0.12; else if (vOwn > 0.5) roughnessFactor = 0.8;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (vOwn > 2.5) totalEmissiveRadiance += vColor.rgb * (0.12 + 1.6 * uNight);");
  };
  return m;
}
