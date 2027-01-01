// A hand in the inside job (owner, 2027-01-01: "crack the safe by feel, cut the right wire, grab bags", "I'm fine with all that", and then how it
// should feel: "shouldn't be crazy hard or like have crazy results ... The primary thing that should determine success versus failure is, I guess,
// your greed ... And then also your driving skills. The actual heist part should just kind of be like a fun detail ... still not like tedious or annoying").
// So: one small thing a stop, a few seconds long. No clock, nothing to lose, the same on every level. Touch it and the crew waits for you; leave it
// and they do it as they always have. It changes nothing in the chase. The rules only are here: js/heist-hands-ui.js draws them.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const WAIT = 5, WIRES = 4;      // s until the crew does it without you · how many wires hang there
const TOL = 0.2, HOLD = 0.35, BAND = 0.5, CUT = 4, PINS = 2;      // the dial: how close, rad, and how long, s · the cutter: how wide the line is, how long it takes, s
const SAY = { wires: ["Cut the wire to the bell", "Follow it down from the bell"], dial: ["Crack the safe by feel", "Turn it. Where it glows, hold still"], cut: ["Cut the glass", "Keep the cutter on the line"], grab: ["Lend a hand", "Tap the bags to throw them in"] };

export class Hands {
  constructor(c, seed) { this.c = c; let s = (seed || c.seed || 1) >>> 0; this.R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; this.pile = null; this.stage = ""; this.mine = false; this.events = []; this.seen = new Set(); this.auto = false; }
  // what there is to do at s
  plan(s) {
    const c = this.c, J = c.job, k = J.piles.indexOf(s); if (k < 0) return ""; if (J.id === "truck") return "grab"; if (J.id === "bank") return this.seen.has(s) || c.on ? "grab" : c.seed % 2 ? "dial" : "wires"; return J.id === "museum" && !this.seen.has(s) ? ["wires", "dial", "cut"][k % 3] : "";
  }
  get text() { return SAY[this.stage] || ["", ""]; }
  say(k, x) { this.events.push([k, x]); }
  // s: what is being emptied while you watch, or null. inp: { turn (rad), push (-1 to 1, the cutter), tap (a wire, or a bag), steer, go (pressed this frame) }
  update(dt, s, inp) {
    const J = this.c.job; if (!s || this.c.over || s.left <= 0) { if (this.stage) this._drop(); return; } if (this.pile !== s) { this.pile = s; this._open(); } if (!this.stage) return;
    if (this.stage === "grab") { const at = this._at(3, inp); if (at != null) { this.hit = at; this.hitT = 0.25; if (this.cheer !== s.left && J.load > 0) { this.cheer = s.left; J.load += 0.1; this.cheers = (this.cheers || 0) + 1; } this.say("got"); } if (this.hitT > 0) this.hitT -= dt; return; }      // (a little quicker for the first tap at each bag, and no more than that)
    if (!this.mine) { if (inp.turn || inp.push || inp.go || inp.tap != null || Math.abs(inp.steer || 0) > 0.3) this.mine = true; else if ((this.wait -= dt) <= 0) { this._next(); return; } }
    J.held = true; if (this.stage === "dial") this._dial(dt, inp); else if (this.stage === "cut") this._cut(dt, inp); else this._snip(inp);
  }
  _open() {
    const k = this.stage = this.auto ? "" : this.plan(this.pile); this.mine = false; this.wait = WAIT; this.sel = 0; this.was = 0; this.c.job.held = !!k && k !== "grab"; const a = this.R() * 6.283;
    if (k === "wires") { const n = WIRES, l = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } this.to = l; this.bell = Math.floor(this.R() * n); if (l[this.bell] === this.bell) { const o = (this.bell + 1) % n; [l[this.bell], l[o]] = [l[o], l[this.bell]]; } this.sag = l.map(() => this.R()); this.snipped = new Set(); }
    else if (k === "dial") { this.pins = 0; this.still = this.feel = this.spin = 0; this.spots = Array.from({ length: PINS }, (_, i) => wrap(a + i * 2.4)); this.at = wrap(a + 1.8); } else if (k === "cut") { this.k = this.x = this.v = 0; this.ok = true; this.t = a * 8; } else if (k === "grab") { this.hit = -1; this.hitT = 0; this.cheer = -1; }
  }
  // which one: a tap on it, or the keys to it and then the handbrake
  _at(n, inp) { const s = Math.abs(inp.steer || 0) > 0.5 ? Math.sign(inp.steer) : 0; if (s && s !== this.was) { this.sel = (this.sel + s + n) % n; this.key = true; } this.was = s; return inp.tap != null ? inp.tap : inp.go ? this.sel : null; }
  _snip(inp) { const at = this._at(WIRES, inp); if (at == null) return; const w = this.to.indexOf(at); if (w < 0 || this.snipped.has(w)) return; this.snipped.add(w); if (w !== this.bell) this.say("wrong"); else this._done("snip"); }
  // The dial: what you feel grows towards the spot, and held still on it, it drops.
  _dial(dt, inp) {
    const d = (inp.turn || 0) + (Math.abs(inp.steer || 0) > 0.08 ? inp.steer * 1.6 * dt : 0); this.at = wrap(this.at + d); this.spin += (Math.abs(d) / Math.max(dt, 1e-3) - this.spin) * Math.min(1, dt * 12); const e = Math.abs(wrap(this.at - this.spots[this.pins])); this.feel = clamp(1 - e / 1.3, 0, 1) ** 2; this.on = e < TOL;
    if (this.on && this.spin < 0.7) this.still += dt; else this.still = Math.max(0, this.still - dt); if (this.still <= HOLD) return; this.still = 0; if (++this.pins >= PINS) this._done("pin"); else this.say("pin");
  }
  // The cutter wanders a little; off the line it only waits.
  _cut(dt, inp) {
    const s = this.t += dt; this.v += (Math.sin(s * 1.5) + 0.5 * Math.sin(s * 2.9 + 1)) * 1.1 * dt + clamp((inp.push || 0) + (inp.steer || 0), -1, 1) * 5 * dt; this.v *= Math.exp(-dt * 2.4); this.x = clamp(this.x + this.v * dt, -1, 1); if (Math.abs(this.x) >= 1) this.v = 0; this.ok = Math.abs(this.x) < BAND; if (this.ok && (this.k += dt / CUT) >= 1) this._done("pin");
  }
  _done(k) { this.say(k); this.say("done", this.stage); this._next(); }
  // theirs again; what is left here is carrying
  _next() { this.seen.add(this.pile); this._open(); }
  _drop() { this.stage = ""; this.pile = null; this.c.job.held = false; }
  // "Leave it to the crew", and back again
  hand(on) { this.auto = !on; this._drop(); }
}
export const CUTTER = BAND, STILL = HOLD;
