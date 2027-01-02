// The light, the sparks and the noise of the Coppersmith's weapons, for everybody's Coppersmith: the driver's, the computer's and a friend's. It only watches. What each of them is doing is
// read off its tool (js/coppersmith-combat.js), which is the same for one that is fought here and one that is told of over the line; `on` is given what happened to somebody as well.
//   trails    the surface the edge itself went over in the last moments: from the same two points the blow is swept with
//   crescents, rings   what the energy sword sends off: drawn where the physics has them
//   lines     of the hooks, from forearm to claw
//   sparks    through the game's own particles (`g.parts`), fewer on the lower settings; one light for all of it, and none on Low
import * as THREE from "../vendor/three.module.min.js";
import { SHAPE, LOOK, MOVES, ARM } from "./coppersmith-weapons.js";
import { CLIPS } from "./coppersmith-moves.js";
import { fireMat, crescent } from "./coppersmith-weapon-models.js";
import { boxed } from "./coppersmith-combat.js";
import { Foundry, VOICES } from "./coppersmith-weapon-audio.js";

const R = Math.random, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const KIND = { punch: "fists", axe: "axe", blade: "blades", broad: "broad", energy: "energy", bash: "shield", hook: "hooks", wave: "energy", quake: "energy" }, HANDS = { jab: [1], hookL: [1], slashL: [1], crossed: [0, 1], spin: [0, 1] };
// How a trail looks: how long it stays, s; how bright; how much of the blade's length it covers, from the root
const TRAIL = { fists: [0.12, 0.3, 0.2], axe: [0.28, 0.8, 0.35], blades: [0.18, 0.7, 0.12], broad: [0.26, 0.38, 0.45], energy: [0.3, 0.85, 0.1], shield: [0.14, 0.25, 0] };

// A strip that remembers where an edge has been. N places, two points each; between two of them it is rounded off, so a fast blow still leaves a curve.
const N = 48, trailMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { hot: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, power: { value: 1 } },
  vertexShader: "attribute vec2 st; varying vec2 v; void main() { v = st; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform vec3 hot, glow; uniform float power; varying vec2 v; void main() { float a = v.x, keen = smoothstep(0.55, 1.0, v.y), k = a * a * (0.18 + 0.82 * keen) * power * smoothstep(1.02, 0.97, v.y); gl_FragColor = vec4(mix(glow, hot, keen * a) * k * 1.7, k * 0.28);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
class Trail {
  constructor(scene, mat) { this.p = new Float32Array(N * 6); this.s = new Float32Array(N * 4); this.at = new Float32Array(N * 7); this.n = 0; this.live = false; const g = this.g = new THREE.BufferGeometry(); this.ap = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.as = new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute("position", this.ap); g.setAttribute("st", this.as); const I = new Uint16Array((N - 1) * 6); for (let i = 0; i < N - 1; i++) I.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6); g.setIndex(new THREE.BufferAttribute(I, 1)); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh); }
  _put(e, t) { const A = this.at; if (this.n === N) { A.copyWithin(0, 7); this.n--; } const i = this.n++ * 7; for (let c = 0; c < 6; c++) A[i + c] = e[c]; A[i + 6] = t; }
  // a, b: the two ends of the edge now, in the world; t: now
  add(a, b, t) { const e = E6, A = this.at, n = this.n; for (let c = 0; c < 3; c++) { e[c] = a[c]; e[c + 3] = b[c]; } if (n > 1 && t - A[(n - 1) * 7 + 6] < 0.08) { const i = (n - 1) * 7, j = Math.max(0, n - 3) * 7, t0 = A[i + 6]; for (const u of [0.34, 0.67]) { for (let c = 0; c < 6; c++) { const p1 = A[i + c], p0 = A[j + c], v0 = (p1 - p0) * (n > 3 ? 1 : 0.5), v1 = e[c] - p1, d = e[c] - p1; M6[c] = p1 + d * u + u * (1 - u) * ((1 - u) * clamp(v0 - d, -0.5, 0.5) - u * clamp(v1 - d, -0.5, 0.5)); } this._put(M6, t0 + (t - t0) * u); } } this._put(e, t); }
  draw(t, stay) { const A = this.at; let k = 0; while (k < this.n && t - A[k * 7 + 6] > stay) k++; if (k) { A.copyWithin(0, k * 7, this.n * 7); this.n -= k; } this.mesh.visible = this.n > 1; if (this.n < 2) return; for (let i = 0; i < this.n; i++) { for (let c = 0; c < 6; c++) this.p[i * 6 + c] = A[i * 7 + c]; const a = clamp(1 - (t - A[i * 7 + 6]) / stay); this.s[i * 4] = this.s[i * 4 + 2] = a; this.s[i * 4 + 1] = 0; this.s[i * 4 + 3] = 1; } this.g.setDrawRange(0, (this.n - 1) * 6); this.ap.needsUpdate = this.as.needsUpdate = true; }
  dispose(scene) { scene.remove(this.mesh); this.g.dispose(); this.mesh.material.dispose(); }
}
const E6 = new Float32Array(6), M6 = new Float32Array(6), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), A3 = [0, 0, 0];

const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { k: { value: 1 }, time: { value: 0 }, hot: { value: new THREE.Color(LOOK.energy.hot) }, glow: { value: new THREE.Color(LOOK.energy.glow) } },
  vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform float k, time; uniform vec3 hot, glow; varying vec2 v; void main() { float w = 0.5 + 0.5 * sin(v.x * 150.0 + sin(v.x * 37.0) * 3.0 - time * 9.0), a = pow(1.0 - v.y, 2.2) * (0.5 + 0.5 * w) * k; gl_FragColor = vec4(mix(glow, hot, pow(1.0 - v.y, 5.0)) * a * 2.2, a * 0.35);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
const flashTexture = () => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,214,150,.75)"); g.addColorStop(0.6, "rgba(255,120,30,.2)"); g.addColorStop(1, "rgba(255,80,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };

export class Armory {
  constructor(g) {
    this.g = g; this.q = g.settings.quality === "low" ? 0.4 : g.settings.quality === "high" ? 1.3 : 1; this.seen = new Map(); this.t = 0; this.root = new THREE.Group(); this.root.name = "arsenal"; g.scene.add(this.root); this.waves = []; this.rings = []; this.lines = []; this.flashes = []; this.glare = 0;
    this.snd = new Foundry(() => { const s = g.sound, c = s && s.ctx; return !c || !s.master || g.paused || s.on === false ? null : [c, s.master]; });
    this.lit = 0;      // what of the cannon's light is ours now
  }
  // The glow of a blade on the ground is the cannon's own light, lent: one more in the scene would have every material in it built again, and cost every one of them a little.
  get light() { return this.g.cannon ? this.g.cannon.light : null; }
  _near(v) { const q = this.g.camera.position, p = v.p; return 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 32); }
  _shake(v, k, o) { const g = this.g, me = v === g.veh || o === g.veh, q = k * (me ? 1 : this._near(v) * 0.5); if (me) { g.feel.tap(Math.min(1, q), true); if (g.input.pads) g.input.pads.pulse(Math.min(1, q), 120 + 160 * q); } if (!CALM && g.hunt) g.hunt.jolt = Math.max(g.hunt.jolt || 0, Math.min(1.15, q)); }
  _sparks(p, n, d, sp = 5, hot = true) { const P = this.g.parts; if (!P) return; for (let i = 0; i < n * this.q; i++) { const a = R() * 6.283, s = sp * (0.3 + R() * 0.9), w = R(); P.emit(p[0], p[1], p[2], (d ? d[0] * sp * 0.9 : 0) + Math.cos(a) * s * 0.7, (d ? Math.max(0, d[1]) * sp * 0.5 : 0) + R() * sp * 0.75, (d ? d[2] * sp * 0.9 : 0) + Math.sin(a) * s * 0.7, 1, hot ? 0.5 + w * 0.4 : 0.8, hot ? 0.12 + w * 0.3 : 0.6, 1, 0.035 + R() * 0.05, 0.25 + R() * 0.5, 9.8, 0.15); } }
  _dust(p, n, r) { const g = this.g, P = g.parts, S = g.world.surface ? g.world.surface(p[0], p[2]) : 0, c = g.view && g.view.pal && g.view.pal.cls[S] || [0.4, 0.35, 0.3], q = i => Math.pow(c[i], 0.45); if (!P) return; for (let i = 0; i < n * this.q; i++) { const a = R() * 6.283, s = (1.5 + R() * 3.5) * r; P.emit(p[0] + Math.cos(a) * r * 0.5, p[1] + 0.15, p[2] + Math.sin(a) * r * 0.5, Math.cos(a) * s, 0.6 + R() * 1.6 * r, Math.sin(a) * s, q(0), q(1), q(2), 0.3, 0.4 + R() * 0.7 * r, 0.8 + R() * 0.8, -0.05, 1.3); } for (let i = 0; i < n * 0.7 * this.q; i++) { const a = R() * 6.283, s = (1 + R() * 4) * r; P.emit(p[0], p[1] + 0.1, p[2], Math.cos(a) * s, 2 + R() * 4.5 * r, Math.sin(a) * s, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1, 0.05 + R() * 0.12, 0.7 + R() * 0.7, 9.8, 0); } }
  // A flash where steel meets steel: small, and gone in a tenth of a second
  _flash(p, size) { let f = this.flashes.find(q => q.k <= 0); if (!f) { if (this.flashes.length > 5) return; this.tex = this.tex || flashTexture(); f = { s: new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), k: 0 }; f.s.renderOrder = 9; this.root.add(f.s); this.flashes.push(f); } f.k = 1; f.size = size; f.s.position.set(p[0], p[1], p[2]); this.glare = Math.max(this.glare, size); this.glareAt = p; }

  // ---------------------------------------------------------------- what happened (from js/digger-ui.js)
  on(v, E) {
    const g = this.g, T = v.tool, s = this.snd, near = this._near(v), me = v === g.veh;
    switch (E.e) {
      case "punch": case "cut": if (E.move === "yank") { this._shake(v, 0.6, E.veh); s.hit("hooks", near, 1); this._sparks(E.p, 14, E.dir, 5); break; } this._struck(v, E.kind, E.p, E.dir, E.hard, E.veh); if (me && g.sight && g.sight.hit) g.sight.hit(E.hard > 1 ? 2 : 1, E.veh); break;
      case "through": if (g.ruin && !T.far) { const k = { punch: 45, axe: 90, blade: 40, broad: 115, energy: 85, bash: 70 }[E.kind] || 40, d = [E.p[0] - v.p[0], 0, E.p[2] - v.p[2]], l = Math.hypot(d[0], d[2]) || 1; g.ruin.blow([(E.p[0] + E.root[0]) / 2, E.p[1], (E.p[2] + E.root[2]) / 2], k * E.power, E.kind === "broad" ? 2.6 : 1.9, [d[0] / l, 0, d[2] / l], v); } break;
      case "ground": this._dust(E.p, 22, 0.6 + E.r * 0.5); this._sparks(E.p, 24, null, 5); s.ground(near, 0.6 + E.r * 0.4); this._shake(v, 0.55 + 0.3 * E.r); this._flash([E.p[0], E.p[1] + 0.3, E.p[2]], 1.6 + E.r); if (g.ruin && !T.far) g.ruin.blow([E.p[0], E.p[1] + 0.6, E.p[2]], 70, 2.4, null, v); break;
      case "wave": s.wave(near); this._shake(v, 0.7); this._sparks(E.p, 26, null, 7); break;
      case "quake": s.quake(near); this._shake(v, 1.1); this._dust(E.p, 60, 1.8); this._sparks(E.p, 60, null, 10); this._flash([E.p[0], E.p[1] + 0.6, E.p[2]], 5); if (g.ruin && !T.far) g.ruin.blow([E.p[0], E.p[1] + 1, E.p[2]], 130, 5.5, null, v); break;
      case "fade": this._sparks(E.p, E.why === "out" ? 10 : 26, null, 6); if (E.why !== "out") { s.hit("energy", near * 0.6, 0.8); this._flash(E.p, 2.2); if (g.ruin && !T.far) g.ruin.blow(E.p, 80, 2.6, null, v); } break;
      case "block": { const p = v.toWorld(...E.at, [0, 0, 0]); s.block(near, E.field, E.k); this._sparks(p, 6 + 10 * E.k, null, 4, !E.field); this._shake(v, 0.25 + 0.3 * E.k); break; }
      case "burst": { const p = v.toWorld(...E.at, [0, 0, 0]); s.burst(near); this._sparks(p, 46, null, 8); this._flash(p, 3.2); this._shake(v, 0.8); if (me) this._say("Shield down. It comes back in a few seconds."); break; }
      case "again": s.again(near); break; case "full": s.full(near); if (me) { g.feel.tap(0.5, true); if (g.input.pads) g.input.pads.pulse(0.5, 90); } break; case "no": if (me) s.no(); break;
      case "caught": s.hit("hooks", near, 1.1); if (me && g.sight && g.sight.hit) g.sight.hit(1, E.veh); break;
    }
  }
  _say(t) { const g = this.g; if (this.t - (this.saidAt || -99) < 9) return; this.saidAt = this.t; g.hud.say(t, 2.5); }
  _struck(v, kind, p, dir, hard, o) { const id = KIND[kind] || "fists", near = this._near(v), hot = id !== "broad" && id !== "fists" && id !== "shield", n = { fists: 14, axe: 34, blades: 20, broad: 30, energy: 34, hooks: 10, shield: 18 }[id]; this._sparks(p, n * (0.6 + 0.5 * hard), dir, id === "blades" || id === "fists" ? 5 : 7.5, hot); this._flash(p, { fists: 1.2, axe: 2.2, blades: 1.4, broad: 1.9, energy: 2.4, hooks: 1, shield: 1.6 }[id] * (0.7 + 0.35 * hard)); this.snd.hit(id, near, hard); this._shake(v, { fists: 0.5, axe: 0.8, blades: 0.42, broad: 0.95, energy: 0.72, hooks: 0.3, shield: 0.75 }[id] * (0.6 + 0.4 * hard), o); if (hard > 0.9 && p[1] - this.g.world.height(p[0], p[2]) < 1.5) this._dust([p[0], this.g.world.height(p[0], p[2]), p[2]], 5, 0.6); }

  // ---------------------------------------------------------------- once a drawn frame
  tick(dt) {
    const g = this.g; this.t += dt; let nw = 0, nr = 0, nl = 0, best = 0, bestAt = null;  for (const S of this.seen.values()) S.on = false;
    for (const v of g._rigs()) { const T = v.tool; if (!T || !T.arsenal) continue; let S = this.seen.get(v); if (!S) this.seen.set(v, S = { on: true, was: {}, tr: null, drop: 0 }); S.on = true; const near = this._near(v); if (near < 0.14) { S.quiet = true; continue; }
      this._hear(v, T, S, near); if (near > 0.2) this._trails(v, T, S); for (const q of T.waves) this._wave(nw++, q, dt); for (const q of T.rings) this._ring(nr++, q); if (T.line) { for (let l = 0; l < 2; l++) if (T.line.tips && T.line.tips[l] && T.line.st !== "cock") this._line(nl++, T.from(l, A3), T.line.tips[l]); } this._loose(v, T, S, near, dt);
      const hot = VOICES[T.weapon].hum && T.out > 0.5 ? 0.16 + (T.held ? 0.75 * T.charge : 0) + (T.mode === "swing" && !T.held ? 0.22 : 0) : 0, k = hot * near * T.out; if (hot && T.puppet.set && k > best) { best = k; const e = T.edge(T.weapon, 0); bestAt = e[1]; } }
    for (const [v, S] of this.seen) if (!S.on) { if (S.tr) for (const q of S.tr) q.dispose(this.root); this.snd.loop(S, 0); this.snd.loop(S.was, 0); this.seen.delete(v); }
    for (let i = nw; i < this.waves.length; i++) this.waves[i].visible = false; for (let i = nr; i < this.rings.length; i++) this.rings[i].visible = false; for (let i = nl; i < this.lines.length; i++) this.lines[i].visible = false;
    for (const f of this.flashes) { f.k -= dt / 0.11; f.s.visible = f.k > 0; if (f.k > 0) { const k = f.size * (1.25 - 0.45 * f.k); f.s.scale.set(k, k, 1); f.s.material.opacity = f.k; } }
    if (this.light) { this.glare = Math.max(0, this.glare - dt * 22); const a = this.glare > best * 2 && this.glareAt ? this.glareAt : bestAt, l = this.light, want = a ? LOOK.lightPower * (this.glare > best * 2 ? this.glare * 1.6 : best * 2.4) : 0; if (l.intensity > this.lit && l.intensity > want) { if (this.lit) { l.color.set(l.userData.color); l.distance = l.userData.far; this.lit = 0; } } else if (want || this.lit) { if (!l.userData.far) { l.userData.far = l.distance; l.userData.color = l.color.getHex(); } l.intensity = this.lit = want; if (want) { l.position.set(a[0], a[1] + 0.3, a[2]); l.color.set(LOOK.light); l.distance = 22; } else { l.color.set(l.userData.color); l.distance = l.userData.far; } } }
  }
  // What can be told from how it stands and what has changed since the last frame
  _hear(v, T, S, near) {
    const s = this.snd, W = S.was, V = VOICES[T.weapon], a = ARM[T.weapon]; if (W.tag === undefined || S.quiet) { S.quiet = false; W.tag = T.tag; W.out = T.out; W.weapon = T.weapon; W.mode = T.mode; W.seq = T.seq; W.up = T.guard_ > 0.3; W.held = !!T.held; W.st = T.line && T.line.st; W.over = T.over > 0; return; }
    if (T.weapon !== W.weapon || T.out > W.out && !W.rising) { if (T.weapon !== "cannon") s.draw(T.weapon, near, a.out); W.rising = true; } else if (T.out < W.out && !W.falling) { if (W.weapon !== "cannon") s.stow(T.weapon, near, a.in); W.falling = true; } if (T.out === W.out) W.rising = W.falling = false; if (T.out < W.out) W.rising = false; if (T.out > W.out) W.falling = false;
    if (V.hum && T.weapon === W.weapon && W.out <= 0.5 && T.out > 0.5) { s.light(T.weapon, near); this._sparks(T.edge(T.weapon, 0)[0], 12, null, 3); } if (W.out < 1 && T.out === 1 && T.weapon !== "cannon") s.lock(T.weapon, near);
    if (T.mode === "swing" && (T.seq !== W.seq || W.mode !== "swing" || T.move !== W.move)) { W.swung = false; W.met = false; } if (T.mode === "swing" && !W.swung && !T.held) { const C = CLIPS[T.move]; if (T.t > C.hit[0] - 0.07) { W.swung = true; s.swing(KIND[MOVES[T.move].kind], near, clamp(0.7 + MOVES[T.move].power * 0.25, 0.6, 1.3)); } }
    if (T.far && T.mode === "swing" && !W.met && T.near) { const C = CLIPS[T.move]; if (T.t >= C.hit[0] && T.t <= C.hit[1] + 0.1) { const id = KIND[MOVES[T.move].kind]; out: for (const h of HANDS[T.move] || [0]) { const e = T.edge(id, h); for (const o of T.near()) if (o !== v) for (const u of [1, 0.66, 0.33]) { const p = [0, 1, 2].map(c => e[0][c] + (e[1][c] - e[0][c]) * u); if (boxed(o, p, 0.4)) { W.met = true; this._struck(v, MOVES[T.move].kind, p, [0, 0.2, 0], 0.9, o); break out; } } } } }
    const up = T.guard_ > 0.3; if (up !== W.up) { if (up) s.draw("shield", near * 0.8, 0.22); else s.stow("shield", near * 0.7, 0.2); W.up = up; } const over = T.over > 0; if (T.far && over && !W.over) s.burst(near); W.over = over; const st = T.line && T.line.st; if (st === "out" && W.st !== "out") s.cast(near); if (T.far && st === "on" && W.st !== "on") s.hit("hooks", near, 1); W.st = st;
    const hum = V.hum && T.out > 0.5 ? 0.02 + (T.mode === "swing" ? 0.012 : 0) : 0, field = T.shielded && !over && T.field > 0 ? 0.012 : 0, c = T.held ? T.charge : 0; s.loop(S, (hum + field) * near * 1.4, V.hum && hum ? V.hum * (1 + 0.9 * c) : 118, 0.2 + 0.5 * c); s.loop(W, T.held ? (0.03 + 0.1 * c) * near : T.line && T.line.st === "on" ? 0.05 * near : 0, T.held ? (T.weapon === "broad" ? 58 : 96) * (1 + 1.6 * c) : 190, T.held ? c : 0.5);
    W.tag = T.tag; W.out = T.out; W.weapon = T.weapon; W.mode = T.mode; W.seq = T.seq; W.move = T.move;
  }
  _trails(v, T, S) {
    const C = T.mode === "swing" && CLIPS[T.move], M = C && MOVES[T.move], id = C ? KIND[M.kind] : null, on = C && !T.held && T.t > C.hit[0] - 0.09 && T.t < C.hit[1] + 0.07; if (on) { if (!S.tr) S.tr = [0, 1].map(() => new Trail(this.root, trailMat())); const K = TRAIL[id]; S.stay = K[0]; for (const l of HANDS[T.move] || [0]) { const e = T.edge(id, l, EDGE), q = S.tr[l], L = LOOK[id === "fists" ? "spikes" : id]; q.mesh.material.uniforms.hot.value.set(id === "broad" ? 0xdfe6ee : L.hot); q.mesh.material.uniforms.glow.value.set(id === "broad" ? 0x9aa6b4 : id === "shield" ? 0x8a8f98 : L.glow); q.mesh.material.uniforms.power.value = K[1]; for (let c = 0; c < 3; c++) e[0][c] += (e[1][c] - e[0][c]) * K[2]; q.add(e[0], e[1], this.t); } }
    if (S.tr) for (const q of S.tr) q.draw(this.t, S.stay || 0.2);
  }
  // Sparks that fall off something hot, and off what is being charged
  _loose(v, T, S, near, dt) {
    const hot = VOICES[T.weapon].hum && T.out > 0.6; if (near > 0.3 && hot && R() < dt * 9 * this.q * (1 + (T.held ? 9 * T.charge : 0) + (T.mode === "swing" ? 5 : 0))) { const l = T.weapon === "blades" && R() < 0.5 ? 1 : 0, e = T.edge(T.weapon, l, EDGE), u = R(), p = [0, 1, 2].map(c => e[0][c] + (e[1][c] - e[0][c]) * u); this._sparks(p, 1 / this.q, null, 1.2); }
    if (T.held && near > 0.3 && R() < dt * 40 * T.charge * this.q) { const e = T.edge(T.weapon, 0, EDGE), a = R() * 6.283, b = R() * 1.6; const P = this.g.parts; if (P) P.emit(e[1][0] + Math.cos(a) * 1.5, e[1][1] + b - 0.8, e[1][2] + Math.sin(a) * 1.5, -Math.cos(a) * 4, -(b - 0.8) * 2.6, -Math.sin(a) * 4, 1, 0.66, 0.25, 0.9, 0.06, 0.34, 0, 0); }
    if (T.line && T.line.st === "on" && T.line.taut > 0.3 && R() < dt * 12 * this.q) this._sparks(T.line.tips[R() < 0.5 ? 0 : 1], 2, null, 2.5);
  }
  _wave(i, q, dt) {
    let m = this.waves[i]; if (!m) { m = this.waves[i] = new THREE.Mesh(crescent(), fireMat(LOOK.energy)); m.frustumCulled = false; m.renderOrder = 8; this.root.add(m); } m.visible = true; Y.set(0, 1, 0); X.set(q.d[0], 0, q.d[2]); Z.crossVectors(X, Y); m.matrixAutoUpdate = false; const s = q.size * (0.75 + 0.25 * clamp(q.t * 6)); m.matrix.makeBasis(X, Z.multiplyScalar(-1), Y).multiply(TILT.makeRotationX(q.tilt || 0)).scale(X.set(s, s, 1.1)).setPosition(q.p[0], q.p[1], q.p[2]); m.matrixWorldNeedsUpdate = true; const U = m.material.uniforms; U.time.value = this.t; U.form.value = 1; U.flash.value = 0.6 * (q.k || 1); U.shine.value = LOOK.energy.shine * (0.35 + 0.65 * (q.k || 1));
    const g = this.g, h = g.world.height(q.p[0], q.p[2]); if (R() < dt * 50 * this.q) { const u = (R() - 0.5) * SHAPE.wave.span * q.size; this._sparks([q.p[0] - q.d[2] * u, h + 0.15, q.p[2] + q.d[0] * u], 2, null, 3); } if (R() < dt * 26 * this.q) this._dust([q.p[0], h, q.p[2]], 2, 0.7);
  }
  _ring(i, q) { let m = this.rings[i]; if (!m) { const g = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); g.translate(0, 0.5, 0); m = this.rings[i] = new THREE.Mesh(g, ringMat()); m.frustumCulled = false; m.renderOrder = 8; this.root.add(m); } m.visible = true; const k = q.k === undefined ? 1 : q.k; m.position.set(q.p[0], q.p[1] - 0.3, q.p[2]); m.scale.set(q.r, 0.6 + 2.2 * k, q.r); m.material.uniforms.k.value = k; m.material.uniforms.time.value = this.t; if (R() < 0.5 * this.q) { const a = R() * 6.283, x = q.p[0] + Math.cos(a) * q.r, z = q.p[2] + Math.sin(a) * q.r; this._dust([x, this.g.world.height(x, z), z], 2, 0.8); } }
  _line(i, a, b) { let m = this.lines[i]; if (!m) { const g = new THREE.CylinderGeometry(0.045, 0.045, 1, 7, 1, true); g.translate(0, 0.5, 0); this.cable = this.cable || new THREE.MeshStandardMaterial({ color: LOOK.cable, metalness: 0.9, roughness: 0.4, emissive: LOOK.hooks.glow, emissiveIntensity: 0.25 }); m = this.lines[i] = new THREE.Mesh(g, this.cable); m.castShadow = true; m.frustumCulled = false; this.root.add(m); } m.visible = true; X.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = X.length() || 1; m.position.set(a[0], a[1], a[2]); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(Y.set(0, 1, 0), X.divideScalar(l)); }
  dispose() { this.snd.dispose(); for (const S of this.seen.values()) if (S.tr) for (const q of S.tr) q.dispose(this.root); this.seen.clear(); for (const m of [...this.waves, ...this.rings, ...this.lines]) { if (!m.geometry.shared) m.geometry.dispose(); m.material.dispose(); } for (const f of this.flashes) f.s.material.dispose(); if (this.tex) this.tex.dispose(); this.g.scene.remove(this.root); }
}
const EDGE = [[0, 0, 0], [0, 0, 0]], TILT = new THREE.Matrix4();
