// node tests/laps.mjs [tracks] : a race over more than one lap (js/laps.js) for the computer's drivers: the lap joins up with
// itself, a full field goes round and round without anyone being put back at the line, and lapping takes as long as it should.
import { loadWorld } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { Racer, gridSlot, shove, finishAt, raceEnd } from "../js/race-core.js";
import { LapRoad, lapsOn, lapsFor } from "../js/laps.js";

let bad = 0; const check = (ok, what, more = "") => { if (!ok) { bad++; console.log("FAIL " + what, more); } }, DT = 1 / 60;
check(lapsOn(10, 3600) === 10 && lapsOn(10, 20776) === 2 && lapsOn(undefined, 3600) === 1 && lapsFor(13624).join() === "1,2,3", "a long track offers fewer laps");
for (const id of (process.argv[2] || "k5,k11").split(",")) {
  const w = await loadWorld(id), R = new LapRoad(w), a = {}, b = {}; let jump = 0, turn = 0;
  for (let s = R.L - 30; s < R.L + 30; s += 0.5) { R.pathAt(s, a); R.pathAt(s + 0.5, b); jump = Math.max(jump, Math.hypot(a.x - b.x, a.z - b.z)); turn = Math.max(turn, Math.abs(a.hx * b.hz - a.hz * b.hx)); }
  check(jump < 1.3 && turn < 0.35, id + ": the end of the lap runs on into its beginning", [jump, turn]);
  for (const s of [12, R.L - 1, R.L + 4, 2.5 * R.L]) { R.pathAt(s, a); R.stayOnPath(a.x, a.z, R.indexAt(s), 60); check(Math.abs(R.ns - s) < 3.2, id + ": a place on the lap is found again", [s, R.ns]); }
  const one = finishAt(w, raceEnd(w, "full")), laps = 2, fin = one + (laps - 1) * R.L, all = [], others = () => all, rigs = ["toyota-supra", "jeep-wrangler-jl", "ford-bronco"].filter(r => RIG[r]);
  ["hard", "easy", "medium"].forEach((lv, k) => { const r = new Racer(w, RIG[rigs[k % rigs.length]], [], lv, { finish: fin, others, lap: R, seed: k + 1, name: lv }); const g = gridSlot(k, 3, w.startS); r.stand(g.s, g.lat); r.first = 0; all.push(r); });
  let t = 0, notes = []; const vs = all.map(r => r.veh); for (; t < 900 && all.some(r => !r.done); t += DT) { shove(vs); for (const r of all) { const n = r.step(DT, t); if (n) notes.push([r.name, n.why, Math.round(n.s)]); if (!r.first && r.s >= one) r.first = t; } }
  console.log(id, "lap", Math.round(R.L) + " m", "gap", R.gap.toFixed(1), all.map(r => `${r.name} ${r.first.toFixed(0)} s then ${(r.time - r.first).toFixed(0)} s, put back ${r.resets}`).join(" · "), JSON.stringify(notes.slice(0, 5)));
  for (const r of all) { check(r.done && r.time - r.first > r.first * 0.7 && r.time - r.first < r.first * 1.25, `${id}: ${r.name}'s second lap takes about as long as its first`); check(r.resets <= 1, `${id}: ${r.name} keeps to the road`, r.resets); }
}
if (bad) process.exit(1); console.log("Laps check passed.");
