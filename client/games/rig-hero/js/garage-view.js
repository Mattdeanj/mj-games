// The garage's picture of the rig: the same model the trail draws, built with the gear, tyres and lift picked, standing
// on a studio floor. Drag it round. It is rebuilt whenever the build changes, so what is fitted is what is seen.
import * as THREE from "../vendor/three.module.min.js";
import { Alive } from "./alive.js";
import { Wrecker } from "./wrecker.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";

const FLOOR = {
  waters: [], boards: [], meta: {},
  height() { return 0; }, normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; },
  surface() { return 1; }, waterDepth() { return 0; }, board() { return null; }
};
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export class GarageView {
  // host: an element the canvas fills (16:9). Throws if the browser gives no WebGL: the caller keeps the still picture.
  constructor(host) {
    this.host = host; const c = this.canvas = document.createElement("canvas"); c.className = "rig-live"; c.setAttribute("role", "img"); c.hidden = true;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: "low-power" });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color("#15120d");
    // the studio: a dark room with a long soft light overhead and one each side, which is what the paint reflects
    const room = new THREE.Scene(), lamp = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.97, k * 0.9), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.6, 0); room.add(m); };
    room.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ color: "#1d1a16", side: THREE.BackSide })));
    lamp(14, 5, 0, 9, 0, 9); lamp(5, 3, -9, 3.5, 4, 5); lamp(5, 3, 9, 3.5, -3, 4); lamp(8, 2, 0, 2.5, -11, 2.5);
    const flr = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#2a251e" })); flr.position.y = -0.05; room.add(flr);
    const pm = new THREE.PMREMGenerator(r); this.env = s.environment = pm.fromScene(room, 0.03).texture; pm.dispose();
    room.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    const sun = this.sun = new THREE.DirectionalLight("#fff4e0", 2.4); sun.position.set(4.5, 8, 5.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 24; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
    s.add(sun, new THREE.HemisphereLight("#fff1dc", "#2a2219", 0.7));
    // the floor: poured concrete with a pool of light under the rig, fading into the dark of the room
    const fc = document.createElement("canvas"); fc.width = fc.height = 512; const x = fc.getContext("2d"), g = x.createRadialGradient(256, 256, 30, 256, 256, 256);
    g.addColorStop(0, "#6b6357"); g.addColorStop(0.45, "#3f392f"); g.addColorStop(1, "#15120d"); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { const v = R() * 255 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + v + ",.035)"; x.fillRect(R() * 512, R() * 512, 1 + R() * 3, 1 + R() * 3); }
    const ft = this.floorTex = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
    const floor = this.floor = new THREE.Mesh(new THREE.CircleGeometry(11, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.82, metalness: 0 })); floor.receiveShadow = true; s.add(floor);
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.2, 80);
    this.yaw = Math.PI - 0.72; this.pitch = 0.2; this.reach = 7; this.look = new THREE.Vector3(0, 0.9, 0); this.idle = 0; this.token = 0; this.dirty = true;
    // drag to walk round the rig
    let drag = null;
    c.style.touchAction = "pan-y";
    c.addEventListener("pointerdown", e => { drag = { id: e.pointerId, x: e.clientX }; try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
    c.addEventListener("pointermove", e => { if (!drag || drag.id !== e.pointerId) return; this.yaw -= (e.clientX - drag.x) * 0.01; drag.x = e.clientX; this.idle = 0; this.dirty = true; });
    const up = e => { if (drag && drag.id === e.pointerId) drag = null; }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; });
    host.append(c);
    this._frame = this._frame.bind(this); this.last = performance.now(); this.raf = requestAnimationFrame(this._frame);
  }
  // Show this rig with this build. A change to the same rig keeps the model in view until the new one is ready. Another
  // rig takes the old model away at once and lets the new rig's print show through until its model is built, so the
  // picture never belongs to a rig the numbers under it have left.
  async show(rig, gearIds) {
    const key = rig.id + "|" + gearIds.join(","); if (key === this.key) return; this.key = key; const token = ++this.token;
    if (this.rigId !== rig.id) { this.rigId = rig.id; this._drop(); this.canvas.hidden = true; }
    this.canvas.setAttribute("aria-label", rig.name + " as built");
    let asset; try { asset = await loadRig(rig); } catch (e) { console.error(e); return; }
    if (token !== this.token || this.dead) return;
    const gear = new Set(gearIds), veh = new Vehicle(rig, gear, FLOOR); veh.place(0, 0, 0);
    for (let i = 0; i < 150; i++) veh.step(1 / 60, HOLD);
    let model; try { model = buildRig(rig, veh, gear, asset); } catch (e) { console.error(e); return; }
    model.sync(HOLD);
    model.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    this._drop();
    this.model = model; this.scene.add(model.root); this.canvas.hidden = false;
    // frame it: far enough back for the whole rig, roof gear and all, looking at its middle
    const box = new THREE.Box3().setFromObject(model.root), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    this.look.set(mid.x, Math.max(0.5, mid.y * 0.92), mid.z); this.reach = Math.max(4.6, Math.hypot(size.x, size.z) * 0.9 + size.y * 0.62);
    this.floor.position.set(mid.x, 0, mid.z); this.sun.target.position.copy(this.look); this.scene.add(this.sun.target); this.sun.position.set(mid.x + 4.5, 8, mid.z + 5.5);
    const sc = this.sun.shadow.camera, half = Math.max(3.5, Math.hypot(size.x, size.z) * 0.75); sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix();
    if (rig.alive) this.alive = new Alive(model, veh, rig);
    if (rig.wrecker) { this.wrecker = new Wrecker(model, veh, rig); this.wrecker.update(0, true); }
    this.dirty = true;
  }
  _drop() {
    this.alive?.dispose(); this.alive = null; this.wrecker?.dispose(); this.wrecker = null;
    const m = this.model; if (!m) return; this.model = null; this.scene.remove(m.root);
    m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const t of Object.values(o.material)) if (t && t.isTexture && t !== this.env) t.dispose(); });
    m.dispose();
  }
  _frame(now) {
    if (this.dead) return;
    if (!this.canvas.isConnected) return this.dispose();      // the garage has gone: free the graphics memory
    this.raf = requestAnimationFrame(this._frame);
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000)); this.last = now; this.idle += dt;
    if (this.idle > 2.5 && !still()) { this.yaw += dt * 0.12; this.dirty = true; }      // left alone, it turns slowly
    const w = this.host.clientWidth | 0, h = Math.round(w * 9 / 16);
    if (w && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.canvas.style.aspectRatio = "16 / 9"; this.dirty = true; }
    if (this.alive && !still() && Math.cos(this.yaw) < -0.4) this.dirty = true;
    if (!this.dirty || !w || this.lost || document.hidden) return; this.dirty = false;
    const c = this.cam, p = this.pitch, d = this.reach;
    c.position.set(this.look.x + Math.sin(this.yaw) * Math.cos(p) * d, this.look.y + Math.sin(p) * d, this.look.z + Math.cos(this.yaw) * Math.cos(p) * d); c.lookAt(this.look);
    this.alive?.update(dt, c, still());
    this.renderer.render(this.scene, c);
  }
  dispose() {
    if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf);
    this._drop();
    this.floor.geometry.dispose(); this.floor.material.dispose(); this.floorTex.dispose(); this.env.dispose();
    this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* already gone */ }
    this.canvas.remove();
  }
}
