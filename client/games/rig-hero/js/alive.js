import { noseZ, screenDepth, screenSlope } from "./stock-face.js";
// A car that is alive (rig.alive, Lightning McQueen): its windscreen is its eyes and its nose has a mouth.
// The model carries the whites of the eyes, an iris node for each eye (EyeL, EyeR) and a face at rest (Lids, Mouth).
// This draws the face that moves in place of the one at rest: eyelids that blink and frown, eyes that follow the
// steering and look about when nothing is happening, and a mouth that says how the drive is going.
// `rig.face` (js/rigs.js) says where the screen and the nose are on the model.
import * as THREE from "../vendor/three.module.min.js";

const N = 40, LID_STEPS = 14;                       // columns across the mouth
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

// What the face does in each mood. smile: how far the corners of the mouth lift (m). open: how far it opens (0 to 1).
// wide: half width of the mouth (m). teeth: 0 none, 1 the top row, 2 clenched. lid: how much of the eye the upper lid
// covers. squint: how far the lower lid comes up. brow: tilt of the upper lids (+ frowning, - worried). pupil: size.
const MOODS = {
  calm:   { smile: 0.061, open: 0.68, wide: 0.47, teeth: 2, lid: 0.22,  squint: 0.0,  brow: 0.34,     pupil: 1 },
  happy:  { smile: 0.08,  open: 0.69, wide: 0.47,  teeth: 1, lid: 0.16, squint: 0.12, brow: 0,     pupil: 1 },
  flying: { smile: 0.075, open: 0.62, wide: 0.46, teeth: 1, lid: 0.22, squint: 0.16, brow: 0.5,   pupil: 0.95 },   // flat out: a big grin and a racer's frown
  launch: { smile: 0.05,  open: 0.5,  wide: 0.38, teeth: 2, lid: 0.3,  squint: 0.1,  brow: 0.9,   pupil: 0.9 },    // digging in
  brake:  { smile: -0.03, open: 0.42, wide: 0.4,  teeth: 2, lid: 0.12, squint: 0.2,  brow: -0.8,  pupil: 0.85 },   // a grimace
  ouch:   { smile: -0.02, open: 0.75, wide: 0.24, teeth: 0, lid: 0.9,  squint: 0.5,  brow: -0.6,  pupil: 0.8 },    // eyes screwed shut
  whoa:   { smile: 0.0,   open: 1.0,  wide: 0.2,  teeth: 0, lid: 0.04, squint: 0.0,  brow: -0.5,  pupil: 0.62 },   // in the air
  back:   { smile: 0.02,  open: 0.0,  wide: 0.3,  teeth: 0, lid: 0.26, squint: 0.0,  brow: -0.3,  pupil: 1 },
};
const KEYS = ["smile", "open", "wide", "teeth", "lid", "squint", "brow", "pupil"];

export class Alive {
  // model: what buildRig returned. veh: the vehicle it follows. rig: its row in js/rigs.js.
  constructor(model, veh, rig) {
    this.model = model; this.veh = veh; this.f = rig.face; this.ok = false;
    const find = n => model.root.getObjectByName(n);
    const eyeL = find("EyeL"), eyeR = find("EyeR");
    if (!this.f || !eyeL || !eyeR) return;          // an older copy of the model: leave it as it is
    this.ok = true;
    for (const n of ["Lids", "Mouth"]) { const o = find(n); if (o) o.visible = false; }
    const f = this.f, [y0, z0] = f.p0, [y1, z1] = f.p1;
    this.len = Math.hypot(y1 - y0, z1 - z0); this.up = [(y1 - y0) / this.len, (z1 - z0) / this.len];
    this.eyes = [eyeL, eyeR].map(o => ({ o, base: o.position.clone(), pitch: Math.atan2(z1 - z0, y1 - y0), pupil: o.children[2], glint: o.children[3] }));
    let paint = null; model.root.traverse(o => { if (!paint && o.material && o.material.name === "Paint") paint = o.material; });
    this.mats = [new THREE.MeshStandardMaterial({ color: 0x230916, roughness: 0.7, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0xe4eafa, roughness: 0.3, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x760d12, roughness: 0.6, side: THREE.DoubleSide })];
    this.lidMat = paint ? paint.clone() : new THREE.MeshStandardMaterial({ color: rig.color }); this.lidMat.side = THREE.DoubleSide; this.lidMat.vertexColors = false; this.paint = paint;       // the body's paint carries baked shading in vertex colours; the lids have none
    // The screen's own frame: x across the car, y up the glass, -z out of it.
    this.scr = new THREE.Group(); this.scr.position.set(0, y0, z0); this.scr.rotation.x = Math.atan2(z1 - z0, y1 - y0);
    eyeL.parent.add(this.scr);
    const strip = (mat, n, parent) => { const g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3));
      for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; parent.add(m); return m; };
    this.lids = [-1, 1].map(sx => ({ sx, up: strip(this.lidMat, LID_STEPS, this.scr), lo: strip(this.lidMat, LID_STEPS, this.scr), edge: strip(this.mats[2], LID_STEPS, this.scr) }));
    this.mouth = { root: new THREE.Group() }; eyeL.parent.add(this.mouth.root);
    this.mouth.lip = strip(this.mats[2], N, this.mouth.root); this.mouth.in = strip(this.mats[0], N, this.mouth.root);
    this.mouth.top = strip(this.mats[1], N, this.mouth.root); this.mouth.bot = strip(this.mats[1], N, this.mouth.root);
    // The folds blend into the paint at the outside and darken at the mouth.
    this.foldMat = this.lidMat.clone();
    this.foldMat.vertexColors = true;
    for (const name of ["upper", "lower"]) {
      const fold = this.mouth[name] = strip(this.foldMat, N, this.mouth.root);
      const colors = [];
      for (let i = 0; i <= N; ++i) colors.push(1, 1, 1, 0.38, 0.24, 0.24);
      fold.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    }
    this.s = { ...MOODS.calm }; this.mood = "calm"; this.hold = 0;
    this.look = [0, 0]; this.glance = [0, 0]; this.glanceT = 2; this.blinkT = 2.5; this.blink = 0; this.shift = 0;
    this.v0 = veh.fwdSpeed || 0; this.acc = 0; this.t = 0;
    this.update(0);
  }
  // Which mood the driving calls for.
  _read(dt) {
    const v = this.veh, f = v.fwdSpeed || 0, a = dt > 0 ? (f - this.v0) / dt : 0; this.v0 = f;
    this.acc = ease(this.acc, clamp(a, -40, 40), 6, dt);
    const sp = Math.abs(f);
    if (dt > 0 && a < -45 && sp > 1.5 && !(v.airborne > 0.1)) { this.mood = "ouch"; this.hold = 0.7; }            // it hit something
    if (this.landed === undefined) this.landed = 0;
    if (v.airborne > 0.35) this.landed = 1; else if (this.landed && !(v.airborne > 0)) { this.landed = 0; this.mood = "ouch"; this.hold = 0.35; }
    if (this.hold > 0) { this.hold -= dt; return this.mood; }
    if (v.airborne > 0.35) return "whoa";
    if (this.acc < -5.5 && sp > 3) return "brake";
    if (f < -1) return "back";
    if (this.acc > 3.2 && sp < 30) return "launch";
    if (sp > 38) return "flying";
    if (sp > 9) return "happy";
    return "calm";
  }
  update(dt) {
    if (!this.ok) return;
    const v = this.veh, f = this.f, s = this.s; this.t += dt;
    const mood = this.mood = this._read(dt), to = MOODS[mood], rate = mood === "ouch" || mood === "whoa" ? 22 : 7;
    for (const k of KEYS) s[k] = ease(s[k], to[k], rate, dt);
    // --- where the eyes look: into the bend, a little further up the road with speed, and about when idle
    const sp = Math.abs(v.fwdSpeed || 0), steer = clamp((v.steer || 0) / 0.5, -1, 1);
    this.glanceT -= dt;
    if (this.glanceT <= 0) { const idle = sp < 2; this.glance = idle && Math.random() < 0.75 ? [(Math.random() * 2 - 1) * 0.11, (Math.random() * 2 - 1) * 0.045] : [0, 0]; this.glanceT = idle ? 0.9 + Math.random() * 2.2 : 1.5 + Math.random() * 3; if (idle && Math.random() < 0.3) this.blinkT = 0; }
    const g = sp < 2 ? this.glance : [0, 0], back = (v.fwdSpeed || 0) < -1;
    const lx = clamp(steer * 0.13 + g[0], -0.15, 0.15), ly = clamp((back ? 0.07 : 0.012 + 0.03 * clamp(sp / 40, 0, 1)) + g[1] - (mood === "brake" ? 0.03 : 0), -0.06, 0.08);
    this.look[0] = ease(this.look[0], lx, 11, dt); this.look[1] = ease(this.look[1], ly, 11, dt);
    for (const e of this.eyes) {
      e.o.position.set(e.base.x + this.look[0], e.base.y + this.look[1] * this.up[0], e.base.z + this.look[1] * this.up[1]);
      e.o.rotation.set(e.pitch, 0, 0);
      e.o.translateZ(screenDepth(e.o.position.x) - screenDepth(e.base.x));
      e.o.rotateY(-Math.atan(screenSlope(e.o.position.x)));
      if (e.pupil) e.pupil.scale.set(s.pupil, 1.35 * s.pupil, 1);
    }
    // --- blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.16; this.blinkT = 2.2 + Math.random() * 3.8; }
    let shut = 0; if (this.blink > 0) { this.blink -= dt; const k = 1 - Math.abs(this.blink / 0.16 * 2 - 1); shut = clamp(k * 1.6, 0, 1); }
    this._lids(Math.max(s.lid, shut), Math.max(s.squint, shut * 0.15), s.brow);
    // --- the mouth leans into the bend
    this.shift = ease(this.shift, steer * 0.05, 6, dt);
    this._mouth(s, this.shift, steer * 0.02 + 0.012 * s.smile / 0.08);
    if (this.paint) this.foldMat.color.copy(this.paint.color);
    if (this.paint && this.lidMat.color.getHex() !== this.paint.color.getHex()) this.lidMat.color.copy(this.paint.color);     // a repaint in the garage
  }
  // Half width of the screen at height y (0 at its foot, len at the roof).
  _half(y) { return mix(this.f.xb, this.f.xt, clamp(y / this.len, 0, 1)); }
  _lids(lid, squint, brow) {
    const L = this.len, n = LID_STEPS;
    for (const d of this.lids) {
      const up = d.up.geometry.attributes.position, lo = d.lo.geometry.attributes.position, ed = d.edge.geometry.attributes.position;
      for (let i = 0; i <= n; i++) {
        const u = i / n, arch = 1 - (u * 2 - 1) ** 2;                       // u: 0 at the bridge, 1 at the pillar
        // the upper lid's edge: lower in the middle of the eye when frowning leans it in, arched over the eye
        let yl = L * (1 - lid) + arch * 0.071 * (1 - lid) + brow * (u - 0.45) * 0.18 * (1 - lid);
        let ys = L * squint * 0.55 + arch * 0.035 * squint;
        yl = clamp(yl, 0, L); ys = clamp(ys, 0, yl);
        const xt = d.sx * mix(0, this._half(L), u), xl = d.sx * mix(0, this._half(yl), u), xs = d.sx * mix(0, this._half(ys), u), xb = d.sx * mix(0, this._half(0), u);
        up.setXYZ(i * 2, xt, L + 0.004, screenDepth(xt) - 0.022); up.setXYZ(i * 2 + 1, xl, yl, screenDepth(xl) - 0.022);
        ed.setXYZ(i * 2, xl, yl + 0.004, screenDepth(xl) - 0.023); ed.setXYZ(i * 2 + 1, xl, yl - 0.011, screenDepth(xl) - 0.023);
        lo.setXYZ(i * 2, xs, ys, screenDepth(xs) - 0.022); lo.setXYZ(i * 2 + 1, xb, -0.004, screenDepth(xb) - 0.022);
      }
      for (const a of [up, lo, ed]) a.needsUpdate = true;
      d.up.geometry.computeVertexNormals(); d.lo.geometry.computeVertexNormals();
    }
  }
  // The nose panel's surface: how far forward it is at (x, y). The same rule as tools/rig-hero/rigs/cherry-bomb.mjs.
  _nz(x, y) { return noseZ(this.f.mouth.nose.z, x, y); }
  _mouth(s, shift, tilt) {
    const m = this.f.mouth, P = k => this.mouth[k].geometry.attributes.position;
    const lip = P("lip"), inn = P("in"), top = P("top"), bot = P("bot"), teeth = clamp(s.teeth, 0, 2);
    for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, x = shift + u * s.wide, round = Math.sqrt(Math.max(0, 1 - u * u));
      const line = m.y + s.smile * (u * u * 1.5 - 0.5) + tilt * u;                 // the line of the closed mouth
      const gap = s.open * round * round, yu = line + 0.012 * round + gap * 0.035, yl = line - 0.012 * round - gap * 0.15;
      const put = (a, k, y, off) => a.setXYZ(k, x, y, this._nz(x, y) - off);
      const fold = 0.054 * round, ridge = 0.021 * round + 0.005;
      put(P("upper"), i * 2, yu + fold, 0.0005);
      put(P("upper"), i * 2 + 1, yu + 0.004 * round, ridge);
      put(P("lower"), i * 2, yl - fold * 0.87, 0.0005);
      put(P("lower"), i * 2 + 1, yl - 0.004 * round, ridge);
      put(lip, i * 2, yu + 0.005 * round, 0.005); put(lip, i * 2 + 1, yl - 0.005 * round, 0.005);
      // Compensate for the straight chord spanning the curved bumper.
      const inset = 0.006 + 0.34 * (yu - yl) ** 2;
      put(inn, i * 2, yu, inset); put(inn, i * 2 + 1, yl, inset);
      // teeth: the top row hangs from the upper lip; clenched, the bottom row comes up to meet it
      const h = yu - yl, th = Math.min(h * (teeth > 1 ? 0.58 : 0.42), 0.076) * clamp(teeth, 0, 1) * (Math.abs(u) < 0.81 ? 1 : 0), bh = Math.min(h * 0.32, 0.076) * clamp(teeth - 1, 0, 1) * (Math.abs(u) < 0.81 ? 1 : 0);
      put(top, i * 2, yu - 0.002, 0.018); put(top, i * 2 + 1, yu - 0.002 - th, 0.018);
      put(bot, i * 2, yl + 0.002 + bh, 0.018); put(bot, i * 2 + 1, yl + 0.002, 0.018);
    }
    for (const k of ["lip", "in", "top", "bot", "upper", "lower"]) { P(k).needsUpdate = true; this.mouth[k].geometry.computeVertexNormals(); }
  }
  dispose() {
    if (!this.ok) return;
    for (const d of this.lids) for (const k of ["up", "lo", "edge"]) { d[k].geometry.dispose(); d[k].removeFromParent(); }
    for (const k of ["lip", "in", "top", "bot", "upper", "lower"]) { this.mouth[k].geometry.dispose(); }
    this.mouth.root.removeFromParent(); this.scr.removeFromParent();
    for (const m of this.mats) m.dispose(); this.lidMat.dispose(); this.foldMat.dispose();
  }
}
