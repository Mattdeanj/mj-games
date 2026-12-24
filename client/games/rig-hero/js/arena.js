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

const RUN = 90;                           // a freestyle run, seconds
const WALL_SLOPE = 1.9, WALL_TOP = 10;    // the bank at the floor's edge: rise per metre out, and where it stops, m
const BANK = 1.3;                         // how much of that bank is drawn before the stands start, m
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
const PAINT = [0xb3261e, 0x2b59c3, 0xe8e4d8, 0x2f8f4e, 0xe0a33a, 0x6d6f73, 0x7a3fa0, 0x1f1f22, 0xd8642a, 0x3aa6b9];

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
    const A = this.w.meta.arena; this.a = A.floor[0]; this.b = A.floor[1]; this.r = A.floor[2]; this.y0 = A.y;
    this.props = []; this.cars = []; this.grid = new Map();
    this.state = "free"; this.t = RUN; this.score = 0; this.mult = 1; this.chain = 0; this.list = []; this.crushed = 0;
    this.air = null; this.land = null; this.wheelie = null; this.nose = null; this.donut = null; this.bike = null; this.outT = 0; this.downT = 0;
    this._f = [0, 0, -1]; this._u = [0, 1, 0]; this._r = [1, 0, 0]; this._have = false;
    this._layout();
    this.w.props = this;
    this._build();
  }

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
  _build() {
    const g = this.group = new THREE.Group(); this.g.scene.add(g); this.mats = []; this.texs = [];
    let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tex = (w, h, draw, rep) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; this.texs.push(t); return t; };
    const mat = p => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, p)); this.mats.push(m); return m; };
    const y0 = this.y0, low = this.g.settings.quality === "low";

    // --- dirt: the ramps and mounds, from the same heights the physics reads
    const dirtT = tex(256, 256, (x, w, h) => {
      x.fillStyle = "#6b5138"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const v = R(); x.fillStyle = v < 0.5 ? "rgba(48,34,22,.35)" : "rgba(150,118,84,.3)"; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
      for (let i = 0; i < 26; i++) { x.strokeStyle = "rgba(40,28,18,.28)"; x.lineWidth = 3 + R() * 5; x.beginPath(); const yy = R() * h; x.moveTo(0, yy); x.bezierCurveTo(w * 0.3, yy + (R() - 0.5) * 30, w * 0.7, yy + (R() - 0.5) * 30, w, yy); x.stroke(); }
    });
    const dirt = mat({ map: dirtT, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pos = [], uv = [], idx = [];
    const sheet = (us, vs, at) => {
      const b = pos.length / 3, nu = us.length, nv = vs.length;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at(us[i], vs[j]); pos.push(q[0], y0 + q[1] + 0.02, q[2]); uv.push(q[0] / 5, q[2] / 5); }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = b + j * nu + i, c = a + nu; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    };
    const dense = K => { const o = []; for (let i = 0; i < K.length; i++) { if (i) { const d = K[i][0] - K[i - 1][0], n = Math.ceil(d / 1.5); for (let k = 1; k < n; k++) o.push(K[i - 1][0] + d * k / n); } o.push(K[i][0]); } return o; };
    for (const p of this.props) {
      if (p.kind === "dirt") sheet(dense(p.P), dense(p.Q), (u, v) => [p.x + u * p.c - v * p.s, interp(p.P, Math.min(p.u1 - 1e-4, Math.max(p.u0 + 1e-4, u))) * interp(p.Q, Math.min(p.v1 - 1e-4, Math.max(p.v0 + 1e-4, v))), p.z + u * p.s + v * p.c]);
      else if (p.kind === "mound") { const rs = [], as = []; for (let i = 0; i <= 8; i++) rs.push(p.R * i / 8); for (let i = 0; i <= 20; i++) as.push(TAU * i / 20);
        sheet(rs, as, (r, a) => { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; return [x, Math.max(this._h(p, x, z), Math.min(WALL_TOP, Math.max(0, this.out(x, z)) * WALL_SLOPE)), z]; }); }
    }
    { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, dirt); m.material.side = THREE.DoubleSide; m.castShadow = !low; m.receiveShadow = true; g.add(m); }

    // --- cars and buses: one shape each, drawn many times; a crushed one is the same shape pressed flat
    const merge = parts => {
      const P = [], N = [], C = [];
      for (const [geo, col] of parts) { const q = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(col); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) C.push(c.r, c.g, c.b); geo.dispose(); if (q !== geo) q.dispose(); }
      const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return o;
    };
    const box = (w, h, d, x, y, z, taper = 0, shift = 0) => { const q = new THREE.BoxGeometry(w, h, d), a = q.attributes.position; if (taper) for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * (1 - taper * 0.5)); a.setZ(i, a.getZ(i) * (1 - taper) + shift); } q.translate(x, y, z); return q; };
    const wheel = (x, y, z, r, w) => { const q = new THREE.CylinderGeometry(r, r, w, 12); q.rotateZ(Math.PI / 2); q.translate(x, y, z); return q; };
    const WHITE = 0xffffff, GLASS = 0x10151a, TYRE = 0x0c0c0d, CHROME = 0x8f949a;
    const carGeo = merge([
      [box(1.78, 0.52, 4.4, 0, 0.53, 0), WHITE], [box(1.7, 0.56, 2.1, 0, 1.1, 0.1, 0.22, 0.05), WHITE], [box(1.66, 0.3, 1.5, 0, 1.12, 0.12, 0.12, 0.03), GLASS], [box(1.36, 0.32, 2.0, 0, 1.11, 0.1, 0.24, 0.05), GLASS],
      [box(1.62, 0.1, 0.06, 0, 0.6, -2.21), CHROME], [box(1.62, 0.1, 0.06, 0, 0.6, 2.21), CHROME], [box(1.8, 0.12, 4.44, 0, 0.3, 0), 0x1a1a1c],
      ...[[-0.84, -1.4], [0.84, -1.4], [-0.84, 1.35], [0.84, 1.35]].map(([x, z]) => [wheel(x, 0.33, z, 0.33, 0.22), TYRE]),
    ]);
    const busGeo = merge([
      [box(2.44, 2.35, 11, 0, 1.72, 0), WHITE], [box(2.46, 0.62, 9.6, 0, 2.05, 0.4), GLASS], [box(2.3, 0.7, 0.06, 0, 2.0, -5.5), GLASS], [box(2.46, 0.14, 11.02, 0, 1.2, 0), 0x18181a],
      [box(2.2, 0.5, 0.9, 0, 0.8, -5.6), WHITE],
      ...[[-1.1, -3.9], [1.1, -3.9], [-1.1, 3.4], [1.1, 3.4]].map(([x, z]) => [wheel(x, 0.5, z, 0.5, 0.3), TYRE]),
    ]);
    const paintM = mat({ vertexColors: true, roughness: 0.42, metalness: 0.35 });
    const cars = this.cars.filter(p => p.kind === "car"), buses = this.cars.filter(p => p.kind === "bus");
    this.carMesh = new THREE.InstancedMesh(carGeo, paintM, cars.length); this.busMesh = new THREE.InstancedMesh(busGeo, paintM, buses.length);
    cars.forEach((p, i) => { p.im = this.carMesh; p.ii = i; this.carMesh.setColorAt(i, new THREE.Color(p.paint)); });
    buses.forEach((p, i) => { p.im = this.busMesh; p.ii = i; this.busMesh.setColorAt(i, new THREE.Color(0xe7b416)); });
    for (const m of [this.carMesh, this.busMesh]) { m.castShadow = !low; m.receiveShadow = true; m.frustumCulled = false; g.add(m); }
    this._M = new THREE.Matrix4(); this._Q = new THREE.Quaternion(); this._S = new THREE.Vector3(); this._V = new THREE.Vector3(); this._Y = new THREE.Vector3(0, 1, 0);
    for (const p of this.cars) { p.lean = (R() - 0.5) * 0.16; this._carAt(p); }

    // --- the container deck
    { const t = tex(256, 128, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 8) { x.fillStyle = "rgba(0,0,0,.22)"; x.fillRect(i, 0, 3, h); x.fillStyle = "rgba(255,255,255,.2)"; x.fillRect(i + 4, 0, 2, h); } x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(0, 0, w, 5); x.fillRect(0, h - 6, w, 6); });
      t.repeat.set(3, 1);
      [0x9c2f22, 0x1f5c8a, 0x2f6b3d].forEach((c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.6, 2.42), mat({ map: t, color: c, roughness: 0.6, metalness: 0.4 })); m.position.set(this.deck.x, y0 + 1.3, this.deck.z + (i - 1) * 2.44); m.castShadow = !low; m.receiveShadow = true; g.add(m); }); }

    // --- the edge of the floor: points round it, each with the way out from it
    const ring = []; { let s = 0, lx = null, lz = 0;
      const cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (let q = 0; q < 4; q++) for (let k = 0; k <= 12; k++) { const a = (q + k / 12) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a), x = cs[q][0] * (this.a - this.r) + nx * this.r, z = cs[q][1] * (this.b - this.r) + nz * this.r;
        // the long straights get points of their own, so the stands' lighting does not stretch across them
        if (lx !== null) { const d = Math.hypot(x - lx, z - lz), n = Math.max(1, Math.round(d / 9)); for (let i = 1; i < n; i++) { ring.push({ x: lx + (x - lx) * i / n, z: lz + (z - lz) * i / n, nx, nz, s: s + d * i / n }); } s += d; }
        ring.push({ x, z, nx, nz, s }); lx = x; lz = z; }
      const f = ring[0], d = Math.hypot(f.x - lx, f.z - lz); ring.push({ x: f.x, z: f.z, nx: f.nx, nz: f.nz, s: s + d }); this.ringLen = s + d; }
    const strip = (d0, h0, d1, h1, m, uLen, vRep = 1) => {
      const n = ring.length, P = new Float32Array(n * 6), U = new Float32Array(n * 4), I = [], reps = Math.max(1, Math.round(this.ringLen / uLen));
      ring.forEach((p, i) => { P.set([p.x + p.nx * d0, y0 + h0, p.z + p.nz * d0, p.x + p.nx * d1, y0 + h1, p.z + p.nz * d1], i * 6); const u = p.s / this.ringLen * reps; U.set([u, 0, u, vRep], i * 4); if (i) { const a = (i - 1) * 2, b = i * 2; I.push(a, a + 1, b, b, a + 1, b + 1); } });
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(U, 2)); geo.setIndex(I); geo.computeVertexNormals();
      const me = new THREE.Mesh(geo, m); me.receiveShadow = true; g.add(me); return me;
    };
    const side = { side: THREE.DoubleSide };
    // the concrete bank the physics has at the edge, then the stands' front wall with its banner
    const conc = tex(128, 128, (x, w, h) => { x.fillStyle = "#8d8b86"; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = R() < 0.5 ? "rgba(60,60,58,.25)" : "rgba(200,198,190,.2)"; x.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); } x.fillStyle = "rgba(30,30,30,.5)"; x.fillRect(0, 0, 2, h); x.fillStyle = "#c8201c"; x.fillRect(0, h - 14, w, 6); });
    const bankTop = BANK * WALL_SLOPE;
    strip(0, 0, BANK, bankTop, mat(Object.assign({ map: conc, roughness: 0.85 }, side)), 3);
    const banner = tex(1024, 128, (x, w, h) => {
      x.fillStyle = "#14110d"; x.fillRect(0, 0, w, h); x.fillStyle = "#e0a33a"; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8);
      x.font = "700 74px 'Barlow Condensed', system-ui, sans-serif"; x.textBaseline = "middle"; x.textAlign = "center";
      x.fillStyle = "#f2efe6"; x.fillText("FREESTYLE", w * 0.25, h / 2 + 3); x.fillStyle = "#e0a33a"; x.fillText("RIG HERO", w * 0.75, h / 2 + 3);
      x.fillStyle = "#c8201c"; for (const cx of [0.02, 0.5, 0.98]) { x.beginPath(); x.arc(w * cx, h / 2, 13, 0, TAU); x.fill(); }
    });
    strip(BANK, bankTop, BANK, bankTop + 1.5, mat(Object.assign({ map: banner, roughness: 0.7, emissive: 0xffffff, emissiveMap: banner, emissiveIntensity: 0.25 }, side)), 28);
    // the stands: rows of people, an aisle every so often
    const crowd = tex(512, 512, (x, w, h) => {
      x.fillStyle = "#1d2126"; x.fillRect(0, 0, w, h);
      const cols = ["#d94a3a", "#e8e2d2", "#3b6fd1", "#e0a33a", "#2e9a57", "#f0f0f0", "#7d4bb0", "#22262b", "#e67a2e", "#49b3c4", "#c9c2b0", "#8c2b2b"], rows = 16, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        x.fillStyle = "#2a3038"; x.fillRect(0, r * rh, w, 4);
        for (let i = 0; i < 28; i++) { if (R() < 0.12) continue; const cx = (i + 0.5) * w / 28 + (R() - 0.5) * 4, c = cols[(R() * cols.length) | 0];
          x.fillStyle = c; x.fillRect(cx - 6, r * rh + 13, 12, rh - 14); x.fillStyle = ["#e2b796", "#c58c63", "#8a5a3c", "#f0cdb0"][(R() * 4) | 0]; x.beginPath(); x.arc(cx, r * rh + 10, 4.6, 0, TAU); x.fill(); }
      }
      x.fillStyle = "#3a4048"; x.fillRect(0, 0, 14, h);
    });
    const D1 = 27, H1 = 16;
    strip(BANK, bankTop + 1.5, D1, H1, mat(Object.assign({ map: crowd, roughness: 0.95, emissive: 0xffffff, emissiveMap: crowd, emissiveIntensity: 0.12 }, side)), 14, 2);
    // the back of the stands, down to the ground outside, and a rail along the top
    const steel = tex(64, 64, (x, w, h) => { x.fillStyle = "#3a4048"; x.fillRect(0, 0, w, h); x.fillStyle = "#2c3138"; x.fillRect(0, 0, 4, h); x.fillRect(0, 0, w, 3); x.fillStyle = "#4a515a"; x.fillRect(30, 0, 2, h); });
    strip(D1, H1 + 1.2, D1 + 1.5, -3, mat(Object.assign({ map: steel, roughness: 0.7, metalness: 0.3 }, side)), 6, 4);
    strip(D1 - 0.05, H1, D1, H1 + 1.2, mat(Object.assign({ color: 0xe0a33a, roughness: 0.6 }, side)), 10);

    // --- light towers round the top, and the scoreboard over the far side
    const pole = mat({ color: 0x6f757c, roughness: 0.5, metalness: 0.6 }), lamp = mat({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 2.2, roughness: 0.4 }), dark = mat({ color: 0x16181b, roughness: 0.6 });
    for (let k = 0; k < 8; k++) {
      const p = ring[Math.round((k + 0.5) / 8 * (ring.length - 1))], x = p.x + p.nx * (D1 + 3), z = p.z + p.nz * (D1 + 3), t = new THREE.Group(); t.position.set(x, y0, z); t.rotation.y = Math.atan2(-p.nx, -p.nz);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 34, 8), pole); c.position.y = 15; t.add(c);
      const back = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 0.4), dark); back.position.set(0, 32.5, 0); back.rotation.x = 0.35; t.add(back);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.1), lamp); b.position.set((i - 1.5) * 1.6, 32.5 + (j - 0.5) * 1.5, 0.28 + (j - 0.5) * -0.5); b.rotation.x = 0.35; t.add(b); }
      g.add(t);
    }
    { const c = this.boardC = document.createElement("canvas"); c.width = 512; c.height = 192; this.boardX = c.getContext("2d");
      const t = this.boardT = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.texs.push(t);
      const m = mat({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.5 });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), m); b.position.set(0, y0 + H1 + 8, -(this.b + D1 + 1)); g.add(b);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(25, 10, 0.6), dark); fr.position.set(0, y0 + H1 + 8, -(this.b + D1 + 1.4)); g.add(fr);
      for (const sx of [-9, 9]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, H1 + 6, 0.8), pole); leg.position.set(sx, y0 + (H1 + 6) / 2 - 2, -(this.b + D1 + 1.6)); g.add(leg); } }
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
    root.append(bar, this.call, this.card); root.classList.add("is-arena");
    // nothing to follow here: the orange line and the trail's gates go, and Back to trail becomes a way back onto the wheels
    if (g.markers && g.markers.group) g.markers.group.visible = false;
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
  // Set the rig down on its mark at the west end, facing the mound.
  stage() {
    const g = this.g, v = g.veh;
    v.place(-52, 0, Math.PI / 2); v.winch = null; v.strap = null; v.push = null; v.steer = 0; v.rearSteer = 0; v.man = null;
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
    if (this.call) { const c = this.call; c.innerHTML = ""; c.append(el("b", null, name), el("span", null, "+" + got.toLocaleString("en-US"))); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
    const g = this.g; g.sound.click && g.sound.click(); if (big) this._pyro();
    if (g.net && big) g.net.event("conquer", { text: name });
    this._keys();
  }
  // Flame pots at the four corners of the floor answer a big trick.
  _pyro() {
    const P = this.g.parts; if (!P || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 26; i++) P.emit(sx * (this.a - 20) + (Math.random() - 0.5), this.y0 + 0.4, sz * (this.b - 9) + (Math.random() - 0.5), (Math.random() - 0.5) * 1.6, 9 + Math.random() * 9, (Math.random() - 0.5) * 1.6, 1, 0.5 + Math.random() * 0.35, 0.12, 0.9, 0.5 + Math.random() * 0.5, 0.7 + Math.random() * 0.6, 6, 1.4);
  }
  update(dt) {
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
    if (this.helloT > 0) { this.helloT -= dt; if (this.helloT <= 0 && this.state === "free") g.hud.say(g.rig.id === "grave-digger" ? "Free driving. Press Start for a " + RUN + " second freestyle run: air, flips, wheelies, donuts and crushed cars all score." : "Free driving. Press Start for a " + RUN + " second freestyle run. Grave Digger (Garage, More) is built for this.", 8); }
    // the clock
    if (this.state === "ready" && Math.abs(g.inp ? g.inp.drive : 0) > 0.05) { this.state = "run"; this._keys(); }
    if (this.state === "run") { this.t -= dt; if (this.t <= 0) { this.t = 0; this.state = "over"; this.overT = 0; } }
    // time is up: whatever is in the air may still land and count, then the card
    if (this.state === "over") { this.overT += dt; if ((!this.air && !this.land && this.overT > 0.3) || this.overT > 5) this._finish(); }
    if (this.chain > 0) { this.chain -= dt; if (this.chain <= 0 && this.mult > 1) { this.mult = 1; this._keys(); } }

    // air: from all four wheels leaving the ground to the landing, judged a moment after it
    // the body on the ground is not air: on its side or its roof that is a crash, the right way up it is a hard landing
    const body = v.bodyAt >= 0 && v.time - v.bodyAt < 0.08, down = body && u[1] < 0.4;
    if (down && this.air) { if (this.air.t > 0.8) { this.chain = 0; this.mult = 1; this._keys(); g.hud.say("That one did not land on its wheels.", 2.5); } this.air = null; }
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
        } else if (a.t > 0.8) { this.chain = 0; this.mult = 1; this._keys(); g.hud.say("That one did not land on its wheels.", 2.5); }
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
    this.outT = this.out(v.p[0], v.p[2]) > 3.2 ? this.outT + dt : 0;
    this.downT = u[1] < 0.2 && v.speed < 1.5 && !this.air ? this.downT + dt : 0;
    if (this.outT > 0.6 || this.downT > 2.2 || v.p[1] < this.y0 - 20) { this.outT = 0; this.downT = 0; this.upright(); }
    if (this.timeEl && this.state === "run") this.timeEl.textContent = this._clock();
    this._board();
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
  }
  dispose() {
    if (this.w.props === this) this.w.props = null;
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) m.dispose(); for (const t of this.texs) t.dispose(); this.group.removeFromParent();
    for (const e of [this.bar, this.call, this.card]) if (e) e.remove();
    if (this.g.hud && this.g.hud.root) this.g.hud.root.classList.remove("is-arena");
  }
}
