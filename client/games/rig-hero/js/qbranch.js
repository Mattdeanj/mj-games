// What the DB5 leaves on the road, drawn: oil that spreads over the ground, smoke that hangs across it, and mines that wait.
// The rules of all three are in js/slicks.js. One `Laid` per game keeps every patch and cloud, whoever laid it: you, a computer's DB5 in a
// demolition, or a friend, whose game says in its reports what is running (TAIL below, js/remote.js) so that the same oil is under your
// tires and the same smoke is in your eyes.
import * as THREE from "../vendor/three.module.min.js";
import { OIL, SMOKE, MINE, slickness, smokeAt, trips } from "./slicks.js";

const R = Math.random, PATCH = 1 + 12 * 2;      // points in one patch of oil: the middle, and two rings of twelve
// beside the bits of STREAM and LAUNCH (js/cannon.js) in a report's 38: oil running, smoke running, cutters out, and how many mines have been laid, 0 to 3 and round again
export const TAIL = { oil: 1024, smoke: 2048, slash: 4096, mine: 8192 };
export const laid = g => { const G = g.real || g; return G.laid || (G.laid = new Laid(G)); };
// A point on a rig, in the world: x right, y up from the ground under it, z back, m.
const spot = (v, x, y, z) => { const m = v.m, p = v.p; y -= v.cgH; return [p[0] + m[0] * x + m[3] * y + m[6] * z, p[1] + m[1] * x + m[4] * y + m[7] * z, p[2] + m[2] * x + m[5] * y + m[8] * z]; };

// The tail of one rig: how long its oil and its smoke go on for, and laying them evenly along the way it goes.
export class Tail {
  constructor(g, veh) { this.g = g; this.veh = veh; this.oil = 0; this.smoke = 0; this.o = null; this.s = null; this.wait = 0; }
  step(dt) {
    const v = this.veh, m = v.m, L = this.oil > 0 || this.smoke > 0 ? laid(this.g) : null, P = this.g.parts; if (!L) { this.o = this.s = null; return; }
    if (this.oil > 0) {
      this.oil -= dt; for (let i = 0; i < 3; i++) { const a = spot(v, (R() - 0.5) * 0.9, 0.4, v.tailZ + 0.1); P.emit(a[0], a[1], a[2], v.v[0] * 0.8 + m[6] * 4 + (R() - 0.5), v.v[1], v.v[2] * 0.8 + m[8] * 4 + (R() - 0.5), 0.03, 0.03, 0.03, 0.95, 0.12, 0.5, 9.8, 0.3); }
      const a = spot(v, 0, 0, v.tailZ + 2.6); if (!this.o || Math.hypot(a[0] - this.o[0], a[2] - this.o[2]) > OIL.gap) { this.o = a; if (v.airborne > 0.5) return; L.pour(a[0], a[2], a[1]); }
    }
    if (this.smoke > 0) {
      this.smoke -= dt; this.wait -= dt; const a = spot(v, 0, 0.9, v.tailZ + 1.4); if (!this.s || Math.hypot(a[0] - this.s[0], a[2] - this.s[2]) > SMOKE.gap || this.wait <= 0) { this.s = a; this.wait = 0.3; L.puff(v, a[0], a[1], a[2], m[6] * 1.5, m[8] * 1.5); }
    }
  }
}

// Mines lying about. mines: [{ m: what is drawn, age, fuse: seconds to the bang once something has moved near it, shown: another game decides, boom: and it has }]
const GEO = {};
export function dropMine(g, list, x, y, z) {
  GEO.body ||= new THREE.CylinderGeometry(0.2, 0.26, 0.11, 16); GEO.eye ||= new THREE.SphereGeometry(0.07, 10, 6);
  const m = new THREE.Group(), body = new THREE.Mesh(GEO.body, new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.7, roughness: 0.4 })), eye = new THREE.Mesh(GEO.eye, new THREE.MeshStandardMaterial({ color: 0x300806, emissive: 0xff2010, emissiveIntensity: 0 }));
  eye.position.y = 0.07; body.castShadow = true; m.add(body, eye); m.position.set(x, y + 0.05, z); g.scene.add(m); const q = { m, eye, age: 0, fuse: -1, shown: false, boom: false }; list.push(q); return q;
}
export function liftMine(g, q) { g.scene.remove(q.m); for (const o of q.m.children) o.material.dispose(); }
// What moves near them sets them off. watch(): the rigs they listen for · bang(q): one goes off · click(): one has noticed something
export function watchMines(g, list, dt, watch, bang, click) {
  let all = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const q = list[i], p = q.m.position; q.age += dt; const armed = q.age > MINE.arm; q.eye.material.emissiveIntensity = q.fuse >= 0 ? 6 : armed ? (q.age % 1.1 < 0.14 ? 4 : 0.15) : q.age % 0.2 < 0.1 ? 3 : 0;
    if (!q.shown && !q.boom) { if (q.fuse >= 0) { if ((q.fuse -= dt) <= 0) q.boom = true; } else if (armed && (all || (all = watch())).some(o => trips(o, p.x, p.y, p.z))) { q.fuse = MINE.fuse; if (click) click(); } }
    if (q.boom) { list.splice(i, 1); liftMine(g, q); bang(p); } else if (q.fuse < 0 && q.age > (g.heat ? MINE.derby : MINE.life) + (q.shown ? 1 : 0)) { list.splice(i, 1); liftMine(g, q); }
  }
}
// A city's own cars, as a mine hears them; and what the bang does to them.
export function cityCars(g) { const T = g.city && g.city.traffic, o = []; if (T) for (const c of T.cars) if (c.on && c.v > 0.5) o.push({ p: [c.x, g.city.Y(c.x, c.z) + 0.6, c.z], v: [c.tx * c.v, 0, c.tz * c.v], m: [-c.tz, 0, c.tx, 0, 1, 0, -c.tx, 0, -c.tz], cgH: 0.6, L: 4.6 }); return o; }
export function throwCars(g, p) { const T = g.city && g.city.traffic; if (T) for (const c of T.cars) { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1; if (!c.on || d > 6.5) continue; const k = 11 * (1 - d / 8); c.kx += dx / d * k; c.kz += dz / d * k; c.kw += (R() - 0.5) * 5; c.v = 0; c.hold = Math.max(c.hold, 3); c.wait = Math.max(c.wait, 3); } }

export class Laid {
  constructor(g) { this.g = g; this.w = g.world; this.w.slicks = []; this.w.smokes = []; this.free = Array.from({ length: OIL.most }, (_, i) => OIL.most - 1 - i); this.friends = new Map(); this.haze = 0; this.eye = new THREE.Vector3(); }
  // ---------------------------------------------------------------- oil: one mesh, laid over the ground as it is
  pour(x, z, near) {
    const w = this.w, S = w.slicks, y = w.height(x, z); if (Math.abs(near - y) > 2.5) return;      // (off a jump, or over a bridge's edge)
    const old = S.find(s => Math.hypot(s.x - x, s.z - z) < 1.2); if (old) { old.t = OIL.life; old.worn = 0; return; } if (!this.free.length) this._dry(0);
    if (!this.oil) {
      const n = OIL.most, G = new THREE.BufferGeometry(), idx = []; this.pos = new Float32Array(n * PATCH * 3); this.nrm = new Float32Array(n * PATCH * 3); this.col = new Float32Array(n * PATCH * 4);
      for (let k = 0; k < n; k++) for (let i = 0; i < 12; i++) { const c = k * PATCH, a = c + 1 + i, b = c + 1 + (i + 1) % 12; idx.push(c, b, a, a, b, a + 12, b, b + 12, a + 12); }
      G.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); G.setAttribute("normal", new THREE.BufferAttribute(this.nrm, 3)); G.setAttribute("color", new THREE.BufferAttribute(this.col, 4)); G.setIndex(idx);
      this.oil = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.07, metalness: 0.55, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.oil.frustumCulled = false; this.oil.renderOrder = 2; this.oil.receiveShadow = true; this.g.scene.add(this.oil);
    }
    const k = this.free.pop(), turn = R() * 6.28, N = [0, 1, 0]; S.push({ x, y, z, r: 0.9, t: OIL.life, k, a: -1 });
    for (let i = 0; i < PATCH; i++) { const ring = i ? 1 + Math.floor((i - 1) / 12) : 0, a = (i - 1) % 12 / 12 * 6.2832, q = ring ? OIL.r * (ring === 1 ? 0.72 : 1.12) * (0.9 + 0.16 * Math.sin(a * 3 + turn) + 0.07 * Math.sin(a * 5 - turn)) : 0, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, j = k * PATCH + i, c = R() * 0.012; w.normal(X, Z, N); this.pos.set([X, w.height(X, Z) + 0.035, Z], j * 3); this.nrm.set(N, j * 3); this.col.set([0.008 + c, 0.008, 0.01 + c, 0], j * 4); }
    this.oil.geometry.attributes.position.needsUpdate = this.oil.geometry.attributes.normal.needsUpdate = true;
  }
  _shade(s, a) { if (Math.abs(a - s.a) < 0.02) return; s.a = a; for (let i = 0; i < PATCH; i++) this.col[(s.k * PATCH + i) * 4 + 3] = i > 12 ? 0 : a; this.oil.geometry.attributes.color.needsUpdate = true; }
  _dry(i) { const s = this.w.slicks[i]; this._shade(s, 0); this.free.push(s.k); this.w.slicks.splice(i, 1); }
  // ---------------------------------------------------------------- smoke: big soft clouds, few enough for a phone
  puff(by, x, y, z, vx, vz) {
    const S = this.w.smokes, near = S.find(s => Math.hypot(s.x - x, s.z - z) < 1); if (near) { near.age = Math.min(near.age, 1.5); return; } if (S.length >= SMOKE.most) S.shift();
    S.push({ x, y, z, r: 1, k: 0, by, age: 0, vx, vz, seed: R() * 60, floor: this.w.height(x, z), own: by === this.g.veh ? 1 : 0 });
  }
  _clouds() {
    const low = this.g.settings.quality === "low", n = this.per = low ? 1 : 2, most = SMOKE.most * n, U = this.g.parts.mat.uniforms, G = new THREE.InstancedBufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); G.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.as = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); for (const a of [this.at, this.as]) a.setUsage(THREE.DynamicDrawUsage); G.setAttribute("aAt", this.at); G.setAttribute("aAs", this.as); G.instanceCount = 0;
    const noise = `float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }`;
    this.smoke = new THREE.Mesh(G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLit: U.uLit, uTint: U.uTint },
      // aAt: where, and how big; aAs: how thick, its own shape, whether it is this driver's (then it thins out near the view: nobody is blinded by their own), the ground under it
      vertexShader: `attribute vec4 aAt, aAs; varying vec2 vQ; varying float vK, vSeed, vUp;
        void main(){ vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float d = length(mv.xyz); vQ = position.xy; vSeed = aAs.y; vK = aAs.x * (aAs.z > 0.5 ? smoothstep(6.0, 15.0, d) : smoothstep(0.5, 2.5, d));
          vec2 o = position.xy * aAt.w; mv.xy += o; vUp = (vec4(o, 0.0, 0.0) * viewMatrix).y + aAt.y - aAs.w; gl_Position = vK < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }`,
      fragmentShader: `uniform float uLit; uniform vec3 uTint; varying vec2 vQ; varying float vK, vSeed, vUp; ${noise}
        void main(){ float r = length(vQ); if (r > 1.0) discard; vec2 q = vQ * 2.1 + vSeed; float n = nn(q) * 0.62 + nn(q * 2.3 + 7.0) * 0.38, a = smoothstep(1.0, 0.3, r + (n - 0.5) * 0.55) * smoothstep(0.0, 0.8, vUp + 0.15) * vK;
          if (a < 0.01) discard; vec3 col = vec3(0.6, 0.61, 0.62) * (0.78 + 0.34 * n + 0.16 * vQ.y); gl_FragColor = vec4(col * uTint * uLit, a * 0.93);
          #include <colorspace_fragment>
        }` })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 6; this.g.scene.add(this.smoke);
    // inside somebody else's: all of the view goes, as it would
    const V = new THREE.BufferGeometry(); V.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.veil = new THREE.Mesh(V, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uLit: U.uLit, uTint: U.uTint, uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: "varying vec2 vQ; uniform float uA; void main(){ vQ = position.xy; gl_Position = uA < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `uniform float uLit, uA, uT; uniform vec3 uTint; varying vec2 vQ; ${noise}
        void main(){ float n = nn(vQ * 1.6 + vec2(uT * 0.22, -uT * 0.1)) * 0.6 + nn(vQ * 3.7 - uT * 0.17) * 0.4; gl_FragColor = vec4(vec3(0.6, 0.61, 0.62) * (0.84 + 0.26 * n) * uTint * uLit, clamp(uA * (0.86 + 0.28 * n), 0.0, 0.97));
          #include <colorspace_fragment>
        }` })); this.veil.frustumCulled = false; this.veil.renderOrder = 30; this.veil.visible = false; this.g.scene.add(this.veil);
    this.veil.onBeforeRender = (_, s, cam) => { const M = this.veil.material; M.uniforms.uA.value = cam === this.g.camera ? this.haze : 0; M.uniformsNeedUpdate = true; };      // (not in a mirror or on water)
  }
  // ---------------------------------------------------------------- friends: what their reports say is running
  _friends(dt) {
    const g = this.g; for (const r of g.rigs()) if (r.rig && r.rig.bond && r.model && r.stowed !== r.model) { r.stowed = r.model; r.model.root.traverse(o => { if (/^(Slasher|Minis|Passenger|Shield)/.test(o.name) && !o.isMesh) o.visible = false; }); }      // (the model file has them all out)
    if (!g.net || g.derby) return;      // (a demolition shows its rigs' weapons itself)
    for (const r of g.remotes.values()) {
      if (!r || !r.rig.bond) continue; let F = this.friends.get(r); const n = Math.floor((r.firing || 0) / TAIL.mine) % 4; if (!F || F.tail.veh !== r.veh) { if (F) for (const q of F.mines) liftMine(g, q); this.friends.set(r, F = { tail: new Tail(g, r.veh), mines: [], n, out: null }); }
      if (r.seen) { const b = r.quiet < 0.5 ? r.firing | 0 : 0; if (b & TAIL.oil) F.tail.oil = 0.1; if (b & TAIL.smoke) F.tail.smoke = 0.1; F.tail.step(dt); const out = !!(b & TAIL.slash); if (out !== F.out) { F.out = out; r.model.root.traverse(o => { if (o.name.startsWith("Slasher") && !o.isMesh) o.visible = out; }); }
        if (n !== F.n) { F.n = n; const a = spot(r.veh, 0, 0.3, r.veh.tailZ + 0.3), q = dropMine(g, F.mines, a[0], this.w.ground(a[0], a[2]), a[2]); q.shown = true; if (F.mines.length > MINE.most) liftMine(g, F.mines.shift()); } }
      watchMines(g, F.mines, dt, () => [], () => {});
    }
    for (const [r, F] of this.friends) if (g.remotes.get(r.id) !== r) { for (const q of F.mines) liftMine(g, q); this.friends.delete(r); }
  }
  // A friend's blast: the mine of theirs that lay there is gone.
  burst(r, p) { const F = this.friends.get(r); if (!F) return; const i = F.mines.findIndex(q => Math.hypot(q.m.position.x - p[0], q.m.position.z - p[2]) < 2.5); if (i >= 0) liftMine(this.g, F.mines.splice(i, 1)[0]); }
  // ---------------------------------------------------------------- once a frame
  update(dt) {
    this._friends(dt); const g = this.g, S = this.w.slicks, C = this.w.smokes;
    for (let i = S.length - 1; i >= 0; i--) { const s = S[i], age = OIL.life - (s.t -= dt); if (s.t <= 0 || s.worn >= 1) { this._dry(i); continue; } s.r = Math.max(s.r, 0.9 + (OIL.r - 0.9) * Math.min(1, age)); this._shade(s, 0.9 * Math.min(1, Math.max(age, s.a) * 1.3) * Math.min(1, slickness(s) * 1.25)); }
    for (let i = C.length - 1; i >= 0; i--) { const s = C[i]; s.age += dt; if (s.age >= SMOKE.life) { C.splice(i, 1); continue; } const e = Math.exp(-dt * 1.2); s.x += s.vx * dt; s.z += s.vz * dt; s.vx *= e; s.vz *= e; s.y += dt * 0.07; s.r = 1 + (SMOKE.r - 1) * (1 - Math.exp(-s.age * 1.7)); s.k = Math.min(1, s.age * 3) * Math.min(1, (SMOKE.life - s.age) / SMOKE.fade); }
    if (!C.length && !this.smoke) return; if (!this.smoke) this._clouds();
    let n = 0; const A = this.at.array, B = this.as.array; for (const s of C) for (let j = 0; j < this.per; j++) { const a = s.seed + j * 3.1, q = j ? s.r * 0.34 : 0; A.set([s.x + Math.cos(a) * q, s.y + (j ? 0.9 : 0.5), s.z + Math.sin(a) * q, s.r * (j ? 0.95 : 1.15)], n * 4); B.set([s.k, a, s.own, s.floor], n * 4); n++; }
    this.smoke.geometry.instanceCount = n; this.smoke.visible = n > 0; this.at.needsUpdate = this.as.needsUpdate = true;
    const c = g.camera.position, k = Math.max(smokeAt(this.w, c.x, c.y, c.z, g.veh), 0.9 * smokeAt(this.w, g.veh.p[0], g.veh.p[1], g.veh.p[2], g.veh)); this.haze += (k * 0.94 - this.haze) * Math.min(1, dt * 5); this.veil.visible = this.haze > 0.01; this.veil.material.uniforms.uT.value = (this.veil.material.uniforms.uT.value + dt) % 600;
  }
  dispose() { for (const F of this.friends.values()) for (const q of F.mines) liftMine(this.g, q); this.friends.clear(); for (const m of [this.oil, this.smoke, this.veil]) if (m) { this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.w.slicks = []; this.w.smokes = []; }
}
