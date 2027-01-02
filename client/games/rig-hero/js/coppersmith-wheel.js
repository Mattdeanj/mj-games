// The Coppersmith's controls (the owner, 2027-01-01: "I do not want eight permanent weapon buttons cluttering the screen", and "make sure it makes sense on the phone and
// controller"). Four keys, in the sight's own list (js/crosshair.js), so the phone, the keyboard, the controller and Kid controls all have them with nothing written twice:
//   the weapon (F, right trigger)      tap again and again for a combination, hold it to charge a heavy one
//   the guard (G, left trigger)        for as long as it is held
//   the second thing (R, right bumper) what it is depends on the weapon and on the moment: Punch, Smash, Spin, Grab, Throw. Held, it ends in a grab
//   the weapons (T, left bumper)       a tap is the next one; held, the wheel opens: point and let go. 1 to 8 pick one straight away
// B (X on a controller) always grabs, and throws what is held.
// What the weapons are and do is not here: js/coppersmith-weapons.js and js/coppersmith-combat.js.
import { ARMS, IDS, ARM } from "./coppersmith-weapons.js";

const OPENS = 0.24, FLICK = 20, STAYS = 5, LINGER = 1.4, TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x;      // s its key is held before the wheel opens; px a finger slides to point; s an open wheel waits for a tap; s a child's tap on Block lasts
const S = (d, w = "") => '<svg viewBox="0 0 48 48" aria-hidden="true">' + (d ? '<path d="' + d + '"/>' : "") + (w ? '<path class="w" d="' + w + '"/>' : "") + "</svg>";
// One picture a weapon, and one for each thing the keys can do. Drawn here.
export const ARM_ICONS = {
  cannon: S("M4 17h20v-3h6v4h13v12H30v4h-6v-3H4z", "M36 18v12M10 17v14"),
  fists: S("M9 17c0-4 5-5 7-2 1-4 7-4 8 0 1-4 7-4 8 0 2-3 8-2 8 3v10c0 8-6 13-15 13S9 36 9 28z", "M13 10V4M21 9V3M29 9V3M37 11V5"),
  axe: S("M25 6c11 1 18 8 18 17s-7 16-18 17c4-5 5-9 5-12h-5V18h5c0-3-1-7-5-12z", "M25 23H5M5 19v8"),
  blades: S("M8 42L5 36 32 5l4 9zM40 42l3-6L26 17l-3 4z", "M4 30l10 9M44 30l-10 9"),
  broad: S("M24 2l6 6-2 25h-8L18 8z", "M11 34h26M24 34v10M20 45h8M24 9v20"),
  hooks: S("", "M5 43L19 29M16 26c8-14 22-10 22-1 0 6-7 7-9 2M26 44l9-9M15 13c5-10 18-10 20-3"),
  energy: S("M34 4l9-1-1 9-24 24-8-8z", "M7 29l12 12M11 37l-6 6M30 22c5 0 9 3 12 8M22 31c5 1 8 5 9 11"),
  shield: S("M24 3l17 6v13c0 11-7 19-17 23C14 41 7 33 7 22V9z", "M24 10v28M13 20h22"),
};
const DOES = { straight: "punch", jab: "punch", smash: "smash", spin: "spin", thrust: "thrust", wave: "wave", grab: "grab", throw: "toss", yank: "yank", guard: "shield" };
export const DOES_ICONS = { thrust: S("M26 10l18 14-18 14v-9H4V19h22z"), wave: S("M14 4c22 8 22 32 0 40 10-12 10-28 0-40zM32 10c12 7 12 21 0 28 5-9 5-19 0-28z"), yank: S("M22 10L4 24l18 14v-9h8c8 0 11 4 13 11 2-14-4-21-13-21h-8z") };
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };

export class Arms {
  // cannon: js/cannon.js, whose round the first weapon fires
  constructor(game, cannon) { this.g = game; this.cannon = cannon; this.wheel = null; this.t = 0; this.on = false; this.block = 0; this.grabs = 0; this.at = null; this._move = e => { if (e.pointerType === "mouse" && this.wheel && !this.wheel.stay) this._slide(e.movementX || 0, e.movementY || 0); }; addEventListener("pointermove", this._move); }
  get T() { return this.g.veh.tool; }
  // May he fight now? The same as for the cannon: not before the start, not when he is a wreck, not in the middle of a change.
  get may() { const g = this.g, v = g.veh; if (!this.T || g.paused || g.done || g.busy > 0 || v.form && v.form.k !== v.form.to) return false; const D = (g.derby || g.harm || {}).me; return !(D && D.dmg && D.dmg.dead || g.derby && g.derby.state !== "run"); }

  // ---------------------------------------------------------------- the four keys
  list() {
    const cool = (T, id) => T.cool[id] > 0 ? T.cool[id] : 0;
    return [
      { id: "strike", name: "Cannon", code: "KeyF", title: "Use the weapon that is out. Hold it to charge a heavy one", press: () => this.strike(), state: () => {
        const T = this.T; if (!T) return {}; const a = ARM[T.next || T.weapon], id = a.id; let s = { name: a.a, icon: id };
        if (id === "cannon") { const G = this.g.veh.gun, w = G ? G.load : 0; return { ...s, wait: w > 0, text: w > 0 ? Math.ceil(w) + "s" : "ready", fill: 1 - w / this.cannon.wait }; }
        if (T.held) return { ...s, text: T.charge >= 1 ? "full" : "charging", fill: T.charge }; if (T.next || T.out < 1 && T.mode === "rest") return { ...s, wait: true, text: "drawing", fill: T.out }; if (id === "hooks" && cool(T, "hooks")) return { ...s, wait: true, text: Math.ceil(T.cool.hooks) + "s", fill: 1 - Math.min(1, T.cool.hooks / 1.5) }; return s; } },
      { id: "guard", name: "Block", code: "KeyG", title: "Raise the shield, for as long as it is held", press: () => this.guard(), state: () => {
        const T = this.T; if (!T) return {}; const top = T.holds, over = T.over > 0; return T.canGuard ? { name: "Block", icon: "shield", wait: over, text: over ? "steel" : T.guard_ > 0.5 ? "up" : "ready", fill: over ? 0 : T.field / top } : { name: "Parry", icon: "shield", text: T.guard_ > 0.5 ? "up" : "ready" }; } },
      { id: "second", name: "Punch", code: "KeyR", title: "The weapon's other move. Hold it to finish with a grab", press: () => this.second(), state: () => {
        const T = this.T; if (!T) return {}; const s = T.second, w = cool(T, s.id), o = { name: s.name, icon: DOES[s.id] || "punch" }; if (s.id === "throw") return { ...o, text: "holding", fill: Math.max(0, 1 - T.t / 5) }; if (s.id === "grab") { const near = !T.busy && this.cannon.reach; return { ...o, text: near ? "in reach" : "no one", wait: !near }; } return w ? { ...o, wait: true, text: Math.ceil(w) + "s", fill: 1 - w / T.waits(s.id) } : o; } },
      { id: "arms", name: "Weapon", code: "KeyT", title: "Tap for the next weapon, hold for all of them", once: true, press: () => this.begin(), slide: { down: e => { this.at = { x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" }; }, move: e => { if (this.at) this._point(e.clientX - this.at.x, e.clientY - this.at.y); } }, state: () => {
        const T = this.T; if (!T) return {}; const a = T.now; return { name: a.name === "Energy sword" ? "Energy" : a.name === "Broadsword" ? "Broad" : a.name, icon: a.id, text: IDS.indexOf(a.id) + 1 + " of " + ARMS.length, face: a.id }; } },
    ];
  }
  // Keys of the keyboard that are not on the screen: grab, and the eight numbers.
  code(c) {
    if (c === "KeyB") { this.grab(); return true; } const n = /^Digit([1-8])$/.exec(c); if (!n || c === "Digit8" && this.g.heist && this.g.heist.chase) { if (this.wheel && /^Arrow/.test(c)) return true; return false; }
    if (this.may) this.take(IDS[n[1] - 1], true); this.used = true; this._shut(); return true;
  }
  _no() { this.g.sound.click(); }
  strike() {
    const T = this.T; if (!this.may) return; if (T.weapon === "cannon" && !T.next) { if (T.mode === "hold") return void T.scoop(); const kid = this.g.kid; if (kid && T._pick && T._pick(4.4, 1.3)) { T.punch(); return; } if (T.mode !== "rest") return; return this.cannon.press(); } T.press("a");
  }
  second() { if (!this.may) return; const T = this.T; if (T.second.id === "throw" || T.second.id === "grab") return void (T.scoop() || T.busy || this._no()); T.press("b"); this.grabs = 0; }
  grab() { if (this.may && !this.T.scoop() && this.T.wait > 0.3) this._no(); }
  guard() { if (this.may) { this.block = this.g.kid ? LINGER : 0; if (!this.said) { this.said = 1; if (!this.g.kid) this.g.hud.tip("The shield stops what comes from in front. Hit with a one-handed weapon from behind it.", 4); } } }
  // A weapon by name. again: the same one once more is the next way to wear it (the twin blades have three).
  take(id, again) { const T = this.T, was = T.now.id; if (!T.pick(id, again)) return; if (id !== was) { this.g.feel.tap(0.25); if (this.g.input.pads) this.g.input.pads.pulse(0.18, 60); } }

  // ---------------------------------------------------------------- the weapons key: a tap, or the wheel
  begin() { if (!this.may || this.on) return; if (this.wheel) return this._shut(); this.on = true; this.t = 0; this.used = false; }
  // Once a frame, after the sight knows which keys are down. w: the list
  step(dt, w) {
    const T = this.T; if (!T) return; T.easy = !!this.g.kid; const [a, g, b, k] = w, may = this.may; if (T.key.a && !a.down) T.lift("a"); if (T.key.b && !b.down) T.lift("b"); if (this.block > 0) this.block -= dt; T.key.g = may && (g.down || this.block > 0);
    // the second key kept down: when the blow is over he takes hold of whoever is there
    if (may && b.down && T.key.b) { this.grabs += dt; if (this.grabs > 0.42 && !(T.wait > 0) && (T.mode === "rest" || T.mode === "swing" && T.past) && T.within) { if (T.mode === "swing") T.ease_(); if (T.scoop()) this.grabs = -9; } } else this.grabs = 0;
    if (this.on) { this.t += dt; if (!k.down || !may) { this.on = false; this.at = k.touch ? this.at : null; if (this.wheel) { const i = this.wheel.pick; if (may && i >= 0) { this.take(IDS[i], true); this._shut(); } else if (may && this.wheel.touch) { this.wheel.stay = STAYS; this.wheel.root.classList.add("stay"); } else this._shut(); } else if (may && !this.used) { T.cycle(1); this.g.feel.tap(0.25); this._name(); } } else if (!this.wheel && this.t > OPENS && !this.g.kid && !this.used) this._open(); }
    const W = this.wheel; if (!W) return; if (!may) return this._shut(); if (W.stay) { if ((W.stay -= dt) <= 0) return this._shut(); } const P = this.g.input.pads, K = this.g.input.keys;
    if (P && P.pad && !W.touch) { const x = P.pad.axes[2] || 0, y = P.pad.axes[3] || 0; if (Math.hypot(x, y) > 0.5) this._aim(x, y); } const x = (K.has("ArrowRight") ? 1 : 0) - (K.has("ArrowLeft") ? 1 : 0), y = (K.has("ArrowDown") ? 1 : 0) - (K.has("ArrowUp") ? 1 : 0); if (x || y) this._aim(x, y);
  }
  // Says what has come out, for a moment: with a tap the wheel never shows.
  _name() { const a = this.T.now; this.g.hud.say(a.name, 1.1); }
  _slide(x, y) { const W = this.wheel; W.x = clamp(W.x + x, -70, 70); W.y = clamp(W.y + y, -70, 70); if (Math.hypot(W.x, W.y) > FLICK) this._aim(W.x, W.y); }
  _point(x, y) { const far = Math.hypot(x, y); if (!this.on) return; if (!this.wheel && far > 14 && !this.g.kid) this._open(); if (this.wheel) { if (far > FLICK) this._aim(x, y); else this._mark(-1); const k = Math.min(1, 52 / (far || 1)); this.wheel.nub.style.transform = "translate(" + (x * k).toFixed(1) + "px," + (y * k).toFixed(1) + "px)"; } }
  _aim(x, y) { const n = IDS.length, k = Math.round(Math.atan2(x, -y) / TAU * n); this._mark((k % n + n) % n); }
  _mark(i) { const W = this.wheel; if (W.pick === i) return; if (W.items[W.pick]) W.items[W.pick].classList.remove("aimed"); W.pick = i; if (W.items[i]) { W.items[i].classList.add("aimed"); this.g.feel.tap(0.12); } const T = this.T, a = ARMS[i] || T.now; W.mid.textContent = a.name; W.sub.textContent = i < 0 ? "" : a.id === "blades" && T.weapon === "blades" ? "Worn another way" : a.a + " / " + a.b; }
  _open() {
    const g = this.g, T = this.T, touch = !!(this.at && this.at.touch), root = el("div", "arms-wheel" + (touch ? " touch" : "")), ring = el("div", "aw-ring"), mid = el("b"), sub = el("span"), nub = el("i", "aw-nub"), c = el("div", "aw-mid"); root.setAttribute("role", "menu"); root.setAttribute("aria-label", "Weapons"); c.append(mid, sub); ring.append(nub, c); root.append(ring);
    const items = ARMS.map((a, i) => { const q = i / ARMS.length * TAU, b = el("button", "aw-item" + (a.id === T.now.id ? " now" : ""), ARM_ICONS[a.id] + "<u>" + (i + 1) + "</u>"); b.type = "button"; b.setAttribute("role", "menuitem"); b.setAttribute("aria-label", a.name); b.style.setProperty("--x", Math.sin(q).toFixed(4)); b.style.setProperty("--y", (-Math.cos(q)).toFixed(4)); b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); if (this.may) this.take(a.id, true); this._shut(); }; ring.append(b); return b; });
    // by the thumb that opened it, and all of it on the screen; for anything else in the middle
    const W = innerWidth, H = innerHeight, R = Math.min(W, H) < 480 ? 142 : 172; root.style.setProperty("--r", R + "px"); if (touch) { ring.style.left = clamp(this.at.x, R + 8, Math.max(R + 8, W - R - 8)) + "px"; ring.style.top = clamp(this.at.y - 40, R + 8, Math.max(R + 8, H - R - 8)) + "px"; } document.body.append(root);
    this.wheel = { root, items, nub, mid, sub, pick: -1, x: 0, y: 0, touch, stay: 0 }; this.wheel.pick = -2; this._mark(-1); const P = g.input.pads; if (P) P.wheelOpen = true; root.onpointerdown = () => this._shut(); g.sight.wheel = this.wheel;
  }
  _shut() { const W = this.wheel; if (!W) return; this.wheel = null; this.on = false; W.root.remove(); const P = this.g.input.pads; if (P) P.wheelOpen = false; if (this.g.sight) this.g.sight.wheel = null; }
  dispose() { this._shut(); removeEventListener("pointermove", this._move); if (this.T) { this.T.key.a = this.T.key.b = this.T.key.g = false; } }
}
