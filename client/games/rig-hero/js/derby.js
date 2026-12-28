// The demolition derby: its own game mode (the home screen's Derby tile), in a small pit on the freestyle arena's ground
// with the same stands round it. Everybody hits everybody, metal bends, panels and wheels come off, engines die, weapons do
// real harm, and the last rig running wins. What a hit does, the computer's driving and the rules of a heat are in
// js/derby-core.js; how metal bends is in js/wreck.js; this puts them on the screen. Damage counts nowhere else in the game.
import * as THREE from "../vendor/three.module.min.js";
import { Arena } from "./arena.js";
import { CrowdSound } from "./crowd-sound.js";
import { Damage, DerbyDriver, Heat, WEAPONS, ROUND_OF, WAIT_OF, IDLE, WARN, armsOf, grid, ray, strike, score, local, turnIn } from "./derby-core.js";
import { Wreck, Hull, Scrap, wreckReady } from "./wreck.js";
import { Gadgets } from "./gadgets.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { wheelSpray } from "./scenery.js";
import { arm as aimGun, train } from "./cannon.js";
import { place } from "./race-core.js";
import { DerbyLink, LEFT } from "./derby-link.js";
import { RemoteRig } from "./remote.js";
import { RIG } from "./rigs.js";

const PIT = [38, 25, 13];                 // half its length, half its width, the round of its corners, m
const LIGHTS = 3.4;                       // seconds from the first call to the start
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
// triangles for a body and for each wheel: [yours, a rival's]
const BUDGET = { low: [[14000, 2400], [7000, 1100]], medium: [[42000, 9000], [13000, 4200]], high: [[70000, 20000], [24000, 8000]] };
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SAY = { radiator: "Radiator holed. Go easy on the gas or the engine cooks.", steering: "Steering bent. It pulls to one side now.", weapons: "Your weapons are knocked out.", heat: "Overheating. The engine will not last." };

// A rival's weapons: the same ones the player has, worked by the computer and heard from where it stands.
class RivalArms extends Gadgets {
  constructor(g, c) { super({ rig: c.rig, veh: c.veh, model: c.model, gear: new Set(), guns: () => g.guns(), world: g.world, scene: g.scene, parts: g.parts, app: g.app, settings: g.settings, sound: g.sound, derby: g.derby, convoy: null, net: null, done: false, get paused() { return g.paused; }, feel: { tap() {} }, input: {}, hud: { bare: true, say() {} } }); this.real = g; }
  _burst(f, type, q, gain, len) { const a = this.g.veh.p, b = this.real.veh.p, d = Math.hypot(a[0] - b[0], a[2] - b[2]); super._burst(f, type, q, gain / (1 + d * 0.09), len); }
}

export class Derby extends Arena {
  constructor(game) { super(game); this.on = true; game.derby = this; this.setup = game.derbySetup; this.cars = []; this.state = "grid"; this.held = !!game.net; this.t = -LIGHTS; this.names = new Map(); this.hot = 0; this.outAt = -1; this.told = 0; this.link = game.net ? new DerbyLink(this) : null; }
  // ------------------------------------------------------------ the pit (js/arena.js draws it from these)
  _size() { return { floor: PIT, y: this.w.meta.arena.y }; }
  get show() { return { name: "DEMOLITION DERBY", led: "LAST RIG RUNNING", bank: 0.34, rise: 3.5 }; }
  _layout() {}
  add(x, z) { this.top = null; const d = this.out(x, z); return d > 0.6 ? Math.min(10, 1.2 + (d - 0.6) * 1.9) : 0; }      // past the wall, only the camera minds
  surf() { return -1; }

  async load() {      // the rigs, taken apart so they can be wrecked
    const g = this.g, Q = BUDGET[g.settings.quality] || BUDGET.medium; await wreckReady(); this.scrap = new Scrap(g.scene, this, g.parts, g.settings.quality === "low" ? 14 : 30); const env = g.scene.environment;
    const add = this._add = (c, k, budget = Q[k ? 1 : 0]) => { c.k = k; c.arms = armsOf(c.rig); c.ready = {}; c.dmg = new Damage(c.rig, c.veh); c.wreck = c.rig.tracks ? new Hull(c.rig, c.veh, c.model, this.scrap) : new Wreck(c.rig, c.veh, c.model, this.scrap, { triangles: budget[0], wheel: budget[1], merged: k > 0 || g.settings.quality === "low", fold: ({ low: [0.3, 0.42], medium: [0.17, 0.27], high: [0.14, 0.22] }[g.settings.quality] || [0.17, 0.27])[k ? 1 : 0], env, engine: c.dmg.eng }); c.seen = 0; this.cars.push(c); };
    add({ rig: g.rig, veh: g.veh, model: g.model, name: "You", you: true, man: true }, 0);
    const names = new Map([[g.rig.name, 1]]), seats = this.link ? [] : this.setup.cars;      // (with other people in the pit, who else there is comes later: field)
    for (let k = 0; k < seats.length; k++) {
      const rig = RIG[seats[k].rig]; if (!rig) continue; let asset; try { asset = await loadRig(rig); } catch (e) { console.error(e); continue; }
      const gear = new Set([...(seats[k].gear || []), ...(rig.comes || [])]), veh = new Vehicle(rig, gear, this.w, {}), n = (names.get(rig.name) || 0) + 1; names.set(rig.name, n); veh.rain = g.rain;
      const model = buildRig(rig, veh, gear, asset), c = { rig, veh, model, name: n > 1 ? rig.name + " (" + n + ")" : rig.name }; g.scene.add(model.root);
      add(c, k + 1); c.drv = new DerbyDriver(this.setup.level, (this.setup.seed || 1) + k * 13); if (c.rig.cannon && this.setup.weapons) aimGun(c.veh); else if (c.arms.length && this.setup.weapons) { c.armed = true; } c.tag = this._plate(c); g.scene.add(c.tag);
    }
    g.strike = s => this.strike(s); this.heat = new Heat(this, this.cars, (e, h) => this._told(e, h)); this.me = this.cars[0];
  }
  // With other people (js/derby-link.js): everybody who is in this heat, in the same order in every game. S.men: the players'
  // seat numbers; S.rivals: the computer's rigs, which the lead's game drives and the others are shown.
  async field(S, link) {
    const g = this.g, mine = +link.you.slice(1), cars = [], names = new Map(), id = n => [link.you, ...g.net.drivers.map(d => d.id)].find(i => +i.slice(1) === n), now = () => performance.now(); this.setup = { level: S.level, weapons: S.weapons, seed: S.seed, cars: S.rivals }; this.n = S.men.length + S.rivals.length; const own = this.cars; this.cars = []; g.hud.say("Rigs into the pit…", 3);
    for (let k = 0; k < S.men.length; k++) {
      const n = S.men[k]; if (n === mine) { own[0].k = k; own[0].id = link.you; cars.push(own[0]); continue; }
      let r = null; for (const t = now(); !(r = g.remotes.get(id(n))) && id(n) && now() - t < 10000 && !g.gone;) await new Promise(f => setTimeout(f, 100)); if (g.gone) return; if (!r) continue;      // (their model is still coming down)
      const c = { rig: r.rig, veh: r.veh, model: r.model, name: r.name, far: true, man: true, id: r.id, no: n, r }; r.delay = 0.07; this._add(c, k + 1); c.k = k; cars.push(c);
    }
    for (let j = 0; j < S.rivals.length; j++) {
      const rig = RIG[S.rivals[j].rig]; if (!rig) continue; let asset; try { asset = await loadRig(rig); } catch (e) { console.error(e); continue; } if (g.gone) return;
      const k = S.men.length + j, m = (names.get(rig.name) || 0) + 1; names.set(rig.name, m); const name = m > 1 ? rig.name + " (" + m + ")" : rig.name, r = new RemoteRig(g, { id: "c" + k, name, rig: rig.id, gear: [...(S.rivals[j].gear || []), ...(rig.comes || [])] }, rig, asset), c = { rig, veh: r.veh, model: r.model, name, far: !link.leads, id: r.id, r }; r.veh.rain = g.rain; r.delay = 0.09; r.model.root.visible = true; r.near = g.net.local;
      this._add(c, k + 1); c.k = k; if (!c.far) { c.drv = new DerbyDriver(S.level, S.seed + k * 13); if (S.weapons && rig.cannon) this.aim(c); } cars.push(c);
    }
    this.watch = !cars.includes(own[0]); if (this.watch) own[0].dmg.dead = "Watching";
    for (const c of cars) { if (S.weapons && c.arms.length && !c.rig.cannon && !c.you) c.arm = new RivalArms(g, c); if (c.you) continue; c.tag = this._plate(c); g.scene.add(c.tag); }
    this.cars = cars; this.heat = new Heat(this, cars, (e, h) => this._told(e, h)); this.stage(); this._hud(true); if (g._camera) g._camera(1, true);
  }
  aim(c) { aimGun(c.veh); }
  // The countdown, or straight into a heat that has been going for t seconds (whoever came late, and watches).
  begin(t, late = 0) { this.held = false; if (t != null) { this.t = 0; this.heat.t = t; this.state = "run"; this.g.hud.say("A heat is on. You are in the next one.", 5); } else { this.t = -LIGHTS + late; this.g.hud.flash("Demolition derby", this.watch ? "You are in the next one" : "Last rig running wins"); } }
  // Somebody has left the room: their rig goes with them.
  remove(c) { c.gone = true; if (c.arm) { c.arm.dispose(); c.arm = null; } c.wreck.dispose(); if (c.tag) { this.g.scene.remove(c.tag); c.tag.material.map.dispose(); c.tag.material.dispose(); c.tag = null; } c.veh.p[1] = -999; }
  lost() { for (const c of this.cars) if (c.far && !c.gone) { this.remove(c); c.model.root.visible = false; } this.watch = true; this.me.dmg.dead = this.me.dmg.dead || "Lost connection"; }
  // ------------------------------------------------------------ the rigs on their marks
  stage() {
    const g = this.g, n = this.n || (this.link ? 6 : this.cars.length || 1); const put = (v, k) => { const q = grid(this, k, n); v.place(q.x, q.z, q.hd); v.winch = v.strap = v.push = null; v.steer = 0; v.rearSteer = 0; v.man = null; for (const w of v.wheels) { w.spin = 0; w.dLat = 0; w.dLong = 0; } for (let i = 0; i < 70; i++) v.step(1 / 60, HOLD); v.events.length = 0; v.damage = 0; };
    if (this.link && !this.n) put(g.veh, g.net.slot); else if (this.cars.length) for (const c of this.cars) { if (c.gone || c.far && c.man) continue; put(c.veh, c.k); if (c.r) { c.rest = c.veh.wheels.map(w => w.c); if (c.far) c.r.tag.visible = false; } } else put(g.veh, 0); this.w.boards.length = 0; g.aim = false; g.pi = this.w.nearestOnPath(g.veh.p[0], g.veh.p[2]); g.s = this.w.ns; g.camYaw = g.veh.heading();
  }
  // The key that sets a rig back on its wheels: only for one that is over, and the roof pays for it.
  upright() { const c = this.me, v = c.veh; if (c.dmg.dead) return; if (v.upY > 0.5) return this.g.hud.say("Still on your wheels. If you are boxed in, rock it back and forth."); c.over = 99; }

  // ------------------------------------------------------------ driving
  hold(inp) { if (this.state === "grid" || this.g.paused) return HOLD; return this.me ? this.me.dmg.drive(inp) : inp; }
  // One physics step for everybody else, then who met whom.
  step(dt) {
    if (this.state === "grid") { for (const c of this.cars) if (!c.you && !c.far) c.veh.step(dt, HOLD); return; }
    const H = this.heat, t = H.t; if (this.watch) this._follow();
    for (const c of this.cars) {
      if (c.far) continue; const v = c.veh, D = c.dmg; if (c.you) { D.step(dt, this.g.inp ? this.g.inp.drive : 0); if (D.dead) v.stalled = 1; continue; }
      if (D.dead && Math.hypot(v.v[0], v.v[1], v.v[2]) < 0.12 && t - c.outT > 2) { v.v[0] = v.v[1] = v.v[2] = 0; continue; }      // a dead rig at rest costs nothing until it is hit
      c.inp = D.drive(c.drv.input(dt, c, this.cars, this)); D.step(dt, c.inp.drive); v.step(dt, c.inp); v.events.length = 0;
      if (!isFinite(v.p[0] + v.p[1] + v.p[2])) { const q = grid(this, c.k, this.cars.length); v.place(q.x, q.z, q.hd); }
      if (c.arm && !H.done) { const id = c.drv.trigger(dt, c, c.arms, a => a !== "oil" && !(c.ready[a] > t)); if (id) c.arm.use(id); if (c.arm.on.slash && c.drv.trig <= 0) c.arm.use("slash"); }
      else if (c.rig.cannon && this.setup.weapons && !D.dead) {      // a computer's tank: the turret follows whoever it is after, and fires once it is on them
        const T = !H.done && c.drv.goal, G = v.gun; G.aim = T ? [T.veh.p[0], T.veh.p[1], T.veh.p[2]] : null; const off = train(v, dt);
        if (T && G.load <= 0 && off < 0.05 && c.drv.trigger(dt, c, c.arms, a => !(c.ready[a] > t)) && this.arm("shell", c) && this.g.guns().fire(v, c.model) && this.link) this.link.shell(c, G.hit);
      }
    }
    H.step(dt);
  }
  // Watching a heat from the outside: the view goes with whoever is still in it. (Our own rig is out of sight and touches nobody.)
  _follow() {
    if (!this.star || this.star.gone || this.star.dmg.dead && this.heat.t - (this.star.outT ?? 0) > 3) { const was = this.star; this.star = this.heat.left.find(c => c.man && !c.you && !c.gone) || this.heat.left.find(c => !c.gone && !c.you) || was; if (this.star && this.star !== was) this.g.hud.say("Watching " + this.star.name, 3); }
    const s = this.star && this.star.veh, v = this.g.veh; if (!s || s.p[1] < -900) return; for (let i = 0; i < 3; i++) { v.p[i] = s.p[i]; v.v[i] = s.v[i]; v.w[i] = 0; } for (let i = 0; i < 4; i++) v.q[i] = s.q[i]; v._basis(); v.fwdSpeed = s.fwdSpeed;
  }
  // ------------------------------------------------------------ weapons
  // May this weapon be used now? Everything has a wait in a derby; the film cars' other tricks stay in the garage.
  arm(id, c = this.me) {
    if (c && c.far) return true;      // (shown here, worked out in its own game)
    if (this.watch && c === this.me) return false; const you = c === this.me, say = s => you && this.g.hud.say(s, 2.5), G = you ? this.g.gadgets : c.arm; if (!(id in WAIT_OF) && id !== "shell") { say("Not in the derby. The wheels stay on the ground."); return false; }
    if (this.state !== "run" || c.dmg.dead) return false; const L = this.link, tell = () => { if (L && id !== "shell") L.arm(c, id); return true; }; if (id === "seat" || id === "stealth") return true; if (id === "smoke") return tell();
    if (!this.setup.weapons) { say("Weapons are off for this derby."); return false; } if (c.dmg.armsOut) { say("Your weapons are knocked out."); return false; } if (G && G.on[id]) return tell();
    const t = this.heat.t, left = (c.ready[id] || 0) - t; if (left > 0) { say("Reloading: " + Math.ceil(left) + " s."); return false; } c.ready[id] = t + (id === "shell" ? WEAPONS.shell.wait : WAIT_OF[id]); return tell();
  }
  get reload() { return WEAPONS.shell.wait; }
  // how long until one of your weapons can be used again, and how long that is from the start
  left(id) { return this.state === "run" && this.me ? Math.max(0, (this.me.ready[id] || 0) - this.heat.t) : 0; }
  wait(id) { return WAIT_OF[id] || 1; }
  targets(veh) { return this.cars.filter(c => c.veh !== veh && !c.gone).map(c => c.veh); }
  // A round leaves a muzzle at `a` going along `d`. True if it met a rig (js/gadgets.js then draws no dust).
  round(kind, by, a, d) {
    const h = ray(this.cars, by, a, d); if (!h) return false; const x = a[0] + d[0] * h.t, y = a[1] + d[1] * h.t, z = a[2] + d[2] * h.t; this.strike({ kind, by, veh: h.car.veh, at: h.at, dir: d }); if (Math.random() < 0.5) this.scrap.sparks(x, y, z, kind === "cannon" ? 5 : 2); return true;
  }
  // The cutters in the wheel hubs on one side (s: 1 right, -1 left) against a rig alongside: whatever wheel is beside each.
  slash(by, veh, s, dt) { for (const w of by.wheels) if (w.lx * s > 0) { const at = local(veh, w.cx + by.m[0] * s * 0.35, w.cy, w.cz + by.m[2] * s * 0.35); if (Math.abs(at[0]) < veh.halfTrack + 0.6 && Math.abs(at[2]) < veh.L / 2 + 0.2) this.strike({ kind: "slash", by, veh, power: dt, at, dir: [by.m[0] * s, 0, by.m[2] * s] }); } }
  // A blast at a point: every rig in reach, less the farther off. js/gadgets.js has already shoved them.
  burst(kind, by, x, y, z) {
    const W = WEAPONS[kind], who = this.cars.find(c => c.veh === by); if (who && who.far) return; if (this.link && who && kind === "mine") this.link.boom(who, x, z);
    for (const c of this.cars) { if (c.gone) continue; const v = c.veh, dx = v.p[0] - x, dz = v.p[2] - z, off = Math.max(0, Math.hypot(dx, dz) - v.L * 0.35); if (off > W.reach) continue; const l = Math.hypot(dx, dz) || 1, near = off < 0.9, at = local(v, x, Math.max(y, this.y0 + 0.4), z); at[0] = Math.max(-v.rig.w / 2, Math.min(v.rig.w / 2, at[0])); at[2] = Math.max(-v.L / 2, Math.min(v.L / 2, at[2])); this.strike({ kind, by, veh: v, power: (near ? 1 : 0.62 * (1 - off / W.reach)) * (v === by ? 0.5 : 1), at, dir: [dx / l, 0.1, dz / l] }); }
  }
  // What js/cannon.js calls too: { kind, by, veh, power, at: in the rig's axes, dir: in the world }
  strike(s) {
    if (this.state === "grid" || !this.setup.weapons && s.kind !== "fire") return 0; const c = this.cars.find(q => q.veh === s.veh), by = this.cars.find(q => q.veh === s.by); if (by && by.far && !s.told) return 0;      // (somebody else's shot, seen here: their game says what it hit)
    if (by && by !== c) by.idle = 0; let d; if (c && c.far) { if (this.state !== "run" || !by) return 0; this.link.strike(by, c, s); d = WEAPONS[s.kind].dmg * (s.power == null ? 1 : s.power) / c.dmg.shrug; } else d = strike(this.cars, s, this.heat.t);
    if (d > 8) { this.hot = Math.min(1, this.hot + d * 0.02); if (this.crowd) this.crowd.cheer(Math.min(1, 0.2 + d / 50)); } return d;
  }
  // ------------------------------------------------------------ what the heat has to say
  _told(what, h) {
    const g = this.g, you = this.me, mine = h.a === you || h.b === you;
    if (what === "hit" || what === "wall") {
      const k = Math.min(1, h.vn / 13), v = you.veh, far = Math.hypot(h.x - v.p[0], h.z - v.p[2]); this.crunch(k, mine ? 0 : far); this.hot = Math.min(1, this.hot + k * 0.35);
      if (g.parts) { const n = Math.round(3 + k * 9); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 3 * k; g.parts.emit(h.x, this.y0 + 0.3 + Math.random() * 0.8, h.z, Math.cos(a) * s, 0.8 + Math.random() * 1.6, Math.sin(a) * s, 0.42, 0.33, 0.25, 0.4, 0.5 + Math.random() * 0.6, 0.8 + Math.random(), 0.4, 1.6); } }
      if (mine) { if (g.input.pads) g.input.pads.pulse(Math.min(1, 0.2 + k), 110 + k * 160); g.feel.tap(0.25 + k * 0.75, true); } if (this.crowd && h.vn > 6) this.crowd.cheer(0.1 + k * 0.5);
      const got = h.a === you ? h.db : h.da; if (what === "hit" && mine && got > 9) this._call(got > 26 ? "Massive hit" : got > 16 ? "Big hit" : "Solid hit", got > 16, true);
    } else if (what === "up") { if (h.a === you) g.hud.say("Back on your wheels. The roof took a beating.", 3); }
    else if (what === "idle") { if (h.a === you) g.hud.say("Counted out: no hits for " + (IDLE + WARN) + " seconds.", 5); }
    else if (what === "out") {
      const c = h.a, by = c.dmg.last; this.crunch(0.9, 12); if (this.crowd) this.crowd.cheer(0.8); if (c === you) { this.outAt = this.heat.t; this._call("You're out", true); g.hud.say(c.dmg.dead + ".", 4); } else if (by === you.dmg) this._call(c.name + " wrecked", true, true); else this._call(c.name + (c.dmg.dead === LEFT ? " left" : " is out"), false, true);
    } else if (what === "won") { this.wonAt = this.heat.t; this.overT = 0; if (h.a === you) { this._call("Last rig running", true); this._fire(); } else if (you.dmg.dead && this.outAt < this.heat.t - 1) this._call(h.a.name + " wins", true); if (this.crowd) this.crowd.cheer(1); }
  }
  _fire() { const a = this.a; this.a = a + 12; this._pyro(); this.a = a; }
  // news: said about others or how hard a hit was, which Announcements in Settings turns off; the lights, a win and your own end always show
  _call(text, big, news) { const c = this.call; if (!c || news && this.g.settings.news === false) return; c.innerHTML = ""; c.append(el("b", null, text)); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
  // Sheet metal folding: a thud and a handful of short bright scrapes, no two alike.
  crunch(k, far = 0) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || !s.buf || c.state !== "running" || s.on === false) return; const now = c.currentTime; if (now - (this._cr || 0) < 0.05) return; this._cr = now; const vol = (0.12 + k * 0.6) / (1 + far * 0.09); if (vol < 0.03) return;
    const n = 2 + Math.round(k * 5); for (let i = 0; i <= n; i++) { const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = now + (i ? Math.random() * (0.08 + k * 0.28) : 0), len = i ? 0.05 + Math.random() * 0.16 : 0.18 + k * 0.2; src.buffer = s.buf; src.playbackRate.value = 0.7 + Math.random() * 0.7; f.type = i ? "bandpass" : "lowpass"; f.frequency.value = i ? 480 + Math.random() * 2600 : 130 + k * 60; f.Q.value = i ? 2 + Math.random() * 5 : 0.7; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (i ? 0.55 : 1.4), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len); src.connect(f); f.connect(g); g.connect(s.master); src.start(t, Math.random() * 0.8); src.stop(t + len + 0.03); }
  }

  // ------------------------------------------------------------ the driving screen
  ui() {
    for (const c of this.cars) if (c.armed && !c.arm) c.arm = new RivalArms(this.g, c);      // (not before there is a screen: the first gun in the game puts its marks on it)
    const g = this.g, root = g.hud.root, bar = this.bar = el("div", "arenabar derbybar live"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Your rig's damage, and the derby");
    bar.innerHTML = '<svg class="d-rig" viewBox="0 0 44 66" aria-hidden="true"><rect data-w="0" x="1" y="9" width="6" height="14" rx="2"/><rect data-w="1" x="37" y="9" width="6" height="14" rx="2"/><rect data-w="2" x="1" y="44" width="6" height="14" rx="2"/><rect data-w="3" x="37" y="44" width="6" height="14" rx="2"/><path data-s="front" d="M10 6q12-7 24 0v9H10z"/><path data-s="rear" d="M10 51h24v9q-12 5-24 0z"/><rect data-s="left" x="9" y="17" width="6" height="32"/><rect data-s="right" x="29" y="17" width="6" height="32"/><rect data-s="top" x="17" y="24" width="10" height="25" rx="2"/><circle data-e="1" cx="22" cy="' + (this.me && this.me.dmg.eng === "rear" ? 55 : this.me && this.me.dmg.eng === "floor" ? 37 : 11) + '" r="3.6"/></svg>';
    const read = el("div", "d-read"), top = el("div", "d-top"); this.leftEl = el("b", "d-left"); this.timeEl = el("span", "d-time"); this.healthEl = el("i", "d-health"); this.healthEl.append(el("u")); this.faultEl = el("span", "d-fault"); this.faultEl.setAttribute("role", "status"); top.append(this.leftEl, this.timeEl); read.append(top, this.healthEl, this.faultEl); bar.append(read);
    this.svg = {}; for (const e of bar.querySelectorAll("[data-s],[data-w],[data-e]")) this.svg[e.dataset.s || (e.dataset.w != null ? "w" + e.dataset.w : "engine")] = e;
    this.call = el("div", "arenacall"); this.call.setAttribute("aria-live", "polite"); (g.hud.msg || root).append(this.call); this.call.addEventListener("animationend", () => this.call.classList.remove("show")); if (g.hud.top) g.hud.top.prepend(bar); else root.append(bar);
    this.multEl = this.scoreEl = this.go = el("span"); root.classList.add("is-arena", "is-derby"); if (g.markers) g.markers.hide(); const rs = g.hud.act && g.hud.act.reset; if (rs) { rs.firstChild.textContent = "Flip upright"; rs.title = "Set the rig back on its wheels when it is over. The roof pays for it."; } if (g.hud.time) g.hud.time.hidden = true;
    this._hud(true);
  }
  _keys() {}
  _hud(force) {
    const D = this.me && this.me.dmg; if (!this.bar || !D) return; const t = Math.max(0, this.heat.t), col = x => x > 0.72 ? "var(--d-ok)" : x > 0.4 ? "var(--d-warn)" : x > 0 ? "var(--d-bad)" : "var(--d-out)", full = { front: 100, rear: 115, left: 90, right: 90, top: 100 };
    const key = Math.floor(t) + "|" + this.heat.left.length + "|" + Object.values(D.side).map(x => Math.round(x / 6)).join() + D.wheels.map(x => Math.round(x / 10)).join() + Math.round(D.health) + D.faults.join() + this.state; if (!force && key === this._hk) return; this._hk = key;
    for (const s in full) this.svg[s].style.fill = col(D.side[s] / full[s]); for (let i = 0; i < 4; i++) { this.svg["w" + i].style.fill = D.wheels[i] <= 50 ? D.wheels[i] <= 0 ? "var(--d-out)" : "var(--d-bad)" : col(D.wheels[i] / 100); this.svg["w" + i].style.opacity = D.wheels[i] <= 0 ? 0.35 : 1; } this.svg.engine.style.fill = D.dead ? "var(--d-out)" : col(D.health / 100);
    const n = this.heat.left.length; this.leftEl.textContent = D.dead ? "Out" : n + " left"; this.timeEl.textContent = Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); this.healthEl.firstChild.style.width = D.health + "%"; this.healthEl.firstChild.style.background = col(D.health / 100); const f = D.faults[0] || (D.health > 97 ? "All systems good" : "Still running"); if (this.faultEl.textContent !== f) this.faultEl.textContent = f;
  }
  _plate(c) {      // a rival's name with its engine's health under it
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 80; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 20; c.cv = cv; this._drawPlate(c, t); return s;
  }
  _drawPlate(c, t = c.tag.material.map) {
    const x = c.cv.getContext("2d"), h = c.dmg.health / 100; x.clearRect(0, 0, 256, 80); x.font = "600 34px 'Barlow Condensed', 'Arial Narrow', sans-serif"; const w = Math.min(248, x.measureText(c.name).width + 28), l = 128 - w / 2; x.fillStyle = c.said ? "rgba(255,190,84,.96)" : "rgba(20,18,15,.82)"; x.beginPath(); x.roundRect(l, 2, w, 74, 12); x.fill(); x.fillStyle = c.said ? "#1b1408" : c.dmg.dead ? "#a59c8c" : "#f1e8d6"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(c.dmg.dead ? "OUT" : c.name, 128, 30, 228); x.fillStyle = "rgba(255,255,255,.16)"; x.fillRect(l + 12, 54, w - 24, 11); x.fillStyle = h > 0.72 ? "#8fd07a" : h > 0.4 ? "#ffc65c" : "#ff7a5c"; x.fillRect(l + 12, 54, (w - 24) * h, 11); t.needsUpdate = true; c.shown = Math.round(h * 20);
  }

  // ------------------------------------------------------------ once a frame
  update(dt) {
    const g = this.g, H = this.heat; if (!H) return; if (this.link) { this._beside(dt); if (this.held) return this._board(); }
    if (this.state === "grid") { const was = Math.ceil(-this.t); this.t += dt; const n = Math.ceil(-this.t); if (n !== was && n > 0 && n < 4) { this._call(String(n)); g.sound.click && g.sound.click(); } if (this.t >= 0) { this.state = "run"; this._call("Go", true); if (g.sound.clunk) g.sound.clunk(); if (this.crowd) this.crowd.cheer(0.7); } }
    for (const c of this.cars) {      // what the damage has written down since the last frame
      const L = c.dmg.log; for (let guard = 0; c.seen < L.length && guard < 40; guard++) { const e = L[c.seen++]; if (this.link && !c.far) this.link.log(c, e); if (c.gone) continue; c.wreck.play(e); this._note(c, e); } if (c.seen > 400) { L.splice(0, c.seen); c.seen = 0; }
      if (c.gone) continue; this._smoke(c, dt); if (c.arm) { if (c.far) for (const m of c.arm.mines) if (!m.boom && m.t < 1.5) m.t = 1.5; c.arm.update(dt); } if (!c.you && !(c.far && c.man) && g.settings.quality !== "low") { if (g.tracks) g.tracks.update(c.veh, false); if (c.inp) wheelSpray(g.parts, c.veh, g.view.pal, dt, g.q * 0.4); }
    }
    if (this.link) this.link.report(dt); this.scrap.update(Math.min(dt, 0.05), this.cars); const me = this.me;
    if (this.state === "run" && !H.done && !me.dmg.dead) { const left = IDLE + WARN - me.idle; if (me.idle > IDLE && Math.ceil(left) !== this.told) { this.told = Math.ceil(left); if (this.told % 5 === 0 || this.told < 4) g.hud.say("Hit somebody. Counted out in " + this.told + " seconds.", 1.6); } }
    // weapons on the keys: how long until each works again
    if (g.gadgets && g.gadgets.keys) for (const id in g.gadgets.keys) { const b = g.gadgets.keys[id], left = Math.ceil((me.ready[id] || 0) - H.t), t = !g.gadgets.on[id] && left > 0 ? left + " s" : ""; if (b.dataset.wait !== t) { b.dataset.wait = t; } }
    // the crowd
    const S = g.sound; if (!this.crowd && S && S.ctx && S.buf && S.master && S.on !== false) { try { this.crowd = new CrowdSound(S.ctx, S.master, S.buf, this.crowdLoops); } catch (e) { this.crowd = null; } } this.hot = Math.max(0, this.hot - dt * 0.25); if (this.crowd) this.crowd.update(dt, 0.1 + this.hot * 0.7);
    if (this.flash) { const P = this.flash.geometry.attributes.position, T = this.flashT, Q = this.seats, n = T.length; for (let i = 0; i < n; i++) if (T[i] > 0 && (T[i] -= dt) <= 0) P.setY(i, -9999); if (Math.random() < (6 + this.hot * 30) * dt) { const i = (Math.random() * n) | 0, j = ((Math.random() * Q.length / 3) | 0) * 3; P.setXYZ(i, Q[j], Q[j + 1], Q[j + 2]); T[i] = 0.07; } P.needsUpdate = true; }
    this._hud(); this._board();
    // the card: a few seconds after you are out, or after you have won
    if (!this.carded && (H.done && H.t - (this.wonAt || 0) >= 0 && (this.overT = (this.overT || 0) + dt) > 3.2 || this.outAt >= 0 && H.t - this.outAt > 3.5)) this._card();
    else if (this.carded === "early" && H.done && (this.watching || this.link) && (this.overT = (this.overT || 0) + dt) > 3) { this.watching = false; this._card(); }
  }
  // The others' side of things, once a frame.
  _beside(dt) {
    const L = this.link, g = this.g, now = performance.now() / 1000; L.tick(dt); g.app.derbyWait(L.phase === "wait" && !g.done ? L : null);
    for (const c of this.cars) if (c.far && !c.man && !c.gone) c.r.advance(dt, now);
  }
  _note(c, e) {
    const g = this.g; if (e.t === "part" && e.s === 2) this.crunch(0.35, c.you ? 3 : 14); if (e.t === "tire") g.gadgets ? g.gadgets.hiss(0.7) : this.crunch(0.2, 6); if (!c.you) return;
    if (e.t === "fail") g.hud.say(SAY[e.what] || e.what, 4); else if (e.t === "tire") g.hud.say(["Front left", "Front right", "Rear left", "Rear right"][e.i] + " tire is gone.", 2.5); else if (e.t === "wheel") g.hud.say(["Front left", "Front right", "Rear left", "Rear right"][e.i] + " wheel came off.", 3); else if (e.t === "track") g.hud.say("Track thrown. It only turns one way now.", 4);
  }
  // Steam from a holed radiator, grey smoke from a hurt engine, black smoke and a little fire from a dead one.
  _smoke(c, dt) {
    const D = c.dmg, P = this.g.parts; if (!P || !this.heat) return; const v = c.veh, r = c.rig, z = D.eng === "rear" ? v.L * 0.36 : -v.L * 0.36, q = this.g.settings.quality === "low" ? 0.45 : 1, age = D.dead ? this.heat.t - (c.outT ?? this.heat.t) : 0; if (D.dead) c.wreck.burn(dt * (age < 14 ? 1 : 0));
    const rate = (D.dead ? age < 16 ? 11 : 2.5 : D.engine < 45 ? 3 + (45 - D.engine) * 0.12 : D.rad <= 0 ? 3 + D.heat * 5 : 0) * q; c.puff = (c.puff || 0) + rate * dt; if (c.puff < 1) return; c.puff -= 1; if (c.puff > 2) c.puff = 0; const a = v.toWorld((Math.random() - 0.5) * r.w * 0.5, r.hood - v.cgH, z + (Math.random() - 0.5) * 0.7, [0, 0, 0]), s = D.dead ? 0.07 : D.rad <= 0 && D.engine > 45 ? 0.82 : 0.34;
    P.emit(a[0], a[1], a[2], v.v[0] * 0.4 + (Math.random() - 0.5) * 0.5, 1.2 + Math.random() * 0.8, v.v[2] * 0.4 + (Math.random() - 0.5) * 0.5, s, s, s * 1.02, D.dead ? 0.55 : 0.4, 0.45 + Math.random() * 0.4, D.dead ? 3 : 1.8, -0.5, 1.1);
    if (D.dead && age < 9 && !CALM) for (let i = 0; i < 2; i++) P.emit(a[0], a[1] - 0.1, a[2], (Math.random() - 0.5) * 0.6, 1 + Math.random(), (Math.random() - 0.5) * 0.6, 1, 0.42 + Math.random() * 0.3, 0.08, 0.8, 0.2 + Math.random() * 0.25, 0.4, -1, 0.4);
  }
  // After the rigs have been set where they are: their wrecks, and the plates over them.
  sync(dt) {
    const cam = this.g.camera, near = this.g.zoom || 1;
    if (this.link && this.n) for (const r of this.g.remotes.values()) if (r) { r.tag.visible = false; const c = this.cars.find(q => q.r === r); if (!c || c.gone) r.model.root.visible = false; }      // (who is not in this heat is not seen)
    if (this.watch) this.g.model.root.visible = false;
    for (const c of this.cars) {
      if (c.gone) continue; if (c.r) c.r.tag.visible = false; if (!c.you && !(c.far && c.man)) c.model.sync(c.far ? c.r.inp : c.inp || HOLD); c.wreck.update(dt); if (!c.tag) continue; const v = c.veh, h = v.rig.roof - v.cgH + 0.75; c.tag.position.set(v.p[0], v.p[1] + h, v.p[2]); const d = cam.position.distanceTo(c.tag.position), s = Math.max(0.62, Math.min(4, d * 0.052)); c.tag.scale.set(s * 3.2, s, 1); c.tag.material.opacity = Math.min(1, Math.max(0, (d - 3.5) / 3)) * (c.dmg.dead ? 0.55 : 1); if (Math.round(c.dmg.health / 5) !== c.shown || c.dmg.dead && !c.drawn || c.r && !!c.r.talking !== !!c.said) { c.said = !!(c.r && c.r.talking); c.drawn = !!c.dmg.dead; this._drawPlate(c); }
    }
  }
  _board(force) {
    if (!this.boardX) return; const H = this.heat, L = H ? H.left : [], key = L.length + "|" + this.state + (H && H.done); if (!force && key === this._bk) return; this._bk = key; const x = this.boardX, w = 512, h = 192; x.fillStyle = "#0b0a09"; x.fillRect(0, 0, w, h); x.strokeStyle = "#e0a33a"; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10); x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#e0a33a"; x.font = "700 34px 'Barlow Condensed', system-ui, sans-serif"; x.fillText(H && H.done ? "LAST RIG RUNNING" : "DEMOLITION DERBY", w / 2, 44); x.fillStyle = "#f2efe6"; x.font = "700 84px 'Barlow Condensed', system-ui, sans-serif"; x.fillText(H && H.done ? H.winner.name.toUpperCase() : H ? L.length + " RUNNING" : "TONIGHT", w / 2, 122, 470); this.boardT.needsUpdate = true;
  }
  // ------------------------------------------------------------ how it went
  result() {
    const H = this.heat, n = this.cars.length, live = H.done ? null : H.left, order = H.done ? H.places : [...live.slice().sort((a, b) => b.dmg.health - a.dmg.health), ...H.out.slice().reverse()];
    const rows = order.map((c, i) => ({ me: !!c.you, name: c.you ? "You" : c.name, rig: c.rig.id, pos: live && live.includes(c) ? 0 : i + 1, dealt: Math.round(c.dmg.given), wrecks: c.dmg.wrecks, why: c.dmg.dead || "Still running", t: c.outT || H.t, score: score(c.dmg, i + 1, n) })), me = rows.find(r => r.me); return { rows, me, of: n, level: this.setup.level, weapons: this.setup.weapons, link: this.link, watched: this.watch, t: H.t, done: H.done, best: Math.round(this.me.dmg.best) };
  }
  _card() { const early = !this.heat.done, again = this.carded; this.carded = early ? "early" : "full"; this.g.app.derbyDone(this.result(), { again: !!again, watch: early ? () => { this.watching = true; } : null }); }
  dispose() { for (const c of this.cars) { if (c.gone) continue; if (c.arm) c.arm.dispose(); c.wreck.dispose(); if (c.r) { if (!c.man) { this.g.scene.remove(c.model.root); c.r.dispose(); } } else if (!c.you) { this.g.scene.remove(c.model.root); c.model.dispose(); } if (c.tag) { c.tag.material.map.dispose(); c.tag.material.dispose(); } } if (this.scrap) this.scrap.dispose(); if (this.link) { this.link.dispose(); this.g.app.derbyWait(null); } this.g.derby = null; super.dispose(); }
}
export { place, turnIn, ROUND_OF };
