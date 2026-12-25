// The finishing pass on each frame: shade in creases and under things, a glow around bright light, warm haze toward
// the sun in the distance, and a touch of contrast. Medium quality skips the crease shading, low skips all of it.
import * as THREE from "../vendor/three.module.min.js";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export class Post {
  constructor(renderer, quality, sunDir, sunCol, hazeCol) {
    this.r = renderer; this.ao = quality === "high";
    const type = THREE.HalfFloatType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples: renderer.capabilities.isWebGL2 && quality === "high" && renderer.getContextAttributes().antialias ? 4 : 0 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4); this.rt.depthTexture.type = THREE.UnsignedIntType;
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.b1 = small(); this.b2 = small();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    // bright parts only, then blurred sideways and up and down
    this.bright = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: "uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int i = -2; i <= 2; i++) { vec3 s = min(texture2D(t, vUv + vec2(float(i) * px.x * 2.0, 0.0)).rgb, vec3(8.0)); c += max(s - 1.15, 0.0) * (i == 0 ? 0.3 : abs(float(i)) < 1.5 ? 0.22 : 0.13); } gl_FragColor = vec4(c, 1.0); }" });
    this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: "uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int i = -3; i <= 3; i++) { float w = i == 0 ? 0.22 : abs(float(i)) < 1.5 ? 0.18 : abs(float(i)) < 2.5 ? 0.13 : 0.08; c += texture2D(t, vUv + px * float(i) * 1.6).rgb * w; } gl_FragColor = vec4(c, 1.0); }" });
    // with no smoothing from the graphics chip (a phone or tablet is given none), edges are smoothed here: where the picture
    // steps sharply from light to dark, it is blended a little way along the edge
    const defs = this.ao ? { RH_AO: 1 } : {}; if (!this.rt.samples) defs.RH_FXAA = 1;
    this.final = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: defs,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(0.3, 90000) }, proj: { value: new THREE.Vector2(1, 1) }, camRot: { value: new THREE.Matrix3() }, sunDir: { value: sunDir.clone() }, sunCol: { value: sunCol.clone() }, hazeCol: { value: hazeCol.clone() } },
      vertexShader: VERT,
      fragmentShader: `uniform sampler2D tColor, tDepth, tBloom; uniform vec2 px, nf, proj; uniform mat3 camRot; uniform vec3 sunDir, sunCol, hazeCol; varying vec2 vUv;
        #include <common>
        float lin(vec2 uv){ float d = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }
        #ifdef RH_FXAA
        vec3 tk(vec2 uv){ vec3 x = min(texture2D(tColor, uv).rgb, vec3(16.0)); return x / (1.0 + x); }
        float lm(vec3 x){ return dot(x, vec3(0.299, 0.587, 0.114)); }
        vec3 smoothed(vec2 uv){
          vec3 cM = tk(uv), cNW = tk(uv + vec2(-0.5, -0.5) * px), cNE = tk(uv + vec2(0.5, -0.5) * px), cSW = tk(uv + vec2(-0.5, 0.5) * px), cSE = tk(uv + vec2(0.5, 0.5) * px);
          float lM = lm(cM), lNW = lm(cNW), lNE = lm(cNE), lSW = lm(cSW), lSE = lm(cSE);
          float lo = min(lM, min(min(lNW, lNE), min(lSW, lSE))), hi = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
          vec3 o = cM;
          if (hi - lo > max(0.03, hi * 0.11)) {
            vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
            dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078)), -8.0, 8.0) * px;
            vec3 a = 0.5 * (tk(uv + dir * (1.0 / 3.0 - 0.5)) + tk(uv + dir * (2.0 / 3.0 - 0.5)));
            vec3 b = a * 0.5 + 0.25 * (tk(uv - dir * 0.5) + tk(uv + dir * 0.5));
            float lB = lm(b); o = lB < lo || lB > hi ? a : b;
          }
          return o / max(1.0 - o, vec3(0.0588));
        }
        #endif
        void main(){
          #ifdef RH_FXAA
          vec3 c = smoothed(vUv);
          #else
          vec3 c = texture2D(tColor, vUv).rgb;
          #endif
          float z = lin(vUv);
          #ifdef RH_AO
          if (z < 140.0) {
            // creases: where the ground on both sides of a spot is nearer than the spot itself
            float rad = clamp(0.55 * proj.y / z, 0.004, 0.06), o = 0.0, a = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
            for (int i = 0; i < 4; i++) { float an = a + float(i) * 0.785, rr = rad * (0.4 + 0.2 * float(i)); vec2 off = vec2(cos(an), sin(an) * px.y / px.x * (px.x / px.y)) * rr; off.x *= px.x / px.y;
              float za = lin(vUv + off), zb = lin(vUv - off), cur = (2.0 * z - za - zb), reach = max(abs(z - za), abs(z - zb));
              o += clamp(cur / (0.035 * z + 0.05), 0.0, 1.0) * smoothstep(1.6, 0.3, reach); }
            c *= 1.0 - 0.5 * (o / 4.0) * smoothstep(140.0, 60.0, z);
          }
          #endif
          if (z < nf.y * 0.5) {
            // far ground picks up the colour of the air, warmer toward the sun
            vec3 dir = normalize(camRot * vec3((vUv * 2.0 - 1.0) / proj, -1.0));
            float hz = 1.0 - exp(-z * 0.00022), s = pow(max(dot(dir, sunDir), 0.0), 6.0);
            c = mix(c, hazeCol * 0.75 + sunCol * s * 0.35, hz * 0.55);
          }
          c += texture2D(tBloom, vUv).rgb * 0.55;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // a little more contrast and colour, darker toward the corners
          vec3 g = gl_FragColor.rgb; g = mix(g, g * g * (3.0 - 2.0 * g), 0.15); float l = dot(g, vec3(0.299, 0.587, 0.114)); g = mix(vec3(l), g, 1.1);
          vec2 q = vUv - 0.5; g *= 1.0 - dot(q, q) * 0.22;
          gl_FragColor.rgb = g;
        }` });
  }
  size(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.rt.setSize(w, h); const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2); this.b1.setSize(bw, bh); this.b2.setSize(bw, bh);
    this.final.uniforms.px.value.set(1 / w, 1 / h);
  }
  render(scene, camera) {
    const r = this.r, s = r.getDrawingBufferSize(this._s || (this._s = new THREE.Vector2())); this.size(s.x, s.y);
    r.setRenderTarget(this.rt); r.render(scene, camera);
    const pass = (mat, to) => { this.quad.material = mat; r.setRenderTarget(to); r.render(this.scene, this.cam); };
    this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / this.b1.width, 0); pass(this.bright, this.b1);
    this.blur.uniforms.t.value = this.b1.texture; this.blur.uniforms.px.value.set(0, 1 / this.b1.height); pass(this.blur, this.b2);
    this.blur.uniforms.t.value = this.b2.texture; this.blur.uniforms.px.value.set(1 / this.b1.width, 0); pass(this.blur, this.b1);
    const u = this.final.uniforms; u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture; u.tBloom.value = this.b1.texture;
    u.nf.value.set(camera.near, camera.far); u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.camRot.value.setFromMatrix4(camera.matrixWorld);
    pass(this.final, null);
  }
  dispose() { this.rt.dispose(); this.b1.dispose(); this.b2.dispose(); this.bright.dispose(); this.blur.dispose(); this.final.dispose(); this.quad.geometry.dispose(); }
}
