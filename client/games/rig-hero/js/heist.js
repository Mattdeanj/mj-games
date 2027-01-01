// The police chase (owner, 2027-01-01: "Heist sounds fun, but we should make that a CPU cop chase, right? ... I want to be able to be in any
// rig I want, not just a truck"). In Salt Lake City or Boston: drive to the gold, stop while it is loaded, and get away from the police.
// What counts, and how the police drive, is js/heist-core.js and js/police.js; this file draws it (js/police-model.js), sounds it, keeps the
// bar with the radar at the top of the driving screen, and hands the result over.
import * as THREE from "../vendor/three.module.min.js";
import { Chase, GOLD } from "./heist-core.js";
import { WEAPONS } from "./derby-core.js";
import { POLICE_LEVELS } from "./police.js";
import { CopCar, PoliceChopper, PoliceKit, spikeStrip } from "./police-model.js";
import { wheelSpray } from "./scenery.js";
import { POCKET } from "./quality.js";

export { POLICE_LEVELS };
export const CITIES = { k20: { name: "Salt Lake City", dept: "WASATCH METRO", sub: "wide streets, room to run" }, k21: { name: "Boston", dept: "HARBOR DISTRICT", style: "east", sub: "narrow streets, tight corners" } };
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const money = n => "$" + Math.round(n).toLocaleString("en-US");
const RADAR = 150;      // m from the middle of the radar to its edge
// what each kind of hit from a weapon is worth, in hundredths of a patrol car (js/heist-core.js: struck)
const ROUND = { wrist: 9, mini: 0.7, gun: 1.6, cannon: 11, laser: 16, slash: 3, fire: 3, smash: 60, crush: 50, thrown: 40 };
// and each blow struck by hand: Kestrel's (js/sling-combat.js; a punch down through the roof, a part torn off, a car swung and let go) and the Coppersmith's (js/coppersmith-body.js)

export class Heist {
  constructor(game, setup) { this.g = game; this.setup = setup; this.w = game.world; this.models = new Map(); this.parked = new Map(); this.strips = new Map(); this.siren = null; this._r = 0; }
  // the rigs of the police, for whoever asks what else is on the street (js/game.js, js/cannon.js, js/city-traffic.js)
  get vehs() { return this.chase ? this.chase.cops.filter(c => !c.out).map(c => c.veh) : []; }
  get targets() { const c = this.chase; return c ? [...this.vehs, ...c.blocks.flatMap(b => b.cars), ...(c.chop ? [c.chop.body] : [])] : []; }
  get on() { return !!this.chase && !this.chase.over; }
  async load() {
    const g = this.g, low = g.settings.quality === "low"; this.low = low;
    const c = this.chase = new Chase({ level: this.setup.level, city: g.city, world: this.w, data: g.city.data, seed: this.setup.seed, most: low ? 3 : POCKET ? 4 : 5, safe: !!g.settings.kid, me: () => g.veh, say: (k, x) => this._told(k, x) });
    this.kit = new PoliceKit({ low, name: (CITIES[g.trailId] || {}).dept, style: (CITIES[g.trailId] || {}).style, night: g.city.night }); this.things = []; c.ready = c.roads.edges.length > 0;
    this._gold(); if (g.markers) g.markers.hide(); if (g.city.arrows) g.city.arrows.visible = false; g.city.told = true;      // (the city's own tour, its arch and its arrows, is not what you follow here)
  }
  // the rig stands on its start: pick where the gold is
  place() { const g = this.g, c = this.chase, a = c.from(); if (a) { g.veh.place(a.x, a.z, a.h); g.veh.events.length = 0; g.camYaw = a.h; } c.hide(3); this._stashes(); }
  begin() { const s = this.chase.gold; this.g.hud.call("Get the gold", s ? "It is by " + s.name + ". Follow the light." : "", 4.5); }

  // ---------------------------------------------------------------- the gold: a pallet of bars by the kerb, under a light you can see from streets away
  _gold() {
    const K = t => (this.things.push(t), t), bar = K(new THREE.CylinderGeometry(0.075, 0.105, 0.42, 4, 1)); bar.rotateY(Math.PI / 4); bar.rotateZ(Math.PI / 2); bar.scale(1, 0.75, 1); this.geo = { bar, pallet: K(new THREE.BoxGeometry(1.5, 0.14, 1.2)), beam: K(new THREE.CylinderGeometry(0.9, 0.9, 1, 20, 1, true)), ring: K(new THREE.RingGeometry(6.4, 7, 48)) };
    const fade = document.createElement("canvas"); fade.width = 4; fade.height = 64; { const x = fade.getContext("2d"), q = x.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.6, "rgba(255,255,255,.35)"); q.addColorStop(1, "rgba(255,255,255,1)"); x.fillStyle = q; x.fillRect(0, 0, 4, 64); } const tex = K(new THREE.CanvasTexture(fade));
    this.mat = { gold: K(new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 0.85, roughness: 0.28, emissive: 0x6b3d00, emissiveIntensity: 0.7 })), wood: K(new THREE.MeshStandardMaterial({ color: 0x7a5b38, roughness: 0.9 })), beam: K(new THREE.MeshBasicMaterial({ color: 0xffb02e, map: tex, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false })), ring: K(new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })) };
  }
  _stashes() {
    for (const s of this.chase.stash) { const w = this.w, h = (x, z) => w.coarse(x, z) + (w.shown ? w.shown(x, z, 8) : 0), y = h(s.x, s.z), G = s.group = new THREE.Group(); G.position.set(s.x, y, s.z); G.rotation.y = Math.atan2(-s.tx, -s.tz); const p = new THREE.Mesh(this.geo.pallet, this.mat.wood); p.position.y = 0.07; G.add(p); const n = s.first ? 36 : 24, m = new THREE.InstancedMesh(this.geo.bar, this.mat.gold, n), M = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const L = i / 12 | 0, k = i % 12; M.makeTranslation(-0.48 + (k % 3) * 0.48, 0.23 + L * 0.155, -0.38 + (k / 3 | 0) * 0.25); m.setMatrixAt(i, M); } m.castShadow = !this.low; s.pile = m; s.full = n; G.add(m);
      const b = s.beam = new THREE.Mesh(this.geo.beam, this.mat.beam); b.scale.y = 120; b.position.y = 60; b.renderOrder = 6; G.add(b); const r = s.ring = new THREE.Mesh(this.geo.ring, this.mat.ring); r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.renderOrder = 3; G.add(r); G.visible = s.first; this.g.scene.add(G); }
  }

  // ---------------------------------------------------------------- the game's clock
  step(dt) { this.chase.step(dt); }
  update(dt) {
    const g = this.g, c = this.chase; c.update(dt); this.kit.tick(dt); for (const s of c.stash) if (s.group) { s.group.visible = !s.got && (s.first || c.on); if (s.group.visible) { s.pile.count = Math.max(1, Math.ceil(s.full * (1 - (c.at === s ? c.load : 0)))); const q = Math.hypot(s.x - g.veh.p[0], s.z - g.veh.p[2]); s.beam.visible = q > 12; s.beam.scale.x = s.beam.scale.z = Math.min(2.2, 0.35 + q / 110); } if (s.group.visible && !CALM) s.ring.scale.setScalar(1 + 0.03 * Math.sin(c.kitT = (c.kitT || 0) + dt * 3)); }
    for (const q of c.cops) { if (q.out) continue; const d = Math.hypot(q.veh.p[0] - g.veh.p[0], q.veh.p[2] - g.veh.p[2]); if (d < 60 && !this.low) wheelSpray(g.parts, q.veh, g.view.pal, dt, g.q * 0.5); if (q.wreck && d < 120) this._smoke(q, dt); }
    if (c.chop && c.chop.home && c.chop.hurt > 200) { const p = c.chop.p; if (Math.random() < dt * 22) g.parts.emit(p[0], p[1] + 1, p[2], 0, 1.5, 0, 0.12, 0.12, 0.12, 0.6, 0.9, 2.2, -0.6, 2); }
    this._sound(dt); if ((this._r -= dt) <= 0) { this._r = 0.1; this._radar(); this._bar(); }
    if (c.over && !g.done && c.endT > 0.05) { g.hud.call(c.state === "away" ? "You got away" : "Busted", c.state === "away" ? money(c.take) + " in gold" : "The gold goes back", 4); g._finish(); }
  }
  _smoke(q, dt) { const g = this.g, v = q.veh, m = v.m, z = v.noseZ + 0.7; if (q.wreck < 20 && Math.random() < dt * 9) g.parts.emit(v.p[0] + m[6] * z, v.p[1] + 0.5, v.p[2] + m[8] * z, (Math.random() - 0.5) * 0.6, 1.4, (Math.random() - 0.5) * 0.6, 0.3, 0.3, 0.31, 0.45, 0.5 + Math.random() * 0.4, 2, -0.5, 1.6); }
  // What the rules say as they go, in words.
  _told(k, x) {
    const g = this.g, h = g.hud, c = this.chase; if (!h) return;
    if (k === "alarm") { h.call("The alarm is on", money(x.worth) + " on board. Lose the police.", 4); g.sound.clunk(); } else if (k === "more") { h.call("+" + money(x.worth), "They are angrier now", 3); g.sound.clunk(); }
    else if (k === "heat") { h.call("Heat " + c.level, x, 4); } else if (k === "lost") h.say("Out of sight. Stay hidden until the bar fills. Parked, they have to come close to spot you.", 6); else if (k === "spotted") h.say("They see you again!", 3);
    else if (k === "block") h.say(x.spikes ? "Spike strip ahead!" : "Roadblock ahead!", 3); else if (k === "spiked") { h.say("Spiked! Your tires are flat. They pump themselves up again in a little while.", 5); g.sound.thump(1.2); } else if (k === "air") h.say("Tires are back up.", 2.5);
    else if (k === "wreck") { if (x.by === "wall") h.news("A police car hit a wall.", 2.5); else if (x.by !== "own" && x.by !== "roll") h.say("One police car out of it.", 2.5); } else if (k === "chopper") h.say("Police helicopter. Keep buildings between you, or wait: it runs low on fuel.", 5); else if (k === "fuel") h.say("The helicopter is going back for fuel.", 3); else if (k === "chopdown") h.say("The helicopter is smoking. It is going home.", 3.5);
  }
  // A hit from a weapon: one round of a stream, or a blast (js/cannon.js, js/sling-combat.js)
  round(kind, veh) { return veh && this.chase.struck(veh, ROUND[kind] || (WEAPONS[kind] ? WEAPONS[kind].dmg * 1.8 : 2)); }
  strike(s) { if (!s.veh || s.veh === this.g.veh) return; const k = s.kind === "shell" ? 150 : s.kind === "cannon" ? 9 : WEAPONS[s.kind] ? WEAPONS[s.kind].dmg * 1.8 : 30; this.chase.struck(s.veh, k * (s.power == null ? 1 : s.power)); }
  // Hands, teeth and buckets (js/sling-combat.js, js/beast-ui.js, js/digger-ui.js) tell one place: it counts here and, with the Damage switch on, there.
  get sling() { return this._hands || (this._hands = { strike: s => { this.strike(s); if (this.g.strike) this.g.strike(s); } }); }
  // Back on the street: on its wheels, on the nearest street, pointing along it. The police do not wait.
  upright() {
    const g = this.g, v = g.veh, c = this.chase, R = c.roads, s = R.near(v.p[0], v.p[2], [-v.m[6], -v.m[8]]); if (!s || g.done || g.busy > 0) return; const e = s.e, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len, w = v.m[6] * dx + v.m[8] * dz < 0 ? 1 : -1, h = Math.atan2(dx * w, -dz * w);
    v.place(s.x - dz * e.off, s.z + dx * e.off, h); v._wall = null; v.events.length = 0; g.camYaw = h; g.resets++; c.spread(); g._busy(1.2, "Back on the street"); g._camera(1, true); g.hud.sync();
  }

  // ---------------------------------------------------------------- once a drawn frame
  sync(dt) { if (this.kit) this.kit.night.value = this.g.city.night;
    const g = this.g, c = this.chase, cam = g.camera.position, shadow = g.settings.quality !== "low", seen = new Set(); if (g.paused && this.siren) { const t = this.sc.currentTime; for (const v of this.siren) v.v.gain.setTargetAtTime(0, t, 0.03); this.rotor.v.gain.setTargetAtTime(0, t, 0.03); }      // (nothing wails over the menu)
    for (const q of c.cops) { let m = this.models.get(q); if (q.out) { if (m) m.show(false); continue; } if (!m) this.models.set(q, m = new CopCar(this.kit, q.kind, g.scene, shadow)); { const d = Math.hypot(q.veh.p[0] - cam.x, q.veh.p[2] - cam.z); m.show(d < 420); m.far(d); } if (!q.wreck !== m.on) m.light(!q.wreck); if (m.root.visible) m.sync(q.veh, dt); }
    for (const b of c.blocks) { for (const q of b.cars) { seen.add(q); let m = this.parked.get(q); if (!m) this.parked.set(q, m = new CopCar(this.kit, q.kind, g.scene, shadow)); m.park(q, this.w); m.far(Math.hypot(q.p[0] - cam.x, q.p[2] - cam.z)); } if (b.strip) { seen.add(b); if (!this.strips.has(b)) this.strips.set(b, spikeStrip(this.kit, g.scene, b.strip, this.w)); } }
    for (const M of [this.parked, this.strips]) for (const [q, m] of M) if (!seen.has(q)) { m.dispose(); M.delete(q); }
    if (c.chop) { if (!this.bird) this.bird = new PoliceChopper(this.kit, g.scene, this.low); this.bird.root.visible = true; this.bird.sync(c.chop, [c.known.x, 0, c.known.z], this.w, dt, this.kit.night.value = g.city.night || 0); } else if (this.bird) { this.bird.root.visible = this.bird.beam.visible = this.bird.pool.visible = false; }
  }

  // ---------------------------------------------------------------- the bar at the top: the radar, how hot it is, what to do now
  ui() {
    const g = this.g, hud = g.hud, bar = this.bar = el("div", "panel chasebar"); hud.root.classList.add("is-chase"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "The chase");
    const c = this.map = el("canvas", "c-radar"); c.width = c.height = 168; c.setAttribute("aria-hidden", "true"); const read = el("div", "c-read"), heat = this.heatEl = el("div", "c-heat"); this.pips = [1, 2, 3, 4, 5].map(() => { const i = el("i"); heat.append(i); return i; }); heat.setAttribute("role", "img"); this.line = el("div", "c-line"); this.line.setAttribute("role", "status"); this.fill = el("i"); this.meter = el("div", "c-meter"); this.meter.append(this.fill); read.append(heat, this.line, this.meter); bar.append(c, read); hud.top.prepend(bar);
    hud.act.reset.firstChild.textContent = "Back to street"; hud.act.reset.title = "Set your rig on its wheels on the nearest street. The police do not wait."; this._bar(); this._radar();
  }
  _bar() {
    const c = this.chase, g = this.g, hud = g.hud; if (!this.bar) return; let text, k = 0, cls = "";
    const s = c.next(), d = s ? Math.hypot(s.x - g.veh.p[0], s.z - g.veh.p[2]) : 0, far = m => g.settings.units === "km" ? Math.round(m / 10) * 10 + " m" : m > 480 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft";
    if (c.load > 0 && c.at) { text = "Loading the gold"; k = c.load; cls = "gold"; } else if (c.bust > 0.02) { text = "Boxed in. Get moving!"; k = c.bust; cls = "bust"; } else if (c.state === "go") { text = c.at ? "Stop here to load it" : "Gold: " + far(d); k = 0; cls = "gold"; } else if (c.state === "search") { text = c.hiding ? "Lying low" : "Hide until it is full"; k = c.cool; cls = "cool"; } else if (c.state === "chase") { text = c.seen || c.unseen <= 0 ? "Lose the police" : "Out of sight…"; k = c.seen || c.unseen <= 0 ? 0 : Math.min(1, c.unseen / 4); cls = "lose"; } else if (c.state === "away") { text = "Away clean"; k = 1; cls = "cool"; } else { text = "Busted"; k = 1; cls = "bust"; }
    const key = text + cls + Math.round(k * 50) + c.level + c.take; if (key === this._bk) return; this._bk = key; if (this.line.textContent !== text) this.line.textContent = text; this.bar.dataset.now = cls; this.fill.style.width = (k * 100).toFixed(0) + "%"; this.pips.forEach((p, i) => p.classList.toggle("on", i < c.level)); this.heatEl.setAttribute("aria-label", "Heat " + c.level + " of 5"); hud.dist.textContent = c.take ? money(c.take) : "no gold yet";
  }
  // Streets round you, turned the way you look: the police in red and blue, gold in amber, roadblocks as bars. What is farther off sits on the rim.
  _radar() {
    const cv = this.map, c = this.chase, g = this.g, v = g.veh; if (!cv) return; const x = cv.getContext("2d"), S = cv.width, H = S / 2, k = (H - 7) / RADAR, px = v.p[0], pz = v.p[2], a = -(g.camYaw != null ? g.camYaw : v.heading()), ca = Math.cos(a), sa = Math.sin(a), at = (X, Z) => { const dx = (X - px) * k, dz = (Z - pz) * k; return [H + dx * ca - dz * sa, H + dx * sa + dz * ca]; };
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.fillStyle = "rgba(12,13,15,.82)"; x.fill(); x.clip(); x.strokeStyle = "#6b6f76"; x.lineCap = "round"; const R = c.roads, seen = new Set(), C0 = Math.floor((px - RADAR) / 32), C1 = Math.floor((px + RADAR) / 32), D0 = Math.floor((pz - RADAR) / 32), D1 = Math.floor((pz + RADAR) / 32);
    for (let i = C0; i <= C1; i++) for (let j = D0; j <= D1; j++) { const l = R.grid.get((i + 32768) * 65536 + (j + 32768)); if (l) for (const q of l) seen.add(q); } for (const w of [0, 1]) { x.lineWidth = w ? 9 : 5; x.beginPath(); for (const q of seen) { const e = R.edges[q]; if ((e.w > 13 ? 1 : 0) !== w) continue; const A = at(R.x[e.a], R.z[e.a]), B = at(R.x[e.b], R.z[e.b]); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); } x.stroke(); }
    const dot = (X, Z, r, col, rim) => { let [u, w] = at(X, Z); const d = Math.hypot(u - H, w - H), m = H - 11; if (d > m) { if (!rim) return; u = H + (u - H) * m / d; w = H + (w - H) * m / d; } x.fillStyle = col; x.strokeStyle = "#0c0d0f"; x.lineWidth = 3; x.beginPath(); x.arc(u, w, r, 0, 7); x.stroke(); x.fill(); };
    for (const s of c.stash) if (!s.got && (s.first || c.on)) dot(s.x, s.z, s.first ? 9 : 7.5, "#ffb02e", true); if (c.state === "search") { const [u, w] = at(c.known.x, c.known.z); x.strokeStyle = "rgba(95,200,255,.8)"; x.lineWidth = 3; x.beginPath(); x.arc(u, w, 15, 0, 7); x.stroke(); }
    for (const b of c.blocks) { const o = b.spikes ? 6 : 8, A = at(b.x - b.tz * o, b.z + b.tx * o), B = at(b.x + b.tz * o, b.z - b.tx * o); x.strokeStyle = b.spikes ? "#ff7a3c" : "#ff4d3d"; x.lineWidth = 7; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    for (const q of c.cops) { if (q.out || q.wreck) continue; const m = q.veh.m, X = q.veh.p[0], Z = q.veh.p[2]; if (c.state === "search") { const A = at(X, Z), B = at(X - m[6] * 46 + m[8] * 20, Z - m[8] * 46 - m[6] * 20), D = at(X - m[6] * 46 - m[8] * 20, Z - m[8] * 46 + m[6] * 20); x.fillStyle = "rgba(255,90,70,.28)"; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(D[0], D[1]); x.fill(); } dot(X, Z, q.kind === "heavy" ? 8.5 : 7, this.kit.lit ? "#5b8cff" : "#ff4d3d", true); } if (c.chop && !c.chop.home) { const [u, w] = at(c.chop.p[0], c.chop.p[2]); x.strokeStyle = "#f1e8d6"; x.lineWidth = 4; x.beginPath(); x.moveTo(u - 9, w - 9); x.lineTo(u + 9, w + 9); x.moveTo(u + 9, w - 9); x.lineTo(u - 9, w + 9); x.stroke(); }
    x.restore(); x.save(); x.translate(H, H); x.rotate(v.heading() + a); x.fillStyle = "#fff"; x.strokeStyle = "#0c0d0f"; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 5); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore(); x.strokeStyle = c.state === "chase" && c.seen ? (this.kit.lit ? "#5b8cff" : "#ff4d3d") : "rgba(241,232,214,.35)"; x.lineWidth = 4; x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.stroke();
  }
  // what the city's own map (js/city-map.js) shows of it
  onMap(x, PX, PZ) { const c = this.chase, dot = (X, Z, r, col) => { x.fillStyle = col; x.strokeStyle = "#111"; x.lineWidth = 2; x.beginPath(); x.arc(PX(X), PZ(Z), r, 0, 7); x.stroke(); x.fill(); }; for (const s of c.stash) if (!s.got && (s.first || c.on)) dot(s.x, s.z, 7, "#ffb02e"); for (const q of c.cops) if (!q.out && !q.wreck) dot(q.veh.p[0], q.veh.p[2], 5, "#ff4d3d"); }

  // ---------------------------------------------------------------- sirens: the two nearest cars that are after you, rising and falling, farther ones faint; and the rotor
  _sound(dt) {
    const g = this.g, s = g.sound, A = s.ctx; if (!A || !s.master || s.on === false) return; if (!this.siren || this.sc !== A) { this._hush(); this.sc = A; this.siren = [0, 1].map(k => { const o = A.createOscillator(), b = A.createOscillator(), f = A.createBiquadFilter(), v = A.createGain(); o.type = "sawtooth"; b.type = "triangle"; f.type = "bandpass"; f.Q.value = 0.9; f.frequency.value = 1100; v.gain.value = 0; o.connect(f); b.connect(f); f.connect(v); v.connect(s.master); o.start(); b.start(); return { o, b, f, v, t: k * 1.7 }; }); { const n = A.createBufferSource(), B = A.createBuffer(1, A.sampleRate, A.sampleRate), d = B.getChannelData(0); for (let i = 0; i < d.length; i++) { const u = (i / A.sampleRate * 11) % 1; d[i] = (Math.random() * 2 - 1) * Math.exp(-u * 7); } n.buffer = B; n.loop = true; const f = A.createBiquadFilter(), v = A.createGain(); f.type = "lowpass"; f.frequency.value = 420; v.gain.value = 0; n.connect(f); f.connect(v); v.connect(s.master); n.start(); this.rotor = { n, v }; } }
    const c = this.chase, cam = g.camera.position, near = c.on ? c.cops.filter(q => !q.out && !q.wreck).map(q => [Math.hypot(q.veh.p[0] - cam.x, q.veh.p[2] - cam.z), q]).sort((p, q) => p[0] - q[0]) : [], t = A.currentTime, quiet = g.paused || g.done;
    this.siren.forEach((v, k) => { const e = near[k]; v.t += dt; const close = e && e[0] < 40, u = close ? (v.t * 3.1) % 1 : (v.t * 0.21) % 1, h = close ? 620 + 720 * u : 560 + 760 * (0.5 - 0.5 * Math.cos(u * 6.2832)); v.o.frequency.setTargetAtTime(h, t, 0.02); v.b.frequency.setTargetAtTime(h * 1.005, t, 0.02); const loud = e && !quiet ? (k ? 0.05 : 0.085) / (1 + Math.pow(e[0] / 38, 1.6)) * (c.state === "search" ? 0.6 : 1) : 0; v.v.gain.setTargetAtTime(loud, t, 0.12); });
    const h = c.chop; this.rotor.v.gain.setTargetAtTime(h && !quiet ? 0.9 / (1 + Math.hypot(h.p[0] - cam.x, h.p[1] - cam.y, h.p[2] - cam.z) / 28) : 0, t, 0.15);
  }
  _hush() { if (this.siren) { for (const v of this.siren) { try { v.o.stop(); v.b.stop(); } catch (e) { /* its card is gone */ } v.v.disconnect(); } try { this.rotor.n.stop(); } catch (e) { /* the same */ } this.rotor.v.disconnect(); } this.siren = this.rotor = null; }
  result() { return this.chase.result(); }
  dispose() { this._hush(); for (const M of [this.models, this.parked, this.strips]) { for (const m of M.values()) m.dispose(); M.clear(); } if (this.bird) this.bird.dispose(); for (const s of (this.chase && this.chase.stash) || []) if (s.group) this.g.scene.remove(s.group); if (this.kit) this.kit.dispose(); for (const t of this.things || []) t.dispose(); this.things = []; this.chase = null; }
}
