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

  // What crossing an obstacle state costs, in moves. Every visit has to beat the obstacle before
  // leaving: the move itself, the setup actions spent on it (2H's six actions are moves), and a
  // failure (stuck: damage, the rest of the turn lost, then another try). A revealed or peeked
  // obstacle is costed by its known number against this rig, a hidden one by the average of the
  // deck (snow/water/sand/mud, two red 30-33s per terrain, the rest 12-26); the first one in draws
  // a gear card, and beating a red one draws another. The setups tried are the ones the driver
  // uses when it is trapped (freeStep's mustClear / bossAtObstacle): as it drives, then mode + low
  // tires, then 4H, then 4H with the front locker (and a shift back to 2H to drive on, which pays an action to switch it off), or set up
  // this turn and go in 4L next turn (a red one usually needs that).
  var OBST_SETUPS = [
    { acts: 0, setup: function (p, m) { return { tc: p.tc, tire: p.tire, mode: p.mode, front: false, rear: false, sway: p.sway }; } },
    { acts: 2, setup: function (p, m) { return { tc: p.tc, tire: "L", mode: m, front: false, rear: false, sway: p.sway }; } },
    { acts: 3, setup: function (p, m) { return { tc: "4H", tire: "L", mode: m, front: false, rear: false, sway: p.sway }; } },
    { acts: 6, setup: function (p, m) { return { tc: "4H", tire: "L", mode: m, front: true, rear: false, sway: p.sway }; } },
    // set up now, end the turn, and go in 4L with both lockers next turn (about a turn lost)
    { acts: 8, setup: function (p, m) { return fullSetup(m); } }
  ];
  var HIDDEN = []; // the obstacle deck as one hidden tile sees it: 21 tiles, 8 red
  ["N", "W", "S", "M"].forEach(function (t) {
    HIDDEN.push({ terrain: t, target: 31.5, w: (8 / 21) / 4 });
    [14, 19, 24].forEach(function (n) { HIDDEN.push({ terrain: t, target: n, w: (13 / 21) / 12 }); });
  });
  function crossCost(g, p, terrain, target) {
    var best = 1e9, failTurn = tune("obstFail", 6), dmgW = tune("obstDmg", 0.4);
    var dmg = 2.5 * D.TIRE_D4.L; // a stuck rig takes a d4 per tire level (low tires: 3d4)
    OBST_SETUPS.forEach(function (o) {
      var su = o.setup(p, modeFor(terrain));
      var q = oddsWith(g, p, su, target, terrain, 150);
      var c = 1 + o.acts + (1 - q) / Math.max(q, 0.05) * (failTurn + dmg * dmgW);
      if (c < best) best = c;
    });
    return best;
  }
  var GEAR_W = 1; // a gear card, in moves
  function obstacleCosts(g, p) {
    if (!p) return null;
    var key = g.round + ":" + g.turn + ":" + p.id + ":" + p.damage + ":" + p.tire + ":" + p.mode + ":" + p.tc + ":" + Object.keys(p.peeked || {}).length;
    var cache = obstacleCosts.cache || (obstacleCosts.cache = {});
    if (cache.g === g && cache.key === key) return cache.v;
    var hidden = null, out = {};
    Object.keys(g.obstacles).forEach(function (k) {
      var o = g.obstacles[k], known = o.revealed ? o : (p.peeked && p.peeked[k]);
      var c;
      if (known) {
        c = crossCost(g, p, known.terrain, known.target);
        if (known.target >= 30) c -= GEAR_W * 0.8; // beat it for a card
      } else {
        if (hidden == null) {
          hidden = 0;
          HIDDEN.forEach(function (h) { hidden += h.w * (crossCost(g, p, h.terrain, h.target) - (h.target >= 30 ? GEAR_W * 0.8 : 0)); });
        }
        c = hidden - GEAR_W; // the first one in draws a card
      }
      out[k] = Math.max(1, c);
    });
    cache.g = g; cache.key = key; cache.v = out;
    return out;
  }

  // Dijkstra distance in moves; obstacle states cost what crossing them is likely to cost this rig
  // (a flat 2.5 when no driver is given).
  function distances(g, from, p) {
    var oc = obstacleCosts(g, p);
    var dist = {}, q = [[from, 0]]; dist[from] = 0;
    var cost = function (k) { return D.states[k].kind === "obstacle" ? (oc ? oc[k] : 2.5) : 1; };
    while (q.length) {
      q.sort(function (a, b) { return a[1] - b[1]; });
      var cur = q.shift();
      if (cur[1] > dist[cur[0]]) continue;
      D.states[cur[0]].adj.forEach(function (n) {
        var d = cur[1] + cost(n);
        if (dist[n] == null || d < dist[n]) { dist[n] = d; q.push([n, d]); }
      });
    }
    return { dist: dist, cost: cost };
  }
  function nextStep(g, p, from, to) {
    var dist = distances(g, to, p).dist; // from the goal: dist[n] already counts entering n
    var best = null, bd = 1e9;
    D.states[from].adj.forEach(function (n) { if (dist[n] == null) return; var d = dist[n]; if (d < bd) { bd = d; best = n; } });
    return best;
  }

  // ---------- expedition mode (finish your trail list) ----------
  // The cards that add dice or pips to a run. In an expedition they are kept for the 7-10 trails,
  // which a bare rig can't clear (a 9 or 10 is about 1% even fully set up in 4L).
  var HOARD = ["air-lockers", "traction-boards", "coilovers", "portal-axels", "beadlock-wheels"];
  function helpCards(g, p, stages) {
    var out = HOARD.filter(function (id) { return has(g, p, id); });
    Object.keys(D.gear).forEach(function (id) { var tr = D.gear[id].terrain; if (tr && has(g, p, id) && stages.some(function (s) { return s.terrain === tr; })) out.push(id); });
    return out;
  }
  function withCards(g, cards, fn) {
    var add = cards.filter(function (id) { return !g.t.fx[id]; });
    add.forEach(function (id) { g.t.fx[id] = true; });
    try { return fn(); } finally { add.forEach(function (id) { delete g.t.fx[id]; }); }
  }
  // What claiming this trail adds to the driver's list: 1 for a slot, a part for half of a
  // two-for-one, 0 when it fills nothing.
  function listGain(g, p, t) {
    if (E.reservedFor(g, t.id) === p.id) return 1.15; // a dealt trail: nobody else can take it, and nothing else fills its slot
    var before = E.progress(g, p), badges = p.badges;
    p.badges = badges.concat([t.id]);
    var after = E.progress(g, p);
    p.badges = badges;
    if (after.filled > before.filled) return 1;
    var b = E.bandOf(t.difficulty);
    return before.slots.some(function (x) { return x.kind === "choice" && !x.done && x.band === b + 1; }) ? 0.45 : 0;
  }
  function expeditionTarget(g, p, level) {
    var dist = distances(g, p.at, p).dist, cands = [];
    // No single trail adds to the list, yet some set of them would (an easy trail can take over a
    // pick that a harder spare was covering, and free that spare for a harder pick): any open trail
    // is then a step toward it.
    var some = D.trails.some(function (t) { var o = E.reservedFor(g, t.id); return g.claimed[t.id] == null && (o == null || o === p.id) && listGain(g, p, t) > 0; });
    var loose = !some && E.canGain(g, p);
    D.trails.forEach(function (t) {
      if (g.claimed[t.id] != null) return;
      var owner = E.reservedFor(g, t.id);
      if (owner != null && owner !== p.id) return;
      var gain = loose ? 0.3 : listGain(g, p, t);
      if (gain <= 0) return;
      var hard = E.bandOf(t.difficulty) >= 2;
      var bm = hard ? withCards(g, helpCards(g, p, t.stages), function () { return bestMode(g, p, t.stages); }) : bestMode(g, p, t.stages);
      var d = dist[t.state] || 0;
      if (t.state === p.at && p.doneHere === p.at) d = 2;
      cands.push({ t: t, v: gain * Math.max(0.02, bm.odds) / (1 + d * tune("expDistW", 0.35)), mode: bm.mode, odds: bm.odds });
    });
    cands.sort(function (a, b) { return b.v - a.v; });
    var top = level === "weekend" && cands.length ? pick(g, cands.slice(0, 2)) : cands[0];
    // nothing left that this rig and hand can clear: go and find gear in the nearest unexplored state
    // (with nothing left that could add to the list there is nothing to gear up for)
    if (top && top.odds < tune("expHunt", 0.25)) {
      var near = gearState(g, p, dist);
      if (near) return { hunt: near };
    }
    return top || null;
  }
  // Where to go for a gear card: the nearest state nobody has explored (the first one in draws),
  // or a known red obstacle (30+), which pays a card every time it is beaten. Whichever is nearer.
  function gearState(g, p, dist) {
    dist = dist || distances(g, p.at, p).dist;
    var near = null, nd = 1e9;
    Object.keys(g.obstacles).forEach(function (k) {
      var o = g.obstacles[k], d = k === p.at ? 2 : dist[k];
      if (d == null || k === p.at && !o.revealed) return;
      if (o.revealed && o.target < 30) return;
      if (o.revealed) d += 1.5; // a red one has to be beaten for its card
      if (d < nd) { nd = d; near = k; }
    });
    return near;
  }
  function expeditionStart(g, level) {
    var me = g.players[g.setupOrder[g.setupIndex]], taken = {};
    g.players.forEach(function (o) { if (o.at) taken[o.at] = 1; });
    var mine = (me.tickets || []).map(E.trailById);
    var opts = Object.keys(D.states).filter(function (k) { return D.states[k].kind === "trail"; }).map(function (k) {
      var v = 0;
      mine.forEach(function (t) { v += (E.bandOf(t.difficulty) < 2 ? 1 : 0.4) / (1 + E.hops(k, t.state)); });
      D.states[k].trails.forEach(function (id) { var t = E.trailById(id), o = E.reservedFor(g, id); if ((o == null || o === me.id) && t.difficulty <= 6) v += 0.5; });
      if (taken[k]) v *= 0.8;
      return { k: k, v: v };
    }).sort(function (a, b) { return b.v - a.v; });
    return { type: "chooseStart", state: (level === "weekend" ? pick(g, opts.slice(0, 4)) : opts[0]).k };
  }

  function chooseTarget(g, p, level) {
    if (g.mode === "expedition") return expeditionTarget(g, p, level);
    var dist = distances(g, p.at, p).dist, cands = [];
    // Trail Boss watches its rivals: a trail in a state where a rival is already parked (and hasn't
    // run one this visit) is likely gone before it gets there. (Tested: also discounting trails a
    // rival is merely nearer to did no better.)
    var rivals = level === "boss" ? g.players.filter(function (o) { return o.id !== p.id && o.at && o.doneHere !== o.at; }) : [];
    D.trails.forEach(function (t) {
      if (g.claimed[t.id] != null) return;
      var bm = bestMode(g, p, t.stages);
      var d = dist[t.state] || 0;
      if (t.state === p.at && p.doneHere === p.at) d = 2; // must leave and come back
      var v = t.difficulty * Math.max(0.02, bm.odds) / (1 + d * (level === "boss" ? tune("distW", 1.0) : 0.45));
      if (d > 0 && rivals.some(function (o) { return o.at === t.state; })) v *= tune("rivalHere", 0.2);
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
  function has(g, p, id) { return p.gear.indexOf(id) >= 0 && !g.t.fx[id]; }
  function bumpValue(a) { var b = a.dice.filter(function (d) { return d.src === "bump"; })[0]; return b ? b.value : 0; }

  function rollStep(g, p, level) {
    var a = g.attempt, tot = E.total(g, p, a), gap = a.target - tot, left = E.left(g);
    if (gap <= 0) {
      // Trail Boss: a Spotter cancels a close call (1-2 damage) or the bump die's damage on a pass
      if (level === "boss" && has(g, p, "spotter") && (-gap <= 1 && !g.t.fx["skid-plates"] || bumpValue(a) >= 3)) return { type: "play", card: "spotter" };
      return { type: "commit" };
    }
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
    // an expedition keeps the dice cards and the winch for the 7-10 trails
    var keep = g.mode === "expedition" && stake < 7;
    if (keep) { useful = useful.filter(function (id) { return HOARD.indexOf(id) < 0; }); gear = gear.filter(function (id) { return id !== "winch"; }); }
    if (level === "boss" || stake >= 6 || gap <= 6) {
      for (var i = 0; i < useful.length; i++) if (gear.indexOf(useful[i]) >= 0 && !fx[useful[i]]) return { type: "play", card: useful[i] };
    }
    // bump if it can plausibly close the gap
    if (!a.bumped && gap <= (level === "boss" ? 6 : 8)) return { type: "bump" };
    var save = gear.indexOf("winch") >= 0 && stake >= 4 ? "winch" : gear.indexOf("shovel") >= 0 ? "shovel" : gear.indexOf("winch") >= 0 ? "winch" : null;
    if (!save && level === "boss") {
      // about to fail: cut the damage (a d4 per tire level, 4 more with beadlocks, plus the bump die)
      var fd = 2.5 * (D.TIRE_D4[p.tire] + (fx["beadlock-wheels"] ? 4 : 0)) + bumpValue(a);
      if (fx["roll-cage"]) fd /= 2;
      if (has(g, p, "skid-plates") && !fx["skid-plates"] && fd - Math.max(0, 3 - g.t.dmgTaken) >= 3) return { type: "play", card: "skid-plates" };
      if (has(g, p, "roll-cage") && !fx["skid-plates"] && fd >= 4) return { type: "play", card: "roll-cage" };
    }
    return save ? { type: "commit", save: save } : { type: "commit" };
  }

  // Trail Boss's gear outside a roll. Rooftop Tent: trade for a rival's best card when it is worth
  // more than the tent. Tow Strap: before driving off, strap onto a rival parked at an open trail
  // here, so it is dragged away from it (it must come back, and beat any obstacle on the way).
  var CARD_VALUE = { "winch": 5, "air-lockers": 4, "coilovers": 4, "v8-swap": 3.5, "re-gear-kit": 3, "traction-boards": 3, "portal-axels": 3, "spare-tire": 3, "shovel": 3, "gas-cans": 2.5, "beadlock-wheels": 2 };
  function tentStep(g, p) {
    if (!has(g, p, "rooftop-tent")) return null;
    var best = null, bv = tune("tentMin", 3);
    g.players.forEach(function (o) {
      if (o.id === p.id) return;
      o.gear.forEach(function (c) { var v = CARD_VALUE[c] || 1; if (p.damage < 5 && c === "spare-tire") v = 1.5; if (v > bv) { bv = v; best = { o: o, c: c }; } });
    });
    return best ? { type: "play", card: "rooftop-tent", target: best.o.id, take: best.c } : null;
  }
  // Drone Survey: scout the hidden obstacles nearest the rig (up to 3, within a few moves), so the
  // route weighs their real numbers instead of the hidden average (often a shortcut, sometimes a
  // red one to steer round). Only peeks what the card allows; nothing else hidden is read.
  function droneStep(g, p) {
    if (!has(g, p, "drone-survey") || !p.at) return null;
    var dist = distances(g, p.at, p).dist;
    var hid = Object.keys(g.obstacles).filter(function (k) {
      return !g.obstacles[k].revealed && !(p.peeked && p.peeked[k]) && dist[k] != null && dist[k] <= tune("droneR", 8);
    }).sort(function (a, b) { return dist[a] - dist[b]; });
    if (hid.length < tune("droneMin", 2)) return null;
    return { type: "play", card: "drone-survey", states: hid.slice(0, 3) };
  }

  function strapStep(g, p) {
    if (!has(g, p, "tow-strap") || g.tether) return null;
    var open = D.states[p.at].trails.filter(function (id) { return g.claimed[id] == null; });
    if (!open.length) return null;
    var rival = g.players.filter(function (o) { return o.id !== p.id && o.at === p.at && o.doneHere !== p.at && !o.mustClear; })[0];
    return rival ? { type: "play", card: "tow-strap", target: rival.id } : null;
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
      var lim = D.TC[want.tc].actions + g.t.bonus, sc = E.shiftCost(p, want.tc);
      if (sc > E.left(g)) { // 2H can't take the lockers along for free: switch one off by hand first
        if (p.front) return { type: "locker", which: "front" };
        if (p.rear) return { type: "locker", which: "rear" };
        if (p.sway) return { type: "sway" };
      }
      if (g.t.used + sc < lim + (keepOneForRun ? 0 : 1) || g.t.used + sc <= lim - (keepOneForRun ? 1 : 0)) return { type: "shift", to: want.tc };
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
      if ((level === "boss" || g.mode === "expedition") && advisor()) return bossAtObstacle(g, p, o);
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
    if (p.damage >= (level === "boss" || g.mode === "expedition" ? 7 : 10) && left > 0) return { type: "repair" };
    if (p.gear.indexOf("spare-tire") >= 0 && p.damage >= 6) return { type: "play", card: "spare-tire" };
    if (level === "boss") { var tent = tentStep(g, p); if (tent) return tent; }
    if (level === "boss" && tune("drone", 1)) { var drone = droneStep(g, p); if (drone) return drone; }

    // keep a chosen target until it's claimed (or stale), so the driver doesn't dither
    var target = null, mem = p.ai;
    if (g.mode === "expedition") {
      // re-judged every turn (gear in hand changes what is worth driving to); held within a turn
      if (mem && mem.round === g.round && mem.hunt && (!g.obstacles[mem.hunt].revealed || g.obstacles[mem.hunt].target >= 30)) target = { hunt: mem.hunt };
      else if (mem && mem.round === g.round && mem.trail && g.claimed[mem.trail] == null) target = { t: E.trailById(mem.trail), mode: mem.mode };
      // (Weekend picks one of its two best at random: it keeps that pick for a few rounds, or it
      // would change its mind every turn and drive in circles)
      else if (level === "weekend" && mem && mem.trail && g.claimed[mem.trail] == null && g.round - mem.since < 8 && !(p.aiWait && p.aiWait.hunt)) {
        target = { t: E.trailById(mem.trail), mode: mem.mode }; mem.round = g.round;
        if (target.t.state === p.at) {
          var ww = p.aiWait && p.aiWait.trail === mem.trail ? p.aiWait : (p.aiWait = { trail: mem.trail, n: 0 });
          if (++ww.n > tune("expPatience", 3)) { var gw = gearState(g, p); if (gw) { target = { hunt: gw }; ww.n = 0; ww.hunt = gw; ww.gearN = p.gear.length; p.ai = { trail: null, hunt: gw, mode: mem.mode, round: g.round, since: g.round }; } }
        }
      }
      else {
        target = expeditionTarget(g, p, level);
        // parked at a trail turn after turn without claiming it: this rig can't do it as it is, so
        // go and earn a gear card and come back (gear never runs out: red obstacles keep paying)
        var w = p.aiWait;
        if (w && w.hunt) {
          // still out after that card: keep going until one is in hand
          var ho = g.obstacles[w.hunt], gs0 = p.gear.length > w.gearN ? null : ho && (!ho.revealed || ho.target >= 30) ? w.hunt : gearState(g, p);
          if (gs0 && target) { w.hunt = gs0; target = { hunt: gs0 }; } else w.hunt = null;
        } else if (target && target.t && target.t.state === p.at) {
          if (!w || w.trail !== target.t.id) w = p.aiWait = { trail: target.t.id, n: 0 };
          if (++w.n > tune("expPatience", 3)) { var gs = gearState(g, p); if (gs) { target = { hunt: gs }; w.n = 0; w.hunt = gs; w.gearN = p.gear.length; } }
        }
        if (target) p.ai = { trail: target.t ? target.t.id : null, hunt: target.hunt || null, mode: target.mode, round: g.round, since: g.round };
      }
    } else if (mem && g.claimed[mem.trail] == null && g.round - mem.since < 10) {
      var tt = E.trailById(mem.trail); target = { t: tt, mode: mem.mode };
    } else {
      target = chooseTarget(g, p, level);
      if (target) p.ai = { trail: target.t.id, mode: target.mode, since: g.round };
    }
    if (!target) return { type: "endTurn" };
    var goal = target.hunt || target.t.state;
    if (!target.hunt && target.t.state === p.at && p.doneHere !== p.at && (level === "boss" || g.mode === "expedition") && advisor()) {
      var bossStep = bossAtTrail(g, p, target);
      if (bossStep) return bossStep;
    }
    if (!target.hunt && target.t.state === p.at && p.doneHere !== p.at) {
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
    // drive: free the rig first (2H switches the lockers off, an action each, and gives 6 actions)
    if (p.front || p.rear) {
      if (left > 0) return p.tc !== "2H" && left >= E.shiftCost(p, "2H") ? { type: "shift", to: "2H" } : { type: "locker", which: p.front ? "front" : "rear" };
      return { type: "endTurn" };
    }
    if (p.tc === "4L" && left > 0 && left < 3 && left >= E.shiftCost(p, "2H")) return { type: "shift", to: "2H" };
    if (p.gear.indexOf("gas-cans") >= 0 && !g.t.fx["gas-cans"] && level === "boss") return { type: "play", card: "gas-cans" };
    if (p.gear.indexOf("v8-swap") >= 0 && level === "boss" && left <= 1) return { type: "play", card: "v8-swap" };
    var free = g.t.fx["gas-cans"] && g.t.freeMoves < 3;
    if (left <= 0 && !free) return { type: "endTurn" };
    var step = goal === p.at ? D.states[p.at].adj[0] : nextStep(g, p, p.at, goal); // (at a done state: step out and come back)
    if (!step) return { type: "endTurn" };
    if (level === "boss" && tune("strap", 1)) { var strap = strapStep(g, p); if (strap) return strap; }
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
    if (g.mode !== "expedition" && p.score + t.difficulty >= g.targetScore) thr = tune("runAtWin", 0.3); // a win this turn is worth a bigger risk
    if (g.mode === "expedition" && odds < thr && E.bandOf(t.difficulty) >= 2) {
      // a hard trail: with the dice cards in hand played (they last the turn), is it worth running?
      var cards = helpCards(g, p, t.stages);
      if (cards.length) {
        var plG = withCards(g, cards, function () { return A.plan(g, p.id, t.stages, { reserve: 1, scanN: 120, n: 300 }); });
        if (plG.best.odds >= thr) return plG.steps.length ? plG.steps[0] : { type: "play", card: cards[0] };
      }
    }
    if (odds >= thr) return pl.steps.length ? pl.steps[0] : { type: "attemptTrail", trail: t.id };
    // a V8 Swap's two extra actions may reach a setup worth running this turn
    if (has(g, p, "v8-swap") && v8Plan(g, p, t.stages) >= thr) return { type: "play", card: "v8-swap" };
    // set up for next turn, in 4H (a shift into 4L now would leave no action to run next turn)
    var want = { tire: "L", mode: target.mode, tc: p.tc === "4L" ? "4L" : "4H", front: true, rear: true, sway: true };
    // (trail list game: the run plan picks the mode; setting it here too made the two undo each other all turn)
    if (g.mode === "expedition" && p.mode !== "auto") want.mode = p.mode;
    var st = setupStep(g, p, want, false);
    if (st) return st;
    if (p.damage > 0 && left > 0 && p.tc !== "4L") return { type: "repair" };
    // nothing left to set up: next turn's plan is as good as it gets, so run if it is worth anything
    var full = A.runOdds(g, p, fullSetup(target.mode), t.stages, 200).odds;
    if (odds >= Math.min(thr, full - 0.05) && odds > 0.25) return pl.steps.length ? pl.steps[0] : { type: "attemptTrail", trail: t.id };
    return { type: "endTurn" };
  }

  // Trail Boss stuck at an obstacle: the attempt is free but getting stuck costs damage (a d4 per
  // tire level) and the turn. Make the best setup that fits this turn (an action is kept, since the
  // last action ends the turn) and go at about 55% or better; otherwise set up for next turn (4H
  // with low tires, the mode, lockers and sway, so next turn shifts to 4L and goes) and end the
  // turn rather than take the damage. With nothing left to set up, go if it's as good as it gets.
  function bossAtObstacle(g, p, o) {
    var A = advisor(), left = E.left(g), st = [{ target: o.target, terrain: o.terrain }];
    if (left <= 0) {
      var nowO = A.runOdds(g, p, {}, st, 200).odds, nextO = A.runOdds(g, p, fullSetup(modeFor(o.terrain)), st, 200).odds;
      return nowO >= tune("obstGo", 0.55) || nowO >= nextO - 0.1 ? { type: "attemptObstacle" } : { type: "endTurn" };
    }
    var pl = A.plan(g, p.id, st, { reserve: 1, scanN: 120, n: 300 });
    if (pl.best.odds >= tune("obstGo", 0.55)) return pl.steps.length ? pl.steps[0] : { type: "attemptObstacle" };
    if (has(g, p, "v8-swap") && v8Plan(g, p, st) >= tune("obstGo", 0.55)) return { type: "play", card: "v8-swap" };
    var want = { tire: "L", mode: modeFor(o.terrain), tc: p.tc === "4L" ? "4L" : "4H", front: true, rear: true, sway: true };
    var step = setupStep(g, p, want, true);
    if (step) return step;
    if (p.damage > 0 && left > 1 && p.tc !== "4L") return { type: "repair" };
    var full = A.runOdds(g, p, fullSetup(modeFor(o.terrain)), st, 200).odds;
    if (pl.best.odds >= full - 0.1) return pl.steps.length ? pl.steps[0] : { type: "attemptObstacle" };
    return { type: "endTurn" };
  }

  // The best odds a setup reaches this turn with a V8 Swap's two extra actions (one kept to go).
  function v8Plan(g, p, stages) {
    g.t.bonus += 2;
    try { return advisor().plan(g, p.id, stages, { reserve: 1, scanN: 120, n: 200 }).best.odds; }
    finally { g.t.bonus -= 2; }
  }

  function setupStart(g, level) {
    var taken = {};
    g.players.forEach(function (p) { if (p.at) taken[p.at] = 1; });
    // owner, 2026-12-06: starts are east of the Mississippi. Weigh the way west, the local trail, and scouting gear.
    var west = distances(g, "UT").dist;
    var opts = D.START_STATES.map(function (k) {
      var v = 10 - (west[k] || 0) * 1.2;
      D.states[k].trails.forEach(function (id) { if (g.claimed[id] == null) v += E.trailById(id).difficulty * 0.5; });
      // an obstacle state: a hidden tile draws a gear card on the way in; only a tile this driver
      // can see (revealed or peeked) is judged by its number, never a hidden one's
      var o = g.obstacles[k], me = g.players[g.setupOrder[g.setupIndex]], known = o && (o.revealed ? o : me && me.peeked && me.peeked[k]);
      if (o && !o.revealed) v += 1.5;
      if (known && known.target >= 26) v -= 2;
      if (taken[k]) v *= 0.85;
      return { k: k, v: v };
}).sort(function (a, b) { return b.v - a.v; });
    var choice = level === "weekend" ? pick(g, opts.slice(0, 6)) : opts[0];
    return { type: "chooseStart", state: choice.k };
  }

  function next(g, level) {
    level = level || "boss";
    if (g.phase === "setup") return g.mode === "expedition" ? expeditionStart(g, level) : setupStart(g, level);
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
