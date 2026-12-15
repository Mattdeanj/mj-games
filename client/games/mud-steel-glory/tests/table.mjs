// Table test for 3-4 drivers: one seat plays a variant of the computer driver, the rest the shipped
// one; the variant's seat rotates every game, so a fair share is 1 in N.
// Run: node client/games/mud-steel-glory/tests/table.mjs [games=400] [players=4] [level=boss]
// B_TUNE='{"distW":1.4}' tunes the variant's knobs (tune() in js/ai.js); AI_B=path gives it another ai.js.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
delete process.env.MSG_AI_TUNE;
const AI = require("../js/ai.js");
// the variant: a fresh copy of ai.js (or AI_B) loaded with its own tune knobs
const src = process.env.AI_B ? path.resolve(process.env.AI_B) : new URL("../js/ai.js", import.meta.url).pathname;
const copy = path.join(path.dirname(new URL("../js/ai.js", import.meta.url).pathname), ".ai-variant-" + process.pid + ".cjs");
fs.writeFileSync(copy, fs.readFileSync(src));
process.env.MSG_AI_TUNE = process.env.B_TUNE || "{}";
const AIB = require(copy);
fs.unlinkSync(copy);
const [N = 400, P = 4, L = "boss"] = process.argv.slice(2);
const n = Number(N), np = Number(P), seed0 = Number(process.env.SEED || 8000);
let wins = 0, done = 0, rounds = 0;
const bySeat = Array(np).fill(0);
for (let i = 0; i < n; i++) {
  const vs = i % np;
  const g = E.create({ seed: seed0 + Math.floor(i / np), players: Array.from({ length: np }, (_, k) => ({ name: "Bot" + k, cpu: true, level: L })) });
  const brain = (k) => (k === vs ? AIB : AI);
  while (g.phase === "setup") E.apply(g, brain(g.setupOrder[g.setupIndex]).next(g, L));
  let turns = 0;
  while (g.phase === "play" && turns++ < 1000) brain(g.turn).playTurn(g, L);
  if (g.phase !== "over") continue;
  done++; rounds += g.round; bySeat[g.winner]++;
  if (g.winner === vs) wins++;
}
console.log(`variant won ${wins}/${done} (${(wins / done * 100).toFixed(1)}%, fair ${(100 / np).toFixed(1)}%), ${(rounds / done).toFixed(1)} rounds, wins by seat ${bySeat.join("/")}`);
