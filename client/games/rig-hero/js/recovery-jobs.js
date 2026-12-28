// Recovery jobs (owner, 2026-12-24: "recovery jobs sounds like fun. Let's have that be a game mode"). A few rigs are
// stuck beside the trail. Drive to each one, hook up the tow strap or your winch, and pull it clear for a score.
// Nothing breaks and nothing is damaged: a job is only ever harder or easier to pull.
//
// The stuck rig is a real second rig in the same physics as yours. The ground holds it (`Vehicle.mire`) with a share of
// its weight that fades as it is dragged out of its hole, so what gets it out is what would on a trail: grip, low
// range, lockers, a run at the strap, or the winch with your brakes on.
//
// Split screen: the two drivers have the same calls and one score (`crew`, kept by js/split.js). There is one stuck rig, in
// player 1's game (`Stranded`); player 2's game has a `Stranded` with that one as its `real`, which draws it and holds
// player 2's own line to it. So either can pull it out, or both at once: it feels both lines. Player 1's game moves it, or
// player 2's while player 1's stands still (`_mine`), and only that one counts the time and sees when it is out.
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { RIGS, RIG } from "./rigs.js";
import { SURFACES, SAND, MUD, SNOW, ROCK } from "./surfaces.js";
import { touch } from "./contact.js";
import { STRAP_REACH } from "./convoy.js";
import { WINCH_REACH, needsExtension } from "./aim.js";
import { Spotter } from "./scenery.js";
import { Grime } from "./grime.js";

export const HOLD = [0.45, 0.62, 0.8];     // how much of its own weight holds a stuck rig, by job level 1 to 3
// How hard the ground holds this one. The same job is as hard on slick mud as on grippy rock: the hold goes by the grip
// the trail gives the rig that has to pull, and a light puller is never asked for more than it could ever do.
export function holdOf(level, mu, puller, stuck) { return HOLD[level - 1] * Math.max(0.5, Math.min(1.6, mu / 0.74)) ** 1.5 * Math.min(1, 1.3 * puller / stuck); }
export const HOLE = 5.5;                  // metres it has to be dragged before the ground lets go
const SPAWN_AT = 260, WAKE = 140;         // the rig is set down when you are this close along the trail, and its physics runs inside this range
const ARRIVE = 28;
const BASE = 500, QUICK = 400, QUICK_SECS = 120, HEAVY_CAP = 300, FIRST_PULL = 150, RESET_COST = 100;
const LOOSEN = 0.03;      // how much of its hold a stuck rig loses each second under a line that is pulling hard
const SHARE = 0.25;       // two drivers: how much of a line's pull waiting to be felt the stuck rig takes in one step (each game takes its steps a few at a time)
const IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };

const far = (m, km) => km ? (m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 10) * 10 + " m") : (m >= 320 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft");
// How many jobs a trail of this length gets.
export const jobCount = L => L < 700 ? 1 : L < 2200 ? 2 : L < 9000 ? 3 : L < 20000 ? 4 : 5;

// Where the jobs are along the trail: one in each equal share of it, clear of the named obstacles.
export function jobSpots(world, rnd) {
  const L = world.length, n = jobCount(L), a = Math.min(140, L * 0.25), b = L - Math.min(70, L * 0.15), out = [];
  for (let i = 0; i < n; i++) {
    let s = a + (b - a) * (i + 0.25 + 0.5 * rnd()) / n;
    for (const o of world.obstacles) if (s > o.s0 - 30 && s < o.s1 + 30) s = o.s1 + 40;
    if (out.length && s < out[out.length - 1] + 90) s = out[out.length - 1] + 90;
    if (s < b + 30) out.push(s);
  }
  return out;
}

// What one finished job pays. t: seconds from pulling up to pulled clear.
export function jobScore(level, t, puller, stuck, hooks, resets) {
  const base = BASE * level, quick = Math.round(Math.max(0, 1 - t / QUICK_SECS) * QUICK / 10) * 10;
  const heavy = Math.min(HEAVY_CAP, Math.round(Math.max(0, stuck / puller - 1) * 100) * 10);
  const first = hooks <= 1 ? FIRST_PULL : 0, lost = resets * RESET_COST;
  return { base, quick, heavy, first, lost, total: Math.max(100, base + quick + heavy + first - lost) };
}

// The stuck rig. It fills the game's convoy slot, so the Strap key, the strap you see and the rigs' shoving apart all
// work as they do with a convoy rig.
class Stranded {
  // real: the stuck rig itself, where this is the other driver's view of it (split screen)
  constructor(jobs, job, asset, real = null) {
    const g = this.g = jobs.g; this.jobs = jobs; this.job = job; this.rig = RIG[job.rig.id]; this.w = g.world; this.isJob = true; this.real = real; this.end = real ? "strap2" : "strap"; this.over = 0;
    this.veh = real ? real.veh : new Vehicle(this.rig, new Set(), this.w, { rockMu: this.w.meta.biome === "slickrock" ? 1.16 : 1 }); if (!real) this.veh.rain = g.rain;
    this.model = buildRig(this.rig, this.veh, new Set(), asset); g.scene.add(this.model.root);
    if (g._grimeCols) { this.grime = new Grime(this.model, this.veh, g._grimeCols[0], g._grimeCols[1]); }
    this.mode = "job"; this.strap = false; this.pulling = false; this.winched = false; this.inp = IDLE; this.s = job.s; this.downT = 0; this.free = !!real && real.free;
    this._a = [0, 0, 0]; this._b = [0, 0, 0];
    if (!real) this.set();
  }
  // Down in its hole, as it was found.
  set() {
    const j = this.job, v = this.veh, J = this.jobs, m = J.mate && J.mate.c; this.unstrap(); this.unwinch(); if (m && m.real === this) { m.unstrap(); m.unwinch(); }
    v.place(j.x, j.z, j.hd); v.tc = "4H"; v.mire = { x: j.x, z: j.z, r: HOLE, k: holdOf(j.level, j.mu, J.mate ? Math.min(this.g.veh.mass, J.mate.g.veh.mass) : this.g.veh.mass, v.mass), sink: j.sink, f: 1 };
    for (let i = 0; i < 120; i++) v.step(1 / 60, IDLE);
    v.events.length = 0; this.downT = 0; this.free = false;
  }
  place() { this.unstrap(); }                      // the game puts a convoy rig back beside you after a reset; this one stays where it is stuck
  // Which end of each rig faces the other.
  _ends() {
    const me = this.g.veh, v = this.veh, dx = v.p[0] - me.p[0], dz = v.p[2] - me.p[2];
    return [dx * -me.m[6] + dz * -me.m[8] >= 0 ? 1 : -1, dx * -v.m[6] + dz * -v.m[8] <= 0 ? 1 : -1];
  }
  strapOn() {
    const me = this.g.veh, v = this.veh, [e1, e2] = this._ends(), a = me.hook(e1, this._a), b = v.hook(e2, this._b);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d > STRAP_REACH) return d;
    if (this.winched) { me.winch = null; this.unwinch(); }
    const len = Math.max(3, d + 0.3);
    me.strap = { ax: b[0], ay: b[1], az: b[2], len, end: e1, tension: 0 };
    v[this.end] = { ax: a[0], ay: a[1], az: a[2], len, end: e2, tension: 0 }; this.over = 0;
    this.strap = true; this.pulling = false; this.jobs.hooked();
    return 0;
  }
  unstrap() { if (!this.strap) return; this.strap = false; this.veh[this.end] = null; if (this.g.veh) this.g.veh.strap = null; }
  // Your winch line run to the stuck rig instead of to the ground. Returns a line for the HUD if it cannot be done.
  winchOn() {
    const me = this.g.veh, v = this.veh, [e1, e2] = this._ends(), a = me.hook(e1, this._a), b = v.hook(e2, this._b);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d > WINCH_REACH) return "Too far: the line reaches " + this.g._len(WINCH_REACH) + ". Get closer.";
    if (d < HOLE + 3.5) return "Too close: the line needs room to pull. Back off to " + this.g._len(HOLE + 6) + " or more.";
    this.unstrap();
    me.winch = { ax: b[0], ay: b[1], az: b[2], len: Math.max(1.5, d - 0.1), pull: true, auto: true, end: e1, tension: 0, dist: d, rig: true, ext: needsExtension(d) };
    v[this.end] = { ax: a[0], ay: a[1], az: a[2], len: me.winch.len, end: e2, tension: 0 }; this.over = 0;
    this.winched = true; this.jobs.hooked();
    return "";
  }
  unwinch() { if (!this.winched) return; this.winched = false; this.veh[this.end] = null; }
  // The driver in the stuck rig: off the brakes once a line is on, steering the way it is being pulled and helping a little.
  _drive() {
    const v = this.veh, s1 = v.strap, s2 = v.strap2, st = s1 && s2 ? (s2.tension > s1.tension ? s2 : s1) : s1 || s2;
    if (!st) return IDLE;
    if (this.free) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false };
    const fwd = st.end > 0;                          // pulled by the nose: forwards; by the tail: backwards
    let err = Math.atan2(st.ax - v.p[0], -(st.az - v.p[2])) - v.heading() - (fwd ? 0 : Math.PI); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const help = st.tension > 500 ? 0.18 : 0;
    return { drive: fwd ? help : -help, brake: 0, steer: Math.max(-1, Math.min(1, err * 1.6 * (fwd ? 1 : -1))), reverse: !fwd, handbrake: false };
  }
  // One line, one tension: it is worked out at your end, with the speed of both ends in it, and the stuck rig feels exactly
  // what your rig felt, the other way. (Two ends working it out apart would make pull out of nothing.)
  _line(L, a, b, dt) {
    const v = this.veh, st = v[this.end], d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
    L.ax = b[0]; L.ay = b[1]; L.az = b[2]; st.ax = a[0]; st.ay = a[1]; st.az = a[2];
    L.vr = -(v.v[0] * (a[0] - b[0]) + v.v[1] * (a[1] - b[1]) + v.v[2] * (a[2] - b[2])) / d;
    if (this.jobs.pair) this.over += L.imp || 0; else st.give = (L.imp || 0) / dt; L.imp = 0;
  }
  step(dt) {
    const v = this.veh, me = this.g.veh; let note = null;
    if (this.strap) {
      const a = me.hook(me.strap.end, this._a), b = v.hook(v[this.end].end, this._b);
      this._line(me.strap, a, b, dt);
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > me.strap.len + 5) { this.unstrap(); note = "The strap came off."; }
    } else if (this.winched) {
      const wn = me.winch;
      if (!wn || !wn.rig) this.unwinch();
      else { const a = me.hook(wn.end, this._a), b = v.hook(v[this.end].end, this._b); this._line(wn, a, b, dt); }
    }
    const hit = touch(me, v); if (hit > 1.5) me._hit((hit - 1.5) * 3, "rig");
    return this.jobs._mine() && (this.real || this)._move(dt) || note;
  }
  // The stuck rig itself, one step on: by whichever game moves it.
  _move(dt) {
    const v = this.veh, J = this.jobs; let note = null;
    if (!J._near(v.p[0], v.p[2], WAKE) && !v.strap && !v.strap2) return null;      // nobody near: it just sits
    if (J.pair) for (const c of [this, J.mate && J.mate.c]) if (c && v[c.end]) { const k = c.over * SHARE; c.over -= k; v[c.end].give = k / dt; }
    this.inp = !J.pair && (this.g.done || this.g.busy > 0) ? IDLE : this._drive();
    v.step(dt, this.inp); v.events.length = 0;
    // rolled, or lost: back in its hole if it was still stuck, upright where it stands if it was already out
    this.downT = v.upY < 0.35 ? this.downT + dt : 0;
    if (!isFinite(v.p[0] + v.p[1] + v.p[2]) || this.downT > 4) {
      if (this.free && isFinite(v.p[0] + v.p[2])) { const x = v.p[0], z = v.p[2], hd = v.heading(); v.place(x, z, hd); this.downT = 0; }
      else { this.set(); note = this.rig.name + " is back where it was stuck."; }
    }
    return note;
  }
  sync() { this.model.sync((this.real || this).inp); }
  dispose() { this.unstrap(); this.unwinch(); if (this.g.convoy === this) this.g.convoy = null; if (this.g.veh) { this.g.veh.push = null; if (this.g.veh.winch && this.g.veh.winch.rig) this.g.veh.winch = null; } this.g.scene.remove(this.model.root); if (this.model.dispose) this.model.dispose(); }
}

export class Jobs {
  constructor(game) {
    const g = this.g = game, w = g.world, seat = this.pair = g.app.seat || null, had = seat && seat.split.crew;
    this.lead = !seat || seat.n === 1; this.c = null; this.loading = null; this._ready = null; this.endT = 0; this.reach = false; this.wantT = 0;
    // split screen: the calls the two are on already, or a new set when there is none or it is finished
    if (had && had.trail === g.trailId && had.i < had.list.length) this.crew = had; else { this.crew = { trail: g.trailId, i: 0, total: 0, list: [], jobs: [null, null] }; if (seat) seat.split.crew = this.crew; this._calls(); }
    if (seat) this.crew.jobs[seat.n - 1] = this;
    // a marker over the stuck rig, so it can be found from a distance
    const m = this.mark = new THREE.Group(); m.visible = false;
    m.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#f0a020", fog: false })));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 26, 6).translate(0, 13.6, 0), new THREE.MeshBasicMaterial({ color: "#f0a020", transparent: true, opacity: 0.45, fog: false, depthWrite: false })); m.add(beam);
    g.scene.add(m);
    // its driver, out of the rig and waving you down (the figure is the Spotter's)
    this.who = new Spotter(g.scene, w); this.who.g.visible = false; this.waveT = 0;
  }
  get list() { return this.crew.list; } set list(l) { this.crew.list = l; }
  get i() { return this.crew.i; } set i(n) { this.crew.i = n; }
  get total() { return this.crew.total; } set total(n) { this.crew.total = n; }
  // Split screen: the other driver's side of it, while their game is there.
  get mate() { const m = this.pair && this.crew.jobs[2 - this.pair.n]; return m && !m.g.gone && m.g.veh && m.g.hud ? m : null; }
  get all() { const m = this.mate; return m ? [this, m] : [this]; }
  get live() { const g = this.g; return g.running && !g.paused && !g.gone; }
  // Is this the game that moves the stuck rig and keeps the count?
  _mine() { if (this.lead) return true; const m = this.mate; return !!m && !m.live; }
  _near(x, z, r) { return this.all.some(q => Math.hypot(q.g.veh.p[0] - x, q.g.veh.p[2] - z) <= r); }
  // Draw up the calls: where, who and how hard.
  _calls() {
    const g = this.g, w = g.world, seed = +g.app.params.get("seed"), M = this.pair && this.pair.mate.picked;
    let x = seed || (Math.random() * 2 ** 31) | 0 || 1; const rnd = this.rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; };
    // who is stuck: real off-road rigs, never your own, no two the same on one trail
    const pool = RIGS.filter(r => !r.off && !r.more && !r.pod && r.id !== g.rig.id && !(M && r.id === M.rig)), want = g.app.params.get("stuck");
    if (RIG[want]) { const k = pool.indexOf(RIG[want]); if (k >= 0) pool.splice(k, 1); }      // picked by the link: not drawn a second time
    this.list = jobSpots(w, rnd).map((s, i, all) => {
      const rig = (i === 0 && RIG[want]) || pool.splice(Math.floor(rnd() * pool.length), 1)[0] || RIG["jeep-wrangler-jl"];
      return { s, rig, level: Math.min(3, 1 + Math.round(i * 2 / Math.max(1, all.length - 1)) + (all.length === 1 ? 1 : 0)), state: "", t: 0, hooks: 0, resets: 0, pulled: 0, side: rnd() < 0.5 ? -1 : 1, turn: (rnd() - 0.5) * 0.9, score: null };
    });
  }
  get job() { return this.list[this.i] || null; }
  // Is the stuck rig (or the one just pulled out) hooked on, or still right there, behind yours?
  behind() {
    const c = this.c, me = this.g.veh; if (!c || !(c.strap || c.winched || (c.free && this.endT > 0))) return false;
    return (c.veh.p[0] - me.p[0]) * -me.m[6] + (c.veh.p[2] - me.p[2]) * -me.m[8] < 0;
  }
  // Find the place beside the trail where this job's rig is stuck, on the ground as it really is there.
  _site(j) {
    const w = this.g.world, o = w.pathAt(j.s, {}), nx = -o.hz, nz = o.hx, y0 = w.height(o.x, o.z); let best = null;
    for (const sd of [j.side, -j.side]) for (const lat of [5, 6.5, 4, 8, 3, 2]) {
      const x = o.x + nx * lat * sd, z = o.z + nz * lat * sd; if (!w.nearTile(x, z)) continue;
      const y = w.height(x, z), sf = w.surface(x, z), soft = sf === SAND || sf === MUD || sf === SNOW;
      if (w.waterDepth(x, z, y) > 0.25 || Math.abs(y - y0) > 1.8) continue;
      // how steep the ground is under a rig-sized patch: a stuck rig must not sit where it would slide off
      let lo = y, hi = y; for (let q = 0; q < 8; q++) { const h = w.height(x + Math.cos(q * 0.785) * 2.2, z + Math.sin(q * 0.785) * 2.2); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const steep = hi - lo; if (steep > 1.7) continue;
      let tree = false; const a = w.trees && w.trees.get(w.nearTile(x, z)); if (a) for (let k = 0; k < a.length; k += 4) if (Math.hypot(a[k] - x, a[k + 1] - z) < 3.2 + a[k + 2]) tree = true;
      if (tree) continue;
      const cost = steep * 1.2 + Math.abs(y - y0) - (soft ? 1.5 : 0) - (y < y0 ? 0.3 : 0) + (sd === j.side ? 0 : 0.2) + Math.abs(lat - 5) * 0.1;
      if (!best || cost < best.cost) best = { x, z, sf, soft, cost, sd };
    }
    if (!best) best = { x: o.x + nx * 3.5 * j.side, z: o.z + nz * 3.5 * j.side, sf: w.surface(o.x, o.z), soft: false, sd: j.side };
    j.x = best.x; j.z = best.z; j.hd = Math.atan2(o.hx, -o.hz) + best.sd * (0.3 + Math.abs(j.turn));      // nose turned off the trail, the way it slid
    j.mu = SURFACES[w.surface(o.x, o.z)].mu * (w.meta.biome === "slickrock" ? 1.16 : 1);
    j.sink = best.soft ? 0.2 : best.sf === ROCK ? 0.03 : 0.11;
    j.what = best.sf === SAND ? "buried in sand" : best.sf === MUD ? "bogged in mud" : best.sf === SNOW ? "sunk in snow" : best.sf === ROCK ? "hung up on rock" : "stuck in a rut";
    // the driver stands on the trail side of the rig
    j.px = best.x - nx * best.sd * 2.6 + o.hx * 1.5; j.pz = best.z - nz * best.sd * 2.6 + o.hz * 1.5;
  }
  _load(j) {
    if (this.loading === j) return; this.loading = j;
    loadRig(RIG[j.rig.id]).then(asset => {
      if (this.g.gone || this.loading !== j || this.job !== j && !this.pair) return;
      this._ready = asset;
    }).catch(e => { console.error(e); if (this.lead && this.loading === j && this.job === j) { this.loading = null; this.i++; for (const q of this.all) q.endT = 0.1; } });      // a model that will not load: that call is dropped
  }
  // Set the rig down once the ground is in, under it and at every other place `_site` looks at beside the trail.
  // `by`: whose game picks the place, the one that is there (split screen: the trees in the way are known only where they are drawn).
  _spawn(j, by = this) {
    const w = this.g.world, o = w.pathAt(j.s, {}); let ok = true; for (const x of new Set([w, by.g.world])) if (!x.groundIn(o.x, o.z)) ok = false; if (!ok) return;
    by._site(j);
    if (this.c) this.c.dispose();
    this.c = new Stranded(this, j, this._ready); if (!this.pair) this.g.convoy = this.c; this._ready = null; this.loading = null; j.state = "wait";
    this._show(j);
  }
  _show(j) { const w = this.g.world; this.who.g.position.set(j.px, w.height(j.px, j.pz), j.pz); this.who.g.visible = j.state === "wait" || j.state === "there"; this.g.hud.sync(); }
  // Split screen, player 2: a view of the rig that stands in player 1's game, and none when there is none.
  _view() {
    const m = this.mate, r = m && m.c; if (this.c && this.c.real !== r) { this.c.dispose(); this.c = null; this.g.hud.sync(); }
    if (!r || this.c || r.job !== this.job && !r.free) return; if (!this._ready || this.loading !== r.job) return this._load(r.job);
    this.c = new Stranded(this, r.job, this._ready, r); this._ready = null; this.loading = null; this._show(r.job);
  }
  hooked() { const j = this.job; if (!j || j.state === "done") return; const m = this.mate, two = !!(m && m.c && (m.c.strap || m.c.winched)); if (!two) j.hooks++; else m.g.hud.say(this.pair.name + " is on it too. Pull the same way.", 4); if (j.state === "wait") this._arrive(j); j.state = "pull"; for (const q of this.all) q.who.g.visible = false; }      // (a second line on it is help, not another try)
  // Both lines off this driver's own rig: it is about to be set down somewhere else.
  unhook() { const c = this.c; if (c) { c.unstrap(); c.unwinch(); } }
  onReset() { const j = this.job; if (j && (j.state === "there" || j.state === "pull")) j.resets++; }
  _arrive(j) {
    j.state = "there"; const g = this.g, m = this.mate; if (m) m.g.hud.say(this.pair.name + " is at the " + j.rig.name + ".", 4);
    g.hud.flash(j.rig.name, j.what);
    g.hud.say("Stop within " + g._len(STRAP_REACH) + " and hook the Strap" + (g.gear.has("winch") ? (document.body.classList.contains("keys") ? ", or face it and press Winch, then Space" : ", or press Winch and tap the rig") : "") + ". Then pull it clear.", 6);
  }
  _done(j) {
    // whoever had a line on it pulled it out: two of them share the weight, so a heavy rig pays them less for that
    const all = this.all, on = all.filter(q => q.c && (q.c.strap || q.c.winched)), by = on.length ? on : [this], stuck = this.c.veh, viaWinch = by.every(q => q.c && q.c.winched); stuck.mire = null;
    for (const q of all) if (q.c) { q.c.free = true; if (q.c.winched) { q.g.veh.winch = null; q.c.unwinch(); } q.c.unstrap(); }
    j.state = "done"; j.score = jobScore(j.level, j.t, by.reduce((a, q) => a + q.g.veh.mass, 0), stuck.mass, j.hooks, j.resets); j.how = viaWinch ? "winch" : "strap"; j.by = !this.pair ? "" : by.length > 1 ? "together" : "by " + by[0].pair.name; this.total += j.score.total;
    this.i++;
    for (const q of all) { const g = q.g; g.sound.click(); g.hud.flash(j.rig.name + " is out", "+" + j.score.total.toLocaleString("en-US") + (j.by ? " " + j.by : "") + " · " + this.total.toLocaleString("en-US") + " so far"); q.endT = 3.2; q.reach = false; g.hud.sync(); }
  }
  // Skip the plain driving: set down a little short of the job.
  skipTo() {
    const g = this.g, j = this.job; if (!j) { g.hud.say("Every job is done."); return true; }
    if (Math.abs(g.s - (j.s - 24)) < 45 && j.state) { g.hud.say(j.rig.name + " is right here."); return true; }
    if (g.convoy && g.convoy.strap) g.convoy.unstrap(true);
    // the ground there may still be loading: set the rig down again once it is in, so it never stands on the coarse map
    let at = Math.max(0, j.s - 24); const w = g.world, o = w.pathAt(at, {}), m = this.mate; if (m) for (let k = 0; k < 4 && Math.hypot(m.g.veh.p[0] - o.x, m.g.veh.p[2] - o.z) < 9; k++) { at = at >= 11 ? at - 11 : at + 11; w.pathAt(at, o); }      // (not on top of the other driver)
    const bare = !w.nearTile(o.x, o.z);
    g._spawn(at); this.land = bare ? { j, at, x: o.x, z: o.z } : null; if (bare) w.want(at).catch(e => console.error(e));
    g.hud.sync(); g.hud.say("Set down just short of the " + j.rig.name + ".", 3); g._click();
    return true;
  }
  // Winch aiming: a tap on or beside the stuck rig hooks the line to it. True when the tap was for the rig.
  aim(ray) {
    const c = this.c, j = this.job; if (!c || !j || c.job !== j || c.free) return false;
    const p = c.veh.p, o = ray.origin, d = ray.direction, t = Math.max(0, (p[0] - o.x) * d.x + (p[1] - o.y) * d.y + (p[2] - o.z) * d.z);
    if (Math.hypot(o.x + d.x * t - p[0], o.y + d.y * t - p[1], o.z + d.z * t - p[2]) > 2.6) return false;
    const g = this.g, no = c.winchOn();
    if (no) { g.hud.say(no); return true; }
    g.aim = false; g.hud.say("Winch hooked to the " + c.rig.name + (g.veh.winch.ext ? ", with the extension rope on" : "") + ". Hold the brake and let it pull. Pull in stops and starts the winch.", 6); g._click();
    return true;
  }
  // The line on the trail box, and how far along the pull is.
  line(km) {
    const j = this.job, g = this.g; if (!j) return "All " + this.list.length + " jobs done · " + this.total.toLocaleString("en-US");
    const head = "Job " + (this.i + 1) + "/" + this.list.length + " · " + j.rig.name;
    if (j.state === "pull" || j.state === "there") return "▶ " + j.rig.name + " · " + (j.state === "pull" ? "pulled " + Math.round(Math.min(1, j.pulled / HOLE) * 100) + "%" : j.what);
    const d = j.s - g.s; if (Math.abs(d) < 60) return "▶ " + head;
    return head + " · " + far(Math.abs(d), km) + (d < 0 ? " back" : "");
  }
  update(dt) {
    const g = this.g, j = this.job, me = g.veh;
    if (this.endT > 0 && (this.endT -= dt) <= 0) {
      if (!j) { if (!g.done) g._finish(); return; }
      else g.hud.say("Next call: " + j.rig.name + ", " + far(Math.abs(j.s - g.s), g.settings.units === "km") + (j.s < g.s ? " back down the trail." : " up the trail."), 5);
    }
    if (!j || g.done) { this.mark.visible = false; return; }
    if (this.land && g.world.groundIn(this.land.x, this.land.z, 4)) { const l = this.land; this.land = null; if (l.j === j && Math.abs(g.s - l.at) < 12) g._spawn(l.at); }
    // bring the next rig in: its model first, then the rig itself once you are near and the last one is out of sight
    const mine = this._mine(), L = this.lead ? this : this.mate;
    if (!this.lead) this._view();
    if (!j.state) {
      if (mine) { if (!L._ready) L._load(j); else { const by = this.all.find(q => Math.abs(j.s - q.g.s) < SPAWN_AT); if (by && (!L.c || Math.hypot(L.c.veh.p[0] - by.g.veh.p[0], L.c.veh.p[2] - by.g.veh.p[2]) > 70)) L._spawn(j, by); } }
      this.mark.visible = false; return;
    }
    const c = this.c; if (!c || c.job !== j) { this.mark.visible = false; return; }      // (split screen: the view of it is still coming)
    if (this.pair && this.lead && (this.wantT -= dt) <= 0) { this.wantT = 1; g.world.groundIn(c.veh.p[0], c.veh.p[2], 40); }      // the other driver may be at it far from here: the ground it stands on is this game's
    const v = c.veh, d = Math.hypot(v.p[0] - me.p[0], v.p[2] - me.p[2]);
    if (j.state === "wait" && d < ARRIVE) this._arrive(j);
    if (mine && (j.state === "there" || j.state === "pull")) j.t += dt;
    j.pulled = Math.hypot(v.p[0] - j.x, v.p[2] - j.z);
    if (j.state === "pull" && j.pulled > HOLE + 0.4 && v.upY > 0.6) return mine ? this._done(j) : undefined;
    // the Strap key shows only when the rig is in reach
    const reach = d < STRAP_REACH + 10; if (reach !== this.reach) { this.reach = reach; g.hud.sync(); }
    // a pull that is going nowhere gets a pointer, as a spotter would give it
    if (j.state === "pull" && (c.strap || c.winched)) {
      const T = c.strap ? me.strap.tension : me.winch ? me.winch.tension : 0, moving = Math.hypot(v.v[0], v.v[2]) > 0.15;
      this.hardT = T > 2000 && !moving ? (this.hardT || 0) + dt : 0;
      if (T > 2000 && !moving && v.mire) v.mire.k *= 1 - LOOSEN * dt;      // keep pulling and it works loose, so no job is a dead end
      if (this.hardT > 4 && g.hintCool <= 0) {
        const touch = g.hud.fingers, K = k => touch ? "" : " (" + k + ")";
        const msg = c.winched ? (g.inp && g.inp.brake < 0.3 && me.speed > 0.2 ? "Your rig is being dragged to it. Hold the brake." : !me.winch.double ? "The winch has stalled. Try the 2x line." : "Still stuck. Get your rig onto ground with more grip and winch again.")
          : me.tc !== "4L" && me.kit.ranges.indexOf("4L") >= 0 ? "It isn't coming. Stop and shift to 4L" + K("3") + " for the pulling force." : !me.rearLock && me.canLock(false) ? "Wheels spinning. Lock the rear axle" + K("R") + "." : !me.frontLock && me.canLock(true) ? "Lock the front axle too" + K("F") + "." : me.pressure < 2 ? "Air the tyres down" + K("T") + " for more grip." : "Back up for slack and take a gentle run at the strap.";
        g.hud.say(msg, 5); g.hintCool = 7; this.hardT = 0;
      }
    }
    // the marker, and the driver waving until a line is on
    const show = d > 16 && j.state !== "pull"; this.mark.visible = show;
    if (show) { this.mark.position.set(v.p[0], v.p[1] + 3.4 + Math.sin(g.clock * 2.2 + this.waveT) * 0.18, v.p[2]); this.mark.rotation.y += dt * 1.5; }
    if (this.who.g.visible) { this.waveT += dt; const A = this.who.arms; this.who.g.rotation.y = Math.atan2(me.p[0] - j.px, me.p[2] - j.pz); if (A) { A[1].rotation.z = 2.5 + Math.sin(this.waveT * 7) * 0.45; A[0].rotation.z = 0; } }
  }
  result() { return { total: this.total, pair: !!this.pair, jobs: this.list.map(j => ({ rig: j.rig.id, what: j.what || "", level: j.level, done: j.state === "done", t: Math.round(j.t), how: j.how || "", by: j.by || "", score: j.score })) }; }
  // Changing rig mid-run: the jobs done stay done, the one in hand starts again.
  snapshot() { return { i: this.i, total: this.total, list: this.list.map(j => ({ s: j.s, rig: j.rig.id, level: j.level, side: j.side, turn: j.turn, done: j.state === "done", t: j.t, how: j.how, what: j.what, score: j.score })) }; }
  resume(k) {
    if (!k || !k.list || this.pair) return; if (this.c) { this.c.dispose(); this.c = this.g.convoy = null; }      // (two drivers: the calls were never put away)
    this.list = k.list.map(q => ({ s: q.s, rig: RIG[q.rig] || RIG["jeep-wrangler-jl"], level: q.level, side: q.side, turn: q.turn, state: q.done ? "done" : "", t: q.done ? q.t : 0, hooks: 0, resets: 0, pulled: 0, how: q.how, what: q.what, score: q.done ? q.score : null }));
    this.i = k.i; this.total = k.total; this.loading = null; this._ready = null; this.who.g.visible = false;
  }
  dispose() {
    // two drivers, and player 1's game goes (another rig, a restart): the call in hand starts again when it is back
    if (this.pair && this.crew.jobs[this.pair.n - 1] === this) { this.crew.jobs[this.pair.n - 1] = null; const j = this.job; if (this.lead && j && this.c && this.c.job === j) { j.state = ""; j.t = j.hooks = j.resets = j.pulled = 0; } }
    if (this.c) this.c.dispose(); this.c = null; this.g.scene.remove(this.mark); if (this.who.dispose) this.who.dispose();
  }
}
