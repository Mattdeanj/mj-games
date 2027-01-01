// Hunted (the owner, 2027-01-01: "Haunted sounds like a lot of fun", "I want to be able to be in any rig I want, not just a truck", and of the
// place, "Amazon Mudroad is probably the best for that"): the rules of it, and how the wild T-Rex hunts. No drawing and no sound (js/hunted.js),
// so tests/hunted.mjs can play whole hunts in Node. The ground is js/hunted-ground.js; the animal is the one you can drive (js/beasts.js).
//
// You start down the road at night and have to get to the ferry, 2.7 miles on, call it over, and be aboard when it leaves.
//  - It HEARS you: the faster you go and the harder you are on the gas, the farther. Water running round you drowns most of it.
//  - It SEES you: far off by your lights, much less with them out, hardly at all parked in a nook with them out. Leaves are in its way as in yours.
//  - It can be LOST: out of its sight and its hearing for long enough, it goes to where it last knew you were and noses about.
//  - It takes the short way through the trees and turns up ahead of you, so a fast rig does not simply drive away from it. It is never put down
//    where you could see it happen.
//  - Between the trees it cannot run flat out, and a long run tires it. A bite does not end it: you have some number in you, and after one it
//    stands over you and roars, which is your chance. Weapons drive it off for a while. Nothing kills it.
import { Vehicle } from "./physics.js";
import { touch } from "./contact.js";
import { hidden } from "./slicks.js";
import { RIG } from "./rigs.js";
import { blow, struck } from "./beasts.js";
import { START, END, rnd } from "./hunted-ground.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// bite: what one costs a middling rig (of 100) · run: how fast it runs, m/s · see: how far your lights give you away, m · lose: how long out of its senses before it has lost you, s · look: how long it noses about, s
// again: how long it keeps its distance between two goes at you, s · rest: how long it stands over you after a bite, s · keeps: how often it goes straight on after one, and off: how long it leaves you alone when it does not, s · wind: how long it can run flat out, s · nose: how near it has to come to find a hidden rig, m
export const HUNT_LEVELS = {
  easy: { name: "Easy", sub: "It loses you quickly", bite: 14, run: 7.6, see: 105, lose: 2.6, look: 11, again: 50, rest: 4.2, keeps: 0, off: 16, wind: 15, nose: 4.5, hear: 0.7, ahead: 1.35 },
  medium: { name: "Medium", sub: "A fair fright", bite: 22, run: 9, see: 135, lose: 3.5, look: 14, again: 42, rest: 3.5, keeps: 0.1, off: 14, wind: 22, nose: 6, hear: 0.9, ahead: 1 },
  hard: { name: "Hard", sub: "It does not give up", bite: 34, run: 11, see: 175, lose: 5.5, look: 21, again: 26, rest: 2.6, keeps: 0.45, off: 9, wind: 34, nose: 7.5, hear: 1.1, ahead: 0.8 }
};
const VILLAGE = 1455;      // where its houses begin, m along the road
export const QUAY = 58;      // m from the water at which the ferry is called over

export class Hunting {
  // me: () => the vehicle hunted · lit: () => are its lights on · off: () => is its engine off · say: (what, more) tells js/hunted.js · watch: (x, z) => could the driver see something put down there
  constructor({ world, ground, level = "medium", seed = 1, me, lit = () => true, gas = () => 0, say = () => {}, watch = () => false, wild = true }) {
    this.w = world; this.ground = ground; this.L = HUNT_LEVELS[level] || HUNT_LEVELS.medium; this.level = level; this.me = me; this.lit = lit; this.gas = gas; this.tell = say; this.watch = watch; this.R = rnd(seed * 31 + 7); this.wild = wild;
    this.state = "run"; this.t = 0; this.health = 100; this.bites = 0; this.closest = 999; this.lost = 0; this.hidT = 0; this.endT = 0; this.boat = "far"; this.s = START; this.best = START;
    this.mode = "wait"; this.modeT = 0; this.known = { x: 0, z: 0, vx: 0, vz: 0, t: -99 }; this.sees = false; this.hears = false; this.gone = 99; this.press = 0; this.tired = 0; this.ran = 0; this.goal = null; this.rest = 0; this.moved = 30; this.scare = 0; this.spared = 0; this.look = 0; this.stuck = 0; this.round = 0; this.gentle = false;      // (gentle: it bites and roars and does no harm, for Kid controls)
    if (wild) { const v = this.veh = new Vehicle(RIG["t-rex"], new Set(), world, {}); v.wild = true; v.tool.near = () => [this.me()].filter(Boolean); }
  }
  get over() { return this.state !== "run"; }
  get hunting() { return this.mode === "hunt"; }
  get dist() { const a = this.me(), b = this.veh; return b ? Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) : 999; }

  // Both stand where they begin: you on the road, the animal somewhere behind you in the trees
  place() {
    const v = this.me(), [x, z, hx, hz] = this.ground.at(START, 0); this.s = this.best = START; const c = this.w.cross; if (c && c.ferry) { c.far = true; c.meet(c.ferry.a[0], c.ferry.a[1]); }
    v.place(x, z, Math.atan2(-hx, hz)); v.events.length = 0; if (this.veh) { const side = this.R() < 0.5 ? 1 : -1; this._set(START + 95, side * 88); }
  }
  _set(s, l) { const v = this.veh, [x, z] = this.ground.at(clamp(s, END + 12, START + 160), l), p = this.me().p; v.place(x, z, Math.atan2(p[0] - x, -(p[2] - z))); v.tool.reset(); v.events.length = 0; this.stuck = 0; this.goal = null; this.moved = 0; }
  _go(mode) { if (mode === this.mode) return; const was = this.mode; this.mode = mode; this.modeT = 0; this.goal = null; this.tell(mode, was); }

  // ---------------------------------------------------------------- what it makes out of you, a few times a second
  _sense(dt) {
    const v = this.me(), b = this.veh, L = this.L, x = v.p[0], z = v.p[2], dx = x - b.p[0], dz = z - b.p[2], d = Math.hypot(dx, dz) || 1, sp = Math.hypot(v.v[0], v.v[2]), lit = this.lit(), still = sp < 0.7, nook = still && !lit ? this.ground.nookAt(x, z) : null, gas = this.gas();
    const thick = still && !lit && this.ground.cover(x + 2, z) + this.ground.cover(x - 2, z) + this.ground.cover(x, z + 2) + this.ground.cover(x, z - 2) > 2.6;
    this.hidT = nook || thick ? this.hidT + dt : 0; const hid = this.hidden = (!!nook || thick) && this.hidT > 0.8 && this.hidT < 80 && !(this.hunting && d < 16);      // (it watched you go in; and it smells you out in the end)
    const far = lit ? L.see : hid ? L.nose : still ? 24 : 46, m = b.m, l = Math.hypot(m[6], m[8]) || 1, front = (dx * -m[6] + dz * -m[8]) / (l * d), R = far * (front > -0.1 ? 1 : 0.35);
    let see = false; if (d < R) { const q = d < 8 ? 1 : this.ground.sight(b.p[0], b.p[1] + 2.4, b.p[2], x, v.p[1] + 0.9, z); see = q > 0.14 + 0.3 * d / R && !(d > 5 && hidden(this.w, b.p[0], b.p[2], x, z, b)); } if (d < 8 && !hid) see = true;
    const wet = this.wet = this.ground.inCreek(x, z), ev = v.rig.ev || v.ev, loud = hid || still && gas < 0.05 ? 5 : (12 + 3.1 * sp + 42 * gas) * (wet ? 0.4 : 1) * (ev ? 0.6 : 1) * L.hear; this.loud = loud; const hear = d < loud;
    this.sees = see; this.hears = hear; if (see) { Object.assign(this.known, { x, z, vx: v.v[0], vz: v.v[2], t: this.t }); this.gone = 0; } else if (hear) { const e = d * 0.13; if (this.t - this.known.t > 0.9) Object.assign(this.known, { x: x + (this.R() - 0.5) * 2 * e, z: z + (this.R() - 0.5) * 2 * e, vx: v.v[0] * 0.6, vz: v.v[2] * 0.6, t: this.t }); this.gone = Math.max(0, this.gone - dt * 0.4); if (d > loud * 0.65) this.gone += dt * 0.8; } else this.gone += dt;
  }

  // ---------------------------------------------------------------- where it goes, and how fast
  _think(dt) {
    const v = this.me(), b = this.veh, L = this.L, G = this.ground, d = this.dist, K = this.known; this.modeT += dt; this.moved += dt; this.spared = Math.max(0, this.spared - dt); const sp = Math.hypot(v.v[0], v.v[2]), [s, l] = G.of(v.p[0], v.p[2]), [bs, bl] = G.of(b.p[0], b.p[2]); this.s = s; if (s < this.best) this.best = s;
    let want = 0, x = b.p[0], z = b.p[2]; this.aimAt = null;
    if (this.rest > 0) { this.rest -= dt; if (this.rest <= 0 && this.mode === "stand") { this.gone = this.ran = 0; if (this.R() < L.keeps) this._go("hunt"); else { this._go("prowl"); this.press = 0; this.spared = L.off; } } return { want: 0, x: v.p[0], z: v.p[2] }; }
    if (this.mode === "wait") { if (this.modeT > 9) { this._go("prowl"); this.press = 0.35; } return { want: 0, x: v.p[0], z: v.p[2] }; }
    if (this.scare >= 1) { this.scare = 0; this._go("flee"); }
    if (this.mode === "flee") {      // hurt: off into the trees, and it stays away for a time
      if (!this.goal) this.goal = G.at(bs + (bs > s ? 90 : -90), (bl > 0 ? 1 : -1) * 185); x = this.goal[0]; z = this.goal[1]; want = L.run * 1.1; if (this.modeT > 24 || Math.hypot(x - b.p[0], z - b.p[2]) < 12 && this.modeT > 14) { this._go("prowl"); this.press = 0; } return { want, x, z };
    }
    if (this.mode !== "hunt" && (this.sees && (d < 75 || this.press > 0.5) || this.hears && d < 26 && !this.hidden) && this.spared <= 0) { const first = this.mode !== "search" || d > 22; this._go("hunt"); this.ran = 0; if (first && d > 14) { this.rest = 1.5; this._roar(); return { want: 0, x: v.p[0], z: v.p[2] }; } }
    if (this.mode === "hunt") {
      if (this.gone > L.lose) { this.lost++; this._go("search"); this.round = 0; } else {
        // for where you will be, or where it last had you; flat out as long as its wind lasts
        const old = this.t - K.t, lead = clamp(d / 14, 0, 1.3); x = K.x + K.vx * (lead + Math.min(old, 2)); z = K.z + K.vz * (lead + Math.min(old, 2)); if (d < 9 || sp < 1.5) { x = K.x; z = K.z; } this.aimAt = v; this.ran += dt * (d < 60 ? 1 : 0.4); want = L.run; if (this.ran > L.wind) { want *= 0.68; if (this.ran > L.wind + 7) this.ran = 0; }
        if (d > 150 && bs > s + 40 && this.modeT > 6) { this._go("prowl"); this.press = 0.55; } return { want, x, z };
      }
    }
    if (this.mode === "search") {      // to where it last had you, then round the places near there
      if (!this.goal) { const P = this.round === 0 ? [K.x + K.vx * 1.6, K.z + K.vz * 1.6] : this._next(K); this.goal = P; this.sniff = 0; } x = this.goal[0]; z = this.goal[1]; want = this.round ? 3.4 : 6.5; if (Math.hypot(x - b.p[0], z - b.p[2]) < 6 || this.stuck > 2) { want = 0; this.sniff += dt; if (this.sniff > 1.7) { this.round++; this.goal = null; } }
      if (this.modeT > L.look) { this._go("prowl"); this.press = 0; this.spared = 3; } return { want, x, z };
    }
    // prowling: it keeps level with you out in the trees, and comes in a little more as the time since its last go at you runs out
    this.press = Math.min(1, this.press + dt / (L.again * (sp < 2 && this.hidden ? 1.6 : 1))); const p = this.press;
    if (d > 125 * L.ahead + 25 && this.moved > 14 && s > END + 60) this._ahead(s, sp, l);
    if (p < 0.75) { const side = bl > l ? 1 : -1, off = 78 - 44 * p; if (!this.goal || (this.look -= dt) < 0) { this.look = 1.6; this.goal = G.at(Math.max(END + 30, s - 22 - sp * 2.2), clamp(l + side * off, -195, 195)); } x = this.goal[0]; z = this.goal[1]; want = Math.hypot(x - b.p[0], z - b.p[2]) < 9 ? 0 : clamp(2.6 + sp * 0.8, 3, L.run * 0.85); }
    else {      // and out on the road ahead, across your way. Lying low with your lights out, it goes by, close
      if (this.hidden) { if (!this.goal || (this.look -= dt) < 0) { this.look = 5; const a = this.R() * 6.283, r = 11 + this.R() * 13; this.goal = [v.p[0] + Math.cos(a) * r, v.p[2] + Math.sin(a) * r]; if (++this.round > 4) { this.press = 0; this.round = 0; } } x = this.goal[0]; z = this.goal[1]; want = 3; }
      else { const ahead = bs < s - 4, q = G.at(Math.max(END + 14, s - (ahead ? Math.min(s - bs, 24 + sp * 1.6) : 10)), l); x = q[0]; z = q[1]; want = L.run * 0.9; }
    }
    return { want, x, z };
  }
  // the places it noses into: nooks near where it last had you, and the trees round about
  _next(K) { const N = this.ground.nooks.filter(n => Math.hypot(n.x - K.x, n.z - K.z) < 70).sort((a, b) => Math.hypot(a.x - K.x, a.z - K.z) - Math.hypot(b.x - K.x, b.z - K.z)), n = N[this.round - 1], a = this.R() * 6.283, r = 10 + this.R() * 16; if (n && this.R() < 0.65) { const q = this.R() * 6.283; return [n.x + Math.cos(q) * 8.5, n.z + Math.sin(q) * 8.5]; } return [K.x + Math.cos(a) * r, K.z + Math.sin(a) * r]; }
  // The short way through the trees: put down ahead of you, out of sight.
  _ahead(s, sp, l) { for (let k = 0; k < 6; k++) { const to = s - (88 + sp * 6.5 + this.R() * 50) * this.L.ahead, side = this.R() < 0.5 ? 1 : -1, q = side * (58 + this.R() * 40); if (to < END + 25) { this.moved = 8; return false; } const [x, z] = this.ground.at(to, q), p = this.me().p; if (this.ground.cover(x, z) < 0.6 || this.ground.sight(x, this.w.coarse(x, z) + 3, z, p[0], p[1] + 1.5, p[2]) > 0.04 || this.watch(x, z)) continue; this._set(to, q); this.press = Math.max(this.press, 0.62); this.tell("ahead"); return true; } return false; }
  _roar() { const T = this.veh.tool; T.go("roar"); }

  // ---------------------------------------------------------------- once a step of the physics
  step(dt) {
    const v = this.me(), b = this.veh; if (!b) return; if (this.over) { this._walk(dt, { want: 0, x: v.p[0], z: v.p[2] }); this._events(); return; }
    if ((this._e = (this._e || 0) - dt) <= 0) { this._e += 0.12; this._sense(0.12); } this._walk(dt, this._think(dt)); this._events(); const h = touch(v, b); if (h > 2) { v._hit && v._hit((h - 1.5) * 1.6, "rig"); this.tell("shoved", h); }
  }
  _walk(dt, { want, x, z }) {
    const b = this.veh, T = b.tool, v = this.me(), d = this.dist, m = b.m; let dx = x - b.p[0], dz = z - b.p[2], r = Math.hypot(dx, dz) || 1; dx /= r; dz /= r; const sp = Math.hypot(b.v[0], b.v[2]);
    // among the houses it keeps to the street
    if (want > 0) { const [bs, bl] = this.ground.of(b.p[0], b.p[2]), [ts, tl] = this.ground.of(x, z); if ((bs < VILLAGE && ts < bs - 8 || bs > END && bs < VILLAGE && ts > bs + 8) && Math.abs(tl) < 60) { const q = this.ground.at(Math.abs(bl) > 9 ? bs : bs + clamp(ts - bs, -14, 14), 0); dx = q[0] - b.p[0]; dz = q[1] - b.p[2]; r = Math.hypot(dx, dz) || 1; dx /= r; dz /= r; } }
    // between the trees it has to pick its way: slower, and round the stems
    if (want > 0) { const c = this.ground.cover(b.p[0], b.p[2]); if (c > 0.5) want *= 0.74; const o = this._stem(dx, dz, 3 + sp * 0.7); if (o) { dx += -dz * o; dz += dx * o; const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q; }
      const g = this.w; if (g.sea != null && g.coarse(b.p[0] + dx * 7, b.p[2] + dz * 7) < g.sea - (g.cross && g.cross.aboard && g.cross.aboard(v.p[0], v.p[2]) ? 0.4 : 1.6)) want = 0;      // (it wades in after you, but not once you are on the ferry)
      if (sp < 0.5) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { const q = dx; dx = -dz; dz = q; if (this.stuck > 2.6) this.stuck = 0; } }
    const top = b.rig.vmax, k = want < 0.1 ? 0 : 0.18 + 0.82 * Math.pow(clamp(want / top, 0, 1), 1 / 1.1), A = this.aimAt || this.sees || this.hears || this.rest > 0 || d < 14 && !this.hidden ? v : null; T.aim = A ? [A.p[0], A.p[1], A.p[2], A] : [b.p[0] + dx * 12 + Math.sin(this.t * 0.9) * 7, b.p[1] - (this.mode === "search" ? 4 : 0), b.p[2] + dz * 12 + Math.cos(this.t * 0.7) * 7, null];
    b.step(dt, { drive: k, brake: k ? 0 : 1, steer: 0, reverse: false, handbrake: false, go: { x: dx * k, z: dz * k, face: Math.atan2(dx, -dz) } }); b.events.length = 0;
    if (!this.over && this.mode === "hunt" && this.rest <= 0 && this.spared <= 0 && !T.busy && d < 14) { const q = T._on(v, ...T._mouth()); if (q.z < 0 && q.gap < 2.6) T.go("bite"); else if (d < 5.5 && q.z > 0.5) T.go("tail"); }
    if (!isFinite(b.p[0] + b.p[1] + b.p[2])) this._set(this.s + 80, 90);
  }
  // the nearest stem in its way, and how hard to lean round it: + to its right
  _stem(dx, dz, far) { const w = this.w, b = this.veh, t = w.nearTile(b.p[0], b.p[2]), a = t && w.trees && w.trees.get(t); if (!a) return 0; let best = far, o = 0; for (let i = 0; i < a.length; i += 4) { const x = a[i] - b.p[0], z = a[i + 1] - b.p[2], f = x * dx + z * dz; if (f < 0.4 || f > best) continue; const s = -x * dz + z * dx, r = 1.15 + a[i + 2]; if (Math.abs(s) < r) { best = f; o = (s > 0 ? -1 : 1) * (1 - Math.abs(s) / r * 0.5) * 0.9; } } return o; }
  // What its teeth and tail met. `heard`: js/hunted.js, for the sound and the dust
  _events() { const T = this.veh.tool; while (T.events.length) { const E = T.events.shift(); this.tell("move", E); if (E.veh && E.veh === this.me() && blow(this.veh, E)) { struck(this.veh, E); this.bitten(E); } } }
  // A bite (or a tail) landed on you: here, or in a friend's game who is the T-Rex
  bitten(E) {
    if (this.over || this.spared > 0) return 0; const v = this.me(), kind = { bite: 1, tail: 0.45, stomp: 0.9 }[E.e]; if (!kind) return 0; const hard = this.gentle ? 0 : clamp(Math.pow(2300 / v.mass, 0.35), 0.42, 1), was = this.health;      // (a tank is no easy meal)
    this.health = Math.max(0, this.health - this.L.bite * kind * hard * Math.min(1.2, E.power || 1)); if (E.e === "bite") this.bites++; this.spared = E.e === "bite" ? this.L.rest + 0.7 : 1.2; this.tell("bitten", { lost: was - this.health, kind: E.e });
    if (this.health <= 0) { this.state = "caught"; this.tell("caught"); } else if (E.e === "bite" && this.wild) { this.mode = "stand"; this.modeT = 0; this.rest = this.L.rest; this.roarIn = 0.9; } return was - this.health;
  }
  // A weapon's hit on it, in hundredths of what makes it turn and go
  struck(k) { if (!this.veh || this.over || !(k > 0)) return; this.scare += k / 100; this.cry = (this.cry || 0) + k; if (this.cry > 14) { this.cry = 0; this.tell("hurt"); } }

  // Once a frame of the game's clock: the ferry, and how it ends.
  update(dt) {
    if (this.over) { this.endT += dt; return; } this.t += dt; const v = this.me(), c = this.w.cross, f = c && c.ferry; if (this.veh) this.closest = Math.min(this.closest, this.dist); else this.s = this.ground.of(v.p[0], v.p[2])[0]; if (this.s < this.best) this.best = this.s;
    if (this.roarIn > 0 && (this.roarIn -= dt) <= 0 && this.mode === "stand") this._roar();
    if (!f) return; c.bankOf(v.p[0], v.p[2]); const off = c.off; if (this.boat === "far" && off < QUAY && this.s < END + 90) { c.far = false; this.boat = "coming"; this.tell("called"); if (this.veh && this.mode !== "hunt" && this.mode !== "flee") { const q = this.R() < 0.5 ? 75 : -75, [x, z] = this.ground.at(VILLAGE + 25, q); if (this.dist > 190 && !this.watch(x, z)) this._set(VILLAGE + 25, q); this.press = Math.max(this.press, 0.8); } }
    if (this.boat === "coming" && f.state === "wait" && f.bank === 1) { this.boat = "here"; this.tell("landed"); }
    if (this.boat === "here" && f.state === "sail" && f.load) this.boat = "away"; if (this.boat === "away" && Math.abs(f.at - f.from) > 9) { this.state = "safe"; this.tell("safe"); }
  }
  // how far there still is to go, m
  get left() { return Math.max(0, this.s - END); }
  result() { return { won: this.state === "safe", t: this.t, health: Math.round(this.health), bites: this.bites, closest: this.closest, lost: this.lost, left: this.left }; }
}
