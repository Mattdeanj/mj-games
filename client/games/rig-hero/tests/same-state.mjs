// A rig put back as it was (js/same-spot.js): node tests/same-state.mjs   ("Same state check passed.")
// Every rig is driven, copied into one just built, and the two are driven on: they must stay together to the last digit.
import assert from "node:assert/strict";
import { loadWorld, makeRig } from "./harness.mjs";
import { Vehicle } from "../js/physics.js";
import { RIG } from "../js/rigs.js";
import { copyState, still } from "../js/same-spot.js";
const w = await loadWorld("t34"), go = (v, n, d) => { for (let i = 0; i < n; i++) v.step(1 / 60, { drive: d, brake: 0, steer: Math.sin(i / 20) * 0.4, reverse: false, handbrake: false }); };
let n = 0; for (const id of Object.keys(RIG)) {
  const gear = ["air-lockers", "coilovers"], a = makeRig(w, id, gear, 40); if (a.kit.ranges.includes("4L")) a.setTC("4L"); a.pressure = 1; a.crawlSpeed = 1; go(a, 150, 0.7);
  const s = still(a), b = new Vehicle(RIG[id], gear, w, { rockMu: a.rockMu }); copyState(s, b); copyState(s, b);
  assert.deepEqual([b.p, b.q, b.v, b.tc, b.pressure, b.crawlSpeed], [a.p, a.q, a.v, a.tc, a.pressure, a.crawlSpeed], id);
  const rut = [new Map([...w.ruts].map(([k, q]) => [k, q.slice()])), w.rutN], rocks = w.rocks.map(r => [r[0], r[1]]); go(a, 90, 0.5); const end = [...a.p, ...a.v];
  w.ruts = rut[0]; w.rutN = rut[1]; w._rbk = -1; w.rocks.forEach((r, i) => { if (r[0] !== rocks[i][0] || r[1] !== rocks[i][1]) { w._gridRock(r, false); [r[0], r[1]] = rocks[i]; w._gridRock(r, true); } });
  go(b, 90, 0.5); [...b.p, ...b.v].forEach((x, i) => assert.ok(Math.abs(x - end[i]) < 1e-6, id + " parts from itself: " + x + " / " + end[i])); n++;
}
console.log("Same state check passed. (" + n + " rigs)");
