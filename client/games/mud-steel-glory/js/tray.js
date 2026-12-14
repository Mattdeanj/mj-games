/* Mud, Steel & Glory: the dice tray and run header shown during an attempt.
   MSGTray.render(game, player, act) -> element.  Dice are drawn as their real shapes,
   tinted by where they come from; fresh rolls tumble (skipped with reduced motion). */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var reduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.addEventListener && root.addEventListener("msg-motion", function () { reduced = !!root.MSG_REDUCED; });
  var seen = {};          // "attemptKey:id:value" already animated
  var held = {};          // die id -> true
  var heldKey = "";
  var lastRun = null;     // { key, stage } of the run shown last, to animate stage clears
  // Odds shown in the UI are Monte Carlo runs; the same setup gives the same answer, so remember it
  // (a run screen used to spend ~40 ms of a slow phone's frame re-sampling 1,200 rolls on every redraw).
  // Chunk 134: sampled with a fixed seed (as the advisor does, chunk 122), not the game's dice, so
  // the number only changes when the setup does (it read 5-8% for the same rig and stage before).
  var oddsMemo = {}, oddsN = 0, ODDS_SEED = 0x2f6b9c1d;
  function oddsFor(g, pid, target, terrain, n) {
    var E = root.MSGEngine, key = oddsKey(g, pid, target, terrain, n);
    if (oddsMemo[key] == null) {
      if (++oddsN > 400) { oddsMemo = {}; oddsN = 0; }
      var fixed = Object.create(g); fixed.rng = ODDS_SEED;
      oddsMemo[key] = E.odds(fixed, pid, target, terrain, n);
    }
    return oddsMemo[key];
  }
  function oddsKey(g, pid, target, terrain, n) {
    var E = root.MSGEngine, p = g.players[pid], fx0 = g.t ? g.t.fx : {};
    return E.poolSpec(g, p, terrain).map(function (d) { return d.sides; }).join(".") + "|" + (p.sway ? 1 : 0) + (fx0["coilovers"] ? 1 : 0) + (fx0["zip-ties"] ? 1 : 0) + "|" + p.damage + "|" + target + "|" + n;
  }
  function oddsKnown(g, pid, target, terrain, n) { return oddsMemo[oddsKey(g, pid, target, terrain, n)] != null; }
  function fx(name, ms) { var d = root.MSGDash; if (!d) return; if (d.sfx && d.sfx[name]) d.sfx[name](); if (ms && d.buzz) d.buzz(ms); }

  var SHAPES = {
    4: "50,6 94,88 6,88",
    6: "12,12 88,12 88,88 12,88",
    8: "50,4 94,50 50,96 6,50",
    10: "50,4 92,40 76,92 24,92 8,40",
    12: "50,4 93,36 77,90 23,90 7,36",
    20: "50,3 92,27 92,73 50,97 8,73 8,27"
  };
  var SRC = {
    rig: ["Rig", "src-rig"], tire: ["Tires", "src-tire"], front: ["Front locker", "src-lock"], rear: ["Rear locker", "src-lock"],
    terrain: ["Terrain", "src-terr"], bump: ["Bump", "src-bump"]
  };
  function srcInfo(src) { if (SRC[src]) return SRC[src]; var id = src.slice(5); return [(root.MSGData.gear[id] || {}).name || "Gear", "src-gear"]; }

  var TIPS = {
    rig: "Every rig rolls a d10.", tire: "Tire pressure: High rolls 1d4, Medium 2d4, Low 3d4. Fail and you roll the same d4s as damage.",
    front: "Front locker: +1d20. Needs 4H or 4L, and you can't drive to another state with it on.", rear: "Rear locker: +1d20. Needs 4H or 4L, and you can't drive to another state with it on.",
    terrain: "Terrain response: Auto rolls a d6. A chosen mode rolls a d12 on matching terrain and nothing otherwise.",
    bump: "Bump: a free d8 (no action). Pass and the d8 becomes damage; fail and you take it plus the failure d4s."
  };
  function tipFor(d) { if (TIPS[d.src]) return TIPS[d.src]; var c = root.MSGData.gear[d.src.slice(5)]; return c ? c.name + ": " + c.text : ""; }
  function die(d, p, animate, watch) {
    var E = root.MSGEngine, info = srcInfo(d.src), val = E.dieValue(p, d);
    var b = document.createElement("button");
    b.dataset.tip = tipFor(d) + (d.src !== "bump" && !watch ? " Tap to pick it for a reroll." : "");
    b.className = "die " + info[1] + (held[d.id] ? " held" : "") + (d.src === "bump" ? " locked" : "");
    b.setAttribute("aria-pressed", String(!!held[d.id]));
    b.setAttribute("aria-label", info[0] + " d" + d.sides + ": " + val + (held[d.id] ? ", picked to reroll" : ""));
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    var poly = document.createElementNS(NS, "polygon"); poly.setAttribute("points", SHAPES[d.sides] || SHAPES[6]); poly.setAttribute("class", "die-body");
    var t = document.createElementNS(NS, "text"); t.setAttribute("x", "50"); t.setAttribute("y", d.sides === 4 ? "66" : "56"); t.setAttribute("class", "die-num"); t.textContent = val;
    // stage 4: a road-sign double rule just inside the edge
    var inner = document.createElementNS(NS, "polygon"); inner.setAttribute("points", SHAPES[d.sides] || SHAPES[6]); inner.setAttribute("class", "die-rule");
    inner.setAttribute("transform", d.sides === 4 ? "translate(50 62) scale(.8) translate(-50 -62)" : "translate(50 50) scale(.84) translate(-50 -50)");
    svg.append(poly, inner, t);
    var cap = document.createElement("span"); cap.className = "die-cap"; cap.textContent = "d" + d.sides;
    b.append(svg, cap);
    if (p.sway && d.value % 2 === 1) { var s = document.createElement("span"); s.className = "die-sway"; s.textContent = "+1"; b.append(s); }
    if (animate && !reduced) {
      b.classList.add("tumble");
      var n = 0, iv = setInterval(function () {
        t.textContent = 1 + Math.floor(Math.random() * d.sides);
        if (++n > 7) { clearInterval(iv); t.textContent = val; }
      }, 55);
    }
    return b;
  }

  // The trail as a row of stages: cleared ones light up, the current one is outlined,
  // and a failed one cracks. `opts.failed` draws the failure state (used by failFlash).
  function strip(tr, stage, opts) {
    opts = opts || {};
    var D = root.MSGData;
    var wrap = document.createElement("div"); wrap.className = "run";
    var head = document.createElement("div"); head.className = "run-head";
    head.innerHTML = "<span class='run-name'></span><span class='diff'></span>";
    head.firstChild.textContent = tr.name; head.lastChild.textContent = opts.failed ? "Stuck: back to stage 1" : tr.difficulty + " pts";
    var ol = document.createElement("ol"); ol.className = "run-strip";
    ol.setAttribute("aria-label", "Stage " + (stage + 1) + " of " + tr.stages.length);
    tr.stages.forEach(function (st, i) {
      var li = document.createElement("li");
      var cls = i < stage ? " done" : i === stage ? (opts.failed ? " failed" : " now") : "";
      if (opts.justDone === i) cls += " just-done";
      li.className = "run-stage t-" + st.terrain + cls;
      // chunk 113: icon and word in their own spans, so a chip too narrow for the word (five stages
      // on a phone) drops it and keeps icon + target; the word stays in the chip's label and tooltip.
      li.innerHTML = "<b></b><small><span class='rs-ic'></span> <span class='rs-word'></span></small>";
      li.firstChild.textContent = i < stage ? "✓" : st.target;
      li.querySelector(".rs-ic").textContent = D.TERRAIN[st.terrain].icon;
      li.querySelector(".rs-word").textContent = D.TERRAIN[st.terrain].name;
      li.title = "Stage " + (i + 1) + ": " + D.TERRAIN[st.terrain].name + ", target " + st.target + (i < stage ? " (cleared)" : i === stage ? (opts.failed ? " (stuck)" : " (now)") : "");
      if (i === stage && opts.failed) { var c = document.createElement("i"); c.className = "crack"; li.append(c); }
      ol.append(li);
    });
    // Chunk 166: words that don't fit whole ("50 ▲ RO…" on landscape phones) go from every chip,
    // leaving icon and target as narrower screens show them; the word stays in each chip's tooltip.
    requestAnimationFrame(function () {
      if (!ol.isConnected) return;
      var cut = [].some.call(ol.querySelectorAll(".rs-word"), function (w) { var s = w.parentNode; return w.offsetParent && s.scrollWidth > s.clientWidth + 1; });
      if (cut) ol.classList.add("no-words");
    });
    var dot = document.createElement("i"); dot.className = "run-rig";
    var pos = function (k) { return "calc(" + ((k + 0.5) / tr.stages.length * 100) + "% - 9px)"; };
    dot.style.left = pos(opts.from != null ? opts.from : stage);
    if (opts.from != null && opts.from !== stage) requestAnimationFrame(function () { requestAnimationFrame(function () { dot.style.left = pos(stage); }); });
    ol.append(dot);
    var sc = opts.rig ? scene(tr, stage, opts) : null;
    // stage 4: title, then the illustrated trail, then the stages as a chevron track under it
    if (sc) { wrap.append(head, sc, ol); wrap.classList.add("has-scene"); }
    else wrap.append(head, ol);
    return wrap;
  }

  // Stage 4 (the owner's mockup): an illustrated strip. A pen-and-wash landscape for the trail's
  // country (red-rock mesas, dunes, snowy peaks or wooded hills) behind each stage's ground, and the
  // driver's rig crawling from stage to stage (spinning its wheels when stuck). All drawn here as
  // SVG: no image files.
  var sceneN = 0;
  // the country around the trail sets the backdrop; the stages' own ground runs along the foot
  var REGION = { AZ: "mesa", NV: "mesa", UT: "mesa", TX: "mesa", CO: "peaks", MT: "peaks", OR: "peaks", CA: "peaks", FL: "lake", MI: "dunes" };
  function themeOf(tr) { return REGION[tr.state] || "hills"; }
  function rnd(seed) { var r = seed % 233280; return function () { r = (r * 9301 + 49297) % 233280; return r / 233280; }; }
  function mesaD(x, w, h, base, r) {
    var top = base - h, pts = [[x, base], [x + w * 0.1, base - h * 0.42], [x + w * 0.16, base - h * 0.5], [x + w * 0.19, top]];
    for (var i = 1; i < 6; i++) pts.push([x + w * (0.19 + i * 0.105), top + (r() - 0.5) * 2.2]);
    pts.push([x + w * 0.82, top], [x + w * 0.85, base - h * 0.5], [x + w * 0.9, base - h * 0.42], [x + w, base]);
    return "M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + " Z";
  }
  function backdrop(theme, id, r) {
    var s = '<defs><linearGradient id="sky' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8f1df"/><stop offset="1" stop-color="#efe2c2"/></linearGradient>' +
      '<pattern id="hv' + id + '" width="3.2" height="6" patternUnits="userSpaceOnUse"><path d="M1 0 V6" stroke="#7a4a2e" stroke-width=".55" stroke-opacity=".55"/></pattern>' +
      '<pattern id="hd' + id + '" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0 V4" stroke="#5b3f29" stroke-width=".5" stroke-opacity=".35"/></pattern></defs>' +
      '<rect width="480" height="120" fill="url(#sky' + id + ')"/><g transform="translate(0 -16)">';
    var i, x, w, h;
    if (theme === "mesa") {
      s += '<path d="M0 86 L40 80 L60 70 L96 70 L110 78 L190 76 L214 64 L262 64 L280 76 L380 74 L398 66 L440 66 L456 76 L480 78 V120 H0Z" fill="#ecd3b6" stroke="#c9a283" stroke-width=".8"/>';
      for (i = 0, x = -20; i < 4; i++) {
        w = 110 + r() * 70; h = 30 + r() * 26;
        var d = mesaD(x, w, h, 100, r);
        s += '<path d="' + d + '" fill="' + (i % 2 ? "#dc9266" : "#d4825a") + '" stroke="#7a4a2e" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<path d="' + d + '" fill="url(#hv' + id + ')"/>' +
          '<path d="M' + (x + w * 0.12).toFixed(1) + ' ' + (100 - h * 0.45).toFixed(1) + ' L' + (x + w * 0.88).toFixed(1) + ' ' + (100 - h * 0.45).toFixed(1) + '" stroke="#7a4a2e" stroke-width=".7" stroke-opacity=".6"/>';
        x += w * (0.8 + r() * 0.3);
      }
    } else if (theme === "dunes") {
      s += '<path d="M0 82 Q60 64 120 80 T240 76 T360 80 T480 72 V120 H0Z" fill="#efd7a4" stroke="#c9a46a" stroke-width=".8"/>' +
        '<path d="M0 98 Q50 74 110 92 T230 88 T350 94 T480 86 V120 H0Z" fill="#e2b96f" stroke="#8a6430" stroke-width="1.1"/>' +
        '<path d="M0 98 Q50 74 110 92 T230 88 T350 94 T480 86 V120 H0Z" fill="url(#hd' + id + ')"/>';
      for (i = 0; i < 9; i++) { x = r() * 460; s += '<path d="M' + x.toFixed(1) + ' ' + (100 + r() * 8).toFixed(1) + ' q10 -4 20 0" fill="none" stroke="#8a6430" stroke-width=".7" stroke-opacity=".7"/>'; }
    } else if (theme === "peaks") {
      s += '<path d="M0 84 L50 58 L80 70 L130 40 L170 66 L220 48 L270 72 L320 44 L370 64 L420 50 L480 70 V120 H0Z" fill="#c9d3da" stroke="#8796a3" stroke-width=".8"/>';
      for (i = 0, x = -30; i < 5; i++) {
        w = 90 + r() * 60; h = 44 + r() * 26; var px = x + w * (0.4 + r() * 0.2), py = 100 - h;
        s += '<path d="M' + x.toFixed(1) + ' 100 L' + px.toFixed(1) + ' ' + py.toFixed(1) + ' L' + (x + w).toFixed(1) + ' 100Z" fill="#8f9ba6" stroke="#3f4a55" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<path d="M' + x.toFixed(1) + ' 100 L' + px.toFixed(1) + ' ' + py.toFixed(1) + ' L' + (x + w).toFixed(1) + ' 100Z" fill="url(#hd' + id + ')"/>' +
          '<path d="M' + (px - w * 0.14).toFixed(1) + ' ' + (py + h * 0.3).toFixed(1) + ' L' + px.toFixed(1) + ' ' + py.toFixed(1) + ' L' + (px + w * 0.15).toFixed(1) + ' ' + (py + h * 0.32).toFixed(1) + ' L' + (px + 4).toFixed(1) + ' ' + (py + h * 0.22).toFixed(1) + ' L' + (px - 5).toFixed(1) + ' ' + (py + h * 0.34).toFixed(1) + 'Z" fill="#fbfdff" stroke="#3f4a55" stroke-width=".8" stroke-linejoin="round"/>';
        x += w * (0.62 + r() * 0.2);
      }
    } else {
      s += '<path d="M0 60 Q60 40 120 52 Q190 22 250 44 Q320 30 380 46 Q430 36 480 48 V120 H0Z" fill="#c8d6b8" stroke="#8fa58a" stroke-width=".7"/>' +
        '<path d="M0 78 Q70 54 150 72 T300 64 T480 70 V120 H0Z" fill="#b9c79a" stroke="#7f9467" stroke-width=".8"/>' +
        '<path d="M0 96 Q80 66 170 88 T340 80 T480 88 V120 H0Z" fill="#8fa86a" stroke="#4d6338" stroke-width="1.1"/>' +
        '<path d="M0 96 Q80 66 170 88 T340 80 T480 88 V120 H0Z" fill="url(#hd' + id + ')"/>';
      for (i = 0; i < 38; i++) {
        x = r() * 480; var by = 84 + r() * 14, th = 10 + r() * 9;
        s += '<path d="M' + x.toFixed(1) + ' ' + (by - th).toFixed(1) + ' L' + (x + th * 0.32).toFixed(1) + ' ' + by.toFixed(1) + ' L' + (x - th * 0.32).toFixed(1) + ' ' + by.toFixed(1) + 'Z" fill="#3f5c3a" stroke="#22351f" stroke-width=".7"/>';
      }
      for (i = 0; i < 12; i++) {
        x = r() * 480; var ty = 90 + r() * 8, tr2 = 7 + r() * 5;
        s += '<path d="M' + x.toFixed(1) + ' ' + ty.toFixed(1) + ' V' + (ty - tr2).toFixed(1) + '" stroke="#5b3f29" stroke-width="1.2"/><circle cx="' + x.toFixed(1) + '" cy="' + (ty - tr2 - 4).toFixed(1) + '" r="' + (tr2 * 0.7).toFixed(1) + '" fill="#79a04f" stroke="#2f4b33" stroke-width=".7"/>';
      }
      if (theme === "lake") s += '<path d="M120 104 Q200 96 300 102 T470 100 L480 108 Q300 112 110 108Z" fill="#7fb0c6" stroke="#3f6f88" stroke-width=".8"/>';
    }
    return s + "</g>";
  }
  var GROUND = {
    R: { fill: "#c4bba9", edge: "#5d564f" }, M: { fill: "#7a5638", edge: "#3b2a1c" }, S: { fill: "#e3c07a", edge: "#8a6430" },
    W: { fill: "#6f9fb3", edge: "#33586b" }, N: { fill: "#f2f5f7", edge: "#8796a3" }, P: { fill: "#c7b48a", edge: "#6d5f43" }
  };
  function scene(tr, stage, opts) {
    var n = tr.stages.length, W = n * 120, id = "s" + (++sceneN), r = rnd(tr.stages.reduce(function (a, s) { return a + s.target; }, 7) * 31 + n);
    var box = document.createElement("div"); box.className = "run-scene" + (opts.failed ? " stuck" : ""); box.setAttribute("aria-hidden", "true");
    var back = '<svg viewBox="0 0 480 120" preserveAspectRatio="xMidYMax slice" class="rs-back">' + backdrop(themeOf(tr), id, r) + '</svg>';
    // each stage's ground along the foot, drawn as that terrain: a creek, rock slabs, rutted mud, drifts, sand
    var gr = '<svg viewBox="0 0 ' + W + ' 50" preserveAspectRatio="none" class="rs-ground">';
    tr.stages.forEach(function (st, i) {
      var t = st.terrain, g = GROUND[t] || GROUND.P, x0 = i * 120, d = "M" + (x0 - 2) + " 50 L" + (x0 - 2) + " 14", k, j, x, y;
      for (k = 1; k <= 8; k++) d += " L" + (x0 - 2 + 124 * k / 8).toFixed(1) + " " + (t === "N" ? 8 + r() * 7 : t === "R" ? 10 + r() * 6 : 12 + r() * 4).toFixed(1);
      gr += '<path d="' + d + ' L' + (x0 + 122) + ' 50Z" fill="' + g.fill + '" stroke="' + g.edge + '" stroke-width="1.2" stroke-linejoin="round"/>';
      if (t === "W") {
        for (j = 0; j < 4; j++) { y = 22 + j * 7; gr += '<path d="M' + (x0 + 6 + r() * 10).toFixed(1) + ' ' + y + ' q12 -3 24 0 t24 0 t24 0" fill="none" stroke="#e9f4f8" stroke-width="1.1" stroke-opacity=".85"/>'; }
        gr += '<ellipse cx="' + (x0 + 10) + '" cy="16" rx="8" ry="5" fill="#a9a196" stroke="#4f4335" stroke-width=".8"/><ellipse cx="' + (x0 + 110) + '" cy="44" rx="9" ry="5" fill="#a9a196" stroke="#4f4335" stroke-width=".8"/>';
      } else if (t === "R") {
        for (j = 0; j < 6; j++) {
          x = x0 + 4 + j * 19 + r() * 4; y = 16 + (j % 2) * 12 + r() * 4; var w = 18 + r() * 8, h = 9 + r() * 5;
          gr += '<path d="M' + x.toFixed(1) + ' ' + (y + h).toFixed(1) + ' L' + (x + 2).toFixed(1) + ' ' + y.toFixed(1) + ' L' + (x + w - 3).toFixed(1) + ' ' + (y - 2).toFixed(1) + ' L' + (x + w).toFixed(1) + ' ' + (y + h).toFixed(1) + 'Z" fill="' + (j % 2 ? "#b8b1a3" : "#a69e8f") + '" stroke="#4f4a42" stroke-width=".8" stroke-linejoin="round"/>';
        }
      } else if (t === "M") {
        for (j = 0; j < 3; j++) { y = 22 + j * 8; gr += '<path d="M' + x0 + ' ' + y + ' Q' + (x0 + 60) + ' ' + (y - 5 + r() * 4).toFixed(1) + ' ' + (x0 + 120) + ' ' + y + '" fill="none" stroke="#3b2a1c" stroke-width="2" stroke-opacity=".65"/>'; }
        gr += '<ellipse cx="' + (x0 + 40) + '" cy="34" rx="14" ry="2.6" fill="#8fa3a8" stroke="#3b2a1c" stroke-width=".6"/><ellipse cx="' + (x0 + 88) + '" cy="42" rx="10" ry="2" fill="#8fa3a8" stroke="#3b2a1c" stroke-width=".6"/>';
      } else if (t === "N") {
        for (j = 0; j < 4; j++) { x = x0 + 6 + j * 30; gr += '<path d="M' + x + ' ' + (26 + j % 2 * 9) + ' q10 -6 22 0" fill="none" stroke="#9fb3c4" stroke-width="1.2"/>'; }
        gr += '<path d="M' + (x0 + 96) + ' 14 l6 -14 l6 14z" fill="#3f5c3a" stroke="#22351f" stroke-width=".7"/><path d="M' + (x0 + 97) + ' 9 l5 -7 l5 7z" fill="#fbfdff"/>';
      } else if (t === "S") {
        for (j = 0; j < 5; j++) { y = 20 + j * 6; gr += '<path d="M' + (x0 + 8 + r() * 30).toFixed(1) + ' ' + y + ' q14 -4 28 0 t28 0" fill="none" stroke="#8a6430" stroke-width=".8" stroke-opacity=".7"/>'; }
      } else {
        for (j = 0; j < 6; j++) { x = x0 + 8 + r() * 104; y = 18 + r() * 26; gr += '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' l-2 -5 M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' l0 -6 M' + x.toFixed(1) + ' ' + y.toFixed(1) + ' l2 -5" stroke="#4d6338" stroke-width=".9"/>'; }
      }
      if (t !== "N" && t !== "W") for (j = 0; j < 2; j++) gr += '<ellipse cx="' + (x0 + 14 + r() * 92).toFixed(1) + '" cy="' + (13 + r() * 2).toFixed(1) + '" rx="5" ry="3.4" fill="#6f8a4f" stroke="#2f4b33" stroke-width=".6"/>';
    });
    gr += '</svg>';
    box.innerHTML = back + gr;
    var rig = document.createElement("div"); rig.className = "rs-rig";
    var art = root.MSGRigs ? root.MSGRigs.svg(opts.rig, { bare: true }) : "";
    rig.innerHTML = art.replace(/^<svg[^>]*>/, '<svg viewBox="18 40 290 120" preserveAspectRatio="xMidYMax meet">');
    var at = function (k) { return "calc(" + ((k + 0.5) / n * 100) + "% - 32px)"; };
    rig.style.left = at(opts.from != null ? opts.from : stage);
    if (opts.from != null && opts.from !== stage) requestAnimationFrame(function () { requestAnimationFrame(function () { rig.style.left = at(stage); }); });
    box.append(rig);
    return box;
  }
  function stageStrip(g, a, rig) {
    var tr = root.MSGEngine.trailById(a.trailId), key = a.trailId + ":" + g.round + ":" + g.turn;
    var prev = lastRun && lastRun.key === key ? lastRun.stage : null;
    var advanced = prev != null && a.stage > prev;
    lastRun = { key: key, stage: a.stage };
    if (advanced) fx("chime", 20);
    var o = advanced ? { justDone: a.stage - 1, from: reduced ? null : prev } : {}; o.rig = rig;
    return strip(tr, a.stage, o);
  }
  // Brief overlay after a failed trail stage: the strip with the stage cracked.
  function failFlash(trailId, stage, rig) {
    var tr = root.MSGEngine.trailById(trailId); if (!tr) return;
    lastRun = null;
    fx("crunch", [30, 40, 60]);
    var box = document.createElement("div"); box.className = "run-flash card"; box.setAttribute("role", "status");
    box.append(strip(tr, stage, { failed: true, rig: rig }));
    document.body.append(box);
    setTimeout(function () { box.classList.add("out"); setTimeout(function () { box.remove(); }, 400); }, reduced ? 1400 : 2000);
  }

  // Chunk 169: opts.watch = someone else's run (a computer, or a rival online): the dice and meter
  // show, but no keys, reroll line or pickable dice (every tap only said "wait for the computer")
  function render(g, p, act, opts) {
    var D = root.MSGData, E = root.MSGEngine, a = g.attempt, watch = !!(opts && opts.watch);
    var key = (a.kind === "trail" ? a.trailId : "obs") + ":" + a.stage + ":" + g.round + ":" + g.turn;
    if (key !== heldKey) { held = {}; heldKey = key; }
    var tot = E.total(g, p, a), short = tot < a.target, gap = a.target - tot;
    var box = document.createElement("section"); box.className = "tray card" + (watch ? " tray-watch" : ""); box.setAttribute("aria-label", watch ? p.name + "'s dice" : "Dice tray");
    if (a.kind === "trail") box.append(stageStrip(g, a, p.rig));
    else {
      var oh = document.createElement("div"); oh.className = "run-head";
      oh.innerHTML = "<span class='run-name'></span><span class='diff'></span>";
      oh.firstChild.textContent = D.states[p.at].name + " obstacle";
      oh.lastChild.textContent = a.target >= 30 ? "red: gear" : "obstacle";
      box.append(oh);
    }
    // target + total bar. Damage comes straight off the total, so the meter shows it as its own
    // readout ("Damage −7") and as a red stretch of bar: the ground the damage cost this roll.
    var dmgOn = p.damage > 0 && !g.t.fx["zip-ties"], dmgOff = p.damage > 0 && !dmgOn, lost = dmgOn ? p.damage : 0;
    var raw = tot + lost - (g.t.fx["coilovers"] ? 4 : 0);
    var max = Math.max(a.target * 1.35, tot + lost + 4), pct = Math.max(0, Math.min(100, tot / max * 100)), tpct = a.target / max * 100;
    var lpct = Math.max(0, Math.min(100, (tot + lost) / max * 100)) - pct;
    var meter = document.createElement("div"); meter.className = "meter " + (short ? (gap <= 4 ? "close" : "short") : "made");
    meter.innerHTML = "<div class='meter-top'><span class='m-tot'><small>Roll</small><b></b></span><span class='m-dmg' hidden><small>Damage</small><b></b></span><span class='m-tgt'><small>Target</small><b></b></span><span class='m-state'></span></div>" +
      "<div class='meter-bar'><div class='meter-fill'></div><div class='meter-lost'></div><div class='meter-target'></div></div>";
    meter.querySelector(".meter-fill").style.width = pct + "%";
    var lostBar = meter.querySelector(".meter-lost"); lostBar.style.left = pct + "%"; lostBar.style.width = lpct + "%"; lostBar.hidden = !lost;
    meter.querySelector(".meter-target").style.left = tpct + "%";
    meter.querySelector(".m-tgt b").textContent = D.TERRAIN[a.terrain].icon + " " + a.target;
    meter.querySelector(".m-tot b").textContent = tot;
    if (watch) meter.querySelector(".m-tot small").textContent = "Roll";
    if (p.damage > 0) {
      var md = meter.querySelector(".m-dmg"); md.hidden = false; md.classList.toggle("off", dmgOff);
      md.querySelector("b").textContent = "\u2212" + p.damage; // struck through when zip ties cancel it
      if (dmgOff) md.querySelector("small").textContent = "Zip ties";
    }
    meter.querySelector(".m-state").textContent = short ? gap + " short" : (tot - a.target === 0 ? "Dead on · 2 dmg" : tot - a.target === 1 ? "By 1 · 1 dmg" : "Clear by " + (tot - a.target));
    meter.setAttribute("aria-label", "Roll " + tot + (dmgOn ? " (dice " + raw + ", minus " + p.damage + " damage)" : "") + " against " + a.target);
    box.append(meter);
    // the sum spelled out whenever anything but the dice counts: "Dice 12 − 7 damage = 5"
    if (dmgOn || dmgOff || g.t.fx["coilovers"]) {
      var m = document.createElement("p"); m.className = "tray-mods";
      var bits = [["Dice " + raw, ""]];
      if (g.t.fx["coilovers"]) bits.push(["+ 4 coilovers", "plus"]);
      if (dmgOn) bits.push(["− " + p.damage + " damage", "minus"]);
      bits.push(["= " + tot, "eq"]);
      bits.forEach(function (b) { var s = document.createElement("span"); if (b[1]) s.className = "tm-" + b[1]; s.textContent = b[0]; m.append(s, " "); });
      if (dmgOff) { var z = document.createElement("span"); z.className = "tm-note"; z.textContent = "(zip ties: your " + p.damage + " damage doesn't count this turn)"; m.append(z); }
      else if (dmgOn && short && tot + lost >= a.target) { var r = document.createElement("span"); r.className = "tm-note tm-hot"; r.textContent = "Your damage is the difference: without it you'd clear this."; m.append(r); }
      box.append(m);
    }
    // dice
    var dice = document.createElement("div"); dice.className = "dice";
    // Chunk 177: biggest die first, bump dice last, as the dashboard ("Dice: d10 · d6 · d4") and the
    // reroll line name them (the pool's order put the tire d4 before the terrain d6). Display only:
    // picks go by each die's id.
    a.dice.map(function (d, i) { return { d: d, i: i }; }).sort(function (x, y) {
      return (x.d.src === "bump") - (y.d.src === "bump") || y.d.sides - x.d.sides || x.i - y.i;
    }).map(function (o) { return o.d; }).forEach(function (d) {
      var k = key + ":" + d.id + ":" + d.value, animate = d.fresh && !seen[k]; seen[k] = 1;
      var b = die(d, p, animate, watch);
      if (watch) { b.tabIndex = -1; b.setAttribute("aria-disabled", "true"); }
      else if (d.src !== "bump") b.addEventListener("click", function () { held[d.id] = !held[d.id]; b.classList.toggle("held", !!held[d.id]); b.setAttribute("aria-pressed", String(!!held[d.id])); sync(); });
      dice.append(b);
    });
    box.append(dice);
    if (watch) {
      var wl = document.createElement("p"); wl.className = "tray-watching"; wl.setAttribute("role", "status");
      wl.textContent = p.name + (a.kind === "trail" ? " is running stage " + (a.stage + 1) + " of " + root.MSGEngine.trailById(a.trailId).stages.length : " is trying the obstacle") + ": " + (p.cpu ? "its" : "their") + " rolls show here.";
      box.append(wl);
      return box;
    }
    var help = document.createElement("p"); help.className = "tray-help";
    var rl = E.rerollsLeft(g);
    // chunk 114: on phones only what the Reroll key's caption doesn't say, in one short line
    var where = g.attempt.kind === "trail" ? "stage" : "obstacle";
    var shortHelp = rl > 0 ? "Rerolls are free: no action." + (where === "stage" ? " Each stage gets fresh ones." : "")
      : p.tc === "2H" ? "Shift to 4H or 4L for rerolls." : where === "stage" ? "The next stage gets fresh rerolls." : "";
    if (!shortHelp) help.classList.add("no-short");
    help.innerHTML = "<span class='th-long'></span><span class='th-short'></span>";
    help.lastChild.textContent = shortHelp;
    help.firstChild.textContent = rl > 0 ? "Tap dice to pick them, then reroll (free, no action). " + rl + " reroll" + (rl > 1 ? "s" : "") + " left on this " + (g.attempt.kind === "trail" ? "stage" : "obstacle") + "." : (p.tc === "2H" ? "No rerolls in 2H. Shift to 4H or 4L for rerolls on every stage." : "No rerolls left on this " + (g.attempt.kind === "trail" ? "stage (the next stage gets fresh ones)." : "obstacle."));
    box.append(help);
    // actions
    var row = document.createElement("div"); row.className = "tray-keys";
    // chunk 110: the Reroll key says what it's waiting for ("Pick dice · 2 left"), so the hint is
    // there even where the help line above is hidden (landscape phones mid-run).
    var rr = btn("", "key key-2l rr-key", function () {
      var ids = Object.keys(held).filter(function (k) { return held[k]; }).map(Number);
      held = {}; act({ type: "reroll", dice: ids });
    });
    var rrVerb = document.createElement("span"); rrVerb.className = "k-verb"; rrVerb.textContent = "Reroll";
    var rrCap = document.createElement("small"); rrCap.className = "k-cost";
    rr.append(rrVerb, rrCap);
    var bump = btn("Bump · d8", "key key-hazard", function () { act({ type: "bump" }); });
    bump.hidden = !(short && !a.bumped);
    var go = btn(short ? "Roll for damage" : (a.kind === "trail" ? "Send it" : "Clear it"), "key " + (short ? "key-rust" : "key-amber"), function () {
      held = {};
      var saves = p.gear.filter(function (c) { return D.gear[c].when === "fail"; });
      if (short && saves.length && root.MSGUI) return root.MSGUI.savePrompt(saves);
      act({ type: "commit" });
    });
    row.append(rr, bump, go);
    // chunk 129: while short with rerolls left, one line over the keys says whether rerolling can
    // still get there and which dice give the best chance (gear listed under the keys can't push it off)
    var reach = document.createElement("p"); reach.className = "tray-reach"; reach.setAttribute("aria-live", "polite");
    if (short && rl > 0) box.append(reach);
    // chunk 139: landscape phones show the short form; a tap shows the full sentence (the dice by
    // name, the chance with both rerolls) in its place for a few seconds
    var fullT = null;
    reach.addEventListener("click", function () {
      var on = !reach.classList.contains("tr-full");
      reach.classList.toggle("tr-full", on); clearTimeout(fullT);
      if (on) fullT = setTimeout(function () { reach.classList.remove("tr-full"); }, 6000);
    });
    box.append(row);
    function sync() {
      var n = Object.keys(held).filter(function (k) { return held[k]; }).length, where = a.kind === "trail" ? "stage" : "obstacle";
      if (short && rl > 0) {
        var rt = reachText(p, a, tot, held, rl); reach.classList.toggle("hopeless", !rt.can);
        reach.innerHTML = "<span class='tr-long'></span><span class='tr-short' aria-hidden='true'></span>";
        reach.firstChild.textContent = rt.text; reach.lastChild.textContent = rt.brief;
      }
      rr.disabled = !(rl > 0 && n > 0);
      rr.classList.toggle("rr-wait", rl > 0 && n === 0);
      rrCap.textContent = rl <= 0 ? (p.tc === "2H" ? "none in 2H" : "none left") : (n ? n + (n > 1 ? " dice" : " die") : "pick dice") + " · " + rl + " left";
      rr.setAttribute("aria-label", rl <= 0 ? (p.tc === "2H" ? "Reroll: no rerolls in 2H" : "Reroll: none left on this " + where)
        : n ? "Reroll " + n + (n > 1 ? " dice" : " die") + " (" + rl + " reroll" + (rl > 1 ? "s" : "") + " left on this " + where + ")"
        : "Reroll: tap dice to pick them first (" + rl + " reroll" + (rl > 1 ? "s" : "") + " left on this " + where + ")");
    }
    sync();
    // odds for a fresh roll of this stage with the current setup
    var odds = document.createElement("p"); odds.className = "tray-odds";
    // the first time a setup is seen, sample after the tray is on screen so a slow phone never stalls on it
    var oddsText = function () {
      var t = "A fresh roll with this setup clears it " + Math.round(oddsFor(g, p.id, a.target, a.terrain, 1200) * 100) + "% of the time";
      if (!dmgOn) return t + ".";
      // the same roll with a clean rig, so the cost of the damage reads as odds too
      var keep = p.damage; p.damage = 0;
      try { var clean = Math.round(oddsFor(g, p.id, a.target, a.terrain, 1200) * 100); } finally { p.damage = keep; }
      return t + " (" + clean + "% with no damage).";
    };
    if (oddsKnown(g, p.id, a.target, a.terrain, 1200)) odds.textContent = oddsText();
    else { odds.textContent = "Working out the odds…"; setTimeout(function () { if (odds.isConnected) odds.textContent = oddsText(); }, 30); }
    box.append(odds);
    return box;
  }

  // Chunk 129: what rerolling can still do from the dice in hand (display only). Bump dice stay.
  // The best pick is the set of dice whose one reroll clears the target most often (searched in
  // full up to 9 dice, otherwise the dice furthest below their average), named by size.
  function faces(p, d) { var f = []; for (var v = 1; v <= d.sides; v++) f.push(v + (p.sway && v % 2 === 1 ? 1 : 0)); return f; }
  function chanceAtLeast(p, dice, need) {
    var dist = [1], i, v, s;
    for (i = 0; i < dice.length; i++) {
      var f = faces(p, dice[i]), nx = [];
      for (s = 0; s < dist.length; s++) if (dist[s]) for (v = 0; v < f.length; v++) nx[s + f[v]] = (nx[s + f[v]] || 0) + dist[s] / f.length;
      dist = nx;
    }
    var pr = 0; for (s = Math.max(0, need); s < dist.length; s++) pr += dist[s] || 0;
    return need <= 0 ? 1 : pr;
  }
  var reachMemo = {};
  function bestPick(p, a, tot, rr) {
    var key = a.target + ":" + tot + ":" + (p.sway ? 1 : 0) + ":" + rr.map(function (d) { return d.sides + "/" + d.value; }).join(",");
    if (reachMemo[key]) return reachMemo[key];
    var cand = [];
    if (rr.length <= 9) { for (var m = 1; m < (1 << rr.length); m++) cand.push(rr.filter(function (d, i) { return m & (1 << i); })); }
    else {
      var byGain = rr.slice().sort(function (x, y) { return ((y.sides + 1) / 2 - y.value) - ((x.sides + 1) / 2 - x.value); });
      for (var k = 1; k <= byGain.length; k++) cand.push(byGain.slice(0, k));
    }
    var best = null;
    cand.forEach(function (set) {
      var keep = tot; set.forEach(function (d) { keep -= root.MSGEngine.dieValue ? root.MSGEngine.dieValue(p, d) : d.value; });
      var pr = chanceAtLeast(p, set, a.target - keep);
      if (!best || pr > best.pr + 1e-9 || (Math.abs(pr - best.pr) <= 1e-9 && set.length < best.set.length)) best = { set: set, pr: pr };
    });
    if (Object.keys(reachMemo).length > 60) reachMemo = {};
    return (reachMemo[key] = best);
  }
  // Chunk 133: with 2 rerolls left (4L), the chance with both: the best pick now, then the best
  // pick on what that leaves. Exact over every outcome of the first reroll when there are few,
  // otherwise sampled with a fixed seed so the number doesn't move between redraws. Display only.
  var twoMemo = {}, TWO_SEED = 0x2f6b9c1d;
  function bestOnce(p, target, dice) {
    var tot = 0, best = 0; dice.forEach(function (d) { tot += d.val; });
    if (tot >= target) return 1;
    var n = dice.length, m, cands = [];
    if (n <= 9) for (m = 1; m < (1 << n); m++) cands.push(dice.filter(function (d, i) { return m & (1 << i); }));
    else { var byGain = dice.slice().sort(function (x, y) { return ((y.sides + 1) / 2 - y.val) - ((x.sides + 1) / 2 - x.val); }); for (m = 1; m <= n; m++) cands.push(byGain.slice(0, m)); }
    cands.forEach(function (set) { var keep = tot; set.forEach(function (d) { keep -= d.val; }); var pr = chanceAtLeast(p, set, target - keep); if (pr > best) best = pr; });
    return best;
  }
  function twoRerolls(p, a, tot, rr, b) {
    var E = root.MSGEngine, val = function (d) { return E.dieValue ? E.dieValue(p, d) : d.value; };
    var key = a.target + ":" + tot + ":" + (p.sway ? 1 : 0) + ":" + rr.map(function (d) { return d.sides + "/" + d.value; }).join(",");
    if (twoMemo[key] != null) return twoMemo[key];
    var stay = [], other = 0; // what the first reroll doesn't touch: kept dice plus bump and modifiers
    rr.forEach(function (d) { if (b.set.indexOf(d) < 0) stay.push({ sides: d.sides, val: val(d) }); });
    var rolledNow = 0; b.set.forEach(function (d) { rolledNow += val(d); });
    stay.forEach(function (d) { other += d.val; });
    var fixed = tot - rolledNow - other; // bump dice, coilovers, damage
    var fs = b.set.map(function (d) { return faces(p, d); }), outcomes = 1; fs.forEach(function (f) { outcomes *= f.length; });
    var inner = {}, sum = 0, count = 0;
    function score(vals) {
      var k = vals.join(".");
      if (inner[k] == null) inner[k] = bestOnce(p, a.target - fixed, stay.concat(b.set.map(function (d, i) { return { sides: d.sides, val: vals[i] }; })));
      return inner[k];
    }
    if (outcomes <= 1500) {
      (function walk(i, vals) {
        if (i === fs.length) { sum += score(vals); count++; return; }
        for (var v = 0; v < fs[i].length; v++) walk(i + 1, vals.concat(fs[i][v]));
      })(0, []);
    } else {
      var r = TWO_SEED; function rnd() { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; }
      var draws = Math.max(150, Math.round(600 * 31 / ((1 << Math.min(rr.length, 12)) - 1))); // ~the same work for big pools
      for (var s = 0; s < draws; s++) { sum += score(fs.map(function (f) { return f[Math.floor(rnd() * f.length)]; })); count++; }
    }
    if (Object.keys(twoMemo).length > 60) twoMemo = {};
    return (twoMemo[key] = sum / count);
  }
  function diceNames(set) {
    var by = {}, order = [];
    set.slice().sort(function (x, y) { return y.sides - x.sides; }).forEach(function (d) { if (!by[d.sides]) { by[d.sides] = 0; order.push(d.sides); } by[d.sides]++; });
    var words = ["", "", "two", "three", "four", "five", "six"];
    var bits = order.map(function (s) { var c = by[s]; return c === 1 ? "d" + s : (words[c] || c) + " d" + s + "s"; });
    return "the " + (bits.length > 1 ? bits.slice(0, -1).join(", ") + " and " + bits[bits.length - 1] : bits[0]);
  }
  function pct(x) { var v = Math.round(x * 100); return v === 0 && x > 0 ? "under 1%" : v === 100 && x < 1 ? "over 99%" : v + "%"; }
  function reachText(p, a, tot, held, rl) {
    var E = root.MSGEngine, val = function (d) { return E.dieValue ? E.dieValue(p, d) : d.value; };
    var rr = a.dice.filter(function (d) { return d.src !== "bump"; });
    var top = tot; rr.forEach(function (d) { top += Math.max.apply(null, faces(p, d)) - val(d); });
    var all = rr.length === 1 ? "the " + "d" + rr[0].sides : "all " + rr.length + " dice";
    if (top < a.target) return { can: false, brief: "Rerolls top out at " + top + ": " + (a.target - top) + " short" + (!a.bumped && top + 8 >= a.target ? " · a bump could close it" : ""),
      text: "Rerolling " + all + " can reach at most " + top + ": still " + (a.target - top) + " short." + (!a.bumped && top + 8 >= a.target ? " A bump (d8) could still close it." : "") };
    var b = bestPick(p, a, tot, rr), pick = rr.filter(function (d) { return held[d.id]; });
    var bestName = b.set.length === rr.length && rr.length > 1 ? all : diceNames(b.set);
    var both = rl >= 2 && b.pr < 1 ? twoRerolls(p, a, tot, rr, b) : null;
    if (both != null && pct(both) === pct(b.pr)) both = null; // a second reroll adds nothing worth saying
    var bothTxt = both != null ? ", about " + pct(both) + " with both" : "";
    var t = "Rerolling " + bestName + " can make it: " + pct(b.pr) + " in one reroll" + bothTxt + ".";
    var bestDice = b.set.length === rr.length && rr.length > 1 ? "all " + rr.length : b.set.map(function (d) { return "d" + d.sides; }).sort(function (x, y) { return y.slice(1) - x.slice(1); }).join(" · ");
    var short = "Best reroll: " + bestDice + ", " + pct(b.pr) + (both != null ? " (" + pct(both) + " with 2)" : ""), brief = short;
    // chunk 135: once dice are picked the short form (landscape phones) leads with the pick and keeps
    // only the best pick's one-reroll chance, so it fits on one line; the long line has the rest
    var bestBrief = "best: " + bestDice + ", " + pct(b.pr);
    var bestTail = pct(b.pr) + (both != null ? " (about " + pct(both) + " with both)" : "");
    if (pick.length) {
      var keep = tot, most = tot; pick.forEach(function (d) { keep -= val(d); most += Math.max.apply(null, faces(p, d)) - val(d); });
      var mine = chanceAtLeast(p, pick, a.target - keep), same = pick.length === b.set.length && pick.every(function (d) { return b.set.indexOf(d) >= 0; });
      if (most < a.target) { t = "Your pick tops out at " + most + ": pick more. Best: " + bestName + ", " + bestTail + "."; brief = "Your pick: max " + most + " · " + bestBrief; }
      else if (!same) { t = "Your pick: " + pct(mine) + " in one reroll. Best: " + bestName + ", " + bestTail + "."; brief = "Your pick " + pct(mine) + " · " + bestBrief; }
      else { t = "Your pick is the best one: " + pct(b.pr) + " in one reroll" + bothTxt + "."; brief = "Your pick is the best: " + pct(b.pr) + (both != null ? " (" + pct(both) + " with 2)" : ""); }
    }
    return { can: true, text: t, brief: brief };
  }
  function btn(label, cls, fn) { var b = document.createElement("button"); b.className = cls; b.textContent = label; b.addEventListener("click", fn); return b; }

  root.MSGTray = { failFlash: failFlash, strip: strip, render: render, odds: oddsFor, reach: reachText };
})(typeof self !== "undefined" ? self : this);
