// The convoy rig: a second rig, driven by the computer, that runs the trail with you. Behind you it follows your own
// tracks, wherever you go, on the route or off it (owner, 2026-12-24: "even if you go off the map, they follow you. With
// the exception being if you told them to go ahead, then they're following the map"); sent ahead it drives the route.
// It climbs with its own lockers and low range when it stops moving, and can be joined to your rig by a tow
// strap so that either one can pull the other. The two rigs push each other aside but do not crash.
import { Vehicle } from "./physics.js";
import { setDown } from "./set-down.js";
import { buildRig } from "./rig-model.js";

export const STRAP_REACH = 12;      // how far apart the two recovery points can be when the strap goes on, m
const GAP_BEHIND = 11, GAP_AHEAD = 13, IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };

export class Convoy {
  constructor(game, rig, asset) {
    this.g = game; this.rig = rig; this.w = game.world;
    const gear = game.convoyGear || game.gear;      // its own gear and mods when it has been given any (the Garage), else the same as yours
    this.veh = new Vehicle(rig, gear, this.w, { rockMu: this.w.meta.biome === "slickrock" ? 1.16 : 1 });
    this.model = buildRig(rig, this.veh, gear, asset); game.scene.add(this.model.root);
    this.mode = "follow"; this.i = 0; this.s = 0; this.inp = IDLE; this.strap = false; this.pulling = false;
    this.stuckT = 0; this.tries = 0; this.back = 0; this.charge = 0; this.downT = 0; this.stuck = false; this.easyT = 0;
    this._a = [0, 0, 0]; this._b = [0, 0, 0];
    this.cr = []; this.k = 0;       // the player's tracks: [x, z, distance along them], and the one this rig is heading for
  }
  // Drop the tracks and start again from where the player is now.
  _fresh() { const me = this.g.veh; this.cr = me ? [[me.p[0], me.p[2], 0]] : []; this.k = 0; }
  // Lay a track point every 1.5 m the player moves; a jump (reset, Go to, map) starts a new trail. True on a jump.
  _track() {
    const me = this.g.veh, C = this.cr; if (!C.length) { this._fresh(); return false; }
    const l = C[C.length - 1], d = Math.hypot(me.p[0] - l[0], me.p[2] - l[1]);
    if (d > 25) { this._fresh(); return true; }
    if (d > 1.5) { C.push([me.p[0], me.p[2], l[2] + d]); if (this.k > 600) { C.splice(0, 400); this.k -= 400; } }
    return false;
  }
  // Set down just behind the player, facing the same way: on the route when the player is on it, else on the ground behind.
  placeBehind() {
    const w = this.w, me = this.g.veh, v = this.veh; w.nearestOnPath(me.p[0], me.p[2], -1, 200);
    if (w.nd < 12 && !w.meta.free) { this.place(w.ns - GAP_BEHIND); return; }
    const hd = me.heading(), fx = Math.sin(hd), fz = -Math.cos(hd); let x = me.p[0] - fx * GAP_BEHIND, z = me.p[2] - fz * GAP_BEHIND;
    for (const a of [0.6, -0.6, 1.2, -1.2, 2.2, -2.2]) { if (w.waterDepth(x, z, w.height(x, z)) < 0.6) break; x = me.p[0] - Math.sin(hd + a) * GAP_BEHIND; z = me.p[2] + Math.cos(hd + a) * GAP_BEHIND; }
    v.place(x, z, hd); v.winch = null; this.unstrap(); for (let i = 0; i < 90; i++) v.step(1 / 60, IDLE);
    v.events.length = 0; this.i = w.nearestOnPath(x, z, -1, 200); this.s = w.ns;
    this.stuckT = 0; this.tries = 0; this.back = 0; this.charge = 0; this.downT = 0; this.stuck = false; this._fresh();
  }
  // Set down on the trail at s and let it settle.
  place(s, way = 0) {
    const o = {}, v = this.veh; s = Math.max(0, Math.min(this.w.length - 4, s)); v.winch = null; this.unstrap();
    s = setDown(this.w, v, s, way); this.w.pathAt(s, o);
    v.events.length = 0; this.i = this.w.nearestOnPath(o.x, o.z); this.s = this.w.ns;
    this.stuckT = 0; this.tries = 0; this.back = 0; this.charge = 0; this.downT = 0; this.stuck = false; this._fresh();
  }
  // In front of the player's rig, the way it points.
  ahead() { const me = this.g.veh, v = this.veh, hd = me.heading(); return (v.p[0] - me.p[0]) * Math.sin(hd) - (v.p[2] - me.p[2]) * Math.cos(hd) > 0; }
  // The strap runs from the back of whichever rig is in front to the front of the one behind.
  strapOn() {
    const me = this.g.veh, v = this.veh, front = this.ahead(), a = me.hook(front ? 1 : -1, this._a), b = v.hook(front ? -1 : 1, this._b);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d > STRAP_REACH) return d;
    const len = Math.max(3, d + 0.3);
    me.strap = { ax: b[0], ay: b[1], az: b[2], len, end: front ? 1 : -1, tension: 0 };
    v.strap = { ax: a[0], ay: a[1], az: a[2], len, end: front ? -1 : 1, tension: 0 };
    this.strap = true; this.pulling = front; this.stuckT = 0; this.tries = 0;
    return 0;
  }
  unstrap() { this.strap = false; this.pulling = false; this.veh.strap = null; if (this.g.veh) this.g.veh.strap = null; }

  // What the computer does at the wheel this step.
  _drive(dt) {
    const w = this.w, v = this.veh, g = this.g, me = g.veh;
    this.i = w.nearestOnPath(v.p[0], v.p[2], this.i, 60); const s = this.s = w.ns; this.off = w.nd;
    const lead = this.mode === "lead"; let ds, tx, tz, grade;
    if (lead) {
      ds = g.s + GAP_AHEAD - s;
      // pull out to the side to get past the player, and tuck back in once clear
      const passing = s < g.s + 7 && s > g.s - 16;
      const o = {}; w.pathAt(s + 4 + Math.abs(v.fwdSpeed) * 0.9, o);
      const side = passing ? -3.3 : 0; tx = o.x - o.hz * side; tz = o.z + o.hx * side;
      const a = {}, b = {}; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
      grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    } else {
      // behind: along the player's own tracks, to a point a gap short of the player
      const C = this.cr, n = C.length - 1, dk = q => Math.hypot(C[q][0] - v.p[0], C[q][1] - v.p[2]);
      while (this.k < n && (dk(this.k) < 4 || dk(this.k + 1) <= dk(this.k))) this.k++;
      const k = Math.min(this.k, n), j = Math.min(n, k + Math.floor((2.5 + Math.abs(v.fwdSpeed) * 0.9) / 1.5));
      ds = dk(k) + C[n][2] - C[k][2] - GAP_BEHIND; tx = C[j][0]; tz = C[j][1];
      if (Math.hypot(me.p[0] - v.p[0], me.p[2] - v.p[2]) < GAP_BEHIND - 2) ds = Math.min(ds, 0);      // close enough, however the tracks wind
      const dj = Math.max(3, dk(j)); grade = (w.height(tx, tz) - w.height(v.p[0], v.p[2])) / dj; if (dk(j) < 3) grade = 0;
    }
    let err = Math.atan2(tx - v.p[0], -(tz - v.p[2])) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    let target;
    if (this.strap && this.pulling) target = 1.5;                                  // towing the player: a steady crawl
    else if (this.strap) target = Math.max(0, me.fwdSpeed) + 0.4;                  // being towed: help, never push
    else if (ds <= 0) target = 0;                                                  // in place: wait
    else target = Math.min(lead ? 9 : 11, Math.max(0, me.fwdSpeed) + ds * 0.35);
    target = Math.min(target, 9 / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5)); if (grade < -0.2) target = Math.min(target, 2.2);
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + (target > 0.1 ? Math.max(0, grade) * 1.2 : 0))), brake = 0;
    if (target < 0.1) { drive = 0; brake = 1; } else if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    let steer = Math.max(-1, Math.min(1, err * 2.2));
    if (this.charge > 0 && this.back <= 0) { this.charge -= dt; drive = Math.max(drive, 0.6); }
    if (this.back > 0) { this.back -= dt; steer = -steer; if (v.fwdSpeed > -1.2) { drive = -0.5; brake = 0; } else { drive = 0; brake = 0.6; } }
    else if (v.fwdSpeed < 0.3 && drive > 0.3) {
      // not moving under power: work through the rig's own controls, the way a driver would
      this.stuckT += dt;
      if (this.stuckT > 1.5) {
        if (v.tc !== "4L" && v.kit.ranges.indexOf("4L") >= 0) v.setTC("4L"); else if (!v.rearLock && v.kit.rl) v.rearLock = true; else if (!v.frontLock && v.canLock(true)) v.frontLock = true; else if (!v.sway && v.kit.sway) v.sway = true; else if (v.pressure < 2) v.pressure = 2;
        else { this.tries++; if (this.tries > 3 && !this.strap) { this.back = 2.0; this.charge = 2.5; this.tries = 0; } if (this.tries > 1) this.stuck = true; }
        this.stuckT = 0.6;
      }
    } else { this.stuckT = Math.max(0, this.stuckT - dt); if (v.fwdSpeed > 1) { this.stuck = false; this.tries = 0; } }
    // lock up before a hard obstacle instead of waiting to get stuck in it: low range and the rear locker for a 3, the front as well from a 4
    const ob = w.obstacles.find(o => s > o.s0 - 12 && s < o.s1 + 4);
    if (ob && ob.rating >= 3) { this.easyT = 0; if (v.tc !== "4L" && Math.abs(v.fwdSpeed) < 3) v.setTC("4L"); if (v.tc === "4L") { v.rearLock = true; if (ob.rating >= 4) v.frontLock = v.sway = true; } }
    // back to an easy setup once it has been rolling freely for a while
    if (v.fwdSpeed > 4) { this.easyT += dt; if (this.easyT > 6 && v.tc === "4L") { v.setTC("4H"); v.rearLock = v.frontLock = false; v.sway = false; } } else this.easyT = 0;
    return { drive, brake, steer, reverse: drive < 0, handbrake: false };
  }
  // One physics step for the convoy rig, after the player's. Returns a line for the HUD when something happens.
  step(dt) {
    const v = this.veh, me = this.g.veh; let note = null;
    // the strap's far ends, and two rigs that touch push each other apart
    if (this.strap) {
      const a = me.hook(me.strap.end, this._a), b = v.hook(v.strap.end, this._b);
      me.strap.ax = b[0]; me.strap.ay = b[1]; me.strap.az = b[2]; v.strap.ax = a[0]; v.strap.ay = a[1]; v.strap.az = a[2];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > me.strap.len + 5) { this.unstrap(); note = "The strap came off."; }
    }
    const dx = v.p[0] - me.p[0], dz = v.p[2] - me.p[2], d = Math.hypot(dx, dz) || 1, reach = (v.L + me.L) * 0.5 + 0.5;
    if (d < reach && Math.abs(v.p[1] - me.p[1]) < 2.5) {
      const f = Math.min(40000, (reach - d) * 30000), fx = dx / d * f, fz = dz / d * f;
      v.push = [fx, fz]; me.push = [-fx, -fz];
    } else { v.push = null; me.push = null; }
    const jumped = this._track();
    if (this.mode !== this._mode) { this._mode = this.mode; this._fresh(); }
    this.inp = this.g.done || this.g.busy > 0 ? IDLE : this.drag ? this.drag(dt) : this._drive(dt);      // drag: the strip drives it (js/drag.js)
    v.step(dt, this.inp);
    // on its roof, lost, or left far behind: set it back down near the player, out of the way
    this.downT = v.upY < 0.35 ? this.downT + dt : 0;
    if (this.drag) return note;
    const lead = this.mode === "lead", far = Math.hypot(v.p[0] - me.p[0], v.p[2] - me.p[2]);
    // on its roof, lost, or left far behind: leading, back onto the route ahead; following, set down behind the player wherever that is
    if (!isFinite(v.p[0] + v.p[1] + v.p[2]) || this.downT > 4 || (lead ? Math.abs(this.s - this.g.s) > 130 || this.off > 40 : far > 130 || jumped && far > 30)) {
      const was = this.downT > 4 ? " is back on its wheels." : " caught up.";
      if (lead) this.place(this.g.s + GAP_AHEAD); else this.placeBehind(); note = this.rig.name + was;
    }
    return note;
  }
  sync() { this.model.sync(this.inp); }
  dispose() { this.unstrap(); if (this.g.veh) this.g.veh.push = null; this.model.dispose && this.model.dispose(); }
}
