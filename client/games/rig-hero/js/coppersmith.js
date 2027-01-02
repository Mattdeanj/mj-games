// The Coppersmith changes: truck to robot and back (the owner, 2026-12-31: "I'd like to make a semi-truck that transforms into a robot fighter").
//  - It is one rig all the way: the same vehicle object and the same model, and the same `id` in both forms, so a garage, a saved drive and a friend's game know it as the
//    truck it starts as. `rig.bot` says which it is now (BOT, js/rigs.js).
//  - A change takes SECS. The pieces move all that time (js/coppersmith-pose.js says when each does); what drives it is swapped MID of the way through, where it stands, at the
//    speed it has. Rolling in is allowed: it lands on its feet and slides (js/coppersmith-body.js).
//  - Until it is done it cannot shoot or strike, hardly drives, and its works are open: hits count OPEN times as much (js/derby-core.js).
//  - What is broken stays broken: `Damage.reform`. The rear wheels of the truck are on the robot's shins, so a wheel that is gone is a leg that is out.
// `veh.form`: { k: 0 the truck to 1 the robot, to: which it is going to, open: how much worse a hit is now }.
import { gunLabel } from "./pad-map.js";
import { remake } from "./batpod.js";
import { inForm } from "./rigs.js";
import { arm } from "./cannon.js";
import { PARTS, LATCHES } from "./coppersmith-pose.js";

export const SECS = 2.1, MID = 0.5, OPEN = 1.35; const AGAIN = 0.35, R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const AXLE = -3.15;      // where the front axle is in the drawing both forms share (z, m); the robot stands on its z = 0
export const formOf = v => v.form || (v.form = { k: v.rig.bot ? 1 : 0, to: v.rig.bot ? 1 : 0, rest: 0 });
export const changing = v => !!v.form && v.form.k !== v.form.to;
const GONE = ["tracks", "tool", "gun", "sight", "body", "barrel", "firing", "launched", "blasts"];      // what belongs to the one form and not the other

// The same vehicle in its other form, where it is and as fast as it goes. aids: the game's own switches for a rig of this driver's.
export function turn(v, bot, aids) {
  const was = v.rig, m = v.m.slice(), q = v.q.slice(), vel = v.v.slice(), w = v.w.slice(), hd = v.heading(), W = v.world, form = formOf(v), keep = {}; if (!!was.bot === !!bot) return false;
  const at = was.bot ? 0 : AXLE + v.a, held = { mode: v.mode, tc: v.tc, aidMode: v.aidMode, launchOn: v.launchOn, pressure: v.pressure, time: v.time, rain: v.rain, started: v.started, damage: v.damage }, foot = v.p[1] - v.cgH * m[4], old = v.p.slice(); for (const k of Object.keys(v)) keep[k] = v[k];
  const nv = inForm(was, bot); remake(v, nv, [...(form.gear || [])], W, aids); if (v.tracks) v.tracks.veh = v; if (v.tool) v.tool.v = v; for (const k of GONE) if (!(k in v)) delete keep[k]; for (const k in keep) if (!(k in v) && !GONE.includes(k)) v[k] = keep[k]; Object.assign(v, held); for (const k of GONE) if (v[k] === undefined) delete v[k];
  const to = bot ? 0 : AXLE + v.a, d = to - at, l = Math.hypot(m[6], m[8]) || 1, x = old[0] + m[6] / l * d, z = old[2] + m[8] / l * d, y = W.height(x, z), up = m[4] > 0.5;
  if (up && foot - y < 1.3) { v.place(x, z, hd); v.p[1] = Math.max(v.p[1] - 0.06, foot - 0.4 + v.cgH); } else { v.place(x, z, hd); v.q = q; v._basis(); v.p = [x, Math.max(y + 0.3, foot) + v.cgH * Math.max(0.2, m[4]), z]; }      // (in the air, or over: as it was)
  for (let i = 0; i < 3; i++) { v.v[i] = vel[i]; v.w[i] = w[i] * 0.5; } if (bot) { arm(v); v.tracks.want = v.fwdSpeed; } v.fwdSpeed = -(v.v[0] * v.m[6] + v.v[1] * v.m[7] + v.v[2] * v.m[8]); return true;
}

// dt further through a change. True at the moment the legs take over from the wheels, or the wheels from the legs.
export function along(F, dt) { const was = F.k; if (F.rest > 0) F.rest -= dt; if (was === F.to) return false; F.k = clamp(was + (F.to ? dt : -dt) / SECS, 0, 1); if (F.k === F.to) { F.open = 1; F.rest = AGAIN; } return F.to ? was < MID && F.k >= MID : was > MID && F.k <= MID; }
// Which form a computer wants to be in: it rams as a truck, stands up once it is among them, and drives when they are far off. c, cars: as in js/derby-core.js.
export function wants(c, dt) {
  const v = c.veh, F = formOf(v), T = c.drv && c.drv.goal && c.drv.goal.veh; F.since = (F.since || 0) + dt; if (!T || c.dmg.dead || changing(v) || F.rest > 0 || F.since < 4 || v.tool && v.tool.busy || v.upY < 0.7) return !!F.to;
  const d = Math.hypot(T.p[0] - v.p[0], T.p[2] - v.p[2]), want = F.to ? d < 27 : d < 11 && (c.drv.sinceHit < 1.2 || Math.abs(v.fwdSpeed) < 7); if (want !== !!F.to) F.since = 0; return want;
}

// Everybody's, once a frame. g: the game.
export class Forms {
  constructor(g) { this.g = g; this.said = 0; this.noise = null; }
  _list() { return this.g._rigs().filter(v => v.rig.morph); }
  get mine() { const v = this.g.veh; return v.rig.morph ? v : null; }
  // The driver's key. Says why not, when it will not.
  press() {
    const g = this.g, v = this.mine; if (!v || g.paused || g.done || g.busy > 0) return; const F = formOf(v), say = t => g.hud.say(t, 2.5); if (changing(v) || F.rest > 0) return;
    if (v.winch || v.strap || v.strap2 || g.tied && g.tied()) return say("Unhook the line first."); if (g.race && g.race.holding || g.derby && g.derby.state !== "run") return; const D = this._dmg(v); if (D && D.dead) return say(D.dead + ".");
    this.start(v, !v.rig.bot);
  }
  // Is the fight this computer is in going on?
  _runs(c) { const D = this.g.derby, B = this.g.brawl; return D && D.cars.includes(c) ? D.state === "run" && !D.heat.done : !!(B && B.on && B.phase === "run"); }
  start(v, bot) { const F = formOf(v); if (F.to === (bot ? 1 : 0)) return false; if (v.tool) { v.tool.drop(); if (v.tool._rest) v.tool._rest(); else v.tool.mode = "rest"; }      // (what is out goes away as he folds: js/coppersmith-combat.js)
    F.to = bot ? 1 : 0; F.open = OPEN; F.next = 0; this._begin(v); return true; }
  _car(v) { const D = this.g.derby || this.g.harm; return D && D.cars ? D.cars.find(c => c.veh === v) : null; }
  _dmg(v) { const c = this._car(v); return c && c.dmg; }
  // What the driver may do in the middle of it: steer, and a little of everything else.
  input(inp) { const v = this.mine; if (!v) return inp; if (!changing(v)) { const k = v.tool && v.tool.pace; return k < 1 && inp.go ? { ...inp, go: { ...inp.go, x: inp.go.x * k, z: inp.go.z * k } } : inp; } const o = { ...inp, drive: inp.drive * 0.3 }; if (o.go) o.go = { ...o.go, x: o.go.x * 0.25, z: o.go.z * 0.25 }; return o; }
  tick(dt) {
    const g = this.g; let scrape = 0; for (const v of this._list()) {
      const F = formOf(v), was = F.k, c = F.told || v === g.veh ? null : this._car(v); if (c && c.drv && !c.far && this._runs(c) && wants(c, dt) !== !!F.to) this.start(v, !F.to);
      if (along(F, dt) && !F.told) this.swap(v, !!F.to); if (F.k !== was) { this._along(v, was, F.k); if (F.k === F.to) this._end(v); }
      if (v.tracks && v.tracks.sliding > 0) scrape = Math.max(scrape, this._scrape(v, dt));
    }
    this._rasp(scrape);
  }
  // The other form, now. Everything that holds this rig is told.
  swap(v, bot) {
    const g = this.g, me = v === g.veh, F = formOf(v); if (me) F.gear = g.gear; if (!turn(v, bot, me ? nv => g._aids(nv) : null)) return; const rig = v.rig;
    for (const D of [g.derby, g.harm]) if (D && D.cars) for (const c of D.cars) if (c.veh === v) { c.rig = rig; if (!c.of) c.dmg.reform(rig, v); if (g.derby === D) { c.arms = g.derby.armed(rig); if (c.rest) c.rest = v.wheels.map(() => v.cs || 0); } }
    for (const r of g.rigs()) if (r.veh === v) r.rig = rig; if (!me) return; g.rig = rig; g.way = null; if (g.hud && g.hud.form) g.hud.form(!!bot); if (g.cannon || bot) { const C = g.guns(); C.form(!!bot); } if (g.started) g.sound.start(g.engineNow()); g.input.touch.gas = g.input.touch.brake = g.input.touch.steer = 0;
    if (bot && g.camYaw !== undefined) { g.camYaw = v.heading(); } g.hud.sync();
  }
  _near(v) { const q = this.g.camera.position, p = v.p; return 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 30); }
  _begin(v) {
    const near = this._near(v); this._servo(near, v.form.to); this._clank(near, 0.7, 210); if (v !== this.g.veh) return; const g = this.g; g.feel.tap(0.5); if (g.input.pads) g.input.pads.pulse(0.35, 260);
  }
  // The moments a piece locks home: a clank and a spark there.
  _along(v, a, b) {
    const g = this.g, near = this._near(v), lo = Math.min(a, b), hi = Math.max(a, b); for (const [t, name] of LATCHES) { if (!(t > lo && t <= hi)) continue; const big = /Core|Shin|Thigh|Cab|Nose/.test(name); this._clank(near * (big ? 1 : 0.6), big ? 1 : 0.5, big ? 120 + R() * 60 : 260 + R() * 340); if (near < 0.15) continue;
      const q = this._spot(v, name); for (const p of q) this._sparks(p, big ? 7 : 4); }
    if (near > 0.2 && R() < 0.35) this._steam(v);
  }
  _end(v) {
    const g = this.g, near = this._near(v), P = v.p, y = P[1] - v.cgH; if (g.sound.thump && near > 0.1) g.sound.thump(9 * near); this._clank(near, 1.1, 92); const c = g.view.pal.cls[v.wheels[0].surf] || [0.4, 0.35, 0.3], q = i => Math.pow(c[i], 0.45);
    if (near > 0.1) for (let i = 0; i < 26 * g.q; i++) { const a = R() * 6.283, s = 2 + R() * 4; g.parts.emit(P[0] + Math.cos(a) * 1.3, y + 0.15, P[2] + Math.sin(a) * 1.3, Math.cos(a) * s, 0.4 + R() * 0.9, Math.sin(a) * s, q(0), q(1), q(2), 0.28, 0.6 + R() * 0.9, 1.3 + R(), -0.05, 1.3); }
    if (v !== g.veh) return; g.feel.tap(0.9, true); if (g.input.pads) g.input.pads.pulse(0.9, 220); if (v.rig.bot && !this.said) { this.said = 1; if (!g.kid) g.hud.tip(this.tip(), 7); }
  }
  tip() { const g = this.g, P = g.input.pads && g.input.pads.connected ? g.input.pads : null; return P ? "Left stick walks, right stick aims. " + gunLabel(g, P, 0) + " attacks, " + gunLabel(g, P, 1) + " blocks, " + gunLabel(g, P, 2) + " is the other move. Tap " + gunLabel(g, P, 3) + " for the next weapon, hold it for all eight." : g.hud.fingers ? "Left stick walks, the right one aims. Tap the weapon key for the next weapon, or hold it and slide to choose." : "W A S D walks, the arrow keys or a drag aim. F attacks, G blocks, R is the other move, B grabs and then throws. T or 1 to 8 change the weapon. E is the truck again."; }
  _spot(v, name) { const P = PARTS[name], k = v.form.k > 0.5, a = k ? P.q : P.p, y = a[1] - v.cgH, z = a[2] - (v.rig.bot ? 0 : AXLE + v.a), m = v.m; return (P.two ? [1, -1] : [1]).map(s => [0, 1, 2].map(i => v.p[i] + m[i] * a[0] * s + m[3 + i] * y + m[6 + i] * z)); }
  _sparks(p, n, vx = 0, vz = 0) { const P = this.g.parts; for (let i = 0; i < n; i++) { const a = R() * 6.283, s = 1.5 + R() * 4; P.emit(p[0], p[1], p[2], vx + Math.cos(a) * s, 0.5 + R() * 3, vz + Math.sin(a) * s, 1, 0.66 + R() * 0.25, 0.3, 1, 0.035 + R() * 0.04, 0.2 + R() * 0.35, 9.8, 0.4); } }
  _steam(v) { const p = v.p, P = this.g.parts, a = R() * 6.283; P.emit(p[0] + Math.cos(a) * 1.2, p[1] + R() * 1.5, p[2] + Math.sin(a) * 1.2, Math.cos(a) * 2.2, 0.6 + R(), Math.sin(a) * 2.2, 0.85, 0.87, 0.9, 0.3, 0.5 + R() * 0.5, 0.7 + R() * 0.5, -0.2, 1.8); }
  // Steel feet dragged along the ground.
  _scrape(v, dt) {
    const g = this.g, L = v.tracks, sp = Math.hypot(v.v[0], v.v[2]), near = this._near(v); if (near > 0.15) for (const f of L.feet) { if (!f.on) continue; const c = g.view.pal.cls[f.surf] || [0.4, 0.35, 0.3], q = i => Math.pow(c[i], 0.45), hard = f.surf === 1 || v.world.arena === undefined && v.world.meta.paved; if (R() < dt * 50 * L.sliding && hard) this._sparks([f.x, f.y + 0.06, f.z], 2, v.v[0] * 0.5, v.v[2] * 0.5); if (R() < dt * 45 * g.q) g.parts.emit(f.x, f.y + 0.1, f.z, v.v[0] * 0.3 + R() - 0.5, 0.6 + R(), v.v[2] * 0.3 + R() - 0.5, q(0), q(1), q(2), 0.3, 0.5 + R() * 0.6, 1.2 + R(), -0.05, 1.2); }
    return Math.min(1, sp / 15) * near * L.sliding;
  }

  // ---------------------------------------------------------------- what it sounds like: all made here, no recordings
  get _out() { const s = this.g.sound, c = s && s.ctx; return !c || !s.master || this.g.paused || s.on === false ? null : [c, s.master]; }
  _buf(c) { if (this.nb && this.nc === c) return this.nb; const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; this.nc = c; return this.nb = b; }
  // A piece of steel locking home: a knock, and a short ring that is not a note.
  _clank(k, hard, f0) {
    const o = this._out; if (!o || k < 0.03) return; const [c, out] = o, t = c.currentTime + R() * 0.02, n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = this._buf(c); nf.type = "bandpass"; nf.frequency.value = f0 * 6; nf.Q.value = 0.8; ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.32 * k * hard + 0.0002, t + 0.003); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); n.connect(nf); nf.connect(ng); ng.connect(out); n.start(t, R() * 0.5); n.stop(t + 0.1);
    for (const [r, a, len] of [[1, 0.3, 0.16], [2.76, 0.1, 0.22], [5.4, 0.05, 0.14]]) { const q = c.createOscillator(), g = c.createGain(); q.type = "sine"; q.frequency.setValueAtTime(f0 * r * 1.06, t); q.frequency.exponentialRampToValueAtTime(f0 * r, t + 0.05); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a * k * hard + 0.0002, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len); q.connect(g); g.connect(out); q.start(t); q.stop(t + len + 0.03); }
  }
  // Pumps and rams for as long as it lasts: up as it stands, down as it folds, with the brakes let off at the start.
  _servo(k, up) {
    const o = this._out; if (!o || k < 0.03) return; const [c, out] = o, t = c.currentTime, T = SECS; const h = c.createBufferSource(), hf = c.createBiquadFilter(), hg = c.createGain(); h.buffer = this._buf(c); hf.type = "highpass"; hf.frequency.value = 2600; hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.16 * k + 0.0002, t + 0.02); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); h.connect(hf); hf.connect(hg); hg.connect(out); h.start(t); h.stop(t + 0.55);
    for (const [type, a, b, v, off] of [["sawtooth", 74, 148, 0.07, 0], ["triangle", 310, 690, 0.05, 0.1], ["triangle", 205, 520, 0.045, 0.6]]) { const q = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lo = up ? a : b, hi = up ? b : a, s = t + off, e = t + T - 0.1; q.type = type; q.frequency.setValueAtTime(lo, s); for (let i = 1; i <= 5; i++) q.frequency.linearRampToValueAtTime(lo + (hi - lo) * i / 5 * (1 + (i % 2 ? 0.12 : -0.06)), s + (e - s) * i / 5); f.type = "lowpass"; f.frequency.value = 1500; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v * k + 0.0002, s + 0.12); g.gain.setValueAtTime(v * k + 0.0002, e - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, e); q.connect(f); f.connect(g); g.connect(out); q.start(s); q.stop(e + 0.05); }
  }
  // Feet sliding: a rough noise for as long as they do.
  _rasp(k) {
    const s = this.g.sound, c = s && s.ctx; if (!c || !s.master) return; if (!this.noise) { if (k < 0.05) return; const o = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); o.buffer = this._buf(c); o.loop = true; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.5; a.gain.value = 0; o.connect(f); f.connect(a); a.connect(s.master); o.start(); this.noise = { o, a, k: 0 }; }
    const want = this.g.paused ? 0 : k * 0.3; if (Math.abs(want - this.noise.k) > 0.01) { this.noise.k = want; this.noise.a.gain.setTargetAtTime(want, c.currentTime, 0.06); }
  }
  dispose() { if (this.noise) { try { this.noise.o.stop(); } catch (e) { /* never started */ } this.noise.a.disconnect(); this.noise = null; } }
}
