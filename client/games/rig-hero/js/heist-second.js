// The second getaway car (owner, 2027-01-01: "you can be one of the inside job guys and have a second getaway vehicle"). Online only: a friend does
// the inside job, and what is loaded while only they stand there goes into their own rig. They then drive it away themselves, or leave it and ride
// along. The main driver's game runs this (js/heist-core.js): part of the police go after the second car, it can hide and be stopped like the first,
// and what is in it is only lost when it is the one that is stopped.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), NEAR = 7.5, PATIENCE = 30;
export class Second {
  // veh: () => the friend's rig as it is here, or null · sees: can this police car see that spot
  constructor(c, veh, sees) { this.c = c; this._veh = veh; this._sees = sees; this.take = this.bars = this.kg = this.load = this.bust = 0; this.cool = 1; this.unseen = 9; this.at = null; this.held = this.out = this.ride = false; this.known = { x: 0, z: 0, y: 0, vx: 0, vz: 0, v: 0, fx: 0, fz: -1, r: 1, L: 4.5 }; this.pt = 0; this.wait = PATIENCE; }
  get veh() { return this.ride || this.out ? null : this._veh(); }
  get hot() { return !this.ride && !this.out && this.bars > 0 && this.c.on && this.cool < 1; }
  // is the crew at s waiting: for the friend to get there, or while they work
  holds(s, dt) { const c = this.c, v = this.veh; if (!v || c.state !== "go") return false; if (this.at === s) return this.held && (this.busy = (this.busy || 0) + dt) < 60; if ((this.wait -= dt) <= 0) return false; return Math.hypot(v.p[0] - s.x, v.p[2] - s.z) < 500; }
  // both there: one for each, in turn
  turn(s) { if (this.at !== s || this.out) return false; if (this.c.job.at !== s) return true; return !!(this.flip = !this.flip); }
  update(dt) {
    const c = this.c, J = c.job, v = this.veh; if (!v) { this.at = null; return; } const x = v.p[0], z = v.p[2], sp = Math.hypot(v.v[0], v.v[2]), K = this.known; let at = null;
    for (const s of J.piles) if (J.can(s) && Math.hypot(s.x - x, s.z - z) < s.r + 2) at = s; if (at !== this.at) { this.at = at; this.load = 0; }
    if (!at || at === J.at || sp > 1.8 || this.held) { if (at !== J.at || this.held) this.load = 0; } else if ((this.load += dt / (J.def.slow * (1 + 0.06 * (at.n - at.left)))) >= 1) { this.load = 0; at.left--; J.take(at); }
    if (!c.on || !this.bars) { this._free(); return; }
    if ((this.pt -= dt) <= 0) {      // five times a second: who sees it, and who goes after it (nobody is forgotten right where the alarm went)
      this.pt = 0.2; const live = c.cops.filter(q => !q.out && !q.wreck), R = c.L.see * 1.25; let seen = false; for (const q of live) { const d = Math.hypot(q.veh.p[0] - x, q.veh.p[2] - z); if (d < (q.prey ? R : 30) && this._sees(q, v)) seen = true; } for (const q of c.posse()) if (Math.hypot(q.p[0] - x, q.p[2] - z) < 60) seen = true;
      if (seen) { if (this.cool >= 1) c.tell("second", "spotted"); this.cool = 0; this.unseen = 0; } else this.unseen += 0.2; const P = J.piles[0], there = P && Math.hypot(P.x - x, P.z - z) < 120; if (this.unseen > 4 && this.cool < 1 && !there) { this.cool = Math.min(1, this.cool + 0.2 / c.L.cool * (sp < 1.2 ? 1.5 : 1)); if (this.cool >= 1) c.tell("second", "clear"); }
      const on = live.filter(q => q.prey), want = this.cool >= 1 ? 0 : live.length < 2 && c.state === "chase" ? on.length : Math.max(1, Math.round(live.length / 3)); while (on.length > want) on.pop().prey = null; if (on.length < want) { const q = live.filter(q => !q.prey).sort((a, b) => Math.hypot(a.veh.p[0] - x, a.veh.p[2] - z) - Math.hypot(b.veh.p[0] - x, b.veh.p[2] - z))[0]; if (q) { q.prey = this; q.look = 0; q.slot = on.length; } }
    }
    if (this.unseen < 4) { K.x = x; K.z = z; K.y = v.p[1]; K.vx = v.v[0]; K.vz = v.v[2]; K.v = sp; K.fx = sp > 3 ? v.v[0] : -v.m[6]; K.fz = sp > 3 ? v.v[2] : -v.m[8]; K.r = Math.max(v.halfTrack + 0.12, v.rig.w / 2); K.L = v.L; } else K.vx = K.vz = K.v = 0;
    let n = 0; for (const q of [...c.cops.filter(q => !q.out && !q.wreck).map(q => q.veh), ...c.posse()]) if (Math.hypot(q.p[0] - x, q.p[2] - z) < NEAR + v.L / 2 - 2) n++; this.bust = n && sp < 2 && !c.safe ? this.bust + dt / c.L.bust * (1 + 0.3 * (n - 1)) : Math.max(0, this.bust - dt / 2); if (this.bust >= 1) { this.out = true; this.lost = this.take; this.take = 0; this._free(); c.tell("second", "lost"); }
  }
  _free() { for (const q of this.c.cops) if (q.prey) { q.prey = null; q.look = 0; } }
  bag(worth, kg) { if (!this.bars) { this.cool = 0; this.unseen = 0; } this.take += worth; this.bars++; this.kg += kg; }
  // the friend gets in with you: what they have moves over
  board() { if (this.ride || this.out) return 0; this.ride = true; this._free(); const t = this.take; this.take = 0; return t; }
  get k() { return clamp(this.bust, 0, 1); }
}
