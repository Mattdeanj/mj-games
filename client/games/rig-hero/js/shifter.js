// The shifter: an optional manual mode (Matt: "an optional manual mode where you can shift the gears manually. Like
// the H-pattern shifter ... Clutch will just automatically go ... it should follow whatever type of transmission you
// have ... the amount of gears should be the right amount").
// With the mode on, the gearbox (gearbox.js) changes only when the driver does: it holds a gear to the limiter, bogs in
// one that is too tall, and refuses a change down that would over-rev the engine. The clutch works itself.
// Every rig gets an H gate with its own number of gears (touch a slot, or slide the knob to it) and drives as a manual
// while the mode is on, even the ones built as automatics (Matt: "Pretty much everything else I'd like to actually be a
// manual, even though I know technically a lot of them aren't"). Only a race sequential box (the F1 car, the Batpod)
// keeps a lever that is pushed for the next gear up or down.
// An electric rig has one gear, so it has no shifter.
const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KIND = { manual: "H-pattern manual", auto: "automatic, manual mode", dct: "twin-clutch", seq: "sequential" };

export class Shifter {
  // root: the driving screen. key: the "Manual" key among the gear keys (or null: no gears to change).
  constructor(root, game, key) {
    this.g = game; this.key = key; this.el = null; this._g = -1; this._n = -1;
    const box = game.veh.box; this.box = box;
    if (!box || !box.K) return;
    const el = this.el = $("div", "shifter " + (box.gate ? "gate" : "lever")); el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Shifter, " + box.gears + "-speed " + (box.gate ? KIND.manual : KIND[box.kind] || ""));
    if (box.gate) this._gate(el, box); else this._lever(el, box);
    root.append(el);
    this.set(!!game.settings.manual, true);
  }
  // H gate: odd gears along the top, even along the bottom, a knob that sits in the gear engaged
  _gate(el, box) {
    const N = box.gears, cols = Math.ceil(N / 2); el.style.setProperty("--cols", cols);
    const plate = $("div", "sh-plate"); this.slots = [];
    for (let g = 1; g <= N; g++) { const b = $("button", "sh-slot", String(g)); b.type = "button"; b.dataset.g = g; b.setAttribute("aria-label", "Gear " + g); b.style.gridColumn = Math.ceil(g / 2); b.style.gridRow = g % 2 ? 1 : 3; plate.append(b); this.slots.push(b); }
    // the gate itself: a rail across the middle and a leg to each gear
    for (let c = 1; c <= cols; c++) { const l = $("i", "sh-leg" + (2 * c > N ? " half" : "")); l.style.gridColumn = c; plate.append(l); }
    { const n = $("button", "sh-slot sh-n", "N"); n.type = "button"; n.dataset.g = 0; n.setAttribute("aria-label", "Neutral"); n.style.gridColumn = "1 / -1"; n.style.gridRow = 2; plate.append(n); }
    plate.append($("i", "sh-rail")); this.knob = $("b", "sh-knob"); plate.append(this.knob); el.append(plate);
    const pick = e => { const t = document.elementFromPoint(e.clientX, e.clientY); if (t && t.dataset && t.dataset.g && el.contains(t)) this.to(+t.dataset.g); e.preventDefault(); };
    plate.addEventListener("pointerdown", e => { plate.setPointerCapture(e.pointerId); pick(e); });
    plate.addEventListener("pointermove", e => { if (plate.hasPointerCapture(e.pointerId)) pick(e); });
    plate.addEventListener("contextmenu", e => e.preventDefault());
  }
  // push for the next gear up, pull for the next one down, the gear in the window between
  _lever(el, box) {
    const up = $("button", "sh-step up", "+"), dn = $("button", "sh-step dn", "\u2212"); up.type = dn.type = "button";
    up.setAttribute("aria-label", "Change up"); dn.setAttribute("aria-label", "Change down"); up.title = "Change up (.)"; dn.title = "Change down (,)";
    this.num = $("b", "sh-num", "1"); this.num.setAttribute("aria-live", "off");
    const tap = (b, d) => { b.addEventListener("pointerdown", e => { this.by(d); e.preventDefault(); }); b.addEventListener("contextmenu", e => e.preventDefault()); };
    tap(up, 1); tap(dn, -1); el.append(up, this.num, dn);
  }
  get on() { return !!(this.el && this.box.manual); }
  set(on, quiet) {
    if (!this.el) return;
    if (!on && this.box.g < 1) this.box.g = 1;      // left in neutral: the box takes first again
    this.box.manual = !!on; this.el.hidden = !on; this._g = -2;
    if (this.key) { this.key.setAttribute("aria-pressed", !!on); }
    const g = this.g; g.hud && g.hud.root.classList.toggle("manual-on", !!on);
    if (!quiet) { g.settings.manual = !!on; if (g.app && g.app.persist) g.app.persist();
      if (g.hud) g.hud.say(on ? (this.box.gate ? "Manual: touch a gear on the gate, the middle for neutral." : "Manual: + changes up, \u2212 changes down.") : "The gearbox changes by itself again.", 3); }
  }
  toggle() { if (!this.el) { if (this.g.hud) this.g.hud.say("One gear, nothing to shift.", 2.5); return; } this.set(!this.box.manual); }
  to(g) { if (this.on && g !== this.box.g && !this.box.shiftTo(g)) this._no(); }
  by(d) { if (!this.on) return; const b = this.box; if ((d > 0 && b.g >= b.gears) || (d < 0 && b.g <= 0)) return; if (!b.shiftBy(d)) this._no(); }
  // a change the box refused (it would over-rev the engine): the shifter shakes its head
  _no() { const el = this.el; el.classList.remove("no"); void el.offsetWidth; el.classList.add("no"); if (this.g.hud) this.g.hud.say("Too fast for that gear.", 1.6); }
  frame() {
    if (!this.el || !this.box.manual) return;
    const b = this.box, g = b.rev ? -1 : b.g;
    if (g === this._g) return; this._g = g;
    if (this.slots) { this.slots.forEach((s, i) => s.classList.toggle("in", i + 1 === g));
      const cols = Math.ceil(b.gears / 2), c = g > 0 ? (this._c = Math.ceil(g / 2)) : this._c || 1; this.knob.style.left = ((c - 0.5) / cols * 100) + "%"; this.knob.style.top = g < 1 ? "50%" : g % 2 ? "17%" : "83%"; this.knob.textContent = g > 0 ? "" : g ? "R" : "N"; }
    else this.num.textContent = g > 0 ? String(g) : g ? "R" : "N";
  }
  dispose() { if (this.el) this.el.remove(); }
}
