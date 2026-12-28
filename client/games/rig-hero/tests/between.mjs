// node tests/between.mjs — pictures between two steps of the driving (js/between.js): the rig glides on a 120 Hz screen, its
// axes stay square, and the driving finds everything as it left it.
import { Between } from "../js/between.js";
let bad = 0; const check = (ok, what, more = "") => { console.log((ok ? "  ok   " : "  FAIL ") + what + (more !== "" ? "  (" + more + ")" : "")); if (!ok) bad++; };
const turn = a => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)];
const rig = () => ({ p: [0, 1, 0], m: Float64Array.from(turn(0)), wheels: [0, 1, 2, 3].map(() => ({ cx: 0, cy: 0.4, cz: 0, px: 0, py: 0, pz: 0, roll: 0, steer: 0, c: 0.1 })) });
const v = rig(), B = new Between(), move = () => { B.step([v]); v.p[2] -= 0.5; v.t = (v.t || 0) + 0.03; v.m.set(turn(v.t)); for (const w of v.wheels) { w.roll += 1.2; w.cz -= 0.5; } };
const seen = []; let acc = 0, square = 0;
for (let f = 0; f < 120; f++) { acc += 1 / 120; while (acc >= 1 / 60 - 1e-9) { move(); acc -= 1 / 60; } const keep = JSON.stringify([v.p, [...v.m], v.wheels]); B.show([v], Math.max(0, acc * 60)); const m = v.m;
  square = Math.max(square, Math.abs(m[0] * m[3] + m[1] * m[4] + m[2] * m[5]), Math.abs(m[0] * m[6] + m[1] * m[7] + m[2] * m[8]), Math.abs(Math.hypot(m[6], m[7], m[8]) - 1), Math.abs(m[8] - m[0])); seen.push(v.p[2]); B.back(); if (JSON.stringify([v.p, [...v.m], v.wheels]) !== keep) bad++; }
const gaps = seen.slice(4).map((z, i, a) => i ? a[i - 1] - z : 0.25); check(gaps.every(g => Math.abs(g - 0.25) < 1e-6), "even steps of a quarter metre at 120 pictures a second", Math.min(...gaps).toFixed(3) + " to " + Math.max(...gaps).toFixed(3));
check(square < 1e-6, "the body's directions stay at right angles", square); check(!bad, "the driving gets everything back as it was");
B.step([v]); v.p[0] += 50; B.show([v], 0.1); check(v.p[0] === 50, "a rig put somewhere else is not smeared across the way there"); B.back();
console.log(bad ? bad + " check(s) failed." : "Between check passed."); process.exit(bad ? 1 : 0);
