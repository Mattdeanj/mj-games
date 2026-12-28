// Pools and creeks on High graphics: clear at the edge and closing over with depth, a true mirror that sharpens toward the far
// side, ripples in four sizes, the sun glittering on them, and rings spreading from tires that stand in it.
// Put over the usual water material (js/scenery.js buildWater), whose wandering shoreline and foam it keeps.
import * as THREE from "../vendor/three.module.min.js";
import { SHINE } from "./shine.js";

const HEAD = `
uniform vec4 uTires[4]; uniform float uStir; uniform vec3 uSunDir, uSunLit;
vec2 rhWave(vec2 p, float near) {
  vec2 n = (texture2D(uBump, p * 0.041 + uTime * vec2(0.011, 0.007)).ba - 0.5) * 0.5 + (texture2D(uBump, p * vec2(0.13, 0.11) - uTime * vec2(0.013, 0.019)).ba - 0.5) * 0.42;
  n += ((texture2D(uBump, p * 0.37 + uTime * vec2(-0.035, 0.024)).ba - 0.5) * 0.36 + (texture2D(uBump, p * 1.07 + uTime * vec2(0.05, 0.062)).ba - 0.5) * 0.2) * near;
  return n;
}
vec2 rhRings(vec3 w) { vec2 n = vec2(0.0); for (int i = 0; i < 4; i++) { if (uTires[i].y > w.y) continue; vec2 d = w.xz - uTires[i].xz; float l = length(d) + 1e-3; n += d / l * sin(l * 11.0 - uTime * 10.0) * exp(-l * 0.75) * smoothstep(0.1, 0.5, l); } return n * uStir; }
`;
export function highWater(mat, sun) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r); sh.uniforms.uTires = SHINE.wheels; sh.uniforms.uStir = SHINE.stir; sh.uniforms.uSunDir = { value: sun.dir }; sh.uniforms.uSunLit = { value: sun.color };
    let f = sh.fragmentShader; const i = f.indexOf("{ // the far bank standing in the water"), j = f.indexOf("#include <opaque_fragment>");
    f = f.slice(0, i) + `{
      vec3 V = normalize(cameraPosition - vWp); float dist = length(cameraPosition - vWp), near = 1.0 - smoothstep(12.0, 55.0, dist);
      vec2 w = rhWave(vWp.xz, near), g = rhRings(vWp); vec3 N = normalize(vec3(w.x * 0.32 + g.x * 0.4, 1.0, w.y * 0.32 + g.y * 0.4));
      float nv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
      // how much water the eye looks through: more at a slant, and toward the middle
      float deepK = clamp(1.0 - rhEdge * rhEdge, 0.0, 1.0), seen = 1.0 - exp(-deepK * 3.4 / max(V.y, 0.3)), rim = smoothstep(1.0, 0.95, rhEdge);
      vec3 light = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, body = mix(uShallow, diffuse, smoothstep(0.1, 0.8, deepK)) * dot(light, vec3(0.6)) / max(dot(diffuseColor.rgb, vec3(0.6)), 0.02) * 0.55;
      vec3 mirror = uReflOn > 0.5 ? rhRefl(vWp, (N.xz * vec2(1.0, 0.6)) * mix(0.22, 0.05, smoothstep(4.0, 60.0, dist))) : mix(uBank, fogColor, 0.75);
      vec3 H = normalize(V + uSunDir); float glit = pow(max(dot(normalize(vec3(N.x * 1.6, 1.0, N.z * 1.6)), H), 0.0), 900.0) * (0.2 + 0.8 * F) * 26.0;
      float a = 1.0 - (1.0 - seen) * (1.0 - F); vec3 col = (body * seen * (1.0 - F) + mirror * F + uSunLit * glit * 0.35) / max(a, 0.03);
      float froth = rhFoam * smoothstep(0.42, 0.62, texture2D(uBump, vWp.xz * 0.8 + uTime * vec2(0.02, 0.013)).b) * (0.4 + 0.6 * smoothstep(0.7, 0.98, rhEdge));
      outgoingLight = mix(col, vec3(0.8) * dot(light, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.02), froth * 0.45); diffuseColor.a = max(a, froth * 0.45) * rim; }\n` + f.slice(j);
    sh.fragmentShader = f.replace("float rhEdge = 0.0, rhFoam = 0.0;", "float rhEdge = 0.0, rhFoam = 0.0;\n" + HEAD);
  };
  mat.customProgramCacheKey = () => "water-high"; mat.needsUpdate = true;
}
