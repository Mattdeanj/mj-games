// What carries a trail over water (`meta.crossings`, tools/rig-hero/amazon.py): log bridges, and a river ferry that sails with
// the rigs on it. No drawing here (js/jungle.js does that), so the tests can drive over them in Node. The physics meets them
// through `world.props`, as it does the arena's ramps: `add` is how far a deck stands over the ground there, `surf` what it is.
import { ROCK } from "./surfaces.js";
export const RUN_IN = 0.42, RUN_OUT = 1.3, RUN_SIDE = 1.75, RUN_DROP = 0.32;      // a bridge of two rows of logs: each row from here to here (m from the middle), the cross logs under them out to here, and how much lower those lie
export const GAP_EVERY = 3.1, GAP_WIDE = 0.72, GAP_DROP = 0.42;                    // a deck with planks gone: how far apart the gaps, how long each is, and how far down the beam under it is
export const DECK_HALF = 2.2, KERB_LOG = 0.2, STUB = 3.6;                          // half a deck's width, the log along each edge (its height), and what is left standing at each end of a ruined bridge, m
const RAMP = 1.3, LIP = 0.16, RAIL = 0.9;                                         // a deck's ends: they lie down onto the road over this far, by this much · the ferry's sides, m high
const SAIL = 4.6, EASE = 9, NEAR = 170;                                            // the ferry's speed (m/s), how far it takes to get to it and to stop, and how close a rig on the other bank has to be for it to sail back across in view, m
const HOLD = 3.2, SET_OFF = 1.6;                                                   // how hard a rig is held to a stop on board (1/s), and how long it stands before the ramps go up, s
const WAIT_MATE = 10;                                                              // the longest it waits for a convoy rig that is still coming, s
export class Crossings {
  constructor(world, list) {
    this.w = world; this.onEvent = null; world.props = this;
    this.decks = list.filter(q => q.k !== "ferry").map(q => ({ ...q, c: Math.cos(q.rot), n: Math.sin(q.rot), R2: (q.half + 3) ** 2 }));
    const f = list.find(q => q.k === "ferry"); this.ferry = null;
    if (f) {
      const dx = f.b[0] - f.a[0], dz = f.b[1] - f.a[1], l = Math.hypot(dx, dz);
      // `at`: how far the middle of the boat is along the line from bank to bank; it lies against one of them unless it is under way
      this.ferry = { ...f, ux: dx / l, uz: dz / l, wide: l, run: l - f.len, at: f.len / 2, from: f.len / 2, bank: 0, to: 0, state: "wait", t: 0, load: false, speed: 0, R2: (Math.hypot(f.len, f.w) / 2 + 1) ** 2 };
      this._move(this.ferry, f.len / 2);
    }
  }
  _move(f, at) { f.at = at; f.x = f.a[0] + f.ux * at; f.z = f.a[1] + f.uz * at; }
  // The deck's height at a spot, or NaN where there is none.
  deckY(x, z) {
    const f = this.ferry;
    if (f) { const dx = x - f.x, dz = z - f.z; if (dx * dx + dz * dz < f.R2) {
      const u = dx * f.ux + dz * f.uz, au = Math.abs(u), v = Math.abs(-dx * f.uz + dz * f.ux);
      if (au < f.len / 2 + 0.3 && v < f.w / 2) return f.y + (v > f.w / 2 - 0.3 || au > f.len / 2 - 0.3 && this.gate(u > 0 ? 1 : 0) ? RAIL : 0);
    } }
    for (const q of this.decks) {
      const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz >= q.R2) continue;
      const u = dx * q.c + dz * q.n, v = Math.abs(-dx * q.n + dz * q.c), au = Math.abs(u); if (au > q.half) continue;
      const y = q.y - LIP * Math.max(0, 1 - (q.half - au) / RAMP);
      if (q.k === "runs") { if (v < RUN_SIDE) return v > RUN_IN && v < RUN_OUT ? y : y - RUN_DROP; continue; }
      if (v > DECK_HALF || q.k === "ruin" && au < q.half - STUB) continue;
      if (v > DECK_HALF - 0.24) return y + KERB_LOG;
      return q.k === "gaps" && this.gap(q, u) ? y - GAP_DROP : y;
    }
    return NaN;
  }
  // Is the ramp up at this end of the ferry (0 the first bank's end, 1 the other)? Only the one against its bank is ever down.
  gate(end) { const f = this.ferry; return f.state === "sail" || f.bank !== end; }
  // Is a plank gone here? None near the ends.
  gap(q, u) { if (Math.abs(u) > q.half - 2.4) return false; const k = u / GAP_EVERY, g = Math.round(k); return Math.abs(k - g) * GAP_EVERY < GAP_WIDE / 2; }
  add(x, z) { const y = this.deckY(x, z); return y === y ? Math.max(0, y - this.w._bare(x, z)) : 0; }
  surf(x, z) { const y = this.deckY(x, z); return y === y && y > this.w._bare(x, z) + 0.01 ? ROCK : -1; }      // wet timber and steel plate: hard, and they hold like rock
  // Is this spot on the ferry's deck?
  aboard(x, z) { const f = this.ferry; if (!f) return false; const dx = x - f.x, dz = z - f.z; return Math.abs(dx * f.ux + dz * f.uz) < f.len / 2 && Math.abs(-dx * f.uz + dz * f.ux) < f.w / 2; }
  // Which bank a spot is on (0 or 1), and how far from the water (m, less than 0 over the river).
  bankOf(x, z) { const f = this.ferry, s = (x - f.a[0]) * f.ux + (z - f.a[1]) * f.uz; this.off = s < f.wide / 2 ? -s : s - f.wide; return s < f.wide / 2 ? 0 : 1; }
  // Where along the trail a rig may be set down: never in the river the ferry crosses.
  safe(s, room = 8) { const f = this.ferry; return !f || s < f.s0 - room || s > f.s1 + room ? s : s < (f.s0 + f.s1) / 2 ? f.s0 - room : f.s1 + room; }      // `room`: for the rigs it is with
  // A rig has been set down somewhere else: the ferry is waiting on its side.
  meet(x, z) { const f = this.ferry; if (!f) return; const b = this.bankOf(x, z); f.bank = f.to = b; f.state = "wait"; f.load = false; f.t = 0; f.speed = 0; this._move(f, b ? f.wide - f.len / 2 : f.len / 2); }
  // One step of time. `rigs`: the vehicles that ride on it, the driver's own first.
  update(dt, rigs) {
    const f = this.ferry, me = rigs[0]; if (!f || !me) return;
    const on = this.aboard(me.p[0], me.p[2]);
    if (f.state === "wait") {
      if (!on) {
        f.load = false; f.t = 0; const b = this.bankOf(me.p[0], me.p[2]);
        if (b !== f.bank && this.off > -2) { if (this.far) { /* called over by hand (js/hunted-core.js) */ } else if (this.off > NEAR) this.meet(me.p[0], me.p[2]); else this._sail(b); }
      } else if (!f.load) {
        // all of the rig is on, and it has come past the middle of the deck or stopped: hold it there and set off
        const u = ((me.p[0] - f.x) * f.ux + (me.p[2] - f.z) * f.uz) * (f.bank ? -1 : 1), whole = u > me.L * 0.75 + 1 - f.len / 2;
        f.t = whole && me.speed < 0.6 ? f.t + dt : 0;
        if (whole && (u > 1 || f.t > SET_OFF)) { f.state = "hold"; f.t = 0; f.load = true; this._say("aboard"); }
      }
      return;
    }
    const aboard = rigs.filter(v => v && this.aboard(v.p[0], v.p[2]));
    if (f.state === "hold") {
      const k = Math.exp(-HOLD * dt); for (const v of aboard) { v.v[0] *= k; v.v[2] *= k; }
      f.t = me.speed < 0.3 ? f.t + dt : 0; if (!on) { f.state = "wait"; f.load = false; } else if (f.t > (this._coming(rigs) ? WAIT_MATE : SET_OFF)) this._sail(1 - f.bank);
      return;
    }
    // under way: up to speed, across, and a gentle touch on the other side. Every rig on the deck goes with it.
    const end = f.to ? f.wide - f.len / 2 : f.len / 2, left = Math.abs(end - f.at), gone = Math.abs(f.at - f.from);
    f.speed = SAIL * Math.min(1, 0.12 + Math.sqrt(gone / EASE), 0.08 + Math.sqrt(left / EASE));
    const step = Math.min(left, f.speed * dt) * Math.sign(end - f.at), was = f.at; this._move(f, f.at + step);
    for (const v of aboard) { v.p[0] += f.ux * (f.at - was); v.p[2] += f.uz * (f.at - was); v.v[0] = v.v[2] = 0; if (v.w) v.w[1] = 0; }
    if (left <= f.speed * dt + 1e-6) { f.state = "wait"; f.bank = f.to; f.speed = 0; f.t = 0; f.load = aboard.length > 0; if (on) this._say("ashore", rigs[1] && !aboard.includes(rigs[1])); }
  }
  // Is the convoy rig close behind and still driving on?
  _coming(rigs) { const f = this.ferry, v = rigs[1]; if (!v) return false; const u = ((v.p[0] - f.x) * f.ux + (v.p[2] - f.z) * f.uz) * (f.bank ? -1 : 1), d = Math.hypot(v.p[0] - f.x, v.p[2] - f.z); return d < 45 && !(this.aboard(v.p[0], v.p[2]) && u > v.L * 0.75 + 0.3 - f.len / 2 && v.speed < 0.5); }
  _sail(to) { const f = this.ferry; f.state = "sail"; f.to = to; f.from = f.at; f.t = 0; if (f.load) this._say("sail"); }
  _say(type, left) { if (this.onEvent) this.onEvent(type, left); }
  // Is the driver's rig being held on the deck?
  get holding() { const f = this.ferry; return !!f && f.load && (f.state === "hold" || f.state === "sail"); }
}
