import { POCKET } from "./quality.js";
import { madeLook, MADE, GROUND } from "./made-high.js";
import { container, scatter } from "./yard-high.js";
import { Fans } from "./people-high.js";
import { scuff } from "./signs.js";
// The freestyle arena (trail k4): a stadium floor with ramps, rows of cars to crush, a container deck, a bus jump and
// a steep-faced mound for backflips, inside a wall with full stands. The ground tiles are a level dirt floor
// (tools/rig-hero/arena.py); every shape on it is made here and given to the physics through `world.props`, so what the
// tyres feel and what is drawn come from the same numbers.
// Freestyle: Start gives 90 seconds. Air time, flips, rolls, spins, wheelies, nose wheelies, donuts, driving on two
// wheels and crushed cars score; tricks that follow each other within five seconds build a multiplier. The best
// score per rig is kept in the save (`save.freestyle`). With the clock stopped the arena is free driving and tricks
// are still called out.
import * as THREE from "../vendor/three.module.min.js";
import { ROCK, ASPHALT } from "./surfaces.js";
import { CrowdSound, bakeCrowd } from "./crowd-sound.js";

const RUN = 90;                           // a freestyle run, seconds
const WALL_SLOPE = 1.9, WALL_TOP = 10;    // the bank at the floor's edge: rise per metre out, and where it stops, m
const CHAIN = 5;                          // seconds a trick keeps the multiplier alive
const AIR_PITCH = 4.2, AIR_ROLL = 3, AIR_MAX = 4.6, AIR_DAMP = 2.4;      // in the air: what the pedals and the wheel can turn the rig by (rad/s²), the most they spin it up to (rad/s), and how it settles with hands off (1/s)
const TAU = Math.PI * 2;
const KEY = (cx, cz) => (cx + 512) * 4096 + (cz + 512);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
// piecewise straight line through knots [[t, y], ...]; nothing outside them
function interp(K, t) {
  const n = K.length; if (t <= K[0][0] || t >= K[n - 1][0]) return 0;
  for (let i = 1; i < n; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1); }
  return 0;
}
const CAR_P = [[-0.97, 0], [-0.74, 1], [0.74, 1], [0.97, 0]];                                                               // across a car: its sides
const CAR_Q = [[-2.25, 0], [-2.1, 0.74], [-0.95, 0.8], [-0.55, 1.38], [0.75, 1.38], [1.2, 0.82], [2.1, 0.76], [2.25, 0]];   // along it: bonnet, roof, boot (m)
const BUS_P = [[-1.3, 0], [-1.15, 1], [1.15, 1], [1.3, 0]];
const BUS_Q = [[-5.6, 0], [-5.45, 2.9], [5.45, 2.9], [5.6, 0]];
const PAINT = [0xb3261e, 0x2b59c3, 0xe8e4d8, 0x2f8f4e, 0xe0a33a, 0x6d6f73, 0x7a3fa0, 0x2a6f7d, 0xd8642a, 0x3aa6b9];

// Rigs with a second steering axle get a key for it beside the gear keys (Grave Digger). On by default.
export function rearSteerKey(game) {
  const acts = game.hud.acts, b = el("button", "key"); b.type = "button"; b.innerHTML = "<span></span><kbd>Q</kbd>"; b.title = "Rear steering: the rear wheels turn against the fronts at low speed, for tight turns and donuts";
  const sync = () => { b.firstChild.textContent = "Rear steer " + (game.veh.rearOn ? "on" : "off"); b.setAttribute("aria-pressed", game.veh.rearOn ? "true" : "false"); };
  game.toggleRearSteer = () => { game.veh.rearOn = !game.veh.rearOn; sync(); game.sound.click && game.sound.click(); game.hud.say(game.veh.rearOn ? "Rear steering on: the rear wheels turn against the fronts below about 20 mph." : "Rear steering off: the rear wheels stay straight.", 3.5); };
  b.onclick = () => game.toggleRearSteer(); sync(); acts.insertBefore(b, acts.firstChild); game.hud.act.rearSteer = b;
}

export class Arena {
  constructor(game) {
    this.g = game; this.w = game.world;
    const A = this._size(); this.a = A.floor[0]; this.b = A.floor[1]; this.r = A.floor[2]; this.y0 = A.y;
    this.props = []; this.cars = []; this.grid = new Map();
    this.state = "free"; this.t = RUN; this.score = 0; this.mult = 1; this.chain = 0; this.list = []; this.crushed = 0;
    this.air = null; this.land = null; this.wheelie = null; this.nose = null; this.donut = null; this.bike = null; this.outT = 0; this.downT = 0;
    this._f = [0, 0, -1]; this._u = [0, 1, 0]; this._r = [1, 0, 0]; this._have = false;
    this._layout();
    try { this.crowdLoops = bakeCrowd(); } catch (e) { this.crowdLoops = null; }      // the crowd's voices, made now so the first touch of the gas does not stutter
    this.w.props = this;
    this._build();
  }

  // What the derby (js/derby.js, the same stands round a smaller pit) has its own of.
  _size() { return this.w.meta.arena; }
  get show() { return { name: "FREESTYLE", led: "FREESTYLE", bank: 1.3, rise: WALL_SLOPE }; }

  // ------------------------------------------------------------ what stands on the floor
  // How far a point is outside the floor's edge (negative inside).
  out(x, z) {
    const qx = Math.abs(x) - (this.a - this.r), qz = Math.abs(z) - (this.b - this.r);
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - this.r;
  }
  _add(p) {
    p.c = Math.cos(p.rot || 0); p.s = Math.sin(p.rot || 0); p.k = 1;
    if (p.P) { p.u0 = p.P[0][0]; p.u1 = p.P[p.P.length - 1][0]; p.v0 = p.Q[0][0]; p.v1 = p.Q[p.Q.length - 1][0]; p.R = Math.hypot(Math.max(-p.u0, p.u1), Math.max(-p.v0, p.v1)); }
    this.props.push(p);
    for (let cz = Math.floor((p.z - p.R) / 4); cz <= Math.floor((p.z + p.R) / 4); cz++) for (let cx = Math.floor((p.x - p.R) / 4); cx <= Math.floor((p.x + p.R) / 4); cx++) {
      const k = KEY(cx, cz); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(p);
    }
    return p;
  }
  // a dirt ramp: foot at (x, z), climbing along `rot` to `h` over `len`, with a short steep back
  _ramp(x, z, rot, len, h, wide, name) {
    return this._add({ kind: "dirt", name, x, z, rot, surf: -1, P: [[0, 0], [len * 0.3, h * 0.2], [len * 0.65, h * 0.58], [len, h], [len + 0.5, h * 0.94], [len + 1.4, 0]], Q: [[-wide / 2 - 1.1, 0], [-wide / 2, 1], [wide / 2, 1], [wide / 2 + 1.1, 0]] });
  }
  _car(x, z, rot, paint) { const p = this._add({ kind: "car", x, z, rot, surf: ROCK, P: CAR_P, Q: CAR_Q, min: 0.45, paint, worth: 150 }); this.cars.push(p); return p; }
  _bus(x, z, rot) { const p = this._add({ kind: "bus", x, z, rot, surf: ROCK, P: BUS_P, Q: BUS_Q, min: 0.62, worth: 400 }); this.cars.push(p); return p; }
  _layout() {
    let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, paint = () => PAINT[(R() * PAINT.length) | 0];
    // the backflip mound in the middle: a face that curls up to 60 degrees at each end and a flat top between them
    { const Rr = 6.5, P = [], top = 3;
      for (let k = 0; k <= 10; k++) { const th = k / 10 * Math.PI / 3; P.push([-(top + Rr * Math.sin(Math.PI / 3)) + Rr * Math.sin(th), Rr * (1 - Math.cos(th))]); }
      for (let k = 10; k >= 0; k--) P.push([-P[k][0], P[k][1]]);
      P[0][1] = 0; P[P.length - 1][1] = 0;
      this._add({ kind: "dirt", name: "The Wall", x: 0, z: 0, rot: 0, surf: -1, P, Q: [[-8.4, 0], [-7, 1], [7, 1], [8.4, 0]] }); }
    // a row of cars between two ramps: up one, over the roofs (or through them), down the other
    const row = (x, z, n, len, h) => {
      const span = n * 1.98, x0 = x - span / 2;
      this._ramp(x0 - 0.5 - len - 1.4, z, 0, len, h, 5.4, "car jump"); this._ramp(x0 + span + 0.5 + len + 1.4, z, Math.PI, len, h, 5.4, "car jump");
      for (let i = 0; i < n; i++) this._car(x0 + 0.99 + i * 1.98, z + (R() - 0.5) * 0.3, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.06, paint());
    };
    row(-30, -23, 6, 5.5, 1.6); row(29, 23, 8, 6, 1.9);
    // the container deck: a long ramp up to the roofs of three steel boxes, 2.6 m up, and a steep landing off the far end
    { const x = -44, z = 23;
      this._ramp(x, z, 0, 9, 2.6, 6.6, "container deck");
      this.deck = this._add({ kind: "box", x: x + 9 + 1.2 + 6.1, z, rot: 0, surf: ROCK, P: [[-6.1, 0], [-6.02, 2.6], [6.02, 2.6], [6.1, 0]], Q: [[-3.72, 0], [-3.64, 1], [3.64, 1], [3.72, 0]] });
      this._ramp(x + 9 + 1.2 + 12.2 + 1.2 + 5.5 + 1.4, z, Math.PI, 5.5, 2.5, 6.6, "container deck"); }
    // two buses side by side with a tall ramp each side
    { const x = 30, z = -23;
      this._ramp(x - 3.1 - 7 - 1.4, z, 0, 7, 2.5, 6, "bus jump"); this._ramp(x + 3.1 + 7 + 1.4, z, Math.PI, 7, 2.5, 6, "bus jump");
      this._bus(x - 1.38, z, 0); this._bus(x + 1.38, z, Math.PI); }
    // dirt piled in the corners, up against the wall
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._add({ kind: "mound", name: "corner", x: sx * 50, z: sz * 29, R: 7.5, H: 1.9, surf: -1 });
    // a few wrecks on their own
    this._car(-7, -31, 0.35, paint()); this._car(-3.6, -31.6, 0.2, paint()); this._car(9, 32, 1.3, paint()); this._car(52, 2, 0.1, paint());
  }
  _h(p, x, z) {
    const dx = x - p.x, dz = z - p.z;
    if (!p.P) { const q = 1 - Math.hypot(dx, dz) / p.R; return q <= 0 ? 0 : p.H * q * q * (3 - 2 * q); }
    const u = dx * p.c + dz * p.s; if (u <= p.u0 || u >= p.u1) return 0;
    const v = -dx * p.s + dz * p.c; if (v <= p.v0 || v >= p.v1) return 0;
    return interp(p.P, u) * interp(p.Q, v) * p.k;
  }
  // The tallest thing at a point, and which it is (this.top).
  add(x, z) {
    let h = 0; this.top = null;
    if (Math.abs(x) > this.a - 12 || Math.abs(z) > this.b - 12) { const d = this.out(x, z); if (d > 0) h = Math.min(WALL_TOP, d * WALL_SLOPE); }
    const l = this.grid.get(KEY(Math.floor(x / 4), Math.floor(z / 4)));
    if (l) for (let i = 0; i < l.length; i++) { const q = this._h(l[i], x, z); if (q > h) { h = q; this.top = l[i]; } }
    return h;
  }
  // What a tyre is on: steel grips like rock, the wall is concrete, dirt is whatever the floor is (-1).
  surf(x, z) { const h = this.add(x, z); return h < 0.03 ? -1 : this.top ? this.top.surf : ASPHALT; }

  // ------------------------------------------------------------ what is drawn
  // The night show under floodlights, or a day: at the start, and when another time of day is picked.
  hour(night) { this.night = night; for (const f of this._hours) f(night); }
  _build() {
    const SHOW = this.show, BANK = SHOW.bank;      // BANK: how much of the bank at the edge is drawn before the stands start, m
    const g = this.group = new THREE.Group(); this.g.scene.add(g); this.mats = []; this.texs = [];
    let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tex = (w, h, draw, rep) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; this.texs.push(t); return t; };
    const mat = (p, T = THREE.MeshStandardMaterial) => { const m = new T(T === THREE.MeshStandardMaterial ? Object.assign({ roughness: 0.9, metalness: 0 }, p) : p); this.mats.push(m); return m; };
    const y0 = this.y0, Q = this.g.settings.quality, low = Q === "low", night = !!this.g.stadiumNight, H = this._hours = [];      // H: what its lamps do when the time of day changes (hour)
    const lit = (m, n, d) => (H.push(on => { m.emissiveIntensity = on ? n : d; }), m);
    const geoOf = (P, C, U, I) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); if (C) o.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); if (U) o.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); if (I) o.setIndex(I); o.computeVertexNormals(); return o; };

    // --- the floor: damp patches, ruts and tyre marks laid over the ground, which keeps its own fresh tracks underneath
    const dry = this.w.meta.clay;      // (the derby's: dust in place of the damp, and paler marks)
    { const t = tex(2048, 1320, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        for (let i = 0; i < 90; i++) { const cx = R() * w, cy = R() * h, r = 40 + R() * 170, gr = x.createRadialGradient(cx, cy, 0, cx, cy, r), dark = R() < 0.62; gr.addColorStop(0, dark ? dry ? "rgba(120,82,50,.16)" : "rgba(26,15,8,.34)" : dry ? "rgba(214,176,132,.24)" : "rgba(170,128,88,.2)"); gr.addColorStop(1, dark ? dry ? "rgba(120,82,50,0)" : "rgba(26,15,8,0)" : dry ? "rgba(214,176,132,0)" : "rgba(170,128,88,0)"); x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
        // tyre tracks: pairs of wide lugged lines that sweep round the floor and over the jumps
        const track = (pts, a) => { for (const off of [-22, 22]) { x.save(); x.strokeStyle = (dry ? "rgba(92,60,36," : "rgba(22,12,6,") + a + ")"; x.lineWidth = 17; x.setLineDash([7, 5]); x.lineCap = "butt"; x.beginPath(); pts.forEach((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], pr = pts[Math.max(0, i - 1)], dx = q[0] - pr[0], dy = q[1] - pr[1], l = Math.hypot(dx, dy) || 1, px = p[0] - dy / l * off, py = p[1] + dx / l * off; if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); x.restore(); } };
        for (let k = 0; k < 26; k++) { const pts = []; let px = R() * w, py = R() * h, a = R() * TAU, turn = (R() - 0.5) * 0.09; for (let i = 0; i < 70; i++) { pts.push([px, py]); a += turn; if (R() < 0.06) turn = (R() - 0.5) * 0.11; px += Math.cos(a) * 26; py += Math.sin(a) * 26; } track(pts, 0.1 + R() * 0.2); }
        // donuts
        for (let k = 0; k < 9; k++) { const cx = 200 + R() * (w - 400), cy = 160 + R() * (h - 320), r = 50 + R() * 50, pts = []; for (let i = 0; i <= 44; i++) pts.push([cx + Math.cos(i / 44 * TAU * 1.6) * r * (1 + i * 0.004), cy + Math.sin(i / 44 * TAU * 1.6) * r * (1 + i * 0.004)]); track(pts, 0.22); }
        for (let i = 0; i < 5000; i++) { x.fillStyle = R() < 0.5 ? dry ? "rgba(90,60,38,.14)" : "rgba(20,11,6,.16)" : "rgba(190,150,110,.12)"; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
      }, false);
      const s = new THREE.Shape(), a = this.a + 0.5, b = this.b + 0.5, r = this.r + 0.5; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
      const geo = new THREE.ShapeGeometry(s, 10), p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + a) / (2 * a), (p.getY(i) + b) / (2 * b));
      geo.rotateX(Math.PI / 2); geo.scale(1, -1, 1);
      const m = new THREE.Mesh(geo, mat({ map: t, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.position.y = y0 + 0.025; m.receiveShadow = true; m.renderOrder = 1; g.add(m); }

    // --- dirt: the ramps and mounds, from the same heights the physics reads. Packed and rutted where the tyres run,
    // darker where it meets the floor.
    const dirtT = tex(512, 512, (x, w, h) => {
      x.fillStyle = "#7a5334"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = R(); x.fillStyle = v < 0.5 ? "rgba(40,24,12,.3)" : "rgba(176,132,92,.26)"; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
      for (let i = 0; i < 46; i++) { x.strokeStyle = "rgba(34,20,10," + (0.14 + R() * 0.2) + ")"; x.lineWidth = 5 + R() * 16; x.lineCap = "round"; x.beginPath(); const xx = R() * w; x.moveTo(xx, 0); x.bezierCurveTo(xx + (R() - 0.5) * 30, h * 0.3, xx + (R() - 0.5) * 30, h * 0.7, xx, h); x.stroke(); }
      x.setLineDash([]); for (let i = 0; i < 60; i++) { x.fillStyle = "rgba(30,18,9,.22)"; x.beginPath(); x.ellipse(R() * w, R() * h, 4 + R() * 12, 3 + R() * 7, R() * 3, 0, TAU); x.fill(); }
    });
    const high = Q === "high", clay = this.w.meta.clay ? [0.3, 0.17, 0.09] : [0.15, 0.085, 0.045], real = (m, o) => high ? madeLook(m, o) : m;      // on High the real stuff is laid over each (js/made-high.js)
    const dirt = mat({ map: dirtT, vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    if (high) { dirt.map = null; dirt.color.set(dry ? 0xa97a54 : 0x8d6444); madeLook(dirt, { layer: GROUND.dirt, view: this.g.view, wide: 1.25, much: 1, bump: 0.09, floor: 1 }); }
    const pos = [], col = [], uv = [], idx = [];
    const sheet = (us, vs, at, top) => {
      const b = pos.length / 3, nu = us.length, nv = vs.length;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at(us[i], vs[j]), k = 0.5 + 0.5 * Math.min(1, q[1] / Math.max(0.6, top * 0.55)) + (R() - 0.5) * 0.06; pos.push(q[0], y0 + q[1] + 0.02, q[2]); col.push(k, k * 0.97, k * 0.94); uv.push(vs[j] / 6, us[i] / 6); }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = b + j * nu + i, c = a + nu; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    };
    const dense = (K, step) => { const o = []; for (let i = 0; i < K.length; i++) { if (i) { const d = K[i][0] - K[i - 1][0], n = Math.ceil(d / step); for (let k = 1; k < n; k++) o.push(K[i - 1][0] + d * k / n); } o.push(K[i][0]); } return o; };
    for (const p of this.props) {
      // a little unevenness so no edge is ruler straight; the physics keeps the clean shape
      const lump = (u, v) => 1 + 0.05 * Math.sin(u * 1.7 + p.x) * Math.sin(v * 2.3 + p.z);
      if (p.kind === "dirt") { const top = Math.max(...p.P.map(k => k[1])); sheet(dense(p.P, 0.8), dense(p.Q, 0.7), (u, v) => [p.x + u * p.c - v * p.s, interp(p.P, Math.min(p.u1 - 1e-4, Math.max(p.u0 + 1e-4, u))) * interp(p.Q, Math.min(p.v1 - 1e-4, Math.max(p.v0 + 1e-4, v))) * lump(u, v), p.z + u * p.s + v * p.c], top); }
      else if (p.kind === "mound" || p.kind === "hill") { const rs = [], as = []; for (let i = 0; i <= 10; i++) rs.push(p.R * i / 10); for (let i = 0; i <= 28; i++) as.push(TAU * i / 28);
        sheet(rs, as, (r, a) => { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, Math.max(this._h(p, x, z) * lump(x, z), Math.min(WALL_TOP, Math.max(0, this.out(x, z)) * WALL_SLOPE)), z]; }, p.H); }
    }
    { const m = new THREE.Mesh(geoOf(pos, col, uv, idx), dirt); m.castShadow = !low; m.receiveShadow = true; g.add(m); }

    // --- cars and buses: one shape each, drawn many times; a crushed one is the same shape pressed flat
    const merge = parts => {
      const P = [], N = [], C = [];
      for (const [geo, c0] of parts) { const q = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(c0); if (!q.attributes.normal) q.computeVertexNormals(); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(c.r, c.g, c.b); geo.dispose(); if (q !== geo) q.dispose(); }
      const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return o;
    };
    const box = (w, h, d, x, y, z) => { const q = new THREE.BoxGeometry(w, h, d); q.translate(x, y, z); return q; };
    // a body from its side view: [along, up] points, pushed out to the car's width with rounded edges
    const body = (pts, wide, bevel) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); const q = new THREE.ExtrudeGeometry(s, { depth: wide - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 }); q.rotateY(-Math.PI / 2); q.translate(wide / 2 - bevel, 0, 0); return q; };
    // a flat panel standing on a sloped part of the side view (glass on a windscreen)
    const pane = (w, z0, h0, z1, h1, out) => { const len = Math.hypot(z1 - z0, h1 - h0), q = new THREE.BoxGeometry(w, 0.03, len); q.rotateX(-Math.atan2(h1 - h0, z1 - z0)); const nz = -(h1 - h0) / len, ny = (z1 - z0) / len; q.translate(0, (h0 + h1) / 2 + ny * out, (z0 + z1) / 2 + nz * out); return q; };
    const wheel = (x, y, z, r, w) => { const q = new THREE.CylinderGeometry(r, r, w, 16); q.rotateZ(Math.PI / 2); q.translate(x, y, z); return q; };
    const WHITE = 0xffffff, GLASS = 0x0b1218, TYRE = 0x0a0a0b, CHROME = 0xa9aeb4, DARK = 0x151517, HEAD = 0xfff2c4, TAIL = 0xc41812, AMBER = 0xff9a1a;
    const carParts = [
      [body([[-2.2, 0.3], [-2.22, 0.56], [-2.14, 0.74], [-1.0, 0.84], [-0.5, 1.36], [0.72, 1.38], [1.22, 0.88], [2.1, 0.8], [2.2, 0.6], [2.18, 0.3]], 1.76, 0.07), WHITE],
      [pane(1.46, -0.94, 0.9, -0.54, 1.33, 0.085), GLASS], [pane(1.46, 0.76, 1.35, 1.16, 0.95, 0.085), GLASS],
      [box(0.04, 0.34, 0.5, -0.872, 1.12, -0.42), GLASS], [box(0.04, 0.34, 0.5, 0.872, 1.12, -0.42), GLASS], [box(0.04, 0.34, 0.62, -0.872, 1.12, 0.34), GLASS], [box(0.04, 0.34, 0.62, 0.872, 1.12, 0.34), GLASS],
      [box(0.02, 0.5, 0.02, -0.885, 0.62, -0.05), DARK], [box(0.02, 0.5, 0.02, 0.885, 0.62, -0.05), DARK], [box(0.02, 0.5, 0.02, -0.885, 0.62, 0.86), DARK], [box(0.02, 0.5, 0.02, 0.885, 0.62, 0.86), DARK],
      [box(1.84, 0.14, 0.12, 0, 0.4, -2.22), CHROME], [box(1.84, 0.14, 0.12, 0, 0.4, 2.2), CHROME], [box(1.0, 0.16, 0.05, 0, 0.62, -2.24), DARK],
      [box(0.3, 0.13, 0.05, -0.66, 0.63, -2.235), HEAD], [box(0.3, 0.13, 0.05, 0.66, 0.63, -2.235), HEAD], [box(0.34, 0.12, 0.05, -0.64, 0.66, 2.2), TAIL], [box(0.34, 0.12, 0.05, 0.64, 0.66, 2.2), TAIL],
      [box(1.7, 0.1, 4.2, 0, 0.27, 0), DARK],
    ];
    for (const [x, z] of [[-0.82, -1.42], [0.82, -1.42], [-0.82, 1.36], [0.82, 1.36]]) carParts.push([wheel(x, 0.33, z, 0.33, 0.24), TYRE], [wheel(x + Math.sign(x) * 0.1, 0.33, z, 0.19, 0.06), CHROME]);
    const busParts = [
      [body([[-5.5, 0.5], [-5.52, 1.45], [-4.5, 1.62], [-4.25, 2.82], [-4.0, 2.9], [5.3, 2.9], [5.5, 2.7], [5.5, 0.5]], 2.44, 0.09), WHITE],
      [pane(2.0, -4.47, 1.8, -4.28, 2.7, 0.11), GLASS], [box(2.0, 0.6, 0.04, 0, 2.2, 5.58), GLASS], [box(2.3, 0.2, 0.14, 0, 0.62, -5.52), DARK], [box(2.3, 0.2, 0.14, 0, 0.62, 5.5), DARK], [box(1.1, 0.5, 0.05, 0, 1.1, -5.53), DARK],
      [box(0.3, 0.2, 0.05, -0.85, 1.2, -5.53), HEAD], [box(0.3, 0.2, 0.05, 0.85, 1.2, -5.53), HEAD], [box(0.22, 0.22, 0.05, -0.95, 2.72, 5.5), TAIL], [box(0.22, 0.22, 0.05, 0.95, 2.72, 5.5), TAIL], [box(0.22, 0.22, 0.05, -0.65, 2.72, 5.5), AMBER], [box(0.22, 0.22, 0.05, 0.65, 2.72, 5.5), AMBER],
      [box(2.3, 0.12, 10.4, 0, 0.44, 0.2), DARK],
    ];
    for (const sx of [-1, 1]) { for (let i = 0; i < 11; i++) busParts.push([box(0.04, 0.62, 0.66, sx * 1.232, 2.12, -3.6 + i * 0.8), GLASS]); for (const y of [1.05, 1.42, 1.66]) busParts.push([box(0.035, 0.07, 10.6, sx * 1.232, y, 0.1), DARK]); }
    for (const [x, z] of [[-1.08, -3.9], [1.08, -3.9], [-1.08, 3.3], [1.08, 3.3]]) busParts.push([wheel(x, 0.5, z, 0.5, 0.32), TYRE], [wheel(x + Math.sign(x) * 0.13, 0.5, z, 0.26, 0.08), 0xd8b21a]);
    const carGeo = merge(carParts), busGeo = merge(busParts);
    const paintM = mat({ vertexColors: true, roughness: 0.38, metalness: 0.45, envMapIntensity: 1.2 });
    this.carGeo = carGeo; this.paintM = paintM;      // (js/derby-yard.js stacks some)
    const cars = this.cars.filter(p => p.kind === "car"), buses = this.cars.filter(p => p.kind === "bus");
    this.carMesh = new THREE.InstancedMesh(carGeo, paintM, cars.length); this.busMesh = new THREE.InstancedMesh(busGeo, paintM, buses.length);
    cars.forEach((p, i) => { p.im = this.carMesh; p.ii = i; this.carMesh.setColorAt(i, new THREE.Color(p.paint)); });
    buses.forEach((p, i) => { p.im = this.busMesh; p.ii = i; this.busMesh.setColorAt(i, new THREE.Color(0xf2b90f)); });
    for (const m of [this.carMesh, this.busMesh]) { m.castShadow = !low; m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
    this._M = new THREE.Matrix4(); this._Q = new THREE.Quaternion(); this._S = new THREE.Vector3(); this._V = new THREE.Vector3(); this._Y = new THREE.Vector3(0, 1, 0);
    for (const p of this.cars) { p.lean = (R() - 0.5) * 0.16; this._carAt(p); }

    // --- the container deck: corrugated steel, a frame round each box, doors on the ends
    if (this.deck) { const t = tex(512, 256, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 16) { const gr = x.createLinearGradient(i, 0, i + 16, 0); gr.addColorStop(0, "rgba(0,0,0,.34)"); gr.addColorStop(0.35, "rgba(255,255,255,.12)"); gr.addColorStop(0.6, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.3)"); x.fillStyle = gr; x.fillRect(i, 0, 16, h); }
        for (let i = 0; i < 60; i++) { x.fillStyle = "rgba(90,46,20," + (0.1 + R() * 0.25) + ")"; const xx = R() * w, yy = R() * h; x.fillRect(xx, yy, 2 + R() * 5, 10 + R() * 50); } x.fillStyle = "rgba(0,0,0,.45)"; x.fillRect(0, 0, w, 9); x.fillRect(0, h - 11, w, 11); });
      t.repeat.set(2.5, 1); const frame = mat({ color: 0x2a2c30, roughness: 0.6, metalness: 0.5 });
      [0xa5301f, 0x1d5f93, 0x2d7242].forEach((c, i) => { const zz = this.deck.z + (i - 1) * 2.44, m = high ? new THREE.Mesh(container(2.38, 2.56, 12.14).rotateY(Math.PI / 2), madeLook(mat({ color: new THREE.Color(c).lerp(new THREE.Color(0x6b5a50), 0.4), roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }), { layer: MADE.steel, wide: 2.4, much: 1, bump: 0.012, rust: 1, foot: [y0, 1.2, clay, 0.8] })) : new THREE.Mesh(new THREE.BoxGeometry(12.14, 2.56, 2.38), mat({ map: t, color: c, roughness: 0.55, metalness: 0.45 })); m.position.set(this.deck.x, y0 + 1.3, zz); m.castShadow = !low; m.receiveShadow = true; g.add(m);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), frame); post.position.set(this.deck.x + sx * 6.03, y0 + 1.3, zz + sz * 1.15); g.add(post); }
        for (const yy of [0.07, 2.53]) for (const sz of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 0.12), frame); rail.position.set(this.deck.x, y0 + yy, zz + sz * 1.16); g.add(rail); }
        for (const sx of [-1, 1]) for (const k of [-0.6, -0.2, 0.2, 0.6]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.4, 0.05), frame); bar.position.set(this.deck.x + sx * 6.1, y0 + 1.3, zz + k * 1.6); g.add(bar); } }); }

    // --- the edge of the floor: points round it, each with the way out from it
    const ring = []; { let s = 0, lx = null, lz = 0;
      const cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (let q = 0; q < 4; q++) for (let k = 0; k <= 12; k++) { const a = (q + k / 12) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a), x = cs[q][0] * (this.a - this.r) + nx * this.r, z = cs[q][1] * (this.b - this.r) + nz * this.r;
        if (lx !== null) { const d = Math.hypot(x - lx, z - lz), n = Math.max(1, Math.round(d / 9)); for (let i = 1; i < n; i++) { ring.push({ x: lx + (x - lx) * i / n, z: lz + (z - lz) * i / n, nx, nz, s: s + d * i / n }); } s += d; }
        ring.push({ x, z, nx, nz, s }); lx = x; lz = z; }
      const f = ring[0], d = Math.hypot(f.x - lx, f.z - lz); ring.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, s: s + d }); this.ringLen = s + d; }
    const strip = (d0, h0, d1, h1, m, uLen, vRep = 1) => {
      const n = ring.length, P = new Float32Array(n * 6), U = new Float32Array(n * 4), I = [], reps = Math.max(1, Math.round(this.ringLen / uLen));
      ring.forEach((p, i) => { P.set([p.x + p.nx * d0, y0 + h0, p.z + p.nz * d0, p.x + p.nx * d1, y0 + h1, p.z + p.nz * d1], i * 6); const u = p.s / this.ringLen * reps; U.set([u, 0, u, vRep], i * 4); if (i) { const a = (i - 1) * 2, b = i * 2; I.push(a, a + 1, b, b, a + 1, b + 1); } });
      const me = new THREE.Mesh(geoOf(P, null, U, I), m); me.receiveShadow = true; g.add(me); return me;
    };
    // what the wheels have thrown against the wall, and the odd clod further in
    if (high) scatter({ mat, R, g }, POCKET ? 900 : 2600, () => { const p = ring[(R() * (ring.length - 1)) | 0], q = ring[(ring.indexOf(p) + 1) % ring.length], k = R(), o = -0.1 - 26 * R() ** 5, x = p.x + (q.x - p.x) * k + p.nx * o, z = p.z + (q.z - p.z) * k + p.nz * o; return [x, y0 + this.add(x, z), z]; }, () => 0.04 + 0.17 * R() ** 3, dry ? [0x8f6a49, 0x7a583b, 0xa07a56] : [0x5a3f28, 0x6e4f34, 0x4a3320]);
    // everything plain in the stands is one mesh, coloured by part
    const sP = [], sC = [], sI = [];
    const plain = (d0, h0, d1, h1, c) => { const b = sP.length / 3, k = new THREE.Color(c); ring.forEach((p, i) => { sP.push(p.x + p.nx * d0, y0 + h0, p.z + p.nz * d0, p.x + p.nx * d1, y0 + h1, p.z + p.nz * d1); sC.push(k.r, k.g, k.b, k.r, k.g, k.b); if (i) { const a = b + (i - 1) * 2, q = b + i * 2; sI.push(a, a + 1, q, q, a + 1, q + 1); } }); };
    const side = { side: THREE.DoubleSide };
    // the concrete bank the physics has at the edge, then the front wall with its banner
    const conc = tex(256, 256, (x, w, h) => { x.fillStyle = "#96938c"; x.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { x.fillStyle = R() < 0.5 ? "rgba(50,50,48,.22)" : "rgba(214,210,200,.2)"; x.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
      for (let i = 0; i < (high ? 0 : 14); i++) { x.strokeStyle = "rgba(20,16,12," + (0.2 + R() * 0.3) + ")"; x.lineWidth = 2 + R() * 5; x.beginPath(); const xx = R() * w; x.moveTo(xx, h); x.quadraticCurveTo(xx + (R() - 0.5) * 60, h * 0.6, xx + (R() - 0.5) * 90, h * (0.1 + R() * 0.5)); x.stroke(); }
      const gr = x.createLinearGradient(0, h, 0, h * 0.55); gr.addColorStop(0, "rgba(70,44,24,.65)"); gr.addColorStop(1, "rgba(70,44,24,0)"); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.fillStyle = "rgba(20,20,20,.55)"; x.fillRect(0, 0, 3, h); x.fillStyle = "#c8201c"; x.fillRect(0, 10, w, 10); x.fillStyle = "#f2efe6"; x.fillRect(0, 20, w, 4); });
    const bankTop = BANK * SHOW.rise, F0 = bankTop + 1.5;
    strip(0, 0, BANK, bankTop, real(mat(Object.assign({ map: conc, roughness: 0.8 }, side)), { layer: MADE.concrete, wide: 3.1, much: 1, bump: 0.03, foot: [y0, 0.9, clay, 0.85] }), 4);
    const banner = tex(2048, 128, (x, w, h) => {
      const ads = [[SHOW.name, "#14110d", "#f2efe6"], ["RIG HERO", "#e0a33a", "#14110d"], ["MUD · STEEL · GLORY", "#7a1410", "#f2efe6"], ["CRUSH HOUR", "#f2efe6", "#14110d"], ["BIG AIR TIRE CO.", "#12345a", "#f2efe6"], ["FULL SEND", "#14110d", "#e0a33a"]], pw = w / ads.length;
      x.textBaseline = "middle"; x.textAlign = "center";
      ads.forEach(([txt, bg, fg], i) => { x.fillStyle = bg; x.fillRect(i * pw, 0, pw, h); x.fillStyle = fg; let px = 78; do { x.font = "700 " + px + "px 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"; px -= 4; } while (x.measureText(txt).width > pw - 36); x.fillText(txt, (i + 0.5) * pw, h / 2 + 4); x.fillStyle = "rgba(0,0,0,.5)"; x.fillRect(i * pw, 0, 3, h); });
      x.fillStyle = "rgba(255,255,255,.14)"; x.fillRect(0, 0, w, 5); x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, h - 6, w, 6);
      scuff(x, w, h, 471, 2.8);
      for (let i = 0; i < ads.length; i++) {
        x.fillStyle = "#eee7d999"; x.fillRect(i * pw + 3, 0, 2, h);
        for (const y of [9,h-10]) { x.fillStyle = "#292725"; x.fillRect(i * pw + 8, y, 5, 5); }
      }
    });
    // The bank strip winds outwards. Only the inside carries ink and stadium wash.
    const print = lit(mat(Object.assign({ map: banner, roughness: 0.8, emissive: 0xffffff, emissiveMap: banner }, side)), 0.55, 0.2);
    print.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
        if (gl_FrontFacing) {
          float seam = smoothstep(.0, .012, fract(vMapUv.x * 6.));
          diffuseColor.rgb = vec3(.46,.42,.35) * (.72 + .28 * seam) * (.67 + .33 * vMapUv.y);
        }`).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (gl_FrontFacing) totalEmissiveRadiance = vec3(0.);");
    };
    strip(BANK, bankTop, BANK, F0, print, 56).castShadow = true;
    plain(BANK, F0, BANK + 0.6, F0, 0x55595f);

    // two tiers of stepped rows with a walkway between them, a wall with doorways behind the walkway, a roof over the top tier
    const SEAT = 0x1c3157, STEP = 0x6f7278, rows = [];
    let d = BANK + 0.6, h = F0;
    const tier = (n, deep, rise) => { for (let i = 0; i < n; i++) { plain(d, h, d, h + rise, SEAT); h += rise; plain(d, h, d + deep, h, STEP); rows.push({ d: d + deep * 0.45, h }); d += deep; } };
    tier(11, 0.86, 0.44);
    const W0 = d, WH = h; plain(d, h, d + 2.6, h, 0x7d7f82); d += 2.6;
    const door = tex(512, 128, (x, w, hh) => { x.fillStyle = "#3b4149"; x.fillRect(0, 0, w, hh); for (let i = 0; i < 800; i++) { x.fillStyle = "rgba(0,0,0,.12)"; x.fillRect(R() * w, R() * hh, 2, 2); }
      x.fillStyle = "#07080a"; x.fillRect(w * 0.42, hh * 0.18, w * 0.16, hh * 0.82); x.fillStyle = "#3dff7a"; x.fillRect(w * 0.47, hh * 0.05, w * 0.06, hh * 0.1); x.fillStyle = "#e0a33a"; x.fillRect(0, hh - 8, w, 8); x.fillStyle = "#c9ccd0"; x.font = "700 30px system-ui, sans-serif"; x.textAlign = "center"; x.fillText("SECTION " + (101 + ((R() * 30) | 0)), w * 0.2, hh * 0.5); x.fillText("EXIT", w * 0.8, hh * 0.5); });
    strip(d, h, d, h + 2.3, lit(mat(Object.assign({ map: door, roughness: 0.8, emissive: 0xffffff, emissiveMap: door }, side)), 0.3, 0.08), 22);
    // a ribbon of lights along the front of the top tier
    const led = tex(1024, 64, (x, w, hh) => { x.fillStyle = "#050506"; x.fillRect(0, 0, w, hh); x.font = "700 44px 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"; x.textBaseline = "middle";
      const words = [[SHOW.led, "#ffb21a"], ["★", "#ff3a2a"], ["MAKE SOME NOISE", "#f4f4f0"], ["★", "#ff3a2a"], ["BIG AIR", "#35d0ff"], ["★", "#ff3a2a"]]; let xx = 14; for (const [t, c] of words) { x.fillStyle = c; x.fillText(t, xx, hh / 2 + 2); xx += x.measureText(t).width + 30; }
      x.fillStyle = "rgba(0,0,0,.35)"; for (let i = 0; i < w; i += 4) x.fillRect(i, 0, 1, hh); for (let j = 0; j < hh; j += 4) x.fillRect(0, j, w, 1); });
    strip(d - 0.05, h + 2.3, d - 0.05, h + 3.5, lit(mat({ map: led, color: 0x000000, emissive: 0xffffff, emissiveMap: led, roughness: 0.4, side: THREE.DoubleSide }), 2.2, 1.1), 44);
    h += 3.5; plain(d - 0.05, h, d + 0.5, h, 0x55595f); d += 0.5;
    tier(13, 0.8, 0.58);
    const D1 = d + 0.8, H1 = h, ROOF = H1 + 7.5;
    plain(d, h, D1, h, 0x55595f); plain(D1, h, D1, ROOF + 0.6, 0x2b3037); plain(D1 + 0.4, ROOF + 0.6, D1 + 0.4, -3, 0x343a42); plain(D1, ROOF + 0.6, D1 + 0.4, ROOF + 0.6, 0x2b3037);
    // the roof: a dark deck reaching out over the top tier, a white edge beam, and a line of lamps under its lip
    const R0 = W0 + 3.4; plain(D1, ROOF + 0.5, R0, ROOF - 1.4, 0x22262c); plain(D1, ROOF + 0.9, R0, ROOF - 1.1, 0xc9ccd0); plain(R0, ROOF - 1.4, R0, ROOF - 0.6, 0xe8eaec);
    { const m = new THREE.Mesh(geoOf(sP, sC, null, sI), mat({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); m.receiveShadow = true; g.add(m); }
    strip(R0 + 0.5, ROOF - 1.38, R0 + 1.6, ROOF - 1.26, lit(mat({ color: 0x000000, emissive: 0xfff1d0, side: THREE.DoubleSide }), 3, 1.4), 1000);
    // rafters under the roof, one at every point round the ring
    { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.7, 1), mat({ color: 0x8d9299, roughness: 0.6, metalness: 0.4 }), ring.length - 1), M = new THREE.Matrix4(), q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), X = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < ring.length - 1; i++) { const p = ring[i]; a.set(p.x + p.nx * D1, y0 + ROOF + 0.1, p.z + p.nz * D1); b.set(p.x + p.nx * R0, y0 + ROOF - 1.8, p.z + p.nz * R0); X.lookAt(a, b, up); q.setFromRotationMatrix(X); M.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, a.distanceTo(b))); im.setMatrixAt(i, M); }
      im.frustumCulled = false; g.add(im); }

    // --- the crowd: a person in nearly every seat, each a body and a head in their own colours
    if (Q === "high") this.fans = new Fans(this, rows, ring, R);
    else { const P = [], C = [], N = [], I = [], gap = low ? 1.1 : 0.56, shirts = [0xd94a3a, 0xe8e2d2, 0x3b6fd1, 0xe0a33a, 0x2e9a57, 0xf0f0f0, 0x7d4bb0, 0x2a2e33, 0xe67a2e, 0x49b3c4, 0xc9c2b0, 0x8c2b2b, 0x1f3f7a, 0xf2d43a].map(c => new THREE.Color(c)), skins = [0xe2b796, 0xc58c63, 0x8a5a3c, 0xf0cdb0, 0x6b452c].map(c => new THREE.Color(c)), hair = new THREE.Color(0x2a1d14);
      const quad = (cx, cy, cz, tx, tz, w, hgt, c, nx, nz) => { const b = P.length / 3; P.push(cx - tx * w, cy, cz - tz * w, cx + tx * w, cy, cz + tz * w, cx + tx * w, cy + hgt, cz + tz * w, cx - tx * w, cy + hgt, cz - tz * w); for (let k = 0; k < 4; k++) { C.push(c.r, c.g, c.b); N.push(-nx * 0.45, 0.89, -nz * 0.45); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
      this.seats = [];
      rows.forEach((row, ri) => { if (low && ri % 2) return; let carry = R() * gap;
        for (let i = 1; i < ring.length; i++) { const a = ring[i - 1], b = ring[i], ax = a.x + a.nx * row.d, az = a.z + a.nz * row.d, bx = b.x + b.nx * row.d, bz = b.z + b.nz * row.d, len = Math.hypot(bx - ax, bz - az); if (len < 1e-3) continue; const tx = (bx - ax) / len, tz = (bz - az) / len;
          for (let t = carry; t < len; t += gap) { const sAt = a.s + (b.s - a.s) * t / len; if (sAt % 22 < 1.3 || R() < 0.1) continue;
            const k = t / len, nx = a.nx + (b.nx - a.nx) * k, nz = a.nz + (b.nz - a.nz) * k, x = ax + tx * t, z = az + tz * t, up = R() < 0.12 ? 0.22 : 0, y = y0 + row.h + up, c = shirts[(R() * shirts.length) | 0], sk = skins[(R() * skins.length) | 0], wv = (R() - 0.5) * 0.08;
            quad(x, y + 0.05, z, tx, tz, 0.2 + wv * 0.3, 0.52, c, nx, nz); quad(x - nx * 0.02, y + 0.58, z - nz * 0.02, tx, tz, 0.09, 0.2, sk, nx, nz); if (R() < 0.6) quad(x - nx * 0.03, y + 0.72, z - nz * 0.03, tx, tz, 0.095, 0.08, R() < 0.3 ? shirts[(R() * shirts.length) | 0] : hair, nx, nz);
            if (up && R() < 0.6) { quad(x + tx * 0.24, y + 0.5, z + tz * 0.24, tx, tz, 0.04, 0.34, sk, nx, nz); quad(x - tx * 0.24, y + 0.5, z - tz * 0.24, tx, tz, 0.04, 0.34, sk, nx, nz); }
            if (R() < 0.05) this.seats.push(x, y + 0.75, z); }
          carry = (carry + Math.ceil((len - carry) / gap) * gap) - len; } });
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I);
      const m = new THREE.Mesh(geo, mat({ vertexColors: true, side: THREE.DoubleSide }, THREE.MeshLambertMaterial)); m.frustumCulled = false; g.add(m); this.people = I.length / 6; }
    // camera flashes going off in the stands
    if (!low && !matchMedia("(prefers-reduced-motion: reduce)").matches && this.seats.length) {
      const n = 40, geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(-9999), 3));
      this.flash = new THREE.Points(geo, mat({ color: 0xffffff, size: 1.0, sizeAttenuation: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }, THREE.PointsMaterial)); this.flash.frustumCulled = false; { const m = this.flash.material; H.push(on => { m.size = on ? 1.5 : 1; }); } this.flashT = new Float32Array(n); g.add(this.flash); }

    // --- light towers behind the roof, each with a bank of lamps, and a glow
    const pole = mat({ color: 0x7b8189, roughness: 0.5, metalness: 0.6 }), lamp = lit(mat({ color: 0x000000, emissive: 0xfff4dc }), 6, 2.6), dark = mat({ color: 0x16181b, roughness: 0.6 });
    const glowT = tex(128, 128, (x, w, hh) => { const gr = x.createRadialGradient(w / 2, hh / 2, 0, w / 2, hh / 2, w / 2); gr.addColorStop(0, "rgba(255,246,224,1)"); gr.addColorStop(0.18, "rgba(255,240,205,.55)"); gr.addColorStop(0.5, "rgba(255,232,190,.12)"); gr.addColorStop(1, "rgba(255,232,190,0)"); x.fillStyle = gr; x.fillRect(0, 0, w, hh); }, false);
    const glowM = mat({ map: glowT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }, THREE.SpriteMaterial); H.push(on => { glowM.opacity = on ? 0.9 : 0.5; });
    const TH = ROOF + 15;
    for (let k = 0; k < 8; k++) {
      const p = ring[Math.round((k + 0.5) / 8 * (ring.length - 1))], x = p.x + p.nx * (D1 + 4), z = p.z + p.nz * (D1 + 4), t = new THREE.Group(); t.position.set(x, y0, z); t.rotation.y = Math.atan2(-p.nx, -p.nz);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.75, TH, 8), pole); c.position.y = TH / 2 - 2; t.add(c);
      const back = new THREE.Mesh(new THREE.BoxGeometry(9.4, 5.2, 0.5), dark); back.position.set(0, TH, 0); back.rotation.x = 0.4; t.add(back);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.58, 12), lamp); b.position.set((i - 2.5) * 1.5, TH + (j - 1) * 1.55, 0.3 + (j - 1) * -0.64); b.rotation.x = 0.4; t.add(b); }
      const gl = new THREE.Sprite(glowM); gl.position.set(0, TH, 1.2); H.push(on => gl.scale.setScalar(on ? 34 : 22)); t.add(gl);
      g.add(t);
    }
    // flags along the roof's back edge
    { const cols = [0xc8201c, 0xe0a33a, 0xf2efe6, 0x1d5f93], n = 40, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 1.5).translate(1.3, 0, 0), mat({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.8 }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6), pole, n);
      for (let i = 0; i < n; i++) { const p = ring[Math.round((i + 0.3) / n * (ring.length - 2))], x = p.x + p.nx * (D1 + 0.2), z = p.z + p.nz * (D1 + 0.2); q.setFromAxisAngle(this._Y, 0.6 + (R() - 0.5) * 0.5); M.compose(new THREE.Vector3(x, y0 + ROOF + 4.2, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, new THREE.Color(cols[i % cols.length])); M.makeTranslation(x, y0 + ROOF + 2.8, z); poles.setMatrixAt(i, M); }
      im.frustumCulled = poles.frustumCulled = false; g.add(im, poles); }
    // the scoreboard hangs from the roof over the far side
    { const c = this.boardC = document.createElement("canvas"); c.width = 512; c.height = 192; this.boardX = c.getContext("2d");
      const t = this.boardT = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.texs.push(t);
      const m = lit(mat({ map: t, color: 0x000000, emissive: 0xffffff, emissiveMap: t, roughness: 0.5 }), 1.5, 1), zz = -(this.b + R0 - 0.6), yy = y0 + ROOF - 5.4;
      const b = new THREE.Mesh(new THREE.PlaneGeometry(26, 9.75), m); b.position.set(0, yy, zz); g.add(b);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(27.2, 10.9, 0.8), dark); fr.position.set(0, yy, zz - 0.45); g.add(fr);
      for (const sx of [-10, 10]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), pole); leg.position.set(sx, yy + 6.6, zz - 0.4); g.add(leg); } }
    // under lights the whole floor is lit from above as well as from the one "sun": a soft fill with no shadows
    { const fill = this.fill = new THREE.DirectionalLight(0xdfe8ff, 1.3); fill.position.set(-40, y0 + 90, 60); fill.target.position.set(0, y0, 0); g.add(fill, fill.target); H.push(on => { fill.visible = on; }); }
    this.hour(night);
    this._board(true);
  }
  _carAt(p) {
    const k = p.k, sq = 1 - k;
    this._Q.setFromAxisAngle(this._Y, -(p.rot || 0)); if (sq > 0) { const t = new THREE.Quaternion().setFromAxisAngle(this._V.set(0, 0, 1), p.lean * sq * 2); this._Q.multiply(t); }
    this._M.compose(this._V.set(p.x, this.y0, p.z), this._Q, this._S.set(1 + sq * 0.12, k, 1 + sq * 0.05)); p.im.setMatrixAt(p.ii, this._M); p.im.instanceMatrix.needsUpdate = true;
  }
  _board(force) {
    const key = this.state + "|" + Math.round(this.score) + "|" + Math.ceil(this.t) + "|" + this.mult; if (!force && key === this._bk) return; this._bk = key;
    const x = this.boardX, w = 512, h = 192; x.fillStyle = "#0b0a09"; x.fillRect(0, 0, w, h); x.strokeStyle = "#e0a33a"; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#e0a33a"; x.font = "700 34px 'Barlow Condensed', system-ui, sans-serif";
    const live = this.state === "run" || this.state === "ready" || this.state === "over";
    x.fillText(live ? "FREESTYLE   " + this._clock() + (this.mult > 1 ? "   x" + this.mult.toFixed(this.mult % 1 ? 2 : 0) : "") : this.state === "done" ? "FINAL SCORE" : "RIG HERO FREESTYLE", w / 2, 44);
    x.fillStyle = "#f2efe6"; x.font = "700 96px 'Barlow Condensed', system-ui, sans-serif"; x.fillText(live || this.state === "done" ? Math.round(this.score).toLocaleString("en-US") : this.best() ? "BEST " + this.best().toLocaleString("en-US") : "PRESS START", w / 2, 118);
    this.boardT.needsUpdate = true;
  }
  _clock() { const t = Math.max(0, Math.ceil(this.t)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); }
  best() { const s = this.g.app.save, b = s && s.freestyle && s.freestyle[this.g.rig.id]; return b ? b.score : 0; }

  // ------------------------------------------------------------ the keys and the score card
  ui() {
    const g = this.g, root = g.hud.root, bar = this.bar = el("div", "arenabar");
    this.go = el("button", "key key-go", "Start"); this.go.type = "button"; this.go.onclick = () => this.press();
    this.scoreEl = el("b", "a-score", "0"); this.timeEl = el("span", "a-time", this._clock()); this.multEl = el("span", "a-mult", "");
    const read = el("div", "a-read"); read.setAttribute("role", "status"); read.append(this.scoreEl, this.multEl, this.timeEl);
    bar.append(this.go, read);
    this.call = el("div", "arenacall"); this.call.setAttribute("aria-live", "polite");
    this.card = el("div", "dragslip arenacard"); this.card.hidden = true; this.card.onclick = () => { this.card.hidden = true; };
    if (g.hud.top) g.hud.top.prepend(bar); else root.append(bar);      // the driving screen is a grid now: the bar rides in its top row, like the drag strip's
    (g.hud.msg || root).append(this.call); this.call.addEventListener("animationend", () => this.call.classList.remove("show"));      // with the announcement and the hint, in one column
    root.append(this.card); root.classList.add("is-arena");
    // nothing to follow here: the orange line and the trail's gates go, and Back to trail becomes a way back onto the wheels
    if (g.markers) g.markers.hide();
    const rs = g.hud.act && g.hud.act.reset; if (rs) { rs.firstChild.textContent = "Flip upright"; rs.title = "Set the rig back on its wheels where it is"; }
    this._keys();
    this.helloT = 9;
  }
  _keys() {
    if (!this.bar) return;
    const live = this.state === "run" || this.state === "ready" || this.state === "over";
    this.go.textContent = live ? "Stop" : "Start"; this.bar.classList.toggle("live", live);
    this.scoreEl.textContent = Math.round(this.score).toLocaleString("en-US"); this.timeEl.textContent = this._clock();
    this.multEl.textContent = this.mult > 1 ? "x" + this.mult.toFixed(this.mult % 1 ? 2 : 0) : "";
  }
  press() {
    if (this.state === "run" || this.state === "ready" || this.state === "over") { this.state = "free"; this.t = RUN; this.score = 0; this.mult = 1; this.chain = 0; this._keys(); this._board(); this.g.hud.say("Run stopped. Free driving.", 3); return; }
    this.start();
  }
  // A run: every car back in one piece, the rig on its mark, the clock starts with the first touch of the gas.
  start() {
    for (const p of this.cars) { p.k = 1; p.done = false; this._carAt(p); }
    this.state = "ready"; this.t = RUN; this.score = 0; this.mult = 1; this.chain = 0; this.list = []; this.crushed = 0; this.air = this.land = this.wheelie = this.nose = this.donut = this.bike = null;
    if (this.card) this.card.hidden = true;
    this.stage(); this._keys(); this._board();
    this.g.hud.say("The clock starts when you touch the gas. In the air, gas lifts the nose, brake drops it and steering rolls the rig.", 7);
  }
  // Set the rig down on its mark at the west end, facing the mound. `spool`: in here Grave Digger drives both wheels of an axle, so that it can spin
  // donuts with Stock capability too (js/physics.js); on a trail it is as it was.
  stage() {
    const g = this.g, v = g.veh;
    v.spool = !!v.rig.rearSteer; v.place(-52, g.net ? [0, 9, -9, 18][g.net.slot % 4] : 0, Math.PI / 2); v.winch = null; v.strap = null; v.push = null; v.steer = 0; v.rearSteer = 0; v.man = null;
    for (const wh of v.wheels) { wh.spin = 0; wh.dLat = 0; wh.dLong = 0; }
    for (let i = 0; i < 90; i++) v.step(1 / 60, HOLD);
    v.events.length = 0; v.damage = 0; this.w.boards.length = 0; g.aim = false;
    const c = g.convoy; if (c && !c.remote && c.veh) { c.veh.place(-52, 9, Math.PI / 2); for (let i = 0; i < 60; i++) c.veh.step(1 / 60, HOLD); }
    g.pi = this.w.nearestOnPath(v.p[0], v.p[2]); g.s = this.w.ns; g.camYaw = v.heading(); this._have = false; this.air = this.land = null;
  }
  // Back on the wheels where the rig lies (or just inside the wall if it got out), pointing the way it was.
  upright() {
    const g = this.g, v = g.veh; let x = v.p[0], z = v.p[2];
    for (let i = 0; i < 40 && this.out(x, z) > -5; i++) { x *= 0.96; z *= 0.96; }
    // not on top of a car or a ramp's edge: step toward the middle until the ground is nearly level
    for (let i = 0; i < 12 && this.add(x, z) > 0.4; i++) { x += x > 0 ? -2 : 2; }
    const f = this._have ? this._f : [1, 0, 0];
    v.place(x, z, Math.atan2(f[0], -f[2])); v.steer = 0; v.rearSteer = 0; v.man = null;
    for (const wh of v.wheels) { wh.spin = 0; wh.dLat = 0; wh.dLong = 0; }
    for (let i = 0; i < 60; i++) v.step(1 / 60, HOLD);
    v.events.length = 0; g.camYaw = v.heading(); this._have = false; this.air = this.land = this.wheelie = this.nose = this.donut = this.bike = null; this.downT = 0;
    this.chain = 0; this.mult = 1; this._keys();
    g.hud.say("Back on your wheels.", 2.5);
  }

  // ------------------------------------------------------------ tricks
  _award(name, pts, big) {
    pts = Math.round(pts / 10) * 10; if (pts <= 0) return;
    const live = this.state === "run" || this.state === "over", got = live ? Math.round(pts * this.mult) : pts;
    if (live) { this.score += got; this.list.push([name, got]); this.chain = CHAIN; this.mult = Math.min(4, this.mult + 0.25); }
    if (this.call && this.g.settings.news !== false) { const c = this.call; c.innerHTML = ""; c.append(el("b", null, name), el("span", null, "+" + got.toLocaleString("en-US"))); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
    const g = this.g; g.sound.click && g.sound.click(); if (big) this._pyro();
    // the crowd answers every trick, as loudly as it deserves: a car crushed gets a hand, a backflip in a combo brings the house down
    this._cheer(0.14 + got / 3400 + (big ? 0.12 : 0));
    if (g.net && big) g.net.event("conquer", { text: name });
    this._keys();
  }
  // A jump that did not end on the wheels: the multiplier is lost and the crowd lets you know. The bigger the jump, the bigger the groan.
  _crash(a) {
    this.chain = 0; this.mult = 1; this._keys(); this.g.hud.news("That one did not land on its wheels.", 2.5);
    if (this.crowd) this.crowd.groan(Math.min(1, 0.3 + a.t * 0.22 + (Math.abs(a.pitch) + Math.abs(a.roll)) / TAU * 0.3));
  }
  // Flame pots at the four corners of the floor answer a big trick.
  _pyro() {
    const P = this.g.parts; if (!P || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 26; i++) P.emit(sx * (this.a - 20) + (Math.random() - 0.5), this.y0 + 0.4, sz * (this.b - 9) + (Math.random() - 0.5), (Math.random() - 0.5) * 1.6, 9 + Math.random() * 9, (Math.random() - 0.5) * 1.6, 1, 0.5 + Math.random() * 0.35, 0.12, 0.9, 0.5 + Math.random() * 0.5, 0.7 + Math.random() * 0.6, 6, 1.4);
  }
  _cheer(amount) { this.crowd?.cheer(amount); this.fans?.cheer(amount); }
  update(dt) {
    this.fans?.update(dt, this.g.veh.p);
    const g = this.g, v = g.veh, W = v.wheels, m = v.m;
    const f = [-m[6], -m[7], -m[8]], u = [m[3], m[4], m[5]], r = [m[0], m[1], m[2]];
    // how far the rig turned this step about its own three axes
    let dPitch = 0, dRoll = 0, dYaw = 0;
    if (this._have) { const F = this._f, U = this._u, Rt = this._r, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      dPitch = Math.atan2(dot(f, U), dot(f, F)); dRoll = Math.atan2(dot(u, Rt), dot(u, U)); dYaw = Math.atan2(dot(f, Rt), dot(f, F)); }
    this._f = f; this._u = u; this._r = r; this._have = true;
    const on = W.map(w => w.contact && w.N > 200), nOn = on.filter(Boolean).length, fronts = (on[0] ? 1 : 0) + (on[1] ? 1 : 0), rears = nOn - fronts;
    const lefts = W.reduce((n, w, i) => n + (on[i] && w.lx < 0 ? 1 : 0), 0), rights = nOn - lefts;
    const upright = u[1] > 0.5, floorY = this.w.height(v.p[0], v.p[2]);

    // once the driving hint has had its turn, say what the place is for
    if (this.helloT > 0) { this.helloT -= dt; if (this.helloT <= 0 && this.state === "free") g.hud.tip(g.rig.id === "grave-digger" ? "Free driving. Press Start for a " + RUN + " second freestyle run: air, flips, wheelies, donuts and crushed cars all score." : "Free driving. Press Start for a " + RUN + " second freestyle run. Grave Digger (Garage, More) is built for this.", 8); }
    // the clock
    if (this.state === "ready" && Math.abs(g.inp ? g.inp.drive : 0) > 0.05) { this.state = "run"; this._keys(); }
    if (this.state === "run") { this.t -= dt; if (this.t <= 0) { this.t = 0; this.state = "over"; this.overT = 0; } }
    // time is up: whatever is in the air may still land and count, then the card
    if (this.state === "over") { this.overT += dt; if ((!this.air && !this.land && this.overT > 0.3) || this.overT > 5) this._finish(); }
    if (this.chain > 0) { this.chain -= dt; if (this.chain <= 0 && this.mult > 1) { this.mult = 1; this._keys(); } }

    // air: from all four wheels leaving the ground to the landing, judged a moment after it
    // the body on the ground is not air: on its side or its roof that is a crash, the right way up it is a hard landing
    const body = v.bodyAt >= 0 && v.time - v.bodyAt < 0.08, down = body && u[1] < 0.4;
    if (down && this.air) { if (this.air.t > 0.8) this._crash(this.air); this.air = null; }
    if (nOn === 0 && !body) {
      if (!this.air) this.air = this.land || { t: 0, h: 0, pitch: 0, roll: 0, yaw: 0 };      // a bounce carries on the jump it came from
      const a = this.air; a.t += dt; a.h = Math.max(a.h, v.p[1] - v.cgH - floorY); a.pitch += dPitch; a.roll += dRoll; a.yaw += dYaw; this.land = null;
      // In the air the pedals and the wheel turn the rig, the way a monster truck's spinning tyres do: gas brings the
      // nose up, brake drops it, steering rolls it. Hands off, it slowly stops turning.
      if (a.t > 0.1 && !v.man && g.busy <= 0) {
        const inp = g.inp || HOLD, gas = inp.reverse ? inp.brake : inp.drive, brk = inp.reverse ? -inp.drive : inp.brake;
        const pc = Math.max(-1, Math.min(1, (gas || 0) - (brk || 0))), rc = Math.max(-1, Math.min(1, inp.steer || 0)), w = v.w, b = [m[6], m[7], m[8]];
        const wx = w[0] * r[0] + w[1] * r[1] + w[2] * r[2], wz = w[0] * b[0] + w[1] * b[1] + w[2] * b[2];
        const turn = (now, cmd, acc) => Math.abs(cmd) < 0.08 ? -now * Math.min(1, AIR_DAMP * dt) : (cmd * now > 0 && Math.abs(now) > AIR_MAX ? 0 : cmd * acc * dt);
        const dx = turn(wx, pc, AIR_PITCH), dz = turn(wz, -rc, AIR_ROLL);
        w[0] += r[0] * dx + b[0] * dz; w[1] += r[1] * dx + b[1] * dz; w[2] += r[2] * dx + b[2] * dz;
      }
    } else if (this.air) { if (this.air.t > 0.45) { this.land = this.air; this.land.wait = 0.4; } this.air = null; }
    if (this.land) {
      const a = this.land; a.wait -= dt; if (nOn === 0) a.wait = Math.max(a.wait, 0.1);
      if (a.wait <= 0) {
        this.land = null;
        if (upright && nOn >= 2) {
          let flips = Math.floor((Math.abs(a.pitch) + 0.6 * Math.PI) / TAU), rolls = Math.floor((Math.abs(a.roll) + 0.6 * Math.PI) / TAU), spins = Math.floor((Math.abs(a.yaw) + 0.25 * Math.PI) / Math.PI);
          const n = k => k > 1 ? ["", "", "Double ", "Triple "][Math.min(3, k)] : "";
          if (a.h < 1.5) flips = rolls = 0;      // a tumble along the floor is not a flip
          if (flips) this._award(n(flips) + (a.pitch > 0 ? "Backflip" : "Front flip"), 2500 * flips * (flips > 1 ? 1.5 : 1), true);
          if (rolls) this._award(n(rolls) + "Barrel roll", 2000 * rolls, true);
          if (spins && !flips && !rolls) this._award(spins * 180 + " spin", 250 * spins * spins, spins >= 2);
          this._award(a.t > 2 ? "Huge air" : a.t > 1.1 ? "Big air" : "Air", 130 * Math.pow(a.t, 1.4) + 70 * a.h, a.t > 2);
        } else if (a.t > 0.8) this._crash(a);
      }
    }
    // held tricks: scored when they end
    const hold = (key, cond, min, name, rate, big, peak) => {
      let s = this[key];
      if (cond) { if (!s) s = this[key] = { t: 0, peak: 0 }; s.t += dt; if (peak != null) s.peak = Math.max(s.peak, peak); }
      else if (s) { this[key] = null; if (s.t >= min && u[1] > 0.3) { const nm = typeof name === "function" ? name(s) : name; this._award(nm, (typeof rate === "function" ? rate(s) : rate) * s.t, big && s.t > 3); } }
    };
    const moving = Math.abs(v.fwdSpeed) > 1.2;
    hold("wheelie", rears === 2 && fronts === 0 && f[1] > 0.2 && upright && moving, 0.8, s => s.peak > 0.72 ? "Sky wheelie" : "Wheelie", s => s.peak > 0.72 ? 420 : 200, true, f[1]);
    hold("nose", fronts === 2 && rears === 0 && f[1] < -0.22 && upright && moving, 0.6, s => v.fwdSpeed < 0 ? "Moonwalk" : "Nose wheelie", 380, true);
    hold("bike", nOn === 2 && (lefts === 2 || rights === 2) && Math.abs(r[1]) > 0.3 && u[1] > 0.25 && moving, 1.0, "Two wheels", 260, true);
    // donuts: the rig spinning on the floor, counted by the turn
    { const rate = Math.abs(dYaw) / Math.max(dt, 1e-3), spinning = nOn >= 3 && rate > 1.5 && upright;
      if (spinning) { const d = this.donut || (this.donut = { a: 0, gap: 0 }); d.a += dYaw; d.gap = 0; }
      else if (this.donut) { const d = this.donut; d.gap += dt; if (d.gap > 0.5) { this.donut = null; const turns = Math.floor(Math.abs(d.a) / TAU + 0.15); if (turns >= 1) this._award(turns >= 3 ? "Cyclone, " + turns + " turns" : turns === 1 ? "Donut" : "Donuts, " + turns + " turns", 220 * turns * (turns >= 3 ? 1.5 : 1), turns >= 5); } } }

    // cars and buses give way under a heavy wheel
    for (let i = 0; i < 4; i++) {
      const wh = W[i]; if (!on[i]) continue;
      this.add(wh.px, wh.pz); const p = this.top; if (!p || !p.min || p.k <= p.min) continue;
      const push = Math.min(1.6, wh.N / 9000); if (push < 0.25) continue;
      p.k = Math.max(p.min, p.k - dt * 1.5 * push); this._carAt(p);
      if (!p.done && p.k < 0.8) { p.done = true; this.crushed++; g.sound.thump && g.sound.thump(2.2); this._award(p.kind === "bus" ? "Bus crushed" : "Car crushed", p.worth, false);
        const P = g.parts; if (P) for (let k = 0; k < 14; k++) P.emit(p.x + (Math.random() - 0.5) * 2, this.y0 + 1 + Math.random() * 0.5, p.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.8, 0.85, 0.9, 0.9, 0.08, 0.9, 9, 0); }
    }
    // over the wall, or left lying on its roof: set it back without being asked
    // the crowd: there from the first touch of the gas (the game's sound starts then), louder the more is going on
    { const S = g.sound; if (!this.crowd && S && S.ctx && S.buf && S.master && S.on !== false) { try { this.crowd = new CrowdSound(S.ctx, S.master, S.buf, this.crowdLoops); } catch (e) { this.crowd = null; } }
      if (this.crowd) { const a = this.air; let ex = this.state === "run" ? 0.06 : 0;
        if (a && a.t > 0.25) ex = Math.max(ex, 0.2 + a.t * 0.16 + (Math.abs(a.pitch) + Math.abs(a.roll)) / TAU * 0.3 + a.h * 0.02);
        for (const k of ["wheelie", "nose", "bike"]) if (this[k] && this[k].t > 0.5) ex = Math.max(ex, 0.18 + this[k].t * 0.1);
        if (this.donut) ex = Math.max(ex, 0.12 + Math.abs(this.donut.a) / TAU * 0.11);
        ex += (this.mult - 1) * 0.07;
        // going over on the floor with no jump behind it still gets a groan
        if (u[1] < 0.15 && this._wasUp && !a) this.crowd.groan(0.35); this._wasUp = u[1] > 0.6 ? true : u[1] < 0.15 ? false : this._wasUp;
        this.crowd.update(dt, ex); } }
    this.outT = this.out(v.p[0], v.p[2]) > 3.2 ? this.outT + dt : 0;
    this.downT = u[1] < 0.2 && v.speed < 1.5 && !this.air ? this.downT + dt : 0;
    if (this.outT > 0.6 || this.downT > 2.2 || v.p[1] < this.y0 - 20) { this.outT = 0; this.downT = 0; this.upright(); }
    if (this.timeEl && this.state === "run") this.timeEl.textContent = this._clock();
    this._board();
    if (this.flash) { const P = this.flash.geometry.attributes.position, T = this.flashT, S = this.seats, n = T.length;
      for (let i = 0; i < n; i++) if (T[i] > 0 && (T[i] -= dt) <= 0) P.setY(i, -9999);
      const want = (this.mult > 1 || this.air ? 26 : 7) * dt; for (let k = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0); k > 0; k--) { const i = (Math.random() * n) | 0, j = ((Math.random() * S.length / 3) | 0) * 3; P.setXYZ(i, S[j], S[j + 1], S[j + 2]); T[i] = 0.07; }
      P.needsUpdate = true; }
  }
  _finish() {
    const g = this.g, a = g.app, id = g.rig.id, score = Math.round(this.score);
    this.state = "done"; this.mult = 1; this.chain = 0;
    let was = 0, best = false;
    if (a.save) { const all = a.save.freestyle || (a.save.freestyle = {}); was = all[id] ? all[id].score : 0; best = score > was; if (best) { all[id] = { score, crushed: this.crushed }; a.persist && a.persist(); } }
    if (g.net) g.net.event("conquer", { text: "Freestyle " + score.toLocaleString("en-US") });
    const s = this.card; s.innerHTML = ""; s.append(el("h4", null, "Freestyle · " + g.rig.name), el("p", "a-final", score.toLocaleString("en-US")));
    s.append(el("p", "win", best ? (was ? "A new best in this rig, up from " + was.toLocaleString("en-US") + "." : "Your first score in this rig.") : "Your best in this rig: " + was.toLocaleString("en-US") + "."));
    // the run's tricks, the biggest first
    const sum = new Map(); for (const [n, p] of this.list) { const k = n.replace(/, \d+ turns$/, "").replace(/^\d+ spin$/, "Spin"), e = sum.get(k) || [0, 0]; e[0]++; e[1] += p; sum.set(k, e); }
    const rows = el("div", "rows a-rows"); [...sum].sort((x, y) => y[1][1] - x[1][1]).slice(0, 6).forEach(([n, e]) => rows.append(el("b", null, n + (e[0] > 1 ? " × " + e[0] : "")), el("span", null, e[1].toLocaleString("en-US"))));
    if (sum.size) s.append(rows); else s.append(el("p", null, "No tricks landed. Hit the ramps with some speed, or spin it round on the floor."));
    s.append(el("p", "sub", "Tap to close. Start runs it again."));
    s.hidden = false; g.sound.click && g.sound.click(); this._pyro(); this._keys(); this._board(true);
    this._cheer(0.3 + score / 14000 + (best ? 0.15 : 0));
  }
  dispose() {
    if (this.w.props === this) this.w.props = null;
    this.fans?.dispose();
    if (this.crowd) this.crowd.dispose();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); for (const m of this.mats) m.dispose(); for (const t of this.texs) t.dispose(); this.group.removeFromParent();
    for (const e of [this.bar, this.call, this.card]) if (e) e.remove();
    if (this.g.hud && this.g.hud.root) this.g.hud.root.classList.remove("is-arena");
  }
}
