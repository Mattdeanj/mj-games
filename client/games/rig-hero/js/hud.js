// The driving screen's controls and readouts: the rig card (as in Mud, Steel, and Glory), gear keys, gauges, touch pedals.
import { MODES, TERRAIN_NAMES, SURFACES } from "./surfaces.js";
import { PRESSURES, GEAR_BY_ID } from "./rigs.js";

const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const key = (label, title, kbd) => { const b = $("button", "key"); b.type = "button"; b.innerHTML = "<span></span>" + (kbd ? "<kbd>" + kbd + "</kbd>" : ""); b.firstChild.textContent = label; if (title) b.title = title; return b; };
export const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + String(s).padStart(2, "0"); };

// gear you can use from the driver's seat: [id, label, key]
const ACTIONS = [["winch", "Winch", "X"], ["traction-boards", "Boards", "V"], ["shovel", "Dig", "H"], ["spare-tire", "Spare", ""], ["zip-ties", "Zip ties", ""], ["rooftop-tent", "Camp", ""], ["drone-survey", "Drone", ""]];

export class Hud {
  constructor(root, game) {
    this.root = root; this.g = game; root.innerHTML = ""; root.hidden = false;
    const touch = matchMedia("(pointer: coarse)").matches;
    root.classList.toggle("touch", touch);
    // --- top: trail, stage, progress, time, damage
    const top = $("div", "hud-top");
    const tb = $("div", "panel trailbox");
    this.name = $("div", "t-name", game.world.meta.name);
    this.stage = $("div", "t-stage");
    this.bar = $("div", "t-bar"); this.fill = $("i"); this.bar.append(this.fill);
    const L = game.world.length;
    game.world.meta.stages.forEach((st, i) => { const tk = $("b", "tick t-" + st.terrain); tk.style.left = (st.s0 / L * 100) + "%"; tk.style.width = ((st.s1 - st.s0) / L * 100) + "%"; tk.title = "Stage " + (i + 1) + ": " + TERRAIN_NAMES[st.terrain]; this.bar.append(tk); });
    tb.append(this.name, this.stage, this.bar);
    const stats = $("div", "panel stats");
    this.time = $("div", "s-time", "0:00"); this.time.setAttribute("aria-label", "Time");
    const dm = $("div", "s-dmg"); dm.append($("span", null, "Damage")); this.dmgBar = $("div", "meter"); this.dmgFill = $("i"); this.dmgBar.append(this.dmgFill); dm.append(this.dmgBar);
    this.dmgBar.setAttribute("role", "img");
    this.pts = $("div", "s-pts", "0 pts");
    stats.append(this.time, this.pts, dm);
    this.pause = key("Menu", "Pause", "Esc"); this.pause.classList.add("key-small", "pause"); this.pause.onclick = () => game.togglePause();
    top.append(tb, stats, this.pause); root.append(top);
    // --- hints
    this.hint = $("div", "hint"); this.hint.setAttribute("role", "status"); root.append(this.hint);
    this.banner = $("div", "banner"); root.append(this.banner);
    // --- gauges
    const tele = $("div", "panel tele");
    this.speed = $("div", "speed", "0"); this.unit = $("div", "unit", game.settings.units === "km" ? "km/h" : "mph");
    this.range = $("div", "range", "4H"); this.rpm = $("div", "rpm"); this.rpmFill = $("i"); this.rpm.append(this.rpmFill);
    this.tilt = $("div", "tilt"); this.tilt.innerHTML = "<span class='pitch'></span><span class='roll'></span>";
    this.tires = $("div", "tires"); this.tires.setAttribute("role", "img");
    this.tireEls = [0, 1, 2, 3].map(() => { const t = $("i"); this.tires.append(t); return t; });
    this.axF = $("u", "ax f"); this.axR = $("u", "ax r"); this.tires.append(this.axF, this.axR);
    this.ground = $("div", "ground");
    const sp = $("div", "spd"); sp.append(this.speed, this.unit);
    tele.append(sp, this.range, this.rpm, this.tires, this.tilt, this.ground); root.append(tele);
    // --- the rig card
    const card = this.card = $("div", "panel card"); card.setAttribute("role", "group"); card.setAttribute("aria-label", "Rig card");
    const row = (label, cls) => { const r = $("div", "row " + (cls || "")); r.append($("span", "lab", label)); const k = $("div", "keys"); r.append(k); card.append(r); return k; };
    const v = game.veh;
    this.tc = {}; const tcRow = row("Transfer case");
    [["2H", "1", "Two-wheel drive: rear wheels only"], ["4H", "2", "Four-wheel drive, high range"], ["4L", "3", "Four-wheel drive, low range: slow, with far more pulling force"]].forEach(([id, k, tip]) => { const b = key(id, tip, k); b.onclick = () => game.setTC(id); tcRow.append(b); this.tc[id] = b; });
    this.psi = []; const pRow = row("Tire pressure");
    PRESSURES.forEach((p, i) => { if (p.beadlock && !v.beadlocks) return; const b = key(p.psi + " psi", p.name, i === 0 ? "T" : ""); b.onclick = () => game.setPressure(i); pRow.append(b); this.psi[i] = b; });
    const lRow = row("Lockers");
    this.fl = key("Front", "Front locker: both front wheels turn together", "F"); this.fl.onclick = () => game.toggleLock("front");
    this.rl = key("Rear", "Rear locker: both rear wheels turn together", "R"); this.rl.onclick = () => game.toggleLock("rear");
    lRow.append(this.fl, this.rl);
    const sRow = row("Sway bar");
    this.sw = key("Disconnect", "Sway bar disconnect: lets the front axle flex so the tyres stay on the ground", "B"); this.sw.onclick = () => game.toggleSway(); sRow.append(this.sw);
    this.modes = {}; const mRow = row("Terrain", "modes");
    MODES.forEach((m, i) => { const b = key(m.name, m.matches.length ? "For " + m.matches.map(t => TERRAIN_NAMES[t].toLowerCase()).join(" and ") : "Let the rig decide", i === 0 ? "M" : ""); b.onclick = () => game.setMode(m.id); mRow.append(b); this.modes[m.id] = b; });
    root.append(card);
    this.cardBtn = key("Rig card", "Show or hide the rig card"); this.cardBtn.classList.add("card-toggle"); this.cardBtn.onclick = () => { root.classList.toggle("card-open"); }; root.append(this.cardBtn);
    // --- gear keys
    const acts = this.acts = $("div", "actions"); this.act = {};
    ACTIONS.forEach(([id, label, k]) => { if (!game.gear.has(id)) return; const b = key(label, GEAR_BY_ID[id].drive, k); b.onclick = () => game.useGear(id); acts.append(b); this.act[id] = b; });
    const rep = key("Repair", "Stop and fix 4 damage. Takes 5 seconds.", "N"); rep.onclick = () => game.repair(); acts.append(rep); this.act.repair = rep;
    const rst = key("Back to trail", "Put the rig back on the trail. Costs 30 seconds.", "⌫"); rst.onclick = () => game.reset(); acts.append(rst); this.act.reset = rst;
    const cam = key("Camera", "Change the view", "C"); cam.onclick = () => game.nextCamera(); acts.append(cam);
    root.append(acts);
    // --- touch: a steering pad on the left, pedals on the right
    const pad = $("div", "steer"); pad.innerHTML = "<i></i>"; const knob = pad.firstChild;
    const steerTo = e => { const r = pad.getBoundingClientRect(); const x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2.3)); game.input.touch.steer = Math.abs(x) < 0.06 ? 0 : x; knob.style.transform = "translateX(" + (x * 40) + "%)"; };
    pad.addEventListener("pointerdown", e => { pad.setPointerCapture(e.pointerId); steerTo(e); e.preventDefault(); });
    pad.addEventListener("pointermove", e => { if (pad.hasPointerCapture(e.pointerId)) steerTo(e); });
    const end = e => { game.input.touch.steer = 0; knob.style.transform = ""; };
    pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
    const pedal = (cls, label, prop) => {
      const b = $("button", "pedal " + cls, label); b.type = "button";
      const set = (v, e) => { game.input.touch[prop] = v; b.classList.toggle("down", v > 0); if (e) e.preventDefault(); };
      b.addEventListener("pointerdown", e => { b.setPointerCapture(e.pointerId); set(1, e); });
      b.addEventListener("pointerup", e => set(0, e)); b.addEventListener("pointercancel", e => set(0, e));
      b.addEventListener("contextmenu", e => e.preventDefault());
      return b;
    };
    const peds = $("div", "pedals"); peds.append(pedal("brake", "Brake", "brake"), pedal("gas", "Gas", "gas"));
    this.touchEls = [pad, peds]; root.append(pad, peds);
    this.hintT = 0; this.lastHint = "";
    this.sync();
  }
  // Light the keys from the rig's state.
  sync() {
    const v = this.g.veh, g = this.g;
    for (const id in this.tc) this.tc[id].setAttribute("aria-pressed", v.tc === id);
    this.psi.forEach((b, i) => b && b.setAttribute("aria-pressed", v.pressure === i));
    const can = v.canLock();
    this.fl.setAttribute("aria-pressed", v.frontLock); this.rl.setAttribute("aria-pressed", v.rearLock);
    this.fl.classList.toggle("off", !can); this.rl.classList.toggle("off", !can);
    this.sw.setAttribute("aria-pressed", v.sway); this.sw.classList.toggle("off", v.tc === "2H");
    for (const id in this.modes) this.modes[id].setAttribute("aria-pressed", v.mode === id);
    const uses = g.uses;
    for (const id of ["traction-boards", "shovel", "spare-tire", "zip-ties", "rooftop-tent"]) if (this.act[id]) { this.act[id].firstChild.textContent = ACTIONS.find(a => a[0] === id)[1] + " · " + uses[id]; this.act[id].disabled = uses[id] <= 0; }
    if (this.act.winch) this.act.winch.setAttribute("aria-pressed", !!v.winch);
    if (this.act.reset) this.act.reset.firstChild.textContent = uses["tow-strap"] > 0 ? "Tow to trail · free" : "Back to trail";
  }
  frame(dt) {
    const g = this.g, v = g.veh, km = g.settings.units === "km";
    this.speed.textContent = Math.round(Math.abs(v.fwdSpeed) * (km ? 3.6 : 2.237));
    this.range.textContent = v.tc + " · " + (v.stalled > 0 ? "stalled" : g.inp && g.inp.reverse ? "R" : v.rig.ev ? "D" : "D" + v.gearNo);
    this.rpmFill.style.width = (v.rpm * 100).toFixed(0) + "%";
    this.rpm.classList.toggle("red", v.rpm > 0.92);
    this.time.textContent = fmtTime(g.clock);
    this.pts.textContent = g.points + " pts";
    this.dmgFill.style.width = v.damage.toFixed(0) + "%"; this.dmgBar.className = "meter" + (v.damage > 66 ? " bad" : v.damage > 33 ? " warn" : "");
    this.dmgBar.setAttribute("aria-label", "Damage " + Math.round(v.damage) + " of 100");
    this.fill.style.width = Math.min(100, g.s / g.world.length * 100).toFixed(1) + "%";
    const pt = this.tilt.firstChild, rl = this.tilt.lastChild, pd = Math.round(v.pitch * 57.3), rd = Math.round(v.roll * 57.3);
    pt.textContent = (pd > 0 ? "▲ " : pd < 0 ? "▼ " : "") + Math.abs(pd) + "°"; rl.textContent = "tilt " + Math.abs(rd) + "°";
    pt.classList.toggle("hot", Math.abs(pd) > 28); rl.classList.toggle("hot", Math.abs(rd) > 24);
    let label = "";
    for (let i = 0; i < 4; i++) {
      const w = v.wheels[i], e = this.tireEls[i];
      const load = w.contact ? Math.min(1, w.N / (w.nStatic * 2)) : 0;
      e.style.setProperty("--load", load.toFixed(2));
      e.className = !w.contact ? "airb" : w.spin > 0.8 ? "spin" : w.sink > 0.1 ? "sunk" : w.flat ? "flat" : "";
      label += ["Front left", "Front right", "Rear left", "Rear right"][i] + (e.className === "airb" ? " in the air" : e.className === "spin" ? " spinning" : e.className === "sunk" ? " dug in" : " gripping") + ". ";
    }
    this.tires.setAttribute("aria-label", label);
    this.axF.classList.toggle("on", v.frontLock); this.axR.classList.toggle("on", v.rearLock);
    const sf = v.wheels.find(w => w.contact); this.ground.textContent = sf ? SURFACES[sf.surf].name + (v.wade > 0.15 ? " · water " + Math.round(v.wade * (km ? 100 : 39.4)) + (km ? " cm" : " in") : "") : "Airborne";
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hint.classList.remove("show"); }
  }
  say(text, secs = 4) {
    if (!text) return;
    if (text === this.lastHint && this.hintT > 0) return;
    this.lastHint = text; this.hint.textContent = text; this.hint.classList.add("show"); this.hintT = secs;
  }
  showStage(i) {
    const st = this.g.world.meta.stages[i], n = this.g.world.meta.stages.length;
    this.stage.innerHTML = ""; const chip = $("span", "chip t-" + st.terrain, TERRAIN_NAMES[st.terrain] + " " + st.target); this.stage.append($("span", null, "Stage " + (i + 1) + " of " + n + " "), chip);
  }
  flash(title, sub) {
    this.banner.innerHTML = ""; this.banner.append($("b", null, title), $("span", null, sub || ""));
    this.banner.classList.remove("show"); void this.banner.offsetWidth; this.banner.classList.add("show");
  }
  dispose() { this.root.innerHTML = ""; this.root.hidden = true; this.root.className = ""; }
}
