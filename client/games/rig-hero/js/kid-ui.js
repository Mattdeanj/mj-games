// Kid controls on the screen (the driving help itself is js/kid.js). Everything the driving screen normally shows is put away.
// What is left: the left and right half of the screen steer, one big Go button, a horn, a Fly button on a rig that can fly, and a small Menu key for the grown-up.
// With a controller the same picture is the prompts: each control wears the buttons that work it (gamepad.js, kidPad).
// Steering can be by tilting the phone or tablet instead (Settings, "Kid steering"); touching a side still works then.
import { RIDERS } from "./rider-data.js";
import { hold, forget, onRelease } from "./touch.js";
import { KidHelp } from "./kid.js";
import { labelsFor, spoken } from "./gamepad.js";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const WAIT = 1.6, MAX_HORN = 2.5;                       // seconds before it first sets off; the longest one press of the horn sounds
const KID_HOLD = 1.2;                                   // seconds the controller's menu button is held for the menu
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
    this.help = new KidHelp(w, v, { others, line: g.city ? g.city.raceLine() : null, free: !!play || !!g.arena, solid }); this.help.moved(g.s);
    this._ui();
  }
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
    if (this.g.rig.cannon) { horn.setAttribute("aria-label", "Fire the cannon"); horn.classList.add("boom"); horn.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3l5 12 12-5-5 12 9 6-12 3 2 13-11-8-11 8 2-13-12-3 9-6-5-12 12 5z"/></svg>'; }
    const ride = this.g.rig.beast && RIDERS[this.g.rig.id]; if (ride) { horn.setAttribute("aria-label", ride.words.kid); horn.innerHTML = this.g.rig.id === "cowboy" ? '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="w" d="M24 5c10 0 18 4 18 10s-8 10-18 10S6 21 6 15 14 5 24 5zM24 25c-9 3-2 8-9 11-5 2-9 3-9 7"/></svg>' : '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3l6 14 15 1-11.500 10 3.500 15L24 35l-13 8 3.500-15L3 18l15-1z"/></svg>'; }
    else if (this.g.rig.ranger) { horn.setAttribute("aria-label", "Shoot the laser"); horn.classList.add("boom"); horn.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 20h22v9H5z"/><path class="w" d="M32 24.500h12M31 16l7-5M31 33l7 5"/></svg>'; }
    if (this.g.rig.beast) { horn.setAttribute("aria-label", "Bite or roar"); horn.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 14h36l-4 8-4-5-4 6-4-6-4 6-4-6-4 5z"/><path d="M9 36h30l-3-8-4 5-4-6-4 6-4-6-4 6-4-5z"/></svg>'; } else if (this.g.veh.tool) { horn.setAttribute("aria-label", this.g.rig.blade ? "Raise or lower the blade" : "Dig, then dump"); horn.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 12h32l-3 17c-1 7-6 11-13 11S12 36 11 29z"/><path class="w" d="M12 12l3-7M24 12V5M36 12l-3-7"/></svg>'; }
    press(horn, () => this.horn(true), () => this.horn(false)); press(go, () => { t.gas = 1; }, () => { t.gas = 0; });
    row.append(horn, go); this.flies = false; this.keys = { horn, go };
    if (g.gadgets && g.gadgets.canFly || g.rig.ranger) {      // held: up it goes. Let go: it floats down (KidHelp.fly)
      const fly = el("button", "kid-btn kid-fly"); fly.type = "button"; fly.setAttribute("aria-label", "Fly up"); fly.innerHTML = '<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M7 26 24 7l17 19"/></svg><span>Fly</span>';
      this.flies = true; this.keys.fly = fly; press(fly, () => { this.up = true; }, () => { this.up = false; }); row.append(fly); row.classList.add("three");
    }
    pad.append(row);
    const menu = el("button", "key key-small kid-menu", "Menu"); menu.type = "button"; this.keys.menu = menu; menu.onclick = () => g.togglePause(); pad.append(menu);
    this._off = onRelease(() => { sides.length = 0; this.up = false; this.menuT = 0; this.horn(false); });
    root.append(pad); root.classList.add("is-kid");
    if (g.settings.kidSteer === "tilt" && tilt.can() && !tilt._on) { this._ask = () => { tilt.ask(); }; addEventListener("click", this._ask, { once: true }); if (!DeviceOrientationEvent.requestPermission) tilt.ask(); }      // the permission is for one visit: ask again at the first tap
  }
  // ---------------------------------------------------------------- a controller
  // What is held down on it: the horn and the menu here, Go and the steering come in through Input like any other pad's.
  // The control on the screen lights up with the button, so a child sees which is which.
  _pad(dt) {
    const p = this.pads, k = p && p.small, K = this.keys, lit = (e, on) => { if (e && e._pad !== on) { e._pad = on; e.classList.toggle("lit", on); } };
    this._prompts();
    const horn = !!k && (k.horn || k.fly && !this.flies); if (horn !== !!this._padHorn) { this._padHorn = horn; this.horn(horn); }
    lit(K.horn, horn); lit(K.go, !!k && k.go); lit(K.fly, !!k && k.fly); lit(this.l, !!k && k.steer < -0.2); lit(this.r, !!k && k.steer > 0.2);
    // held, and counted from a press made while driving: the press that closed the menu does not open it again
    if (!k || !k.menu) { this.menuT = 0; this.menuUp = true; } else if (this.menuUp) this.menuT = (this.menuT || 0) + dt;
    const f = Math.min(1, (this.menuT || 0) / KID_HOLD); if (f !== this._mf) { this._mf = f; K.menu.style.setProperty("--k", (f * 100).toFixed(0) + "%"); }
    if (f >= 1) { this.menuT = 0; this.menuUp = false; this.g.togglePause(); }
  }
  // The buttons, in the controller's own signs, on the controls they work. Off again when the screen is touched.
  _prompts() {
    const p = this.pads, on = !!(p && p.connected && document.body.classList.contains("pad")), key = on ? p.type : ""; if (key === this._pk) return; this._pk = key;
    for (const e of this.el.querySelectorAll(".kid-signs")) e.remove(); this.el.classList.toggle("on-pad", on); this.keys.menu.textContent = "Menu"; if (!on) return;
    const N = labelsFor(p.type), put = (e, list, face) => { if (!e) return; const s = el("span", "kid-signs"); for (const i of list) { const c = el("i", "kid-sign" + (i < 4 ? " face " + p.type + i : ""), N[i]); c.setAttribute("aria-label", spoken(N[i])); s.append(c); } e.append(s); };
    put(this.keys.go, [0, 7]); put(this.keys.horn, [1]); put(this.keys.fly, [3]);
    for (const e of [this.l, this.r]) { const s = el("span", "kid-signs"), i = el("i", "kid-sign stick"); i.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle class="k" cx="' + (e === this.l ? 14.5 : 25.5) + '" cy="20" r="5.5"/></svg>'; s.append(i); e.append(s); }
    this.keys.menu.textContent = "Hold " + N[9];
  }
  // (a tank has no horn worth the name: its key fires the cannon)
  horn(on) { if (this.g.rig.ranger) { if (this.g.sling) this.g.sling.trigger = on; return; } const gun = this.g.cannon; if (gun && gun.mine) { if (on) gun.press(); return; } if (this.g.rig.beast) { if (on) this.g.hunt.act(); return; } if (this.g.veh.tool) { if (on) this.g.digs.scoop(); return; } clearTimeout(this._ht); this.g.sound.horn(on); if (on) this._ht = setTimeout(() => this.g.sound.horn(false), MAX_HORN * 1000); }
  toot() { this.horn(true); if (this.g.cannon && this.g.cannon.mine || this.g.veh.tool) return; clearTimeout(this._ht); this._ht = setTimeout(() => this.g.sound.horn(false), 450); }
  // ---------------------------------------------------------------- driving
  // Before anything else reads the controls each frame. Returns what the rig is given.
  step(dt, inp) {
    const g = this.g, v = g.veh, H = this.help; this._pad(dt); if (g.paused || g.done || g.busy > 0) return inp;
    if (g.settings.kidSteer === "tilt" && tilt.live && !g.input.touch.steer && Math.abs(inp.steer) < 0.05) inp = Object.assign({}, inp, { steer: tilt.value });
    // the brake only stops it (it never backs up under a child), and what is the handbrake otherwise (Space, a pad's lower button) is Go
    g.input.reverse = false; g.input.holdBrake = 0; if (inp.handbrake || inp.reverse) inp = Object.assign({}, inp, { drive: inp.handbrake ? 1 : 0, brake: inp.handbrake ? 0 : 1, handbrake: false, reverse: false });
    if (this.wait > 0) { this.wait -= dt; return Object.assign({}, inp, { drive: 0, brake: 1, reverse: false, climb: 0 }); }
    // the space ranger walks and flies himself (js/ranger-play.js): there is no wheel to hold straight
    if (g.rig.ranger) { const small = this.pads && this.pads.small; this.lift = this.up || !!(small && small.fly) || inp.climb > 0.6; return inp; }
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
    const held = !!(g.race && g.race.holding) || !!v.man || v.stalled > 0;
    const out = H.step(dt, inp, held); out.climb = 0;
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
      if (wet) P.reset();
      else { const o = {}; let x = v.p[0], z = v.p[2]; if (why === "stuck") { w.nearestOnPath(x, z); w.pathAt(w.ns, o); if (w.nd > 1) { x = o.x; z = o.z; } } P._put(x, z, v.heading());
        let hd = v.heading(), best = -1; for (let k = 0; k < 8; k++) { const h = v.heading() + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4, c = H._clear(h, 14); if (c > best + 0.5) { best = c; hd = h; } } P._put(x, z, hd); }
    } else {
      if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
      const s = H.s, ob = w.obstacles.find(q => s > q.s0 - 8 && s < q.s1 + 2); this.here = Math.abs(s - this.last) < 14 ? this.here + 1 : 0; this.last = s;
      if (ob) g.obHelp = true;
      const past = why === "stuck" || this.here > 0;
      g._spawn(Math.min(w.length - 10, past ? (ob ? ob.s1 + 4 : s + 10) : Math.max(0, s - 1)), false, past ? 1 : 0);
    }
    H.moved(g.s); this.wait = 0.6; g.hud.sync(); g.sound.click();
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
    const g = this.g; if (this.pads) { this.pads.kid = false; this.pads.small = null; } this.horn(false); this._off(); if (this._ask) removeEventListener("click", this._ask); for (const h of this.holds) forget(h); this.el.remove(); g.hud.root.classList.remove("is-kid");
    const t = g.input.touch; t.steer = t.gas = 0;
    if (!g.gone && g.veh) { g._aids(g.veh); if (g.hud.shifter && g.settings.manual) g.hud.shifter.set(true, true); g.hud.sync(); }
  }
}
