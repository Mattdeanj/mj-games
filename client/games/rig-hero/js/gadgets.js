// Q Branch and the Tumbler's weapons: the gadgets of the two film cars. Each is a key in a panel that opens from one
// key in the rig's action column, so the view stays clear until they are wanted. The ones that shoot or blow up have a round key
// each instead, always there, and are aimed as the tank's gun is: by the middle of the view (js/crosshair.js). Nothing here breaks or damages a rig:
// guns kick up dust, rockets, mines and cannon rounds go off like the tank's shell, oil makes the ground slick for a while.
// The owner trimmed the DB5 to six: ejector seat, miniguns, oil, smoke, tyre slashers, mines.
import { inside, swing, pointed, STREAM } from "./cannon.js";
import { loaded, spend, reload, counter } from "./mags.js";
import { Rocket, flight, leaves } from "./rocket.js";
import { Crosshair } from "./crosshair.js";
import * as THREE from "../vendor/three.module.min.js";
import { FLY_ALT } from "./physics.js";
import { Vapour } from "./vapour.js";
import { SURFACES } from "./surfaces.js";
import { jetPoints } from "./rigs.js";

const TAKEOFF_ROLL_ALT = 3.4;      // the height (m) a thruster rig climbs to as it takes off, which leaves room for its roll
const FLY_PUSH = 0.6;      // how far up the steering must be pushed, of its travel, to take off (and down, to land)
const MAT4 = new THREE.Matrix4(), FIRE_OUT = new THREE.Color(1, 0.36, 0.05), FIRE_IN = new THREE.Color(1, 0.85, 0.35);
const FLAME = new THREE.ConeGeometry(0.26, 1.7, 7, 3, true).translate(0, 0.85, 0);
{ const p = FLAME.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.3 && y < 1.5) { p.setX(i, p.getX(i) * 1.25); p.setZ(i, p.getZ(i) * 1.25); } } }
const FLAME_MAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
function dot() { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#fff"); g.addColorStop(0.25, "rgba(255,255,255,0.8)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }
// Small hot points that add their light to the picture: the sparks that fly off the time machine.
class Sparks {
  constructor(scene, n) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.base = new Float32Array(n * 3); this.life = new Float32Array(n); this.ttl = new Float32Array(n); this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), size: 0.2, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.points.frustumCulled = false; this.points.renderOrder = 7; scene.add(this.points); this.scene = scene; this.live = 0;
  }
  emit(x, y, z, vx, vy, vz, r, g, b, ttl, grav = 5) { const i = this.i; this.i = (i + 1) % this.n; this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.base.set([r, g, b], i * 3); this.life[i] = this.ttl[i] = ttl; this.grav[i] = grav; this.live = 2; }
  update(dt) {
    if (this.live <= 0) return; this.live -= dt; const { pos, vel, col, base, life, ttl, n } = this;
    for (let i = 0; i < n; i++) { if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; } life[i] -= dt; vel[i * 3 + 1] -= this.grav[i] * dt; const j = i * 3, k = Math.max(0, life[i] / ttl[i]);
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; col[j] = base[j] * k; col[j + 1] = base[j + 1] * k; col[j + 2] = base[j + 2] * k; }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.points); this.points.geometry.dispose(); this.points.material.dispose(); }
}
// The weapons with a round key of their own: the name on it. No rig has more than two (the owner, 2026-12-28: "it'd be good to limit
// weapons to 2", "Let's drop the mines for the Batmobile"), and the first in its list is the heavier (js/crosshair.js).
const ROUNDS = { cannons: "Cannons", minis: "Guns", guns: "Guns", rocket: "Rocket", mine: "Mine" };
const ROUND = 0.35;      // how big a cannon round's blast is, against a rocket's
const ICE = new THREE.Color(0xe6f1fa), FOLD = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1);
const PLATES = ["BMT 216A", "4711-EA-62", "LU 6789"];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export class Gadgets {
  constructor(game) {
    this.g = game; this.bond = !!game.rig.bond; this.strap = !game.rig.rocket && !game.rig.bond && !game.rig.jet && !game.rig.time && !game.rig.pod && game.gear.has("thrusters"); this.rocket = !!game.rig.rocket || this.strap; this.time = !!game.rig.time; this.tj = { state: "idle", k: 0, t: 0, n: 0 }; this.foldK = 0; this.fanK = 0; this.wingK = 0; this.t = 0; this.on = {}; this.keys = {}; this.mines = []; this.rockets = []; this.slickMesh = [];
    this.fire = { guns: 0, minis: 0, cannons: 0 }; this.gunT = {}; this.oilT = 0; this.smokeT = 0; this.washT = 0; this.ramT = 0; this.ramK = 0; this.shieldK = 0; this.slashK = 0;
    this.seat = null; this.camT = 0; this.plate = 0; this.plateT = 0; this.obSeen = game.obNext; this.cork = 0;
    if (!game.hud.bare || !game.world.slicks) game.world.slicks = [];
    // its explosions are the tank's (js/cannon.js), and friends online are told of each one through `veh.blasts` (js/remote.js)
    if (game.rig.jet || this.bond) { game.guns(); if (!game.hud.bare) this.sent = game.veh.blasts = { n: 0, p: [0, 0, 0], size: 1 }; }
    this.bind();
    this._panel();
    if (game.hud.bare) return;      // a rival's own set, in the derby: no keys, no camera
    const cam = game._camera.bind(game);
    game._camera = (dt, snap) => { cam(dt, snap); if (this.camT > 0 && this.seat) { const p = this.seat.getWorldPosition(new THREE.Vector3()), c = game.camera, v = game.veh; c.position.set(v.p[0] + 0.5, Math.max(p.y + 7, v.p[1] + 9), v.p[2] + 0.5); c.lookAt(v.p[0], v.p[1], v.p[2]); } };
  }
  _panel() {
    const game = this.g, B = this.bond, list = this.list = game.pod && game.heat ? [      // in a demolition it has its lighter gun, and nothing else
      ["guns", "Machine guns", "Fire the machine guns", true],
    ] : game.pod ? [
      ["cannons", "Cannons", "Fire the twin blast cannons beside the front wheel. Their rounds burst where they land.", true],
      ["guns", "Machine guns", "Fire the machine guns under the cannons", true],
      ["grapple", "Grapple", "Fire the grappling hook into the ground ahead and reel the Batpod to it"],
    ] : this.time ? [
      ["circuits", "Time circuits", "Armed, the car jumps through time at 88 miles an hour and comes out further up the trail", true],
      ["fly", "Fly", "Hover conversion: the wheels fold flat and the car flies. Steering up does the same. Gas and steering fly it, steering up and down climbs and descends; steer down at the bottom, or press again, to set down.", true],
    ] : this.rocket ? [
      ["fans", "Fans", "Run the four suction fans and drop the skirts: two g of downforce, so the tyres grip far harder", true],
      ["fly", "Fly", "Hover on the thrusters. Steering up does the same. Gas and steering fly it, steering up and down climbs and descends; steer down at the bottom, or press again, to set down.", true],
      ["jump", "Jump", "Fire the corner thrusters and leap"],
      ["kick", "Kickflip", "Leap and roll a full turn, as at the reveal"],
      ["back", "Backflip", "Leap and go over backwards, a full turn"],
      ["spin", "Flat spin", "Leap and spin a full turn, level"],
    ] : B ? [
      ["seat", "Ejector seat", "Fire the passenger out through the roof"],
      ["oil", "Oil slick", "Spray oil behind you. Tyres that cross it lose most of their grip."],
      ["smoke", "Smoke screen", "Lay smoke from the tail"],
      ["slash", "Tyre slashers", "Wind the cutters out of the wheel hubs. A rig alongside is pushed off.", true],
      ["mine", "Mines", "Drop a mine from the tail. It goes off after two and a half seconds, digs a crater and throws any rig near it."],
      ["minis", "Miniguns", "Fire the miniguns behind the headlamps", true],
    ] : [
      ["rocket", "Rockets", "Fire a rocket ahead. The blast digs a crater and throws any rig near it."],
      ["cannons", "Cannons", "Fire the twin cannons between the front wheels. Their rounds burst where they land.", true],
      ["stealth", "Stealth", "Lights out and the engine hushed", true],
    ];
    if (this.strap) { const i = list.findIndex(x => x[0] === "fans"); if (i >= 0) list.splice(i, 1); }
    // The Tumbler and the DB5 have a panel of their own, and the Thrusters card did nothing on them (the owner,
    // 2026-12-26: "the Batmobile can't use thrusters even when equipped"). Its keys join their panel. Not on the Batpod.
    this.card = !game.pod && !game.rig.pod && (!!game.rig.jet || B) && game.gear.has("thrusters");
    if (this.card) list.push(
      ["fly", "Fly", "Hover on the thrusters. Steering up does the same. Gas and steering fly it, steering up and down climbs and descends; steer down at the bottom, or press again, to set down.", true],
      ["jump", "Jump", "Fire the corner thrusters and leap"], ["kick", "Roll", "Kickflip: leap and roll a full turn"], ["back", "Flip", "Backflip: leap and go over backwards, a full turn"], ["spin", "Spin", "Flat spin: leap and spin a full turn, level"]);      // short names: these share a panel with the rig's own keys      // the gear card has the thrusters, not the fans
    if (game.hud.bare) return;
    // the keys
    if (this.open) this.open.remove(); if (this.panel) this.panel.remove(); if (this.solo) this.solo.remove(); if (this.sight) this.sight.dispose(); this.open = this.panel = this.solo = this.sight = null; this.keys = {}; for (const k in this.on) this.on[k] = false; for (const k in this.fire) this.fire[k] = 0;
    const hud = game.hud, acts = hud.root.querySelector(".actions"), armed = list.filter(q => game.pod || game.rig.jet || B ? ROUNDS[q[0]] : 0), rest = list.filter(q => !armed.includes(q));
    if (armed.length) { this.sight = new Crosshair(game, armed.map(([id, , title]) => ({ id, name: ROUNDS[id], mag: !!STREAM[id], title: title.replace(/\.$/, ""), press: () => this.trigger(id), state: () => this._ready(id) }))); for (const w of this.sight.list) this.keys[w.id] = w.key; }
    const make = ([id, label, title, toggle]) => { const b = el("button", "key", label); b.type = "button"; b.title = title; if (toggle) b.setAttribute("aria-pressed", "false"); b.onclick = () => this.use(id); this.keys[id] = b; return b; };
    if (!rest.length) return; if (rest.length === 1) { this.solo = make(rest[0]); if (acts) acts.insertBefore(this.solo, acts.firstChild); return; }      // one left: no panel to open for it
    const open = this.open = el("button", "key", this.time ? "Flux" : this.strap ? "Thrusters" : this.rocket ? "SpaceX" : B ? "Q Branch" : "Gadgets"); open.type = "button"; open.title = this.rocket ? "Open the thruster panel" : "Open the gadget panel"; open.setAttribute("aria-expanded", "false");
    const panel = this.panel = el("div", "gadgets"); panel.hidden = true; panel.setAttribute("role", "group"); panel.setAttribute("aria-label", this.rocket ? "SpaceX package" : B ? "Q Branch gadgets" : "Gadgets");
    open.onclick = () => { panel.hidden = !panel.hidden; open.setAttribute("aria-expanded", String(!panel.hidden)); open.setAttribute("aria-pressed", String(!panel.hidden)); };
    for (const q of rest) panel.append(make(q));
    if (acts) acts.insertBefore(open, acts.firstChild); (hud.right || hud.root).prepend(panel);
  }
  // Find the gadget parts in the rig model (again after the Tumbler becomes the Batpod).
  bind() {
    const root = this.g.model.root, n = (name) => root.getObjectByName(name);
    this.n = { shield: n("Shield"), rams: n("Rams"), guns: n("Guns"), minis: n("Minis"), hatch: n("Hatch"), pass: n("Passenger"), pf: n("PlateF"), pr: n("PlateR") };
    this.fans = []; root.traverse(o => { if (o.name.startsWith("Fan") && !o.isMesh) this.fans.push(o); }); this.n.skirts = n("Skirts"); this.n.wing = n("Wing");
    if (this.n.skirts) this.skirt0 = this.n.skirts.position.y; if (this.n.wing) this.wing0 = this.n.wing.position.y;
    this.slashers = []; root.traverse(o => { if (o.name.startsWith("Slasher") && !o.isMesh) this.slashers.push(o); });   // the loader numbers repeated names
    this.lamps = []; root.traverse(o => { if (o.isMesh && o.material && (o.material.name === "Daylight" || o.material.name === "Tail")) this.lamps.push([o.material, o.material.emissiveIntensity]); });
    for (const k of ["guns", "minis", "pass"]) if (this.n[k]) this.n[k].visible = false;
    for (const s of this.slashers) s.visible = false;
    if (this.n.shield) { this.shield0 = this.n.shield.position.y; this.n.shield.visible = false; }
    if (this.n.rams) this.ram0 = this.n.rams.position.z;
    if (this.n.pf && typeof document !== "undefined") {
      const c = this.plateC = document.createElement("canvas"); c.width = 512; c.height = 128;
      const tex = this.plateTex = new THREE.CanvasTexture(c); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.MeshStandardMaterial({ name: "Plate", map: tex, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
      this.n.pf.material = this.n.pr.material = m; this.n.pf.scale.x = -1; this._plate();   // the front plate faces the other way: turn its lettering round
    }
  }
  _plate() {
    const c = this.plateC, x = c.getContext("2d"); x.fillStyle = "#0b0b0c"; x.fillRect(0, 0, 512, 128); x.strokeStyle = "#cfd2d4"; x.lineWidth = 5; x.strokeRect(6, 6, 500, 116);
    x.fillStyle = "#e4e6e7"; x.font = "700 84px 'Arial Narrow', Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.save(); x.translate(0, 136); x.scale(1, -1); x.fillText(PLATES[this.plate], 256, 68, 470); x.restore(); this.plateTex.needsUpdate = true;
  }
  // A point on the rig, in the world: x right, y up from the ground under the rig, z back, in metres.
  at(x, y, z, out = []) { const v = this.g.veh, m = v.m, p = v.p; y -= v.cgH; out[0] = p[0] + m[0] * x + m[3] * y + m[6] * z; out[1] = p[1] + m[1] * x + m[4] * y + m[7] * z; out[2] = p[2] + m[2] * x + m[5] * y + m[8] * z; return out; }
  others() { const g = this.g, o = []; if (g.derby) return g.derby.targets(g.veh); if (g.net) { for (const r of g.remotes.values()) if (r && r.veh) o.push(r.veh); } else if (g.convoy) o.push(g.convoy.veh); if (g.brawl && g.brawl.on) { o.push(...g.brawl.vehs); return o.filter(v => !g.pal(v)); } if (g.heist) o.push(...g.heist.targets); if (g.hunted) o.push(...g.hunted.targets); return o; }
  set(id, on) { this.on[id] = on; const b = this.keys[id]; if (b) b.setAttribute("aria-pressed", String(!!on)); }
  // Can this rig fly (its own thrusters or hover conversion, or the Thrusters card)?
  get canFly() { return !!this.keys.fly && !this.g.heat; }
  get flying() { const m = this.g.veh.man; return !!(m && m.hover); }
  // The steering, pushed up or down (climb: 1 to -1). On the ground a firm push up, held a moment, takes off: no need
  // to find the Fly key (the owner, 2026-12-25). In the air it climbs and descends (physics.js), and held down with the
  // car as low as it flies, it sets down.
  steerFly(climb, dt) {
    if (!this.canFly) return; const v = this.g.veh, fl = this.flying;
    const want = fl ? climb < -FLY_PUSH && v.man.alt <= FLY_ALT[0] + 0.02 : climb > FLY_PUSH && !v.man;
    this.flyT = want ? (this.flyT || 0) + dt : 0;
    if (this.flyT >= (fl ? 0.45 : 0.25)) { this.flyT = 0; this.use("fly"); }
  }
  // A weapon's round key goes down. A gun fires for as long as it is held, until its magazine is empty (js/mags.js).
  trigger(id) {
    if (!STREAM[id]) return this.use(id); if (this.on[id]) return; this.use(id); if (this.on[id]) this.fire[id] = 0.3;
    if (this.on[id] && !this.said) { this.said = 1; this.g.hud.say("Slide on the view to aim: your weapons follow the ring. Hold to keep firing, and slide on the key to aim too.", 4); }
  }
  _ready(id) {
    if (STREAM[id]) return counter(this.g.veh, id);
    const D = this.g.heat, left = D && !this.on[id] ? D.left(id) : 0; if (left > 0) return { wait: true, text: Math.ceil(left) + "s", fill: 1 - left / D.wait(id) };
    const n = id === "rocket" ? 2 - this.rockets.length : id === "mine" ? 3 - this.mines.length : 1; return n > 0 ? {} : { wait: true, text: "wait", fill: 0 };
  }
  use(id) {
    const g = this.g, v = g.veh, hud = g.hud, say = (t, s = 3.5) => hud.say(t, s);
    if (g.paused || g.done) return; if (STREAM[id] && !this.shown && !loaded(v, id)) return g.sound.click(); if (g.derby && !g.derby.arm(id, g.derby.cars.find(c => c.veh === v))) return;      // the derby's weapons have a wait
    if (g.harm && !g.harm.may(id)) return;      // with the Damage switch on, some of it may be broken
    switch (id) {
      case "seat": {
        if (this.seat) return;
        const h = this.n.hatch, p = this.n.pass; if (!p) return;
        p.visible = true; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); this.seat = p; this.seatV = 17; this.seatT = 0; this.camT = 4;
        if (h) { this.hatchV = [-(2 + Math.random()), 7, 3]; }
        this.boom(0.5); g.sound.clunk(); say("Ejector seat. You're joking. The passenger has left the car.", 5);
        const a = this.at(-0.34, 1.35, 0.5); for (let i = 0; i < 26; i++) g.parts.emit(a[0], a[1], a[2], (Math.random() - 0.5) * 3, 3 + Math.random() * 5, (Math.random() - 0.5) * 3, 0.85, 0.85, 0.85, 0.6, 0.3, 0.9, -0.5, 1.6);
        break;
      }
      case "guns": case "minis": case "cannons": {
        if (!this.on[id]) g.sound.clunk(); this.set(id, true); this.fire[id] = id === "minis" ? 5 : 3;      // (a burst: what the computer's rigs fire at a time. A key that is held sets its own time)
        if (this.n[id]) this.n[id].visible = true;
        break;
      }
      case "slash": this.set(id, !this.on[id]); g.sound.clunk(); break;
      case "oil": if (this.oilT <= 0) { this.oilT = 3; say("Oil away. Mind your own tyres if you back up."); } break;
      case "smoke": if (this.smokeT <= 0) { this.smokeT = 5; this.hiss(1.2); } break;
      case "mine": {
        if (this.mines.length >= 3) return say("Three mines down already.");
        const a = this.at(0, 0.3, v.tailZ + 0.3), m = new THREE.Mesh(this.mineGeo || (this.mineGeo = new THREE.SphereGeometry(0.16, 12, 8)), this.mineMat || (this.mineMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.7, roughness: 0.4, emissive: 0xff2010, emissiveIntensity: 0 })));
        m.castShadow = true; m.position.set(a[0], g.world.ground(a[0], a[2]) + 0.12, a[2]); g.scene.add(m); this.mines.push({ m, t: 2.5 }); g.sound.clunk(); break;
      }
      case "rocket": {
        if (this.rockets.length >= 2) return;
        // straight at the point the cross is on, ahead of a rig that is moving; a computer's rig, which has no cross, fires where its nose points
        const a = this.at(0, 0.75, v.noseZ - 0.2), mt = v.m, sp = leaves(v.fwdSpeed || 0); let d = [-mt[6], -mt[7], -mt[8]];
        if (v.sight) { const T = pointed(v), who = v.sight.aim && v.sight.aim[3], t = flight(Math.hypot(T[0] - a[0], T[1] - a[1], T[2] - a[2]), sp); if (who && !v.sight.off) { T[0] += who.v[0] * t; T[2] += who.v[2] * t; } const L = Math.hypot(T[0] - a[0], T[1] - a[1], T[2] - a[2]) || 1; d = T.map((q, i) => (q - a[i]) / L); }
        this.rockets.push(new Rocket(g.scene, g.parts, a, d, sp)); v.launched = ((v.launched || 0) + 1) % 4; this.hiss(1.1); this._burst(420, "bandpass", 0.6, 0.7, 1); this.boom(0.45); g.feel.tap(0.5, true);
        break;
      }
      case "grapple": {
        if (v.winch) { v.winch = null; say("Grapple released."); break; }
        const w = g.world, mt = v.m, d = 24, x = v.p[0] - mt[6] * d, z = v.p[2] - mt[8] * d, h = v.hook(1, []), y = w.height(x, z) + 0.2, dist = Math.hypot(x - h[0], y - h[1], z - h[2]);
        v.winch = { ax: x, ay: y, az: z, len: Math.max(1.5, dist - 0.15), pull: true, auto: true, fast: 8, end: 1, tension: 0, dist };
        this.hiss(0.4); this.shot(true); for (let i = 0; i < 8; i++) g.parts.emit(x, y, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.6, 0.48, 0.36, 0.7, 0.25, 0.8, 2, 1.4);
        say("Grapple in. Reeling.", 3); break;
      }
      case "circuits": { const on = !this.on.circuits; this.set("circuits", on); g.sound.clunk(); say(on ? "Time circuits on. Take it to 88 miles an hour." : "Time circuits off."); break; }
      case "fans": { const on = !this.on.fans; this.set("fans", on); v.suck = on; g.sound.clunk(); say(on ? "Fans on, skirts down. Two g of downforce." : "Fans off."); break; }
      case "fly": {
        if (v.man && !v.man.hover) return;
        const on = !this.on.fly; this.set("fly", on); const how = "Gas and steering fly it. Use " + (g.input.pads && g.input.pads.connected ? "the stick" : g.hud.fingers ? "the steering pad" : "Page Up and Page Down") + " to climb and descend. All the way down" + (g.input.pads && g.input.pads.connected || g.hud.root.classList.contains("touch") ? "" : " (Shift with Page Down)") + " cuts the thrusters.";;
        if (on) { v.man = { t: 0, hover: true, alt: FLY_ALT[2] };
          // the thruster rigs take off with a barrel roll every time (the owner, 2026-12-25), then fly on as usual
          if (!this.time) { Object.assign(v.man, { alt: TAKEOFF_ROLL_ALT, ang: 0, total: Math.PI * 2, T: 1.25, axis: 2, dir: 1 }); v.v[1] += 6; this.hiss(1.4); this.puff = 0.5; }
          this.boom(0.4); say(this.time ? "Where we're going, we don't need roads. " + how : "Thrusters holding. " + how, 4); } else v.man = { t: 1, land: true };
        break;
      }
      case "jump": case "kick": case "back": case "spin": {
        // already flying: the same trick in the air (the owner, 2026-12-26), and the flight goes on after it. The
        // turn waits until the car has room for it, as the take-off roll does. Jump is a hop up.
        if (v.man && v.man.hover) { const mn = v.man;
          if (mn.cut || (mn.axis != null && mn.ang < mn.total)) return;      // not in a free fall, and one trick at a time
          if (id === "jump") { mn.alt += 4; v.v[1] += 5; } else { mn.alt = Math.max(mn.alt, TAKEOFF_ROLL_ALT); Object.assign(mn, { ang: 0, total: Math.PI * 2, T: 1.25, axis: id === "kick" ? 2 : id === "back" ? 0 : 1, dir: 1, t0: null }); say(id === "kick" ? "Kickflip." : id === "back" ? "Backflip." : "Flat spin.", 2); }
          this.boom(0.5); this.hiss(1.2); this.puff = 0.5; return;
        }
        if (v.man || v.airborne > 0.2) return;
        v.man = { t: 0, ang: 0, total: id === "jump" ? 0 : Math.PI * 2, T: 1.25, axis: id === "kick" ? 2 : id === "back" ? 0 : id === "spin" ? 1 : null, dir: 1 };
        v.v[1] += id === "jump" ? 9 : 10.5; this.boom(0.7); this.hiss(1.4); this.puff = 0.5;
        if (id !== "jump") say(id === "kick" ? "Kickflip." : id === "back" ? "Backflip." : "Flat spin.", 2);
        break;
      }
      case "stealth": {
        const on = !this.on[id]; this.set(id, on);
        for (const [m, e] of this.lamps) m.emissiveIntensity = on ? 0 : e;
        const s = g.sound; if (s.master && s.on) s.master.gain.value = (on ? 0.28 : 1) * s.vol;
        say(on ? "Stealth: lights out, engine hushed." : "Stealth off."); break;
      }
    }
  }
  // ---- sound: a noise buffer of our own, shaped per effect
  _noise() { const c = this.g.sound.ctx; if (!c) return null; if (!this.nb || this.nbC !== c) { const b = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nbC = c; } return c; }
  _burst(freq, type, q, gain, len) {
    const c = this._noise(), s = this.g.sound; if (!c || !s.master) return;
    const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02);
  }
  // The thrusters, for as long as they fire: one steady rush, not a string of bursts (the owner, 2026-12-26: "they
  // just have like a clicking noise ... a very pleasant yet realistic thruster sound"). Gas through a nozzle is noise
  // with its top taken off: a soft low roar, a little breath of air above it and a low note under it, all of which
  // rise and open up together as the thrusters work harder, and breathe slowly so it never sounds like a held tone.
  _thrust(k) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || !s.buf) return;
    if (!this.th || this.thC !== c) {
      if (k < 0.02) return;
      const n = c.createBufferSource(), lo = c.createBiquadFilter(), hi = c.createBiquadFilter(), gl = c.createGain(), gh = c.createGain(), sub = c.createOscillator(), gs = c.createGain(), out = c.createGain(), lfo = c.createOscillator(), ld = c.createGain();
      n.buffer = s.buf; n.loop = true; lo.type = "lowpass"; lo.Q.value = 0.6; hi.type = "bandpass"; hi.frequency.value = 1500; hi.Q.value = 0.5; sub.type = "sine"; sub.frequency.value = 70; out.gain.value = 0;
      // Start under pressure without a one-frame unity-gain blast on first use.
      if (this.g.rig.rocket) { gl.gain.value = 0.5; gh.gain.value = 0.12; gs.gain.value = 0.1; }
      lfo.frequency.value = 0.23; ld.gain.value = 45; lfo.connect(ld); ld.connect(lo.frequency);
      n.connect(lo); lo.connect(gl); gl.connect(out); n.connect(hi); hi.connect(gh); gh.connect(out); sub.connect(gs); gs.connect(out); out.connect(s.master);
      n.start(0, Math.random() * 0.5); sub.start(); lfo.start(); this.th = { n, lo, gl, gh, sub, gs, out, lfo }; this.thC = c;
    }
    const w = this.th, t = c.currentTime, on = this.g.paused ? 0 : k;
    w.lo.frequency.setTargetAtTime(320 + k * 520, t, 0.2); w.gl.gain.setTargetAtTime(0.5, t, 0.2); w.gh.gain.setTargetAtTime(0.05 + k * 0.07, t, 0.2);
    w.sub.frequency.setTargetAtTime(62 + k * 26, t, 0.25); w.gs.gain.setTargetAtTime(0.1, t, 0.2);
    // A brief valve opening, then let the motors through the sustained jet.
    // The Roadster chassis owns this. A motor swap alone never opens it.
    const cold = this.g.rig.rocket;
    if (cold && on > 0.01 && !w.active) {
      w.opened = t;
      w.gh.gain.setValueAtTime(0.38, t);
      w.gh.gain.setTargetAtTime(0.05 + k * 0.07, t, 0.085);
    }
    w.active = on > 0.01;
    const level = cold ? 0.47 + 0.41 * Math.exp(-(t - (w.opened ?? t)) / 0.23) : 1;
    w.out.gain.setTargetAtTime(w.active ? level * (0.5 + on * 1.1) : 0, t, w.active ? (cold ? 0.042 : 0.12) : 0.25);      // comes up quickly, dies away a little slower
  }
  // The Roadster's fans (the owner, 2026-12-26: "the fan noise is a little annoying ... a little bit more pleasant").
  // They were two saw waves through a narrow band, climbing to near a kilohertz: a whine. Now it is mostly the air
  // they move, a soft rush that opens up as they spin faster, over a low, round hum of the rotors that stays under
  // 200 Hz. Nothing in it is sharp or sits in the band where a held tone grates.
  _fans(k) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || !s.buf) return;
    if (!this.fn || this.fnC !== c) {
      if (k < 0.02) return;
      const n = c.createBufferSource(), bp = c.createBiquadFilter(), ga = c.createGain(), lp = c.createBiquadFilter(), gh = c.createGain(), out = c.createGain();
      n.buffer = s.buf; n.loop = true; bp.type = "bandpass"; bp.Q.value = 0.8; lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.5; ga.gain.value = 0.9; gh.gain.value = 0.07; out.gain.value = 0;
      const o = [-4, 4].map(d => { const x = c.createOscillator(); x.type = "triangle"; x.detune.value = d; x.connect(lp); x.start(); return x; });
      n.connect(bp); bp.connect(ga); ga.connect(out); lp.connect(gh); gh.connect(out); out.connect(s.master); n.start(0, Math.random() * 0.5); this.fn = { n, bp, o, out }; this.fnC = c;
    }
    const w = this.fn, t = c.currentTime; for (const x of w.o) x.frequency.setTargetAtTime(96 + k * 92, t, 0.12);
    w.bp.frequency.setTargetAtTime(360 + k * 440, t, 0.15); w.out.gain.setTargetAtTime(this.g.paused ? 0 : k * 0.6, t, 0.15);
  }
  // The time machine's whine: two detuned saws through a band-pass, pitch and level with the rotor speed.
  _whine(k) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master) return;
    if (!this.wh || this.whC !== c) { if (k < 0.02) return; const g = c.createGain(), f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 2.5; g.gain.value = 0; const o = [0, 7].map(d => { const x = c.createOscillator(); x.type = "sawtooth"; x.detune.value = d * 9; x.connect(f); x.start(); return x; }); f.connect(g); g.connect(s.master); this.wh = { g, f, o }; this.whC = c; }
    const w = this.wh, t = c.currentTime, hz = 180 + k * 760; for (const x of w.o) x.frequency.setTargetAtTime(hz, t, 0.05); w.f.frequency.setTargetAtTime(hz * 2.2, t, 0.05); w.g.gain.setTargetAtTime(this.g.paused ? 0 : k * 0.07, t, 0.08);
  }
  shot(heavy) { this._burst(heavy ? 300 : 900, "bandpass", 0.7, heavy ? 0.65 : 0.3, heavy ? 0.24 : 0.07); if (heavy) this.g.sound.thump(0.85); }
  hiss(len) { this._burst(2600, "highpass", 0.5, 0.16, len); }
  boom(k) { this._burst(160, "lowpass", 0.6, 0.9 * k + 0.2, 0.9); this.g.sound.thump(2 + k * 3); }
  // A blast at a point (js/cannon.js draws it, digs its crater and throws the rigs near it). size: 1 for a rocket or a mine, less for a cannon round.
  blast(x, y, z, size = 1, hit = null, dir = [0, 0, 0], kind = "") {
    const g = this.g, v = g.veh, k = Math.sqrt(size), S = this.sent; const D = g.derby || g.harm; if (D && kind) D.burst(kind, v, x, y, z); g.guns().burst([x, y, z], { by: v, size, dir, veh: hit && hit.veh, at: hit && hit.at });
    if (S) { S.n = (S.n + 1) % 1000; S.p = [x, y, z]; S.size = size; }
    if (Math.hypot(v.p[0] - x, v.p[1] - y, v.p[2] - z) < 60) { g.feel.tap(k, true); if (g.input.pads) g.input.pads.pulse(k, 90 + 170 * size); }
  }
  // The guns that are firing (js/cannon.js flies the rounds): each has its own beat, and for as long as its key is held it goes on.
  _fire(dt) {
    const g = this.g, v = g.veh; let bits = 0; const stop = id => { this.fire[id] = 0; this.set(id, false); if (this.n[id]) this.n[id].visible = false; };
    for (const id of !this.shown && reload(v, dt) || []) if (this.sight) { const w = this.sight.list.find(q => q.id === id); if (!w) continue; g.sound.clunk(); if (w.down) this.trigger(id); }      // (still held: it goes on)
    for (const id in this.fire) {
      if (!(this.fire[id] > 0)) continue; const S = STREAM[id], w = this.sight && this.sight.list.find(q => q.id === id); if (w && w.down && !g.guns().jammed) this.fire[id] = Math.max(this.fire[id], dt + 0.05);
      this.fire[id] -= dt; if (this.fire[id] <= 0) { stop(id); continue; }
      bits |= S.bit; if ((this.gunT[id] = (this.gunT[id] || 0) - dt) > 0) continue; this.gunT[id] = Math.max(0, this.gunT[id] + S.every); this.shot(S.heavy);      // (what is left over counts: the beat holds at any frame rate)
      const e = g.guns().volley(v, id); if (S.heavy && e && !e.water) this.blast(e.p[0], e.p[1] + (e.veh ? 0 : 0.05), e.p[2], ROUND, e.veh ? e : null, e.d);      // every cannon round bursts
      if (!this.shown && spend(v, id, S.turn ? 1 : S.at(v).length)) { stop(id); if (this.sight) { g.sound.clunk(); g.hud.say(ROUNDS[id] + " empty. Reloading.", 2); } }
    }
    v.firing = bits;
  }
  // The marks on the view, after the camera has moved.
  draw() { if (!this.sight) return; const g = this.g, S = g.veh.sight, on = !g.done && !g.kid && !(g.derby && g.derby.watch); this.sight.draw(on && S ? S.aim : null, on && S ? pointed(g.veh) : null, { on, off: S && S.off }); }
  update(dt) {
    const g = this.g, v = g.veh, P = g.parts, R = Math.random, m = v.m, n = this.n, ease = (a, on, r) => a + ((on ? 1 : 0) - a) * Math.min(1, dt * r);
    this.t += dt; if (this.camT > 0) this.camT -= dt;
    if (this.sight) swing(v, g.done ? null : g.guns().look(g.camera), dt);
    this._fire(dt);
    if (this.time) this._time(dt);
    // the Roadster: fan rotors, skirts, the wing, and cold gas wherever a thruster is firing
    if (this.rocket || this.card) {
      const fk = this.fanK = ease(this.fanK, this.on.fans, 3), mn = v.man, jet = mn ? !!(mn.hover && mn.boost) : v.jetOn;      // the rear thrusters: flat out on the ground, and flat out in flight
      for (const f of this.fans) f.rotation.z += (4 + fk * 70) * dt;
      if (n.skirts) n.skirts.position.y = this.skirt0 - fk * 0.055;
      const wk = this.wingK = ease(this.wingK, this.on.fans || jet || Math.abs(v.fwdSpeed) > 22 || (g.inp && g.inp.brake > 0.5 && v.fwdSpeed > 8), 4), air = g.inp && g.inp.brake > 0.5 && v.fwdSpeed > 8;
      if (n.wing) { n.wing.position.y = this.wing0 + wk * 0.15; n.wing.rotation.x = ease(n.wing.rotation.x / 0.9, air, 6) * 0.9 + wk * 0.0; }
      if (this.on.fly && (!mn || !mn.hover)) this.set("fly", false);
      const J = this.jetAt ||= g.model.root.userData.outlets || jetPoints(g.rig, v.noseZ, v.tailZ);
      const up = mn && (mn.hover ? !mn.cut : v.v[1] < -1 || this.puff > 0);      // (cut: a free fall, nothing firing)
      const roll = mn && mn.axis != null && mn.ang < mn.total && (!mn.hover || mn.t0 != null);
      if (jet || up || roll) this.vapour ||= new Vapour(g);
      this.vapour?.update(dt, J, jet, up, roll);
      // how hard the thrusters are working, 0 to 1: holding the car up, more when it climbs, pushes on or rolls, nothing in a free fall
      const cl = g.inp ? g.inp.climb || 0 : 0;
      this._thrust(up ? Math.min(1, 0.5 + Math.max(0, cl) * 0.3 + (mn.hover ? Math.abs(g.inp ? g.inp.drive || 0 : 0) * 0.15 : 0.3) + (roll ? 0.2 : 0) + (jet ? 0.3 : 0) - Math.max(0, -cl) * 0.2) : jet ? 0.8 : 0);
      if (this.puff > 0) this.puff -= dt;
      // fans: a whine that climbs as they spin up, and the dust they pull from under the car out of the tail
      if (fk > 0.05 && R() < 0.5 && v.wheels.some(w => w.contact && SURFACES[w.surf]?.dust > 0.2)) {
        const a = this.at(J.fans[Math.floor(R() * J.fans.length)], J.fanY, v.tailZ + 0.1);
        P.emit(a[0], a[1], a[2], v.v[0] + m[6] * 7 + (R() - 0.5), v.v[1] + 0.5 + R(), v.v[2] + m[8] * 7 + (R() - 0.5), 0.62, 0.5, 0.38, 0.35 * fk, 0.3, 0.9, -0.3, 2.4);
      }
      this._fans(fk);
    }
    // the moving parts
    this.slashK = ease(this.slashK, this.on.slash, 5);
    for (const s of this.slashers) { s.visible = this.slashK > 0.02; s.position.x = -(1 - this.slashK) * 0.3; }
    if (this.on.slash) for (const o of this.others()) { const dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], fw = dx * -m[6] + dz * -m[8], side = dx * m[0] + dz * m[2]; if (Math.abs(fw) < 2.6 && Math.abs(side) < 2.5) { const s = Math.sign(side) || 1; if (g.heist) g.heist.round("slash", o); if (g.hunted) g.hunted.shot("slash", o); if (g.harm) g.harm.slash(v, o, s, dt); if (g.derby) g.derby.slash(v, o, s, dt); else {
      o.v[0] += m[0] * s * 6 * dt; o.v[2] += m[2] * s * 6 * dt; } const a = this.at(s * 1.0, 0.34, 0); for (let i = 0; i < 3; i++) P.emit(a[0], a[1], a[2], m[0] * s * (2 + R() * 4) + (R() - 0.5) * 3, 1 + R() * 3, m[2] * s * (2 + R() * 4) + (R() - 0.5) * 3, 1, 0.8, 0.35, 1, 0.05, 0.35, 9.8, 0); if (R() < 0.2) this._burst(3200, "bandpass", 4, 0.2, 0.08); } }
    // the passenger, and the roof panel that went first; both are back a few seconds later
    if (this.seat) {
      this.seatT += dt; this.seatV -= 9.8 * dt; const p = this.seat; p.position.y += this.seatV * dt; p.position.z += 2.2 * dt; p.rotation.x -= 2.4 * dt;
      const h = n.hatch; if (h && this.hatchV) { h.position.x += this.hatchV[0] * dt; h.position.y += this.hatchV[1] * dt; h.position.z += this.hatchV[2] * dt; this.hatchV[1] -= 9.8 * dt; h.rotation.z += 5 * dt; h.rotation.x += 3 * dt; }
      if (this.seatT > 5) { p.visible = false; p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); this.seat = null; if (h) { h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); } this.hatchV = null; g.sound.clunk(); }
    }
    // from the tail: oil, smoke, water
    const tail = (y) => this.at((R() - 0.5) * 0.8, y, v.tailZ + 0.1);
    if (this.oilT > 0) {
      this.oilT -= dt; this.oilD = (this.oilD || 0) - dt;
      for (let i = 0; i < 2; i++) { const a = tail(0.4); P.emit(a[0], a[1], a[2], v.v[0] + m[6] * 3, v.v[1], v.v[2] + m[8] * 3, 0.03, 0.03, 0.03, 0.9, 0.1, 0.5, 9.8, 0.3); }
      if (this.oilD <= 0) { this.oilD = 0.22; const a = this.at(0, 0, v.tailZ + 1.2), w = g.world; w.slicks.push({ x: a[0], z: a[2], r: 1.9, t: 45 });
        const d = new THREE.Mesh(this.oilGeo || (this.oilGeo = new THREE.CircleGeometry(1.9, 18).rotateX(-Math.PI / 2)), this.oilMat || (this.oilMat = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })));
        const nn = [0, 1, 0]; w.normal(a[0], a[2], nn); d.position.set(a[0], w.ground(a[0], a[2]) + 0.03, a[2]); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nn[0], nn[1], nn[2]).normalize()); d.scale.setScalar(0.85 + R() * 0.3); d.renderOrder = 2; g.scene.add(d); this.slickMesh.push(d); }
    }
    if (!g.hud.bare) { const s = g.world.slicks; for (let i = s.length - 1; i >= 0; i--) { s[i].t -= dt; if (s[i].t <= 0) { s.splice(i, 1); const d = this.slickMesh.splice(i, 1)[0]; if (d) g.scene.remove(d); } } }
    if (this.smokeT > 0) { this.smokeT -= dt; for (let i = 0; i < 3; i++) { const a = tail(0.45), c = 0.55 + R() * 0.2; P.emit(a[0], a[1], a[2], v.v[0] * 0.3 + m[6] * 2 + (R() - 0.5) * 2, 0.6 + R(), v.v[2] * 0.3 + m[8] * 2 + (R() - 0.5) * 2, c, c, c, 0.75, 0.7 + R() * 0.6, 5 + R() * 3, -0.25, 1.5); } }
    // mines and rockets
    for (let i = this.mines.length - 1; i >= 0; i--) { const mn = this.mines[i]; mn.t -= dt; if (g.heat && mn.t < 1.2 && (mn.w = (mn.w || 0) + dt) < 25 && !this.others().some(o => Math.hypot(o.p[0] - mn.m.position.x, o.p[2] - mn.m.position.z) < o.L * 0.5 + 0.4)) mn.t = 1.2; else if (g.heat && mn.w > 0 && mn.t < 1.19) mn.t = 0;      // in the derby it lies there until somebody drives onto it
      mn.m.material.emissiveIntensity = Math.sin(this.t * (mn.t < 1 ? 30 : 12)) > 0 ? 3 : 0; if (mn.t <= 0) { const p = mn.m.position; g.scene.remove(mn.m); this.mines.splice(i, 1); this.blast(p.x, p.y, p.z, 1, null, [0, 0, 0], "mine"); } }
    for (let i = this.rockets.length - 1; i >= 0; i--) { const r = this.rockets[i], q0 = [...r.p]; r.step(dt); const p = r.p; let on = null, at = p;
      // what it met on the way, a step at a time: at its fastest it goes a metre and a third in a frame
      const n = Math.max(1, Math.ceil(r.sp * dt / 0.5)); for (let k = 1; k <= n && !on; k++) { const u = k / n, q = q0.map((x, j) => x + (p[j] - x) * u); for (const o of g.guns().targets(v)) { const w = inside(o, q[0], q[1], q[2], 0.25); if (w) { on = { veh: o, at: w }; at = q; break; } } if (!on && q[1] < g.world.ground(q[0], q[2]) + 0.1) { at = q; on = { veh: null }; } }
      if (on || r.t > 5) { r.end(); this.rockets.splice(i, 1); this.blast(at[0], at[1], at[2], 1, on && on.veh ? on : null, r.d, "rocket"); } }
  }
  // The Tumbler has become the Batpod, or the Batpod a Tumbler again: new parts, new keys.
  podded() { if (this.sent) this.g.veh.blasts = this.sent; if (this.on.stealth) this.use("stealth"); for (const mn of this.mines) this.g.scene.remove(mn.m); this.mines.length = 0; this.bind(); this._panel(); }
  // ------------------------------------------------------------ the DeLorean's time circuits
  // From 60 mph the flux bands begin to glow; by the high seventies sparks and arcs crawl over the body and a field of
  // light builds on the nose; at 88 there is a white flash, the car is gone and two trails of fire run on where its
  // tyres were. It comes back further up the trail the way it does on film: three flashes, then the car, frosted over.
  _timeInit() {
    const g = this.g, root = g.model.root, T = this.tj; T.coils = []; T.paint = [];
    root.traverse(o => { const m = o.isMesh && o.material; if (!m) return; if (m.name === "Coil" && T.coils.indexOf(m) < 0) T.coils.push(m); if (m.name === "Paint" && !T.paint.some(q => q[0] === m)) T.paint.push([m, m.color.clone(), m.roughness, m.metalness]); });
    const v = g.veh, zN = v.noseZ, zT = v.tailZ, hw = (g.rig.w || 2) / 2;
    T.box = [hw, g.rig.roof || 1.2, zN, zT];
    T.light = new THREE.PointLight(0x6fb0ff, 0, 10, 2); T.light.position.set(0, 0.7, zN - 0.5); root.add(T.light);
    T.field = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    T.field.scale.set(hw * 1.15, 0.62, 0.5); T.field.position.set(0, 0.55, zN - 0.25); root.add(T.field);
    const N = 10 * 7 * 2; T.arcPos = new Float32Array(N * 3); const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(T.arcPos, 3));
    T.arcs = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); T.arcs.frustumCulled = false; root.add(T.arcs);
    T.sparks = new Sparks(g.scene, 700);
    T.flash = el("div", "timeflash"); g.hud.root.append(T.flash);
    const cam = g._camera.bind(g); g._camera = (dt, snap) => { if (T.hold > 0 && !snap) return; cam(dt, snap); };
    T.dates = ["Nov 5, 1955", "Oct 21, 2015", "Sep 2, 1885", "Oct 26, 1985"]; T.trails = []; T.armed = true; T.ready = true;
    this.set("circuits", true);
    g.hud.tip("Time circuits are on. Take it to 88 miles an hour.", 6);
  }
  _flash(k) { const f = this.tj.flash; if (!f) return; const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; f.style.transition = "none"; f.style.opacity = String(calm ? k * 0.35 : k); void f.offsetWidth; f.style.transition = "opacity " + (0.35 + k * 0.5) + "s ease-out"; f.style.opacity = "0"; }
  // jagged bolts between points on the body's box, redrawn every frame they show
  _arcs(k) {
    const T = this.tj, a = T.arcPos, [hw, top, zN, zT] = T.box, R = Math.random; let o = 0;
    const pt = () => { const side = R() < 0.5, x = side ? (R() < 0.5 ? -hw : hw) : (R() - 0.5) * 2 * hw, y = side ? 0.25 + R() * (top - 0.3) : top * (0.55 + R() * 0.45), z = zN + R() * R() * (zT - zN); return [x, y, z]; };
    for (let b = 0; b < 10; b++) { let p = pt(); const q = pt(); for (let s = 0; s < 7; s++) { const t = (s + 1) / 7, n = [p[0] + (q[0] - p[0]) / (7 - s) + (R() - 0.5) * 0.16, p[1] + (q[1] - p[1]) / (7 - s) + (R() - 0.5) * 0.16, p[2] + (q[2] - p[2]) / (7 - s) + (R() - 0.5) * 0.16]; a[o++] = p[0]; a[o++] = p[1]; a[o++] = p[2]; a[o++] = n[0]; a[o++] = n[1]; a[o++] = n[2]; p = n; } }
    T.arcs.geometry.attributes.position.needsUpdate = true; T.arcs.material.opacity = k;
  }
  _time(dt) {
    const g = this.g, v = g.veh, P = g.parts, R = Math.random, T = this.tj, m = v.m; if (!T.ready) this._timeInit();
    const mph = Math.abs(v.fwdSpeed) * 2.237;
    if (T.hold > 0) T.hold -= dt;
    // fire where the tyres were: rows of flickering tongues that burn down over a few seconds
    for (let i = T.trails.length - 1; i >= 0; i--) { const tr = T.trails[i]; tr.t -= dt; if (tr.t <= 0) { g.scene.remove(tr.mesh); tr.mesh.dispose(); T.trails.splice(i, 1); continue; }
      const life = Math.min(1, tr.t / 2.2), n = tr.pts.length;
      for (let j = 0; j < n; j++) { const q = tr.pts[j], h = life * (0.55 + 0.75 * R()) * q[3], w = 0.8 + 0.5 * R();
        MAT4.makeScale(w, h, w).setPosition(q[0] + (R() - 0.5) * 0.05, q[1], q[2] + (R() - 0.5) * 0.05); tr.mesh.setMatrixAt(j, MAT4);
        MAT4.makeScale(w * 0.5, h * 0.6, w * 0.5).setPosition(q[0], q[1], q[2]); tr.mesh.setMatrixAt(n + j, MAT4); }
      tr.mesh.instanceMatrix.needsUpdate = true; tr.light.intensity = 30 * life * (0.8 + 0.4 * R());
      if (R() < 0.5 * life) { const q = tr.pts[(R() * n) | 0]; P.emit(q[0], q[1] + 0.5, q[2], (R() - 0.5) * 0.4, 1 + R(), (R() - 0.5) * 0.4, 0.16, 0.15, 0.14, 0.35, 0.3, 1.2, -0.4, 1.2); } }
    T.sparks.update(dt);
    if (T.state === "idle") {
      if (mph < 70) T.armed = true;
      const want = this.on.circuits && T.armed ? Math.max(0, Math.min(1, (mph - 60) / 26)) : 0; T.k += (want - T.k) * Math.min(1, dt * 5); const k = T.k;
      const fl = k > 0.4 ? 0.75 + 0.25 * Math.sin(this.t * 47) * Math.sin(this.t * 31) : 1;
      for (const c of T.coils) c.emissiveIntensity = 0.25 + k * k * 16 * fl;
      T.light.intensity = k * k * 40 * fl; T.field.material.opacity = Math.max(0, (k - 0.35) / 0.65) ** 1.5 * 0.8 * fl; T.field.scale.z = 0.3 + k * 0.5;
      if (k > 0.55) this._arcs(((k - 0.55) / 0.45) * (0.5 + R() * 0.5)); else T.arcs.material.opacity = 0;
      if (k > 0.25) { const n = Math.floor(k * k * 30 * (0.5 + R())); const [hw, top, zN, zT] = T.box;
        for (let i = 0; i < n; i++) { const nose = R() < 0.35, a = nose ? this.at((R() - 0.5) * 2 * hw, 0.25 + R() * 0.55, zN - 0.1) : this.at((R() < 0.5 ? -1 : 1) * hw * (0.9 + R() * 0.12), 0.2 + R() * top * 0.8, zN + R() * (zT - zN));
          T.sparks.emit(a[0], a[1], a[2], v.v[0] * (0.55 + R() * 0.4) + (R() - 0.5) * 5, v.v[1] + (R() - 0.3) * 4, v.v[2] * (0.55 + R() * 0.4) + (R() - 0.5) * 5, 0.55 + R() * 0.3, 0.75 + R() * 0.2, 1, 0.25 + R() * 0.4); } }
      this._whine(k * 0.95); T.cr = (T.cr || 0) - dt; if (k > 0.5 && T.cr <= 0) { T.cr = 0.22 - k * 0.14; this._burst(3200 + R() * 2500, "bandpass", 3, 0.1 + k * 0.14, 0.05); }
      if (this.on.circuits && T.armed && mph >= 88 && !g.done && g.busy <= 0 && !(g.drag && g.drag.racing())) this._jump();   // not in a timed drag race: the slip has to be honest
    } else if (T.state === "gone") {
      T.t += dt; v.p[0] = T.dest.p[0]; v.p[1] = T.dest.p[1]; v.p[2] = T.dest.p[2]; for (let i = 0; i < 4; i++) v.q[i] = T.dest.q[i]; v.v[0] = v.v[1] = v.v[2] = 0; v.w[0] = v.w[1] = v.w[2] = 0;
      if (T.t > 1.7) { T.state = "arrive"; T.t = 0; T.n = 0; T.hold = 0; g.world.want(g.s); for (let i = 0; i < 12; i++) if (!g.view.update(v.p[0], v.p[2], 6)) break; g.camYaw = v.heading(); g._camera(1, true); }
    } else if (T.state === "arrive") {
      T.t += dt; v.p[0] = T.dest.p[0]; v.p[1] = T.dest.p[1]; v.p[2] = T.dest.p[2]; for (let i = 0; i < 4; i++) v.q[i] = T.dest.q[i]; v.v[0] = v.v[1] = v.v[2] = 0; v.w[0] = v.w[1] = v.w[2] = 0;
      // three flashes, each a ring of light that closes on the spot, then the car on the third
      if (T.n < 3 && T.t >= 0.35 + T.n * 0.38) { T.n++; this._flash(T.n === 3 ? 0.95 : 0.55); this.boom(0.5 + T.n * 0.15);
        const c = this.at(0, 0.6, 0); for (let i = 0; i < 160; i++) { const a = R() * 6.283, e = (R() - 0.5) * 1.6, rr = 3.2, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e) * 0.6 + 0.2, dz = Math.sin(a) * Math.cos(e); T.sparks.emit(c[0] + dx * rr, c[1] + dy * rr, c[2] + dz * rr, -dx * 10, -dy * 10, -dz * 10, 0.8, 0.9, 1, 0.3, 0); }
        if (T.n === 3) { g.model.root.visible = true; const sp = T.dest.speed; v.v[0] = -m[6] * sp; v.v[1] = 0; v.v[2] = -m[8] * sp; T.state = "cool"; T.t = 0; T.armed = false; T.k = 0;
          g.hud.flash(T.dates[T.jumps++ % T.dates.length], "You are here"); } }
    } else if (T.state === "cool") {
      // frosted over from the trip: white with cold, steaming, clearing in a few seconds
      T.t += dt; const ice = Math.max(0, 1 - T.t / 7);
      for (const [mt, col, ro, me] of T.paint) { mt.color.copy(col).lerp(ICE, ice * 0.85); mt.roughness = ro + (0.85 - ro) * ice; mt.metalness = me * (1 - ice * 0.8); }
      if (R() < ice * 0.9) { const [hw, top, zN, zT] = T.box, a = this.at((R() - 0.5) * 2 * hw, top * (0.5 + R() * 0.5), zN + R() * (zT - zN)); P.emit(a[0], a[1], a[2], v.v[0] * 0.6 + (R() - 0.5), 0.6 + R(), v.v[2] * 0.6 + (R() - 0.5), 0.9, 0.95, 1, 0.3 * ice, 0.3, 1.1, -0.3, 2.2); }
      for (const c of T.coils) c.emissiveIntensity = 0.25; T.light.intensity = 0; T.field.material.opacity = 0; T.arcs.material.opacity = 0; this._whine(0);
      if (ice <= 0) T.state = "idle";
    }
  }
  // Set down somewhere else by the game (the drag strip's line): a flight or a jump through time in progress is over, or
  // the car would be taken on to where the jump was going.
  home() {
    const v = this.g.veh, T = this.tj; if (v.man) { v.man = null; this.set("fly", false); }
    if (this.time && (T.state === "gone" || T.state === "arrive")) { this.g.model.root.visible = true; T.state = "cool"; T.t = 0; T.k = 0; } if (this.time) T.armed = false;
  }
  // Kid controls' Time button: the jump, at whatever speed the car has, and out of it no faster than a child can be driven.
  leapNow() { const g = this.g, T = this.tj; if (!this.time || !T.ready || T.state !== "idle" || g.paused || g.done || g.busy > 0 || g.derby || g.race && g.race.holding || g.drag && g.drag.racing() || g.world.px.length < 4) return; this._jump(); T.dest.speed = Math.min(T.dest.speed, 9); }
  _jump() {
    const g = this.g, v = g.veh, w = g.world, T = this.tj, m = v.m, hd = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / hd, fz = -m[8] / hd, speed = g.world.meta.paved || g.drag ? Math.max(39.3, v.speed) : 11;
    this._flash(1); this.boom(1); this._burst(900, "bandpass", 0.8, 0.5, 0.6); g.model.root.visible = false;
    T.light.intensity = 0; T.field.material.opacity = 0; T.arcs.material.opacity = 0; for (const c of T.coils) c.emissiveIntensity = 0.25; this._whine(0);
    // two trails of fire running on from the back tyres
    const air = v.wheels.every(q => !q.contact);
    { const N = 64, pts = [];
      for (const sx of [-1, 1]) { const a = this.at(sx * v.wheels[1].lx, 0, v.b); for (let j = 0; j < N; j++) { const d = j * 0.72 + Math.random() * 0.2, x = a[0] + fx * d, z = a[2] + fz * d; pts.push([x, air ? a[1] - v.r : w.height(x, z) + 0.02, z, 1 - 0.55 * (j / N) ** 2]); } }
      const mesh = new THREE.InstancedMesh(FLAME, FLAME_MAT, pts.length * 2); mesh.frustumCulled = false; mesh.renderOrder = 6;
      for (let j = 0; j < pts.length; j++) { mesh.setColorAt(j, FIRE_OUT); mesh.setColorAt(pts.length + j, FIRE_IN); } mesh.instanceColor.needsUpdate = true;
      const light = new THREE.PointLight(0xff7a22, 30, 30, 2); light.position.set(v.p[0] + fx * 12, v.p[1] + 1.2, v.p[2] + fz * 12); mesh.add(light); g.scene.add(mesh);
      T.trails.push({ pts, mesh, light, t: 5 }); }
    { const c = this.at(0, 0.6, 0); for (let i = 0; i < 260; i++) T.sparks.emit(c[0] + (Math.random() - 0.5) * 2, c[1] + (Math.random() - 0.5), c[2] + (Math.random() - 0.5) * 2, v.v[0] * 0.5 + (Math.random() - 0.5) * 22, Math.random() * 10 - 2, v.v[2] * 0.5 + (Math.random() - 0.5) * 22, 0.8, 0.9, 1, 0.4 + Math.random() * 0.7); }
    // where it comes out: just short of the next obstacle, or a way up the road
    const ob = w.obstacles[g.obNext]; let s1;
    if (g.drag) s1 = null; else if (ob && !w.meta.paved && ob.s0 - 30 > g.s + 40) { s1 = ob.s0 - 30; g.skipped = true; } else { // no obstacle ahead: the straightest stretch a little way up the road, so the car has room when it lands
      const o = {}, hd2 = (q) => { w.pathAt(Math.min(w.length - 5, q), o); return Math.atan2(o.hx, -o.hz); }; let best = 1e9; s1 = Math.min(w.length - 40, g.s + 500);
      for (let c = g.s + 350; c <= Math.min(w.length - 260, g.s + 950); c += 25) { let bend = 0, h0 = hd2(c); for (let d = 40; d <= 240; d += 40) { let dh = hd2(c + d) - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); bend = Math.max(bend, Math.abs(dh)); } if (bend < best - 0.02) { best = bend; s1 = c; } }
      if (!w.meta.paved) g.skipped = true; }
    if (v.man) { v.man = null; this.set("fly", false); }
    if (s1 == null) v.place(v.p[0] + fx * 150, v.p[2] + fz * 150, v.heading());
    else if (s1 > g.s + 10) { const o = {}; w.pathAt(s1, o); v.place(o.x, o.z, Math.atan2(o.hx, -o.hz)); }
    else v.place(v.p[0], v.p[2], v.heading());
    const hold = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; for (let i = 0; i < 60; i++) v.step(1 / 60, hold); v.events.length = 0; v.steer = 0;
    g.pi = w.pass(w.nearestOnPath(v.p[0], v.p[2]), s1 == null ? g.s : s1); g.s = w.ns; w.want(g.s); if (g.hud.sync) g.hud.sync();
    T.dest = { p: [v.p[0], v.p[1], v.p[2]], q: [v.q[0], v.q[1], v.q[2], v.q[3]], speed }; T.state = "gone"; T.t = 0; T.hold = 1.7; T.jumps = T.jumps || 0;
  }
  // After the model is posed each frame: the hover conversion folds the wheels flat under the car.
  post(dt) {
    if (this.g.paused) { if (this.th) this._thrust(0); if (this.wh) this._whine(0); if (this.fn) this._fans(0); }      // nothing steps while the game is paused: the held sounds are let down here
    if (!this.time) return; const g = this.g, v = g.veh, on = !!(v.man && v.man.hover); this.foldK += ((on ? 1 : 0) - this.foldK) * Math.min(1, dt * 4); const k = this.foldK; if (k < 0.01) return;
    // Each wheel's own group (rig-model.js), which the model sets afresh every frame, is turned about the car's length
    // so the tyre lies flat with its outer face down, and moved a little out and up. (This used to turn the wheel's mesh,
    // which nothing sets back: the turn piled up frame on frame, the wheels flew off, and they never came back.)
    const root = g.model.root, m = v.m; if (!this.wn) this.wn = ["FL", "FR", "RL", "RR"].map(nm => { const o = root.getObjectByName(nm); return o && o.parent && o.parent.parent; });
    this.wn.forEach((nd, i) => { if (!nd) return; const sd = i % 2 ? 1 : -1, out = sd * k * 0.1, up = k * 0.06; FOLD.setFromAxisAngle(ZAX, -sd * k * Math.PI / 2); nd.quaternion.multiply(FOLD); nd.position.x += m[0] * out + m[3] * up; nd.position.y += m[1] * out + m[4] * up; nd.position.z += m[2] * out + m[5] * up; });
    if (on && Math.random() < 0.7) for (const wh of v.wheels) { const a = this.at(wh.lx * 1.1, 0.25, wh.lz); g.parts.emit(a[0], a[1], a[2], v.v[0] + (Math.random() - 0.5), v.v[1] - 3 - Math.random() * 2, v.v[2] + (Math.random() - 0.5), 0.75, 0.88, 1, 0.5, 0.16, 0.3, 0, 1.4); }
  }
  dispose() { this.vapour?.dispose(); if (this.sight) this.sight.dispose(); const g = this.g; if (this.tj.flash) { this.tj.flash.remove(); this.tj.sparks.dispose(); for (const tr of this.tj.trails) { g.scene.remove(tr.mesh); tr.mesh.dispose(); } } if (this.wh) { try { this.wh.g.gain.value = 0; for (const x of this.wh.o) x.stop(); } catch (e) {} this.wh = null; } if (this.fn) { try { this.fn.out.gain.value = 0; this.fn.n.stop(); for (const x of this.fn.o) x.stop(); } catch (e) {} this.fn = null; } if (this.th) { try { this.th.out.gain.value = 0; this.th.n.stop(); this.th.sub.stop(); this.th.lfo.stop(); } catch (e) {} this.th = null; } g.veh.suck = false; g.veh.man = null; for (const d of this.slickMesh) g.scene.remove(d); for (const mn of this.mines) g.scene.remove(mn.m); for (const r of this.rockets) r.end(); g.world.slicks = []; if (this.on.stealth && g.sound.master && g.sound.on) g.sound.master.gain.value = 0.5; if (this.open) { this.open.remove(); this.panel.remove(); } }
}
