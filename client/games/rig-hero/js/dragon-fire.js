// The fire a dragon breathes, and the rest of what there is to see and hear of one besides its body: the beat of its wings and the dust under them.
//  - The flames are one mesh of soft puffs that always face the camera, worked by the graphics card from eight numbers each. A puff starts white hot, goes through yellow and orange to a dull red and
//    ends as smoke; it stops at the ground and rolls along it. Where the jet plays, the ground and whoever was hit go on burning for a few seconds.
//  - No lamp is lit for it: a light that comes and goes would have every material in the scene made over again.
import * as THREE from "../vendor/three.module.min.js";
import { whoosh } from "./beast-sound.js";
const R = Math.random, { min, max, hypot } = Math, CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const VERT = `attribute vec4 aP; attribute vec4 aQ; varying vec2 vU; varying vec4 vQ; void main() { vU = position.xy; vQ = aQ; vec4 m = viewMatrix * vec4(aP.xyz, 1.0); float a = aQ.y * 6.283 + aQ.x * (aQ.y - 0.5) * 2.4, c = cos(a), s = sin(a); m.xy += mat2(c, s, -s, c) * position.xy * aP.w; gl_Position = projectionMatrix * m; }`;
const FRAG = `precision highp float; varying vec2 vU; varying vec4 vQ;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { float t = vQ.x, r = length(vU); if (r > 1.0) discard; vec2 q = vU * 2.1 + vQ.y * 37.0 + vec2(0.0, -t * 2.2); float w = n(q) * 0.62 + n(q * 2.3 + 7.0) * 0.38, d = smoothstep(1.0, 0.15, r + (w - 0.5) * 1.15); if (d < 0.01) discard;
  float heat = clamp(vQ.z * (1.25 - t * 1.35) * (0.55 + 0.7 * d) + (w - 0.5) * 0.5, 0.0, 1.2); vec3 c = mix(vec3(0.34, 0.03, 0.006), vec3(1.0, 0.27, 0.03), smoothstep(0.08, 0.45, heat)); c = mix(c, vec3(1.0, 0.72, 0.2), smoothstep(0.4, 0.78, heat)); c = mix(c, vec3(1.0, 0.96, 0.8), smoothstep(0.78, 1.1, heat));
  float smoke = smoothstep(0.2, 0.02, heat), fade = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.62, t); c = mix(c, vec3(0.055, 0.05, 0.048), smoke); float a = d * fade * mix(0.8, 0.3, smoke); gl_FragColor = vec4(c * a * mix(1.25, 1.0, smoke), a * mix(0.55, 1.0, smoke)); }`;

class Flames {
  constructor(scene, n) {
    this.n = n; this.i = 0; this.L = Array.from({ length: n }, () => ({ t: 1, T: 1, p: [0, 0, 0], v: [0, 0, 0], a: 0, b: 1, s: 0, heat: 1, low: -1e9 })); const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.P = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.Q = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.P.setUsage(THREE.DynamicDrawUsage); this.Q.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", this.P); g.setAttribute("aQ", this.Q); g.instanceCount = 0;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m); this.scene = scene;
  }
  // from, which way and how fast, how long it lasts, how big it starts and ends, how hot
  puff(p, v, T, a, b, heat = 1, up = 1.5) { const o = this.L[this.i = (this.i + 1) % this.n]; o.t = 0; o.T = T; for (let i = 0; i < 3; i++) { o.p[i] = p[i]; o.v[i] = v[i]; } o.a = a; o.b = b; o.s = R(); o.heat = heat; o.up = up; o.low = -1e9; o.k = (R() * 4) | 0; }
  step(dt, ground) {
    let n = 0; const P = this.P.array, Q = this.Q.array; for (const o of this.L) {
      if (o.t >= 1) continue; o.t += dt / o.T; if (o.t >= 1) continue; const d = Math.exp(-1.5 * dt); o.v[0] *= d; o.v[1] = o.v[1] * d + o.up * dt * 2; o.v[2] *= d; for (let i = 0; i < 3; i++) o.p[i] += o.v[i] * dt; const s = o.a + (o.b - o.a) * Math.pow(o.t, 0.7); if (((o.k = (o.k + 1) & 3) === 0) && ground) o.low = ground(o.p[0], o.p[2], o.p[1]); const low = o.low + s * 0.42; if (o.p[1] < low) { o.p[1] = low; if (o.v[1] < 0) { const k = -o.v[1] * 0.45, l = hypot(o.v[0], o.v[2]) || 1; o.v[0] = o.v[0] * 0.55 + o.v[0] / l * k * 0.4 + (R() - 0.5) * k; o.v[2] = o.v[2] * 0.55 + o.v[2] / l * k * 0.4 + (R() - 0.5) * k; o.v[1] = 0.3; } }
      const j = n++ * 4; P[j] = o.p[0]; P[j + 1] = o.p[1]; P[j + 2] = o.p[2]; P[j + 3] = s; Q[j] = o.t; Q[j + 1] = o.s; Q[j + 2] = o.heat; } this.g.instanceCount = n; this.m.visible = n > 0; if (n) { for (const A of [this.P, this.Q]) A.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}

// A furnace with its door open: a rush of low noise that flutters, and a deep note under it
export function blaze(s, T, far = 0) {
  const c = s && s.ctx; if (!c || !s.buf || !s.master || s.on === false) return; const t = c.currentTime, v = 0.42 / (1 + far * 0.03); if (v < 0.01) return; const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(v, t + 0.16); out.gain.setValueAtTime(v, t + T * 0.8); out.gain.exponentialRampToValueAtTime(0.0005, t + T + 0.5); out.connect(s.master);
  const flut = c.createOscillator(), depth = c.createGain(), am = c.createGain(); flut.frequency.setValueAtTime(11, t); flut.frequency.linearRampToValueAtTime(17, t + T); depth.gain.value = 0.28; am.gain.value = 0.72; flut.connect(depth); depth.connect(am.gain); am.connect(out); flut.start(t); flut.stop(t + T + 0.6);
  for (const [type, f0, f1, q, a] of [["lowpass", 240, 620, 0.7, 1], ["bandpass", 900, 1500, 0.6, 0.45], ["highpass", 3800, 3000, 0.5, 0.06]]) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f1, t + 0.3); f.frequency.linearRampToValueAtTime(f0, t + T + 0.4); g.gain.value = a; n.connect(f); f.connect(g); g.connect(am); n.start(t, R()); n.stop(t + T + 0.6); }
  const o = c.createOscillator(), og = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(58, t); o.frequency.linearRampToValueAtTime(44, t + T); og.gain.value = 0.5; o.connect(og); og.connect(out); o.start(t); o.stop(t + T + 0.6);
}
// One beat of the wings: canvas filling. k: how hard
export function beat(s, k, far = 0) {
  const c = s && s.ctx; if (!c || !s.buf || !s.master || s.on === false) return; const t = c.currentTime, v = 0.3 * k / (1 + far * 0.045); if (v < 0.008) return; const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = s.buf; n.loop = true; f.type = "lowpass"; f.Q.value = 1.4; f.frequency.setValueAtTime(110, t); f.frequency.linearRampToValueAtTime(430, t + 0.2); f.frequency.linearRampToValueAtTime(90, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.17); g.gain.linearRampToValueAtTime(0.0001, t + 0.52); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, R()); n.stop(t + 0.55);
  const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(64, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.3); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(v * 0.7, t + 0.12); og.gain.linearRampToValueAtTime(0.0001, t + 0.34); o.connect(og); og.connect(s.master); o.start(t); o.stop(t + 0.36);
}

// js/beast-ui.js makes one of these as soon as there is a dragon about.
export class Drake {
  constructor(game) { const low = game.settings.quality === "low"; this.g = game; this.k = low ? 0.45 : 1; this.fl = new Flames(game.scene, low ? 110 : 280); this.beds = []; this.lit = new Map(); this.drip = 0; }
  // Somebody caught fire
  light(o) { this.lit.set(o, 2.6); }
  go(v, far) { const M = v.tool.act; if (M) setTimeout(() => { if (!this.g.gone && !this.g.paused) blaze(this.g.sound, M.T * (M.hit[1] - M.hit[0]), far); }, M.T * M.hit[0] * 900); }
  _ground(x, z, y) { const g = this.g, w = g.world; let h = w.height(x, z); const L = g.veh.tracks && g.veh.tracks.climb; if (L && L.list && L.list.length) h = max(h, L.roof(x, z, y + 1)); return h; }
  frame(v, dt) {
    const g = this.g, T = v.tool, F = v.tracks.flap, M = T.act, far = hypot(v.p[0] - g.veh.p[0], v.p[1] - g.veh.p[1], v.p[2] - g.veh.p[2]); v.tracks.limited = !!(g.derby || g.brawl && g.brawl.on);
    // ---- the wings: heard, and low down seen in the dust
    if (F && F.n !== v.beats) { const first = v.beats === undefined; v.beats = F.n; if (!first && far < 130) { beat(g.sound, 0.35 + 0.65 * F.hard, far); const C = v.tracks.clear; if (C < 11 && g.parts && far < 90) this._dust(v, 1 - C / 11); } }
    if (v.tracks.came) { const k = v.tracks.came; v.tracks.came = 0; g.sound.thump(8 * k / (1 + far / 20)); g.hunt._ring([v.p[0], v.p[1] - v.cgH, v.p[2]], v.tracks.feet[0].surf, 1 + 0.6 * k); if (!CALM) g.hunt.jolt = max(g.hunt.jolt || 0, k / (1 + far / 20)); } if (v.tracks.leapt) { v.tracks.leapt = 0; beat(g.sound, 1.2, far); this._dust(v, 1); }
    // ---- the fire
    if (M && M.id === "fire" && T.jetD && T.off) {
      const u = T.t / M.T; if (u > M.hit[0] && u < M.hit[1]) {
        const D = T.jetD, P = T.muzzle && T.muzzle() || T.jetP; let n = 130 * this.k * dt + (v.spray || 0); v.spray = n % 1;
        for (n = Math.floor(n); n > 0; n--) { const s = 27 + R() * 11, e = 2.6, k = R() * dt * s, big = R(); this.fl.puff([0, 1, 2].map(i => P[i] + D[i] * (k + 0.4)), D.map((d, i) => d * s + (R() - 0.5) * e * 2 + v.v[i] * 0.8), 0.75 + R() * 0.55, 0.45, 2.6 + big * 2.4, 1 + 0.15 * R()); }
        if ((v.sear = (v.sear || 0) - dt) < 0) { v.sear = 0.11; const h = g.guns().trace(v, P, D, M.r + 6); if (h && !h.water && h.p) { const q = [h.p[0] + (R() - 0.5) * 3, h.p[1], h.p[2] + (R() - 0.5) * 3]; this.beds.push({ p: q, t: 2 + R() * 1.6, n: 0 }); if (this.beds.length > 16) this.beds.shift(); } }
        if (g.parts && R() < dt * 26 * this.k) g.parts.emit(P[0] + D[0] * 6, P[1] + D[1] * 6, P[2] + D[2] * 6, D[0] * 16 + (R() - 0.5) * 9, D[1] * 16 + 2 + R() * 5, D[2] * 16 + (R() - 0.5) * 9, 1, 0.62, 0.2, 0.95, 0.07, 1 + R(), 2.5, 0.6);
      }
    }
    // (a wisp from the nostrils now and then, when it is doing nothing much)
    else if (far < 40 && g.parts && T.muzzle && !T.out && (v.wisp = (v.wisp ?? 4) - dt) < 0) { v.wisp = v.wisp < -0.5 ? 5 + R() * 7 : v.wisp; if (R() < dt * 22) { const P = T.muzzle(); g.parts.emit(P[0], P[1] + 0.4, P[2], (R() - 0.5) * 0.5, 0.9, (R() - 0.5) * 0.5, 0.4, 0.38, 0.37, 0.3, 0.16, 1.6, -0.6, 1.4); } }
  }
  _dust(v, k) { const g = this.g, w = g.world, n = Math.round(22 * k * this.k), f = v.tracks.feet[0], c = g.view.pal.cls[w.surface(v.p[0], v.p[2])] || [0.4, 0.35, 0.3], q = i => Math.pow(c[i], 0.45), y = v.p[1] - v.cgH - v.tracks.clear; for (let i = 0; i < n; i++) { const a = R() * 6.283, r = 3 + R() * 4, s = 6 + R() * 7; g.parts.emit(v.p[0] + Math.cos(a) * r, y + 0.2, v.p[2] + Math.sin(a) * r, Math.cos(a) * s, 0.5 + R(), Math.sin(a) * s, q(0), q(1), q(2), 0.2 * k, 0.5 + R() * 0.7, 0.9 + R() * 0.6, -0.1, 2); } }
  // Once a frame, whoever is about: what goes on burning, and the flames themselves
  after(dt) {
    if (!dt) return; for (const b of this.beds) { b.t -= dt; b.n += dt * 9 * this.k; for (; b.n > 1; b.n--) this.fl.puff([b.p[0] + (R() - 0.5) * 1.8, b.p[1] + 0.2, b.p[2] + (R() - 0.5) * 1.8], [(R() - 0.5), 1.2 + R() * 1.6, (R() - 0.5)], 0.5 + R() * 0.5, 0.5, 1.3 + R() * 0.7, 0.8 * min(1, b.t + 0.3), 2); } this.beds = this.beds.filter(b => b.t > 0);
    for (const [o, t] of this.lit) { if (t <= 0 || o.p[1] < -900) { this.lit.delete(o); continue; } this.lit.set(o, t - dt); if (R() < dt * 26 * this.k) { const m = o.m, x = (R() - 0.5) * o.rig.w * 0.8, z = (R() - 0.5) * o.L * 0.7, y = o.rig.roof * (0.3 + R() * 0.5) - o.cgH; this.fl.puff([0, 1, 2].map(i => o.p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z), [o.v[0] * 0.7, o.v[1] * 0.7 + 1.5, o.v[2] * 0.7], 0.45 + R() * 0.4, 0.4, 1.1 + R() * 0.6, 0.85 * min(1, t), 2); } }
    this.fl.step(min(dt, 0.05), (x, z, y) => this._ground(x, z, y));
  }
  dispose() { this.fl.dispose(); }
}
