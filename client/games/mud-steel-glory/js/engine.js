/* Mud, Steel, and Glory: rules engine. Pure and deterministic (seeded dice), so the same
   module can run in the browser (solo, pass & play) and later on the server (online).
   UMD: `MSGEngine` in the browser, module.exports in Node.
   apply(state, action) mutates and returns { ok, error?, events[] }.
   Rules: docs/mud-steel-glory-rules.md. Defaults for gaps: docs/mud-steel-glory-progress.md. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./data.js"));
  else root.MSGEngine = factory(root.MSGData);
})(typeof self !== "undefined" ? self : this, function (D) {
  "use strict";

  // ---------- dice ----------
  function rand(g) {
    // mulberry32 on g.rng
    var t = (g.rng = (g.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function roll(g, sides) { return 1 + Math.floor(rand(g) * sides); }
  // Names sent in an action (online rooms take them from any device) are looked up as the table's own
  // entries only: "toString" or "constructor" must not pass for a gear setting, a state or a seat.
  function own(table, key) { return typeof key === "string" && Object.prototype.hasOwnProperty.call(table, key); }
  function seatAt(g, i) { return typeof i === "number" && Math.floor(i) === i && i >= 0 && i < g.players.length ? g.players[i] : null; }
  function shuffle(g, arr) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rand(g) * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }

  // ---------- setup ----------
  function obstacleSet(g, n) {
    // Owner's spec: snow/water/sand/mud only, ~12-33, a couple of red (30+) per terrain.
    var terr = ["N", "W", "S", "M"], out = [];
    for (var i = 0; i < n; i++) {
      var t = terr[i % 4];
      var red = Math.floor(i / 4) < 2; // first two of each terrain are red
      var target = red ? 30 + Math.floor(rand(g) * 4) : 12 + Math.floor(rand(g) * 15); // 30-33 / 12-26
      out.push({ terrain: t, target: target });
    }
    return shuffle(g, out);
  }

  function create(opts) {
    opts = opts || {};
    var seed = opts.seed != null ? opts.seed >>> 0 : (Date.now() ^ 0x9e3779b9) >>> 0;
    var players = opts.players || [{ name: "Player 1" }, { name: "Player 2" }];
    var g = {
      v: 1, seed: seed, rng: seed | 0,
      targetScore: opts.targetScore || (players.length <= 2 ? 30 : 25),
      // "points" = first to the target score (the quick game); "expedition" = finish your trail list
      // (owner, 2026-12-16): five trails dealt to you, one per band, plus five of your choice.
      mode: opts.mode === "expedition" ? "expedition" : "points",
      phase: "setup", // setup -> play -> over
      setupIndex: 0, turn: 0, round: 1,
      players: [], obstacles: {}, claimed: {}, claimLog: [], deck: [], discard: [], tether: null,
      attempt: null, t: null, winner: null, log: []
    };
    var obsStates = Object.keys(D.states).filter(function (k) { return D.states[k].kind === "obstacle"; });
    var set = obstacleSet(g, obsStates.length);
    obsStates.forEach(function (k, i) { g.obstacles[k] = { terrain: set[i].terrain, target: set[i].target, revealed: false, by: null }; });
    // Deck: 2 copies of each card (default; see progress doc).
    D.gearIds.forEach(function (id) { g.deck.push(id, id); });
    shuffle(g, g.deck);
    players.forEach(function (p, i) {
      g.players.push({
        id: i, name: p.name || "Player " + (i + 1), cpu: !!p.cpu, level: p.level || "normal",
        rig: p.rig || D.rigs[i % D.rigs.length].id, color: D.COLORS[i % D.COLORS.length],
        at: null, path: [], score: 0, damage: 0, gear: [], badges: [], peeked: {},
        tc: "2H", tire: "H", front: false, rear: false, sway: false, mode: "auto",
        mustClear: false
      });
    });
    // Starting hands by turn order (owner, 2026-12-06): the first to move earns all their gear;
    // the second starts with 2, the third with 3, the fourth with 4.
    g.players.forEach(function (p, i) { var n = START_GEAR[i] || 0; for (var k = 0; k < n; k++) draw(g, p); });
    // Who moves first: seat 1 unless asked. first: "random" draws a seat from the seed without
    // touching the dice stream (owner, 2026-12-22: the quick game's first mover is random).
    var n = g.players.length, first = 0;
    if (opts.first === "random") { var h = Math.imul(seed ^ 0x51ed270b, 0x9e3779b1); h ^= h >>> 15; first = (h >>> 0) % n; }
    else if (opts.first > 0 && opts.first < n) first = opts.first | 0;
    g.first = first; g.turn = first;
    // Starting states are picked in reverse turn order (the last player picks first).
    g.setupOrder = g.players.map(function (p, i) { return (first + i) % n; }).reverse();
    if (g.mode === "expedition") { dealTickets(g); log(g, "New expedition. First to finish all " + SLOTS + " trails on their list wins."); }
    else log(g, "New game. First to " + g.targetScore + " points wins.");
    if (opts.first === "random") log(g, g.players[first].name + " drew the first move.");
    return g;
  }

  var START_GEAR = [2, 2, 2, 2]; // owner, 2026-12-16: everyone starts with exactly two cards (was 0/2/3/4 by turn order)

  // ---------- expedition mode: the trail list ----------
  // Five bands by difficulty. Each driver needs two trails per band: one dealt (only they may claim
  // it) and one of their choice. Leeway (owner, 2026-12-16): once a band's own slot is filled, a
  // further trail from it fills an open slot in an easier band, and two further trails from the band
  // just below fill an open slot in a harder one.
  var BANDS = [[2, 4], [5, 6], [7, 8], [9, 10]], SLOTS = BANDS.length * 2;
  function bandOf(difficulty) { for (var b = 0; b < BANDS.length; b++) if (difficulty >= BANDS[b][0] && difficulty <= BANDS[b][1]) return b; return difficulty < BANDS[0][0] ? 0 : BANDS.length - 1; }
  var hopMemo = null;
  function hops(a, b) {
    if (!hopMemo) hopMemo = {};
    if (!hopMemo[a]) { var d = {}, q = [a]; d[a] = 0; while (q.length) { var c = q.shift(); D.states[c].adj.forEach(function (n) { if (d[n] == null) { d[n] = d[c] + 1; q.push(n); } }); } hopMemo[a] = d; }
    return hopMemo[a][b] == null ? 99 : hopMemo[a][b];
  }
  // One trail per band to each driver, dealt at random. A deal is kept only when every driver's list
  // crosses the country (two of its trails at least 6 states apart) and sits in four different
  // states; otherwise it is dealt again. (The old "best spread of 60 deals" kept handing out the same
  // far-corner trails game after game.) After 200 tries the widest deal seen is used.
  function dealTickets(g) {
    var byBand = BANDS.map(function () { return []; });
    D.trails.forEach(function (t) { byBand[bandOf(t.difficulty)].push(t); });
    var best = null, bestScore = -1;
    for (var k = 0; k < 200; k++) {
      var deal = g.players.map(function () { return []; });
      byBand.forEach(function (list) { var pick = shuffle(g, list.slice()); g.players.forEach(function (p, i) { if (pick[i]) deal[i].push(pick[i]); }); });
      var ok = true, score = 99;
      deal.forEach(function (ts) {
        var far = 0, apart = true;
        for (var i = 0; i < ts.length; i++) for (var j = i + 1; j < ts.length; j++) { var h = hops(ts[i].state, ts[j].state); if (h > far) far = h; if (!h) apart = false; }
        if (far < 6 || !apart) ok = false;
        score = Math.min(score, far + (apart ? 0.5 : 0));
      });
      if (score > bestScore) { bestScore = score; best = deal; }
      if (ok) { best = deal; break; }
    }
    g.tickets = {};
    g.players.forEach(function (p, i) { p.tickets = best[i].map(function (t) { return t.id; }); p.tickets.forEach(function (id) { g.tickets[id] = p.id; }); });
  }
  // A driver's list: eight slots (a game saved under the older five-band deal keeps its own count), which are filled and by what. Display and the win check share it.
  function progress(g, p) {
    var slots = [], free = BANDS.map(function () { return []; }), mine = p.tickets || [];
    mine.forEach(function (id) { var t = trailById(id); slots.push({ band: bandOf(t.difficulty), kind: "assigned", trail: id, done: g.claimed[id] === p.id, by: g.claimed[id] === p.id ? [id] : [] }); });
    (p.badges || []).forEach(function (id) { if (mine.indexOf(id) < 0) free[bandOf(trailById(id).difficulty)].push(id); });
    var choice = BANDS.map(function (r, b) { var own = free[b].shift(); return { band: b, kind: "choice", trail: null, done: !!own, by: own ? [own] : [] }; });
    // the leeway: search the few ways the spare trails can cover the open slots, keep the most filled
    var spare = []; free.forEach(function (ids, b) { ids.forEach(function (id) { spare.push({ id: id, band: b }); }); });
    var open = choice.filter(function (c) { return !c.done; }).map(function (c) { return c.band; }).sort(function (a, b) { return b - a; });
    var bestFill = [], bestN = -1;
    (function walk(i, left, fill) {
      if (i >= open.length) { if (fill.length > bestN) { bestN = fill.length; bestFill = fill.slice(); } return; }
      if (fill.length + (open.length - i) <= bestN) return;
      var b = open[i], seen = {};
      left.forEach(function (s, x) { // one spare from a harder band
        if (s.band <= b || seen["u" + s.band]) return; seen["u" + s.band] = 1;
        walk(i + 1, left.filter(function (_, y) { return y !== x; }), fill.concat([{ band: b, by: [s.id] }]));
      });
      for (var x = 0; x < left.length; x++) for (var y = x + 1; y < left.length; y++) { // two spares from the band just below
        var s1 = left[x], s2 = left[y]; if (s1.band !== b - 1 || s2.band !== b - 1 || seen.two) continue; seen.two = 1;
        walk(i + 1, left.filter(function (_, z) { return z !== x && z !== y; }), fill.concat([{ band: b, by: [s1.id, s2.id] }]));
      }
      walk(i + 1, left, fill);
    })(0, spare, []);
    bestFill.forEach(function (f) { var c = choice[f.band]; c.done = true; c.by = f.by; });
    slots = slots.concat(choice).sort(function (a, b) { return a.band - b.band || (a.kind === "assigned" ? -1 : 1); });
    var filled = slots.filter(function (x) { return x.done; }).length;
    return { slots: slots, filled: filled, need: slots.length, done: filled >= slots.length };
  }
  // Who may claim a trail: in an expedition a dealt trail belongs to its driver alone.
  // Could this driver still fill another slot with the trails nobody has claimed?
  function canGain(g, p) {
    var badges = p.badges, now = progress(g, p).filled;
    p.badges = badges.concat(D.trails.filter(function (t) { var o = g.tickets && g.tickets[t.id]; return g.claimed[t.id] == null && (o == null || o === p.id); }).map(function (t) { return t.id; }));
    var mine = (p.tickets || []).filter(function (id) { return g.claimed[id] == null; }).length;
    var could = progress(g, p).filled + mine;
    p.badges = badges;
    return could > now;
  }
  function reservedFor(g, trailId) { return g.mode === "expedition" && g.tickets && g.tickets[trailId] != null ? g.tickets[trailId] : null; }
  function startStates(g) { return g.mode === "expedition" ? Object.keys(D.states) : D.START_STATES; }
  function draw(g, p) {
    if (!g.deck.length) { g.deck = shuffle(g, g.discard); g.discard = []; }
    var c = g.deck.pop();
    if (c) p.gear.push(c);
    return c;
  }
  function log(g, text, kind) { g.logN = (g.logN || g.log.length) + 1; g.log.push({ n: g.logN, r: g.round, text: text, kind: kind || "info" }); if (g.log.length > 200) g.log.shift(); }

  // ---------- turn bookkeeping ----------
  function cur(g) { return g.players[g.turn]; }
  function freshTurn() {
    return { used: 0, bonus: 0, freeMoves: 0, fx: {}, dmgTaken: 0, obstacleFailed: false, ended: false };
  }
  function limit(g, p) { return D.TC[p.tc].actions + g.t.bonus; }
  function left(g) { var p = cur(g); return Math.max(0, limit(g, p) - g.t.used); }
  // Something free still owed this turn after the last action: a trapped driver's free obstacle attempt,
  // or Gas Cans moves left for a driver free to drive. The turn then waits for it (or End turn).
  function owed(g, p) {
    if (p.mustClear) return !g.t.obstacleFailed;
    return !!g.t.fx["gas-cans"] && g.t.freeMoves < 3 && !canMove(g, p);
  }
  function spend(g, ev) {
    g.t.used++;
    // A driver trapped at an obstacle keeps the turn after their last action: the attempt is free,
    // so a last rig switch made to get ready for it must not throw it away (as a last move doesn't).
    // Gas Cans moves still to use keep it too.
    var p = cur(g);
    if (left(g) <= 0 && !g.attempt && !owed(g, p)) endTurn(g, ev, "out of actions");
  }

  function startTurn(g, ev) {
    var p = cur(g);
    g.t = freshTurn();
    if (g.tether && g.tether.owner === p.id) { g.tether = null; ev.push({ type: "untether" }); }
    ev.push({ type: "turn", player: p.id });
  }
  function endTurn(g, ev, why) {
    if (g.phase !== "play") return;
    if (g.attempt) g.attempt = null;
    g.t.ended = true;
    ev.push({ type: "endTurn", player: g.turn, why: why || "" });
    // Chunk 127: say how the turn ended ("parked in Utah (failed)" read as if parking failed). Log text only.
    var ender = g.players[g.turn], where = D.states[ender.at].name;
    log(g, why === "failed" ? ender.name + "'s turn ended in " + where + " after " + (g.t.obstacleFailed ? "getting stuck" : "a failed run") + "."
      : why === "out of actions" ? ender.name + " ran out of actions in " + where + "."
      : ender.name + " parked in " + where + (why && why !== "ended" ? " (" + why + ")" : "") + ".", "end");
    g.turn = (g.turn + 1) % g.players.length;
    if (g.turn === (g.first || 0)) g.round++;
    startTurn(g, ev);
  }

  // ---------- dice pool ----------
  function modeMatches(mode, terrain) {
    var m = D.MODES.filter(function (x) { return x.id === mode; })[0];
    return !!m && m.matches.indexOf(terrain) >= 0;
  }
  // Build the dice list for a given rig + terrain + this turn's gear.
  function poolSpec(g, p, terrain) {
    var fx = g.t ? g.t.fx : {};
    var spec = [{ src: "rig", sides: 10 }];
    for (var i = 0; i < D.TIRE_D4[p.tire]; i++) spec.push({ src: "tire", sides: 4 });
    if (p.front) spec.push({ src: "front", sides: 20 });
    if (p.rear) spec.push({ src: "rear", sides: 20 });
    if (p.mode === "auto") spec.push({ src: "terrain", sides: 6 });
    else if (modeMatches(p.mode, terrain)) spec.push({ src: "terrain", sides: 12 });
    if (fx["air-lockers"]) spec.push({ src: "gear:air-lockers", sides: 20 });
    if (fx["traction-boards"]) spec.push({ src: "gear:traction-boards", sides: 10 });
    if (fx["beadlock-wheels"]) for (var b = 0; b < 4; b++) spec.push({ src: "gear:beadlock-wheels", sides: 4 });
    Object.keys(D.gear).forEach(function (id) {
      if (fx[id] && D.gear[id].terrain === terrain) spec.push({ src: "gear:" + id, sides: 20 });
    });
    if (fx["portal-axels"]) spec.forEach(function (d) { if (d.sides <= 8) d.sides = 10; });
    return spec;
  }
  function dieValue(p, d) { return d.value + (p.sway && d.value % 2 === 1 ? 1 : 0); }
  function total(g, p, a) {
    var sum = 0;
    a.dice.forEach(function (d) { sum += dieValue(p, d); });
    if (g.t.fx["coilovers"]) sum += 4;
    if (!g.t.fx["zip-ties"]) sum -= p.damage;
    return sum;
  }
  function newDie(g, a, src, sides) {
    var d = { id: a.nextId++, src: src, sides: sides, value: roll(g, sides), fresh: true };
    a.dice.push(d);
    return d;
  }
  // Bring the rolled dice in line with the current setup: keep dice that still apply,
  // drop ones that don't, roll new ones. Used after any mid-attempt change.
  function sync(g, p, a) {
    var spec = poolSpec(g, p, a.terrain);
    var want = {};
    spec.forEach(function (s) { var k = s.src + ":" + s.sides; want[k] = (want[k] || 0) + 1; });
    var keep = [];
    a.dice.forEach(function (d) { d.fresh = false; });
    a.dice.forEach(function (d) {
      if (d.src === "bump") { keep.push(d); return; }
      var k = d.src + ":" + d.sides;
      if (want[k] > 0) { want[k]--; keep.push(d); }
    });
    a.dice = keep;
    Object.keys(want).forEach(function (k) {
      var i = k.lastIndexOf(":"), src = k.slice(0, i), sides = Number(k.slice(i + 1));
      for (var n = 0; n < want[k]; n++) newDie(g, a, src, sides);
    });
  }
  function rerollAllowance(g, p) {
    var base = D.TC[p.tc].rerolls;
    return g.t.fx["re-gear-kit"] ? base + 2 : base;
  }

  // ---------- attempts ----------
  function beginStage(g, p, a) {
    var tgt, terr;
    if (a.kind === "trail") { var st = trailById(a.trailId).stages[a.stage]; tgt = st.target; terr = st.terrain; }
    else { var o = g.obstacles[p.at]; tgt = o.target; terr = o.terrain; }
    a.target = tgt; a.terrain = terr; a.dice = []; a.rerolls = 0; a.bumped = false;
    poolSpec(g, p, terr).forEach(function (s) { newDie(g, a, s.src, s.sides); });
  }
  function trailById(id) { return D.trails.filter(function (t) { return t.id === id; })[0]; }

  function takeDamage(g, p, n, ev, why) {
    if (n <= 0) return 0;
    if (g.t.fx["skid-plates"]) n = Math.max(0, Math.min(n, 3 - g.t.dmgTaken));
    p.damage += n; g.t.dmgTaken += n;
    if (n) ev.push({ type: "damage", player: p.id, amount: n, why: why });
    return n;
  }

  function passStage(g, p, a, ev, margin, viaWinch) {
    // close calls and bump damage (Spotter cancels these)
    if (!viaWinch && !g.t.fx["spotter"]) {
      // chunk 154: the log says what a pass cost, so the Trail log and the hand-off recap show it
      var hurt = 0, whys = [];
      if (margin === 0) { hurt += takeDamage(g, p, 2, ev, "dead-on"); whys.push("dead on"); }
      else if (margin === 1) { hurt += takeDamage(g, p, 1, ev, "close call"); whys.push("close call"); }
      if (a.bumped) {
        var bd = a.dice.filter(function (d) { return d.src === "bump"; })[0];
        if (bd) { var bh = takeDamage(g, p, bd.value, ev, "bump"); if (bh) { hurt += bh; whys.push("bump"); } }
      }
      if (hurt) log(g, p.name + " took " + hurt + " damage on " + (a.kind === "obstacle" ? "the obstacle" : "stage " + (a.stage + 1) + " of " + trailById(a.trailId).name) + " (" + whys.join(", ") + ").", "bad");
    }
    ev.push({ type: "pass", kind: a.kind, stage: a.stage, margin: margin, winch: !!viaWinch });
    if (a.kind === "obstacle") {
      var o = g.obstacles[p.at];
      p.mustClear = false;
      log(g, p.name + " cleared the " + D.TERRAIN[o.terrain].name.toLowerCase() + " obstacle in " + D.states[p.at].name + ".", "good");
      if (o.target >= 30) { var c = draw(g, p); if (c) ev.push({ type: "gear", player: p.id, card: c, why: "red obstacle" }); }
      g.attempt = null;
      if (left(g) <= 0 && !owed(g, p)) endTurn(g, ev, "out of actions");
      return;
    }
    var tr = trailById(a.trailId);
    if (a.stage + 1 < tr.stages.length) {
      a.stage++;
      beginStage(g, p, a);
      ev.push({ type: "stage", stage: a.stage });
      return;
    }
    // trail complete
    g.attempt = null;
    if (g.claimed[tr.id] == null) {
      g.claimed[tr.id] = p.id; p.badges.push(tr.id); p.score += tr.difficulty;
      if (g.claimLog) g.claimLog.push({ trail: tr.id, player: p.id, round: g.round, state: p.at }); // for the end-of-game replay
      p.doneHere = p.at; // owner, 2026-12-05: one trail per visit to a state
      log(g, p.name + " conquered " + tr.name + " (+" + tr.difficulty + ").", "glory");
      ev.push({ type: "claim", player: p.id, trail: tr.id, points: tr.difficulty });
      if (g.mode === "expedition") {
        var pr = progress(g, p);
        if (pr.done) {
          g.phase = "over"; g.winner = p.id;
          log(g, p.name + " finishes the expedition: all " + SLOTS + " trails!", "glory");
          ev.push({ type: "win", player: p.id });
          return;
        }
        // nobody can add to their list any more (the trails that would do it are gone): the
        // fullest list wins, points break a tie
        if (!g.players.some(function (o) { return canGain(g, o); })) {
          var rank = g.players.slice().sort(function (a, b) { return progress(g, b).filled - progress(g, a).filled || b.score - a.score || a.id - b.id; });
          g.phase = "over"; g.winner = rank[0].id;
          // Say which tie-break decided it (fix list, 2026-12-20: a tie on the list read as an outright win).
          var top = progress(g, rank[0]).filled, tied = rank.filter(function (o) { return progress(g, o).filled === top; });
          var why = tied.length < 2 ? " wins with the fullest list."
            : rank[0].score > tied[1].score ? " wins: tied for the fullest list, with the most points (" + rank[0].score + ")."
              : " wins: tied for the fullest list and on points, and first in the turn order.";
          log(g, "No trail left can add to anyone's list. " + rank[0].name + why, "glory");
          ev.push({ type: "win", player: rank[0].id });
          return;
        }
      } else if (p.score >= g.targetScore) {
        g.phase = "over"; g.winner = p.id;
        log(g, p.name + " wins with " + p.score + " points!", "glory");
        ev.push({ type: "win", player: p.id });
        return;
      }
    }
    if (left(g) <= 0 && !owed(g, p)) endTurn(g, ev, "out of actions");
  }

  function failAttempt(g, p, a, ev) {
    var n = D.TIRE_D4[p.tire] + (g.t.fx["beadlock-wheels"] ? 4 : 0), dmg = 0, rolls = [];
    for (var i = 0; i < n; i++) { var r = roll(g, 4); rolls.push(r); dmg += r; }
    if (a.bumped) { var bd = a.dice.filter(function (d) { return d.src === "bump"; })[0]; if (bd) dmg += bd.value; }
    if (g.t.fx["roll-cage"]) dmg = Math.ceil(dmg / 2 + (dmg % 2 ? 0.5 : 0)) ;
    var took = takeDamage(g, p, dmg, ev, "failed"), cost = took ? " and took " + took + " damage" : "";
    ev.push({ type: "fail", kind: a.kind, stage: a.stage, trail: a.trailId || null, rolls: rolls });
    if (a.kind === "obstacle") { g.t.obstacleFailed = true; log(g, p.name + " got stuck in " + D.states[p.at].name + cost + ".", "bad"); }
    else log(g, p.name + " failed stage " + (a.stage + 1) + " of " + trailById(a.trailId).name + cost + ".", "bad");
    g.attempt = null;
    endTurn(g, ev, "failed");
  }

  // ---------- movement ----------
  function enterState(g, p, to, ev, dragged) {
    p.at = to; p.doneHere = null; // a new visit: another trail can be run here
    if (p.path) { p.path.push(to); if (p.pathR) p.pathR.push(g.round); if (p.path.length > 400) { p.path.shift(); if (p.pathR) p.pathR.shift(); } }
    ev.push({ type: "move", player: p.id, to: to, dragged: !!dragged });
    var o = g.obstacles[to];
    if (!o) { p.mustClear = false; return; } // (a towed rig dragged on out of an obstacle state is free of it)
    p.mustClear = true;
    if (!o.revealed) {
      o.revealed = true; o.by = p.id;
      var c = draw(g, p);
      ev.push({ type: "reveal", state: to, player: p.id });
      if (c) ev.push({ type: "gear", player: p.id, card: c, why: "exploring" }); // none left when every card is in a hand
      log(g, p.name + " scouted " + D.states[to].name + ": " + D.TERRAIN[o.terrain].name + " " + o.target + ".", "info");
    }
  }

  // ---------- views / helpers ----------
  function moveOptions(g, pid) {
    var p = g.players[pid];
    if (!p.at) return [];
    return D.states[p.at].adj.slice();
  }
  function canMove(g, p) {
    if (p.mustClear) return "Beat this state's obstacle before you leave.";
    if (p.front || p.rear) return lockersOnText(p);
    return null;
  }
  // Names the locker(s) still on, so a player who switched one off sees the other (owner report, 2026-12-07).
  function lockersOnText(p) {
    if (p.front && p.rear) return "Both lockers are on: switch the front and rear lockers off to drive.";
    return "Your " + (p.front ? "front" : "rear") + " locker is still on: switch it off to drive.";
    return null;
  }
  // What a shift costs in actions: one, plus one for each locker that 2H switches off.
  // The sway bar disconnect also comes off in 2H, but free (owner, 2026-12-17).
  function shiftCost(p, to) {
    if (to !== "2H" || p.tc === "2H") return 1;
    return 1 + (p.front ? 1 : 0) + (p.rear ? 1 : 0);
  }
  function engagedNames(p) {
    return p.front && p.rear ? "both lockers" : p.front ? "the front locker" : "the rear locker";
  }
  function disengageText(p, l) {
    var n = shiftCost(p, "2H") - 1;
    return "Disengage " + engagedNames(p) + " first. 2H needs " + (n + 1) + " actions (one per switch, one to shift); you have " + l + ".";
  }
  // Probability that the current setup clears a target (Monte Carlo, no rerolls).
  function odds(g, pid, target, terrain, samples) {
    var p = g.players[pid], spec = poolSpec(g, p, terrain), wins = 0, n = samples || 1500;
    var tmp = { rng: (g.rng ^ 0x5bd1e995) | 0 };
    for (var i = 0; i < n; i++) {
      var s = 0;
      spec.forEach(function (d) { var v = roll(tmp, d.sides); s += v + (p.sway && v % 2 ? 1 : 0); });
      if (g.t && g.t.fx["coilovers"]) s += 4;
      if (!(g.t && g.t.fx["zip-ties"])) s -= p.damage;
      if (s >= target) wins++;
    }
    return wins / n;
  }

  // ---------- the action dispatcher ----------
  function apply(g, act) {
    var ev = [];
    var res = run(g, act, ev);
    if (typeof res === "string") return { ok: false, error: res, events: [] };
    return { ok: true, events: ev };
  }

  function run(g, act, ev) {
    if (g.phase === "over") return "The game is over.";
    if (g.phase === "setup") {
      if (act.type !== "chooseStart") return "Pick a starting state first.";
      var pid = g.setupOrder[g.setupIndex];
      if (act.player != null && act.player !== pid) return "Not your pick.";
      var st = D.states[act.state];
      if (!st) return "Unknown state.";
      if (startStates(g).indexOf(act.state) < 0) return "Start in a state east of the Mississippi.";
      var sp = g.players[pid];
      sp.at = act.state; sp.path = [act.state]; sp.pathR = [0]; sp.doneHere = null;
      log(g, sp.name + " starts in " + st.name + ".");
      ev.push({ type: "start", player: pid, state: act.state });
      // starting in an obstacle state counts as arriving there: reveal it (first one in takes gear) and beat it to leave
      var so = g.obstacles[act.state];
      if (so) {
        sp.mustClear = true;
        if (!so.revealed) {
          so.revealed = true; so.by = sp.id;
          var sc = draw(g, sp);
          ev.push({ type: "reveal", state: act.state, player: sp.id });
          if (sc) ev.push({ type: "gear", player: sp.id, card: sc, why: "exploring" });
          log(g, sp.name + " scouted " + st.name + ": " + D.TERRAIN[so.terrain].name + " " + so.target + ".", "info");
        }
      }
      g.setupIndex++;
      if (g.setupIndex >= g.players.length) { g.phase = "play"; startTurn(g, ev); }
      return;
    }
    var p = cur(g);
    if (act.player != null && act.player !== p.id) return "It's not your turn.";
    var a = g.attempt;

    switch (act.type) {
      case "shift": {
        var to = act.to;
        if (!own(D.TC, to) || to === p.tc) return "Already there.";
        if (left(g) <= 0) return "No actions left.";
        // Owner, 2026-12-17: 2H can't keep the lockers, and switching each one off costs its action as it
        // would by hand. Not enough actions for all of it: switch them off first. The sway bar disconnect
        // comes off too, free; re-engaging it after shifting back to 4H/4L costs the usual action.
        var cost = shiftCost(p, to);
        if (cost > left(g)) return disengageText(p, left(g));
        p.tc = to;
        if (to === "2H") {
          ["front", "rear"].forEach(function (w) { if (p[w]) { p[w] = false; ev.push({ type: "locker", which: w, on: false }); } });
          if (p.sway) { p.sway = false; ev.push({ type: "sway", on: false }); }
          if (cost > 1) ev.push({ type: "disengage", count: cost - 1 });
        }
        g.t.used += cost;
        ev.push({ type: "shift", to: to });
        if (a) sync(g, p, a);
        if (left(g) <= 0 && !a && !owed(g, p)) endTurn(g, ev, "out of actions"); // (a free attempt or Gas Cans moves still owed, as in spend())
        return;
      }
      case "tire": {
        if (!own(D.TIRE_D4, act.to) || act.to === p.tire) return "Already there.";
        if (left(g) <= 0) return "No actions left.";
        p.tire = act.to; ev.push({ type: "tire", to: act.to });
        if (a) sync(g, p, a);
        spend(g, ev); return;
      }
      case "locker": {
        var which = act.which === "rear" ? "rear" : "front";
        if (p.tc === "2H") return "Lockers need 4H or 4L.";
        if (left(g) <= 0) return "No actions left.";
        p[which] = !p[which]; ev.push({ type: "locker", which: which, on: p[which] });
        if (a) sync(g, p, a);
        spend(g, ev); return;
      }
      case "sway": {
        if (p.tc === "2H") return "The sway bar disconnect needs 4H or 4L.";
        if (left(g) <= 0) return "No actions left.";
        p.sway = !p.sway; ev.push({ type: "sway", on: p.sway });
        spend(g, ev); return;
      }
      case "mode": {
        if (!D.MODES.some(function (m) { return m.id === act.to; }) || act.to === p.mode) return "Already there.";
        if (left(g) <= 0) return "No actions left.";
        p.mode = act.to; ev.push({ type: "mode", to: act.to });
        if (a) sync(g, p, a);
        spend(g, ev); return;
      }
      case "repair": {
        if (a) return "Finish the attempt first.";
        if (p.damage <= 0) return "Your rig isn't damaged.";
        if (left(g) <= 0) return "No actions left.";
        var fix = Math.min(D.REPAIR, p.damage); p.damage -= fix;
        ev.push({ type: "repair", amount: fix });
        log(g, p.name + " repaired " + fix + " damage.");
        spend(g, ev); return;
      }
      case "move": {
        if (a) return "Finish the attempt first.";
        var why = canMove(g, p); if (why) return why;
        if (D.states[p.at].adj.indexOf(act.to) < 0) return "You can only drive to a neighbouring state.";
        var free = g.t.fx["gas-cans"] && g.t.freeMoves < 3;
        if (!free && left(g) <= 0) return "No actions left.";
        var mates = [];
        if (g.tether) { var other = g.tether.a === p.id ? g.tether.b : g.tether.a; if (g.tether.a === p.id || g.tether.b === p.id) mates.push(g.players[other]); }
        log(g, p.name + " drove to " + D.states[act.to].name + ".", "move");
        enterState(g, p, act.to, ev, false);
        mates.forEach(function (m) { enterState(g, m, act.to, ev, true); log(g, m.name + " was dragged along by the tow strap."); });
        if (free) g.t.freeMoves++; else g.t.used++;
        if (left(g) <= 0 && !owed(g, p)) endTurn(g, ev, "out of actions"); // (one free obstacle attempt, or Gas Cans moves, still allowed)
        return;
      }
      case "attemptObstacle": {
        if (a) return "Already rolling.";
        if (!p.mustClear) return "Nothing to clear here.";
        if (g.t.obstacleFailed) return "You already failed it this turn. Try again next turn.";
        g.attempt = { kind: "obstacle", stage: 0, nextId: 1 };
        beginStage(g, p, g.attempt);
        ev.push({ type: "attempt", kind: "obstacle" });
        return;
      }
      case "attemptTrail": {
        if (a) return "Already rolling.";
        if (p.mustClear) return "Clear this state's obstacle first.";
        var tr = trailById(act.trail);
        if (!tr || tr.state !== p.at) return "That trail isn't here.";
        if (g.claimed[tr.id] != null) return "That trail has already been claimed.";
        var owner = reservedFor(g, tr.id);
        if (owner != null && owner !== p.id) return "That trail is on " + g.players[owner].name + "'s list: only they can claim it.";
        if (p.doneHere === p.at) return "One trail per visit: leave " + D.states[p.at].name + " and come back to run another.";
        if (left(g) <= 0) return "No actions left.";
        g.t.used++;
        g.attempt = { kind: "trail", trailId: tr.id, stage: 0, nextId: 1 };
        beginStage(g, p, g.attempt);
        ev.push({ type: "attempt", kind: "trail", trail: tr.id });
        return;
      }
      case "reroll": {
        if (!a) return "Nothing to reroll.";
        if (a.rerolls >= rerollAllowance(g, p)) return "No rerolls left on this stage (4H gives 1 per stage, 4L gives 2, a Re-Gear Kit adds 2).";
        var ids = Array.isArray(act.dice) ? act.dice : [];
        // Only dice in this roll that can be rerolled (not the bump die): naming none spends no reroll.
        if (!a.dice.some(function (d) { return ids.indexOf(d.id) >= 0 && d.src !== "bump"; })) return "Pick the dice to reroll.";
        a.dice.forEach(function (d) { d.fresh = false; });
        a.dice.forEach(function (d) { if (ids.indexOf(d.id) >= 0 && d.src !== "bump") { d.value = roll(g, d.sides); d.fresh = true; } });
        a.rerolls++;
        ev.push({ type: "reroll", dice: ids });
        return;
      }
      case "bump": {
        if (!a) return "Nothing to bump.";
        if (a.bumped) return "You already bumped it on this one.";
        // Free: a bump costs no action (owner, 2026-12-07).
        a.dice.forEach(function (d) { d.fresh = false; });
        newDie(g, a, "bump", 8); a.bumped = true;
        ev.push({ type: "bump" });
        return;
      }
      case "commit": {
        if (!a) return "Nothing to commit.";
        var tot = total(g, p, a);
        if (tot >= a.target) { passStage(g, p, a, ev, tot - a.target, false); return; }
        var save = act.save;
        if (save && p.gear.indexOf(save) >= 0 && D.gear[save].when === "fail") {
          discardCard(g, p, save); ev.push({ type: "play", card: save });
          if (save === "winch") { log(g, p.name + " winched through."); passStage(g, p, a, ev, 99, true); return; }
          // shovel: reattempt with a fresh roll, no failure
          log(g, p.name + " dug out and tries again.");
          beginStage(g, p, a); ev.push({ type: "shovel" }); return;
        }
        failAttempt(g, p, a, ev); return;
      }
      case "play": {
        var id = act.card;
        if (p.gear.indexOf(id) < 0) return "You don't have that card.";
        var card = D.gear[id];
        if (card.when === "fail") return "That card is played when you would fail.";
        if (g.t && g.t.fx[id]) return "That card is already working this turn.";
        if (id === "spare-tire") { if (!p.damage) return "Your rig isn't damaged."; var r = Math.min(10, p.damage); p.damage -= r; ev.push({ type: "repair", amount: r }); }
        else if (id === "v8-swap") { g.t.bonus += 2; }
        else if (id === "gas-cans") { g.t.fx[id] = true; }
        else if (id === "drone-survey") {
          var picks = (Array.isArray(act.states) ? act.states : []).filter(function (s) { return own(g.obstacles, s) && !g.obstacles[s].revealed; }).filter(function (s, i, l) { return l.indexOf(s) === i; }).slice(0, 3);
          if (!picks.length) return "Pick up to 3 hidden obstacles to scout.";
          picks.forEach(function (s) { p.peeked[s] = { terrain: g.obstacles[s].terrain, target: g.obstacles[s].target }; });
          ev.push({ type: "peek", states: picks });
        } else if (id === "rooftop-tent") {
          var opp = seatAt(g, act.target);
          if (!opp || opp.id === p.id) return "Pick an opponent.";
          var take = act.take;
          if (opp.gear.indexOf(take) < 0) return "They don't have that card.";
          opp.gear.splice(opp.gear.indexOf(take), 1);
          p.gear.splice(p.gear.indexOf(id), 1); p.gear.push(take);
          g.discard.push(id); draw(g, opp);
          ev.push({ type: "trade", from: opp.id, card: take });
          log(g, p.name + " traded a rooftop tent for " + opp.name + "'s " + D.gear[take].name + ".");
          return;
        } else if (id === "tow-strap") {
          var o2 = seatAt(g, act.target);
          if (!o2 || o2.id === p.id || o2.at !== p.at) return "Tow strap needs an opponent in your state.";
          g.tether = { a: p.id, b: o2.id, owner: p.id };
          ev.push({ type: "tether", a: p.id, b: o2.id });
          log(g, p.name + " strapped onto " + o2.name + ".");
        } else {
          if (card.when === "attempt" || card.when === "any") g.t.fx[id] = true;
        }
        discardCard(g, p, id);
        ev.push({ type: "play", card: id });
        if (a) sync(g, p, a);
        if (id !== "rooftop-tent" && id !== "tow-strap" && id !== "drone-survey") log(g, p.name + " used " + card.name + ".");
        return;
      }
      case "endTurn": {
        if (a) return "Finish the attempt first.";
        endTurn(g, ev, "ended"); return;
      }
    }
    return "Unknown action.";
  }
  function discardCard(g, p, id) { p.gear.splice(p.gear.indexOf(id), 1); g.discard.push(id); }

  return {
    create: create, apply: apply, poolSpec: poolSpec, total: total, odds: odds, moveOptions: moveOptions, canMove: canMove,
    left: function (g) { return g.t ? left(g) : 0; }, limit: function (g) { return g.t ? limit(g, cur(g)) : 0; },
    rerollsLeft: function (g) { return g.attempt ? rerollAllowance(g, cur(g)) - g.attempt.rerolls : 0; },
    shiftCost: shiftCost, dieValue: dieValue, trailById: trailById, current: cur, data: D, _roll: roll,
    BANDS: BANDS, SLOTS: SLOTS, bandOf: bandOf, progress: progress, reservedFor: reservedFor, canGain: canGain, startStates: startStates, hops: hops
  };
});
