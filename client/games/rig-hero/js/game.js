// One run of one trail: loads the ground, puts the rig at the trailhead, runs the physics and the rules.
import * as THREE from "../vendor/three.module.min.js";
import { World } from "./world.js";
import { Vehicle } from "./physics.js";
import { RIG, PRESSURES } from "./rigs.js";
import { MODES, SURFACES, TERRAIN_NAMES, SAND, MUD, SNOW, ROCK } from "./surfaces.js";
import { TerrainView, PALETTES } from "./terrain-view.js";
import { buildRig } from "./rig-model.js";
import { buildSky, Forest, buildWater, Markers, Particles, wheelSpray, Recovery } from "./scenery.js";
import { Hud, fmtTime } from "./hud.js";

const DATA = new URL("../data/", import.meta.url).href;
async function bytes(url) { const r = await fetch(url); if (!r.ok) throw new Error("Couldn't load " + url.split("/").pop() + " (" + r.status + ")"); return new Uint8Array(await r.arrayBuffer()); }
async function picture(url) {
  const blob = new Blob([await bytes(url)], { type: "image/jpeg" });
  const bmp = await createImageBitmap(blob), c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
  return { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}

export class Game {
  constructor(app, trailId, rigId, gearIds) {
    this.app = app; this.trailId = trailId; this.rig = RIG[rigId]; this.gear = new Set(gearIds); this.settings = app.settings;
    this.input = app.input; this.sound = app.sound;
    this.running = false; this.paused = false; this.done = false;
    this.clock = 0; this.penalty = 0; this.points = 0; this.resets = 0; this.started = false;
    this.s = 0; this.pi = 0; this.stage = -1; this.checkS = 0; this.cam = 0; this.camYaw = 0; this.camPitch = 0; this.drag = null; this.orbit = 0; this.orbitT = 0;
    this.uses = { "traction-boards": 3, shovel: 3, "spare-tire": 1, "zip-ties": 1, "rooftop-tent": 1, "tow-strap": this.gear.has("tow-strap") ? 1 : 0 };
    this.stuckT = 0; this.hintCool = 0; this.busy = 0; this.busyWhat = ""; this.drone = 0; this.acc = 0; this.offT = 0; this.stageResets = 0; this.stageLog = [];
    this._frame = this._frame.bind(this);
  }

  async load(progress) {
    const dir = DATA + this.trailId + "/";
    progress(0.05, "Reading the map");
    const meta = await (await fetch(dir + "meta.json")).json();
    const world = this.world = new World(meta, f => bytes(dir + f));
    await world.init();
    progress(0.3, "Laying out the trail");
    const total = Math.max(1, meta.near.packs.filter(p => p.s0 < 700).length); let got = 0;
    const jobs = meta.near.packs.map((p, i) => p.s0 < 700 ? world.loadPack(i).then(() => progress(0.3 + 0.45 * (++got / total), "Laying out the trail")) : null);
    const [img] = await Promise.all([meta.color ? picture(dir + meta.color.file).catch(() => null) : null, ...jobs]);
    progress(0.8, "Building the scene");
    const q = this.q = this.settings.quality === "low" ? 0.6 : this.settings.quality === "high" ? 1.25 : 0.9;
    const canvas = this.app.canvas;
    const r = this.renderer = this.app.renderer;
    r.shadowMap.enabled = this.settings.quality !== "low"; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 90000);
    this.sky = buildSky(scene, r, meta.biome);
    if (this.settings.quality === "low") this.sky.sun.castShadow = false; else this.sky.sun.shadow.mapSize.setScalar(this.settings.quality === "high" ? 4096 : 2048);
    this.view = new TerrainView(scene, world, img);
    this.forest = new Forest(scene, world, q);
    this.view.onActive = (tile, on) => on ? this.forest.add(tile) : this.forest.remove(tile);
    this.water = buildWater(scene, world);
    this.markers = new Markers(scene, world);
    this.parts = new Particles(scene, this.settings.quality === "low" ? 300 : 800);
    this.recovery = new Recovery(scene);
    // the rig
    const veh = this.veh = new Vehicle(this.rig, this.gear, world, { rockMu: meta.biome === "slickrock" ? 1.16 : 1 });
    this.model = buildRig(this.rig, veh, this.gear); scene.add(this.model.root);
    this._spawn(0);
    this.hud = new Hud(this.app.hudEl, this);
    this.par = meta.length / Math.max(1.6, 4.4 - 0.24 * meta.difficulty);
    // bring the ground in round the trailhead before the first frame
    for (let i = 0; i < 40; i++) if (!this.view.update(veh.p[0], veh.p[2], 6, q)) break;
    this._camera(1, true);
    progress(1, "Ready");
    canvas.addEventListener("pointerdown", this._pd = e => { if (e.target !== canvas) return; this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", this._pm = e => { if (!this.drag || this.drag.id !== e.pointerId) return; this.orbit -= (e.clientX - this.drag.x) * 0.006; this.camPitch = Math.max(-0.2, Math.min(0.9, this.camPitch + (e.clientY - this.drag.y) * 0.004)); this.drag.x = e.clientX; this.drag.y = e.clientY; this.orbitT = 3; });
    canvas.addEventListener("pointerup", this._pu = e => { this.drag = null; });
    canvas.addEventListener("pointercancel", this._pu);
    return this;
  }

  _spawn(s) {
    const w = this.world, o = {}; w.pathAt(s, o);
    this.veh.place(o.x, o.z, Math.atan2(o.hx, -o.hz));
    this.veh.winch = null; w.boards.length = 0;
    this.pi = w.nearestOnPath(o.x, o.z); this.s = w.ns; this.camYaw = this.veh.heading();
    // let it settle on its springs
    for (let i = 0; i < 90; i++) this.veh.step(1 / 60, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
    this.veh.events.length = 0; this.veh.damage = this._keepDamage || 0;
  }

  start() {
    this.running = true; this.last = performance.now();
    this.hud.showStage(0);
    const m = this.world.meta;
    this.hud.flash(m.name, this.app.stateName(m.state) + " · " + (m.length / 1609.34).toFixed(1) + " miles");
    this.hud.say(matchMedia("(pointer: coarse)").matches ? "Gas and brake on the right, steer on the left. Hold the brake to reverse." : "W A S D or the arrow keys to drive. Hold S to reverse. The rig card is bottom left.", 8);
    requestAnimationFrame(this._frame);
  }

  _frame(now) {
    if (!this.running) return;
    requestAnimationFrame(this._frame);
    let dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.app.hooks && this.app.hooks.dt) dt = this.app.hooks.dt;
    if (!this.paused) this.tick(dt);
    this.render();
  }

  // Advance the world by dt seconds (also called directly by the tests).
  tick(dt) {
    const v = this.veh, w = this.world;
    for (const code of this.input.take()) this._key(code);
    let inp = this.input.read(dt, v.fwdSpeed);
    if (this.app.hooks && this.app.hooks.input) inp = this.app.hooks.input(this, dt) || inp;
    if (this.busy > 0 || this.done) { inp = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; if (this.busy > 0) { this.busy -= dt; if (this.busy <= 0) this._busyDone(); } }
    this.inp = inp;
    if (!this.started && (Math.abs(inp.drive) > 0.05)) { this.started = true; this.sound.start(this.rig.ev); }
    if (this.started && !this.done) this.clock += dt;
    this.acc += dt; let steps = 0;
    while (this.acc >= 1 / 60 && steps < 4) { v.step(1 / 60, inp); this.acc -= 1 / 60; steps++; }
    if (steps === 4) this.acc = 0;
    if (!isFinite(v.p[0] + v.p[1] + v.p[2])) { this._keepDamage = v.damage; this._spawn(this.s); }
    this._trees();
    // where we are on the trail
    this.pi = w.nearestOnPath(v.p[0], v.p[2], this.pi, 90); const off = w.nd;
    if (off < 30) this.s = w.ns;
    w.want(this.s);
    const st = w.stageAt(this.s), stages = w.meta.stages;
    if (st !== this.stage && this.s >= stages[st].s0 - 1) {
      if (this.stage >= 0 && st > this.stage) this._stageDone(this.stage);
      this.stage = st; this.checkS = Math.max(this.checkS, stages[st].s0 - 4); this.stageResets = 0;
      this.hud.showStage(st);
      if (st > 0) this.hud.flash("Stage " + (st + 1) + ": " + TERRAIN_NAMES[stages[st].terrain], "Beat it clean for " + stages[st].target + " points");
    }
    if (!this.done && this.s >= stages[stages.length - 1].s1 - 1.5) this._finish();
    // events from the physics
    for (const e of v.events) {
      if (e.type === "hit") { this.sound.thump(e.amount); if (e.amount > 2.5) this.hud.say(e.kind === "roof" ? "The roof took that one." : e.kind === "landing" ? "Hard landing." : e.kind === "water" ? "Water in the engine. It'll restart in a few seconds." : "That hit the " + (e.kind === "belly" || e.kind === "diff" || e.kind === "rocker" ? "underside" : e.kind) + ".", 2.5); }
      else if (e.type === "debead") this.hud.say("A tyre came off the rim. Use the spare, or limp on.", 5);
      else if (e.type === "sway-auto") { this.hud.say("Sway bar reconnected at speed.", 3); this.hud.sync(); }
    }
    v.events.length = 0;
    if (v.damage >= 100 && !this.done && this.busy <= 0) this._broken();
    // boards come back once you've driven off them
    if (w.boards.length) { let near = false; for (const b of w.boards) if (Math.hypot(b.x - v.p[0], b.z - v.p[2]) < 6) near = true; if (!near) { w.boards.length = 0; this.hud.say("Boards back on the rack.", 2.5); } }
    if (v.winch && (v.winch.dist < 3.2 || v.winch.len <= 1.6)) { v.winch = null; this.hud.say("Winch line in.", 2.5); this.hud.sync(); }
    this._coach(dt, inp, off);
    this.parts.update(dt, this.app.canvas.height);
    wheelSpray(this.parts, v, this.view.pal, dt, this.q);
    this.hud.frame(dt);
    this.sound.update(v, false);
  }

  // Tree trunks: the rig bounces off them.
  _trees() {
    const v = this.veh, w = this.world; if (!w.trees) return;
    const R = this.rig.w * 0.55;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const t = w.near.get((Math.floor(v.p[0] / w.NS) + dx + 32768) * 65536 + Math.floor(v.p[2] / w.NS) + dz + 32768), a = t && w.trees.get(t); if (!a) continue;
      for (let i = 0; i < a.length; i += 3) {
        // test the nose, the middle and the tail
        for (const k of [-0.5, 0, 0.5]) {
          const cx = v.p[0] - v.m[6] * v.L * k, cz = v.p[2] - v.m[8] * v.L * k, ex = cx - a[i], ez = cz - a[i + 1], d = Math.hypot(ex, ez), min = R + a[i + 2];
          if (d < min && d > 1e-3) {
            const nx = ex / d, nz = ez / d, vn = v.v[0] * nx + v.v[2] * nz;
            v.p[0] += nx * (min - d) * 0.5; v.p[2] += nz * (min - d) * 0.5;
            if (vn < 0) { v.v[0] -= nx * vn * 1.25; v.v[2] -= nz * vn * 1.25; v.w[1] += (k > 0 ? -1 : 1) * (v.m[0] * nx + v.m[2] * nz) * vn * 0.25; if (vn < -1.5) v._hit((-vn - 1.5) * 4, "tree"); }
          }
        }
      }
    }
  }

  // Short pointers when the rig isn't getting anywhere, in the order a spotter would call them.
  _coach(dt, inp, off) {
    const v = this.veh, h = this.hud;
    this.hintCool -= dt;
    const trying = Math.abs(inp.drive) > 0.35 && Math.abs(v.fwdSpeed) < 0.35 && this.busy <= 0;
    this.stuckT = trying ? this.stuckT + dt : Math.max(0, this.stuckT - dt * 2);
    if (off > 45) { this.offT += dt; if (this.offT > 3 && this.hintCool <= 0) { h.say("You're off the trail. Back to trail (⌫) puts you on it again.", 5); this.hintCool = 12; } } else this.offT = 0;
    if (this.hintCool > 0 || this.done) return;
    const touch = this.hud.root.classList.contains("touch"), K = k => touch ? "" : " (" + k + ")";
    const W = v.wheels, lifted = W.some(w => !w.contact || w.N < w.nStatic * 0.15), spinning = W.some(w => w.spin > 1.2), sunk = W.some(w => w.sink > 0.12);
    const soft = W.filter(w => w.contact && (w.surf === SAND || w.surf === MUD || w.surf === SNOW)).length >= 2;
    let msg = "";
    if (v.upY < 0.25 && v.speed < 1) msg = "The rig is on its side. Back to trail" + K("⌫") + " sets it upright.";
    else if (this.stuckT > 1.2) {
      if (v.tc === "2H") msg = "Rear wheels only won't do it. Shift to 4H" + K("2") + ".";
      else if (sunk && this.gear.has("traction-boards") && this.uses["traction-boards"] > 0 && !this.world.boards.length) msg = "Dug in. Ease off and lay the traction boards" + K("V") + ".";
      else if (sunk && this.gear.has("shovel") && this.uses.shovel > 0) msg = "Dug in. Dig the tyres out" + K("H") + ".";
      else if (soft && v.pressure < 2) msg = "Soft ground. Air the tyres down" + K("T") + " so they float instead of digging.";
      else if (v.tc !== "4L" && Math.abs(v.pitch) > 0.2) msg = "Stop and shift to 4L" + K("3") + " for the pulling force.";
      else if ((lifted || spinning) && !v.rearLock) msg = v.canLock() ? "A wheel is spinning free. Lock the rear axle" + K("R") + "." : "A wheel is spinning free. Shift to 4L" + K("3") + ", then lock the rear axle.";
      else if ((lifted || spinning) && !v.frontLock) msg = "Still spinning. Lock the front axle too" + K("F") + ".";
      else if (lifted && !v.sway) msg = "Disconnect the sway bar" + K("B") + " so the front axle can reach the ground.";
      else if (v.pressure < 2) msg = "Air the tyres down" + K("T") + " for more grip.";
      else if (this.gear.has("winch") && !v.winch && this.stuckT > 3) msg = "Out of grip. Run the winch" + K("X") + ".";
      else if (this.stuckT > 5) msg = "Try another line: back up and take it a little to one side.";
    } else if (v.wade > 0.45 && v.speed > 3.5 && !v.snorkel) msg = "Slow down in deep water or the engine will swallow it.";
    else if (v.damage > 60 && v.speed < 1 && inp.brake > 0.5) msg = "Damage is slowing the rig. Repair" + K("N") + " fixes 4 at a time.";
    if (msg) { h.say(msg, 5); this.hintCool = 6; }
  }

  // ---------------------------------------------------------------- the rig card
  _click() { this.sound.click(); this.hud.sync(); }
  setTC(tc) {
    const v = this.veh; if (v.tc === tc) return;
    if ((tc === "4L" || v.tc === "4L") && Math.abs(v.fwdSpeed) > 1.5) { this.hud.say("Slow to a crawl to shift in or out of low range."); return; }
    if (tc !== "4L" && Math.abs(v.fwdSpeed) > 22 && tc === "4H") { this.hud.say("Too fast to shift into four-wheel drive."); return; }
    const had = v.frontLock || v.rearLock;
    v.setTC(tc);
    this.hud.say(tc === "2H" ? "2H: rear-wheel drive." + (had ? " Lockers off." : "") : tc === "4H" ? "4H: four-wheel drive, high range." : "4L: low range. Slow, with far more pulling force.", 2.5);
    this._click();
  }
  setPressure(i) {
    const v = this.veh; if (i === v.pressure) return;
    if (PRESSURES[i].beadlock && !v.beadlocks) return;
    if (Math.abs(v.fwdSpeed) > 1) { this.hud.say("Stop to change tyre pressure."); return; }
    const up = i < v.pressure;
    this._busy(up ? 5 : 3, (up ? "Airing up to " : "Airing down to ") + PRESSURES[i].psi + " psi", () => { v.pressure = i; for (const w of v.wheels) w.flat = w.flat; this.hud.sync(); });
  }
  cyclePressure() { const v = this.veh, n = v.beadlocks ? 4 : 3; this.setPressure((v.pressure + 1) % n); }
  toggleLock(which) {
    const v = this.veh, prop = which === "front" ? "frontLock" : "rearLock";
    if (!v[prop] && !v.canLock()) { this.hud.say(v.tc === "2H" ? "Lockers need four-wheel drive." : "The lockers need low range (4L). Air Lockers work in 4H too."); return; }
    if (!v[prop] && Math.abs(v.fwdSpeed) > 9) { this.hud.say("Slow down to lock an axle."); return; }
    v[prop] = !v[prop];
    this.hud.say((which === "front" ? "Front" : "Rear") + " locker " + (v[prop] ? "on." : "off."), 2);
    this._click();
  }
  toggleSway() {
    const v = this.veh;
    if (!v.sway && v.tc === "2H") { this.hud.say("The sway bar disconnect needs 4H or 4L."); return; }
    if (!v.sway && Math.abs(v.fwdSpeed) > 12) { this.hud.say("Slow down to disconnect the sway bar."); return; }
    v.sway = !v.sway; this.hud.say(v.sway ? "Sway bar disconnected: the front axle can flex." : "Sway bar connected.", 2.5); this._click();
  }
  setMode(id) { this.veh.mode = id; this._click(); }
  cycleMode() { const i = MODES.findIndex(m => m.id === this.veh.mode); this.setMode(MODES[(i + 1) % MODES.length].id); this.hud.say("Terrain: " + MODES.find(m => m.id === this.veh.mode).name, 1.5); }

  _busy(secs, what, then) { this.busy = secs; this.busyWhat = what; this._then = then; this.hud.say(what + "…", secs); }
  _busyDone() { const f = this._then; this._then = null; if (f) f(); }

  // ---------------------------------------------------------------- gear
  useGear(id) {
    const v = this.veh, w = this.world, u = this.uses;
    if (!this.gear.has(id) || this.done || this.busy > 0) return;
    if (id === "winch") {
      if (v.winch) { v.winch = null; this.hud.say("Winch line in.", 2); return this._click(); }
      if (v.speed > 2) { this.hud.say("Stop before you run the winch line out."); return; }
      // hook to the trail ahead: the furthest point within reach that the line can see
      const o = {}, n = [v.p[0], 0, v.p[2]]; let ax = null;
      for (let d = 26; d >= 9; d -= 3) { w.pathAt(this.s + d, o); const ay = w.height(o.x, o.z) + 0.25; ax = [o.x, ay, o.z]; if (ay > v.p[1] - 6) break; }
      const dist = Math.hypot(ax[0] - v.p[0], ax[1] - v.p[1], ax[2] - v.p[2]);
      v.winch = { ax: ax[0], ay: ax[1], az: ax[2], len: dist - v.L * 0.5, pull: true, end: 1, tension: 0, dist };
      this.hud.say("Winch hooked " + Math.round(dist) + " m up the trail. Feed in a little throttle. Winch again to let go.", 5);
      return this._click();
    }
    if (id === "traction-boards") {
      if (u[id] <= 0 || w.boards.length) return;
      if (v.speed > 1) { this.hud.say("Stop to lay the boards."); return; }
      const dir = this.inp && this.inp.reverse ? -1 : 1, fx = -v.m[6] * dir, fz = -v.m[8] * dir, l = Math.hypot(fx, fz) || 1;
      this._busy(3, "Laying the traction boards", () => {
        for (const wh of v.wheels) w.boards.push({ x: wh.cx + fx / l * 0.45, z: wh.cz + fz / l * 0.45, ax: fx / l, az: fz / l, hl: 0.62, hw: 0.2 });
        for (const wh of v.wheels) wh.sink *= 0.4;
        u[id]--; this.hud.sync(); this.hud.say("Boards down. Ease onto them.", 3);
      });
      return;
    }
    if (id === "shovel") {
      if (u[id] <= 0) return; if (v.speed > 1) { this.hud.say("Stop to dig."); return; }
      this._busy(5, "Digging the tyres out", () => { for (const wh of v.wheels) wh.sink = 0; u[id]--; this.hud.sync(); this.hud.say("Tyres are clear. Go easy on the throttle.", 3); });
      return;
    }
    if (id === "spare-tire") {
      if (u[id] <= 0) return; if (v.speed > 1) { this.hud.say("Stop to change a tyre."); return; }
      if (!v.wheels.some(wh => wh.flat) && v.damage < 1) { this.hud.say("Nothing to fix."); return; }
      this._busy(6, "Fitting the spare", () => { for (const wh of v.wheels) wh.flat = false; v.damage = Math.max(0, v.damage - 10); u[id]--; this.hud.sync(); });
      return;
    }
    if (id === "zip-ties") { if (u[id] <= 0) return; v.zip = 120; u[id]--; this.hud.sync(); this.hud.say("Zip-tied. Damage won't slow the rig for two minutes.", 4); return; }
    if (id === "rooftop-tent") {
      if (u[id] <= 0) return; if (v.speed > 1) { this.hud.say("Stop to make camp."); return; }
      this._busy(4, "Making camp", () => { this.checkS = this.s; v.damage = Math.max(0, v.damage - 15); u[id]--; this.hud.sync(); this.hud.say("Camp made: checkpoint set here, 15 damage repaired.", 4); });
      return;
    }
    if (id === "drone-survey") { this.drone = 9; this.hud.say("Drone up: looking down the trail.", 3); return; }
  }
  repair() {
    const v = this.veh; if (this.busy > 0 || this.done) return;
    if (v.damage < 1) { this.hud.say("No damage to fix."); return; }
    if (v.speed > 1) { this.hud.say("Stop to make repairs."); return; }
    this._busy(5, "Repairing", () => { v.damage = Math.max(0, v.damage - 4); this.hud.say("Fixed 4 damage.", 2); });
  }
  reset(toCheckpoint) {
    if (this.done || this.busy > 0) return;
    const free = this.uses["tow-strap"] > 0 && !toCheckpoint;
    if (free) this.uses["tow-strap"]--; else { this.penalty += 30; this.clock += 30; }
    this.resets++; this.stageResets++;
    this._keepDamage = this.veh.damage;
    this._spawn(toCheckpoint ? this.checkS : Math.max(this.checkS, this.s - 6));
    this.hud.sync(); this.hud.say(free ? "Towed back to the trail." : "Back on the trail. 30 seconds added.", 3);
  }
  _broken() {
    this.hud.flash("Rig broken", "Towed back to the last checkpoint. 3 minutes added.");
    this.penalty += 180; this.clock += 180; this.resets++; this.stageResets += 2;
    this._keepDamage = 50; this._spawn(this.checkS);
  }
  nextCamera() { this.cam = (this.cam + 1) % 4; this.orbit = 0; this.camPitch = 0; }

  _key(code) {
    if (code === "Escape" || code === "KeyP") return this.togglePause();
    if (this.paused) return;
    const m = { Digit1: () => this.setTC("2H"), Digit2: () => this.setTC("4H"), Digit3: () => this.setTC("4L"), KeyT: () => this.cyclePressure(), KeyF: () => this.toggleLock("front"), KeyR: () => this.toggleLock("rear"),
      KeyB: () => this.toggleSway(), KeyM: () => this.cycleMode(), KeyC: () => this.nextCamera(), KeyX: () => this.useGear("winch"), KeyV: () => this.useGear("traction-boards"), KeyH: () => this.useGear("shovel"), KeyN: () => this.repair(), Backspace: () => this.reset() };
    if (m[code]) m[code]();
  }

  // ---------------------------------------------------------------- rules
  _stageDone(i) {
    const st = this.world.meta.stages[i];
    const pts = Math.max(Math.round(st.target * 0.25), Math.round(st.target * (1 - 0.25 * this.stageResets)));
    this.points += pts; this.stageLog.push({ stage: i, pts, clean: this.stageResets === 0 });
    this.hud.flash("Stage " + (i + 1) + " cleared", (this.stageResets === 0 ? "Clean run: " : "") + "+" + pts + " points");
  }
  _finish() {
    this.done = true; this._stageDone(this.world.meta.stages.length - 1);
    const v = this.veh, m = this.world.meta;
    const timeBonus = Math.max(0, Math.round(Math.min(1, (this.par * 1.8 - this.clock) / this.par) * 10 * m.difficulty));
    const careBonus = Math.round((100 - v.damage) / 100 * 5 * m.difficulty);
    const total = this.points + timeBonus + careBonus, max = m.stages.reduce((a, s) => a + s.target, 0) + 15 * m.difficulty;
    const medal = total >= max * 0.86 && this.resets === 0 ? "gold" : total >= max * 0.62 ? "silver" : "bronze";
    this.result = { trail: this.trailId, rig: this.rig.id, time: this.clock, damage: Math.round(v.damage), resets: this.resets, stagePoints: this.points, timeBonus, careBonus, total, max, medal, par: this.par };
    setTimeout(() => this.app.finished(this.result), 1600);
  }
  togglePause() { if (this.done) return; this.paused = !this.paused; this.app.paused(this.paused); this.sound.update(this.veh, this.paused); this.last = performance.now(); }

  // ---------------------------------------------------------------- camera and drawing
  _camera(dt, snap) {
    const v = this.veh, w = this.world, cam = this.camera, p = v.p, canvas = this.app.canvas;
    const aspect = canvas.width / Math.max(1, canvas.height), portrait = aspect < 0.9;
    cam.aspect = aspect; cam.fov = portrait ? 72 : 60; cam.updateProjectionMatrix();
    const hd = v.heading();
    if (this.orbitT > 0 && !this.drag) { this.orbitT -= dt; } else if (!this.drag) this.orbit *= 1 - Math.min(1, dt * 2.5);
    let dy = hd - this.camYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    this.camYaw += dy * (snap ? 1 : Math.min(1, dt * 3.2));
    const yaw = this.camYaw + this.orbit;
    let tx, ty, tz, lx, ly, lz;
    if (this.drone > 0) {
      this.drone -= dt; const o = {}; w.pathAt(this.s + 45 + (9 - this.drone) * 9, o); const gy = w.height(o.x, o.z);
      tx = o.x - o.hx * 30; tz = o.z - o.hz * 30; ty = gy + 38; lx = o.x + o.hx * 30; lz = o.z + o.hz * 30; ly = w.height(lx, lz);
    } else if (this.cam === 2) {            // over the bonnet
      const t = [0, 0, 0]; v.toWorld(0, this.rig.roof - v.cgH - 0.25, -v.a + this.rig.ws + 0.6, t); tx = t[0]; ty = t[1]; tz = t[2];
      v.toWorld(0, this.rig.hood - v.cgH - 0.3, -v.a - 12, t); lx = t[0]; ly = t[1]; lz = t[2];
    } else if (this.cam === 3) {            // by the front wheel, the spotter's view
      const t = [0, 0, 0]; v.toWorld(-this.rig.w * 1.35, 0.25, -v.a - 2.6, t); tx = t[0]; ty = Math.max(t[1], w.height(t[0], t[2]) + 0.5); tz = t[2];
      v.toWorld(0, -0.1, -v.a * 0.3, t); lx = t[0]; ly = t[1]; lz = t[2];
    } else {
      const far = this.cam === 1, dist = (far ? 12.5 : 7.2) + v.L * 0.35 + (portrait ? 1.8 : 0) + Math.min(3, v.speed * 0.12), pitch = (far ? 0.42 : 0.24) + this.camPitch;
      tx = p[0] - Math.sin(yaw) * dist * Math.cos(pitch); tz = p[2] + Math.cos(yaw) * dist * Math.cos(pitch); ty = p[1] + 0.9 + dist * Math.sin(pitch);
      // keep the ground from getting between the camera and the rig
      let lift = 0;
      for (let k = 1; k <= 6; k++) { const u = k / 6, x = p[0] + (tx - p[0]) * u, z = p[2] + (tz - p[2]) * u, y = p[1] + 0.9 + (ty - p[1] - 0.9) * u; lift = Math.max(lift, (w.height(x, z) + 0.7 - y) / u); }
      ty += Math.min(lift, 14);
      lx = p[0] + Math.sin(yaw) * 2.5; lz = p[2] - Math.cos(yaw) * 2.5; ly = p[1] + (portrait ? -0.9 : 0.7);
    }
    if (snap || this.cam >= 2 && this.drone <= 0) cam.position.set(tx, ty, tz);
    else { const k = Math.min(1, dt * (this.drone > 0 ? 2 : 6)); cam.position.x += (tx - cam.position.x) * k; cam.position.y += (ty - cam.position.y) * k; cam.position.z += (tz - cam.position.z) * k; }
    this._look = this._look || new THREE.Vector3(lx, ly, lz);
    const k = snap ? 1 : Math.min(1, dt * 10); this._look.x += (lx - this._look.x) * k; this._look.y += (ly - this._look.y) * k; this._look.z += (lz - this._look.z) * k;
    cam.lookAt(this._look);
  }
  render() {
    const dt = Math.min(0.1, (performance.now() - (this._lr || performance.now())) / 1000 || 0.016); this._lr = performance.now();
    const v = this.veh;
    this.app.fit();
    this.model.sync();
    this._camera(this.app.hooks && this.app.hooks.dt || dt);
    const c = this.camera.position;
    this.view.update(v.p[0], v.p[2], 1, this.q);
    this.sky.follow(v.p, c);
    this.markers.update(this.s, this.gear.has("spotter"));
    this.recovery.update(v, this.world);
    this.renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.running = false;
    const c = this.app.canvas; c.removeEventListener("pointerdown", this._pd); c.removeEventListener("pointermove", this._pm); c.removeEventListener("pointerup", this._pu); c.removeEventListener("pointercancel", this._pu);
    for (const k of ["view", "forest", "water", "markers", "parts", "recovery", "sky", "hud"]) if (this[k]) this[k].dispose();
    if (this.scene) this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.sound.update({ rpm: 0, load: 0, stalled: 1, wheels: [], fwdSpeed: 0 }, true);
  }
}
