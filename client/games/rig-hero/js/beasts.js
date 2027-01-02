// What an animal can do (the owner, 2026-12-31: "I would like to add a T-Rex and a raptor, like actual dinosaurs, into this game", and after them
// a hippo and a crocodile). Physics only: js/legs.js walks it, js/beast-model.js bends its skin, js/beast-ui.js has the keys, the dust and the sound.
//
// A rig with `beast: true` on its row (js/rigs.js) gets one of these as `veh.tool`, as a bulldozer has its blade (js/diggers.js). Vehicle.step works it
// once a step, whoever drives. A move runs its time (`act`), and lands at its moment on whoever is there: that goes on `events`, and the game deals with it.
//  - Teeth and feet are steel, as the derby's rules have it: they count with the Weapons switch off, as a bumper does.
//  - In a friend's game (`far`) the same move runs again from three numbers, so what it throws is thrown there too. Who is hurt is told by its own driver's game.
import { BEASTS } from "./beast-data.js";
import { DRAGON, DRAGON_POSES } from "./dragon-moves.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), smooth = t => t * t * (3 - 2 * t);
// A value that goes through points in time: [[when, what], ...]
export const key = (u, K) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u < K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * smooth((u - a[0]) / (b[0] - a[0])); } return K[K.length - 1][1]; };
// The same, but it does not stop at each of them: it goes through, as an arm or a back does. (Level at a point where it turns round.)
export const flow = (u, K) => { const n = K.length - 1; if (u <= K[0][0]) return K[0][1]; if (u >= K[n][0]) return K[n][1]; let i = 1; while (u >= K[i][0]) i++; const s = j => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]), m = j => { if (!j || j === n) return 0; const a = s(j - 1), b = s(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }, h = K[i][0] - K[i - 1][0], t = (u - K[i - 1][0]) / h, q = t * t, c = q * t; return (2 * c - 3 * q + 1) * K[i - 1][1] + (c - 2 * q + t) * h * m(i - 1) + (3 * q - 2 * c) * K[i][1] + (c - q) * h * m(i); };
const hit = (u, at) => u < at - 0.06 || u > at + 0.14 ? 0 : u < at ? (u - at + 0.06) / 0.06 : 1 - (u - at) / 0.14;
export const ROPE = 0.2;      // how much of its time a thrown rope is in the air
const KEEP = 0.6, AHEAD = ["bite", "pounce", "lunge", "roll", "charge", "toss", "swing", "rake", "scald", "fire", "lasso", "star"];      // how long a key pressed too early is remembered, s; the moves that are done with the front of it
const LOOK = 1.0, NECK = 3.6, FURY = 9;      // how far round it looks, rad, and how fast; how long a roar's anger lasts, s

export class Beast {
  constructor(veh) { this.v = veh; this.kind = "beast"; this.B = BEASTS[veh.rig.id]; this.moves = this.B.moves; this.near = null; this.far = false; this.hurt = 0; this.out = false; this.n = 0; this.events = []; this.reset(); }
  reset() { this.act = null; this.t = 0; this.cool = this.moves.map(() => 0); this.aim = null; this.yaw = this.pitch = 0; this.fury = 0; this.rush = 0; this.gain = 1; this.v.rush = 1; this.events.length = 0; this.hitOn = null; this.low = 0.5; this.up = 0; this.wish = null; }
  get busy() { return !!this.act; }
  get hits() { return 1; }
  guard() { return 1; }
  drop() {}
  sub() {}
  left(i) { return this.cool[i]; }
  // Begin a move. False if it is still at one, or has to wait.
  go(id) {
    const i = this.moves.findIndex(m => m.id === id), v = this.v, M = this.moves[i]; if (!M || this.act || this.cool[i] > 0 || this.out || !(v.m[4] > 0.45 || v.tracks.fly)) return false;
    if ((M.id === "pounce" || M.id === "leap") && !(v.tracks.up && v.tracks.up.length)) return false;
    if (v.tracks.on && !v.tracks.wings && M.id !== "leap" && M.id !== "swing") return false;      // (holding on to a building: js/facade.js)
    if (M.id === "kick" && !(v.tracks.up && v.tracks.up.length)) return false;
    if (M.id === "stomp" && !(v.tracks.stamp && v.tracks.stamp(M.hit[0] * M.T))) return false;
    this._begin(i); this.cool[i] = M.wait; return true;
  }
  // A key pressed by its own driver. Too early, while it is still at something or has to wait a moment more, is not lost: it does it as soon as it can (KEEP seconds).
  press(id) { if (this.go(id)) { this.wish = null; return true; } if (!this.out && this.moves.some(m => m.id === id)) this.wish = { id, t: KEEP }; return false; }
  // Where it turns its body, rad on the map, while it gathers itself for a move that needs its front end: to whoever it is for. Undefined at any other time. (Its own driver's only: `_walk` in js/game.js.)
  square() {
    const M = this.act, A = this.aim; if (!M || !A || !A[3] || !AHEAD.includes(M.id) || this.t > M.T * (M.hit[1] > M.hit[0] && M.id !== "pounce" && M.id !== "lunge" ? M.hit[1] : M.hit[0]) + 0.05) return undefined;
    const dx = A[0] - this.v.p[0], dz = A[2] - this.v.p[2], a = Math.atan2(dx, -dz); return Math.abs(wrap(a - this.v.heading())) < 2.1 ? a : undefined;
  }
  _begin(i) {
    const M = this.moves[i], v = this.v; this.act = M; this.t = 0; this.i = i; this.n = (this.n + 1) % 64; this.done = new Set(); this.hitOn = null; this.side = 1; if (M.quake) this.up = 1; if (v.tracks) v.tracks.stomped = null; this._say(M.id + "-go");
    this.off = false; const P = this._prey(M.reach || 9); this.prey = P && P.veh; if (P) { this.side = P.x < 0 ? 1 : -1; this.low = clamp((P.top - 0.9) / 2.4, 0, 1); } if (M.id === "swing" && !(P && Math.abs(P.x) > 2.5)) this.side = this.n & 1 ? 1 : -1;      // (which way the tail comes round, and how low the head goes)
    // a bite takes a step into it
    if (M.lunge && P && P.z < 0 && v.tracks.up && v.tracks.up.length && !this.far) { const m = v.m, l = Math.hypot(m[6], m[8]) || 1, gap = clamp(P.gap - 0.3, 0, 2.4) / 2.4, k = M.lunge * gap; v.v[0] -= m[6] / l * k; v.v[2] -= m[8] / l * k; }
  }
  _say(e, more) { if (this.events.length < 16) this.events.push({ e, ...more }); }
  // A rig in this one's own directions: x to the right, z back, and the nearest point of its box to (px, pz), seen from above.
  _on(o, px, pz) {
    const v = this.v, m = v.m, l = Math.hypot(m[6], m[8]) || 1, bx = m[6] / l, bz = m[8] / l, rx = bz, rz = -bx, wx = v.p[0] + rx * px + bx * pz, wz = v.p[2] + rz * px + bz * pz, q = o.m, dx = wx - o.p[0], dz = wz - o.p[2], a = clamp(dx * q[0] + dz * q[2], -o.rig.w / 2, o.rig.w / 2), b = clamp(dx * q[6] + dz * q[8], -o.L / 2, o.L / 2), X = o.p[0] + q[0] * a + q[6] * b, Z = o.p[2] + q[2] * a + q[8] * b, ex = X - v.p[0], ez = Z - v.p[2];
    return { veh: o, gap: Math.hypot(X - wx, Z - wz), x: ex * rx + ez * rz, z: ex * bx + ez * bz, at: [a, 0, b], p: [X, o.p[1] - o.cgH + Math.min(1.2, o.rig.roof * 0.5), Z], top: o.p[1] - o.cgH + o.rig.roof - (v.p[1] - v.cgH) };
  }
  // Where its mouth would close now, in its own directions
  _mouth() { const M = this.B.mouth; return [-Math.sin(this.yaw) * M.out, M.neck - Math.cos(this.yaw) * M.out]; }
  _others(tall = this.v.rig.huge ? 12 : 5) { const v = this.v; return (this.near ? this.near() : []).filter(o => o !== v && o.p[1] > -900 && Math.abs(o.p[1] - o.cgH - v.p[1] + v.cgH) < tall); }
  _prey(r = 9) { const [x, z] = this._mouth(); let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < r && (!best || q.gap < best.gap)) best = q; } return best; }
  step(dt) {
    const v = this.v; if (!v.m || !isFinite(v.p[0])) return; for (let i = 0; i < this.cool.length; i++) if (this.cool[i] > 0) this.cool[i] -= dt; if (this.fury > 0) this.fury -= dt; if (this.rush > 0) this.rush -= dt; v.rush = this.rush > 0 ? this.gain : 1;
    if (this.wish) { const w = this.wish; if ((w.t -= dt) <= 0 || this.go(w.id)) this.wish = null; }
    // the head goes to what it is after
    if (!this.far) { let y = 0, up = 0; const A = this.aim; if (A && !this.out) { const m = v.m, dx = A[0] - v.p[0], dy = A[1] - v.p[1], dz = A[2] - v.p[2], x = dx * m[0] + dy * m[1] + dz * m[2], h = dx * m[3] + dy * m[4] + dz * m[5], z = dx * m[6] + dy * m[7] + dz * m[8], r = Math.hypot(x, z); if (r > 1) { const a = Math.atan2(-x, -z); y = Math.abs(a) > 2.4 ? 0 : clamp(a, -LOOK, LOOK); up = clamp(Math.atan2(h - 1, r), -0.3, 0.25); } } this.yaw += clamp(y - this.yaw, -NECK * dt, NECK * dt); this.pitch += clamp(up - this.pitch, -2 * dt, 2 * dt); }
    // a giant that has leapt comes down: 1 is before it has left the ground, 2 is in the air
    if (this.up) { const n = this.v.tracks.up ? this.v.tracks.up.length : this.v.tracks.feet.filter(f => f.on).length; if (this.up === 1 && !n) { this.up = 2; } else if (this.up === 2 && n > 1) { this.up = 0; this._quake(0, -1, this.moves.find(m => m.quake).quake, 0.9); } }
    const M = this.act; if (!M) return; const was = this.t / M.T; this.t += dt; const u = this.t / M.T, [a, b] = M.hit, landing = a === b ? was < a && u >= a : u >= a && was < b; if (landing) this["_" + M.id](M, clamp((u - a) / ((b - a) || 1), 0, 1), dt); if (this.t >= M.T) { this.act = null; this.hitOn = null; }
  }
  _bite(M) { const [x, z] = this._mouth(); let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.near && q.top > 0.3 && (!best || q.gap < best.gap)) best = q; } this.hitOn = best && best.veh; this._say(best ? "bite" : "snap", best ? { ...best, power: (M.power || 1) * (this.fury > 0 ? 1.35 : 1) } : { p: this.spot(x, z) }); }
  // The tail comes round from one side to the other, and sweeps up whoever it meets on the way.
  _tail(M, k) { const T = this.B.tailAt, s = this.side; for (const o of this._others()) { if (this.done.has(o)) continue; const q = this._on(o, 0, T.z + T.r * 0.45), dz = q.z - T.z, r = Math.hypot(q.x, dz), a = Math.atan2(q.x, dz), from = -s * 1.9, now = from + s * 3.8 * k; if (r > T.r || (a - from) * s < -0.2 || (a - now) * s > 0.1 || q.top < 0.5) continue; this.done.add(o); this._say("tail", { ...q, side: s, power: 0.75 + 0.25 * clamp(r / T.r, 0, 1) }); } }
  _stomp(M) {
    const f = this.v.tracks.stomped; if (!f || this.done.has(f)) return; this.done.add(f); this._say("boom", { p: [f.x, f.y, f.z], surf: f.surf }); const v = this.v, m = v.m, l = Math.hypot(m[6], m[8]) || 1, dx = f.x - v.p[0], dz = f.z - v.p[2], x = (dx * m[8] - dz * m[6]) / l, z = (dx * m[6] + dz * m[8]) / l;
    for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.r) this._say("stomp", { ...q, from: [f.x, f.z], power: q.gap < 0.7 ? 1 : 0.55 * (1 - q.gap / M.r) }); }
  }
  // The ground shaken at (x, z) in its own directions: all within r metres are thrown up and outward, the more the nearer.
  _quake(x, z, r, power) { const p = this.spot(x, z), w = this.v.tracks.land || this.v.world, y = w && w.height ? w.height(p[0], p[2]) : p[1] - this.v.cgH; this._say("boom", { p: [p[0], y, p[2]], surf: w && w.surface ? w.surface(p[0], p[2]) : 0, big: r }); for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < r) this._say("stomp", { ...q, from: [p[0], p[2]], power: power * (q.gap < 2 ? 1.25 : 1 - 0.75 * q.gap / r) }); } }
  // Both fists into the ground ahead of it
  _pound(M) { this._quake(0, -M.out, M.r, 1); }
  // A fist swung across whoever is in front
  _swing(M) { const [x, z] = this._mouth(); let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.near && (!best || q.gap < best.gap)) best = q; } this.hitOn = best && best.veh; this._say(best ? "maul" : "snap", best ? { ...best, side: this.side, power: 1 } : { p: this.spot(x, z) }); }
  // The breath: a jet from the mouth the way the head looks, counted every `every` seconds on all it reaches. `sees(a, b)`: is nothing solid between (the game says).
  _scald(M, k, dt) {
    if (!this.off) { this.off = true; this.puff = 0; } this.puff -= dt; if (this.puff > 0) return; this.puff = M.every; const [x, z] = this._mouth(), from = this.spot(x * 0.8, z * 0.8, 1), way = this.yaw;
    for (const o of this._others()) { const q = this._on(o, x, z), dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz); if (d > M.r) continue; const a = Math.abs(wrap(Math.atan2(-dx, -dz) - way)), wide = M.wide + 1.6 / Math.max(2, d); if (d > 2.5 && a > wide || this.sees && !this.sees(from, q.p)) continue; this._say("scald", { ...q, power: 1 - 0.45 * d / M.r }); }
  }
  _roar(M) { this.fury = FURY; this._say("roar", { p: this.spot(0, this.B.mouth.neck - 2) }); for (const o of this._others()) { const d = Math.hypot(o.p[0] - this.v.p[0], o.p[2] - this.v.p[2]); if (d < M.r) { this._say("flinch", { veh: o, power: 1 - 0.6 * d / M.r }); if (M.push) this._say("push", { ...this._on(o, 0, 0), power: M.push / 7 * (1 - 0.55 * d / M.r) }); } } }
  // Off the ground, at whoever is ahead (or as far as it goes), and claws into them.
  _pounce(M) {
    const v = this.v, m = v.m, l = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / l, fz = -m[8] / l;
    if (!this.off) {      // the leap: as long in the air as it takes to get there
      this.off = true; if (this.far) return; const P = this.prey && this._on(this.prey, ...this._mouth()), on = P && P.z < 0.5; let x = fx * 6, z = fz * 6, y = 0; if (on) { x = P.p[0] - v.p[0] + this.prey.v[0] * 0.35; z = P.p[2] - v.p[2] + this.prey.v[2] * 0.35; y = this.prey.p[1] - this.prey.cgH + Math.min(1.2, this.prey.rig.roof * 0.6) - (v.p[1] - v.cgH); }
      const d = Math.hypot(x, z) || 1, T = clamp(d / 13, 0.34, 0.75), s = Math.min(17, d / T); v.v[0] = x / d * s; v.v[2] = z / d * s; v.v[1] = clamp(y / T + 4.9 * T, 2.4, 9); this._say("off"); return;
    }
    for (let i = 0; i < 3; i++) if (!this.far && !v.tracks.up.length) v.w[i] *= 0.94; if (this.done.size) return; let best = null; for (const o of this._others()) { const q = this._on(o, 0, -(v.a || 0.5)); if (q.gap < M.near && (!best || q.gap < best.gap)) best = q; } if (!best) return;
    this.done.add(best.veh); this.hitOn = best.veh; this._say("claw", { ...best, power: (M.power || 1) * (this.fury > 0 ? 1.35 : 1) }); if (!this.far) { v.v[0] = v.v[0] * 0.2 - fx * 1.5; v.v[2] = v.v[2] * 0.2 - fz * 1.5; v.v[1] = 2.6; }
  }
  // Jaws first, in one burst (the crocodile's); in water as on land.
  _lunge(M, k) {
    const v = this.v, m = v.m, l = Math.hypot(m[6], m[8]) || 1; let fx = -m[6] / l, fz = -m[8] / l;
    if (!this.off) { this.off = true; if (!this.far) { const P = this.prey && this._on(this.prey, ...this._mouth()); if (P && P.z < 0) { const x = P.p[0] - v.p[0], z = P.p[2] - v.p[2], d = Math.hypot(x, z) || 1; fx = x / d; fz = z / d; } const s = Math.max(M.speed, Math.hypot(v.v[0], v.v[2])); v.v[0] = fx * s; v.v[2] = fz * s; } }
    if (!this.far && !this.done.size) { const s = M.speed * (1 - 0.5 * k), c = Math.hypot(v.v[0], v.v[2]) || 1; if (c < s && c > 1) { v.v[0] *= s / c; v.v[2] *= s / c; } }
    if (this.done.size) return; const [x, z] = this._mouth(); let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.near && (!best || q.gap < best.gap)) best = q; }
    if (best) { this.done.add(best.veh); this.hitOn = best.veh; this._say("bite", { ...best, power: (M.power || 1) * (this.fury > 0 ? 1.35 : 1) }); if (!this.far) { v.v[0] *= 0.25; v.v[2] *= 0.25; } } else if (k > 0.97) { this.done.add(v); this._say("snap", { p: this.spot(x, z) }); }
  }
  // Clamped on, and round: the one it has hold of is worried and wrenched at every turn.
  _roll(M, k) {
    const v = this.v, [x, z] = this._mouth(); if (!this.off) { this.off = true; let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.near && (!best || q.gap < best.gap)) best = q; } this.turn = 0; this.hitOn = best && best.veh; this._say(best ? "clamp" : "snap", best ? { ...best, power: 0.5 } : { p: this.spot(x, z) }); if (!best) { this.t = Math.max(this.t, M.T * 0.86); return; } }
    const o = this.hitOn; if (!o) return; const q = this._on(o, x, z); if (q.gap > 2.6) { this.hitOn = null; this.t = Math.max(this.t, M.T * 0.86); return; } const n = Math.floor(k * M.turns + 0.35); if (n > this.turn) { this.turn = n; this._say("roll", { ...q, side: this.side, power: this.fury > 0 ? 1.3 : 1 }); }
    if (!this.far) { const g = clamp(q.gap - 0.3, -0.5, 1) * 3, m = v.m, l = Math.hypot(m[6], m[8]) || 1; for (const i of [0, 2]) v.v[i] += (o.v[i] - m[6 + i] / l * g - v.v[i]) * 0.25; }
  }
  // Head down and run: whoever is in the way is knocked there.
  _charge(M) {
    if (!this.off) { this.off = true; this.rush = M.lasts; this.gain = M.gain; } this.v.bolts = !this.done.size; if (this.done.size) return; const v = this.v, s = Math.hypot(v.v[0], v.v[2]), [x, z] = this._mouth(); for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap > M.near || q.z > 0 || s < 2.5) continue; this.done.add(o); this.hitOn = o; this.rush = 0; this._say("butt", { ...q, power: clamp(s / 9, 0.3, 1.15) }); return; }
  }
  _toss(M) { const [x, z] = this._mouth(); let best = null; for (const o of this._others()) { const q = this._on(o, x, z); if (q.gap < M.near && (!best || q.gap < best.gap)) best = q; } this.hitOn = best && best.veh; this._say(best ? "toss" : "snap", best ? { ...best, power: this.fury > 0 ? 1.25 : 1 } : { p: this.spot(x, z) }); }
  _leap(M) { this._say("off"); if (this.far || this.v.tracks.on && this.v.tracks.climb.spring(M)) return; const v = this.v, m = v.m, s = Math.hypot(v.v[0], v.v[2]), go = Math.max(M.on, s + 1.5), x = s > 1.5 ? v.v[0] / s : -m[6], z = s > 1.5 ? v.v[2] / s : -m[8]; v.v[0] = x * go; v.v[2] = z * go; v.v[1] = Math.max(0, v.v[1]) + M.up; }
  // The riders' (js/rider-data.js). Whoever is ahead within r: the one that is looked at, if it can be reached, or else the nearest.
  _ahead(r) { const A = this.aim && this.aim[3]; let best = null, top = 1e9; for (const o of this._others()) { const q = this._on(o, 0, -1.2); if (q.gap > r || q.z > -0.4 || Math.abs(q.x) > 1 + q.gap * 0.55) continue; const k = q.gap + Math.abs(q.x) * 0.6 - (o === A ? 6 : 0); if (k < top) { top = k; best = q; } } return best; }
  // The rope: thrown at once, round them a moment later, and then the horse sits back on it and hauls, four times.
  _lasso(M, k) {
    if (!this.off) { this.off = true; this.turn = 0; const P = this._ahead(M.reach); this.hitOn = P && P.veh; this._say("throw", { p: this.spot(0, -1, 1) }); return; } const o = this.hitOn; if (!o || k < ROPE) return;
    const q = this._on(o, 0, -1.2); if (q.gap > M.reach + 4) { this.hitOn = null; return; } if (!this.turn) { this.turn = 1; this._say("rope", { ...q, side: q.x < 0 ? -1 : 1, power: 1 }); return; }
    const n = 1 + Math.floor((k - ROPE) / (1 - ROPE) * 4); if (n > this.turn && n < 5) { this.turn = n; this._say("haul", { ...q, side: q.x < 0 ? -1 : 1, power: 0.8 }); }
    if (!this.far) { const v = this.v, m = v.m, l = Math.hypot(m[6], m[8]) || 1, u = -(v.v[0] * m[6] + v.v[2] * m[8]) / l, g = 0.35; if (u > -0.6 && q.gap > 2.5) { v.v[0] += m[6] / l * g; v.v[2] += m[8] / l * g; } }
  }
  // The stars: they leave the sceptre, and reach whoever they were thrown at a moment later, sooner when it is near.
  _star(M, k, dt) {
    if (!this.off) { this.off = true; this.flown = 0; const P = this._ahead(M.reach); this.hitOn = P && P.veh; this.flight = clamp((P ? P.gap : M.reach) / 62, 0.05, 0.25); this._say("cast", { p: this.spot(0.15, -1.1, 1.3) }); return; }
    this.flown += dt; if (this.done.size || this.flown < this.flight) return; this.done.add(this); const o = this.hitOn; if (o) this._say("star", { ...this._on(o, 0, -1.2), power: M.power }); else this._say("fizz", { p: this.spot(0, -1.2 - M.reach, 0.3) });
  }
  // Both hind feet, at whoever is behind.
  _kick(M) { let best = null; for (const o of this._others()) { const q = this._on(o, 0, 1.45); if (q.gap < M.near && q.z > 0.3 && (!best || q.gap < best.gap)) best = q; } this.hitOn = best && best.veh; this._say(best ? "kick" : "swish", best ? { ...best, power: M.power } : { p: this.spot(0, 1.5) }); }
  _sprint(M) { this.rush = M.lasts; this.gain = M.gain; }
  spot(x, z, y = 0) { const v = this.v, m = v.m; return [p0(v, 0, x, y, z), p0(v, 1, x, y, z), p0(v, 2, x, y, z)]; }
  // How it holds its body at this moment of a move, for whoever draws it: turns in rad, `open` the jaw from 0 to a bit over 1.
  pose(M) { const u = clamp(this.t / M.T, 0, 1), f = POSES[this.v.rig.id] && POSES[this.v.rig.id][M.id] || POSES.any[M.id]; return f ? f(u, this, M) : null; }
  // Three numbers for a friend's game: where it looks; the move and its count; how angry it is.
  tell() { return [this.yaw, this.act ? this.n * 8 + this.i + 1 : 0, this.fury > 0 ? 1 : 0]; }
  hear(a, b, f) { this.far = true; this.yaw = a[0] + (b[0] - a[0]) * f; const n = Math.round(b[1]); if (n !== this.was) { this.was = n; if (n > 0 && this.moves[n % 8 - 1]) { const i = n % 8 - 1, M = this.moves[i]; if (M.id === "stomp" && this.v.tracks.stamp) this.v.tracks.stamp(M.hit[0] * M.T); this._begin(i); } } if (b[2] !== undefined) this.fury = b[2] ? 1 : 0; }
  // A computer's animal: what it does about whoever is in reach. shoot: how often it uses what it has, 0 to 1. True if it did something.
  think(all, goal, shoot, r) {
    if (this.out) return false; if (this.busy) { if ((this.act.id === "scald" || this.act.id === "fire") && goal) this.aim = [goal.p[0], goal.p[1], goal.p[2], goal]; return false; } const list = all.map(o => this._on(o, ...this._mouth())), P = list.sort((a, b) => a.gap - b.gap)[0], can = id => { const i = this.moves.findIndex(m => m.id === id); return i >= 0 && this.cool[i] <= 0; }, mine = goal || P && P.veh; this.aim = mine ? [mine.p[0], mine.p[1], mine.p[2], mine] : null; if (!P) return false;
    if (this.B.rider) { const A = this._ahead(this.moves[0].reach); if (can("kick") && all.some(o => { const q = this._on(o, 0, 1.45); return q.gap < 0.9 && q.z > 0.3; })) return this.go("kick"); if (A && can("star")) return this.go("star"); if (A && A.gap > 2 && can("lasso")) return this.go("lasso"); if (P.gap < 1 && r() < 0.03 && can("leap")) return this.go("leap"); }
    if (this.B.wings) {      // (the dragon: over to whoever is far off, fire from a little way away, the roar for a crowd)
      const at = list.find(q => q.z < -2 && q.gap > 3 && q.gap < 24 && Math.abs(Math.atan2(-q.x, -q.z)) < 0.7); if (at && can("fire") && r() < 0.5) { this.aim = [at.veh.p[0], at.veh.p[1], at.veh.p[2], at.veh]; return this.go("fire"); }
      if (can("rake") && P.z < 0 && P.gap < 3 && r() < 0.5) return this.go("rake"); if (can("roar") && (list.filter(q => q.gap < 11).length > 1 || P.gap < 6 && P.z > 0) && r() < 0.4) return this.go("roar"); if (mine && Math.hypot(mine.p[0] - this.v.p[0], mine.p[2] - this.v.p[2]) > 24 && r() < 0.03 && this.v.tracks.hop(mine)) return true;
    }
    const S = this.B.reach || 1;      // (the giants' arms and necks are that much longer)
    if (can("pound") && list.filter(q => q.gap < 8).length > 1 | P.gap < 4 && r() < 0.35) return this.go("pound");
    if (can("scald") && list.some(q => q.z < -2 && q.gap > 4 && q.gap < 24 && Math.abs(Math.atan2(-q.x, -q.z)) < 0.7)) { const q = list.find(q => q.z < -2 && q.gap > 4 && q.gap < 24 && Math.abs(Math.atan2(-q.x, -q.z)) < 0.7); this.aim = [q.veh.p[0], q.veh.p[1], q.veh.p[2], q.veh]; return this.go("scald"); }
    if (can("leap") && this.moves.some(m => m.quake) && mine && list.some(q => q.veh === mine && q.z < 0 && q.gap > 9 && q.gap < 22 && Math.abs(q.x) < q.gap * 0.3)) return this.go("leap");
    if (can("sprint") && mine && Math.hypot(mine.p[0] - this.v.p[0], mine.p[2] - this.v.p[2]) > 15) return this.go("sprint");
    const ahead = P.z < 0 && Math.abs(P.x) < 1 + P.gap * 0.3; if (can("roll") && ahead && P.gap < 0.95) return this.go("roll"); if (can("toss") && ahead && P.gap < 1.1 * (S > 1 ? 2 : 1) && r() < 0.4) return this.go("toss"); if (can("lunge") && ahead && P.gap < 4.2) return this.go("lunge");
    if (can("charge") && mine && list.some(q => q.veh === mine && q.z < 0 && q.gap > 3 && q.gap < 15 && Math.abs(q.x) < 0.8 + q.gap * 0.12)) return this.go("charge");
    if (can("pounce") && P.z < 0 && P.gap > 1.2 && P.gap < 8 && Math.abs(P.x) < 1 + P.gap * 0.35 && !(this.v.tracks.up && !this.v.tracks.up.length)) return this.go("pounce");
    if (can("swing") && P.z < 0 && P.gap < 3.4) return this.go("swing");
    if (can("bite") && P.z < 0 && P.gap < (this.moves[0].near || 1) + 0.9) return this.go("bite"); const T = this.B.tailAt;
    if (T && can("tail") && list.some(q => q.z > -0.5 && Math.hypot(q.x, q.z - T.z) < T.r - 0.6 * S)) return this.go("tail"); if (can("stomp") && P.gap < 3.5 && Math.hypot(P.x, P.z) < 4.2) return this.go("stomp"); if (can("roar") && P.gap < 16 && r() < 0.05) return this.go("roar"); return false;
  }
}
Object.assign(Beast.prototype, DRAGON);
const p0 = (v, i, x, y, z) => v.p[i] + v.m[i] * x + v.m[3 + i] * y + v.m[6 + i] * z;

// ---------------------------------------------------------------- how each move looks
// pitch: the whole body tips nose up · neck: the neck up · head: the head against it · yaw: to the side (left is more) · hip: the hips turn · tail · tailUp · y: the hips rise, m · open: the jaw · roll: the head tilts
const POSES = { any: {}, "t-rex": {
  // head up and back with the jaws wide, down and forward over it, shut, and a shake if there is something between them
  bite: (u, T) => { const low = 1 - T.low, got = T.hitOn ? 1 : 0.25, shake = got * key(u, [[0.38, 0], [0.48, 1], [0.78, 1], [0.95, 0]]) * Math.sin(T.t * 21); return { pitch: key(u, [[0, 0], [0.2, 0.06], [0.36, -0.16 - 0.3 * low], [0.6, -0.14 - 0.24 * low], [1, 0]]), neck: key(u, [[0, 0], [0.2, 0.42], [0.36, -0.35 - 0.75 * low], [0.6, -0.3 - 0.6 * low], [1, 0]]), head: key(u, [[0, 0], [0.2, 0.28], [0.34, 0.05], [0.42, -0.3 - 0.25 * low], [0.7, -0.15], [1, 0]]), yaw: 0.22 * shake, roll: 0.16 * shake, open: key(u, [[0, 0.07], [0.22, 1.05], [0.31, 1.1], [0.38, got > 0.5 ? 0.22 : 0], [0.78, got > 0.5 ? 0.2 : 0], [1, 0.07]]), y: -0.12 * key(u, [[0.15, 0], [0.36, 1], [1, 0]]), tailUp: 0.06 * key(u, [[0.1, 0], [0.36, 1], [1, 0]]), squint: key(u, [[0.3, 0], [0.36, 0.7], [0.7, 0.6], [1, 0]]) }; },
  tail: (u, T) => { const s = T.side; return { hip: -s * key(u, [[0, 0], [0.3, -0.3], [0.62, 0.42], [1, 0]]) * -1, yaw: s * key(u, [[0, 0], [0.3, 0.5], [0.62, -0.45], [1, 0]]), tail: s * key(u, [[0, 0], [0.34, -3.3], [0.68, 3.6], [0.8, 2.6], [1, 0]]), roll: s * key(u, [[0, 0], [0.3, -0.1], [0.62, 0.14], [1, 0]]), pitch: key(u, [[0, 0], [0.5, -0.07], [1, 0]]), y: -0.18 * key(u, [[0, 0], [0.45, 1], [1, 0]]), open: key(u, [[0, 0.07], [0.4, 0.4], [1, 0.07]]), tailUp: -0.03 }; },
  stomp: (u) => ({ pitch: key(u, [[0, 0], [0.34, 0.2], [0.46, -0.1], [0.7, -0.04], [1, 0]]), neck: key(u, [[0, 0], [0.34, 0.3], [0.48, -0.25], [1, 0]]), head: key(u, [[0, 0], [0.34, -0.15], [0.5, 0.1], [1, 0]]), y: key(u, [[0, 0], [0.34, 0.16], [0.46, -0.2], [1, 0]]), open: key(u, [[0, 0.07], [0.3, 0.3], [0.5, 0.7], [1, 0.07]]), tailUp: key(u, [[0, 0], [0.34, -0.06], [0.5, 0.07], [1, 0]]) }),
  roar: (u, T) => { const on = key(u, [[0.14, 0], [0.28, 1], [0.78, 1], [0.95, 0]]), q = on * Math.sin(T.t * 47) * 0.014; return { pitch: key(u, [[0, 0], [0.16, -0.08], [0.32, 0.13], [0.8, 0.1], [1, 0]]), neck: key(u, [[0, 0], [0.16, -0.3], [0.32, 0.36], [0.8, 0.28], [1, 0]]), head: key(u, [[0, 0], [0.16, -0.2], [0.32, 0.12], [0.8, 0.02], [1, 0]]) + q, yaw: on * 0.2 * Math.sin(T.t * 2.6) + q, open: key(u, [[0, 0.07], [0.16, 0.1], [0.3, 1.15], [0.76, 1.1], [0.95, 0.07]]) + q * 2, puff: key(u, [[0, 0], [0.18, 0.06], [0.8, -0.02], [1, 0]]), arm: on * 0.6, tailUp: on * 0.05, squint: on * 0.5 }; }
},
"utahraptor": {
  bite: (u, T) => { const got = T.hitOn ? 1 : 0.2, shake = got * key(u, [[0.4, 0], [0.5, 1], [0.95, 0]]) * Math.sin(T.t * 40), low = 1 - T.low; return { pitch: key(u, [[0, 0], [0.18, 0.1], [0.36, -0.2], [1, 0]]), neck: key(u, [[0, 0], [0.18, 0.6], [0.36, -0.9 - 0.4 * low], [0.6, -0.7], [1, 0]]), head: key(u, [[0, 0], [0.18, 0.2], [0.36, -0.1], [1, 0]]), yaw: 0.2 * shake, roll: 0.25 * shake, open: key(u, [[0, 0.06], [0.2, 1], [0.32, 1], [0.38, got > 0.5 ? 0.15 : 0], [1, 0.06]]), wing: 0.35 * key(u, [[0, 0], [0.3, 1], [1, 0]]) }; },
  // crouched, then up and out with the feet swung forward and the wings open, and on them
  pounce: (u) => { const fly = key(u, [[0.14, 0], [0.3, 1], [0.75, 1], [1, 0]]); return { y: -0.28 * key(u, [[0, 0], [0.1, 1], [0.16, 0], [1, 0]]), pitch: key(u, [[0, 0], [0.1, -0.16], [0.3, 0.2], [0.6, 0.42], [1, 0]]), neck: key(u, [[0, 0], [0.1, 0.4], [0.4, 0.1], [0.7, -0.5], [1, 0]]), head: key(u, [[0, 0], [0.5, -0.45], [1, 0]]), open: key(u, [[0, 0.06], [0.2, 0.9], [0.8, 1], [1, 0.06]]), wing: 1.1 * fly, arm: 0.9 * fly, kick: 0.5 * key(u, [[0.2, 0], [0.5, 1], [0.8, 0.8], [1, 0]]), tuck: 0.75 * fly, tailUp: 0.06 * fly }; },
  leap: (u) => { const fly = key(u, [[0.13, 0], [0.3, 1], [0.7, 1], [1, 0]]); return { y: -0.3 * key(u, [[0, 0], [0.1, 1], [0.16, 0], [1, 0]]), pitch: key(u, [[0, 0], [0.09, -0.1], [0.25, 0.26], [0.7, -0.08], [1, 0]]), neck: key(u, [[0, 0], [0.25, -0.25], [0.7, 0.3], [1, 0]]), wing: 1.25 * fly, arm: 0.5 * fly, tuck: 0.8 * fly, kick: 0.15 * key(u, [[0.5, 0], [0.8, 1], [1, 0]]), tailUp: key(u, [[0, 0], [0.3, -0.05], [0.7, 0.08], [1, 0]]) }; },
  sprint: (u) => ({ neck: key(u, [[0, 0], [0.4, -0.5], [1, 0]]), open: key(u, [[0, 0.06], [0.3, 0.9], [0.7, 0.8], [1, 0.06]]), wing: 0.3 * key(u, [[0, 0], [0.5, 1], [1, 0]]) })
},
"hippo": {
  // the huge gape first, as they do, then shut on it with the head thrown sideways
  bite: (u, T) => { const got = T.hitOn ? 1 : 0.25, shake = got * key(u, [[0.44, 0], [0.54, 1], [0.8, 1], [0.95, 0]]) * Math.sin(T.t * 19); return { neck: key(u, [[0, 0], [0.24, 0.42], [0.42, -0.28], [0.7, -0.15], [1, 0]]), head: key(u, [[0, 0], [0.24, 0.4], [0.42, -0.12], [1, 0]]), pitch: key(u, [[0, 0], [0.25, 0.05], [0.44, -0.06], [1, 0]]), yaw: 0.24 * shake, roll: 0.2 * shake, open: key(u, [[0, 0.03], [0.22, 1.9], [0.34, 1.9], [0.44, got > 0.5 ? 0.25 : 0], [0.8, got > 0.5 ? 0.2 : 0], [1, 0.03]]), squint: key(u, [[0.35, 0], [0.42, 0.8], [0.8, 0.6], [1, 0]]) }; },
  charge: (u, T) => { const on = key(u, [[0, 0], [0.08, 1], [0.9, 1], [1, 0]]); return { neck: -0.3 * on, head: 0.1 * on, open: 0.03 + on * (T.hitOn ? 0.9 : 0.25), yaw: 0.05 * on * Math.sin(T.t * 9) }; },
  toss: (u) => ({ neck: key(u, [[0, 0], [0.28, -0.62], [0.45, -0.3], [0.62, 0.62], [1, 0]]), head: key(u, [[0, 0], [0.28, -0.2], [0.62, 0.5], [1, 0]]), pitch: key(u, [[0, 0], [0.3, -0.09], [0.6, 0.12], [1, 0]]), roll: key(u, [[0, 0], [0.4, 0.1], [0.65, -0.25], [1, 0]]), open: key(u, [[0, 0.03], [0.3, 0.5], [0.6, 0.7], [1, 0.03]]) }),
  roar: (u, T) => { const on = key(u, [[0.08, 0], [0.26, 1], [0.78, 1], [0.96, 0]]); return { neck: 0.4 * on, head: 0.55 * on, pitch: 0.05 * on, open: 0.03 + 2.05 * on + 0.03 * on * Math.sin(T.t * 30), yaw: 0.12 * on * Math.sin(T.t * 2.4), squint: 0.4 * on }; }
},
"crocodile": {
  lunge: (u, T) => { const open = key(u, [[0, 0.02], [0.14, 1.1], [0.55, 1.1], [0.62, 0], [1, 0.02]]); return { open: T.hitOn ? Math.min(open, 0.2) : open, neck: key(u, [[0, 0], [0.16, 0.25], [0.5, 0.12], [1, 0]]), head: 0.32 * (T.hitOn ? 0.2 : open), y: key(u, [[0, 0], [0.2, 0.07], [0.7, 0.04], [1, 0]]), pitch: key(u, [[0, 0], [0.2, 0.08], [1, 0]]), tail: key(u, [[0, 0], [0.14, -1.4], [0.34, 1.6], [0.55, -0.8], [1, 0]]) }; },
  roll: (u, T, M) => { const got = !!T.hitOn, k = clamp((u - M.hit[0]) / (M.hit[1] - M.hit[0]), 0, 1); return { spin: got ? T.side * 2 * Math.PI * M.turns * (k * k * (3 - 2 * k)) : 0, tuck2: got ? key(u, [[0.14, 0], [0.24, 1], [0.86, 1], [0.97, 0]]) : 0, open: got ? key(u, [[0, 0.6], [0.14, 0.9], [0.18, 0.16], [0.94, 0.16], [1, 0.02]]) : key(u, [[0, 0.9], [0.86, 0.9], [0.92, 0], [1, 0.02]]), y: got ? 0.1 * key(u, [[0.14, 0], [0.24, 1], [0.86, 1], [1, 0]]) : 0, tail: got ? 1.3 * Math.sin(T.t * 7) : 0, head: got ? 0 : 0.2 }; },
  tail: (u, T) => { const s = T.side; return { hip: s * key(u, [[0, 0], [0.28, -0.35], [0.6, 0.5], [1, 0]]), yaw: s * key(u, [[0, 0], [0.28, 0.5], [0.6, -0.5], [1, 0]]), tail: s * key(u, [[0, 0], [0.3, -2.9], [0.62, 3.1], [0.8, 1.8], [1, 0]]), open: key(u, [[0, 0.02], [0.4, 0.5], [1, 0.02]]) }; },
  roar: (u, T) => { const on = key(u, [[0.08, 0], [0.26, 1], [0.78, 1], [0.96, 0]]); return { neck: 0.34 * on, head: 0.3 * on, pitch: 0.05 * on, tailUp: 0.13 * on, open: 0.02 + 0.55 * on + 0.03 * on * Math.sin(T.t * 34), y: 0.006 * on * Math.sin(T.t * 50) }; }
},
// hands: where the two hands are, in the animal's own space as sculpted, m, and how much they are there and not on the ground
"tamarack": {
  // a great round blow: a step with the other foot, the hips first, the shoulders after them and the fist last of all, through the one it is for and out at the far side
  swing: (u, T) => { const s = T.side, A = s > 0 ? "R" : "L", B = s > 0 ? "L" : "R", on = key(u, [[0, 0], [0.16, 1], [0.74, 1], [1, 0]]), go = key(u, [[0.1, 0], [0.36, 1], [0.66, 1], [0.95, 0]]), low = 1 - T.low * 0.5;
    return { stand: flow(u, [[0, 1], [0.24, 1], [0.44, 1 - 0.5 * low], [0.56, 1 - 0.55 * low], [1, 1]]), twist: s * flow(u, [[0, 0], [0.27, -0.75], [0.45, 0.45], [0.6, 0.8], [1, 0]]), hip: s * flow(u, [[0, 0], [0.2, -0.25], [0.4, 0.3], [0.6, 0.35], [1, 0]]), bank: -s * 0.1 * flow(u, [[0, 0], [0.25, -1], [0.48, 1], [1, 0]]), yaw: -s * 0.35 * flow(u, [[0, 0], [0.27, -1], [0.5, 0.8], [1, 0]]), z: -1.5 * go, y: -0.5 * go, open: key(u, [[0, 0.03], [0.3, 0.3], [0.44, 1], [0.65, 0.6], [1, 0.03]]), squint: 0.5 * on,
      step: { [B]: [0.9 * key(u, [[0.1, 0], [0.22, 1], [0.34, 0], [0.7, 0], [0.82, 0.7], [0.94, 0]]), -2.4 * go] }, at: { [A]: key(u, [[0.34, 0], [0.43, 1], [0.47, 1], [0.58, 0]]), up: 0.5 },
      hands: { [A]: [s * flow(u, [[0, 2.6], [0.14, 4.4], [0.28, 5.6], [0.44, 1], [0.56, -3.4], [0.72, -3.2], [1, 1]]), flow(u, [[0, 2.5], [0.14, 5.6], [0.28, 8.6], [0.44, 2.2], [0.56, 3.6], [0.72, 4.2], [1, 2.6]]), flow(u, [[0, -2], [0.14, 0.4], [0.28, 2], [0.44, -8], [0.56, -6.4], [0.72, -4], [1, -2]]), on], [B]: [-s * flow(u, [[0, 2.6], [0.25, 2.2], [0.45, 4.6], [0.65, 4.8], [1, 2.6]]), flow(u, [[0, 2.5], [0.25, 6.6], [0.45, 5.2], [0.65, 3.6], [1, 2.6]]), flow(u, [[0, -2], [0.25, -4.6], [0.45, -0.6], [0.65, 1.4], [1, -1.6]]), on] } }; },
  // down on its haunches, a hand to either side, and up with its legs and its back: the hands stay on what it has hold of until it is thrown
  toss: (u, T) => { const on = key(u, [[0, 0], [0.16, 1], [0.84, 1], [1, 0]]), lift = flow(u, [[0, 0], [0.4, 0], [0.48, 0.12], [0.62, 1], [0.72, 1], [1, 0]]), go = key(u, [[0.05, 0], [0.3, 1], [0.7, 1], [0.95, 0]]), d = key(u, [[0, 0], [0.34, 1], [0.44, 1], [0.6, 0]]), w = 1.9 - 0.3 * d;
    return { stand: flow(u, [[0, 1], [0.32, 0.22], [0.44, 0.2], [0.6, 1.08], [0.74, 1], [1, 1]]), pitch: flow(u, [[0, 0], [0.34, -0.1], [0.6, 0.45], [0.74, -0.3], [1, 0]]), neck: key(u, [[0, 0], [0.32, -0.3], [0.58, 0.35], [0.78, 0], [1, 0]]), y: -0.9 * d + 0.3 * lift, z: -1.3 * go, twist: 0.3 * T.side * flow(u, [[0.3, 0], [0.5, -0.5], [0.66, 1], [1, 0]]), open: key(u, [[0, 0.03], [0.4, 0.25], [0.6, 1.1], [0.8, 0.8], [1, 0.03]]), squint: key(u, [[0.3, 0], [0.46, 0.8], [0.6, 0]]),
      step: { R: [0.7 * key(u, [[0.05, 0], [0.15, 1], [0.27, 0], [0.74, 0], [0.84, 0.7], [0.95, 0]]), -1.7 * go] }, at: { R: key(u, [[0.24, 0], [0.38, 1], [0.54, 1], [0.64, 0]]), L: key(u, [[0.24, 0], [0.38, 1], [0.54, 1], [0.64, 0]]), wide: 1.5, up: 0.1 },
      hands: Object.fromEntries([["R", 1], ["L", -1]].map(([n, q]) => [n, [q * w, flow(u, [[0, 2.5], [0.34, 1], [0.46, 1.4], [0.6, 9], [0.7, 10.6], [0.84, 6], [1, 2.6]]), flow(u, [[0, -2], [0.34, -7], [0.46, -7], [0.6, -8], [0.7, -6.8], [0.84, -5.6], [1, -2]]), on]])) }; },
  // it draws itself up and the arms go out and round to over its head, and then all of it comes down behind the fists
  pound: (u) => { const on = key(u, [[0, 0], [0.12, 1], [0.84, 1], [1, 0]]), jolt = u > 0.52 ? Math.exp(-(u - 0.52) * 16) * Math.sin((u - 0.52) * 50) : 0;
    return { stand: flow(u, [[0, 1], [0.14, 0.8], [0.36, 1.1], [0.43, 1.1], [0.53, 0.14], [0.7, 0.16], [1, 1]]), pitch: flow(u, [[0, 0], [0.14, -0.2], [0.36, 0.8], [0.43, 0.9], [0.53, -0.28], [0.7, -0.2], [1, 0]]), neck: flow(u, [[0, 0], [0.36, 0.45], [0.53, -0.1], [0.66, 0.25], [1, 0]]), head: flow(u, [[0, 0], [0.38, 0.3], [0.54, -0.1], [1, 0]]), y: flow(u, [[0, 0], [0.14, -0.8], [0.36, 0.7], [0.43, 0.7], [0.53, -0.5], [0.7, -0.3], [1, 0]]) + 0.35 * jolt, z: -1 * key(u, [[0.38, 0], [0.54, 1], [0.74, 1], [1, 0]]), open: key(u, [[0, 0.03], [0.12, 0.2], [0.34, 1.3], [0.52, 1.3], [0.8, 0.3], [1, 0.03]]), squint: 0.9 * hit(u, 0.52),
      hands: Object.fromEntries([["R", 1], ["L", -1]].map(([n, q]) => [n, [q * flow(u, [[0, 2.6], [0.12, 3.4], [0.25, 5.4], [0.37, 1.4], [0.43, 1.2], [0.52, 1.3], [0.72, 1.5], [0.86, 2.4], [1, 2.6]]), Math.max(0.6, flow(u, [[0, 2.5], [0.12, 2.4], [0.25, 8.6], [0.37, 14], [0.43, 14.2], [0.52, 0.6], [0.72, 0.6], [0.86, 1.8], [1, 2.6]])) + 0.2 * Math.abs(jolt), flow(u, [[0, -2], [0.12, 0.6], [0.25, 0.4], [0.37, 0], [0.43, 0.8], [0.52, -6.2], [0.72, -6], [0.86, -4], [1, -2]]), on]])) }; },
  // the arms go back as it sinks, and throw it up; spread as it flies, and out in front to come down on
  leap: (u) => { const on = key(u, [[0, 0], [0.07, 1], [0.86, 1], [1, 0]]); return { y: flow(u, [[0, 0], [0.09, -1.5], [0.17, 0.3], [0.3, 0], [0.8, 0], [0.88, -1.3], [1, 0]]), pitch: flow(u, [[0, 0], [0.09, -0.35], [0.2, 0.35], [0.45, 0.2], [0.78, -0.25], [0.9, -0.3], [1, 0]]), neck: flow(u, [[0, 0], [0.09, 0.3], [0.3, 0], [0.75, 0.3], [1, 0]]), open: key(u, [[0, 0.03], [0.1, 0.1], [0.24, 1], [0.8, 1], [1, 0.03]]), tuck: 1.1 * key(u, [[0.2, 0], [0.42, 1], [0.62, 1], [0.78, 0]]), kick: 0.8 * flow(u, [[0.16, 0], [0.3, -1], [0.66, 1], [0.8, 0.6], [1, 0]]),
      hands: Object.fromEntries([["R", 1], ["L", -1]].map(([n, q]) => [n, [q * flow(u, [[0, 2.6], [0.09, 3.2], [0.2, 2.6], [0.45, 5.4], [0.7, 4.2], [0.86, 2.9], [1, 2.6]]), flow(u, [[0, 2.5], [0.09, 4], [0.2, 11.5], [0.45, 10.4], [0.7, 7], [0.86, 0.3], [1, 2.6]]), flow(u, [[0, -2], [0.09, 3.6], [0.2, -4.6], [0.45, -1.6], [0.7, -5.6], [0.86, -7.4], [1, -2]]), on]])) }; }
},
"undertow": {
  // it bows from the hips to bring that long neck down to a car, tail up behind, and shakes what it has hold of
  bite: (u, T) => { const low = 1 - 0.55 * T.low, got = T.hitOn ? 1 : 0.25, shake = got * key(u, [[0.44, 0], [0.54, 1], [0.8, 1], [0.95, 0]]) * Math.sin(T.t * 14), bow = key(u, [[0, 0], [0.2, -0.12], [0.42, 1], [0.66, 0.92], [1, 0]]); return { pitch: -1.2 * low * bow, neck: key(u, [[0, 0], [0.22, 0.4], [0.42, -1.35 * low], [0.66, -1.15 * low], [1, 0]]), head: key(u, [[0, 0], [0.22, 0.2], [0.42, -0.35 * low], [0.66, -0.25 * low], [1, 0]]), y: -0.15 * low * Math.max(0, bow), yaw: 0.22 * shake, roll: 0.16 * shake, open: key(u, [[0, 0.02], [0.22, 1.1], [0.38, 1.1], [0.44, got > 0.5 ? 0.2 : 0], [0.8, got > 0.5 ? 0.15 : 0], [1, 0.02]]), tailUp: -0.16 * low * bow, arm: 0.7 * Math.max(0, bow), glow: 0.4 * key(u, [[0, 0], [0.3, 1], [1, 0]]) }; },
  // the lamps come up, the chest fills and it leans back, and then it stoops behind the jet and shakes with it
  scald: (u, T) => { const fill = key(u, [[0, 0], [0.2, 1], [0.27, 0], [1, 0]]), on = key(u, [[0.2, 0], [0.26, 1], [0.88, 1], [0.96, 0]]), q = on * Math.sin(T.t * 41) * 0.012; return { pitch: 0.16 * fill - 0.24 * on, neck: 0.4 * fill - 0.3 * on + q, head: 0.2 * fill - 0.3 * on, puff: 0.16 * fill - 0.03 * on, yaw: q, arm: -0.5 * fill + 0.5 * on, open: 0.02 + 0.2 * fill + 1.05 * on + q, glow: Math.max(key(u, [[0, 0], [0.18, 1], [0.24, 1], [0.3, 0]]), on), tailUp: -0.04 * on, squint: 0.5 * on }; },
  tail: (u, T) => { const s = T.side; return { pitch: 0.06 * key(u, [[0, 0], [0.4, 1], [1, 0]]), y: -0.08 * key(u, [[0, 0], [0.45, 1], [1, 0]]), hip: s * key(u, [[0, 0], [0.3, -0.4], [0.62, 0.6], [1, 0]]), yaw: s * key(u, [[0, 0], [0.3, 0.5], [0.62, -0.5], [1, 0]]), tail: s * key(u, [[0, 0], [0.32, -2.9], [0.66, 3.2], [0.8, 2], [1, 0]]), arm: 0.4 * key(u, [[0, 0], [0.5, 1], [1, 0]]), open: key(u, [[0, 0.02], [0.4, 0.5], [1, 0.02]]) }; },
  // head and shoulders down, and through them
  charge: (u, T) => { const on = key(u, [[0, 0], [0.1, 1], [0.88, 1], [1, 0]]); return { pitch: -0.62 * on, neck: -0.35 * on, head: 0.1 * on, y: -0.3 * on, arm: -0.5 * on, tailUp: -0.14 * on, open: 0.02 + on * (T.hitOn ? 0.9 : 0.35), tail: 0.5 * on * Math.sin(T.t * 6), glow: 0.5 * on }; }
}
};
// A horse's own part of the riders' moves; what the one in the saddle does with it is in js/rider-pose.js. hoof: [[up, back, how far from where the foot really is], ...] the front pair and the hind, m · curl: how
// far each pair is folded · sit, seat, brace, twist, nodR: the rider leans back, rises, braces against the stirrups, turns, nods · ears: laid back
const STEED = {
  kick: (u) => { const go = key(u, [[0.1, 0], [0.26, 1], [0.4, 1], [0.62, 0]]), out = key(u, [[0.27, 0], [0.4, 1], [0.46, 1], [0.62, 0]]); return { pitch: key(u, [[0, 0], [0.12, 0.06], [0.38, -0.34], [0.5, -0.3], [0.78, 0.03], [1, 0]]), neck: key(u, [[0, 0], [0.14, 0.15], [0.38, -0.55], [0.55, -0.4], [1, 0]]), head: key(u, [[0, 0], [0.38, -0.3], [1, 0]]), y: key(u, [[0, 0], [0.12, -0.05], [0.38, 0.12], [0.78, -0.03], [1, 0]]), hoof: [null, [0.42 * go + 0.4 * out, 0.1 * go + 0.95 * out, 0.9 * go, out]], curl: [0, go * (1 - out) * 0.9], tailUp: 0.25 * go, ears: go, open: 0.25 * go, sit: key(u, [[0, 0], [0.38, 0.38], [0.55, 0.3], [1, 0]]), brace: go, seat: 0.03 * out }; },
  leap: (u) => { const fly = key(u, [[0.13, 0], [0.3, 1], [0.72, 1], [0.95, 0]]), tuck = key(u, [[0.14, 0], [0.34, 1], [0.6, 0.7], [0.85, 0]]); return { y: -0.14 * key(u, [[0, 0], [0.1, 1], [0.17, 0], [1, 0]]), pitch: key(u, [[0, 0], [0.09, -0.05], [0.24, 0.3], [0.5, 0.05], [0.78, -0.24], [1, 0]]), neck: key(u, [[0, 0], [0.1, 0.3], [0.35, -0.35], [0.6, -0.45], [0.85, 0.2], [1, 0]]), head: key(u, [[0, 0], [0.4, -0.2], [1, 0]]), tuck: 0.14 * fly, hoof: [[0.5 * tuck, -0.14 * tuck, 0.85 * tuck], [0.3 * fly, 0.4 * key(u, [[0.2, 0], [0.45, 1], [0.7, 0.6], [0.9, 0]]), 0.6 * fly]], curl: [tuck, 0.5 * fly], tailUp: 0.15 * fly, seat: 0.07 * fly, ears: 0.2 * fly }; },
  sprint: (u) => ({ neck: key(u, [[0, 0], [0.3, 0.3], [1, 0]]), ears: key(u, [[0, 0], [0.4, 1], [1, 0.4]]), open: key(u, [[0, 0], [0.4, 0.3], [1, 0]]) })
};
Object.assign(POSES, { "caldera": DRAGON_POSES,
  "cowboy": { ...STEED,
    lasso: (u, T, M) => { const pull = T.hitOn ? key(u, [[M.hit[0] + 0.1, 0], [M.hit[0] + 0.18, 1], [0.86, 1], [0.97, 0]]) : 0, tug = pull * (0.5 + 0.5 * Math.sin(T.t * 14)); return { pitch: 0.07 * pull + 0.03 * tug, y: -0.07 * pull, neck: 0.32 * pull + 0.1 * tug, head: -0.15 * pull, hoof: [[0, -0.16 * pull], [0, -0.2 * pull]], ears: 0.6 * pull, sit: key(u, [[0, 0], [0.3, 0.06], [0.42, -0.2], [0.5, 0], [1, 0]]) + 0.3 * pull, brace: pull, twist: key(u, [[0, 0], [0.3, -0.3], [0.42, 0.25], [0.6, 0], [1, 0]]) }; } },
  "princess": { ...STEED,
    star: (u) => ({ neck: key(u, [[0, 0], [0.24, 0.2], [0.44, -0.05], [1, 0]]), pitch: key(u, [[0, 0], [0.24, 0.05], [0.44, -0.02], [1, 0]]), twist: key(u, [[0, 0], [0.24, -0.35], [0.42, 0.3], [1, 0]]), sit: key(u, [[0, 0], [0.24, 0.12], [0.42, -0.16], [1, 0]]), seat: key(u, [[0, 0], [0.3, 0.03], [1, 0]]) }) }
});

// ---------------------------------------------------------------- what it does to the other one
// blow: the hit as a derby counts it (js/derby-core.js strike), or null; struck: how it is thrown about.
const BLOWS = { rope: "rope", haul: "rope", star: "star", kick: "kick", bite: "bite", tail: "tail", stomp: "stomp", claw: "claw", clamp: "bite", roll: "roll", toss: "tusk", butt: "tusk", maul: "maul", scald: "scald", rake: "rake", blaze: "blaze" };
export const blow = (v, E) => BLOWS[E.e] && E.veh ? { kind: BLOWS[E.e], by: v, veh: E.veh, direct: true, power: E.power, p: E.p, at: [E.at[0], E.e === "stomp" ? E.veh.rig.roof - E.veh.cgH : 0.1, E.at[2]], dir: E.e === "stomp" ? [0, -1, 0] : way(v, E, E.e === "tail" || E.e === "maul" || E.e === "rake" ? E.side : 0), speed: 12 } : null;
function way(v, E, side) { const m = v.m, l = Math.hypot(m[6], m[8]) || 1; if (side) { const x = E.x, z = E.z, r = Math.hypot(x, z) || 1, tx = side * z / r * 0.7 + x / r * 0.7, tz = -side * x / r * 0.7 + z / r * 0.7; return [(tx * m[8] + tz * m[6]) / l, 0.1, (-tx * m[6] + tz * m[8]) / l]; } return [(E.veh.p[0] - v.p[0]) / (Math.hypot(E.veh.p[0] - v.p[0], E.veh.p[2] - v.p[2]) || 1), 0, (E.veh.p[2] - v.p[2]) / (Math.hypot(E.veh.p[0] - v.p[0], E.veh.p[2] - v.p[2]) || 1)]; }
export function struck(v, E) {
  const o = E.veh; if (!o || !BLOWS[E.e] && E.e !== "push") return; const k = Math.min(1.25, Math.sqrt(2400 / o.mass)) * (0.35 + 0.65 * Math.min(1, v.mass / 8800)) * (v.rig.huge ? Math.min(1.55, 0.55 + Math.sqrt(8800 / o.mass) * 0.5) : 1), d = way(v, E, E.e === "tail" || E.e === "maul" || E.e === "rake" ? E.side : 0);
  if (E.e === "bite") { const s = E.x < 0 ? -1 : 1, m = v.m; o.v[0] += (-d[0] * 1.6 + m[0] * s * 1.4) * k; o.v[2] += (-d[2] * 1.6 + m[2] * s * 1.4) * k; o.v[1] += 1.6 * k; o.w[1] += s * 1.1 * k; o.w[0] += d[2] * 0.5 * k; o.w[2] -= d[0] * 0.5 * k; }      // pulled at, lifted and let go
  else if (E.e === "butt") { const q = 6.5 * k * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 1.2 * k; o.w[0] += d[2] * 0.9 * k; o.w[2] -= d[0] * 0.9 * k; }
  else if (E.e === "toss") { const s = E.x < 0 ? -1 : 1; o.v[0] += d[0] * 2.6 * k; o.v[2] += d[2] * 2.6 * k; o.v[1] += 5.4 * k; o.w[0] += d[2] * 2.1 * k; o.w[2] -= d[0] * 2.1 * k; o.w[1] += s * 0.9 * k; }
  else if (E.e === "maul") { const q = 9 * k; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 3 * k; o.w[1] += E.side * 1.5 * k; o.w[0] += d[2] * 1.1 * k; o.w[2] -= d[0] * 1.1 * k; }
  else if (E.e === "rake") { const q = 5.6 * k * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 6 * k * E.power; o.w[1] += E.side * 1.3 * k; o.w[0] += d[2] * 1.5 * k; o.w[2] -= d[0] * 1.5 * k; }      // (up and away, end over end)
  else if (E.e === "push") { const q = 6.5 * k * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 1.5 * k * E.power; o.w[0] += d[2] * 0.6 * k * E.power; o.w[2] -= d[0] * 0.6 * k * E.power; }      // (a roar: shoved off, and no harm done by it)
  else if (E.e === "scald" || E.e === "blaze") { const q = 0.75 * k * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; }
  // (a horse that sits back on a rope hauls far more than it weighs: this is a game)
  else if (E.e === "rope" || E.e === "haul") { const q = 3.4 * Math.min(1.25, Math.sqrt(1900 / o.mass)) * E.power, first = E.e === "rope"; if (first) { o.v[0] *= 0.55; o.v[2] *= 0.55; } o.v[0] -= d[0] * q; o.v[2] -= d[2] * q; o.v[1] += 0.5; o.w[1] += E.side * (first ? 1.5 : 0.8) * q / 3.4; o.w[0] -= d[2] * 0.35; o.w[2] += d[0] * 0.35; }
  else if (E.e === "star") { const q = 5.2 * Math.min(1.25, Math.sqrt(1900 / o.mass)) * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 2.2 * q / 5.2; o.w[1] += (E.x < 0 ? 1 : -1) * 1.1 * q / 5.2; o.w[0] += d[2] * 0.9 * q / 5.2; o.w[2] -= d[0] * 0.9 * q / 5.2; }
  else if (E.e === "kick") { const q = 6.4 * Math.min(1.25, Math.sqrt(1900 / o.mass)) * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 1.6 * q / 6.4; o.w[0] += d[2] * 1.2 * q / 6.4; o.w[2] -= d[0] * 1.2 * q / 6.4; }
  else if (E.e === "clamp") { o.v[0] *= 0.35; o.v[2] *= 0.35; }
  else if (E.e === "roll") { const m = v.m, l = Math.hypot(m[6], m[8]) || 1, s = (E.side || 1) * 1.9 * k; o.w[0] += m[6] / l * s; o.w[2] += m[8] / l * s; o.v[0] = o.v[0] * 0.5 - d[0] * 1.3 * k; o.v[2] = o.v[2] * 0.5 - d[2] * 1.3 * k; o.v[1] += 1.5 * k; }
  else if (E.e === "claw") { o.v[0] += d[0] * 4.5 * k; o.v[2] += d[2] * 4.5 * k; o.v[1] += 1.2 * k; o.w[0] += d[2] * 1.3 * k; o.w[2] -= d[0] * 1.3 * k; }
  else if (E.e === "tail") { const q = 7.5 * k * E.power; o.v[0] += d[0] * q; o.v[2] += d[2] * q; o.v[1] += 1.1 * k; o.w[1] += E.side * 1.3 * k; o.w[0] += d[2] * 0.7 * k; o.w[2] -= d[0] * 0.7 * k; }
  else { const q = (1.6 + 3.2 * E.power) * k, ux = o.p[0] - E.from[0], uz = o.p[2] - E.from[1], L = Math.hypot(ux, uz) || 1; o.v[0] += ux / L * q; o.v[2] += uz / L * q; o.v[1] += (0.8 + 2.4 * E.power) * k; o.w[0] += uz / L * 0.6 * k; o.w[2] -= ux / L * 0.6 * k; }
  if (E.e !== "scald" && E.e !== "blaze" && E.e !== "push" && o._hit) o._hit(2 * E.power * k + 0.5, "blast");
}
