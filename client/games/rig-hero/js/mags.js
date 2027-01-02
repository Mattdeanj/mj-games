// Magazines (the owner, 2026-12-28: "The magazine expired way too quickly. Let's have a little counter that shows you how many you have
// left out of the size of the magazine, and it only has to reload once that's expired ... relatively realistic for like a heavy machine
// gun or light machine gun"). Every gun that fires a stream (STREAM, js/cannon.js) has one: it is only reloaded once it is empty, and
// the same goes for the computer's rigs in a derby. To change a size, change its number in MAGS below:
// seconds of fire = size x every / muzzles that fire at once (STREAM).
//   coax     the M240 beside the tank's cannon: 250, 21 s (the owner, the same day, of 1,000 and its 85 s: "probably too many rounds for the Batmobile
//            and the tank. I was thinking maybe more like 250 rounds. I don't know")
//   minis    the DB5's six-barrel miniguns: 3,000, the usual magazine of an M134 on a vehicle (Dillon Aero's catalog), 22 s
//   guns     the Batpod's .50s: 400, the box a CROWS station carries for an M2, 22 s
//   cannons  the Tumbler's and the Batpod's: 100, 20 s, one at a time and five a second (he asked for 20 to 22 s, a round number, and "Cannons should fire slower than the
//            machine gun because they hit harder"). "It's going to be smaller than
//            the machine gun, like less rounds, but more than it is right now": a burst was 38.
//   chin     the helicopter's 30 mm chain gun: 300, the magazine the real one carries when it has its extra fuel tank in the same box (1,200 without), 29 s
//   hydra    its rockets: 76, four pods of nineteen, two at a time, 21 s
//   wrist    the space ranger's laser: 40 pulses, 7 s, and 3 s for the cell to fill again
// load: seconds to put in a new one (mine).
// What a round does is in WEAPONS (js/derby-core.js).
export const MAGS = { coax: { size: 250, load: 9 }, minis: { size: 3000, load: 8 }, guns: { size: 400, load: 8 }, cannons: { size: 100, load: 6 }, chin: { size: 300, load: 9 }, hydra: { size: 76, load: 10 }, wrist: { size: 40, load: 3 } };
// The walker's twin lasers fire the cannons' kind of round out of the cannons' magazine, and it has two heavier weapons beside them: each does this share of one.
export const LASER = 0.38;
export function mag(veh, id) { const M = veh.mags || (veh.mags = {}); return M[id] || (M[id] = { n: MAGS[id].size, t: 0 }); }
export const loaded = (veh, id) => !MAGS[id] || mag(veh, id).n > 0;
// Rounds leave it. True if that was the last of them: the new one is on its way.
export function spend(veh, id, k = 1) { const q = mag(veh, id); if (q.n <= 0) return true; q.n = Math.max(0, q.n - k); if (q.n > 0) return false; q.t = MAGS[id].load; return true; }
// Time goes by: an empty one is changed. Returns the guns that have just been loaded again.
export function reload(veh, dt) { let done = null; for (const id in veh.mags) { const q = veh.mags[id]; if (q.n <= 0 && (q.t -= dt) <= 0) { q.n = MAGS[id].size; q.t = 0; (done || (done = [])).push(id); } } return done; }
// What its key shows: rounds left, out of how many, and the ring round it.
export function counter(veh, id) { const q = mag(veh, id), size = MAGS[id].size; return q.n > 0 ? { text: q.n.toLocaleString("en-US"), of: "/ " + size.toLocaleString("en-US"), fill: q.n / size } : { wait: true, text: Math.ceil(q.t) + "s", of: "reload", fill: 1 - q.t / MAGS[id].load }; }
