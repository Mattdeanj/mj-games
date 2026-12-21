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

  // Fix list: the guided game's driver is named "You", so lines built as name + "'s turn" / " starts in"
  // read "You's turn", "You starts in". Put those few into plain English wherever text is shown.
  var YOU_VERB = { starts: "start", finishes: "finish", wins: "win", picks: "pick", is: "are", was: "were", has: "have" };
  function you(s) {
    if (typeof s !== "string" || s.indexOf("You") < 0) return s;
    return s.replace(/\bYou's\b/g, "Your").replace(/\bYou (starts|finishes|wins|picks|is|was|has)\b/g, function (m, v) { return "You " + YOU_VERB[v]; })
      .replace(/\bYou dug out and tries again\b/g, "You dug out and try again");
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = you(attrs[k]);
      else if (k === "aria-label") { if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, you(attrs[k])); } // null: no label (not the word "null")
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
  function rigArt(r) { return r.illustrated ? r.art : window.MSGRigs.card(r.id); }
  function rigName(id) {
    var r = rig(id);
    return r.illustrated ? r.name + " " + r.trim : r.name;
  }
  function rigCaption(r) {
    return el("span", {}, [el("b", { text: r.name }), el("small", { text: r.trim })]);
  }
  function toast(msg) {
    var t = $("#toast"); t.classList.remove("field-find"); t.textContent = you(msg); t.classList.add("show");
    // chunk 179: a toast lifted over a failed run's flash card goes back to its place once the card is gone
    if (t.classList.contains("over-flash") && !document.querySelector(".run-flash")) { t.classList.remove("over-flash"); t.style.left = t.style.bottom = t.style.maxWidth = ""; }
    // over the dock (chunk 96) it can be tapped away; elsewhere it lets taps through
    if (!t.onclick) t.onclick = function () { clearTimeout(toast.t); t.classList.remove("show"); };
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  // ---------- persistence ----------
  // Local saves: the last 3 games, newest first, under SAVES_KEY. Each is { id, at, g }.
  var SAVES_KEY = "msg-games-v1", KEEP = 3;
  function valid(x) {
    return !!(x && x.v === 1 && Array.isArray(x.players) && x.players.length >= 2 && x.players.length <= 4 &&
      /^(setup|play|over)$/.test(x.phase) && x.obstacles && x.claimed && Array.isArray(x.log) &&
      x.players.every(function (p) { return p && typeof p.name === "string" && (p.at === null || D.states[p.at]); }));
  }
  function readSaves() {
    var list = [];
    try {
      var raw = localStorage.getItem(SAVES_KEY);
      if (raw) list = JSON.parse(raw);
      var legacy = localStorage.getItem(SAVE_KEY); // single save from before save slots
      if (legacy) { var lg = JSON.parse(legacy); if (valid(lg)) list.unshift({ id: lg.saveId || "legacy", at: Date.now(), g: lg }); localStorage.removeItem(SAVE_KEY); localStorage.setItem(SAVES_KEY, JSON.stringify(list)); }
    } catch (e) {
      try { localStorage.setItem("msg-games-bad", localStorage.getItem(SAVES_KEY) || ""); localStorage.removeItem(SAVES_KEY); } catch (e2) { /* ignore */ }
      if (!readSaves.warned) { readSaves.warned = true; setTimeout(function () { toast("A saved game was damaged and couldn't be opened."); }, 400); }
      return [];
    }
    return Array.isArray(list) ? list.filter(function (s) { return s && valid(s.g); }) : [];
  }
  function writeSaves(list) { try { localStorage.setItem(SAVES_KEY, JSON.stringify(list.slice(0, KEEP))); return true; } catch (e) { return false; } }
  function save() {
    if (ui.online || !g) return;
    if (!g.saveId) g.saveId = Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    var list = readSaves().filter(function (s) { return s.id !== g.saveId; });
    list.unshift({ id: g.saveId, at: Date.now(), g: g });
    if (!writeSaves(list)) { g.log = g.log.slice(-60); list[0].g = g; writeSaves(list.slice(0, 1)); } // storage full: keep at least this game
    markPlaying(g.phase !== "over");
  }
  // "Playing" marker: if the page reloads mid-game (the claude.ai artifact reloads whenever a new
  // version is published; phones also drop background tabs), boot straight back into that game.
  var PLAYING_KEY = "msg-playing", RESUME_MS = 60 * 60 * 1000;
  function markPlaying(on) {
    try { if (on && g && g.saveId) localStorage.setItem(PLAYING_KEY, JSON.stringify({ id: g.saveId, at: Date.now() })); else localStorage.removeItem(PLAYING_KEY); } catch (e) { /* no storage: nothing to resume */ }
  }
  function resumeAfterReload() {
    if (/[?&]room=/.test(location.search)) return false;
    try {
      var p = JSON.parse(localStorage.getItem(PLAYING_KEY) || "null");
      if (!p || !p.id || !(Date.now() - p.at < RESUME_MS)) return false;
      var s = readSaves().filter(function (x) { return x.id === p.id; })[0];
      if (!s || s.g.phase === "over") return false;
      resume(s.g);
      setTimeout(function () { toast("Back in your game."); }, 300);
      return true;
    } catch (e) { return false; }
  }
  function load() { var l = readSaves(); return l.length ? l[0].g : null; }
  function clearSave() { if (!g) return; writeSaves(readSaves().filter(function (s) { return s.id !== g.saveId; })); }
  function muted() { try { return localStorage.getItem("msg-mute") === "1"; } catch (e) { return false; } }
  // Settings (owner polish, 2026-12-06): stored per device.
  function pref(k) { try { return localStorage.getItem("msg-" + k) === "1"; } catch (e) { return false; } }
  function setPref(k, on) { try { localStorage.setItem("msg-" + k, on ? "1" : "0"); } catch (e) { /* ignore */ } applyPrefs(); }
  var SHAPES = ["●", "■", "▲", "◆"]; // one per seat, shown with player colours when shape markers are on
  function applyPrefs() {
    var b = document.body.classList;
    var rm = pref("calm") || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    reduced = rm; b.toggle("reduce-motion", pref("calm"));
    window.MSG_REDUCED = rm; window.dispatchEvent(new Event("msg-motion"));
    b.toggle("shapes", pref("shapes")); b.toggle("lefty", pref("lefty"));
  }
  function settingsSheet() {
    function row(k, title, line, get, set) {
      var on = get();
      var sw = el("button", { class: "set-sw" + (on ? " on" : ""), role: "switch", "aria-checked": String(on), "aria-label": title, onclick: function () { set(!get()); var now = get(); sw.classList.toggle("on", now); sw.setAttribute("aria-checked", String(now)); if (g && !$("#screen-game").hidden) refresh(); } }, [el("i")]);
      return el("div", { class: "set-row" }, [el("div", {}, [el("b", { text: title }), el("small", { text: line })]), sw]);
    }
    openSheet("Settings", "Saved on this device.", [
      el("h3", { class: "set-h", text: "Sound and feel" }),
      row("sound", "Sound", "Engine, shifter clunks, dice and chimes.", function () { return !muted(); }, function (v) { try { localStorage.setItem("msg-mute", v ? "0" : "1"); } catch (e) { /* ignore */ } }),
      (function () {
        var v = 80; try { var sv0 = localStorage.getItem("msg-vol"); if (sv0 != null && sv0 !== "") v = +sv0; } catch (e) { /* ignore */ }
        var out = el("output", { text: v + "%" });
        var r = el("input", { type: "range", min: "0", max: "100", step: "5", value: String(v), "aria-label": "Volume", oninput: function () { out.textContent = r.value + "%"; try { localStorage.setItem("msg-vol", r.value); } catch (e) { /* ignore */ } }, onchange: function () { var d = window.MSGDash; if (d) d.sfx.engine(g ? E.current(g).rig : "jeep-wrangler-jl", 0.6); } });
        return el("div", { class: "set-row set-vol" }, [el("div", {}, [el("b", { text: "Volume" }), el("small", { text: "One level for every sound." })]), r, out]);
      })(),
      row("haptics", "Haptics", "Feel dice and controls even with sound off, on supported devices.", function () { return !pref("nobuzz"); }, function (v) { setPref("nobuzz", !v); }),
      row("calm", "Reduce motion", "Skips tumbling dice, gliding rigs and the camera sweep. Your device setting also counts.", function () { return pref("calm"); }, function (v) { setPref("calm", v); }),
      el("h3", { class: "set-h", text: "Seeing and reaching" }),
      row("shapes", "Shape markers", "Adds ● ■ ▲ ◆ to each driver so colours aren't the only cue.", function () { return pref("shapes"); }, function (v) { setPref("shapes", v); }),
      row("lefty", "Left-handed dock", "Puts End turn on the left of the bottom bar on phones.", function () { return pref("lefty"); }, function (v) { setPref("lefty", v); }),
      el("h3", { class: "set-h", text: "Online" }),
      reminderRow()
    ], null, "settings-sheet");
  }
  // "Your turn" reminders through the MJ Games push service (one setting for both games).
  var REMIND_TEXT = { on: "On", off: "Off", signin: "Sign in first", ios: "Add to Home Screen first", unsupported: "Not on this browser", denied: "Blocked in settings" };
  function reminderRow() {
    var O = window.MSGOnline;
    var sw = el("button", { class: "set-sw", role: "switch", "aria-checked": "false", "aria-label": "Turn reminders", onclick: function () {
      sw.disabled = true;
      O.toggleReminders().then(function (msg) { toast(msg); paint(); });
    } }, [el("i")]);
    var note = el("small", { text: "A notification when it's your turn in an online game, even with the app closed." });
    function paint() {
      O.reminderState().then(function (st) {
        var on = st === "on";
        sw.classList.toggle("on", on); sw.setAttribute("aria-checked", String(on));
        sw.disabled = st === "unsupported" || st === "denied" || st === "signin";
        sw.title = REMIND_TEXT[st];
        note.textContent = st === "ios" ? "On iPhone: Share, Add to Home Screen, then open the game from there to get notified when it's your turn."
          : st === "signin" ? "Sign in on Naval Warfare to get notified when it's your turn online."
          : st === "denied" ? "Notifications are blocked for this site in your browser settings."
          : st === "unsupported" ? "This browser can't show notifications."
          : "A notification when it's your turn in an online game, even with the app closed. Shared with Naval Warfare.";
      });
    }
    paint();
    return el("div", { class: "set-row", id: "set-remind" }, [el("div", {}, [el("b", { text: "Turn reminders" }), note]), sw]);
  }
  function hasSaves() { return readSaves().length > 0; }
  function ago(t) { var m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; }
  function gameCode(x) { return "MSG1." + btoa(unescape(encodeURIComponent(JSON.stringify(x)))); }
  function readCode(code) {
    try { var c = String(code).trim().replace(/\s+/g, ""); if (c.indexOf("MSG1.") !== 0) return null; var x = JSON.parse(decodeURIComponent(escape(atob(c.slice(5))))); return valid(x) ? x : null; } catch (e) { return null; }
  }
  // Home's Continue key says what it opens: a finished game is there to look at, not to continue
  function homeKeys() {
    var b = $("#btn-continue"), l = readSaves();
    b.hidden = !l.length;
    b.textContent = l.length > 1 ? "Continue a game (" + l.length + ")" : l.length && l[0].g.phase === "over" ? "See the finished game" : "Continue game";
  }
  function resume(x) { g = x; if (!g.saveId) g.saveId = Date.now().toString(36); save(); closeSheet(); enterGame(); guideResume(); }
  function savesSheet() {
    var list = readSaves();
    var kids = list.map(function (s) {
      // the trail list ranks by trails on the list, not points (goalN)
      var x = s.g, lead = x.players.slice().sort(function (a, b) { return goalN(b, x) - goalN(a, x) || b.score - a.score; })[0];
      var row = el("div", { class: "save-row card" }, [
        el("div", { class: "save-who" }, x.players.map(function (p) { return el("span", {}, [el("i", { style: "background:" + p.color }), document.createTextNode(p.name + " " + (expo(x) ? goalN(p, x) + "/" + listNeed(x) : p.score))]); })),
        el("p", { class: "save-meta", text: (x.phase === "over" ? "Finished" : x.phase === "setup" ? "Picking starts" : "Round " + x.round + " · " + lead.name + " leads") + " · " + (x.mode === "expedition" ? "trail list" : "first to " + x.targetScore) + " · " + ago(s.at) }),
        el("div", { class: "save-keys" }, [
          el("button", { class: "key key-amber key-small", text: x.phase === "over" ? "See the finish" : "Continue", onclick: function () { resume(s.g); } }),
          el("button", { class: "key key-small", text: "Delete", onclick: function () { writeSaves(readSaves().filter(function (o) { return o.id !== s.id; })); homeKeys(); if (hasSaves()) savesSheet(); else closeSheet(); } })
        ])
      ]);
      return row;
    });
    if (!list.length) kids.push(el("p", { text: "No saved games on this device." }));
    kids.push(el("button", { class: "key", text: "Open a game code", onclick: importSheet }));
    openSheet("Saved games", "The last " + KEEP + " games on this device", kids);
  }
  function importSheet() {
    var ta = el("textarea", { class: "code-box", rows: "5", placeholder: "Paste a game code (starts with MSG1.)", "aria-label": "Game code" });
    openSheet("Open a game code", "Continue a game from another device", [ta,
      el("button", { class: "key key-amber", text: "Open game", onclick: function () { var x = readCode(ta.value); if (!x) { toast("That code isn't a Mud, Steel & Glory game."); return; } x.saveId = null; resume(x); } })]);
    ta.focus();
  }
  function exportSheet() {
    var code = gameCode(g);
    var ta = el("textarea", { class: "code-box", rows: "5", readonly: "", "aria-label": "Game code" }); ta.value = code;
    openSheet("Game code", "Open it on another device to keep playing there", [ta,
      el("button", { class: "key key-amber", text: "Copy code", onclick: function () {
        var done = function () { toast("Game code copied."); };
        try { navigator.clipboard.writeText(code).then(done, function () { ta.select(); toast("Select the code and copy it."); }); } catch (e) { ta.select(); toast("Select the code and copy it."); }
      } })]);
  }

  // ---------- screens ----------
  function show(name) {
    if (name === "home") markPlaying(false);
    if (name !== "game") { $$(".react-bubble").forEach(function (b) { b.remove(); }); }
    if (name !== "game") { ui.guide = null; var gd = document.getElementById("guide"); if (gd) gd.remove(); }
    $$(".screen").forEach(function (s) { s.hidden = s.dataset.screen !== name; });
    window.scrollTo(0, 0);
    if (name !== "game") { applyPhone(); var dk = document.getElementById("dock"); if (dk) dk.remove(); }
  }

  // ---------- home ----------
  // A static preview shares the relief and the 48 outlines with the playable board.
  function homeBoard() {
    var art = sv("svg", { viewBox: "0 0 " + M.w + " " + M.h, class: "hp-frame", focusable: "false" });
    var clip = sv("clipPath", { id: "home-land" }), defs = sv("defs");
    var borders = sv("g", { fill: "none", stroke: "var(--ivory)", "stroke-width": 2 });
    Object.keys(M.states).forEach(function (key) {
      var shape = sv("path", { d: M.states[key].d });
      clip.append(shape);
      borders.append(shape.cloneNode(false));
    });
    defs.append(clip);
    var land = sv("g", { "clip-path": "url(#home-land)" });
    land.append(sv("rect", { width: M.w, height: M.h, fill: "var(--wheat)" }),
      sv("image", { href: ATLAS, width: M.w, height: M.h, preserveAspectRatio: "none" }), borders);
    art.append(defs, neighborLand("home-hatch"), land);
    var route = "M112 56Q135 156 77 326Q149 352 229 286T438 317Q520 350 630 268T786 301Q863 301 870 170L949 98";
    art.append(sv("path", { d: route, fill: "none", stroke: "var(--park)", "stroke-width": 13 }),
      sv("path", { d: route, fill: "none", stroke: "var(--ivory)", "stroke-width": 9, "stroke-linecap": "round", "stroke-dasharray": "1 19" }));
    ["WA", "CA", "UT", "WV", "ME"].forEach(function (key) {
      var st = M.states[key];
      art.append(sv("path", { d: "M0 0Q-22-26-22-40a22 22 0 1 1 44 0Q22-26 0 0ZM-8-40a8 8 0 1 0 16 0a8 8 0 1 0-16 0", transform: "translate(" + st.x + " " + st.y + ")", "fill-rule": "evenodd", fill: "var(--park)", stroke: "var(--ivory)", "stroke-width": 5 }));
    });
    var jeep = sv("g", { transform: "translate(390 215) rotate(9)", stroke: "var(--pine)", "stroke-width": 7, "stroke-linejoin": "round" });
    jeep.append(sv("path", { d: "M0 63V16H65L78 36H99V63Z", fill: "var(--sign-amber)", stroke: "var(--ivory)", "stroke-width": 15 }),
      sv("path", { d: "M0 63V16H65L78 36H99V63ZM8 39H76M38 17V39", fill: "var(--sign-amber)" }));
    [20,78].forEach(function (x) { jeep.append(sv("circle", { cx: x, cy: 65, r: 12, fill: "var(--ivory)" })); });
    art.append(jeep);
    var box = $("#home-rigs"), badges = el("div", { class: "hp-name" });
    box.classList.add("hero-paint");
    ["t33", "t9", "t8"].forEach(function (id) { badges.append(badgeEl(id, 112)); });
    box.replaceChildren(art, badges);
  }
  function initHome() {
    homeBoard();
    $(".setup-art").innerHTML = window.MSGBadges.ornament("mesa");
    var people = '<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="7" r="5"/><path d="M2 22a10 9 0 0 1 20 0ZM21 3a4 4 0 0 1 0 8M23 14q7 0 7 8h-5"/></svg>';
    [["online", people], ["garage", '<svg viewBox="0 0 30 26" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="2" width="20" height="22" rx="2"/><path d="M9 2v22M12 15l4-7 3 4 2-2 2 5zM13 19h9"/></svg>'], ["howto", DOCK_ICONS.log]].forEach(function (item) {
      var key = $("#btn-" + item[0]);
      if (key && !key.hidden) key.prepend(el("span", { "aria-hidden": "true", html: item[1] }));
    });
    $("#btn-new").addEventListener("click", function () { openSetup(); });
    $("#btn-continue").addEventListener("click", function () { var l = readSaves(); if (l.length === 1) resume(l[0].g); else if (l.length) savesSheet(); });
    $("#btn-howto").addEventListener("click", howTo);
    $("#btn-settings").addEventListener("click", settingsSheet);
    $("#btn-guided").addEventListener("click", startGuided);
    var guided = false; try { guided = localStorage.getItem("msg-guided") === "1"; } catch (e) { /* ignore */ }
    if (!guided) $("#btn-guided").classList.add("fresh");
    // iPhone/iPad Safari, not yet on the home screen: one quiet hint on how to install
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var standalone = navigator.standalone || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    var hintSeen = false; try { hintSeen = localStorage.getItem("msg-install-hint") === "1"; } catch (e) { /* ignore */ }
    if (ios && !standalone && !hintSeen && !window.MSG_STANDALONE) $("#install-hint").hidden = false;
    $("#install-x").addEventListener("click", function () { $("#install-hint").hidden = true; try { localStorage.setItem("msg-install-hint", "1"); } catch (e) { /* ignore */ } });
    // offline badge
    function net() { $("#offline-badge").hidden = navigator.onLine !== false; }
    window.addEventListener("online", net); window.addEventListener("offline", net); net();
    $("#btn-online").addEventListener("click", onlineMenu);
    initTips();
    $("#btn-code").addEventListener("click", importSheet);
    $("#btn-garage").addEventListener("click", garage);
    // a turn reminder tapped while the game is already open (either game's worker sends this)
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", function (ev) {
      var d = ev.data; if (!d || d.type !== "open-room" || !/mud-steel-glory/.test(d.url || "")) return;
      var rm = /[?&]room=([A-Za-z]{4})/.exec(d.url); if (rm && !(ui.online && ui.online.code === rm[1].toUpperCase())) joinRoom(rm[1]);
    });
    var m = /[?&]room=([A-Za-z]{4})/.exec(location.search);
    if (!m) rejoinCard();
    if (m) setTimeout(function () { if (window.MSGOnline.signedIn()) joinRoom(m[1]); else onlineMenu(); }, 50);
    homeKeys();
    homeKeys();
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
    function sec(title, body) { return el("section", { class: "howto-sec" }, [el("h3", { text: title }), el("p", { text: body })]); }
    openSheet("How to play", "First to the target score wins", [
      el("button", { class: "key key-amber", text: "Play the 3-minute guided game", onclick: startGuided }),
      sec("The goal", "Drive around the US and run real off-road trails. Finish a trail first and you claim it: its difficulty (2-10) is your score. Each trail can only be claimed once."),
      sec("The trail list game", "Pick Trail list on the New game screen for the long game. Each driver is dealt 4 trails, one of each difficulty (2 to 4 points, 5 to 6, 7 to 8, 9 to 10), spread across the country, and nobody else can claim them. You also need 4 of your own pick, one of each difficulty. First to all 8 wins. There is some leeway on your picks: a spare harder trail fills an easier pick, and two spare trails from the difficulty just below fill a harder one. In this game you can start in any state. Tap your name above the map to see your list."),
      sec("Starting out", "Everyone starts east of the Mississippi. Starting states are picked in reverse turn order. Whoever picks a start first moves last. Every driver starts with two gear cards."),
      sec("Your turn", "You get actions from your transfer case: 2H = 6, 4H = 4, 4L = 2. Moving one state, changing a rig control, running a trail or repairing (−4 damage) costs one action. Shifting into 2H switches the lockers off, one action each on top of the shift. The sway bar disconnect comes off free, and you re-engage it (one action) after shifting back to 4H or 4L. Gear cards are free."),
      sec("Your dice", "Rig d10 · tire pressure 1-3 d4 (High/Med/Low) · each locker d20 (needs 4WD) · terrain response: Auto d6, or d12 when it matches the stage (Slippery = snow and water). Sway bar: odd dice count +1."),
      sec("Rolling", "Beat each stage's number in order. 4H gives 1 reroll on every stage, 4L gives 2 (fresh each stage). Short? Change the rig mid-roll, play gear, or bump it for a d8 (that much damage if it gets you through). Passing by exactly 1 costs 1 damage; dead on costs 2."),
      sec("Failing", "Your turn ends and you take damage: one d4 per tire-pressure level. A failed trail starts over from stage 1 next time. Damage comes off every roll until you repair."),
      sec("Obstacles", "States without trails hide an obstacle. Driving in traps you until you beat it (attempts are free). The first explorer takes a gear card; beating a red obstacle (30+) gives another. You can't drive anywhere with a locker on.")
    ], null, "howto-sheet");
  }

  // ---------- setup ----------
  function openSetup(online) {
    ui.creating = !!online;
    ui.setup = { count: 2, mode: firstMode(), seats: [0, 1, 2, 3].map(function (i) { return { name: i ? "Computer " + i : "Driver 1", rig: D.rigs[[6, 7, 1, 3][i]].id, kind: i ? "boss" : "human" }; }) };
    show("setup");
    renderSetup();
  }
  // Playtest 2026-12-21: a driver's first-ever New game opened on the long Trail list game with no
  // sense of its length. The first one opens on Quick; after that, on the game they chose last.
  var MODE_KEY = "msg-mode";
  function firstMode() { try { return localStorage.getItem(MODE_KEY) === "points" || !localStorage.getItem(MODE_KEY) ? "points" : "expedition"; } catch (e) { return "expedition"; } }
  function keepMode(m) { try { localStorage.setItem(MODE_KEY, m === "expedition" ? "expedition" : "points"); } catch (e) { /* ignore */ } }
  function renderSetup() {
    var s = ui.setup;
    $("#screen-setup h2").textContent = ui.creating ? "New online room" : "New game";
    $("#btn-start").textContent = ui.creating ? "Create the room" : "Pick starting states";
    if (ui.creating) s.seats.forEach(function (seat, i) { if (i === 0) seat.kind = "human"; });
    // chunk 192: computers count from 1 in seat order ("Computer 1", "Computer 2"); seat 1's computer
    // was "Computer 0". Only the names the game gave them; a name the player typed stays.
    var nCpu = 0;
    s.seats.forEach(function (seat, i) { if (i >= s.count || seat.kind === "human") return; nCpu++; if (/^Computer \d$/.test(seat.name)) seat.name = "Computer " + nCpu; });
    $$(".setup-count .chip[data-count]").forEach(function (c) {
      c.setAttribute("role", "radio");
      c.setAttribute("aria-checked", String(Number(c.dataset.count) === s.count));
    });
    $("#target-score").value = s.target || (s.count <= 2 ? 30 : 25);
    var modeNow = s.mode === "expedition" ? "expedition" : "points";
    $$(".setup-mode .chip").forEach(function (c) { c.setAttribute("role", "radio"); c.setAttribute("aria-checked", String(c.dataset.mode === modeNow)); });
    $("#mode-note").textContent = modeNow === "expedition" ? "The long game, about 30 to 40 rounds. Each driver is dealt 4 trails across the country and picks 4 more, one of each difficulty. First to all 8 wins. Start in any state." : "The short game, about 10 rounds. First to the points target wins.";
    $(".setup-foot .target").hidden = modeNow === "expedition";
    var box = $("#seats"); box.textContent = "";
    for (var i = 0; i < s.count; i++) (function (i) {
      var seat = s.seats[i];
      // chunk 92: a seat shows its chosen rig as one card; "Change rig" opens the 16-rig strip for
      // that seat only (the strips made a 3-4 driver setup a long scroll on a phone)
      var chosen = D.rigs.filter(function (r) { return r.id === seat.rig; })[0] || D.rigs[0];
      var opened = s.open === i, row;
      if (opened) {
        row = el("div", { class: "rig-row", role: "group", "aria-label": "Rig for driver " + (i + 1) });
        D.rigs.forEach(function (r) {
          var b = el("button", { class: "rig-pick", "aria-pressed": String(seat.rig === r.id), onclick: function () { seat.rig = r.id; s.open = null; s.focus = i; renderSetup(); } },
            [el("img", { src: rigArt(r), alt: "", loading: "lazy" }), rigCaption(r)]);
          row.append(b);
        });
      } else {
        var openStrip = function () { s.open = i; s.focus = i; renderSetup(); };
        row = el("div", { class: "rig-chosen" }, [
          el("button", { class: "rig-pick", "aria-pressed": "true", "aria-label": chosen.name + " " + chosen.trim + ", change rig for driver " + (i + 1), onclick: openStrip },
            [el("img", { src: rigArt(chosen), alt: "" }), el("span", { text: chosen.name })]),
          el("div", { class: "rig-chosen-side" }, [el("b", { text: chosen.name }), el("small", { text: chosen.trim })]),
          el("button", { class: "key key-small rig-change", "aria-label": "Change rig for driver " + (i + 1), onclick: openStrip, text: "Change ›" })
        ]);
      }
      var input = el("input", { type: "text", value: seat.name, maxlength: "16", "aria-label": "Driver " + (i + 1) + " name", oninput: function (e) { seat.name = e.target.value; } });
      var edit = sv("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
      edit.append(sv("path", { d: "M3 21l1-6L17 2l5 5L9 20ZM14 5l5 5M4 15l5 5", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linejoin": "round" }));
      var kinds = el("div", { class: "seat-kind", role: "radiogroup", "aria-label": "Who drives seat " + (i + 1) }, [["human", "Human", "a person"], ["weekend", "Weekend Wheeler", "easy computer"], ["boss", "Trail Boss", "hard computer"]].map(function (k) {
        return el("button", { class: "chip", role: "radio", "aria-checked": String(seat.kind === k[0]), "aria-label": k[1] + ", " + k[2], onclick: function () {
          var was = seat.kind; seat.kind = k[0];
          if (k[0] !== "human" && /^Driver \d$/.test(seat.name)) seat.name = "Computer " + i;
          if (k[0] === "human" && was !== "human" && /^Computer/.test(seat.name)) seat.name = "Driver " + (i + 1);
          renderSetup(); } }, [el("b", { text: k[1] }), el("small", { text: k[2] })]);
      }));
      box.append(el("div", { class: "seat" }, [
        el("div", { class: "seat-top" }, [el("i", { class: "seat-dot", style: "background:" + D.COLORS[i] }), el("label", { class: "edit-name" }, [input, edit]), opened ? el("span", { class: "seat-rig", text: rigName(chosen.id) }) : null]),
        kinds,
        row
      ]));
      requestAnimationFrame(function () {
        var on = row.querySelector('[aria-pressed="true"]');
        if (opened && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - 8;
        if (s.focus === i && on) { s.focus = null; on.focus({ preventScroll: true }); }
      });
    })(i);
  }
  function initSetup() {
    $$("[data-back]").forEach(function (b) { b.addEventListener("click", function () { show("home"); }); });
    $$(".setup-count .chip[data-count]").forEach(function (c) {
      c.addEventListener("click", function () { ui.setup.count = Number(c.dataset.count); ui.setup.target = null; renderSetup(); });
    });
    $$(".setup-mode .chip").forEach(function (c) {
      c.addEventListener("click", function () { ui.setup.mode = c.dataset.mode; keepMode(c.dataset.mode); renderSetup(); });
    });
    $("#target-score").addEventListener("change", function (e) { ui.setup.target = Math.max(10, Math.min(80, Number(e.target.value) || 30)); });
    $("#btn-start").addEventListener("click", function () {
      var s = ui.setup;
      if (ui.creating) {
        createRoom(s.seats.slice(0, s.count).map(function (p) { return { kind: p.kind, rig: p.rig, name: p.name }; }), Number($("#target-score").value) || null, s.mode);
        return;
      }
      g = E.create({
        targetScore: Number($("#target-score").value) || undefined,
        mode: s.mode === "expedition" ? "expedition" : "points",
        players: s.seats.slice(0, s.count).map(function (p, i) { return { name: (p.name || "").trim() || "Driver " + (i + 1), rig: p.rig, cpu: p.kind !== "human", level: p.kind === "human" ? null : p.kind }; })
      });
      save();
      enterGame();
    });
  }

  // ---------- game ----------
  // ---------- phone layout: full-screen map, a dock of tabs, panels in a pull-up drawer ----------
  var CLASSIC = /[?&]classic=1/.test(location.search);
  function isPhone() { return !CLASSIC && window.matchMedia("(max-width: 699px) and (orientation: portrait)").matches; }
  // chunk 131: landscape phones (the side column under a 520 px tall screen) take the phone's short
  // advice and two-line Run it key, so a trail's name, chips and key fit in the column
  function isShortLand() { return !CLASSIC && document.body.classList.contains("deskfill") && window.matchMedia("(orientation: landscape) and (max-height: 520px)").matches; }
  function compactHere() { return isPhone() || isShortLand(); }
  // Chunk 163: landscape phones preview a drive with the Go bar too (a tap used to open a sheet over the map)
  function quickMap() { return document.body.classList.contains("phone") || isShortLand(); }
  function applyPhone() {
    var on = isPhone() && !!g && (g.phase === "play" || g.phase === "setup") && !$("#screen-game").hidden;
    document.body.classList.toggle("phone", on);
    document.body.classList.toggle("phone-setup", on && g.phase === "setup"); // starting picks: tall map, the pick card under it, no dock
    // laptops and landscape tablets: the map fills the window's height and the side column scrolls on its own
    var fill = !on && !CLASSIC && !!g && (g.phase === "play" || g.phase === "setup") && !$("#screen-game").hidden && window.matchMedia("(orientation: landscape) and (min-width: 700px)").matches;
    document.body.classList.toggle("deskfill", fill);
    var tabs = $(".mj-switch"), bar = $(".game-bar");
    if (fill && tabs.parentNode !== bar) bar.insertBefore(tabs, $("#scores"));
    if (!fill && tabs.parentNode === bar) $("#app").prepend(tabs);
    if (!fill || g.phase !== "play") {
      $("#desk-keys").hidden = true;
      $("#desk-keys").replaceChildren();
      ui.deskKey = null;
    }
    if (fill) measureBoard();
  }
  function measureBoard() {
    var top = $(".game-grid").getBoundingClientRect().top + window.scrollY;
    document.body.style.setProperty("--fill-top", Math.ceil(top + 8) + "px");
  }
  function setTab(t) { if (ui.pending) clearPending(); ui.tab = ui.tab === t ? null : t; renderSide(); if (ui.tab) { var sd = $("#side"); sd.scrollTop = 0; } placeCpuBar(); }
  function tabFor(n) {
    if (n.classList.contains("tray") || n.classList.contains("dash-card") || n.classList.contains("turn-card")) return "rig";
    if (n.classList.contains("here-card") || n.classList.contains("yt-card")) return "here";
    if (n.classList.contains("gear-card")) return "gear";
    return "log";
  }
  // stage 4: line icons over the dock's labels (the owner's mockup)
  var DOCK_ICONS = {
    rig: '<svg viewBox="0 0 32 24"><path d="M3 15 V10 L7 9 L10 4 H22 L25 9 H28 V15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M11 5 V9 M17 5 V9 M7 9 H25" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="17" r="3.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="23" cy="17" r="3.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
    here: '<svg viewBox="0 0 24 24"><path d="M12 22 C12 22 4.5 14 4.5 9 A7.5 7.5 0 0 1 19.5 9 C19.5 14 12 22 12 22Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="9" r="2.8" fill="currentColor"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M14.5 3.5 A5 5 0 0 0 9.6 9.8 L3.6 15.8 A2.2 2.2 0 0 0 6.7 18.9 L12.7 12.9 A5 5 0 0 0 19 8 L16 9.6 L13.4 8.2 L13 5.2Z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/></svg>',
    log: '<svg viewBox="0 0 24 24"><path d="M2.5 5 C6 3.8 9.5 4 12 6 C14.5 4 18 3.8 21.5 5 V19 C18 17.8 14.5 18 12 20 C9.5 18 6 17.8 2.5 19Z M12 6 V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
  };
  function dock(p) {
    var d = $("#dock") || el("nav", { id: "dock", class: "dock", "aria-label": "Game panels" });
    d.textContent = "";
    var canRun = canRunAt(p);
    var tabs = [["rig", "Rig", ""], ["here", p.mustClear ? "Obstacle" : "Here", (p.mustClear || canRun) ? "!" : ""], ["gear", "Gear", p.gear.length ? String(p.gear.length) : ""], ["log", "Log", ""]];
    // Green dot: gear that helps this roll (mid-run) or, outside a run, a card that's ready to use (chunk 76)
    var gearHot = g.attempt ? p.gear.some(function (id) { return gearStatus(p, id).ready && D.gear[id].when === "attempt"; }) : readyGear(p).length > 0;
    var hotTitle = g.attempt ? "Gear that helps this roll" : "Gear ready to use";
    tabs.forEach(function (t) {
      d.append(el("button", { class: "dock-tab" + (ui.tab === t[0] ? " on" : "") + (t[0] === "gear" && gearHot ? " hot" : ""), title: t[0] === "gear" && gearHot ? hotTitle : null, "aria-label": t[0] === "gear" ? "Gear, " + p.gear.length + " card" + (p.gear.length === 1 ? "" : "s") + (gearHot ? ", " + hotTitle.toLowerCase() : "") : null, "aria-pressed": String(ui.tab === t[0]), "data-tab": t[0], onclick: function () { setTab(t[0]); } }, [
        el("span", { class: "dock-ic", "aria-hidden": "true", html: DOCK_ICONS[t[0]] }), el("span", { class: "dock-label", text: t[1] }), t[2] ? el("i", { class: "dock-dot", text: t[2] === "!" ? "" : t[2] }) : null
      ]));
    });
    var mine = !ui.online || myTurn();
    var end = el("button", { class: "key key-amber dock-end" + (endLabel() !== "End turn" ? " armed" : ""), disabled: (!mine || g.attempt || cpuActive()) ? "" : null, text: endLabel(), onclick: endTurnTap });
    // Left-handed dock: End turn moves to the left; the panel tabs keep their order (and the focus order matches).
    if (pref("lefty")) d.prepend(end); else d.append(end);
    if (!d.isConnected) document.body.append(d);
    return d;
  }
  window.addEventListener("resize", function () { if (g && !$("#screen-game").hidden) { applyPhone(); refresh(); } });

  function enterGame() {
    window.MSGTray.reset();
    show("game");
    applyPhone();
    buildMap();
    ui.lastTurn = null;
    refresh();
    if (isPhone() && ui.follow) ui.follow();
    if (g.phase === "over") setTimeout(function () { if (g && g.phase === "over") winScreen(); }, 350); // a finished game opens on its finish
    else if (cpuActive()) runCpu();
    else if (g.phase === "play" && humans() < 2) setTimeout(coach, 500);
  }

  function act(a, fromCpu) {
    if (ui.online) return actOnline(a);
    if (!fromCpu && cpuActive()) { toast("Wait for the computer to finish its turn."); return { ok: false }; }
    var before = g.turn, phaseBefore = g.phase;
    ui.lastTerrain = g.attempt ? g.attempt.terrain : null;
    var r = E.apply(g, a);
    if (!r.ok) { toast(r.error); return r; }
    save();
    after(r.events, before, phaseBefore, fromCpu);
    return r;
  }
  function after(events, before, phaseBefore, fromCpu) {
    if (phaseBefore === "setup" && g.phase === "play" && window.MSGDash) {
      window.MSGDash.sfx.startup(E.current(g).rig);
    }
    var travel = events.some(function(e){return e.type==="move" && e.player===before;});
    var startView = travel && !calmMap() && !ui.skip ? $("#map").getAttribute("viewBox") : null;
    announce(events);
    var pass = events.find(function (e) { return e.type === "pass"; });
    if (pass) window.MSGTray.outcome(g, pass);
    var st = stampFor(events);
    // Chunk 178: a stamp that ends a turn ("Stuck!") shows where it happened: the camera holds on the
    // driver's region until the stamp is done, then follows the next driver (it swung away at once).
    if (st && !ui.ceremony && g.phase === "play" && g.turn !== before) ui.camHold = Date.now() + (reduced ? 900 : 1300);
    refresh();
    if (startView && before===g.turn && ui.panDrive) ui.panDrive(startView);
    if (phaseBefore==="play") discovery(events);
    if (ui.ceremony) { var cer = ui.ceremony; ui.ceremony = null; st = null; ceremony(cer, g.turn !== before && !ui.online ? maybeHandoff : null, pass && pass.winch); if (g.turn !== before) return; }
    if (st) {
      var driver = g.players[before];
      var rescue = !reduced && driver && pass && pass.winch && pass.kind === "obstacle" && g.obstacles[driver.at];
      stamp(st[0], st[1], rescue && window.MSGTray.finishScene({state:driver.at, stages:[rescue]}, driver.rig, true));
    }
    if (ui.online) { if (g.phase === "play" && g.turn !== before && g.turn === ui.online.you) { yourTurn(E.current(g)); refresh(); callout(E.current(g)); } else if (g.turn !== before && before === ui.online.you) markSeen(before); return; }
    if (g.phase === "play" && phaseBefore === "setup") g.players.forEach(function (q) { markSeen(q.id); });
    else if (g.phase === "play" && g.turn !== before && before != null && g.players[before] && !g.players[before].cpu) markSeen(before);
    if (g.phase === "setup" && cpuActive()) runCpu();
    if (fromCpu) return;
    if (g.phase === "play" && (g.turn !== before || phaseBefore === "setup")) {
      if (st && !reduced) setTimeout(maybeHandoff, 1300); else maybeHandoff();
    }
  }


  function announce(events) {
    events.forEach(function (e) {
      var p = e.player != null ? g.players[e.player] : null;
      if (e.type === "gear" && p && p.id === g.turn) ui.freshGear = (ui.freshGear || 0) + 1;
      if (e.type === "gear") toast((p ? p.name : "") + " found gear: " + D.gear[e.card].name + " (" + e.why + ")");
      if (e.type === "reveal") pulseState(e.state);
      var sx = window.MSGDash && window.MSGDash.sfx;
      if (sx && e.type === "move" && p && !ui.skip && Date.now() - (ui.lastEng || 0) > 700) { ui.lastEng = Date.now(); sx.engine(p.rig, ui.fast ? 0.5 : 0.9); }
      if (sx && (e.type === "pass" || e.type === "fail") && ui.lastTerrain && !ui.skip) sx.terrain(ui.lastTerrain);
      if (e.type === "claim") ui.ceremony = e;
      if (e.type === "damage") toast((p ? p.name : "") + " took " + e.amount + " damage (" + e.why + ")");
      if (e.type === "win") ui.pendingWin = true;
      if (e.type === "fail" && e.kind === "trail" && e.trail && window.MSGTray.failFlash) window.MSGTray.failFlash(e.trail, e.stage, (g.players[e.player] || E.current(g)).rig);
    });
  }

  function stampFor(evs) {
    var types = evs.map(function (e) { return e.type; });
    if (types.indexOf("claim") >= 0) return ["Trail claimed!", "glory"];
    if (types.indexOf("fail") >= 0) return ["Stuck!", "bad"];
    var pass = evs.filter(function (e) { return e.type === "pass"; })[0];
    if (pass && pass.winch) return ["Winched through", "good"];
    if (pass) return [pass.kind === "obstacle" ? "Cleared!" : "Stage " + (pass.stage + 1) + " clear", "good"];
    if (types.indexOf("shovel") >= 0) return ["Dig out, try again", "good"];
    return null;
  }
  function stamp(text, kind, rescue) {
    $$(".stamp, .callout").forEach(function (n) { n.remove(); }); // chunk 194: one stamp at a time ("Stage 1 clear" under "Stage 2 clear"), and the turn callout gives way
    var s = el("div", { class: "stamp " + kind, "aria-hidden": "true" }, [el("span", { text: text })]);
    // Chunk 179: off portrait phones the stamp centres over the map, sized to it (it sat in the
    // screen's middle, over the side column's dashboard)
    var mw = !isPhone() && !$("#screen-game").hidden && $("#map-wrap"), mr = mw && mw.offsetWidth ? mw.getBoundingClientRect() : null;
    if (mr && mr.width > 200) {
      s.classList.add("on-map");
      // above a failed run's flash card and the toast lifted over it, so neither covers the stamp
      var top = Math.max(0, mr.top), foot = Math.min(mr.bottom, innerHeight), ff = document.querySelector(".run-flash.on-map"), tt = $("#toast");
      if (ff) foot = Math.min(foot, ff.getBoundingClientRect().top);
      if (ff && tt.classList.contains("over-flash") && tt.classList.contains("show")) foot = Math.min(foot, tt.getBoundingClientRect().top);
      if (foot - top < 90) foot = Math.min(mr.bottom, innerHeight);
      s.style.cssText = "inset:auto;left:" + Math.round(mr.left) + "px;top:" + Math.round(top) + "px;width:" + Math.round(mr.width) + "px;height:" + Math.round(foot - top) + "px";
      s.firstChild.style.fontSize = Math.round(Math.max(24, Math.min(54, mr.width * 0.085))) + "px";
    }
    if (rescue) {
      s.classList.add("rescue");
      s.append(rescue);
    }
    document.body.append(s);
    setTimeout(function () { s.remove(); }, reduced ? 900 : rescue ? 1650 : 1300);
    if (kind === "bad") window.MSGDash && window.MSGDash.sfx.clunk();
  }

  // chunk 94: a phone key's verb on top, its cost as a small caption under it ("Run it" / "1 action"),
  // so the label never fills the key edge to edge
  function keyLines(verb, cost) { return [el("span", { class: "k-verb", text: verb }), el("small", { class: "k-cost", text: cost })]; }
  // ---------- the two games: quick (first to N points) and the trail list (8 trails) ----------
  function expo(x) { return (x || g).mode === "expedition"; }
  function goalN(p, x) { return expo(x) ? E.progress(x || g, p).filled : p.score; }
  function listNeed(x) { x = x || g; return x && x.players && x.players[0] ? E.progress(x, x.players[0]).need : E.SLOTS; }
  function goalMax(x) { return expo(x) ? listNeed(x) : (x || g).targetScore; }
  function goalShort(p) { return goalN(p) + " / " + goalMax(); }
  function goalWords(p) { return expo() ? goalN(p) + " of " + listNeed() + " trails" : p.score + " of " + g.targetScore + " points"; }
  function bandName(b) { var r = E.BANDS[b]; return r[0] === r[1] ? String(r[0]) : r[0] + "\u2013" + r[1]; }
  function isStart(k) { return E.startStates(g).indexOf(k) >= 0; }
  // whose list the map and cards speak to: the driver at the screen
  function listViewer() {
    if (!g || !expo()) return null;
    if (ui.online) return g.players[ui.online.you] || null;
    var p = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : g.phase === "play" ? E.current(g) : null;
    if (p && p.cpu) { var hs = g.players.filter(function (q) { return !q.cpu; }); p = hs.length === 1 ? hs[0] : null; }
    return p;
  }
  // A driver's trail list: a row per difficulty band, the dealt trail (grey until it is claimed,
  // with its state named) beside the pick of their own.
  function listEl(p) {
    var pr = E.progress(g, p), ul = el("ul", { class: "tl" });
    E.BANDS.forEach(function (r, b) {
      var a = pr.slots.filter(function (s) { return s.kind === "assigned" && s.band === b; })[0];
      var c = pr.slots.filter(function (s) { return s.kind === "choice" && s.band === b; })[0];
      var cells = [el("span", { class: "tl-band" }, [el("b", { text: bandName(b) }), el("small", { text: "pts" })])];
      if (a) {
        var t = E.trailById(a.trail), st = D.states[t.state];
        cells.push(el("button", { type: "button", class: "tl-slot" + (a.done ? " done" : " todo"), "aria-label": t.name + ", " + st.name + ", " + t.difficulty + " points, " + (a.done ? "claimed" : "on the list, not claimed yet") + ". Show on the map",
          onclick: function () { closeSheet(); seeOnMap(t.state); } }, [
          badgeEl(t.id, 44, !a.done),
          el("span", { class: "tl-txt" }, [el("b", { text: t.name }), el("small", { text: st.name + " \u00b7 " + t.difficulty + " pts" })]),
          el("span", { class: "tl-state", text: a.done ? "\u2713 Claimed" : "To claim" })
        ]));
      }
      var names = c.by.map(function (id) { var x = E.trailById(id); return x.name + " (" + x.difficulty + ")"; });
      cells.push(el("div", { class: "tl-slot tl-pick" + (c.done ? " done" : " todo") }, [
        c.done ? badgeEl(c.by[0], 44) : el("span", { class: "tl-empty", "aria-hidden": "true", text: "?" }),
        el("span", { class: "tl-txt" }, [el("b", { text: c.done ? names.join(" + ") : "Your pick" }), el("small", { text: c.done ? (c.by.length > 1 ? "Two easier trails count here" : E.bandOf(E.trailById(c.by[0]).difficulty) !== b ? "A harder trail counts here" : "Your pick") : "Any open " + bandName(b) + "-point trail" })]),
        el("span", { class: "tl-state", text: c.done ? "\u2713 Filled" : "Open" })
      ]));
      ul.append(el("li", { class: "tl-row" }, cells));
    });
    return el("div", { class: "tl-wrap" }, [
      el("p", { class: "tl-head" }, [el("i", { style: "background:" + p.color }), el("b", { text: p.name }), document.createTextNode(" \u00b7 " + pr.filled + " of " + pr.need + " trails")]),
      ul
    ]);
  }
  function showLists(first) {
    var ps = g.players.slice();
    if (first) ps.sort(function (a, b) { return (b.id === first.id) - (a.id === first.id); });
    var kids = [el("p", { class: "tl-rules", text: "Each driver needs " + listNeed() + " trails: the ones dealt to them, one for each difficulty, which nobody else can claim, and as many of their own pick, one for each difficulty. A spare harder trail fills an easier pick. Two spare trails from the difficulty just below fill a harder pick." })];
    ps.forEach(function (p) { kids.push(listEl(p)); });
    openSheet("Trail lists", "First to finish all " + listNeed() + " wins", kids);
    // The lists sheet is compact (rows, badges, rules text) so two drivers' lists fit a phone, and it
    // lays the drivers side by side where the screen is wide. It still scrolls when it can't fit.
    var sh = $("#sheet"); sh.classList.add("lists-sheet"); sh.scrollTop = 0;
  }
  // The Trails key: one page per driver, a quick picture of what they hold and what they still need.
  // Full colour = claimed, grey = dealt and still to claim, an empty ring = a pick still open.
  // Swipe sideways (or tap a name) for the other drivers.
  function bookViewer() {
    if (ui.online) return g.players[ui.online.you] || g.players[0];
    var p = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : g.phase === "play" ? E.current(g) : g.players[g.winner] || g.players[0];
    if (p && p.cpu) { var hs = g.players.filter(function (q) { return !q.cpu; }); if (hs.length === 1) p = hs[0]; }
    return p || g.players[0];
  }
  function bookPage(p) {
    var note = el("p", { class: "tb-note", "aria-live": "polite", text: "Tap a badge for its name." }), on = null;
    function cell(id, grey, label, extra) {
      var t = E.trailById(id), st = D.states[t.state];
      var words = t.name + " · " + st.name + " · " + t.difficulty + " pts · " + label;
      var b = el("button", { type: "button", class: "tb-cell" + (grey ? " need" : " have"), "aria-pressed": "false", "aria-label": t.name + ", " + st.name + ", " + t.difficulty + " points, " + label, onclick: function () {
        if (on) on.setAttribute("aria-pressed", "false");
        on = b; b.setAttribute("aria-pressed", "true");
        note.replaceChildren(el("span", { text: words }), el("button", { type: "button", class: "key key-small", text: "Show on map", onclick: function () { closeSheet(); seeOnMap(t.state); } }));
      } }, [badgeEl(id, 54, grey), el("small", { text: t.state + (extra || "") })]);
      return b;
    }
    function ring(label, cap) { return el("span", { class: "tb-cell open", role: "img", "aria-label": label }, [el("i", { class: "tb-ring", "aria-hidden": "true" }), el("small", { text: cap })]); }
    var kids = [];
    if (expo()) {
      var pr = E.progress(g, p), used = {}, grid = el("div", { class: "tb-grid", style: "--bands:" + E.BANDS.length });
      grid.append(el("span", { class: "tb-side", text: "" }));
      E.BANDS.forEach(function (r, b) { grid.append(el("span", { class: "tb-band" }, [el("b", { text: bandName(b) }), el("small", { text: "pts" })])); });
      grid.append(el("span", { class: "tb-side", text: "Dealt" }));
      E.BANDS.forEach(function (r, b) {
        var a = pr.slots.filter(function (s) { return s.kind === "assigned" && s.band === b; })[0];
        if (!a) { grid.append(el("span")); return; }
        if (a.done) used[a.trail] = 1;
        grid.append(cell(a.trail, !a.done, a.done ? "claimed" : "dealt to " + p.name + ", still to claim"));
      });
      grid.append(el("span", { class: "tb-side", text: "Pick" }));
      E.BANDS.forEach(function (r, b) {
        var c = pr.slots.filter(function (s) { return s.kind === "choice" && s.band === b; })[0];
        if (!c || !c.done) { grid.append(ring("A pick still open: any open " + bandName(b) + "-point trail", "Open")); return; }
        c.by.forEach(function (id) { used[id] = 1; });
        var box = el("span", { class: "tb-stack" + (c.by.length > 1 ? " two" : "") });
        c.by.forEach(function (id) { box.append(cell(id, false, c.by.length > 1 ? "one of two easier trails filling this pick" : E.bandOf(E.trailById(id).difficulty) !== b ? "a harder trail filling this pick" : "the pick for this difficulty")); });
        grid.append(box);
      });
      kids.push(el("p", { class: "tl-head" }, [el("i", { style: "background:" + p.color }), el("b", { text: p.name }), document.createTextNode(" · " + pr.filled + " of " + pr.need + " trails")]));
      kids.push(grid);
      var spare = p.badges.filter(function (id) { return !used[id]; });
      if (spare.length) {
        var sp = el("div", { class: "tb-shelf" });
        spare.forEach(function (id) { sp.append(cell(id, false, "a spare trail")); });
        kids.push(el("h4", { class: "shelf-h", text: "Spare · " + spare.length })); kids.push(sp);
      }
    } else {
      var left = Math.max(0, g.targetScore - p.score);
      kids.push(el("p", { class: "tl-head" }, [el("i", { style: "background:" + p.color }), el("b", { text: p.name }), document.createTextNode(" · " + p.score + " of " + g.targetScore + " points")]));
      var sh = el("div", { class: "tb-shelf" });
      p.badges.forEach(function (id) { sh.append(cell(id, false, "claimed", " · " + E.trailById(id).difficulty)); });
      if (g.phase !== "over" && left > 0) sh.append(ring(left + (left === 1 ? " point" : " points") + " still to go: any open trail counts", left + " to go"));
      kids.push(sh);
      if (!p.badges.length) note.textContent = "No trails claimed yet. Any open trail counts toward " + g.targetScore + " points.";
    }
    kids.push(note);
    return el("section", { class: "tb-page", "aria-label": p.name + "'s trails" }, kids);
  }
  function trailBook(first) {
    var ps = g.players, start = Math.max(0, ps.indexOf(first || bookViewer()));
    var pager = el("div", { class: "tb-pager", tabindex: "0", role: "group", "aria-label": "Every driver's trails. Swipe sideways for the next driver." });
    var tabs = el("div", { class: "tb-tabs" + (ps.length > 2 ? " many" : ""), role: "group", "aria-label": "Drivers" });
    function mark(i) { Array.prototype.forEach.call(tabs.children, function (b, j) { b.setAttribute("aria-pressed", String(i === j)); }); }
    function go(i, quick) { pager.scrollTo({ left: i * pager.clientWidth, behavior: quick || reduced ? "auto" : "smooth" }); mark(i); }
    ps.forEach(function (p, i) {
      pager.append(bookPage(p));
      tabs.append(el("button", { type: "button", class: "tb-tab", style: "--c:" + p.color, "aria-pressed": "false", "aria-label": p.name + ", " + goalWords(p), onclick: function () { go(i); } },
        [el("i", { style: "background:" + p.color }), el("span", { text: p.name }), el("b", { text: goalShort(p) })]));
    });
    var tick = 0;
    pager.addEventListener("scroll", function () { cancelAnimationFrame(tick); tick = requestAnimationFrame(function () { if (pager.clientWidth) mark(Math.round(pager.scrollLeft / pager.clientWidth)); }); });
    pager.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault(); var i = Math.round(pager.scrollLeft / pager.clientWidth) + (e.key === "ArrowRight" ? 1 : -1);
      go(Math.max(0, Math.min(ps.length - 1, i)));
    });
    var legend = el("p", { class: "tb-legend" }, expo()
      ? [el("span", { class: "lg have", text: "Colour: claimed" }), el("span", { class: "lg need", text: "Grey: still needed" }), el("span", { class: "lg open", text: "Ring: your pick, open" })]
      : [el("span", { class: "lg have", text: "Colour: claimed" }), el("span", { class: "lg open", text: "Ring: points to go" })]);
    openSheet("Trails", ps.length > 1 ? "Swipe for the other drivers" : null, [tabs, pager, legend,
      g.phase === "play" ? el("button", { class: "key tb-find", type: "button", text: "Find a trail on the map", onclick: function () { closeSheet(); trailGuide(); } }) : null], null, "trails-sheet");
    go(start, true);
  }
  function badgeEl(id, size, grey) { var d = el("span", { class: "badge" }); d.innerHTML = window.MSGBadges.svg(id, size, { grey: grey }); return d; }
  // chunk 86: a badge on a small cream card with the trail's name under it (garage, trail guide)
  function badgeCard(id, size, grey, mark, where) {
    var t = E.trailById(id), b = badgeEl(id, size, grey);
    if (mark) b.append(mark);
    var cap = el("figcaption", { "aria-hidden": "true", text: t ? t.name : id });
    if (where && t) cap.append(el("small", { text: t.state + " · " + t.difficulty + " pts" }));
    return el("figure", { class: "bcard" + (grey ? " locked" : "") }, [b, cap]);
  }
  function ceremony(e, then, winch) {
    var p = g.players[e.player], t = E.trailById(e.trail);
    // chunk 173: a computer's (or an online rival's) claim is theirs: "Computer 1 claimed a trail",
    // "Continue" not "Keep driving", and a computer's key fills as it counts down to going on by itself
    var rival = !!p.cpu || (!!ui.online && p.id !== ui.online.you), auto = !!p.cpu && g.phase !== "over", wait = ui.fast ? 600 : 2600;
    var box = el("div", { class: "ceremony" + (rival ? " cer-rival" : ""), role: "dialog", "aria-label": "Trail claimed" }, [
      el("p", { class: "cer-kicker", text: rival ? p.name + " claimed a trail" : "Trail claimed" }),
      el("div", { class: "cer-art" }, [
        el("div", { class: "cer-rays", "aria-hidden": "true", html: window.MSGBadges.ornament("rays") }),
        badgeEl(t.id, 320)
      ]),
      el("div", { class: "cer-name" }, [
        el("h2", { text: t.name }),
        el("p", { class: "cer-place", text: (t.state === "UT" ? "Moab, " : "") + D.states[t.state].name })
      ]),
      el("div", { class: "cer-pts" }, [
        el("strong", { text: "+" + e.points + (e.points === 1 ? " pt" : " pts") }),
        el("div", { class: "cer-score" }, [el("b", { text: p.name }), el("b", { text: expo() ? goalN(p) + " / " + listNeed() + " trails" : p.score + " / " + g.targetScore })]),
        el("div", { class: "rank-bar", "aria-hidden": "true" }, [el("b", { style: "width:" + Math.min(100, 100 * goalN(p) / goalMax()) + "%" })])
      ]),
      el("button", { class: "key key-amber" + (auto ? " cer-auto" : ""), style: auto ? "--cer-wait:" + wait + "ms" : null, text: g.phase === "over" ? "See the finish" : rival ? "Continue" : "Keep driving", onclick: function () { box.remove(); if (ui.pendingWin) { ui.pendingWin = false; winScreen(); } else if (then) then(); else if (cpuActive()) runCpu(); } })
    ]);
    // The final stage has no next tray. Show its crossing within the existing
    // art space so the score and Continue button never shift or wait.
    if (!reduced && !ui.skip && !(auto && ui.fast)) {
      var art = box.querySelector(".cer-art");
      art.style.setProperty("--crossing", winch ? "1540ms" : "1140ms");
      art.append(window.MSGTray.finishScene(t, p.rig, winch));
      art.classList.add("crossing");
    }
    // chunk 194: the claim screen stands alone: a turn callout or a stage stamp still fading (a computer
    // on Faster claims within a second of its turn starting) no longer sits over it
    $$(".callout, .stamp").forEach(function (n) { n.remove(); });
    document.body.append(box);
    if (window.MSGDash) { window.MSGDash.sfx.clunk(); setTimeout(window.MSGDash.sfx.tick, 160); setTimeout(window.MSGDash.sfx.tick, 300); }
    box.querySelector("button").focus();
    if (auto) setTimeout(function () { if (box.isConnected) box.querySelector("button").click(); }, wait);
  }

  // ---------- pass & play hand-off ----------
  function callout(p) {
    if (!p) return;
    $$(".callout").forEach(function (n) { n.remove(); });
    var c = el("div", { class: "callout", "aria-hidden": "true" }, [
      el("i", { style: "background:" + p.color }),
      el("span", { class: "callout-r", text: "Round " + g.round }),
      el("b", { text: p.name }),
      el("span", { class: "callout-s", text: goalShort(p) + (expo() ? " trails" : "") + " · " + D.states[p.at].name })
    ]);
    // landscape phones: the side column's first trail and Run it sit in the screen's middle, so the
    // callout centres over the map instead (chunk 137)
    var mw = isShortLand() && $(".map-wrap"), mr = mw && mw.getBoundingClientRect();
    if (mr && mr.width > 200) { c.classList.add("callout-map"); c.style.left = Math.round(mr.left + mr.width / 2) + "px"; c.style.top = Math.round(Math.max(mr.top, 0) + 12) + "px"; c.style.maxWidth = Math.round(mr.width - 16) + "px"; }
    document.body.append(c);
    setTimeout(function () { c.remove(); }, reduced ? 900 : 1700);
    // Chunk 141: the turn line gets the same pill as the "Next · …" line, so it reads over busy states
    var live = $("#map-hint"); if (live) { live.textContent = ""; live.append(el("span", { class: "map-turn-line", text: p.name + "'s turn, round " + g.round })); }
    // then back to the next-move hint (the line is a live region, so screen readers hear both)
    setTimeout(function () { if (g && g.phase === "play" && !$("#screen-game").hidden) mapHint(E.current(g)); }, reduced ? 900 : 1700);
  }
  // ---------- recap: what happened since this driver's last turn ----------
  function logTop() { var l = g.log[g.log.length - 1]; return l ? (l.n || g.log.length) : 0; }
  function markSeen(pid) { ui.seen = ui.seen || {}; ui.seen[pid] = logTop(); }
  function recapLines(p) {
    ui.seen = ui.seen || {};
    if (ui.seen[p.id] == null) { markSeen(p.id); return []; }
    var since = ui.seen[p.id], out = [];
    g.log.forEach(function (l, i) {
      var n = l.n || i + 1; if (n <= since) return;
      var m = /^(.*) drove to (.*)\.$/.exec(l.text), last = out[out.length - 1];
      if (m && last && last.who === m[1] && last.route) { last.route.push(m[2]); return; }
      if (m) { out.push({ who: m[1], route: [m[2]], kind: "move" }); return; }
      // chunk 154: "…'s turn ended in Utah after a failed run." repeats the failure line just above it
      var te = /^(.*)'s turn ended in .* after (a failed run|getting stuck)\.$/.exec(l.text);
      if (te && last && last.kind === "bad" && last.text && last.text.indexOf(te[1] + " ") === 0) return;
      out.push({ text: l.text, kind: l.kind });
    });
    markSeen(p.id);
    out = out.map(function (o) { return o.route ? { kind: "move", text: o.who + " drove to " + (o.route.length > 3 ? o.route.slice(0, 1).concat("…", o.route.slice(-2)).join(" → ") : o.route.join(" → ")) + "." } : o; });
    return out.slice(-7);
  }
  function recapEl(lines) {
    if (!lines.length) return null;
    var ul = el("ul", { class: "recap-list" }), early = lines.length - 4;
    // chunk 128: on short landscape screens (CSS) only the last 4 lines show, with "+3 earlier" under them
    lines.forEach(function (l, i) { var li = el("li", { class: "k-" + l.kind + (i < early ? " recap-early" : ""), text: l.text }); li.style.setProperty("--i", i); ul.append(li); });
    return el("div", { class: "recap", role: "status" }, [el("h3", { text: "Since your last turn" }), ul,
      early > 0 ? el("p", { class: "recap-more", "aria-hidden": "true", text: "+" + early + " earlier in the Trail log" }) : null]);
  }
  // ---------- quick rules: tap (or long-press on buttons) anything with data-tip ----------
  function showTip(node) {
    var t = node.getAttribute("data-tip"); if (!t) return;
    var old = $("#tip"); if (old) old.remove();
    var r = node.getBoundingClientRect();
    var tip = el("div", { id: "tip", class: "tip", role: "tooltip" }, [el("p", { text: t }),
      el("button", { class: "tip-more", text: "How to play", onclick: function () { tip.remove(); howTo(); } })]);
    document.body.append(tip);
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    var y = r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8;
    tip.style.left = x + "px"; tip.style.top = y + "px";
    clearTimeout(showTip.t); showTip.t = setTimeout(function () { tip.remove(); }, 6000);
  }
  function initTips() {
    var press = null;
    document.addEventListener("click", function (e) {
      var tipEl = $("#tip"); if (tipEl && !tipEl.contains(e.target)) tipEl.remove();
      if (ui.tipped) { ui.tipped = false; e.preventDefault(); e.stopPropagation(); return; }
      var n = e.target.closest && e.target.closest("[data-tip]");
      if (n && !n.closest("button, a, [role=switch], [role=slider]") ) showTip(n);
    }, true);
    // long-press (or right-click) shows a button's tip without pressing it
    document.addEventListener("pointerdown", function (e) {
      var n = e.target.closest && e.target.closest("button[data-tip]"); if (!n) return;
      press = setTimeout(function () { ui.tipped = true; showTip(n); }, 520);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { document.addEventListener(t, function () { clearTimeout(press); }, true); });
    document.addEventListener("contextmenu", function (e) { var n = e.target.closest && e.target.closest("[data-tip]"); if (n) { e.preventDefault(); showTip(n); } });
  }
  function humans() { return g.players.filter(function (p) { return !p.cpu; }).length; }
  function maybeHandoff() {
    if (g.phase !== "play") return;
    var p = E.current(g);
    if (p.cpu) { callout(p); runCpu(reduced ? 900 : ui.fast ? 700 : 1500); return; }
    if (humans() < 2) { yourTurn(p); refresh(); callout(p); return; }
    var box = $("#handoff");
    box.textContent = "";
    box.append(el("div", {}, [
      el("div", { class: "ho-card" }, [ // chunk 80: the owner's card style (cream, inner rule, tan title bar)
        el("img", { src: rigArt(rig(p.rig)), alt: "", class: "deckle" }),
        el("h2", { text: p.name + ", you're up" }),
        el("p", { class: "ho-pass", text: "Pass the device. Round " + g.round + " · " + (expo() ? goalWords(p) : p.score + " / " + g.targetScore + " points") }),
        handoffWhere(p),
        recapEl(recapLines(p))
      ]),
      el("button", { class: "key key-amber", text: "Start my turn", onclick: function () { box.hidden = true; ui.deskKey = null; refresh(); callout(p); coach(); } })
    ]));
    box.hidden = false;
    var b = box.querySelector("button"); if (b) b.focus();
  }

  // Chunk 71: the incoming driver sees where they are, what this turn holds and the "Next" suggestion.
  function handoffWhere(p) {
    if (!g.t || !p.at || !D.states[p.at]) return null;
    var left = E.left(g), lamps = el("span", { class: "ho-lamps", "aria-hidden": "true" });
    for (var i = 0; i < Math.min(left, 8); i++) lamps.append(el("i"));
    var bits = [left + " action" + (left === 1 ? "" : "s") + " (" + p.tc + ")"];
    if (p.gear.length) bits.push(p.gear.length + " gear card" + (p.gear.length === 1 ? "" : "s"));
    if (p.damage) bits.push(p.damage + " damage");
    var nm = nextMove(p), next = nm ? nm.text.replace(/^Next · /, "Next: ") : "";
    return el("div", { class: "ho-where" }, [
      el("p", { class: "ho-at", text: "You're in " + D.states[p.at].name + (p.mustClear ? " · obstacle" : "") }),
      el("p", { class: "ho-meta" }, [lamps, document.createTextNode(bits.join(" · "))]),
      next ? el("p", { class: "ho-next", text: next }) : null
    ]);
  }

  // Chunk 75: solo and online turns get what the pass-and-play hand-off gives: a dismissable
  // "Your turn" card (where you are, what this turn holds, the Next suggestion, what happened since).
  function yourTurn(p) {
    var lines = recapLines(p);
    // chunk 202: a computer turn that ends in a stamp hands off twice (after the stamp, and when
    // its loop ends); the second finds every line seen, so keep the first summary of this turn
    if (!lines.length && ui.yt && ui.yt.pid === p.id && ui.yt.round === g.round && ui.yt.lines.length) return;
    ui.yt =ui.guide && !lines.length ? null : { pid: p.id, round: g.round, lines: lines };
  }
  // Chunk 171: on short portrait phones (up to 700 px tall) the summary took about 190 px of the
  // Here drawer and pushed the first trail's Run it to the dock: there it drops a "Next" line that
  // only points at the Here card under it, and shows the last 2 lines since your last turn.
  function shortPhone() { return isPhone() && window.innerHeight <= 700; }
  function yourTurnCard(p) {
    var tight = shortPhone(), where = handoffWhere(p);
    if (tight && where) { var nx = where.querySelector(".ho-next"), nm = nextMove(p); if (nx && nm && nm.tap === p.at) nx.remove(); }
    var kids = [
      el("button", { class: "key key-small recap-x", text: "Got it", "aria-label": "Dismiss the turn summary", onclick: function () { ui.yt = null; renderSide(); } }),
      el("p", { class: "yt-kicker", text: "Your turn · round " + g.round }),
      where
    ];
    var lines = ui.yt.lines, shown = lines.slice(tight ? -2 : -4);
    if (shown.length) {
      var ul = el("ul", { class: "recap-list" });
      shown.forEach(function (l, i) { var li = el("li", { class: "k-" + l.kind, text: l.text }); li.style.setProperty("--i", i); ul.append(li); });
      kids.push(el("h4", { class: "yt-since", text: "Since your last turn" }), ul);
      if (lines.length > shown.length) kids.push(el("p", { class: "yt-more", text: "+" + (lines.length - shown.length) + " earlier in the Trail log" }));
    }
    return el("section", { class: "card yt-card", role: "status", "aria-label": "Your turn" }, kids);
  }

  // ---------- online (server owns the game) ----------
  function myTurn() {
    if (!ui.online || !g) return true;
    var seat = g.phase === "setup" ? g.setupOrder[g.setupIndex] : g.turn;
    return seat === ui.online.you;
  }
  function actOnline(a) {
    if (!myTurn()) { toast("It's not your turn."); return { ok: false }; }
    window.MSGOnline.call("act", { code: ui.online.code, action: a }).then(function (r) { if (r.error) toast(r.error); });
    return { ok: true };
  }
  function onState(st) {
    if (!st || !st.room) return;
    if (!st.game) { ui.lobby = st; renderLobby(); return; }
    var first = !g || !ui.online || ui.online.code !== st.room.code;
    var before = g ? g.turn : null, phaseBefore = g ? g.phase : null;
    ui.online = { code: st.room.code, you: st.you, room: st.room };
    g = st.game;
    try { history.replaceState(null, "", "?room=" + st.room.code); } catch (e) { /* ignore */ }
    if (first) { closeSheet(); enterGame(); if (st.events && st.events.length) announce([]); return; }
    after(st.events || [], before, phaseBefore, false);
  }
  function goOnline() {
    var O = window.MSGOnline;
    O.on("status", netStatus);
    O.on("react", showReaction);
    return O.connect(onState, function (m) { toast(m); });
  }
  // Lost the server mid-game: say so, and rejoin the room as soon as the socket is back.
  function netStatus(st) {
    var b = $("#net-badge");
    if (st === "reconnecting") {
      if (!b) { b = el("div", { id: "net-badge", class: "offline-badge net-badge", role: "status" }); document.body.append(b); }
      b.textContent = navigator.onLine === false ? "Offline · waiting for signal…" : "Reconnecting to the server…";
      b.hidden = false;
      return;
    }
    if (b) b.remove();
    var code = ui.online ? ui.online.code : ui.lobby && ui.lobby.room ? ui.lobby.room.code : null;
    if (code) window.MSGOnline.call("join", { code: code }).then(function (r) { if (r.error) toast(r.error); else toast("Back online."); });
    else if (!$("#screen-home").hidden) rejoinCard();
  }
  // Quick reactions: five emotes anyone in the room can send on someone else's turn.
  function showReaction(r) {
    if (!ui.online || !g || !g.players[r.seat]) return;
    var emo = window.MSGOnline.emotes[r.emote]; if (!emo) return;
    var p = g.players[r.seat], chip = $$("#scores .score")[r.seat];
    var bub = el("div", { class: "react-bubble", role: "status", "aria-label": p.name + " reacted " + emo }, [el("span", { text: emo }), el("small", { text: r.seat === ui.online.you ? "you" : p.name })]);
    bub.style.borderColor = p.color;
    var box = chip ? chip.getBoundingClientRect() : null;
    document.body.append(bub);
    var w = bub.offsetWidth || 80;
    if (box && box.width) { bub.style.left = Math.max(8, Math.min(innerWidth - w - 8, box.left + box.width / 2 - w / 2)) + "px"; bub.style.top = (box.bottom + 6) + "px"; }
    else { bub.style.left = Math.max(8, innerWidth / 2 - w / 2) + "px"; bub.style.top = "30%"; }
    if (!pref("nobuzz") && navigator.vibrate && r.seat !== ui.online.you && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) try { navigator.vibrate(12); } catch (e) { /* ignore */ }
    setTimeout(function () { bub.remove(); }, 2200);
  }
  function reactRow(sent) {
    var last = 0;
    return el("div", { class: "react-row", role: "group", "aria-label": "Send a reaction" }, window.MSGOnline.emotes.map(function (e, i) {
      return el("button", { class: "react-key", "aria-label": "React " + e, text: e, onclick: function () {
        if (Date.now() - last < 1000) return; last = Date.now();
        window.MSGOnline.call("react", { code: ui.online.code, emote: i }).then(function (r) { if (r.error) toast(r.error); });
        if (sent) sent();
      } });
    }));
  }
  function onlineMenu() {
    if (!window.MSGOnline.signedIn()) {
      openSheet("Play online", "Uses your MJ Games account", [
        el("p", { text: "Sign in on the Naval Warfare tab first. The same account works here, and your games follow you between devices." }),
        el("a", { class: "key key-amber", href: "../../../", text: "Sign in on Naval Warfare" })
      ]);
      return;
    }
    var code = el("input", { type: "text", maxlength: "4", placeholder: "CODE", "aria-label": "Room code", class: "code-input", autocapitalize: "characters" });
    var mine = el("div", { class: "my-rooms" }, [el("p", { class: "sub", text: "Connecting…" })]);
    openSheet("Play online", "Signed in as " + window.MSGOnline.user(), [
      el("button", { class: "key key-amber", text: "Create a room", onclick: function () { closeSheet(); openSetup(true); } }),
      el("div", { class: "row join-row" }, [code, el("button", { class: "key", text: "Join", onclick: function () { joinRoom(code.value); } })]),
      el("h3", { text: "Your games" }), mine
    ]);
    goOnline().then(function () { return window.MSGOnline.call("mine"); }).then(function (r) {
      mine.textContent = "";
      if (r.error) { mine.append(el("p", { class: "sub", text: r.error })); return; }
      if (!r.rooms.length) mine.append(el("p", { class: "sub", text: "No online games yet." }));
      r.rooms.forEach(function (rm) {
        mine.append(el("button", { class: "key room-btn" + (rm.yourTurn ? " key-amber" : ""), onclick: function () { joinRoom(rm.code); } }, [
          el("b", { text: rm.code }), el("span", { text: rm.names.join(" · ") }), el("small", { text: rm.over ? "finished" : rm.yourTurn ? "your turn" : rm.started ? "in progress" : "in the lobby" })
        ]));
      });
    }).catch(function (e) { mine.textContent = ""; mine.append(el("p", { class: "sub", text: e.message })); });
  }
  // Home: "Your online games" card, so a game in progress is one tap away.
  function rejoinCard() {
    var box = $("#rejoin");
    if (!box || window.MSG_STANDALONE || !window.MSGOnline.signedIn() || navigator.onLine === false) return;
    goOnline().then(function () { return window.MSGOnline.call("mine"); }).then(function (r) {
      box.textContent = "";
      var live = (r.rooms || []).filter(function (rm) { return !rm.over; }).slice(0, 3);
      if (!live.length || $("#screen-home").hidden) { box.hidden = true; return; }
      var mineTurn = live.filter(function (rm) { return rm.yourTurn; }).length;
      box.append(el("h3", { text: mineTurn ? (mineTurn > 1 ? mineTurn + " games are" : "A game is") + " waiting on you" : "Your online games" }));
      live.forEach(function (rm) {
        box.append(el("button", { class: "key room-btn" + (rm.yourTurn ? " key-amber" : ""), onclick: function () { joinRoom(rm.code); } }, [
          el("b", { text: rm.code }), el("span", { text: rm.names.join(" · ") }), el("small", { text: rm.yourTurn ? "your turn" : rm.started ? "in progress" : "in the lobby" })
        ]));
      });
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }
  function joinRoom(code) {
    code = String(code || "").trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) { toast("Room codes are 4 letters."); return; }
    goOnline().then(function () { return window.MSGOnline.call("join", { code: code }); }).then(function (r) { if (r.error) toast(r.error); })
      .catch(function (e) { toast(e.message); });
  }
  function createRoom(seats, target, mode) {
    show("home");
    goOnline().then(function () { return window.MSGOnline.call("create", { seats: seats, targetScore: target, mode: mode === "expedition" ? "expedition" : "points" }); })
      .then(function (r) { if (r.error) toast(r.error); }).catch(function (e) { toast(e.message); });
  }
  function renderLobby() {
    var st = ui.lobby, room = st.room, link = location.origin + location.pathname + "?room=" + room.code;
    var seats = el("ol", { class: "lobby-seats" }, room.seats.map(function (s, i) {
      return el("li", {}, [el("i", { class: "seat-dot", style: "background:" + D.COLORS[i] }),
        el("img", { src: rigArt(rig(s.rig)), alt: "" }),
        el("span", { text: s.name + (s.you ? " (you)" : "") }),
        el("small", { text: s.kind === "human" ? (s.taken ? rigName(s.rig) : "waiting…") : s.kind === "boss" ? "Trail Boss (CPU)" : "Weekend Wheeler (CPU)" })]);
    }));
    var kids = [
      el("p", { class: "room-code", text: room.code }),
      el("p", { class: "sub", text: "Share this code, or the link, with the other drivers." }),
      el("div", { class: "row" }, [
        el("button", { class: "key key-small", text: "Copy link", onclick: function () {
          // No share sheet and no clipboard (or copying refused): say so and point at the code.
          var noCopy = function () { toast("Couldn't copy the link. Share the code " + room.code + " instead."); };
          if (navigator.share) navigator.share({ title: "Mud, Steel & Glory", text: "Join my game: " + room.code, url: link }).catch(function () {});
          else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { toast("Link copied."); }, noCopy);
          else noCopy();
        } })
      ]),
      seats
    ];
    var mine = room.seats.filter(function (s) { return s.you; })[0];
    if (mine) {
      var row = el("div", { class: "rig-row" });
      D.rigs.forEach(function (r) { row.append(el("button", { class: "rig-pick", "aria-pressed": String(mine.rig === r.id), onclick: function () { window.MSGOnline.call("rig", { code: room.code, rig: r.id }); } }, [el("img", { src: rigArt(r), alt: "", loading: "lazy" }), rigCaption(r)])); });
      kids.push(el("p", { class: "sub", text: "Your rig:" }), row);
    }
    var ready = room.seats.every(function (s) { return s.kind !== "human" || s.taken; });
    if (room.host) kids.push(el("button", { class: "key key-amber", disabled: ready ? null : "", text: ready ? "Start the game" : "Waiting for drivers…", onclick: function () { window.MSGOnline.call("start", { code: room.code }).then(function (r) { if (r.error) toast(r.error); }); } }));
    else kids.push(el("p", { class: "sub", text: "Waiting for the host to start." }));
    openSheet("Room " + room.code, "Online lobby", kids);
  }

  // ---------- computer drivers ----------
  var cpuTimer = null;
  function cpuActive() { return g && !ui.online && (g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]].cpu : g.phase === "play" && E.current(g).cpu); }
  // chunk 170: delay (ms) lets the turn callout finish before the computer's first move
  function runCpu(delay) {
    if (cpuTimer || !cpuActive()) return;
    var who = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : E.current(g);
    showCpuBar(who);
    var steps = 0;
    function step() {
      cpuTimer = null;
      if (!cpuActive() || $("#sheet").hidden === false && document.querySelector(".ceremony")) { if (cpuActive()) cpuTimer = setTimeout(step, 600); else hideCpuBar(); return; }
      if (document.querySelector(".ceremony")) { cpuTimer = setTimeout(step, 600); return; }
      var cur = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : E.current(g);
      if (cur !== who && cur.cpu) { who = cur; showCpuBar(who); steps = 0; }
      var a, guard = 0;
      do { // Skip: play the rest of the computer's turn at once (stops at a human's turn or a ceremony)
        a = window.MSGAI.next(g, cur.level || "boss");
        var r = act(a, true);
        if (!r.ok) act(g.attempt ? { type: "commit" } : g.phase === "setup" ? window.MSGAI.next(g, "boss") : { type: "endTurn" }, true);
        if (++steps > 80 && cpuActive() && g.phase === "play") { act({ type: "endTurn" }, true); steps = 0; }
        cur = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : E.current(g);
      } while (ui.skip && cpuActive() && cur === who && !document.querySelector(".ceremony") && ++guard < 400);
      if (ui.skip && (!cpuActive() || cur !== who)) ui.skip = false;
      if (cpuActive()) cpuTimer = setTimeout(step, ui.fast ? 60 : (a.type === "move" ? 520 : a.type === "commit" ? 900 : 420));
      else { hideCpuBar(); if (g.phase === "play") maybeHandoff(); }
    }
    if (delay > 0) cpuTimer = setTimeout(step, delay); else step();
  }
  function showCpuBar(p) {
    var bar = $("#cpu-bar") || el("div", { id: "cpu-bar", class: "cpu-bar", role: "status" });
    bar.textContent = ""; delete bar.dataset.label; bar.classList.remove("with-react");
    bar.append(el("i", { style: "background:" + p.color }), el("span", { class: "cpu-who", text: p.name + " is driving…" }),
      el("button", { class: "key key-small", text: ui.fast ? "Normal" : "Faster", onclick: function () { ui.fast = !ui.fast; showCpuBar(p); } }),
      el("button", { class: "key key-small key-amber", text: "Skip", onclick: function () { ui.skip = true; } }));
    document.body.append(bar);
    document.body.classList.add("cpu-turn");
    placeCpuBar();
  }
  // Chunk 160: off portrait phones the "is driving…" bar sat at the screen's top centre, over the
  // drivers' chips (on a landscape phone it hid Driver 1's chip). It now sits at the foot of the map,
  // centred on it and no wider than it; portrait phones keep it over the dock (CSS).
  function placeCpuBar() {
    var bar = $("#cpu-bar"), wrap = $("#map-wrap"); if (!bar) return placeFlash();
    var st = bar.style;
    if (isPhone() || !wrap || !wrap.offsetWidth) {
      st.left = st.top = st.maxWidth = ""; bar.classList.remove("on-map");
      // portrait: with a drawer open the bar sits on the map just above it, not over its first lines
      var sd = $("#side"), open = isPhone() && sd && sd.classList.contains("open");
      st.bottom = open ? Math.round((parseFloat(getComputedStyle(sd).bottom) || 0) + sd.offsetHeight + 8) + "px" : "";
      return;
    }
    var r = wrap.getBoundingClientRect();
    st.left = Math.round(r.left + r.width / 2) + "px"; st.top = "auto"; st.bottom = Math.max(8, Math.round(innerHeight - r.bottom + 10)) + "px"; st.maxWidth = Math.round(r.width - 20) + "px";
    bar.classList.add("on-map");
    placeFlash();
  }
  // Chunk 179: off portrait phones a failed run's flash card sits at the foot of the map (no wider
  // than it), above the computer's bar, and the toast rises above it (--flash-top in css/app.css)
  function placeFlash() {
    var f = document.querySelector(".run-flash:not(.out)"), wrap = $("#map-wrap");
    if (!f || isPhone() || !wrap || !wrap.offsetWidth) return;
    var r = wrap.getBoundingClientRect(), bar = $("#cpu-bar"), br = bar && bar.classList.contains("on-map") ? bar.getBoundingClientRect() : null;
    var bottom = br && br.height ? Math.round(innerHeight - br.top + 8) : Math.max(8, Math.round(innerHeight - r.bottom + 10));
    f.classList.add("on-map");
    f.style.left = Math.round(r.left + r.width / 2) + "px"; f.style.bottom = bottom + "px"; f.style.width = Math.round(Math.min(440, r.width - 20)) + "px";
    var t = $("#toast"); t.classList.add("over-flash");
    t.style.left = f.style.left; t.style.bottom = (bottom + f.offsetHeight + 8) + "px"; // the card's resting place (it slides up 12 px as it opens) t.style.maxWidth = Math.round(r.width - 20) + "px";
  }
  function hideCpuBar() { var b = $("#cpu-bar"); if (b) b.remove(); document.body.classList.remove("cpu-turn"); }

  // ---------- map ----------
  var map = {};
  // Relief and contours from Matplotlib Basemap's us_25m.dem (2.5 arc minutes).
  // Natural Earth 1:10m rivers and lakes. Same Albers transform as tools/us-map/build.py.
  // One local texture, no runtime terrain generation or filters in the pan/zoom path.
  var ATLAS = "assets/atlas.webp";
  // Shared engraved margin. These shapes never enter the state hit layer,
  // route graph, score calculations or saved games.
  function neighborLand(id) {
    var geo=window.MSGNeighbors;
    var group=sv("g",{class:"neighbor-land","aria-hidden":"true","pointer-events":"none"});
    var hatch=sv("pattern",{id:id,patternUnits:"userSpaceOnUse",width:5,height:5});
    hatch.append(sv("rect",{width:5,height:5,fill:"#c9c9bf"}),
      sv("path",{d:"M-1 1L1 -1M0 5L5 0M4 6L6 4",stroke:"#73776f","stroke-opacity":.26,"stroke-width":.65}));
    var defs=sv("defs"); defs.append(hatch); group.append(defs);
    ["coasts","canada","mexico"].forEach(function(country) {
      group.append(sv("path",{class:"neighbor "+country,d:geo[country],fill:"url(#"+id+")","fill-rule":"evenodd"}));
    });
    group.append(sv("path",{class:"province-lines",d:geo.divisions}),
      sv("path",{class:"border-rivers",d:geo.rivers}));
    [["CANADA",394,31,6],["MEXICO",305,541,25]].forEach(function(row){
      var name=sv("text",{class:"country-"+row[0],transform:"translate("+row[1]+" "+row[2]+") rotate("+row[3]+")","text-anchor":"middle"});
      name.textContent=row[0]; group.append(name);
    });
    return group;
  }
  // Portrait Fit has more vertical room than the lower 48. Continue the
  // geography beyond the original print and feather its ends into the page.
  function pageMargins() {
    var g = sv("g", {class:"atlas-margins","pointer-events":"none","aria-hidden":"true"});
    var grad = sv("linearGradient",{id:"paper-edge",x1:"0",y1:"0",x2:"0",y2:"1"});
    [0,1].forEach(function(i){
      grad.append(sv("stop",{offset:i,"stop-color":"var(--ivory)","stop-opacity":i}));
    });
    var defs=sv("defs"); defs.append(grad); g.append(defs);
    [0,M.h].forEach(function(y){
      var layer=sv("g",{transform:"translate(0 "+y+") scale(1 "+(y?1:-1)+")"});
      layer.append(sv("rect",{x:0,y:72,width:M.w,height:135,fill:"url(#paper-edge)"}),
        sv("rect",{x:0,y:206,width:M.w,height:3000,fill:"var(--ivory)"}));
      g.append(layer);
    });
    return g;
  }
  function inkD() {
    return map.inkD || (map.inkD = Object.keys(M.states).map(function (k) { return M.states[k].d; }).join(" "));
  }
  function atlasDefs(defs) {
    function ramp(id, light, dark) {
      var grad = sv("linearGradient", { id: id, x2: "0%", y2: "100%" });
      grad.append(sv("stop", { offset: 0, "stop-color": "var(--" + light + ")" }),
                  sv("stop", { offset: 1, "stop-color": "var(--" + dark + ")" }));
      defs.append(grad);
    }
    ramp("sea-wash", "sea", "sea-deep");
    ramp("leather-tile", "mud-hi", "mud-dark");
    ramp("token-light", "white", "mud");
    // Subtle regional washes also give the board a paper fallback while the image loads.
    var regions = {desert:"amber-hi", rockies:"snow", north:"moss", plains:"wheat", south:"hide", east:"forest-hi", gulf:"sea"};
    Object.keys(regions).forEach(function (id) { ramp("w-" + id, "ivory", regions[id]); });
    var terrain = { R:"copper", S:"lamp-hi", N:"white", W:"water", M:"mud" };
    Object.keys(terrain).forEach(function (id) { ramp("tx-" + id, terrain[id], "ivory"); });
  }
  function region(s) {
    if (s.x < 355) return s.y > 250 ? "desert" : s.x < 180 ? "north" : "rockies";
    if (s.y > 485) return "gulf";
    if (s.x < 580) return "plains";
    return s.y > 360 ? "south" : "east";
  }
  // Lettering uses the same 1000 × 630 Albers sheet as the relief. Text remains
  // decorative: state boundaries are the only geographic hit targets.
  function atlasLettering() {
    var layer = sv("g", { class:"atlas-names", "aria-hidden":"true", "pointer-events":"none" });
    map.names = [];
    [
      ["PACIFIC OCEAN",51,422,55,"sea"],
      ["ATLANTIC OCEAN",929,374,-57,"sea"],
      ["GULF OF MEXICO",637,591,0,"sea"],
      ["CASCADES",75,156,102],
      ["SIERRA NEVADA",104,294,57],
      ["GREAT BASIN",179,240,8],
      ["ROCKY MOUNTAINS",261,188,66],
      ["GREAT PLAINS",478,226,86],
      ["OZARKS",555,360,3],
      ["APPALACHIANS",763,355,-44],
      ["GREAT LAKES",686,141,15,"sea"],
      ["MOJAVE",148,343,15],
      ["RIO GRANDE",372,467,42],
      ["MISSISSIPPI",598,366,99]
    ].forEach(function (item) {
      var text = sv("text", { class:item[4] || "land", "text-anchor":"middle",
        transform:"translate("+item[1]+" "+item[2]+") rotate("+item[3]+")" });
      text.textContent = item[0];
      layer.append(text);
      map.names.push({ text:text, x:item[1], y:item[2], angle:item[3] * Math.PI / 180, half:item[0].length * 3.55 });
    });
    var rose = sv("g", { class:"atlas-rose", transform:"translate(80 539)" });
    [34,28].forEach(function (r) { rose.append(sv("circle", {r:r, fill:"none", stroke:"currentColor", "stroke-width":1.2})); });
    for (var i=0;i<8;i++) {
      var hand = sv("g",{transform:"rotate("+i*45+")"}), len = i%2 ? 24 : 43;
      hand.append(sv("path",{d:"M0 0L-6 -6 0 -"+len+" 6 -6Z",fill:"var(--ivory)",stroke:"currentColor"}),
        sv("path",{d:"M0 0V-"+len+"L6 -6Z",fill:i===0?"var(--amber-lo)":"currentColor"}));
      rose.append(hand);
    }
    var north = sv("text", {y:-47,"text-anchor":"middle"});
    north.textContent="N"; rose.append(north); layer.append(rose);
    return layer;
  }
  function clearLettering() {
    if (!map.names) return;
    var occupied = Object.keys(M.states).map(function (k) {
      var s=M.states[k]; return [s.x,s.y,18];
    });
    $$(".token",map.toks).forEach(function (t) {
      var xy=tokXY(M.states[t.dataset.at],ui.tokScale || 1,+t.dataset.i,+t.dataset.n,t.dataset.at);
      occupied.push([xy[0],xy[1],21*(ui.tokScale || 1)]);
    });
    map.names.forEach(function (label) {
      var c=Math.cos(label.angle), sn=Math.sin(label.angle);
      var covered=occupied.some(function (p) {
        var x=p[0]-label.x,y=p[1]-label.y;
        return Math.abs(x*c+y*sn)<label.half+p[2] && Math.abs(y*c-x*sn)<p[2]+5;
      });
      label.text.style.display=covered ? "none" : "";
    });
  }

  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  // Preview only. Costs and actual movement are still decided by the engine.
  function routePlan(path) {
    var moves=path.length-1;
    var free=g.t.fx["gas-cans"] ? Math.max(0,3-g.t.freeMoves) : 0;
    var stop=path.findIndex(function(k,i){ return i>0 && D.states[k].kind==="obstacle"; });
    var can=Math.min(moves,E.left(g)+free,stop<0?moves:stop,ui.online?1:moves);
    return {moves:moves,can:can,cost:Math.max(0,can-free), obstacle:stop>0 && stop===can};
  }
  function routeSummary(path,plan) {
    var n=plan.moves, k=path[n], end=path[plan.can];
    var words=plural(n,"move");
    if (!plan.can) return words+" · No moves left";
    if (plan.can<n) {
      words+=" · "+(plan.obstacle?"Obstacle in ":"Stop in ")+D.states[end].name;
    } else if (D.states[k].kind==="trail") words+=" · "+trailsWhat(k);
    else words+=" · "+obsWhat(k,E.current(g));
    return words;
  }
  function drawRoute(me) {
    var layer=map.road;
    layer.replaceChildren();
    if (!me || !ui.route || ui.route.length<2) return;
    var path=ui.route.slice(Math.max(0,ui.route.indexOf(me.at)));
    if (path.length<2) return;
    var plan=routePlan(path);
    function trace(states,cls) {
      if (states.length<2) return;
      var d=states.map(function(k,i){
        var pt=M.states[k];return (i?"L":"M")+pt.x+" "+(pt.y+(pt.r>14?3:0));
      }).join(" ");
      layer.append(sv("path",{class:cls,d:d}));
    }
    var now=path.slice(0,plan.can+1);
    trace(path,"road-paper");
    trace(path.slice(plan.can),"road-later");
    trace(now,"road-ink");
    trace(now,"route");
    path.forEach(function(k,i){
      var pt=M.states[k], end=i===path.length-1, halt=i===plan.can && !end;
      if (!end && !halt) return;
      layer.append(sv("circle",{class:halt?"road-stop":"road-target",cx:pt.x,cy:pt.y+(pt.r>14?3:0),r:15}));
    });
  }
  function buildMap() {
    var svg = $("#map");
    svg.textContent = "";
    if (!svg.dataset.snap) { // taps on the sea or a border still find the nearest reachable state
      svg.dataset.snap = "1";
      svg.addEventListener("click", function (e) {
        if (e.target.closest && e.target.closest(".st,.neighbor-land")) return;
        if (!g || g.phase !== "play") return;
        var k = snapTap(null, e); if (k) tapState(k);
      });
    }
    svg.setAttribute("viewBox", "0 0 " + M.w + " " + M.h);
    if (ui.resetZoom) ui.resetZoom();
    var defs = sv("defs", {}), clip = sv("clipPath", { id: "land-clip" });
    atlasDefs(defs);
    var tclip = sv("clipPath", { id: "tok-clip" });
    tclip.append(sv("circle", { r: 15 }));
    defs.append(clip, tclip);
    var base = sv("g", { class: "map-base", "pointer-events": "none" });
    var fills = sv("g", { class: "map-wash" });
    var terrain = sv("g", { class: "map-terrain", "clip-path": "url(#land-clip)" });
    var hits = sv("g", {}), labels = sv("g", { "pointer-events": "none" }), marks = sv("g", {}), toks = sv("g", { "pointer-events": "none" }), lift = sv("g", { class: "marks-lift", "pointer-events": "none" });
    map.states = {};
    Object.keys(M.states).forEach(function (k) {
      var s = M.states[k], kind = D.states[k].kind;
      clip.append(sv("path", { d: s.d }));
      var f = sv("path", { d: s.d, class: "wash-edge", fill: "url(#w-" + region(s) + ")" });
      var terrainKey = kind === "trail" && stateTerrain(k);
      if (terrainKey) terrain.append(sv("path", { d: s.d, class: "tx tx-" + terrainKey, fill: "url(#tx-" + terrainKey + ")" }));
      fills.append(f);
      var grp = sv("g", { class: "st", "data-st": k, tabindex: "0", role: "button", "aria-label": D.states[k].name });
      grp.append(sv("path", { class: "fill", d: s.d, fill: "transparent" }));
      grp.addEventListener("click", function (e) { tapState(snapTap(k, e)); });
      grp.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tapState(k); } });
      hits.append(grp);
      map.states[k] = { fill: f, grp: grp };
      if (s.r > 14) {
        var t = sv("text", { class: "st-label", x: s.x, y: s.y - 13, "text-anchor": "middle" });
        t.textContent = k; labels.append(t);
      }
    });
    var bounds = { x: 0, y: 0, width: M.w, height: M.h };
    var paper = sv("image", Object.assign({ id: "topo-relief", class: "map-base-img map-topo", href: ATLAS, preserveAspectRatio: "none" }, bounds));
    map.baseUrl = ATLAS;
    paper.addEventListener("error", function () { map.baseUrl = null; paper.remove(); });
    var sea = sv("rect", Object.assign({ class: "map-sea map-grid", fill: "url(#sea-wash)" }, bounds));
    var grain = sv("g", { id: "paper-grain", class: "map-grain topo" });
    grain.append(paper);
    base.append(sea, fills, grain, neighborLand("board-hatch"), pageMargins(), terrain);
    var edges = sv("g", { class: "map-edges", "pointer-events": "none" });
    edges.append(sv("path", { class: "ink-edge topo-line idx", d: inkD() }));
    map.road = sv("g", {class:"atlas-road", "pointer-events":"none", "aria-hidden":"true"});
    svg.append(defs, base, edges, coastalWater(), atlasLettering(), hits, lift, map.road, labels, marks, toks);
    map.marks = marks; map.toks = toks; map.lift = lift; nudgeMemo = {}; map.strap = null;
  }
  function stateTerrain(k) {
    var n = {}, best = null;
    (D.states[k].trails || []).forEach(function (id) {
      E.trailById(id).stages.forEach(function (s) { if (s.terrain !== "P") n[s.terrain] = (n[s.terrain] || 0) + 1; });
    });
    Object.keys(n).forEach(function (t) { if (!best || n[t] > n[best]) best = t; });
    return best;
  }
  function calmMap() {
    return reduced || window.MSG_REDUCED || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  // Small engraved waves offshore. A single breeze passes through on each
  // drive. The atlas has no idle animation loop or invisible hit regions.
  function coastalWater() {
    var sea=sv("g",{class:"tidelines","aria-hidden":"true","pointer-events":"none"});
    [[47,355],[111,450],[655,552],[715,582],[925,327],[882,414]].forEach(function(pt){
      var ripples=sv("g",{transform:"translate("+pt.join(" ")+")"});
      ripples.append(sv("path",{d:"M-18 0q4-4 9 0t9 0t9 0t9 0M-9 5q4-3 9 0t9 0"}));
      sea.append(ripples);
    });
    return sea;
  }
  function drift(from, to, scale, terrain, active) {
    if (calmMap() || ui.skip) return;
    var layer=sv("g",{class:"travel-trace","aria-hidden":"true","pointer-events":"none"});
    var dx=to[0]-from[0], dy=to[1]-from[1];
    if (Math.hypot(dx,dy)<8) return;
    var line="M"+from.join(" ")+"L"+to.join(" ");
    layer.append(sv("path",{d:line,class:"trace-bed"}),sv("path",{d:line,class:"trace-tread"}));
    var pigment={N:"#fff",W:"#d8faff",M:"#80522f",R:"#ba9366",S:"#f6cc78"}[terrain] || "#cfaa73";
    for (var i=0;i<10;i++) {
      var u=i/11, t=1-Math.pow(1-u,3);
      var dot=sv("circle",{cx:from[0]+dx*t+Math.sin(i*7)*3,cy:from[1]+dy*t+Math.cos(i*5)*3,
        r:(3+i%3)*scale,fill:pigment,stroke:"#62472d55","stroke-width":.6});
      dot.style.animationDelay=Math.round(u*380)+"ms";
      layer.append(dot);
    }
    map.road.before(layer);
    setTimeout(function(){layer.remove();},1200);
    if (!active) return;
    $$(".tidelines path",$("#map")).forEach(function(wave){
      wave.animate([{strokeDashoffset:"0",opacity:.35},{opacity:.85},{strokeDashoffset:"-24",opacity:.35}],{duration:2200});
    });
    // A little flight of birds over the driver's region, clear of the pins layer.
    var flock=sv("g",{class:"map-flock",transform:"translate("+to[0]+" "+(to[1]+(to[1]<125?75:-78))+")",
      "pointer-events":"none","aria-hidden":"true"});
    var wing=sv("path",{d:"M-16 3q3-2 6 1q2-4 6-3M-4 -4q4-3 8 1q3-5 8-4M9 4q3-2 6 1q2-4 6-3"});
    flock.append(wing);
    var prior=$(".map-flock",$("#map")); if(prior) prior.remove();
    $(".atlas-names",$("#map")).before(flock);
    setTimeout(function(){flock.remove();},2900);
  }

  // Only the engine's public reveal event can create this field note. A
  // private Drone Survey or a map redraw never opens it.
  function discovery(events) {
    var found=events.find(function(e){return e.type==="reveal";});
    if (!found || ui.skip || g.phase!=="play") return;
    var state=found.state, ob=g.obstacles[state];
    if (!ob || !ob.revealed) return;
    var player=g.players[found.player];
    var prize=events.find(function(e){return e.type==="gear" && e.player===found.player && e.why==="exploring";});
    var tile=$('.tile[data-k="'+state+'"]',map.marks);
    if (tile && !calmMap()) {
      var face=sv("g",{class:"tile-face"});
      face.append.apply(face,Array.from(tile.children));
      tile.append(face);
      tile.prepend(sv("circle",{class:"reveal-ring",r:14}));
    }
    var title=D.states[state].name+" · "+D.TERRAIN[ob.terrain].name+" "+ob.target;
    var art=E.trailById(D.TERRAIN_ART[ob.terrain] || "t5");
    toast(title);
    var note=$("#toast");
    note.classList.add("field-find");
    note.replaceChildren(el("img",{src:art.art,alt:""}),el("div",{},[
      el("b",{text:title}),
      el("span",{text:player.name+(prize?" found "+D.gear[prize.card].name:" revealed an obstacle")})
    ]));
  }
  // Shortest drive (fewest moves, obstacle states cost more) from a state to another.
  function routeTo(from, to) {
    var dist = {}, prev = {}, q = [from]; dist[from] = 0;
    while (q.length) {
      q.sort(function (a, b) { return dist[a] - dist[b]; });
      var cur = q.shift();
      if (cur === to) break;
      D.states[cur].adj.forEach(function (n) {
        var w = 1 + (D.states[n].kind === "obstacle" && n !== to ? 3 : 0);
        if (dist[n] == null || dist[cur] + w < dist[n]) { dist[n] = dist[cur] + w; prev[n] = cur; q.push(n); }
      });
    }
    if (dist[to] == null) return null;
    var path = [to]; while (path[0] !== from) path.unshift(prev[path[0]]);
    return path;
  }
  function driveRoute(path) {
    var i = 1, game=g, driver=g.turn; ui.route = path;
    (function step() {
      if (g!==game || g.turn!==driver || ui.route!==path) return;
      if (i >= path.length || g.attempt) { ui.route = null; refresh(); return; }
      var me = E.current(g), turn = g.turn;
      var r = act({ type: "move", to: path[i] });
      if (!r.ok || g.turn !== turn || E.current(g).mustClear || ui.online) { ui.route = null; refresh(); return; }
      i++;
      setTimeout(step, reduced ? 0 : 380);
    })();
  }
  function pulseState(k) {
    var s = map.states[k]; if (!s || reduced) return;
    s.grp.animate([{ filter: "brightness(1.4)" }, { filter: "brightness(1)" }], { duration: 900 });
  }

  // A Drone Survey peek, as the person at the screen may see it: during a computer's turn on this
  // device the map shows the one person's own peeks (none with several people), never the computer's.
  function peekOf(me, k) {
    if (me && me.cpu && !ui.online) { var hs = g.players.filter(function (q) { return !q.cpu; }); me = hs.length === 1 ? hs[0] : null; }
    return me && me.peeked ? me.peeked[k] || null : null;
  }
  function renderMap() {
    var me = g.phase === "play" ? E.current(g) : null;
    var reach = {};
    if (me && !g.attempt && !E.canMove(g, me)) E.moveOptions(g, me.id).forEach(function (k) { reach[k] = true; });
    Object.keys(map.states).forEach(function (k) {
      var grp = map.states[k].grp;
      grp.classList.toggle("reach", !!reach[k]);
      grp.classList.toggle("sel", ui.sel === k);
      grp.classList.toggle("current", !!me && me.at === k && !ui.pick);
      if (g.phase === "setup") { grp.classList.toggle("reach", isStart(k)); grp.classList.toggle("no-start", !isStart(k)); }
      else grp.classList.remove("no-start");
      if (ui.pick) { var ob = g.obstacles[k]; grp.classList.toggle("reach", !!ob && !ob.revealed && !(me && me.peeked[k])); grp.classList.toggle("sel", ui.pick.chosen.indexOf(k) >= 0); }
    });
    // pins and tiles
    var count = Object.keys(g.claimed).length + " of " + D.trails.length + " trails claimed";
    if ($("#atlas-total").textContent !== count) $("#atlas-total").textContent = count;
    $("#atlas-guide").hidden = !me || !!g.attempt || !!ui.pick || watchingTurn(me);
    var marks = map.marks; marks.textContent = ""; if (map.lift) map.lift.textContent = "";
    Object.keys(M.states).forEach(function (k) {
      var s = M.states[k], st = D.states[k], cy = s.y + (s.r > 14 ? 3 : 0);
      if (st.kind === "trail") {
        var lv = listViewer();
        var open = st.trails.filter(function (t) { var o = E.reservedFor(g, t); return g.claimed[t] == null && (o == null || !lv || o === lv.id); }).length;
        var mineHere = lv ? st.trails.filter(function (t) { return g.claimed[t] == null && E.reservedFor(g, t) === lv.id; }).length : 0;
        map.states[k].grp.setAttribute("aria-label", st.name + ", " + open + " open trail" + (open === 1 ? "" : "s") + (mineHere ? ", " + mineHere + " on " + lv.name + "'s list" : ""));
        var pin = sv("g", { class: "pin" + (open ? "" : " done"), "data-k": k, transform: "translate(" + s.x + "," + cy + ")", "pointer-events": "none" });
        if (mineHere) pin.append(sv("circle", { class: "pin-mine", r: 13.5, cy: -1, fill: "none", stroke: lv.color, "stroke-width": 3 }));
        pin.append(sv("path", { class: "o", d: "M0 14C-2 10-9 4-9-1A9 9 0 1 1 9-1C9 4 2 10 0 14Z" }));
        // chunk 186: claimed-trail dots ring the pin's right side (under it they sat on the state's name: "TN")
        st.trails.forEach(function (tid, i) { var by = g.claimed[tid], an = (i - (st.trails.length - 1) / 2) * 28 * Math.PI / 180 + .38; var rs = by == null ? E.reservedFor(g, tid) : null;
          if (by != null) pin.append(sv("circle", { r: 3.2, cx: +(12.5 * Math.cos(an)).toFixed(2), cy: +(12.5 * Math.sin(an)).toFixed(2), fill: g.players[by].color, stroke: "var(--ivory)", "stroke-width": 1 }));
          // a trail dealt to a driver and not claimed yet: a hollow dot in their colour
          else if (rs != null) pin.append(sv("circle", { class: "pin-held", r: 2.6, cx: +(12.5 * Math.cos(an)).toFixed(2), cy: +(12.5 * Math.sin(an)).toFixed(2), fill: "var(--ivory)", stroke: g.players[rs].color, "stroke-width": 1.6 })); });
        var tx = sv("text", { y: -1 }); tx.textContent = open ? String(open) : "✓"; pin.append(tx);
        marks.append(pin);
      } else {
        var o = g.obstacles[k], peek = peekOf(me, k);
        var shown = o.revealed ? o : peek || null;
        map.states[k].grp.setAttribute("aria-label", st.name + (shown ? ", " + D.TERRAIN[shown.terrain].name + " " + shown.target : ", hidden obstacle"));
        var pickN = ui.pick ? ui.pick.chosen.indexOf(k) + 1 : 0; // chunk 181: a picked ? tile shows its pick number
        var cls = "tile" + (shown ? "" : " hidden") + (shown && shown.target >= 30 ? " red" : "") + (!o.revealed && peek ? " peek" : "") + (pickN ? " chosen" : "");
        var tile = sv("g", { class: cls, "data-k": k, transform: tileTransform(s.x, cy, ui.tokScale || 1), "pointer-events": "none", "data-x": s.x, "data-y": cy });
        tile.append(sv("rect", { x: -11, y: -11, width: 22, height: 22, rx: 3, fill: shown ? terrainFill(shown.terrain) : "url(#leather-tile)" }));
        if (!shown) tile.append(sv("path", { class: "stitch", d: "M-8-9H8Q9-9 9-8V8Q9 9 8 9H-8Q-9 9-9 8V-8Q-9-9-8-9Z" }));
        var t2 = sv("text", {}); t2.textContent = pickN ? String(pickN) : shown ? shown.target : "?"; tile.append(t2);
        // owner (2026-12-19): a known tile says its terrain (icon over the number), not just a colour
        if (shown && !pickN) { tile.classList.add("has-terr"); var ti = sv("text", { class: "terr", y: -5.6 }); ti.textContent = D.TERRAIN[shown.terrain].icon; tile.insertBefore(ti, t2); t2.setAttribute("y", 4); }
        marks.append(tile);
      }
    });
    // tokens: one persistent node per driver so moves glide (CSS transition on transform)
    var toks = map.toks;
    map.tokNodes = map.tokNodes || {};
    $$(".strap, .route, .dust-old", toks).forEach(function (n) { n.remove(); });
    var byState = {};
    g.players.forEach(function (p) { if (p.at) (byState[p.at] = byState[p.at] || []).push(p); });
    var pos = {};
    Object.keys(byState).forEach(function (k) {
      var s = M.states[k], list = byState[k];
      list.forEach(function (p, i) {
        var ts = ui.tokScale || 1, xy = tokXY(s, ts, i, list.length, k), x = xy[0], y = xy[1];
        pos[p.id] = [x, y];
        var t = map.tokNodes[p.id];
        if (!t || !t.isConnected) {
          // A driver-colour disc and a single ink silhouette stay readable at phone size.
          t = sv("g", { class: "token", "data-driver": p.id });
          var body = sv("g", { class: "tok-body" }); t.append(body); t = body;
          t.append(sv("circle", { class: "tok-pin", r: 18, fill: p.color }));
          t.append(sv("circle", { class: "tok-plate", r: 15.7, fill: p.color }));
          t.append(sv("circle", { class: "tok-light", r: 15, fill: "url(#token-light)", "clip-path": "url(#tok-clip)" }));
          var art = sv("g", { class: "tok-art" });
          art.append(sv("path", { "fill-rule": "evenodd", d: window.MSGRigs.marker(p.rig) }));
          [-6.8, 6.2].forEach(function (cx) { art.append(sv("circle", { cx: cx, cy: 3.7, r: 2.2, fill: p.color, "stroke-width": 1.9 })); });
          var bodyArt=sv("g",{class:"tok-profile"});
          bodyArt.innerHTML=window.MSGRigs.svg(p.rig,{bare:true});
          var profile=bodyArt.firstElementChild;
          profile.setAttribute("x",-16); profile.setAttribute("y",-8);
          profile.setAttribute("width",32); profile.setAttribute("height",14);
          profile.setAttribute("aria-hidden","true");
          var facing=sv("g",{class:"tok-facing"});
          facing.append(art,bodyArt);
          t.append(facing);
          var sh = sv("g", { class: "tok-shape" });
          sh.append(sv("circle", { cx: 13, cy: -13, r: 7.5, class: "shape-disc" }));
          var tx = sv("text", { x: 13, y: -13 }); tx.textContent = SHAPES[p.id % 4]; sh.append(tx);
          t.append(sh);
          t = t.parentNode;
          toks.append(t); map.tokNodes[p.id] = t;
          t.style.transform = "translate(" + x + "px," + y + "px)";
        }
        var prev = t.dataset.at;
        if (prev && prev !== p.at && !calmMap() && !ui.skip) {
          var old=tokXY(M.states[prev],ts,+t.dataset.i,+t.dataset.n,prev);
          var ob=g.obstacles[prev];
          drift(old,xy,ts,ob && ob.revealed ? ob.terrain : stateTerrain(prev), me && p.id===me.id);
          var moving = t.querySelector(".tok-facing");
          if (moving.animate) moving.animate([{translate:"0 0"},{translate:"0 -2px",offset:.32},{translate:"0 1px",offset:.72},{translate:"0 0"}],{duration:380});
        }
        if (prev && prev !== p.at && M.states[prev]) { var west = M.states[p.at].x < M.states[prev].x; var ar = t.querySelector(".tok-facing"); if (ar) ar.setAttribute("transform", west ? "scale(-1,1)" : ""); }
        t.dataset.at = p.at; t.dataset.sx = s.x; t.dataset.sy = s.y; t.dataset.i = i; t.dataset.n = list.length;
        var bd = t.querySelector(".tok-body"); if (bd) bd.setAttribute("transform", "scale(" + ts + ")");
        t.setAttribute("class", "token" + (me && p.id === me.id ? " me" : ""));
        t.style.transform = "translate(" + x + "px," + y + "px)";
      });
    });
    // Geographic reference only. The game still locates drivers by state.
    if (byState.UT && byState.UT.length === 1) {
      var place = sv("text", { class: "map-place", x: 264, y: 327, "text-anchor": "end" });
      place.textContent = "Moab";
      marks.append(place);
    }
    // the driver whose turn it is sits on top of a shared state's stack
    var cur = g.phase === "play" && map.tokNodes[g.turn];
    if (cur && cur.isConnected && cur !== toks.lastChild) toks.append(cur);
    if (g.tether && pos[g.tether.a] && pos[g.tether.b]) {
      var a = pos[g.tether.a], b = pos[g.tether.b];
      toks.prepend(sv("path", { class: "strap", d: "M" + a[0] + " " + a[1] + " L" + b[0] + " " + b[1] }));
    }
    drawRoute(me);
    liftMarks();
    mapHint(me);
    turnPill(me);
    $("#map-wrap").classList.toggle("picking", !!ui.pick);
    pickBar();
  }
  function tileTransform(x, y, ts) {
    return "translate(" + x + "," + y + ") rotate(-4) scale(" + Math.max(0.84, ts) + ")";
  }
  // Use the same footprint for drawing and collision detection, including the outer rim.
  // A pin, its count and the state abbreviation occupy a single protected space.
  var nudgeMemo = {};
  function stackLayout(ts) {
    var occ = {};
    if (g) g.players.forEach(function (p) { if (p.at && M.states[p.at]) occ[p.at] = (occ[p.at] || 0) + 1; });
    var keys = Object.keys(occ).sort(function (a, b) { return occ[b] - occ[a] || a.localeCompare(b); });
    var key = keys.map(function (k) { return k + occ[k]; }).join(",") + "|" + ts.toFixed(3);
    if (nudgeMemo[key]) return nudgeMemo[key];
    var avoid = Object.keys(M.states).map(function (k) {
      var s = M.states[k];
      return [s.x - 14, s.y - (s.r > 14 ? 25 : 12), s.x + 15, s.y + 18];
    });
    var out = {};
    keys.forEach(function (k) {
      var s = M.states[k], n = occ[k], step = 40 * ts;
      var rx = (n > 1 ? 40 : 20) * ts, ry = (n > 2 ? 40 : 20) * ts;
      var best, cost = Infinity;
      // Try the four edges of the state marker first. For a crowded group, the closest
      // free centre lies on an expanded obstacle edge or an intersection of two edges.
      function consider(x, y) {
        var score = Math.pow(x - s.x, 2) + Math.pow(y - s.y, 2);
        if (score >= cost || x < rx || x > M.w - rx || y < ry || y > M.h - ry) return;
        for (var j = 0; j < avoid.length; j++) {
          var b = avoid[j];
          if (x + rx > b[0] && x - rx < b[2] && y + ry > b[1] && y - ry < b[3]) return;
        }
        cost = score;
        best = [x, y];
      }
      // In larger states, flank the pin so the shared group stays inside its state.
      var side = 15.1 + 20 * ts;
      if (n > 1 && s.r >= side + 14 * ts) {
        var left = s.x - side, right = s.x + side, r = 20 * ts;
        var blocks = [left, right].map(function (cx) { return [cx-r, s.y-ry, cx+r, s.y+ry]; });
        var clear = blocks.every(function (a) {
          return avoid.every(function (b) { return a[2] <= b[0] || a[0] >= b[2] || a[3] <= b[1] || a[1] >= b[3]; });
        });
        if (clear) {
          avoid.push(blocks[0], blocks[1]);
          out[k] = { x: s.x, y: s.y, step: step, flank: side };
          return;
        }
      }
      if (k === "UT" && n === 1) consider(s.x + 15.1 + rx, 301);
      if (!best) {
        consider(s.x, s.y - (s.r > 14 ? 25 : 12) - ry - .1);
        consider(s.x, s.y + 18.1 + ry);
        consider(s.x - 14.1 - rx, s.y);
        consider(s.x + 15.1 + rx, s.y);
      }
      if (!best) {
        var xs = [s.x, rx, M.w - rx], ys = [s.y, ry, M.h - ry];
        avoid.forEach(function (b) {
          xs.push(b[0] - rx - .1, b[2] + rx + .1);
          ys.push(b[1] - ry - .1, b[3] + ry + .1);
        });
        xs.forEach(function (x) { ys.forEach(function (y) { consider(x, y); }); });
      }
      var x = best ? best[0] : s.x, y = best ? best[1] : s.y;
      avoid.push([x - rx, y - ry, x + rx, y + ry]);
      out[k] = { x: x, y: y, step: step };
    });
    if (Object.keys(nudgeMemo).length >= 96) nudgeMemo = {};
    nudgeMemo[key] = out;
    return out;
  }
  function tokXY(s, ts, i, n, k) {
    var pos = stackLayout(ts)[k];
    if (!pos) return [s.x, s.y];
    if (pos.flank) {
      var dy = n === 2 || (n === 3 && i === 1) ? 0 : (Math.floor(i / 2) - .5) * pos.step;
      return [s.x + (i % 2 ? pos.flank : -pos.flank), s.y + dy];
    }
    var col = n === 1 || (n === 3 && i === 2) ? 0 : i % 2 - .5;
    return [pos.x + col * pos.step, pos.y + (n > 2 ? Math.floor(i / 2) - .5 : 0) * pos.step];
  }
  // Leaders keep displaced pieces connected to their state in the crowded Northeast.
  function liftMarks() {
    if (!map.lift || !map.toks) return;
    map.lift.textContent = "";
    clearLettering();
    var layout = stackLayout(ui.tokScale || 1);
    Object.keys(layout).forEach(function (k) {
      var p = layout[k], s = M.states[k];
      if (p.flank || Math.hypot(p.x - s.x, p.y - s.y) + p.step / 2 <= s.r) return;
      var attrs = { x1: s.x, y1: s.y + 3, x2: p.x, y2: p.y };
      map.lift.append(sv("line", Object.assign({ class: "leader-halo" }, attrs)), sv("line", attrs));
    });
  }
  // The next useful move for the driver whose turn it is (display only; the rules live in the
  // engine). Every obstacle state stops a drive, so the search only passes through trail states.
  // { text: short line for the map, label: the full sentence (screen readers, tooltip), tap: state }
  function nextMove(me) {
    if (!me || g.phase !== "play" || !g.t || g.attempt) return null;
    var L = E.left(g), free = g.t.fx["gas-cans"] ? Math.max(0, 3 - g.t.freeMoves) : 0;
    if (me.mustClear) {
      if (g.t.obstacleFailed) return { text: "Stuck in " + D.states[me.at].name + ": end turn" };
      return { text: "Next · beat " + D.states[me.at].name + "'s obstacle", label: "Next: beat " + D.states[me.at].name + "'s obstacle to move on. Opens the obstacle card.", tap: me.at };
    }
    function open(k) { var st = D.states[k]; return st.kind === "trail" ? st.trails.filter(function (id) { var o = E.reservedFor(g, id); return g.claimed[id] == null && (o == null || o === me.id); }) : []; }
    function best(ids) { return ids.map(E.trailById).sort(function (a, b) { return b.difficulty - a.difficulty; })[0]; }
    var hereOpen = me.doneHere === me.at ? [] : open(me.at);
    if (hereOpen.length && L >= 1) {
      var th = best(hereOpen);
      // Playtest 2026-12-21: with two trails open the line named only the hardest one's points, which
      // steered a new driver to it (owner: no advice before a run). Two or more: neutral count.
      if (hereOpen.length > 1) return { text: "Next · run a trail here · up to " + th.difficulty + " pts", label: "Next: " + hereOpen.length + " trails are open here, worth up to " + th.difficulty + " points. Opens the Here card.", tap: me.at };
      return { text: "Next · run the trail here · " + th.difficulty + " pts", label: "Next: run " + th.name + " here, " + th.difficulty + " points. Opens the Here card.", tap: me.at };
    }
    if (me.front && me.rear) return { text: "Both lockers on: switch them off to drive", label: "Both lockers are on. Opens the dashboard to switch them off.", rig: true };
    if (me.front || me.rear) return { text: (me.front ? "Front" : "Rear") + " locker still on: switch it off to drive", label: "Your " + (me.front ? "front" : "rear") + " locker is still on. Opens the dashboard to switch it off.", rig: true };
    if (L + free <= 0) return { text: "Out of actions: end your turn" };
    // breadth-first over trail states (obstacle states end a drive); among the nearest, the most points
    var dist = {}, q = [me.at], cands = []; dist[me.at] = 0;
    while (q.length) {
      var c = q.shift(), d = dist[c];
      if (c !== me.at && open(c).length) cands.push(c);
      if (c !== me.at && D.states[c].kind === "obstacle") continue;
      D.states[c].adj.forEach(function (n) { if (dist[n] == null) { dist[n] = d + 1; q.push(n); } });
    }
    function runnable(k) { return Math.max(0, dist[k] - free) + 1 <= L; }
    function pick(list) {
      return list.slice().sort(function (a, b) { return dist[a] - dist[b] || best(open(b)).difficulty - best(open(a)).difficulty; })[0];
    }
    var reach = pick(cands.filter(runnable)), far = reach ? null : pick(cands);
    if (reach) {
      var tr = best(open(reach)), n = dist[reach];
      return { text: "Next · " + D.states[reach].name + " · " + plural(n, "drive") + " · " + tr.difficulty + " pts",
        label: "Next: drive " + plural(n, "state") + " to " + D.states[reach].name + " and run " + tr.name + ", " + tr.difficulty + " points. Shows the route.", tap: reach };
    }
    if (far) {
      var nf = dist[far];
      return { text: "Next · head for " + D.states[far].name + " · or end turn",
        label: D.states[far].name + " is " + plural(nf, "drive") + " away, too far to run a trail there this turn. Head that way or end your turn. Shows the route.", tap: far };
    }
    return { text: "Tap a glowing state to drive there" };
  }
  function mapHint(me) {
    var box = $("#map-hint"); if (!box) return;
    var hint = "", nm = null;
    if (g.phase === "setup") hint = g.players[g.setupOrder[g.setupIndex]].name + (g.players[g.setupOrder[g.setupIndex]].cpu ? " is choosing…" : ": tap a lit state to start");
    else if (me && !me.cpu && (!ui.online || myTurn())) { nm = nextMove(me); hint = nm ? nm.text : ""; }
    if (ui.pick) { hint = "Tap up to 3 hidden obstacles, then Fly"; nm = null; }
    box.textContent = "";
    if (g.phase === "over") {
      // the finish sheet can be closed to look at the map: this brings it back
      box.append(el("button", { class: "next-pill", type: "button", text: g.players[g.winner].name + " won \u00b7 see the finish \u203a", "aria-label": g.players[g.winner].name + " won. Open the finish screen.", onclick: winScreen }));
    } else if (nm && nm.rig) {
      box.append(el("button", { class: "next-pill", type: "button", title: nm.label, "aria-label": nm.label, text: hint + " ›", onclick: function () { clearPending(); openDashboard(); } }));
    } else if (nm && nm.tap && !ui.guide) {
      box.append(el("button", { class: "next-pill", type: "button", title: nm.label, "aria-label": nm.label, text: hint + " ›", onclick: function () {
        if (nm.tap === me.at) { if (document.body.classList.contains("phone")) { clearPending(); ui.tab = "here"; renderSide(); } else tapState(me.at, true); }
        else tapState(nm.tap);
      } }));
    } else box.textContent = hint;
  }
  function terrainFill(t) { return { S: "var(--gold-top)", W: "var(--sea)", N: "var(--snow)", M: "var(--hide)", R: "var(--silver)", P: "var(--panel-2)" }[t]; }

  // Phones: actions left and the transfer case at a glance on the map (the dashboard lives in a
  // drawer there); tap it to open the Rig panel.
  // A trail here you could still run this visit
  function canRunAt(p) { return !p.mustClear && D.states[p.at].kind === "trail" && p.doneHere !== p.at && D.states[p.at].trails.some(function (id) { return g.claimed[id] == null; }); }
  // Chunk 76: non-roll cards that are ready to use right now (outside a run), distinct ids
  function readyGear(p) {
    if (!p || g.attempt || !gearMine(p)) return [];
    return p.gear.filter(function (id, i) { return p.gear.indexOf(id) === i && D.gear[id].when === "any" && gearStatus(p, id).ready; });
  }
  function turnPill(me) {
    var pill = $("#turn-pill");
    var show = me && g.phase === "play" && !me.cpu && (!ui.online || myTurn()) && !g.attempt && g.t;
    if (!show) { if (pill) pill.remove(); return; }
    if (!pill) { pill = el("button", { id: "turn-pill", class: "turn-pill", onclick: function () { setTab("rig"); } }); $("#map-wrap").append(pill); }
    var lim = E.limit(g), left = E.left(g), lamps = el("span", { class: "tp-lamps", "aria-hidden": "true" });
    for (var i = 0; i < lim; i++) lamps.append(el("i", { class: i < left ? "on" : "" }));
    pill.textContent = "";
    var rg = readyGear(me).length;
    pill.setAttribute("aria-label", left + " of " + lim + " actions left, " + me.tc + (me.damage > 0 ? ", " + me.damage + " damage off every roll" : "") + (rg ? ", " + rg + " gear card" + (rg === 1 ? "" : "s") + " ready" : "") + ". Open the rig controls.");
    pill.append(lamps, el("b", { text: left + (left === 1 ? " action" : " actions") }), el("span", { class: "tp-tc", text: me.tc + (me.front || me.rear ? " · LOCKED" : "") }));
    // a crowded pill (locked, gear ready and damage) trims words so it still clears the Fit key
    var locked = me.front || me.rear, dm = me.damage > 0;
    if (dm) pill.append(el("span", { class: "tp-dmg", title: me.damage + " damage comes off every roll", text: "\u2212" + me.damage + (locked || rg ? "" : " dmg") }));
    if (rg) pill.append(el("span", { class: "tp-gear", title: "Gear ready to use", "aria-hidden": "true" }, [el("i"), (dm && locked) ? null : document.createTextNode("Gear")]));
  }
  // End turn with actions to spare takes a second tap (a stray tap next to Log used to end turns).
  function endTurnTap() {
    var left = g.t ? E.left(g) : 0;
    if (left > 0 && !(ui.endArm && Date.now() - ui.endArm < 3500)) {
      ui.endArm = Date.now(); refresh();
      setTimeout(function () { if (ui.endArm && Date.now() - ui.endArm >= 3500) { ui.endArm = 0; if (g && g.phase === "play") refresh(); } }, 3600);
      return;
    }
    ui.endArm = 0; ui.tab = null; act({ type: "endTurn" });
  }
  function endLabel() { return ui.endArm && Date.now() - ui.endArm < 3500 && g.t && E.left(g) > 0 ? "End with " + E.left(g) + " left?" : "End turn"; }

  // Phones: a tap near a reachable state counts as that state (small Northeast states).
  function snapTap(k, e) {
    if (!quickMap() || g.phase !== "play" || !e || e.clientX == null) return k;
    var me = E.current(g); if (!me || g.attempt || E.canMove(g, me)) return k;
    var opts = E.moveOptions(g, me.id); if (k && (opts.indexOf(k) >= 0 || k === me.at)) return k;
    var svg = $("#map"), ctm = svg.getScreenCTM(); if (!ctm) return k;
    var best = k, bd = 30;
    opts.forEach(function (o) {
      var st = M.states[o], pt = svg.createSVGPoint(); pt.x = st.x; pt.y = st.y; var sp = pt.matrixTransform(ctm);
      var d = Math.hypot(sp.x - e.clientX, sp.y - e.clientY); if (d < bd) { bd = d; best = o; }
    });
    return best;
  }
  // Phones: first tap previews the drive (route + a Go bar above the dock), second tap or Go drives.
  function itinerary(path,plan) {
    var list = el("ol",{class:"route-steps", "aria-label":"Planned route"});
    path.forEach(function (k,i) {
      list.append(el("li",{class:i>plan.can?"later":i===plan.can?"halt":"",text:k,
        title:D.states[k].name,"aria-label":D.states[k].name+(i===plan.can?", end of this drive":"")}));
    });
    return list;
  }

  function quickDrive(k, featured) {
    var me = E.current(g);
    if (k === me.at) { if (!isPhone()) return false; clearPending(); ui.tab = "here"; renderSide(); return true; }
    if (g.attempt || watchingTurn(me) || E.canMove(g,me)) return false;
    var path = routeTo(me.at, k);
    if (!path) return false;
    var plan = routePlan(path);
    if (!plan.can) return false;
    if (!featured && ui.pending && ui.pending.to === k) {
      clearPending();
      if (plan.can === 1) act({type:"move",to:path[1]});
      else driveRoute(path.slice(0,plan.can+1));
      return true;
    }
    ui.pending = { to:k, path:path, guide:!!featured, from:me.at, turn:g.turn, round:g.round, used:g.t.used };
    ui.route = path; ui.sel = k; ui.tab = null;
    renderMap();
    if (isPhone()) renderSide();
    var bar = $("#go-bar") || el("div", {id:"go-bar",class:"go-bar",role:"region","aria-label":"Drive preview"});
    bar.replaceChildren();
    var copy = el("div", {class:"go-txt","aria-live":"polite"}, [
      el("b",{text:D.states[k].name}),
      el("span",{text:routeSummary(path,plan)})
    ]);
    var cost = plan.cost ? plural(plan.cost,"action") : "Free";
    var go = el("button", { class:"key key-amber go-go", "aria-label":"Go to " + D.states[path[plan.can]].name + ", " + cost,
      onclick:function(){ quickDrive(k); } }, [el("b",{text:plan.can<plan.moves?"Go to "+path[plan.can]:"Go"}),el("small",{text:cost})]);
    var preview = featured || D.states[k].trails.map(E.trailById).find(function(t){return g.claimed[t.id]==null;});
    if (preview && !isShortLand()) {
      bar.append(el("div",{class:"go-print"},[
        el("img",{src:preview.art,alt:""}),el("span",{text:preview.name+" · "+preview.difficulty+" pts"})
      ]));
    }
    if (path.length>2) bar.append(itinerary(path,plan));
    bar.append(el("div",{class:"go-actions"},[copy,
      el("button",{class:"key key-small go-info",text:"Info",onclick:function(){clearPending(); tapState(k,true);}}),
      go, el("button",{class:"key go-cancel","aria-label":"Cancel route",text:"×",onclick:function(){
        clearPending(); renderMap(); if(ui.follow) ui.follow();
      }})
    ]));
    if (!bar.isConnected) document.body.append(bar);
    placeGoBar();
    if (ui.frameRoute) ui.frameRoute(path,bar);
    if (featured) go.focus({preventScroll:true});
    return true;
  }
  // Chunk 165: the Go bar says what's there: "2 trails · up to 8 pts", "1 trail · 6 pts · claimed",
  // "obstacle: Sand 28" once it's known (revealed, or your drone saw it). Display only.
  function trailsWhat(k) {
    var ts = D.states[k].trails, open = ts.filter(function (id) { return g.claimed[id] == null; });
    var best = Math.max.apply(null, open.map(function (id) { return E.trailById(id).difficulty; }).concat([0]));
    var txt = ts.length + " trail" + (ts.length > 1 ? "s" : "");
    if (!open.length) return txt + " · all claimed";
    return txt + " · " + (open.length > 1 ? "up to " : "") + best + " pts" + (open.length < ts.length ? " · " + (ts.length - open.length) + " claimed" : "");
  }
  function obsWhat(k, me) {
    var o = g.obstacles[k], seen = o && (o.revealed ? o : peekOf(me,k));
    return seen ? "obstacle: " + D.TERRAIN[seen.terrain].name + " " + seen.target : "hidden obstacle";
  }
  // Chunk 163: off portrait the Go bar sits at the foot of the map, centred on it and no wider than it
  function placeGoBar() {
    var bar = $("#go-bar"), wrap = $("#map-wrap"); if (!bar) return;
    if (!g || g.phase !== "play" || g.attempt || !ui.pending || (!quickMap() && !ui.pending.guide) ||
        ui.pending.turn !== g.turn || ui.pending.round !== g.round || ui.pending.used !== g.t.used ||
        ui.pending.from !== E.current(g).at || ui.pick) { clearPending(); if (g) renderMap(); return; } // a run started, the game ended, or the layout changed
    var st = bar.style;
    if (isPhone() || !wrap || !wrap.offsetWidth) { st.left = st.right = st.bottom = st.width = ""; bar.classList.remove("on-map"); return; }
    var r = wrap.getBoundingClientRect(), w = Math.min(r.width - 20, 480);
    st.left = Math.round(r.left + (r.width - w) / 2) + "px"; st.right = "auto"; st.width = Math.round(w) + "px";
    st.bottom = Math.max(8, Math.round(innerHeight - r.bottom + 10)) + "px";
    bar.classList.add("on-map");
  }
  // The drive sheet when lockers are on: which one, and a key that switches them off (one action each).
  function lockerFix(me, k) {
    var on = ["front", "rear"].filter(function (w) { return me[w]; }), n = on.length, L = E.left(g);
    var box = el("div", { class: "locker-fix" }, [el("p", { class: "sub", text: E.canMove(g, me) })]);
    if (L - n >= 1) {
      box.append(el("button", { class: "key", text: (n > 1 ? "Both lockers off" : (on[0] === "front" ? "Front" : "Rear") + " locker off") + " · " + n + " action" + (n > 1 ? "s" : ""), "aria-label": "Switch " + (n > 1 ? "both lockers" : "the " + on[0] + " locker") + " off, " + n + " action" + (n > 1 ? "s" : ""), onclick: function () {
        for (var i = 0; i < on.length; i++) { var r = act({ type: "locker", which: on[i] }); if (!r || !r.ok) return; }
        if (ui.online) { closeSheet(); return; }
        tapState(k, true); // reopen with Drive lit
      } }));
      if (me.tc !== "2H" && L - n >= 2) box.append(el("p", { class: "sub", text: "Or shift to 2H on the dashboard: it switches " + (n > 1 ? "them" : "it") + " off (one action each) and shifts for one more." }));
    } else box.append(el("p", { class: "sub", text: "Not enough actions left to switch " + (n > 1 ? "them" : "it") + " off and still drive this turn." }));
    return box;
  }
  function clearPending() {
    ui.pending = null;
    var bar = $("#go-bar"); if (bar) bar.remove();
    ui.route = null;
    if (ui.sel && map.states[ui.sel]) map.states[ui.sel].grp.classList.remove("sel");
    if (map.road) map.road.replaceChildren();
    ui.sel = null;
  }

  function tapState(k, full) {
    if (!full && !ui.pick && g.phase === "play" && quickMap() && quickDrive(k)) return;
    if (ui.pending) clearPending();
    if (ui.pick) {
      var o = g.obstacles[k], me0 = E.current(g);
      if (!o || o.revealed || me0.peeked[k]) { toast("Pick a hidden obstacle (a ? tile)."); return; }
      var i = ui.pick.chosen.indexOf(k);
      if (i >= 0) ui.pick.chosen.splice(i, 1); else if (ui.pick.chosen.length < 3) ui.pick.chosen.push(k);
      refresh(); return;
    }
    if (g.phase === "setup" && !isStart(k)) { toast("Start in a state east of the Mississippi."); return; }
    ui.sel = k; renderMap();
    var st = D.states[k], me = g.phase === "play" ? E.current(g) : null;
    var kids = [];
    if (g.phase === "setup") {
      if (isStart(k)) {
        // chunk 175: say whose pick it is (every driver's pick opened the same "Start here" sheet)
        var picker = g.players[g.setupOrder[g.setupIndex]];
        kids.push(el("p", { class: "pick-who", text: picker.name + " is picking a starting state (pick " + (g.setupIndex + 1) + " of " + g.setupOrder.length + ")." }));
        if (st.kind !== "trail") kids.push(el("p", { text: "Hides an obstacle. Starting here reveals it (the first driver in takes a gear card), and you'll have to beat it before you can leave." }));
        kids.push(el("button", { class: "key key-amber", text: picker.name + " starts here", "aria-label": picker.name + " starts in " + st.name, onclick: function () { closeSheet(); act({ type: "chooseStart", state: k }); } }));
      }
      else kids.push(el("p", { text: "Start east of the Mississippi River: tap one of the lit states." }));
    } else if (me && !me.cpu && me.at !== k && !g.attempt && !me.mustClear && (me.front || me.rear) && (!ui.online || myTurn())) {
      // Lockers block every drive: say which one is on and switch it off from here.
      kids.push(el("button", { class: "key key-amber", disabled: "", text: E.moveOptions(g, me.id).indexOf(k) >= 0 ? (st.kind === "obstacle" ? "Drive in (obstacle!)" : "Drive here") : "Drive there" }));
      kids.push(lockerFix(me, k));
    } else if (me && me.at !== k && !g.attempt && E.moveOptions(g, me.id).indexOf(k) < 0 && !E.canMove(g, me) && !ui.online) {
      var path = routeTo(me.at, k);
      if (path) {
        ui.route = path; renderMap(); if (ui.frameRoute) ui.frameRoute(path);
        var plan=routePlan(path);
        kids.push(itinerary(path,plan));
        kids.push(el("p",{class:"route-info",text:routeSummary(path,plan)}));
        kids.push(el("button", {class:"key key-amber", disabled:plan.can>0?null:"",
          text:plan.can ? "Drive to "+D.states[path[plan.can]].name+" · "+(plan.cost?plural(plan.cost,"action"):"free") : "No moves left this turn",
          onclick:function(){closeSheet();driveRoute(path.slice(0,plan.can+1));}}));
      }
    } else if (me && me.at !== k && E.moveOptions(g, me.id).indexOf(k) >= 0) {
      var why = E.canMove(g, me);
      var free = g.t.fx["gas-cans"] && g.t.freeMoves < 3;
      kids.push(el("button", { class: "key key-amber", disabled: why || (!free && E.left(g) <= 0) ? "" : null,
        text: st.kind === "obstacle" ? "Drive in (obstacle!)" : "Drive here" + (free ? " (free)" : ""),
        onclick: function () { closeSheet(); act({ type: "move", to: k }); } }));
      if (why) kids.push(el("p", { class: "sub", text: why }));
    }
    if (st.kind === "trail") {
      var list=trailList(k,me);
      $$(".trail:not(.is-claimed)",list).forEach(function(li){
        var t=E.trailById(li.dataset.trail);
        if (t) li.prepend(el("img",{class:"state-print",alt:"",loading:"lazy",src:t.art}));
      });
      kids.push(list);
    }
    else {
      var o = g.obstacles[k], peek = peekOf(me, k), seen = o.revealed ? o : peek;
      if (seen) kids.push(obstaclePrint(seen));
      // the obstacle tile itself: terrain + number once known, a face-down tile otherwise
      kids.push(el("div", { class: "obs-tile" + (seen ? " t-" + seen.terrain : " hidden") + (seen && seen.target >= 30 ? " red" : "") }, [
        el("b", { text: seen ? String(seen.target) : "?" }),
        el("small", { text: seen ? D.TERRAIN[seen.terrain].icon + " " + D.TERRAIN[seen.terrain].name : "Snow · water · sand · mud" })
      ]));
      if (o.revealed) kids.push(el("p", { text: "Obstacle: " + D.TERRAIN[o.terrain].name + " " + o.target + (o.target >= 30 ? ". Red: beat it for a gear card." : ".") }));
      else if (peek) kids.push(el("p", { text: "Your drone saw: " + D.TERRAIN[peek.terrain].name + " " + peek.target + "." }));
      else kids.push(el("p", { text: "A hidden obstacle. The first driver in scouts it and takes a gear card, but must beat it to leave." }));
    }
    var here = g.players.filter(function (p) { return p.at === k; }).map(function (p) { return p.name; });
    openSheet(st.name, (st.kind === "trail" ? st.trails.length + " trail" + (st.trails.length > 1 ? "s" : "") : "Obstacle state") + (here.length ? " · Here: " + here.join(", ") : ""), kids, function () { ui.sel = null; ui.route = null; renderMap(); });
    if (st.kind !== "trail") $("#sheet").classList.add("obs-sheet"); // chunk 149: landscape phones put the tile beside the words
  }

  // A picture of an obstacle's terrain (a trail print of that ground), like a trail's print.
  function obstaclePrint(o) {
    var view = E.trailById(D.TERRAIN_ART[o.terrain] || "t5");
    return el("img", { class: "state-print obs-print", alt: "", loading: "lazy", src: view.art, title: D.TERRAIN[o.terrain].name });
  }
  // Chunk 104: each chip names its terrain ("∴ Sand 33"), not just a glyph; during a run on this
  // trail the stage being rolled is marked (now = its index) and the cleared ones are ticked.
  function stageChips(stages, now) {
    // chunk 119: "n4" etc. lets phones fit up to four chips on one row (css/app.css)
    var row = el("div", { class: "stages n" + stages.length }, stages.map(function (s, i) {
      var mode = D.MODES.filter(function (m) { return m.matches.indexOf(s.terrain) >= 0; })[0], T = D.TERRAIN[s.terrain];
      var cls = now == null ? "" : i === now ? " now" : i < now ? " done" : "";
      return el("span", { class: "stg t-" + s.terrain + cls, title: T.name, "aria-current": i === now ? "step" : null,
        "data-tip": T.name + " stage: roll " + s.target + " or more. " + (mode ? "The " + mode.name + " terrain mode rolls a d12 here." : "") },
        [s.terrain === "P" ? "" : el("i", { "aria-hidden": "true", text: T.icon }), el("span", { class: "stg-name", text: T.name }), el("b", { text: String(s.target) })]);
    }));
    // chunk 119: a phone row of chips that doesn't fit drops the terrain words (icon and target
    // stay; the word is in each chip's tooltip). Chunk 123: five-stage rows too; a row that still
    // overflows in that form (a very narrow card) is allowed to wrap rather than spill.
    // Chunk 144: landscape phones' side column too.
    if (compactHere()) requestAnimationFrame(function () {
      if (!row.isConnected || row.scrollWidth <= row.clientWidth + 1) return;
      row.classList.add("tight");
      if (row.scrollWidth > row.clientWidth + 1) row.classList.add("wrap");
    });
    return row;
  }
  var claimOpen = {}; // chunk 115: folded claimed trails the player opened
  function trailList(k, me) {
    var ul = el("ul", { class: "trail-list" }), items = [], phone = isPhone();
    // chunk 111: display order only. Trails you can run now come first (best odds this turn first,
    // once the advice has them), then the other open ones, claimed ones last; data order otherwise.
    function resort() {
      var sorted = items.slice().sort(function (a, b) {
        return a.group - b.group || (a.group === 0 ? (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score) : 0) || a.idx - b.idx;
      });
      if (sorted.some(function (it, i) { return ul.children[i] !== it.li; })) sorted.forEach(function (it) { ul.append(it.li); });
    }
    // chunk 161: on a computer's turn (or a rival's online) there are no odds, advice or Run it keys
    // to show: they were the computer's own ("No better setup fits this turn", "Run it · 0% now").
    var watching = !!me && watchingTurn(me);
    D.states[k].trails.forEach(function (id, idx) {
      var t = E.trailById(id), by = g.claimed[id], item = { idx: idx, group: by != null ? 2 : 1, score: null };
      // chunk 112: on phones a claimed trail folds to one row (small badge, name, points, the
      // claimer's colour dot with their seat shape); its stages and "Claimed by" line go.
      if (by != null && phone) {
        var cp = g.players[by];
        // chunk 115: the folded row is a key that opens a short note from the claim log (who, which
        // round, the points); the open/closed choice survives the card's redraws.
        var cl = (g.claimLog || []).filter(function (c) { return c.trail === id; })[0];
        var note = el("p", { class: "claim-note", id: "claim-note-" + id, text: "Claimed by " + cp.name + (cl ? " in round " + cl.round : "") + " for " + t.difficulty + " points." });
        var ck = id + ":" + by + ":" + (cl ? cl.round : ""), open = !!claimOpen[ck]; note.hidden = !open;
        var head = el("button", { type: "button", class: "trail-head fold-key", "aria-expanded": String(open), "aria-controls": "claim-note-" + id,
          "aria-label": t.name + ", " + t.difficulty + " points, claimed by " + cp.name + ". Show the claim" }, [
          badgeEl(t.id, 30, true), el("span", { class: "trail-name", text: t.name }), el("span", { class: "diff", text: t.difficulty + " pts" }),
          el("span", { class: "claim-dot", title: "Claimed by " + cp.name, "aria-hidden": "true", style: "background:" + cp.color, text: SHAPES[cp.id % 4] })]);
        head.addEventListener("click", function () {
          var on = note.hidden; note.hidden = !on; claimOpen[ck] = on; head.setAttribute("aria-expanded", String(on));
        });
        item.li = el("li", { class: "trail is-claimed is-folded" }, [head, note]);
        items.push(item); return;
      }
      var li = el("li", { class: "trail" + (by != null ? " is-claimed" : "") }, [
        el("div", { class: "trail-head" }, [badgeEl(t.id, 54, by != null), el("span", { class: "trail-name", text: t.name }), el("span", { class: "diff", text: t.difficulty + " pts" })]),
        stageChips(t.stages, g.attempt && g.attempt.kind !== "obstacle" && g.attempt.trailId === id ? g.attempt.stage : null)
      ]);
      li.dataset.trail = t.id;
      item.li = li; items.push(item);
      if (by != null) li.append(el("p", { class: "claimed", text: "Claimed by " + g.players[by].name }));
      var held = by == null ? E.reservedFor(g, id) : null, lv = listViewer();
      if (held != null) li.append(el("p", { class: "held", text: lv && held === lv.id ? "On your list: only you can claim it." : "On " + g.players[held].name + "'s list: only they can claim it." }));
      if (by != null) { /* claimed */ }
      else if (held != null && me && held !== me.id) { item.group = 2; li.classList.add("is-held"); }
      else if (me && me.at === k && !me.mustClear && !g.attempt && me.doneHere === k) {
        li.append(el("p", { class: "odds", text: "One trail per visit: drive out of " + D.states[k].name + " and come back to run this one." }));
      }
      else if (me && me.at === k && !me.mustClear && !g.attempt && !watching) {
        // Chunk 167: every screen gets the two-line key; on desktop "Run this trail (1 action · 0% now)"
        // broke mid-bracket over two lines. Phones keep the short verb.
        li.append(el("button", { class: "key key-amber run-key key-2l" + (compactHere() ? "" : " run-wide"), disabled: E.left(g) <= 0 ? "" : null, "aria-label": "Run this trail (1 action)",
          onclick: function () { closeSheet(); act({ type: "attemptTrail", trail: id }); } }, keyLines(compactHere() ? "Run it" : "Run this trail", "1 action")));
        if (E.left(g) > 0) item.group = 0;
      }
    });
    items.forEach(function (it) { ul.append(it.li); });
    resort();
    return ul;
  }

  // ---------- side panel ----------
  // Phones with 3-4 drivers: ~7 characters per chip, keeping a trailing seat number ("Compu… 2").
  // Chips with 3-4 drivers on a phone have room for about five letters: keep a seat number at the
  // end ("Dri 1", "Com 3") so two "Driver"/"Computer" seats can still be told apart (chunk 89).
  function shortName(n) {
    n = String(n || "").trim();
    if (n.length <= 5) return n;
    var m = /\s*(\d+)$/.exec(n);
    return m ? n.slice(0, Math.max(2, 4 - m[1].length)).trim() + "\u2009" + m[1] : n.slice(0, 4).trim() + "…";
  }
  function renderScores() {
    var box = $("#scores"); box.textContent = "";
    // Name over score / target, a progress sliver in the driver's colour, the sole leader starred.
    var top = Math.max.apply(null, g.players.map(function (p) { return goalN(p); }));
    var leaders = g.players.filter(function (p) { return goalN(p) === top; });
    var lead = top > 0 && leaders.length === 1 ? leaders[0].id : null;
    box.classList.toggle("many", g.players.length >= 3);
    g.players.forEach(function (p) {
      var on = g.phase === "play" && p.id === g.turn, isLead = p.id === lead;
      var said = p.name + ": " + goalWords(p) + (p.damage > 0 ? ", " + p.damage + " damage" : "") + (isLead ? ", in the lead" : "") + (on ? ", driving now" : "");
      var sc = el("button", { class: "score" + (on ? " on" : "") + (isLead ? " lead" : ""), title: said, "aria-label": said, onclick: function () { shelf(p); } }, [
        // Compact driver colour marker above the map.
        el("i", { class: "sc-rig", style: "background-color:" + p.color }),
        el("span", { class: "shape", "aria-hidden": "true", text: SHAPES[p.id % 4] }),
        el("span", { class: "sc-txt", "aria-hidden": "true" }, [
          el("span", { class: "sc-name", text: p.name }),
          el("span", { class: "sc-name sc-short", text: shortName(p.name) }),
          el("span", { class: "sc-pts" }, [el("b", { text: String(goalN(p)) }), el("small", { text: "/" + goalMax() })])
        ]),
        p.damage > 0 ? el("span", { class: "sc-dmg", title: p.damage + " damage: it comes off every roll", "aria-hidden": "true", text: "\u2212" + p.damage }) : null,
        isLead ? el("span", { class: "sc-lead", "aria-hidden": "true", text: "★" }) : null
      ]);
      var bar = el("b", { class: "score-bar" }); bar.style.width = Math.min(100, goalN(p) / goalMax() * 100) + "%"; bar.style.background = p.color; sc.append(bar);
      box.append(sc);
    });
    fitChipNames(box);
  }
  // Chunk 162: with three or four drivers on a phone the chips showed "Dri 1", "Com 2" even where
  // "Driver 1" fits. Each chip now tries the whole name and falls back to the short one (chunk 89)
  // only when it would be cut.
  function fitChipNames(box) {
    if (!box.classList.contains("many")) return;
    box.querySelectorAll(".score").forEach(function (sc) {
      var s = sc.querySelector(".sc-short"), full = sc.querySelector(".sc-name:not(.sc-short)");
      if (!s || !full || !s.offsetWidth) return;
      var short = s.textContent; s.textContent = full.textContent;
      if (s.scrollWidth > s.clientWidth + 1 || sc.scrollWidth > sc.clientWidth + 1) s.textContent = short;
    });
  }

  function renderSide() {
    applyPhone();
    var side = $("#side"); side.textContent = ""; $("#left-dash").textContent = "";
    if (g.phase !== "play") { var dk = $("#dock"); if (dk) dk.remove(); side.classList.remove("open"); }
    if (g.phase === "setup") {
      var who = g.players[g.setupOrder[g.setupIndex]];
      side.append(el("div", { class: "card" }, [el("h3", { text: "Choose starting states" }), el("p", { text: expo() ? who.name + " picks next. Start in any state: tap one. The ringed pins hold the trails on " + who.name + "'s list. The last driver in turn order picks first." : who.name + " picks next. Start anywhere east of the Mississippi: tap a lit state. A pin counts the open trails in its state; a ? crate hides an obstacle. The last driver in turn order picks first." }),
        expo() ? el("button", { class: "key key-small", type: "button", text: "See the trail lists", onclick: function () { showLists(who); } }) : null]));
      phoneDrawer(side, null);
      return;
    }
    if (g.phase === "over") { side.append(el("div", { class: "card" }, [el("h3", { text: g.players[g.winner].name + " wins!" }), el("button", { class: "key", text: "See the finish", onclick: winScreen }), el("button", { class: "key key-amber", text: "New game", onclick: function () { clearSave(); openSetup(); } }), el("button", { class: "key", text: "Return to menu", onclick: goHome })])); return; }
    var p = E.current(g), lim = E.limit(g), left = E.left(g);
    var lamps = el("div", { class: "lamps", "aria-label": left + " of " + lim + " actions left", "data-tip": "Actions: 6 in 2H, 4 in 4H, 2 in 4L. Moving, shifting, a switch, repair or a trail run costs one. Rerolls, bumps, obstacle tries and gear cards are free." });
    for (var i = 0; i < 8; i++) {
      if (i >= lim && i >= 6) continue;
      lamps.append(el("i", { class: "lamp" + (i < left ? " on" : "") + (i >= lim ? " gone" : "") }));
    }
    // Chunk 75: the turn summary stays until dismissed, the turn moves on or a run starts
    if (ui.yt && (g.phase !== "play" || ui.yt.pid !== g.turn || ui.yt.round !== g.round || g.attempt || (ui.online && !myTurn()))) ui.yt = null;
    var yt = ui.yt && !p.cpu ? yourTurnCard(p) : null;
    if (yt) side.append(yt);
    if (!yt || isPhone()) side.append(el("div", { class: "card turn-card" }, [
      el("img", { src: rigArt(rig(p.rig)), alt: rigName(p.rig) }),
      el("div", {}, [
        el("div", { class: "who", text: p.name }),
        el("div", { class: "meta", text: rigName(p.rig) + " · " + D.states[p.at].name + " · damage " + p.damage }),
        lamps
      ])
    ]));
    // The two-column landscape layout keeps the dashboard next to the map.
    var landscapeFit = document.body.classList.contains("deskfill");
    var wide = !landscapeFit && window.matchMedia("(min-width: 900px)").matches;
    var ld = $("#left-dash"); ld.textContent = "";
    if (wide) ld.append(dashCard(p));
    if (g.attempt) {
      // chunk 169: a computer's (or a rival's) run is watched: no keys or gear chips in its tray
      var watching = cpuActive() || (ui.online && !myTurn());
      var trayEl = window.MSGTray.render(g, p, act, { watch: watching }), tg = watching ? null : trayGear(ui.online ? g.players[ui.online.you] || p : p), tk = trayEl.querySelector(".tray-keys");
      if (tg && tk) { tk.after(tg); trayEl.classList.add("has-gear"); }
      side.append(trayEl);
      // The dashboard is the one place the rig is changed, mid-run too (right under the dice).
      if (!wide) side.append(dashCard(p));
    }
    // Chunk 73: the Here card (and its Run / Attempt keys) comes before the dashboard, so on a
    // laptop the next move is on screen without a scroll; its advisor sets the rig up in one tap.
    else { side.append(hereCard(p)); if (!wide) side.append(dashCard(p)); }
    side.append(gearCard(ui.online ? g.players[ui.online.you] || p : p));
    side.append(logCard());
    if (g.attempt && !ui.fillRun) side.scrollTop = 0; // a run starts: show the tray, not wherever the column was scrolled
    ui.fillRun = !!g.attempt;
    phoneDrawer(side, p);
    if (landscapeFit) deskPanels(side, p);
  }

  // Keep one live set of controls. Switching panels must not roll again or clear held dice.
  function deskPanels(side, p) {
    var keys = $("#desk-keys"), small = isShortLand();
    var key = [g.round, g.turn, p.at, g.attempt ? g.attempt.kind + g.attempt.stage : "here", small].join("/");
    if (ui.deskKey !== key) { ui.deskKey = key; ui.deskPage = "play"; }
    var pages = el("div", { class: "desk-pages" });
    var dashCardEl = $(".dash-card", side);
    var play = el("div", { class: "desk-play" });
    var info = el("div", { class: "desk-info" });
    Array.from(side.children).forEach(function (n) {
      if (n === dashCardEl) return;
      if (n.matches(".gear-card, .turn-card")) info.append(n);
      else if (n.matches(".log-card")) pages.append(n);
      else play.append(n);
    });
    pages.prepend(play, info);
    side.prepend(pages);
    var end = $(".here-end", play);
    if (end) end.parentNode.remove();
    else end = el("button", { class: "key here-end", text: "End turn" });
    end.disabled = !!g.attempt || watchingTurn(p);
    keys.hidden = false;
    keys.replaceChildren();
    var labels = [["play", g.attempt ? "Run" : "Here"]];
    if (small) labels.push(["rig", "Rig"]);
    labels.push(["gear", "Gear"], ["log", "Log"]);
    labels.forEach(function (pair) {
      var name = pair[0], icon = DOCK_ICONS[name];
      var b = el("button", { class: "desk-tab", "data-panel": name, "aria-controls": "side", onclick: function () {
        showDesk(ui.deskPage === name ? "play" : name);
      } }, [icon ? el("span", { html: icon, "aria-hidden": "true" }) : null, pair[1]]);
      keys.append(b);
    });
    keys.append(end);
    measureBoard();
    showDesk(ui.deskPage);
  }
  function showDesk(name) {
    var side = $("#side"), rigOnly = isShortLand() && name === "rig";
    ui.deskPage = name;
    $(".desk-pages", side).hidden = rigOnly;
    $(".desk-play", side).hidden = name !== "play";
    $(".desk-info", side).hidden = name !== "gear";
    $(".log-card", side).hidden = name !== "log";
    $(".dash-card", side).hidden = isShortLand() && !rigOnly;
    $$("#desk-keys [data-panel]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.panel === name)); });
    side.scrollTop = 0;
  }
  // Chunk 65: the trail log, newest first, grouped by round. Each line carries the colour dot
  // of the driver it starts with; a line that names a state is a button that shows it on the map.
  var stateRe = null, stateByName = {};
  function logState(text) {
    if (!stateRe) {
      var names = Object.keys(D.states).map(function (k) { stateByName[D.states[k].name] = k; return D.states[k].name; });
      names.sort(function (a, b) { return b.length - a.length; });
      stateRe = new RegExp("\\b(" + names.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")\\b");
    }
    var m = stateRe.exec(text);
    return m ? stateByName[m[1]] : null;
  }
  function logWho(text) {
    var best = null;
    g.players.forEach(function (q) { if (text.indexOf(q.name) === 0 && (!best || q.name.length > best.name.length)) best = q; });
    return best;
  }
  function logCard() {
    var box = el("div", { class: "log" }), lines = g.log.slice(-40).reverse(), ul = null, round;
    lines.forEach(function (l, i) {
      if (!ul || l.r !== round) {
        round = l.r;
        if (round != null) box.append(el("h4", { class: "log-round", text: "Round " + round + (round === g.round && g.phase === "play" ? " · now" : "") }));
        ul = el("ul", { class: "log-list" }); box.append(ul);
      }
      var who = logWho(l.text), st = logState(l.text);
      var dot = el("i", { class: "log-dot", "aria-hidden": "true", style: who ? "background:" + who.color : null });
      var kids = [dot, el("span", { text: l.text })];
      if (st) { // chunk 101: one small pin instead of "Map ›" on every line; the whole row is the button
        var pin = el("span", { class: "log-see", "aria-hidden": "true" });
        pin.innerHTML = '<svg viewBox="0 0 16 20" width="13" height="16"><path d="M8 1a6 6 0 0 0-6 6c0 4.4 6 11.5 6 11.5S14 11.4 14 7a6 6 0 0 0-6-6z" fill="currentColor"/><circle cx="8" cy="7" r="2.3" fill="var(--ivory)"/></svg>';
        kids.push(pin);
      }
      var line = st ? el("button", { class: "log-line", title: "Show " + D.states[st].name + " on the map", "aria-label": l.text + " Show " + D.states[st].name + " on the map.", onclick: function () { seeOnMap(st); } }, kids) : el("div", { class: "log-line" }, kids);
      ul.append(el("li", { class: l.kind }, [line]));
    });
    if (!lines.length) box.append(el("p", { class: "sub", text: "Nothing yet." }));
    return el("div", { class: "card log-card" }, [el("h3", { text: "Trail log" }), box]);
  }
  function seeOnMap(k) {
    if (isPhone()) { ui.tab = null; renderSide(); }
    else $("#map-wrap").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
    if (ui.showState) ui.showState(k);
    var s = map.states[k]; if (!s) return;
    if (ui.pinged) ui.pinged.classList.remove("ping");
    ui.pinged = s.grp; s.grp.classList.add("ping");
    clearTimeout(ui.pingT); ui.pingT = setTimeout(function () { s.grp.classList.remove("ping"); ui.pinged = null; }, 1800);
    pulseState(k);
  }
  function phoneDrawer(side, p) {
    var d = $("#dock");
    if (!isPhone() || g.phase !== "play") { side.removeAttribute("aria-hidden"); side.inert = false; }
    if (!isPhone() || $("#screen-game").hidden || g.phase !== "play") { if (d) d.remove(); side.classList.remove("open"); return; }
    if (g.attempt) { if (!ui.wasRun || !ui.tab) ui.tab = "rig"; } // a run opens on the tray; Gear and Log stay reachable mid-run
    else if (ui.wasRun) ui.tab = null; // the run is over: back to the map
    ui.wasRun = !!g.attempt;
    Array.prototype.forEach.call(side.children, function (n) { n.dataset.tab = tabFor(n); n.classList.toggle("tab-on", n.dataset.tab === ui.tab); });
    var wasOpen = side.classList.contains("open");
    side.classList.toggle("open", !!ui.tab);
    // a toast showing as the drawer opens or closes moves to its new spot at once, not by sliding across from the old one
    var tst = $("#toast");
    if (wasOpen !== !!ui.tab && tst && tst.classList.contains("show")) { tst.style.transition = "none"; void tst.offsetWidth; requestAnimationFrame(function () { tst.style.transition = ""; }); }
    side.setAttribute("aria-hidden", ui.tab ? "false" : "true");
    side.inert = !ui.tab; // closed: its grip can't take keyboard focus off screen
    if (!side.querySelector(".drawer-grip")) side.prepend(el("button", { class: "drawer-grip", "aria-label": "Close panel", onclick: function () { if (side._msgDragged) return; ui.tab = null; renderSide(); } }));
    drawerDrag(side);
    dock(p);
  }
  // The drawer's top (grip, the green Rig / run header, the rig picture) can be dragged down
  // to slide the drawer away and show the map; a short drag springs back.
  var DRAG_HANDLES = ".drawer-grip, .rig-head, .run-head, .rig-view";
  function drawerDrag(side) {
    if (side._msgDrag) return;
    side._msgDrag = true;
    var st = null;
    side.addEventListener("pointerdown", function (e) {
      if (!isPhone() || !side.classList.contains("open") || e.button > 0) return;
      if (!e.target.closest || !e.target.closest(DRAG_HANDLES)) return;
      side._msgDragged = false;
      st = { id: e.pointerId, y: e.clientY, t: e.timeStamp, dy: 0 };
    });
    side.addEventListener("pointermove", function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dy = Math.max(0, e.clientY - st.y);
      if (!side._msgDragged && dy < 8) return;
      if (!side._msgDragged) {
        side._msgDragged = true;
        try { side.setPointerCapture(e.pointerId); } catch (x) {}
        side.classList.add("dragging-down");
      }
      st.dy = dy;
      side.style.transform = "translateY(" + dy + "px)";
      e.preventDefault();
    });
    function end(e) {
      if (!st || e.pointerId !== st.id) return;
      var s = st; st = null;
      side.classList.remove("dragging-down");
      side.style.transform = "";
      if (!side._msgDragged) return;
      var fast = s.dy / Math.max(1, e.timeStamp - s.t) > 0.5;
      if (s.dy > Math.min(120, side.offsetHeight * 0.25) || (fast && s.dy > 30)) { ui.tab = null; renderSide(); }
      setTimeout(function () { side._msgDragged = false; }, 0);
    }
    side.addEventListener("pointerup", end);
    side.addEventListener("pointercancel", end);
  }

  // The live rig dashboard (js/dashboard.js). One instance, moved between renders so its
  // animations survive refreshes.
  var dash = null;
  function dashCard(p) {
    if (!dash) dash = window.MSGDash.create(function (a) { return act(a); });
    if (ui.dashGoal && (ui.dashGoal.k !== goalKey() || g.attempt)) { ui.dashGoal = null; dash.setGoal(null); }
    dash.update(g, p);
    var kids = [dash.el, rigRepair(p), fxChips()];
    return el("div", { class: "dash-card" }, kids);
  }
  // Owner, 2026-12-17: repair also lives on the rig card, under the dashboard (the Here card keeps its own).
  function rigRepair(p) {
    if (p.cpu || p.id !== g.turn || (ui.online && !myTurn())) return null;
    var fix = Math.min(D.REPAIR, p.damage), after = p.damage - fix, run = !!g.attempt, can = p.damage > 0 && !run && E.left(g) > 0;
    var why = !p.damage ? "no damage" : run ? "after the run" : E.left(g) <= 0 ? "no actions" : "1 action" + (after ? " · leaves " + after : "");
    return el("div", { class: "here-dmg rig-repair" }, [
      el("p", { class: "here-dmg-line" }, p.damage
        ? [el("b", { text: "\u2212" + p.damage + " damage" }), document.createTextNode(" comes off every roll.")]
        : [document.createTextNode("No damage. A repair fixes up to " + D.REPAIR + " for one action.")]),
      el("button", { class: "key key-2l rig-repair-key", type: "button", disabled: can ? null : "",
        "aria-label": can ? "Repair: fix " + fix + " damage for 1 action" + (after ? ", " + after + " left" : "") : "Repair: " + why,
        onclick: function () { act({ type: "repair" }); } },
        keyLines(p.damage ? "Repair \u2212" + fix : "Repair", why))
    ]);
  }

  // Shows the dashboard: the Rig tab on phones, else scrolls it into view and flashes it.
  // Chunk 100: opened from the advice, the controls it names are ringed until each is set (display
  // only: the player still makes every change on the dashboard). The rings last this turn, not a run.
  function goalKey() { return g && g.t ? [g.turn, g.round].join("|") : ""; }
  function openDashboard(goal) {
    if (goal) { goal = Object.assign({}, goal, { dmg0: E.current(g).damage }); ui.dashGoal = { setup: goal, k: goalKey() }; if (dash) dash.setGoal(goal); }
    if (isPhone()) { ui.tab = "rig"; renderSide(); }
    if (isShortLand() && $(".desk-pages")) showDesk("rig");
    var d = document.querySelector(".dash-card .dash");
    if (!d) return;
    // chunk 120: a dashboard taller than its scrolling column (landscape phones, with the advice's
    // caption) lines up its top, bezel and screws included, instead of its foot ("nearest" did)
    var sc = d.parentElement;
    while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    var room = sc && sc !== document.body ? sc.clientHeight : window.innerHeight;
    d.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: d.offsetHeight > room - 2 ? "start" : "nearest" });
    d.classList.remove("dash-flash"); void d.offsetWidth; d.classList.add("dash-flash");
  }
  // chunk 161: whose turn the card is showing when it isn't yours to play
  function watchingTurn(p) { return g.phase === "play" && p.id === g.turn && (!!p.cpu && !ui.online || !!ui.online && !myTurn()); }
  function hereCard(p) {
    var watch = watchingTurn(p);
    var kids = [el("h3", { text: D.states[p.at].name }),
      watch ? el("p", { class: "here-watch" }, [el("i", { "aria-hidden": "true", style: "background:" + p.color }), document.createTextNode(p.name + (p.cpu ? " is driving: its runs show here as it makes them." : "'s turn: their runs show here as they make them."))]) : null,
      hereRepair(p), hereGear(p)];
    if (p.mustClear) {
      // Chunk 70: one block like a trail's (obstacle line, then Set it up + Attempt side by side
      // on phones via the Batch 12 CSS, the advice under them).
      var o = g.obstacles[p.at], ob = el("div", { class: "obs-block" });
      // owner (2026-12-19): like a trail, a picture of the terrain and its chip (icon, word, target)
      // (short landscape phones skip the picture so Attempt stays in view)
      if (!isShortLand()) ob.append(obstaclePrint(o));
      ob.append(stageChips([{ terrain: o.terrain, target: o.target }], null));
      // chunk 195: what getting stuck costs, and the red obstacle's gear card, on the card itself
      ob.append(el("p", { class: "obs-line", text: "Obstacle: " + D.TERRAIN[o.terrain].name + " " + o.target + ". The attempt is free; getting stuck costs damage and ends your turn." + (o.target >= 30 ? " Red: beat it for a gear card." : "") }));
      // The owner (2026-12-16): no odds, setup advice or warnings before an attempt; you set the rig up during it.
      // On phones the key keeps its two-line shape ("Attempt" over "free").
      var two = compactHere() && !g.t.obstacleFailed;
      if (!watch) ob.append(el("button", { class: "key key-rust obs-go" + (two ? " key-2l" : ""), disabled: g.t.obstacleFailed ? "" : null, text: two ? null : g.t.obstacleFailed ? "Try again next turn" : "Attempt the obstacle", "aria-label": g.t.obstacleFailed ? null : "Attempt the obstacle (free)", onclick: function () { act({ type: "attemptObstacle" }); } }, two ? keyLines("Attempt", "free") : null));
      kids.push(ob);
    } else if (D.states[p.at].kind === "trail") kids.push(trailList(p.at, p));
    else kids.push(el("p", { text: "Obstacle cleared. You're free to drive on." }));
    var end = isPhone() ? null : el("button", { class: "key key-amber here-end" + (endLabel() !== "End turn" ? " armed" : ""), text: endLabel(), onclick: endTurnTap });
    if (end) kids.push(el("div", { class: "row", style: "margin-top:10px" }, [end]));
    return el("div", { class: "card here-card" }, kids);
  }
  // Chunk 155: damage and Repair sit under the state's name (they were at the card's foot, below
  // every trail), saying what the damage costs each roll and what a repair leaves.
  function hereRepair(p) {
    if (!p.damage || p.cpu || g.attempt || p.id !== g.turn || (ui.online && !myTurn())) return null;
    var can = E.left(g) > 0, fix = Math.min(4, p.damage), after = p.damage - fix;
    return el("div", { class: "here-dmg" }, [
      el("p", { class: "here-dmg-line" }, [el("b", { text: "\u2212" + p.damage + " damage" }), document.createTextNode(" comes off every roll.")]),
      el("button", { class: "key key-2l here-repair", type: "button", disabled: can ? null : "", title: can ? "Fix " + fix + " damage for 1 action" : "No actions left to repair",
        "aria-label": can ? "Repair: fix " + fix + " damage for 1 action" + (after ? ", " + after + " left" : "") : "Repair: no actions left", onclick: function () { act({ type: "repair" }); } },
        keyLines("Repair \u2212" + fix, can ? "1 action" + (after ? " · leaves " + after : "") : "no actions"))
    ]);
  }

  // Chunk 76: cards in hand that help the move this card is about (a run or the obstacle), one tap
  // away: guards before a risky run, damage fixes, a V8 Swap when actions are short. Roll cards
  // stay in the tray (they show there during the roll). Display only: tapping opens the card.
  function hereGear(p) {
    if (g.attempt || !gearMine(p) || p.cpu) return null;
    var move = (p.mustClear && !g.t.obstacleFailed) || canRunAt(p);
    if (!move) return null;
    var why = {};
    readyGear(p).forEach(function (id) {
      if (id === "roll-cage" || id === "skid-plates" || id === "spotter") why[id] = "Guards this " + (p.mustClear ? "attempt" : "run");
      else if (id === "spare-tire" || id === "zip-ties") why[id] = gearStatus(p, id).why;
      else if (id === "v8-swap" && E.left(g) <= 2) why[id] = "+2 actions";
    });
    var ids = Object.keys(why);
    if (!ids.length) return null;
    return el("div", { class: "here-gear", role: "group", "aria-label": "Gear for this " + (p.mustClear ? "obstacle" : "run") }, [el("small", { text: isPhone() ? "Gear" : "Gear for this " + (p.mustClear ? "obstacle" : "run") })].concat(ids.map(function (id) {
      var c = D.gear[id], n = p.gear.filter(function (x) { return x === id; }).length;
      return el("button", { class: "tg-chip ready", type: "button", title: c.text, "aria-label": c.name + (n > 1 ? " (" + n + ")" : "") + ": " + why[id] + ". " + c.text, onclick: function () { gearSheet(id); } },
        [el("img", { src: c.art, alt: "" }), el("span", { class: "tg-text" }, [el("b", { text: c.name + (n > 1 ? " ×" + n : "") }), el("i", { text: why[id] })])]);
    })));
  }

  // Chunk 74: the save prompt says what each card does here and what failing would cost.
  // Display only: the words follow the engine's commit / failAttempt / passStage rules.
  function saveWords(p, a) {
    var obs = a.kind === "obstacle", tr = obs ? null : E.trailById(a.trailId), last = tr && a.stage + 1 >= tr.stages.length;
    var where = obs ? "the " + D.states[p.at].name + " obstacle" : "stage " + (a.stage + 1) + " of " + tr.stages.length + " on " + tr.name;
    var winch = obs ? "Pull past the obstacle: it's cleared" + (a.target >= 30 ? " and you draw a gear card" : "") + ". No damage."
      : last ? "Pull through the last stage and claim " + tr.name + " (+" + tr.difficulty + "). No damage."
      : "Pull through stage " + (a.stage + 1) + " with no damage; the run goes on to stage " + (a.stage + 2) + ".";
    var shovel = "Dig out and roll " + (obs ? "the obstacle" : "stage " + (a.stage + 1)) + " again with fresh dice and fresh rerolls. No damage.";
    var n = D.TIRE_D4[p.tire] + (g.t.fx["beadlock-wheels"] ? 4 : 0), bump = a.bumped ? a.dice.filter(function (d) { return d.src === "bump"; })[0] : null;
    var dmg = n + "d4" + (bump ? " + " + bump.value + " (bump)" : "");
    var mitig = [];
    if (g.t.fx["roll-cage"]) mitig.push("halved by the roll cage");
    if (g.t.fx["skid-plates"]) mitig.push("skid plates cap the turn at 3");
    var lost = E.left(g);
    var fail = "Take " + dmg + " damage" + (mitig.length ? " (" + mitig.join(", ") + ")" : "") + " and your turn ends" + (lost > 0 ? ", with " + lost + " action" + (lost === 1 ? "" : "s") + " unused" : "") + ". " +
      (obs ? "You can try the obstacle again next turn." : "The run is lost: " + tr.name + " starts again from stage 1 next time.");
    return { where: where, winch: winch, shovel: shovel, fail: fail };
  }
  function savePrompt(saves) {
    var p = E.current(g), a = g.attempt; if (!a) return;
    var w = saveWords(p, a), gap = a.target - E.total(g, p, a);
    function opt(cls, label, text, fn) {
      return el("button", { class: "key save-opt " + cls, "aria-label": label + ". " + text, onclick: fn }, [el("b", { text: label }), el("small", { text: text })]);
    }
    var seen = {};
    var keys = saves.filter(function (c) { if (seen[c]) return false; seen[c] = 1; return true; }).map(function (c) {
      return opt("key-amber", "Use " + D.gear[c].name, c === "winch" ? w.winch : c === "shovel" ? w.shovel : D.gear[c].text, function () { closeSheet(); act({ type: "commit", save: c }); });
    });
    keys.push(opt("save-fail", "Take the failure", w.fail, function () { closeSheet(); act({ type: "commit" }); }));
    openSheet("You're coming up short", gap + " short on " + w.where + ". Your recovery gear can save it.", keys);
    $("#sheet").classList.add("save-sheet");
  }

  // This reference deck never exposes a player's hand or offers a play action.
  function gearGuide() {
    var deck = el("div", { class: "gear-guide" });
    D.gearIds.forEach(function (id) {
      deck.append(window.MSGHand.card(id));
    });
    var trigger = document.activeElement;
    openSheet("Gear guide", D.gearIds.length + " cards · Reference only", [deck], function () {
      if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
    }, "guide-sheet");
  }

  function gearCard(p) {
    var kids = [el("div", { class: "gear-heading" }, [
      el("h3", { text: "Gear in hand (" + p.gear.length + ")" }),
      el("button", { class: "key key-small gear-browse", text: "Browse all gear", onclick: gearGuide })
    ])];
    var ready = p.gear.filter(function (id) { return gearStatus(p, id).ready; }).length;
    if (p.gear.length) kids.push(window.MSGHand.hand(p.gear, { fresh: ui.freshGear || 0, open: gearSheet, status: function (id) { return gearStatus(p, id); } }));
    // chunk 150: an empty hand is one left-aligned paragraph (the centred note under it looked indented)
    else kids.push(el("p", { class: "hand-empty", text: "No gear yet. The first driver into an obstacle state finds some, and gear is free to use, any time on your turn." }));
    var note = !p.gear.length ? null : !gearMine(p) ? "Gear is free to use, any time on your turn." :
      ready ? "Gear is free to use. " + (ready === 1 ? "The glowing card helps" : ready + " glowing cards help") + " right now." : "Nothing here helps right now: each card says when it will.";
    if (note) kids.push(el("p", { class: "sub hand-note", text: note }));
    ui.freshGear = 0;
    return el("div", { class: "card hand-card gear-card" }, kids);
  }
  // Chunk 64: whether a card does something useful right now (it glows), and if not, when it
  // will. Display only: the engine still lets any card but the saves be played on your turn.
  // During an attempt the tray shows your whole hand (owner, 2026-12-07: gear must be easy to see
  // and usable mid-attempt). Cards that help right now glow; every card opens big on a tap, with
  // its Use key (the saves say they pop up by themselves when you come up short).
  function trayGear(p) {
    if (!g.attempt || p.id !== g.turn || !p.gear.length) return null;
    var ids = p.gear.filter(function (id, i) { return p.gear.indexOf(id) === i; });
    ids.sort(function (a, b) { return (gearStatus(p, b).ready ? 1 : 0) - (gearStatus(p, a).ready ? 1 : 0); });
    return el("div", { class: "tray-gear", role: "group", "aria-label": "Your gear (" + p.gear.length + (p.gear.length === 1 ? " card)" : " cards)") }, [el("small", { text: "Gear · " + p.gear.length })].concat(ids.map(function (id) {
      var c = D.gear[id], st = gearStatus(p, id), n = p.gear.filter(function (x) { return x === id; }).length;
      return el("button", { class: "tg-chip" + (st.ready ? " ready" : ""), type: "button", title: st.why, "aria-label": c.name + (n > 1 ? " (" + n + ")" : "") + ": " + st.why + ". " + c.text, onclick: function () {
        if (cpuActive()) return;
        gearSheet(id);
      } }, [el("img", { src: c.art, alt: "" }), el("span", { class: "tg-text" }, [el("b", { text: c.name + (n > 1 ? " ×" + n : "") }), el("i", { class: "tg-why", text: st.why }), el("i", { class: "tg-why-s", "aria-hidden": "true", text: st.short })])]);
    })));
  }
  function gearMine(p) { return g.phase === "play" && p.id === g.turn && (!ui.online || myTurn()) && !cpuActive(); }
  // Chunk 117: the small cards (fan and rows) show a one-line form of the reason; the card's
  // label, the tray and the Here card keep the full words.
  var SHORT_WHY = { "Offered if you fall short": "If you're short", "Working this turn": "Working now", "Play during a roll": "During a roll",
    "No damage to fix": "No damage", "Damage won't hurt rolls": "Ignores damage", "Before a risky run": "Before a run", "Before you drive": "Before driving",
    "Scout 3 obstacles": "Scouts 3", "Nothing hidden left": "None hidden", "Trade with a rival": "Trade gear", "Rivals have no gear": "Rivals: no gear",
    "Strap on a rival": "Strap a rival", "Nobody else here": "Nobody here" };
  function shortWhy(why) {
    if (SHORT_WHY[why]) return SHORT_WHY[why];
    if (/^Helps this \w+ roll$/.test(why)) return "Helps this roll";
    var m = /^For stage (\d+) \(/.exec(why); if (m) return "For stage " + m[1];
    return why;
  }
  function gearStatus(p, id) {
    var st = gearStatusFull(p, id); st.short = shortWhy(st.why); return st;
  }
  function gearStatusFull(p, id) {
    var c = D.gear[id], a = g.attempt;
    var yes = function (why) { return { ready: true, why: why }; }, no = function (why) { return { ready: false, why: why }; };
    if (c.when === "fail") return no(a ? "Offered if you fall short" : "Saves a failure");
    if (!gearMine(p)) return no("On your turn");
    if (g.t && g.t.fx[id]) return no("Working this turn");
    if (c.terrain) {
      var tn = D.TERRAIN[c.terrain].name.toLowerCase();
      if (a && a.terrain === c.terrain) return yes("Helps this " + tn + " roll");
      // later stages of this run count too: the card lasts the turn
      if (a && a.kind === "trail") {
        var later = (D.trails.filter(function (t) { return t.id === a.trailId; })[0] || { stages: [] }).stages.slice(a.stage + 1);
        for (var k = 0; k < later.length; k++) if (later[k].terrain === c.terrain) return yes("For stage " + (a.stage + 2 + k) + " (" + tn + ")");
      }
      return no("For a " + tn + " roll");
    }
    if (c.when === "attempt") return a ? yes("Helps this roll") : no("Play during a roll");
    var risky = a || p.mustClear || canRunAt(p);
    switch (id) {
      case "spare-tire": return p.damage ? yes("Fixes " + Math.min(10, p.damage) + " damage") : no("No damage to fix");
      case "zip-ties": return p.damage ? yes("Damage won't hurt rolls") : no("No damage yet");
      case "roll-cage": case "skid-plates": case "spotter": return risky ? yes("Guards this run") : no("Before a risky run");
      case "v8-swap": return yes("+2 actions");
      case "gas-cans": return a ? no("Before you drive") : yes("3 free moves");
      case "drone-survey": return Object.keys(g.obstacles).some(function (s) { return g.obstacles[s] && !g.obstacles[s].revealed && !p.peeked[s]; }) ? yes("Scout 3 obstacles") : no("Nothing hidden left");
      case "rooftop-tent": return g.players.some(function (o) { return o.id !== p.id && o.gear.length; }) ? yes("Trade with a rival") : no("Rivals have no gear");
      case "tow-strap": return g.players.some(function (o) { return o.id !== p.id && o.at === p.at; }) ? yes("Strap on a rival") : no("Nobody else here");
    }
    return yes("Ready");
  }
  function fxChips() {
    var ids = Object.keys(g.t ? g.t.fx : {}).filter(function (k) { return g.t.fx[k]; });
    if (g.t && g.t.bonus) ids.push("v8-swap");
    if (!ids.length) return null;
    return el("div", { class: "fx-row", "aria-label": "Active this turn" }, ids.map(function (id) {
      return el("span", { class: "fx-chip", title: D.gear[id].text, text: D.gear[id].name });
    }));
  }
  function gearSheet(id) {
    var c = D.gear[id], p = E.current(g);
    var kids = [window.MSGHand.card(id, { cls: "big" })];
    if (c.when === "fail") kids.push(el("p", { class: "sub", text: "Keep this one: it pops up by itself when you would fail." }));
    else if (id === "drone-survey") {
      kids.push(el("button", { class: "key key-amber", text: "Launch the drone", onclick: function () { closeSheet(); startPick(id); } }));
    } else if (id === "rooftop-tent") {
      var opps = g.players.filter(function (o) { return o.id !== p.id && o.gear.length; });
      if (!opps.length) kids.push(el("p", { class: "sub", text: "No opponent has gear to trade for." }));
      opps.forEach(function (o) {
        kids.push(el("p", { class: "sub", text: o.name + "'s gear: tap one to trade for it." }));
        kids.push(el("div", { class: "trade-row" }, o.gear.map(function (gid) {
          return window.MSGHand.card(gid, { button: true, small: true, onclick: function () { closeSheet(); act({ type: "play", card: id, target: o.id, take: gid }); } });
        })));
      });
    } else if (id === "tow-strap") {
      var here = g.players.filter(function (o) { return o.id !== p.id && o.at === p.at; });
      here.forEach(function (o) { kids.push(el("button", { class: "key key-amber", text: "Strap onto " + o.name, onclick: function () { closeSheet(); act({ type: "play", card: id, target: o.id }); } })); });
      if (!here.length) kids.push(el("p", { class: "sub", text: "Nobody else is in " + D.states[p.at].name + "." }));
    } else if (id === "spare-tire" && !p.damage) {
      kids.push(el("p", { class: "sub", text: "Your rig isn't damaged yet. Save it." }));
    } else if (g.t && g.t.fx[id]) {
      kids.push(el("p", { class: "sub", text: "Already active this turn." }));
    } else {
      kids.push(el("button", { class: "key key-amber", text: g.attempt && c.group !== "move" ? "Use it on this roll" : "Use it this turn", onclick: function () { closeSheet(); if (g.attempt) ui.tab = "rig"; act({ type: "play", card: id }); } }));
    }
    openSheet(c.name, null, kids);
    $("#sheet").classList.add("gear-sheet"); // chunk 183: short and landscape phones keep the card's key and choices in view
  }
  // Drone Survey: pick up to 3 hidden obstacle states right on the map.
  // chunk 181: on phones the Gear drawer closes so the whole map is free to pick on (it stayed open
  // over half the map); the bar sits at the map's foot in the Go bar's colours, clear of the actions pill.
  function startPick(card) {
    ui.pick = { card: card, chosen: [] };
    if (isPhone()) ui.tab = null;
    else if (window.matchMedia("(max-width: 899px)").matches) $("#map-wrap").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    refresh();
  }
  function pickBar() {
    var bar = $("#pick-bar");
    if (!ui.pick) { if (bar) bar.remove(); return; }
    if (!bar) { bar = el("div", { id: "pick-bar", class: "pick-bar" }); $("#map-wrap").append(bar); }
    bar.textContent = "";
    var n = ui.pick.chosen.length;
    bar.append(el("span", { class: "pick-count", role: "status", text: n ? n + " of 3 picked" : "Tap up to 3 ? tiles", "aria-label": "Drone survey: " + (n ? n + " of 3 picked" : "tap up to 3 hidden obstacles, then Fly") }),
      el("button", { class: "key key-small", text: "Cancel", onclick: function () { ui.pick = null; refresh(); } }),
      el("button", { class: "key key-small key-amber", disabled: n ? null : "", text: "Fly", onclick: function () {
        var c = ui.pick; ui.pick = null; var r = act({ type: "play", card: c.card, states: c.chosen });
        c.chosen.forEach(pulseState);
        if (r && r.ok !== false) droneReport(c.chosen);
      } }));
  }
  // chunk 182: say what the drone saw (only a dashed tile changed, and peeks off screen showed nothing):
  // each state's ground, its number and how far it is, then "Show on map" frames all of them.
  function droneReport(ks) {
    var me = E.current(g);
    var seen = ks.filter(function (k) { return me.peeked[k]; });
    if (!seen.length) return;
    var rows = seen.map(function (k) {
      var o = me.peeked[k], T = D.TERRAIN[o.terrain], path = me.at ? routeTo(me.at, k) : null, d = path ? path.length - 1 : null;
      return el("li", { class: "drone-row" + (o.target >= 30 ? " red" : "") }, [
        el("span", { class: "drone-tile", style: "background:" + terrainFill(o.terrain), text: String(o.target) }),
        el("span", { class: "drone-what" }, [el("b", { text: D.states[k].name }), el("small", { text: T.icon + " " + T.name + " " + o.target + (o.target >= 30 ? " · red: beat it for a gear card" : "") + (d != null ? " · " + d + (d === 1 ? " move" : " moves") + " away" : "") })])
      ]);
    });
    openSheet("The drone saw", "Only you can see these. They stay marked on your map with a dashed edge.", [
      el("ul", { class: "drone-list" }, rows),
      el("button", { class: "key key-amber", text: "Show on map", onclick: function () {
        closeSheet(); if (isPhone()) { ui.tab = null; renderSide(); }
        if (ui.frameRoute) ui.frameRoute(me.at ? [me.at].concat(seen) : seen);
        seen.forEach(pulseState);
      } })
    ]);
  }

  // Chunk 158: a driver's chip opens who they are and how they stand: where they are (stuck at an
  // obstacle or not), points to win, damage and gear, the last thing they did, a "Show on map" key,
  // then their badges. Display only.
  function shelf(p) {
    var toWin = Math.max(0, goalMax() - goalN(p)), on = g.phase === "play" && p.id === g.turn;
    var where = p.at ? (p.mustClear ? "Stuck at " + D.states[p.at].name + "'s obstacle" : "In " + D.states[p.at].name) : "Not on the map yet";
    var last = null;
    for (var i = g.log.length - 1; i >= 0 && !last; i--) { var w = logWho(g.log[i].text); if (w && w.id === p.id && !/ starts in /.test(g.log[i].text)) last = g.log[i]; }
    var info = el("div", { class: "who-info" }, [
      el("p", { class: "who-where" }, [el("b", { text: where }), on ? el("span", { class: "who-now", text: " · driving now" }) : null]),
      el("p", { class: "who-pts" }, [el("b", { text: goalWords(p) }), document.createTextNode(g.phase === "over" ? (g.winner === p.id ? " · won" : "") : " · " + toWin + (expo() ? " to go" : " to win"))]),
      el("p", { class: "who-rig" }, [p.damage > 0 ? el("b", { class: "who-dmg", text: "\u2212" + p.damage + " damage" }) : document.createTextNode("No damage"), document.createTextNode(" · " + p.gear.length + " gear card" + (p.gear.length === 1 ? "" : "s"))])
    ]);
    var kids = [el("div", { class: "who-head" }, [el("img", { class: "who-art", src: rigArt(rig(p.rig)), alt: "", style: "border-color:" + p.color }), info])];
    if (last) kids.push(el("p", { class: "who-last" }, [el("small", { text: "Last: " }), document.createTextNode(you(last.text))]));
    if (p.at) kids.push(el("button", { class: "key key-small who-see", type: "button", text: "Show on map", onclick: function () { closeSheet(); seeOnMap(p.at); } }));
    if (expo()) { kids.push(el("h4", { class: "shelf-h", text: "Trail list" })); kids.push(listEl(p)); kids.push(el("button", { class: "key key-small", type: "button", text: "See every driver's list", onclick: function () { showLists(p); } })); }
    kids.push(el("h4", { class: "shelf-h", text: "Badges · " + p.badges.length }));
    var row = el("div", { class: "shelf" });
    p.badges.forEach(function (id) { row.append(badgeEl(id, 96)); });
    kids.push(p.badges.length ? row : el("p", { class: "sub", text: "No trails claimed yet." }));
    openSheet(p.name, rig(p.rig).name + " · " + rig(p.rig).trim, kids);
  }
  // Chunks 188-189: in a game the guide is a route planner, not a picture wall: the trails in your
  // state first, then the open ones nearest first ("2 moves"), claimed ones last with who has them;
  // a tap on an open trail closes the sheet and shows its state on the map.
  function guideViewer() {
    if (!g || g.phase !== "play") return null;
    var me = ui.online ? g.players[ui.online.you] : E.current(g);
    if (me && me.cpu) me = g.players.filter(function (q) { return !q.cpu; })[0] || null;
    return me && me.at ? me : null;
  }
  function showGuide(sub, kids) {
    var search = el("input",{class:"trail-search",type:"search",placeholder:"Find a trail or state", "aria-label":"Find a trail or state"});
    var terrain = el("select",{"aria-label":"Filter by terrain"},[el("option",{value:"",text:"All terrain"})]);
    ["R","S","W","M","N"].forEach(function (key) {
      terrain.append(el("option",{value:key,text:D.TERRAIN[key].name}));
    });
    var count = el("span",{class:"atlas-count","aria-live":"polite"});
    var reset = el("button",{class:"key key-small",text:"Clear filters",onclick:function(){
      search.value=""; terrain.value=""; filter(); search.focus();
    }});
    var tools = el("div",{class:"atlas-find"},[search,terrain,count,reset]);
    openSheet("Trail guide",sub,[tools].concat(kids),null,"guide-sheet");
    var rows = $$(".shelf.guide",$("#sheet"));
    function filter() {
      var query=search.value.trim().toLowerCase(), total=0;
      var stateCode = D.states[query.toUpperCase()] ? query.toUpperCase() : null;
      rows.forEach(function(row){
        var matches=0;
        $$(".bcard",row).forEach(function(card){
          var t=E.trailById(card.dataset.trail);
          var match = (stateCode ? t.state===stateCode : !query || t.name.toLowerCase().includes(query) ||
            D.states[t.state].name.toLowerCase().includes(query)) &&
            (!terrain.value || t.stages.some(function(s){return s.terrain===terrain.value;}));
          card.hidden=!match;
          if (match) matches++;
        });
        row.hidden=!matches;
        var heading=row.previousElementSibling;
        if (heading && heading.classList.contains("shelf-h")) {
          heading.hidden=!matches;
          if (!heading.dataset.original) heading.dataset.original=heading.textContent;
          heading.textContent=query || terrain.value ? heading.dataset.original.replace(/ · [0-9]+$/, " · "+matches) : heading.dataset.original;
        }
        total+=matches;
      });
      count.textContent=total ? plural(total,"trail") : "No matching trails";
      reset.hidden=!query && !terrain.value;
    }
    search.addEventListener("input",filter);
    terrain.addEventListener("change",filter);
    filter();
  }
  function trailGuide() {
    function guideCard(id, size, grey, mark, where) {
      var f = badgeCard(id, size, grey, mark, where);
      f.dataset.trail=id;
      var route=E.trailById(id);
      f.querySelector("figcaption").append(el("small",{class:"guide-surfaces",text:route.stages.map(function(st){return D.TERRAIN[st.terrain].name;}).join(" · ")}));
      f.prepend(el("img", { class: "guide-print", src: E.trailById(id).art, alt: "", loading: "lazy" }));
      return f;
    }
    var me = guideViewer();
    if (!me) {
      var row = el("div", { class: "shelf guide" });
      D.trails.forEach(function (t) {
        var by = g && g.claimed[t.id];
        row.append(guideCard(t.id, 64, by != null, by != null ? el("i", { class: "badge-by", style: "background:" + g.players[by].color, title: "Claimed by " + g.players[by].name }) : null, true));
      });
      showGuide("All 40 trails · claimed ones are greyed", [row]);
      return;
    }
    var hops = {};
    var away = function (st) { if (hops[st] == null) { var r = routeTo(me.at, st); hops[st] = r ? r.length - 1 : 99; } return hops[st]; };
    var open = [], taken = [];
    D.trails.forEach(function (t) { (g.claimed[t.id] != null ? taken : open).push(t); });
    open.sort(function (a, b) { return away(a.state) - away(b.state) || b.difficulty - a.difficulty || (a.name < b.name ? -1 : 1); });
    var here = open.filter(function (t) { return t.state === me.at; }), rest = open.filter(function (t) { return t.state !== me.at; });
    var card = function (t) {
      var d = away(t.state), where = d === 0 ? "here" : d + (d === 1 ? " move" : " moves");
      var f = guideCard(t.id, 64, false, null, false);
      f.querySelector("figcaption").append(el("small", { text: t.state + " · " + t.difficulty + " pts" }), el("small", { class: "bcard-away" + (d === 0 ? " here" : ""), text: where }));
      var go = function () {
        closeSheet();
        clearPending();
        seeOnMap(t.state);
        if (g.phase === "play" && me.id===g.turn && !watchingTurn(me) && !g.attempt && !ui.pick) {
          if (t.state===me.at) tapState(t.state,true);
          else if (!quickDrive(t.state,t)) toast(E.canMove(g,me) || "No moves left this turn.");
        }
      };
      f.classList.add("bcard-key"); f.setAttribute("role", "button"); f.tabIndex = 0;
      f.setAttribute("aria-label", t.name + ", " + D.states[t.state].name + ", " + t.difficulty + " points, " + (d === 0 ? "in your state" : where + " away") + ". Show on map.");
      f.addEventListener("click", go);
      f.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } });
      return f;
    };
    var kids = [];
    if (here.length) { kids.push(el("h4", { class: "shelf-h", text: "Here in " + D.states[me.at].name })); var hr = el("div", { class: "shelf guide" }); here.forEach(function (t) { hr.append(card(t)); }); kids.push(hr); }
    kids.push(el("h4", { class: "shelf-h", text: "Open · nearest first · " + open.length }));
    var or = el("div", { class: "shelf guide" }); rest.forEach(function (t) { or.append(card(t)); }); kids.push(or);
    if (taken.length) {
      kids.push(el("h4", { class: "shelf-h", text: "Claimed · " + taken.length }));
      var tr = el("div", { class: "shelf guide" });
      taken.forEach(function (t) { var by = g.claimed[t.id], f = guideCard(t.id, 64, true, el("i", { class: "badge-by", style: "background:" + g.players[by].color, title: "Claimed by " + g.players[by].name }), true);
        f.querySelector("figcaption").append(el("small", { class: "bcard-away", text: g.players[by].name })); tr.append(f); });
      kids.push(tr);
    }
    showGuide("From " + D.states[me.at].name + " · Select an open trail to see it on the map.", kids);
  }

  // ---------- garage: lifetime stats, badge collection, medals ----------
  var RANKS = [[0, "Weekend Warrior"], [30, "Trail Rookie"], [90, "Rock Hopper"], [180, "Mud Slinger"], [300, "Trail Boss"], [500, "Legend of the Rubicon"]];
  function rankFor(pts) { var r = RANKS[0], next = null; RANKS.forEach(function (x, i) { if (pts >= x[0]) { r = x; next = RANKS[i + 1] || null; } }); return { name: r[1], next: next, base: r[0] }; }
  function medals(pr) {
    var has = function (id) { return pr.badges.indexOf(id) >= 0; }, inState = function (st) { return pr.badges.some(function (b) { return E.trailById(b).state === st; }); };
    var east = ["NC", "VA", "PA", "NH", "MD", "WV", "SC", "GA", "FL"].some(inState), west = ["CA", "OR", "NV", "UT", "AZ"].some(inState);
    // chunk 151: each medal carries how far along it is ([have, need]), shown as "2 / 5" until it's earned
    var n = pr.badges.length, utah = ["t33", "t34", "t35", "t36", "t37"].filter(has).length;
    var tens = pr.badges.some(function (b) { return E.trailById(b).difficulty === 10; }) ? 1 : 0;
    return [
      ["First claim", "Claim your first trail", n >= 1, [Math.min(n, 1), 1]],
      ["Ten-pointer", "Claim a difficulty-10 trail", !!tens, [tens, 1]],
      ["Moab regular", "Claim all five Utah trails", utah === 5, [utah, 5]],
      ["Coast to coast", "Badges from both the West and the East Coast", east && west, [(east ? 1 : 0) + (west ? 1 : 0), 2], west ? "West ✓ · East to go" : east ? "East ✓ · West to go" : null],
      ["Collector", "10 different badges", n >= 10, [Math.min(n, 10), 10]],
      ["Every trail", "All 40 badges", n >= 40, [n, 40]],
      ["Champion", "Win 5 games", pr.wins >= 5, [Math.min(pr.wins, 5), 5]]
    ];
  }
  function localProfile() { try { return JSON.parse(localStorage.getItem("msg-profile") || "null") || { games: 0, wins: 0, points: 0, badges: [], recorded: [] }; } catch (e) { return { games: 0, wins: 0, points: 0, badges: [], recorded: [] }; } }
  function recordFinish() {
    if (!g || g.phase !== "over" || ui.online) return;
    var humansList = g.players.filter(function (p) { return !p.cpu; });
    if (humansList.length !== 1) return; // pass & play: we can't tell which driver is this device's owner
    var me = humansList[0], id = String(g.seed) + "-" + g.round;
    var pr = localProfile(); pr.recorded = pr.recorded || [];
    if (pr.recorded.indexOf(id) < 0) {
      logExpedition(pr, me);
      pr.recorded.push(id); pr.games++; if (g.winner === me.id) pr.wins++; pr.points += me.score;
      me.badges.forEach(function (b) { if (pr.badges.indexOf(b) < 0) pr.badges.push(b); });
      try { localStorage.setItem("msg-profile", JSON.stringify(pr)); } catch (e) { /* ignore */ }
    }
    if (window.MSGOnline.signedIn()) goOnline().then(function () { return window.MSGOnline.call("record", { id: id, won: g.winner === me.id, points: me.score, badges: me.badges }); }).catch(function () {});
  }
  // Record local calendar days at the finish. Older profiles have no trustworthy
  // dates. Keep one permanent first entry per badge and the 30 latest trips.
  function logExpedition(pr, me) {
    var now = new Date();
    var day = [now.getFullYear(), now.getMonth()+1, now.getDate()].join("-");
    var book = pr.passport || (pr.passport = { first: {}, trips: [] });
    me.badges.forEach(function (id) {
      if (!book.first[id] && pr.badges.indexOf(id) < 0) book.first[id] = { day:day, rig:me.rig };
    });
    book.trips.unshift({ day:day, rig:me.rig, points:me.score, won:g.winner===me.id,
      rounds:g.round, trails:me.badges.slice(), path:(me.path || []).slice() });
    book.trips.length = Math.min(30,book.trips.length);
  }
  function bookDate(day) {
    var parts=day.split("-").map(Number);
    return new Date(parts[0],parts[1]-1,parts[2]).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
  }

  function trailPage(t, collection, book, owned, trigger) {
    var dialog=el("dialog",{class:"patch-view trail-page","aria-label":"Trail page"});
    var close=el("button",{class:"key key-small",text:"Close",onclick:function(){dialog.close();}});
    var page=el("article",{"aria-live":"polite","aria-atomic":"true"});
    var counter=el("span",{class:"page-number"});
    var index=collection.indexOf(t);
    function turn(step) {
      index=(index+step+collection.length)%collection.length;
      var trail=collection[index], earned=owned.has(trail.id), first=book.first[trail.id];
      var state=D.states[trail.state].name;
      counter.textContent=(index+1)+" / "+collection.length;
      var art=el("div",{class:"page-panorama"},[el("img",{src:trail.art,alt:""})]);
      var patch=el("button",{class:"page-patch", "aria-pressed":"false", "aria-label":"Enlarge "+trail.name+" badge",
        onclick:function(){
          var zoom=page.classList.toggle("expanded");
          patch.setAttribute("aria-pressed",String(zoom));
          patch.setAttribute("aria-label",zoom?"Show trail details":"Enlarge "+trail.name+" badge");
        }},[badgeEl(trail.id,380,!earned)]);
      page.classList.remove("expanded");
      var status=el("div",{class:"ink-mark"+(earned?" earned":"")},[
        el("b",{text:earned ? first ? "Logged" : "Claimed" : "Unclaimed"}),
        el("span",{text:earned && first ? bookDate(first.day) : trail.state+" · "+trail.difficulty+" pts"})
      ]);
      var notes=el("div",{class:"page-notes"},[
        el("small",{text:state+" · "+trail.difficulty+" points"}),
        el("h2",{text:trail.name}),
        el("ol",{class:"page-stages","aria-label":"Stage targets"},trail.stages.map(function(s,i){
          return el("li",{class:"surface-"+s.terrain, "aria-label":"Stage "+(i+1)+", "+D.TERRAIN[s.terrain].name+", target "+s.target},[
            el("b",{text:s.target}),el("span",{text:D.TERRAIN[s.terrain].name})
          ]);
        })),
        earned && first ? el("div",{class:"page-rig"},[
          el("img",{src:rigArt(rig(first.rig)),alt:""}),
          el("div",{},[el("small",{text:"First claimed with"}),el("strong",{text:rigName(first.rig)})])
        ]) : el("p",{text:earned?"This badge was earned without a dated entry on this device.":"Claim this trail and finish a solo game to add its stamp to your passport."})
      ]);
      var restoreFocus=page.contains(document.activeElement);
      page.replaceChildren(art,patch,status,notes);
      if (restoreFocus) patch.focus({preventScroll:true});
      dialog.scrollTop=0;
    }
    var nav=el("div",{class:"page-turn"},[
      el("button",{text:"‹ Previous","aria-label":"Previous trail",onclick:function(){turn(-1);}}),
      counter,
      el("button",{text:"Next ›","aria-label":"Next trail",onclick:function(){turn(1);}})
    ]);
    dialog.append(el("div",{class:"page-head"},[el("b",{text:"Expedition Passport"}),close]),page,nav);
    dialog.addEventListener("keydown",function(e){
      if (e.key==="Escape") e.stopPropagation();
      if (e.key==="ArrowLeft" || e.key==="ArrowRight") {
        e.preventDefault(); e.stopPropagation(); turn(e.key==="ArrowRight"?1:-1);
      }
    });
    dialog.addEventListener("close",function(){dialog.remove(); trigger.focus({preventScroll:true});});
    document.body.append(dialog);
    turn(0); dialog.showModal();
  }

  function passportCard(t, collection, book, owned) {
    var earned=owned.has(t.id), card=badgeCard(t.id,earned?108:88,!earned,null,true);
    var trigger=el("button",{class:earned?"patch-open":"patch-preview",type:"button",
      "aria-label":(earned?"View earned badge for ":"Preview ")+t.name+", "+D.states[t.state].name+", "+t.difficulty+" points",
      "aria-haspopup":"dialog",onclick:function(){trailPage(t,collection,book,owned,trigger);}});
    trigger.append(card.querySelector(".badge"));
    card.prepend(trigger);
    return card;
  }

  function logbook(book, collection, owned) {
    var list=el("section",{class:"trip-log"},[el("h3",{text:"Expedition log"}),
      el("p",{text:book.trips.length?"Up to 30 recent solo games on this device.":"Finish a solo game to start a dated record of your rigs, routes and trail claims on this device."})]);
    var states=new Set(), rigs=new Set(), total=0;
    book.trips.forEach(function(trip){
      rigs.add(trip.rig); trip.path.forEach(function(k){states.add(k);}); total+=trip.trails.length;
    });
    if (book.trips.length) list.append(el("div",{class:"log-totals"},[
      plural(states.size,"state"), plural(rigs.size,"rig"), plural(total,"claim")
    ].map(function(txt){return el("b",{text:txt});})));
    book.trips.forEach(function(trip,i){
      var details=el("details",{open:i===0?"":null},[
        el("summary",{},[
          el("img",{src:rigArt(rig(trip.rig)),alt:"",loading:"lazy"}),
          el("span",{},[el("small",{text:bookDate(trip.day)}),el("b",{text:rigName(trip.rig)})]),
          el("strong",{text:(trip.won?"Win · ":"")+trip.points+" pts"})
        ]),
        el("p",{text:plural(trip.rounds,"round")+" · "+plural(trip.trails.length,"trail")+" claimed"}),
        el("div",{class:"trip-path",text:trip.path.join(" › ")})
      ]);
      trip.trails.forEach(function(id){
        var t=E.trailById(id); if(!t) return;
        var key=el("button",{text:t.name+" ›","aria-haspopup":"dialog",onclick:function(){trailPage(t,collection,book,owned,key);}});
        details.append(key);
      });
      list.append(details);
    });
    return list;
  }
  function garage() {
    var show2 = function (pr, where, local) {
      var book = (local || pr).passport || { first:{}, trips:[] };
      var owned = new Set(pr.badges);
      var rk = rankFor(pr.points), shelf = el("div", { class: "shelf guide" }), ms = medals(pr);
      // chunk 152: claimed badges first, then the rest; each card says where the trail is and what it's worth
      var got = D.trails.filter(function (t) { return pr.badges.indexOf(t.id) >= 0; }), left = D.trails.filter(function (t) { return pr.badges.indexOf(t.id) < 0; });
      var collection = got.concat(left);
      if (!got.length) shelf.append(el("p",{class:"book-intro",text:"Open a badge to explore its trail. Finish a solo game to keep the badges you claim."}));
      var grp = function (txt) { return el("h4", { class: "shelf-h", text: txt }); };
      if (got.length) { shelf.append(grp("Claimed · " + got.length)); got.forEach(function (t) { shelf.append(passportCard(t,collection,book,owned)); }); }
      if (left.length) { shelf.append(grp(got.length ? "Still to claim · " + left.length : "All " + left.length + " still to claim")); left.forEach(function (t) { shelf.append(passportCard(t,collection,book,owned)); }); }
      var bar = el("div", { class: "rank-bar" }, [el("b", { style: "width:" + (rk.next ? Math.round((pr.points - rk.base) / (rk.next[0] - rk.base) * 100) : 100) + "%" })]);
      var nav=el("div",{class:"passport-nav",role:"group","aria-label":"Passport sections"});
      var sections=[shelf,el("section",{class:"cabinet"}),logbook(book,collection,owned)];
      ["Badges","Trophy case","Logbook"].forEach(function(label,i){
        sections[i].hidden=i!==0;
        nav.append(el("button",{text:label,"aria-pressed":String(i===0),onclick:function(){
          sections.forEach(function(panel,j){
            panel.hidden=j!==i;
            nav.children[j].setAttribute("aria-pressed",String(i===j));
          });
          $("#sheet").scrollTop=0;
        }}));
      });
      var cover=[
        el("div", { class: "rank" }, [el("div", { class: "rank-art", html: window.MSGBadges.ornament("mesa") }), el("p", { class: "rank-name", text: rk.name }), bar, el("p", { class: "sub", text: pr.points + " trail points" + (rk.next ? " · " + (rk.next[0] - pr.points) + " to " + rk.next[1] : "") })]),
        el("div", { class: "stats" }, [["Games", pr.games], ["Wins", pr.wins], ["Badges", pr.badges.length + " / 40"]].map(function (x) { return el("div", {}, [el("b", { text: String(x[1]) }), el("span", { text: x[0] })]); })),
      ];
      sections[1].append(
        el("h3", { text: "Medals · " + ms.filter(function (m) { return m[2]; }).length + " of " + ms.length + " earned" }),
        el("ul", { class: "medals" }, ms.map(function (m, index) {
          var pg = m[3], tag = m[2] ? "Earned" : pg[1] > 1 ? pg[0] + " / " + pg[1] : "Not yet";
          var li = el("li", { class: m[2] ? "won" : "" }, [el("div", { class: "award-art", html: window.MSGBadges.medal(index) }), el("b", { text: m[0] }), el("span", { text: m[4] && !m[2] ? m[1] + " · " + m[4] : m[1] }), el("em", { class: "medal-tag", text: tag })]);
          if (!m[2] && pg[1] > 1) li.append(el("i", { class: "medal-bar", "aria-hidden": "true" }, [el("b", { style: "width:" + Math.round(pg[0] / pg[1] * 100) + "%" })]));
          return li;
        }))
      );
      openSheet("Expedition Passport", "", cover.concat([nav],sections,el("p",{class:"book-source",text:where})),
        function(){ $("#btn-garage").focus({preventScroll:true}); }, "garage-sheet");
      $("#sheet").scrollTop=0;
    };
    if (window.MSGOnline.signedIn()) {
      goOnline().then(function () { return window.MSGOnline.call("profile"); }).then(function (r) {
        if (r.error) throw new Error(r.error);
        var loc = localProfile(); var pr = r.profile;
        loc.badges.forEach(function (b) { if (pr.badges.indexOf(b) < 0) pr.badges.push(b); });
        show2(pr, "MJ Games account · " + window.MSGOnline.user(), loc);
      }).catch(function () { show2(localProfile(), "This device (offline)"); });
    } else show2(localProfile(), "Saved on this device");
  }

  // Everyone's route; with `upto` (a round), only what had happened by the end of that round,
  // plus a pin for each trail claimed by then (end-of-game replay).
  function routeMap(players, upto, svg, steps) {
    var M = window.MSGMap, NS = "http://www.w3.org/2000/svg";
    if (!svg) {
      svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 " + M.w + " " + M.h); svg.setAttribute("class", "finish-map"); svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Everyone's route across the map");
      // Reuse the same relief plate and boundaries as the playable map.
      var paper = !!map.baseUrl;
      if (paper) { svg.classList.add("paper"); svg.append(sv("image", { x: 0, y: 0, width: M.w, height: M.h, href: map.baseUrl, preserveAspectRatio: "none" })); }
      svg.append(neighborLand("route-hatch"));
      Object.keys(M.states).forEach(function (k) {
        var pa = document.createElementNS(NS, "path"); pa.setAttribute("d", M.states[k].d);
        pa.setAttribute("class", "fm-st" + (D.states[k] && D.states[k].kind === "trail" ? " trail" : "")); svg.append(pa);
      });
      if (paper) svg.append(sv("path", { class: "ink-edge topo-line idx", d: inkD() }));
      // frame where the game was actually played (keeps the map's shape)
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      players.forEach(function (p) { (p.path && p.path.length ? p.path : [p.at]).forEach(function (k) { var q = M.states[k]; if (!q) return; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }); });
      if (x1 >= x0) {
        var r = M.h / M.w, w = Math.min(M.w, Math.max(M.w * 0.45, x1 - x0 + 160, (y1 - y0 + 160) / r)), h = w * r;
        var vx = Math.max(0, Math.min(M.w - w, (x0 + x1) / 2 - w / 2)), vy = Math.max(0, Math.min(M.h - h, (y0 + y1) / 2 - h / 2));
        svg.setAttribute("viewBox", vx + " " + vy + " " + w + " " + h);
      }
    }
    Array.prototype.slice.call(svg.querySelectorAll(".fm-live")).forEach(function (n) { n.remove(); });
    var live = upto != null, drivers=[], stars=[];
    var scale=svg.viewBox.baseVal.width/660;
    players.forEach(function (p,i) {
      var path=p.path && p.path.length ? p.path : [p.at], rr=p.pathR;
      var pts=[], first=0;
      path.forEach(function (k,j) {
        if (!M.states[k] || (live && rr[j]>upto)) return;
        var offset=(i-(players.length-1)/2)*6*scale;
        pts.push([M.states[k].x+offset,M.states[k].y+offset]);
        if (!live || rr[j]<upto) first=pts.length-1;
      });
      if (!pts.length) return;
      var route=sv("polyline",{class:"fm-route fm-live still",stroke:p.color});
      var edge=sv("polyline",{class:"fm-road-edge fm-live"});
      svg.append(edge,route);
      var token=sv("g",{class:"fm-live fm-driver","data-player":p.id});
      token.append(sv("circle",{r:25,class:"fm-end",fill:p.color}),sv("circle",{r:20,fill:"#fff5d7"}));
      var rig=sv("g",{class:"fm-vehicle"});
      rig.innerHTML=window.MSGRigs.svg(p.rig,{bare:true});
      var profile=rig.firstElementChild;
      profile.setAttribute("x",-21); profile.setAttribute("y",-10);
      profile.setAttribute("width",42); profile.setAttribute("height",19);
      token.append(rig);
      var driver={token:token,leader:sv("line",{class:"fm-live fm-leader"})};
      drivers.push(driver);
      // Keep the previous rounds intact and draw only this round's new legs.
      var segments=pts.length-1-first, prefix=pts.slice(0,first+1).join(" ");
      function paint(f) {
        var pos=first+segments*f, j=Math.min(pts.length-1,Math.floor(pos)), a=pts[j], b=pts[j+1] || a;
        var u=pos-j, x=a[0]+(b[0]-a[0])*u, y=a[1]+(b[1]-a[1])*u;
        var points=prefix+" "+pts.slice(first+1,j+1).join(" ")+" "+x+","+y;
        route.setAttribute("points",points); edge.setAttribute("points",points);
        var left=(j+1<pts.length ? b[0]-a[0] : j ? a[0]-pts[j-1][0] : 0)<0;
        rig.setAttribute("transform",left?"scale(-1 1)":"");
        driver.x=x; driver.y=y;
      }
      if (steps && segments) steps.push(paint);
      paint(steps && segments ? 0 : 1);
    });
    drivers.forEach(function(d){svg.append(d.leader);});
    drivers.forEach(function(d){svg.append(d.token);});
    // Separate nearby teams in screen space without changing route endpoints.
    function place() {
      var v=svg.viewBox.baseVal, pad=26*scale;
      drivers.forEach(function(d){d.cx=d.x; d.cy=d.y;});
      for (var pass=0;pass<10;pass++) drivers.forEach(function(d,i){
        for (var j=0;j<i;j++) {
          var q=drivers[j], dx=d.cx-q.cx, dy=d.cy-q.cy;
          var distance=Math.hypot(dx,dy), push=(pad*2.12-distance)/2;
          if (push<=0) continue;
          var x=distance?dx/distance:1, y=distance?dy/distance:0;
          d.cx+=push*x; d.cy+=push*y; q.cx-=push*x; q.cy-=push*y;
        }
        d.cx=Math.max(v.x+pad,Math.min(v.x+v.width-pad,d.cx));
        d.cy=Math.max(v.y+pad,Math.min(v.y+v.height-pad,d.cy));
      });
      drivers.forEach(function(d){
        d.leader.setAttribute("x1",d.x); d.leader.setAttribute("y1",d.y);
        d.leader.setAttribute("x2",d.cx); d.leader.setAttribute("y2",d.cy);
        d.token.setAttribute("transform","translate("+d.cx+" "+d.cy+") scale("+scale+")");
      });
    }
    // Pack stars around the actual stops. If a rig occupies the preferred
    // position, try neighbouring bearings before moving a star further out.
    function markClaims() {
      var v=svg.viewBox.baseVal;
      var used=drivers.map(function(d){return {x:d.cx,y:d.cy,r:39*scale};});
      stars.forEach(function(star){
        var x,y;
        for (var k=0;k<48;k++) {
          var bearing=(k%12)*Math.PI/6, radius=(30+Math.floor(k/12)*18)*scale;
          x=star.state.x+Math.sin(bearing)*radius; y=star.state.y-Math.cos(bearing)*radius;
          if (x<v.x+12*scale || y<v.y+12*scale || x>v.x+v.width-12*scale || y>v.y+v.height-12*scale) continue;
          if (!used.some(function(q){return Math.hypot(x-q.x,y-q.y)<q.r;})) break;
        }
        used.push({x:x,y:y,r:22*scale});
        star.pin.setAttribute("transform","translate("+x+" "+y+") scale("+scale+")");
      });
    }
    if (live && g && g.claimLog) g.claimLog.forEach(function(cl){
      if (cl.round>upto || !M.states[cl.state]) return;
      var player=g.players[cl.player];
      var pin=sv("g",{class:"fm-claim fm-live"+(cl.round===upto?" fresh":"")});
      stars.push({pin:pin,state:M.states[cl.state]});
      pin.append(sv("path",{d:"M0 -11 L3.2 -3.4 L11 -3.4 L4.8 1.6 L7 9 L0 4.6 L-7 9 L-4.8 1.6 L-11 -3.4 L-3.2 -3.4Z",
        fill:player?player.color:"var(--amber)",stroke:"var(--ivory)","stroke-width":2}));
      svg.append(pin);
    });
    place();
    markClaims();
    if (steps && steps.length) steps.push(function(f){place(); if(f===1) markClaims();});
    return svg;
  }

  // Round data is authoritative. Playback interpolates a driver's own legs
  // within a round, without inferring an order between different drivers.
  function replayEl() {
    var game=g, players=game.players;
    if (!game.claimLog || !players.every(function(p){return p.pathR && p.path && p.pathR.length===p.path.length;}))
      return [routeMap(players)];
    var last=game.round, now=last, running=false, raf=0, elapsed=0, previous=0, speed=1, steps=[];
    var atlas=routeMap(players,now), label=el("output",{class:"rp-label"});
    var still=el("div",{class:"rp-scene"}), scores=el("div",{class:"rp-scores"});
    var play=el("button",{class:"key key-small",text:"▶ Replay",onclick:toggle});
    var rate=el("button",{class:"key key-small rp-rate",text:"1×","aria-label":"Replay speed, 1 times",onclick:function(){
      speed=speed===1?2:1; rate.textContent=speed+"×"; rate.setAttribute("aria-label","Replay speed, "+speed+" times");
    }});
    var range=el("input",{type:"range",min:"0",max:last,step:"1",value:last,"aria-label":"Replay round",
      oninput:function(){show(+range.value,false);stop();}});
    var expand=el("button",{class:"key key-small rp-expand","aria-label":"Expand replay",title:"Expand replay",
      html:'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" fill="none"><path d="M2 8V2H8M12 2H18V8M18 12V18H12M8 18H2V12"/></svg>',onclick:expandReplay});
    var controls=el("div",{class:"replay"},[play,range,rate,expand]);
    var panel=el("section",{class:"expedition-replay","aria-label":"Expedition replay"},[still,atlas,scores,controls,label]);
    var theater=null;
    function expandReplay() {
      if (theater) return;
      var anchor=document.createComment("replay");
      panel.before(anchor);
      var close=el("button",{class:"key key-small",text:"Done",onclick:function(){theater.close();}});
      theater=el("dialog",{class:"replay-theater","aria-label":"Expedition replay"},[
        el("header",{},[el("strong",{text:"Expedition replay"}),close]),panel
      ]);
      theater.addEventListener("keydown",function(e){if(e.key==="Escape") e.stopPropagation();});
      theater.addEventListener("close",function(){
        anchor.replaceWith(panel); theater.remove(); theater=null;
        if (expand.isConnected) expand.focus({preventScroll:true});
      });
      document.body.append(theater); theater.showModal();
    }
    function show(round,moving) {
      now=round; range.value=String(round); elapsed=0; steps=[];
      routeMap(players,round,atlas,moving?steps:null);
      atlas.classList.toggle("tracing",steps.length>0);
      caption(round,steps.length>0);
    }
    function caption(round,traveling) {
      var claims=traveling ? [] : game.claimLog.filter(function(c){return c.round===round;});
      var title=round?"Round "+round+" of "+last:"Starting states";
      var names=claims.map(function(c){return players[c.player].name+" claimed "+E.trailById(c.trail).name;});
      label.textContent=title+(names.length?" · "+names.join(" · "):"");
      range.setAttribute("aria-valuetext",label.textContent);
      var lead=claims.length ? E.trailById(claims[claims.length-1].trail) : null;
      var featured=players.find(function(p){return p.pathR.includes(round);}) || players[round%players.length];
      var banner=lead ? lead.art : rigArt(rig(featured.rig));
      still.replaceChildren(el("img",{src:banner,alt:""}),el("div",{},[
        el("small",{text:lead?D.states[lead.state].name+" · "+lead.difficulty+" pts":title}),
        el("b",{text:lead?lead.name:round===0?"The starting line":round===last && !traveling?"The finish":featured.name+" · "+rig(featured.rig).name})
      ]));
      if (lead) still.append(badgeEl(lead.id,68));
      scores.replaceChildren();
      var through=traveling?round-1:round;
      players.forEach(function(p){
        var sum=0, state="";
        game.claimLog.forEach(function(c){if(c.player===p.id && c.round<=through) sum+=E.trailById(c.trail).difficulty;});
        p.path.forEach(function(k,j){if(p.pathR[j]<=through) state=k;});
        var row=el("div",{},[el("i",{style:"background:"+p.color}),el("b",{text:p.name}),el("span",{text:state}),el("strong",{text:sum+" pts"})]);
        scores.append(row);
      });
    }
    function stop() {
      running=false; cancelAnimationFrame(raf); previous=0;
      play.textContent=now===last && !steps.length?"▶ Replay":"▶ Resume";
    }
    function frame(time) {
      if (!running || !panel.isConnected || $("#sheet").hidden || game!==g) { stop(); return; }
      if (previous) elapsed+=Math.min(100,time-previous)*speed;
      previous=time;
      var f=calmMap()?1:Math.min(1,elapsed/880);
      if (steps.length) {
        steps.forEach(function(draw){draw(f);});
        if (f===1) { steps=[]; atlas.classList.remove("tracing"); caption(now,false); }
      }
      if (elapsed>=(now===0?800:1950)) {
        if (now===last) {stop();return;}
        show(now+1,!calmMap());
      }
      raf=requestAnimationFrame(frame);
    }
    function toggle() {
      if (running) {stop();return;}
      if (now===last && !steps.length) show(0,false);
      running=true; play.textContent="❚❚ Pause"; raf=requestAnimationFrame(frame);
    }
    show(last,false);
    return [panel,function(){stop(); if(theater) theater.close();}];
  }
  function summaryText() {
    var ranked = g.players.slice().sort(function (a, b) { return b.score - a.score; }), w = g.players[g.winner];
    var lines = ["Mud, Steel & Glory: " + w.name + " won in round " + g.round + " (" + rigName(w.rig) + ")."];
    ranked.forEach(function (p, i) {
      lines.push((i + 1) + ". " + p.name + " (" + rigName(p.rig) + "): " + p.score + " pts" + (p.badges.length ? ", " + p.badges.map(function (id) { return E.trailById(id).name; }).join(", ") : ""));
    });
    return lines.join("\n");
  }
  function shareSummary() {
    var t = summaryText();
    if (navigator.share) { navigator.share({ title: "Mud, Steel & Glory", text: t }).catch(function () { /* cancelled */ }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast("Game summary copied."); }, function () { toast(t); });
    else toast(t);
  }
  function rematch() {
    var ps = g.players, target = g.targetScore;
    ui.creating = false;
    ui.setup = { count: ps.length, target: target, mode: g.mode, seats: [0, 1, 2, 3].map(function (i) {
      var p = ps[i]; return p ? { name: p.name, rig: p.rig, kind: p.cpu ? (p.level || "boss") : "human" } : { name: "Computer " + i, rig: D.rigs[i].id, kind: "boss" };
    }) };
    closeSheet(); clearSave(); show("setup"); renderSetup(); $("#btn-start").click();
  }
  // chunk 193: the standings' badges name their trails: each is a key ("Black Gap 4x4 Trail, Texas,
  // 6 points"), and a tap rings it and names it on a line under the row (they were bare medallions)
  function fpBadges(p) {
    var cap = el("p", { class: "fp-pick", "aria-live": "polite", hidden: "" }), on = null;
    var keys = p.badges.map(function (id) {
      var t = E.trailById(id), st = t && D.states[t.state], words = t ? t.name + (st ? " · " + st.name : "") + " · " + t.difficulty + " pts" : id;
      var b = el("button", { class: "fp-badge", type: "button", title: words, "aria-pressed": "false",
        "aria-label": t ? t.name + ", " + (st ? st.name + ", " : "") + t.difficulty + " points" : id,
        onclick: function () {
          if (on) on.setAttribute("aria-pressed", "false");
          if (on === b) { on = null; cap.hidden = true; return; }
          on = b; b.setAttribute("aria-pressed", "true"); cap.textContent = words; cap.hidden = false;
        } }, [badgeEl(id, p.id === g.winner ? 62 : 44)]);
      return b;
    });
    return el("div", { class: "fp-badges-wrap" }, [el("div", { class: "fp-badges" }, keys), cap]);
  }
  function winScreen() {
    recordFinish();
    // A failure flash from the last stage must not sit over the standings.
    document.querySelectorAll(".run-flash").forEach(function (f) { f.remove(); });
    var w = g.players[g.winner];
    var ranked = g.players.slice().sort(function (a, b) { return (b.id === g.winner) - (a.id === g.winner) || goalN(b) - goalN(a) || b.score - a.score; });
    var podium = el("ol", { class: "finish-podium" }, ranked.map(function (p, i) {
      var pct = Math.min(100, Math.round(100 * goalN(p) / goalMax()));
      var row = el("li", { class: "fp-row" + (p.id === g.winner ? " won" : "") }, [
        el("span", { class: "fp-rank", text: String(i + 1) }),
        el("img", { src: rigArt(rig(p.rig)), alt: "" }),
        el("div", { class: "fp-main" }, [
          el("div", { class: "fp-name" }, [el("i", { style: "background:" + p.color }), el("b", { text: p.name }), el("span", { text: (expo() ? goalN(p) + " of " + listNeed() + " on the list · " : "") + p.score + " pts · " + p.badges.length + " trail" + (p.badges.length === 1 ? "" : "s") })]),
          el("div", { class: "fp-bar" }, [el("i", { style: "background:" + p.color + ";--w:" + pct + "%" })]),
          p.badges.length ? fpBadges(p) : el("div", { class: "fp-badges" }, [el("span", { class: "fp-none", text: "No trails claimed" })])
        ])
      ]);
      row.style.setProperty("--i", i);
      return row;
    }));
    var kids = [
      el("figure", { class: "finish-fig" }, [
        el("img", { src: rigArt(rig(w.rig)), alt: rigName(w.rig), class: "finish-hero deckle" }),
        el("figcaption", { class: "tc-titlebar", text: w.name + " · " + rig(w.rig).name + " " + rig(w.rig).trim })
      ]),
      podium
    ];
    // chunk 145: Rematch and New game straight under the standings (they were under the routes map, two screens down on a phone)
    var next = [];
    if (!ui.online) next.push(el("button", { class: "key key-amber", text: "Rematch, same rigs", onclick: rematch }));
    next.push(el("button", { class: "key", text: "New game", onclick: function () { closeSheet(); clearSave(); if (ui.online) location.href = location.pathname; else openSetup(); } }));
    next.push(el("button", { class: "key finish-home", text: "Return to menu", onclick: goHome }));
    kids.push(el("div", { class: "finish-keys" }, next));
    kids.push(el("h3", { class: "finish-h", text: "Expedition replay" }));
    var rp = replayEl(), stopReplay = typeof rp[rp.length - 1] === "function" ? rp.pop() : null;
    rp.forEach(function (n) { kids.push(n); });
    kids.push(el("p", { class: "finish-meta", text: "Finished in round " + g.round + "." }));
    kids.push(el("button", { class: "key", text: "Share the result", onclick: shareSummary }));
    openSheet(w.name + " wins!", expo() ? (E.progress(g, w).done ? "First to finish a " + listNeed() + "-trail list" : "The fullest trail list") : "First to " + g.targetScore + " points", kids);
    var finish = $("#sheet"), heading = finish.querySelector(".sheet-head h2");
    finish.classList.add("finish");
    var branch = el("span", { class: "winner-branch", html: window.MSGBadges.ornament("laurel") });
    heading.replaceChildren(branch, el("span", { text: heading.textContent }), branch.cloneNode(true));
    finish.scrollTop = 0;
    $("#sheet").lastElementChild.classList.add("finish-body"); // chunk 147: laid out side by side on landscape phones
    onSheetClose = function () { $("#sheet").classList.remove("finish"); if (stopReplay) stopReplay(); };
  }

  function refresh() {
    if (!g) return;
    if (ui.online) {
      var waiting = g.phase !== "over" && !myTurn();
      document.body.classList.toggle("cpu-turn", waiting);
      var bar = $("#cpu-bar");
      if (waiting) {
        var cur = g.phase === "setup" ? g.players[g.setupOrder[g.setupIndex]] : E.current(g);
        bar = bar || el("div", { id: "cpu-bar", class: "cpu-bar", role: "status" });
        var label = cur.name + (cur.cpu ? " is driving…" : "'s turn · room " + ui.online.code);
        if (bar.dataset.label !== g.phase + label) {
          bar.textContent = ""; bar.dataset.label = g.phase + label;
          var line = el("div", { class: "cpu-line" }, [el("i", { style: "background:" + cur.color }), el("span", { text: label })]);
          bar.append(line); bar.classList.remove("with-react");
          if (g.phase === "play" && ui.online.you >= 0) {
            // one small key opens the five emotes, so the bar stays a single line over the map
            var row = reactRow(function () { setOpen(false); }), opener;
            var setOpen = function (on) { row.hidden = !on; bar.classList.toggle("with-react", on); opener.setAttribute("aria-expanded", String(on)); opener.textContent = on ? "✕" : "😀"; };
            opener = el("button", { class: "react-open", "aria-label": "Send a reaction", "aria-expanded": "false", text: "😀", onclick: function () { setOpen(row.hidden); } });
            line.append(opener); bar.append(row); setOpen(false);
          }
        }
        if (!bar.parentNode) document.body.append(bar);
      } else if (bar) bar.remove();
    }
    $("#screen-game").classList.toggle("rolling", !!g.attempt);
    renderScores(); renderMap(); renderSide(); placeCpuBar(); placeGoBar();
    // phones: keep the camera on whoever is driving
    var cam = g.phase === "play" ? g.round + ":" + g.turn + ":" + E.current(g).at : g.phase === "setup" ? "setup" : "";
    var wasPhone = ui.camPhone; ui.camPhone = document.body.classList.contains("phone") ? "phone" : document.body.classList.contains("deskfill") ? "fill" : "";
    if (ui.pending && (g.phase !== "play" || cam.split(":").slice(0, 2).join(":") !== (ui.cam || "").split(":").slice(0, 2).join(":"))) clearPending();
    guideCheck();
    // every device: on your turn the camera frames your region (owner, 2026-12-06); Fit or pinch out for the country
    var held = ui.camHold && Date.now() < ui.camHold && g.phase === "play" && wasPhone === ui.camPhone;
    if (held && cam !== ui.cam && !ui.camHoldT) ui.camHoldT = setTimeout(function () { ui.camHoldT = null; ui.camHold = 0; if (g && !$("#screen-game").hidden) refresh(); }, ui.camHold - Date.now() + 20);
    if (ui.follow && !held && (cam !== ui.cam || wasPhone !== ui.camPhone)) { ui.cam = cam; if (g.phase === "play" || g.phase === "setup") ui.follow(); else if (ui.resetZoom) ui.resetZoom(); }
  }

  // ---------- sheets ----------
  var onSheetClose = null, sheetOpener = null; // focus goes back to what opened the sheet when it closes
  function openSheet(title, sub, kids, onClose, kind) {
    var sh = $("#sheet"), was = document.activeElement; if (sh.hidden) sheetOpener = was && was !== document.body && !sh.contains(was) ? was : null; sh.textContent = ""; sh.classList.remove("finish", "lists-sheet", "save-sheet", "menu-sheet", "obs-sheet", "gear-sheet", "read-sheet", "garage-sheet", "howto-sheet", "settings-sheet", "guide-sheet");
    if (kind) sh.classList.add("read-sheet", kind);
    // Shared heading and close control.
    sh.append(el("div", { class: "sheet-head" }, [el("h2", { text: title }), el("button", { class: "key key-small close", text: "Close", onclick: closeSheet })]));
    if (sub) sh.append(el("p", { class: "sub", text: sub }));
    var body = el("div", { style: "display:grid;gap:10px" }); kids.forEach(function (k) { if (k != null) body.append(k); }); sh.append(body);
    sh.setAttribute("aria-label", title);
    sh.hidden = false; $("#scrim").hidden = false;
    onSheetClose = onClose || null;
    var f = sh.querySelector(".key-amber, .key-rust") || sh.querySelector(".close"); if (f) f.focus({ preventScroll: true }); // the sheet opens at its top (the finish sheet used to open scrolled to Rematch)
  }
  function closeSheet() {
    $("#sheet").hidden = true; $("#scrim").hidden = true;
    var f = onSheetClose; onSheetClose = null; if (f) f();
    var o = sheetOpener, a = document.activeElement; sheetOpener = null;
    if (o && o.isConnected && o.offsetParent !== null && (!a || a === document.body || $("#sheet").contains(a))) o.focus({ preventScroll: true });
  }

  // Pinch-zoom and drag-pan on the map (viewBox based), wheel zoom on desktop, double-tap zoom.
  function initZoom() {
    var svg = $("#map"), wrap = $("#map-wrap"), fit = $("#map-zoom");
    var view = null, pts = {}, start = null, moved = false, lastTap = 0;
    // On phones the map fills a tall box, so the view keeps the box's shape (not the map's).
    // the box's shape only changes with the window or the layout mode, so measure it once per change
    // (reading it after every redraw forced a full layout on each tap)
    var ratioCache = null;
    window.addEventListener("resize", function () { ratioCache = null; });
    function ratio() {
      var b = document.body.classList, mode = b.contains("phone") ? (b.contains("phone-setup") ? "ps" : "p") : b.contains("deskfill") ? (document.getElementById("screen-game").classList.contains("rolling") ? "fr" : "f") : "";
      if (ratioCache && ratioCache.mode === mode && ratioCache.w) return ratioCache.r;
      var w = wrap.clientWidth; ratioCache = { mode: mode, w: w, r: mode && w ? wrap.clientHeight / w : M.h / M.w };
      return ratioCache.r;
    }
    function full() { var r = ratio(), h = M.w * r; return r === M.h / M.w ? { x: 0, y: 0, w: M.w, h: M.h } : { x: 0, y: (M.h - h) / 2, w: M.w, h: h }; }
    var pan=0;
    // Leave the logical camera at the destination. A new drive, pinch, Fit
    // or resize takes control immediately without a stale frame moving it back.
    ui.panDrive=function(start) {
      var goal=svg.getAttribute("viewBox");
      if (start===goal || !goal) return;
      cancelAnimationFrame(pan);
      var a=start.split(" ").map(Number), b=goal.split(" ").map(Number), begin=performance.now();
      function frame(time) {
        var t=Math.max(0,Math.min(1,(time-begin)/410));
        if (t===1 || calmMap() || !svg.isConnected) {
          pan=0; svg.setAttribute("viewBox",goal); return;
        }
        var f=t*t*(3-2*t);
        svg.setAttribute("viewBox",a.map(function(x,i){return x+(b[i]-x)*f;}).join(" "));
        pan=requestAnimationFrame(frame);
      }
      frame(begin);
    };
    function apply() {
      if (pan) { cancelAnimationFrame(pan); pan=0; }
      var v = view ? clamp(view) : full();
      svg.setAttribute("viewBox", v.x + " " + v.y + " " + v.w + " " + v.h);
      var density = ratioCache.w / v.w;
      svg.classList.toggle("local-atlas", density >= 1.18);
      svg.classList.toggle("county-atlas", density >= .75);
      svg.classList.toggle("wide-margin", v.h > M.h+130);
      var z = !!view && view.w < M.w - 1;
      wrap.classList.toggle("zoomed", z); fit.hidden = !z;
      wrap.classList.toggle("atlas-overview", !z && v.h/v.w >= 1.72);
      // tokens keep a steady size on screen: zoomed in, they shrink on the map so they don't hide the state
      var ts = Math.max(0.6, Math.min(1, (v.w / M.w) * 1.7));
      if (Math.abs(ts - (ui.tokScale || 1)) > 0.01) {
        ui.tokScale = ts;
        $$(".tile[data-x]", svg).forEach(function (t) { t.setAttribute("transform", tileTransform(t.dataset.x, t.dataset.y, ts)); });
        $$(".token", svg).forEach(function (t) {
          if (t.dataset.sx == null) return;
          var bd = t.querySelector(".tok-body"); if (bd) bd.setAttribute("transform", "scale(" + ts + ")");
          var xy = tokXY({ x: +t.dataset.sx, y: +t.dataset.sy }, ts, +t.dataset.i || 0, +t.dataset.n || 1, t.dataset.at);
          t.style.transform = "translate(" + xy[0] + "px," + xy[1] + "px)";
        });
        liftMarks();
      }
    }
    function clamp(v) {
      var w = Math.max(M.w / 5, Math.min(M.w, v.w)), h = w * ratio();
      var y = h >= M.h ? (M.h - h) / 2 : Math.max(0, Math.min(M.h - h, v.y));
      return { w: w, h: h, x: Math.max(0, Math.min(M.w - w, v.x)), y: y };
    }
    // Keep one bounds measurement for the duration of a drag or pinch.
    var gestureBounds = null;
    function toMap(cx, cy) { var r = gestureBounds || svg.getBoundingClientRect(), v = view || full(); return [v.x + (cx - r.left) / r.width * v.w, v.y + (cy - r.top) / r.height * v.h]; }
    function zoomAt(cx, cy, factor) {
      var v = view || full(), p = toMap(cx, cy), w = v.w / factor;
      view = clamp({ w: w, x: p[0] - (p[0] - v.x) * (w / v.w), y: p[1] - (p[1] - v.y) * (w / v.w) });
      if (view.w >= M.w - 1) view = null;
      apply();
    }
    svg.addEventListener("pointerdown", function (e) {
      if (pan) apply();
      gestureBounds = svg.getBoundingClientRect();
      pts[e.pointerId] = [e.clientX, e.clientY]; moved = false;
      var ids = Object.keys(pts);
      if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]]; start = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), view: view || full(), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
      else start = { x: e.clientX, y: e.clientY, view: view || full() };
    });
    svg.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(pts), r = gestureBounds;
      if (ids.length === 2 && start && start.d) {
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        view = start.view; zoomAt(start.mid[0], start.mid[1], d / start.d); moved = true;
      } else if (ids.length === 1 && view && start && start.x != null) {
        var dx = (e.clientX - start.x) / r.width * start.view.w, dy = (e.clientY - start.y) / r.height * start.view.h;
        if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 6) moved = true;
        if (moved) { view = clamp({ x: start.view.x - dx, y: start.view.y - dy, w: start.view.w }); apply(); }
      }
    });
    function up(e) {
      delete pts[e.pointerId];
      if (!Object.keys(pts).length) {
        var now = Date.now();
        if (e.type === "pointerup" && !moved && e.pointerType === "touch" && now - lastTap < 300) { zoomAt(e.clientX, e.clientY, view ? 1 / 1.0001 : 2.2); if (view && view.w < M.w / 2.1) { /* stay */ } moved = true; }
        lastTap = e.type === "pointerup" && !moved ? now : 0;
        gestureBounds = start = null;
      } else { var id = Object.keys(pts)[0]; start = { x: pts[id][0], y: pts[id][1], view: view || full() }; }
    }
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("click", function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    svg.addEventListener("wheel", function (e) { if (!e.ctrlKey && !view) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    $("#atlas-guide").addEventListener("click", function () {
      if (ui.pending) { clearPending(); renderMap(); }
      trailBook();
    });
    $("#atlas-return").addEventListener("click", function () {
      ui.follow();
      if (!fit.hidden) fit.focus({preventScroll:true});
    });
    fit.addEventListener("click", function () { view = null; apply(); });
    fit.textContent = "⤡ Fit";
    ui.resetZoom = function () { view = null; apply(); };
    // Phones: frame the current driver's part of the country (about 40% of its width).
    ui.follow = function () {
      if (!g || CLASSIC) { apply(); return; }
      if (g.phase === "setup") {
        // starting picks: frame the states east of the Mississippi, where everyone must start
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        E.startStates(g).forEach(function (k) { var q = M.states[k]; if (!q) return; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
        var r0 = ratio(), w0 = Math.max(x1 - x0 + 120, (y1 - y0 + 120) / r0), h0 = w0 * r0;
        view = clamp({ w: w0, x: (x0 + x1) / 2 - w0 / 2, y: (y0 + y1) / 2 - h0 / 2 });
        if (view.w >= M.w - 1) view = null;
        apply(); return;
      }
      var p = g.phase === "play" ? E.current(g) : null, st = p && p.at && M.states[p.at];
      if (!st) { view = null; apply(); return; }
      var r = ratio(), w = Math.min(M.w * 0.42, M.h * 0.72 / r), h = w * r; // ~a state or two around you
      view = clamp({ w: w, x: st.x - w / 2, y: st.y - h * 0.5 });
      apply();
    };
    // a log line was tapped: bring that state into view at the current zoom
    ui.showState = function (k) {
      var q = M.states[k]; if (!q || !view) { apply(); return; }
      var r = ratio(), h = view.w * r, pad = 40;
      if (q.x - pad >= view.x && q.x + pad <= view.x + view.w && q.y - pad >= view.y && q.y + pad <= view.y + h) return;
      view = clamp({ w: view.w, x: q.x - view.w / 2, y: q.y - h / 2 });
      apply();
    };
    // a planned drive: if the route runs off screen, pull back just enough to show all of it
    ui.frameRoute = function (path,bar) {
      if (!path || path.length < 2) return;
      var v = view || full(), pad = 50, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      path.forEach(function (k) { var q = M.states[k]; if (!q) return; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      // Reserve the visible overlay height even when a long itinerary wraps.
      var bounds=wrap.getBoundingClientRect();
      var inset=bar && bounds.height ? Math.min(.5,Math.max(0,(bounds.bottom-bar.getBoundingClientRect().top)/bounds.height)) : 0;
      var usable=1-inset;
      if (x0-pad>=v.x && x1+pad<=v.x+v.w && y0-pad>=v.y && y1+pad<=v.y+v.h*usable) return;
      var r=ratio(), w=Math.max(v.w,x1-x0+pad*2,(y1-y0+pad*2)/(r*usable)), h=w*r;
      view=clamp({w:w,x:(x0+x1-w)/2,y:(y0+y1-h*usable)/2});
      if (view.w >= M.w - 1) view = null;
      apply();
    };
    ui.zoomApply = apply;
    apply();
  }
  // First-run tips, one at a time, once per device.
  var TIPS = [
    ["The map", "Glowing states are where you can drive. Each move costs one action. Pins count a state's open trails; brown ? tiles hide obstacles that trap you until you beat them."],
    ["Your rig", "Drag the shifter through 2H → 4H → 4L. 4WD unlocks the locker switches (+d20 each) but leaves fewer actions. Drag the tire needle to air down, and turn the terrain strip to match the ground."],
    ["Running a trail", "Tap a trail and Run it (1 action). Beat each stage's number in order. Short? Change the rig mid-roll, reroll in 4H/4L, play gear, or bump it for a d8."]
  ];

  // ---------- guided first game (about 3 minutes, fixed deal) ----------
  // You start in Tennessee on Panther Rock Trail (rock 22, mud 22) against a relaxed computer, and a
  // coach card walks through: set up the rig, run the trail, roll, gear, drive, end the turn.
  var GUIDE = [
    { k: "Your first trail", t: "You're in Tennessee in the Jeep. Panther Rock Trail is right here: a rock stage, then a mud stage, 22 to beat on each. Clear both to claim its 4 points.", next: true },
    { k: "Shift into 4H", t: "Open your rig (the Rig tab on a phone) and drag the shifter from 2H down to 4H. Four-wheel drive gives you rerolls and unlocks the lockers, but you get fewer actions this turn.", done: function (p) { return p.tc !== "2H"; } },
    { k: "Lock it and air down", t: "Flip the front and rear lockers (+d20 each) and drag the tire needle toward LOW for extra d4s. Every switch costs an action, so stop when you feel ready.", next: true },
    { k: "Run the trail", t: "Open Here and tap Run it on Panther Rock Trail. It costs one action.", done: function () { return !!g.attempt; } },
    { k: "Beat the number", t: "Your total is on the meter; the target is 22. Short? Reroll dice you don't like, set terrain to Rock, or Bump for a d8. Happy with the roll? Tap Send it to take it and move on to the mud stage.", done: function () { return !g.attempt; } },
    { k: "Gear cards", t: "You start with two gear cards and draw one for being first into an obstacle state or beating a red (30+) obstacle. Open Gear to see what you hold: cards like Winch or Traction Boards can save a run. They're free to play.", next: true },
    { k: "Drive", t: "Lockers have to come off before you drive: flip both switches off on the dashboard (or shift to 2H, which switches them off for an action each plus the shift). Then tap a neighbouring state that glows to drive there (one action each). Far states work too: tap one to see the route.", done: function (p) { return p.at !== "TN"; } },
    { k: "End your turn", t: "Tap End turn (tap again if it asks: you still have actions). The computer drives next, then it's you again. First to the target score wins.", done: function () { return g.turn !== 0 || g.round > 1; } },
    { k: "You've got it", t: "That's the whole loop: set up, run, roll, drive. Keep playing this game, or head home and start your own.", end: true }
  ];
  function startGuided() {
    closeSheet();
    g = E.create({ seed: 20261206, targetScore: 20, players: [{ name: "You", rig: "jeep-wrangler-jl" }, { name: "Computer", rig: "ford-bronco", cpu: true, level: "weekend" }] });
    E.apply(g, { type: "chooseStart", state: "GA" }); // the computer picks first (it moves second)
    E.apply(g, { type: "chooseStart", state: "TN" });
    try { localStorage.setItem("msg-tips", "9"); localStorage.setItem("msg-guided", "1"); } catch (e) { /* ignore */ }
    ui.guide = { step: 0 };
    save();
    enterGame();
    guideRender();
  }
  // Fix list: the tour's step is kept per game, so a reload (or Continue from Home) picks it up again
  var GUIDE_KEY = "msg-guide";
  function guideKeep() {
    try {
      if (ui.guide && g && g.saveId) localStorage.setItem(GUIDE_KEY, JSON.stringify({ id: g.saveId, step: ui.guide.step }));
      else if (!ui.guide) localStorage.removeItem(GUIDE_KEY);
    } catch (e) { /* no storage: the tour just doesn't come back */ }
  }
  function guideResume() {
    try {
      var s = JSON.parse(localStorage.getItem(GUIDE_KEY) || "null");
      if (s && g && s.id === g.saveId && g.phase === "play" && GUIDE[s.step]) { ui.guide = { step: s.step }; guideCheck(); }
    } catch (e) { /* ignore */ }
  }
  function guideRender() {
    var old = $("#guide"); if (old) old.remove();
    if (ui.guide && !GUIDE[ui.guide.step]) ui.guide = null;
    if (ui.guide || g) guideKeep();
    if (!ui.guide || !g || $("#screen-game").hidden) return;
    // a run started ahead of the tour (before "Run the trail"): the tour catches up to the roll
    if (g.attempt && ui.guide.step < 4) { ui.guide.step = 4; guideKeep(); }
    var st = GUIDE[ui.guide.step];
    // phones mid-run: the drawer fills the screen, so the coach rides inside the tray instead of over it
    var tray = document.body.classList.contains("phone") && g.attempt && document.querySelector("#side .tray .run");
    // Playtest 2026-12-21: in the tray the card's own key row pushed Reroll and Send it under the bottom
    // bar at 393x852. A step with no Next key puts End the tour beside the step label instead.
    var slim = tray && !st.next && !st.end;
    var endTour = function () { ui.guide = null; guideRender(); };
    var box = el("div", { id: "guide", class: "coach guide", role: "status", "aria-live": "polite" }, [
      slim ? el("div", { class: "guide-top" }, [
        el("p", { class: "coach-k", text: "Guided game · " + (ui.guide.step + 1) + " of " + GUIDE.length }),
        el("button", { class: "guide-end-link", text: "End the tour", onclick: endTour })
      ]) : el("p", { class: "coach-k", text: "Guided game · " + (ui.guide.step + 1) + " of " + GUIDE.length }),
      el("h3", { text: st.k }), el("p", { text: st.t }),
      slim ? null : el("div", { class: "row" }, [
        st.end ? el("button", { class: "key key-small", text: "Home", onclick: function () { ui.guide = null; guideRender(); clearSave(); g = null; homeKeys(); show("home"); } })
               : el("button", { class: "key key-small", text: "End the tour", onclick: function () { ui.guide = null; guideRender(); } }),
        st.next || st.end ? el("button", { class: "key key-small key-amber", text: st.end ? "Keep playing" : "Next", onclick: function () { if (st.end) ui.guide = null; else ui.guide.step++; guideRender(); } }) : null
      ])
    ]);
    if (tray) { box.classList.add("inline"); tray.after(box); } else document.body.append(box);
    // fix list 2026-12-17: phone toasts drop below the coach card instead of covering its heading
    if (!tray) document.body.style.setProperty("--guide-bottom", Math.round(box.getBoundingClientRect().bottom) + "px");
  }
  function guideCheck() {
    if (!ui.guide || !g) return;
    var st = GUIDE[ui.guide.step], p = g.players[0];
    if (st && st.done && st.done(p)) ui.guide.step++;
    guideRender(); // the side column was rebuilt: put the card back where it belongs
  }
  function coach() {
    var n = 0; try { n = Number(localStorage.getItem("msg-tips") || 0); } catch (e) { /* ignore */ }
    if (n >= TIPS.length || !g || g.phase !== "play" || E.current(g).cpu) return;
    var t = TIPS[n];
    var box = el("div", { class: "coach", role: "dialog", "aria-label": "Tip" }, [
      el("p", { class: "coach-k", text: "Tip " + (n + 1) + " of " + TIPS.length }),
      el("h3", { text: t[0] }), el("p", { text: t[1] }),
      el("div", { class: "row" }, [
        el("button", { class: "key key-small", text: "Skip tips", onclick: function () { try { localStorage.setItem("msg-tips", "9"); } catch (e) { /* ignore */ } box.remove(); } }),
        el("button", { class: "key key-small key-amber", text: n + 1 < TIPS.length ? "Next" : "Got it", onclick: function () { try { localStorage.setItem("msg-tips", String(n + 1)); } catch (e) { /* ignore */ } box.remove(); coach(); } })
      ])
    ]);
    document.body.append(box);
  }

  function initGame() {
    applyPrefs();
    initZoom();
    $("#scrim").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (!$("#sheet").hidden) closeSheet();
      else if (ui.pending) { clearPending(); renderMap(); if (ui.follow) ui.follow(); }
    });
    $("#btn-menu").addEventListener("click", function () {
      openSheet("Menu", $("#offline-badge").hidden || ui.online ? "" : $("#offline-badge").textContent, [
        el("button", { class: "key", text: "How to play", onclick: function () { closeSheet(); howTo(); } }),
        el("button", { class: "key", text: "Trail guide (badges)", onclick: function () { closeSheet(); trailGuide(); } }),
        el("button", { class: "key", text: "Settings", onclick: function () { closeSheet(); settingsSheet(); } }),
        el("button", { class: "key", text: "Home", onclick: goHome }),
        ui.online ? null : el("button", { class: "key key-two", "aria-label": "Game code (play on another device)", onclick: exportSheet }, [el("span", { text: "Game code" }), el("small", { text: "Play this game on another device" })]),
        ui.online ? null : el("button", { class: "key key-rust menu-abandon", text: "Abandon this game", onclick: abandonSheet })
      ]);
      $("#sheet").classList.add("menu-sheet");
    });
  }
  // the Menu's Home key, also on the finish screen as "Return to menu" (a finished game stays saved: Home's Continue reopens it)
  function goHome() { closeSheet(); if (ui.online) { window.MSGOnline.call("leave", {}); ui.online = null; g = null; document.body.classList.remove("cpu-turn"); var cb = $("#cpu-bar"); if (cb) cb.remove(); } homeKeys(); show("home"); rejoinCard(); }
  // Chunk 164: Abandon deleted the saved game in one tap, right under Game code. It now asks first,
  // with Keep playing as the lit key.
  function abandonSheet() {
    var who = g.players.map(function (p) { return p.name; }).join(", "), lead = g.players.slice().sort(function (a, b) { return goalN(b) - goalN(a) || b.score - a.score; })[0];
    var round = g.phase === "play" && g.round ? "round " + g.round : "starting picks";
    openSheet("Abandon this game?", who + " · " + round + (lead && goalN(lead) ? " · " + lead.name + " leads with " + (expo() ? goalWords(lead) : lead.score) : ""), [
      el("p", { text: "The saved game is deleted. This can't be undone." }),
      el("div", { class: "confirm-keys" }, [
        el("button", { class: "key key-amber", text: "Keep playing", onclick: closeSheet }),
        el("button", { class: "key key-rust", text: "Abandon", onclick: function () { closeSheet(); clearSave(); g = null; homeKeys(); show("home"); } })
      ])
    ]);
  }

  window.MSGUI = { savePrompt: savePrompt };
  // Offline play: cache the page and its art (online play still needs a connection).
  if (window.MSG_STANDALONE) { /* standalone copy: no service worker */ } else if ("serviceWorker" in navigator && location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    if ("serviceWorker" in navigator && !/[?&]nosw=1/.test(location.search)) navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () { /* fine without */ });
  }
  var rz; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { if (g && !$("#screen-game").hidden) refresh(); }, 200); });
  initHome(); initSetup(); initGame();
  resumeAfterReload();
  // Test hook (?hook=1), like Naval Warfare's harness.
  if (/[?&]hook=1/.test(location.search)) window.__msg = { get g() { return g; }, act: act, E: E, D: D, refresh: refresh, winScreen: winScreen, callout: callout, ceremony: ceremony };
})();
