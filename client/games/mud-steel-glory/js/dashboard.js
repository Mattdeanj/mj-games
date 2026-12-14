/* Mud, Steel & Glory: the rig dashboard, drawn from scratch as one instrument cluster that every
   rig shares (owner, 2026-12-05: no photos with controls pasted on top). Action LEDs, 4x4/LOW
   indicators, damage readout, tire-pressure gauge with a draggable needle, transfer-case gate
   with a grabbable knob, guarded locker/sway toggles, terrain-response keys. Sounds are
   synthesised (WebAudio). MSGDash.create(onAction) -> { el, update(game, player) } */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var W = 900, H = 660;
  var GATE = [[400, 196], [400, 262], [462, 262], [462, 356]];
  var DETENT = { "2H": 0, "4H": 0.3, "4L": 1 }; // position along the gate (0..1 of its length)
  var SWITCHES = [{ id: "front", x: 612, label: "FRONT" }, { id: "rear", x: 700, label: "REAR" }, { id: "sway", x: 788, label: "SWAY" }];
  var TIRE_ANG = { L: -52, M: 0, H: 52 };
  var reduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.addEventListener && root.addEventListener("msg-motion", function () { reduced = !!root.MSG_REDUCED; });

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
  function buzz(ms) { if (navigator.vibrate && !muted() && !noBuzz()) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } }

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
  function screw(parent, x, y) { var g = s("g", { class: "screw", transform: "translate(" + x + "," + y + ")" }, parent); s("circle", { r: 8, class: "screw-seat" }, g); s("circle", { r: 7, fill: "url(#dg-screw)" }, g); s("path", { d: "M-4 -2 L4 2", class: "screw-slot" }, g); return g; }
  // a recessed panel: dark inset, a shadow under its top lip and a machined highlight on the bottom edge
  function inset(parent, x, y, w, h, rx) {
    var r = s("rect", { x: x, y: y, width: w, height: h, rx: rx, class: "inset" }, parent);
    s("rect", { x: x, y: y, width: w, height: h, rx: rx, fill: "url(#dg-shade)", class: "inset-shade" }, parent);
    return r;
  }

  // gate geometry
  var segLen = [], gateLen = 0;
  for (var i = 1; i < GATE.length; i++) { var l = Math.hypot(GATE[i][0] - GATE[i - 1][0], GATE[i][1] - GATE[i - 1][1]); segLen.push(l); gateLen += l; }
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
    auto: '<circle r="15" class="ic"/><path d="M-7 8 L0 -9 L7 8 M-4 2 H4" class="ic"/>',
    slippery: '<path d="M0 -16 V16 M-14 -8 L14 8 M-14 8 L14 -8 M-4 -13 L0 -9 L4 -13 M-4 13 L0 9 L4 13" class="ic"/>',
    mud: '<path d="M-14 10 Q-7 2 0 10 T14 10 M-10 -2 a4 4 0 1 0 0.1 0 M6 -8 a5 5 0 1 0 0.1 0" class="ic"/>',
    sand: '<path d="M-16 10 Q-6 -6 4 4 Q10 -4 16 10 Z M-12 -10 a5 5 0 1 0 0.1 0" class="ic"/>',
    rock: '<path d="M-16 12 L-8 -4 L-2 2 L5 -12 L16 12 Z M-2 2 L2 12" class="ic"/>'
  };

  function create(onAction) {
    var wrap = document.createElement("div");
    wrap.className = "dash";
    var svg = s("svg", { class: "dash-svg", viewBox: "0 0 " + W + " " + H, role: "group", "aria-label": "Rig dashboard" });
    wrap.appendChild(svg);
    var defs = s("defs", {}, svg);
    defs.innerHTML =
      '<linearGradient id="dg-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3138"/><stop offset=".5" stop-color="#1b1f24"/><stop offset="1" stop-color="#121519"/></linearGradient>' +
      '<linearGradient id="dg-chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9dee3"/><stop offset=".45" stop-color="#6f7780"/><stop offset=".55" stop-color="#3b4249"/><stop offset="1" stop-color="#a9b1b9"/></linearGradient>' +
      '<radialGradient id="dg-face" cx="50%" cy="40%"><stop offset="0" stop-color="#1d2329"/><stop offset="1" stop-color="#0a0c0f"/></radialGradient>' +
      '<radialGradient id="dg-amber" cx="40%" cy="35%"><stop offset="0" stop-color="#fff3cf"/><stop offset=".45" stop-color="#ffaa33"/><stop offset="1" stop-color="#9a4e0c"/></radialGradient>' +
      '<radialGradient id="dg-green" cx="40%" cy="35%"><stop offset="0" stop-color="#e5ffd0"/><stop offset=".5" stop-color="#5fe07c"/><stop offset="1" stop-color="#1f6b2e"/></radialGradient>' +
      '<radialGradient id="dg-red" cx="40%" cy="35%"><stop offset="0" stop-color="#ffd6cc"/><stop offset=".5" stop-color="#ff5f4d"/><stop offset="1" stop-color="#8f1d0c"/></radialGradient>' +
      '<radialGradient id="dg-knob" cx="35%" cy="30%"><stop offset="0" stop-color="#b9c0c7"/><stop offset=".35" stop-color="#4a525a"/><stop offset="1" stop-color="#0b0d10"/></radialGradient>' +
      '<pattern id="dg-brush" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 1 H6 M0 4 H6" stroke="rgba(255,255,255,.025)" stroke-width="1"/></pattern>' +
      '<filter id="dg-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>' +
      '<filter id="dg-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>' +
      // chunk 77: hardware finish. Brushed bezel ring lit from above, glass glare, recessed wells,
      // domed screws, a soft top light across the fascia.
      '<linearGradient id="dg-bezel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".22" stop-color="#b9c0c7"/><stop offset=".5" stop-color="#59616a"/><stop offset=".78" stop-color="#2c3238"/><stop offset="1" stop-color="#9aa2aa"/></linearGradient>' +
      '<linearGradient id="dg-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".55" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="dg-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset=".12" stop-color="#000" stop-opacity="0"/><stop offset=".9" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>' +
      '<linearGradient id="dg-well" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".3" stop-color="#07090b"/><stop offset="1" stop-color="#15191d"/></linearGradient>' +
      '<radialGradient id="dg-screw" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#c9cfd5"/><stop offset=".5" stop-color="#5d656e"/><stop offset="1" stop-color="#1a1e22"/></radialGradient>' +
      '<radialGradient id="dg-toplight" cx="50%" cy="0%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="dg-artfade" cx="50%" cy="45%" r="62%"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>' +
      '<mask id="dg-artmask" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#dg-artfade)"/></mask>' +
      '<clipPath id="dg-fclip"><rect x="2" y="2" width="' + (W - 4) + '" height="' + (H - 4) + '" rx="26"/></clipPath>';

    // ----- fascia -----
    s("rect", { x: 2, y: 2, width: W - 4, height: H - 4, rx: 26, class: "fascia-base" }, svg);
    // chunk 78: the driver's painted rig, faded behind the cluster like the owner's rig cards
    // (the readings all sit on opaque panels, so their contrast doesn't change)
    var artG = s("g", { class: "dash-art", "clip-path": "url(#dg-fclip)", "aria-hidden": "true" }, svg);
    var artImg = s("image", { x: -40, y: 0, width: W + 80, height: H, preserveAspectRatio: "xMidYMid slice", mask: "url(#dg-artmask)" }, artG);
    s("rect", { x: 2, y: 2, width: W - 4, height: H - 4, rx: 26, class: "fascia" }, svg);
    s("rect", { x: 2, y: 2, width: W - 4, height: H - 4, rx: 26, fill: "url(#dg-brush)" }, svg);
    s("rect", { x: 2, y: 2, width: W - 4, height: H - 4, rx: 26, fill: "url(#dg-toplight)", class: "fascia-light" }, svg);
    [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]].forEach(function (p) { screw(svg, p[0], p[1]); });

    // ----- top strip: action LEDs, 4x4 / LOW indicators, damage readout -----
    var top = s("g", { transform: "translate(44,30)" }, svg);
    inset(top, 0, 0, W - 88, 74, 14);
    txt(top, 18, 26, "ACTIONS", "cap");
    var lampBar = s("g", { class: "dash-lamps", transform: "translate(18,38)" }, top);
    var lamps = [];
    for (var i = 0; i < 8; i++) {
      var lg = s("g", { transform: "translate(" + (i * 42) + ",0)" }, lampBar);
      var glow = s("rect", { x: -2, y: -2, width: 38, height: 26, rx: 6, class: "lamp-glow", filter: "url(#dg-glow)" }, lg);
      var c = s("rect", { x: 0, y: 0, width: 34, height: 22, rx: 4, class: "lamp-bulb" }, lg);
      lamps.push({ g: lg, glow: glow, bulb: c });
    }
    var fourLamp = s("g", { class: "four-lamp", transform: "translate(390,14)" }, top);
    s("rect", { x: 0, y: 0, width: 74, height: 46, rx: 8, class: "ind" }, fourLamp);
    s("rect", { x: 4, y: 4, width: 66, height: 38, rx: 6, class: "four-glow", filter: "url(#dg-glow)" }, fourLamp);
    txt(fourLamp, 37, 31, "4×4", "ind-txt", { "text-anchor": "middle" });
    var lowLamp = s("g", { class: "low-lamp", transform: "translate(472,14)" }, top);
    s("rect", { x: 0, y: 0, width: 74, height: 46, rx: 8, class: "ind" }, lowLamp);
    s("rect", { x: 4, y: 4, width: 66, height: 38, rx: 6, class: "low-glow", filter: "url(#dg-glow)" }, lowLamp);
    txt(lowLamp, 37, 31, "LOW", "ind-txt", { "text-anchor": "middle" });
    var dmg = s("g", { class: "dash-dmg", transform: "translate(560,10)" }, top);
    s("rect", { x: 0, y: 0, width: 214, height: 54, rx: 8, class: "lcd" }, dmg);
    s("rect", { x: 0, y: 0, width: 214, height: 54, rx: 8, class: "dmg-glow", filter: "url(#dg-glow)" }, dmg);
    txt(dmg, 10, 24, "DAMAGE", "lcd-cap");
    var dmgNum = txt(dmg, 202, 46, "0", "lcd-num", { "text-anchor": "end" });
    s("path", { d: "M8 2 H96 L64 52 H8 Q2 52 2 46 V8 Q2 2 8 2 Z", class: "glare lcd-glare" }, dmg);
    [fourLamp, lowLamp].forEach(function (l) { s("path", { d: "M6 3 H58 L44 22 H6 Z", class: "glare" }, l); });

    // ----- tire pressure gauge (left) -----
    var GX = 170, GY = 262, GR = 112;
    var gauge = s("g", { class: "gauge", tabindex: "0", role: "slider", "aria-label": "Tire pressure", "aria-valuemin": "1", "aria-valuemax": "3" }, svg);
    s("circle", { cx: GX + 2, cy: GY + 6, r: GR + 18, class: "bezel-drop", filter: "url(#dg-soft)" }, gauge);
    s("circle", { cx: GX, cy: GY, r: GR + 16, fill: "url(#dg-bezel)", class: "bezel" }, gauge);
    s("circle", { cx: GX, cy: GY, r: GR + 10, fill: "none", class: "bezel-ring" }, gauge);
    s("circle", { cx: GX, cy: GY, r: GR + 4, class: "bezel-in" }, gauge);
    s("circle", { cx: GX, cy: GY, r: GR, fill: "url(#dg-face)" }, gauge);
    s("path", { d: arc(GX, GY, GR - 18, -70, -35), class: "zone zone-l" }, gauge);
    s("path", { d: arc(GX, GY, GR - 18, -20, 20), class: "zone zone-m" }, gauge);
    s("path", { d: arc(GX, GY, GR - 18, 35, 70), class: "zone zone-h" }, gauge);
    for (var a = -70; a <= 70; a += 7) {
      var major = a % 35 === 0, p0 = polar(GX, GY, GR - (major ? 30 : 24), a), p1 = polar(GX, GY, GR - 8, a);
      s("line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], class: major ? "tick major" : "tick" }, gauge);
    }
    // chunk 105: LOW / MED / HIGH sat inside the face, where the needle covered the current one;
    // they are now three plates under the gauge (each with its zone's colour), the current one amber.
    // A tap on a plate sets that pressure; the gauge itself stays the slider for keys and drags.
    var tl = { L: [GX - 92, 428], M: [GX, 428], H: [GX + 92, 428] };
    var tireLbl = {}, tirePlate = {}, tireRow = s("g", { class: "g-row", "aria-hidden": "true" }, svg);
    // chunk 109: each plate is ~35x17 px on a 393 px phone, so it gets an invisible hit area that
    // fills the space around it: up to its neighbours, down to the terrain panel (y 466) and up to
    // a ring just outside the gauge's bezel (r 132), so the gauge keeps its own drag. LOW and HIGH
    // also take the corners beside the gauge; HIGH stops short of the transfer case (x 330).
    var HR = GR + 20, HB = 466;
    function hitX(y) { return Math.sqrt(Math.max(0, HR * HR - (y - GY) * (y - GY))); }
    function hitY(x) { return GY + Math.sqrt(Math.max(0, HR * HR - (x - GX) * (x - GX))); }
    var mid = (tl.L[0] + tl.M[0]) / 2, mid2 = (tl.M[0] + tl.H[0]) / 2, hTop = 356, hArc = " A" + HR + " " + HR + " 0 0 0 ";
    var HIT = {
      L: "M" + (GX - 140) + " " + hTop + " H" + (GX - hitX(hTop)) + hArc + mid + " " + hitY(mid) + " V" + HB + " H" + (GX - 140) + " Z",
      M: "M" + mid + " " + HB + " V" + hitY(mid) + hArc + mid2 + " " + hitY(mid2) + " V" + HB + " Z",
      H: "M" + mid2 + " " + HB + " V" + hitY(mid2) + hArc + (GX + hitX(hTop)) + " " + hTop + " H" + (GX + 156) + " V" + HB + " Z"
    };
    [["L", "LOW", "zone-l"], ["M", "MED", "zone-m"], ["H", "HIGH", "zone-h"]].forEach(function (d) {
      var k = d[0], pg = s("g", { class: "g-plate", "data-tire": k }, tireRow);
      tirePlate[k] = pg;
      s("path", { d: HIT[k], class: "g-hit" }, pg);
      s("rect", { x: tl[k][0] - 42, y: tl[k][1] - 21, width: 84, height: 42, rx: 9, class: "g-plate-bg" }, pg);
      s("path", { d: "M" + (tl[k][0] - 24) + " " + (tl[k][1] - 15) + " H" + (tl[k][0] + 24), class: "zone g-plate-zone " + d[2] }, pg);
      tireLbl[k] = txt(pg, tl[k][0], tl[k][1] + 12, d[1], "g-lbl", { "text-anchor": "middle" });
      pg.addEventListener("click", function () { if (st.p && st.p.tire !== k) fire({ type: "tire", to: k }, pg); });
    });
    // chunk 100: rings that point at the controls the Here card's advice names (display only)
    var rings = { tc: {}, tire: {}, sw: {}, mode: {} };
    Object.keys(tl).forEach(function (k) { rings.tire[k] = s("rect", { x: tl[k][0] - 47, y: tl[k][1] - 26, width: 94, height: 52, rx: 12, class: "goal-ring" }, tireRow); });
    txt(gauge, GX, GY + 44, "TIRE PSI", "g-cap", { "text-anchor": "middle" });
    var d4s = txt(gauge, GX, GY + 74, "1 × d4", "g-read", { "text-anchor": "middle" });
    var needle = s("g", { class: "needle", style: "transform-origin:" + GX + "px " + GY + "px" }, gauge);
    s("path", { d: "M" + (GX - 5) + " " + GY + " L" + GX + " " + (GY - GR + 16) + " L" + (GX + 5) + " " + GY + " Z", class: "needle-arm" }, needle);
    s("path", { d: "M" + GX + " " + (GY - GR + 16) + " L" + GX + " " + (GY - GR + 40), class: "needle-tip", filter: "url(#dg-soft)" }, needle);
    s("circle", { cx: GX, cy: GY, r: 15, fill: "url(#dg-knob)", class: "needle-hub" }, gauge);
    // glass: a soft glare across the top of the face (no pointer events, drag still works)
    s("path", { d: "M" + (GX - GR + 10) + " " + (GY - 10) + " A" + (GR - 10) + " " + (GR - 10) + " 0 0 1 " + (GX + GR - 10) + " " + (GY - 10) + " Q" + GX + " " + (GY - 44) + " " + (GX - GR + 10) + " " + (GY - 10) + " Z", fill: "url(#dg-glass)", class: "glare" }, gauge);

    // ----- transfer case (centre): gate plate + grabbable knob -----
    var tc = s("g", { class: "tcase" }, svg);
    inset(tc, 330, 126, 200, 298, 18);
    txt(tc, 430, 154, "TRANSFER CASE", "cap cap-tight", { "text-anchor": "middle" });
    s("rect", { x: 358, y: 166, width: 134, height: 222, rx: 14, class: "tc-plate" }, tc);
    s("polyline", { points: GATE.map(function (p) { return p[0] + "," + (p[1] + 2); }).join(" "), class: "tc-chamfer" }, tc);
    s("polyline", { points: GATE.map(function (p) { return p.join(","); }).join(" "), class: "tc-slot" }, tc);
    s("polyline", { points: GATE.map(function (p) { return p.join(","); }).join(" "), class: "tc-slot-in" }, tc);
    var detentMarks = {}, detentLbl = {};
    var LBL_POS = { "2H": [56, 9], "4H": [58, 9], "4L": [58, 9] };
    Object.keys(DETENT).forEach(function (k) {
      var p = gateAt(DETENT[k]);
      detentMarks[k] = s("circle", { cx: p[0], cy: p[1], r: 26, class: "tc-detent" }, tc);
      detentLbl[k] = txt(tc, p[0] + LBL_POS[k][0], p[1] + LBL_POS[k][1], k, "tc-lbl", { "text-anchor": "middle" });
    });
    Object.keys(DETENT).forEach(function (k) { var p = gateAt(DETENT[k]); rings.tc[k] = s("circle", { cx: p[0], cy: p[1], r: 36, class: "goal-ring" }, tc); });
    var knob = s("g", { class: "tc-knob", tabindex: "0", role: "slider", "aria-label": "Transfer case" }, tc);
    s("ellipse", { cx: 6, cy: 10, rx: 34, ry: 30, class: "tc-shadow", filter: "url(#dg-soft)" }, knob);
    s("circle", { r: 32, fill: "url(#dg-knob)", class: "tc-ball" }, knob);
    s("ellipse", { cx: -10, cy: -12, rx: 11, ry: 7, class: "tc-shine" }, knob);
    var knobTxt = txt(knob, 0, 7, "2H", "tc-knob-txt", { "text-anchor": "middle" });
    // chunk 99: the actions / rerolls note moved to the caption under the dashboard (it was ~5 px on a phone)

    // ----- switch bank (right): guarded toggles with LEDs -----
    var panel = s("g", { class: "dash-switches" }, svg);
    inset(panel, 548, 126, W - 548 - 44, 298, 18);
    txt(panel, (548 + W - 44) / 2, 154, "DIFF LOCKS", "cap", { "text-anchor": "middle" });
    var sw = {};
    SWITCHES.forEach(function (d) {
      var g = s("g", { class: "sw", tabindex: "0", role: "switch", "aria-label": d.label + (d.id === "sway" ? " sway bar disconnect" : " locker"), transform: "translate(" + d.x + ",0)" }, panel);
      s("rect", { x: -32, y: 166, width: 64, height: 246, fill: "transparent" }, g);
      var ledGlow = s("circle", { cx: 0, cy: 186, r: 13, class: "sw-ledglow", filter: "url(#dg-glow)" }, g);
      var led = s("circle", { cx: 0, cy: 186, r: 7, class: "sw-led" }, g);
      s("rect", { x: -27, y: 211, width: 54, height: 136, rx: 12, class: "sw-rim", filter: "url(#dg-soft)" }, g);
      s("rect", { x: -24, y: 214, width: 48, height: 130, rx: 10, fill: "url(#dg-well)", class: "sw-well" }, g);
      var lever = s("g", { class: "sw-lever" }, g);
      s("rect", { x: -9, y: 236, width: 18, height: 52, rx: 9, fill: "url(#dg-chrome)", class: "sw-bat" }, lever);
      s("circle", { cx: 0, cy: 279, r: 12, class: "sw-pivot" }, g);
      var guard = s("path", { d: "M-28 212 h56 v136 h-56 z", class: "sw-guard" }, g);
      txt(g, 0, 372, d.label, "sw-lbl", { "text-anchor": "middle" });
      var state = txt(g, 0, 398, "OFF", "sw-state", { "text-anchor": "middle" });
      rings.sw[d.id] = s("rect", { x: -38, y: 168, width: 76, height: 240, rx: 14, class: "goal-ring" }, g);
      g.addEventListener("click", function () { if (!g.classList.contains("locked")) fire(d.id === "sway" ? { type: "sway" } : { type: "locker", which: d.id }, g); else { buzz(30); g.animate && !reduced && g.animate([{ transform: "translate(" + (d.x - 4) + "px,0)" }, { transform: "translate(" + (d.x + 4) + "px,0)" }, { transform: "translate(" + d.x + "px,0)" }], { duration: 220 }); } });
      g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); } });
      sw[d.id] = { g: g, led: led, ledGlow: ledGlow, lever: lever, guard: guard, state: state };
    });
    // on a dark plate so it stays readable over the rig painting
    var needs4 = s("g", { class: "sw-needs-g" }, panel);
    s("rect", { x: 560, y: 426, width: W - 548 - 44 - 24, height: 34, rx: 8, class: "sw-needs-plate" }, needs4);
    txt(needs4, (548 + W - 44) / 2, 451, "NEEDS 4H OR 4L", "sw-needs", { "text-anchor": "middle" });

    // ----- terrain response dial (bottom) -----
    var terr = s("g", { class: "terrain", role: "radiogroup", "aria-label": "Terrain response" }, svg);
    inset(terr, 44, 468, W - 88, 164, 18);
    txt(terr, 70, 498, "TERRAIN RESPONSE", "cap");
    var nomatch = txt(terr, W - 70, 498, "", "terr-note", { "text-anchor": "end" });
    var MODES = ["auto", "slippery", "mud", "sand", "rock"], NAMES = { auto: "AUTO", slippery: "SLIPPERY", mud: "MUD", sand: "SAND", rock: "ROCK" };
    var modeHits = {}, modeG = {};
    var span = (W - 88 - 60) / MODES.length;
    MODES.forEach(function (m, i) {
      var cx = 44 + 30 + span * (i + 0.5), cy = 566;
      var g = s("g", { class: "terr-btn", transform: "translate(" + cx + "," + cy + ")" }, terr);
      var glow = s("rect", { x: -span / 2 + 10, y: -46, width: span - 20, height: 92, rx: 14, class: "terr-glow", filter: "url(#dg-glow)" }, g);
      s("rect", { x: -span / 2 + 8, y: -48, width: span - 16, height: 96, rx: 14, class: "terr-key" }, g);
      var ic = s("g", { class: "terr-ic", transform: "translate(0,-10)" }, g); ic.innerHTML = ICON[m];
      txt(g, 0, 34, NAMES[m], "terr-lbl", { "text-anchor": "middle" });
      var h = s("rect", { x: -span / 2 + 8, y: -48, width: span - 16, height: 96, rx: 14, fill: "transparent", class: "terr-hit", tabindex: "0", role: "radio", "aria-label": m + " mode" }, g);
      h.addEventListener("click", function () { fire({ type: "mode", to: m }, g); });
      h.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fire({ type: "mode", to: m }, g); } });
      rings.mode[m] = s("rect", { x: -span / 2 + 3, y: -53, width: span - 6, height: 106, rx: 17, class: "goal-ring" }, g);
      modeHits[m] = h; modeG[m] = g;
    });

    var cap = document.createElement("div"); cap.className = "dash-pool"; wrap.appendChild(cap);
    var capTc = document.createElement("span"); capTc.className = "dash-tcnote"; cap.appendChild(capTc);
    var capDice = document.createElement("span"); capDice.className = "dash-dice"; cap.appendChild(capDice);
    var capGoal = document.createElement("span"); capGoal.className = "dash-goalnote"; cap.prepend(capGoal);

    // ----- state + interactions -----
    var st = { p: null, g: null, tcT: 0, dragging: false };
    var api = { el: wrap, update: update, setGoal: function (goal) { st.goal = goal || null; if (st.p) update(st.g, st.p); } };

    function fire(a, node) {
      if (!st.p) return;
      if (node && node.animate && !reduced) node.animate([{ filter: "brightness(1.6)" }, { filter: "brightness(1)" }], { duration: 220 });
      var res = onAction(a);
      if (res && res.ok) {
        if (a.type === "locker") sfx.relay(); else if (a.type === "sway") sfx.click();
        else if (a.type === "mode") sfx.tick(); else if (a.type === "tire") { sfx.hiss(a.to === "H"); wrap.classList.remove("airing"); void wrap.offsetWidth; wrap.classList.add("airing"); }
        buzz(10);
      }
      return res;
    }

    function placeKnob(t) { var p = gateAt(t); knob.style.transform = "translate(" + p[0] + "px," + p[1] + "px)"; }

    // drag the shifter through the gate (grab anywhere on the plate near the knob)
    knob.addEventListener("pointerdown", function (e) {
      if (!st.p) return;
      st.dragging = true; knob.setPointerCapture(e.pointerId); wrap.classList.add("dragging"); e.preventDefault();
    });
    knob.addEventListener("pointermove", function (e) {
      if (!st.dragging) return;
      var pt = svgPoint(svg, e), t = gateProject(pt.x, pt.y);
      var k = nearestDetent(t); if (Math.abs(DETENT[k] - t) < 0.06) t = DETENT[k] + (t - DETENT[k]) * 0.35; // detents pull the knob in
      if (nearestDetent(st.tcT) !== k) sfx.tick();
      st.tcT = t; placeKnob(t);
      knobTxt.textContent = k;
      previewShift(k);
    });
    function endDrag() {
      if (!st.dragging) return;
      st.dragging = false; wrap.classList.remove("dragging");
      var to = nearestDetent(st.tcT);
      clearPreview();
      if (to !== st.p.tc) shiftTo(to);
      else { st.tcT = DETENT[to]; placeKnob(st.tcT); knobTxt.textContent = to; }
    }
    knob.addEventListener("pointerup", endDrag);
    knob.addEventListener("pointercancel", endDrag);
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
      else { st.tcT = DETENT[st.p.tc]; placeKnob(st.tcT); knobTxt.textContent = st.p.tc; }
    }
    function previewShift(to) {
      var lim = { "2H": 6, "4H": 4, "4L": 2 }[to] + (st.g.t ? st.g.t.bonus : 0);
      var used = st.g.t ? st.g.t.used + (to !== st.p.tc ? 1 : 0) : 0;
      wrap.classList.toggle("warn-end", to !== st.p.tc && used >= lim && !st.g.attempt);
      lamps.forEach(function (l, i) { l.g.classList.toggle("preview-off", i >= lim); });
      capTc.textContent = tcNote(to, st.p);
    }
    function clearPreview() { wrap.classList.remove("warn-end"); lamps.forEach(function (l) { l.g.classList.remove("preview-off"); }); if (st.p) capTc.textContent = tcNote(st.p.tc, st.p); }
    // the caption's first line: what this transfer case gives, and what the switches add (chunk 99)
    function tcNote(tc, p) {
      var tcv = window.MSGData.TC[tc], four = tc !== "2H", lk = (four && p.front ? 1 : 0) + (four && p.rear ? 1 : 0);
      return tc + ": " + tcv.actions + " actions · " + (tcv.rerolls ? tcv.rerolls + " reroll" + (tcv.rerolls === 1 ? "" : "s") + "/stage" : "no rerolls") + (lk ? " · lockers +" + (lk > 1 ? "2×" : "") + "d20" : "") + (four && p.sway ? " · sway free" : "");
    }

    // tire gauge: drag the needle or tap a label
    function gaugeAngle(e) { var pt = svgPoint(svg, e); return Math.atan2(pt.x - GX, GY - pt.y) * 180 / Math.PI; }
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
      var lim = game.t ? window.MSGEngine.limit(game) : 6, left = game.t ? window.MSGEngine.left(game) : 0;
      lamps.forEach(function (l, i) {
        l.g.style.display = i < Math.max(6, lim) ? "" : "none";
        l.g.classList.toggle("on", i < left);
        l.g.classList.toggle("gone", i >= lim);
      });
      lampBar.setAttribute("aria-label", left + " of " + lim + " actions left");
      dmgNum.textContent = String(p.damage);
      dmg.classList.toggle("hot", p.damage > 0);
      SWITCHES.forEach(function (d) {
        var on = d.id === "sway" ? p.sway : p[d.id], o = sw[d.id];
        o.g.classList.toggle("on", !!on); o.g.classList.toggle("locked", !four);
        o.g.setAttribute("aria-checked", String(!!on)); o.g.setAttribute("aria-disabled", String(!four));
        o.state.textContent = !four ? "" : on ? (d.id === "sway" ? "FREE" : "LOCKED") : "OFF"; // what each adds is in the caption
        // chunk 184: "LOCKED" is wider than the 88 units between switches ("LOCKEDLOCKED"): squeeze it to fit
        if (o.state.textContent === "LOCKED") { o.state.setAttribute("textLength", "78"); o.state.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
        else { o.state.removeAttribute("textLength"); o.state.removeAttribute("lengthAdjust"); }
      });
      needs4.style.opacity = four ? 0 : 1;
      if (!gDrag) needle.style.transform = "rotate(" + TIRE_ANG[p.tire] + "deg)";
      Object.keys(tireLbl).forEach(function (k) { tirePlate[k].classList.toggle("cur", k === p.tire); tireLbl[k].classList.toggle("cur", k === p.tire); });
      var n = window.MSGData.TIRE_D4[p.tire]; d4s.textContent = n + " × d4";
      gauge.setAttribute("aria-valuenow", String(n)); gauge.setAttribute("aria-valuetext", { H: "High", M: "Medium", L: "Low" }[p.tire]);
      wrap.dataset.tire = p.tire;
      var rg = window.MSGData.rigs.filter(function (r) { return r.id === p.rig; })[0];
      var href = rg ? rg.art : "";
      if (artImg.getAttribute("href") !== href) { if (href) artImg.setAttribute("href", href); else artImg.removeAttribute("href"); }
      if (!st.dragging) { st.tcT = DETENT[p.tc]; placeKnob(st.tcT); knobTxt.textContent = p.tc; }
      knob.setAttribute("aria-valuetext", p.tc);
      Object.keys(detentMarks).forEach(function (k) { detentMarks[k].classList.toggle("cur", k === p.tc); detentLbl[k].classList.toggle("cur", k === p.tc); });
      fourLamp.classList.toggle("on", four); lowLamp.classList.toggle("on", p.tc === "4L");
      Object.keys(modeHits).forEach(function (m) { modeHits[m].setAttribute("aria-checked", String(m === p.mode)); modeG[m].classList.toggle("on", m === p.mode); });
      var a = game.attempt, terrain = a ? a.terrain : null;
      var bad = terrain && p.mode !== "auto" && !window.MSGData.MODES.filter(function (m) { return m.id === p.mode; })[0].matches.includes(terrain);
      nomatch.textContent = bad ? "NO BONUS ON " + window.MSGData.TERRAIN[terrain].name.toUpperCase() : "";
      terr.classList.toggle("mismatch", !!bad);
      var spec = window.MSGEngine.poolSpec(game, p, terrain || "P");
      var counts = {}; spec.forEach(function (d) { counts[d.sides] = (counts[d.sides] || 0) + 1; });
      var parts = Object.keys(counts).sort(function (x, y) { return y - x; }).map(function (k) { return (counts[k] > 1 ? counts[k] + "×" : "") + "d" + k; });
      var modeNote = !terrain && p.mode !== "auto" ? " + d12 on " + p.mode + " stages" : "";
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
