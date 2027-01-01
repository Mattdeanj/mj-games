// node tests/heist-layout.mjs [k20,k21]: does a city have what the heists need? Lays out 60 of every kind of job (js/heist-ways.js) and looks at
// how far off the safe houses are by the streets, whether they are apart, and whether all the ways out are there. Takes a few seconds.
// ("Heist layout check passed.")
import fs from "node:fs";
import { CITIES } from "../js/heist-cities.js";
import { townRoads } from "../js/heist-core.js";
import { JOBS } from "../js/heist-jobs.js";
import { layout } from "../js/heist-ways.js";
const ids = process.argv[2] ? process.argv[2].split(",") : Object.keys(CITIES), at = (L, q) => L.sort((a, b) => a - b)[Math.floor(q * (L.length - 1))], mi = m => (m / 1609.34).toFixed(2); let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log("FAIL", what); } };
const usual = {}; const rooms = Object.values(CITIES).map(c => c.room); ok(new Set(rooms).size === rooms.length && rooms.every(r => /^k\d{1,3}$/.test(r) && !CITIES[r]), "every city has a room id of its own");
for (const id of ids) {
  const d = JSON.parse(fs.readFileSync(new URL("../data/" + id + "/city.json", import.meta.url))), R = townRoads(d, id), S = d.sights.map(s => ({ name: s[0], x: s[1], z: s[2] })), far = [], apart = [], targets = new Set(), few = {};
  for (const job of Object.keys(JOBS)) for (let seed = 1; seed <= 60; seed++) {
    const L = layout(R, S, job, seed), T = L.target, E = L.exits, what = id + " " + job + " #" + seed; targets.add(T.name); ok(JSON.stringify(layout(R, S, job, seed)) === JSON.stringify(L), what + ": the same again from the same number");
    for (const [k, n] of Object.entries({ doors: 3, exits: 3, sides: 2, paint: 4, garages: 2, scaffolds: 5, swaps: 4, leaps: 1, round: 2 })) if (L[k].length < n) few[k] = (few[k] || 0) + 1;
    R.field(T.x, T.z, 20000); for (const q of E) far.push(R.D[R.near(q.x, q.z).e.a]); for (let i = 1; i < E.length; i++) for (let j = 0; j < i; j++) apart.push(Math.hypot(E[i].x - E[j].x, E[i].z - E[j].z));
  }
  usual[id] = at(far, 0.5);
  const all = Object.keys(JOBS).length * 60; console.log(`${id} ${CITIES[id] ? CITIES[id].name : "(not in CITIES yet)"}: safe houses ${mi(at(far, 0))} to ${mi(at(far, 1))} mi off by the streets, usually ${mi(at(far, 0.5))}; ${Math.round(at(apart, 0))} m apart at least; ${targets.size} places for a job; short of something: ${JSON.stringify(few)} of ${all}`);
  ok(at(far, 0) > 900 && at(far, 0.5) > 1300, id + ": the safe houses are a real drive away"); ok(at(apart, 0) > 250, id + ": they are not all in one place"); ok(targets.size >= 3, id + ": more than a couple of places for a job");
  for (const k of ["doors", "exits", "sides", "swaps", "round"]) ok(!few[k], id + ": every job has its " + k); for (const k of ["paint", "garages", "scaffolds", "leaps"]) ok((few[k] || 0) < all * 0.1, id + ": nearly every job has its " + k);
}
if (!process.argv[2]) for (const [a, A] of Object.entries(CITIES)) for (const [b, B] of Object.entries(CITIES)) if (A.run && !B.run) ok(A.pay >= B.pay * 1.4 && usual[a] > usual[b] * 1.4, A.name + " pays more than " + B.name + ", and it is a longer way to the safe house");
console.log(bad ? bad + " failed" : "Heist layout check passed."); process.exit(bad ? 1 : 0);
