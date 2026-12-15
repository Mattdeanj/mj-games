// The computer drivers must not cheat: a decision may only depend on what that driver could see.
// At every decision of many computer games, the hidden obstacle tiles this driver hasn't peeked are
// shuffled among their states (and the gear deck reshuffled); the driver must choose the same thing.
// Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const AI = require("../js/ai.js");

function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// A copy of the game as another world the driver can't tell apart from this one.
function otherWorld(g, who, r) {
  const c = JSON.parse(JSON.stringify(g));
  const me = c.players[who];
  const hidden = Object.keys(c.obstacles).filter((k) => !c.obstacles[k].revealed && !(me.peeked && me.peeked[k]));
  const tiles = shuffle(hidden.map((k) => ({ terrain: c.obstacles[k].terrain, target: c.obstacles[k].target })), r);
  hidden.forEach((k, i) => {
    Object.assign(c.obstacles[k], tiles[i]);
    // a rival who peeked there saw the tile that is there in this world
    c.players.forEach((o) => { if (o.peeked && o.peeked[k]) o.peeked[k] = { terrain: tiles[i].terrain, target: tiles[i].target }; });
  });
  if (Array.isArray(c.deck)) shuffle(c.deck, r);
  return c;
}

for (const level of ["boss", "weekend"]) {
  test(`${level}: decisions don't depend on hidden obstacle tiles or the deck`, () => {
    let checked = 0, differ = [];
    for (let s = 0; s < 6; s++) {
      const r = mulberry(77 + s);
      const g = E.create({ seed: 900 + s, players: [0, 1, 2].map((k) => ({ name: "Bot" + k, cpu: true, level })) });
      let steps = 0;
      while (g.phase !== "over" && steps++ < 400) {
        const who = g.phase === "setup" ? g.setupOrder[g.setupIndex] : g.turn;
        const a = JSON.stringify(AI.next(JSON.parse(JSON.stringify(g)), level));
        for (let w = 0; w < 2; w++) {
          const b = JSON.stringify(AI.next(otherWorld(g, who, r), level));
          checked++;
          if (a !== b && differ.length < 5) differ.push(`seed ${900 + s}, ${g.phase} round ${g.round}: ${a} vs ${b}`);
        }
        let res = E.apply(g, AI.next(g, level));
        if (!res.ok) res = E.apply(g, g.attempt ? { type: "commit" } : { type: "endTurn" });
        if (!res.ok) break;
      }
    }
    assert.ok(checked > 500, "enough decisions checked: " + checked);
    assert.deepEqual(differ, [], "a decision changed with hidden information");
  });
}

// Chunk 209: Trail Boss plays a Drone Survey it holds, on up to 3 hidden obstacles nearest its rig
// that it hasn't peeked, and the engine then lets only that driver see them.
test("boss: plays Drone Survey on the nearest hidden obstacles it hasn't seen", () => {
  const g = E.create({ seed: 4242, players: [{ name: "A", cpu: true, level: "boss" }, { name: "B", cpu: true, level: "boss" }] });
  while (g.phase === "setup") E.apply(g, AI.next(g, "boss"));
  const p = E.current(g);
  p.gear.push("drone-survey");
  const a = AI.next(g, "boss");
  assert.equal(a.type, "play");
  assert.equal(a.card, "drone-survey");
  assert.ok(a.states.length >= 1 && a.states.length <= 3);
  a.states.forEach((k) => assert.ok(g.obstacles[k] && !g.obstacles[k].revealed && !p.peeked[k]));
  assert.equal(E.apply(g, a).ok !== false, true);
  a.states.forEach((k) => assert.deepEqual(p.peeked[k], { terrain: g.obstacles[k].terrain, target: g.obstacles[k].target }));
  g.players.filter((o) => o.id !== p.id).forEach((o) => assert.deepEqual(o.peeked, {}));
  assert.notEqual((AI.next(g, "boss") || {}).card, "drone-survey");
});
