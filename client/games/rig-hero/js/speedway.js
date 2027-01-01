// What stands round Laguna Seca: the concrete and tyre barriers, the paddock fence, footbridges and road bridges, the pit
// building, the tower, the grandstands on the hill, the painted grid and the boards at the corners. Where things stand, and how
// high, is meta.paved.speedway (tools/rig-hero/laguna.py says what the survey measured, what the map has and what is a rule);
// how they look is here. The trees are planted with the rest of the growth (js/scenery.js, Forest).
import * as THREE from "../vendor/three.module.min.js";
import { Street } from "./street.js";
import { gridSlot } from "./race-core.js";
import { TALL } from "./walls.js";

export const WHITE = [0.92, 0.92, 0.9], STEEL = [0.66, 0.68, 0.71], DARK = [0.16, 0.17, 0.19];
export function pic(w, h, draw, rx = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; let s = 29; draw(c.getContext("2d"), () => (s = (s * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rx) t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// Four stacks of tyres, four high, 0.66 m each, strapped and with every other stack painted
const tyres = (x, R) => {
  x.fillStyle = "#0c0c0d"; x.fillRect(0, 0, 256, 256);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { const y = r * 64, g = x.createLinearGradient(0, y, 0, y + 64), lit = c % 4 === 1 ? ["#c9302a", "#8d1c18"] : c % 4 === 3 ? ["#e9e8e2", "#a8a69e"] : ["#3a3a3c", "#19191b"];
    g.addColorStop(0, "#0b0b0c"); g.addColorStop(0.18, lit[0]); g.addColorStop(0.6, lit[1]); g.addColorStop(1, "#070708"); x.fillStyle = g; x.beginPath(); x.roundRect(c * 64 + 2, y + 2, 60, 60, 16); x.fill();
    x.fillStyle = "rgba(0,0,0,.35)"; for (let k = 0; k < 7; k++) x.fillRect(c * 64 + 7 + k * 8, y + 16, 2, 32); }
};
const concrete = (x, R) => {      // 4 m barrier blocks: cast grey, scuffed by tyres low down, the joint between two
  x.fillStyle = "#b9b7b0"; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 500; i++) { const v = 120 + R() * 110 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 5) + ",.22)"; x.fillRect(R() * 256, R() * 64, 2 + R() * 9, 1 + R() * 3); }
  for (let i = 0; i < 26; i++) { x.fillStyle = "rgba(25,25,27," + (0.1 + R() * 0.25) + ")"; x.fillRect(R() * 256, 26 + R() * 30, 16 + R() * 60, 1.5 + R() * 3); }
  x.fillStyle = "rgba(20,20,20,.75)"; x.fillRect(0, 0, 3, 64); x.fillStyle = "rgba(255,255,255,.3)"; x.fillRect(0, 0, 256, 4); x.fillStyle = "rgba(90,72,46,.45)"; x.fillRect(0, 57, 256, 7);
};
const rails = (x, W, H) => { x.clearRect(0, 0, W, H); x.fillStyle = "#c9ced3"; x.fillRect(0, 2, W, 5); x.fillRect(0, H - 7, W, 5); for (let i = 0; i < W; i += 16) x.fillRect(i, 2, 2.5, H - 4); };
const board = (w, h, bg, fg, text, size) => pic(w, h, x => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(7, 7, w - 14, h - 14); x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "800 " + size + "px 'Barlow Condensed', 'Arial Narrow', sans-serif"; x.fillText(text, w / 2, h / 2 + size * 0.05, w - 30); }, false);

export class Speedway extends Street {
  // (Street's constructor calls these in turn: what is Monaco's own is replaced, what both have is shared)
  _buildings() {
    const S = this.S = this.P.speedway, std = o => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }); this.own.push(m); return m; };
    Object.assign(this.mat, { tyre: std({ map: pic(256, 256, tyres), side: THREE.DoubleSide }), block: std({ map: pic(256, 64, concrete), side: THREE.DoubleSide }), bar: std({ map: pic(128, 64, x => rails(x, 128, 64)), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }) });
    this._walls(S.walls); for (const b of S.builds) this._build(b); for (const b of S.bridges) b.k === "road" ? this._roadBridge(b) : this._footBridge(b);
    this._paddock(); this._boards();
  }
  _stands() {} _pits() { this._pitLane(); } _fences() {} _blocks() {} _lamps() {} _trees() {}
  update(dt) { this.time.value += dt; }

  _walls(list) {
    for (const w of list) {
      const p = w.p, H = TALL[w.k]; let run = 0;
      if (w.k === "h") continue;      // (a building or an aircraft: drawn as itself)
      if (w.k === "t" || w.k === "w") {      // a bank of tyres, or the pit wall: its mapped outline stood up, with a top
        const wall = w.k === "w", mat = wall ? "block" : "tyre", T = wall ? 4 : 2.64;
        const m = p.length - 1; for (let i = 0; i < m; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); this._quad(mat, [a[0], a[2] - 0.15, a[1], b[0], b[2] - 0.15, b[1], b[0], b[2] + H, b[1], a[0], a[2] + H, a[1]], undefined, [run / T, 0, (run + l) / T, 0, (run + l) / T, 1, run / T, 1]); run += l; }
        const sh = p.slice(0, m).map(q => new THREE.Vector2(q[0], q[1])); for (const t of THREE.ShapeUtils.triangulateShape(sh, [])) { const q = t.map(i => p[i]); this._tri("solid", q.flatMap(c => [c[0], c[2] + H, c[1]]), wall ? [0.7, 0.69, 0.66] : [0.1, 0.1, 0.11]); }
        continue;
      }
      for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) continue; const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, u = [run / 4, (run + l) / 4]; run += l;
        const side = (mat, o0, o1, y0, y1, uu, v0 = 0, v1 = 1, c) => this._quad(mat, [a[0] + nx * o0, a[2] + y0, a[1] + nz * o0, b[0] + nx * o0, b[2] + y0, b[1] + nz * o0, b[0] + nx * o1, b[2] + y1, b[1] + nz * o1, a[0] + nx * o1, a[2] + y1, a[1] + nz * o1], c, [uu[0], v0, uu[1], v0, uu[1], v1, uu[0], v1]);
        if (w.k === "c") { side("block", 0.28, 0.1, -0.2, H, u); side("block", -0.28, -0.1, -0.2, H, u); side("solid", 0.1, -0.1, H, H, u, 0, 1, [0.7, 0.69, 0.66]);
          if (w.f) { side("fence", 0, 0, H, H + 2, [u[0] * 3.3, u[1] * 3.3], 0, 1.7); if (l > 2) this._box(a[0], a[1], -nz, nx, 0.08, 0.08, a[2] + H - 0.1, a[2] + H + 2.05, STEEL); } }
        else if (w.k === "g") { side("bar", 0, 0, 0.1, H, [u[0] * 2, u[1] * 2]); this._box(a[0], a[1], 1, 0, 0.12, 0.12, a[2] - 0.3, a[2] + H + 0.1, STEEL); this._box(b[0], b[1], 1, 0, 0.12, 0.12, b[2] - 0.3, b[2] + H + 0.1, STEEL); }
        else { side("fence", 0, 0, 0, H, [u[0] * 3.3, u[1] * 3.3], 0, 2); this._box(a[0], a[1], 1, 0, 0.07, 0.07, a[2] - 0.2, a[2] + H + 0.05, STEEL); }
      }
    }
  }

  // --- buildings: the footprint's long side, its depth, and the side that looks at the road
  _frame(p) {
    const m = p.length; let cx = 0, cz = 0, ax = 1, az = 0, best = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); cx += a[0] / m; cz += a[1] / m; if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
    let bx = -az, bz = ax, l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity; for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = (q[0] - cx) * bx + (q[1] - cz) * bz; l0 = Math.min(l0, u); l1 = Math.max(l1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v); }
    const i = this.w.nearestOnPath(cx, cz); if ((this.w.px[i] - cx) * bx + (this.w.pz[i] - cz) * bz < 0) { bx = -bx; bz = -bz; [w0, w1] = [-w1, -w0]; }
    const ys = p.map(q => q[2]); return { at: (u, v) => [cx + ax * u + bx * v, cz + az * u + bz * v], ax, az, bx, bz, l0, l1, w0, w1, len: l1 - l0, dep: w1 - w0, lo: Math.min(...ys), hi: Math.max(...ys), cx, cz, i };
  }
  _build(b) {
    const f = this._frame(b.p), p = b.p, m = p.length;
    if (b.k === "grandstand") return this._grandstand(b, f);
    if (Math.max(f.len, f.dep) < 7 && b.h < 3) return this._post(f);
    const top = f.hi + b.h, tower = b.n === "Tower", garage = b.k === "garage", C = tower ? [0.9, 0.9, 0.88] : garage ? [0.86, 0.87, 0.88] : [[0.84, 0.8, 0.71], [0.72, 0.74, 0.74], [0.87, 0.86, 0.82], [0.62, 0.55, 0.45]][(p[0][0] * 7 & 3)];
    for (let k = 0; k < m; k++) {
      const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l < 0.1) continue;
      const road = Math.abs((d[0] - a[0]) * f.ax + (d[1] - a[1]) * f.az) > l * 0.8 && ((a[0] + d[0]) / 2 - f.cx) * f.bx + ((a[1] + d[1]) / 2 - f.cz) * f.bz > 0, glass = tower || b.h > 5;
      let foot = f.lo - 0.8; if (garage && l > 30) { this._quad("garage", [a[0], f.lo, a[1], d[0], f.lo, d[1], d[0], f.hi + 4.2, d[1], a[0], f.hi + 4.2, a[1]], undefined, [0, 0, Math.round(l / 24), 0, Math.round(l / 24), 1, 0, 1]); foot = f.hi + 4.2; }
      const fl = (top - foot) / 6.4, u = Math.max(1, Math.round(l / 8)); this._quad(glass ? "plain" : "solid", [a[0], foot, a[1], d[0], foot, d[1], d[0], top, d[1], a[0], top, a[1]], C, [0, -fl, u, -fl, u, 0, 0, 0]);
      if (!glass && l > 3.5) { const n = Math.floor(l / 4), ux = (d[0] - a[0]) / l, uz = (d[1] - a[1]) / l; for (let j = 0; j < n; j++) { const e = (j + 0.5) * l / n, door = road && j === n >> 1; this._box(a[0] + ux * e, a[1] + uz * e, ux, uz, door ? 1.1 : 1.5, 0.1, f.hi + (door ? 0 : 1.05), f.hi + 2.15, door ? [0.3, 0.32, 0.34] : [0.2, 0.26, 0.31]); } }
    }
    const e = tower || garage ? 1.0 : 0.6, q = [f.at(f.l0 - e, f.w0 - e), f.at(f.l1 + e, f.w0 - e), f.at(f.l1 + e, f.w1 + e), f.at(f.l0 - e, f.w1 + e)], roof = garage || tower ? [0.5, 0.52, 0.54] : [0.42, 0.38, 0.33];
    if (garage || tower || b.h > 5) { this._flat(q, top + 0.35, roof); this._flat(q, top, roof); for (let k = 0; k < 4; k++) { const a = q[k], d = q[(k + 1) % 4]; this._quad("solid", [a[0], top, a[1], d[0], top, d[1], d[0], top + 0.35, d[1], a[0], top + 0.35, a[1]], tower ? [0.12, 0.3, 0.55] : [0.75, 0.76, 0.77]); } }
    else { const r = top + Math.min(2, f.dep * 0.16), A = f.at(f.l0 - e, 0), B = f.at(f.l1 + e, 0), g = (s, t, c) => this._quad("solid", [s[0], top, s[1], t[0], top, t[1], B[0], r, B[1], A[0], r, A[1]], c); g(q[0], q[1], roof); g(q[3], q[2], roof.map(c => c * 1.12)); this._tri("solid", [q[0][0], top, q[0][1], q[3][0], top, q[3][1], A[0], r, A[1]], C); this._tri("solid", [q[1][0], top, q[1][1], q[2][0], top, q[2][1], B[0], r, B[1]], C); }
    if (tower) for (let k = 0; k < 3; k++) { const a = f.at(f.l0 + f.len * (k + 1) / 4, f.w1 + 0.4), y = f.hi + 3.2 * (k + 1.6); this._box(f.cx + f.bx * (f.dep / 2 + 0.9), f.cz + f.bz * (f.dep / 2 + 0.9), f.ax, f.az, f.len + 0.6, 1.8, y, y + 0.14, [0.7, 0.71, 0.72]); void a; }
  }
  // a marshal's post: a platform with a rail and a roof, and a flag
  _post(f) {
    const y = f.hi, x = f.cx, z = f.cz; this._box(x, z, f.ax, f.az, 2.6, 2.2, y - 0.4, y + 0.7, [0.55, 0.47, 0.36]); for (const u of [-1.2, 1.2]) for (const v of [-1, 1]) this._box(x + f.ax * u + f.bx * v, z + f.az * u + f.bz * v, 1, 0, 0.1, 0.1, y, y + 2.9, WHITE);
    this._box(x, z, f.ax, f.az, 3.1, 2.7, y + 2.9, y + 3.02, [0.95, 0.62, 0.12]); this._box(x + f.bx * 1.05, z + f.bz * 1.05, f.ax, f.az, 2.5, 0.06, y + 1.2, y + 1.75, WHITE); this._box(x + f.bx * 1.3, z + f.bz * 1.3, f.ax, f.az, 0.9, 0.03, y + 1.95, y + 2.5, [0.12, 0.55, 0.22]);
  }
  // Rows of seats climbing away from the road, as the hill behind them does, with people in them
  _grandstand(b, f) {
    const rows = Math.max(4, Math.round(f.dep / 0.85)), bays = Math.max(2, Math.round(f.len / 4)), base = Math.min(f.lo + 1.2, f.hi), up = Math.max(0.28, Math.min(0.46, (Math.max(f.hi + 0.6, f.lo + b.h * 0.8) - base) / rows)), deck = [0.72, 0.73, 0.75], seat = [0.78, 0.79, 0.81];
    const at = (k, r) => f.at(f.l0 + f.len * k / bays, f.w1 - f.dep * r / rows), hi = base + rows * up;
    for (let k = 0; k < bays; k++) { const l = f.len / bays, aisle = k % 4 === 3, a0 = at(k, 0), b0 = at(k + 1, 0), c0 = at(k + 1, rows), d0 = at(k, rows);
      this._quad("solid", [a0[0], f.lo - 0.6, a0[1], b0[0], f.lo - 0.6, b0[1], b0[0], base, b0[1], a0[0], base, a0[1]], [0.5, 0.51, 0.52]); this._quad("solid", [d0[0], f.lo - 0.6, d0[1], c0[0], f.lo - 0.6, c0[1], c0[0], hi + 1, c0[1], d0[0], hi + 1, d0[1]], [0.55, 0.56, 0.58]);
      for (let r = 0; r < rows; r++) { const y = base + r * up, a = at(k, r), c = at(k + 1, r + 1), d = at(k, r + 1), e = at(k + 1, r);
        this._quad("solid", [a[0], y, a[1], e[0], y, e[1], c[0], y, c[1], d[0], y, d[1]], deck); this._quad("solid", [d[0], y, d[1], c[0], y, c[1], c[0], y + up, c[1], d[0], y + up, d[1]], aisle ? deck : seat);
        if (!aisle) { const g = at(k, r + 0.6), h = at(k + 1, r + 0.6), u = (k * l / 16 + r * 0.379) % 1; this._quad("crowd", [g[0], y + 0.05, g[1], h[0], y + 0.05, h[1], h[0], y + 1.05, h[1], g[0], y + 1.05, g[1]], undefined, [u, 0, u + l / 16, 0, u + l / 16, 1, u, 1]); } } }
    for (const k of [0, bays]) { const a = at(k, 0), d = at(k, rows); this._quad("solid", [a[0], f.lo - 0.6, a[1], d[0], f.lo - 0.6, d[1], d[0], hi + 1, d[1], a[0], base + 1, a[1]], [0.55, 0.56, 0.58]); }
  }

  // --- bridges
  _span(a, b, y0, y1, wide, c, t = 0.35) {      // a level or sloping slab between two points
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * wide / 2, nz = (b[0] - a[0]) / l * wide / 2, P = (q, s, y) => [q[0] + nx * s, y, q[1] + nz * s];
    this._quad("solid", [...P(a, -1, y0), ...P(b, -1, y1), ...P(b, 1, y1), ...P(a, 1, y0)], c); this._quad("solid", [...P(a, -1, y0 - t), ...P(b, -1, y1 - t), ...P(b, 1, y1 - t), ...P(a, 1, y0 - t)], c.map(v => v * 0.6));
    for (const s of [-1, 1]) this._quad("solid", [...P(a, s, y0 - t), ...P(b, s, y1 - t), ...P(b, s, y1), ...P(a, s, y0)], c.map(v => v * 0.85));
  }
  _footBridge(b) {
    // Where it crosses the road, and how high: the laser's deck, never less than 5.2 m over the road
    const p = b.p, A = p[0], B = p[p.length - 1], w = this.w, start = b.id === "60116334"; let l = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, best = 1e9, ci = 0, cu = 0;
    for (let i = 0; i < w.lapN; i++) { const u = (w.px[i] - A[0]) * ux + (w.pz[i] - A[1]) * uz, d = Math.abs((w.px[i] - A[0]) * -uz + (w.pz[i] - A[1]) * ux); if (u > 0 && u < l && d < best) { best = d; ci = i; cu = u; } }
    const road = this.lap.Y(ci), ys = b.y.slice().sort((q, r) => q - r), deck = Math.max(road + (start ? 5.9 : 5.4), ys[Math.floor(ys.length * 0.75)]), wide = start ? 4.2 : 2.2, at = u => [A[0] + ux * u, A[1] + uz * u];
    let u0 = Math.max(0, cu - 22), u1 = Math.min(l, cu + 22); if (start) { u0 = cu - 24.4; u1 = cu + 24.4; }      // the 2023 bridge: a steel span of 160 ft
    const c = start ? [0.8, 0.82, 0.84] : [0.52, 0.45, 0.36], a = at(u0), e = at(u1); this._span(a, e, deck, deck, wide, c, start ? 0.5 : 0.35);
    const n = Math.round((u1 - u0) / (start ? 3.05 : 2.4)), nx = -uz, nz = ux;
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const q = at(u0 + (u1 - u0) * k / n), r = at(u0 + (u1 - u0) * (k + 1) / n), o = s * wide / 2, H = start ? 2.6 : 1.15, X = [q[0] + nx * o, q[1] + nz * o], Y = [r[0] + nx * o, r[1] + nz * o];
      this._quad("bar", [X[0], deck, X[1], Y[0], deck, Y[1], Y[0], deck + 1.15, Y[1], X[0], deck + 1.15, X[1]], undefined, [0, 0, 2, 0, 2, 1, 0, 1]);
      if (start) {      // a truss: posts, a top chord, a diagonal in each bay
        this._box(X[0], X[1], ux, uz, 0.16, 0.16, deck - 0.5, deck + H, c); const m = [(X[0] + Y[0]) / 2, (X[1] + Y[1]) / 2], L = (u1 - u0) / n; this._box(m[0], m[1], ux, uz, L, 0.2, deck + H - 0.2, deck + H, c);
        const [y0, y1] = k % 2 ? [deck, deck + H - 0.2] : [deck + H - 0.2, deck], t = 0.09; this._quad("solid", [X[0], y0 - t, X[1], Y[0], y1 - t, Y[1], Y[0], y1 + t, Y[1], X[0], y0 + t, X[1]], c); } }
    // legs, and a flight of steps down from each end along the bridge's own line
    for (const [u, g, out] of [[u0, A[2], -1], [u1, B[2], 1]]) { const q = at(u - out * 0.5), y = Math.min(g, road) - 1.2; for (const s of [-1, 1]) this._box(q[0] + nx * s * wide * 0.42, q[1] + nz * s * wide * 0.42, ux, uz, 0.4, 0.4, y, deck - 0.3, c.map(v => v * 0.9));
      const ground = w.height(...at(u + out * 9)), drop = deck - (isFinite(ground) ? ground : g); if (drop < 0.6) { this._span(at(u), at(u + out * 9), deck, deck - drop, wide, c); continue; }
      const run = Math.min(16, drop * 1.7), N = Math.round(drop / 0.3); for (let k = 0; k < N; k++) { const s0 = at(u + out * run * k / N), s1 = at(u + out * run * (k + 1) / N), yy = deck - drop * (k + 1) / N; this._span(s0, s1, yy, yy, wide * 0.75, c, 0.12); }
      for (const s of [-1, 1]) { const S = at(u), E = at(u + out * run), o = s * wide * 0.375; this._quad("bar", [S[0] + nx * o, deck, S[1] + nz * o, E[0] + nx * o, deck - drop, E[1] + nz * o, E[0] + nx * o, deck - drop + 1, E[1] + nz * o, S[0] + nx * o, deck + 1, S[1] + nz * o], undefined, [0, 0, 6, 0, 6, 1, 0, 1]); } }
    if (start) this._banner(at(cu), ux, uz, nx, nz, deck, wide);
  }
  // the circuit's name on both faces of the start and finish bridge, and the gantry of start lights under it
  _banner(c, ux, uz, nx, nz, deck, wide) {
    this.mat.name = new THREE.MeshStandardMaterial({ map: board(1024, 128, "#123a63", "#ffffff", "LAGUNA SECA", 104), roughness: 0.7 }); this.own.push(this.mat.name);
    for (const s of [-1, 1]) { const o = s * (wide / 2 + 0.36), a = [c[0] + nx * o - ux * 8 * s, c[1] + nz * o - uz * 8 * s], b = [c[0] + nx * o + ux * 8 * s, c[1] + nz * o + uz * 8 * s]; this._quad("name", [b[0], deck + 0.25, b[1], a[0], deck + 0.25, a[1], a[0], deck + 2.25, a[1], b[0], deck + 2.25, b[1]], undefined, [1, 0, 0, 0, 0, 1, 1, 1].map((v, k) => k % 2 ? v : 1 - v)); }
  }
  // the perimeter road over the track, and the service road over it by the Corkscrew: a concrete deck on walls
  _roadBridge(b) {
    const A = b.p[0], B = b.p[b.p.length - 1], ys = b.y.slice().sort((p, q) => p - q), y = ys[ys.length >> 1], wide = b.id === "109793072" ? 10.5 : 5.5, l = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, grey = [0.64, 0.63, 0.6];
    const a = [A[0] - ux * 3, A[1] - uz * 3], e = [B[0] + ux * 3, B[1] + uz * 3], y0 = Math.max(y, A[2] - 0.1), y1 = Math.max(y, B[2] - 0.1); this._span(a, e, y0, y1, wide, grey, 1.1); this._span(a, e, y0 + 0.04, y1 + 0.04, wide - 1.4, [0.17, 0.17, 0.18], 0.04);
    for (const s of [-1, 1]) { const o = s * (wide / 2 - 0.18), m = [(a[0] + e[0]) / 2 - uz * o, (a[1] + e[1]) / 2 + ux * o]; this._box(m[0], m[1], ux, uz, l + 6, 0.3, Math.min(y0, y1), Math.max(y0, y1) + 0.95, grey); }
    // the piers stand clear of the road, either side
    const w = this.w; let bd = 1e9, ci = 0; const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; for (let i = 0; i < w.lapN; i++) { const d = Math.hypot(w.px[i] - M[0], w.pz[i] - M[1]); if (d < bd) { bd = d; ci = i; } }
    const cu = (w.px[ci] - A[0]) * ux + (w.pz[ci] - A[1]) * uz, r = w.halfAt(ci) + 3; for (const s of [-1, 1]) { const u = cu + s * r; if (u > -2 && u < l + 2) this._box(A[0] + ux * u, A[1] + uz * u, -uz, ux, wide - 1, 0.7, this.lap.Y(ci) - 1, y - 0.9, grey); }
  }

  // --- the paddock: race transporters and awnings parked in rows on its concrete (a rule: who is there changes with the weekend)
  _paddock() {
    const fence = this.S.walls.filter(w => w.k === "f").sort((a, b) => b.p.length - a.p.length)[0]; if (!fence) return;
    const P = fence.p, inside = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const g = this.S.builds.find(b => b.k === "garage"), f = this._frame(g.p), cols = [[0.75, 0.12, 0.1], [0.1, 0.25, 0.5], [0.9, 0.9, 0.9], [0.95, 0.65, 0.1], [0.12, 0.13, 0.15], [0.1, 0.42, 0.28], [0.55, 0.57, 0.6]], solid = this.S.builds.map(b => this._frame(b.p)); let n = 0;
    for (let r = 0; r < 4; r++) for (let u = f.l0 + 6; u < f.l1 + 60; u += 12.5) {
      const v = f.w0 - 24 - r * 29, q = f.at(u, v), ends = [f.at(u - 6, v - 10), f.at(u + 6, v - 10), f.at(u - 6, v + 10), f.at(u + 6, v + 10)]; if (n % 9 === 7) { n++; continue; }
      if (!ends.every(e => inside(...e)) || solid.some(s => Math.hypot(s.cx - q[0], s.cz - q[1]) < 14 + s.len / 2)) continue; const c = cols[n * 5 % 7], y = this.w.height(q[0], q[1]); n++;
      this._box(q[0], q[1], f.bx, f.bz, 14.6, 2.5, y + 1.0, y + 4.05, c); this._box(q[0], q[1], f.bx, f.bz, 14.62, 2.52, y + 2.2, y + 2.6, n % 2 ? WHITE : [0.2, 0.2, 0.22]); this._box(q[0], q[1], f.bx, f.bz, 13, 2.1, y + 0.3, y + 1.0, DARK);
      const T = f.at(u, v + 8.9), W = f.at(u + 4.4, v); this._box(T[0], T[1], f.bx, f.bz, 2.6, 2.4, y + 0.5, y + 3.5, c.map(k => k * 0.9)); this._box(W[0], W[1], f.bx, f.bz, 12, 5.8, y + 3.3, y + 3.42, n % 3 ? WHITE : c); for (const e of [-5.8, 5.8]) { const L = f.at(u + 7.1, v + e); this._box(L[0], L[1], 1, 0, 0.09, 0.09, y, y + 3.3, STEEL); } }
  }
  // the pit lane: its edge lines, and the boxes painted along the wall in front of the garages
  _pitLane() {
    const w = this.w, q = w.pit; if (!q) return; const c = WHITE, at = (i, o) => { const a = Math.max(0, i - 1), b = Math.min(q.n - 1, i + 1), l = Math.hypot(q.x[b] - q.x[a], q.z[b] - q.z[a]) || 1; return [q.x[i] - (q.z[b] - q.z[a]) / l * o, q.z[i] + (q.x[b] - q.x[a]) / l * o]; }, Y = i => q.y[i] + 0.11;
    for (let i = 0; i + 1 < q.n; i++) for (const o of [-4.2, 3.2]) { const a = at(i, o), b = at(i, o + 0.13), d = at(i + 1, o + 0.13), e = at(i + 1, o); if ([a, e].some(p => w.onLap(p[0], p[1], 0.5))) continue; this._quad("paint", [a[0], Y(i), a[1], b[0], Y(i), b[1], d[0], Y(i + 1), d[1], e[0], Y(i + 1), e[1]], c); }
  }
  // the grid, where race-core.js stands the cars
  _grid() {
    const L = this.lap, w = this.w, c = WHITE, o = {};
    for (let k = 0; k < 20; k++) { const g = gridSlot(k, 20, w.startS), s = g.s + 2.9; if (g.s < 4) continue; w.pathAt(s, o); const i = Math.round(s / w.meta.pathStep), y = Math.max(L.Y(i), L.Y(i - 1)) + 0.085;
      const r = (f0, f1, r0, r1) => { const q = (f, t) => { const h = g.lat + t; return [o.x + o.hx * f - o.hz * h, y + L.bank(i) * h, o.z + o.hz * f + o.hx * h]; }; this._quad("paint", [...q(f0, r0), ...q(f0, r1), ...q(f1, r1), ...q(f1, r0)], c); };
      r(0, 0.18, -1.25, 1.25); r(-1.2, 0, -1.25, -1.1); r(-1.2, 0, 1.1, 1.25); }
  }
  // a board with its number at each corner, and 3, 2, 1 (hundreds of yards) before the places that need the brakes most
  _boards() {
    const w = this.w, S = w.meta.paved.sections || [], put = (s, sd, text, bg, fg, out) => { const o = {}; w.pathAt(s, o); const i = Math.round(s / w.meta.pathStep), h = sd * (w.halfAt(i) + out), x = o.x - o.hz * h, z = o.z + o.hx * h, y = w.height(x, z), key = "b" + text + bg;
      if (!this.mat[key]) { this.mat[key] = new THREE.MeshStandardMaterial({ map: board(128, 128, bg, fg, text, 92), roughness: 0.7, side: THREE.DoubleSide }); this.own.push(this.mat[key]); }
      const ax = -o.hz, az = o.hx, n = [-o.hx * 0.05, -o.hz * 0.05]; this._box(x, z, ax, az, 1.24, 0.06, y + 0.75, y + 2.0, DARK); for (const e of [-0.5, 0.5]) this._box(x + ax * e, z + az * e, 1, 0, 0.08, 0.08, y - 0.5, y + 0.8, STEEL);
      const a = [x - ax * 0.58 + n[0], z - az * 0.58 + n[1]], b = [x + ax * 0.58 + n[0], z + az * 0.58 + n[1]]; this._quad(key, [a[0], y + 0.8, a[1], b[0], y + 0.8, b[1], b[0], y + 1.96, b[1], a[0], y + 1.96, a[1]]); };
    const num = { "Andretti Hairpin": 2, "The Corkscrew": 8, "Rainey Curve": 9 };
    for (const q of S) { const m = num[q.name] || +(/^Turn (\d+)/.exec(q.name) || [])[1]; if (!m) continue; const s = q.s; put(s, m === 6 || m === 8 || m === 5 || m === 3 || m === 4 ? -1 : 1, String(m), "#f4f3ee", "#15171a", 6.5);
      if (m === 2 || m === 8 || m === 11 || m === 5) for (let k = 1; k < 4; k++) put(s - 25 - k * 45, 1, String(k), "#17181b", "#f6f5f0", 5.2); }
  }
}
