// When things go wrong (owner, 2027-01-01, on "the driver panics, the safe house is not safe, a street is suddenly shut": "I'm fine with all that, except for the
// rival crew"). At most one a job, a while after the alarm, always with a way round it: it changes where you drive, never what you have on board. A
// child's drive has none. The rules only, run by the driver's own game; what it looks like and says is in js/heist.js.
//   house   the police are at your safe house: another one is ready        driver  whoever minds the second rig has lost their nerve and moved it
//   water   a water main bursts on your way: it slows whatever drives through, and throws it up in the middle. The police go round
const ODDS = { easy: 0.35, medium: 0.55, hard: 0.7 };
export const FLOOD = { r: 13, drag: 0.035, jet: 1.9, up: 4.2, s: 70 };
const rnd = s => () => { s = (Math.imul(s >>> 0, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
export class Trouble {
  // want: true for whatever the night brings, or the one that is to happen (a test, a picture)
  constructor(c, want) { this.c = c; this.R = rnd(c.seed * 31 + 7); this.R(); this.want = want; this.done = !want || this.R() > (typeof want === "string" ? 1 : ODDS[c.L.id] || 0.5); this.at = 14 + this.R() * 26; this.flood = null; this.was = new Map(); }
  update(dt, x, z, sp) { const F = this.flood; if (F && (F.t -= dt) <= 0) this._dry(); if (this.done || !this.c.bars || this.c.t < this.at) return; const k = this.pick(x, z, sp); if (!k) { this.at = this.c.t + 4; return; } this.done = true; this.c.tell("trouble", k); }
  // one that can happen where you are now, or nothing yet
  pick(x, z, sp) { const L = typeof this.want === "string" ? [this.want] : ["house", "water", "driver"]; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } for (const k of L) { const s = this["_" + k](x, z, sp); if (s) return { kind: k, s }; } return null; }
  // not when you are nearly there. The nearest of the others that is still a drive away
  _house(x, z) { const W = this.c.ways, E = W.exit, far = s => Math.hypot(s.x - x, s.z - z); if (!E || far(E) < 350) return null; const s = W.exits.filter(q => q !== E && far(q) > 350).sort((a, b) => far(a) - far(b))[0]; if (!s) return null; this.old = E; W.exit = s; return s; }
  _driver(x, z) { const W = this.c.ways, S = W.swap; if (!S || S.brought || Math.hypot(S.x - x, S.z - z) < 130) return null; const s = W.swaps.filter(q => q && q !== S && Math.hypot(q.x - x, q.z - z) > 90).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (!s) return null; W.swap = s; return s; }
  // far enough ahead to see it and turn off, on the way to the safe house
  _water(x, z, sp) {
    const c = this.c, E = c.ways.exit, v = c.me(); if (!E || sp < 5 || Math.hypot(E.x - x, E.z - z) < 420) return null; const Q = []; c.go(E, x, z, v.v[0] / sp, v.v[2] / sp, Q, 20000); let px = x, pz = z; if (Q.length > 3) { const n = Q.length, dx = Q[n - 2] - Q[n - 4], dz = Q[n - 1] - Q[n - 3], l = Math.hypot(dx, dz) || 1; px = Q[n - 2]; pz = Q[n - 1]; const P = []; c.go(E, px, pz, dx / l, dz / l, P, 20000); for (let i = 0, run = 0; i + 1 < P.length; i += 2) { run += Math.hypot(P[i] - px, P[i + 1] - pz); px = P[i]; pz = P[i + 1]; if (run > 50) break; } }
    const d = Math.hypot(px - x, pz - z); if (d < 75 || d > 260) return null; const q = c.roads.near(px, pz); if (!q || q.e.shut) return null; return this.burst(q.x, q.z);
  }
  burst(x, z) { const R = this.c.roads, q = R.near(x, z), F = this.flood = { x, z, r: FLOOD.r, t: FLOOD.s, e: q && !this.c.shadow ? q.e : null }; if (F.e) { R.block(F.e); this.c.fieldT = 0; } return F; }
  // the clock of it, in a friend's game
  age(dt) { const F = this.flood; if (F && (F.t -= dt) <= 0) this._dry(); }
  _dry() { const F = this.flood; this.flood = null; if (F.e) this.c.roads.reopen(F.e); this.c.tell("dry", F); }
  // in the water, every physics step. You, and the police who come after you through it
  step(dt) { const F = this.flood; if (!F) return; this._wet(this.c.me(), F, dt, true); for (const q of this.c.cops) if (!q.out) this._wet(q.veh, F, dt, false); }
  _wet(v, F, dt, mine) { const d = Math.hypot(v.p[0] - F.x, v.p[2] - F.z); if (d > F.r || v.p[1] - v.cgH - this.c.world.coarse(v.p[0], v.p[2]) > 1.2) return; const k = Math.exp(-Math.hypot(v.v[0], v.v[2]) * FLOOD.drag * (1 - d / F.r * 0.6) * dt); v.v[0] *= k; v.v[2] *= k; if (d < FLOOD.jet && !(this.was.get(v) > this.c.t)) { this.was.set(v, this.c.t + 3); v.v[1] += FLOOD.up; if (mine) this.c.tell("jet"); } }
}
