import { sign } from "./signs.js";
// Racing: the game mode where the other rigs are trying to beat you to the finish (the rules are in race-core.js, the
// computer's driving in race-driver.js). Everyone lines up at the trailhead, three lights and a green send them off, the
// stats box and the progress bar show who is where, and the first over the finish line wins.
//  - Against the computer (the Race tile): one to eleven rigs (seven on a phone), each the vehicle and setup picked for it, all at one
//    level, and each with one of the drivers of js/rivals.js in it: a name, a colour, habits and a memory of you.
//  - With friends (an online room, a split screen): the Race key asks everyone (ReadyCheck in together.js). When all have
//    answered, those who are in are lined up at the trailhead and the lights run at the same moment on every screen; whoever
//    sits it out drives on. Each browser drives its own rig as ever; this file only agrees the start and the finish and keeps score.
//  - Two drivers on a split screen against the computer: one race. The rivals and the clock are in player 1's game (`lead`),
//    and player 2's has a view of each rival (its own model on the same rig). Player 2's game keeps them going while player
//    1's stands still (`_mine`), so pausing one half does not stop the race for the other.
// You keep every key you have on a plain run (Skip, the progress bar, Retry, Back to trail). A skip ahead means your
// result is not counted as a win; Back to trail holds you still for a few seconds instead of adding time.
import * as THREE from "../vendor/three.module.min.js";
import { Racer, shove, order, gridSlot, finishAt, standOn, raceEnd, raceEnds, place, yourSlot, LEVELS, RESET_HOLD, SPOT_HOLD } from "./race-core.js";
import { buildRig, loadRig } from "./rig-model.js";
import { Grime } from "./grime.js";
import { nameTag } from "./remote.js";
import { DRIVER, remember, remembers } from "./rivals.js";
import { FarRig, farReady } from "./rival-far.js";
import { POCKET } from "./quality.js";
import { RIG } from "./rigs.js";
import { wheelSpray } from "./scenery.js";
import { fmtTime } from "./hud.js";
import { miles } from "./units.js";
import { LapRoad, canLap, lapsOn, keepLap } from "./laps.js";

export { raceEnds, LEVELS, RESET_HOLD, SPOT_HOLD };
const LIGHTS = 3.3, SEEN = 450;      // seconds from the first red light to the green; how far off a rival's rig is still drawn, m
// Of the rivals, how many wear their full model at once, and how near one has to be for it, m. The rest are js/rival-far.js.
const FULL = POCKET ? [2, 28] : [5, 55], TAGS = 5, TAG_FAR = 140, TRACES = 4;      // how many names show, how far off, m; how many leave dust and tracks
const NEWS = 130, BLAME = 5, GAP = 7;      // m within which you hear what happened to a rival; s after a hit from you in which going off is your doing; s between two things said
// What the rig itself is known by stays on these: a racing livery, bare steel, a face.
const OWN_PAINT = new Set(["red-bull-rb1", "grave-digger", "delorean", "cybertruck", "tumbler", "batpod", "tesla-roadster", "aston-db5", "coppersmith"]);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const V = new THREE.Vector3(), num = id => +String(id).replace(/\D/g, "") || 0;      // a driver's id as a number, as a message carries it
const COLORS = ["#ff7a59", "#5fc8ff", "#c79bff"];

export class Race {
  // setup: { level, end, cars: [{ rig, gear: [ids] }] } against the computer; null in an online room
  constructor(game, setup) {
    this.g = game; this.w = game.world; this.setup = setup; this.cars = []; this.t = -99;
    const seat = this.pair = setup && game.app.seat || null, sp = seat && seat.split; this.lead = !seat || seat.n === 1; if (seat) (sp.heat || (sp.heat = [null, null]))[seat.n - 1] = this; this.fin = 0; this.posN = 1; this.count = 0;
    this.state = setup ? "grid" : "idle";      // idle (online, no race called) · grid · lights · run · over (you have finished)
    const own = this; this.road = null; this.laps = this.lap = 1; this.turns = 0;      // (road, laps: js/laps.js)
    this.me = { me: true, name: "You", veh: null, done: false, time: 0, get s() { return own.at; } };
    this.field = [this.me]; if (seat) { const r = this; this.field.push(this.you = { name: seat.other, done: false, time: 0, get veh() { const m = r.mate; return m && m.g.veh; }, get s() { const m = r.mate; return m ? m.g.s : 0; } }); }
    this._o = {}; this.ids = []; this.names = new Set(); this._checkT = 0; this.rivals = [];
    if (setup) this.fin = finishAt(this.w, raceEnd(this.w, setup.end));
    if (setup && !seat && setup.end === "full" && canLap(this.w.meta)) { const R = new LapRoad(this.w), n = lapsOn(setup.laps, R.L); if (n > 1) { this.road = R; this.laps = n; this.next = this.fin; this.lap0 = 0; this.times = []; this.fin += (n - 1) * R.L; } }
  }
  get finish() { return this.state === "idle" ? 0 : this.fin; }
  // how far you have come, metres: over more than one lap it goes on counting where the track begins again
  get at() { return this.road ? this.turns * this.road.L + this.g.s : this.g.s; }
  // Each step of a race of laps, after the rig's place on the track is known: round from the end of the line to its beginning
  // (or back, for a rig that is turned round), and over the line with a lap to your name.
  around() {
    const g = this.g, w = this.w, R = this.road; if (!R || this.state !== "run") return;
    const o = w.pathAt(g.s, this._o), on = Math.sin(g.veh.heading()) * o.hx - Math.cos(g.veh.heading()) * o.hz, top = R.gap ? w.length - 3 : w.finishS, low = R.gap ? 3 : top - R.L - 3, parts = w.sections ? w.sections.length : 0;
    if (g.offRoad < 30) {
      if (g.s >= top && on > 0) { g.along(g.s - R.L); this.turns++; if (this.lap > this.turns) g.secNext = 0; }
      else if (this.turns > 0 && g.s < low && on < 0 && g.veh.fwdSpeed > 0.5) { g.along(g.s + R.L); this.turns--; g.secNext = parts; }
    }
    if (this.at < this.next - 1e-6 || this.lap > this.laps) return;
    const time = g.clock - this.lap0, splits = g.lapSplits(), kept = !g.skipped && keepLap(g.app.save, g.trailId, g.rig.id, time, splits); if (kept) g.app.persist();
    this.times.push(time); this.lap++; this.next += R.L; if (this.lap > this.laps) return;      // (the last one: the finish says it)
    this.lap0 = g.lap0 = g.splitT = g.clock; g.splits = null; if (this.turns >= this.lap - 1) g.secNext = 0;
    g.hud.flash(this.lap === this.laps ? "Last lap" : "Lap " + this.lap + " of " + this.laps, fmtTime(time) + (kept && kept.isBest ? kept.was ? " · your best lap, was " + fmtTime(kept.was) : " · first time on record" : kept ? " · best " + fmtTime(kept.was) : ""));
  }
  get on() { return this.state === "lights" || this.state === "run"; }
  // Split screen: the other half of this race, while its game is there.
  get mate() { const m = this.pair && this.pair.split.heat[2 - this.pair.n]; return m && !m.g.gone && m.g.veh && m.g.hud ? m : null; }
  get live() { const g = this.g; return g.running && !g.paused && !g.gone; }
  _mine() { if (this.lead) return true; const m = this.mate; return !!m && !m.live; }
  // Split screen, player 2: a model of its own for each of player 1's rivals. Everything else about one is read from the rival itself.
  _views() {
    const g = this.g, m = this.mate; if (!m || this.cars.length) return;
    for (const r of m.cars) {
      const c = Object.create(r), asset = this.assets.get(r.rig.id), rig = RIG[r.rig.id]; if (!asset) continue;
      c.model = buildRig(rig, r.veh, r.gear, asset); c.grime = new Grime(c.model, r.veh, g._grimeCols[0], g._grimeCols[1]); this._dress(c); c.view = true;
      this.cars.push(c); this.field.push(c);
    }
  }
  // Its driver's colour, its name over it, and how it looks from far off.
  _dress(r) {
    const M = r.model, g = this.g; if (r.who && M.paint && !r.rig.alive && !r.rig.tracks && !OWN_PAINT.has(r.rig.id)) M.paint.color.set(r.who.color);
    g.scene.add(M.root); r.far = this.setup.cars.length > 1 ? FarRig.of(r.rig, M) : null; r.full = true; if (r.far) { r.far.root.visible = false; for (const m of r.far.mats) r.grime._patch(m); }
    r.tag = nameTag(r.name); g.scene.add(r.tag);
  }
  // the computer's rigs: built before the first frame, like the player's own
  async load() {
    await Promise.all([farReady().catch(() => {}), document.fonts && document.fonts.load("600 40px 'Barlow Condensed'").catch(() => {})]);      // (the names are painted once, as the rigs are built)
    if (!this.lead) { this.assets = new Map(); for (const c of this.setup.cars) if (RIG[c.rig]) try { this.assets.set(c.rig, await loadRig(RIG[c.rig], { low: this.g.settings.quality === "low", kit: this.g.kit })); } catch (e) { console.error(e); } return; }
    const g = this.g, names = new Map(), all = [], others = () => { const T = g.city && g.city.traffic; if (!T) return this.field; all.length = 0; all.push(...this.field, ...T.along(this.w)); return all; };      // in a city its cars are in the way like any rig
    const assets = await this._assets(), crowd = this.setup.cars.length > 4;
    for (let k = 0; k < this.setup.cars.length; k++) {
      const c = this.setup.cars[k], rig = RIG[c.rig]; if (!rig) continue;
      const asset = assets[k]; if (!asset) continue; const who = DRIVER[c.who] || null;
      const n = (names.get(rig.name) || 0) + 1; names.set(rig.name, n);
      const r = new Racer(this.w, rig, c.gear, this.setup.level, { finish: this.fin, others, lap: this.road, line: g.city ? g.city.raceLine() : null, seed: k + 1, name: who ? who.name : n > 1 ? rig.name + " " + n : rig.name, who, crowd, grudge: remembers(this.setup.mem, c.who).g, told: what => this._told(r, what) });
      r.veh.rain = g.rain; r.color = who ? who.color : COLORS[k % COLORS.length]; r.wrecked = 0; r.hitT = -99;
      r.model = buildRig(rig, r.veh, r.gear, asset);
      r.grime = new Grime(r.model, r.veh, g._grimeCols[0], g._grimeCols[1]);
      this._dress(r);
      this.cars.push(r); this.field.push(r);
    }
  }
  // Their models, three at a time: one after another would be most of the wait for a full grid, all at once more than a phone has room to unpack.
  async _assets() {
    const list = this.setup.cars, out = []; let k = 0; const low = this.g.settings.quality === "low" || POCKET && list.length > 4;      // (a phone with a full grid: thinner close up too)
    const one = async () => { while (k < list.length) { const i = k++, rig = RIG[list[i].rig]; if (rig) try { out[i] = await loadRig(rig, { low, kit: this.g.kit }); } catch (e) { console.error(e); } } };
    await Promise.all([one(), one(), one()]); return out;
  }
  // ---------------------------------------------------------------- what they make of you
  _say(r, text, secs = 3.5) { if (this.t - (this.saidT ?? -99) < GAP || this.me.done) return; this.saidT = this.t; for (const q of [this, this.mate]) if (q && q.g.hud) q.g.hud.news(text, secs); }
  _near(r) { const a = r.veh.p, d = g => Math.hypot(a[0] - g.veh.p[0], a[2] - g.veh.p[2]), m = this.mate; return Math.min(d(this.g), m ? d(m.g) : 1e9); }
  // A driver did something (js/rivals.js). Said only when it is you it is about, or right in front of you.
  _told(r, what) {
    if (this._near(r) > 45) return;
    if (what === "payback") this._say(r, r.name + ": “" + r.who.back + "”"); else if (what === "crack") this._say(r, r.name + " cracks under the pressure."); else if (what === "dive" && r.temper.angry) this._say(r, r.name + ": “" + r.who.back + "”");
  }
  // You and a rival met. Whose doing it was: whoever came up from behind, or the one moving across.
  _met(r, man, hit) {
    if (!r.temper || hit < 2.2 || this.t < 0 || r.done || man.done) return; const d = this.road ? this.road.apart(man.s - r.s) : man.s - r.s, lean = r.temper.leanOn; if (lean) return;
    const u = man.veh, v = r.veh; let mine = d < -1.5;      // behind it
    if (!mine && Math.abs(d) <= 3) { const x = v.p[0] - u.p[0], z = v.p[2] - u.p[2], l = Math.hypot(x, z) || 1; mine = (u.v[0] * x + u.v[2] * z) / l > -(v.v[0] * x + v.v[2] * z) / l; }      // beside it: who was still going the other's way
    if (!mine) return; const was = r.hitT; r.hitT = this.t; r.temper.hit(hit); if (hit > 4 && this.t - was > 3) this._say(r, r.name + ": “" + r.who.hurt + "”");
  }
  // It went off or over, and you had hit it just before.
  _wreck(r) { if (!r.temper || this.t - r.hitT > BLAME) return false; r.hitT = -99; r.wrecked++; r.temper.hit(0, true); this.saidT = -99; this._say(r, "You wrecked " + r.name + ": “" + r.who.hurt + "”", 4.5); return true; }
  // For the save: what each of them takes away from this race. Once.
  memory(mem) { if (!this.lead || this._kept) return mem; this._kept = true; const P = [this.me, this.you].filter(q => q && q.done), best = P.length ? Math.min(...P.map(q => q.time)) : 0; return remember(mem, this.cars.filter(r => r.who).map(r => ({ who: r.who.id, anger: r.temper.anger, wrecked: r.wrecked, ahead: r.done && r.time < best })), P.length > 0 && !this.g.skipped); }
  // ---------------------------------------------------------------- the start
  // Everyone onto the grid. Against the computer you have the front row with the first of them beside you; in a room the
  // slots go by seat, the same on every screen.
  grid() {
    const g = this.g, w = this.w; this.me.veh = g.veh; this.me.done = false;
    let mine = 0, n = this.cars.length + 1;
    if (this.setup) { const people = this.pair ? 2 : 1; n = this.setup.cars.length + people; this.slot = yourSlot(n, people); mine = this.slot + (this.pair && !this.lead ? 1 : 0); }
    else if (g.net) { mine = Math.max(0, this.ids.indexOf(num(g.net.you))); n = this.ids.length; }
    const at = gridSlot(mine, n, w.startS); this._stand(at.s, at.lat);
    if (this.lead) this.cars.forEach((r, k) => { const people = this.pair ? 2 : 1, q = gridSlot(k < this.slot ? k : k + people, n, w.startS); r.stand(q.s, q.lat); r.done = false; r.hold = 0; r.resets = r.spotted = 0; r.best = r.s; r.bestT = -1; });
    this._gate();
  }
  _stand(s, lat) {
    const g = this.g, w = this.w; standOn(w, g.veh, s, lat);
    g.pi = w.nearestOnPath(g.veh.p[0], g.veh.p[2]); g.s = w.ns; g.camYaw = g.veh.heading(); g.veh.events.length = 0; g.veh.damage = 0;
  }
  // Split screen: on a trailhead too narrow for the grid a rig is stood where it can, and nobody has looked whether another is
  // there already. Player 2 is moved to the nearest clear place, a row further up if need be.
  _clear() {
    const m = this.mate, w = this.w, o = {}; if (!m) return; const all = [this.g.veh, ...this.cars.map(r => r.veh)], v = m.g.veh;
    const free = () => all.every(q => { w.pathAt(m.g.s, o); const dx = q.p[0] - v.p[0], dz = q.p[2] - v.p[2]; return Math.abs(dx * o.hx + dz * o.hz) > (q.L + v.L) / 2 + 0.5 || Math.abs(dx * o.hz - dz * o.hx) > q.halfTrack + v.halfTrack + 1.1; });
    if (free()) return; const at = gridSlot(yourSlot(this.cars.length + 2, 2) + 1, this.cars.length + 2, w.startS);
    for (const ds of [0, 2, -2, 4, 8, 12, 16, 24]) for (const lat of [at.lat, at.lat * 0.6, 0]) { m._stand(at.s + ds, lat); if (free()) { m.g._camera(1, true); return; } }
  }
  // The lights. Offline: as the run starts. Online: when someone presses Race (theirs and everyone else's, by the event).
  // late: seconds since the call went out from the one who made it, so the green comes at the same moment everywhere.
  begin(late = 0) { if (!this.lead) this._views(); else if (this.pair) this._clear(); this.state = "lights"; this.t = -LIGHTS - 1.2 + late; this.zero = this.setup ? 0 : performance.now() - this.t * 1000; this.count = -1; this.posN = 1; if (this.lamps) this._lamps(-1); this._standings(); }
  // An online room: line everyone up and start. `fin`: where it ends, metres along; sent with the call so every screen agrees.
  // ids: who is in it, as numbers (num). A race again after the last one starts from here too, whatever menu is open.
  launch(fin, who, ids, late) {
    const g = this.g; if (this.on) return false; g.app.clearDrive(); g.busy = 0; g._then = null; g.done = false; g.result = null; this.ids = ids; this.order = null;
    this.names = new Set([...g.remotes.values()].filter(r => r && ids.includes(num(r.id))).map(r => r.name));      // (a racer whose connection drops comes back under a new id)
    this.fin = finishAt(this.w, Math.max((this.w.startS || 0) + 200, fin)); this.done = new Map(); this.rivals = [];
    if (g.convoy && g.convoy.strap) g.convoy.unstrap(true); g.veh.winch = null;
    g.clock = 0; g.penalty = 0; g.resets = 0; g.skipped = false; g.obNext = 0; g.obState = []; g.obTold = -1; g.obHelp = false; g.checkS = 0; g.splits = null; g.secNext = 0;
    this.state = "grid"; if (g.veh.man) { g.veh.man = null; if (g.gadgets) g.gadgets.set("fly", false); } g._spawn(0); this.begin(late); g._camera(1, true); g.hud.sync(); this._marks();
    g.hud[who ? "call" : "flash"](who ? who + " called a race" : "Race", "To the " + this._goal(this.fin) + ". Go on the green.");
    return true;
  }
  press() {
    const g = this.g; if (!g.net || this.on || !g.check || g._fight()) return;
    g.check.press(Math.round(raceEnd(this.w, (g.app.save.race && g.app.save.race.end) || "short")));
  }
  what(fin) { return "a race to the " + this._goal(finishAt(this.w, fin)); }
  _goal(fin) { return fin >= (this.w.finishS || this.w.length) - 9 ? "end of the " + (this.w.meta.paved ? this.w.meta.paved.loop ? "lap" : "road" : "trail") : "finish gate, " + miles(fin - (this.w.startS || 0), { long: true }); }
  // Everyone is set (the caller's screen decides that).
  go(fin, ids) { const net = this.g.net; net.event("race", { n: [fin, Math.round(Math.min(1, net.lag) * 1000), Math.round(performance.now()), ...ids] }); this.launch(fin, "", ids, 0); }
  _racing(r) { return this.ids.includes(num(r.id)) || this.names.has(r.name); }
  // From the room: someone called a race, or finished one.
  event(e, r) {
    if (e.kind === "race" && e.n) {
      const g = this.g, ids = e.n.slice(3); if (g.check) g.check.close();
      if (!ids.includes(num(g.net.you))) { g.hud.say(r.name + "'s race is on without you. Drive on."); return true; }
      // How long ago it was sent: their clock then, against their clock now. Their position reports say how far it runs ahead of
      // ours, less the trip (remote.js, `lead`), and the trip is what both links measured. So a screen busy drawing is not late.
      const ago = r.near ? 0 : performance.now() / 1000 + (r.lead || 0) + e.n[1] / 1000 + g.net.lag - e.n[2] / 1000;
      this.launch(e.n[0], r.name, ids, Math.max(0, Math.min(3, ago))); return true;
    }
    if (e.kind === "racedone" && e.n) { if (this.done) this.done.set(r.id, { time: e.n[0] / 1000, skipped: !!e.n[1] }); if (this.state !== "idle") this.g.hud.news(r.name + " is over the line in " + fmtTime(e.n[0] / 1000) + (e.n[1] ? " (skipped ahead)." : "."), 4); return true; }
    return false;
  }
  // Held on the brakes until the green.
  // (The gas still reaches the rig: with launch control on it sits on its launch revs and goes on the green; with it off
  // the front brakes hold it and the rear tyres spin, a burnout on the grid.)
  get holding() { return this.state === "lights" || this.state === "grid"; }
  hold(inp) { if (!this.holding) return inp; const gas = inp.reverse ? 0 : Math.max(0, inp.drive); return Object.assign({}, inp, { drive: gas, brake: 1, reverse: false, handbrake: gas < 0.5 }); }

  // ---------------------------------------------------------------- running
  // Each physics step, after the player's rig has moved.
  step(dt) {
    if (!this.setup || !this.cars.length || !this._mine()) return null;
    if (this.pair) { if (!this.lead) return this.mate._cars(dt); const note = this._cars(dt), m = this.mate; if (note && m) m.g.hud.news(note, 3); return note; }
    return this._cars(dt);
  }
  _cars(dt) {
    const m = this.mate;
    if (!this._vs || !!m !== this._two) { this._two = !!m; this._vs = [this.g.veh, ...(m ? [m.g.veh] : []), ...this.cars.map(r => r.veh)]; } this._vs[0] = this.g.veh; if (m) this._vs[1] = m.g.veh;
    let note = null; const t = this.t >= 0 ? this.t : -1;
    for (const r of this.cars) {
      if (r.frozen) continue;
      const was = r.done, n = r.step(dt, t);
      if (n && (n.why === "over" || n.why === "off" || n.why === "stuck" && t - r.hitT < BLAME)) { if (this._wreck(r)) continue; }
      if (n && (this.cars.length < 4 || this._near(r) < NEWS)) note = r.name + (n.past ? " was spotted through after three tries: held " + SPOT_HOLD + " seconds." : n.why === "over" ? " went over and was put back on the " + this.g.wayWord + "." : n.why === "off" ? " left the " + this.g.wayWord + " and was put back on it." : " got stuck and was put back on the " + this.g.wayWord + ".");
      if (r.done && !was) { this._crossed(r); if (m) m._crossed(r); }
    }
    shove(this._vs, m ? 2 : 0, this._bang || (this._bang = (i, hit, j) => { const p = this._two ? 2 : 1; if (i < p) { this._vs[i]._hit((hit - 1.5) * 3, "rig"); if (j >= p) this._met(this.cars[j - p], i ? this.you : this.me, hit); } }));      // (once all have moved, so none is drawn inside another; a hit on a driver is heard)
    return note;
  }
  _crossed(r) {
    if (!this.g.hud || this.state === "idle") return;
    const g = this.g, k = this.field.filter(q => q.done).length;
    if (this.me.done) return;
    if (this.cars.length > 4 && k > 3) return;      // (a full grid: who won and who else is on the podium, not all eleven)
    if (k === 1) g.hud.flash(r.name + " wins", fmtTime(r.time) + " · keep going for " + place(2)); else g.hud.news(r.name + " finished " + place(k) + " in " + fmtTime(r.time) + ".", 4);
  }
  // Once a frame of the game's clock.
  update(dt) {
    const g = this.g, w = this.w; this.me.veh = g.veh;
    if (this.state === "idle") return;
    if (this.state === "lights") {
      if (!this._clock(dt)) return; if (!this._hi && this.setup && this.lead) this._hello(); const k = this.t >= 0 ? 3 : this.t > -LIGHTS ? Math.min(2, Math.floor((this.t + LIGHTS) / (LIGHTS / 3))) : -1;
      if (k !== this.count) { this.count = k; this._lamps(k); if (k >= 0) k === 3 ? g.sound.clunk() : g.sound.click(); }
      if (this.t >= 0) { this.state = "run"; g.started = true; g.clock = this.t; g.hud.call("Go!", this.setup ? LEVELS[this.setup.level].name + " · " + (this.pair ? this.pair.other + " and " : "") + this.cars.length + (this.cars.length > 1 ? " opponents" : " opponent") : "First to the finish"); }
      return;
    }
    this._clock(dt); if (this.pair && this.state === "run") g.clock = this.t;      // (two drivers, one race: a pause is not time off)
    if (this.lamps && !this.lamps.hidden && this.t > 1.4) this.lamps.hidden = true;
    // the ground under each rival has to be in before it gets there; one that outruns it waits for it
    this._checkT -= dt;
    if (this._checkT <= 0) {
      this._checkT = 0.4; const L = this.lead ? this : this._mine() ? this.mate : null;
      if (L) for (const r of L.cars) { if (r.away) continue; const w = L.w; if (!r.done) w.want(r.spot, 320, 90); r.frozen = !w.groundIn(r.veh.p[0], r.veh.p[2], 18); }
      this._standings();
    }
    for (const r of this._close(90, TRACES)) { wheelSpray(g.parts, r.veh, g.view.pal, dt, g.q * 0.6); g.tracks.update(r.veh, false); }
  }
  // The nearest few rivals to your rig, within so many metres.
  _close(far, most) { const p = this.g.veh.p, l = this._cl || (this._cl = []); l.length = 0; for (const r of this.cars) { if (r.away) continue; r.d = Math.hypot(r.veh.p[0] - p[0], r.veh.p[2] - p[2]); if (r.d < far) l.push(r); } if (l.length > most) { l.sort((a, b) => a.d - b.d); l.length = most; } return l; }
  // The race clock, one frame on. The lights wait for the ground under every rig on the grid, so none is left standing when
  // they go out: false until it is in.
  _clock(dt) {
    if (!this.lead) { const m = this.mate; if (!m) this.t += dt; else { if (!m.live && m.state !== "grid") m._clock(dt); this.t = m.t; } return true; }
    if (this.t < 0 && this.setup) {
      const w = this.w; let ready = true; for (const r of this.cars) { if (!w.groundIn(r.veh.p[0], r.veh.p[2], 18)) ready = false; w.want(r.s, 320, 90); }
      if (!ready && this.t < -LIGHTS + 0.2) return false;
    }
    this.t += dt; if (this.zero && this.state === "lights") this.t = Math.max(this.t, (performance.now() - this.zero) / 1000);      // (with friends: by the clock, so a screen that stutters is not late to the green)
    return true;
  }
  // On the grid: if one of them has not forgotten the last race, you are told who.
  _hello() { this._hi = true; const r = this.cars.filter(c => c.temper && c.temper.anger > 0.35).sort((a, b) => b.temper.anger - a.temper.anger)[0]; if (r) for (const q of [this, this.mate]) if (q && q.g.hud) q.g.hud.news(r.who.still, 4.5); }
  // Who is where. In a room the others are the room's drivers, as they report themselves.
  _standings() {
    const g = this.g; let all = this.field;
    if (!this.setup) { all = [this.me]; for (const r of g.remotes.values()) if (r && r.seen && this._racing(r)) { const d = this.done && this.done.get(r.id); all.push({ name: r.name, s: r.s, done: !!d, time: d ? d.time : 0, veh: r.veh, color: COLORS[(all.length - 1) % 3] }); } this.rivals = all.slice(1); }
    const o = this.order = order(all); this.posN = o.indexOf(this.me) + 1; this.of = o.length;
    this._marks();
  }
  // the line under the clock: where you are running and how far there is to go
  line(km) {
    if (this.state === "idle") return ""; if (this.road) return place(this.posN) + " of " + (this.of || this.field.length) + " · lap " + Math.min(this.lap, this.laps) + " of " + this.laps;
    const left = Math.max(0, this.fin - this.g.s), d = km ? (left >= 1000 ? (left / 1000).toFixed(1) + " km" : Math.round(left / 10) * 10 + " m") : (left >= 320 ? (left / 1609.34).toFixed(1) + " mi" : Math.round(left * 3.281 / 50) * 50 + " ft");
    return place(this.posN) + " of " + (this.of || this.field.length) + " · " + d;
  }
  // You are over the line.
  crossed() {
    const g = this.g; this.me.done = true; this.me.time = g.clock; this._standings(); this.state = "over";
    if (this.pair) { const m = this.mate; if (m) { m.you.done = true; m.you.time = this.me.time; m._crossed(m.you); } }
    else if (g.net) g.net.event("racedone", { n: [Math.round(g.clock * 1000), g.skipped ? 1 : 0] });
  }
  result() {
    const g = this.g, o = this.order || [this.me];
    return { level: this.setup ? this.setup.level : "", online: !this.setup, pair: !!this.pair, rivals: this.cars.length, pos: this.posN, of: o.length, laps: this.laps, best: this.times ? Math.min(...this.times) : 0, fin: this.fin - (this.w.startS || 0), whole: this.fin >= (this.w.finishS || this.w.length) - 9,
      rows: o.map(q => ({ me: !!q.me, name: q.me ? "You" : q.name, rig: q.me ? g.rig.id : q === this.you ? this.mate && this.mate.g.rig.id || "" : q.rig ? q.rig.id : "", done: q.done, time: q.time, behind: q.done ? 0 : Math.max(0, this.fin - q.s), who: q.who ? q.who.id : "", wrecked: q.wrecked || 0, resets: q.me ? g.resets : q === this.you ? this.mate && this.mate.g.resets || 0 : q.resets || 0, spotted: q.spotted || 0 })) };
  }

  // ---------------------------------------------------------------- on screen
  ui() {
    const g = this.g, hud = g.hud;
    const box = this.lamps = el("div", "racelamps"); box.hidden = true; box.setAttribute("role", "status"); box.setAttribute("aria-live", "assertive");
    this.dots = [0, 1, 2].map(() => { const d = el("i"); box.append(d); return d; }); this.lampText = el("b", null, ""); box.append(this.lampText);
    hud.msg.prepend(box);
    if (this.setup) hud.root.classList.add("is-race");
    else {
      const b = this.key = el("button", "key"); b.type = "button"; b.append(el("span", null, "Race")); b.title = g.net.local ? "Ask the other driver for a race. When you are both set, you line up at the trailhead and the lights start" : "Ask everyone for a race. When all are set, you line up at the trailhead and the lights start"; b.onclick = () => this.press();
      hud.acts.insertBefore(b, hud.actsFold); hud.act.race = b;
    }
    this._marks();
  }
  _lamps(k) {
    if (!this.lamps) return; this.lamps.hidden = false; this.lamps.classList.toggle("go", k === 3);
    this.dots.forEach((d, i) => d.classList.toggle("on", k === 3 || i <= k)); this.lampText.textContent = k === 3 ? "GO" : k < 0 ? "Ready" : String(3 - k);
  }
  // rivals on the progress bar, and the finish where the race ends short of the trail's end
  _marks() {
    const hud = this.g.hud; if (!hud || !hud.bar) return; const L = this.w.length, list = !this.setup ? this.rivals : this.pair ? [this.you, ...this.cars] : this.cars;
    if (!this.flag && this.state !== "idle") { this.flag = el("b", "rv-fin"); hud.bar.append(this.flag); }
    if (this.flag) { this.flag.style.left = (this.fin / L * 100).toFixed(2) + "%"; this.flag.hidden = this.state === "idle" || this.fin >= L - 9; }
    this.marks = this.marks || [];
    list.forEach((r, k) => { let m = this.marks[k]; if (!m) { m = this.marks[k] = el("b", "rv"); hud.bar.append(m); } m.hidden = false; m.style.background = r === this.you ? "#f1e8d6" : r.color || COLORS[k % 3]; m.title = r.name; m.style.left = Math.max(0, Math.min(100, (r.spot ?? r.s) / L * 100)).toFixed(2) + "%"; });
    for (let k = list.length; k < this.marks.length; k++) this.marks[k].hidden = true;
    this.keyShow();
  }
  keyShow() { if (this.key) this.key.hidden = this.on || !!(this.g.brawl && this.g.brawl.on) || !!(this.g.check && this.g.check.open); }
  // the finish gate: two posts and a chequered banner over the trail
  _gate() {
    this.removeGate?.();
    const w = this.w, o = this._o, s = Math.min(w.length - 2, this.fin - (this.laps - 1) * (this.road ? this.road.L : 0)); w.pathAt(s, o);
    const half = (w.meta.paved && w.halfAt ? w.halfAt(Math.min(w.px.length - 1, Math.round(s / w.meta.pathStep))) : 3) + 1.2, H = 5.2;
    const px = [o.x + o.hz * half, o.x - o.hz * half], pz = [o.z - o.hx * half, o.z + o.hx * half], y = Math.max(w.height(px[0], pz[0]), w.height(px[1], pz[1]), w.height(o.x, o.z));
    this.removeGate = sign(w, "banner", o.x, y + H - .5, o.z, Math.atan2(o.hx, o.hz), half * 2, .9, "", { check: true });
  }
  // Once a drawn frame: the rivals' models, their names over them, the dirt on them.
  sync(dt) {
    const g = this.g, cam = g.camera.position, L = this._seen || (this._seen = []); L.length = 0;
    for (const r of this.cars) { const v = r.veh, d = r.cd = Math.hypot(v.p[0] - cam.x, v.p[2] - cam.z); if (d < SEEN && !r.away) L.push(r); else { this._show(r, 0); r.tag.visible = false; } }
    // While the lights run, one rival a frame has its full model's shaders made ready, or the first time it came near you the picture would stop for them.
    if (this.state === "lights" && (this._warm || 0) < this.cars.length) { const r = this.cars[this._warm || 0]; this._warm = (this._warm || 0) + 1; if (r.far && r.how !== 2) { r.model.root.updateMatrixWorld(true); r.grime._scan(); g._ask(r.model.root); } }
    L.sort((a, b) => a.cd - b.cd); const T = [];
    for (let i = 0; i < L.length; i++) {
      const r = L[i], v = r.veh, d = r.cd; this._show(r, !r.far || i < FULL[0] && d < FULL[1] * (r.full ? 1.15 : 1) ? 2 : 1);
      r.model.sync(r.inp); if (!r.full) r.far.sync(); r.grime.update(dt, g.rain, r.full ? null : r.far.body);
      r.tag.visible = T.length < TAGS && d > 5 && d < TAG_FAR; if (r.tag.visible) { const h = v.rig.roof - v.cgH + 0.7; r.tag.position.set(v.p[0] + v.m[3] * h, v.p[1] + v.m[4] * h, v.p[2] + v.m[5] * h);
        const sc = Math.max(0.58, Math.min(7, d * 0.046)); r.tag.scale.set(sc * r.tag.userData.aspect, sc, 1); r.tag.material.opacity = d < 8 ? Math.max(0, (d - 5) / 3) : Math.min(1, (TAG_FAR - d) / 30);
        const q = V.copy(r.tag.position).project(g.camera), hw = sc * r.tag.userData.aspect / 2 * g.camera.projectionMatrix.elements[0] / d, hh = sc / 2 * g.camera.projectionMatrix.elements[5] / d;      // a name behind a nearer one waits until there is room for it
        if (q.z > 1 || T.some(o => Math.abs(o[0] - q.x) < o[2] + hw && Math.abs(o[1] - q.y) < o[3] + hh)) r.tag.visible = false; else T.push([q.x, q.y, hw, hh]); }
      if (r.full) r.model.view?.(g.renderer, g.scene, g.camera, g.settings.quality);
    }
  }
  // 0: not there, 1: from far off, 2: the whole rig. What is not shown is out of the scene, not only hidden: three.js works out where every hidden part is too.
  _show(r, how) {
    if (r.how === how) return; r.how = how; r.full = how === 2; const S = this.g.scene, M = r.model.root; M.visible = how === 2; if (how === 2) S.add(M); else S.remove(M);
    if (r.far) { r.far.root.visible = how === 1; if (how === 1) S.add(r.far.root); else S.remove(r.far.root); }
  }
  dispose() {
    const g = this.g, A = g.app.main; if (this.lead && !this._kept && this.cars.some(r => r.wrecked)) { this.memory(A.save.rivals || (A.save.rivals = {})); A.persist(); }      // (left before the finish: they remember that too)
    if (this.pair) { const H = this.pair.split.heat, k = this.pair.n - 1; if (H[k] === this) H[k] = null; }
    for (const r of this.cars) { g.scene.remove(r.tag); r.tag.material.map.dispose(); r.tag.material.dispose(); g.scene.remove(r.model.root); r.model.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); r.model.dispose && r.model.dispose(); if (r.far) { g.scene.remove(r.far.root); r.far.dispose(); } }
    this.removeGate?.();
    this.cars = [];
  }
}
