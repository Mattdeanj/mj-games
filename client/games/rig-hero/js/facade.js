// The giant ape on the city's buildings (the owner, 2027-01-02: "Also he should be able to climb buildings"). js/ape.js hands every small step here first.
//  - Roofs are ground. `land` is the world with the roofs in it: whatever its feet ask about the ground, a roof no higher than it can step is the answer.
//  - Pushed at a wall taller than that, it takes hold and goes up it. Up, down and sideways go by the stick, round corners and over setbacks; let go of, it holds on.
//    At the top it pulls itself on to the roof. Walked at the edge of a roof, it turns round and lets itself down. Its leap throws it off backwards, turning in the air.
//  - On a wall nothing pushes it about but a hard blow, or the building coming down: then it falls.
// The walls are those js/sling-sites.js keeps for Kestrel, and only buildings: a fence, a garden wall or a barrier is not climbed (and no barrier is ever "the next wall").
import { ASPHALT } from "./surfaces.js";

const { hypot, sin, cos, atan2, min, max, abs, PI } = Math, wrap = a => atan2(sin(a), cos(a)), lim = (x, a) => x < -a ? -a : x > a ? a : x, smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const OFF = 2.5;                             // how far the middle of its mass is from the wall it climbs, m
const UP = 4.5, DOWN = 5.5, SIDE = 4;        // how fast it climbs, m/s
const REACH = 7.3, FAR = 16;                 // from how far off it takes hold of a wall it walks at; how much of the city round it is kept at hand, m
const KNOCK = 6;                             // a blow that changes its speed by this much has it off the wall, m/s
const LIMBS = [[-1.9, 4.1], [1.9, 4.1], [-1.7, -3.1], [1.7, -3.1]], STEP = 1.25, QUICK = 0.28;      // where each hand and foot holds: to the right and up from its middle, m; how far it is left behind before it moves, and how long that takes, s

export class Facade {
  constructor(ape, sites, city) { this.ape = ape; this.sites = sites; this.city = city; this.list = []; this.cx = this.cz = 1e9; this.reset(); }
  reset() { this.mode = this.spin = null; this.wait = this.edge = this.free = 0; this.latch = null; this.n = [0, 0]; this.vu = this.vs = 0; this.cling = 0; this.tick = 0; }
  // The buildings round (x, z)
  _at(x, z) {
    const down = this.city && this.city.down ? this.city.down.size : 0; if (abs(x - this.cx) < 4 && abs(z - this.cz) < 4 && down === this.downs) return; this.cx = x; this.cz = z; this.downs = down; const S = new Set();
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const b of this.sites.local([x + i * FAR, 0, z + j * FAR])) if (b.b && b.edges && b.x0 < x + FAR && b.x1 > x - FAR && b.z0 < z + FAR && b.z1 > z - FAR) S.add(b); this.list = [...S];
  }
  // The highest roof no higher than `most` over (x, z), or -Infinity
  roof(x, z, most) { let best = -Infinity; for (const b of this.list) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.bottom < most && within(b, x, z)) { const d = b.deck(x, z); if (d <= most && d > best) best = d; } return best; }
  // The nearest wall there is at the height y: { d: how far (less than nothing inside it), x, z: the point of it, nx, nz: away from it, rim: where it ends }
  near(x, z, y, far = 12) {
    let best = null;
    for (const b of this.list) {
      if (b.bottom > y || b.peak < y || x < b.x0 - far || x > b.x1 + far || z < b.z0 - far || z > b.z1 + far) continue; let m = null;
      for (const e of b.edges) { const k = max(0, min(1, ((x - e.x) * e.dx + (z - e.z) * e.dz) / (e.L * e.L))), X = e.x + e.dx * k, Z = e.z + e.dz * k, d = hypot(x - X, z - Z); if (d > far || m && d >= m.d || this.sites.rim(e, k) < y) continue; m = { d, x: X, z: Z, e, k }; }
      if (!m) continue; const inn = x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && within(b, x, z), e = m.e; if (inn) { m.d = -m.d; m.nx = e.nx; m.nz = e.nz; } else if (m.d > 0.05) { m.nx = (x - m.x) / m.d; m.nz = (z - m.z) / m.d; } else { m.nx = e.nx; m.nz = e.nz; } if (!best || m.d < best.d) best = m;
    }
    if (best) best.rim = this.sites.rim(best.e, best.k); return best;
  }
  // The world as it walks on it: every method of the real one, asked of the real one, but the ground has the roofs in it.
  land(w) {
    if (this.base === w) return this.world; this.base = w; const L = this.world = Object.create(w), me = this, V = this.ape.veh, step = this.ape.g.up, one = [0, 1, 0];
    for (let o = w; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const k of Object.getOwnPropertyNames(o)) if (k !== "constructor" && !Object.hasOwn(L, k)) { const D = Object.getOwnPropertyDescriptor(o, k); if (typeof D.value === "function") L[k] = (...a) => w[k](...a); }
    const top = (x, z) => me.list.length ? me.roof(x, z, V.p[1] - V.cgH + step) : -Infinity; L.height = (x, z) => max(w.height(x, z), top(x, z));
    L.normal = (x, z, o = one, e = 0.35) => { const y = top(x, z); if (y < w.height(x, z)) return w.normal(x, z, o, e); const q = (a, b) => { const t = top(a, b); return abs(t - y) < e * 3 ? t : y; }, dx = q(x + e, z) - q(x - e, z), dz = q(x, z + e) - q(x, z - e), l = hypot(dx, 2 * e, dz); o[0] = -dx / l; o[1] = 2 * e / l; o[2] = -dz / l; return o; };
    L.surface = (x, z) => top(x, z) > w.height(x, z) ? ASPHALT : w.surface(x, z); L.press = (x, z, ...a) => { if (!(top(x, z) > w.height(x, z))) w.press(x, z, ...a); }; L.waterDepth = (x, z, ...a) => top(x, z) > w.height(x, z) ? 0 : w.waterDepth(x, z, ...a); return L;
  }
  get on() { return !!this.mode; }
  get facing() { return this.mode ? atan2(-this.n[0], this.n[1]) : 0; }
  _face(a) { const V = this.ape.veh; V.q = [0, -sin(a / 2), 0, cos(a / 2)]; V._basis(); }
  // What its driver asks of it on a wall: [up, to the right], each -1 to 1. Pushed at the wall is up. A stick that stays where it is goes on meaning the same, however the view comes round after it.
  _ask(I) {
    if (this.ape.veh.stalled > 0) return [0, 0]; if (!I.stick) return [lim((I.drive || 0) - (I.brake > 0.1 ? I.brake * 1.5 : 0), 1), lim(I.steer || 0, 1)]; const S = I.stick; if (S.m < 0.15) { this.latch = null; return [0, 0]; }
    if (!this.latch || abs(wrap(S.rel - this.latch.rel)) > 0.4) { const view = wrap(S.to - S.rel - this.facing); this.latch = { rel: S.rel, as: abs(view) < 1 ? S.rel : wrap(S.to - this.facing) }; } const a = this.latch.as + wrap(S.rel - this.latch.rel); return [cos(a) * S.m, sin(a) * S.m];
  }
  // Which way it is pushed on the ground: [x, z, how hard]
  _push(I) { const V = this.ape.veh, S = I.stick; if (V.stalled > 0) return [0, 0, 0]; if (S) return [sin(S.to), -cos(S.to), S.m]; const d = (I.drive || 0) * (I.brake > 0.3 ? 0 : 1), a = V.heading(), q = d < 0 ? -1 : 1; return [sin(a) * q, -cos(a) * q, abs(d)]; }

  // One small step. True if it is on a wall, and this was all of it.
  sub(h, I) {
    const A = this.ape, V = A.veh, p = V.p, T = V.tool; this._at(p[0], p[2]); this.high = this.list.length > 0 && this.roof(p[0], p[2], p[1]) > this.base.height(p[0], p[2]) + 2; this.free = max(0, this.free - h);
    if (this.spin !== null) { if (this.mode || this.free < 0.4 && A.up && A.up.length) this.spin = null; else V.w[1] = -lim(wrap(this.spin - V.heading()) * 4, 3.4); }      // (thrown off backwards, it comes round in the air)
    if (!this.mode) { this.cling = max(0, this.cling - h * 4); if (this.off || (this.tick = (this.tick + 1) % 4) || T && (T.out || T.act && T.act.id !== "leap") || V.m[4] < 0.6 || A.swims) return false; this._look(h * 4, I); if (!this.mode) return false; }
    if (hypot(V.v[0] - this.was[0], V.v[1] - this.was[1], V.v[2] - this.was[2]) > KNOCK || T && T.out || this.off) { this.fall(); return false; }
    A.two = true; A.rise = 1; A.swims = false; A.deep = 0; const from = [p[0], p[1], p[2]], hd = V.heading();
    if (this.mode === "move") this._move(h); else if (!this._climb(h, I)) { this.fall(3); return false; }
    for (let i = 0; i < 3; i++) this.was[i] = V.v[i] = (p[i] - from[i]) / h; if (!this.mode) { V.v.fill(0); V.w.fill(0); return true; } V.w[0] = V.w[2] = 0; V.w[1] = -wrap(V.heading() - hd) / h;
    A.up = A.feet.filter(f => f.on); A.N = V.mass * 9.81; A.ref = undefined; A.hill = 0; A.top = A.down = 0; A.lying = false; A.yaw = 0; V.wade = 0; V.drive = 0; const sp = hypot(...V.v); V.engF = V.load = 0.2 + 0.15 * sp; V.engV = sp; V.nitro = max(0, (V.nitro || 0) - h); if (V.stalled > 0) V.stalled -= h; for (const q of V.points) q.touching = false; A._read(V.wheels, h); return true;
  }
  // On the ground, on a roof or in the air: is there a wall to take hold of, or an edge to go down over?
  _look(dt, I) {
    const A = this.ape, V = A.veh, p = V.p, [x, z, m] = this._push(I), sole = p[1] - V.cgH, step = A.g.up; if (m < 0.35 || this.free > 0) { this.wait = this.edge = 0; return; } const air = !(A.up && A.up.length), along = V.v[0] * x + V.v[2] * z;
    let W = null; for (let d = 0.5; d <= REACH + 0.5 && !W; d += 0.75) { const N = this.near(p[0] + x * d, p[2] + z * d, sole + step + 0.3, 1.2); if (N && N.d < 0.75) W = N; }
    if (W && W.nx * x + W.nz * z < (along > 3 ? -0.8 : -0.6)) { this.wait += dt; if (air || along > 3 || this.wait > 0.2) return this._grab(W); } else this.wait = 0;
    // (an edge: nothing it could step down to ahead of it, and it has stood there a moment)
    if (air || W) { this.edge = 0; return; } const w = this.base; if (!w) return; const g = (a, b) => max(w.height(a, b), this.roof(a, b, sole + step)), here = this.roof(p[0], p[2], sole + step); if (here < w.height(p[0], p[2])) { this.edge = 0; return; }
    let far = 0; for (let d = 1; d <= 6 && !far; d += 0.5) if (g(p[0] + x * d, p[2] + z * d) < sole - step) far = d; this.edge = far && (far < 3.4 || along < 1) && along < 5 ? this.edge + dt : 0; if (this.edge > 0.35) this._over(x, z, far, sole);
  }
  _begin(to, T, face, then, ease = [0, 1, 0, 1]) { const V = this.ape.veh; this.mode = "move"; this.M = { t: 0, T, a: [...V.p], b: to, h0: V.heading(), h1: face, then, ease }; if (!this.was) this.was = [0, 0, 0]; for (let i = 0; i < 3; i++) this.was[i] = V.v[i]; }
  _grab(W) { const V = this.ape.veh; this.n = [W.nx, W.nz]; this.vu = this.vs = 0; this.latch = null; this.wait = this.edge = 0; this.hold = { rim: W.rim }; const y = min(W.rim - 0.5, V.p[1] + 0.5), X = W.x + W.nx * OFF, Z = W.z + W.nz * OFF; this._begin([X, y, Z], max(0.35, hypot(X - V.p[0], Z - V.p[2]) / 8), this.facing, "wall"); this._take(); }
  // Over the edge of a roof, backwards
  _over(x, z, far, sole) {
    const V = this.ape.veh, p = V.p; this.edge = 0; const N = this.near(p[0] + x * (far + 0.3), p[2] + z * (far + 0.3), sole - 1.5, 3); if (!N || N.nx * x + N.nz * z < 0.3) return; const X = N.x + N.nx * OFF, Z = N.z + N.nz * OFF, o = this.near(X, Z, sole - 1.5, OFF + 1); if (o && o.d < OFF - 0.7) return;      // (no room between two buildings)
    this.n = [N.nx, N.nz]; this.vu = this.vs = 0; this.latch = null; this.hold = { rim: N.rim }; this._begin([X, N.rim - 1.4, Z], 1.15, this.facing, "wall", [0, 0.8, 0.45, 1]); this._take(); this.after = [-1, 0];
  }
  // On the way from one hold to another: M.ease is when it goes across, and when up or down
  _move(h) {
    const V = this.ape.veh, M = this.M, p = V.p; M.t = min(1, M.t + h / M.T); const [a, b, c, d] = M.ease, s = smooth((M.t - a) / (b - a)), y = smooth((M.t - c) / (d - c)); p[0] = M.a[0] + (M.b[0] - M.a[0]) * s; p[2] = M.a[2] + (M.b[2] - M.a[2]) * s; p[1] = M.a[1] + (M.b[1] - M.a[1]) * y; this._face(M.h0 + wrap(M.h1 - M.h0) * smooth(M.t));
    this.cling += ((M.then === "wall" ? 1 : M.t > 0.6 ? 0 : 1) - this.cling) * min(1, h * 9); this._limbs(h, 0, 0, M.then !== "wall" && M.t > 0.55); if (M.t < 1) return; if (M.then === "wall") { this.mode = "wall"; return; } this.mode = null; this.free = 0.25; this._stand();
  }
  // Set down on its two feet where it is
  _stand() { const A = this.ape, w = A.veh.world; A.veh.world = this.land(w); A.two = true; A.rise = 1; A._at(); for (const f of A.feet) { A._under(f, 0, 0); A._plant(f, f.tx, f.tz, f.s > 1 ? 1 : 0); } A.ref = undefined; A.want = 0; A.veh.world = w; }
  fall(out = 0) { const A = this.ape, V = A.veh; this.mode = null; this.free = 0.7; V.v[0] += this.n[0] * out; V.v[2] += this.n[1] * out; for (const f of A.feet) A._lift(f, 0.4); A.up = []; A._read(V.wheels, 0); }
  // Its leap, from a wall: off it backwards, coming round to face the way it goes
  spring(M) { if (!this.mode) return false; const A = this.ape, V = A.veh, k = M.on * 0.85, face = atan2(this.n[0], -this.n[1]); this.fall(); V.v[0] = this.n[0] * k; V.v[2] = this.n[1] * k; V.v[1] = M.up * 0.75; V.w[0] = V.w[2] = 0; this.spin = face; return true; }
  _climb(h, I) {
    const A = this.ape, V = A.veh, p = V.p, D = this.ape.g.up, find = (x, y, z) => { const a = this.near(x, z, y + 1.5, OFF + 2); if (a) { a.more = true; return a; } return this.near(x, z, y - 1.6, OFF + 3); }; let N = find(p[0], p[1], p[2]); if (!N) return false;
    let [u, s] = this._ask(I); if (this.after) { if (this.after[1] < 0.5 && hypot(u, s) > 0.1) { u = -1; s = 0; this.after[1] += h; } else this.after = null; }      // (still pushing the way it came over the edge, which is down for a moment)
    const q = min(1, h * 7); this.vu += (u * (u > 0 ? UP : DOWN) - this.vu) * q; this.vs += (s * SIDE - this.vs) * q;
    const rx = this.n[1], rz = -this.n[0]; let X = p[0] + rx * this.vs * h, Z = p[2] + rz * this.vs * h, Y = p[1] + this.vu * h;      // (to its right, facing the wall)
    let K = find(X, Y, Z); if (!K && abs(this.vs) > 0.01) { X = p[0]; Z = p[2]; this.vs = 0; K = find(X, Y, Z); } if (!K) { Y = p[1]; this.vu = 0; K = N; }
    if (!K.more && Y > K.rim - 0.5) { Y = max(min(p[1], Y), K.rim - 0.5); this.vu = min(0, this.vu); if (u > 0.3 && this._over_top(K)) return true; }
    const g = max(this.base.height(X, Z), this.roof(X, Z, Y - V.cgH + 1.5)); if (Y < g + V.cgH * 0.85) { Y = min(g + V.cgH * 0.85, p[1] + 3 * h); this.vu = max(0, this.vu); if (u < -0.3) { this._off(K); return true; } }
    // at arm's length of the wall, and of any other that stands beside it
    let d = OFF - K.d; X += K.nx * lim(d, 7 * h); Z += K.nz * lim(d, 7 * h); this.hold.rim = K.rim; p[0] = X; p[1] = Y; p[2] = Z;
    const a = this.facing, to = atan2(-K.nx, K.nz), b = a + lim(wrap(to - a), 3.2 * h); this.n = [-sin(b), cos(b)]; this._face(b); this.cling += (1 - this.cling) * min(1, h * 9); this._limbs(h, this.vu, this.vs); return true;
  }
  // At the top: on to the roof if there is room to stand, or on to the wall that stands just behind it. False if there is neither.
  _over_top(K) {
    const V = this.ape.veh, x = -K.nx, z = -K.nz, top = K.rim; let to = null; for (const s of [4.4, 3.6, 2.8, 2, 1.2]) { const X = K.x + x * s, Z = K.z + z * s, y = this.roof(X, Z, top + 2.5); if (y < top - 4.5) continue; const N = this.near(X, Z, y + 4, 3); if (N && N.d < 2.6) continue; to = [X, y + V.cgH, Z]; break; }
    if (to) { this._begin(to, 0.95, this.facing, "stand", [0.3, 1, 0, 0.75]); return true; }
    const N = this.near(K.x + x * 1.5, K.z + z * 1.5, top + 3, 8); if (!N) return false; this.n = [N.nx, N.nz]; this._begin([N.x + N.nx * OFF, top + 1.6, N.z + N.nz * OFF], 0.7, this.facing, "wall", [0.15, 1, 0, 0.8]); return true;
  }
  // At the bottom: a step back, and it stands
  _off(K) {
    const V = this.ape.veh, X = K.x + K.nx * (OFF + 4.2), Z = K.z + K.nz * (OFF + 4.2), y = max(this.base.height(X, Z), this.roof(X, Z, V.p[1] - V.cgH + 2.5)); this.n = [K.nx, K.nz];
    // (a ledge too narrow to stand back on: on down the wall below it)
    if (y < V.p[1] - V.cgH - 3.4) { const N = this.near(X, Z, V.p[1] - V.cgH - 1.5, 8), x = N && N.x + N.nx * OFF, z = N && N.z + N.nz * OFF, o = N && this.near(x, z, V.p[1] - V.cgH - 1.5, OFF + 1); if (o && o.d > OFF - 0.7) { this.n = [N.nx, N.nz]; this._begin([x, min(V.p[1], N.rim - 1.4), z], 0.9, this.facing, "wall", [0, 0.7, 0.3, 1]); this.after = [-1, 0]; } else { this.vu = 0; } return; }
    this._begin([X, y + V.cgH, Z], 0.5, this.facing, "stand"); }

  // ---- its hands and feet: two that are across from each other hold while the other two move
  _hold(f, lu, ls, o) {
    const V = this.ape.veh, [x, y] = (this.ape.veh.rig.tracks.limbs || LIMBS)[f.s], r = [this.n[1], -this.n[0]], X = V.p[0] + r[0] * (x + ls), Z = V.p[2] + r[1] * (x + ls); let Y = V.p[1] + y + lu, N = null; for (let i = 0; i < 14 && !N; i++, Y -= 0.5) N = this.near(X, Z, Y, OFF + 2.5); Y += 0.5;
    if (!N) { o[0] = X - this.n[0] * OFF; o[1] = V.p[1] + y; o[2] = Z - this.n[1] * OFF; o[3] = this.n[0]; o[4] = this.n[1]; return o; } o[0] = N.x + N.nx * 0.12; o[1] = min(N.rim + 0.1, Y); o[2] = N.z + N.nz * 0.12; o[3] = N.nx; o[4] = N.nz; return o;
  }
  _reach(f, T, lu, ls) { const o = this._hold(f, lu, ls, this._o || (this._o = [])); this.ape._lift(f, T); f.tx = o[0]; f.ty = o[1]; f.tz = o[2]; f.hx = o[3]; f.hz = o[4]; }
  _take() { for (const f of this.ape.feet) this._reach(f, 0.3 + 0.08 * f.s, 0, 0); }
  _limbs(h, vu, vs, loose = false) {
    const A = this.ape, F = A.feet, sp = hypot(vu, vs), lead = sp > 0.3 ? STEP * 0.8 / sp : 0, V = A.veh;
    if (loose) { for (const f of F) { A._under(f, 0, 0); f.on = false; f.sw = 0.5; const y = V.p[1] - V.cgH + 0.15, k = min(1, h * 10); f.x += (f.tx - f.x) * k; f.z += (f.tz - f.z) * k; f.y += (y - f.y) * k; f.nx = f.nz = 0; f.ny = 1; } return; }
    for (const f of F) if (!f.on) { f.sw = min(1, f.sw + h / f.T); const k = smooth(f.sw), out = sin(PI * f.sw) * 0.7; f.nx = f.hx || 0; f.nz = f.hz || 0; f.ny = 0.05; f.x = f.fx + (f.tx - f.fx) * k + f.nx * out; f.y = f.fy + (f.ty - f.fy) * k; f.z = f.fz + (f.tz - f.fz) * k + f.nz * out; if (f.sw >= 1) { f.on = true; f.sw = 0; f.surf = ASPHALT; f.mu = 1; f.slip = 0; f.wet = 0; } }
    if (this.mode !== "wall") return; const o = this._p || (this._p = []); let worst = 0, pair = -1; for (const f of F) { this._hold(f, 0, 0, o); const e = hypot(f.x - o[0], f.y - o[1], f.z - o[2]), g = f.s === 0 || f.s === 3 ? 0 : 1; if (f.on && e > worst) { worst = e; pair = g; } }
    if (worst > (sp > 0.3 ? STEP : 0.8) && F.every(f => f.on)) for (const f of F) if ((f.s === 0 || f.s === 3 ? 0 : 1) === pair) this._reach(f, QUICK, vu * lead + vu * QUICK, vs * lead + vs * QUICK);
  }
  // A friend's ape: nothing but where it is says that it is on a wall
  follow(h) {
    const A = this.ape, V = A.veh, p = V.p, sole = p[1] - V.cgH; this._at(p[0], p[2]); if (!this.base) return false; const g = max(this.base.height(p[0], p[2]), this.roof(p[0], p[2], sole + 1)), N = sole > g + (this.mode ? 0.2 : 1) && abs(V.v[1]) < 8 ? this.near(p[0], p[2], p[1] - 1.6, OFF + 1.3) : null;
    if (!N) { if (this.mode) { this.mode = null; for (const f of A.feet) A._lift(f, 0.3); } this.cling = max(0, this.cling - h * 4); return false; }
    this.n = [N.nx, N.nz]; if (!this.mode) { this.mode = "wall"; this._take(); } A.two = true; A.rise = 1; this.cling = min(1, this.cling + h * 4); this._limbs(h, V.v[1], V.v[0] * N.nz - V.v[2] * N.nx); return true;
  }
}
function within(b, x, z) { let y = false; for (const e of b.edges) if ((e.z > z) !== (e.z + e.dz > z) && x < e.x + e.dx * (z - e.z) / e.dz) y = !y; return y; }
