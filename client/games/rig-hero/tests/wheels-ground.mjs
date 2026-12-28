// node tests/wheels-ground.mjs : the wheel as a thing with weight, width and spin, the axle under it, the ground it
// marks, the engine that turns it, the water round it and the air it pushes ("Wheels, axles and ground checks passed.").
// Each check drives made-up ground twice, with and without the one thing that should matter.
import { Vehicle, GEAR_LOAD } from "../js/physics.js";
import { World } from "../js/world.js";
import { RIG } from "../js/rigs.js";
import { DIRT, ROCK, SAND, MUD, SNOW, GRAVEL } from "../js/surfaces.js";

// Made-up ground with the real World's ruts, loose rocks and water (its own code, borrowed).
const P = World.prototype;
function world(heightFn, surf, extra = {}) {
  return { boards: [], waters: [], sea: null, wl: 0, ruts: new Map(), rutN: 0, _rb: null, _rbk: -1, rocks: [], rockGrid: new Map(), moved: [], nLoose: 0, hasRocks: false,
    rutAt: P.rutAt, _rutSet: P._rutSet, press: P.press, fill: P.fill, shove: P.shove, _gridRock: P._gridRock, rockAt: P.rockAt, waterDepth: P.waterDepth, flowAt: P.flowAt, featGrid: new Map(),
    base: heightFn, ground(x, z) { return this.base(x, z); }, nearTile: () => true,
    height(x, z) { return this.base(x, z) + (this.hasRocks ? this.rockAt(x, z) : 0) - (this.rutN ? this.rutAt(x, z) : 0); },
    normal(x, z, out, e = 0.35) { const dx = this.height(x + e, z) - this.height(x - e, z), dz = this.height(x, z + e) - this.height(x, z - e); const l = Math.hypot(dx, 2 * e, dz); out[0] = -dx / l; out[1] = 2 * e / l; out[2] = -dz / l; return out; },
    surface: typeof surf === "function" ? surf : () => surf, tread: () => 1, board: () => false, ...extra };
}
const IN = (drive = 0, brake = 0, steer = 0) => ({ drive, brake, steer, reverse: drive < 0, handbrake: false });
function rigOn(w, id = "jeep-wrangler-jl", gear = [], tc = "4H", at = [0, 0, 0]) { const v = new Vehicle(RIG[id], gear, w, {}); v.place(at[0], at[1], at[2]); v.setTC(tc); for (let t = 0; t < 1.5; t += 1 / 60) v.step(1 / 60, IN(0, 1)); return v; }
function go(v, secs, inp, each) { for (let t = 0; t < secs; t += 1 / 60) { v.step(1 / 60, typeof inp === "function" ? inp(t) : inp); if (each) each(t); } return v; }
let bad = 0;
function check(name, ok, detail) { console.log((ok ? "ok   " : "FAIL ") + name + "  (" + detail + ")"); if (!ok) bad++; }

// ---- 1. the wheel has weight and spin
{
  const v = rigOn(world(() => 0, ROCK)), sum = v.wheels.reduce((a, w) => a + w.N, 0);
  check("at rest the tyres carry the rig, and it sits where it did", Math.abs(sum / (v.mass * 9.81) - 1) < 0.01 && v.wheels.every(w => Math.abs(w.c - v.cs) < 0.004), `tyres carry ${(sum / (v.mass * 9.81) * 100).toFixed(1)}% of the weight`);
  // a sharp 9 cm bar at 20 mph: the wheel is thrown up and leaves the ground behind it
  const bar = world((x, z) => { const d = Math.abs(-z - 30); return d < 0.25 ? 0.09 * (1 - d / 0.25) : 0; }, DIRT), b = rigOn(bar); b.v[2] = -9;
  let air = 0; go(b, 4, IN(0.3), () => { if (!b.wheels[0].contact) air++; });
  check("a wheel thrown up by a bar comes off the ground and lands again", air >= 1 && air < 40 && b.upY > 0.97, `${air} frames in the air, rig upright`);
  // the same bar, a heavy wheel against a light one: 40s hop for longer than 33s
  const hop = g => { const r = rigOn(bar, "jeep-wrangler-jl", g); r.v[2] = -9; let n = 0; go(r, 4, IN(0.3), () => { if (!r.wheels[2].contact) n++; }); return { n, um: r.wheels[2].um }; };
  const small = hop(["tire-33"]), big = hop(["tire-40"]);
  check("a bigger tyre is more weight under the spring", big.um > small.um * 1.25, `33s ${small.um.toFixed(0)} kg a corner, 40s ${big.um.toFixed(0)} kg`);
  // spinning tyres keep spinning for a moment after the throttle is shut, and stop
  const ice = world(() => 0, SNOW), s = rigOn(ice, "jeep-wrangler-jl", [], "4L"); go(s, 0.6, IN(1));
  const spun = Math.max(...s.wheels.map(w => w.spin)); go(s, 0.05, IN(0)); const after = Math.max(...s.wheels.map(w => w.spin)); go(s, 2.5, IN(0)); const late = Math.max(...s.wheels.map(w => w.spin));
  check("a spinning tyre has momentum: it outlasts the throttle, then stops", spun > 1 && after > 0.3 * spun && late < 0.05, `${spun.toFixed(1)} m/s spinning, ${after.toFixed(1)} m/s three frames after lifting, ${late.toFixed(2)} m/s later`);
  // a tyre that is spinning when it finds grip shoves the rig: mud, then rock, with the throttle shut as it arrives (a quarter pedal rolls through the mud; a touch less was spinning a little by the edge)
  const edge = world(() => 0, (x, z) => z < -3 ? ROCK : MUD);
  const shove = spin => { const r = rigOn(edge, "jeep-wrangler-jl", [], "4L"); r.frontLock = r.rearLock = true; let dv = 0, on = false, v0 = 0, t0 = 0;
    go(r, 12, t => IN(on ? 0 : spin ? 1 : 0.25), t => { const f = r.wheels[0]; if (!on && f.surf === ROCK && f.contact) { on = true; v0 = r.fwdSpeed; t0 = t; } if (on && t - t0 < 0.5) dv = Math.max(dv, r.fwdSpeed - v0); }); return { dv, on }; };
  const hot = shove(true), calm = shove(false);
  check("a tyre spinning as it reaches rock shoves the rig forward", hot.on && calm.on && hot.dv > calm.dv + 0.15, `gains ${hot.dv.toFixed(2)} m/s arriving spinning, ${calm.dv.toFixed(2)} m/s arriving rolling`);
}

// ---- 2. a beam axle carries its own differential
{
  // a boulder between the wheel tracks, 4 m ahead: 40 cm across at the top
  const rock = h => world((x, z) => { const d = Math.hypot(x, -z - 7); return d < 0.5 ? h * Math.min(1, (0.5 - d) / 0.3) : 0; }, ROCK);
  const over = (h, id, gear) => { const w = rock(h), v = rigOn(w, id, gear, "4L"); let diff = false, body = false, light = 1e9;
    go(v, 14, () => IN(v.fwdSpeed < 0.6 ? 0.3 : 0), () => { for (const a of v.axle) if (a && a.touching) { diff = true; light = Math.min(light, v.wheels[0].N + v.wheels[1].N); } if (v.points.some(p => (p.kind === "diff" || p.kind === "belly") && p.touching)) body = true; });
    return { diff, body, d: -v.p[2], light, v }; };
  const stock = over(0.36, "jeep-wrangler-jl", []), lifted = over(0.36, "jeep-wrangler-jl", ["lift-3"]), tall = over(0.36, "jeep-wrangler-jl", ["tire-40"]);
  check("a rock taller than the diff catches a beam axle", stock.diff, `stock ${stock.diff ? "touches" : "clears"} a 36 cm rock on ${(RIG["jeep-wrangler-jl"].clr * 100).toFixed(0)} cm of clearance`);
  check("a suspension lift does not raise a beam axle's diff; taller tyres do", lifted.diff && !tall.diff, `3 in lift ${lifted.diff ? "touches" : "clears"}, 40s ${tall.diff ? "touch" : "clear"}`);
  check("hung on the diff, that axle's tyres go light", stock.light < 0.6 * (stock.v.wheels[0].nStatic * 2), `front tyres carry ${(stock.light / (stock.v.wheels[0].nStatic * 2) * 100).toFixed(0)}% of their share`);
  // independent front: the diff is in the body, so a lift does raise it
  const ifs = over(0.30, "humvee", []), v = ifs.v;
  check("an independent axle keeps its diff in the body", v.axle[0] === null && v.axle[1] === null && v.points.filter(p => p.kind === "diff").length === 2, `Humvee: ${v.points.filter(p => p.kind === "diff").length} body-mounted diffs, ${v.axle.filter(Boolean).length} on axles`);
}

// ---- 3. the ground keeps what tyres do to it
{
  const sand = world(() => 0, SAND), v = rigOn(sand, "jeep-wrangler-jl", [], "4H"); v.v[2] = -4;
  go(v, 4, () => IN(v.fwdSpeed < 3.5 ? 0.45 : 0.2));
  const behind = sand.rutAt(v.wheels[2].px, v.wheels[2].pz + 3), beside = sand.rutAt(0, v.wheels[2].pz + 3);
  check("tyres leave ruts in sand, and none between them", behind > 0.02 && beside < 0.004, `${(behind * 100).toFixed(1)} cm deep in the track, ${(beside * 100).toFixed(1)} cm between the tracks`);
  check("the rear tyres run in the fronts' ruts and sink less of their own", v.wheels[2].sink < v.wheels[0].sink * 0.8, `front sinks ${(v.wheels[0].sink * 100).toFixed(1)} cm, rear ${(v.wheels[2].sink * 100).toFixed(1)} cm more`);
  // spin a hole, leave it, and the hole is still there
  const mud = world(() => 0, MUD), m = rigOn(mud, "jeep-wrangler-jl", [], "4H"); m.rearLock = true; go(m, 5, IN(1, 0.55));
  const hx = m.wheels[2].px, hz = m.wheels[2].pz, dug = mud.rutAt(hx, hz);
  // another rig comes by later: the hole is still there, and its tyre drops into it
  const n = new Vehicle(RIG["jeep-wrangler-jl"], ["tread-mt"], mud, {}); n.place(m.p[0], hz + 5, 0); n.setTC("4H"); n.v[2] = -3; let dip = 0;
  go(n, 3, IN(0.3), () => { for (const wh of n.wheels) if (wh.contact && Math.hypot(wh.px - hx, wh.pz - hz) < 0.25) dip = Math.min(dip, wh.py); });
  const still = mud.rutAt(hx, hz);
  check("a spinning tyre digs a hole that stays, and the next tyre along drops into it", dug > 0.08 && still >= dug * 0.99 && dip < -0.06, `a ${(dug * 100).toFixed(0)} cm hole; the next rig's tyre goes ${(-dip * 100).toFixed(0)} cm down into it`);
  mud.fill(hx, hz, 1.1, 0.15);
  check("the shovel fills it in", mud.rutAt(hx, hz) < dug * 0.2, `${(mud.rutAt(hx, hz) * 100).toFixed(1)} cm left`);
  // a loose rock goes when it is pushed; the same rock bedded in does not
  const stones = loose => { const w = world(() => 0, ROCK); const r = [0.82, -6, 0.32 * 1.25, 0.22]; w.rocks.push(r); w.hasRocks = true; w._gridRock(r, true); if (loose) { r.kg = 2600 * 0.55 * Math.PI * 0.32 * 0.32 * 0.22; r.home = [r[0], r[1]]; w.nLoose = 1; }
    const v = rigOn(w, "jeep-wrangler-jl", [], "4H"); v.v[2] = -3; go(v, 5, IN(0.3)); return { moved: Math.hypot(r[0] - 0.82, r[1] + 6), kg: r.kg }; };
  const lo = stones(true), fixed = stones(false);
  check("a loose rock moves when a tyre drives into it; a bedded one stays", lo.moved > 0.03 && lo.moved <= 0.9 && fixed.moved === 0, `a ${lo.kg.toFixed(0)} kg rock went ${(lo.moved * 100).toFixed(0)} cm`);
}

// ---- 4. the tyre has width
{
  // a kerb of rock along the rig's left wheel track: the tyre is half on it
  const kerb = off => world((x, z) => x < -RIG["jeep-wrangler-jl"].track / 2 + off ? 0.1 : 0, ROCK);
  const on = (off, psi) => { const v = rigOn(kerb(off), "jeep-wrangler-jl"); v.pressure = psi; go(v, 1.5, IN(0, 1)); return v.wheels[0]; };
  const half = on(-0.06, 0), full = on(0.4, 0);
  const low = world((x, z) => x < -RIG["jeep-wrangler-jl"].track / 2 - 0.06 ? 0.025 : 0, ROCK), lowOn = psi => { const v = rigOn(low, "jeep-wrangler-jl"); v.pressure = psi; go(v, 1.5, IN(0, 1)); return v.wheels[0]; }, aired = lowOn(2), hard = lowOn(0);
  check("a tyre half on a kerb stands on it, with less rubber down", half.contact && half.py > 0.05 && half.patch < 0.8 && full.patch > 0.95, `half on: ${(half.patch * 100).toFixed(0)}% of the tread down; squarely on: ${(full.patch * 100).toFixed(0)}%`);
  check("its footing is off to the side the kerb is on", half.side < -0.2 && Math.abs(full.side) < 0.05, `${half.side.toFixed(2)} (left is -1)`);
  check("aired down, the tyre wraps a 2.5 cm edge and more of it reaches the ground", aired.patch > hard.patch + 0.08, `street pressure ${(hard.patch * 100).toFixed(0)}%, 12 psi ${(aired.patch * 100).toFixed(0)}%`);
  check("the old model's tyre was a line: this one finds a kerb its middle misses", on(-0.09, 0).py > 0.03, `a shoulder 9 cm onto the kerb holds the tyre ${(on(-0.09, 0).py * 100).toFixed(0)} cm up`);
}

// ---- 5. the engine: low range, stalling, thin air
{
  // against a wall: a clutch stalls, a converter does not
  // a slickrock ramp that keeps getting steeper: each rig climbs until its engine, not its tyres, has no more
  const wall = world((x, z) => 0.022 * z * z, ROCK);
  const lean = id => { const v = new Vehicle(RIG[id], [], wall, { rockMu: 1.3 }); v.place(0, 0, 0); v.setTC("4H"); let stall = 0; go(v, 1, IN(0, 1)); go(v, 25, IN(0.5), () => { for (const e of v.events) if (e.type === "stall" && e.why === "lug") stall++; v.events.length = 0; }); return stall; };
  const man = lean("toyota-fj40"), auto = lean("jeep-wrangler-jl"), ev = lean("rivian-r1t");
  check("held against a climb it cannot make, a manual stalls; an automatic and an electric rig do not", man >= 1 && auto === 0 && ev === 0, `FJ40 stalled ${man} time(s), Wrangler ${auto}, R1T ${ev}`);
  // down a steep hill with the feet off, holding the rig back is not lugging: the engine stays in and it does not run away
  const hill = world((x, z) => 0.45 * z, ROCK), coast = id => { const v = rigOn(hill, id, [], "4H", [0, 0, 0]); let stall = 0; go(v, 7, IN(0), () => { for (const e of v.events) if (e.type === "stall") stall++; v.events.length = 0; }); return { stall, mph: v.speed / 0.447 }; };
  const jim = coast("suzuki-jimny"), wil = coast("willys-mb");
  check("feet off down a 24 degree hill in high range, a stick shift's engine holds it back", !jim.stall && !wil.stall && jim.mph > 1 && jim.mph < 16 && wil.mph < 16, `Jimny ${jim.mph.toFixed(0)} mph after 7 s, Willys ${wil.mph.toFixed(0)}`);
  // ... and in low range, off the gas at 8 mph, the wheel still turns the rig: engine braking used to take all the grip
  const swing = id => { const g = Math.tan(14 / 57.3), v = rigOn(world((x, z) => z * g, GRAVEL), id, [], "4L"); v.v[2] = -3.5 * Math.cos(14 / 57.3); v.v[1] = -3.5 * Math.sin(14 / 57.3); v.wheels.forEach(q => { q.w = 3.5 / 0.4; }); const h = v.heading(); go(v, 2.5, t => IN(0, 0, Math.min(1, t * 5))); const d = v.heading() - h; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3; };
  const sj = swing("jeep-wrangler-jl"), sr = swing("ford-f150-raptor-r");
  check("off the gas in low range down a 14 degree hill, full lock still turns the rig", sj > 12 && sr > 12, `in 2.5 s: Wrangler ${sj.toFixed(0)} degrees, Raptor R ${sr.toFixed(0)}`);
  // 3,700 m up (the top of Black Bear Pass is 3,900)
  const high = { meta: { elevMin: 3000 } }, up = (id, gear = []) => { const v = rigOn(world(() => 3700, ROCK, high), id, gear, "4H", [0, 0, 0]); return v.altK; };
  const na = up("jeep-wrangler-jl"), turbo = up("ford-bronco"), carb = up("willys-mb"), el = up("rivian-r1t"), sea = rigOn(world(() => 0, ROCK, { meta: { elevMin: 0 } }), "jeep-wrangler-jl").altK;
  check("thin air costs an engine by how it breathes", sea > 0.999 && el === 1 && na < 0.7 && na > 0.6 && turbo > 0.86 && carb < na, `at 12,100 ft: V8 ${(na * 100).toFixed(0)}%, twin turbo ${(turbo * 100).toFixed(0)}%, carburettor ${(carb * 100).toFixed(0)}%, electric ${(el * 100).toFixed(0)}%`);
  const climb = alt => { const w = world((x, z) => alt - z * 0.32, ROCK, { meta: { elevMin: 0 } }), v = rigOn(w, "suzuki-jimny", [], "4H"); go(v, 10, IN(1)); return -v.p[2]; };
  const lowD = climb(0), highD = climb(3700);
  check("a small engine climbs slower up high", highD < lowD * 0.85, `Jimny up an 18 degree slope for 10 s: ${lowD.toFixed(0)} m at sea level, ${highD.toFixed(0)} m at 12,100 ft`);
  // low range runs on the engine: at pace, in a tall gear, it gives what it has there
  const pull = tc => { const v = rigOn(world(() => 0, ROCK), "jeep-wrangler-jl", [], tc); go(v, 6, IN(0.6)); return v; };
  const lo = pull("4L");
  check("low range pulls with the engine's own curve", lo.box.g > 1 && lo._pull[0] <= 1 && lo._pull[1] < 1, `at ${lo.fwdSpeed.toFixed(1)} m/s in low: gear ${lo.box.g}, ${(lo._pull[1] * 100).toFixed(0)}% of peak power at those revs`);
}

// ---- 7. water
{
  const pool = (depth, flow) => { const w = world(() => 0, ROCK); w.waters = [{ x: 0, z: -20, rx: 60, rz: 60, rot: 0, c: 1, s: 0, level: depth, flow: flow || null }]; return w; };
  const sit = (id, depth) => { const v = rigOn(pool(depth), id, [], "4H", [0, -20, 0]); go(v, 4, IN(0, 0)); return v; };
  const dry = sit("jeep-wrangler-jl", 0.0), wading = sit("jeep-wrangler-jl", 0.6), jim = sit("suzuki-jimny", 0.95), jl = sit("jeep-wrangler-jl", 0.95);
  const load = v => v.wheels.reduce((a, w) => a + w.N, 0) / (v.mass * 9.81);
  check("water carries some of the rig, so the tyres carry less", load(dry) > 0.98 && load(wading) < 0.9 && load(wading) > 0.6, `tyres carry ${(load(wading) * 100).toFixed(0)}% of a Wrangler in 60 cm of water`);
  check("deep enough, a light rig floats and a heavy one stays down", jim.wheels.every(w => !w.contact || w.N < 0.12 * w.nStatic) && load(jl) > 0.05 && jim.upY > 0.9, `in 95 cm: the Jimny's tyres carry ${(load(jim) * 100).toFixed(0)}%, the Wrangler's ${(load(jl) * 100).toFixed(0)}%`);
  const cross = flow => { const v = rigOn(pool(0.7, flow), "jeep-wrangler-jl", [], "4H", [0, -20, 0]); go(v, 6, IN(0.35)); return v.p[0]; };
  const still = cross(null), running = cross([1, 0, 2.2]);
  check("a running creek carries the rig downstream", Math.abs(still) < 0.15 && running > still + 0.5, `across 70 cm of water: ${still.toFixed(2)} m off line in still water, ${running.toFixed(2)} m in a 2.2 m/s stream`);
  // the creek's direction is read off the ground: an oval lying down a slope runs down it, a level one is a pond
  const lie = slope => { const w = world((x, z) => -x * slope, ROCK); w.waters = [{ x: 0, z: 0, rx: 14, rz: 24, rot: Math.PI / 2, c: Math.cos(Math.PI / 2), s: Math.sin(Math.PI / 2), level: 0.5 }]; const f = w.flowAt(0, 0); return f ? [f[0], f[1]] : null; };
  const creek = lie(0.04), pond = lie(0);
  check("an oval pool lying down a slope is a creek; a level one is a pond", creek && creek[0] > 0.5 && Math.abs(creek[1]) < 0.01 && pond === null, creek ? `runs downhill at ${Math.hypot(creek[0], creek[1]).toFixed(1)} m/s; level: still` : "no flow found");
}

// ---- 11. the air, and where the weight is
{
  const coast = id => { const v = rigOn(world(() => 0, 8), id, [], id === "toyota-supra-mk4" ? "2H" : "4H"); v.v[2] = -40; v.box.manual = true; v.box.g = 0; const k = 0.5 * 1.225 * v.cda * 40 * 40 / v.mass; return { cda: v.cda, k }; };
  const brick = coast("defender-classic"), slick = coast("toyota-supra-mk4"), jl = coast("jeep-wrangler-jl");
  check("each rig has its own drag", brick.cda > jl.cda * 1.02 && slick.cda < jl.cda * 0.6 && Math.abs(jl.cda - 1.3) < 0.08, `drag area: Defender ${brick.cda.toFixed(2)} m2, Wrangler ${jl.cda.toFixed(2)}, Supra ${slick.cda.toFixed(2)}`);
  const top = (id, gear) => { const v = rigOn(world(() => 0, 8, { meta: { paved: true } }), id, gear, "4H"); go(v, 60, IN(1)); return v.fwdSpeed; };
  const bare = top("defender-classic", []), tent = top("defender-classic", ["rooftop-tent", "trail-lights", "lift-3"]);
  check("a lift and a roof load cost speed", tent < bare - 0.5, `Defender flat out: ${(bare * 2.237).toFixed(0)} mph bare, ${(tent * 2.237).toFixed(0)} mph lifted with a tent and lights`);
  const mk = gear => new Vehicle(RIG["jeep-wrangler-jl"], gear, world(() => 0, ROCK), {});
  const base = mk([]), roof = mk(["rooftop-tent", "roll-cage"]), skid = mk(["skid-plates"]), winch = mk(["winch"]);
  check("weight up high raises the centre of gravity, weight down low lowers it", roof.cgH > base.cgH + 0.025 && skid.cgH < base.cgH - 0.004 && roof.mass === base.mass + GEAR_LOAD["rooftop-tent"][0] + GEAR_LOAD["roll-cage"][0], `bare ${(base.cgH * 100).toFixed(1)} cm, tent and cage ${(roof.cgH * 100).toFixed(1)} cm, skid plates ${(skid.cgH * 100).toFixed(1)} cm`);
  check("a winch on the nose loads the front tyres", winch.a < base.a - 0.01 && winch.wheels[0].nStatic > base.wheels[0].nStatic + 100, `front tyres carry ${(base.b / (base.a + base.b) * 100).toFixed(1)}% bare, ${(winch.b / (winch.a + winch.b) * 100).toFixed(1)}% with a winch`);
  // tipping: the same side slope, bare and loaded high
  // tipping: parked on ground too grippy to slide on, which tilts sideways under it three quarters of a degree a second
  const tip = gear => { let T = 0; const w = world((x, z) => x * T, ROCK), v = new Vehicle(RIG["jeep-wrangler-jl"], gear, w, { rockMu: 2.5 }); v.place(0, 0, 0);
    for (let i = 0; i < 60 * 80; i++) { const deg = 10 + i / 80; T = Math.tan(deg * Math.PI / 180); v.step(1 / 60, IN(0, 1)); if (v.upY < 0.3) return deg; } return 99; };
  const tb = tip([]), tl = tip(["rooftop-tent", "lift-3"]), ts = tip(["skid-plates"]);
  check("loaded high, the rig goes over on a gentler side slope; ballast down low does not hurt", tl <= tb - 2 && ts >= tb - 0.3, `the ground tilting under it: bare goes over at ${tb.toFixed(1)} degrees, lifted with a tent at ${tl.toFixed(1)}, with skid plates at ${ts.toFixed(1)}`);
}
if (bad) { console.log(bad + " check(s) failed"); process.exit(1); }
console.log("Wheels, axles and ground checks passed.");
