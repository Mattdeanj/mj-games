// An ordinary person at the controls, for measuring the difficulty levels against (tests/levels.mjs). Not a good driver:
// somebody with a thumb on a phone. What is assumed, all of it a guess until somebody's real times say otherwise:
//  - they act on what they saw SEE seconds ago, and the wheel takes time to follow the thumb (RATE, full locks a second);
//  - the pedals are all or nothing, and are held for a moment before they change;
//  - the lights: they leave REACT seconds after the green, give or take, foot flat, automatic box, no launch control;
//  - the derby: they go for whoever is nearest in front of them, straight at where it is and not where it will be, lean on
//    it for a moment after the hit, and back out crooked;
//  - a race: they judge a bend by eye, some too fast and some too slow, and use more road than they meant to.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const SEE = 0.28, RATE = 5, REACT = [0.42, 0.1];
export { rnd, bell } from "./rnd.mjs";
import { rnd, bell } from "./rnd.mjs";

// What the thumbs make of what the head wants.
export class Thumbs {
  constructor(r) { this.r = r; this.q = []; this.t = 0; this.st = 0; this.gas = 0; this.brk = 0; this.held = 0; this.pull = 0; this.pullT = 0; }
  give(dt, want, flat = true) {
    this.t += dt; this.q.push([this.t + SEE, want]); let w = this.now || { drive: 0, brake: 0, steer: 0 }; while (this.q.length && this.q[0][0] <= this.t) w = this.now = this.q.shift()[1];
    if ((this.pullT -= dt) <= 0) { this.pullT = 0.3 + this.r() * 0.5; this.pull = (this.r() - 0.5) * 0.16; }      // never quite the lock it wanted
    const to = clamp(w.steer + this.pull * Math.min(1, Math.abs(w.steer) * 3), -1, 1); this.st += clamp(to - this.st, -RATE * dt, RATE * dt);
    if (flat) { if ((this.held -= dt) <= 0) { const g = Math.abs(w.drive) > 0.3 ? Math.sign(w.drive) : 0, b = w.brake > 0.3 ? 1 : 0; if (g !== this.gas || b !== this.brk) { this.gas = g; this.brk = b; this.held = 0.15; } } } else { this.gas = w.drive; this.brk = w.brake; }
    return Object.assign({}, w, { drive: this.brk ? 0 : this.gas, brake: this.brk ? 0.8 : 0, steer: this.st, reverse: this.gas < 0, handbrake: false });
  }
}

// In the derby. The same calls as DerbyDriver, so tests/derby-sim.mjs can seat one.
export class PersonDerby {
  constructor(seed) { this.r = rnd(seed * 97 + 5); this.hands = new Thumbs(this.r); this.goal = null; this.back = 0; this.cool = 0.3 + this.r() * 0.3; this.stuck = 0; this.trig = 1.5; this.L = { pack: 9 }; this.push = 0; this.cook = 0; }
  bumped(vn) { if (vn > 2 && this.back <= 0 && !this.push) this.push = 0.4 + this.r() * 0.7; }
  input(dt, me, all, pit) {
    const v = me.veh, rest = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }; if (me.dmg.dead) return rest; if ((this.cool -= dt) > 0) return rest;
    const hd = v.heading(), fx = Math.sin(hd), fz = -Math.cos(hd), sp = v.fwdSpeed, seen = c => { const dx = c.veh.p[0] - v.p[0], dz = c.veh.p[2] - v.p[2], d = Math.hypot(dx, dz) || 1, a = Math.abs(wrap(Math.atan2(dx, -dz) - hd)); return d * (a > 1 ? 2 : 1) * (0.8 + this.r() * 0.4); };
    if (!this.goal || this.goal.dmg.dead || (this.next -= dt) < 0) { this.next = 2.5 + this.r() * 2; let best = 1e9; for (const c of all) if (c !== me && !c.dmg.dead) { const k = seen(c); if (k < best) { best = k; this.goal = c; } } }
    const g = this.goal; if (!g) return rest; const dx = g.veh.p[0] - v.p[0], dz = g.veh.p[2] - v.p[2], err = wrap(Math.atan2(dx, -dz) - hd), dist = Math.hypot(dx, dz); let want;
    this.stuck = Math.abs(sp) < 0.6 ? this.stuck + dt : 0;
    if (this.push > 0) { this.push -= dt; want = { drive: 1, brake: 0, steer: clamp(err * 2, -1, 1) }; if (this.push <= 0) { this.push = 0; this.back = 1.1 + this.r() * 1.1; this.way = this.r() < 0.5 ? -1 : 1; } }
    else if (this.back > 0) { this.back -= dt; want = { drive: -1, brake: 0, steer: Math.abs(err) > 0.6 ? -Math.sign(err) : this.way * 0.4 }; if (pit.out(v.p[0] - fx * 4, v.p[2] - fz * 4) > 0 && sp < -1) this.back = 0; }
    else {
      want = { drive: 1, brake: 0, steer: clamp(err * 2.4, -1, 1) }; if (Math.abs(err) > 0.8 && sp > 6) want.drive = 0;
      if (dist < 9 && Math.abs(err) > 1.6 && sp < 4) { this.back = 1 + this.r() * 0.8; this.way = -Math.sign(err); }
      const look = 3 + Math.max(0, sp) * 0.6; if (pit.out(v.p[0] + fx * look, v.p[2] + fz * look) > 0 && dist > look) { want.steer = Math.sign(wrap(Math.atan2(-v.p[0], v.p[2]) - hd)); want.drive = 0; want.brake = sp > 6 ? 1 : 0; if (sp < 5) want.drive = 1; }
      if (this.stuck > 1.2) { this.stuck = 0; this.back = 1 + this.r(); this.way = this.r() < 0.5 ? -1 : 1; }
    }
    return this.hands.give(dt, want);
  }
  trigger(dt, me, arms, ready) { this.trig -= dt; if (this.trig > 0 || !this.goal || me.dmg.armsOut) return ""; const v = me.veh, T = this.goal.veh, dx = T.p[0] - v.p[0], dz = T.p[2] - v.p[2], off = v.rig.cannon ? 0 : Math.abs(wrap(Math.atan2(dx, -dz) - v.heading())); if (off > 0.25) return ""; for (const id of arms) if (ready(id) && id !== "oil" && id !== "mine") { this.trig = 1.2 + this.r() * 1.5; return id; } return ""; }
}

// In a race: what a person asks of the rig, for the racers' own reading of the ground to work with (js/race-driver.js).
export const PERSON = { id: "person", name: "Person", pace: 0.86, grip: 0.7, brake: 0.6, top: 20, react: 0.45, prep: true, think: 0.8, lift: 0, bump: 12, spin: 2, tip: 0.5, gas: 1, aim: 0.12, giveUp: 30 };
// Put a person at the wheel of a Racer: the thumbs between the driver's head and the rig, and bends judged by eye.
export function seat(racer, seed) {
  const r = rnd(seed * 131 + 17), d = racer.drv, speed = d._speed.bind(d), input = d.input.bind(d), fair = d.L.grip; let q = null, st = 0, k = 1, kT = 0;
  d._speed = (s, sp, mu) => { const v = speed(s, sp, mu); return d.why === "bend" ? v * k : v; };
  d.input = dt => { if ((kT -= dt) <= 0) { kT = 3 + r() * 4; k = clamp(1 + bell(r) * 0.1 - 0.03, 0.78, 1.14); } const inp = input(dt); (q || (q = [])).push(inp); const old = q.length > SEE * 0.6 * 60 ? q.shift() : q[0], fast = Math.abs(d.v.fwdSpeed) > 5; if (!fast) { st = inp.steer; return inp; }      // (at a crawl there is time for it all)
    const to = old.steer * 0.35 + inp.steer * 0.65; st += clamp(to - st, -RATE * dt, RATE * dt); return Object.assign({}, inp, { steer: st, drive: old.brake > 0.05 ? Math.min(inp.drive, 0) : inp.drive }); };
  return racer;
}
