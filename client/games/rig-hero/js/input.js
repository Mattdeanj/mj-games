import { onRelease } from "./touch.js";
import { rimSteer } from "./rim.js";
// Keyboard, touch and gamepad, folded into one set of driving inputs.
// Past 30 mph the same thumb movement was turning the rig harder the faster it went (0.4 g at 25 mph, 1 g at 70):
// the curve keeps bending with speed so a lane change is about half a g at any speed. Full lock is still at the end of the pad.
const STEER_FAST = 0.6;
// Settings, "Touch steering": how far the thumb goes for the same turn. It scales the bend of the curve, never below a
// straight line, so crawling stays as fine as it was and full lock is still at the end of the pad. The rigs' own steering
// got softer in the middle later on (STEER_SOFT in physics.js), which on top of this curve left a phone numb at speed:
// Normal takes that back, Calm is the curve without it. A controller has its own setting (gamepad.js).
export const TOUCH_EXP = { calm: 1, normal: 0.75, quick: 0.56 };
// The touch steering pad. A thumb coming back to it without looking lands beside the middle, not on it, and used to steer
// the rig by however far it missed. Now a landing near the middle IS the middle: the miss (LAND_FREE of the run, or
// less) is forgiven for as long as that thumb is down, and the steering is the slide from there. A landing well out on
// the pad (LAND_FULL and beyond) is a driver asking for that much steering, and gets it at once. In between, a bit of
// each. The first part of a slide does the same wherever it started; the difference in room is made up towards the ends,
// which are still full lock both ways.
export const LAND_FREE = 0.28, LAND_FULL = 0.6;
export function landing(x) { const a = Math.abs(x); return a >= LAND_FULL ? 0 : x * Math.min(1, (LAND_FULL - a) / (LAND_FULL - LAND_FREE)); }
// x: where the thumb is (-1 to 1 across the run), off: what its landing was forgiven -> steering, -1 to 1
export function slideFrom(x, off) { const d = x - off, room = d >= 0 ? 1 - off : 1 + off, u = Math.min(1, Math.abs(d) / room); return Math.max(-1, Math.min(1, d + Math.sign(d) * (1 - room) * u * u * u)); }
// A key is all or nothing, so what it steers by is how long it is held. It took 0.4 s to full lock at any speed: a tenth of
// a second was a quarter of the lock, at 70 mph as at a walk. Rolling faster than KEY_AT (m/s, from and fully by) the wheel
// goes out slower, and beyond KEY_FINE of the lock slower still (KEY_LATE), so a tap is a small correction and full lock is
// a key held on purpose. Let go, it comes back quicker, and the other key takes it through the middle quicker again, which
// is what catches a slide. Pairs: at a walk, at speed. Check: tests/keys.mjs.
const KEY_AT = [1, 7], KEY_OUT = [2.6, 1.4], KEY_BACK = [4, 6], KEY_OVER = 7, KEY_FINE = 0.4, KEY_LATE = 0.4;
// The gas on a key was all or nothing too: the whole engine the moment it went down, which on a trail spun the wheels and
// overshot the speed that was wanted. Off the pavement it now starts at GAS_FROM and builds while the key is held (GAS_RISE, a
// share a second: slower at a crawl, KEY_AT_G m/s, than once rolling), and is gone the moment it is let go. It is the same on a climb: a quicker one there
// brought the wheelspin back and cleared no more obstacles. On pavement (`paved`,
// set by the game; bends below), in the air and with the handbrake on it is all there at once, as it was. The same for the key that backs up.
// Check: tests/keys.mjs.
const GAS_FROM = 0.2, GAS_RISE = [0.5, 0.8], KEY_AT_G = [3, 8];
// In a paved bend (the wheel past BEND_GAS[0] of full, faster than BEND_GAS[1] m/s) the key pressed again builds from GAS_FROM too, BEND_GAS[2] a
// share a second, and BEND_GAS[3] once the wheel comes straight. A key held on into the bend is not taken back. Only with the aids On (`bends`).
const BEND_GAS = [0.35, 8, 1, 3];
const HOLD_MS = 1.2;
const WAY_FROM = 0.3, WAY_RISE = 0.8, WAY_SLOW = 0.3;      // the walker on keys: where a key starts, how fast it builds (a share a second), and Shift's walk
export class Input {
  constructor() {
    this.keys = new Set(); this.touch = { wayX: 0, wayY: 0, steer: 0, gas: 0, brake: 0, hand: false, climb: 0 }; this.canFly = false; this.flying = false; this.pressed = []; this.steer = 0; this.gasK = 0; this.paved = false; this.bends = false;      // canFly and flying are set by the game: a rig that can fly, and one in the air
    this.sticks = this.rotor = false; this.wayK = 0;      // sticks: a rig worked by two sticks and no pedals (set by the game: `sticks` in js/game.js)
    this.reverse = false; this.holdBrake = 0; this.held = 0; this.tilt = false; this.feel = "normal";      // `feel` is set by the app from the settings
    addEventListener("keydown", e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (!this.keys.has(e.code)) this.pressed.push(e.code);
      this.keys.add(e.code);
      if (/^(Arrow|Space|Page)/.test(e.code)) e.preventDefault();
    });
    addEventListener("keyup", e => this.keys.delete(e.code));
    // focus lost, the page hidden, a sheet opened: no key stays down and no finger stays counted (touch.js lets the pedals and pad go)
    onRelease(() => { this.keys.clear(); const t = this.touch; t.steer = t.gas = t.brake = t.climb = t.wayX = t.wayY = 0; t.hand = false; });
  }
  // One-shot key presses since the last call.
  take() { const p = this.pressed; this.pressed = []; return p; }
  // Hill hold: with both feet off, a rig that has all but stopped and starts to roll against its gear is held on its brakes until a
  // pedal is touched. (The brake pedal cannot do it for long: held at a standstill it is reverse.) Rolling the way the gear points
  // is left alone, and so is a rig already going faster than HOLD_MS. Returns how much brake.
  _hill(gas, brk, hand, fwdSpeed) {
    if (gas > 0.02 || brk > 0.02 || hand) return this.held = 0;
    const back = this.reverse ? fwdSpeed : -fwdSpeed; if (back > 0.03 && back < HOLD_MS) this.held = 1;
    return this.held;
  }
  // Steering with keys: how fast the wheel turns, share of full lock a second. st: which key (-1, 0 none, 1), sp: speed m/s.
  // Old rates at walking pace, with the handbrake (a flick is meant) and in the air; the new ones from KEY_AT[1] up.
  _keyRate(st, sp, hand) {
    const was = st === 0 ? KEY_BACK[0] : KEY_OUT[0]; if (hand || this.flying) return was;
    const q = Math.max(0, Math.min(1, (sp - KEY_AT[0]) / (KEY_AT[1] - KEY_AT[0]))), mix = to => was + (to - was) * q;
    if (st === 0) return mix(KEY_BACK[1]);
    if (st * this.steer < 0) return mix(KEY_OVER);
    return mix(KEY_OUT[1] * (Math.abs(this.steer) > KEY_FINE ? KEY_LATE : 1));
  }
  // The gas a held key gives after `dt` more seconds; `down` is whether a gas key is held, at more than Shift's creep.
  _keyGas(dt, down, sp, hand) {
    if (!down) return this.gasK = 0; if (this.flying || hand) return this.gasK = 1;
    if (this.paved) {
      const bend = this.bends && Math.abs(this.steer) > BEND_GAS[0] && sp > BEND_GAS[1];
      if (!this.gasK) return this.gasK = bend ? GAS_FROM : 1;
      return this.gasK = this.bends ? Math.min(1, this.gasK + BEND_GAS[bend ? 2 : 3] * dt) : 1;
    }
    const q = Math.max(0, Math.min(1, (sp - KEY_AT_G[0]) / (KEY_AT_G[1] - KEY_AT_G[0])));
    return this.gasK = this.gasK ? Math.min(1, this.gasK + (GAS_RISE[0] + (GAS_RISE[1] - GAS_RISE[0]) * q) * dt) : GAS_FROM;
  }
  // Up and down for a helicopter: the pair of keys on the glass, E and Q (or Page Up and Page Down), a controller's triggers.
  // (a dragon's: Space goes up as well, and on a controller two buttons, since its triggers are teeth and claws)
  rise() { const k = this.keys, P = this.pads, on = (...c) => c.some(q => k.has(q)) ? 1 : 0, key = on("KeyE", "PageUp", "Equal") - on("KeyQ", "PageDown", "Minus"); if (this.rotor === "wings") return this.touch.climb || on("KeyE", "PageUp", "Equal", "Space") - on("KeyZ", "PageDown", "Minus") || (P && P.connected ? (P.held.handbrake ? 1 : 0) - (P.held.special ? 1 : 0) : 0); return this.touch.climb || key || (P && P.connected ? (P.squeezeR || 0) - (P.squeezeL || 0) : 0); }
  // Two sticks: the walker, and any rig that asks for them. One stick (the pad on the glass, W A S D, a controller's left stick) says which way it goes and how fast. `way`: x to the right, y ahead, as the
  // view has it, 0 to 1 long. The game turns that into a way on the map (`_walk` in js/game.js). A key held builds from a walk to a run; Shift keeps it at a walk.
  walk(dt) {
    const k = this.keys, T = this.touch, P = this.pads, on = (...c) => c.some(q => k.has(q)) ? 1 : 0; let x = on("KeyD") - on("KeyA"), y = on("KeyW") - on("KeyS"), m = Math.hypot(x, y);
    if (m) { this.wayK = Math.min(on("ShiftLeft", "ShiftRight") ? WAY_SLOW : 1, this.wayK ? this.wayK + dt * WAY_RISE : WAY_FROM); x *= this.wayK / m; y *= this.wayK / m; } else this.wayK = 0;
    if (P && P.connected && (P.wayX || P.wayY)) { x = P.wayX; y = P.wayY; } if (T.wayX || T.wayY) { x = T.wayX; y = T.wayY; }
    m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } if (m > 0.93 && m < 1) { x /= m; y /= m; } this.reverse = false; this.held = 0; this.steer = 0; return { drive: 0, brake: 0, steer: 0, reverse: false, handbrake: k.has("Space") && this.rotor !== "wings", climb: this.rotor ? this.rise() : 0, way: { x, y } };
  }
  // dt seconds, forward speed m/s, free: nothing may hold the rig (it flies, is being pulled, or drives itself)
  // -> { drive, brake, steer, reverse, handbrake }
  read(dt, fwdSpeed, free) {
    if (this.pads) this.pads.twin = this.sticks; if (this.sticks) return this.walk(dt);
    const k = this.keys;
    const up = k.has("KeyW") || k.has("ArrowUp"), dn = k.has("KeyS") || k.has("ArrowDown"), slow = k.has("ShiftLeft") || k.has("ShiftRight"), backs = this.reverse && !(this.stick && this.stick.manual);
    const full = this._keyGas(dt, backs ? dn && !up : up && !slow, Math.abs(fwdSpeed || 0), k.has("Space"));
    let gas = up ? (backs ? 1 : slow ? 0.18 : full) : 0, brk = dn ? (backs && !up ? full : 1) : 0;
    let st = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let hand = k.has("Space");
    let analog = false, rim = false;
    // a controller (gamepad.js): the stick, and pedals read over their whole travel
    const P = this.pads; let pad = false;
    if (P) { if (P.connected) { if (P.rim) rim = !st; else if (P.steer) { st = P.steer; analog = pad = true; } if (P.gas > 0.01) gas = P.gas; if (P.brake > 0.01) brk = P.brake; if (P.held.handbrake) hand = true; } }
    if (this.touch.gas) gas = this.touch.gas; if (this.touch.brake) brk = this.touch.brake;
    if (this.touch.hand && !this.reverse) hand = true;      // the brake pedal slid to the top: the handbrake
    if (this.touch.steer) { st = this.touch.steer; analog = true; pad = rim = false; }
    // keys steer gradually; sticks and the touch wheel go straight through
    // a stick or the touch wheel: a small dead centre, and finer near the middle the faster the rig goes, so holding a
    // straight line does not take a steady thumb
    if (analog) { const a = Math.abs(st), k = a < 0.05 ? 0 : (a - 0.05) / 0.95; const sp = Math.abs(fwdSpeed || 0), bend = 1 + 0.7 * Math.min(1, sp / 14) + STEER_FAST * Math.max(0, Math.min(1, (sp - 14) / 20)); st = Math.sign(st) * Math.pow(k, pad ? bend * P.steerExp() : Math.max(1, bend * (TOUCH_EXP[this.feel] || TOUCH_EXP.normal))); }
    // a thumbstick can go from lock to lock in a frame; a steering wheel cannot. The wheel follows the stick quickly
    // (slower the faster the rig goes) and comes back to the middle faster than it goes out, which is what catches a slide.
    if (rim) this.steer = rimSteer(P.steer, this.lockK, P.cfg.rim.ratio);      // a steering wheel is where the hands have it: nothing is smoothed or held back
    else if (pad || (this._padS && !analog && P && P.connected)) { const sp = Math.abs(fwdSpeed || 0), out = Math.abs(st) > Math.abs(this.steer) && st * this.steer >= 0, rate = (out ? 7.5 - 3 * Math.min(1, sp / 30) : 12) * dt; this.steer += Math.max(-rate, Math.min(rate, st - this.steer)); this._padS = pad || Math.abs(this.steer) > 0.01; }
    else if (analog) this.steer = st; else { const rate = this._keyRate(st, Math.abs(fwdSpeed || 0), hand) * dt; this.steer += Math.max(-rate, Math.min(rate, st - this.steer)); }
    // the brake doubles as reverse once the rig has stopped
    if (brk > 0.1 && gas < 0.1 && !hand && Math.abs(fwdSpeed) < 0.4) { this.holdBrake += dt; if (this.holdBrake > 0.25) this.reverse = true; }
    else this.holdBrake = 0;
    if (gas > 0.1 && this.reverse && fwdSpeed > -0.6) this.reverse = false;
    let drive, brake;
    // manual mode (shifter.js): the lever says which way, so the gas always drives and the brake always brakes
    if (this.stick && this.stick.manual) { this.reverse = this.stick.g < 0; this.holdBrake = 0; drive = this.reverse ? -gas : gas; brake = brk; }
    else if (this.reverse) { drive = -brk; brake = gas; } else { drive = gas; brake = brk; }
    const hold = this._hill(gas, brk, hand, fwdSpeed || 0); if (free || (this.stick && this.stick.manual && !this.stick.g)) this.held = 0; else if (hold) brake = hold;
    // a rig that can fly: up and down on the steering (Page Up and Page Down, or = and -; the stick; the touch pad).
    // On the ground only up counts, and a stick must be pushed more up than sideways, so steering does not take off.
    let climb = 0;
    if (this.canFly) {
      climb = (k.has("PageUp") || k.has("Equal") ? 1 : 0) - (k.has("PageDown") || k.has("Minus") ? (k.has("ShiftLeft") || k.has("ShiftRight") ? 1 : 0.7) : 0);      // down is a held descent; with Shift, all the way down: the thrusters cut
      if (P && P.connected && P.climb && (this.flying || Math.abs(P.climb) > Math.abs(P.steer))) climb = P.climb;
      if (this.touch.climb) climb = this.touch.climb;
      if (!this.flying && climb < 0) climb = 0;
    }
    return { drive, brake, steer: this.steer, reverse: this.reverse, handbrake: hand, climb };
  }
}
