// The animals' hide: fine scales (or hair, or feathers) drawn by the graphics chip over the painted model, with a shallow relief that catches the light.
// It is laid on the animal as it was sculpted, from three sides, so that it stretches with the skin and has no seams. Low graphics go without.
import * as THREE from "../vendor/three.module.min.js";

const N = 256, maps = new Map();
// Cells of one size, no two the same shape, that repeat without a seam. Red: how high, green: each cell's own shade.
function scales(cells) {
  const d = new Uint8Array(N * N * 4), P = [], r = (() => { let s = 7919; return () => (s = s * 16807 % 2147483647) / 2147483647; })(); for (let i = 0; i < cells * cells; i++) P.push([r(), r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, t = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = P[(j + q + cells) % cells * cells + (i + p + cells) % cells], e = Math.hypot(i + p + 0.15 + c[0] * 0.7 - u, j + q + 0.15 + c[1] * 0.7 - v); if (e < a) { b = a; a = e; t = c[2]; } else if (e < b) b = e; }
    const k = (y * N + x) * 4, edge = Math.min(1, (b - a) / 0.34); d[k] = 255 * Math.sqrt(edge) * (1 - a * a * 0.35); d[k + 1] = 255 * t; d[k + 2] = 0; d[k + 3] = 255;
  } return d;
}
// Strands that lie along v: hair close to, vanes of feathers from further off.
function strands(cells) {
  const d = new Uint8Array(N * N * 4), r = (() => { let s = 104729; return () => (s = s * 16807 % 2147483647) / 2147483647; })(), C = Array.from({ length: cells * 5 }, () => [r(), r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0, t = 0; for (let row = 0; row < 5; row++) { const v = (y / N * 5 + 5 - row) % 5, u = (x / N * cells + row * 0.5 + 0.12 * Math.sin(y / N * 6.283 * 2 + row) + cells) % cells, i = Math.floor(u), c = C[row * cells + i]; if (v > 1.9) continue; const across = Math.abs(u - i - 0.5) * 2, len = 1.35 + c[0] * 0.5, k = v / len; if (k > 1 || across > 1 - k * k * 0.85) continue; const g = 0.35 + 0.65 * k + 0.12 * Math.sin((across * 9 + v * 14)) * (across > 0.08 ? 1 : -1); if (g > h) { h = g; t = c[2]; } }
    const q = (y * N + x) * 4; d[q] = 255 * Math.min(1, h); d[q + 1] = 255 * t; d[q + 2] = 0; d[q + 3] = 255;
  } return d;
}
function map(kind) {
  let t = maps.get(kind); if (t) return t; t = new THREE.DataTexture(kind === "feathers" ? strands(9) : kind === "coat" ? strands(44) : scales(18), N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; maps.set(kind, t); return t;
}

// hide: { kind: "scales" | "feathers" | "coat" (a horse's short hair, and the cloth, leather, skin and metal of whoever rides it, told apart by how rough they are), size: metres across one tile, relief: m, shade: how much one scale differs from the next, wet }
export function hideOf(hide, { low = false, envMap = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap, envMapIntensity: 0.55 }), U = { hurt: { value: 0 }, wet: { value: 0 }, glow: { value: 0.12 }, scaleMap: { value: low ? null : map(hide.kind) } }; m.name = "Hide"; m.userData.u = U;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vBind; varying vec3 vBindN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = position; vBindN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vBind; varying vec3 vBindN; uniform float hurt, wet, glow; uniform sampler2D scaleMap; float hideH = 0.0, torn = 0.0;
vec2 hideAt(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return texture2D(scaleMap, p.zy).rg * w.x + texture2D(scaleMap, p.xz).rg * w.y + texture2D(scaleMap, p.xy).rg * w.z; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
${low ? "" : `{ vec3 bn = normalize(vBindN), bp = vBind / float(${hide.size.toFixed(3)}); vec2 a = hideAt(bp, bn); vec2 b = hideAt(bp * 0.31 + 0.37, bn); ${hide.kind === "coat" ? "float skin = smoothstep(0.36, 0.42, vColor.a) * (1.0 - 0.75 * smoothstep(0.57, 0.62, vColor.a));" : "float skin = smoothstep(0.38, 0.6, vColor.a);"}
hideH = a.x * skin; diffuseColor.rgb *= mix(1.0, ${hide.kind === "coat" ? "(0.93 + 0.1 * a.x)" : "(0.72 + 0.34 * a.x)"} * (1.0 + (a.y - 0.5) * float(${hide.shade.toFixed(3)})) * ${hide.kind === "coat" ? "1.0" : "(0.9 + 0.2 * b.y)"}, skin);
torn = smoothstep(1.02 - hurt * 0.5, 1.1 - hurt * 0.5, b.y * 0.7 + a.y * 0.3 + 0.1 * b.x) * skin * step(0.02, hurt); diffuseColor.rgb = mix(diffuseColor.rgb, ${hide.kind === "coat" ? "vec3(0.2, 0.15, 0.1)" : "vec3(0.16, 0.018, 0.012)"} * (0.6 + 0.6 * a.x), torn * 0.85); }`}
${hide.toy ? `// Shirt check and diagonal twill in bind space, filtered at chase distance.
if(vColor.a>.925){
  vec2 uv=vec2(vBind.x+vBind.z*.68,vBind.y)*24.;
  vec2 fw=max(fwidth(uv),vec2(.001));
  vec2 line=1.-smoothstep(vec2(.043)-fw*.5,vec2(.043)+fw*.5,abs(fract(uv)-.5));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.041,.012),max(line.x,line.y)*(1.-smoothstep(.24,.85,max(fw.x,fw.y))));
}
${low ? "" : `if((vColor.a>.45 && vColor.a<.52) || vColor.a>.79){
  float u=dot(vBind,vec3(680.,740.,-620.));
  diffuseColor.rgb*=1.+.16*sin(u)*(1.-smoothstep(.9,3.,fwidth(u)));
}`}` : ""}
diffuseColor.rgb *= 1.0 - 0.35 * wet;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor *= vColor.a; roughnessFactor = mix(roughnessFactor, 0.3, max(${hide.kind === "coat" ? "0.0" : "torn * 0.7"}, wet * 0.75));`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${hide.kind === "coat" ? "metalnessFactor = 0.85 * smoothstep(0.1, 0.13, vColor.a) * (1.0 - smoothstep(0.17, 0.24, vColor.a)); roughnessFactor = mix(roughnessFactor, 0.34, metalnessFactor);" : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * smoothstep(0.045, 0.01, vColor.a) * glow * 5.0;`)      // (lamps: painted with no roughness at all)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
${low ? "" : `{ float fade = 1.0 - smoothstep(5.0, 15.0, length(vViewPosition)); if (fade > 0.0) { vec2 dh = vec2(dFdx(hideH), dFdy(hideH)) * float(${hide.relief.toFixed(4)}) * fade; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(abs(det) * normal - g); } }`}`);
  };
  m.customProgramCacheKey = () => "hide-" + hide.kind + hide.size + hide.relief + hide.shade + low + !!hide.toy; return m;
}
