// The police of a chase (js/heist.js): the cars they drive, as the driving model reads them, and the levels they play at.
// The cars are Dodge Chargers and Ford Explorers (owner, 2027-01-01), at their real sizes and about their real weights, in the colours of
// departments that do not exist. They are not in the garage. Nothing is drawn here (js/police-model.js does that), so a check can use it.
import { RIG } from "./rigs.js";

// Driven like the road cars they stand next to: the numbers a rig has come from a neighbour and are then set here.
const car = (from, o) => Object.assign({}, RIG[from], { comes: [], wheelScale: null, art: false, more: false, alive: false, steer: 38 }, o);
export const COPS = {
  // Dodge Charger Pursuit, V8 and all-wheel drive, with the kit a patrol car carries
  patrol: car("toyota-supra-mk4", { id: "police-patrol", name: "Patrol Charger", type: "saloon", mass: 2000, wb: 3.05, track: 1.62, tire: 28.5, kw: 300, hp: 402, lbft: 400, tq: 8800, pave: 1.0, cg: 0.5, travel: 0.15, clr: 0.15,
    fo: 0.945, ro: 1.035, w: 1.905, hood: 0.96, belt: 0.99, roof: 1.48, ws: 0.5, rake: 0.85, tail: 0.7, vmax: 64, kind: "patrol", hp100: 100 }),
  // Ford Police Interceptor Utility: the Explorer
  suv: car("toyota-supra-mk4", { id: "police-suv", name: "Patrol Explorer", type: "suv", mass: 2250, wb: 3.025, track: 1.7, tire: 30, kw: 300, hp: 402, lbft: 415, tq: 9600, pave: 0.96, cg: 0.6, travel: 0.17, clr: 0.2,
    fo: 0.93, ro: 1.09, w: 2.0, hood: 1.14, belt: 1.16, roof: 1.76, ws: 0.6, rake: 0.6, tail: 0.3, vmax: 61, kind: "suv", hp100: 125 }),
  // a Charger built for chasing: lower, stiffer, more power
  pursuit: car("toyota-supra-mk4", { id: "police-pursuit", name: "Pursuit Charger", type: "sports", mass: 1900, wb: 3.05, track: 1.62, tire: 28.5, kw: 440, hp: 590, lbft: 560, tq: 12000, pave: 1.12, cg: 0.46, travel: 0.12, clr: 0.13,
    fo: 0.945, ro: 1.035, w: 1.905, hood: 0.96, belt: 0.99, roof: 1.48, ws: 0.6, rake: 0.85, tail: 0.8, vmax: 72, kind: "pursuit", hp100: 90 }),
  // the detective's own: a plain dark Charger that takes more than it looks
  quill: car("toyota-supra-mk4", { id: "police-quill", name: "Quill's Charger", type: "sports", mass: 2050, wb: 3.05, track: 1.62, tire: 28.5, kw: 440, hp: 590, lbft: 560, tq: 12600, pave: 1.12, cg: 0.46, travel: 0.12, clr: 0.13,
    fo: 0.945, ro: 1.035, w: 1.905, hood: 0.96, belt: 0.99, roof: 1.48, ws: 0.6, rake: 0.85, tail: 0.8, vmax: 72, kind: "quill", hp100: 140 }),
  // an Explorer with armor and a ram on its nose
  heavy: car("toyota-supra-mk4", { id: "police-heavy", name: "Armored Explorer", type: "suv", mass: 3100, wb: 3.025, track: 1.7, tire: 30, kw: 390, hp: 523, lbft: 560, tq: 14200, pave: 0.94, cg: 0.62, travel: 0.17, clr: 0.2, steer: 37,
    fo: 0.93, ro: 1.09, w: 2.0, hood: 1.14, belt: 1.16, roof: 1.76, ws: 0.6, rake: 0.6, tail: 0.3, vmax: 58, kind: "heavy", hp100: 230 })
};
// What each level of the police is like. What differs is the drivers and how many there are; nobody's car is made faster.
//   lat how hard they corner, m/s2 · slow how late they see what you do, s · ram how much of their speed they will hit you with ·
//   see how far off they spot you, m · bust s beside you, stopped, to arrest you · cool s out of sight to get away, before the heat's share ·
//   climb s of chase to the next heat level · start, most the heat levels · fewer cars than the full table
export const POLICE_LEVELS = {
  easy: { id: "easy", name: "Easy", lat: 5, slow: 0.6, ram: 0.3, see: 75, bust: 9, cool: 14, wait: 45, hot: 24, climb: 62, start: 1, most: 4, fewer: 1, pace: 0.94 },
  medium: { id: "medium", name: "Medium", lat: 6.3, slow: 0.3, ram: 0.6, see: 95, bust: 7, cool: 15, wait: 60, hot: 34, climb: 58, start: 1, most: 5, fewer: 0, pace: 1 },
  hard: { id: "hard", name: "Hard", lat: 7.8, slow: 0.12, ram: 1, see: 115, bust: 4.5, cool: 19, wait: 75, hot: 45, climb: 36, start: 2, most: 5, fewer: 0, pace: 1.06 }
};
// Who is out at each heat level (index 1 to 5). block: roadblocks; spikes: strips laid across the street; chopper: the helicopter.
export const HEAT = [null,
  { cars: ["patrol", "suv"] },
  { cars: ["patrol", "suv", "pursuit"] },
  { cars: ["suv", "pursuit", "pursuit"], block: 1 },
  { cars: ["patrol", "pursuit", "pursuit", "heavy"], block: 1, spikes: 1 },
  { cars: ["pursuit", "pursuit", "heavy", "heavy"], block: 1, spikes: 1, chopper: 1 }];
export const HEAT_SAID = ["", "Patrol cars are after you.", "More units. They will try to spin you out.", "Roadblocks ahead. Go round them, or through the end of a car.", "Armored Explorers and spike strips. Spikes flatten your tires for a while.", "The police helicopter is up. It can only stay so long."];
