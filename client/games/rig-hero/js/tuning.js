// Regear and suspension setups: the garage's two tuning rows (the owner, 2026-12-25: "I wouldn't want it to be overly
// complicated, but I still want it to be realistic and fun"). No sliders: a row of real axle ratios, and one pick of
// three suspension setups. Plain numbers only, so it runs in Node for the tests.
//
// Regear. Each rig has the ring-and-pinion ratio it left the factory with and the ratios that can really be had for its
// axles. A build carries its pick as the gear id "axle-<ratio>". What it does (physics.js):
//   - the push at the tyres in every gear goes up or down with the ratio (torque through the axle);
//   - the engine turns that much faster or slower at any road speed, so every gear tops out sooner or later.
// Tyre size works the same way round: a taller tyre is a taller gear. So big tyres on the stock ratio are lazy off the
// line and sit low in the revs, and the "matched" ratio is the one that brings the rig back nearest to how it was
// geared on its own tyres. The crawl ratio is first gear x low range x axle, the number people quote.
// Electric motors have one fixed reduction and nothing to swap: the row is greyed for them.
//
// Suspension. One of three setups, carried as "susp-crawl" or "susp-fast" (All-round is the rig as it was, no id):
//   Crawl      soft springs and bars, loose dampers: the axles flex further and keep the tyres down on crossed-up
//              ground; at speed it wallows, leans in corners and uses up its bump travel sooner
//   All-round  the stock feel
//   Fast       firm springs, bars and dampers: flat and planted over whoops and on pavement, sharper steering; on
//              rocks it lifts a tyre sooner
// Ride height does not move (that is the Lift scale's job), and the sway bar key still frees the front bar.
//
// Stock capability (js/stock.js) leaves both alone, as it does every gear card and mod (the owner, 2026-12-25: "Stock
// capability should not block regearing and suspension, stock capability should not interfere with gear or mods, it's
// more so for the in game off road equipment, awd vs rwd cars etc"). It only decides the crawl ratio's low range: a
// stock rig with no low range has none to multiply by.
import { boxOf } from "./gearbox.js";
import { engineOf, fitOf } from "./rigs.js";
import { kitOf } from "./stock.js";

// [factory ratio, the ratios offered (the factory one among them), true when the figures are an estimate]
// The trail rigs' figures are the makers' and the gear makers' (from memory of their sheets, see docs/rig-hero.md
// "Regear and suspension setups" for which were checked). `est`: no real catalogue of ratios exists for that car, or the
// factory figure is not known: the row is a plausible final drive with steps either side.
const A = (stock, opts, est) => ({ stock, opts, est: !!est });
export const AXLE = {
  "willys-mb":          A(4.88, [4.27, 4.88, 5.38]),                       // Dana 25 / 23-2: 4.88 as issued, 5.38 from the CJ-2A, 4.27 from the CJ-5
  "toyota-fj40":        A(4.11, [3.70, 4.11, 4.56, 4.88, 5.29]),           // 4.11 to 1979, 3.70 after; the rest are the usual Land Cruiser gear sets
  "chevy-k5":           A(3.08, [3.08, 3.42, 3.73, 4.10, 4.56, 4.88]),     // GM 10-bolt / 12-bolt truck ratios
  "hitch":              A(4.56, [4.10, 4.56, 4.88, 5.13], true),           // estimated: one-ton truck axles
  "defender-classic":   A(3.54, [3.54, 4.11, 4.75]),                       // Rover axles: 3.54 factory, 4.11 and 4.75 aftermarket
  "toyota-older":       A(4.10, [4.10, 4.56, 4.88, 5.29]),                 // 80 Series: 4.10 factory
  "humvee":             A(5.24, [4.92, 5.24, 5.91]),                       // differential x the 1.92 geared hubs: 2.56, 2.73 (A2) and 3.08 differentials
  "jeep-wrangler-jl":   A(4.56, [3.73, 4.10, 4.56, 4.88, 5.13, 5.38]),     // 392 with Xtreme Recon: 4.56 (3.73 without); Dana 44 AdvanTEK sets
  "ford-bronco":        A(4.70, [4.46, 4.70, 5.13, 5.38]),                 // Bronco Raptor: 4.70 (67.8:1 crawl); Dana M210 / M235 sets
  "toyota-trd-pro":     A(3.58, [3.58, 4.30, 4.88, 5.29]),                 // 2025 4Runner: 3.58 (Toyota's source book)
  "lexus-gx":           A(3.31, [3.31, 4.30, 4.88, 5.29]),                 // GX 550: 3.307 (Lexus specification sheet)
  "suzuki-jimny":       A(4.09, [3.82, 4.09, 4.30, 5.38]),                 // 4.09 with the manual, 4.30 with the automatic; 3.818 and 5.375 are the kei Jimny's
  "mercedes-g-class":   A(3.27, [3.27, 3.70, 4.11, 4.38], true),
  "defender-new":       A(3.55, [3.31, 3.55, 3.77, 4.10], true),
  "ineos-grenadier":    A(4.10, [4.10, 4.56, 4.88]),                       // Carraro beam axles: 4.1 factory; 4.56 and 4.88 sets are sold for it
  "ford-ranger-raptor": A(4.27, [4.27, 4.46, 4.70, 5.13]),                 // Ford's sheet: 4.27 (61.59:1 crawl)
  "ford-f150-raptor-r": A(4.10, [3.73, 4.10, 4.56, 4.88, 5.13]),           // Ford's sheet: 4.10; Ford 9.75 in sets
  "toyota-supra-mk4":   A(3.13, [3.13, 3.27, 3.77, 4.08]),                 // 3.133 with the six-speed, 3.769 with the automatic, 4.083 non-turbo
  "aston-db5":          A(3.77, [3.31, 3.54, 3.77, 4.09]),                 // Salisbury axle: 3.77 with the five-speed
  "dune-buggy":         A(4.125, [3.88, 4.125, 4.375, 4.86]),              // Beetle transaxle ring and pinions
  "cherry-bomb":        A(4.11, [3.70, 4.11, 4.57, 5.14], true),           // a stock car swaps its rear gear for every track
  "tumbler":            A(4.10, [3.73, 4.10, 4.56, 4.88], true),
  "unimog":             A(6.53, [5.31, 6.53, 7.56], true),                 // axle and portal hubs together
  "delorean":           A(3.44, [3.11, 3.44, 3.89, 4.27], true),
  "audi-quattro-s1":    A(4.11, [3.70, 4.11, 4.57, 4.86], true),
  "lancia-delta-s4":    A(4.11, [3.70, 4.11, 4.57, 4.86], true),
  "red-bull-rb1":       A(3.50, [3.20, 3.50, 3.85, 4.20], true),
  "porsche-gt3-rs":     A(4.54, [3.96, 4.19, 4.54, 4.89], true),
  "corvette-zr1x":      A(5.56, [4.89, 5.17, 5.56, 6.00], true),
  "grave-digger":       A(21.8, [18.7, 21.8, 24.6], true)                  // overall, through the planetary hubs (Edmunds: 21.8:1)
};
AXLE["chevy-c10"] = AXLE["jeep-wrangler-jl"];
// A rig with no row (an electric rig given a petrol engine, a rig added later): the axle that comes with the swap.
const ANY = A(4.10, [3.73, 4.10, 4.56, 4.88], true);
AXLE.coppersmith = ANY;      // (a highway tractor: 4.10 is a usual ratio for one that pulls heavy loads)

const idsOf = gearIds => gearIds ? [...gearIds] : [];
// The Regear row for a build: null when there is nothing to swap (electric drive, as the build is powered now).
export function axleChoices(rig, gearIds) {
  if (!rig || rig.pod || rig.tracks) return null;
  const eng = engineOf(rig, idsOf(gearIds)); if (!eng || eng.lay === "ev") return null;
  return AXLE[rig.id] || ANY;
}
// The tyre the gearing sees. Monster tyres (the 66s) on a rig not built round them come with axles geared for them, so
// they count as 40s here (physics.js gives the rig the same push it would have on 40s).
export function gearTire(rig, tireIn) { return tireIn > 50 && rig.tire < 50 ? Math.max(40, rig.tire) : tireIn; }
// The tyre a build runs, as physics.js works it out.
export function tireOf(rig, gearIds) {
  const ids = idsOf(gearIds), fit = fitOf(ids);
  if (ids.indexOf("40s-with-a-lift") >= 0) return Math.max(rig.tire, 40);
  return fit.tire || rig.tire;
}
// The ratio a build runs: its "axle-<ratio>" pick when that is one of the rig's, else the factory one.
export function axleOf(rig, gearIds) {
  const c = axleChoices(rig, gearIds); if (!c) return 0;
  let pick = 0; for (const g of idsOf(gearIds)) { const m = /^axle-(\d+(?:\.\d+)?)$/.exec(g); if (m) pick = +m[1]; }
  return c.opts.indexOf(pick) >= 0 ? pick : c.stock;
}
// The ratio on offer that brings a build's gearing nearest to the rig on its own tyres.
export function matchedAxle(rig, gearIds) {
  const c = axleChoices(rig, gearIds); if (!c) return 0;
  const want = c.stock * gearTire(rig, tireOf(rig, gearIds)) / rig.tire;
  let best = c.stock, d = Infinity; for (const o of c.opts) { const e = Math.abs(Math.log(o / want)); if (e < d - 1e-9) { d = e; best = o; } }
  return best;
}
// What the driving model needs: `axle` the push through the axle against the factory ratio, `gearing` the engine's
// speed at a given road speed against the factory build (axle and tyre together). Both 1 on a rig as it left the
// factory, and for electric drive.
export function gearingOf(rig, gearIds) {
  const c = axleChoices(rig, gearIds); if (!c) return { axle: 1, gearing: 1, ratio: 0 };
  const ratio = axleOf(rig, gearIds), axle = ratio / c.stock;
  return { axle, gearing: axle * rig.tire / gearTire(rig, tireOf(rig, gearIds)), ratio };
}
// The road speed (m/s) that puts the engine on its redline in the reference gear (gearbox.js), in high range: worked out from the
// real gearing, the redline through the gearbox, the axle and the tyre, the same sum the Regear row prints. (Before, one gear was
// simply set to reach the redline at the rig's top speed, so a Willys pulled first gear to 50 mph; the real one is done at 26.)
// An engine swap keeps the rig's own first gear overall and spaces the rest as its own box does, so an engine that revs
// higher goes further in each gear, up to SWAP_FIRST times as far, or as far as top gear needs to reach
// SWAP_TOP (m/s): past that the axle is geared to suit it (the 19,000 rpm V10 pulled a
// K5 to 140 mph in first). TOP_LEAST (m/s): what top gear is good for at the very least, whatever tires it stands on. 0 for a rig whose gearing nobody published (GUESSED): there the top speed still sets it.
const GUESSED = ["tumbler", "red-bull-rb1", "porsche-gt3-rs", "lancia-delta-s4"];
const SWAP_FIRST = 1.25, SWAP_TOP = 80, EV_RED = 6000, TOP_LEAST = 22.4;
export function redlineSpeed(rig, gearIds) {
  const c = axleChoices(rig, gearIds); if (!c || GUESSED.indexOf(rig.id) >= 0) return 0;
  const own = boxOf(rig, engineOf(rig, [])), e = engineOf(rig, idsOf(gearIds)), b = boxOf(rig, e); if (own.kind === "ev" && !rig.ev) return 0;
  const first = (own.kind === "ev" ? b.r[0] : own.r[own.lo - 1]) * c.stock;      // overall, in the gear it pulls away in
  const at = rpm => rpm * Math.PI / 30 * rig.tire * 0.0127 / first * b.r[b.lo - 1] / b.r[b.ref - 1], top = b.r[b.n - 1] / b.r[b.ref - 1];
  const v = Math.min(at(e.red), Math.max(at(SWAP_FIRST * (own.kind === "ev" ? EV_RED : engineOf(rig, []).red)), SWAP_TOP * top)) / gearingOf(rig, gearIds).gearing;
  return Math.max(v, TOP_LEAST * top);
}
// First gear x low range x axle (no low range: first gear x axle). 0 for electric drive.
export function crawlRatio(rig, gearIds) {
  const c = axleChoices(rig, gearIds); if (!c) return 0;
  const ids = idsOf(gearIds), box = boxOf(rig, engineOf(rig, ids)), kit = kitOf(rig, gearIds);
  const low = kit.ranges.indexOf("4L") >= 0 ? rig.low * (ids.indexOf("re-gear-kit") >= 0 ? 1.35 : 1) : 1;
  return box.r[0] * low * axleOf(rig, gearIds);
}

// The three suspension setups.
//   k     spring rate against the rig's own (the rig sits at the same height: a soft spring is wound further at rest, so
//         it has more droop and less bump travel, a firm one the other way)
//   z     damping against the rig's own      arb   anti-roll bars against the rig's own
//   roll  how hard a solid axle resists tilting against its usual (its springs' share of the roll stiffness)
//   reach how far a solid axle reaches a tyre down past full droop, against its usual
//   sharp what it adds to the steering feel (0 loose to 1 sharp)
export const SETUPS = [
  { id: "crawl", name: "Crawl", short: "Crawl", tag: "soft", k: 0.76, z: 0.9, arb: 0.6, roll: 0.75, reach: 1.25, sharp: -0.08,
    note: "Soft springs and bars: the most flex, tires stay down on the rocks. It wallows and leans at speed and bottoms out sooner." },
  { id: "", name: "All-round", short: "All-round", tag: "stock", k: 1, z: 1, arb: 1, roll: 1, reach: 1, sharp: 0,
    note: "The rig's own springs, bars and dampers." },
  { id: "fast", name: "Fast", short: "Fast", tag: "firm", k: 1.25, z: 1.4, arb: 1.6, roll: 1.15, reach: 0.92, sharp: 0.1,
    note: "Firm springs, bars and dampers: flat and planted over whoops and on pavement, sharper steering. Less flex on the rocks." }
];
export const SETUP_BY_ID = Object.fromEntries(SETUPS.map(s => [s.id, s]));
// The setup a build runs: "susp-<id>" among its gear ids, else All-round.
export function setupOf(rig, gearIds) {
  let id = ""; for (const g of idsOf(gearIds)) if (typeof g === "string" && g.slice(0, 5) === "susp-" && SETUP_BY_ID[g.slice(5)]) id = g.slice(5);
  return SETUP_BY_ID[id];
}
