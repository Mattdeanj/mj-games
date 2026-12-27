// Hitch the tow truck's working parts (rig.wrecker). His model carries three nodes for this: the Cable that hangs from
// the tip of his boom, the Hook on its end, and the winch Drum on his deck (tools/rig-hero/rigs/hitch.mjs).
// With nothing hooked up the hook hangs from the boom and swings as he drives: a pendulum that feels his braking, his
// cornering and the slope he stands on. With a strap or his winch line on at the back, the cable runs taut from the
// boom to where that line leaves him, so the strap you see is on his hook. The drum turns as the winch takes in line,
// and his beacons flash while a line is on (steady for a player who asked for less motion).
import * as THREE from "../vendor/three.module.min.js";

const G = 9.81, DAMP = 1.1, MAX_A = 14;
const FWD = -0.24, BACK = 0.5, SIDE = 0.42;      // how far the hook may swing, as parts of the line's length: the tail board is close in front of it

export class Wrecker {
  // model: what buildRig returned. veh: the vehicle it follows. rig: its row in js/rigs.js.
  constructor(model, veh, rig) {
    const find = n => model.root.getObjectByName(n);
    this.veh = veh; this.cable = find("Cable"); this.hook = find("Hook"); this.drum = find("Drum");
    this.ok = !!(this.cable && this.hook && rig.face && rig.face.cable); if (!this.ok) return;      // an older copy of the model: leave it as it is
    this.len0 = rig.face.cable; this.tip = this.cable.position.clone();
    model.root.traverse(o => { if (!this.beacon && o.material && o.material.name === "Beacon") this.beacon = o.material; });
    this.glow = this.beacon ? this.beacon.emissiveIntensity : 0;
    this.u = new THREE.Vector3(0, -1, 0); this.w = new THREE.Vector3(); this.len = this.len0; this.t = 0; this.reel = null;
    this.v0 = null; this._a = new THREE.Vector3(); this._g = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3();
  }
  // The line that leaves him at the back, if one is on.
  _line() { const v = this.veh; for (const l of [v.winch, v.strap]) if (l && l.end < 0 && l.hx !== undefined) return l; return null; }
  update(dt, reduced = false) {
    if (!this.ok) return;
    const v = this.veh, body = this.cable.parent, u = this.u, line = this._line();
    body.updateWorldMatrix(true, false);      // (called once the model is where the rig is this frame: game.js render)
    this._q.setFromRotationMatrix(body.matrixWorld).invert();
    if (line) {
      // taut, from the boom to where the line leaves him
      body.worldToLocal(this._p.set(line.hx, line.hy, line.hz)).sub(this.tip);
      this.len = Math.max(0.3, this._p.length()); u.copy(this._p).divideScalar(this.len); this.w.set(0, 0, 0);
    } else if (dt > 0) {
      // free: gravity and his own acceleration, as the hook feels them, in his own frame
      const a = this._a.set(0, 0, 0), vv = v.v;
      if (vv && this.v0) a.set((vv[0] - this.v0[0]) / dt, (vv[1] - this.v0[1]) / dt, (vv[2] - this.v0[2]) / dt);
      if (vv) this.v0 = [vv[0], vv[1], vv[2]];
      if (a.length() > MAX_A) a.setLength(MAX_A);
      const g = this._g.set(-a.x, -G - a.y, -a.z).applyQuaternion(this._q);
      g.addScaledVector(u, -g.dot(u));                                    // only the part across the line swings it
      this.w.addScaledVector(g, dt / this.len0).multiplyScalar(Math.exp(-DAMP * dt));
      if (reduced) this.w.multiplyScalar(Math.exp(-6 * dt));               // less motion: it settles at once
      u.addScaledVector(this.w, dt);
      // it cannot swing through his tail board, nor right round
      if (u.z < FWD) { u.z = FWD; if (this.w.z < 0) this.w.z *= -0.3; } else if (u.z > BACK) { u.z = BACK; if (this.w.z > 0) this.w.z *= -0.3; }
      if (Math.abs(u.x) > SIDE) { u.x = Math.sign(u.x) * SIDE; if (this.w.x * u.x > 0) this.w.x *= -0.3; }
      if (u.y > -0.3) u.y = -0.3;
      u.normalize(); this.w.addScaledVector(u, -this.w.dot(u));
      this.len += (this.len0 - this.len) * Math.min(1, dt * 5);
    }
    this.cable.quaternion.setFromUnitVectors(this._p.set(0, -1, 0), u); this.cable.scale.set(1, this.len / this.len0, 1);
    this.hook.quaternion.copy(this.cable.quaternion); this.hook.position.copy(this.tip).addScaledVector(u, this.len);
    // the drum turns by the line the winch takes in
    const wn = v.winch;
    if (this.drum && wn && this.reel !== null) this.drum.rotation.x += (this.reel - wn.len) / 0.105;
    this.reel = wn ? wn.len : null;
    // beacons: a slow flash while a line is on
    if (this.beacon) {
      const on = !!(v.winch || v.strap); this.t = on ? this.t + dt : 0;
      this.beacon.emissiveIntensity = !on ? this.glow * 0.3 : reduced ? this.glow : this.glow * (0.25 + 1.75 * Math.sin(this.t * Math.PI * 1.5) ** 2);
    }
  }
  dispose() { if (this.beacon) this.beacon.emissiveIntensity = this.glow; }
}
