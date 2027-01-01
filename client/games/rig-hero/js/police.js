// The police of a chase (js/heist.js): the cars they drive, as the driving model reads them, and the levels they play at.
// The cars are this game's own: a plain four-door patrol car, a low two-door pursuit car and a heavy truck-based SUV, in the colours of
// departments that do not exist. They are not in the garage. Nothing is drawn here (js/police-model.js does that), so a check can use it.
import { RIG } from "./rigs.js";

// Driven like the road cars they stand next to: the numbers a rig has come from a neighbour and are then set here.
const car = (from, o) => Object.assign({}, RIG[from], { comes: [], wheelScale: null, art: false, more: false, alive: false, steer: 38 }, o);
export const COPS = {
  patrol: car("toyota-supra-mk4", { id: "police-patrol", name: "Patrol car", type: "saloon", mass: 1850, wb: 2.84, track: 1.64, tire: 28, kw: 300, hp: 402, lbft: 400, tq: 8600, pave: 1.0, cg: 0.5, travel: 0.15, clr: 0.16,
    fo: 0.98, ro: 1.16, w: 1.92, hood: 0.99, belt: 1.0, roof: 1.5, ws: 0.5, rake: 0.85, tail: 0.7, vmax: 64, kind: "patrol", hp100: 100 }),
  pursuit: car("toyota-supra-mk4", { id: "police-pursuit", name: "Pursuit car", type: "sports", mass: 1700, wb: 2.74, track: 1.66, tire: 27, kw: 400, hp: 536, lbft: 520, tq: 10800, pave: 1.12, cg: 0.45, travel: 0.12, clr: 0.13,
    fo: 0.95, ro: 1.05, w: 1.94, hood: 0.92, belt: 0.95, roof: 1.34, ws: 0.72, rake: 0.85, tail: 0.9, vmax: 72, kind: "pursuit", hp100: 90 }),
  heavy: car("toyota-supra-mk4", { id: "police-heavy", name: "Heavy SUV", type: "suv", mass: 3300, wb: 3.1, track: 1.74, tire: 33, kw: 390, hp: 523, lbft: 560, tq: 15500, pave: 0.94, cg: 0.66, travel: 0.2, clr: 0.24, steer: 37,
    fo: 1.0, ro: 1.2, w: 2.06, hood: 1.24, belt: 1.28, roof: 1.96, ws: 0.7, rake: 0.5, tail: 0.2, vmax: 58, kind: "heavy", hp100: 230 })
};
// What each level of the police is like. What differs is the drivers and how many there are; nobody's car is made faster.
//   lat how hard they corner, m/s2 · slow how late they see what you do, s · ram how much of their speed they will hit you with ·
//   see how far off they spot you, m · bust s beside you, stopped, to arrest you · cool s out of sight to get away, before the heat's share ·
//   climb s of chase to the next heat level · start, most the heat levels · fewer cars than the full table
export const POLICE_LEVELS = {
  easy: { id: "easy", name: "Easy", lat: 5.2, slow: 0.55, ram: 0.35, see: 75, bust: 7, cool: 14, hot: 24, climb: 62, start: 1, most: 4, fewer: 1, pace: 0.94 },
  medium: { id: "medium", name: "Medium", lat: 6.3, slow: 0.3, ram: 0.6, see: 95, bust: 6, cool: 15, hot: 34, climb: 52, start: 1, most: 5, fewer: 0, pace: 1 },
  hard: { id: "hard", name: "Hard", lat: 7.8, slow: 0.12, ram: 1, see: 115, bust: 3.5, cool: 19, hot: 45, climb: 36, start: 2, most: 5, fewer: 0, pace: 1.06 }
};
// Who is out at each heat level (index 1 to 5). block: roadblocks; spikes: strips laid across the street; chopper: the helicopter.
export const HEAT = [null,
  { cars: ["patrol", "patrol"] },
  { cars: ["patrol", "patrol", "pursuit"] },
  { cars: ["patrol", "pursuit", "pursuit"], block: 1 },
  { cars: ["patrol", "pursuit", "pursuit", "heavy"], block: 1, spikes: 1 },
  { cars: ["pursuit", "pursuit", "heavy", "heavy"], block: 1, spikes: 1, chopper: 1 }];
export const HEAT_SAID = ["", "Patrol cars are after you.", "More units. They will try to spin you out.", "Roadblocks ahead. Go round them, or through the end of a car.", "Heavy SUVs and spike strips. Spikes flatten your tires for a while.", "The police helicopter is up. It can only stay so long."];
