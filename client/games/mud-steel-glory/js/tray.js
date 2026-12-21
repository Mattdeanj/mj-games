/* Mud, Steel & Glory: the dice tray and run header shown during an attempt.
   MSGTray.render(game, player, act) -> element.  Dice are drawn as their real shapes,
   tinted by where they come from; fresh rolls tumble (skipped with reduced motion). */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var motionQuery = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = !!(motionQuery && motionQuery.matches);
  root.addEventListener && root.addEventListener("msg-motion", function () { reduced = !!root.MSG_REDUCED; });
  // The device's Reduce Motion switched mid-game: follow it now (the game's own Calm setting still counts).
  if (motionQuery && motionQuery.addEventListener) motionQuery.addEventListener("change", function () {
    reduced = motionQuery.matches || !!(root.document && root.document.body && root.document.body.classList.contains("reduce-motion"));
  });
  var seen = {};          // Fresh dice already presented in the current stage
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
  function die(d, p, watch) {
    var E = root.MSGEngine, info = srcInfo(d.src), val = E.dieValue(p, d);
    var b = document.createElement("button");
    b.dataset.tip = tipFor(d) + (d.src !== "bump" && !watch ? " Tap to pick it for a reroll." : "");
    b.className = "die " + info[1] + (held[d.id] ? " held" : "") + (d.src === "bump" ? " locked" : "");
    b.setAttribute("aria-pressed", String(!!held[d.id]));
    b.setAttribute("aria-label", info[0] + " d" + d.sides + ": " + val + (d.src === "bump" ? ", cannot reroll" : ""));
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    var poly = document.createElementNS(NS, "polygon"); poly.setAttribute("points", SHAPES[d.sides] || SHAPES[6]); poly.setAttribute("class", "die-body");
    var t = document.createElementNS(NS, "text"); t.setAttribute("x", "50"); t.setAttribute("y", d.sides === 4 ? "64" : d.sides === 10 ? "54" : "50"); t.setAttribute("class", "die-num"); t.textContent = val;
    // stage 4: a road-sign double rule just inside the edge
    var inner = document.createElementNS(NS, "polygon"); inner.setAttribute("points", SHAPES[d.sides] || SHAPES[6]); inner.setAttribute("class", "die-rule");
    inner.setAttribute("transform", d.sides === 4 ? "translate(50 62) scale(.86) translate(-50 -62)" : "translate(50 50) scale(.89) translate(-50 -50)");
    if (val >= 10) t.setAttribute("data-wide", "");
    svg.setAttribute("aria-hidden", "true");
    var face = document.createElementNS(NS, "g");
    face.setAttribute("class", "die-print");
    face.append(poly, inner, t);
    svg.append(face);
    var cap = document.createElement("span"); cap.className = "die-cap"; cap.textContent = "d" + d.sides;
    b.append(svg, cap);
    if (p.sway && d.value % 2 === 1) { var s = document.createElement("span"); s.className = "die-sway"; s.textContent = "+1"; b.append(s); }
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
      li.setAttribute("aria-label", li.title);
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

  // Named trails layer their panorama behind a stage-aligned SVG road.
  // Keep the regional line art for unnamed views and unavailable prints.
  var REGION = { AZ: "mesa", NV: "mesa", UT: "mesa", TX: "mesa", CO: "peaks", MT: "peaks", OR: "peaks", CA: "peaks", FL: "lake", MI: "dunes" };
  function themeOf(tr) { return REGION[tr.state] || "hills"; }
  function rnd(seed) { var r = seed % 233280; return function () { r = (r * 9301 + 49297) % 233280; return r / 233280; }; }
  // Engraved skyline and a continuous road. Stage centres share the same fractions as the chevrons.
  function landscape(theme, r, stages, roadOnly) {
    var out = '<svg class="rs-back" viewBox="0 0 600 120" preserveAspectRatio="none" stroke-linejoin="round" stroke-linecap="round">';
    function path(d, ink, paper, w, a) {
      out += '<path d="'+d+'" stroke="var(--'+ink+')" fill="'+(paper?'var(--'+paper+')':'none')+'" stroke-width="'+(w||.8)+'" opacity="'+(a||1)+'"/>';
    }
    function group(x,y,sx,sy,opacity) {
      out+='<g opacity="'+opacity+'" transform="translate('+x+' '+y+') scale('+sx+' '+sy+')">';
    }
    function end(){out+='</g>';}
    function point(x,y){return Math.round(x*10)/10+" "+Math.round(y*10)/10;}
    function mesa(x,y,scale,flip,opacity) {
      group(x,y,scale*flip,scale,opacity);
      path("M-135 0l35-11 17-9 20-4 11-9 5-4 6-18 4-1 3-14 22-2 4-5 25 1 1 4 10 1 4 18 6 4 3 14 12 6 9 8 20 3 15 8 40 10","bark","ivory",1.3);
      path("M-124-2l51-17 17-2 17-13 11-4 10-30 7-3 5-5 22 1 4 8 1 24 11 7 9 3 23 17 24 7 21 9","amber-lo","amber-hi",.7,.37);
      path("M-90-8l48-17 20-16 7-4 5-26 3 23 7 8 16-2 8 8 39 19 24 10-62-9-46 1Z","mud","amber",.6,.36);
      var h="";
      for(var i=-36;i<33;i+=2+r()*3){
        var top=Math.abs(i)>29?-52:i< -10?-68:i>16?-68:-74;
        h+="M"+point(i,top+r()*4)+"l"+point(i*.09,14+r()*7)+" "+point(i*.14,7+r()*7)+" "+point(i*.4,4+r()*5);
      }
      path(h,"mud",null,.94,.82);
      path("M-58-29l30-9 15-3 19 2 5-4 20 3 17 10M-46-15l25-7 18-1 28 4 12-1 32 9M-38-57l22-3 14 1 8-3 22 2","bark");
      h="";
      for(i=0;i<45;i++){
        var u=r()*100-50;
        h+="M"+point(u,-31+Math.abs(u)*.2+r()*15)+"l"+point(u*.58,6+r()*6);
      }
      path(h,"amber-lo",null,.86,.78);end();
    }
    function brush(x,y,k) {
      group(x,y,k,k,1);
      path("M-13 1q-2-5 4-4-2-5 4-4 0-8 6-3 3-4 5 1 6-1 4 5 5 0 4 4Z","forest","panel-2",1);
      path("M-10-2l7 2-4-5 7 4-2-7 4 6 5-5-3 6 6-2","forest",null,1.2);
      end();
    }
    function skyline() {
      var dry=theme==="mesa", alpine=theme==="peaks", dune=theme==="dunes", ink=dry?"amber-lo":"forest";
      for(var j=0;j<3;j++){
        var d="M-4 83",h="";
        for(var i=0;i<=606;i+=6){
          var y=48+12*j+Math.sin(i/38+j*2)*8+Math.cos(i/19+j)*4+r()*3;
          d+="L"+point(i,y);h+="M"+point(i,y+2)+"l-8 7";
        }
        path(d+"V100H-4Z","forest","ivory",1,.55);path(h,"forest",null,.65,.44);
      }
      if(dry) {
        mesa(318,62,.71,-1,.62);mesa(38,74,.51,1,.66);
        mesa(181,86,.97,1,1);mesa(511,83,1.04,-1,1);
      } else if(alpine) {
        for(i=0;i<5;i++) {
          group(60+i*130,78,.9+r()*.45,.66+r()*.36,1);
          path("M-110 0L-55-36-43-32-12-62 1-70 16-51 30-49 70-19 112 0","forest","ivory",1.3);
          path("M1-68L-10-39-3-45-24-12 14-31 55-20 29-47 15-49Z","steel","snow");
          h="";for(j=0;j<22;j++)h+="M"+point(j*2,-64+j*2+r()*8)+"l-12 19";
          path(h,"steel");end();
        }
      }
      for(i=0;i<4;i++){
        group(0,5*i,1,1,1);
        var ridge="M-5 80C48 "+(59+i*5)+" 118 85 206 "+(72+i*3)+"S317 "+(42+i*8)+" 393 "+(57+i*6)+"S517 "+(84-i*6)+" 610 "+(51+i*6);
        path(ridge+"V120H-5Z",ink,i%2?"panel":"ivory",1);
        for(j=1;j<4;j++){group(0,j,1,1,.45);path(ridge,ink);end()}
        h="";
        for(j=0;j<30;j++)h+="M"+point(260+r()*115,59+i*6+r()*6)+"l-12 5";
        path(h,ink,null,.7,.54);
        end();
      }
      if(theme==="lake")path("M175 79Q258 69 381 77T600 72V89H160Z","water","sea");
      for(i=0;i<38;i++){
        var x=r()*610;
        if(dry||dune) brush(x,82+r()*13,.3+r()*.56);
        else {
          group(x,87+r()*8,1,.45+r(),.95);
          path("M0-34l-6 13h3l-6 10h4l-7 10h24l-8-10h5l-6-10h3Z","forest","forest-hi");
          path("M0-29v29M-1-19l-4 4M-1-12l-6 6","panel-2");end();
        }
      }
    }
    if (roadOnly) out = "";
    else { skyline(); out += "</svg>"; }
    out+='<svg class="rs-ground" viewBox="0 0 600 120" preserveAspectRatio="none" stroke-linejoin="round">';
    var step=600/stages.length;
    stages.forEach(function(st,i){
      var t=st.terrain, base={R:"panel-3",S:"lamp-hi",M:"mud-hi",N:"steel-glint",W:"sea",P:"panel-2"}[t];
      var pen={R:"mud",S:"amber-lo",M:"mud-dark",N:"steel",W:"water",P:"bark"}[t];
      out += '<g class="surface surface-' + t + '">';
      group(step*i,0,step/120,1,1);
      path("M-1 91Q33 83 60 91T121 91V122H-1Z",pen,base,.7,.94);
      for(var k=0;k<8;k++){
        var yy=92+3.9*k;
        if(t==="R"){
          var xx=6+(k%4)*28+r()*7;
          group(xx,yy-k*1.5,.7+r()*.48,.56+r()*.49,1);
          path("M-8 7L0-3 11-6 23-3 32 5 14 9Z",pen,"edge");
          path("M-8 7L0-3 11-6 23-3 13 1 6 1Z",pen,"panel");
          path("M13 1l1 8M17 0l4 7M21-1l6 6",pen);end();
        }else{
          group(0,yy,1,1,1);
          path(t==="W"?"M0 0q6-3 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0":
            t==="N"?"M0 0q20-9 40 0t40 0t40 0":"M0 0Q"+point(22+r()*32,-2-r()*6)+" 60 0T120 0",k%3===0?"ivory":pen,null,t==="M"?2:1,.78);
          end();
        }
      }
      end();
      out += "</g>";
    });
    for(var i=0;i<22;i++)brush(r()*600,117+r()*6,.38+r()*.68);
    return out+"</svg>";
  }
  function scenery(state,rig) {
    var area = root.MSGData.states[state];
    var view = area && area.trails.length ? root.MSGEngine.trailById(area.trails[0]) : null;
    return scene({state:state,art:view && view.art,stages:[{terrain:"P",target:0}]},0,{rig:rig,parked:true});
  }
  function scene(tr, stage, opts) {
    var n = tr.stages.length, r = rnd(tr.stages.reduce(function (a, s) { return a + s.target; }, 7) * 31 + n);
    var box = document.createElement("div"); box.className = "run-scene" + (opts.failed ? " stuck" : ""); box.setAttribute("aria-hidden", "true");
    box.innerHTML = landscape(themeOf(tr), r, tr.stages, !!tr.art);
    if (tr.art) {
      var print = document.createElement("img");
      print.className = "rs-print";
      print.alt = "";
      print.onerror = function () {
        var fallback = document.createElement("div");
        fallback.innerHTML = landscape(themeOf(tr), rnd(71), tr.stages);
        print.replaceWith(fallback.firstElementChild);
      };
      print.src = tr.art;
      box.prepend(print);
      box.classList.add("printed");
    }
    var rig = document.createElement("div"); rig.className = "rs-rig";
    rig.innerHTML = root.MSGRigs.svg(opts.rig, { bare: true });
    // Leave a little clearance between adjoining stage centres on a five-stage trail.
    rig.style.maxWidth = (94 / n) + "%";
    var at = function (k) { return (opts.parked ? 14 : (k + 0.5) / n * 100) + "%"; };
    rig.style.left = at(stage);
    box.append(rig);
    if (!reduced && !opts.parked && (opts.failed || opts.from != null)) {
      root.MSGTrailMotion(box, rig, tr.stages, {
        start: opts.start == null ? performance.now() : opts.start,
        winch: !!opts.winch, failed: !!opts.failed, steps: stage - opts.from
      });
    }
    return box;
  }
  // Mark only the specific stage reached by this recovery. A redraw must
  // resume the pull without replaying it or changing the saved attempt.
  var pulled = null;
  function outcome(g, pass) {
    pulled = pass && pass.winch && pass.kind === "trail" && g.attempt ?
      { key: g.attempt.trailId + ":" + g.round + ":" + g.turn, stage: pass.stage + 1 } : null;
  }
  function finishScene(tr, rig, winch) {
    var last = tr.stages[tr.stages.length - 1];
    return scene({ state:tr.state, art:tr.art, stages:[last] }, 0,
      { rig:rig, from:-.29, winch:winch });
  }
  function stageStrip(g, a, rig) {
    var tr = root.MSGEngine.trailById(a.trailId), key = a.trailId + ":" + g.round + ":" + g.turn;
    var prev = lastRun && lastRun.key === key ? lastRun : null;
    var winch = pulled && pulled.key === key && pulled.stage === a.stage;
    pulled = null;
    var advanced = prev && a.stage > prev.stage;
    if (winch || !prev || a.stage !== prev.stage) {
      // Resume an in-flight crossing when the tray redraws for a dice pick.
      lastRun = { key: key, stage: a.stage, start: performance.now(),
        winch: winch, from: winch ? a.stage-1 : advanced ? prev.stage : a.stage === 0 ? -.28 : null };
    }
    if (advanced) fx("chime", 20);
    var o = { rig: rig, start: lastRun.start, winch: lastRun.winch };
    if (!reduced && performance.now() - lastRun.start < (lastRun.winch ? 1540 : 1140)) o.from = lastRun.from;
    if (advanced) o.justDone = a.stage - 1;
    return strip(tr, a.stage, o);
  }
  // Owner (2026-12-19): an obstacle reads like a trail: its name, a picture of its terrain and
  // one terrain chip in the trail colours (icon, word, target), so you can see what you're up against.
  function obstacleStrip(state, a, rig) {
    var D = root.MSGData, T = D.TERRAIN[a.terrain] || D.TERRAIN.P, red = a.target >= 30;
    var view = root.MSGEngine.trailById(D.TERRAIN_ART[a.terrain]);
    var w = strip({ name: D.states[state].name + " obstacle", difficulty: 0, state: state, art: view && view.art,
      stages: [{ terrain: a.terrain, target: a.target }] }, 0, { rig: rig });
    w.classList.add("run-obstacle");
    w.querySelector(".run-head .diff").textContent = red ? "Red: gear card" : T.name + " obstacle";
    var chip = w.querySelector(".run-stage");
    chip.title = T.name + " obstacle: roll " + a.target + " or more" + (red ? ". Red: beat it for a gear card." : ".");
    chip.setAttribute("aria-label", chip.title);
    if (red) chip.classList.add("red");
    w.querySelector(".run-strip").setAttribute("aria-label", T.name + " obstacle");
    return w;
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
    var key = (a.kind === "trail" ? a.trailId : "obs" + p.at) + ":" + a.stage + ":" + g.round + ":" + g.turn;
    if (key !== heldKey) { seen = {}; held = {}; heldKey = key; }
    // A pick whose die a mid-roll rig change took away (a locker off, fewer tires, a terrain mode) is dropped,
    // so Reroll never counts it (it spent a reroll and rolled nothing).
    Object.keys(held).forEach(function (k) { if (!a.dice.some(function (d) { return String(d.id) === k && d.src !== "bump"; })) delete held[k]; });
    var tot = E.total(g, p, a), short = tot < a.target, gap = a.target - tot;
    var box = document.createElement("section"); box.className = "tray card" + (watch ? " tray-watch" : ""); box.setAttribute("aria-label", watch ? p.name + "'s dice" : "Dice tray");
    if (a.kind === "trail") box.append(stageStrip(g, a, p.rig));
    else box.append(obstacleStrip(p.at, a, p.rig));
    // target + total bar. Damage comes straight off the total, so the meter shows it as its own
    // readout ("Damage −7") and as a red stretch of bar: the ground the damage cost this roll.
    var dmgOn = p.damage > 0 && !g.t.fx["zip-ties"], dmgOff = p.damage > 0 && !dmgOn, lost = dmgOn ? p.damage : 0;
    var raw = tot + lost - (g.t.fx["coilovers"] ? 4 : 0);
    var max = Math.max(a.target * 1.35, tot + lost + 4), pct = Math.max(0, Math.min(100, tot / max * 100)), tpct = a.target / max * 100;
    var lpct = Math.max(0, Math.min(100, (tot + lost) / max * 100)) - pct;
    var meter = document.createElement("div"); meter.className = "meter " + (short ? (gap <= 4 ? "close" : "short") : "made");
    meter.setAttribute("role", "group"); // so its label ("Roll 16 against 31") is read; a plain div's label isn't
    meter.innerHTML = "<div class='meter-top'><span class='m-tot'><small>Roll</small><b></b></span><span class='m-dmg' hidden><small>Damage</small><b></b></span><span class='m-tgt'><small>Target</small><b></b></span></div>" +
      "<div class='meter-bar'><div class='meter-fill'></div><div class='meter-lost'></div><div class='meter-target'></div></div><div class='verdict'><span class='m-state' role='status'></span></div>";
    meter.querySelector(".meter-fill").style.width = pct + "%";
    var lostBar = meter.querySelector(".meter-lost"); lostBar.style.left = pct + "%"; lostBar.style.width = lpct + "%"; lostBar.hidden = !lost;
    meter.querySelector(".meter-target").style.left = tpct + "%";
    meter.querySelector(".m-tgt b").textContent = (a.kind === "trail" ? "" : D.TERRAIN[a.terrain].name + " ") + a.target;
    meter.querySelector(".m-tgt").title = D.TERRAIN[a.terrain].name;
    meter.querySelector(".m-tot b").textContent = tot;
    if (watch) meter.querySelector(".m-tot small").textContent = "Roll";
    if (p.damage > 0) {
      var md = meter.querySelector(".m-dmg"); md.hidden = false; md.classList.toggle("off", dmgOff);
      md.querySelector("b").textContent = "\u2212" + p.damage; // struck through when zip ties cancel it
      if (dmgOff) md.querySelector("small").textContent = "Zip ties";
    }
    // What a pass costs, as the engine takes it (passStage, takeDamage): 2 for dead on, 1 for a pass by 1, plus
    // the bump die's value after a bump; none with Spotter working, and no more than Skid Plates still lets
    // through this turn.
    var bumpDie = a.bumped ? a.dice.filter(function (d) { return d.src === "bump"; })[0] : null;
    var close = (tot - a.target === 0 ? 2 : tot - a.target === 1 ? 1 : 0) + (bumpDie ? bumpDie.value : 0);
    if (g.t.fx["spotter"]) close = 0;
    else if (g.t.fx["skid-plates"]) close = Math.max(0, Math.min(close, 3 - (g.t.dmgTaken || 0)));
    meter.querySelector(".m-state").textContent = short ? gap + " short" : (tot - a.target <= 1 ? (tot - a.target === 0 ? "Dead on" : "By 1") : "Clear by " + (tot - a.target)) + (close ? " · " + close + " dmg" : "");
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
      if (watch) box.append(m);
    }
    // dice
    var dice = document.createElement("div"); dice.className = "dice";
    // Chunk 177: biggest die first, bump dice last, as the dashboard ("Dice: d10 · d6 · d4") and the
    // reroll line name them (the pool's order put the tire d4 before the terrain d6). Display only:
    // picks go by each die's id.
    var thrown = 0;
    a.dice.map(function (d, i) { return { d: d, i: i }; }).sort(function (x, y) {
      return (x.d.src === "bump") - (y.d.src === "bump") || y.d.sides - x.d.sides || x.i - y.i;
    }).map(function (o) { return o.d; }).forEach(function (d) {
      // A reroll can land on exactly the same value as its previous throw.
      // Use the roll number, not the value, and never replay it on a redraw.
      var k = a.rerolls + ":" + d.id, b = die(d, p, watch);
      if (d.fresh && !seen[k]) {
        seen[k] = true;
        root.MSGDice.roll(b, d, thrown++, watch);
      }
      if (watch || d.src === "bump") {
        b.tabIndex = -1;
        b.setAttribute("aria-disabled", "true");
      } else b.addEventListener("click", function () {
        held[d.id] = !held[d.id];
        b.classList.toggle("held", !!held[d.id]);
        b.setAttribute("aria-pressed", String(!!held[d.id]));
        fx(held[d.id] ? "pick" : "tick", held[d.id] ? 8 : 4);
        sync();
      });
      dice.append(b);
    });
    box.insertBefore(dice, meter);
    if (watch) {
      var wl = document.createElement("p"); wl.className = "tray-watching"; wl.setAttribute("role", "status");
      wl.textContent = p.name + (a.kind === "trail" ? " is running stage " + (a.stage + 1) + " of " + root.MSGEngine.trailById(a.trailId).stages.length : " is trying the obstacle") + ": " + (p.cpu ? "its" : "their") + " rolls show here.";
      box.append(wl);
      return box;
    }
    var help = document.createElement("p"); help.className = "tray-help";
    var rl = E.rerollsLeft(g);
    // In 2H only a Re-Gear Kit gives rerolls: once it is working, "none in 2H" is no longer the reason.
    var no2H = p.tc === "2H" && !(g.t && g.t.fx["re-gear-kit"]);
    // The short explanation fits the phone. The full one stays available via Why?.
    var where = g.attempt.kind === "trail" ? "stage" : "obstacle";
    // Only promise fresh rerolls on a next stage when there is one (fix list, 2026-12-21: the last stage of a
    // trail, and a one-stage trail, said "The next stage gets fresh rerolls.").
    var more = where === "stage" && a.stage + 1 < root.MSGEngine.trailById(a.trailId).stages.length;
    var shortHelp = rl > 0 ? "Rerolls are free: no action." + (more ? " Each stage gets fresh ones." : "")
      : no2H ? "Shift to 4H or 4L for rerolls." : more ? "The next stage gets fresh rerolls." : "";
    if (!shortHelp) help.classList.add("no-short");
    help.innerHTML = "<span class='th-long'></span><span class='th-short'></span>";
    help.lastChild.textContent = shortHelp;
    help.firstChild.textContent = rl > 0 ? "Tap dice to pick them, then reroll (free, no action). " + rl + " reroll" + (rl > 1 ? "s" : "") + " left on this " + (g.attempt.kind === "trail" ? "stage" : "obstacle") + "." : (no2H ? "No rerolls in 2H. Shift to 4H or 4L for rerolls on " + (where === "stage" ? "every stage." : "this obstacle.") : "No rerolls left on this " + (g.attempt.kind === "trail" ? (more ? "stage (the next stage gets fresh ones)." : "trail's " + (a.stage ? "last" : "only") + " stage.") : "obstacle."));
    var notes = document.createElement("div");
    notes.className = "roll-notes";
    notes.hidden = true;
    var why = btn("Why?", "link-key roll-why", function () {
      notes.hidden = !notes.hidden;
      why.setAttribute("aria-expanded", String(!notes.hidden));
    });
    why.setAttribute("aria-expanded", "false");
    meter.querySelector(".verdict").append(why);
    if (m) notes.append(m);
    notes.append(help);
    box.append(notes);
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
      rrCap.textContent = rl <= 0 ? (no2H ? "none in 2H" : "none left") : (n ? n + (n > 1 ? " dice" : " die") : "pick dice") + " · " + rl + " left";
      rr.setAttribute("aria-label", rl <= 0 ? (no2H ? "Reroll: no rerolls in 2H" : "Reroll: none left on this " + where)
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
    notes.append(odds);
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

  function reset() { seen = {}; held = {}; heldKey = ""; lastRun = pulled = null; }
  root.MSGTray = { reset: reset, outcome: outcome, finishScene: finishScene, scenery: scenery, failFlash: failFlash, strip: strip, render: render, odds: oddsFor, reach: reachText };
})(typeof self !== "undefined" ? self : this);
