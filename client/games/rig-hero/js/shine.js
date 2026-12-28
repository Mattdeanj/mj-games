// Rigs up close on High graphics (js/quality.js): paint, glass, chrome and lamps mirror the land the rig is driving
// through, drawn again round it a side at a time, in place of a sky picture or a photo studio. Paint is a coat of metal
// flake under clear lacquer; glass shows more reflection the flatter you look along it. The other levels have none of it.
import * as THREE from "../vendor/three.module.min.js";

const SIZE = 256, TOP = Math.log2(SIZE);
const BLANK = new THREE.CubeTexture();
// `on`: rigs dressed from now on get the High finish (js/grime.js asks, once a material). `tex`: the world round the rig.
export const SHINE = { on: false, tex: { value: BLANK }, ready: { value: 0 }, stir: { value: 0 }, wheels: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, body: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4(1, 2, 0, 0) } };

// How much of the sky the rig shuts out from the ground under it (0 to 1): all but dark between the tires, darkest
// where they touch, soft past the bumpers, and gone when it is in the air. For the ground and the paved roads.
export const UNDER_GLSL = `
uniform vec4 uTires[4]; uniform mat4 uUnderInv; uniform vec4 uUnderBox;
float rhUnder(vec3 w) {
  vec3 q = (uUnderInv * vec4(w, 1.0)).xyz; if (uUnderBox.z < 0.5 || dot(q, q) > 64.0) return 0.0;
  float gap = clamp(uUnderBox.w - q.y, 0.05, 6.0), soft = 0.16 + gap * 0.75; vec2 e = abs(q.xz) - uUnderBox.xy;
  float a = 0.74 * smoothstep(soft, -soft, e.x) * smoothstep(soft, -soft, e.y) / (1.0 + gap * gap * 0.35);
  for (int i = 0; i < 4; i++) { vec3 d = w - uTires[i].xyz; float r = uTires[i].w; a = 1.0 - (1.0 - a) * (1.0 - 0.66 * exp(-dot(d, d) / (r * r * 0.32))); }
  return a;
}
`;
export const underUniforms = u => { u.uTires = SHINE.wheels; u.uUnderInv = SHINE.body; u.uUnderBox = SHINE.box; };

// ---------------------------------------------------------------- the picture of the land around
export class Surround {
  constructor(renderer) {
    this.r = renderer; this.face = 0; this.full = false;
    this.rt = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cube = new THREE.CubeCamera(0.3, 900, this.rt); this.cube.coordinateSystem = renderer.coordinateSystem; this.cube.updateCoordinateSystem();
  }
  // Where the rig stands, for the shade under it
  under(veh, root) {
    veh.wheels.forEach((w, i) => { if (i < 4) SHINE.wheels.value[i].set(w.cx, w.cy - veh.r, w.cz, veh.r); });
    SHINE.stir.value = Math.min(1, Math.hypot(veh.v[0], veh.v[2]) / 2.5 + Math.max(...veh.wheels.map(w => Math.min(1, w.spin))) * 0.5);      // how hard it is stirring the water it stands in
    const m = veh.m, p = veh.p; SHINE.body.value.set(m[0], m[3], m[6], p[0], m[1], m[4], m[7], p[1], m[2], m[5], m[8], p[2], 0, 0, 0, 1).invert();
    const w = veh.wheels[0]; SHINE.box.value.set(veh.halfTrack + 0.08, veh.L * 0.5 + 0.55, root.visible ? 1 : 0, w.cy - p[1]);
  }
  // One side a frame, all six the first time. `hide`: what must not be seen in it (the rig itself, its dust, the driving aids).
  // `plants`: the forest, whose near trees go in as their far shapes.
  update(scene, p, hide, plants) {
    const r = this.r, was = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, shown = hide.map(o => o.visible), thin = [];
    SHINE.tex.value = BLANK; SHINE.ready.value = 0;      // (a picture cannot be read while it is drawn)
    for (const o of hide) o.visible = false;
    if (plants) for (const k in plants.geo) { const g = plants.geo[k], t = g.userData.thin; if (t) { thin.push(g); g.setDrawRange(t[0], t[1]); } }
    this.cube.position.set(p[0] + 0.0137, p[1] + 0.75, p[2] + 0.0171);      // (never exactly over a line of the ground's grid, as on the arena's start: its corners would lie edge-on to four of the six sides, and come out as garbage)
    this.cube.updateMatrixWorld(true); r.shadowMap.autoUpdate = false;
    for (let n = this.full ? 1 : 6; n > 0; n--) { r.setRenderTarget(this.rt, this.face); r.clear(); r.render(scene, this.cube.children[this.face]); this.face = (this.face + 1) % 6; }
    this.full = true; r.setRenderTarget(was); r.shadowMap.autoUpdate = auto; hide.forEach((o, i) => { o.visible = shown[i]; });
    for (const g of thin) g.setDrawRange(0, g.userData.thin[0]);
    SHINE.tex.value = this.rt.texture; SHINE.ready.value = 1;
  }
  dispose() { this.rt.dispose(); SHINE.tex.value = BLANK; SHINE.ready.value = 0; SHINE.box.value.z = 0; }
}

// ---------------------------------------------------------------- the materials
const GLSL = `
uniform samplerCube uAround; uniform float uAroundOn;
varying vec3 vFlake;
float rhFl(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 rhFlakes(vec3 p) { p = floor(p); return vec3(rhFl(p), rhFl(p + 17.0), rhFl(p + 43.0)) - 0.5; }
// the land around as a surface this rough mirrors it
vec3 rhAround(vec3 viewDir, vec3 n, float rough) {
  vec3 d = inverseTransformDirection(normalize(mix(reflect(-viewDir, n), n, rough * rough)), viewMatrix);
  vec3 c = textureLod(uAround, d, ${TOP.toFixed(1)} * rough * (1.7 - 0.7 * rough) * 0.92).rgb;
  return clamp(c, vec3(0.0), vec3(24.0));
}
`;
const PAINT = { Paint: 1 };
export function shine(m) {
  if (!m.isMeshStandardMaterial || m._shine) return; m._shine = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), paint = !!PAINT[m.name], glass = m.transparent && !m.emissiveMap;
  m.envMap = null; m.envMapIntensity = 1;
  if (paint) {
    m.metalness = Math.max(m.metalness, 0.5); m.roughness = 0.36;
    if ("clearcoat" in m) { m.clearcoat = 1; m.clearcoatRoughness = 0.035; }
  } else if (m.name === "Chrome" || m.name === "Reflector") m.roughness = Math.min(m.roughness, 0.06);
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    if (sh.fragmentShader.includes("uAround")) return;
    sh.uniforms.uAround = SHINE.tex; sh.uniforms.uAroundOn = SHINE.ready;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFlake;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlake = position * length(modelMatrix[0].xyz);");
    const maps = THREE.ShaderChunk.lights_fragment_maps
      .replace("radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );", "radiance += uAroundOn > 0.5 ? rhAround( geometryViewDir, geometryNormal, material.roughness ) : getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );")
      .replace("clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );", "clearcoatRadiance += uAroundOn > 0.5 ? 1.9 * rhAround( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) : getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );");
    let f = sh.fragmentShader.replace("#include <common>", "#include <common>" + GLSL).replace("#include <lights_fragment_maps>", maps)
      // a flat panel turned just so throws the whole sun back: bright, but still paint
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular /= 1.0 + reflectedLight.directSpecular / " + (paint ? "2.2" : "1.6") + ";\n#ifdef USE_CLEARCOAT\nclearcoatSpecularDirect /= 1.0 + clearcoatSpecularDirect / 6.0;\n#endif");
    if (paint) f = f.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ // flakes a millimetre across, or as large as the eye can tell apart from here
  float w = max(length(fwidth(vFlake)) * 900.0, 1.0), l = log2(w), s = 900.0 / exp2(floor(l));
  vec3 j = mix(rhFlakes(vFlake * s), rhFlakes(vFlake * s * 0.5), fract(l)); normal = normalize(normal + j * 0.12 / (1.0 + l * 0.5));
  float nv = saturate(dot(nonPerturbedNormal, normalize(vViewPosition))); diffuseColor.rgb *= mix(0.6, 1.12, nv * nv) * (1.0 + j.x * 0.25 / (1.0 + l)); }`);
    if (glass) f = f.replace("#include <opaque_fragment>", `{ // what glass mirrors does not fade with how clear it is
  float nv = saturate(dot(normal, normalize(vViewPosition))), F = 0.04 + 0.96 * pow(1.0 - nv, 5.0); vec3 spec = totalSpecular;
#ifdef USE_CLEARCOAT
  spec += (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat;
#endif
  float a = diffuseColor.a, b = clamp(a + (1.0 - a) * max(F, 0.12), 0.0, 1.0); outgoingLight = ((outgoingLight - spec) * a + spec) / max(b, 0.05); diffuseColor.a = b; }
#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key() + "|shine" + (paint ? "p" : glass ? "g" : "");
  m.needsUpdate = true;
}
