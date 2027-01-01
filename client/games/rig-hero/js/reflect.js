// True reflections on water and wet ground (not on Low): the scene drawn a second time, at half size, from where
// the camera would be if it were mirrored in the water's surface. Pools, puddles and rain-wet road then show the real
// banks, trees, sky and rig upside down in them instead of a tint of the sky's colour.
//
// One mirror at a time: the level of the nearest pool, or of the ground under the rig where it is puddles and wet road
// that shine. The game asks for it only while there is something wet near enough to show it (`Reflection.render`),
// so a dry trail pays nothing. The shaders that use it read `REFL` (js/terrain-view.js, `buildWater` in js/scenery.js).
import * as THREE from "../vendor/three.module.min.js";

const BLANK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); BLANK.needsUpdate = true;
// the picture, the matrix that finds a point of the world in it, and whether it is there this frame
export const REFL = { tex: { value: BLANK }, mat: { value: new THREE.Matrix4() }, on: { value: 0 } };
export const REFL_GLSL = "uniform sampler2D uReflTex;\nuniform mat4 uReflMat;\nuniform float uReflOn;\nvec3 rhRefl(vec3 wp, vec2 bend){ vec4 c = uReflMat * vec4(wp, 1.0); return texture2D(uReflTex, clamp(c.xy / max(c.w, 0.0001) + bend, 0.003, 0.997)).rgb; }\n";
export function reflUniforms(u) { u.uReflTex = REFL.tex; u.uReflMat = REFL.mat; u.uReflOn = REFL.on; }

export class Reflection {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera();
    this._n = new THREE.Vector3(0, 1, 0); this._p = new THREE.Vector3(); this._v = new THREE.Vector3(); this._t = new THREE.Vector3(); this._rot = new THREE.Matrix4();
    this._plane = new THREE.Plane(); this._clip = new THREE.Vector4(); this._q = new THREE.Vector4(); this._size = new THREE.Vector2();
    this._last = { on: false, level: 0, w: 0, h: 0, zoom: 0, p: new THREE.Vector3(), x: 0, y: 0, z: 0 };      // the last mirrored view; on: it may serve once more
  }
  off() { REFL.on.value = 0; REFL.tex.value = BLANK; }
  // Draw the mirrored view for a surface at height `level`. `hide`: things not to draw in it (the water itself).
  render(scene, camera, level, hide = []) {
    const r = this.r, n = this._n, cp = this._v.setFromMatrixPosition(camera.matrixWorld);
    if (cp.y - level < 0.15) return this.off();      // at or under the surface: nothing to mirror
    const s = r.getDrawingBufferSize(this._size), w = Math.max(2, s.x >> 1), h = Math.max(2, s.y >> 1);
    // The mirrored scene costs as much as the scene. A picture from the frame before, found by the matrix it was drawn with,
    // is the same picture to the eye, so it serves for one more frame unless the view has jumped or swung since.
    const L = this._last, f = camera.matrixWorld.elements;
    if (L.on && REFL.on.value && Math.abs(L.level - level) < 0.02 && L.w === w && L.h === h && L.zoom === camera.projectionMatrix.elements[5] && L.p.distanceToSquared(cp) < 0.36 && L.x * f[8] + L.y * f[9] + L.z * f[10] > 0.9998) { L.on = false; return; }
    L.on = true; L.level = level; L.w = w; L.h = h; L.zoom = camera.projectionMatrix.elements[5]; L.p.copy(cp); L.x = f[8]; L.y = f[9]; L.z = f[10];
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    // the camera's place, the point it looks at and its up, each mirrored in the surface
    const P = this._p.set(cp.x, level, cp.z), V = this.cam, rot = this._rot.extractRotation(camera.matrixWorld);
    const view = P.clone().sub(cp).reflect(n).negate().add(P);
    const look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(cp), target = P.clone().sub(look).reflect(n).negate().add(P);
    V.position.copy(view); V.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); V.lookAt(target);
    V.near = camera.near; V.far = camera.far; V.updateMatrixWorld(); V.projectionMatrix.copy(camera.projectionMatrix); V.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    REFL.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(V.projectionMatrix).multiply(V.matrixWorldInverse);
    // nothing below the surface is drawn: the near side of what the mirrored camera sees is the surface itself
    const pl = this._plane.setFromNormalAndCoplanarPoint(n, this._t.set(0, level + 0.03, 0)).applyMatrix4(V.matrixWorldInverse), c = this._clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = V.projectionMatrix.elements, q = this._q;
    q.x = (Math.sign(c.x) + e[8]) / e[0]; q.y = (Math.sign(c.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
    c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1 - 0.003; e[14] = c.w;
    // the picture cannot be read while it is being drawn, and the sun's shadow picture from this frame serves again
    REFL.on.value = 0; REFL.tex.value = BLANK;
    const shown = hide.map(o => o.visible); for (const o of hide) o.visible = false;
    const auto = r.shadowMap.autoUpdate, was = r.getRenderTarget(); r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, V); r.setRenderTarget(was);
    r.shadowMap.autoUpdate = auto; hide.forEach((o, i) => { o.visible = shown[i]; });
    REFL.tex.value = this.rt.texture; REFL.on.value = 1;
  }
  dispose() { this.off(); this.rt.dispose(); }
}
