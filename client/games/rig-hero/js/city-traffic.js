// Rig Hero: traffic in a city (owner, 2026-12-24: "I'm okay with city traffic for Salt Lake and Boston").
// Cars drive the city's own streets (`city.json` "streets": one stretch between junctions each), keep to the right (to the left in London: `left`),
// queue behind each other, stop at the lights the city already shows, take turns at junctions without lights, and
// brake for the rig. Only the streets round the rig have cars: one that falls behind is put back on a street ahead.
// The walk signals on the light masts run off the same clock as the lights. Nothing here is surveyed traffic.
import * as THREE from "../vendor/three.module.min.js";
import { touch } from "./contact.js";
import { KEEP } from "./edge.js";
import { ROOF, SIZE } from "./city-cars.js";

const CAR = 4.8, GAP = 2.6, BRAKE = 3.2, STOP_BACK = 7.2;      // car length, bumper gap when queued, braking, car centre to the far side of a crossing
const HALF = [[2.36, 2.36, 0.93], [2.36, 2.36, 0.97], [2.78, 2.76, 0.99], [5.5, 5.5, 1.26]], WEIGHT = [1450, 1850, 2150, 12000], SLIDE = 6.5;      // each shape (js/city-cars.js): nose, tail, half width, m; kg; how fast locked tyres stop a car that was hit, m/s2
const MIX = ["sedan", "cross", "truck", "hatch", "suv", "sedan", "van7", "cross", "work", "cross"];      // who is out, over and over
const LONDON = ["cab", "hatch", "bus", "cross", "cab", "work", "sedan", "bus", "cab", "hatch"];
const FLEET = { cab: [0.02, 0.02, 0.023], bus: [0.52, 0.012, 0.018] };      // London: cabs are black and buses are red
const rnd = seed => { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; };

export class Traffic {
  // `Line` is the city's polyline class; `draw` puts a car on the screen (js/city-cars.js: Moving), `paints` the cars' colours
  constructor(city, Line, draw, paints) {
    this.city = city; this.R = rnd(90210); this.o = {}; this.last = null; this.wrecks = [];      // (wrecks: what weapons have left standing in the street, js/ruin.js)
    const D = city.data, kerb = this.kerb = D.left ? -1 : 1, who = D.town === "london" ? LONDON : MIX, slimPark = !!D.narrow, fast = D.narrow ? 7.5 : 11;
    const nodes = this.nodes = new Map(), lanes = this.lanes = [], cut = [], gone = this.gone = [];      // (gone: where traffic may not go any more, and how many lanes of it)
    const node = (x, z) => { const k = x + "," + z; let n = nodes.get(k); if (!n) nodes.set(k, n = { x: x / 10, z: z / 10, inn: [], out: [], sig: false, n: 0 }); return n; };
    for (const st of D.streets) {
      if (st.w < 6 || st.q || st.x) continue;
      if (city.edge && [0, st.p.length - 2].some(i => city.edge.depth(st.p[i] / 10, st.p[i + 1] / 10) < KEEP)) { const m = st.p.length >> 2 << 1; gone.push([st.p[m] / 10, st.p[m + 1] / 10, st.o ? 1 : 2]); for (const i of [0, st.p.length - 2]) cut.push(st.p[i] / 10 + "," + st.p[i + 1] / 10); continue; }      // (a street out of town is shut)
      const L = new Line(st.p), w = st.w, n = st.p.length, A = node(st.p[0], st.p[1]), B = node(st.p[n - 2], st.p[n - 1]);
      const ra = Math.min(st.a, L.len * 0.45), rb = Math.min(st.b, L.len * 0.45); if (L.len - ra - rb < 3) continue;
      // the room between the parked cars: one lane down the middle of it, or one each way
      // (`c`: what the bake found clear of pavements and buildings all the way along)
      const c = st.c || [-w / 2, w / 2], k0 = Math.max(-w / 2, c[0]), k1 = Math.min(w / 2, c[1]), room = k1 - k0 >= 5.3, wide = room && w >= 12.5;
      const near = wide || room && slimPark && w >= 8.4 ? 2.4 : 0.3, other = wide && !st.o ? 2.4 : 0.3;      // (a one-way or narrow street has parked cars on the side you drive on only)
      const lo = k0 + (D.left ? near : other), hi = k1 - (D.left ? other : near), mid = (lo + hi) / 2, q = Math.min((hi - lo) / 4, 1.9);
      if (hi - lo < 2.4) continue;
      const lane = (dir, off, from, to, r0, r1) => { const l = { L, dir, off, from, to, s0: r0, s1: L.len - r1, len: L.len, wide: w >= 8.8, cross: r1 > 0, vmax: w < 9 ? Math.min(fast, 6.5) : fast, links: [], id: lanes.length }; lanes.push(l); from.out.push(l); to.inn.push(l); };
      if (st.o && D.cabs && hi - lo >= 6.4) { const n = Math.min(3, Math.floor((hi - lo) / 3.1)), g = (hi - lo) / n; for (let i = 0; i < n; i++) lane(1, lo + g * (i + 0.5), A, B, ra, rb); }      // an avenue: as many lanes as it has room for
      else if (st.o) lane(1, mid, A, B, ra, rb);
      else if (hi - lo >= 4.4) { lane(1, mid + q * kerb, A, B, ra, rb); lane(-1, mid - q * kerb, B, A, rb, ra); }
    }
    // which junctions have lights: a mapped signal head within reach
    const sig = D.signals || [];
    for (const nd of nodes.values()) { for (let i = 0; i < sig.length; i += 4) if (Math.hypot(sig[i + 2] / 10 - nd.x, sig[i + 3] / 10 - nd.z) < 24) { nd.sig = true; break; } }
    // the ways through each junction: a curve from the end of one lane to the start of another
    const a = {}, b = {};
    for (const nd of nodes.values()) for (const A of nd.inn) for (const B of nd.out) {
      if (A.L === B.L) continue;
      this._at(A, A.s1, a); this._at(B, B.s0, b);
      const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 0.5 || d > 70) continue;
      const turn = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz), k = d * 0.38, P = [];      // + is a right turn (z runs down the map)
      if (Math.abs(turn) > 2.6) continue;      // no doubling back
      let len = 0;
      for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t;
        const x = c0 * a.x + c1 * (a.x + a.tx * k) + c2 * (b.x - b.tx * k) + c3 * b.x, z = c0 * a.z + c1 * (a.z + a.tz * k) + c2 * (b.z - b.tz * k) + c3 * b.z;
        if (i) len += Math.hypot(x - P[i * 3 - 3], z - P[i * 3 - 2]); P.push(x, z, len); }
      const kind = Math.abs(turn) < 0.6 ? 0 : turn > 0 ? 1 : 2;
      A.links.push({ from: A, meet: new Map(), to: B, P, len, kind, node: nd, vmax: kind ? 4.5 : Math.min(A.vmax, B.vmax) * 0.85 });
    }
    for (const l of lanes) { this._at(l, (l.s0 + l.s1) / 2, a); l.mx = a.x; l.mz = a.z; l.axis = Math.abs(this._at(l, l.s1, a).tx) > Math.abs(a.tz) ? 1 : 0; }      // lights: set 0 hangs over the streets that run along z
    // the streets out of town are shut, so some others lead nowhere any more: nobody is sent there who has another way to go. Where there is no other (a hill
    // of one-way streets that all run down to the edge), they drive as ever, and the last of them wait at the corner before the roadblock (`last`).
    const stuck = new Set(), lost = new Set(cut); if (city.edge) for (let more = true; more;) { more = false; for (const l of lanes) if (!stuck.has(l) && l.links.every(k => stuck.has(k.to)) && (l.links.length || lost.has(l.to.x + "," + l.to.z))) { stuck.add(l); l.last = !l.links.length; more = true; } }
    for (const l of lanes) if (!stuck.has(l)) l.links = l.links.filter(k => !stuck.has(k.to));
    this.live = lanes.filter(l => l.s1 - l.s0 > 14);
    // the cars: a fixed number, of every shape a street has
    const N = this.live.length ? (city.low ? 12 : 28) : 0, R = this.R; this.cars = []; this.draw = draw;
    for (let i = 0; i < N; i++) { const shape = who[i % who.length], paint = paints[Math.floor(R() * paints.length)]; this.cars.push({ i, shape, kind: SIZE[shape], ex: shape === "bus" ? 3.1 : 0, paint: FLEET[shape] || paint, roll: 0, brake: 0, on: false, lane: null, link: null, next: null, s: 0, v: 0, lock: null, still: 0, off: 0, wait: 0, x: 0, z: 0, tx: 1, tz: 0, hold: 0, ox: 0, oz: 0, yaw: 0, kx: 0, kz: 0, kw: 0 }); }
    this._walkSignals();
  }

  // Every car there is to drive round: those that drive, and the burnt ones that stand where they were hit
  get all() { return this.wrecks.length ? this.cars.concat(this.wrecks) : this.cars; }
  // The same for whoever looks at a car as one spot: a long one is three, its two ends as well as its middle
  get spots() { const a = this.all; return a.some(c => c.ex && c.on) ? a.flatMap(c => c.ex && c.on ? [-c.ex, 0, c.ex].map(e => ({ on: true, x: c.x + c.tx * e, z: c.z + c.tz * e, tx: c.tx, tz: c.tz, v: c.v })) : [c]) : a; }
  // Is there room beside the wreck q for c, `off` from its lane? now: how far to the right of the car the wreck is. Nothing solid there, and nobody coming the other way through it
  _past(c, q, now, off) {
    const k = off - c.off, G = this.city.grid;      // (swinging out and back in takes some ten metres at either end)
    for (let e = -11; e <= 11; e += 2) { const w = off * Math.min(1, (13 - Math.abs(e)) / 8) - c.off - now, x = q.x - c.tz * w + c.tx * e, z = q.z + c.tx * w + c.tz * e;
      for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) { const g = G.get((Math.floor((x + i * 1.2) / 16) + 32768) * 65536 + Math.floor((z + j * 1.2) / 16) + 32768); if (!g) continue;
        for (let n = 0; n < g.dot.length; n += 4) if (Math.hypot(g.dot[n] - x, g.dot[n + 1] - z) < g.dot[n + 2] + 0.85 && Math.hypot(g.dot[n] - q.x, g.dot[n + 1] - q.z) > 1.5) return false;
        for (let n = 0; n < g.seg.length; n += 7) { const a = g.seg[n + 2] - g.seg[n], b = g.seg[n + 3] - g.seg[n + 1], t = Math.max(0, Math.min(1, ((x - g.seg[n]) * a + (z - g.seg[n + 1]) * b) / (a * a + b * b || 1))); if (Math.hypot(g.seg[n] + a * t - x, g.seg[n + 1] + b * t - z) < 1) return false; } } }
    if (Math.abs(k) > 0.6) for (const o of this.cars) if (o !== c && o.on && o.tx * c.tx + o.tz * c.tz < -0.5) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * c.tx + dz * c.tz; if (f > 0 && f < 34 && Math.abs(dz * c.tx - dx * c.tz - k) < 2) return false; }
    return true;
  }
  // A car is gone from the street; its place among the cars is free for another, somewhere out of sight
  drop(c) { this._free(c); c.on = false; c.lane = c.link = null; c.hit = null; }
  // where a lane is at s (s runs the way the lane drives), with the way it points
  _at(l, s, out) { const o = l.L.at(l.dir > 0 ? s : l.len - s, l.off, out); if (l.dir < 0) { o.tx = -o.tx; o.tz = -o.tz; } return o; }
  _onLink(k, d, out) {
    const P = k.P; let i = 1; while (i < 8 && P[i * 3 + 2] < d) i++;
    const d0 = P[i * 3 - 1], d1 = P[i * 3 + 2], u = Math.max(0, Math.min(1, (d - d0) / Math.max(d1 - d0, 1e-4))), dx = P[i * 3] - P[i * 3 - 3], dz = P[i * 3 + 1] - P[i * 3 - 2], l = Math.hypot(dx, dz) || 1;
    out.x = P[i * 3 - 3] + dx * u; out.z = P[i * 3 - 2] + dz * u; out.tx = dx / l; out.tz = dz / l; return out;
  }
  // green for a lane's direction? the same clock as City._lights: each set is green 9 s, amber 2 s, red 11 s
  _green(axis) { const h = this.city.hold; return h != null ? h === axis : (this.city.t + axis * 11) % 22 < 9; }
  _pick(l, big) {      // (big: a bus, which keeps to the wider streets where it can)
    const K = l.links; if (!K.length) return null;
    let sum = 0; const w = K.map(k => { const v = (k.kind === 0 ? 6 : k.kind === (this.kerb > 0 ? 1 : 2) ? 2 : l.to.sig ? 0.3 : 1.2) * (k.to.s1 - k.to.s0 > 8 ? 1 : 0.2) * (big && !k.to.wide ? 0.02 : 1); sum += v; return v; });
    let r = this.R() * sum; for (let i = 0; i < K.length; i++) { r -= w[i]; if (r <= 0) return K[i]; } return K[K.length - 1];
  }
  _take(c, nd) { if (!c.lock) { c.lock = nd; nd.n++; } }
  _free(c) { if (c.lock) c.lock.n--; c.lock = null; }
  // do two ways through a junction come within a car's width of each other? (two from the same lane just follow on)
  _meet(k, m) {
    if (!k || !m || k === m || k.from === m.from) return false; if (k.to === m.to) return true;
    let r = k.meet.get(m);
    if (r === undefined) { r = false; const a = {}, b = {};
      for (let i = 0; i <= 12 && !r; i++) { this._onLink(k, k.len * i / 12, a); for (let j = 0; j <= 12; j++) { this._onLink(m, m.len * j / 12, b); if (Math.hypot(a.x - b.x, a.z - b.z) < 2.5) { r = true; break; } } }
      k.meet.set(m, r); m.meet.set(k, r); }
    return r;
  }
  _place(c, px, pz, near) {
    // somewhere round the rig but not on top of it, with room on the lane
    const live = this.live, R = this.R, o = this.o, far = this.city.low ? 210 : 280;
    for (let tries = 0; tries < 14; tries++) {
      const l = live[Math.floor(R() * live.length)], dm = Math.hypot(l.mx - px, l.mz - pz); if (dm > far + 60 || c.ex && !l.wide) continue;
      const s = l.s0 + 2 + R() * (l.s1 - l.s0 - 11); this._at(l, s, o);
      const d = Math.hypot(o.x - px, o.z - pz); if (d > far - 15 || d < near) continue;
      let clear = true; for (const q of this.cars) if (q.on && Math.hypot(q.x - o.x, q.z - o.z) < 13 + q.ex + c.ex) { clear = false; break; }
      for (const q of this.wrecks) if (Math.hypot(q.x - o.x, q.z - o.z) < 13 + q.ex + c.ex) clear = false;
      if (!clear) continue;
      c.on = true; c.hit = null; c.smoke = 0; c.hits = 0; c.ox = c.oz = c.yaw = c.kx = c.kz = c.kw = 0; c.lane = l; c.link = null; c.s = s; c.v = l.vmax * (0.5 + 0.4 * R()); c.lock = null; c.still = 0; c.hold = 0; c.off = 0; c.wait = 0; c.next = this._pick(l, c.ex); c.x = o.x; c.z = o.z; c.tx = o.tx; c.tz = o.tz; return true;
    }
    return false;
  }

  step(game, dt) {
    const cars = this.cars; if (!cars.length) return;
    const v = game.veh, px = v.p[0], pz = v.p[2], o = this.o, far = this.city.low ? 210 : 280;
    const jumped = !this.last || Math.hypot(px - this.last[0], pz - this.last[1]) > 40; this.last = [px, pz];
    const rigs = this.rigs || (this.rigs = []); rigs.length = 0; rigs.push(v);      // every rig on the street: yours, the convoy rig, friends' and rivals'
    if (game.convoy && game.convoy.veh) rigs.push(game.convoy.veh); if (game.remotes) for (const q of game.remotes.values()) if (q && q.veh && q.veh !== rigs[1]) rigs.push(q.veh); if (game.race && game.race.cars) for (const q of game.race.cars) if (q.veh && q.veh !== v) rigs.push(q.veh);
    if (game.heist && game.heist.chase) { for (const q of game.heist.chase.cops) if (!q.out) rigs.push(q.veh); for (const b of game.heist.chase.blocks) for (const q of b.cars) rigs.push(q); }
    dt = Math.min(dt, 0.1);
    // near the edge of town the cars of the shut streets are left out, and not put on the open ones on top of their own
    if (jumped || (this.count = (this.count || 0) - dt) <= 0) { this.count = 1; let a = 0, b = 0; for (const l of this.live) if (Math.hypot(l.mx - px, l.mz - pz) < far) a++; for (const g of this.gone) if (Math.hypot(g[0] - px, g[1] - pz) < far) b += g[2]; this.most = b ? Math.ceil(cars.length * a / (a + b)) : cars.length; }
    let here = 0; for (const c of cars) if (c.on) here++;
    for (const c of cars) {
      if (!c.on) { if (here >= this.most) continue; here++; this._place(c, px, pz, jumped ? 45 : 110); continue; }
      const dR = Math.hypot(c.x - px, c.z - pz);
      if (dR > far || c.still > 50 && dR > 70) { this._free(c); c.on = false; c.lane = c.link = null; continue; }
      // how fast the road ahead allows
      let want, room = 1e9;
      if (c.lane) {
        const l = c.lane, end = l.s1 - c.s, k = c.next; want = l.vmax;
        for (const q of cars) { if (q === c || !q.on) continue;
          if (q.lane === l && q.s > c.s) room = Math.min(room, q.s - c.s - q.ex);
          else if (k && q.link === k) room = Math.min(room, end + q.s - q.ex);
          else if (k && q.lane === k.to) room = Math.min(room, end + k.len + q.s - k.to.s0 - q.ex); }
        if (!c.lock) {
          const nd = l.to, stop = l.cross ? Math.max(l.s0 + 0.5, l.s1 - STOP_BACK) : l.s1 - 1, dist = stop - c.s;
          if (!k) { if (l.last && dR < 70 && c.still < 20) room = Math.min(room, Math.max(0, dist) + CAR + GAP); else if (end < (l.last ? 3 : 1.5)) { this._free(c); c.on = false; c.lane = null; continue; } }      // the street ends at the edge of the map (or is shut further on: somebody near sees it wait a while)
          else {
            const ph = (this.city.t + l.axis * 11) % 22; let ok = nd.sig ? ph < 9 || ph < 11 && dist < c.v * c.v / (2 * BRAKE) - 1.5 : true;      // too close to stop for an amber: carry on
            // wait for anyone already in the junction whose way through it meets this one
            if (ok) for (const q of cars) if (q !== c && q.lock === nd && this._meet(k, q.link || q.next)) { ok = false; break; }
            if (ok) for (const q of cars) if (q !== c && q.on && q.lane === k.to && q.s < k.to.s0 + CAR + GAP + 1 + q.ex + c.ex * 2 && q.v < 1.5) { ok = false; break; }      // never stop on the crossing
            if (ok && !nd.sig && dist < 14) want = Math.min(want, 5.5);
            if (ok && dist < 1.2 || dist < -2) this._take(c, nd);      // (over the line anyway: clear the junction)
            else if (!ok) room = Math.min(room, Math.max(0, dist) + CAR + GAP);
          }
        }
        if (k && end < 12) want = Math.min(want, Math.max(k.vmax, 2.5 + end * 0.6));
      } else {
        const k = c.link, end = k.len - c.s; want = k.vmax;
        for (const q of cars) { if (q === c || !q.on) continue;
          if (q.link === k && q.s > c.s) room = Math.min(room, q.s - c.s - q.ex);
          else if (q.lane === k.to) room = Math.min(room, end + q.s - k.to.s0 - q.ex); }
      }
      // whatever the lanes say, never drive into a car that is in front: where two ways through a junction meet,
      // the one behind gives way (and of two that each see the other, the later-numbered)
      for (let j = 0; j < cars.length; j++) { const q = cars[j]; if (q === c || !q.on) continue;
        const dx = q.x - c.x, dz = q.z - c.z; const long = q.ex + c.ex; if (Math.abs(dx) > 13 + long || Math.abs(dz) > 13 + long) continue;
        const f = dx * c.tx + dz * c.tz; if (f <= 0.5 || f > 12 + long || Math.abs(dx * c.tz - dz * c.tx) > 1.9 || c.tx * q.tx + c.tz * q.tz < -0.5) continue;
        const back = -(dx * q.tx + dz * q.tz); if (back > 0.5 && Math.abs(dx * q.tz - dz * q.tx) < 1.9 && j > c.i) continue;
        room = Math.min(room, f + 0.6 - q.ex); }
      c.rig = c.hold > 0;
      // a rig in the way (yours, or another beside it): brake for it as for a car, allowing for how fast it is pulling away
      for (const q of rigs) { const dx = q.p[0] - c.x, dz = q.p[2] - c.z; if (Math.abs(dx) > 40 || Math.abs(dz) > 40 || Math.abs(q.p[1] - this.city.Y(q.p[0], q.p[2])) >= 5) continue;
        const f = dx * c.tx + dz * c.tz, side = Math.abs(dx * c.tz - dz * c.tx), hl = (q.L || 4.6) / 2;
        if (f > (c.wait > 5 ? hl + 1.5 : 0) && f < 34 && side < (c.wait > 5 ? 1.5 : 2.3)) { const away = Math.max(0, q.v[0] * c.tx + q.v[2] * c.tz); room = Math.min(room, f - hl + 2.4 + away * 1.2); if (f < hl + 5.5 && away < 1) { room = 0; c.rig = true; } } }
      // a wreck in its lane: slow down and go round it, on the side with more room
      let round = null; c.stuck = false; for (const q of this.wrecks) { const dx = q.x - c.x, dz = q.z - c.z; if (Math.abs(dx) > 28 || Math.abs(dz) > 28) continue;
        const f = dx * c.tx + dz * c.tz - q.ex - c.ex, now = dz * c.tx - dx * c.tz, l = now + c.off; if (f < -6 - 2 * (q.ex + c.ex) || f > 28 || Math.abs(l) > 2.4) continue;
        const a = l >= 0 ? l - 2.5 : l + 2.5, b = l >= 0 ? l + 2.5 : l - 2.5, go = this._past(c, q, now, a) ? a : this._past(c, q, now, b) ? b : null;
        want = Math.min(want, f > 0 && f < 14 && Math.abs(now) < 2 ? 2.6 : 4.5); if (go === null) { if (f > 0) room = Math.min(room, f); } else { round = go; if (f > 0 && f < 11 && Math.abs(now) < 1.8) room = Math.min(room, f); }
        if (f > 0) c.stuck = true; }
      if (c.stuck && c.still > 14 && dR > 30) { this.drop(c); continue; }
      if (c.hold > 0) { c.hold -= dt; if (c.wait < 5) room = 0; }
      // held up by the rig for a while: pull over to the kerb to let it by, and swing back once it has gone
      // (after five seconds it drives on unless the rig is square in front; after 25 it gives up and is taken away)
      if (c.rig) c.wait += dt; else if (dR > 16) c.wait = 0;
      if (c.wait > 25) { this._free(c); c.on = false; c.lane = c.link = null; continue; }
      { const aim = round !== null ? round : c.wait > 2.5 ? (this.kerb > 0 ? Math.max(c.off, 1.9) : Math.min(c.off, -1.9)) : dR > 9 ? 0 : c.off; c.off += Math.max(-1.1 * dt, Math.min(1.1 * dt, aim - c.off)); }
      const gap = room - CAR - GAP - c.ex; want = Math.min(want, gap > 0 ? Math.sqrt(2 * BRAKE * gap) : 0);
      const acc = Math.max(-7, Math.min(1.9, (want - c.v) * (want < c.v ? 9 : 2.5))); { const b = acc < -0.5 || want < 0.3 && c.v < 1 ? 1 : 0; c.brake += (b - c.brake) * Math.min(1, dt * 12); } c.v = Math.max(0, c.v + acc * dt); if (want === 0 && c.v < 0.25) c.v = 0;
      c.s += c.v * dt; c.roll = (c.roll + c.v * dt) % 1000; c.still = c.v < 0.2 ? c.still + dt : 0;
      // off the end of a lane onto the curve through the junction, off the curve onto the next lane
      if (c.lane && c.s >= c.lane.s1) {
        if (c.next) { this._take(c, c.lane.to); c.s -= c.lane.s1; c.link = c.next; c.lane = null; c.next = null; }
        else { this._free(c); c.on = false; c.lane = null; continue; }
      }
      if (c.link && c.s >= c.link.len) { const k = c.link; this._free(c); c.s = k.to.s0 + (c.s - k.len); c.lane = k.to; c.link = null; c.next = this._pick(c.lane, c.ex); }
      if (c.lane) this._at(c.lane, c.s, o); else this._onLink(c.link, c.s, o);
      // ease the heading round, so a car does not snap where two straight pieces meet
      const e = Math.min(1, dt * 9), tx = c.tx + (o.tx - c.tx) * e, tz = c.tz + (o.tz - c.tz) * e, tl = Math.hypot(tx, tz) || 1;
      c.tx = tx / tl; c.tz = tz / tl; c.x = o.x - c.tz * c.off; c.z = o.z + c.tx * c.off;
      if (c.ox || c.oz || c.yaw || c.kx || c.kz) this._slide(c, dt);
    }
    this._draw(px, pz);
    this._walk();
  }

  // The cars that are on the race route or crossing it, as the race driver looks at other rigs (js/race-driver.js): how far along the
  // route and how fast along it (below zero: coming the other way). Where each is on the route is looked up four times a second.
  along(w) {
    const out = this._al || (this._al = []), now = this.city.t; if (this._alT === now) return out; this._alT = now; out.length = 0;
    const ns = w.ns, nd = w.nd, o = this._ao || (this._ao = {});
    for (const c of this.all) {
      if (!c.on) { c.al = null; continue; }
      const a = c.al || (c.al = { car: true, s: 0, at: -9, nd: 99, veh: { p: [0, 0, 0], L: CAR, halfTrack: 0.95, fwdSpeed: 0 } }); a.veh.L = CAR + (c.ex || 0) * 2;
      if (now - a.at > 0.25 || now < a.at) { w.nearestOnPath(c.x, c.z); w.pathAt(w.ns, o); a.at = now; a.nd = w.nd; a.s0 = w.ns + (c.x - o.x) * o.hx + (c.z - o.z) * o.hz; a.k = c.tx * o.hx + c.tz * o.hz; }
      if (a.nd > 9) continue;
      a.veh.p[0] = c.x; a.veh.p[2] = c.z; a.veh.fwdSpeed = c.v * a.k; a.s = a.s0 + a.veh.fwdSpeed * (now - a.at); out.push(a);
    }
    w.ns = ns; w.nd = nd; return out;
  }
  _draw(px, pz) {
    const D = this.draw, M = this._M || (this._M = new THREE.Matrix4()), e = M.elements; D.begin();
    for (const c of this.cars) {
      if (!c.on) continue;
      // nose and tail each on the street, so a car lies along a hill
      const cs = c.yaw ? Math.cos(c.yaw) : 1, sn = c.yaw ? Math.sin(c.yaw) : 0;
      this.pose(e, c.x, c.z, c.tx * cs - c.tz * sn, c.tz * cs + c.tx * sn);
      D.put(c.shape, M, c.paint, Math.hypot(c.x - px, c.z - pz), c.roll, c.brake);
    }
    D.end();
  }
  // A car standing at (x, z) with its nose toward (tx, tz), as the numbers of a matrix
  pose(e, x, z, tx, tz) {
      const Y = this.city.Y, ya = Y(x + tx * 1.5, z + tz * 1.5), yb = Y(x - tx * 1.5, z - tz * 1.5), sl = (ya - yb) / 3, n = 1 / Math.hypot(1, sl);
      const fx = tx * n, fy = sl * n, fz = tz * n;      // forward
      const rx = -tz, rz = tx;                          // right (level)
      const ux = -(fy * rz), uy = fx * rz - fz * rx, uz = fy * rx;      // up = forward x right, turned to point up
      // the shapes are built nose toward -z
      e[0] = rx; e[1] = 0; e[2] = rz; e[3] = 0; e[4] = ux; e[5] = uy; e[6] = uz; e[7] = 0; e[8] = -fx; e[9] = -fy; e[10] = -fz; e[11] = 0; e[12] = x; e[13] = (ya + yb) / 2; e[14] = z; e[15] = 1;
  }

  // A rig against the cars near it, as two rigs meet anywhere (js/contact.js): a car that is rammed is thrown and turned by its weight,
  // slides to a stop, and a little later drives back onto its lane. Returns how hard they met, m/s.
  meet(v, vx = v.v[0], vz = v.v[2]) {
    let most = 0;
    for (const c of this.cars) {
      if (!c.on || Math.abs(c.x - v.p[0]) > 9 + c.ex || Math.abs(c.z - v.p[2]) > 9 + c.ex) continue;
      const q = c.body || (c.body = { traffic:c, p: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: HALF[c.kind], L: HALF[c.kind][0] * 2, halfTrack: 0.8, cgH: 0.6, a: 9, rig: { roof: ROOF[c.shape] }, inv: 1 / WEIGHT[c.kind], Iy: WEIGHT[c.kind] * 2 });
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), fx = c.tx * k - c.tz * s, fz = c.tz * k + c.tx * s, x = c.x, z = c.z; q.m[0] = -fz; q.m[2] = fx; q.m[6] = -fx; q.m[8] = -fz; q.p[0] = x; q.p[1] = this.city.Y(x, z) + q.cgH; q.p[2] = z;
      q.v[0] = c.tx * c.v + c.kx; q.v[2] = c.tz * c.v + c.kz; q.w[1] = -c.kw; const hit = touch(v, q); if (q.p[0] === x && q.p[2] === z && !hit) continue;
      c.x = q.p[0]; c.z = q.p[2]; c.ox += c.x - x; c.oz += c.z - z; most = Math.max(most, hit);
      if (hit) { c.kx = q.v[0]; c.kz = q.v[2]; c.kw = -q.w[1]; c.v = 0; }
      // it waits a moment, and gives way sideways, whichever side the rig is not, so it can never wall a street off
      c.hold = Math.max(c.hold, 1.2 + hit * 0.3); const side = (v.p[0] - c.x) * -c.tz + (v.p[2] - c.z) * c.tx; c.off = Math.max(-3.2, Math.min(3.2, c.off + (side > 0 ? -0.01 : 0.01))); c.wait = Math.max(c.wait, 3);
      if (hit > 4 && this.city.world.ruin) this.city.world.ruin.ram(c, v, hit, vx, vz);      // (hard enough, it is a wreck)
    }
    return most;
  }
  // A car that was hit: sliding, then on its way back to its lane. `o`: where its lane has it.
  _slide(c, dt) {
    const sp = Math.hypot(c.kx, c.kz), k = sp > 1e-3 ? Math.max(0, sp - SLIDE * dt) / sp : 0; c.ox += c.kx * dt; c.oz += c.kz * dt; c.yaw += c.kw * dt; c.kx *= k; c.kz *= k; c.kw *= Math.exp(-dt * 3); if (sp < 0.3) c.kw = 0;
    let far = Math.hypot(c.ox, c.oz); if (sp > 0.05) { c.hold = Math.max(c.hold, 0.5); if (this.city.clear) { const x = c.x + c.ox, z = c.z + c.oz, q = this.city.clear(x, z, this.city.Y(x, z) + 0.6, 1, 6); if (Math.abs(q[0] - x) + Math.abs(q[1] - z) > 0.01) { c.ox += q[0] - x; c.oz += q[1] - z; c.kx *= 0.5; c.kz *= 0.5; } } }      // (not into a house)
    else if (c.hold <= 0) { const b = far > 1e-3 ? Math.max(0, far - Math.max(0.8, c.v * 0.5) * dt) / far : 0; c.ox *= b; c.oz *= b; c.yaw = Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw)) * Math.exp(-dt * 1.2); far *= b; if (far < 0.02 && Math.abs(c.yaw) < 0.01) c.ox = c.oz = c.yaw = 0; }
    c.x += c.ox; c.z += c.oz;
  }

  // ---------------------------------------------------------------- walk signals on the light masts
  // Each mast's arm reaches over the street its lights control; the box on the mast faces across that street, for
  // people crossing it. It shows the walking figure while the other street has green, then a flashing and a steady hand.
  _walkSignals() {
    const city = this.city, sig = city.data.signals || [], n = sig.length / 4; if (!n) return;
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 64; const g = cv.getContext("2d");
    g.fillStyle = "#050505"; g.fillRect(0, 0, 128, 64);
    // left half: the walking figure
    g.strokeStyle = g.fillStyle = city.data.left ? "#3cff78" : "#f4f6ee"; g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 6;
    g.beginPath(); g.arc(34, 11, 6, 0, 6.3); g.fill();
    g.beginPath(); g.moveTo(33, 21); g.lineTo(30, 38); g.lineTo(40, 56); g.moveTo(30, 38); g.lineTo(20, 56); g.moveTo(32, 23); g.lineTo(44, 32); g.lineTo(47, 28); g.moveTo(32, 24); g.lineTo(21, 34); g.stroke();
    // right half: the raised hand, or London's red man standing
    if (city.data.left) { g.strokeStyle = g.fillStyle = "#ff2a1c"; g.lineWidth = 7; g.beginPath(); g.arc(96, 11, 6, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(96, 22); g.lineTo(96, 38); g.moveTo(92, 38); g.lineTo(92, 57); g.moveTo(100, 38); g.lineTo(100, 57); g.moveTo(87, 23); g.lineTo(87, 38); g.moveTo(105, 23); g.lineTo(105, 38); g.moveTo(88, 22); g.lineTo(104, 22); g.stroke(); }
    else {
    g.strokeStyle = g.fillStyle = "#ff7a1a"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(84, 34); g.lineTo(84, 16); g.moveTo(92, 32); g.lineTo(92, 10); g.moveTo(100, 32); g.lineTo(100, 12); g.moveTo(108, 34); g.lineTo(108, 18); g.stroke();
    g.beginPath(); g.moveTo(81, 34); g.lineTo(111, 34); g.lineTo(108, 52); g.lineTo(90, 56); g.lineTo(76, 42); g.lineTo(79, 38); g.lineTo(84, 42); g.closePath(); g.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; city.texs.push(tex);
    const box = new THREE.BoxGeometry(0.4, 0.44, 0.16), face = new THREE.PlaneGeometry(0.34, 0.38); city.geos.push(box, face);
    { const uv = face.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5); }
    const dark = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.6, metalness: 0.3 }); city.mats.push(dark);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), lists = [[], []];
    const boxes = new THREE.InstancedMesh(box, dark, n); boxes.frustumCulled = false; city.group.add(boxes);
    for (let i = 0; i < n; i++) {
      const x = sig[i * 4] / 10, z = sig[i * 4 + 1] / 10, dx = sig[i * 4 + 2] / 10 - x, dz = sig[i * 4 + 3] / 10 - z, l = Math.hypot(dx, dz) || 1, y = city.Y(x, z) + 0.08 + (city.data.left ? 2.15 : 2.75);
      Q.setFromAxisAngle(up, Math.atan2(dx, dz));      // the face looks along the arm, across the street
      M.compose(Pv.set(x + dx / l * 0.2, y, z + dz / l * 0.2), Q, S); boxes.setMatrixAt(i, M);
      lists[Math.abs(dx) > Math.abs(dz) ? 0 : 1].push([x + dx / l * 0.285, y, z + dz / l * 0.285, Q.clone()]);
    }
    this.walkMats = lists.map(list => {
      const t = tex.clone(); t.needsUpdate = true; city.texs.push(t);
      const mat = new THREE.MeshBasicMaterial({ map: t }); city.mats.push(mat);
      if (list.length) { const m = new THREE.InstancedMesh(face, mat, list.length); m.frustumCulled = false; list.forEach((q, i) => { M.compose(Pv.set(q[0], q[1], q[2]), q[3], S); m.setMatrixAt(i, M); }); city.group.add(m); }
      return mat;
    });
    this._walk();
  }
  _walk() {
    if (!this.walkMats) return; const t = this.city.t, tick = Math.floor(t * 2); if (tick === this._wt) return; this._wt = tick;
    this.walkMats.forEach((m, g) => {
      // set g's street may be crossed while the other set has its green
      const u = (t + (1 - g) * 11) % 22, walk = u < 5, flash = u >= 5 && u < 9;
      m.map.offset.x = walk ? 0 : 0.5; m.color.setScalar(flash && tick % 2 ? 0.08 : 1);
    });
  }
}
