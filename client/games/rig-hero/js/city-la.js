// What makes Los Angeles look like itself (map k23), on top of what every city gets from js/city.js: palms, the pier with its wheel and
// coaster, the beach, the concrete river and its bridges, the Hollywood sign, the theatres and the Walk of Fame, Capitol Records, the
// steel concert hall, the arena, the crowns of the towers, neon, billboards and freeway signs, and the low town that runs on past the edge.
// Shapes are drawn here by rule from where the map (tools/rig-hero/la.py) says things stand; buildings marked `x` in city.json are solid
// there but drawn here. Everything that shares a material is one mesh, so a landmark costs one draw call and not fifty.
import * as THREE from "../vendor/three.module.min.js";
import { slim, weld } from "./city-buf.js";

const KEY = (a, b) => (a + 32768) * 65536 + (b + 32768), TAU = Math.PI * 2;
const AX = V => V - 1664.5, AZ = V => 1280.5 - V;      // from the map's own measure (la.py: east, north of its corner) to the game's
const hash = (a, b) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
const lin = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const WHITE = lin("#eeebe2"), STEEL = lin("#aeb4ba"), DARK = lin("#1d2023"), CONCRETE = lin("#b3ada0"), BRONZE = lin("#3f5f4c"), CORAL = lin("#8f4431"), WOOD = lin("#8d7250"), PILE = lin("#5d4a37");

// Shapes gathered into one mesh, each with its colour.
class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.A = new THREE.Vector3(); this.B = new THREE.Vector3(1, 1, 1); }
  geo(g, col, m) {
    const f = g.index ? g.toNonIndexed() : g; if (m) f.applyMatrix4(m); const P = f.attributes.position.array, N = f.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(col[0], col[1], col[2]); }
    if (f !== g) f.dispose(); g.dispose();
  }
  at(x, y, z, ry = 0, rx = 0, rz = 0) { return this.M.compose(this.A.set(x, y, z), this.Q.setFromEuler(this.E.set(rx, ry, rz, "YXZ")), this.B); }
  box(x, y, z, w, h, d, col, ry, rx, rz) { this.geo(new THREE.BoxGeometry(w, h, d), col, this.at(x, y, z, ry, rx, rz)); }      // y: the middle
  cyl(x, y, z, r0, r1, h, col, seg = 10, open = false) { this.geo(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), col, this.at(x, y + h / 2, z)); }      // y: the foot
  ball(x, y, z, r, col, fine = 10) { this.geo(new THREE.SphereGeometry(r, fine, fine * 0.8 | 0), col, this.at(x, y, z)); }
  bar(a, b, r, col, seg = 5) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 0.01) return; const g = new THREE.CylinderGeometry(r, r, l, seg, 1, true);
    this.geo(g, col, this.M.compose(this.A.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), this.Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)), this.B));
  }
  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // an outline (x, z pairs in decimetres, as in city.json) carried up through rings { y, s: how much of its size, c: colour }; capped
  loft(flat, rings, cap = true) {
    const n = flat.length / 2; let cx = 0, cz = 0, turn = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; cx += flat[i * 2] / 10 / n; cz += flat[i * 2 + 1] / 10 / n; turn += flat[i * 2] * flat[j * 2 + 1] - flat[j * 2] * flat[i * 2 + 1]; }
    const at = (i, r) => [cx + (flat[i * 2] / 10 - cx) * r.s, r.y, cz + (flat[i * 2 + 1] / 10 - cz) * r.s];
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const a = turn > 0 ? (i + 1) % n : i, b = turn > 0 ? i : (i + 1) % n; this.quad(at(a, rings[k - 1]), at(b, rings[k - 1]), at(b, rings[k]), at(a, rings[k]), rings[k].c); }
    const top = rings[rings.length - 1]; if (cap) { const pts = []; for (let i = 0; i < n; i++) { const v = at(i, top); pts.push(new THREE.Vector2(v[0], v[2])); } for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) { const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]], up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0, t = up ? [a, b, c] : [a, c, b]; this.tri(...t.map(v => [v.x, top.y, v.y]), top.cap || top.c); } }
    return [cx, cz];
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.computeBoundingSphere(); return g;
  }
}

// Every sign's picture in one sheet, so all the lettering in town is one mesh.
class Sheet {
  constructor(size) { this.S = size; const c = this.cv = document.createElement("canvas"); c.width = c.height = size; this.x = c.getContext("2d"); this.X = this.Y = this.row = 0; this.p = []; this.u = []; this.c = []; }
  // room for a picture w by h (of 2048), drawn by f(ctx, w, h); gives its place
  put(w, h, f) {
    if (this.X + w > 2048) { this.X = 0; this.Y += this.row; this.row = 0; } const k = this.S / 2048, x = this.x; x.save(); x.scale(k, k); x.translate(this.X, this.Y); x.beginPath(); x.rect(2, 2, w - 4, h - 4); x.clip(); f(x, w, h); x.restore();
    const r = [(this.X + 3) / 2048, 1 - (this.Y + 3) / 2048, (this.X + w - 3) / 2048, 1 - (this.Y + h - 3) / 2048]; this.X += w; this.row = Math.max(this.row, h); if (this.Y + this.row > 2048) console.warn("city-la: the sheet of signs is full"); return r;
  }
  // a picture stood up: its middle, facing yaw (0 is south, toward +z), w by h metres; `back` shows it from behind too
  face(r, x, y, z, yaw, w, h, back = false, tint = 1) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), P = (a, b) => [x + cs * a, y + b, z - sn * a], q = [P(-w / 2, h / 2), P(w / 2, h / 2), P(w / 2, -h / 2), P(-w / 2, -h / 2)], uv = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    for (const i of [0, 3, 2, 0, 2, 1]) { this.p.push(...q[i]); this.u.push(...uv[i]); this.c.push(tint, tint, tint); }
    if (back) this.face(r, x - sn * 0.06, y, z - cs * 0.06, yaw + Math.PI, w, h, false, tint);
  }
  lay(r, quad) { const uv = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; for (const i of [0, 3, 2, 0, 2, 1]) { this.p.push(...quad[i]); this.u.push(...uv[i]); this.c.push(0.72, 0.72, 0.72); } }
}
const FONT = "'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
const words = (x, t, cx, cy, size, fill, wide, weight = 800, face = FONT) => { x.font = weight + " " + size + "px " + face; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = fill; x.fillText(t, cx, cy, wide); };
const neon = (t, col, size = 70) => (x, w, h) => { x.shadowColor = col; x.shadowBlur = 16; words(x, t, w / 2, h / 2 + 4, size, col, w - 30, 700, "'Brush Script MT', 'Arial Narrow', Arial, sans-serif"); x.shadowBlur = 0; words(x, t, w / 2, h / 2 + 4, size, "rgba(255,255,255,.75)", w - 30, 300, "'Brush Script MT', 'Arial Narrow', Arial, sans-serif"); };
const blade = (t, bg, fg, edge) => (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = edge; for (let i = 7; i < h; i += 12) for (const q of [8, w - 8]) { x.beginPath(); x.arc(q, i, 3.4, 0, TAU); x.fill(); } const n = t.length, s = (h - 40) / n; for (let i = 0; i < n; i++) words(x, t[i], w / 2, 20 + s * (i + 0.5), Math.min(s * 0.98, w * 0.62), fg, w - 34); };
const green = (a, b, arrow) => (x, w, h) => { x.fillStyle = "#0b5b3b"; x.fillRect(0, 0, w, h); x.strokeStyle = "#fff"; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20); words(x, a, w / 2, b ? h * 0.35 : h * 0.5, 54, "#fff", w - 50, 600); if (b) words(x, b, w / 2, h * 0.7, 40, "#fff", w - 50, 600); if (arrow) { x.beginPath(); x.moveTo(w - 46, h - 26); x.lineTo(w - 64, h - 52); x.lineTo(w - 28, h - 52); x.fill(); } };
const poster = (a, b, c0, c1, fg) => (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "rgba(255,255,255,.10)"; x.beginPath(); x.arc(w * 0.82, h * 0.55, h * 0.62, 0, TAU); x.fill(); x.fillStyle = "rgba(0,0,0,.20)"; x.beginPath(); x.moveTo(0, h); x.lineTo(w * 0.35, h * 0.62); x.lineTo(w * 0.6, h * 0.8); x.lineTo(w, h * 0.55); x.lineTo(w, h); x.fill(); words(x, a, w / 2, h * 0.42, h * 0.36, fg, w - 50, 900); words(x, b, w / 2, h * 0.78, h * 0.15, fg, w - 60, 600); };

// ---------------------------------------------------------------- palms
// A tall Mexican fan palm (20 m) or a stout Canary date palm (9 m), near (each leaf) and far (the same shape, a tenth of the faces).
// Leaves are cut out of a drawn picture (frondSheet): a fan, a feather, the thatch of dead leaves, the two trunks.
function frondSheet() {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 512; let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  // the fan: fingers out from the stalk at the bottom middle, split for the outer half of their length
  const finger = (ax, ay, a, l, w, col) => { x.fillStyle = col; x.beginPath(); const c0 = Math.cos(a), s0 = Math.sin(a), P = (t, q) => [ax + c0 * l * t - s0 * q, ay + s0 * l * t + c0 * q]; x.moveTo(ax, ay); x.lineTo(...P(0.42, -w)); x.lineTo(...P(0.74, -w * 0.72)); x.lineTo(...P(1, 0)); x.lineTo(...P(0.74, w * 0.72)); x.lineTo(...P(0.42, w)); x.fill(); };
  const fan = (cx, cy, L, tone) => { for (let i = 0; i < 21; i++) { const u = (i + 0.5) / 21, a = -Math.PI / 2 + (u - 0.5) * 4.1, l = L * (0.78 + 0.22 * Math.cos((u - 0.5) * 3)) * (0.93 + 0.1 * r()), v = 0.72 + 0.5 * r(); finger(cx, cy, a, l, L * 0.062, tone(v)); x.strokeStyle = "rgba(20,26,8,.35)"; x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a + 0.07) * l * 0.62, cy + Math.sin(a + 0.07) * l * 0.62); x.stroke(); } };
  const green = v => "rgb(" + [118, 142, 74].map(q => Math.min(255, q * v) | 0) + ")", straw = v => "rgb(" + [176, 142, 96].map(q => Math.min(255, q * v) | 0) + ")";
  x.save(); x.beginPath(); x.rect(0, 0, 256, 256); x.clip(); fan(128, 142, 118, green); x.restore();
  // the feather: leaflets off a midrib, foot at the left
  x.save(); x.beginPath(); x.rect(0, 258, 512, 124); x.clip(); for (let i = 0; i < 62; i++) { const u = i / 61, X = 8 + u * 470, l = 60 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.13 + u * 0.8)), 0.7); for (const q of [-1, 1]) finger(X, 320, q * (1.02 - 0.5 * u), l * (0.9 + 0.2 * r()), 2.5, green(0.7 + 0.55 * r())); } x.strokeStyle = "rgb(150,146,86)"; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 320); x.lineTo(486, 320); x.stroke(); x.restore();
  // the thatch under the crown
  x.save(); x.beginPath(); x.rect(258, 0, 126, 256); x.clip(); for (let i = 0; i < 150; i++) { const X = 258 + r() * 126, y = r() * 130, l = 70 + r() * 80; finger(X, y, Math.PI / 2 + (r() - 0.5) * 0.3, l, 5, straw(0.5 + 0.65 * r() * (0.5 + y / 200))); } x.restore();
  // trunks: thin rings on the tall one, a lattice of old leaf feet on the stout one
  const bark = (X, w, base, f) => { x.save(); x.beginPath(); x.rect(X, 0, w, 256); x.clip(); x.fillStyle = base; x.fillRect(X, 0, w, 256); f(); x.restore(); };
  bark(386, 62, "rgb(168,154,134)", () => { for (let i = 0; i < 46; i++) { const y = i * 5.6 + r() * 2; x.fillStyle = "rgba(66,54,40," + (0.18 + 0.3 * r()) + ")"; x.fillRect(386, y, 62, 1 + r() * 1.6); } for (let i = 0; i < 90; i++) { x.fillStyle = r() < 0.5 ? "rgba(60,50,38,.28)" : "rgba(220,208,186,.25)"; x.fillRect(386 + r() * 62, r() * 256, 1.3, 6 + r() * 26); } });
  bark(450, 62, "rgb(112,92,70)", () => { for (let j = 0; j < 20; j++) for (let i = -1; i < 4; i++) { const X = 450 + i * 21 + (j % 2) * 10.5, y = j * 12.8; x.fillStyle = "rgba(" + (k => [150, 126, 96].map(q => q * k | 0))(0.62 + 0.45 * r()) + ",1)"; x.beginPath(); x.moveTo(X, y + 6); x.lineTo(X + 10, y); x.lineTo(X + 20, y + 6); x.lineTo(X + 10, y + 13); x.fill(); } });
  // (what is cut away carries the leaf's own green, or every edge would have a black rim)
  const d = x.getImageData(0, 0, 512, 512).data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.98) { const q = i / 4 % 512 > 256 && i < 512 * 256 * 4 ? [140, 112, 74] : [104, 126, 64]; for (let k = 0; k < 3; k++) d[i + k] = d[i + k] * a + q[k] * (1 - a); } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), 512, 512); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const UVS = { fan: [0, 0, 256, 256], feather: [2, 260, 490, 380], skirt: [260, 2, 382, 254], tall: [388, 2, 446, 254], stout: [452, 2, 510, 254] };
class Fronds {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  // corners a b c d with their places in the picture (0 to 1 across, 0 to 1 down), a light and the way the light is caught
  quad(of, P, T, v, N) { const [x0, y0, x1, y1] = UVS[of]; for (const i of [0, 1, 2, 0, 2, 3]) { const c = Array.isArray(v) ? v[i] : v, n = Array.isArray(N[0]) ? N[i] : N; this.p.push(...P[i]); this.n.push(...n); this.c.push(c, c, c); this.u.push((x0 + (x1 - x0) * T[i][0]) / 512, (y0 + (y1 - y0) * T[i][1]) / 512); } }
  trunk(of, mid, rad, H, seg, steps, rep) {
    for (let k = 0; k < steps; k++) for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, t0 = k / steps, t1 = (k + 1) / steps, P = (t, q) => { const m = mid(t), r = rad(t); return [m[0] + Math.cos(q) * r, m[1], m[2] + Math.sin(q) * r]; };
      const N = q => [Math.cos(q), 0, Math.sin(q)], s = 0.92 + 0.12 * t1, v0 = (k * rep) % 1, v1 = Math.min(1, v0 + rep); this.quad(of, [P(t0, b), P(t0, a), P(t1, a), P(t1, b)], [[(i + 1) / seg, v1], [i / seg, v1], [i / seg, v0], [(i + 1) / seg, v0]], [s, s, s, s], [N(b), N(a), N(a), N(b)]); }
  }
  geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [["position", this.p, 3], ["normal", this.n, 3], ["color", this.c, 3], ["uv", this.u, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); g.computeBoundingSphere(); return g; }
}
function fanPalm(seed, near) {
  const K = new Fronds(), R = (i => () => hash(seed + i++, 7.7))(1), H = 20, bx = (R() - 0.5) * 1.6, bz = (R() - 0.5) * 1.6;
  K.trunk("tall", t => [bx * t * t, H * t, bz * t * t], t => 0.17 + 0.17 * Math.pow(1 - t, 3), H, near ? 8 : 4, near ? 10 : 3, near ? 1 / 2 : 1);
  const top = [bx, H, bz], sk = near ? 12 : 6;
  for (const [r0, r1, l, v] of near ? [[0.24, 0.72, 2.7, 0.7], [0.3, 0.95, 1.7, 0.95]] : [[0.28, 0.85, 2.3, 0.85]]) for (let i = 0; i < sk; i++) { const a = i / sk * TAU, b = (i + 1) / sk * TAU, P = (q, r, y) => [top[0] + Math.cos(q) * r, H - y, top[2] + Math.sin(q) * r], n = q => [Math.cos(q) * 0.9, 0.3, Math.sin(q) * 0.9]; K.quad("skirt", [P(a, r0, 0), P(b, r0, 0), P(b, r1, l), P(a, r1, l)], [[i % 3 / 3, 0], [(i % 3 + 1) / 3, 0], [(i % 3 + 1) / 3, 1], [i % 3 / 3, 1]], [v * 0.6, v * 0.6, v, v], [n(a), n(b), n(b), n(a)]); }
  const n = near ? 46 : 20;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, az = i * 2.39996 + R() * 0.5, el = 1.35 - 2.15 * Math.pow(u, 0.85) + (R() - 0.5) * 0.3, ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az), d = [ca * ce, se, sa * ce], roll = (R() - 0.5) * 1.1, s0 = [-sa, 0, ca], u0 = [-ca * se, ce, -sa * se], cr = Math.cos(roll), sr = Math.sin(roll), side = s0.map((q, j) => q * cr + u0[j] * sr);
    const L = 0.35 + R() * 0.4, F = (near ? 1.28 : 1.5) * (0.9 + R() * 0.25), e = [top[0] + d[0] * L, top[1] + 0.1 + d[1] * L, top[2] + d[2] * L], dull = u > 0.8 ? 0.8 : 1, v = (0.72 + 0.4 * R()) * dull, sag = 0.18 + 0.3 * u;
    // the blade is folded along its rib, and its tips hang: two halves, each bent once
    const at = (f, q) => { const fold = Math.abs(q) * 0.24 * F, hang = sag * f * f * F; return [e[0] + d[0] * f * F + side[0] * q * F - u0[0] * fold, e[1] + d[1] * f * F + side[1] * q * F - u0[1] * fold - hang, e[2] + d[2] * f * F + side[2] * q * F - u0[2] * fold]; };
    const N = [d[0] * 0.45 + 0.12, 0.72 + 0.3 * se, d[2] * 0.45 + 0.12], lo = -0.62, hi = 1.08, vt = f => (0.555 - f * 0.53), ut = q => 0.5 + q * 0.5;
    for (const q of near ? [[-1, 0], [0, 1]] : [[-1, 1]]) K.quad("fan", [at(lo, q[0]), at(lo, q[1]), at(hi, q[1]), at(hi, q[0])], [[ut(q[0]), vt(lo)], [ut(q[1]), vt(lo)], [ut(q[1]), Math.max(0, vt(hi))], [ut(q[0]), Math.max(0, vt(hi))]], [v * 0.6, v * 0.6, v * 1.12, v * 1.12], N);
  }
  return K.geometry();
}
function datePalm(seed, near) {
  const K = new Fronds(), R = (i => () => hash(seed + i++, 3.1))(1), H = 7.4; K.trunk("stout", t => [0, H * t, 0], t => t < 0.8 ? 0.52 - 0.1 * t : 0.42 + 0.45 * (t - 0.8) / 0.2, H, near ? 10 : 5, near ? 5 : 3, 1);
  const n = near ? 52 : 24, k = near ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), a = i * 2.39996 + R() * 0.4, len = 3.7 + R() * 0.8, rise = 1.5 - 1.6 * u, ca = Math.cos(a), sa = Math.sin(a), v = 0.68 + R() * 0.45, W = near ? 0.5 : 0.6, P = [];
    for (let j = 0; j <= k; j++) { const t = j / k, r = len * t * (0.35 + 0.65 * Math.min(1, 1.25 - rise * 0.5)) * (1 - 0.14 * t * t), y = H + 0.1 + rise * 1.9 * t - (1.4 + rise * 0.9) * t * t * 1.15; P.push([-1, 0, 1].map(s => [ca * r - sa * W * s, y - Math.abs(s) * W * 0.42, sa * r + ca * W * s])); }
    for (let j = 1; j <= k; j++) for (const h of [0, 1]) { const A = P[j - 1], B = P[j], t0 = (j - 1) / k, t1 = j / k, s = v * (0.72 + 0.4 * t1); K.quad("feather", [A[h], A[h + 1], B[h + 1], B[h]], [[t0, h / 2], [t0, h / 2 + 0.5], [t1, h / 2 + 0.5], [t1, h / 2]], [s * 0.85, s * 0.85, s, s], [ca * 0.4 - sa * (h ? 0.3 : -0.3), 0.85, sa * 0.4 + ca * (h ? 0.3 : -0.3)]); }
  }
  return K.geometry();
}

export class LosAngeles {
  constructor(city, Line) {
    this.city = city; this.Line = Line; this.t = 0; this.D = city.data; this.m = city.data.made; this.glow = []; this.turn = []; this.tops = []; const Y = this.Y = city.Y;
    this.matte = this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide })); this.shiny = this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45, side: THREE.DoubleSide }));
    if (city.detail) this._grain(city.detail.stuff);
    this.lit = this._mat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.K = new Map(); this.S = new Sheet(city.low ? 1024 : 2048);
    this._palms(); this._lots(); this._river(); this._beach(); this._pier(); this._hollywood(); this._downtown(); this._sign(); this._signs(); this._stars(); this._beyond(); this._stays();
    for (const [k, K] of this.K) { const [, kind] = k.split("|"); if (K.p.length) city._add(K.geometry(), this[kind], kind !== "lit"); } this.K = null; this._sheet();
    this.hour(city.night);
  }
  _mat(m) { this.city.mats.push(m); return m; }
  // What the landmarks are made of: weathered render laid on by where a face stands, and polished steel that has the sky in it.
  _grain(T) {
    const skin = (m, steel) => { m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uCement: T.cement, airLow: T.airLow, airHigh: T.airHigh, mirrorOn: T.mirrorOn, uDark: T.dark });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vFace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position; vFace = normal;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vFace; uniform sampler2D uCement; uniform vec3 airLow, airHigh; uniform float mirrorOn, uDark;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n{ vec3 a = abs(normalize(vFace)); vec2 q = a.y > .7 ? vAt.xz : a.x > a.z ? vAt.zy : vAt.xy;" + (steel
          ? " vec2 g = abs(fract(q / vec2(3.1, 1.25)) - .5); vec2 w = fwidth(q / vec2(3.1, 1.25)); float seam = min(1., smoothstep(.5 - w.x * 1.5, .5, g.x) + smoothstep(.5 - w.y * 1.5, .5, g.y)) * (1. - smoothstep(.1, .35, max(w.x, w.y))); vec2 cell = floor(q / vec2(3.1, 1.25)); diffuseColor.rgb *= (.9 + .16 * fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453)) * (1. - .26 * seam); }"
          : " float c = texture2D(uCement, q / 5.3).r, big = texture2D(uCement, q / 31. + .37).r, streak = texture2D(uCement, vec2(q.x * .4, q.y * .03)).r; diffuseColor.rgb *= (.62 + .55 * c + .32 * big) * (a.y > .7 ? 1. : .84 + .34 * streak); }"));
      if (steel) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (mirrorOn < .5) { vec3 N = normalize((vec4(normal, 0.) * viewMatrix).xyz), V = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz), R = reflect(-V, N); totalEmissiveRadiance += mix(mix(airLow, airHigh, clamp(R.y * 1.25, 0., 1.)), vec3(.10, .095, .09), 1. - smoothstep(-.06, .16, R.y)) * diffuseColor.rgb * .8 * (1. - .95 * uDark); }");
    }; m.customProgramCacheKey = () => steel ? "la-steel" : "la-render"; if (steel) m.color.setScalar(0.72); };
    skin(this.matte, false); skin(this.shiny, true);
  }
  _tex(t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.city.texs.push(t); return t; }
  kit(place, kind = "matte") { const k = place + "|" + kind; let K = this.K.get(k); if (!K) this.K.set(k, K = new Kit()); return K; }
  hour(n) { if (!this.lit) return; this.lit.color.setScalar(0.72 + 0.5 * n); if (this.signMat) this.signMat.color.setScalar(0.86 + 0.25 * n); }
  marked(k) { return this.D.buildings.filter(b => b.k === k); }
  foot(b) { let y = -Infinity, x = 0, z = 0; const n = b.p.length / 2; for (let i = 0; i < n; i++) { const a = b.p[i * 2] / 10, c = b.p[i * 2 + 1] / 10; y = Math.max(y, this.Y(a, c)); x += a / n; z += c / n; } return { x, y, z }; }

  // ---------------------------------------------------------------- palms: on the wide streets, in the park on the bluff, on the sand
  _palms() {
    const C = this.city, T = this.D.palms || [], cells = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const mat = this._mat(new THREE.MeshLambertMaterial({ map: this._tex(frondSheet()), alphaTest: 0.35, vertexColors: true, side: THREE.DoubleSide })), time = C.time || (C.time = { value: 0 });
    mat.onBeforeCompile = sh => { sh.uniforms.uPalm = time; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uPalm;").replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float f = position.y * position.y * 0.0006, a = uPalm * 0.9 + instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07; transformed.x += sin(a) * f; transformed.z += cos(a * 0.8) * f * 0.7; }\n#endif");
      // (a leaf is lit alike from both sides; further off its fingers thicken, so that the crown does not thin out)
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal *= faceDirection;").replace("#include <alphatest_fragment>", "{ vec2 px = fwidth(vMapUv) * 512.0; diffuseColor.a *= 1.0 + 0.22 * clamp(log2(max(px.x, px.y)), 0.0, 4.0); }\n#include <alphatest_fragment>"); };
    const shapes = [fanPalm(11, true), fanPalm(37, true), datePalm(5, true)], plain = [fanPalm(11, false), fanPalm(37, false), datePalm(5, false)]; C.geos.push(...shapes, ...plain);
    for (let i = 0; i < T.length; i += 2) {
      const x = T[i] / 10, z = T[i + 1] / 10, h = hash(x, z), bluff = x < AX(770) && x > AX(640), kind = h < (bluff ? 0.34 : x < AX(600) ? 0 : 0.07) ? 2 : hash(z, x) < 0.5 ? 0 : 1, k = KEY(Math.floor(x / 256), Math.floor(z / 256));
      let c = cells.get(k); if (!c) cells.set(k, c = [[], [], []]); c[kind].push(x, z);
    }
    for (const c of cells.values()) {
      const all = c.flat(), n = all.length / 2; let sx = 0, sz = 0; for (let i = 0; i < n; i++) { sx += all[i * 2]; sz += all[i * 2 + 1]; }
      const grove = { x: sx / n, z: sz / n, near: [], far: [] };
      c.forEach((L, v) => {
        const m = L.length / 2; if (!m) return; const a = new THREE.InstancedMesh(shapes[v], mat, m), b = new THREE.InstancedMesh(plain[v], mat, m);
        for (let i = 0; i < m; i++) {
          const x = L[i * 2], z = L[i * 2 + 1], r1 = hash(x + 3, z), r2 = hash(x, z + 9), y = this.Y(x, z) - 0.05, tall = v === 2 ? 0.85 + 0.35 * r1 : x < AX(600) ? 0.5 + 0.35 * r1 : 0.62 + 0.55 * r1, w = v === 2 ? tall : 0.95 + 0.25 * r2, t = 0.85 + 0.3 * r2;
          Q.setFromAxisAngle(up, r1 * TAU); M.compose(P.set(x, y, z), Q, S.set(w, tall, w)); a.setMatrixAt(i, M); b.setMatrixAt(i, M); a.setColorAt(i, col.setRGB(t, t * (0.96 + 0.06 * r1), t * 0.95)); b.setColorAt(i, col); C._dot(x, z, v === 2 ? 0.5 : 0.3, y + 5); C.loose.push({ kind: "tree", x, z, y, r: v === 2 ? 0.5 : 0.3, h: (v === 2 ? 9 : 20) * tall, parts: [[a, i], [b, i]] });
        }
        for (const q of [a, b]) { q.computeBoundingSphere(); q.castShadow = !C.low; C.group.add(q); } a.visible = false; grove.near.push(a); grove.far.push(b);
      });
      C.groves.push(grove);
    }
  }

  // ---------------------------------------------------------------- car parks: the white lines of their stalls (the cars come with the street's, js/city.js)
  _lots() {
    const q = this.D.lots || [], C = this.city, Y = this.Y, cells = new Map(), W = 0.11, D = 5.2;
    for (let i = 0; i < q.length; i += 4) {
      const ax = q[i] / 10, az = q[i + 1] / 10, l = Math.hypot(q[i + 2] / 10 - ax, q[i + 3] / 10 - az), tx = (q[i + 2] / 10 - ax) / l, tz = (q[i + 3] / 10 - az) / l, k = KEY(Math.floor(ax / 512), Math.floor(az / 512)); let P = cells.get(k); if (!P) cells.set(k, P = []);
      const at = (s, d) => { const x = ax + tx * s - tz * d, z = az + tz * s + tx * d; return [x, Y(x, z) + 0.035, z]; };
      for (let s = 0, n = Math.round(l / 2.7), j = 0; j <= n; j++, s += 2.7) for (const [d0, d1] of [[0, D / 2], [D / 2, D]]) { const a = at(s - W / 2, d0), b = at(s + W / 2, d0), c = at(s + W / 2, d1), e = at(s - W / 2, d1); P.push(...a, ...c, ...b, ...a, ...e, ...c); }
    }
    const mat = this._mat(new THREE.MeshStandardMaterial({ color: 0xc9c6bb, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    for (const P of cells.values()) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); C._add(g, mat, false); }
  }

  // ---------------------------------------------------------------- the river: concrete banks, the trickle down the middle, paint on the slopes, bridges, pylons
  _river() {
    const R = this.m.river, C = this.city, Y = this.Y, x0 = Math.floor((R.x - R.rim) / 8) * 8 - 8, x1 = Math.ceil((R.x + R.rim) / 8) * 8 + 8, z0 = Math.ceil(R.z0 / 8) * 8, z1 = Math.floor(R.z1 / 8) * 8;
    const cv = document.createElement("canvas"); cv.width = cv.height = 512; { const x = cv.getContext("2d"); x.fillStyle = "#b5ae9c"; x.fillRect(0, 0, 512, 512); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 5200; i++) { const v = 130 + r() * 70 | 0; x.fillStyle = "rgba(" + v + "," + (v - 4) + "," + (v - 16) + ",.28)"; x.fillRect(r() * 512, r() * 512, 1 + r() * 5, 1 + r() * 5); }
      for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 40); x.save(); x.translate(r() * 512, r() * 512); x.scale(1 + r() * 2, 0.4 + r()); g.addColorStop(0, "rgba(74,70,58,.11)"); g.addColorStop(1, "rgba(70,64,54,0)"); x.fillStyle = g; x.fillRect(-40, -40, 80, 80); x.restore(); }
      x.strokeStyle = "rgba(62,57,48,.65)"; x.lineWidth = 2.5; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(0, i * 170 + 40); x.lineTo(512, i * 170 + 40); x.moveTo(i * 170 + 60, 0); x.lineTo(i * 170 + 60, 512); x.stroke(); } x.lineWidth = 1; for (let i = 0; i < 9; i++) { let a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 50; b += r() * 26; x.lineTo(a, b); } x.stroke(); } }
    const tex = this._tex(new THREE.CanvasTexture(cv)); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const skin = (xs, step, dy, mat, uv) => { const p = [], u = [], idx = [], n = xs.length; for (let z = z0, j = 0; z <= z1; z += step, j++) for (let i = 0; i < n; i++) { p.push(xs[i], Y(xs[i], z) + dy, z); u.push(xs[i] / uv, z / uv); if (j && i) { const o = j * n + i; idx.push(o - n - 1, o - 1, o, o - n - 1, o, o - n); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); return C._add(g, mat, false); };
    const xs = []; for (let x = x0; x <= x1; x += 4) xs.push(x);
    skin(xs, 4, 0.05, this._mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide })), 11);
    skin([R.x - 4.2, R.x - 3, R.x, R.x + 3, R.x + 4.2], 4, 0.085, this._mat(new THREE.MeshStandardMaterial({ color: 0x2e3b36, roughness: 0.07, metalness: 0.35, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, side: THREE.DoubleSide })), 9);
    // paint on the banks
    const tags = [["ANGELES", "#e8402f", "#ffd23e"], ["RIG HERO", "#25b7c9", "#10243a"], ["SUNSET", "#f58a1f", "#6c1d6e"], ["LOW & SLOW", "#8ccf3c", "#16301a"], ["RIVER RATS", "#d84bb0", "#2a1040"], ["K94", "#f4f1e6", "#1b53b4"]].map(([t, a, b]) => this.S.put(512, 150, (x, w, h) => {
      x.lineJoin = "round"; x.font = "italic 900 104px Impact, " + FONT; x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 26; x.strokeStyle = b; x.strokeText(t, w / 2, h / 2 + 4, w - 50); const g = x.createLinearGradient(0, 20, 0, h - 20); g.addColorStop(0, "#fff6d8"); g.addColorStop(0.35, a); g.addColorStop(1, b); x.fillStyle = g; x.fillText(t, w / 2, h / 2 + 4, w - 50); x.lineWidth = 2.5; x.strokeStyle = "#fff"; x.strokeText(t, w / 2, h / 2 + 4, w - 50); }));
    for (let z = z0 + 90, i = 0; z < z1 - 70; z += 34 + 34 * hash(i, 3), i++) {
      const sd = i % 2 ? 1 : -1; if (sd < 0 && R.ramps.some(q => Math.abs(z - q[0] - q[1] * R.long / 2) < R.long / 2 + 20)) continue;
      const r = tags[Math.floor(hash(i, 1) * 5.99)], len = 22 + 15 * hash(i, 2), a = R.floor + 1.6, b = a + len * 0.34, N = 7;
      // (the slope faces the middle: read from there, the words run the other way on the other bank)
      for (let k = 0; k < N; k++) { const u0 = k / N, u1 = (k + 1) / N, za = z + (u0 - 0.5) * len * sd, zb = z + (u1 - 0.5) * len * sd, P = (d, zz) => [R.x + sd * d, Y(R.x + sd * d, zz) + 0.13, zz], w = r[2] - r[0]; this.S.lay([r[0] + w * u0, r[1], r[0] + w * u1, r[3]], [P(b, za), P(b, zb), P(a, zb), P(a, za)]); }
    }
    // bridges: closed to traffic, and high enough to run under
    for (const [v, kind] of [[22, "plain"], [720, "old"], [1620, "arch"], [2060, "old"], [2666, "plain"]]) this._bridge(AZ(v), kind, R);
    // pylons and their wires down the far bank
    const K = this.kit("pylons"), W = []; let was = null;
    for (let z = z0 + 60; z < z1; z += 190) {
      const x = R.x + R.rim + 15, y = Y(x, z), H = 34, arms = [[20, 7], [26, 5.5], [32, 4]]; for (const a of [-1, 1]) for (const b of [-1, 1]) { K.bar([x + a * 3, y, z + b * 3], [x + a * 0.8, y + 20, z + b * 0.8], 0.13, STEEL, 4); K.bar([x + a * 0.8, y + 20, z + b * 0.8], [x, y + H + 3, z], 0.1, STEEL, 4); }
      for (let k = 0; k < 4; k++) { const h0 = k * 5, h1 = h0 + 5, w0 = 3 - 0.11 * h0, w1 = 3 - 0.11 * h1; for (const s of [-1, 1]) { K.bar([x - w0 * s, y + h0, z - w0], [x + w1 * s, y + h1, z - w1], 0.06, STEEL, 3); K.bar([x - w0, y + h0, z + w0 * s], [x - w1, y + h1, z - w1 * s], 0.06, STEEL, 3); } }
      const tips = []; for (const [h, w] of arms) { K.bar([x - w, y + h, z], [x + w, y + h, z], 0.12, STEEL, 4); for (const s of [-1, 1]) tips.push([x + w * s, y + h - 1, z]); } C._dot(x, z, 3.2, y + 20);
      if (was) tips.forEach((t, i) => { const a = was[i]; for (let k = 0; k < 8; k++) { const q = u => [a[0] + (t[0] - a[0]) * u, a[1] + (t[1] - a[1]) * u - 18 * u * (1 - u), a[2] + (t[2] - a[2]) * u]; W.push(...q(k / 8), ...q((k + 1) / 8)); } }); was = tips;
    }
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(W, 3)); C.group.add(new THREE.LineSegments(g, this._mat(new THREE.LineBasicMaterial({ color: 0x24282b, transparent: true, opacity: 0.6 })))); }
  }
  _bridge(z, kind, R) {
    const C = this.city, K = this.kit("river"), Y = this.Y, xa = R.x - R.rim - 7, xb = R.x + R.rim + 76, y = Math.max(Y(xa, z), Y(R.x + R.rim + 6, z)) + 0.55, w = kind === "plain" ? 26 : 15, c = kind === "arch" ? lin("#d6d3ca") : CONCRETE, dim = c.map(q => q * 0.72), len = xb - xa, mx = (xa + xb) / 2;
    K.box(mx, y - 0.55, z, len, 1.1, w, c); K.box(mx, y + 0.02, z, len, 0.06, w - 2, lin("#4a4a4c")); for (const s of [-1, 1]) { K.box(mx, y + 0.5, z + s * (w / 2 - 0.25), len, 1.0, 0.4, c); K.box(mx, y - 1.35, z + s * (w / 2 - 1.4), len, 0.7, 0.8, dim); }
    // the abutments, and the foot of the bridge on each bank
    for (const s of [-1, 1]) { const x = R.x + s * (R.rim - 3.5); K.box(x, y - 2.2, z, 9, 4, w - 0.6, dim); this._solid(x, z, 9, w - 0.6, y); }
    for (const s of [-1, 1]) for (const q of [-1, 1]) { const x = R.x + s * 13; K.cyl(x, Y(x, z) - 0.4, z + q * (w / 2 - 3), 0.95, 0.8, y - 1 - Y(x, z) + 0.4, c, 10); C._dot(x, z + q * (w / 2 - 3), 1.0, y); }
    // closed: a wall across the road, with boards on it
    this._solid(xa - 0.4, z, 0.8, w, y + 1.4); K.box(xa - 0.4, y + 0.3, z, 0.7, 2.2, w, c); const r = this.closed || (this.closed = this.S.put(512, 128, (x, a, b) => { x.fillStyle = "#e9e6dc"; x.fillRect(0, 0, a, b); x.fillStyle = "#e0601c"; for (let i = -2; i < 14; i++) { x.beginPath(); x.moveTo(i * 46, b); x.lineTo(i * 46 + 24, b); x.lineTo(i * 46 + 74, 0); x.lineTo(i * 46 + 50, 0); x.fill(); } x.fillStyle = "#1c1c1c"; x.fillRect(90, 24, a - 180, b - 48); words(x, "BRIDGE CLOSED", a / 2, b / 2 + 2, 48, "#fff", a - 200); }));
    for (let q = -w / 2 + 4; q <= w / 2 - 3.9; q += 7) this.S.face(r, xa - 0.78, y + 0.7, z + q, -Math.PI / 2, 6, 1.4);
    if (kind === "old") for (let x = xa + 10; x < xb; x += 17) for (const s of [-1, 1]) { K.box(x, y + 1.7, z + s * (w / 2 - 0.25), 0.9, 2.6, 0.7, c); K.cyl(x, y + 3, z + s * (w / 2 - 0.25), 0.09, 0.06, 2.4, DARK, 6); this.kit("river", "lit").ball(x, y + 5.6, z + s * (w / 2 - 0.25), 0.3, lin("#ffe9bd")); }
    if (kind === "old") for (const s of [-1, 1]) for (const x0 of [-13, 13]) for (let i = 0; i < 10; i++) { const f = u => [R.x + x0 * (x0 > 0 ? 1 : 1) + (u - 0.5) * 26 - (x0 > 0 ? 0 : 0), y - 1.4 - 3.4 * Math.pow(Math.abs(u - 0.5) * 2, 2.2), z + s * (w / 2 - 0.5)], a = f(i / 10), b = f((i + 1) / 10); if (Math.abs(a[0] - R.x) < R.floor + 6) K.quad(a, b, [b[0], y - 1, b[2]], [a[0], y - 1, a[2]], c); }
    if (kind === "arch") for (const s of [-1, 1]) for (let q = 0; q < 4; q++) {
      const a0 = xa + 6 + q * 38, span = 38, H = q === 1 ? 13 : 9.5, f = u => { const h = 4 * u * (1 - u) * H; return [a0 + span * u, y + h - 0.2, z + s * (w / 2 + 0.3 + h * 0.19)]; };
      for (let i = 0; i < 14; i++) K.bar(f(i / 14), f((i + 1) / 14), 0.55, c, 6); for (let i = 2; i < 13; i++) { const p = f(i / 14); K.bar(p, [p[0], y, z + s * (w / 2 - 0.2)], 0.05, STEEL, 3); }
      this.kit("river", "lit").box(a0 + 1, y + 1.2, z + s * (w / 2 + 0.3), 0.3, 0.3, 0.3, lin(["#ff5a3c", "#ffb13c", "#3cc7ff", "#c05cff"][q]));
    }
  }
  _solid(x, z, w, d, top) { const C = this.city, a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2; C._seg(a, c, b, c, 0, -1, top); C._seg(a, e, b, e, 0, 1, top); C._seg(a, c, a, e, -1, 0, top); C._seg(b, c, b, e, 1, 0, top); }

  // ---------------------------------------------------------------- the sand and the surf
  _beach() {
    const C = this.city, Y = this.Y, K = this.kit("beach"), coast = this.m.coast, L = new this.Line(coast.flat(), 1), o = {};
    // two lines of foam, and the wet sand behind them
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 64; { const x = cv.getContext("2d"); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 900; i++) { const q = r(), y = 64 * (1 - Math.pow(q, 1.8)); x.fillStyle = "rgba(255,255,255," + (0.16 + 0.6 * (1 - q)) + ")"; x.beginPath(); x.ellipse(r() * 512, y, 3 + r() * 13 * (1.1 - q), 1 + r() * 2.4, 0, 0, TAU); x.fill(); } }
    const tex = this._tex(new THREE.CanvasTexture(cv)); tex.wrapS = THREE.RepeatWrapping;
    const ribbon = (in_, out, y, mat) => { const p = [], u = [], idx = []; let j = 0; for (let s = 0; s <= L.len; s += 12, j++) { for (const d of [in_, out]) { L.at(s, d, o); p.push(o.x, y(o.x, o.z), o.z); u.push(s / 40, d === in_ ? 0 : 1); } if (j) { const q = j * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = C._add(g, mat, false); m.receiveShadow = false; return m; };
    const side = (() => { L.at(900, 6, o); return Y(o.x, o.z) > 0.1 ? 1 : -1; })();      // which side of the line is land
    const foam = this._mat(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 }));
    this.foam = [[1.5, -5, 0.07], [-11, -17, 0.05], [-24, -31, 0.05]].map(([a, b, h]) => ribbon(a * side, b * side, () => h, foam));
    ribbon(7 * side, -1 * side, (x, z) => Math.max(0.02, Y(x, z)) + 0.045, this._mat(new THREE.MeshStandardMaterial({ color: 0x6d5f49, roughness: 0.25, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
    // lifeguard towers, nets, umbrellas
    const sky = lin("#7fb4cc"), roof = lin("#d8d5ca");
    for (let v = 90; v < 1450; v += 190) {
      if (Math.abs(v - 640) < 90) v += 120; const x = AX(388), z = AZ(v), y = Y(x, z); for (const a of [-1, 1]) for (const b of [-1, 1]) K.cyl(x + a * 1.5, y - 0.3, z + b * 1.5, 0.12, 0.12, 2, WOOD, 5);
      K.box(x, y + 1.7, z, 4.6, 0.18, 4.6, WOOD); K.box(x + 0.3, y + 3, z, 2.9, 2.5, 2.9, sky); K.box(x - 1.17, y + 3.2, z, 0.06, 1.1, 2.3, DARK); K.box(x + 0.1, y + 4.35, z, 4.2, 0.2, 4, roof); for (const s of [-1, 1]) K.box(x, y + 2.4, z + s * 2.2, 4.6, 0.08, 0.08, WHITE); K.box(x + 3.6, y + 0.85, z, 3.4, 0.12, 1.1, WOOD, 0, 0, -0.5); K.box(x - 0.6, y + 3, z + 1.48, 1.1, 0.3, 0.05, lin("#c8352b")); C._dot(x, z, 2.1, y + 4);
    }
    for (let v = 130; v < 1400; v += 33) {
      if (Math.abs(v - 640) < 75) continue; for (let i = 0; i < 2; i++) { const r = hash(v, i), x = AX(352 + 130 * r), z = AZ(v + 20 * hash(i, v)), y = Y(x, z), c = lin(["#d9452f", "#f2c230", "#2f84c9", "#ede8da", "#2f9c7c", "#e77aa4"][Math.floor(hash(i + 5, v) * 5.99)]); if (r > 0.86) { for (const s of [-1, 1]) K.cyl(x, y, z + s * 4.5, 0.06, 0.06, 2.5, WOOD, 5); K.box(x, y + 1.9, z, 0.03, 0.9, 9, lin("#d9d6c6")); continue; } K.cyl(x, y - 0.2, z, 0.035, 0.035, 2.2, WHITE, 4, true); K.geo(new THREE.ConeGeometry(1.35, 0.55, 8, 1, true), c, K.at(x, y + 2.05, z, 0, 0.12, 0.1)); K.box(x + 1.1, y + 0.05, z + 0.4, 1.9, 0.06, 0.8, lin(["#f0e3c8", "#4d9fb5", "#d86a4a"][Math.floor(r * 2.99)]), r * 6); }
    }
  }

  // ---------------------------------------------------------------- the pier: planks, piles, the wheel, the coaster, the sign over its gate
  _pier() {
    const C = this.city, D = this.m.deck, K = this.kit("pier"), G = this.kit("pier", "lit"); this.deck = D;
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; { const x = cv.getContext("2d"); let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 16; i++) { const v = 0.75 + r() * 0.4; x.fillStyle = "rgb(" + (134 * v | 0) + "," + (112 * v | 0) + "," + (86 * v | 0) + ")"; x.fillRect(0, i * 16, 256, 15); x.fillStyle = "rgba(30,22,15,.8)"; x.fillRect(0, i * 16 + 15, 256, 1.5); x.fillRect(r() * 256, i * 16, 1.5, 15); for (let k = 0; k < 9; k++) { x.fillStyle = "rgba(50,38,26," + r() * 0.3 + ")"; x.fillRect(r() * 256, i * 16 + r() * 14, 20 + r() * 70, 1); } } }
    const tex = this._tex(new THREE.CanvasTexture(cv)); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; const p = [], u = [];
    for (const ring of this.m.pier) {
      const pts = ring.filter(q => q[0] < AX(584)).map(q => new THREE.Vector2(q[0], q[1])), n = pts.length; if (n < 3) continue;
      for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) { const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]], up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; for (const v of up ? [a, b, c] : [a, c, b]) { p.push(v.x, D + 0.1, v.y); u.push(v.x / 4, v.y / 4); } }
      let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; } const s = area > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], l = a.distanceTo(b); if (l < 0.3 || a.x > AX(575) && b.x > AX(575)) continue; const tx = (b.x - a.x) / l, tz = (b.y - a.y) / l, nx = tz * s * 0.95, nz = -tx * s * 0.95, low = Math.min(this.Y(a.x + nx * 8, a.y + nz * 8), this.Y(b.x + nx * 8, b.y + nz * 8), 0) - 0.5;
        K.quad([a.x + nx, low, a.y + nz], [b.x + nx, low, b.y + nz], [b.x + nx, D - 0.9, b.y + nz], [a.x + nx, D - 0.9, a.y + nz], lin("#2a211a")); K.quad([a.x + nx * 1.3, D - 1, a.y + nz * 1.3], [b.x + nx * 1.3, D - 1, b.y + nz * 1.3], [b.x + nx * 1.3, D + 0.12, b.y + nz * 1.3], [a.x + nx * 1.3, D + 0.12, a.y + nz * 1.3], WOOD); K.quad([a.x + nx * 1.3, D + 0.12, a.y + nz * 1.3], [b.x + nx * 1.3, D + 0.12, b.y + nz * 1.3], [b.x, D + 0.12, b.y], [a.x, D + 0.12, a.y], WOOD);
        const m = Math.max(1, Math.round(l / 5)); for (let k = 0; k < m; k++) { const t = (k + 0.5) / m * l, x = a.x + tx * t + nx * 1.35, z = a.y + tz * t + nz * 1.35; K.cyl(x, low - 0.5, z, 0.3, 0.26, D - 0.6 - low, PILE, 6, true); if (k) K.bar([x, 0.6, z], [x - tx * l / m, D - 1, z - tz * l / m], 0.1, PILE, 4); }
      }
    }
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); C._add(g, this._mat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide })), false); }
    // the rail round it: what js/city.js makes solid
    const teal = lin("#4f8fa0");
    for (const w of this.D.walls) if (w.k === "pier") for (let i = 0; i + 3 < w.p.length; i += 2) { const a = [w.p[i] / 10, w.p[i + 1] / 10], b = [w.p[i + 2] / 10, w.p[i + 3] / 10], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.4)); for (const h of [0.55, 1.15]) K.bar([a[0], D + h, a[1]], [b[0], D + h, b[1]], 0.055, h > 1 ? WHITE : teal, 4); for (let k = 0; k <= n; k++) K.cyl(a[0] + (b[0] - a[0]) * k / n, D, a[1] + (b[1] - a[1]) * k / n, 0.06, 0.06, 1.2, teal, 4, true); }
    this._wheel(D); this._coaster(D, K);
    // the sign over the way down to it
    { const x = AX(703), z = AZ(664.5), y = this.Y(x, z) + 5.4, r = this.S.put(1024, 430, (c, w, h) => { const b = c.createLinearGradient(0, 0, 0, h); b.addColorStop(0, "#1d5fae"); b.addColorStop(1, "#123f80"); c.beginPath(); c.moveTo(20, h - 20); c.lineTo(20, 190); c.quadraticCurveTo(w / 2, -130, w - 20, 190); c.lineTo(w - 20, h - 20); c.closePath(); c.fillStyle = b; c.fill(); c.lineWidth = 12; c.strokeStyle = "#f4f2e8"; c.stroke(); c.shadowColor = "#bfe6ff"; c.shadowBlur = 12; words(c, "SANTA MONICA", w / 2, 128, 92, "#fff", 760, 800); words(c, "\u2605  YACHT HARBOR  \u2605", w / 2, 222, 64, "#fff", 900, 700); words(c, "SPORT FISHING \u2022 BOATING", w / 2, 298, 62, "#fff", 900, 700); words(c, "CAFES", w / 2, 370, 62, "#ffd9a0", 500, 700); });
      this.S.face(r, x, y + 2.9, z, Math.PI / 2, 14, 5.9, true); for (const s of [-1, 1]) { K.box(x, y - 1.4, z + s * 7.1, 0.5, 8, 0.5, lin("#1d5fae")); C._dot(x, z + s * 7.1, 0.35, y + 3); } for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; G.ball(x, y + 0.3 + 5.2 * (1 - t * t * 0.55), z + t * 6.9, 0.11, lin("#ffe2a0")); } }
  }
  _wheel(D) {
    const b = this.marked("wheel")[0]; if (!b) return; const f = this.foot(b), C = this.city, R = 12.6, hub = D + 15.2, yaw = Math.PI / 4, g = new THREE.Group(); g.position.set(f.x, hub, f.z); g.rotation.y = yaw;      // its plane: local x and y
    const K = new Kit(), L = new Kit(), N = 20, red = lin("#c93a2c"), P = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    for (const z of [-1.1, 1.1]) for (let i = 0; i < N * 2; i++) { const a = i / N / 2 * TAU, c = (i + 1) / N / 2 * TAU; K.bar(P(a, R, z), P(c, R, z), 0.1, WHITE, 4); K.bar(P(a, R * 0.62, z), P(c, R * 0.62, z), 0.07, WHITE, 4); if (i % 2 === 0) { K.bar(P(a, 0.8, z), P(a, R, z), 0.07, WHITE, 4); K.bar(P(a, R * 0.62, z), P(c, R, z), 0.045, WHITE, 3); for (let k = 1; k < 12; k++) L.ball(...P(a, R * k / 12, z + Math.sign(z) * 0.14), 0.1, lin(["#ff4f3a", "#ffd84a", "#46b4ff", "#ffffff"][(i / 2 + k >> 1) % 4]), 7); } L.ball(...P(a, R, z + Math.sign(z) * 0.14), 0.12, lin("#fff2c8"), 7); }
    for (let i = 0; i < N; i++) { const a = i / N * TAU; K.bar(P(a, R, -1.1), P(a, R, 1.1), 0.07, WHITE, 4); } K.geo(new THREE.CylinderGeometry(1, 1, 3, 14), red, K.at(0, 0, 0, 0, Math.PI / 2));
    const spin = this.spin = new THREE.Group(), bulbs = L.geometry(), m = new THREE.Mesh(weld(slim(K.geometry())), this.matte); bulbs.deleteAttribute("normal"); const l = new THREE.Mesh(weld(slim(bulbs)), this.lit); m.castShadow = true; spin.add(m, l); g.add(spin);
    // its seats, which hang level as it turns
    const s = new Kit(); s.cyl(0, -2.0, 0, 0.75, 0.95, 0.9, [1, 1, 1], 10); s.cyl(0, -0.55, 0, 1.15, 0.1, 0.5, [1, 1, 1], 10); for (const q of [-0.8, 0.8]) s.bar([q, -1.1, 0], [q, -0.4, 0], 0.04, [1, 1, 1], 3);
    const cars = this.cars = new THREE.InstancedMesh(s.geometry(), this.matte, N), c = new THREE.Color(); for (let i = 0; i < N; i++) cars.setColorAt(i, c.set(["#d33a2c", "#f0c534", "#2c7fc4", "#35a06b"][i % 4])); cars.castShadow = true; cars.frustumCulled = false; g.add(cars); this.wheelR = R;
    C.group.add(g); this._turnWheel(0);
    // the legs it stands on
    const W = this.kit("pier"), ux = Math.cos(yaw), uz = -Math.sin(yaw), vx = Math.sin(yaw), vz = Math.cos(yaw); for (const q of [-1, 1]) for (const e of [-1, 1]) { const x = f.x + ux * e * 6.5 + vx * q * 3.4, z = f.z + uz * e * 6.5 + vz * q * 3.4; W.bar([x, D, z], [f.x + vx * q * 1.7, hub, f.z + vz * q * 1.7], 0.26, lin("#2f6fa8"), 6); C._dot(x, z, 0.4, hub); }
  }
  _turnWheel(a) { const M = new THREE.Matrix4(), s = this.spin, R = this.wheelR; s.rotation.z = a; for (let i = 0; i < 20; i++) { const q = a + i / 20 * TAU; this.cars.setMatrixAt(i, M.makeTranslation(Math.cos(q) * R, Math.sin(q) * R, 0)); } this.cars.instanceMatrix.needsUpdate = true; }
  _coaster(D, K) {
    // one loop of yellow track round the wheel, on white posts
    const cx = AX(330), cz = AZ(601), N = 150, red = lin("#c8342a"), yel = lin("#eeb42a"), at = this.rail = u => { const a = u * TAU, wob = Math.sin(a * 3) * 3.2; return [cx + Math.cos(a) * (66 + 5 * Math.sin(a * 2)), D + 9.6 + 3.1 * Math.sin(a * 4 + 0.6) + 2.2 * Math.sin(a * 2 + 2), cz + Math.sin(a) * 18.5 + wob * Math.sin(a) * 0.5]; };
    for (let i = 0; i < N; i++) { const a = at(i / N), b = at((i + 1) / N), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, ox = -dz / l * 0.55, oz = dx / l * 0.55; for (const s of [-1, 1]) K.bar([a[0] + ox * s, a[1], a[2] + oz * s], [b[0] + ox * s, b[1], b[2] + oz * s], 0.09, yel, 4); K.bar([a[0], a[1] - 0.5, a[2]], [b[0], b[1] - 0.5, b[2]], 0.17, red, 5); K.bar([a[0] - ox, a[1], a[2] - oz], [a[0] + ox, a[1], a[2] + oz], 0.05, yel, 3); if (i % 4 === 0) { K.bar([a[0], D, a[2]], [a[0], a[1] - 0.5, a[2]], 0.14, WHITE, 5); this.city._dot(a[0], a[2], 0.2, a[1]); } }
    const t = new Kit(); t.box(0, 0.55, 0, 1.3, 0.75, 2.1, [1, 1, 1]); t.box(0, 1.1, 0.6, 1.2, 0.7, 0.25, [0.1, 0.1, 0.1]); t.ball(-0.3, 1.25, 0.1, 0.2, lin("#8a5a3c")); t.ball(0.3, 1.25, 0.1, 0.2, lin("#c99a72"));
    const m = this.train = new THREE.InstancedMesh(t.geometry(), this.matte, 5), c = new THREE.Color(); for (let i = 0; i < 5; i++) m.setColorAt(i, c.set(i ? "#2c62b8" : "#d8362a")); m.frustumCulled = false; this.city.group.add(m); this._run(0);
  }
  _run(u) { const M = new THREE.Matrix4(), e = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < 5; i++) { const q = ((u - i * 0.0062) % 1 + 1) % 1, a = this.rail(q), b = this.rail((q + 0.003) % 1); M.lookAt(e.set(...a), t.set(...b), up); M.setPosition(a[0], a[1], a[2]); this.train.setMatrixAt(i, M); } this.train.instanceMatrix.needsUpdate = true; }

  // ---------------------------------------------------------------- Hollywood: the Chinese Theatre, Capitol Records, the dome
  _hollywood() {
    const C = this.city;
    for (const b of this.marked("chinese")) {
      const y = this.foot(b).y, K = this.kit("hollywood"), G = this.kit("hollywood", "lit"), cx = -1445.7, buff = lin("#b08d68"), deep = lin("#5e1a13"), gold = lin("#d8a648");
      K.loft(b.p, [{ y: y - 4, s: 1, c: deep }, { y: y + 1.1, s: 1, c: deep }, { y: y + 7.4, s: 1, c: buff }, { y: y + 8.1, s: 1, c: CORAL, cap: lin("#6c6a66") }]); K.box(cx, y + 9.5, -1066, 38, 19, 40, buff); K.box(cx, y + 19.2, -1066, 39, 0.7, 41, CORAL);
      // the great front: two red columns, a stone dragon between them, a steep bronze roof over it
      const z = -1034.5; K.box(cx, y + 9.5, z - 3, 17, 19, 5, deep); K.box(cx, y + 9.5, z - 0.35, 7, 10.5, 0.5, lin("#cfc3a8")); for (let i = 0; i < 9; i++) { const a = i / 8 * 3.4, r = 2.2; K.ball(cx + Math.sin(a * 1.9) * r, y + 5.6 + i, z + 0.05, 0.55, lin("#a59a80")); } K.box(cx, y + 2.1, z - 0.3, 6.4, 3.6, 0.6, DARK);
      for (const s of [-1, 1]) { K.cyl(cx + s * 5.6, y, z + 1, 1.25, 1.05, 15.5, CORAL, 14); K.cyl(cx + s * 5.6, y + 15.3, z + 1, 1.2, 1.9, 1.4, DARK, 12); K.cyl(cx + s * 5.6, y + 3.4, z + 1, 1.34, 1.3, 0.5, gold, 14); K.cyl(cx + s * 5.6, y + 12, z + 1, 1.24, 1.2, 0.5, gold, 14); C._dot(cx + s * 5.6, z + 1, 1.3, y + 10); }
      const rim = [[12.8, 7.6, 16.2], [11.2, 6.2, 16.6], [9, 4.6, 18.4], [7.3, 3.1, 21], [6.2, 1.9, 24.2], [5.4, 1.0, 27.6]], q = (k, i) => { const [a, d, h] = rim[k], s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; return [cx + s[0] * a, y + h + (k ? 0 : 0.9), z - 1.6 + s[1] * d]; }; for (let k = 1; k < rim.length; k++) for (let i = 0; i < 4; i++) K.quad(q(k - 1, i), q(k - 1, i + 1), q(k, i + 1), q(k, i), BRONZE.map(v => v * (0.8 + 0.08 * k)));
      K.box(cx, y + 27.9, z - 1.6, 12.4, 0.7, 2.3, gold); for (const s of [-1, 1]) { K.geo(new THREE.ConeGeometry(0.5, 3, 6), gold, K.at(cx + s * 6, y + 29.3, z - 1.6, 0, 0, -s * 0.35)); K.bar([cx + s * 12.6, y + 17.1, z + 5.8], [cx + s * 14.1, y + 19, z + 7], 0.18, gold, 5); }
      // the court between the wings: pale slabs; on the walls, pilasters, a frieze and dark red panels with brass studs; stone dogs, poster cases
      { const slab = lin("#a49a88"), joint = lin("#857c6c"); for (let i = -6; i < 6; i++) for (let j = 0; j < 14; j++) { const x0 = cx + i * 2.2, z0 = z + 2 + j * 2.1, P = (x, zz) => [x, this.Y(x, zz) + 0.07, zz]; if (z0 > -1003.5) continue; K.quad(P(x0, z0), P(x0, z0 + 2.1), P(x0 + 2.2, z0 + 2.1), P(x0 + 2.2, z0), joint); K.quad(...[[x0 + 0.05, z0 + 0.05], [x0 + 0.05, z0 + 2.05], [x0 + 2.15, z0 + 2.05], [x0 + 2.15, z0 + 0.05]].map(([a, b]) => { const p = P(a, b); p[1] += 0.015; return p; }), slab.map(v => v * (0.84 + 0.3 * hash(i, j)))); } }
      { const q = b.p, n = q.length / 2, trim = lin("#8d6a48"); for (let i = 0; i < n; i++) { const ax = q[i * 2] / 10, az = q[i * 2 + 1] / 10, bx = q[(i + 1) % n * 2] / 10, bz = q[(i + 1) % n * 2 + 1] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 4) continue; const tx = (bx - ax) / l, tz = (bz - az) / l, m = Math.max(1, Math.round(l / 4.6)), ry = Math.atan2(-tz, tx); K.box((ax + bx) / 2, y + 6.75, (az + bz) / 2, l, 0.5, 0.5, trim, ry); K.box((ax + bx) / 2, y + 1.3, (az + bz) / 2, l, 0.35, 0.46, trim, ry);
        for (let k = 0; k <= m; k++) { const t = k / m * l; K.box(ax + tx * t, y + 3.7, az + tz * t, 0.55, 7, 0.62, trim, ry); if (k < m) { const c = t + l / m / 2, w = l / m - 1.5; K.box(ax + tx * c, y + 4, az + tz * c, w, 3.7, 0.16, deep, ry); K.box(ax + tx * c, y + 4, az + tz * c, w * 0.62, 2.6, 0.26, lin("#7c2a1c"), ry); for (const u of [-1, 1]) for (const h of [2.5, 5.5]) K.box(ax + tx * (c + u * w * 0.42), y + h, az + tz * (c + u * w * 0.42), 0.22, 0.22, 0.34, gold, ry); } } } }
      for (const s of [-1, 1]) { const x = cx + s * 9.6, zz = z + 4.4; K.box(x, y + 0.7, zz, 1.5, 1.4, 1.9, lin("#8f8676")); K.ball(x, y + 2, zz, 0.72, lin("#a89e88")); K.ball(x, y + 2.9, zz + 0.45, 0.5, lin("#a89e88")); for (const e of [-1, 1]) K.cyl(x + e * 0.28, y + 1.4, zz + 0.62, 0.17, 0.14, 1.1, lin("#a89e88"), 6); }
      // the wings either side of the court, and their lanterns
      for (const s of [-1, 1]) for (const [dx, zz] of [[19.5, -1014.5], [13.2, -1015.5]]) { K.cyl(cx + s * dx, y, zz, 1.15, 0.8, 10.4, CORAL, 8); K.cyl(cx + s * dx, y + 10.2, zz, 1.5, 0.15, 2.6, BRONZE, 8); K.cyl(cx + s * dx, y + 12.6, zz, 0.1, 0.05, 1.4, gold, 5); G.ball(cx + s * dx, y + 7.6, zz + 1.1, 0.36, lin("#ffcf7a")); }
    }
    { const B = this.marked("records"), b = B.find(q => q.h > 20), low = B.find(q => q.h < 20); if (b) {
      const f = this.foot(b), K = this.kit("hollywood"), G = this.kit("hollywood", "lit"), glass = lin("#2b3a44"), n = 13, h = 3.15, y0 = f.y + 5.6; if (low) K.loft(low.p, [{ y: f.y - 0.6, s: 1, c: WHITE }, { y: f.y + 5.4, s: 1, c: lin("#cfcabd") }]);
      K.cyl(f.x, f.y - 0.5, f.z, 12.5, 12.5, 6.5, glass, 30);
      for (let i = 0; i < n; i++) { const y = y0 + i * h; K.cyl(f.x, y, f.z, 13.5, 13.5, h, glass, 36, true); K.cyl(f.x, y + h * 0.56, f.z, 15.4, 14.1, h * 0.34, WHITE, 36, true); K.cyl(f.x, y + h * 0.52, f.z, 15.4, 15.4, 0.12, WHITE, 36); K.cyl(f.x, y - 0.1, f.z, 14, 14, 0.5, lin("#d9d5ca"), 36); }
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; K.box(f.x + Math.cos(a) * 13.6, y0 + n * h / 2, f.z + Math.sin(a) * 13.6, 0.16, n * h, 0.3, WHITE, -a); }
      const t = y0 + n * h; K.cyl(f.x, t, f.z, 14.6, 14.6, 1, WHITE, 36); K.cyl(f.x, t + 1, f.z, 8, 7.6, 3, lin("#cfcabd"), 24); K.cyl(f.x, t + 4, f.z, 0.9, 0.1, 25, WHITE, 8); this.beacon = [f.x, t + 29.2, f.z]; G.ball(f.x, t + 29.2, f.z, 0.45, lin("#ff3a26")); } }
    for (const b of this.marked("cinedome")) if (b.r === "dome") { const f = this.foot(b), R = 21.9, K = this.kit("hollywood"), y = f.y + b.h - b.rh; for (let i = 0; i < 18; i++) for (const d of [-1, 1]) for (let k = 0; k < 6; k++) { const q = u => { const a = u * Math.PI / 2, r = R * Math.cos(a) + 0.12, t = i / 18 * TAU + d * u * 0.9; return [f.x + Math.cos(t) * r, y + Math.sin(a) * b.rh + 0.1, f.z + Math.sin(t) * r]; }; K.bar(q(k / 6), q((k + 1) / 6), 0.07, lin("#8f8c84"), 3); } }
  }

  // ---------------------------------------------------------------- downtown: the steel concert hall, the arena, the tops of the towers
  _downtown() {
    const C = this.city;
    { const B = this.marked("concert"), b = B.reduce((a, q) => !a || q.p.length > a.p.length ? q : a, null); if (b) {
      const y = Math.min(this.Y(566, -825), this.Y(650, -940), this.foot(b).y), K = this.kit("downtown"), M = this.kit("downtown", "shiny"), stone = lin("#cdbfa3"), top = this.foot(b).y; K.loft(b.p, [{ y: y - 2, s: 1, c: stone }, { y: top + 5.6, s: 1, c: stone }, { y: top + 6.1, s: 1, c: lin("#e3dac4"), cap: lin("#b9ad95") }]); K.loft(b.p, [{ y: top + 0.5, s: 1.003, c: lin("#2b363c") }, { y: top + 3.3, s: 1.003, c: lin("#2b363c") }], false); for (const q of [0.25, 0.5, 0.75]) for (const [ax, az, bx, bz] of [[560.5, -820.4, 639.5, -820], [561, -935, 560.5, -821]]) K.box(ax + (bx - ax) * q, top + 2, az + (bz - az) * q, 9, 3.4, 9, stone);
      K.box(606, top + 15, -892, 38, 18, 62, lin("#8f9498"), 0.12);
      // sheets of steel: each a curve along the ground that leans out and lifts as it rises
      const sail = (x, z, yaw, w, h, bulge, lean, lift) => { const N = 16, J = 7, cs = Math.cos(yaw), sn = Math.sin(yaw), P = (u, v) => { const a = (u - 0.5) * w * (1 + 0.18 * v), c = Math.cos((u - 0.5) * Math.PI), d = bulge * c + lean * v * v * (0.35 + 0.65 * c), q = top + 4.5 + (h - 4.5) * v * (0.72 + 0.28 * Math.sin(u * 2.6 + lift)); return [x + cs * a + sn * d, q, z - sn * a + cs * d]; }; for (let i = 0; i < N; i++) for (let j = 0; j < J; j++) { const s = 0.96 + 0.04 * Math.sin(i * 1.7 + j * 2.3); M.quad(P(i / N, j / J), P((i + 1) / N, j / J), P((i + 1) / N, (j + 1) / J), P(i / N, (j + 1) / J), [0.66 * s, 0.68 * s, 0.71 * s]); } };
      // (yaw 0 faces south)
      for (const q of [[640, -846, 1.0, 34, 30, 9, 6, 0.4], [622, -830, 0.35, 32, 25, 8, 7, 1.4], [592, -828, -0.2, 34, 21, 6, 5, 0.2], [572, -850, -1.25, 30, 27, 7, 5, 1.0], [646, -878, 1.55, 34, 34, 8, 5, 0.9], [648, -914, 1.7, 30, 26, 7, 6, 0.1], [630, -936, 2.5, 30, 22, 7, 5, 1.2], [600, -944, 3.1, 36, 24, 6, 5, 0.5], [571, -925, -2.1, 34, 22, 7, 4, 0.9], [568, -888, -1.6, 36, 31, 6, 4, 0.3], [626, -868, 0.9, 30, 38, 6, 7, 0.7], [600, -862, 0.1, 30, 35, 6, 6, 1.5], [590, -906, -1.7, 32, 37, 5, 5, 0.6], [624, -910, 1.9, 30, 36, 6, 5, 1.1]]) sail(...q); } }
    for (const b of this.marked("arena")) {
      const f = this.foot(b), y = f.y, reach = a => { let best = 60; const n = b.p.length / 2, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = b.p[i * 2] / 10 - f.x, az = b.p[i * 2 + 1] / 10 - f.z, dx = b.p[j * 2] / 10 - f.x - ax, dz = b.p[j * 2 + 1] / 10 - f.z - az, d = c * dz - s * dx, t = (ax * dz - az * dx) / d, u = (ax * s - az * c) / d; if (t > 0 && u >= 0 && u <= 1) best = t; } return best; }, K = this.kit("arena"), G = this.kit("arena", "lit"), sil = lin("#b9bfc4"), gl = lin("#25343f"); K.loft(b.p, [{ y: y - 1, s: 0.97, c: gl }, { y: y + 11, s: 0.97, c: gl }, { y: y + 12, s: 1.03, c: sil }, { y: y + 22, s: 1.05, c: sil }, { y: y + 23, s: 1.0, c: DARK }, { y: y + 29, s: 0.98, c: sil }, { y: y + 33, s: 0.82, c: lin("#d8dadb") }, { y: y + 36.5, s: 0.5, c: lin("#dfe1e2") }, { y: y + 38, s: 0.18, c: lin("#dfe1e2") }]); K.loft(b.p, [{ y: y + 4.6, s: 1.02, c: sil }, { y: y + 5.3, s: 1.02, c: sil }]);
      for (const [h, c] of [[11.4, "#3fb6ff"], [22.4, "#c04cff"]]) G.loft(b.p, [{ y: y + h, s: 1.055, c: lin(c) }, { y: y + h + 0.45, s: 1.055, c: lin(c) }], false); for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, q = reach(a) * 0.985; K.box(f.x + Math.cos(a) * q, y + 5.4, f.z + Math.sin(a) * q, 0.5, 11, 0.9, sil, -a); }
      const r = this.S.put(768, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#1b0f4a"); g.addColorStop(1, "#c02f86"); x.fillStyle = g; x.fillRect(0, 0, w, h); words(x, "DOWNTOWN ARENA", w / 2, h * 0.38, 84, "#fff", w - 60, 900); words(x, "TONIGHT: MONSTER TRUCKS", w / 2, h * 0.74, 50, "#ffd75a", w - 60, 700); });
      for (const a of [-0.25, 0.9, 2.2]) { const q = reach(a) * 1.05 + 1.4; this.S.face(r, f.x + Math.cos(a) * q, y + 17, f.z + Math.sin(a) * q, Math.PI / 2 - a, 21, 7); K.box(f.x + Math.cos(a) * (q - 0.9), y + 17, f.z + Math.sin(a) * (q - 0.9), 21.8, 7.8, 1.5, DARK, Math.PI / 2 - a); }
    }
    const crown = this.marked("crown").reduce((a, q) => !a || q.h > a.h ? q : a, null);
    if (crown) { const f = this.foot(crown), y = f.y + crown.h, K = this.kit("towers", "shiny"), G = this.kit("towers", "lit"), c = lin("#bfe0ee"); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, e = (i + 1) / 24 * TAU, P = (q, r, h) => [f.x + Math.cos(q) * r, h, f.z + Math.sin(q) * r]; G.quad(P(a, 16.2, y - 1), P(e, 16.2, y - 1), P(e, 15.6, y + 9), P(a, 15.6, y + 9), c.map(v => v * (i % 2 ? 0.62 : 0.78))); K.bar(P(a, 16.4, y - 2), P(a, 15.8, y + 10.5), 0.3, WHITE, 4); } K.cyl(f.x, y + 8.6, f.z, 15.6, 15.6, 0.5, WHITE, 24); }
    const sail = this.marked("sail"); if (sail.length) { const t = sail.reduce((a, q) => q.h > a.h ? q : a), y = this.foot(t).y, K = this.kit("towers", "shiny"), G = this.kit("towers", "lit"); K.loft([2070, 1262, 2550, 1258, 2560, 1560, 2080, 1552], [{ y: y + 270, s: 1, c: lin("#5f7f92") }, { y: y + 281, s: 0.82, c: lin("#7f9fb0") }, { y: y + 288, s: 0.42, c: lin("#9fb8c4") }]); K.cyl(231, y + 280, 141, 1.5, 0.15, 55, WHITE, 8); G.ball(231, y + 335.5, 141, 0.7, lin("#ff3a26"));
      for (const [a, b] of [[204.5, 124.3], [257.2, 123.8], [206.4, 156.2], [259.6, 156.9]]) G.box(a, y + 149, b, 0.5, 244, 0.5, lin("#8fc4e6").map(v => v * 0.8)); }
    { const P = this.marked("cityhall").reduce((a, q) => !a || q.h > a.h ? q : a, null); if (P) { const f = this.foot(P), K = this.kit("towers"), y = f.y + P.h; K.cyl(f.x, y - 1.2, f.z, 1.6, 1.2, 3, WHITE, 8); K.cyl(f.x, y + 1.8, f.z, 0.12, 0.08, 8, STEEL, 5); this.kit("towers", "lit").ball(f.x, y + 2.6, f.z, 0.9, lin("#ffe7b0")); } }
    { const L = this.marked("library"), t = L.reduce((a, q) => !a || q.h > a.h ? q : a, null); if (t) { const f = this.foot(t), K = this.kit("towers"), y = f.y + t.h; for (const [r0, r1, h0, h1, c] of [[13.5, 7, 0, 5, "#d09a3a"], [7, 1.2, 5, 10, "#2f86a8"]]) K.cyl(f.x, y + h0, f.z, r0, r1, h1 - h0, lin(c), 4); K.ball(f.x, y + 11, f.z, 1.1, lin("#e0aa3c")); } }
  }

  // ---------------------------------------------------------------- the sign on the hill
  _sign() {
    const [x, z] = this.m.sign, W = this.city.world, Y = (a, b) => W.coarse(a, b), K = new Kit(), h = 29, w = 20, t = 4.2, gap = 27.5, B = [];
    // each letter as strokes on a 1 by 1 square: [x0, y0, x1, y1]
    const A = { H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], O: [[0, 0.16, 0, 0.84], [1, 0.16, 1, 0.84], [0.16, 0, 0.84, 0], [0.16, 1, 0.84, 1], [0, 0.16, 0.16, 0], [0.84, 0, 1, 0.16], [0, 0.84, 0.16, 1], [0.84, 1, 1, 0.84]], L: [[0, 0, 0, 1], [0, 0, 1, 0]], Y: [[0.5, 0, 0.5, 0.45], [0.5, 0.45, 0, 1], [0.5, 0.45, 1, 1]], W: [[0, 1, 0.22, 0], [0.22, 0, 0.5, 0.7], [0.5, 0.7, 0.78, 0], [0.78, 0, 1, 1]], D: [[0, 0, 0, 1], [0, 0, 0.7, 0], [0, 1, 0.7, 1], [0.7, 0, 1, 0.25], [1, 0.25, 1, 0.75], [1, 0.75, 0.7, 1]] };
    [..."HOLLYWOOD"].forEach((c, i) => {
      const lx = x + (i - 4) * gap, lz = z + 46 + [0, 3, -2, 1, 4, 1, -3, 2, 0][i], y = Math.max(Y(lx, lz), Y(lx + 6, lz), Y(lx - 6, lz)) + 2.5;
      for (const [a, b, d, e] of A[c]) { const ax = lx + (a - 0.5) * (w - t), ay = y + b * (h - t), bx = lx + (d - 0.5) * (w - t), by = y + e * (h - t), l = Math.hypot(bx - ax, by - ay) + t * 0.92; K.geo(new THREE.BoxGeometry(l, t, 1.2), [1, 1, 1], K.at((ax + bx) / 2, (ay + by) / 2, lz, 0, 0, Math.atan2(by - ay, bx - ax))); }
      for (const s of [-0.38, 0.38]) B.push([[lx + s * w, y - 6, lz - 2], [lx + s * w, y + h * 0.8, lz - 1]], [[lx + s * w, y - 4, lz - 9], [lx + s * w, y + h * 0.7, lz - 1]]);
    });
    for (const [a, b] of B) K.bar(a, b, 0.25, [0.1, 0.1, 0.1], 4);
    const m = this.city._add(K.geometry(), this._mat(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xf3f1ea, fog: false })), false); m.receiveShadow = false; this.letters = m;
  }

  // ---------------------------------------------------------------- neon, marquees, billboards, freeway signs
  _signs() {
    const S = this.S, C = this.city, K = this.kit("signs"), Y = this.Y;
    // [what, tall picture, on the map: x, y; the side of the street it stands on (+1 north), foot above the pavement, height]
    for (const [t, bg, fg, ed, vx, vy, s, h] of [["PANTAGES", "#3a1230", "#ffd66b", "#fff1b8", 1634, 2299, 1, 13], ["EL CAPITAN", "#12305c", "#ffe9b0", "#ffcf4d", 322, 2266, -1, 13], ["EGYPTIAN", "#5a2a0c", "#ffd27a", "#ffe7a8", 612, 2267, -1, 11], ["WARNER", "#5c1212", "#ffe9c8", "#ffcf4d", 1172, 2300, 1, 11], ["VINE", "#0d3b3b", "#9ff3e6", "#dffcf6", 1515, 2299, 1, 9]]) { const r = S.put(100, 400, blade(t, bg, fg, ed)), x = AX(vx), z = AZ(vy), y = Y(x, z) + 5, d = -s * 1.4; this.tops.push([x, z]); K.box(x, y + h / 2, z + d, 0.5, h + 0.3, 2.3, lin(bg)); for (const q of [-1, 1]) S.face(r, x + q * 0.28, y + h / 2, z + d, q * Math.PI / 2, 2.2, h); }
    // letters on the roofs, on frames
    const roof = (t, col, vx, vy, up, w, h, yaw) => { const r = S.put(512, 96, neon(t, col)), x = AX(vx), z = AZ(vy), y = Y(x, z) + up; this.tops.push([x, z]); S.face(r, x, y + 1.6 + h / 2, z, yaw, w, h, true); const cs = Math.cos(yaw), sn = Math.sin(yaw); for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * w; K.bar([x + cs * a - sn * 0.2, y, z - sn * a - cs * 0.2], [x + cs * a - sn * 0.2, y + 1.6 + h, z - sn * a - cs * 0.2], 0.07, DARK, 4); } for (const q of [1.6, 1.6 + h]) K.bar([x - cs * w / 2, y + q, z + sn * w / 2], [x + cs * w / 2, y + q, z - sn * w / 2], 0.07, DARK, 4); };
    roof("Hollywood Roosevelt", "#ff4636", 113, 2226, 55.8, 34, 5.6, Math.PI); roof("The Broadway Hollywood", "#ff5a3c", 1494, 2256, 48.7, 30, 5, 0); roof("Knickerbocker", "#ff3f5e", 1432, 2362, 39.1, 24, 4.4, 0); roof("The Georgian", "#4fd7ff", 750, 1003, 32.7, 15, 2.8, -Math.PI / 2); roof("Hotel Shangri-La", "#ff74b8", 750, 1253, 26.3, 17, 2.9, -Math.PI / 2); roof("Eastern", "#5af0d0", 2669, 712, 57.8, 20, 4, 0); roof("Biltmore Hotel", "#ffb347", 2400, 1400, 45, 26, 4.4, 0);
    // billboards along Sunset and the freeways: nothing that exists
    const ads = [["RIG HERO", "ANY ROAD. ANY RIG.", "#1d2f4f", "#e0752a", "#fff6e0"], ["MUD, STEEL & GLORY", "THE BOARD IS SET", "#3b2414", "#a8622a", "#ffe9c4"], ["HEIST", "ONE CITY. ONE NIGHT.", "#08090d", "#7d0f1c", "#ffffff"], ["SUN ALL YEAR", "KEEP IT RUBBER SIDE DOWN", "#ff8a3c", "#e8387c", "#fff8e8"], ["37 INCH TIRES", "YES, FOR THE CITY", "#123c34", "#5aa83a", "#f6ffe8"], ["DETECTIVE QUILL", "SHE ALWAYS CALLS BACK", "#20242c", "#4f6b8a", "#ffe08a"]].map(a => S.put(600, 180, poster(...a)));
    const board = (vx, vy, yaw, i, up = 9, w = 14.6, h = 4.8) => { const x = AX(vx), z = AZ(vy), y = Y(x, z); K.cyl(x, y - 0.3, z, 0.42, 0.36, up, lin("#5b5e60"), 8); K.box(x, y + up + h / 2, z, w + 0.5, h + 0.5, 0.5, DARK, yaw); K.box(x + Math.sin(yaw) * 0.7, y + up - 0.35, z + Math.cos(yaw) * 0.7, w, 0.1, 1.3, STEEL, yaw); S.face(ads[i % ads.length], x + Math.sin(yaw) * 0.3, y + up + h / 2, z + Math.cos(yaw) * 0.3, yaw, w, h); S.face(ads[(i + 3) % ads.length], x - Math.sin(yaw) * 0.3, y + up + h / 2, z - Math.cos(yaw) * 0.3, yaw + Math.PI, w, h); C._dot(x, z, 0.5, y + up); };
    this._spots((x, z, yaw, i) => board(x, z, yaw, i));
    // green signs over the freeways: [x, y on the map, which way the road runs, what the two sides say]
    const G = {}, sign = (a, b) => G[a + b] || (G[a + b] = S.put(400, 160, green(a, b, true)));
    const gantry = (vx, vy, ns, one, two) => { const x = AX(vx), z = AZ(vy), y = Y(x, z), w = 15.2, H = 6.9, at = (a, h, o = 0) => ns ? [x + a, y + h, z + o] : [x + o, y + h, z + a]; for (const s of [-1, 1]) { const p = at(s * w, 0); K.cyl(p[0], y - 0.3, p[2], 0.24, 0.2, H + 1.3, STEEL, 8); C._dot(p[0], p[2], 0.32, y + H); } for (const h of [H - 0.1, H + 0.9]) K.bar(at(-w, h), at(w, h), 0.11, STEEL, 5); for (let i = 0; i < 20; i++) K.bar(at(-w + i * 1.52, H - 0.1 + (i % 2)), at(-w + (i + 1) * 1.52, H + 0.9 - (i % 2)), 0.05, STEEL, 3);
      // (drivers keep right: northbound traffic is on the east side, and reads the face that looks south)
      one.forEach((q, i) => { const p = ns ? at(4 + i * 7, H + 0.5, 0.35) : at(4 + i * 7, H + 0.5, -0.35); S.face(sign(...q), p[0], p[1], p[2], ns ? 0 : -Math.PI / 2, 6.3, 2.5); }); two.forEach((q, i) => { const p = ns ? at(-4 - i * 7, H + 0.5, -0.35) : at(-4 - i * 7, H + 0.5, 0.35); S.face(sign(...q), p[0], p[1], p[2], ns ? Math.PI : Math.PI / 2, 6.3, 2.5); }); };
    const hw = ["Hollywood", "Sunset Blvd"], dt = ["Downtown", "Civic Center"], sm = ["Santa Monica", "Pier \u2022 Beaches"], ar = ["Arena", "Figueroa St"];
    gantry(1716, 430, true, [hw, dt], [ar]); gantry(1716, 1180, true, [hw], [ar, dt]); gantry(1716, 1560, true, [hw, sm], [dt]); gantry(1716, 2180, true, [hw], [dt, sm]); gantry(820, 1716, false, [dt, hw], [sm]); gantry(1400, 1716, false, [dt, ar], [sm, hw]);
  }
  // Where a billboard can stand: beside the wide streets of Hollywood and the freeways, clear of buildings, walls and the street itself.
  _spots(f) {
    const C = this.city, o = {}, used = []; let i = 0;
    const roads = this.D.streets.filter(s => s.w >= 9 && !s.x).map(s => [new this.Line(s.p), s.w / 2]), busy = (x, z, r) => { for (const [L, w] of roads) { if (Math.abs(L.x[0] - x) > L.len + 40 || Math.abs(L.z[0] - z) > L.len + 40) continue; for (let k = 0; k + 1 < L.x.length; k++) { const dx = L.x[k + 1] - L.x[k], dz = L.z[k + 1] - L.z[k], t = Math.max(0, Math.min(1, ((x - L.x[k]) * dx + (z - L.z[k]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - L.x[k] - dx * t, z - L.z[k] - dz * t) < w + r) return true; } } return false; };
    for (const [L, w] of roads) {
      if (L.len < 50) continue; L.at(L.len / 2, 0, o); const vx = o.x + 1664.5, vy = 1280.5 - o.z, fwy = Math.abs(vx - 1716) < 4 || Math.abs(vy - 1716) < 4, sun = Math.abs(vy - 1884) < 14 && vx < 1700; if (!fwy && !sun) continue;
      for (const sd of [-1, 1]) for (let s = 22; s < L.len - 20; s += 18) {
        L.at(s, sd * (w + 7), o); const { x, z, tx, tz } = o; if (used.some(q => Math.hypot(q[0] - x, q[1] - z) < (fwy ? 190 : 105)) || busy(x, z, 2)) continue;
        const nx = -tz, nz = tx; let ok = true; for (const a of [-6.5, 0, 6.5]) { const q = C.clear(x + nx * a, z + nz * a, this.Y(x, z) + 9, 1.4, 9); if (Math.hypot(q[0] - x - nx * a, q[1] - z - nz * a) > 0.1 || C.sight(x, z, x + nx * a, z + nz * a, this.Y(x, z) + 9) < 1) { ok = false; break; } }
        if (!ok || this._under(x, z) || this._under(x + nx * 6, z + nz * 6) || this._under(x - nx * 6, z - nz * 6)) continue; used.push([x, z]); f(x + 1664.5, 1280.5 - z, Math.atan2(tx, tz), i++); break;
      }
    }
  }
  _under(x, z) { if (!this.index) { this.index = new Map(); for (const b of this.D.buildings) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); } for (let a = Math.floor(x0 / 640); a <= x1 / 640; a++) for (let c = Math.floor(z0 / 640); c <= z1 / 640; c++) { const k = KEY(a, c); if (!this.index.has(k)) this.index.set(k, []); this.index.get(k).push(b.p); } } }
    const X = x * 10, Z = z * 10; return (this.index.get(KEY(Math.floor(X / 640), Math.floor(Z / 640))) || []).some(p => { let hit = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > Z !== p[j + 1] > Z && X < p[i] + (Z - p[i + 1]) * (p[j] - p[i]) / (p[j + 1] - p[i + 1])) hit = !hit; return hit; }); }
  _sheet() {
    const S = this.S, t = this._tex(new THREE.CanvasTexture(S.cv)); t.anisotropy = 8; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(S.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(S.c, 3));
    this.signMat = this._mat(new THREE.MeshBasicMaterial({ map: t, vertexColors: true, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); const m = this.city._add(g, this.signMat, false); m.receiveShadow = false; this.S = null; this.index = null;
  }

  // ---------------------------------------------------------------- the Walk of Fame: a pink star in a dark square, every few steps
  _stars() {
    const C = this.city, K = new Kit(), o = {}, pink = lin("#d98a7c"), dark = lin("#3b3a3c"), brass = lin("#caa254"), P = (i, r) => { const a = i / 10 * TAU - Math.PI / 2; return [Math.cos(a) * r, 0.008, Math.sin(a) * r]; };
    K.quad([-0.9, 0, -0.9], [-0.9, 0, 0.9], [0.9, 0, 0.9], [0.9, 0, -0.9], dark); for (let i = 0; i < 10; i++) { K.tri([0, 0.008, 0], P(i + 1, i % 2 ? 0.78 : 0.32), P(i, i % 2 ? 0.32 : 0.78), pink); } K.geo(new THREE.CircleGeometry(0.15, 10).rotateX(-Math.PI / 2), brass, K.at(0, 0.014, 0));
    const at = []; for (const s of this.D.streets) { if (s.w < 9 || s.x) continue; const L = new this.Line(s.p); L.at(L.len / 2, 0, o); const vx = o.x + 1664.5, vy = 1280.5 - o.z, blvd = Math.abs(vy - 2280) < 9 && Math.abs(o.tx) > 0.97 && vx < 1700, vine = Math.abs(vx - 1535) < 12 && Math.abs(o.tz) > 0.97 && vy > 1890 && vy < 2440; if (!blvd && !vine) continue;
      for (const sd of [-1, 1]) for (let d = s.a + 3; d < L.len - s.b - 3; d += 3.6) { L.at(d, sd * (s.w / 2 + 2.1), o); const y = C.walkY(o.x, o.z); if (y === y) at.push([o.x, y + 0.02, o.z, Math.atan2(o.tx, o.tz) + (sd > 0 ? Math.PI / 2 : -Math.PI / 2)]); } }
    const cells = new Map(); for (const q of at) { const k = Math.floor(q[0] / 400) * 100 + Math.floor(q[2] / 400); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(q); }
    const g = K.geometry(), mat = this._mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0); C.geos.push(g);
    for (const c of cells.values()) { const m = new THREE.InstancedMesh(g, mat, c.length); c.forEach((q, i) => m.setMatrixAt(i, M.compose(A.set(q[0], q[1], q[2]), Q.setFromAxisAngle(up, q[3]), one))); m.computeBoundingSphere(); m.receiveShadow = true; C.group.add(m); } this.starred = at.length;
  }

  // What has a crown, a sign or a front of its own built onto it takes holes from a weapon and stays up (js/ruin.js), or that would be left hanging in the air.
  _stays() {
    const L = this.city.blocks, inside = (o, x, z) => { let hit = false; for (let i = 0, j = o.X.length - 1; i < o.X.length; j = i++) if (o.Z[i] > z !== o.Z[j] > z && x < o.X[i] + (z - o.Z[i]) * (o.X[j] - o.X[i]) / (o.Z[j] - o.Z[i])) hit = !hit; return hit; };
    const near = (o, x, z) => x > o.x0 - 7 && x < o.x1 + 7 && z > o.z0 - 7 && z < o.z1 + 7; for (const o of L) if (o.b.k || this.tops.some(q => near(o, q[0], q[1]))) o.keep = true;
    const set = L.filter(o => o.keep); for (const o of L) if (!o.keep && set.some(q => near(o, q.cx, q.cz) && inside(o, q.cx, q.cz) || near(q, o.cx, o.cz) && inside(q, o.cx, o.cz))) o.keep = true;
  }

  // ---------------------------------------------------------------- the town that runs on past the edge of the map: low blocks, to the hills and to the south
  _beyond() {
    const C = this.city, [X0, Z0, X1, Z1] = this.D.box, W = C.world, cells = new Map(), far = C.low ? 300 : 620, tints = ["#d9cdb8", "#e6ddcc", "#c9a98a", "#b9b4aa", "#d7b79a", "#a89f93", "#e9e4d8", "#9fb0b3"].map(lin);
    for (let bx = X0 - far; bx < X1 + far; bx += 104) for (let bz = Z0 - far; bz < Z1 + far; bz += 74) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const r = hash(bx + i * 7.3, bz + j * 3.9); if (r < 0.16) continue; const w = 13 + 8 * hash(bz + i, bx), d = 15 + 13 * hash(bx + j, bz + i), x = bx + 12 + i * 22, z = bz + 14 + j * 30, out = Math.max(X0 - x, x - X1, Z0 - z, z - Z1); if (out < 26 || out > far) continue;
      const y = W.coarse(x, z); if (y < 4 || Math.abs(W.coarse(x + 10, z) - W.coarse(x - 10, z)) > 6 || Math.abs(W.coarse(x, z + 10) - W.coarse(x, z - 10)) > 6) continue; const h = r > 0.95 ? 14 + 20 * hash(z, x) : 3.6 + 6 * hash(z, x), k = Math.floor((x - X0) / 420) * 100 + Math.floor((z - Z0) / 420); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push([x, y, z, w, h, d, tints[Math.floor(hash(x, z + 4) * 7.99)]]);
      if (out < 90) this._solid(x, z, w, d, y + h);
    }
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); { const n = g.attributes.normal, c = []; for (let i = 0; i < n.count; i++) { const v = n.getY(i) > 0.5 ? 0.62 : 1; c.push(v, v, v); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); } const M = new THREE.Matrix4(), q = new THREE.Color(); C.geos.push(g);
    const mat = this._mat(new THREE.MeshLambertMaterial({ vertexColors: true })); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvB = vec3(dot(vec3(instanceMatrix[0][0], 0.0, instanceMatrix[2][2]) * position, abs(normal.zyx)), position.y * instanceMatrix[1][1], abs(normal.y));"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vB;").replace("#include <color_fragment>", "#include <color_fragment>\n{ vec2 g = vB.xy / vec2(3.4, 3.2), f = fract(g), w = fwidth(g); float a = step(0.28, f.x) * step(f.x, 0.74) * step(0.3, f.y) * step(f.y, 0.78) * step(vB.z, 0.5); diffuseColor.rgb *= 1.0 - 0.72 * mix(a, 0.22 * step(vB.z, 0.5), clamp(max(w.x, w.y) * 2.0, 0.0, 1.0)); }"); };
    for (const c of cells.values()) { const m = new THREE.InstancedMesh(g, mat, c.length); c.forEach((b, i) => { M.makeScale(b[3], b[4] + 3, b[5]); M.setPosition(b[0], b[1] - 3, b[2]); m.setMatrixAt(i, M); m.setColorAt(i, q.setRGB(...b[6])); }); m.computeBoundingSphere(); m.receiveShadow = true; C.group.add(m); }
  }

  // once a frame: the surf, the wheel and the coaster, as long as the rig is anywhere near them
  step(dt, p) {
    this.t += dt; const t = this.t, x = p[0]; if (x > -300) return;
    this.foam.forEach((m, i) => { m.position.x = Math.sin(t * (0.5 - i * 0.07) + i * 2.1) * (1.6 + i * 1.2); });
    this._turnWheel(t * 0.11); const u = t / 34; this._run(u - Math.floor(u) + 0.018 * Math.sin(u * TAU * 4));
  }
}
