// The ways to shake off the police in a heist (js/heist-core.js), and where everything of a job lies. layout() is worked out from the
// streets and a number alone, so the planning table in the menu (js/heist-menu.js) and the city itself show the same places.
// Nothing is drawn here (js/heist-props.js).
//
//   paint     a paint shop: pull in unseen, come out another color, and they look for the old one
//   garage    in at one door, out at another some streets away
//   alley     a street too narrow for roadblocks and for the big Explorers, where you are harder to spot
//   leap      a ramp either side of a street that is dug up: you go over, they go round
//   scaffold  clip its post and it comes down across the street behind you
//   swap      your second rig, where you hid it
//   safe      the way out: reach it with nobody looking and it is over, with a bonus
import { ASPHALT } from "./surfaces.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const NARROW = 7.7;      // m: a street no wider than this is an alley
export const LEAP = { ramp: 9, up: 1.75, gap: 11 };      // m: how long and how high a ramp is, and what lies between the two
// How far off the safe houses are, by the streets (owner, 2027-01-01: "the safe houses are way too close"): this much of the way to the far
// end of town, and never more than `most` in a big one.
export const AWAY = { from: 0.77, to: 1, least: 2000, most: 3000 };      // (least: what `from` is cut off at, m)
export const PAINT_COST = 50000, SAFE_BONUS = 0.15;
const SAFE = ["the ice house", "the old cannery", "the print works"], HIDE = ["behind the laundry", "under the billboard", "by the loading dock", "in the coal yard"];
export const DOORS = [{ id: "front", name: "Front door", note: "Closest, and the first patrol car is close too.", late: 0 }, { id: "side", name: "Side street", note: "A short drive in. The police take a little longer.", late: 4 }, { id: "back", name: "Back way", note: "The long way round. Nobody notices for a good while.", late: 9 }];

// In a big city (`run`, js/heist-cities.js) the jobs are at the places with the longest way out of them, half of all there are.
function farOff(R, pool) {
  if (!R.run || pool.length < 6) return pool; if (!R.outs) R.outs = new Map(); const out = a => { if (!R.outs.has(a.s.name)) { const e = a.q.e; R.field((R.x[e.a] + R.x[e.b]) / 2, (R.z[e.a] + R.z[e.b]) / 2, 20000); R.outs.set(a.s.name, R.edges.reduce((m, q) => q.w >= 8 && R.D[q.a] < 1e9 ? Math.max(m, R.D[q.a]) : m, 0)); } return R.outs.get(a.s.name); };
  const L = pool.slice().sort((a, b) => out(b) - out(a)), n = Math.ceil(pool.length / 2); return pool.filter(a => L.indexOf(a) < n);
}
// R: the streets (Roads, heist-core.js), as they come from the map. sights: [{ name, x, z }]. job: an id. seed: another number, other places.
export function layout(R, sights, job, seed, only = false) {      // only: just the target, for the jobs on the board
  const r = rnd(seed * 7919 + 13), E = R.edges, used = [], spot = (e, u = 0.5) => { const ax = R.x[e.a], az = R.z[e.a], tx = (R.x[e.b] - ax) / e.len, tz = (R.z[e.b] - az) / e.len; return { x: ax + tx * e.len * u, z: az + tz * e.len * u, tx, tz, w: e.w, lo: e.lo, hi: e.hi, len: e.len, side: r() < 0.5 ? 1 : -1, off: 0 }; };
  // a stretch of street so far from a place, clear of what is there already; asks for less if there is none
  const find = (cx, cz, a, b, good, gap = 55, way = null) => { for (let k = 0; k < 7; k++) { const g = gap * (1 - k * 0.12), lo = a * (1 - k * 0.1), hi = b * (1 + k * 0.25), L = E.filter(e => { if (!good(e)) return false; const x = (R.x[e.a] + R.x[e.b]) / 2, z = (R.z[e.a] + R.z[e.b]) / 2, d = Math.hypot(x - cx, z - cz); if (d < lo || d > hi) return false; if (way != null && k < 4 && Math.abs(Math.atan2(Math.sin(Math.atan2(x - cx, cz - z) - way), Math.cos(Math.atan2(x - cx, cz - z) - way))) > 0.75 + k * 0.25) return false; return used.every(q => Math.hypot(q.x - x, q.z - z) > g); }); if (L.length) { const s = spot(L[Math.floor(r() * L.length)]); used.push(s); return s; } } return null; };
  const open = q => { let k = 0; for (const e of E) { const d = Math.hypot(R.x[e.a] - q.x, R.z[e.a] - q.z); if (d > 60 && d < 215 && e.w >= 6.5) k++; } return k; }, wide = e => e.w >= 8 && e.len >= 16, road = e => e.w >= 10 && e.len >= 24;
  // the target: by one of the sights for what stands in a building, else on a wide street near one
  const S = sights.map(s => ({ s, q: R.near(s.x, s.z) })).filter(a => a.q && Math.hypot(a.q.x - a.s.x, a.q.z - a.s.z) < 150 && a.q.e.w >= 7 && a.q.e.len >= 10).map(a => ({ ...a, k: open(a.q) })).sort((a, b) => b.k - a.k), good = S.filter(a => a.k >= 24), pool = farOff(R, good.length >= 3 ? good : S.slice(0, 4)), A = pool[Math.floor(r() * pool.length)] || { s: { name: "the corner", x: 0, z: 0 }, q: R.near(0, 0) };
  const curb = (a, name) => { const e = a.e, q = spot(e, clamp(a.u, 0.2, 0.8)); q.name = name; return q; }, toward = (q, s) => { q.side = (s.x - q.x) * -q.tz + (s.z - q.z) * q.tx > 0 ? 1 : -1; const off = q.side > 0 ? Math.max(0.5, q.hi - 1.6) : Math.min(-0.5, q.lo + 1.6); q.x -= q.tz * off; q.z += q.tx * off; return q; };
  let target = null; if (job === "bank" || job === "museum") target = toward(curb(A.q, A.s.name), A.s); else { target = find(A.q.x, A.q.z, 0, 260, road, 40) || spot(A.q.e); target.name = A.s.name; } used.push(target); const T = target; if (only) return { seed, job, target };
  // two more places with something in them: other sights, not too near
  const sides = []; for (const a of S.slice().sort(() => r() - 0.5)) { if (sides.length > 1) break; const d = Math.hypot(a.q.x - T.x, a.q.z - T.z); if (d < 150 || d > 1100 || sides.some(b => Math.hypot(b.x - a.q.x, b.z - a.q.z) < 120)) continue; const q = toward(curb(a.q, a.s.name), a.s); sides.push(q); used.push(q); } while (sides.length < 2) { const q = find(T.x, T.z, 180, 600, wide); if (!q) break; q.name = "the depot"; sides.push(q); }
  // round the target, in a circle of directions, so that there is always something the way you run
  const turn = r() * 6.283, doors = [[120, 210], [260, 420], [480, 760]].map(([a, b], i) => { const q = find(T.x, T.z, a, b, e => e.w >= 7 && e.len >= 12, 40); if (q) Object.assign(q, DOORS[i]); return q; });
  // the safe houses: the other end of town by the streets, and not all at the same end
  R.field(T.x, T.z, 20000); const ends = E.filter(e => wide(e) && R.D[e.a] < 1e9), reach = ends.reduce((m, e) => Math.max(m, R.D[e.a]), 0), lo = R.run ? reach * R.run : Math.min(AWAY.least, reach * AWAY.from), hi = R.run ? reach : Math.min(AWAY.most, reach * AWAY.to), mid = e => [(R.x[e.a] + R.x[e.b]) / 2, (R.z[e.a] + R.z[e.b]) / 2], exits = [];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 12; k++) { const gap = hi * 0.5 * (1 - k * 0.085), L = ends.filter(e => { const d = R.D[e.a], [x, z] = mid(e); return d > lo * (1 - k * 0.015) && d < hi && Math.hypot(x - T.x, z - T.z) > lo * 0.5 && exits.every(q => Math.hypot(q.x - x, q.z - z) > gap) && used.every(q => Math.hypot(q.x - x, q.z - z) > 90); }); if (!L.length) continue; const q = spot(L[Math.floor(r() * L.length)]); q.name = SAFE[i]; exits.push(q); used.push(q); break; }
  // halfway to each, for what helps you on the longer run there (the field is still the way to the target)
  const half = exits.map(q => { let k = R.near(q.x, q.z).e.a; const d = R.D[k] / 2; for (let n = 0; n < 900 && R.to[k] >= 0 && R.D[k] > d; n++) k = R.to[k]; return { x: R.x[k], z: R.z[k] }; });
  const paint = [0, 1, 2].map(i => find(T.x, T.z, 190, 620, wide, 110, turn + 0.6 + i * 2.094)), garages = [0, 1].map(i => { const a = find(T.x, T.z, 150, 480, wide, 90, turn + 1.2 + i * 3.14), b = a && find(a.x, a.z, 190, 420, wide, 90); return a && b ? [a, b] : null; });
  const scaffolds = [0, 1, 2, 3].map(i => find(T.x, T.z, 110, 560, e => e.w >= 7 && e.w <= 17 && e.len >= 14, 70, turn + 0.3 + i * 1.571));
  for (const m of half) { const a = find(m.x, m.z, 0, 230, wide, 100), b = find(m.x, m.z, 60, 330, e => e.w >= 7 && e.w <= 17 && e.len >= 14, 90); if (a) paint.push(a); if (b) scaffolds.push(b); }
  const swaps = HIDE.map((name, i) => { const q = find(T.x, T.z, 230, 700, e => e.len >= 12, 80, turn + 0.9 + i * 1.571); if (q) q.name = name; return q; });
  const straight = 2 * LEAP.ramp + LEAP.gap + 14, leaps = [0, 1].map(i => find(T.x, T.z, 120, 800, e => e.len >= straight && e.w >= 7 && e.w <= 20, 100, turn + i * 3.14));
  // the round the truck or the tram makes: four corners about the target
  const round = [0, 1, 2, 3].map(i => find(T.x, T.z, 160, 330, road, 60, turn + i * 1.571)); const all = l => l.filter(Boolean);
  const bolt = find(T.x, T.z, lo * 0.32, lo * 0.5, wide, 110, null);      // (the bolt hole, for whoever has bought it: js/heist-spend.js)
  return { seed, job, target, sides: all(sides), doors: all(doors), exits: all(exits), paint: all(paint), garages: all(garages), scaffolds: all(scaffolds), swaps: all(swaps), leaps: all(leaps), bolt, round: all(round).length > 1 ? all(round) : [target, ...all(exits)] };
}

// ---------------------------------------------------------------- the ways as they work, in a city that has its walls and its clear lanes
// c: the Chase. lay: layout()'s. What is used is counted in c.used, for the detective.
export class Ways {
  constructor(c, lay, plan) {
    const R = c.roads, W = c.world, city = c.city; this.c = c; this.lay = lay; this.cool = 0; this.at = null; this.k = 0; this.spray = 0; this.inGarage = 0;
    // onto the nearest street that is clear, at its curb or in its lane
    const stand = (s, curb) => { if (!s) return null; const q = R.near(s.x, s.z, [s.tx, s.tz]); if (!q) return null; const e = q.e, tx = (R.x[e.b] - R.x[e.a]) / e.len, tz = (R.z[e.b] - R.z[e.a]) / e.len, u = clamp(q.u, Math.min(0.5, 7 / e.len), Math.max(0.5, 1 - 7 / e.len)), o = { ...s, tx, tz, e, w: e.w, x: R.x[e.a] + tx * e.len * u, z: R.z[e.a] + tz * e.len * u, mx: 0, mz: 0 }; o.mx = o.x; o.mz = o.z; let off = e.off; if (curb) { const k = s.side; off = k > 0 ? Math.max(0.3, Math.min(e.w / 2, e.hi) - 1.9) : Math.min(-0.3, Math.max(-e.w / 2, e.lo) + 1.9); } o.x -= tz * off; o.z += tx * off; if (city.clear) { const p = city.clear(o.x, o.z, W.coarse(o.x, o.z) + 0.6, 1.3, 3); o.x = p[0]; o.z = p[1]; } return o; };
    this.stand = stand; const all = (l, curb) => l.map(s => stand(s, curb)).filter(Boolean);
    this.paint = all(lay.paint, true); this.exits = all(lay.exits, true); this.swaps = lay.swaps.map(s => stand(s, true)); this.garages = lay.garages.map(g => all(g, true)).filter(g => g.length === 2); this.scaffolds = all(lay.scaffolds, true).map(s => Object.assign(s, { t: -1, down: false }));
    this.exit = plan && this.exits[plan.exit] || this.exits[0] || null; this.bolt = c.perks.has("bolt") ? stand(lay.bolt, true) : null; this.swap = plan && plan.swap >= 0 && plan.second ? this.swaps[plan.swap] || null : null; for (const s of this.paint) s.cool = 0;
    this.leaps = []; for (const s of lay.leaps) { const q = this._leap(s); if (q) this.leaps.push(q); } this.junk = []; if (this.leaps.length) { const was = W.props, me = this; this.was = was; W.props = { leap: true, add: (x, z) => me.height(x, z) + (was ? was.add(x, z) : 0), surf: (x, z) => me.height(x, z) > 0.01 ? ASPHALT : was ? was.surf(x, z) : -1 }; this.hill = W.props; }
  }
  // ---- a street dug up between two ramps. The barriers in the middle are low walls: what flies goes over them, and the police's map has no way through
  _leap(s) {
    const c = this.c, R = c.roads, q = R.near(s.x, s.z, [s.tx, s.tz]); if (!q) return null; const half = LEAP.ramp + LEAP.gap / 2, ok = e => e.len >= 2 * half + 8 && e.room >= 1.7 && e.w >= 6.5 && !(this.leaps.some(l => l.e === e)); let e = ok(q.e) ? q.e : null; if (!e) { let bd = 420; for (const k of R.edges) { if (!ok(k)) continue; const d = Math.hypot((R.x[k.a] + R.x[k.b]) / 2 - s.x, (R.z[k.a] + R.z[k.b]) / 2 - s.z); if (d < bd) { bd = d; e = k; } } } if (!e) return null;
    const tx = (R.x[e.b] - R.x[e.a]) / e.len, tz = (R.z[e.b] - R.z[e.a]) / e.len, mx = (R.x[e.a] + R.x[e.b]) / 2, mz = (R.z[e.a] + R.z[e.b]) / 2, off = clamp(e.off, -e.w / 2 + 2.6, e.w / 2 - 2.6), w = Math.min(6.4, Math.max(4.4, 2 * Math.min(e.room + 0.6, 3.2))), L = { e, tx, tz, x: mx - tz * off, z: mz + tx * off, w, full: e.w, mx, mz, u: [[-half, 0], [-LEAP.gap / 2 - 0.35, LEAP.up], [-LEAP.gap / 2, LEAP.up]], shut: false, R: half + 1 };
    if (!R.cut(e)) return null; if (c.city._seg) for (const o of [-1.6, 1.6]) { const top = c.world.coarse(L.x, L.z) + 0.62, seg = (...q) => { c.city._seg(...q); (this.walls || (this.walls = [])).push(q); }, a = [mx + tx * o - tz * -e.w / 2, mz + tz * o + tx * -e.w / 2], b = [mx + tx * o - tz * e.w / 2, mz + tz * o + tx * e.w / 2]; seg(a[0], a[1], b[0], b[1], Math.sign(o) * tx, Math.sign(o) * tz, top); }
    if (c.city.traffic) c.city.traffic.shut && c.city.traffic.shut(L.x, L.z, 9); return L;
  }
  height(x, z) { let h = 0; for (const l of this.leaps) { const dx = x - l.x, dz = z - l.z; if (Math.abs(dx) > l.R || Math.abs(dz) > l.R) continue; const a = Math.abs(dx * l.tx + dz * l.tz), s = Math.abs(-dx * l.tz + dz * l.tx), g = LEAP.gap / 2; if (s > l.w / 2 || a < g || a > g + LEAP.ramp) continue; const u = (g + LEAP.ramp - a) / LEAP.ramp; h = Math.max(h, LEAP.up * u * (0.55 + 0.45 * u)); } return h; }

  // ---- what stands in the way of the chase's own rules
  alley(x, z) { const q = this.c.roads.near(x, z); return !!q && q.d < 5 && q.e.w <= NARROW; }
  step(dt) {
    const c = this.c, v = c.me(), x = v.p[0], z = v.p[2], sp = Math.hypot(v.v[0], v.v[2]);
    for (const s of this.scaffolds) { if (s.gone) continue;
      if (s.t < 0) { if (sp > 4 && Math.abs(x - s.x) < 9 && Math.abs(z - s.z) < 9) { const dx = x - s.x, dz = z - s.z, a = Math.abs(dx * -v.m[6] + dz * -v.m[8]), b = Math.abs(dx * v.m[0] + dz * v.m[2]); if (a < v.L / 2 + 0.5 && b < v.rig.w / 2 + 0.75) this.drop(s); } }
      else if (!s.down) { s.t += dt; if (s.t >= 1.15) this._fall(s); } else if ((s.t += dt) > 27) { s.gone = true; c.roads.reopen(s.e); this.junk = this.junk.filter(q => q.s !== s); c.tell("swept", s); } }
    for (const q of this.junk) { for (let k = 0; k < 3; k++) q.v[k] = 0; q.w[1] = 0; q.p[0] = q.at[0]; q.p[2] = q.at[1]; }
  }
  drop(s) { if (this.c.shadow) return; s.t = 0; this.c.mark("scaffold"); this.c.tell("scaffold", s); }
  _fall(s) {
    const c = this.c, W = c.world; s.down = true; c.roads.block(s.e); c.fieldT = 0; const half = s.w / 2; for (const k of [-1, 1]) { const px = s.mx - s.tz * k * half / 2, pz = s.mz + s.tx * k * half / 2, q = { s, scrap: true, at: [px, pz], p: [px, W.coarse(px, pz) + 0.6, pz], v: [0, 0, 0], w: [0, 0, 0], yaw: Math.atan2(s.tx, -s.tz) + Math.PI / 2, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], body: [half / 2, half / 2, 1.3], L: half, halfTrack: 1, cgH: 0.6, a: 9, b: 9, rig: { id: "scrap", roof: 1.1, w: 2.6 }, noseZ: -half / 2, tailZ: half / 2, mass: 20000, inv: 1 / 20000, Iy: 2e5, wheels: [] }; c._turn(q); this.junk.push(q); }
    let n = 0; for (const q of c.cops) { if (q.out || q.wreck) continue; const dx = q.veh.p[0] - s.mx, dz = q.veh.p[2] - s.mz; if (Math.abs(dx * s.tx + dz * s.tz) < 5 && Math.abs(-dx * s.tz + dz * s.tx) < half + 1.5) { q.take(260, "scaffold"); n++; } } c.tell("crash down", { s, n });
  }

  update(dt, x, z, sp, up) {
    const c = this.c, v = c.me(); this.at = null; for (const s of this.paint) if (s.cool > 0) s.cool -= dt; if (this.inGarage > 0) this.inGarage -= dt; if (this.nag > 0) this.nag -= dt;
    // over a dug-up street with air under the wheels
    for (const l of this.leaps) { const dx = x - l.x, dz = z - l.z, a = dx * l.tx + dz * l.tz, s = Math.abs(-dx * l.tz + dz * l.tx), was = l.a; l.a = s < l.w ? a : null; if (was != null && l.a != null && was * a < 0 && Math.abs(a - was) < 9 && up > 0.5) { if (c.on) { c.mark("leap"); if (c.quill.on("leap")) { c.blockT = 0; c.trap = true; } } c.tell("leap", l); } }
    if (!c.on) return; const quiet = !c.seen && c.unseen > 0.4, near = (s, r) => Math.hypot(s.x - x, s.z - z) < r, still = sp < 2.2 && up < 3, nag = k => { if (!(this.nag > 0)) { this.nag = 5; c.tell(k); } };
    if (c.take > 0 || c.bars) for (const s of this.paint) { if (!near(s, 5.5) || s.cool > 0) continue; this.at = { kind: "paint", s }; if (!still) { this.k = 0; continue; } if (!quiet) { this.k = 0; nag("paintseen"); continue; } if ((this.k += dt / 2) >= 1) { this.k = 0; s.cool = 75; this._painted(s); } return; }
    for (const g of this.garages) for (let i = 0; i < 2; i++) { const s = g[i]; if (!near(s, 2.9) || this.inGarage > 0 || sp > 12 || up > 2.5) continue; return this._garage(s, g[1 - i]); }
    if (this.swap && near(this.swap, 6.5)) { this.at = { kind: "swap", s: this.swap }; if (!still) { this.k = 0; return; } if (!quiet) { this.k = 0; return nag("swapseen"); } if ((this.k += dt / 1.3) >= 1) { const s = this.swap; this.k = 0; this.swap = null; c.mark("swap"); if (c.quill.on("swap") && !s.brought) { c.tell("swapgone", s); return; } c._vanish(0.6); c.tell("swap", s); } return; }
    if (this.exit && c.bars > 0 && near(this.exit, 7.5)) { this.at = { kind: "safe", s: this.exit }; if (!quiet) return nag("safeseen"); if (!still) { this.k = 0; return; } if ((this.k += dt / 1.2) >= 1) { c.mark("safe"); c.bonus = SAFE_BONUS; c._end("away"); } return; }
    if (this.bolt && c.bars > 0 && near(this.bolt, 7.5)) { this.at = { kind: "safe", s: this.bolt }; if (!quiet) return nag("boltseen"); if (!still) { this.k = 0; return; } if ((this.k += dt / 1.2) >= 1) c._end("away"); return; }
    this.k = 0;
  }
  _painted(s) { const c = this.c; c.mark("paint"); const cost = c.perks.has("paint") ? 0 : Math.min(c.take, PAINT_COST); c.take -= cost; if (c.quill.on("paint")) { c.tell("paintknown", s); return; } c._vanish(0.55); c.tell("painted", s); }
  _garage(a, b) {
    const c = this.c, v = c.me(), sp = Math.min(9, Math.max(5, Math.hypot(v.v[0], v.v[2]))), R = c.roads, K = c.known; let h = Math.atan2(b.tx, -b.tz); R.field(a.x, a.z, 1600); if (R.D[b.e.b] < R.D[b.e.a]) h += Math.PI;      // (out on the side that leads away from the door you went in by)
    const watched = c.seen || c.unseen < 1.5; v.place(b.mx - b.tz * b.e.off, b.mz + b.tx * b.e.off, h); v._wall = null; v.events.length = 0; v.v[0] = Math.sin(h) * sp; v.v[2] = -Math.cos(h) * sp; this.inGarage = 9; c.mark("garage"); K.x = a.x; K.z = a.z; K.v = 0; c.seen = false; c._eye = 1; c._hide(0); c.searchT = 0; c.unseen = 5; for (const q of c.cops) q.goal = null; c.tip = watched && !(c.wiped = c.R() < c.sk("hacker")) ? { t: c.quill.on("garage") ? 1 : 8, x: b.x, z: b.z } : null; c.tell("garage", b);
  }
  text() { const a = this.at; if (!a) return null; const k = this.k; return a.kind === "paint" ? { text: k ? "New paint" : "Stop for new paint", k, cls: "cool" } : a.kind === "swap" ? { text: k ? "Changing rigs" : "Stop to change rigs", k, cls: "cool" } : { text: k ? "You made it" : "Stop: this is the place", k, cls: "cool" }; }
  // what the radar and the map show: [kind, x, z, open]
  signs() { const c = this.c, o = []; for (const s of this.paint) o.push(["paint", s.x, s.z, !(s.cool > 0)]); for (const g of this.garages) for (const s of g) o.push(["garage", s.x, s.z, !(this.inGarage > 0)]); for (const s of this.scaffolds) if (!s.gone && s.t < 0) o.push(["scaffold", s.x, s.z, true]); for (const l of this.leaps) o.push(["leap", l.x, l.z, true, l.tx, l.tz]); { const F = c.trouble && c.trouble.flood; if (F) o.push(["water", F.x, F.z, true]); } if (this.swap) o.push(["swap", this.swap.x, this.swap.z, true]); if (this.exit && (c.on || c.state === "go")) o.push(["safe", this.exit.x, this.exit.z, !c.quill.on("safe")]); if (this.bolt && (c.on || c.state === "go")) o.push(["safe", this.bolt.x, this.bolt.z, true]); return o; }
  dispose() { for (const q of this.walls || []) for (const l of this.c.city.grid.values()) for (let i = l.seg.length - 7; i >= 0; i -= 7) if (q.every((n, k) => l.seg[i + k] === n)) l.seg.splice(i, 7); this.walls = null; if (this.hill && this.c.world.props === this.hill) this.c.world.props = this.was || null; }
}
