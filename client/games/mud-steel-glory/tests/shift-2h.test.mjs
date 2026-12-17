// Owner, 2026-12-17: shifting into 2H switches the lockers off, and each one costs the action it would
// cost by hand. The sway disconnect comes off too, for free. Without enough actions for all of it, the shift is refused.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");

function driver() {
  const g = E.create({ seed: 5, players: [{ name: "A" }, { name: "B" }] });
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  const p = E.current(g);
  p.mustClear = false; p.tc = "4H";
  return { g, p };
}

test("2H with both lockers on and 3 actions left: lockers off, then the shift (3 actions)", () => {
  const { g, p } = driver();
  p.front = p.rear = true; g.t.used = 1;              // 4H: 3 of 4 left
  assert.equal(E.shiftCost(p, "2H"), 3);
  const r = E.apply(g, { type: "shift", to: "2H" });
  assert.ok(r.ok, r.error);
  assert.equal(p.tc, "2H"); assert.equal(p.front, false); assert.equal(p.rear, false);
  assert.equal(g.t.used, 4, "two lockers + the shift");
  assert.equal(E.left(g), 2, "6 in 2H less the 4 used");
  assert.deepEqual(r.events.filter((e) => e.type === "locker").map((e) => e.which), ["front", "rear"]);
});

test("2H with both lockers on and 1 action left is refused: disengage them first", () => {
  const { g, p } = driver();
  p.front = p.rear = true; g.t.used = 3;              // 4H: 1 left
  const r = E.apply(g, { type: "shift", to: "2H" });
  assert.equal(r.ok, false);
  assert.match(r.error, /Disengage both lockers first/);
  assert.equal(p.tc, "4H"); assert.ok(p.front && p.rear); assert.equal(g.t.used, 3, "nothing spent");
  assert.ok(E.apply(g, { type: "locker", which: "front" }).ok, "the action goes on a locker instead");
});

test("the sway disconnect comes off free; with nothing engaged the shift is one action", () => {
  const { g, p } = driver();
  p.sway = true; g.t.used = 3;                       // 4H: 1 left, still enough
  assert.equal(E.shiftCost(p, "2H"), 1);
  assert.ok(E.apply(g, { type: "shift", to: "2H" }).ok);
  assert.equal(p.sway, false); assert.equal(g.t.used, 4);
  assert.ok(E.apply(g, { type: "shift", to: "4H" }).ok);
  assert.equal(p.sway, false, "back in 4H it stays off until re-engaged");
  const b = driver();
  assert.equal(E.shiftCost(b.p, "2H"), 1);
  assert.equal(E.shiftCost(Object.assign({}, b.p, { front: true }), "4L"), 1, "4H to 4L keeps the lockers, one action");
});
