// node tests/tank.mjs : the tank drives like a tank. Made-up ground, no browser: how fast it goes, stops, climbs, turns on the
// spot, crosses a ditch and climbs a step, what it does to a car, and that its shell does what it should.
import { Vehicle } from "../js/physics.js";
import { World } from "../js/world.js";
import { RIG } from "../js/rigs.js";
import { touch } from "../js/contact.js";
import { ROCK, SAND, DIRT, MUD, SNOW, ASPHALT, ICE, PACKED } from "../js/surfaces.js";
let bad = 0;
const check = (name, ok, detail) => { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; };
const P = World.prototype, MPH = 2.23694;
function world(base, surf) {
  const height = (x, z) => base(x, z) - (w.rutN ? w.rutAt(x, z) : 0);
  const w = { boards: [], waters: [], ruts: new Map(), rutN: 0, _rb: null, _rbk: -1, rutAt: P.rutAt, _rutSet: P._rutSet, press: P.press, fill: P.fill, height, ground: height,
    normal(x, z, o, e = 0.35) { const dx = height(x + e, z) - height(x - e, z), dz = height(x, z + e) - height(x, z - e), l = Math.hypot(dx, 2 * e, dz); o[0] = -dx / l; o[1] = 2 * e / l; o[2] = -dz / l; return o; },
    surface: () => surf, tread: () => 1, board: () => false, waterDepth: () => 0 };
  return w;
}
const I = (o = {}) => ({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false, ...o }), HOLD = I({ brake: 1, handbrake: true });
const run = (v, secs, inp, each) => { for (let t = 0; t < secs; t += 1 / 60) { v.step(1 / 60, typeof inp === "function" ? inp(t) : inp); if (each && each(t) === false) return t; } return secs; };
const tank = (w, x = 0, z = 0, hd = 0, gear = []) => { const v = new Vehicle(RIG["m1-abrams"], gear, w); v.place(x, z, hd); run(v, 1.5, HOLD); return v; };
const flat = s => world(() => 0, s);

{ const v = tank(flat(DIRT)), y = v.p[1] - v.cgH; check("it stands on its tracks", Math.abs(y) < 0.03 && v.wheels.every(o => o.contact) && Math.abs(v.pitch) < 0.01, "hull " + (y * 100).toFixed(1) + " cm from its height, pitch " + (v.pitch * 57.3).toFixed(2) + " deg");
  const x0 = v.p[0], z0 = v.p[2]; run(v, 20, HOLD); check("it stays where it is put", Math.hypot(v.p[0] - x0, v.p[2] - z0) < 0.01, (Math.hypot(v.p[0] - x0, v.p[2] - z0) * 1000).toFixed(1) + " mm in 20 s"); }
{ const v = tank(flat(ASPHALT)); const t20 = run(v, 30, I({ drive: 1 }), () => v.fwdSpeed * MPH < 20); run(v, 40, I({ drive: 1 })); const top = v.fwdSpeed * MPH, z = v.p[2], x = v.p[0];
  check("0 to 20 mph (the real one: 7.2 s)", t20 > 4.8 && t20 < 9, t20.toFixed(1) + " s"); check("governed at 42 mph", top > 39 && top < 43, top.toFixed(1) + " mph"); check("it runs straight", Math.abs(x) < 0.5, (x * 100).toFixed(1) + " cm off in " + (-z).toFixed(0) + " m");
  run(v, 12, I({ brake: 1 }), () => v.fwdSpeed > 0.05); check("it stops from top speed", z - v.p[2] < 45, (z - v.p[2]).toFixed(1) + " m"); }
{ const v = tank(flat(DIRT)); let a = 0, h = v.heading(); const x0 = v.p[0], z0 = v.p[2]; const t = run(v, 40, I({ steer: 1 }), () => { const n = v.heading(); let d = n - h; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; a += d; h = n; return a < 2 * Math.PI; });
  check("it turns on the spot, to the right", t < 16 && Math.hypot(v.p[0] - x0, v.p[2] - z0) < 1, "all the way round in " + t.toFixed(1) + " s, " + Math.hypot(v.p[0] - x0, v.p[2] - z0).toFixed(2) + " m from where it stood"); }
for (const [name, s] of [["sand", SAND], ["mud", MUD], ["snow", SNOW], ["packed snow", PACKED], ["ice", ICE]]) { const v = tank(flat(s)); run(v, 12, I({ drive: 0.18 })); const slow = v.fwdSpeed; run(v, 15, I({ drive: 1 })); check("it does not bog in " + name, slow > 1.5 && v.fwdSpeed * MPH > 20, (slow * MPH).toFixed(1) + " mph on a touch of the pedal, " + (v.fwdSpeed * MPH).toFixed(1) + " flat out"); }
{ const g = 0.6, v = tank(world((x, z) => z < -6 ? (-6 - z) * g : 0, DIRT)); run(v, 25, I({ drive: 1 })); check("it climbs a 60% grade", -v.p[2] > 30 && v.fwdSpeed * MPH > 3, (-v.p[2]).toFixed(0) + " m, " + (v.fwdSpeed * MPH).toFixed(1) + " mph"); const z = v.p[2]; run(v, 8, HOLD); run(v, 5, HOLD); const z1 = v.p[2]; run(v, 5, HOLD); check("and holds there on its brakes", Math.abs(v.p[2] - z1) < 0.02, ((v.p[2] - z1) * 100).toFixed(1) + " cm in 5 s"); }
{ const v = tank(world((x, z) => z < -8 && z > -10.7 ? -3 : 0, DIRT)); run(v, 14, I({ drive: 0.3 })); check("it drives over a 9 ft ditch", -v.p[2] > 18 && v.p[1] > 0.9, (-v.p[2]).toFixed(0) + " m"); }
{ const v = tank(world((x, z) => 1.0 * Math.max(0, Math.min(1, (-8 - z) / 0.25)), DIRT)); let most = 0; run(v, 16, I({ drive: 0.45 }), () => { most = Math.max(most, v.pitch); }); check("it climbs a 40 in step", -v.p[2] > 14 && v.p[1] > 1.9 && v.upY > 0.98, (-v.p[2]).toFixed(1) + " m, nose up " + (most * 57.3).toFixed(0) + " deg"); }
{ const v = tank(flat(DIRT)); run(v, 6, I({ drive: 0.6 })); const h0 = v.heading(); run(v, 2, I({ drive: 0.6, steer: 0.5 })); check("rolling, it turns the way it is steered", v.heading() - h0 > 0.3, ((v.heading() - h0) * 57.3).toFixed(0) + " deg in 2 s at " + (v.fwdSpeed * MPH).toFixed(0) + " mph");
  run(v, 6, I({ brake: 1 })); const h1 = v.heading(); run(v, 5, I({ drive: -0.6, reverse: true, steer: 0.5 })); check("backwards, the nose swings the other way", v.heading() - h1 < -0.2 && v.fwdSpeed < -1, ((v.heading() - h1) * 57.3).toFixed(0) + " deg at " + (v.fwdSpeed * MPH).toFixed(1) + " mph"); }
{ const w = flat(DIRT), v = tank(w), c = new Vehicle(RIG["suzuki-jimny"], [], w); c.place(0, -9, Math.PI / 2); let hit = 0; run(v, 6, I({ drive: 0.5 }), () => { c.step(1 / 60, HOLD); hit = Math.max(hit, touch(v, c)); }); check("a parked car does not stop it", v.fwdSpeed > 3 && -c.p[2] > 11, "met at " + (hit * MPH).toFixed(1) + " mph, still doing " + (v.fwdSpeed * MPH).toFixed(1)); }
{ const v = tank(flat(DIRT)); v.tracks.thrown[1] = true; const h = v.heading(); run(v, 5, I({ drive: 0.5 })); check("with its right track off it only turns", Math.abs(v.heading() - h) > 0.3, ((v.heading() - h) * 57.3).toFixed(0) + " deg"); }
{ const v = tank(world((x, z) => 0.5 * Math.sin(x * 0.9) * Math.cos(z * 0.7) + 0.2 * Math.sin(z * 2.3 + x), ROCK), 1.7, 0); let worst = 1; const t0 = performance.now(); run(v, 30, t => I({ drive: 0.5, steer: Math.sin(t) }), () => { worst = Math.min(worst, v.upY); }); const ms = (performance.now() - t0) / 1800; check("rough ground does not throw it about", worst > 0.75 && isFinite(v.p[1]), "most lean " + (Math.acos(worst) * 57.3).toFixed(0) + " deg, " + ms.toFixed(2) + " ms a step"); }
// The gun, in a game with nothing drawn and no sound.
{ const { Cannon, arm, train, muzzle, inside, RELOAD } = await import("../js/cannon.js");
  const w = Object.assign(flat(DIRT), { meta: {} }), v = tank(w), jeep = new Vehicle(RIG["jeep-wrangler-jl"], [], w), other = tank(w, 60, 0); jeep.place(0, -80, Math.PI / 2); run(jeep, 1, HOLD);
  const struck = [], none = () => {}, g = { owns: () => true, world: w, rig: jeep.rig, veh: jeep, scene: { add: none, remove: none }, camera: { position: { x: 0, y: 5, z: 12 } }, settings: { quality: "high" }, parts: { emit: none }, sound: {}, remotes: new Map(), rigs: () => [{ veh: v, seen: true }, { veh: other, seen: true }], strike: s => struck.push(s) };
  const c = new Cannon(g), G = arm(v); const lay = p => { G.aim = p; let t = 0; while (train(v, 1 / 60) > 0.002 && t < 20) t += 1 / 60; return t; };
  const round = lay([0, 1, 200]); check("the turret comes all the way round", round > 3.5 && round < 6, round.toFixed(1) + " s (the real one: 4.5)");
  lay([jeep.p[0], jeep.p[1], jeep.p[2]]); const m = muzzle(v, []); check("it lays on what it is aimed at", m[5] < -0.99 && Math.abs(m[0]) < 0.1, "barrel " + m.slice(3).map(n => n.toFixed(3)).join(", ") + ", " + m[1].toFixed(2) + " m up");
  check("it fires, and not again before it is loaded", c.fire(v, null) === true && c.fire(v, null) === false && Math.abs(G.load - RELOAD) < 0.01, G.load.toFixed(1) + " s to load");
  check("firing rocks the hull", Math.abs(v.w[0]) > 0.2 && v.v[2] > 0.3, "pitching " + (v.w[0] * 57.3).toFixed(0) + " deg/s, pushed back " + v.v[2].toFixed(2) + " m/s");
  const z0 = jeep.p[2]; let up = 0; for (let t = 0; t < 4; t += 1 / 60) { c.update(1 / 60); jeep.step(1 / 60, HOLD); v.step(1 / 60, HOLD); train(v, 1 / 60); up = Math.max(up, jeep.p[1]); }
  const s = struck.find(q => q.veh === jeep) || {}; check("a hit throws a Jeep", s.direct === true && z0 - jeep.p[2] > 1 && up > 1.2 && Number.isFinite(jeep.p[0]), (z0 - jeep.p[2]).toFixed(1) + " m back, " + up.toFixed(1) + " m up"); check("and says what it hit", s.kind === "shell" && s.by === v && s.power === 1 && s.at.length === 3 && s.speed > 300, "at " + (s.at || []).map(n => n.toFixed(1)).join(", "));
  check("the tank that fired is still where it stood", Math.hypot(v.p[0], v.p[2]) < 0.6, Math.hypot(v.p[0], v.p[2]).toFixed(2) + " m"); check("nothing is left in the air", c.shells.length === 0 && inside(v, v.p[0], v.p[1], v.p[2]) && !inside(v, 9, 1, 0), "0 shells");
  // a shell past nothing at all, and one tank at another: heavy enough to stay on the ground
  for (let t = 0; t < 2; t += 1 / 60) train(v, 1 / 60); struck.length = 0; lay([...other.p]); c.fire(v, null); let hop = 0; const y0 = other.p[1]; for (let t = 0; t < 2; t += 1 / 60) { c.update(1 / 60); other.step(1 / 60, HOLD); hop = Math.max(hop, other.p[1] - y0); }
  check("another tank only shrugs", struck.some(q => q.veh === other && q.direct) && hop < 0.35, (hop * 100).toFixed(0) + " cm"); }
console.log(bad ? bad + " failed" : "Tank check passed."); process.exitCode = bad ? 1 : 0;
