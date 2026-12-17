// Setup advisor (js/advisor.js): its plan must be legal, fit this turn and actually help.
// Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const A = require("../js/advisor.js");
const D = E.data;

function game(at) {
  const g = E.create({ seed: 42, players: [{ name: "A" }, { name: "B" }] });
  E.apply(g, { type: "chooseStart", state: "TN" });
  E.apply(g, { type: "chooseStart", state: "TN" });
  const p = E.current(g); p.at = at; p.mustClear = false; p.doneHere = null;
  return { g, p };
}

test("advisor: every step applies, the turn survives with one action to run, odds go up", () => {
  for (const t of D.trails.slice(0, 12)) {
    const { g, p } = game(t.state);
    const r = A.plan(g, p.id, t.stages, { n: 300, scanN: 120 });
    assert.ok(r.best.odds >= r.now.odds, t.name);
    const turn = g.turn;
    for (const s of r.steps) { const res = E.apply(g, s); assert.ok(res.ok, t.name + ": " + A.stepText(s) + ": " + res.error); }
    assert.equal(g.turn, turn, t.name + ": setting up must not end the turn");
    assert.ok(E.left(g) >= 1, t.name + ": one action left to run it");
    assert.ok(E.apply(g, { type: "attemptTrail", trail: t.id }).ok, t.name + ": the run starts");
  }
});

test("advisor: freeing shifts go first, costly shifts after tires and mode, lockers last", () => {
  const { p } = game("UT");
  p.tc = "2H"; p.tire = "H"; p.mode = "auto";
  const s = A.stepsTo(p, { tc: "4L", tire: "L", mode: "rock", front: true, rear: false, sway: false });
  assert.deepEqual(s.map((x) => x.type), ["tire", "mode", "shift", "locker"]);
  p.tc = "4L"; p.front = true;
  const s2 = A.stepsTo(p, { tc: "2H", tire: "H", mode: "auto", front: false, rear: false, sway: false });
  assert.deepEqual(s2.map((x) => x.type), ["shift"]); // the shift to 2H switches the locker off (and pays an action for it)
});

test("advisor: nothing suggested when no actions are spare", () => {
  const { g, p } = game("UT");
  g.t.used = E.limit(g) - 1; // only the action to run is left
  const r = A.plan(g, p.id, E.trailById(D.states.UT.trails[0]).stages, { n: 200, scanN: 100 });
  assert.equal(r.steps.length, 0);
  assert.equal(r.better, false);
});

test("advisor: the same rig on the same trail shows the same odds whatever the dice did (chunk 122)", () => {
  const t = E.trailById(D.states.UT.trails[0]);
  const { g, p } = game("UT");
  const seen = new Set();
  for (const rng of [1, 99, -12345, 0x7fffffff, 2024]) {
    g.rng = rng;
    const r = A.plan(g, p.id, t.stages);
    seen.add(A.pct(r.best.odds) + "/" + A.pct(r.now.odds));
  }
  assert.equal(seen.size, 1, [...seen].join(", "));
  assert.equal(g.rng, 2024, "the advisor leaves the game's dice alone");
});

test("advisor (chunk 196): a damaged rig's best setup can include a repair, and its steps apply", () => {
  const stages = [{ target: 40, terrain: "S" }];
  const { g, p } = game("TN");
  for (const a of [{ type: "shift", to: "4H" }, { type: "locker", which: "front" }, { type: "locker", which: "rear" }]) assert.ok(E.apply(g, a).ok);
  p.tire = "L"; p.damage = 8; g.t.used = 0; // set up already, but damaged
  const r = A.plan(g, p.id, stages, { n: 300, scanN: 120 });
  const rep = r.steps.filter((s) => s.type === "repair");
  assert.equal(rep.length, 1, "a repair is advised (" + r.steps.map(A.stepText).join(", ") + ")");
  assert.equal(A.stepText(rep[0]), "repair (\u22124 damage)");
  assert.ok(r.best.odds > r.now.odds + 0.1);
  for (const s of r.steps) { const res = E.apply(g, s); assert.ok(res.ok, A.stepText(s) + ": " + res.error); }
  assert.equal(p.damage, 4);
  assert.ok(E.left(g) >= 1, "one action left");
  const after = A.runOdds(g, p, {}, stages, 300).odds;
  assert.ok(Math.abs(after - r.best.odds) < 0.08, after + " vs " + r.best.odds);
  // the same rig undamaged: no repair step
  p.damage = 0;
  assert.ok(!A.plan(g, p.id, stages, { n: 300, scanN: 120 }).steps.some((s) => s.type === "repair"));
});
