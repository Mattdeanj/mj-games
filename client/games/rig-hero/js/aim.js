// Placing the winch line. While the Winch key is waiting for a spot (game.aim) the view lets go of the rig: it looks at a
// point on the ground that a finger drags about like a map, so the ground ahead of or behind the rig can be brought up
// close (the owner, 2026-12-28: "pinch zoom out and in and not be centered around the rig anymore").
//   one finger (or the left mouse button) drags the ground; a tap that does not move hooks the line there
//   two fingers pinch nearer and farther about the spot between them, slide, and twist to turn the view
//   mouse wheel: nearer and farther about the pointer; right button: turn. Controller: the right stick slides the view.
// A ring on the ground shows how far the line reaches. The usual view, its angle and its zoom are untouched, and come back
// once the line is on or put away.
import * as THREE from "../vendor/three.module.min.js";

// A 10,000 lb truck winch carries 85 to 100 ft of rope (WARN VR EVO 10-S 90 ft, Smittybilt X2O Gen3 98.5 ft).
// The owner had a 50 ft extension rope added (2026-12-28: "Yes let's do 150"): 100 ft on the drum and 50 more, 150 ft in all.
// It comes out only when the rope on the drum is too short ("only if we go past the 100 or if we double up on line"). A
// doubled line runs out and back, so it needs it past 50 ft and reaches 75.
export const WINCH_LINE = 30.5, WINCH_REACH = 45.7, EXTENSION = WINCH_REACH - WINCH_LINE, WINCH_NEAR = 3;
export const canDouble = dist => dist * 2 <= WINCH_REACH;
export const needsExtension = (dist, double) => dist * (double ? 2 : 1) > WINCH_LINE;
const NEAR = 5, FAR = 110, START = 20, ROAM = WINCH_REACH + 8;      // metres from the ground looked at; how far from the rig it can slide
const LOW = 0.62, HIGH = 1.2;      // tilt: from the side when close, more from above when far
const TAP = 10;                    // px a finger may wander and still be a tap
const IN = 0.7;                    // seconds the view takes to settle in; after that the ground sticks to the finger
const N = 180, WIDE = 0.16;        // the ring: points round it, half its width in metres
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Aim {
  constructor(game) {
    this.g = game; this.on = false; this.x = this.z = this.y = this.yaw = 0; this.dist = START; this.t = 0; this.moved = false;
    this.tap = null; this.two = null; this.ray = new THREE.Raycaster(); this.v2 = new THREE.Vector2();
    // (pale blue with a dark edge: the line to drive is amber, and this has to show on red rock, grass and snow)
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * 12), 3));
    const ix = [], col = new Float32Array((N + 1) * 16);
    for (let i = 0; i <= N; i++) for (let q = 0; q < 4; q++) { col.set(q === 1 || q === 2 ? [0.55, 0.9, 1, 1] : [0, 0.02, 0.05, 0], (i * 4 + q) * 4); if (i < N && q < 3) { const a = i * 4 + q; ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } }
    geo.setIndex(ix); geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
    // drawn over everything: a rise in the ground must not hide where the line stops
    this.ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    this.ring.frustumCulled = false; this.ring.renderOrder = 20; this.ring.visible = false; game.scene.add(this.ring);
    // the spot a controller, or Space on a keyboard, hooks to: the middle of the view, once it has been moved
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#8ce6ff", transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.mark.renderOrder = 21; this.mark.visible = false; game.scene.add(this.mark);
  }
  // Called for every camera step: true while the view is this one's.
  live() {
    const g = this.g; if (g.aim === this.on) return this.on;
    this.on = !!g.aim; this.tap = this.two = null;
    if (this.on) {
      this.yaw = g.camYaw + g.orbit; this.dist = START; this.t = 0; this.moved = false; this.rx = undefined;
      this.x = Math.sin(this.yaw) * 4; this.z = -Math.cos(this.yaw) * 4; this.y = this._ground();
    } else this.ring.visible = this.mark.visible = false;
    return this.on;
  }
  // the middle of the view is kept as an offset from the rig
  _ground() { const p = this.g.veh.p; return this.g.world.height(p[0] + this.x, p[2] + this.z); }
  _slide(dx, dz) {
    this.x += dx; this.z += dz; const d = Math.hypot(this.x, this.z); if (d > ROAM) { this.x *= ROAM / d; this.z *= ROAM / d; }
    this.moved = true;
  }
  // Puts the camera's place (o.t*) and what it looks at (o.l*) in o. Returns true when it should go there at once.
  camera(dt, portrait, o) {
    const p = this.g.veh.p, w = this.g.world, d = this.dist, k = clamp(Math.log(d / NEAR) / Math.log(FAR / NEAR), 0, 1), pitch = LOW + (HIGH - LOW) * k;
    this.t += dt; this.y += (this._ground() - this.y) * Math.min(1, dt * 8);
    const fx = p[0] + this.x, fz = p[2] + this.z, sx = Math.sin(this.yaw), sz = -Math.cos(this.yaw), low = portrait ? 0.2 * d : 0;      // on a phone held upright the controls cover the bottom: the spot sits in the middle of what is left
    o.lx = fx - sx * low; o.lz = fz - sz * low; o.ly = this.y;
    o.tx = o.lx - sx * d * Math.cos(pitch); o.tz = o.lz - sz * d * Math.cos(pitch); o.ty = this.y + d * Math.sin(pitch);
    // over any rise between the camera and the spot
    let lift = 0; for (let i = 1; i <= 6; i++) { const u = i / 6; lift = Math.max(lift, (w.height(fx + (o.tx - fx) * u, fz + (o.tz - fz) * u) + 0.7 - this.y - (o.ty - this.y) * u) / u); }
    o.ty += Math.min(lift, 30);
    return this.t > IN;
  }

  // ---------------------------------------------------------------- fingers
  _aim(x, y) { const r = this.g.app.canvas.getBoundingClientRect(); this.ray.setFromCamera(this.v2.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.g.camera); return this.ray.ray; }
  // where a point of the screen falls on the level through the spot looked at, from the rig
  _at(x, y) {
    const { origin: o, direction: d } = this._aim(x, y), p = this.g.veh.p, far = this.dist * 3, t = d.y < -0.02 ? Math.min(far, (this.y - o.y) / d.y) : far;
    return [o.x + d.x * t - p[0], o.z + d.z * t - p[2]];
  }
  // nearer or farther (and round) about one point of the ground, which stays where it is on the screen
  _about(at, scale, turn) {
    const d = clamp(this.dist * scale, NEAR, FAR), k = d / this.dist, c = Math.cos(turn), s = Math.sin(turn), dx = (this.x - at[0]) * k, dz = (this.z - at[1]) * k; this.dist = d; this.yaw += turn;
    this._slide(at[0] + dx * c - dz * s - this.x, at[1] + dx * s + dz * c - this.z);
  }
  down(e, pts) {
    this.tap = pts.size === 1 && !(e.button > 0) ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; this.two = null; this.last = { x: e.clientX, y: e.clientY };
    this.spin = e.button === 2;
  }
  // pts: every finger on the view, already moved
  move(e, pts) {
    const P = [...pts.values()];
    if (P.length >= 2) {
      const [a, b] = P, n = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, turned: 0 }, w = this.two; this.tap = null; this.two = n;
      if (!w || n.d < 8 || w.d < 8) return;
      let r = n.a - w.a; r -= 2 * Math.PI * Math.round(r / (2 * Math.PI)); n.turned = w.turned + r;      // a pinch wobbles: it only turns the view once it is plainly a twist
      const A = this._at(w.x, w.y), B = this._at(n.x, n.y); this._slide(A[0] - B[0], A[1] - B[1]); this._about([A[0], A[1]], w.d / n.d, Math.abs(n.turned) > 0.2 ? -r : 0);
      return;
    }
    if (!pts.has(e.pointerId)) return;
    const l = this.last; if (this.tap) { if (Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) <= TAP) return; this.tap = null; }
    if (l) { if (this.spin) this.yaw += (e.clientX - l.x) * 0.006; else { const A = this._at(l.x, l.y), B = this._at(e.clientX, e.clientY); this._slide(A[0] - B[0], A[1] - B[1]); } }
    this.last = { x: e.clientX, y: e.clientY };
  }
  // A finger lifted. True when it was a tap.
  up(e, pts) {
    const t = this.tap; this.tap = this.two = null; const [q] = pts.values(); this.last = q ? { x: q.x, y: q.y } : null;      // one finger of two lifted: the other carries on from where it is
    return !!t && e.type === "pointerup" && t.id === e.pointerId;
  }
  wheel(e) { this._about(this._at(e.clientX, e.clientY), Math.exp(clamp(e.deltaY, -240, 240) * 0.0012), 0); }
  // the controller's right stick, as the turn and tilt it would have been
  stick(turn, tilt) { const k = this.dist * 0.3, c = Math.cos(this.yaw), s = Math.sin(this.yaw), r = turn * k, f = -tilt * 2 * k; this._slide(c * r + s * f, s * r - c * f); }

  // ---------------------------------------------------------------- the ring
  update() {
    if (!this.on) return;
    const g = this.g, v = g.veh, p = v.p, w = g.world, h = v.heading();
    this.mark.visible = this.moved && /\b(pad|keys)\b/.test(document.body.className);
    if (this.mark.visible) { const s = clamp(this.dist / 17, 0.6, 3); this.mark.scale.set(s, s, s); this.mark.position.set(p[0] + this.x, this._ground() + 0.25, p[2] + this.z); }
    // width follows the zoom, so the ring reads the same near and far
    const wide = WIDE * clamp(this.dist / 17, 0.6, 3.5);
    if (this.rx !== undefined && Math.hypot(p[0] - this.rx, p[2] - this.rz) < 0.2 && Math.abs(h - this.rh) < 0.02 && Math.abs(wide / this.rw - 1) < 0.1 && this.ring.visible && ++this.age < 30) return;      // (looked at again now and then: finer ground may have come in)
    this.rx = p[0]; this.rz = p[2]; this.rh = h; this.rw = wide; this.age = 0; this.ring.visible = true;
    const a = this.ring.geometry.attributes.position, hook = { 1: v.hook(1, []), [-1]: v.hook(-1, []) };
    for (let i = 0; i <= N; i++) {
      const t = i / N * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), H = hook[endOf(v, p[0] + c, p[2] + s)];
      let r = WINCH_REACH * 0.6, y = 0; for (; r < ROAM + 4; r += 0.4) { const x = p[0] + c * r, z = p[2] + s * r; if (Math.hypot(x - H[0], w.height(x, z) + 0.25 - H[1], z - H[2]) > WINCH_REACH) break; }
      for (let q = 0; q < 4; q++) { const R = r + [-3, -1, 1, 3][q] * wide, x = p[0] + c * R, z = p[2] + s * R; y = w.height(x, z) + 0.2; a.setXYZ(i * 4 + q, x, y, z); }
    }
    a.needsUpdate = true;
  }
  dispose() { this.g.scene.remove(this.ring); this.g.scene.remove(this.mark); this.ring.geometry.dispose(); this.mark.geometry.dispose(); this.ring.material.dispose(); this.mark.material.dispose(); }
}
// Which end of the rig a line to (x, z) leaves from: 1 the front, -1 the back.
export function endOf(v, x, z) { return (x - v.p[0]) * -v.m[6] + (z - v.p[2]) * -v.m[8] >= 0 ? 1 : -1; }
