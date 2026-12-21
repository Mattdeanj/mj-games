/* Mud, Steel & Glory: the rig dashboard, drawn from scratch as one instrument cluster that every
   rig shares (owner, 2026-12-05: no photos with controls pasted on top). Action LEDs, 4x4/LOW
   indicators, damage readout, tire-pressure gauge with a draggable needle, transfer-case gate
   with a grabbable knob, guarded locker/sway toggles, terrain-response keys. Sounds are
   synthesised (WebAudio). MSGDash.create(onAction) -> { el, update(game, player) } */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var W = 900, H = 684;
  var GATE = [[101,134],[101,276],[205,276],[205,408]];
  var DETENT = { "2H":0, "4H":0, "4L":1 };
  var SWITCHES = [{id:"front",x:463,label:"Front"},{id:"rear",x:635,label:"Rear"},{id:"sway",x:807,label:"Sway"}];
  var TIRE_ANG = { L: -52, M: 0, H: 52 };
  var motionQuery = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = !!(motionQuery && motionQuery.matches);
  root.addEventListener && root.addEventListener("msg-motion", function () { reduced = !!root.MSG_REDUCED; });
  // The device's Reduce Motion switched mid-game: follow it now (the game's own Calm setting still counts).
  if (motionQuery && motionQuery.addEventListener) motionQuery.addEventListener("change", function () {
    reduced = motionQuery.matches || !!(root.document && root.document.body && root.document.body.classList.contains("reduce-motion"));
  });

  // ---------- sound ----------
  var ac = null;
  function muted() { try { return localStorage.getItem("msg-mute") === "1"; } catch (e) { return false; } }
  function ctx() {
    if (muted()) return null;
    if (!ac) { var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; try { ac = new C(); } catch (e) { return null; } }
    if (ac.state === "suspended") ac.resume().catch(function () {});
    return ac;
  }
  function noise(a, dur) {
    var b = a.createBuffer(1, Math.max(1, a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource(); s.buffer = b; return s;
  }
  // one master volume for every sound (Settings slider, msg-vol 0-100)
  var master = null;
  function out(a) {
    if (!master || master.context !== a) { master = a.createGain(); master.connect(a.destination); }
    var v = 80; try { var s = localStorage.getItem("msg-vol"); if (s != null && s !== "") v = +s; } catch (e) { /* ignore */ }
    master.gain.value = Math.max(0, Math.min(1, v / 100));
    return master;
  }
  function env(a, node, t0, peak, dur) {
    var gn = a.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); node.connect(gn); gn.connect(out(a)); return gn;
  }
  // a slower swell for engines and long textures
  function swell(a, node, t0, peak, rise, dur) {
    var gn = a.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(peak, t0 + rise);
    gn.gain.setValueAtTime(peak, t0 + dur * 0.6); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); node.connect(gn); gn.connect(out(a)); return gn;
  }
  // engine voices by rig: electric whine, big V8 rumble, small four-cylinder buzz
  var EV = { "gmc-hummer-ev": 1, "rivian-r1t": 1, "cybertruck": 1 };
  var BIG = { "chevy-k5": 38, "humvee": 36, "ford-bronco": 44, "toyota-trd-pro": 44, "mercedes-g-class": 42, "lexus-gx": 46, "toyota-older": 40, "defender-new": 46 };
  var SMALL = { "suzuki-jimny": 78, "willys-mb": 62, "toyota-fj40": 52, "defender-classic": 54, "jeep-wrangler-jl": 50 };
  // A sharp edge hitting the tray followed by its lower, damped resonance.
  // Each call is made by the throw at contact, with less energy on each bounce.
  function strike(note, level, offset) {
    var a = ctx(); if (!a) return;
    var t = a.currentTime + (offset || 0);
    var tap = noise(a, .032), filter = a.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = note * 4.6;
    tap.connect(filter); env(a, filter, t, .24 * level, .03); tap.start(t);
    var wood = a.createOscillator();
    wood.frequency.setValueAtTime(note,t);
    wood.frequency.exponentialRampToValueAtTime(note * .72,t+.043);
    env(a,wood,t,.115 * level,.065); wood.start(t); wood.stop(t+.07);
  }
  var sfx = {
    impact: function (sides, energy) { strike(640 - 13 * sides, energy); },
    pick: function () { strike(870, .7); },
    sway: function () { strike(310, 1); strike(210, .65, .065); },
    startup: function (rig) {
      if (!EV[rig]) { strike(240, .9); strike(150, .55, .07); }
      sfx.engine(rig, .72);
    },
    clunk: function () { // transfer case dropping into a detent
      var a = ctx(); if (!a) return; var t = a.currentTime;
      var o = a.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      env(a, o, t, 0.55, 0.16); o.start(t); o.stop(t + 0.2);
      var n = noise(a, 0.06), f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; n.connect(f); env(a, f, t, 0.25, 0.05); n.start(t);
    },
    click: function () { // rocker switch
      var a = ctx(); if (!a) return; var t = a.currentTime;
      var n = noise(a, 0.03), f = a.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2500; n.connect(f); env(a, f, t, 0.35, 0.025); n.start(t);
    },
    relay: function () { // locker engaging: solenoid clack + air
      sfx.click(); strike(245, .85, .085); var a = ctx(); if (!a) return; var t = a.currentTime + 0.09;
      var o = a.createOscillator(); o.type = "square"; o.frequency.value = 70; env(a, o, t, 0.12, 0.08); o.start(t); o.stop(t + 0.1);
    },
    hiss: function (up) { // airing down / up
      var a = ctx(); if (!a) return; var t = a.currentTime;
      var n = noise(a, 0.5), f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.8;
      f.frequency.setValueAtTime(up ? 2500 : 5200, t); f.frequency.linearRampToValueAtTime(up ? 5200 : 2200, t + 0.45);
      n.connect(f); env(a, f, t, 0.22, 0.45); n.start(t);
    },
    chime: function () { // stage cleared: two soft rising notes
      var a = ctx(); if (!a) return; var t = a.currentTime;
      [523, 784].forEach(function (f, i) { var o = a.createOscillator(); o.type = "triangle"; o.frequency.value = f; env(a, o, t + i * 0.09, 0.14, 0.32); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.35); });
    },
    crunch: function () { // failed: low thud and gravel
      var a = ctx(); if (!a) return; var t = a.currentTime;
      var o = a.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.25); env(a, o, t, 0.5, 0.3); o.start(t); o.stop(t + 0.32);
      var n = noise(a, 0.35), f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900; n.connect(f); env(a, f, t + 0.02, 0.3, 0.32); n.start(t);
    },
    engine: function (rig, dur) { // a drive: the rig revs up and settles
      var a = ctx(); if (!a) return; var t = a.currentTime, d = dur || 0.9;
      if (EV[rig]) {
        var w = a.createOscillator(); w.type = "sine"; w.frequency.setValueAtTime(260, t); w.frequency.exponentialRampToValueAtTime(820, t + d * 0.55); w.frequency.exponentialRampToValueAtTime(520, t + d);
        swell(a, w, t, 0.07, 0.12, d); w.start(t); w.stop(t + d + 0.05);
        var hn = noise(a, d), hf = a.createBiquadFilter(); hf.type = "bandpass"; hf.frequency.value = 900; hf.Q.value = 0.7; hn.connect(hf); swell(a, hf, t, 0.05, 0.2, d); hn.start(t);
        return;
      }
      var base = BIG[rig] || SMALL[rig] || 50;
      var o = a.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 2.3, t + d * 0.45); o.frequency.exponentialRampToValueAtTime(base * 1.4, t + d);
      var lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(380, t); lp.frequency.linearRampToValueAtTime(900, t + d * 0.45); lp.frequency.linearRampToValueAtTime(500, t + d);
      var lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = base / 2.2; lg.gain.value = base * 0.18; lfo.connect(lg); lg.connect(o.frequency); // cylinder lope
      o.connect(lp); swell(a, lp, t, BIG[rig] ? 0.22 : 0.16, 0.1, d);
      o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    },
    terrain: function (code) { // the ground answering a stage: mud squelch, rock crack, splash, sand hiss, snow crunch
      var a = ctx(); if (!a) return; var t = a.currentTime, n, f, o;
      if (code === "M") {
        o = a.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.18); env(a, o, t, 0.3, 0.22); o.start(t); o.stop(t + 0.25);
        n = noise(a, 0.3); f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.25); n.connect(f); env(a, f, t + 0.03, 0.25, 0.28); n.start(t);
      } else if (code === "R") {
        [0, 0.07, 0.16].forEach(function (dt, i) { var k = noise(a, 0.05), kf = a.createBiquadFilter(); kf.type = "bandpass"; kf.frequency.value = 1400 - i * 300; kf.Q.value = 2; k.connect(kf); env(a, kf, t + dt, 0.4, 0.05); k.start(t + dt); });
      } else if (code === "W") {
        n = noise(a, 0.6); f = a.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.6; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.08); f.frequency.exponentialRampToValueAtTime(900, t + 0.5); n.connect(f); swell(a, f, t, 0.3, 0.02, 0.55); n.start(t);
      } else if (code === "S") {
        n = noise(a, 0.5); f = a.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 3800; n.connect(f); swell(a, f, t, 0.12, 0.08, 0.5); n.start(t);
      } else if (code === "N") {
        [0, 0.09, 0.19, 0.3].forEach(function (dt) { var k = noise(a, 0.07), kf = a.createBiquadFilter(); kf.type = "bandpass"; kf.frequency.value = 2400; kf.Q.value = 1.2; k.connect(kf); env(a, kf, t + dt, 0.18, 0.07); k.start(t + dt); });
      }
    },
    tick: function () { var a = ctx(); if (!a) return; var t = a.currentTime; var o = a.createOscillator(); o.frequency.value = 1400; env(a, o, t, 0.08, 0.03); o.start(t); o.stop(t + 0.04); }
  };
  function noBuzz() { try { return localStorage.getItem("msg-nobuzz") === "1"; } catch (e) { return false; } }
  function buzz(ms) { if (navigator.vibrate && !noBuzz() && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } }

  // ---------- helpers ----------
  function s(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function txt(parent, x, y, str, cls, extra) { var t = s("text", Object.assign({ x: x, y: y, class: cls }, extra || {}), parent); t.textContent = str; return t; }
  function svgPoint(svg, e) {
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  function polar(cx, cy, r, deg) { var a = (deg - 90) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }
  function arc(cx, cy, r, a0, a1) { var p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1); return "M" + p0[0] + " " + p0[1] + " A" + r + " " + r + " 0 " + (a1 - a0 > 180 ? 1 : 0) + " 1 " + p1[0] + " " + p1[1]; }
  // gate geometry
  var segLen = [], gateLen = 0;
  for (var i = 1; i < GATE.length; i++) { var l = Math.hypot(GATE[i][0] - GATE[i - 1][0], GATE[i][1] - GATE[i - 1][1]); segLen.push(l); gateLen += l; }
  DETENT["4H"] = (segLen[0] + segLen[1]) / gateLen;
  function gateAt(t) {
    var d = t * gateLen;
    for (var i = 0; i < segLen.length; i++) {
      if (d <= segLen[i] || i === segLen.length - 1) {
        var k = Math.max(0, Math.min(1, d / segLen[i]));
        return [GATE[i][0] + (GATE[i + 1][0] - GATE[i][0]) * k, GATE[i][1] + (GATE[i + 1][1] - GATE[i][1]) * k];
      }
      d -= segLen[i];
    }
    return GATE[GATE.length - 1];
  }
  function gateProject(x, y) {
    var best = 0, bd = 1e9, acc = 0;
    for (var i = 0; i < segLen.length; i++) {
      var ax = GATE[i][0], ay = GATE[i][1], bx = GATE[i + 1][0], by = GATE[i + 1][1];
      var dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      var px = ax + dx * k, py = ay + dy * k, dd = Math.hypot(x - px, y - py);
      if (dd < bd) { bd = dd; best = (acc + k * segLen[i]) / gateLen; }
      acc += segLen[i];
    }
    return best;
  }
  DETENT["4H"] = (segLen[0] + segLen[1]) / gateLen; // 4H sits at the corner of the dog-leg
  function nearestDetent(t) { var b = "2H", bd = 9; for (var k in DETENT) { var d = Math.abs(DETENT[k] - t); if (d < bd) { bd = d; b = k; } } return b; }

  // terrain icons (line art, 40x40 box centred on 0,0)
  var ICON = {
    auto: '<path class="ic" d="M-17 7V-4L-12-6 -9-14H9L12-6 17-4V7ZM-12-6H12M-13 7v5h4V7M9 7v5h4V7M-11 1h2M9 1h2M-4-2v5M0-2v5M4-2v5"/>',
    slippery: '<path d="M0 -16 V16 M-14 -8 L14 8 M-14 8 L14 -8 M-4 -13 L0 -9 L4 -13 M-4 13 L0 9 L4 13" class="ic"/>',
    mud: '<path class="ic" d="M-16 11Q-12 0-1-10M-8 12L5-10M1 12L10-10M10 12L16-10M-14 5l4 2M-10-1l4 2M-5-7l4 2M6 7l6 2M9 0l6 1M12-6l4 1"/>',
    sand: '<path class="ic" d="M-18 2Q-10 1-2-6T18 2M-14 9h.1M-8 6h.1M-1 9h.1M5 5h.1M12 8h.1"/>',
    rock: '<path class="ic" d="M-18 11l3-9 7-2 6 6 1 5ZM-8 0l3-9 8-3 7 6-1 5M0 10l6-10 8-1 4 11Z"/>'
  };

  function create(onAction) {
    var wrap = document.createElement("div");
    wrap.className = "dash";
    var svg = s("svg", { class: "dash-svg", viewBox: "0 0 " + W + " " + H, preserveAspectRatio:"none", role: "group", "aria-label": "Rig dashboard" });
    wrap.appendChild(svg);
    var defs = s("defs", {}, svg);
    defs.innerHTML =
      '<radialGradient id="dg-screw" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#f7edcd"/><stop offset=".5" stop-color="#898879"/><stop offset="1" stop-color="#383a32"/></radialGradient>';
    // The plate, knob and rocker caps share a light source at the upper left.
    function gradient(id, colors, horizontal) {
      var grad = s("linearGradient", { id: id, x2: horizontal ? "100%" : "0%", y2: horizontal ? "0%" : "100%" }, defs);
      colors.forEach(function (c, i) { s("stop", { offset: i / (colors.length - 1), "stop-color": "var(--" + c + ")" }, grad); });
    }
    gradient("dg-steel", ["edge", "panel-2", "ivory", "panel", "edge"], true);
    gradient("dg-bezel", ["steel", "white", "steel-light", "steel", "white", "steel"], true);
    gradient("dg-knob", ["lamp-hi", "sign-amber", "amber"]);
    gradient("dg-rocker", ["park-hi", "park", "park-deep"]);
    gradient("dg-well", ["park-hi", "park", "park-deep", "pine"]);
    gradient("dg-key", ["ivory", "panel", "panel-2"]);
    var grain = s("pattern", { id:"dg-brush", width:90, height:11, patternUnits:"userSpaceOnUse" }, defs);
    s("path",{d:"M0 1h90M0 6h42m8 0h40M10 9h75",stroke:"var(--mud)",opacity:.09},grain);
    s("path",{d:"M0 3h90M20 7h70",stroke:"var(--white)",opacity:.6},grain);
    function rect(g,x,y,w,h,r,cls,fill) {
      return s("rect",{x:x,y:y,width:w,height:h,rx:r,class:cls,fill:fill || "none"},g);
    }
    function pin(parent, x, y) {
      var bolt = s("g", { class:"screw", transform:"translate(" + x + " " + y + ")" }, parent);
      s("circle", { r:9, fill:"url(#dg-screw)", stroke:"#554e40", "stroke-width":1.4 }, bolt);
      s("path", { d:"M-5 2.5L5 -2.5", stroke:"#33362f", "stroke-width":3 }, bolt);
    }
    function line(g,d,cls) { return s("path",{d:d,class:cls,fill:"none"},g); }
    var center = {"text-anchor":"middle"}, end = {"text-anchor":"end"};
    var rings = { tc:{}, tire:{}, sw:{}, mode:{} };
    var head = document.createElement("div");
    head.className = "rig-head";
    head.innerHTML = '<strong>Rig setup</strong><span class="dash-lamps"></span><b></b>';
    wrap.insertBefore(head, svg);
    var lampBar = head.querySelector(".dash-lamps"), lamps = [];
    lampBar.setAttribute("role", "img"); // a plain span's label isn't read: this makes "4 of 6 actions left" heard
    // 8 lamps (2H's 6 plus a V8 Swap); more are added when a turn holds more actions (2H with both V8 Swaps: 10).
    function addLamps(n) {
      while (lamps.length < n) {
        var lamp = document.createElement("i");
        lamp.className = "lamp-bulb lamp-glow";
        lampBar.appendChild(lamp); lamps.push({g:lamp});
      }
    }
    addLamps(8);
    var panorama = document.createElement("div");
    panorama.className = "rig-view dash-art";
    panorama.setAttribute("aria-hidden","true");
    wrap.insertBefore(panorama,svg);
    line(svg,"M356 10V476 M376 270H894 M6 498H894","dash-rule");
    var tc = s("g",{class:"tcase"},svg);
    txt(tc,14,40,"Transfer case","cap cap-tight");
    rect(tc,10,68,320,412,25,"tc-base fascia-base","var(--edge-hi)");
    rect(tc,10,61,320,412,25,"tc-plate fascia","url(#dg-steel)");
    rect(tc,14,65,312,404,22,"tc-grain fascia-light","url(#dg-brush)");
    rect(tc,21,72,298,390,17,"plate-seam");
    [[39,91],[301,91],[39,443],[301,443]].forEach(function(p) { pin(tc,p[0],p[1]); });
    var slot = "M101 134V261Q101 276 116 276H190Q205 276 205 291V408";
    line(tc,slot,"tc-chamfer inset"); line(tc,slot,"tc-slot inset-shade"); line(tc,slot,"tc-slot-in");
    var detentMarks = {}, detentLbl = {};
    var stops = { "2H":235, "4H":276, "4L":100 };
    // Fixed witness marks on the plate stay visible while the knob moves.
    line(tc,"M135 134H185 M205 244V228 M172 408H149","tc-guide");
    [[101,134],[205,276],[205,408]].forEach(function (p) {
      s("circle", {cx:p[0],cy:p[1],r:20,fill:"#101b17"}, tc);
      s("circle", {cx:p[0],cy:p[1],r:9,fill:"#d8b77e"}, tc);
    });
    Object.keys(DETENT).forEach(function(k) {
      var p=gateAt(DETENT[k]);
      detentMarks[k]=rect(tc,16,p[1]-65,308,130,12,"tc-detent","var(--clear)");
      detentLbl[k]=txt(tc,stops[k],p[1]+(k==="4H"?-44:11),k,"tc-lbl ind ind-txt"+(k==="4H"?" four-lamp four-glow":k==="4L"?" low-lamp low-glow":""),center);
      rings.tc[k]=s("circle",{cx:p[0],cy:p[1],r:46,class:"goal-ring"},tc);
    });
    var knob = s("g",{class:"tc-knob",tabindex:0,role:"slider","aria-label":"Transfer case","aria-valuemin":0,"aria-valuemax":2},tc);
    rect(knob,-65,-65,130,130,20,"tc-grab","var(--clear)");
    s("ellipse",{cx:7,cy:17,rx:61,ry:57,class:"tc-shadow"},knob);
    s("circle",{cy:9,r:58,fill:"url(#dg-well)",class:"tc-collar bezel-drop"},knob);
    for(var j=-48;j<=48;j+=6) {
      var y=Math.sqrt(58*58-j*j);
      line(knob,"M"+j+" "+(y-3)+"v11","tc-rib");
    }
    s("circle",{r:56,fill:"url(#dg-bezel)",class:"tc-ball bezel"},knob);
    s("circle",{r:48,fill:"#132721",class:"tc-shine bezel-in"},knob);
    s("circle",{r:39,fill:"url(#dg-knob)",stroke:"#714b24","stroke-width":2},knob);
    s("circle",{r:48,class:"bezel-ring",fill:"none",stroke:"var(--steel)"},knob);
    line(knob,"M-14 -24H14M-14 24H14","tc-grip glare");
    var knobTxt=txt(knob,0,11,"2H","tc-knob-txt",center);

    var GX=635,GY=168,GR=99;
    var gauge=s("g",{class:"gauge",tabindex:0,role:"slider","aria-label":"Tire pressure","aria-valuemin":1,"aria-valuemax":3},svg);
    txt(svg,384,40,"Tire pressure","cap");
    rect(gauge,381,51,508,132,19,"g-shell","url(#dg-steel)");
    rect(gauge,386,56,498,122,15,"g-dial","#172f29");
    rect(gauge,391,61,488,112,12,"g-seam");
    // A recessed three-zone instrument with an amber pointer and bolted rim.
    ["l","m","h"].forEach(function(z,i) {
      line(gauge,arc(GX,GY,GR,i*60-88,i*60-32),"zone g-plate-zone zone-"+z);
    });
    for (var tick=-8;tick<=8;tick++) {
      var major=tick%4===0, a=tick*10;
      line(gauge,"M"+polar(GX,GY,88,a).join(" ")+"L"+polar(GX,GY,major?73:80,a).join(" "),major?"g-major":"g-minor");
    }
    line(gauge,"M500 79V154M770 79V154","g-divider");
    line(gauge,"M412 92C421 110 396 123 416 143H472C492 123 467 110 476 92M444 89V115M444 129v1M426 144v5M438 144v5M450 144v5M462 144v5","g-cap");
    var d4s=txt(gauge,824,129,"","g-read",center);
    var needle=s("g",{class:"needle",style:"transform-origin:"+GX+"px "+GY+"px"},gauge);
    s("path",{d:"M625 168L632 66L638 66L645 168Z",class:"needle-arm"},needle);
    s("circle",{cx:GX,cy:GY,r:15,fill:"url(#dg-bezel)",stroke:"#101911","stroke-width":3},gauge);
    s("circle",{cx:GX,cy:GY,r:8,fill:"url(#dg-screw)"},gauge);
    rect(gauge,381,51,508,124,16,"g-track","var(--clear)");
    var tireLbl={},tirePlate={},tireRow=s("g",{class:"g-row","aria-hidden":"true"},svg);
    [["L","Low"],["M","Med"],["H","High"]].forEach(function(d,i){
      var k=d[0], x=461+i*172, pg=s("g",{class:"g-plate","data-tire":k},tireRow);
      tirePlate[k]=pg;
      rect(pg,x-80,199,160,61,11,"g-base","var(--edge-hi)");
      rect(pg,x-80,190,160,63,11,"g-plate-bg","url(#dg-key)");
      tireLbl[k]=txt(pg,x,234,d[1],"g-lbl",center);
      rect(pg,x-86,175,172,122,0,"g-hit","var(--clear)");
      rings.tire[k]=rect(pg,x-81,191,162,68,10,"goal-ring");
      pg.addEventListener("click",function(){ if(st.p && st.p.tire!==k) fire({type:"tire",to:k},pg); });
    });
    var panel=s("g",{class:"dash-switches"},svg);
    txt(panel,381,311,"Axle controls","cap");
    var needs4=s("g",{class:"sw-needs-g"},panel);
    txt(needs4,891,310,"Needs 4H or 4L","sw-needs sw-needs-plate",end);
    rect(panel,375,326,520,158,21,"sw-bank","var(--mud-dark)");
    var sw={};
    SWITCHES.forEach(function(d){
      var g=s("g",{class:"sw",tabindex:0,role:"switch","aria-label":d.id==="sway"?"Sway bar disconnect":d.label+" locker",transform:"translate("+d.x+",0)"},panel);
      rect(g,-84,330,168,148,16,"sw-well","#14251f");
      var capFace = s("g",{class:"sw-face"},g);
      rect(capFace,-79,332,158,136,13,"sw-bevel","url(#dg-rocker)");
      rect(capFace,-80,334,160,138,14,"sw-rim");
      var ledGlow=rect(capFace,-26,341,52,12,6,"sw-ledglow","var(--pine)");
      var led=rect(capFace,-23,343,46,8,4,"sw-led","var(--well)");
      var lever=s("g",{class:"sw-lever"},capFace);
      line(lever,"M-34 364v21M34 364v21","sw-bat");
      if (d.id === "sway") {
        line(lever,"M-34 374H-2","sw-bat sway-left");
        line(lever,"M34 374H2","sw-bat sway-right");
      } else {
        line(lever,"M-34 374H-12M12 374H34","sw-bat");
        line(lever,"M-12 374a12 12 0 1 0 24 0a12 12 0 1 0 -24 0","sw-pivot");
        line(lever,"M-5 369l10 10M-5 379l10 -10","sw-pivot sw-cross");
      }
      txt(capFace,0,415,d.label,"sw-lbl",center);
      var state=txt(capFace,0,445,"","sw-state",center);
      var guard=line(capFace,"M-43 456H43M-43 462H43","sw-guard");
      rings.sw[d.id]=rect(g,-80,334,160,140,16,"goal-ring");
      g.addEventListener("click", function () { if (!g.classList.contains("locked")) fire(d.id === "sway" ? { type: "sway" } : { type: "locker", which: d.id }, g); else { buzz(30); g.animate && !reduced && g.animate([{ transform: "translate(" + (d.x - 4) + "px,0)" }, { transform: "translate(" + (d.x + 4) + "px,0)" }, { transform: "translate(" + d.x + "px,0)" }], { duration: 220 }); } });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); } });
      sw[d.id] = { g: g, led: led, ledGlow: ledGlow, lever: lever, guard: guard, state: state };
    });
    var terr=s("g",{class:"terrain",role:"radiogroup","aria-label":"Terrain response"},svg);
    txt(terr,12,541,"Terrain response","cap");
    var nomatch=txt(terr,888,540,"","terr-note",end);
    var modeHits={},modeG={};
    // Reuse the atlas paintings for the five response keys.
    var prints = {auto:"t5", slippery:"t9", mud:"t28", sand:"t17", rock:"t36"};
    root.MSGData.MODES.forEach(function(mode,i) {
      var m = mode.id;
      var g=s("g",{class:"terr-btn",transform:"translate("+(90+i*180)+",618)"},terr);
      rect(g,-87,-58,174,122,14,"terr-well","var(--edge-hi)");
      var key = s("g",{class:"terr-face"},g);
      rect(key,-86,-59,172,116,13,"terr-key","var(--ivory)");
      var clip = s("clipPath",{id:"dash-"+m},defs);
      rect(clip,-84,-57,168,112,11,"terr-clip","white");
      var image = root.MSGData.trails.find(function (tr) { return tr.id === prints[m]; });
      s("image",{href:image.art,x:-84,y:-57,width:168,height:66,preserveAspectRatio:"xMidYMid slice","clip-path":"url(#dash-"+m+")"},key);
      s("circle",{cx:0,cy:-23,r:28,fill:"var(--ivory)",stroke:"var(--park)","stroke-width":3},key);
      var ic=s("g",{class:"terr-ic",transform:"translate(0,-23) scale(1.18)"},key);
      ic.innerHTML=ICON[m];
      txt(key,0,40,mode.name,"terr-lbl",center);
      rect(key,-51,50,102,7,3,"terr-glow","var(--sign-amber)");
      var h=rect(g,-90,-66,180,132,0,"terr-hit","var(--clear)");
      // Named as the key reads ("Slippery", not "slippery mode"); the group names "Terrain response".
      Object.entries({tabindex:i?-1:0,role:"radio","aria-label":mode.name}).forEach(function(a){h.setAttribute(a[0],a[1]);});
      h.addEventListener("click",function(){ if (st.p.mode !== m) fire({type:"mode",to:m},g); });
      h.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (m !== st.p.mode) fire({type:"mode",to:m},g);
          return;
        }
        // One Tab stop for the five keys; the arrows move between them. A switch costs an action,
        // so the arrows only move focus and Enter or Space picks, unlike a free radio group.
        var ids = root.MSGData.MODES.map(function (x) { return x.id; }), k = ids.indexOf(m), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        var to = step ? (k + step + ids.length) % ids.length : e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : -1;
        if (to < 0) return;
        e.preventDefault();
        ids.forEach(function (id, j) { modeHits[id].setAttribute("tabindex", j === to ? 0 : -1); });
        modeHits[ids[to]].focus();
      });
      rings.mode[m]=rect(g,-84,-55,168,114,10,"goal-ring");
      modeHits[m]=h; modeG[m]=g;
    });
    var cap = document.createElement("div"); cap.className = "dash-pool"; wrap.appendChild(cap);
    var dmg=document.createElement("span"); dmg.className="dash-dmg lcd dmg-glow";
    dmg.innerHTML='<span class="lcd-cap glare lcd-glare">Damage</span> <b class="lcd-num"></b>';
    var dmgNum=dmg.querySelector("b"); cap.appendChild(dmg);
    var capTc = document.createElement("span"); capTc.className = "dash-tcnote"; cap.appendChild(capTc);
    var capDice = document.createElement("span"); capDice.className = "dash-dice"; cap.appendChild(capDice);
    var capGoal = document.createElement("span"); capGoal.className = "dash-goalnote"; cap.prepend(capGoal);

    // ----- state + interactions -----
    var st = { p: null, g: null, tcT: 0, dragging: false };
    var api = { el: wrap, update: update, setGoal: function (goal) { st.goal = goal || null; if (st.p) update(st.g, st.p); } };

    function fire(a, node) {
      if (!st.p) return;
      var previous = st.p.tire;
      var res = onAction(a);
      if (res && res.ok) {
        if (a.type === "locker") sfx.relay(); else if (a.type === "sway") sfx.sway();
        else if (a.type === "mode") sfx.tick(); else if (a.type === "tire") { sfx.hiss("LMH".indexOf(a.to) > "LMH".indexOf(previous)); wrap.classList.remove("airing"); void wrap.offsetWidth; wrap.classList.add("airing"); }
        buzz(({ locker: [10, 70, 16], sway: [12, 48, 8], mode: 6, tire: 12 })[a.type] || 10);
      }
      return res;
    }

    // Use distance along the slot for every frame, including tap and keyboard shifts.
    var slide = 0, position = 0;
    function placeKnob(t) { position = t; var p = gateAt(t); knob.style.transform = "translate(" + p[0] + "px," + p[1] + "px)"; }

    function settle(to, instant) {
      var from = position, target = DETENT[to], delta = target - from;
      st.tcT = target;
      knobTxt.textContent = to;
      cancelAnimationFrame(slide);
      if (instant || reduced || Math.abs(delta) < .002) { placeKnob(target); return; }
      var start = performance.now(), duration = 125 + 255 * Math.abs(delta);
      function move(now) {
        var t = reduced ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
        placeKnob(from + delta * t * t * (3 - 2 * t));
        if (t < 1) slide = requestAnimationFrame(move);
      }
      slide = requestAnimationFrame(move);
    }
    // Capture only the grip. A canceled drag must never spend an action.
    knob.addEventListener("pointerdown", function (e) {
      if (!st.p || !e.isPrimary || e.button !== 0 || gDrag) return;
      cancelAnimationFrame(slide);
      st.tcT = position;
      st.moved = false;
      st.pointer = e.pointerId;
      st.dragging = true; knob.setPointerCapture(e.pointerId); wrap.classList.add("dragging"); e.preventDefault();
    });
    knob.addEventListener("pointermove", function (e) {
      if (!st.dragging || e.pointerId !== st.pointer) return;
      st.moved = true;
      var pt = svgPoint(svg, e), t = gateProject(pt.x, pt.y);
      var k = nearestDetent(t); if (Math.abs(DETENT[k] - t) < 0.06) t = DETENT[k] + (t - DETENT[k]) * 0.35; // detents pull the knob in
      if (nearestDetent(st.tcT) !== k) sfx.tick();
      st.tcT = t; placeKnob(t);
      knobTxt.textContent = k;
      previewShift(k);
    });
    function endDrag(e) {
      if (!st.dragging || e.pointerId !== st.pointer) return;
      st.dragging = false; wrap.classList.remove("dragging");
      var to = nearestDetent(st.tcT);
      clearPreview();
      if (e.type === "pointerup" && to !== st.p.tc && st.moved) shiftTo(to);
      else settle(st.p.tc);
    }
    knob.addEventListener("pointerup", endDrag);
    knob.addEventListener("pointercancel", endDrag);
    knob.addEventListener("lostpointercapture", endDrag);
    Object.keys(detentMarks).forEach(function (k) {
      detentMarks[k].addEventListener("click", function () { if (st.p && k !== st.p.tc) shiftTo(k); });
    });
    knob.addEventListener("keydown", function (e) {
      var order = ["2H", "4H", "4L"], i = order.indexOf(st.p.tc);
      if ((e.key === "ArrowDown" || e.key === "ArrowRight") && i < 2) { e.preventDefault(); shiftTo(order[i + 1]); }
      if ((e.key === "ArrowUp" || e.key === "ArrowLeft") && i > 0) { e.preventDefault(); shiftTo(order[i - 1]); }
    });
    function shiftTo(to) {
      var res = onAction({ type: "shift", to: to });
      if (res && res.ok) { sfx.clunk(); buzz([9, 32, 22]); }
      if (!res || !res.ok || st.p.tc !== to) settle(st.p.tc);
    }
    function previewShift(to) {
      var lim = { "2H": 6, "4H": 4, "4L": 2 }[to] + (st.g.t ? st.g.t.bonus : 0);
      var used = st.g.t ? st.g.t.used + (to !== st.p.tc ? window.MSGEngine.shiftCost(st.p, to) : 0) : 0;
      wrap.classList.toggle("warn-end", to !== st.p.tc && used >= lim && !st.g.attempt && shiftEndsTurn(to));
      lamps.forEach(function (l, i) { l.g.classList.toggle("preview-off", i >= lim); });
      capTc.textContent = tcNote(to, st.p);
    }
    // The amber "this ends your turn" lamps only when the engine would end it: not for a shift it refuses,
    // nor while the turn waits for a trapped driver's free obstacle attempt or Gas Cans moves (engine owed()).
    var endsMemo = {};
    function shiftEndsTurn(to) {
      var g = st.g, E = window.MSGEngine;
      if (!g || !g.t || g.players[g.turn] !== st.p) return false;
      var key = to + "|" + g.t.used + "|" + g.t.bonus + "|" + st.p.tc + (st.p.front ? 1 : 0) + (st.p.rear ? 1 : 0) + (st.p.mustClear ? 1 : 0) + (g.t.obstacleFailed ? 1 : 0) + g.t.freeMoves + Object.keys(g.t.fx).join() + "|" + g.round + "|" + g.turn;
      if (!(key in endsMemo)) {
        var r = E.apply(JSON.parse(JSON.stringify(g)), { type: "shift", to: to });
        endsMemo = {}; endsMemo[key] = !!(r.ok && r.events.some(function (e) { return e.type === "endTurn"; }));
      }
      return endsMemo[key];
    }
    function clearPreview() { wrap.classList.remove("warn-end"); lamps.forEach(function (l) { l.g.classList.remove("preview-off"); }); if (st.p) capTc.textContent = tcNote(st.p.tc, st.p); }
    // the caption's first line: what this transfer case gives, and what the switches add (chunk 99)
    function tcNote(tc, p) {
      var tcv = window.MSGData.TC[tc], four = tc !== "2H", lk = (four && p.front ? 1 : 0) + (four && p.rear ? 1 : 0);
      // This turn's gear counts too, as the engine does (limit: V8 Swap's actions; rerollAllowance: Re-Gear Kit +2).
      var t = st.g && st.g.t && st.g.players[st.g.turn] === p ? st.g.t : null;
      var acts = tcv.actions + (t ? t.bonus : 0), rr = tcv.rerolls + (t && t.fx["re-gear-kit"] ? 2 : 0);
      return tc + ": " + acts + " actions · " + (rr ? rr + " reroll" + (rr === 1 ? "" : "s") + "/stage" : "no rerolls") + (lk ? " · lockers +" + (lk > 1 ? "2×" : "") + "d20" : "") + (four && p.sway ? " · sway free" : "");
    }

    // tire gauge: drag the needle or tap a label
    function gaugeAngle(e) { var pt = svgPoint(svg, e); return Math.atan2(pt.x - GX, GY - pt.y) * 180 / Math.PI; }
    function nearestTire(a) { var b = "M", bd = 999; for (var k in TIRE_ANG) { var d = Math.abs(TIRE_ANG[k] - a); if (d < bd) { bd = d; b = k; } } return b; }
    var gDrag = false, gaugePointer;
    gauge.addEventListener("pointerdown", function (e) {
      if (!st.p || !e.isPrimary || e.button !== 0 || st.dragging) return;
      gaugePointer = e.pointerId;
      gDrag = true;
      gauge.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    gauge.addEventListener("pointermove", function (e) {
      if (!gDrag || e.pointerId !== gaugePointer) return;
      var a = Math.max(-70, Math.min(70, gaugeAngle(e)));
      needle.style.transition = "none"; needle.style.transform = "rotate(" + a + "deg)";
    });
    function releaseGauge(e) {
      if (!gDrag || e.pointerId !== gaugePointer) return;
      gDrag = false; needle.style.transition = "";
      var to = nearestTire(Math.max(-70, Math.min(70, gaugeAngle(e))));
      if (e.type === "pointerup" && to !== st.p.tire) fire({ type: "tire", to: to });
      needle.style.transform = "rotate(" + TIRE_ANG[st.p.tire] + "deg)";
    }
    gauge.addEventListener("pointerup", releaseGauge);
    gauge.addEventListener("pointercancel", releaseGauge);
    gauge.addEventListener("lostpointercapture", releaseGauge);
    gauge.addEventListener("keydown", function (e) {
      var order = ["L", "M", "H"], i = order.indexOf(st.p.tire);
      if ((e.key === "ArrowRight" || e.key === "ArrowUp") && i < 2) { e.preventDefault(); fire({ type: "tire", to: order[i + 1] }); }
      if ((e.key === "ArrowLeft" || e.key === "ArrowDown") && i > 0) { e.preventDefault(); fire({ type: "tire", to: order[i - 1] }); }
    });

    function update(game, p) {
      var changedDriver = !st.p || st.p.id !== p.id;
      if (changedDriver) {
        st.dragging = gDrag = false;
        wrap.classList.remove("dragging", "warn-end");
        clearPreview();
        needle.style.transition = "";
      }
      st.g = game; st.p = p;
      var four = p.tc !== "2H";
      var lim = game.t ? window.MSGEngine.limit(game) : 6, left = game.t ? window.MSGEngine.left(game) : 0;
      addLamps(lim);
      lamps.forEach(function (l, i) {
        l.g.style.display = i < Math.max(6, lim) ? "" : "none";
        l.g.classList.toggle("on", i < left);
        l.g.classList.toggle("gone", i >= lim);
      });
      // Gas Cans moves still to use keep the turn open at 0 actions (engine owed()): say so, not just "0 actions".
      // A rig held at an obstacle can't use them until it's cleared (the turn then waits for the attempt).
      var free = game.t && game.t.fx && game.t.fx["gas-cans"] && !p.mustClear ? Math.max(0, 3 - game.t.freeMoves) : 0;
      var freeText = free + (free === 1 ? " free move" : " free moves");
      lampBar.setAttribute("aria-label", left + " of " + lim + " actions left" + (free ? ", plus " + freeText : ""));
      head.querySelector("b").textContent = !left && free ? freeText : left + (left === 1 ? " action" : " actions");
      dmgNum.textContent = String(p.damage);
      dmg.classList.toggle("hot", p.damage > 0);
      SWITCHES.forEach(function (d) {
        var on = d.id === "sway" ? p.sway : p[d.id], o = sw[d.id];
        o.g.classList.toggle("on", !!on); o.g.classList.toggle("locked", !four);
        o.g.setAttribute("aria-checked", String(!!on)); o.g.setAttribute("aria-disabled", String(!four));
        o.state.textContent = !four ? (d.id==="sway"?"bar":"lock") : on ? (d.id==="sway"?"FREE":"LOCKED") : "OFF";
      });
      needs4.style.opacity = four ? 0 : 1;
      if (!gDrag) needle.style.transform = "rotate(" + TIRE_ANG[p.tire] + "deg)";
      Object.keys(tireLbl).forEach(function (k) { tirePlate[k].classList.toggle("cur", k === p.tire); tireLbl[k].classList.toggle("cur", k === p.tire); });
      var n = window.MSGData.TIRE_D4[p.tire]; d4s.textContent = n + " × d4";
      gauge.setAttribute("aria-valuenow", String(["L","M","H"].indexOf(p.tire) + 1)); gauge.setAttribute("aria-valuetext", { H: "High", M: "Medium", L: "Low" }[p.tire]);
      wrap.dataset.tire = p.tire;
      // Owner, 2026-12-17: the driver's rig print sits behind the controls, as the first dashboards had it.
      // Set inline so the url resolves against the page (the offline copy keeps its CSS in another folder).
      if (svg.dataset.rig !== p.rig) {
        var rigInfo = (window.MSGData.rigs || []).filter(function (r) { return r.id === p.rig; })[0];
        svg.dataset.rig = p.rig;
        svg.classList.toggle("has-rig-art", !!(rigInfo && rigInfo.art));
        svg.style.backgroundImage = rigInfo && rigInfo.art ? "linear-gradient(var(--rig-scrim), var(--rig-scrim)), url(\"" + rigInfo.art + "\")" : "";
      }
      if (!game.attempt && root.MSGTray && panorama.dataset.rig !== p.at+"-"+p.rig) {
        panorama.dataset.rig=p.at+"-"+p.rig;
        panorama.replaceChildren(root.MSGTray.scenery(p.at,p.rig));
      }
      knob.setAttribute("aria-valuenow", ["2H","4H","4L"].indexOf(p.tc));
      if (!st.dragging && (changedDriver || st.tcT !== DETENT[p.tc] || knobTxt.textContent !== p.tc)) settle(p.tc, changedDriver);
      knob.setAttribute("aria-valuetext", p.tc);
      Object.keys(detentMarks).forEach(function (k) { detentMarks[k].classList.toggle("cur", k === p.tc); detentLbl[k].classList.toggle("cur", k === p.tc); });
      detentLbl["4H"].classList.toggle("on",four);
      detentLbl["4L"].classList.toggle("on",p.tc==="4L");
      var focusedMode = Object.keys(modeHits).some(function (m) { return modeHits[m] === document.activeElement; });
      Object.keys(modeHits).forEach(function (m) { modeHits[m].setAttribute("aria-checked", String(m === p.mode)); modeG[m].classList.toggle("on", m === p.mode); if (!focusedMode) modeHits[m].setAttribute("tabindex", m === p.mode ? 0 : -1); });
      var a = game.attempt, terrain = a ? a.terrain : null;
      var bad = terrain && p.mode !== "auto" && !window.MSGData.MODES.filter(function (m) { return m.id === p.mode; })[0].matches.includes(terrain);
      nomatch.textContent = bad ? "NO BONUS ON " + window.MSGData.TERRAIN[terrain].name.toUpperCase() : "";
      terr.classList.toggle("mismatch", !!bad);
      var spec = window.MSGEngine.poolSpec(game, p, terrain || "P");
      var counts = {}; spec.forEach(function (d) { counts[d.sides] = (counts[d.sides] || 0) + 1; });
      var parts = Object.keys(counts).sort(function (x, y) { return y - x; }).map(function (k) { return (counts[k] > 1 ? counts[k] + "×" : "") + "d" + k; });
      var modeNote = !terrain && p.mode !== "auto" ? " + d12 on " + (p.mode === "slippery" ? "water or snow" : p.mode) + " stages" : "";
      if (!st.dragging) capTc.textContent = tcNote(p.tc, p);
      showGoal(p, four);
      capDice.textContent = "Dice: " + parts.join(" · ") + modeNote + (p.sway ? " · odd rolls +1" : "") + (p.damage ? " · −" + p.damage + " damage" : "");
    }
    // Ring each control that still differs from the suggested setup; the ring goes once it's set.
    function showGoal(p, four) {
      var w = st.goal, left = 0;
      function on(el, yes) { el.classList.toggle("on", !!yes); if (yes) left++; }
      Object.keys(rings.tc).forEach(function (k) { on(rings.tc[k], w && w.tc === k && p.tc !== k); });
      Object.keys(rings.tire).forEach(function (k) { on(rings.tire[k], w && w.tire === k && p.tire !== k); });
      Object.keys(rings.mode).forEach(function (k) { on(rings.mode[k], w && w.mode === k && p.mode !== k); });
      SWITCHES.forEach(function (d) { var k = d.id === "sway" ? "sway" : d.id; on(rings.sw[d.id], w && w[k] && !(four && p[k])); });
      var lockGoal = w && ((w.front && !(four && p.front)) || (w.rear && !(four && p.rear))); // chunk 118: the reminder the short-phone Here card leaves out
      // chunk 196: advice that includes a repair keeps it here until it's done, with its own key
      // (the Repair key lives on the Here card, another tab on phones)
      var fix = !!(w && w.repair && p.damage > 0 && (w.dmg0 == null || w.dmg0 === p.damage)), ctl = left;
      if (fix) left++;
      capGoal.textContent = "";
      if (left) {
        // chunk 124: landscape phones show the short form, so the caption is one line and the
        // dashboard's foot stays on screen (css/app.css picks one)
        var long = document.createElement("span"), short = document.createElement("span");
        long.className = "gn-long"; short.className = "gn-short";
        var n = Math.min(window.MSGData.REPAIR || 4, p.damage);
        long.textContent = "Advice: " + (fix ? "repair first" + (ctl ? ", then " : "") : "") + (ctl ? "set the " + (ctl > 1 ? ctl + " ringed controls" : "ringed control") : "") + (lockGoal ? " · lockers come off before you drive" : "");
        short.textContent = "Advice: " + (fix ? "repair" + (ctl ? " · " : "") : "") + (ctl ? "set " + (ctl > 1 ? "the " + ctl + " ringed" : "the ringed one") : "") + (lockGoal ? " · lockers off to drive" : "");
        capGoal.append(long, short);
        if (fix) {
          var fk = document.createElement("button");
          fk.type = "button"; fk.className = "gn-fix"; fk.textContent = "Repair \u2212" + n;
          fk.setAttribute("aria-label", "Repair: fix " + n + " damage for 1 action");
          fk.addEventListener("click", function () { fire({ type: "repair" }, null); });
          capGoal.append(fk);
        }
      }
      wrap.classList.toggle("has-goal", left > 0);
      if (w && !left) st.goal = null; // all set: done
    }
    return api;
  }

  root.MSGDash = { create: create, sfx: sfx, buzz: buzz };
})(typeof self !== "undefined" ? self : this);
