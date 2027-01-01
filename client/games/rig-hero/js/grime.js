// Dirt that sticks to a rig: mud thrown up from the wheels, dust that settles in dry country, and a wet shine after water.
// It is painted on by the rig's own materials, low on the body first, so it works on any rig model without changing it.
import * as THREE from "../vendor/three.module.min.js";
import { SURFACES, MUD } from "./surfaces.js";
import { SHINE, shine } from "./shine.js";

const NOISE = "float grH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\nfloat grN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(grH(i), grH(i + vec3(1,0,0)), f.x), mix(grH(i + vec3(0,1,0)), grH(i + vec3(1,1,0)), f.x), f.y), mix(mix(grH(i + vec3(0,0,1)), grH(i + vec3(1,0,1)), f.x), mix(grH(i + vec3(0,1,1)), grH(i + vec3(1,1,1)), f.x), f.y), f.z); }";

export class Grime {
  constructor(model, veh, mudColor, dustColor) {
    this.root = model.root; this.frame = model.body || model.root; this.veh = veh; this.mud = 0; this.dust = 0; this.wet = 0; this.seen = new WeakSet(); this.scanT = 0; this.box = null;
    this.u = { amt: { value: new THREE.Vector3() }, inv: { value: new THREE.Matrix4() }, span: { value: new THREE.Vector2(0, 1) }, mud: { value: new THREE.Color(mudColor[0], mudColor[1], mudColor[2]) }, dust: { value: new THREE.Color(dustColor[0], dustColor[1], dustColor[2]) } };
  }
  _patch(m) {
    if (this.seen.has(m) || !m.color || m.isMeshBasicMaterial || m.isShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial) return;
    this.seen.add(m); if (SHINE.on) shine(m);      // High graphics
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), u = this.u, glass = m.transparent ? 0.45 : 1;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      if (sh.vertexShader.indexOf("uGrimeInv") >= 0) return;      // a material built on another that is already dirty
      sh.uniforms.uGrime = u.amt; sh.uniforms.uGrimeInv = u.inv; sh.uniforms.uGrimeSpan = u.span; sh.uniforms.uGrimeMud = u.mud; sh.uniforms.uGrimeDust = u.dust;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uGrimeInv;\nvarying vec3 vGp;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 gw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ngw = instanceMatrix * gw;\n#endif\nvGp = (uGrimeInv * (modelMatrix * gw)).xyz; }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uGrime;\nuniform vec2 uGrimeSpan;\nuniform vec3 uGrimeMud;\nuniform vec3 uGrimeDust;\nvarying vec3 vGp;\n" + NOISE)
        .replace("#include <color_fragment>", `#include <color_fragment>
        float grA = 0.0, grW = 0.0;
        {
          float gh = clamp((vGp.y - uGrimeSpan.x) * uGrimeSpan.y, 0.0, 1.0);
          float gn = grN(vGp * 3.1) * 0.55 + grN(vGp * 9.0) * 0.3 + grN(vGp * 27.0) * 0.15;
          // mud is thick at the sills and thins to spatter higher up; dust lies everywhere, heavier low down
          float mudA = clamp(uGrime.x * 1.7 * smoothstep(0.35 + uGrime.x * 0.5, 0.0, gh + (gn - 0.5) * 0.45), 0.0, 1.0) * ${glass.toFixed(2)};
          float dustA = uGrime.y * (0.3 + 0.7 * gn) * (1.0 - 0.45 * gh) * 0.8 * ${glass.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, uGrimeDust, dustA);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGrimeMud * (0.75 + 0.5 * gn), mudA);
          grA = max(mudA, dustA); grW = uGrime.z * smoothstep(1.0, 0.2, gh) * (1.0 - grA * 0.5);
          diffuseColor.rgb *= 1.0 - 0.16 * grW;
        }`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.96, grA), 0.12, grW * 0.6);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - grA;")
        .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - grA;\n#endif");
    };
    m.customProgramCacheKey = () => key() + "|grime" + glass;
    m.needsUpdate = true;
  }
  _scan() {
    const inv = new THREE.Matrix4().copy(this.frame.matrixWorld).invert(), box = new THREE.Box3(), b = new THREE.Box3(), mm = new THREE.Matrix4();
    this.root.traverse(o => {
      if (!o.isMesh || !o.material || o.isSkinnedMesh && !o.userData.rig) return;      // the driver stays clean
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) this._patch(m);
      if (!this.box && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)); if (isFinite(b.min.y) && b.max.y - b.min.y < 6) box.union(b); }
    });
    if (!this.box && !box.isEmpty()) { this.box = box; this.u.span.value.set(box.min.y, 1 / Math.max(0.5, box.max.y - box.min.y)); }
  }
  // dt seconds of driving; rain keeps everything wet and washes the dust off
  // body: what stands in for the rig when it is drawn from far off (js/rival-far.js)
  update(dt, rain, body = null) {
    const v = this.veh; let mud = 0, dust = 0;
    for (const w of v.wheels) {
      if (!w.contact) continue;
      const go = w.spin * 1.2 + Math.abs(w.vl) * 0.35;
      if (w.surf === MUD && !w.board) mud += go * 0.028; else if (w.clog > 0.4) mud += go * 0.006 * w.clog;
      if (w.water < 0.02 && w.wet < 0.3) dust += SURFACES[w.surf].dust * Math.abs(w.vl) * 0.0011;
    }
    const wade = v.wade || 0;
    this.mud = Math.max(0, Math.min(1, this.mud + mud * dt - wade * 0.22 * dt - (rain ? 0.004 * dt : 0)));
    this.dust = Math.max(0, Math.min(1, this.dust + (rain ? -0.05 : dust) * dt - wade * 0.5 * dt));
    this.wet = rain || wade > 0.08 ? Math.min(1, this.wet + (rain ? 0.3 : 2 + wade * 4) * dt) : Math.max(0, this.wet - 0.035 * dt);
    this.u.amt.value.set(this.mud, this.dust, this.wet);
    if (!body) this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 1.5; this.root.updateMatrixWorld(); this._scan(); }
    this.u.inv.value.copy((body || this.frame).matrixWorld).invert();
  }
}
