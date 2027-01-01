// The drivers you race against: eleven people with names, colours and habits (the owner, 2026-12-31: "rivals with personality:
// named drivers who block, dive in late or crack under pressure, and who remember if you wrecked them"). All invented.
// What they are is here, and how it shows on the road: a Temper sits beside a computer's RaceDriver (js/race-driver.js) and
// leans on it. It never makes a driver quicker than its level: it picks where on the road the rig goes, and now and then asks
// more of the brakes than there is.
//  - block: covers the side a quicker rig behind is coming up on, one move at a time and never into a rig that is already
//    alongside. Off the road it does not wave you by.
//  - dive: goes for the inside of a bend with the brakes left late, and sometimes runs out of road.
//  - nerve: how long it stands a rig filling its mirrors before it makes a mistake.
//  - grudge: how fast it takes offence when you hit it, and how long it holds on. One that is angry always covers, goes for every
//    gap on you, and leans on your doors where there is road to do it on. What is left of it is kept for the next race.
//  - pace: a few percent either way, so a full grid is not a train.
// What the level does is LV: a beginner seldom does any of this on purpose and cracks soon; an expert does it well.

const HEX = (id, no, name, color, pace, block, dive, nerve, grudge, about, hurt, back, still) => ({ id, no, name, color, pace, block, dive, nerve, grudge, about, hurt, back, still });
export const DRIVERS = [
  HEX("brick", 4, "Brick Halloran", "#e8502e", 0, 0.95, 0.2, 0.7, 0.5, "Blocks. Every mirror is a door to shut.", "That door was shut for a reason.", "Coming through the way you did.", "Brick left a gap once. You were not in it."),
  HEX("vega", 27, "Vega Lindqvist", "#36c5f0", 1, 0.2, 0.95, 0.6, 0.3, "Brakes last and sorts it out later.", "Cute. I brake later than that.", "Inside. Again.", "Vega has been practising on your corner."),
  HEX("pepper", 88, "Pepper Okafor", "#ffd23f", 1, 0.3, 0.4, 0.1, 0.2, "Flying, until someone fills the mirrors.", "Hey! Hey! Watch it!", "Sorry! Not sorry!", "Pepper keeps looking over at you."),
  HEX("doc", 1, "Doc Marchetti", "#f4f1ea", 1, 0.1, 0.25, 1, 0.1, "Clean, calm and very hard to rattle.", "I will put that down to nerves.", "You were told.", "Doc gives you a short nod. It is not friendly."),
  HEX("juno", 13, "Juno Castellane", "#b06cff", 0, 0.45, 0.5, 0.6, 1, "Never forgets a dent.", "That's going in the book.", "Page one of the book.", "Juno has your number written on the dash."),
  HEX("tex", 66, "Tex Abernathy", "#c98a3a", -1, 0.8, 0.1, 0.9, 0.7, "Slow hands, wide rig, long memory.", "Son, that was a mistake.", "Here's your change.", "Tex tips a hat at you and does not smile."),
  HEX("sable", 9, "Sable Moreau", "#5b6b7d", 1, 0.5, 0.8, 0.8, 0.6, "Quiet. Then alongside.", "Noted.", "Now we are even.", "Sable has not looked at you once. That is the tell."),
  HEX("otto", 52, "Otto Krill", "#57c26b", -1, 0.85, 0.15, 0.2, 0.4, "Blocks hard, then loses the nerve to finish it.", "You could have gone round!", "I am not moving for you!", "Otto is already gripping the wheel too hard."),
  HEX("wren", 31, "Wren Kobayashi", "#ff8fb1", 0, 0.15, 0.6, 0.75, 0.25, "Waits for one good chance and takes it.", "I saw that. Everyone saw that.", "My turn.", "Wren smiles at you, which is worse."),
  HEX("rook", 99, "Rook Delacroix", "#9be564", 0, 0.3, 1, 0.15, 0.5, "First season. Every gap looks big enough.", "Is that allowed? Can I do that?", "So it IS allowed!", "Rook has been telling everyone about your last race."),
  HEX("nan", 70, "Nan Whitlock", "#d94f8a", -1, 0.6, 0.35, 1, 0.85, "Forty years of racing and not one apology.", "I've buried better rigs than that one.", "Mind your manners, dear.", "Nan brought a photo of your bumper.")
];
export const DRIVER = Object.fromEntries(DRIVERS.map(d => [d.id, d]));

// How much of its character a driver brings at each level, and how long its nerve lasts against the same nerve on Medium.
const LV = { easy: { will: 0.35, nerve: 0.7 }, medium: { will: 0.7, nerve: 1 }, hard: { will: 1, nerve: 1.7 } };
const LOOK = 0.1, MIRROR = 20, HOLD = 2.6, LATE = 1.2, SLIP = 1.3, LEAN = 1.1, LEAN_TOP = 38;      // s between looks round; m behind that count as pressure; s one block lasts; share of the brakes a dive counts on, and a mistake; s it leans on you, and m/s above which it does not
const PACE = 0.03;
// The level as this driver drives it.
export function asDriven(L, who) { if (!who || !who.pace) return L; const k = 1 + PACE * who.pace; return Object.assign({}, L, { pace: Math.min(1, L.pace * k), grip: L.grip * k, top: L.top * k }); }

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// A grudge fades by half in a race you leave it alone for. Under this it is forgotten.
export const COOL = 0.5, FORGET = 0.12;

export class Temper {
  // told(what): "crack", "dive", "block", "payback", as they happen
  constructor(who, level, seed = 1, grudge = 0, told = null) {
    this.who = who; this.K = LV[level] || LV.medium; this.level = level; this.told = told; this.x = (seed * 7919 + who.no * 104729) % 2147483647 || 1;
    this.anger = grudge; this.press = 0; this.t = 0; this.lookT = this.roll() * LOOK; this.hold = null; this.holdT = 0; this.nextBlock = 0; this.nextDive = 4; this.nextLean = 6; this.nextCrack = 8;
    this.late = 1; this.brave = 1; this.lateT = 0; this.liftT = 0; this.leanOn = null; this.chase = null; this.refuse = new Map(); this.p = {}; this.a = {}; this.b = {};
  }
  roll() { this.x = (this.x * 48271) % 2147483647; return this.x / 2147483647; }
  say(what) { if (this.told) this.told(what); }
  // You hit it (hard: m/s). wrecked: and that put it off the road, or over.
  hit(hard, wrecked = false) { this.anger = clamp(this.anger + (wrecked ? 0.55 + 0.45 * this.who.grudge : hard * 0.03 * (0.3 + this.who.grudge)), 0, 1); }
  get angry() { return this.anger > 0.35; }
  // Off the road: does it move over for the rig on its tail? q.me marks a person. Made up once for each time somebody comes up.
  waves(q, t) {
    if (!q.me) return true; if (this.angry) return false;
    let r = this.refuse.get(q.veh); if (!r || t > r.until) this.refuse.set(q.veh, r = { no: this.roll() < this.who.block * this.K.will, until: t + 30 }); return !r.no;
  }
  // Set back on the road, or on a new one: whatever it was up to is off.
  clear() { this.hold = this.leanOn = this.chase = null; this.late = this.brave = 1; this.lateT = this.liftT = 0; this.press *= 0.5; }

  // Before the driver looks at the traffic.
  step(dt, D, s, lat, sp) {
    this.t += dt; if (this.lateT > 0 && (this.lateT -= dt) <= 0) this.late = this.brave = 1; if (this.liftT > 0) this.liftT -= dt;
    if (this.hold != null && this.t > this.holdT) this.hold = this.leanOn = null;
    if ((this.lookT -= dt) > 0) return; this.lookT += LOOK; const list = D.others ? D.others() : null; if (!list) return;
    const w = D.w, me = D.v, o = this.p, paved = D.paved; let hot = null, ahead = null, beside = null;
    for (const q of list) {
      if (q.veh === me || !q.veh || q.done || q.car) continue; const ds = w.apart ? w.apart(q.s - s) : q.s - s; if (ds < -MIRROR || ds > 34) continue;
      const u = q.veh, len = (u.L + me.L) / 2, e = { q, ds, v: u.fwdSpeed, len }; w.pathAt(q.s, o); e.lat = (u.p[0] - o.x) * -o.hz + (u.p[2] - o.z) * o.hx; e.need = u.halfTrack + me.halfTrack + 0.45;
      if (Math.abs(ds) < len + 0.3) { if (!beside || q.me) beside = e; } else if (ds < 0) { if (e.v > sp - 2 && (!hot || ds > hot.ds)) hot = e; } else if (!ahead || ds < ahead.ds) ahead = e;
    }
    // somebody in the mirrors, or at the door
    const near = hot || beside; if (near && sp > 2) this.press += LOOK * (hot ? 1 + hot.ds / (MIRROR * 1.6) : 0.7) * (near.q.me ? 1.3 : 0.6); else this.press = Math.max(0, this.press - LOOK * 0.7);
    if (this.press > (4 + 16 * this.who.nerve) * this.K.nerve && this.t > this.nextCrack) return this._crack(D, s, lat, hot);
    if (!paved || D.room) return;      // the rest needs a road with room on it
    const lim = this._lim(D, lat); if (beside) { if (this.hold != null && this.leanOn !== beside.q && (this.hold - lat) * (beside.lat - lat) > 0) this.hold = null; }      // never across a rig that is there
    // owed one: it leans on your doors for a moment
    if (beside && beside.q.me && this.angry && this.t > this.nextLean && sp > 5 && sp < LEAN_TOP && Math.abs(beside.v - sp) < 6 && Math.abs(beside.lat - lat) < beside.need + 1.6 && Math.abs(this._turn(w, s, 30)) < 0.012) {
      this.leanOn = beside.q; this.hold = clamp(beside.lat - Math.sign(beside.lat - lat) * (beside.need - 0.75), -lim, lim); this.holdT = this.t + LEAN; this.nextLean = this.t + 9; this.anger *= 0.8; return this.say("payback");
    }
    if (this.hold != null) return;
    // the inside of the next bend, late on the brakes
    if (ahead && !beside && ahead.ds < 12 + sp * 0.5 && ahead.ds > 3 && sp > 9 && sp > ahead.v - 1.5 && this.t > this.nextDive) {
      const turn = this._turn(w, s + 14, 34 + sp * 1.2); if (Math.abs(turn) > 0.011) {
        const mad = ahead.q.me && this.angry; this.nextDive = this.t + 5; if (this.roll() < (mad ? 0.9 : this.who.dive * 0.8) * this.K.will) {
          const to = ahead.lat + Math.sign(turn) * (ahead.need + 0.25); if (Math.abs(to) <= lim) { this.hold = to; this.holdT = this.t + 3; this.late = 1 + (LATE - 1) * (0.5 + this.roll() * 0.8); this.brave = 1.05; this.lateT = 3; this.nextDive = this.t + 11; return this.say("dive"); }
        }
      }
    }
    // the side the rig behind is coming up on
    if (hot && !beside && hot.ds > -16 && hot.v > sp - 0.8 && sp > 6 && Math.abs(hot.lat - lat) > 0.5 && this.t > this.nextBlock && !(ahead && ahead.ds < 11)) {
      const mad = hot.q.me && this.angry, will = (mad ? 0.95 : this.who.block) * this.K.will; this.nextBlock = this.t + 1.2;
      if (this.roll() < will) { this.hold = clamp(hot.lat, -lim, lim); this.holdT = this.t + HOLD; this.nextBlock = this.t + HOLD + 1 + 5 * (1 - will); this.say("block"); }
    }
  }
  _lim(D) { const w = D.w; return w.halfAt ? Math.max(0.5, w.halfAt(Math.min(w.px.length - 1, D.i)) - D.v.halfTrack - 0.7) : 2; }
  // The sharpest turn in a stretch of road, + to the right, 1/m.
  _turn(w, from, len) { const a = this.a, b = this.b; let t = 0; for (let k = 0; k < len; k += 10) { w.pathAt(from + k, a); w.pathAt(from + k + 10, b); const c = (a.hx * b.hz - a.hz * b.hx) / 10; if (Math.abs(c) > Math.abs(t)) t = c; } return t; }
  // Too long with somebody on its tail. On a road it misses its braking and runs wide; on a trail it moves over and lifts.
  _crack(D, s, lat, hot) {
    this.press = 0; this.nextCrack = this.t + 16 + 20 * this.who.nerve; this.leanOn = null;
    if (D.paved && !D.room) { const turn = this._turn(D.w, s + 10, 60), lim = this._lim(D); this.hold = clamp(-Math.sign(turn || lat || 1) * lim, -lim, lim); this.holdT = this.t + 3; this.late = SLIP; this.lateT = 2; this.liftT = 1.1; }
    else { this.liftT = 1.6; if (!D.paved) D.stepAside(hot && hot.lat < lat ? 1 : -1, 5); }
    this.say("crack");
  }
  // After the driver has chosen its lane. Off the line it is on only as far as there is road.
  lane(pass) { return this.hold != null ? this.hold : pass; }
  gas(drive) { return this.liftT > 0 ? Math.min(drive, 0.2) : drive; }
}

// ---------------------------------------------------------------- what they remember (kept with the save)
// mem: { [driver]: { g: grudge 0..1, w: times you wrecked it, b: times you beat it, l: times it beat you } }
export function remembers(mem, id) { const m = mem && mem[id]; return m && typeof m === "object" ? { g: clamp(+m.g || 0, 0, 1), w: m.w | 0, b: m.b | 0, l: m.l | 0 } : { g: 0, w: 0, b: 0, l: 0 }; }
// After a race. cars: [{ who, anger, wrecked, ahead }], ahead: it finished in front of you.
export function remember(mem, cars, counts = true) {
  for (const c of cars) { if (!DRIVER[c.who]) continue; const m = remembers(mem, c.who), keep = c.anger > m.g ? c.anger : c.wrecked ? Math.max(m.g, c.anger) : Math.min(c.anger, m.g * COOL); m.g = keep < FORGET ? 0 : Math.round(keep * 100) / 100; m.w += c.wrecked; if (counts) c.ahead ? m.l++ : m.b++; mem[c.who] = m; }
  return mem;
}
// One line about you and this driver, or "".
export function history(mem, id) {
  const m = remembers(mem, id), out = []; if (m.g > 0.35) out.push("Holding a grudge"); else if (m.g) out.push("Still a bit sore");
  if (m.w) out.push("you have wrecked this one " + (m.w === 1 ? "once" : m.w === 2 ? "twice" : m.w + " times")); if (m.b + m.l) out.push("you lead " + m.b + " to " + m.l); const t = out.join(", "); return t && (t[0].toUpperCase() + t.slice(1) + ".").replace(/you lead (\d+) to (\d+)/, (x, b, l) => +b > +l ? x : +b === +l ? "level at " + b + " each" : "you trail " + b + " to " + l);
}
