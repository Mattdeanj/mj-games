// Engine fuzz: random actions (legal or not, from any seat) mixed with computer turns, checking after
// every step that the game is still whole: no throw, a refused action changes nothing, scores match
// the claimed trails, the 46 gear cards are all somewhere, the turn and actions stay in range, and a
// saved copy (JSON, as localStorage and online rooms keep it) plays on exactly like the original.
// Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const AI = require("../js/ai.js");
const D = E.data;

function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const STATES = Object.keys(D.states);
const one = (r, a) => a[Math.floor(r() * a.length)];

function randomAction(g, r) {
  const n = g.players.length, p = g.players[g.phase === "setup" ? g.setupOrder[g.setupIndex] : g.turn];
  const near = p && p.at ? D.states[p.at].adj : STATES;
  const types = ["move", "move", "shift", "tire", "mode", "locker", "sway", "repair", "attemptTrail", "attemptObstacle", "reroll", "bump", "commit", "commit", "endTurn", "play", "play", "chooseStart"];
  const type = one(r, types);
  const a = { type };
  if (r() < 0.1) a.player = Math.floor(r() * n); // someone else trying to act
  if (type === "move" || type === "chooseStart") a.state = a.to = r() < 0.85 ? one(r, near) : one(r, STATES);
  if (type === "chooseStart") a.state = one(r, r() < 0.8 ? D.START_STATES : STATES);
  if (type === "shift") a.to = one(r, ["2H", "4H", "4L", "4X"]);
  if (type === "tire") a.to = one(r, ["H", "M", "L", "Z"]);
  if (type === "mode") a.to = one(r, ["auto", "slippery", "mud", "sand", "rock", "lava"]);
  if (type === "locker") a.which = one(r, ["front", "rear", "middle"]);
  if (type === "attemptTrail") a.trail = p && p.at && D.states[p.at].trails.length && r() < 0.8 ? one(r, D.states[p.at].trails) : one(r, D.trails).id;
  if (type === "reroll") a.dice = g.attempt ? g.attempt.dice.filter(() => r() < 0.5).map((d) => d.id) : [1, 2];
  if (type === "commit" && r() < 0.2) a.save = one(r, ["winch", "shovel"]);
  if (type === "play") {
    a.card = p && p.gear.length && r() < 0.8 ? one(r, p.gear) : one(r, D.gearIds);
    const o = one(r, g.players);
    a.target = o.id; a.take = o.gear.length ? one(r, o.gear) : "winch";
    a.states = [0, 1, 2].map(() => one(r, STATES));
    a.to = one(r, near);
  }
  return a;
}

function check(g, msg) {
  const n = g.players.length;
  assert.ok(["setup", "play", "over"].includes(g.phase), msg + ": phase");
  assert.ok(g.turn >= 0 && g.turn < n, msg + ": turn in range");
  const cards = g.deck.length + g.discard.length + g.players.reduce((s, p) => s + p.gear.length, 0);
  assert.equal(cards, D.gearIds.length * 2, msg + ": every gear card is in the deck, the discards or a hand");
  const seen = new Set();
  for (const p of g.players) {
    const pts = p.badges.reduce((s, id) => s + E.trailById(id).difficulty, 0);
    assert.equal(p.score, pts, msg + ": " + p.name + "'s score is the sum of their trails");
    for (const b of p.badges) { assert.ok(!seen.has(b), msg + ": " + b + " claimed twice"); seen.add(b); assert.equal(g.claimed[b], p.id, msg + ": claim record"); }
    assert.ok(Number.isInteger(p.damage) && p.damage >= 0, msg + ": damage " + p.damage);
    if (p.at) assert.ok(D.states[p.at], msg + ": at a real state");
    assert.ok(D.TC[p.tc] && D.TIRE_D4[p.tire] != null, msg + ": rig settings");
  }
  if (g.phase === "play" && g.t) assert.ok(g.t.used >= 0 && g.t.used <= 12, msg + ": actions used " + g.t.used);
  if (g.phase === "over") assert.ok(g.winner != null && g.players[g.winner].score >= g.targetScore, msg + ": a real winner");
}

test("engine: random actions never break the game, and a saved copy plays on the same", () => {
  let steps = 0, refused = 0, games = 0;
  for (let s = 0; s < 15; s++) {
    const r = mulberry(4242 + s), n = 2 + (s % 3);
    const g = E.create({ seed: 7000 + s, players: Array.from({ length: n }, (_, k) => ({ name: "P" + k, cpu: k > 0, level: k % 2 ? "boss" : "weekend" })) });
    for (let i = 0; i < 1500 && g.phase !== "over"; i++) {
      const who = g.phase === "setup" ? g.setupOrder[g.setupIndex] : g.turn;
      const act = r() < 0.55 ? randomAction(g, r) : AI.next(JSON.parse(JSON.stringify(g)), g.players[who].level === "boss" ? "boss" : "weekend");
      const before = JSON.stringify(g), copy = JSON.parse(before);
      let res;
      try { res = E.apply(g, act); } catch (e) { assert.fail(`seed ${7000 + s} step ${i}: ${JSON.stringify(act)} threw ${e.stack}`); }
      const msg = `seed ${7000 + s} step ${i} ${JSON.stringify(act)}`;
      if (!res.ok) { refused++; assert.equal(JSON.stringify(g), before, msg + ": a refused action changed the game (" + res.error + ")"); }
      check(g, msg);
      // the saved copy takes the same action to the same place
      const res2 = E.apply(copy, JSON.parse(JSON.stringify(act)));
      assert.equal(res2.ok, res.ok, msg + ": saved copy disagrees");
      assert.equal(JSON.stringify(copy), JSON.stringify(g), msg + ": saved copy diverged");
      steps++;
    }
    games++;
  }
  assert.ok(steps > 4000 && refused > 1000, `enough steps (${steps}) and refusals (${refused})`);
});
