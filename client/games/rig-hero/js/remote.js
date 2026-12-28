// Another driver's rig in an online convoy. It stands where the convoy rig stands in the game (same strap, same
// jump-to, same shoving apart), but nobody here drives it: its driver's browser runs its physics and sends where it
// is about fifteen times a second. Here it is shown a moment behind (DELAY), gliding between the last two reports, so
// it moves smoothly whatever the connection does. Wheels are set on the ground from the reported spring travel.
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "./physics.js";
import { buildRig } from "./rig-model.js";
import { touch } from "./contact.js";
import { LinkMeter } from "./link.js";
import { STRAP_REACH } from "./convoy.js";
import { lineTo, tether, closing, gapOf, winchPull, SNAP, IN } from "./tie.js";
import { WINCH_REACH } from "./aim.js";

export const SEND_HZ = 15;
const DELAY = 0.13, COAST = 0.35, LOST = 4;
const TC = ["2H", "4H", "4L"];

// What one report holds, as plain numbers (the server passes on nothing else):
// 0 time, 1-3 position, 4-7 orientation, 8-10 velocity, 11 steer, 12-15 spring travel, 16-19 wheel turn,
// 20 flags, 21 distance along the trail, 22 wheel slip (four digits), 23 which trail (the letter's code and the number), so
// that a driver still on the last trail, or already on the next, is not drawn on this one; 24 the sender's round trip to the server (ms);
// and with their winch line on another driver (tie.js): 25 its length, 26 2 when it is doubled, else 1 (0, 0 with none, where more follows)
// A rig with a gun (js/cannon.js) then adds 27 where its turret points, 28 how high the gun is, 29 how many rounds it has fired, 30-32 where the last one went.
// The Tumbler, the Batpod and the DB5 (js/gadgets.js) use the same six for their blasts: 27 how big the last was, 28 nothing, 29 how many, 30-32 where
// Both then add 33 which guns are firing (the bits in STREAM, js/cannon.js), and where a car's weapons point: 34 to the side, 35 up.
export const trailNo = id => id ? id.charCodeAt(0) * 1000 + (+id.slice(1) || 0) : 0;
const r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;
export function pack(veh, s, inp, t, ms = 0) {
  const W = veh.wheels, p = veh.p, q = veh.q, v = veh.v;
  const flags = Math.max(0, TC.indexOf(veh.tc)) | (veh.rearLock ? 4 : 0) | (veh.frontLock ? 8 : 0) | (veh.sway ? 16 : 0) | (inp && (inp.brake > 0.05 || inp.handbrake) ? 32 : 0) | (inp && inp.reverse ? 64 : 0);
  let slip = 0; for (let i = 0; i < 4; i++) slip = slip * 10 + Math.min(9, Math.round((W[i].slip || 0) * 9));
  const G = veh.gun, h = G && G.hit, gun = G ? [r3(G.yaw), r3(G.el), G.n, ...(h ? h.map(r3) : [0, 0, 0])] : veh.blasts ? [veh.blasts.size, 0, veh.blasts.n, ...veh.blasts.p.map(r3)] : [], S = veh.sight; if (gun.length) gun.push(veh.firing || 0, S ? r3(S.yaw) : 0, S ? r3(S.el) : 0);
  const line = veh.winch && veh.winch.to ? [r3(veh.winch.len), veh.winch.double ? 2 : 1] : gun.length ? [0, 0] : [];
  return [r3(t), r3(p[0]), r3(p[1]), r3(p[2]), r4(q[0]), r4(q[1]), r4(q[2]), r4(q[3]), r3(v[0]), r3(v[1]), r3(v[2]), r3(veh.steer),
    r3(W[0].c), r3(W[1].c), r3(W[2].c), r3(W[3].c), r3(W[0].roll % 6283.185), r3(W[1].roll % 6283.185), r3(W[2].roll % 6283.185), r3(W[3].roll % 6283.185), flags, Math.round(s * 10) / 10, slip, trailNo(veh.world.meta.place || veh.world.meta.id), ms || 0, ...line, ...gun];
}

// The driver's name on a small plate that floats over their rig. The plate is as wide as the name needs.
// talking: with voice chat on, the plate of whoever is talking is amber. level: how good their connection is, 0 to 3 bars (js/link.js).
export function nameTag(name) { const t = plate(name, false), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  s.renderOrder = 20; s.userData.aspect = t.image.width / 72; return s; }
const BARS = ["#ff8f7a", "#ff8f7a", "#ffc65c", "#8fd07a"];
function plate(name, talking, level = null) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), font = "600 40px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.font = font; const w = Math.ceil(Math.min(420, g.measureText(name).width) + 44) + (level == null ? 0 : 48), mid = level == null ? w / 2 : (w - 48) / 2 + 4; c.width = w; c.height = 72;
  g.font = font; g.fillStyle = talking ? "rgba(255,190,84,0.96)" : "rgba(20,18,15,0.82)"; g.beginPath(); g.roundRect(2, 2, w - 4, 68, 14); g.fill();
  g.strokeStyle = "rgba(224,163,58,0.95)"; g.lineWidth = 3; g.stroke();
  g.fillStyle = talking ? "#1b1408" : "#f1e8d6"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(name, mid, 38, 420);
  if (level != null) for (let i = 0; i < 3; i++) { const h = 12 + i * 11; g.fillStyle = i < level ? (talking ? "#1b1408" : BARS[level]) : talking ? "rgba(27,20,8,0.28)" : level ? "rgba(241,232,214,0.24)" : BARS[0]; g.fillRect(w - 56 + i * 13, level ? 54 - h : 48, 9, level ? h : 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class RemoteRig {
  constructor(game, who, rig, asset) {
    this.remote = true; this.near = !!who.near; this.g = game; this.w = game.world; this.id = who.id; this.name = who.name; this.rig = rig; this.gear = new Set(who.gear || []);
    this.veh = new Vehicle(rig, this.gear, this.w, { rockMu: this.w.meta.biome === "slickrock" ? 1.16 : 1 });
    this.model = buildRig(rig, this.veh, this.gear, asset); this.model.root.visible = false; game.scene.add(this.model.root);
    this.tag = nameTag(this.name); this.tag.visible = false; game.scene.add(this.tag);
    this.mode = "player"; this.i = 0; this.s = 0; this.strap = false; this.pulling = false; this.seen = false; this.quiet = 0;
    this.inp = { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false };
    this.link = new LinkMeter(); this.bars = null; this.buf = []; this.lead = null; this.delay = DELAY;     // lead: how far this driver's clock runs ahead of ours
    this._a = [0, 0, 0]; this._b = [0, 0, 0];
  }
  // A report came in.
  take(a, now) {
    if (a.length < 22) return; this.link.heard(now, a[24]);
    if (a[23] && a[23] !== trailNo(this.w.meta.place || this.w.meta.id)) return this.lose();
    const b = this.buf, last = b[b.length - 1];
    if (last && a[0] <= last[0]) { if (last[0] - a[0] < 30) return; b.length = 0; this.lead = null; }   // out of order: drop. Far back: their clock restarted
    // wheel turn is sent wrapped: unwrap it against the last report so the wheels never spin backwards between two
    if (last) for (let k = 16; k < 20; k++) { let d = a[k] - (last[k] % 6283.185); if (d > 3141.59) d -= 6283.185; else if (d < -3141.59) d += 6283.185; a[k] = last[k] + d; }
    if (a.length > 32 && this.veh.gun) { if (last && last.length > 32 && a[29] !== last[29]) this.shot = [a[30], a[31], a[32]]; }      // a round has been fired: the cannon shows it
    else if (a.length > 32 && last && last.length > 32 && a[29] !== last[29]) { const p = [a[30], a[31], a[32]], d = p.map((q, i) => q - a[1 + i]), L = Math.hypot(...d) || 1; this.blast = { p, dir: d.map(q => q / L), size: Math.max(0.1, Math.min(1, a[27])) }; }
    b.push(a); if (b.length > 24) b.shift();
    // their winch line, if it is on this rig: how long it is now. Once it has been in their reports and is gone, it is off
    if (this.tie) { const T = this.tie; if (a[25] > 0) { T.told = true; T.len = Math.min(WINCH_REACH + 2, a[25]); T.double = a[26] === 2; } else if (T.told) this.untie(false); }
    const lead = a[0] - now; this.lead = this.lead == null ? lead : Math.max(lead, this.lead - 0.0005);  // the freshest report sets the clock; drift is eased out
    this.quiet = 0;
    if (!this.seen) { this.seen = true; this._pose(a, a, 0, 0); this.i = this.w.pass(this.w.nearestOnPath(this.veh.p[0], this.veh.p[2]), a[21]); this.model.root.visible = true; this.tag.visible = true; }
  }
  // They are on another trail (the room is moving, and one of us is still loading): out of sight until they are here.
  lose() { if (!this.seen) return; this.seen = false; this.over = 0; this.buf.length = 0; this.lead = null; this.model.root.visible = this.tag.visible = false; if (this.strap) this.unstrap(false); this.unwinch(false); this.untie(false); if (this.g.convoy === this) this.g.convoy = null; this.g.hud.sync(); }
  // Voice chat: this driver is talking, or has stopped.
  talk(on) { if (on === !!this.talking) return; this.talking = on; this._plate(); }
  // How good their connection is (0 to 3), on the plate. The other half of a split screen has none.
  signal(level) { if (level === this.bars || this.near) return; this.bars = level; this._plate(); }
  _plate() {
    const P = this._plates || (this._plates = new Map([["f", this.tag.material.map]])), k = (this.talking ? "t" : "f") + (this.bars == null ? "" : this.bars); if (!P.has(k)) P.set(k, plate(this.name, !!this.talking, this.bars));
    const t = P.get(k); this.tag.material.map = t; this.tag.userData.aspect = t.image.width / 72;
  }
  // Set the rig where it was DELAY ago. Once a frame.
  advance(dt, now) {
    this.quiet += dt; const b = this.buf; if (!this.seen || !b.length) return;
    this.veh.time += dt;
    const t = now + this.lead - (this.near ? 0 : this.delay);      // (the other half of a split screen reports every frame: nothing to wait for)
    let k = b.length - 1;
    while (k > 0 && b[k - 1][0] > t) k--;
    const hi = b[k], lo = k > 0 ? b[k - 1] : hi, span = hi[0] - lo[0];
    if (t >= hi[0]) this._pose(hi, hi, 0, Math.min(COAST, t - hi[0]));          // nothing newer yet: coast on its last speed for a moment, then hold
    else this._pose(lo, hi, span > 1e-4 ? Math.max(0, (t - lo[0]) / span) : 1, 0);
    const v = this.veh; this.i = this.w.nearestOnPath(v.p[0], v.p[2], this.i, 80); this.s = hi[21]; if (this.over && this.s < this.over - 60) this.over = 0;      // (over: where they finished, until they start again)
    const h = v.rig.roof - v.cgH + 0.7; this.tag.position.set(v.p[0] + v.m[3] * h, v.p[1] + v.m[4] * h, v.p[2] + v.m[5] * h);
    const d = this.g.camera.position.distanceTo(this.tag.position), sc = Math.max(0.58, Math.min(7, d * 0.046)); this.tag.scale.set(sc * this.tag.userData.aspect, sc, 1);   // about the same size on screen near or far
    this.tag.material.opacity = d < 7 ? Math.max(0, (d - 4) / 3) : 1;
    if (this.quiet > LOST) this.tag.material.opacity *= 0.45;                       // a driver whose reports stopped (paused, or a lost connection) stays where they were
  }
  _pose(A, B, f, coast) {
    const v = this.veh, L = (i) => A[i] + (B[i] - A[i]) * f, W = v.wheels, m = v.m;
    v.v[0] = L(8); v.v[1] = L(9); v.v[2] = L(10);
    v.p[0] = L(1) + v.v[0] * coast; v.p[1] = L(2) + v.v[1] * coast * 0.3; v.p[2] = L(3) + v.v[2] * coast;
    // shortest way round between the two orientations
    const dot = A[4] * B[4] + A[5] * B[5] + A[6] * B[6] + A[7] * B[7], sg = dot < 0 ? -1 : 1;
    let x = A[4] + (B[4] * sg - A[4]) * f, y = A[5] + (B[5] * sg - A[5]) * f, z = A[6] + (B[6] * sg - A[6]) * f, w = A[7] + (B[7] * sg - A[7]) * f;
    const n = Math.hypot(x, y, z, w) || 1; v.q[0] = x / n; v.q[1] = y / n; v.q[2] = z / n; v.q[3] = w / n; v._basis();
    v.steer = L(11); v.speed = Math.hypot(v.v[0], v.v[1], v.v[2]); v.fwdSpeed = -(v.v[0] * m[6] + v.v[1] * m[7] + v.v[2] * m[8]); v.upY = m[4];
    const fl = B[20]; v.tc = TC[fl & 3] || "4H"; v.rearLock = !!(fl & 4); v.frontLock = !!(fl & 8); v.sway = !!(fl & 16);
    this.inp.brake = fl & 32 ? 1 : 0; this.inp.reverse = !!(fl & 64); this.inp.steer = v.steer; this.inp.drive = v.speed > 0.3 ? 0.4 : 0;
    // wheels: on the end of their springs, as the driver's own physics had them
    const yw0 = v.r - v.cgH - v.cs; let slip = B[22] || 0, wet = false;
    for (let i = 3; i >= 0; i--) {
      const wh = W[i], c = L(12 + i), cc = Math.min(c, v.travel + 0.04), on = c > 0.002;
      const cx = v.p[0] + m[0] * wh.lx + m[3] * (yw0 + cc) + m[6] * wh.lz, cy = v.p[1] + m[1] * wh.lx + m[4] * (yw0 + cc) + m[7] * wh.lz, cz = v.p[2] + m[2] * wh.lx + m[5] * (yw0 + cc) + m[8] * wh.lz;
      wh.cx = cx; wh.cy = cy; wh.cz = cz; wh.px = cx - m[3] * v.r; wh.py = cy - m[4] * v.r; wh.pz = cz - m[5] * v.r;
      wh.c = c; wh.contact = on; wh.N = on ? wh.nStatic : 0; wh.roll = L(16 + i); wh.steer = wh.front ? v.steer : 0; wh.vl = v.fwdSpeed;
      wh.slip = (slip % 10) / 9; slip = Math.floor(slip / 10); wh.spin = wh.slip > 0.5 ? wh.slip * 3 : 0;
      wh.nx = m[3]; wh.ny = m[4]; wh.nz = m[5];
      if (on) { wh.surf = this.w.surface(wh.px, wh.pz); wh.water = this.w.waters.length || this.w.sea != null ? this.w.waterDepth(wh.px, wh.pz, wh.py) : 0; if (wh.water > 0.02) wet = true; } else wh.water = 0;
    }
    v.wade = wet ? 0.3 : 0; if (v.tracks) v.tracks.follow(W);
    if (v.gun && A.length > 32 && B.length > 32) { let d = B[27] - A[27]; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; v.gun.yaw = A[27] + d * f; v.gun.el = L(28); }
    this.firing = B[33] || 0; if (!v.gun && A.length > 35 && B.length > 35) { const S = v.sight || (v.sight = { yaw: 0, el: 0, far: 90, aim: null, off: false }); S.yaw = L(34); S.el = L(35); }
  }
  ahead() { return this.s > this.g.s; }
  place() { /* its own driver places it */ }
  // Hook the strap between the two rigs. Called by the driver who taps Strap (tell = true) and, on the other
  // side, when that driver's message arrives (len and which rig is in front come with it, so both sides agree).
  strapOn(tell, len, front) {
    const me = this.g.veh, v = this.veh;
    if (front == null) front = this.ahead();
    const a = me.hook(front ? 1 : -1, this._a), b = v.hook(front ? -1 : 1, this._b), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (tell && d > STRAP_REACH) return d;
    if (len == null) len = Math.max(3, d + 0.3);
    me.strap = { ax: b[0], ay: b[1], az: b[2], len, end: front ? 1 : -1, tension: 0 };
    this.strap = true; this.pulling = front; this.far = front ? -1 : 1;
    if (tell) this.g.net.event("strap", { to: this.id, n: [r3(len), front ? 0 : 1] });   // for them, the rig in front is the other one
    return 0;
  }
  unstrap(tell) { const was = this.strap; this.strap = false; this.pulling = false; if (this.g.veh) this.g.veh.strap = null; if (was && tell) this.g.net.event("unstrap", { to: this.id }); }
  // Our winch line run to their rig (tie.js). Returns a line for the HUD if it cannot be done. They are told which ends it
  // is on, and hold the other end themselves: tieOn.
  winchOn() {
    const me = this.g.veh, L = lineTo(this.g, this.veh); if (typeof L === "string") return L;
    if (this.strap) this.unstrap(true); this.untie(true);
    L.to = this.id; me.winch = this.line = L; this.g.net.event("strap", { to: this.id, n: [r3(L.len), 0, L.end, L.far] });
    return "";
  }
  unwinch(tell) { const L = this.line; if (!L) return; this.line = null; if (this.g.veh && this.g.veh.winch === L) this.g.veh.winch = null; if (tell) this.g.net.event("unstrap", { to: this.id, n: [1] }); }
  // Their winch line on our rig. n: its length, 0, the end of theirs it leaves and the end of ours it is on.
  tieOn(n) {
    const me = this.g.veh, end = n[3] < 0 ? -1 : 1; this.unwinch(false); if (this.strap) this.unstrap(false);
    this.tie = { end: n[2] < 0 ? -1 : 1, len: Math.max(1.5, Math.min(WINCH_REACH + 2, n[0])), double: false, told: false, n: 0, st: null };
    me.strap2 = this.tie.st = tether(this.veh.hook(this.tie.end, this._a), this.tie.len, end, winchPull(this.veh.mass, false));
  }
  untie(tell) { const T = this.tie; if (!T) return; this.tie = null; if (this.g.veh && this.g.veh.strap2 === T.st) this.g.veh.strap2 = null; if (tell) this.g.net.event("unstrap", { to: this.id, n: [1] }); }
  _lines() {
    const v = this.veh, me = this.g.veh, L = this.line, T = this.tie; let note = null;
    if (L) {
      if (me.winch !== L) this.unwinch(true);
      else { const a = me.hook(L.end, this._a), b = v.hook(L.far, this._b); L.ax = b[0]; L.ay = b[1]; L.az = b[2]; L.vr = closing(v, a, b);
        if (gapOf(a, b) > L.len + SNAP || this.quiet > LOST) { this.unwinch(true); note = "The winch line came off."; } }
    }
    if (T) {
      const st = T.st; if (me.strap2 !== st || !T.told && ++T.n > 240) this.untie(true);      // (never in their reports: they let go before we had it)
      else { const a = me.hook(st.end, this._a), b = v.hook(T.end, this._b); st.ax = b[0]; st.ay = b[1]; st.az = b[2]; st.vr = closing(v, a, b); st.len = T.len; st.max = winchPull(v.mass, T.double);
        const d = gapOf(a, b), near = d < IN; if (near && !T.near) note = this.name + "'s winch line is all the way in: hold your brake."; if (near || d > IN + 2) T.near = near;
        if (gapOf(a, b) > T.len + SNAP || this.quiet > LOST) { this.untie(true); note = this.name + "'s winch line came off."; } }
    }
    return note;
  }
  // Each physics step of our own rig: the strap's far end follows them, and two rigs that touch push ours aside.
  step() {
    const v = this.veh, me = this.g.veh; let note = null; if (!this.seen) return null;
    if (this.strap && me.strap) {
      const a = me.hook(me.strap.end, this._a), b = v.hook(this.far, this._b);
      me.strap.ax = b[0]; me.strap.ay = b[1]; me.strap.az = b[2];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > me.strap.len + 5 || this.quiet > LOST) { this.unstrap(true); note = "The strap came off."; }
    }
    if (this.line || this.tie) note = this._lines() || note;
    if (this.g.derby) return note;      // the derby has its own way with rigs that meet (js/derby-link.js)
    // Split screen: the other rig is in this same browser, so a touch is worked out once, by the first half, on both rigs.
    // (Each doing its own half of it, one after the other, the second would find the hit already taken out of the first.)
    const n = this.g.net, real = n && this.near ? n.peerVeh() : null; if (real && !n.first) return note;
    const D = this.g.drag; if (D && (D.still() || real && n.peer.game().drag.still())) return note;      // waiting on the drag strip's line: nothing moves a rig off it
    const hit = real ? touch(me, real) : touch(me, v, true); if (hit > 1.5) { me._hit((hit - 1.5) * 3, "rig"); if (real) real._hit((hit - 1.5) * 3, "rig"); }
    return note;
  }
  sync() { if (this.seen) this.model.sync(this.inp); }
  dispose() {
    if (this.strap) this.unstrap(false); this.unwinch(false); this.untie(false);
    this.g.scene.remove(this.tag); for (const t of this._plates ? this._plates.values() : [this.tag.material.map]) t.dispose(); this.tag.material.dispose();
    this.model.dispose && this.model.dispose();
  }
}
