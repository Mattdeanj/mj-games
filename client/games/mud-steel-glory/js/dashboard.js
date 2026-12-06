/* Mud, Steel & Glory: the rig dashboard. The owner's rig card comes to life: live controls are
   laid over the painted ones (switch panel, tire gauge, transfer-case gate, terrain strip).
   Coordinates are in the rig art's own pixels (1179 x ~1031). Sounds are synthesised (WebAudio).
   MSGDash.create(onAction) -> { el, update(game, player) } */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var W = 1179, H = 1031;
  var GATE = [[208, 752], [208, 812], [262, 812], [262, 945]];
  var DETENT = { "2H": 0, "4H": 0.3, "4L": 1 }; // position along the gate (0..1 of its length)
  var SWITCHES = [{ id: "front", x: 476, label: "FRONT" }, { id: "rear", x: 593, label: "REAR" }, { id: "sway", x: 709, label: "SWAY" }];
  var MODE_X = { auto: 622, slippery: 728, mud: 855, sand: 985, rock: 1110 };
  var TIRE_ANG = { L: -58, M: 0, H: 58 };
  var reduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- sound ----------
  var ac = null;
  function muted() { try { return localStorage.getItem("msg-mute") === "1"; } catch (e) { return false; } }
  function ctx() {
    if (muted()) return null;
    if (!ac) { var C = root.AudioContext || root.webkitAudioContext; if (!C) return null; ac = new C(); }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function noise(a, dur) {
    var b = a.createBuffer(1, Math.max(1, a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource(); s.buffer = b; return s;
  }
  function env(a, node, t0, peak, dur) {
    var gn = a.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); node.connect(gn); gn.connect(a.destination); return gn;
  }
  var sfx = {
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
      sfx.click(); var a = ctx(); if (!a) return; var t = a.currentTime + 0.09;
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
    tick: function () { var a = ctx(); if (!a) return; var t = a.currentTime; var o = a.createOscillator(); o.frequency.value = 1400; env(a, o, t, 0.08, 0.03); o.start(t); o.stop(t + 0.04); }
  };
  function buzz(ms) { if (navigator.vibrate && !muted()) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } }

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
  // gate geometry
  var segLen = [], gateLen = 0;
  for (var i = 1; i < GATE.length; i++) { var l = Math.hypot(GATE[i][0] - GATE[i - 1][0], GATE[i][1] - GATE[i - 1][1]); segLen.push(l); gateLen += l; }
  function gateAt(t) {
    var d = t * gateLen;
    for (var i = 0; i < segLen.length; i++) {
      if (d <= segLen[i] || i === segLen.length - 1) { var k = Math.min(1, d / segLen[i]); return [GATE[i][0] + (GATE[i + 1][0] - GATE[i][0]) * k, GATE[i][1] + (GATE[i + 1][1] - GATE[i][1]) * k]; }
      d -= segLen[i];
    }
  }
  function gateProject(x, y) {
    var best = 0, bd = 1e9, acc = 0;
    for (var i = 0; i < segLen.length; i++) {
      var ax = GATE[i][0], ay = GATE[i][1], bx = GATE[i + 1][0], by = GATE[i + 1][1];
      var k = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (segLen[i] * segLen[i]); k = Math.max(0, Math.min(1, k));
      var px = ax + (bx - ax) * k, py = ay + (by - ay) * k, dd = Math.hypot(x - px, y - py);
      if (dd < bd) { bd = dd; best = (acc + k * segLen[i]) / gateLen; }
      acc += segLen[i];
    }
    return best;
  }
  // segment 2 (the 4H->4L leg) is long; place 4H detent at the corner
  DETENT["4H"] = (segLen[0] + segLen[1]) / gateLen;
  function nearestDetent(t) { var b = "2H", bd = 9; for (var k in DETENT) { var d = Math.abs(DETENT[k] - t); if (d < bd) { bd = d; b = k; } } return b; }

  function create(onAction) {
    var wrap = document.createElement("div");
    wrap.className = "dash";
    var img = document.createElement("img"); img.className = "dash-art"; img.alt = ""; wrap.appendChild(img);
    var svg = s("svg", { class: "dash-svg", viewBox: "0 0 " + W + " " + H, role: "group", "aria-label": "Rig dashboard" });
    wrap.appendChild(svg);
    var defs = s("defs", {}, svg);
    defs.innerHTML =
      '<radialGradient id="dg-amber" cx="40%" cy="35%"><stop offset="0" stop-color="#fff1c4"/><stop offset=".5" stop-color="#f3b54a"/><stop offset="1" stop-color="#a86a10"/></radialGradient>' +
      '<radialGradient id="dg-green" cx="40%" cy="35%"><stop offset="0" stop-color="#e5ffd0"/><stop offset=".5" stop-color="#6fdc5a"/><stop offset="1" stop-color="#2c7a1d"/></radialGradient>' +
      '<radialGradient id="dg-red" cx="40%" cy="35%"><stop offset="0" stop-color="#ffd6cc"/><stop offset=".5" stop-color="#ff5b3c"/><stop offset="1" stop-color="#8f1d0c"/></radialGradient>' +
      '<radialGradient id="dg-knob" cx="35%" cy="30%"><stop offset="0" stop-color="#9a9a9a"/><stop offset=".45" stop-color="#3a3a3a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<filter id="dg-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>';

    // ----- action lamps + damage light (top-left, over the sky) -----
    var lampBar = s("g", { class: "dash-lamps", transform: "translate(28,22)" }, svg);
    s("rect", { x: 0, y: 0, width: 360, height: 70, rx: 14, class: "dash-plate" }, lampBar);
    txt(lampBar, 16, 24, "ACTIONS", "dash-cap");
    var lamps = [];
    for (var i = 0; i < 8; i++) {
      var lg = s("g", { transform: "translate(" + (28 + i * 40) + ",48)" }, lampBar);
      var glow = s("circle", { r: 16, class: "lamp-glow", filter: "url(#dg-glow)" }, lg);
      var c = s("circle", { r: 12, class: "lamp-bulb" }, lg);
      lamps.push({ g: lg, glow: glow, bulb: c });
    }
    var dmg = s("g", { class: "dash-dmg", transform: "translate(28,104)" }, svg);
    s("rect", { x: 0, y: 0, width: 168, height: 64, rx: 14, class: "dash-plate" }, dmg);
    var dmgGlow = s("circle", { cx: 36, cy: 32, r: 22, class: "dmg-glow", filter: "url(#dg-glow)" }, dmg);
    // wrench-ish warning icon
    s("path", { d: "M24 40 l12 -12 m-3 -7 a8 8 0 1 0 10 10 l-4 -4 z", class: "dmg-icon" }, dmg);
    var dmgNum = txt(dmg, 74, 44, "0", "dmg-num");
    txt(dmg, 74, 18, "DAMAGE", "dash-cap");

    // ----- switch panel -----
    var panel = s("g", { class: "dash-switches" }, svg);
    var sw = {};
    SWITCHES.forEach(function (d) {
      var g = s("g", { class: "sw", tabindex: "0", role: "switch", "aria-label": d.label + (d.id === "sway" ? " sway bar disconnect" : " locker") }, panel);
      s("rect", { x: d.x - 54, y: 58, width: 108, height: 124, fill: "transparent" }, g);
      var led = s("circle", { cx: d.x, cy: 74, r: 7, class: "sw-led" }, g);
      var ledGlow = s("circle", { cx: d.x, cy: 74, r: 16, class: "sw-ledglow", filter: "url(#dg-glow)" }, g);
      var rock = s("rect", { x: d.x - 48, y: 128, width: 96, height: 48, rx: 6, class: "sw-rocker" }, g);
      var icon = s("rect", { x: d.x - 30, y: 90, width: 60, height: 28, rx: 5, class: "sw-iconlight" }, g);
      var guard = s("path", { d: "M" + (d.x - 52) + " 124 h104 v56 h-104 z", class: "sw-guard" }, g);
      g.addEventListener("click", function () { if (!g.classList.contains("locked")) fire(d.id === "sway" ? { type: "sway" } : { type: "locker", which: d.id }, g); });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); } });
      sw[d.id] = { g: g, led: led, ledGlow: ledGlow, rock: rock, icon: icon, guard: guard };
    });
    var needs4 = txt(panel, 591, 205, "NEEDS 4WD", "sw-needs");

    // ----- tire gauge: redrawn live over the painted one -----
    var gauge = s("g", { class: "gauge", tabindex: "0", role: "slider", "aria-label": "Tire pressure", "aria-valuemin": "1", "aria-valuemax": "3" }, svg);
    s("circle", { cx: 1040, cy: 124, r: 128, class: "gauge-bezel" }, gauge);
    s("circle", { cx: 1040, cy: 124, r: 108, class: "gauge-face" }, gauge);
    for (var a = -90; a <= 90; a += 22.5) {
      var r0 = a % 45 === 0 ? 84 : 92, rad = (a - 90) * Math.PI / 180;
      s("line", { x1: 1040 + Math.cos(rad) * r0, y1: 124 + Math.sin(rad) * r0, x2: 1040 + Math.cos(rad) * 104, y2: 124 + Math.sin(rad) * 104, class: "gauge-tick" }, gauge);
    }
    txt(gauge, 975, 128, "LOW", "gauge-lbl", { "text-anchor": "middle" });
    txt(gauge, 1040, 66, "MEDIUM", "gauge-lbl", { "text-anchor": "middle" });
    txt(gauge, 1104, 128, "HIGH", "gauge-lbl", { "text-anchor": "middle" });
    txt(gauge, 1040, 176, "TIRE", "gauge-cap", { "text-anchor": "middle" });
    txt(gauge, 1040, 200, "PRESSURE", "gauge-cap", { "text-anchor": "middle" });
    var needle = s("g", { class: "needle" }, gauge);
    s("path", { d: "M1036 124 L1040 40 L1044 124 Z", class: "needle-arm" }, needle);
    s("circle", { cx: 1040, cy: 124, r: 13, class: "needle-hub" }, gauge);
    var d4s = txt(gauge, 1040, 236, "1 × d4", "gauge-d4", { "text-anchor": "middle" });

    // ----- transfer case -----
    var tc = s("g", { class: "tcase" }, svg);
    s("circle", { cx: 215, cy: 840, r: 150, fill: "transparent" }, tc);
    var slot = s("polyline", { points: GATE.map(function (p) { return p.join(","); }).join(" "), class: "tc-slot" }, tc);
    var detentMarks = {};
    Object.keys(DETENT).forEach(function (k) { var p = gateAt(DETENT[k]); detentMarks[k] = s("circle", { cx: p[0], cy: p[1], r: 9, class: "tc-detent" }, tc); });
    var knob = s("g", { class: "tc-knob", tabindex: "0", role: "slider", "aria-label": "Transfer case" }, tc);
    s("circle", { r: 34, class: "tc-shadow" }, knob);
    s("circle", { r: 30, fill: "url(#dg-knob)", class: "tc-ball" }, knob);
    s("ellipse", { cx: -9, cy: -11, rx: 10, ry: 6, class: "tc-shine" }, knob);
    var fourLamp = s("g", { class: "four-lamp", transform: "translate(350,690)" }, svg);
    s("rect", { x: -44, y: -24, width: 88, height: 48, rx: 10, class: "dash-plate" }, fourLamp);
    var fourGlow = s("rect", { x: -34, y: -16, width: 68, height: 32, rx: 8, class: "four-glow", filter: "url(#dg-glow)" }, fourLamp);
    var fourTxt = txt(fourLamp, 0, 9, "4x4", "four-txt", { "text-anchor": "middle" });
    var lowTxt = txt(fourLamp, 0, 44, "LOW", "low-txt", { "text-anchor": "middle" });

    // ----- terrain strip -----
    var terr = s("g", { class: "terrain", role: "radiogroup", "aria-label": "Terrain response" }, svg);
    var ring = s("ellipse", { cx: 622, cy: 990, rx: 50, ry: 9, class: "terr-ring", filter: "url(#dg-glow)" }, terr);
    var ringCore = s("rect", { x: 592, y: 985, width: 60, height: 6, rx: 3, class: "terr-core" }, terr);
    var nomatch = txt(terr, 865, 878, "", "terr-note", { "text-anchor": "middle" });
    var modeHits = {};
    Object.keys(MODE_X).forEach(function (m) {
      var h = s("rect", { x: MODE_X[m] - 56, y: 885, width: 112, height: 112, fill: "transparent", class: "terr-hit", tabindex: "0", role: "radio", "aria-label": m + " mode" }, terr);
      h.addEventListener("click", function () { fire({ type: "mode", to: m }, h); });
      h.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fire({ type: "mode", to: m }, h); } });
      modeHits[m] = h;
    });

    var cap = document.createElement("div"); cap.className = "dash-pool"; wrap.appendChild(cap);

    // ----- state + interactions -----
    var st = { p: null, g: null, tcT: 0, dragging: false, lastRig: null };
    var api = { el: wrap, update: update };

    function fire(a, node) {
      if (!st.p) return;
      if (node && !reduced) node.animate([{ transform: "scale(0.96)" }, { transform: "scale(1)" }], { duration: 160, transformOrigin: "center" });
      var res = onAction(a);
      if (res && res.ok) {
        if (a.type === "locker") sfx.relay(); else if (a.type === "sway") sfx.click();
        else if (a.type === "mode") sfx.tick(); else if (a.type === "tire") { sfx.hiss(a.to === "H"); wrap.classList.remove("airing"); void wrap.offsetWidth; wrap.classList.add("airing"); }
        buzz(10);
      }
      return res;
    }

    function placeKnob(t) { var p = gateAt(t); knob.style.transform = "translate(" + p[0] + "px," + p[1] + "px)"; }

    // drag the shifter through the gate
    knob.addEventListener("pointerdown", function (e) {
      if (!st.p) return;
      st.dragging = true; knob.setPointerCapture(e.pointerId); wrap.classList.add("dragging"); e.preventDefault();
    });
    knob.addEventListener("pointermove", function (e) {
      if (!st.dragging) return;
      var pt = svgPoint(svg, e), t = gateProject(pt.x, pt.y);
      // magnetic detents: resist slightly near each slot
      var k = nearestDetent(t); if (Math.abs(DETENT[k] - t) < 0.06) t = DETENT[k] + (t - DETENT[k]) * 0.35;
      st.tcT = t; placeKnob(t);
      previewShift(nearestDetent(t));
    });
    function endDrag() {
      if (!st.dragging) return;
      st.dragging = false; wrap.classList.remove("dragging");
      var to = nearestDetent(st.tcT);
      clearPreview();
      if (to !== st.p.tc) shiftTo(to);
      else { st.tcT = DETENT[to]; placeKnob(st.tcT); }
    }
    knob.addEventListener("pointerup", endDrag);
    knob.addEventListener("pointercancel", endDrag);
    // tap a slot to shift there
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
      if (res && res.ok) { sfx.clunk(); buzz(18); }
      else { st.tcT = DETENT[st.p.tc]; placeKnob(st.tcT); }
    }
    function previewShift(to) {
      var lim = { "2H": 6, "4H": 4, "4L": 2 }[to] + (st.g.t ? st.g.t.bonus : 0);
      var used = st.g.t ? st.g.t.used + (to !== st.p.tc ? 1 : 0) : 0;
      wrap.classList.toggle("warn-end", to !== st.p.tc && used >= lim && !st.g.attempt);
      lamps.forEach(function (l, i) { l.g.classList.toggle("preview-off", i >= lim); });
    }
    function clearPreview() { wrap.classList.remove("warn-end"); lamps.forEach(function (l) { l.g.classList.remove("preview-off"); }); }

    // tire gauge: drag the needle or tap a label
    function gaugeAngle(e) { var pt = svgPoint(svg, e); return Math.atan2(pt.x - 1040, 124 - pt.y) * 180 / Math.PI; }
    function nearestTire(a) { var b = "M", bd = 999; for (var k in TIRE_ANG) { var d = Math.abs(TIRE_ANG[k] - a); if (d < bd) { bd = d; b = k; } } return b; }
    var gDrag = false;
    gauge.addEventListener("pointerdown", function (e) { if (!st.p) return; gDrag = true; gauge.setPointerCapture(e.pointerId); e.preventDefault(); });
    gauge.addEventListener("pointermove", function (e) {
      if (!gDrag) return;
      var a = Math.max(-70, Math.min(70, gaugeAngle(e)));
      needle.style.transition = "none"; needle.style.transform = "rotate(" + a + "deg)";
    });
    gauge.addEventListener("pointerup", function (e) {
      if (!gDrag) return; gDrag = false; needle.style.transition = "";
      var to = nearestTire(Math.max(-70, Math.min(70, gaugeAngle(e))));
      if (to !== st.p.tire) fire({ type: "tire", to: to }); else needle.style.transform = "rotate(" + TIRE_ANG[to] + "deg)";
    });
    gauge.addEventListener("keydown", function (e) {
      var order = ["L", "M", "H"], i = order.indexOf(st.p.tire);
      if (e.key === "ArrowRight" && i < 2) { e.preventDefault(); fire({ type: "tire", to: order[i + 1] }); }
      if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); fire({ type: "tire", to: order[i - 1] }); }
    });

    function update(game, p) {
      st.g = game; st.p = p;
      var four = p.tc !== "2H";
      if (st.lastRig !== p.rig) { img.src = "assets/rigs/" + p.rig + ".webp"; st.lastRig = p.rig; }
      // lamps
      var lim = game.t ? (window.MSGEngine.limit(game)) : 6, left = game.t ? window.MSGEngine.left(game) : 0;
      lamps.forEach(function (l, i) {
        l.g.style.display = i < Math.max(6, lim) ? "" : "none";
        l.g.classList.toggle("on", i < left);
        l.g.classList.toggle("gone", i >= lim);
      });
      lampBar.setAttribute("aria-label", left + " of " + lim + " actions left");
      // damage
      dmgNum.textContent = String(p.damage);
      dmg.classList.toggle("hot", p.damage > 0);
      // switches
      SWITCHES.forEach(function (d) {
        var on = d.id === "sway" ? p.sway : p[d.id], o = sw[d.id];
        o.g.classList.toggle("on", !!on); o.g.classList.toggle("locked", !four);
        o.g.setAttribute("aria-checked", String(!!on)); o.g.setAttribute("aria-disabled", String(!four));
      });
      needs4.style.opacity = four ? 0 : 1;
      // gauge
      if (!gDrag) needle.style.transform = "rotate(" + TIRE_ANG[p.tire] + "deg)";
      var n = window.MSGData.TIRE_D4[p.tire]; d4s.textContent = n + " × d4";
      gauge.setAttribute("aria-valuenow", String(n)); gauge.setAttribute("aria-valuetext", { H: "High", M: "Medium", L: "Low" }[p.tire]);
      wrap.dataset.tire = p.tire;
      // transfer case
      if (!st.dragging) { st.tcT = DETENT[p.tc]; placeKnob(st.tcT); }
      knob.setAttribute("aria-valuetext", p.tc);
      Object.keys(detentMarks).forEach(function (k) { detentMarks[k].classList.toggle("cur", k === p.tc); });
      fourLamp.classList.toggle("on", four); fourLamp.classList.toggle("low", p.tc === "4L");
      // terrain
      ring.setAttribute("cx", MODE_X[p.mode]); ringCore.setAttribute("x", MODE_X[p.mode] - 30);
      Object.keys(modeHits).forEach(function (m) { modeHits[m].setAttribute("aria-checked", String(m === p.mode)); });
      var a = game.attempt, terrain = a ? a.terrain : null;
      var bad = terrain && p.mode !== "auto" && !window.MSGData.MODES.filter(function (m) { return m.id === p.mode; })[0].matches.includes(terrain);
      nomatch.textContent = bad ? "NO BONUS ON " + window.MSGData.TERRAIN[terrain].name.toUpperCase() : "";
      // dice pool caption
      var spec = window.MSGEngine.poolSpec(game, p, terrain || "P");
      var counts = {}; spec.forEach(function (d) { counts[d.sides] = (counts[d.sides] || 0) + 1; });
      var parts = Object.keys(counts).sort(function (x, y) { return y - x; }).map(function (k) { return (counts[k] > 1 ? counts[k] + "×" : "") + "d" + k; });
      var modeNote = !terrain && p.mode !== "auto" ? " + d12 on " + p.mode + " stages" : "";
      cap.textContent = "Dice: " + parts.join(" · ") + modeNote + (p.sway ? " · odd rolls +1" : "") + (p.damage ? " · −" + p.damage + " damage" : "");
    }
    return api;
  }

  root.MSGDash = { create: create, sfx: sfx, buzz: buzz };
})(typeof self !== "undefined" ? self : this);
