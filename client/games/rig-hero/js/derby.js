// The demolition derby: its own game mode (the home screen's Derby tile), in a small pit on the freestyle arena's ground
// with the same stands round it. Everybody hits everybody, metal bends, panels and wheels come off, engines die, weapons do
// real harm, and the last rig running wins. What a hit does, the computer's driving and the rules of a heat are in
// js/derby-core.js; how metal bends is in js/wreck.js; this puts them on the screen. The same damage on trails and everywhere else is a switch in
// Settings, off to begin with: js/harm.js.
import { BEASTS } from "./beast-data.js";
import * as THREE from "../vendor/three.module.min.js";
import { Arena } from "./arena.js";
import { CrowdSound } from "./crowd-sound.js";
import { CLAY, Damage, DerbyDriver, Heat, WEAPONS, ROUND_OF, WAIT_OF, HELD, IDLE, WARN, WILD, armsOf, grid, ray, blasted, strike, ceiling, rotors, score, local, turnIn, mates, seats, TEAMS } from "./derby-core.js";
import { Scrap, wreckReady } from "./wreck.js";
import { SAY, CORNERS, takeApart, diagram, paint, looks, shade, smoke, crunch, groan, plate, setPlate } from "./damage-ui.js";
import { Husk, Fall, leave, pod } from "./batpod.js";
import { Gadgets } from "./gadgets.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { wheelSpray } from "./scenery.js";
import { arm as aimGun, train, swing, STREAM } from "./cannon.js";
import { loaded } from "./mags.js";
import { place } from "./race-core.js";
import { DerbyLink, LEFT } from "./derby-link.js";
import { RemoteRig } from "./remote.js";
import { RIG, POD } from "./rigs.js";
import { tally } from "./teams.js";
import { Yard } from "./derby-arenas.js";
import { BACK, HILL, FLAG } from "./derby-games.js";
import { arenaOf, gameOf, wildOf } from "./derby-picks.js";
import { openGround, insidePit, GameView } from "./derby-yard.js";
import { Impact } from "./impact.js";
import { Replay } from "./replay.js";

const PIT = [38, 25, 13];                 // half its length, half its width, the round of its corners, m
const LIGHTS = 3.4;                       // seconds from the first call to the start
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const TAU = Math.PI * 2, CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// A rival's weapons: the same ones the player has, worked by the computer and heard from where it stands.
class RivalArms extends Gadgets {
  constructor(g, c) { super({ rig: c.rig, pod: !!c.pod, heat: g.derby, veh: c.veh, model: c.model, gear: new Set(), guns: () => g.guns(), world: g.world, scene: g.scene, parts: g.parts, app: g.app, settings: g.settings, sound: g.sound, derby: g.derby, convoy: null, net: null, done: false, get paused() { return g.paused; }, feel: { tap() {} }, input: {}, hud: { bare: true, say() {} } }); this.real = g; this.c = c; }
  get shown() { return !!(this.c && this.c.far); }      // driven by another game: its magazine is counted there
  _burst(f, type, q, gain, len) { const a = this.g.veh.p, b = this.real.veh.p, d = Math.hypot(a[0] - b[0], a[2] - b[2]); super._burst(f, type, q, gain / (1 + d * 0.09), len); }
}

export class Derby extends Arena {
  constructor(game) { super(game); this.on = true; game.derby = this; this.w.clay = CLAY; this.setup = game.derbySetup; this.cars = []; this.state = "grid"; this.held = !!game.net; this.t = -LIGHTS; this.names = new Map(); this.hot = 0; this.outAt = -1; this.told = 0; this.link = game.net ? new DerbyLink(this) : null; }
  // ------------------------------------------------------------ the pit (js/arena.js draws it from these)
  // Which arena it is (js/derby-arenas.js; none is the plain pit), and which way to win.
  _size() {
    const S = this.setup || this.g.derbySetup, id = arenaOf(S).id, y = this.w.meta.arena.y; this.arenaId = id; this.gameId = gameOf(S).id; this.yard = id === "pit" ? null : new Yard(id, PIT, y, this.gameId !== "last"); if (this.sea0 === undefined) this.sea0 = this.w.sea; this.w.sea = this.yard ? this.yard.sea : this.sea0;
    if (this.yard) this.yard.told = s => { if (this.link && this.heat && !s.down.again) this.link.fell(s); }; return { floor: PIT, y: this.yard ? this.yard.y0 : y };
  }
  // The lead's choice of arena, for a pit that was built before anybody knew it: torn down and built again. Nobody is on it while that is done.
  _rebuild() {
    const cars = this.cars; this._raze(); const A = this._size(); [this.a, this.b, this.r] = A.floor; this.y0 = A.y; this.props = []; this.cars = []; this.grid = new Map(); this._layout(); this.w.props = this; this.seats = []; this.flash = this.boardX = null; this._build(); this.cars = cars; if (this.scrap && "y0" in this.scrap) this.scrap.y0 = this.y0;
  }
  _raze() { if (this.view) { this.view.dispose(); this.view = null; } this.fans?.dispose(); this.fans = null; this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) m.dispose(); for (const t of this.texs) t.dispose(); this.group.removeFromParent(); }
  _build() { const Y = this.yard, out = !!(Y && Y.open); this.moves = null; if (this.g.wild) this.g.wild.visible = !out; this.g.view.group.visible = !out; if (Y && Y.open) return openGround(this, Y); super._build(); if (Y) this.moves = insidePit(this); }
  _h(p, x, z) { return this.yard ? this.yard._h(p, x, z) : super._h(p, x, z); }
  spot(k, n) { return grid(this, k, n); }
  get play() { return { game: this.gameId, level: this.setup.level }; }
  get slogan() { const t = this.me && this.me.team, w = this.gameId; return w === "hill" ? "Hold the ring in the middle" : w === "flag" ? "Take their flag home, three times" : w === "waves" ? "Last as long as you can" : t ? "Last team running wins" : "Last rig running wins"; }
  get show() { return { name: "DEMOLITION DERBY", led: (this.g.derbySetup.teams || []).some(t => t) ? "TEAM BATTLE" : "LAST RIG RUNNING", bank: 0.34, rise: 3.5 }; }
  _layout() { const Y = this.yard; if (Y && !Y.open) { this.props = Y.props; this.cars = Y.cars; } }      // (js/arena.js draws ramps and crush cars)
  add(x, z) { this.top = null; const Y = this.yard, d = Y ? Y.edge(x, z) : this.out(x, z); if (Y && (Y.open || d <= 0.6)) { const h = Y.add(x, z); this.top = Y.top; return h; } return d > 0.6 ? Math.min(10, 1.2 + (d - 0.6) * 1.9) : 0; }      // past the wall, only the camera minds
  surf(x, z) { return this.yard ? this.yard.surf(x, z) : -1; }

  async load() {      // the rigs, taken apart so they can be wrecked
    const g = this.g; await wreckReady(); await this._bikes([g.rig.id, ...this.setup.cars.map(c => c.rig)]); this.scrap = new Scrap(g.scene, this, g.parts, g.settings.quality === "low" ? 14 : 30); const env = g.scene.environment;
    this.sides = this.setup.teams || []; const add = this._add = (c, k) => { c.k = k; if (!this.link) c.team = this.sides[k] || 0; c.arms = armsOf(c.rig); c.ready = {}; c.dmg = new Damage(c.rig, c.veh); c.dmg.spare = !c.far && !!c.rig.jet && this.gameId === "last"; c.wreck = takeApart(c, this.scrap, g.settings.quality, k === 0, env); c.seen = 0; this.cars.push(c); };
    add({ rig: g.rig, veh: g.veh, model: g.model, name: "You", you: true, man: true }, 0);
    const names = new Map([[g.rig.name, 1]]), seats = this.link ? [] : this.setup.cars;      // (with other people in the pit, who else there is comes later: field)
    for (let k = 0; k < seats.length; k++) {
      const rig = RIG[seats[k].rig]; if (!rig) continue; let asset; try { asset = await loadRig(rig, { kit: g.kit }); } catch (e) { console.error(e); continue; }
      const gear = new Set([...(seats[k].gear || []), ...(rig.comes || [])]), veh = new Vehicle(rig, gear, this.w, {}), n = (names.get(rig.name) || 0) + 1; names.set(rig.name, n); veh.rain = g.rain;
      const model = buildRig(rig, veh, gear, asset), c = { rig, veh, model, name: n > 1 ? rig.name + " (" + n + ")" : rig.name }; g.scene.add(model.root);
      add(c, k + 1); c.drv = new DerbyDriver(this.setup.level, (this.setup.seed || 1) + k * 13); if (c.rig.cannon && this.setup.weapons) aimGun(c.veh); else if (c.arms.length && !rig.ranger && this.setup.weapons) { c.armed = true; } c.tag = plate(c); g.scene.add(c.tag);
    }
    if (!this.link && wildOf(this.setup)) try {      // (what waits behind the gates: WILD in js/derby-core.js)
      const rig = RIG[wildOf(this.setup)], asset = await loadRig(rig, { kit: g.kit }), gear = new Set(rig.comes || []), veh = new Vehicle(rig, gear, this.w, {}), model = buildRig(rig, veh, gear, asset), c = { rig, veh, model, name: "The " + rig.name }; veh.rain = g.rain; model.root.visible = false; g.scene.add(model.root); add(c, this.setup.cars.length + 1); this._beast(c, this.setup.seed);
    } catch (e) { console.error(e); }
    g.strike = s => this.strike(s); this.me = this.cars[0]; this._heat();
    if (!g.sling) { g.impact = new Impact(g); g.replay = new Replay(g, { scrap: this.scrap, out: (x, z) => Math.max(this.out(x, z), this.yard ? this.yard.within(x, z) : -99), floor: (x, z) => this.yard ? this.y0 + Math.max(0, this.yard.add(x, z)) : this.y0, hide: on => { for (const c of this.cars) if (c.tag) c.tag.visible = !on; } }); g.replay.done = () => { this.overT = 2.9; }; }
  }
  // The rules, and what is drawn of them.
  _heat() { this.heat = new Heat(this, this.cars, (e, h) => this._told(e, h), this.play); if (this.view) this.view.dispose(); this.view = this.heat.rules && this.gameId !== "waves" ? new GameView(this, this.heat.rules) : null; }
  // A Batpod ready for each Tumbler.
  async _bikes(ids) { const n = ids.filter(id => RIG[id] && RIG[id].jet).length; if (n) await this.g.stock.fill(POD, n); }
  // The Tumbler's driver rides on as the Batpod (js/batpod.js): when they ask for it, or because the Tumbler is finished. Only for a
  // rig this game drives; the others are told, and turn theirs in `changed`.
  launch(c = this.me) {
    if (c.far || c.gone || c.pod || !c.rig.jet || c.dmg.dead || !this.g.stock.has(POD) || this.state !== "run" || this.heat.done || c.you && this.watch) return false; if (this.heat.rules) { if (c.you) this.g.hud.say("No Batpod in this one. A wrecked rig comes back whole.", 3); return false; } const g = this.g, v = c.veh, at = v.p.slice(), old = c.model;
    const go = leave(v, (x, z) => this.out(x, z) < -1.2 && !this.cars.some(q => q !== c && !q.gone && Math.hypot(q.veh.p[0] - x, q.veh.p[2] - z) < 2.6)); if (this.link) this.link.pod(c);
    if (c.you) g.podOut(g.stock.take(POD), go); else if (c.r) { c.r.become(true); go(); return true; } else { pod(v, this.w); go(); new Husk(g, old.root, at, 7); c.model = buildRig(POD, v, new Set(), g.stock.take(POD)); g.scene.add(c.model.root); }
    this._swap(c, old); return true;
  }
  // A rig that is a player's in another game, or a computer's shown here, has become the Batpod (js/remote.js calls this).
  changed(r, old) { const c = this.cars.find(q => q.r === r); if (c && !c.pod && !c.gone && r.pod) this._swap(c, old); }
  _swap(c, old) {
    const g = this.g, H = (g.husks || []).find(h => h.root === old.root); if (H) H.wreck = c.wreck; else c.wreck.dispose(); if (c.arm) { c.arm.dispose(); c.arm = null; }
    c.pod = true; c.rig = POD; c.model = c.you ? g.model : c.r ? c.r.model : c.model; c.dmg.become(POD, c.veh, this.heat.t); c.dmg.log.length = 0; c.seen = 0; c.over = 0; c.wreck = takeApart(c, this.scrap, g.settings.quality, !!c.you, g.scene.environment); c.arms = armsOf(POD); c.ready = {}; if (c.rest) c.rest = c.veh.wheels.map(() => c.veh.cs || 0);
    if (this.setup.weapons && !c.you) c.arm = new RivalArms(g, c); this.crunch(1, c.you ? 0 : 14); if (this.crowd) this.crowd.cheer(1); if (c.you) this._eng(); else this._call(c.name + ": Batpod", false, true);
  }
  // With other people (js/derby-link.js): everybody who is in this heat, in the same order in every game. S.men: the players'
  // seat numbers; S.rivals: the computer's rigs, which the lead's game drives and the others are shown.
  async field(S, link) {
    const g = this.g, mine = +link.you.slice(1), cars = [], names = new Map(), id = n => [link.you, ...g.net.drivers.map(d => d.id)].find(i => +i.slice(1) === n), now = () => performance.now(); this.setup = { level: S.level, weapons: S.weapons, seed: S.seed, cars: S.rivals, arena: S.arena, game: S.game }; this.n = S.men.length + S.rivals.length; this.sides = S.teams || []; const own = this.cars; this.cars = []; g.hud.say("Rigs into the pit…", 3); await this._bikes([...S.rivals.map(c => c.rig), g.rig.id, ...[...g.remotes.values()].filter(Boolean).map(q => q.rig.id)]);
    for (let k = 0; k < S.men.length; k++) {
      const n = S.men[k]; if (n === mine) { own[0].k = k; own[0].team = this.sides[k] || 0; own[0].id = link.you; cars.push(own[0]); continue; }
      let r = null; for (const t = now(); !(r = g.remotes.get(id(n))) && id(n) && now() - t < 10000 && !g.gone;) await new Promise(f => setTimeout(f, 100)); if (g.gone) return; if (!r) continue;      // (their model is still coming down)
      const c = { rig: r.rig, veh: r.veh, model: r.model, name: r.name, far: true, man: true, id: r.id, no: n, r, team: this.sides[k] || 0 }; r.delay = 0.07; this._add(c, k + 1); c.k = k; cars.push(c);
    }
    for (let j = 0; j < S.rivals.length; j++) {
      const rig = RIG[S.rivals[j].rig]; if (!rig) continue; let asset; try { asset = await loadRig(rig, { kit: g.kit }); } catch (e) { console.error(e); continue; } if (g.gone) return;
      const k = S.men.length + j, m = (names.get(rig.name) || 0) + 1; names.set(rig.name, m); const name = m > 1 ? rig.name + " (" + m + ")" : rig.name, r = new RemoteRig(g, { id: "c" + k, name, rig: rig.id, gear: [...(S.rivals[j].gear || []), ...(rig.comes || [])] }, rig, asset), c = { rig, veh: r.veh, model: r.model, name, far: !link.leads, id: r.id, r, team: this.sides[k] || 0 }; r.veh.rain = g.rain; r.delay = 0.09; r.model.root.visible = true; r.near = g.net.local;
      this._add(c, k + 1); c.k = k; if (!c.far) { c.drv = new DerbyDriver(S.level, S.seed + k * 13); if (S.weapons && rig.cannon) this.aim(c); } cars.push(c);
    }
    if (wildOf(S)) try {
      const rig = RIG[wildOf(S)], asset = await loadRig(rig, { kit: g.kit }); if (g.gone) return; const k = this.n, r = new RemoteRig(g, { id: "c" + k, name: "The " + rig.name, rig: rig.id, gear: rig.comes || [] }, rig, asset), c = { rig, veh: r.veh, model: r.model, name: "The " + rig.name, far: !link.leads, id: r.id, r }; r.veh.rain = g.rain; r.delay = 0.09; r.model.root.visible = r.tag.visible = false; r.near = g.net.local; this._add(c, k); this._beast(c, S.seed); cars.push(c);
    } catch (e) { console.error(e); }
    this.watch = !cars.includes(own[0]); if (this.watch) own[0].dmg.dead = "Watching";
    for (const c of cars) { if (S.weapons && c.arms.length && !c.rig.cannon && !c.rig.ranger && !c.you) c.arm = new RivalArms(g, c); if (c.you || c.wild) continue; c.tag = plate(c); g.scene.add(c.tag); }
    for (const c of cars) c.dmg.spare = !c.far && !!c.rig.jet && gameOf(S).id === "last"; if (arenaOf(S).id !== this.arenaId) this._rebuild(); else this._size(); this.cars = cars; if (g.sling) g.sling.place(); this._heat(); this.stage(); this._hud(true); if (g._camera) g._camera(1, true);
  }
  aim(c) { aimGun(c.veh); }
  // Nobody's: out of one gate or the other, the same one in every game.
  _beast(c, seed) { c.wild = true; c.team = 0; c.gate = seed % 2 ? 1 : -1; if (!c.far) c.drv = new DerbyDriver(WILD.level, (seed || 1) + 97); if (!c.tag) { c.tag = plate(c); c.tag.visible = false; this.g.scene.add(c.tag); } }
  // The countdown, or straight into a heat that has been going for t seconds (whoever came late, and watches).
  begin(t, late = 0) { this.held = false; if (t != null) { this.t = 0; this.heat.t = t; this.state = "run"; this.g.hud.say("A heat is on. You are in the next one.", 5); } else { this.t = -LIGHTS + late; this.g.hud.flash("Demolition derby", this.watch ? "You are in the next one" : this.me.team && !this.heat.rules ? "You are on the " + TEAMS[this.me.team].name + " team" : this.slogan); } }
  // Somebody has left the room: their rig goes with them.
  remove(c) { c.gone = true; if (c.fall) c.fall.dispose(); if (c.arm) { c.arm.dispose(); c.arm = null; } c.wreck.dispose(); if (c.tag) { this.g.scene.remove(c.tag); c.tag.material.map.dispose(); c.tag.material.dispose(); c.tag = null; } c.veh.p[1] = -999; }
  lost() { for (const c of this.cars) if (c.far && !c.gone) { this.remove(c); c.model.root.visible = false; } this.watch = true; this.me.dmg.dead = this.me.dmg.dead || "Lost connection"; }
  // ------------------------------------------------------------ the rigs on their marks
  stage() {
    const g = this.g, n = this.n || (this.link ? 6 : this.cars.filter(c => !c.wild).length || 1); const seat = seats(Array.from({ length: n }, (_, k) => (this.sides || [])[k] || 0)), put = (v, k) => { const q = grid(this, seat[k] ?? k, n); v.place(q.x, q.z, q.hd); v.winch = v.strap = v.push = null; v.steer = 0; v.rearSteer = 0; v.man = null; for (const w of v.wheels) { w.spin = 0; w.dLat = 0; w.dLong = 0; } for (let i = 0; i < 70; i++) v.step(1 / 60, HOLD); v.events.length = 0; v.damage = 0; };
    if (this.link && !this.n) put(g.veh, g.net.slot); else if (this.cars.length) for (const c of this.cars) { if (c.gone || c.far && c.man) continue; put(c.veh, c.k); if (c.r) { c.rest = c.veh.wheels.map(w => w.c); if (c.far) c.r.tag.visible = false; } } else put(g.veh, 0); this.w.boards.length = 0; g.aim = false; g.pi = this.w.nearestOnPath(g.veh.p[0], g.veh.p[2]); g.s = this.w.ns; g.camYaw = g.veh.heading();
  }
  // The key that sets a rig back on its wheels: only for one that is over, and the roof pays for it.
  upright() { const c = this.me, v = c.veh; if (c.dmg.dead) return; if (v.upY > 0.5) return this.g.hud.say("Still on your wheels. If you are boxed in, rock it back and forth."); c.over = 99; }

  // ------------------------------------------------------------ driving
  hold(inp) { if (this.state === "grid" || this.g.paused) return HOLD; return this.me ? this.me.dmg.drive(inp) : inp; }
  armed(rig) { return armsOf(rig); }
  // One physics step for everybody else, then who met whom.
  step(dt) {
    if(this.link?.snared)this.link.strands(dt);
    if (this.state === "grid") { for (const c of this.cars) if (!c.you && !c.far && !c.gone) c.veh.step(dt, HOLD); return; }
    const H = this.heat, t = H.t; if (this.watch) this._follow(); for (const c of this.cars) if (c.dmg.bail && !c.far && !c.dmg.dead) { const why = c.dmg.bail; if (!this.launch(c)) { c.dmg.bail = ""; c.dmg.kill(why); } else if (c.you) this._call("Batpod away", true); }
    for (const c of this.cars) {
      if (c.gone) continue; if (rotors(c.veh) && !c.far) { const was = c.veh.tracks.low, low = ceiling(c.veh, c.dmg, this.setup.weapons); if (c.you && low !== was && (low || was) && !c.dmg.dead) this.g.hud.say(low ? this.setup.weapons ? c.dmg.armsOut ? "Weapons out: you have to stay low. Keep moving." : "Reloading: down where they can reach you. Keep moving." : "No weapons: you fly low, and ram." : "Loaded. Up you go.", 3); }
      if (c.far) { if (c.burst > 0 || c.ripple > 0) this.g.guns().stream(c, dt); continue; } const v = c.veh, D = c.dmg; if (c.you) { D.step(dt, this.g.inp ? this.g.inp.drive : 0); if (D.dead) { v.stalled = 1; if (v.tool && v.tool.drop) v.tool.drop(); } continue; }
      if (D.dead && Math.hypot(v.v[0], v.v[1], v.v[2]) < 0.12 && t - c.outT > 2) { v.v[0] = v.v[1] = v.v[2] = 0; continue; }      // a dead rig at rest costs nothing until it is hit
      c.inp = D.drive(c.wild && H.done ? HOLD : c.drv.input(dt, c, this.cars, this)); D.step(dt, c.inp.drive); v.step(dt, c.inp); v.events.length = 0; if (v.tool && !H.done) c.drv.work(dt, c, this.cars);
      if (!isFinite(v.p[0] + v.p[1] + v.p[2])) { const q = grid(this, c.k, this.cars.length); v.place(q.x, q.z, q.hd); }
      if (c.arm && !c.pod) { const T = !H.done && !D.dead && c.drv.goal; if (T && rotors(T.veh)) { const m = c.drv.off || [0, 0]; swing(v, [T.veh.p[0] + m[0], T.veh.p[1], T.veh.p[2] + m[1], T.veh], dt); } else if (v.sight) v.sight = null; }      // (its guns look up at a helicopter)
      if (c.arm && !H.done) { const id = c.drv.trigger(dt, c, c.arms, a => a !== "oil" && !this._behind(c) && !c.arm.on[a] && loaded(v, a) && !(c.ready[a] > t)); if (id) c.arm.use(id); if (c.arm.on.slash && c.drv.trig <= 0) c.arm.use("slash"); }
      else if (c.rig.ranger) {      // a computer's space ranger: on foot, and his laser on whoever he is after
        const T = !H.done && !D.dead && this.setup.weapons && c.drv.goal, m = c.drv.off || [0, 0]; v.tracks.aimAt = T ? [T.veh.p[0] + m[0], T.veh.p[1], T.veh.p[2] + m[1]] : null; this.g.guns().stream(c, dt);
        if (T && !(c.burst > 0) && c.drv.trigger(dt, c, c.arms, a => loaded(v, a)) && this.arm("wrist", c)) c.burst = 2;
      }
      else if (c.rig.cannon && this.setup.weapons && !D.dead) {      // a computer's tank: the turret follows whoever it is after, and fires once it is on them
        const T = !H.done && c.drv.goal, G = v.gun, m = c.drv.off || [0, 0]; G.aim = T ? [T.veh.p[0] + m[0], T.veh.p[1], T.veh.p[2] + m[1]] : null; const off = train(v, dt);
        if (c.rig.beams || rotors(v)) this.g.guns().stream(c, dt); const id = T && (c.rig.beams || rotors(v) || G.load <= 0) && off < 0.05 && c.drv.trigger(dt, c, c.arms, a => !this._behind(c) && !(c.ready[a] > t) && (a === "shell" ? G.load <= 0 : !((a === "hydra" ? c.ripple : c.burst) > 0) && loaded(v, a)));
        if (id === "rocket") { if (this.arm(id, c)) this.g.guns().lob(v); }      // (a walker's launcher)
        else if (id === "hydra") { if (this.arm(id, c)) c.ripple = 2.2; }
        else if (id && id !== "shell") { if (this.arm(id, c)) c.burst = 3; }      // (a walker's light lasers, js/cannon.js)
        else if (id && this.arm("shell", c) && this.g.guns().fire(v, c.model) && this.link) this.link.shell(c, G.hit);
      }
    }
    H.step(dt); const Y = this.yard; if (Y && Y.cars.length) for (const c of this.cars) if (!c.gone) for (const w of c.veh.wheels) { const p = Y.press(w, dt); if (p) { if (!p.hit) { p.hit = true; this.crunch(0.5, c.you ? 2 : 14); } p.soft = true; } }
  }
  // Is there a wall between a computer's rig and whoever it is after?
  _behind(c) { const T = c.drv.goal; return !!(this.yard && T && this.yard.blocked(c.veh.p, T.veh.p)); }
  // Watching a heat from the outside: the view goes with whoever is still in it. (Our own rig is out of sight and touches nobody.)
  _follow() {
    if (!this.star || this.star.gone || this.star.dmg.dead && this.heat.t - (this.star.outT ?? 0) > 3) { const was = this.star; this.star = this.heat.left.find(c => mates(c, this.me) && !c.gone) || this.heat.left.find(c => c.man && !c.you && !c.gone) || this.heat.left.find(c => !c.gone && !c.you) || was; if (this.star && this.star !== was) this.g.hud.say("Watching " + this.star.name, 3); }
    this.g.model.root.visible = false; const s = this.star && this.star.veh, v = this.g.veh; if (!s || s.p[1] < -900) return; for (let i = 0; i < 3; i++) { v.p[i] = s.p[i]; v.v[i] = s.v[i]; v.w[i] = 0; } for (let i = 0; i < 4; i++) v.q[i] = s.q[i]; v._basis(); v.fwdSpeed = s.fwdSpeed;
  }
  // ------------------------------------------------------------ weapons
  // May this weapon be used now? Everything has a wait in a derby; the film cars' other tricks stay in the garage.
  arm(id, c = this.me) {
    if (c && c.far) return true;      // (shown here, worked out in its own game)
    if (this.watch && c === this.me) return false; const you = c === this.me, say = s => you && this.g.hud.say(s, 2.5), G = you ? this.g.gadgets : c.arm; if (!(id in WAIT_OF) && id !== "shell") { say("Not in the derby. The wheels stay on the ground."); return false; }
    if (this.state !== "run" || c.dmg.dead) return false; const L = this.link, tell = () => { if (L && id !== "shell" && !(you && STREAM[id])) L.arm(c, id); return true; }; if (id === "seat" || id === "stealth") return true; if (id === "smoke") return tell();
    if (!this.setup.weapons) { say("Weapons are off for this derby."); return false; } if (c.dmg.armsOut) { say("Your weapons are knocked out."); return false; } if (G && G.on[id]) return tell();
    const t = this.heat.t, left = (c.ready[id] || 0) - t; if (left > 0) { say("Reloading: " + Math.ceil(left) + " s."); return false; } c.ready[id] = t + (id === "shell" ? WEAPONS.shell.wait : WAIT_OF[id]); return tell();
  }
  get reload() { return WEAPONS.shell.wait; }
  // how long until one of your weapons can be used again, and how long that is from the start
  left(id) { return this.state === "run" && this.me ? Math.max(0, (this.me.ready[id] || 0) - this.heat.t) : 0; }
  wait(id) { return WAIT_OF[id] || 1; }
  targets(veh) { const me = this.cars.find(c => c.veh === veh); return this.cars.filter(c => c.veh !== veh && !c.gone && !mates(c, me)).map(c => c.veh); }      // (a mine lets the side that laid it by)
  pal(veh) { return mates(this.cars.find(c => c.veh === veh), this.me); }
  // A round leaves a muzzle at `a` going along `d`. True if it met a rig (js/gadgets.js then draws no dust).
  round(kind, by, a, d) {
    const h = ray(this.cars, by, a, d); if (!h || this.yard && this.yard.blocked(a, [a[0] + d[0] * h.t, a[1] + d[1] * h.t, a[2] + d[2] * h.t])) return false; const x = a[0] + d[0] * h.t, y = a[1] + d[1] * h.t, z = a[2] + d[2] * h.t; this.strike({ kind, by, veh: h.car.veh, power: HELD[kind], at: h.at, dir: d }); if (Math.random() < 0.5) this.scrap.sparks(x, y, z, kind === "cannon" ? 5 : 2); return true;
  }
  // The cutters in the wheel hubs on one side (s: 1 right, -1 left) against a rig alongside: whatever wheel is beside each.
  slash(by, veh, s, dt) { for (const w of by.wheels) if (w.lx * s > 0) { const at = local(veh, w.cx + by.m[0] * s * 0.35, w.cy, w.cz + by.m[2] * s * 0.35); if (Math.abs(at[0]) < veh.halfTrack + 0.6 && Math.abs(at[2]) < veh.L / 2 + 0.2) this.strike({ kind: "slash", by, veh, power: dt, at, dir: [by.m[0] * s, 0, by.m[2] * s] }); } }
  // A blast at a point: every rig in reach, less the farther off. js/gadgets.js has already shoved them.
  burst(kind, by, x, y, z) {
    const W = WEAPONS[kind], who = this.cars.find(c => c.veh === by); if (who && who.far) return; if (this.link && who && kind === "mine") this.link.boom(who, x, z);
    const Y = this.yard, at = [x, Math.max(y, this.y0 + 0.4) + 0.3, z]; if (Y && Y.id === "coliseum" && kind !== "fire") for (const s of Y.solids) if (!s.down && Math.hypot(s.x - x, s.z - z) < 2.2) { const v = by && by.p; Y.topple(s.n, s.x - (v ? v[0] : x), s.z - (v ? v[2] : z)) && Y.told(s); }
    blasted(this.cars, kind, by, x, Math.max(y, this.y0 + 0.4), z, h => { if (Y && h.veh && Y.blocked(at, h.veh.p)) h.power = (h.power == null ? 1 : h.power) * 0.2; this.strike(h); });
  }
  // What js/cannon.js calls too: { kind, by, veh, power, at: in the rig's axes, dir: in the world }
  strike(s) {
    if (this.state === "grid" || !this.setup.weapons && s.kind !== "fire" && !WEAPONS[s.kind].steel) return 0; const c = this.cars.find(q => q.veh === s.veh), by = this.cars.find(q => q.veh === s.by); if (by && by.far && !s.told) return 0;      // (somebody else's shot, seen here: their game says what it hit)
    if (mates(by, c)) return 0; if (by && by !== c) by.idle = 0; let d; if (c && c.far) { if (this.state !== "run" || !by) return 0; this.link.strike(by, c, s); d = WEAPONS[s.kind].dmg * (s.power == null ? 1 : s.power) / c.dmg.shrug; } else d = strike(this.cars, s, this.heat.t);
    if (d > 8) { this.hot = Math.min(1, this.hot + d * 0.02); if (this.crowd) this.crowd.cheer(Math.min(1, 0.2 + d / 50)); } return d;
  }
  // ------------------------------------------------------------ what the heat has to say
  _told(what, h) {
    const g = this.g, you = this.me, mine = h.a === you || h.b === you;
    if (what === "hit" || what === "wall") {
      const k = Math.min(1, h.vn / 13), v = you.veh, far = Math.hypot(h.x - v.p[0], h.z - v.p[2]); this.crunch(k, mine ? 0 : far); this.hot = Math.min(1, this.hot + k * 0.35);
      if (g.parts) { const n = Math.round(3 + k * 9); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 3 * k; g.parts.emit(h.x, this.y0 + 0.3 + Math.random() * 0.8, h.z, Math.cos(a) * s, 0.8 + Math.random() * 1.6, Math.sin(a) * s, 0.42, 0.33, 0.25, 0.4, 0.5 + Math.random() * 0.6, 0.8 + Math.random(), 0.4, 1.6); } }
      if (mine) { if (g.input.pads) g.input.pads.pulse(Math.min(1, 0.2 + k), 110 + k * 160); g.feel.tap(0.25 + k * 0.75, true); } if (this.crowd && h.vn > 6) this.crowd.cheer(0.1 + k * 0.5);
      if (mine && !h.pals && g.impact) g.impact.hit(Math.max(h.da || 0, h.db || 0), !!(h.a && h.a.dmg.dead || h.b && h.b.dmg.dead));
      const got = h.a === you ? h.db : h.da; if (what === "hit" && mine && !h.pals && got > 9) this._call(got > 26 ? "Massive hit" : got > 16 ? "Big hit" : "Solid hit", got > 16, true);
      if (h.ram && h.a === you && h.da > 9) this._call(this.yard.id === "coliseum" ? "Under a pillar" : "Crushed", true, true);
    } else if (what === "back") { this._whole(h.a); if (this.link && !h.a.far) this.link.back(h.a); } else if (what === "patch") { const c = h.a; for (let i = 0; i < 4; i++) if (!c.veh.wheels[i].gone) c.wreck.wheelBack(i); if (this.link && !c.far) this.link.patch(c); if (c === you) g.hud.say("Some quick repairs: your wheels are back on.", 4); }
    else if (what === "hook") { if (h.a === you || h.b === you) { this.crunch(0.45, 0); if (!you.dmg.dead) { this._call("Hooked together", false, true); g.hud.say("Your bumpers are locked. Pull away to tear loose.", 3); } } }
    else if (what === "free") { const near = h.a === you || h.b === you; if (h.torn) this.crunch(0.5, near ? 0 : 12); if (near && h.torn && !you.dmg.dead) g.hud.say((h.torn === "bumperF" ? "A front" : "A rear") + " bumper tore off. You're loose.".replace("You're", "You are"), 2.5); }
    else if (what === "gate") { this._call("The gate is opening", true); this.crunch(0.5, 10); if (this.crowd) this.crowd.cheer(0.8); } else if (what === "wild") { this._whole(h.a); if (this.link && !h.a.far) this.link.back(h.a); this._call(h.a.name + " is loose", true); this.hot = 1; if (this.crowd) this.crowd.cheer(1); }
    else if (what === "beaten") { const by = h.a.dmg.last === you.dmg; this._call(by ? "You beat " + h.a.name.replace("The", "the") : h.a.name + " is beaten", true); if (by) this._fire(); if (this.crowd) this.crowd.cheer(1); }
    else if (what === "game") this._news(h); else if (what === "up") { if (h.a === you) g.hud.say("Back on your wheels. The roof took a beating.", 3); }
    else if (what === "idle") { if (h.a === you) g.hud.say("Counted out: no hits for " + (IDLE + WARN) + " seconds.", 5); }
    else if (what === "out") {
      const c = h.a, by = c.dmg.last; this.crunch(0.9, 12); if (this.crowd) this.crowd.cheer(0.8); if (c === you && this.heat.rules) { const W = this.heat.rules; this._call(/Engine|Gear|wheels|heated|Knock/.test(c.dmg.dead) ? "Wrecked" : c.dmg.dead, true); if (W.back) g.hud.say("Back in " + BACK + " seconds, good as new.", 4); else if (W.men.length > 1) g.hud.say("You are back with the next wave, if your friends last.", 5); } else if (c === you) { this.outAt = this.heat.t; this._call("You're out", true); g.hud.say(c.pod && !/Counted|Lost/.test(c.dmg.dead) ? "The Batpod is finished. You are off it and in one piece." : c.dmg.dead + ".", 4); } else if (by === you.dmg) this._call(c.name + " wrecked", true, true); else this._call(c.name + (c.dmg.dead === LEFT ? " left" : " is out"), false, true);
    } else if (what === "won") { this.wonAt = this.heat.t; this.overT = 0; if (this.gameId === "waves") { this._call("Wave " + this.heat.rules.wave + " got you", true); if (this.heat.rules.wave > 3) this._fire(); } else if (you.team && !this.watch) { const w = h.a.team === you.team; this._call(w ? "Your team wins" : TEAMS[h.a.team].name + " team wins", true); if (w) this._fire(); } else if (h.a === you) { this._call(this.heat.rules ? "You win" : "Last rig running", true); this._fire(); } else if (this.heat.rules || you.dmg.dead && this.outAt < this.heat.t - 1) this._call((h.a.team ? TEAMS[h.a.team].name + " team" : h.a.name) + " wins", true); if (this.crowd) this.crowd.cheer(1); }
  }
  // A wrecked rig is back, as it was when it was built.
  _whole(c) {
    const W = c.wreck, g = this.g; if (c.fall) { c.fall.dispose(); c.fall = null; } for (const id of Object.keys(W.state || {})) W.mend(id); W.heal(1); for (let i = 0; i < 4; i++) W.wheelBack(i); W.char = 0; c.dmg.log.length = 0; c.seen = 0; c.ready = {}; c.news = true; c.model.root.visible = true; if (c.tag) c.tag.visible = true;
    if (c.you) { g.camYaw = g.veh.heading(); if (g._camera) g._camera(1, true); this._call("Back in it", false); this._hud(true); }
  }
  dust(x, z, n) { const P = this.g.parts; if (!P) return; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 1 + Math.random() * 3; P.emit(x + Math.cos(a) * 1.5, this.w.height(x, z) + 0.3, z + Math.sin(a) * 1.5, Math.cos(a) * s, 0.6 + Math.random() * 1.6, Math.sin(a) * s, 0.72, 0.62, 0.48, 0.5, 0.9 + Math.random(), 1 + Math.random() * 1.4, 0.3, 1.6); } }
  // What happens in the other ways to win (js/derby-games.js).
  _news(h) {
    const you = this.me, mate = h.a && mates(h.a, you), who = h.a === you ? "You" : h.a && h.a.name, team = s => TEAMS[s].name, mine = s => s === you.team, S = this.g.hud; if (this.crowd) this.crowd.cheer(h.what === "scored" || h.what === "wave" ? 1 : 0.4);
    if (h.what === "holds") { const me = h.side === (you.team || 10 + you.k), c = h.side > 9 && this.cars.find(q => q.k === h.side - 10); this._call(me ? you.team ? "Your team has the hill" : "You have the hill" : (c ? c.name : team(h.side)) + (c ? " has the hill" : " has the hill"), me, !me); }
    else if (h.what === "taken") { if (h.a === you) { this._call("You have the flag", true); S.say("Take it home to your " + team(you.team).toLowerCase() + " ring. Your own flag has to be there.", 4); } else this._call(mate ? who + " has their flag" : who + " has your flag", !mate); }
    else if (h.what === "free") this._call("Both flags are out: first one home scores", true); else if (h.what === "dropped") this._call(team(h.side) + " flag dropped", mine(h.side), !mine(h.side)); else if (h.what === "home") this._call(mine(h.side) ? "Your flag is home" : team(h.side) + " flag is home", false, true);
    else if (h.what === "scored") { this._call(mine(h.side) ? h.a === you ? "You scored" : "Your team scored" : team(h.side) + " scored", true); if (mine(h.side)) this._fire(); }
    else if (h.what === "wave") this._call("Wave " + h.n, true); else if (h.what === "clear") { this._call("Wave " + h.n + " cleared", true); this._fire(); }
    this._hud(true);
  }
  _fire() { const a = this.a; this.a = a + 12; this._pyro(); this.a = a; }
  // news: said about others or how hard a hit was, which Announcements in Settings turns off; the lights, a win and your own end always show
  _call(text, big, news) { const c = this.call; if (!c || news && this.g.settings.news === false) return; c.innerHTML = ""; c.append(el("b", null, text)); c.classList.remove("show"); void c.offsetWidth; c.classList.add("show"); c.classList.toggle("big", !!big); }
  crunch(k, far = 0) { crunch(this.g.sound, k, far); }

  // ------------------------------------------------------------ the driving screen
  ui() {
    for (const c of this.cars) if (c.armed && !c.arm) c.arm = new RivalArms(this.g, c);      // (not before there is a screen: the first gun in the game puts its marks on it)
    const g = this.g, root = g.hud.root, bar = this.bar = el("div", "arenabar derbybar live"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Your rig's damage, and the derby");
    this.svg = diagram(bar, this.me && this.me.dmg.eng, this.me && this.me.rig.beast && BEASTS[this.me.rig.id]);
    const read = el("div", "d-read"), top = el("div", "d-top"); this.leftEl = el("b", "d-left"); this.timeEl = el("span", "d-time"); this.healthEl = el("i", "d-health"); this.healthEl.append(el("u")); this.faultEl = el("span", "d-fault"); this.faultEl.setAttribute("role", "status"); top.append(this.leftEl, this.timeEl); read.append(top, this.healthEl, this.faultEl); bar.append(read);
    this.call = el("div", "arenacall"); this.call.setAttribute("aria-live", "polite"); (g.hud.msg || root).append(this.call); this.call.addEventListener("animationend", () => this.call.classList.remove("show")); if (g.hud.top) g.hud.top.prepend(bar); else root.append(bar);
    this.multEl = this.scoreEl = this.go = el("span"); root.classList.add("is-arena", "is-derby"); if (g.markers) g.markers.hide(); const rs = g.hud.act && g.hud.act.reset; if (rs) { rs.firstChild.textContent = "Flip upright"; rs.title = "Set the rig back on its wheels when it is over. The roof pays for it."; } if (g.hud.time) g.hud.time.hidden = true;
    this._hud(true);
  }
  _eng() { const s = this.bar && this.bar.querySelector("svg"), t = el("div"); if (!s) return; this.svg = diagram(t, this.me.dmg.eng, this.me.rig.beast && BEASTS[this.me.rig.id]); s.replaceWith(t.firstChild); this._hud(true); }
  _keys() {}
  _hud(force) {
    const D = this.me && this.me.dmg; if (!this.bar || !D) return; const t = Math.max(0, this.heat.t);
    const W = this.heat.rules, key = Math.floor(t) + "|" + (W ? W.state().join() : "") + this.heat.left.length + "|" + looks(D) + this.state; if (!force && key === this._hk) return; this._hk = key;
    paint(this.svg, D);
    const n = this.heat.left.length; if (W) this._goal(W); else if (this.me.team || this.watch && this.heat.teams) tally(this.leftEl, this.heat.left.map(c => c.team), this.me.team); else this.leftEl.textContent = D.dead ? "Out" : n + " left"; if (!W) this.timeEl.textContent = Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); this.healthEl.firstChild.style.width = D.health + "%"; this.healthEl.firstChild.style.background = shade(D.health / 100); const f = D.faults[0] || (D.health > 97 ? this.me.rig.beast ? "Unhurt" : "All systems good" : this.me.rig.beast ? "Still fighting" : "Still running"); if (this.faultEl.textContent !== f) this.faultEl.textContent = f;
  }

  // The two words at the top in the other ways to win: how you stand, and what it takes.
  _goal(W) {
    const me = this.me, t = me.team; let a = "", b = "";
    if (W.id === "waves") { a = W.wave ? "Wave " + W.wave : "Get ready"; b = W.fight ? W.standing + " left" : "next in " + Math.max(0, Math.ceil(W.rest)) + " s"; }
    else if (W.id === "hill") { const p = Math.floor(W.points(me)), top = Math.floor(Math.max(0, ...[...W.pts].filter(([k]) => k !== W.side(me)).map(e => e[1]))); a = p + " s"; b = (t ? TEAMS[3 - t].name : "best other") + " " + top + " s"; }
    else { const s = W.score; a = (s[t] || 0) + " v " + (s[3 - t] || 0); b = W.carried && t && W.carried(me) ? "you have it" : "first to " + FLAG.win; }
    this.leftEl.textContent = a; this.timeEl.textContent = b;
  }
  // ------------------------------------------------------------ once a frame
  update(dt) {
    const g = this.g, H = this.heat; if (!H) return; if (this.link) { this._beside(dt); if (this.held) { this._scene(dt); return this._board(); } }
    if (this.state === "grid") { const was = Math.ceil(-this.t); this.t += dt; const n = Math.ceil(-this.t); if (n !== was && n > 0 && n < 4) { this._call(String(n)); g.sound.click && g.sound.click(); } if (this.t >= 0) { this.state = "run"; this._call("Go", true); if (g.sound.clunk) g.sound.clunk(); if (this.crowd) this.crowd.cheer(0.7); } }
    for (const c of this.cars) {      // what the damage has written down since the last frame
      const L = c.dmg.log; for (let guard = 0; c.seen < L.length && guard < 40; guard++) { const e = L[c.seen++]; if (this.link && !c.far) this.link.log(c, e); if (c.gone) continue; c.wreck.play(e); this._note(c, e); if (g.replay) g.replay.note(c, e); } if (c.seen > 400) { L.splice(0, c.seen); c.seen = 0; }
      if (c.gone) continue; this._smoke(c, dt); if (c.arm) { if (c.far && c.r && c.r.firing) for (const id in STREAM) if (c.r.firing & STREAM[id].bit && id in c.arm.fire) { if (!c.arm.on[id]) c.arm.use(id); c.arm.fire[id] = 0.2; }      // (a friend's guns, for as long as they say they are firing)
        if (c.far) for (const m of c.arm.mines) if (!m.boom && m.t < 1.5) m.t = 1.5; c.arm.update(dt); } if (c.pod && c.dmg.dead && !c.fall) c.fall = new Fall(g, c); if (!c.you && !(c.far && c.man) && g.settings.quality !== "low") { if (g.tracks) g.tracks.update(c.veh, false); if (c.inp) wheelSpray(g.parts, c.veh, g.view.pal, dt, g.q * 0.4); }
    }
    if (this.link) this.link.report(dt); this.scrap.update(Math.min(dt, 0.05), this.cars); const me = this.me;
    if (this.state === "run" && !H.done && !me.dmg.dead) { const left = IDLE + WARN - me.idle; if (me.idle > IDLE && Math.ceil(left) !== this.told) { this.told = Math.ceil(left); if (this.told % 5 === 0 || this.told < 4) g.hud.say("Hit somebody. Counted out in " + this.told + " seconds.", 1.6); } }
    // weapons on the keys: how long until each works again
    if (g.gadgets && g.gadgets.keys) for (const id in g.gadgets.keys) { const b = g.gadgets.keys[id], left = Math.ceil((me.ready[id] || 0) - H.t), t = !g.gadgets.on[id] && left > 0 ? left + " s" : ""; if (b.dataset.wait !== t) { b.dataset.wait = t; } }
    // the crowd
    const S = g.sound; if (!this.crowd && (!this.yard || !this.yard.open || this.yard.id === "coliseum") && S && S.ctx && S.buf && S.master && S.on !== false) { try { this.crowd = new CrowdSound(S.ctx, S.master, S.buf, this.crowdLoops); } catch (e) { this.crowd = null; } } this.hot = Math.max(0, this.hot - dt * 0.25); if (this.crowd) this.crowd.update(dt, 0.1 + this.hot * 0.7);
    if (this.flash) { const P = this.flash.geometry.attributes.position, T = this.flashT, Q = this.seats, n = T.length; for (let i = 0; i < n; i++) if (T[i] > 0 && (T[i] -= dt) <= 0) P.setY(i, -9999); if (Math.random() < (6 + this.hot * 30) * dt) { const i = (Math.random() * n) | 0, j = ((Math.random() * Q.length / 3) | 0) * 3; P.setXYZ(i, Q[j], Q[j + 1], Q[j + 2]); T[i] = 0.07; } P.needsUpdate = true; }
    this._hud(); this._board(); this._scene(dt);
    { const h = H.hooks.of(me); if (h && h.load > 0.25) groan(g.sound, h.load); }
    // the last knockout once more, if there was one (js/replay.js), and then the results
    if (g.replay && !H.game && this.state === "run") {
      if (!H.done) g.replay.record(dt, this.cars, H.left.length); else if (!this.replayed) { this.koT = (this.koT || 0) + dt; if (this.koT < 1.05) g.replay.record(dt, this.cars, H.left.length, true); else { this.replayed = true; const c = H.out[H.out.length - 1], by = c && c.dmg.last && this.cars.find(q => q.dmg === c.dmg.last); if (c && H.t - (c.outT ?? -9) < 0.5 && !(this.carded && !this.watching) && !/^(Counted|Lost|Left)/.test(c.dmg.dead)) { if (g.replay.play(c, by && by !== c ? (by.you ? "You" : by.name) + " finished " + (c.you ? "you" : c.name) : (c.you ? "You" : c.name) + (c.you ? " are out" : " is out"))) return; } } }
    }
    // the card: a few seconds after you are out, or after you have won
    if (!this.carded && (H.done && H.t - (this.wonAt || 0) >= 0 && (this.overT = (this.overT || 0) + dt) > 3.2 || this.outAt >= 0 && H.t - this.outAt > 3.5)) this._card();
    else if (this.carded === "early" && H.done && (this.watching || this.link) && (this.overT = (this.overT || 0) + dt) > 3) { this.watching = false; this._card(); }
  }
  // What moves in the arena, the ring and the flags.
  _scene(dt) { this.clock = (this.clock || 0) + dt; if (this.moves) this.moves(this.clock, dt); if (this.view) this.view.update(this.clock); if (this.yard) for (const p of this.yard.cars) if (p.soft) { p.soft = false; this._carAt(p); } }
  // The others' side of things, once a frame.
  _beside(dt) {
    const L = this.link, g = this.g, now = performance.now() / 1000; L.tick(dt); g.app.derbyWait(L.phase === "wait" && !g.done ? L : null);
    for (const c of this.cars) if (c.far && !c.man && !c.gone) c.r.advance(dt, now);
  }
  _note(c, e) {
    const g = this.g; if (e.t === "part" && e.s === 2) this.crunch(0.35, c.you ? 3 : 14); if (e.t === "tire") g.gadgets ? g.gadgets.hiss(0.7) : this.crunch(0.2, 6); if (!c.you) return;
    if (e.t === "fail") g.hud.say(SAY[e.what] || e.what, 4); else if (e.t === "tire") g.hud.say(CORNERS[e.i] + " tire is gone.", 2.5); else if (e.t === "wheel") g.hud.say(CORNERS[e.i] + " wheel came off.", 3); else if (e.t === "track") g.hud.say(c.rig.tracks.rotor ? "Tail rotor hit. The nose wanders." : c.rig.beast ? "That leg is lame for a moment." : c.rig.tracks.legs ? "Leg out. It limps on the other one." : "Track thrown. It only turns one way now.", 4);
  }
  _smoke(c, dt) { if (this.heat) smoke(this.g, c, dt, c.dmg.dead ? this.heat.t - (c.outT ?? this.heat.t) : 0); }
  // After the rigs have been set where they are: their wrecks, and the plates over them.
  sync(dt) {
    const cam = this.g.camera;
    if (this.link && this.n) for (const r of this.g.remotes.values()) if (r) { r.tag.visible = false; const c = this.cars.find(q => q.r === r); if (!c || c.gone) r.model.root.visible = false; }      // (who is not in this heat is not seen)
    if (this.watch) this.g.model.root.visible = false;
    for (const c of this.cars) {
      if (c.gone) { if (c.bench) { c.model.root.visible = false; if (c.tag) c.tag.visible = false; } continue; } if (c.r) c.r.tag.visible = false; if (!c.you && !(c.far && c.man)) c.model.sync(c.far ? c.r.inp : c.inp || HOLD); c.wreck.update(dt); if (c.fall) c.fall.update(dt); if (c.tag) setPlate(c, cam);
    }
  }
  _board(force) {
    if (!this.boardX) return; const H = this.heat, W = H && H.rules, L = H ? H.left : [], key = (W ? W.id === "waves" ? W.wave : W.id === "flag" ? W.score.join() : Math.floor(Math.max(0, ...W.pts.values())) : L.length) + "|" + this.state + (H && H.done); if (!force && key === this._bk) return; this._bk = key; const x = this.boardX, w = 512, h = 192; x.fillStyle = "#0b0a09"; x.fillRect(0, 0, w, h); x.strokeStyle = "#e0a33a"; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10); x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#e0a33a"; x.font = "700 34px 'Barlow Condensed', system-ui, sans-serif"; x.fillText(W ? gameOf(this.setup).name.toUpperCase() : H && H.done ? H.teams ? "LAST TEAM RUNNING" : "LAST RIG RUNNING" : "DEMOLITION DERBY", w / 2, 44); x.fillStyle = "#f2efe6"; x.font = "700 84px 'Barlow Condensed', system-ui, sans-serif"; x.fillText(W && W.id === "waves" ? "WAVE " + (W.wave || 1) : H && H.done ? H.teams ? TEAMS[H.winner.team].name.toUpperCase() + " TEAM" : H.winner.name.toUpperCase() : W ? W.id === "flag" ? "RED " + W.score[1] + "   BLUE " + W.score[2] : Math.floor(Math.max(0, ...W.pts.values())) + " OF " + HILL.win + " S" : H ? L.length + " RUNNING" : "TONIGHT", w / 2, 122, 470); this.boardT.needsUpdate = true;
  }
  // ------------------------------------------------------------ how it went
  result() {
    const H = this.heat, W = H.rules, n = this.cars.filter(c => !c.wild).length, live = H.done ? null : H.left, order = H.done ? H.places : [...live.slice().sort((a, b) => b.dmg.health - a.dmg.health), ...H.out.slice().reverse().filter(c => !live || !live.includes(c))];
    const rows = order.map((c, i) => ({ me: !!c.you, name: c.you ? "You" : c.name, rig: c.pod ? "tumbler" : c.rig.id, pos: live && live.includes(c) ? 0 : i + 1, dealt: Math.round(c.dmg.given), wrecks: c.dmg.wrecks, why: c.dmg.dead || "Still running", t: c.outT || H.t, team: c.team || 0, pts: W ? Math.floor(W.points(c)) : 0, caps: c.caps || 0, man: !!(c.you || c.man), won: H.done && H.won(c), score: score(c.dmg, i + 1, n, H.done && H.won(c)) })), me = rows.find(r => r.me); return { rows, me, of: n, game: this.gameId, arena: this.arenaId, wave: W && W.wave || 0, scores: W && W.score ? W.score.slice() : null, level: this.setup.level, weapons: this.setup.weapons, link: this.link, watched: this.watch, teams: H.teams, winner: H.done ? H.winner.team || 0 : 0, side: this.watch ? 0 : this.me.team || 0, t: H.t, done: H.done, best: Math.round(this.me.dmg.best) };
  }
  _card() { if (this.g.replay) this.g.replay.dispose(); const early = !this.heat.done, again = this.carded; this.carded = early ? "early" : "full"; this.g.app.derbyDone(this.result(), { again: !!again, watch: early ? () => { this.watching = true; } : null }); }
  dispose() { if (this.g.replay) { this.g.replay.dispose(); this.g.replay = this.g.impact = null; } this.w.sea = this.sea0; if (this.view) { this.view.dispose(); this.view = null; } this.link?.netFx?.dispose(); for (const h of (this.g.husks || []).slice()) h.clear(); for (const c of this.cars) { if (c.gone && !c.bench) continue; if (c.fall) c.fall.dispose(); if (c.arm) c.arm.dispose(); c.wreck.dispose(); if (c.r) { if (!c.man) { this.g.scene.remove(c.model.root); c.r.dispose(); } } else if (!c.you) { this.g.scene.remove(c.model.root); c.model.dispose(); } if (c.tag) { c.tag.material.map.dispose(); c.tag.material.dispose(); } } if (this.scrap) this.scrap.dispose(); if (this.link) { this.link.dispose(); this.g.app.derbyWait(null); } this.g.derby = null; super.dispose(); }
}
export { place, turnIn, ROUND_OF };
