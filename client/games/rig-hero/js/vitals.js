// The dash of somebody who is not a car: an animal, a rider, the Coppersmith on its feet (js/character.js says who). No horsepower, gears, tires or height above the sea.
//  - its heart, and how much of it is left;  what it is doing, and how fast;
//  - its own footprints, more of them the faster it goes;
//  - who is near, and which way: by nose, by eye or by radar, as it would know it; or how long its temper, its charge or its gallop lasts.
// It stands in the gauges' box (js/hud.js) and takes the place of everything in it.
import { PRINT, pace, sense, who, tell } from "./character.js";
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, STEPS = 7, NEAR = 160;
const HEART = '<svg viewBox="0 0 12 11" aria-hidden="true"><path d="M6 10.6C-1.6 5.6.2.4 3.4.4 4.8.4 6 1.4 6 2.5 6 1.4 7.2.4 8.6.4 11.8.4 13.6 5.6 6 10.6z"/></svg>', CORE = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7 0L1.6 7h3.6L4.4 12 10.4 4.8H6.6z"/></svg>';

export class Vitals {
  constructor(game, tele) {
    this.g = game; this.tele = tele; this.at = ""; this.t = 0; const b = this.el = el("div", "vit"); b.hidden = true;
    const life = el("div", "vit-life"); life.setAttribute("role", "img"); this.life = life; this.icon = el("i"); this.bar = el("span", "vit-bar"); this.fill = el("u"); this.bar.append(this.fill); this.num = el("b", null, "100"); life.append(this.icon, this.bar, this.num);
    const go = el("div", "vit-go"); this.word = el("b"); this.fast = el("span"); go.append(this.word, this.fast);
    this.steps = el("div", "vit-steps"); this.steps.setAttribute("aria-hidden", "true");
    const near = el("div", "vit-near"); this.way = el("i"); this.way.innerHTML = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0L9 10 5 7.6 1 10z"/></svg>'; this.kind = el("em"); this.say = el("span"); this.far = el("small"); near.append(this.way, this.kind, this.say, this.far); b.append(life, go, this.steps, near); tele.append(b);
    this.form();
  }
  get on() { const k = who(this.g.rig); return !!k && k !== "hero"; }
  // The rig it is for, when it starts and each time it becomes another one.
  form() {
    const on = this.on, r = this.g.rig, k = who(r); this.el.hidden = !on; this.tele.classList.toggle("alive", on); if (!on) return; this.icon.innerHTML = k === "robot" ? CORE : HEART; this.steps.innerHTML = Array.from({ length: STEPS }, (_, i) => '<svg viewBox="0 0 12 12"><path d="' + PRINT[r.id] + '"/></svg>').join(""); this.print = [...this.steps.children]; this.lit = -1; this.at = ""; this.hp = null;
  }
  // Who it makes out nearest, and where: [name, metres, how far round from straight ahead of the view]
  _near() {
    const g = this.g, v = g.veh; let list; try { list = g.hunt && g.hunt.T ? g.hunt._others(v) : g.cannon ? g.cannon.targets(v) : []; } catch (e) { list = []; } let best = null, top = NEAR;
    for (const o of list) { if (!o.rig || o.p[1] < -900) continue; const d = Math.hypot(o.p[0] - v.p[0], o.p[2] - v.p[2]); if (d < top) { top = d; best = o; } } if (!best) return null;
    const c = [g.derby, g.brawl && g.brawl.on && g.brawl].reduce((a, D) => a || D && D.cars && D.cars.find(q => q.veh === best), null); return [c && c.name || best.rig.name, Math.max(0, top - (best.L + v.L) / 4), Math.atan2(best.p[0] - v.p[0], -(best.p[2] - v.p[2])) - (g.sightLine ? g.sightLine() : v.heading())];
  }
  _health() { const g = this.g, v = g.veh; if (v.rig.beast) return 1 - (v.tool.hurt || 0); const D = g.forms && g.forms._dmg(v); return D ? clamp(D.health / 100) : 1; }
  frame(dt) {
    if (!this.on) return; const g = this.g, v = g.veh, km = g.settings.units === "km", T = v.tool, h = T && T.out ? 0 : this._health(), n = Math.ceil(h * 100 - 0.01), sp = Math.hypot(v.v[0], v.v[2]);
    if (n !== this.hp) { this.hp = n; this.num.textContent = n; this.fill.style.width = n + "%"; this.life.className = "vit-life" + (n > 72 ? "" : n > 40 ? " warn" : " bad"); this.life.setAttribute("aria-label", (who(v.rig) === "robot" ? "Core " : "Health ") + n + " out of 100"); }
    const w = pace(v), f = Math.round(sp * (km ? 3.6 : 2.237)) + (km ? " km/h" : " mph"); if (this.word.textContent !== w) this.word.textContent = w; if (this.fast.textContent !== f) this.fast.textContent = f;
    const lit = sp < 0.4 ? 0 : clamp(Math.ceil(sp / (v.rig.vmax * (T && T.rush > 0 ? T.gain || 1 : 1)) * STEPS - 0.15), 1, STEPS); if (lit !== this.lit) { this.lit = lit; this.print.forEach((p, i) => p.classList.toggle("on", i < lit)); }
    if ((this.t -= dt) > 0) return; this.t = 0.12; let text, way = null, kind = "", far = ""; const rush = T && T.rush > 0 && T.rush, mad = T && T.fury > 0 && T.fury;
    if (rush || mad) text = (rush ? who(v.rig) === "horse" ? "Flat out" : v.rig.id === "utahraptor" ? "Sprinting" : "Charging" : "Furious") + " · " + Math.ceil(rush || mad) + " s";
    else { const q = this._near(), S = sense(v.rig); if (q) { const d = q[1]; kind = S[0]; text = q[0]; far = km ? Math.round(d) + " m" : Math.round(d * 3.281 / 5) * 5 + " ft"; way = q[2]; } else text = v.wade > 0.15 ? "In the water" : S[1]; }
    if (text + kind + far !== this.at) { this.at = text + kind + far; this.say.textContent = text; this.kind.textContent = kind; this.far.textContent = far; } this.way.hidden = way == null; if (way != null) this.way.style.transform = "rotate(" + Math.round(way * 57.3) + "deg)"; this.el.classList.toggle("hot", !!(rush || mad));
  }
}
