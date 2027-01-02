// The ways to win a demolition derby besides being the last one running (the owner, 2026-12-31: "more ways to win. King of the Hill, capture the
// flag, waves of rivals. That sounds fun"). Rules only, no drawing, so Node can play them (tests/derby-games.mjs). `Heat` in js/derby-core.js
// calls `step`; with other people in the pit one game keeps the score and sends `state`, and the others are given it (js/derby-link.js).
//
//  - King of the hill: a second for every second your side has more rigs in the ring in the middle than any other. First to HILL.win.
//  - Capture the flag: Red's base is at the west end, Blue's at the east. Drive through the other side's flag to take it, and home with it while
//    yours is there. Whoever carries it drops it where they are wrecked; their own side's rig puts a dropped one back by driving through it.
//  - Waves: the computers come in waves, each bigger, tougher and better driven. What is wrecked stays wrecked until the next one, and in
//    between every person gets some repairs. A friend who is out comes back with the next wave. It is over when no person is left.
//  - In the first two a wrecked rig is back, whole, after BACK seconds.
import { DERBY_LEVELS, rotors } from "./derby-core.js";

export const BACK = 6, HILL = { r: 8, win: 30, most: 300 }, FLAG = { win: 3, most: 360, take: 3.4, home: 5, lies: 15, both: 25 }, WAVE = { rest: 7, first: 3, mend: 40 };
const FOR_GOOD = /^(Left|Lost|Watching)/, WAITING = "Waiting", near = (c, x, z) => Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z), up = c => !c.gone && !c.dmg.dead, low = c => rotors(c.veh) || c.veh.tracks && c.veh.tracks.wings ? c.veh.tracks.clear < 2.6 : !c.veh.rig.slinger || c.veh.p[1] - c.veh.cgH - c.veh.world.height(c.veh.p[0], c.veh.p[2]) < 2.6;      // (nor do Kestrel and Meridian hold a hill from the air)

class Game {
  constructor(heat) { this.h = heat; this.cars = heat.cars; this.pit = heat.pit; for (const c of this.cars) { c.job = () => this.job(c); } this.cars.calm = true; this.back = true; }
  get t() { return this.h.t; }
  // Whose points they are: a side, or a rig for itself.
  side(c) { return c.team || 10 + c.k; }
  step(dt) { if (!this.h.follows) this.rule(dt); this.raise(); }
  raise() { for (const c of this.cars) if (!c.far && c.dmg.dead && !c.gone && !FOR_GOOD.test(c.dmg.dead) && c.outT != null && this.t - c.outT > BACK) this.revive(c, this.spot(c)); }
  // The place round the edge farthest from anybody who would hit it there.
  spot(c, skip = 0) { const foes = this.cars.filter(q => q !== c && up(q) && !(c.team && q.team === c.team)), L = Array.from({ length: 8 }, (_, k) => this.pit.spot(k, 8)).filter((q, _, A) => this._end(c, q) && (!this.pit.yard || this.pit.yard.shun(q.x, q.z) < -2.5 || A.every(o => this.pit.yard.shun(o.x, o.z) > -2.5))).map(q => [Math.min(60, ...foes.map(f => near(f, q.x, q.z))) - (this.cars.some(o => o !== c && up(o) && near(o, q.x, q.z) < 5) ? 40 : 0), q]).sort((a, b) => b[0] - a[0]); return L[skip % L.length][1]; }
  _end() { return true; }
  // Whole again, and set down there. (js/derby.js puts the metal right, and tells the others.)
  revive(c, at) {
    const H = this.h, v = c.veh, i = H.out.indexOf(c); if (i >= 0) H.out.splice(i, 1); c.gone = c.bench = c.fell = false; c.sunk = c.burnt = c.hang = 0; c.outT = null; c.dmg.reset(); c.dmg.safe = this.t + 1.5; c.over = c.idle = 0; v.stalled = 0; v.winch = v.strap = v.push = null; v.steer = 0; v.place(at.x, at.z, at.hd); for (const w of v.wheels) { w.spin = 0; w.dLat = w.dLong = 0; } for (let k = 0; k < 40; k++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); v.events.length = 0;
    if (c.drv) { c.drv.goal = null; c.drv.back = 0; c.drv.stuck = 0; } H.told("back", { a: c, at });
  }
  // Another game says one of its rigs is back.
  returned(c) { const H = this.h, i = H.out.indexOf(c); if (i >= 0) H.out.splice(i, 1); c.gone = c.bench = c.fell = false; c.sunk = c.burnt = c.hang = 0; c.outT = null; c.dmg.reset(); c.over = c.idle = 0; H.told("back", { a: c }); }
  // Who came where: by points, then by damage dealt.
  end() { const pts = c => this.points(c), P = this.cars.filter(c => !c.gone).sort((a, b) => pts(b) - pts(a) || b.dmg.given - a.dmg.given), f = P[0]; this.h.finish(f && f.team ? [...P.filter(c => c.team === f.team), ...P.filter(c => c.team !== f.team)] : P); }
  points() { return 0; }
  job() { return null; }
  say(what, more) { this.h.told("game", Object.assign({ what }, more)); }
}

export class Hill extends Game {
  constructor(h) { super(h); this.id = "hill"; this.pts = new Map(); this.holder = 0; this.full = false; }
  points(c) { return this.pts.get(this.side(c)) || 0; }
  get in() { return this.cars.filter(c => up(c) && low(c) && near(c, 0, 0) < HILL.r); }
  rule(dt) {
    const n = new Map(); for (const c of this.in) n.set(this.side(c), (n.get(this.side(c)) || 0) + 1); const L = [...n].sort((p, q) => q[1] - p[1]), now = L.length && (L.length < 2 || L[0][1] > L[1][1]) ? L[0][0] : 0; if (now) this.pts.set(now, (this.pts.get(now) || 0) + dt); this._hold(now, !now && L.length > 1);
    if ([...this.pts.values()].some(p => p >= HILL.win) || this.t > HILL.most) this.end();
  }
  _hold(now, full) { if (now && now !== this.holder && now !== this.last) { this.last = now; this.say("holds", { side: now }); } this.holder = now; this.full = full; }
  state() { return [this.holder, this.full ? 1 : 0, ...[...this.pts].flatMap(([k, v]) => [k, Math.round(v * 10)])]; }
  take(r) { this.pts = new Map(); for (let i = 2; i + 1 < r.length; i += 2) this.pts.set(r[i], r[i + 1] / 10); this._hold(r[0], !!r[1]); }
  // A computer goes for the middle, and for whoever is in it with it; there on its own, it stays.
  job(c) { const d = near(c, 0, 0), foe = this.in.find(q => q !== c && this.side(q) !== this.side(c)); if (d < HILL.r + 5 && foe) return { car: foe }; if (this.holder === this.side(c) && d > HILL.r + 2 && c.k % 2) return null; return { x: 0, z: 0, r: HILL.r * 0.6, slow: true }; }
}

export class Flag extends Game {
  constructor(h) { super(h); this.id = "flag"; this.score = [0, 0, 0]; this.flags = [null, { at: 0 }, { at: 0 }]; for (const i of [1, 2]) this._home(i); }
  // Both flags away for long: neither side could ever score, so from then on theirs counts without your own at home.
  step(dt) { const both = this.flags[1].at === 1 && this.flags[2].at === 1, was = this.free; this.both = both ? (this.both || 0) + dt : 0; this.free = this.both > FLAG.both || both && was; if (this.free && !was) this.say("free"); super.step(dt); }
  base(i) { return [(i === 1 ? -1 : 1) * (this.pit.a - 7), 0]; }
  _home(i) { const F = this.flags[i], b = this.base(i); F.at = 0; F.by = null; F.x = b[0]; F.z = b[1]; F.t = 0; }      // at: 0 at its base, 1 carried, 2 lying on the ground
  _end(c, q) { return c.team === 1 ? q.x < -2 : q.x > 2; }
  points(c) { return this.score[c.team] || 0; }
  carried(c) { return this.flags[3 - c.team].by === c; }
  rule(dt) {
    for (const i of [1, 2]) {
      const F = this.flags[i]; if (F.at === 0) this._home(i); if (F.at === 1) { const c = F.by; if (!up(c)) { F.at = 2; F.by = null; F.t = 0; this.say("dropped", { side: i, a: c }); } else { F.x = c.veh.p[0]; F.z = c.veh.p[2]; } }
      if (F.at === 2 && (F.t += dt) > FLAG.lies) { this._home(i); this.say("home", { side: i }); }
      if (F.at !== 1) for (const c of this.cars) if (up(c) && low(c) && near(c, F.x, F.z) < FLAG.take) { if (c.team !== i) { F.at = 1; F.by = c; this.say("taken", { side: i, a: c }); break; } if (F.at === 2) { this._home(i); this.say("home", { side: i, a: c }); break; } }
    }
    for (const i of [1, 2]) { const F = this.flags[i], mine = this.flags[3 - i], b = this.base(3 - i); if (F.at === 1 && (mine.at === 0 || this.free) && near(F.by, b[0], b[1]) < FLAG.home) { const c = F.by; this.score[3 - i]++; c.caps = (c.caps || 0) + 1; this._home(i); this.say("scored", { side: 3 - i, a: c }); } }
    if (Math.max(...this.score) >= FLAG.win || this.t > FLAG.most) this.end();
  }
  state() { return [this.score[1], this.score[2], ...[1, 2].flatMap(i => { const F = this.flags[i]; return [F.at, F.by ? F.by.k : -1, Math.round(F.x * 10), Math.round(F.z * 10)]; })]; }
  take(r) {
    for (const i of [1, 2]) { const F = this.flags[i], [at, k, x, z] = r.slice(i * 4 - 2, i * 4 + 2), by = at === 1 ? this.cars.find(c => c.k === k) || null : null, was = F.at, had = F.by, won = r[2 - i] > this.score[3 - i]; F.at = at === 1 && !by ? 2 : at; F.by = by; F.x = x / 10; F.z = z / 10; if (won) { if (had) had.caps = (had.caps || 0) + 1; this.say("scored", { side: 3 - i, a: had }); } else if (F.at !== was || by && by !== had) this.say(["home", "taken", "dropped"][F.at], { side: i, a: by || had }); }
    this.score = [0, r[0], r[1]];
  }
  // (between two words of the lead, a flag goes with its carrier here too)
  follow() { for (const i of [1, 2]) { const F = this.flags[i]; if (F.at === 1 && F.by && !F.by.gone) { F.x = F.by.veh.p[0]; F.z = F.by.veh.p[2]; } else if (F.at === 0) this._home(i); } }
  // One of a side stays back to mind the flag, the rest go for the other one. Whoever has theirs is everybody's business.
  job(c) {
    const own = this.flags[c.team], theirs = this.flags[3 - c.team], side = this.cars.filter(q => q.team === c.team && !q.gone), i = side.filter(q => q.drv).indexOf(c), guard = side.length > 1 && i === 0 && side.length > 2; if (theirs.by === c) { const b = this.base(c.team); if (own.at !== 0 && !this.free && (near(c, ...b) < 9 || !side.some(q => q !== c && up(q)))) return own.by ? { car: own.by } : { x: own.x, z: own.z }; return { x: b[0], z: b[1] }; }
    if (own.at === 1 && (guard || near(c, own.x, own.z) < 22 || theirs.at === 1)) return { car: own.by }; if (own.at === 2 && near(c, own.x, own.z) < 25) return { x: own.x, z: own.z }; if (theirs.at === 1) return null;
    if (guard) { const foe = this.cars.filter(q => q.team !== c.team && up(q)).sort((a, b) => near(a, own.x, own.z) - near(b, own.x, own.z))[0]; if (foe && near(foe, own.x, own.z) < 26) return { car: foe }; return { x: own.x * 0.7, z: 0, r: 7, slow: true }; } return { x: theirs.x, z: theirs.z };
  }
}

export class Waves extends Game {
  constructor(h) { super(h); this.id = "waves"; this.back = false; this.wave = 0; this.fight = false; this.rest = WAVE.first; this.men = this.cars.filter(c => c.you || c.man); this.bots = this.cars.filter(c => !this.men.includes(c)); this.mask = 0; this.level = h.level || "medium"; for (const c of this.bots) this._bench(c); }
  // Out of sight until its wave comes.
  _bench(c) { c.gone = c.bench = true; c.dmg.dead = WAITING; c.outT = null; c.veh.p[1] = -999; c.veh.v.fill(0); if (!this.h.out.includes(c)) this.h.out.push(c); }
  get standing() { return this.bots.filter(up).length; }
  points(c) { return this.men.includes(c) ? 1 : 0; }
  // How many, which of them (the list is in order of how much of a handful each is), how well they drive and how much they can take.
  plan(w) { const B = this.bots.length, n = Math.min(B, Math.ceil(w / 2) + (this.men.length > 1 ? 1 : 0) + (w > 1 ? 1 : 0)), from = Math.min(B - n, Math.floor((w - 1) / 2)); const ids = Object.keys(DERBY_LEVELS), first = this.level === "hard" ? 1 : 0, slow = this.level === "easy" ? 3 : 2; return { who: this.bots.slice(from, from + n), level: DERBY_LEVELS[ids[Math.min(2, first + Math.floor((w - 1) / slow))]], tough: 1 + 0.12 * Math.max(0, w - 5) }; }
  rule(dt) {
    const alive = this.men.some(up); if (!alive) return this.end();
    if (!this.fight) { if ((this.rest -= dt) <= 0) { this._start(this.wave + 1); const P = this.plan(this.wave); this.mask = P.who.reduce((m, c) => m | 1 << c.k, 0); P.who.forEach((c, i) => { this.revive(c, this.spot(c, i)); }); this._tune(); } return; }
    if (!this.standing) this._clear();
  }
  _tune() { const P = this.plan(this.wave); for (const c of P.who) { if (c.drv) c.drv.L = P.level; if (c.shrug0 == null) c.shrug0 = c.dmg.shrug; c.dmg.shrug = c.shrug0 * P.tough; } }
  _start(w) { this.wave = w; this.fight = true; this.say("wave", { n: w }); }
  _clear() { this.fight = false; this.rest = WAVE.rest; this.say("clear", { n: this.wave }); for (const c of this.men) if (!c.far && up(c)) { patch(c.dmg); this.h.told("patch", { a: c }); } }
  // A friend who was wrecked is back with the next wave.
  raise() { for (const c of this.men) { if (!c.dmg.dead) { c.outWave = null; continue; } if (c.outWave == null) c.outWave = this.fight ? this.wave : this.wave + 1; if (!c.far && !c.gone && !FOR_GOOD.test(c.dmg.dead) && this.fight && this.wave > c.outWave && !this.h.done) this.revive(c, this.spot(c)); } }
  state() { return [this.wave, this.fight ? 1 : 0, Math.max(0, Math.round(this.rest * 10)), this.mask]; }
  take(r) { const [w, f, rest, mask] = r; if (w > this.wave) { if (this.fight) this._clear(); this._start(w); } this.mask = mask; if (!f && this.fight) this._clear(); this.rest = rest / 10; }
  end() { this.h.finish([...this.men, ...this.bots].filter(c => !c.gone || c.bench).sort((a, b) => this.points(b) - this.points(a) || b.dmg.given - a.dmg.given)); }
}
// A few minutes' work between two waves: wheels back on, the radiator and the steering right, and some of what the engine and gearbox have lost.
export function patch(D) {
  if (D.dead) return; const v = D.v, half = x => Math.min(100, x + WAVE.mend); D.engine = half(D.engine); D.gearbox = half(D.gearbox); D.rad = 100; D.heat = 0; D.arms = Math.max(D.arms, 60); D.armsOut = false; D.steer = 0; D.bias = 0;
  for (let i = 0; i < 4; i++) if (D.wheels[i] < 100) { D.wheels[i] = Math.max(70, D.wheels[i]); v.wheels[i].flat = v.wheels[i].gone = false; } if (v.tracks && v.tracks.thrown) v.tracks.thrown[0] = v.tracks.thrown[1] = false; if (D.locks) { v.rearLock = D.locks[0]; v.frontLock = D.locks[1]; D.locks = null; } for (const s in D.side) D.side[s] = Math.min(s === "rear" ? 115 : s === "left" || s === "right" ? 90 : 100, D.side[s] + 30); D._apply();
}
export const makeGame = (id, heat) => id === "hill" ? new Hill(heat) : id === "flag" ? new Flag(heat) : id === "waves" ? new Waves(heat) : null;
