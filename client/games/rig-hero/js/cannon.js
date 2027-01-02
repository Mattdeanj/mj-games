// The tank's gun (the owner, 2026-12-28: "the cannon has to fire. That'd be really dramatic, too").
//
// The turret turns to whatever the middle of the view is on, as fast as the real one does, whichever way the hull faces, and
// holds it there while the hull pitches and turns. Fire sends one round: the flash and the ring of dust, the barrel running
// back, the hull rocking on its springs, the shell with its tracer, and the blast where it lands, which leaves a crater the
// ground keeps and throws any rig near it. Then the loader needs RELOAD seconds.
//
// One Cannon a game, for every rig in it with a gun (`rig.cannon`): the driver's, and any other handed to `fire`. What a rig's gun is
// doing is on the rig itself, `veh.gun` (js/tank-model.js draws it): { yaw right of the nose, el up, kick how far back the barrel is,
// load seconds until the next round is in, aim the point it turns to or null, n rounds fired, hit where the last one was sent }.
// The same blast serves every other weapon in the game (js/gadgets.js: the Tumbler's rockets, mines and cannons, the Batpod's cannons, the
// DB5's mines) through `burst`, at the size each one calls for.
// The walker (`rig.beams`) has the same pair of keys with lasers behind them (the owner, 2026-12-28: "for the lighter weapon. Shoot like green lasers ...
// pretty comparable to the cannons on the Batmobile. And then the heavy will be a heavy, thicker red laser that's more comparable to like the tank's
// cannon"): its cab turns as the turret does, the green pair fires as often and hits as hard as the Tumbler's cannons, from a magazine as big, and the
// red one lands as a round of the tank's does, with as long to wait after it. A beam does not drop and is there at once.
// Three weapons since, his one exception to two a rig ("let's put the big red laser. Let's have it come out of the middle gun, and then where the red laser
// did come out of, let's have be a grenade launcher ... So they actually have 3 weapons"): the red one from under the cab's chin, the green pair on its left
// shoulder, and on its right the launcher (js/grenade.js), which bursts as the Tumbler's rocket does and has its wait.
// Online, the turret, the number of rounds and where the last one goes travel with the rig's position (js/remote.js): each game
// flies the shell itself, and pushes only its own rig.
import * as THREE from "../vendor/three.module.min.js";
import { SURFACES } from "./surfaces.js";
import { Crosshair } from "./crosshair.js";
import { LASER, loaded, spend, reload, counter } from "./mags.js";
import { hidden } from "./slicks.js";
import { Rocket, leaves } from "./rocket.js";
import { Grenade, lob, THROW } from "./grenade.js";
import { SHOOT } from "./coppersmith-pose.js";
import { wrist } from "./ranger.js";

export const TRAVERSE = 0.7, ELEVATE = 0.44, UP = 0.349, DOWN = -0.175;      // the real gun's: 40 and 25 degrees a second, +20 and -10 degrees
export const RELOAD = 4.5, SPEED = 420, RANGE = 1400;      // seconds between rounds; m/s, a quarter of the real thing's, so the shell can be seen to go; and how far one flies, m
const NEAR = 4;      // a blast that comes down this close to a rig, m, counts as a hit on the driver's crosshair
const REACH = 11, PUSH = 9, HARD = 2600;      // the blast: how far it shoves (m), how hard beside it (m/s, on HARD kg; heavier moves less), and
const KICK = 0.34, PIVOT_Y = 1.892;    // how far the barrel runs back; how high the gun lies above the ground
const ASSIST = 0.045, CRATERS = 28;      // a rig this near the line of the view (rad) is what is meant; how many craters are drawn at once
const R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, turnTo = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
// The walker's: how high its guns lie, how far down and up they tip, how fast the cab turns and they tip (rad, rad/s), and the muzzles as they are in the
// model (tools/rig-hero/rigs/ibex-walker.mjs, js/walker-model.js), from the middle of the ring the cab turns on: to the side, up from the pivot, and how far ahead of it.
const BEAMS = { y: 3.24, z: -0.12, down: -0.75, up: 0.6, turn: 1.25, tip: 1.1, heavy: [0, -0.3, 1.99], launch: [1.28, 0, 1.17], light: [[-1.24, 0.065, 1.2], [-1.24, -0.065, 1.2]] };
// The helicopter's (`tracks.rotor`): the chin gun's trunnion as it is in the model (tools/rig-hero/rigs/apache.mjs), and how far it turns: 86 degrees to either side, 11 up and 60 down, as
// the real one's. Its rockets leave four pods under the wings, one from each side at a time, and go where the gun looks as far as POD_SWING off the nose: beyond that the nose has to come round.
const CHIN = { y: 0.64, z: -3.55, down: -1.05, up: 0.35, side: 1.5, turn: 2.6, tip: 1.8, long: 1.78 }, PODS = [[1.46, 1.2, -1.35], [2.2, 1.2, -1.35]], POD_SWING = 0.6;
// The cannon on the Coppersmith's right forearm (`rig.bot`, js/coppersmith.js): it turns from the waist and tips at the elbow, and fires a shell as the tank does, FIST of the weight. Beside it the
// two hands (js/coppersmith-body.js). up and down, rad; turn and tip, rad/s; y: about how high it lies, m.
const FIST = { y: SHOOT.shoulder[1] - SHOOT.drop - SHOOT.upper * Math.cos(SHOOT.lift * Math.PI / 180) + SHOOT.over, down: -0.8, up: 0.8, side: 1.9, turn: 2.6, tip: 2.2, power: 0.6 };
const fisted = (veh, out) => {
  const G = veh.gun, m = veh.m, p = veh.p, e = G.el, a = SHOOT.lift * Math.PI / 180, X = SHOOT.shoulder[0] + 0.14 + SHOOT.in, fwd = SHOOT.upper * Math.sin(a) + SHOOT.out * Math.cos(e) - SHOOT.over * Math.sin(e), y = SHOOT.shoulder[1] - SHOOT.drop - SHOOT.upper * Math.cos(a) + SHOOT.out * Math.sin(e) + SHOOT.over * Math.cos(e) - veh.cgH, s = Math.sin(G.yaw), k = Math.cos(G.yaw), x = X * k + fwd * s, z = X * s - fwd * k;
  const far = clamp(G.far || 60, 6, 600), c = Math.cos(e), dx = s * c * far - x, dy = FIST.y - veh.cgH + Math.sin(e) * far - y, dz = -k * c * far - z, L = Math.hypot(dx, dy, dz) || 1; for (let i = 0; i < 3; i++) { out[i] = p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z; out[3 + i] = (m[i] * dx + m[3 + i] * dy + m[6 + i] * dz) / L; } return out;
};
const chinned = v => !!(v.rig.tracks && v.rig.tracks.rotor);
// Give a rig its gun. `z`: the middle of the turret's ring, from the rig's centre of gravity (js/tank-model.js draws it there: 4 m behind the nose).
export function arm(veh) { return veh.gun || (veh.gun = { yaw: 0, el: 0, kick: 0, load: 0, aim: null, n: 0, hit: null, z: chinned(veh) ? CHIN.z : veh.rig.beams || veh.rig.bot ? 0 : -veh.a - veh.rig.fo + 4 }); }

// Turn a gun toward the point it is aimed at (straight ahead with none), dt seconds. Returns how far off it still is (rad).
export function train(veh, dt) {
  const G = veh.gun, m = veh.m, p = veh.p, B = chinned(veh) ? CHIN : veh.rig.beams ? BEAMS : veh.rig.bot ? FIST : null; let yaw = 0, el = 0;
  if (G.aim) {
    const y0 = (B ? B.y : PIVOT_Y) - veh.cgH, dx = G.aim[0] - p[0], dy = G.aim[1] - p[1], dz = G.aim[2] - p[2], x = dx * m[0] + dy * m[1] + dz * m[2], y = dx * m[3] + dy * m[4] + dz * m[5] - y0, z = dx * m[6] + dy * m[7] + dz * m[8] - G.z, far = Math.hypot(x, z);
    yaw = Math.atan2(x, -z); el = Math.atan2(y, far) + (B && B !== FIST ? 0 : 9.81 * far / (2 * SPEED * SPEED)); G.far = Math.hypot(far, y);      // (a little high: the shell drops on its way)
  }
  // over the back deck it cannot dip
  const low = B ? B.down : Math.abs(G.yaw) > 2.1 ? -0.01 : DOWN, turn = B ? B.turn : TRAVERSE, tip = B ? B.tip : ELEVATE, wants = yaw; if (B && B.side) { G.off = Math.abs(yaw) > B.side + 0.05 || el < B.down - 0.05 || el > B.up + 0.05; yaw = Math.abs(yaw) > B.side + 0.9 ? 0 : clamp(yaw, -B.side, B.side); } const dy = B && B.side ? yaw - G.yaw : turnTo(yaw - G.yaw), want = clamp(el, low, B ? B.up : UP), de = want - G.el;
  G.yaw = turnTo(G.yaw + clamp(dy, -turn * dt, turn * dt)); G.el += clamp(de, -tip * dt, tip * dt); if (G.el < low) G.el = Math.min(low, G.el + tip * 2 * dt); if (G.tap > 0) G.tap = Math.max(0, G.tap - dt);
  if (G.kick > 0) G.kick = Math.max(0, G.kick - KICK * dt / 0.55 * (0.35 + G.kick / KICK)); if (G.load > 0) G.load = Math.max(0, G.load - dt);
  if (B === BEAMS) { if (G.back > 0) G.back = Math.max(0, G.back - dt * 0.5); const up = G.aim ? clamp(lob([p[0], p[1] + B.y - veh.cgH, p[2]], G.aim).el, B.down, 0.8) : 0; G.lob = (G.lob || 0) + clamp(up - (G.lob || 0), -tip * dt, tip * dt); }      // (the launcher is tipped for the arc, not at the point)
  return Math.hypot(turnTo(wants - G.yaw), el - G.el);
}
// (The gun under the chin does not tip, so its beam leaves it at an angle.)
// One of a walker's muzzles, the same six numbers as `muzzle`. They sit to either side of the cab, so each looks in a little, at the point the middle of the view is on.
function beam(veh, [side, up, ahead], out, tip = veh.gun.el) {
  const G = veh.gun, m = veh.m, p = veh.p, c = Math.cos(tip), e = Math.sin(tip), c0 = Math.cos(G.el), e0 = Math.sin(G.el), s = Math.sin(G.yaw), k = Math.cos(G.yaw), far = clamp(G.far || 60, 5, 600), h = BEAMS.z - c * ahead + e * up, x = side * k - h * s, y = BEAMS.y - veh.cgH + e * ahead + c * up, z = G.z + side * s + h * k, dx = s * c0 * far - x, dy = BEAMS.y - veh.cgH + e0 * far - y, dz = G.z - k * c0 * far - z, L = Math.hypot(dx, dy, dz) || 1;
  for (let i = 0; i < 3; i++) { out[i] = p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z; out[3 + i] = (m[i] * dx + m[3 + i] * dy + m[6 + i] * dz) / L; } return out;
}
// Where the barrel ends and which way it points, in the world: out = [x, y, z, dx, dy, dz]
export function muzzle(veh, out = []) {
  if (veh.rig.beams) return beam(veh, BEAMS.heavy, out, 0);
  if (chinned(veh)) { const G = veh.gun, m = veh.m, p = veh.p, c = Math.cos(G.el), dx = Math.sin(G.yaw) * c, dy = Math.sin(G.el), dz = -Math.cos(G.yaw) * c, x = dx * CHIN.long, y = CHIN.y - veh.cgH + dy * CHIN.long, z = CHIN.z + dz * CHIN.long; for (let i = 0; i < 3; i++) { out[i] = p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z; out[3 + i] = m[i] * dx + m[3 + i] * dy + m[6 + i] * dz; } return out; }
  if (veh.rig.bot) return fisted(veh, out);
  const G = veh.gun, m = veh.m, p = veh.p, c = Math.cos(G.el), dx = Math.sin(G.yaw) * c, dy = Math.sin(G.el), dz = -Math.cos(G.yaw) * c, L = 4.79, a = -1.12, x = Math.sin(G.yaw) * -a + dx * L, y = PIVOT_Y - veh.cgH + dy * L, z = G.z + Math.cos(G.yaw) * a + dz * L;
  for (let i = 0; i < 3; i++) { out[i] = p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z; out[3 + i] = m[i] * dx + m[3 + i] * dy + m[6 + i] * dz; } return out;
}
// The machine gun beside it, which looks wherever the barrel does: the same six numbers. It is sent at the point the shell would reach.
export function coax(veh, out = []) {
  const G = veh.gun, m = veh.m, p = veh.p, c = Math.cos(G.el), s = Math.sin(G.yaw), k = Math.cos(G.yaw), a = -1.12, x = s * -a + k * 0.28 + s * c * 0.8, y = PIVOT_Y - veh.cgH + 0.03 + Math.sin(G.el) * 0.8, z = G.z + k * a + s * 0.28 - k * c * 0.8;
  for (let i = 0; i < 3; i++) out[i] = p[i] + m[i] * x + m[3 + i] * y + m[6 + i] * z; const q = lies(veh); let L = 0; for (let i = 0; i < 3; i++) { out[3 + i] = q[i] - out[i]; L += out[3 + i] ** 2; } L = Math.sqrt(L) || 1; for (let i = 3; i < 6; i++) out[i] /= L; return out;
}
// Where a round fired from the barrel now would pass, as far out as the point it is aimed at.
export function lies(veh) { if (veh.rig.beams || chinned(veh)) { const o = muzzle(veh, []), A = veh.gun.aim, L = A ? clamp(Math.hypot(A[0] - o[0], A[1] - o[1], A[2] - o[2]), 5, RANGE) : 150; return [0, 1, 2].map(i => o[i] + o[3 + i] * L); } const G = veh.gun, o = muzzle(veh, []), A = G.aim, L = A ? clamp(Math.hypot(A[0] - o[0], A[1] - o[1], A[2] - o[2]), 8, RANGE) : 150, T = L / SPEED; return [o[0] + o[3] * L, o[1] + o[4] * L - 4.905 * T * T, o[2] + o[5] * L]; }

// ---- weapons on a car: they turn on their mounts toward the middle of the view, as far as SWING to either side of the nose
export const SWING = 1.05; const NOD = [-0.26, 0.5], SWIFT = 5;      // rad, rad, rad/s
// Where a car's weapons point is on the car, `veh.sight`: { yaw right of the nose, el up, far: how far off the point is, aim: that point, off: it is out of their reach }.
// A rig without one (a computer's, in the derby) shoots straight ahead.
export function swing(veh, aim, dt) {
  const S = veh.sight || (veh.sight = { yaw: 0, el: 0, far: 60, aim: null, off: false }), m = veh.m; S.aim = aim; let yaw = 0, el = 0;
  if (aim) { const o = nose(veh), dx = aim[0] - o[0], dy = aim[1] - o[1], dz = aim[2] - o[2], x = dx * m[0] + dy * m[1] + dz * m[2], y = dx * m[3] + dy * m[4] + dz * m[5], z = dx * m[6] + dy * m[7] + dz * m[8]; yaw = Math.atan2(x, -z); el = Math.atan2(y, Math.hypot(x, z)); S.far = clamp(Math.hypot(x, y, z), 6, 400); }
  const a = clamp(yaw, -SWING, SWING), b = clamp(el, NOD[0], NOD[1]); S.off = Math.abs(a - yaw) + Math.abs(b - el) > 0.03; S.yaw += clamp(a - S.yaw, -SWIFT * dt, SWIFT * dt); S.el += clamp(b - S.el, -SWIFT * dt, SWIFT * dt); return S;
}
const spot = (v, x, y, z) => { const m = v.m, p = v.p; y -= v.cgH; return [p[0] + m[0] * x + m[3] * y + m[6] * z, p[1] + m[1] * x + m[4] * y + m[7] * z, p[2] + m[2] * x + m[5] * y + m[8] * z]; }, nose = v => spot(v, 0, 0.6, v.noseZ - 0.3);
// The point they are all on.
export function pointed(veh) { const S = veh.sight, m = veh.m, o = nose(veh), c = S ? Math.cos(S.el) : 1, x = S ? Math.sin(S.yaw) * c : 0, y = S ? Math.sin(S.el) : 0, z = S ? -Math.cos(S.yaw) * c : -1, L = S ? S.far : 60; return [0, 1, 2].map(i => o[i] + (m[i] * x + m[3 + i] * y + m[6 + i] * z) * L); }
// The guns that fire a stream. every: seconds between volleys · bit: what tells friends online that it is firing (js/remote.js) · shove: kg m/s a round lands · at: the muzzles, x and height · turn: they fire one after the other, not together
const LIGHT = 0.63;      // a light cannon's round bursts every time, five a second, not every other pair of 12: together they shove a rig as hard as before
export const STREAM = {
  guns: { every: 0.11, bit: 1, kind: "gun", shove: 45, at: v => v.rig.pod ? [[0.3, 0.38], [-0.3, 0.38]] : [[0.5, 0.455], [-0.5, 0.455]] },
  minis: { every: 0.03, bit: 2, kind: "mini", shove: 20, tracer: 0.3, at: () => [1, -1, 1, -1].map(s => [s * 0.49 + (R() - 0.5) * 0.06, 0.6 + (R() - 0.5) * 0.06]) },      // about 130 rounds a second between them, six barrels a side
  // ("Cannons should fire slower than the machine gun because they hit harder": five a second, one barrel and then the other, and every round bursts)
  cannons: { every: 0.2, turn: true, bit: 4, kind: "cannon", shove: 400, heavy: true, at: v => v.rig.pod ? [[0.3, 0.5], [-0.3, 0.5]] : [[0.22, 0.62], [-0.22, 0.62]] },
  coax: { every: 0.085, bit: 8, kind: "gun", shove: 45 },
  lasers: { every: 0.2, turn: true, bit: 32, kind: "cannon", share: LASER, shove: 400, beam: true, from: v => BEAMS.light.map(q => beam(v, q, [])) },      // (the cannons' rate, one barrel and then the other; `share`: of what one of their rounds does)
  // the helicopter's: 625 rounds a minute, each of which bursts where it lands, and two rockets every half a second and a bit
  chin: { every: 0.096, bit: 16, kind: "chin", shove: 110, heavy: true, from: v => [muzzle(v)] },
  hydra: { every: 0.55, bit: 256, kind: "hydra", shove: 0, rocket: true },
  // the space ranger's, from his forearm (js/ranger-play.js): a short blue-green pulse. hero: a man fires it, so its flash is a small one
  wrist: { every: 0.17, bit: 512, kind: "wrist", shove: 90, beam: true, hero: true, from: v => [wrist(v)] },
};
export const LAUNCH = 64;      // beside the bits of STREAM: how many rockets have left the rails, 0 to 3 and round again (LAUNCH times that). A count, so a friend whose reports are few still sees each one go
// Is a point inside a rig (its box, grown by `more`)?
export function inside(v, x, y, z, more = 0.1) {
  const m = v.m, dx = x - v.p[0], dy = y - v.p[1], dz = z - v.p[2], X = dx * m[0] + dy * m[1] + dz * m[2], Y = dx * m[3] + dy * m[4] + dz * m[5], Z = dx * m[6] + dy * m[7] + dz * m[8];
  return Math.abs(X) < v.rig.w / 2 + more && Y > -v.cgH - more && Y < v.rig.roof - v.cgH + more && Z > v.noseZ - more && Z < v.tailZ + more ? [X, Y, Z] : null;
}

// A ball of fire, seen from anywhere: bright in the middle, lumpy, and gone before its edge.
function fireball(seed) {
  const N = 64, a = new Uint8Array(N * N * 4), lump = (t, q) => Math.sin(t * 3 + seed * 2 + q * 4) * 0.12 + Math.sin(t * 7 - seed + q * 9) * 0.08 + Math.sin(t * 13 + seed * 5) * 0.04;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, q = Math.hypot(x, y), e = clamp(1 - q / (0.8 + lump(Math.atan2(y, x), q)), 0, 1), v = 255 * e * e * (3 - 2 * e), k = (j * N + i) * 4; a[k] = v; a[k + 1] = v * (0.55 + 0.45 * e); a[k + 2] = v * (0.25 + 0.75 * e * e); a[k + 3] = 255; }
  const t = new THREE.DataTexture(a, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// A gun going off: white in the middle, with ragged tongues out to the sides. In its own colours, not added to what is behind: it has to show against a bright desert.
function star(seed, green, blue) {
  const N = 64, a = new Uint8Array(N * N * 4), n = 5 + seed % 3; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, q = Math.hypot(x, y), t = Math.atan2(y, x), k = 0.4 + 0.52 * Math.pow(0.5 + 0.5 * Math.cos(t * n + seed), 3) * (0.75 + 0.25 * Math.sin(t * 2 + seed * 3)), e = clamp((k - q) / (k * 0.75), 0, 1), hot = e * e, c = (j * N + i) * 4;
    a[c] = green ? 60 + 195 * hot : 255; a[c + 1] = green ? 255 : 120 + 130 * Math.sqrt(hot); a[c + 2] = blue ? 255 : green ? 80 + 170 * hot : 30 + 200 * hot; a[c + 3] = 255 * Math.min(1, e * 1.7); }
  const t = new THREE.DataTexture(a, N, N); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// The light of it on the air round the muzzle: soft and wide, so that from behind it stands out past the rig's own body when the muzzle itself is out of sight.
function halo(green, blue) {
  const N = 32, a = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = Math.min(1, Math.hypot((i + 0.5) / N * 2 - 1, (j + 0.5) / N * 2 - 1)), e = 1 - q, c = (j * N + i) * 4; a[c] = green ? 90 : 255; a[c + 1] = green ? 255 : 170 + 60 * e; a[c + 2] = blue ? 250 : green ? 120 : 60 + 90 * e; a[c + 3] = 255 * e; }
  const t = new THREE.DataTexture(a, N, N); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const HALO = 2, WIDE = 2.4;      // how far that light reaches, m, at the least; and by half the rig's own width, so that a wide one does not hide it
const CALM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, SPARK = { mini: 0.5, gun: 0.55, cannon: 0.85 };      // how far a gun's flash reaches from its muzzle, m (any other kind: 0.7)

export class Cannon {
  constructor(game) {
    this.sparks = []; this.stars = [0, 1, 2].map(k => [1, 2, 3].map(q => star(q, k, k > 1))); this.halos = [halo(false), halo(true), halo(true, true)];
    this.g = game; this.tracers = []; this.idle = []; this.mg = { left: 0, t: 0 }; this.shells = []; this.nades = []; this.sent = []; this.craters = []; this.rings = []; this.told = 0; this.v = new THREE.Vector3(); this.crack = 0;
    const mat = o => new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });
    this.geo = { shell: new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8).rotateX(Math.PI / 2), trail: new THREE.CylinderGeometry(0.09, 0.012, 1, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5), ring: new THREE.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), beam: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5) };
    this.mat = { shell: new THREE.MeshBasicMaterial({ color: 0xffe7b0, fog: false }), trail: mat({ color: 0xff8a2a, opacity: 0.75 }), tracer: mat({ color: 0xffc060, opacity: 0.85 }), green: mat({ color: 0x1dff3c, opacity: 0.55, blending: THREE.NormalBlending, toneMapped: false }), greenCore: mat({ color: 0xc8ffd0, opacity: 0.95, blending: THREE.NormalBlending, toneMapped: false }), cyan: mat({ color: 0x14d8ff, opacity: 0.6, blending: THREE.NormalBlending, toneMapped: false }), cyanCore: mat({ color: 0xd6fbff, opacity: 0.95, blending: THREE.NormalBlending, toneMapped: false }), ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }) };
    this.fires = [0, 1, 2].map(fireball);      // three soft, lumpy balls of fire, the same for every shot
    this.scorch = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.flashes = []; this.light = game.settings.quality === "low" || !(game.rig.cannon || game.rig.jet || game.rig.bond || game.rig.morph) ? null : new THREE.PointLight(0xffb060, 0, 60, 1.6); if (this.light) game.scene.add(this.light);
    this.salvo = { left: 0, t: 0, n: 0 }; this.darts = []; this.light2 = chinned(game.veh) ? { id: "chin", mag: "chin" } : game.rig.beams ? { id: "lasers", mag: "cannons" } : { id: "coax", mag: "coax" }; this.beams = []; if (this.mine) this._ui();
  }
  get wait() { const H = this.g.heat; return H ? H.reload : RELOAD; }      // (a small pit: the derby gives the others longer between rounds)
  get mine() { return !!(this.g.veh.rig.cannon && this.g.veh.gun); }

  // ---------------------------------------------------------------- the driver's side: the keys and the two marks on the view (js/crosshair.js)
  _ui() {
    const g = this.g, G = () => g.veh.gun, B = g.rig.beams, fly = chinned(g.veh), T = () => g.veh.tool;
    this.sight = new Crosshair(g, g.rig.bot ? [
      { id: "shell", name: "Cannon", title: "Fire the cannon on the right arm", press: () => this.press(), state: () => { const w = G() ? G().load : 0; return { wait: w > 0, text: w > 0 ? Math.ceil(w) + "s" : "ready", fill: 1 - w / this.wait }; } },
      { id: "punch", name: "Punch", title: "Punch whoever is in front", press: () => this._fist("punch"), state: () => ({}) },
      { id: "grab", name: "Grab", title: "Pick up a rig in reach, and then throw it", press: () => this._fist("scoop"), state: () => { const t = T(), on = t && t.mode === "hold", near = t && !t.busy && this.reach; return { name: on ? "Throw" : "Grab", text: on ? "holding" : near ? "in reach" : "no one", wait: !on && !near, fill: on ? Math.max(0, 1 - t.t / 5) : 1 }; } },
    ] : fly ? [
      { id: "hydra", name: "Rockets", mag: true, title: "Fire rockets, two at a time, for as long as it is held", press: () => this.ripple(), state: () => counter(g.veh, "hydra") },
      { id: "chin", name: "Chin gun", mag: true, title: "Fire the 30 mm gun under the nose, for as long as it is held", press: () => this.rattle(), state: () => counter(g.veh, "chin") },
    ] : [
      { id: "shell", name: B ? "Heavy" : "Cannon", title: B ? "Fire the heavy red laser" : "Fire the cannon", press: () => this.press(), state: () => { const w = G() ? G().load : 0; return { wait: w > 0, text: w > 0 ? Math.ceil(w) + "s" : "ready", fill: 1 - w / this.wait }; } },
      { id: this.light2.id, name: B ? "Lasers" : "Guns", mag: true, title: B ? "Fire the twin green lasers, for as long as it is held" : "Fire the machine gun beside the cannon, for as long as it is held", press: () => this.rattle(), state: () => counter(g.veh, this.light2.mag) },
      ...(B ? [{ id: "rocket", name: "Grenade", title: "Fire the grenade launcher", press: () => this.toss(), state: () => this._tossed() }] : []),
    ]);
    this.key = this.sight.list[0].key; this.want = this.sight.want; this.lay = this.sight.lay;
  }
  // The Coppersmith stands up or folds down (js/coppersmith.js): with the arms come their keys.
  form(bot) { this.mg.left = 0; if (bot && !this.sight) this._ui(); else if (!bot && this.sight) { this.sight.dispose(); this.sight = null; } }
  _fist(what) { const g = this.g, t = g.veh.tool; if (!t || g.paused || g.done || g.busy > 0 || g.veh.form && g.veh.form.k !== g.veh.form.to) return; const D = (g.derby || g.harm || {}).me; if (D && D.dmg && D.dmg.dead || g.derby && g.derby.state !== "run") return; if (!t[what]() && t.wait > 0.3) g.sound.click(); }
  // In the middle of the change, or with both hands full: it cannot shoot.
  _busy(v) { return !!(v.form && v.form.k !== v.form.to || v.tool && v.tool.handsFull); }
  // The machine gun: for as long as its key is held, until its magazine is empty.
  rattle() {
    const g = this.g, mg = this.mg; if (!this.mine || mg.left > 0) return; if (!loaded(g.veh, this.light2.mag)) return g.sound.click(); if (g.derby && !g.derby.arm("guns") || g.harm && !g.harm.may("guns")) return; mg.left = 0.2; mg.t = 0; if (!this.said) { this.said = 1; g.hud.say(g.rig.beams ? "Hold it to keep firing. All three weapons aim together." : chinned(g.veh) ? "Hold it to keep firing. The gun turns to the ring, the rockets go where the nose does." : "Hold it to keep firing. It aims with the cannon.", 3.5); }
  }
  // Rockets, for as long as the key is held and there are any.
  ripple() { const g = this.g, S = this.salvo; if (!this.mine || S.left > 0) return; if (!loaded(g.veh, "hydra")) return g.sound.click(); if (g.derby && !g.derby.arm("guns") || g.harm && !g.harm.may("guns")) return; S.left = 0.2; }
  // One from each side, at the point the gun is on. Any helicopter's: a friend's and a computer's too.
  _pair(by) {
    const g = this.g, G = arm(by), m = by.m, n = by.pod = ((by.pod || 0) + 1) % 2, yaw = clamp(G.yaw, -POD_SWING, POD_SWING), el = clamp(G.el, -1.05, 0.35), c = Math.cos(el), f = [0, 1, 2].map(i => Math.sin(yaw) * c * m[i] + Math.sin(el) * m[3 + i] - Math.cos(yaw) * c * m[6 + i]), far = clamp(G.far || 60, 14, 400), nose0 = spot(by, 0, CHIN.y, CHIN.z), T = nose0.map((q, i) => q + f[i] * far);
    for (const s of [-1, 1]) {
      const q = PODS[n], a = spot(by, q[0] * s, q[1], q[2]), d = [0, 1, 2].map(i => T[i] - a[i]), L = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) d[i] = d[i] / L + (R() - 0.5) * 0.022;
      const r = new Rocket(g.scene, g.parts, a, d, leaves(by.fwdSpeed || 0) + 18, true); this.darts.push({ r, by }); this._fire([[a[0] + d[0] * 0.2, a[1] + d[1] * 0.2, a[2] + d[2] * 0.2, 0.6, 0xffb060]], 0.1, 0.6, 1.2);
    }
    this._whoosh(by.p); by.v[0] -= f[0] * 0.05; by.v[2] -= f[2] * 0.05; if (by === g.veh) { g.feel.tap(0.35); if (g.input.pads) g.input.pads.pulse(0.4, 110); }
  }
  // A rocket leaving: a hiss that falls away.
  _whoosh(p) { const s = this.g.sound, c = s.ctx; if (!c || !s.master || this.g.paused) return; const q = this.g.camera.position, k = 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 35), t = c.currentTime; if (!this.nb || this.nc !== c) this._noise(c); const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; f.type = "bandpass"; f.Q.value = 0.7; f.frequency.setValueAtTime(2300, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.5); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * k + 0.0002, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55); n.connect(f); f.connect(g); g.connect(s.master); n.start(t, R()); n.stop(t + 0.6); }
  _darts(dt) {
    const g = this.g; for (let i = this.darts.length - 1; i >= 0; i--) {
      const { r, by } = this.darts[i], a = [...r.p], d = r.d; r.step(dt); const L = Math.hypot(r.p[0] - a[0], r.p[1] - a[1], r.p[2] - a[2]), h = this.trace(by, a, d, L + 0.3); if (h && h.t > L + 0.3) continue; if (!h && r.t < 5) continue;
      r.end(); this.darts.splice(i, 1); if (!h) continue; const D = g.derby || g.harm, p = h.p; if (D) D.burst("hydra", by, p[0], p[1], p[2], h.veh ? h : null); this.burst(p, { by, dir: d, veh: h.veh, at: h.at, size: 0.3 }); if (by === g.veh && Math.hypot(g.veh.p[0] - p[0], g.veh.p[2] - p[2]) < 40) g.feel.tap(0.4);
    }
  }
  press() {
    const g = this.g, v = g.veh; if (!this.mine || g.paused || g.done || g.busy > 0 || g.race && g.race.holding) return;
    if (this._busy(v)) return g.sound.click();
    if (g.derby && !(v.gun.load > 0) && !g.derby.arm("shell")) return;      // the derby has its own say: weapons off, knocked out, not started yet
    if (g.harm && !g.harm.may("shell")) return;
    if (v.gun.load > 0) { g.sound.click(); return; }
    if (this.fire(v, g.model, null) && !this.told) { this.told = 1; if (!g.kid) g.hud.tip(v.rig.beams ? "Slide a finger on the view to aim: the cab follows. Sliding on the fire key aims too." : "On the way! Slide a finger on the view to aim: " + (v.rig.bot ? "the arm" : "the turret") + " follows. Sliding on the fire key aims too.", 4); }
  }
  // The grenade launcher: two in the air at the most, and in a derby the rocket's wait.
  _tossed() { const H = this.g.heat, left = H && H.left ? H.left("rocket") : 0; return left > 0 ? { wait: true, text: Math.ceil(left) + "s", fill: 1 - left / H.wait("rocket") } : this.nades.filter(q => q.by === this.g.veh).length < 2 ? {} : { wait: true, text: "wait", fill: 0 }; }
  toss() {
    const g = this.g, v = g.veh; if (!this.mine || g.paused || g.done || g.busy > 0) return; if (this._tossed().wait) return g.sound.click(); if (g.derby && !g.derby.arm("rocket") || g.harm && !g.harm.may("rocket")) return;
    this.lob(v); v.launched = ((v.launched || 0) + 1) % 4;
  }
  // One grenade, from any walker's launcher, at the point it is aimed at (and a little ahead of a rig that is moving). A friend's or a computer's too.
  // to: where a friend says theirs was thrown at. Without it (another player's in a derby) it goes for the rig they point at, else 60 m along the barrel.
  lob(veh, to = null) {
    const g = this.g, G = arm(veh), o = beam(veh, BEAMS.launch, [], G.lob || 0), m = veh.m, A = to || G.aim || this._pointedAt(veh), far = clamp(G.far || 60, 5, 600), T = A ? [A[0], A[1], A[2]] : [0, 1, 2].map(i => veh.p[i] + (Math.sin(G.yaw) * m[i] - Math.cos(G.yaw) * m[6 + i]) * far * Math.cos(G.el) + m[3 + i] * (Math.sin(G.el) * far + BEAMS.y - veh.cgH)), who = A && A[3];
    let q = lob(o, T); if (who) { T[0] += who.v[0] * q.t; T[2] += who.v[2] * q.t; q = lob(o, T); } if (veh === g.veh) G.thrown = T; const n = new Grenade(g.scene, g.parts, o, q.d.map(k => k * THROW), veh); this.nades.push(n); G.back = 0.16;
    this._fire([[o[0] + q.d[0] * 0.15, o[1] + q.d[1] * 0.15, o[2] + q.d[2] * 0.15, 0.7, 0xffb060]], 0.12, 0.6, 1.2); this._thump(o); veh.v[0] -= q.d[0] * 0.25; veh.v[2] -= q.d[2] * 0.25; if (veh === g.veh) { g.feel.tap(0.55, true); if (g.input.pads) g.input.pads.pulse(0.55, 140); } return n;
  }
  _pointedAt(veh) {
    const G = veh.gun, m = veh.m, x = Math.sin(G.yaw) * m[0] - Math.cos(G.yaw) * m[6], z = Math.sin(G.yaw) * m[2] - Math.cos(G.yaw) * m[8]; let best = null, off = 0.12;
    for (const o of this.targets(veh)) { const dx = o.p[0] - veh.p[0], dz = o.p[2] - veh.p[2], a = Math.abs(Math.atan2(x * dz - z * dx, x * dx + z * dz)); if (a < off) { off = a; best = o; } } return best && [best.p[0], best.p[1], best.p[2], best];
  }
  _thump(p) { const s = this.g.sound, c = s.ctx; if (!c || !s.master || this.g.paused) return; const q = this.g.camera.position, k = 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 35), t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.16); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * k + 0.0002, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(g); g.connect(s.master); o.start(t); o.stop(t + 0.3); this._tap(p); }
  _nades(dt) {
    const g = this.g; for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i], was = [...n.p]; n.t += dt; const e = this._fly(n, dt); if (!e && n.t < 9) { n.draw(was); continue; }
      n.end(); this.nades.splice(i, 1); if (!e) continue; const L = Math.hypot(...n.v) || 1, dir = n.v.map(k => k / L), D = g.derby || g.harm, p = e.p;
      if (D) D.burst("rocket", n.by, p[0], p[1], p[2]); this.burst(p, { by: n.by, dir, veh: e.veh, at: e.at }); const v = g.veh; if (n.by === v && Math.hypot(v.p[0] - p[0], v.p[1] - p[1], v.p[2] - p[2]) < 60) { g.feel.tap(1, true); if (g.input.pads) g.input.pads.pulse(1, 260); }
    }
  }
  // The point the middle of the view is on: the ground, or a rig close to that line.
  look(cam) {
    if (this.g.kid) return this.g.kid.aim(this.mine ? 2.4 : 1);      // (Kid controls aim for the child)
    const g = this.g, v = g.veh, d = this.v.set(0, 0.24, 0.5).unproject(cam).sub(cam.position).normalize(), c = cam.position, w = g.world, skip = Math.hypot(c.x - v.p[0], c.y - v.p[1], c.z - v.p[2]) + 5; let best = null, off = ASSIST;
    for (const o of this.targets(v)) { const x = o.p[0] - c.x, y = o.p[1] - c.y, z = o.p[2] - c.z, L = Math.hypot(x, y, z); if (L > 320 || L < skip || hidden(w, v.p[0], v.p[2], o.p[0], o.p[2], v)) continue; const a = Math.acos(clamp((x * d.x + y * d.y + z * d.z) / L, -1, 1)) - 1.2 / L; if (a < off) { off = a; best = o; } }
    if (best) return [best.p[0], best.p[1], best.p[2], best];
    for (let t = skip, s = 1.5; t < 700; t += s, s = Math.min(8, s * 1.05)) { const x = c.x + d.x * t, y = c.y + d.y * t, z = c.z + d.z * t; if (y < w.height(x, z)) return [x, w.height(x, z), z, null]; }
    return [c.x + d.x * 500, c.y + d.y * 500, c.z + d.z * 500, null];
  }
  // every other rig there is to hit: the ones that are drawn, a race's, a derby's
  targets(me) {
    const g = this.g, o = [], add = v => { if (v && v !== me && v.rig && o.indexOf(v) < 0) o.push(v); }; if (!(g.derby && g.derby.watch)) add(g.veh); for (const r of g.rigs()) if (!g.net || r.seen || r.isJob) add(r.veh);
    if (g.race && g.race.cars) for (const c of g.race.cars) add(c.veh); if (g.derby && g.derby.cars) for (const c of g.derby.cars) if (c) add(c.veh); if (g.brawl) for (const v of g.brawl.vehs) add(v); if (g.heist) for (const v of g.heist.targets) add(v); if (g.hunted) for (const v of g.hunted.targets) add(v); return o;
  }

  // ---------------------------------------------------------------- a round
  // Fire a rig's gun, now. veh: whose; model: what draws it (unused so far); at: a point to send the round to, or null for wherever the barrel
  // points. Any rig with a gun can be handed in, each with its own time to load. Returns false while it is still being loaded.
  fire(veh, model, at = null) {
    const G = arm(veh); if (G.load > 0 || this._busy(veh)) return false;
    const o = muzzle(veh, []), d = [o[3], o[4], o[5]];
    if (veh.rig.beams) { if (at) { const L = Math.hypot(at[0] - o[0], at[1] - o[1], at[2] - o[2]) || 1; for (let i = 0; i < 3; i++) d[i] = (at[i] - o[i]) / L; } G.load = G.full = this.wait; G.kick = 0.24; G.n = (G.n + 1) % 1000; const h = this.trace(veh, o, d, RANGE); G.hit = h ? h.p : [0, 1, 2].map(i => o[i] + d[i] * RANGE); this._beam(veh, o, d, G.hit, h); return true; }
    if (at) { const x = at[0] - o[0], y = at[1] - o[1], z = at[2] - o[2], L = Math.hypot(x, y, z) || 1, up = 9.81 * L / (2 * SPEED * SPEED); d[0] = x / L; d[1] = y / L + up; d[2] = z / L; const q = Math.hypot(...d); d[0] /= q; d[1] /= q; d[2] /= q; }
    G.load = this.wait; G.kick = KICK; G.n = (G.n + 1) % 1000; const s = this._shell(veh, o, d); G.hit = this._trace(s);
    this._flash(veh, o, d); this._recoil(veh, d); return true;
  }
  // Someone else's round, seen from here: it goes from where their barrel is to where they say it lands.
  theirs(veh, hit) {
    if (veh.rig.beams) { const o = muzzle(arm(veh) && veh, []), L = Math.hypot(hit[0] - o[0], hit[1] - o[1], hit[2] - o[2]) || 1, d = [0, 1, 2].map(i => (hit[i] - o[i]) / L); veh.gun.kick = 0.24; veh.gun.load = veh.gun.full = RELOAD; return this._beam(veh, o, d, hit, L > RANGE - 5 ? null : this._at(veh, hit)); }
    arm(veh); const o = muzzle(veh, []), x = hit[0] - o[0], y = hit[1] - o[1], z = hit[2] - o[2], L = Math.hypot(x, y, z) || 1, d = [x / L, y / L + 9.81 * L / (2 * SPEED * SPEED), z / L]; veh.gun.kick = KICK; veh.gun.load = RELOAD;
    const s = this._shell(veh, o, d); s.end = hit; s.t = L / SPEED; this._flash(veh, o, d);
  }
  // What is at a point somebody else's round is said to have come down on.
  _at(by, p) {
    let veh = null, at = null; for (const o of this.targets(by)) { const q = inside(o, p[0], p[1], p[2], 0.5); if (q) { veh = o; at = q; } } const w = this.g.world, gy = w.height(p[0], p[2]); return { p, veh, at, water: !veh && p[1] > gy + 0.25 && w.waterDepth(p[0], p[2], gy) > 0.3 };
  }
  // The heavy laser, from o along d to `end`, there at once: a thick red beam that thins out and is gone, and at its far end what a tank's round does. h: what it struck, or null
  _beam(veh, o, d, end, h) {
    const g = this.g, L = Math.hypot(end[0] - o[0], end[1] - o[1], end[2] - o[2]), m = new THREE.Group(), look = (r, color, opacity) => { const q = new THREE.Mesh(this.geo.beam, new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); q.scale.set(r, r, L); q.userData = { r, o: opacity }; q.renderOrder = 8; m.add(q); };
    look(0.6, 0xff1408, 0.2); look(0.34, 0xff0a04, 0.6); look(0.14, 0xffd2c4, 1); m.children.forEach((q, i) => { q.renderOrder = 8 + i; }); m.position.set(o[0], o[1], o[2]); m.lookAt(end[0], end[1], end[2]); g.scene.add(m); this.beams.push({ m, t: 0.42, T: 0.42 });
    this._fire([[o[0] + d[0] * 0.2, o[1] + d[1] * 0.2, o[2] + d[2] * 0.2, 1.5, 0xff2a14], [o[0] + d[0] * 0.3, o[1] + d[1] * 0.3, o[2] + d[2] * 0.3, 0.7, 0xffc8b8]], 0.22, 0.6, 1.2); if (this.light) { this.light.position.set(o[0], o[1], o[2]); this.light.intensity = 300; }
    const j = 0.5; for (let i = 0; i < 3; i++) veh.v[i] -= i === 1 ? 0 : d[i] * j; veh.w[0] -= d[2] * 0.25; veh.w[2] += d[0] * 0.25; if (veh === g.veh) { g.feel.tap(1, true); if (g.input.pads) g.input.pads.pulse(1, 260); }
    this._zap(o, true); if (!h) return; const k = this.scale();
    for (let i = 0; i < 26 * k; i++) { const a = R() * 6.283, e = R() * 1.5, q = 5 + R() * 12; g.parts.emit(h.p[0], h.p[1] + 0.2, h.p[2], Math.cos(a) * Math.cos(e) * q, Math.sin(e) * q, Math.sin(a) * Math.cos(e) * q, 1, 0.16 + R() * 0.3, 0.08, 1, 0.07 + R() * 0.09, 0.5 + R() * 0.7, 9.8, 0.2); }      // (what it melts flies off)
    this._land({ by: veh, v: [d[0] * SPEED, d[1] * SPEED, d[2] * SPEED] }, h);
  }
  // A laser going off: a falling note, short and thin for the light pair, long with a growl under it for the heavy one.
  _zap(p, big) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || this.g.paused) return; const q = this.g.camera.position, G = 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 35), t = c.currentTime, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = big ? 2600 : 5200; f.connect(s.master);
    for (const [type, a, b, len, gain] of big ? [["sawtooth", 1500, 70, 0.5, 0.34], ["square", 760, 42, 0.6, 0.2], ["sine", 120, 30, 0.7, 0.9]] : [["sawtooth", 2700 + R() * 200, 340, 0.12, 0.13], ["sine", 1500, 220, 0.13, 0.2]]) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * G + 0.0002, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(f); o.start(t); o.stop(t + len + 0.03); }
  }
  _shell(by, o, d) {
    const m = new THREE.Group(), body = new THREE.Mesh(this.geo.shell, this.mat.shell), tail = new THREE.Mesh(this.geo.trail, this.mat.trail); tail.scale.z = 0.1; m.add(body, tail); m.position.set(o[0], o[1], o[2]); this.g.scene.add(m);
    const s = { by, m, tail, p: [o[0], o[1], o[2]], v: [d[0] * SPEED, d[1] * SPEED, d[2] * SPEED], t: RANGE / SPEED, far: 0, end: null }; this.shells.push(s); return s;
  }
  // Move a shell on by h seconds in steps short enough to miss nothing. Returns what stopped it: { p, veh, at } or null.
  _fly(s, h) {
    const w = this.g.world, city = this.g.city, g1 = this.g.ruin, n = Math.max(1, Math.ceil(h * SPEED / 2.2)), k = h / n, list = this.targets(s.by);
    for (let i = 0; i < n; i++) {
      const a = [s.p[0], s.p[1], s.p[2]]; s.v[1] -= 9.81 * k; for (let j = 0; j < 3; j++) s.p[j] += s.v[j] * k; s.far += SPEED * k; const [x, y, z] = s.p;
      for (const o of list) if (Math.abs(o.p[0] - x) < 8 && Math.abs(o.p[2] - z) < 8) for (const u of [0.25, 0.5, 0.75, 1]) { const q = [a[0] + (x - a[0]) * u, a[1] + (y - a[1]) * u, a[2] + (z - a[2]) * u], at = inside(o, q[0], q[1], q[2]); if (at) return { p: q, veh: o, at }; }
      if (g1) { const l = Math.hypot(x - a[0], y - a[1], z - a[2]), q = l > 1e-3 && g1.along(a, [(x - a[0]) / l, (y - a[1]) / l, (z - a[2]) / l], l); if (q) return { p: [a[0] + (x - a[0]) * q.t / l, a[1] + (y - a[1]) * q.t / l, a[2] + (z - a[2]) * q.t / l], veh: null }; }      // a trunk, a post, a parked car
      if (city && city.sight(a[0], a[2], x, z, y) < 1) return { p: a, veh: null };
      const g = w.height(x, z); if (y < g) { let lo = 0, hi = 1; for (let q = 0; q < 6; q++) { const u = (lo + hi) / 2, X = a[0] + (x - a[0]) * u, Z = a[2] + (z - a[2]) * u; if (a[1] + (y - a[1]) * u < w.height(X, Z)) hi = u; else lo = u; } const X = a[0] + (x - a[0]) * hi, Z = a[2] + (z - a[2]) * hi; return { p: [X, w.height(X, Z), Z], veh: null }; }
      if (w.waters.length || w.sea != null) { const deep = w.waterDepth(x, z, g); if (deep > 0.3 && y < g + deep) return { p: [x, g + deep, z], veh: null, water: true }; }
    }
    return null;
  }
  // Where a round fired this way will land if nothing moves into its path (its own copy of the shell is flown there at once).
  _trace(s) { const c = { by: s.by, p: [...s.p], v: [...s.v], far: 0 }; for (let t = 0; t < RANGE / SPEED; t += 0.05) { const e = this._fly(c, 0.05); if (e) return e.p; } return [...c.p]; }

  // ---------------------------------------------------------------- machine guns, miniguns and light cannons
  // One volley of a rig's stream: a round from each muzzle (or the next one, with turn) at the point the weapon is on. Returns what the last one struck: { p, veh, at, d } or null.
  volley(by, id) {
    if (STREAM[id].rocket) { this._pair(by); return null; }
    const S = STREAM[id], T = by.sight ? pointed(by) : null, f = [-by.m[6], -by.m[7], -by.m[8]]; let hit = null;
    if (S.turn) by.barrel = by.barrel ? 0 : 1; let from = S.at ? S.at(by).map(q => spot(by, q[0], q[1], by.noseZ - 0.3)) : S.from ? S.from(by) : [coax(by)]; if (S.turn) from = [from[by.barrel]];
    for (const o of from) {
      const d = S.at ? T ? [T[0] - o[0], T[1] - o[1], T[2] - o[2]] : [...f] : [o[3], o[4], o[5]], L = Math.hypot(...d) || 1, wide = S.at ? 0.012 : 0.006; for (let i = 0; i < 3; i++) d[i] = d[i] / L + (R() - 0.5) * wide;
      hit = this._round(by, S, o, d) || hit;
    }
    if ((S.beam || id === "chin") && by.gun) by.gun.tap = S.beam ? 0.07 : 0.05; const k = S.heavy ? 0.05 : S.at ? 0.012 : 0; by.v[0] -= f[0] * k; by.v[2] -= f[2] * k; return hit;
  }
  _round(by, S, a, d) {
    const g = this.g, P = g.parts, heavy = S.heavy, h = this.trace(by, a, d), far = h ? h.t : 350; this._spark(by, S, a, d);
    if (S.beam) { P.emit(a[0], a[1], a[2], by.v[0], by.v[1], by.v[2], 0.35, 1, S.hero ? 1 : 0.45, 1, S.hero ? 0.2 : 0.55, 0.06, 0, 0); this._bolt(a, d, far, S); }
    else {
      P.emit(a[0], a[1], a[2], by.v[0], by.v[1], by.v[2], 1, 0.85, 0.4, 1, heavy ? 0.7 : 0.28, 0.05, 0, 0); P.emit(a[0] + d[0] * 0.35, a[1] + d[1] * 0.35, a[2] + d[2] * 0.35, by.v[0], by.v[1], by.v[2], 1, 0.7, 0.25, 0.9, heavy ? 0.5 : 0.18, 0.05, 0, 0);
      if (!S.tracer || R() < S.tracer) this._tracer(a, d, far, heavy);
    }
    if (g.heist && h && h.veh && by === g.veh) g.heist.round(S.kind, h.veh, S.share); if (g.hunted && h && h.veh && by === g.veh) g.hunted.shot(S.kind, h.veh, S.share);
    const met = h && (h.tree || h.loose) ? false : g.derby ? g.derby.round(S.kind, by, a, d, S.share) : g.harm && h && h.veh ? g.harm.round(S.kind, by, a, d, S.share) : false; if (!h) return null; const [x, y, z] = h.p;      // (a derby, and the Damage switch, count what each round does, and draw their own sparks)
    if (by === g.veh && g.sight && (h.veh || met)) g.sight.hit(1, h.veh);
    if (h.veh) {
      const v = h.veh; if (!g.derby && g.owns(v)) for (let i = 0; i < 3; i++) v.v[i] += d[i] * S.shove / v.mass;      // (online each game moves its own rig)
      if (!met) for (let i = 0; i < (heavy ? 5 : 3); i++) P.emit(x, y, z, -d[0] * 3 + (R() - 0.5) * 7, 1 + R() * 4, -d[2] * 3 + (R() - 0.5) * 7, 1, 0.8, 0.35, 1, 0.05, 0.3, 9.8, 0);
    } else if (h.water) for (let i = 0; i < 4; i++) P.emit(x, y + 0.05, z, (R() - 0.5), 2 + R() * 3, (R() - 0.5), 0.86, 0.92, 0.95, 0.7, 0.12 + R() * 0.12, 0.6, 9.8, 0.4);
    else for (let i = 0; i < (heavy ? 5 : 3); i++) P.emit(x, y + 0.05, z, (R() - 0.5) * 2, 1.5 + R() * 3, (R() - 0.5) * 2, 0.6, 0.48, 0.36, 0.7, 0.2 + R() * 0.25, 0.8, 2, 1.4);
    if (!h.veh && g.ruin) g.ruin.chip(h, S.kind, d, by); h.d = d; return h;
  }
  // The flash at a muzzle, for every gun there is, whoever fires it (the owner, 2026-12-29: "a little bit more machine gun fire from ones that don't already show it").
  // One sprite a barrel, lit again by the next round, and it goes along with the rig.
  _spark(by, S, a, d) {
    const L = this.sparks; let f = null; for (const q of L) if (q.by === by && Math.hypot(q.p[0] - a[0], q.p[1] - a[1], q.p[2] - a[2]) < 0.45 || q.t <= 0 && !f) { f = q; if (q.by === by && q.t > 0) break; }
    if (!f) { if (L.length >= 16) return; const m = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.renderOrder = 9; m.visible = false; this.g.scene.add(m); const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halos[S.hero ? 2 : S.beam ? 1 : 0], transparent: true, depthWrite: false, fog: false, toneMapped: false })); o.renderOrder = 8; o.visible = false; this.g.scene.add(o); L.push(f = { m, o }); }
    const c = this.g.camera.position, far = Math.hypot(c.x - a[0], c.y - a[1], c.z - a[2]), r = (SPARK[S.kind] || 0.7) * clamp(far / 25, 1, 2.2) * (CALM ? 0.8 : 0.8 + R() * 0.45) * (S.hero ? 0.38 : 1), o = r * 0.55, set = this.stars[S.hero ? 2 : S.beam ? 1 : 0];
    f.by = by; f.t = f.T = CALM ? 0.09 : 0.05; f.p = [a[0] + d[0] * o, a[1] + d[1] * o, a[2] + d[2] * o]; if (f.m.material.map !== set[0] && !set.includes(f.m.material.map)) f.m.material.needsUpdate = true; f.m.material.map = set[CALM ? 0 : R() * 3 | 0]; f.m.material.rotation = CALM ? 0 : R() * 6.283; f.m.material.opacity = 1; f.m.scale.setScalar(r * 2); f.m.position.set(...f.p); f.m.visible = true;
    f.o.material.map = this.halos[S.hero ? 2 : S.beam ? 1 : 0]; f.o.material.opacity = CALM ? 0.4 : 0.95; f.o.scale.setScalar(S.hero ? 0.9 : Math.max(HALO, by.halfTrack * WIDE) * 2); f.o.position.set(...f.p); f.o.visible = true;
    // and it lights the ground and the bodywork round it, unless something bigger is
    const l = this.light, lum = S.heavy ? 70 : 40; if (l && !S.beam && !CALM && far < 70 && l.intensity < lum) { l.position.set(f.p[0] + d[0] * 0.4, f.p[1] + 0.35, f.p[2] + d[2] * 0.4); l.intensity = lum; }
  }
  // What lies on a straight line from `a` along `d`: the nearest rig, building, water or ground. { p, t metres off, veh, at, water } or null.
  trace(by, a, d, far = 350) {
    const h = this._reach(by, a, d, far), q = this.g.ruin && this.g.ruin.along(a, d, h ? h.t : far); if (!q) return h;
    return { t: q.t, veh: null, p: [a[0] + d[0] * q.t, a[1] + d[1] * q.t, a[2] + d[2] * q.t], loose: q.o, tree: q.tree };      // (a trunk, a post or a parked car is in the way: js/ruin.js)
  }
  _reach(by, a, d, far) {
    const g = this.g, w = g.world, city = g.city; let best = null, end = far;
    for (const v of this.targets(by)) {
      const m = v.m, q = [a[0] - v.p[0], a[1] - v.p[1], a[2] - v.p[2]], o = [0, 3, 6].map(k => q[0] * m[k] + q[1] * m[k + 1] + q[2] * m[k + 2]), u = [0, 3, 6].map(k => d[0] * m[k] + d[1] * m[k + 1] + d[2] * m[k + 2]), lo = [-v.rig.w / 2, 0.15 - v.cgH, v.noseZ], hi = [v.rig.w / 2, v.rig.roof - v.cgH, v.tailZ]; let s = 0, e = end;
      for (let k = 0; k < 3 && s <= e; k++) { if (Math.abs(u[k]) < 1e-6) { if (o[k] < lo[k] || o[k] > hi[k]) e = -1; continue; } const i = (lo[k] - o[k]) / u[k], j = (hi[k] - o[k]) / u[k]; s = Math.max(s, Math.min(i, j)); e = Math.min(e, Math.max(i, j)); }
      if (s <= e) { end = s; best = { t: s, veh: v, p: [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s], at: [o[0] + u[0] * s, o[1] + u[1] * s, o[2] + u[2] * s] }; }
    }
    const wet = w.waters.length || w.sea != null; let t0 = 0;
    for (let s = 0.7; t0 < end; s = Math.min(6, s * 1.06)) {
      const t = Math.min(end, t0 + s), x = a[0] + d[0] * t, y = a[1] + d[1] * t, z = a[2] + d[2] * t, gy = w.height(x, z);
      if (city && city.sight(a[0] + d[0] * t0, a[2] + d[2] * t0, x, z, y) < 1) return { t: t0, veh: null, p: [a[0] + d[0] * t0, a[1] + d[1] * t0, a[2] + d[2] * t0] };
      if (y < gy) { let lo = t0, hi = t; for (let i = 0; i < 5; i++) { const u = (lo + hi) / 2; if (a[1] + d[1] * u < w.height(a[0] + d[0] * u, a[2] + d[2] * u)) hi = u; else lo = u; } const X = a[0] + d[0] * hi, Z = a[2] + d[2] * hi; return { t: hi, veh: null, p: [X, w.height(X, Z), Z] }; }
      if (wet) { const deep = w.waterDepth(x, z, gy); if (deep > 0.3 && y < gy + deep) return { t, veh: null, water: true, p: [x, gy + deep, z] }; } t0 = t;
    }
    return best;
  }
  // A streak of light from a muzzle to what it strikes.
  _tracer(a, d, far, heavy) {
    if (far < 5 || this.tracers.length > 60) return; const m = this.idle.pop() || new THREE.Mesh(this.geo.trail, this.mat.tracer); m.material = heavy ? this.mat.trail : this.mat.tracer; m.position.set(a[0], a[1], a[2]); m.lookAt(a[0] - d[0], a[1] - d[1], a[2] - d[2]); m.scale.set(0.01, 0.01, 0.01); this.g.scene.add(m); this.tracers.push({ m, a, d, far, t: 1.5, w: heavy ? 1.4 : 0.55 });
  }
  // A green bolt: a bright rod in a green one, flown as a tracer is.
  _bolt(a, d, far, S = null) {
    if (far < 1.5 || this.tracers.length > 60) return; const m = new THREE.Group(); const hero = S && S.hero; for (const [r, mat] of hero ? [[0.17, "cyan"], [0.075, "cyanCore"]] : [[0.085, "green"], [0.036, "greenCore"]]) { const q = new THREE.Mesh(this.geo.beam, this.mat[mat]); q.scale.set(r, r, 1); q.renderOrder = /Core/.test(mat) ? 9 : 8; m.add(q); }
    m.position.set(a[0], a[1], a[2]); m.lookAt(a[0] - d[0], a[1] - d[1], a[2] - d[2]); m.scale.set(0.01, 0.01, 0.01); this.g.scene.add(m); this.tracers.push({ m, a, d, far, t: hero ? 1 : 3, w: 1, long: hero ? 4.5 : 5.5 });
  }
  // The rattle of one volley, by how far off it is.
  _tap(p) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || this.g.paused) return; const q = this.g.camera.position, G = 1 / (1 + Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) / 30), t = c.currentTime;
    if (!this.nb || this.nc !== c) this._noise(c); for (const [type, f, Q, gain, len] of [["bandpass", 1100, 0.6, 0.42, 0.06], ["lowpass", 210, 0.7, 0.6, 0.085]]) { const n = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; k.type = type; k.frequency.value = f * (0.94 + R() * 0.12); k.Q.value = Q; g.gain.setValueAtTime(gain * G, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(k); k.connect(g); g.connect(s.master); n.start(t, R() * 1.5); n.stop(t + len + 0.02); }
  }
  _noise(c) { this.nc = c; const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
  // Were the weapons knocked out while a key was held?
  get jammed() { const g = this.g, D = g.derby && g.derby.me && g.derby.me.dmg; return !!(g.veh.webbed > 0 || D && (D.armsOut || D.dead) || g.harm && g.harm.unarmed); }
  _rippling(dt) {
    const g = this.g, v = g.veh, S = this.salvo, w = this.sight && this.sight.list[0], Q = STREAM.hydra; S.t -= dt; if (w && w.down) { if (S.left > 0 && !this.jammed) S.left = Math.max(S.left, dt + 0.05); else if (!(S.left > 0) && this.again && loaded(v, "hydra")) this.ripple(); } this.again = !loaded(v, "hydra") && w && w.down;
    if (g.done || this.jammed) S.left = 0; if (S.left > 0) { v.firing |= Q.bit; S.left -= dt; if (S.t <= 0) { S.t = Q.every; this.volley(v, "hydra"); if (spend(v, "hydra", 2)) { S.left = 0; g.sound.clunk(); g.hud.say("Rocket pods empty. Reloading.", 2); } } }
  }
  _streams(dt) {
    const g = this.g, v = g.veh, mg = this.mg, Q = this.light2, S = STREAM[Q.id];
    if (this.mine) { const w = this.sight && this.sight.list[1]; if ((reload(v, dt) || []).length) { g.sound.clunk(); if (w && w.down) this.rattle(); } if (w && w.down && mg.left > 0 && !this.jammed) mg.left = Math.max(mg.left, dt + 0.05); if (g.done || g.derby && g.derby.me && g.derby.me.dmg.dead) mg.left = 0; v.firing = mg.left > 0 ? S.bit : 0; if (chinned(v)) this._rippling(dt); if (mg.left > 0) { mg.left -= dt; if ((mg.t -= dt) <= 0) { mg.t = Math.max(0, mg.t + S.every); this.volley(v, Q.id); if (S.beam) this._zap(v.p); else this._tap(v.p); g.feel.tap(0.16); if (spend(v, Q.mag)) { mg.left = 0; v.firing &= ~S.bit; g.sound.clunk(); g.hud.say(S.beam ? "Lasers drained. Recharging." : chinned(v) ? "Chin gun empty. Reloading." : "Machine gun empty. Reloading.", 2); } } } }
    // friends online: their guns, for as long as they say they are firing (a derby shows a car's by itself: js/derby-link.js)
    if (g.net) for (const r of g.remotes.values()) if (r && r.seen && r.firing && r.quiet < 0.5) { const T = r.gunT || (r.gunT = {}); for (const id in STREAM) { const q = STREAM[id]; if (!(r.firing & q.bit) || g.derby && q.at) continue; if ((T[id] = (T[id] || 0) - dt) <= 0) { T[id] = q.every; if (q.at || r.veh.gun || q.hero) { this.volley(r.veh, id); if (q.rocket) continue; if (q.beam) this._zap(r.veh.p); else this._tap(r.veh.p); } } } }
    for (let i = this.tracers.length - 1; i >= 0; i--) { const q = this.tracers[i], len = q.long || Math.min(9, 1 + q.t * 0.4), end = Math.min(q.far, q.t); if (q.t - len > q.far) { g.scene.remove(q.m); if (!q.long) this.idle.push(q.m); this.tracers.splice(i, 1); continue; }
      const tail = Math.max(0, q.t - len), k = Math.max(0.05, end - tail); q.m.position.set(q.a[0] + q.d[0] * end, q.a[1] + q.d[1] * end, q.a[2] + q.d[2] * end); const e = g.camera.position, near = Math.hypot(e.x - q.m.position.x, e.y - q.m.position.y, e.z - q.m.position.z), fat = q.w * Math.max(0.35, Math.min(2.2, near / 45)); q.m.scale.set(fat, fat, k); q.t += (q.long ? 130 : 260) * dt; }
  }

  // A computer's walker in a derby (js/derby.js): `c.burst` seconds more of its light lasers.
  stream(c, dt) {
    if (chinned(c.veh)) return this._chopper(c, dt);
    if (c.rig.ranger) { const v = c.veh, k = v.tracks; if (!c.far) reload(v, dt); if (!(c.burst > 0)) return; c.burst -= dt; if (c.dmg.dead || !k.aimAt || !c.far && !loaded(v, "wrist")) { c.burst = 0; return; } k.aim = 0.5; if ((c.gunT = (c.gunT || 0) - dt) > 0) return; c.gunT = STREAM.wrist.every; k.shots = (k.shots || 0) + 1; this.volley(v, "wrist"); this._zap(v.p); if (!c.far) spend(v, "wrist"); return; }
    const v = c.veh, S = STREAM.lasers; if (!c.far) reload(v, dt); if (!(c.burst > 0)) return; c.burst -= dt; if (c.dmg.dead || c.dmg.armsOut || !c.far && !loaded(v, "cannons")) { c.burst = 0; return; }
    if ((c.gunT = (c.gunT || 0) - dt) > 0) return; c.gunT = S.every; this.volley(v, "lasers"); this._zap(v.p); if (!c.far) spend(v, "cannons");
  }

  // A computer's helicopter: `c.burst` seconds more of the chin gun, `c.ripple` of rockets.
  _chopper(c, dt) {
    const v = c.veh, out = c.dmg.dead || c.dmg.armsOut; if (!c.far) reload(v, dt); if (out) c.burst = c.ripple = 0;
    for (const [what, id] of [["burst", "chin"], ["ripple", "hydra"]]) { const T = what + "T"; c[T] = (c[T] || 0) - dt; if (!(c[what] > 0)) continue; c[what] -= dt; if (!c.far && !loaded(v, id)) { c[what] = 0; continue; } if (c[T] > 0) continue; c[T] = STREAM[id].every; this.volley(v, id); if (id === "chin") this._tap(v.p); if (!c.far) spend(v, id, id === "hydra" ? 2 : 1); }
  }

  // ---------------------------------------------------------------- what firing does
  _recoil(veh, d) {
    // 30 kN s, near enough, on 63 tonnes: the hull is pushed back and rocks away from the shot on its springs
    const j = veh.rig.bot ? 1.1 : 0.55 * 63000 / veh.mass; for (let i = 0; i < 3; i++) veh.v[i] -= d[i] * (i === 1 ? 0 : j) ; const wx = d[2] * 0.42, wz = -d[0] * 0.42; veh.w[0] -= wx; veh.w[2] -= wz;
    if (veh === this.g.veh) { const g = this.g; g.feel.tap(1, true); if (g.input.pads) g.input.pads.pulse(1, 320); }
  }
  _flash(veh, o, d) {
    const g = this.g, P = g.parts, sc = this.scale();
    // the fireball: white hot at the barrel, a yellow heart ahead of it, and orange lobes thrown out to its sides and forward
    const L = [[0.5, 0, 0, 1.5, 0xfff4d8], [1.7, 0, 0, 2.6, 0xffd98a], [3.2, 0, 0, 3.4, 0xff9a3a], [5, 0, 0, 2.6, 0xff7a22], [6.8, 0, 0, 1.7, 0xf05a14]]; for (let i = 0; i < 6; i++) { const a = i * 1.047 + R() * 0.7; L.push([1.2 + R() * 2.2, Math.cos(a) * (0.9 + R() * 0.7), Math.sin(a) * (0.9 + R() * 0.7), 1.5 + R() * 1.1, 0xff8428]); }
    const n = Math.hypot(d[0], d[2]) || 1, rx = -d[2] / n, rz = d[0] / n; this._fire(L.map(([f, x, y, r, c]) => [o[0] + d[0] * f + rx * x, o[1] + d[1] * f + y, o[2] + d[2] * f + rz * x, r, c]), 0.13, 0.7, 1.25);
    if (this.light) { this.light.position.set(o[0], o[1], o[2]); this.light.intensity = 420; }
    // the smoke that follows the shell out, and the dust the blast lifts off the ground all round the front of the tank
    for (let i = 0; i < 34 * sc; i++) { const q = R(), s = 5 + 30 * q, a = (R() - 0.5) * 2.4, b = (R() - 0.5) * 2.4, c = 0.62 + R() * 0.25; P.emit(o[0] + d[0] * q * 2, o[1] + d[1] * q * 2, o[2] + d[2] * q * 2, d[0] * s + a * 1.6, d[1] * s + b, d[2] * s + (R() - 0.5) * 3.8, c, c * 0.97, c * 0.92, 0.6, 0.5 + R() * 0.7, 1.1 + R() * 1.3, -0.35, 2.6); }
    const w = g.world, gy = w.height(o[0], o[2]), sd = SURFACES[w.surface(o[0], o[2])] || {}, wet = w.waterDepth(o[0], o[2], gy) > 0.1;
    if (o[1] - gy < 5) for (let i = 0; i < 46 * sc; i++) { const a = R() * 6.283, s = 6 + R() * 9, x = o[0] + Math.cos(a) * 1.2, z = o[2] + Math.sin(a) * 1.2, k = 0.9 + R() * 0.25; P.emit(x, w.height(x, z) + 0.15, z, Math.cos(a) * s, 0.5 + R() * 1.6, Math.sin(a) * s, (wet ? 0.8 : 0.62) * k, (wet ? 0.86 : 0.54) * k, (wet ? 0.9 : 0.43) * k, 0.5 + 0.3 * (sd.dust || 0.4), 0.7 + R() * 0.8, 1.2 + R() * 1.2, -0.15, 2.4); }
    this._bang(o, 1);
  }
  // Balls of fire that swell from `k0` to `k1` of their size and burn out in T seconds. list: [x, y, z, radius, colour]
  _fire(list, T, k0, k1) {
    const m = new THREE.Group(); for (const [x, y, z, r, c] of list) { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fires[R() * 3 | 0], color: c, rotation: R() * 6.283, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); q.position.set(x, y, z); q.userData.r = r * 2; q.renderOrder = 9; q.scale.setScalar(r * 2 * k0); m.add(q); }
    this.g.scene.add(m); this.flashes.push({ m, t: T, T, k0, k1 });
  }
  // fewer puffs on Low, and for who asked for less movement
  scale() { return this.g.settings.quality === "low" ? 0.45 : 1; }

  // ---------------------------------------------------------------- where it lands
  // Any weapon's blast, at a point. size: 1 for a tank's round or a rocket, less for a lighter one. veh: a rig it struck, at: where on it, dir: which way the thing
  // was going. It throws every rig near it, and does no more than that: a derby counts its own damage (js/gadgets.js tells it).
  burst(p, { by = null, veh = null, at = null, dir = [0, 0, 0], size = 1 } = {}) {
    const w = this.g.world, gy = w.height(p[0], p[2]), deep = w.waters.length || w.sea != null ? w.waterDepth(p[0], p[2], gy) : 0, water = !veh && deep > 0.3 && p[1] < gy + deep + 0.3;
    if (!veh) for (const o of this.targets(by)) { const q = inside(o, p[0], p[1], p[2], 0.5); if (q) { veh = o; at = q; } }
    this._land({ by, v: dir, quiet: true }, { p: water ? [p[0], gy + deep, p[2]] : p, veh, at, water }, size);
  }
  // K: how big (1: a tank's round)
  _land(s, e, K = 1) {
    if (this.g.ruin && !e.water) this.g.ruin.blast(e.p, K, s.v, s.by);      // (what it does to trees, walls and parked cars: js/ruin.js)
    const g = this.g, w = g.world, P = g.parts, sc = this.scale() * K, q1 = Math.sqrt(K), [x, y, z] = e.p, gy = w.height(x, z), low = y - gy < 1.2, sd = SURFACES[w.surface(x, z)] || {}, soft = sd.soft || 0;
    if (s.m) g.scene.remove(s.m);
    // the driver's own: did it land on a rig, or near enough to one to hurt it?
    if (s.by === g.veh && g.sight) { if (e.veh && e.veh !== s.by) g.sight.hit(K < 0.6 ? 1 : 2, e.veh); else if (K >= 0.6) { const o = this.targets(s.by).find(v => Math.hypot(v.p[0] - x, v.p[1] - y, v.p[2] - z) < v.L * 0.35 + NEAR); if (o) g.sight.hit(1, o); } }
    if (e.water) for (let i = 0; i < 90 * sc; i++) { const a = R() * 6.283, q = R() * 3 * q1; P.emit(x, y + 0.1, z, Math.cos(a) * q, (9 + R() * 13) * q1, Math.sin(a) * q, 0.86, 0.92, 0.95, 0.75, 0.2 + R() * 0.5, 1.6 + R(), 9.8, 0.8); }
    else {
      for (let i = 0; i < 70 * sc; i++) { const a = R() * 6.283, el = R() * 1.5, q = (4 + R() * 15) * q1, h = R(); P.emit(x, y + 0.3, z, Math.cos(a) * Math.cos(el) * q, Math.sin(el) * q + 2, Math.sin(a) * Math.cos(el) * q, 1, 0.42 + h * 0.5, 0.1 + h * 0.25, 0.95, 0.4 + R() * 1.1, 0.35 + R() * 0.45, 3, 2.6); }
      for (let i = 0; i < 42 * sc; i++) { const a = R() * 6.283, q = (1 + R() * 4.5) * q1, c = 0.16 + R() * 0.12; P.emit(x, y + 0.5, z, Math.cos(a) * q, (3 + R() * 7) * q1, Math.sin(a) * q, c, c * 0.95, c * 0.9, 0.75, 1.1 + R() * 1.2, (2.6 + R() * 2.4) * q1, -0.7, 2.2); }
      // earth: a fountain of it, and clods that come down again
      if (low) { for (let i = 0; i < 46 * sc; i++) { const a = R() * 6.283, q = (1 + R() * 4) * q1; P.emit(x, y + 0.2, z, Math.cos(a) * q, (8 + R() * 12) * q1, Math.sin(a) * q, 0.5, 0.4, 0.29, 0.8, 0.5 + R() * 0.8, (1.4 + R() * 0.9) * q1, 9, 1.3); } }
      for (let i = 0; i < 60 * sc; i++) { const a = R() * 6.283, q = (4 + R() * 11) * q1; P.emit(x, y + 0.2, z, Math.cos(a) * q, (5 + R() * 11) * q1, Math.sin(a) * q, 0.3, 0.23, 0.16, 1, 0.06 + R() * 0.065, 1.8, 9.8, 0); }
      const c = this.v.copy(g.camera.position), far = Math.hypot(c.x - x, c.y - y, c.z - z); if (this.light && far < 260) { this.light.position.set(x, y + 1.5, z); this.light.intensity = 900 * K; }
      const B = [[x, y + 1, z, 4.6, 0xffb050], [x, y + 1.2, z, 2.6, 0xfff0c8]]; for (let i = 0; i < 7; i++) { const a = i * 0.9 + R(), q = 1.4 + R() * 1.6; B.push([x + Math.cos(a) * q, y + 0.8 + R() * 2.6, z + Math.sin(a) * q, 1.8 + R() * 1.6, 0xff7a22]); } this._fire(B.map(([X, Y, Z, r, c]) => [x + (X - x) * q1, y + (Y - y) * q1, z + (Z - z) * q1, r * q1, c]), 0.34 * q1, 0.45, 1.25);
      const ring = new THREE.Mesh(this.geo.ring, this.mat.ring.clone()); ring.position.set(x, y + 0.35, z); g.scene.add(ring); this.rings.push({ m: ring, t: 0, K: q1 });
      if (low && !(w.meta.arena)) this._crater(x, z, soft, q1);
    }
    this._bang([x, y, z], 0.9 * q1, true); this._shove(s, e, x, y, z, K < 0.6 ? K * LIGHT : K);
  }
  // The hole: the ground itself goes down where it is soft enough to dig (world.press), and a scorched, broken ring is drawn on it.
  _crater(x, z, soft, k = 1) {
    const w = this.g.world, deep = (0.12 + 0.4 * Math.min(1, soft)) * k, r = (1.5 + R() * 0.35) * k; if (soft > 0.25) w.press(x, z, deep, 2.4 * k);
    const A = 26, rings = [[0, 0.02, 0.9], [0.45, 0.04, 0.85], [0.8, 0.1, 0.62], [1.15, 0.24, 0.6], [1.75, 0.3, 0.34], [2.7, 0.34, 0]], pos = [], col = [], idx = [];
    for (let i = 0; i < rings.length; i++) for (let j = 0; j < A; j++) { const a = j / A * 6.2832, u = i ? 1 + (Math.sin(a * 5 + x) * 0.13 + Math.sin(a * 11 + z) * 0.1) * (i > 2 ? 1.4 : 0.5) : 0, X = x + Math.cos(a) * r * rings[i][0] * u, Z = z + Math.sin(a) * r * rings[i][0] * u, lip = i === 3 ? (0.07 + R() * 0.09) * k : i === 2 || i === 4 ? 0.03 : 0.015;
      pos.push(X - x, w.height(X, Z) + lip, Z - z); const c = rings[i][1] * (0.7 + R() * 0.6); col.push(c, c * 0.8, c * 0.62, rings[i][2] * (0.75 + R() * 0.25)); }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < A; j++) { const a = i * A + j, b = i * A + (j + 1) % A; idx.push(a, b, a + A, b, b + A, a + A); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.scorch); m.position.set(x, 0, z); m.renderOrder = 2; m.receiveShadow = true; this.g.scene.add(m); this.craters.push(m); if (this.craters.length > CRATERS) { const o = this.craters.shift(); this.g.scene.remove(o); o.geometry.dispose(); }
  }
  // Every rig near it is thrown, by how near and how heavy it is; one that was hit takes all of it. In a derby each is reported (js/derby.js: `strike`).
  _shove(s, e, x, y, z, K = 1) {
    const g = this.g, reach = REACH * Math.sqrt(K), push = PUSH * K, L = Math.hypot(...s.v) || 1, dir = [s.v[0] / L, s.v[1] / L, s.v[2] / L];
    for (const v of [...this.targets(null)]) {
      if (!g.derby && !g.owns(v)) continue;      // online each game moves its own rig
      const on = v === e.veh;
      const dx = v.p[0] - x, dy = v.p[1] - y, dz = v.p[2] - z, d = Math.hypot(dx, dy, dz); if (d > reach && !on) continue;
      const power = on ? 1 : (1 - d / reach) * 0.75, k = push * power * Math.min(1.25, Math.pow(HARD / v.mass, 0.75)), n = Math.max(0.6, Math.hypot(dx, dz)), ux = on ? dir[0] : dx / n, uz = on ? dir[2] : dz / n;
      v.v[0] += ux * k; v.v[2] += uz * k; v.v[1] += k * 0.55; const at = on && e.at || [clamp(-dx * v.m[0] - dz * v.m[2], -v.rig.w / 2, v.rig.w / 2), 0.2 - v.cgH, clamp(-dx * v.m[6] - dz * v.m[8], v.noseZ, v.tailZ)];
      // it is spun and tipped away from where it was struck
      const lift = 0.16 * k; v.w[0] += uz * lift; v.w[2] -= ux * lift; v.w[1] += clamp((dz * dir[0] - dx * dir[2]) * 0.12 * power * K, -1.2, 1.2);
      if (g.heist && s.by === g.veh) g.heist.strike({ kind: "shell", by: s.by, veh: v, power: power * Math.sqrt(K) }); if (g.hunted && s.by === g.veh) g.hunted.strike({ kind: "shell", by: s.by, veh: v, power: power * Math.sqrt(K) });
      if (v._hit && k > 0.8) v._hit(k * 0.35, "blast"); if (g.strike && !s.quiet) g.strike({ kind: "shell", by: s.by, veh: v, direct: on, power: power * (s.by && s.by.rig.bot ? FIST.power : 1), p: [x, y, z], at, dir, speed: L });
    }
  }

  // ---------------------------------------------------------------- the sound: a crack, the boom under it, and its echo coming back
  _bang(p, k, land) {
    const s = this.g.sound, c = s.ctx; if (!c || !s.master || this.g.paused) return; const q = this.g.camera.position, far = Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]), t = c.currentTime + Math.min(0.8, far / 340), near = 1 / (1 + far / (land ? 55 : 40)), G = k * near;
    if (!this.nb || this.nc !== c) this._noise(c);
    const noise = (at, type, f0, f1, len, gain, Q = 0.5) => { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + len); n.connect(f); f.connect(g); g.connect(s.master); n.start(at, R() * 0.4, len + 0.05); };
    const o = c.createOscillator(), og = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(land ? 74 : 98, t); o.frequency.exponentialRampToValueAtTime(27, t + 0.55); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(Math.max(0.0002, 1.15 * G), t + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.95); o.connect(og); og.connect(s.master); o.start(t); o.stop(t + 1);
    if (!land) noise(t, "highpass", 1600, 700, 0.09, 0.75 * G); noise(t, "lowpass", land ? 900 : 1500, 90, land ? 1.3 : 0.8, 1.25 * G); noise(t + 0.03, "lowpass", 260, 60, 1.8, 0.8 * G);
    noise(t + 0.42, "lowpass", 420, 120, 1.5, 0.2 * G); noise(t + 0.95, "lowpass", 300, 90, 1.8, 0.1 * G);
  }

  // ---------------------------------------------------------------- once a frame, before the rigs are drawn
  update(dt) {
    const g = this.g, v = g.veh; if (g.sight) g.sight.update();
    if (this.mine) { if (!g.done) v.gun.aim = this.look(g.camera); train(v, dt); if (v.tool) this.reach = v.tool.within; } this._streams(dt);
    if (g.net) for (const r of g.remotes.values()) if (r && r.seen && r.shot) { this.theirs(r.veh, r.shot); r.shot = null; }
    // a friend's rocket: launched when they say so, and gone where they say it burst
    if (g.net && !g.derby) for (const r of g.remotes.values()) if (r && r.veh) { if (!r.seen) continue; const up = (r.firing / LAUNCH | 0) % 4; if (r.upOf !== r.veh) { r.upOf = r.veh; r.up = up; } if (up !== r.up && r.rig.beams) this.lob(r.veh, r.veh.gun.thrown); else if (up !== r.up) { const T = pointed(r.veh), a = spot(r.veh, 0, 0.75, r.veh.noseZ - 0.2), d = T.map((q, i) => q - a[i]), L = Math.hypot(...d) || 1; this.sent.push({ by: r, r: new Rocket(g.scene, g.parts, a, d.map(q => q / L), leaves(r.veh.fwdSpeed || 0)) }); } r.up = up; if (r.blast && r.blast.size > 0.6) { const i = this.sent.findIndex(q => q.by === r); if (i >= 0) this.sent.splice(i, 1)[0].r.end(); } }
    for (let i = this.sent.length - 1; i >= 0; i--) { const q = this.sent[i].r; if (q.t > 5 || q.p[1] < g.world.height(q.p[0], q.p[2])) { q.end(); this.sent.splice(i, 1); } else q.step(dt); }
    if (g.net) for (const r of g.remotes.values()) if (r && r.seen && r.blast) { if (g.laid) g.laid.burst(r, r.blast.p); if (!g.derby) this.burst(r.blast.p, { by: r.veh, dir: r.blast.dir, size: r.blast.size }); if (g.harm && r.blast.size > 0.6) g.harm.burst("rocket", r.veh, ...r.blast.p); r.blast = null; }      // (a derby shows the weapon itself being fired: js/derby-link.js)
    this._nades(dt); this._darts(dt);
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]; let e = null; s.t -= dt;
      if (s.end) { s.v[1] -= 9.81 * dt; for (let j = 0; j < 3; j++) s.p[j] += s.v[j] * dt; s.far += SPEED * dt; if (s.t <= 0) { let veh = null, at = null; for (const o of this.targets(s.by)) { const q = inside(o, s.end[0], s.end[1], s.end[2], 0.5); if (q) { veh = o; at = q; } } const w = g.world, gy = w.height(s.end[0], s.end[2]); e = { p: s.end, veh, at, water: !veh && s.end[1] > gy + 0.25 && w.waterDepth(s.end[0], s.end[2], gy) > 0.3 }; } }
      else { e = this._fly(s, dt); if (!e && s.t <= 0) { g.scene.remove(s.m); this.shells.splice(i, 1); continue; } }
      if (e) { this.shells.splice(i, 1); this._land(s, e); continue; }
      s.m.position.set(s.p[0], s.p[1], s.p[2]); s.m.lookAt(s.p[0] - s.v[0], s.p[1] - s.v[1], s.p[2] - s.v[2]); s.tail.scale.z = Math.min(16, s.far); s.tail.scale.x = s.tail.scale.y = 1.4;
    }
    for (const f of this.sparks) if (f.t > 0) { f.t -= dt; const v = f.by.v; for (let i = 0; i < 3; i++) f.p[i] += v[i] * dt; f.m.position.set(...f.p); f.o.position.set(...f.p); if (f.t <= 0) f.m.visible = f.o.visible = false; else f.m.material.opacity = Math.min(1, 0.35 + f.t / f.T); }
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t -= dt; if (f.t <= 0) { g.scene.remove(f.m); for (const q of f.m.children) q.material.dispose(); this.flashes.splice(i, 1); } else { const k = f.t / f.T, u = 1 - k; for (const q of f.m.children) { q.scale.setScalar(q.userData.r * (f.k0 + (f.k1 - f.k0) * Math.sqrt(u))); q.material.opacity = Math.min(1, k * 1.6); } } }
    for (let i = this.beams.length - 1; i >= 0; i--) { const b = this.beams[i], k = Math.max(0, (b.t -= dt) / b.T); if (k <= 0) { this._unbeam(b); this.beams.splice(i, 1); } else for (const q of b.m.children) { const r = q.userData.r * (0.25 + 0.75 * k); q.scale.x = q.scale.y = r; q.material.opacity = q.userData.o * Math.min(1, k * 1.7); } }
    for (let i = this.rings.length - 1; i >= 0; i--) { const q = this.rings[i]; q.t += dt; const k = q.t / 0.45; if (k >= 1) { g.scene.remove(q.m); q.m.material.dispose(); this.rings.splice(i, 1); } else { q.m.scale.setScalar((1 + k * 13) * (q.K || 1)); q.m.material.opacity = 0.3 * (1 - k); } }
    if (this.light && this.light.intensity) { this.light.intensity *= Math.exp(-dt * 16); if (this.light.intensity < 1) this.light.intensity = 0; }
  }
  // the keys and the marks on the view, after the camera has moved
  draw() { if (!this.sight) return; const g = this.g, G = g.veh.gun, on = this.mine && !g.done; this.sight.draw(on ? G.aim : null, on ? lies(g.veh) : null, { on, wait: on && G.load > 0 }); }
  _unbeam(b) { this.g.scene.remove(b.m); for (const q of b.m.children) q.material.dispose(); }
  // Put down somewhere else, or a new rig: nothing in the air, the gun straight ahead.
  clear() { for (const f of this.sparks) { f.t = 0; f.m.visible = f.o.visible = false; } for (const s of this.shells) this.g.scene.remove(s.m); this.shells.length = 0; for (const n of this.nades) n.end(); this.nades.length = 0; for (const b of this.beams) this._unbeam(b); this.beams.length = 0; for (const q of this.tracers) this.g.scene.remove(q.m); this.tracers.length = 0; this.mg.left = 0; for (const q of this.sent) q.r.end(); this.sent.length = 0; }
  dispose() { this.clear(); for (const f of this.sparks) { for (const m of [f.m, f.o]) { this.g.scene.remove(m); m.material.dispose(); } } for (const t of [...this.stars.flat(), ...this.halos]) t.dispose(); for (const m of this.craters) { this.g.scene.remove(m); m.geometry.dispose(); } for (const k in this.geo) this.geo[k].dispose(); for (const k in this.mat) this.mat[k].dispose(); this.scorch.dispose(); for (const t of this.fires) t.dispose(); if (this.sight) this.sight.dispose(); }
}
