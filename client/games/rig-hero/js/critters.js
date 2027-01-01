// The animals nobody drives (js/habitat.js has where they live and what they do): runners, long-necked giants, pterosaurs, birds and fish.
// Each kind is one shape, sculpted here as tubes through a few points, and drawn for the whole herd at once. The graphics chip moves the legs, necks
// and wings: every corner knows what it hangs from (`aSwing`, `aBend`), and every animal has its own step, pace and how far its head is down (`iGait`).
// Shapes follow real anatomy (an ostrich-mimic, a long-necked sauropod, a crested pterosaur) and are this game's own.
// Animals face -z, as rigs do.
import * as THREE from "../vendor/three.module.min.js";

export const C = s => new THREE.Color(s), mixc = (a, b, t) => a.clone().lerp(b, Math.max(0, Math.min(1, t)));

// Gathers tubes into one shape. swing: [pivot y, pivot z, phase, how much] of a leg; bend(k): how much of the neck's bend, and of the sideways sway, a ring has.
export class Body {
  constructor() { this.p = []; this.c = []; this.s = []; this.b = []; this.i = []; }
  _v(x, y, z, c, s, b) { this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); this.s.push(...s); this.b.push(...b); }
  // rings: [x, y, z, half width, half height]; colour(k, up): from end to end (0 to 1) and from belly to back (-1 to 1)
  tube(rings, sides, colour, { swing = [0, 0, 0, 0], bend = () => [0, 0, 0], level = false } = {}) {      // level: for a body that curls round on the ground, its back always up
    const n = rings.length, o = this.p.length / 3, V = rings.map(r => new THREE.Vector3(r[0], r[1], r[2])), D = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3();
    const side = k => { D.copy(V[Math.min(n - 1, k + 1)]).sub(V[Math.max(0, k - 1)]).normalize(); if (level) S.set(-D.z, 0, D.x).normalize(); else if (Math.abs(D.x) > 0.9) S.set(0, 0, 1); else S.set(1, 0, 0).addScaledVector(D, -D.x).normalize(); U.crossVectors(D, S).normalize(); if (level && U.y < 0) U.negate(); };
    let lean = 0; for (let k = 0; k < n; k++) { side(k); lean += U.y + 0.3 * U.z; } const flip = lean < 0 && !level ? -1 : 1;      // the back is up, and behind on a neck
    for (let k = 0; k < n; k++) {
      side(k); U.multiplyScalar(flip);
      for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); this._v(V[k].x + S.x * x * rings[k][3] + U.x * y * rings[k][4], V[k].y + S.y * x * rings[k][3] + U.y * y * rings[k][4], V[k].z + S.z * x * rings[k][3] + U.z * y * rings[k][4], colour(k / (n - 1), y), swing, bend(k / (n - 1))); }
    }
    // which way round the corners go, so that the outside faces out
    const out = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = q => new THREE.Vector3(this.p[q * 3], this.p[q * 3 + 1], this.p[q * 3 + 2]);
    for (let k = 0; k + 1 < n; k++) for (let j = 0; j < sides; j++) { const a = o + k * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1, p = P(a); A.copy(P(b)).sub(p); B.copy(P(c)).sub(p); out.crossVectors(A, B); const mid = P(a).add(P(d)).multiplyScalar(0.5).sub(V[k].clone().add(V[k + 1]).multiplyScalar(0.5)); out.dot(mid) > 0 ? this.i.push(a, b, c, b, d, c) : this.i.push(a, c, b, b, c, d); }
    return this;
  }
  // a thin piece seen from both sides: corners with their own flap (bend's third number)
  sheet(q, colour) { const o = this.p.length / 3; for (const v of q) this._v(v[0], v[1], v[2], colour, [0, 0, 0, 0], [0, 0, v[3] || 0]); for (let j = 1; j + 1 < q.length; j++) this.i.push(o, o + j, o + j + 1, o, o + j + 1, o + j); return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute("aSwing", new THREE.Float32BufferAttribute(this.s, 4)); g.setAttribute("aBend", new THREE.Float32BufferAttribute(this.b, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}

// Hide, bark and bone are never one flat colour: blotches, and finer marks on them, by where a point is on the animal itself.
export const MOTTLE = ["#include <common>", `#include <common>
varying vec3 vHide;
float rhH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rhN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rhH(i), rhH(i + vec3(1, 0, 0)), f.x), mix(rhH(i + vec3(0, 1, 0)), rhH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rhH(i + vec3(0, 0, 1)), rhH(i + vec3(1, 0, 1)), f.x), mix(rhH(i + vec3(0, 1, 1)), rhH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`];
export const mottle = (sh, size, deep = 0.62) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHide;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHide = position;"); sh.fragmentShader = sh.fragmentShader.replace(...MOTTLE).replace("#include <color_fragment>", `#include <color_fragment>
  { vec3 q = vHide * ${(1 / size).toFixed(2)}; float n = rhN(q) * 0.5 + rhN(q * 3.1) * 0.3 + rhN(q * 11.0) * 0.2; diffuseColor.rgb *= ${deep.toFixed(2)} * (0.55 + 0.9 * n); }`); };

// An ostrich-mimic dinosaur, 5 m long and a head taller than a person (drawn at 3.6 m, `size` makes it bigger): a runner, feathered, with a beak.
function runner(low) {
  const B = new Body(), n = low ? 6 : 10, back = C("#8a3f1d"), side = C("#cf7f36"), belly = C("#ecd9ae"), teal = C("#1f7f8a"), dark = C("#33291f"), beak = C("#c9ab72");
  const hide = (k, u) => mixc(mixc(belly, side, (u + 1) * 0.9), back, (u - 0.25) * 1.5);
  B.tube([[0, 1.42, 1.75, 0.015, 0.02], [0, 1.41, 1.3, 0.05, 0.07], [0, 1.38, 0.75, 0.1, 0.13], [0, 1.36, 0.3, 0.2, 0.25], [0, 1.33, -0.05, 0.25, 0.31], [0, 1.33, -0.4, 0.22, 0.27], [0, 1.4, -0.68, 0.13, 0.17], [0, 1.5, -0.82, 0.08, 0.1]], n, hide, { bend: k => [0, k < 0.45 ? 1 - k / 0.45 : 0, 0] });
  B.tube([[0, 1.42, -0.72, 0.1, 0.13], [0, 1.62, -0.88, 0.075, 0.085], [0, 1.88, -0.95, 0.06, 0.065], [0, 2.14, -0.98, 0.055, 0.06], [0, 2.28, -1.06, 0.07, 0.08], [0, 2.29, -1.2, 0.06, 0.068], [0, 2.25, -1.36, 0.028, 0.03], [0, 2.235, -1.47, 0.008, 0.01]], n, (k, u) => k > 0.78 ? beak : k > 0.5 ? mixc(teal, dark, (u + 0.2) * 0.9) : mixc(side, teal, k * 2), { bend: k => [Math.min(1, k * 2.2), 0, 0] });
  for (const s of [-1, 1]) {
    B.tube([[s * 0.075, 2.3, -1.13, 0.012, 0.022], [s * 0.078, 2.3, -1.17, 0.012, 0.022]], 5, () => C("#0d0b09"), { bend: () => [1, 0, 0] });
    const swing = [1.28, 0.02, s > 0 ? 0 : Math.PI, 1];
    B.tube([[s * 0.13, 1.42, 0.06, 0.11, 0.17], [s * 0.16, 1.18, -0.04, 0.12, 0.17], [s * 0.16, 0.9, -0.2, 0.065, 0.085], [s * 0.15, 0.68, -0.06, 0.05, 0.065], [s * 0.145, 0.45, 0.13, 0.034, 0.04], [s * 0.145, 0.2, 0.04, 0.028, 0.03], [s * 0.145, 0.05, -0.03, 0.032, 0.03], [s * 0.145, 0.025, -0.26, 0.03, 0.018]], low ? 5 : 7, (k, u) => k < 0.4 ? hide(k, 0) : mixc(side, dark, k), { swing });
    // the arms, held in, with long feathers off them
    B.tube([[s * 0.19, 1.3, -0.55, 0.045, 0.05], [s * 0.24, 1.1, -0.42, 0.035, 0.035], [s * 0.22, 1.02, -0.66, 0.02, 0.02]], 5, () => side);
    B.sheet([[s * 0.24, 1.14, -0.46], [s * 0.25, 1.05, -0.62], [s * 0.3, 0.9, -0.1], [s * 0.27, 1.06, 0.02]], back);
  }
  for (const a of [-0.3, -0.12, 0.12, 0.3]) B.sheet([[0, 1.43, 1.35], [Math.sin(a) * 0.5 - 0.06, 1.44, 1.95], [Math.sin(a) * 0.62, 1.44, 2.12], [Math.sin(a) * 0.5 + 0.06, 1.44, 1.95]], Math.abs(a) > 0.2 ? dark : teal);
  return B.geometry();
}

// A long-necked giant, 21 m from nose to tail, 4 m at the shoulder, its head 9 m up.
function giant(low) {
  const B = new Body(), n = low ? 8 : 16, back = C("#4f5547"), side = C("#7d8069"), belly = C("#b3ab8b"), nail = C("#4a4337"), stripe = C("#3a3f36");
  const hide = (k, u) => mixc(mixc(belly, side, (u + 1) * 0.85), back, (u - 0.2) * 1.3).multiplyScalar(0.93 + 0.07 * Math.sin(k * 70) * Math.max(0, u)), neckc = (k, u) => mixc(hide(k, u), stripe, u > 0.1 && Math.sin(k * 42) > 0.25 ? 0.55 : 0);
  B.tube([[0, 2.0, 10.4, 0.04, 0.05], [0, 2.1, 8.6, 0.1, 0.12], [0, 2.45, 6.6, 0.22, 0.27], [0, 2.85, 4.9, 0.42, 0.5], [0, 3.15, 3.4, 0.72, 0.85], [0, 3.3, 2.1, 1.1, 1.25], [0, 3.25, 0.6, 1.38, 1.5], [0, 3.3, -0.9, 1.4, 1.5], [0, 3.55, -2.2, 1.1, 1.3], [0, 3.95, -3.1, 0.75, 0.95]], n, hide, { bend: k => [0, k < 0.5 ? 1 - k * 2 : 0, 0] });
  B.tube([[0, 3.75, -2.6, 0.85, 1.0], [0, 4.4, -3.4, 0.62, 0.74], [0, 5.3, -4.2, 0.46, 0.54], [0, 6.35, -4.95, 0.36, 0.42], [0, 7.4, -5.55, 0.3, 0.35], [0, 8.3, -6.05, 0.27, 0.31], [0, 8.75, -6.5, 0.31, 0.34], [0, 8.72, -6.95, 0.27, 0.27], [0, 8.6, -7.35, 0.22, 0.18], [0, 8.55, -7.5, 0.1, 0.08]], low ? 8 : 12, neckc, { bend: k => [k, 0, 0] });
  for (const s of [-1, 1]) {
    B.tube([[s * 0.29, 8.86, -6.78, 0.03, 0.06], [s * 0.3, 8.86, -6.88, 0.03, 0.06]], 6, () => C("#12100d"), { bend: () => [0.78, 0, 0] });
    for (const [z, ph, w] of [[-1.9, 0.5, 0.42], [1.5, 0, 0.5]]) B.tube([[s * 0.85, 3.4, z, w * 0.9, w * 1.35], [s * 1.0, 2.5, z - 0.05, w, w * 1.1], [s * 1.02, 1.6, z + 0.05, w * 0.72, w * 0.76], [s * 1.02, 0.7, z, w * 0.66, w * 0.68], [s * 1.02, 0.12, z - 0.04, w * 0.82, w * 0.86], [s * 1.02, 0, z - 0.04, w * 0.78, w * 0.82]], low ? 7 : 11, (k, u) => k > 0.85 ? nail : hide(k, u * 0.4), { swing: [3.1, z, (s > 0 ? 0 : Math.PI) + ph * Math.PI, 0.42] });
  }
  return B.geometry();
}

// A crested pterosaur, 6 m across; and a plain white bird from the same hand.
function flyer(low, bird) {
  const B = new Body(), n = low ? 5 : 8, body = C(bird ? "#f0efe8" : "#8a5b3c"), pale = C(bird ? "#ffffff" : "#e3c9a0"), skin = C(bird ? "#e8e8e2" : "#a9714b"), tip = C(bird ? "#2c2c30" : "#5a3626"), crest = C(bird ? "#e7a63a" : "#c8452c");
  const hide = (k, u) => mixc(pale, body, (u + 1) * 0.8);
  B.tube([[0, 0, 0.75, 0.03, 0.03], [0, 0.02, 0.35, 0.13, 0.13], [0, 0.04, -0.15, 0.2, 0.2], [0, 0.1, -0.5, 0.11, 0.12], [0, 0.17, -0.85, 0.08, 0.09], [0, 0.2, -1.1, 0.1, 0.12], [0, 0.17, -1.35, 0.06, 0.07], [0, 0.12, bird ? -1.5 : -2.0, 0.012, 0.014]], n, (k, u) => k > 0.8 ? mixc(crest, tip, 0.3) : hide(k, u));
  if (!bird) B.sheet([[0, 0.24, -1.2], [0, 0.72, -0.62], [0, 0.55, -0.82], [0, 0.3, -1.02]], crest); else B.sheet([[0, 0, 0.5], [-0.22, 0, 1.2], [0.22, 0, 1.2]], pale);
  for (const s of [-1, 1]) { // three panels: each corner's last number is how far it travels with a wingbeat
    const w = [[0.12, 0.08, -0.42, 0], [0.95, 0.12, -0.62, 0.3], [1.9, 0.1, -0.45, 0.95], [3.05, 0.06, 0.25, 1.9], [2.0, 0.06, 0.32, 1.0], [0.95, 0.05, 0.42, 0.32], [0.14, 0.04, 0.5, 0]].map(q => [q[0] * s, q[1], q[2], q[3]]);
    B.sheet([w[0], w[1], w[5], w[6]], skin); B.sheet([w[1], w[2], w[4], w[5]], skin); B.sheet([w[2], w[3], w[4]], tip);
  }
  return B.geometry();
}
function fish(low) {
  const B = new Body(), back = C("#2d5a63"), side = C("#9fc3bd"), belly = C("#eef3ea"), fin = C("#d98a3c");
  B.tube([[0, 0, 0.42, 0.012, 0.03], [0, 0, 0.26, 0.03, 0.07], [0, 0, 0.02, 0.065, 0.13], [0, 0, -0.2, 0.06, 0.11], [0, 0, -0.36, 0.02, 0.03]], low ? 5 : 8, (k, u) => mixc(mixc(belly, side, (u + 1) * 1.1), back, (u - 0.2) * 1.5), { bend: k => [0, 1 - k, 0] });
  const o = B.p.length / 3; B.sheet([[0, 0, 0.38], [0, 0.17, 0.62], [0, 0, 0.54], [0, -0.17, 0.62]], fin); for (let k = o; k < o + 4; k++) B.b[k * 3 + 1] = 1.1; B.sheet([[0, 0.12, -0.05], [0, 0.24, 0.12], [0, 0.1, 0.18]], fin); return B.geometry();
}

// neck: where the bend turns from, [y, z]; down: how far it goes, rad; sway: how far the tail end goes from side to side, m, and at what share of the step
export const KINDS = {
  runner: { make: runner, neck: [1.4, -0.7], down: 2.15, sway: 0.1, rough: 0.9, grain: 0.3 }, giant: { make: giant, neck: [3.9, -2.9], down: 0.85, sway: 0.9, rough: 0.95, grain: 0.8 },
  ptero: { make: l => flyer(l, false), neck: [0, 0], down: 0, sway: 0, rough: 0.8, grain: 0.5 }, bird: { make: l => flyer(l, true), neck: [0, 0], down: 0, sway: 0, rough: 0.8, grain: 0.9, deep: 0.9 }, fish: { make: fish, neck: [0, 0], down: 0, sway: 0.1, rough: 0.35, grain: 0.14, deep: 0.8 }
};

export class Herd {
  constructor(kind, n, low, shadow) {
    const K = KINDS[kind], g = K.make(low); this.n = n; this.gait = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.gait.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iGait", this.gait);
    const shape = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aSwing; attribute vec3 aBend; attribute vec3 iGait;\nvec2 rhTurn(vec2 p, float a) { float s = sin(a), c = cos(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (aSwing.w > 0.0) { float a = sin(iGait.x + aSwing.z) * iGait.y * aSwing.w, up = max(0.0, cos(iGait.x + aSwing.z)) * iGait.y; transformed.yz = rhTurn(transformed.yz - aSwing.xy, a) + aSwing.xy; transformed.y += up * 0.16 * aSwing.x * aSwing.w * smoothstep(aSwing.x * 0.7, 0.0, position.y); }
        if (aBend.x > 0.0) { vec2 q = vec2(${K.neck[0].toFixed(2)}, ${K.neck[1].toFixed(2)}); transformed.yz = rhTurn(transformed.yz - q, -iGait.z * aBend.x * ${K.down.toFixed(2)}) + q; }
        transformed.x += sin(iGait.x * 0.5 + position.z * 0.45) * aBend.y * ${K.sway.toFixed(2)};
        transformed.y += sin(iGait.x) * aBend.z * iGait.y;`); };
    this.mat = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.rough, metalness: 0 }); this.mat.onBeforeCompile = sh => { mottle(sh, K.grain, K.deep || 0.62); shape(sh); }; this.mat.customProgramCacheKey = () => "critter-" + kind;
    const m = this.mesh = new THREE.InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = !!shadow; m.receiveShadow = true;
    if (shadow) { this.deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.deep.onBeforeCompile = shape; this.deep.customProgramCacheKey = () => "critter-deep-" + kind; m.customDepthMaterial = this.deep; }
    this.o = new THREE.Object3D(); this.o.rotation.order = "YXZ"; for (let i = 0; i < n; i++) this.hide(i);
  }
  // heading as a rig's: 0 north, a quarter turn east. phase: where in its step; amp: how big the steps; head: how far down, 0 to 1
  set(i, x, y, z, hd, size, phase, amp, head = 0, pitch = 0, roll = 0) { const o = this.o; o.position.set(x, y, z); o.rotation.set(pitch, -hd, roll); o.scale.setScalar(size); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.gait.setXYZ(i, phase % 12.56637, amp, head); }
  hide(i) { this.o.position.set(0, -9999, 0); this.o.scale.setScalar(0.0001); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); }
  send() { this.mesh.instanceMatrix.needsUpdate = true; this.gait.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); if (this.deep) this.deep.dispose(); }
}
