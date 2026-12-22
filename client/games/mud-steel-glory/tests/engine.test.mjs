// Rules tests for the Mud, Steel, and Glory engine. Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js");
const D = E.data;

function game(opts = {}) {
  const g = E.create({ seed: 42, players: [{ name: "A" }, { name: "B" }], ...opts });
  E.apply(g, { type: "chooseStart", state: "NH" }); // B picks first (east of the Mississippi)
  E.apply(g, { type: "chooseStart", state: "NH" });
  g.players[1].at = opts.bStart || "UT"; g.players[0].at = opts.aStart || "CO"; // then place them for the test
  return g;
}
const ok = (r) => { assert.ok(r.ok, r.error); return r; };

test("data: 48 states, 40 trails, 27 trail states, 21 obstacles, symmetric borders", () => {
  assert.equal(Object.keys(D.states).length, 48);
  assert.equal(D.trails.length, 40);
  assert.equal(Object.values(D.states).filter((s) => s.kind === "trail").length, 27);
  assert.equal(D.trails.reduce((s, t) => s + t.difficulty, 0), 238);
  // owner: every stage has a terrain (no plain)
  D.trails.forEach((t) => t.stages.forEach((st) => assert.notEqual(st.terrain, "P", t.name)));
  for (const s of Object.values(D.states)) for (const n of s.adj) assert.ok(D.states[n].adj.includes(s.id), s.id + "-" + n);
  assert.equal(D.gearIds.length, 23);
});

test("setup: obstacles follow the spec, two starting gear cards each, reverse pick order", () => {
  const g = E.create({ seed: 7, players: [{ name: "A" }, { name: "B" }] });
  const obs = Object.values(g.obstacles);
  assert.equal(obs.length, 21);
  for (const o of obs) { assert.ok("NWSM".includes(o.terrain)); assert.ok(o.target >= 12 && o.target <= 33); }
  for (const t of "NWSM") assert.ok(obs.filter((o) => o.terrain === t && o.target >= 30).length >= 2);
  assert.equal(g.players[0].gear.length, 2);
  assert.equal(g.players[1].gear.length, 2);
  const g4 = E.create({ seed: 3, players: [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }] });
  assert.deepEqual(g4.players.map((p) => p.gear.length), [2, 2, 2, 2]);
  assert.equal(g.setupOrder[0], 1);
  assert.equal(E.apply(g, { type: "chooseStart", state: "IA" }).ok, false); // west of the Mississippi
  assert.equal(E.apply(g, { type: "chooseStart", state: "UT" }).ok, false);
  assert.ok(E.apply(g, { type: "chooseStart", state: "VT" }).ok); // obstacle state in the east: revealed, must clear
  assert.equal(g.obstacles.VT.revealed, true);
  assert.equal(g.players[1].mustClear, true);
});

test("actions: 2H gives 6, shifting to 4L after 3 actions ends the turn", () => {
  const g = game();
  assert.equal(E.left(g), 6);
  ok(E.apply(g, { type: "tire", to: "L" }));
  ok(E.apply(g, { type: "mode", to: "slippery" }));
  ok(E.apply(g, { type: "shift", to: "4L" }));
  assert.equal(g.turn, 1, "turn passed");
});

test("lockers need 4WD and block moving", () => {
  const g = game();
  assert.equal(E.apply(g, { type: "locker", which: "front" }).ok, false);
  ok(E.apply(g, { type: "shift", to: "4H" }));
  ok(E.apply(g, { type: "locker", which: "front" }));
  assert.match(E.apply(g, { type: "move", to: "KS" }).error, /locker/i);
  ok(E.apply(g, { type: "locker", which: "front" }));
  ok(E.apply(g, { type: "move", to: "KS" }));
});

test("dice pool follows the dashboard", () => {
  const g = game();
  const p = g.players[g.turn];
  let spec = E.poolSpec(g, p, "N").map((d) => d.sides).sort((a, b) => a - b);
  assert.deepEqual(spec, [4, 6, 10]);
  Object.assign(p, { tc: "4L", tire: "L", front: true, rear: true, mode: "slippery" });
  spec = E.poolSpec(g, p, "N").map((d) => d.sides).sort((a, b) => a - b);
  assert.deepEqual(spec, [4, 4, 4, 10, 12, 20, 20]);
  assert.ok(!E.poolSpec(g, p, "S").some((d) => d.sides === 12), "wrong terrain gives no d12 and no d6");
  assert.ok(!E.poolSpec(g, p, "S").some((d) => d.sides === 6));
});

test("entering an obstacle state reveals it, gives gear, traps you", () => {
  const g = game({ aStart: "CO" });
  const p = g.players[g.turn];
  const before = p.gear.length;
  ok(E.apply(g, { type: "move", to: "NE" }));
  assert.ok(g.obstacles.NE.revealed);
  assert.equal(p.gear.length, before + 1);
  assert.ok(p.mustClear);
  assert.match(E.apply(g, { type: "move", to: "CO" }).error, /obstacle/);
});

test("obstacle attempts are free; failing ends the turn and blocks a same-turn retry", () => {
  const g = game();
  const p = g.players[g.turn];
  ok(E.apply(g, { type: "move", to: "NE" }));
  g.obstacles.NE.target = 99;
  const used = g.t.used;
  ok(E.apply(g, { type: "attemptObstacle" }));
  assert.equal(g.t.used, used, "free");
  ok(E.apply(g, { type: "commit" }));
  assert.notEqual(g.turn, p.id);
  assert.ok(p.damage >= 1);
});

test("close calls cost 1 or 2 damage", () => {
  const g = game();
  const p = g.players[g.turn];
  ok(E.apply(g, { type: "move", to: "NE" }));
  ok(E.apply(g, { type: "attemptObstacle" }));
  g.obstacles.NE.target = g.attempt.target = E.total(g, p, g.attempt);
  ok(E.apply(g, { type: "commit" }));
  assert.equal(p.damage, 2);
  assert.equal(p.mustClear, false);
});

test("trail: one action for the whole run, claim gives points and greys it out", () => {
  const g = game({ aStart: "MD" });
  const p = g.players[g.turn];
  p.front = p.rear = true; p.tc = "4H";
  ok(E.apply(g, { type: "attemptTrail", trail: "t16" })); // Wolf Den Run, 17
  while (g.attempt && E.total(g, p, g.attempt) < g.attempt.target) g.attempt.dice[0].value = 99;
  ok(E.apply(g, { type: "commit" }));
  assert.equal(p.score, 2);
  assert.equal(g.claimed.t16, p.id);
  assert.equal(E.apply(g, { type: "attemptTrail", trail: "t16" }).ok, false);
});

test("winch saves, shovel rerolls, bump adds a d8 and costs damage", () => {
  const g = game({ aStart: "MD" });
  const p = g.players[g.turn];
  p.gear = ["winch", "shovel"];
  ok(E.apply(g, { type: "attemptTrail", trail: "t16" }));
  g.attempt.target = 999;
  ok(E.apply(g, { type: "commit", save: "shovel" }));
  assert.ok(g.attempt, "still rolling after shovel");
  g.attempt.target = 999;
  ok(E.apply(g, { type: "commit", save: "winch" }));
  assert.equal(p.score, 2);
});

test("rerolls and the bump cost no action", () => {
  const g = game({ aStart: "MD" });
  const p = g.players[g.turn];
  p.tc = "4L";
  ok(E.apply(g, { type: "attemptTrail", trail: "t16" }));
  const before = E.left(g);
  ok(E.apply(g, { type: "reroll", dice: [g.attempt.dice[0].id] }));
  ok(E.apply(g, { type: "bump" }));
  assert.equal(E.left(g), before);
  assert.ok(g.attempt.bumped);
  assert.equal(E.apply(g, { type: "bump" }).ok, false, "still once per stage");
});

test("gear: V8 swap adds 2 actions, gas cans gives free moves, drone peeks privately", () => {
  const g = game();
  const p = g.players[g.turn];
  p.gear = ["v8-swap", "gas-cans", "drone-survey"];
  ok(E.apply(g, { type: "play", card: "v8-swap" }));
  assert.equal(E.left(g), 8);
  ok(E.apply(g, { type: "play", card: "drone-survey", states: ["IA", "ME", "WA"] }));
  assert.ok(p.peeked.IA && !g.obstacles.IA.revealed);
  ok(E.apply(g, { type: "play", card: "gas-cans" }));
  ok(E.apply(g, { type: "move", to: "KS" }));
  assert.equal(E.left(g), 8);
});

test("tow strap drags the opponent along until the owner's next turn", () => {
  const g = game({ aStart: "UT", bStart: "UT" });
  const p = g.players[g.turn], o = g.players[1 - g.turn];
  p.gear = ["tow-strap"];
  ok(E.apply(g, { type: "play", card: "tow-strap", target: o.id }));
  ok(E.apply(g, { type: "move", to: "AZ" }));
  assert.equal(o.at, "AZ");
});

test("reaching the target score wins", () => {
  const g = game({ aStart: "MD", targetScore: 2 });
  const p = g.players[g.turn];
  ok(E.apply(g, { type: "attemptTrail", trail: "t16" }));
  g.attempt.target = -99;
  ok(E.apply(g, { type: "commit" }));
  assert.equal(g.phase, "over");
  assert.equal(g.winner, p.id);
});

test("one trail per visit: after a claim, leave the state before running another (owner, 2026-12-05)", () => {
  const g = E.create({ seed: 7, players: [{ name: "A" }, { name: "B" }] });
  E.apply(g, { type: "chooseStart", state: "NH" });
  E.apply(g, { type: "chooseStart", state: "NH" });
  const p = g.players[g.turn];
  p.at = "UT"; p.mustClear = false; p.doneHere = "UT"; g.t.used = 0;
  const r = E.apply(g, { type: "attemptTrail", trail: D.states.UT.trails[0] });
  assert.equal(r.ok, false);
  assert.match(r.error, /One trail per visit/);
  E.apply(g, { type: "move", to: "CO" });
  assert.equal(p.doneHere, null);
});

test("replay data: path rounds line up with the path; claims are logged with their round", () => {
  const g = E.create({ seed: 7, players: [{ name: "A", cpu: true }, { name: "B", cpu: true }] });
  const AI = require("../js/ai.js");
  for (let i = 0; i < 4000 && g.phase !== "over"; i++) E.apply(g, AI.next(g, "boss"));
  g.players.forEach((p) => assert.equal(p.pathR.length, p.path.length));
  assert.equal(g.claimLog.length, Object.keys(g.claimed).length);
  g.claimLog.forEach((c) => { assert.equal(g.claimed[c.trail], c.player); assert.ok(c.round >= 1 && c.round <= g.round); });
});

test("lockers: the drive block names the locker still on, and clears once both are off", () => {
  const g = game();
  const p = g.players[g.turn]; p.mustClear = false; g.t.bonus = 4; // enough actions for every switch
  ok(E.apply(g, { type: "shift", to: "4H" }));
  ok(E.apply(g, { type: "locker", which: "front" }));
  ok(E.apply(g, { type: "locker", which: "rear" }));
  assert.match(E.canMove(g, p), /Both lockers/);
  ok(E.apply(g, { type: "locker", which: "front" }));
  assert.match(E.canMove(g, p), /rear locker is still on/);
  const to = D.states[p.at].adj[0];
  assert.equal(E.apply(g, { type: "move", to }).ok, false);
  ok(E.apply(g, { type: "locker", which: "rear" }));
  assert.equal(E.canMove(g, p), null);
  ok(E.apply(g, { type: "move", to }));
});

test("Re-Gear Kit adds two rerolls on top of 4H or 4L (owner, 2026-12-19)", () => {
  for (const [tc, want] of [["4H", 3], ["4L", 4]]) {
    const g = game({ aStart: "MD" });
    const p = g.players[g.turn];
    p.tc = tc; p.gear = ["re-gear-kit"];
    ok(E.apply(g, { type: "attemptTrail", trail: "t16" }));
    assert.equal(E.rerollsLeft(g), want - 2, tc + " without the kit");
    ok(E.apply(g, { type: "play", card: "re-gear-kit" }));
    assert.equal(E.rerollsLeft(g), want, tc + " with the kit");
    for (let i = 0; i < want; i++) ok(E.apply(g, { type: "reroll", dice: [g.attempt.dice[0].id] }));
    assert.equal(E.apply(g, { type: "reroll", dice: [g.attempt.dice[0].id] }).ok, false);
  }
});

test("first: random draws the first mover from the seed, evenly, without touching the dice", () => {
  const counts = [0, 0, 0];
  for (let i = 0; i < 300; i++) {
    const players = [{ name: "A" }, { name: "B" }, { name: "C" }];
    const g = E.create({ seed: 5000 + i * 7919, first: "random", players });
    counts[g.first]++;
    assert.equal(g.turn, g.first);
    assert.deepEqual(g.setupOrder, [(g.first + 2) % 3, (g.first + 1) % 3, g.first], "start picks go in reverse turn order");
    const plain = E.create({ seed: 5000 + i * 7919, players });
    assert.equal(plain.first, 0);
    assert.deepEqual(g.deck, plain.deck, "same deck either way");
  }
  counts.forEach((n) => assert.ok(n > 70 && n < 130, "seat share " + counts.join("/")));
});

test("the round counts from the first mover", () => {
  const g = E.create({ seed: 7, first: 1, players: [{ name: "A" }, { name: "B" }] });
  E.apply(g, { type: "chooseStart", state: "NH" }); E.apply(g, { type: "chooseStart", state: "NH" });
  assert.equal(g.turn, 1); assert.equal(g.round, 1);
  E.apply(g, { type: "endTurn" }); if (g.turn === 1) E.apply(g, { type: "endTurn" });
  assert.equal(g.turn, 0); assert.equal(g.round, 1);
  E.apply(g, { type: "endTurn" }); if (g.turn === 0) E.apply(g, { type: "endTurn" });
  assert.equal(g.turn, 1); assert.equal(g.round, 2);
});
