/* Mud, Steel & Glory: app controller (screens, map, turn flow, pass & play).
   The rules live in engine.js; this file only draws and calls MSGEngine.apply(). */
(function () {
  "use strict";
  var D = window.MSGData, E = window.MSGEngine, M = window.MSGMap;
  var SAVE_KEY = "msg-game-v1";
  var SVGNS = "http://www.w3.org/2000/svg";
  var g = null;            // current game
  var ui = { sel: null, lastTurn: null, handoffFor: null, setup: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) n.append(c); });
    return n;
  }
  function sv(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function rig(id) { return D.rigs.filter(function (r) { return r.id === id; })[0] || D.rigs[0]; }
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  // ---------- persistence ----------
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(g)); } catch (e) { /* storage full or blocked */ } }
  function load() { try { var s = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }

  // ---------- screens ----------
  function show(name) {
    $$(".screen").forEach(function (s) { s.hidden = s.dataset.screen !== name; });
    window.scrollTo(0, 0);
  }

  // ---------- home ----------
  function initHome() {
    var box = $("#home-rigs"), picks = D.rigs.slice(), i = 0;
    var imgs = [0, 1].map(function () { var im = el("img", { alt: "" }); box.append(im); return im; });
    function next() {
      var a = imgs[i % 2], b = imgs[(i + 1) % 2];
      a.src = picks[i % picks.length].art; a.style.opacity = 1; a.style.transform = "scale(1.04)";
      b.style.opacity = 0; b.style.transform = "scale(1)";
      i++;
    }
    next();
    if (!reduced) setInterval(next, 4200);
    $("#btn-new").addEventListener("click", function () { openSetup(); });
    $("#btn-continue").addEventListener("click", function () { g = load(); if (g) enterGame(); });
    $("#btn-howto").addEventListener("click", howTo);
    $("#btn-continue").hidden = !load();
    // Shared MJ Games sign-in.
    try {
      var saved = JSON.parse(localStorage.getItem("naval-warfare-auth") || "null");
      if (saved && typeof saved.username === "string" && saved.username) {
        var line = $("#account-line"); line.textContent = "Signed in as ";
        line.append(el("b", { text: saved.username }), ". One MJ Games account for every game.");
      }
    } catch (e) { /* ignore */ }
  }

  function howTo() {
    openSheet("How to play", "The short version", [
      el("p", { text: "Drive your rig around the US map and run real off-road trails. Each trail has stages; beat each stage's number with your dice, in order. Finish a trail first and you claim it: its difficulty is your score." }),
      el("p", { text: "Your rig sets your dice: the rig rolls a d10; tire pressure adds d4s (air down for more, but failures hurt more); each locker adds a d20; terrain response adds a d6 in Auto or a d12 when matched to the stage's terrain." }),
      el("p", { text: "The transfer case sets your actions: 2H = 6 actions, 4H = 4 and one reroll, 4L = 2 and two rerolls. Lockers and the sway bar need 4WD, and you can't drive to another state with a locker on." }),
      el("p", { text: "States without trails hide an obstacle. Entering one traps you until you beat it, but the first explorer gets a gear card, and beating a red (30+) obstacle gives another. Damage subtracts from every roll until you repair." })
    ]);
  }

  // ---------- setup ----------
  function openSetup() {
    ui.setup = { count: 2, seats: [0, 1, 2, 3].map(function (i) { return { name: "Driver " + (i + 1), rig: D.rigs[[6, 7, 1, 3][i]].id }; }) };
    renderSetup();
    show("setup");
  }
  function renderSetup() {
    var s = ui.setup;
    $$(".setup-count .chip").forEach(function (c) {
      c.setAttribute("role", "radio");
      c.setAttribute("aria-checked", String(Number(c.dataset.count) === s.count));
    });
    $("#target-score").value = s.target || (s.count <= 2 ? 30 : 25);
    var box = $("#seats"); box.textContent = "";
    for (var i = 0; i < s.count; i++) (function (i) {
      var seat = s.seats[i];
      var row = el("div", { class: "rig-row", role: "group", "aria-label": "Rig for driver " + (i + 1) });
      D.rigs.forEach(function (r) {
        var b = el("button", { class: "rig-pick", "aria-pressed": String(seat.rig === r.id), onclick: function () { seat.rig = r.id; renderSetup(); } },
          [el("img", { src: r.art, alt: "", loading: "lazy" }), el("span", { text: r.name })]);
        row.append(b);
      });
      var input = el("input", { type: "text", value: seat.name, maxlength: "16", "aria-label": "Driver " + (i + 1) + " name", oninput: function (e) { seat.name = e.target.value; } });
      box.append(el("div", { class: "seat" }, [
        el("div", { class: "seat-top" }, [el("i", { class: "seat-dot", style: "background:" + D.COLORS[i] }), input]),
        row
      ]));
      setTimeout(function () { var on = row.querySelector('[aria-pressed="true"]'); if (on) row.scrollLeft = on.offsetLeft - 8; }, 0);
    })(i);
  }
  function initSetup() {
    $$("[data-back]").forEach(function (b) { b.addEventListener("click", function () { show("home"); }); });
    $$(".setup-count .chip").forEach(function (c) {
      c.addEventListener("click", function () { ui.setup.count = Number(c.dataset.count); ui.setup.target = null; renderSetup(); });
    });
    $("#target-score").addEventListener("change", function (e) { ui.setup.target = Math.max(10, Math.min(80, Number(e.target.value) || 30)); });
    $("#btn-start").addEventListener("click", function () {
      var s = ui.setup;
      g = E.create({
        targetScore: Number($("#target-score").value) || undefined,
        players: s.seats.slice(0, s.count).map(function (p, i) { return { name: (p.name || "").trim() || "Driver " + (i + 1), rig: p.rig }; })
      });
      save();
      enterGame();
    });
  }

  // ---------- game ----------
  function enterGame() {
    show("game");
    buildMap();
    ui.lastTurn = null;
    refresh();
  }

  function act(a) {
    var before = g.turn, phaseBefore = g.phase;
    var r = E.apply(g, a);
    if (!r.ok) { toast(r.error); return r; }
    announce(r.events);
    save();
    refresh();
    if (g.phase === "play" && (g.turn !== before || phaseBefore === "setup")) maybeHandoff();
    return r;
  }

  function announce(events) {
    events.forEach(function (e) {
      var p = e.player != null ? g.players[e.player] : null;
      if (e.type === "gear") toast((p ? p.name : "") + " found gear: " + D.gear[e.card].name + " (" + e.why + ")");
      if (e.type === "reveal") pulseState(e.state);
      if (e.type === "claim") toast(p.name + " claimed " + E.trailById(e.trail).name + "! +" + e.points);
      if (e.type === "damage") toast((p ? p.name : "") + " took " + e.amount + " damage (" + e.why + ")");
      if (e.type === "win") setTimeout(winScreen, 400);
    });
  }

  // ---------- pass & play hand-off ----------
  function maybeHandoff() {
    if (g.players.length < 2 || g.phase !== "play") return;
    var p = E.current(g);
    var box = $("#handoff");
    box.textContent = "";
    box.append(el("div", {}, [
      el("img", { src: rig(p.rig).art, alt: "" }),
      el("h2", { text: p.name + ", you're up" }),
      el("p", { text: "Pass the device. Round " + g.round + " · " + p.score + " / " + g.targetScore + " points" }),
      el("button", { class: "key key-amber", text: "Start my turn", onclick: function () { box.hidden = true; refresh(); } })
    ]));
    box.hidden = false;
    var b = box.querySelector("button"); if (b) b.focus();
  }

  // ---------- map ----------
  var map = {};
  function hueFor(k, kind) {
    var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 997;
    var j = (h % 9) - 4;
    return kind === "trail" ? "hsl(" + (36 + j) + ", " + (48 + j) + "%, " + (72 + (h % 5)) + "%)"
                            : "hsl(" + (110 + j * 4) + ", " + (16 + (h % 6)) + "%, " + (70 + (h % 5)) + "%)";
  }
  function buildMap() {
    var svg = $("#map");
    svg.textContent = "";
    svg.setAttribute("viewBox", "0 0 " + M.w + " " + M.h);
    var fills = sv("g", { filter: "url(#wc-edge)" });
    var wash = sv("rect", { x: 0, y: 0, width: M.w, height: M.h, filter: "url(#wc-wash)", "pointer-events": "none", opacity: "0.9", style: "mix-blend-mode:multiply" });
    var hits = sv("g", {}), labels = sv("g", { "pointer-events": "none" }), marks = sv("g", {}), toks = sv("g", { "pointer-events": "none" });
    map.states = {};
    Object.keys(M.states).forEach(function (k) {
      var s = M.states[k], kind = D.states[k].kind;
      var f = sv("path", { d: s.d, fill: hueFor(k, kind) });
      fills.append(f);
      var grp = sv("g", { class: "st", "data-st": k, tabindex: "0", role: "button", "aria-label": D.states[k].name });
      grp.append(sv("path", { class: "fill", d: s.d, fill: "transparent" }));
      grp.addEventListener("click", function () { tapState(k); });
      grp.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapState(k); } });
      hits.append(grp);
      map.states[k] = { fill: f, grp: grp };
      if (s.r > 14) {
        var t = sv("text", { class: "st-label", x: s.x, y: s.y + (s.r > 22 ? 18 : 13), "text-anchor": "middle" });
        t.textContent = k; labels.append(t);
      }
    });
    svg.append(sv("rect", { x: 0, y: 0, width: M.w, height: M.h, fill: "#e9dcc0" }), fills, wash, hits, labels, marks, toks);
    map.marks = marks; map.toks = toks; map.strap = null;
  }
  function pulseState(k) {
    var s = map.states[k]; if (!s || reduced) return;
    s.grp.animate([{ filter: "brightness(1.4)" }, { filter: "brightness(1)" }], { duration: 900 });
  }

  function renderMap() {
    var me = g.phase === "play" ? E.current(g) : null;
    var reach = {};
    if (me && !g.attempt && !E.canMove(g, me)) E.moveOptions(g, me.id).forEach(function (k) { reach[k] = true; });
    Object.keys(map.states).forEach(function (k) {
      var grp = map.states[k].grp;
      grp.classList.toggle("reach", !!reach[k]);
      grp.classList.toggle("sel", ui.sel === k);
      if (g.phase === "setup") grp.classList.toggle("reach", D.states[k].kind === "trail");
    });
    // pins and tiles
    var marks = map.marks; marks.textContent = "";
    Object.keys(M.states).forEach(function (k) {
      var s = M.states[k], st = D.states[k];
      if (st.kind === "trail") {
        var open = st.trails.filter(function (t) { return g.claimed[t] == null; }).length;
        var pin = sv("g", { class: "pin" + (open ? "" : " done"), transform: "translate(" + s.x + "," + (s.y - 2) + ")", "pointer-events": "none" });
        pin.append(sv("circle", { class: "o", r: 9 }));
        var tx = sv("text", {}); tx.textContent = open ? String(open) : "✓"; pin.append(tx);
        marks.append(pin);
      } else {
        var o = g.obstacles[k], peek = me && me.peeked[k];
        var shown = o.revealed ? o : peek || null;
        var cls = "tile" + (shown ? "" : " hidden") + (shown && shown.target >= 30 ? " red" : "") + (!o.revealed && peek ? " peek" : "");
        var tile = sv("g", { class: cls, transform: "translate(" + s.x + "," + (s.y - 2) + ") rotate(-6)", "pointer-events": "none" });
        tile.append(sv("rect", { x: -13, y: -9, width: 26, height: 18, rx: 3, fill: shown ? terrainFill(shown.terrain) : "#6b5a44" }));
        var t2 = sv("text", {}); t2.textContent = shown ? shown.target : "?"; tile.append(t2);
        marks.append(tile);
      }
    });
    // tokens
    var toks = map.toks; toks.textContent = "";
    var byState = {};
    g.players.forEach(function (p) { if (p.at) (byState[p.at] = byState[p.at] || []).push(p); });
    var pos = {};
    Object.keys(byState).forEach(function (k) {
      var s = M.states[k], list = byState[k];
      list.forEach(function (p, i) {
        var dx = (i - (list.length - 1) / 2) * 15, x = s.x + dx + 14, y = s.y - 16;
        pos[p.id] = [x, y];
        var t = sv("g", { class: "token" + (me && p.id === me.id ? " me" : ""), transform: "translate(" + x + "," + y + ")" });
        t.append(sv("circle", { r: 8.5, fill: p.color }));
        var lt = sv("text", {}); lt.textContent = p.name.slice(0, 1).toUpperCase(); t.append(lt);
        toks.append(t);
      });
    });
    if (g.tether && pos[g.tether.a] && pos[g.tether.b]) {
      var a = pos[g.tether.a], b = pos[g.tether.b];
      toks.prepend(sv("path", { class: "strap", d: "M" + a[0] + " " + a[1] + " L" + b[0] + " " + b[1] }));
    }
    // hint
    var hint = "";
    if (g.phase === "setup") hint = g.players[g.setupOrder[g.setupIndex]].name + ": tap a state with trails to start";
    else if (me && me.mustClear) hint = "Beat " + D.states[me.at].name + "'s obstacle to move on";
    else if (me && (me.front || me.rear)) hint = "Lockers on: disengage them to drive";
    else if (me) hint = "Tap a glowing state to drive there";
    $("#map-hint").textContent = hint;
  }
  function terrainFill(t) { return { S: "#ecd391", W: "#a9cbe0", N: "#eef4f7", M: "#9a7051", R: "#b9b2aa", P: "#e9e1d0" }[t]; }

  function tapState(k) {
    ui.sel = k; renderMap();
    var st = D.states[k], me = g.phase === "play" ? E.current(g) : null;
    var kids = [];
    if (g.phase === "setup") {
      if (st.kind === "trail") kids.push(el("button", { class: "key key-amber", text: "Start here", onclick: function () { closeSheet(); act({ type: "chooseStart", state: k }); } }));
      else kids.push(el("p", { text: "Start in a state with trails. This one hides an obstacle." }));
    } else if (me && me.at !== k && E.moveOptions(g, me.id).indexOf(k) >= 0) {
      var why = E.canMove(g, me);
      var free = g.t.fx["gas-cans"] && g.t.freeMoves < 3;
      kids.push(el("button", { class: "key key-amber", disabled: why || (!free && E.left(g) <= 0) ? "" : null,
        text: st.kind === "obstacle" ? "Drive in (obstacle!)" : "Drive here" + (free ? " (free)" : ""),
        onclick: function () { closeSheet(); act({ type: "move", to: k }); } }));
      if (why) kids.push(el("p", { class: "sub", text: why }));
    }
    if (st.kind === "trail") kids.push(trailList(k, me));
    else {
      var o = g.obstacles[k], peek = me && me.peeked[k];
      if (o.revealed) kids.push(el("p", { text: "Obstacle: " + D.TERRAIN[o.terrain].name + " " + o.target + (o.target >= 30 ? ". Red: beat it for a gear card." : ".") }));
      else if (peek) kids.push(el("p", { text: "Your drone saw: " + D.TERRAIN[peek.terrain].name + " " + peek.target + "." }));
      else kids.push(el("p", { text: "A hidden obstacle. The first driver in scouts it and takes a gear card, but must beat it to leave." }));
    }
    var here = g.players.filter(function (p) { return p.at === k; }).map(function (p) { return p.name; });
    openSheet(st.name, (st.kind === "trail" ? st.trails.length + " trail" + (st.trails.length > 1 ? "s" : "") : "Obstacle state") + (here.length ? " · Here: " + here.join(", ") : ""), kids, function () { ui.sel = null; renderMap(); });
  }

  function stageChips(stages) {
    return el("div", { class: "stages" }, stages.map(function (s) {
      return el("span", { class: "stg t-" + s.terrain, title: D.TERRAIN[s.terrain].name }, [s.terrain === "P" ? "" : D.TERRAIN[s.terrain].icon + " ", String(s.target)]);
    }));
  }
  function trailList(k, me) {
    var ul = el("ul", { class: "trail-list" });
    D.states[k].trails.forEach(function (id) {
      var t = E.trailById(id), by = g.claimed[id];
      var li = el("li", { class: "trail" }, [
        el("div", { class: "trail-head" }, [el("span", { class: "trail-name", text: t.name }), el("span", { class: "diff", text: t.difficulty + " pts" })]),
        stageChips(t.stages)
      ]);
      if (by != null) li.append(el("p", { class: "claimed", text: "Claimed by " + g.players[by].name }));
      else if (me && me.at === k && !me.mustClear && !g.attempt) {
        li.append(el("button", { class: "key key-rust", disabled: E.left(g) <= 0 ? "" : null, text: "Run this trail (1 action)",
          onclick: function () { closeSheet(); act({ type: "attemptTrail", trail: id }); } }));
      }
      ul.append(li);
    });
    return ul;
  }

  // ---------- side panel ----------
  function renderScores() {
    var box = $("#scores"); box.textContent = "";
    g.players.forEach(function (p) {
      box.append(el("span", { class: "score" + (g.phase === "play" && p.id === g.turn ? " on" : "") }, [el("i", { style: "background:" + p.color }), p.name + " " + p.score]));
    });
  }

  function renderSide() {
    var side = $("#side"); side.textContent = "";
    if (g.phase === "setup") {
      var who = g.players[g.setupOrder[g.setupIndex]];
      side.append(el("div", { class: "card" }, [el("h3", { text: "Choose starting states" }), el("p", { text: who.name + " picks next. Tap a state with trails on the map. The last driver in turn order picks first." })]));
      return;
    }
    if (g.phase === "over") { side.append(el("div", { class: "card" }, [el("h3", { text: g.players[g.winner].name + " wins!" }), el("button", { class: "key key-amber", text: "New game", onclick: function () { clearSave(); openSetup(); } })])); return; }
    var p = E.current(g), lim = E.limit(g), left = E.left(g);
    var lamps = el("div", { class: "lamps", "aria-label": left + " of " + lim + " actions left" });
    for (var i = 0; i < 8; i++) {
      if (i >= lim && i >= 6) continue;
      lamps.append(el("i", { class: "lamp" + (i < left ? " on" : "") + (i >= lim ? " gone" : "") }));
    }
    side.append(el("div", { class: "card turn-card" }, [
      el("img", { src: rig(p.rig).art, alt: rig(p.rig).name }),
      el("div", {}, [
        el("div", { class: "who", text: p.name }),
        el("div", { class: "meta", text: rig(p.rig).name + " · " + D.states[p.at].name + " · damage " + p.damage }),
        lamps
      ])
    ]));
    side.append(dashCard(p));
    if (g.attempt) side.append(attemptPanel(p));
    else side.append(hereCard(p));
    side.append(gearCard(p));
    var log = el("ul", { class: "log" });
    g.log.slice(-14).reverse().forEach(function (l) { log.append(el("li", { class: l.kind, text: l.text })); });
    side.append(el("div", { class: "card" }, [el("h3", { text: "Trail log" }), log]));
  }

  function seg(label, opts, cur, fn) {
    return el("div", { class: "row", role: "group", "aria-label": label }, [el("span", { class: "meta", style: "flex:0 0 100%;font-family:var(--mono);font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)", text: label })].concat(
      opts.map(function (o) { return el("button", { class: "key key-small" + (o[0] === cur ? " key-amber" : ""), "aria-pressed": String(o[0] === cur), text: o[1], onclick: function () { if (o[0] !== cur) fn(o[0]); } }); })));
  }
  // The live rig dashboard (js/dashboard.js). One instance, moved between renders so its
  // animations survive refreshes.
  var dash = null;
  function dashCard(p) {
    if (!dash) dash = window.MSGDash.create(function (a) { return act(a); });
    dash.update(g, p);
    var tools = el("div", { class: "dash-tools" }, [
      el("button", { class: "key key-small", text: "Buttons", title: "Show plain buttons for the rig controls", onclick: function () { ui.plain = !ui.plain; refresh(); } })
    ]);
    var kids = [dash.el, tools];
    if (ui.plain) kids.push(rigPanel(p));
    return el("div", { class: "dash-card" }, kids);
  }
  // Plain buttons for the same controls (accessibility / preference).
  function rigPanel(p) {
    var four = p.tc !== "2H";
    return el("div", { class: "card", id: "rig-panel" }, [
      el("h3", { text: "Rig" }),
      seg("Transfer case", [["2H", "2H"], ["4H", "4H"], ["4L", "4L"]], p.tc, function (v) { act({ type: "shift", to: v }); }),
      seg("Tire pressure", [["H", "High"], ["M", "Med"], ["L", "Low"]], p.tire, function (v) { act({ type: "tire", to: v }); }),
      el("div", { class: "row", style: "margin-top:6px" }, [
        el("button", { class: "key key-small" + (p.front ? " key-amber" : ""), disabled: four ? null : "", text: "Front lock", onclick: function () { act({ type: "locker", which: "front" }); } }),
        el("button", { class: "key key-small" + (p.rear ? " key-amber" : ""), disabled: four ? null : "", text: "Rear lock", onclick: function () { act({ type: "locker", which: "rear" }); } }),
        el("button", { class: "key key-small" + (p.sway ? " key-amber" : ""), disabled: four ? null : "", text: "Sway bar", onclick: function () { act({ type: "sway" }); } })
      ]),
      seg("Terrain response", D.MODES.map(function (m) { return [m.id, m.name]; }), p.mode, function (v) { act({ type: "mode", to: v }); })
    ]);
  }

  function hereCard(p) {
    var kids = [el("h3", { text: D.states[p.at].name })];
    if (p.mustClear) {
      var o = g.obstacles[p.at];
      kids.push(el("p", { text: "Obstacle: " + D.TERRAIN[o.terrain].name + " " + o.target + ". Set up, then attempt it (free)." }));
      kids.push(el("button", { class: "key key-rust", disabled: g.t.obstacleFailed ? "" : null, text: g.t.obstacleFailed ? "Try again next turn" : "Attempt the obstacle", onclick: function () { act({ type: "attemptObstacle" }); } }));
    } else if (D.states[p.at].kind === "trail") kids.push(trailList(p.at, p));
    else kids.push(el("p", { text: "Obstacle cleared. You're free to drive on." }));
    kids.push(el("div", { class: "row", style: "margin-top:10px" }, [
      el("button", { class: "key", disabled: p.damage && E.left(g) > 0 ? null : "", text: "Repair (−4)", onclick: function () { act({ type: "repair" }); } }),
      el("button", { class: "key key-amber", text: "End turn", onclick: function () { act({ type: "endTurn" }); } })
    ]));
    return el("div", { class: "card" }, kids);
  }

  // Basic dice view (the full dice tray replaces this in chunk 4).
  function attemptPanel(p) {
    var a = g.attempt, tot = E.total(g, p, a), held = ui.held || (ui.held = {});
    var title = a.kind === "trail" ? E.trailById(a.trailId).name + " · stage " + (a.stage + 1) + "/" + E.trailById(a.trailId).stages.length : "Obstacle";
    var dice = el("div", { class: "row" }, a.dice.map(function (d) {
      return el("button", { class: "key key-small" + (held[d.id] ? " key-amber" : ""), "aria-pressed": String(!!held[d.id]), title: d.src,
        text: "d" + d.sides + ": " + E.dieValue(p, d), onclick: function () { held[d.id] = !held[d.id]; renderSide(); } });
    }));
    var short = tot < a.target, saves = p.gear.filter(function (c) { return D.gear[c].when === "fail"; });
    var kids = [
      el("h3", { text: title }),
      el("p", { text: "Target " + a.target + " · " + D.TERRAIN[a.terrain].name + " · Your total " + tot + (p.damage && !g.t.fx["zip-ties"] ? " (after −" + p.damage + " damage)" : "") }),
      el("p", { class: "sub", text: "Tap dice to pick them, then reroll. " + E.rerollsLeft(g) + " reroll(s) left." }),
      dice,
      el("div", { class: "row", style: "margin-top:8px" }, [
        el("button", { class: "key", disabled: E.rerollsLeft(g) > 0 ? null : "", text: "Reroll picked", onclick: function () {
          var ids = Object.keys(held).filter(function (k) { return held[k]; }).map(Number); ui.held = {}; act({ type: "reroll", dice: ids }); } }),
        el("button", { class: "key", disabled: !a.bumped && E.left(g) > 0 ? null : "", text: "Bump it (d8)", onclick: function () { act({ type: "bump" }); } }),
        el("button", { class: "key " + (short ? "key-rust" : "key-amber"), text: short ? "Go anyway" : "Go!", onclick: function () {
          ui.held = {};
          if (short && saves.length) return savePrompt(saves);
          act({ type: "commit" }); } })
      ])
    ];
    return el("div", { class: "card" }, kids);
  }
  function savePrompt(saves) {
    openSheet("You're coming up short", "Use recovery gear?", saves.map(function (c) {
      return el("button", { class: "key key-amber", text: "Use " + D.gear[c].name, onclick: function () { closeSheet(); act({ type: "commit", save: c }); } });
    }).concat([el("button", { class: "key", text: "No, take the failure", onclick: function () { closeSheet(); act({ type: "commit" }); } })]));
  }

  // Basic gear list (the fanned hand replaces this in chunk 5).
  function gearCard(p) {
    var list = el("div", { class: "row" });
    p.gear.forEach(function (id) {
      var c = D.gear[id];
      list.append(el("button", { class: "key key-small", title: c.text, text: c.name, onclick: function () { gearSheet(id); } }));
    });
    return el("div", { class: "card" }, [el("h3", { text: "Gear (" + p.gear.length + ")" }), p.gear.length ? list : el("p", { text: "No gear. Explore obstacle states to find some." })]);
  }
  function gearSheet(id) {
    var c = D.gear[id], p = E.current(g), kids = [el("img", { src: c.art, alt: "", style: "width:100%;border-radius:8px;margin-bottom:8px" }), el("p", { text: c.text })];
    if (c.when === "fail") kids.push(el("p", { class: "sub", text: "This one is offered automatically when you would fail." }));
    else if (id === "drone-survey") {
      var hidden = Object.keys(g.obstacles).filter(function (k) { return !g.obstacles[k].revealed && !p.peeked[k]; });
      var pick = {};
      var row = el("div", { class: "row" }, hidden.map(function (k) {
        return el("button", { class: "chip", "aria-checked": "false", role: "checkbox", text: k, onclick: function (e) {
          if (!pick[k] && Object.keys(pick).length >= 3) return; pick[k] = !pick[k]; if (!pick[k]) delete pick[k]; e.target.setAttribute("aria-checked", String(!!pick[k])); } });
      }));
      kids.push(el("p", { class: "sub", text: "Pick up to 3 hidden states:" }), row,
        el("button", { class: "key key-amber", style: "margin-top:10px", text: "Fly the drone", onclick: function () { closeSheet(); act({ type: "play", card: id, states: Object.keys(pick) }); } }));
    } else if (id === "rooftop-tent") {
      g.players.forEach(function (o) {
        if (o.id === p.id) return;
        o.gear.forEach(function (gid) { kids.push(el("button", { class: "key key-small", text: "Take " + o.name + "'s " + D.gear[gid].name, onclick: function () { closeSheet(); act({ type: "play", card: id, target: o.id, take: gid }); } })); });
      });
    } else if (id === "tow-strap") {
      g.players.forEach(function (o) {
        if (o.id !== p.id && o.at === p.at) kids.push(el("button", { class: "key key-amber", text: "Strap onto " + o.name, onclick: function () { closeSheet(); act({ type: "play", card: id, target: o.id }); } }));
      });
      if (kids.length === 2) kids.push(el("p", { class: "sub", text: "No opponent in your state." }));
    } else kids.push(el("button", { class: "key key-amber", text: "Use it", onclick: function () { closeSheet(); act({ type: "play", card: id }); } }));
    openSheet(c.name, "Gear · free to use", kids);
  }

  function winScreen() {
    var w = g.players[g.winner];
    openSheet(w.name + " wins!", "First to " + g.targetScore + " points", [
      el("img", { src: rig(w.rig).art, alt: "", style: "width:100%;border-radius:10px" }),
      el("p", { text: w.name + " claimed " + w.badges.length + " trail" + (w.badges.length === 1 ? "" : "s") + " for " + w.score + " points." }),
      el("button", { class: "key key-amber", text: "Play again", onclick: function () { closeSheet(); clearSave(); openSetup(); } })
    ]);
  }

  function refresh() {
    if (!g) return;
    renderScores(); renderMap(); renderSide();
  }

  // ---------- sheets ----------
  var onSheetClose = null;
  function openSheet(title, sub, kids, onClose) {
    var sh = $("#sheet"); sh.textContent = "";
    sh.append(el("button", { class: "key key-small close", text: "Close", onclick: closeSheet }), el("h2", { text: title }), el("p", { class: "sub", text: sub || "" }));
    var body = el("div", { style: "display:grid;gap:10px" }); kids.forEach(function (k) { body.append(k); }); sh.append(body);
    sh.setAttribute("aria-label", title);
    sh.hidden = false; $("#scrim").hidden = false;
    onSheetClose = onClose || null;
    var f = sh.querySelector(".key-amber, .key-rust") || sh.querySelector(".close"); if (f) f.focus();
  }
  function closeSheet() {
    $("#sheet").hidden = true; $("#scrim").hidden = true;
    var f = onSheetClose; onSheetClose = null; if (f) f();
  }

  function initGame() {
    $("#scrim").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#sheet").hidden) closeSheet(); });
    $("#btn-menu").addEventListener("click", function () {
      openSheet("Menu", "", [
        el("button", { class: "key", text: "How to play", onclick: function () { closeSheet(); howTo(); } }),
        el("button", { class: "key", text: (localStorage.getItem("msg-mute") === "1" ? "Sound: off" : "Sound: on"), onclick: function () { try { localStorage.setItem("msg-mute", localStorage.getItem("msg-mute") === "1" ? "0" : "1"); } catch (e) { /* ignore */ } closeSheet(); } }),
        el("button", { class: "key", text: "Home", onclick: function () { closeSheet(); $("#btn-continue").hidden = !load(); show("home"); } }),
        el("button", { class: "key key-rust", text: "Abandon this game", onclick: function () { closeSheet(); clearSave(); g = null; $("#btn-continue").hidden = true; show("home"); } })
      ]);
    });
  }

  initHome(); initSetup(); initGame();
  // Test hook (?hook=1), like Naval Warfare's harness.
  if (/[?&]hook=1/.test(location.search)) window.__msg = { get g() { return g; }, act: act, E: E, D: D, refresh: refresh };
})();
