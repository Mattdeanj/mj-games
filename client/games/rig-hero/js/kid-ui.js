// Kid controls on the screen (the driving help itself is js/kid.js). Everything the driving screen normally shows is put away.
// What is left: the left and right half of the screen steer, one big Go button, a horn, a Fly button on a rig that can fly, a button for each thing the rig
// can do (kid-moves.js: weapons, bites, buckets, gadgets, webs), and a small Menu key for the grown-up.
// With a controller the same picture is the prompts: each control wears the buttons that work it (gamepad.js, kidPad).
// Steering can be by tilting the phone or tablet instead (Settings, "Kid steering"); touching a side still works then.
import { hold, forget, onRelease } from "./touch.js";
import { KidHelp } from "./kid.js";
import { KidSling, KidRanger } from "./kid-sling.js";
import { ICONS, movesOf, formKey, aim } from "./kid-moves.js";
import { KidClimb } from "./kid-climb.js";
import { KID_KEYS, labelsFor, spoken } from "./gamepad.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const WAIT = 1.6, MAX_HORN = 2.5;                       // seconds before it first sets off; the longest one press of the horn sounds
const CROWD = 6;                                        // with this many moves there is no room for a horn too
const PAD = [1, 2, 5, 4, 3, 12, 13, 10, 11], PAD_SLING = [[6, 7], [2], [1], [5], [3], [4]];      // the controller buttons the moves are on, in order; Kestrel's, each of his own
const FLOAT = 4.5, FLOAT_AFTER = 1.2;                   // a helicopter with neither Up nor Go held: how low it comes down by itself, m, and after how long, s
const TILT_FREE = 4, TILT_FULL = 26;                    // degrees of tilt that do nothing, and that are a full turn

// How far the device is turned like a steering wheel, -1 (left) to 1 (right), however far back it is held.
// beta, gamma: a deviceorientation event's; screen: which way up the picture is drawn, degrees.
export function tiltSteer(beta, gamma, screen = 0) {
  const r = Math.PI / 180, b = beta * r, g = gamma * r, a = screen * r, ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b);      // which way is up, across and along the device
  const t = Math.asin(Math.max(-1, Math.min(1, -(ux * Math.cos(a) - uy * Math.sin(a))))) / r, m = Math.abs(t);
  return m < TILT_FREE ? 0 : Math.sign(t) * Math.min(1, (m - TILT_FREE) / (TILT_FULL - TILT_FREE));
}
// The device's tilt, listened to only while it is wanted. An iPhone or iPad asks its owner first, and only from a tap.
export const tilt = {
  value: 0, live: false, _on: false,
  _read: e => { if (e.beta == null || e.gamma == null) return; tilt.live = true; const s = screen.orientation && screen.orientation.angle != null ? screen.orientation.angle : window.orientation || 0; tilt.value = tiltSteer(e.beta, e.gamma, s); },
  can: () => typeof DeviceOrientationEvent !== "undefined" && matchMedia("(pointer: coarse)").matches,
  // call from a tap. Resolves to whether it may listen (not whether the device has the sensor: `live` says that).
  async ask() {
    if (!tilt.can()) return false;
    try { if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== "granted") return false; } catch (e) { return false; }
    if (!tilt._on) { tilt._on = true; addEventListener("deviceorientation", tilt._read); } return true;
  },
  stop() { if (tilt._on) removeEventListener("deviceorientation", tilt._read); tilt._on = false; tilt.live = false; tilt.value = 0; },
};

export class Kid {
  constructor(game) {
    this.pads = game.input.pads || null; if (this.pads) this.pads.kid = true;
    const g = this.g = game, w = g.world, v = g.veh, play = g.play, all = [];
    this.wait = WAIT; this.last = -99; this.here = 0;
    // whatever a grown-up left running is put back: the shifter, trail control, turn assist, a winch line, a strap
    if (g.hud.shifter) g.hud.shifter.set(false, true); v.crawl = false; v.winch = null; g.aim = false; if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
    v.aidMode = 0; v.turnAssist = false; this.up = false;
    // what is in the way: race rivals, the convoy rig, friends, a city's cars
    const others = () => { all.length = 0; if (g.race && g.race.cars) all.push(...g.race.cars); if (g.net) { for (const r of g.remotes.values()) if (r && r.seen) all.push(r); } else if (g.convoy && g.convoy.veh) all.push(g.convoy); const T = g.city && g.city.traffic; if (T) all.push(...T.along(this.help.w)); return all; };
    const R = g.rig.w * 0.55 + 0.3, solid = play ? (x, z) => (play.blocked && play.blocked(x, z, R)) || (play.solid || []).some(q => Math.hypot(q[0] - x, q[1] - z) < R + q[2]) : g.arena ? (x, z) => g.arena.out(x, z) > -2.5 : null;
    this._help = () => { const v = g.veh, line = g.city ? g.city.raceLine() : null, free = !!play || !!g.arena; this.help = g.sling ? new (g.rig.ranger ? KidRanger : KidSling)(w, v, { line, free, city: !!g.city }) : new KidHelp(w, v, { others, line, free, solid, water: !!play, tight: play && play.tight ? (x, z) => play.tight(x, z) : null }); this.help.moved(g.s); };
    this.ask = {}; this._help(); this.climb = KidClimb.can(g) ? new KidClimb(this) : null; this._ui();
  }
  // Who the guns, the turret and the arm mean (js/cannon.js asks): a child does not aim.
  aim(wide) { return aim(this.g, wide); }
  // ---------------------------------------------------------------- the screen
  _ui() {
    const g = this.g, root = g.hud.root, t = g.input.touch, pad = this.el = el("div", "kidpad"); this.holds = [];
    const press = (e, down, up) => { const h = hold(e, { down: () => { e.classList.add("down"); down(); }, move: () => {}, up: () => { e.classList.remove("down"); up(); } }); this.holds.push(h); return e; };
    // the newest finger decides, and lifting it goes back to the other side if that is still held
    const sides = [], steer = () => { t.steer = sides.length ? sides[sides.length - 1] : 0; }, off = q => { const i = sides.indexOf(q); if (i >= 0) sides.splice(i, 1); steer(); };
    for (const [q, cls, name, d] of [[-1, "l", "Steer left", "M32 8 12 28l20 20"], [1, "r", "Steer right", "M16 8l20 20-20 20"]]) {
      const b = el("div", "kid-side " + cls); b.setAttribute("role", "button"); b.setAttribute("aria-label", name); b.innerHTML = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="' + d + '"/></svg>';
      this[cls] = b; pad.append(press(b, () => { off(q); sides.push(q); steer(); }, () => off(q)));
    }
    const row = el("div", "kid-row"), horn = el("button", "kid-btn kid-horn"), go = el("button", "kid-btn kid-go", "Go"); horn.type = go.type = "button";
    horn.setAttribute("aria-label", "Horn"); go.setAttribute("aria-label", "Go faster");
    horn.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 19h9l17-9v28l-17-9H6z"/><path class="w" d="M37 17c3 4 3 10 0 14M41 12c6 7 6 17 0 24"/></svg>';
    this.moves = movesOf(g); this.form = formKey(g);
    const own = g.sling || g.rig.cannon || g.rig.beast || g.veh.tool || g.rig.bot, full = own && this.moves.length || this.moves.length >= CROWD;      // (a tank has no horn worth the name)
    press(horn, () => this.horn(true), () => this.horn(false)); press(go, () => { t.gas = 1; }, () => { t.gas = 0; });
    if (!full) row.append(horn); row.append(go); this.flies = false; this.keys = { horn: full ? null : horn, go };
    this.lifts = !!(g.rig.tracks && g.rig.tracks.rotor || g.veh.tracks && g.veh.tracks.rotor);      // (a helicopter)
    if (this.lifts || g.gadgets && g.gadgets.canFly || g.rig.ranger) {      // held: up it goes. Let go: it floats down (KidHelp.fly)
      const fly = el("button", "kid-btn kid-fly"); fly.type = "button"; fly.setAttribute("aria-label", "Fly up"); fly.innerHTML = '<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M7 26 24 7l17 19"/></svg><span>Fly</span>';
      this.flies = true; this.keys.fly = fly; press(fly, () => { this.up = true; }, () => { this.up = false; }); row.append(fly); row.classList.add("three");
      if (this.lifts) { fly.lastChild.textContent = "Up"; }
    }
    // what it can do: above Go on a phone held upright, either side of it on a wide screen
    const dock = el("div", "kid-dock"), half = Math.ceil(this.moves.length / 2), L = el("div", "kid-moves"), R = el("div", "kid-moves"), n = this.moves.length; dock.dataset.n = n; dock.style.setProperty("--n", n < 5 ? n : n < 7 || n === 9 ? 3 : 4);
    this.moves.forEach((m, i) => {
      const b = m.el = el("button", "kid-btn kid-move"); b.type = "button"; b.dataset.id = m.id; b.innerHTML = (ICONS[m.icon || m.id] || ICONS.other) + "<span></span>"; b.lastChild.textContent = m.word = m.name; b.setAttribute("aria-label", m.name); m.by = new Set(); m.t = m.again = 0;
      press(b, () => this.hit(i, "touch"), () => this.lift(i, "touch")); (i < half ? L : R).append(b);
    });
    if (n) { dock.append(L, row, R); pad.append(dock); } else pad.append(row);
    this._signs();
    const menu = el("button", "key key-small kid-menu", "Menu"); menu.type = "button"; this.keys.menu = menu; menu.onclick = () => g.togglePause(); pad.append(menu);
    this._off = onRelease(() => { sides.length = 0; this.up = false; this.horn(false); this.moves.forEach((m, i) => this.lift(i)); });
    root.append(pad); root.classList.add("is-kid");
    if (g.settings.kidSteer === "tilt" && tilt.can() && !tilt._on) { this._ask = () => { tilt.ask(); }; addEventListener("click", this._ask, { once: true }); if (!DeviceOrientationEvent.requestPermission) tilt.ask(); }      // the permission is for one visit: ask again at the first tap
  }
  _away() { this.moves.forEach((m, i) => { this.lift(i); if (m.tick) m.tick(9); }); this._off(); if (this._ask) removeEventListener("click", this._ask); this._ask = null; for (const h of this.holds) forget(h); this.el.remove(); }
  // It is another rig now (a truck that stood up, a car that let its bike out): other moves, and other legs.
  _again() { const t = this.g.input.touch; this.horn(false); this._away(); t.steer = t.gas = 0; this.ask = {}; this._pk = undefined; if (this.help.v !== this.g.veh) this._help(); this._ui(); }
  // ---------------------------------------------------------------- what it can do
  // A move's button goes down, and up again, under a finger, a controller's button or a key (`by`).
  hit(i, by) { const m = this.moves[i], g = this.g; if (!m || g.paused || g.done) return; const first = !m.by.size; m.by.add(by); if (!first) return; m.t = 0; m.again = m.auto || 0; m.down(); m.el.classList.add("on"); }
  lift(i, by) { const m = this.moves[i]; if (!m || !m.by.size) return; if (by) m.by.delete(by); else m.by.clear(); if (m.by.size) return; if (m.up) m.up(m.t); m.el.classList.remove("on"); }
  _moves(dt) {
    const K = this.g.input.keys; this.moves.forEach((m, i) => {
      const key = i < 9 && K.has("Digit" + (i + 1)); if (key !== !!m.key) { m.key = key; if (key) this.hit(i, "key"); else this.lift(i, "key"); }
      if (m.by.size) { m.t += dt; if (m.again && m.t >= m.again) { m.again = m.t + m.auto; m.down(); } } if (m.tick) m.tick(dt);      // (held: again and again)
      const s = m.state ? m.state() : {}, e = m.el, name = s.name || m.name, f = Math.round(100 * (s.fill == null ? s.wait ? 0 : 1 : Math.max(0, Math.min(1, s.fill))));
      if (s.icon && m.pic !== s.icon && ICONS[s.icon]) { m.pic = s.icon; const o = e.querySelector("svg"), t = document.createElement("template"); t.innerHTML = ICONS[s.icon]; o.replaceWith(t.content.firstChild); }      // (a button whose job changes: the Coppersmith's)
      if (m.word !== name) { e.querySelector("span").textContent = m.word = name; e.setAttribute("aria-label", name); } if (m.wait !== !!s.wait) { m.wait = !!s.wait; e.classList.toggle("wait", m.wait); } if (m.live !== !!s.on) { m.live = !!s.on; e.classList.toggle("live", m.live); } if (m.f !== f) { m.f = f; e.style.setProperty("--f", f + "%"); }
    });
  }
  // ---------------------------------------------------------------- a controller
  // Which of its buttons works what. The triggers and the lower button stay Go, except for Kestrel, whose triggers are his webs, as they are for a grown-up.
  _signs() {
    const n = this.moves.length, sling = !!this.g.sling && !this.g.rig.ranger, free = PAD.filter(b => !(this.flies && KID_KEYS.fly.includes(b))); this.on = this.moves.map((m, i) => sling ? PAD_SLING[i] : free[i] === undefined ? [] : [free[i]]);
    const used = new Set(this.on.flat()); this.goes = sling ? [0] : KID_KEYS.go; this.toots = [...KID_KEYS.horn, ...KID_KEYS.fly].filter(b => !used.has(b) && !(this.flies && KID_KEYS.fly.includes(b))); if (this.pads) this.pads.kidGo = this.goes;
  }
  // What is held down on it: the horn and the menu here, Go and the steering come in through Input like any other pad's.
  // The control on the screen lights up with the button, so a child sees which is which.
  _pad(dt) {
    const p = this.pads, k = p && p.small, K = this.keys, lit = (e, on) => { if (e && e._pad !== on) { e._pad = on; e.classList.toggle("lit", on); } };
    this._prompts();
    if (k && !k.on) k.on = () => false; this.moves.forEach((m, i) => { const on = !!k && this.on[i].some(k.on); if (on !== !!m.pad) { m.pad = on; if (on) this.hit(i, "pad"); else this.lift(i, "pad"); lit(m.el, on); } });      // (a spare button is the horn, or the first thing it can do)
    const horn = !!k && this.toots.some(k.on); if (horn !== !!this._padHorn) { this._padHorn = horn; this.horn(horn); }
    lit(K.horn, horn); lit(K.go, !!k && k.go); lit(K.fly, !!k && k.fly); lit(this.l, !!k && k.steer < -0.2); lit(this.r, !!k && k.steer > 0.2);
  }
  // The buttons, in the controller's own signs, on the controls they work. Off again when the screen is touched.
  _prompts() {
    const p = this.pads, on = !!(p && p.connected && document.body.classList.contains("pad")), key = on ? p.type : ""; if (key === this._pk) return; this._pk = key;
    for (const e of this.el.querySelectorAll(".kid-signs")) e.remove(); this.el.classList.toggle("on-pad", on); this.keys.menu.textContent = "Menu"; if (!on) return;
    const N = labelsFor(p.type), put = (e, list, face) => { if (!e) return; const s = el("span", "kid-signs"); for (const i of list) { const c = el("i", "kid-sign" + (i < 4 ? " face " + p.type + i : ""), N[i]); c.setAttribute("aria-label", spoken(N[i])); s.append(c); } e.append(s); };
    put(this.keys.go, this.goes.length > 1 ? [0, 7] : this.goes); put(this.keys.horn, this.toots.slice(0, 1)); put(this.keys.fly, [3]); this.moves.forEach((m, i) => put(m.el, this.on[i].slice(-1)));
    for (const e of [this.l, this.r]) { const s = el("span", "kid-signs"), i = el("i", "kid-sign stick"); i.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle class="k" cx="' + (e === this.l ? 14.5 : 25.5) + '" cy="20" r="5.5"/></svg>'; s.append(i); e.append(s); }
    this.keys.menu.textContent = N[9].length > 1 ? N[9] : "Menu " + N[9];
  }
  // (with no horn on the screen, what would sound it does the first of its moves)
  horn(on) { if (!this.keys.horn && this.moves.length) { if (on) this.hit(0, "horn"); else this.lift(0, "horn"); return; } clearTimeout(this._ht); this.g.sound.horn(on); if (on) this._ht = setTimeout(() => this.g.sound.horn(false), MAX_HORN * 1000); }
  toot() { this.horn(true); clearTimeout(this._ht); this._ht = setTimeout(() => this.horn(false), 450); }
  // ---------------------------------------------------------------- driving
  // Before anything else reads the controls each frame. Returns what the rig is given.
  step(dt, inp) {
    if (formKey(this.g) !== this.form) this._again(); const g = this.g, v = g.veh, H = this.help; this._pad(dt); this._moves(dt); if (g.paused || g.done || g.busy > 0) return inp;
    if (g.settings.kidSteer === "tilt" && tilt.live && !g.input.touch.steer && Math.abs(inp.steer) < 0.05) inp = Object.assign({}, inp, { steer: tilt.value });
    // the brake only stops it (it never backs up under a child), and what is the handbrake otherwise (Space, a pad's lower button) is Go
    g.input.reverse = false; g.input.holdBrake = 0; if (inp.handbrake || inp.reverse) inp = Object.assign({}, inp, { drive: inp.handbrake ? 1 : 0, brake: inp.handbrake ? 0 : 1, handbrake: false, reverse: false });
    if (this.wait > 0) { this.wait -= dt; return Object.assign({}, inp, { drive: 0, brake: 1, reverse: false, climb: 0 }); }
    if (g.sling) {
      const out = H.step(dt, inp, !!(g.race && g.race.holding), this.ask, this.up || !!(this.pads && this.pads.small && this.pads.small.fly) || inp.climb > 0.6); if (H.why) { this._lift(H.why); return Object.assign({}, inp, { drive: 0, brake: 1, steer: 0, way: { x: 0, y: 0 } }); } return out;
    }
    if (g.gadgets && g.gadgets.tj && g.gadgets.tj.state !== "idle") { this.jumped = true; return Object.assign({}, inp, { drive: 0, brake: 0, steer: 0, reverse: false, climb: 0 }); } if (this.jumped) { this.jumped = false; H.moved(g.s); }      // (the DeLorean is between two years)
    // flying: the button, or the controller's top button, or up on the keys. Not from a start line, and not off its side
    const G = g.gadgets, small = this.pads && this.pads.small, up = this.up || !!(small && small.fly) || inp.climb > 0.6;
    if (G && G.canFly) {
      if (up && !v.man && v.upY > 0.6 && !(g.race && g.race.holding) && !(v.stalled > 0)) { if ((this.upT = (this.upT || 0) + dt) > (this.up ? 0 : 0.25)) { G.set("fly", false); G.use("fly"); } } else this.upT = 0;
      if (v.man && v.man.hover) {
        const out = H.fly(dt, inp, up); if (H.land) G.use("fly");
        if (H.why) { this._lift(H.why); return Object.assign({}, out, { drive: 0, brake: 1, steer: 0, climb: 0 }); }
        return out;
      }
    }
    if (this.climb) { const out = this.climb.step(dt, inp); if (out) return out; }      // (up a building, or on the way to one)
    const held = !!(g.race && g.race.holding) || !!v.man || v.stalled > 0;
    const out = H.step(dt, inp, held); out.climb = 0;
    if (this.lifts) { if (up || out.drive > 0.5 && inp.drive > 0.1) this.restT = FLOAT_AFTER; else this.restT = (this.restT || 0) - dt; if (up) out.climb = 1; else if (this.restT <= 0 && v.tracks.up && v.tracks.clear > FLOAT) out.climb = -0.5; }
    if (H.why) { this._lift(H.why); return Object.assign({}, out, { drive: 0, brake: 1, steer: 0, reverse: false }); }
    if (g.drag && g.s > g.world.length - 60) { g._spawn(0); H.moved(g.s); this.wait = WAIT; }      // the end of the strip: round again
    return out;
  }
  // Set down again. Stuck, or over twice in one place: past it. Never a cost, never a question.
  _lift(why) {
    const g = this.g, H = this.help, w = g.world, v = g.veh; g.resets++; if (v.man) { v.man = null; g.gadgets.set("fly", false); }
    if (g.arena) { g.arena.upright(); if (why === "stuck") this._toOpen(g.arena); }
    else if (g.play) {
      const P = g.play, wet = w.waterDepth(v.p[0], v.p[2], w.height(v.p[0], v.p[2])) > 0.8;
      const dry = H.shore && H.shore[0];      // (the bank it went in from, if that is not far above or below)
      if (wet && dry && Math.abs(w.height(dry[0], dry[1]) - v.p[1]) < 6) { P._put(dry[0], dry[1], v.heading()); this._clearest(P, dry[0], dry[1]); }
      else if (wet) P.reset();
      else { const o = {}; let x = v.p[0], z = v.p[2]; if (why === "stuck") { w.nearestOnPath(x, z); w.pathAt(w.ns, o); if (w.nd > 1) { x = o.x; z = o.z; } } P._put(x, z, v.heading()); this._clearest(P, x, z); }
    } else {
      if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
      const s = H.s, ob = w.obstacles.find(q => s > q.s0 - 8 && s < q.s1 + 2); this.here = Math.abs(s - this.last) < 14 ? this.here + 1 : 0; this.last = s;
      if (ob) g.obHelp = true;
      const past = why === "stuck" || this.here > 0;
      g._spawn(Math.min(w.length - 10, past ? (ob ? ob.s1 + 4 : s + 10) : Math.max(0, s - 1)), false, past ? 1 : 0);
    }
    H.moved(g.s); this.wait = 0.6; g.hud.sync(); g.sound.click();
  }
  // Turned to face the clearest way there, and never the water.
  _clearest(P, x, z) {
    const H = this.help, v = this.g.veh, was = H.wade; H.wade = false; let hd = v.heading(), best = -1;
    for (let k = 0; k < 8; k++) { const h = v.heading() + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4, c = H._clear(h, 14); if (c > best + 0.5) { best = c; hd = h; } } H.wade = was; P._put(x, z, hd);
  }
  // Stuck between the arena's cars and ramps, back on its wheels in the same place is stuck again, for good: over to the nearest open floor, facing the clearest way.
  _toOpen(A) {
    const g = this.g, H = this.help, v = g.veh, x0 = v.p[0], z0 = v.p[2], hd = v.heading(), v0 = v.p.slice(); let best = null;
    look: for (const r of [0, 6, 10, 15, 21, 28]) for (let k = 0; k < (r ? 8 : 1); k++) {
      const x = x0 + Math.cos(k * Math.PI / 4) * r, z = z0 + Math.sin(k * Math.PI / 4) * r;
      if (A.out(x, z) > -6 || [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].some(([a, b]) => A.add(x + a, z + b) > 0.25)) continue;
      v.p[0] = x; v.p[2] = z; v.p[1] = g.world.height(x, z) + v.cgH;
      for (let j = 0; j < 8; j++) { const h = hd + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI / 4, c = H._clear(h, 24); if (!best || c > best.c + 0.5) best = { x, z, h, c }; if (c >= 23.5) break look; }
    }
    v.p[0] = v0[0]; v.p[1] = v0[1]; v.p[2] = v0[2]; if (!best) return;
    v.place(best.x, best.z, best.h); for (let i = 0; i < 60; i++) v.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }); v.events.length = 0; g.camYaw = v.heading();
  }
  dispose() {
    const g = this.g; if (this.pads) { this.pads.kid = false; this.pads.kidGo = undefined; this.pads.small = null; } this.horn(false); this._away(); g.hud.root.classList.remove("is-kid");
    const t = g.input.touch; t.steer = t.gas = 0;
    if (!g.gone && g.veh) { g._aids(g.veh); if (g.hud.shifter && g.settings.manual) g.hud.shifter.set(true, true); g.hud.sync(); }
  }
}
