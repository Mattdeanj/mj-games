// Light on its way to the eye (High graphics only), worked out from the finished frame at half size before the last pass:
//   air     sunlight caught by the air itself: beams between the trees, the shadow a hill throws through the haze, and at
//           night the cones of your own headlights. The line of sight is walked in steps, and each step asks the sun's
//           shadow pictures (js/sun-cascade.js) whether the sun reaches it.
//   bounce  light that comes off one thing and lands on the next: a sunlit road under a rig's doors, green under a tree.
//   eye     how bright the picture is as a whole, followed slowly, as an eye or a camera does going in and out of a wood.
// js/post.js lays all three over the picture. The first two are the dear ones: the dial in js/pace.js turns them off first.
import * as THREE from "../vendor/three.module.min.js";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const SEE = `uniform sampler2D tDepth; uniform vec2 nf, proj; varying vec2 vUv;
float lin(vec2 uv){ float d = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * nf.x * nf.y / (nf.y + nf.x - d * (nf.y - nf.x)); }
float rhDots(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
`;
const FAR = 320;      // m the line of sight is walked
const LAMPS = 2;

export class Air {
  constructor() {
    const rt = n => { const t = new THREE.WebGLRenderTarget(n || 4, n || 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); return t; };
    this.a = rt(); this.b = rt(); this.c = rt(); this.eyes = [rt(1), rt(1)]; this.n = 0; this.on = 1; this._eye = 0;
    const view = () => ({ tDepth: { value: null }, nf: { value: new THREE.Vector2(0.3, 90000) }, proj: { value: new THREE.Vector2(1, 1) } });
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: VERT, fragmentShader });
    const m4 = () => [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()], v3 = () => Array.from({ length: LAMPS }, () => new THREE.Vector3());
    this.air = mat(Object.assign(view(), { s0: { value: null }, s1: { value: null }, s2: { value: null }, sm: { value: m4() }, eye: { value: new THREE.Vector3() }, rot: { value: new THREE.Matrix3() }, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, floorY: { value: 0 }, thick: { value: 1 },
      lp: { value: v3() }, ld: { value: v3() }, lc: { value: v3() }, lk: { value: new THREE.Vector2() } }), SEE + `
      #include <packing>
      uniform sampler2D s0, s1, s2; uniform mat4 sm[3]; uniform vec3 eye, sun, sunC; uniform mat3 rot; uniform float floorY, thick;
      uniform vec3 lp[${LAMPS}], ld[${LAMPS}], lc[${LAMPS}]; uniform vec2 lk;
      bool held(vec4 q){ return max(abs(q.x - 0.5), abs(q.y - 0.5)) < 0.49; }
      float lit(vec3 p){
        vec4 q = sm[0] * vec4(p, 1.0); if (held(q)) return step(q.z - 0.0006, unpackRGBAToDepth(texture2D(s0, q.xy)));
        q = sm[1] * vec4(p, 1.0); if (held(q)) return step(q.z - 0.0006, unpackRGBAToDepth(texture2D(s1, q.xy)));
        q = sm[2] * vec4(p, 1.0); if (held(q)) return step(q.z - 0.0008, unpackRGBAToDepth(texture2D(s2, q.xy)));
        return 1.0; }
      void main(){
        float z = lin(vUv); vec3 v = rot * vec3((vUv * 2.0 - 1.0) / proj, -1.0); float k = length(v), far = min(z * k, ${FAR.toFixed(1)}); vec3 d = v / k;
        // air throws most light on, a little aside: it glows toward the sun and is nearly clear with the sun behind you
        float c = dot(d, sun), g = 0.72, ph = 0.16 + 0.84 * 0.482 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
        float n = rhDots(), t = 0.0, got = 0.0, all = 0.0, was = 0.0; vec3 lamp = vec3(0.0);
        for (int i = 0; i < 28; i++) {      // short steps near to, long ones far off
          float f = (float(i) + n) / 28.0; t = far * f * f * 0.75 + far * f * 0.25; float dt = t - was; was = t; if (dt <= 0.0) continue;
          vec3 p = eye + d * t; float dens = exp(-max(p.y - floorY, 0.0) / 55.0);
          all += dens * dt; if (sunC.r + sunC.g > 0.02) got += lit(p) * dens * dt;
          for (int j = 0; j < ${LAMPS}; j++) { if (lk[j] <= 0.0) continue; vec3 q = p - lp[j]; float l = max(length(q), 0.35), a = dot(q / l, ld[j]); lamp += lc[j] * smoothstep(lk[j], mix(lk[j], 1.0, 0.75), a) / (1.0 + l * l * 0.05) * exp(-l * 0.03) * dt; }
        }
        // out in the open, where nothing breaks the light up, it would only be a veil: a third of it there
        got *= mix(0.3, 1.0, smoothstep(0.0, 0.35, 1.0 - got / max(all, 0.001)));
        gl_FragColor = vec4(min(sunC * got * ph * 0.0011 * thick * (z > 8000.0 ? 0.4 : 1.0) + lamp * 0.016 * thick, vec3(6.0)), min(z, 9000.0)); }`);
    this.bounce = mat(Object.assign(view(), { t: { value: null }, px: { value: new THREE.Vector2() } }), SEE + `uniform sampler2D t; uniform vec2 px;
      vec3 at(vec2 uv){ return vec3((uv * 2.0 - 1.0) / proj, -1.0) * lin(uv); }
      void main(){
        vec3 P = at(vUv); float z = -P.z; if (z > 260.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, min(z, 9000.0)); return; }
        vec3 l = P - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - P, d = P - at(vUv - vec2(0.0, px.y)), u = at(vUv + vec2(0.0, px.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)), s = vec3(0.0); float ang = 6.2832 * rhDots();
        for (int i = 0; i < 14; i++) {
          float f = (float(i) + 0.5) / 14.0, R = mix(0.25, 5.0, f * f) * (1.0 + z * 0.015), a = ang + float(i) * 2.3999632;
          vec2 q = vUv + clamp(vec2(cos(a), sin(a)) * R * proj * 0.5 / z, vec2(-0.3), vec2(0.3)); if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
          vec3 v = at(q) - P; float L = length(v); s += clamp(texture2D(t, q).rgb, vec3(0.0), vec3(3.0)) * max(dot(v, N) / max(L, 1e-3) - 0.08, 0.0) * smoothstep(R * 2.6, R * 0.6, L); }
        gl_FragColor = vec4(s / 14.0, z); }`);
    this.soft = mat({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){ vec4 c = texture2D(t, vUv); vec3 s = c.rgb; float w = 1.0; for (int i = -5; i <= 5; i++) { if (i == 0) continue; vec4 e = texture2D(t, vUv + px * float(i)); float k = exp(-float(i * i) * 0.06) * max(0.0, 1.0 - abs(e.a - c.a) / (0.08 * c.a + 0.1)); s += e.rgb * k; w += k; } gl_FragColor = vec4(s / w, c.a); }`);
    // sixty-four looks over the picture, the middle and lower part counting most; then a step toward it from where the eye was
    this.look = mat({ t: { value: null }, was: { value: null }, rate: { value: 1 }, top: { value: 1.4 } }, `uniform sampler2D t, was; uniform float rate, top; varying vec2 vUv;
      void main(){ float s = 0.0, w = 0.0; for (int i = 0; i < 64; i++) { vec2 q = (vec2(float(i % 8), float(i / 8)) + 0.5) / 8.0, e = q - vec2(0.5, 0.42); float k = exp(-dot(e, e) * 5.0); s += log(clamp(dot(texture2D(t, q).rgb, vec3(0.299, 0.587, 0.114)), 0.004, 4.0)) * k; w += k; }
        float want = clamp(pow(0.3 / exp(s / w), 0.38), 0.72, top); gl_FragColor = vec4(mix(texture2D(was, vec2(0.5)).r, want, rate), exp(s / w), 0.0, 1.0); }`);
  }
  size(w, h) { const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1); for (const t of [this.a, this.b, this.c]) t.setSize(a, b); }
  _view(m, depth, camera) { const u = m.uniforms, e = camera.projectionMatrix.elements; u.tDepth.value = depth; u.nf.value.set(camera.near, camera.far); u.proj.value.set(e[0], e[5]); return u; }
  // pass(material, target): the finishing pass's own way to draw a full screen. S: what js/game.js knows of the light:
  // { suns: the cascade's lights, dir, col, floor, thick, lamps: [SpotLight] }
  render(pass, rt, camera, S) {
    const w = this.a.width, h = this.a.height, s = this.soft.uniforms, out = { air: null, bounce: null, eye: null };
    const smooth = to => { s.t.value = to.texture; s.px.value.set(1 / w, 0); pass(this.soft, this.b); s.t.value = this.b.texture; s.px.value.set(0, 1 / h); pass(this.soft, to); return to.texture; };
    const maps = S && S.suns && S.suns.map(L => L.shadow.map && L.shadow.map.texture);
    if (this.on && maps && maps.every(Boolean)) {
      const u = this._view(this.air, rt.depthTexture, camera); u.s0.value = maps[0]; u.s1.value = maps[1]; u.s2.value = maps[2]; S.suns.forEach((L, i) => u.sm.value[i].copy(L.shadow.matrix));
      u.eye.value.copy(camera.position); u.rot.value.setFromMatrix4(camera.matrixWorld); u.sun.value.copy(S.dir); u.sunC.value.copy(S.col); u.floorY.value = S.floor; u.thick.value = S.thick; u.lk.value.set(0, 0);
      (S.lamps || []).slice(0, LAMPS).forEach((L, i) => { if (!L.visible) return; u.lp.value[i].copy(L.position); u.ld.value[i].copy(L.target.position).sub(L.position).normalize(); const p = Math.min(1, L.intensity / 300); u.lc.value[i].set(L.color.r * p, L.color.g * p, L.color.b * p); u.lk.value.setComponent(i, Math.cos(Math.min(L.angle, 0.62))); });
      pass(this.air, this.a); out.air = smooth(this.a);
      const b = this._view(this.bounce, rt.depthTexture, camera); b.t.value = rt.texture; b.px.value.set(1 / w, 1 / h); pass(this.bounce, this.c); out.bounce = smooth(this.c);
    }
    const now = performance.now(), dt = (now - this._eye) / 1000, l = this.look.uniforms, to = this.eyes[this.n ^= 1]; l.t.value = rt.texture; l.was.value = this.eyes[this.n ^ 1].texture; l.top.value = S && S.night ? 1.08 : 1.4;
    l.rate.value = !this._eye || dt > 1.5 ? 1 : 1 - Math.exp(-dt * 1.6); this._eye = now; pass(this.look, to); out.eye = to.texture; return out;
  }
  dispose() { for (const t of [this.a, this.b, this.c, ...this.eyes, this.air, this.bounce, this.soft, this.look]) t.dispose(); }
}
