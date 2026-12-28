// The shade things give each other where they meet (High graphics only): under a bush, in the joint of two boulders, round
// a tyre on the ground, up inside a wheel arch. Worked out at half size from how far away everything on the screen is:
// a spot is darker the more of what is round it stands above its own surface. Smoothed across each surface but not over
// its edges, then used by the finishing pass (js/post.js).
import * as THREE from "../vendor/three.module.min.js";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DEPTH = "uniform sampler2D tDepth; uniform vec2 nf, proj; varying vec2 vUv; float lin(vec2 uv){ float d = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }\n";
export class AO {
  constructor() {
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = rt(); this.b = rt();
    const u = () => ({ tDepth: { value: null }, nf: { value: new THREE.Vector2(0.3, 90000) }, proj: { value: new THREE.Vector2(1, 1) }, px: { value: new THREE.Vector2() } });
    this.find = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: u(), vertexShader: VERT, fragmentShader: DEPTH + `uniform vec2 px;
      vec3 at(vec2 uv){ return vec3((uv * 2.0 - 1.0) / proj, -1.0) * lin(uv); }
      void main(){
        vec3 P = at(vUv); float z = -P.z; if (z > 420.0) { gl_FragColor = vec4(1.0, 420.0, 0.0, 1.0); return; }
        // which way the surface faces, from the nearer neighbour on each side so an edge is not bent round its corner
        vec3 l = P - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - P, d = P - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t));
        float ang = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), o = 0.0, w = 0.0;
        // sixteen looks on a spiral: the inner ones for contact (a hand's breadth), the outer ones for hollows (a few metres)
        for (int i = 0; i < 16; i++) {
          float f = (float(i) + 0.5) / 16.0, R = mix(0.12, 3.2, f * f) * (1.0 + z * 0.012), a = ang + float(i) * 2.3999632;
          vec2 off = vec2(cos(a), sin(a)) * R * proj * 0.5 / z; if (abs(off.y) < px.y * 1.5) off *= px.y * 1.5 / max(abs(off.y), px.y * 0.5);
          vec2 q = vUv + clamp(off, vec2(-0.2), vec2(0.2)); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
          vec3 v = at(q) - P; float L = length(v), up = dot(v, N) / max(L, 1e-4);
          o += clamp(up * 1.25 - 0.12, 0.0, 1.0) * smoothstep(R * 2.4, R * 0.7, L); w += 1.0; }
        float s = 1.0 - o / max(w, 1.0) * 1.7; gl_FragColor = vec4(mix(clamp(s, 0.0, 1.0), 1.0, smoothstep(220.0, 420.0, z)), z, 0.0, 1.0);
      }` });
    this.soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT, fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){ vec2 c = texture2D(t, vUv).rg; float s = c.r, w = 1.0; for (int i = -4; i <= 4; i++) { if (i == 0) continue; vec2 e = texture2D(t, vUv + px * float(i)).rg; float k = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(e.g - c.g) / (0.04 * c.g + 0.05)); s += e.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }` });
  }
  size(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); this.a.setSize(a, b); this.b.setSize(a, b); }
  // pass(material, target): the finishing pass's own way to draw a full screen; depth: the frame's depth picture
  render(pass, depth, camera) {
    const u = this.find.uniforms, s = this.soft.uniforms, w = this.a.width, h = this.a.height;
    u.tDepth.value = depth; u.nf.value.set(camera.near, camera.far); u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.px.value.set(1 / w, 1 / h); pass(this.find, this.a);
    s.t.value = this.a.texture; s.px.value.set(1 / w, 0); pass(this.soft, this.b); s.t.value = this.b.texture; s.px.value.set(0, 1 / h); pass(this.soft, this.a);
    return this.a.texture;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.find.dispose(); this.soft.dispose(); }
}
