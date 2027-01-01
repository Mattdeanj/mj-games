// Steering wheels: the Logitech G920 (owner, 2027-01-01: "optimize this game for a G920 steering setup with manual"), its three pedals and the
// Driving Force Shifter that plugs into it. A browser hands a wheel over raw, in no standard layout: axes and buttons by number. This file turns
// one into the same shape as a controller (so menus, prompts and every button's job work as they do for a pad), with what a pad has not got
// beside it in `rim`: the wheel's own angle, a clutch, and the gear the lever is in.
// "Rim" is the steering wheel everywhere in the code: "wheel" is already the ring of rig controls (pad-ui.js).
//
// The G920's numbers in Chrome: axis 0 steering, 1 gas, 2 brake, 5 clutch (pedals rest at +1 and go to -1), 9 the D-pad; buttons 0 to 3 A B X Y,
// 4 and 5 the right and left paddle, 6 Menu, 7 View, 8 and 9 RSB and LSB, 10 Xbox, 11 reverse, 12 to 17 the six gears. Put together from other projects' notes,
// not from a wheel here, so every one of them can be taught again in the Controller sheet (settings.pad.rim.map).
// Check: tests/rim.mjs.
import { BASE_GAS } from "./bite.js";

export const PRESET = {
  steer: { a: 0, rest: 0, full: 1 }, gas: { a: 1, rest: 1, full: -1 }, brake: { a: 2, rest: 1, full: -1 }, clutch: { a: 5, rest: 1, full: -1 },
  g1: 12, g2: 13, g3: 14, g4: 15, g5: 16, g6: 17, rev: 11, up: 4, down: 5,
};
export const SLOTS = 6;      // forward gears on the lever's gate
const HAT = 9, PLAIN = { 0: 0, 1: 1, 2: 2, 3: 3, 6: 9, 7: 8, 8: 11, 9: 10, 10: 16 };      // its buttons -> the standard controller's
const TURN = 900;            // degrees the G920 turns, end to end
// shift: "h" the lever, "paddles", "auto" (not set: paddles until the lever is first seen in a gear). clutch: "help" changes go in without it and the
// engine does not stall, "real" they do not and it does. turn: degrees, end to end, for full lock. ratio: see rimSteer. force: 0 off to 1. dir: which way the motor pulls (+1, -1; 0 not known yet).
export const RIM = { clutch: "help", turn: 540, ratio: "std", force: 0.5, dir: 0 };
export const isRim = p => !!p && p.mapping !== "standard" && /c262|c26e|\bg92\d\b|driving force|(racing|steering) ?wheel/i.test(p.id || "");
export const rimName = id => /g923|c26e/i.test(id) ? "Logitech G923 wheel" : /g920|c262/i.test(id) ? "Logitech G920 wheel" : "Steering wheel";
// A lever left in a gear is a button held down for good, which is nobody pressing anything (split.js).
export const isLever = (p, i) => isRim(p) && i >= 11;

const one = v => Math.max(0, Math.min(1, v));
// The D-pad comes as one axis: -1 is up, then clockwise in sevenths of 2; outside -1 to 1 nothing is pressed. (It reads 0 before the wheel's first report, which is between two ways.)
export function hat(v) { const k = (v + 1) * 3.5, n = Math.round(k); return !(v >= -1.05 && v <= 1.05) || Math.abs(k - n) > 0.25 ? null : { up: n === 7 || n <= 1, right: n >= 1 && n <= 3, down: n >= 3 && n <= 5, left: n >= 5 }; }
// A real pedal is long and the foot is exact: a short pace zone, then close to straight through. Low range keeps its wide crawling part.
const RIM_PACE = 0.12, LOW = 0.42;
export function rimGas(t, low = false) { if (!(t > 0)) return 0; if (t >= 1) return 1; if (t <= RIM_PACE) return BASE_GAS * t / RIM_PACE; const u = (t - RIM_PACE) / (1 - RIM_PACE); return BASE_GAS + (1 - BASE_GAS) * (low ? LOW * u + (1 - LOW) * u ** 4 : Math.pow(u, 1.1)); }
// The G920's brake has a hard rubber stop in it that few people press all the way through: full brakes a little before the end.
export function rimBrake(t) { return Math.pow(one(t / 0.88), 1.25); }
// What the front wheels are asked for. x: the rim, -1 to 1 over the turn that was picked. k: how many times the lock the rig has to itself
// at this speed fits in all of its lock (1 at a walk, more the faster it goes: physics.js holds the front wheels to what the tires can use).
// "real": the tires follow the rim at one ratio at any speed, as in a car. "easy": the whole turn of the rim is always the whole of what there is. "std": between.
const RATIO = { easy: 0, std: 0.5, real: 1 };
export function rimSteer(x, k, ratio) { const a = Math.abs(x); return a < 0.003 ? 0 : Math.sign(x) * Math.min(1, a * Math.pow(Math.max(1, k || 1), RATIO[ratio] ?? 0.5)); }

// Reads one wheel. Keep one of these per wheel: what it remembers is which pedals have reported yet, and what moved.
export class Rim {
  constructor() { this.seen = {}; this.was = { steer: 0, gas: 0, brake: 0, clutch: 0, gear: 0 }; this.x = 0; }
  // p: the browser's Gamepad, c: settings.pad.rim, twin: a rig of two sticks (the paddles are its triggers) -> a pad in the standard shape, with `rim`
  read(p, c, twin) {
    const m = { ...PRESET, ...(c && c.map) }, A = p.axes, B = p.buttons, down = i => { const b = B[i]; return !!b && (b.pressed || b.value > 0.5); };
    // Every axis reads exactly 0 until the wheel has reported once: half way down, for a pedal. It counts as up until it has read something else.
    const pedal = k => { const q = m[k], v = A[q.a]; if (v === undefined) return 0; if (v !== 0) this.seen[k + q.a] = true; if (!this.seen[k + q.a]) return 0; return one(((q.rest - v) / (q.rest - q.full) - 0.03) / 0.94); };
    const gas = pedal("gas"), brake = pedal("brake"), clutch = pedal("clutch"), s = m.steer, raw = ((A[s.a] || 0) - s.rest) / (s.full - s.rest), over = raw * TURN / (c && c.turn || RIM.turn);
    let gear = 0; for (let g = 1; g <= SLOTS; g++) if (down(m["g" + g])) gear = g; if (down(m.rev)) gear = -1;
    const out = Array.from({ length: 17 }, () => 0), taken = new Set([m.up, m.down, m.rev, m.g1, m.g2, m.g3, m.g4, m.g5, m.g6]);
    for (const i in PLAIN) if (!taken.has(+i) && down(i)) out[PLAIN[i]] = 1;
    const H = hat(A[HAT]); if (H) { if (H.up) out[12] = 1; if (H.down) out[13] = 1; if (H.left) out[14] = 1; if (H.right) out[15] = 1; }
    const up = down(m.up) ? 1 : 0, dn = down(m.down) ? 1 : 0; if (twin) { out[7] = up; out[6] = dn; } else { out[5] = up; out[4] = dn; out[7] = gas; out[6] = brake; }
    // is somebody at it? Something has to move: a wheel left turned, or a lever left in a gear, is not being used
    const w = this.was, live = Math.abs(raw - w.steer) > 0.004 || Math.abs(gas - w.gas) > 0.02 || Math.abs(brake - w.brake) > 0.02 || Math.abs(clutch - w.clutch) > 0.02 || gear !== w.gear || up + dn > 0 || out.some((v, i) => v && i !== 6 && i !== 7);
    if (live) this.was = { steer: raw, gas, brake, clutch, gear };
    return { id: p.id, index: p.index, connected: p.connected, mapping: p.mapping, axes: [Math.max(-1, Math.min(1, over)), 0, 0, 0], buttons: out.map(v => ({ value: v, pressed: v > 0.12 })), raw: p, rim: { raw, over, gas, brake, clutch, gear, live } };
  }
}

// Teaching it a control: what it was when the line was picked, and what has moved furthest since. Feed it the browser's Gamepad each frame;
// it returns what to save once the control has been worked (a pedal: pressed and let go, or held still at the bottom), else null.
export class Teach {
  constructor(key, p) { this.key = key; this.axes = [...p.axes]; this.held = p.buttons.map(b => b.pressed || b.value > 0.5); this.best = null; this.t = 0; }
  step(p, dt) {
    if (typeof PRESET[this.key] === "number") { for (let i = 0; i < p.buttons.length; i++) { const d = p.buttons[i].pressed || p.buttons[i].value > 0.5; if (d && !this.held[i]) return i; this.held[i] = d; } return null; }
    const steer = this.key === "steer", need = steer ? 0.25 : 0.7;
    for (let i = 0; i < p.axes.length; i++) { if (i === HAT) continue; if (this.axes[i] === 0 && !steer) { this.axes[i] = p.axes[i]; continue; } const d = Math.abs(p.axes[i] - this.axes[i]); if (d > need && (!this.best || d > this.best.d + 0.01)) { this.best = { a: i, d, v: p.axes[i] }; this.t = 0; } }
    const b = this.best; if (!b) return null; this.t += dt; if (this.t < 0.5) return null;
    return steer ? { a: b.a, rest: 0, full: Math.sign(b.v - this.axes[b.a]) || 1 } : { a: b.a, rest: this.axes[b.a], full: b.v };
  }
}
