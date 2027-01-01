// The police chase: its rules, the city's streets as a map to find the way on, and the computer's police drivers. No pictures here
// (js/heist.js draws it), so tests/heist.mjs plays whole chases without a browser.
//
// How one goes: drive to the gold and stop beside it while it is loaded. The alarm goes, and the police come. They know where you are
// for as long as any of them can see you; out of everyone's sight they go to where you were last seen and search from there, and a bar
// fills. Full, and you are away. Stopped with a police car beside you, another bar fills: full, and you are busted.
import { Vehicle } from "./physics.js";
import { touch, trunks } from "./contact.js";
import { hidden, smokeAt } from "./slicks.js";
import { COPS, HEAT, HEAT_SAID, POLICE_LEVELS } from "./police.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CELL = 16, KEY = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);      // (the city's grid of walls, js/city.js)
export const rnd = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- the streets
// Every corner and junction is a point; `D` after field(): how far each is from the target by road, `to`: the next point on the way there.
export class Roads {
  constructor(streets, least = 5.4) {
    const at = new Map(), X = [], Z = [], adj = [], E = this.edges = [];
    const node = (x, z) => { const k = x + "," + z; let i = at.get(k); if (i === undefined) { at.set(k, i = X.length); X.push(x / 10); Z.push(z / 10); adj.push([]); } return i; };
    for (const s of streets) { if (s.w < least) continue; const p = s.p;
      for (let i = 0; i + 3 < p.length; i += 2) { const a = node(p[i], p[i + 1]), b = node(p[i + 2], p[i + 3]); if (a === b) continue; const len = Math.hypot(X[a] - X[b], Z[a] - Z[b]), c = s.c || [-s.w / 2, s.w / 2]; adj[a].push(b, len); adj[b].push(a, len); E.push({ a, b, len, w: s.w, lo: Math.max(-s.w / 2, c[0]), hi: Math.min(s.w / 2, c[1]) }); } }
    this.edges = E; this.x = X; this.z = Z; this.adj = adj; this.n = X.length; this.D = new Float64Array(this.n).fill(Infinity); this.to = new Int32Array(this.n).fill(-1); for (const e of E) { e.off = 0; e.room = 2; } this._net();
  }
  _net() {
    const adj = this.adj, X = this.x, Z = this.z;
    // only the one big network: a loose end nobody can drive to is left out
    const part = new Int32Array(this.n).fill(-1); let best = 0, most = 0;
    for (let i = 0, id = 0; i < this.n; i++) { if (part[i] >= 0) continue; let n = 0; const q = [i]; part[i] = id; while (q.length) { const u = q.pop(); n++; for (let k = 0; k < adj[u].length; k += 2) if (part[adj[u][k]] < 0) { part[adj[u][k]] = id; q.push(adj[u][k]); } } if (n > most) { most = n; best = id; } id++; }
    this.edges = this.edges.filter(e => part[e.a] === best); this._at = null; this._by = new Map(); for (const e of this.edges) { this._by.set(e.a * 65536 + e.b, e); this._by.set(e.b * 65536 + e.a, e); }
    this.grid = new Map(); this.edges.forEach((e, i) => { const ax = X[e.a], az = Z[e.a], bx = X[e.b], bz = Z[e.b]; for (let cx = Math.floor(Math.min(ax, bx) / 32); cx <= Math.floor(Math.max(ax, bx) / 32); cx++) for (let cz = Math.floor(Math.min(az, bz) / 32); cz <= Math.floor(Math.max(az, bz) / 32); cz++) { const k = KEY(cx, cz); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(i); } });
  }
  // Which side of the middle of each street is clear of what stands in it (a tree, a tram stop, a wall): `off`, metres to the right from a
  // to b. A street with no clear way through is left out, for everyone.
  clear(city, world, half = 1.35) {
    const near = (x, z, y) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), c = city.grid.get(KEY(cx, cz)); let r = 9; if (!c) return r; const g = c.seg, q = c.dot; for (let i = 0; i < g.length; i += 7) { if (y > g[i + 6]) continue; const dx = g[i + 2] - g[i], dz = g[i + 3] - g[i + 1], u = clamp(((x - g[i]) * dx + (z - g[i + 1]) * dz) / (dx * dx + dz * dz), 0, 1); r = Math.min(r, Math.hypot(x - g[i] - dx * u, z - g[i + 1] - dz * u)); } for (let i = 0; i < q.length; i += 4) if (y <= q[i + 3]) r = Math.min(r, Math.hypot(x - q[i], z - q[i + 1]) - q[i + 2]); return r; };
    for (const e of this.edges) { const ax = this.x[e.a], az = this.z[e.a], dx = (this.x[e.b] - ax) / e.len, dz = (this.z[e.b] - az) / e.len, n = Math.max(1, Math.ceil(e.len / 1.5)), mid = (e.lo + e.hi) / 2; let best = -1, off = 0;
      const most = e.w / 2 - 1; for (const k of [0, mid, mid - 1, mid + 1, mid - 2, mid + 2, mid - 3.2, mid + 3.2, mid - 4.5, mid + 4.5, mid - 6, mid + 6]) { if (Math.abs(k) > most && k !== 0) continue; let r = 9; for (let i = 0; i <= n && r > best; i++) { const q = i / n * e.len, x = ax + dx * q - dz * k, z = az + dz * q + dx * k; r = Math.min(r, near(x, z, world.coarse(x, z) + 0.5)); } r = Math.min(r, 2.4); if (r > best + 0.05) { best = r; off = k; } }
      e.off = off; e.room = best; }
    const shut = this.edges.filter(e => e.room < half); for (const e of shut) for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { const A = this.adj[a]; for (let k = 0; k < A.length; k += 2) if (A[k] === b) { A.splice(k, 2); break; } }
    this.edges = this.edges.filter(e => e.room >= half); this._net(); return shut.length;
  }
  // The nearest street to a spot: { e, u (0 at a, 1 at b), x, z, d }. `way`: a heading, and the streets that run that way are preferred.
  near(x, z, way = null) {
    const cx = Math.floor(x / 32), cz = Math.floor(z / 32); let best = null, bd = Infinity;
    for (let r = 0; r < 12; r++) {
      if (best && (r - 1) * 32 > bd) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const c = this.grid.get(KEY(cx + i, cz + j)); if (!c) continue;
        for (const k of c) { const e = this.edges[k], ax = this.x[e.a], az = this.z[e.a], dx = this.x[e.b] - ax, dz = this.z[e.b] - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (e.len * e.len), 0, 1), px = ax + dx * u, pz = az + dz * u, d = Math.hypot(px - x, pz - z), q = d + (way ? 9 * (1 - Math.abs(way[0] * dx + way[1] * dz) / e.len) : 0); if (q < bd) { bd = q; best = { e, u, x: px, z: pz, d }; } } }
    }
    return best;
  }
  // How far everything is from a spot by road (Dijkstra, out to `reach` metres).
  field(x, z, reach = 1400) {
    const D = this.D, to = this.to, H = []; D.fill(Infinity); to.fill(-1); const s = this.at = this.near(x, z); if (!s) return;
    const push = (i, d, from) => { if (d >= D[i]) return; D[i] = d; to[i] = from; let k = H.length; H.push([d, i]); while (k) { const p = (k - 1) >> 1; if (H[p][0] <= H[k][0]) break; [H[p], H[k]] = [H[k], H[p]]; k = p; } };
    push(s.e.a, s.u * s.e.len, -2); push(s.e.b, (1 - s.u) * s.e.len, -2);
    while (H.length) { const [d, i] = H[0], q = H.pop(); if (H.length) { H[0] = q; for (let k = 0; ;) { let c = 2 * k + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[k][0] <= H[c][0]) break; [H[c], H[k]] = [H[k], H[c]]; k = c; } } if (d > D[i] || d > reach) continue; const A = this.adj[i]; for (let k = 0; k < A.length; k += 2) push(A[k], d + A[k + 1], i); }
  }
  // The way from a spot to the field's middle: flat [x, z, …] points, about `far` metres of it. fx, fz: the way the car points (turning round costs).
  way(x, z, fx, fz, far, out) {
    out.length = 0; const s = this.near(x, z, [fx, fz]), T = this.at; if (!s || !T) return Infinity; const { e, u } = s, dx = (this.x[e.b] - this.x[e.a]) / e.len, dz = (this.z[e.b] - this.z[e.a]) / e.len, al = fx * dx + fz * dz;
    if (e === T.e) { out.push(T.x, T.z); return Math.abs(u - T.u) * e.len; }
    const da = this.D[e.a] + u * e.len + (al > 0.3 ? 22 : 0), db = this.D[e.b] + (1 - u) * e.len + (al < -0.3 ? 22 : 0); let i = da < db ? e.a : e.b, len = da < db ? u * e.len : (1 - u) * e.len; const all = Math.min(da, db); if (!isFinite(all)) return Infinity;
    const put = (f, t, cut) => { const g = this._by.get(f * 65536 + t), o = g ? g.a === f ? g.off : -g.off : 0, ux = (this.x[t] - this.x[f]) / (g ? g.len : 1), uz = (this.z[t] - this.z[f]) / (g ? g.len : 1); if (!cut) out.push(this.x[f] - uz * o, this.z[f] + ux * o); out.push(this.x[t] - uz * o, this.z[t] + ux * o); };
    put(i === e.a ? e.b : e.a, i, true);
    for (let n = 0; n < 60; n++) { const j = this.to[i]; if (j < 0) break; put(i, j, Math.abs((this._by.get(i * 65536 + j) || e).off) < 0.1 && out.length > 0); len += Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]); i = j; if (len > far) return all; }
    out.push(T.x, T.z); return all;
  }
  // Straight on from a spot, as somebody driving on would: [{ x, z, tx, tz, w, lo, hi, d }] every `step` metres out to `far`.
  ahead(x, z, fx, fz, far, step = 12) {
    const o = [], s = this.near(x, z, [fx, fz]); if (!s) return o; let e = s.e, fwd = (this.x[e.b] - this.x[e.a]) * fx + (this.z[e.b] - this.z[e.a]) * fz >= 0, at = (fwd ? s.u : 1 - s.u) * e.len, done = 0, next = step; const seen = new Set();
    for (let n = 0; n < 80 && done < far; n++) {
      const a = fwd ? e.a : e.b, b = fwd ? e.b : e.a, tx = (this.x[b] - this.x[a]) / e.len, tz = (this.z[b] - this.z[a]) / e.len, left = e.len - at;
      while (next <= done + left && next <= far) { const q = at + next - done; o.push({ x: this.x[a] + tx * q, z: this.z[a] + tz * q, tx, tz, w: e.w, lo: fwd ? e.lo : -e.hi, hi: fwd ? e.hi : -e.lo, d: next, end: Math.min(q, e.len - q) }); next += step; }
      done += left; at = 0; seen.add(e); let best = null, bd = 0.2; for (const q of this._of(b)) { if (seen.has(q)) continue; const f = q.a === b, c = f ? q.b : q.a, k = ((this.x[c] - this.x[b]) * tx + (this.z[c] - this.z[b]) * tz) / q.len; if (k > bd) { bd = k; best = [q, f]; } } if (!best) break; [e, fwd] = best;
    }
    return o;
  }
  _of(i) { if (!this._at) { this._at = new Map(); for (const e of this.edges) for (const k of [e.a, e.b]) { const l = this._at.get(k); if (l) l.push(e); else this._at.set(k, [e]); } } return this._at.get(i) || []; }
}

// Can something at a see b? Walls stand in the way as high as they are (js/city.js keeps them in `grid`).
export function sees(city, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); if (len < 1) return true; let last = -1;
  for (let d = 0; d <= len + 7.9; d += 8) {
    const u = Math.min(1, d / len), k = KEY(Math.floor((ax + dx * u) / CELL), Math.floor((az + dz * u) / CELL)); if (k === last) continue; last = k; const c = city.grid.get(k); if (!c) continue; const g = c.seg;
    for (let i = 0; i < g.length; i += 7) { const ex = g[i + 2] - g[i], ez = g[i + 3] - g[i + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = ((g[i] - ax) * ez - (g[i + 1] - az) * ex) / den, q = ((g[i] - ax) * dz - (g[i + 1] - az) * dx) / den; if (t > 0 && t < 1 && q >= 0 && q <= 1 && g[i + 6] > ay + (by - ay) * t) return false; }
  }
  return true;
}

// ---------------------------------------------------------------- driving along a line of points
// The point to steer for on the line Q ([x, z, …], what is behind is dropped), and how fast: slow enough for every bend on it.
export function along(v, Q, top, lat) {
  const m = v.m, x = v.p[0], z = v.p[2], sp = v.fwdSpeed, fl = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / fl, fz = -m[8] / fl; while (Q.length > 2 && (Q[0] - x) * fx + (Q[1] - z) * fz < 1.5 && Math.hypot(Q[0] - x, Q[1] - z) < 14) Q.splice(0, 2);
  const look = clamp(4.5 + sp * 0.5, 6, 24), N = Q.length / 2; let px = x, pz = z, run = 0, got = false, ax = Q[N * 2 - 2], az = Q[N * 2 - 1], want = top;
  for (let i = 0; i < N && run < 130; i++) {
    const qx = Q[i * 2], qz = Q[i * 2 + 1], l = Math.hypot(qx - px, qz - pz); if (!got && run + l >= look) { const u = (look - run) / (l || 1); ax = px + (qx - px) * u; az = pz + (qz - pz) * u; got = true; } run += l;
    if (i + 1 < N && l > 0.5) { const nx = Q[i * 2 + 2] - qx, nz = Q[i * 2 + 3] - qz, th = Math.abs(wrap(Math.atan2(nx, nz) - Math.atan2(qx - px, qz - pz))); if (th > 0.12) { const vc = Math.sqrt(lat * (3.5 + 7.5 / Math.tan(Math.min(1.45, th / 2)))); want = Math.min(want, Math.sqrt(vc * vc + 2 * (lat * 0.8) * Math.max(0, run - 7))); } } px = qx; pz = qz;
  }
  return { x: ax, z: az, want };
}
// The pedals and the wheel for that: round the circle that goes through the point. err: how far off the nose it is, rad; ld: how far away.
export function steerTo(v, err, ld, want) {
  const sp = v.fwdSpeed, lock = v.rig.steer * Math.PI / 180 / (1 + Math.abs(sp) * 0.045), st = Math.abs(err) > 1.5 ? Math.sign(err) : clamp(Math.atan(2 * v.rig.wb * Math.sin(err) / Math.max(4, ld)) / lock * 1.15, -1, 1), over = sp - want;
  return want < 0.5 && sp < 2 ? { drive: 0, brake: 1, steer: st, reverse: false, handbrake: true } : { drive: over > 0.3 ? 0 : clamp(-over * 0.5 + 0.25, 0, 1), brake: over > 1 ? clamp(over * 0.22, 0, 1) : 0, steer: st, reverse: false, handbrake: false };
}

// ---------------------------------------------------------------- one police car
const IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
export class Cop {
  constructor(chase, kind) {
    this.c = chase; this.rig = COPS[kind]; this.kind = kind; this.cpu = true; this.gear = new Set(); this.veh = new Vehicle(this.rig, this.gear, chase.world, {}); this.veh.wideOwn = true; this.veh.cop = this; this.inp = IDLE; this.path = [];
    this.out = true; this.n = Cop.N = (Cop.N || 0) + 1; this.reset();
  }
  reset() { this.hurt = 0; this.wreck = 0; this.stun = 0; this.back = 0; this.stuck = 0; this.down = 0; this.look = 0; this.sees = false; this.seenT = 0; this.goal = null; this.far = 0; this.slot = 0; this.side = this.c.R() < 0.5 ? 1 : -1; this.ease = 0; this.lag = null; }
  get on() { return !this.out; }
  place(x, z, h) { this.reset(); this.out = false; this.veh.place(x, z, h); this.veh.events.length = 0; const s = this.c.entry || 0; this.veh.v[0] = Math.sin(h) * s; this.veh.v[2] = -Math.cos(h) * s; this.veh._wall = null; }
  // A hit, in hundredths of a patrol car: past what this car takes it is out of the chase. The officers inside are fine.
  take(k, by) { if (this.out || this.wreck) return false; this.hurt += k; if (this.hurt < this.rig.hp100) return false; this.wreck = 0.01; this.c.wrecked(this, by); return true; }
  // What the driver does now. T: what is chased: { x, z, vx, vz, v, r } or null (nobody in sight: `goal`, a place to go and look)
  drive(dt) {
    const v = this.veh, c = this.c, L = c.L, m = v.m; let fx = -m[6], fz = -m[8]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl; const sp = v.fwdSpeed, x = v.p[0], z = v.p[2];
    if (this.wreck) { this.wreck += dt; return IDLE; } if (this.stun > 0) { this.stun -= dt; return { drive: 0, brake: 0.25, steer: this.inp.steer * 0.95, reverse: false, handbrake: false }; }
    const P = c.known, tx = P.x, tz = P.z, d = Math.hypot(tx - x, tz - z), hunt = c.state === "chase";
    // the way there, looked up a few times a second; nearer than 45 m with nothing between them it drives straight at you
    if ((this.look -= dt) <= 0) { this.look = 0.22 + 0.06 * (this.n % 3); this.direct = hunt && d < 45 && this._open(x, z, tx, tz) || d < 9; if (!this.direct) { if (hunt || !this.goal) this.far = c.roads.way(x, z, fx, fz, 130, this.path); else { const g = this.goal; if (Math.hypot(g.x - x, g.z - z) < 16) { this.goal = null; } this.far = d; this._to(g, x, z, fx, fz); } } else this.far = d; }
    let ax, az, want, ld; const top = Math.min(c.pace, this.rig.vmax);
    if (this.direct) {
      // beside you, behind you, or in front of you: each car has a place to be, and once you are stopped they close in
      const T = P, tl = Math.hypot(T.fx, T.fz) || 1, ux = T.fx / tl, uz = T.fz / tl, slow = T.v < 5, half = T.r + this.rig.w / 2, S = this.slot, lead = clamp(d / 30, 0, 0.9) * (0.4 + 0.6 * L.ram);
      let ox = 0, oz = 0;      // along, across
      if (slow) { const q = [[-(T.L / 2 + v.L / 2 + 0.3), 0], [T.L / 2 + v.L / 2 + 0.6, 0], [0.4, half + 0.35], [0.4, -half - 0.35], [-(T.L / 2 + v.L / 2 + 2), 1.5]][S % 5]; ox = q[0]; oz = q[1]; }
      else if (S === 0) { ox = -T.L * 0.3; oz = c.heat >= 2 ? this.side * half * 0.55 : 0; }      // into the back corner, to turn you round
      else if (S === 1) { ox = T.L * 0.9 + v.L * 0.6; oz = this.side * 0.6; }            // past you and across
      else { ox = -T.L * 0.1; oz = (S & 1 ? -1 : 1) * half * 0.9; }
      ax = tx + ux * ox - uz * oz + T.vx * lead; az = tz + uz * ox + ux * oz + T.vz * lead;
      const gx = ax - x, gz = az - z, gap = gx * ux + gz * uz, gd = Math.hypot(gx, gz); ld = Math.max(3, gd);
      want = slow ? Math.min(12, gd * 1.1 - 0.5) : clamp(T.v + gap * 0.55 * (0.4 + 0.6 * L.ram) + 1.5, 4, T.v + 4 + 9 * L.ram); if (slow && gd < 1.6) want = 0;
      if (T.v > 6 && ux * fx + uz * fz < -0.4 && (tx - x) * fx + (tz - z) * fz > 0) want = Math.min(want, 2 + d * 0.16);      // you are coming straight at it: it slows and stands in your way, it does not meet you head on
      const e = Math.abs(wrap(Math.atan2(gx, -gz) - v.heading())); if (e > 0.5) want = Math.min(want, 4 + 10 / (0.3 + e));
    } else {
      // along the streets
      const Q = this.path; if (!Q.length) return IDLE; const q = along(v, Q, top, L.lat); ax = q.x; az = q.z; want = q.want;
      if (!hunt) want = Math.min(want, c.seek === "near" ? 11 : 16); ld = Math.hypot(ax - x, az - z);
      const e = Math.abs(wrap(Math.atan2(ax - x, -(az - z)) - v.heading())); if (e > 0.6) want = Math.min(want, 7);
      // what is in the lane ahead: go by on the side with more room
      const o = c.inWay(this, x, z, fx, fz, clamp(sp * 1.1, 8, 30)); if (o) { const s = o.side > 0 ? -1 : 1, k = o.w + this.rig.w / 2 + 0.5 - Math.abs(o.side), j = Math.min(1, ld / Math.max(4, o.f)); if (k > 0) { ax += -fz * s * k * j; az += fx * s * k * j; } if (o.v < sp && o.f < 4 + (sp - o.v) * 0.8 && Math.abs(o.side) < 1) want = Math.min(want, o.v + 4); }
    }
    // steering: the circle that goes through the point
    const err = wrap(Math.atan2(ax - x, -(az - z)) - v.heading()); let inp;
    if (this.back > 0) { this.back -= dt; return { drive: sp > 1 ? 0 : -1, brake: sp > 1 ? 1 : 0, steer: -Math.sign(err || 1) * (sp > 1 ? -1 : 1), reverse: sp <= 1, handbrake: false }; }
    if (smokeAt(c.world, x + fx * 4, v.p[1], z + fz * 4, v) > 0.4) want = Math.min(want, 6);      // (into smoke: nobody can see a thing)
    inp = steerTo(v, err, ld, want);
    // wedged, or pointing the wrong way in a narrow street: back up with the wheel over
    if (Math.abs(sp) < 0.8 && want > 2) { this.stuck += dt; if (this.stuck > (this.direct ? 1.1 : 0.9)) { this.stuck = 0; this.back = 1.1 + c.R() * 0.7; } } else this.stuck = Math.max(0, this.stuck - dt * 2);
    return inp;
  }
  _open(x, z, tx, tz) { const y = this.c.world.coarse(x, z) + 0.7; return this.c.city.sight(x, z, tx, tz, y) >= 1; }
  // the way to a place of its own, without losing the way to you that the others share
  _to(g, x, z, fx, fz) { const R = this.c.roads, D = R.D, to = R.to, at = R.at; R.D = R._D2 || (R._D2 = new Float64Array(R.n)); R.to = R._t2 || (R._t2 = new Int32Array(R.n)); R.field(g.x, g.z, 420); R.way(x, z, fx, fz, 130, this.path); R.D = D; R.to = to; R.at = at; }
}

// ---------------------------------------------------------------- the chase
export const GOLD = { first: 1000000, more: 500000 }, LOAD_S = 2.6, LOAD_M = 7, LOST_S = 4, SPIKED_S = 14;
const NEAR_M = 7.5, CHOP_S = 70, CHOP_OFF = 45, CHOP_UP = 42;
export class Chase {
  // o: { level, city (its grid of walls, sight, collide), world, data (streets, sights), seed, most (how many police cars at once), me() (the rig chased: a Vehicle), say(kind, text), safe (a child's drive: no arrest) }
  constructor(o) {
    Object.assign(this, { city: o.city, world: o.world, me: o.me, tell: o.say || (() => {}), safe: !!o.safe, most: o.most || 5 }); this.L = POLICE_LEVELS[o.level] || POLICE_LEVELS.medium; this.R = rnd(o.seed || (Math.random() * 1e9)); this.roads = o.roads || new Roads(o.data.streets); if (!o.roads) this.roads.clear(o.city, o.world);
    this.sights = (o.data.sights || []).map(s => ({ name: s[0], x: s[1], z: s[2] })); this.state = "go"; this.t = 0; this.heat = 0; this.top = 0; this.take = 0; this.bars = 0; this.load = 0; this.cool = 0; this.bust = 0; this.cops = []; this.blocks = []; this.wrecks = 0; this.hits = 0; this.pace = 20; this.fast = 0; this.unseen = 0; this.calls = []; this.blockT = 14; this.chop = null; this.chopT = 0; this.spiked = 0; this.known = { x: 0, z: 0, y: 0, vx: 0, vz: 0, v: 0, fx: 0, fz: -1, r: 1, L: 4.5 }; this.fieldT = 0; this.stash = []; this._w = []; this.entry = 0; this.lostAt = 0; this.escaped = 0;
  }
  // Somewhere to begin: on a street by one of the sights, another each time. { x, z, h }, or null.
  from() {
    const R = this.roads, S = this.sights.map(s => ({ s, q: R.near(s.x, s.z) })).filter(a => a.q && a.q.e.w >= 6.5 && a.q.e.len >= 8 && this._open(a.q)); if (S.length < 3) return null; const { q } = S[Math.floor(this.R() * S.length)], e = q.e, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len, k = q.u < 0.5 ? 1 : -1; return { x: q.x - dz * e.off, z: q.z + dx * e.off, h: Math.atan2(dx * k, -dz * k) };
  }
  // enough streets round a place for the police to come down (not at the end of one nobody can reach: no police, no chase)
  _open(q) { const R = this.roads; R.field(q.x, q.z, 400); let k = 0; for (const e of R.edges) { const d = Math.hypot(R.x[e.a] - q.x, R.z[e.a] - q.z); if (d > 60 && d < 215 && e.w >= 6.5 && e.len >= 8 && R.D[e.a] < 340) k++; } return k >= 24; }
  // Where the gold is: beside a street near one of the city's sights, a few hundred metres off by road.
  hide(n = 3) {
    const v = this.me(), x = v.p[0], z = v.p[2], R = this.roads; R.field(x, z, 3000); const all = [];
    for (const s of this.sights) { const q = R.near(s.x, s.z); if (!q) continue; const d = Math.min(R.D[q.e.a] + q.u * q.e.len, R.D[q.e.b] + (1 - q.u) * q.e.len); if (isFinite(d)) all.push({ s, q, d }); }
    for (const a of all.slice()) if (all.length > 4 && !this._open(a.q)) all.splice(all.indexOf(a), 1);
    const first = all.filter(a => a.d > 240 && a.d < 850), pool = first.length ? first : all.filter(a => a.d > 120).sort((a, b) => a.d - b.d).slice(0, 2), A = pool[Math.floor(this.R() * pool.length)] || all[0]; if (!A) return false;
    const list = [A]; for (const a of all.filter(a => a !== A && a.d > 100).sort(() => this.R() - 0.5)) { if (list.length >= n) break; if (list.every(b => Math.hypot(a.q.x - b.q.x, a.q.z - b.q.z) > 170)) list.push(a); }
    this.stash = list.map((a, k) => { const e = a.q.e, tx = (R.x[e.b] - R.x[e.a]) / e.len, tz = (R.z[e.b] - R.z[e.a]) / e.len, side = (a.s.x - a.q.x) * -tz + (a.s.z - a.q.z) * tx > 0 ? 1 : -1, off = side > 0 ? Math.max(0.5, e.hi - 1.6) : Math.min(-0.5, e.lo + 1.6), p = this.city.clear ? this.city.clear(a.q.x - tz * off, a.q.z + tx * off, this.world.coarse(a.q.x, a.q.z) + 0.6, 1, 4) : [a.q.x, a.q.z]; return { name: a.s.name, x: p[0], z: p[1], tx, tz, got: false, first: !k, worth: k ? GOLD.more : GOLD.first }; });
    return true;
  }
  get gold() { return this.stash.find(s => !s.got) || null; }
  get on() { return this.state === "chase" || this.state === "search"; }
  get over() { return this.state === "away" || this.state === "busted"; }
  get level() { return Math.max(0, Math.min(5, Math.floor(this.heat))); }
  // the next stash to show: the nearest one left
  next() { const v = this.me(); let b = null, bd = Infinity; for (const s of this.stash) if (!s.got) { const d = Math.hypot(s.x - v.p[0], s.z - v.p[2]); if (d < bd) { bd = d; b = s; } } return b; }

  // Every physics step, after the chased rig has moved.
  step(dt) {
    const v = this.me(); if (!this.cops.length && !this.blocks.length) return; const W = this._w; W.length = 0; W.push(v); for (const c of this.cops) if (!c.out) { c.inp = c.drive(dt); c.veh.step(dt, c.inp); trunks(c.veh, this.world); W.push(c.veh); }
    for (const b of this.blocks) for (const q of b.cars) { const a = q.v; q.p[0] += a[0] * dt; q.p[2] += a[2] * dt; q.yaw += q.w[1] * dt; const s = Math.hypot(a[0], a[2]), k = s > 1e-3 ? Math.max(0, s - 7 * dt) / s : 0; a[0] *= k; a[2] *= k; a[1] = 0; q.w[1] *= Math.exp(-dt * 3.2); this._turn(q); }
    for (let i = 0; i < W.length; i++) { const a = W[i]; for (let j = i + 1; j < W.length; j++) { const h = touch(a, W[j]); if (h > 1.5) this._met(a, W[j], h); } for (const b of this.blocks) for (const q of b.cars) { const h = touch(a, q); if (h > 2) { b.hit = true; if (a === v) { this.hits++; a._hit((h - 1.5) * 3, "rig"); this.tell("crash", h); } else if (a.cop) a.cop.stun = Math.max(a.cop.stun, 0.5); } } }
    for (const c of this.cops) if (!c.out) { const q = c.veh; this.city.collide(q, c.rig.w * 0.55); for (const e of q.events) if (e.type === "hit" && e.kind !== "rig" && e.amount > 22) c.take((e.amount - 22) * 0.9, "wall"); q.events.length = 0; if (!isFinite(q.p[0] + q.p[1] + q.p[2])) { c.out = true; q.place(0, 0, 0); } }
    if (this.blocks.length) this._spikes(v);
  }
  _turn(q) { const s = Math.sin(q.yaw), k = Math.cos(q.yaw); q.m[0] = k; q.m[2] = s; q.m[6] = -s; q.m[8] = k; }
  // Two rigs met: what it does to the police car in it, by how hard it was and who is heavier.
  _met(a, b, h) {
    const v = this.me(), mine = a === v ? b : b === v ? a : null;
    if (mine && mine.cop) { const c = mine.cop, k = clamp(v.mass / mine.mass, 0.55, 4); c.take(Math.max(0, h - 2.5) * 5.5 * k, "ram"); if (h * k > 5) c.stun = Math.max(c.stun, Math.min(1.8, h * k * 0.11)); v._hit((h - 1.5) * 3, "rig"); this.hits++; this.tell("crash", h); if (this.on && h > 4) this.heat = Math.min(this.L.most + 0.99, this.heat + 0.02); return; }
    for (const q of [a, b]) if (q.cop && h > 5) { q.cop.take((h - 5) * 3, "own"); q.cop.stun = Math.max(q.cop.stun, 0.3); }
  }
  wrecked(c, by) { c.by = by; if (by !== "wall" && by !== "roll" && by !== "own") this.wrecks++; if (this.on && by !== "wall" && by !== "own") this.heat = Math.min(this.L.most + 0.99, this.heat + 0.2); this.tell("wreck", c); this.calls.push(9 + this.R() * 7); }
  // A weapon's hit on one of ours (js/heist.js hands it over): k in hundredths of a patrol car.
  struck(veh, k) { const c = veh && veh.cop; if (c) { if (!c.out && !c.wreck) { c.stun = Math.max(c.stun, 0.35); c.take(k, "gun"); } return true; } const h = this.chop; if (h && veh === h.body) { h.hurt += k; if (h.hurt > 220 && !h.home) { h.home = true; this.tell("chopdown"); } return true; } return false; }

  // Once a frame of the game's clock.
  update(dt) {
    const v = this.me(), x = v.p[0], z = v.p[2], sp = Math.hypot(v.v[0], v.v[2]), ground = this.world.coarse(x, z), up = v.p[1] - v.cgH - ground; if (this.over) { this.endT = (this.endT || 0) + dt; this._chopper(dt); return; }
    this.fast = Math.max(sp, this.fast - dt * 1.1); this.flying = up > 5 ? (this.flying || 0) + dt : 0;
    if (this.state === "go" || this.on) this._loading(dt, x, z, sp, up); if (!this.on) return;
    this.t += dt; const L = this.L;
    // how hot it is: it climbs with the time they have you in sight
    const was = this.level; if (this.state === "chase") this.heat = Math.min(L.most + 0.99, this.heat + dt / (L.climb * (0.8 + 0.2 * this.heat))); if (this.level > was) { this.tell("heat", HEAT_SAID[this.level]); } this.top = Math.max(this.top, this.level);
    // who can see you
    if ((this._eye = (this._eye || 0) - dt) <= 0) { this._eye = 0.2; let any = false, fog = false; const still = sp < 1.2 && !this.flying, R = this.state === "chase" ? L.see * 1.25 : still ? Math.min(34, L.see * 0.42) : L.see, ty = v.p[1] - v.cgH + Math.min(1.5, v.rig.roof * 0.8);
      for (const c of this.cops) { c.sees = false; if (c.out || c.wreck) continue; const d = Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z); if (d > R * (up > 5 ? 1.5 : 1)) continue; if (this.state === "search" && d > 14) { const m = c.veh.m, k = ((x - c.veh.p[0]) * -m[6] + (z - c.veh.p[2]) * -m[8]) / d; if (k < 0.1) continue; }      // (searching, they look where they are going)
        c.sees = sees(this.city, c.veh.p[0], c.veh.p[1] + 0.7, c.veh.p[2], x, ty, z); if (c.sees && d > 5 && up < 4 && hidden(this.world, c.veh.p[0], c.veh.p[2], x, z, c.veh)) { c.sees = false; fog = true; } any = any || c.sees; }
      const h = this.chop; if (h) { h.sees = false; const d = Math.hypot(h.p[0] - x, h.p[2] - z); if (!h.home && d < (this.state === "chase" ? 110 : still ? 34 : 60)) { h.sees = sees(this.city, h.p[0], h.p[1], h.p[2], x, ty, z); if (h.sees && smokeAt(this.world, x, ty, z) > 0.6) { h.sees = false; fog = true; } any = any || h.sees; } } this.seen = any; this.fogged = fog && !any; }
    if (this.seen) { this.unseen = 0; this.lostAt = this.t; if (this.state === "search") { this.state = "chase"; this.cool = 0; this.tell("spotted"); for (const c of this.cops) c.goal = null; } } else this.unseen += dt; if (this.t < this.L.hot) this.unseen = Math.min(this.unseen, 0);      // (right after the alarm everybody in the street is on the phone: no slipping away unseen before they are even there)
    if (this.state === "chase" && this.unseen > LOST_S) { this.state = "search"; this.cool = 0; this.searchT = 0; this.tell("lost"); for (const c of this.cops) c.goal = null; }
    // what they know: where you are while you are in sight (a moment late), then where you were
    { const K = this.known, lag = Math.min(1, dt / Math.max(dt, L.slow * 0.5)); if (this.fogged) { K.vx *= 0.97; K.vz *= 0.97; } else if (this.state === "chase") { K.x += (x - K.x) * (Math.abs(x - K.x) + Math.abs(z - K.z) > 30 ? 1 : lag); K.z += (z - K.z) * (Math.abs(x - K.x) + Math.abs(z - K.z) > 30 ? 1 : lag); K.vx = v.v[0]; K.vz = v.v[2]; K.v = sp; K.y = v.p[1]; K.fx = sp > 3 ? v.v[0] : -v.m[6]; K.fz = sp > 3 ? v.v[2] : -v.m[8]; K.r = Math.max(v.halfTrack + 0.12, v.rig.w / 2); K.L = v.L; } else { K.vx = K.vz = K.v = 0; } }
    if ((this.fieldT -= dt) <= 0) { this.fieldT = this.state === "chase" ? 0.45 : 2; this.roads.field(this.known.x, this.known.z); }
    // nobody's car is given more than it has, but they drive to your pace: a little quicker than you have lately gone
    this.pace = clamp(Math.max(13, this.fast) * L.pace + (this.state === "chase" ? 4 : 0), 15, 72);
    if (this.state === "search") { this.searchT += dt; const still = sp < 1.2 && !this.flying; this.hiding = still; this.cool += dt * (still ? 1.5 : 1) / (L.cool * (0.72 + 0.14 * this.heat)); this.seek = this.searchT < 6 ? "go" : "near"; if (this.cool >= 1) return this._end("away"); this._search(); }
    this._units(dt, x, z); this._slots(x, z); this._blocks(dt, x, z, sp, v); this._chopper(dt);
    // the arrest
    let n = 0; for (const c of this.cops) if (!c.out && !c.wreck && Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z) < NEAR_M + v.L / 2 - 2) n++; this.close = n;
    if (n && sp < 2 && up < 2.5 && !this.safe) this.bust += dt / L.bust * (1 + 0.3 * (n - 1)); else this.bust = Math.max(0, this.bust - dt / 2); if (this.bust >= 1) return this._end("busted");
    if (this.spiked > 0 && (this.spiked -= dt) <= 0) { for (const w of v.wheels) if (w.spk) { w.spk = false; w.flat = false; } this.tell("air"); }
  }
  _end(how) { this.state = how; this.endT = 0; for (const w of this.me().wheels) if (w.spk) { w.spk = false; w.flat = false; } this.tell(how); }
  _loading(dt, x, z, sp, up) {
    let at = null; for (const s of this.stash) if (!s.got && (s.first || this.on) && Math.hypot(s.x - x, s.z - z) < LOAD_M) at = s; this.at = at; if (!at || sp > 1.8 || up > 4) { this.load = Math.max(0, this.load - dt); return; }
    this.load += dt / (at.first ? LOAD_S : LOAD_S * 0.75); if (this.load < 1) return; this.load = 0; at.got = true; this.take += at.worth; this.bars++;
    if (this.state === "go") { this.state = "chase"; this.heat = this.L.start; this.top = this.level; this.t = 0; this.unseen = 0; this.lostAt = 0; this.seen = false; const K = this.known; K.x = x; K.z = z; this.roads.field(x, z); this.calls = []; this._callAll(1.2); this.tell("alarm", at); } else { this.heat = Math.min(this.L.most + 0.99, this.heat + 0.6); this.unseen = Math.min(this.unseen, 0); if (this.state === "search") { this.state = "chase"; this.known.x = x; this.known.z = z; } this.tell("more", at); this.top = Math.max(this.top, this.level); }
  }
  // ---- who is out
  _roster() { const H = HEAT[Math.max(1, this.level)]; let a = H.cars.slice(0, Math.max(1, Math.min(this.most, H.cars.length - (this.level > 1 ? this.L.fewer : 0)))); if (this.L.fewer && this.level >= 4) a = [...a.slice(0, -1), "heavy"]; return a; }
  _callAll(t) { const n = this._roster().length; for (let i = 0; i < n; i++) this.calls.push(t + i * 2.2); }
  _units(dt, x, z) {
    const R = this._roster(), live = this.cops.filter(c => !c.out); for (let i = this.calls.length - 1; i >= 0; i--) this.calls[i] -= dt;
    // one that is out of it, or left far behind, goes home; its place is taken by another
    for (const c of live) { const d = Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z); c.down = c.veh.upY < 0.35 ? c.down + dt : 0; if (c.down > 2.2 && !c.wreck) c.take(999, "roll"); if (c.wreck) { if (c.wreck > 8 && d > 70 || c.wreck > 30 && d > 25) c.out = true; } else if (d > 330 || d > 150 && this.state === "chase" && !c.sees && (c.gone = (c.gone || 0) + dt) > 6) { c.out = true; c.gone = 0; } else if (d < 150) c.gone = 0; }
    const up = live.filter(c => !c.wreck && !c.out); if (up.length + this.calls.length < R.length) this.calls.push(2 + this.R() * 3);
    if (up.length >= R.length) { this.calls = this.calls.filter(t => t > 0); return; } const k = this.calls.findIndex(t => t <= 0); if (k < 0) return;
    const have = {}; for (const c of up) have[c.kind] = (have[c.kind] || 0) + 1; const want = R.find(q => { if (have[q] > 0) { have[q]--; return false; } return true; }) || R[0];
    let c = this.cops.find(c => c.out && c.kind === want); if (!c) { if (this.cops.filter(c => c.out === false).length >= this.most + 2) return; this.cops.push(c = new Cop(this, want)); this.tell("unit", c); } if (this._send(c, x, z)) this.calls.splice(k, 1); else this.calls[k] = 0.7;
  }
  // Brings one in on a street some way off that you cannot see, already rolling.
  _send(c, x, z) {
    const R = this.roads, E = R.edges, fresh = this.t < 25, n = fresh ? 60 : this.state === "chase" ? 90 : 120, far = (fresh ? 130 : 215) + (c.miss || 0) * 25, v = this.me(), sp = Math.hypot(v.v[0], v.v[2]);
    const near = E.filter(e => { const d = Math.hypot(R.x[e.a] - x, R.z[e.a] - z); return d > n && d < far && e.w >= 6.5 && e.len >= 8 && R.D[e.a] < 340 + (c.miss || 0) * 40; }); c.miss = Math.min(12, (c.miss || 0) + 1); if (!near.length) return false;
    for (let i = 0; i < 40; i++) { const e = near[Math.floor(this.R() * near.length)], mx = (R.x[e.a] + R.x[e.b]) / 2, mz = (R.z[e.a] + R.z[e.b]) / 2, d = Math.hypot(mx - x, mz - z); if (d < n * 0.9) continue;
      if (sp > 8 && i < 28 && ((mx - x) * v.v[0] + (mz - z) * v.v[2]) / (d * sp) < -0.2) continue;      // from ahead or the side, so that they can get to you at all
      if (!(c.miss > 4 && d > 170) && sees(this.city, mx, this.world.coarse(mx, mz) + 1.5, mz, x, v.p[1] + 1, z)) continue; if (this.cops.some(q => !q.out && Math.hypot(q.veh.p[0] - mx, q.veh.p[2] - mz) < 14)) continue;
      const to = R.D[e.a] < R.D[e.b] ? e.a : e.b, h = Math.atan2(R.x[to] - mx, -(R.z[to] - mz)), k = e.off, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len; this.entry = 9; c.place(mx - dz * k, mz + dx * k, h); this.entry = 0; c.miss = 0; return true; }
    return false;
  }
  // Who takes which place round you: the nearest goes for the back corner, the next gets ahead, the rest the sides.
  _slots(x, z) { const a = this.cops.filter(c => !c.out && !c.wreck).sort((p, q) => Math.hypot(p.veh.p[0] - x, p.veh.p[2] - z) - Math.hypot(q.veh.p[0] - x, q.veh.p[2] - z)); if ((this._sl = (this._sl || 0) + 1) % 30 && a.every(c => c._sl)) return; a.forEach((c, i) => { c.slot = i; c._sl = true; }); }
  // Out of sight: to where you were, then round the streets near it, each its own way.
  _search() { const K = this.known, R = this.roads; for (const c of this.cops) { if (c.out || c.wreck || c.goal) continue; if (this.searchT < 4 && !c.went) { c.goal = { x: K.x, z: K.z }; continue; } const far = 50 + Math.min(130, this.searchT * 7); for (let i = 0; i < 30; i++) { const e = R.edges[Math.floor(this.R() * R.edges.length)], x = R.x[e.a], z = R.z[e.a], d = Math.hypot(x - K.x, z - K.z); if (d < far && d > 15) { c.goal = { x, z }; break; } } } }
  // Anything in the lane ahead of a police car: { f how far, side (+ right), w half its width, v its speed along }, the nearest.
  inWay(c, x, z, fx, fz, far) {
    let best = null; const take = (ox, oz, w, vx, vz) => { const dx = ox - x, dz = oz - z, f = dx * fx + dz * fz; if (f < 2 || f > far || best && f > best.f) return; const s = -dx * fz + dz * fx; if (Math.abs(s) > w + c.rig.w / 2 + 0.4) return; best = { f, side: s, w, v: vx * fx + vz * fz }; };
    for (const q of this.cops) if (q !== c && !q.out) take(q.veh.p[0], q.veh.p[2], 1, q.veh.v[0], q.veh.v[2]); const T = this.city.traffic; if (T) for (const q of T.cars) if (q.on) take(q.x, q.z, 1, q.tx * q.v, q.tz * q.v); for (const b of this.blocks) for (const q of b.cars) take(q.p[0], q.p[2], 1.9, 0, 0); return best;
  }
  // ---- roadblocks and spike strips: across the street you are on, far enough ahead to do something about it
  _blocks(dt, x, z, sp, v) {
    for (let i = this.blocks.length - 1; i >= 0; i--) { const b = this.blocks[i]; b.t += dt; const d = Math.hypot(b.x - x, b.z - z), behind = (b.x - x) * v.v[0] + (b.z - z) * v.v[2] < 0; if (d > 260 || d > 90 && behind && b.t > 8) { this.blocks.splice(i, 1); this.tell("unblock", b); } }
    const H = HEAT[Math.max(1, this.level)]; if (!H.block || this.state !== "chase" || sp < 7 || this.flying || (this.blockT -= dt) > 0 || this.blocks.length > 1) return;
    const far = clamp(sp * 6.5, 85, 190), A = this.roads.ahead(x, z, v.v[0] / sp, v.v[2] / sp, far + 30, 10).filter(a => a.d > far * 0.72 && a.end > 7 && a.w > 6.4); if (!A.length) { this.blockT = 1.5; return; }
    const a = A[Math.floor(this.R() * A.length)], spikes = !!H.spikes && this.R() < 0.55, gap = this.R() < 0.5 ? 1 : -1; this.blockT = 17 + this.R() * 12 - this.level; const room = a.hi - a.lo, mid = (a.lo + a.hi) / 2, L = 4.96, cars = [], b = { x: a.x, z: a.z, tx: a.tx, tz: a.tz, t: 0, cars, strip: null, hit: false, spikes };
    // one car across a narrow street, two across a wide one; always room to squeeze by on one side
    const spot = (off, turn) => { const px = a.x - a.tz * off, pz = a.z + a.tx * off, heavy = this.level >= 4 && !cars.length; cars.push(this._parked(px, pz, Math.atan2(a.tx, -a.tz) + Math.PI / 2 + turn, heavy)); };
    if (!spikes) { const w = Math.max(2.6, room * 0.24), side = gap; if (room > 13) { spot(mid - side * (room / 2 - L / 2 - 0.3), 0.18 * side); spot(mid - side * (room / 2 - L * 1.5 - 0.9), -0.14 * side); } else spot(mid - side * Math.max(0.2, room / 2 - L / 2 - 0.1), 0.15 * side); b.gap = w; }
    else { spot(mid - gap * (room / 2 - 1.2), Math.PI / 2 + 0.1); const len = Math.min(room * 0.62, 9), c = mid + gap * (room / 2 - len / 2 - 0.6) * 0.55; b.strip = { ax: a.x - a.tz * (c - len / 2) - a.tx * 6, az: a.z + a.tx * (c - len / 2) - a.tz * 6, bx: a.x - a.tz * (c + len / 2) - a.tx * 6, bz: a.z + a.tx * (c + len / 2) - a.tz * 6 }; }
    this.blocks.push(b); this.tell("block", b);
  }
  _parked(x, z, yaw, heavy) { const kind = heavy ? "heavy" : Math.floor(x + z) & 1 ? "suv" : "patrol", r = COPS[kind], L = r.wb + r.fo + r.ro, q = { block: true, kind, p: [x, this.world.coarse(x, z) + 0.6, z], v: [0, 0, 0], w: [0, 0, 0], yaw, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: [L / 2, L / 2, r.w / 2], L, halfTrack: 0.85, cgH: 0.6, a: 9, rig: { roof: r.roof, w: r.w }, noseZ: -L / 2, tailZ: L / 2, mass: r.mass, inv: 1 / r.mass, Iy: r.mass * 2.3 }; this._turn(q); return q; }
  // A tire over the spikes goes flat; it is the police's strip, so theirs do not. Tracks, legs and rotors have none to lose.
  _spikes(v) {
    if (v.tracks || this.spiked > SPIKED_S - 3) return; let n = 0; for (const b of this.blocks) { const s = b.strip; if (!s || Math.hypot(b.x - v.p[0], b.z - v.p[2]) > 16) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      for (const w of v.wheels) { if (w.flat || w.gone || !w.contact) continue; const u = ((w.px - s.ax) * dx + (w.pz - s.az) * dz) / l2; if (u < -0.02 || u > 1.02) continue; const ex = w.px - s.ax - dx * u, ez = w.pz - s.az - dz * u; if (ex * ex + ez * ez < 0.3) { w.flat = w.spk = true; n++; } } }
    if (n) { const was = this.spiked > 0; this.spiked = SPIKED_S; if (!was) this.tell("spiked"); }
  }
  // ---- the helicopter: up at the top level, or as soon as you fly; it has fuel for a while, and it follows you from above and behind
  // The highest roof about here, for the helicopter to stay above.
  _roofs(x, z, n) { const a = Math.floor(x / CELL), b = Math.floor(z / CELL); let y = -1e9; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = this.city.grid.get(KEY(a + i, b + j)); if (c) for (let k = 6; k < c.seg.length; k += 7) if (c.seg[k] > y) y = c.seg[k]; } return y; }
  _chopper(dt) {
    const H = HEAT[Math.max(1, this.level)], v = this.me(), fly = this.flying > 3; if (this.chopT > 0) this.chopT -= dt;
    if (!this.chop) { if (this.over || !(H.chopper || fly) || this.chopT > 0 || this.state !== "chase") return; const a = this.R() * 6.283, x = v.p[0] + Math.sin(a) * 260, z = v.p[2] + Math.cos(a) * 260; this.chop = { p: [x, this.world.coarse(x, z) + 80, z], v: [0, 0, 0], yaw: 0, tilt: 0, lean: 0, fuel: CHOP_S, home: false, hurt: 0, sees: false }; const h = this.chop; h.body = { police: true, p: h.p, v: h.v, w: [0, 0, 0], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], rig: { id: "police-chopper", w: 2.4, roof: 3.1 }, cgH: 1.5, noseZ: -3.2, tailZ: 5.6, mass: 3200, inv: 1 / 3200, L: 8.8, halfTrack: 1.1, Ix: 9e4, Iy: 9e4, Iz: 9e4, a: 2, wheels: [] }; this.tell("chopper"); return; }
    const h = this.chop, K = this.state === "chase" ? this.known : Object.assign(this._circ || (this._circ = {}), { x: this.known.x + Math.cos(this.t * 0.35) * 45, z: this.known.z + Math.sin(this.t * 0.35) * 45, vx: 0, vz: 0, y: this.known.y }); if (!h.home && ((h.fuel -= dt) < 0 || this.over)) { h.home = true; if (!this.over) this.tell("fuel"); }
    let tx = K.x, tz = K.z, ty = Math.max(this.world.coarse(h.p[0], h.p[2]) + CHOP_UP, (fly ? v.p[1] + 12 : 0), h.roof = Math.max((h.roof || 0) - 5 * dt, this._roofs(h.p[0], h.p[2], 1) + 9, this._roofs(h.p[0] + h.v[0] * 2, h.p[2] + h.v[2] * 2, 1) + 9)); const dx = tx - h.p[0], dz = tz - h.p[2], d = Math.hypot(dx, dz) || 1; if (h.home) { tx = h.p[0] - dx / d * 100; tz = h.p[2] - dz / d * 100; ty += 50; if (d > 420) { this.chop = null; this.chopT = CHOP_OFF; this.tell("chopgone"); return; } } else if (d < 26) { tx = h.p[0]; tz = h.p[2]; } else { tx -= dx / d * 22; tz -= dz / d * 22; }
    const k = Math.min(1, dt * 0.9), want = [clamp((tx - h.p[0]) * 0.5 + K.vx * 0.8, -62, 62), clamp((ty - h.p[1]) * 0.9, -9, 24), clamp((tz - h.p[2]) * 0.5 + K.vz * 0.8, -62, 62)], ox = h.v[0], oz = h.v[2]; for (let i = 0; i < 3; i++) { h.v[i] += (want[i] - h.v[i]) * k; h.p[i] += h.v[i] * dt; }
    const aim = Math.hypot(h.v[0], h.v[2]) > 6 ? Math.atan2(h.v[0], -h.v[2]) : Math.atan2(dx, -dz), turn = wrap(aim - h.yaw); h.yaw += clamp(turn, -1.3 * dt, 1.3 * dt); const s = Math.sin(h.yaw), c = Math.cos(h.yaw), ax = (h.v[0] - ox) / Math.max(dt, 1e-3), az = (h.v[2] - oz) / Math.max(dt, 1e-3), f = h.v[0] * s - h.v[2] * c; h.tilt += (clamp(-f * 0.006 - (ax * s - az * c) * 0.02, -0.35, 0.25) - h.tilt) * Math.min(1, dt * 2); h.lean += (clamp(-turn * 0.5 * Math.min(1, f / 20), -0.4, 0.4) - h.lean) * Math.min(1, dt * 2);
    const m = h.body.m; m[0] = c; m[2] = s; m[6] = -s; m[8] = c;
  }
  // put them out of reach of a rig that has been set back on its wheels: nobody is stood on top of it
  spread() { const v = this.me(); for (const c of this.cops) if (!c.out && Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]) < 7) { c.stun = 1.5; c.back = 1; } }
  result() { return { how: this.state, gold: this.state === "away" ? this.take : 0, had: this.take, bars: this.bars, time: this.t, heat: this.top, wrecks: this.wrecks, level: this.L.id }; }
}
