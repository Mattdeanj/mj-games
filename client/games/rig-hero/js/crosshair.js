// The driver's side of every weapon that is aimed (the owner, 2026-12-28: "have it aim the same way just a separate button. Have the
// tumbler and Aston have the same attack set up with the crosshairs and button controls"): one round key for each weapon, two at most (the walker has three, his exception), and the
// two marks on the view. The ring is what the middle of the view is on, the cross is where a round fired now would go. The tank
// (js/cannon.js), and the Tumbler, the Batpod and the DB5 (js/gadgets.js), each hand it a list of what they carry, and it is the
// game's `sight` from then on. A weapon: { id, name, title, press(), mag: it has a magazine, state() -> { text, of, fill 0 to 1, wait } }, the heavier
// one first. `down` is set here
// while its key is held, whichever way: a finger, the keyboard or a controller.
import * as THREE from "../vendor/three.module.min.js";
import { hold, forget } from "./touch.js";

const CODES = ["KeyF", "KeyR", "KeyB"], LETTERS = ["F", "R", "B"];      // the lockers' and the sway bar's keys: none of these rigs has either
// Controller buttons. "Let's have them be the weapons, with the lighter of the two weapons on the left bumper, the heavier of the two
// weapons on the right bumper" (the owner, 2026-12-28): the right thumb stays on the stick that aims. With manual shifting on the bumpers
// change gear, so the heavier one goes to the special button and the lighter to the first that has nothing to do on this rig.
const SPARE = ["winch", "sway", "turn", "front", "rear"];
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };

export class Crosshair {
  constructor(game, list) {
    this.g = game; this.list = list; this.v = new THREE.Vector3(); const hud = game.hud, row = this.row = el("div", "fires"); this.recs = [];
    list.forEach((w, i) => {
      const b = w.key = el("button", "nosb fireb" + (i ? " lesser" : ""), "<b></b><i>ready</i>" + (w.mag ? "<em></em>" : "") + "<kbd>" + LETTERS[i] + "</kbd>"); b.type = "button"; b.firstChild.textContent = w.name; b.title = w.title + " (" + LETTERS[i] + ")"; b.dataset.id = w.id; w.down = false; w.touch = false;
      this.recs.push(hold(b, { down: () => { w.touch = true; this.press(i); }, move() {}, up: () => { w.touch = false; } }));
      b.onclick = e => { if (!e.detail) this.press(i); };      // (the Enter key on it, or a click with no finger behind it)
      row.prepend(b);      // the heavier ends up at the right, over the gas, as on the bumpers
    });
    if (hud.nos) row.prepend(hud.nos); hud.feet.prepend(row);
    this.want = el("div", "gun-want"); this.lay = el("div", "gun-lay"); for (const e of [this.want, this.lay]) { e.setAttribute("aria-hidden", "true"); e.hidden = true; hud.root.append(e); }
    game.sight = this;
  }
  get live() { const g = this.g; return !(g.paused || g.done || g.busy > 0 || g.race && g.race.holding); }
  press(i) { const w = this.list[i]; if (w && this.live) w.press(); }
  // A key of the keyboard. True if it is one of these.
  code(c) { const i = CODES.indexOf(c); if (i < 0 || i >= this.list.length) return false; this.press(i); return true; }
  // Which controller button works what: { action: a weapon's number, "nos" for Nitrous, or what the bumpers do on other rigs: "psi"
  // (tire pressure) and "low" (4 Low), where this rig has a button to spare. What finds none is on the rig wheel.
  buttons() {
    const g = this.g, K = g.veh.kit, out = {}, man = g.hud.shifter && g.hud.shifter.on, free = { special: true, winch: !g.gear.has("winch"), sway: !K.sway, turn: !K.turn, front: !K.fl, rear: !K.rl || K.rlAuto };
    const give = (what, list) => { const a = list.find(q => free[q] && !(q in out)); if (a) out[a] = what; };
    if (man) { give(0, ["special", ...SPARE]); if (this.list[1]) give(1, SPARE); } else { out.up = 0; if (this.list[1]) out.down = 1; } if (this.list[2]) { if (g.walks) out.gas = 2; else give(2, SPARE); }
    if (g.gear.has("nitrous")) give("nos", ["special", ...SPARE]); if (!g.veh.tracks) give("psi", ["front", "sway", "turn", "winch"]); if (K.ranges.indexOf("4L") >= 0) give("low", ["rear", "sway", "turn", "winch"]); return out;
  }
  // Once a frame, before the weapons are worked: which are being held.
  update() {
    const g = this.g, I = g.input, P = I && I.pads, on = this.live && !g.kid, B = on && P && P.connected && !P.wheelOpen ? this.buttons() : null;
    this.list.forEach((w, i) => { w.down = on && (w.touch || !!(I && I.keys && I.keys.has(CODES[i]))); }); if (B) for (const a in B) if (typeof B[a] === "number" && P.held[a]) this.list[B[a]].down = true;
  }
  // After the camera has moved. aim: the point the view is on ([x, y, z, the rig there or null]), lay: where a round would go; wait: not loaded, off: it cannot turn that far
  draw(aim, lay, { on = true, wait = false, off = false } = {}) {
    const g = this.g; this.row.hidden = !on;
    for (const w of this.list) { const b = w.key, s = w.state(), t = s.text || "ready", of = s.of || "", pc = Math.round((s.fill == null ? 1 : s.fill) * 100) + "%";
      if (b._t !== t) { b._t = t; b.children[1].textContent = t; b.classList.toggle("wait", !!s.wait); b.setAttribute("aria-label", w.title + (s.wait ? ", " + t : w.mag ? ", " + t + " rounds left" : "")); } if (w.mag && b._of !== of) { b._of = of; b.children[2].textContent = of; } if (b._pc !== pc) { b._pc = pc; b.style.setProperty("--fill", pc); } if (b._d !== w.down) { b._d = w.down; b.classList.toggle("down", w.down); } }
    if (!on || !aim || g.paused || g.lookBack) { this.want.hidden = this.lay.hidden = true; return; }
    const W = g.hud.root.clientWidth, H = g.hud.root.clientHeight, put = (e, p) => { const q = this.v.set(p[0], p[1], p[2]).project(g.camera), ok = q.z < 1 && Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97; e.hidden = !ok; if (ok) e.style.transform = "translate(" + ((q.x + 1) / 2 * W).toFixed(1) + "px," + ((1 - q.y) / 2 * H).toFixed(1) + "px)"; };
    put(this.want, aim); this.want.classList.toggle("on", !!aim[3]); put(this.lay, lay); this.lay.classList.toggle("wait", !!wait); this.want.classList.toggle("off", !!off);
  }
  dispose() { for (const r of this.recs) forget(r); if (this.g.hud.nos && this.g.hud.nos.parentNode === this.row) this.g.hud.feet.prepend(this.g.hud.nos); this.row.remove(); this.want.remove(); this.lay.remove(); if (this.g.sight === this) this.g.sight = null; }
}
