// The Coppersmith's fight: what his hands are doing, and what that does to anybody in the way. Physics only, no picture and no sound: it runs in a test, in a computer's robot and in a
// friend's game alike. js/coppersmith-weapons.js has the numbers, js/coppersmith-moves.js where the arms are, js/coppersmith-attachments.js where the steel is on them;
// js/coppersmith-weapon-fx.js watches from outside and makes the light and the noise.
//
// He is a `tool` like the excavator's arm (`kind: "arm"`), so whatever carries, throws, hurts and reports a rig in a bucket does it for one in his hands too. What he does:
//   rest   he stands as his weapon has him stand          swing   a blow of MOVES, on its own clock `t`; with its key kept down it waits at the top of it and gathers (`charge`)
//   grab, hold, throw, back   a rig into both hands, over his head, and away          hook   the grappling lines are out (`line`)
// A blow is not a bang round the robot. While its steel is live, the real edge, from the real mount on the real bones, is swept from where it was a step ago to where it is now, and
// whatever that passes through is struck there, in the direction the steel was going, as hard as it was fast. One blow strikes the same rig once.
import { clamp, wrap, GRABS_AT } from "./coppersmith-kit.js";
import { ARMS, ARM, IDS, SHAPE, MOVES, FIRST, SECOND, CHARGE, WAVE, QUAKE, SHIELD, SPIKES, HOOK } from "./coppersmith-weapons.js";
import { CLIPS, GRAB, TOSS, Puppet } from "./coppersmith-moves.js";
import { mountsOf, point } from "./coppersmith-attachments.js";

const LIFTS = 20000, HOLDS = 5, HURL = 15, OVERHEAD = 7.7;      // the heaviest rig he can pick up, kg; s he can hold one; m/s he throws it; m up he holds it
const REACH = { grab: GRABS_AT, punch: 3.9 }, WIDE = { grab: 1.15, punch: 0.95 }, ARMLEN = 2.5, D = 180 / Math.PI;      // from the middle of him to the nearest steel of the other, m, and how far off his aim it may be, rad
export const MODES = ["rest", "swing", "grab", "hold", "throw", "back", "hook"], NAMES = Object.keys(MOVES);
const SHAPES = { punch: "fists", axe: "axe", blade: "blades", broad: "broad", energy: "energy", bash: "shield" }, LEFTY = { jab: [1], hookL: [1], slashL: [1], bash: [0], crossed: [0, 1], spin: [0, 1] }, BUSYL = new Set(["jab", "hookL", "slashL", "crossed", "spin", "bash", "fell", "cutD", "quake", "smash"]);      // which hand's steel it is (the shield has one mount); and the blows that need the left arm
const CARRY = 0.55, AGAIN = 0.3, STOP = 0.055;      // s after a blow in which the next goes on from it; s a press is remembered; s the steel checks as it bites
const light = (o, most = 1.35) => Math.min(most, Math.sqrt(2400 / o.mass));
// What a blow's push is when all that is known of it is its kind (a friend's game says so: js/derby-link.js, js/harm.js).
const SHOVES = { punch: 7, axe: 8, blade: 3.5, broad: 11, energy: 6, bash: 11, wave: WAVE.push, quake: QUAKE.push, hook: 4 };
export function shoved(o, kind, power, dir) { const k = SHOVES[kind]; if (!k || !o || !o.v) return; const m = o.m, s = k * Math.min(1.6, power) * light(o), x = m[0] * dir[0] + m[3] * dir[1] + m[6] * dir[2], z = m[2] * dir[0] + m[5] * dir[1] + m[8] * dir[2]; o.v[0] += x * s; o.v[2] += z * s; o.v[1] += s * 0.15; if (o._hit) o._hit(2.5, "blast"); }
// How a struck rig is thrown about.
export function knocked(o, E) { const b = o.tool && o.tool.braces ? o.tool.braces(E.dir) : 1, u = E.push.map(x => x * b), r = E.p, k = 0.13; for (let i = 0; i < 3; i++) o.v[i] += u[i]; const x = r[0] - o.p[0], y = r[1] - o.p[1], z = r[2] - o.p[2], lim = 1.9; o.w[0] += clamp((y * u[2] - z * u[1]) * k, -lim, lim); o.w[1] += clamp((z * u[0] - x * u[2]) * k, -lim, lim); o.w[2] += clamp((x * u[1] - y * u[0]) * k, -lim, lim); if (o._hit) o._hit(2.5, "blast"); }

export class Arsenal {
  constructor(veh) { this.v = veh; this.kind = "arm"; this.fists = true; this.arsenal = true; this.cap = 1; this.dig = false; this.z = 0; this.puppet = new Puppet(); this.key = { a: false, b: false, g: false }; this.reset(); }
  reset() {
    const F = this.v.form; this.mode = "rest"; this.t = 0; this.yaw = 0; this.prey = null; this.events = []; this.wait = 0; this.tossed = 0; this.threw = 0; this.load = this.cutting = this.shed = 0; this.landed = false; this.state = 0; this.no = 0; this.tag = 0; this.ease = 0.16; this.seq = 0;
    this.weapon = F && F.arm || "cannon"; this.fit = F && F.fit || 0; this.next = ""; this.out = this.weapon === "cannon" ? 1 : 0; this.move = ""; this.charge = 0; this.held = ""; this.ask = ""; this.askT = 0; this.then = ""; this.thenT = 0; this.face = 0; this.turn = 0; this.step_ = 0; this.high = 0; this.stop = 0; this.cool = {}; this.struck = new Set(); this.was = [null, null];
    this.guard_ = 0; this.field = SHIELD.holds; this.over = 0; this.sinceHit = 9; this.hits_ = []; this.line = null; this.hook = ""; this.waves = []; this.rings = []; this.look = 0; this.key.a = this.key.b = this.key.g = false; this.easy = false;
  }
  // ---------------------------------------------------------------- what others ask
  get busy() { return this.mode !== "rest"; }
  // (the name the puppet and the picture know it by: how far the shield is up)
  get guarding() { return this.guard_; }
  get kick() { const G = this.v.gun; return G && G.load > 0 && G.full ? Math.max(0, 1 - (G.full - G.load) / 0.35) : 0; }
  // Both hands are full, one is on its way, or something else is in the one that shoots: no time to shoot.
  get handsFull() { return this.mode !== "rest" || this.weapon !== "cannon" || !!this.next; }
  get aim() { return this.v.gun && this.v.gun.aim; }
  set aim(a) { /* the gun has it */ }
  get off() { return false; }
  get changing() { const F = this.v.form; return !!F && F.k !== F.to; }
  get now() { return ARM[this.next || this.weapon]; }
  // What the second key does at this moment: { id, name, near }.
  get second() { const w = this.weapon; if (this.mode === "hold") return { id: "throw", name: "Throw" }; if (this.easy && !this.busy) { const P = this.within; if (P && P.o.mass <= LIFTS) return { id: "grab", name: "Grab", hand: true }; } if (this.line && this.line.st === "on") return { id: "yank", name: "Yank" }; if (this.key.g && this.canGuard || w === "fists" || w === "shield" || w === "hooks") return { id: "grab", name: "Grab", hand: true }; return { id: SECOND[w], name: ARM[w].b }; }
  // How fast his legs go under what his arms do: planted for a heavy blow, short steps behind the shield, slow with somebody over his head.
  get pace() { return this.mode === "swing" ? { broad: 0.3, axe: 0.4, energy: 0.5, bash: 0.8 }[MOVES[this.move].kind] || 0.7 : this.mode === "hook" ? 0.35 : this.mode === "hold" ? 0.6 : this.key.g ? 0.55 : 1; }
  get holds() { return SHIELD.holds; }
  waits(id) { const M = MOVES[id]; return M && M.cool || 1; }
  // Out of a blow that is over, straight into something else.
  ease_() { this._to("rest", 0.14); this.charge = 0; this.held = ""; }
  get canGuard() { return !this.now.two; }
  _say(e, more) { if (this.events.length < 24) this.events.push({ e, ...more }); }
  _to(m, ease = 0.16) { this.mode = m; this.t = 0; this.landed = false; this.tag++; this.ease = ease; }
  _way() { const G = this.v.gun; return G ? G.yaw : 0; }
  // How far the nearest steel of a rig is, from the middle of this one, and how far round.
  _gap(o) {
    const v = this.v, m = o.m, p = v.p, dx = p[0] - o.p[0], dz = p[2] - o.p[2], dy = p[1] - v.cgH - (o.p[1] - o.cgH), x = clamp(dx * m[0] + dz * m[2], -o.rig.w / 2, o.rig.w / 2), z = clamp(dx * m[6] + dz * m[8], o.noseZ ?? -o.L / 2, o.tailZ ?? o.L / 2);
    const X = o.p[0] + m[0] * x + m[6] * z - p[0], Z = o.p[2] + m[2] * x + m[8] * z - p[2], M = v.m, d = Math.hypot(X, Z), a = Math.atan2(X * M[0] + Z * M[2], -(X * M[6] + Z * M[8]));
    return { d, a: d < 0.8 ? 0 : a, x, z, up: -dy };
  }
  _pick(reach, wide, list = this.near ? this.near() : []) {
    let best = null, top = 1e9; const way = this._way(), A = this.aim; for (const o of list) { if (o === this.v || !o.rig || o.p[1] < -900) continue; const q = this._gap(o); if (q.d > reach || q.up > 4.5 || q.up < -3) continue; const off = Math.abs(wrap(q.a - way)); if (off > wide && q.d > 1.6) continue; const n = q.d + off * 2 - (A && A[3] === o ? 3 : 0); if (n < top) { top = n; best = { o, q }; } } return best;
  }
  // Is there somebody in reach of a hand?
  get within() { return this._pick(REACH.grab, WIDE.grab); }
  // How far a weapon reaches from the middle of him, without a step.
  static reach(w) { const S = SHAPE[w]; return w === "cannon" ? REACH.punch : w === "hooks" ? SHAPE.hooks.reach : w === "fists" ? REACH.punch : ARMLEN + S.hit[1] * 0.78; }
  get reach() { return Arsenal.reach(this.weapon); }
  // How many are close round him.
  get crowd() { let n = 0; for (const o of this.near ? this.near() : []) if (o !== this.v && o.p[1] > -900 && this._gap(o).d < 6) n++; return n; }

  // ---------------------------------------------------------------- what he is told to do
  // Another weapon. It is put away and the other brought out; in the middle of a blow, after it.
  pick(id, again = false) { if (!ARM[id]) return false; if (id === this.weapon) { if (this.next) { this.next = ""; this.tag++; } else if (again && id === "blades" && this.mode === "rest") { this.fit = (this.fit + 1) % 3; if (this.v.form) this.v.form.fit = this.fit; this.out = 0; this.tag++; this.ease = 0.2; this._say("fit"); } return true; } if (this.changing) return false; this.next = id; this.then = ""; return true; }
  cycle(n = 1) { const i = IDS.indexOf(this.next || this.weapon); return this.pick(IDS[(i + n + IDS.length) % IDS.length]); }
  // A key goes down. a: the weapon, b: the second thing, g: the guard. It is remembered for a moment, so that one pressed a little early still counts.
  press(k) { this.key[k] = true; if (k === "g") return; this.ask = k; this.askT = AGAIN; }
  lift(k) { this.key[k] = false; if (k === "a") this.tapped = true; }
  punch() { return this._may() ? this._go(this.weapon === "fists" ? this._after() || FIRST.fists : "straight") : ""; }
  // The blow that goes on from the last one, if that was just now.
  _after() { return this.mode === "swing" ? MOVES[this.move].then : this.thenT > 0 ? this.then : ""; }
  // Take hold of a rig, and with one in his hands, throw it.
  scoop() {
    if (this.mode === "hold") { if (this.t < 0.25) return ""; this._to("throw", 0.08); return "throw"; } if (this.mode === "hook" && this.line) this._unhook(); if (this.busy || this.wait > 0 || this.changing) return "";
    const P = this._pick(REACH.grab, WIDE.grab); this.prey = P ? P.o : null; this._to("grab"); return "grab";
  }
  smash() { return this.punch(); }
  drop() { if (this.line) this._unhook(); if (this.mode !== "hold") return false; this.prey = null; this._to("back"); this.threw = 0; return true; }
  // The next blow of this weapon, and the one on its second key.
  strike() { if (this.weapon === "cannon") return ""; if (this.weapon === "hooks") return this.cast(); if (!this._may()) return ""; const id = this._after(); return this._go(id && id !== "straight" ? id : FIRST[this.weapon]); }
  other() {
    const S = this.second; if (S.id === "throw" || S.id === "grab") return this.scoop(); if (S.id === "yank") return this.yank(); let id = S.id; if (!this._may()) return ""; if (this.cool[id] > 0) return ""; return this._go(id);
  }
  _may() { return !this.changing && !(this.wait > 0) && this.out >= 1 && !this.next && (this.mode === "rest" || this.mode === "swing" && this.t >= CLIPS[this.move].next); }
  _go(id) {
    const M = MOVES[id], C = CLIPS[id], on = this.mode === "swing" || this.thenT > 0; this._to("swing", on ? 0.2 : 0.14); this.seq ^= 1; this.move = id; this.t = on ? C.from || 0 : 0; this.charge = 0; this.held = ""; this.struck.clear(); this.was[0] = this.was[1] = null; this.sent = false; this.past = this.swept = false; this.thenT = 0; this.cut = 0; this.tapped = !this.key.a; if (M.cool) this.cool[id] = M.cool;
    // who it is meant for: he turns to them, and takes the step that is missing
    const r = Arsenal.reach(SHAPES[M.kind] || "fists"), P = this._pick(r + M.lunge, 1.25); this.mark = P ? P.o : null; this.turn = P ? clamp(wrap(P.q.a - this._way()), -0.85, 0.85) : 0; this.step_ = P ? clamp(P.q.d - r * 0.72, 0, M.lunge) : M.lunge * 0.25;
    this.high = P ? clamp((P.o.p[1] - P.o.cgH + P.o.rig.roof * 0.55 - (this.v.p[1] - this.v.cgH) - 1.3) / 2.4, 0, 1) : 0; return id;
  }

  // ---------------------------------------------------------------- a step
  step(dt) {
    const v = this.v; if (!v.m || !isFinite(v.p[0])) return; if (this.far) return; const M = this.mode, K = this.key;
    if (this.wait > 0) this.wait -= dt; if (this.tossed > 0) this.tossed -= dt; if (this.thenT > 0 && M === "rest") this.thenT -= dt; for (const k in this.cool) if (this.cool[k] > 0) this.cool[k] -= dt; this.yaw = this._way() + this.face;
    if (M !== "rest" && v.upY < 0.35) { this._rest(); } const bad = this.changing || v.upY < 0.35; if (bad) { K.a = K.b = K.g = false; this.ask = ""; if (this.busy && M !== "rest") this._rest(); }
    this._arm(dt, bad); this._guard(dt, bad); if (this.stop > 0) { this.stop -= dt; this.t += dt * 0.12; } else this.t += dt;
    if (!bad) { if (this.askT > 0) { this.askT -= dt; this._asked(); } else this.ask = ""; if (this.easy && K.a && !this.ask && this.weapon !== "cannon") { this.ask = "a"; this.askT = AGAIN; } }
    if (this.mode === "swing") this._swing(dt); else if (this.mode === "hook") this._haul(dt); else if (this.mode !== "rest") this._hands(dt);
    const f = this.mode === "swing" ? this.turn : this.mode === "hook" && this.line && this.line.o ? clamp(wrap(this._gap(this.line.o).a - this._way()), -0.9, 0.9) : 0; this.face += (f - this.face) * Math.min(1, dt * (f ? 11 : 6)); this._pose(dt); if (this.mode === "swing") this._sweep(dt);
    this._waves(dt, true); this._feet();
  }
  // A friend's, or one in a replay: the picture asks for it, once a frame. Nothing it does here hurts anybody: their own game says what it did.
  show(dt) { if (!this.far || !(dt > 0)) return; this.t += dt; const M = this.mode, C = M === "swing" && CLIPS[this.move]; if (C && C.hold && this.charge > 0 && this.holding) this.t = Math.min(this.t, C.hold); const to = M === "grab" || M === "hold" || M === "throw" || this.next ? 0 : 1, a = ARM[this.weapon]; this.out = clamp(this.out + (to ? dt / a.out : -dt / 0.25), 0, 1); this.guard_ += clamp((this.key.g ? 1 : 0) - this.guard_, -dt / SHIELD.up, dt / SHIELD.up); this._pose(dt); if (C && C.emit && !this.sent && this.t >= C.emit) this._send(); if (C && C.blast && !this.landed && this.t >= C.blast && this.t < C.blast + 0.3) { this.landed = true; const e = this.edge(SHAPES[MOVES[this.move].kind], 0), W = this.v.world; this._say("ground", { p: [e[1][0], W ? W.height(e[1][0], e[1][2]) : 0, e[1][2]], r: MOVES[this.move].ground || 0.6, move: this.move }); } this._waves(dt, false); this._lines(dt); this._feet(); }
  _rest() { this.prey = null; if (this.line) this._unhook(); this.charge = 0; this.held = ""; this._to("rest", 0.22); }
  // What was asked, if it can be done now.
  _asked() { const k = this.ask; if (!k) return; if (k === "b" && this.mode === "hook" && this.line && this.line.st === "on") { if (this.yank()) this.ask = ""; return; } const r = this.mode === "hold" ? this.t > 0.25 && this.scoop() : k === "a" ? this.weapon === "cannon" ? "x" : this.strike() : this.other(); if (r) this.ask = ""; else if (k === "b" && this.second && this.cool[this.second.id] > this.askT && this.mode === "rest") { this._say("no"); this.ask = ""; } }
  // Bringing out and putting away.
  _arm(dt, bad) {
    const hands = this.mode === "grab" || this.mode === "hold" || this.mode === "throw", away = bad || hands || this.next && this.mode === "rest", a = ARM[this.weapon]; if (this.mode === "back") return;
    if (away) { if (this.out > 0 && this.out === 1 && this.weapon !== "cannon") this._say("stow", { w: this.weapon }); this.out = Math.max(0, this.out - dt / (bad || hands ? 0.24 : a.in)); if (this.out <= 0 && this.next) { this.weapon = this.next; this.next = ""; this.tag++; this.ease = 0.2; if (this.v.form) this.v.form.arm = this.weapon; this._say("draw", { w: this.weapon }); } }
    else if (this.out < 1) { if (!this.out && this.mode === "rest" && !this.drawn) { this.drawn = true; } this.out = Math.min(1, this.out + dt / a.out); if (this.out === 1) { this.drawn = false; this.tag++; this.ease = 0.14; this._say("lock", { w: this.weapon }); } }
  }
  _swing(dt) {
    let C = CLIPS[this.move], M = MOVES[this.move]; const v = this.v, K = this.key;
    // kept down, it waits at the top and gathers
    const from = C.hold && (M.charge || this.held); if (from && !this.easy && K.a && !this.tapped && this.t >= C.hold && !this.cut) {
      if (!this.held) { const id = M.charge, top = CHARGE.most[this.weapon]; if (!(this.cool[id] > 0 && !(top && !(this.cool[top] > 0)))) { this.held = id; this.move = id; C = CLIPS[id]; M = MOVES[id]; this.tag++; this.ease = 0.34; this.charge = 0; this.sinceHeld = 0; this._say("charge"); } else this.cut = 1; }
      if (this.held) { this.t = C.hold; this.sinceHeld += dt; const full = CHARGE.full[this.weapon] || 1.4, was = this.charge; this.charge = clamp((this.sinceHeld - CHARGE.from) / full, 0, 1); const top = CHARGE.most[this.weapon]; if (this.charge >= 1 && was < 1) { this._say("full"); if (top && !(this.cool[top] > 0)) { this.held = this.move = top; this.tag++; this.ease = 0.3; this.t = CLIPS[top].hold; } } return; }
    }
    // let go while the last wave is still cooling: the blade comes down all the same, and nothing leaves it
    if (this.held && this.cool[this.held] > 0 && M.emit) { this.held = ""; this.move = "cutD"; C = CLIPS[this.move]; M = MOVES[this.move]; this.t = C.hold || 0; this.tag++; this.ease = 0.12; this.cut = 1; }
    if (this.held) { const top = this.held; this.held = ""; this.charge = Math.max(0.12, this.charge); if (M.cool) this.cool[top] = M.cool; this.cut = 1; this._say("loose", { k: this.charge }); }
    this.holding = false; if (this.t >= C.next && (this.ask || this.next)) { if (this.next) { this.then = ""; } }
    // the step into it
    const h0 = C.hit[0], mid = (h0 + C.hit[1]) / 2; if (this.step_ > 0.02 && this.t > Math.max(0.03, h0 - 0.28) && this.t < mid && v.tracks && v.tracks.feet.some(f => f.on)) { const a = this.yaw, m = v.m, x = Math.sin(a) * m[0] - Math.cos(a) * m[6], z = Math.sin(a) * m[2] - Math.cos(a) * m[8], l = Math.hypot(x, z) || 1, al = (v.v[0] * x + v.v[2] * z) / l, want = Math.min(9, this.step_ / Math.max(0.05, mid - this.t)), dv = clamp(want - al, 0, 42 * dt); v.v[0] += x / l * dv; v.v[2] += z / l * dv; this.step_ -= Math.max(0, al + dv) * dt; }
    if (C.emit && !this.sent && this.t >= C.emit) { this._send(); } if (!this.past && this.t > C.hit[1]) { this.past = true; if (!this.struck.size) this._say("swing"); } if (this.t >= C.over) { this.then = M.then; this.thenT = 0; this.wait = M.wait || 0; this._rest(); this.ease = 0.2; return; }
    if (this.t >= C.next) { this.then = M.then; this.thenT = CARRY; }
  }
  // Both hands on a rig.
  _hands(dt) {
    const M = this.mode, P = this.prey;
    if (M === "grab") {
      if (P && (!this.mine || this.mine(P))) { const x = P.v[0] - this.v.v[0], z = P.v[2] - this.v.v[2]; if (Math.hypot(x, z) > 2) { const k = Math.min(1, dt * 7); P.v[0] -= x * k; P.v[2] -= z * k; } }      // (the hands close on it, and it is going nowhere)
      if (this.t < GRAB.reach) return; if (!P || this._gap(P).d > REACH.grab + 1) { this._say("missed"); this.prey = null; this.threw = 0; return this._to("back"); }
      const top = P.rig.roof - P.cgH; if (P.mass > LIFTS) { this._say("crush", { veh: P, at: [0, top, 0], heavy: true }); this.prey = null; this.threw = 0; this.wait = 1.6; return this._to("back"); } this._say("grab", { veh: P, at: [0, top, 0] }); this._to("hold", 0.06);
    } else if (M === "hold") { if (!P || P.p[1] < -900 || Math.hypot(P.p[0] - this.v.p[0], P.p[2] - this.v.p[2]) > 12) { this.prey = null; this.threw = 0; return this._to("back"); } if (this.t > HOLDS) { this._say("slip"); this.prey = null; this.threw = 0; this._to("back"); } }
    else if (M === "throw") { if (!P) { this.threw = 0; return this._to("back"); } if (!this.landed && this.t >= TOSS.go) { this._say("throw", { veh: P, v: this.fling(P) }); this.threw = P.no || -1; this.tossed = 0.7; this.prey = null; this.wait = 0.9; this._to("back", 0.05); this.t = TOSS.go; } }
    else if (M === "back" && this.t > 0.55) this._to("rest", 0.2);
  }
  _pose(dt) { const G = this.v.gun, yaw = (this.far ? this.yaw : this._way() + this.face) * D, el = G ? G.el * D : 0; this.puppet.step(dt, this.view_ || (this.view_ = new View(this)), yaw, el); }
  // The feet go where the blow sets them (js/legs.js takes the step).
  _feet() { const L = this.v.tracks; if (!L || !L.feet) return; const sp = Math.hypot(this.v.v[0], this.v.v[2]), k = sp > 3.5 ? 0 : 1, P = this.puppet; for (const f of L.feet) f.fore = P.feet[f.s] * k; }

  // ---------------------------------------------------------------- the steel
  // The live part of a weapon in the world now: [near end, tip], three numbers each.
  edge(shape, hand, out) { const S = SHAPE[shape].hit, n = mountsOf(shape, this.fit)[hand] || mountsOf(shape)[0], B = this.puppet.B, v = this.v; const o = out || [[0, 0, 0], [0, 0, 0]]; if (shape === "shield") { point(v, B, n, [0, S[0], 0], o[0]); point(v, B, n, [0, S[1], 0], o[1]); } else { const x = shape === "axe" ? SHAPE.axe.head * 0.55 : 0; point(v, B, n, [0, S[0], 0], o[0]); point(v, B, n, [x, S[1], 0], o[1]); } return o; }
  // How much of a shove from there reaches him with the shield up: some of it always does.
  braces(d) { if (!this.shielded || this.far) return 1; const m = this.v.m, x = d[0] * m[0] + d[1] * m[1] + d[2] * m[2], z = d[0] * m[6] + d[1] * m[7] + d[2] * m[8], l = Math.hypot(x, z) || 1; return -(x * Math.sin(this.yaw) - z * Math.cos(this.yaw)) / l > Math.cos(SHIELD.arc) ? 0.42 : 1; }
  _sweep(dt) {
    const C = CLIPS[this.move], M = MOVES[this.move], t = this.t, shape = SHAPES[M.kind]; if (t < C.hit[0] - 0.04 || this.held) { this.was[0] = this.was[1] = null; return; } if (t > C.hit[1]) return; if (!this.swept && t > (C.hit[0] + C.hit[1]) / 2 && this.was[LEFTY[this.move] ? LEFTY[this.move][0] : 0]) { this.swept = true; const a = this.was[LEFTY[this.move] ? LEFTY[this.move][0] : 0]; this._say("through", { p: a[1].slice(), root: a[0].slice(), kind: M.kind, power: M.power }); } const live = t >= C.hit[0], r = SHAPE[shape].hit[2] + 0.12;
    if (M.again && this.struckAt && t - this.struckAt > M.again) { this.struck.clear(); this.struckAt = 0; }
    for (const h of LEFTY[this.move] || [0]) {
      const now = this.edge(shape, h), was = this.was[h]; this.was[h] = now; if (!was || !live) continue; const far = Math.max(dist(was[0], now[0]), dist(was[1], now[1])), n = Math.max(1, Math.ceil(far / 0.3)), long = dist(now[0], now[1]), m = Math.max(1, Math.ceil(long / 0.45)), tip = far / dt;
      for (const o of this.near ? this.near() : []) {
        if (o === this.v || !o.rig || this.struck.has(o) || this.struck.size >= M.many || o.p[1] < -900) continue; const q = o.p, big = Math.hypot(o.rig.w, o.L || 4) / 2 + long + 1; if (Math.hypot(q[0] - now[0][0], q[2] - now[0][2]) > big) continue;
        let hit = null; for (let i = 1; i <= n && !hit; i++) { const u = i / n; for (let j = m; j >= 0 && !hit; j--) { const w = j / m; for (let c = 0; c < 3; c++) { P0[c] = was[0][c] + (was[1][c] - was[0][c]) * w; P1[c] = now[0][c] + (now[1][c] - now[0][c]) * w; PT[c] = P0[c] + (P1[c] - P0[c]) * u; } const at = boxed(o, PT, r); if (at) hit = { at, p: PT.slice(), w, d: [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]] }; } }
        if (!hit || t < (C.hit[0] + C.hit[1]) / 2 && tip * (0.45 + 0.55 * hit.w) < M.pace * 0.7) continue; const core = [this.v.p[0], this.v.p[1] + 0.6, this.v.p[2]]; if (this.clear && !this.clear(core, hit.p)) continue; this._bite(o, hit, M, tip * (0.45 + 0.55 * hit.w), dt);
      }
    }
    if (C.blast && !this.landed && t >= C.blast) { this.landed = true; const e = this.was[0][1], W = this.v.world, y = W ? W.height(e[0], e[2]) : 0; this._say("ground", { p: [e[0], y, e[2]], r: M.ground || 0.6, move: this.move }); }
  }
  // It has met somebody: how hard, and which way they go.
  _bite(o, h, M, sp, dt) {
    this.struck.add(o); this.struckAt = this.t; const v = this.v, L = Math.hypot(...h.d) || 1, dir = h.d.map(x => x / L), ox = o.p[0] - v.p[0], oz = o.p[2] - v.p[2], ol = Math.hypot(ox, oz) || 1, face = Math.abs(dir[0] * ox + dir[2] * oz) / ol, pace = clamp(sp / M.pace, 0.55, 1.15), glance = 0.78 + 0.22 * Math.max(face, Math.abs(dir[1])), fist = M.kind === "punch", spikes = fist && this.weapon === "fists" && this.out > 0.9, more = 1 + (M.more || 0) * this.charge;
    const power = M.power * pace * glance * more * (spikes ? SPIKES.dmg : 1), k = M.push * pace * more * light(o) * (spikes && o.mass < SPIKES.light ? SPIKES.push : 1) * (o.rig.bot ? 1.2 : 1), a = 0.55, x = dir[0] * (1 - a) + ox / ol * a, z = dir[2] * (1 - a) + oz / ol * a, l = Math.hypot(x, z) || 1, flat = 1 - Math.min(0.8, Math.abs(M.lift));
    const push = [x / l * k * flat, k * M.lift, z / l * k * flat]; this.stop = STOP * clamp(power, 0.5, 1.8) * (o.mass > 5000 ? 1.5 : 1); this._say(fist ? "punch" : "cut", { veh: o, kind: M.kind, power, push, p: h.p, at: h.at, dir, move: this.move, hard: clamp(power * pace, 0.4, 2), n: this.struck.size });
  }

  // ---------------------------------------------------------------- the crescent and the ring
  // It leaves the sword where the sword is, and goes the way the sword is pointing as it comes round.
  _send() {
    this.sent = true; const v = this.v, M = MOVES[this.move], e = this.edge("energy", 0), c = this.charge || 0.35, W = v.world;
    if (M.emit === "quake") { const y = W ? W.height(e[1][0], e[1][2]) : 0; this.rings.push({ p: [e[1][0], y, e[1][2]], r: 1, power: 1, hit: new Set(), t: 0 }); this._say("quake", { p: [e[1][0], y, e[1][2]] }); return; }
    const a = this.yaw, m = v.m, x = Math.sin(a) * m[0] - Math.cos(a) * m[6], z = Math.sin(a) * m[2] - Math.cos(a) * m[8], l = Math.hypot(x, z) || 1, p = [0, 1, 2].map(i => e[0][i] * 0.4 + e[1][i] * 0.6), g = W ? W.height(p[0], p[2]) : 0, was = this.was[0] && this.was[0][1];
    let dx = (e[1][0] - e[0][0]), dz = (e[1][2] - e[0][2]); const dl = Math.hypot(dx, dz) || 1; dx = dx / dl * 0.6 + x / l * 0.4; dz = dz / dl * 0.6 + z / l * 0.4; const q = Math.hypot(dx, dz) || 1; this.waves.push({ p: [p[0], Math.max(g + 1.35, Math.min(p[1], g + 2.4)), p[2]], d: [dx / q, 0, dz / q], go: 0, size: 0.72 + 0.4 * c, power: 0.7 + 0.5 * c, hit: new Set(this.struck), t: 0, tilt: 0.12, lift: p[1] }); this._say("wave", { p, k: c });
  }
  _waves(dt, real) {
    const W = this.v.world, list = real && (this.waves.length || this.rings.length) && this.near ? this.near() : [];
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const q = this.waves[i], was = q.p.slice(), s = WAVE.speed * dt; q.t += dt; q.p[0] += q.d[0] * s; q.p[2] += q.d[2] * s; q.go += s; const g = W ? W.height(q.p[0], q.p[2]) : 0, want = g + 1.25, end = q.go > WAVE.range ? "out" : g > q.p[1] - 0.35 + 0 && g - (q.g === undefined ? g : q.g) > WAVE.climb * s ? "hill" : this.clear && !this.clear(was, q.p) ? "wall" : ""; q.g = g; q.p[1] += clamp(want - q.p[1], -9 * dt, 14 * dt); q.k = 1 - (1 - WAVE.fall) * clamp(q.go / WAVE.range, 0, 1);
      if (end) { this.waves.splice(i, 1); this._say("fade", { p: was, why: end }); continue; } const half = SHAPE.wave.span / 2 * q.size;
      for (const o of list) { if (q.hit.has(o) || o === this.v || o.p[1] < -900 || Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) > half + 6) continue; let at = null; for (let j = -3; j <= 3 && !at; j++) for (const y of [0, -0.8, 0.9]) { const u = j / 3 * half; PT[0] = q.p[0] - q.d[2] * u; PT[1] = q.p[1] + y; PT[2] = q.p[2] + q.d[0] * u; at = boxed(o, PT, 0.35 + s / 2); if (at) break; }
        if (!at) continue; q.hit.add(o); const k = WAVE.push * q.k * q.power * light(o); this._say("cut", { veh: o, kind: "wave", power: WAVE.power * q.power * q.k, push: [q.d[0] * k, k * 0.22, q.d[2] * k], p: PT.slice(), at, dir: q.d.slice(), move: "wave", hard: 1.2 }); q.power *= 0.72; if (o.mass > 20000) { this.waves.splice(i, 1); this._say("fade", { p: q.p.slice(), why: "wall" }); break; } }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i], r0 = q.r; q.t += dt; q.r += QUAKE.speed * dt * (1 - 0.4 * q.r / QUAKE.range); q.k = 1 - (1 - QUAKE.fall) * q.r / QUAKE.range; if (q.r > QUAKE.range) { this.rings.splice(i, 1); continue; }
      for (const o of list) { if (q.hit.has(o) || o === this.v) continue; const x = o.p[0] - q.p[0], z = o.p[2] - q.p[2], d = Math.hypot(x, z) || 1, near = d - Math.min(o.rig.w, o.L || 4) * 0.5; if (near > q.r || near < r0 - 6 || Math.abs(o.p[1] - o.cgH - q.p[1]) > QUAKE.high || (o.airborne || 0) > 0.25) continue; if (this.clear && !this.clear([q.p[0], q.p[1] + 1, q.p[2]], [o.p[0], o.p[1], o.p[2]])) { q.hit.add(o); continue; }
        q.hit.add(o); const k = QUAKE.push * q.k * light(o), dir = [x / d, 0.35, z / d], e = clamp(-(x * o.m[6] + z * o.m[8]), o.noseZ ?? -2, o.tailZ ?? 2); this._say("cut", { veh: o, kind: "quake", power: QUAKE.power * q.k, push: [x / d * k, k * 0.6, z / d * k], p: [o.p[0] - x / d, o.p[1] - 0.4, o.p[2] - z / d], at: [clamp(-(x * o.m[0] + z * o.m[2]), -o.rig.w / 2, o.rig.w / 2), 0.15 - o.cgH * 0.5, e], dir, move: "quake", hard: 1.3 }); }
    }
  }

  // ---------------------------------------------------------------- the shield
  get shielded() { return this.guard_ > 0.6; }
  _guard(dt, bad) {
    this.sinceHit += dt; const busy = this.mode === "swing" && BUSYL.has(this.move) || this.mode !== "rest" && this.mode !== "swing", want = this.key.g && !bad && !busy && !this.next ? 1 : 0, was = this.guard_; this.guard_ = clamp(was + clamp(want - was, -dt / SHIELD.up, dt / SHIELD.up), 0, 1); if (want && !was) this._say("raise"); if (!want && was === 1) this._say("lower"); if (was < 1 && this.guard_ === 1) this._say("braced");
    if (this.over > 0) { this.over -= dt; if (this.over <= 0) { this.over = 0; this.field = SHIELD.holds * 0.4; this._say("again"); } } else if (this.sinceHit > SHIELD.rest) this.field = Math.min(SHIELD.holds, this.field + SHIELD.back * dt);
    for (let i = this.hits_.length - 1; i >= 0; i--) if ((this.hits_[i].t += dt) > 0.9) this.hits_.splice(i, 1);
  }
  // Something lands on him (js/derby-core.js, Damage.take, in his own axes): what share of it gets through. From behind, all of it.
  guard(at, dir, kind, dmg = 0) {
    if (this.guard_ < 0.5 || this.far) return 1; const a = this.yaw, l = Math.hypot(dir[0], dir[2]), c = l > 0.05 ? -(dir[0] * Math.sin(a) - dir[2] * Math.cos(a)) / l : 0; if (l < 0.05 || c < Math.cos(SHIELD.arc)) return 1; const crash = kind === "ram" || kind === "wall", steel = ARM[this.weapon].two ? SHIELD.parry : SHIELD.steel; let k = steel;
    const p = [at[0], at[1], at[2]]; if (!ARM[this.weapon].two && !this.over && this.field > 0) { const took = dmg * (1 - SHIELD.field), left = this.field; this.field -= took; this.sinceHit = 0; k = SHIELD.field; if (this.field <= 0) { k = steel + (SHIELD.field - steel) * clamp(left / (took || 1), 0, 1); this.field = 0; this.over = SHIELD.down; this._say("burst", { at: p }); } else this._say("block", { at: p, k: clamp(dmg / 20, 0.15, 1.5), field: true }); this.hits_.push({ at: p, t: 0, k: clamp(dmg / 15, 0.3, 1.6) }); if (this.hits_.length > 4) this.hits_.shift(); } else this._say("block", { at: p, k: clamp(dmg / 20, 0.15, 1.5), field: false });
    return crash ? Math.max(SHIELD.feels, k) : k;
  }
  get hits() { return 1; }

  // ---------------------------------------------------------------- the grappling hooks
  cast() {
    if (this.line) { if (this.line.st === "on" && this.line.o && this.within && this.within.o === this.line.o) return this.scoop(); return ""; } if (!this._may()) return ""; if (this.cool.hooks > 0) return ""; const P = this._pick(SHAPE.hooks.reach, 0.4) || this._pick(SHAPE.hooks.reach * 0.6, 0.9); this.hook = "cocked"; this._to("hook", 0.1); this.seq ^= 1; this.line = { st: "cock", o: null, mark: P ? P.o : null, tips: [null, null], at: [null, null], len: 0, t: 0 }; return "cast";
  }
  // The end of each line, and where it comes from.
  from(l, out) { return point(this.v, this.puppet.B, mountsOf("hooks")[l], [0, 0.35, 0], out); }
  _unhook() { const q = this.line; if (!q) return; if (q.st === "on") this._say("let", {}); this.line = null; this.cool.hooks = HOOK.wait; if (this.mode === "hook") this._to("rest", 0.24); this.tail = q.tips[0] ? { tips: q.tips, t: 0.3 } : null; }
  _haul(dt) {
    const v = this.v, q = this.line; if (!q) return this._to("rest"); q.t += dt;
    if (q.st === "cock") { if (this.t > 0.13) { q.st = "out"; q.t = 0; this.hook = "thrown"; this.tag++; this.ease = 0.08; const a = this._way() + this.face, m = v.m, T = q.mark; for (let l = 0; l < 2; l++) { const o = q.tips[l] = this.from(l, [0, 0, 0]), s = l ? -1 : 1; let d; if (T) { const w = Math.min(0.5, T.rig.w * 0.3) * s; d = [T.p[0] + m[0] * w - o[0], T.p[1] + 0.1 - o[1], T.p[2] + m[2] * w - o[2]]; } else d = [(Math.sin(a) * m[0] - Math.cos(a) * m[6]) * 20, 1.2 - (o[1] - (v.p[1] - v.cgH)), (Math.sin(a) * m[2] - Math.cos(a) * m[8]) * 20]; const L = Math.hypot(...d) || 1; (q.go || (q.go = []))[l] = d.map(x => x / L); } this._say("cast"); } return; }
    if (q.st === "out") {
      let end = q.t > SHAPE.hooks.reach / HOOK.speed; for (let l = 0; l < 2 && !end; l++) { const p = q.tips[l], g = q.go[l], n = 4; for (let i = 0; i < n && !q.o; i++) { for (let c = 0; c < 3; c++) p[c] += g[c] * HOOK.speed * dt / n; for (const o of this.near ? this.near() : []) { if (o === v || o.p[1] < -900) continue; const at = boxed(o, p, 0.4); if (at && (!this.clear || this.clear([v.p[0], v.p[1], v.p[2]], p))) { q.o = o; q.at[l] = at; break; } } } if (!q.o && v.world && p[1] < v.world.height(p[0], p[2])) end = true; }
      if (q.o) { const o = q.o, l = q.at[0] ? 0 : 1, a = q.at[l]; const w = Math.min(0.55, o.rig.w * 0.3), m = v.m, om = o.m, rx = m[0] * om[0] + m[2] * om[2], rz = m[0] * om[6] + m[2] * om[8], s = l ? 1 : -1; q.at[1 - l] = [clamp(a[0] + rx * w * 2 * s, -o.rig.w / 2, o.rig.w / 2), a[1], clamp(a[2] + rz * w * 2 * s, o.noseZ ?? -2, o.tailZ ?? 2)]; q.st = "on"; q.t = 0; this.hook = "hauled"; this.tag++; this.ease = 0.22; this.no_ = o.no || 0; this._hold(q); q.len = this._len(q); this.prey = null; this._say("cut", { veh: o, kind: "hook", power: 1, push: [0, 0, 0], p: q.tips[l].slice(), at: a, dir: q.go[l].slice(), move: "hook", hard: 0.7 }); this._say("caught", { veh: o }); return; }
      if (end) { this._say("missed", { hook: true }); this._unhook(); } return;
    }
    const o = q.o; if (!o || o.p[1] < -900 || q.t > HOOK.long || this._len(q) > SHAPE.hooks.reach + 8) return this._unhook(); this._hold(q); if (q.yank) { if ((q.yank -= dt) <= 0) this._unhook(); return; }
    const g = this._gap(o); q.len = Math.max(HOOK.stand, Math.min(q.len, this._len(q) + 1) - HOOK.reel * dt); const ours = !this.mine || this.mine(o), f = this._tug(o, dt, ours); q.taut = f;
    if (g.d < HOOK.near || q.t > 0.4 && g.d < REACH.grab) { const big = o.mass > LIFTS; if (big) { this._unhook(); this.wait = 0; return; } const near = g.d < REACH.grab && Math.abs(wrap(g.a - this._way())) < WIDE.grab + 0.3; if (near) { const u = o; this._unhook(); this.prey = u; this._to("grab", 0.16); return; } }
  }
  _len(q) { const a = this.from(0, [0, 0, 0]), b = this.from(1, [0, 0, 0]); let m = 0; for (let l = 0; l < 2; l++) m += dist(l ? b : a, q.tips[l]) / 2; return m; }
  // The hooks stay in the steel they caught, wherever that goes.
  _hold(q) { const o = q.o, m = o.m; for (let l = 0; l < 2; l++) { const a = q.at[l]; if (!a) continue; const p = q.tips[l] || (q.tips[l] = [0, 0, 0]); for (let i = 0; i < 3; i++) p[i] = o.p[i] + m[i] * a[0] + m[3 + i] * a[1] + m[6 + i] * a[2]; } }
  // A line under load: a pull at each hook, on whoever is caught and on him, by what each of them weighs and how his feet hold. Never more than the line bears, so nobody is snatched.
  _tug(o, dt, ours = true) {
    const v = this.v, q = this.line, W = HAND; let sum = 0; const len = q ? q.len : HOOK.stand + 1, on = v.tracks && v.tracks.feet.some(f => f.on), heavy = o.mass > HOOK.anchor, mine = v.mass * (heavy || !on ? 0.42 : 3.2), gap = this._gap(o).d, fast = clamp((gap - 1.5) * 1.7, 3, HOOK.reel);
    for (let l = 0; l < 2; l++) {
      this.from(l, W); const T = q ? q.tips[l] : o.p; if (!T) continue; const d = [W[0] - T[0], W[1] - T[1], W[2] - T[2]], L = Math.hypot(...d) || 1, n = d.map(x => x / L), over = L - len; if (over <= 0) continue;
      const rel = (o.v[0] - v.v[0]) * n[0] + (o.v[2] - v.v[2]) * n[2], F = Math.min(HOOK.pull / 2, HOOK.stiff / 2 * over) * clamp(1 - (rel - fast) / 2, 0, 1); sum += F * 2 / HOOK.pull; if (!(F > 0)) continue;
      if (ours) { const k = F / o.mass * dt, r = [T[0] - o.p[0], T[1] - o.p[1], T[2] - o.p[2]], up = 0.45, f = [n[0] * F, n[1] * F * up, n[2] * F], I = o.mass * ((o.L || 4) ** 2 + o.rig.w ** 2) / 12; o.v[0] += n[0] * k; o.v[1] += n[1] * k * up; o.v[2] += n[2] * k; o.w[1] += clamp((r[2] * f[0] - r[0] * f[2]) / I * dt, -0.12, 0.12); o.w[0] += clamp((r[1] * f[2] - r[2] * f[1]) / I * dt * 0.35, -0.05, 0.05); o.w[2] += clamp((r[0] * f[1] - r[1] * f[0]) / I * dt * 0.35, -0.05, 0.05); o.bumped = Math.max(o.bumped || 0, 0.1); if (rel > fast + 2) { const b = Math.min(1, dt * 7); o.v[0] -= n[0] * (rel - fast) * b; o.v[2] -= n[2] * (rel - fast) * b; } }
      if (!this.far) { const k = F / mine * dt, to = -(v.v[0] * n[0] + v.v[2] * n[2]); if (to < HOOK.quick) { v.v[0] -= n[0] * k; v.v[2] -= n[2] * k; } }
    }
    return Math.min(1, sum / 2);
  }
  // Sideways, hard: off its line, and round.
  yank() {
    const q = this.line; if (!q || q.st !== "on" || q.yank) return ""; const o = q.o, v = this.v, g = this._gap(o), m = v.m, a = this._way() + this.face, x = Math.cos(a) * m[0] + Math.sin(a) * m[6], z = Math.cos(a) * m[2] + Math.sin(a) * m[8], l = Math.hypot(x, z) || 1, s = this.yankTo || (g.x > 0 ? 1 : 1), k = HOOK.yank * light(o, 1.3) * s; q.yank = 0.32; this.hook = "yanked"; this.tag++; this.ease = 0.14; this.seq ^= 1;
    this._say("cut", { veh: o, kind: "hook", power: 2.2, push: [x / l * k, k * s * 0.28, z / l * k], p: q.tips[0].slice(), at: q.at[0].slice(), dir: [x / l * s, 0.1, z / l * s], move: "yank", hard: 1 }); if (o.w) o.w[1] += s * 1.1 * light(o, 1.2); this.yankTo = -s; return "yank";
  }
  // (a friend's: their lines go to whom they say, or ahead)
  _lines(dt) {
    if (this.mode !== "hook") { if (this.line) this.line = null; return; } const q = this.line || (this.line = { st: "out", o: null, tips: [null, null], at: [null, null], len: HOOK.stand, t: 0 }); q.t += dt; const o = this.state === 3 && this.whose ? this.whose(this.no) : null; if (o) { if (q.o !== o) { q.o = o; q.st = "on"; const g = this._gap(o), w = Math.min(0.5, o.rig.w * 0.3); q.at = [[g.x + (Math.abs(g.x) < 0.5 ? w : 0), 0.2, clamp(g.z, (o.noseZ ?? -2) + 0.1, (o.tailZ ?? 2) - 0.1)], [g.x - (Math.abs(g.x) < 0.5 ? w : 0), 0.2, g.z]]; } this._hold(q); q.taut = 0.7; return; }
    if (this.hook !== "thrown") return; const a = this.yaw, m = this.v.m; for (let l = 0; l < 2; l++) { const f = this.from(l, [0, 0, 0]), d = Math.min(SHAPE.hooks.reach, this.t * HOOK.speed); q.tips[l] = [f[0] + (Math.sin(a) * m[0] - Math.cos(a) * m[6]) * d, Math.max(f[1] - d * 0.14, this.v.p[1] - this.v.cgH + 0.4), f[2] + (Math.sin(a) * m[2] - Math.cos(a) * m[8]) * d]; } q.st = "out";
  }

  // ---------------------------------------------------------------- a rig in his hands
  // How a rig leaves them, m/s in the world: the way he looks, and up.
  fling(P) { const m = this.v.m, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = HURL * Math.min(1, Math.sqrt(3600 / P.mass) + 0.25), x = s * m[0] - c * m[6], z = s * m[2] - c * m[8], l = Math.hypot(x, z) || 1, v = this.v.v; return [x / l * k + v[0] * 0.5, k * 0.3, z / l * k + v[2] * 0.5]; }
  // Where a rig is carried: over his head, its belly on the hands; on the way up first in front.
  hang(o) { const v = this.v, m = v.m, k = clamp(this.t / GRAB.lift, 0, 1), e = this.mode === "throw" ? 1 : k * k * (3 - 2 * k), y = (2.6 + (OVERHEAD - 2.6) * e) + o.cgH - v.cgH, out = 3.4 * (1 - e) + 0.5, s = Math.sin(this.yaw) * out, c = -Math.cos(this.yaw) * out; return [0, 1, 2].map(i => v.p[i] + m[i] * s + m[3 + i] * y + m[6 + i] * c); }
  get teeth() { return this.hang({ cgH: 0.6 }); }
  sub() {}

  // ---------------------------------------------------------------- told to friends
  // Three numbers: which way he looks; what he does, since when, and whom he has (1 held, 2 just thrown, 3 on the hooks) with that one's number; and the weapon, the blow, how far it is charged, the shield and its barrier.
  tell() {
    const st = this.mode === "hold" || this.mode === "throw" ? 1 : this.tossed > 0 ? 2 : this.line && this.line.st === "on" ? 3 : 0, no = st === 1 && this.prey ? this.prey.no || 0 : st === 2 ? Math.max(0, this.threw) : st === 3 && this.line.o ? this.line.o.no || 0 : 0;
    return [this.yaw, MODES.indexOf(this.mode) + 8 * (this.seq + 2 * (clamp(Math.round(this.t * 20), 0, 127) + 128 * (st + 4 * (st ? no : 0)))), IDS.indexOf(this.next || this.weapon) + 8 * (Math.max(0, NAMES.indexOf(this.move)) + 32 * (Math.round(this.charge * 15) + 16 * ((this.key.g && this.guard_ > 0 ? 1 : 0) + 2 * (Math.round(clamp(this.field / SHIELD.holds, 0, 1) * 15) + 16 * ((this.over > 0 ? 1 : 0) + 2 * ((this.held ? 1 : 0) + 2 * (Math.max(0, HOOKS.indexOf(this.hook)) + 5 * this.fit))))))) ];
  }
  hear(a, b, f) {
    this.far = true; this.yaw = wrap(a[0] + wrap(b[0] - a[0]) * f); let n = b[1] || 0; const take = k => { const r = n % k; n = Math.floor(n / k); return r; }, mode = MODES[take(8)] || "rest", seq = take(2), t = take(128) / 20, st = take(4), no = n; n = b[2] || 0; const w = IDS[take(8)] || "cannon", move = NAMES[take(32)], charge = take(16) / 15, g = !!take(2), field = take(16) / 15 * SHIELD.holds, over = !!take(2), held = !!take(2), hook = HOOKS[take(5)] || "", fit = take(3); if (fit !== this.fit) { this.fit = fit; this.tag++; }
    if (w !== this.weapon) { this.weapon = w; this.out = this.met ? 0 : 1; this.tag++; this.ease = 0.2; } this.met = true; if (mode !== this.mode || mode !== "rest" && seq !== this.seq || mode === "swing" && move !== this.move) { this.mode = mode; this.move = move; this.t = t; this.tag++; this.ease = 0.14; this.sent = mode === "swing" && CLIPS[move].emit < t - 0.3; } else if (Math.abs(t - this.t) > 0.4 && !held) this.t = t; if (hook !== this.hook) { this.hook = hook; this.tag++; if (hook === "thrown") this.t = 0; }
    this.seq = seq; this.charge = charge; this.holding = held; this.held = held ? move : ""; this.key.g = g; this.field = field; this.over = over ? 1 : 0; this.high = 0; if (this.state === 1 && st === 2) this._say("tossed", { no }); this.state = st; this.no = no;
  }
  // For the replay of a knockout (js/replay.js): what he is doing, as twelve numbers in a row, and back. k: how far from one picture to the next. The picture's own steps are in `tag`.
  film(o, i) { o[i] = MODES.indexOf(this.mode); o[i + 1] = this.t; o[i + 2] = IDS.indexOf(this.weapon); o[i + 3] = NAMES.indexOf(this.move); o[i + 4] = this.out; o[i + 5] = this.charge; o[i + 6] = this.guard_; o[i + 7] = this.face; o[i + 8] = this.tag % 4096; o[i + 9] = this.held ? 1 : 0; o[i + 10] = this.fit + 3 * Math.max(0, HOOKS.indexOf(this.hook)); o[i + 11] = this.high; }
  unfilm(A, B, i, k) {
    const q = k < 0.5 ? A : B, same = A[i] === B[i] && A[i + 8] === B[i + 8], mix = n => same ? A[i + n] + (B[i + n] - A[i + n]) * k : q[i + n]; this.mode = MODES[q[i]] || "rest"; this.t = mix(1); this.weapon = IDS[q[i + 2]] || "cannon"; this.move = NAMES[q[i + 3]] || ""; this.out = mix(4); this.charge = mix(5); this.guard_ = mix(6); this.face = mix(7); this.tag = q[i + 8]; this.held = q[i + 9] ? this.move : ""; this.fit = q[i + 10] % 3; this.hook = HOOKS[Math.floor(q[i + 10] / 3)]; this.high = mix(11);
  }
}
const HOOKS = ["", "cocked", "thrown", "hauled", "yanked"], PT = [0, 0, 0], P0 = [0, 0, 0], P1 = [0, 0, 0], HAND = [0, 0, 0], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Is a point in a rig's box, grown by r? Where, on the box itself, in the rig's own axes.
export function boxed(o, p, r) {
  const m = o.m, x = p[0] - o.p[0], y = p[1] - o.p[1], z = p[2] - o.p[2], X = x * m[0] + y * m[1] + z * m[2], Y = x * m[3] + y * m[4] + z * m[5], Z = x * m[6] + y * m[7] + z * m[8], w = o.rig.w / 2, lo = 0.15 - o.cgH, hi = o.rig.roof - o.cgH, n = o.noseZ ?? -(o.L || 4) / 2, t = o.tailZ ?? (o.L || 4) / 2;
  if (X < -w - r || X > w + r || Y < lo - r || Y > hi + r || Z < n - r || Z > t + r) return null; return [clamp(X, -w, w), clamp(Y, lo, hi), clamp(Z, n, t)];
}
// What the puppet needs to know, off the tool.
class View { constructor(T) { this.T = T; } get mode() { return this.T.mode; } get t() { return this.T.t; } get weapon() { return this.T.weapon; } get out() { return this.T.out; } get move() { return this.T.move; } get charge() { return this.T.held ? this.T.charge : 0; } get guard() { return this.T.guard_; } get high() { return this.T.high; } get kick() { return this.T.kick; } get hook() { return this.T.hook || "cocked"; } get tag() { return this.T.tag; } get ease() { return this.T.ease; } get threw() { return this.T.threw || this.T.state === 2; } get look() { return this.T.look; } get fit() { return this.T.fit; } }
export { ARMS, LIFTS, REACH };
