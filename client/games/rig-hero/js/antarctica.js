// What stands in Antarctica (a trail with `meta.polar`, trail k9): McMurdo Station and Scott Base on their mapped
// footprints, the fuel tanks, masts and power poles, the three wind turbines, the flags and red shelters of the Castle Rock
// Loop, parked tracked carriers, seals and penguins, the steam over Mount Erebus and the snow blowing along the ground.
//
// Where things stand comes from the map (tools/rig-hero/antarctica.py). What the map does not say is a rule here: colours,
// windows, roof shapes, the parked vehicles, the flags' spacing and every animal (docs/rig-hero.md, "Antarctica").
import * as THREE from "../vendor/three.module.min.js";
import { Buf } from "./raceday.js";
import { Kit } from "./playground.js";
import { SNOW, ICE, PACKED } from "./surfaces.js";

const CELL = 220, REACH = 5200, SMALL = 620;      // buildings are drawn from far off; poles, flags and seals only near the rig
const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const rnd = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (x, z) => { const q = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return q - Math.floor(q); };
const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const TOWN = ["#8a6f55", "#6f7d86", "#9a8a6a", "#5f7a6a", "#a39a8c", "#7b4a3a", "#55697d", "#b3a78e"].map(C), SCOTT = C("#86a86e"), BOX = ["#a8442e", "#3d6a8c", "#c9c4b6", "#c98a34", "#5c7a52"].map(C);
const GREY = C("#6b6f73"), DARK = C("#24272b"), RUBBER = C("#17181a"), WHITE = C("#e9edf0"), RED = C("#b3261c"), TIMBER = C("#7a6248"), OLD = C("#8c7a64"), ROOF = C("#a9aeb2"), GLASS = C("#1a2a36"), SNOWY = C("#e4eaf2"), ORANGE = C("#c4581f"), YELLOW = C("#e0b02c"), LAMP = C("#fff6dc");

// ---------------------------------------------------------------- pictures
function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const ribs = (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(x, 0, 3, h); g.fillStyle = "rgba(0,0,0,.05)"; g.fillRect(x + 3, 0, 5, h); } const R = rnd(5); for (let k = 0; k < 40; k++) { g.fillStyle = "rgba(60,40,20," + (0.02 + R() * 0.05) + ")"; const x = R() * w; g.fillRect(x, h * R() * 0.6, 2 + R() * 5, h * (0.2 + R() * 0.5)); } g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(0, h - 5, w, 5); };
// six metres of wall, one floor high: two windows
const wall = () => canvas(256, 128, (g, w, h) => { ribs(g, w, h); for (const x of [46, 168]) { g.fillStyle = "#eceae2"; g.fillRect(x - 5, 33, 52, 46); g.fillStyle = "#16222c"; g.fillRect(x, 38, 42, 36); const s = g.createLinearGradient(x, 38, x + 42, 74); s.addColorStop(0, "rgba(170,205,235,.75)"); s.addColorStop(0.55, "rgba(90,125,155,.25)"); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(x, 38, 42, 36); g.fillStyle = "#eceae2"; g.fillRect(x + 19, 38, 4, 36); g.fillStyle = "rgba(255,255,255,.8)"; g.fillRect(x - 5, 76, 52, 4); } });
const steam = () => canvas(256, 128, (g, w, h) => { const R = rnd(31); g.clearRect(0, 0, w, h); for (let k = 0; k < 190; k++) { const lit = k >= 90, u = R(), x = 14 + u * (w - 44), r = (lit ? 4 : 7) + u * (lit ? 13 : 21), y = h - 16 - u * 52 + (R() - 0.5) * (8 + u * 36) - (lit ? 3 + u * 7 : 0), s = g.createRadialGradient(x, y, 0, x, y, r), c = lit ? "rgba(255,255,255," : "rgba(142,158,182,"; s.addColorStop(0, c + (0.34 * (1 - u * 0.7)) + ")"); s.addColorStop(1, c + "0)"); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); } });
const wisp = () => canvas(128, 32, (g, w, h) => { const R = rnd(77); g.clearRect(0, 0, w, h); for (let k = 0; k < 46; k++) { const x = 16 + R() * (w - 32), y = h / 2 + (R() - 0.5) * 12, r = 5 + R() * 9; g.save(); g.translate(x, y); g.scale(1.9, 0.5); const s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, "rgba(255,255,255,.2)"); s.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = s; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } });

// ---------------------------------------------------------------- things built in their own frame: f forward, s to the right, u up
class Frame {
  constructor(w, x, z, fx, fz, half = 2.6, wide = 1.1) {
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; const sx = -fz, sz = fx, h = (a, b) => w.height(x + fx * a + sx * b, z + fz * a + sz * b);
    const p = (h(half, 0) - h(-half, 0)) / (2 * half), r = (h(0, wide) - h(0, -wide)) / (2 * wide);
    this.F = new THREE.Vector3(fx, p, fz).normalize(); const S = new THREE.Vector3(sx, r, sz); this.U = new THREE.Vector3().crossVectors(S, this.F).normalize(); if (this.U.y < 0) this.U.negate();
    this.S = new THREE.Vector3().crossVectors(this.F, this.U).normalize(); if (this.S.x * sx + this.S.z * sz < 0) this.S.negate();
    this.x = x; this.z = z; this.y = (h(half, wide) + h(half, -wide) + h(-half, wide) + h(-half, -wide)) / 4;
  }
  at(f, s, u) { const { F, S, U } = this; return [this.x + F.x * f + S.x * s + U.x * u, this.y + F.y * f + S.y * s + U.y * u, this.z + F.z * f + S.z * s + U.z * u]; }
  // a block from f0 to f1, half as wide as W, from u0 to u1; the top may be drawn in at the front (a), the back (b) and the sides (c)
  block(B, f0, f1, s, W, u0, u1, col, a = 0, b = 0, c = 0, top = col) {
    const q = (f, d, u) => this.at(f, s + d, u), h = W / 2, t = h - c, L = [q(f0, -h, u0), q(f1, -h, u0), q(f1, h, u0), q(f0, h, u0)], T = [q(f0 + b, -t, u1), q(f1 - a, -t, u1), q(f1 - a, t, u1), q(f0 + b, t, u1)];
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; B.quad(L[k], L[n], T[n], T[k], col); } B.quad(T[0], T[1], T[2], T[3], top);
  }
  wheel(B, f, s, r, w, hub = WHITE) {
    const n = 16, sd = Math.sign(s) || 1, o = s + sd * w / 2, i = s - sd * w / 2, c = this.at(f, o - sd * 0.06, r);
    for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, P = (g, q, d) => this.at(f + Math.cos(g) * q, d, r + Math.sin(g) * q);
      B.quad(P(a, r, i), P(b, r, i), P(b, r, o), P(a, r, o), k % 2 ? RUBBER : DARK); B.quad(P(a, r, o), P(b, r, o), P(b, r * 0.56, o), P(a, r * 0.56, o), RUBBER); B.tri(c, P(a, r * 0.56, o), P(b, r * 0.56, o), hub); }
  }
  track(B, f0, f1, s, w, h) { const m = 0.42 * h; this.block(B, f0 + m, f1 - m, s, w, 0, h, RUBBER); this.block(B, f0, f1, s, w, m, h - m * 0.4, DARK, m * 0.5, m * 0.5); const r = h * 0.3, n = Math.max(3, Math.round((f1 - f0) / (h * 0.75))); for (let k = 0; k < n; k++) this.wheel(B, f0 + m + (f1 - f0 - 2 * m) * k / (n - 1), s + Math.sign(s) * 0.05, r, w, GREY); }
}
const VEHICLE = {
  // the people carrier on balloon tyres
  bus(B, F) {
    const r = 0.86; for (const f of [-3.6, -1.7, 3.4]) for (const s of [-1.35, 1.35]) F.wheel(B, f, s, r, 0.86);
    F.block(B, -5.4, 5.2, 0, 2.0, 0.95, 1.5, DARK); F.block(B, -5.6, 4.2, 0, 3.0, 1.5, 3.95, RED, 0, 0.05, 0.12, SNOWY); F.block(B, 4.2, 5.7, 0, 2.6, 1.4, 3.3, RED, 0.5, 0, 0.12);
    for (const s of [-1.47, 1.47]) { for (let k = 0; k < 6; k++) F.block(B, -4.9 + k * 1.5, -3.8 + k * 1.5, s, 0.08, 2.5, 3.3, GLASS); F.block(B, -5.5, 4.1, s, 0.1, 1.95, 2.12, WHITE); } F.block(B, 5.18, 5.62, 0, 2.2, 2.35, 3.1, GLASS, 0.24); F.block(B, 5.6, 5.8, 0, 2.6, 1.15, 1.4, GREY); lamps(B, F, 5.68, -5.62, 1.05, 1.72, 1.7); F.block(B, 5.66, 5.72, 0, 1.3, 1.6, 2.05, DARK); for (const s of [-1.62, 1.62]) F.block(B, 5.0, 5.12, s, 0.3, 2.5, 3.0, DARK); F.block(B, -4.6, 3.4, 0, 1.5, 3.95, 4.05, GREY);
  },
  // two tracked cars, one steering the other
  hagg(B, F) {
    for (const [a, b] of [[0.5, 3.5], [-3.6, -0.5]]) { for (const s of [-0.62, 0.62]) F.track(B, a, b, s, 0.6, 0.78); F.block(B, a - 0.05, b + 0.05, 0, 1.86, 0.72, 1.35, ORANGE); F.block(B, a, b - (b > 0 ? 0.55 : 0), 0, 1.84, 1.35, 2.35, ORANGE, b > 0 ? 0.42 : 0.05, 0.05, 0.12, SNOWY); for (const s of [-0.86, 0.86]) F.block(B, a + 0.35, b - 1.05, s, 0.09, 1.55, 2.08, GLASS); }
    F.block(B, 2.72, 2.98, 0, 1.5, 1.45, 2.1, GLASS, 0.3); F.block(B, -0.5, 0.5, 0, 0.3, 0.6, 0.85, GREY); F.block(B, 1.1, 2.3, 0, 1.4, 2.36, 2.46, GREY); lamps(B, F, 3.56, -3.66, 0.68, 1.0, 1.1); F.block(B, 3.54, 3.6, 0, 0.85, 0.9, 1.2, DARK); F.block(B, 3.5, 3.72, 0, 1.8, 0.62, 0.76, DARK); for (const s of [-1.08, 1.08]) F.block(B, 2.6, 2.7, s, 0.22, 1.6, 1.95, DARK); for (const e of [-3.68]) F.block(B, e, e + 0.06, 0, 0.8, 0.9, 2.1, DARK);
  },
  // a crew-cab pickup on wide snow tyres
  truck(B, F) {
    for (const f of [-1.75, 1.75]) for (const s of [-0.98, 0.98]) F.wheel(B, f, s, 0.56, 0.5);
    F.block(B, -2.9, 2.85, 0, 1.95, 0.78, 1.42, ORANGE); F.block(B, 1.0, 2.85, 0, 1.9, 1.42, 1.62, ORANGE, 0.12, 0, 0.06); F.block(B, -1.0, 1.35, 0, 1.86, 1.42, 2.22, ORANGE, 0.72, 0.18, 0.16, WHITE); F.block(B, 0.72, 1.31, 0, 1.6, 1.46, 2.12, GLASS, 0.6);
    for (const s of [-0.9, 0.9]) { F.block(B, -0.8, 0.02, s, 0.12, 1.5, 2.05, GLASS, 0.05, 0.12); F.block(B, 0.1, 0.95, s, 0.12, 1.5, 2.05, GLASS, 0.5); F.block(B, -2.85, -1.05, s, 0.1, 1.42, 1.62, ORANGE); } F.block(B, 2.8, 2.98, 0, 1.9, 0.72, 1.05, GREY); F.block(B, -3.02, -2.88, 0, 1.9, 0.72, 0.98, GREY); F.block(B, 2.83, 2.9, 0, 1.05, 1.1, 1.42, DARK); lamps(B, F, 2.9, -2.94, 0.76, 1.25, 1.2); F.block(B, -2.86, -1.05, 0, 1.6, 1.42, 1.44, DARK); for (const s of [-1.12, 1.12]) F.block(B, 0.95, 1.06, s, 0.26, 1.5, 1.74, DARK); F.block(B, -1.2, -1.08, 0, 1.7, 1.42, 2.3, DARK); F.block(B, -0.3, 0.0, 0, 0.9, 2.22, 2.34, YELLOW); for (const f of [-1.75, 1.75]) for (const s of [-0.99, 0.99]) F.block(B, f - 0.78, f + 0.78, s, 0.36, 1.1, 1.26, DARK, 0.3, 0.3);
  },
  // a snow groomer: wide tracks, a glass cab, a blade in front
  cat(B, F) {
    for (const s of [-1.35, 1.35]) F.track(B, -2.7, 2.5, s, 1.25, 1.0); F.block(B, -2.6, 2.3, 0, 1.7, 0.75, 1.35, RED); F.block(B, -2.6, -0.2, 0, 2.4, 1.35, 1.75, RED); F.block(B, 0.0, 2.2, 0, 2.2, 1.35, 2.85, RED, 0.75, 0.12, 0.16, WHITE); F.block(B, 1.0, 2.24, 0, 1.9, 1.62, 2.72, GLASS, 0.72); for (const s of [-1.04, 1.04]) F.block(B, 0.35, 1.45, s, 0.12, 1.7, 2.62, GLASS, 0.45, 0.05);
    F.block(B, 2.3, 3.1, -0.7, 0.18, 0.5, 0.75, GREY); F.block(B, 2.3, 3.1, 0.7, 0.18, 0.5, 0.75, GREY); F.block(B, 3.05, 3.3, 0, 4.2, 0.12, 1.15, YELLOW, 0.12); F.block(B, -3.2, -2.7, 0, 3.6, 0.25, 0.75, GREY); F.block(B, -2.3, -0.4, 0, 2.2, 1.75, 2.0, DARK); lamps(B, F, 2.34, -2.64, 0.6, 1.1, 1.5); for (const s of [-0.7, -0.25, 0.25, 0.7]) F.block(B, 1.15, 1.35, s, 0.24, 2.86, 3.06, LAMP);
  }
};
function lamps(B, F, front, back, s, u, v) { for (const d of [-s, s]) { F.block(B, front, front + 0.07, d, 0.3, u, u + 0.2, LAMP); F.block(B, back - 0.06, back, d * 1.05, 0.18, v, v + 0.26, C("#e0201a")); } }
const LONG = { bus: 5.8, hagg: 3.7, truck: 3, cat: 3.4 }, BROAD = { bus: 1.8, hagg: 1, truck: 1.25, cat: 2.1 };

function sealGeo() {
  const g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position; g.rotateZ(Math.PI / 2);
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = (x + 1) / 2, fat = 0.4 + 0.75 * Math.sin(Math.min(1, t * 1.02) * 2.75 + 0.15); y *= fat; z *= fat; if (y < 0) y *= 0.55; p.setXYZ(i, x * 1.45, y * 0.42 + 0.21, z * 0.46); }
  const k = new Kit(); k.add(g, 0, 0, 0, "#ffffff"); k.add(new THREE.SphereGeometry(0.2, 12, 9).scale(1.25, 0.9, 0.95), 1.42, 0.27, 0, "#ffffff");
  for (let i = 0; i < k.pos.length; i += 3) { const x = k.pos[i], y = k.pos[i + 1], z = k.pos[i + 2], s = hash(Math.round(x * 7), Math.round(z * 9) + Math.round(y * 7)), b = y < 0.17 ? 0.42 : s > 0.7 ? 0.34 : 0.15; k.col[i] = b; k.col[i + 1] = b * 0.96; k.col[i + 2] = b * 0.9; }
  for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(1, 8, 5).scale(0.24, 0.035, 0.1), 0.55, 0.06, s * 0.47, "#3b3835", s * 0.5); k.add(new THREE.SphereGeometry(1, 8, 5).scale(0.24, 0.04, 0.1), -1.5, 0.1, s * 0.1, "#3b3835", s * 0.35); k.add(new THREE.SphereGeometry(0.028, 6, 5), 1.58, 0.33, s * 0.11, "#050505"); } k.add(new THREE.SphereGeometry(0.05, 7, 5), 1.67, 0.27, 0, "#0c0c0c");
  return k;
}
// stands 1 m tall facing +z; `gold`: an emperor's yellow neck
function penguinKit(gold) {
  const pts = [[0.02, 0.05], [0.16, 0.07], [0.215, 0.2], [0.225, 0.38], [0.2, 0.55], [0.15, 0.68], [0.105, 0.75], [0.112, 0.83], [0.1, 0.92], [0.05, 0.98], [0.002, 0.995]].map(q => new THREE.Vector2(q[0], q[1])), k = new Kit(), K = "#14171c";
  k.add(new THREE.LatheGeometry(pts, 18), 0, 0, 0, "#ffffff");
  for (let i = 0; i < k.pos.length; i += 9) { const x = (k.pos[i] + k.pos[i + 3] + k.pos[i + 6]) / 3, y = (k.pos[i + 1] + k.pos[i + 4] + k.pos[i + 7]) / 3, z = (k.pos[i + 2] + k.pos[i + 5] + k.pos[i + 8]) / 3, front = z > 0.35 * Math.abs(x) + 0.02 && y < 0.71, neck = gold && y > 0.66 && y < 0.8 && Math.abs(x) > 0.05 && z > -0.03; const c = neck ? [0.8, 0.42, 0.05] : front ? [0.86, 0.87, 0.86] : [0.012, 0.014, 0.02]; for (let j = 0; j < 9; j += 3) { k.col[i + j] = c[0]; k.col[i + j + 1] = c[1]; k.col[i + j + 2] = c[2]; } }
  for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(1, 8, 6).scale(0.03, 0.2, 0.075), s * 0.225, 0.43, 0, K, 0, 0, s * 0.2); k.add(new THREE.BoxGeometry(0.1, 0.035, 0.17), s * 0.08, 0.02, 0.07, gold ? "#26282b" : "#d59a86"); k.add(new THREE.SphereGeometry(0.017, 6, 5), s * 0.078, 0.875, 0.07, gold ? "#000000" : "#ffffff"); }
  k.add(new THREE.ConeGeometry(0.026, gold ? 0.15 : 0.1, 6).rotateX(Math.PI / 2 + 0.12), 0, 0.855, 0.14, gold ? "#a5562c" : "#2b1a16");
  return k;
}

export class Antarctica {
  constructor(game) {
    const w = this.world = game.world, M = w.meta.polar; this.game = game; this.M = M; this.low = game.settings.quality === "low"; this.t = 0; this.clock = 0;
    this.group = new THREE.Group(); game.scene.add(this.group); this.geos = []; this.texs = [wall(), canvas(128, 128, ribs), steam(), wisp()];
    const std = (o = {}) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, envMapIntensity: 0.4 }, o));
    this.time = { value: 0 }; this.mats = { win: std({ map: this.texs[0] }), rib: std({ map: this.texs[1] }), solid: std(), kit: std({ side: THREE.FrontSide, shadowSide: THREE.BackSide }), cloth: std({ roughness: 0.95 }), wire: new THREE.LineBasicMaterial({ color: "#2a2c2f" }) };
    // the flags stand out from their poles in the wind and shake; u in the picture is how far a corner is from the pole
    this.mats.cloth.defines = { USE_UV: "" }; this.mats.cloth.onBeforeCompile = sh => { sh.uniforms.uT = this.time; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float k = uv.x; transformed.z += sin(uT * 9.0 + position.x * 1.7 + k * 5.0) * 0.07 * k; transformed.y += sin(uT * 7.0 + position.z * 2.1 + k * 3.0) * 0.045 * k; }"); };
    this.has = new Set(); for (const p of w.meta.near.packs) for (const t of p.tiles) this.has.add(t[0] + "," + t[1]);
    this.polys = new Map(); this.rounds = new Map(); this.sites = new Map(); this.spin = []; this.herd = [];
    this._plan(); this._plume(); if (!still && !this.low) this._drift();
  }

  // ---------------------------------------------------------------- what goes where
  _site(x, z, small, item) { const k = Math.floor(x / CELL) + "," + Math.floor(z / CELL) + (small ? "s" : ""); let s = this.sites.get(k); if (!s) this.sites.set(k, s = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, small, items: [], state: 0, objs: [] }); s.items.push([x, z, item]); }
  _block(p) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } const it = { p, x0, x1, z0, z1 }; for (let i = Math.floor((x0 - 3) / 32); i <= Math.floor((x1 + 3) / 32); i++) for (let j = Math.floor((z0 - 3) / 32); j <= Math.floor((z1 + 3) / 32); j++) { const k = i + "," + j; if (!this.polys.has(k)) this.polys.set(k, []); this.polys.get(k).push(it); } }
  _round(x, z, r) { const k = Math.floor(x / 32) + "," + Math.floor(z / 32); if (!this.rounds.has(k)) this.rounds.set(k, []); this.rounds.get(k).push([x, z, r]); }
  _plan() {
    const w = this.world, M = this.M, mid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
    const line = (x, z) => { let bd = 1e18, bi = 0; for (let i = 0; i < w.px.length; i++) { const d = (w.px[i] - x) ** 2 + (w.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return [Math.sqrt(bd), w.px[bi], w.pz[bi], bi]; };
    // a hut drawn on the map right on the way through the base stands just clear of it here
    for (const h of M.houses) {
      for (let go = 0; go < 24; go++) {
        const c = mid(h.p), q = { p: h.p, x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 }; let worst = null; const l = line(c[0], c[1]); if (l[0] > 90) break;
        for (let i = Math.max(0, l[3] - 60); i <= Math.min(w.px.length - 1, l[3] + 60); i++) { const n = this._near(q, w.px[i], w.pz[i], 0), d = n.inside ? -n.d : n.d; if (!worst || d < worst) worst = d; }
        if (worst >= 4.4) break; const dx = c[0] - l[1], dz = c[1] - l[2], d = Math.hypot(dx, dz) || 1; h.p = h.p.map(q => [q[0] + dx / d, q[1] + dz / d]);
      }
      const c = mid(h.p); let r0 = 1e9, r1 = 0; for (const q of h.p) { const r = Math.hypot(q[0] - c[0], q[1] - c[1]); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
      h.r = r1; h.round = h.p.length > 13 && r0 > r1 * 0.9 && r1 > 3; this._site(c[0], c[1], false, B => this._house(B, h, c)); this._block(h.p);
    }
    for (const t of M.tanks) { this._site(t.p[0], t.p[1], false, B => this._tank(B, t)); this._block(Array.from({ length: 18 }, (_, k) => [t.p[0] + Math.cos(k / 18 * 6.2832) * t.r, t.p[1] + Math.sin(k / 18 * 6.2832) * t.r])); }
    const poles = [];
    for (const t of M.things) {
      let [x, z] = t.p; const h = { turbine: 1.7, cross: 0.3, apple: 2.1, mast: 0.5, pole: 0.25, sign: 0.4 }[t.k];
      if (VEHICLE[t.k]) {
        const fx = t.to[0] - x, fz = t.to[1] - z, l = Math.hypot(fx, fz) || 1; x -= fz / l * t.o; z += fx / l * t.o;
        if ([[0, 0], [4, 0], [-4, 0]].some(q => this._inside(x + fx / l * q[0], z + fz / l * q[0], 2.5))) continue;
        this._site(x, z, true, B => VEHICLE[t.k](B.solid, new Frame(w, x, z, fx, fz, LONG[t.k] * 0.6, BROAD[t.k] * 0.8)));
        const f = LONG[t.k], s = BROAD[t.k]; this._block([[f, s], [f, -s], [-f, -s], [-f, s]].map(q => [x + fx / l * q[0] - fz / l * q[1], z + fz / l * q[0] + fx / l * q[1]])); continue;
      }
      if (t.k === "pole") poles.push([x, z]);
      this._site(x, z, t.k === "pole" || t.k === "cross", B => this["_" + t.k](B, t, x, z)); this._round(x, z, h);
    }
    // wires: each pole to its nearest neighbours down the line
    const done = new Set(); poles.forEach((p, i) => { poles.map((q, j) => [Math.hypot(q[0] - p[0], q[1] - p[1]), j]).filter(q => q[1] !== i && q[0] > 12 && q[0] < 62).sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(q => { const k = Math.min(i, q[1]) + "," + Math.max(i, q[1]); if (done.has(k)) return; done.add(k); const o = poles[q[1]]; this._site(p[0], p[1], true, B => this._wire(B, p, o)); }); });
    // the flags of the marked route: red on one side, green on the other, and black ones, for danger, at the cracks in the ridges
    const o = {}, R = rnd(4021), ridge = M.ridges;
    for (const [a, b] of M.flags) for (let s = a; s < b; s += 38) for (const sd of [-1, 1]) { w.pathAt(s, o); const d = (6.2 + R() * 0.8) * sd, x = o.x - o.hz * d, z = o.z + o.hx * d, col = sd < 0 ? RED : C("#1f7a3c"), y = R(); this._site(x, z, true, B => this._flag(B, x, z, col, y)); }
    for (let s = ridge[0] + 60; s < ridge[1] - 30; s += 95) { const sd = R() < 0.5 ? -1 : 1; w.pathAt(s, o); const d = (13 + R() * 9) * sd, x = o.x - o.hz * d, z = o.z + o.hx * d; if (line(x, z)[0] < 9) continue; for (const e of [-0.35, 0.35]) this._site(x, z, true, B => this._flag(B, x + e, z + e, C("#101114"), 0.5, e)); }
    // Weddell seals lie out by the cracks between the ridges
    const G = sealGeo(); this.seal = G;
    for (let k = 0; k < 15; k++) { const s = ridge[0] + (ridge[1] - ridge[0]) * (k + 0.2 + R() * 0.6) / 15, sd = R() < 0.5 ? -1 : 1; w.pathAt(s, o); const d = (11 + R() * 16) * sd, x = o.x - o.hz * d, z = o.z + o.hx * d, a = R() * 6.28, sc = 0.85 + R() * 0.3; if (line(x, z)[0] < 9) continue; this._site(x, z, true, B => this._seal(B, x, z, a, sc)); this._round(x, z, 1); }
    // penguins: Adélies on the ice by Hut Point, emperors out by the ridges
    this.birds = [this._flock(rnd(88), false, 40, 130, 18, 0.62), this._flock(rnd(91), true, ridge[1] - 330, ridge[1] - 40, 11, 1.08)];
  }
  _flock(R, gold, s0, s1, n, size) {
    const w = this.world, o = {}, list = []; w.pathAt((s0 + s1) / 2, o); const sd = 1, out = gold ? 15 : 24;
    for (let k = 0; k < n; k++) { w.pathAt((s0 + s1) / 2 + (R() - 0.5) * 34, o); const d = (out + R() * 14) * sd, x = o.x - o.hz * d, z = o.z + o.hx * d; if (this._inside(x, z, 2)) continue; list.push({ x, z, a: R() * 6.28, size: size * (0.9 + R() * 0.2), ph: R() * 6.28, v: 0, lie: 0, y: null }); }
    const kit = penguinKit(gold), im = kit.mesh(this.mats.kit), I = new THREE.InstancedMesh(im.geometry, this.mats.kit, list.length); I.castShadow = true; I.frustumCulled = false; I.visible = false; this.geos.push(im.geometry); this.group.add(I); w.pathAt((s0 + s1) / 2, o);
    return { list, mesh: I, x: o.x, z: o.z, set: false };
  }

  // ---------------------------------------------------------------- buildings
  _ground(p) { const w = this.world; let lo = 1e9, hi = -1e9, sum = 0; for (const q of p) { const y = w.height(q[0], q[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); sum += y; } return [lo, hi, sum / p.length]; }
  _house(B, h, c) {
    const p = h.p, n = p.length, [lo, hi, av] = this._ground(p), r = hash(c[0], c[1]), r2 = hash(c[1], c[0]); if (h.round) return this._radome(B, c, h.r, lo);
    if (h.k === "discovery") return this._discovery(B, p, c, lo);
    const small = h.r < 4.5 || h.k === "container", floor = Math.max(Math.min(hi + 0.25, lo + 2.6), av), top = Math.max(av + h.h, hi + 2.2), col = h.c === "scott" ? SCOTT : h.k === "container" || small && r < 0.5 ? BOX[Math.floor(r2 * BOX.length)] : h.k === "chapel" ? C("#d9dcdc") : TOWN[Math.floor(r * TOWN.length)], tone = 0.88 + r2 * 0.2, k = col.map(v => v * tone);
    const wall = small ? B.rib : B.win, floors = Math.max(1, Math.round((top - floor) / 3.3)); let best = 0, bl = 0, area = 0; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    if (h.k === "hangar") return this._arch(B, p, lo, top, k);
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; best = i; } if (l < 0.05) continue;
      const u = small ? l / 2 : Math.max(1, Math.round(l / 6)), plain = !small && l < 3.4; (plain ? B.rib : wall).quad([a[0], floor, a[1]], [b[0], floor, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], k, plain || small ? [0, 0, l / 2, 0, l / 2, (top - floor) / 2.6, 0, (top - floor) / 2.6] : [0, 0, u, 0, u, floors, 0, floors]);
      B.solid.quad([a[0], lo - 1, a[1]], [b[0], lo - 1, b[1]], [b[0], floor, b[1]], [a[0], floor, a[1]], DARK);
    }
    const sq = n === 4 && !small, roof = h.c === "scott" ? k.map(v => v * 0.8) : r2 < 0.45 ? SNOWY : ROOF;
    if (sq && (h.gable || h.k === "chapel" || r > 0.42)) this._gable(B, p, top, h.k === "chapel" ? 0.55 : 0.2, k, h.k === "chapel" ? C("#4b6f8f") : roof);
    else { const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []); for (const t of tri) B.solid.tri([p[t[0]][0], top, p[t[0]][1]], [p[t[1]][0], top, p[t[1]][1]], [p[t[2]][0], top, p[t[2]][1]], roof);
      if (!small) { const cx = (p[0][0] + c[0]) / 2, cz = (p[0][1] + c[1]) / 2; B.solid.box(cx, top, cz, 1, 0, 1.6, 1.2, 0.9, GREY); B.solid.box((p[1][0] + c[0] * 2) / 3, top, (p[1][1] + c[1] * 2) / 3, 1, 0, 0.35, 0.35, 1.7, DARK); } }
    // a door with a landing and steps, in the longest wall
    if (!small) { const a = p[best], b = p[(best + 1) % n], ax = (b[0] - a[0]) / bl, az = (b[1] - a[1]) / bl, sg = area > 0 ? 1 : -1, nx = az * sg, nz = -ax * sg, x = a[0] + ax * bl * 0.5, z = a[1] + az * bl * 0.5, gy = this.world.height(x + nx * 2.4, z + nz * 2.4);
      B.solid.box(x + nx * 0.06, floor, z + nz * 0.06, ax, az, 1.1, 0.12, 2.1, h.c === "scott" ? WHITE : RED); if (floor - gy < 3) { B.solid.box(x + nx * 0.8, floor - 0.12, z + nz * 0.8, ax, az, 2.2, 1.6, 0.12, TIMBER); const st = Math.max(1, Math.ceil((floor - gy) / 0.22)); for (let i = 0; i < st; i++) B.solid.box(x + nx * (1.75 + i * 0.28), gy - 0.2, z + nz * (1.75 + i * 0.28), ax, az, 1.5, 0.3, Math.max(0.1, floor - 0.12 - (i + 1) * 0.22 - gy + 0.2), TIMBER); for (const e of [-1.05, 1.05]) B.solid.box(x + nx * 1.55 + ax * e, floor, z + nz * 1.55 + az * e, ax, az, 0.07, 0.07, 1, GREY); B.solid.box(x + nx * 1.55, floor + 0.95, z + nz * 1.55, ax, az, 2.1, 0.05, 0.06, GREY); } }
    if (h.k === "chapel") { const q = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], e = [(p[2][0] + p[3][0]) / 2, (p[2][1] + p[3][1]) / 2], x = q[0] + (e[0] - q[0]) * 0.12, z = q[1] + (e[1] - q[1]) * 0.12; B.solid.box(x, top, z, 1, 0, 1.5, 1.5, 5, WHITE); B.solid.box(x, top + 5, z, 1, 0, 0.14, 0.14, 1.6, WHITE); B.solid.box(x, top + 5.9, z, 1, 0, 0.8, 0.12, 0.14, WHITE); }
  }
  // a pitched roof along the longer way of a four-sided building, with its eaves standing out
  _gable(B, p, top, pitch, wallC, col) {
    const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), q = L(p[0], p[1]) >= L(p[1], p[2]) ? p : [p[1], p[2], p[3], p[0]], W = L(q[1], q[2]), up = Math.min(4, W * pitch), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const a = m(q[0], q[3]), b = m(q[1], q[2]), out = (v, c, k) => [v[0] + (v[0] - c[0]) * k, v[1] + (v[1] - c[1]) * k], len = L(a, b) || 1, ra = out(a, b, 0.4 / len), rb = out(b, a, 0.4 / len);
    B.solid.tri([q[0][0], top, q[0][1]], [q[3][0], top, q[3][1]], [a[0], top + up, a[1]], wallC); B.solid.tri([q[1][0], top, q[1][1]], [q[2][0], top, q[2][1]], [b[0], top + up, b[1]], wallC);
    for (const [s, t] of [[q[0], q[1]], [q[3], q[2]]]) { const k = 0.9 / W, e0 = out([s[0] + ra[0] - a[0], s[1] + ra[1] - a[1]], ra, k), e1 = out([t[0] + rb[0] - b[0], t[1] + rb[1] - b[1]], rb, k), d = up * k; B.rib.quad([e0[0], top - d + 0.04, e0[1]], [e1[0], top - d + 0.04, e1[1]], [rb[0], top + up + 0.04, rb[1]], [ra[0], top + up + 0.04, ra[1]], col, [0, 0, len / 2, 0, len / 2, 1, 0, 1]); }
  }
  // a round-backed hangar
  _arch(B, p, lo, top, col) {
    const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); if (p.length !== 4) { p = [p[0], p[Math.floor(p.length / 4)], p[Math.floor(p.length / 2)], p[Math.floor(p.length * 0.75)]]; } const q = L(p[0], p[1]) >= L(p[1], p[2]) ? p : [p[1], p[2], p[3], p[0]], H = Math.max(top - lo, L(q[1], q[2]) * 0.42), n = 14, len = L(q[0], q[1]);
    const P = (a, b, k) => { const t = k / n * Math.PI, u = (1 - Math.cos(t)) / 2; return [a[0] + (b[0] - a[0]) * u, lo - 0.5 + Math.sin(t) * (H + 0.5), a[1] + (b[1] - a[1]) * u]; };
    for (let k = 0; k < n; k++) { const a = P(q[0], q[3], k), b = P(q[0], q[3], k + 1), c = P(q[1], q[2], k + 1), d = P(q[1], q[2], k); B.rib.quad(a, d, c, b, col, [0, k * 0.4, len / 2, k * 0.4, len / 2, k * 0.4 + 0.4, 0, k * 0.4 + 0.4]); for (const [e, f, g, h] of [[a, b, q[0], q[3]], [d, c, q[1], q[2]]]) B.solid.tri(e, f, [(g[0] + h[0]) / 2, lo - 0.5, (g[1] + h[1]) / 2], col.map(v => v * 0.8)); }
  }
  // a dish under a white dome of flat panels
  _radome(B, c, r, lo) { const base = Math.max(2, r * 0.5); B.kit.add(new THREE.CylinderGeometry(r * 0.88, r * 0.88, base + 1, 24), c[0], lo + base / 2 - 0.5, c[1], "#b9bcbd"); const g = new THREE.IcosahedronGeometry(r, 2); B.kit.add(g, c[0], lo + base + r * 0.55, c[1], "#eef1f4"); const K = B.kit.col; for (let i = K.length - 320 * 9; i < K.length; i += 9) { const t = 0.8 + 0.2 * hash(i, 3); for (let j = 0; j < 9; j++) K[i + j] *= t; } }
  // Scott's hut of 1902: a square of weathered boards under a wide hipped roof held on posts all round
  _discovery(B, p, c, lo) {
    const w = this.world; let s = 0; for (const q of p) s = Math.max(s, Math.hypot(q[0] - c[0], q[1] - c[1])); const a = p[0], b = p[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ax = (b[0] - a[0]) / l, az = (b[1] - a[1]) / l, R = Math.min(8.4, s * 0.74), y = w.height(c[0], c[1]) + 0.35, P = (f, g, u) => [c[0] + ax * f - az * g, u, c[1] + az * f + ax * g];
    B.rib.box(c[0], y, c[1], ax, az, R * 1.42, R * 1.42, 2.7, OLD, 5, 1); B.solid.box(c[0], lo - 1, c[1], ax, az, R * 1.9, R * 1.9, y - lo + 1, TIMBER);
    const e = R * 1.06, k = R * 0.2, top = y + 5.3, eave = y + 2.35; for (const [f0, g0, f1, g1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) B.rib.quad(P(f0 * e, g0 * e, eave), P(f1 * e, g1 * e, eave), P(f1 * k, g1 * k, top), P(f0 * k, g0 * k, top), OLD.map(v => v * 0.8), [0, 0, 6, 0, 4, 2, 2, 2]); B.solid.quad(P(-k, -k, top), P(k, -k, top), P(k, k, top), P(-k, k, top), OLD);
    for (let i = -1; i <= 1; i++) for (const g of [-1, 1]) for (const [f, h] of [[i, g], [g, i]]) { const q = P(f * e * 0.95, h * e * 0.95, 0); B.solid.box(q[0], y - 0.3, q[2], ax, az, 0.16, 0.16, 2.8, TIMBER); }
    const d = P(0, R * 0.71 + 0.06, 0); B.solid.box(d[0], y, d[2], ax, az, 1.1, 0.12, 2, DARK); for (const f of [-0.45, 0.45]) { const v = P(R * f, R * 0.71 + 0.05, 0); B.solid.box(v[0], y + 1.05, v[2], ax, az, 1, 0.1, 0.8, GLASS); }
  }
  _tank(B, t) { const w = this.world, [x, z] = t.p, r = t.r, y = Math.min(w.height(x + r, z), w.height(x - r, z), w.height(x, z + r), w.height(x, z - r), w.height(x, z)) - 0.6, c = hash(x, z) < 0.6 ? "#d7d5cb" : "#b9b09a"; B.kit.add(new THREE.CylinderGeometry(r, r, t.h + 0.6, 32, 1, true), x, y + t.h / 2 + 0.3, z, c); B.kit.add(new THREE.ConeGeometry(r + 0.12, r * 0.1, 32), x, y + t.h + 0.6 + r * 0.05, z, "#e3e6e8"); for (const u of [0.33, 0.66, 1]) B.kit.add(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.14, 32, 1, true), x, y + 0.6 + t.h * u, z, "#9b978a"); const n = Math.ceil(t.h / 0.55); for (let k = 0; k < n; k++) { const a = 0.4 + k * 0.55 / r * 1.1; B.kit.box(0.9, 0.08, 0.5, x + Math.cos(a) * (r + 0.45), y + 0.7 + k * 0.55, z + Math.sin(a) * (r + 0.45), "#5d6165", -a); } }

  // ---------------------------------------------------------------- single things
  _turbine(B, t, x, z) {
    const y = this.world.height(x, z), H = 37, K = B.kit, yaw = 0.5, fx = Math.sin(yaw), fz = Math.cos(yaw); K.add(new THREE.CylinderGeometry(0.7, 1.4, H + 1, 20), x, y + H / 2 - 0.5, z, "#eceff1"); K.add(new THREE.CylinderGeometry(3.4, 3.7, 1.2, 12), x, y, z, "#8b8d8c"); K.add(new THREE.BoxGeometry(0.9, 2, 0.1), x + fx * 1.4, y + 1.7, z + fz * 1.4, "#6b6f73", yaw);
    K.add(new THREE.SphereGeometry(1.7, 18, 12).scale(1, 1, 1.75), x, y + H + 0.5, z, "#f2f4f6", yaw);
    const b = new Kit(); b.add(new THREE.SphereGeometry(0.95, 14, 10).scale(1, 1, 1.2), 0, 0, 0, "#e7eaed"); for (let k = 0; k < 3; k++) { const g = new THREE.BoxGeometry(1.5, 15.6, 0.32, 1, 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 7.8) / 15.6, s = 1 - 0.78 * v; p.setX(i, p.getX(i) * s + 0.2 * v); p.setZ(i, p.getZ(i) * (1 - 0.7 * v) + p.getX(i) * 0.35 * (1 - v)); p.setY(i, 0.7 + v * 15.8); } g.computeVertexNormals(); g.rotateZ(k * 2.0944); b.add(g, 0, 0, 0, "#f4f6f8"); }
    const m = b.mesh(this.mats.kit); m.position.set(x + fx * 3.1, y + H + 0.5, z + fz * 3.1); m.rotation.set(0, yaw, hash(x, z) * 2, "YXZ"); this.group.add(m); B.extra.push(m); this.spin.push(m);
  }
  _cross(B, t, x, z) { const y = this.world.height(x, z), h = t.h || 3; B.solid.box(x, y - 0.4, z, 1, 0, 0.2, 0.2, h + 0.4, TIMBER); B.solid.box(x, y + h * 0.66, z, 1, 0, h * 0.5, 0.16, 0.18, TIMBER); for (let k = 0; k < 9; k++) { const a = k * 0.7; B.kit.add(new THREE.IcosahedronGeometry(0.26 + 0.12 * hash(k, x), 0), x + Math.cos(a) * 0.5, y + 0.08, z + Math.sin(a) * 0.5, "#4a403a"); } }
  // an emergency shelter: a round red cabin the shape of an apple
  _apple(B, t, x, z) {
    const y = this.world.height(x, z), K = B.kit, w = this.world, o = {}; w.nearestOnPath(x, z); w.pathAt(w.ns || 0, o); const a = Math.atan2(o.x - x, o.z - z), g = new THREE.SphereGeometry(1.9, 24, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = p.getY(i); p.setY(i, q * (q > 0 ? 0.78 : 0.62)); } g.computeVertexNormals(); K.add(g, x, y + 1.35, z, "#c3241b");
    for (let k = 0; k < 8; k++) { const f = k * Math.PI / 4 + 0.39 + a; K.add(new THREE.TorusGeometry(1.92, 0.035, 5, 14, Math.PI * 0.86).rotateZ(-Math.PI * 0.43).scale(1, 0.74, 1), x, y + 1.38, z, "#8f1710", f); } K.box(1, 1.35, 0.3, x + Math.sin(a) * 1.72, y + 1.2, z + Math.cos(a) * 1.72, "#a81c14", a); K.box(0.5, 0.4, 0.32, x + Math.sin(a) * 1.73, y + 1.55, z + Math.cos(a) * 1.73, "#20303c", a);
    for (const f of [-1.2, 1.2]) K.add(new THREE.SphereGeometry(0.3, 12, 8), x + Math.sin(a + f) * 1.62, y + 1.65, z + Math.cos(a + f) * 1.62, "#1b2a36"); K.cyl(1.5, 1.7, 0.7, x, y + 0.1, z, "#4a4d50", 14); K.cyl(0.05, 0.05, 1.4, x + 0.5, y + 3, z, "#5a5d60", 6); K.box(3, 0.16, 2.4, x + Math.sin(a) * 2.9, y + 0.16, z + Math.cos(a) * 2.9, "#7a6248", a);
  }
  _mast(B, t, x, z) { const y = this.world.height(x, z), h = t.h || 18, S = B.solid, W = h > 20 ? 0.9 : 0.55; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.box(x + i * W / 2, y - 0.4, z + j * W / 2, 1, 0, 0.09, 0.09, h + 0.4, GREY); const n = Math.round(h / 1.6); for (let k = 0; k < n; k++) { const a = y + k * h / n, b = y + (k + 1) * h / n, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let e = 0; e < 4; e++) { const u = q[(e + k) % 4], v = q[(e + k + 1) % 4], P = (s, yy) => [x + s[0] * W / 2, yy, z + s[1] * W / 2], A = P(u, a), D = P(v, b); S.quad(A, D, [D[0], D[1] + 0.09, D[2]], [A[0], A[1] + 0.09, A[2]], k % 4 < 2 ? RED : WHITE); } } for (const e of [0.72, 0.9]) S.box(x + 0.5, y + h * e, z, 1, 0, 0.2, 0.9, 1.5, WHITE); S.box(x, y + h, z, 1, 0, 0.07, 0.07, 2.4, GREY); }
  _pole(B, t, x, z) { const y = this.world.height(x, z); B.kit.cyl(0.11, 0.16, 9.4, x, y + 4.2, z, "#5b4a3a", 7); B.kit.box(2.1, 0.13, 0.13, x, y + 8.3, z, "#5b4a3a"); for (const e of [-0.95, 0, 0.95]) B.kit.cyl(0.05, 0.06, 0.2, x + e, y + 8.47, z, "#c8cdd0", 6); }
  _wire(B, a, b) { const w = this.world, ya = w.height(a[0], a[1]) + 8.55, yb = w.height(b[0], b[1]) + 8.55, sag = Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.03; for (const e of [-0.95, 0, 0.95]) for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) B.wire.push(a[0] + (b[0] - a[0]) * t + e, ya + (yb - ya) * t - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t); }
  _sign(B, t, x, z) {
    const y = this.world.height(x, z); for (const e of [-1.7, 1.7]) B.solid.box(x + e, y - 0.4, z, 1, 0, 0.2, 0.2, 3.1, TIMBER);
    if (!this.board) { this.texs.push(this.board = canvas(512, 224, (g, w, h) => { g.fillStyle = "#3f5f43"; g.fillRect(0, 0, w, h); g.strokeStyle = "#e9e2c8"; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = "#f2ecd6"; g.textAlign = "center"; g.font = "700 62px system-ui, sans-serif"; g.fillText("McMURDO", w / 2, 92, w - 60); g.font = "600 36px system-ui, sans-serif"; g.fillText("STATION · ANTARCTICA", w / 2, 142, w - 60); g.font = "500 26px system-ui, sans-serif"; g.fillText("77° 51′ S   166° 40′ E", w / 2, 188, w - 60); })); this.mats.board = new THREE.MeshStandardMaterial({ map: this.board, roughness: 0.9 }); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(4, 1.75, 0.1), this.mats.board); m.position.set(x, y + 1.95, z); this.group.add(m); B.extra.push(m);
  }
  _flag(B, x, z, col, seed, lean = 0) { const y = this.world.height(x, z), h = 2.25 + seed * 0.3, l = lean * 0.9 + (seed - 0.5) * 0.18, r = 0.022, tan = C("#b99b5e"); for (let k = 0; k < 3; k++) { const a = k * 2.094, b = a + 2.094; B.solid.quad([x + Math.cos(a) * r, y - 0.3, z + Math.sin(a) * r], [x + Math.cos(b) * r, y - 0.3, z + Math.sin(b) * r], [x + l + Math.cos(b) * r, y + h, z + Math.sin(b) * r], [x + l + Math.cos(a) * r, y + h, z + Math.sin(a) * r], tan); }
    // the cloth streams downwind in three strips
    const L = 0.62, H = 0.42, n = 3; for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, P = (t, u) => [x + l * (0.98 - u * 0.1) + WIND[0] * L * t, y + h - 0.04 - u * H - t * 0.06, z + WIND[1] * L * t]; B.cloth.quad(P(a, 1), P(b, 1), P(b, 0), P(a, 0), col, [a, 0, b, 0, b, 1, a, 1]); } }
  _seal(B, x, z, a, sc) { const w = this.world, F = new Frame(w, x, z, Math.cos(a), Math.sin(a), 1.1, 0.4), G = this.seal, K = B.kit, n = G.pos.length; for (let i = 0; i < n; i += 3) { const q = F.at(G.pos[i] * sc, G.pos[i + 2] * sc, G.pos[i + 1] * sc - 0.04), f = G.nor[i], u = G.nor[i + 1], s = G.nor[i + 2]; K.pos.push(q[0], q[1], q[2]); K.nor.push(F.F.x * f + F.S.x * s + F.U.x * u, F.F.y * f + F.S.y * s + F.U.y * u, F.F.z * f + F.S.z * s + F.U.z * u); K.col.push(G.col[i], G.col[i + 1], G.col[i + 2]); } }

  // the steam that always stands over Mount Erebus, 24 miles off
  _plume() {
    const w = this.world, f = w.meta.far; let bx = 13331, bz = -34857, by = 0; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = 13331 + i * 300, z = -34857 + j * 300, y = w.coarse(x, z); if (y > by) { by = y; bx = x; bz = z; } }
    if (!f || by < 2500) return; this.puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texs[2], transparent: true, depthWrite: false, opacity: 0.85, fog: false })); this.puff.center.set(0.07, 0.12); this.puff.scale.set(5200, 1900, 1); this.puff.position.set(bx, by - 40, bz); this.group.add(this.puff);
  }
  // snow running along the ground in the wind, round the rig
  _drift() {
    const n = this.game.settings.quality === "high" ? 90 : 54, g = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2); this.geos.push(g); this.mats.wisp = new THREE.MeshBasicMaterial({ map: this.texs[3], transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.wisps = new THREE.InstancedMesh(g, this.mats.wisp, n); this.wisps.frustumCulled = false; this.wisps.renderOrder = 3; const R = rnd(19); this.blow = Array.from({ length: n }, () => [(R() - 0.5) * 84, (R() - 0.5) * 84, 0.7 + R() * 0.7, 4 + R() * 6, R() * 6]); this.group.add(this.wisps);
  }

  // ---------------------------------------------------------------- in and out of the scene
  _exact(s) { const w = this.world, NS = w.NS; for (const [x, z] of s.items) { const a = Math.floor(x / NS), b = Math.floor(z / NS); if (this.has.has(a + "," + b) && !w.nearTile(x, z)) return false; } return true; }
  _build(s, exact) {
    this._clear(s); const B = { win: new Buf(), rib: new Buf(), solid: new Buf(), cloth: new Buf(), kit: new Kit(), wire: [], extra: [] };
    for (const it of s.items) { try { it[2](B); } catch (e) { console.error(e); } }
    for (const k of ["win", "rib", "solid", "cloth"]) { const m = B[k].mesh(this.mats[k], k !== "cloth"); if (m) s.objs.push(m); }
    if (B.kit.pos.length) s.objs.push(B.kit.mesh(this.mats.kit)); if (B.wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(B.wire, 3)); s.objs.push(new THREE.LineSegments(g, this.mats.wire)); }
    for (const o of s.objs) { o.matrixAutoUpdate = false; this.group.add(o); } s.objs.push(...B.extra); s.state = exact ? 2 : 1;
  }
  _clear(s) { for (const o of s.objs) { this.group.remove(o); o.geometry.dispose(); const i = this.spin.indexOf(o); if (i >= 0) this.spin.splice(i, 1); } s.objs = []; s.state = 0; }
  _next(x, z) {
    let best = null, bd = 1e9; for (const s of this.sites.values()) {
      const d = Math.hypot(s.x - x, s.z - z), far = s.small ? SMALL : REACH; if (d > far + 300) { if (s.state) this._clear(s); continue; } if (d > far || s.state === 2) continue;
      const ok = d < 700 && this._exact(s); if (s.state === 1 && !ok || s.small && !ok) continue; if (d < bd) { bd = d; best = [s, ok]; } }
    if (best) this._build(best[0], best[1]); return !!best;
  }
  settle(x, z) { for (let i = 0; i < 200 && this._next(x, z); i++); }
  update(dt, x, z) {
    this.t -= dt; this.clock += dt; if (!still) this.time.value += dt; if (this.t <= 0) { this.t = 0.1; this._next(x, z); }
    if (!still) for (const m of this.spin) { m.rotation.z += dt * 2.1; }
    const dark = this.game.night && this.game.night.on; if (this.puff) { this.puff.material.opacity = dark ? 0.08 : 0.85; if (!still) this.puff.scale.x = 5200 + 260 * Math.sin(this.clock * 0.05); }
    for (const f of this.birds) this._birds(f, dt, x, z); if (this.wisps) this._blow(dt, x, z, dark);
  }
  // Penguins stand about, look round, and get out of the way: on foot first, on their bellies if you come on fast
  _birds(f, dt, x, z) {
    const w = this.world, near = Math.hypot(f.x - x, f.z - z) < 420; f.mesh.visible = near && f.set; if (!near) return; if (!w.nearTile(f.x, f.z)) return;
    const m = this._m || (this._m = new THREE.Matrix4()), q = this._q || (this._q = new THREE.Quaternion()), e = this._e || (this._e = new THREE.Euler(0, 0, 0, "YXZ")), p = this._p || (this._p = new THREE.Vector3()), S = this._s || (this._s = new THREE.Vector3()), v = this.game.veh, sp = v ? Math.hypot(v.v[0], v.v[2]) : 0;
    f.list.forEach((b, i) => {
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1, run = d < 11 + sp * 0.9 && (sp > 0.3 || d < 5); if (run) { const a = Math.atan2(dx, dz); b.a += Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)) * Math.min(1, dt * 7); }
      const want = !run ? 0 : sp > 5 || d < 5 ? Math.max(3.4, sp * 0.95 + 1) : 0.9; b.v += (want - b.v) * Math.min(1, dt * 4); b.lie += ((b.v > 2 ? 1 : 0) - b.lie) * Math.min(1, dt * 5);
      if (b.v > 0.02) { const nx = b.x + Math.sin(b.a) * b.v * dt, nz = b.z + Math.cos(b.a) * b.v * dt; if (!this._inside(nx, nz, 0.6)) { b.x = nx; b.z = nz; } }
      const t = this.clock + b.ph, wad = still ? 0 : (b.v > 0.1 ? Math.sin(t * 9) * 0.16 : Math.sin(t * 0.7) * 0.02) * (1 - b.lie), look = still || b.v > 0.1 ? 0 : Math.sin(t * 0.33) * 0.7;
      e.set(b.lie * 1.42, b.a + look, wad); q.setFromEuler(e); m.compose(p.set(b.x, w.height(b.x, b.z) + b.lie * 0.2 * b.size - 0.01, b.z), q, S.setScalar(b.size)); f.mesh.setMatrixAt(i, m);
    }); f.mesh.instanceMatrix.needsUpdate = true; f.set = true; f.mesh.visible = true;
  }
  _blow(dt, x, z, dark) {
    const w = this.world, m = this._m2 || (this._m2 = new THREE.Matrix4()), I = this.wisps; this.mats.wisp.opacity = dark ? 0.07 : 0.5; const wrap = (v, c) => { let d = v - c; d = ((d + 42) % 84 + 84) % 84 - 42; return c + d; };
    this.blow.forEach((b, i) => {
      b[0] += WIND[0] * b[2] * 9 * dt; b[1] += WIND[1] * b[2] * 9 * dt; const px = b[0] = wrap(b[0], x), pz = b[1] = wrap(b[1], z), r = Math.hypot(px - x, pz - z), t = w.nearTile(px, pz), c = t ? w.surface(px, pz) : 0;
      let k = Math.max(0, 1 - (r / 42) ** 4) * (0.65 + 0.35 * Math.sin(this.clock * 1.3 + b[4])); if (c !== SNOW && c !== ICE && c !== PACKED) k = 0; const L = b[3] * k, W = 1.5 * k, h = 3, y = w.height(px, pz), gx = (w.height(px + WIND[0] * h, pz + WIND[1] * h) - w.height(px - WIND[0] * h, pz - WIND[1] * h)) / (2 * h), gs = (w.height(px - WIND[1], pz + WIND[0]) - w.height(px + WIND[1], pz - WIND[0])) / 2;
      m.set(WIND[0] * L, 0, -WIND[1] * W, px, gx * L, 1, gs * W, y + 0.12, WIND[1] * L, 0, WIND[0] * W, pz, 0, 0, 0, 1); I.setMatrixAt(i, m);
    }); I.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- what stands in the way
  _near(q, x, z, pad) { if (x < q.x0 - pad || x > q.x1 + pad || z < q.z0 - pad || z > q.z1 + pad) return null; const p = q.p; let bd = 1e18, bx = 0, bz = 0, inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), ex = a[0] + dx * t, ez = a[1] + dz * t, d = (x - ex) ** 2 + (z - ez) ** 2; if (d < bd) { bd = d; bx = ex; bz = ez; } } return { d: Math.sqrt(bd), x: bx, z: bz, inside }; }
  _inside(x, z, pad) { for (const q of this.polys.get(Math.floor(x / 32) + "," + Math.floor(z / 32)) || []) { const n = this._near(q, x, z, pad); if (n && (n.inside || n.d < pad)) return true; } return false; }
  // the rig is three circles down its length, kept out of walls, posts and seals
  solid(v, R) {
    const shove = (nx, nz, deep) => { const vn = v.v[0] * nx + v.v[2] * nz; v.p[0] += nx * deep * 0.5; v.p[2] += nz * deep * 0.5; if (vn < 0) { v.v[0] -= nx * vn * 1.25; v.v[2] -= nz * vn * 1.25; if (vn < -1.5) v._hit((-vn - 1.5) * 4, "tree"); } };
    for (const k of [-0.5, 0, 0.5]) {
      const x = v.p[0] - v.m[6] * v.L * k, z = v.p[2] - v.m[8] * v.L * k, i = Math.floor(x / 32), j = Math.floor(z / 32);
      for (const q of this.polys.get(i + "," + j) || []) { const n = this._near(q, x, z, R); if (!n || !n.inside && n.d >= R || n.d < 1e-4) continue; const s = n.inside ? -1 : 1; shove((x - n.x) / n.d * s, (z - n.z) / n.d * s, Math.min(1.2, n.inside ? n.d + R : R - n.d)); }
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const q of this.rounds.get(a + "," + b) || []) { const ex = x - q[0], ez = z - q[1], d = Math.hypot(ex, ez), m = R + q[2]; if (d < m && d > 1e-3) shove(ex / d, ez / d, m - d); }
    }
  }
  dispose() { for (const s of this.sites.values()) this._clear(s); for (const g of this.geos) g.dispose(); for (const f of this.birds) f.mesh.dispose(); if (this.wisps) this.wisps.dispose(); if (this.puff) this.puff.material.dispose(); for (const t of this.texs) t.dispose(); for (const k in this.mats) this.mats[k].dispose(); this.group.removeFromParent(); }
}
// the way the wind blows: off the ice shelf, from the south-east (x east, z south)
const WIND = [-0.72, -0.694];
