import { sign } from "./signs.js";
// The drag strip: two lanes, a start tree and a timed run over an eighth, a quarter or half a mile.
// A run is timed the way a real strip does it: the reaction time is from the green light to the rig's nose leaving the
// start line, the elapsed time is from there to the finish line, and the trap speed is the speed across that line.
// Leaving before the green is a red light and loses the race. The other lane is the convoy rig driven by the computer
// (the same rig as yours when none is picked), or, in an online room, the other drivers: whoever presses Start sets the
// tree off for everyone, and each rig is timed in its own browser.
import * as THREE from "../vendor/three.module.min.js";
import { DragDriver, DRAG_LEVELS } from "./race-driver.js";

export const DRAG_DISTS = [["1/8 mile", 201.168, "Eighth mile"], ["1/4 mile", 402.336, "Quarter mile"], ["1/2 mile", 804.672, "Half mile"]];
const LINE = 60;                    // where the start line is along the strip, m
const LANE = 4.5;                   // each lane's centre from the middle of the strip, m
const ROLL = 0.3;                   // how far the nose rolls before the clocks see it leave, m (a strip's one foot of roll-out)
const LATE = 0.4;
const MPH = 2.23694;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const secs = t => t.toFixed(3) + " s";

export class Drag {
  constructor(game) {
    this.g = game; this.w = game.world; this.i = Math.max(0, Math.min(2, (game.app.save && game.app.save.dragDist) | 0 || 1));
    if (!(game.app.save && "dragDist" in game.app.save)) this.i = 1;
    this.level = DRAG_LEVELS[game.app.save && game.app.save.dragLevel] ? game.app.save.dragLevel : "medium";      // how good the driver in the other lane is
    this.state = "staged"; this.t = 0; this.pre = 0; this.me = null; this.cpu = null; this.others = new Map(); this.lit = -1;
    // the strip's own direction, taken from its two ends (the baked line is rounded to whole metres, so one step of it points a little off)
    const o = {}, e = {}; this.w.pathAt(LINE, o); this.w.pathAt(Math.min(this.w.length - 20, LINE + 1300), e);
    { const dx = e.x - o.x, dz = e.z - o.z, n = Math.hypot(dx, dz) || 1; o.hx = dx / n; o.hz = dz / n; }
    this.o = o; this._f = [0, 0, 0];
    this._build();
  }
  // how far along the strip a point is from the start line, and how far to the right of its middle
  along(p) { return (p[0] - this.o.x) * this.o.hx + (p[2] - this.o.z) * this.o.hz; }
  side(p) { return (p[0] - this.o.x) * -this.o.hz + (p[2] - this.o.z) * this.o.hx; }
  at(a, lat, y = 0) { const o = this.o; return new THREE.Vector3(o.x + o.hx * a - o.hz * lat, this.w.height(o.x + o.hx * a - o.hz * lat, o.z + o.hz * a + o.hx * lat) + y, o.z + o.hz * a + o.hx * lat); }
  nose(veh) { return this.along(veh.hook(1, this._f)); }
  lane() {
    const g = this.g; if (!g.net) return LANE;
    if (g.net.local) return g.net.first ? -LANE : LANE;      // split screen: known before the other rig has loaded
    const ids = [...new Set([g.net.you, ...(g.remotes.size ? g.remotes.keys() : g.net.drivers.map(d => d.id))])].sort(), k = Math.max(0, ids.indexOf(g.net.you));
    return ids.length <= 2 ? (k ? LANE : -LANE) : [-6.6, -2.2, 2.2, 6.6][k % 4];
  }

  // ------------------------------------------------------------ the strip's furniture
  _build() {
    const g = this.group = new THREE.Group(); this.g.scene.add(g); this.mats = [];
    const o = this.o, yaw = Math.atan2(o.hx, o.hz), hw = (this.w.meta.paved.width || 18) / 2;
    const mat = (p) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }, p)); this.mats.push(m); return m; };
    const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const band = (a, len, wide, m, lat = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(wide, len).rotateX(-Math.PI / 2), m); q.position.copy(this.at(a, lat, 0.09)); q.rotation.y = yaw; q.receiveShadow = true; g.add(q); return q; };
    const white = mat({ color: 0xf0efe8 });
    // the start line, the lane line down the middle and each finish line
    band(0, 0.3, hw * 2 - 0.5, white); band(-0.75, 0.12, hw * 2 - 0.5, white);
    { const t = tex(32, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = "#f0efe8"; x.fillRect(0, 0, w, h * 0.5); }); t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 880 / 9);
      band(400, 880, 0.16, mat({ map: t, transparent: true, alphaTest: 0.5 })); }
    const cheq = tex(512, 32, (x) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f2f2ee"; x.fillRect(i * 16, j * 16, 16, 16); } });
    const cm = mat({ map: cheq }), post = mat({ color: 0x8a8d90, metalness: 0.7, roughness: 0.4, polygonOffset: false });
    DRAG_DISTS.forEach(([name, d]) => {
      band(d, 1.1, hw * 2 - 0.5, cm);
      // a board each side of the strip that names the line
      for (const side of [-1,1]) {
        const p = this.at(d, side * (hw + 1.6), 2.5);
        sign(this.w, "drag", p.x, p.y, p.z, yaw + Math.PI, 2.4, 1.2, name.replace(" mile", ""), { sub: "MILE" });
      }
    });
    // the tree: a post between the lanes with three ambers, a green and a red for each side
    const tree = new THREE.Group(); tree.position.copy(this.at(12, 0)); tree.rotation.y = yaw; g.add(tree);
    const dark = mat({ color: 0x15171a, roughness: 0.5, metalness: 0.4, polygonOffset: false });
    { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 12), post); p.position.y = 1.65; p.castShadow = true; tree.add(p);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.12, 16), dark); base.position.y = 0.06; tree.add(base);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 0.16), dark); head.position.y = 2.3; head.castShadow = true; tree.add(head); }
    this.bulbs = [];
    const cols = [0xffb21a, 0xffb21a, 0xffb21a, 0x2cff5a, 0xff2a1a];
    cols.forEach((c, k) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: c, emissiveIntensity: 0, roughness: 0.35 }); this.mats.push(m); this.bulbs.push(m);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.12), dark); arm.position.set(s * 0.36, 3.15 - k * 0.38, 0); arm.castShadow = true; tree.add(arm);
        const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 16, 1, true).rotateX(Math.PI / 2), dark); hood.position.set(s * 0.46, 3.15 - k * 0.38, -0.1); tree.add(hood);
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10), m); b.scale.z = 0.5; b.position.set(s * 0.46, 3.15 - k * 0.38, -0.07); tree.add(b);
      }
    });
    this.glow = new THREE.PointLight(0xffb21a, 0, 14, 2); this.glow.position.set(0, 2.4, -0.6); tree.add(this.glow);
  }
  _lights(n) {                      // -1 none, 0..2 that many ambers and one more, 3 green, 4 red
    if (n === this.lit) return; this.lit = n;
    this.bulbs.forEach((m, k) => { m.emissiveIntensity = (n >= 0 && n < 3 ? k === n : k === n) ? 3.2 : 0; });
    this.glow.intensity = n < 0 ? 0 : 5; this.glow.color.setHex(n === 3 ? 0x2cff5a : n === 4 ? 0xff2a1a : 0xffb21a);
    if (this.dots) this.dots.forEach((d, k) => d.classList.toggle("on", k === n));
    if (this.treeEl) { this.treeEl.hidden = n < 0; this.bar.classList.toggle("lit", n >= 0); }
  }

  // ------------------------------------------------------------ the keys and the time slip
  ui() {
    const root = this.g.hud.root, bar = this.bar = el("div", "dragbar");
    this.distKeys = DRAG_DISTS.map(([name], k) => { const b = el("button", "key", name.replace(" mile", "")); b.type = "button"; b.title = "Race over " + name; b.onclick = () => this.pick(k); bar.append(b); return b; });
    // how good the other lane's driver is: one key that goes round Easy, Medium and Hard. Not in a room, where people drive the other lanes.
    if (!this.g.net) { const b = this.lvl = el("button", "key key-level"); b.type = "button"; b.onclick = () => this.harder(); bar.append(b); }
    this.go = el("button", "key key-go", "Start"); this.go.type = "button"; this.go.onclick = () => this.press(); bar.append(this.go);
    const tree = this.treeEl = el("div", "dragtree"); tree.hidden = true; this.dots = ["a", "a", "a", "g", "r"].map(c => { const d = el("i", c); tree.append(d); return d; });
    const slip = this.slip = el("div", "dragslip"); slip.hidden = true; slip.onclick = () => { slip.hidden = true; };
    const hud = this.g.hud; if (hud.top) hud.top.prepend(bar); else root.append(bar);      // the distance keys take the progress box's place in the top row
    bar.append(tree); root.append(slip); this._keys();      // the start lights take the distance keys' place while a run is on (the keys are off then anyway)
    // the strip has no trail to follow: its own keys take the progress box's place, and the convoy keys and the orange line go
    root.classList.add("is-drag"); const act = this.g.hud.act || {}; for (const k of ["convoy", "jump", "strap"]) if (act[k]) act[k].classList.add("no-drag");
    if (this.g.markers) this.g.markers.hide();
    this.g.hud.tip("Pick a distance and press Start. Leave on the green light." + (this.lvl ? " The " + DRAG_LEVELS[this.level].name + " key sets how good the other driver is." : ""), 7);
  }
  _keys() {
    if (!this.bar) return;
    this.distKeys.forEach((b, k) => { b.setAttribute("aria-pressed", k === this.i ? "true" : "false"); b.disabled = this.racing(); });
    if (this.lvl) { const L = DRAG_LEVELS[this.level]; this.lvl.textContent = L.name; this.lvl.disabled = this.racing(); this.lvl.title = "The other driver: " + L.name + ". Press to change"; this.lvl.setAttribute("aria-label", this.lvl.title); }
    this.go.textContent = this.state === "staged" ? "Start" : "Line up"; this.go.title = this.state === "staged" ? "Start the lights (Enter)" : "Back to the line for another run (Enter)";
  }
  // the lights are running or this rig is still on its way down the strip
  racing() { return (this.state === "tree" || this.state === "run") && !!this.me && this.me.et == null && !this.me.foul && !(this.t > 10 && this.nose(this.g.veh) < this.t * 3); }      // (under 3 m/s all told: not on a run, only rolling)
  // Waiting on the line. Nothing may push a rig off it then: another one can be in the same place for a moment, as a driver
  // who comes back into the room (a new rig, a dropped connection) has a new seat, and with it everyone's lane may change.
  still() { return (this.state === "staged" || this.state === "tree") && this.nose(this.g.veh) < ROLL; }
  // On the line the rig is held on its brakes until the driver gives it throttle, so it cannot creep through the beam.
  // After lining up it is held until the gas has been let go once: a thumb still on it from the last run rolled the rig over
  // the line, where no run could start (the owner, 2026-12-27). Never let go, it leaves a slow LATE s after the green.
  hold(inp) { if (inp.drive < 0.05 || inp.brake > 0.2 || this.state === "run" && this.t > LATE) this.held = false; return (this.state === "staged" || this.state === "tree" || this.held) && (inp.drive < 0.05 || this.held) && this.nose(this.g.veh) < ROLL ? Object.assign({}, inp, { drive: 0, brake: 1 }) : inp; }
  pick(k) { if (this.racing()) return; this.i = k; const a = this.g.app; if (a.save) { a.save.dragDist = k; a.persist && a.persist(); } this._keys(); }
  harder() {
    if (this.racing()) return; const ids = Object.keys(DRAG_LEVELS), a = this.g.app; this.level = ids[(ids.indexOf(this.level) + 1) % ids.length]; if (a.save) { a.save.dragLevel = this.level; a.persist && a.persist(); } this._keys();
    this.g.hud.say({ easy: "Easy: slow off the line, and fumbles the gears.", medium: "Medium: an ordinary driver, a good one now and then.", hard: "Hard: off with the green, on launch control. It takes a very good start." }[this.level], 3);
  }
  // Someone came or went: with more than two in the room everyone's lane moves over, so whoever is waiting on the line lines up again.
  crowd() { if (this.state === "staged" && this.nose(this.g.veh) < ROLL) this.g._spawn(0); }
  press() {
    const g = this.g; if (g.check && g.check.open) return g.check.press();
    if (this.state === "staged") { if (this._friends()) g.check.press(this.i); else this.start(this.i, 1.1 + Math.random() * 1.3); }
    // Line up is the next run, not only the way back to the line (the owner, 2026-12-27: "it doesn't start the drag race over
    // again"): the lights follow by themselves, or with others here everyone is asked.
    else { g._spawn(0); this.held = true; if (this._friends()) g.check.press(this.i); else { this.start(this.i, 2 + Math.random() * 1.3); g.hud.say("Lined up. Watch the lights.", 3); } }
  }

  _friends() { const g = this.g; return !!g.check && [...g.remotes.values()].some(r => r && r.seen); }
  // With other drivers here Start asks them first (ReadyCheck in together.js); when all are set the lights run for those who are in.
  what(i) { return "a run: " + DRAG_DISTS[Math.max(0, Math.min(2, i | 0))][0]; }
  begin(i, ids) { const pre = 1.1 + Math.random() * 1.3; this.ids = ids; this._tell(i, pre, 0); this.g.app.clearDrive(); this.start(i, pre); }
  _tell(i, pre, again) { this.g.net.event("drag", { n: [i, Math.round(pre * 1000), again, ...(this.ids || [])] }); }
  _without(e, r) { const ids = e.n.slice(3), me = +String(this.g.net.you).replace(/\D/g, ""); if (this.g.check) this.g.check.close(); if (ids.length && !ids.includes(me)) { this.g.hud.say(r.name + "'s run is on without you.", 3); return true; } this.ids = ids; return false; }

  // ------------------------------------------------------------ a run
  // Put the rigs on the line, each nose just behind it.
  stage() {
    const g = this.g, o = this.o, put = (veh, lat) => {
      let a = -3;
      for (let k = 0; k < 2; k++) {
        veh.place(o.x + o.hx * a - o.hz * lat, o.z + o.hz * a + o.hx * lat, Math.atan2(o.hx, -o.hz)); veh.winch = null; veh.strap = null; veh.push = null;
        // a rig comes back from the far end with its wheels turned, its tyres spinning or still in the air on its thrusters
        if (veh === g.veh && g.gadgets) g.gadgets.home();
        veh.steer = 0; veh.man = null; for (const wh of veh.wheels) { wh.spin = 0; wh.dLat = 0; wh.dLong = 0; }
        for (let i = 0; i < 90; i++) veh.step(1 / 60, HOLD);
        a += -0.12 - this.nose(veh);
      }
      veh.events.length = 0;
    };
    const mine = this.lane(); put(g.veh, mine);
    const c = g.convoy; if (c && !c.remote) { c.unstrap && c.unstrap(); put(c.veh, -mine); c.drag = dt => this._cpu(dt); c.i = this.w.nearestOnPath(c.veh.p[0], c.veh.p[2]); c.s = this.w.ns; }
    g.pi = this.w.nearestOnPath(g.veh.p[0], g.veh.p[2]); g.s = this.w.ns; g.camYaw = g.veh.heading(); g.aim = false;
    g.veh.damage = 0;
    this.state = "staged"; this.t = 0; this.me = null; this.cpu = null; this.others.clear(); this._lights(-1); if (this.slip) this.slip.hidden = true; this._keys();
    // the view comes with it at once: the ground round the line, and the camera behind the rig instead of flying back up the strip
    if (g.hud && g.view) { g.world.want(g.s); for (let i = 0; i < 12; i++) if (!g.view.update(g.veh.p[0], g.veh.p[2], 6)) break; g.input.steer = 0; g._camera(1, true); }
  }
  again(pre) { this.state = "done"; this.start(this.i, pre); this.held = true; }
  start(i, pre) {
    if (this.racing()) return; if (this.state === "tree" || this.state === "run") this.state = "done";
    this.i = i; if (Math.abs(this.side(this.g.veh.p) - this.lane()) > 0.5 || this.nose(this.g.veh) > ROLL || this.nose(this.g.veh) < -2 || Math.abs(this.g.veh.fwdSpeed) > 0.5 || this.state !== "staged") { this.g._spawn(0); this.held = true; }
    this.state = "tree"; this.t = -(pre + 1.5); this.me = { rt: null, et: null, mph: 0, foul: false }; this.others.clear();
    this.cpu = this.g.convoy && !this.g.convoy.remote ? { rt: null, et: null, mph: 0, foul: false, drv: new DragDriver(this.g.convoy.veh, this.level) } : null;
    if (this.slip) this.slip.hidden = true; this._keys();
  }
  // Timing for one rig over this step: `r` is its record, `a0` and `a1` its nose before and after.
  _clock(r, veh, a1, dt) {
    const v = Math.max(0.01, veh.fwdSpeed), d = DRAG_DISTS[this.i][1], back = x => this.t - Math.max(0, Math.min(dt, (a1 - x) / v));
    if (r.rt == null && a1 > ROLL) { r.rt = back(ROLL); if (r.rt < 0) r.foul = true; }
    if (r.rt != null && r.et == null && a1 >= d) { r.et = back(d) - r.rt; r.mph = veh.fwdSpeed * MPH; return true; }
    return false;
  }
  update(dt) {
    const g = this.g, v = g.veh;
    if (this.state === "tree" || this.state === "run") {
      this.t += dt;
      const lamp = this.me.foul ? 4 : this.t >= 0 ? 3 : this.t >= -0.5 ? 2 : this.t >= -1.0 ? 1 : this.t >= -1.5 ? 0 : -1;
      if (this.t >= 0 && this.state === "tree") { this.state = "run"; g.sound.click && g.sound.click(); }
      const a = this.nose(v);
      if (this.me.et == null && this._clock(this.me, v, a, dt)) this._mine();
      if (this.me.foul && !this.me.told) { this.me.told = true; this._keys(); g.hud.call("Red light", "You left " + secs(-this.me.rt) + " early. Back to the line: the lights run again."); this.me.again = this.t + 1.4; }
      // a jumped start: everyone is put back on the line and the lights run again, online too (the owner: "the race only
      // happens when no one jumps"). Gas alone cannot be held through the tree; brake and gas together hold the rig on
      // the line with launch control armed (or in a burnout).
      if (this.me.again != null && this.t >= this.me.again) { const pre = 1.1 + Math.random() * 1.3; if (g.net) this._tell(this.i, pre, 1); this.again(pre); return; }
      this._lights(this.t > 2.5 && !this.me.foul ? -1 : lamp);
      const c = this.cpu; if (c && g.convoy && c.et == null && this._clock(c, g.convoy.veh, this.nose(g.convoy.veh), dt)) this._slip();
      if (this.t > 90 || ((this.me.et != null || this.me.foul) && (!c || c.et != null) && this.t > 3)) { this.state = "done"; this._lights(-1); this._keys(); }
    }
    // rolled off the line without a start: the keys offer to line up again
    else if (this.state === "staged" && this.nose(v) > 4) { this.state = "off"; this._keys(); if (!g.kid) g.hud.say("That was not a run: the lights had not started. Press Line up and they will.", 4); }
  }
  // The computer in the other lane: how good it is, is its driver's business (DragDriver in js/race-driver.js). This keeps it in its lane.
  _cpu(dt) {
    const c = this.cpu, veh = this.g.convoy.veh, o = this.o;
    if (!c || this.state === "staged" || this.state === "off") return HOLD;
    const P = c.et == null && c.drv.pedals(dt, this.t), a = this.nose(veh); if (c.et == null && !P) return HOLD; if (P && P.brake) return Object.assign({}, HOLD, P);
    const lat = -this.lane() + c.drv.drift(this.t), ax = a + 14 + veh.fwdSpeed * 0.6, tx = o.x + o.hx * ax - o.hz * lat, tz = o.z + o.hz * ax + o.hx * lat;
    let err = Math.atan2(tx - veh.p[0], -(tz - veh.p[2])) - veh.heading(); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, err * 2.2));
    if (c.et != null) { const slow = veh.fwdSpeed > 0.4; return { drive: 0, brake: slow ? 0.7 : 1, steer, reverse: false, handbrake: !slow }; }
    return { drive: P.drive, brake: 0, steer, reverse: false, handbrake: false };
  }
  _mine() {
    const g = this.g, m = this.me, a = g.app, key = g.rig.id + ":" + this.i;
    if (!m.foul && a.save) { const all = a.save.drag || (a.save.drag = {}), was = all[key]; m.best = !was || m.et < was.et; if (m.best) { all[key] = { et: +m.et.toFixed(3), mph: +m.mph.toFixed(1) }; a.persist && a.persist(); } m.was = was; }
    if (g.net && !m.foul) g.net.event("dragdone", { n: [this.i, Math.round(m.rt * 1000), Math.round(m.et * 1000), Math.round(m.mph * 10), 0] });
    g.sound.click && g.sound.click(); this._keys(); this._slip();
  }
  // Another driver's time came in, or they started the tree.
  event(e, r) {
    if (e.kind === "drag" && e.n && this._without(e, r)) return true;
    if (e.kind === "drag" && e.n && e.n[2]) { this.i = Math.max(0, Math.min(2, e.n[0] | 0)); this.again(Math.max(0.5, Math.min(4, e.n[1] / 1000))); this.g.hud.call("Red light", r.name + " jumped the start. Back to the line: the lights run again."); return true; }
    if (e.kind === "drag" && e.n) { this.g.app.clearDrive(); this.start(Math.max(0, Math.min(2, e.n[0] | 0)), Math.max(0.5, Math.min(4, e.n[1] / 1000))); this.g.hud.say(r.name + " started the lights.", 3); return true; }
    if (e.kind === "dragdone" && e.n) { this.others.set(r.id, { name: r.name, rt: e.n[1] / 1000, et: e.n[2] / 1000, mph: e.n[3] / 10, foul: !!e.n[4] }); this._slip(); return true; }
    return false;
  }
  // The time slip: every finished rig's reaction, elapsed time and trap speed, and who won.
  _slip() {
    const m = this.me, s = this.slip; if (!s || !m || (m.et == null && !m.foul)) return;
    const g = this.g, rows = [{ name: "You", r: m }];
    if (this.cpu && (this.cpu.et != null)) rows.push({ name: g.convoy.rig.name, r: this.cpu });
    for (const o of this.others.values()) rows.push({ name: o.name, r: o });
    const total = r => r.foul ? Infinity : r.rt + r.et, best = rows.slice().sort((x, y) => total(x.r) - total(y.r));
    s.innerHTML = ""; s.append(el("h4", null, DRAG_DISTS[this.i][2]));
    const t = el("div", "rows"); ["", "Reaction", "Time", "Trap"].forEach(h => t.append(el("span", "h", h)));
    for (const { name, r } of rows) { t.append(el("b", null, name), el("span", null, r.foul ? "red light" : secs(r.rt)), el("span", "big", r.foul ? "" : secs(r.et)), el("span", null, r.foul ? "" : r.mph.toFixed(1) + " mph")); }
    s.append(t);
    let line = "";
    if (rows.length > 1 && isFinite(total(best[0].r))) { const w = best[0], gap = total(best[1].r) - total(w.r); line = (w.r === m ? "You win" : w.name + " wins") + (isFinite(gap) ? " by " + gap.toFixed(3) + " s" : " on the red light"); }
    else if (rows.length === 1 && this.cpu && !m.foul) line = "Waiting for " + g.convoy.rig.name + "…";
    if (line) s.append(el("p", "win", line));
    if (!m.foul) s.append(el("p", null, m.best ? (m.was ? "Your best in this rig, down from " + secs(m.was.et) + "." : "Your first time in this rig.") : "Your best in this rig: " + secs(m.was.et) + " at " + m.was.mph.toFixed(1) + " mph."));
    s.hidden = false;
  }
  dispose() {
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.mats) { if (m.map) m.map.dispose(); m.dispose(); } this.group.removeFromParent();
    for (const e of [this.bar, this.treeEl, this.slip]) if (e) e.remove();
    if (this.g.hud && this.g.hud.root) this.g.hud.root.classList.remove("is-drag");
  }
}
