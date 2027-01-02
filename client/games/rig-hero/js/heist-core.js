// The police chase: its rules, the city's streets as a map to find the way on, and the computer's police drivers. No pictures here
// (js/heist.js draws it), so tests/heist.mjs plays whole chases without a browser.
//
// How one goes: drive to the job (js/heist-jobs.js) and get something on board. The alarm goes, and the police come. They know where you
// are for as long as any of them can see you; out of everyone's sight they go to where you were last seen and search from there, and a bar
// fills. Full, and you are away; so are you at the safe house, if nobody sees you reach it (js/heist-ways.js). Stopped with a police car
// beside you, another bar fills: full, and you are busted, and all of it goes back.
import { asMember, PEOPLE } from "./heist-crew.js";
import { Vehicle } from "./physics.js";
import { touch, trunks } from "./contact.js";
import { hidden, slickness, smokeAt } from "./slicks.js";
import { CITIES } from "./heist-cities.js";
import { Edge, KEEP } from "./edge.js";
import { Trouble } from "./heist-trouble.js";
import { COPS, HEAT, HEAT_SAID, POLICE_LEVELS } from "./police.js";
import { RIG } from "./rigs.js";
import { GADGETS, makeJob } from "./heist-jobs.js";
import { Quill } from "./heist-quill.js";
import { layout, NARROW, Ways } from "./heist-ways.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CELL = 16, KEY = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);      // (the city's grid of walls, js/city.js)
// The other rig, when the driver brings it. at: how far along the streets it is best, m (and further the faster you go) · left: this far off and it is brought
// after you, but not sooner than `rest` s · ask: [nearest, farthest, the narrowest street, how far the police must be], and less where there is none
export const RIDE = { at: 110, left: 240, rest: 9, ask: [[55, 230, 6.5, 45], [40, 300, 5.5, 25], [20, 700, 0, 0]] };
export const rnd = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- the streets
// Every corner and junction is a point; `D` after field(): how far each is from the target by road, `to`: the next point on the way there.
// The streets a job is laid out on, the same in the menu (which has no walls to go by) as in the city. `heist` in city.json (from
// tools/rig-hero/cities.json) can leave out what nobody can drive to: { x0, x1, z0, z1 } in metres. In Boston that is the far side of the
// river: a fence stands across the bridge to Charlestown, so neither the police nor a planned way could get over it. Left out everywhere: what
// runs out of town, where every street is shut (js/edge.js).
export function townRoads(data, id) {      // id: the city's line in js/heist-cities.js
  const R = new Roads(data.streets), B = data.heist || {}, rim = data.box ? new Edge(data, id) : null; R.run = (CITIES[id] || {}).run || 0; const { x0 = -1e9, x1 = 1e9, z0 = -1e9, z1 = 1e9 } = B, in_ = i => (!rim || rim.depth(R.x[i], R.z[i]) > KEEP) && R.x[i] > x0 && R.x[i] < x1 && R.z[i] > z0 && R.z[i] < z1;
  R.edges = R.edges.filter(e => in_(e.a) && in_(e.b)); R.adj.forEach((A, i) => { for (let k = A.length - 2; k >= 0; k -= 2) if (!(in_(i) && in_(A[k]))) A.splice(k, 2); }); R._net(); return R;
}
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
  // A street nobody can drive any more. False, and nothing done, where that would leave a part of the city with no way to it.
  cut(e) { const was = this.edges, adj = this.adj, off = this._unlink(e); this.edges = was.filter(q => q !== e); const n = this.edges.length; this._net(); if (this.edges.length < n * 0.97) { off(); this.edges = was; this._net(); return false; } return true; }
  _unlink(e) { const back = []; for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { const A = this.adj[a]; for (let k = 0; k < A.length; k += 2) if (A[k] === b) { A.splice(k, 2); back.push([A, b]); break; } } return () => { for (const [A, b] of back) A.push(b, e.len); }; }
  // Shut for a while: still a street, but a long way round is quicker.
  _cost(e, d) { this.rev = (this.rev | 0) + 1; for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { const A = this.adj[a]; for (let k = 0; k < A.length; k += 2) if (A[k] === b) { A[k + 1] = d; break; } } }
  block(e) { e.shut = true; this._cost(e, e.len + 900); }
  reopen(e) { e.shut = false; this._cost(e, e.len); }
  // The nearest street to a spot: { e, u (0 at a, 1 at b), x, z, d }. `way`: a heading, and the streets that run that way are preferred.
  near(x, z, way = null) {
    const cx = Math.floor(x / 32), cz = Math.floor(z / 32); let best = null, bd = Infinity;
    for (let r = 0; r < (best ? 12 : 160) && this.edges.length; r++) {      // (on and on until there is one: across the river in Boston there is none for a long way)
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
    for (let n = 0; n < 2000; n++) { const j = this.to[i]; if (j < 0) break; put(i, j, Math.abs((this._by.get(i * 65536 + j) || e).off) < 0.1 && out.length > 0); len += Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]); i = j; if (len > far) return all; }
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
  constructor(chase, kind, rig) {
    this.c = chase; this.rig = rig || COPS[kind]; this.kind = kind; this.cpu = true; this.gear = new Set(); this.veh = new Vehicle(this.rig, this.gear, chase.world, {}); this.veh.wideOwn = true; this.veh.cop = this; this.inp = IDLE; this.path = [];
    this.out = true; this.n = Cop.N = (Cop.N || 0) + 1; this.reset();
  }
  reset() { this.prey = null; this.hurt = 0; this.wreck = 0; this.stun = 0; this.back = 0; this.stuck = 0; this.down = 0; this.look = 0; this.sees = false; this.seenT = 0; this.goal = null; this.far = 0; this.slot = 0; this.side = this.c.R() < 0.5 ? 1 : -1; this.ease = 0; this.lag = null; }
  get on() { return !this.out; }
  place(x, z, h) { this.reset(); this.out = false; this.veh.place(x, z, h); this.veh.events.length = 0; this.flat = 0; this.tight = false; const s = this.c.entry || 0; this.veh.v[0] = Math.sin(h) * s; this.veh.v[2] = -Math.cos(h) * s; this.veh._wall = null; }
  // A hit, in hundredths of a patrol car: past what this car takes it is out of the chase. The officers inside are fine.
  take(k, by) { if (this.out || this.wreck) return false; this.hurt += k; if (this.hurt < this.rig.hp100) return false; this.wreck = 0.01; this.c.wrecked(this, by); return true; }
  // What the driver does now. T: what is chased: { x, z, vx, vz, v, r } or null (nobody in sight: `goal`, a place to go and look)
  drive(dt) {
    const v = this.veh, c = this.c, L = c.L, m = v.m; let fx = -m[6], fz = -m[8]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl; const sp = v.fwdSpeed, x = v.p[0], z = v.p[2];
    if (this.wreck) { this.wreck += dt; return IDLE; } if (this.stun > 0 || c.green > 0 && !this.mate && (this.n * 7 + Math.floor(c.green / 1.3)) % 3 === 0) { this.stun = Math.max(0, this.stun - dt); return { drive: 0, brake: 0.25, steer: this.inp.steer * 0.95, reverse: false, handbrake: false }; }
    if (this.flat > 0) this.flat -= dt; const S = this.prey, P = S ? S.known : c.known, tx = P.x, tz = P.z, d = Math.hypot(tx - x, tz - z), hunt = (S || c.state === "chase") && !(c.jam > 0 && !this.sees);
    // the way there, looked up a few times a second; nearer than 45 m with nothing between them it drives straight at you
    if ((this.look -= dt) <= 0) { this.look = 0.22 + 0.06 * (this.n % 3); this.direct = hunt && d < 45 && this._open(x, z, tx, tz) || d < 9 && (hunt || !this.goal); /* (looking for you, it does not stay where it last saw you) */ if (this.rig.w > 1.95) { const q = c.roads.near(x, z); this.tight = !!q && q.e.w <= NARROW; } if (S) { if (!this.direct) { this.far = c.go({ x: tx, z: tz }, x, z, fx, fz, this.path, 1500); this.look = 0.5; } } else if (!this.direct) { const cut = hunt && this.slot === 1 && c.level >= 3 && d > 45 && P.v > 9 && c.cutOff(); if (cut && Math.hypot(cut.x - x, cut.z - z) > 18) { this.far = d; this._to(cut, x, z, fx, fz); } else if (hunt || !this.goal) this.far = c.roads.way(x, z, fx, fz, 130, this.path); else { const g = this.goal; if (Math.hypot(g.x - x, g.z - z) < 16) { this.goal = null; } this.far = d; this._to(g, x, z, fx, fz); } } else this.far = d; }
    let ax, az, want, ld, want0 = 99; const top = Math.min(c.pace, this.rig.vmax);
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
      if (S === 1 && c.level >= 4 && !slow && (x - tx) * ux + (z - tz) * uz > T.L * 0.5) want0 = T.v * 0.78;      // (from level 4 on the one in front slows you down while the others close the box)
      want = slow ? Math.min(12, gd * 1.1 - 0.5) : clamp(T.v + gap * 0.55 * (0.4 + 0.6 * L.ram) + 1.5, 4, T.v + 4 + 9 * L.ram); want = Math.min(want, want0); if (slow && gd < 1.6) want = 0;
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
    if (this.tight) want = Math.min(want, 6.5); if (this.flat > 0) want = Math.min(want, 8);      // (the big ones creep through an alley)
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
const HOME_S = 0.09;      // s of hiding for each meter to the safe house: the drive there at an easy 40 mph, corners and all, and a quarter on top
export const LOST_S = 4, SPIKED_S = 14;
const NEAR_M = 7.5, CHOP_S = 70, CHOP_OFF = 45, CHOP_UP = 42;
export class Chase {
  // o: { level, city (its grid of walls, sight, collide), world, data (streets, sights), seed, most (how many police cars at once), me() (the rig chased: a Vehicle), say(kind, thing), safe (a child's drive: no arrest),
  //   job, gadget, crew (js/heist-crew.js: members, or the names of roles), habits (what the detective knows), plan: { door, exit, swap, second } (the planning table) }
  constructor(o) {
    Object.assign(this, { city: o.city, world: o.world, me: o.me, tell: o.say || (() => {}), safe: !!o.safe, most: o.most || 5, plan: Object.assign({ door: 1, exit: 0, swap: -1, second: "" }, o.plan) }); this.L = POLICE_LEVELS[o.level] || POLICE_LEVELS.medium; this.seed = o.seed || 1 + Math.floor(Math.random() * 1e6); this.R = rnd(this.seed);
    this.town = CITIES[o.town] || {}; this.sights = (o.data.sights || []).map(s => ({ name: s[0], x: s[1], z: s[2] })); this.jobId = o.job || "bank"; this.big = this.jobId === "bank" && o.big || null; this.called = new Set(); this.dazzle = this.green = this.swift = this.fooled = this.owed = 0; this.lay = o.lay || layout(townRoads(o.data, o.town), this.sights, this.jobId, this.seed); this.roads = new Roads(o.data.streets); this.roads.clear(o.city, o.world);
    this.state = "go"; this.t = 0; this.heat = 0; this.top = 0; this.take = 0; this.bars = 0; this.cool = 0; this.bust = 0; this.cops = []; this.mates = []; this.blocks = []; this.wrecks = 0; this.hits = 0; this.pace = 20; this.fast = 0; this.unseen = 0; this.calls = []; this.blockT = 14; this.chop = null; this.chopT = 0; this.spiked = 0; this.known = { x: 0, z: 0, y: 0, vx: 0, vz: 0, v: 0, fx: 0, fz: -1, r: 1, L: 4.5 }; this.fieldT = 0; this._w = []; this.entry = 0; this.lostAt = 0; this.escaped = 0; this.peak = 1; this.credit = 0; this.form = null;
    this.used = {}; this.bonus = 0; this.masked = 0; this.tip = null; this.clouds = []; this.tacks = []; this.oil = this.world.spill = []; this.jam = 0; this.gadget = GADGETS[o.gadget] || GADGETS.none; this.shots = this.gadget.n; this.hold = 0; this.puff = 0; this.crew = (o.crew || []).map(asMember).filter(Boolean); this.shy = {}; this.rides = this.sk("driver") >= 1 ? 2 : this.sk("driver") ? 1 : 0; this.rideT = 0; this.quill = new Quill(this, o.habits, this.safe ? null : o.quill); this.posse = this.friends = () => []; this.along = along; this.steerTo = steerTo;
    this.perks = new Set(o.perks || []); this.ways = new Ways(this, this.lay, this.plan); this.loud = this.plan.way === "loud"; this.job = makeJob(this, this._stand(this.lay)); this.trouble = new Trouble(this, !this.safe && o.trouble); const D = this.lay.doors[this.plan.door]; this.late = (D ? D.late || 0 : 0) + 14 * this.sk("hacker") + (this.big && this.big.have.includes("museum") ? 8 : 0);
  }
  // the job's places, moved onto streets that are clear
  _stand(l) { const R = this.roads, W = this.world, go = (s, curb) => { const q = R.near(s.x, s.z); if (!q) return s; const e = q.e, far = Math.hypot(q.x - s.x, q.z - s.z), o = Object.assign({}, s, { off: e.off }); if (far > e.w / 2 + 3) { o.tx = (R.x[e.b] - R.x[e.a]) / e.len; o.tz = (R.z[e.b] - R.z[e.a]) / e.len; o.w = e.w; o.x = q.x; o.z = q.z; if (curb) { o.x -= o.tz * s.side * (e.w / 2 - 1.8); o.z += o.tx * s.side * (e.w / 2 - 1.8); } } if (curb && this.city.clear) { const p = this.city.clear(o.x, o.z, W.coarse(o.x, o.z) + 0.6, 1, 4); o.x = p[0]; o.z = p[1]; } return o; }; const shop = this.jobId === "bank" || this.jobId === "museum"; return Object.assign({}, l, { target: go(l.target, shop), sides: l.sides.map(s => go(s, true)), round: l.round.map(s => go(s)) }); }
  side(s) { return s.side || 1; }
  // ---- the crew (js/heist-crew.js). How good whoever does this is right now, 0 to 1: 0 is nobody, or somebody who has lost their nerve for a moment.
  who(role) { return this.crew.find(m => m.role === role) || null; }
  sk(role) { const m = this.who(role); return m && !(this.shy[role] > 0) ? m.skill : 0; }
  _panic(k) { for (const m of this.crew) if (!(this.shy[m.role] > 0) && this.R() > m.nerve + (1 - m.nerve) * (1 - k)) { this.shy[m.role] = 11 + this.R() * 6; this.tell("panic", m); return; } }
  // The driver, with your other rig: by themselves once the police have lost sight of you, and whenever you ask for it (js/heist-calls.js): asked for,
  // it always comes, police or not. Parked, it does not stay behind: drive far off and it is brought round again (owner, 2027-01-01: "I picked the
  // second get away and ordered someone to bring it to me but I never saw it").
  _ride(dt, x, z) {
    const W = this.ways, k = this.sk("driver"), S = W.swap && W.swap.brought ? W.swap : null, hunt = this.state === "chase"; if (this.owed > 0) { if ((this.owed -= dt) > 0) return; const s = this._park(x, z); if (!s) { this.owed = 0.5; return; } this.owed = 0; s.asked = true; if (!S) this.rides--; this._left(s); return; }
    if (!k || hunt && !(S && S.asked)) return; if (S) { S.t += dt; if (S.t < RIDE.rest || Math.hypot(S.x - x, S.z - z) < RIDE.left) return; S.t = RIDE.rest - 1; const s = this._park(x, z); if (s) { s.asked = S.asked; s.again = true; this._left(s); } return; }
    if (this.rides < 1 || !this.bars || (this.rideT += dt) < 12 - 9 * k) return; this.rideT = 0; const s = this._park(x, z); if (s) { this.rides--; this._left(s); }
  }
  _left(s) { s.brought = true; s.t = 0; this.rideT = 0; this.ways.swap = s; this.tell("ride", s); }
  // Where it is left: a street ahead of you that is a short drive away and that you can see down, with no police on it. Asks for less where there is none.
  _park(x, z) {
    const R = this.roads, W = this.ways, v = this.me(), sp = Math.hypot(v.v[0], v.v[2]), m = Math.hypot(v.m[6], v.m[8]) || 1, fx = sp > 3 ? v.v[0] / sp : -v.m[6] / m, fz = sp > 3 ? v.v[2] / sp : -v.m[8] / m, keep = [...W.paint, ...W.garages.flat(), ...W.scaffolds, W.exit, W.bolt].filter(Boolean), D = R.D, to = R.to, at = R.at; R.D = R._D2 || (R._D2 = new Float64Array(R.n)); R.to = R._t2 || (R._t2 = new Int32Array(R.n)); R.field(x, z, 1200); let best = null;
    for (const [near, far, w, law] of RIDE.ask) { let top = -1e9; for (const e of R.edges) { const a = (R.x[e.a] + R.x[e.b]) / 2, b = (R.z[e.a] + R.z[e.b]) / 2, d = Math.hypot(a - x, b - z), way = Math.min(R.D[e.a], R.D[e.b]); if (d < near || d > far || e.w < w || e.len < 12 || e.shut || way > far * 1.7 || keep.some(s => Math.hypot(s.x - a, s.z - b) < 16) || law && this.cops.some(c => !c.out && !c.wreck && Math.hypot(c.veh.p[0] - a, c.veh.p[2] - b) < law)) continue; const q = ((a - x) * fx + (b - z) * fz) / d * 90 - Math.abs(way - RIDE.at - sp * 2) * 0.35 + (this.city.sight && this.city.sight(x, z, a, b, v.p[1] + 1) >= 1 ? 45 : 0) + this.R() * 12; if (q > top) { const s = W.stand({ name: "the other rig", x: a, z: b, tx: (R.x[e.b] - R.x[e.a]) / e.len, tz: (R.z[e.b] - R.z[e.a]) / e.len, side: ((a - x) * -(R.z[e.b] - R.z[e.a]) + (b - z) * (R.x[e.b] - R.x[e.a])) > 0 ? -1 : 1 }, true); if (s) { top = q; best = s; } } } if (best) break; }
    R.D = D; R.to = to; R.at = at; return best;
  }
  // the way from a spot to a place, without losing the police's own map of the way to you
  go(g, x, z, fx, fz, path, far) { const R = this.roads, D = R.D, to = R.to, at = R.at; R.D = R._D2 || (R._D2 = new Float64Array(R.n)); R.to = R._t2 || (R._t2 = new Int32Array(R.n)); R.field(g.x, g.z, far); const d = R.way(x, z, fx, fz, 130, path); R.D = D; R.to = to; R.at = at; return d; }
  // a closed way round through a list of places: flat [x, z, …], the first point again at the end, and nowhere straight back on itself
  loop(L) {
    const R = this.roads, N = [], used = new Set(); for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; R.field(b.x, b.z, 4000); const q = R.near(a.x, a.z); if (!q) continue; let k = R.D[q.e.a] < R.D[q.e.b] ? q.e.a : q.e.b; for (let n = 0; n < 400 && k >= 0; n++) { const l = N[N.length - 1]; if (l !== k) { const g = l === undefined ? null : R._by.get(l * 65536 + k); if (g && !used.has(g)) { used.add(g); R._cost(g, g.len * 7); } N.push(k); } k = R.to[k]; } }
    for (const g of used) R._cost(g, g.len);      // (each leg keeps off the streets of the ones before, so that it goes round and not there and back)
    for (let go = true; go && N.length > 4;) { go = false; for (let i = 0; i < N.length; i++) { const n = N.length, a = N[i], c = N[(i + 2) % n]; if (a === N[(i + 1) % n]) { N.splice((i + 1) % n, 1); go = true; break; } if (a === c) { const d = [(i + 1) % n, (i + 2) % n].sort((p, q) => q - p); for (const k of d) N.splice(k, 1); go = true; break; } } }
    const P = []; N.forEach((k, i) => { const b = N[(i + 1) % N.length], g = R._by.get(k * 65536 + b), o = g ? g.a === k ? g.off : -g.off : 0, l = Math.hypot(R.x[b] - R.x[k], R.z[b] - R.z[k]) || 1; P.push(R.x[k] - (R.z[b] - R.z[k]) / l * o, R.z[k] + (R.x[b] - R.x[k]) / l * o); }); P.push(P[0], P[1]); return P;
  }
  // Where you begin: the way in that was planned. { x, z, h }, or null.
  from() { const s = this.lay.doors[this.plan.door] || this.lay.doors[0]; if (!s) return null; const R = this.roads, q = R.near(s.x, s.z), e = q.e, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len, T = this.job.goal() || this.lay.target; R.field(T.x, T.z, 4000); const k = R.D[e.b] < R.D[e.a] ? 1 : -1, u = clamp(q.u, 0.2, 0.8), x = R.x[e.a] + dx * e.len * u, z = R.z[e.a] + dz * e.len * u; return { x: x - dz * e.off, z: z + dx * e.off, h: Math.atan2(dx * k, -dz * k) }; }
  begin() { this.job.place(); { const b = this.who("blocker"); if (b && !this.shadow) this.mates.push(new Mate(this, b)); } for (const m of this.mates) m.join(); }
  get on() { return this.state === "chase" || this.state === "search"; }
  get over() { return this.state === "away" || this.state === "busted"; }
  // 1 to 5 (owner, 2027-01-01: "if you leave earlier, you start at a lower heat level ... If you crash a bunch of cop cars or you take too long to get away, the
  // heat levels start to rise. As you start to get away, the heat level decreases until it goes away"). Out of sight it goes down a light at a time.
  get level() { return Math.max(0, Math.min(5, this.state === "search" ? Math.ceil(this.heat - 1e-6) : Math.floor(this.heat))); }
  _hotter(k) { if (this.credit > 0 && k > 0) { const c = Math.min(k, this.credit); this.credit -= c; k -= c; } this.heat = clamp(this.heat + k, 1, this.L.most + 0.99); this.top = Math.max(this.top, this.level); }
  // Seconds out of sight until it is over, all else being equal. With something on board it takes a good while, longer than the drive to the safe house
  // (owner, 2027-01-02: "I always seem to wait out the police instead of go to the safe house, maybe we need to make the cooldown take longer"). With nothing on
  // board there is no safe house to go to, and a child need not sit about: there it is the short time it always was, and sitting still helps.
  get wait() { const L = this.L, long = this.bars > 0 && !this.safe, k = (this.town.hide || 1) * (0.72 + 0.14 * this.peak); return (long ? clamp(this._home() * HOME_S, L.wait * k, Math.max(L.wait * k, L.wait * 3)) : L.cool * k) / ((this.hiding && !long ? 1.5 : 1) * (1 + 0.35 * this.sk("lookout")) * (this.has("fake-plates") ? 1.25 : 1)); }
  // how far it was to the nearest safe house, as the crow flies, when they lost you (and again if it turns out to be another one)
  _home() { const W = this.ways, v = this.me(), E = W.exit; if (this._hm === undefined || this._hm.E !== E) this._hm = { E, d: Math.min(...[E, W.bolt].filter(Boolean).map(s => Math.hypot(s.x - v.p[0], s.z - v.p[2])), 1e5) % 1e5 }; return this._hm.d; }
  get left() { return this.state === "search" ? Math.max(0, 1 - this.cool) * this.wait : 0; }
  // how far round the place they last saw you they look: wider the longer it takes, so sitting still is no sure thing
  get net() { return 50 + Math.min(130, this.searchT * 7) + (this.bars > 0 && !this.safe ? clamp((this.searchT - 20) * 5, 0, 240) : 0); }
  _hide(k) { if (this.state !== "search") { this.peak = Math.max(1, this.level); this._hm = undefined; } this.state = "search"; this.cool = k; this._fade(); }
  _fade() { this.heat = this.peak * (1 - Math.min(1, this.cool)); }
  _found() { this.heat = Math.max(1, this.level); this.state = "chase"; this.cool = 0; }
  // How the inside job went, -1 to 1, once a job (js/heist-hands.js): most of the time it changes nothing. The same from a hand, a roll or a friend.
  settle(s, how) { if (this.form || this.over) return; const grade = s >= 0.6 ? 1 : s <= -0.5 ? -1 : 0; this.form = { grade, how, pay: grade > 0 ? 1.15 : grade < 0 ? 0.9 : 1 }; if (this.on) this._hotter(-grade); else this.credit = grade; this.tell("inside", this.form); }
  get bags() { return this.bars; }
  has(id) { const g = this.me().gear; return !!(g && g.has && g.has(id)); }      // a gear card on your rig (GEAR_IN.heist, js/rigs.js)
  // what is on board weighs so much less
  lighten(k) { const d = (this.kg || 0) * k; weigh(this.me(), -d); this.kg -= d; }
  // ---- what the job tells
  alarm(at) {
    if (this.state !== "go") return; const v = this.me(), x = v.p[0], z = v.p[2]; this.state = "chase"; this.heat = this.L.start; this.top = this.level; if (this.credit < 0) { this.credit = 0; this._hotter(1); } this._hotter((this.loud ? 1 : 0) + this.job.def.hot * Math.max(0, this.bars - 1)); this.t = 0; this.unseen = 0; this.lostAt = 0; this.seen = false; const K = this.known; K.x = x; K.z = z; this.roads.field(x, z); this.calls = []; this._callAll(2.5 + this.late + (this.big && at && at.found ? 8 : 0) + (this.job.id === "truck" && !this.job.open ? 7 : 0));      // (a truck still has to be opened, in the middle of the street)
    this.tell("alarm", at); this._panic(0.55);
  }
  // Something is on board: worth so much, and so heavy. Each one makes them angrier.
  bag(worth, kg, at, second) {
    this.bars++; const v = this.me(); kg *= 1 - 0.5 * this.sk("muscle"); if (second) this.second.bag(worth, kg); else { this.take += worth; weigh(v, kg); this.kg = (this.kg || 0) + kg; } this.tell("bag", { worth, at, second: !!second, kg }); if (this.state === "go") { if (!at.quiet) this.alarm(at); return; } if (!this.on) return;
    if (this.state === "search") this._found(); const lv = this.level; this._hotter(this.job.def.hot); if (this.level > lv) this.tell("heat", HEAT_SAID[this.level]); this.unseen = Math.min(this.unseen, 0); { this.known.x = v.p[0]; this.known.z = v.p[2]; }
  }
  // Lost them with nothing on board: they give up, and the job is still there.
  _calm() { this.state = "go"; this.heat = 0; this.cool = this.bust = 0; this.calls = []; for (const c of this.cops) c.out = true; this.blocks = []; this.tip = null; if (this.chop) this.chop.home = true; this.job.calm(); this.tell("calm"); }
  mark(k) { this.used[k] = (this.used[k] || 0) + 1; }
  // Gone from under their noses: a new color, another rig. They look for what you were.
  _vanish(k) { const K = this.known, v = this.me(); K.x = v.p[0]; K.z = v.p[2]; K.v = 0; this._hide(Math.min(0.9, this.cool + k)); this.searchT = 0; this.unseen = 5; this.seen = false; this._eye = 1; this.masked = 30; for (const c of this.cops) { c.sees = false; c.goal = null; } }
  // A spot ahead of you on the street you are on, for the car that means to be there first.
  cutOff() { if (this._ct === undefined || this.t - this._ct > 0.8) { const v = this.me(), s = Math.hypot(v.v[0], v.v[2]); this._ct = this.t; const A = s > 6 ? this.roads.ahead(v.p[0], v.p[2], v.v[0] / s, v.v[2] / s, clamp(s * 5, 60, 140), 20) : []; this._cut = A.length ? A[A.length - 1] : null; } return this._cut; }
  // ---- the gadget
  use() {
    if (!this.shots || this.hold > 0 || this.over || this.safe && !this.on) return false; const g = this.gadget.id, v = this.me(), m = v.m, at = k => [v.p[0] + m[6] * (v.tailZ + k), v.p[2] + m[8] * (v.tailZ + k)]; this.shots--; this.hold = this.gadget.hold; this.mark("gadget");
    if (g === "smoke") this.puff = 1.3; else if (g === "oil") { const p = at(1.6); this.oil.push({ x: p[0], z: p[1], r: 2.8, t: 45 }); } else if (g === "tacks") { const p = at(1.4); this.tacks.push({ x: p[0], z: p[1], h: v.heading(), r: 2.5, t: 40, n: 3 }); } else if (g === "jammer") { this.jam = 12; this.calls = this.calls.map(t => t + 12); } this.tell("gadget", g); return true;
  }
  _gadgets(dt) {
    const v = this.me(), wise = this.quill.on("gadget"); if (this.hold > 0) this.hold -= dt; if (this.jam > 0 && (this.jam -= dt) <= 0) this.tell("radio"); if (this.puff > 0) { this.puff -= dt; if ((this._pf = (this._pf || 0) - dt) <= 0) { this._pf = 0.16; this.clouds.push({ x: v.p[0] + v.m[6] * (v.tailZ + 1), y: v.p[1], z: v.p[2] + v.m[8] * (v.tailZ + 1), r: 1.5, t: 11 }); } }
    for (const q of this.clouds) { q.t -= dt; q.r = Math.min(5.2, q.r + dt * 3.5) * (q.t < 2 ? 1 - dt * 0.4 : 1); } this.clouds = this.clouds.filter(q => q.t > 0); for (const q of this.tacks) q.t -= dt; this.tacks = this.tacks.filter(q => q.t > 0 && q.n > 0); for (let i = this.oil.length - 1; i >= 0; i--) if ((this.oil[i].t -= dt) <= 0) this.oil.splice(i, 1);
    for (const c of this.cops) { if (c.out || c.wreck) continue; const x = c.veh.p[0], z = c.veh.p[2], sp = Math.abs(c.veh.fwdSpeed), met = (q, r, k) => { if (Math.hypot(q.x - x, q.z - z) > r) return false; const S = c.met || (c.met = new Set()); if (S.has(q)) return false; S.add(q); if (S.size > 40) S.clear(); return !(wise && this.R() < 0.6) && sp > k; };
      for (const q of this.clouds) if (q.r > 3 && met(q, q.r * 0.8, 6)) { c.stun = Math.max(c.stun, 0.55); c.inp = Object.assign({}, c.inp, { steer: (this.R() - 0.5) * 0.9 }); } for (const q of this.oil) if (slickness(q) > 0.4 && met(q, q.r + 0.8, 5)) { c.stun = Math.max(c.stun, 1.5); c.veh.w[1] += (this.R() < 0.5 ? -1 : 1) * 2.4; this.tell("slip", c); } for (const q of this.tacks) if (met(q, q.r + 0.6, 2)) { q.n--; c.flat = 14; c.stun = Math.max(c.stun, 0.4); c.take(45, "tacks"); this.tell("tacked", c); } }
  }
  // smoke between two points
  foggy(ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; for (const q of this.clouds) { const u = clamp(((q.x - ax) * dx + (q.z - az) * dz) / l2, 0, 1); if (Math.hypot(q.x - ax - dx * u, q.z - az - dz * u) < q.r * 0.75) return true; } return false; }

  // Every physics step, after the chased rig has moved.
  step(dt) {
    const v = this.me(), J = this.job; this.ways.step(dt); this.trouble.step(dt); J.step(dt); const W = this._w; W.length = 0; W.push(v, ...J.bodies, ...this.ways.junk); for (const q of this.friends()) { q.cop = { mate: true, friend: true }; W.push(q); } for (const q of J.drives()) this.city.collide(q, q.rig.w * 0.5); for (const c of this.mates) if (!c.out) { c.inp = c.drive(dt); c.veh.step(dt, c.inp); trunks(c.veh, this.world); W.push(c.veh); } for (const c of this.cops) if (!c.out) { c.inp = c.drive(dt); c.veh.step(dt, c.inp); trunks(c.veh, this.world); W.push(c.veh); }
    for (const b of this.blocks) for (const q of b.cars) { const a = q.v; q.p[0] += a[0] * dt; q.p[2] += a[2] * dt; q.yaw += q.w[1] * dt; const s = Math.hypot(a[0], a[2]), k = s > 1e-3 ? Math.max(0, s - 7 * dt) / s : 0; a[0] *= k; a[2] *= k; a[1] = 0; q.w[1] *= Math.exp(-dt * 3.2); this._turn(q); }
    for (let i = 0; i < W.length; i++) { const a = W[i]; if (a.scrap) continue; for (let j = i + 1; j < W.length; j++) { if (a.tram && (W[j].tram || W[j].scrap) || a === v && W[j].cop && W[j].cop.friend) continue; const h = touch(a, W[j]); if (h > 1.5) this._met(a, W[j], h); } for (const b of this.blocks) for (const q of b.cars) { const h = touch(a, q); if (h > 2) { b.hit = true; if (a === v) { this.hits++; a._hit((h - 1.5) * 3, "rig"); this.tell("crash", h); } else if (a.cop && !a.cop.mate) a.cop.stun = Math.max(a.cop.stun, 0.5); } } }
    for (const c of [...this.cops, ...this.mates]) if (!c.out) { const q = c.veh; this.city.collide(q, c.rig.w * 0.55); for (const e of q.events) if (e.type === "hit" && e.kind !== "rig" && e.amount > 22) c.take((e.amount - 22) * 0.9, "wall"); q.events.length = 0; if (!isFinite(q.p[0] + q.p[1] + q.p[2])) { c.out = true; q.place(0, 0, 0); } }
    if (this.blocks.length || this.on && this.city.rim) this._spikes(v);
  }
  _turn(q) { const s = Math.sin(q.yaw), k = Math.cos(q.yaw); q.m[0] = k; q.m[2] = s; q.m[6] = -s; q.m[8] = k; }
  // Two rigs met: what it does to the police car in it, by how hard it was and who is heavier.
  _met(a, b, h) {
    const v = this.me(), mine = a === v ? b : b === v ? a : null, L = a.loot ? a : b.loot ? b : null; if (L) { const q = L === a ? b : a; if (q === v) { L.loot.take_(Math.max(0, h - 1.5) * 11 * clamp(v.mass / 2600, 0.75, 2.2)); v._hit((h - 1.5) * 2, "rig"); this.hits++; this.tell("crash", h); } else if (q.cop && q.cop.mate) L.loot.take_(Math.max(0, h - 2) * 8); return; }
    if (a.tram || b.tram || a.scrap || b.scrap) { const q = a.tram || a.scrap ? b : a; if (q === v) { v._hit((h - 1.5) * 3, "rig"); this.hits++; this.tell("crash", h); } else if (q.cop && !q.cop.mate) { q.cop.take(Math.max(0, h - 3) * 5, "own"); q.cop.stun = Math.max(q.cop.stun, 0.5); } return; }
    { const A = a.cop, B = b.cop, M = A && A.mate ? A : B && B.mate ? B : null; if (M) { const q = M === A ? B : A; if (q && !q.mate) { const k = M.hard || 1; q.take(Math.max(0, h - 1.5) * 7 * k, "mate"); q.stun = Math.max(q.stun, Math.min(2.2, (0.25 + h * 0.13) * k)); this.tell("block!", q); } return; } }
    if (mine && mine.cop) { const c = mine.cop, k = clamp(v.mass / mine.mass, 0.55, 4) * (v.ram && (mine.p[0] - v.p[0]) * -v.m[6] + (mine.p[2] - v.p[2]) * -v.m[8] > v.a * 0.9 ? 1.35 : 1); c.take(Math.max(0, h - 2.5) * 5.5 * k, "ram"); if (h * k > 5) c.stun = Math.max(c.stun, Math.min(1.8, h * k * 0.11)); v._hit((h - 1.5) * 3, "rig"); this.hits++; this.tell("crash", h); if (this.on && h > 4) this._hotter(0.02); return; }
    for (const q of [a, b]) if (q.cop && h > 5) { q.cop.take((h - 5) * 3, "own"); q.cop.stun = Math.max(q.cop.stun, 0.3); }
  }
  wrecked(c, by) { c.by = by; if (by !== "wall" && by !== "roll" && by !== "own") this.wrecks++; if (this.on && by !== "wall" && by !== "own") { if (this.state === "search") this._found(); this._hotter(0.34); } this.tell("wreck", c); this.calls.push(9 + this.R() * 7); }
  // A weapon's hit on one of ours (js/heist.js hands it over): k in hundredths of a patrol car.
  struck(veh, k) { if (veh && veh.loot) { veh.loot.take_(k * 0.8); return true; } const c = veh && veh.cop; if (c && c.mate) return true; if (c) { if (!c.out && !c.wreck) { c.stun = Math.max(c.stun, 0.35); c.take(k, "gun"); } return true; } const h = this.chop; if (h && veh === h.body) { h.hurt += k; if (h.hurt > 220 && !h.home) { h.home = true; this.tell("chopdown"); } return true; } return false; }

  // Once a frame of the game's clock.
  update(dt) {
    const v = this.me(), x = v.p[0], z = v.p[2], sp = Math.hypot(v.v[0], v.v[2]), ground = this.world.coarse(x, z), up = v.p[1] - v.cgH - ground; this._gadgets(dt); if (this.masked > 0) this.masked -= dt; if (this.over) { this.endT = (this.endT || 0) + dt; this._chopper(dt); return; }
    this.fast = Math.max(sp, this.fast - dt * 1.1); this.flying = up > 5 ? (this.flying || 0) + dt : 0;
    if (!(this.ways.inGarage > 8)) this.job.update(dt, x, z, sp, up); this.ways.update(dt, x, z, sp, up); if (this.second) this.second.update(dt); if (!this.on) return;
    this.t += dt; if (this.dazzle > 0) this.dazzle -= dt; if (this.green > 0) this.green -= dt; if (this.fooled > 0) { this.fooled -= dt; if (!this.seen) this.unseen += dt; } if (this.state === "chase" || this.owed > 0) this._ride(dt, x, z); const L = this.L; for (const k in this.shy) if (this.shy[k] > 0 && (this.shy[k] -= dt) <= 0) this.tell("nerve", this.who(k));
    // how hot it is: it climbs with the time they have you in sight
    const was = this.level; if (this.state === "chase") this.heat = Math.min(L.most + 0.99, this.heat + dt / (L.climb * (0.8 + 0.2 * this.heat))); if (this.level > was) { this.tell("heat", HEAT_SAID[this.level]); if (this.level > 2) this._panic(0.5); } this.top = Math.max(this.top, this.level); this.quill.update(dt, x, z, sp); this.trouble.update(dt, x, z, sp); this.inAlley = this.ways.alley(x, z);
    // who can see you
    if ((this._eye = (this._eye || 0) - dt) <= 0) { this._eye = 0.2; let any = false, fog = false; const still = sp < 1.2 && !this.flying, dim = (this.inAlley ? 0.6 : 1) * (this.masked > 0 && this.state === "search" ? 0.4 : 1), R = dim * (this.state === "chase" ? L.see * 1.25 : still ? Math.min(34, L.see * 0.42) : L.see), ty = v.p[1] - v.cgH + Math.min(1.5, v.rig.roof * 0.8);
      for (const c of this.cops) { c.sees = false; if (c.out || c.wreck) continue; const d = Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z); if (d > R * (up > 5 ? 1.5 : 1)) continue; if (this.state === "search" && d > 14) { const m = c.veh.m, k = ((x - c.veh.p[0]) * -m[6] + (z - c.veh.p[2]) * -m[8]) / d; if (k < 0.1) continue; }      // (searching, they look where they are going)
        c.sees = !(this.dazzle > 0) && !this.foggy(c.veh.p[0], c.veh.p[2], x, z) && sees(this.city, c.veh.p[0], c.veh.p[1] + 0.7, c.veh.p[2], x, ty, z); if (c.sees && d > 5 && up < 4 && hidden(this.world, c.veh.p[0], c.veh.p[2], x, z, c.veh)) { c.sees = false; fog = true; } any = any || c.sees; }
      const h = this.chop; if (h) { h.sees = false; const d = Math.hypot(h.p[0] - x, h.p[2] - z); if (!h.home && !(this.dazzle > 0) && d < (this.state === "chase" ? 110 : still ? 34 : 60)) { h.sees = !(this.jam > 0) && !this.foggy(x, z, x, z) && sees(this.city, h.p[0], h.p[1], h.p[2], x, ty, z); if (h.sees && smokeAt(this.world, x, ty, z) > 0.6) { h.sees = false; fog = true; } any = any || h.sees; } } if (!any) for (const q of this.posse()) if (Math.hypot(q.p[0] - x, q.p[2] - z) < R * 1.3 && !this.foggy(q.p[0], q.p[2], x, z) && sees(this.city, q.p[0], q.p[1] + 0.7, q.p[2], x, ty, z) && !(up < 4 && hidden(this.world, q.p[0], q.p[2], x, z, q))) any = true; this.seen = any; this.fogged = fog && !any; }
    if (this.tip && (this.tip.t -= dt) <= 0) { const K = this.known; if (this.state === "search") { K.x = this.tip.x; K.z = this.tip.z; this.searchT = 0; for (const c of this.cops) c.goal = null; this.tell("tip"); } this.tip = null; }
    if (this.seen) { this.masked = 0; this.unseen = 0; this.lostAt = this.t; if (this.state === "search") { this._found(); this.tell("spotted"); for (const c of this.cops) c.goal = null; } } else if (!this.quill.tracing) this.unseen += dt; if (this.t < this.L.hot) this.unseen = Math.min(this.unseen, 0);      // (right after the alarm everybody in the street is on the phone: no slipping away unseen before they are even there)
    if (this.state === "chase" && this.unseen > (this.jam > 0 ? 1.6 : LOST_S)) { this._hide(0); this.searchT = 0; this.tell("lost"); for (const c of this.cops) c.goal = null; }
    // what they know: where you are while you are in sight (a moment late), then where you were
    { const K = this.known, lag = Math.min(1, dt / Math.max(dt, L.slow * 0.5)); if (this.fogged) { K.vx *= 0.97; K.vz *= 0.97; } else if (this.state === "chase") { K.x += (x - K.x) * (Math.abs(x - K.x) + Math.abs(z - K.z) > 30 ? 1 : lag); K.z += (z - K.z) * (Math.abs(x - K.x) + Math.abs(z - K.z) > 30 ? 1 : lag); K.vx = v.v[0]; K.vz = v.v[2]; K.v = sp; K.y = v.p[1]; K.fx = sp > 3 ? v.v[0] : -v.m[6]; K.fz = sp > 3 ? v.v[2] : -v.m[8]; K.r = Math.max(v.halfTrack + 0.12, v.rig.w / 2); K.L = v.L; } else { K.vx = K.vz = K.v = 0; } }
    if ((this.fieldT -= dt) <= 0) { this.fieldT = this.state === "chase" ? 0.45 : 2; this.roads.field(this.known.x, this.known.z); }
    // nobody's car is given more than it has, but they drive to your pace: a little quicker than you have lately gone
    this.pace = clamp(Math.max(13, this.fast) * L.pace + (this.state === "chase" ? 4 : 0), 15, 72);
    if (this.state === "search") { this.searchT += dt; const still = sp < 1.2 && !this.flying; this.hiding = still; this.cool += this.quill.tracing ? 0 : dt / this.wait; this._fade(); this.seek = this.searchT < 6 ? "go" : "near"; if (this.cool >= 1) return this.bars ? this._end("away") : this._calm(); this._search(); if (this.cool < 0.85 && !(this.owed > 0)) this._ride(dt, x, z); }
    this._units(dt, x, z); this._slots(x, z); this._blocks(dt, x, z, sp, v); this._chopper(dt);
    // the arrest
    let n = 0; for (const c of this.cops) if (!c.out && !c.wreck && Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z) < NEAR_M + v.L / 2 - 2) n++; for (const q of this.posse()) if (Math.hypot(q.p[0] - x, q.p[2] - z) < NEAR_M + v.L / 2 - 1) n++; this.close = n;
    if (n && sp < 2 && up < 2.5 && !this.safe) this.bust += dt / L.bust * (1 + 0.3 * (n - 1)); else this.bust = Math.max(0, this.bust - dt / 2); if (this.bust >= 1) return this._end("busted");
    if (this.spiked > 0 && (this.spiked -= dt) <= 0) { for (const w of v.wheels) if (w.spk) { w.spk = false; w.flat = false; } this.tell("air"); }
  }
  _end(how) { if (this.over) return; this.state = how; this.endT = 0; weigh(this.me(), -(this.kg || 0)); this.kg = 0; const C = this.job.cond, S = this.second; if (S && !S.out) { if (how === "away") this.take += S.take; this.saved = S.take * (C == null ? 1 : C) * (1 - this.crew.reduce((s, m) => s + m.cut, 0)); } this.haul = this.take; if (C != null) this.take *= C; this.take *= 1 + this.bonus; this.cut = this.take * this.crew.reduce((s, m) => s + m.cut, 0); this.take = Math.round((this.take - this.cut) / 1000) * 1000; for (const w of this.me().wheels) if (w.spk) { w.spk = false; w.flat = false; } this.tell(how); }
  // ---- who is out
  _roster() { const H = HEAT[Math.max(1, this.level)]; let a = H.cars.slice(0, Math.max(1, Math.min(this.most, H.cars.length - (this.level > 1 ? this.L.fewer : 0)))); if (this.L.fewer && this.level >= 4) a = [...a.slice(0, -1), "heavy"]; for (let k = Math.floor((this.bars - 1) / 3) - this.L.fewer; k > 0 && a.length < this.most; k--) a.push("pursuit"); return a; }      // (and one more for every three things after the first)
  _callAll(t) { const n = this._roster().length; for (let i = 0; i < n; i++) this.calls.push(t + i * 2.2); }
  _units(dt, x, z) {
    const K = this.known, lost = this.state === "search", R = this._roster(), live = this.cops.filter(c => !c.out), her = this.quill.car; if (her && !her.out && !her.wreck && R.length > 1) R.shift();      // (the detective comes in place of one of them)
    for (let i = this.calls.length - 1; i >= 0; i--) this.calls[i] -= dt;
    // one that is out of it, or left far behind, goes home; its place is taken by another
    for (const c of live) { const T = c.prey ? c.prey.known : null, d = T ? Math.hypot(c.veh.p[0] - T.x, c.veh.p[2] - T.z) : Math.min(Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z), lost ? Math.hypot(c.veh.p[0] - K.x, c.veh.p[2] - K.z) : 1e9); c.down = c.veh.upY < 0.35 ? c.down + dt : 0; if (c.down > 2.2 && !c.wreck) c.take(999, "roll"); if (c.wreck) { if (c.wreck > 8 && d > 70 || c.wreck > 30 && d > 25) c.out = true; } else if (d > (T ? 700 : lost ? 330 + this.net : 330) || d > 150 && this.state === "chase" && !c.sees && !T && (c.gone = (c.gone || 0) + dt) > 6) { c.out = true; c.gone = 0; } else if (d < 150) c.gone = 0; }
    const up = live.filter(c => !c.wreck && !c.out && c.kind !== "quill"); if (up.length + this.calls.length < R.length) this.calls.push(2 + this.R() * 3);
    if (this.jam > 0) return; if (up.length >= R.length) { this.calls = this.calls.filter(t => t > 0); return; } const k = this.calls.findIndex(t => t <= 0); if (k < 0) return;
    const have = {}; for (const c of up) have[c.kind] = (have[c.kind] || 0) + 1; const want = R.find(q => { if (have[q] > 0) { have[q]--; return false; } return true; }) || R[0];
    let c = this.cops.find(c => c.out && c.kind === want); if (!c) { if (this.cops.filter(c => c.out === false && c.kind !== "quill").length >= this.most + 2) return; c = this.hire(want); } if (this._send(c, x, z)) this.calls.splice(k, 1); else this.calls[k] = 0.7;
  }
  hire(kind) { const c = new Cop(this, kind); this.cops.push(c); this.tell("unit", c); return c; }
  // Brings one in on a street some way off that you cannot see, already rolling.
  _send(c, x, z) {
    const R = this.roads, E = R.edges, fresh = this.t < 25, n = fresh ? 60 : this.state === "chase" ? 90 : 120, far = (fresh ? 130 : 215) + (c.miss || 0) * 25, v = this.me(), sp = Math.hypot(v.v[0], v.v[2]), lost = this.state === "search", K = this.known;      // (while they look for you: round where they last saw you, not round you. Who is well away has the road to themselves)
    const near = E.filter(e => { const d = Math.hypot(R.x[e.a] - x, R.z[e.a] - z); return d > n && (lost ? Math.hypot(R.x[e.a] - K.x, R.z[e.a] - K.z) : d) < far && e.w >= 6.5 && e.len >= 8 && R.D[e.a] < 340 + (c.miss || 0) * 40; }); c.miss = Math.min(12, (c.miss || 0) + 1); if (!near.length) return false;
    for (let i = 0; i < 40; i++) { const e = near[Math.floor(this.R() * near.length)], mx = (R.x[e.a] + R.x[e.b]) / 2, mz = (R.z[e.a] + R.z[e.b]) / 2, d = Math.hypot(mx - x, mz - z); if (d < n * 0.9) continue;
      if (!lost && sp > 8 && i < 28 && ((mx - x) * v.v[0] + (mz - z) * v.v[2]) / (d * sp) < -0.2) continue;      // from ahead or the side, so that they can get to you at all
      if (!(c.miss > 4 && d > 170) && sees(this.city, mx, this.world.coarse(mx, mz) + 1.5, mz, x, v.p[1] + 1, z)) continue; if (this.cops.some(q => !q.out && Math.hypot(q.veh.p[0] - mx, q.veh.p[2] - mz) < 14)) continue;
      const to = R.D[e.a] < R.D[e.b] ? e.a : e.b, h = Math.atan2(R.x[to] - mx, -(R.z[to] - mz)), k = e.off, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len; this.entry = 9; c.place(mx - dz * k, mz + dx * k, h); this.entry = 0; c.miss = 0; return true; }
    return false;
  }
  // Who takes which place round you: the nearest goes for the back corner, the next gets ahead, the rest the sides.
  _slots(x, z) { const a = this.cops.filter(c => !c.out && !c.wreck && !c.prey).sort((p, q) => Math.hypot(p.veh.p[0] - x, p.veh.p[2] - z) - Math.hypot(q.veh.p[0] - x, q.veh.p[2] - z)); if ((this._sl = (this._sl || 0) + 1) % 30 && a.every(c => c._sl)) return; a.forEach((c, i) => { c.slot = i; c._sl = true; }); }
  // Out of sight: to where you were, then round the streets near it, each its own way.
  _search() { const K = this.known, R = this.roads; for (const c of this.cops) { if (c.out || c.wreck) continue; const v = c.veh.v, g = c.goal; if (Math.abs(v[0]) + Math.abs(v[2]) > 1) c.idle = this.t; if (g && (this.searchT > g.till || this.t - c.idle > 4)) { c.goal = null; c.idle = this.t; } /* (somewhere they cannot get to: another place) */ if (c.goal) continue; if (this.searchT < 4 && !c.went) { c.goal = { x: K.x, z: K.z, till: 14 }; continue; } const far = this.net; for (let i = 0; i < 30; i++) { const e = R.edges[Math.floor(this.R() * R.edges.length)], x = R.x[e.a], z = R.z[e.a], d = Math.hypot(x - K.x, z - K.z); if (d < far && d > 15) { c.goal = { x, z, till: this.searchT + 30 }; break; } } } }
  // Anything in the lane ahead of a police car: { f how far, side (+ right), w half its width, v its speed along }, the nearest.
  inWay(c, x, z, fx, fz, far) {
    let best = null; const take = (ox, oz, w, vx, vz) => { const dx = ox - x, dz = oz - z, f = dx * fx + dz * fz; if (f < 2 || f > far || best && f > best.f) return; const s = -dx * fz + dz * fx; if (Math.abs(s) > w + c.rig.w / 2 + 0.4) return; best = { f, side: s, w, v: vx * fx + vz * fz }; };
    for (const q of this.cops) if (q !== c && !q.out) take(q.veh.p[0], q.veh.p[2], 1, q.veh.v[0], q.veh.v[2]); const T = this.city.traffic; if (T) for (const q of T.spots) if (q.on) take(q.x, q.z, 1, q.tx * q.v, q.tz * q.v); for (const b of this.blocks) for (const q of b.cars) take(q.p[0], q.p[2], 1.9, 0, 0); for (const q of this.job.bodies) take(q.p[0], q.p[2], 1.4, q.v[0], q.v[2]); for (const q of this.ways.junk) take(q.p[0], q.p[2], 2.2, 0, 0); return best;
  }
  // ---- roadblocks and spike strips: across the street you are on, far enough ahead to do something about it
  _blocks(dt, x, z, sp, v) {
    for (let i = this.blocks.length - 1; i >= 0; i--) { const b = this.blocks[i]; b.t += dt; const d = Math.hypot(b.x - x, b.z - z), behind = (b.x - x) * v.v[0] + (b.z - z) * v.v[2] < 0; if (d > 260 || d > 90 && behind && b.t > 8) { this.blocks.splice(i, 1); this.tell("unblock", b); } }
    const H = HEAT[Math.max(1, this.level)]; if (!H.block && !this.trap || this.jam > 0 || this.state !== "chase" || sp < 7 || this.flying || (this.blockT -= dt) > 0 || this.blocks.length > 1) return;
    const far = clamp(sp * 6.5, 85, 190) * (1 + 0.2 * this.sk("lookout")) * (this.has("police-scanner") ? 1.2 : 1), A = this.roads.ahead(x, z, v.v[0] / sp, v.v[2] / sp, far + 30, 10).filter(a => a.d > far * 0.72 && a.end > 7 && (a.w > NARROW || this.trap && a.w > 5)); if (!A.length) { this.blockT = 1.5; return; }
    const a = A[Math.floor(this.R() * A.length)], slim = a.w <= NARROW, spikes = slim || !!H.spikes && this.R() < 0.55, gap = this.R() < 0.5 ? 1 : -1; this.blockT = 17 + this.R() * 12 - this.level; if (spikes) this.trap = false; this._wall(a, spikes, gap);
  }
  // The detective's own, across a street you use too often (js/heist-quill.js). known: you were told
  wall(a, spikes, known) { const b = this._wall(a, spikes, this.R() < 0.5 ? 1 : -1, true); b.known = known; this.tell("quilltrap", b); }
  _wall(a, spikes, gap, hers = false) {
    const slim = a.w <= NARROW, room = a.hi - a.lo, mid = (a.lo + a.hi) / 2, L = 4.96, cars = [], b = { x: a.x, z: a.z, tx: a.tx, tz: a.tz, t: 0, cars, strip: null, hit: false, spikes };
    // one car across a narrow street, two across a wide one; always room to squeeze by on one side
    const spot = (off, turn) => { const px = a.x - a.tz * off, pz = a.z + a.tx * off, heavy = this.level >= 4 && !cars.length; cars.push(this._parked(px, pz, Math.atan2(a.tx, -a.tz) + Math.PI / 2 + turn, heavy)); };
    if (!spikes) { const w = Math.max(2.6, room * 0.24), side = gap; if (room > 13) { spot(mid - side * (room / 2 - L / 2 - 0.3), 0.18 * side); spot(mid - side * (room / 2 - L * 1.5 - 0.9), -0.14 * side); } else spot(mid - side * Math.max(0.2, room / 2 - L / 2 - 0.1), 0.15 * side); b.gap = w; }
    else { if (!slim) spot(mid - gap * (room / 2 - 1.2), Math.PI / 2 + 0.1); const len = Math.min(room * (slim ? 0.75 : 0.62), 9), c = mid + gap * (room / 2 - len / 2 - 0.6) * 0.55; b.strip = { ax: a.x - a.tz * (c - len / 2) - a.tx * 6, az: a.z + a.tx * (c - len / 2) - a.tz * 6, bx: a.x - a.tz * (c + len / 2) - a.tx * 6, bz: a.z + a.tx * (c + len / 2) - a.tz * 6 }; }
    b.hers = hers; this.blocks.push(b); if (!hers) this.tell("block", b); return b;
  }
  _parked(x, z, yaw, heavy) { const kind = heavy ? "heavy" : Math.floor(x + z) & 1 ? "suv" : "patrol", r = COPS[kind], L = r.wb + r.fo + r.ro, q = { block: true, kind, p: [x, this.world.coarse(x, z) + 0.6, z], v: [0, 0, 0], w: [0, 0, 0], yaw, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: [L / 2, L / 2, r.w / 2], L, halfTrack: 0.85, cgH: 0.6, a: 9, rig: { roof: r.roof, w: r.w }, noseZ: -L / 2, tailZ: L / 2, mass: r.mass, inv: 1 / r.mass, Iy: r.mass * 2.3 }; this._turn(q); return q; }
  // A tire over the spikes goes flat; it is the police's strip, so theirs do not. Tracks, legs and rotors have none to lose.
  _spikes(v) {
    if (v.tracks || this.spiked > 0 && this.spiked > (this.spikeS || SPIKED_S) - 3) return; let n = 0; for (const b of this.city.rim ? this.blocks.concat(this.city.rim.strips_(v.p[0], v.p[2])) : this.blocks) { const s = b.strip; if (!s || Math.hypot(b.x - v.p[0], b.z - v.p[2]) > 16) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      for (const w of v.wheels) { if (w.flat || w.gone || !w.contact) continue; const u = ((w.px - s.ax) * dx + (w.pz - s.az) * dz) / l2; if (u < -0.02 || u > 1.02) continue; const ex = w.px - s.ax - dx * u, ez = w.pz - s.az - dz * u; if (ex * ex + ez * ez < 0.3) { w.flat = w.spk = true; n++; } } }
    if (n) { const was = this.spiked > 0; this.spiked = this.spikeS = SPIKED_S * (1 - 0.65 * this.sk("mechanic")); if (!was) this.tell("spiked"); }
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
  result() { return { how: this.state, gold: this.state === "away" ? this.take : 0, had: this.haul == null ? this.take : this.haul, cut: this.cut || 0, crew: this.crew.filter(m => m.cut).map(m => m.id), bonus: this.bonus, cond: this.job.cond, job: this.jobId, big: this.big, form: this.form, used: Object.assign({}, this.used), bars: this.bars, time: this.t, heat: this.top, wrecks: this.wrecks, level: this.L.id, trod: [...this.quill.trod], quillOut: this.quill.out }; }
  // ---- changing rigs in the middle of it: the city is loaded again with the other one, and this is what goes along
  save() { return { seed: this.seed, exit: this.ways.exits.indexOf(this.ways.exit), fate: this.trouble.done, form: this.form, credit: this.credit, heat: this.heat, top: this.top, t: this.t, take: this.take, bars: this.bars, kg: this.kg || 0, wrecks: this.wrecks, cool: this.cool, used: this.used, shots: this.shots, job: this.job.save(), paint: this.ways.paint.map(s => s.cool), quill: this.quill.save(), rides: this.rides, called: [...this.called] }; }
  resume(k) { this.job.resume(k.job); Object.assign(this, { heat: k.heat, top: k.top, t: k.t, take: k.take, bars: k.bars, wrecks: k.wrecks, used: k.used, shots: k.shots, rides: k.rides | 0 }); this.ways.swap = null; if (k.exit >= 0) this.ways.exit = this.ways.exits[k.exit] || this.ways.exit; if (k.fate) this.trouble.done = true; this.ways.paint.forEach((s, i) => { s.cool = k.paint[i] || 0; }); this.quill.load(k.quill); for (const q of k.called || []) this.called.add(q); weigh(this.me(), k.kg); this.kg = k.kg; this.calls = []; this._callAll(6); this.form = k.form || null; this.credit = k.credit || 0; if (this.state !== "search") this.heat = k.heat; this._vanish(0); this.cool = k.cool; if (k.cool > 0) { this.peak = Math.max(1, k.heat / (1 - Math.min(0.9, k.cool))); this._fade(); } }
  dispose() { this.ways.dispose(); this.world.spill = null; }
}
// What is on board makes the rig heavier: slower away, longer to stop, harder to turn.
export function weigh(v, kg) { if (!kg || !v.mass) return; const k = (v.mass + kg) / v.mass; v.mass += kg; v.inv = 1 / v.mass; v.Ix *= k; v.Iy *= k; v.Iz *= k; }

// ---------------------------------------------------------------- a computer driver on your side, who gets in their way
class Mate extends Cop {
  constructor(c, who) { super(c, "suv", RIG[PEOPLE[who.id].rig] || RIG["ford-bronco"]); this.who = who; this.hard = 0.45 + 0.75 * who.skill; this.mate = true; this.pt = 0; this.foe = null; }
  join() { const c = this.c, v = c.me(), R = c.roads, h = v.heading(), x = v.p[0] - Math.sin(h) * 14, z = v.p[2] + Math.cos(h) * 14, q = R.near(x, z, [Math.sin(h), -Math.cos(h)]); if (q) this.place(q.x - (R.z[q.e.b] - R.z[q.e.a]) / q.e.len * q.e.off, q.z + (R.x[q.e.b] - R.x[q.e.a]) / q.e.len * q.e.off, h); }
  take() { return false; }
  drive(dt) {
    const c = this.c, v = this.veh, m = v.m, me = c.me(), fl = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / fl, fz = -m[8] / fl, x = v.p[0], z = v.p[2], sp = v.fwdSpeed, d = Math.hypot(me.p[0] - x, me.p[2] - z), spd = Math.hypot(me.v[0], me.v[2]); if (v.upY < 0.3) { this.down += dt; if (this.down > 2) { this.down = 0; this.join(); } } if (this.stun > 0) this.stun -= dt;
    if (d > 190) { this.far2 = (this.far2 || 0) + dt; if (this.far2 > 5 && c._send(this, me.p[0], me.p[2])) this.far2 = 0; } else this.far2 = 0;
    const shy = c.shy.blocker > 0; if ((this.pt -= dt) <= 0) { this.pt = 0.3; let b = null, bd = shy ? 0 : 60;      // (out of nerve: keeps well behind)
      for (const q of c.cops) if (!q.out && !q.wreck) { const a = Math.hypot(q.veh.p[0] - x, q.veh.p[2] - z), k = Math.hypot(q.veh.p[0] - me.p[0], q.veh.p[2] - me.p[2]); if (k < 70 && a < bd && this._open(x, z, q.veh.p[0], q.veh.p[2])) { bd = a; b = q; } } this.foe = b; if (!b) c.go({ x: me.p[0], z: me.p[2] }, x, z, fx, fz, this.path, 1500); }
    let ax, az, want; const f = this.foe; if (f && !f.out && !f.wreck) { const q = f.veh, t = clamp(Math.hypot(q.p[0] - x, q.p[2] - z) / 25, 0, 0.9); ax = q.p[0] + q.v[0] * t; az = q.p[2] + q.v[2] * t; want = Math.hypot(q.v[0], q.v[2]) + 6; } else { if (d < (shy ? 45 : 13)) { ax = x + fx * 9; az = z + fz * 9; want = Math.min(spd, d - (shy ? 38 : 6)); } else { if (!this.path.length) return IDLE; const q = along(v, this.path, Math.min(38, spd + 4 + d * 0.15), 5.8); ax = q.x; az = q.z; want = q.want; } const o = c.inWay(this, x, z, fx, fz, clamp(sp * 1.1, 8, 26)); if (o) { const s = o.side > 0 ? -1 : 1, k = o.w + this.rig.w / 2 + 0.5 - Math.abs(o.side), j = Math.min(1, Math.hypot(ax - x, az - z) / Math.max(4, o.f)); if (k > 0) { ax += -fz * s * k * j; az += fx * s * k * j; } } }
    const err = wrap(Math.atan2(ax - x, -(az - z)) - v.heading()); if (Math.abs(err) > 0.7) want = Math.min(want, 7); if (this.back > 0) { this.back -= dt; return { drive: sp > 1 ? 0 : -1, brake: sp > 1 ? 1 : 0, steer: -Math.sign(err || 1), reverse: sp <= 1, handbrake: false }; } if (Math.abs(sp) < 0.8 && want > 2) { if ((this.stuck += dt) > 1) { this.stuck = 0; this.back = 1.2; } } else this.stuck = 0; return steerTo(v, err, Math.hypot(ax - x, az - z), want);
  }
}
