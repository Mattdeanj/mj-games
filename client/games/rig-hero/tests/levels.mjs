// How hard is each level for an ordinary person? (tests/person.mjs says what one is taken to be: a guess, not a measurement.)
//   node tests/levels.mjs drag [runs]             the quarter mile, both lanes in the same rig: who wins
//   node tests/levels.mjs derby [heats] [rivals]  whole heats in mixed rigs: where the person comes
//   node tests/levels.mjs race [trails] [seeds]   the short race: everybody's time, driven alone
// Several processes side by side; LEVELS=medium,hard and RIGS=a,b cut it down. "Levels check passed." if the levels come out in order.
import { spawn } from "node:child_process";
import os from "node:os";
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { rnd, bell, REACT, PersonDerby, PERSON, seat } from "./person.mjs";
const [, me, mode = "drag", A, B] = process.argv, LV = (process.env.LEVELS || "easy,medium,hard").split(","), DT = 1 / 60, HOLD = { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: true };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length, job = process.env.JOB ? JSON.parse(process.env.JOB) : null, out = x => console.log("@" + JSON.stringify(x));
async function all(jobs) {
  const got = []; let k = 0; const one = async () => { while (k < jobs.length) { const j = jobs[k++]; await new Promise(ok => { const p = spawn(process.execPath, [me, mode], { env: { ...process.env, JOB: JSON.stringify(j) } }); let o = ""; p.stdout.on("data", d => o += d); p.stderr.on("data", d => process.stderr.write(d)); p.on("close", () => { for (const l of o.split("\n")) if (l[0] === "@") got.push(JSON.parse(l.slice(1))); ok(); }); }); } };
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length - 1) }, one)); return got;
}

// ---- the strip: from the green to the quarter mile, reaction included, as the time slip has it
async function strip(rigId, runs) {
  const { DragDriver } = await import("../js/race-driver.js"), w = await loadWorld("k3"), o = {}, e = {}; w.pathAt(60, o); w.pathAt(1360, e); const n = Math.hypot(e.x - o.x, e.z - o.z), hx = (e.x - o.x) / n, hz = (e.z - o.z) / n, f = [0, 0, 0];
  const run = (drv, seed) => {
    w.restore(); const v = new Vehicle(RIG[rigId], new Set(), w), nose = () => { v.hook(1, f); return (f[0] - o.x) * hx + (f[2] - o.z) * hz; }; let a = -3; for (let k = 0; k < 2; k++) { v.place(o.x + hx * a, o.z + hz * a, Math.atan2(hx, -hz)); for (let i = 0; i < 90; i++) v.step(DT, HOLD); a += -0.12 - nose(); }
    const D = drv(v, rnd(seed)); let t = -1.5, wide = 0;
    for (; t < 60 && nose() < 402.336; t += DT) { const P = D.pedals(DT, t), s = nose() + 14 + v.fwdSpeed * 0.6, lat = D.drift ? D.drift(t) : 0, err = Math.atan2(o.x + hx * s - hz * lat - v.p[0], -(o.z + hz * s + hx * lat - v.p[2])) - v.heading(); v.step(DT, P && !P.brake ? { drive: P.drive, brake: 0, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(err), Math.cos(err)) * 2.2)), reverse: false, handbrake: false } : Object.assign({}, HOLD, P)); wide = Math.max(wide, Math.abs((v.p[2] - o.z) * hx - (v.p[0] - o.x) * hz)); if (t < 0 && nose() > 0.3) return { t: 99, wide }; }
    return { t, wide };
  };
  const person = [], late = rnd(7); for (let i = 0; i < 40; i++) person.push(Math.max(0.24, REACT[0] + bell(late) * REACT[1]));
  const base = run(() => ({ pedals: (dt, t) => t < 0.4 ? null : { drive: 1, brake: 0 } }), 1).t - 0.4, best = run(() => ({ pedals: (dt, t) => t < 0.15 ? { drive: 1, brake: 1 } : { drive: 1, brake: 0 } }), 1).t, r = { rig: rigId, base, best };
  for (const lv of LV) { const T = [], wide = []; for (let i = 0; i < runs; i++) { const q = run((v, x) => new DragDriver(v, lv, x), i + 1); T.push(q.t); wide.push(q.wide); } r[lv] = { t: mean(T), lo: Math.min(...T), hi: Math.max(...T), wide: Math.max(...wide), win: mean(T.flatMap(t => person.map(p => p + base < t ? 1 : 0))) }; }
  out(r);
}
async function heats(level, seed, rivals) {
  const { pitWorld, field, heat } = await import("./derby-sim.mjs"), pool = ["toyota-older", "chevy-k5", "ford-bronco", "defender-classic", "jeep-wrangler-jl", "toyota-fj40", "ford-f150-raptor-r", "rivian-r1t", "ineos-grenadier", "audi-quattro-s1", "porsche-gt3-rs", "dune-buggy", "suzuki-jimny", "delorean"], r = rnd(seed), mine = (process.env.RIGS || "jeep-wrangler-jl,ford-bronco,chevy-k5").split(",");
  const { w, pit } = await pitWorld(); for (let n = 0; n < 4; n++) {
    const rig = mine[(seed + n) % mine.length], L = pool.filter(x => x !== rig).sort(() => r() - 0.5).slice(0, rivals), cars = field(w, pit, [rig, ...L], level, seed * 10 + n), me = cars[0]; me.you = me.man = true; me.drv = new PersonDerby(seed * 10 + n);
    const q = heat(w, pit, cars, 420, () => me.outT != null), H = q.H, pos = H.done ? H.places.indexOf(me) + 1 : me.dmg.dead ? cars.filter(c => !c.dmg.dead).length + 1 : 1; out({ level, pos, t: me.outT ?? q.t, given: me.dmg.given, taken: me.dmg.taken, len: q.t });
  }
}
async function lap(id, level, seed) {
  const { Racer, raceEnd, gridSlot } = await import("../js/race-core.js"), w = await loadWorld(id), fin = raceEnd(w, "short"), rig = process.env.RIGS || "jeep-wrangler-jl"; w.restore();
  const r = new Racer(w, RIG[rig], ["air-lockers"], level === "person" ? PERSON : level, { finish: fin, seed }); if (level === "person") seat(r, seed); r.stand(gridSlot(0, 1, w.startS).s, 0); let t = 0, top = 0; for (; t < 2400 && !r.done; t += DT) { r.step(DT, t); top = Math.max(top, r.veh.fwdSpeed); } out({ id, level, t: r.done ? r.time : 2400, resets: r.resets, top: top * 2.237, km: fin / 1000 });
}
if (job) { if (mode === "drag") await strip(...job); else if (mode === "derby") await heats(...job); else await lap(...job); process.exit(0); }
let bad = 0; const fail = s => { bad++; console.log("FAIL " + s); }, two = x => x.toFixed(2), pc = x => Math.round(x * 100) + "%";
if (mode === "drag") {
  const rigs = (process.env.RIGS || "jeep-wrangler-jl,ford-bronco,toyota-older,ford-f150-raptor-r,rivian-r1t,porsche-gt3-rs,toyota-supra-mk4,delorean,unimog").split(",").filter(x => RIG[x]), G = await all(rigs.map(r => [r, +A || 14]));
  for (const g of G) console.log(g.rig.padEnd(20), "foot flat " + two(g.base), "best " + two(g.best), ...LV.map(l => `| ${l} ${two(g[l].t)} (${two(g[l].lo)} to ${two(g[l].hi)}, ${two(g[l].wide)} m wide) person wins ${pc(g[l].win)}`));
  const W = LV.map(l => mean(G.map(g => g[l].win))); console.log("a person wins: " + LV.map((l, i) => l + " " + pc(W[i])).join(", ")); for (let i = 1; i < W.length; i++) if (!(W[i] < W[i - 1] - 0.15)) fail(LV[i] + " is not clearly harder than " + LV[i - 1]);
} else if (mode === "derby") {
  const n = Math.ceil((+A || 24) / 4), k = +B || 4, G = await all(LV.flatMap(l => Array.from({ length: n }, (_, i) => [l, i + 1, k]))), W = LV.map(l => { const q = G.filter(g => g.level === l); console.log(`${l}: ${q.length} heats, the person comes ${two(mean(q.map(x => x.pos)))} of ${k + 1} on average, wins ${pc(mean(q.map(x => x.pos === 1 ? 1 : 0)))}, first or second ${pc(mean(q.map(x => x.pos < 3 ? 1 : 0)))}, lasts ${mean(q.map(x => x.t)).toFixed(0)} s, deals ${mean(q.map(x => x.given)).toFixed(0)}, takes ${mean(q.map(x => x.taken)).toFixed(0)}`); return mean(q.map(x => x.pos)); });
  for (let i = 1; i < W.length; i++) if (!(W[i] > W[i - 1] + 0.2)) fail(LV[i] + " is not clearly harder than " + LV[i - 1]);
} else {
  const ids = (A || "t10,t17,t38,k5,k7,k6").split(","), seeds = +B || 2, G = await all(ids.flatMap(id => ["person", ...LV].flatMap(l => Array.from({ length: seeds }, (_, i) => [id, l, i + 1]))));
  for (const id of ids) { const of = l => G.filter(g => g.id === id && g.level === l), P = mean(of("person").map(g => g.t)), T = LV.map(l => mean(of(l).map(g => g.t))); console.log(id.padEnd(4), `${two(of("person")[0].km)} km  person ${P.toFixed(0)} s (${of("person").map(g => g.t.toFixed(0) + (g.resets ? " put back " + g.resets : "")).join(", ")}, top ${mean(of("person").map(g => g.top)).toFixed(0)})`, ...LV.map((l, i) => `| ${l} ${T[i].toFixed(0)} s, ${pc(T[i] / P - 1)} (${of(l).map(g => g.t.toFixed(0) + (g.resets ? " put back " + g.resets : "")).join(", ")}, top ${mean(of(l).map(g => g.top)).toFixed(0)})`)); for (let i = 1; i < T.length; i++) if (!(T[i] < T[i - 1] * 0.97)) fail(id + ": " + LV[i] + " is not quicker than " + LV[i - 1]); }
}
if (bad) process.exit(1); console.log("Levels check passed.");
