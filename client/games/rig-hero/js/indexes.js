// One score for a rig in each of the four main menus. The owner, 2027-01-01, of the Crawl Index (js/stats.js): "I like everything to still
// have that index when we're in the crawl menu, but now that we have two other menus, we should have two other indexes, right? Like a race
// index and a battle index, where there's new criteria, and every rig gets one of those scores when it's in that."
//
//  - Both are read off the build as the game drives it, gear and all, like the Crawl Index: the real Vehicle is floored, stopped and turned
//    on level pavement for the Race Index, and charged across the derby's clay for the Battle Index, which takes the rest from the derby's own rules.
//  - The weights are not a guess. RACE is held to what the computer's best driver laps with each rig on the Nürburgring and Laguna Seca, BATTLE to
//    who beat whom in 358 heats of the derby at Hard. tests/indexes.mjs keeps them to it. (docs/rig-hero.md, "Race Index and Battle Index")
//  - Every kind of rig has both: wheels, tracks, legs, rotors, animals and the two on foot.
//  - The Heist Index (the owner, 2027-01-02: "Heist needs its own index looks like it shares the race index right now") goes by whole getaways played
//    without a browser, every rig in two cities (tests/heist.mjs): getting round short blocks counts most, then what it does to police cars.
// No three.js in here.
import { Vehicle } from "./physics.js";
import { rigStats, statsAhead, STAT_ROWS } from "./stats.js";
import { ASPHALT, DIRT } from "./surfaces.js";
import { CLAY, Damage, WEAPONS, ROUND_OF, HELD, armsOf, crash } from "./derby-core.js";
import { MAGS, LASER } from "./mags.js";
import { BOOST } from "./ranger.js";
import { BEASTS } from "./beast-data.js";

const DT = 1 / 60, MPH = 0.44704, G = 9.81, MILE4 = 402.336;
const flat = (kind, more) => ({ waters: [], boards: [], feats: [], rocks: [], meta: {}, height() { return 0; }, normal(x, z, o) { o[0] = 0; o[1] = 1; o[2] = 0; return o; }, surface() { return kind; }, waterDepth() { return 0; }, board() { return null; }, ...more });
const ROAD = flat(ASPHALT, { meta: { paved: true } }), PIT = flat(DIRT, { clay: CLAY });
const go = (v, drive, brake = 0, steer = 0) => { v.step(DT, { drive, brake, steer, reverse: false, handbrake: false }); v.events.length = 0; };
const stood = (rig, gear, w) => { const v = new Vehicle(rig, new Set(gear), w); v.place(0, 0, 0); for (let i = 0; i < 40; i++) go(v, 0, 1); return v; };
const gone = v => Math.hypot(v.p[0], v.p[2]), pace = v => Math.hypot(v.v[0], v.v[2]), round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const SLICE = 40;      // steps between two breaths

// ---------------------------------------------------------------- racing
// Kestrel has no wheels to test: this is his sprint, m/s, and the grip of his boots, g. (Between tall buildings his webs take him to about 34 m/s, but a circuit has none.)
const ON_FOOT = { speed: 12, hard: 1 };
// Meridian flies it, and nothing on a circuit is in his way: Boost, and how hard the jets push (PUSH_FAST, js/ranger.js), in g.
const ON_WINGS = { speed: BOOST, hard: 4.7 };
// How hard it can be turned at a speed: wound on to full lock over two seconds, and the most its path bends, in g.
function* bend(rig, gear, speed) {
  const v = stood(rig, gear, ROAD); for (let i = 0; i < 600 && v.fwdSpeed < speed; i++) { go(v, 1); if (i % SLICE === 0) yield; }
  let best = 0, g = 0, was = Math.atan2(v.v[0], v.v[2]);
  for (let i = 0; i < 260; i++) { go(v, v.fwdSpeed < speed ? 0.6 : 0, 0, Math.min(1, i / 120)); if (v.upY < 0.6) break; const s = pace(v), a = Math.atan2(v.v[0], v.v[2]); let d = a - was; was = a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (s > 1) g += (Math.abs(d) / DT * s / G - g) * 0.05; best = Math.max(best, g); if (i % SLICE === 0) yield; }
  return best;
}
function* race(rig, gear) {
  const st = rigStats(rig, gear), s = { hp: st.hp, lb: st.lb, p2w: st.p2w };
  if (rig.slinger) { const q = rig.ranger ? ON_WINGS : ON_FOOT, g = q.hard; return Object.assign(s, { hp: undefined, p2w: undefined, lb: undefined, quarter: round(MILE4 / q.speed + q.speed / g / G / 2, 1), trap: Math.round(q.speed / MPH), stop: g, turn: g, fast: g }); }
  if (rig.beast) s.hp = s.p2w = undefined;
  const v = stood(rig, gear, ROAD); let t = 0, t0 = 0, was = 0;      // (timed as the road tests are: the clock starts after a foot)
  for (let i = 0; i < 3600 && gone(v) < MILE4; i++) { go(v, 1); t += DT; if (!t0 && gone(v) >= 0.305) t0 = t; const m = v.fwdSpeed / MPH; if (!s.sixty && m >= 60) s.sixty = round(t - t0 - DT * (m - 60) / (m - was || 1), 1); was = m; if (i % SLICE === 0) yield; }
  s.quarter = round(gone(v) >= MILE4 ? t - t0 : t + (MILE4 - gone(v)) / Math.max(1, v.fwdSpeed), 1); s.trap = Math.round(v.fwdSpeed / MPH);
  const u = v.fwdSpeed, from = gone(v); for (let i = 0; i < 1200 && Math.abs(v.fwdSpeed) > 0.5; i++) { go(v, 0, 1); if (i % SLICE === 0) yield; }
  s.stop = round(u * u / 2 / Math.max(0.5, gone(v) - from) / G, 2);
  s.turn = round(yield* bend(rig, gear, 14), 2); s.fast = round(yield* bend(rig, gear, 28), 2); return s;
}

// ---------------------------------------------------------------- demolition
// What a weapon lands in a second, its reloads and waits counted. RATE: rounds a second (STREAM, js/cannon.js).
const RATE = { wrist: 1 / 0.17, cannon: 5, gun: 2 / 0.11, mini: 4 / 0.03, chin: 1 / 0.096, hydra: 2 / 0.55 };
const shots = (id, light = 1) => { const k = ROUND_OF[id], w = WEAPONS[k]; if (!w || k === "slash") return 0; const M = MAGS[id]; if (!M || !RATE[k]) return w.dmg / (w.wait || 7); const on = M.size / RATE[k]; return w.dmg * light * (HELD[k] || 1) * RATE[k] * on / (on + M.load); };
// The same for teeth, tails, buckets and fists, if it keeps at it.
const TEETH = { bite: "bite", tail: "tail", stomp: "stomp", pounce: "claw", charge: "tusk", toss: "tusk", lunge: "bite", roll: "roll", swing: "maul", pound: "maul", scald: "scald", rake: "rake", fire: "blaze", lasso: "rope", star: "star", kick: "kick" };
const hands = rig => rig.beast ? BEASTS[rig.id].moves.reduce((a, q) => a + (WEAPONS[TEETH[q.id]] ? WEAPONS[TEETH[q.id]].dmg * (q.power || 1) * (q.every ? (q.hit[1] - q.hit[0]) * q.T / q.every : 1) / (q.wait + q.T) : 0), 0) : rig.slinger && !rig.ranger ? WEAPONS.fist.dmg * 0.6 : rig.arm ? WEAPONS.smash.dmg / 3.5 : rig.morph ? WEAPONS.punch.dmg / 0.8 : 0;
const DUMMY = 2400;      // kg: the ordinary truck it is driven into
// What Kestrel and Meridian can take is counted another way (one pool, and no bumper takes more than 18 of their 100): about this many trucks' worth, by eye.
// And what they weigh is neither help nor harm to them, so it is left out.
const HERO = 3;
const HUGE = 1 / 0.55;      // a giant (`huge: true` on its row) feels this much less of whatever hits it (TOUGH, js/derby-core.js)
function* battle(rig, gear) {
  const st = rigStats(rig, gear), v = stood(rig, gear, PIT), D = new Damage(rig, v), legs = rig.tracks && rig.tracks.legs;
  for (let i = 0; i < 480 && gone(v) < 20; i++) { go(v, 1); if (i % SLICE === 0) yield; }
  const at = rig.slinger ? ON_FOOT.speed : Math.max(0, v.fwdSpeed), fire = armsOf(rig).reduce((a, id) => a + shots(id, rig.beams && id === "cannons" ? LASER : 1), 0) + hands(rig);
  return { tough: round(rig.slinger ? HERO : D.shrug * (rig.huge ? HUGE : 1), 2), lb: rig.slinger ? undefined : st.lb, charge: Math.round(at / MPH), ram: Math.round(crash(at, DUMMY, v.mass * (legs ? 1.5 : 1), 0) * (v.tool ? v.tool.hits : 1)), fire: Math.round(fire * 60 / 10) * 10 };
}

// ---------------------------------------------------------------- heists
// Round the block with the loot on board: streets of BLOCK metres with a square corner at each end, flat out in between, in the time it takes to get going and
// to stop again. What it does on the way is measured, as for racing, with three bags in the back. LOOT: kg (js/heist-jobs.js). CORNER: m, the curve of a corner.
const BLOCK = 130, LOOT = 165, CORNER = 11, YARDS = 91.44;
// Kestrel is over the roofs on his webs, about 34 m/s between the houses of a city, and turns as he likes.
const ON_WEBS = { speed: 34, hard: 1.6 };
function* city(rig, gear) {
  const B = yield* make("derby", rig, gear), fight = { lb: B.lb, fire: B.fire };
  if (rig.slinger) { const q = rig.ranger ? ON_WINGS : ON_WEBS, d = q.speed * q.speed / 2 / q.hard / G; return { off: round(d < YARDS ? q.speed / q.hard / G + (YARDS - d) / q.speed : Math.sqrt(2 * YARDS / q.hard / G), 1), pace: Math.round(q.speed * (rig.ranger ? 0.8 : 0.9) / MPH), turn: q.hard, stop: q.hard, ...fight }; }
  const v = stood(rig, gear, ROAD), k = (v.mass + LOOT) / v.mass; v.mass += LOOT; v.inv = 1 / v.mass; v.Ix *= k; v.Iy *= k; v.Iz *= k;
  const at = [[0, 0]]; let t = 0, off = 0; for (let i = 0; i < 2400 && gone(v) < 260; i++) { go(v, 1); t += DT; const d = gone(v); if (!off && d >= YARDS) off = t; if (d > at[at.length - 1][0]) at.push([d, Math.max(0.5, v.fwdSpeed)]); if (i % SLICE === 0) yield; }
  const u = v.fwdSpeed, from = gone(v); for (let i = 0; i < 1200 && Math.abs(v.fwdSpeed) > 0.5; i++) { go(v, 0, 1); if (i % SLICE === 0) yield; }
  const stop = Math.max(0.1, u * u / 2 / Math.max(0.5, gone(v) - from) / G), turn = Math.max(0.1, yield* bend(rig, gear, 14)), top = at.reduce((m, q) => Math.max(m, q[1]), 1), c = Math.min(top, Math.sqrt(turn * G * CORNER));
  // from the corner's speed along what was measured, and never faster than it can still stop for the next corner
  let i = at.findIndex(q => q[1] >= c); if (i < 0) i = at.length - 1; const d0 = at[i][0]; let time = 0; for (let d = 0.5; d < BLOCK; d += 1) { while (i < at.length - 1 && at[i][0] - d0 < d) i++; time += 1 / Math.min(Math.max(c, at[i][1]), Math.sqrt(c * c + 2 * stop * G * (BLOCK - d))); }
  return { off: round(off || t, 1), pace: Math.round((BLOCK + CORNER * 1.5) / (time + CORNER * 1.5 / c) / MPH), turn: round(turn, 2), stop: round(stop, 2), ...fight };
}

// ---------------------------------------------------------------- the rows and what they weigh
// As STAT_ROWS in js/stats.js: [key, label, low end of the bar, high end, unit, digits, weight]. Where less is better the low end is the larger number.
// `log` after that: each doubling is worth as much as the last, as it is in a fight.
export const RACE_ROWS = [
  ["sixty", "0 to 60", 16, 1, " s", 1, 0], ["quarter", "Quarter mile", 30, 8, " s", 1, 0.2], ["trap", "Speed by then", 20, 175, " mph", 0, 0.35],
  ["stop", "Braking", 0.5, 2, " g", 2, 0.12], ["turn", "Cornering", 0.25, 1.4, " g", 2, 0.11], ["fast", "Fast corners", 0.25, 1.6, " g", 2, 0.22],
  ["hp", "Power", 40, 1100, " hp", 0, 0], ["p2w", "Power to weight", 40, 900, " hp/ton", 0, 0], ["lb", "Weight", 1500, 9500, " lb", 0, 0]
];
export const BATTLE_ROWS = [
  ["tough", "Toughness", 0.5, 5, "×", 1, 0.37, 1], ["lb", "Weight", 1000, 140000, " lb", 0, 0.34, 1], ["fire", "Weapons", 0, 1400, " a minute", 0, 0.22], ["ram", "Ramming", 0, 130, "", 0, 0.07], ["charge", "Charge speed", 5, 60, " mph", 0, 0]
];
export const HEIST_ROWS = [
  ["pace", "Round the block", 15, 60, " mph", 0, 0.36], ["off", "First 100 yards", 13, 2.5, " s", 1, 0.2], ["lb", "Weight", 1000, 140000, " lb", 0, 0.24, 1],
  ["fire", "Weapons", 0, 1400, " a minute", 0, 0.2], ["turn", "Cornering", 0.25, 1.4, " g", 2, 0], ["stop", "Braking", 0.5, 2, " g", 2, 0]
];
// Gear whose help is in none of the numbers.
const RACE_EXTRA = { nitrous: 30 }, BATTLE_EXTRA = { nitrous: 8, "beadlock-wheels": 12 }, HEIST_EXTRA = { nitrous: 30 };
// Where a number is along its bar, 0 to 1 and beyond.
export const along = ([, , lo, hi, , , , log], x) => log ? Math.log(Math.max(x, 1e-3) / lo) / Math.log(hi / lo) : (x - lo) / (hi - lo);
function total(rows, s, gear, extra) { let a = 0, b = 0; for (const r of rows) if (r[6] && s[r[0]] !== undefined) { a += r[6] * Math.max(0, Math.min(1.15, along(r, s[r[0]]))); b += r[6]; } for (const id of gear) a += (extra[id] || 0) / 1000 * b; return Math.round(a / b * 1000); }

const made = { race: new Map(), derby: new Map(), heist: new Map() }, keyOf = (rig, ids) => rig.id + "|" + [...ids].sort().join(",");
const MAKE = { race: [race, RACE_ROWS, RACE_EXTRA], derby: [battle, BATTLE_ROWS, BATTLE_EXTRA], heist: [city, HEIST_ROWS, HEIST_EXTRA] };
function* make(kind, rig, gear) { const key = keyOf(rig, gear); if (made[kind].has(key)) return made[kind].get(key); const [fn, rows, extra] = MAKE[kind], s = yield* fn(rig, gear); s.score = total(rows, s, gear, extra); made[kind].set(key, s); return s; }
const whole = it => { let q; do q = it.next(); while (!q.done); return q.value; };
// The same numbers ahead of being asked for, a few steps at a time. breath: waits, then says whether to carry on.
async function ahead(kind, rig, gear, breath) { const it = make(kind, rig, gear); for (;;) { const from = performance.now(); let q; do { q = it.next(); if (q.done) return true; } while (performance.now() - from < 5); if (!await breath()) return false; } }

// By the menu they belong to (PLACES, js/menu-parts.js).
export const INDEX = {
  crawl: { name: "Crawl Index", rows: STAT_ROWS, stats: rigStats, ahead: statsAhead, tip: "One score for the whole build: pulling force, clearance, angles, tires, articulation, flotation and gear. Conquering a trail with a low score is the bigger flex.",
    alive: "One score for rough ground: strength, how high it steps and how well it stays on top of soft ground. Conquering a trail with a low score is the bigger flex." },
  race: { name: "Race Index", rows: RACE_ROWS, stats: (rig, gear) => whole(make("race", rig, gear)), ahead: (rig, gear, breath) => ahead("race", rig, gear, breath), alive: "One score on pavement: how quickly it gets going, top speed, stopping and turning. Winning with a low score is the bigger flex.", tip: "One score for the whole build on pavement: acceleration, speed, braking and cornering. Winning with a low score is the bigger flex.",
    note: "Race Index is for pavement: every number is this build driven flat out, stopped and turned on a level road. Loose ground is another story." },
  derby: { name: "Battle Index", rows: BATTLE_ROWS, stats: (rig, gear) => whole(make("derby", rig, gear)), ahead: (rig, gear, breath) => ahead("derby", rig, gear, breath), alive: "One score in a demolition: toughness, weight, weapons and how hard it hits. Winning with a low score is the bigger flex.", tip: "One score for the whole build in a demolition: toughness, weight, weapons and how hard it rams. Winning with a low score is the bigger flex.",
    note: "Toughness is how many times the punishment of an ordinary car it takes. Weapons is the damage it can deal in a minute, by gun, tooth or fist, and counts as if Weapons are on. Ramming is what it does to a parked truck from across the pit." },
  heist: { name: "Heist Index", rows: HEIST_ROWS, stats: (rig, gear) => whole(make("heist", rig, gear)), ahead: (rig, gear, breath) => ahead("heist", rig, gear, breath), alive: "One score in a getaway: how quickly it gets round city blocks with the loot, and how well it deals with police cars. Getting away with a low score is the bigger flex.", tip: "One score for the whole build in a getaway: how quickly it gets round city blocks with the loot on board, and how well it deals with police cars. Getting away with a low score is the bigger flex.",
    note: "Round the block is the average speed through short city streets with a square corner at each end, and three bags in the back. The corners and the brakes are in that number. Weight is for shoving police cars aside. Weapons is the damage it can deal in a minute." }
};
