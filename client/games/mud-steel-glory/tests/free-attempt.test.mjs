// A driver trapped at an obstacle keeps their free attempt after spending their last action.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");

function trapped() {
  const g = E.create({ seed: 5, players: [{ name: "A" }, { name: "B" }] });
  const obs = Object.keys(g.obstacles)[0];
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  const p = E.current(g);
  p.at = obs; p.mustClear = true; g.obstacles[obs].revealed = true;
  return { g, p };
}

test("the last rig switch does not end a trapped driver's turn", () => {
  const { g, p } = trapped();
  E.apply(g, { type: "shift", to: "4L" });           // 4L: two actions, one spent
  assert.equal(E.left(g), 1);
  const r = E.apply(g, { type: "tire", to: "L" });   // the last action
  assert.equal(r.error, undefined);
  assert.equal(E.left(g), 0);
  assert.equal(E.current(g).id, p.id, "still their turn");
  assert.equal(E.apply(g, { type: "attemptObstacle" }).error, undefined, "the free attempt can still be made");
});

test("a driver who is not trapped still ends the turn on the last action", () => {
  const { g, p } = trapped();
  p.mustClear = false;
  E.apply(g, { type: "shift", to: "4L" });
  E.apply(g, { type: "tire", to: "L" });
  assert.notEqual(E.current(g).id, p.id);
});

test("after getting stuck, the last action ends the turn as before", () => {
  const { g, p } = trapped();
  g.t.obstacleFailed = true;
  E.apply(g, { type: "shift", to: "4L" });
  E.apply(g, { type: "tire", to: "L" });
  assert.notEqual(E.current(g).id, p.id);
});

test("shifting to 2H mid-turn raises the limit to 6, and actions already used still count", () => {
  const g = E.create({ seed: 5, players: [{ name: "A" }, { name: "B" }] });
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  const p = E.current(g);
  p.tc = "4H"; p.mustClear = false;
  assert.equal(E.left(g), 4);
  E.apply(g, { type: "tire", to: "L" });               // 1 used in 4H
  E.apply(g, { type: "shift", to: "2H" });             // the shift is the 2nd
  assert.equal(E.current(g).id, p.id);
  assert.equal(E.left(g), 4, "6 in 2H less the 2 already used");
});

test("whoever picks a start first moves last, and everyone starts with two gear cards", () => {
  [2, 3, 4].forEach((n) => {
    const g = E.create({ seed: n, players: Array.from({ length: n }, (_, i) => ({ name: "D" + i })) });
    assert.equal(g.setupOrder[0], n - 1, "the last driver in turn order picks first");
    assert.deepEqual(g.players.map((p) => p.gear.length), Array(n).fill(2));
  });
});

test("a last shift into 4L does not end a trapped driver's turn either", () => {
  const { g, p } = trapped();
  p.tc = "4H";
  E.apply(g, { type: "tire", to: "L" });
  E.apply(g, { type: "shift", to: "4L" });           // 4L's limit is 2: both are now used
  assert.equal(E.left(g), 0);
  assert.equal(E.current(g).id, p.id, "still their turn");
  assert.equal(E.apply(g, { type: "attemptObstacle" }).error, undefined);
});
