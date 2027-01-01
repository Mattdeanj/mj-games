// The finishing pass on each frame: shade in creases and under things, a glow around bright light, warm haze toward
// the sun in the distance, mist lying in the valleys, shafts of light where the sun is in view, a streaking of the
// picture's edges at speed, and a touch of contrast. Low skips all of it.
// `fx` is set by the game each frame: mist (0 to 1) and the height of the valley floor, shafts (0 to 1), speed (0 to 1).
import * as THREE from "../vendor/three.module.min.js";
import { AO } from "./ao.js";
import { Air } from "./air-high.js";
import { SHINE } from "./shine.js";

const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export class Post {
  // The day's light in the air: another time of day or weather (Game.setHour).
  hour(sunDir, sunCol, hazeCol) { const U = this.final.uniforms; U.sunDir.value.copy(sunDir); U.sunCol.value.copy(sunCol); U.hazeCol.value.copy(hazeCol); }
  constructor(renderer, quality, sunDir, sunCol, hazeCol) {
    this.r = renderer; this.ao = quality !== "low" && quality !== "high"; this.shade = quality === "high" ? new AO() : null; this.air = this.shade ? new Air() : null; this.light = null;      // creases: read in the finishing pass itself, or on High worked out properly first
    const type = THREE.HalfFloatType;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type, samples: renderer.capabilities.isWebGL2 && quality !== "low" && renderer.getContextAttributes().antialias ? 4 : 0 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4); this.rt.depthTexture.type = THREE.UnsignedIntType;
    const small = () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.b1 = small(); this.b2 = small(); this.g1 = small(); this.wide = this.shade ? [small(), small(), small(), small()] : null;      // (High: the glow spreads in three sizes)
    this.fx = { mist: 0, floor: 0, shafts: 0, speed: 0 }; this._sun = sunDir; this._v = new THREE.Vector3();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    // bright parts only, then blurred sideways and up and down
    this.bright = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: "uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int i = -2; i <= 2; i++) { vec3 s = min(texture2D(t, vUv + vec2(float(i) * px.x * 2.0, 0.0)).rgb, vec3(8.0)); c += max(s - 1.15, 0.0) * (i == 0 ? 0.3 : abs(float(i)) < 1.5 ? 0.22 : 0.13); } gl_FragColor = vec4(c, 1.0); }" });
    this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VERT,
      fragmentShader: "uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.0); for (int i = -3; i <= 3; i++) { float w = i == 0 ? 0.22 : abs(float(i)) < 1.5 ? 0.18 : abs(float(i)) < 2.5 ? 0.13 : 0.08; c += texture2D(t, vUv + px * float(i) * 1.6).rgb * w; } gl_FragColor = vec4(c, 1.0); }" });
    // shafts of sunlight: at each spot, how much open sky lies between it and the sun on the screen
    this.shaft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tDepth: { value: null }, sun: { value: new THREE.Vector2() }, asp: { value: 1 } }, vertexShader: VERT,
      fragmentShader: "uniform sampler2D tDepth; uniform vec2 sun; uniform float asp; varying vec2 vUv; void main(){ vec2 d = (sun - vUv) / 14.0; float a = 0.0, n = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453); vec2 p = vUv + d * n; for (int i = 0; i < 14; i++) { vec2 q = (p - sun) * vec2(asp, 1.0); a += step(0.99999, texture2D(tDepth, p).x) * exp(-dot(q, q) * 5.0) * (1.0 - float(i) / 20.0); p += d; } gl_FragColor = vec4(vec3(a / 14.0), 1.0); }" });
    // with no smoothing from the graphics chip (a phone or tablet is given none), edges are smoothed here: where the picture
    // steps sharply from light to dark, it is blended a little way along the edge
    const defs = this.ao ? { RH_AO: 1 } : {}; if (this.shade) defs.RH_SHADE = 1, defs.RH_AIR = 1; if (!this.rt.samples || this.shade) defs.RH_FXAA = 1; if (this.shade && !still) defs.RH_BLUR = 1;      // (on High as well as the chip's own smoothing: glints and thin wires)
    this.final = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: defs,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tShaft: { value: null }, tShade: { value: null }, tAir: { value: null }, tBounce: { value: null }, tEye: { value: null }, tWide1: { value: null }, tWide2: { value: null }, uAir: { value: 0 }, camPos: { value: new THREE.Vector3() }, fx: { value: new THREE.Vector4() }, mistY: { value: 0 }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2(0.3, 90000) }, proj: { value: new THREE.Vector2(1, 1) }, camRot: { value: new THREE.Matrix3() }, sunDir: { value: sunDir.clone() }, sunCol: { value: sunCol.clone() }, hazeCol: { value: hazeCol.clone() }, back: { value: new THREE.Matrix4() }, uShut: { value: 0 }, uUnderInv: SHINE.body, uUnderBox: SHINE.box },
      vertexShader: VERT,
      fragmentShader: `uniform sampler2D tColor, tDepth, tBloom, tShaft, tShade; uniform vec3 camPos; uniform vec4 fx; uniform float mistY; uniform vec2 px, nf, proj; uniform mat3 camRot; uniform vec3 sunDir, sunCol, hazeCol; varying vec2 vUv;
        #ifdef RH_AIR
        uniform sampler2D tAir, tBounce, tEye, tWide1, tWide2; uniform float uAir;
        #endif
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
        #ifdef RH_BLUR
        // motion blur, as a camera's open shutter gives it: each spot is smeared along the way it crossed the picture. The rig you
        // follow stands still in the picture and stays sharp, and nothing is smeared across it or out of it.
        uniform mat4 back, uUnderInv; uniform vec4 uUnderBox; uniform float uShut;
        vec3 ground(vec2 uv, float z){ return camPos + camRot * (vec3((uv * 2.0 - 1.0) / proj, -1.0) * z); }
        bool rig(vec3 w){ vec3 q = (uUnderInv * vec4(w, 1.0)).xyz; return uUnderBox.z > 0.5 && abs(q.x) < uUnderBox.x + 0.35 && abs(q.z) < uUnderBox.y + 0.3 && q.y > uUnderBox.w - 0.28 && q.y < 2.4; }
        vec3 smeared(vec2 uv, vec3 c, float z){
          vec3 w = ground(uv, min(z, 4000.0)); if (rig(w)) return c;
          vec4 p = back * vec4(w, 1.0); if (p.w < 0.1) return c;
          vec2 v = (uv - (p.xy / p.w * 0.5 + 0.5)) * uShut; float l = length(v); if (l < px.y * 1.5) return c; v *= min(l, 0.045) / l;
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, k = 1.0; vec3 s = min(c, vec3(16.0));
          for (int i = 0; i < 9; i++) { vec2 q = uv + v * ((float(i) + n) / 8.0 - 0.5); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || rig(ground(q, lin(q)))) continue; s += min(texture2D(tColor, q).rgb, vec3(16.0)); k += 1.0; }
          return s / k; }
        #endif
        void main(){
          #ifdef RH_FXAA
          vec3 c = smoothed(vUv);
          #else
          vec3 c = texture2D(tColor, vUv).rgb;
          #endif
          float z = lin(vUv);
          #ifdef RH_BLUR
          if (uShut > 0.0) c = smeared(vUv, c, z);
          #endif
          // at speed the edges of the picture streak toward its middle (fx.z; nothing is read when it is 0)
          if (fx.z > 0.01) { vec2 q = vUv - 0.5; float k = fx.z * smoothstep(0.08, 0.5, dot(q, q) * 1.6) * smoothstep(4.0, 14.0, z);
            if (k > 0.004) { vec2 st = -q * k * 0.035; c = (c * 2.0 + min(texture2D(tColor, vUv + st).rgb, vec3(16.0)) + min(texture2D(tColor, vUv + st * 2.0).rgb, vec3(16.0)) + min(texture2D(tColor, vUv + st * 3.0).rgb, vec3(16.0))) / 5.0; } }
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
          #ifdef RH_SHADE
          // full on ground the sky alone lights, less where the sun is on it (sunlight reaches into a crease), and a little
          // of the surface's own colour bounces back into the dark
          { float a = texture2D(tShade, vUv).r, lum = dot(c, vec3(0.299, 0.587, 0.114)); a = mix(a, 1.0, 0.45 * smoothstep(0.35, 1.4, lum)); vec3 tint = c / max(max(c.r, max(c.g, c.b)), 0.001);
            c *= mix(vec3(a), vec3(1.0), (1.0 - a) * 0.35 * tint);
            // and light off whatever stands next to it, most of it seen where the sun does not reach
            if (uAir > 0.0) c += texture2D(tBounce, vUv).rgb * mix(vec3(0.35), tint, 0.7) * uAir * 0.75 * (1.0 - 0.75 * smoothstep(0.25, 1.1, lum)); }
          #endif
          if (z < nf.y * 0.5) {
            // far ground picks up the colour of the air, warmer toward the sun
            vec3 dir = normalize(camRot * vec3((vUv * 2.0 - 1.0) / proj, -1.0));
            float hz = 1.0 - exp(-z * 0.00022), s = pow(max(dot(dir, sunDir), 0.0), 6.0);
            c = mix(c, hazeCol * 0.75 + sunCol * s * 0.35, hz * 0.55);
            // mist lies in the low ground: thick at the valley floor and thinning with height, so a far slope fades into
            // it from the bottom up and ridges stand out of it one behind the other
            if (fx.x > 0.0) { vec3 ray = camRot * vec3((vUv * 2.0 - 1.0) / proj, -1.0) * z; float ha = max(camPos.y - mistY, 0.0) / 70.0, hb = max(camPos.y + ray.y - mistY, 0.0) / 70.0, dh = hb - ha;
              float dens = abs(dh) > 0.001 ? (exp(-ha) - exp(-hb)) / dh : exp(-ha);
              float m = 1.0 - exp(-length(ray) * dens * 0.0011 * fx.x);
              c = mix(c, hazeCol * 0.85 + sunCol * (0.06 + s * 0.3), m * 0.8); }
          }
          #ifdef RH_AIR
          if (uAir > 0.0) { vec3 air = texture2D(tAir, vUv).rgb; c = c * exp(-dot(air, vec3(0.35))) + air * uAir; }
          #endif
          if (fx.y > 0.0) c += sunCol * texture2D(tShaft, vUv).r * fx.y;
          #ifdef RH_AIR
          c += texture2D(tBloom, vUv).rgb * 0.36 + texture2D(tWide1, vUv).rgb * 0.12 + texture2D(tWide2, vUv).rgb * 0.06;
          c *= texture2D(tEye, vec2(0.5)).r;
          #else
          c += texture2D(tBloom, vUv).rgb * 0.55;
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // a little more contrast and colour, darker toward the corners
          vec3 g = gl_FragColor.rgb; g = mix(g, g * g * (3.0 - 2.0 * g), 0.15); float l = dot(g, vec3(0.299, 0.587, 0.114)); g = mix(vec3(l), g, 1.1);
          #ifdef RH_AIR
          g = mix(vec3(l), g, 1.05) * mix(vec3(0.965, 0.995, 1.05), vec3(1.025, 1.0, 0.955), smoothstep(0.05, 0.75, l));      // cool in the shade, warm in the sun
          #endif
          vec2 q = vUv - 0.5; g *= 1.0 - dot(q, q) * 0.22;
          gl_FragColor.rgb = g;
        }` });
  }
  size(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.rt.setSize(w, h); const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2); this.b1.setSize(bw, bh); this.b2.setSize(bw, bh); this.g1.setSize(bw, bh); if (this.shade) { this.shade.size(w, h); this.air.size(w, h); this.wide.forEach((t, i) => t.setSize(Math.max(2, w >> (i < 2 ? 3 : 5)), Math.max(2, h >> (i < 2 ? 3 : 5)))); }
    this.final.uniforms.px.value.set(1 / w, 1 / h);
  }
  // Its own shaders asked for ahead of the first picture (js/game.js, `_ask`)
  ask() { for (const [mat, to] of [[this.bright, this.b1], [this.blur, this.b1], [this.shaft, this.b2], [this.final, null]]) { this.quad.material = mat; this.r.setRenderTarget(to); this.r.compile(this.scene, this.cam); } }
  render(scene, camera) {
    const r = this.r, s = r.getDrawingBufferSize(this._s || (this._s = new THREE.Vector2())); this.size(s.x, s.y);
    r.setRenderTarget(this.rt); r.render(scene, camera);
    const pass = (mat, to) => { this.quad.material = mat; r.setRenderTarget(to); r.render(this.scene, this.cam); };
    if (this.shade) this.final.uniforms.tShade.value = this.shade.render(pass, this.rt.depthTexture, camera);
    this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / this.b1.width, 0); pass(this.bright, this.b1);
    this.blur.uniforms.t.value = this.b1.texture; this.blur.uniforms.px.value.set(0, 1 / this.b1.height); pass(this.blur, this.b2);
    this.blur.uniforms.t.value = this.b2.texture; this.blur.uniforms.px.value.set(1 / this.b1.width, 0); pass(this.blur, this.b1);
    if (this.air) {
      const u = this.final.uniforms, W = this.wide, soft = (from, x, y, to) => { this.blur.uniforms.t.value = from.texture; this.blur.uniforms.px.value.set(x, y); pass(this.blur, to); };
      soft(this.b1, 0, 1 / W[0].height, W[1]); soft(W[1], 1 / W[0].width, 0, W[0]); soft(W[0], 0, 1 / W[2].height, W[3]); soft(W[3], 1 / W[2].width, 0, W[2]); u.tWide1.value = W[0].texture; u.tWide2.value = W[2].texture;
      const A = this.air.render(pass, this.rt, camera, this.light); u.tEye.value = A.eye; u.tAir.value = A.air; u.tBounce.value = A.bounce; u.uAir.value = A.air ? 1 : 0;
    }
    // the sun's place on the screen; shafts only when it is in front and near enough to the view to light it
    const u0 = this.final.uniforms, v = this._v.copy(camera.position).addScaledVector(this._sun, 1000).project(camera), ahead = this._sun.dot(camera.getWorldDirection(this._d || (this._d = new THREE.Vector3())));
    const shafts = ahead > 0.2 && Math.abs(v.x) < 1.6 && Math.abs(v.y) < 1.6 ? this.fx.shafts * Math.min(1, (ahead - 0.2) * 3) * Math.min(1, (1.6 - Math.max(Math.abs(v.x), Math.abs(v.y))) * 2.5) : 0;
    if (shafts > 0.01) {
      const S = this.shaft.uniforms; S.tDepth.value = this.rt.depthTexture; S.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); S.asp.value = this.w / this.h; pass(this.shaft, this.b2);
      this.blur.uniforms.t.value = this.b2.texture; this.blur.uniforms.px.value.set(1 / this.b1.width, 1 / this.b1.height); pass(this.blur, this.g1); u0.tShaft.value = this.g1.texture;
    }
    if (this.shade && !still) {
      // how the last picture saw the world, and how long the shutter stood open against the time between the two (1/110 s:
      // the same smear at 60 pictures a second as at 120). Not after a cut, a long wait, or with the camera all but standing.
      const now = performance.now(), dt = (now - (this._t || 0)) / 1000, was = this._was || (this._was = { m: new THREE.Matrix4(), p: camera.position.clone() }), gone = was.p.distanceTo(camera.position);
      u0.uShut.value = this.shut !== undefined ? this.shut : dt > 0.0005 && dt < 0.1 && gone < dt * 120 + 0.2 ? Math.min(1, 1 / 110 / dt) : 0; u0.back.value.copy(was.m);
      was.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); was.p.copy(camera.position); this._t = now;
    }
    u0.fx.value.set(this.fx.mist, shafts > 0.01 ? shafts * (this.shade ? 0.45 : 1) : 0, this.shade ? 0 : this.fx.speed, 0); u0.mistY.value = this.fx.floor; u0.camPos.value.copy(camera.position);
    const u = this.final.uniforms; u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture; u.tBloom.value = this.b1.texture;
    u.nf.value.set(camera.near, camera.far); u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.camRot.value.setFromMatrix4(camera.matrixWorld);
    pass(this.final, null);
  }
  dispose() { if (this.shade) { this.shade.dispose(); this.air.dispose(); this.wide.forEach(t => t.dispose()); } this.rt.dispose(); this.b1.dispose(); this.b2.dispose(); this.g1.dispose(); this.shaft.dispose(); this.bright.dispose(); this.blur.dispose(); this.final.dispose(); this.quad.geometry.dispose(); }
}
