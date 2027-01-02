// What a rig can do, as big simple buttons for Kid controls (the owner, 2027-01-01: "for the toddler controls, if something has cool capabilities ...
// it should be buttons for those. Like the ATST should have all its weapons available"). kid-ui.js draws them and gives each one a controller button.
//  - Every rig whose weapons or moves are in a Crosshair (js/crosshair.js: the tank, the walker, the helicopter, the animals, the Coppersmith, the excavator, the
//    Tumbler, the DB5) gets one button for each, in the same order, with no line written here for it: a new rig of that kind has them by itself. An icon for its id goes in ICONS.
//  - The gadgets' other keys, the thrusters, nitrous, and changing form are added below.
//  - Nothing has to be aimed: `aim` picks who is meant, and the guns, the turret and the arm turn to them.
// A move: { id, name, icon, down(), up(), state() -> { name, wait, fill } }.
const S = (d, w = "") => '<svg viewBox="0 0 48 48" aria-hidden="true">' + (d ? '<path d="' + d + '"/>' : "") + (w ? '<path class="w" d="' + w + '"/>' : "") + "</svg>";
import { hidden } from "./slicks.js";
import { ARM_ICONS, DOES_ICONS } from "./coppersmith-wheel.js";
import { KidClimb } from "./kid-climb.js";
const TEETH = S("M6 14h36l-4 8-4-5-4 6-4-6-4 6-4-6-4 5zM9 36h30l-3-8-4 5-4-6-4 6-4-6-4 6-4-5z"), SHOTS = S("M30 9h12v6H30zM20 21h12v6H20zM30 33h12v6H30z", "M6 12h14M4 24h9M6 36h14"), ROAR = S("M6 16l16-7v30L6 32z", "M29 17c3 4 3 10 0 14M35 12c6 7 6 17 0 24"), BOMB = S("M20 17a13 13 0 1 0 .1 0zM17 11h9v6h-9z", "M26 11c3-6 8-6 11-2M39 5l2-2M41 10h3"), TAIL = S("", "M6 38c14 2 30-2 28-15-1-9-12-9-12-2 0 5 7 6 12 1l7-10M37 8l5 3-2 6"), CLAW = S("M10 6c6 8 6 24 1 36 9-9 11-26-1-36zM22 6c6 8 6 24 1 36 9-9 11-26-1-36zM34 6c6 8 6 24 1 36 9-9 11-26-1-36z"), BUCKET = S("M8 12h32l-3 17c-1 7-6 11-13 11S12 36 11 29z", "M12 12l3-7M24 12V5M36 12l-3-7"), RUN = S("M28 6l14 18-14 18V31H18V17h10z", "M5 17h7M3 24h9M5 31h7"), HAND = S("M14 24V11a3 3 0 0 1 6 0v9h1V7a3 3 0 0 1 6 0v13h1V9a3 3 0 0 1 6 0v13h1v-7a3 3 0 0 1 5 0v15c0 8-6 13-13 13-7 0-10-4-13-9L8 26c-2-4 2-6 4-4z"), FIST = S("M9 17c0-4 5-5 7-2 1-4 7-4 8 0 1-4 7-4 8 0 2-3 8-2 8 3v10c0 8-6 13-15 13S9 36 9 28z", "M17 16v8M25 16v8M32 17v7"), SPIN = S("M33 4l9 9-12 3z", "M36 12A16 16 0 1 0 40 27"), UP = S("M24 5l16 17H30v20H18V22H8z");
export const ICONS = { ...ARM_ICONS, ...DOES_ICONS,
  horn: S("M6 19h9l17-9v28l-17-9H6z", "M37 17c3 4 3 10 0 14M41 12c6 7 6 17 0 24"), other: S("M24 4l6 13 14 2-10 10 3 14-13-7-13 7 3-14L4 19l14-2z"),
  shell: S("M24 3l5 12 12-5-5 12 9 6-12 3 2 13-11-8-11 8 2-13-12-3 9-6-5-12 12 5z"), heavy: S("M4 20h22l-4-6 22 10-22 10 4-6H4z"), coax: SHOTS, guns: SHOTS, minis: SHOTS, cannons: SHOTS, chin: SHOTS, lasers: S("", "M5 14h16M27 14h16M5 24h10M21 24h22M5 34h20M31 34h12"),
  rocket: S("M42 5c-13 0-21 6-26 16l11 11C37 27 43 18 42 5zM14 24l-9 3 6 4zM24 34l-3 9-4-6zM9 34l5 5-8 3z"), grenade: BOMB, mine: BOMB, burst: BOMB,
  punch: FIST, fist: FIST, grab: HAND, bite: TEETH, lunge: TEETH, tail: TAIL, roar: ROAR, stomp: S("M14 4h15v19c9 1 13 5 13 11H14z", "M5 42h38M8 34l-4-3M44 27l2-4"), pounce: CLAW, wrist: S("", "M5 14h16M27 14h16M5 24h10M21 24h22M5 34h20M31 34h12"), lasso: S("", "M24 5c10 0 18 4 18 10s-8 10-18 10S6 21 6 15 14 5 24 5zM24 25c-9 3-2 8-9 11-5 2-9 3-9 7"), star: S("M24 3l6 14 15 1-11.5 10 3.5 15L24 35l-13 8 3.5-15L3 18l15-1z"), kick: S("M6 8c8 0 12 4 15 11l6 9 9 4v8H24L13 27C9 22 6 15 6 8z", "M40 20l4-3M42 28h4M38 13l2-5"), leap: S("M33 5l10 10-13 4z", "M6 40c2-18 12-26 29-25M5 44h12"), sprint: RUN, charge: RUN, toss: UP, roll: SPIN,
  dig: BUCKET, blade: BUCKET, smash: S("M24 43L8 26h10V5h12v21h10z"), pound: S("M24 43L8 26h10V5h12v21h10z"), scald: S("M5 17l15 5v6L5 33z", "M26 25c5-6 7 5 12 0s4-5 6-4M26 16c5-5 7 3 13-3M26 34c5-5 7 4 13 1"), form: S("M31 3l11 9-11 9zM17 27v18L6 36z", "M31 12H14c-5 0-8 4-8 9M17 36h17c5 0 8-4 8-9"),
  seat: S("M15 20h7l3 12h11v5H19zM25 3l8 9h-5v6h-6v-6h-5z", "M18 42l-2 4M26 42v4M33 42l2 4"), oil: S("M24 4c8 11 13 17 13 25a13 13 0 0 1-26 0c0-8 5-14 13-25z"), smoke: S("M13 38a9 9 0 0 1-1-18 12 12 0 0 1 23-4 10 10 0 0 1 2 22z"), slash: S("M24 3l5 13 15-3-9 11 9 11-15-3-5 13-5-13-15 3 9-11-9-11 15 3z"),
  eject: S("M34 29a8 8 0 1 0 .1 0zM13 30a7 7 0 1 0 .1 0z", "M13 36l8-15h10l4 15M28 21l-2-7h-7M6 10h8M4 16h6"), back: S("M6 20h36l-5-9H14zM4 22h40v11H4zM8 33h8v6H8zM32 33h8v6h-8z"), grapple: S("M36 4l8 8-9 2z", "M4 44L36 12M26 8c0 8 6 14 14 14"),
  fly: '<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M7 26 24 7l17 19"/></svg>', jump: UP, flip: SPIN, trick: SPIN, time: S("", "M24 6a18 18 0 1 0 .1 0M24 13v11l8 6"), boost: S("M28 2L9 27h12l-3 19 21-27H26z"),
  climb: S("M30 4l11 12h-7v9h-8v-9h-7z", "M6 44V16h10v28M6 24h10M6 32h10M16 44V30h24v14M24 30v14M32 30v14"),
  web: S("", "M24 4v40M6 14l36 20M42 14L6 34M24 13l10 6v11l-10 6-10-6V19zM24 4L42 14v20L24 44 6 34V14z"), webball: S("M24 19a12 12 0 1 0 .1 0z", "M24 12V4M12 16L7 9M36 16l5-7M8 27l-6-2M40 27l6-2"), swing: S("M30 23a5 5 0 1 0 .1 0z", "M6 4l22 21M6 4h12M31 33c-8 1-14 5-16 11M32 34c4 1 6 4 6 8"),
};
const NAMES = { shell: "Boom", lasers: "Zaps", cannons: "Cannons", roll: "Roll", chin: "Guns" }, TRICKS = ["kick", "back", "spin"];
const HOLD = 0.8, TAP = 0.12;      // seconds a gun fires for at the least, however short the touch

// Every move of the rig that is being driven now. The same list, made again, after it has changed form (`formKey`).
export function movesOf(g) {
  if (g.rig.ranger) return rangerMoves(g);
  if (g.sling) return slingMoves(g);
  const L = [], v = g.veh, G = g.gadgets, K = g.sight, T = v.tool, beams = !!g.rig.beams;
  if (T && T.kind === "blade") L.push({ id: "blade", name: "Blade", down: () => g.digs.scoop() });      // (one button that goes up and down)
  else if (K) K.list.forEach((w, i) => {
    let off = 0; L.push({ id: w.id, icon: g.rig.beast && w.id === "swing" ? "punch" : beams && w.id === "shell" ? "heavy" : beams && w.id === "rocket" ? "grenade" : w.id === "hydra" ? "rocket" : ICONS[w.id] ? w.id : "other", name: beams && w.id === "shell" ? "Laser" : NAMES[w.id] || w.name, gun: !!w.mag, auto: w.mag || w.once ? undefined : 0.5,
      down: () => { off = 0; w.touch = true; K.press(i); }, up: held => { if (w.mag && held < HOLD) off = HOLD - held; else w.touch = false; }, tick: dt => { if (off > 0 && (off -= dt) <= 0) w.touch = false; }, state: () => { const s = w.state(); return NAMES[w.id] && s.name === w.name ? { ...s, name: undefined } : s; } });
  });
  if (g.rig.jet && !g.derby) L.push(g.pod ? { id: "back", name: "Car", down: () => g.resetTumbler() } : { id: "eject", name: "Bike", down: () => g.ejectPod() });
  if (G && !g.heat) {
    const armed = new Set(K ? K.list.map(w => w.id) : []), has = id => G.list.some(q => q[0] === id) && !armed.has(id);
    for (const [id, name] of [["seat", "Eject"], ["smoke", "Smoke"], ["oil", "Oil"], ["slash", "Slash"], ["grapple", "Grapple"]]) if (has(id)) L.push({ id, name, down: () => G.use(id), state: () => ({ wait: id === "seat" ? !!G.seat : id === "oil" ? G.tail.oil > 0 : id === "smoke" ? G.tail.smoke > 0 : false, on: !!G.on[id] }) });
    if (has("jump")) { let n = 0; L.push({ id: "jump", name: "Jump", down: () => G.use("jump") }, { id: "trick", name: "Trick", down: () => { const m = v.man, a = v.v[1]; G.use(TRICKS[n]); if (v.man !== m || v.man && v.man.ang === 0 || v.v[1] !== a) n = (n + 1) % TRICKS.length; } }); }      // (a different one each time)
    if (G.time) L.push({ id: "time", name: "Time", down: () => G.leapNow(), state: () => ({ wait: !!G.tj && G.tj.state !== "idle" }) });
  }
  if (g.rig.morph) L.push({ id: "form", name: g.rig.bot ? "Truck" : "Robot", down: () => g.forms.press(), state: () => ({ wait: !!v.form && v.form.k !== v.form.to }) });
  if (g.gear.has("nitrous") && !g.rig.bot) L.push({ id: "boost", name: "Boost", down: () => g.useGear("nitrous"), state: () => ({ wait: g.nosCool > 0 && !(v.nitro > 0), on: v.nitro > 0, fill: 1 - Math.max(0, g.nosCool || 0) / 66 }) });
  if (KidClimb.can(g)) { const C = () => g.kid && g.kid.climb; L.push({ id: "climb", name: "Climb", down: () => C() && C().press(), state: () => { const c = C(); return { name: c && c.up ? "Down" : "Climb", on: !!c && (c.wish > 0 || !!c.state), wait: !!c && !c.free }; } }); }      // (the giant ape in a city)
  if (g.kidMoves) L.push(...g.kidMoves);      // (a rig with something of its own can hand more in)
  return L;
}
// Kestrel: what js/kid-sling.js is asked for. A tap counts for a moment, so that none is missed.
function slingMoves(g) {
  const C = g.sling.combat, s = g.veh.tracks, one = (id, name, state, icon) => { let off = 0; const ask = on => { if (g.kid) g.kid.ask[id] = on; }; return { id, name, icon, down: () => { off = 0; ask(true); }, up: held => { if (held < TAP) off = TAP - held; else ask(false); }, tick: dt => { if (off > 0 && (off -= dt) <= 0) ask(false); }, state }; };
  return [one("swing", "Swing"), one("punch", "Punch"), one("web", "Web", () => ({ wait: C.cool > 0 && !s.haul, on: !!s.haul, fill: 1 - Math.max(0, C.cool) / 2.7 })), one("burst", "Burst", () => ({ wait: C.reload > 0, fill: 1 - Math.max(0, C.reload) / 9 }), "webball"), one("jump", "Jump"), one("flip", "Flip", () => ({ name: s.ride ? "Rip" : "Flip" }))];
}
// The space ranger: the laser on his wrist for as long as it is held, and his jetpack at full tilt. (Flying up is the button a rig that flies has.)
function rangerMoves(g) {
  let off = 0; const s = g.veh.tracks, w = g.sling.sight.list[0], fire = on => { if (g.sling) g.sling.trigger = on; };
  return [{ id: "wrist", name: "Laser", icon: "lasers", down: () => { off = 0; fire(true); if (w.press) w.press(); }, up: held => { if (held < HOLD) off = HOLD - held; else fire(false); }, tick: dt => { if (off > 0 && (off -= dt) <= 0) fire(false); }, state: () => w.state() },
    { id: "boost", name: "Boost", down: () => { if (g.kid) g.kid.ask.boost = true; }, up: () => { if (g.kid) g.kid.ask.boost = false; }, state: () => ({ wait: s.hot, fill: s.limited ? s.pack : 1 }) }];
}
// What tells one set of moves from another: it is another rig underneath after a change.
export const formKey = g => g.rig.id + (g.rig.bot ? "b" : "") + (g.pod ? "p" : "") + (g.sight ? g.sight.list.map(w => w.id).join() : "");

// Who a child means: the nearest rig that is more or less ahead, or else the ground out in front. A point, as Cannon.look gives it: [x, y, z, rig or null].
// wide: how far round from the nose the weapon turns, rad.
const SEES = 90, AHEAD = 42;
export function aim(g, wide = 1) {
  const v = g.veh, hd = v.heading(), w = g.world; let best = null, top = 1e9;
  for (const o of g.guns().targets(v)) {
    if (g.pal(o)) continue; const dx = o.p[0] - v.p[0], dz = o.p[2] - v.p[2], L = Math.hypot(dx, dz); if (L > SEES || L < 2.5 || Math.abs(o.p[1] - v.p[1]) > 40) continue;
    const a = Math.atan2(dx, -dz) - hd, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (off > wide) continue;
    if (g.city && g.city.sight(v.p[0], v.p[2], o.p[0], o.p[2], v.p[1]) < 1 || hidden(w, v.p[0], v.p[2], o.p[0], o.p[2], v)) continue;      // (behind a house, or in the DB5's smoke)
    const k = L * (1 + off) * (o === g._kidPrey ? 0.7 : 1); if (k < top) { top = k; best = o; }
  }
  g._kidPrey = best; if (best) return [best.p[0], best.p[1], best.p[2], best];
  const x = v.p[0] + Math.sin(hd) * AHEAD, z = v.p[2] - Math.cos(hd) * AHEAD; return [x, w.height(x, z) + 0.6, z, null];
}
