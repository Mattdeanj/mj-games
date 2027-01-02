// The driver's side of the animals (js/beasts.js is what they can do): the keys, who a move lands on, the dust, the sound, and the camera's shake.
//  - The left stick walks it any way it is pushed, the right one (or a drag) looks round, and the head follows the look. A rig near the middle of the view is its prey.
//  - One key for each move, four at most: F, R, B and G; on a controller the right and left triggers, then the right and left bumpers (js/pad-map.js).
// It sees to everybody's animals, whoever drives them: the computer's in a derby, and friends' (which are moved by their own games).
import { Crosshair } from "./crosshair.js";
import { BEASTS } from "./beast-data.js";
import { blow, struck } from "./beasts.js";
import { call, snap, whoosh, clop, chime, hiss, Breath, MURMUR } from "./beast-sound.js";
import { Drake } from "./dragon-fire.js";
import { buildBeast } from "./beast-model.js";
import { gunLabel } from "./pad-map.js";
import { Sites } from "./sling-sites.js";
import { SURFACES, MUD, ROCK, ASPHALT, ICE } from "./surfaces.js";

const R = Math.random, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const HUGE_SEES = 55, SEES = 24, WIDE = 0.5;      // how far off a rig is prey, m, and how far off the middle of the view, rad

export class Hunt {
  constructor(game) {
    this.g = game; this.sight = null; this.t = 0; this.said = {}; this.hurt = new Map(); const T = this.T; if (!T) return; const B = BEASTS[game.rig.id]; this.breath = new Breath(game.sound, B.size || 1, !B.rider);
    this.sight = new Crosshair(game, T.moves.map((M, i) => ({ id: M.id, name: M.name, code: M.code, title: M.title, press: () => this.press(M.id), state: () => { const w = Math.max(0, T.cool[i]), on = T.act === M; return { text: on ? "now" : w > 0.05 ? w < 9.95 ? w.toFixed(w < 3 ? 1 : 0) + " s" : Math.ceil(w) + " s" : "ready", wait: w > 0.05 || on, fill: 1 - w / M.wait }; } })), { work: true }); this.sight.row.classList.add("beast"); game.guns();
  }
  get T() { const T = this.g.veh.tool; return T && T.kind === "beast" ? T : null; }
  go(id) { const T = this.T; return !!T && !this.g.paused && T.go(id); }
  press(id) { const T = this.T; return !!T && !this.g.paused && T.press(id); }
  _others(v) { const g = this.g; return (g.cannon ? g.cannon.targets(v) : g.guns().targets(v)).filter(o => !g.pal || v !== g.veh || !g.pal(o)); }
  _all() { return this.g._rigs().filter(v => v.tool && v.tool.kind === "beast"); }
  _ours(o) { const g = this.g; return !g.net || o === g.veh || !!g.derby && !(g.derby.cars || []).some(c => c.veh === o && c.far); }
  _say(k, text) { if (this.t - (this.said[k] || -99) < 8) return; this.said[k] = this.t; this.g.hud.say(text, 2.5); }
  _car(v) { for (const D of [this.g.derby, this.g.brawl && this.g.brawl.on && this.g.brawl, this.g.harm]) if (D && D.cars) { const c = D.cars.find(c => c.veh === v && c.dmg); if (c) return c; } return null; }
  // Before the physics, once a frame: what the head turns to.
  before(dt) {
    for (const v of this._all()) if (v.tool.far) { if (!v.tool.near) { v.tool.near = () => this._others(v); v.tool.sees = (a, b) => this._clear(a, b); } v.tool.step(dt); }      // (a friend's: no physics here moves it on)
    this.t += dt; const g = this.g, T = this.T, S = this.sight; this._city(); if (!T || !S) return; S.update(); if (S.list[0].down && !g.kid && !T.act && T.cool[0] <= 0 && !T.wish) this.go(T.moves[0].id);      // (its first key, held: again and again)
    const v = g.veh, W = g.way, run = !g.kid && W && W.nose && W.m > 0.1 ? W.to : null, view = g.kid ? v.heading() : g.sightLine(); let best = null, top = 1e9;
    for (const o of this._others(v)) { const dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], L = Math.hypot(dx, dz); if (L > (v.rig.huge ? HUGE_SEES : SEES) || Math.abs(o.p[1] - v.p[1]) > (v.rig.huge ? 14 : 7)) continue; const b = Math.atan2(dx, -dz), a = Math.min(Math.abs(wrap(b - view)), run === null ? 9 : Math.abs(wrap(b - run)) + 0.15, L < 8 && !g.kid ? Math.abs(wrap(b - v.heading())) + 0.1 : 9) - 1.1 / Math.max(1.5, L), k = a + L * 0.02; if (a < (g.kid ? WIDE * 2 : WIDE) && k < top) { top = k; best = o; } }
    // (with nobody about, its head goes ahead of it into a turn; standing, it looks where its driver does)
    this.prey = best; const far = 18, to = run === null ? view : run; T.aim = best ? [best.p[0], best.p[1], best.p[2], best] : g.kid ? null : [v.p[0] + Math.sin(to) * far, v.p[1] + 0.8 - (run === null ? (g.camPitch || 0) * 9 : 0), v.p[2] - Math.cos(to) * far, null];
  }
  // In a city the giant ape climbs the buildings (js/facade.js): this driver's own, and friends' as they are seen here.
  _city() { const g = this.g, c = g.city; if (!c || !c.grid || !c.data) return; for (const v of this._all()) { const L = v.tracks; if (L.climbs && !L.climb && (v === g.veh || v.tool.far)) L.climbs(this.sites || (this.sites = new Sites(g.world, c)), c); if (L.climb) L.climb.off = v === g.veh && !!g.kid && !(g.kid.climb && g.kid.climb.state); } }      // (under Kid controls only when its Climb button was pressed: js/kid-climb.js)
  // Every step of the physics, after the rigs have moved.
  step() {
    const g = this.g; for (const v of this._all()) { const T = v.tool; if (!T.near) { T.near = () => this._others(v); T.sees = (a, b) => this._clear(a, b); } if (v !== g.veh && T.events.length > 40) T.events.length = 0; while (T.events.length) this._happened(v, T.events.shift()); }
  }
  // Is there nothing solid between two points? (a city's walls, and what stands in an arena)
  _clear(a, b) { const g = this.g, Y = g.derby && g.derby.yard; return !(g.city && g.city.sight(a[0], a[2], b[0], b[2], Math.max(a[1], b[1])) < 1) && !(Y && Y.blocked(a, b)); }
  _happened(v, E) {
    const g = this.g, T = v.tool, me = v === g.veh, s = g.sound, o = E.veh, id = v.rig.id, d = Math.hypot(v.p[0] - g.veh.p[0], v.p[2] - g.veh.p[2]), near = 1 / (1 + d / 20), shake = (k, all) => { if (me || o === g.veh || all) { const q = k * (me || o === g.veh ? 1 : near); g.feel.tap(Math.min(1, q), true); if (g.input.pads) g.input.pads.pulse(Math.min(1, q), 200); if (!CALM) this.jolt = Math.max(this.jolt || 0, q); } };
    if (!v.wild) { if (o && !T.far) { const B = blow(v, E); const H = g.heist ? g.heist.sling : g; if (B && H.strike) H.strike(B); if (B && me && g.hunted) g.hunted.strike(B); } if (o && this._ours(o)) struck(v, E); if (T.far && o === g.veh && g.hunted) g.hunted.bitten(E); }      // (a wild one's own rules see to that: js/hunted-core.js)
    if (g.ruin && !T.far) this._wreck(v, E);
    switch (E.e) {
      case "beat": s.thump(1.6 * near); break;      // (on its own chest)
      case "swing-go": whoosh(s, 1, d); case "toss-go": case "pound-go": case "leap-go": if (v.rig.huge || BEASTS[id].rider) call(s, id, E.e === "pound-go" ? "roar" : "grunt", v.rig.huge ? 0.9 : 0.6, d); break;
      case "scald-go": call(s, id, "grunt", 1, d); hiss(s, E.T || 2.6, d); shake(0.3); break;
      case "maul": s.thump(10 * near); s.knock && s.knock(near); shake(1); this._bits(E.p, 18, 5); if (me && g.sight) g.sight.hit(2, o); break;
      case "scald": if (me && g.sight) g.sight.hit(1, o); if (o === g.veh) { this._say("scald", "Scalding! Get out of its breath!"); shake(0.25); } break;
      case "bite-go": case "pounce-go": case "lunge-go": call(s, id, "grunt", 0.55, d); break;
      case "bite": snap(s, 1, d); s.thump(4 * near); shake(0.7); this._bits(E.p, 10, 3.2); if (me && g.sight) g.sight.hit(2, o); if (o === g.veh) this._say("bit", "Something has its teeth in you!"); break;
      case "snap": snap(s, 0.7, d); break;
      case "tail-go": whoosh(s, 1, d); break;
      case "tail": s.thump(7 * near); s.knock && s.knock(near); shake(0.9); this._bits(E.p, 8, 3); if (me && g.sight) g.sight.hit(1, o); break;
      case "rake-go": whoosh(s, 1, d); call(s, id, "grunt", 0.9, d); break;
      case "rake": s.thump(10 * near); s.knock && s.knock(near); whoosh(s, 1, d); shake(1); this._bits(E.p, 20, 6); if (me && g.sight) g.sight.hit(2, o); if (o === g.veh) this._say("raked", "Thrown by its claws!"); break;
      case "fire-go": call(s, id, "grunt", 1.1, d, 0.8); if (this.drake) this.drake.go(v, d); shake(0.3); break;
      case "blaze": if (me && g.sight) g.sight.hit(1, o); if (this.drake) this.drake.light(o); if (o === g.veh) { this._say("blaze", "Fire! Get out of it!"); shake(0.25); } break;
      case "push": if (o === g.veh) { shake(0.9); this._say("pushed", "The roar throws you back!"); } break;
      case "boom": s.thump(9 * near); s.step(1.4 * near); shake(E.big ? 1.3 : 0.8, true); this._ring(E.p, E.surf); if (E.big) { this._ring(E.p, E.surf, 2.2); this._bits(E.p, 22, 7); } break;
      case "stomp": if (me && g.sight) g.sight.hit(E.power > 0.9 ? 2 : 1, o); if (o === g.veh) shake(1); break;
      case "sprint-go": case "charge-go": call(s, id, "roar", 0.75, d); break;
      case "toss": case "butt": s.thump(8 * near); s.knock && s.knock(near); shake(1); this._bits(E.p, 12, 3.8); if (me && g.sight) g.sight.hit(2, o); break;
      case "clamp": snap(s, 1, d); shake(0.6); if (o === g.veh) this._say("clamped", "It has clamped on. Drive away from it!"); break;
      case "roll": s.thump(6 * near); s.knock && s.knock(near); shake(0.8); this._bits(E.p, 12, 3.4); if (me && g.sight) g.sight.hit(1, o); break;
      // the riders (js/rider-data.js)
      case "throw": whoosh(s, 1, d); break;
      case "rope": snap(s, 0.6, d); s.thump(3 * near); shake(0.6); call(s, id, "grunt", 0.7, d); if (me && g.sight) g.sight.hit(1, o); if (o === g.veh) this._say("roped", "You are roped! Pull away from it."); break;
      case "haul": s.thump(2.5 * near); shake(0.35); break;
      case "cast": chime(s, 1, true, d); this._sparkle(E.p, 10, 1.2); break;
      case "star": chime(s, 1, false, d); s.thump(4 * near); shake(0.7); this._sparkle(E.p, 26, 3.4); this._bits(E.p, 5, 2.4); if (me && g.sight) g.sight.hit(1, o); if (o === g.veh) this._say("starred", "Hit by a burst of stars!"); break;
      case "fizz": this._sparkle(E.p, 8, 1.6); break;
      case "kick-go": if (BEASTS[id].rider) call(s, id, "grunt", 0.6, d); break;
      case "kick": s.thump(7 * near); s.knock && s.knock(near); shake(0.9); this._bits(E.p, 9, 3.2); if (me && g.sight) g.sight.hit(2, o); if (o === g.veh) this._say("kicked", "Kicked! Stay away from its back feet."); break;
      case "swish": whoosh(s, 0.8, d); break;
      case "off": whoosh(s, 0.8, d); if (me) g.feel.tap(0.4, true); break;
      case "claw": snap(s, 1, d); s.thump(4 * near); shake(0.8); this._bits(E.p, 14, 3.4); if (me && g.sight) g.sight.hit(2, o); if (o === g.veh) this._say("clawed", "It is on you!"); break;
      case "roar": call(s, id, "roar", v.rig.huge ? 1.5 : 1.15, d); shake(T.B.wings ? 0.9 : 0.5, true); if (T.B.wings) { this._ring([v.p[0], v.p[1] - v.cgH - (v.tracks.clear || 0), v.p[2]], v.wheels[0].surf, 2.6); s.thump(8 * near); } break;
      case "flinch": { const c = this._car(o); if (c && c.drv && !c.far) c.drv.dazed = Math.max(c.drv.dazed || 0, 0.9 + 0.9 * E.power); if (o === g.veh) shake(0.6); break; }
    }
  }
  // What its blows do to trees, walls and parked cars, whoever else they met (js/ruin.js): by its weight, so a giant's fist is more than a tank's shell and a raptor's teeth are not.
  _wreck(v, E) {
    const g = this.g, P = E.p, k = (v.rig.huge ? 28 : 17) * Math.sqrt(v.mass / 1000) * (E.power > 1 ? E.power : 1), m = v.m, l = Math.hypot(m[6], m[8]) || 1, on = [-m[6] / l, 0, -m[8] / l], r = v.rig.huge ? 4.5 : 1.8; if (!P || v.wild) return;
    switch (E.e) {
      case "bite": case "snap": case "maul": case "rake": case "toss": case "claw": case "clamp": case "butt": case "roll": case "kick": case "swish": g.ruin.blow(P, k, r, E.e === "kick" || E.e === "swish" ? [-on[0], 0, -on[2]] : on, v); break;
      case "boom": g.ruin.blow([P[0], P[1] + 1, P[2]], k * (E.big ? 1.1 : 0.7), E.big ? E.big * 0.7 : v.rig.huge ? 7 : 3, null, v); break;
      case "star": case "fizz": g.ruin.blast(P, 0.2, on, v); break;
    }
  }
  // Every frame, for the giants: what they walk on, what the breath plays over and what the tail comes round into.
  _trample(v, dt) {
    const g = this.g, T = v.tool, m = v.m, l = Math.hypot(m[6], m[8]) || 1, on = [-m[6] / l, 0, -m[8] / l], M = T.act, k = (v.rig.huge ? 28 : 17) * Math.sqrt(v.mass / 1000); if (!g.ruin || T.far || v.wild) return;
    if ((v.tramp = (v.tramp || 0) - dt) <= 0 && v.speed > 0.8 && !(v.tracks.fly && v.tracks.clear > 6)) { v.tramp = 0.12; const way = [v.v[0], 0, v.v[2]]; for (const z of [0, -v.L * 0.25]) g.ruin.tread([v.p[0] + m[6] * z, v.p[1] - v.cgH, v.p[2] + m[8] * z], v.rig.w * 0.5, way); }
    if (v.tracks.wings) this._sear(v, dt); if (!M) { v.swept = null; return; } const u = T.t / M.T;
    if (M.id === "tail" && v.swept !== T.n && u > (M.hit[0] + M.hit[1]) / 2) { v.swept = T.n; const B = T.B.tailAt; for (const a of [-1, 0, 1]) { const q = T.spot(Math.sin(a) * B.r * 0.75, B.z + Math.cos(a) * B.r * 0.75); g.ruin.blow(q, k * 0.55, B.r * 0.36, [m[0] * T.side, 0, m[2] * T.side], v); } }
    if (M.id === "scald" && u > M.hit[0] && u < M.hit[1] && (v.boil = (v.boil || 0) - dt) <= 0) { v.boil = 0.2; const S = T.B.jet || T.B.mouth, yw = T.yaw, a = T.spot(-Math.sin(yw) * S.out, S.neck - Math.cos(yw) * S.out, (S.y || T.B.nose[1]) - v.cgH), b = T.spot(-Math.sin(yw) * (S.out + 20), S.neck - Math.cos(yw) * (S.out + 20), 0.8 - v.cgH), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [0, 1, 2].map(i => (b[i] - a[i]) / L), h = g.guns().trace(v, a, d, M.r); if (h && !h.water) g.ruin.blow(h.p, k * 0.16, 3, d, v); }
  }
  // The dragon's fire over trees, walls and parked cars, along the way it really goes
  _sear(v, dt) { const T = v.tool, M = T.act; if (!M || M.id !== "fire" || !T.jetD || !T.off || (v.boil = (v.boil || 0) - dt) > 0) return; v.boil = 0.2; const g = this.g, h = g.guns().trace(v, T.jetP, T.jetD, M.r + 4); if (h && !h.water) g.ruin.blow(h.p, 28 * Math.sqrt(v.mass / 1000) * 0.16, 3, T.jetD, v); }
  // Splinters and chips off whoever was hit
  _bits(p, n, up) { const g = this.g, k = g.settings.quality === "low" ? 0.5 : 1; if (!p || !g.parts) return; for (let i = 0; i < n * k; i++) { const c = R() < 0.5 ? 0.22 : 0.62; g.parts.emit(p[0] + (R() - 0.5), p[1] + 0.3 + R() * 0.5, p[2] + (R() - 0.5), (R() - 0.5) * up * 1.4, (0.3 + R() * 0.7) * up, (R() - 0.5) * up * 1.4, c, c, c * 1.04, 0.95, 0.04 + R() * 0.07, 0.6 + R() * 0.4, 9.8, 0.1); } }
  // Gold dust that hangs a moment and winks out
  _sparkle(p, n, up, v = null) { const g = this.g, k = g.settings.quality === "low" ? 0.5 : 1; if (!p || !g.parts) return; for (let i = 0; i < n * k; i++) { const w = R(), x = v ? v[0] * 0.3 : 0, z = v ? v[2] * 0.3 : 0; g.parts.emit(p[0] + (R() - 0.5) * 0.7, p[1] + (R() - 0.3) * 0.7, p[2] + (R() - 0.5) * 0.7, x + (R() - 0.5) * up * 1.5, (0.1 + R() * 0.7) * up, z + (R() - 0.5) * up * 1.5, 1, w < 0.3 ? 0.62 : 0.86, w < 0.3 ? 0.78 : w < 0.6 ? 0.42 : 0.9, 0.95, 0.035 + R() * 0.05, 0.5 + R() * 0.7, 1.4, 0); } }
  // A horse's feet knock; and behind the princess at a gallop the gold dust flies.
  _hooves(v, dt) { const g = this.g, T = v.tool, L = v.tracks, d = Math.hypot(v.p[0] - g.veh.p[0], v.p[2] - g.veh.p[2]); if (d > 60) return; const on = this.down || (this.down = new Map()), was = on.get(v) || []; const now = L.feet.map(f => f.on); now.forEach((q, i) => { if (q && was[i] === false) { const s = L.feet[i].surf; clop(g.sound, Math.min(1, 0.35 + v.speed / 16), s === ASPHALT || s === ROCK || s === ICE, d); } }); on.set(v, now); if (v.rig.id === "princess" && T.rush > 0 && (this.gold = (this.gold || 0) - dt) < 0) { this.gold = 0.03; const m = v.m; this._sparkle([v.p[0] + m[6] * 1.1, v.p[1] - 0.3 + R() * 0.9, v.p[2] + m[8] * 1.1], 2, 0.7, v.v); } }
  // A ring of dust that runs out from where the foot came down
  _ring(p, surf, big = 1) { const g = this.g, c = g.view.pal.cls[surf] || [0.4, 0.35, 0.3], q = i => Math.pow(c[i], 0.45), n = g.settings.quality === "low" ? 14 : 34, mud = surf === MUD, dust = (SURFACES[surf] || {}).dust || 0; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R() * 0.2, s = (5 + R() * 3.5) * big; if (i % 2 || mud) g.parts.emit(p[0] + Math.cos(a) * 0.5, p[1] + 0.1, p[2] + Math.sin(a) * 0.5, Math.cos(a) * s * 0.5, 2 + R() * 2.6, Math.sin(a) * s * 0.5, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0.95, 0.05 + R() * 0.1, 0.9, 9.8, 0); else g.parts.emit(p[0] + Math.cos(a) * 0.6, p[1] + 0.12, p[2] + Math.sin(a) * 0.6, Math.cos(a) * s, 0.5 + R() * 0.6, Math.sin(a) * s, q(0), q(1), q(2), 0.14 + 0.2 * Math.min(1, dust), 0.6 + R() * 0.5, 1 + R() * 0.7, -0.1, 2.2); } }
  // After the physics, once a frame: how hurt each one is, its breath, and the shake dying away.
  // In the water: foam where it breaks the surface, and bubbles over one that is under it.
  _wake(dt) {
    const g = this.g, v = g.veh, L = v.tracks; if (!g.parts || !L || !(L.deep > v.rig.clr) || (this.foam = (this.foam || 0) - dt) > 0) return; const m = v.m, top = v.p[1] - v.cgH + L.deep, s = Math.hypot(v.v[0], v.v[2]), under = L.deep > v.rig.roof + 0.1, n = R(), half = v.rig.wb / 2 + v.rig.fo * 0.8; this.foam = under ? 0.13 : 0.3 / (1 + s * 1.6);
    if (under) { const a = (R() - 0.5) * 0.7; g.parts.emit(v.p[0] - m[6] * half + a, top + 0.02, v.p[2] - m[8] * half + a * n, a * 0.3, 0.12, a * 0.3, 0.78, 0.74, 0.66, 0.6, 0.06 + n * 0.1, 0.7 + n * 0.5, 0, 1); return; } if (s < 0.5) return;
    for (const q of [-1, 1]) { const z = half * (R() * 1.5 - 1), x = q * v.rig.w * 0.42; g.parts.emit(v.p[0] + m[0] * x + m[6] * z, top + 0.04, v.p[2] + m[2] * x + m[8] * z, m[0] * q * 0.5 + v.v[0] * 0.15, 0.25 * s * 0.3, m[2] * q * 0.5 + v.v[2] * 0.15, 0.84, 0.81, 0.74, 0.34, 0.07 + n * 0.11, 0.6 + R() * 0.5, 0.8, 1); }
  }
  // The giants: every footfall is felt by whoever is near, and the sea monster's breath is drawn from its mouth to where it ends.
  _giant(v, dt) {
    const g = this.g, T = v.tool, L = v.tracks, d = Math.hypot(v.p[0] - g.veh.p[0], v.p[2] - g.veh.p[2]), near = 1 / (1 + d / 20); if (!v.beat) v.beat = L.feet.map(() => true);
    L.feet.forEach((f, i) => { if (f.on && !v.beat[i] && v.speed > 1) { g.sound.thump(2.4 * near); if (!CALM) this.jolt = Math.max(this.jolt || 0, (v === g.veh ? 0.34 : 0.75) * near); if (d < 40 && f.wet < 0.1) this._ring([f.x, f.y, f.z], f.surf, 0.45); } v.beat[i] = f.on; });
    const M = T.act; if (!M || M.id !== "scald" || !g.parts) return; const u = T.t / M.T; if (u < M.hit[0] || u > M.hit[1]) return;
    const S = T.B.jet || T.B.mouth, yw = T.yaw, m = v.m, x = -Math.sin(yw) * S.out, z = S.neck - Math.cos(yw) * S.out, a = T.spot(x, z, (S.y || T.B.nose[1]) - v.cgH), b = T.spot(x - Math.sin(yw) * 20, z - Math.cos(yw) * 20, 0.8 - v.cgH), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, w = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
    let n = (g.settings.quality === "low" ? 130 : 300) * dt + (v.spray || 0); v.spray = n % 1; for (n = Math.floor(n); n > 0; n--) { const q = R(), core = q < 0.45, s = 34 + R() * 8, e = core ? 1.2 : 4.2, k = R() * dt * s; g.parts.emit(a[0] + w[0] * k, a[1] + w[1] * k, a[2] + w[2] * k, w[0] * s + (R() - 0.5) * e + v.v[0], w[1] * s + (R() - 0.5) * e + (core ? 0 : 1.2), w[2] * s + (R() - 0.5) * e + v.v[2], 1, core ? 0.8 : 0.93, core ? 0.5 : 0.88, core ? 0.75 : 0.34, core ? 0.7 + R() * 0.5 : 1.3 + R() * 1.1, 0.75 + R() * 0.35, core ? 1 : -1.5, core ? 1.4 : 4.5); }
  }
  after(dt) {
    const g0 = this.g; if (this.drake) this.drake.after(dt); this._wake(dt); for (const v of this._all()) if (dt && (v.rig.huge || v.tool.B.tailAt)) { if (v.tracks.wings) { if (!this.drake) this.drake = new Drake(g0); this.drake.frame(v, dt); } if (v.rig.huge) this._giant(v, dt); this._trample(v, dt); }
    const g = this.g; for (const v of this._all()) { if (v.tool.B.rider) this._hooves(v, dt); const T = v.tool, c = this._car(v), h = c ? c.dmg.health / 100 : 1, was = this.hurt.get(v); T.hurt = 1 - h; const out = !!(c && c.dmg.dead); if (out !== T.out) { T.out = out; for (let i = 0; i < v.tracks.thrown.length; i++) v.tracks.thrown[i] = out; }
      if (was !== undefined && was - h > 0.07 || out && was > 0) { const d = Math.hypot(v.p[0] - g.veh.p[0], v.p[2] - g.veh.p[2]); if (this.t - (this.cry || -9) > 1.2) { this.cry = this.t; call(g.sound, v.rig.id, "pain", 0.8, d); } this.hurt.set(v, out ? 0 : h); } else if (was === undefined || h > was || was - h > 0.07) this.hurt.set(v, h); }
    if (this.breath) { const v = g.veh, sp = Math.hypot(v.v[0], v.v[2]); this.work = (this.work || 0) + (Math.min(1, sp / v.rig.vmax) - (this.work || 0)) * Math.min(1, dt * 0.35); if (g.paused || this.T && this.T.out) this.breath.hush(); else this.breath.step(dt, this.work);
      const M = MURMUR[v.rig.id]; if (M && dt && !g.paused && !(this.T && (this.T.out || this.T.act)) && (this.mutter = (this.mutter ?? 5) - dt) < 0) { this.mutter = 9 + R() * 11; call(g.sound, v.rig.id, "grunt", M[1], 0, M[0]); } }
    this.jolt = Math.max(0, (this.jolt || 0) - dt * 3.2);
  }
  // The keys and the mark on its prey; after the camera has moved.
  draw() {
    buildBeast.eye = this.g.camera && this.g.camera.position; const g = this.g, T = this.T; if (this.jolt > 0.02 && g.camera) { const k = this.jolt * this.jolt * 0.14; g.camera.position.x += (R() - 0.5) * k; g.camera.position.y += (R() - 0.5) * k; } if (!this.sight || !T) return; const on = !g.done; g.sight = this.sight; const p = this.prey; this.sight.draw(on && !g.kid && p ? [p.p[0], p.p[1] - p.cgH + p.rig.roof * 0.6, p.p[2], p] : null, null, { on });
  }
  // The one big button of Kid controls: whatever there is to do about whoever is there
  act() { const T = this.T; if (!T) return; if (T.B.rider) { const A = T.near ? T._ahead(T.moves[0].reach) : null, B = T.near ? T._others().some(o => { const q = T._on(o, 0, 1.45); return q.gap < 1.2 && q.z > 0.3; }) : false; if (!A && B && this.go("kick")) return; for (const id of [T.moves[0].id, "leap", "sprint"]) if (this.go(id)) return; return; }
    const P = T._prey(6); if (P && P.z < 0 && this.go(T.moves[0].id)) return; if (P && T.moves[1] && this.go(T.moves[1].id)) return; for (const M of [...T.moves].reverse()) if (this.go(M.id)) return; }
  tip(P, keys) { const fly = this.g.veh.tracks.wings && !this.g.kid ? P ? " Hold " + P.label("handbrake") + " to fly up, " + P.label("special") + " to come down and land." : keys ? " Hold Space or E to fly up, Z to come down and land." : " Hold Up to take off and climb, Down to land." : "", up = fly + (this.g.city && !this.g.kid && this.g.veh.tracks.climbs ? " Push at a building to climb it." : ""), W = BEASTS[this.g.rig.id].words, M = this.T.moves, L = P && M.map((m, i) => gunLabel(this.g, P, i)); return P ? "Left stick walks any way you push it, right stick looks." + up + " " + M.map((m, i) => L[i] + " " + m.name.toLowerCase()).join(", ") + "." : keys ? "W A S D walks, any direction; the arrow keys or a drag look round." + up + " " + M.map(m => m.code.slice(3) + " " + m.name.toLowerCase()).join(", ") + "." : "Left stick walks any way you push it. The right one looks round, or drag the screen." + up + " " + W.tip; }
  dispose() { if (this.drake) this.drake.dispose(); this.drake = null; if (this.breath) this.breath.dispose(); if (this.sight) this.sight.dispose(); this.sight = null; }
}
