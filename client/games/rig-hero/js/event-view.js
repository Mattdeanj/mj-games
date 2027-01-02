// The pictures behind the racing and the demolition menus (the owner, 2027-01-01: "a separate type of main menu when you go over to
// the racing, and then a different type of main menu when you go over to demolition"). What the camp is to the crawling menu: your own
// rig, standing in the place where that kind of driving is done. This file has what the two share: the rig, the cars beside it, the
// camera, the light and the upkeep. The places are js/grid-set.js, js/yard-set.js and js/hideout-set.js; the words and keys are js/menus.js.
//
// Metres, as in js/camp.js: the rig at the origin, nose toward -Z, the camera off its left front corner (+X, -Z), so that the far side
// of the picture is toward -X and +Z and the left edge of the screen is +X.
//
// stage: another part of the same place that the camera can walk over to, if this.stage is there (the fight posters, js/bill-view.js): tick(dt, calm)
// and draw() before each picture, pose(the menu's own pose, width, height), drag(dx, dy) true when it took it, quick while every frame counts, dispose().
//
// A set: (view) => { group, marks: { id: Vector3 }, sky: [zenith, horizon, ground], fog: [color, near, far], sun: { color, k, dir }, hemi:
// [above, below, k], floor: the ground, lamps: [[w, h, x, y, z, k, color]] what the paint reflects, yaw: [upright, wide], turn: the rig's, hold: [[x, y, z]] points the
// picture must not cut off, tall: and these on an upright screen, update(t, calm), own: [things to let go of] }
//
// A guest has the camera and the finger for a while, in the same place: the racing menu's pit wall (js/pit-view.js). `view.guest`:
// { step(dt, now, calm): true to have it drawn, pose(fw, fh): { pos, look }, drag(dx, dy), near(k), onframe(), leave() }
import * as THREE from "../vendor/three.module.min.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { borrow, giveBack, shrink, sweep } from "./easel.js";
import { Grime } from "./grime.js";
import { inPieces, letDown, shaders } from "./ready.js";
import { gridSet } from "./grid-set.js";
import { yardSet } from "./yard-set.js";
import { POCKET } from "./quality.js";
import { hideoutSet } from "./hideout-set.js";
import { beat, settle } from "./co-stars.js";

const SETS = { race: gridSet, derby: yardSet, heist: hideoutSet }, PI = Math.PI, FOV = 38, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const FLOOR = { waters: [], boards: [], meta: {}, height() { return 0; }, normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; }, surface() { return 1; }, waterDepth() { return 0; }, board() { return null; } };
const NO_PROBE = { probe: Promise.resolve(null) };      // the cars beside yours reflect the place they stand in, not a studio of their own (14 MB each)
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };

export class EventView {
  // host: what the canvas fills. place: "race" or "derby". clear(): the part of it the keys leave free, [left, top, width, height].
  // onmarks(): after each picture, with what `marks` names where it is. ontap(x, y): a tap on the picture. Throws where there is no WebGL.
  constructor(host, place, { quality = "medium", clear, onmarks, ontap, loot } = {}) {
    this.loot = loot; this.host = host; this.place = place; this.lite = quality === "low"; this.high = quality === "high" && !POCKET; this.cap = quality === "low" ? 1 : 2; this.clear = clear; this.onmarks = onmarks || (() => {}); this.ontap = ontap || (() => {});
    const r = this.renderer = borrow("camp-live"), c = this.canvas = r.domElement; c.className = "camp-live"; c.setAttribute("role", "img"); c.setAttribute("aria-label", place === "race" ? "Your rig on the starting grid" : place === "heist" ? "Your rig in the hideout" : "Your rig in the scrapyard");
    r.debug.checkShaderErrors = false; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95; r.shadowMap.enabled = !this.lite; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400); this.others = []; this.turn = this.tilt = this.sway = this.t = this.idle = 0; this.dirty = this.shade = true; this._v = V(0, 0, 0);
    const S = this.set = SETS[place](this), Q = this.scene; this.marks = S.marks; Q.add(S.group); Q.fog = new THREE.Fog(...S.fog);
    const sun = this.sun = new THREE.DirectionalLight(S.sun.color, S.sun.k), sc = sun.shadow.camera; sun.position.set(...S.sun.dir).normalize().multiplyScalar(20); sun.castShadow = !this.lite; sun.shadow.mapSize.setScalar(1024); Object.assign(sc, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2; Q.add(sun, sun.target, this.hemi = new THREE.HemisphereLight(...S.hemi));
    this._sky(S.sky); this._shine(); this._touch(c); host.append(c); this._frame = this._frame.bind(this); this.last = performance.now(); this.raf = requestAnimationFrame(this._frame);
  }
  _sky([top, low, ground]) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, g: { value: new THREE.Color(ground) } },
      vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }",
      fragmentShader: "uniform vec3 a, b, g; varying vec3 d; void main(){ vec3 n = normalize(d); float u = max(n.y, 0.); vec3 c = mix(b, a, 1. - exp(-u * 5.5)); c = mix(c, g, smoothstep(0., -.05, n.y)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255.; gl_FragColor = vec4(c, 1.); \n#include <colorspace_fragment>\n}" });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.scene.add(this.dome);
  }
  // what the paint and the glass reflect: the place's own lamps in the dark
  _shine() {
    const S = this.set, room = new THREE.Scene(), col = new THREE.Color(); room.add(new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12), new THREE.MeshBasicMaterial({ color: col.set(S.sky[1]).multiplyScalar(0.7).clone(), side: THREE.BackSide })));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: S.sky[2] })); floor.position.y = -0.05; room.add(floor);
    for (const [w, h, x, y, z, k, color = "#ffffff"] of S.lamps) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col.set(color).multiplyScalar(k).clone(), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.8, 0); room.add(m); }
    const pm = new THREE.PMREMGenerator(this.renderer), old = this.shineOn; this.shineOn = pm.fromScene(room, 0.03); this.env = this.scene.environment = this.shineOn.texture; pm.dispose(); if (old) old.dispose(); room.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  }
  // ---- your rig, with the dirt of its last drive, and then the cars beside it
  async _rig(rig, ids, low, menu = false) {
    const asset = await loadRig(rig, { empty: true, low, menu: menu && !rig.tracks, kit: menu ? NO_PROBE : null }), gear = new Set(ids), v = new Vehicle(rig, gear, FLOOR); if (this.dead) return null; v.place(0, 0, 0); await letDown(v, HOLD, true); if (this.dead) return null;
    const m = buildRig(rig, v, gear, asset); m.v = v; m.sync(HOLD); m.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = !this.lite; }); return m;
  }
  async setRig(rig, ids, mud) {
    this.coming = rig;
    const m = await this._rig(rig, ids, this.lite); if (!m) return; this._off(this.model); this.model = m; this.canvas.dataset.rig = rig.id; if (mud) { const g = new Grime(m, { wheels: [] }, mud.c[0], mud.c[1]); g.mud = mud.m; g.dust = mud.d; m.root.updateMatrixWorld(true); g.update(0, false); }
    if (this.set.turn) { const h = new THREE.Group(); h.rotation.y = this.set.turn; h.add(m.root); this.scene.add(h); } else this.scene.add(m.root); this.box = new THREE.Box3().setFromObject(m.root); await this._warm(this.scene); if (this.dead) return; this.shade = this.dirty = this.stood = true;
  }
  _off(m) { if (!m) return; m.root.removeFromParent(); m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const q of [].concat(o.material)) for (const t of Object.values(q)) if (t && t.isTexture && t !== this.env) t.dispose(); }); m.dispose(); }
  async _warm(what) { const gone = () => this.dead; await shaders(this.renderer, what, this.cam, this.scene, gone); if (!gone() && what === this.scene) await inPieces(this.renderer, this.scene, this.cam, gone); }
  // The cars beside yours (js/co-stars.js), one after another: each pushed out of your rig's way by what it is longer than a Bronco. The first is who "Opponents" points at.
  // Asked again while the first ones are still coming (away to another menu and back): those give way, or a car would stand there twice.
  async cast(list) {
    const me = this._cast = (this._cast || 0) + 1, gone = () => this.dead || me !== this._cast, was = this.others; this.others = []; for (const m of was) { m.root.parent.removeFromParent(); this._off(m); } const room = Math.max(0, this.box ? this.box.max.z - 2.6 : 0), side = Math.max(0, this.box ? this.box.max.x - 1.15 : 0);
    for (const { rig, at: [x, z, turn], beaten } of list) {
      let m = null; const hold = new THREE.Group(); try {
        m = await this._rig(rig, [], true, true); if (!m) return; if (beaten && !gone()) await beat(rig, m.v, m, this.lite); if (gone()) return this._off(m); settle(m.root);
        m.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = !this.lite; }); hold.add(m.root); const b = new THREE.Box3().setFromObject(m.root); hold.rotation.y = turn; hold.position.set(x + Math.sign(x) * side, 0, z + room);
        await this._warm(hold); if (gone()) { if (this.dead) sweep(this.renderer, hold); return this._off(m); } this.others.push(m); this.scene.add(hold); if (this.others.length === 1 && this.marks.rivals) this.marks.rivals.set(hold.position.x, b.max.y + 0.1, hold.position.z); this.shade = this.dirty = true;
      } catch (e) { console.warn("A car of this menu stayed away", rig.id, e); if (m && !this.others.includes(m)) this._off(m); }
    }
  }
  // ---- kept between the menus, still and off the page
  put() { if (this.dead || this.lost || !this.stood) return false; this.away = true; cancelAnimationFrame(this.raf); this.canvas.remove(); this.w = this.h = 0; shrink(this.renderer); this.onmarks = this.ontap = () => {}; return true; }
  wake(host, { clear, onmarks, ontap }, same) { if (this.guest) this.guest.leave(); Object.assign(this, { host, clear, onmarks, ontap, away: false, dirty: true, shade: true, turn: 0, tilt: 0, last: performance.now() }); host.append(this.canvas); this.canvas.classList.toggle("up", !!same); if (!same) this.stood = false; cancelAnimationFrame(this.raf); this._frame(performance.now()); }
  // ---- the camera
  _touch(c) {
    const down = new Map(); let far = 0, gap = 0; const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }; c.style.touchAction = "none";
    c.addEventListener("pointerdown", e => { if (!down.size) far = 0; down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) gap = spread(); try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
    c.addEventListener("pointermove", e => { const d = down.get(e.pointerId); if (!d) return; const dx = e.clientX - d[0], dy = e.clientY - d[1]; d[0] = e.clientX; d[1] = e.clientY; far += Math.abs(dx) + Math.abs(dy); if (this.guest && down.size > 1) { const g = spread(); if (gap > 0) this.guest.near(g / gap); gap = g; far = 99; return; } this.drag(dx, dy); });
    c.addEventListener("wheel", e => { if (this.guest) { e.preventDefault(); this.guest.near(Math.exp(-e.deltaY * 0.0012)); } }, { passive: false });
    const up = e => { if (down.delete(e.pointerId) && !down.size && far < 8 && e.type === "pointerup") { const b = c.getBoundingClientRect(); this.ontap(e.clientX - b.left, e.clientY - b.top); } }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; }); c.addEventListener("webglcontextrestored", () => { if (this.dead) return; this.lost = false; this._shine(); this.shade = this.dirty = true; });
  }
  drag(dx, dy) { if (this.guest) return this.guest.drag(dx, dy); if (this.stage && this.stage.drag(dx, dy)) return; this.turn = clamp(this.turn + dx * 0.006, -0.4, 0.4); this.tilt = clamp(this.tilt + dy * 0.003, -0.08, 0.22); this.idle = 0; this.dirty = true; }
  // the whole rig and what the set wants kept, in the free part of the screen, with the place above and behind them
  _pose(fw, fh) {
    const tall = fh > fw, yaw = this.set.yaw[tall ? 0 : 1] + this.turn + 0.06 * Math.sin(this.sway * 0.24), pitch = (tall ? 0.13 : 0.085) + this.tilt + 0.01 * Math.sin(this.sway * 0.17), b = this.box || new THREE.Box3(V(-1, 0, -2.3), V(1, 1.9, 2.3)), tan = Math.tan(FOV * PI / 360), asp = fw / fh, look = V(0.2, 0.9, 0);
    const back = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), right = V(-Math.cos(yaw), 0, -Math.sin(yaw)), up = V(0, 0, 0).crossVectors(back, right).negate(); if (up.y < 0) up.negate();
    const pts = this.set.hold.concat(tall && this.set.tall || []); for (let i = 0; i < 8; i++) pts.push([i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y + 0.2 : 0, i & 4 ? b.max.z : b.min.z]);
    let reach = 4; const q = V(0, 0, 0); for (const p of pts) { q.set(...p).sub(look); const near = q.dot(back); reach = Math.max(reach, near + Math.abs(q.dot(right)) / (tan * asp * 0.94), near + Math.abs(q.dot(up)) / (tan * 0.8)); }
    look.addScaledVector(up, Math.max(0, reach * tan - 1.9) * (tall ? 0.52 : 0.3)); const pos = look.clone().addScaledVector(back, reach); if (pos.y < 0.5) pos.y = 0.5; return { pos, look };
  }
  settled() { return !!this.stood && !!this.seen; }
  toScreen(v) { const p = this._v.copy(v).project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h]; }
  _frame(now) {
    if (this.dead || this.away) return; if (!this.canvas.isConnected) return this.dispose(); this.raf = requestAnimationFrame(this._frame); const dt = clamp((now - this.last) / 1000, 0, 0.1), calm = still() || this.lite; this.last = now; this.idle += dt; if (document.hidden || this.lost || !this.stood) return;
    const w = this.host.clientWidth | 0, h = this.host.clientHeight | 0; if (!w || !h) return; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setPixelRatio(Math.min(this.cap, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.dirty = true; }
    const G = this.guest; if (G && G.step(dt, now, calm)) this.dirty = true;
    const [fx, fy, fw, fh] = this.clear(), fk = [fx, fy, fw, fh].join(); if (fk !== this._free) { this._free = fk; this.dirty = true; }
    if (this.stage) this.stage.tick(dt, calm); const alive = !calm && !(this.held && this.held()); if (alive) { this.t += dt; if (this.idle > 0.8) this.sway += dt * clamp((this.idle - 0.8) / 2, 0, 1); } if (!this.dirty && (!alive || now - (this.drawn || 0) < (this.stage && this.stage.quick ? 0 : 30))) return; this.drawn = now; this.dirty = false;
    const P = this.seen = G ? G.pose(fw, fh) : this.stage ? this.stage.pose(this._pose(fw, fh), fw, fh) : this._pose(fw, fh), c = this.cam; c.position.copy(P.pos); c.lookAt(P.look); c.aspect = fw / fh; c.setViewOffset(fw, fh, -fx, -fy, w, h); c.updateMatrixWorld(); this.dome.position.copy(c.position);
    this.set.update(calm ? 2.2 : this.t, calm); if (this.stage) this.stage.draw(); if (this.shade) { this.renderer.shadowMap.needsUpdate = true; this.shade = false; } this.renderer.render(this.scene, c); if (G) G.onframe(); else this.onmarks();
  }
  // The picture as it is now, as a small JPEG: what this menu shows at once next time, and all that Low shows.
  async still() {
    if (this.dead || this.lost || !this.w) return ""; this.renderer.render(this.scene, this.cam); const k = Math.min(1, 1000 / Math.max(this.canvas.width, this.canvas.height)), c = document.createElement("canvas"); c.width = Math.round(this.canvas.width * k); c.height = Math.round(this.canvas.height * k); c.getContext("2d").drawImage(this.canvas, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.72);
  }
  info() { const r = this.renderer.info; return { at: this.place, rig: this.canvas.dataset.rig || "", cast: this.others.map(m => m.v.rig.id), calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries }; }
  dispose() {
    if (this.dead) return; if (this.guest) this.guest.leave(); this.dead = true; cancelAnimationFrame(this.raf); if (this.stage) this.stage.dispose(); sweep(this.renderer, this.scene); this._off(this.model); for (const m of this.others) this._off(m);
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh || o.isLight && o.dispose) o.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); for (const t of this.set.own) t.dispose(); if (this.shineOn) this.shineOn.dispose(); giveBack(this.renderer);
  }
}
