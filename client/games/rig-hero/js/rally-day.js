// A rally stage dressed for the event (Ouninpohja, trail k50): raceday.js puts out what any closed road has (crowds, marshals,
// car parks, toilets); this is what makes it a rally. Control boards the way a stage has them (time control, start, the
// yellow warning and the red board at the flying finish, the stop control after it), tape instead of steel fences, arrow
// boards and tape round the bends that are easy to miss, distance boards after the big jump, and Finnish farmhouses at the
// mapped buildings. The boards' positions are a rule (js here); the buildings and the road are the map's.
import * as THREE from "../vendor/three.module.min.js";
import { RaceDay, Buf } from "./raceday.js";
import { bendsOf, crestsOf, JUMP } from "./pace-notes.js";
import { fillLabel, BOARDS } from "./rally-boards.js";

const TIGHT = 1 / 42;               // bends tighter than this get an arrow board and tape round the outside
const CELL = 1 / BOARDS.length;

export class RallyDay extends RaceDay {
  _dress() {
    const w = this.world, P = this.P, c = document.createElement("canvas"); c.width = 256 * BOARDS.length; c.height = 256; const x = c.getContext("2d"); BOARDS.forEach((k, i) => { x.save(); x.translate(i * 256, 0); fillLabel(x, k); x.restore(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.texs.push(t);
    this.mats.board = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0, alphaTest: 0.5 });
    const site = (s, build) => { const o = w.pathAt(Math.max(1, Math.min(w.length - 2, s)), {}); this.sites.push({ x: o.x, z: o.z, r: 30, build: () => { const B = new Buf(), S = new Buf(); build(B, S); this._add(S.mesh(this.mats.solid)); this._add(B.mesh(this.mats.board)); } }); };
    const pair = (s, kind) => site(s, (B, S) => { for (const sd of [-1, 1]) this._board(B, S, s, sd * (this.hw + 1.7), kind); });
    pair(this.start - 42, "control"); pair(this.start - 14, "go");
    pair(this.finish - 100, "warn"); pair(this.finish, "flag"); pair(this.finish + 110, "stopAhead"); pair(Math.min(w.length - 14, this.finish + 205), "stop");
    this._arch(this.start + 3, "OUNINPOHJA", "SPECIAL STAGE  ·  " + ((this.finish - this.start) / 1000).toFixed(1) + " KM", "#12357a", false);
    // the bends that are easy to miss: an arrow 45 m before, and tape on posts round the outside
    const K = bendsOf(w), st = w.meta.pathStep; let last = -200;
    for (let i = Math.ceil((this.start + 60) / st); i < (this.finish - 60) / st; i++) if (Math.abs(K[i]) > TIGHT) {
      let j = i, turn = 0; const sg = Math.sign(K[i]); while (Math.abs(K[j]) > TIGHT * 0.6 && Math.sign(K[j]) === sg) { turn += Math.abs(K[j]) * st; j++; }
      if (turn > 0.55 && i * st - last > 70) { const s0 = i * st, s1 = j * st; last = s1; site(s0 - 45, (B, S) => this._board(B, S, s0 - 45, this.hw + 1.7, turn > 1.9 ? sg > 0 ? "hairR" : "hairL" : sg > 0 ? "right" : "left")); site((s0 + s1) / 2, (B, S) => this._tape(S, s0 - 6, s1 + 6, -sg * (this.hw + 2.4))); }
      i = j;
    }
    // the big jump: boards that say how far from its lip they stand, so a landing can be read off
    const y = (this.D.crowds || []).find(q => /yellow/i.test(q.name));
    if (y) { const lip = crestsOf(w).filter(q => q.s > y.s0 && q.s < y.s1).sort((a, b) => b.k - a.k)[0];
      if (lip && lip.k > JUMP * 0.7) for (const d of [20, 30, 40, 50, 60]) site(lip.s + d, (B, S) => this._board(B, S, lip.s + d, this.hw + 1.7, "d" + d)); }
  }
  // a square board on two legs, facing the cars as they come
  _board(B, S, s, d, kind) {
    const q = this._at(s, d), W = 0.92, bx = -q.hz, bz = q.hx, y = q.y + 0.95, i = BOARDS.indexOf(kind), u0 = i * CELL, u1 = u0 + CELL, P = (a, h, f) => [q.x + bx * a - q.hx * f, y + h, q.z + bz * a - q.hz * f];
    B.quad(P(-W / 2, 0, 0.03), P(W / 2, 0, 0.03), P(W / 2, W, 0.03), P(-W / 2, W, 0.03), [1, 1, 1], [u0, 0, u1, 0, u1, 1, u0, 1]);
    S.box(q.x, y - 0.01, q.z, bx, bz, W + 0.03, 0.04, W + 0.02, [0.36, 0.37, 0.38]);
    for (const e of [-0.36, 0.36]) S.box(q.x + bx * e + q.hx * 0.04, q.y - 0.25, q.z + bz * e + q.hz * 0.04, bx, bz, 0.05, 0.05, 1.5, [0.5, 0.36, 0.2]);
  }
  // red and white tape between wooden stakes (the spectator areas have their own)
  _tape(S, s0, s1, d) {
    let was = null; const red = [0.78, 0.05, 0.05], white = [0.92, 0.92, 0.9];
    for (let s = Math.max(2, s0); s < Math.min(this.world.length - 2, s1); s += 3) {
      const q = this._at(s, d), ok = !(this.D.crowds || []).some(c => s > c.s0 && s < c.s1) && this._clear(q.x, q.z, 1.2) && Math.abs(q.y - this._roadY(s)) < 2; if (!ok) { was = null; continue; }
      S.box(q.x, q.y - 0.3, q.z, q.hx, q.hz, 0.05, 0.05, 1.35, [0.62, 0.47, 0.28]);
      if (was) for (let k = 0; k < 8; k++) { const f = u => [was.x + (q.x - was.x) * u, was.y + (q.y - was.y) * u + 0.9 - 0.14 * Math.sin(Math.PI * u), was.z + (q.z - was.z) * u], a = f(k / 8), b = f((k + 1) / 8); S.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + 0.075, b[2]], [a[0], a[1] + 0.075, a[2]], k % 2 ? red : white); }
      was = { x: q.x, y: q.y, z: q.z };
    }
  }
  // the starter and the start clock beside the line; no paint on a gravel road
  _startLine() {
    const B = new Buf(), s = this.start, a = this._at(s + 1.5, this.hw + 1.4), t = this._at(s - 6, -(this.hw + 3.6)); this._people([[a.x, a.y, a.z, 14, 1.02]]);
    const c = this._at(s + 7, -(this.hw + 1.6)); B.box(c.x, c.y - 0.2, c.z, -c.hz, c.hx, 0.09, 0.09, 1.7, [0.2, 0.2, 0.22]); B.box(c.x, c.y + 1.45, c.z, -c.hz, c.hx, 0.9, 0.22, 0.5, [0.05, 0.05, 0.06]);
    if (this._clear(t.x, t.z, 1)) this._crew(B, t);
    this._add(B.mesh(this.mats.solid));
  }
  // the flying finish has no arch: a marshal with the chequered flag, and the timing crew's tent by the stop control
  _finishLine() {
    const B = new Buf(), s = this.finish, f = this._at(s - 2, -(this.hw + 1.4)), e = this._at(Math.min(this.world.length - 10, s + 212), this.hw + 3.6); this._people([[f.x, f.y, f.z, 15, 1.02]]);
    if (this._clear(e.x, e.z, 1)) this._crew(B, e); this._add(B.mesh(this.mats.solid));
  }
  _crew(B, t) { const y = this._canopy(B, t.x, t.z, t.hx, t.hz, 3, 3, [0.93, 0.93, 0.9]); B.box(t.x, y, t.z, t.hx, t.hz, 1.8, 0.7, 0.75, [0.3, 0.3, 0.32]); this._people([[t.x + t.hx * 0.6 - t.hz * 0.9, y, t.z + t.hz * 0.6 + t.hx * 0.9, 13, 1], [t.x - t.hx * 0.7 - t.hz * 0.8, y, t.z - t.hz * 0.7 + t.hx * 0.8, 0, 0.98]]); }

  // A Finnish farm building on the map's own outline: weatherboard in red ochre, white or yellow with white corners and
  // window frames, a dark pitched roof and a chimney on the ones big enough to live in; small ones are grey sheds.
  _house(it, cx, cz) {
    const w = this.world, B = new Buf(), p = it.p, m = p.length, R = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233)) % 1;
    let y0 = Infinity, yT = -Infinity; for (const q of p) { const y = w.height(q[0], q[1]); y0 = Math.min(y0, y); yT = Math.max(yT, y); }
    let ax = 1, az = 0, best = 0; for (let k = 0; k < m; k++) { const a = p[k], d = p[(k + 1) % m], l = Math.hypot(d[0] - a[0], d[1] - a[1]); if (l > best) { best = l; ax = (d[0] - a[0]) / l; az = (d[1] - a[1]) / l; } }
    const bx = -az, bz = ax; let l0 = Infinity, l1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const q of p) { const u = (q[0] - cx) * ax + (q[1] - cz) * az, v = (q[0] - cx) * bx + (q[1] - cz) * bz; l0 = Math.min(l0, u); l1 = Math.max(l1, u); w0 = Math.min(w0, v); w1 = Math.max(w1, v); }
    const area = (l1 - l0) * (w1 - w0), home = area > 60 && area < 420, barn = area >= 420, at = (u, v) => [cx + ax * u + bx * v, cz + az * u + bz * v];
    const paint = it.c === "yellow" ? [0.86, 0.6, 0.13] : barn ? [0.42, 0.09, 0.06] : home ? R < 0.5 ? [0.45, 0.09, 0.06] : R < 0.72 ? [0.8, 0.79, 0.74] : R < 0.88 ? [0.78, 0.62, 0.28] : [0.5, 0.56, 0.52] : R < 0.6 ? [0.4, 0.1, 0.07] : [0.4, 0.38, 0.35];
    const roof = R < 0.45 ? [0.13, 0.13, 0.14] : R < 0.75 ? [0.3, 0.1, 0.08] : [0.32, 0.33, 0.35], white = [0.86, 0.86, 0.82], floor = yT + 0.35, eave = floor + (home || it.c ? 3.1 : barn ? 4 : 2.2), wm = (w0 + w1) / 2, ridge = eave + Math.min(3.6, (w1 - w0) * 0.36), G = (a, d, lo, hi, c) => B.quad([a[0], lo, a[1]], [d[0], lo, d[1]], [d[0], hi, d[1]], [a[0], hi, a[1]], c), dim = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
    const c4 = [at(l0, w0), at(l1, w0), at(l1, w1), at(l0, w1)];
    for (let k = 0; k < 4; k++) { const a = c4[k], d = c4[(k + 1) % 4]; G(a, d, y0 - 1.5, floor, [0.46, 0.45, 0.43]); G(a, d, floor, eave, k % 2 ? paint : dim(paint, 0.9)); }
    for (const e of [l0, l1]) { const a = at(e, w0), d = at(e, w1), t = at(e, wm); B.tri([a[0], eave, a[1]], [d[0], eave, d[1]], [t[0], ridge, t[1]], paint); }
    const trim = home || barn || it.c;
    if (trim) for (const [u, v] of [[l0, w0], [l1, w0], [l1, w1], [l0, w1]]) { const q = at(u, v); B.box(q[0], floor, q[1], ax, az, 0.24, 0.24, eave - floor, white); }
    // windows down the long walls and one in each gable, a door on the side toward the road
    const near = o => { w.nearestOnPath(...at((l0 + l1) / 2, o)); return w.nd; }, front = near(w0) < near(w1) ? -1 : 1;
    const hole = (u0, u1, v0, v1, lo, hi, c, out) => { const a = at(u0 + out[0], v0 + out[1]), d = at(u1 + out[0], v1 + out[1]); G(a, d, lo, hi, c); };
    if (home || it.c) for (const sg of [-1, 1]) {
      const v = sg < 0 ? w0 : w1, n = Math.max(2, Math.round((l1 - l0) / 2.9)), door = sg === front ? Math.floor(n / 2) : -1;
      for (let j = 0; j < n; j++) { const u = l0 + (j + 0.5) * (l1 - l0) / n, k = j === door; hole(u - 0.62, u + 0.62, v, v, floor + (k ? 0 : 0.85), floor + 2.35, white, [0, sg * 0.05]); hole(u - 0.48, u + 0.48, v, v, floor + (k ? 0.1 : 0.98), floor + 2.22, k ? [0.22, 0.13, 0.08] : [0.07, 0.09, 0.12], [0, sg * 0.08]); }
      const e = sg < 0 ? l0 : l1; hole(e, e, wm - 0.55, wm + 0.55, eave + 0.05, eave + 1.05, white, [sg * 0.05, 0]); hole(e, e, wm - 0.42, wm + 0.42, eave + 0.16, eave + 0.94, [0.07, 0.09, 0.12], [sg * 0.08, 0]);
    } else if (barn) { const v = front < 0 ? w0 : w1, u = (l0 + l1) / 2; hole(u - 2.1, u + 2.1, v, v, floor - 0.2, floor + 3.2, white, [0, front * 0.05]); hole(u - 1.95, u + 1.95, v, v, floor - 0.2, floor + 3.05, dim(paint, 0.75), [0, front * 0.08]); }
    for (const sg of [-1, 1]) { const we = sg < 0 ? w0 - 0.5 : w1 + 0.5, a = at(l0 - 0.45, we), d = at(l1 + 0.45, we), c = at(l1 + 0.45, wm), e = at(l0 - 0.45, wm); B.quad([a[0], eave - 0.28, a[1]], [d[0], eave - 0.28, d[1]], [c[0], ridge + 0.06, c[1]], [e[0], ridge + 0.06, e[1]], sg < 0 ? roof : dim(roof, 0.82)); if (trim) for (const [s, t] of [[a, e], [d, c]]) B.quad([s[0], eave - 0.5, s[1]], [t[0], ridge - 0.16, t[1]], [t[0], ridge + 0.08, t[1]], [s[0], eave - 0.26, s[1]], white); }
    if (home || it.c) { const q = at(l0 + (l1 - l0) * 0.4, wm); B.box(q[0], ridge - 0.7, q[1], ax, az, 0.7, 0.6, 1.6, [0.5, 0.22, 0.16]); }
    this._add(B.mesh(this.mats.solid));
  }
}
