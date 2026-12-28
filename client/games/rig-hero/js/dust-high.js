// Dust, smoke, mud and spray on High graphics: the same puffs and drops the other levels throw up (js/scenery.js Particles),
// more of them, hanging longer, and drawn with a body: lit from the sun's side, glowing when the sun is behind them, and
// thinning out where they meet the ground instead of being cut off by it. Drops stretch the way they fly; clods have corners.
import * as THREE from "../vendor/three.module.min.js";
import { Particles } from "./scenery.js";
import { SHINE } from "./shine.js";

let PUFF = null;
// a square of soft lumps that repeats: r and g two different patches of it, b a finer one
function puffs() {
  if (PUFF) return PUFF;
  const n = 256, d = new Uint8Array(n * n * 4), hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y, m, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p, q) => hash((p + m) % m, (q + m) % m, s); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  // folded, so that it heaps up like smoke does
  const heap = (x, y, m, s) => { let a = 0.5, t = 0, w = 0; for (let o = 0; o < 5; o++) { t += a * (1 - Math.abs(noise(x * m, y * m, m, s + o) * 2 - 1)); w += a; a *= 0.52; m *= 2; } return t / w; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n; d[i] = heap(u, v, 4, 1) * 255; d[i + 1] = heap(u, v, 4, 9) * 255; d[i + 2] = heap(u, v, 10, 17) * 255; d[i + 3] = 255; }
  const t = PUFF = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class HighParticles extends Particles {
  constructor(scene, world, sunDir, max = 2400) {
    super(scene, max); const old = this.points; scene.remove(old); this.mat.dispose(); this.world = world; this.floor = new Float32Array(max);
    const g = new THREE.InstancedBufferGeometry(), a = (name, arr, n) => { const b = new THREE.InstancedBufferAttribute(arr, n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, b); };
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = max;
    a("aPos", this.pos, 3); a("aVel", this.vel, 3); a("aCol", this.col, 4); a("aSize", this.size, 1); a("aSeed", this.seed, 1); a("aFloor", this.floor, 1); a("aLife", this.life, 1);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 }, uLit: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uPuff: { value: puffs() }, uSun: { value: sunDir }, uRigInv: SHINE.body, uRigBox: SHINE.box },
      vertexShader: `attribute vec3 aPos, aVel; attribute vec4 aCol; attribute float aSize, aSeed, aFloor, aLife; uniform vec3 uSun; uniform mat4 uRigInv;
        varying vec4 vC; varying vec2 vQ, vSunV; varying vec3 vRig; varying float vSeed, vHard, vUp, vSpan, vLife, vInto;
        void main() {
          vC = aCol; vQ = position.xy; vSeed = aSeed; vLife = aLife; vHard = step(aSize, 0.13); if (aCol.a < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec4 mv = viewMatrix * vec4(aPos, 1.0); vec2 o = position.xy * aSize * (vHard > 0.5 ? 0.42 : 0.62);
          vec3 sv = (viewMatrix * vec4(uSun, 0.0)).xyz; vSunV = sv.xy; vInto = max(dot(normalize(mv.xyz), sv), 0.0);
          // a drop is drawn as far as it flies in a sixtieth of a second
          if (vHard > 0.5 || aSeed > 8.0) { vec2 w = (viewMatrix * vec4(aVel, 0.0)).xy; float s = length(w); if (s > 0.5) { w /= s; vec2 q = position.xy * aSize * (vHard > 0.5 ? 0.36 : 0.95); o = w * q.y * (1.0 + min(s * (vHard > 0.5 ? 0.016 : 0.06) / aSize, 3.0)) + vec2(w.y, -w.x) * q.x; } }
          vUp = (vec4(o, 0.0, 0.0) * viewMatrix).y + aPos.y - aFloor; vSpan = aSize;
          mv.xy += o; vRig = (uRigInv * vec4((vec4(mv.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec4 uRigBox; varying vec3 vRig; uniform sampler2D uPuff; uniform float uLit; uniform vec3 uTint; varying vec4 vC; varying vec2 vQ, vSunV; varying float vSeed, vHard, vUp, vSpan, vLife, vInto;
        // how thick the puff is at a spot of it: round, with heaped lumps that turn over as it ages
        float body(vec2 q) { float cs = cos(vSeed), sn = sin(vSeed); vec2 p = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * 0.2 + vSeed * vec2(0.37, 0.61);
          float n = texture2D(uPuff, p + vLife * vec2(0.013, 0.009)).r * 0.55 + texture2D(uPuff, p * 1.7 - vLife * vec2(0.011, 0.016)).g * 0.3 + texture2D(uPuff, p * 1.9).b * 0.15;
          return clamp((1.0 - dot(q, q)) * 0.95 + (n - 0.62) * 1.7, 0.0, 1.0) * smoothstep(1.0, 0.72, length(q)); }
        void main() { vec3 col = vC.rgb; float a;
          if (vHard > 0.5) {
            float an = atan(vQ.y, vQ.x) + vSeed, solid = step(vC.r + vC.g + vC.b, 2.2), r = length(vQ) * (1.0 + solid * (0.16 * sin(an * 3.0) + 0.1 * sin(an * 5.0 + vSeed * 7.0)));
            a = smoothstep(1.0, 0.8, r); vec2 q = vQ / max(length(vSunV), 0.3); float lit = clamp(0.5 + 0.55 * dot(q, vSunV), 0.0, 1.0);
            col = mix(col * (0.75 + 0.7 * lit), pow(col, vec3(1.9)) * (0.35 + 1.0 * lit), solid); if (solid < 0.5) a *= 0.55 + 0.45 * lit;
          } else if (vSeed > 8.0) {
            vec2 p = vQ * vec2(0.5, 0.26) + vSeed * vec2(0.37, 0.61); float n = texture2D(uPuff, p).b, m = texture2D(uPuff, p * 2.9 + 0.3).b, r = length(vQ);
            float drops = smoothstep(0.62, 0.86, n * 0.45 + m * 0.65 + (1.0 - r) * 0.16); a = (drops * 0.42 + 0.05 * n) * smoothstep(1.0, 0.4, r);
            col = pow(col, vec3(1.6)) * (0.6 + 0.6 * drops + vInto * vInto * 1.2);
          } else {
            float d = body(vQ), s = body(vQ + normalize(vSunV + vec2(1e-4)) * 0.3) * 0.65 + body(vQ + normalize(vSunV + vec2(1e-4)) * 0.62) * 0.35; if (d <= 0.004) discard;
            a = 1.0 - exp(-d * 2.1); float fire = step(0.9, vC.r) * step(vC.b, 0.4), lit = clamp(0.62 + (d - s) * 0.75 + vQ.y * 0.12, 0.25, 1.35), into = vInto * vInto; into *= into;
            col = mix(pow(col, vec3(1.35)) * (lit + into * (1.0 - d) * 1.6), col * 1.7, fire);
            a *= mix(smoothstep(0.0, 0.3 * vSpan + 0.05, vUp), 1.0, fire);
            // and where it meets your rig: a flat puff cut off by a door would leave its outline on it
            if (uRigBox.z > 0.5) { vec3 e = max(abs(vRig - vec3(0.0, uRigBox.w + 0.85, 0.0)) - vec3(uRigBox.x - 0.06, 0.8, uRigBox.y - 0.5), 0.0); a *= mix(smoothstep(0.02, 0.45, length(e)), 1.0, fire); } }
          if (a * vC.a < 0.004) discard; gl_FragColor = vec4(col * uTint * uLit, vC.a * a);
          #include <colorspace_fragment>
        }`
    });
    this.points = new THREE.Mesh(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points); old.geometry.dispose(); this.list = Object.values(g.attributes).filter(b => b.isInstancedBufferAttribute);
  }
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, ttl, grav, grow) {
    const i = this.i, soft = size > 0.13 && grav < 3 && !(r > 0.9 && b < 0.4);
    this.floor[i] = size > 0.13 ? Math.min(y, this.world.ground(x, z)) - 0.03 : y;
    if (soft) super.emit(x, y, z, vx, vy, vz, r, g, b, Math.min(1, a * 0.5), size, ttl * 1.7, grav * 0.7, grow * 1.15); else super.emit(x, y, z, vx, vy, vz, r, g, b, a, size, ttl, grav, grow);
    if (size > 0.13 && grav >= 3 && b > 0.8) this.seed[i] += 10;      // thrown water: a torn sheet of drops, not a puff
  }
  // the moving and fading is the usual; what is drawn has its own list of numbers
  update(dt, h) {
    const keep = this.points; this.points = STAND; super.update(dt, h); this.points = keep; for (const b of this.list) b.needsUpdate = true;
  }
}
const flag = { needsUpdate: false }, STAND = { geometry: { attributes: { position: flag, aCol: flag, aSize: flag, aSeed: flag } } };
