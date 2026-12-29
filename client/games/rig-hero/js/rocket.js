// The Tumbler's rocket, one you can watch (the owner, 2026-12-28: "for the rocket, let's see if you can actually animate or display the
// rocket, launching and blowing up"): it is thrown out of the nose, its motor lights a moment later, and it flies a straight line,
// faster and faster, on a flame with a trail of smoke that hangs in the air behind it. js/gadgets.js says what it hits; js/cannon.js
// shows a friend's and draws the blast. Larger than the real thing would be, so that it can be seen from behind the rig.
import * as THREE from "../vendor/three.module.min.js";
const R = Math.random, OUT = 20, LIT = 0.1, PUSH = 105, TOP = 78;      // m/s it leaves at, s until the motor lights, m/s² of it, m/s at most
let kit = null;
// The burning motor from behind: a soft ball of light, drawn over the smoke, which would hide it.
function halo() { const N = 64, a = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = Math.max(0, 1 - Math.hypot(i - 31.5, j - 31.5) / 31.5), k = (j * N + i) * 4; a[k] = 255 * Math.min(1, q * q * 1.6); a[k + 1] = 255 * Math.min(1, q * q * q * 1.7); a[k + 2] = 255 * Math.min(1, q ** 5 * 1.6); a[k + 3] = 255; }
  const t = new THREE.DataTexture(a, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }); }
function make() {
  if (!kit) {
    const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35, ...o }), glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), z = g => g.rotateX(-Math.PI / 2);
    kit = { body: z(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 12)), nose: z(new THREE.ConeGeometry(0.1, 0.34, 12)).translate(0, 0, -0.72), band: z(new THREE.CylinderGeometry(0.104, 0.104, 0.12, 12)).translate(0, 0, -0.38), fin: new THREE.BoxGeometry(0.42, 0.018, 0.26).translate(0, 0, 0.42), pipe: z(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 10)).translate(0, 0, 0.58),
      flame: new THREE.ConeGeometry(0.13, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), ball: new THREE.SphereGeometry(0.17, 10, 8).translate(0, 0, 0.64), pale: std(0xd9dcd8), red: std(0xc8281c), dark: std(0x23262a), fire: glow(0xff8a2a, 0.85), core: glow(0xfff2c4, 0.95), halo: halo() };
  }
  const k = kit, m = new THREE.Group(), add = (g, q) => { const x = new THREE.Mesh(g, q); m.add(x); return x; };
  add(k.body, k.pale).castShadow = true; add(k.nose, k.red); add(k.band, k.red); add(k.pipe, k.dark); for (const a of [Math.PI / 4, -Math.PI / 4]) add(k.fin, k.dark).rotation.z = a;
  const f = new THREE.Group(); f.position.z = 0.6; f.add(new THREE.Mesh(k.flame, k.fire), new THREE.Mesh(k.flame, k.core)); f.visible = false; const ball = add(k.ball, k.core); ball.visible = false; m.add(f);
  const h = new THREE.Sprite(k.halo); h.position.z = 0.9; h.renderOrder = 6; h.visible = false; m.add(h); m.userData = { f, ball, h }; return m;
}
// Seconds it takes to go L metres, leaving at `sp` m/s.
export function flight(L, sp = OUT) { let t = 0, s = 0; for (let v = sp; s < L && t < 6; t += 0.02) { if (t > LIT) v = Math.min(Math.max(TOP, sp), v + PUSH * 0.02); s += v * 0.02; } return t; }
export const leaves = along => OUT + Math.max(0, along);
export class Rocket {
  // a: where it leaves from, d: the way it goes (unit), sp: m/s
  constructor(scene, parts, a, d, sp = OUT, light = false) {      // light: a helicopter's, half the size and a thinner trail, for there are many
    this.light = light; this.scene = scene; this.P = parts; this.p = [...a]; this.d = d; this.sp = sp; this.t = 0; this.gap = 0; this.m = make(); if (light) this.m.scale.setScalar(0.62); this.m.position.set(...a); this._turn(); scene.add(this.m);
    for (let i = 0; i < (light ? 5 : 16); i++) { const c = 0.62 + R() * 0.2, s = 2 + R() * 6; parts.emit(a[0], a[1], a[2], -d[0] * s + (R() - 0.5) * 4, 0.4 + R() * 1.6, -d[2] * s + (R() - 0.5) * 4, c, c, c, 0.6, 0.4 + R() * 0.4, 1 + R() * 0.8, -0.3, 2.2); }
  }
  get v() { return this.d.map(q => q * this.sp); }
  _turn() { const p = this.p, d = this.d; this.m.lookAt(p[0] - d[0], p[1] - d[1], p[2] - d[2]); this.m.rotateZ(this.t * 5); }      // (a group looks along +z, and its nose is at -z)
  step(dt) {
    const P = this.P, d = this.d, was = this.sp, lit = (this.t += dt) > LIT; if (lit) this.sp = Math.min(Math.max(TOP, was), was + PUSH * dt); const far = (was + this.sp) / 2 * dt, a = [...this.p]; for (let i = 0; i < 3; i++) this.p[i] += d[i] * far;
    this.m.position.set(...this.p); this._turn(); const { f, ball, h } = this.m.userData; f.visible = ball.visible = h.visible = lit; this.gone = (this.gone || 0) + far;
    if (lit) {
      const L = 1.5 + R() * 0.8; f.children[0].scale.set(1.15, 1.15, L); f.children[1].scale.set(0.55, 0.55, L * 0.55); ball.scale.setScalar(0.85 + R() * 0.4); h.scale.setScalar((1.7 + Math.min(4, this.gone * 0.045)) * (0.85 + R() * 0.3));      // (a little larger as it goes, or it would be lost far off)
      // smoke every half a metre of the way, whatever the frame rate, so the trail has no holes in it
      const every = this.light ? 1.5 : 0.5; for (this.gap += far; this.gap > every; this.gap -= every) { const u = 1 - this.gap / far, c = 0.72 + R() * 0.16; P.emit(a[0] + d[0] * (far * u - 1.1), a[1] + d[1] * (far * u - 1.1), a[2] + d[2] * (far * u - 1.1), -d[0] * 2 + (R() - 0.5) * 0.8, 0.15 + R() * 0.5, -d[2] * 2 + (R() - 0.5) * 0.8, c, c, c * 0.98, 0.46, 0.34 + R() * 0.16, 1.6 + R() * 0.9, -0.12, 1); }
      P.emit(this.p[0] - d[0] * 1.4, this.p[1] - d[1] * 1.4, this.p[2] - d[2] * 1.4, 0, 0, 0, 1, 0.62, 0.22, 0.9, 0.42, 0.08, 0, 0);
    }
  }
  end() { this.scene.remove(this.m); }
}
