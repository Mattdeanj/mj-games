// Names in an action are the game's own: online rooms apply what any seated device sends, so a word
// like "toString" or "constructor" (an object's built-in name, not a table entry) must be refused, not
// saved as a rig setting, a scouted state or a seat. Before the fix, "shift" to "toString" was accepted
// and the room kept a rig in gear "toString" for every player to see.
// Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const D = E.data;
const ODD = ["toString", "constructor", "__proto__", "hasOwnProperty", "valueOf", "length", "", null, 1.5, -1, "0"];

function started(seed) {
  const g = E.create({ seed, players: [{ name: "A" }, { name: "B" }] });
  E.apply(g, { type: "chooseStart", state: E.startStates(g)[0] });
  E.apply(g, { type: "chooseStart", state: E.startStates(g)[1] });
  return g;
}

test("rig settings take only their own names", () => {
  for (const type of ["shift", "tire", "mode"]) for (const to of ODD) {
    const g = started(7);
    const before = JSON.stringify(g);
    const r = E.apply(g, { type, to });
    assert.equal(r.ok, false, `${type} to ${JSON.stringify(to)} refused`);
    assert.equal(JSON.stringify(g), before, `${type} to ${JSON.stringify(to)} changed nothing`);
  }
  const g = started(7);
  assert.equal(E.apply(g, { type: "shift", to: "4L" }).ok, true, "a real gear still works");
});

test("cards that name a seat or states take only real ones", () => {
  for (const card of ["rooftop-tent", "tow-strap", "drone-survey"]) for (const odd of ODD) {
    const g = started(11);
    const p = g.players[g.turn];
    p.gear.push(card); g.deck.splice(g.deck.indexOf(card), 1);
    const before = JSON.stringify(g);
    let r;
    assert.doesNotThrow(() => { r = E.apply(g, { type: "play", card, target: odd, take: "winch", states: [odd, odd] }); }, `${card} with ${JSON.stringify(odd)}`);
    assert.equal(r.ok, false, `${card} with ${JSON.stringify(odd)} refused`);
    assert.equal(JSON.stringify(g), before, `${card} with ${JSON.stringify(odd)} changed nothing`);
  }
});
