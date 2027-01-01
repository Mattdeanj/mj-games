// Night wheeling. Night never comes by itself: the driver switches it on (Night in the pause menu, or 0; Game.setNight) and off again.
// At night the sun becomes a dim moon, the stars come out, and the rig's own lamps are what the trail is seen by:
// every rig has its headlights, and the Trail Lights gear card adds a roof light bar that reaches far down the trail,
// ditch lights that fill in to both sides, and rock lights that light the ground around the tyres.
import * as THREE from "../vendor/three.module.min.js";

// What each lamp is: colour, candela, reach in metres, cone half angle, soft edge.
// `fade` is how fast it dies away with distance (2 is a bare bulb; a reflector that throws a beam fades slower).
export const HEAD = { color: 0xfff0d2, power: 260, reach: 60, cone: 0.5, soft: 0.7, fade: 1.5 };
export const BAR = { color: 0xeaf2ff, power: 700, reach: 190, cone: 0.42, soft: 0.6, fade: 1.2 };
export const DITCH = { color: 0xf4f6ff, power: 130, reach: 48, cone: 1.25, soft: 0.5, fade: 1.3 };
export const ROCK = { color: 0xffc98a, power: 30, reach: 7.5 };
const MOON = 0.15, AMB = 0.4;                 // how much of the day's sun and sky light is left
const SIGN = 0.3, DUST = 0.3;                 // the same for painted signs, and for dust, which are drawn unlit
const LAMP_DAY = 0.25, LAMP_NIGHT = 3;        // how bright the Trail Lights' lenses are (material TrailLamp, gear-looks.js)

function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }

export class Night {
  constructor(game) {
    this.g = game; this.on = false; this.lights = null; this.dark = false; this.dim = 1; this.beam = 1; this._seen = new WeakMap();      // dark: the rig's lamps are out though it is night, dim: how much brighter the moon is than it is elsewhere, and beam: how much stronger the headlights are (js/hunted.js)
    game.markers?.signs?.configure(game);
  }
  get hasKit() { const g = this.g; return g.gear.has("trail-lights") && !g.pod; }

  // What the day looks like, to put back when the night ends. Taken again when another time of day or weather is picked.
  _keepDay() {
    const g = this.g, scene = g.scene, sky = g.sky, U = sky.dome.material.uniforms, L = g.view.light, hemi = scene.children.find(o => o.isHemisphereLight);
    const P = g.post ? g.post.final.uniforms : null;
    this.day = { hemi, sun: sky.sunFull || sky.sun.intensity, sunC: sky.sun.color.clone(), hk: hemi ? hemi.intensity : 0, w: U.uW.value.clone(), z: U.uZ.value.clone(), h: U.uH.value.clone(), s: U.uS.value.clone(), fog: scene.fog.color.clone(),
      lc: L.sunCol.value.clone(), ls: L.sky.value.clone(), env: scene.environment, pc: P ? P.sunCol.value.clone() : null, ph: P ? P.hazeCol.value.clone() : null };
  }
  _build() {
    const g = this.g, scene = g.scene; this._keepDay();
    const R = rnd(99), sp = []; for (let i = 0; i < 700; i++) { const a = R() * 6.2832, e = Math.asin(0.05 + R() * 0.95), r = 800; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false })); this.stars.visible = false; this.stars.frustumCulled = false; scene.add(this.stars);
    // The lamps. None casts a shadow (the sun's shadow map is the only one a phone can afford). On low graphics the
    // ditch lights and rock lights glow on the rig but put no light of their own on the ground.
    const spot = S => { const l = new THREE.SpotLight(S.color, S.power, S.reach, S.cone, S.soft, S.fade); l.visible = false; scene.add(l, l.target); return l; };
    const low = g.settings.quality === "low";
    this.lights = { head: spot(HEAD), bar: spot(BAR), ditch: low ? null : spot(DITCH), rock: low ? null : new THREE.PointLight(ROCK.color, ROCK.power, ROCK.reach, 1.6) };
    if (this.lights.rock) { this.lights.rock.visible = false; scene.add(this.lights.rock); }
  }
  // The same sky, with its lights turned down: what paint and glass reflect at night.
  _env() {
    const g = this.g, pm = new THREE.PMREMGenerator(g.renderer), s = new THREE.Scene(); s.add(g.sky.dome.clone());
    const t = this._envRT = pm.fromScene(s, 0.02); pm.dispose(); return t.texture;
  }

  // The day has changed under the night: change() alters the sky by day's light, and a night that was on comes back over it.
  over(change) { const on = this.on; if (on) this.set(false, true); change(); if (this.env) { this._envRT.dispose(); this.env = null; } if (this.lights) this._keepDay(); if (on) this.set(true, true); }

  set(on, quiet) {
    on = !!on; const g = this.g; if (on === this.on) return;
    if (!this.lights) this._build();
    const D = this.day, sky = g.sky, scene = g.scene, U = sky.dome.material.uniforms, L = g.view.light, c = h => new THREE.Color(h);
    this.on = on;
    sky.sun.intensity = D.sun * (on ? MOON * this.dim : 1); sky.sun.color.copy(on ? c("#9db4ff") : D.sunC); if (D.hemi) D.hemi.intensity = D.hk * (on ? AMB * this.dim : 1);
    U.uW.value.copy(on ? c("#1b2233") : D.w); U.uZ.value.copy(on ? c("#04060d") : D.z); U.uH.value.copy(on ? c("#141b2e") : D.h); U.uS.value.copy(on ? D.s.clone().multiplyScalar(0.1) : D.s);
    scene.fog.color.copy(on ? c("#0b101b") : D.fog); L.sunCol.value.copy(on ? D.lc.clone().multiplyScalar(0.14) : D.lc); L.sky.value.copy(on ? D.ls.clone().multiplyScalar(0.25) : D.ls);
    if (g.post) { const P = g.post.final.uniforms; P.sunCol.value.copy(on ? D.pc.clone().multiplyScalar(0.05) : D.pc); P.hazeCol.value.copy(on ? c("#0b101b") : D.ph); }
    if (on && !this.env) this.env = this._env();
    scene.environment = on ? this.env : D.env;
    // painted signs and banners make no light of their own: at night they are as dim as the rest until a lamp finds them
    if (on) { this.signs = []; scene.traverse(o => { const mt = o.material; if (mt && mt.isMeshBasicMaterial && mt.map && !mt.userData.lit && !mt.transparent && !this.signs.some(q => q[0] === mt)) { this.signs.push([mt, mt.color.clone()]); mt.color.multiplyScalar(SIGN); } }); }
    else if (this.signs) { for (const [mt, c0] of this.signs) mt.color.copy(c0); this.signs = null; }
    // dust, spray, rain and snow are drawn unlit: at night they show only as much as the rig's lamps would catch
    if (g.parts && g.parts.mat.uniforms.uLit) g.parts.mat.uniforms.uLit.value = on ? DUST : 1;
    if (g.fall && g.fall.mat && g.fall.mat.color) { if (!D.fall) D.fall = g.fall.mat.color.clone(); g.fall.mat.color.copy(D.fall).multiplyScalar(on ? 0.45 : 1); }
    this.stars.visible = on; this.update(); if (g.city) g.city.hour(g.sky, on);      // windows, lamps and screens of a city come on
    if (!quiet) g.hud.say(on ? (this.hasKit ? "Night. Headlights and trail lights are on." : "Night. Your headlights are on. The Trail Lights gear card lights far more.") : "Day.", 4);
  }

  // Every frame: the lamps ride with the rig. Its axes come from the physics, so a rebuilt model (a change of rig or
  // gear on the trail) needs nothing done here but finding its lenses again.
  update() {
    if (!this.lights) return;
    const g = this.g, v = g.veh, m = v.m, p = v.p, K = this.lights, on = this.on && !this.dark, kit = on && this.hasKit;
    // light the lenses, on this rig and on every rig in the convoy (looked for again when a model is rebuilt or joins)
    const seen = this._seen;
    for (const r of [g.model, ...g.rigs().map(q => q.model)]) {
      if (!r || seen.get(r) === on) continue; seen.set(r, on);
      r.root.traverse(o => { if (o.material && o.material.name === "TrailLamp") o.material.emissiveIntensity = on ? LAMP_NIGHT : LAMP_DAY; });
    }
    K.head.visible = on; K.head.intensity = HEAD.power * this.beam; K.bar.visible = kit; if (K.ditch) K.ditch.visible = kit; if (K.rock) K.rock.visible = kit;
    if (this.on) this.stars.position.copy(g.camera.position);
    if (!on) return;
    // forward, up and where the nose is
    const fx = -m[6], fy = -m[7], fz = -m[8], ux = m[3], uy = m[4], uz = m[5], rig = v.rig || g.rig, nose = (v.a || 1.4) + (rig.fo || 0.8), top = Math.max(0.5, (rig.roof || 1.8) - (v.cgH || 0.8));
    const put = (l, ahead, up, aimAhead, aimUp) => {
      l.position.set(p[0] + fx * ahead + ux * up, p[1] + fy * ahead + uy * up, p[2] + fz * ahead + uz * up);
      l.target.position.set(p[0] + fx * aimAhead + ux * aimUp, p[1] + fy * aimAhead + uy * aimUp, p[2] + fz * aimAhead + uz * aimUp);
    };
    put(K.head, nose - 0.15, (rig.hood || 1.05) - 0.2 - (v.cgH || 0.8), nose + 26, -1.1);              // dipped: the beam meets the ground about 25 m out
    if (!kit) return;
    put(K.bar, 0.2, top + 0.12, 70, -1.2);                         // from the roof, nearly level
    if (K.ditch) put(K.ditch, nose - 0.9, 0.5, nose + 14, 0);    // low and very wide: the ground to both sides of the nose
    if (K.rock) { const d = Math.max(0.1, (v.cgH || 0.8) - 0.45); K.rock.position.set(p[0] - ux * d, p[1] - uy * d, p[2] - uz * d); }      // under the belly
  }

  dispose() {
    if (!this.lights) return;
    if (this.on) this.set(false, true);
    for (const l of Object.values(this.lights)) if (l) { l.removeFromParent(); if (l.target) l.target.removeFromParent(); l.dispose(); }
    this.stars.geometry.dispose(); this.stars.material.dispose(); this.stars.removeFromParent(); if (this.env) this._envRT.dispose(); this.lights = null;
  }
}
