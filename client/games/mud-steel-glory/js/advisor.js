/* Mud, Steel & Glory: setup advisor. Answers "what should I change before I run this?":
   the best rig setup you can still reach with the actions left this turn (keeping one to run),
   the steps to get there in a legal order, and the odds with and without it.
   It only reads the rules (engine odds, transfer-case limits); it changes nothing by itself.
   MSGAdvisor.plan(game, playerId, stages) -> { now, best, steps[], better } (see below).
   UMD so the node tests can check it. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./data.js"), require("./engine.js"));
  else root.MSGAdvisor = factory(root.MSGData, root.MSGEngine);
})(typeof self !== "undefined" ? self : this, function (D, E) {
  "use strict";
  var TIRES = ["H", "M", "L"];
  var KEYS = ["tc", "tire", "front", "rear", "sway", "mode"];

  // Odds of one stage: a fresh roll, then rerolling everything while short (a floor on what
  // rerolls give you; picking dice to keep does a little better).
  // Chunk 122: the sampling uses a fixed seed, not the game's dice, so the same rig on the same
  // trail always shows the same odds (before, every roll anywhere moved them by several points).
  // The advisor is display only; the computer drivers call E.odds themselves.
  var SEED = 0x2f6b9c1d;
  var memo = {}, memoN = 0;
  function stageOdds(g, p, s, n) {
    var fx = g.t ? g.t.fx : {};
    var key = E.poolSpec(g, p, s.terrain).map(function (d) { return d.sides; }).join(".") + "|" + (p.sway ? 1 : 0) + (fx["coilovers"] ? 1 : 0) + (fx["zip-ties"] ? 1 : 0) + "|" + p.damage + "|" + s.target + "|" + n;
    if (memo[key] == null) {
      if (++memoN > 3000) { memo = {}; memoN = 0; }
      var fixed = Object.create(g); fixed.rng = SEED;
      memo[key] = E.odds(fixed, p.id, s.target, s.terrain, n);
    }
    return memo[key];
  }
  function rerolls(g, tc) { var r = D.TC[tc].rerolls; return g.t && g.t.fx["re-gear-kit"] ? Math.max(r, 2) : r; }
  function runOdds(g, p, setup, stages, n) {
    var save = {}; KEYS.forEach(function (k) { save[k] = p[k]; });
    var dmg = p.damage;
    KEYS.forEach(function (k) { if (k in setup) p[k] = setup[k]; });
    if (setup.repair) p.damage = Math.max(0, dmg - D.REPAIR); // chunk 196: a repair takes D.REPAIR off every roll's damage
    var rr = rerolls(g, p.tc), first = 1, withRr = 1;
    stages.forEach(function (s) { var o = stageOdds(g, p, s, n); first *= o; withRr *= 1 - Math.pow(1 - o, 1 + rr); });
    Object.assign(p, save); p.damage = dmg;
    return { first: first, odds: withRr };
  }

  // The changes from the rig as it is to `want`, in an order the rules allow:
  // a shift that frees actions (down to 2H, or 4L -> 4H) goes first; a shift that costs actions
  // goes after the tires and terrain mode; lockers and sway need 4H/4L, so they come last.
  function stepsTo(p, want) {
    var steps = [], tcUp = want.tc !== p.tc && D.TC[want.tc].actions > D.TC[p.tc].actions;
    if (tcUp) steps.push({ type: "shift", to: want.tc });
    if (want.repair && p.damage > 0) steps.push({ type: "repair", fix: Math.min(D.REPAIR, p.damage) }); // chunk 196: 1 action, any gear
    if (want.tire !== p.tire) steps.push({ type: "tire", to: want.tire });
    if (want.mode !== p.mode) steps.push({ type: "mode", to: want.mode });
    if (want.tc !== p.tc && !tcUp) steps.push({ type: "shift", to: want.tc });
    var lockersKept = want.tc !== "2H" && p.tc !== "2H"; // a shift into 2H drops them, a shift between 4H/4L keeps them
    ["front", "rear"].forEach(function (w) { if (want[w] && !(lockersKept && p[w])) steps.push({ type: "locker", which: w }); });
    if (want.sway && !(lockersKept && p.sway)) steps.push({ type: "sway" });
    return steps;
  }
  // Can these steps be done this turn and still leave `reserve` actions (the turn ends at 0)?
  function fits(g, p, steps, reserve) {
    if (!g.t) return false;
    var used = g.t.used, tc = p.tc, bonus = g.t.bonus || 0, sw = { tc: p.tc, front: p.front, rear: p.rear, sway: p.sway };
    for (var i = 0; i < steps.length; i++) {
      var cost = 1, s = steps[i];
      if (s.type === "shift") { cost = E.shiftCost(sw, s.to); sw.tc = s.to; if (s.to === "2H") sw.front = sw.rear = sw.sway = false; }
      else if (s.type === "locker") sw[s.which] = !sw[s.which]; else if (s.type === "sway") sw.sway = !sw.sway;
      if (D.TC[tc].actions + bonus - used < cost) return false;
      used += cost; if (s.type === "shift") tc = s.to;
    }
    return D.TC[tc].actions + bonus - used >= reserve;
  }

  function candidates(p, stages) {
    var modes = [p.mode, "auto"];
    stages.forEach(function (s) { D.MODES.forEach(function (m) { if (m.matches.indexOf(s.terrain) >= 0 && modes.indexOf(m.id) < 0) modes.push(m.id); }); });
    var tires = TIRES.slice(Math.max(0, TIRES.indexOf(p.tire))); // airing up never adds dice
    var out = [], fixes = p.damage > 0 ? [false, true] : [false]; // chunk 196: Repair is a setup step too
    ["2H", "4H", "4L"].forEach(function (tc) {
      var opts = function (k) { return tc === "2H" ? [false] : p.tc !== "2H" && p[k] ? [true] : [false, true]; };
      tires.forEach(function (tire) { modes.forEach(function (mode) {
        opts("front").forEach(function (front) { opts("rear").forEach(function (rear) { opts("sway").forEach(function (sway) {
          fixes.forEach(function (repair) { out.push({ tc: tc, tire: tire, mode: mode, front: front, rear: rear, sway: sway, repair: repair }); });
        }); }); });
      }); });
    });
    return out;
  }

  // now:   odds with the rig as it is ({ odds, first }; odds count rerolls)
  // best:  the best setup that fits this turn (same shape plus `setup`), or `now` if nothing beats it
  // steps: engine actions from here to `best` (empty when the rig is already the best it can be)
  // better: true when best is a real improvement (at least 2 points)
  function plan(g, pid, stages, opts) {
    opts = opts || {};
    var p = g.players[pid], reserve = opts.reserve == null ? 1 : opts.reserve;
    var cur = {}; KEYS.forEach(function (k) { cur[k] = p[k]; });
    var nowO = runOdds(g, p, cur, stages, opts.n || 600);
    var best = null, bestSteps = [], bv = -1, scanN = opts.scanN || 160;
    candidates(p, stages).forEach(function (c) {
      var steps = stepsTo(p, c);
      if (steps.length && !fits(g, p, steps, reserve)) return;
      var v = runOdds(g, p, c, stages, scanN).odds;
      if (v > bv + 1e-9 || (Math.abs(v - bv) < 1e-9 && steps.length < bestSteps.length)) { bv = v; best = c; bestSteps = steps; }
    });
    var bestO = bestSteps.length ? runOdds(g, p, best, stages, opts.n || 600) : nowO;
    var better = bestSteps.length > 0 && bestO.odds - nowO.odds >= 0.02;
    return {
      now: nowO,
      best: better ? { odds: bestO.odds, first: bestO.first, setup: best } : { odds: nowO.odds, first: nowO.first, setup: cur },
      steps: better ? bestSteps : [],
      better: better,
      left: E.left(g)
    };
  }

  function stepText(s) {
    if (s.type === "shift") return "shift to " + s.to;
    if (s.type === "tire") return "air down to " + (s.to === "L" ? "low" : "medium");
    if (s.type === "mode") return (D.MODES.filter(function (m) { return m.id === s.to; })[0] || { name: s.to }).name + " mode";
    if (s.type === "locker") return "lock the " + s.which;
    if (s.type === "sway") return "disconnect the sway bar";
    if (s.type === "repair") return "repair (\u2212" + (s.fix || D.REPAIR) + " damage)";
    return s.type;
  }
  function pct(x) { return x <= 0 ? "no chance" : x < 0.01 ? "under 1%" : x > 0.99 && x < 1 ? "over 99%" : "about " + Math.round(x * 100) + "%"; }

  return { plan: plan, stepsTo: stepsTo, fits: fits, stepText: stepText, pct: pct, runOdds: runOdds };
});
