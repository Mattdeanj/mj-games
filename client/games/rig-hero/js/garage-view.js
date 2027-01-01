// The garage's picture of the rig: the same model the trail draws, built with the gear, tyres and lift picked, standing
// in the workshop (js/workshop.js) that fills the screen behind the Garage's menu. It is rebuilt whenever the build
// changes, so what is fitted is what is seen, and the camera goes to the part being worked on (`bay`): the rig rises on
// the lift for tyres and suspension, and the engine picked hangs on the hoist by its nose. Drag it round, pinch or
// wheel to come closer.
import * as THREE from "../vendor/three.module.min.js";
import { Alive } from "./alive.js";
import { Wrecker } from "./wrecker.js";
import { Vehicle } from "./physics.js";
import { buildRig, loadRig } from "./rig-model.js";
import { engineOf } from "./rigs.js";
import { inPieces, letDown, pictures, shaders } from "./ready.js";
import { LOOKS } from "./garage-looks.js";
import { Workshop, ROOM, DOOR, YARD } from "./workshop.js";

// (A rig with `yard: true` on its row is too big for the shop: it stands out on the work yard, Workshop.yard, in every part of the menu.)
export const FLOOR = {
  waters: [], boards: [], meta: {}, y: 0,
  height() { return this.y; }, normal(x, z, out) { out[0] = 0; out[1] = 1; out[2] = 0; return out; },
  surface() { return 1; }, waterDepth() { return 0; }, board() { return null; }
};
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const PI = Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), out3 = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

// What each part of the menu looks at. up: how high the lift holds the rig (m). yaw: which side the camera is on (PI is
// dead ahead of the nose, more is round to the rig's left). pitch: how far it looks down.
// The light of the off-road garage; the others bring their own (js/garage-looks.js). lamps: [w, h, x, y, z, k, color], what the paint reflects.
const HOME = { back: "#0d0b08", sun: "#fff0d8", k: 2.3, hemi: ["#fff1dc", "#3a3026", 0.75], room: "#1d1a16", floor: "#2a251e", work: "#ffd9a0", lamps: [[14, 5, 0, 9, 0, 9], [5, 3, -9, 3.5, 4, 5], [5, 3, 9, 3.5, -3, 4], [8, 2, 0, 2.5, -11, 2.5]] };
const BAYS = {
  lot:    { up: 0,    yaw: PI - 0.5,  pitch: 0.055 },      // out front, where a rig is picked
  rig:    { up: 0,    yaw: PI - 0.5,  pitch: 0.15 },
  tires:  { up: 0.55, yaw: PI - 0.92, pitch: 0.08 },
  lift:   { up: 0,    yaw: PI - 0.62, pitch: 0.03 },
  axle:   { up: 1.35, yaw: 0.62,      pitch: -0.16 },
  susp:   { up: 1.35, yaw: PI - 0.55, pitch: -0.14 },
  engine: { up: 0,    yaw: PI + 0.34, pitch: 0.16 },
  gear:   { up: 0,    yaw: PI - 0.5,  pitch: 0.3 }
};
// Where a gear card goes on the rig, so that picking it shows it. Cards that are not here show the whole rig.
const ON = {
  front: ["winch", "trail-lights", "zip-ties", "ram-bumper", "radiator-guard", "lightweight-kit"], back: ["gas-cans", "spare-tire", "tow-strap", "afterburner", "nitrous", "rear-wing", "fake-plates"], roof: ["rooftop-tent", "traction-boards", "roll-cage", "police-scanner"], side: ["snorkel", "shovel", "armor-plating"],
  under: ["skid-plates", "air-lockers", "limited-slip-differential", "re-gear-kit"], wheel: ["portal-axels", "beadlock-wheels", "coilovers", "big-brakes", "run-flats"]
};
const SPOT = {
  front: { up: 0, yaw: PI - 0.42, pitch: 0.12 }, back: { up: 0, yaw: 0.55, pitch: 0.16 }, roof: { up: 0, yaw: PI - 0.75, pitch: 0.42 }, side: { up: 0, yaw: PI - 1.05, pitch: 0.16 },
  under: { up: 1.35, yaw: PI - 0.55, pitch: -0.15 }, wheel: { up: 0.55, yaw: PI - 0.92, pitch: 0.05 }
};
const RISE = 0.85, SWING = 1.6;      // the lift, m a second; its arms, swings a second
const HURRY = 3;      // how much quicker the lift comes down when the rig is wanted out front
const UNDER = 3.62, FRONT = 8.1, UPRIGHT = 1.0, STRIDE = 2.4, STEP = 0.36;      // a rig taller than the door (the walker). UNDER: how low it gets on its legs to go through, and to stand under the lift's beam; FRONT: where the building ends, for it stands clear out front; UPRIGHT: in how many metres past that it stands up; a full pair of steps, and how high a foot is picked up, m
const DROP = 5;      // how high over its pad the helicopter is first seen, m
const GAP = 0.35, ROLL_IN = 4, OUT = 0.5;      // how far apart the wheels go on, s; how far inside a new rig starts when it is driven out to the door, m, and how long that takes, s

export class GarageView {
  // host: an element the canvas fills. quality: the Graphics setting. clear(): the part of the host the menu leaves free,
  // as [left, top, width, height]. Throws if the browser gives no WebGL: the caller keeps the still picture. With no host it is
  // got ready out of sight (`ahead`), and `open` puts it on the screen. place: the main menu whose garage it is; `dress` changes it.
  constructor(host, { quality = "medium", clear = null, place = "crawl" } = {}) {
    this.high = quality === "high"; this.host = host; this.lite = quality === "low"; this.cap = quality === "low" ? 1 : 2; this.clear = clear || (() => [0, 0, host.clientWidth, host.clientHeight]);
    const c = this.canvas = document.createElement("canvas"); c.className = "rig-live"; c.setAttribute("role", "img"); c.hidden = true;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: "low-power" });
    r.debug.checkShaderErrors = false;      // asking makes the browser wait for each one
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;      // drawn again only when something has moved
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(HOME.back); this.light = HOME;
    const sun = this.sun = new THREE.DirectionalLight(HOME.sun, HOME.k); sun.castShadow = true; sun.shadow.mapSize.setScalar(this.lite ? 512 : 1024);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -5.4; sc.right = sc.top = 5.4; sc.near = 1; sc.far = 20; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.position.set(2.6, 9, -3.4);
    this.sky = new THREE.HemisphereLight(...HOME.hemi); s.add(sun, sun.target, this.sky);
    // the drop light: on whatever is being worked on
    if (!this.lite) { const l = this.work = new THREE.PointLight(HOME.work, 0, 5, 1.6); s.add(l); }
    this._build(place);
    this.cam = new THREE.PerspectiveCamera(36, 1, 0.15, 60);
    this.at = "lot"; this.spot = BAYS.lot; this.yaw = this.spot.yaw + 0.5; this.pitch = 0.3; this.reach = 9; this.look = new THREE.Vector3(0, 0.9, 0); this.turn = this.tilt = 0; this.zoom = 1;
    this.h = this.arm = this.z = 0; this.idle = 0; this.token = 0; this.lightK = 1; this.dirty = this.moved = true; this.fx = {}; this.size = { x: 1.1, y0: 0, y1: 1.9, z0: -2.3, z1: 2.3 }; this._v = new THREE.Vector3(); this._goal = new THREE.Vector3();
    // drag to walk round the rig, two fingers or the wheel to come closer
    const down = new Map(); let gap = 0; const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    c.style.touchAction = "none";
    c.addEventListener("pointerdown", e => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) gap = spread(); try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
    c.addEventListener("pointermove", e => { const d = down.get(e.pointerId); if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; this.idle = 0; this.dirty = true;
      if (down.size > 1) { const g = spread(); if (gap > 0) this._zoom(gap / g); gap = g; return; }
      this.turn -= dx * 0.01; this.tilt += dy * 0.006; this.yaw -= dx * 0.01; });
    const up = e => { down.delete(e.pointerId); gap = down.size > 1 ? spread() : 0; }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => { e.preventDefault(); this._zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
    c.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; });
    // a phone may take the picture away while another app is in front, and give it back
    c.addEventListener("webglcontextrestored", () => { if (this.dead) return; this.lost = false; this._shine(); this.moved = this.dirty = true; });
    this._frame = this._frame.bind(this); this.last = performance.now(); if (host) { host.append(c); this.raf = requestAnimationFrame(this._frame); } else this.away = true;
  }
  // The building and its light, for the garage of this main menu: the off-road one, or a look of js/garage-looks.js.
  _build(place) {
    const look = LOOKS[place] || null, L = this.light = look ? look.light : HOME; this.place = look ? place : "crawl"; this.shop = new Workshop({ lite: this.lite, look }); this.scene.add(this.shop.group);
    this.scene.background.set(L.back); this.sky.color.set(L.hemi[0]); this.sky.groundColor.set(L.hemi[1]); this.sky.intensity = L.hemi[2]; if (this.work) this.work.color.set(L.work); this._tone(); this._shine();
  }
  // Another menu's garage round the same rig. Only while it is off the screen or about to be opened: the rig, the camera and the compiled shaders stay.
  dress(place) {
    if (this.dead || this.place === (LOOKS[place] ? place : "crawl")) return; const old = this.shop; this._build(place); this.scene.remove(old.group); this.renderer.compile(this.scene, this.cam); old.dispose(); this.made = false;      // (the new one asks for its shaders before the old one lets go of them: nearly all are the same)
    if (this.stands) { this.shop.yard(this.big, !!this.wing); this.shop.fitRig(this.stands); this.shop.engine(this.motor); this.shop.back(this.late); this._tone(); } this.moved = this.dirty = true;
  }
  // what the paint reflects: a dark room with a long soft light overhead and one each side
  _shine() {
    const L = this.light, room = new THREE.Scene(); for (const [w, h, x, y, z, k, color] of L.lamps) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color ? new THREE.Color(color).multiplyScalar(k) : new THREE.Color(k, k * 0.97, k * 0.9), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.6, 0); room.add(m); }
    room.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ color: L.room, side: THREE.BackSide }))); const f = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.floor })); f.position.y = -0.05; room.add(f);
    const pm = new THREE.PMREMGenerator(this.renderer), old = this.shineOn; this.shineOn = pm.fromScene(room, 0.03); this.env = this.scene.environment = this.shineOn.texture; pm.dispose(); if (old) old.dispose(); room.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  }
  // ---- between visits it is kept, still and off the page, and the next visit begins with it whole (App.show, App._shopReady)
  put() { if (this.dead || this.lost || !this.model) return false; this.away = true; cancelAnimationFrame(this.raf); this.canvas.remove(); this.coming = null; return true; }
  open(host, clear) {
    this.away = false; this.host = host; this.clear = clear; host.append(this.canvas); this.at = "lot"; this.spot = BAYS.lot; this.yaw = this.spot.yaw; this.turn = this.tilt = this.sway = this.idle = 0; this.zoom = 1; this.set = false; this.win = this.coming = this.roll = null; this._free = ""; this.w = this.hgt = 0;
    this.fx = {}; this.shop.hang(0, 0); this.h = this.arm = 0; this.shop.lift(0, 0); this.z = this._home(); this.moved = this.dirty = true; this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this._frame);
  }
  // Out of sight: the rig built, the shaders and pictures handed over, and one picture drawn, so that the first one seen costs no more than the next.
  async ahead(rig, gearIds, w, h) {
    const gone = () => this.dead || !this.away; this.renderer.setPixelRatio(Math.min(this.cap, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); await this.show(rig, gearIds); if (gone() || !this.model) return;
    await pictures(this.renderer, this.scene, gone); if (gone()) return; const c = this.cam; c.aspect = w / h; c.position.set(4, 2, -ROOM.z - 9); c.lookAt(0, 1, 0); this.shop.look(c, true); this._pose(0, 0, this.z = this._home()); await inPieces(this.renderer, this.scene, c, gone); this.made = true;
  }
  _zoom(k) { this.zoom = clamp(this.zoom * k, 0.55, 1.5); this.idle = 0; this.dirty = true; }
  // Go to a part of the menu: a key of BAYS. With a gear card, to where that card goes on the rig.
  bay(id, card) {
    const on = card && Object.keys(ON).find(k => ON[k].includes(card)), at = on ? "gear " + on : id; if (at === this.at || !BAYS[id]) return;
    this.at = at; this.spot = on ? SPOT[on] : BAYS[id]; this.turn = this.tilt = 0; this.zoom = 1; this.idle = 0; this.dirty = true;
    while (this.spot.yaw - this.yaw > PI) this.yaw += 2 * PI; while (this.yaw - this.spot.yaw > PI) this.yaw -= 2 * PI;      // the short way round
  }
  // Come in from the camp (js/camp.js, `ride`): the camera starts where that picture was taken from, the rig is driven out to the
  // door, and seen() is called once there is a first picture, which is when the camp's last one may go.
  enter({ pos, look, room }, seen) {
    const [x, y, z] = pos.map((v, i) => v - look[i]), R = Math.hypot(x, y, z); this.look.set(...look); this.reach = R; this.pitch = Math.asin(y / R); this.yaw = Math.atan2(x, z); while (this.spot.yaw - this.yaw > PI) this.yaw += 2 * PI;
    this.set = true; this.win = room.slice(); this.coming = { seen, t: 0 }; this.dirty = true; if (this.model && !still()) this.z = this._home() + ROLL_IN;
  }
  // Show this rig with this build. A change to the same rig keeps the model in view until the new one is ready, and then
  // the part that changed is seen going on. Another rig takes the old model away at once and is driven in when its own
  // model is built, so the picture never belongs to a rig the numbers under it have left.
  async show(rig, gearIds) {
    const key = rig.id + "|" + gearIds.join(","); if (key === this.key) return; this.key = key; const token = ++this.token, fresh = this.rigId !== rig.id;
    if (fresh) { this.rigId = rig.id; this._drop(); this.h = this.arm = 0; this.shop.lift(0, 0); this.moved = this.dirty = true; }
    this.canvas.setAttribute("aria-label", rig.name + " as built");
    let asset; try { asset = await loadRig(rig, { empty: true, showroom: this.high }); } catch (e) { console.error(e); return; }
    if (token !== this.token || this.dead) return;
    const gear = new Set(gearIds), veh = new Vehicle(rig, gear, FLOOR); FLOOR.y = 0; veh.place(0, 0, 0); await letDown(veh, HOLD, this.away); if (token !== this.token || this.dead) return;
    // how it sits on its tyres, and how its wheels hang when the lift takes the weight (dropped for a moment with no floor)
    const pose = () => ({ p: Array.from(veh.p), m: Array.from(veh.m), w: veh.wheels.map(w => ({ x: w.cx, y: w.cy, z: w.cz, on: w.contact })) }), sat = pose();
    FLOOR.y = -20; for (let i = 0; i < 24; i++) veh.step(1 / 60, HOLD); const hung = pose(); FLOOR.y = 0;
    if(rig.slinger){ veh.tracks.ground=true;veh.speed=0; }
    let model; try { model = buildRig(rig, veh, gear, asset); } catch (e) { console.error(e); return; }
    model.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    if (!this.warm) {      // the first picture: the print, or the camp's last picture, stands until its shaders are built
      const all = new THREE.Group(), gone = () => this.dead || token !== this.token; all.add(model.root); await shaders(this.renderer, all, this.cam, this.scene, gone); await shaders(this.renderer, this.scene, this.cam, this.scene, gone);
      if (gone()) { const was = this.gone; this.gone = model; this._letGo(); this.gone = was; return; } this.warm = true;
    }
    this._drop(); this.veh = veh; this.sat = sat; this.hung = hung; this.model = model;
    this._pose(0, 0, 0); this.scene.add(model.root); this.canvas.hidden = false; this.canvas.dataset.rig = rig.id;
    const b = new THREE.Box3().setFromObject(model.root), w = sat.w, tw = Math.max(...w.map(q => Math.abs(q.x))) + (veh.tw || 0.28) / 2 + 0.05, half = rig.tracks?.legs ? Math.max(-b.min.x, b.max.x) + 0.05 : Math.max(rig.w / 2 + 0.1, tw);
    this.size = { x: half, y0: 0, y1: rig.tracks?.legs ? b.max.y : Math.min(b.max.y, rig.roof + veh.clr - rig.clr + veh.r - rig.tire * 0.0127 + 0.5), z0: b.min.z, z1: b.max.z, r: veh.r, w: w.map(q => [q.x, q.z]) }; this.big = !!rig.yard; if (this.big) { this.size.x = Math.max(-b.min.x, b.max.x) + 0.05; this.size.y1 = b.max.y; } this.wing = rig.tracks?.rotor ? veh.tracks : null; this.shop.yard(this.big, !!this.wing); this._reachLight(); if (this.wing) { const s = this.size; s.x = 3.4; s.z0 += 1.4; s.z1 -= 2.2; s.y1 -= 0.6; }      // (the picture is of the helicopter: a blade or two may reach out of it)
    this.legs = rig.tracks?.legs ? veh.tracks : null; this.sink = this.legs ? Math.max(0, this.size.y1 - UNDER) : 0;
    this.out = this.big ? YARD.z - (b.min.z + b.max.z) / 2 : this.size.y1 > DOOR.h ? -FRONT - (rig.tracks?.legs ? UPRIGHT : 0) - b.max.z : -ROOM.z - b.max.z + 0.9;      // out front, its tail is still in the doorway; one too tall for that stands clear of the building
    const span = Math.min(...w.map(q => Math.abs(q.z))) - veh.r - 0.12; this.shop.fitRig(this.stands = { halfW: half, nose: b.min.z, belly: veh.hBelly, frame: rig.w * 0.36, points: [-clamp(span, 0.3, 1.1), clamp(span, 0.3, 1.1)] });
    if (rig.alive) this.alive = new Alive(model, veh, rig);
    if (rig.wrecker) { this.wrecker = new Wrecker(model, veh, rig); this.wrecker.update(0, true); }
    // what is new on it, and how that is shown
    const e = engineOf(rig, gearIds), had = this.shop.key, eng = this.shop.engine(this.motor = e), tyre = [veh.r.toFixed(3), veh.tread && veh.tread.id, gear.has("beadlock-wheels"), gear.has("portal-axels")].join(), now = performance.now() / 1000, quiet = still();
    if (fresh || !had) { this.fx = {}; this.roll = null; this.z = this._home() + ((had || this.coming) && !quiet && this.at === "lot" && !this.wing ? ROLL_IN : 0); this.air = this.wing && !quiet ? DROP : 0; this.shop.back(this.late = rig.tab !== "offroad" && !this.big); this._tone(); }      // the first rig is already there; the next is driven out of the shop
    else if (quiet) this.fx = {};
    else { if (tyre !== this.tyre) this.fx.wheels = now; else if (!eng) this.fx.settle = now; if (eng) { this.fx.engine = now; this.fx.part = eng === "part"; } }
    this.tyre = tyre; this.moved = this.dirty = true;
  }
  // The light has to throw the shadow of all of it.
  _reachLight() { const s = this.size, r = this.big ? Math.max(5.4, Math.hypot(s.x, (s.z1 - s.z0) / 2, s.y1 / 2) + 0.6) : 5.4, c = this.sun.shadow.camera, k = this.lightK = r / 5.4; c.left = c.bottom = -r; c.right = c.top = r; c.far = 20 * k; c.updateProjectionMatrix(); this.cam.far = this.big ? 200 : 60; this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.mapSize.setScalar((this.lite ? 512 : 1024) * (k > 1.2 && !this.lite ? 2 : 1)); this.sun.position.set(2.6 * k, 9 * k, 0); }
  // Where the rig belongs: out front while one is being picked, on the lift for everything else.
  _home() { return this.at === "lot" || this.big ? this.out || 0 : 0; }
  _tone() { const n = this.shop.night; this.sun.color.set(n ? "#cfd6ff" : this.light.sun); this.sun.intensity = n ? 1.7 : this.light.k; }
  // The rig as it stands: h up on the lift, dy pushed down on its springs, z back from its place in the bay. A wheel stays
  // on the floor until its spring is fully out, and only then leaves it with the rig, as on a real lift.
  _pose(h, dy, z) {
    const v = this.veh, S = this.sat, H = this.hung; if (!v) return; for (let i = 0; i < 9; i++) v.m[i] = S.m[i]; v.p[0] = S.p[0]; v.p[1] = S.p[1] + h - dy; v.p[2] = S.p[2] + z;
    v.wheels.forEach((w, i) => { const s = S.w[i], g = H.w[i], low = v.p[1] + g.y - H.p[1], y = Math.max(s.y, low), k = clamp((y - s.y) / 0.02, 0, 1); w.cx = s.x; w.cy = y; w.cz = s.z + z; w.px = s.x; w.py = 0; w.pz = s.z + z; w.nx = w.nz = 0; w.ny = 1; w.contact = k < 0.5; w.water = 0; w.roll = -z / v.r; });
    if (this.legs) this._walk(z);
    this.model.sync(HOLD);
  }
  // How far a rig on legs is down on them, m: all the way under the roof, none of it once its back is out of the door.
  _down(z) { const k = clamp((z - (this.out || 0)) / UPRIGHT, 0, 1); return this.sink * k * k * (3 - 2 * k); }
  // A rig on legs walks where the others roll: each foot stands still on the floor while the body goes over it, then swings to its
  // next place. Short of either end of the way the steps shrink, so that it always stops with both feet under it.
  _walk(z) {
    const v = this.veh, q = this.roll, k = q ? clamp(Math.min(Math.abs(z - q.a), Math.abs(z - q.b)) / 0.9, 0, 1) : 0; v.p[1] -= this._down(z);
    for (const f of this.legs.feet) {
      const u = (((z / STRIDE + f.s * 0.5) % 1) + 1) % 1, back = q && q.b > q.a, t = back ? 1 - u : u, swing = clamp((0.5 - t) * 2, 0, 1), ahead = (t < 0.5 ? t * 2 - 0.5 : 1.5 - t * 2) * STRIDE / 2;      // t runs down on the way out: half the time in the air, half on the floor
      this.legs._under(f, 0, 0); f.x = f.tx; f.z = f.tz + (back ? -1 : 1) * ahead * k; f.y = STEP * k * Math.sin(swing * PI) * (t < 0.5 ? 1 : 0); f.nx = f.nz = 0; f.ny = 1; f.on = true; f.sw = 0; f.lift = f.y;
    }
  }
  _drop() {
    this.alive?.dispose(); this.alive = null; this.wrecker?.dispose(); this.wrecker = null; delete this.canvas.dataset.rig;
    const m = this.model; if (!m) return; this.model = null; this.veh = null; this.scene.remove(m.root); this._letGo(); this.gone = m;
  }
  // The last model is let go only once the next one has been drawn: until then its compiled shaders are there to be shared,
  // and most of them are the same from rig to rig.
  _letGo() {
    const m = this.gone; if (!m) return; this.gone = null;
    m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const t of Object.values(o.material)) if (t && t.isTexture && t !== this.env) t.dispose(); });
    m.dispose();
  }
  // The part of the bay to have in the picture: its middle, and how far it reaches from there. h: how high the rig is.
  _focus(h) {
    const s = this.size, r = s.r || 0.4, g = this._goal, box = (x0, x1, y0, y1, z0, z1, z = this.z) => { g.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + z); return [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; }, at = this.at.replace(/^gear /, ""), w = s.w || [[-0.8, -1.4], [0.8, -1.4], [-0.8, 1.4], [0.8, 1.4]], top = s.y1 - (this.sink || 0) + h, tall = this.legs || this.big ? 9 : 0;
    if (this.big && at !== "front" && at !== "back" && at !== "lot" || this.legs && /^(tires|wheel|lift|susp|under|axle)$/.test(at)) return box(-s.x, s.x, 0, top, s.z0, s.z1);      // no wheels to look at: all of it
    switch (at) {
      case "tires": case "wheel": return box(s.x - 0.5, s.x, Math.max(0, h - 0.15), h + r * 2 + 0.35, w[1][1] - r * 1.5, w[1][1] + r * 2.4);
      case "lift": return box(-s.x * 0.2, s.x, 0, r * 2 + 0.5, w[1][1] - r * 1.4, w[1][1] + r * 2);
      case "susp": case "under": return box(-s.x * 0.5, s.x, h - 0.05, h + r * 2 + 0.1, w[1][1] - r, w[1][1] + r * 1.6);
      case "axle": return box(-s.x * 0.8, s.x * 0.8, h - 0.05, h + r * 2 + 0.1, w[2][1] - r, w[2][1] + r);
      case "engine": { const e = this.shop.engineAt; return box(e.x - 0.5, e.x + 0.72, 0.62, 1.72, e.z - 0.4, e.z + 0.4, 0); }
      case "lot": return box(-s.x, s.x, 0, s.y1 + 0.25, s.z0, s.z1, this.out || -ROOM.z);
      case "front": return box(-s.x, s.x, 0.1, Math.min(top, tall || 1.7), s.z0 - 0.1, s.z0 + 1.1);
      case "back": return box(-s.x, s.x, 0.15, Math.min(top, tall || 2.0), s.z1 - 1.1, s.z1 + 0.1);
      case "roof": return box(-s.x, s.x, top - 0.9, top, s.z0 * 0.3, s.z1);
      case "side": return box(s.x - 0.6, s.x, 0.4, top, s.z0 * 0.7, s.z1 * 0.5);
      default: return box(-s.x, s.x, 0, top, s.z0, s.z1);
    }
  }
  _frame(now) {
    if (this.dead || this.away) return;
    if (!this.canvas.isConnected) return this.dispose();      // the garage has gone: free the graphics memory
    this.raf = requestAnimationFrame(this._frame);
    const dt = clamp((now - this.last) / 1000, 0, 0.1), quiet = still(), t = now / 1000; this.last = now; this.idle += dt; if (document.hidden || this.lost) return;
    const w = this.host.clientWidth | 0, h = this.host.clientHeight | 0; if (!w || !h) return;
    if (w !== this.w || h !== this.hgt) { this.w = w; this.hgt = h; this.renderer.setPixelRatio(Math.min(this.cap, window.devicePixelRatio || 1)); this.renderer.setSize(w, h, false); this.dirty = true; }
    const free = this.clear(), fk = free.join(); if (fk !== this._free) { this._free = fk; this.dirty = true; }

    const come = this.coming; if (come && !this.model) return;      // the camp's last picture still stands in front of this one

    // between the lot and the lift: only with the arms folded, slowing as it arrives, and it rocks on its springs when it stops
    // It takes a set time whatever the distance, so picking a rig never means waiting for one.
    const home = this._home(); if (this.model && this.arm === 0 && Math.abs(home - this.z) > 1e-3) {
      if (!this.roll || this.roll.b !== home) { const far = Math.abs(home - this.z); this.roll = { a: this.z, b: home, u: 0, T: (far <= ROLL_IN + 0.01 ? OUT : 0.8) * (this.legs ? 1.7 : 1) }; }
      const q = this.roll; q.u = quiet ? 1 : Math.min(1, q.u + dt / q.T); this.z = q.u === 1 ? home : q.a + (home - q.a) * (1 - (1 - q.u) * (1 - q.u)); if (q.u === 1) { this.roll = null; if (!quiet) this.fx.settle = t; } this.moved = true;
    }
    // the lift: its arms swing under the frame before it takes the weight, and out again after it has put it down
    const s = this.size, want = this.model && !this.legs && !this.big && Math.abs(this.z) < 1e-3 ? clamp(Math.min(this.spot.up, ROOM.h - 1.05 - s.y1), 0, 2) : 0, go = quiet ? 99 : dt * (this.at === "lot" ? HURRY : 1);
    if (want > 0.02 && this.arm < 1) { this.arm = Math.min(1, this.arm + go * SWING); this.moved = true; }
    else if (Math.abs(this.h - want) > 1e-4) { const slow = quiet ? 1 : clamp(Math.min(Math.abs(want - this.h) * 5, 1), 0.12, 1); this.h += clamp(want - this.h, -go * RISE * slow, go * RISE * slow); this.moved = true; }
    else if (want <= 0.02 && this.arm > 0) { this.arm = Math.max(0, this.arm - go * SWING); this.moved = true; }
    // what is being fitted
    const fx = this.fx; let dy = 0;
    if (fx.settle) { const a = t - fx.settle; if (a > 1.2) fx.settle = 0; else dy = 0.035 * Math.exp(-4 * a) * Math.sin(13 * a) * (this.h > 0.02 ? 0 : 1); this.moved = true; }
    if (fx.engine) { const a = t - fx.engine, far = fx.part ? 0.16 : 0.75; if (a > 2.4) { fx.engine = 0; this.shop.hang(0, 0); } else this.shop.hang(far * (1 - out3(a / 0.9)), 0.11 * Math.exp(-1.9 * a) * Math.sin(5.2 * a)); this.moved = true; }
    // the helicopter comes down onto its pad, blades beating, and then they turn over slowly for as long as it is looked at (js/chopper-model.js)
    if (this.wing && this.model) { if (this.air > 0) { this.air = Math.max(0, this.air - dt * Math.max(0.22, this.air * 1.5)); this.wing.show = 0.12 + 0.88 * Math.min(1, this.air / 1.2); if (!this.air) fx.settle = t; this.moved = true; } else if (!quiet) { this.wing.show = Math.max(0, (this.wing.show || 0) - dt * 0.07); if (this.wing.show > 0 || !this.lite) this.turning = true; } }
    if (this.moved && this.model) {
      this.shop.lift(this.h, this.arm); this._pose(this.h + (this.air || 0), dy, this.z); this.wrecker?.update(0, true);
      if (fx.wheels) {      // each wheel slides onto its hub from outside, turning, one after another
        let left = false; this.model.wheels.forEach((q, i) => { const a = clamp((t - fx.wheels - i * GAP) / 0.55, 0, 1), k = 1 - out3(a); if (a < 1) left = true; q.g.position.x += Math.sign(this.sat.w[i].x || 1) * k * 0.75; q.spin.rotation.x += k * 5; }); if (!left) { fx.wheels = 0; } this.dirty = true;
      }
    }
    if (this.turning && !this.moved && this.model) { if (now - (this.drawn || 0) < 30) { /* thirty pictures a second do */ } else { this.model.sync(HOLD); this.dirty = true; if ((this._sh = (this._sh || 0) + 1) % 2 === 0) this.renderer.shadowMap.needsUpdate = true; } } this.turning = false;
    if (this.moved) { this.renderer.shadowMap.needsUpdate = true; this.dirty = true; this.moved = !!(fx.wheels || fx.settle || fx.engine) || (this._lastMove = !this._lastMove); }

    // the camera: to the bay, all of the part in the free part of the screen; left alone it drifts a little from side to side
    if ((this.at === "rig" || this.at === "lot") && this.idle > 2.5 && !quiet && !this.lite) { this.sway = (this.sway || 0) + dt; this.dirty = true; } else if (this.sway && this.at !== "rig" && this.at !== "lot") this.sway = 0;
    if (this.alive && !quiet && Math.cos(this.yaw) < -0.4) this.dirty = true;
    const [fx0, fy0, fw, fh] = free, half = this._focus(this.h), yaw = this.spot.yaw + this.turn + 0.3 * Math.sin((this.sway || 0) * 0.22), tan = Math.tan(this.cam.fov * PI / 360), asp = fw / fh; let pitch = clamp(this.spot.pitch + this.tilt, -0.35, 1.1);
    const ease = quiet || !this.set ? 1 : 1 - Math.exp(-dt * 4.2 * (come ? clamp(come.t / 0.5, 0, 1) : 1)), sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); let reach = 1.2;
    for (let i = 0; i < 8; i++) { const x = i & 1 ? half[0] : -half[0], y = i & 2 ? half[1] : -half[1], z = i & 4 ? half[2] : -half[2], side = x * cy - z * sy, along = x * sy + z * cy, rise = y * cp - along * sp, near = along * cp + y * sp; reach = Math.max(reach, near + Math.abs(side) / (tan * asp * 0.94), near + Math.abs(rise) / (tan * 0.9)); }
    if (this.at === "lot") this._goal.y += Math.max(0, reach * tan * 0.9 - half[1] - half[2] * 0.12) * 0.7;      // height to spare goes over the rig, where the sign is
    reach *= this.zoom; const lowest = 0.28 - this._goal.y; if (Math.sin(pitch) * reach < lowest) pitch = Math.asin(clamp(lowest / reach, -1, 1));      // never through the floor
    const d = Math.abs(yaw - this.yaw) + Math.abs(pitch - this.pitch) + Math.abs(reach - this.reach) * 0.2 + this.look.distanceTo(this._goal) * 0.4; if (d > 0.002) this.dirty = true;
    if (!this.dirty) return;
    const win = this.win ? this.win = this.win.map((v, i) => v + (free[i] - v) * ease) : free; if (this.win) { this.dirty = true; if (!come && win.every((v, i) => Math.abs(v - free[i]) < 0.3)) this.win = null; }
    if (this.sway && d < 0.05 && !this.moved && now - (this.drawn || 0) < 30) return;      // the drift is slow: thirty pictures a second do
    this.drawn = now; this.dirty = false; this.set = true; this.yaw += (yaw - this.yaw) * ease; this.pitch += (pitch - this.pitch) * ease; this.reach += (reach - this.reach) * ease; this.look.lerp(this._goal, ease);
    const c = this.cam, p = this.pitch, R = this.reach; c.position.set(this.look.x + Math.sin(this.yaw) * Math.cos(p) * R, Math.max(0.2, this.look.y + Math.sin(p) * R), this.look.z + Math.cos(this.yaw) * Math.cos(p) * R); c.lookAt(this.look);
    c.aspect = win[2] / win[3]; c.setViewOffset(win[2], win[3], -win[0], -win[1], w, h); this.shop.look(c, this.at === "lot" || this.big || this.z < -4);
    if (this.work) { const on = this.at !== "rig" && this.at !== "lot"; this.work.intensity = on ? 7 : 0; if (on) this.work.position.copy(this.look).lerp(c.position, 0.42).setY(Math.max(0.35, this.look.y + (p < 0 ? -0.55 : 0.7))); }
    this.alive?.update(dt, c, quiet);
    // the light goes with the rig, so its shadow is sharp wherever it stands
    { const mid = this.big ? this.z + (this.size.z0 + this.size.z1) / 2 : this.z; this.sun.target.position.z = mid; this.sun.position.z = mid - 3.4 * this.lightK; }
    if (come) { if (come.seen) { come.seen(); come.seen = null; } come.t += Math.min(dt, 0.05); this.dirty = true; if (come.t > 0.5) this.coming = null; }
    this.renderer.render(this.scene, c); if (this.gone && this.model) this._letGo();
  }
  // The rig is on its way between the lot and the lift, or settling.
  moving() { return !this.dead && !document.hidden && !!this.model && (Math.abs(this.z - this._home()) > 1e-3 || !!this.fx.settle); }
  // For the tests: where things are, and what the last picture cost.
  info() { const r = this.renderer.info; return { place: this.place, at: this.at, z: +this.z.toFixed(2), home: Math.abs(this.z - this._home()) < 0.01, up: +this.h.toFixed(3), arm: +this.arm.toFixed(2), busy: !!(this.fx.wheels || this.fx.settle || this.fx.engine) || this.dirty, calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures, geometries: r.memory.geometries, reach: +this.reach.toFixed(2), wheels: this.veh ? this.veh.wheels.map(q => +(q.cy - this.veh.r).toFixed(3)) : null, engine: this.shop.key }; }
  dispose() {
    if (this.dead) return; this.dead = true; cancelAnimationFrame(this.raf);
    this._drop(); this._letGo(); this.shop.dispose(); this.shineOn.dispose(); this.sun.shadow.map?.dispose();
    this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* already gone */ }
    this.canvas.remove();
  }
}
