// Gas Cans ("Up to three moves are free this turn"): spending the last action doesn't end the turn
// while free moves are left and the rig can drive; the turn ends after the last free move.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const D = E.data;

function ready() {
  const g = E.create({ seed: 7, players: [{ name: "A" }, { name: "B" }] });
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  const p = E.current(g);
  // somewhere with no obstacle, with clear neighbours
  p.at = Object.keys(D.states).find((s) => !g.obstacles[s] && D.states[s].adj.every((n) => !g.obstacles[n]));
  p.mustClear = false; p.front = p.rear = false;
  p.gear = ["gas-cans"];
  assert.equal(E.apply(g, { type: "play", card: "gas-cans" }).error, undefined);
  return { g, p };
}
// Spends the turn's actions on tire changes (stops if the turn passes).
const spendAll = (g) => { const id = E.current(g).id; while (E.left(g) > 0 && E.current(g).id === id) E.apply(g, { type: "tire", to: E.current(g).tire === "M" ? "L" : "M" }); };

test("the last action keeps the turn while Gas Cans moves are left", () => {
  const { g, p } = ready();
  spendAll(g);
  assert.equal(E.left(g), 0);
  assert.equal(E.current(g).id, p.id, "still their turn");
  let at = p.at;
  for (let i = 0; i < 3; i += 1) {
    const to = D.states[at].adj.find((n) => !g.obstacles[n]);
    assert.ok(to, "a clear neighbour");
    assert.equal(E.apply(g, { type: "move", to }).error, undefined, "free move " + (i + 1));
    at = to;
    if (i < 2) assert.equal(E.current(g).id, p.id, "still their turn after free move " + (i + 1));
  }
  assert.notEqual(E.current(g).id, p.id, "the turn ends after the third free move");
});

test("with a locker on (can't drive) the last action still ends the turn", () => {
  const { g, p } = ready();
  p.front = true;
  spendAll(g);
  assert.notEqual(E.current(g).id, p.id);
});

test("with all three free moves used the last action ends the turn", () => {
  const { g, p } = ready();
  g.t.freeMoves = 3;
  spendAll(g);
  assert.notEqual(E.current(g).id, p.id);
});
