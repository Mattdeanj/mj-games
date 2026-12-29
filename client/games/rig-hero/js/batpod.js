// The Tumbler breaks and its driver rides on: the Batpod, wherever it is launched and whoever's it is (your own rig, a friend's as
// it is seen here, a computer's in the derby). The owner, 2026-12-28: "I'd like the bat pod to be able to launch during Demolition
// Derby, even to the point where if like the Batmobile or the tumbler breaks, then it automatically launches. And then obviously he
// has the weaker gun, and he's going to have a whole lot less health, and then once it breaks, he'll just fall off the bike, right?
// We're obviously not going to kill him or anything."
//  - The same vehicle object becomes the Batpod (`remake`), so everything that holds it carries on.
//  - What is left of the Tumbler burns where it stopped (`Husk`).
//  - The Batpod is broken: it goes over, and its rider rolls clear and gets up (`Fall`).
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "./physics.js";
import { POD } from "./rigs.js";
import { loadRig } from "./rig-model.js";

const R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, V = new THREE.Vector3(), Q = new THREE.Quaternion(), BOX = new THREE.Box3();
const LEAP = 3.2, SPEED = 9;      // m ahead of the Tumbler's middle it comes out; m/s it leaves with at the least

export function remake(v, rig, gear, world, aids) {
  const keep = { launched: v.launched, blasts: v.blasts, tc: v.tc, mode: v.mode, time: v.time, rain: v.rain }, nv = new Vehicle(rig, gear, world, { rockMu: world.meta.biome === "slickrock" ? 1.16 : 1 }); if (aids) aids(nv);
  for (const k of Object.keys(v)) if (!(k in nv)) delete v[k];
  Object.assign(v, nv, keep); return v;
}
// Models kept ready, because a Tumbler that breaks cannot wait for one. buildRig takes a loaded model apart, so each serves once: what is
// taken is loaded again (the file itself is kept, js/rig-model.js).
export class Stock {
  constructor(low, kit = null) { this.low = low; this.kit = kit; this.of = new Map(); }
  _(rig) { let q = this.of.get(rig); if (!q) this.of.set(rig, q = { have: [], due: 0, want: 0, last: null }); return q; }
  // At least n of this rig ready, now and after each is taken. Settles when they are here.
  fill(rig, n = 1) { const q = this._(rig); q.want = Math.max(q.want, n); const all = [q.last]; while (q.have.length + q.due < q.want) { q.due++; all.push(loadRig(rig, { low: this.low, kit: this.kit }).then(a => { q.have.push(a); }, e => console.error(e)).then(() => { q.due--; })); } return q.last = Promise.all(all); }
  has(rig) { return this._(rig).have.length > 0; }
  take(rig) { const a = this._(rig).have.shift(); this.fill(rig); return a; }
}
// Out of the Tumbler: straight ahead, or where there is room if somebody or something stands there. free(x, z): is there?
export function leave(v, free = () => true) {
  const m = v.m, h0 = Math.atan2(-m[6], m[8]), p = [v.p[0], v.p[2]], sp = Math.max(SPEED, v.fwdSpeed || 0); let hd = h0;
  for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) { const h = h0 + a, x = Math.sin(h), z = -Math.cos(h); if (free(p[0] + x * LEAP, p[1] + z * LEAP) && free(p[0] + x * (LEAP + 3), p[1] + z * (LEAP + 3))) { hd = h; break; } }
  return () => { const x = Math.sin(hd), z = -Math.cos(hd); v.place(p[0] + x * LEAP, p[1] + z * LEAP, hd); v.p[1] += 0.25; v.v[0] = x * sp; v.v[1] = 2.2; v.v[2] = z * sp; };
}
export const pod = (v, world, aids) => remake(v, POD, [], world, aids);

// The Tumbler, finished: dark, without the two wheels that left, on fire for a while. life: seconds until it is cleared away (0: it stays).
export class Husk {
  constructor(g, root, at, life = 0) {
    this.g = g; this.root = root; this.at = at.slice(); this.t = 0; this.life = life; this.wreck = null; const P = g.parts;
    for (const n of ["FL", "FR"]) { const w = root.getObjectByName(n); if (w) w.visible = false; }
    root.traverse(o => { if (o.isMesh && o.material && o.material.color && !o.material._burnt) { o.material = o.material.clone(); o.material._burnt = true; o.material.color.multiplyScalar(0.35); if (o.material.emissive) { o.material.emissive.setScalar(0); o.material.emissiveIntensity = 0; } o.material.roughness = 1; if ("clearcoat" in o.material) o.material.clearcoat = 0; } });
    if (P) for (let i = 0; i < 160; i++) { const a = R() * 6.283, e = R() * 1.4, s = 4 + R() * 12, hot = R(); P.emit(at[0] + (R() - 0.5) * 2, at[1] + 0.3 + R(), at[2] + (R() - 0.5) * 2, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 2, Math.sin(a) * Math.cos(e) * s, 1, 0.35 + hot * 0.5, 0.08 + hot * 0.2, 0.9, 0.3 + R() * 0.6, 0.5 + R() * 0.7, 3, 2.5); }
    (g.husks || (g.husks = [])).push(this);
  }
  update(dt) {
    if (this.t > 40 && !this.life) return; this.t += dt; const a = this.at, P = this.g.parts, fire = this.t < 14;
    if (P && R() < dt * (fire ? 40 : 10)) P.emit(a[0] + (R() - 0.5) * 2.4, a[1] + 0.6 + R() * 0.6, a[2] + (R() - 0.5) * 2.4, R() - 0.5, 1.5 + R() * 2, R() - 0.5, fire && R() < 0.5 ? 1 : 0.12, fire && R() < 0.5 ? 0.5 : 0.11, 0.1, 0.6, 0.3 + R() * 0.4, 1.6 + R(), -1.5, 1.6);
    if (this.life && this.t > this.life) this.clear();
  }
  clear() { if (this.gone) return; this.gone = true; if (this.wreck) this.wreck.dispose(); this.g.scene.remove(this.root); const L = this.g.husks, i = L.indexOf(this); if (i >= 0) L.splice(i, 1); }
}

// The Batpod has had it. The machine goes down on its side; the rider is thrown clear, rolls, and gets up. Looks only: once a
// frame, after the rig has been set where it is (`update`). c: { veh, model }
const RIDER = /^Body_(Suit|Clasp|Skin|Cape)/, ROLL = 1.25, REST = 0.55, RISE = 0.7, STAND = 1.1;      // seconds he rolls, lies and gets up; rad he straightens from his crouch over the tank
export class Fall {
  constructor(g, c) {
    this.g = g; this.c = c; this.t = 0; const v = c.veh, root = c.model.root, m = v.m; this.side = R() < 0.5 ? -1 : 1; root.updateMatrixWorld(true); const f = v.forward([0, 0, 0]), F = this.F = new THREE.Vector3(...f).applyQuaternion(root.quaternion.clone().invert()); F.y = 0; F.normalize(); this.R = new THREE.Vector3(-F.z, 0, F.x);      // the way it points, and its right, in the model's own axes
    const parts = []; root.traverse(o => { if (RIDER.test(o.name) && !parts.some(p => { for (let q = o.parent; q; q = q.parent) if (q === p) return true; return false; })) parts.push(o); }); this.hid = parts.map(o => [o, o.parent]);
    BOX.makeEmpty(); for (const o of parts) BOX.expandByObject(o); if (BOX.isEmpty()) return;
    const mid = BOX.getCenter(new THREE.Vector3()), G = this.man = new THREE.Group(), inner = this.inner = new THREE.Group(); G.position.copy(mid); G.quaternion.copy(root.quaternion); G.updateMatrixWorld(true); G.add(inner); g.scene.add(G); inner.updateMatrixWorld(true); for (const o of parts) inner.attach(o);
    this.tall = Math.max(0.35, (BOX.max.y - BOX.min.y) / 2); const sp = Math.hypot(v.v[0], v.v[2]);
    this.vel = [m[0] * this.side * 2.6 + f[0] * Math.min(7, sp * 0.7 + 1), 2.6, m[2] * this.side * 2.6 + f[2] * Math.min(7, sp * 0.7 + 1)]; this.q0 = G.quaternion.clone(); this.hd = Math.atan2(f[0], f[2]) - Math.atan2(F.x, F.z);
  }
  update(dt) {
    this.t += dt; const t = this.t, root = this.c.model.root, k = clamp(t / 0.55, 0, 1), lie = k * k * (3 - 2 * k), p0 = this.c.veh.p;      // (the root of a model stays at the origin: its parts are what is set in the world)
    root.quaternion.setFromAxisAngle(this.F, this.side * lie * 1.32); V.set(...p0); root.position.copy(V).sub(V.applyQuaternion(root.quaternion)); root.position.y -= lie * 0.12;
    const G = this.man; if (!G) return; const w = this.g.world, p = G.position, u = this.vel;
    if (t < ROLL + REST) {
      u[1] -= 9.8 * dt; p.x += u[0] * dt; p.y += u[1] * dt; p.z += u[2] * dt; const y = w.height(p.x, p.z), lo = (y == null ? this.c.veh.p[1] : y) + 0.3; if (p.y < lo) { p.y = lo; if (u[1] < 0) u[1] *= -0.25; const f = Math.exp(-dt * 2.6); u[0] *= f; u[2] *= f; }
      const a = clamp(t / ROLL, 0, 1), turn = (1 - (1 - a) * (1 - a)) * 2 * Math.PI; G.quaternion.copy(this.q0); this.inner.quaternion.setFromAxisAngle(this.F, this.side * turn);
    } else { u[0] = u[2] = 0; const a = clamp((t - ROLL - REST) / RISE, 0, 1), e = a * a * (3 - 2 * a), y = w.height(p.x, p.z);      // up again, facing the way he was going
      Q.setFromEuler(new THREE.Euler(0, this.hd, 0, "YXZ")); G.quaternion.copy(this.q0).slerp(Q, e); this.inner.quaternion.setFromAxisAngle(this.R, e * STAND); p.y = (y == null ? this.c.veh.p[1] : y) + 0.3 + e * (this.tall + 0.12 - 0.3); }
  }
  // Back on the bike, for a model that is used again.
  dispose() { const r = this.c.model.root; r.position.set(0, 0, 0); r.quaternion.identity(); for (const [o, q] of this.hid || []) if (q) q.add(o); if (this.man) this.g.scene.remove(this.man); this.man = null; }
}
