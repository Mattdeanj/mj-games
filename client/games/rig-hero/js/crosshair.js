// The driver's side of every weapon that is aimed (the owner, 2026-12-28: "have it aim the same way just a separate button. Have the
// tumbler and Aston have the same attack set up with the crosshairs and button controls"): one round key for each weapon, two at most (the walker has three, his exception; the helicopter fires its rockets for as long as the key is held, as a gun), and the
// two marks on the view. The ring is what the middle of the view is on, the cross is where a round fired now would go. The tank
// (js/cannon.js), and the Tumbler, the Batpod and the DB5 (js/gadgets.js), each hand it a list of what they carry, and it is the
// game's `sight` from then on. A weapon: { id, name, title, press(), mag: it has a magazine, state() -> { text, of, fill 0 to 1, wait } }, the heavier
// one first. `down` is set here
// while its key is held, whichever way: a finger, the keyboard or a controller.
import * as THREE from "../vendor/three.module.min.js";
import { hold, forget } from "./touch.js";

const LAST = [0, 260, 480, 900];      // ms a hit's sign stays, by how much of a hit it was
const CODES = ["KeyF", "KeyR", "KeyB"];      // the lockers' and the sway bar's keys: none of these rigs has either
// Controller buttons. "Let's have them be the weapons, with the lighter of the two weapons on the left bumper, the heavier of the two
// weapons on the right bumper" (the owner, 2026-12-28): the right thumb stays on the stick that aims. With manual shifting on the bumpers
// change gear, so the heavier one goes to the special button and the lighter to the first that has nothing to do on this rig.
const SPARE = ["winch", "sway", "turn", "front", "rear"];
// Aiming with a finger (the owner, 2026-12-28: "trying to drag and move it is a little tricky ... It doesn't always register and it's not very
// intuitive"). The aim goes the way the finger goes, both ways: right is right, down is down. A slow finger places it finely (about as far
// as the finger moved, on a phone), a quick one swings it round, and on a rig it slows down. While a finger is aiming, the rig turning underneath does
// not carry the aim off (Game._camera). One Swipe a finger: the view has one, and so has every weapon's key, so the thumb that fires can aim too.
const YAW = 0.0042, PITCH = 0.0025, SLOW = 0.4, QUICK = 1.7, FAST = 900, STICKY = 0.6, STILL = 7;      // rad a px; how much of it a slow and a quick finger get; quick, px/s; on a rig; and how far a finger on a key slides before it aims, px
export class Swipe {
  constructor(game, still = 0) { this.g = game; this.still = still; this.on = false; this.id = null; }
  down(e) { this.id = e.pointerId; this.x = e.clientX; this.y = e.clientY; this.t = e.timeStamp; this.v = 0; this.on = !this.still; this._count(); }
  move(e) {
    const g = this.g; if (this.id !== e.pointerId) return; const dx = e.clientX - this.x, dy = e.clientY - this.y, far = Math.hypot(dx, dy);
    if (!this.on) { if (far < this.still) return; this.on = true; this._count(); this.x = e.clientX; this.y = e.clientY; this.t = e.timeStamp; return; }
    if (!far) return; const dt = Math.max(0.004, (e.timeStamp - this.t) / 1000), S = g.sight; this.x = e.clientX; this.y = e.clientY; this.t = e.timeStamp;
    this.v += (Math.min(3000, far / dt) - this.v) * Math.min(1, dt * 30); const u = Math.min(1, this.v / FAST), k = (SLOW + (QUICK - SLOW) * u) * (S && S.locked ? STICKY : 1);
    if (!g.canTurn) g.setCamera(0);      // a view that is fixed to the rig cannot aim: back to the one behind it
    g._look_by(dx * YAW * k, dy * PITCH * k);
  }
  up() { this.id = null; this.on = false; this._count(); }
  _count() { const S = this.g.sight; if (S) { if (this.on) S.swipes.add(this); else S.swipes.delete(this); } }
}
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };

export class Crosshair {
  constructor(game, list, { plain = false, work = false } = {}) {      // plain: keys only, nothing is aimed (a bulldozer's blade); work: these are no weapons
    this.g = game; this.list = list; this.plain = plain; this.codes = list.map((w, i) => w.code || CODES[i]); this.v = new THREE.Vector3(); const hud = game.hud, row = this.row = el("div", "fires" + (work ? " work" : "")); this.recs = []; this.mark = { t: -1e9, k: 0 }; this.prey = null; this.gone = new Set(); this.swipes = new Set(); this.stick = false; this.shown = this.locked = false;
    list.forEach((w, i) => {
      const b = w.key = el("button", "nosb fireb" + (i ? " lesser" : ""), "<b></b><i>ready</i>" + (w.mag ? "<em></em>" : "") + "<kbd>" + this.codes[i].slice(3) + "</kbd>"); b.type = "button"; b.firstChild.textContent = w.name; b.title = w.title + " (" + this.codes[i].slice(3) + ")"; b.dataset.id = w.id; w.down = false; w.touch = false;
      const s = new Swipe(game, STILL);      // the finger that fires can slide to aim
      this.recs.push(hold(b, { down: e => { w.touch = true; s.down(e); this.press(i); }, move: e => { if (this.armed) s.move(e); }, up: () => { w.touch = false; s.up(); } }));
      b.onclick = e => { if (!e.detail) this.press(i); };      // (the Enter key on it, or a click with no finger behind it)
      row.prepend(b);      // the heavier ends up at the right, over the gas, as on the bumpers
    });
    if (hud.rounds || hud.nos) row.prepend(hud.rounds || hud.nos); hud.feet.prepend(row);
    this.want = el("div", "gun-want"); this.lay = el("div", "gun-lay"); for (const e of [this.want, this.lay]) { e.setAttribute("aria-hidden", "true"); e.hidden = true; hud.root.append(e); }
    this.tick = el("i", "gun-hit", '<svg viewBox="-14 -14 28 28"><path d="M4 4 8 8M-4 4-8 8M4-4 8-8M-4-4-8-8"/></svg>'); this.want.append(this.tick);
    game.sight = this;
  }
  get live() { const g = this.g; return !(g.paused || g.done || g.busy > 0 || g.race && g.race.holding); }
  // The view is for aiming now (not with Kid controls, nor when watching), and somebody is at it.
  get armed() { return this.shown && !this.plain && !this.g.kid; }
  get aiming() { return this.armed && (this.stick || this.swipes.size > 0); }
  // A round of the driver's own has landed on a rig (js/cannon.js; the owner, 2026-12-29: "a really subtle way to tell you if it's hitting or not ... it just
  // would stay whatever it is when it's a miss"): four short strokes on the diagonals, in the middle of the ring. The shape says it, not the colour, and nothing
  // else ever draws there. k: 1 a round, or a blast close by; 2 a heavy weapon's direct hit; 3 (from _marks) that finished it. While a gun keeps hitting they stay lit and still: no blinking.
  hit(k, veh = null) { if (veh && this.g.pal(veh)) return;
    const m = this.mark, now = performance.now(); if (k >= m.k || now - m.t > LAST[m.k]) { m.k = k; m.t = now; }
    if (veh && k < 3) { const c = this._car(veh); this.prey = { veh, t: now, dead: !c || this.gone.has(c.dmg) }; }      // (the round that finishes it is told of after its damage is done: "dead" is what was already a wreck the picture before)
  }
  _car(veh) { const D = this.g.derby || this.g.harm; return D && D.cars ? D.cars.find(c => c.veh === veh && c.dmg) : null; }
  _marks() {
    const m = this.mark, now = performance.now(), q = this.prey, D = this.g.derby;
    if (q && !q.dead) { if (now - q.t > 3000) this.prey = null; else { const c = this._car(q.veh); if (c && c.dmg.dead) { this.prey = null; if (!D || !c.dmg.last || c.dmg.last === D.me.dmg) this.hit(3); } } }
    const all = D || this.g.harm; if (all && all.cars) for (const c of all.cars) if (c.dmg) { if (c.dmg.dead) this.gone.add(c.dmg); else this.gone.delete(c.dmg); }
    const u = (now - m.t) / LAST[m.k], a = m.k && u < 1 ? Math.min(1, (1 - u) * 1.8) : 0, s = this.tick, o = a.toFixed(2); if (s._o !== o) { s._o = o; s.style.opacity = o; } if (s._k !== m.k) { s._k = m.k; s.dataset.k = m.k; }
  }
  press(i) { const w = this.list[i]; if (w && this.live) w.press(); }
  // A key of the keyboard. True if it is one of these.
  code(c) { const i = this.codes.indexOf(c); if (i < 0) return false; this.press(i); return true; }
  // Which controller button works what: { action: a weapon's number, "nos" for Nitrous, or what the bumpers do on other rigs: "psi"
  // (tire pressure) and "low" (4 Low), where this rig has a button to spare. What finds none is on the rig wheel.
  buttons() {
    const g = this.g, K = g.veh.kit, out = {}, man = g.hud.shifter && g.hud.shifter.on, free = { special: !g.rig.morph, winch: !g.gear.has("winch"), sway: !K.sway, turn: !K.turn, front: !K.fl, rear: !K.rl || K.rlAuto };
    const give = (what, list) => { const a = list.find(q => free[q] && !(q in out)); if (a) out[a] = what; };
    if (man) { give(0, ["special", ...SPARE]); if (this.list[1]) give(1, SPARE); } else { out.up = 0; if (this.list[1]) out.down = 1; } if (this.list[2] && !g.rig.beast) { if (g.walks) out.gas = 2; else give(2, SPARE); }      // (an animal's third and fourth are on the triggers: js/beast-ui.js)

    if (g.gear.has("nitrous") && !g.rig.bot) give("nos", ["special", ...SPARE]); if (!g.veh.tracks) give("psi", ["front", "sway", "turn", "winch"]); if (K.ranges.indexOf("4L") >= 0) give("low", ["rear", "sway", "turn", "winch"]); return out;
  }
  // Once a frame, before the weapons are worked: which are being held.
  update() {
    const g = this.g, I = g.input, P = I && I.pads, on = this.live, B = on && !g.kid && P && P.connected && !P.wheelOpen ? this.buttons() : null;
    this.list.forEach((w, i) => { w.down = on && (w.touch || !g.kid && !!(I && I.keys && I.keys.has(this.codes[i]))); });      // (w.touch: a finger on its key, or on its button in Kid controls, js/kid-moves.js)
    if (B) for (const a in B) if (typeof B[a] === "number" && P.held[a]) this.list[B[a]].down = true;
  }
  // After the camera has moved. aim: the point the view is on ([x, y, z, the rig there or null]), lay: where a round would go; wait: not loaded, off: it cannot turn that far
  draw(aim, lay, { on = true, wait = false, off = false } = {}) {
    const g = this.g; this.row.hidden = !on; this.shown = on; this.locked = !!(on && aim && aim[3]); const busy = this.aiming; if (busy !== this._busy) { this._busy = busy; this.want.classList.toggle("busy", busy); }
    for (const w of this.list) { const b = w.key, s = w.state(), t = s.text || "ready", of = s.of || "", pc = Math.round((s.fill == null ? 1 : s.fill) * 100) + "%";
      if (s.name && b._n !== s.name) { b._n = s.name; b.firstChild.textContent = s.name; } if (b._t !== t) { b._t = t; b.children[1].textContent = t; b.classList.toggle("wait", !!s.wait); b.setAttribute("aria-label", w.title + (s.wait ? ", " + t : w.mag ? ", " + t + " rounds left" : "")); } if (w.mag && b._of !== of) { b._of = of; b.children[2].textContent = of; } if (b._pc !== pc) { b._pc = pc; b.style.setProperty("--fill", pc); } if (b._d !== w.down) { b._d = w.down; b.classList.toggle("down", w.down); } }
    this._marks(); if (!on || !aim || g.paused || g.lookBack) { this.want.hidden = this.lay.hidden = true; return; }
    const W = g.hud.root.clientWidth, H = g.hud.root.clientHeight, put = (e, p) => { const q = this.v.set(p[0], p[1], p[2]).project(g.camera), ok = q.z < 1 && Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97; e.hidden = !ok; if (ok) e.style.transform = "translate(" + ((q.x + 1) / 2 * W).toFixed(1) + "px," + ((1 - q.y) / 2 * H).toFixed(1) + "px)"; };
    put(this.want, aim); const pal = !!aim[3] && g.pal(aim[3]); this.want.classList.toggle("on", !!aim[3] && !pal); this.want.classList.toggle("pal", pal); if (lay) put(this.lay, lay); else this.lay.hidden = true; this.lay.classList.toggle("wait", !!wait); this.want.classList.toggle("off", !!off);
  }
  dispose() { for (const r of this.recs) forget(r); const own = this.g.hud.rounds || this.g.hud.nos; if (own && own.parentNode === this.row) this.g.hud.feet.prepend(own); this.row.remove(); this.want.remove(); this.lay.remove(); if (this.g.sight === this) this.g.sight = null; }
}
