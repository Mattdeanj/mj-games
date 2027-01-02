// A heist, as it is seen and heard (owner, 2027-01-01: "I really like the idea of the heist ... beef it up"; before that: "we should make that a
// CPU cop chase, right? ... I want to be able to be in any rig I want, not just a truck"). In Salt Lake City or Boston: do the job, and lose the police.
// What counts is js/heist-core.js (the chase), js/heist-jobs.js (the jobs) and js/heist-ways.js (the escapes); this file draws it
// (js/heist-props.js, js/police-model.js), sounds it, keeps the bar with the radar, and hands the result over.
import * as THREE from "../vendor/three.module.min.js";
import { Chase } from "./heist-core.js";
import { GADGETS, jobOf, JOBS } from "./heist-jobs.js";
import { asMember, PEOPLE } from "./heist-crew.js";
import { drawn } from "./camp.js";
import { bag, cart, COLORS, crate, drone, garageDoor, hiddenRig, leapRamps, paintShop, piece, PrisonBus, PropKit, safeHouse, scaffold, setDown, sign, spot, flood, tip, tramCar, TruckModel } from "./heist-props.js";
import { buildRig, loadRig } from "./rig-model.js";
import { RIG } from "./rigs.js";
import { WEAPONS } from "./derby-core.js";
import { slickness } from "./slicks.js";
import { HEAT, POLICE_LEVELS } from "./police.js";
import { CopCar, PoliceChopper, PoliceKit, spikeStrip } from "./police-model.js";
import { wheelSpray } from "./scenery.js";
import { POCKET } from "./quality.js";
import { groundOf } from "./net.js";
import { CITIES } from "./heist-cities.js";
import { CALLS, callOn } from "./heist-calls.js";
import { Spot } from "./free-spot.js";
import { face } from "./heist-menu.js";
import { Visit } from "./heist-visit.js";
import { Phone } from "./heist-phone.js";
import { Film } from "./heist-film.js";
import { PlanLine } from "./heist-plan.js";
import { Actor, YOU } from "./heist-actor.js";
import { loadFigure } from "./driver.js";

export { POLICE_LEVELS };
export { CITIES };
const CALM = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const money = n => "$" + Math.round(n).toLocaleString("en-US");
const RADAR = 150;      // m from the middle of the radar to its edge
// what each kind of hit from a weapon is worth, in hundredths of a patrol car (js/heist-core.js: struck)
const ROUND = { wrist: 9, mini: 0.7, gun: 1.6, cannon: 24, laser: 16, slash: 12, fire: 3, smash: 60, crush: 50, thrown: 40 };
// A blow struck by hand, tooth or claw is worth what it is in a demolition, 1.8 times over (WEAPONS, js/derby-core.js).

// where the detective is waiting
function quillMark(x, u, w, r) { x.fillStyle = "#c22f25"; x.strokeStyle = "#0c0d0f"; x.lineWidth = 3; x.beginPath(); x.arc(u, w, r, 0, 7); x.stroke(); x.fill(); x.fillStyle = "#fff"; x.font = "800 " + Math.round(r * 1.5) + "px Archivo, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("Q", u, w + 1); }

export class Heist {
  constructor(game, setup) { this.g = game; this.setup = setup; this.w = game.world; this.things = []; this.models = new Map(); this.parked = new Map(); this.strips = new Map(); this.siren = null; this._r = 0; }
  // the rigs of the police, for whoever asks what else is on the street (js/game.js, js/cannon.js, js/city-traffic.js)
  get vehs() { return this.chase ? [...this.chase.cops, ...this.chase.mates].filter(c => !c.out).map(c => c.veh).concat(this.chase.job.drives()) : []; }
  get targets() { const c = this.chase; return c ? [...this.vehs.filter(v => !(v.cop && v.cop.mate)), ...c.blocks.flatMap(b => b.cars), ...(c.chop ? [c.chop.body] : [])] : []; }
  get on() { return !!this.chase && !this.chase.over; }
  async load() {
    const g = this.g, low = g.settings.quality === "low"; this.low = low;
    const S = this.setup; this._gold(); this.kit = new PoliceKit({ low, quill: !!S.big && !!S.quill, name: (CITIES[groundOf(g.trailId)] || {}).dept, style: (CITIES[groundOf(g.trailId)] || {}).style, night: g.city.night }); this.props = new PropKit(low);
    { const b = S.crew.map(asMember).find(m => m && m.role === "blocker"); if (b && !this.online) { const r = RIG[PEOPLE[b.id].rig] || RIG["ford-bronco"]; this.mateArt = await loadRig(r, { low: true, kit: g.kit }).catch(e => (console.error(e), null)); } }
    this._open(S); await this.going; if (g.markers) g.markers.hide(); if (g.city.arrows) g.city.arrows.visible = false; g.city.told = true;      // (the city's own tour, its arch and its arrows, is not what you follow here)
  }
  make(o) { return new Chase(o); }
  // the chase itself, and everything that stands in the city for it
  _open(S) {
    const g = this.g, low = this.low, c = this.chase = this.make({ level: S.level, city: g.city, world: this.w, data: g.city.data, town: groundOf(g.trailId), seed: S.seed, job: S.job, big: S.big, plan: S.plan, gadget: S.gadget, crew: S.crew, perks: S.perks, habits: S.habits, quill: S.quill, most: low ? 3 : POCKET ? 4 : 5, safe: !!g.settings.kid, trouble: S.trouble === undefined ? true : S.trouble, me: () => g.veh, say: (k, x) => this._told(k, x) });
    if (!this.online) { this.film = new Film(this); if (c.plan.made) { this.plan = new PlanLine(c, this.w, (x, z) => this.h(x, z), g.scene, !!S.back); this.plan.off = !!(S.back && S.back.off); } }
    this.piles = new Map(); this.drawn = []; c.ready = c.roads.edges.length > 0; this._stage(); if (!c.shadow || c.inside) { this.visit = new Visit(this); this.going = this.visit.make().catch(e => console.error(e)); }      // (the room they work in: js/heist-visit.js)
  }
  // the rig stands at the way in that was planned; or, back in another rig, where the last one was left
  place() { const g = this.g, c = this.chase, k = this.setup.back, a = k ? k.at : c.from(); if (a) { g.veh.place(a.x, a.z, a.h); g.veh.events.length = 0; g.veh._wall = null; g.camYaw = a.h; } c.begin(); if (k) { c.resume(k.chase); for (const q in k.run) g[q] = k.run[q]; this.setup.back = null; this.again = true; } }
  begin() { const c_ = this.chase, j = c_.job.def, T = this.chase.job.goal(), at = T && T.name; if (this.again) return this.g.hud.call("New rig, same job", "They are still looking for the other one", 4); this.g.hud.call(j.name, { bank: "By " + at + (this.plan && !this.plan.off ? ". Follow your line." : ". Follow the light."), museum: "First piece: by " + at + ". Drive gently.", truck: c_.job.calmly ? "It is on its round. Stay right behind it, and do not touch it." : "It is on its round. Ram it until the doors give.", tram: "Pull alongside and match its speed.", prison: c_.loud ? "Park near the bus. They will run for you." : "Park near the bus, out of the searchlight." }[j.id], 5); }

  // ---------------------------------------------------------------- the gold: a pallet of bars by the kerb, under a light you can see from streets away
  _gold() {
    const K = t => (this.things.push(t), t), bar = K(new THREE.CylinderGeometry(0.075, 0.105, 0.42, 4, 1)); bar.rotateY(Math.PI / 4); bar.rotateZ(Math.PI / 2); bar.scale(1, 0.75, 1); this.geo = { bar, pallet: K(new THREE.BoxGeometry(1.5, 0.14, 1.2)), beam: K(new THREE.CylinderGeometry(0.9, 0.9, 1, 20, 1, true)), ring: K(new THREE.RingGeometry(6.4, 7, 48)) };
    const fade = document.createElement("canvas"); fade.width = 4; fade.height = 64; { const x = fade.getContext("2d"), q = x.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.6, "rgba(255,255,255,.35)"); q.addColorStop(1, "rgba(255,255,255,1)"); x.fillStyle = q; x.fillRect(0, 0, 4, 64); } const tex = K(new THREE.CanvasTexture(fade));
    this.mat = { gold: K(new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 0.85, roughness: 0.28, emissive: 0x6b3d00, emissiveIntensity: 0.7 })), wood: K(new THREE.MeshStandardMaterial({ color: 0x7a5b38, roughness: 0.9 })), beam: K(new THREE.MeshBasicMaterial({ color: 0xffb02e, map: tex, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false })), ring: K(new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })) };
  }
  // Everything that stands in the city for this job, and the ways out of it
  _stage() {
    const c = this.chase, W = c.ways, P = this.props, w = this.w, h = this.h = (x, z) => w.coarse(x, z) + (w.shown ? w.shown(x, z, 8) : 0), put = (G, of) => { this.g.scene.add(G); this.drawn.push(G); if (of) G.userData.of = of; return G; }, J = c.job;
    for (const s of W.paint) put(paintShop(P, s, h)); for (const g of W.garages) for (const s of g) put(garageDoor(P, s, h)); this.frames = W.scaffolds.map(s => put(scaffold(P, s, h), s)); for (const l of W.leaps) put(leapRamps(P, l, h, (x, z) => W.height(x, z))); if (W.exit) this.safe = put(safeHouse(P, W.exit, h)); if (W.bolt) put(safeHouse(P, W.bolt, h)); if (W.swap && !this.setup.back) this._tarp(W.swap);
    if (J.id === "truck") this.truck = new TruckModel(this.kit, P, this.g.scene, !this.low); if (J.id === "tram") this.tram = J.cars.map((q, k) => put(tramCar(P, k))); if (this.tram) loadFigure().then(M => { if (!M || this.chase !== c) return; const m = ["muscle", "safe", "inside"].map(r => c.who(r)).find(Boolean); this.hand = new Actor(M, m ? PEOPLE[m.id] : { ...YOU, top: "#5b6b48" }, this.tram[1], { shadow: !this.low }); this.toss = put(crate(P)); this.toss.scale.setScalar(0.5); this.toss.visible = false; }).catch(e => console.error(e)); if (J.id === "prison") this.bus = new PrisonBus(P, this.g.scene, J, h);
    this.light = this._light(); this.spots = new Map();
  }
  // the light over what you are after: you can see it from streets away
  _light() { const G = new THREE.Group(), b = new THREE.Mesh(this.geo.beam, this.mat.beam), r = new THREE.Mesh(this.geo.ring, this.mat.ring); b.scale.y = 120; b.position.y = 60; b.renderOrder = 6; r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.renderOrder = 3; G.add(b, r); G.userData = { b, r }; this.g.scene.add(G); this.drawn.push(G); return G; }
  // a pile to load from: bags on a cart, or one of the museum's pieces
  _pile(s, k) {
    const G = new THREE.Group(), id = this.chase.jobId; G.position.set(s.x, this.h(s.x, s.z), s.z); G.rotation.y = Math.atan2(-s.tx, -s.tz); const list = []; if (id === "museum") { const q = piece(this.props, k % 3); G.add(q); list.push(q); } else { if (id === "bank") G.add(cart(this.props)); for (let i = 0; i < s.n; i++) { const b = bag(this.props), q = i % 4; b.position.set(id === "bank" ? (q & 1 ? 0.27 : -0.27) : Math.sin(i * 2.3) * 1.1, (id === "bank" ? 0.28 : 0) + (id === "bank" ? (i >> 2) * 0.42 : 0), id === "bank" ? (q & 2 ? 0.38 : -0.32) : Math.cos(i * 2.3) * 1.3); b.rotation.y = i * 1.7; if (id !== "bank") b.rotation.z = i & 1 ? 1.3 : 0.1; G.add(b); list.push(b); } } const L = this._light(); this.drawn.pop(); this.g.scene.remove(L); G.add(L); L.rotation.y = -G.rotation.y; this.g.scene.add(G); const e = { G, list, L }; this.piles.set(s, e); return e;
  }
  // the second rig under its tarp, wherever it stands now (null: gone), and a purple light over it from the alarm on
  _tarp(s) {
    if (!this.tarp) { if (!s) return; this.g.scene.add(this.tarp = hiddenRig(this.props, s, this.h)); this.drawn.push(this.tarp); const L = this.tarpLight = this._light(); if (!this.mat.swap) { this.mat.swap = this.mat.beam.clone(); this.mat.swap.color.set(0xa64dff); this.mat.swap.blending = THREE.NormalBlending; this.mat.swap.opacity = 0.8;      /* (adding light to a bright sky leaves no purple in it) */ this.things.push(this.mat.swap); } L.userData.b.material = this.mat.swap; L.userData.r.visible = L.visible = false; }
    this.tarp.visible = !!s; if (!s) { this.tarpLight.visible = false; return; } setDown(this.tarp, s, this.h); this.tarpLight.position.copy(this.tarp.position);
  }
  // which way something is, from behind the wheel
  _side(s) { const v = this.g.veh, a = Math.atan2(s.x - v.p[0], -(s.z - v.p[2])) - v.heading(), q = Math.atan2(Math.sin(a), Math.cos(a)), b = Math.abs(q); return b < 0.8 ? "ahead" : b > 2.35 ? "behind you" : q > 0 ? "to the right" : "to the left"; }
  _beam(L, q) { const b = L.userData.b; b.visible = q > 12; b.scale.x = b.scale.z = Math.min(2.2, 0.35 + q / 110); if (!CALM) L.userData.r.scale.setScalar(1 + 0.03 * Math.sin(this.beat)); }

  // ---------------------------------------------------------------- the game's clock
  step(dt) { this.chase.step(dt); }
  update(dt) {
    const g = this.g, c = this.chase; c.update(dt); if (this.film) this.film.record(dt); this.kit.tick(dt); this._show(dt); this._flood(dt); this._helpers(dt); if (this.visit) this.visit.update(dt);
    for (const q of c.cops) { if (q.out) continue; const d = Math.hypot(q.veh.p[0] - g.veh.p[0], q.veh.p[2] - g.veh.p[2]); if (d < 60 && !this.low) wheelSpray(g.parts, q.veh, g.view.pal, dt, g.q * 0.5); if (q.wreck && d < 120) this._smoke(q, dt); }
    if (c.chop && c.chop.home && c.chop.hurt > 200) { const p = c.chop.p; if (Math.random() < dt * 22) g.parts.emit(p[0], p[1] + 1, p[2], 0, 1.5, 0, 0.12, 0.12, 0.12, 0.6, 0.9, 2.2, -0.6, 2); }
    this._sound(dt); if ((this._r -= dt) <= 0) { this._r = 0.1; this._radar(); this._bar(); if (this.phone) { if (c.over) this.phone = this.phone.dispose(); else this.phone.tick(); } }
    if (c.over && !this.online && !g.done && c.endT > 0.05) { g.hud.call(c.state === "away" ? "You got away" : "Busted", c.state === "away" ? money(c.take) + " of it yours" : c.bars ? "It all goes back" : "Empty hands", 4); g._finish(); }
  }
  // what there is to take, and what the gadgets left behind
  _show(dt) {
    const g = this.g, c = this.chase, J = c.job, v = g.veh; this.beat = (this.beat || 0) + dt * 3; const M = J.marks(), mv = !c.over && !this.blind && M.find(m => m.moving || !J.piles.includes(m)); this.light.visible = !!mv; if (mv) { this.light.position.set(mv.x, this.h(mv.x, mv.z), mv.z); this.light.userData.r.visible = !mv.moving; this._beam(this.light, Math.hypot(mv.x - v.p[0], mv.z - v.p[2])); } { const S = c.ways.swap, L = this.tarpLight; if (L && (L.visible = !!S && c.on && !c.over && !this.blind)) this._beam(L, Math.hypot(S.x - v.p[0], S.z - v.p[2])); }
    J.piles.forEach((s, k) => { const on = s.left > 0 && !this.blind && (s.first || c.on || J.got > 0); let e = this.piles.get(s); if (!e) { if (!on) return; e = this._pile(s, k); } e.G.visible = on; if (!on) return; if (e.G.position.x !== s.x || e.G.position.z !== s.z) e.G.position.set(s.x, this.h(s.x, s.z), s.z); e.list.forEach((b, i) => { b.visible = i < s.left; }); this._beam(e.L, Math.hypot(s.x - v.p[0], s.z - v.p[2])); });
    for (const [kind, L] of [["oil", c.oil], ["tacks", c.tacks]]) for (const q of L) if (!this.spots.has(q)) { const m = spot(this.props, kind, q, this.h); g.scene.add(m); this.spots.set(q, m); } for (const [q, m] of this.spots) { if (m.oil) m.oil.opacity = 0.9 * Math.min(1, slickness(q) * 1.25); if (!c.oil.includes(q) && !c.tacks.includes(q)) { g.scene.remove(m); this.spots.delete(q); } }
    const eye = g.camera.position; for (const q of c.clouds) if (Math.random() < dt * (this.low ? 9 : 20) && q.t > 1.5 && Math.hypot(q.x - eye.x, q.z - eye.z) > q.r + 2.5) g.parts.emit(q.x + (Math.random() - 0.5) * q.r, q.y + Math.random() * 1.6, q.z + (Math.random() - 0.5) * q.r, 0, 0.35, 0, 0.86, 0.87, 0.88, 0.62, 2.4 + Math.random() * 1.6, 2.4, -0.05, 0.9);
    if (this.key && !c.shadow) { const s = c.gadget.id === "none" ? "" : c.hold > 0 ? Math.ceil(c.hold) + " s" : c.shots + " left"; if (s !== this._ks) { this._ks = s; this.key.lastChild.textContent = s; this.key.disabled = !c.shots || c.hold > 0; } }
  }
  // What the crew does that is not in the rules of the chase: green lights ahead of you, a thing put right while you hide, the drone and its marks
  _helpers(dt) {
    const g = this.g, c = this.chase, v = g.veh, on = !c.over && !c.shadow, sp = Math.hypot(v.v[0], v.v[2]); const hold = on && c.green > 0 ? (Math.abs(v.v[0]) > Math.abs(v.v[2]) ? 1 : 0) : on && c.on && c.sk("hacker") && sp > 3 ? (Math.abs(v.v[0]) > Math.abs(v.v[2]) ? 1 : 0) : on && c.on && c.sk("hacker") ? g.city.hold : null; if (hold !== g.city.hold) { g.city.hold = hold; g.city._lights(); }
    const m = on && c.sk("mechanic"); if (c.patch) { c.patch = false; for (let n = 0; n < 3 && g.harm && g.harm.broken && !g.harm.fix; n++) if (!g.harm.patch()) break; }
    if (m && g.harm && g.harm.broken && (c.state === "search" || sp < 1)) { if ((this.fixT = (this.fixT || 0) + dt) > 9 - 6 * m) { this.fixT = 0; const q = g.harm.patch(); if (q) { g.sound.clunk(); g.hud.news(this._first("mechanic") + " has fixed the " + q.toLowerCase(), 2); } } } else this.fixT = 0;
  }
  // The lookout's drone over the rig, and a mark over every police car it can see, through walls and all
  _drone(dt) {
    const c = this.chase, g = this.g, k = c.over ? 0 : c.sk("lookout"), v = g.veh; if (!k && !this.fly) return; if (!this.fly) { this.fly = drone(this.props); g.scene.add(this.fly); this.drawn.push(this.fly); this.flags = []; this.flagM = this.props.keep(new THREE.SpriteMaterial({ map: this.props.keep(drawn(64, 64, x => { x.fillStyle = "#ff4d3d"; x.strokeStyle = "#0c0d0f"; x.lineWidth = 5; x.lineJoin = "round"; x.beginPath(); x.moveTo(10, 16); x.lineTo(54, 16); x.lineTo(32, 52); x.closePath(); x.stroke(); x.fill(); })), depthTest: false, depthWrite: false, transparent: true, opacity: 0.9, fog: false, toneMapped: false, sizeAttenuation: false })); this.fly.position.set(v.p[0], v.p[1] + 9, v.p[2]); }
    const F = this.fly, t = this.beat || 0, e = 1 - Math.exp(-dt * 2.5), a = CALM ? 0.8 : t * 0.12; F.visible = k > 0; F.position.x += (v.p[0] + Math.sin(a) * 7 - F.position.x) * e; F.position.z += (v.p[2] + Math.cos(a) * 7 - F.position.z) * e; F.position.y += (v.p[1] + 11 + (CALM ? 0 : Math.sin(t) * 0.3) - F.position.y) * e; if (Math.hypot(F.position.x - v.p[0], F.position.z - v.p[2]) > 60) F.position.set(v.p[0], v.p[1] + 11, v.p[2]); for (const r of F.userData.rotors) r.rotation.y += dt * 40;
    let n = 0; if (k && c.on) for (const q of c.cops) { if (q.out || q.wreck) continue; const d = Math.hypot(q.veh.p[0] - v.p[0], q.veh.p[2] - v.p[2]); if (d > 90 + 150 * k) continue; let s = this.flags[n++]; if (!s) { s = new THREE.Sprite(this.flagM); s.renderOrder = 20; s.scale.set(0.034, 0.034, 1); g.scene.add(s); this.flags.push(s); this.drawn.push(s); } s.visible = true; s.position.set(q.veh.p[0], q.veh.p[1] + 3.1, q.veh.p[2]); } for (; n < (this.flags || []).length; n++) this.flags[n].visible = false;
  }
  // Whoever is on the freight tram: picks a crate up, and throws it across so that it lands as it counts
  _hand(dt) {
    const J = this.chase.job, v = this.g.veh, A = this.hand, i = Math.max(1, J.near ? J.cars.indexOf(J.near) : this.handOn || 1), q = J.cars[i], dx = v.p[0] - q.p[0], dz = v.p[2] - q.p[2], s = dx * q.m[0] + dz * q.m[2] < 0 ? -1 : 1, x = s * 0.98, want = Math.max(-4, Math.min(4, dx * q.m[6] + dz * q.m[8])), jump = i !== this.handOn || s !== this.handSide; if (jump) { this.handOn = i; this.handSide = s; this.tram[i].add(A.group); A.put(x, want, 0); } A.floor = 0.86;
    const z = A.at[1] + Math.max(-2.4 * dt, Math.min(2.4 * dt, want - A.at[1])), busy = !!J.near && J.left > 0 && Math.abs(J.slip) <= 2.6, k = busy ? J.load : 0, out = Math.max(0, (k - 0.5) * 2), C = this.toss; A.update(dt, { x, z, hold: k > 0.05 && !out, at: out && out < 0.5 ? [x + s * 0.9, 1.5 + 0.86, z] : null, face: -s * Math.PI / 2 }); A.group.visible = J.left > 0 || J.got > 0;
    C.visible = k > 0.05; if (!C.visible) return; A.group.updateWorldMatrix(true, true); const P = C.position; A.in.getWorldPosition(P); P.y -= 0.25; if (out) { P.x += (v.p[0] - P.x) * out; P.z += (v.p[2] - P.z) * out; P.y += (v.p[1] + 0.5 - P.y) * out + Math.sin(out * Math.PI) * 1.3; } C.rotation.set(CALM ? 0 : out * 2.2, -q.yaw, 0);
  }
  _smoke(q, dt) { const g = this.g, v = q.veh, m = v.m, z = v.noseZ + 0.7; if (q.wreck < 20 && Math.random() < dt * 9) g.parts.emit(v.p[0] + m[6] * z, v.p[1] + 0.5, v.p[2] + m[8] * z, (Math.random() - 0.5) * 0.6, 1.4, (Math.random() - 0.5) * 0.6, 0.3, 0.3, 0.31, 0.45, 0.5 + Math.random() * 0.4, 2, -0.5, 1.6); }
  // What the rules say as they go, in words.
  _told(k, x) {
    const g = this.g, h = g.hud, c = this.chase; if (!h) return; if (this.film) this.film.note(k, x);
    if (k === "alarm") { h.call("The alarm is on", x.loud ? "They are running for you. Hold still!" : x.lit ? "They saw you in the light. Get them out of there!" : x.count ? "They have counted heads. Go!" : x.found ? "Somebody has noticed. Go!" : c.jobId === "truck" ? "The driver has called it in. Ram it until it opens." : c.jobId === "tram" ? "Stay with it, or leave now." : c.jobId === "bank" ? "Leave now, or wait for another bag" : "Lose the police", 4); g.sound.clunk(); }
    else if (k === "bag") { g.sound.clunk(); this._bagged = c.bars; if (x.second) h.news("+" + money(x.worth) + " in the second car", 2); else if (c.state !== "go") h.news("+" + money(x.worth) + (c.kg > 250 ? " · you feel the weight" : ""), 2.2); else if (x.at.soft) h.say(money(x.worth) + ", and nobody heard a thing. " + (c.job.hush > 0 ? "The next one is quiet too." : "That was the last quiet one."), 3.5); else h.say("One is in. " + (c.job.left ? "Wait for the next, or go." : "Go, quietly."), 4); }
    else if (k === "dent") { if (x > 0) h.news("The doors are " + Math.round((1 - x) * 100) + "% gone", 1.6); } else if (k === "open") { h.call("It is open", "Stop behind it and load up", 4); g.sound.thump(2); }
    else if (k === "crack") h.say("Careful! The " + (c.bars > 1 ? "pieces are" : "piece is") + " down to " + Math.round(x * 100) + "% of the price.", 2.6);
    else if (k === "paintseen") h.say("Not while they can see you. Lose them for a moment first.", 3); else if (k === "painted") { this._paint(); h.call("New paint", "They are looking for the old color", 3.5); } else if (k === "paintknown") { this._paint(); h.say("New paint, but Quill's man saw it. They know the color.", 5); }
    else if (k === "swap") { c.held = true; g._busy(0.8, "Changing rigs", () => setTimeout(() => { if (!g.gone && this.chase) this._swap(); }, 0)); } else if (k === "swapgone") { this._tarp(null); h.say("Quill got here first: the second rig is gone.", 5); } else if (k === "swapseen") h.say("Not while they can see you, or they will know both rigs.", 3); else if (k === "boltseen") h.say("Do not lead them here. Lose them first.", 3.5); else if (k === "safeseen") h.say("Do not lead them here. Lose them first.", 3.5);
    else if (k === "garage") { g.camYaw = g.veh.heading(); g._camera(1, true); g.hud.sync(); h.call("Out the other side", c.tip ? "They saw you go in, and will work it out" : c.wiped ? this._first("hacker") + " has wiped the cameras" : "Nobody saw you go in", 3.5); } else if (k === "tip") h.say("They have worked out where you came out.", 3);
    else if (k === "leap") h.call("Over it", c.on ? "They have to go round" : "", 2.2); else if (k === "scaffold") { h.news("It is coming down!", 1.6); g.sound.thump(1.5); } else if (k === "crash down") { g.sound.thump(3); this._dust(x.s); h.say(x.n ? (x.n === 1 ? "It came down on one of them." : "It came down on " + x.n + " of them.") : "The street behind you is shut.", 3); }
    else if (k === "quillcall") { if (this.phone) this.phone.dispose(); this.phone = new Phone(c.quill, h.top); this._ring(); } else if (k === "quilltalk" || k === "quillslip" || k === "quillhang") { if (this.phone) { this.phone.show(); if (this.phone.gone) this.phone = null; } if (k === "quillslip") h.say("Now you know where she is waiting: the red Q on the radar.", 3.5); }
    else if (k === "quilltrap") h.call("Quill was waiting here", x.known ? "Right where she said. Turn off, or squeeze by" : "You use this street a lot. Turn off, or squeeze by", 4.5); else if (k === "quillcar") h.call("Detective Quill", "She has come herself, in the dark red Charger", 5); else if (k === "quillout") { h.call("Quill is out of it", "Her car is done. Now get away with it", 5); g.sound.thump(2); }
    else if (k === "quill") { h.call("Detective Quill", x, 5); } else if (k === "gadget") { if (x === "jammer") h.say("Their radios are out for twelve seconds.", 3); g.sound.clunk(); } else if (k === "radio") h.say("Their radios are back.", 2.5); else if (k === "slip") h.news("One of them is spinning", 1.8); else if (k === "tacked") h.news("Flat tires behind you", 1.8);
    else if (k === "panic") h.say(PEOPLE[x.id].name + " has lost their nerve! " + { driver: "No second rig for now.", blocker: "They are hanging back.", lookout: "The radar is down to its usual reach.", hacker: "The lights are on their own.", safe: "Loading takes longer.", muscle: "Everything feels heavier.", inside: "Keep calm.", mechanic: "No repairs for now." }[x.role], 3.5); else if (k === "nerve") h.news(PEOPLE[x.id].name + " is back at it", 2);
    else if (k === "called") { h.say(PEOPLE[x.id].name + ": \"" + CALLS[x.role].said + "\"", 3); g.sound.clunk(); }
    else if (k === "ride") { this._tarp(x); const at = this.far_(Math.hypot(x.x - g.veh.p[0], x.z - g.veh.p[2])) + " " + this._side(x); if (x.again) h.news("Your other rig has moved up: " + at, 3.5); else h.call("Your other rig is here", "It is " + at + ", under the purple light", 4.5); }
    else if (k === "trouble") this._trouble(x); else if (k === "jet") { h.news("Up you go!", 1.5); g.sound.thump(1.4); }
    else if (k === "calm") h.call("They gave up", "The job is still there", 4);
    else if (k === "heat") { h.call("Heat " + c.level, x, 4); } else if (k === "lost") h.say(c.bars && c.ways.exit && !c.safe ? "Out of sight. Reach the safe house and it is over. Hiding takes about " + Math.max(5, Math.round(c.left / 5) * 5) + " seconds, and they look wider all the time." : "Out of sight. Stay hidden and the heat goes down, a light at a time. Parked, they have to come close to spot you.", 6); else if (k === "inside") h.say(x.grade > 0 ? "Beautiful work inside. 15% more, and the police start cooler." : x.grade < 0 ? "That went badly inside. 10% less, and a level more heat." : x.how === "play" ? "Good enough. They are in." : "They are in. An ordinary night.", 4); else if (k === "spotted") h.say("They see you again!", 3);
    else if (k === "block") h.say(x.spikes ? "Spike strip ahead!" : "Roadblock ahead!", 3); else if (k === "spiked") { h.say("Spiked! Your tires are flat. They pump themselves up again in a little while.", 5); g.sound.thump(1.2); } else if (k === "air") h.say("Tires are back up.", 2.5);
    else if (k === "wreck") { if (x.kind === "quill") return; if (x.by === "wall") h.news("A police car hit a wall.", 2.5); else if (x.by !== "own" && x.by !== "roll") h.say("One police car out of it.", 2.5); } else if (k === "chopper") h.say("Police helicopter. Keep buildings between you, or wait: it runs low on fuel.", 5); else if (k === "fuel") h.say("The helicopter is going back for fuel.", 3); else if (k === "chopdown") h.say("The helicopter is smoking. It is going home.", 3.5);
  }
  // Something has gone wrong (js/heist-trouble.js): what it is, and what to do about it
  _trouble(x) {
    const g = this.g, h = g.hud, c = this.chase, s = x.s, far = this.far_(Math.hypot(s.x - g.veh.p[0], s.z - g.veh.p[2])); g.sound.clunk();
    if (x.kind === "house") { if (this.safe) g.scene.remove(this.safe); g.scene.add(this.safe = safeHouse(this.props, s, this.h)); this.drawn.push(this.safe); h.call("Not that safe house!", "Police are at the door. Go to " + s.name + ", " + far + " away", 5.5); }
    else if (x.kind === "driver") { this._tarp(s); h.call("Your second rig has moved", "Its driver lost their nerve. It is " + s.name + " now, " + far + " away", 5.5); }
    else h.call("A water main has burst", c.police ? "The street is under water" : "The street ahead is under water. Go round, or plow through", 5);
  }
  // the burst water main: the water on the street, and the jet in the middle of it
  _flood(dt) {
    const g = this.g, F = this.chase.trouble.flood; if (F !== this.wet) { if (this.pool) { g.scene.remove(this.pool); this.pool = null; } this.wet = F; if (F) { g.scene.add(this.pool = flood(this.props, F, this.h)); this.drawn.push(this.pool); } } if (!F || Math.hypot(F.x - g.veh.p[0], F.z - g.veh.p[2]) > 260) return;
    const y = this.h(F.x, F.z), n = dt * (this.low ? 26 : 60) * Math.min(1, F.t / 3); for (let i = 0; i < n || Math.random() < n - i && i < n + 1; i++) { const a = Math.random() * 6.283, q = Math.random() * 1.3; g.parts.emit(F.x, y + 0.2, F.z, Math.cos(a) * q, 9.5 + Math.random() * 3, Math.sin(a) * q, 0.82, 0.9, 0.96, 0.6, 0.5 + Math.random() * 0.4, 2, 9.8, 1.1); }
  }
  // A new color, one that is well away from the old one
  _paint() { const p = this.g.model && this.g.model.paint; if (!p || !p.color) return; const was = {}; p.color.getHSL(was); const L = [0x1f5fa8, 0xb3261e, 0x1f7a4c, 0xe0a81c, 0x6b3fa0, 0xe8e6e0, 0x15181c, 0xd8662a].filter(c => { const q = {}; new THREE.Color(c).getHSL(q); const d = Math.abs(q.h - was.h); return Math.min(d, 1 - d) * Math.min(q.s, was.s) > 0.12 || Math.abs(q.l - was.l) > 0.3; }); p.color.set(L[Math.floor(Math.random() * L.length)] || 0x1f5fa8); const v = this.g.veh; for (let i = 0; i < 24; i++) this.g.parts.emit(v.p[0] + (Math.random() - 0.5) * 3, v.p[1] + Math.random() * 1.4, v.p[2] + (Math.random() - 0.5) * 4, 0, 0.5, 0, p.color.r * 0.8 + 0.2, p.color.g * 0.8 + 0.2, p.color.b * 0.8 + 0.2, 0.5, 1, 1.4, -0.1, 1.5); }
  // her phone: two short buzzes, and the same in a controller
  _ring() { const g = this.g, s = g.sound, A = s.ctx; if (g.input.pads) g.input.pads.pulse(0.3, 160); if (!A || !s.master || s.on === false) return; const o = A.createOscillator(), v = A.createGain(), t = A.currentTime; o.type = "triangle"; o.frequency.value = 660; v.gain.value = 0; o.connect(v); v.connect(s.master); for (const d of [0, 0.3]) { v.gain.setValueAtTime(0, t + d); v.gain.linearRampToValueAtTime(0.07, t + d + 0.02); v.gain.linearRampToValueAtTime(0, t + d + 0.18); } o.start(t); o.stop(t + 0.6); o.onended = () => v.disconnect(); }
  _first(role) { const m = this.chase.who(role); return m ? PEOPLE[m.id].name : "Your crew"; }
  _dust(s) { for (let i = 0; i < 34; i++) { const a = (Math.random() - 0.5) * s.w, x = s.mx - s.tz * a + (Math.random() - 0.5) * 4, z = s.mz + s.tx * a + (Math.random() - 0.5) * 4; this.g.parts.emit(x, this.h(x, z) + 0.4, z, (Math.random() - 0.5) * 3, 1.2 + Math.random(), (Math.random() - 0.5) * 3, 0.62, 0.57, 0.5, 0.6, 1.2 + Math.random(), 2.2, 0.1, 1.4); } }
  // Into the second rig: the city is loaded again with it, and the chase goes on where it was (App.heistSwap)
  _swap() { const g = this.g, c = this.chase, v = g.veh, D = c.who("driver"), run = {}; let to = this.setup.plan.second || D && PEOPLE[D.id].rig; if (!to || to === g.rig.id) to = g.rig.id === "ford-bronco" ? "toyota-supra-mk4" : "ford-bronco"; for (const k of ["clock", "penalty", "points", "resets", "started"]) run[k] = g[k]; g.app.heistSwap(to, { chase: c.save(), second: g.rig.id, off: !!(this.plan && this.plan.off), run, at: { x: v.p[0], z: v.p[2], h: v.heading() } }); }
  // the gadget's key, or 0. False where there is none, and 0 is the lights as ever
  press() { const c = this.chase; if (!c || c.gadget.id === "none") return false; c.use(); return true; }
  // A hit from a weapon: one round of a stream, or a blast (js/cannon.js, js/sling-combat.js)
  round(kind, veh, share = 1) { return veh && this.chase.struck(veh, (ROUND[kind] || (WEAPONS[kind] ? WEAPONS[kind].dmg * 1.8 : 2)) * share); }
  strike(s) { if (!s.veh || s.veh === this.g.veh) return; const k = s.kind === "shell" ? 150 : s.kind === "cannon" ? 9 : WEAPONS[s.kind] ? WEAPONS[s.kind].dmg * 1.8 : 30; this.chase.struck(s.veh, k * (s.power == null ? 1 : s.power)); }
  // Hands, teeth and buckets (js/sling-combat.js, js/beast-ui.js, js/digger-ui.js) tell one place: it counts here and, with the Damage switch on, there.
  get sling() { return this._hands || (this._hands = { strike: s => { this.strike(s); if (this.g.strike) this.g.strike(s); } }); }
  // Back on the street: on its wheels, on the nearest street, pointing along it. The police do not wait.
  upright() {
    const g = this.g, v = g.veh, c = this.chase, R = c.roads, s = R.near(v.p[0], v.p[2], [-v.m[6], -v.m[8]]); if (!s || g.done || g.busy > 0) return; const e = s.e, dx = (R.x[e.b] - R.x[e.a]) / e.len, dz = (R.z[e.b] - R.z[e.a]) / e.len, w = v.m[6] * dx + v.m[8] * dz < 0 ? 1 : -1, h = Math.atan2(dx * w, -dz * w);
    v.place(s.x - dz * e.off, s.z + dx * e.off, h); v._wall = null; v.events.length = 0; g.camYaw = h; g.resets++; c.spread(); g._busy(1.2, "Back on the street"); g._camera(1, true); g.hud.sync();
  }

  // ---------------------------------------------------------------- once a drawn frame
  // Beside a row of weapons two more round keys are more than a phone has room for: there they are two flat ones, one over the other, at its left. (Looked at
  // again all the time: a robot has its row only while it stands, and takes it along when it goes.)
  _seat() {
    const feet = this.g.hud.feet, L = [this.crewK, this.key].filter(Boolean); if (!feet || !L.length) return; const F = [...feet.children].find(e => e.classList.contains("fires")), P = F ? this.squad || (this.squad = el("div", "squad")) : feet; if (F && P.parentNode !== F) F.prepend(P); if (L.every(k => k.parentNode === P)) return;
    if (F) P.append(...L); else { P.prepend(...L); if (this.squad) this.squad.remove(); }
  }
  sync(dt) { this._seat(); if (this.calls && !this.calls.hidden) { if (this.visit && this.visit.can) this.askCrew(false); else this.callsAt.keep(""); } if (this.kit) this.kit.night.value = this.g.city.night;
    const g = this.g, c = this.chase, cam = g.camera.position, shadow = g.settings.quality !== "low", seen = new Set(); if (g.paused && this.siren) { const t = this.sc.currentTime; for (const v of this.siren) v.v.gain.setTargetAtTime(0, t, 0.03); this.rotor.v.gain.setTargetAtTime(0, t, 0.03); }      // (nothing wails over the menu)
    { const h = this.h, J = c.job; if (this.truck) { this.truck.sync(J.veh, dt); this.truck.swing(J.open, dt); } if (this.tram) this.tram.forEach((G, i) => { const q = J.cars[i], a = 3, s = Math.sin(q.yaw), k = Math.cos(q.yaw), y0 = h(q.p[0] + s * a, q.p[2] - k * a), y1 = h(q.p[0] - s * a, q.p[2] + k * a); G.position.set(q.p[0], (y0 + y1) / 2, q.p[2]); G.rotation.set(Math.atan2(y0 - y1, 2 * a), -q.yaw, 0, "YXZ"); G.userData.crates.forEach((b, n) => { b.visible = (i - 1) * 4 + n < J.left; }); }); if (this.hand) this._hand(dt); if (this.bus) this.bus.sync(J, dt, !c.over);
      for (const G of this.frames || []) { const q = G.userData.of; G.visible = !q.gone; if (q.t >= 0) tip(G, q); }
      for (const q of c.mates) { if (!this.mateArt) break; let m = this.models.get(q); if (!m) { m = buildRig(q.rig, q.veh, q.gear, this.mateArt); m.show = on => { m.root.visible = on; }; m.far = m.light = () => {}; const d = m.dispose; m.dispose = () => { g.scene.remove(m.root); d(); }; g.scene.add(m.root); this.models.set(q, m); } m.show(!q.out); if (!q.out) m.sync(q.inp, Math.hypot(q.veh.p[0] - cam.x, q.veh.p[2] - cam.z), dt); } }
    for (const q of c.cops) { let m = this.models.get(q); if (q.out) { if (m) m.show(false); continue; } if (!m) this.models.set(q, m = new CopCar(this.kit, q.kind, g.scene, shadow)); { const d = Math.hypot(q.veh.p[0] - cam.x, q.veh.p[2] - cam.z); m.show(d < 420); m.far(d); } if (!q.wreck !== m.on) m.light(!q.wreck); if (m.root.visible) m.sync(q.veh, dt); }
    for (const b of c.blocks) { for (const q of b.cars) { seen.add(q); let m = this.parked.get(q); if (!m) this.parked.set(q, m = new CopCar(this.kit, q.kind, g.scene, shadow)); m.park(q, this.w); m.far(Math.hypot(q.p[0] - cam.x, q.p[2] - cam.z)); } if (b.strip) { seen.add(b); if (!this.strips.has(b)) this.strips.set(b, spikeStrip(this.kit, g.scene, b.strip, this.w)); } }
    for (const M of [this.parked, this.strips]) for (const [q, m] of M) if (!seen.has(q)) { m.dispose(); M.delete(q); }
    if (this.plan) this.plan.update(dt, g.veh, !c.over && !this.blind, g.settings.brakeLine !== false && !(g.gadgets && g.gadgets.flying));
    this._drone(dt);
    if (c.chop) { if (!this.bird) this.bird = new PoliceChopper(this.kit, g.scene, this.low); this.bird.root.visible = true; this.bird.sync(c.chop, [c.known.x, 0, c.known.z], this.w, dt, this.kit.night.value = g.city.night || 0); } else if (this.bird) { this.bird.root.visible = this.bird.beam.visible = this.bird.pool.visible = false; }
  }

  // ---------------------------------------------------------------- the bar at the top: the radar, how hot it is, what to do now
  ui() {
    const g = this.g, hud = g.hud, c0 = this.chase, bar = this.bar = el("div", "panel chasebar"); hud.root.classList.add("is-chase"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "The chase");
    const c = this.map = el("canvas", "c-radar"); c.width = c.height = 168; c.setAttribute("aria-hidden", "true"); const read = el("div", "c-read"), heat = this.heatEl = el("div", "c-heat"); this.pips = [1, 2, 3, 4, 5].map(() => { const i = el("i"); heat.append(i); return i; }); heat.setAttribute("role", "img"); this.line = el("div", "c-line"); this.line.setAttribute("role", "status"); this.fill = el("i"); this.meter = el("div", "c-meter"); this.meter.append(this.fill); read.append(heat, this.line, this.meter); bar.append(c, read); hud.top.prepend(bar);
    hud.act.reset.firstChild.textContent = "Back to street"; hud.act.reset.title = "Set your rig on its wheels on the nearest street. The police do not wait."; this._key(); this._planKey(); this._bar(); this._radar();
  }
  // ---- the plan's own gear key, there while there is a plan: cancel it, and take it up again
  _planKey() { if (!this.plan) return; const h = this.g.hud, k = h.act.plan = h.key("Cancel plan", "", "L"); k.onclick = () => this.dropPlan(); h.acts.insertBefore(k, h.actsFold); this._planSays(); }
  _planSays() { const k = this.g.hud.act.plan, off = this.plan.off; k.firstChild.textContent = off ? "Follow plan" : "Cancel plan"; k.title = off ? "Put the line of your plan back on the road (L)" : "Take the line of your plan off the road, and go your own way (L)"; }
  dropPlan() { const P = this.plan; if (!P || this.chase.over) return false; P.off = !P.off; this._planSays(); this._bk = ""; this._bar(); this._radar(); this.g.hud.news(P.off ? "Plan canceled. Go your own way" : "Back to the plan: follow the line", 2.5); return true; }
  _key() { this._tool(); this._crewKey(); }
  // ---- the crew's moments (js/heist-calls.js): one key, and a face for each of them to tap
  _crewKey() {
    if (this.crewK) this.crewK.remove(); if (this.calls) { this.callsAt.done(); this.calls.remove(); } this.crewK = this.calls = null; const c = this.chase, g = this.g; if (c.shadow) return; const L = c.crew.filter(m => m.cut && CALLS[m.role]); if (!L.length) return;
    const k = this.crewK = el("button", "nosb lightk crewk" + (this.key ? " two" : "")); k.type = "button"; k.title = "Each of your crew can do one thing for you, once (9)"; k.setAttribute("aria-haspopup", "true"); k.append(el("b", null, "Crew"), el("i")); k.onclick = () => this.askCrew(); g.hud.feet.prepend(k); const P = this.calls = el("div", "crewcalls"); P.hidden = true; P.setAttribute("role", "group"); P.setAttribute("aria-label", "Call on your crew");
    for (const m of L) { const b = el("button", "crewcall"), t = el("span"); b.type = "button"; b.dataset.role = m.role; b.title = CALLS[m.role].does; t.append(el("b", null, CALLS[m.role].word), el("i", null, PEOPLE[m.id].name.split(" ")[0])); b.append(face(m.id), t); b.onclick = () => { const no = callOn(c, m.role); if (no) g.hud.say(no, 2.5); else this.askCrew(false); this._crewLeft(); }; P.append(b); } g.hud.root.append(P); this._crewLeft();
    // as near its key as there is room (js/free-spot.js)
    this.callsAt = new Spot(P, g.hud.root, (w, h) => { const r = k.getBoundingClientRect(); return innerHeight > innerWidth ? [r.left - w - 8, r.bottom - h] : [r.right - w, r.top - h - 8]; });
  }
  _crewLeft() { const c = this.chase; if (!this.crewK) return; let n = 0; for (const b of this.calls.children) { const off = c.called.has(b.dataset.role); b.disabled = off; if (!off) n++; } this.crewK.lastChild.textContent = n ? n + " ready" : "all done"; this.crewK.disabled = !n; }
  // opened and shut by its key; the key on a keyboard goes along the faces once it is open
  askCrew(to) {
    const P = this.calls, k = this.crewK; if (!P || !k || k.disabled) return; const open = !P.hidden; if (to === true && open) { const L = [...P.children].filter(b => !b.disabled), i = L.indexOf(document.activeElement); if (i === L.length - 1) { P.hidden = true; this.callsAt.done(); document.activeElement.blur(); } else L[i + 1].focus(); return; }
    P.hidden = to === false || to === undefined && open; if (P.hidden) { this.callsAt.done(); if (P.contains(document.activeElement)) document.activeElement.blur(); return; } this.callsAt.keep(""); if (to === true) P.children[0].focus();
  }
  _tool() { const G = this.chase.gadget; if (G.id === "none") return; const k = this.key = el("button", "nosb lightk"); k.type = "button"; k.title = G.note + " (0)"; k.append(el("b", null, { smoke: "Smoke", oil: "Oil", tacks: "Tacks", jammer: "Jam" }[G.id]), el("i", null, G.n + " left")); k.onclick = () => this.press(); this.g.hud.feet.prepend(k); }
  far_(m) { return this.g.settings.units === "km" ? Math.round(m / 10) * 10 + " m" : m > 480 ? (m / 1609.34).toFixed(1) + " mi" : Math.round(m * 3.281 / 50) * 50 + " ft"; }
  line_() { return null; }      // (in a room: what somebody else than the driver reads, js/heist-net.js)
  others_() {}
  _bar() {
    const c = this.chase, g = this.g, hud = g.hud; if (!this.bar) return; let text, k = 0, cls = "";
    const s = c.job.goal(), d = s ? Math.hypot(s.x - g.veh.p[0], s.z - g.veh.p[2]) : 0, far = m => this.far_(m), O = this.line_(), J = !c.over && c.job.text(), W = !c.over && c.ways.text(), E = c.ways.exit, B = c.ways.swap && c.ways.swap.brought && c.ways.swap, ride = B ? "second rig " + far(Math.hypot(B.x - g.veh.p[0], B.z - g.veh.p[2])) + " " + this._side(B) : "";
    if (O) ({ text, k, cls } = O); else if (c.bust > 0.02 && !c.over) { text = "Boxed in. Get moving!"; k = c.bust; cls = "bust"; } else if (W) ({ text, k, cls } = W); else if (J) ({ text, k, cls } = J); else if (c.state === "go") { text = s ? (s.moving ? "Catch " + s.name : c.job.def.name) + ": " + far(d) : "Time to go"; cls = "gold"; } else if (c.state === "search") { text = B ? "Hide " + Math.ceil(c.left) + " s, or " + ride : E && c.bars ? (this.plan && this.plan.off ? "Hide " : "Safe house " + far(Math.hypot(E.x - g.veh.p[0], E.z - g.veh.p[2])) + ", or hide ") + Math.ceil(c.left) + " s" : c.hiding ? "Lying low" : "Stay hidden: the heat is going down"; k = c.cool; cls = "cool"; } else if (c.state === "chase") { const near = c.seen || c.unseen <= 0; text = near ? "Lose the police" : B ? "Out of sight: " + ride : "Out of sight…"; k = near ? 0 : Math.min(1, c.unseen / 4); cls = "lose"; } else if (c.state === "away") { text = "Away clean"; k = 1; cls = "cool"; } else { text = "Busted"; k = 1; cls = "bust"; }
    const key = text + cls + Math.round(k * 50) + c.level + c.take; if (key === this._bk) return; this._bk = key; if (this.line.textContent !== text) this.line.textContent = text; this.bar.dataset.now = cls; this.fill.style.width = (k * 100).toFixed(0) + "%"; this.pips.forEach((p, i) => { p.classList.toggle("on", i < c.level); p.classList.toggle("fall", c.state === "search" && i === c.level - 1); }); this.heatEl.setAttribute("aria-label", "Heat " + c.level + " of 5"); hud.dist.textContent = c.take ? money(c.take) : "nothing yet";
  }
  // Streets round you, turned the way you look: the police in red and blue, gold in amber, roadblocks as bars. What is farther off sits on the rim.
  _radar() {
    const cv = this.map, c = this.chase, g = this.g, v = g.veh; if (!cv) return; const x = cv.getContext("2d"), S = cv.width, H = S / 2, reach = RADAR * (1 + 0.6 * c.sk("lookout")) * (c.has("police-scanner") ? 1.5 : 1) * (c.perks.has("radio") ? 1.25 : 1), k = (H - 7) / reach, px = v.p[0], pz = v.p[2], a = -(g.camYaw != null ? g.camYaw : v.heading()), ca = Math.cos(a), sa = Math.sin(a), at = (X, Z) => { const dx = (X - px) * k, dz = (Z - pz) * k; return [H + dx * ca - dz * sa, H + dx * sa + dz * ca]; };
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.fillStyle = "rgba(12,13,15,.82)"; x.fill(); x.clip(); x.strokeStyle = "#6b6f76"; x.lineCap = "round"; const R = c.roads, seen = new Set(), C0 = Math.floor((px - reach) / 32), C1 = Math.floor((px + reach) / 32), D0 = Math.floor((pz - reach) / 32), D1 = Math.floor((pz + reach) / 32);
    for (let i = C0; i <= C1; i++) for (let j = D0; j <= D1; j++) { const l = R.grid.get((i + 32768) * 65536 + (j + 32768)); if (l) for (const q of l) seen.add(q); } for (const w of [0, 1]) { x.strokeStyle = w ? "#6b6f76" : "#767a81"; x.lineWidth = w ? 9 : 5; x.beginPath(); for (const q of seen) { const e = R.edges[q]; if ((e.w > 13 ? 1 : 0) !== w) continue; const A = at(R.x[e.a], R.z[e.a]), B = at(R.x[e.b], R.z[e.b]); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); } x.stroke(); }
    const dot = (X, Z, r, col, rim) => { let [u, w] = at(X, Z); const d = Math.hypot(u - H, w - H), m = H - 11; if (d > m) { if (!rim) return; u = H + (u - H) * m / d; w = H + (w - H) * m / d; } x.fillStyle = col; x.strokeStyle = "#0c0d0f"; x.lineWidth = 3; x.beginPath(); x.arc(u, w, r, 0, 7); x.stroke(); x.fill(); };
    if (this.plan) this.plan.draw(x, at, 5); this.others_(dot); if (!this.blind) for (const [kind, X, Z, open] of c.ways.signs()) { let [u, w] = at(X, Z); const d = Math.hypot(u - H, w - H), m = H - 14; if (d > m) { if (kind !== "safe" && kind !== "swap" || !c.bars && !(kind === "swap" && c.ways.swap.brought)) continue; u = H + (u - H) * m / d; w = H + (w - H) * m / d; } sign(x, kind, u, w, kind === "swap" && c.ways.swap.brought ? 16 : 11, open); }
    for (const q of c.ways.junk) dot(q.p[0], q.p[2], 6, "#b0875a", false); for (const q of c.mates) if (!q.out) dot(q.veh.p[0], q.veh.p[2], 7, "#59d98a", true);
    if (this.tram && !this.blind) for (const q of c.job.cars) dot(q.p[0], q.p[2], 6, "#ffb02e", false); for (const s of c.over || this.blind ? [] : c.job.marks()) dot(s.x, s.z, s.first ? 9 : 7.5, "#ffb02e", true); if (c.state === "search") { const [u, w] = at(c.known.x, c.known.z); x.strokeStyle = "rgba(95,200,255,.8)"; x.lineWidth = 3; x.beginPath(); x.arc(u, w, 15, 0, 7); x.stroke(); }
    for (const t of c.quill.shown) { let [u, w] = at(t.x, t.z); const d = Math.hypot(u - H, w - H), m = H - 13; if (d > m) { u = H + (u - H) * m / d; w = H + (w - H) * m / d; } quillMark(x, u, w, 10); }
    for (const b of c.blocks) { const o = b.spikes ? 6 : 8, A = at(b.x - b.tz * o, b.z + b.tx * o), B = at(b.x + b.tz * o, b.z - b.tx * o); x.strokeStyle = b.spikes ? "#ff7a3c" : "#ff4d3d"; x.lineWidth = 7; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
    for (const q of c.cops) { if (q.out || q.wreck) continue; const m = q.veh.m, X = q.veh.p[0], Z = q.veh.p[2]; if (c.state === "search") { const A = at(X, Z), B = at(X - m[6] * 46 + m[8] * 20, Z - m[8] * 46 - m[6] * 20), D = at(X - m[6] * 46 - m[8] * 20, Z - m[8] * 46 + m[6] * 20); x.fillStyle = "rgba(255,90,70,.28)"; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.lineTo(D[0], D[1]); x.fill(); } dot(X, Z, q.kind === "heavy" ? 8.5 : 7, this.kit.lit ? "#5b8cff" : "#ff4d3d", true); } if (c.chop && !c.chop.home) { const [u, w] = at(c.chop.p[0], c.chop.p[2]); x.strokeStyle = "#f1e8d6"; x.lineWidth = 4; x.beginPath(); x.moveTo(u - 9, w - 9); x.lineTo(u + 9, w + 9); x.moveTo(u + 9, w - 9); x.lineTo(u - 9, w + 9); x.stroke(); }
    x.restore(); x.save(); x.translate(H, H); x.rotate(v.heading() + a); x.fillStyle = "#fff"; x.strokeStyle = "#0c0d0f"; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 5); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore(); x.strokeStyle = c.state === "chase" && c.seen ? (this.kit.lit ? "#5b8cff" : "#ff4d3d") : "rgba(241,232,214,.35)"; x.lineWidth = 4; x.beginPath(); x.arc(H, H, H - 3, 0, 7); x.stroke();
  }
  // what the city's own map (js/city-map.js) shows of it
  onMap(x, PX, PZ) { const c = this.chase, dot = (X, Z, r, col) => { x.fillStyle = col; x.strokeStyle = "#111"; x.lineWidth = 2; x.beginPath(); x.arc(PX(X), PZ(Z), r, 0, 7); x.stroke(); x.fill(); }; if (this.plan) this.plan.draw(x, (X, Z) => [PX(X), PZ(Z)], 4); this.others_(dot); if (!this.blind) { for (const [kind, X, Z, open] of c.ways.signs()) sign(x, kind, PX(X), PZ(Z), 10, open); for (const s of c.job.marks()) dot(s.x, s.z, 7, "#ffb02e"); for (const t of c.quill.shown) quillMark(x, PX(t.x), PZ(t.z), 10); } for (const q of c.cops) if (!q.out && !q.wreck) dot(q.veh.p[0], q.veh.p[2], 5, "#ff4d3d"); }

  // ---------------------------------------------------------------- sirens: the two nearest cars that are after you, rising and falling, farther ones faint; and the rotor
  _sound(dt) {
    const g = this.g, s = g.sound, A = s.ctx; if (!A || !s.master || s.on === false) return; if (!this.siren || this.sc !== A) { this._hush(); this.sc = A; this.siren = [0, 1].map(k => { const o = A.createOscillator(), b = A.createOscillator(), f = A.createBiquadFilter(), v = A.createGain(); o.type = "sawtooth"; b.type = "triangle"; f.type = "bandpass"; f.Q.value = 0.9; f.frequency.value = 1100; v.gain.value = 0; o.connect(f); b.connect(f); f.connect(v); v.connect(s.master); o.start(); b.start(); return { o, b, f, v, t: k * 1.7 }; }); { const n = A.createBufferSource(), B = A.createBuffer(1, A.sampleRate, A.sampleRate), d = B.getChannelData(0); for (let i = 0; i < d.length; i++) { const u = (i / A.sampleRate * 11) % 1; d[i] = (Math.random() * 2 - 1) * Math.exp(-u * 7); } n.buffer = B; n.loop = true; const f = A.createBiquadFilter(), v = A.createGain(); f.type = "lowpass"; f.frequency.value = 420; v.gain.value = 0; n.connect(f); f.connect(v); v.connect(s.master); n.start(); this.rotor = { n, v }; } }
    const c = this.chase, cam = g.camera.position, near = c.on ? c.cops.filter(q => !q.out && !q.wreck).map(q => [Math.hypot(q.veh.p[0] - cam.x, q.veh.p[2] - cam.z), q]).sort((p, q) => p[0] - q[0]) : [], t = A.currentTime, quiet = g.paused || g.done;
    this.siren.forEach((v, k) => { const e = near[k]; v.t += dt; const close = e && e[0] < 40, u = close ? (v.t * 3.1) % 1 : (v.t * 0.21) % 1, h = close ? 620 + 720 * u : 560 + 760 * (0.5 - 0.5 * Math.cos(u * 6.2832)); v.o.frequency.setTargetAtTime(h, t, 0.02); v.b.frequency.setTargetAtTime(h * 1.005, t, 0.02); const loud = e && !quiet ? (k ? 0.05 : 0.085) / (1 + Math.pow(e[0] / 38, 1.6)) * (c.state === "search" ? 0.6 : 1) : 0; v.v.gain.setTargetAtTime(loud, t, 0.12); });
    const h = c.chop; this.rotor.v.gain.setTargetAtTime(h && !quiet ? 0.9 / (1 + Math.hypot(h.p[0] - cam.x, h.p[1] - cam.y, h.p[2] - cam.z) / 28) : 0, t, 0.15);
  }
  _hush() { if (this.siren) { for (const v of this.siren) { try { v.o.stop(); v.b.stop(); } catch (e) { /* its card is gone */ } v.v.disconnect(); } try { this.rotor.n.stop(); } catch (e) { /* the same */ } this.rotor.v.disconnect(); } this.siren = this.rotor = null; }
  result() { return this.chase.result(); }
  _unstage() { if (this.plan) this.plan.dispose(); this.plan = null; if (this.film) this.film.dispose(); this.film = null; if (this.phone) this.phone.dispose(); this.phone = null; if (this.calls) this.calls.remove(); this.calls = null; if (this.visit) this.visit.dispose(); this.visit = null; for (const M of [this.models, this.parked, this.strips]) { for (const m of M.values()) m.dispose(); M.clear(); } for (const G of this.drawn || []) this.g.scene.remove(G); for (const e of (this.piles || new Map()).values()) this.g.scene.remove(e.G); for (const m of (this.spots || new Map()).values()) this.g.scene.remove(m); if (this.truck) this.truck.dispose(); if (this.bus) this.bus.dispose(); if (this.hand) this.hand.dispose(); this.hand = this.toss = null; this.handOn = 0; this.truck = this.bus = this.tram = this.tarp = this.tarpLight = this.fly = this.flags = null; if (this.g.city && this.g.city.hold != null) this.g.city.hold = null; if (this.chase) this.chase.dispose(); this.chase = null; }
  dispose() { this._hush(); this._unstage(); if (this.bird) this.bird.dispose(); if (this.props) this.props.dispose(); if (this.kit) this.kit.dispose(); for (const t of this.things || []) t.dispose(); this.things = []; }
}
