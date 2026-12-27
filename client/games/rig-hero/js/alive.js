import * as stockFace from "./stock-face.js";
import * as wreckerFace from "./wrecker-face.js";
// A car that is alive (rig.alive: Lightning McQueen, and Tow Mater): its windscreen is its eyes and its nose has a mouth.
// The model carries the whites of the eyes, an iris node for each eye (EyeL, EyeR) and a face at rest (Lids, Mouth).
// This draws the face that moves in place of the one at rest: eyelids that blink and frown, eyes that follow the
// steering and look about when nothing is happening, and a mouth that says how the drive is going.
// `rig.face` (js/rigs.js) says where the screen and the nose are on the model.
import * as THREE from "../vendor/three.module.min.js";

const N = 40, LID_STEPS = 14, MOUTH_ROWS = 5;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

// What the face does in each mood. smile: how far the corners of the mouth lift (m). open: how far it opens (0 to 1).
// wide: half width of the mouth (m). teeth: 0 none, 1 the top row, 2 clenched. lid: how much of the eye the upper lid
// covers. squint: how far the lower lid comes up. brow: tilt of the upper lids (+ frowning, - worried). pupil: size.
const MOODS = {
  calm:   { smile: 0.053, open: 0.67, wide: 0.455, teeth: 2, lid: 0.21,  squint: 0.04, brow: 0.19,     pupil: 1 },
  happy:  { smile: 0.08,  open: 0.69, wide: 0.47,  teeth: 1, lid: 0.16, squint: 0.12, brow: 0,     pupil: 1 },
  flying: { smile: 0.075, open: 0.62, wide: 0.46, teeth: 1, lid: 0.22, squint: 0.16, brow: 0.5,   pupil: 0.95 },   // flat out: a big grin and a racer's frown
  launch: { smile: 0.05,  open: 0.5,  wide: 0.38, teeth: 2, lid: 0.3,  squint: 0.1,  brow: 0.9,   pupil: 0.9 },    // digging in
  brake:  { smile: -0.03, open: 0.42, wide: 0.4,  teeth: 2, lid: 0.12, squint: 0.2,  brow: -0.8,  pupil: 0.85 },   // a grimace
  ouch:   { smile: -0.02, open: 0.75, wide: 0.24, teeth: 0, lid: 0.9,  squint: 0.5,  brow: -0.6,  pupil: 0.8 },    // eyes screwed shut
  whoa:   { smile: 0.0,   open: 1.0,  wide: 0.2,  teeth: 0, lid: 0.04, squint: 0.0,  brow: -0.5,  pupil: 0.62 },   // in the air
  back:   { smile: 0.02,  open: 0.0,  wide: 0.3,  teeth: 0, lid: 0.26, squint: 0.0,  brow: -0.3,  pupil: 1 },
};
// The screen and nose each living rig has (`rig.face.shape`), as the surfaces its model was built on.
const SHAPES = { stock: stockFace, wrecker: wreckerFace };
const KEYS = ["smile", "open", "wide", "teeth", "lid", "squint", "brow", "pupil"];

export class Alive {
  // model: what buildRig returned. veh: the vehicle it follows. rig: its row in js/rigs.js.
  constructor(model, veh, rig) {
    this.model = model; this.veh = veh; this.f = rig.face; this.ok = false;
    this.shape = SHAPES[rig.face && rig.face.shape] || stockFace;
    // his own way with each mood (rig.face.moods), laid over the faces above
    this.moods = MOODS; if (rig.face && rig.face.moods) { this.moods = {}; for (const k in MOODS) this.moods[k] = { ...MOODS[k], ...rig.face.moods.all, ...rig.face.moods[k] }; }
    const find = n => model.root.getObjectByName(n);
    const eyeL = find("EyeL"), eyeR = find("EyeR");
    if (!this.f || !eyeL || !eyeR) return;          // an older copy of the model: leave it as it is
    this.ok = true;
    this.bucks = rig.wrecker ? [find("BuckL"), find("BuckR")].filter(Boolean) : null;
    for (const n of ["Lids", "Mouth"]) { const o = find(n); if (o) o.visible = false; }
    const f = this.f, [y0, z0] = f.p0, [y1, z1] = f.p1;
    this.len = Math.hypot(y1 - y0, z1 - z0); this.up = [(y1 - y0) / this.len, (z1 - z0) / this.len];
    this.eyes = [eyeL, eyeR].map(o => ({ o, base: o.position.clone(), pitch: Math.atan2(z1 - z0, y1 - y0), pupil: o.children[2], glint: o.children[3] }));
    let paint = null; model.root.traverse(o => { if (!paint && o.material && o.material.name === "Paint") paint = o.material; });
    this.mats = [new THREE.MeshStandardMaterial({ color: 0x230916, roughness: 0.7, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0xe4ebff, roughness: 0.51, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x43090f, roughness: 0.6, side: THREE.DoubleSide })];
    this.lidMat = paint ? paint.clone() : new THREE.MeshStandardMaterial({ color: rig.color }); this.lidMat.side = THREE.DoubleSide; this.lidMat.vertexColors = false; this.paint = paint;       // the body's paint carries baked shading in vertex colours; the lids have none
    // The screen's own frame: x across the car, y up the glass, -z out of it.
    this.scr = new THREE.Group(); this.scr.position.set(0, y0, z0); this.scr.rotation.x = Math.atan2(z1 - z0, y1 - y0);
    eyeL.parent.add(this.scr);
    const strip = (mat, n, parent, rows = 2) => {
      const g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n + 1) * rows * 3), 3));
      for (let i = 0; i < n; i++) for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j, b = a + rows;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      g.setIndex(idx);
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    this.lids = [-1, 1].map(sx => ({ sx, up: strip(this.lidMat, LID_STEPS, this.scr), lo: strip(this.lidMat, LID_STEPS, this.scr), edge: strip(this.mats[2], LID_STEPS, this.scr) }));
    this.mouth = { root: new THREE.Group() }; eyeL.parent.add(this.mouth.root);
    this.mouth.lip = strip(this.mats[2], N, this.mouth.root); this.mouth.in = strip(this.mats[0], N, this.mouth.root, MOUTH_ROWS);
    this.mouth.top = strip(this.mats[1], N, this.mouth.root); this.mouth.bot = strip(this.mats[1], N, this.mouth.root);
    // The folds blend into the paint at the outside and darken at the mouth.
    this.foldMat = this.lidMat.clone();
    this.foldMat.vertexColors = true;
    if (this.bucks) {
      this.mats[0].color.setHex(0x35150c);
      this.mats[1].color.setHex(0xdec594);
      this.mats[2].color.setHex(0x492111);
      // Feather the rolled edge over the underlying rust instead of covering the grain.
      this.foldMat.color.setHex(0x994c2a);
      this.foldMat.transparent = true;
      this.foldMat.depthWrite = false;
      this.foldMat.forceSinglePass = true;
    }
    for (const name of ["upper", "lower"]) {
      const fold = this.mouth[name] = strip(this.foldMat, N, this.mouth.root, this.bucks ? 4 : 2);
      const colors = [];
      for (let i = 0; i <= N; ++i) {
        if (this.bucks) colors.push(1, 1, 1, 0, 1, 0.95, 0.88, 0.28, 0.81, 0.68, 0.62, 0.84, 0.28, 0.16, 0.1, 1);
        else colors.push(1, 1, 1, 0.38, 0.24, 0.24);
      }
      fold.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, this.bucks ? 4 : 3));
    }
    // Shade the gumline and corners so the teeth sit inside the grin.
    this.mats[1].vertexColors = true;
    for (const strip of [this.mouth.top, this.mouth.bot]) {
      const rgb = [];
      for (let i = 0; i <= N; i++) {
        const k = 1 - 0.76 * (2 * i / N - 1) ** 4;
        const a = strip === this.mouth.top ? 0.47 : 0.94;
        const b = strip === this.mouth.top ? 1 : 0.58;
        rgb.push(a*k,a*k,a*k,b*k,b*k,b*k);
      }
      strip.geometry.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    }
    this.viewer = new THREE.Vector3();
    this.projected = new THREE.Vector3();
    this.greeting = { ...this.moods.calm };
    this.watchTime = 0;
    this.s = { ...this.moods.calm }; this.mood = "calm"; this.hold = 0;
    this.look = [0, 0]; this.glance = [0, 0]; this.glanceT = 2; this.blinkT = 2.5; this.blink = 0; this.shift = 0;
    this.v0 = veh.fwdSpeed || 0; this.acc = 0;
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
    if ((v.strap && v.strap.tension > 1500) || (v.winch && v.winch.tension > 1500)) return "launch";      // a line pulling hard: digging in
    if (f < -1) return "back";
    if (this.acc > 3.2 && sp < 30) return "launch";
    if (sp > 38) return "flying";
    if (sp > 9) return "happy";
    return "calm";
  }
  // Respond when the player orbits to the front or chooses the spotter
  // view. Work in body space so slopes and steering do not skew the gaze.
  _inView(camera) {
    if (!camera) return false;
    const body = this.scr.parent;
    body.worldToLocal(camera.getWorldPosition(this.viewer));
    const { x, z } = this.viewer;
    if (z > -1.7 || Math.abs(x) > -2.4 * z) return false;
    const p = this.projected.set(0, (this.f.eyeY || 1) - 0.05, -1).applyMatrix4(body.matrixWorld).project(camera);
    return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1;
  }
  _greet(dt, reduced) {
    this.watchTime += dt;
    const phase = this.watchTime % 5.7;
    const pulse = (at, width) => Math.exp(-(((phase - at) / width) ** 2));
    const grin = reduced ? 0.5 : pulse(0.69, 0.39) + 0.75 * pulse(3.26, 0.54);
    const jaw = reduced ? 0 : pulse(1.18, 0.18) + 0.63 * pulse(1.57, 0.15) + 0.78 * pulse(3.8, 0.29);
    const glance = reduced ? 0 : pulse(2.36, 0.24) - 0.62 * pulse(4.84, 0.36);
    const { x, y, z } = this.viewer;
    this.gazeX = clamp(0.205 * x / Math.hypot(x,z) + 0.104 * glance, -0.145, 0.145);
    this.gazeY = clamp(0.156 * (y - (this.f.eyeY || 1)) / -z + 0.012 * grin - 0.035 * glance, -0.036, 0.07);
    const g = this.greeting;
    g.smile = 0.046 + 0.039 * grin + 0.008 * jaw;
    g.open = 0.48 + 0.25 * grin + 0.45 * jaw;
    g.wide = 0.437 + 0.046 * grin - 0.047 * jaw;
    g.teeth = 2 - 0.98 * jaw;
    g.lid = 0.238 - 0.047 * grin + 0.07 * glance;
    g.brow = 0.15 - 0.19 * grin + 0.25 * jaw;
    g.squint = 0.032 + 0.121 * grin;
    if (this.f.greet) for (const k in this.f.greet) g[k] *= this.f.greet[k];      // his own size of grin
    if (!reduced && phase >= 1.98 && phase - dt < 1.98) this.blinkT = 0;
    return g;
  }
  update(dt, camera, reduced = false) {
    if (!this.ok) return;
    const { screenDepth, screenSlope } = this.shape;
    const v = this.veh, s = this.s;
    const mood = this.mood = this._read(dt);
    const watching = mood === "calm" && Math.abs(v.fwdSpeed || 0) < 0.65 && this._inView(camera);
    if (!watching) this.watchTime = 0;
    const to = watching ? this._greet(dt, reduced) : this.moods[mood];
    const rate = watching ? 12 : mood === "ouch" || mood === "whoa" ? 22 : 7;
    for (const k of KEYS) s[k] = ease(s[k], to[k], rate, dt);
    // --- where the eyes look: into the bend, a little further up the road with speed, and about when idle
    const sp = Math.abs(v.fwdSpeed || 0), steer = clamp((v.steer || 0) / 0.5, -1, 1);
    if (!watching) this.glanceT -= dt;
    if (this.glanceT <= 0) { const idle = sp < 2; this.glance = idle && Math.random() < 0.75 ? [(Math.random() * 2 - 1) * 0.11, (Math.random() * 2 - 1) * 0.045] : [0, 0]; this.glanceT = idle ? 0.9 + Math.random() * 2.2 : 1.5 + Math.random() * 3; if (idle && Math.random() < 0.3) this.blinkT = 0; }
    const g = sp < 2 ? this.glance : [0, 0], back = (v.fwdSpeed || 0) < -1;
    const lx = watching ? this.gazeX : clamp(steer * 0.13 + g[0], -0.15, 0.15), ly = watching ? this.gazeY : clamp((back ? 0.07 : 0.012 + 0.03 * clamp(sp / 40, 0, 1)) + g[1] - (mood === "brake" ? 0.03 : 0), -0.06, 0.08);
    this.look[0] = ease(this.look[0], lx, 11, dt); this.look[1] = ease(this.look[1], ly, 11, dt);
    for (const e of this.eyes) {
      e.o.position.set(e.base.x + this.look[0], e.base.y + this.look[1] * this.up[0], e.base.z + this.look[1] * this.up[1]);
      e.o.rotation.set(e.pitch, 0, 0);
      e.o.translateZ(screenDepth(e.o.position.x) - screenDepth(e.base.x));
      e.o.rotateY(-Math.atan(screenSlope(e.o.position.x)));
      if (e.pupil) e.pupil.scale.set(s.pupil, (this.bucks ? 1.075 : 1.23) * s.pupil, 1);
    }
    // --- blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.16; this.blinkT = 2.2 + Math.random() * 3.8; }
    let shut = 0; if (this.blink > 0) { this.blink -= dt; const k = 1 - Math.abs(this.blink / 0.16 * 2 - 1); shut = clamp(k * 1.6, 0, 1); }
    this._lids(Math.max(s.lid, shut), Math.max(s.squint, shut * 0.15), s.brow);
    // --- the mouth leans into the bend
    this.shift = ease(this.shift, watching ? this.gazeX * 0.14 : steer * 0.05, 6, dt);
    this._mouth(s, this.shift, (watching ? this.gazeX * 0.14 : steer * 0.02) + 0.01 * s.smile / 0.08);
    if (this.paint) this.foldMat.color.copy(this.paint.color);
    if (this.paint && this.lidMat.color.getHex() !== this.paint.color.getHex()) this.lidMat.color.copy(this.paint.color);     // a repaint in the garage
  }
  // Half width of the screen at height y (0 at its foot, len at the roof).
  _half(y) { return mix(this.f.xb, this.f.xt, clamp(y / this.len, 0, 1)); }
  _lids(lid, squint, brow) {
    const L = this.len, n = LID_STEPS, { screenDepth } = this.shape;
    for (const d of this.lids) {
      const up = d.up.geometry.attributes.position, lo = d.lo.geometry.attributes.position, ed = d.edge.geometry.attributes.position;
      for (let i = 0; i <= n; i++) {
        const u = i / n, arch = 1 - (u * 2 - 1) ** 2;                       // u: 0 at the bridge, 1 at the pillar
        // the upper lid's edge: lower in the middle of the eye when frowning leans it in, arched over the eye
        let yl = L * (1 - lid) + arch * 0.071 * (1 - lid) + brow * (u - 0.45) * 0.18 * (1 - lid);
        if (this.bucks) yl += (1 - lid) * (-d.sx * (u * 0.185 + 0.075 * arch) - 0.09 * arch - 0.093);
        let ys = L * squint * 0.55 + arch * 0.035 * squint;
        yl = clamp(yl, 0, L); ys = clamp(ys, 0, yl);
        const xt = d.sx * mix(0, this._half(L), u), xl = d.sx * mix(0, this._half(yl), u), xs = d.sx * mix(0, this._half(ys), u), xb = d.sx * mix(0, this._half(0), u);
        up.setXYZ(i * 2, xt, L + 0.004, screenDepth(xt) - 0.022); up.setXYZ(i * 2 + 1, xl, yl, screenDepth(xl) - 0.022);
        ed.setXYZ(i * 2, xl, yl + 0.004, screenDepth(xl) - 0.023); ed.setXYZ(i * 2 + 1, xl, yl - 0.011, screenDepth(xl) - 0.023);
        lo.setXYZ(i * 2, xs, ys, screenDepth(xs) - 0.022); lo.setXYZ(i * 2 + 1, xb, -0.06, screenDepth(xb) - 0.009);
      }
      for (const a of [up, lo, ed]) a.needsUpdate = true;
      d.up.geometry.computeVertexNormals(); d.lo.geometry.computeVertexNormals();
    }
  }
  // The nose panel's surface: how far forward it is at (x, y). The same rule as tools/rig-hero/rigs/cherry-bomb.mjs.
  _nz(x, y) { return this.shape.noseZ(this.f.mouth.nose.z, x, y); }
  _mouth(s, shift, tilt) {
    if (this.bucks) tilt += 0.006;
    const m = this.f.mouth, P = k => this.mouth[k].geometry.attributes.position;
    // The two incisors follow the upper lip, including its slant during a sideways grin.
    if (this.bucks) for (let i = 0; i < this.bucks.length; i++) {
      const tooth = this.bucks[i];
      const { x: offset } = wreckerFace.incisors[i], x = shift + offset;
      const y = wreckerFace.lipY(m.y, offset / s.wide, s.smile, s.open, tilt);
      tooth.position.set(x, y, this._nz(x, y) - 0.035);
      tooth.rotation.z = tilt / s.wide * 0.6;
      tooth.scale.y = 1 - 0.20 * Math.max(0, s.teeth - 1);
    }
    const lip = P("lip"), inn = P("in"), top = P("top"), bot = P("bot"), teeth = clamp(s.teeth, 0, 2);
    for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, x = shift + u * s.wide, round = Math.sqrt(Math.max(0, 1 - u * u));
      const line = m.y + s.smile * (u * u * 1.5 - 0.5) + tilt * u;                 // the line of the closed mouth
      const gap = s.open * (1 - u ** 4);
      const yu = this.bucks ? wreckerFace.lipY(m.y, u, s.smile, s.open, tilt) : line + 0.012 * round + gap * 0.035;
      const yl = this.bucks ? wreckerFace.chinY(yu, u, s.open) : line - 0.012 * round - gap * 0.15;
      const put = (a, k, y, off) => a.setXYZ(k, x, y, this._nz(x, y) - off);
      const fold = 0.064 * round, ridge = 0.023 * round + 0.005;
      if (this.bucks) {
        // Roll the lip over the roots and taper both folds into the cheek.
        for (const side of [1, -1]) {
          const pos = side > 0 ? P("upper") : P("lower"), y = side > 0 ? yu : yl;
          const w = side * round * (side > 0 ? 0.066 : 0.048);
          const depth = (side > 0 ? 0.054 : 0.028) * round + 0.003;
          put(pos, i * 4, y + w, 0.0003);
          put(pos, i * 4 + 1, y + w * 0.49, depth * 0.65);
          put(pos, i * 4 + 2, y + w * 0.11, depth);
          put(pos, i * 4 + 3, y - w * 0.07, depth * 0.86);
        }
      } else {
        put(P("upper"), i * 2, yu + fold, 0.0005);
        put(P("upper"), i * 2 + 1, yu + 0.004 * round, ridge);
        put(P("lower"), i * 2, yl - fold * 0.87, 0.0005);
        put(P("lower"), i * 2 + 1, yl - 0.004 * round, ridge);
      }
      put(lip, i * 2, yu + 0.005 * round, 0.005); put(lip, i * 2 + 1, yl - 0.005 * round, 0.005);
      // Subdivide the opening along the curve of the chin. One flat
      // chord would cut through the paint or cover the teeth at full gape.
      for (let j = 0; j < MOUTH_ROWS; j++)
        put(inn, i * MOUTH_ROWS + j, mix(yu, yl, j / (MOUTH_ROWS - 1)), 0.008);
      // teeth: the top row hangs from the upper lip; clenched, the bottom row comes up to meet it
      const h = yu - yl, taper = Math.sqrt(clamp((0.912 - Math.abs(u)) / 0.21, 0, 1));
      const th = Math.min(h * (0.43 + 0.15 * clamp(teeth - 1, 0, 1)), 0.084) * clamp(teeth, 0, 1) * taper;
      const bh = Math.min(h * 0.34, 0.076) * clamp(teeth - 1, 0, 1) * taper;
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
