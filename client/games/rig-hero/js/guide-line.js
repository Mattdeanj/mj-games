// The line to follow: chevrons laid on the ground ahead of the rig, pointing the way. They stay put on the ground, so they run under the rig as it
// drives. Amber on a trail; on a paved road they carry the braking line (brake-line.js): green, amber, and red and wider where the rig has to brake.
import * as THREE from "../vendor/three.module.min.js";
import { BrakeLine, POINTS } from "./brake-line.js";

const LOOK = {      // half: half its width (m), and with the brakes needed; every: metres from one chevron to the next; wash: how strong the colour is between them (more on a road, over its painted centre line); step, rows: how closely it is laid on the ground
  trail: { half: 0.36, hot: 0.36, every: 2.6, wash: 0.16, step: 0.65, rows: 144, far: 88 },
  road: { half: 0.36, hot: 0.62, every: 3.6, wash: 0.3, step: 1.5, rows: 250, far: 100 },
};
const NEAR = 3, SIDES = [-1, 0, 1];

export class GuideLine {
  constructor(world) {
    const road = !!world.meta.paved, K = this.look = road ? LOOK.road : LOOK.trail, N = K.rows;
    this.w = world; this.brake = road ? new BrakeLine(world) : null; this.loop = !!(this.brake && this.brake.loop); this.o = {};
    this.at = new Float64Array(N).fill(NaN);      // which place on the trail each row of the mesh is laid at
    this.rough = new Uint8Array(N);      // laid before its own piece of ground had come down: laid again until it has
    this.pos = new Float32Array(N * 9); this.along = new Float32Array(N * 3); this.heat = new Float32Array(N * 3);
    const g = new THREE.BufferGeometry(), across = new Float32Array(N * 3), id = [], M = SIDES.length;
    // The rows are a ring: a row the rig has passed is laid again at the far end. The strip that joins the far end to the near one is faded out at both.
    for (let r = 0; r < N; r++) for (let k = 0; k < M; k++) {
      across[r * M + k] = SIDES[k] * K.hot;
      if (k < M - 1) { const a = r * M + k, b = ((r + 1) % N) * M + k; id.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aAlong", new THREE.BufferAttribute(this.along, 1));
    g.setAttribute("aAcross", new THREE.BufferAttribute(across, 1)); g.setAttribute("aHeat", new THREE.BufferAttribute(this.heat, 1)); g.setIndex(id);
    const u = this.u = { uRig: { value: 0 }, uDir: { value: 1 }, uFar: { value: K.far }, uEnds: { value: new THREE.Vector2(-1e9, 1e9) }, uPlain: { value: 1 }, uEvery: { value: K.every }, uWash: { value: K.wash }, uHalf: { value: new THREE.Vector2(K.half, K.hot) },
      uAmber: { value: new THREE.Color("#ffab1f") }, uOk: { value: new THREE.Color("#35d070") }, uStop: { value: new THREE.Color("#ff2d1f") } };
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
        attribute float aAlong; attribute float aAcross; attribute float aHeat; uniform float uRig, uDir, uFar, uEvery; uniform vec2 uEnds;
        varying float vRun, vAcross, vHeat, vFade;`).replace("#include <begin_vertex>", `#include <begin_vertex>
        { float d = uDir * (aAlong - uRig); vRun = d + mod(uDir * uRig, uEvery); vAcross = aAcross; vHeat = aHeat;
          vFade = smoothstep(${NEAR.toFixed(1)}, ${(NEAR + 3).toFixed(1)}, d) * (1.0 - smoothstep(uFar * 0.55, uFar, d)) * smoothstep(uEnds.x, uEnds.x + 2.0, aAlong) * (1.0 - smoothstep(uEnds.y - 4.0, uEnds.y - 2.0, aAlong)); }`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        uniform float uEvery, uPlain, uWash; uniform vec2 uHalf; uniform vec3 uAmber, uOk, uStop; varying float vRun, vAcross, vHeat, vFade;`)
        .replace("#include <color_fragment>", `
        { float hw = mix(uHalf.x, uHalf.y, vHeat), a = abs(vAcross) / hw, wa = fwidth(vAcross) / hw + 1e-4;
          float q = vRun / uEvery + a * 0.3, w = fwidth(vRun) / uEvery + 0.3 * wa + 1e-4, f = abs(fract(q) - 0.5);
          float side = 1.0 - smoothstep(0.86 - wa, 0.86 + wa, a), arm = 1.0 - smoothstep(0.19 - w, 0.19 + w, f), rim = 1.0 - smoothstep(0.23 - w, 0.23 + w, f);
          float seen = 1.0 - smoothstep(0.3, 0.75, w);      // too far off to tell one from the next: an even band as strong as they are together
          arm = mix(0.4, arm, seen) * side; rim = max(arm, mix(0.4, rim, seen) * (1.0 - smoothstep(1.0 - wa, 1.0 + wa, a)));
          vec3 c = uPlain > 0.5 ? uAmber : vHeat < 0.5 ? mix(uOk, uAmber, vHeat * 2.0) : mix(uAmber, uStop, vHeat * 2.0 - 1.0);
          float band = uWash * (1.0 - smoothstep(0.35, 1.0, a)), body = 0.88 * arm, edge = 0.34 * (rim - arm);      // a wash of the colour under them, the chevrons, and a thin dark edge that keeps them clear of pale rock
          float al = body + (1.0 - body) * (edge + (1.0 - edge) * band);
          diffuseColor = vec4((c * (body + (1.0 - body) * (1.0 - edge) * band) + vec3(0.02) * (1.0 - body) * edge) / max(al, 1e-3), al * vFade);
          if (diffuseColor.a < 0.004) discard; }`);
    };
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
  }
  // the road itself is another one now (a heist's plan, js/heist-plan.js): every row is laid again
  again() { this.at.fill(NaN); this.readS = NaN; }
  _path(s) { if (this.loop) { const L = this.w.lapL || this.w.length; s = (s % L + L) % L; } return this.w.pathAt(s, this.o); }
  // Lay every row that is not yet where it should be: from the rig on, the way it is heading.
  _lay(s, dir) {
    const { step, rows: N, hot } = this.look, w = this.w, lift = 0.05 + (w.trackLift || 0), from = dir > 0 ? Math.floor(s / step) : Math.ceil(s / step) - N + 1; let any = false;
    for (let i = from; i < from + N; i++) {
      const r = (i % N + N) % N; if (this.at[r] === i && !this.rough[r]) continue;
      this.at[r] = i; any = true; const o = this._path(i * step); this.rough[r] = w.nearTile(o.x, o.z) ? 0 : 1;
      for (let k = 0; k < 3; k++) { const e = SIDES[k] * hot, x = o.x - o.hz * e, z = o.z + o.hx * e, j = r * 3 + k; this.pos[j * 3] = x; this.pos[j * 3 + 1] = w.height(x, z) + lift; this.pos[j * 3 + 2] = z; this.along[j] = i * step; }
    }
    if (any) this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.aAlong.needsUpdate = true;
  }
  // `s`: how far along the rig is. `veh`: the rig to reckon the braking for, or null for the plain line.
  update(s, show, veh = null) {
    if (!(this.mesh.visible = !!show && this.mat.visible)) return;
    const B = veh && this.brake, u = this.u, L = this.w.length, K = this.look; let dir = 1, far = K.far;
    if (B) {
      const sp = Math.abs(veh.fwdSpeed);
      if (!(Math.abs(s - this.readS) <= 1.5 && Math.abs(sp - this.readV) <= 2)) { B.read(veh, s); this.readS = s; this.readV = sp; }
      dir = B.dir; far = Math.min(NEAR + (POINTS - 1) * B.step, (K.rows - 2) * K.step);
    } else this.readS = NaN;
    this._lay(s, dir);
    if (B) {
      const sp = Math.abs(veh.fwdSpeed), H = this.heat;
      for (let r = 0; r < K.rows; r++) {
        const k = Math.max(0, Math.min(POINTS - 1.001, (dir * (this.at[r] * K.step - this.readS) - NEAR) / B.step)), i = Math.floor(k), h = B.heat(i, sp) + (B.heat(i + 1, sp) - B.heat(i, sp)) * (k - i);
        H[r * 3] = H[r * 3 + 1] = H[r * 3 + 2] = h;
      }
      this.mesh.geometry.attributes.aHeat.needsUpdate = true;
    } else if (this.hot) { this.heat.fill(0); this.mesh.geometry.attributes.aHeat.needsUpdate = true; }
    this.hot = !!B;
    u.uRig.value = s; u.uDir.value = dir; u.uFar.value = far; u.uPlain.value = B ? 0 : 1; if (!this.loop) u.uEnds.value.set(-2, L);
  }
}
