// Size every named obstacle to a grade it has to earn in a test drive:  node tools/rig-hero/obstacles-grade.mjs [t8 t36 ...]
// (owner, 2026-12-24: the obstacles had become too easy for the rigs, and "your hardest obstacles are passable with
// 35-inch tires. That's unrealistic ... you should have at least 37s, if not higher" on the hard trails.)
//
// The grade is the obstacle's `rating`, 1 to 5, and it now means something that was measured. The test rig is the
// Wrangler Rubicon (solid axles, both lockers, the best crawler in the garage) with the computer test driver
// (tests/driver.mjs), which picks a line, works the throttle, uses the kit and backs off and comes again:
//   5  built rigs only: it stops the Wrangler on 35s with everything locked, and goes on 37s
//   4  the limit of 35s: goes on 35s with the lockers in, and would stop them if it were 15% taller
//   3  hard: open diffs do not get up it on 35s, or it is within a third of what stops locked 35s
//   2  goes with open diffs on 35s, on the right line
//   1  a rough patch: comfortably inside what open diffs will do
// How many of each a trail gets follows the trail's difficulty (GRADES below); the famous ones are pinned (PIN).
// Nothing about a shape changes but its height: the tool finds, for each obstacle, how tall it can be made before each
// test rig stops, and sets the height that puts it in its grade. What it did is kept on the obstacle (`scaled`,
// `needs`), the centimetres in its note are corrected, and `meta.graded` marks the trail. It can be run again.
// RH_GAME=<another checkout's client/games/rig-hero> measures with that checkout's physics (the data stays here).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Autopilot } from "../../client/games/rig-hero/tests/driver.mjs";
import { obstacleParts } from "../../client/games/rig-hero/tests/harness.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), OWN = path.join(HERE, "../../client/games/rig-hero");
const GAME = process.env.RH_GAME || OWN, imp = f => import(pathToFileURL(path.join(GAME, f)).href);
const { World } = await imp("js/world.js"), { Vehicle } = await imp("js/physics.js"), { RIG } = await imp("js/rigs.js");
// ONLY='Cadillac Hill=5;The Steps=4' regrades just those obstacles, aiming at the grade given, and leaves the rest alone
const ONLY = process.env.ONLY ? Object.fromEntries(process.env.ONLY.split(";").map(t => { const [n, g] = t.split("="); return [n, Number(g)]; })) : null;
// FIX=1 leaves every obstacle that still holds its grade as it is and resizes only the ones that do not, aiming at the
// grade they had: the quick run after a change to the driving physics.
const FIX = !!process.env.FIX;
const ROOT = path.join(OWN, "data"), RIG_ID = "jeep-wrangler-jl";

// The well-known ones, graded as the trail guides describe them (my reading of them, not a survey).
export const PIN = {
  "Little Sluice": 5, "Big Sluice": 5, "Cadillac Hill": 5, "Walker Hill": 4, "Granite Bowl": 3, "Granite Slab": 3,
  "The Rock Pile": 5, "Yellow Hill": 5, "Rocker Knocker": 5, "Axle Hill": 5, "The Brickyard": 4, "Chewy Hill": 4,
  "The Escalator": 5, "Hell's Gate": 4, "Tip-Over Challenge": 4, "Rubble Trouble": 3,
  "Cleveland Rock": 5, "French Creek": 3, "Thompson Hill": 5, "Chicken Rock": 3,
  "The Waterfall": 4, "The Wedgie": 4, "The Steps": 4, "Kenny's Climb": 3, "Frenchie's Fin": 3,
};
// By trail difficulty (10 hardest): the share of its rock obstacles at grade 5 and at grade 4, and the lowest grade it has.
const GRADES = d => d >= 10 ? [0.25, 0.4, 3] : d >= 9 ? [0.15, 0.4, 3] : d >= 8 ? [0.08, 0.35, 3] : d >= 6 ? [0, 0.3, 2] : d >= 4 ? [0, 0.15, 2] : [0, 0, 1];
const SOFT = new Set(["creek", "bog", "wash", "drift"]);
const NEEDS = [null,
  "A rough patch: any rig that keeps its pace down will walk it.",
  "Open diffs will do it, on the right line and no faster than a walk.",
  "Hard: lock up and pick the line before you commit.",
  "The limit of a rig on 35s: lockers in, sway bar off and a good line.",
  "Built rigs only: it stops a locked rig on 35s. Bring 37s or bigger."];
const NEEDS_BIG = "Built rigs only: it stops a locked rig on 35s, and on 37s. Bring 40s and a lift.";
const withNeeds = (note, needs) => { for (const t of [...NEEDS, NEEDS_BIG]) if (t) note = note.replace(" " + t, ""); return note + " " + needs; };
// the heights tried: 6% apart, from well under what is there to twice it (water, mud, sand and snow: half as much again).
// A shape that stops nothing by then is not that kind of obstacle, and making it a cliff would not make it one.
const KS = []; for (let k = 0.62; k < 2.05; k *= 1.06) KS.push(+k.toFixed(3));
const SOFT_TOP = KS.findIndex(k => k > 1.5) - 1;
const CFG = { O35: [[], true], L33: [["tire-33"], false], L35: [[], false], L37: [["tire-37", "axle-4.88"], false], BIG: [["tire-40", "lift-3", "axle-5.13"], false] };      // (bigger tyres with the axle gears that suit them, js/tuning.js: on the factory ratio they are lazy)
// three starts: metres to the side, and where the driver's one-metre look at the ground begins (so that no height is right for
// one way of looking at it only)
const LINES = [[0, 0], [-0.7, 0.5], [0.7, 0.25]];

export function targets(meta) {
  const obs = meta.obstacles, [f5, f4, low] = GRADES(meta.difficulty), rock = obs.filter(o => !SOFT.has(o.kind));
  const out = new Map();
  for (const o of obs) if (PIN[o.name] && o.real) out.set(o, PIN[o.name]);
  for (const o of obs) if (o.aim) out.set(o, o.aim);      // a drive whose obstacles were planned one by one (Antarctica) says what each is meant to be
  // the rest in the order the trail's own rule ranked them (its old rating), the biggest first
  const free = rock.filter(o => !out.has(o)).sort((a, b) => (b.was ?? b.rating) - (a.was ?? a.rating) || obs.indexOf(a) - obs.indexOf(b));
  let n5 = Math.max(0, Math.round(f5 * rock.length) - [...out.values()].filter(g => g === 5).length);
  let n4 = Math.max(0, Math.round(f4 * rock.length) - [...out.values()].filter(g => g === 4).length);
  if (f4 > 0 && n4 === 0 && ![...out.values()].some(g => g >= 4)) n4 = 1;
  const rest = free.length - n5 - n4;
  free.forEach((o, i) => { out.set(o, i < n5 ? 5 : i < n5 + n4 ? 4 : i < n5 + n4 + Math.ceil(rest / 2) ? Math.min(4, low + 1) : low); });
  for (const o of obs) if (!out.has(o)) out.set(o, meta.difficulty >= 6 ? 3 : 2);      // water, mud, sand and snow: never a tyre-size gate
  return out;
}

function attempt(w, o, cfg, [line, phase]) {
  if (w.restore) w.restore();      // every test drive starts on the ground as it was baked: no ruts, no rocks out of place
  const [gear, open] = CFG[cfg], v = new Vehicle(RIG[RIG_ID], gear, w, { rockMu: w.meta.biome === "slickrock" ? 1.16 : 1 }), ap = new Autopilot(w, v, { phase });
  const p = {}; w.pathAt(o.s0 - 14, p); v.place(p.x - p.hz * line, p.z + p.hx * line, Math.atan2(p.hx, -p.hz)); ap.i = Math.round((o.s0 - 14) / w.meta.pathStep);
  const dt = 1 / 60, end = o.s1 + 4; let s = 0;
  for (let t = 0; t < 150; t += dt) { const inp = ap.input(dt); s = inp.s; v.step(dt, inp); if (open) { v.rearLock = false; v.frontLock = false; } if (s >= end || !isFinite(v.p[1])) break; }
  return s >= end && v.upY > 0.4;
}

async function grade(id) {
  const dir = path.join(ROOT, id), file = path.join(dir, "meta.json"), meta = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!meta.obstacles || !meta.obstacles.length) { console.log(id, "no obstacles"); return; }
  const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(dir, f)));
  await w.init(); await w.loadAll();
  const want = targets(meta), lines = [id + " " + meta.name + " (difficulty " + meta.difficulty + ")"];
  for (const o of meta.obstacles) {
    if (ONLY && !(o.name in ONLY)) continue;
    if (FIX) {
      // does it still hold the grade it has (the same questions tests/obstacles.mjs asks)? Then leave it alone.
      const now = obstacleParts(w, o, meta), at = (cfg, t = 1) => { now.set(t); let n = 0; for (const l of LINES) if (attempt(w, o, cfg, l)) n++; now.set(1); return n; };
      const g = o.rating, l35 = at("L35");
      const ok = g >= 5 ? l35 === 0 && (at("L37") >= 2 || at("BIG") >= 2) : l35 >= 2 && (g === 4 ? at("L35", 1.15) <= 1 : g === 3 ? at("O35") <= 1 || at("L35", 1.35) <= 1 : at("O35") >= 2);
      if (ok) continue;
      want.set(o, g);
    }
    if (ONLY) want.set(o, ONLY[o.name]);
    const pt = obstacleParts(w, o, meta), set = pt.set;
    const memo = new Map();
    // how many of the three lines get through at k times the height (it stops as soon as two agree, unless `all`)
    const go = (cfg, k, all) => { const key = cfg + k + (all ? "a" : ""); if (memo.has(key)) return memo.get(key); set(k); let n = 0, m = 0; for (const l of LINES) { if (attempt(w, o, cfg, l)) n++; m++; if (!all && m === 2 && n !== 1) { n = n ? 3 : 0; break; } } memo.set(key, n); return n; };
    // the tallest it can be and still let this rig through (taller always being harder), -1 if it stops it at any height
    const top = cfg => { if (go(cfg, KS[0]) < 2) return -1; let lo = 0, hi = KS.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (go(cfg, KS[m]) >= 2) lo = m; else hi = m; } while (lo + 1 < KS.length && go(cfg, KS[lo + 1]) >= 2) lo++; return lo; };
    let g = want.get(o), i, k = 0, why = "";
    const cap = i => Math.max(0, Math.min(KS.length - 1, i));
    if (g === 5) {
      // An inch of tyre is worth about 5% of an obstacle's height, so the step from 35s to 37s is looked for 2% at a
      // time: the lowest height that stops 35s on every line. 37s should then go; where even they do not, 40s must.
      const i35 = top("L35");
      if (i35 >= 0 && i35 < KS.length - 1) for (let q = KS[i35] * 1.02; q < KS[i35] * 1.22; q *= 1.02) if (go("L35", +q.toFixed(3), true) === 0) { k = +(q * 1.02).toFixed(3); break; }
      if (!k) { g = 4; why = "nothing in reach stops 35s cleanly"; }
      else if (go("L37", k) < 2 && go("BIG", k) < 2) { g = 4; k = 0; why = "what stops 35s stops 40s too"; }
    }
    // every other grade sits inside its limit: 4 a step under what stops locked 35s, 3 where open diffs stop or within a
    // third of that limit, 2 and 1 well inside what open diffs do
    const i35 = g < 5 ? top("L35") : 0;
    if (g === 4) { i = i35 - 1; if (i < 0) { i = 0; why = "stops 35s at any height"; } }
    if (g === 3) { const io = top("O35"), i33 = top("L33"); i = Math.min(i35 - 2, Math.max(io + 2, Math.min(i33, i35 - 3))); }
    if (g === 2) i = Math.min(top("O35") - 1, i35 - 6);
    if (g === 1) i = Math.min(top("O35") - 4, i35 - 8);
    if (!k) { i = cap(i); if (SOFT.has(o.kind) && i > SOFT_TOP) { i = SOFT_TOP; why = "capped"; } k = KS[i]; }
    // The rating is what the finished obstacle did in the test, not what was hoped for (tests/obstacles.mjs holds it
    // to the same questions): does it stop locked 35s; if not, would it if it were 15% taller, or a third taller; do
    // open diffs get up it.
    const aim = g; g = 0;
    const count = (cfg, all = true) => { let n = 0, m = 0; for (const l of LINES) { if (attempt(w, o, cfg, l)) n++; m++; if (!all && m === 2 && n !== 1) return n ? 3 : 0; } return n; };
    for (let n = 0; n < 10 && !g; n++) {
      // write this height into the trail as it will be saved, and test exactly that
      const F = pt.fk(k), R = pt.rk(k); pt.fi.forEach((j, q) => { meta.feats[j][4] = F[q]; }); pt.ri.forEach((j, q) => { meta.rocks[j][3] = R[q]; });
      const now = obstacleParts(w, o, meta), at = (cfg, t = 1) => { now.set(t); const m = count(cfg); now.set(1); return m; };
      const l35 = at("L35");
      if (l35 === 0) { const l37 = at("L37"); if (l37 >= 2) g = 5; else if (at("BIG") >= 2) { g = 5; o._big = true; } }
      else if (l35 >= 2) {
        const open = at("O35");
        if (at("L35", 1.15) <= 1) g = 4;
        else if (open <= 1 || at("L35", 1.35) <= 1) g = 3;
        else if (open >= 2) g = aim <= 1 ? 1 : 2;
      }
      // on the fence: a little lower and look again (a 5 that 35s still get up now and then: a little taller, a few times)
      if (!g) k = +(aim === 5 && l35 > 0 && n < 4 ? k * 1.02 : k / 1.03).toFixed(3);
    }
    if (!g) { g = aim; why = "NOT SETTLED"; }
    if (g !== aim && !why) why = "aimed at " + aim;
    if (g !== 5) delete o._big;
    const was = o.was ?? o.rating, old = o.scaled || 1;
    o.was = was; o.rating = g; o.scaled = +(old * k).toFixed(3); o.needs = o._big ? NEEDS_BIG : NEEDS[g]; delete o._big;
    // the note shown at the obstacle: its centimetres corrected, and what it takes said at the end
    o.note = withNeeds(o.note.replace(/(\d+) cm/g, (m, n) => Math.round(n * k) + " cm"), o.needs);
    lines.push(`  ${o.kind.padEnd(9)} ${o.name.padEnd(26)} grade ${g} (was ${was})  x${k.toFixed(2)}${old !== 1 ? " (x" + o.scaled + " in all)" : ""}  ${why}`);
  }
  meta.graded = (meta.graded || 0) + 1;
  fs.writeFileSync(file, JSON.stringify(meta));
  console.log(lines.join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2);
  for (const id of ids.length ? ids : fs.readdirSync(ROOT).filter(d => /^t\d+$/.test(d))) await grade(id);
}
