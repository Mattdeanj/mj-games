// Damage anywhere in the game (the owner, 2026-12-28: all the derby's damage as "a selectable option anywhere in the game that is
// normally off. But you can turn it on in the menu, and those same systems can fail, whether it's from machine guns and missiles
// and mines or whatever, or damage from the trail, or crashing into cars or walls or whatever"). The rules of what a hit breaks
// are the derby's (`Damage` in js/derby-core.js), and so is the bent metal (js/wreck.js). This decides what counts as a hit out
// here, and puts things right again.
//
//  - With the switch off there is no Harm (or, with friends, one that only shows theirs), and nothing in the physics is changed.
//  - Each rig driven in this game carries a `Hurt` (veh.harm). The physics tells it of anything solid it runs into (`bump`), of
//    rock under it, a hard landing or a drowned engine (js/physics.js), and of rigs it meets (js/contact.js).
//  - Everyday driving breaks nothing: a rig that touches rock at a walk, drops off a ledge it can take, or rubs a wall is only
//    scuffed. tests/harm.mjs drives whole trails to hold that.
//  - Repair: stop, and hold Repair. The driver gets out and works through what is broken, worst first and body panels last (the
//    owner: "the longer you hold it, the more it gets fixed"). Let go early and the rest stays broken. Zip Ties make it twice
//    as fast. Nothing else mends your rig (the owner, 2026-12-29: "stay with you until you repair it"): Back to trail, Retry, a skip, a
//    regroup or other cards from the Garage leave it as broken as it was. Another rig, a new drive, or the switch turned off starts whole.
//  - Computer rigs are hurt the same way. One that dies is patched up by its own driver after PATCH seconds.
//  - A demolition called on the spot (js/brawl.js) is this with everybody's switch on, and rules of its own for the time it lasts.
//  - With friends each game works out what happens to its own rig, by its own switch, and tells the others (HarmLink). The computer rigs of a demolition go the derby's way, by the game that drives them.
import { who, tell } from "./character.js";
import * as THREE from "../vendor/three.module.min.js";
import { Damage, PARTS, HELD, crash, ray, blasted, strike, local, turnIn, slashed } from "./derby-core.js";
import { HIT } from "./contact.js";
import { shoved } from "./coppersmith-combat.js";
import { DerbyLink } from "./derby-link.js";
import { Scrap, wreckReady } from "./wreck.js";
import { Fall } from "./batpod.js";
import { tally } from "./teams.js";
import { SAY, CORNERS, takeApart, diagram, paint, looks, shade, smoke, crunch } from "./damage-ui.js";

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const WALL = 0.6;            // what a thing that stands still does, for what a rig would do (as in the derby)
const AGAIN = 0.4;           // seconds in which two touches of the same thing are one hit, unless the second is much harder
const CHUNK = 24;            // a very hard hit lands in pieces of this size, so that metal already beaten flat lets the rest through
const UNDER = [2.4, 1.9];    // m/s the underside takes from rock without harm, and what the rest is worth
const GROUND = 1.6;          // m/s a bumper or a side takes from the ground
const LAND = [4.6, 5];       // m/s left when the springs run out: what a landing may have without harm, and what the rest is worth
const PATCH = 15;            // seconds
// Repair. Seconds: to get out, to get back in, to walk a metre; and for each job, all of it.
const OUT = 1.2, IN = 1, WALK = 1 / 3.5, TIME = { engine: 3, radiator: 1.6, gearbox: 2.4, wheel: 2, steering: 1.6, tire: 1.2, weapons: 1.4, panel: 0.8, body: 3.5 };
const KEPT = ["side", "engine", "gearbox", "rad", "arms", "steer", "heat", "wheels", "parts", "bias", "dead", "armsOut", "taken", "dent"];      // of a Damage, all that is not worked out from the rest
export const RUNS = 45;      // an engine or a gearbox above this drives; below it, it limps

const num = id => +String(id).replace(/\D/g, "") || 0;

// What a rig carries while it can be hurt. The physics calls these.
export class Hurt {
  constructor(harm, c) { this.h = harm; this.c = c; this.seen = new Map(); }
  get on() { return this.h.live && !this.h.still && !this.c.gone; }
  // The same crash, felt again a moment later?
  _again(key, vn) { const t = this.c.veh.time, e = this.seen.get(key); if (e && t - e.t < AGAIN && t >= e.t && vn < e.vn * 1.3) { return true; } if (this.seen.size > 40) this.seen.clear(); this.seen.set(key, { t, vn }); return false; }
  // Damage before armor, at a point and going a way, both in the rig's own axes.
  _land(dmg, at, dir, kind = "wall", by = null, wide = 1) { let got = 0; for (; dmg > 0.3; dmg -= CHUNK) got += this.c.dmg.take({ dmg: Math.min(CHUNK, dmg), kind, by, at, dir, wide }, this.c.veh.time); if (got > 0.5) this.h.felt(this.c, got); return got; }
  // From a point inside the body out to its side, against the way it was pushed.
  _side(at, dir) { const v = this.c.veh, w = v.rig.w / 2, l = v.L / 2; at[0] = clamp(at[0], -w, w); at[2] = clamp(at[2], -l, l); let t = 9; for (const [k, h] of [[0, w], [2, l]]) if (Math.abs(dir[k]) > 0.05) t = Math.min(t, (h + Math.sign(dir[k]) * at[k]) / Math.abs(dir[k])); at[0] -= dir[0] * t; at[2] -= dir[2] * t; return at; }
  // Into something that stands still: a wall, a tree, a rail, a rock face. vn: m/s into it; (rx, rz): where, from the middle; (nx, nz): the way out.
  solid(vn, rx, rz, nx, nz) {
    if (!this.on || vn < 1.3 || this._again("solid", vn)) return; const v = this.c.veh, m = v.m, dir = turnIn(v, nx, 0, nz, [0, 0, 0]); dir[1] = 0;
    this._land(crash(vn, v.mass, Infinity, 1) * WALL, this._side([m[0] * rx + m[6] * rz, 0.65 - v.cgH, m[2] * rx + m[8] * rz], dir), dir);
  }
  // Into another rig, or a car in the street. into: how much of the closing speed was ours, 0 to 1.
  met(vn, o, px, pz, nx, nz, into) {
    if (!this.on || vn < 1.3 || this._again(o, vn)) return; const v = this.c.veh, dir = turnIn(v, nx, 0, nz, [0, 0, 0]), M = o.mass || 1 / o.inv; dir[1] = 0;
    const by = this.h.who(o), B = this.h.brawl; if (B && !B.hurts(this.c, by)) return; if (B) B.touched(this.c, by, vn);
    const at = local(v, px, v.p[1], pz, [0, 0, 0]); at[1] = 0.65 - v.cgH; this._land(crash(vn, v.mass, M, into) * (B ? B.tired : 1), at, dir, "ram", by ? by.dmg : null, HIT.wide);
  }
  // Something came down on its roof.
  fell(vn, o, px, pz) { if (!this.on || vn < 1.5 || this._again(o, vn)) return; const by = this.h.who(o), B = this.h.brawl; if (B && !B.hurts(this.c, by)) return; const v = this.c.veh, at = local(v, px, v.p[1], pz, [0, 0, 0]); at[1] = v.rig.roof - v.cgH; this._land(crash(vn, v.mass, o.mass || 1 / o.inv, 0.5), at, [0, -1, 0], "ram", by ? by.dmg : null); }
  // Its body met the ground. kind: which part of it; vn: m/s into the ground; (x, y, z): where, in its own axes; n: the way out, in the world.
  ground(kind, vn, x, y, z, nx, ny, nz) {
    if (!this.on) return; const v = this.c.veh, low = kind === "belly" || kind === "rocker" || kind === "diff"; if (low) return this.under(vn, kind, x, z);
    const e = vn - (kind === "roof" ? 0.8 : GROUND); if (e <= 0 || this._again(kind + (x > 0) + (z > 0), e)) return; const dir = turnIn(v, nx, ny, nz, [0, 0, 0]);
    this._land(crash(e, v.mass, Infinity, 1) * WALL * (kind === "roof" ? v.cage ? 0.5 : 0.9 : 0.8), [x, y, z], dir);
  }
  // Rock against the underside: nothing to see, but the gearbox, the oil and the axles are down there. Skid plates are for this.
  under(vn, kind, x, z) {
    const e = vn - UNDER[0] * (this.c.veh.skid ? 1.5 : 1); if (!this.on || e <= 0 || this._again("under", e)) return; const D = this.c.dmg, d = UNDER[1] * Math.pow(e, 1.5) * (this.c.veh.skid ? 0.4 : 1) / D.shrug;
    D.taken += d; const eng = D.eng === "floor" || (z < 0) === (D.eng === "front"); D.gearbox -= d * (kind === "rocker" ? 0.4 : 0.85); D.engine -= d * (eng ? 0.4 : 0.1); if (kind === "belly" && eng && D.rad > 0 && D.eng !== "floor") { D.rad -= d * 0.5; if (D.rad <= 0) D._fail("radiator"); } this._check(); this.h.felt(this.c, d);
  }
  // Wheel i has used up its springs and hits the stop, still going down at vn (the springs know no more than 6; past that, how fast the rig was coming down).
  land(i, vn) { const e = (vn > 5.9 ? Math.max(vn, this.down * 0.8) : vn) - LAND[0]; if (!this.on || e <= 0 || this._again("land" + i, e)) return; const D = this.c.dmg, d = LAND[1] * Math.pow(e, 1.4) / Math.max(0.8, D.shrug); D.taken += d * 0.3; D.wheel(i, d * D.pop, null); if (i < 2 && !D.tracks) D.bend(d * 0.45, i ? 1 : -1); this._check(); this.h.felt(this.c, d * 0.4); }
  water() { if (!this.on) return; const D = this.c.dmg; D.engine -= 14; D.taken += 14; this._check(); }
  _check() { const D = this.c.dmg; D._apply(); if (D.engine <= 0) D.kill("Engine dead"); else if (D.gearbox <= 0) D.kill("Gearbox dead"); }
  // What the driver asks for, as the rig can still do it. Each step of the physics.
  drive(inp, dt) {
    const D = this.c.dmg, v = this.c.veh, sink = -(v.v[0] * v.m[3] + v.v[1] * v.m[4] + v.v[2] * v.m[5]); this.down = Math.max(sink, (this.down || 0) - 30 * dt); if (!this.h.live || this.c.gone || D.taken <= 0) return inp; if (!this.h.still) D.step(dt, inp.drive || 0); if (!D.dead) return D.drive(inp);
    v.stalled = Math.max(v.stalled, 0.5); return { drive: 0, brake: v.speed < 2.5 ? 1 : Math.max(0.25, inp.brake || 0), steer: (inp.steer || 0) * 0.4, reverse: false, handbrake: v.speed < 1 };
  }
}

// ---------------------------------------------------------------- the jobs of a repair, in the order they are done
// Each: { id, name, secs, at: where the hands are, stand: where the feet are, pose, set(p): p of the way there, done() }
export function jobsOf(c) {
  const D = c.dmg, v = c.veh, r = v.rig, W = r.w / 2, Y = y => y - v.cgH, o = [], less = x => x < 99.5, aside = 0.5, nose = v.noseZ != null ? v.noseZ : -v.L / 2, tail = v.tailZ != null ? v.tailZ : v.L / 2;
  const from = (get, put) => { let a = null; return p => { if (a == null) a = Math.max(0, get()); put(a + (100 - a) * p); }; };
  const add = (id, name, share, at, stand, pose, set, done) => o.push({ id, name, secs: TIME[id] * (0.35 + 0.65 * clamp(share, 0, 1)), at, stand, pose, set: set || (() => {}), done: done || (() => {}) }), lost = x => 1 - Math.max(0, x) / 100;
  if (r.beast) { if (less(D.engine)) add("engine", "Wounds", lost(D.engine), [W, Y((r.belt || 1) * 0.7), 0], [W + aside, 0], "stand", from(() => D.engine, x => { D.engine = x; })); for (let i = 0; i < v.tracks.feet.length; i++) if (less(D.wheels[i])) add(D.wheels[i] <= 0 ? "wheel" : "tire", (i % 2 ? "Right" : "Left") + (v.tracks.feet.length > 2 ? i > 1 ? " back leg" : " front leg" : " leg"), lost(D.wheels[i]), [(i % 2 ? 1 : -1) * W, Y(0.5), 0], [(i % 2 ? 1 : -1) * (W + aside), 0], "crouch", null, () => { D.wheels[i] = 100; D.lame[i] = 0; v.tracks.thrown[i] = false; if (v.tracks.feet.length < 4) D.wheels[i + 2] = 100; }); for (const s in D.side) D.side[s] = Math.max(D.side[s], 90); o.drivable = o.length; return o; }
  const end = D.eng === "rear" ? [tail - 0.45, tail + aside] : D.eng === "floor" ? null : [nose + 0.45, nose - aside];
  if (less(D.engine)) add("engine", r.ev ? "Motors" : "Engine", lost(D.engine), end ? [0.2, Y((r.hood || 1) - 0.1), end[0]] : [W * 0.8, Y(0.45), 0], end ? [0.25, end[1]] : [W + aside, 0], end ? "stand" : "crouch", from(() => D.engine, x => { D.engine = x; }));
  if (less(D.rad) || D.heat > 0) { const h = D.heat; add("radiator", "Radiator", lost(D.rad), [-0.2, Y(0.7), nose + 0.15], [-0.25, nose - aside], "stand", (f => p => { f(p); D.heat = Math.min(D.heat, h * (1 - p)); })(from(() => D.rad, x => { D.rad = x; }))); }
  if (less(D.gearbox)) add("gearbox", r.ev ? "Drive units" : "Gearbox", lost(D.gearbox), [-(W - 0.2), Y(0.4), 0.2], [-(W + aside), 0.2], "crouch", from(() => D.gearbox, x => { D.gearbox = x; }));
  const wheel = i => { const w = v.wheels[i], s = Math.sign(w.lx); return [[s * (edge(v) - 0.05), Y(v.r), w.lz], [s * (edge(v) + aside), w.lz]]; }, thrown = D.tracks && v.tracks && v.tracks.thrown;
  for (let i = 0; i < 4; i++) if (D.wheels[i] <= 0) { if (D.tracks) { if (i < 2 && thrown && thrown[i]) add("wheel", r.tracks.rotor ? "Tail rotor" : (i ? "Right" : "Left") + (r.tracks.legs ? " leg" : " track"), 1, ...wheel(i), "crouch", null, () => { thrown[i] = false; D.wheels[i] = D.wheels[i + 2] = 100; }); } else add("wheel", CORNERS[i] + " wheel", 1, ...wheel(i), "crouch", null, () => c.mendWheel(i)); }
  o.drivable = o.length;      // (what is above has to work before it drives; what is below is comfort)
  if (D.steer > 1 || D.bias) add("steering", "Steering", D.bias ? 1 : D.steer / 26, ...(q => [[q[0][0] * 0.7, Y(v.r * 0.8), q[0][2]], q[1]])(wheel(D.bias > 0 ? 1 : 0)), "crouch", null, () => { D.steer = 0; D.bias = 0; if (c.wreck && c.wreck.bend) c.wreck.bend[0] = c.wreck.bend[1] = 0; });
  for (let i = 0; i < 4; i++) if (D.wheels[i] > 0 && less(D.wheels[i])) add("tire", CORNERS[i] + (D.tracks ? r.tracks.rotor ? " gear" : r.tracks.legs ? " hoof" : " rollers" : " tire"), D.wheels[i] <= 50 ? 1 : lost(D.wheels[i]), ...wheel(i), "crouch", null, () => c.mendWheel(i));
  if (c.arms && less(D.arms)) add("weapons", "Weapons", lost(D.arms), [0, Y(0.75), nose + 0.2], [0, nose - aside], "stand", from(() => D.arms, x => { D.arms = x; if (x >= 60) D.armsOut = false; })); else if (less(D.arms)) o.arms = true;
  for (const p of PARTS) if (D.parts[p.id] < 48) { const x = p.at[0], z = p.at[2], s = Math.abs(x) > 0.5; add("panel", p.name, D.parts[p.id] <= 0 ? 1 : 0.4, [x * W, Y(clamp((r.clr + r.roof) / 2 + p.at[1] * 0.6, 0.4, 1.2)), z * v.L / 2], s ? [x * (W + aside), z * v.L / 2] : [0, z < 0 ? nose - aside : tail + aside], p.id.startsWith("bumper") ? "crouch" : "stand", null, () => { D.parts[p.id] = 100; if (c.wreck) { c.wreck.mend(p.id); c.wreck.scrap.pick(v.p, false); } c.marks = c.marks.filter(e => e.id !== p.id); c.told({ t: "mend", id: p.id }); }); }
  let bent = 0; for (const s in D.side) bent = Math.max(bent, 1 - D.side[s] / (s === "rear" ? 115 : s === "left" || s === "right" ? 90 : 100));
  if (bent > 0.005 || c.marks.length || o.length) { const was = { ...D.side }; let k = 0; add("body", "Bodywork", bent * 1.4, [-W, Y((r.belt || 1) - 0.2), -0.3], [-(W + aside), -0.3], "stand", p => { for (const s in was) D.side[s] = was[s] + ((s === "rear" ? 115 : s === "left" || s === "right" ? 90 : 100) - was[s]) * p; if (c.wreck && (p - k > 0.12 || p >= 1)) { c.wreck.heal(Math.min(1, (p - k) / Math.max(1e-3, 1 - k))); k = p; } }, () => { D.dent = { front: 0, rear: 0 }; D.shape(); }); }
  return o;
}
export const drives = D => !D.dead && D.engine >= RUNS && D.gearbox >= RUNS && D.rad > 0 && !D.lost;
// How wide a rig is to somebody walking round it, tires and all (m from its middle), and the seconds from one spot beside it to
// another: along the line round it, never through it, the shorter way (the figure walks the same line: js/mechanic.js).
const edge = v => Math.max(v.rig.w / 2, v.halfTrack + (v.monster ? 0.4 * v.r : 0.2));
export function walk(c, a, b) {
  const v = c.veh, r = v.rig, X = edge(v) + 0.42, F = v.a + r.fo + 0.42, B = v.b + r.ro + 0.42, L = F + B, round = 4 * X + 2 * L;
  const on = p => { const x = clamp(p[0], -X, X), z = clamp(p[1], -F, B), d = [z + F, X - x, B - z, x + X], i = d.indexOf(Math.min(...d)); return [x + X, 2 * X + z + F, 2 * X + L + X - x, 4 * X + L + B - z][i]; };
  const line = Math.abs(on(a) - on(b)), d = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.min(line, round - line)); return d < 0.2 ? 0 : clamp(d * WALK, 0.4, 3.2);
}

export class Harm {
  constructor(game, on) {
    this.g = game; this.cars = []; this.on = !!on; this.t = 0; this.fix = null; this.held = { btn: false, auto: false }; this.ready = false; const w = game.world;
    this.scrap = new Scrap(game.scene, { floor: (x, z) => w.height(x, z), out: () => -99 }, game.parts, game.settings.quality === "low" ? 10 : 22); wreckReady().then(() => { this.ready = true; });
    if (game.net && game.net.pit) this.link = new HarmLink(this); this._strike = game.strike = s => this.strike(s); this.sync();
  }
  // Is anything hurt at all? (Kid controls keep the rig whole.)
  get live() { return this.on && !this.g.kid && !this.off; }
  // The demolition that is on (js/brawl.js), and whether nothing can be hurt just now: before its start, and after its end.
  get brawl() { const b = this.g.brawl; return b && b.on ? b : null; }
  get still() { const b = this.brawl; return !!b && b.phase !== "run"; }
  // Whose rig is this vehicle? (On a split screen a crash is told of the other half's own rig: here that is the one shown for it.)
  who(veh) { return this.cars.find(c => c.veh === veh) || veh && veh.harm && veh.harm.h !== this && this.cars.find(c => c.far && c.r.near) || null; }
  get me() { return this.cars[0]; }
  // Somebody alive, who mends by lying down a while and not with a spanner.
  get flesh() { const k = who(this.g.rig); return !!k && k !== "robot"; }
  clunk() { if (!this.flesh) this.g.sound.clunk(); }
  turn(on) { if (on === this.on) return; this.on = on; for (const c of this.cars) if (!c.far) this.fresh(c); this.sync(); this._bar(); }

  // ---------------------------------------------------------------- whose rigs
  _add(c, was) {
    const v = c.veh, other = v.harm; c.rig = v.rig; c.marks = []; c.outT = 0; c.patch = 0; c.told = () => {};
    if (other && other.c && other.h !== this) { c.of = other.c; c.dmg = other.c.dmg; c.marks = other.c.marks; c.seen = 0; c.epoch = other.c.epoch; if (!other.c.lines) other.c.lines = c.marks.slice(); }      // (split screen: a computer rival belongs to one half, and the other shows the same damage on its own model)
    else { if (was && this.brawl) { c.dmg = was.dmg; c.dmg.become(v.rig, v, v.time); c.pod = !!v.rig.pod; } else c.dmg = new Damage(v.rig, v); c.dmg.log.length = 0; c.k = c.far ? num(c.id) : c.bot ? num(c.id) : c.you && this.link ? this.link.seat : -1; c.seen = 0; if (!c.far && !c.bot) { c.hurt = v.harm = new Hurt(this, c); } }
    c.arms = !!(v.gun || v.rig.jet || v.rig.bond || v.rig.pod || v.rig.cannon); c.mendWheel = i => { const D = c.dmg; D.wheels[i] = 100; v.wheels[i].flat = v.wheels[i].gone = false; if (!D.lost && D.locks) { v.rearLock = D.locks[0]; v.frontLock = D.locks[1]; D.locks = null; } if (c.wreck) c.wreck.wheelBack(i); this.scrap.pick(v.p, true); c.marks = c.marks.filter(e => e.i !== i); }; return c;
  }
  _drop(c) { c.gone = true; if (c.hurt && c.veh.harm === c.hurt) c.veh.harm = null; if (c.wreck) { c.wreck.dispose(); c.wreck = null; } }
  // Who is here now: your rig, the convoy rig, a race's rivals, and friends.
  sync() {
    const g = this.g, want = [{ veh: g.veh, model: g.model, you: true, key: "me" }]; if (!g.model) return;
    if (this.on) { const c = g.convoy; if (c && !c.remote && !c.isJob && c.model) want.push({ veh: c.veh, model: c.model, key: c, cpu: c, name: c.rig.name }); if (g.race && g.race.cars) for (const r of g.race.cars) if (r.model) want.push({ veh: r.veh, model: r.model, key: r, cpu: r, name: r.name }); }
    if (g.net) for (const r of g.remotes.values()) if (r && r.model) want.push({ veh: r.veh, model: r.model, key: r, far: true, id: r.id, r, name: r.name }); if (this.brawl) for (const b of this.brawl.bots) want.push({ veh: b.r.veh, model: b.r.model, key: b, bot: true, far: !b.mine, id: b.r.id, r: b.r, name: b.r.name });
    const old = this.cars; this.cars = want.map(w => { const c = old.find(q => q.key === w.key); if (c && c.veh === w.veh && c.model === w.model && c.rig === w.veh.rig && (c.of || c.far || c.bot || w.veh.harm === c.hurt) && !(c.of && c.of.gone)) return c; return this._add(w, c); });
    for (const c of old) if (!this.cars.includes(c)) { const same = this.cars.find(q => q.key === c.key); c.gone = true; if (c.fall) c.fall.dispose(); const H = c.wreck && (g.husks || []).find(h => h.root === c.model.root); if (H) H.wreck = c.wreck; else if (c.wreck) c.wreck.dispose(); c.wreck = null; if (c.hurt && c.veh.harm === c.hurt) c.veh.harm = null; if (same && same.you) this.fix = null; }
    this._listen();
  }
  _listen() { for (const c of this.cars) if (!c.gone && this.link && c.you) { c.told = e => this.link.note(c, e); if (!c.hello) { c.hello = true; this.link.rec(NEW, 0); } } }
  of(veh) { return this.cars.find(c => c.veh === veh); }

  // ---------------------------------------------------------------- weapons (js/gadgets.js and js/cannon.js ask, as they ask a derby)
  // A round leaves a muzzle at `a` going along `d`: true if it met a rig.
  round(kind, by, a, d) {
    const who = this.of(by); if (who && who.far) return false;      // (a friend's own game says what their rounds do)
    const h = ray(this.cars.filter(c => !c.far || c.r.seen), by, a, d); if (!h) return false; this.strike({ kind, by, veh: h.car.veh, power: this.brawl ? HELD[kind] : undefined, at: h.at, dir: d }); if (Math.random() < 0.5) this.scrap.sparks(a[0] + d[0] * h.t, a[1] + d[1] * h.t, a[2] + d[2] * h.t, kind === "cannon" ? 5 : 2); return true;
  }
  slash(by, veh, dt) { return slashed(by, veh, dt, s => this.strike(s)); }
  // (A friend's game sees the same blast come down, and works out what it does to them.)
  burst(kind, by, x, y, z) { blasted(this.cars.filter(c => !c.far), kind, by, x, Math.max(y, this.g.world.height(x, z) + 0.4), z, h => this.strike(h)); }
  strike(s) {
    const c = this.of(s.veh), B = this.brawl, by = s.by && this.who(s.by); if (!c || c.of && c.of.gone || B && (this.still || !B.fair(c) || s.by && (!B.fair(by) || B.same(c, by)))) return 0; if (B && by) B.touched(c, by, 9);
    if (c.far) { if (this.link && s.by === this.g.veh && s.kind !== "shell") this.link.strike({ k: this.link.seat }, { k: this.link.no(c.id) }, s); return 0; }      // (their own switch says whether it counts)
    if (!this.live) return 0; const n = c.dmg.taken, d = strike([{ veh: s.veh, dmg: c.dmg }, ...(B && by && by !== c ? [{ veh: by.veh, dmg: by.dmg, far: true }] : [])], Object.assign({}, s, { by: B && by && by !== c ? by.veh : null }), c.veh.time); if (c.dmg.taken > n) this.felt(c, d); return d;
  }
  // Were your weapons knocked out while a key was held, or are you out of the car?
  get unarmed() { const D = this.me && this.live && this.me.dmg; return !!(this.fix || D && (D.armsOut || this.brawl && (D.dead || this.still))); }
  // May this gadget be used? (Its keys stay; a dead engine lifts nothing, and guns beaten in do not fire.)
  may(id) {
    if (this.brawl) return this.brawl.arm(id); const D = this.me && this.me.dmg; if (!D || !this.live || D.taken <= 0) return true; const say = t => { this.say(t, 2.5); return false; };
    if (this.fix) return false; if (D.armsOut && /^(cannons|guns|minis|rocket|mine|shell|slash)$/.test(id)) return say("Your weapons are knocked out."); if (D.dead && !/^(smoke|oil|seat|stealth|slash|mine|cannons|guns|minis|rocket|shell)$/.test(id) && !(this.g.gadgets && this.g.gadgets.on[id])) return say(D.dead + ". Repair it first."); return true;
  }
  // What it has to say stands for its time: the trail's own hints wait.
  say(text, secs) { this.g.hud.say(tell(this.g.rig, text), secs); this.g.hintCool = Math.max(this.g.hintCool || 0, secs + 1); }
  // Something was hurt, by d.
  felt(c, d) { if (c.you && this.brawl && this.g.impact) this.g.impact.hit(d, !!c.dmg.dead); c.hot = Math.max(c.hot || 0, d); }

  // ---------------------------------------------------------------- repair
  // The key is down (btn), or was tapped from a controller or a menu (auto: it goes on until everything is done or you drive).
  hold(on, auto) { if (auto) { this.held.auto = on; } else this.held.btn = on; if (!on && !auto) this.held.auto = false; if (on) this.tried = 0; }
  get asked() { const k = this.g.input && this.g.input.keys; return this.held.btn || this.held.auto || !!(k && k.has && k.has("Digit8") && !this.g.paused); }
  get broken() { const D = this.me && this.me.dmg; return !!D && this.live && !this.brawl && D.taken > 0.4; }
  _why() { const g = this.g, v = g.veh, D = this.me.dmg; if (!this.live) return " "; if (this.brawl) return "No repairs in a demolition."; if (!this.broken) return "Nothing to fix."; if (g.busy > 0 || g.done) return " "; if (v.upY < 0.5) return "It has to be on its wheels first. " + (g.arena ? "Flip it upright." : "Back to trail does that."); if (v.man || v.airborne > 0.2) return "Land first."; if (v.speed > (D.dead ? 1.2 : 0.8)) return "Stop first, then hold Repair."; return ""; }
  _repair(dt) {
    const g = this.g, c = this.me, D = c.dmg; let f = this.fix;
    if (!f) {
      if (!this.asked) { this.tried = 0; return; } if (this.tried === 1) return; const why = this._why(); if (why) { if (why !== " " && this.tried !== 2) this.say(why, 2.5); this.tried = this.held.auto && !this.held.btn ? 1 : 2; if (this.held.auto) this.held.auto = false; return; } this.tried = 0;
      const jobs = jobsOf(c); if (!jobs.length) return; const seat = [-(c.veh.rig.w / 2 + 0.5), -0.1]; this.rate = g.gear.has("zip-ties") ? 2 : 1;
      f = this.fix = { phase: "out", k: 0, t: 0, i: -1, jobs, seat, at: [seat[0] + 0.5, 0.2, seat[1]], stand: seat, pose: "stand", walk: 0, id: "", name: "", p: 0, was: drives(D), did: 0 }; c.told({ t: "fix" }); this.clunk(); if (g.hud.sync) this._key(); return;
    }
    if (g.done || g.veh.upY < 0.5 || g.veh.speed > 3) { this._stop(); return; }
    const h = dt * this.rate; f.t += h; const asked = this.asked;
    if (f.phase === "out") { f.k = Math.min(1, f.t / OUT); if (!asked) return this._leave(f, 1 - f.k); if (f.k >= 1) this._next(f); return; }
    if (f.phase === "in") { f.k = Math.min(1, f.t / f.secs); if (f.k >= 1) this._stop(); return; }
    const job = f.jobs[f.i]; f.k = Math.min(1, f.t / (f.walk + job.secs)); f.p = clamp((f.t - f.walk) / job.secs, 0, 1); if (f.p > 0) { job.set(f.p); this._alive(D); D._apply(); }
    if (f.p > 0 && (f.tap = (f.tap || 0) - dt) <= 0) { f.tap = 0.35 + Math.random() * 0.3; if (!this.flesh && !(g.mechanic && g.mechanic.on)) crunch(g.sound, 0.03, 0); }      // (the driver's own tools make their own noise: js/repair-kit.js)
    if (f.p >= 1) { job.done(); f.did++; this._alive(D); D._apply(); c.news = true; if (!f.was && !f.said && drives(D)) { f.said = true; this.clunk(); this.say(f.i + 1 < f.jobs.length ? "Drivable now. Let go to drive off, or keep holding to fix the rest." : "Drivable now.", 4.5); } this._next(f); if (!asked && f.phase === "work") this._leave(f); return; }
    if (!asked) this._leave(f);
  }
  // Somebody in the back seat puts one thing right, just like that (js/heist.js: the mechanic). What it was, or nothing.
  patch() { if (!this.broken || this.fix) return ""; const j = jobsOf(this.me)[0]; if (!j) return ""; const D = this.me.dmg; j.set(1); this._alive(D); D._apply(); j.done(); this._alive(D); D._apply(); this.me.news = true; this._key(); return j.name; }
  // Enough of it works again for it to start.
  _alive(D) { if (!D.dead || D.engine < RUNS || D.gearbox < RUNS || D.lost >= 3) return; D.dead = ""; this.me.outT = 0; this.g.veh.stalled = 0; this.clunk(); }
  _next(f) {
    const last = f.i < 0 ? f.seat : f.stand, job = f.jobs[++f.i]; if (!job) { this.fresh(this.me, true); this.say("All fixed. Good as new.", 3.5); this.held.auto = false; this.over = true; return this._leave(f); }
    f.phase = "work"; f.t = 0; f.k = 0; f.p = 0; f.id = job.id; f.name = job.name; f.at = job.at; f.stand = job.stand; f.pose = job.pose; f.walk = walk(this.me, last, job.stand); this.me.told({ t: "fix" });
  }
  _leave(f, part = 1) {
    const M = this.g.mechanic; if (M && M.door) f.seat = M.door.slice();      // (the door the figure came out of)
    if (!this.over) { const D = this.me.dmg, left = f.jobs.slice(Math.max(0, f.i)).map(j => j.id === "panel" ? "body panels" : j.name.toLowerCase()), few = [...new Set(left)]; this.say((drives(D) ? "Drivable. " : "Not drivable yet. ") + "Still to fix: " + (few.length > 3 ? few.slice(0, 3).join(", ") + " and more" : few.length > 1 ? few.slice(0, -1).join(", ") + " and " + few[few.length - 1] : few[0]) + ".", 5); }
    this.over = false; f.secs = f.phase === "out" ? Math.max(0.1, OUT * (1 - part)) : IN + walk(this.me, f.stand, f.seat); f.from = f.stand; f.phase = "in"; f.t = 0; f.k = 0; f.stand = f.seat; f.walk = f.secs - IN; f.name = ""; f.id = ""; this.held.auto = false; this.me.told({ t: "fix" });
  }
  _stop() { if (!this.fix) return; this.fix = null; this.held.auto = false; this.me.told({ t: "fix" }); this._key(); }
  // The driver's hands are not on the wheel.
  input(inp) { if (this.held.auto && this.fix && (Math.abs(inp.drive) > 0.2 || inp.brake > 0.4)) this.held.auto = false; return this.fix ? { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true } : inp; }
  // Like new. metal: the driver has done it by hand (nothing is set down anywhere).
  fresh(c = this.me) {
    if (!c || c.of) return; const D = c.dmg, hurt = D.taken > 0 || !!D.dead; D.reset();      // (counted out without a scratch is news to the others too)
    D.taken = 0; D.log.length = 0; c.seen = 0; c.marks = []; c.outT = 0; c.patch = 0; c.epoch = (c.epoch || 0) + 1; if (c.lines) c.lines = []; if (c.hurt) c.hurt.seen.clear(); if (c.veh.stalled > 0 && hurt) c.veh.stalled = 0;
    if (c.fall) { c.fall.dispose(); c.fall = null; } if (c.wreck) { c.wreck.restore(); c.wreck = null; } if (hurt) { c.told({ t: "new" }); } if (c.you && !this.over) { if (this.fix && this.fix.phase !== "in" && !this.fix.jobs[this.fix.i]) return; this.fix = null; this._key(); }
  }
  // Set down again somewhere (Back to trail, Retry, a skip). Your rig stays as broken as it was, until you repair it. The convoy rig, which
  // nobody can repair for its driver, is put right on the way.
  back() {
    if (this.brawl) return; for (const c of this.cars) if (c.cpu && c.cpu === this.g.convoy) this.fresh(c); this._stop(); this.held.auto = false; const c = this.me;
    if (c && c.hurt) { c.hurt.down = 0; c.hurt.seen.clear(); } this.remind = c && this.live && c.dmg.dead ? 3.5 : 0; if (this.bar) this._bar();
  }
  // What is broken on your rig, and the same put on it again: other cards from the Garage are a new game round the same rig.
  keep() { const c = this.me; if (!c || c.of || !this.live || this.brawl || !(c.dmg.taken > 0)) return null; const D = c.dmg, o = { rig: c.rig.id, marks: c.marks.map(e => Object.assign({}, e, { by: null })), D: {} }; for (const k of KEPT) o.D[k] = structuredClone(D[k]); return o; }
  give(o) {
    this.sync(); const c = this.me; if (!o || !c || c.of || !this.live || c.rig.id !== o.rig) return; const D = c.dmg, v = c.veh; Object.assign(D, structuredClone(o.D));
    if (D.tracks) { if (v.tracks && v.tracks.thrown) for (let i = 0; i < v.tracks.thrown.length; i++) v.tracks.thrown[i] = D.wheels[i] <= 0; }
    else { for (let i = 0; i < 4; i++) { v.wheels[i].flat = D.wheels[i] <= 50; v.wheels[i].gone = D.wheels[i] <= 0; } if (D.lost && !D.locks) { D.locks = [v.rearLock, v.frontLock]; v.rearLock = true; } }
    D.shape(); D._apply(); c.marks = o.marks.slice(); this.replay = c.marks.slice(); if (this.link) { this.link.rec(NEW, 0); for (const e of c.marks) this.link.log(c, e); this.link.status(c); } this._bar();
  }

  // ---------------------------------------------------------------- each frame
  tick(dt) {
    const g = this.g; this.t += dt; this.sync(); if (this.link) this.link.tick(dt); const you = this.me; if (!you) return;
    if (this.live) this._repair(dt); else if (this.fix) this._stop();
    for (const c of this.cars) { const k = who(c.veh.rig), f = c.you ? this.fix : c.fix, on = !!f && f.phase !== "in"; if (k === "animal" || k === "horse") c.veh.tool.rest = on ? 1 : 0; else if (k === "robot" && on && Math.random() < dt * 9 && this.g.forms) { const p = c.veh.p, r = () => Math.random() - 0.5; this.g.forms._sparks([p[0] + r() * 2, p[1] + r() * 3, p[2] + r() * 2], 4); } }      // (an animal lies down to heal: js/beast-life.js; the robot welds itself)
    if (this.replay && this.ready) { const l = this.replay; this.replay = null; for (const e of l) if (you.marks.includes(e)) this._show(you, e, true); }      // (the metal, as soon as it can be bent)
    if (this.remind > 0 && (this.remind -= dt) <= 0 && you.dmg.dead && this.live && !this.fix) this.say(you.dmg.dead + ". Hold Repair to get out and fix it.", 5);
    if (this.fix || you.dmg.dead) g.hintCool = Math.max(g.hintCool || 0, 1);
    if (you.dmg.dead && this.live && g.gadgets && g.gadgets.flying) g.gadgets.use("fly", true);
    for (const c of this.cars) {
      if (c.of) { if (c.of.epoch !== c.epoch) { c.epoch = c.of.epoch; c.seen = 0; if (c.wreck) { c.wreck.restore(); c.wreck = null; } } this._play(c, c.of.lines); }
      else { const L = c.dmg.log; if (L.length) { for (const e of L) { this._mark(c, e); if ((c.you || c.bot && !c.far) && this.link) this.link.log(c, e); } this._play(c, L); L.length = 0; c.seen = 0; } }
      if (c.dmg.dead) c.outT += dt; else c.outT = 0; if (c.pod && c.dmg.dead && !c.fall) c.fall = new Fall(g, c); if (c.dmg.taken > 0 || c.far) smoke(g, c, dt, c.outT);
      if (c.hot) { const k = clamp(c.hot / 40, 0, 1), far = c.you ? 0 : Math.hypot(c.veh.p[0] - g.veh.p[0], c.veh.p[2] - g.veh.p[2]); if (c.hot > 2) crunch(g.sound, k, far); c.hot = 0; }
      if (c.cpu && !c.of) { if (c.cpu.resets !== undefined) { if (c.sets === undefined) c.sets = c.cpu.resets; if (c.sets !== c.cpu.resets) { c.sets = c.cpu.resets; this.fresh(c); } } if (c.dmg.dead && (c.patch += dt) > PATCH) { this.fresh(c); this.say(c.name + " is patched up and running again.", 3); } }
    }
    for (const c of this.cars) if (c.far && c.fix) { c.fix.t += dt; c.fix.k = Math.min(1, c.fix.t / (c.fix.secs || 1)); }      // (a friend out of their rig: for whoever draws them)
    this.scrap.update(Math.min(dt, 0.05), this.cars); this._bar();
  }
  // After the rigs have been set where they are.
  draw(dt) { for (const c of this.cars) { if (c.wreck) c.wreck.update(dt); if (c.fall) c.fall.update(dt); } }
  // Kept for whoever arrives later: what the metal has been through.
  _mark(c, e) { if (c.lines) c.lines.push(e); if (e.t === "crush" && e.d < 0.6 || e.t === "fail") return; c.marks.push(e); if (c.marks.length > 70) { const i = c.marks.findIndex(q => q.t === "crush"); c.marks.splice(Math.max(0, i), 1); } }
  _play(c, L) { while (c.seen < L.length) { const e = L[c.seen++]; this._show(c, e); if (this.g.replay) this.g.replay.note(c, e); if (!c.of) this._note(c, e); } }
  // The body is taken apart the first time there is something to show, not before: until then the rig is drawn as fine as ever.
  _show(c, e, quiet = false) {
    if (e.t === "fail" || e.t === "dead" || e.t === "crush" && e.d < 0.6 && !/mini|gun|cannon|chin|wrist/.test(e.kind)) return; if (!c.wreck) { if (!this.ready) return; c.wreck = takeApart(c, this.scrap, this.g.settings.quality, !!c.you, this.g.scene.environment); } c.wreck.play(e, quiet);
  }
  _note(c, e) {
    const g = this.g, far = c.you ? 3 : Math.hypot(c.veh.p[0] - g.veh.p[0], c.veh.p[2] - g.veh.p[2]); if (e.t === "part" && e.s === 2) crunch(g.sound, 0.35, far); if (e.t === "tire" && g.gadgets && far < 30) g.gadgets.hiss(0.7); if (!c.you) return;
    const say = e.t === "fail" ? SAY[e.what] : e.t === "tire" ? CORNERS[e.i] + " tire is gone." : e.t === "wheel" ? CORNERS[e.i] + " wheel came off." : e.t === "track" ? c.veh.rig.tracks.rotor ? "Tail rotor hit. The nose wanders." : c.veh.rig.tracks.legs ? "Leg out. It limps on the other one." : "Track thrown. It only turns one way now." : e.t === "dead" ? this.brawl ? "" : e.why + ". Hold Repair to get out and fix it." : ""; if (say && (e.t === "dead" || !c.dmg.dead)) this.say(say, e.t === "dead" ? 6 : 3.5);
  }

  // ---------------------------------------------------------------- the driving screen
  ui() {
    const hud = this.g.hud, bar = this.bar = el("div", "arenabar derbybar harmbar"); bar.hidden = true; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Damage to your rig"); this.svg = diagram(bar, this.me ? this.me.dmg.eng : "front", this.g.rig);
    const read = el("div", "d-read"); this.word = el("span", "d-fault"); this.word.setAttribute("role", "status"); this.line = el("i", "d-health"); this.line.append(el("u")); this.top = el("div", "d-top"); this.top.hidden = true; this.top.append(el("b", "d-left"), el("span", "d-time")); read.append(this.top, this.word, this.line); bar.append(read); hud.top.prepend(bar);
    const b = this.key = el("button", "key repair-key"); b.type = "button"; b.innerHTML = "<span>Repair</span><kbd>8</kbd>"; b.title = "Stop, then hold: you get out and fix what is broken, the worst first"; b.hidden = true; const up = () => { if (this.held.btn) this.hold(false); };
    b.addEventListener("pointerdown", e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* a made-up press has no pointer to hold */ } this.hold(true); }); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, up); b.addEventListener("contextmenu", e => e.preventDefault());
    b.addEventListener("click", e => { if (e.detail === 0) this.hold(!this.held.auto, true); });      // (from the keyboard, or a controller's rig wheel: a tap starts it, and it goes on by itself)
    hud.acts.prepend(b); this._bar(true);
  }
  // The key and what it is for, in words that suit whoever is driven (js/character.js). The Coppersmith is one and then another.
  _named() { const r = this.g.rig; if (this.namedFor === r) return; this.namedFor = r; this.key.firstChild.textContent = tell(r, "Repair"); this.key.title = tell(r, "Stop, then hold: you get out and fix what is broken, the worst first"); this.bar.setAttribute("aria-label", tell(r, "Damage to your rig")); }
  _key() { if (!this.key) return; this._named(); const show = this.broken || !!this.fix, on = !!this.fix && this.fix.phase !== "in"; if (this.key.hidden === show) { this.key.hidden = !show; if (this.g.hud.fit) this.g.hud.fit(true); } this.key.setAttribute("aria-pressed", String(on)); }
  _bar(force) {
    if (!this.bar) return; const D = this.me && this.me.dmg, f = this.fix, B = this.brawl, show = !!D && (this.broken || !!f || !!B), top = B ? B.line() : "", k = show ? top + looks(D) + (f ? f.phase + f.i + Math.round(f.p * 25) : "") : "-"; if (!force && k === this._bk) return; this._bk = k; this._key();
    if (this.bar.hidden === show) { this.bar.hidden = !show; if (this.g.hud.fit) this.g.hud.fit(true); } if (!show) return; if (this.eng !== D.eng || this.drawn !== this.g.rig) { this.eng = D.eng; this.drawn = this.g.rig; const s = this.bar.querySelector("svg"), t = el("div"); this.svg = diagram(t, D.eng, this.g.rig); s.replaceWith(t.firstChild); } paint(this.svg, D);
    if (this.top.hidden === !!B) { this.top.hidden = !B; if (this.g.hud.fit) this.g.hud.fit(true); } if (B) { [this.top.firstChild.textContent, this.top.lastChild.textContent] = top.split("|"); if (B.sided && B.phase !== "set") tally(this.top.firstChild, B.standing.map(id => B.team(id)), B.team(B.you)); }
    const say = tell(this.g.rig, f ? f.phase === "out" ? "Getting out" : f.phase === "in" ? "Getting back in" : f.name : D.faults[0] || (B && D.health > 97 ? "All systems good" : D.health > 90 ? "Scuffed" : "Still running")), w = f && f.phase === "work" ? f.p * 100 : D.health; if (this.word.textContent !== say) this.word.textContent = say; const u = this.line.firstChild.style; u.width = w + "%"; u.background = f ? "var(--amber)" : shade(D.health / 100);
  }
  dispose() { for (const c of this.cars) this._drop(c); this.scrap.dispose(); if (this.link) this.link.dispose(); if (this.g.strike === this._strike) this.g.strike = null; this.off = true; }
}

// ---------------------------------------------------------------- friends (and the other half of a split screen)
// The derby's own records (js/derby-link.js), under a number of their own so that neither reads the other's. Each game says
// what its own rig has been through; there is no lead, no heat, and nothing to agree on.
const OURS = -7, HI = 1, LOG = 6, STATUS = 7, RAM = 8, STRIKE = 9, WHERE = 14, NEW = 30, MEND = 31, FIX = 32;
const FIXES = ["", "engine", "radiator", "gearbox", "wheel", "steering", "tire", "weapons", "panel", "body"], PHASES = ["", "out", "work", "in"], i2 = x => Math.round(x * 100);
export class HarmLink extends DerbyLink {
  constructor(harm) { super({ g: harm.g, get cars() { return harm.cars; }, heat: null, _told: () => {} }); this.h = harm; this.leg = OURS; this.hi = true; this.from = ""; this.late = []; }
  no(id) { return +String(id).replace(/\D/g, "") || 0; }
  get seat() { return this.no(this.net.you); }
  car(k) { return this.h.cars.find(k == null ? c => c.far && c.id === this.from : c => c.k === k); }
  tick(dt) { this.t += dt; if (this.late.length) { const l = this.late; this.late = []; for (const m of l) { this.from = m[0]; this.read(...m); } } if (this.hi) { this.hi = false; this.rec(HI, 1); } const c = this.h.me; if (c && !c.of && this.h.on) { c.k = this.seat; if (c.news || (this.stT = (this.stT || 0) + dt) > 1) { this.stT = 0; const D = c.dmg, s = D.engine + D.gearbox * 1.1 + D.heat * 50 + D.rad * 1.3 + (c.news ? this.t * 1e6 : 0); c.news = false; if (s !== this.stS && D.taken > 0) { this.stS = s; this.status(c); } } }
    const B = this.h.brawl; if (B && B.bots.some(b => b.mine)) { for (const q of this.h.cars) if (q.bot && !q.far && (q.news || (q.stT = (q.stT || 0) + dt) > 1)) { q.stT = 0; const D = q.dmg, s = D.engine + D.gearbox * 1.1 + D.heat * 50 + (q.news ? this.t * 1e6 : 0); q.news = false; if (s !== q.stS && D.taken > 0) { q.stS = s; this.status(q); } } if ((this.whereAt -= dt) <= 0) { this.whereAt = this.net.local ? 0 : 1 / 12; this.where(); } }
    this.flush(); }
  // Where the computer's rigs in a demolition are, from the game that drives them.
  where() { const all = this.d, only = this.h.cars.filter(c => c.bot); this.d = { cars: only }; try { super.where(); } finally { this.d = all; } }
  log(c, e) { if (!c.bot) c.k = this.seat; super.log(c, e.by && !this.h.brawl ? Object.assign({}, e, { by: null }) : e); }
  note(c, e) { if (e.t === "new") { this.rec(NEW, 0); this.stS = null; } else if (e.t === "mend") this.rec(MEND, PARTS.findIndex(p => p.id === e.id)); else if (e.t === "fix") { const f = this.h.fix; if (!f) this.rec(FIX, 0); else { const j = f.jobs[f.i]; this.rec(FIX, PHASES.indexOf(f.phase), Math.max(0, FIXES.indexOf(f.id)), i2((f.phase === "out" ? OUT : f.phase === "in" ? f.secs : f.walk + j.secs) / this.h.rate), i2(f.walk / this.h.rate), ...f.at.map(i2), ...f.stand.map(i2), f.pose === "crouch" ? 1 : 0); } } }
  take(from, a) { if (this.dead || a[0] !== OURS) return; this.from = from; for (let i = 1; i + 1 < a.length;) { const what = a[i], n = a[i + 1], r = a.slice(i + 2, i + 2 + n); i += 2 + n; this.read(from, what, r); } }
  read(from, what, r) {
    if (what >= 40) { const B = this.h.g.brawl; if (B) B.heard(this.no(from), what, r); return; }
    const bot = (what === LOG || what === STATUS) && r[0] >= 900, c = bot ? this.car(r[0]) : this.car(), me = this.h.me; if (bot && (!c || !c.far)) return; if (what === HI) { if (r[0]) { this.rec(HI, 0); const B = this.h.brawl; if (B) B.back(this.no(from)); } if (me && me.dmg.taken > 0 && this.h.on) { this.rec(NEW, 0); for (const e of me.marks) this.log(me, e); this.status(me); this.note(me, { t: "fix" }); } return; }
    if (what === RAM) { const B = this.h.brawl, a = this.car(r[0]), by = this.car(r[1]); if (B && a && !a.far && by && this.no(from) !== this.seat) B.rammed(a, by, { vn: r[2] / 100, into: r[3] / 100, at: r.slice(4, 7).map(x => x / 100), dir: r.slice(7, 10).map(x => x / 100), wide: (r[10] || 100) / 100 }); return; }
    if (what === WHERE) { if (this.h.brawl) this.placed(r); return; }
    if (what === STRIKE) { const hit = r[1] === this.seat ? me : r[1] >= 900 ? this.car(r[1]) : null; if (hit && !hit.far) { const kind = ["ram", "wall", "mini", "gun", "cannon", "rocket", "mine", "shell", "slash", "fire", "smash", "crush", "thrown", "chin", "hydra", "fist", "rip", "toss", "punch", "bite", "tail", "stomp", "claw", "roll", "tusk", "wrist", "rope", "star", "kick", "maul", "scald", "axe", "blade", "broad", "energy", "bash", "hook", "wave", "quake"][r[2]], dir = r.slice(7, 10).map(x => x / 100); shoved(hit.veh, kind, r[3] / 100, dir); this.h.strike({ kind, by: c ? c.veh : null, veh: hit.veh, power: r[3] / 100, at: r.slice(4, 7).map(x => x / 100), dir }); } return; }
    if (!c) { if (this.late.length < 600) this.late.push([from, what, r]); return; }      // (said before their rig is here to show it on: kept until it is)
    if (what === LOG) { if (r[1] === 0) c.hot = Math.max(c.hot || 0, r[8] / 10); this.logged(c, r); c.dmg.taken = Math.max(1, c.dmg.taken); } else if (what === STATUS) this.stated(c, r); else if (what === NEW) { this.h.fresh(c); c.fix = null; } else if (what === MEND) { const p = PARTS[r[0]]; if (p) { c.dmg.parts[p.id] = 100; if (c.wreck) c.wreck.mend(p.id); } }
    else if (what === FIX) c.fix = r[0] ? { phase: PHASES[r[0]], id: FIXES[r[1]], secs: r[2] / 100, walk: r[3] / 100, at: r.slice(4, 7).map(x => x / 100), stand: r.slice(7, 9).map(x => x / 100), pose: r[9] ? "crouch" : "stand", t: 0, k: 0 } : null;
  }
  // What works again as well as what does not.
  stated(c, r) { super.stated(c, r); const D = c.dmg; D.taken = Math.max(1, D.taken); if (!r[16]) { D.dead = ""; c.outT = 0; } if (!D.tracks) for (let i = 0; i < 4; i++) if (D.wheels[i] > 50 && (c.veh.wheels[i].flat || c.veh.wheels[i].gone)) { c.veh.wheels[i].flat = c.veh.wheels[i].gone = false; if (c.wreck) c.wreck.wheelBack(i); } if (D.tracks && c.veh.tracks && c.veh.tracks.thrown) for (let i = 0; i < 2; i++) if (D.wheels[i] > 0) c.veh.tracks.thrown[i] = false; }
}
