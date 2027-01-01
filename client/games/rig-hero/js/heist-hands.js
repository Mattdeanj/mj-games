// The inside job (owner, 2027-01-01: "3 options that you're given when you pull up and drop off your crew. You can either play, watch, or skip. If you
// play ... and if you do really poorly, you have a negative start, right? Like less money or higher heat. On average, then it's pretty normal. And if
// you do really, really good, then it's increased money, decreased heat ... If you watch, then, or skip, then it will automate it for you and follow a bell curve").
// And how it should feel: "not as stressful as the driving ... still not like tedious or annoying". So: two small things a few seconds long, no clock,
// and nobody is called while you are at it. What it comes to is one number, -1 to 1, for Chase.settle (js/heist-core.js). The rules only are here:
// js/heist-hands-ui.js draws them.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const WIRES = 4, WATCH = 4;      // how many wires hang there · s the crew takes while you watch
const TOL = 0.2, HOLD = 0.35, BAND = 0.5, CUT = 4, PINS = 2;      // the dial: how close, rad, and how long, s · the cutter: how wide the line is, how long it takes, s
export const TASKS = { bank: ["wires", "dial"], museum: ["wires", "cut"] };      // what there is to do, by the job
// Loud, nobody minds the bell: one thing less to do
const tasks = c => { const T = TASKS[c.job.id]; return T && (c.loud ? T.slice(1) : T); };
const SAY = { pick: ["The crew is at the door", "How do you want to do this?"], wires: ["Cut the wire to the bell", "Follow it down from the bell"], dial: ["Crack the safe by feel", "Turn it. Where it glows, hold still"], cut: ["Cut the glass", "Keep the cutter on the line"], grab: ["Lend a hand", "Tap the bags to throw them in"] };

export class Hands {
  constructor(c, seed) { this.c = c; let s = (seed || c.seed || 1) >>> 0; this.R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; this.pile = null; this.stage = ""; this.mine = false; this.events = []; this.auto = false; this.mode = ""; this.list = []; this.marks = []; }
  // what is next at s: the choice, what is left of the work, and then the bags to throw in
  plan(s) {
    const c = this.c, J = c.job, T = tasks(c); if (J.piles.indexOf(s) < 0) return ""; if (T && !c.form && !c.on && !this.auto) { if (!this.mode) return "pick"; if (this.mode === "watch") return "watch"; if (this.list.length) return this.list[0]; }
    return J.id !== "museum" && (this.mode === "play" || !T && !this.auto && (this.like || "play") === "play") ? "grab" : "";
  }
  // one of the three. Whoever skips is done at once; whoever watches sees them work first
  choose(m) { if (this.mode || !TASKS[this.c.job.id]) return; this.mode = m; this.say("chose", m); if (m === "play") this.list = tasks(this.c).slice(); else if (m === "skip") this._roll(); this._open(); }
  // Most nights are ordinary, some are better and some worse. Good people at it make the good ones likelier.
  _bell() { const r = () => this.R(), z = (r() + r() + r() + r() + r() + r() - 3) / 0.707; return z * 0.5 + 0.1 * (this.c.sk("safe") + this.c.sk("hacker") + this.c.sk("inside")); }
  _roll() { this._over(this._bell()); }
  _over(s) { this.score = clamp(s, -1, 1); this.list = []; this.say("score", this.score); this.c.settle(this.score, this.mode); }
  get text() { return SAY[this.stage] || ["", ""]; }
  say(k, x) { this.events.push([k, x]); }
  // s: what is being emptied while you watch, or null. inp: { turn (rad), push (-1 to 1, the cutter), tap (a wire, or a bag), steer, go (pressed this frame) }
  update(dt, s, inp) {
    const J = this.c.job; if (!s || this.c.over || s.left <= 0) { if (this.stage) this._drop(); return; } if (this.pile !== s) { this.pile = s; this._open(); } if (!this.stage) return;
    if (this.stage === "grab") { const at = this._at(3, inp); if (at != null) { this.hit = at; this.hitT = 0.25; if (this.cheer !== s.left && J.load > 0) { this.cheer = s.left; J.load += 0.1; this.cheers = (this.cheers || 0) + 1; } this.say("got"); } if (this.hitT > 0) this.hitT -= dt; return; }      // (a little quicker for the first tap at each bag, and no more than that)
    J.held = true; if (this.stage === "pick") { if ((this.wait += dt) < 0.5) inp.go = false; const at = this._at(3, inp); if (at != null) this.choose(["play", "watch", "skip"][at]); return; }
    if (this.stage === "watch") { if ((this.wait += dt) >= WATCH) { this._roll(); this._open(); } return; }
    if (inp.turn || inp.push || inp.go || inp.tap != null || Math.abs(inp.steer || 0) > 0.3) this.mine = true; if (this.stage === "dial") this._dial(dt, inp); else if (this.stage === "cut") this._cut(dt, inp); else if (this.stage === "wires") this._snip(inp);
  }
  _open() {
    const k = this.stage = this.pile ? this.plan(this.pile) : ""; this.mine = false; this.wait = 0; this.sel = k === "pick" ? Math.max(0, ["play", "watch", "skip"].indexOf(this.like)) : 0; this.was = 0; this.key = false; this.c.job.held = !!k && k !== "grab"; const a = this.R() * 6.283;
    if (k === "wires") { const n = WIRES, l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } this.to = l; this.bell = Math.floor(this.R() * n); if (l[this.bell] === this.bell) { const o = (this.bell + 1) % n; [l[this.bell], l[o]] = [l[o], l[this.bell]]; } this.sag = l.map(() => this.R()); this.snipped = new Set(); }
    else if (k === "dial") { this.pins = 0; this.slips = 0; this.in = false; this.still = this.feel = this.spin = 0; this.spots = Array.from({ length: PINS }, (_, i) => wrap(a + i * 2.4)); this.at = wrap(a + 1.8); } else if (k === "cut") { this.k = this.x = this.v = 0; this.ok = true; this.all = this.good = 0; this.t = a * 8; } else if (k === "grab") { this.hit = -1; this.hitT = 0; this.cheer = -1; }
  }
  // which one: a tap on it, or the keys to it and then the handbrake
  _at(n, inp) { const s = Math.abs(inp.steer || 0) > 0.5 ? Math.sign(inp.steer) : 0; if (s && s !== this.was) { this.sel = (this.sel + s + n) % n; this.key = true; } this.was = s; return inp.tap != null ? inp.tap : inp.go ? this.sel : null; }
  _snip(inp) { const at = this._at(WIRES, inp); if (at == null) return; const w = this.to.indexOf(at); if (w < 0 || this.snipped.has(w)) return; this.snipped.add(w); if (w !== this.bell) this.say("wrong"); else this._done("snip", [0.9, 0, -0.8][this.snipped.size - 1] ?? -1); }
  // The dial: what you feel grows towards the spot, and held still on it, it drops.
  _dial(dt, inp) {
    const d = (inp.turn || 0) + (Math.abs(inp.steer || 0) > 0.08 ? inp.steer * 1.6 * dt : 0); this.at = wrap(this.at + d); this.spin += (Math.abs(d) / Math.max(dt, 1e-3) - this.spin) * Math.min(1, dt * 12); const e = Math.abs(wrap(this.at - this.spots[this.pins])); this.feel = clamp(1 - e / 1.3, 0, 1) ** 2; this.on = e < TOL; if (this.in && e > TOL * 1.6) { this.in = false; this.slips++; } else if (this.on) this.in = true;
    if (this.on && this.spin < 0.7) this.still += dt; else this.still = Math.max(0, this.still - dt); if (this.still <= HOLD) return; this.still = 0; this.in = false; if (++this.pins >= PINS) this._done("pin", [0.9, 0.5, 0, -0.5][this.slips] ?? -0.9); else this.say("pin");
  }
  // The cutter wanders a little; off the line it only waits.
  _cut(dt, inp) {
    const s = this.t += dt; this.v += (Math.sin(s * 1.5) + 0.5 * Math.sin(s * 2.9 + 1)) * 1.1 * dt + clamp((inp.push || 0) + (inp.steer || 0), -1, 1) * 5 * dt; this.v *= Math.exp(-dt * 2.4); this.x = clamp(this.x + this.v * dt, -1, 1); if (Math.abs(this.x) >= 1) this.v = 0; this.ok = Math.abs(this.x) < BAND; this.all += dt; if (this.ok) this.good += dt; if (this.ok && (this.k += dt / CUT) >= 1) this._done("pin", clamp((this.good / this.all - 0.78) / 0.2, -1, 1));
  }
  _done(k, mark) { this.say(k); this.say("done", this.stage); this.marks.push(mark); this.list.shift(); if (!this.list.length) this._over(this.marks.reduce((a, b) => a + b, 0) / this.marks.length); this._open(); }
  _drop() { this.stage = ""; this.pile = null; this.c.job.held = false; }
  // "Leave it to the crew": what is left of it goes the way their work goes
  leave() { if (this.mode !== "play") return; while (this.list.length) { this.marks.push(clamp(this._bell(), -1, 1)); this.list.shift(); } if (!this.c.form) this._over(this.marks.reduce((a, b) => a + b, 0) / Math.max(1, this.marks.length)); this.mode = "watch"; this._open(); }
  // somebody else does it (a friend, js/heist-net.js)
  hand(on) { this.auto = !on; this._drop(); }
}
export const CUTTER = BAND, STILL = HOLD;
