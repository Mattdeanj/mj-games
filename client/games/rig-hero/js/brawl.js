// A demolition on the spot (the owner, 2026-12-28: "you know how you have, like, when you're playing with friends, you can do an
// impromptu race? Let's have that for demolition too. So you can be on any map and do an impromptu race or an impromptu
// demolition, and then it will automatically turn on, you know, the damage and stuff, and the last man standing"). With friends in a
// room, on a split screen, or both: the Demolition key asks everyone (ReadyCheck, js/together.js), those who are in are set down
// facing each other near whoever called it, damage is on for all of them, and the last rig running wins.
//
//  - What a hit breaks, who tells whom and what it looks like are the Damage switch's (js/harm.js), with every switch on for as long as
//    it lasts. Afterwards the rigs are whole, each driver's own switch is as it was, and on a trail everyone is back where they were:
//    no obstacle is passed or missed by it, and the clock stood still.
//  - The rules are the derby's (js/derby-core.js): on your roof for four seconds, set back on your wheels at a price; no hits for a
//    while, counted out; a heat that drags wears everybody down. Weapons wait as they do there, and nothing flies. There is no wall:
//    a ring on the ground instead, and whoever stays outside it for COUNT seconds is out.
//  - Each game says when its own rig is finished. One game keeps the result, the caller's; if it goes, the longest here of the others.
//  - Kid controls drive along the trail and keep the rig whole, so whoever has them on sits it out.
// Messages are records on the Damage switch's own link (HarmLink), so the server needs to know nothing about it.
import * as THREE from "../vendor/three.module.min.js";
import { Damage, WEAPONS, WAIT_OF, OVER, IDLE, WARN, tired } from "./derby-core.js";
import { LEFT, AWAY } from "./derby-link.js";
import { diagram, plate, setPlate, crunch } from "./damage-ui.js";
import { place } from "./race-core.js";
import { fmtTime } from "./hud.js";
import { POD } from "./rigs.js";
import { leave } from "./batpod.js";

export const CALL = -1;      // what a call for a demolition carries, where one for a race carries its distance
const SPOTS = 40, HERE = 41, START = 42, DONE = 43, QUIT = 44, BIKE = 45;
export const RING = 45, COUNT = 10;      // metres from the middle to the ring; seconds outside it
const LIGHTS = 3.4, GATHER = 12, QUIET = 12, SETTLED = 0.7, AGAIN = 6;      // seconds: from set to go; for everyone's ground to load; without a word before a driver is out; for the last two to be out together; between two uses of Back to trail
const OUTSIDE = "Left the ring", GAVE_UP = "Dropped out", HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const num = id => +String(id).replace(/\D/g, "") || 0, i1 = x => Math.round(x * 10), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ---------------------------------------------------------------- where
// Can a rig stand here, near the height y0? Level enough, dry, and clear of trees, rocks, walls and whatever else is in the way.
export function fits(g, x, z, y0 = null, step = 0.85) {
  const w = g.world, h = (a, b) => w.height(a, b), y = h(x, z); if (y == null || !isFinite(y) || y0 != null && Math.abs(y - y0) > 5 || w.waterDepth(x, z, y) > 0.25) return false;
  for (let a = 0; a < 6; a++) if (!(Math.abs(h(x + Math.cos(a * 1.047) * 2.2, z + Math.sin(a * 1.047) * 2.2) - y) < step)) return false;
  if (g.arena && g.arena.out(x, z) > -4 || g.play && !g.play.clear(x, z)) return false;
  if (g.city && g.city.clear) { const q = g.city.clear(x, z, y + 0.6, 2.4); if (Math.hypot(q[0] - x, q[1] - z) > 0.2) return false; }
  if (w.trees) { const tx = Math.floor(x / w.NS) + 32768, tz = Math.floor(z / w.NS) + 32768; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = w.near.get((tx + i) * 65536 + tz + j), a = t && w.trees.get(t); if (a) for (let k = 0; k < a.length; k += 4) if (Math.hypot(a[k] - x, a[k + 1] - z) < 2.6 + a[k + 2]) return false; } }
  return true;
}
// The middle of the ring, and a place for each of n rigs, facing it. Near the rig of whoever called it; on a trail or a road on the line
// itself, on the most level stretch within reach, between the obstacles. Returns { x, z, R, at: [[x, z, heading], ...] }.
export function pitch(g, n) {
  const w = g.world, v = g.veh, open = !!(g.play || g.arena), o = {}, h = (x, z) => { const y = w.height(x, z); return y == null || !isFinite(y) ? 1e3 : y; }; let mid = null, line = [];
  if (open) { const x = v.p[0], z = v.p[2]; mid = [x, z]; find: for (const r of [0, 15, 30, 45, 60]) for (let a = 0; a < (r ? 12 : 1); a++) { const p = [x + Math.cos(a * 0.5236) * r, z + Math.sin(a * 0.5236) * r]; if (fits(g, ...p) && (!g.arena || g.arena.out(...p) < -16)) { mid = p; break find; } } }
  else {
    const obs = w.obstacles || [], lo = Math.max(24, (w.startS || 0) - 20), hi = Math.min(w.length, w.finishS || 1e9) - 34; let least = Infinity, best = Math.max(lo, Math.min(hi, g.s));
    for (let d = 0; d <= 130; d += 6) for (const k of d ? [-1, 1] : [1]) {
      const s = g.s + d * k; if (s < lo || s > hi) continue; w.pathAt(s, o); const y = h(o.x, o.z); if (y > 999 || w.waterDepth(o.x, o.z, y) > 0.3) continue; let bad = d * 0.012;
      for (const b of obs) if (s > b.s0 - 22 && s < b.s1 + 22) bad += s > b.s0 - 6 && s < b.s1 + 6 ? 9 : 2;
      for (let a = 0; a < 12; a++) for (const r of [7, 15]) bad += Math.min(6, Math.abs(h(o.x + Math.cos(a * 0.5236) * r, o.z + Math.sin(a * 0.5236) * r) - y)) / 14;
      if (bad < least) { least = bad; best = s; }
    }
    w.pathAt(best, o); mid = [o.x, o.z]; for (const d of [14, 17, 20, 11, 24, 28, 32]) for (const k of [-1, 1]) { const s = best + d * k; if (s > 2 && s < w.length - 4 && !obs.some(b => s > b.s0 - 3 && s < b.s1 + 3)) { const q = w.pathAt(s, {}); if (Math.hypot(q.x - mid[0], q.z - mid[1]) > d * 0.5) line.push([q.x, q.z]); } }
  }
  const y0 = h(...mid), all = line.map((p, i) => [...p, i * 0.15]), at = []; for (const r of [14, 18, 11, 22]) for (let a = 0; a < 16; a++) { const p = [mid[0] + Math.cos(a * 0.3927) * r, mid[1] + Math.sin(a * 0.3927) * r]; if (fits(g, ...p, y0)) all.push([...p, open ? 0 : 1.5]); }
  while (at.length < n) {      // each as far from those before it as there is room for
    let top = -Infinity, pick = null; for (const p of all) { const gap = at.length ? Math.min(...at.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))) : 26, k = Math.min(gap, 26) - p[2] - Math.abs(h(p[0], p[1]) - y0) * 1.5; if (gap > 6 && k > top) { top = k; pick = p; } }
    if (!pick) { const a = at.length * 6.283 / n; pick = [mid[0] + Math.cos(a) * 12, mid[1] + Math.sin(a) * 12]; } at.push(pick);
  }
  return { x: mid[0], z: mid[1], R: RING, at: at.map(p => [p[0], p[1], Math.atan2(mid[0] - p[0], p[1] - mid[1])]) };
}

// ---------------------------------------------------------------- one of them, from the call to the drive on
export class Brawl {
  constructor(g) { this.g = g; this.phase = ""; this.men = []; this.outs = []; this.off = new Set(); this.ready = {}; this.t = 0; this.plates = new Map(); }
  get on() { return !!this.phase; }
  get h() { return this.g.harm; }
  get you() { return num(this.g.net.you); }
  get dmg() { return this.h.me && this.h.me.dmg; }
  get tired() { return tired(this.t); }
  get reload() { return WEAPONS.shell.wait; }
  car(id) { return id === this.you ? this.h.me : this.h.cars.find(c => c.far && num(c.id) === id); }
  id(c) { return c.you ? this.you : c.far ? num(c.id) : 0; }
  isOut(id) { return this.outs.some(o => o.id === id); }
  get out() { return this.isOut(this.you); }
  get standing() { return this.men.filter(id => !this.isOut(id)); }
  // Do hits from this rig count, or on it? (Not those of somebody who sat it out and drives through.)
  fair(c) { return !!c && this.men.includes(this.id(c)); }
  touched(a, b) { if (b && (a.you || b.you)) this.idle = 0; }
  // Is a rig to stay where it is? True while a demolition is on, except when it moves one itself.
  holds() { return this.on && !this.moving; }
  name(id) { const c = this.car(id); return id === this.you ? "You" : c && c.name || this.names && this.names.get(id) || "A friend"; }
  // The keeper of the result.
  get lead() { const L = this.men.filter(id => { if (id === this.you) return true; const c = this.car(id); return c && !this.off.has(id) && c.r.quiet < QUIET; }); return L.includes(this.by) ? this.by : Math.min(...L); }

  // ---------------------------------------------------------------- the call (js/together.js asks everyone, and calls these)
  press() { const g = this.g; if (this.on || !g.check || g.race && g.race.on) return; if (g.kid) return g.hud.say("Turn Kid controls off for a demolition: they keep the rig on the trail and in one piece.", 4); g.check.press(CALL); }
  what() { return "a demolition"; }
  go(_, ids) {
    if (this.on) return; const q = pitch(this.g, ids.length), n = [i1(q.x), i1(q.z), i1(q.R)]; ids.forEach((id, i) => n.push(id, i1(q.at[i][0]), i1(q.at[i][1]), i1(q.at[i][2] * 100))); this.h.link.rec(SPOTS, ...n); this.open(this.you, n);
  }
  heard(from, what, r) {
    if (what === SPOTS) { if (this.on) return; const ids = r.filter((_, i) => i > 2 && i % 4 === 3); if (this.g.check) this.g.check.close(); if (!ids.includes(this.you) || this.g.kid) return this.g.hud.say(this.name(from) + "'s demolition is on without you. Drive on.", 4); return void this.open(from, r); }
    if (what === DONE && !this.on && this.was) { this.was = false; return this.g.hud.news((r[1] === this.you ? "You" : this.name(r[1])) + " won the demolition.", 4); }
    if (!this.on || !this.men.includes(from)) return;
    if (what === HERE) this.here.add(from); else if (what === START) { if (this.phase === "set") { this.men = r.slice(); if (!r.includes(this.you)) { this.g.hud.say("They started without you.", 4); this.end(); } else this.count(); } }
    else if (what === DONE) this.finish(r.slice(1), r[0] / 10); else if (what === QUIT) this.off.add(from);
    else if (what === BIKE) { const c = this.car(from); if (c && c.far) { c.r.become(true, true); this.h.sync(); } }
  }

  // ---------------------------------------------------------------- everyone to their places
  async open(by, n) {
    const g = this.g, v = g.veh, h = this.h, run = this.run = (this.run || 0) + 1, gone = () => g.gone || this.run !== run || !this.on; this.by = by; this.x = n[0] / 10; this.z = n[1] / 10; this.R = n[2] / 10; this.men = []; this.at = new Map(); for (let i = 3; i + 3 < n.length; i += 4) { this.men.push(n[i]); this.at.set(n[i], [n[i + 1] / 10, n[i + 2] / 10, n[i + 3] / 1000]); }
    this.phase = "set"; this.names = new Map(this.men.map(id => [id, this.name(id)])); this.outs = []; this.off.clear(); this.here = new Set(); this.ready = {}; this.t = 0; this.secs = 0; this.idle = this.over = this.away = this.back_ = 0; this.told = 0; this.won = null; this.alone = 0; this.was = true; this.mine = v.p.slice(); g.app.clearDrive(); this._card(null);
    // as it was, to be put back
    this.keep = { s: g.s, clock: g.clock, started: g.started, done: g.done, on: h.on, open: !!(g.play || g.arena) }; g.busy = 0; g._then = null; g.done = false; g.result = null; g.aim = false; g.air = null;
    for (const r of g.remotes.values()) if (r) { if (r.strap) r.unstrap(true); r.unwinch(true); r.untie(true); } v.winch = v.strap = v.strap2 = v.push = null; if (v.man) { v.man = null; if (g.gadgets) g.gadgets.set("fly", false); }
    if (g.drone > 0) { g.drone = 0; g.droneModel.hide(); } g.hud.call("Demolition", (by === this.you ? "You called it" : this.name(by) + " called it") + ". Last rig running wins", 4); g.hud.sync(); this.keyShow();
    if (g.pod) await g.resetTumbler(true); if (gone()) return; h.over = false; h.fresh(h.me); h.turn(true); h.sync(); for (const c of h.cars) { c.dmg.given = c.dmg.wrecks = c.dmg.best = 0; }
    if (g.rig.jet) await g.stock.fill(POD); if (gone()) return; h.me.dmg.spare = !!g.rig.jet;
    const my = this.at.get(this.you); await this._ground(my[0], my[1]); if (gone()) return; this._put(...my); this._ring(); if (h._bar) h._bar(true); this.here.add(this.you); h.link.rec(HERE);
  }
  // The ground round a place, near or far. A place out of sight can take a moment.
  async _ground(x, z) {
    const g = this.g, w = g.world, i = w.nearestOnPath(x, z), s = w.ns, t = performance.now(); if (w.meta.roam) w.roam([[x, z], [g.veh.p[0], g.veh.p[2]]]); else await w.want(s).catch(e => console.error(e));
    while (!w.groundIn(x, z, 20) && performance.now() - t < 9000 && !g.gone) { if (w.meta.roam) w.roam([[x, z], [g.veh.p[0], g.veh.p[2]]]); await new Promise(f => setTimeout(f, 60)); } return i;
  }
  // Set down here, settled on its springs. Nowhere a rig can stand after all: on the nearest of the trail.
  _put(x, z, hd) {
    const g = this.g, v = g.veh, w = g.world, still = v.stalled, settle = () => { v.stalled = still; v.winch = v.strap = v.strap2 = v.push = null; w.boards.length = 0; for (let i = 0; i < 80; i++) v.step(1 / 60, HOLD); return v.upY > 0.72 && isFinite(v.p[1]); }; this.moving = true;
    v.place(x, z, hd); if (!settle()) { const o = {}; if (g.play || g.arena) { v.place(x, z, hd); } else { w.nearestOnPath(x, z); w.pathAt(w.ns, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); settle(); } }
    for (const k of v.wheels) k.spin = 0; v.events.length = 0; v.damage = 0; g.pi = w.nearestOnPath(v.p[0], v.p[2]); g.s = w.ns; g.camYaw = v.heading(); g.camPitch = 0; g.orbit = 0; g.feel.reset(); if (g.view && g.view.update) for (let i = 0; i < 12; i++) if (!g.view.update(v.p[0], v.p[2], 6)) break; g._camera(1, true); g.hud.sync(); this.moving = false;
  }
  count() { this.phase = "count"; this.secs = -LIGHTS; this.last = 9; this._ring(); this.g.app.clearDrive(); this.keyShow(); }

  // ---------------------------------------------------------------- once a frame
  update(dt) {
    if (!this.on) return; const g = this.g, h = this.h, D = this.dmg; if (!D) return; g.hintCool = Math.max(g.hintCool || 0, 1); this.secs += dt;
    if (this.phase === "set") {
      if (this.lead === this.you && this.here.has(this.you) && (this.men.every(id => this.here.has(id) || !this.car(id)) || this.secs > GATHER)) { const ids = this.men.filter(id => this.here.has(id) && this.car(id)); if (ids.length < 2) { g.hud.say("Nobody else made it. Drive on.", 4); return this.end(); } this.men = ids; h.link.rec(START, ...ids); this.count(); }
      else if (this.secs > GATHER * 2) { g.hud.say("The demolition is off.", 4); this.end(); } return;
    }
    if (this.phase === "count") { const n = Math.ceil(-this.secs); if (n !== this.last && n > 0 && n < 4) { this.call(String(n)); g.sound.click(); } this.last = n; if (this.secs < 0) return; this.phase = "run"; this.t = 0; g.started = true; this.call("Go", true); g.sound.clunk(); }
    this.t += dt; for (const id of this.men) if (!this.isOut(id)) { const c = this.car(id), why = !c || this.off.has(id) ? LEFT : c.dmg.dead || (c.far && !c.r.near && c.r.quiet > QUIET ? AWAY : ""); if (why) this._outed(id, c, why); }
    if (this.phase === "over") { if (!this.shown && this.secs > 2.6) this._result(); if (this.secs > 7.5) this.end(); return; }
    if (!this.out) this._mine(dt, D); else if (!this.shown && this.t - this.outAt > 3) this._result();
    if (this.standing.length < 2 && (this.alone += dt) > SETTLED && this.lead === this.you) { const p = this.order(); h.link.rec(DONE, i1(this.t), ...p); this.finish(p, this.t); }
  }
  // What the rules have to say about your own rig.
  _mine(dt, D) {
    const g = this.g, v = g.veh, c = this.h.me, T = () => v.time; if (D.bail) { const why = D.bail; if (this.launch()) this.call("Batpod away", true); else { D.bail = ""; D.kill(why); } return; }
    if (v.upY < 0.25 && v.speed < 4) { if ((this.over += dt) > OVER) { this.over = 0; D.take({ dmg: 14, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, T()); if (!D.dead) { v.place(v.p[0], v.p[2], v.heading()); g.hud.say("Back on your wheels. The roof took a beating.", 3); } } } else this.over = 0;
    const far = Math.hypot(v.p[0] - this.x, v.p[2] - this.z) - this.R; if (far > 0) { this.away += dt; const n = Math.ceil(COUNT - this.away); if (n !== this.told) { this.told = n; if (n > 0) g.hud.say("Get back inside the ring: " + n, 1.4); } if (this.away > COUNT) D.kill(OUTSIDE, false); } else if (this.away > 0) { this.away = Math.max(0, this.away - dt * 2); this.told = 0; }
    this.idle += dt; const left = Math.ceil(IDLE + WARN - this.idle); if (this.idle > IDLE && !(far > 0) && left !== this.told) { this.told = left; if (left % 5 === 0 || left < 4) g.hud.say("Hit somebody. Counted out in " + left + " seconds.", 1.6); } if (left <= 0) D.kill("Counted out: no hits", false);
  }
  _outed(id, c, why) {
    this.outs.push({ id, t: this.t, why }); const g = this.g, me = id === this.you; crunch(g.sound, 0.9, me ? 0 : 12); if (me) { this.outAt = this.t; if (this.phase === "run") { this.call("You're out", true); g.hud.say(c.pod && !/^(Counted|Left|Dropped)/.test(why) ? "The Batpod is finished. You are off it and in one piece." : why + ".", 4); } }
    else if (this.phase === "run") this.call(c && c.dmg.last === this.dmg && /dead|gone|No wheels|Overheated/.test(why) ? this.name(id) + " wrecked" : this.name(id) + (why === LEFT || why === GAVE_UP ? " left" : " is out"), false, true);
  }
  // Who came where, the winner first. The last two out together: whoever dealt out more.
  order() {
    const o = this.outs.slice(), left = this.standing; if (!left.length && o.length > 1) { const a = o[o.length - 1], b = o[o.length - 2], d = q => { const c = this.car(q.id); return c && q.why !== LEFT ? c.dmg.given : -1; }; if (a.t - b.t < SETTLED + 0.3 && d(b) > d(a)) { o[o.length - 1] = b; o[o.length - 2] = a; } } return [...left, ...o.reverse().map(q => q.id)];
  }
  finish(places, t) {
    if (this.phase === "over" || !places.length) return; this.phase = "over"; this.secs = 0; this.t = Math.max(this.t, t); this.places = places; this.won = places[0]; this.shown = false; this._card(null); const g = this.g;
    if (this.won === this.you) { this.call("Last rig running", true); if (g.parts) for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 5, p = g.veh.p; g.parts.emit(p[0], p[1] + 1.2, p[2], Math.cos(a) * s, 4 + Math.random() * 6, Math.sin(a) * s, 1, 0.7, 0.25, 1, 0.07, 0.9 + Math.random() * 0.6, 7, 0.5); } } else this.call(this.name(this.won) + " wins", true);
  }

  // ---------------------------------------------------------------- what a driver can do
  hold(inp) { return this.phase === "set" || this.phase === "count" || this.g.paused ? HOLD : inp; }
  // May this weapon or gadget be used? Each has the derby's wait.
  arm(id) {
    const g = this.g, D = this.dmg, say = t => { g.hud.say(t, 2.5); return false; }; if (this.phase !== "run" || !D || D.dead || D.bail) return false; if (id === "seat" || id === "stealth" || id === "smoke") return true;
    if (!(id in WAIT_OF) && id !== "shell") return say("Not in a demolition. The wheels stay on the ground."); if (D.armsOut) return say("Your weapons are knocked out."); if (id === "shell" || g.gadgets && g.gadgets.on[id]) return true;
    const left = this.left(id); if (left > 0) return say("Reloading: " + Math.ceil(left) + " s."); this.ready[id] = this.t + WAIT_OF[id]; return true;
  }
  left(id) { return this.phase === "run" ? Math.max(0, (this.ready[id] || 0) - this.t) : 0; }
  wait(id) { return WAIT_OF[id] || 1; }
  // Back to trail: over, set upright (the roof pays for it); stuck, back on one of the starting places, the one with most room.
  upright() {
    const g = this.g, v = g.veh, D = this.dmg; if (this.phase !== "run" || !D || D.dead) return; if (v.upY < 0.5) { this.over = 99; return; } if (this.t < this.back_) return g.hud.say("That works again in " + Math.ceil(this.back_ - this.t) + " s.", 2);
    this.back_ = this.t + AGAIN; D.take({ dmg: 12, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, v.time); if (D.dead || D.bail) return; const near = p => Math.min(99, ...this.standing.filter(id => id !== this.you).map(id => { const q = this.car(id); return q ? Math.hypot(q.veh.p[0] - p[0], q.veh.p[2] - p[1]) : 99; }));
    this._put(...[...this.at.values()].reduce((a, b) => near(b) > near(a) ? b : a)); g.hud.say("Back in the ring. It cost the roof a little.", 3);
  }
  launch() {
    const g = this.g, D = this.dmg; if (this.phase !== "run" || g.pod || !g.rig.jet || !g.stock.has(POD) || !D || D.dead) return false; const y = g.veh.p[1] - g.veh.cgH;
    const go = leave(g.veh, (x, z) => fits(g, x, z, y, 1.4) && !this.h.cars.some(c => !c.you && Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z) < 2.6)); this.h.link.rec(BIKE); g.podOut(g.stock.take(POD), go); this.h.sync(); this.idle = 0; if (this.h._bar) this.h._bar(true); return true;
  }
  drop() { const D = this.dmg; if (this.phase === "run" && D && !D.dead) { D.bail = ""; D.kill(GAVE_UP, false); } }
  // The switch in the menu, in the middle of one: kept for afterwards.
  keepDamage(on) { if (!this.on) return false; this.keep.on = on; return true; }

  // ---------------------------------------------------------------- the end of it
  // You are out and drive on, or it is over: whole again, your own switch, your own place.
  async end() {
    if (!this.on || this.ending) return; const g = this.g, h = this.h, v = g.veh, K = this.keep, run = this.run; this.ending = true; if (this.phase !== "over") h.link.rec(QUIT); else this.was = false;
    try { if (g.pod) await g.resetTumbler(true); if (g.gone) return; h.fresh(h.me); h.sync(); g.clock = K.clock; g.started = K.started; if (!K.open && !g.drag) { if (K.done) { K.s = g.world.startS || 0; g.clock = g.penalty = 0; g.obNext = 0; g.obState = []; g.obTold = -1; g.skipped = false; } g.world.pathAt(K.s, this._o = this._o || {}); await this._ground(this._o.x, this._o.z); if (g.gone) return; } }
    catch (e) { console.error(e); } finally { this.ending = false; }
    if (g.gone || this.run !== run) return; this.phase = ""; if (this.band) { g.scene.remove(this.band); this.band.geometry.dispose(); this.band.material.dispose(); this.band = null; } for (const c of this.plates.values()) this._unplate(c); this.plates.clear(); for (const r of g.remotes.values()) if (r) r.tag.visible = r.seen;
    if (K.open) { const at = [v.p[0], v.p[2], v.heading()]; if (!(v.upY > 0.8) || !fits(g, at[0], at[1], null, 1.6)) { if (g.arena) g._spawn(0); else this._put(...this.at.get(this.you)); } else this._put(...at); } else { g._spawn(K.s, true); if (g.view && g.view.update) for (let i = 0; i < 12; i++) if (!g.view.update(v.p[0], v.p[2], 6)) break; g._camera(1, true); }
    h.turn(K.on); h.fresh(h.me); h._bar(true); g._podKeys(); if (g.gadgets && g.rig.jet) g.gadgets._panel(); g.hud.sync(); this.keyShow(); if (!K.open && !g.drag) g.hud.say("Your rig is whole again, and back where you were.", 4);
  }
  // Somebody in it has loaded the game again, so they are not in it any more; and we have, or our connection was gone long enough for a new seat.
  back(id) { if (this.phase === "run" && this.men.includes(id)) this.off.add(id); }
  reseated() { if (!this.on) return; this.g.hud.say("Your connection was away too long, and the demolition went on without you.", 6); this.end(); }

  // ---------------------------------------------------------------- on screen
  ui() {
    const g = this.g, hud = g.hud, b = this.key = el("button", "key"); b.type = "button"; b.append(el("span", null, "Demolition")); b.title = "Ask " + (g.net.local ? "the other driver" : "everyone") + " for a demolition, right here. Damage is on for all of you while it lasts, and the last rig running wins"; b.onclick = () => this.press();
    hud.acts.insertBefore(b, hud.actsFold); hud.act.demolition = b; this.callEl = el("div", "arenacall"); this.callEl.setAttribute("aria-live", "polite"); hud.msg.append(this.callEl); this.callEl.addEventListener("animationend", () => this.callEl.classList.remove("show")); this.keyShow();
  }
  keyShow() { if (this.on && this.g.race) this.g.race.keyShow(); if (this.key) this.key.hidden = this.on || !!(this.g.race && this.g.race.on) || !!(this.g.check && this.g.check.open); }
  call(text, big, news) { const c = this.callEl; if (!c || news && this.g.settings.news === false) return; c.innerHTML = ""; c.append(el("b", null, text)); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
  // For the bar with the picture of the rig (js/harm.js): how many are left, and the time.
  line() { const t = Math.floor(this.phase === "run" || this.phase === "over" ? this.t : 0); return (this.phase === "set" ? "Get set" : this.out ? "Out" : this.standing.length + " left") + "|" + Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); }
  // The ring: a low band of light on the ground.
  _ring() {
    const g = this.g, w = g.world, n = 160, P = new Float32Array((n + 1) * 6), C = new Float32Array((n + 1) * 8), I = [], y0 = g.veh.p[1]; if (this.band) { g.scene.remove(this.band); this.band.geometry.dispose(); this.band.material.dispose(); }
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = this.x + Math.cos(a) * this.R, z = this.z + Math.sin(a) * this.R; let y = w.height(x, z); if (y == null || !isFinite(y)) y = y0; P.set([x, y - 0.3, z, x, y + 2, z], i * 6); C.set([1, 0.33, 0.02, 1, 1, 0.33, 0.02, 0.12], i * 8); if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("color", new THREE.BufferAttribute(C, 4)); G.setIndex(I); this.band = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); this.band.frustumCulled = false; this.band.renderOrder = 6; g.scene.add(this.band);
  }
  // After the rigs have been set where they are: a plate with its health over each of the others.
  draw() {
    if (!this.on) return; const g = this.g; if (this.band) { const v = g.veh, d = this.R - Math.hypot(v.p[0] - this.x, v.p[2] - this.z); this.band.material.opacity = d < 12 ? 1 : 0.8; }
    for (const id of this.men) { if (id === this.you) continue; const c = this.car(id); let p = this.plates.get(id); if (!c || !c.r.seen) { if (p) { this._unplate(p); this.plates.delete(id); } continue; } if (!p) { this.plates.set(id, p = { r: c.r, name: c.name, dmg: c.dmg, veh: c.veh }); p.tag = plate(p); g.scene.add(p.tag); } p.dmg = c.dmg; c.r.tag.visible = false; setPlate(p, g.camera); }
  }
  _unplate(p) { this.g.scene.remove(p.tag); p.tag.material.map.dispose(); p.tag.material.dispose(); }
  // How it went, or that you are out of it.
  _result() {
    this.shown = true; const done = this.phase === "over", D = id => { const c = this.car(id); return c && c.dmg; }, n = this.men.length, pos = done ? this.places.indexOf(this.you) + 1 : n - this.outs.findIndex(o => o.id === this.you), list = el("ul"), key = (t, cls, fn) => { const b = el("button", "key key-small " + cls); b.type = "button"; b.append(el("span", null, t)); b.onclick = fn; return b; }, keys = el("div", "rc-keys");
    if (done) this.places.forEach((id, i) => { const d = D(id), li = el("li", i ? "" : "yes"); li.append(el("span", null, place(i + 1) + " " + this.name(id)), el("i", null, d ? Math.round(d.given * 10).toLocaleString("en-US") + (d.wrecks ? " · " + d.wrecks + (d.wrecks > 1 ? " wrecks" : " wreck") : "") : "left")); list.append(li); });
    const box = el("div", "readycard panel"); box.setAttribute("role", "status"); box.append(el("b", null, done ? this.won === this.you ? "You won" : this.name(this.won) + " won" : "You're out, " + place(pos) + " of " + n)); if (done) box.append(list, el("p", "rc-sum", place(pos) + " of " + n + " · " + fmtTime(this.t)));
    if (done) keys.append(key("Again", "key-amber", () => { this._card(null); this.end().then(() => this.press()); }), key("Drive on", "", () => { this._card(null); this.end(); })); else keys.append(key("Drive on", "key-amber", () => { this._card(null); this.end(); }), key("Keep watching", "", () => this._card(null))); box.append(keys); this._card(box);
  }
  _card(box) { const m = this.g.hud.msg; clearTimeout(this.cardT); if (this.box) this.box.remove(); this.box = box; m.classList.toggle("asking", !!box || !!(this.g.check && this.g.check.box)); if (box) { m.prepend(box); if (this.phase === "over") this.cardT = setTimeout(() => this._card(null), 20000); } this.g.hud.fit(true); }
  dispose() { this.run = -1; this.phase = ""; clearTimeout(this.cardT); if (this.box) this.box.remove(); for (const c of this.plates.values()) this._unplate(c); this.plates.clear(); if (this.band) { this.g.scene.remove(this.band); this.band = null; } }
}
