// Bumpers that hook (the owner, 2026-12-31: "do 1", of which "bumpers that hook and lock together"). Two rigs that meet hard, with a bumper
// still on one of them where they met, can stay caught: the two places are tied together, so each drags the other about, and they swing round
// the joint until somebody pulls it apart. What gives in the end is usually the bumper, which is then left lying there.
// No drawing in here: js/derby-core.js runs it in a heat (so Node does too), js/brawl.js in a demolition on the spot, and both say it on screen.
//
//  - It holds for a while of pulling (HOLD, in seconds of the lighter rig's own weight), not for ever: nobody is stuck longer than LONGEST, and a
//    heavy rig, or both backing away at once, is out of it sooner. Steering while you pull helps, because a jerk counts for more than a lean.
//  - With other people each game moves only its own rig, as in every hit. The game whose rig comes first (`k`) decides whether two are caught, and tells the
//    other; whoever's joint gives first tells the other too.
import { turnIn, local } from "./derby-core.js";

const FAST = 4.2, CHANCE = 0.3, MOST = 0.62, HOLD = [0.9, 1.7], LONGEST = 6.5, REST = 7;      // m/s they must meet at; how often they catch then, and at the hardest; seconds; seconds before the same two can be caught again
const PULL = 1.5, SLACK = 0.08, APART = 0.75, LEVER = 0.6, FOLLOW = 2.2;      // the most it pulls with, in weights of the lighter rig; m of play; m at which it has let go; how much of a push off the middle turns a rig; how fast they stop turning against each other, 1/s
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// A body with sheet metal and bumpers, on its wheels. (Not a tank, a walker, a helicopter, the Batpod, a digger or the man on foot.)
export const catches = c => !!(c && !c.gone && !c.dmg.bail && !c.rig?.pod && !c.veh.rig.pod && !c.veh.rig.tracks && !c.veh.rig.slinger && !c.veh.tool && c.veh.m[4] > 0.75);
// Which bumper is at this place on the rig, if it is still there.
function bumper(c, at) { const S = c.veh.body || [c.veh.L / 2, c.veh.L / 2], id = at[2] < -S[0] + 0.45 ? "bumperF" : at[2] > S[1] - 0.45 ? "bumperR" : ""; return id && c.dmg.parts[id] > 0 ? id : ""; }

export class Tangles {
  // key(c): a number for each rig, the same in every game. tell: what the other games have to know, when there are any: hook(h), free(h).
  constructor(key = c => c.k || 0, tell = null, seed = 1) { this.key = key; this.tell = tell; this.list = []; this.rest = new Map(); this.seed = seed * 48271 % 2147483647 || 1; this.t = 0; this.told = () => {}; }
  r() { return (this.seed = this.seed * 16807 % 2147483647) / 2147483647; }
  _pair(a, b) { const i = this.key(a), j = this.key(b); return Math.min(i, j) + "|" + Math.max(i, j); }
  of(c) { return this.list.find(h => h.a === c || h.b === c) || null; }
  // Two rigs have just met: h = { a, b, vn, x, y, z (where), pals }. Do they catch?
  met(h) {
    const { a, b } = h; if (h.pals || h.vn < FAST || !catches(a) || !catches(b) || this.of(a) || this.of(b) || (this.rest.get(this._pair(a, b)) ?? -99) > this.t) return null;
    if (a.far && b.far || a.far !== b.far && (a.far || b.far) && this.key(a.far ? b : a) > this.key(a.far ? a : b)) return null;      // (the other game says)
    const y = h.y ?? (a.veh.p[1] - a.veh.cgH + b.veh.p[1] - b.veh.cgH) / 2 + 0.65, la = local(a.veh, h.x, y, h.z, [0, 0, 0]), lb = local(b.veh, h.x, y, h.z, [0, 0, 0]), pa = bumper(a, la), pb = bumper(b, lb); if (!pa && !pb) return null;
    const loose = (pa && a.dmg.parts[pa] < 60 || pb && b.dmg.parts[pb] < 60) ? 0.15 : 0; if (this.r() > clamp(CHANCE + loose + (h.vn - FAST) * 0.04, 0, MOST)) return null;
    const t = HOLD[0] + (HOLD[1] - HOLD[0]) * this.r(), q = this.hook(a, b, la, lb, t, pa, pb); if (this.tell) this.tell.hook(q); return q;
  }
  // Caught: la and lb are the place on each, hold how much pulling it takes.
  hook(a, b, la, lb, hold, pa = "", pb = "") {
    for (const c of [a, b]) { const was = this.of(c); if (was) this._end(was, 0); } const h = { a, b, la, lb, hold, pa, pb, worn: 0, t: 0, was: [a.dmg.lives, b.dmg.lives], slack: SLACK, load: 0 };
    { const p = a.veh.toWorld(...la, [0, 0, 0]), q = b.veh.toWorld(...lb, [0, 0, 0]); h.slack = clamp(Math.hypot(p[0] - q[0], p[2] - q[2]) + 0.03, SLACK, 0.5); }
    this.list.push(h); for (const c of [a, b]) if (c.drv && !c.far) c.drv.away(1.6 + this.r()); this.told("hook", h); return h;
  }
  // It gives. torn: 1 a's bumper goes with it, 2 b's, 0 neither.
  _end(h, torn, say = true) {
    const i = this.list.indexOf(h); if (i < 0) return; this.list.splice(i, 1); this.rest.set(this._pair(h.a, h.b), this.t + REST); const c = torn === 1 ? h.a : torn === 2 ? h.b : null, id = torn === 1 ? h.pa : torn === 2 ? h.pb : "";
    if (c && id && !c.far && c.dmg.parts[id] > 0) { const o = c === h.a ? h.b : h.a, x = o.veh.p[0] - c.veh.p[0], z = o.veh.p[2] - c.veh.p[2], l = Math.hypot(x, z) || 1; c.dmg.parts[id] = 0; c.dmg.log.push({ t: "part", id, s: 2, dir: turnIn(c.veh, x / l, 0, z / l, [0, 0, 0]), hard: 12 }); }
    h.torn = id; if (say && this.tell) this.tell.free(h, torn); this.told("free", h);
  }
  // The other game says it has given.
  freed(a, b, torn) { const h = this.list.find(h => h.a === a && h.b === b || h.a === b && h.b === a); if (h) this._end(h, torn && h.a === b ? 3 - torn : torn, false); }
  clear() { this.list.length = 0; }
  step(dt) {
    this.t += dt; if (!this.list.length) return;
    for (const h of this.list.slice()) {
      const { a, b } = h, v = a.veh, u = b.veh; if (a.gone || b.gone || a.dmg.lives !== h.was[0] || b.dmg.lives !== h.was[1] || !catches(a) || !catches(b)) { this._end(h, 0); continue; } h.t += dt;
      const p = v.toWorld(...h.la, P), q = u.toWorld(...h.lb, Q), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz); h.load = Math.max(0, h.load - dt * 3);
      if (d > h.slack + APART || Math.abs(q[1] - p[1]) > 0.8) { this._end(h, this._weak(h)); continue; }
      const ia = v.inv, ib = u.inv, light = Math.min(v.mass, u.mass), W = light * 9.8;
      { const rel = (v.w[1] - u.w[1]) * Math.min(1, FOLLOW * dt), I = 1 / (1 / v.Iy + 1 / u.Iy); if (!a.far) v.w[1] -= rel * I / v.Iy; if (!b.far) u.w[1] += rel * I / u.Iy; }      // (they no longer turn freely of each other)
      if (d > h.slack) {
        const nx = dx / d, nz = dz / d, rax = (p[0] - v.p[0]) * LEVER, raz = (p[2] - v.p[2]) * LEVER, rbx = (q[0] - u.p[0]) * LEVER, rbz = (q[2] - u.p[2]) * LEVER, ka = raz * nx - rax * nz, kb = rbz * nx - rbx * nz;
        const open = (u.v[0] + u.w[1] * rbz - v.v[0] - v.w[1] * raz) * nx + (u.v[2] - u.w[1] * rbx - v.v[2] + v.w[1] * rax) * nz, j = clamp((open + Math.min(1.5, (d - h.slack) * 9)) / (ia + ib + ka * ka / v.Iy + kb * kb / u.Iy), 0, PULL * W * dt);
        if (!a.far) { v.v[0] += nx * j * ia; v.v[2] += nz * j * ia; v.w[1] += ka * j / v.Iy; } if (!b.far) { u.v[0] -= nx * j * ib; u.v[2] -= nz * j * ib; u.w[1] -= kb * j / u.Iy; }
        h.worn += j / W; h.load = Math.max(h.load, j / (PULL * W * dt));
      }
      if (h.worn > h.hold) this._end(h, this._weak(h)); else if (h.t > LONGEST) this._end(h, 0);
    }
  }
  // Whose bumper goes: the one that hangs by less.
  _weak(h) { const x = h.pa && h.a.dmg.parts[h.pa] > 0 ? h.a.dmg.parts[h.pa] : 999, y = h.pb && h.b.dmg.parts[h.pb] > 0 ? h.b.dmg.parts[h.pb] : 999; return x > 900 && y > 900 ? 0 : x <= y ? 1 : 2; }
}
const P = [0, 0, 0], Q = [0, 0, 0];
