// Head-to-head: two computer levels play each other, seats swapped every other game.
// Run: node client/games/mud-steel-glory/tests/h2h.mjs [games=200] [levelA=boss] [levelB=weekend]
// AI=path/to/ai.js compares another copy of the computer drivers (for A/B tests).
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const AI = require(process.env.AI ? path.resolve(process.env.AI) : "../js/ai.js");
// AI_B=path gives level B its own copy (e.g. a tuned boss against the shipped one).
const AIB = process.env.AI_B ? require(path.resolve(process.env.AI_B)) : AI;
const brain = (g, k, swap) => ((k === 1) !== swap ? AIB : AI);
const [N = 200, A = "boss", B = "weekend"] = process.argv.slice(2);
const n = Number(N), seed0 = Number(process.env.SEED || 5000);
const res = { [A + "#a"]: 0, [B + "#b"]: 0, stalls: 0, rounds: 0, seat1: 0, obst: 0, fails: 0, attempts: 0 };
for (let i = 0; i < n; i++) {
  const swap = i % 2 === 1, lv = swap ? [B, A] : [A, B];
  const g = E.create({ seed: seed0 + Math.floor(i / 2), players: lv.map((l, k) => ({ name: "Bot" + (k + 1), cpu: true, level: l })) });
  while (g.phase === "setup") E.apply(g, brain(g, g.turn, swap).next(g, g.players[g.turn].level));
  let turns = 0;
  while (g.phase === "play" && turns++ < 800) {
    for (const e of brain(g, g.turn, swap).playTurn(g, g.players[g.turn].level)) {
      if (e.type === "attempt") { if (e.kind === "obstacle") res.obst++; else res.attempts++; }
      if (e.type === "fail" && e.kind === "trail") res.fails++;
    }
  }
  if (g.phase !== "over") { res.stalls++; continue; }
  res.rounds += g.round;
  if (g.winner === 0) res.seat1++;
  const winA = swap ? g.winner === 1 : g.winner === 0;
  res[winA ? A + "#a" : B + "#b"]++;
}
const done = n - res.stalls;
console.log(`${A} ${res[A + "#a"]} - ${res[B + "#b"]} ${B}  (${n} games, stalls ${res.stalls}, ${(res.rounds / done).toFixed(1)} rounds, seat 1 won ${(res.seat1 / done * 100).toFixed(0)}%, obstacle attempts ${res.obst}, trail runs ${res.attempts} with ${res.fails} failed stages)`);
