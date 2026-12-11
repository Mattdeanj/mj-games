// The tray's reroll line (js/tray.js reachText, chunks 129 and 133): display only, but its numbers
// must be right. Run: node --test client/games/mud-steel-glory/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
globalThis.self = globalThis;
globalThis.MSGEngine = require("../js/engine.js");
require("../js/tray.js");
const T = globalThis.MSGTray;

const p = { sway: false };
const attempt = (target, vals) => ({ target, bumped: false, dice: vals.map(([sides, value], id) => ({ id, sides, value, src: "pool" })) });
const sum = (a) => a.dice.reduce((s, d) => s + d.value, 0);
const pctOf = (text, re) => Number((text.match(re) || [])[1]);

// brute force: best one-reroll pick, then the best pick on what's left (the line's own plan)
function bestOnce(target, vals) {
  const n = vals.length; let best = 0;
  if (vals.reduce((s, v) => s + v[1], 0) >= target) return 1;
  for (let m = 1; m < 1 << n; m++) {
    let keep = 0, dist = [1];
    vals.forEach(([sides, v], i) => {
      if (!(m & (1 << i))) { keep += v; return; }
      const nx = []; dist.forEach((q, s) => { for (let f = 1; f <= sides; f++) nx[s + f] = (nx[s + f] || 0) + q / sides; }); dist = nx;
    });
    let pr = 0; dist.forEach((q, s) => { if (s + keep >= target) pr += q || 0; });
    best = Math.max(best, pr);
  }
  return best;
}

test("reroll line: one reroll only says the one-reroll chance", () => {
  const a = attempt(18, [[10, 2], [6, 1], [4, 1]]);
  const r = T.reach(p, a, sum(a), {}, 1);
  assert.ok(r.can); assert.match(r.text, /in one reroll\.$/); assert.doesNotMatch(r.text, /both/);
});

test("reroll line: with 2 rerolls left it adds the chance with both, and it's right", () => {
  const vals = [[10, 2], [6, 1], [4, 1]], a = attempt(15, vals);
  const r = T.reach(p, a, sum(a), {}, 2);
  assert.match(r.text, /in one reroll, about \d+% with both\.$/, r.text);
  assert.match(r.brief, /\(\d+% with 2\)$/, r.brief);
  const one = pctOf(r.text, /: (\d+)% in one/), two = pctOf(r.text, /about (\d+)% with both/);
  assert.ok(two > one, r.text);
  assert.equal(one, Math.round(bestOnce(15, vals) * 100));
  // the best one-reroll pick, then the best pick on each outcome of it
  let first = null;
  for (let m = 1; m < 8; m++) {
    const keep = vals.filter((v, i) => !(m & (1 << i))).reduce((s, v) => s + v[1], 0);
    const set = vals.filter((v, i) => m & (1 << i));
    let hit = 0, tot = 0;
    (function walk(i, acc) { if (i === set.length) { tot++; if (acc + keep >= 15) hit++; return; } for (let f = 1; f <= set[i][0]; f++) walk(i + 1, acc + f); })(0, 0);
    const q = hit / tot;
    if (!first || q > first.q + 1e-9 || (Math.abs(q - first.q) <= 1e-9 && set.length < first.set.length)) first = { m, q, set };
  }
  let exp = 0, n = 0;
  (function walk(i, cur) {
    if (i === vals.length) { exp += bestOnce(15, cur); n++; return; }
    if (first.m & (1 << i)) for (let f = 1; f <= vals[i][0]; f++) walk(i + 1, cur.concat([[vals[i][0], f]]));
    else walk(i + 1, cur.concat([vals[i]]));
  })(0, []);
  assert.equal(two, Math.round(exp / n * 100));
  // same answer on a redraw
  assert.equal(T.reach(p, a, sum(a), {}, 2).text, r.text);
});

test("reroll line: a hopeless roll says so whatever the rerolls", () => {
  const a = attempt(40, [[10, 2], [6, 1], [4, 1]]);
  const r = T.reach(p, a, sum(a), {}, 2);
  assert.equal(r.can, false); assert.doesNotMatch(r.text, /both/);
});

test("reroll line: big pools are sampled with a fixed seed and stay put", () => {
  const a = attempt(70, [[20, 3], [12, 2], [10, 1], [8, 2], [6, 1], [4, 1]]);
  const r1 = T.reach(p, a, sum(a), {}, 2).text, r2 = T.reach(p, a, sum(a), {}, 2).text;
  assert.equal(r1, r2);
});
