// High graphics on a computer: the rooms of a heist (js/heist-inside.js). The lamps throw shadows, the walls, wood and metal have
// the marks of the real stuff (js/made-high.js), and a polished floor mirrors the room.
import * as THREE from "../vendor/three.module.min.js";
import { madeLook, MADE } from "./made-high.js";
import { Reflection, reflUniforms, REFL_GLSL } from "./reflect.js";

// How each room is dressed: wall, its bump (m) · how polished the floor is (0: not) · what the floor is made of
const DRESS = { bank: { wall: MADE.concrete, much: 0.3, floor: MADE.slab, polish: 1 }, museum: { wall: MADE.concrete, much: 0.35, floor: MADE.planks, polish: 0.8 }, truck: { wall: MADE.steel, much: 0.9, floor: MADE.tread, polish: 0 }, prison: { wall: MADE.steel, much: 0.8, floor: MADE.tread, polish: 0 } };

export class Rich {
  constructor(room, job) {
    this.room = room; const D = DRESS[job] || DRESS.bank, G = room.R.G; this.own = [];
    // the big flat things are walls, or the floor; what is built of parts is wood and metal
    const done = new Set(); G.traverse(o => { if (!o.isMesh || !o.material.isMeshStandardMaterial) return; const m = o.material; o.receiveShadow = !m.transparent; o.castShadow = !m.transparent && !/Plane|Shape/.test(o.geometry.type); if (done.has(m) || m.transparent) return; done.add(m);
      if (o.geometry.type === "PlaneGeometry") { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, flat = b.max.y - b.min.y < 0.01; if (flat && o.position.y < 0.01) this._floor(o, D); else if (!m.map || o.geometry.parameters.width > 3) madeLook(m, { layer: D.wall, much: D.much, bump: D.wall === MADE.steel ? 0.003 : 0.01 }); return; }
      madeLook(m, m.metalness > 0.3 ? { layer: MADE.steel, wide: 1.3, much: 0.45, bump: 0.002 } : { layer: MADE.slab, wide: 1.4, much: 0.22, bump: 0.0006 }); });
    // one lamp in three throws shadows: a cone of light in place of most of what it gave all round
    const lamps = room.R.lamps.filter(l => l.intensity > (job === "prison" ? 3 : 20) && l !== room.red && l !== room.blue).slice(0, 2); for (const l of lamps) { const s = new THREE.SpotLight(l.color, l.intensity * 1.5, l.distance * 1.2, 1.2, 0.8, 1.7); s.position.copy(l.position); s.target.position.set(l.position.x, 0, l.position.z); s.castShadow = true; s.shadow.mapSize.setScalar(1024); s.shadow.camera.near = 0.3; s.shadow.camera.far = 9; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; s.shadow.radius = 4; l.intensity *= 0.5; G.add(s, s.target); this.own.push(s); }
    for (const a of room.all) a.group.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = !o.material.transparent; });
  }
  _floor(o, D) {
    const m = o.material; madeLook(m, { layer: D.floor, much: D.polish ? 0.35 : 0.9, bump: D.polish ? 0.001 : 0.004 }); if (!D.polish) return; this.floor = o;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey; m.customProgramCacheKey = () => key.call(m) + "-polished"; m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); reflUniforms(sh.uniforms);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + REFL_GLSL).replace("#include <opaque_fragment>", `
        if (uReflOn > 0.5) { vec3 V = normalize(cameraPosition - vMadeW); float away = length(cameraPosition - vMadeW), nv = clamp(V.y, 0.0, 1.0), F = 0.05 + 0.55 * pow(1.0 - nv, 3.0), q = 0.0022 * (1.0 + (1.0 - mdH) * 2.0) / (0.3 + 0.1 * away); vec3 c = vec3(0.0); float w = 0.0;
          for (int i = -2; i <= 2; i++) for (int j = -1; j <= 1; j++) { float k = 1.0 / (1.0 + float(i * i) * 0.35 + float(j * j)); c += k * min(rhRefl(vMadeW, vec2(float(j), float(i) * 1.6) * q), vec3(3.0)); w += k; }
          outgoingLight = mix(outgoingLight, c / w, F * ${D.polish.toFixed(2)} * (1.0 - clamp(roughnessFactor - 0.25, 0.0, 0.6))); }
        #include <opaque_fragment>`); };
  }
  before(r, cam) { if (!this.floor) return; this.mirror ||= new Reflection(r); cam.updateMatrixWorld(); this.mirror.render(this.room.scene, cam, 0, [this.floor]); }
  after() { if (this.mirror) this.mirror.off(); }
  dispose() { if (this.mirror) this.mirror.dispose(); for (const s of this.own) s.dispose(); }
}
