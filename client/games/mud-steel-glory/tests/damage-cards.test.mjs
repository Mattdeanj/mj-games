// The damage gear cards do what their text says, on passes and failures, alone and together
// (hourly build, 2026-12-21): Roll Cage, Skid Plates, Spotter, Zip Ties, Beadlock Wheels.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const D = require("../js/data.js");

const CARDS = ["roll-cage", "skid-plates", "spotter", "zip-ties", "beadlock-wheels"];

// A driver at an obstacle, with some of the cards played, rolls it once (bumped or not) and commits.
function attempt(seed, cards, bump, damage) {
  const g = E.create({ seed, players: [{ name: "A" }, { name: "B" }] });
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: E.startStates(g)[g.setupIndex] });
  const p = E.current(g);
  const obs = Object.keys(g.obstacles)[seed % Object.keys(g.obstacles).length];
  p.at = obs; p.mustClear = true; g.obstacles[obs].revealed = true; p.damage = damage;
  p.gear = cards.slice();
  cards.forEach((c) => assert.equal(E.apply(g, { type: "play", card: c }).error, undefined, "play " + c));
  assert.equal(E.apply(g, { type: "attemptObstacle" }).error, undefined);
  if (bump) E.apply(g, { type: "bump" });
  const a = g.attempt, before = p.damage;
  const raw = a.dice.reduce((s, d) => s + E.dieValue(p, d), 0) + (cards.includes("coilovers") ? 4 : 0);
  const shown = E.total(g, p, a);
  const bumpDie = a.dice.find((d) => d.src === "bump");
  const passed = shown >= a.target, margin = shown - a.target;
  const r = E.apply(g, { type: "commit" });
  assert.equal(r.error, undefined);
  const ev = r.events || [];
  const took = p.damage - before;
  return { g, p, ev, took, raw, shown, passed, margin, bumpDie, fail: ev.find((e) => e.type === "fail") };
}

test("the damage cards follow their text over many rolls", () => {
  let fails = 0, passes = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const cards = CARDS.filter((c, i) => (seed >> i) & 1);
    const bump = seed % 3 === 0, damage = seed % 7;
    const { p, took, raw, shown, passed, margin, bumpDie, fail } = attempt(seed, cards, bump, damage);
    const has = (c) => cards.includes(c);
    const where = `seed ${seed} [${cards.join(",")}]${bump ? " bumped" : ""}`;
    // Zip Ties: your damage doesn't count against your rolls
    assert.equal(shown, raw - (has("zip-ties") ? 0 : damage), where + ": the roll's total");
    let want;
    if (passed) {
      passes++;
      // Spotter: no close-call or bump damage
      want = has("spotter") ? 0 : (margin === 0 ? 2 : margin === 1 ? 1 : 0) + (bumpDie ? bumpDie.value : 0);
    } else {
      fails++;
      assert.ok(fail, where + ": a short roll fails");
      // Beadlock Wheels: 4 more d4 for damage if you fail
      assert.equal(fail.rolls.length, D.TIRE_D4[p.tire] + (has("beadlock-wheels") ? 4 : 0), where + ": damage dice");
      assert.ok(fail.rolls.every((v) => v >= 1 && v <= 4), where + ": damage dice are d4s");
      // Failed attempts still roll damage (Spotter too); the bump die adds to it
      want = fail.rolls.reduce((s, v) => s + v, 0) + (bumpDie ? bumpDie.value : 0);
      // Roll Cage: half the rolled damage, odd counts rounded up to even first
      if (has("roll-cage")) want = (want + (want % 2)) / 2;
    }
    // Skid Plates: at most 3 damage this turn
    if (has("skid-plates")) want = Math.min(want, 3);
    assert.equal(took, want, where + ": damage taken");
  }
  assert.ok(fails > 200 && passes > 200, `both outcomes covered (${passes} passes, ${fails} fails)`);
});
