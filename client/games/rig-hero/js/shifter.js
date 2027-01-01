// The shifter: an optional manual mode (Matt: "an optional manual mode where you can shift the gears manually. Like
// the H-pattern shifter ... Clutch will just automatically go ... it should follow whatever type of transmission you
// have ... the amount of gears should be the right amount").
// With the mode on, the gearbox (gearbox.js) changes only when the driver does: it holds a gear to the limiter, bogs in
// one that is too tall, and brakes the rig hard on the engine after a change down at too high a speed. The clutch
// works itself.
// Every rig gets an H gate with its own number of gears (touch a slot, or slide the knob to it) and drives as a manual
// while the mode is on, even the ones built as automatics (Matt: "Pretty much everything else I'd like to actually be a
// manual, even though I know technically a lot of them aren't"). The middle of the gate is neutral and the last slot
// reverse. Only a race sequential box (the F1 car, the Batpod) keeps a lever that is pushed for the next gear up or
// down: below first is neutral, below that reverse.
// An electric rig has one gear, so it has no shifter.
// Also here: the rev readout that every rig has in either mode (Matt: "a rev readout all the time for everything"): the
// gear and a rev bar along the bottom of the gauges, in the same box as the wheels (Matt: "incorporate it into the
// bottom part of that menu", the one that reads out wheel slip).
const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KIND = { manual: "H-pattern manual", auto: "automatic, manual mode", dct: "twin-clutch", seq: "sequential" };

export class Shifter {
  // root: the driving screen. key: the "Manual" key among the gear keys (or null: no gears to change).
  // stack: the left stack of controls, which the shifter joins. gauges: the box the rev readout sits at the bottom of.
  constructor(root, game, key, stack, gauges) {
    this.g = game; this.key = key; this.root = root; this.stack = stack || root; this.el = null; this._g = -9;
    // the rev readout: the gear, and a bar that turns red near the redline and flashes on the limiter
    const rv = this.revs = $("div", "revs"); rv.setAttribute("role", "img"); rv.setAttribute("aria-label", "Revs");
    this.rvGear = $("b", "", "1"); const bar = $("span", "revs-bar"); this.rvFill = $("i"); bar.append(this.rvFill, $("u")); rv.append(this.rvGear, bar); (gauges || root).append(rv);
    this._rw = ""; this._rg = ""; this._rc = "";
    this._build(!!game.settings.manual);
  }
  _build(on) {
    if (this.el) this.el.remove(); this.el = null; this.slots = null; this.num = null;
    const box = this.box = this.g.veh.box; if (box && box.gate) box.fit(this.fitN || 0);
    if (!box || !box.K) { this.g.input.stick = null; return; }
    const el = this.el = $("div", "shifter " + (box.gate ? "gate" : "lever")); el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Shifter, " + box.gears + "-speed " + (box.gate ? KIND.manual : KIND[box.kind] || ""));
    if (box.gate) this._gate(el, box); else this._lever(el, box);
    this.stack.prepend(el);
    this.set(on, true);
  }
  // H gate: odd gears along the top, even along the bottom, reverse in the last slot, neutral across the middle, and a
  // knob that sits in the gear engaged
  _gate(el, box) {
    const N = box.gears, cols = this.cols = Math.ceil((N + 1) / 2); el.style.setProperty("--cols", cols);
    const plate = $("div", "sh-plate"); this.slots = [];
    const slot = (g, label, name, col, top) => { const b = $("button", "sh-slot " + (top ? "top" : "bot"), label); b.type = "button"; b.dataset.g = g; b.setAttribute("aria-label", name); b.style.gridColumn = col; b.style.gridRow = top ? 1 : 3; plate.append(b); this.slots.push(b); };
    for (let g = 1; g <= N; g++) slot(g, String(g), "Gear " + g, Math.ceil(g / 2), g % 2 === 1);
    slot(-1, "R", "Reverse", cols, false);
    { const n = $("button", "sh-slot sh-n", "N"); n.type = "button"; n.dataset.g = 0; n.setAttribute("aria-label", "Neutral"); n.style.gridColumn = "1 / -1"; n.style.gridRow = 2; plate.append(n); }
    // the gate itself: a rail across the middle and a leg to each gear (the last column has only reverse when the gears are even)
    for (let c = 1; c <= cols; c++) { const l = $("i", "sh-leg" + (2 * c - 1 > N ? " low" : "")); l.style.gridColumn = c; plate.append(l); }
    plate.append($("i", "sh-rail")); this.knob = $("b", "sh-knob"); plate.append(this.knob); el.append(plate);
    const pick = e => { const t = document.elementFromPoint(e.clientX, e.clientY); if (t && t.dataset && t.dataset.g != null && el.contains(t)) this.to(+t.dataset.g); e.preventDefault(); };
    plate.addEventListener("pointerdown", e => { plate.setPointerCapture(e.pointerId); pick(e); });
    plate.addEventListener("pointermove", e => { if (plate.hasPointerCapture(e.pointerId)) pick(e); });
    plate.addEventListener("contextmenu", e => e.preventDefault());
  }
  // push for the next gear up, pull for the next one down, the gear in the window between
  _lever(el, box) {
    const up = $("button", "sh-step up", "+"), dn = $("button", "sh-step dn", "\u2212"); up.type = dn.type = "button";
    up.setAttribute("aria-label", "Change up"); dn.setAttribute("aria-label", "Change down: below first is neutral, then reverse"); up.title = "Change up (.)"; dn.title = "Change down (,)";
    this.num = $("b", "sh-num", "1"); this.num.setAttribute("aria-live", "off");
    const tap = (b, d) => { b.addEventListener("pointerdown", e => { this.by(d); e.preventDefault(); }); b.addEventListener("contextmenu", e => e.preventDefault()); };
    tap(up, 1); tap(dn, -1); el.append(up, this.num, dn);
  }
  // A real lever with n gears (rim-drive.js): the gate on the screen has as many. 0: the rig's own.
  lever(n) { if (n === (this.fitN || 0)) return; this.fitN = n; if (this.box && this.box.gate && this.box.fit(n)) this._build(!!this.box.manual); }
  get on() { return !!(this.el && this.box.manual); }
  set(on, quiet) {
    if (!this.el) return;
    const g = this.g, b = this.box;
    if (!on && b.g < 1) { b.g = 1; b.rev = false; g.input.reverse = false; }      // left in neutral or reverse: the box takes first again
    b.manual = !!on; this.el.hidden = !on; this._g = -9; g.input.stick = on ? b : null;
    if (this.key) { this.key.setAttribute("aria-pressed", !!on); }
    this.root.classList.toggle("manual-on", !!on);
    if (!quiet) { g.settings.manual = !!on; if (g.app && g.app.persist) g.app.persist();
      if (g.hud) g.hud.say(on ? (b.gate ? "Manual: touch a gear on the gate, the middle for neutral." : "Manual: + changes up, \u2212 changes down.") : "The gearbox changes by itself again.", 3); }
  }
  toggle() { if (!this.el) { if (this.g.hud) this.g.hud.say("One gear, nothing to shift.", 2.5); return; } this.set(!this.box.manual); }
  to(g) { if (this.on && g !== this.box.g && !this.box.shiftTo(g)) this._no(); }
  by(d) { if (!this.on) return; const b = this.box; if ((d > 0 && b.g >= b.gears) || (d < 0 && b.g <= -1)) return; if (!b.shiftBy(d)) this._no(); }
  // a change the box refused (reverse, or out of it, while still rolling): the shifter shakes its head
  _no() { const el = this.el; el.classList.remove("no"); void el.offsetWidth; el.classList.add("no"); if (this.g.hud) this.g.hud.say("Stop first.", 1.6); }
  frame() {
    const v = this.g.veh, b = v.box;
    if (b !== this.box) this._build(!!(this.box && this.box.manual));      // the rig became another (the Batpod and back): its own shifter
    // the rev readout
    { const man = b && b.manual, rev = man ? b.g < 0 : this.g.inp && this.g.inp.reverse, x = Math.max(0, Math.min(1, v.rpm || 0));
      const lab = rev ? "R" : v.ev ? "D" : man ? (b.g > 0 ? String(b.g) : "N") : String(v.gearNo), w = (x * 100).toFixed(0) + "%", c = x >= 0.985 && !v.ev ? "lim" : x > 0.9 && !v.ev ? "red" : "";
      if (lab !== this._rg) { this._rg = lab; this.rvGear.textContent = lab; }
      if (w !== this._rw) { this._rw = w; this.rvFill.style.width = w; }
      if (c !== this._rc) { this._rc = c; this.revs.className = "revs " + c; } }
    if (!this.el || !b.manual) return;
    const g = b.g;
    if (g === this._g) return; this._g = g;
    if (this.slots) { this.slots.forEach(s => s.classList.toggle("in", +s.dataset.g === g));
      const cols = this.cols, c = g > 0 ? (this._c = Math.ceil(g / 2)) : g < 0 ? (this._c = cols) : this._c || 1; this.knob.style.left = ((c - 0.5) / cols * 100) + "%"; this.knob.style.top = g === 0 ? "50%" : g > 0 && g % 2 ? "17%" : "83%"; this.knob.textContent = g ? "" : "N"; }
    else this.num.textContent = g > 0 ? String(g) : g ? "R" : "N";
  }
  dispose() { if (this.el) this.el.remove(); this.revs.remove(); if (this.g.input.stick === this.box) this.g.input.stick = null; }
}
