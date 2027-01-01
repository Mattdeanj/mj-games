// A demolition on the spot (the owner, 2026-12-28: "you know how you have, like, when you're playing with friends, you can do an
// impromptu race? Let's have that for demolition too. So you can be on any map and do an impromptu race or an impromptu
// demolition, and then it will automatically turn on, you know, the damage and stuff, and the last man standing"). With friends in a
// room, on a split screen, or both: the Demolition key asks everyone (ReadyCheck, js/together.js), those who are in are set down
// facing each other near whoever called it, damage is on for all of them, and the last rig running wins.
// Since the same evening ("the option of team battles, split however you'd like to ... whether it's with friends or with computers in the
// demolition derby or impromptu") there can be sides (js/teams.js) and computer rigs in it, and it can be had alone, from the menu.
//
//  - What a hit breaks, who tells whom and what it looks like are the Damage switch's (js/harm.js), with every switch on for as long as
//    it lasts. Afterwards the rigs are whole, each driver's own switch is as it was, and on a trail everyone is back where they were:
//    no obstacle is passed or missed by it, and the clock stood still.
//  - The rules are the derby's (js/derby-core.js): on your roof for four seconds, set back on your wheels at a price; no hits for a
//    while, counted out; a heat that drags wears everybody down. Weapons wait as they do there, and nothing flies. The ring is a
//    wall of light nobody gets out of (the owner, 2026-12-31: "I think you shouldn't be able to leave the ring. I think it should lock
//    you in there"): it stops a rig like the pit's wall, at any height, and costs it nothing.
//  - Each game says when its own rig is finished. One game keeps the result, the caller's; if it goes, the longest here of the others.
//  - Computer rigs (numbers from BOT up) are driven by the keeper's game with the derby's own driver, and shown by the others; a hit between one
//    of them and any rig is the derby's (`clash`), one between two people is the Damage switch's as ever. They carry no weapons.
//  - Kid controls drive along the trail and keep the rig whole, so whoever has them on sits it out.
// Messages are records on the Damage switch's own link (HarmLink), so the server needs to know nothing about it.
import * as THREE from "../vendor/three.module.min.js";
import { Damage, DerbyDriver, DERBY_LEVELS, TEAMS, WEAPONS, WAIT_OF, OVER, IDLE, WARN, tired, clash, rammed, fairSplit, wall } from "./derby-core.js";
import { sides, seatKeys, tidy } from "./teams.js";
import { trunks } from "./contact.js";
import { RemoteRig } from "./remote.js";
import { loadRig } from "./rig-model.js";
import { LEFT, AWAY, BUMPS, hooked } from "./derby-link.js";
import { Tangles } from "./tangle.js";
import { Impact } from "./impact.js";
import { Replay } from "./replay.js";
import { HIT } from "./contact.js";
import { diagram, plate, setPlate, crunch, groan } from "./damage-ui.js";
import { place } from "./race-core.js";
import { fmtTime } from "./hud.js";
import { RIG, POD } from "./rigs.js";
import { leave } from "./batpod.js";

export const CALL = -1;      // what a call for a demolition carries, where one for a race carries its distance
const SPOTS = 40, HERE = 41, START = 42, DONE = 43, QUIT = 44, BIKE = 45, BOTS = 46, SIDE = 47, HOOK = 48, FREE = 49, BOT = 900;
export const RING = 45, MOST_BOTS = 4, MOST = 6;      // metres from the middle to the ring
const LIGHTS = 3.4, GATHER = 12, QUIET = 12, SETTLED = 0.7, AGAIN = 6;      // seconds: from set to go; for everyone's ground to load; without a word before a driver is out; for the last two to be out together; between two uses of Back to trail
const GAVE_UP = "Dropped out", HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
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

// The same places with the sides at opposite ends: along the line between the two farthest apart. T: the side of each.
export function apart(q, T) {
  let a = q.at[0], b = q.at[0], far = -1; for (const p of q.at) for (const o of q.at) { const d = Math.hypot(p[0] - o[0], p[1] - o[1]); if (d > far) { far = d; a = p; b = o; } } const dx = b[0] - a[0], dz = b[1] - a[1], line = q.at.slice().sort((p, o) => (p[0] - o[0]) * dx + (p[1] - o[1]) * dz), red = T.filter(t => t === 1).length, at = [0, 0, red]; return T.map(t => line[at[t]++]);
}

// ---------------------------------------------------------------- one of them, from the call to the drive on
export class Brawl {
  constructor(g) { this.g = g; this.phase = ""; this.men = []; this.outs = []; this.off = new Set(); this.ready = {}; this.t = 0; this.plates = new Map(); this.bots = []; this.teams = new Map(); this.touches = new Map(); this.whereAt = 0; }
  get on() { return !!this.phase; }
  get h() { return this.g.harm; }
  get you() { return this.g.net ? num(this.g.net.you) : 1; }
  tell(...r) { const L = this.h.link; if (L) L.rec(...r); }
  // How it was set up last time: computer rigs with friends and alone, how good they are, and the sides (js/app.js shows it: spotSheet).
  get cfg() { const s = this.g.app.main.save, c = s.brawl && typeof s.brawl === "object" ? s.brawl : (s.brawl = { bots: 0, solo: 3, level: "medium" }); c.bots = Math.max(0, Math.min(MOST_BOTS, c.bots | 0)); c.solo = Math.max(1, Math.min(MOST_BOTS, c.solo === undefined ? 3 : c.solo | 0)); if (!DERBY_LEVELS[c.level]) c.level = "medium"; c.teams = tidy(c.teams); return c; }
  // Who would be in it now, people first.
  who() { const g = this.g, o = [{ id: this.you, name: "You", you: true }, ...[...g.remotes.values()].filter(r => r && r.seen).map(r => ({ id: num(r.id), name: r.name }))].sort((a, b) => a.id - b.id), n = this.count_(o.length); return [...o.map(q => Object.assign(q, { key: "p" + q.id })), ...Array.from({ length: n }, (_, k) => ({ id: BOT + k, key: "c" + (k + 1), name: "Computer " + (k + 1) }))]; }
  count_(men) { const c = this.cfg; return Math.min(this.g.net ? c.bots : c.solo, MOST - men); }
  get dmg() { return this.h.me && this.h.me.dmg; }
  get tired() { return tired(this.t); }
  get reload() { return WEAPONS.shell.wait; }
  car(id) { return id === this.you ? this.h.me : this.h.cars.find(c => (c.far || c.bot) && num(c.id) === id); }
  team(id) { return this.teams.get(id) || 0; }
  get sided() { return this.men.some(id => this.team(id)); }
  same(a, b) { const t = a && b && a !== b && this.team(this.id(a)); return !!t && t === this.team(this.id(b)); }
  // Nobody left to hit?
  get settled() { const l = this.standing, t = this.team(l[0]); return l.length < 2 || !!t && l.every(id => this.team(id) === t); }
  get victors() { return this.won != null && (this.won === this.you || !!this.team(this.you) && this.team(this.won) === this.team(this.you)); }
  id(c) { return c.you ? this.you : c.far || c.bot ? num(c.id) : 0; }
  isOut(id) { return this.outs.some(o => o.id === id); }
  get out() { return this.isOut(this.you); }
  get standing() { return this.men.filter(id => !this.isOut(id)); }
  // Do hits from this rig count, or on it? (Not those of somebody who sat it out and drives through.)
  fair(c) { return !!c && this.men.includes(this.id(c)); }
  // The same for one rig against another: nobody hurts their own side.
  hurts(c, by) { return this.fair(by) && !this.same(c, by); }
  pal(veh) { return this.same(this.h.of(veh), this.h.me); }
  // (vn: 9 from a weapon. Two people's rigs may catch on each other here; where a computer's is one of them, `_met` sees to it.)
  touched(a, b, vn) { if (b && !this.same(a, b) && (a.you || b.you)) this.idle = 0; if (this.hooks && b && vn !== 9 && !a.bot && !b.bot && !this.same(a, b) && this.phase === "run") this.hooks.met({ a, b, vn, x: HIT.px, z: HIT.pz }); }
  // Is a rig to stay where it is? True while a demolition is on, except when it moves one itself.
  holds() { return this.on && !this.moving; }
  name(id) { const c = this.car(id); return id === this.you ? "You" : c && c.name || this.names && this.names.get(id) || (id >= BOT ? "A computer" : "A friend"); }
  // The keeper of the result.
  get lead() { const L = this.men.filter(id => { if (id >= BOT) return false; if (id === this.you) return true; const c = this.car(id); return c && !this.off.has(id) && c.r.quiet < QUIET; }); return L.includes(this.by) ? this.by : Math.min(...L); }

  // ---------------------------------------------------------------- the call (js/together.js asks everyone, and calls these)
  // The key: says Ready to a call that is out, or opens the sheet where computers and teams are picked (js/app.js), whose key is `ask`.
  press() { const g = this.g; if (!this._may()) return; if (g.check && g.check.open) return g.check.press(CALL); g.app.spotSheet(this); }
  _may() { const g = this.g; if (this.on || g.race && g.race.on) return false; if (g.kid) { g.hud.say("Turn Kid controls off for a demolition: they keep the rig on the trail and in one piece.", 4); return false; } return true; }
  ask() {
    if (!this._may()) return; const all = this.who(), men = all.filter(q => q.id < BOT), T = sides(this.cfg.teams, all.map(q => q.key), men.length); if (men.length < 2 && all.length > 1) return this.go(CALL, [this.you]); if (this.g.check) this.g.check.press(CALL, [all.length - men.length, ...men.slice(0, 4).flatMap((q, i) => T[i] ? [q.id, T[i]] : [])]);
  }
  // more: how many computers, then the side of each driver as [id, side, ...] (what a call has room to say).
  what() { return "a demolition"; }
  more(m) { const n = m[0] || 0, i = m.findIndex((x, k) => k % 2 && x === this.you), T = TEAMS[i > 0 ? m[i + 1] : 0]; return [n ? "With " + n + (n > 1 ? " computers" : " computer") : "", m.length > 1 ? T ? (n ? "you" : "You") + " are on the " + T.name + " team" : (n ? "in" : "In") + " teams" : ""].filter(Boolean).join(", "); }
  go(_, ids) {
    if (this.on) return; this.next = null; const c = this.cfg, men = ids.length, B = this.count_(men), T = sides(c.teams, seatKeys(ids, B), men), rigs = this.g.app.main.mixRigs(B); ids = [...ids, ...rigs.map((_, k) => BOT + k)];
    const q = pitch(this.g, ids.length), n = [i1(q.x), i1(q.z), i1(q.R)]; if (T[0]) q.at = apart(q, T);
    if (T[0] || B) this.tell(...this.kept(SIDE, [Math.max(0, Object.keys(DERBY_LEVELS).indexOf(c.level)), ...ids.flatMap((id, i) => [id, T[i] || 0])])); if (B) this.tell(...this.kept(BOTS, rigs.flatMap((id, k) => [BOT + k, ...[...id].map(x => x.charCodeAt(0)), 0]))); ids.forEach((id, i) => n.push(id, i1(q.at[i][0]), i1(q.at[i][1]), i1(q.at[i][2] * 100))); this.tell(SPOTS, ...n); this.open(this.you, n);
  }
  // What comes before the places, sent or heard: the sides and the computers, kept until they are wanted (open).
  kept(what, r) {
    const N = this.next || (this.next = { teams: new Map(), level: "medium", bots: [] }); if (what === SIDE) { N.teams = new Map(); N.level = Object.keys(DERBY_LEVELS)[r[0]] || "medium"; for (let i = 1; i + 1 < r.length; i += 2) N.teams.set(r[i], r[i + 1]); }
    else { N.bots = []; for (let i = 0; i < r.length;) { const e = r.indexOf(0, i + 1), rig = RIG[String.fromCharCode(...r.slice(i + 1, e < 0 ? undefined : e))]; if (rig) N.bots.push({ id: r[i], rig }); if (e < 0) break; i = e + 1; } } return [what, ...r];
  }
  heard(from, what, r) {
    if (what === SIDE || what === BOTS) { if (!this.on) this.kept(what, r); else if (what === SIDE && this.phase === "set") { this.kept(what, r); this.teams = this.next.teams; this.next = null; } return; }
    if (what === SPOTS) { if (this.on) return; const ids = r.filter((_, i) => i > 2 && i % 4 === 3); if (this.g.check) this.g.check.close(); if (!ids.includes(this.you) || this.g.kid) { this.next = null; return this.g.hud.say(this.name(from) + "'s demolition is on without you. Drive on.", 4); } return void this.open(from, r); }      // (its sides and computers are not for the next one)
    if (what === DONE && !this.on && this.was) { this.was = false; return this.g.hud.news((this.team(r[1]) ? TEAMS[this.team(r[1])].name + " team" : r[1] === this.you ? "You" : this.name(r[1])) + " won the demolition.", 4); }
    if (!this.on || !this.men.includes(from)) return;
    if (what === HOOK || what === FREE) { const a = this.car(r[0]), b = this.car(r[1]); if (a && b && this.hooks && this.phase === "run") if (what === HOOK) this.hooks.hook(a, b, r.slice(2, 5).map(x => x / 100), r.slice(5, 8).map(x => x / 100), r[8] / 100, BUMPS[r[9]], BUMPS[r[10]]); else this.hooks.freed(a, b, r[2]); return; }
    if (what === HERE) this.here.add(from); else if (what === START) { if (this.phase === "set") { this.men = r.slice(); if (!r.includes(this.you)) { this.g.hud.say("They started without you.", 4); this.end(); } else this.count(); } }
    else if (what === DONE) this.finish(r.slice(1), r[0] / 10); else if (what === QUIT) this.off.add(from);
    else if (what === BIKE) { const c = this.car(from); if (c && c.far) { c.r.become(true, true); this.h.sync(); } }
  }

  // ---------------------------------------------------------------- everyone to their places
  async open(by, n) {
    const g = this.g, v = g.veh, h = this.h, run = this.run = (this.run || 0) + 1, gone = () => g.gone || this.run !== run || !this.on; this.by = by; this.x = n[0] / 10; this.z = n[1] / 10; this.R = n[2] / 10; this.men = []; this.at = new Map(); for (let i = 3; i + 3 < n.length; i += 4) { this.men.push(n[i]); this.at.set(n[i], [n[i + 1] / 10, n[i + 2] / 10, n[i + 3] / 1000]); }
    const N = this.next || { teams: new Map(), level: "medium", bots: [] }; this.next = null; this.teams = N.teams; this.level = N.level; this.touches = new Map(); this.phase = "set"; this.names = new Map(this.men.map(id => [id, this.name(id)])); this.outs = []; this.off.clear(); this.here = new Set(); this.ready = {}; this.t = 0; this.secs = 0; this.idle = this.over = this.back_ = 0; this.hits = 0; this.told = 0; this.won = null; this.shown = false; this.alone = 0; this.was = true; this.mine = v.p.slice(); g.app.clearDrive(); this._card(null);
    // as it was, to be put back
    this.keep = { s: g.s, clock: g.clock, started: g.started, done: g.done, on: h.on, open: !!(g.play || g.arena) }; g.busy = 0; g._then = null; g.done = false; g.result = null; g.aim = false; g.air = null; if (!g.net && g.convoy) { const C = this.parked = g.convoy; if (C.strap) C.unstrap(true); C.model.root.visible = false; this.parkedRig = g.convoyRig; g.convoy = g.convoyRig = null; }      // (the convoy rig sits it out, out of sight)
    for (const r of g.remotes.values()) if (r) { if (r.strap) r.unstrap(true); r.unwinch(true); r.untie(true); } v.winch = v.strap = v.strap2 = v.push = null; if (v.man) { v.man = null; if (g.gadgets) g.gadgets.set("fly", false); }
    if (g.drone > 0) { g.drone = 0; g.droneModel.hide(); } g.hud.call("Demolition", (!g.net ? "Right here" : by === this.you ? "You called it" : this.name(by) + " called it") + ". " + (this.sided ? this.team(this.you) ? "You are on the " + TEAMS[this.team(this.you)].name + " team" : "Two teams" : "Last rig running wins"), 4); g.hud.sync(); this.keyShow();
    if (g.pod) await g.resetTumbler(true); if (gone()) return; h.over = false; h.fresh(h.me); h.turn(true); h.sync(); for (const c of h.cars) { c.dmg.given = c.dmg.wrecks = c.dmg.best = 0; }
    if (g.rig.jet) await g.stock.fill(POD); if (gone()) return; h.me.dmg.spare = !!g.rig.jet; await this._build(N.bots.filter(b => this.men.includes(b.id)), run); if (gone()) return;
    const my = this.at.get(this.you); await this._ground(my[0], my[1]); if (gone()) return; this._put(...my); for (const b of this.bots) this._set(b); this._ring(); if (h._bar) h._bar(true); this.here.add(this.you); this.tell(HERE);
  }
  // ---------------------------------------------------------------- the computer's rigs
  get keeps() { return this.lead === this.you; }
  get vehs() { return this.on ? this.bots.map(b => b.r.veh) : []; }
  owns(veh) { return this.bots.some(b => b.mine && b.r.veh === veh); }
  async _build(list, run) {
    this._clear(); const g = this.g, names = new Map(), mine = this.by === this.you;
    for (const q of list) {
      let asset; try { asset = await loadRig(q.rig, { low: g.settings.quality === "low", kit: g.kit }); } catch (e) { console.error(e); continue; } if (g.gone || this.run !== run || !this.on) return; const n = (names.get(q.rig.name) || 0) + 1; names.set(q.rig.name, n);
      const name = q.rig.name + (n > 1 ? " (" + n + ")" : ""), gear = ["stock", ...(q.rig.comes || [])], r = new RemoteRig(g, { id: "c" + q.id, name, rig: q.rig.id, gear }, q.rig, asset); r.veh.rain = g.rain; r.near = !g.net || !!g.net.local; r.delay = 0.09; r.seen = true; r.model.root.visible = true; this.bots.push({ id: q.id, r, mine, k: q.id - BOT });
    }
    this.h.sync();
  }
  _clear() { for (const b of this.bots) { this.g.scene.remove(b.r.model.root); b.r.dispose(); } if (this.bots.length) { this.bots = []; if (!this.g.gone) this.h.sync(); } }
  _drv(b) { return new DerbyDriver(this.level, 7 + b.k * 13 + Math.round(Math.abs(this.x) + Math.abs(this.z))); }
  // One of them on its place, settled; `at`: another one than its own.
  _set(b, at = this.at.get(b.id)) {
    const v = b.r.veh, w = this.g.world, c = this.car(b.id); v.place(...at); for (const k of v.wheels) { k.spin = 0; k.dLat = k.dLong = 0; } v.steer = 0; for (let i = 0; i < 70; i++) v.step(1 / 60, HOLD); if (!isFinite(v.p[1]) || v.upY < 0.7) { w.nearestOnPath(at[0], at[1]); const o = w.pathAt(w.ns, {}); v.place(o.x, o.z, at[2]); for (let i = 0; i < 70; i++) v.step(1 / 60, HOLD); } v.events.length = 0; if (c) { c.rest = v.wheels.map(k => k.c); c.off = c.stay = c.over = 0; c.mark = [v.p[0], v.p[2]]; if (!c.drv && b.mine) c.drv = this._drv(b); }
  }
  _back(b) { const near = p => Math.min(99, ...this.standing.filter(id => id !== b.id).map(id => { const q = this.car(id); return q ? Math.hypot(q.veh.p[0] - p[0], q.veh.p[2] - p[1]) : 99; })); this._set(b, [...this.at.values()].reduce((a, q) => near(q) > near(a) ? q : a)); }
  // Everybody in it, in the same order all the time, as the derby's rules want them.
  _field() {
    const F = this.men.map(id => { const c = this.car(id); if (!c || c.gone) return { gone: true, dmg: { dead: "Away" } }; c.team = this.team(id); c.man = id < BOT; if (!c.far && c.dmg.safe > 0) { if (c.veh.time < c.dmg.safe) return { gone: true, dmg: c.dmg }; c.dmg.safe = -1; } return c; }); F.last = this.touches; return F;      // (safe: just off the Tumbler, by that rig's own clock)
  }
  // Their part of one step of the physics.
  step(dt) {
    if (this.on && this.hooks && (this.phase === "run" || this.phase === "over")) this.hooks.step(dt);
    if (!this.on) return; if (this.phase !== "set") this._lock(this.h.me, this.g.veh); if (!this.bots.length) return; const g = this.g, run = this.phase === "run", F = this._field(), pit = this.pit || (this.pit = { open: true, out: (x, z) => Math.hypot(x - this.pit.cx, z - this.pit.cz) - this.R + 5 }); pit.cx = this.x; pit.cz = this.z;
    if (this.keeps && this.bots.some(b => !b.mine)) this._adopt();
    for (const b of this.bots) {
      const c = this.car(b.id); if (!b.mine || !c || c.gone) continue; const v = c.veh, D = c.dmg; if (!run) { c.inp = HOLD; v.step(dt, HOLD); v.events.length = 0; continue; } if (D.dead && c.outT > 2 && Math.hypot(v.v[0], v.v[1], v.v[2]) < 0.12) { v.v.fill(0); continue; }
      c.inp = D.drive(c.drv.input(dt, c, F, pit)); D.step(dt, c.inp.drive); v.step(dt, c.inp); v.events.length = 0; trunks(v, g.world); if (g.city) g.city.collide(v, v.rig.w * 0.55); this._lock(c, v); if (D.dead) continue;
      if (v.upY < 0.25 && v.speed < 4 && (c.over += dt) > OVER) { c.over = 0; D.take({ dmg: 14, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, this.t); v.place(v.p[0], v.p[2], v.heading()); }
      // down a bank, or not getting anywhere: set down again, as a person would ask to be
      if (!c.mark || Math.hypot(v.p[0] - c.mark[0], v.p[2] - c.mark[1]) > 2) { c.mark = [v.p[0], v.p[2]]; c.stay = 0; } else c.stay += dt; if (!isFinite(v.p[0] + v.p[1] + v.p[2]) || c.stay > 8) this._back(b);
      if ((c.idle = (c.idle || 0) + dt) > IDLE + WARN && !this.settled) D.kill("Counted out: no hits", false);
    }
    const some = (a, b) => !!(a.bot || b.bot); if (run) clash(F, this.t, h => this._met(h), this.h.link ? (a, b, h) => this.h.link.ram(a, b, h) : null, some); else clash(Object.assign(F.map(c => c.gone ? c : { veh: c.veh, far: c.far, bot: c.bot }), { last: this.touches }), this.secs, null, null, some);
  }
  // The ring: nobody is let out of it. How hard it was hit, in m/s. (A rig that is a long way out comes back in a slide, not in a jump.)
  _lock(c, v) {
    if (this.moving || !c) return 0; const P = this.edge || (this.edge = { out: (x, z) => Math.hypot(x - this.x, z - this.z) - this.R }), x = v.p[0], z = v.p[2], q = c.ring && c.ring.veh === v ? c.ring : (c.ring = { veh: v }), hurt = v.harm; v.harm = null; const vn = wall(P, q, this.secs); v.harm = hurt; if (!vn) return 0;      // (light, not stone: no harm done)
    const dx = v.p[0] - x, dz = v.p[2] - z, l = Math.hypot(dx, dz); if (l > 0.6) { v.p[0] = x + dx / l * 0.6; v.p[2] = z + dz / l * 0.6; } if (vn > 2.5 && q.wallT === this.secs) { const a = Math.atan2(v.p[2] - this.z, v.p[0] - this.x); this.glow = 1; if (this.g.parts) for (let i = 0; i < 14; i++) { const b = a + (Math.random() - 0.5) * 0.06, s = Math.random() * 3; this.g.parts.emit(this.x + Math.cos(b) * this.R, v.p[1] + Math.random() * 1.6, this.z + Math.sin(b) * this.R, -Math.cos(b) * s, 1 + Math.random() * 3, -Math.sin(b) * s, 1, 0.55, 0.12, 1, 0.05, 0.35 + Math.random() * 0.4, 7, 0.4); }
      if (c.you) { crunch(this.g.sound, Math.min(0.5, vn / 24), 0); if (this.g.input.pads) this.g.input.pads.pulse(Math.min(0.7, vn / 16), 120); if (!this.hits++) this.g.hud.say("The ring holds everybody in until one is left.", 3); } } return vn;
  }
  _met(h) { if (this.hooks) this.hooks.met(h); if (this.g.impact && !h.pals && (h.a.you || h.b.you)) this.g.impact.hit(Math.max(h.da || 0, h.db || 0), !!(h.a.dmg.dead || h.b.dmg.dead)); for (const [c, d] of [[h.a, h.da], [h.b, h.db]]) { if (!h.pals) { if (c.you) this.idle = 0; else c.idle = 0; } if (c.drv) c.drv.bumped(h.vn); this.h.felt(c, Math.max(d, h.pals ? h.vn : 0)); } if ((h.a.you || h.b.you) && this.g.input.pads) this.g.input.pads.pulse(Math.min(1, 0.2 + h.vn / 13), 140); }
  // Another game says one of its rigs met one of ours (js/harm.js).
  rammed(c, by, hit) { if (this.phase !== "run") return; const F = this._field(); if (!F.includes(c) || !F.includes(by)) return; const got = rammed(F, c, by, hit, this.t); if (!this.same(c, by)) { if (c.you) this.idle = 0; else c.idle = 0; } if (c.drv) c.drv.bumped(hit.vn); if (got) this.h.felt(c, got); }
  // The keeper has gone: they are ours to drive from here on.
  _adopt() { for (const b of this.bots) { if (b.mine) continue; b.mine = true; const c = this.car(b.id); if (!c) continue; c.far = false; c.drv = this._drv(b); c.idle = c.off = c.stay = c.over = 0; c.veh.w.fill(0); c.dmg._apply(); } }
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
  count() { this._heavy(); this.phase = "count"; this.secs = -LIGHTS; this.last = 9; this._ring(); this.g.app.clearDrive(); this.keyShow(); }

  // Bumpers that hook, time that slows on a huge hit, and the last knockout once more: the derby's, for as long as this lasts.
  _heavy() {
    const g = this.g, id = c => this.id(c), near = (a, b) => a.you || b.you; if (g.replay) g.replay.dispose(); this.hooks = new Tangles(id, g.net ? { hook: h => this.tell(HOOK, ...hooked(h, id)), free: (h, torn) => this.tell(FREE, id(h.a), id(h.b), torn) } : null, 7 + Math.round(Math.abs(this.x)));
    this.hooks.told = (what, h) => { const n = near(h.a, h.b), up = !this.out && this.phase === "run"; if (what === "hook") { if (n) { crunch(g.sound, 0.45, 0); if (up) { this.call("Hooked together", false, true); g.hud.say("Your bumpers are locked. Pull away to tear loose.", 3); } } } else if (h.torn) { crunch(g.sound, 0.5, n ? 0 : 12); if (n && up) g.hud.say((h.torn === "bumperF" ? "A front" : "A rear") + " bumper tore off. You are loose.", 2.5); } };
    this.again = false; if (g.sling) return; g.impact = new Impact(g); g.replay = new Replay(g, { scrap: this.h.scrap, out: (x, z) => fits(g, x, z, null, 3) ? Math.hypot(x - this.x, z - this.z) - this.R : 4, floor: (x, z) => g.world.height(x, z) || 0, crunch: (k, far) => crunch(g.sound, k, far), hide: on => { for (const p of this.plates.values()) if (p.tag) p.tag.visible = !on; if (this.band) this.band.visible = !on; } }); g.replay.done = () => { this.secs = Math.max(this.secs, 2.7); };
  }
  _again() {
    this.again = true; const g = this.g, o = this.outs[this.outs.length - 1], c = o && this.car(o.id), by = c && c.dmg.last && this.h.cars.find(q => q.dmg === c.dmg.last); if (!c || this.box || this.t - o.t > 2.5 || !/dead|gone|No wheels|Overheated/.test(o.why)) return false; const n = c.you ? "you" : this.name(o.id);
    return g.replay.play(c, by && by !== c ? this.name(this.id(by)) + " finished " + n : c.you ? "You are out" : n + " is out");
  }

  // ---------------------------------------------------------------- once a frame
  update(dt) {
    if (!this.on) return; const g = this.g, h = this.h, D = this.dmg; if (!D) return; g.hintCool = Math.max(g.hintCool || 0, 1); this.secs += dt;
    if (this.phase === "set") {
      if (this.lead === this.you && this.here.has(this.you) && (this.men.every(id => id >= BOT || this.here.has(id) || !this.car(id)) || this.secs > GATHER)) { const ids = this.men.filter(id => (id >= BOT || this.here.has(id)) && this.car(id)); if (ids.length < 2) { g.hud.say("Nobody else made it. Drive on.", 4); return this.end(); } this.men = ids;
        if (this.sided && !fairSplit(ids.map(id => this.team(id)))) { ids.forEach((id, i) => this.teams.set(id, ids.length > 2 ? i % 2 + 1 : 0)); this.tell(SIDE, Math.max(0, Object.keys(DERBY_LEVELS).indexOf(this.level)), ...ids.flatMap(id => [id, this.team(id)])); }      // (one side did not make it)
        this.tell(START, ...ids); this.count(); }
      else if (this.secs > GATHER * 2) { g.hud.say("The demolition is off.", 4); this.end(); } return;
    }
    if (this.phase === "count") { const n = Math.ceil(-this.secs); if (n !== this.last && n > 0 && n < 4) { this.call(String(n)); g.sound.click(); } this.last = n; if (this.secs < 0) return; this.phase = "run"; this.t = 0; g.started = true; this.call("Go", true); g.sound.clunk(); }
    this.t += dt; for (const id of this.men) if (!this.isOut(id)) { const c = this.car(id); if (!c && id >= BOT) continue; const why = !c || this.off.has(id) ? LEFT : c.dmg.dead || (c.far && !c.bot && !c.r.near && c.r.quiet > QUIET ? AWAY : ""); if (why) this._outed(id, c, why); }
    for (const b of this.bots) if (!b.mine) b.r.advance(dt, performance.now() / 1000);
    if (g.replay && (this.phase === "run" || this.phase === "over" && this.secs < 1.05)) g.replay.record(dt, this.men.map(id => this.car(id)).filter(Boolean), this.standing.length, this.phase === "over"); { const q = this.hooks && this.hooks.of(h.me); if (q && q.load > 0.25) groan(g.sound, q.load); }
    if (this.phase === "over" && g.replay && !this.again && this.secs >= 1.05 && this._again()) return;
    if (this.phase === "over") { if (!this.shown && this.secs > 2.6) this._result(); if (this.secs > 7.5) this.end(); return; }
    if (!this.out) this._mine(dt, D); else if (!this.shown && this.t - this.outAt > 3) this._result();
    if (this.settled && (this.alone += dt) > SETTLED && this.lead === this.you) { const p = this.order(); this.tell(DONE, i1(this.t), ...p); this.finish(p, this.t); }
  }
  // What the rules have to say about your own rig.
  _mine(dt, D) {
    const g = this.g, v = g.veh, c = this.h.me, T = () => v.time; if (D.bail) { const why = D.bail; if (this.launch()) this.call("Batpod away", true); else { D.bail = ""; D.kill(why); } return; }
    if (v.upY < 0.25 && v.speed < 4) { if ((this.over += dt) > OVER) { this.over = 0; D.take({ dmg: 14, kind: "wall", at: [0, v.rig.roof - v.cgH, 0], dir: [0, -1, 0] }, T()); if (!D.dead) { v.place(v.p[0], v.p[2], v.heading()); g.hud.say("Back on your wheels. The roof took a beating.", 3); } } } else this.over = 0;
    this.idle += dt; const left = Math.ceil(IDLE + WARN - this.idle); if (this.idle > IDLE && left !== this.told) { this.told = left; if (left % 5 === 0 || left < 4) g.hud.say("Hit somebody. Counted out in " + left + " seconds.", 1.6); } if (left <= 0) D.kill("Counted out: no hits", false);
  }
  _outed(id, c, why) {
    this.outs.push({ id, t: this.t, why }); const g = this.g, me = id === this.you; crunch(g.sound, 0.9, me ? 0 : 12); if (me) { this.outAt = this.t; if (this.phase === "run") { this.call("You're out", true); g.hud.say(c.pod && !/^(Counted|Left|Dropped)/.test(why) ? "The Batpod is finished. You are off it and in one piece." : why + ".", 4); } }
    else if (this.phase === "run") this.call(c && c.dmg.last === this.dmg && /dead|gone|No wheels|Overheated/.test(why) ? this.name(id) + " wrecked" : this.name(id) + (why === LEFT || why === GAVE_UP ? " left" : " is out"), false, true);
  }
  // Who came where, the winner first. The last two out together: whoever dealt out more.
  order() {
    const o = this.outs.slice(), left = this.standing; if (!left.length && o.length > 1) { const a = o[o.length - 1], b = o[o.length - 2], d = q => { const c = this.car(q.id); return c && q.why !== LEFT ? c.dmg.given : -1; }; if (a.t - b.t < SETTLED + 0.3 && d(b) > d(a)) { o[o.length - 1] = b; o[o.length - 2] = a; } } const g = id => { const c = this.car(id); return c ? c.dmg.given : 0; }, all = [...left.sort((a, b) => g(b) - g(a)), ...o.reverse().map(q => q.id)], T = this.team(all[0]); return T ? [...all.filter(id => this.team(id) === T), ...all.filter(id => this.team(id) !== T)] : all;
  }
  finish(places, t) {
    if (this.phase === "over" || !places.length) return; this.phase = "over"; this.secs = 0; this.t = Math.max(this.t, t); this.places = places; this.won = places[0]; this.shown = false; this._card(null); const g = this.g;
    if (this.victors) { this.call(this.sided ? "Your team wins" : "Last rig running", true); if (g.parts) for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, s = 2 + Math.random() * 5, p = g.veh.p; g.parts.emit(p[0], p[1] + 1.2, p[2], Math.cos(a) * s, 4 + Math.random() * 6, Math.sin(a) * s, 1, 0.7, 0.25, 1, 0.07, 0.9 + Math.random() * 0.6, 7, 0.5); } } else this.call((this.sided ? TEAMS[this.team(this.won)].name + " team" : this.name(this.won)) + " wins", true);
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
    const go = leave(g.veh, (x, z) => fits(g, x, z, y, 1.4) && !this.h.cars.some(c => !c.you && Math.hypot(c.veh.p[0] - x, c.veh.p[2] - z) < 2.6)); this.tell(BIKE); g.podOut(g.stock.take(POD), go); this.h.sync(); this.idle = 0; if (this.h._bar) this.h._bar(true); return true;
  }
  drop() { const D = this.dmg; if (this.phase === "run" && D && !D.dead) { D.bail = ""; D.kill(GAVE_UP, false); } }
  // The switch in the menu, in the middle of one: kept for afterwards.
  keepDamage(on) { if (!this.on) return false; this.keep.on = on; return true; }

  // ---------------------------------------------------------------- the end of it
  // You are out and drive on, or it is over: whole again, your own switch, your own place.
  async end() {
    if (!this.on || this.ending) return; this._light(); const g = this.g, h = this.h, v = g.veh, K = this.keep, run = this.run; this.ending = true; if (this.phase !== "over") this.tell(QUIT); else this.was = false;
    try { if (g.pod) await g.resetTumbler(true); if (g.gone) return; h.fresh(h.me); h.sync(); g.clock = K.clock; g.started = K.started; if (!K.open && !g.drag) { if (K.done) { K.s = g.world.startS || 0; g.clock = g.penalty = 0; g.obNext = 0; g.obState = []; g.obTold = -1; g.skipped = false; } g.world.pathAt(K.s, this._o = this._o || {}); await this._ground(this._o.x, this._o.z); if (g.gone) return; } }
    catch (e) { console.error(e); } finally { this.ending = false; }
    if (g.gone || this.run !== run) return; this.phase = ""; this._clear(); this._unpark(); if (this.band) { g.scene.remove(this.band); this.band.geometry.dispose(); this.band.material.dispose(); this.band = null; } for (const c of this.plates.values()) this._unplate(c); this.plates.clear(); for (const r of g.remotes.values()) if (r) r.tag.visible = r.seen;
    if (K.open) { const at = [v.p[0], v.p[2], v.heading()]; if (!(v.upY > 0.8) || !fits(g, at[0], at[1], null, 1.6)) { if (g.arena) g._spawn(0); else this._put(...this.at.get(this.you)); } else this._put(...at); } else { g._spawn(K.s, true); if (g.view && g.view.update) for (let i = 0; i < 12; i++) if (!g.view.update(v.p[0], v.p[2], 6)) break; g._camera(1, true); }
    h.turn(K.on); h.fresh(h.me); h._bar(true); g._podKeys(); if (g.gadgets && g.rig.jet) g.gadgets._panel(); g.hud.sync(); this.keyShow(); if (!K.open && !g.drag) g.hud.say("Your rig is whole again, and back where you were.", 4);
  }
  _light() { const g = this.g; if (g.replay) g.replay.dispose(); g.replay = g.impact = null; this.hooks = null; }
  _unpark() { const C = this.parked; if (!C) return; this.parked = null; this.g.convoy = C; this.g.convoyRig = this.parkedRig; C.model.root.visible = true; }
  // Somebody in it has loaded the game again, so they are not in it any more; and we have, or our connection was gone long enough for a new seat.
  back(id) { if (this.phase === "run" && this.men.includes(id)) this.off.add(id); }
  reseated() { if (!this.on) return; this.g.hud.say("Your connection was away too long, and the demolition went on without you.", 6); this.end(); }

  // ---------------------------------------------------------------- on screen
  ui() {
    const g = this.g, hud = g.hud, b = this.key = el("button", "key"); b.type = "button"; b.append(el("span", null, "Demolition")); b.title = "A demolition, right here: pick computers and teams, and ask " + (g.net && !g.net.local ? "everyone" : "the other driver") + ". Damage is on for all of you while it lasts, and the last rig or team running wins"; b.onclick = () => this.press();
    hud.acts.insertBefore(b, hud.actsFold); hud.act.demolition = b; this.callEl = el("div", "arenacall"); this.callEl.setAttribute("aria-live", "polite"); hud.msg.append(this.callEl); this.callEl.addEventListener("animationend", () => this.callEl.classList.remove("show")); this.keyShow();
  }
  keyShow() { if (this.box && !this.on && this.g.check && this.g.check.open) this._card(null); if (this.on && this.g.race) this.g.race.keyShow(); if (this.key) this.key.hidden = !this.g.net || this.on || !!(this.g.race && this.g.race.on) || !!(this.g.check && this.g.check.open); }
  call(text, big, news) { const c = this.callEl; if (!c || news && this.g.settings.news === false) return; c.innerHTML = ""; c.append(el("b", null, text)); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
  // For the bar with the picture of the rig (js/harm.js): how many are left, and the time.
  line() { const t = Math.floor(this.phase === "run" || this.phase === "over" ? this.t : 0); return (this.phase === "set" ? "Get set" : this.sided ? this.standing.filter(id => this.team(id) === 1).length + " v " + this.standing.filter(id => this.team(id) === 2).length : this.out ? "Out" : this.standing.length + " left") + "|" + Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); }
  // The ring: a wall of light as high as a truck, bright along the ground and along its top.
  _ring() {
    const g = this.g, w = g.world, n = 160, up = [[-0.4, 1], [0.45, 0.42], [3.3, 0.13], [3.42, 0.8], [3.6, 0.8]], k = up.length, P = new Float32Array((n + 1) * k * 3), C = new Float32Array((n + 1) * k * 4), I = [], y0 = g.veh.p[1]; if (this.band) { g.scene.remove(this.band); this.band.geometry.dispose(); this.band.material.dispose(); }
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, x = this.x + Math.cos(a) * this.R, z = this.z + Math.sin(a) * this.R, post = i % 8 ? 1 : 2.4; let y = w.height(x, z); if (y == null || !isFinite(y)) y = y0;
      up.forEach(([h, o], j) => { const q = i * k + j; P.set([x, y + h, z], q * 3); C.set([1, 0.33, 0.02, Math.min(1, o * post)], q * 4); if (i < n && j < k - 1) I.push(q, q + 1, q + k, q + 1, q + k + 1, q + k); });
    }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("color", new THREE.BufferAttribute(C, 4)); G.setIndex(I); this.band = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); this.band.frustumCulled = false; this.band.renderOrder = 6; g.scene.add(this.band);
  }
  // After the rigs have been set where they are: a plate with its health over each of the others.
  draw() {
    if (!this.on) return; const g = this.g; if (this.band) { const v = g.veh, d = this.R - Math.hypot(v.p[0] - this.x, v.p[2] - this.z); this.glow = Math.max(0, (this.glow || 0) - 0.04); this.band.material.opacity = Math.min(1, (d < 12 ? 0.9 : 0.7) + this.glow * 0.3); }
    for (const id of this.men) { if (id === this.you) continue; const c = this.car(id); let p = this.plates.get(id); if (c && c.bot) c.model.sync(c.far ? c.r.inp : c.inp || HOLD); if (!c || !c.r.seen) { if (p) { this._unplate(p); this.plates.delete(id); } continue; } if (!p) { this.plates.set(id, p = { r: c.r, name: c.name, dmg: c.dmg, veh: c.veh, team: this.team(id) }); p.tag = plate(p); g.scene.add(p.tag); } p.dmg = c.dmg; c.r.tag.visible = false; setPlate(p, g.camera); }
  }
  _unplate(p) { this.g.scene.remove(p.tag); p.tag.material.map.dispose(); p.tag.material.dispose(); }
  // How it went, or that you are out of it.
  _result() {
    this.shown = true; const done = this.phase === "over", D = id => { const c = this.car(id); return c && c.dmg; }, n = this.men.length, pos = done ? this.places.indexOf(this.you) + 1 : n - this.outs.findIndex(o => o.id === this.you), list = el("ul"), key = (t, cls, fn) => { const b = el("button", "key key-small " + cls); b.type = "button"; b.append(el("span", null, t)); b.onclick = fn; return b; }, keys = el("div", "rc-keys");
    if (done) this.places.forEach((id, i) => { const d = D(id), T = this.team(id), li = el("li", T ? this.team(this.won) === T ? "yes" : "" : i ? "" : "yes"); li.append(el("span", T ? "t" + T : null, T ? this.name(id) : place(i + 1) + " " + this.name(id)), el("i", null, d ? Math.round(d.given * 10).toLocaleString("en-US") + (d.wrecks ? " · " + d.wrecks + (d.wrecks > 1 ? " wrecks" : " wreck") : "") : "left")); list.append(li); });
    const box = el("div", "readycard panel"); box.setAttribute("role", "status"); box.append(el("b", null, this.sided ? done ? this.victors ? "Your team won" : TEAMS[this.team(this.won)].name + " team won" : "You're out. Your team fights on" : done ? this.won === this.you ? "You won" : this.name(this.won) + " won" : "You're out, " + place(pos) + " of " + n)); if (done) box.append(list, el("p", "rc-sum", (this.sided ? "" : place(pos) + " of " + n + " · ") + fmtTime(this.t)));
    if (done) keys.append(key("Again", "key-amber", () => { this._card(null); this.end().then(() => this.ask()); }), key("Change", "", () => { this._card(null); this.end().then(() => this.press()); }), key("Drive on", "", () => { this._card(null); this.end(); })); else keys.append(key("Drive on", "key-amber", () => { this._card(null); this.end(); }), key("Keep watching", "", () => this._card(null))); box.append(keys); this._card(box);
  }
  _card(box) { if (box && this.g.replay && this.g.replay.on) this.g.replay.dispose(); const m = this.g.hud.msg; clearTimeout(this.cardT); if (this.box) this.box.remove(); this.box = box; m.classList.toggle("asking", !!box || !!(this.g.check && this.g.check.box)); if (box) { m.prepend(box); if (this.phase === "over") this.cardT = setTimeout(() => this._card(null), 20000); } this.g.hud.fit(true); }
  dispose() { this._light(); this.run = -1; this._unpark(); this._clear(); this.phase = ""; clearTimeout(this.cardT); if (this.box) this.box.remove(); for (const c of this.plates.values()) this._unplate(c); this.plates.clear(); if (this.band) { this.g.scene.remove(this.band); this.band = null; } }
}
