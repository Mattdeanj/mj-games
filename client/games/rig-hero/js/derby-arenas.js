// The arenas of a demolition derby, as the physics, the rules and the computer's drivers know them: what stands in the pit, what moves, what
// a shell cannot go through. Nothing is drawn here (js/derby-yard.js does that from the same numbers), so Node can play whole heats in them.
//
//  - Every arena is the same pit, some of them inside the same stands, the others out in the open on ground raised over the stadium's (BASE). Its middle (9 m round) is free of walls and its two ends are open, so that every way to
//    win (js/derby-games.js) can be played in every arena.
//  - props: shapes a wheel drives over (ramps, mounds, old cars that give way). solids: boxes nothing gets through, standing or moving.
//  - What moves goes by the heat's own clock and nothing else, so it is in the same place in every game of a room.
import { ROCK, MUD, ICE, ASPHALT, BED, GRAVEL, SAND } from "./surfaces.js";
import { crash, local, turnIn } from "./derby-core.js";

export const PIT = [38, 25, 13];                 // the pit: half its length, half its width, the round of its corners, m
const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), TAU = Math.PI * 2;
function interp(K, t) { const n = K.length; if (t <= K[0][0] || t >= K[n - 1][0]) return 0; for (let i = 1; i < n; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1); } return 0; }
// an old car, from the side and across (as in js/arena.js)
const CAR_P = [[-0.97, 0], [-0.74, 1], [0.74, 1], [0.97, 0]], CAR_Q = [[-2.25, 0], [-2.1, 0.74], [-0.95, 0.8], [-0.55, 1.38], [0.75, 1.38], [1.2, 0.82], [2.1, 0.76], [2.25, 0]];
const PAINT = [0xb3261e, 0x2b59c3, 0xe8e4d8, 0x2f8f4e, 0xe0a33a, 0x6d6f73, 0x7a3fa0, 0x2a6f7d, 0xd8642a, 0x3aa6b9];

// Mud: how far it reaches from the middle, and how deep a rig sinks in it, m. The banks: how far in from the wall they start, and how high they get.
export const MUD_HOLE = [13, 9, 0.28], BANK = [10, 1.5];
// The rams: half their width, how far they come out, m. In a turn of TURN seconds each: the lights, out, held, back in. The first waits for QUIET s.
export const RAM = { w: 3, reach: 11, h: 2, warn: 1.6, out: 0.95, hold: 0.9, back: 2.4, turn: 11.5, quiet: 5 };
// The closing walls: seconds before they move, seconds until they are as far in as they go, and how big the pit is then. Where wrecked rigs come
// back, or a wave does, they go in and out instead, less far.
export const SQUEEZE = { wait: 30, over: 85, tight: [15, 11.5, 7], breathe: 70, loose: [24, 16.5, 9] };
// How far over the stadium's ground the floor of each arena in the open is, m: the street is that far under the roof, the sea under the deck.
export const BASE = { roof: 14, carrier: 12, lake: 4, volcano: 3, quarry: 5, coliseum: 0.6 };
// Where there is nothing at the edge to stop you: [from x, to x, which long side (1: z > 0)], over the length of it.
const GAPS = { roof: [[-23, -7, 1], [7, 23, 1], [-23, -7, -1], [7, 23, -1]], carrier: [[-25, 9, 1], [-25, 25, -1]] };
// The ice: where it gives way (x, z, how wide), in this order. The first after FIRST s, then one every EVERY s; it cracks for WARN s before. Where wrecked rigs
// come back each hole freezes over again after OPEN s. The water under it is DEEP m.
export const HOLES = [[-21, -13, 4.6], [20, 12.5, 4.8], [1, 18, 4.4], [-1, -18, 4.4], [22, -12, 4.5], [-20, 13, 4.7], [13.5, -18.5, 3.8], [-12, 18, 4], [12.5, 17, 4], [-12.5, -17.5, 3.8], [17.5, 0, 4], [-17.5, 1, 4]];
export const THAW = { first: 30, every: 12, warn: 4, open: 42, turn: 126, deep: 3 };
// The lava: when it starts to come in, for how long, how far; and how far it goes in and out where wrecked rigs come back.
export const LAVA = { wait: 25, over: 120, far: 14, breathe: 60, near: 5, burn: 8, kill: 7 };
// The quarry: two deep pools beside a causeway that only just stands out of the water. [half as long, half as wide, how far its middle is from the causeway's], m
export const POOL = { a: 19, b: 11, z: 20.5, deep: 3.2, wade: 0.2, sea: 0.25 };
// A pillar: half as thick, how high, how hard it must be hit (m/s, for a rig of 2 t), and how long it takes to fall.
export const PILLAR = { r: 0.75, h: 6.2, push: 4.5, fall: 1.15, hurt: 34 };
const HURT = 0.7, RAM_HURT = 0.85, BOUNCE = 0.18, RUB = 0.3;

export class Yard {
  // full: [half the length, half the width, the round of the corners] of the pit; back: wrecked rigs come back in this game
  constructor(id, full, ground, back = false) {
    this.id = id; this.full = full.slice(); this.base = BASE[id] || 0; this.open = id in BASE; const y0 = this.y0 = ground + this.base; this.gaps = GAPS[id] || null; this.sea = id === "carrier" ? ground + 1.4 : id === "lake" ? y0 - 0.3 : id === "quarry" ? y0 - POOL.sea : null; this.k = 0; this.fallen = []; this.back = back; this.props = []; this.solids = []; this.avoid = []; this.cars = []; this._spots = new Map(); this.t = 0; this._lay();
  }
  _dirt(x, z, rot, len, h, wide) { this._prop({ kind: "dirt", x, z, rot, surf: -1, P: [[0, 0], [len * 0.3, h * 0.2], [len * 0.65, h * 0.58], [len, h], [len + 0.5, h * 0.94], [len + 1.4, 0]], Q: [[-wide / 2 - 1.1, 0], [-wide / 2, 1], [wide / 2, 1], [wide / 2 + 1.1, 0]] }); }
  _prop(p) { p.c = Math.cos(p.rot || 0); p.s = Math.sin(p.rot || 0); p.k = 1; if (p.P) { p.u0 = p.P[0][0]; p.u1 = p.P[p.P.length - 1][0]; p.v0 = p.Q[0][0]; p.v1 = p.Q[p.Q.length - 1][0]; p.R = Math.hypot(Math.max(-p.u0, p.u1), Math.max(-p.v0, p.v1)); } this.props.push(p); return p; }
  // hw, hl: half its size along its own two axes; rot turns the first of them from x toward z
  _box(kind, x, z, rot, hw, hl, h, more) { const s = Object.assign({ kind, x, z, hw, hl, h, c: Math.cos(rot), s: Math.sin(rot), rot, vx: 0, vz: 0, on: true }, more); this.solids.push(s); return s; }
  _lay() {
    if (this.id === "jumps") {
      this._prop({ kind: "hill", x: 0, z: 0, R: 11, top: 5.5, H: 1.25, surf: -1 });
      for (const z of [-17.5, 17.5]) { const n = 4, span = n * 1.98, x0 = -span / 2, len = 5.2, h = 1.35; this._dirt(x0 - 0.5 - len - 1.4, z, 0, len, h, 5); this._dirt(-x0 + 0.5 + len + 1.4, z, Math.PI, len, h, 5); for (let i = 0; i < n; i++) this.cars.push(this._prop({ kind: "car", x: x0 + 0.99 + i * 1.98, z: z + (i % 2 ? 0.14 : -0.1), rot: i % 3 ? 0.03 : Math.PI - 0.02, surf: ROCK, P: CAR_P, Q: CAR_Q, min: 0.45, paint: PAINT[(i * 3 + (z > 0 ? 5 : 0)) % PAINT.length] })); this.avoid.push({ x: 0, z, hw: x0 * -1 + 0.4, hl: 2.4, c: 1, s: 0 }); }
    } else if (this.id === "yard") {
      const B = (x, z, rot, hl, paint) => this._box("steel", x, z, rot, 1.22, hl, 2.6, { paint });
      B(-15.5, -12, Math.PI / 2, 6.1, 0xa5301f); B(15.5, 12, Math.PI / 2, 6.1, 0x1d5f93); B(-15.5, 11.5, 0, 3.05, 0x2d7242); B(15.5, -11.5, 0, 3.05, 0xc07a1e); B(-22, 0, 0, 3.05, 0x6a4a8c); B(22, 0, 0, 3.05, 0x5d6167);
      for (const z of [-17, 17]) this._box("stack", 0, z, Math.PI / 2, 1, 2.3, 2.3, { paint: z });
    } else if (this.id === "crusher") {
      for (let i = 0; i < 6; i++) { const side = i % 2 ? 1 : -1, x = [-20, 20, 0, -20, 20, 0][i]; this._box("ram", x, side * 99, 0, RAM.w, 7, RAM.h, { side, i, ram: true, ext: 0, warn: false }); }
    }
    if (this.id === "roof") { for (const s of [-1, 1]) this._box("stairs", 15.5 * s, 13 * s, 0, 2.2, 1.7, 2.7, { side: s }); for (const s of [-1, 1]) this._box("vent", -15 * s, 12.5 * s, 0.5, 1.5, 1.1, 1.7, { side: s }); this._box("planter", 0, 18, 0, 3.4, 0.8, 1, {}); this._box("planter", 0, -18, 0, 3.4, 0.8, 1, {}); }
    if (this.id === "carrier") { this._box("jet", -17, 15, 0.5, 2.1, 5.6, 2.6, {}); this._box("jet", 15.5, -15, 0.35, 2.1, 5.6, 2.6, {}); this._box("tug", -16, -15.5, 1.2, 1.3, 2.3, 1.7, {}); }
    if (this.id === "coliseum") for (const [x, z] of [[-13, -11], [13, -11], [-13, 11], [13, 11], [0, -17.5], [0, 17.5], [-23, 0], [23, 0]]) this._box("pillar", x, z, 0, PILLAR.r, PILLAR.r, PILLAR.h, { n: this.solids.length, at: [x, z], down: null });
    if (this.id === "quarry") for (const s of [-1, 1]) this.avoid.push({ x: 0, z: s * POOL.z, hw: POOL.a - 3, hl: POOL.b - 1.5, c: 1, s: 0 });
    if (this.id === "lake") HOLES.forEach((H, i) => this.avoid.push({ x: H[0], z: H[1], hw: H[2] * 0.85, hl: H[2] * 0.85, c: 1, s: 0, on: false, hole: i }));
    if (this.id === "volcano") for (const [x, z, hw, hl, a] of [[-12.5, -12, 1.6, 2.3, 0.4], [12.5, 12, 1.8, 2.1, 1.1], [13, -12.5, 1.5, 1.9, 2], [-12, 12.5, 1.9, 1.5, 0.2]]) this._box("rock", x, z, a, hw, hl, 2.3, {});
    this.step(0);
  }
  // Everything that moves, t seconds into the heat; `pit` is the floor whose size goes with it.
  step(t, pit = null) {
    this.t = t; const was = this.size || this.full; if (this.fallen.length) this._pillars(t); if (this.id === "lake") for (const a of this.avoid) a.on = this.hole(a.hole) > -1.01;
    if (this.id === "crusher") for (const s of this.solids) {
      const u = t - RAM.quiet - s.i * RAM.turn / 6, p = u < 0 ? -1 : u % RAM.turn, a = RAM.warn, b = a + RAM.out, c = b + RAM.hold, d = c + RAM.back; s.warn = p >= 0 && p < b;
      const out = RAM.reach / RAM.out, back = RAM.reach / RAM.back; let e = 0, v = 0; if (p >= a && p < b) { e = (p - a) * out; v = out; } else if (p >= b && p < c) e = RAM.reach; else if (p >= c && p < d) { e = RAM.reach - (p - c) * back; v = -back; }
      s.ext = e; s.vz = -s.side * v; s.z = s.side * (this.full[1] + s.hl - e + 0.1); s.on = e > 0.05;
    }
    if (this.id === "squeeze") {
      const S = SQUEEZE, to = this.back ? S.loose : S.tight, k = t < S.wait ? 0 : this.back ? 0.5 - 0.5 * Math.cos((t - S.wait) / S.breathe * TAU) : Math.min(1, (t - S.wait) / S.over); this.size = this.full.map((q, i) => q + (to[i] - q) * k); this.moving = Math.abs(this.size[0] - was[0]) > 1e-6;
      if (pit) { pit.a = this.size[0]; pit.b = this.size[1]; pit.r = this.size[2]; }
    }
  }
  // How far the ice is open at each hole: below nothing it is cracking, 0 to 1 opening, 1 open water.
  hole(i, t = this.t) { const H = THAW; let u = t - H.first - i * H.every; if (this.back && u > H.turn) u = (u + H.warn) % H.turn - H.warn; if (u < -H.warn) return -9; if (u < 0) return u / H.warn; if (this.back && u > H.open) return Math.max(0, 1 - (u - H.open) / 5) || -9; return Math.min(1, u / 0.7); }
  // How far in from the edge the lava is, m.
  get lava() { const t = this.t - LAVA.wait; return t <= 0 ? 0 : this.back ? LAVA.near * (0.5 - 0.5 * Math.cos(t / LAVA.breathe * TAU)) : LAVA.far * Math.min(1, t / LAVA.over); }
  wob(x, z) { return 0.7 * Math.sin(x * 0.46 + 1) + 0.6 * Math.sin(z * 0.61 - x * 0.17); }
  molten(x, z) { return this.edge(x, z) + this.lava * 1.0 + (this.lava > 0.2 ? this.wob(x, z) * Math.min(1, this.lava / 3) : -0.4); }
  // Is there nothing to stop a rig at this part of the edge?
  gap(x, z) { if (!this.gaps) return false; for (const g of this.gaps) if (z * g[2] > 0 && x > g[0] && x < g[1]) return true; return false; }
  // How far into something nobody wants to drive into a point is, m, less than nothing for how far off it is: an edge with no wall, a hole in the ice, lava, deep water.
  shun(x, z) {
    if (this.gaps) { if (!this.gap(x, z)) return -99; return this.edge(x, z) + 1.2; }
    if (this.id === "volcano") return this.molten(x, z) + 0.6;
    if (this.id === "quarry") { const q = Math.hypot(x / POOL.a, (Math.abs(z) - POOL.z) / POOL.b); return (1 - q) * POOL.b - 1.2; }
    if (this.id === "lake") { let d = -99; for (let i = 0; i < HOLES.length; i++) if (this.hole(i) >= -1) { const H = HOLES[i]; d = Math.max(d, H[2] + 0.5 - Math.hypot(x - H[0], z - H[1])); } return d; }
    return -99;
  }
  // What the place does to a rig, once a step: over the edge, through the ice, burnt, under water. Only for rigs this game drives.
  danger(c, dt, t) {
    const v = c.veh, D = c.dmg, y = v.p[1] - v.cgH - this.y0; if (D.dead && !c.fell && !this.gaps) return;      // (a wreck thrown over an edge still falls clear of it)
    if (this.gaps) {
      const reach = v.L / 2, e = this.edge(v.p[0], v.p[2]); if (!c.fell && e > -0.3 && y < -0.25 && this.gap(v.p[0], v.p[2])) c.fell = true; c.hang = !c.fell && e > -reach && v.wheels.filter(w => !w.contact).length > 1 && Math.hypot(v.v[0], v.v[2]) < 1 && this.gap(v.p[0], v.p[2]) ? (c.hang || 0) + dt : 0;
      if (c.fell || c.hang > 2.5) { const s = Math.sign(v.p[2]); if (c.fell && e < reach + 0.6) { v.p[2] += s * Math.min(0.11, reach + 0.6 - e); if (v.v[2] * s < 3) v.v[2] = 3 * s; if (v.v[1] > 0) v.v[1] = 0; } else if (!c.fell) v.v[2] += s * 5 * dt; }      // (clear of the edge, so that nothing is left standing in the side of the building)
      if (y < -2.5) D.kill("Off the edge");
    } else if (v.tracks && v.tracks.clear > 1) return;
    else if (this.id === "lake") { if (y < -1.1 && (c.sunk = (c.sunk || 0) + dt) > 0.5) D.kill("Through the ice"); }
    else if (this.id === "quarry") { if (v.rig.swims) return; const over = this.sea - (v.p[1] - v.cgH) - (v.snorkel ? 1.9 : 0.85); c.sunk = over > 0 ? (c.sunk || 0) + dt : Math.max(0, (c.sunk || 0) - dt); if (c.sunk > 6) D.kill("Drowned"); }
    else if (this.id === "volcano") {
      let n = 0; for (const w of v.wheels) if (w.contact && this.molten(w.px, w.pz) > 0) n++; if (!n) { c.burnt = Math.max(0, (c.burnt || 0) - dt * 0.3); return; } const was = c.burnt || 0; c.burnt = was + dt * n / 4;
      if (Math.floor(was * 2) !== Math.floor(c.burnt * 2)) { D.take({ dmg: LAVA.burn, kind: "fire", at: [0, 0.3 - v.cgH, 0.2], dir: [0, 1, 0] }, t); if (c.burnt > 1.4) D.wheel(Math.floor(c.burnt * 2) % 4, 30); } if (c.burnt > LAVA.kill) D.kill("Melted down");
    }
  }
  // A pillar goes over, the way it was pushed. again: another game saw it.
  topple(n, dx, dz, t = this.t, again = false) {
    const s = this.solids[n]; if (!s || s.kind !== "pillar" || s.down) return false; const l = Math.hypot(dx, dz) || 1; let a = Math.atan2(dz / l, dx / l); const far = b => this.edge(s.at[0] + Math.cos(b) * PILLAR.h, s.at[1] + Math.sin(b) * PILLAR.h); for (let i = 1; i < 12 && far(a) > -0.6; i++) a += (i % 2 ? 1 : -1) * i * 0.28;
    s.down = { t, a, again }; this.fallen.push(s); return true;
  }
  _pillars(t) { for (const s of this.fallen) { const d = s.down; if (d.flat || t - d.t < PILLAR.fall) continue; d.flat = true; d.land = t; s.rot = d.a; s.c = Math.cos(d.a); s.s = Math.sin(d.a); s.hw = PILLAR.h / 2; s.hl = PILLAR.r * 0.9; s.h = 1.25; s.x = s.at[0] + s.c * (PILLAR.h / 2 + 0.3); s.z = s.at[1] + s.s * (PILLAR.h / 2 + 0.3); } }
  // How far a point is outside the full-size floor, less than nothing inside.
  edge(x, z) { const [a, b, r] = this.full, qx = Math.abs(x) - (a - r), qz = Math.abs(z) - (b - r); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r; }
  _h(p, x, z) {
    const dx = x - p.x, dz = z - p.z; if (p.kind === "hill") { const d = Math.hypot(dx, dz); return p.H * sm((p.R - d) / (p.R - p.top)); }
    const u = dx * p.c + dz * p.s, v = -dx * p.s + dz * p.c; return u <= p.u0 || u >= p.u1 || v <= p.v0 || v >= p.v1 ? 0 : interp(p.P, u) * interp(p.Q, v) * p.k;
  }
  // How high the ground stands at a point over the floor, and what it is made of (-1: the floor's own dirt).
  add(x, z) {
    let h = 0; this.top = null; if (this.open) { const e = this.edge(x, z); if (this.gaps && e > 0) return 0; h = this._floor(x, z, e); } for (const p of this.props) { if (Math.abs(x - p.x) > p.R || Math.abs(z - p.z) > p.R) continue; const q = this._h(p, x, z); if (q > h) { h = q; this.top = p; } }
    for (const s of this.solids) { if (!s.on || s.ram) continue; const dx = x - s.x, dz = z - s.z, u = Math.abs(dx * s.c + dz * s.s), v = Math.abs(-dx * s.s + dz * s.c); if (u < s.hw - 0.25 && v < s.hl - 0.25 && s.h > h) { h = s.h; this.top = s; } }
    if (this.id === "mud") { h = Math.max(h, BANK[1] * sm(1 + this.edge(x, z) / BANK[0])); const q = Math.hypot(x / MUD_HOLE[0], z / MUD_HOLE[1]); if (q < 1) h = -MUD_HOLE[2] * sm((1 - q) * 3); }
    return h;
  }
  // The floors in the open, from the stadium's ground up.
  _floor(x, z, e) {
    const B = this.base; if (this.id === "lake") { let d = 0; if (x * x + z * z < 1500) for (let i = 0; i < HOLES.length; i++) { const k = this.hole(i); if (k <= 0) continue; const H = HOLES[i], q = H[2] - Math.hypot(x - H[0], z - H[1]); if (q > 0) d = Math.max(d, THAW.deep * k * sm(q / 1.9)); } return B - d + 2.2 * sm(e / 2.5); }
    if (this.id === "volcano") { const m = this.molten(x, z); return B - 0.3 * sm(m / 1.2) + 4 * sm(e / 3); }
    if (this.id === "quarry") { const q = Math.hypot(x / POOL.a, (Math.abs(z) - POOL.z) / POOL.b), c = sm((27 - Math.abs(x)) / 3.5) * sm((19 - Math.abs(z)) / 4); return B - Math.max(POOL.wade * c, q < 1 ? POOL.deep * sm((1 - q) * 1.35) : 0) + 9 * sm(e / 3); }
    return B;
  }
  surf(x, z) { if (this.gaps) return this.edge(x, z) > 0 ? -1 : ASPHALT; if (this.id === "lake") return this.edge(x, z) > 0 ? -1 : ICE; if (this.id === "quarry") return this.add(x, z) < this.base - POOL.sea ? BED : GRAVEL; if (this.id === "volcano") return GRAVEL; if (this.id === "coliseum" && this.add(x, z) < 0.03) return -1; if (this.id === "mud" && Math.hypot(x / MUD_HOLE[0], z / MUD_HOLE[1]) < 0.95) return MUD; if (!this.props.length && !this.solids.length) return -1; const h = this.add(x, z); return h < 0.03 || !this.top ? -1 : this.top.kind === "dirt" || this.top.kind === "hill" ? -1 : ROCK; }
  // An old car gives way under a wheel. True while it does.
  press(wh, dt) { if (!this.cars.length || !wh.contact || !(wh.N > 2000)) return null; this.add(wh.px, wh.pz); const p = this.top; if (!p || !p.min || p.k <= p.min) return null; p.k = Math.max(p.min, p.k - dt * 1.5 * Math.min(1.6, wh.N / 9000)); return p; }

  // ------------------------------------------------------------ what is solid
  // Does the line from a to b (across the floor) go through a box that is `grow` bigger all round? How far along, 0 to 1, or -1.
  _cut(s, ax, az, bx, bz, grow) {
    const X = ax - s.x, Z = az - s.z, U = bx - ax, V = bz - az, o = [X * s.c + Z * s.s, -X * s.s + Z * s.c], d = [U * s.c + V * s.s, -U * s.s + V * s.c], H = [s.hw + grow, s.hl + grow]; let lo = 0, hi = 1;
    for (let k = 0; k < 2; k++) { if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o[k]) > H[k]) return -1; continue; } const p = (-H[k] - o[k]) / d[k], q = (H[k] - o[k]) / d[k]; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } return lo <= hi ? lo : -1;
  }
  // Is there a wall between two points ([x, y, z])? For shells, bullets and blasts.
  blocked(a, b) { for (const s of this.solids) { if (!s.on) continue; const u = this._cut(s, a[0], a[2], b[0], b[2], 0); if (u >= 0 && a[1] + (b[1] - a[1]) * u < this.y0 + s.h) return true; } return false; }
  // How far inside a box a point is, m, less than nothing outside them all: no camera stands there (js/replay.js).
  within(x, z) { let d = -99; for (const s of this.solids) { if (!s.on) continue; const X = x - s.x, Z = z - s.z, u = Math.abs(X * s.c + Z * s.s) - s.hw, v = Math.abs(-X * s.s + Z * s.c) - s.hl; d = Math.max(d, -Math.max(u, v)); } return d; }
  // Where to drive first on the way from (x, z) to (tx, tz): the corner of what is in between that makes the shortest way round, or null when
  // nothing is. r: half as wide as the rig.
  round(x, z, tx, tz, r, pit) {
    const grow = r + 0.5, L = this.solids.concat(this.avoid).filter(s => s.on !== false && !(s.ram && s.ext < 1)); let first = null, near = 2;
    for (const s of L) { if (this._cut(s, x, z, x, z, grow) >= 0 && this._cut(s, tx, tz, tx, tz, grow) >= 0) continue; const g = this._cut(s, x, z, x, z, grow) >= 0 || this._cut(s, tx, tz, tx, tz, grow) >= 0 ? 0 : grow, u = this._cut(s, x, z, tx, tz, g); if (u >= 0 && u < near) { near = u; first = s; } }
    if (!first) return null; let best = null, least = Infinity; const s = first;
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const u = i * (s.hw + grow + 0.5), v = j * (s.hl + grow + 0.5), px = s.x + u * s.c - v * s.s, pz = s.z + u * s.s + v * s.c; if (pit.out(px, pz) > -r) continue; let d = Math.hypot(px - x, pz - z) + Math.hypot(tx - px, tz - pz); for (const o of L) if (this._cut(o, x, z, px, pz, grow * 0.7) >= 0) d += 25; if (Math.hypot(px - x, pz - z) < 1.5) d += 12; if (d < least) { least = d; best = [px, pz]; } }
    return best;
  }
  // One rig against every box: pushed out, its speed into it taken away, and hurt by it as by the wall.
  collide(car, t, told) {
    if (!this.solids.length) return; const v = car.veh, m = v.m, hl = v.L / 2, hw = Math.max(v.rig.w / 2, v.halfTrack + 0.14), reach = Math.hypot(hl, hw);
    for (const s of this.solids) {
      if (!s.on || v.rig.slinger && !s.ram && s.kind !== "pillar") continue;      // (Kestrel climbs those: js/sling-sites.js, `arena`)
      if (v.rig.huge && s.h < 1.4) continue;      // (the giants step over a pillar that is down)
      const X = v.p[0] - s.x, Z = v.p[2] - s.z; if (Math.hypot(X, Z) > reach + Math.hypot(s.hw, s.hl) || v.p[1] - v.cgH > this.y0 + s.h - 0.5) continue;
      const a = Math.hypot(m[0], m[2]) || 1, b = Math.hypot(m[6], m[8]) || 1, R = [m[0] / a, m[2] / a], B = [m[6] / b, m[8] / b], U = [s.c, s.s], V = [-s.s, s.c], dot = (p, q) => p[0] * q[0] + p[1] * q[1]; let pen = Infinity, n = null, mine = false;
      for (const [q, own] of [[U, false], [V, false], [R, true], [B, true]]) { const d = X * q[0] + Z * q[1], o = hw * Math.abs(dot(R, q)) + hl * Math.abs(dot(B, q)) + s.hw * Math.abs(dot(U, q)) + s.hl * Math.abs(dot(V, q)) - Math.abs(d); if (o <= 0) { n = null; pen = -1; break; } if (o < pen - (own ? 0.05 : 0)) { pen = o; const g = d < 0 ? -1 : 1; n = [q[0] * g, q[1] * g]; mine = own; } }
      if (!n || pen <= 0) continue;
      // where they touch: the corners of one that are deepest in the other (both of them when it is flat against it)
      const C = mine ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [s.x + U[0] * s.hw * i + V[0] * s.hl * j, s.z + U[1] * s.hw * i + V[1] * s.hl * j]) : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [v.p[0] + R[0] * hw * i + B[0] * hl * j, v.p[2] + R[1] * hw * i + B[1] * hl * j]), g = mine ? 1 : -1, D = C.map(c => dot(c, n) * g), top = Math.max(...D); let x = 0, z = 0, k = 0; C.forEach((c, i) => { if (D[i] > top - 0.12) { x += c[0]; z += c[1]; k++; } }); x /= k; z /= k; const rx = Math.max(-reach, Math.min(reach, x - v.p[0])), rz = Math.max(-reach, Math.min(reach, z - v.p[2]));
      const go = Math.min(pen, 0.7); v.p[0] += n[0] * go; v.p[2] += n[1] * go; v.v[0] -= s.vx; v.v[2] -= s.vz; const vn = v.bump(rx * 0.7, rz * 0.7, n[0], n[1], BOUNCE, RUB); v.v[0] += s.vx; v.v[2] += s.vz;
      if (s.kind === "pillar" && !s.down && vn * Math.sqrt(v.mass / 2000) > PILLAR.push && this.topple(s.n, -n[0], -n[1], t) && this.told) this.told(s);
      if (vn < 2.5 || t - (car.wallT ?? -9) < 0.3) continue; car.wallT = t; const d = crash(vn, v.mass, Infinity, 0.5) * (s.ram && s.vz ? RAM_HURT : HURT); if (!d || !car.dmg) continue;
      const y = v.p[1] - v.cgH + 0.65, got = car.dmg.take({ dmg: d, kind: "wall", at: local(v, x, y, z), dir: turnIn(v, n[0], 0, n[1]) }, t); if (told && got) told({ a: car, vn, da: got, x, y, z, nx: n[0], nz: n[1], wall: true, ram: !!s.ram });
    }
  }
  // ------------------------------------------------------------ where rigs are set down
  // Is there room for a rig at a point, facing the middle?
  free(x, z) { if (this.shun(x, z) > -2.6) return false; for (const s of [...this.solids.filter(q => !q.ram), ...this.avoid]) if (s.on !== false && this._cut(s, x, z, x - x * 0.1, z - z * 0.1, 3) >= 0) return false; for (const p of this.props) if (p.kind !== "hill" && this._h(p, x, z) + this._h(p, x + 2, z) + this._h(p, x - 2, z) + this._h(p, x, z + 2) + this._h(p, x, z - 2) > 0.1) return false; return true; }
  // n places round the edge, as evenly as what stands there allows; k need not be whole (js/derby-core.js, `seats`).
  spot(k, n, pit) {
    const f = k - Math.floor(k), key = n + "|" + f.toFixed(3) + "|" + Math.round(pit.a); let L = this._spots.get(key);
    if (!L) { L = []; for (let i = 0; i < n; i++) { let got = null; for (let j = 0; j < 60 && !got; j++) { const a = Math.PI + (i + f) / n * TAU + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.06; let x = Math.cos(a) * (pit.a - 6), z = Math.sin(a) * (pit.b - 6); for (let q = 0; q < 30 && pit.out(x, z) > -4.5; q++) { x *= 0.97; z *= 0.97; } if (this.free(x, z) && !L.some(p => Math.hypot(p.x - x, p.z - z) < 5.5) || j === 59) got = { x, z, hd: Math.atan2(-x, z) }; } L.push(got); } this._spots.set(key, L); }
    return L[((Math.floor(k) % n) + n) % n];
  }
}
