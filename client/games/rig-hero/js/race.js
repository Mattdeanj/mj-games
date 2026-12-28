// Racing: the game mode where the other rigs are trying to beat you to the finish (the rules are in race-core.js, the
// computer's driving in race-driver.js). Everyone lines up at the trailhead, three lights and a green send them off, the
// stats box and the progress bar show who is where, and the first over the finish line wins.
//  - Against the computer (the Race tile): one to three rigs, each the vehicle and setup picked for it, all at one level.
//  - With friends (an online room, a split screen): the Race key asks everyone (ReadyCheck in together.js). When all have
//    answered, those who are in are lined up at the trailhead and the lights run at the same moment on every screen; whoever
//    sits it out drives on. Each browser drives its own rig as ever; this file only agrees the start and the finish and keeps score.
// You keep every key you have on a plain run (Skip, the progress bar, Retry, Back to trail). A skip ahead means your
// result is not counted as a win; Back to trail holds you still for a few seconds instead of adding time.
import * as THREE from "../vendor/three.module.min.js";
import { Racer, shove, order, gridSlot, finishAt, standOn, raceEnd, raceEnds, place, LEVELS, RESET_HOLD, SPOT_HOLD } from "./race-core.js";
import { buildRig, loadRig } from "./rig-model.js";
import { Grime } from "./grime.js";
import { nameTag } from "./remote.js";
import { RIG } from "./rigs.js";
import { wheelSpray } from "./scenery.js";
import { fmtTime } from "./hud.js";

export { raceEnds, LEVELS, RESET_HOLD, SPOT_HOLD };
const LIGHTS = 3.3, SEEN = 450;      // seconds from the first red light to the green; how far off a rival's rig is still drawn, m
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = id => +String(id).replace(/\D/g, "") || 0;      // a driver's id as a number, as a message carries it
const COLORS = ["#ff7a59", "#5fc8ff", "#c79bff"];

export class Race {
  // setup: { level, end, cars: [{ rig, gear: [ids] }] } against the computer; null in an online room
  constructor(game, setup) {
    this.g = game; this.w = game.world; this.setup = setup; this.cars = []; this.t = -99; this.fin = 0; this.posN = 1; this.count = 0;
    this.state = setup ? "grid" : "idle";      // idle (online, no race called) · grid · lights · run · over (you have finished)
    this.me = { me: true, name: "You", veh: null, done: false, time: 0, get s() { return game.s; } };
    this.field = [this.me]; this._o = {}; this.ids = []; this.names = new Set(); this._checkT = 0; this.rivals = [];
    if (setup) this.fin = finishAt(this.w, raceEnd(this.w, setup.end));
  }
  get finish() { return this.state === "idle" ? 0 : this.fin; }
  get on() { return this.state === "lights" || this.state === "run"; }
  // the computer's rigs: built before the first frame, like the player's own
  async load() {
    const g = this.g, names = new Map(), all = [], others = () => { const T = g.city && g.city.traffic; if (!T) return this.field; all.length = 0; all.push(...this.field, ...T.along(this.w)); return all; };      // in a city its cars are in the way like any rig
    for (let k = 0; k < this.setup.cars.length; k++) {
      const c = this.setup.cars[k], rig = RIG[c.rig]; if (!rig) continue;
      let asset; try { asset = await loadRig(rig); } catch (e) { console.error(e); continue; }
      const n = (names.get(rig.name) || 0) + 1; names.set(rig.name, n);
      const r = new Racer(this.w, rig, c.gear, this.setup.level, { finish: this.fin, others, line: g.city ? g.city.raceLine() : null, seed: k + 1, name: n > 1 ? rig.name + " " + n : rig.name });
      r.veh.rain = g.rain; r.color = COLORS[k % COLORS.length];
      r.model = buildRig(rig, r.veh, r.gear, asset); g.scene.add(r.model.root);
      r.grime = new Grime(r.model, r.veh, g._grimeCols[0], g._grimeCols[1]);
      r.tag = nameTag(r.name); g.scene.add(r.tag);
      this.cars.push(r); this.field.push(r);
    }
  }
  // ---------------------------------------------------------------- the start
  // Everyone onto the grid. Against the computer you have the front row with the first of them beside you; in a room the
  // slots go by seat, the same on every screen.
  grid() {
    const g = this.g, w = this.w; this.me.veh = g.veh; this.me.done = false;
    let mine = 0, n = this.cars.length + 1;
    if (g.net) { mine = Math.max(0, this.ids.indexOf(num(g.net.you))); n = this.ids.length; }
    const at = gridSlot(mine, n, w.startS), s = standOn(w, g.veh, at.s, at.lat); w.pathAt(s, this._o);
    g.pi = w.nearestOnPath(g.veh.p[0], g.veh.p[2]); g.s = w.ns; g.camYaw = g.veh.heading(); g.veh.events.length = 0; g.veh.damage = 0;
    this.cars.forEach((r, k) => { const q = gridSlot(k + 1, n, w.startS); r.stand(q.s, q.lat); r.done = false; r.hold = 0; r.resets = r.spotted = 0; r.best = r.s; r.bestT = -1; });
    this._gate();
  }
  // The lights. Offline: as the run starts. Online: when someone presses Race (theirs and everyone else's, by the event).
  // late: seconds since the call went out from the one who made it, so the green comes at the same moment everywhere.
  begin(late = 0) { this.state = "lights"; this.t = -LIGHTS - 1.2 + late; this.zero = this.g.net ? performance.now() - this.t * 1000 : 0; this.count = -1; this.posN = 1; if (this.lamps) this._lamps(-1); this._standings(); }
  // An online room: line everyone up and start. `fin`: where it ends, metres along; sent with the call so every screen agrees.
  // ids: who is in it, as numbers (num). A race again after the last one starts from here too, whatever menu is open.
  launch(fin, who, ids, late) {
    const g = this.g; if (this.on) return false; g.app.clearDrive(); g.busy = 0; g._then = null; g.done = false; g.result = null; this.ids = ids; this.order = null;
    this.names = new Set([...g.remotes.values()].filter(r => r && ids.includes(num(r.id))).map(r => r.name));      // (a racer whose connection drops comes back under a new id)
    this.fin = finishAt(this.w, Math.max((this.w.startS || 0) + 200, fin)); this.done = new Map(); this.rivals = [];
    if (g.convoy && g.convoy.strap) g.convoy.unstrap(true); g.veh.winch = null;
    g.clock = 0; g.penalty = 0; g.resets = 0; g.skipped = false; g.obNext = 0; g.obState = []; g.obTold = -1; g.obHelp = false; g.checkS = 0; g.splits = null; g.secNext = 0;
    this.state = "grid"; if (g.veh.man) { g.veh.man = null; if (g.gadgets) g.gadgets.set("fly", false); } g._spawn(0); this.begin(late); g._camera(1, true); g.hud.sync(); this._marks();
    g.hud.flash(who ? who + " called a race" : "Race", "To the " + this._goal(this.fin) + ". Go on the green.");
    return true;
  }
  press() {
    const g = this.g; if (!g.net || this.on || !g.check) return;
    g.check.press(Math.round(raceEnd(this.w, (g.app.save.race && g.app.save.race.end) || "short")));
  }
  what(fin) { return "a race to the " + this._goal(finishAt(this.w, fin)); }
  _goal(fin) { return fin >= (this.w.finishS || this.w.length) - 9 ? "end of the trail" : "finish gate, " + ((fin - (this.w.startS || 0)) / 1609.34).toFixed(1) + " miles"; }
  // Everyone is set (the caller's screen decides that).
  go(fin, ids) { const net = this.g.net; net.event("race", { n: [fin, Math.round(Math.min(1, net.lag) * 1000), Math.round(performance.now()), ...ids] }); this.launch(fin, "", ids, 0); }
  _racing(r) { return this.ids.includes(num(r.id)) || this.names.has(r.name); }
  // From the room: someone called a race, or finished one.
  event(e, r) {
    if (e.kind === "race" && e.n) {
      const g = this.g, ids = e.n.slice(3); if (g.check) g.check.close();
      if (!ids.includes(num(g.net.you))) { g.hud.say(r.name + "'s race is on without you. Drive on."); return true; }
      // How long ago it was sent: their clock then, against their clock now. Their position reports say how far it runs ahead of
      // ours, less the trip (remote.js, `lead`), and the trip is what both links measured. So a screen busy drawing is not late.
      const ago = r.near ? 0 : performance.now() / 1000 + (r.lead || 0) + e.n[1] / 1000 + g.net.lag - e.n[2] / 1000;
      this.launch(e.n[0], r.name, ids, Math.max(0, Math.min(3, ago))); return true;
    }
    if (e.kind === "racedone" && e.n) { if (this.done) this.done.set(r.id, { time: e.n[0] / 1000, skipped: !!e.n[1] }); if (this.state !== "idle") this.g.hud.say(r.name + " is over the line in " + fmtTime(e.n[0] / 1000) + (e.n[1] ? " (skipped ahead)." : "."), 4); return true; }
    return false;
  }
  // Held on the brakes until the green.
  // (The gas still reaches the rig: with launch control on it sits on its launch revs and goes on the green; with it off
  // the front brakes hold it and the rear tyres spin, a burnout on the grid.)
  get holding() { return this.state === "lights" || this.state === "grid"; }
  hold(inp) { if (!this.holding) return inp; const gas = inp.reverse ? 0 : Math.max(0, inp.drive); return Object.assign({}, inp, { drive: gas, brake: 1, reverse: false, handbrake: gas < 0.5 }); }

  // ---------------------------------------------------------------- running
  // Each physics step, after the player's rig has moved.
  step(dt) {
    if (this.g.net || !this.cars.length) return null;
    if (!this._vs) this._vs = [this.g.veh, ...this.cars.map(r => r.veh)]; this._vs[0] = this.g.veh;
    shove(this._vs);
    let note = null; const t = this.state === "run" || this.state === "over" ? this.t : -1;
    for (const r of this.cars) {
      if (r.frozen) continue;
      const was = r.done, n = r.step(dt, t);
      if (n) note = r.name + (n.past ? " was spotted through after three tries: held " + SPOT_HOLD + " seconds." : n.why === "over" ? " went over and was put back on the trail." : n.why === "off" ? " left the trail and was put back on it." : " got stuck and was put back on the trail.");
      if (r.done && !was) this._crossed(r);
    }
    return note;
  }
  _crossed(r) {
    const g = this.g, k = this.field.filter(q => q.done).length;
    if (this.me.done) return;
    if (k === 1) g.hud.flash(r.name + " wins", fmtTime(r.time) + " · keep going for " + place(2)); else g.hud.say(r.name + " finished " + place(k) + " in " + fmtTime(r.time) + ".", 4);
  }
  // Once a frame of the game's clock.
  update(dt) {
    const g = this.g, w = this.w; this.me.veh = g.veh;
    if (this.state === "idle") return;
    if (this.state === "lights") {
      // the lights wait for the ground under every rig on the grid, so none is left standing when they go out
      let ready = true; for (const r of this.cars) { if (!w.groundIn(r.veh.p[0], r.veh.p[2], 18)) ready = false; w.want(r.s, 320, 90); }
      if (!ready && this.setup && this.t < -LIGHTS + 0.2) return;
      this.t += dt; if (this.zero) this.t = Math.max(this.t, (performance.now() - this.zero) / 1000);      // (with friends: by the clock, so a screen that stutters is not late to the green)
      const k = this.t >= 0 ? 3 : this.t > -LIGHTS ? Math.min(2, Math.floor((this.t + LIGHTS) / (LIGHTS / 3))) : -1;
      if (k !== this.count) { this.count = k; this._lamps(k); if (k >= 0) k === 3 ? g.sound.clunk() : g.sound.click(); }
      if (this.t >= 0) { this.state = "run"; g.started = true; g.clock = this.t; g.hud.flash("Go!", this.setup ? LEVELS[this.setup.level].name + " · " + this.cars.length + (this.cars.length > 1 ? " rivals" : " rival") : "First to the finish"); }
      return;
    }
    this.t += dt;
    if (this.lamps && !this.lamps.hidden && this.t > 1.4) this.lamps.hidden = true;
    // the ground under each rival has to be in before it gets there; one that outruns it waits for it
    this._checkT -= dt;
    if (this._checkT <= 0) {
      this._checkT = 0.4;
      for (const r of this.cars) { if (!r.done) w.want(r.s, 320, 90); r.frozen = !w.groundIn(r.veh.p[0], r.veh.p[2], 18); }
      this._standings();
    }
    for (const r of this.cars) if (Math.hypot(r.veh.p[0] - g.veh.p[0], r.veh.p[2] - g.veh.p[2]) < 90) { wheelSpray(g.parts, r.veh, g.view.pal, dt, g.q * 0.6); g.tracks.update(r.veh, false); }
  }
  // Who is where. In a room the others are the room's drivers, as they report themselves.
  _standings() {
    const g = this.g; let all = this.field;
    if (g.net) { all = [this.me]; for (const r of g.remotes.values()) if (r && r.seen && this._racing(r)) { const d = this.done && this.done.get(r.id); all.push({ name: r.name, s: r.s, done: !!d, time: d ? d.time : 0, veh: r.veh, color: COLORS[(all.length - 1) % 3] }); } this.rivals = all.slice(1); }
    const o = this.order = order(all); this.posN = o.indexOf(this.me) + 1; this.of = o.length;
    this._marks();
  }
  // the line under the clock: where you are running and how far there is to go
  line(km) {
    if (this.state === "idle") return "";
    const left = Math.max(0, this.fin - this.g.s), d = km ? (left >= 1000 ? (left / 1000).toFixed(1) + " km" : Math.round(left / 10) * 10 + " m") : (left >= 320 ? (left / 1609.34).toFixed(1) + " mi" : Math.round(left * 3.281 / 50) * 50 + " ft");
    return place(this.posN) + " of " + (this.of || this.field.length) + " · " + d;
  }
  // You are over the line.
  crossed() {
    const g = this.g; this.me.done = true; this.me.time = g.clock; this._standings(); this.state = "over";
    if (g.net) g.net.event("racedone", { n: [Math.round(g.clock * 1000), g.skipped ? 1 : 0] });
  }
  result() {
    const g = this.g, o = this.order || [this.me];
    return { level: this.setup ? this.setup.level : "", online: !!g.net, pos: this.posN, of: o.length, fin: this.fin - (this.w.startS || 0), whole: this.fin >= (this.w.finishS || this.w.length) - 9,
      rows: o.map(q => ({ me: !!q.me, name: q.me ? "You" : q.name, rig: q.me ? g.rig.id : q.rig ? q.rig.id : "", done: q.done, time: q.time, behind: q.done ? 0 : Math.max(0, this.fin - q.s), resets: q.me ? g.resets : q.resets || 0, spotted: q.spotted || 0 })) };
  }

  // ---------------------------------------------------------------- on screen
  ui() {
    const g = this.g, hud = g.hud;
    const box = this.lamps = el("div", "racelamps"); box.hidden = true; box.setAttribute("role", "status"); box.setAttribute("aria-live", "assertive");
    this.dots = [0, 1, 2].map(() => { const d = el("i"); box.append(d); return d; }); this.lampText = el("b", null, ""); box.append(this.lampText);
    hud.msg.prepend(box);
    if (this.setup) { if (hud.act.swap) hud.act.swap.hidden = true; hud.root.classList.add("is-race"); }      // a new rig would be a new race
    else {
      const b = this.key = el("button", "key"); b.type = "button"; b.append(el("span", null, "Race")); b.title = g.net.local ? "Ask the other driver for a race. When you are both set, you line up at the trailhead and the lights start" : "Ask everyone for a race. When all are set, you line up at the trailhead and the lights start"; b.onclick = () => this.press();
      hud.acts.insertBefore(b, hud.actsFold); hud.act.race = b;
    }
    this._marks();
  }
  _lamps(k) {
    if (!this.lamps) return; this.lamps.hidden = false; this.lamps.classList.toggle("go", k === 3);
    this.dots.forEach((d, i) => d.classList.toggle("on", k === 3 || i <= k)); this.lampText.textContent = k === 3 ? "GO" : k < 0 ? "Ready" : String(3 - k);
  }
  // rivals on the progress bar, and the finish where the race ends short of the trail's end
  _marks() {
    const hud = this.g.hud; if (!hud || !hud.bar) return; const L = this.w.length, list = this.g.net ? this.rivals : this.cars;
    if (!this.flag && this.state !== "idle") { this.flag = el("b", "rv-fin"); hud.bar.append(this.flag); }
    if (this.flag) { this.flag.style.left = (this.fin / L * 100).toFixed(2) + "%"; this.flag.hidden = this.state === "idle" || this.fin >= L - 9; }
    this.marks = this.marks || [];
    list.forEach((r, k) => { let m = this.marks[k]; if (!m) { m = this.marks[k] = el("b", "rv"); hud.bar.append(m); } m.hidden = false; m.style.background = r.color || COLORS[k % 3]; m.title = r.name; m.style.left = Math.max(0, Math.min(100, r.s / L * 100)).toFixed(2) + "%"; });
    for (let k = list.length; k < this.marks.length; k++) this.marks[k].hidden = true;
    this.keyShow();
  }
  keyShow() { if (this.key) this.key.hidden = this.on || !!(this.g.check && this.g.check.open); }
  // the finish gate: two posts and a chequered banner over the trail
  _gate() {
    const g = this.g, w = this.w, o = this._o; if (this.gate) { g.scene.remove(this.gate); this.gate.traverse(q => { if (q.geometry) q.geometry.dispose(); }); }
    const grp = this.gate = new THREE.Group(), s = Math.min(w.length - 2, this.fin); w.pathAt(s, o);
    const half = (w.meta.paved && w.halfAt ? w.halfAt(Math.min(w.px.length - 1, Math.round(s / w.meta.pathStep))) : 3) + 1.2, H = 5.2;
    if (!this._gateMat) {
      const c = document.createElement("canvas"); c.width = 512; c.height = 64; const x = c.getContext("2d");
      for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#14110d" : "#f2efe6"; x.fillRect(i * 16, j * 16, 16, 16); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this._gateMat = [new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: 0xe0a33a, roughness: 0.55, metalness: 0.3 })];
    }
    const px = [o.x + o.hz * half, o.x - o.hz * half], pz = [o.z - o.hx * half, o.z + o.hx * half], y = Math.max(w.height(px[0], pz[0]), w.height(px[1], pz[1]), w.height(o.x, o.z));
    for (let k = 0; k < 2; k++) { const y0 = w.height(px[k], pz[k]), p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, y + H - y0, 10), this._gateMat[1]); p.position.set(px[k], (y + H + y0) / 2, pz[k]); p.castShadow = true; grp.add(p); }
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 0.9), this._gateMat[0]); ban.position.set(o.x, y + H - 0.5, o.z); ban.rotation.y = Math.atan2(o.hx, o.hz); ban.castShadow = true; grp.add(ban);
    g.scene.add(grp);
  }
  // Once a drawn frame: the rivals' models, their names over them, the dirt on them.
  sync(dt) {
    const g = this.g, cam = g.camera.position;
    for (const r of this.cars) {
      const v = r.veh, d = Math.hypot(v.p[0] - cam.x, v.p[2] - cam.z), on = d < SEEN;
      if (r.model.root.visible !== on) r.model.root.visible = on; r.tag.visible = on && d > 5;
      if (!on) continue;
      r.model.sync(r.inp); r.grime.update(dt, g.rain);
      const h = v.rig.roof - v.cgH + 0.7; r.tag.position.set(v.p[0] + v.m[3] * h, v.p[1] + v.m[4] * h, v.p[2] + v.m[5] * h);
      const sc = Math.max(0.58, Math.min(7, d * 0.046)); r.tag.scale.set(sc * r.tag.userData.aspect, sc, 1); r.tag.material.opacity = d < 8 ? Math.max(0, (d - 5) / 3) : 1;
      r.model.view?.(g.renderer, g.scene, g.camera, g.settings.quality);
    }
  }
  dispose() {
    const g = this.g;
    for (const r of this.cars) { g.scene.remove(r.tag); r.tag.material.map.dispose(); r.tag.material.dispose(); r.model.dispose && r.model.dispose(); }
    if (this.gate) g.scene.remove(this.gate); if (this._gateMat) for (const m of this._gateMat) { if (m.map) m.map.dispose(); m.dispose(); }
    this.cars = [];
  }
}
