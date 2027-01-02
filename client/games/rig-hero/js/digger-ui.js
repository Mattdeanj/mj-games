// The driver's side of the bulldozer and the excavator (the owner, 2026-12-28: "The excavator probably should have its own control for the
// digger thing. Think through that. Give good options both for the phone and for remotes"). js/diggers.js moves the steel and the earth.
//  - Bulldozer: driven like any rig, with two keys, Raise and Lower. A tap goes to the next height, holding moves it freely.
//  - Excavator: the left stick drives, any way it is pushed. The house and the bucket follow where the view points, so the stick (or the finger) that
//    looks round is the one that aims the arm, and tilting the view brings the bucket nearer. Dig does what there is to do: Dig, Dump when it
//    is full, Grab with a rig in reach, and Throw. Smash brings the bucket down. On a controller the right trigger digs, the left one lets go and the right bumper smashes (js/pad-map.js).
// It also does what a bucket does to the other rigs, whoever works it, and the dust, the sound and the plants where the ground was opened.
import { Crosshair } from "./crosshair.js";
import { carried, thrown, blow, struck, ARM } from "./diggers.js";
import { Armory } from "./coppersmith-weapon-fx.js";
import { EarthLink } from "./earth-link.js";
import { DIRT, SAND, SNOW } from "./surfaces.js";

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => x < a ? a : x > b ? b : x, R = Math.random;
const REACH = 7.7, TILT = 7.2, WIDE = 0.42;      // how far out it digs with the view as it is set, m; how much nearer for each radian the view is tilted down; how far off the view a rig may be and still be taken, rad
const SPIN = 0.75;                                // rad off its way at which it turns on the spot first

export class Digs {
  constructor(game) {
    this.g = game; this.sight = null; this.seen = 0; this.look = 0; this.said = {}; this.t = 0; this.link = game.net && game.net.pit && !game.world.meta.arena ? new EarthLink(game) : null; const T = game.veh.tool; if (!T || T.kind === "beast") return;
    this.sight = new Crosshair(game, T.kind === "blade" ? [
      { id: "raise", name: "Raise", code: "KeyR", title: "Raise the blade: tap for the next height, hold to move it", press: () => this._tap(0), state: () => ({ text: this.T.name, fill: clamp((this.T.lift + 0.4) / (this.T.up + 0.4), 0, 1) }) },
      { id: "lower", name: "Lower", code: "KeyF", title: "Lower the blade to cut: tap for the next height, hold to move it", press: () => this._tap(1), state: () => { const f = this.T.load / this.T.cap; return { text: f > 0.97 ? "full" : f > 0.02 ? Math.round(f * 100) + "%" : "empty", fill: f }; } },
    ] : [
      { id: "dig", name: "Dig", code: "KeyF", title: "Dig where the ring is. With a full bucket it dumps, and with a rig in reach it grabs, then throws", press: () => this.scoop(), state: () => this._does() },
      { id: "smash", name: "Smash", code: "KeyR", title: "Bring the bucket down hard", press: () => this.T.smash(), state: () => ({ text: this.T.wait > 0 ? "wait" : "ready", wait: this.T.wait > 0, fill: 1 }) },
    ], { plain: T.kind === "blade", work: true });
    if (T.kind === "arm") game.guns();      // (who is there to be grabbed: js/cannon.js keeps that list)
  }
  get T() { const T = this.g.veh.tool; return T && T.kind !== "beast" ? T : null; }
  // On this ground, by this driver's own rig: not on a stadium's floor or a drag strip.
  get may() { const g = this.g; return !(g.arena || g.derby || g.drag || g.brawl && g.brawl.on || g.world.meta.arena); }
  _tap(i) { const w = this.sight.list[i]; w.tapped = !w.down; }
  _does() {
    const T = this.T, M = T.mode, f = T.load / T.cap; return M === "hold" ? { name: "Throw", text: "holding", fill: Math.max(0, 1 - T.t / 4.5) } : f > 0.02 && M !== "dig" ? { name: "Dump", text: f > 0.97 ? "full" : Math.round(f * 100) + "%", fill: f } : this.prey && !T.busy ? { name: "Grab", text: "in reach", fill: 1 } : !T.dig && !T.busy ? { name: "Grab", text: "no one", wait: true, fill: 0 } : { name: "Dig", text: T.busy ? "working" : "ready", wait: T.busy, fill: T.busy ? f : 1 };
  }
  scoop() { const T = this.T; if (!T) return; if (T.kind === "blade") { T.want = T.want > 0.5 ? -0.2 : T.up; return; } T.scoop(); }
  // The stick as a way on the map -> tracks: it turns while it drives, on the spot when the way is far off its nose, and backs up when that is behind it.
  drive(inp, way, m) {
    const v = this.g.veh, hd = v.heading(); delete inp.go; inp.reverse = false; inp.steer = 0; if (m < 0.03) { inp.drive = 0; inp.brake = 0.8; this.back = false; return; }
    let e = wrap(way - hd); this.back = Math.abs(e) > (this.back ? 1.5 : 2.15); const s = this.back ? -1 : 1; if (this.back) e = wrap(e + Math.PI); const a = Math.abs(e), k = a > SPIN ? 0 : Math.cos(e / SPIN * 1.4);
    inp.brake = 0; inp.steer = clamp(e * 1.9, -1, 1) * (this.back ? -1 : 1) * Math.min(1, 0.35 + m); inp.drive = s * m * Math.max(0, k); inp.reverse = this.back; if (this.back && !inp.drive) inp.steer = -inp.steer;      // (backing up, the wheel works the other way round; standing still there is no backing up)
    if (!inp.drive) inp.reverse = false;
  }
  // Before the physics, once a frame.
  before(dt) {
    const g = this.g, T = this.T, S = this.sight; this.t += dt; if (!T) return; T.dig = this.may; if (!S) return; S.update(); const live = S.live;
    if (T.kind === "blade") {
      const [up, down] = S.list; if (g.kid) { T.key(0); return; } const d = live ? (up.down ? 1 : down.down ? -1 : 0) : 0; if (!d) for (const [w, n] of [[up, 1], [down, -1]]) if (w.tapped && !T.hold) T.nudge(n); up.tapped = down.tapped = false; T.key(d);
      this.hard = T.met > 0.2 && T.lift < -0.05 && T.load < 0.1 && Math.abs(g.veh.fwdSpeed) > 0.4 ? (this.hard || 0) + dt : 0; if (this.hard > 1.2) this._say("hard", "Too hard to cut here."); return;
    }
    // the arm: where the view points, at a reach that goes with its tilt; a rig close to that way is what it is for
    const v = g.veh, view = g.kid ? v.heading() : g.sightLine(), r = clamp(REACH - (g.kid ? 0 : g.camPitch) * TILT, ARM.near + 0.2, ARM.far), c = [v.p[0] + v.m[6] * T.z, v.p[2] + v.m[8] * T.z]; let best = null, off = WIDE;
    for (const o of this._others(v)) { const dx = o.p[0] - c[0], dz = o.p[2] - c[1], L = Math.hypot(dx, dz); if (L > ARM.far + 1.2 || Math.abs(o.p[1] - v.p[1]) > 4) continue; const a = Math.abs(wrap(Math.atan2(dx, -dz) - view)) - 0.8 / Math.max(1, L); if (a < off) { off = a; best = o; } }
    const x = c[0] + Math.sin(view) * r, z = c[1] - Math.cos(view) * r; this.prey = best; T.aim = best ? [best.p[0], best.p[1], best.p[2], best] : [x, g.world.height(x, z), z, null];
  }
  _others(v) { const g = this.g; return g.cannon ? g.cannon.targets(v) : g.guns().targets(v); }
  // Every step of the physics: a rig in a bucket goes where the bucket goes.
  step(dt) {
    const g = this.g; if (g.net) g.veh.no = +String(g.net.you).replace(/\D/g, "") || 0;
    for (const v of this._all()) { const T = v.tool; if (T.kind !== "arm") continue;
      if (T.arsenal && !T.clear) { T.clear = (a, b) => this._clear(a, b); T.mine = o => this._ours(o); T.whose = no => this._whose(no); }
      if (T.far) { const o = T.state && this._mine(T.no); if (o && T.state === 3 && T.arsenal) { T._tug(o, dt); if (o === g.veh) this._say("hooked", "You are on its hooks! Pull away."); } if (o && T.state === 1) { carried(o, T.hang(o), dt); if (o === g.veh) this._say("held", T.fists ? "It has you!" : "Caught in the bucket!"); } while (T.events.length) { const E = T.events.shift(), q = E.e === "tossed" && this._mine(E.no); if (q) { thrown(q, T.fling(q)); g.sound.thump(6); } if (T.arsenal) this.armory.on(v, E); } continue; }
      if (!T.near && !T.far) T.near = () => this._others(v);
      if (T.mode === "hold" && T.prey && this._ours(T.prey)) carried(T.prey, T.hang(T.prey), dt); while (T.events.length) this._happened(v, T.events.shift()); }
  }
  // The rig with that number, whoever moves it.
  _whose(no) { const g = this.g; if (!no) return null; for (const v of g._rigs()) if (v.no === no) return v; for (const r of g.remotes ? g.remotes.values() : []) if (r && r.veh && (r.veh.no || +String(r.id).replace(/\D/g, "")) === no) return r.veh; return null; }
  get armory() { return this._armory || (this._armory = new Armory(this.g)); }
  // Is there nothing solid between two points? (a city's walls, and what stands in an arena)
  _clear(a, b) { const g = this.g, Y = g.derby && g.derby.yard; return !(g.city && g.city.sight(a[0], a[2], b[0], b[2], Math.max(a[1], b[1])) < 1) && !(Y && Y.blocked(a, b)); }
  // The rig with that number, if this game is the one that moves it.
  _mine(no) { const g = this.g; if (!no) return null; if (g.veh.no === no) return g.veh; const c = g.derby && (g.derby.cars || []).find(c => c.veh.no === no && !c.far); return c ? c.veh : null; }
  _all() { const g = this.g, l = []; for (const v of g._rigs()) if (v.tool && v.tool.kind !== "beast") l.push(v); return l; }
  // Online each game moves its own rig (and a derby's host the ones nobody drives).
  _ours(o) { const g = this.g; return !g.net || o === g.veh || !!g.derby && !(g.derby.cars || []).some(c => c.veh === o && c.far); }
  _say(k, text) { const g = this.g; if (this.t - (this.said[k] || -99) < 6) return; this.said[k] = this.t; g.hud.say(text, 3); }
  _happened(v, E) {
    const g = this.g, me = v === g.veh, s = g.sound, o = E.veh, q = E.p || v.tool.teeth, d = Math.hypot(q[0] - g.veh.p[0], q[2] - g.veh.p[2]), near = 1 / (1 + d / 25), shake = k => { if (me || o === g.veh) { g.feel.tap(k, true); if (g.input.pads) g.input.pads.pulse(k, 200); } };
    const B = blow(v, E); const H = g.heist ? g.heist.sling : g; if (B && H.strike) H.strike(B); if (B && me && g.hunted) g.hunted.strike(B); if (o && this._ours(o)) struck(v, E); if (v.tool.arsenal) this.armory.on(v, E);
    switch (E.e) {
      case "nodig": if (me) this._say("nodig", g.derby || g.arena ? "No digging in the arena. Grab or smash instead." : "The ground can't be dug here."); break;
      case "rock": s.clunk(); shake(0.4); break;
      case "full": if (me && E.v < 0.15) this._say("rock", "Too hard to dig here."); break;
      case "slam": { s.thump(9 * near); s.knock && s.knock(near); shake(1); this._burst(q, 26, 5); break; }
      case "crush": if (E.heavy && me) this._say("heavy", "Too heavy to lift."); s.clunk(); s.thump(7 * near); shake(0.9); break;
      case "grab": s.clunk(); shake(0.6); if (o === g.veh) this._say("held", v.tool.fists ? "It has you!" : "Caught in the bucket!"); break;
      case "missed": if (me) this._say("miss", v.tool.fists ? "Nobody in reach." : "It got away."); break;
      case "slip": if (me) this._say("slip", v.tool.fists ? "It slipped out of your hands." : "It slipped out of the bucket."); break;
      case "throw": s.thump(6 * near); shake(0.8); break;
    }
  }
  // Loose earth in the air at a spot: n lumps, thrown up at `up` m/s
  _burst(p, n, up, vx = 0, vz = 0) {
    const g = this.g, c = this.colour, k = g.settings.quality === "low" ? 0.5 : 1; for (let i = 0; i < n * k; i++) g.parts.emit(p[0] + (R() - 0.5) * 1.4, p[1] + 0.1, p[2] + (R() - 0.5) * 1.4, vx + (R() - 0.5) * up, (0.3 + R() * 0.7) * up, vz + (R() - 0.5) * up, c[0], c[1], c[2], 0.95, 0.06 + R() * 0.12, 0.5 + R() * 0.5, 1, 0);
    for (let i = 0; i < n * k / 4; i++) g.parts.emit(p[0] + (R() - 0.5) * 2, p[1] + 0.2, p[2] + (R() - 0.5) * 2, vx * 0.5 + (R() - 0.5) * 1.5, 0.4 + R() * 0.8, vz * 0.5 + (R() - 0.5) * 1.5, c[0] * 1.1 + 0.03, c[1] * 1.1 + 0.03, c[2] * 1.1 + 0.03, 0.2, 0.7 + R() * 0.9, 1.2 + R(), 0.02, 1.4);
  }
  // What freshly dug earth looks like here
  get colour() { if (this._c) return this._c; const w = this.g.world, k = w.meta.dunes || w.meta.biome === "slickrock" ? SAND : w.meta.biome === "polar" ? SNOW : DIRT, c = this.g.view.pal.cls[k], f = k === DIRT ? 0.66 : 0.95; return this._c = [c[0] * f, c[1] * f, c[2] * f]; }
  // After the physics, once a frame.
  after(dt) {
    const g = this.g, w = g.world, W = w.works; let roar = 0; for (const v of this._all()) if (v.tool.arsenal) { if (v.tool.far) v.tool.show(dt); this.armory; } if (this._armory) this._armory.tick(dt);
    for (const v of this._all()) {
      const T = v.tool, near = 1 / (1 + Math.hypot(v.p[0] - g.veh.p[0], v.p[2] - g.veh.p[2]) / 25), act = Math.max(T.cutting * (T.kind === "blade" ? Math.min(1, 0.35 + Math.abs(v.fwdSpeed) * 0.35) : 1), T.shed * 0.6); roar = Math.max(roar, act * near); if (act < 0.05 || near < 0.2) continue;
      const m = v.m, n = act * dt * 60; if (T.kind === "blade") { if (R() < n * 0.8) { const a = (R() - 0.5) * T.w, y = T.at - v.cgH + 0.25 + T.load * 0.08, z = T.z - 0.6; this._burst([v.p[0] + m[0] * a + m[3] * y + m[6] * z, v.p[1] + m[1] * a + m[4] * y + m[7] * z, v.p[2] + m[2] * a + m[5] * y + m[8] * z], 2, 1.6, v.v[0], v.v[2]); } } else if (R() < n * 0.8) this._burst(T.teeth, 3, T.shed > T.cutting ? 0.8 : 2.2);
    }
    this._sound(roar, dt); if (this.link) this.link.tick(dt); if (!W) return; W.settle();
    // grass, loose rocks and small plants where the ground was opened, a few times a second
    this.look -= dt; if (this.look > 0 || W.version === this.seen && W.moved === this.was) return; this.look = 0.35; this.seen = W.version; this.was = W.moved; const p = g.veh.p; if (g.grass) g.grass.cx = Infinity; if (g.forest.cleared) g.forest.cleared(W, p[0], p[2], 24); this._rocks(p);
  }
  // Rocks lying where the ground has come up or gone down are drawn on it.
  _rocks(p) { const w = this.g.world, W = w.works, near = w.rocksNear ? w.rocksNear(p[0], p[2], 20) : []; for (const r of near) { const d = W.at(r[0], r[1]); if (Math.abs(d - (r.on || 0)) > 0.03) { r.on = d; if (!r.dirty) { r.dirty = true; w.moved.push(r); } } } }
  // Steel through earth: a low, rough noise for as long as it cuts or spills.
  _sound(k, dt) {
    const s = this.g.sound, c = s && s.ctx; if (!c || !s.master) return; if (!this.n) { if (k < 0.05) return; const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { q = q * 0.93 + (R() * 2 - 1) * 0.36; d[i] = q * (0.75 + 0.25 * Math.sin(i / 900) * Math.sin(i / 2370)); }
      const o = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); o.buffer = b; o.loop = true; f.type = "lowpass"; f.frequency.value = 520; a.gain.value = 0; o.connect(f); f.connect(a); a.connect(s.master); o.start(); this.n = { o, a, k: 0 }; }
    const want = this.g.paused ? 0 : k * 0.34; if (Math.abs(want - this.n.k) > 0.01) { this.n.k = want; this.n.a.gain.setTargetAtTime(want, c.currentTime, 0.07); }
  }
  // The keys, the mark on the ground where it will dig, and the colour of what it carries; after the camera has moved.
  draw() {
    const g = this.g, T = this.T; if (g.model.digger && !this.dyed) { this.dyed = true; const c = this.colour; g.model.digger.dirt.color.setRGB(c[0], c[1], c[2]); } if (!this.sight || !T) return; const on = !g.done; g.sight = this.sight;
    if (T.kind === "blade") return this.sight.draw(null, null, { on }); let a = T.aim; if (a && !a[3]) a = [a[0], g.world.height(a[0], a[2]) + 0.05, a[2], null]; this.sight.draw(on && !g.kid ? a : null, null, { on, off: T.off });
  }
  tip(P, keys) {
    const L = P && (a => P.label(a)); if (this.T.kind === "blade") return P ? L("up") + " raises the blade, " + L("down") + " lowers it. Tap for the next height, hold to move it. Drive forward to push dirt." : keys ? "W A S D or the arrow keys drive. F lowers the blade, R raises it: tap for the next height, or hold." : "Steer left, pedals right. Tap Lower to drop the blade, then drive forward. Raise lets the dirt go.";
    return P ? "Left stick drives any way you push it, right stick aims the arm. " + L("gas") + " digs or grabs, " + L("brake") + " dumps, " + L("down") + " smashes." : keys ? "W A S D drives, any direction. The arrow keys or a drag aim the arm. F digs, dumps and grabs, R smashes." : "Left stick drives any way you push it. The right one aims the arm, or drag the screen. Dig scoops, then dumps.";
  }
  // A place it was set down at, or a new start: nothing in the bucket.
  dispose() { if (this._armory) this._armory.dispose(); this._armory = null; if (this.link) this.link.dispose(); if (this.n) { try { this.n.o.stop(); } catch (e) { /* never started */ } this.n.a.disconnect(); this.n = null; } if (this.sight) this.sight.dispose(); this.sight = null; }
}
