// node tests/heist.mjs [k20,k21] [rig,rig]: the police chase without a browser (js/heist-core.js): whole chases with a stand-in driver, in
// both cities, in all kinds of rigs, at every level. It looks at whether the police drive (get to you, are not stuck in walls), whether a
// chase can be won and lost, and what it costs to run.    N=3 chases of each kind     LEVEL=easy,medium,hard     LOG=1 what happens, as it happens
//   JOB=bank,truck,museum,tram,prison     BAGS=3 how many it takes before it runs     GADGET=smoke     CREW=blocker,lookout     HABITS=paint,garage what the detective knows     WAY=quiet,loud     TROUBLE=house,water,driver what goes wrong     BIG=1 the big score     QUILL=1 the detective in person
// The driver is a guess at an ordinary player: knows the streets, slows for bends, turns off when a police car is close, no tricks.
import fs from "node:fs";
import path from "node:path";
const paint = new Proxy({}, { set: () => true, get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (a, b, c, d) => ({ data: new Uint8ClampedArray(4 * (c || a) * (d || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { fonts: { load: async () => [], check: () => true }, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paint, append() {}, addEventListener() {} }), createElementNS: () => ({ style: {}, addEventListener() {} }) };
globalThis.window = globalThis; globalThis.location = { search: "" }; globalThis.matchMedia = () => ({ matches: false });
const { loadWorld, ROOT } = await import("./harness.mjs"), THREE = await import("../vendor/three.module.min.js"), { City } = await import("../js/city.js"), { Vehicle } = await import("../js/physics.js"), { RIG } = await import("../js/rigs.js"), { Chase, Roads, along, steerTo, rnd } = await import("../js/heist-core.js");

const DT = 1 / 60, IDS = (process.argv[2] || "k20,k21").split(","), RIGS = (process.argv[3] || "jeep-wrangler-jl,toyota-supra-mk4").split(","), N = +(process.env.N || 2), LEVELS = (process.env.LEVEL || "medium").split(","), LOG = !!process.env.LOG, list = (k, d) => (process.env[k] || d || "").split(",").filter(Boolean), JOBS = list("JOB", "bank"), BAGS = +(process.env.BAGS || 3);
export const cities = {};
export async function place(id) { if (cities[id]) return cities[id]; const w = await loadWorld(id), data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", id, "city.json"))); const city = new City(new THREE.Scene(), w, data, "low", null); return cities[id] = { w, data, city }; }
// The stand-in: goes for the gold, then runs, turning off the line the police are on.
class Runner {
  constructor(ch, v, roads, seed) { this.bags = BAGS; this.ch = ch; this.v = v; this.R = roads; this.r = rnd(seed); this.Q = []; this.t = 0; this.stuck = 0; this.back = 0; this.v.wideOwn = true; }
  input(dt) {
    const { v, ch, R } = this, m = v.m, x = v.p[0], z = v.p[2], fl = Math.hypot(m[6], m[8]) || 1, fx = -m[6] / fl, fz = -m[8] / fl, sp = v.fwdSpeed; let top = Math.min(38, (v.redV || 40) * 0.9), stop = false;
    const J = ch.job, g = J.goal(); this.full = ch.bars >= this.bags || !g; if (this.full && !this.fled) { this.fled = true; this.t = 0; }
    if (!this.full) {
      // to the job, and what it takes: stand by a pile, ram a truck, keep beside a tram
      let gx = g.x, gz = g.z, hold = 4; if (J.id === "prison") { gx = J.dx + J.lay.target.tx * 9; gz = J.dz + J.lay.target.tz * 9; hold = 3; if (J.lit && ch.state === "go") { gx += J.lay.target.tx * 16; gz += J.lay.target.tz * 16; } }
      if (J.id === "tram" || J.id === "truck" && !J.open) { const q = J.id === "tram" ? J.cars[1] : J.veh, d = Math.hypot(q.p[0] - x, q.p[2] - z); if (d < 32) { const ux = -q.m[6], uz = -q.m[8], tv = Math.hypot(q.v[0], q.v[2]), side = this.sd || (this.sd = 1); let ax = q.p[0], az = q.p[2], want = tv + 9; if (J.id === "tram") { const o = 2.5 / 2 + v.rig.w / 2 + 1.5, al = (x - q.p[0]) * ux + (z - q.p[2]) * uz; ax += -uz * o * side + ux * (al + 9); az += ux * o * side + uz * (al + 9); want = tv - al * 0.5; }
        const err = Math.atan2(Math.sin(Math.atan2(ax - x, -(az - z)) - v.heading()), Math.cos(Math.atan2(ax - x, -(az - z)) - v.heading())); if (this.back > 0) { this.back -= dt; return { drive: -1, brake: 0, steer: 0, reverse: true, handbrake: false }; } if (Math.abs(sp) < 0.8) { if ((this.stuck += dt) > 1) { this.stuck = 0; this.back = 1.5; } } else this.stuck = 0; return steerTo(v, err, Math.hypot(ax - x, az - z), want); } }
      const d = Math.hypot(gx - x, gz - z); if ((this.t -= dt) <= 0) { this.t = 0.5; R.field(gx, gz, 3000); R.way(x, z, fx, fz, 130, this.Q); this.Q.push(gx, gz); } top = Math.min(top, Math.sqrt(2 * 3.5 * Math.max(0, d - hold + 1))); stop = d < hold + 1; }
    else if ((this.t -= dt) <= 0) {
      this.t = 1.1; const near = ch.cops.filter(c => !c.out && !c.wreck); const E = ch.ways.exit, hid = E && ch.bars && !ch.seen && ch.unseen > 1.5 && Math.hypot(E.x - x, E.z - z) < 500; if (hid) this.goal = E; else      // the best of a few places to run for: far from every police car, and not past one to get there
      if (!this.goal || Math.hypot(this.goal.x - x, this.goal.z - z) < 60 || near.some(c => { const dx = c.veh.p[0] - x, dz = c.veh.p[2] - z, d = Math.hypot(dx, dz); return d < 60 && (dx * fx + dz * fz) / d > 0.6; })) {
        let best = -1e9; for (let k = 0; k < 40; k++) { const e = R.edges[Math.floor(this.r() * R.edges.length)], gx = R.x[e.a], gz = R.z[e.a], d = Math.hypot(gx - x, gz - z); if (d < 120 || d > 480 || e.w < 7) continue; let q = d * 0.1 + ((gx - x) * fx + (gz - z) * fz) / d * 60; for (const c of near) { const a = Math.hypot(c.veh.p[0] - gx, c.veh.p[2] - gz), dx = c.veh.p[0] - x, dz = c.veh.p[2] - z, b = Math.hypot(dx, dz) || 1; q += Math.min(a, 200) * 0.25 - Math.max(0, (dx * (gx - x) + dz * (gz - z)) / (b * d)) * 90 * Math.max(0, 1 - b / 120); } if (q > best) { best = q; this.goal = { x: gx, z: gz }; } } }
      if (this.goal) { const E = ch.ways.exit, d = E && this.goal === E ? Math.hypot(E.x - x, E.z - z) : 99; if (d < 40) { top = Math.sqrt(7 * Math.max(0, d - 4)); stop = d < 5; } R.field(this.goal.x, this.goal.z, 1400); R.way(x, z, fx, fz, 130, this.Q); }
    }
    if (ch.state === "search" && !this.R0) this.R0 = ch.t; if (!this.Q.length) return { drive: 0, brake: 1, steer: 0, reverse: false, handbrake: false }; const q = along(v, this.Q, top, 5.6); let want = stop ? 0 : q.want, ax = q.x, az = q.z, o = null;
    // round what is in the way
    for (const b of ch.blocks) { const dx = b.x - x, dz = b.z - z, f = dx * fx + dz * fz; if (f > 0 && f < 45 && Math.abs(-dx * fz + dz * fx) < 12) { let to = 0, far = -1; for (let s = -9; s <= 9; s += 1.5) { let r = 99; for (const c of b.cars) r = Math.min(r, Math.hypot(b.x - b.tz * s - c.p[0], b.z + b.tx * s - c.p[2])); r = Math.min(r, 5) - Math.abs(s) * 0.15; if (r > far) { far = r; to = s; } } ax = b.x - b.tz * to; az = b.z + b.tx * to; } }
    const err = Math.atan2(Math.sin(Math.atan2(ax - x, -(az - z)) - v.heading()), Math.cos(Math.atan2(ax - x, -(az - z)) - v.heading())), ld = Math.hypot(ax - x, az - z); if (Math.abs(err) > 0.7) want = Math.min(want, 6);
    if (this.back > 0) { this.back -= dt; return { drive: -1, brake: 0, steer: err > 0 ? -1 : 1, reverse: true, handbrake: false }; } if (Math.abs(sp) < 0.8 && want > 2) { if ((this.stuck += dt) > 1.3) { this.stuck = 0; this.again = this.last && Math.hypot(this.last[0] - x, this.last[1] - z) < 12 ? this.again + 1 : 0; this.last = [x, z]; this.back = 1.4 + Math.min(3, this.again * 0.6); } /* further back each time it is the same wall */ } else this.stuck = 0;
    return steerTo(v, err, ld, want);
  }
}
export async function chase(id, rig, level, seed, cap = 420, o2 = {}) {
  const { w, data, city } = await place(id); w.restore(); w.props = null; w.slicks = []; const v = new Vehicle(RIG[rig], new Set(), w, {}); city.t = 0; if (city.traffic) { for (const c of city.traffic.cars) { city.traffic._free(c); c.on = false; c.lane = c.link = null; } city.traffic.last = null; }
  const st = { ev: {}, near: 0, run: 0, slow: 0, cop: 0, log: [], first: null, ms: 0, sims: 0, max: 0 }, t0 = performance.now(), ch = new Chase({ level, city, world: w, data, town: id, seed, me: () => v, job: JOBS[0], gadget: process.env.GADGET, crew: list("CREW"), habits: Object.fromEntries(list("HABITS").map(k => [k, 3])), ...o2, say: (k, x) => { st.ev[k] = (st.ev[k] || 0) + 1; if (LOG && !/crash$|dent|block!/.test(k)) console.log("   " + ch.t.toFixed(0) + "s", k, typeof x === "string" ? x : x && x.worth || x && x.name || x && x.kind || "", k === "wreck" ? x.by + " " + x.veh.p.map(a => a.toFixed(0)) + " up " + x.veh.upY.toFixed(2) + " " + x.hurt.toFixed(0) : ""); } }); st.load = performance.now() - t0;
  const a0 = ch.from(); v.place(a0.x, a0.z, a0.h); ch.begin(); const R = Object.assign(Object.create(Roads.prototype), ch.roads, { D: new Float64Array(ch.roads.n), to: new Int32Array(ch.roads.n) }), run = new Runner(ch, v, R, seed + 7); const g = { veh: v, race: null, convoy: null, remotes: null, get heist() { return { chase: ch }; } };
  let t = 0, still = 0; for (; t < cap && !ch.over; t += DT) {
    const inp = run.input(DT); v.step(DT, inp); trunksOf(v, w); city.collide(v, v.rig.w * 0.55); v.events.length = 0; const a = performance.now(); ch.step(DT); const b = performance.now() - a; st.ms += b; st.sims++; st.max = Math.max(st.max, b); if (ch.shots && ch.on && ch.cops.some(c => !c.out && Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2]) < 16) && v.fwdSpeed > 8) ch.use(); if (Math.round(t * 60) % 3 === 0) { city.t += 3 * DT; if (city.traffic) city.traffic.step(g, 3 * DT); ch.update(3 * DT); }
    if (process.env.TR && Math.round(t * 60) % 60 === 0) console.log(t.toFixed(0), v.p[0].toFixed(0), v.p[2].toFixed(0), v.fwdSpeed.toFixed(1), JSON.stringify(inp), run.Q.slice(0, 6).map(a => a.toFixed(0)).join(" "));
    if (ch.on) { let d = 999; for (const c of ch.cops) if (!c.out && !c.wreck) { d = Math.min(d, Math.hypot(c.veh.p[0] - v.p[0], c.veh.p[2] - v.p[2])); st.cop++; if (Math.abs(c.veh.fwdSpeed) < 0.5) st.slow++; } st.run++; if (d < 40) st.near++; if (d < 25 && st.first === null) st.first = ch.t; }
    if (v.upY < 0.3) { still += DT; if (still > 2) { const q = R.near(v.p[0], v.p[2]); v.place(q.x, q.z, v.heading()); still = 0; st.ev.flip = (st.ev.flip || 0) + 1; } } else still = 0;
  }
  return { how: ch.over ? ch.state : ch.state + "?", ch, v, st, t };
}
import { trunks as trunksOf } from "../js/contact.js";

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log("FAIL", what); } };
  for (const job of JOBS) for (const id of IDS) for (const lv of LEVELS) for (const rig of RIGS) { let met = 0, ends = 0; for (let k = 0; k < N; k++) { const r = await chase(id, rig, lv, 100 + k * 17, 420, { job, trouble: process.env.TROUBLE || true, plan: { door: 1, exit: 0, swap: 0, second: "ford-bronco", way: process.env.WAY || "quiet" }, big: process.env.BIG ? { city: id, have: ["truck", "tram", "prison"] } : null, quill: process.env.QUILL ? { away: 1, got: 0, beat: 0, rest: 0, places: [] } : null }), s = r.st, c = r.ch, at = job + " " + id + " " + lv + " " + rig + " #" + k; if (s.near) met++; if (c.over) ends++;
    console.log(`${job.padEnd(6)} ${id} ${lv.padEnd(6)} ${rig.padEnd(18)} ${r.how.padEnd(7)} ${c.t.toFixed(0).padStart(4)}s heat ${c.top} near ${(100 * s.near / Math.max(1, s.run)).toFixed(0)}% first ${s.first === null ? "never" : s.first.toFixed(0) + "s"} stopped ${(100 * s.slow / Math.max(1, s.cop)).toFixed(0)}% ms ${(s.ms / s.sims).toFixed(2)} ` + "bars " + c.bars + " " + Math.round(c.take / 1000) + "k load " + s.load.toFixed(0) + " " + JSON.stringify(s.ev));
    ok(s.ev.alarm >= 1, at + ": the stand-in gets something on board"); ok(s.slow / Math.max(1, s.cop) < 0.3, at + ": the police keep moving"); ok(c.cops.every(q => q.veh.p.every(Number.isFinite)), at + ": every police car is somewhere"); ok(c.cops.filter(q => !q.out).length <= 8 && c.cops.length <= 14, at + ": never a crowd of them (" + c.cops.length + ")"); c.dispose(); ok(s.ms / s.sims < 3, at + ": a step of it costs little"); ok(!c.over || (c.state === "away") === (c.result().gold > 0), at + ": the gold is yours only if you got away"); }
    ok(met > 0 || N < 2, id + " " + lv + " " + rig + ": the police get near you"); }
  console.log(bad ? bad + " failed" : "Police chase check passed."); process.exit(bad ? 1 : 0);
}
