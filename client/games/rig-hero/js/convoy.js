// The convoy rig: a second rig, driven by the computer, that runs the trail with you. Behind you it follows your own
// tracks, wherever you go, on the route or off it (owner, 2026-12-24: "even if you go off the map, they follow you. With
// the exception being if you told them to go ahead, then they're following the map"); sent ahead it drives the route.
// Stuck, it does what the hints would tell you to (js/coach.js), its winch last of all; come back towards it and it backs up
// out of your way. It can be joined to your rig by a tow strap so that either one can pull the other. Two rigs that touch: js/contact.js.
import { Vehicle } from "./physics.js";
import { touch, trunks } from "./contact.js";
import { setDown } from "./set-down.js";
import { smokeAt } from "./slicks.js";
import { lineTo, tether, closing, gapOf, towed, SNAP } from "./tie.js";
import { buildRig } from "./rig-model.js";
import { Coach } from "./coach.js";
import { MODES, SURFACES, SAND, MUD, SNOW, ASPHALT } from "./surfaces.js";

export const STRAP_REACH = 12;      // how far apart the two recovery points can be when the strap goes on, m
const GAP_BEHIND = 11, GAP_AHEAD = 13, ROOM = 10.5, MEET = 9, BEND_G = 0.9, BEND_BRAKE = 1.2, IDLE = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
// On tarmac it drives like traffic, not like a trail rig. ROAD_LAT, ROAD_TIP: share of the tires' grip, and of the pull that would lift a
// wheel, it takes a bend with · ROAD_BRAKE: m/s², what it plans to slow at · HEADWAY: seconds behind (or ahead of) you, on top of the gap
const ROAD_LAT = 0.6, ROAD_TIP = 0.6, ROAD_BRAKE = 4.5, HEADWAY = 0.7, G = 9.81;
const CATCH = 30, LOST = 25, LOOP = 40, BITE = [1.05, 0.6], TURN_R = 6;      // m behind you where it leaves your tracks for the road, m off the road where it counts as lost; tracks looked over for a loop (points, 1.5 m apart); a second bite starts and ends at this angle (rad); the circle it can turn (m)
// Following you through a town · WALL_ROOM: m it leaves between its side and a wall you brushed · TIGHT: m/s it takes such a squeeze at ·
// T_LOOK: how far ahead it aims, m, and more per m/s · T_HOLD: m it steers back for each metre it is off its line · T_FAST: m/s
// by which it drives as on any road again: held that hard at speed it swings from side to side
const TURN = 4, CATCH_UP = 17;      // m/s: the slowest it takes a tight corner at full lock; the quickest it makes up ground in a town
const WALL_ROOM = 0.45, TIGHT = 4.5, T_LOOK = [2.5, 0.4], T_HOLD = 1.3, T_FAST = 13;
const EDGE_FREE = 0.4, EDGE_STEER = 0.6;      // m off the middle before it minds the edge; wheel per metre beyond that

export class Convoy {
  constructor(game, rig, asset) {
    this.g = game; this.rig = rig; this.w = game.world;
    const gear = game.convoyGear || game.gear;      // its own gear and mods when it has been given any (the Garage), else the same as yours
    this.veh = new Vehicle(rig, gear, this.w, { rockMu: this.w.meta.biome === "slickrock" ? 1.16 : 1 }); this.veh.fine = true;      // its driver measures out the throttle in towns and behind you: the livelier road pedal is for a foot (js/physics.js)
    this.model = asset ? buildRig(rig, this.veh, gear, asset) : null; if (this.model) game.scene.add(this.model.root);      // no model: the tests
    this.mode = "follow"; this.i = 0; this.s = 0; this.inp = IDLE; this.strap = false; this.pulling = false;
    this.downT = 0; this._calm();
    this._a = [0, 0, 0]; this._b = [0, 0, 0];
    this.trust = 1; this._wideT = 0;      // how much of that grip it counts on: less for a while after it has run wide
    this.cr = []; this.k = 0;       // the player's tracks: [x, z, distance along them], and the one this rig is heading for
  }
  // Nothing in hand: a fresh start for the driver, with the rig as it is.
  _calm() {
    this.coach = new Coach(false); this.cool = 0; this.wait = 0; this.then = null; this.back = 0; this.half = 0; this.burst = 0; this.firm = 0; this.shift = 0; this.stuck = false; this.easyT = 0; this.way = 0; this.metT = 0; this.bite = null; this.biteT = 0; this.softT = 0; this.roadT = 0; this.lostT = 0;
    this.hx = [];      // where this rig itself has been, to back up along
  }
  // Drop the tracks and start again from where the player is now.
  _fresh() { const me = this.g.veh; this.cr = me ? [[me.p[0], me.p[2], 0]] : []; this.k = 0; this.last = me ? [me.p[0], me.p[2]] : null; }
  // Lay a track point every 1.5 m the player moves; a jump (reset, Go to, map) starts a new trail. True on a jump.
  _track() {
    const me = this.g.veh, C = this.cr; if (!C.length) { this._fresh(); return false; }
    const l = C[C.length - 1], q = this.last || l, d = Math.hypot(me.p[0] - q[0], me.p[2] - q[1]);
    if (d > 25) { this._fresh(); return true; }
    if (d > 1.5) {
      // in a city, where you brushed a wall or a post it leaves itself room: your line, moved over by what its own width needs
      this.last = [me.p[0], me.p[2]]; const at = this.g.city && this.g.city.clear ? this.g.city.clear(me.p[0], me.p[2], me.p[1] - 1.2, this.rig.w * 0.55 + WALL_ROOM) : this.last; C.push([at[0], at[1], l[2] + d, Math.hypot(at[0] - me.p[0], at[1] - me.p[2]) > 0.05]);
      if (this.k > 600) { C.splice(0, 400); this.k -= 400; } }
    return false;
  }
  // Set down just behind the player, facing the same way: on the route when the player is on it, else on the ground behind.
  placeBehind() {
    const w = this.w, me = this.g.veh, v = this.veh; w.pass(w.nearestOnPath(me.p[0], me.p[2], -1, 200), this.g.s);
    if (w.nd < 12 && !w.meta.free) { const s = w.ns, o = w.pathAt(s, {}), h = me.heading(); if (Math.sin(h) * o.hx - Math.cos(h) * o.hz < -0.3) this.place(s + GAP_BEHIND, 0, true); else this.place(s - GAP_BEHIND); return; }      // (turned round, behind you is further up the trail)
    const hd = me.heading(), fx = Math.sin(hd), fz = -Math.cos(hd); let x = me.p[0] - fx * GAP_BEHIND, z = me.p[2] - fz * GAP_BEHIND;
    for (const a of [0.6, -0.6, 1.2, -1.2, 2.2, -2.2]) { if (w.waterDepth(x, z, w.height(x, z)) < 0.6) break; x = me.p[0] - Math.sin(hd + a) * GAP_BEHIND; z = me.p[2] + Math.cos(hd + a) * GAP_BEHIND; }
    v.place(x, z, hd); v.winch = null; this.unstrap(); this.unwinch(); for (let i = 0; i < 90; i++) v.step(1 / 60, IDLE);
    v.events.length = 0; this.i = w.pass(w.nearestOnPath(x, z, -1, 200), this.g.s); this.s = w.ns;
    this.downT = 0; this._calm(); this._fresh();
  }
  // Set down on the trail at s and let it settle.
  place(s, way = 0, back = false) {
    const o = {}, v = this.veh, len = this._loop(); if (len) s = (s + len) % len; s = Math.max(0, Math.min(this.w.length - 4, s)); v.winch = null; this.unstrap(); this.unwinch();
    s = setDown(this.w, v, s, way, back); this.w.pathAt(s, o);
    v.events.length = 0; this.i = this.w.pass(this.w.nearestOnPath(o.x, o.z), s); this.s = this.w.ns;
    this.downT = 0; this._calm(); this._fresh();
  }
  // Already going, the way it points: set down on a road behind a rig that is not waiting for it, it would only be left behind again.
  _rolling(sp) { const v = this.veh, m = v.m; v.v[0] = -m[6] * sp; v.v[1] = -m[7] * sp; v.v[2] = -m[8] * sp; for (const wh of v.wheels) wh.w = sp / v.r; if (v.tracks) v.tracks.reset(sp); }
  // In front of the player's rig, the way it points.
  ahead() { const me = this.g.veh, v = this.veh, hd = me.heading(); return (v.p[0] - me.p[0]) * Math.sin(hd) - (v.p[2] - me.p[2]) * Math.cos(hd) > 0; }
  // The strap runs from the back of whichever rig is in front to the front of the one behind.
  strapOn() {
    const me = this.g.veh, v = this.veh, front = this.ahead(), a = me.hook(front ? 1 : -1, this._a), b = v.hook(front ? -1 : 1, this._b);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d > STRAP_REACH) return d;
    this.unwinch();
    const len = Math.max(3, d + 0.3);
    me.strap = { ax: b[0], ay: b[1], az: b[2], len, end: front ? 1 : -1, tension: 0 };
    v.strap = { ax: a[0], ay: a[1], az: a[2], len, end: front ? -1 : 1, tension: 0 };
    this.strap = true; this.pulling = front; v.winch = null; this._calm();
    return 0;
  }
  unstrap() { this.strap = false; this.pulling = false; this.veh.strap = null; if (this.g.veh) this.g.veh.strap = null; }
  // Your winch line run to this rig (tie.js). Returns a line for the HUD if it cannot be done.
  winchOn() {
    const me = this.g.veh, v = this.veh, L = lineTo(this.g, v); if (typeof L === "string") return L;
    if (this.strap) this.unstrap();
    me.winch = this.line = L; v.strap2 = tether(me.hook(L.end, this._a), L.len, L.far); v.winch = null; this._calm(); return "";
  }
  unwinch() { const L = this.line; if (!L) return; this.line = null; this.veh.strap2 = null; if (this.g.veh && this.g.veh.winch === L) this.g.veh.winch = null; this._calm(); this._fresh(); }
  // One tension, worked out at your end, and this rig feels what yours felt, the other way.
  _winched(dt) {
    const L = this.line, v = this.veh, me = this.g.veh, st = v.strap2; if (me.winch !== L || !st) { this.unwinch(); return null; }
    const a = me.hook(L.end, this._a), b = v.hook(L.far, this._b); L.ax = b[0]; L.ay = b[1]; L.az = b[2]; st.ax = a[0]; st.ay = a[1]; st.az = a[2]; st.len = L.len;
    L.vr = closing(v, a, b); st.give = (L.imp || 0) / dt; L.imp = 0;
    if (gapOf(a, b) > L.len + SNAP) { this.unwinch(); return "The winch line came off."; }
    return null;
  }
  // Its driver goes by your brake: held, you are the anchor and it comes to you; off, it holds still and you go to it.
  _onLine() { const i = this.g.inp; return i && (i.brake > 0.3 || i.handbrake) ? towed(this.veh, this.veh.strap2) : IDLE; }

  // How fast to be going now for the bends in the next 20 m: what each can be taken at, and the braking distance to it.
  _bendSpeed(s) {
    if (this._bs && Math.abs(this._bs[0] - s) < 0.7) return this._bs[1];
    const o = {}, h = []; for (let d = 0; d <= 24; d += 3) { this.w.pathAt(Math.min(this.w.length, s + d), o); h.push(Math.atan2(o.hx, -o.hz)); }
    let top = 99, most = 0;
    for (let i = 0; i + 2 < h.length; i++) {
      const k = Math.abs(Math.atan2(Math.sin(h[i + 2] - h[i]), Math.cos(h[i + 2] - h[i]))) / 6; if (k < 0.03) continue;
      if (i < 3) most = Math.max(most, k); top = Math.min(top, Math.sqrt(BEND_G / k + 2 * BEND_BRAKE * Math.max(0, i * 3 - 1)));
    }
    this._bs = [s, Math.max(1.3, top), most]; return this._bs[1];
  }
  // A shelf road: where the ground falls away beside the line it is aiming for, it keeps to the inside. Returns the shift, and
  // under 1 where the road leans or has an edge like that, to go gently.
  _shelf(x, z, s) {
    const o = this._so || (this._so = {}), w = this.w; w.pathAt(Math.min(this.w.length, s + 5), o);
    const H = q => w.height(x - o.hz * q, z + o.hx * q), y = H(0), l = H(-1.6) - y, r = H(1.6) - y, L = l < -0.45, R = r < -0.45;
    const side = R && !L && l < 0.7 ? -0.6 : L && !R && r < 0.7 ? 0.6 : 0;
    return [-o.hz * side, o.hx * side, L || R || Math.abs(l - r) > 0.8 ? 0.5 : 1];
  }
  // How far it has drifted from the middle of the road towards a side where the ground falls away, m: plus to the right, 0 where
  // there is no drop on that side. Aiming at a point ahead cuts the inside of a bend, and on a shelf road that can be the edge.
  _drift(s) {
    if (this.off > 5) return 0;
    const o = this._do || (this._do = {}), w = this.w, p = this.veh.p; w.pathAt(s, o);
    const d = -(p[0] - o.x) * o.hz + (p[2] - o.z) * o.hx, q = Math.sign(d); if (Math.abs(d) < EDGE_FREE) return 0;
    const drop = m => w.height(o.x, o.z) - w.height(o.x - o.hz * q * m, o.z + o.hx * q * m);
    return Math.max(drop(3), drop(4)) > 0.7 ? d - q * EDGE_FREE : 0;
  }
  // You are over the edge or well off the route (looked up twice a second).
  _youOff() {
    if (!(this._yt-- > 0)) { this._yt = 30; const me = this.g.veh; this.w.nearestOnPath(me.p[0], me.p[2], -1, 200); this._yo = this.w.nd > 15 || me.upY < 0.5; }
    return this._yo;
  }
  // How far ahead to aim, m: near in a tight bend, so that it does not cut the inside of it.
  _look(s) { this._bendSpeed(s); const v = Math.abs(this.veh.fwdSpeed); return this.off < 8 && this._bs[2] > 0.1 ? 3 + v * 0.5 : 4 + v * 0.9; }
  // Your tracks leave the road ahead of it for a drop: down more than a rig can drive, within the next few metres.
  _drop() {
    const w = this.w, C = this.cr, n = C.length - 1, v = this.veh; let y = w.height(v.p[0], v.p[2]), x = v.p[0], z = v.p[2];
    for (let j = this.k; j <= n && j < this.k + 7; j++) { const h = w.height(C[j][0], C[j][1]), d = Math.hypot(C[j][0] - x, C[j][1] - z); if (d < 0.8) continue; if ((y - h) / d > 0.62) { w.nearestOnPath(C[j][0], C[j][1], this.i, 60); if (w.nd > 4) return true; } y = h; x = C[j][0]; z = C[j][1]; }
    return false;
  }
  _byRoad(from, to) { const C = this.cr = [], o = {}; let l = 0; for (let q = from + 1.5; q < to; q += 1.5) { this.w.pathAt(q, o); C.push([o.x, o.z, l]); l += 1.5; } const me = this.g.veh.p; C.push([me[0], me[2], l]); this.k = 0; }
  // Well behind, and you are on the road: it comes by the road, and not by every place where you slid off it and climbed back.
  _catchUp(dt, s) {
    const g = this.g, me = g.veh.p, p = this.veh.p; if ((this.roadT -= dt) > 0 || this.off > 8 || g.s < s + 15 || g.s > s + 160 || Math.hypot(me[0] - p[0], me[2] - p[2]) < CATCH) return;
    this.roadT = 4; this.w.nearestOnPath(me[0], me[2], -1, 200); if (this.w.nd < 4) this._byRoad(s, g.s);
  }
  // Down a hillside while you drive on along the road: not worth waiting until it is 130 m away.
  _lost(dt) {
    if (this.strap || this.line || this.off < LOST) { this.lostT = 0; return false; }
    this.lostT += dt; if (this.lostT < 6) return false;
    const me = this.g.veh; this.lostT = 0; this.w.nearestOnPath(me.p[0], me.p[2], -1, 200); return this.w.nd < 4 && me.upY > 0.5;
  }
  // You backed and filled, or went round a rock twice: where your tracks come back past it, it takes them up from there.
  _skipLoop(C, n) {
    const w = this.w, p = this.veh.p, y = w.height(p[0], p[2]);
    for (let j = Math.min(n, this.k + LOOP); j > this.k + 3; j--) if (Math.hypot(C[j][0] - p[0], C[j][1] - p[2]) < 3 && Math.abs(w.height(C[j][0], C[j][1]) - y) < 1) { this.k = j; return; }
  }
  // Where it wants to go lies inside the circle it can turn: a second bite, as you would take it. It stops, and backs up with the
  // wheel the other way until the nose points round the bend, a car's length at most, and not where the ground behind falls away.
  _bite(dt, err, d, R = TURN_R, fast = 3) {
    const v = this.veh, w = this.w; let b = this.bite; const side = Math.sign(err), a = Math.abs(err);
    if (!b) {
      this.biteT -= dt; if (this.biteT > 0 || a < BITE[0] || Math.abs(v.fwdSpeed) > fast || this.back > 0) return null;
      if (Math.hypot(d * Math.sin(a) - R, d * Math.cos(a)) > R - 0.3 && a < 2) return null;
      const hd = v.heading(), q = v.L / 2 + 2.5, x = v.p[0] - Math.sin(hd) * q, z = v.p[2] + Math.cos(hd) * q, y = w.height(v.p[0], v.p[2]) - w.height(x, z);
      if (y > 0.45 * q || y < -0.6 * q || this._behind(x, z)) { this.biteT = 0.5; return null; }
      b = this.bite = { side, x: v.p[0], z: v.p[2], t: 0 };
    }
    b.t += dt; const went = Math.hypot(v.p[0] - b.x, v.p[2] - b.z), rolling = v.fwdSpeed > 0.5 && b.t < 1;
    if (a < BITE[1] || side !== b.side && a < 2.5 || went > 4.5 && !rolling || b.t > 6) { this.bite = null; this.biteT = 2.5; return null; }
    if (rolling) return { drive: 0, brake: 1, steer: b.side, reverse: false, handbrake: false };
    return { drive: v.fwdSpeed < -1.4 ? 0 : -Math.min(1, 0.5 + Math.max(0, -v.pitch) * 1.4), brake: v.fwdSpeed < -1.8 ? 0.5 : 0, steer: -b.side, reverse: true, handbrake: false };
  }
  // In a town: a wall between it and (x, z), where its tail would back up to, or a car there.
  _behind(x, z) {
    const c = this.g.city, p = this.veh.p; if (!c || !c.sight) return false;
    return c.sight(p[0], p[2], x, z, p[1] - 1.2) < 1 || !!c.traffic && c.traffic.spots.some(q => q.on && Math.hypot(q.x - x, q.z - z) < 3.5);
  }
  _makeWay(dt) {
    const me = this.g.veh, v = this.veh, H = this.hx, l = H[H.length - 1], x = v.p[0], z = v.p[2];
    if (this.way <= 0 && (!l || Math.hypot(x - l[0], z - l[1]) > 1.2)) { H.push([x, z]); if (H.length > 60) H.shift(); }
    if (this.strap || this.mode === "lead") return null;
    const dx = x - me.p[0], dz = z - me.p[2], d = Math.hypot(dx, dz) || 1, hd = v.heading(), nose = -(dx * Math.sin(hd) - dz * Math.cos(hd)) / d;
    const mh = me.heading(), at = (dx * Math.sin(mh) - dz * Math.cos(mh)) / d, close = (me.v[0] * dx + me.v[2] * dz) / d, asks = me.drive * at > 0.15;      // closing on it, or on the pedal towards it
    // Past it on the other leg of a hairpin or a doubled back street, or still swinging round to there: that is not coming at it. It stays on your tracks.
    const C = this.cr, loop = C.length > 1 && C[C.length - 1][2] - C[Math.min(this.k, C.length - 1)][2] > d + 8, yaw = Math.abs(Math.atan2(Math.sin(mh - this._mh), Math.cos(mh - this._mh))) / dt; this._mh = mh;
    const by = loop && me.fwdSpeed > 2 && (d * Math.sqrt(Math.max(0, 1 - at * at)) > me.halfTrack + v.halfTrack + 0.5 || yaw > 0.25);
    if (nose > 0.5 && d < ROOM && Math.abs(at) > 0.5 && (close > 0.3 || asks) && !by) this.way = 0.8; else this.way -= dt;
    // Nose to nose: you have turned round and want by. It backs up for you, but not for ever: where it has nowhere left to go, it is behind you soon (step).
    this.metT = nose > 0.5 && at > 0.5 && d < ROOM + 1 && (close > 0.3 || asks) && !by ? this.metT + dt * (Math.abs(v.fwdSpeed) < 0.5 ? 3 : 1) : Math.max(0, this.metT - dt / 2);
    if (this.way <= 0) return null;
    while (H.length > 1 && (Math.hypot(H[H.length - 1][0] - x, H[H.length - 1][1] - z) < 2.5 || (H[H.length - 1][0] - x) * Math.sin(hd) - (H[H.length - 1][1] - z) * Math.cos(hd) > 0)) H.pop();
    const q = H[H.length - 1]; let e = q ? Math.atan2(q[0] - x, -(q[1] - z)) - hd - Math.PI : 0; e = Math.atan2(Math.sin(e), Math.cos(e));
    const want = Math.min(3, Math.max(0, close) + (ROOM + 0.5 - d) * 0.6), go = want + v.fwdSpeed;      // backwards, so fwdSpeed is negative
    if (this.cr.length) this._fresh();      // your old tracks lead through you now: start again from where you are
    return { drive: want < 0.15 ? 0 : -Math.max(0, Math.min(1, go * 0.9)), brake: want < 0.15 ? 1 : go < -0.8 ? 0.4 : 0, steer: Math.max(-1, Math.min(1, -e * 2)), reverse: true, handbrake: false };
  }
  // Stuck: one thing at a time, the way the hints call it. True while it has to stand still for it.
  _unstick(dt, drive) {
    const v = this.veh, w = this.w, c = this.coach, W = v.winch;
    if (W && (W.dist < 5 || W.len <= 1.8 || (W.ax - v.p[0]) * -v.m[6] + (W.az - v.p[2]) * -v.m[8] < 2 || (this.winchT -= dt) < 0)) v.winch = null;      // up to the anchor, past it, or it isn't helping
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return true; if (this.then) { this.then(); this.then = null; } return false; }
    c.watch(dt, v, drive, this.back > 0); this.cool -= dt; this.stuck = c.stuck > 1.2 && c.said.length > 3;
    if (this.cool > 0 || this.back > 0) return false;
    const a = c.next(v, { drive, has: id => id === "shovel" || id === "winch" && !this.strap, boards: 0 }); if (!a) return false;
    this.cool = 2; const id = a.do;
    if (id === "4H" || id === "4L") { this.wait = 0.6; this.then = () => v.setTC(id); }
    else if (id === "dig") { this.wait = 3; this.then = () => { for (const wh of v.wheels) { wh.sink = 0; w.fill(wh.px, wh.pz, 1.1, 0.15); } }; }
    else if (id === "air") v.pressure = Math.min(2, v.pressure + 1);
    else if (id.startsWith("mode-")) v.mode = id.slice(5);
    else if (id === "rear") v.rearLock = true; else if (id === "front") v.frontLock = true; else if (id === "sway") v.sway = true;
    else if (id === "burst") this.burst = 2;      // mud packed in the tread: spin it clear
    else if (this.strap) return false;      // on the strap: no backing up, no winch
    else if (id === "half") { this.back = 2.5; this.half = 10; }
    else if (id === "run") this.back = 3;
    else if (id === "line") { this.back = 3; this.shift = this.shift > 0 ? -0.8 : 0.8; }
    else if (id === "winch") {      // to a point ahead on the way it is going
      const at = this._goal(18), h = v.hook(1, []), y = w.height(at[0], at[1]) + 0.3, d = Math.hypot(at[0] - h[0], y - h[1], at[1] - h[2]);
      if (d > 5 && d < 30) { v.winch = { ax: at[0], ay: y, az: at[1], len: Math.max(1.5, d - 0.15), pull: true, auto: true, end: 1, tension: 0, dist: d }; this.winchT = 25; }
    }
    return this.wait > 0;
  }
  // The point m metres on: along the route when leading, along your tracks when following.
  _goal(m) {
    const v = this.veh, C = this.cr, n = C.length - 1; if (this.mode !== "lead" && n > 0) { let j = Math.min(this.k, n); while (j < n && Math.hypot(C[j][0] - v.p[0], C[j][1] - v.p[2]) < m) j++; if (Math.hypot(C[j][0] - this.g.veh.p[0], C[j][1] - this.g.veh.p[2]) > 3) return C[j]; return C[Math.max(0, j - 3)]; }
    const o = {}; this.w.pathAt(Math.min(this.w.length, this.s + m), o); return [o.x, o.z];
  }
  // The rig card for the ground ahead: ready for a hard obstacle before it, open again after it (a locked rig hardly turns).
  // Creeping through sand, mud or snow at full gas: never quite stuck, so the coach has nothing to say, and you are soon out of
  // sight. It airs down and picks the terrain mode, as anyone would.
  _soft(dt, drive) {
    const v = this.veh, k = [SAND, MUD, SNOW].find(q => v.wheels.filter(wh => wh.contact && wh.surf === q).length >= 2);
    this.softT = k !== undefined && drive > 0.6 && v.fwdSpeed < 2 ? this.softT + dt : Math.max(0, this.softT - dt); if (this.softT < 1.2) return;
    v.pressure = Math.max(v.pressure, 2); const m = v.kit.modes && MODES.find(q => q.matches.indexOf(SURFACES[k].terrain) >= 0); if (m) v.mode = m.id;
    this.softT = 0;
  }
  _setup(dt, s) {
    const v = this.veh, ob = this.w.obstacles.find(o => s > o.s0 - 12 && s < o.s1 + 4);
    if (ob && ob.rating >= 3) { this.easyT = 0; if (v.tc !== "4L" && Math.abs(v.fwdSpeed) < 3) v.setTC("4L"); if (v.tc === "4L") { v.rearLock = true; if (ob.rating >= 4) v.frontLock = v.sway = true; } }
    else if (!this.coach.at && this.coach.stuck <= 0 && !v.winch) {      // well past the last place it was stuck in
      v.frontLock = v.rearLock = false; this.shift = 0;
      if (v.mode !== "auto" && v.wheels.every(wh => wh.surf !== SAND && wh.surf !== MUD && wh.surf !== SNOW)) v.mode = "auto";
    }
    if (v.fwdSpeed > 4) { this.easyT += dt; if (this.easyT > 6) { if (v.tc === "4L") v.setTC("4H"); v.sway = false; } } else this.easyT = 0;
  }
  // On a road, upright and with nothing in hand (a strap, backing off, the winch): it drives like traffic. A road is the paved
  // route itself, whatever it is laid with in places (brick, a verge under two wheels), or tarmac anywhere on the map.
  _onRoad() {
    const v = this.veh, w = this.w, m = w.meta; if (!m.paved && !m.free) return false;
    if (this.strap || this.back > 0 || this.burst > 0 || this.firm > 0 || this.wait > 0 || v.winch || v.upY < 0.9 || this.g.veh.upY < 0.5) return false;
    if (m.paved && this.off < this._half(this.i) + 1) return true;
    let on = 0; for (const wh of v.wheels) if (wh.surf === ASPHALT) on++; return on >= 2;
  }
  // A circuit's length (0 for a route with two ends), and a distance along it the short way round, over the line if need be.
  _loop() { const P = this.w.meta.paved; return P && P.loop ? this.w.lapL : 0; }
  _ds(d) { const len = this._loop(); return len ? d - Math.round(d / len) * len : d; }
  _half(i) { const w = this.w; return w.meta.paved ? w.halfAt(Math.min(w.px.length - 1, i)) : 3; }
  // How fast a bend of curvature k (1/m) can be taken on tarmac.
  _roadBend(k) {
    const v = this.veh; let mu = 0, on = 0; for (const wh of v.wheels) if (wh.contact) { on++; mu += wh.mu || 0.7; }
    return Math.sqrt(Math.min((on ? mu / on : 0.8) * G * (this.g.city ? ROAD_LAT * 0.7 : ROAD_LAT), v.halfTrack / Math.max(0.3, v.cgH) * G * ROAD_TIP) * this.trust / Math.max(k, 1e-4));
  }
  // Driving a road: at your pace, a couple of car lengths and a moment behind you (or ahead), quicker while it has ground to make up.
  // It reads the bends as far ahead as it needs to brake for them: behind you along your own tracks, ahead of you along the road.
  _road(dt, s) {
    const w = this.w, v = this.veh, g = this.g, me = g.veh, sp = Math.max(0, v.fwdSpeed), my = Math.max(0, me.fwdSpeed), o = this._ro || (this._ro = {});
    const away = this._makeWay(dt); if (away) return away;
    if (v.fwdSpeed < -0.3 && !this.bite) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };      // rolling back
    const town = !!g.city, look = 3.2 + sp * (town ? 0.5 : 0.75), need = 14 + sp * sp / (2 * ROAD_BRAKE) * 1.2; let ds, tx, tz, top = v.rig.vmax || 60;
    const lim = (d, cap) => { top = Math.min(top, Math.sqrt(cap * cap + 2 * ROAD_BRAKE * Math.max(0, d))); };
    // behind a car d metres on that does u: room to stop in, and slower than it while there is less than that
    const hang = (d, u) => { const r = d - 8 - sp * 0.3; lim(r, Math.max(0, u) * Math.max(0, Math.min(1, 1 + r / 4))); };
    const len = this._loop(), at = q => w.pathAt(len && q > len ? q - len : Math.min(w.length, q), o);
    if (this.mode === "lead") {
      ds = this._ds(g.s - s) + GAP_AHEAD + my * HEADWAY;
      { const d = Math.hypot(me.p[0] - v.p[0], me.p[2] - v.p[2]), a = this._ds(s - g.s); if (d < 9 && ds > 5 + my * HEADWAY) ds = Math.max(ds, 12);
        if (d < 11 && a > 7 && a < 35) ds = Math.max(ds, 12 - d); }      // round a tight corner it can be a full length of road ahead and yet stand in your way
      // behind you and sent ahead: past you on the side away from you, and back in once clear
      let side = 0; if (ds > GAP_AHEAD - 4 + my * HEADWAY && ds < GAP_AHEAD + 28 + my * HEADWAY) { const half = this._half(this.i); at(g.s); const q = (me.p[0] - o.x) * -o.hz + (me.p[2] - o.z) * o.hx; side = (q > 0 ? -1 : 1) * Math.max(0, Math.min(half - v.halfTrack - 0.3, me.halfTrack + v.halfTrack + 0.6 - Math.abs(q))); }
      // city traffic ahead of it on the road: round a car that stands or comes the other way where there is room, else behind it
      const T = town && g.city.traffic; if (T) {
        const B = []; for (const c of T.spots) if (c.on && Math.hypot(c.x - v.p[0], c.z - v.p[2]) < need + 10) for (let d = 2; d < need; d += 3) { at(s + d); const f = (c.x - o.x) * o.hx + (c.z - o.z) * o.hz; if (Math.abs(f) > 1.6) continue; const q = (c.x - o.x) * -o.hz + (c.z - o.z) * o.hx; if (Math.abs(q) < 7) B.push([d, q, c.v * (c.tx * o.hx + c.tz * o.hz), q + c.v * (c.tz * o.hx - c.tx * o.hz) * Math.min(2, d / Math.max(4, sp))]); break; }
        // (a street can be narrower than the mapped road: never aside where a wall stands)
        const walled = q => { if (Math.abs(q) < 0.4) return false; const e = q + Math.sign(q) * (v.halfTrack + 0.8); for (const d of [0, 5, 10, 15]) { at(s + d); if (g.city.sight(o.x, o.z, o.x - o.hz * e, o.z + o.hx * e, w.height(o.x, o.z)) < 1) return true; } return false; };
        if (walled(side)) side = 0; if (walled(this._side || 0)) this._side *= 0.97;
        const w0 = v.halfTrack + 1.45, most = Math.min(3.2, this._half(this.i) - v.halfTrack - 0.3), free = q => B.every(b => Math.abs(b[1] - q) > w0) && !walled(q), now = this._side || 0;
        if (!free(side)) { const slow = B.find(b => Math.abs(b[1] - side) <= w0 && b[2] < 1.5), ways = slow ? B.flatMap(b => [b[1] - w0 - 0.2, b[1] + w0 + 0.2]).filter(q => Math.abs(q) <= most && free(q)).sort((a, b) => Math.abs(a - now) - Math.abs(b - now)) : []; if (ways.length) side = ways[0]; }
        for (const b of B) if (Math.min(b[1], b[3]) - now <= w0 && now - Math.max(b[1], b[3]) <= w0) hang(b[0], b[2]);      // in its way, or turning in by the time it is there
      }
      this._side = (this._side || 0) + Math.max(-2.5 * dt, Math.min(2.5 * dt, side - (this._side || 0)));
      at(s + look); tx = o.x - o.hz * this._side; tz = o.z + o.hx * this._side;
      if (this._youOff() && ds < 5) top = 0;      // you have left the road: it waits for you
    } else {
      this._side = 0; const C = this.cr, n = C.length - 1, dk = q => Math.hypot(C[q][0] - v.p[0], C[q][1] - v.p[2]);
      while (this.k < n && (dk(this.k) < 4 || dk(this.k + 1) <= dk(this.k))) this.k++;
      const k = Math.min(this.k, n), d0 = dk(k), l0 = C[k][2] - d0, end = Math.hypot(me.p[0] - C[n][0], me.p[2] - C[n][1]);
      ds = C[n][2] - l0 + end - GAP_BEHIND - my * HEADWAY; const near = Math.hypot(me.p[0] - v.p[0], me.p[2] - v.p[2]); if (near < GAP_BEHIND - 2) ds = Math.min(ds, near - GAP_BEHIND);
      const tight = town ? Math.max(0, Math.min(1, (T_FAST - sp) / 4)) : 0, aim = look + (T_LOOK[0] + sp * T_LOOK[1] - look) * tight; let j = k; while (j < n && C[j][2] - l0 < aim) j++; tx = C[j][0]; tz = C[j][1];
      // Between walls it holds the line itself, not a short cut to a point on it: moved over by as much as it is off it now.
      if (tight && k > 0) { const a = C[k - 1], b = C[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, e = Math.max(-1, Math.min(1, (v.p[0] - a[0]) * nx + (v.p[2] - a[1]) * nz)) * tight; tx -= nx * e * T_HOLD; tz -= nz * e * T_HOLD; }
      for (let q = Math.max(4, k - 2); q + 4 <= n && C[q][2] - l0 < need; q += 2) {      // the turn of your tracks over some twelve metres
        const a = C[q - 4], b = C[q], c = C[q + 4], d = b[2] - l0, e = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.atan2(c[0] - b[0], c[1] - b[1]), t = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) / ((c[2] - a[2]) / 2);
        if (t > 0.002) lim(d - 4, this._roadBend(t));
        if (b[3]) lim(d - 3, TIGHT);      // a squeeze past a wall: gently
        if (q % 4 < 2 && w.surface(b[0], b[1]) !== ASPHALT && w.surface(c[0], c[1]) !== ASPHALT) { const i = w.nearestOnPath(c[0], c[1], this.i, 80); if (!w.meta.paved || w.nd > this._half(i) + 1.5) lim(d - 2, 8); }      // you turned off the road there
      }
      if (this._drop() && this.off < 5) return null;
      // city traffic that has come between you and it, on the line you took: it slows for that car, and stops short of one that stands
      const T = town && g.city.traffic; if (T) for (const c of T.spots) {
        if (!c.on || Math.hypot(c.x - v.p[0], c.z - v.p[2]) > need) continue;
        for (let q = k; q <= n; q += 2) { const d = C[q][2] - l0; if (d > need) break; if (Math.hypot(C[q][0] - c.x, C[q][1] - c.z) < v.halfTrack + 1.2) { const e = C[Math.min(n, q + 2)], a = C[Math.max(0, q - 2)], l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; hang(d, c.v * (c.tx * (e[0] - a[0]) + c.tz * (e[1] - a[1])) / l); break; } }
      }
    }
    const onIt = w.meta.paved && this.off < this._half(this.i) + 1;
    this._wideT -= dt; if (w.meta.paved && this.off > this._half(this.i) && this.off < 15 && sp > 7 && this._wideT <= 0) { this.trust = Math.max(0.5, this.trust * 0.85); this._wideT = 2; } else this.trust = Math.min(1, this.trust + dt * 0.002);
    if (this.mode === "lead") for (let d = -2, h = null, x = 0, z = 0; d <= need; d += 8) {      // the turn of the road from one eight metre stretch to the next
      at(s + d); const px = x, pz = z; x = o.x; z = o.z; if (d < 0) continue; const q = Math.atan2(x - px, pz - z);
      if (h !== null) { const k = Math.abs(Math.atan2(Math.sin(q - h), Math.cos(q - h))) / 8; if (k > 0.002) lim(d - 14, this._roadBend(k)); } h = q;
    }
    // your line may have run a wheel over the edge: on the road, it keeps all four on it
    if (onIt) {
      const i = w.nearestOnPath(tx, tz, this.i, 80), h = this._half(i); w.pathAt(w.ns, o); const q = (tx - o.x) * -o.hz + (tz - o.z) * o.hx, m = Math.max(0.3, h - v.halfTrack - 0.7);
      if (w.nd < h + 1.5 && Math.abs(q) > m) { const e = Math.sign(q) * m - q; tx -= o.hz * e; tz += o.hx * e; }
    }
    // its place: your pace and a bit more while it is behind it, never so fast that it could not stop short of you
    let target = Math.max(0, my + Math.max(-4, Math.min(town ? 6 : 14, ds * 0.4))); if (this.mode !== "lead") target = Math.min(target, Math.sqrt(my * my + 2 * ROAD_BRAKE * Math.max(0, ds + (my > 1 ? GAP_BEHIND / 2 : 0))));
    if (town) target = Math.min(target, Math.max(my + 2, CATCH_UP));      // between walls it makes up ground without racing
    if (my < 0.5 && ds < 1) target = 0;
    target = Math.min(target, top);
    let err = Math.atan2(tx - v.p[0], -(tz - v.p[2])) - v.heading(); err = Math.atan2(Math.sin(err), Math.cos(err)); if (Math.abs(err) > 0.4) target = Math.min(target, Math.max(ds > 3 ? TURN : 2, 9 / (1 + Math.abs(err) * 2.5)));
    // a corner of yours tighter than it can turn (a long rig in an old town): a second bite, not a full circle at the far side of the street
    if (town && target > 0.1) { const b = this._bite(dt, err, Math.hypot(tx - v.p[0], tz - v.p[2]), (v.a + v.b) / Math.tan(v.rig.steer * Math.PI / 180 / 1.18 + v.rearLockAt(TURN)), TURN + 1); if (b) return b; } else this.bite = null;
    if (v.tc === "4L" && sp > 3) v.setTC("4H"); if (sp > 4) { v.frontLock = v.rearLock = v.sway = false; } v.turnAssist = false;
    const L = v.a + v.b, lock = Math.min(v.rig.steer * Math.PI / 180 / (1 + sp * 0.045), sp > 6 ? Math.atan(L * 10 / (sp * sp)) + 0.08 : 9) + v.rearLockAt(sp);      // (Grave Digger steers with its rear wheels as well)
    const steer = Math.max(-1, Math.min(1, Math.atan2(2 * L * Math.sin(err), Math.max(3.2, Math.hypot(tx - v.p[0], tz - v.p[2]))) / lock));
    w.pathAt(s, o); const climb = Math.max(0, (w.height(tx, tz) - w.height(v.p[0], v.p[2])) / look);
    let drive = Math.max(0, Math.min(1, (target - sp) * 0.9 + (target > 0.1 ? climb * 1.2 : 0))), brake = 0;
    if (target < 0.1) { drive = 0; brake = 1; } else if (sp > target + 0.6) { drive = 0; brake = Math.min(1, (sp - target) * (sp > 8 ? 0.5 : 0.4)); }
    if (sp > 7) { const left = 1 - 0.5 * Math.min(1, sp * sp * Math.abs(2 * Math.sin(err) / look) / (G * 0.75)); drive = Math.min(drive, left + 0.1); brake *= left; }      // what the bend takes of the grip is not there for the pedals
    if (this._unstick(dt, drive)) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false };
    return { drive, brake, steer, reverse: false, handbrake: target < 0.1 && sp < 0.5 };
  }
  // What the computer does at the wheel this step.
  _drive(dt) {
    const w = this.w, v = this.veh, g = this.g, me = g.veh;
    this.i = w.stayOnPath(v.p[0], v.p[2], this.i, 60);
    if (w.nd > 12 && w.meta.paved) this.i = w.nearestOnPath(v.p[0], v.p[2], -1, 200);      // over the line on a loop, or across town: look along the whole of it
    const s = this.s = w.ns; this.off = w.nd;
    if (this._onRoad()) { const inp = this._road(dt, s); if (inp) return inp; }
    const lead = this.mode === "lead"; let ds, tx, tz, grade;
    if (lead) {
      ds = g.s + GAP_AHEAD - s;
      { const d = Math.hypot(me.p[0] - v.p[0], me.p[2] - v.p[2]); if (s > g.s + 7 && s < g.s + 35 && d < 11) ds = Math.max(ds, 12 - d); }      // round a tight bend it can be near you and yet its full length of trail ahead
      // pull out to the side to get past the player, and tuck back in once clear
      const passing = s < g.s + 7 && s > g.s - 16;
      const o = {}; w.pathAt(s + this._look(s), o);
      const H = q => w.height(o.x - o.hz * q, o.z + o.hx * q), y0 = passing ? H(0) : 0, L = passing ? Math.abs(H(-3.3) - y0) : 0, Rt = passing ? Math.abs(H(3.3) - y0) : 0;
      const side = passing ? (L > 0.9 && Rt < L ? 3.3 : -3.3) : this.shift; tx = o.x - o.hz * side; tz = o.z + o.hx * side;
      const a = {}, b = {}; w.pathAt(s + 2, a); w.pathAt(s + 9, b);
      grade = (w.height(b.x, b.z) - w.height(a.x, a.z)) / 7;
    } else {
      // behind: along the player's own tracks, to a point a gap short of the player
      const C = this.cr, n = C.length - 1, dk = q => Math.hypot(C[q][0] - v.p[0], C[q][1] - v.p[2]);
      while (this.k < n && (dk(this.k) < 4 || dk(this.k + 1) <= dk(this.k))) this.k++;
      if (this.off < 8) this._skipLoop(C, n);
      const k = Math.min(this.k, n), j = Math.min(n, k + Math.floor((this._look(s) - 1.5) / 1.5));
      ds = dk(k) + C[n][2] - C[k][2] - GAP_BEHIND; tx = C[j][0]; tz = C[j][1]; if (this.shift) { const h = v.heading(); tx += Math.cos(h) * this.shift; tz += Math.sin(h) * this.shift; }
      if (Math.hypot(me.p[0] - v.p[0], me.p[2] - v.p[2]) < GAP_BEHIND - 2) ds = Math.min(ds, 0);      // close enough, however the tracks wind
      const dj = Math.max(3, dk(j)); grade = (w.height(tx, tz) - w.height(v.p[0], v.p[2])) / dj; if (dk(j) < 3) grade = 0;
    }
    if (!lead && !this.strap) this._catchUp(dt, s);
    let shelf = 1; if (this.off < 6) { const a = this._shelf(tx, tz, s); tx += a[0]; tz += a[1]; shelf = a[2]; }
    let err = Math.atan2(tx - v.p[0], -(tz - v.p[2])) - v.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    let target;
    if (this.strap && this.pulling) target = 1.5;                                  // towing the player: a steady crawl
    else if (this.strap) target = Math.max(0, me.fwdSpeed) + 0.4;                  // being towed: help, never push
    else if (ds <= 0) target = 0;                                                  // in place: wait
    else target = Math.min(lead ? 9 : 11, Math.max(0, me.fwdSpeed) + ds * 0.35);
    target = Math.min(target, 9 / (1 + Math.abs(grade) * 5 + Math.abs(err) * 2.5)); if (grade < -0.2) target = Math.min(target, 2.2);
    if (v.upY < 0.94) target = Math.min(target, v.upY < 0.88 ? 1.3 : 2.2);      // leaning over: at a crawl
    if (shelf < 1) target = Math.min(target, 2.2);
    const drift = this._drift(s); if (Math.abs(drift) > 0.6) target = Math.min(target, 1.5);
    if (lead && this._youOff() && s > g.s - 5) target = 0;      // you have left the road: it waits for you
    // You are on your side, or down a drop off the edge of the road: it stays up here. Back to trail brings you back to it.
    if (!lead && !this.strap && me.upY < 0.5) target = 0;
    else if (!lead && !this.strap && this.off < 5 && ds > 0 && this._drop()) {
      target = 0; w.nearestOnPath(me.p[0], me.p[2], -1, 200);
      if (w.nd < 6 && g.s > s) this._byRoad(s, g.s);      // and you are back on the road, further on: it comes by the road
    }
    // a tight bend: slow for it, unlocked, with turn assist
    const bend = this.off < 8 && (g.bends || []).find(b => s > b.s - 14 && s < b.s + 9); target = Math.min(target, bend ? 1.6 : 99, this.off < 8 ? this._bendSpeed(s) : 99); v.turnAssist = !!bend && !v.frontLock && !v.rearLock;
    let drive = Math.max(-1, Math.min(1, (target - v.fwdSpeed) * 0.9 + (target > 0.1 ? Math.max(0, grade) * 1.2 : 0))), brake = 0;
    if (target < 0.1) { drive = 0; brake = 1; } else if (v.fwdSpeed > target + 1.2) { brake = Math.min(1, (v.fwdSpeed - target) * 0.4); drive = 0; }
    // You are coming back at it: it backs up the way it came until there is room again.
    const away = this._makeWay(dt); if (away) return away;
    const bite = target > 0.1 && !this.strap && this._bite(dt, err, Math.hypot(tx - v.p[0], tz - v.p[2])); if (bite) return bite;
    let steer = Math.max(-1, Math.min(1, err * 2.2 - drift * EDGE_STEER));
    if (this.back > 0) { this.back -= dt; steer *= -0.5; if (v.fwdSpeed > -1.2) { drive = -0.5; brake = 0; } else { drive = 0; brake = 0.6; } }
    else if (this.burst > 0) { this.burst -= dt; if (target > 0.1) { drive = 1; brake = 0; } }
    else if (this.half > 0) { this.half -= dt; drive = Math.min(drive, 0.5); }
    // Rolling back while it means to go on (a steep pad, a bank it ran up): the brake first, then a firmer foot.
    if (this.back <= 0 && drive >= 0 && v.fwdSpeed < -0.3) { this.firm = 1.5; return { drive: 0, brake: 1, steer, reverse: false, handbrake: true }; }
    if (this.firm > 0) { this.firm -= dt; if (target > 0.1 && this.back <= 0) { drive = Math.max(drive, 0.65); brake = 0; } }
    if (this._unstick(dt, drive)) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false };
    this._setup(dt, s); this._soft(dt, drive);
    return { drive, brake, steer, reverse: drive < 0, handbrake: false };
  }
  // One physics step for the convoy rig, after the player's. Returns a line for the HUD when something happens.
  step(dt) {
    const v = this.veh, me = this.g.veh; let note = null;
    // the strap's far ends, and two rigs that touch (js/contact.js)
    if (this.strap) {
      const a = me.hook(me.strap.end, this._a), b = v.hook(v.strap.end, this._b);
      me.strap.ax = b[0]; me.strap.ay = b[1]; me.strap.az = b[2]; v.strap.ax = a[0]; v.strap.ay = a[1]; v.strap.az = a[2];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > me.strap.len + 5) { this.unstrap(); note = "The strap came off."; }
    }
    if (this.line) note = this._winched(dt) || note;
    const jumped = this._track();
    if (this.mode !== this._mode) { this._mode = this.mode; this._fresh(); }
    this.inp = this.g.done || this.g.busy > 0 ? IDLE : this.drag ? this.drag(dt) : this.line ? this._onLine() : this._drive(dt);      // drag: the strip drives it (js/drag.js)
    if (!this.drag && v.fwdSpeed > 3 && smokeAt(this.w, v.p[0] - v.m[6] * 4, v.p[1], v.p[2] - v.m[8] * 4, v) > 0.4) this.inp = { ...this.inp, drive: 0, brake: 0.4 };      // (it cannot see in smoke: gently)
    v.step(dt, this.inp); trunks(v, this.w);
    { const hit = touch(me, v); if (hit > 1.5) me._hit((hit - 1.5) * 3, "rig"); }      // (once both have moved, so neither is drawn inside the other)
    // on its roof, lost, or left far behind: set it back down near the player, out of the way
    this.downT = v.upY < 0.35 ? this.downT + dt : 0;
    if (this.drag) return note;
    const lead = this.mode === "lead", far = Math.hypot(v.p[0] - me.p[0], v.p[2] - me.p[2]);
    // on its roof, lost, or left far behind: leading, back onto the route ahead; following, set down behind the player wherever that is
    if (!isFinite(v.p[0] + v.p[1] + v.p[2]) || this.downT > 4 || (this.coach.said.length > 16 || lead ? this.coach.said.length > 16 || Math.abs(this._ds(this.g.s - this.s)) > 130 && !this._youOff() || this.off > 40 : far > (this._onRoad() ? 130 + Math.max(0, me.fwdSpeed) * 4 : 130) || jumped && far > 30 || this.metT > MEET || !this._onRoad() && this._lost(dt))) {
      const was = !lead && this.metT > MEET ? " is behind you now." : !lead && far < 40 && this.downT <= 4 ? " is out." : this.downT > 4 ? " is back on its wheels." : " caught up.";
      if (lead) this.place(this.g.s + GAP_AHEAD); else this.placeBehind();
      if (this._onRoad() && me.fwdSpeed > 4) this._rolling(me.fwdSpeed); note = this.rig.name + was;
    }
    return note;
  }
  sync() { this.model && this.model.sync(this.inp); }
  dispose() { this.unstrap(); if (this.g.veh) this.g.veh.push = null; this.model && this.model.dispose && this.model.dispose(); }
}
