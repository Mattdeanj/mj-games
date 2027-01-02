// The plan you made for a heist, as a line on the road (owner, 2027-01-01: "If I make a plan for the heist can you put the race line on the
// ground to help me follow my plan? If I don't make a plan I'm okay without it", and a key to cancel it "in case I need to improvise and don't
// want the game trying to tell me where to go anymore"). Before anything is on board it leads to the job, after that to the second rig if the plan
// has one, and then to the safe house. Off the line, the way is worked out again from where you are. PlanRoute is the way, with nothing drawn
// (tests/heist-plan.mjs); PlanLine lays the line of the circuits on it (js/guide-line.js), with their green, amber and red.
import { GuideLine } from "./guide-line.js";

const STEP = 2, LOST = 15, NEAR = 11, clamp = (x, a, b) => Math.max(a, Math.min(b, x));      // STEP: m between two points of the way; LOST: this far off it and it is worked out again; NEAR: this close to the place the line has done its work

export class PlanRoute {
  // c: the Chase. done: the change of rigs is behind you
  constructor(c, done = false) { this.c = c; this.off = false; this.past = done; this.to = null; this.X = []; this.Z = []; this.i = 0; this.s = 0; this.length = 0; this.version = 0; this.rev = -1; this.t = 0; this.tx = this.tz = 0; this.met = false; this.bad = new Set(); }
  // Where the plan goes now: { kind: "in", "rig" or "out", x, z, stop, moving }, or null
  goal(x, z) {
    const c = this.c, W = c.ways, J = c.job; if (c.over) return null;
    if (!c.bars || J.near) { const s = J.goal(); return s ? { kind: "in", x: s.x, z: s.z, moving: !!s.moving, stop: !s.moving } : null; }      // (beside the tram the job goes on, whatever is on board)
    if (c.plan.swap >= 0 && !this.past) {      // driven past it without changing: then it is the safe house
      const s = W.swap; if (!s) this.past = true; else { const d = Math.hypot(s.x - x, s.z - z); if (d < 35) this.met = true; else if (this.met && d > 90) this.past = true; if (!this.past) return { kind: "rig", x: s.x, z: s.z, stop: true }; } }
    return W.exit ? { kind: "out", x: W.exit.x, z: W.exit.z, stop: true } : null;
  }
  // v: the rig. True while there is a way to show
  update(dt, v) {
    const x = v.p[0], z = v.p[2], R = this.c.roads, g = this.at = this.off ? null : this.goal(x, z); if (!g) { this.length = 0; this.to = null; return false; }
    const m = Math.hypot(v.m[6], v.m[8]) || 1, sp = Math.hypot(v.v[0], v.v[2]), back = v.fwdSpeed < -1, fx = -v.m[6] / m, fz = -v.m[8] / m; this.t += dt;
    const moved = Math.hypot(g.x - this.tx, g.z - this.tz), other = this.to !== g.kind || (g.moving ? moved > 12 && this.t > 1.2 : moved > 3) || this.rev !== (R.rev | 0);
    if (other) { this._field(g); this.to = g.kind; this.tx = g.x; this.tz = g.z; this.rev = R.rev | 0; this.t = 0; this._lay(x, z, fx, fz, g); } else { this._along(x, z); if (this.away > LOST && this.t > 0.5 && !back && sp > 1) { this.t = 0; this._lay(x, z, fx, fz, g); } else if (this.away > 60) this._lay(x, z, fx, fz, g); }
    return this.length > 0 && Math.hypot(g.x - x, g.z - z) > (g.moving ? 30 : NEAR);
  }
  // how far everything is from the goal by the streets: kept apart from the police's own map of the way to you
  _field(g) { const R = this.c.roads, D = R.D, to = R.to, at = R.at, rev = R.rev; for (const e of this.bad) R._cost(e, e.len + 900); R.D = this.D || (this.D = new Float64Array(R.n)); R.to = this.T || (this.T = new Int32Array(R.n)); R.field(g.x, g.z, 1e6); this.end = R.at; R.D = D; R.to = to; R.at = at; for (const e of this.bad) R._cost(e, e.shut ? e.len + 900 : e.len); R.rev = rev; }
  // The way from here. Where it would go through a wall (a street whose two halves are parted by one, as by the river in Paris) the street it gets
  // into that way is left alone from then on, by this plan only
  _lay(x, z, fx, fz, g) { for (let k = 0; ; k++) { this._way(x, z, fx, fz, g); const i = k < 8 ? this._wall() : -1; if (i < 0) return; const R = this.c.roads, X = this.X, Z = this.Z, j = Math.min(X.length - 1, i + 3), q = R.near(X[j], Z[j], [(X[j] - X[j - 1]) / STEP, (Z[j] - Z[j - 1]) / STEP]), e = q && q.e; if (!e || this.bad.has(e)) return; this.bad.add(e); this._field(g); } }
  // the first point of it that is followed by a wall, or -1
  _wall() {
    const C = this.c.city, W = this.c.world, { X, Z } = this; if (!C.grid) return -1;
    for (let i = 0; i < X.length - 1; i++) { const c = C.grid.get((Math.floor(X[i] / 16) + 32768) * 65536 + Math.floor(Z[i] / 16) + 32768); if (!c || !c.seg.length) continue; const g = c.seg, dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i]; let y = null;
      for (let k = 0; k < g.length; k += 7) { const ex = g[k + 2] - g[k], ez = g[k + 3] - g[k + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = ((g[k] - X[i]) * ez - (g[k + 1] - Z[i]) * ex) / den, u = ((g[k] - X[i]) * dz - (g[k + 1] - Z[i]) * dx) / den; if (t < 0 || t > 1 || u < 0 || u > 1) continue; if (y === null) y = W.coarse(X[i], Z[i]) + 0.5; if (g[k + 6] > y) return i; } }
    return -1;
  }
  // a point every STEP metres, round the corners as it is driven
  _way(x, z, fx, fz, g) {
    const R = this.c.roads, D = R.D, to = R.to, at = R.at, P = this.P || (this.P = []); R.D = this.D; R.to = this.T; R.at = this.end; const far = R.way(x, z, fx, fz, 1e6, P); R.D = D; R.to = to; R.at = at; this.i = 0; this.s = 0; this.away = 0; this.version++; if (!isFinite(far) || !P.length) { this.length = 0; return; }
    const q = R.near(x, z, [fx, fz]), L = [[x, z]], put = (a, b) => { const e = L[L.length - 1]; if (Math.hypot(a - e[0], b - e[1]) > 1.5) L.push([a, b]); }; const on = q ? q.e : null, ux = on ? (R.x[on.b] - R.x[on.a]) / on.len : fx, uz = on ? (R.z[on.b] - R.z[on.a]) / on.len : fz, off = on ? on.off : 0, px = q ? q.x - uz * off : x, pz = q ? q.z + ux * off : z;
    let n = 0; while (n < P.length - 2 && Math.hypot(P[n] - px, P[n + 1] - pz) < 12) n += 2; const dx = P[n] - px, dz = P[n + 1] - pz, dl = Math.hypot(dx, dz) || 1, turn = dl > 6 && (dx * fx + dz * fz) / dl < -0.3;      // the way is behind: round in front of you, on the side with more room
    if (turn) { const k = (px - x) * -fz + (pz - z) * fx >= 0 ? 1 : -1, w = clamp(on ? on.w * 0.4 : 4, 3, 6); put(x + fx * 7, z + fz * 7); put(x + fx * 11 - fz * k * w / 2, z + fz * 11 + fx * k * w / 2); put(x + fx * 7 - fz * k * w, z + fz * 7 + fx * k * w); put(x - fz * k * w, z + fx * k * w); }
    else if (q && q.d > 3) put(px, pz);
    for (let i = turn ? n : 0; i < P.length; i += 2) put(P[i], P[i + 1]); if (!g.moving && Math.hypot(g.x - L[L.length - 1][0], g.z - L[L.length - 1][1]) < 25) put(g.x, g.z);
    // evenly spaced, then each point is the middle of those about it: that is what rounds the corners
    const X = [], Z = []; let left = 0; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], l = Math.hypot(bx - ax, bz - az); let u = left; for (; u < l; u += STEP) { X.push(ax + (bx - ax) * u / l); Z.push(az + (bz - az) * u / l); } left = u - l; } const e = L[L.length - 1]; X.push(e[0]); Z.push(e[1]);
    for (let k = 0; k < 2; k++) for (const A of [X, Z]) { const N = A.length, S = new Float64Array(N + 1); for (let i = 0; i < N; i++) S[i + 1] = S[i] + A[i]; for (let i = 0; i < N; i++) { const r = Math.min(3, i, N - 1 - i); A[i] = (S[i + r + 1] - S[i - r]) / (2 * r + 1); } }
    this.X = X; this.Z = Z; const N = X.length, S = this.S = new Float64Array(N); for (let i = 1; i < N; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); this.length = S[N - 1];
  }
  // how far along it the rig is. Only a little way on and back is looked at, so that a turn round or a crossing does not skip a piece
  _along(x, z) {
    const { X, Z, S } = this, N = X.length; let bd = 1e9; if (N < 2) { this.away = this.length ? 1e9 : 0; return; }
    for (let i = Math.max(0, this.i - 4), e = Math.min(N - 2, this.i + 14), bi = i; i <= e; i++) { const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], l2 = dx * dx + dz * dz || 1, u = clamp(((x - X[i]) * dx + (z - Z[i]) * dz) / l2, 0, 1), d = Math.hypot(X[i] + dx * u - x, Z[i] + dz * u - z); if (d < bd) { bd = d; bi = i; this.s = S[i] + (S[i + 1] - S[i]) * u; } if (i === e) this.i = bi; }
    this.away = bd;
  }
  // as a road is asked for it (World.pathAt): a place on it and the way it runs there
  pathAt(s, o) { const { X, Z, S } = this, N = X.length; s = clamp(s, 0, this.length); let a = clamp(Math.floor(s / STEP), 0, N - 2); while (a > 0 && S[a] > s) a--; while (a < N - 2 && S[a + 1] < s) a++; const dx = X[a + 1] - X[a], dz = Z[a + 1] - Z[a], l = Math.hypot(dx, dz) || 1, u = clamp((s - S[a]) / l, 0, 1); o.x = X[a] + dx * u; o.z = Z[a] + dz * u; o.hx = dx / l; o.hz = dz / l; return o; }
}

export const COLOR = { in: "#ffc24d", rig: "#8fe3a6", out: "#8fe3a6" };      // on the radar and the map, as on the planning table
export class PlanLine {
  constructor(c, world, h, scene, done) {
    const r = this.route = new PlanRoute(c, done); this.scene = scene;
    const road = { meta: { paved: {} }, oneWay: true, pathAt: (s, o) => r.pathAt(s, o), height: h, nearTile: (x, z) => world.nearTile(x, z), get length() { return r.length; }, get halt() { return !!(r.at && r.at.stop); } };
    this.line = new GuideLine(road); this.version = -1; scene.add(this.line.mesh);
  }
  get off() { return this.route.off; } set off(on) { this.route.off = on; }
  // each picture. brake: its colors say when to brake (the Braking line setting)
  update(dt, v, show, brake) { const r = this.route, L = this.line; this.on = r.update(dt, v); if (this.version !== r.version) { this.version = r.version; L.again(); } L.update(r.s, show && this.on, brake ? v : null); }
  // the rest of it, on the radar and the map. at(x, z): where a place is there
  draw(x, at, w) { const r = this.route; if (!this.on) return; x.save(); x.lineJoin = x.lineCap = "round"; x.beginPath(); for (let i = r.i, n = r.X.length, first = true; i < n; i = i === n - 1 ? n : Math.min(n - 1, i + 2)) { const [a, b] = at(r.X[i], r.Z[i]); first ? x.moveTo(a, b) : x.lineTo(a, b); first = false; } for (const [c, k] of [["#0c0d0f", w + 3], [COLOR[r.to], w]]) { x.strokeStyle = c; x.lineWidth = k; x.stroke(); } x.restore(); }
  dispose() { this.scene.remove(this.line.mesh); this.line.mesh.geometry.dispose(); this.line.mat.dispose(); }
}
