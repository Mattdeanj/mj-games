// The trail list game (mode "expedition"): each driver is dealt 4 trails, one per difficulty band,
// that nobody else can claim, and needs 4 more of their own pick, one per band. First to 8 wins.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("../js/engine.js"), AI = require("../js/ai.js"), D = E.data;

function game(n, seed) {
  return E.create({ seed: seed || 7, mode: "expedition", players: Array.from({ length: n }, (_, i) => ({ name: "D" + (i + 1), cpu: true, level: "boss" })) });
}
function give(g, p, ids) { ids.forEach((id) => { g.claimed[id] = p.id; p.badges.push(id); }); }
function freeIn(g, band, n) { return D.trails.filter((t) => E.bandOf(t.difficulty) === band && g.tickets[t.id] == null && g.claimed[t.id] == null).slice(0, n).map((t) => t.id); }

test("the bands cover every trail and the quick game is untouched", () => {
  D.trails.forEach((t) => assert.ok(E.bandOf(t.difficulty) >= 0, t.name + " has a band"));
  const q = E.create({ seed: 1, players: [{ name: "A" }, { name: "B" }] });
  assert.equal(q.mode, "points");
  assert.equal(q.tickets, undefined);
  assert.deepEqual(E.startStates(q), D.START_STATES);
});

test("each driver is dealt one trail per band, no trail twice", () => {
  [2, 3, 4].forEach((n) => {
    for (let seed = 1; seed <= 25; seed++) {
      const g = game(n, seed), seen = {};
      g.players.forEach((p) => {
        assert.equal(p.tickets.length, E.BANDS.length);
        assert.deepEqual(p.tickets.map((id) => E.bandOf(E.trailById(id).difficulty)).sort(), [0, 1, 2, 3]);
        p.tickets.forEach((id) => { assert.ok(!seen[id], "dealt once"); seen[id] = 1; assert.equal(E.reservedFor(g, id), p.id); });
      });
    }
  });
});

test("any state can be a start, and a dealt trail is closed to other drivers", () => {
  const g = game(2);
  assert.equal(E.startStates(g).length, Object.keys(D.states).length);
  const [a, b] = g.players, t = E.trailById(b.tickets[0]);
  assert.equal(E.apply(g, { type: "chooseStart", state: "CA" }).error, undefined);
  while (g.phase === "setup") E.apply(g, { type: "chooseStart", state: t.state });
  const p = E.current(g); p.at = t.state; p.mustClear = false; p.doneHere = null;
  const other = p.id === a.id ? b : a, theirs = E.trailById(other.tickets[0]);
  p.at = theirs.state;
  const r = E.apply(g, { type: "attemptTrail", trail: theirs.id });
  assert.match(r.error, /list/);
});

test("the list fills: dealt trails, own picks and the leeway", () => {
  const g = game(2), p = g.players[0];
  assert.equal(E.BANDS.length, 4);
  assert.equal(E.SLOTS, 8);
  assert.equal(E.progress(g, p).filled, 0);
  assert.equal(E.progress(g, p).need, 8);
  give(g, p, p.tickets);
  assert.equal(E.progress(g, p).filled, 4);
  // one pick in its own band (5-6)
  give(g, p, freeIn(g, 1, 1));
  assert.equal(E.progress(g, p).filled, 5);
  // a second trail of that band is spare: it fills the easier pick below (2-4)
  give(g, p, freeIn(g, 1, 1));
  let pr = E.progress(g, p);
  assert.equal(pr.filled, 6);
  assert.ok(pr.slots.some((s) => s.kind === "choice" && s.band === 0 && s.done));
  // it takes two more spares of that band to fill the 7-8 pick
  give(g, p, freeIn(g, 1, 1));
  assert.equal(E.progress(g, p).filled, 6, "one spare is half of a harder pick");
  give(g, p, freeIn(g, 1, 1));
  pr = E.progress(g, p);
  assert.equal(pr.filled, 7);
  assert.equal(pr.slots.filter((s) => s.kind === "choice" && s.band === 2)[0].by.length, 2);
  assert.equal(pr.done, false);
  // the 9-10 pick finishes the list
  give(g, p, freeIn(g, 3, 1));
  assert.equal(E.progress(g, p).done, true);
});

test("easy trails never fill a pick two bands up", () => {
  const g = game(2), p = g.players[0];
  give(g, p, freeIn(g, 0, 5));
  const pr = E.progress(g, p);
  // own band, and two spares for the 5-6 pick; nothing reaches the 7-8 band or higher
  assert.equal(pr.filled, 2);
  assert.ok(!pr.slots.some((s) => s.kind === "choice" && s.band >= 2 && s.done));
});

test("computer drivers finish a trail list game", () => {
  [2, 3].forEach((n) => {
    const g = game(n, 40 + n);
    while (g.phase === "setup") E.apply(g, AI.next(g, "boss"));
    let turns = 0;
    while (g.phase === "play" && turns++ < n * 120) AI.playTurn(g, "boss", 80);
    assert.equal(g.phase, "over", n + " drivers finished (round " + g.round + ")");
    const w = g.players[g.winner];
    assert.ok(E.progress(g, w).filled >= Math.max.apply(null, g.players.map((p) => E.progress(g, p).filled)));
    g.players.forEach((p) => p.badges.forEach((id) => { const o = E.reservedFor(g, id); assert.ok(o == null || o === p.id, "nobody claimed another driver's dealt trail"); }));
  });
});

test("the deal is random, and every list crosses the country in four different states", () => {
  [2, 3, 4].forEach((n) => {
    const count = {}, lists = new Set(), N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const g = game(n, seed * 7919);
      g.players.forEach((p) => {
        const st = p.tickets.map((id) => E.trailById(id).state);
        let far = 0;
        st.forEach((a) => st.forEach((b) => { far = Math.max(far, E.hops(a, b)); }));
        assert.ok(far >= 6, "two dealt trails at least 6 states apart");
        assert.equal(new Set(st).size, st.length, "four different states");
      });
      lists.add(g.players[0].tickets.join());
      g.players[0].tickets.forEach((id) => { count[id] = (count[id] || 0) + 1; });
    }
    assert.ok(lists.size > N * 0.8, "the first driver's list rarely repeats (" + lists.size + " of " + N + ")");
    assert.equal(Object.keys(count).length, D.trails.length, "every trail gets dealt");
    // The hardest band has the fewest trails, so its trails come up most: about N / that band's size.
    const top = D.trails.filter((t) => E.bandOf(t.difficulty) === E.BANDS.length - 1).length;
    Object.keys(count).forEach((id) => assert.ok(count[id] < (N / top) * 1.5, id + " is not dealt far more often than chance"));
  });
});

// Fix list 2026-12-20: when no trail left can add to anyone's list, the log named the winner "with the fullest
// list" even when lists were tied and points (or the turn order) decided it.
test("the no-trail-left finish says which tie-break decided it", () => {
  const finish = (otherScore, otherBadge) => {
    const g = game(2, 11);
    while (g.phase === "setup") E.apply(g, AI.next(g, "boss"));
    const p = g.players[g.turn], o = g.players[1 - g.turn];
    const t = D.trails.find((x) => g.tickets[x.id] == null);
    D.trails.forEach((x) => { if (x.id !== t.id) g.claimed[x.id] = -1; });
    if (otherBadge) { const b = D.trails.find((x) => x.id !== t.id && g.tickets[x.id] == null && E.bandOf(x.difficulty) === E.bandOf(t.difficulty)); g.claimed[b.id] = o.id; o.badges.push(b.id); }
    o.score = otherScore; p.score = 0;
    p.at = t.state; p.mustClear = false; p.doneHere = null;
    assert.equal(E.apply(g, { type: "attemptTrail", trail: t.id }).error, undefined);
    p.damage = 0;
    g.attempt.stage = t.stages.length - 1;
    g.attempt.target = 1; // rig the last stage: any roll clears it, by a wide margin (no close-call damage)
    g.attempt.dice.forEach((d) => { d.value = d.sides; });
    E.apply(g, { type: "commit" });
    assert.equal(g.phase, "over");
    return { line: g.log.map((l) => l.text || l.msg || String(l)).find((x) => /No trail left/.test(x)) || JSON.stringify(g.log.slice(-2)), winner: g.players[g.winner], p, o };
  };
  let r = finish(0, false);
  assert.equal(r.winner, r.p); assert.match(r.line, /wins with the fullest list\.$/);
  r = finish(0, true);
  assert.equal(r.winner, r.p); assert.match(r.line, /tied for the fullest list, with the most points/);
  r = finish(500, true);
  assert.equal(r.winner, r.o); assert.match(r.line, new RegExp(r.o.name + " wins: tied for the fullest list, with the most points \\(500\\)"));
});
