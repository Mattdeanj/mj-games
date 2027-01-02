// The driver out of the rig, mending it (owner, 2026-12-28: "have me get out of the car and fix whatever's broken"). The
// repair itself, its order and its timing are js/harm.js's: this only acts out `game.harm.fix` while that is set,
//   { phase: "out" | "work" | "in", k: 0..1 through it, at: [x, y, z] what the hands work on, stand: [x, z] where to stand
//     for it (both in the rig's axes from its centre of mass), pose: "stand" | "crouch", walk: seconds to get there }
// The figure is js/driver.js's own, stood up. Walking goes round the rig, never through it.
import * as THREE from "../vendor/three.module.min.js";
import { Figure, HELD, SEATS, SIDES, fit, loadFigure, rim } from "./driver.js";
import { BIND, ELBOW, KNEE, LEN } from "./driver-pose.js";
import { who } from "./character.js";

const ALONE = ["cherry-bomb", "hitch"];      // the living cars have nobody in them, so they mend themselves
const HIP = 0.97, KNEEL = 0.53, ANKLE = 0.095, GAP = 0.42, GRIP = 0.055;      // hips above the ground standing and on one knee, an ankle above it, how far from the body to walk, half of what the hands hold, m
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const facing = veh => Math.atan2(veh.m[6], veh.m[8]);      // as a turn about Y
const mix3 = (a, b, t, out) => { for (let i = 0; i < 3; i++) out[i] = mix(a[i], b[i], t); return out; };

// ---------------------------------------------------------------------------------------------------- round the rig
// The line walked round a rig, in its own axes: right, back, left and front sides.
const wide = veh => Math.max((veh.rig.w || 1.9) / 2, veh.halfTrack + (veh.monster ? 0.4 * veh.r : 0.2));      // half of it, tyres and all
const fence = veh => { const r = veh.rig, x = wide(veh) + GAP, f = veh.a + r.fo + GAP, b = veh.b + r.ro + GAP; return { x, f, b, len: 4 * x + 2 * (f + b) }; };
function onto(F, p) {      // the nearest spot on it: how far round, clockwise seen from above from the front left corner
  const x = clamp(p[0], -F.x, F.x), z = clamp(p[1], -F.f, F.b), L = F.f + F.b, d = [z + F.f, F.x - x, F.b - z, x + F.x], i = d.indexOf(Math.min(...d));
  return [x + F.x, 2 * F.x + z + F.f, 2 * F.x + L + F.x - x, 4 * F.x + L + F.b - z][i];
}
function spot(F, s) {
  const L = F.f + F.b, w = 2 * F.x; s = ((s % F.len) + F.len) % F.len;
  return s < w ? [s - F.x, -F.f] : s < w + L ? [F.x, s - w - F.f] : s < 2 * w + L ? [F.x - (s - w - L), F.b] : [-F.x, F.b - (s - 2 * w - L)];
}
// The way from one spot beside a rig to another, as corners, and how long it is. js/harm.js may ask, to allow time for it.
export function wayRound(veh, from, to) {
  const F = fence(veh), L = F.f + F.b, w = 2 * F.x, a = onto(F, from), b = onto(F, to), way = [from.slice()]; let d = b - a; if (d > F.len / 2) d -= F.len; if (d < -F.len / 2) d += F.len;
  const corners = [0, w, w + L, 2 * w + L].map(c => d > 0 ? (c - a + F.len) % F.len : (a - c + F.len) % F.len).filter(t => t > 0.01 && t < Math.abs(d)).sort((p, q) => p - q);
  if (corners.length) way.push(spot(F, a)); for (const t of corners) way.push(spot(F, a + Math.sign(d) * t)); if (corners.length) way.push(spot(F, b)); way.push(to.slice());
  let len = 0; const at = way.map((p, i) => i ? (len += Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1])) : 0); return { way, at, len };
}
// Where somebody steps down: beside the seat, or by the left side when the rig has none to show.
export function door(veh) { const S = SEATS[veh.rig.id], F = fence(veh), side = S && S.seat[0] > 0.1 ? 1 : -1; return [side * F.x, S ? clamp(S.seat[2] - 0.3, -F.f + 0.5, F.b - 0.5) : 0]; }

// ---------------------------------------------------------------------------------------------------- the figure
// The seat belt is part of the figure: left out here. Its triangles are told by their finish (`strap` in tools/rig-hero/driver.mjs).
const loose = new WeakMap();
function unbelted(model) {
  if (loose.has(model)) return loose.get(model); const out = {};
  for (const k of ["near", "far"]) {
    const m = model[k], g = m.geometry, c = g.attributes.color, keep = []; for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); if (Math.abs(c.getW(a) - 0.55) > 0.012) keep.push(a, g.index.getX(i + 1), g.index.getX(i + 2)); }
    const n = new THREE.BufferGeometry(); for (const q in g.attributes) n.setAttribute(q, g.attributes[q]); n.setIndex(keep); out[k] = { geometry: n, skeleton: m.skeleton, bindMatrix: m.bindMatrix };
  }
  loose.set(model, out); return out;
}
export class Mechanic extends Figure {
  constructor(game, model) {
    super(unbelted(model), 1, true); this.game = game; this.group.name = "Mechanic"; game.scene.add(this.group); this.group.visible = false; this.on = false;
    this.hip = [0, 0, 0]; this.look = [0, 0, 0]; this._h = [0, 0, 0]; this._p = [0, 0, 0]; this._t = [0, 0, 0];
  }
  _begin(veh) {
    this.on = true; this.door = door(veh); this.sat = SEATS[veh.rig.id] ? fit(SEATS[veh.rig.id]) : null; this.open = !this.sat || !SEATS[veh.rig.id].roof || !!SEATS[veh.rig.id].open; this.at = this.door.slice(); this.path = null; this.goal = null; this.t = this.phase = this.pace = this.crouch = this.work = 0; this.lean = 0; this.was = ""; this.time = 0;
    this.yaw = facing(veh); this.last = null;
  }
  _go(veh, to, secs) { this.path = wayRound(veh, this.at, to); this.secs = Math.max(0.15, secs); this.t = 0; }
  _step(dt) {      // along the way, easing off and up to speed at its ends
    const P = this.path; if (!P) return; this.t = Math.min(1, this.t + dt / this.secs); const d = P.len * smooth(this.t); let i = 1; while (i < P.at.length - 1 && P.at[i] < d) i++;
    const u = clamp((d - P.at[i - 1]) / Math.max(1e-6, P.at[i] - P.at[i - 1]), 0, 1); this.at[0] = mix(P.way[i - 1][0], P.way[i][0], u); this.at[1] = mix(P.way[i - 1][1], P.way[i][1], u); if (this.t >= 1) this.path = null;
  }
  // Once a frame, after the rigs have been placed.
  sync(fix, veh, dt) {
    if (!fix) { if (this.on) { this.on = this.group.visible = false; } return; }
    if (!this.on) this._begin(veh);
    const first = !this.last, world = this.game.world, S = this.sat, ease = rate => 1 - Math.exp(-dt * rate); this.time += dt;
    // where to be: `climb` 0 in the seat, 1 on the ground beside the rig
    let climb = 1;
    if (fix.phase === "out") climb = fix.k;
    else if (fix.phase === "in") {
      if (this.was !== "in") { const P = wayRound(veh, this.at, this.door); this.home = P; this.path = null; this.share = P.len < 0.1 ? 0 : clamp(P.len / 3.4 / 1.5, 0.25, 0.65); }
      if (fix.k < this.share) { this.path = this.home; this.secs = 1; this.t = clamp(fix.k / this.share, 0, 1); this._step(0); this.path ||= null; } else { this.at[0] = this.door[0]; this.at[1] = this.door[1]; this.path = null; climb = 1 - (fix.k - this.share) / (1 - this.share); }
    } else if (fix.stand && (!this.goal || Math.hypot(this.asked[0] - fix.stand[0], this.asked[1] - fix.stand[1]) > 0.03)) {
      const s = this.asked = fix.stand.slice(), by = Math.min(Math.abs(s[1] + veh.a), Math.abs(s[1] - veh.b)) < veh.r + 0.2, out = wide(veh) + 0.38; this.goal = [by && s[1] > -veh.a - veh.rig.fo && s[1] < veh.b + veh.rig.ro && Math.abs(s[0]) < out ? Math.sign(s[0]) * out : s[0], s[1]];      // never in a tyre
      this._go(veh, this.goal, fix.walk || 1);
    }
    this.was = fix.phase; if (fix.phase === "work") this._step(dt);
    const busy = fix.phase === "work" && !this.path && fix.at, g = this.group, m = veh.m;
    // on the ground beside the rig, wherever that is on this hill
    const w = veh.toWorld(this.at[0], 0, this.at[1], this._w), x = w[0], z = w[2], ground = world.height(x, z);
    if (first) this.last = [x, z]; const dx = x - this.last[0], dz = z - this.last[1], step = Math.hypot(dx, dz); this.last[0] = x; this.last[1] = z;
    this.pace += ((dt > 0 ? step / dt : 0) - this.pace) * ease(12); if (climb < 1) this.pace = 0;
    // which way to face: where the feet go, or what is being mended, or out of the door
    const target = busy || (fix.phase === "work" && fix.at) ? veh.toWorld(fix.at[0], fix.at[1], fix.at[2], this._t) : null; let want = this.yaw;
    if (climb < 1) want = facing(veh) - Math.sign(this.door[0]) * 1.35 * smooth(climb * 1.6); else if (step > 0.002) want = Math.atan2(-dx, -dz); else if (target) want = Math.atan2(-(target[0] - x), -(target[2] - z));
    this.yaw += wrap(want - this.yaw) * (climb < 1 ? 1 : ease(11)); const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const local = (px, py, pz, out) => { const a = px - g.position.x, b = pz - g.position.z; out[0] = a * cy - b * sy; out[1] = py - g.position.y; out[2] = a * sy + b * cy; return out; };
    this.crouch += ((busy && fix.pose === "crouch" ? 1 : 0) - this.crouch) * ease(7); this.work += ((busy ? 1 : 0) - this.work) * ease(8); const c = smooth(this.crouch), run = clamp((this.pace - 1.2) / 2.5, 0, 1), move = clamp(this.pace / 0.7, 0, 1);
    // the hips, from the seat over the sill to standing
    const cycle = clamp(0.95 + 0.42 * this.pace, 0.95, 2.4); this.phase = (this.phase + step / cycle) % 1;
    const hipY = mix(HIP - 0.035 * move - 0.05 * run, KNEEL, c) + Math.cos(this.phase * 4 * Math.PI) * 0.018 * move; let hx = x, hy = ground + hipY, hz = z;
    const up = smooth(climb);
    if (climb < 1) {
      const seat = S ? [S.hip[0], S.hip[1] - veh.cgH, S.hip[2]] : [0, (veh.rig.roof || 1.8) + 0.3 - veh.cgH, 0], s = veh.toWorld(seat[0], seat[1], seat[2], this._p), over = smooth(climb * 1.25);
      hx = mix(s[0], x, over); hz = mix(s[2], z, over); hy = mix(s[1], hy, smooth(climb * 1.6 - 0.6)) + (this.open ? 0.08 : -0.1) * Math.sin(Math.PI * clamp(climb * 1.4, 0, 1));      // over the side, or ducking under the roof
    }
    g.position.set(hx, hy, hz); g.rotation.set(0, this.yaw, 0); g.scale.setScalar(S ? mix(S.size, 1, up) : 1); g.updateMatrix(); g.visible = true;
    // how far to bend over to it
    let lean = -0.03 - 0.05 * move - 0.16 * run - 0.25 * Math.sin(Math.PI * up) * (climb < 1 ? 1 : 0);
    if (climb < 1 && S) lean = mix(S.lean, lean, smooth(climb * 3));
    if (target) {
      local(target[0], target[1], target[2], this.look);
      this.look[1] = Math.min(this.look[1], ground + 1.72 - hy);      // as high as the hands go
      if (busy) { const L = this.look; let best = 9; for (let a = -0.04; a > -1.15; a -= 0.03) { const far = Math.max(0, Math.hypot(L[1] - 0.487 * Math.cos(a), L[2] - 0.487 * Math.sin(a)) - 0.5) - a * 0.12; if (far < best) { best = far; lean = a; } } }      // bent over no more than it takes
    }
    this.lean += (lean - this.lean) * (first || climb < 1 ? 1 : ease(8));
    this._pose(c, move, run, up, local, world, target);
  }
  _pose(c, move, run, up, local, world, target) {
    const R = this.rot, P = this.pos, L = this.lean - BIND.lean, h = this._h, g = this.group, sway = Math.sin(this.phase * 2 * Math.PI) * move;
    R.hips.setFromAxisAngle(Y, sway * 0.1).multiply(q1.setFromAxisAngle(X, -BIND.lean + this.lean * 0.55)); this._hang("spine", "hips");
    R.spine.setFromAxisAngle(X, -BIND.lean + this.lean * 0.85); this._hang("chest", "spine");
    R.chest.setFromAxisAngle(Y, -sway * 0.14).multiply(q1.setFromAxisAngle(X, L)); this._hang("neck", "chest");
    let nod = this.lean * 0.3, yaw = 0; if (target) { const T = this.look, d = Math.max(0.2, Math.hypot(T[0], T[2])); nod = mix(nod, clamp(Math.atan2(T[1] - 0.62, d), -0.95, 0.4), 0.3 + 0.6 * this.work); yaw = clamp(Math.atan2(-T[0], -T[2]), -0.8, 0.8); }
    R.neck.setFromAxisAngle(Y, yaw * 0.5).multiply(q1.setFromAxisAngle(X, L * 0.5 + nod * 0.35)); this._hang("head", "neck"); R.head.setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(X, nod));
    // the hands swing by the sides, or hold what is being mended and turn it to and fro
    const T = this.look, w = this._w, beat = this.time * 5.2, turn = 0.42 * Math.sin(beat) * (0.55 + 0.45 * Math.sin(this.time * 0.9)), hold = this._hold ||= [0, 0, 0], pole = this._pole2 ||= [0, 0, 0];
    const sh = 0.487 * Math.cos(this.lean), tilt = clamp(Math.atan2(sh - T[1], Math.max(0.05, -T[2])), 0.05, 1.25), far = Math.hypot(T[0], T[1] - sh, T[2]) || 1, back = 0.02 / far;
    hold[0] = T[0] * (1 - back); hold[1] = T[1]; hold[2] = T[2] * (1 - back) + 0.02;
    for (const [k, side] of SIDES) {
      this._hang("arm" + k, "chest"); const a = P["arm" + k], swing = Math.sin((this.phase + (side > 0 ? 0 : 0.5)) * 2 * Math.PI) * move * (0.17 + 0.12 * run);
      h[0] = a[0] + side * 0.075; h[1] = a[1] - 0.545 + 0.17 * run + Math.abs(swing) * 0.25; h[2] = a[2] - 0.07 - 0.13 * run + swing;
      const busy = this.work; if (busy > 0.001) { rim(hold, GRIP, tilt, (side > 0 ? BIND.hold : Math.PI - BIND.hold) - turn, side, q2, w).multiply(HELD[k]); mix3(h, w, smooth(busy), h); }
      pole[0] = mix(0.25, ELBOW[0], busy); pole[1] = mix(-0.2, ELBOW[1], busy); pole[2] = mix(1, ELBOW[2], busy); this._limb("arm", "fore", "hand", k, LEN.arm, LEN.fore, pole, h);
      R["hand" + k].copy(R["fore" + k]); if (busy > 0.001) R["hand" + k].slerp(q2, smooth(busy));
    }
    // the feet: on the ground for half of each step, then lifted forward; or down on the right knee
    const reach = clamp(0.95 + 0.42 * this.pace, 0.95, 2.4), on = mix(0.6, 0.36, run);
    for (const [k, side] of SIDES) {
      this._hang("thigh" + k, "hips"); const u = (this.phase + (side > 0 ? 0.5 : 0)) % 1, down = u < on, s = down ? u / on : (u - on) / (1 - on), half = reach * on / 2;
      let fz = (down ? -half + 2 * half * s : half - 2 * half * smooth(s)) * move, lift = down ? 0 : Math.sin(Math.PI * s) * (0.07 + 0.16 * run) * move, toe = down ? -Math.max(0, s - 0.6) * 0.9 * move : mix(-0.6, 0.25, s) * move;
      h[0] = side * 0.115; h[2] = fz + 0.02; if (c > 0) { h[0] = mix(h[0], side * 0.15, c); h[2] = mix(h[2], side > 0 ? 0.4 : -0.3, c); toe = mix(toe, side > 0 ? -1.15 : 0, c); }
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), wx = g.position.x + h[0] * cy + h[2] * sy, wz = g.position.z - h[0] * sy + h[2] * cy;
      h[1] = world.height(wx, wz) - g.position.y + ANKLE + lift + Math.max(0, -toe) * 0.085; const ground = h[1];
      if (up < 1) { h[1] = mix(-0.3, Math.max(ground, -0.86), smooth(up * 1.7 - 0.5)); h[2] = mix(-0.72, h[2], smooth(up * 1.4)); }      // still folded, coming out of the seat
      const kneel = side > 0 ? c : 0, a = P["thigh" + k], l = Math.hypot(h[0] - a[0], h[1] - a[1], h[2] - a[2]), most = (LEN.thigh + LEN.shin) * 0.985; if (l > most) for (let i = 0; i < 3; i++) h[i] = a[i] + (h[i] - a[i]) * most / l;
      pole[0] = mix(0.1, 0.05, kneel); pole[1] = mix(mix(KNEE[1], 0.1, up), -0.9, kneel); pole[2] = mix(mix(KNEE[2], -1, up), -0.7, kneel); this._limb("thigh", "shin", "foot", k, LEN.thigh, LEN.shin, pole, h); R["foot" + k].setFromAxisAngle(X, toe - BIND.toe * up);      // (drawn heel down, toes up, on a pedal)
    }
    this._place();
  }
  dispose() { this.group.removeFromParent(); super.dispose(); }
}

// Called once a frame by the game. The figure is fetched when there is first something to mend, and made on the first repair.
export function mend(game, dt) {
  const fix = game.harm && game.harm.fix, veh = game.veh; if (!game.harm || ALONE.includes(veh.rig.id) || who(veh.rig)) return;      // (nor has anybody alive a mechanic: js/harm.js has them lie down)
  if (!game.mechanic) { if (!game._mechanicP) game._mechanicP = loadFigure().then(m => { if (m && !game.gone) game.mechanic = new Mechanic(game, m); else if (!m) game._mechanicP = null; }); return; }
  game.mechanic.sync(fix, veh, dt);
  const seated = game.model.root.getObjectByName("Driver"); if (seated) seated.visible = !game.mechanic.on;
}
