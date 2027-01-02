// Game controllers: PlayStation (DualSense, DualShock 4), Nintendo Switch Pro, Xbox, and clip-on phone grips.
// The browser hands every one of them over in the same "standard" layout, so the buttons here are named by where they
// sit, and only the labels change with the make (labelsFor).
//
// What this file is for is the feel:
// - Gas: the trigger is read over its whole travel. The first part of the pull is the pace zone (the same rule as the
//   touch pedal: about 5 mph in low range and 10 mph in high), the rest adds real throttle on a curve that is fine at
//   the top of the pull and fuller at the bottom, so a rig can be held on the edge of wheelspin (gasCurve).
// - Brake: light at the top of the pull, the last third does the hard stopping (brakeCurve), so trail braking works.
// - A Switch Pro controller's ZL and ZR are on or off, with no travel to read. For a pad like that the trigger ramps
//   (a press is the pace, holding it builds to full throttle, a tap feathers it) and the right stick becomes a real
//   pedal: forward for gas, back for brake, as far as it is pushed.
// - Steering: a round dead centre on the stick, then the wheel follows the thumb quickly but not instantly, and comes
//   back to the middle faster than it goes out (Input.read does the speed curve on top).
// - Rumble: the engine, wheelspin, sliding tyres, locked brakes, knocks and landings (where the browser has rumble;
//   Safari on the iPhone and iPad does not).
// - Kid controls (`kid`, set by kid-ui.js for the player who has them on): a layout of its own for small hands, the same on every
//   make and whatever the grown-up's layout is (kidPad).
// Nothing here touches the page: pad-ui.js does the menus, the prompts and the settings sheet.
import { BASE_GAS } from "./physics.js";
import { Rim, RIM, isRim, rimGas, rimBrake, rimName } from "./rim.js";
import { RimForce } from "./rim-force.js";

export const PACE_ZONE = 0.22;      // the share of the trigger's travel that asks for the pace
const THR_EXP = { soft: 1.6, std: 1.25, direct: 1 };
const STEER_EXP = { soft: 1.25, std: 1, quick: 0.8 };

// Low range multiplies the engine so much that the tyres let go at about a third of the throttle: the curve there
// climbs evenly at this share of the pull, so the part that crawls is wide, and the last of the pull still gives everything.
const LOW_SLOPE = { soft: 0.32, std: 0.42, direct: 0.55 };
// trigger travel 0..1 -> throttle 0..1 (low: the rig is in low range)
export function gasCurve(t, feel = "std", low = false) {
  if (!(t > 0)) return 0; if (t >= 1) return 1;
  if (t <= PACE_ZONE) return BASE_GAS * t / PACE_ZONE;
  const u = (t - PACE_ZONE) / (1 - PACE_ZONE), a = LOW_SLOPE[feel] || LOW_SLOPE.std;
  return BASE_GAS + (1 - BASE_GAS) * (low ? a * u + (1 - a) * u ** 5 : Math.pow(u, THR_EXP[feel] || THR_EXP.std));
}
// trigger travel 0..1 -> brake 0..1
export function brakeCurve(t) { return !(t > 0) ? 0 : t >= 1 ? 1 : Math.pow(t, 1.5); }
// raw trigger value -> travel, with a little slack at each end so a worn trigger still rests at 0 and reaches 1
export function travel(v, dead = 0.04) { return Math.max(0, Math.min(1, ((v || 0) - dead) / (0.96 - 2 * dead + dead))); }
// one stick axis with the other beside it -> -1..1 with a round dead centre
export function stickAxis(x, y, dead = 0.08) { const m = Math.hypot(x || 0, y || 0); if (m <= dead) return 0; const k = Math.min(1, (m - dead) / (1 - dead)) / m; return Math.max(-1, Math.min(1, x * k)); }

// The steering stick: a thumb swings in an arc, so "all the way over" is usually 25 or 30 degrees off sideways and used to
// stop at 87% of the wheel (turn assist wants the last fifth of it). Full lock now comes at 88% sideways; the middle of the stick is as it was.
export const STEER_REACH = 0.88;
export function steerAxis(x, y, dead) { const v = stickAxis(x, y, dead), a = Math.abs(v), k = (1 / STEER_REACH - 1) / (STEER_REACH * STEER_REACH); return Math.sign(v) * Math.min(1, a * (1 + k * a * a)); }
// How far a button is pulled. Browsers mark a trigger "pressed" from about an eighth of its travel (30 of 255 in Chrome), so
// `pressed` only counts for a button that gives no value of its own: read any other way a trigger is a switch.
export function pull(b) { return !b ? 0 : b.value > 0 ? b.value : b.pressed ? 1 : 0; }

// Kid controls. Whatever a small hand gets hold of does something, and nothing it does can change the rig: either stick or the
// D-pad steers, either trigger or the lower button is Go, the top button flies (on a rig that cannot, it is one more horn), and the
// other two face buttons and the bumpers are the horn. The middle button is the menu (a press, as for a grown-up: pad-ui.js).
// A rig that can do things has them on those buttons instead (Kid.signs, in kid-ui.js: it goes by `on`). The rest do nothing.
// p: a Gamepad -> { steer, go, fly, horn, menu, on(button) }; go: the buttons that are Go, where the rig has other ones
const KID_DEAD = 0.3, KID_FULL = 0.75;      // a stick this far over starts to steer, and this far is all the way
export const KID_KEYS = { go: [0, 6, 7], fly: [3], horn: [1, 2, 4, 5], menu: [9] };
export function kidPad(p, go = KID_KEYS.go) {
  const on = i => pull(p.buttons[i]) > 0.2, any = l => l.some(on); let steer = (on(15) ? 1 : 0) - (on(14) ? 1 : 0);
  for (const x of [p.axes[0] || 0, p.axes[2] || 0]) { const a = Math.abs(x), v = a < KID_DEAD ? 0 : Math.sign(x) * Math.min(1, (a - KID_DEAD) / (KID_FULL - KID_DEAD)); if (Math.abs(v) > Math.abs(steer)) steer = v; }
  return { steer, go: any(go), fly: any(KID_KEYS.fly), horn: any(KID_KEYS.horn), menu: any(KID_KEYS.menu), on };
}

export function padType(id) {
  const s = String(id || "").toLowerCase(); if (isRim({ id })) return "rim";
  if (/dualsense|dualshock|playstation|ps[345]\b|054c|wireless controller/.test(s) && !/xbox|nintendo|switch/.test(s)) return "ps";
  if (/switch|pro controller|joy-?con|nintendo|057e/.test(s)) return "switch";
  if (/xbox|xinput|045e/.test(s)) return "xbox";
  return "pad";
}
export const TYPE_NAME = { ps: "PlayStation controller", switch: "Switch Pro controller", xbox: "Xbox controller", pad: "Controller", rim: "Steering wheel" };
export const nameOf = p => p.type === "rim" ? rimName(p.id) : TYPE_NAME[p.type];
const LABELS = {
  ps: ["\u2715", "\u25CB", "\u25A1", "\u25B3", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3", "\u2191", "\u2193", "\u2190", "\u2192", "PS", "Pad"],
  switch: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "\u2212", "+", "LS", "RS", "\u2191", "\u2193", "\u2190", "\u2192", "Home", "Capture"],
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "LS", "RS", "\u2191", "\u2193", "\u2190", "\u2192", "Xbox", "Share"],
  rim: ["A", "B", "X", "Y", "LP", "RP", "Brake pedal", "Gas pedal", "View", "Menu", "LSB", "RSB", "\u2191", "\u2193", "\u2190", "\u2192", "Xbox", "Share"],
};
LABELS.pad = LABELS.xbox;
export const labelsFor = type => LABELS[type] || LABELS.pad;
// Said aloud by a screen reader, where the label is only a shape.
const SPOKEN = { "\u2715": "Cross", "\u25CB": "Circle", "\u25A1": "Square", "\u25B3": "Triangle", "\u2191": "D-pad up", "\u2193": "D-pad down", "\u2190": "D-pad left", "\u2192": "D-pad right", "\u2212": "Minus", "+": "Plus", LP: "Left paddle", RP: "Right paddle" };
export const spoken = label => SPOKEN[label] || label;

// What a button can do while driving: [id, name, button by default]. Gas and brake read how far the button is pulled.
export const ACTIONS = [
  ["gas", "Gas", 7], ["brake", "Brake and reverse", 6], ["handbrake", "Handbrake", 0],
  ["up", "Tire pressure, or the heavier weapon", 5], ["down", "4 Low, or the lighter weapon", 4],
  ["front", "Front locker", 12], ["rear", "Rear locker", 13], ["sway", "Sway bar", 14], ["terrain", "Terrain mode", 15],
  ["special", "Nitrous, jet, thrusters or gadget", 1], ["winch", "Winch", 2], ["camera", "Camera", 3],
  ["turn", "Turn assist", 10], ["lookback", "Look behind", 11], ["rig", "Rig and gear controls", 8], ["pause", "Pause", 9],
];
export const DEFAULT_MAP = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
export const DEFAULTS = { rumble: 1, steer: "std", thr: "std", dead: 0.08, sticks: "auto", invert: false, map: {}, rim: RIM };

export class Pads {
  // settings: the app's saved settings (the controller's own live under settings.pad)
  constructor(settings) {
    this.settings = settings; this.ok = true; this.pad = null; this.type = "pad"; this.id = ""; this.index = -1;
    this.steer = 0; this.climb = 0; this.gas = 0; this.brake = 0; this.lookX = 0; this.lookY = 0; this.navX = 0; this.navY = 0;
    this.held = {}; this.edges = []; this.used = 0; this.digital = false; this.stickPedals = false; this.low = false;      // low: the rig is in low range (set by the game)
    this._down = []; this._ramp = { gas: 0, brake: 0 }; this._mid = false; this._full = 0; this._t = 0;
    this._rw = 0; this._rs = 0; this._pulse = 0; this._pt = 0; this._rt = 0; this._tr = [0, 0];
    this.wayX = 0; this.wayY = 0; this.squeezeL = 0; this.squeezeR = 0; this.twin = false;      // the left stick as a direction, to the right and ahead; twin: a rig of two sticks (set by Input.read), whose triggers are only squeezeL and squeezeR, 0 to 1
    this.kid = false; this.kidGo = undefined; this.small = null;      // Kid controls for whoever holds this one, and what they are pressing (kidPad)
    this.rim = null; this.rims = new Map(); this.lever = false; this.force = null;      // rim: a steering wheel's angle, clutch and gear (rim.js), lever: its lever changes the gears, force: its motor
    this.onchange = null;
    if (typeof addEventListener === "function") {
      // Safari only lists a controller after one of its buttons is pressed; these wake the list up
      addEventListener("gamepadconnected", () => this.poll()); addEventListener("gamepaddisconnected", () => this.poll());
    }
  }
  get cfg() { const s = this.settings; if (!s.pad || typeof s.pad !== "object") s.pad = {}; for (const k in DEFAULTS) if (s.pad[k] === undefined) s.pad[k] = k === "map" ? {} : k === "rim" ? { ...RIM } : DEFAULTS[k];
    // a layout saved when this button was trail control's: terrain mode has its place now (trail control is on the rig wheel)
    const m = s.pad.map; if (m && m.crawl !== undefined) { if (m.terrain === undefined && m.crawl !== DEFAULT_MAP.terrain) m.terrain = m.crawl; delete m.crawl; }
    return s.pad; }
  button(action) { const m = this.cfg.map[action]; return Number.isInteger(m) ? m : DEFAULT_MAP[action]; }
  label(action) { return labelsFor(this.type)[this.button(action)] || "B" + this.button(action); }
  get connected() { return !!this.pad; }
  // On a Switch controller the right-hand button (A) says yes and the lower one (B) goes back; on the others the lower one says yes.
  get yes() { return this.type === "switch" ? 1 : 0; }
  get no() { return this.type === "switch" ? 0 : 1; }
  _list() {
    if (this.source) return this.source();      // split screen (split.js): only the controllers that belong to this screen, or this half of it
    if (!this.ok || typeof navigator === "undefined" || !navigator.getGamepads) return [];
    // inside a frame that is not allowed controllers the call throws: remember, and stop asking
    try { return navigator.getGamepads() || []; } catch (e) { this.ok = false; this.blocked = true; return []; }
  }
  // Read the controller. Safe to call more than once a frame: button presses are queued once, on the way down.
  poll(now = typeof performance !== "undefined" ? performance.now() : 0) {
    if (this.asleep) return this;      // split screen: the two halves have the controllers
    const dt = Math.max(0, Math.min(0.1, (now - (this._t || now)) / 1000)); this._t = now;
    const list = this._shaped(this._list()), given = this.source && list.length === 1;      // (a half is handed its one controller: another one is a swap, not this one gone)
    let best = null;
    for (const p of list) {
      if (!p || !p.connected || !p.buttons || p.buttons.length < 4) continue;
      // the one in the hand: the last to have had a button or a stick moved
      let live = false; for (const b of p.buttons) if (b && (b.pressed || b.value > 0.15)) { live = true; break; }
      if (p.rim) live = p.rim.live; else if (!live) for (let i = 0; i < Math.min(4, p.axes.length); i++) if (Math.abs(p.axes[i]) > 0.3) { live = true; break; }
      if (live && p.index !== this.index) { best = p; break; }
      if (p.index === this.index) best = best || p; else if (!best && (this.index < 0 || given)) best = p;
    }
    if (!best) { if (this.pad) { this._drop(); if (this.onchange) this.onchange("off"); } return this; }
    const fresh = !this.pad;
    if (best.index !== this.index || best.id !== this.id) { this.index = best.index; this.id = best.id; this.type = padType(best.id); this._down = []; this._mid = false; this._full = 0; this.digital = this.type === "switch"; }
    const p = this.pad = best, c = this.cfg, B = p.buttons, A = p.axes, val = i => pull(B[i]);
    // buttons going down
    let any = false;
    for (let i = 0; i < B.length; i++) { const d = val(i) > 0.5; if (d) any = true; if (d && !this._down[i]) this.edges.push(i); this._down[i] = d; }
    this.held = {}; for (const [a] of ACTIONS) this.held[a] = !!this._down[this.button(a)];
    // sticks
    const lx = A[0] || 0, ly = A[1] || 0, rx = A[2] || 0, ry = A[3] || 0;
    this.steer = steerAxis(lx, ly, c.dead); this.climb = -stickAxis(ly, lx, 0.3);      // up and down on the steering stick: a flying rig climbs and descends
    this.navX = stickAxis(lx, ly, 0.35); this.navY = stickAxis(ly, lx, 0.35);
    this.lookX = stickAxis(rx, ry, 0.14); const ryv = stickAxis(ry, rx, 0.14);
    // triggers: has this one any travel, or is it a switch? (two full presses with nothing in between: a switch)
    const gi = this.button("gas"), bi = this.button("brake"), gv = val(gi), bv = val(bi);
    for (const v of [gv, bv]) if (v > 0.08 && v < 0.92) this._mid = true;
    if (this.type !== "switch") { const full = gv >= 0.99 || bv >= 0.99; if (full && !this._wasFull) this._full++; this._wasFull = full; this.digital = !this._mid && this._full >= 2; } if (p.rim) this.digital = false;
    const ped = (name, v, first, secs, fall) => {
      if (!this.digital) { this._ramp[name] = 0; return travel(v); }
      // on or off: a press is the first touch at once, holding it runs the pedal down over a moment, and it comes
      // back up faster than it went down, so tapping it holds a part throttle
      const r = this._ramp; if (v > 0.5) r[name] = r[name] <= 0 ? first : Math.min(1, r[name] + (1 - first) * dt / secs); else r[name] = Math.max(0, r[name] - dt * fall);
      return r[name];
    };
    const gt = ped("gas", gv, PACE_ZONE, 0.6, 2.5), bt = ped("brake", bv, 0.5, 0.35, 6);
    this.stickPedals = !p.rim && !this.twin && (c.sticks === "on" || (c.sticks === "auto" && this.digital));
    if (this.wheelOpen) this.lookX = 0;      // the rig wheel has the right stick
    let g = gasCurve(gt, c.thr, this.low && !this.digital), b = brakeCurve(bt);
    if (this.wheelOpen) this.lookY = 0; else if (this.stickPedals) { if (ryv < 0) g = Math.max(g, gasCurve(-ryv, c.thr, this.low)); else if (ryv > 0) b = Math.max(b, brakeCurve(ryv)); this.lookY = 0; }
    else this.lookY = c.invert ? -ryv : ryv;
    this.wayX = stickAxis(lx, ly, c.dead); this.wayY = -stickAxis(ly, lx, c.dead); this.squeezeL = travel(bv); this.squeezeR = travel(gv); if (this.twin) { g = b = 0; if (!this.wheelOpen) this.lookY = c.invert ? -ryv : ryv; }      // the walker: one stick walks, the other aims, and no pedals
    this.rim = p.rim || null;
    if (p.rim) { this.steer = A[0]; this.navX = this.navY = this.climb = 0; g = this.twin ? 0 : rimGas(p.rim.gas, this.low); b = this.twin ? 0 : rimBrake(p.rim.brake); if (this.twin) { this.wayX = A[0]; this.wayY = p.rim.gas - p.rim.brake; } }      // (two sticks: the pedals walk it ahead and back, the wheel turns it, the paddles are the triggers)
    this.gas = g; this.brake = b;
    if (this.kid) {
      const k = this.small = kidPad(p, this.kidGo); this.steer = k.steer; this.gas = g = k.go ? 1 : 0; this.brake = b = 0; this.climb = this.lookX = this.lookY = 0; this.held = {};
    } else this.small = null;
    if (any || g > 0.03 || b > 0.03 || (p.rim ? p.rim.live : Math.abs(this.steer) > 0.2) || Math.abs(this.lookX) > 0.3 || Math.abs(ryv) > 0.3) this.used = now;
    this._rumble(now, dt);
    if (fresh && this.onchange) this.onchange("on");
    return this;
  }
  // Steering wheels in the shape of a controller (rim.js); the rest as they are.
  _shaped(list) {
    let out = list; for (let i = 0; i < list.length; i++) { const p = list[i]; if (!isRim(p) || !p.connected) continue; if (out === list) out = [...list]; let r = this.rims.get(p.index); if (!r) this.rims.set(p.index, r = new Rim()); out[i] = r.read(p, this.cfg.rim, this.twin); }
    return out;
  }
  // The motor in the wheel, made when a wheel is first seen. Not in half a split screen: two pages would fight over it.
  motor() { if (!this.force && !this.source) { this.force = new RimForce(); this.force.dir = this.cfg.rim.dir || 0; } return this.force; }
  _drop() { this.rim = null; if (this.force) this.force.rest(); this.pad = null; this.index = -1; this.id = ""; this.steer = this.climb = this.gas = this.brake = this.lookX = this.lookY = this.navX = this.navY = this.wayX = this.wayY = 0; this.held = {}; this.small = null; this._down = []; this._ramp.gas = this._ramp.brake = 0; }
  // Button presses since the last call (button numbers).
  take() { const e = this.edges; this.edges = []; return e; }
  // The action a button is set to, if any.
  actionOf(i) { for (const [a] of ACTIONS) if (this.button(a) === i) return a; return null; }
  // Give an action a button; the action that had it takes the old one, so nothing is left without.
  bind(action, i) { const m = this.cfg.map, was = this.button(action), other = this.actionOf(i); if (other && other !== action) m[other] = was; m[action] = i; for (const k in m) if (m[k] === DEFAULT_MAP[k]) delete m[k]; }
  steerExp() { return STEER_EXP[this.cfg.steer] || 1; }

  // ---- rumble
  // The steady part, set every frame while driving: weak is the light fast motor, strong the heavy slow one;
  // rt and lt are for triggers that have their own motors.
  rumble(weak, strong, rt = 0, lt = 0) { this._rw = weak; this._rs = strong; this._tr = [lt, rt]; }
  // A knock: full for a moment, then it dies away.
  pulse(amount, ms = 140) { this._pulse = Math.max(this._pulse, Math.min(1, amount)); this._pt = Math.max(this._pt, ms / 1000); }
  quiet() { this._rw = this._rs = this._pulse = 0; this._tr = [0, 0]; }
  get canRumble() { const a = this.pad && this.pad.vibrationActuator; return !!(a && a.playEffect); }
  _rumble(now, dt) {
    const k = this.cfg.rumble, a = this.pad && this.pad.vibrationActuator;
    if (this._pt > 0) { this._pt -= dt; if (this._pt <= 0) this._pulse = 0; }
    if (!a || !a.playEffect || !(k > 0)) return;
    const strong = Math.min(1, (this._rs + this._pulse) * k), weak = Math.min(1, (this._rw + this._pulse * 0.6) * k), on = strong > 0.015 || weak > 0.015;
    if (!on && !this._wasOn) return;
    if (now - this._rt < 70) return; this._rt = now; this._wasOn = on;
    try {
      const fx = a.effects && a.effects.includes && a.effects.includes("trigger-rumble") && (this._tr[0] > 0.02 || this._tr[1] > 0.02) ? "trigger-rumble" : "dual-rumble";
      const pr = a.playEffect(fx, { startDelay: 0, duration: on ? 120 : 1, weakMagnitude: on ? weak : 0, strongMagnitude: on ? strong : 0, leftTrigger: Math.min(1, this._tr[0] * k), rightTrigger: Math.min(1, this._tr[1] * k) });
      if (pr && pr.catch) pr.catch(() => {});
    } catch (e) { /* this pad has no motors after all */ }
  }
}
