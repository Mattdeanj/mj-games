/* Mud, Steel & Glory: computer drivers. Two levels:
   - "weekend" (Weekend Wheeler): sensible but casual: loose targets, plays few cards.
   - "boss" (Trail Boss): plans routes, sets up the rig under the action limit, rerolls smart,
     uses gear and bumps when it pays.
   MSGAI.next(game, level) -> one action for the current player (call until the turn ends).
   UMD so the balance simulator can run it in Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./data.js"), require("./engine.js"));
  else root.MSGAI = factory(root.MSGData, root.MSGEngine);
})(typeof self !== "undefined" ? self : this, function (D, E) {
  "use strict";
  var MODES = ["auto", "slippery", "mud", "sand", "rock"];
  // The setup advisor (js/advisor.js) loads after this file in the page, so look it up when needed.
  var advisorMod = null;
  function advisor() {
    if (advisorMod) return advisorMod;
    if (typeof module === "object" && module.exports) advisorMod = require("./advisor.js");
    else if (typeof self !== "undefined" && self.MSGAdvisor) advisorMod = self.MSGAdvisor;
    return advisorMod;
  }
  var TUNE = (typeof process !== "undefined" && process.env && process.env.MSG_AI_TUNE) ? JSON.parse(process.env.MSG_AI_TUNE) : {};
  function tune(k, d) { return TUNE[k] != null ? TUNE[k] : d; }

  function pick(g, list) { return list[Math.floor(Math.abs(Math.sin(g.rng + g.round * 7 + list.length)) * list.length) % list.length]; }

  // Odds for a target with a hypothetical rig setup (temporarily applied).
  function oddsWith(g, p, setup, target, terrain, n) {
    var save = { tc: p.tc, tire: p.tire, front: p.front, rear: p.rear, sway: p.sway, mode: p.mode };
    Object.assign(p, setup);
    var o = E.odds(g, p.id, target, terrain, n || 300);
    Object.assign(p, save);
    var rr = D.TC[setup.tc || p.tc].rerolls;
    return 1 - Math.pow(1 - o, 1 + rr * 0.7); // rerolls help a lot
  }
  function fullSetup(mode) { return { tc: "4L", tire: "L", front: true, rear: true, sway: true, mode: mode }; }
  function bestMode(g, p, stages) {
    var best = "auto", bv = -1;
    MODES.forEach(function (m) {
      var v = stages.reduce(function (a, s) { return a * oddsWith(g, p, fullSetup(m), s.target, s.terrain, 160); }, 1);
      if (v > bv) { bv = v; best = m; }
    });
    return { mode: best, odds: bv };
  }
  function modeFor(terrain) { return { N: "slippery", W: "slippery", M: "mud", S: "sand", R: "rock" }[terrain] || "auto"; }

  // BFS distance (in moves, obstacle states count extra since they can trap you)
  function distances(g, from) {
    var dist = {}, q = [[from, 0]]; dist[from] = 0;
    var cost = function (k) { return D.states[k].kind === "obstacle" ? 2.5 : 1; };
    // Dijkstra-lite
    while (q.length) {
      q.sort(function (a, b) { return a[1] - b[1]; });
      var cur = q.shift();
      D.states[cur[0]].adj.forEach(function (n) {
        var d = cur[1] + cost(n);
        if (dist[n] == null || d < dist[n]) { dist[n] = d; q.push([n, d]); }
      });
    }
    return dist;
  }
  function nextStep(g, from, to) {
    var dist = distances(g, to); // distances measured from the goal
    var best = null, bd = 1e9;
    D.states[from].adj.forEach(function (n) { var d = (dist[n] || 0) + (D.states[n].kind === "obstacle" ? 2.5 : 1); if (dist[n] != null && d < bd) { bd = d; best = n; } });
    return best;
  }

  function chooseTarget(g, p, level) {
    var dist = distances(g, p.at), cands = [];
    D.trails.forEach(function (t) {
      if (g.claimed[t.id] != null) return;
      var bm = bestMode(g, p, t.stages);
      var d = dist[t.state] || 0;
      if (t.state === p.at && p.doneHere === p.at) d = 2; // must leave and come back
      var v = t.difficulty * Math.max(0.02, bm.odds) / (1 + d * (level === "boss" ? tune("distW", 1.0) : 0.45));
      // a win right now matters most
      if (p.score + t.difficulty >= g.targetScore) v *= 1.6;
      cands.push({ t: t, v: v, mode: bm.mode, odds: bm.odds });
    });
    cands.sort(function (a, b) { return b.v - a.v; });
    if (!cands.length) return null;
    if (level === "weekend") return pick(g, cands.slice(0, 3));
    return cands[0];
  }

  // ---------- during a roll ----------
  function rollStep(g, p, level) {
    var a = g.attempt, tot = E.total(g, p, a), gap = a.target - tot, left = E.left(g);
    if (gap <= 0) return { type: "commit" };
    // reroll the weak dice
    if (E.rerollsLeft(g) > 0) {
      var weak = a.dice.filter(function (d) { return d.src !== "bump" && d.value < (d.sides + 1) / 2 + (level === "boss" ? 0.5 : 0); }).map(function (d) { return d.id; });
      if (weak.length) return { type: "reroll", dice: weak };
    }
    // live setup changes that add dice
    if (left > 0) {
      if (p.tc !== "2H" && !p.front) return { type: "locker", which: "front" };
      if (p.tc !== "2H" && !p.rear && left > 1) return { type: "locker", which: "rear" };
      var want = modeFor(a.terrain);
      if (want !== "auto" && p.mode !== want && left > 1) return { type: "mode", to: want };
      if (p.tire !== "L" && left > 1 && gap > 2) return { type: "tire", to: "L" };
    }
    // gear that helps this roll
    var gear = p.gear.slice(), fx = g.t.fx;
    var useful = ["air-lockers", "traction-boards", "coilovers", "portal-axels"];
    Object.keys(D.gear).forEach(function (id) { if (D.gear[id].terrain === a.terrain) useful.unshift(id); });
    if (p.damage >= 3) useful.push("zip-ties");
    if (E.rerollsLeft(g) === 0) useful.push("re-gear-kit");
    if (gap <= 8) useful.push("beadlock-wheels");
    var stake = a.kind === "trail" ? E.trailById(a.trailId).difficulty : (a.target >= 30 ? 3 : 1);
    if (level === "boss" || stake >= 6 || gap <= 6) {
      for (var i = 0; i < useful.length; i++) if (gear.indexOf(useful[i]) >= 0 && !fx[useful[i]]) return { type: "play", card: useful[i] };
    }
    // bump if it can plausibly close the gap
    if (!a.bumped && gap <= (level === "boss" ? 6 : 8)) return { type: "bump" };
    var save = gear.indexOf("winch") >= 0 && stake >= 4 ? "winch" : gear.indexOf("shovel") >= 0 ? "shovel" : gear.indexOf("winch") >= 0 ? "winch" : null;
    return save ? { type: "commit", save: save } : { type: "commit" };
  }

  // ---------- planning ----------
  function setupStep(g, p, want, keepOneForRun) {
    // returns the next change toward `want`, or null when done / out of actions
    var left = E.left(g) - (keepOneForRun ? 1 : 0);
    if (left <= 0) return null;
    // shift last-but-careful: shifting to 4L drops the limit to 2, so do it when it won't end the turn
    if (want.tire && p.tire !== want.tire) return { type: "tire", to: want.tire };
    if (want.mode && p.mode !== want.mode) return { type: "mode", to: want.mode };
    if (want.tc && p.tc !== want.tc) {
      var lim = D.TC[want.tc].actions + g.t.bonus;
      if (g.t.used + 1 < lim + (keepOneForRun ? 0 : 1) || g.t.used + 1 <= lim - (keepOneForRun ? 1 : 0)) return { type: "shift", to: want.tc };
      if (!keepOneForRun) return { type: "shift", to: want.tc }; // ends the turn, but next turn starts set up
      return null;
    }
    if (p.tc !== "2H") {
      if (want.front && !p.front) return { type: "locker", which: "front" };
      if (want.rear && !p.rear) return { type: "locker", which: "rear" };
      if (want.sway && !p.sway) return { type: "sway" };
    }
    return null;
  }

  function freeStep(g, p, level) {
    var left = E.left(g);
    // trapped by an obstacle: set up for it, then roll (free)
    if (p.mustClear) {
      var o = g.obstacles[p.at];
      if (g.t.obstacleFailed) return { type: "endTurn" };
      var cur = E.odds(g, p.id, o.target, o.terrain, 300);
      if (cur < 0.8 && left > 0) {
        var want = { mode: modeFor(o.terrain), tire: "L" };
        if (cur < 0.45 && left >= 2) { want.tc = "4H"; }
        var st = setupStep(g, p, want, false);
        if (st) return st;
        if (p.tc !== "2H" && !p.front && left > 1) return { type: "locker", which: "front" };
      }
      return { type: "attemptObstacle" };
    }
    if (p.damage >= (level === "boss" ? 7 : 10) && left > 0) return { type: "repair" };
    if (p.gear.indexOf("spare-tire") >= 0 && p.damage >= 6) return { type: "play", card: "spare-tire" };

    // keep a chosen target until it's claimed (or stale), so the driver doesn't dither
    var target = null, mem = p.ai;
    if (mem && g.claimed[mem.trail] == null && g.round - mem.since < 10) {
      var tt = E.trailById(mem.trail); target = { t: tt, mode: mem.mode };
    } else {
      target = chooseTarget(g, p, level);
      if (target) p.ai = { trail: target.t.id, mode: target.mode, since: g.round };
    }
    if (!target) return { type: "endTurn" };
    if (target.t.state === p.at && p.doneHere !== p.at && level === "boss" && advisor()) {
      var bossStep = bossAtTrail(g, p, target);
      if (bossStep) return bossStep;
    }
    if (target.t.state === p.at && p.doneHere !== p.at) {
      var want2 = fullSetup(target.mode);
      if (level === "weekend") { want2.sway = false; if (target.t.difficulty <= 4) { want2.tc = "4H"; want2.rear = false; } }
      if (target.t.difficulty <= 3) { want2 = { tc: "4H", tire: "M", front: true, mode: target.mode }; }
      var s2 = setupStep(g, p, want2, true);
      if (s2) return s2;
      if (left >= 1) {
        // ready enough? run it if all big pieces are in place, else wait for next turn's actions
        var ready = p.tc === want2.tc && p.front === !!want2.front && (!want2.rear || p.rear);
        if (ready || left >= 1 && g.round > 30) return { type: "attemptTrail", trail: target.t.id };
      }
      return { type: "endTurn" };
    }
    // drive: free the rig first (2H drops lockers and gives 6 actions)
    if (p.front || p.rear) {
      if (left > 0) return p.tc === "4L" || p.tc === "4H" ? { type: "shift", to: "2H" } : { type: "locker", which: p.front ? "front" : "rear" };
      return { type: "endTurn" };
    }
    if (p.tc === "4L" && left > 0 && left < 3) return { type: "shift", to: "2H" };
    if (p.gear.indexOf("gas-cans") >= 0 && !g.t.fx["gas-cans"] && level === "boss") return { type: "play", card: "gas-cans" };
    if (p.gear.indexOf("v8-swap") >= 0 && level === "boss" && left <= 1) return { type: "play", card: "v8-swap" };
    var free = g.t.fx["gas-cans"] && g.t.freeMoves < 3;
    if (left <= 0 && !free) return { type: "endTurn" };
    var step = nextStep(g, p.at, target.t.state);
    if (!step) return { type: "endTurn" };
    return { type: "move", to: step };
  }

  // Trail Boss at its target trail: run as soon as the odds are good with a setup that still fits
  // this turn (the advisor's plan, keeping one action to run), instead of always waiting for the
  // full 4L setup. Otherwise set up in 4H for next turn (tires, mode, lockers, sway), so next turn
  // can shift to 4L and run. Returns null to fall back to the older plan.
  function bossAtTrail(g, p, target) {
    var A = advisor(), t = target.t, left = E.left(g);
    if (left <= 0) return { type: "endTurn" };
    var pl = A.plan(g, p.id, t.stages, { reserve: 1, scanN: 120, n: 300 });
    var odds = pl.best.odds, thr = tune("runAt", 0.4);
    if (p.score + t.difficulty >= g.targetScore) thr = tune("runAtWin", 0.3); // a win this turn is worth a bigger risk
    if (odds >= thr) return pl.steps.length ? pl.steps[0] : { type: "attemptTrail", trail: t.id };
    // set up for next turn, in 4H (a shift into 4L now would leave no action to run next turn)
    var want = { tire: "L", mode: target.mode, tc: p.tc === "4L" ? "4L" : "4H", front: true, rear: true, sway: true };
    var st = setupStep(g, p, want, false);
    if (st) return st;
    if (p.damage > 0 && left > 0 && p.tc !== "4L") return { type: "repair" };
    // nothing left to set up: next turn's plan is as good as it gets, so run if it is worth anything
    var full = A.runOdds(g, p, fullSetup(target.mode), t.stages, 200).odds;
    if (odds >= Math.min(thr, full - 0.05) && odds > 0.25) return pl.steps.length ? pl.steps[0] : { type: "attemptTrail", trail: t.id };
    return { type: "endTurn" };
  }

  function setupStart(g, level) {
    var taken = {};
    g.players.forEach(function (p) { if (p.at) taken[p.at] = 1; });
    // owner, 2026-12-06: starts are east of the Mississippi. Weigh the way west, the local trail, and scouting gear.
    var west = distances(g, "UT");
    var opts = D.START_STATES.map(function (k) {
      var v = 10 - (west[k] || 0) * 1.2;
      D.states[k].trails.forEach(function (id) { if (g.claimed[id] == null) v += E.trailById(id).difficulty * 0.5; });
      var o = g.obstacles[k]; if (o && !o.revealed) v += 1.5;
      if (o && o.target >= 26) v -= 2;
      if (taken[k]) v *= 0.85;
      return { k: k, v: v };
}).sort(function (a, b) { return b.v - a.v; });
    var choice = level === "weekend" ? pick(g, opts.slice(0, 6)) : opts[0];
    return { type: "chooseStart", state: choice.k };
  }

  function next(g, level) {
    level = level || "boss";
    if (g.phase === "setup") return setupStart(g, level);
    var p = E.current(g);
    if (g.attempt) return rollStep(g, p, level);
    return freeStep(g, p, level);
  }

  // Play a whole CPU turn (used by the simulator). Returns the events.
  function playTurn(g, level, limit) {
    var who = g.turn, evs = [], n = 0;
    while (g.phase !== "over" && g.turn === who && n++ < (limit || 60)) {
      var a = next(g, level), r = E.apply(g, a);
      if (!r.ok) { r = E.apply(g, g.attempt ? { type: "commit" } : { type: "endTurn" }); if (!r.ok) break; }
      evs = evs.concat(r.events);
    }
    if (g.phase === "play" && g.turn === who) { if (g.attempt) E.apply(g, { type: "commit" }); if (g.turn === who && !g.attempt) E.apply(g, { type: "endTurn" }); }
    return evs;
  }

  return { next: next, playTurn: playTurn, chooseTarget: chooseTarget };
});
