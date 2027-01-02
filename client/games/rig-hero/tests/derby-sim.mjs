// Whole derbies with no browser: how long a heat lasts, who wins, and what a step costs.
//   node client/games/rig-hero/tests/derby-sim.mjs [heats] [level] [rig,rig,...]   (heats run side by side, one process each)
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { CLAY, Damage, DerbyDriver, Heat, Pit, grid, armsOf, WAIT_OF, ROUND_OF, HELD, ray, strike, blasted, ceiling, rotors } from "../js/derby-core.js";
import { carried, blow, struck } from "../js/diggers.js";
import { Yard } from "../js/derby-arenas.js";
import { turn, formOf, along, wants } from "../js/coppersmith.js";
import { blow as bitten, struck as thrown } from "../js/beasts.js";
import { MAGS, LASER, loaded, spend, reload } from "../js/mags.js";

const SHELL = 420;      // m/s, SPEED in js/cannon.js
export const REST = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
export async function pitWorld() { const w = await loadWorld("k4"); const pit = new Pit(38, 25, 13, w.meta.arena.y); pit.w = w; w.props = pit; w.clay = CLAY; return { w, pit }; }
// The same pit as one of the other arenas (js/derby-arenas.js), in a game where wrecked rigs come back or not.
export function lay(pit, id, back = false) { pit.a = 38; pit.b = 25; pit.r = 13; if (pit.ground == null) pit.ground = pit.y0; pit.yard = id === "pit" ? null : new Yard(id, [38, 25, 13], pit.ground, back); pit.y0 = pit.yard ? pit.yard.y0 : pit.ground; if (pit.w) pit.w.sea = pit.yard ? pit.yard.sea : null; return pit; }
export function field(w, pit, rigs, level, seed = 1, wild = "") {
  w.restore(); if (pit.yard) lay(pit, pit.yard.id, pit.yard.back); const cars = [...rigs, ...(wild ? [wild] : [])].map((id, k) => { const veh = new Vehicle(RIG[id], new Set(), w), c = { veh, name: RIG[id].name, id, k, arms: armsOf(RIG[id]), ready: {} }; c.dmg = new Damage(RIG[id], veh); c.drv = new DerbyDriver(level, seed * 31 + k * 7 + 1); const g = grid(pit, k, rigs.length); veh.place(g.x, g.z, g.hd); for (let i = 0; i < 60; i++) veh.step(1 / 60, REST); if (wild && k === rigs.length) { c.wild = true; c.gate = seed % 2 ? 1 : -1; } return c; });
  return cars;
}
export function heat(w, pit, cars, max = 480, till = null, play = null) {      // till: stop once this says so
  let ms = 0, n = 0, hits = 0; const H = new Heat(pit, cars, (e, h) => { if (e === "hit") hits++; if (play && play.told) play.told(e, h, H); }, play), aim = (c, k) => { const m = c.veh.m, G = c.drv.goal && c.drv.goal.veh, T = G && (c.veh.rig.cannon || rotors(G)) && G; if (T) { const o = c.drv.off || [0, 0], q = [0, 1, 2].map(i => T.p[i] - c.veh.p[i] + (i === 1 ? 0 : o[i >> 1])), L = Math.hypot(...q) || 1; if (k === "shell" && rotors(T)) for (const i of [0, 2]) q[i] -= T.v[i] * (L / SHELL + 0.1); /* (a shell takes a moment to get there, and nobody leads it) */ const up = Math.asin(q[1] / L), side = Math.acos(Math.min(1, -(q[0] * m[6] + q[2] * m[8]) / (Math.hypot(q[0], q[2]) || 1))); if ((k === "shell" || k === "gun" && c.veh.rig.tracks) && up > 0.349 || !c.veh.rig.cannon && (side > 1.05 || up > 0.5) || k === "hydra" && side > 0.65) return null; return q.map(x => x / L + (rotors(c.veh) ? (Math.random() - 0.5) * (k === "hydra" ? 0.09 : 0.05) : 0)); } /* (a turret turns to it) */ return [-m[6], -m[7], -m[8]]; };
  while (H.t < max && !H.done && !(till && till(H))) {
    const t = H.t;
    for (const c of cars) {
      if (c.gone) continue; if (c.dmg.dead && t - c.outT > 2 && Math.hypot(...c.veh.v) < 0.12) continue;      // (as in the game: a dead rig at rest costs nothing)
      if (rotors(c.veh)) ceiling(c.veh, c.dmg, true); const inp = c.dmg.drive(c.drv.input(1 / 60, c, cars, pit)); c.dmg.step(1 / 60, inp.drive); const t0 = performance.now(); c.veh.step(1 / 60, inp); ms += performance.now() - t0; n++; c.veh.events.length = 0;
      if (!isFinite(c.veh.p[0]) || !c.coming && pit.out(c.veh.p[0], c.veh.p[2]) > (pit.yard && pit.yard.gaps ? 60 : 3)) throw new Error(c.name + " is out of the pit");
      let on = true; if (c.veh.rig.tracks && !c.veh.rig.tracks.legs && c.drv.goal && rotors(c.drv.goal.veh)) { const T = c.drv.goal.veh, m = c.veh.m, x = T.p[0] - c.veh.p[0], y = T.p[1] - c.veh.p[1], z = T.p[2] - c.veh.p[2], want = Math.atan2(x * m[0] + z * m[2], -(x * m[6] + z * m[8])), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), d = wrap(want - (c.tur || 0)); c.tur = wrap((c.tur || 0) + Math.max(-0.7 / 60, Math.min(0.7 / 60, d))); on = Math.abs(d) < 0.05 && Math.atan2(y, Math.hypot(x, z)) < 0.349; }      // (a tank's turret takes its time to come round to something that flies past)
      const id = c.dmg.dead ? "" : c.drv.trigger(1 / 60, c, c.arms, q => on && !(c.ready[q] > t) && loaded(c.veh, q) && !(c.shoot && c.shoot.id === q)); reload(c.veh, 1 / 60); if (id) { c.ready[id] = t + (MAGS[id] ? 0 : WAIT_OF[id] || 7); c.shoot = { id, t: id === "minis" ? 5 : 3 }; }
      // (the game's own guns are in js/gadgets.js: here each fires straight ahead at its real rate)
      if (c.shoot && (c.shoot.t -= 1 / 60) > 0) { const k = ROUND_OF[c.shoot.id], rate = { cannon: 1 / 0.2, gun: 2 / 0.11, mini: 4 / 0.03, chin: 1 / 0.096, hydra: 2 / 0.55 }[k], one = k === "rocket" || k === "shell", d = aim(c, k), q = d && (rate || one) && ray(cars, c.veh, c.veh.p, d), h = q && pit.yard && pit.yard.blocked(c.veh.p, c.veh.p.map((x, i) => x + d[i] * q.t)) ? null : q; if (h) c.idle = 0; if (h && k === "hydra") { if (Math.random() < rate / 60) { const p = [0, 1, 2].map(i => c.veh.p[i] + d[i] * h.t); blasted(cars, "hydra", c.veh, ...p, s => strike(cars, s, t)); } } else if (h) strike(cars, { kind: k, by: c.veh, veh: h.car.veh, power: one ? 1 : rate / 60 * (HELD[k] || 1) * (k === "cannon" && c.veh.rig.beams ? LASER : 1), at: h.at, dir: d }, t); if (one) c.shoot = null; else if (rate && spend(c.veh, c.shoot.id, rate / 60)) c.shoot = null; }
    }
    if (pit.yard) for (const c of cars) if (!c.gone) for (const wh of c.veh.wheels) pit.yard.press(wh, 1 / 60);
    // the Coppersmith changes as the game has it do (js/coppersmith.js, Forms)
    for (const c of cars) if (c.veh.rig.morph) { const v = c.veh, F = formOf(v), w = wants(c, 1 / 60); if (w !== !!F.to) { F.to = w ? 1 : 0; F.open = 1.35; if (v.tool) { v.tool.drop(); v.tool.mode = "rest"; } c.stood = (c.stood || 0) + 1; } if (along(F, 1 / 60)) { turn(v, !!F.to); c.dmg.reform(v.rig, v); c.arms = armsOf(v.rig); } if (v.rig.bot) c.afoot = (c.afoot || 0) + 1 / 60; }
    for (const c of cars) { const v = c.veh, T = v.tool; if (!T || c.gone || v.rig.bot && v.form.k < 1) continue; const beast = T.kind === "beast"; if (beast) { T.hurt = 1 - c.dmg.health / 100; T.out = !!c.dmg.dead; }
      if ((beast || T.kind === "arm") && !T.near) T.near = () => cars.filter(q => q !== c && !q.gone).map(q => q.veh); c.drv.work(1 / 60, c, cars); if (T.mode === "hold" && T.prey) carried(T.prey, T.hang(T.prey), 1 / 60); while (T.events && T.events.length) { const E = T.events.shift(), B = (beast ? bitten : blow)(v, E); c.did = c.did || {}; c.did[E.e] = (c.did[E.e] || 0) + 1; if (B) strike(cars, B, t); (beast ? thrown : struck)(v, E); if (beast && E.e === "flinch") { const q = cars.find(q => q.veh === E.veh); if (q) q.drv.dazed = Math.max(q.drv.dazed || 0, 0.9 + 0.9 * E.power); } } }
    H.step(1 / 60);
  }
  return { t: H.t, out: H.out, hits, ms: ms / n, H };
}
const MIXED = "toyota-older,chevy-k5,defender-classic,ford-f150-raptor-r,ford-bronco";
if (process.argv[1].endsWith("derby-sim.mjs")) {
  const n = +process.argv[2] || 6, level = process.argv[3] || "medium", list = process.argv[4] || MIXED, one = process.argv[5] === "one" ? +process.argv[6] : 0;
  if (one) {
    const rigs = list.split(","), { w, pit } = await pitWorld(), cars = field(w, pit, rigs, level, one), r = heat(w, pit, cars), win = r.H.winner ? [r.H.winner] : [];
    console.log(`heat ${one}: ${r.t.toFixed(0)} s, ${r.hits} hits, ${r.ms.toFixed(2)} ms a step | WON ${win.map(c => c.id).join("+")} | ${r.out.map(c => `${c.id} ${c.outT.toFixed(0)}s ${c.dmg.dead}`).join(", ")} | parts off ${cars.map(c => Object.values(c.dmg.parts).filter(x => x <= 0).length).join(" ")} | flat/gone ${cars.map(c => c.dmg.flats + "/" + c.dmg.lost).join(" ")} | faults ${cars.map(c => (c.dmg.bias ? "S" : "") + (c.dmg.rad <= 0 ? "R" : "") + (c.dmg.armsOut ? "W" : "") || "-").join(" ")} ${cars.filter(c => c.stood).map(c => `| dealt ${c.dmg.given | 0}, took ${c.dmg.taken | 0}, engine ${c.dmg.engine | 0}, stood or folded ${c.stood} times, ${c.afoot | 0} s on foot, ${JSON.stringify(c.did)}`).join("")}`);
  } else {
    const { spawn } = await import("node:child_process"), os = await import("node:os"), wins = {}; let k = 0;
    const run = async () => { while (k < n) { const seed = ++k; await new Promise(ok => { const p = spawn(process.execPath, [process.argv[1], "1", level, list, "one", String(seed)]); let o = ""; p.stdout.on("data", d => o += d); p.stderr.on("data", d => o += d); p.on("close", () => { process.stdout.write(o); const m = /WON (\S+)/.exec(o); if (m) wins[m[1]] = (wins[m[1]] || 0) + 1; ok(); }); }); } };
    await Promise.all(Array.from({ length: Math.max(1, os.cpus().length - 1) }, run)); console.log("wins", wins);
  }
}
