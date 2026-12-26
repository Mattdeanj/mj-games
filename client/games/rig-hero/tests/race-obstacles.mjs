// The race driver at every obstacle of a trail, one rig at a time: does it get up, is it set back, does it roll?
//   node tests/race-obstacles.mjs <trail,trail> [rig,rig] [metres before the obstacle it starts]
// A survey to compare two versions of js/race-driver.js with, not a pass or fail: one line per try, then the sums. Fives and some
// fours are meant to stop a stock rig. Judge on many trails; a single obstacle flips on a centimetre. About 1 s per try, so split
// the trails over a few runs at once.
import { loadWorld } from "./harness.mjs";
import { RIG } from "../js/rigs.js";
import { Racer } from "../js/race-core.js";
const [trails = "t34", rigs = "jeep-wrangler-jl,unimog,humvee,mercedes-g-class,ford-f150-raptor-r,suzuki-jimny", before = "25"] = process.argv.slice(2);
let n = 0, up = 0, sets = 0, rolled = 0;
for (const t of trails.split(",")) {
  const w = await loadWorld(t);
  for (const o of w.obstacles) for (const id of rigs.split(",")) {
    w.restore();
    const r = new Racer(w, RIG[id], [], "hard", { finish: o.s1 + 12, seed: 1, others: () => [] });
    r.stand(Math.max(3, o.s0 - before), 0);
    let time = 0, back = 0, over = "";
    for (; time < 75 && !r.done; time += 1 / 60) {
      if (r.step(1 / 60, time)) back++;
      if (r.veh.upY < 0.3 && !over) over = "ROLLED " + (r.s - o.s0).toFixed(0) + " m in, at " + (r.veh.fwdSpeed / 0.447).toFixed(1) + " mph";
      r.veh.events.length = 0;
    }
    n++; if (r.done) up++; sets += back; if (over) rolled++;
    console.log(t.padEnd(4), o.name.padEnd(28), o.rating || 2, id.padEnd(20), r.done ? "up " : "no ", (time.toFixed(0) + " s").padStart(5), "set back", back, over);
  }
}
console.log(`${n} tries: ${up} up, set back ${sets} times, ${rolled} rolled.`);
