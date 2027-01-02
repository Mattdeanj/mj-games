// How long each gun takes to put a rig out, if every round lands, from behind, the side and the front, in a demolition.
// node tests/gun-power.mjs      (a table, no pass or fail)
import { loadWorld } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { Damage, WEAPONS, HELD, strike } from "../js/derby-core.js";
import { MAGS } from "../js/mags.js";
const w = await loadWorld("k4"), RATE = { mini: 4 / 0.03, gun: 2 / 0.11, coax: 1 / 0.085, cannon: 5, chin: 1 / 0.096, wrist: 1 / 0.17 }, MAG = { mini: "minis", gun: "guns", coax: "coax", cannon: "cannons", chin: "chin", wrist: "wrist" }, by = {};
for (const id of ["toyota-older", "jeep-wrangler-jl", "humvee", "aston-db5", "tumbler", "m1-abrams"]) for (const k of ["mini", "cannon", "gun", "coax", "chin", "wrist"]) {
  const row = [];
  for (const [face, at, dir] of [["behind", [0, 0, 2], [0, 0, -1]], ["side", [0.9, 0, 0.2], [-1, 0, 0]], ["front", [0, 0, -2], [0, 0, 1]]]) {
    const v = new Vehicle(RIG[id], new Set(), w), c = { veh: v, dmg: new Damage(v.rig, v) }, M = MAGS[MAG[k]]; let t = 0, n = 0, load = 0, q5 = 0;
    for (; t < 200 && !c.dmg.dead; t += 0.05) { if (load > 0) { load -= 0.05; continue; } for (let want = RATE[k] * 0.05; want > 0; want--) strike([c], { kind: k === "coax" ? "gun" : k, by, veh: v, power: HELD[k === "coax" ? "gun" : k] * Math.min(1, want), at, dir }, t); if ((n += RATE[k] * 0.05) >= M.size) { n = 0; load = M.load; } c.dmg.step(0.05, 0.5); if (Math.abs(t - 5) < 0.03) q5 = c.dmg.health; }
    row.push(`${face} ${t >= 200 ? " never" : t.toFixed(0).padStart(4) + " s"} (${q5.toFixed(0)} left at 5 s)`);
  }
  console.log(id.padEnd(18), k.padEnd(7), row.join("   "));
}
