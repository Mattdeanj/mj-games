// node tests/hunted.mjs [rig,rig]: Hunted without a browser: the jungle it is played in (js/hunted-ground.js), and whole hunts with a stand-in
// driver (js/hunted-core.js). N=2 hunts of each kind · LEVEL=easy,medium,hard · LOG=1 what happens as it happens · GROUND=1 only the ground
// The stand-in is a guess at an ordinary player: keeps to the road and the tracks, turns off when the animal is ahead, hides now and then.
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { trunks } from "../js/contact.js";
import { HuntedGround, START, END, rnd } from "../js/hunted-ground.js";
import { Hunting } from "../js/hunted-core.js";
import { along, steerTo } from "../js/heist-core.js";

const DT = 1 / 60, RIGS = (process.argv[2] || "jeep-wrangler-jl,toyota-supra-mk4").split(","), N = +(process.env.N || 2), LEVELS = (process.env.LEVEL || "easy,medium,hard").split(","), LOG = !!process.env.LOG; let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log("FAIL", what); } };
const KEY = (x, z) => (x + 32768) * 65536 + z + 32768;
// trees as the picture plants them (js/scenery.js), near enough: one to a square, where it is thick
function plant(w) { w.trees = new Map(); for (const t of w.near.values()) { const a = [], R = rnd(t.tx * 7919 ^ t.tz * 104729); for (let z = 3; z < 128; z += 5.9) for (let x = 3; x < 128; x += 5.9) { const px = Math.max(0, Math.min(128, x + (R() - 0.5) * 5)), pz = Math.max(0, Math.min(128, z + (R() - 0.5) * 5)), v = t.s[(Math.round(pz) * 129 + Math.round(px)) * 3 + 2] / 255; if (R() > v * 1.15 || R() < 0.45) continue; a.push(t.tx * 128 + px, t.tz * 128 + pz, 0.2 + R() * 0.25, 99); } w.trees.set(t, a); } for (const q of w.hunted.solids) w.trees.get(w.nearTile(q[0], q[1])).push(...q); }
export async function jungle(seed) { const w = await loadWorld("k10", false), g = new HuntedGround(w, seed); await g.load(); plant(w); return { w, g }; }

const cr0 = h => h.w.cross;
export class Prey {
  constructor(h, v, g, seed) { this.h = h; this.v = v; this.g = g; this.r = rnd(seed); this.lights = true; this.gas = 0; this.Q = []; this.way = null; this.hide = 0; this.stuckT = 0; this.back = 0; this.used = new Set(); this.dont = new Set(); this.plan(START); }
  // the road, or one of the tracks, whichever this driver takes
  plan(s, dodge) { const g = this.g, { w } = g, Q = []; const all = [...g.loops]; let at = s; while (at > END + 4) { const q = all.find(t => t.s0 < at && t.s0 > at - 16 && !this.dont.has(t) && (g.logs.some(l => l.s < t.s0 - 20 && l.s > t.s1 + 20) || dodge || this.r() < 0.25)); if (q) { for (let i = 0; i < q.pts.length; i += 4) Q.push(...q.pts[i]); at = q.s1 - 8; } else { at -= 4; const p = g.at(at, this.h.boat === "far" && at > END + 60 ? 1.7 * (Math.floor((at - 3) / 46) % 2 ? -1 : 1) : 0); Q.push(p[0], p[1]); } } const e = g.at(1262, 0); Q.push(e[0], e[1]); this.Q = Q; }
  input(dt) {
    const { v, h, g } = this, sp = v.fwdSpeed; if (h.boat === "here" && cr0(h).aboard(v.p[0], v.p[2]) && !cr0(h).holding && Math.abs(sp) < 0.3) { if ((this.half = (this.half || 0) + dt) > 3) { this.half = 0; this.on = 2; } } const s = h.s, m = v.m, cr = h.w.cross, f = cr.ferry; this.lights = true; let top = v.rig.vmax < 14 ? 9 : 14.5;
    // stopped with its tail still over the ramp (the ferry waits for all of it)
    if (this.on > 0 && !cr.holding && h.boat === "here") { this.on -= dt; return { drive: 0.3, brake: 0, steer: 0, reverse: false, handbrake: false }; }      // ... so it rolls further on, as anyone would. (It used to mark this a miss, and two timers that each reset the other left it standing there until the time ran out.)
    if (h.boat === "away" || cr.holding || cr.aboard(v.p[0], v.p[2]) && s < 1262 && !(this.miss > 0)) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
    if (s < END + 14 && h.boat !== "here") top = 0; if (h.boat === "here") top = 5;
    if (h.boat === "here" && Math.abs(sp) < 0.3 && !(this.back > 0)) { if ((this.miss = (this.miss || 0) + dt) > 4) { this.miss = 0; this.back = 3.5; this.plan(END + 20); } } else if (Math.abs(sp) > 1) this.miss = 0;      // missed the ramp: back, and again
    // it is in front on the road, and there is a track to take
    if (h.veh && (this.pt = (this.pt || 0) - dt) < 0) { this.pt = 1.5; const [bs] = g.of(h.veh.p[0], h.veh.p[2]); if (h.hunting && bs < s && Math.abs(g.of(v.p[0], v.p[2])[1]) < 4) this.plan(s, true); }
    // now and then, out of its sight, into a nook with the lights out until it has gone by
    if (this.hide > 0) { this.hide -= dt; if (h.hunting && h.dist < 12) this.hide = 0; if (this.hide <= 0) { this.back = 3.2; this.plan(Math.max(END, this.hs - 2)); } }
    const Q = this.Q, near = this.hide > 0 ? this.nq : Q; if (!near.length) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; const q = along(v, near, top, 3.2); let want = q.want; if (this.hide > 0 && near.length < 4 && Math.hypot(near[0] - v.p[0], near[1] - v.p[2]) < 3) { this.lights = false; this.gas = 0; return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true }; }
    const err = Math.atan2(Math.sin(Math.atan2(q.x - v.p[0], -(q.z - v.p[2])) - v.heading()), Math.cos(Math.atan2(q.x - v.p[0], -(q.z - v.p[2])) - v.heading())), ld = Math.hypot(q.x - v.p[0], q.z - v.p[2]); if (Math.abs(err) > 0.7) want = Math.min(want, 4);
    if (this.back > 0) { this.back -= dt; return { drive: -0.8, brake: 0, steer: err > 0 ? -0.6 : 0.6, reverse: true, handbrake: false }; } if (Math.abs(sp) < 0.6 && want > 2) { if ((this.stuckT += dt) > 2) { this.stuckT = 0; this.back = 1.6; this.n = (this.n || 0) + 1; if (this.n % 2 === 0) this.plan(s); if (v.tc && v.tc !== "4L" && v.setTC && this.n > 2) v.setTC("4L"); } } else this.stuckT = 0;
    const i = steerTo(v, err, ld, want); this.gas = Math.abs(i.drive); return i;
  }
}
export function hunt({ w, g }, rig, level, seed, cap = 900) {
  w.restore(); const v = new Vehicle(RIG[rig], new Set(), w, {}), st = { ev: {}, ms: 0, n: 0, still: 0, turned: 0 }; let P = null; const h = new Hunting({ world: w, ground: g, level, seed, me: () => v, lit: () => P.lights, gas: () => P.gas, say: (k, x) => { if (k === "move" || k === "shoved") return; st.ev[k] = (st.ev[k] || 0) + 1; if (LOG) console.log("   " + h.t.toFixed(0) + "s s=" + h.s.toFixed(0) + " d=" + h.dist.toFixed(0), k, k === "bitten" ? JSON.stringify(x) + " left " + h.health.toFixed(0) : ""); } });
  h.place(); if (v.setTC) v.setTC("4H"); P = new Prey(h, v, g, seed + 3); for (let i = 0; i < 60; i++) v.step(DT, { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true });
  let t = 0; for (; t < cap && !(h.over && h.endT > 0.5); t += DT) {
    const i = P.input(DT); w.cross.update(DT, [v]); v.step(DT, i); trunks(v, w); v.events.length = 0; const a = performance.now(); h.step(DT); h.update(DT); st.ms += performance.now() - a; st.n++; if (Math.abs(v.fwdSpeed) > 1.5 || P.hide > 0 || !P.lights || h.boat !== "far" && !(v.wade > 0.8)) st.sat = 0; else if ((st.sat = (st.sat || 0) + DT) > 9) { st.sat = 0; st.ev.track = (st.ev.track || 0) + 1; const p = g.at(h.s - 3, 0); v.place(p[0], p[1], Math.atan2(-p[2], p[3])); P.plan(h.s - 3); }      // (Back to track: sat still for nine seconds, or missed the ferry's ramp and drowned the engine in the river beside it, where it would otherwise sit until the time ran out)
    if (v.upY < 0.4) { st.turned += DT; if (st.turned > 2) { st.turned = 0; st.ev.flip = (st.ev.flip || 0) + 1; const p = g.at(h.s, 0); v.place(p[0], p[1], Math.atan2(-p[2], p[3])); P.plan(h.s); } }
    if (h.hunting && Math.hypot(h.veh.v[0], h.veh.v[2]) < 0.4 && h.rest <= 0) st.still += DT; if (process.env.TR && st.n % 120 === 0) console.log(t.toFixed(0), "s", h.s.toFixed(0), "l", g.of(v.p[0], v.p[2])[1].toFixed(0), "v", v.fwdSpeed.toFixed(1), h.mode, "d", h.dist.toFixed(0), "bv", Math.hypot(h.veh.v[0], h.veh.v[2]).toFixed(1), "press", h.press.toFixed(2), "see", +h.sees, "hear", +h.hears, "loud", h.loud && h.loud.toFixed(0), h.boat, "up", v.upY.toFixed(2), "y", v.p[1].toFixed(1), v.p[0].toFixed(0), v.p[2].toFixed(0));
  }
  return { h, v, st, t };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  // ---- the ground
  const plain = await loadWorld("k10", false); await plain.want(3000, 400, 400); let first = null;
  for (const seed of [1, 2, 7]) {
    const { w, g } = await jungle(seed), at = "seed " + seed; if (!first) first = { w, g };
    let crack = 0; for (const a of w.near.values()) { const b = w.near.get(KEY(a.tx + 1, a.tz)), c = w.near.get(KEY(a.tx, a.tz + 1)); for (let j = 0; j < 129; j++) { if (b) crack = Math.max(crack, Math.abs(a.h[j * 129 + 128] - b.h[j * 129])); if (c) crack = Math.max(crack, Math.abs(a.h[128 * 129 + j] - c.h[j])); } } ok(crack < 0.005, at + ": no crack between two squares of ground (" + crack.toFixed(3) + " m)");
    for (const t of g.tracks) { let worst = 0, thick = 0; for (let i = 3; i < t.pts.length; i++) { const a = t.pts[i - 3], b = t.pts[i]; worst = Math.max(worst, Math.abs(w.height(...a) - w.height(...b)) / Math.hypot(a[0] - b[0], a[1] - b[1])); if (g.cover(...b) > 0.4) thick++; } ok(worst < 0.45, at + ": a " + t.kind + " is never too steep (" + worst.toFixed(2) + ")"); ok(!thick, at + ": nothing grows on a " + t.kind); }
    const deep = g.creek.pts.map(p => w.waterDepth(p[0], p[1], w.height(...p))); ok(Math.min(...deep) > 0.1 && Math.max(...deep) < 0.45, at + ": the creek is shallow all the way"); ok(g.nooks.length >= 12 && g.nooks.every(n => g.cover(n.x + 5.5, n.z) + g.cover(n.x - 5.5, n.z) + g.cover(n.x, n.z + 5.5) + g.cover(n.x, n.z - 5.5) > 1), at + ": nooks to hide in, in the thick of it (" + g.nooks.length + ")"); ok(g.logs.length >= 2, at + ": giants across the road");
    for (const l of g.logs) ok(g.loops.some(t => t.s0 > l.s + 15 && t.s1 < l.s - 15), at + ": a way round the one at " + l.s.toFixed(0)); let wide = 0, n = 0; for (let s = END; s < START; s += 40) for (const l of [-170, 170]) { n++; if (w.nearTile(...g.at(s, l))) wide++; } ok(wide === n, at + ": close-up ground 170 m either side all the way");
    if (seed === 1) { let same = 0, all = 0; for (let s = 2700; s < 3300; s += 3) for (const l of [-3, -1.5, 0, 1.5, 3]) { const [x, z] = g.at(s, l); all++; if (Math.abs(plain.height(x, z) - w.height(x, z)) < 0.03) same++; } ok(same / all > 0.97, "the road itself is the road everybody drives (" + same + " of " + all + ")"); }
  }
  console.log("ground looked at");
  // ---- hunts
  if (!process.env.GROUND) for (const level of LEVELS) for (const rig of RIGS) for (let k = 0; k < N; k++) { const r = hunt(first, rig, level, 10 + k * 7), h = r.h, at = level + " " + rig + " #" + k; console.log(`${level.padEnd(6)} ${rig.padEnd(18)} ${h.state.padEnd(6)} ${h.t.toFixed(0).padStart(4)}s left ${h.left.toFixed(0).padStart(4)} health ${h.health.toFixed(0).padStart(3)} near ${h.closest.toFixed(0)} lost ${h.lost} ms ${(r.st.ms / r.st.n).toFixed(2)} stood ${r.st.still.toFixed(0)}s ` + JSON.stringify(r.st.ev));
    ok(h.over, at + ": it ends one way or the other"); ok(h.closest < 40, at + ": the animal gets to you"); ok(r.st.ms / r.st.n < 2, at + ": a step costs little"); ok(h.veh.p.every(Number.isFinite), at + ": the animal is somewhere"); }
  console.log(bad ? bad + " failed" : "Hunted check passed."); process.exit(bad ? 1 : 0);
}
