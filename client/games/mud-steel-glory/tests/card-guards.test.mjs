// A second copy of a gear card that is already working this turn is refused and kept (the card sheet already says
// "Already active this turn"; online the engine is the only guard), and Drone Survey scouts 3 different states.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");

function playing() {
  const g = E.create({ seed: 7, players: [{ name: "A" }, { name: "B" }] });
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  return { g, p: E.current(g) };
}

test("a second copy of a card already working this turn is refused and kept", () => {
  for (const id of ["coilovers", "gas-cans", "mud-tires", "zip-ties", "spotter"]) {
    const { g, p } = playing();
    p.gear = [id, id];
    assert.equal(E.apply(g, { type: "play", card: id, player: p.id }).error, undefined, id + ": the first copy plays");
    const r = E.apply(g, { type: "play", card: id, player: p.id });
    assert.ok(r.error, id + ": the second copy is refused");
    assert.deepEqual(p.gear, [id], id + ": and stays in the hand");
  }
});

test("V8 Swap still stacks (each copy adds two actions)", () => {
  const { g, p } = playing();
  p.gear = ["v8-swap", "v8-swap"];
  const before = E.limit(g);
  E.apply(g, { type: "play", card: "v8-swap", player: p.id });
  assert.equal(E.apply(g, { type: "play", card: "v8-swap", player: p.id }).error, undefined);
  assert.equal(E.limit(g), before + 4);
});

test("Drone Survey peeks at 3 different states, not one state three times", () => {
  const { g, p } = playing();
  const hidden = Object.keys(g.obstacles).filter((s) => !g.obstacles[s].revealed);
  p.gear = ["drone-survey"];
  E.apply(g, { type: "play", card: "drone-survey", states: [hidden[0], hidden[0], hidden[0], hidden[1], hidden[2]], player: p.id });
  assert.deepEqual(Object.keys(p.peeked).sort(), hidden.slice(0, 3).sort());
});
