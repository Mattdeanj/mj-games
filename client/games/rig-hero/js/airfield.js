// What stands on and round Dunsfold Aerodrome (the Top Gear test track): the hangars and sheds, the fences, the stacks of
// tyres and the cones, the parked Boeing 747s, the runway's paint and the white lines down the sides of the course. Where
// things stand is meta.paved.speedway (tools/rig-hero/dunsfold.py says what is the map's, what was measured and what is a
// rule); how they look is here. The trees are planted with the rest of the growth (js/scenery.js, Forest).
import * as THREE from "../vendor/three.module.min.js";
import { roadLook } from "./ground-high.js";
import { Speedway, pic } from "./speedway.js";

const LINE = [0.8, 0.8, 0.77], WORN = [0.62, 0.62, 0.6], SKIN = [0.66, 0.67, 0.68], BELLY = [0.32, 0.34, 0.37], RUBBER = [0.09, 0.09, 0.1], ORANGE = [0.93, 0.3, 0.06];
// profiled steel sheet: a rib every 30 cm, sheet joints, streaks of rain; 6 m along, 6 m up, white so the building's colour tints it
const sheet = (x, R) => {
  x.fillStyle = "#dedfe0"; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 20; i++) { x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(i * 12.8, 0, 3.5, 256); x.fillStyle = "rgba(40,46,52,.3)"; x.fillRect(i * 12.8 + 7, 0, 3, 256); }
  x.fillStyle = "rgba(40,46,52,.35)"; x.fillRect(0, 126, 256, 2); for (let i = 0; i < 60; i++) { x.fillStyle = "rgba(70,62,48," + R() * 0.12 + ")"; x.fillRect(R() * 256, R() * 120, 1 + R() * 5, 40 + R() * 130); }
};
// a hangar's sliding doors: tall leaves, each with a row of panes near the top; 24 m along
const doors = (x, R) => {
  for (let k = 0; k < 8; k++) { const l = k % 2; x.fillStyle = l ? "#aeb4b8" : "#bcc1c4"; x.fillRect(k * 64, 0, 64, 256); x.fillStyle = "rgba(20,24,28,.6)"; x.fillRect(k * 64, 0, 3, 256); for (let i = 1; i < 6; i++) { x.fillStyle = "rgba(20,24,28,.13)"; x.fillRect(k * 64 + i * 10.6, 0, 2, 256); }
    for (let c = 0; c < 3; c++) { x.fillStyle = "#34424c"; x.fillRect(k * 64 + 8 + c * 17, 34, 14, 30); x.fillStyle = "rgba(190,215,230,.3)"; x.fillRect(k * 64 + 9 + c * 17, 35, 5, 28); } }
  x.fillStyle = "#5b6064"; x.fillRect(0, 0, 512, 12); for (let i = 0; i < 90; i++) { x.fillStyle = "rgba(80,66,46," + R() * 0.12 + ")"; x.fillRect(R() * 512, 60 + R() * 120, 2 + R() * 6, 40 + R() * 90); }
};
const brick = (x, R) => { x.fillStyle = "#b9aaa0"; x.fillRect(0, 0, 256, 256); for (let r = 0; r < 64; r++) for (let c = -1; c < 17; c++) { const v = 168 + R() * 56 | 0; x.fillStyle = "rgb(" + v + "," + (v * 0.66 | 0) + "," + (v * 0.52 | 0) + ")"; x.fillRect(c * 16 + (r % 2) * 8 + 1, r * 4 + 1, 14, 2.6); } };
// the side of a 747 from nose to tail, plain white over grey: the main deck's windows, the short upper deck's, the doors
const LEN = 70.9, side = (x) => {
  x.fillStyle = "#d6d9db"; x.fillRect(0, 0, 2048, 256); const X = m => m / LEN * 2048;      // (metres behind the nose; the picture's top is the top of the cabin)
  x.fillStyle = "#8a9198"; x.fillRect(0, 168, 2048, 88); x.fillStyle = "#1c242b"; for (let m = 7; m < 59; m += 0.508) if (!(m > 25.5 && m < 26.6)) x.fillRect(X(m), 108, 6, 11); for (let m = 9.5; m < 21; m += 0.508) x.fillRect(X(m), 50, 6, 10);
  x.strokeStyle = "rgba(60,68,76,.8)"; x.lineWidth = 1.6; for (const m of [6, 15.5, 27, 42, 56.5]) x.strokeRect(X(m), 96, X(1.07), 50); x.strokeStyle = "rgba(60,68,76,.16)"; for (let m = 4; m < 68; m += 5.2) { x.beginPath(); x.moveTo(X(m), 0); x.lineTo(X(m), 256); x.stroke(); }
};

// old runway concrete: bays 3.75 by 6 m with tarred joints, patched, stained and not all of one pour; the picture is four bays wide and two long
const bays = (x, R) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = 124 + R() * 22 | 0; x.fillStyle = "rgb(" + v + "," + (v - 2) + "," + (v - 10) + ")"; x.fillRect(i * 128, j * 256, 128, 256); }
  for (let i = 0; i < 2600; i++) { const v = R() < 0.5 ? 62 : 172; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 8) + "," + R() * 0.12 + ")"; x.fillRect(R() * 512, R() * 512, 1 + R() * 5, 1 + R() * 5); }
  for (let i = 0; i < 22; i++) { const r = 10 + R() * 46, X = R() * 512, Y = R() * 512, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, "rgba(58,56,50," + R() * 0.2 + ")"); g.addColorStop(1, "rgba(58,56,50,0)"); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); }
  x.fillStyle = "rgba(38,40,36,.8)"; for (let i = 0; i < 4; i++) x.fillRect(i * 128 - 1, 0, 3, 512); for (let j = 0; j < 2; j++) x.fillRect(0, j * 256 - 1, 512, 3);
  x.fillStyle = "rgba(74,96,48,.5)"; for (let i = 0; i < 70; i++) { const l = 6 + R() * 26; if (R() < 0.5) x.fillRect((R() * 4 | 0) * 128 - 2, R() * 512, 4, l); else x.fillRect(R() * 512, (R() * 2 | 0) * 256 - 2, l, 4); }
};
// worn tarmac, 12 m square, laid by place: pale stone in grey bitumen, patches, and the tar that fills its cracks
const tarmac = (x, R) => {
  x.fillStyle = "#686866"; x.fillRect(0, 0, 512, 512); const at = (X, Y, r, f) => { for (const a of [0, 512, -512]) for (const b of [0, 512, -512]) if (X + a > -r && X + a < 512 + r && Y + b > -r && Y + b < 512 + r) f(X + a, Y + b); };
  for (let i = 0; i < 30; i++) { const X = R() * 512, Y = R() * 512, r = 30 + R() * 90, k = R() < 0.5 ? "40,42,44," : "176,174,166,"; at(X, Y, r, (a, b) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, "rgba(" + k + "0.13)"); g.addColorStop(1, "rgba(" + k + "0)"); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); }); }
  for (let i = 0; i < 15000; i++) { const v = 52 + R() * 112 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 3) + ",.4)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 1.6, 1 + R() * 1.6); }
  x.strokeStyle = "rgba(34,35,37,.45)"; x.lineWidth = 1.5; for (let i = 0; i < 3; i++) { let X = 40 + R() * 430, Y = 40 + R() * 430, a = R() * 6.3; x.beginPath(); x.moveTo(X, Y); for (let k = 0; k < 9; k++) { a += (R() - 0.5) * 0.9; X = Math.max(4, Math.min(508, X + Math.cos(a) * 16)); Y = Math.max(4, Math.min(508, Y + Math.sin(a) * 16)); x.lineTo(X, Y); } x.stroke(); }
};

export class Airfield extends Speedway {
  _buildings() {
    const S = this.S = this.P.speedway, std = o => { const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, ...o }); this.own.push(m); return m; }, rep = (w, h, d) => { const t = pic(w, h, d); t.wrapT = THREE.RepeatWrapping; return t; };
    super._buildings(); Object.assign(this.mat, { tar: std({ map: rep(512, 512, tarmac), roughness: 0.92, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), bay: std({ map: rep(512, 512, bays), roughness: 0.95, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), clad: std({ map: rep(256, 256, sheet), vertexColors: true, roughness: 0.6, metalness: 0.15 }), leaves: std({ map: pic(512, 256, doors), vertexColors: true, roughness: 0.6 }), brick: std({ map: rep(256, 256, brick), vertexColors: true }), jet: std({ map: pic(2048, 256, side, false), roughness: 0.38, metalness: 0.1 }) });
    for (const b of S.builds) this._shed(b); for (const j of S.jets) this._jet(j); for (const c of S.cones) this._cone(c); if (this.t.high) roadLook(this.mat.tar); for (const [p, a] of S.slabs) this._slab("bay", p, a, 15); for (const p of S.tar) this._slab("tar", p, 0, 12); this._marks();
  }
  // a piece of concrete or tarmac: its points, each at the ground's height, and the way its bays run
  _slab(mat, p, a, wide) {
    const b = this._b(mat, p[0][0], p[0][1]), v = b.pos.length / 3, c = Math.cos(a), s = Math.sin(a), sh = p.map(q => new THREE.Vector2(q[0], q[1])); for (const q of p) { b.pos.push(q[0], q[2] + 0.03, q[1]); b.uv.push((-q[0] * s + q[1] * c) / wide, (q[0] * c + q[1] * s) / 12); b.col.push(1, 1, 1); }
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(sh, [])) { const up = (sh[j].x - sh[i].x) * (sh[k].y - sh[i].y) - (sh[j].y - sh[i].y) * (sh[k].x - sh[i].x) < 0; b.idx.push(v + i, v + (up ? j : k), v + (up ? k : j)); }
  }
  _build() {}      // (the racing circuit's own kinds of building)
  _paddock() {} _boards() {}
  _grid() {}      // the airfield has none painted: the cars of a race line up behind the line

  // a strip of paint through points on the ground
  _strip(p, w, c, up = 0.055) {
    for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w / 2, nz = (b[0] - a[0]) / l * w / 2; this._quad("paint", [a[0] - nx, a[2] + up, a[1] - nz, a[0] + nx, a[2] + up, a[1] + nz, b[0] + nx, b[2] + up, b[1] + nz, b[0] - nx, b[2] + up, b[1] - nz], c); }
  }
  _marks() {
    const S = this.S, L = this.lap, w = this.w, n = w.lapN; for (const m of S.marks) this._strip(m.p, m.w, WORN);
    for (const d of S.digits) { const k = "no" + d.n; this.mat[k] = new THREE.MeshStandardMaterial({ map: pic(128, 160, x => { x.clearRect(0, 0, 128, 160); x.fillStyle = "#b9b9b4"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "700 168px 'Barlow Condensed', 'Arial Narrow', sans-serif"; x.fillText(d.n, 64, 88, 122); }, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, roughness: 0.9 }); this.own.push(this.mat[k]);
      const q = d.p; this._quad(k, q.flatMap(c => [c[0], c[2] + 0.055, c[1]]), undefined, [0, 0, 1, 0, 1, 1, 0, 1]); }
    // the course's own white lines, left out where its other leg crosses
    const other = (x, z, i) => { for (let j = 0; j < n; j++) { const d = Math.abs((j - i + n * 1.5) % n - n / 2); if (d > 40 && Math.hypot(L.px[j] - x, L.pz[j] - z) < L.HW(j) + 0.6) return true; } return false; };
    for (const sd of [-1, 1]) { let was = null; for (let i = 0; i <= n; i++) { const k = i % n, o = sd * (L.HW(k) - 0.15), x = L.px[k] - L.tz[k] * o, z = L.pz[k] + L.tx[k] * o, q = other(x, z, k) ? null : [x, z, L.Y(k) + L.bank(k) * o]; if (q && was) this._strip([was, q], 0.15, LINE); was = q; } }
  }
  // a traffic cone, 75 cm
  _cone([x, z, y]) {
    this._box(x, z, 1, 0, 0.44, 0.44, y, y + 0.05, RUBBER); const N = 8, ring = (r, h, a) => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r], rows = [[0.16, 0.05, ORANGE], [0.11, 0.32, LINE], [0.075, 0.5, ORANGE], [0.03, 0.75]];
    for (let j = 0; j < 3; j++) for (let k = 0; k < N; k++) { const a = k / N * 6.2832, b = (k + 1) / N * 6.2832, [r0, h0, c] = rows[j], [r1, h1] = rows[j + 1]; this._quad("solid", [...ring(r0, h0, a), ...ring(r0, h0, b), ...ring(r1, h1, b), ...ring(r1, h1, a)], c); }
  }
  // A hangar or a shed: profiled steel (brick for the small ones), a shallow roof in as many ridges as its width asks for, sliding doors on the side that looks at the course
  _shed(b) {
    const f = this._frame(b.p), p = b.p, m = p.length, top = f.hi + b.h, hangar = b.k === "hangar", tower = b.k === "tower", hut = b.k === "hut", tint = [[0.4, 0.46, 0.43], [0.33, 0.4, 0.36], [0.52, 0.52, 0.49], [0.32, 0.38, 0.44]][Math.abs(p[0][0] * 7 | 0) & 3], C = tower ? [0.7, 0.7, 0.68] : hut ? [0.62, 0.6, 0.58] : tint, mat = hut ? "brick" : tower ? "solid" : "clad";
    let area = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m]; area += (a[0] * d[1] - d[0] * a[1]) / 2; } const square = Math.abs(area) > f.len * f.dep * 0.88 && !tower, n = Math.max(1, Math.round(f.len / 32)), rise = square ? Math.min(b.h * 0.28, Math.min(f.dep, f.len / n) * 0.12) : 0, eave = top - rise, base = f.lo - 0.6;
    for (let k = 0; k < m; k++) {
      const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l < 0.1) continue; const ux = (d[0] - a[0]) / l, uz = (d[1] - a[1]) / l, u = l / 6, v = (eave - base) / 6;
      this._quad(mat, [a[0], base, a[1], d[0], base, d[1], d[0], eave, d[1], a[0], eave, a[1]], C, [0, 0, u, 0, u, v, 0, v]);
      const ex = (a[0] + d[0]) / 2, ez = (a[1] + d[1]) / 2; let ox = uz, oz = -ux; if ((ex - f.cx) * ox + (ez - f.cz) * oz < 0) { ox = -ox; oz = -oz; } const road = ox * f.bx + oz * f.bz > 0.8 && l > f.len * 0.4, E = (s, o) => [a[0] + ux * s + ox * o, a[1] + uz * s + oz * o];
      if (road && hangar) { const s0 = l * 0.12, s1 = l * 0.88, g = (eave - f.hi) * 0.86, A = E(s0, 0.14), B = E(s1, 0.14), r = Math.max(1, Math.round((s1 - s0) / 24)); this._quad("leaves", [A[0], f.hi - 0.5, A[1], B[0], f.hi - 0.5, B[1], B[0], f.hi + g, B[1], A[0], f.hi + g, A[1]], tint, [0, 0, r, 0, r, 1, 0, 1]); continue; }
      if (l > 5 && !tower) { const c = Math.floor(l / (hut ? 3.4 : 6)); for (let j = 0; j < c; j++) { const s = (j + 0.5) * l / c, q = E(s, 0.03), door = road && j === c >> 1, W = door ? hut ? 1.1 : 3.4 : hut ? 1.3 : 2.4; this._box(q[0], q[1], ux, uz, W, 0.12, f.hi + (door ? 0 : 1), f.hi + (door ? Math.min(hut ? 2.1 : 3.6, b.h * 0.7) : Math.min(2.2, b.h * 0.75)), door ? [0.34, 0.37, 0.4] : [0.17, 0.22, 0.26]); } }
      if (tower) { for (const y of [1, 4.4]) for (let s = 1.5; s < l - 1; s += 2.4) { const q = E(s, 0.03); this._box(q[0], q[1], ux, uz, 1.6, 0.1, f.hi + y, f.hi + y + 1.4, [0.16, 0.21, 0.25]); } }
    }
    const roof = hut ? [0.42, 0.3, 0.25] : tint.map(v => v * 0.82), e = square ? 0.35 : 0;
    if (!square) { this._flat(p, eave, hut ? [0.36, 0.36, 0.37] : roof); if (tower) { const q = f.at(0, 0); this._box(...q, f.ax, f.az, 6.2, 6.2, top, top + 2.9, [0.14, 0.2, 0.25]); this._box(...q, f.ax, f.az, 6.9, 6.9, top + 2.9, top + 3.2, [0.9, 0.9, 0.88]); this._box(...q, f.ax, f.az, 6.5, 6.5, top, top + 0.8, [0.9, 0.9, 0.88]); this._box(...q, 1, 0, 0.12, 0.12, top + 3.2, top + 8, [0.7, 0.7, 0.7]); } return; }
    // its ridges run from the front to the back
    for (let k = 0; k < n; k++) { const u0 = f.l0 + f.len * k / n - (k ? 0 : e), u1 = f.l0 + f.len * (k + 1) / n + (k === n - 1 ? e : 0), um = (u0 + u1) / 2, P = (u, v, y) => { const q = f.at(u, v); return [q[0], y, q[1]]; }, W0 = f.w0 - e, W1 = f.w1 + e, l = f.dep / 6, s = (u1 - u0) / 12;
      this._quad(hut ? "solid" : "clad", [...P(u0, W0, eave), ...P(u0, W1, eave), ...P(um, W1, top), ...P(um, W0, top)], roof, [0, 0, l, 0, l, s, 0, s]); this._quad(hut ? "solid" : "clad", [...P(u1, W0, eave), ...P(u1, W1, eave), ...P(um, W1, top), ...P(um, W0, top)], roof.map(v => v * 1.08), [0, 0, l, 0, l, s, 0, s]);
      for (const v of [f.w0, f.w1]) this._tri("solid", [...P(u0, v, eave), ...P(u1, v, eave), ...P(um, v, top)], C.map(v => v * 0.86)); }
  }
  // A parked Boeing 747, white over grey and no airline's. Its outline on the map gives the spot, the heading and the size (70.9 m by 60.6 m)
  _jet(j) {
    const [x0, z0, y0] = j.p, [tx, tz] = j.to, rx = -tz, rz = tx, P = (f, o, h) => [x0 + tx * f + rx * o, y0 + h, z0 + tz * f + rz * o], H = LEN / 2, q = (mat, a, b, c, d, col, uv) => this._quad(mat, [...P(...a), ...P(...b), ...P(...c), ...P(...d)], col, uv);
    // the body: rings of points from nose to tail. [metres behind the nose, half its width, its bottom, its top]
    const R = [[0, 0.05, 4.6, 4.7], [0.8, 1.15, 3.5, 6.1], [2.2, 2.05, 2.75, 7.8], [4.2, 2.75, 2.3, 9.3], [7, 3.15, 2.1, 10], [10, 3.25, 2.05, 10.1], [19, 3.25, 2.05, 10.05], [25, 3.25, 2.05, 8.9], [30, 3.25, 2.05, 8.55], [46, 3.25, 2.05, 8.55], [52, 3.1, 2.55, 8.55], [59, 2.35, 4, 8.5], [65, 1.35, 5.6, 8.3], [69.4, 0.55, 6.9, 8], [70.6, 0.1, 7.4, 7.7]], N = 16;
    const ring = ([m, w, lo, hi], k) => { const a = k / N * 6.2832, c = Math.cos(a), s = Math.sin(a), mid = Math.min((lo + hi) / 2, 5.3 + m * 0.018); const o = s * w * (c > 0 && hi > 9 ? 1 - 0.32 * c * c : 1); return [H - m, o, c > 0 ? mid + (hi - mid) * c : mid + (mid - lo) * c]; };
    for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < N; k++) { const A = ring(R[i], k), B = ring(R[i + 1], k), C = ring(R[i + 1], k + 1), D = ring(R[i], k + 1), uv = v => [(H - v[0]) / LEN, Math.max(0, Math.min(1, (v[2] - 2) / 8.1))]; q("jet", A, B, C, D, undefined, [...uv(A), ...uv(B), ...uv(C), ...uv(D)]); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) q("solid", [H - 2.55 - k * 0.55, s * (0.35 + k * 0.66), 8.2 + k * -0.02], [H - 2.75 - k * 0.6, s * (0.95 + k * 0.5), 8.12], [H - 3.2 - k * 0.6, s * (0.85 + k * 0.46), 8.78], [H - 3.05 - k * 0.55, s * (0.33 + k * 0.6), 8.84], [0.07, 0.09, 0.11]);      // the flight deck's windows
    // a wing or tail: root and tip, each [front edge, back edge, out, height, thickness]
    const slab = (a, b, c = SKIN, under = BELLY) => { const T = ([f, r, o, h, t], u) => [[f, o, h], [f + (r - f) * 0.35, o, h + t * u], [r, o, h]]; for (const u of [0.6, -0.4]) { const A = T(a, u), B = T(b, u); for (let k = 0; k < 2; k++) q("solid", A[k], B[k], B[k + 1], A[k + 1], u > 0 ? c : under); } const tp = T(b, 0.6), bt = T(b, -0.4); q("solid", tp[0], tp[1], tp[2], bt[1], c); };
    for (const s of [-1, 1]) {
      slab([14, -3.4, s * 2.2, 3.5, 1.9], [6.4, -4.6, s * 12, 4.6, 1.15], [0.45, 0.47, 0.49]); slab([6.4, -4.6, s * 12, 4.6, 1.15], [-9.3, -13.4, s * 30.3, 7.1, 0.4], [0.45, 0.47, 0.49]);
      slab([-22.6, -32, s * 0.8, 7.6, 0.75], [-31.6, -34.9, s * 11, 8.9, 0.3]);      // the tailplane
      for (const [f, o, h] of [[8.5, 11.9, 2.35], [0.8, 20.8, 3.15]]) {      // an engine on its pylon
        const E = [[2.9, 1.18], [2.5, 1.36], [0.4, 1.36], [-1.5, 1.05], [-1.55, 0.72], [-3, 0.36]], M = 14, at = (i, k) => { const a = k / M * 6.2832; return [f + E[i][0], s * o + Math.cos(a) * E[i][1], h + Math.sin(a) * E[i][1]]; };
        for (let i = 0; i + 1 < E.length; i++) for (let k = 0; k < M; k++) q("solid", at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), i > 2 ? [0.4, 0.41, 0.43] : i ? SKIN : [0.7, 0.72, 0.74]);
        for (let k = 0; k < M; k++) { const a = k / M * 6.2832, b = (k + 1) / M * 6.2832, v = (r, g) => [f + 2.1, s * o + Math.cos(g) * r, h + Math.sin(g) * r]; q("solid", v(1.2, a), v(1.2, b), v(0.3, b), v(0.3, a), k % 2 ? [0.09, 0.09, 0.1] : [0.17, 0.18, 0.2]); q("solid", v(0.3, a), v(0.3, b), [f + 2.5, s * o, h], [f + 2.5, s * o, h], [0.35, 0.36, 0.38]); q("solid", at(0, k), at(0, k + 1), v(1.2, b), v(1.2, a), [0.3, 0.31, 0.33]); }
        const w = h + 1.25, e = (f - 2) * 1; slab([f + 1.4, e - 3.4, s * o, w, 0.01], [f - 1, e - 4.6, s * o, w + 1.6, 0.01]); q("solid", [f + 1.5, s * o - 0.18, w], [e - 3.4, s * o - 0.18, w], [e - 3.6, s * o - 0.18, w + 1.5], [f - 1.6, s * o - 0.18, w + 1.2], SKIN); q("solid", [f + 1.5, s * o + 0.18, w], [e - 3.4, s * o + 0.18, w], [e - 3.6, s * o + 0.18, w + 1.5], [f - 1.6, s * o + 0.18, w + 1.2], SKIN);
      }
    }
    for (const s of [-1, 1]) { const w = s * 0.28; q("solid", [-18.6, w, 8.4], [-32.8, w, 8.1], [-35.1, s * 0.1, 19.3], [-30.6, s * 0.1, 19.3], SKIN); q("solid", [-13.5, 0, 8.5], [-18.6, w, 8.4], [-20.4, w, 10.2], [-20.4, w, 10.2], SKIN); }      // the fin
    // wheels: two at the nose, four trucks of four
    const wheel = (f, o, r) => { const M = 12; for (let k = 0; k < M; k++) { const a = k / M * 6.2832, b = (k + 1) / M * 6.2832, v = (g, w) => [f + Math.cos(g) * r, o + w, r + Math.sin(g) * r]; q("solid", v(a, -0.22), v(b, -0.22), v(b, 0.22), v(a, 0.22), RUBBER); for (const w of [-0.22, 0.22]) q("solid", v(a, w), v(b, w), [f, o + w, r], [f, o + w, r], k % 3 ? RUBBER : [0.3, 0.31, 0.33]); } };
    const leg = (f, o, r, h) => { for (const [a, b] of [[-r, -r], [-r, r], [r, r], [r, -r]].map((c, k, l) => [c, l[(k + 1) % 4]])) q("solid", [f + a[0], o + a[1], 0.5], [f + b[0], o + b[1], 0.5], [f + b[0], o + b[1], h], [f + a[0], o + a[1], h], [0.66, 0.68, 0.7]); };
    for (const s of [-0.42, 0.42]) wheel(27.3, s, 0.6); leg(27.3, 0, 0.13, 2.6);
    for (const [f, o] of [[-1, 5.5], [-1, -5.5], [-4.4, 1.9], [-4.4, -1.9]]) { for (const a of [-0.74, 0.74]) for (const b of [-0.55, 0.55]) wheel(f + a, o + b, 0.62); leg(f, o, 0.19, Math.abs(o) > 3 ? 3.9 : 2.5); }
  }
}
