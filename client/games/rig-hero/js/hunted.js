// Hunted (the owner, 2027-01-01: "Haunted sounds like a lot of fun ... I want to be able to be in any rig I want, not just a truck"): at night on the
// Amazon mud road, with a wild T-Rex after you. What it can sense and how it hunts is js/hunted-core.js, the jungle it is played in is
// js/hunted-ground.js; this file draws and sounds it, keeps the bar at the top of the driving screen, and hands the result over.
//  - You hear it before you see it: its steps through the ground, the insects falling silent, branches, leaves shaking where it walks, two eyes.
//  - With a friend (a room on HUNT, js/net.js) whoever has picked the T-Rex is the one that hunts, and everybody else runs. Each driver's own game
//    decides what a bite did to them. Messages go as numbers over the derby's line: [-9, what, ...].
import * as THREE from "../vendor/three.module.min.js";
import { RIG } from "./rigs.js";
import { buildRig, loadRig } from "./rig-model.js";
import { Grime } from "./grime.js";
import { Hunting, HUNT_LEVELS } from "./hunted-core.js";
import { HuntedGround, START, END, rnd } from "./hunted-ground.js";
import { Kit } from "./jungle.js";
import { footfalls } from "./walker.js";
import { call, snap } from "./beast-sound.js";
import { STIR } from "./hill-shade.js";

export { HUNT_LEVELS };
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const RADAR = 120, HEADSTART = 14, CUT = 38, CEILING = 7;      // m from the middle of the little map to its edge · s the runners get before a friend's T-Rex may move · s between two of its short cuts · m over the ground a rig that flies is held to
const MSG = { begin: 1, over: 2, scare: 3, state: 4, called: 5, again: 6 };
export const seedOf = (code, leg) => { let h = 7 + leg; for (const c of String(code)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 9973 + 1; };

export class Hunted {
  constructor(game, setup) { this.g = game; this.setup = setup; this.w = game.world; this.online = !!game.net; this.rex = this.online && game.rig.id === "t-rex"; this.dark = false; this.hush = 0; this.things = []; this.t = 0; this._r = 0; this.near = 0; this.stir = 0; this.won = 0; this.round = 0; this.others = new Map(); this.idle = new Set(); }
  get vehs() { return this.core && this.core.veh ? [this.core.veh] : []; }
  get on() { return !!this.core && !this.core.over; }
  get targets() { return this.vehs; }
  // Before the picture is built: the jungle opened up.
  async ground(tick) { this.G = new HuntedGround(this.w, this.setup.seed); await this.G.load(tick); this.core = this._core(); }
  _core() { const g = this.g, c = new Hunting({ world: this.w, ground: this.G, level: this.setup.level, seed: this.setup.seed + this.round * 17, me: () => g.veh, lit: () => !this.dark, gas: () => g.done || g.busy > 0 ? 0 : Math.abs((g.inp && g.inp.drive) || (g.inp && g.inp.go ? Math.hypot(g.inp.go.x, g.inp.go.z) : 0)), say: (k, x) => this._told(k, x), watch: (x, z) => this._watched(x, z), wild: !this.online }); c.gentle = !!this.gentle; return c; }
  async load(asset) {
    const g = this.g, c = this.core; this.low = g.settings.quality === "low"; for (const q of this.G.solids) g.jungle._solid(...q);
    if (c.veh) { const a = asset || await loadRig(RIG["t-rex"], { low: this.low, kit: g.kit }); this.model = buildRig(RIG["t-rex"], c.veh, new Set(), a); g.scene.add(this.model.root); this.grime = new Grime(this.model, c.veh, g._grimeCols[0], g._grimeCols[1]); }
    this._wood(); this._flies(); this._eyes(); if (g.markers) g.markers.hide(); if (this.online) { g.net.onHunt = this._on = (from, a) => { try { this._heard(from, a); } catch (e) { console.error(e); } }; }
  }
  // Could the driver see something put down there? In the picture, and not far off behind leaves
  _watched(x, z) { const c = this.g.camera, d = Math.hypot(x - c.position.x, z - c.position.z); if (d > 190) return false; const v = this._v || (this._v = new THREE.Vector3()); v.set(x, this.w.coarse(x, z) + 3, z).project(c); return v.z < 1 && Math.abs(v.x) < 1.15 && d < 130 && this.G.sight(c.position.x, c.position.y, c.position.z, x, v.y + 3, z) > 0.02; }
  place() {
    const g = this.g, c = this.core; if (this.online) { const n = g.net.slot, [x, z, hx, hz] = this.G.at(START - n * 11, n & 1 ? 1.6 : -1.6), h = Math.atan2(-hx, hz); if (this.rex) { const p = this.G.at(START + 130, 0); g.veh.place(p[0], p[1], h); } else g.veh.place(x, z, h); const f = this.w.cross.ferry; this.w.cross.meet(f.a[0], f.a[1]); this.w.cross.far = true; c.s = c.best = START; } else c.place();
    g.veh.events.length = 0; g.camYaw = g.veh.heading(); g.s = START; g.pi = this.w.nearestOnPath(g.veh.p[0], g.veh.p[2]); this.state = this.online ? "wait" : "run"; this.hold = 0;
  }
  begin() {
    const g = this.g; g.night.dim = this.rex ? 3 : 1.5; g.night.beam = 3; g.night.dark = this.rex;      // (a T-Rex has no headlights, but it sees well in the dark)
    g.night.set(true, true); g.hud.sync(); if (this.online) return this._gather(); g.hud.call("Hunted", "Get to the ferry, " + this._far(START - END) + " down the road. Something else is out here.", 6);
    const k = matchMedia("(pointer: coarse)").matches ? "" : " (0)"; setTimeout(() => { if (!g.gone && this.on) g.hud.say("It hears your engine and sees your lights. Lights" + k + " turns them off. Park dark among the fireflies and it may walk right by.", 9); }, 7000);
  }
  _far(m) { const km = this.g.settings.units === "km"; return km ? m > 950 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 10) * 10 + " m" : m > 480 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft"; }
  lights(on = this.dark) { if (this.rex) return; this.dark = !on; this.g.night.dark = this.dark; this.g.sound.click(); if (this.key) { this.key.setAttribute("aria-pressed", String(!this.dark)); this.key.lastChild.textContent = this.dark ? "off" : "on"; } this.g.hud.say(this.dark ? "Lights out." : "Lights on.", 1.6); this._tell(); }

  // ---------------------------------------------------------------- the game's clock
  holds(inp) { const c = this.core; if (!(this.rex && this.hold > 0) && c.state !== "caught") return inp; return { ...inp, drive: 0, brake: 1, go: inp.go && { ...inp.go, x: 0, z: 0 }, handbrake: true }; }
  step(dt) {
    const g = this.g, v = g.veh, c = this.core; if (this.online && !this.rex && this.state !== "run") return; if (!this.rex) c.step(dt);
    // the clouds sit on the treetops tonight: what flies, flies under the leaves, within its reach
    const h = v.p[1] - v.cgH - this.w.coarse(v.p[0], v.p[2]); if (h > CEILING && !this.w.cross.holding) { v.v[1] = Math.min(v.v[1], (CEILING - h) * 1.5); if (!this.saidLow && h > CEILING + 1) { this.saidLow = true; g.hud.say("The storm sits right on the treetops. Stay under it.", 4); } }
  }
  update(dt) {
    const g = this.g, c = this.core; this.t += dt; if (this.online) this._room(dt); if (!this.online || !this.rex && this.state === "run") c.update(dt);
    const b = this._beast(), d = b ? Math.hypot(b.p[0] - g.veh.p[0], b.p[2] - g.veh.p[2]) : 999; this.d = d; this._steps(b, d, dt);
    // the night goes quiet round it
    const want = this.rex ? 0 : clamp((125 - d) / 55); this.hush += (want - this.hush) * Math.min(1, dt * (want > this.hush ? 0.7 : 0.25)); if (g.sound.amb) g.sound.amb.hush = this.hush;
    if ((this._r -= dt) <= 0) { this._r = 0.1; this._map(); this._bar(); }
    if (!this.online && c.over && !g.done && c.endT > (c.state === "caught" ? 1.6 : 2.4)) { g._finish(); }
  }
  _beast() { if (this.core.veh) return this.core.veh; if (this.rex) return null; let best = null, n = 1e9; for (const r of this.g.remotes.values()) if (r && r.seen && r.rig.id === "t-rex") { const d = Math.hypot(r.veh.p[0] - this.g.veh.p[0], r.veh.p[2] - this.g.veh.p[2]); if (d < n) { n = d; best = r.veh; } } return best; }
  // its weight in the ground, far before it can be seen; leaves that shake where it goes; a branch now and then
  _steps(b, d, dt) {
    const g = this.g, s = g.sound, S = STIR.value; this.stir = Math.max(0, this.stir - dt * 0.9); if (b && b.tracks) {
      for (const f of b.tracks.falls) { const k = f.hard / (1 + d * d / 2600); if (d > 26 && s.step && k > 0.02) s.step(Math.min(1.2, k * 1.25)); if (d < 48) { const q = Math.pow(1 - d / 48, 1.5) * 0.55 * f.hard; if (!CALM) g.hunt.jolt = Math.max(g.hunt.jolt || 0, q); g.feel.tap(Math.min(0.7, q), true); } this.stir = 1; }
      if (d < 130) footfalls(g, b, dt, d); else b.tracks.falls.length = 0;
      const sp = Math.hypot(b.v[0], b.v[2]); if (sp > 1.5 && this.G.cover(b.p[0], b.p[2]) > 0.5) { if ((this.twig = (this.twig || 0) - dt) < 0) { this.twig = 0.5 + Math.random() * 2; snap(s, 0.35 + Math.random() * 0.4, d * 0.7); } if (d < 90 && !this.low && Math.random() < dt * 9) { const a = Math.random() * 6.28; g.parts.emit(b.p[0] + Math.cos(a) * 2.2, b.p[1] + Math.random() * 3, b.p[2] + Math.sin(a) * 2.2, (Math.random() - 0.5) * 1.5, 0.4, (Math.random() - 0.5) * 1.5, 0.09, 0.16, 0.06, 0.9, 0.06 + Math.random() * 0.07, 2.2, 1.3, 0); } }
      S.set(b.p[0], b.p[2], 9, CALM ? 0 : this.stir * clamp(sp / 4, 0.25, 1));
    } else S.w = 0;
  }
  // What the rules say as they go, in words and sounds
  _told(k, x) {
    const g = this.g, h = g.hud, s = g.sound, c = this.core, d = c && c.veh ? c.dist : 60; if (!h) return;
    if (k === "move") { g.hunt._happened(c.veh, x); return; }
    if (k === "prowl") { if (x === "wait") { call(s, "t-rex", "roar", 2.4, 150); h.say("What was that?", 3); } else if (x === "search") h.say("It has lost you.", 3); else if (x === "hunt") { /* it is somewhere else now */ } }
    else if (k === "hunt") { if (x === "search") h.say("It found you!", 2.5); else if (!this.saidRun) { this.saidRun = true; h.say("It is coming! Take a side track, or break its sight and go dark.", 5); } else h.say("It is coming!", 2); }
    else if (k === "search") h.say("It can't see you. Stay dark, stay quiet.", 4);
    else if (k === "ahead") { if (!this.saidAhead) { this.saidAhead = true; setTimeout(() => { if (!g.gone && this.on) h.say("It went through the trees. It could be ahead of you now.", 4); }, 2500); } snap(s, 0.8, 45); }
    else if (k === "bitten") { if (x.kind === "bite") h.say(c.health > 60 ? "It bit you! Go, while it roars." : c.health > 0 ? "One more like that and you are done. Go!" : "", 3.5); if (this.online) this._tell(); }
    else if (k === "caught") { h.call("It got you", this._far(c.left) + " from the ferry", 4); if (this.online) this._over(2); }
    else if (k === "hurt") call(s, "t-rex", "pain", 0.9, d); else if (k === "flee") { call(s, "t-rex", "pain", 1.2, d); h.say("It backs off. Not for long.", 4); }
    else if (k === "called") { h.call("The ferry is coming", "Hold out until it lands", 4); this._horn(); if (this.online) this._send([MSG.called]); } else if (k === "landed") { h.call("The ferry is here", "Drive aboard!", 4); this._horn(); }
    else if (k === "safe") { h.call("You made it", c.health >= 100 ? "Not a scratch on you" : "With " + Math.max(1, Math.round(c.health)) + "% of a rig left", 4); if (c.veh) { const v = c.veh, [x0, z0, hx, hz] = this.G.at(END + 2, 0); if (c.dist > 70) { v.place(x0, z0, Math.atan2(-hx, hz)); v.tool.reset(); } v.tool.cool.fill(0); c.scare = 0; setTimeout(() => { if (!g.gone) v.tool.go("roar"); }, 700); } if (this.online) this._over(1); }
  }
  _horn() { const A = this.g.sound.ctx, m = this.g.sound.master; if (!A || !m || this.g.sound.on === false) return; const t = A.currentTime, v = A.createGain(), f = A.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.16, t + 0.15); v.gain.setValueAtTime(0.16, t + 1.5); v.gain.linearRampToValueAtTime(0, t + 2); for (const q of [110, 138.6, 110.7]) { const o = A.createOscillator(); o.type = "sawtooth"; o.frequency.value = q; o.connect(f); o.start(t); o.stop(t + 2.1); } f.connect(v); v.connect(m); setTimeout(() => v.disconnect(), 2600); }
  // A hit from a weapon, or from another animal (js/cannon.js, js/beast-ui.js): one round of a stream, or a blow
  shot(kind, veh) { const k = { mini: 0.5, gun: 1.2, wrist: 4, cannon: 9, laser: 9, slash: 9, fire: 1.5 }[kind] || 2; return this._scare(veh, k); }
  strike(s) { if (!s.veh || s.veh === this.g.veh) return; this._scare(s.veh, ({ shell: 130, cannon: 9, bite: 26, tail: 24, stomp: 30, claw: 18, roll: 20, tusk: 30, rope: 8, star: 16, kick: 30, maul: 40, scald: 7, fist: 24, punch: 24, axe: 30, blade: 16, broad: 40, energy: 26, bash: 20, hook: 6, wave: 30, quake: 40, smash: 34, crush: 30, thrown: 30, toss: 14, rip: 8 }[s.kind] || 40) * (s.power == null ? 1 : s.power)); }
  _scare(veh, k) { const c = this.core; if (c.veh && veh === c.veh) { c.struck(k); return true; } if (this.online && !this.rex) { const r = [...this.g.remotes.values()].find(r => r && r.veh === veh && r.rig.id === "t-rex"); if (r) { this._owe = (this._owe || 0) + k; return true; } } return false; }
  // Back on its wheels, on the nearest track or the road. Nobody waits for you.
  upright() {
    const g = this.g, v = g.veh, G = this.G; if (g.done || g.busy > 0 || this.w.cross.holding) return; const [s, l] = G.of(v.p[0], v.p[2]); let best = [1e9]; const look = (x, z, hx, hz) => { const d = Math.hypot(x - v.p[0], z - v.p[2]); if (d < best[0]) best = [d, x, z, hx, hz]; };
    { const p = G.at(clamp(s, END + 3, START + 150), 0); look(...p); } for (const t of G.tracks) if (!t.water) for (let i = 6; i < t.pts.length - 6; i += 3) { const a = t.pts[i], b = t.pts[i + 2]; look(a[0], a[1], a[0] - b[0], a[1] - b[1]); }
    let [, x, z, hx, hz] = best; const q = Math.hypot(hx, hz) || 1, fwd = G.at(s, 0); if (hx * fwd[2] + hz * fwd[3] > 0) { hx = -hx; hz = -hz; } if (this.rex) { hx = -hx; hz = -hz; } for (const k of G.logs) if (Math.hypot(k.x - x, k.z - z) < 11) { const p = G.at(k.s - 14, 0); x = p[0]; z = p[1]; }
    v.place(x, z, Math.atan2(hx / q, -hz / q)); v.events.length = 0; g.camYaw = v.heading(); g.resets++; g._busy(1.2, "Back on the track"); g._camera(1, true); g.hud.sync();
  }

  // ---------------------------------------------------------------- once a drawn frame
  sync(dt) {
    const g = this.g, c = this.core, cam = g.camera.position; if (this.model) { const v = c.veh, d = Math.hypot(v.p[0] - cam.x, v.p[2] - cam.z), show = d < 230; this.model.root.visible = show; if (show) { this.model.sync(v, dt); this.grime.update(dt, g.rain); } }
    this.flies.visible = g.night.on; this.flyU.uT.value = CALM ? 0 : this.t; this.flyU.uPx.value = g.app.canvas.height * 0.011;
    // its eyes, when it looks your way out of the dark
    const b = this._beast(), E = this.eyes; E.visible = false; if (b && g.night.on && b.tool && b.tool.spot) { const d = this.d, T = b.tool, yaw = T.yaw || 0, m = b.m, l = Math.hypot(m[6], m[8]) || 1, f = [-m[6] / l, -m[8] / l], cy = Math.cos(yaw), sy = Math.sin(yaw), hx = f[0] * cy + f[1] * sy, hz = f[1] * cy - f[0] * sy, tx = cam.x - b.p[0], tz = cam.z - b.p[2], L = Math.hypot(tx, tz) || 1, face = (hx * tx + hz * tz) / L; if (d > 13 && d < 130 && face > 0.35) { E.visible = true; const [mx, mz] = T._mouth(), p = T.spot(mx * 0.86, mz * 0.86 + 0.15, this.eyeY), k = clamp((d - 13) / 16) * clamp((face - 0.35) * 3) * ((this.blink = (this.blink == null ? 3 : this.blink) - dt) < 0 ? 0 : 1); if (this.blink < -0.13) this.blink = 1.5 + Math.random() * 5; E.position.set(p[0], p[1], p[2]); E.rotation.y = Math.atan2(hx, hz); this.eyeM.opacity = k; const q = 0.16 + d * 0.0042; for (const e of E.children) e.scale.setScalar(q); } }
    for (const r of g.remotes.values()) if (r && r.seen && this.online) this._lamp(r);
  }
  // giants across the road, and what the loggers left
  _wood() {
    const g = this.g, w = this.w, R = rnd(this.setup.seed + 5), J = g.jungle, all = this.wood = new THREE.Group(), lay = (x, y, z, fn) => { const K = new Kit(this.setup.seed); K.at(-x, -y, -z); fn(K); const m = K.mesh(J.wood, !this.low); m.position.set(x, y, z); all.add(m); this.things.push(m.geometry); }; g.scene.add(all);
    for (const l of this.G.logs) lay(l.x, l.y, l.z, K => { const y = l.y + l.r * 0.72, e = u => [l.x + l.ux * u, 0, l.z + l.uz * u], h = u => { const p = e(u); return Math.max(y, w.ground(p[0], p[2]) + l.r * 0.55); }; const a = e(-l.len), b = e(l.len); a[1] = h(-l.len); b[1] = h(l.len); K.pole(a, b, l.r, l.r * 0.78, "#8d7860", 10); for (let i = 0; i < 7; i++) { const u = l.len * (0.2 + R() * 0.75), p = e(u), s = R() < 0.5 ? 1 : -1, t = [p[0] - l.uz * s * (0.8 + R() * 1.5), y + 0.4 + R() * 1.5, p[2] + l.ux * s * (0.8 + R() * 1.5)]; K.pole([p[0], y + 0.1, p[2]], t, 0.13, 0.04, "#7d6a54", 5); } for (let i = 0; i < 9; i++) { const q = R() * 6.28, r = 0.8 + R() * 1.1; K.pole([a[0], a[1], a[2]], [a[0] - l.ux * 0.7 + Math.cos(q) * r * l.uz, a[1] + Math.sin(q) * r, a[2] - l.uz * 0.7 - Math.cos(q) * r * l.ux], 0.16, 0.05, "#8a5c3c", 5); } });
    for (const q of this.G.glades) if (q.stumps.length) lay(...q.stumps[0].slice(0, 3), K => { for (const [x, y, z, r] of q.stumps) K.pole([x, y - 0.3, z], [x, y + 0.55 + r * 0.4, z], r * 1.12, r, "#97795a", 9); });
  }
  // fireflies hang where there is somewhere to hide
  _flies() {
    const P = [], A = [], R = rnd(this.setup.seed + 77), n = this.low ? 9 : 16; for (const k of this.G.nooks) for (let i = 0; i < n; i++) { const a = R() * 6.283, r = R() * 5.5, x = k.x + Math.cos(a) * r, z = k.z + Math.sin(a) * r; P.push(x, this.w.coarse(x, z) + 0.8 + R() * 2.6, z); A.push(R() * 6.283, 0.5 + R()); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("ph", new THREE.Float32BufferAttribute(A, 2)); const U = this.flyU = { uT: { value: 0 }, uPx: { value: 9 } };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "attribute vec2 ph; uniform float uT, uPx; varying float vK; void main(){ vec3 p = position + 0.5 * vec3(sin(uT * 0.5 * ph.y + ph.x), 0.5 * sin(uT * 0.8 * ph.y + ph.x * 2.0), cos(uT * 0.43 * ph.y + ph.x)); vec4 q = viewMatrix * vec4(p, 1.0); vK = 0.25 + 0.75 * smoothstep(0.1, 0.9, sin(uT * 1.5 * ph.y + ph.x * 3.0)); vK *= 1.0 - smoothstep(90.0, 170.0, -q.z); gl_PointSize = clamp(uPx * 22.0 / max(1.0, -q.z), 3.0, 34.0); gl_Position = projectionMatrix * q; }", fragmentShader: "varying float vK; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vec3(0.72, 1.0, 0.22) * (a * a * 2.2), a * vK); }" });
    this.flies = new THREE.Points(g, m); this.flies.frustumCulled = false; this.flies.renderOrder = 5; this.g.scene.add(this.flies); this.things.push(g, m);
  }
  _glow(c0, c1) { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), q = x.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, "#fff"); q.addColorStop(0.25, c0); q.addColorStop(1, c1); x.fillStyle = q; x.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); this.things.push(t); return t; }
  _eyes() { const m = this.eyeM = new THREE.SpriteMaterial({ map: this._glow("rgba(255,190,70,.95)", "rgba(255,110,10,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }); const G = this.eyes = new THREE.Group(); for (const s of [-1, 1]) { const e = new THREE.Sprite(m); e.position.x = s * 0.27; G.add(e); } G.visible = false; G.renderOrder = 6; this.g.scene.add(G); this.things.push(m); this.eyeY = 1.35; }

  // ---------------------------------------------------------------- the bar at the top: a little map, how much of you is left, what to do now
  ui() {
    const g = this.g, hud = g.hud, bar = this.bar = el("div", "panel chasebar huntbar"); hud.root.classList.add("is-chase"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "The hunt");
    const c = this.map = el("canvas", "c-radar"); c.width = c.height = 168; c.setAttribute("aria-hidden", "true"); const read = el("div", "c-read"), you = this.youEl = el("div", "c-you"); this.line = el("div", "c-line"); this.line.setAttribute("role", "status"); this.fill = el("i"); this.meter = el("div", "c-meter"); this.meter.append(this.fill); this.meter.setAttribute("role", "img"); read.append(you, this.meter, this.line); bar.append(c, read); hud.top.prepend(bar);
    hud.act.reset.firstChild.textContent = "Back to track"; hud.act.reset.title = "Set your rig on its wheels on the nearest track. The T-Rex does not wait."; for (const k of ["jump", "strap"]) if (hud.act[k]) hud.act[k].classList.add("no-hunt");
    const k = this.key = el("button", "nosb lightk"); k.type = "button"; if (this.rex) { k.title = "Through the trees, to come out ahead of them (0)"; k.append(el("b", null, "Ambush"), el("i", null, "")); k.onclick = () => this.cut(); } else { k.title = "Your lights, on or off (0)"; k.setAttribute("aria-pressed", "true"); k.append(el("b", null, "Lights"), el("i", null, "on")); k.onclick = () => this.lights(); } hud.feet.prepend(k); this._bar(); this._map();
  }
  // What the 0 key and the round button do
  press() { if (this.rex) this.cut(); else this.lights(); }
  _bar() {
    const c = this.core, g = this.g, hud = g.hud; if (!this.bar) return; let text, cls = "", k = c.health / 100, you = "Your rig";
    if (this.rex) { const r = this._prey(), n = this._runners(); you = "T-Rex"; k = 1 - (this.hurt || 0); text = this.state !== "run" ? this.online && !n.length ? "Waiting for someone to hunt" : "Get ready" : this.hold > 0 ? "They get " + Math.ceil(this.hold) + " s head start" : !r ? "All done" : this.loud > 0.5 ? "You hear an engine" : this.loud > 0 ? "A faint engine" : "Nothing. Go and look"; cls = this.loud > 0.5 ? "lose" : "cool"; }
    else if (this.online && this.state !== "run") { text = !this._rexes().length ? "Nobody is the T-Rex yet" : "Get ready"; cls = "cool"; }
    else if (c.state === "safe") { text = "Safe on the river"; cls = "cool"; } else if (c.state === "caught") { text = "It got you"; cls = "bust"; }
    else if (c.boat === "here") { text = "Drive onto the ferry!"; cls = "gold"; } else if (c.boat === "coming") { text = "Ferry in " + this._eta() + " s"; cls = "gold"; }
    else { const m = c.mode, d = this.d; text = this.online ? d < 45 ? "It is right here!" : d < 110 ? "Something is near" : "Get to the ferry" : m === "hunt" || m === "stand" ? "It is after you!" : m === "flee" ? "It has backed off" : c.hidden ? "Hidden" : m === "search" ? "It is looking for you" : d < 105 && m !== "wait" ? "Something is near" : "Get to the ferry"; cls = m === "hunt" || m === "stand" ? "bust" : c.hidden ? "cool" : ""; }
    const left = this.rex ? "" : this._far(c.left) + " to go", key = text + cls + Math.round(k * 50) + left + you; if (key === this._bk) return; this._bk = key; if (this.line.textContent !== text) this.line.textContent = text; this.bar.dataset.now = cls; this.fill.style.width = (k * 100).toFixed(0) + "%"; this.fill.style.background = k > 0.6 ? "#7fd069" : k > 0.3 ? "#ffb02e" : "#ff5a44"; this.youEl.textContent = you; this.meter.setAttribute("aria-label", you + ", " + Math.round(k * 100) + "% left"); hud.dist.textContent = left;
  }
  _eta() { const f = this.w.cross.ferry; return Math.max(1, Math.ceil((f.wide - f.len / 2 - f.at) / 4.6 + 2)); }
  // The ways through the trees round you, turned the way you look. The T-Rex is not on it: only which way the sound of it comes from
  _map() {
    const cv = this.map, g = this.g, v = g.veh; if (!cv) return; const x = cv.getContext("2d"), S = cv.width, H = S / 2, k = (H - 7) / RADAR, px = v.p[0], pz = v.p[2], a = -(g.camYaw != null ? g.camYaw : v.heading()), ca = Math.cos(a), sa = Math.sin(a), at = (X, Z) => { const dx = (X - px) * k, dz = (Z - pz) * k; return [H + dx * ca - dz * sa, H + dx * sa + dz * ca]; }, near = (X, Z, r = RADAR) => Math.abs(X - px) < r && Math.abs(Z - pz) < r;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.fillStyle = "rgba(9,18,12,.88)"; x.fill(); x.clip(); x.lineCap = x.lineJoin = "round"; const w = this.w, run = (P, n, get, width, col, step) => { x.lineWidth = width; x.strokeStyle = col; x.beginPath(); let pen = false; for (let i = 0; i < n; i += step) { const q = get(i); if (!near(q[0], q[1], RADAR + 20)) { pen = false; continue; } const A = at(q[0], q[1]); if (pen) x.lineTo(A[0], A[1]); else { x.moveTo(A[0], A[1]); pen = true; } } x.stroke(); };
    for (const q of this.G.glades) if (near(q.x, q.z, RADAR + 30)) { const A = at(q.x, q.z); x.fillStyle = "#2f4a2c"; x.beginPath(); x.arc(A[0], A[1], q.r * k, 0, 7); x.fill(); }
    for (const t of this.G.tracks) run(t, t.pts.length, i => t.pts[i], t.water ? 7 : t.kind === "nook" ? 4 : 5, t.water ? "#3f7fb5" : "#8a6a4a", 4); { const i0 = Math.max(0, g.pi - 90), i1 = Math.min(w.px.length, g.pi + 90); run(null, i1 - i0, i => [w.px[i0 + i], w.pz[i0 + i]], 9, "#b5865a", 3); }
    for (const q of this.G.logs) if (near(q.x, q.z)) { const A = at(q.x - q.ux * 8, q.z - q.uz * 8), B = at(q.x + q.ux * 8, q.z + q.uz * 8); x.strokeStyle = "#f1e8d6"; x.lineWidth = 5; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    for (const q of this.G.nooks) if (near(q.x, q.z)) { const A = at(q.x, q.z); x.fillStyle = "#c9ff4a"; x.beginPath(); x.arc(A[0], A[1], 4.5, 0, 7); x.fill(); } { const f = this.w.cross.ferry; if (near(f.x, f.z)) { const A = at(f.x, f.z); x.fillStyle = "#ffb02e"; x.beginPath(); x.arc(A[0], A[1], 9, 0, 7); x.fill(); } } x.restore();
    // where a sound comes from: an arc on the rim, wide and faint when it is far
    const b = this.rex ? this._prey() : this._beast(), d = b ? Math.hypot(b.p[0] - px, b.p[2] - pz) : 999; let loud = this.rex ? this.loud : b && (!this.core.veh || Math.hypot(b.v[0], b.v[2]) > 0.6 || this.core.mode === "stand") ? clamp((135 - d) / 110) : 0; this.ring = Math.max(loud, (this.ring || 0) - 0.06); if (b && this.ring > 0.02) { const A = at(b.p[0], b.p[2]), q = Math.atan2(A[1] - H, A[0] - H), wide = 0.75 - 0.45 * this.ring; x.strokeStyle = this.rex ? "rgba(255,176,46," + (0.25 + 0.75 * this.ring) + ")" : "rgba(255,80,56," + (0.25 + 0.75 * this.ring) + ")"; x.lineWidth = 5 + 6 * this.ring; x.beginPath(); x.arc(H, H, H - 8, q - wide, q + wide); x.stroke(); }
    x.save(); x.translate(H, H); x.rotate(v.heading() + a); x.fillStyle = this.dark ? "#8f97a3" : "#fff"; x.strokeStyle = "#0c0d0f"; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 5); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore(); x.strokeStyle = "rgba(241,232,214,.35)"; x.lineWidth = 4; x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.stroke();
  }

  // ---------------------------------------------------------------- with friends: whoever picked the T-Rex hunts the rest
  _rexes() { const l = [...this.g.remotes.values()].filter(r => r && r.rig.id === "t-rex"); return this.rex ? [this, ...l] : l; }
  _runners() { return [...this.g.remotes.entries()].filter(([, r]) => r && r.rig.id !== "t-rex"); }
  _prey() { const v = this.g.veh; let best = null, n = 1e9; for (const [id, r] of this._runners()) { const o = this.others.get(id); if (!r.seen || o && o.over) continue; const d = Math.hypot(r.veh.p[0] - v.p[0], r.veh.p[2] - v.p[2]); if (d < n) { n = d; best = r.veh; } } return best; }
  _send(a) { this.g.net.pit([-9, ...a]); }
  _tell() { this.tellIn = 4; if (this.online) this._send([MSG.state, Math.round(this.core.health), this.dark ? 0 : 1, this.state === "run" ? 1 : 0]); }
  _gather() { const g = this.g; g.hud.call("Hunted", this.rex ? "You are the T-Rex. Nobody reaches the ferry." : "Get to the ferry before the T-Rex gets to you", 5); this.wait = 6; }
  // once a frame in a room
  _room(dt) {
    const g = this.g, n = g.net; if ((this.tellIn = (this.tellIn || 0) - dt) < 0) this._tell(); for (const r of g.remotes.values()) if (r && r.tag) r.tag.visible = false;
    if (this.state !== "run") {      // the host's game starts it as soon as there is one of each here
      const ready = this._rexes().length > 0 && (this._runners().some(([, r]) => r.seen) || !this.rex) && [...g.remotes.values()].every(r => r && (r.seen || r.near)) && g.remotes.size > 0 && [...g.remotes.keys()].every(id => this.idle.has(id)); this.wait = ready ? this.wait - dt : Math.max(this.wait, 3); if (ready && this.wait <= 0 && n.isHost) { this.wait = 8; this._send([MSG.begin, ++this.round]); this._start(this.round); }
      if (!this._rexes().length && g.remotes.size && (this.ask = (this.ask || 9) - dt) < 0) { this.ask = 14; g.hud.say("Someone has to be the T-Rex: Change rig in the menu.", 6); } return;
    }
    if (this.hold > 0) this.hold -= dt; if (this._owe > 0 && (this._ot = (this._ot || 0) - dt) < 0) { this._ot = 0.5; this._send([MSG.scare, Math.round(this._owe * 10)]); this._owe = 0; }
    if (this.rex) {
      this.cutT = Math.max(0, (this.cutT || 0) - dt); this.hurt = Math.max(0, (this.hurt || 0) - dt * 0.02); if (this.key) { const t = this.cutT > 0 ? Math.ceil(this.cutT) + " s" : "ready"; if (this.key.lastChild.textContent !== t) this.key.lastChild.textContent = t; }
      const p = this._prey(), v = g.veh; this.loud = 0; if (p) { const d = Math.hypot(p.p[0] - v.p[0], p.p[2] - v.p[2]), sp = Math.hypot(p.v[0], p.v[2]), R = (sp < 0.7 ? 8 : 40 + 9 * sp) * (this.G.inCreek(p.p[0], p.p[2]) ? 0.45 : 1); this.loud = d < R * 1.6 ? clamp(1.25 - d / (R * 1.6)) : 0; }
      const L = this._runners().filter(([id]) => this.others.has(id)); this.alone = L.length ? 0 : (this.alone || 0) + dt; if (this.alone > 7 && !this.ended) { this.alone = 0; this.state = "wait"; this.wait = 5; this._tell(); }      // (everyone it was after has left the room: wait for somebody new)
      else if (L.length && L.every(([id]) => (this.others.get(id) || {}).over) && !this.ended) this._end([...this.others.values()].filter(o => o.over === 2).length, L.length);
    } else if (this.core.over && !this.ended) { const L = this._runners().filter(([id]) => this.others.has(id)); if (L.every(([id]) => (this.others.get(id) || {}).over)) { const got = [...this.others.values()].filter(o => o.over === 2).length + (this.core.state === "caught" ? 1 : 0); this._end(got, L.length + 1); } }
    if (this.ended && (this.endIn -= dt) < 0) { this.state = "wait"; this.wait = 5; this.ended = false; this._tell(); }
  }
  _end(got, of) { this.ended = true; this.endIn = 9; const all = got === of; this.g.hud.call(this.rex ? all ? "You got " + (of > 1 ? "them all" : "it") : got ? "You got " + got + " of " + of : "They got away" : all ? "The T-Rex wins" : got ? (of - got) + " of " + of + " got away" : "Everybody got away", "The next hunt starts in a moment", 6); }
  _over(how) { this._send([MSG.over, how]); }
  _start(n) {
    const g = this.g; this.round = n; this.state = "run"; this.ended = false; this.others.clear(); this.idle.clear(); for (const [id, r] of this._runners()) this.others.set(id, { health: 100, lit: 1, over: 0, run: 1 }); this.core = this._core(); this.hurt = this._owe = 0; this.cutT = 12; this.place(); this.state = "run"; this.hold = this.rex ? HEADSTART : 0; if (this.dark) this.lights(true); g._camera(1, true);
    for (const r of g.remotes.values()) if (r) { r.buf.length = 0; } g.hud.call(this.rex ? "Hunt them" : "Run", this.rex ? "They get a head start" : "Get to the ferry, " + this._far(START - END) + " down the road", 4); this._tell();
  }
  _heard(from, a) {
    const g = this.g, r = g.remotes.get(from), o = this.others.get(from) || { health: 100, lit: 1, over: 0 }; this.others.set(from, o); const k = a[1];
    if (k === MSG.begin && from === g.net.host) this._start(a[2]); else if (k === MSG.over) { o.over = a[2]; if (r) g.hud.say(r.name + (a[2] === 1 ? " made it onto the ferry." : " is caught."), 4); } else if (k === MSG.state) { o.health = a[2]; o.lit = a[3]; o.run = a[4]; if (!a[4] && !o.over) this.others.delete(from), this.idle.add(from); else this.idle.delete(from); }
    else if (k === MSG.scare && this.rex) { this.hurt = (this.hurt || 0) + a[2] / 1000; if (this.hurt >= 1) { this.hurt = 0; this.hold = 6; g.hud.say("That hurt. You need a moment.", 4); call(g.sound, "t-rex", "pain", 1, 0); } } else if (k === MSG.called && this.rex) { const c = this.w.cross; if (c.ferry.bank === 0 && c.ferry.state === "wait") c._sail(1); g.hud.say("Somebody has called the ferry!", 4); this._horn(); }
  }
  // the T-Rex's own way through the trees, when everybody is far off
  cut() {
    const g = this.g, p = this._prey(), v = g.veh; if (!this.rex || this.state !== "run" || this.hold > 0 || this.cutT > 0 || !p) return; if (Math.hypot(p.p[0] - v.p[0], p.p[2] - v.p[2]) < 90) return g.hud.say("They are close. Run them down!", 2.5);
    const [s] = this.G.of(p.p[0], p.p[2]), sp = Math.hypot(p.v[0], p.v[2]), to = Math.max(END + 60, s - 95 - sp * 6), side = Math.random() < 0.5 ? 1 : -1, [x, z] = this.G.at(to, side * 62), q = this.G.at(to, 0); v.place(x, z, Math.atan2(q[0] - x, -(q[1] - z))); v.events.length = 0; g.camYaw = v.heading(); this.cutT = CUT; g._camera(1, true); g.hud.say("Through the trees. They are coming your way.", 3);
  }
  // A friend's T-Rex has its teeth in you (js/beast-ui.js)
  bitten(E) { if (this.online && !this.rex && this.state === "run") this.core.bitten(E); }
  // may its jaws count yet?
  get armed() { return !this.online || this.state === "run" && !(this.hold > 0); }
  // a friend's headlights, seen from afar
  _lamp(r) { if (r.rig.id === "t-rex") return; if (!r.huntLamp) { if (!this.lampM) this.lampM = new THREE.SpriteMaterial({ map: this._glow("rgba(255,240,205,.9)", "rgba(255,220,150,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); r.huntLamp = new THREE.Group(); for (const s of [-1, 1]) { const e = new THREE.Sprite(this.lampM); e.userData.s = s; r.huntLamp.add(e); } this.g.scene.add(r.huntLamp); this.things.push(this.lampM); } const v = r.veh, m = v.m, o = this.others.get(r.id), z = -(v.a + v.rig.fo) - 0.05; r.huntLamp.visible = !!v && r.model.root.visible && (!o || !!o.lit); for (const e of r.huntLamp.children) { const x = e.userData.s * v.rig.w * 0.36; e.position.set(v.p[0] + m[0] * x + m[6] * z, v.p[1] + 0.25, v.p[2] + m[2] * x + m[8] * z); e.scale.setScalar(0.7); } }
  result() { return { level: this.setup.level, ...this.core.result() }; }
  dispose() { const g = this.g; STIR.value.w = 0; if (g.net && g.net.onHunt === this._on) g.net.onHunt = null; for (const r of g.remotes.values()) if (r && r.huntLamp) g.scene.remove(r.huntLamp); if (this.model) { g.scene.remove(this.model.root); this.model.dispose && this.model.dispose(); } for (const o of [this.wood, this.flies, this.eyes]) if (o) g.scene.remove(o); for (const t of this.things) t.dispose(); this.things = []; this.w.hunted = null; }
}
