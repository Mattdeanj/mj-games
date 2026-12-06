/* Mud, Steel & Glory: the 16 rigs, drawn (owner, 2026-12-05: one consistent drawn style, no photos).
   One generator, per-rig proportions and details. Side profile facing right, 320 x 180, on a dark
   topo backdrop. UMD: MSGRigs.svg(id, { bare }) -> SVG markup. tools/msg-rigs.mjs writes them to
   assets/rigs/<id>.svg so every <img> in the game can use them. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MSGRigs = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var GROUND = 150;

  // x: rear R .. front F. wr wheel radius. fa/ra axles. lift raises the body. belt/roof are heights
  // above the sill. ws windshield base x, rake how far back its top leans. pillars: x of door pillars.
  var RIGS = {
    "willys-mb":        { type: "open",   color: "#4f5a2a", F: 262, R: 74,  wr: 24, fa: 232, ra: 104, lift: 4,  belt: 30, roof: 34, ws: 190, rake: 2,  pillars: [], round: true, spare: "side", star: true },
    "toyota-fj40":      { type: "suv",    color: "#6fa6c0", top: "#eceae3", F: 268, R: 64, wr: 25, fa: 236, ra: 100, lift: 6,  belt: 34, roof: 40, ws: 190, rake: 6,  pillars: [160, 108], round: true, spare: "rear" },
    "chevy-k5":         { type: "suv",    color: "#a8322a", top: "#eceae3", F: 286, R: 40, wr: 26, fa: 250, ra: 84,  lift: 8,  belt: 38, roof: 36, ws: 196, rake: 14, pillars: [150, 96], stripe: "#eceae3" },
    "defender-classic": { type: "suv",    color: "#2f5a3d", top: "#eceae3", F: 278, R: 48, wr: 25, fa: 246, ra: 84,  lift: 8,  belt: 40, roof: 44, ws: 206, rake: 4,  pillars: [164, 112], spare: "rear", snorkel: true, rack: true },
    "toyota-older":     { type: "suv",    color: "#2e4a6b", F: 284, R: 40, wr: 26, fa: 250, ra: 82,  lift: 10, belt: 38, roof: 40, ws: 200, rake: 16, pillars: [156, 104], rearRound: 8, snorkel: true, rack: true },
    "humvee":           { type: "suv",    color: "#b9a57a", F: 290, R: 34, wr: 28, fa: 252, ra: 74,  lift: 6,  belt: 30, roof: 30, ws: 196, rake: 16, pillars: [146, 92], hoodDrop: 10, wide: true },
    "jeep-wrangler-jl": { type: "suv",    color: "#7c8389", top: "#1b1e21", F: 280, R: 52, wr: 28, fa: 248, ra: 88,  lift: 12, belt: 36, roof: 40, ws: 202, rake: 8,  pillars: [154, 106], spare: "rear", round: true, flares: true },
    "ford-bronco":      { type: "suv",    color: "#e07a2b", top: "#1b1e21", F: 284, R: 46, wr: 29, fa: 250, ra: 84,  lift: 14, belt: 36, roof: 40, ws: 204, rake: 10, pillars: [156, 106], spare: "rear", round: true, flares: true, lightbar: true },
    "toyota-trd-pro":   { type: "pickup", color: "#a6aa9c", F: 292, R: 30, wr: 27, fa: 256, ra: 76,  lift: 12, belt: 38, roof: 38, ws: 206, rake: 16, cab: 128, pillars: [164], snorkel: true, lightbar: true },
    "lexus-gx":         { type: "suv",    color: "#4f5b50", F: 286, R: 40, wr: 26, fa: 252, ra: 80,  lift: 10, belt: 38, roof: 38, ws: 206, rake: 16, pillars: [158, 106], rack: true, spare: "rear" },
    "suzuki-jimny":     { type: "suv",    color: "#d7c232", top: "#1b1e21", F: 254, R: 78, wr: 24, fa: 228, ra: 104, lift: 6,  belt: 32, roof: 40, ws: 196, rake: 6,  pillars: [138], round: true, spare: "rear" },
    "mercedes-g-class": { type: "suv",    color: "#3a3f45", F: 282, R: 46, wr: 26, fa: 248, ra: 84,  lift: 6,  belt: 40, roof: 42, ws: 208, rake: 4,  pillars: [160, 110], round: true, spare: "rear", chrome: true },
    "defender-new":     { type: "suv",    color: "#8c8f84", top: "#1b1e21", F: 286, R: 40, wr: 27, fa: 250, ra: 80,  lift: 8,  belt: 38, roof: 38, ws: 206, rake: 12, pillars: [158, 104], rearRound: 6, rack: true, spare: "rear" },
    "rivian-r1t":       { type: "pickup", color: "#2f6ea0", F: 290, R: 34, wr: 27, fa: 254, ra: 78,  lift: 8,  belt: 36, roof: 36, ws: 196, rake: 26, cab: 124, pillars: [160], ovalLights: true },
    "gmc-hummer-ev":    { type: "pickup", color: "#dfe0da", top: "#1b1e21", F: 294, R: 32, wr: 29, fa: 256, ra: 76,  lift: 12, belt: 36, roof: 38, ws: 206, rake: 14, cab: 132, pillars: [166], lightbar: true, flares: true },
    "cybertruck":       { type: "cyber",  color: "#b8bec4", F: 296, R: 30, wr: 27, fa: 258, ra: 76,  lift: 10, belt: 34, roof: 50, ws: 196, rake: 0,  pillars: [] }
  };

  function shade(hex, k) { // k < 0 darker, > 0 lighter
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); }
    return "#" + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }
  function P(pts) { return "M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + " Z"; }

  function backdrop(id) {
    var lines = "";
    for (var i = 0; i < 7; i++) {
      var y = 40 + i * 13, a = 6 + i * 2;
      lines += "<path d='M-10 " + y + " C 60 " + (y - a) + ", 110 " + (y + a) + ", 170 " + (y - a * 0.6) + " S 280 " + (y + a) + ", 330 " + (y - a * 0.4) + "' class='rg-topo'/>";
    }
    return "<defs><linearGradient id='bg-" + id + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#b4d0da'/><stop offset='.8' stop-color='#ece0c4'/><stop offset='1' stop-color='#e2d2b0'/></linearGradient>" +
      "<radialGradient id='glow-" + id + "' cx='.7' cy='.85' r='.6'><stop offset='0' stop-color='#ffb22e' stop-opacity='.18'/><stop offset='1' stop-color='#ffb22e' stop-opacity='0'/></radialGradient></defs>" +
      "<rect width='320' height='180' fill='url(#bg-" + id + ")'/><rect width='320' height='180' fill='url(#glow-" + id + ")'/>" +
      "<g fill='none' stroke='rgba(91,63,41,.12)' stroke-width='1'>" + lines.replace(/ class='rg-topo'/g, "") + "</g>" +
      "<path d='M0 " + GROUND + " H320 V180 H0 Z' fill='#7a5a3c'/><path d='M0 " + GROUND + " H320' stroke='#4a3220' stroke-width='2'/>" +
      "<g stroke='rgba(255,240,210,.3)' stroke-width='1.5'><path d='M12 160 h40 M90 168 h60 M190 158 h30 M240 170 h50'/></g>";
  }

  function wheel(x, r, s, id) {
    var y = GROUND - r, o = "";
    var circ = 2 * Math.PI * (r - 1.5), blocks = Math.round(circ / 7);
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r + 1.5) + "' fill='#0d0f11' stroke='#050607' stroke-width='1.5' stroke-dasharray='" + (circ / blocks * 0.62).toFixed(2) + " " + (circ / blocks * 0.38).toFixed(2) + "'/>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r - 1) + "' fill='#15181b'/>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r - 3.5) + "' fill='none' stroke='#262b31' stroke-width='4' stroke-dasharray='" + (circ / blocks * 0.5).toFixed(2) + " " + (circ / blocks * 0.5).toFixed(2) + "'/>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r * 0.62) + "' fill='none' stroke='rgba(255,255,255,.06)' stroke-width='1'/>";
    var rim = s.chrome ? "#c9ced3" : s.type === "open" ? s.color : "#6c747c";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r * 0.52) + "' fill='" + rim + "' stroke='#0b0d10' stroke-width='1.5'/>";
    if (s.type !== "open") o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r * 0.52 - 3) + "' fill='none' stroke='rgba(0,0,0,.35)' stroke-width='1.5' stroke-dasharray='2 2.6'/>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r * 0.16) + "' fill='#1b1e21'/>";
    return o;
  }

  function body(s, id) {
    var sill = GROUND - s.wr - 2 - s.lift, belt = sill - s.belt, roofY = belt - s.roof;
    var F = s.F, R = s.R, ws = s.ws, rk = s.rake, hoodFront = belt + (s.hoodDrop || 0);
    var dark = shade(s.color, -0.45), light = shade(s.color, 0.28), top = s.top || s.color;
    var o = "";
    o += "<ellipse cx='" + ((F + R) / 2) + "' cy='" + (GROUND + 2) + "' rx='" + ((F - R) / 2 + 8) + "' ry='6' fill='rgba(40,25,10,.45)'/>";
    // wheel wells behind the body
    var outline, glass = [], rr = s.rearRound || 0;
    if (s.type === "pickup") {
      var cab = s.cab;
      outline = [[R, sill], [R, belt + 2], [cab, belt + 2], [cab, roofY + 3], [cab + 4, roofY], [ws - rk, roofY], [ws, belt], [F - 6, hoodFront], [F, hoodFront + 8], [F, sill]];
      glass.push([[cab + 5, belt - 3], [cab + 7, roofY + 5], [ws - rk - 2, roofY + 5], [ws - 4, belt - 3]]);
    } else if (s.type === "cyber") {
      var peak = ws + 4;
      outline = [[R, sill], [R, belt - 4], [peak, belt - s.roof], [F, belt + 4], [F, sill]];
      glass.push([[peak - 70, belt - s.roof + 16], [peak - 4, belt - s.roof + 3], [peak + 46, belt - s.roof + 22], [peak + 40, belt - 2], [peak - 74, belt - 2]]);
    } else if (s.type === "open") {
      outline = [[R, sill], [R, belt], [ws, belt], [F - 4, hoodFront], [F, hoodFront + 8], [F, sill]];
    } else {
      outline = [[R, sill], [R, roofY + 4 + rr], [R + 2 + rr, roofY], [ws - rk, roofY], [ws, belt], [F - 6, hoodFront], [F, hoodFront + 8], [F, sill]];
      glass.push([[R + 6, belt - 3], [R + 7, roofY + 6 + rr * 0.5], [ws - rk - 2, roofY + 6], [ws - 4, belt - 3]]);
    }
    var path = P(outline);
    o += "<path d='" + path + "' fill='" + s.color + "' stroke='#08090b' stroke-width='2' stroke-linejoin='round'/>";
    // roof colour (two-tone): the part above the belt
    if (top !== s.color && s.type !== "open") {
      o += "<clipPath id='roof-" + id + "'><rect x='0' y='0' width='320' height='" + (belt - 3) + "'/></clipPath>";
      o += "<path d='" + path + "' fill='" + top + "' clip-path='url(#roof-" + id + ")'/>";
    }
    // shading: light from above
    o += "<linearGradient id='sh-" + id + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff' stop-opacity='.22'/><stop offset='.45' stop-color='#fff' stop-opacity='0'/><stop offset='1' stop-color='#000' stop-opacity='.38'/></linearGradient>";
    o += "<path d='" + path + "' fill='url(#sh-" + id + ")'/>";
    o += "<clipPath id='bc-" + id + "'><path d='" + path + "'/></clipPath><g clip-path='url(#bc-" + id + ")'>" +
      [s.fa, s.ra].map(function (x) { return "<circle cx='" + x + "' cy='" + (GROUND - s.wr) + "' r='" + (s.wr + 5) + "' fill='#07080a'/>"; }).join("") + "</g>";
    // a soft specular streak along the flank
    o += "<path d='M" + (R + 10) + " " + (belt + 4) + " H" + (F - 14) + "' stroke='#fff' stroke-opacity='.12' stroke-width='3' stroke-linecap='round'/>";
    if (s.stripe) o += "<rect x='" + (R + 4) + "' y='" + (belt + 10) + "' width='" + (F - R - 12) + "' height='4' fill='" + s.stripe + "' opacity='.9'/>";
    // glass + pillars
    glass.forEach(function (g) {
      o += "<path d='" + P(g) + "' fill='#0e1620' stroke='#050607' stroke-width='1.5'/>";
      o += "<path d='" + P([g[1], [g[1][0] + 30, g[1][1]], [g[0][0] + 22, g[0][1]], g[0]]) + "' fill='rgba(170,205,235,.10)'/>";
    });
    (s.pillars || []).forEach(function (x) { o += "<rect x='" + (x - 3) + "' y='" + (roofY + 4) + "' width='6' height='" + (belt - roofY - 4) + "' fill='" + (s.top && s.top !== s.color ? top : s.color) + "' stroke='#08090b' stroke-width='1'/>"; });
    // door lines + belt crease
    (s.pillars || []).forEach(function (x) { o += "<path d='M" + x + " " + belt + " V" + (sill - 2) + "' stroke='rgba(0,0,0,.45)' stroke-width='1.4'/>"; });
    o += "<path d='M" + (R + 4) + " " + (belt + 6) + " H" + (F - 8) + "' stroke='" + light + "' stroke-opacity='.35' stroke-width='1.2'/>";
    if (s.type === "pickup") o += "<path d='M" + (s.cab + 2) + " " + (belt + 2) + " V" + (sill - 2) + "' stroke='rgba(0,0,0,.5)' stroke-width='1.6'/><rect x='" + (R + 2) + "' y='" + (belt - 1) + "' width='" + (s.cab - R - 4) + "' height='4' fill='" + dark + "'/>";
    (s.pillars || []).forEach(function (x) { o += "<rect x='" + (x + 8) + "' y='" + (belt + 8) + "' width='9' height='2.5' rx='1' fill='" + dark + "'/>"; });
    if (s.type !== "open" && s.type !== "cyber") o += "<path d='M" + (ws - 2) + " " + (belt - 2) + " l-6 -7 h-6 v7 z' fill='#16191c'/>";
    // open jeep: windshield frame, seat, roll bar
    if (s.type === "open") {
      o += "<path d='M" + ws + " " + belt + " L" + (ws - 4) + " " + (belt - s.roof) + "' stroke='#1b1e21' stroke-width='5' stroke-linecap='round'/>";
      o += "<path d='M" + (ws + 2) + " " + (belt - 4) + " L" + (ws - 2) + " " + (belt - s.roof + 6) + "' stroke='rgba(170,205,235,.35)' stroke-width='3'/>";
      o += "<path d='M" + (R + 30) + " " + belt + " q2 -16 12 -18' stroke='#2b2f33' stroke-width='7' fill='none' stroke-linecap='round'/>";
      o += "<circle cx='" + (ws - 18) + "' cy='" + (belt - 8) + "' r='7' fill='none' stroke='#1b1e21' stroke-width='3'/>";
    }
    if (s.star) o += "<g transform='translate(" + ((R + ws) / 2) + "," + (belt + 15) + ")'><circle r='9' fill='none' stroke='#eceae3' stroke-width='1.6'/><path d='M0 -7 L2 -2 L7 -2 L3 1 L4.5 6.5 L0 3 L-4.5 6.5 L-3 1 L-7 -2 L-2 -2 Z' fill='#eceae3'/></g>";
    // fender flares
    [s.fa, s.ra].forEach(function (x) {
      var r = s.wr + (s.flares ? 8 : 5), cy = GROUND - s.wr;
      o += "<path d='M" + (x - r) + " " + (cy + 2) + " A" + r + " " + r + " 0 0 1 " + (x + r) + " " + (cy + 2) + "' fill='none' stroke='" + (s.flares ? "#16191c" : dark) + "' stroke-width='" + (s.flares ? 7 : 4) + "'/>";
    });
    // bumpers, rock sliders
    o += "<rect x='" + (F - 4) + "' y='" + (sill - 12) + "' width='12' height='12' rx='2' fill='" + (s.chrome ? "#9aa1a8" : "#16191c") + "'/>";
    o += "<rect x='" + (R - 7) + "' y='" + (sill - 11) + "' width='10' height='11' rx='2' fill='#16191c'/>";
    o += "<rect x='" + (s.ra + s.wr + 6) + "' y='" + (sill - 2) + "' width='" + Math.max(0, s.fa - s.ra - 2 * s.wr - 12) + "' height='5' rx='2' fill='#16191c'/>";
    // lights
    if (s.round) o += "<circle cx='" + (F - 2) + "' cy='" + (hoodFront + 10) + "' r='5' fill='#fff4d6' stroke='#08090b' stroke-width='1.5'/>";
    else if (s.ovalLights) o += "<ellipse cx='" + (F - 2) + "' cy='" + (hoodFront + 9) + "' rx='3' ry='6' fill='#fff4d6' stroke='#08090b' stroke-width='1.2'/>";
    else o += "<rect x='" + (F - 8) + "' y='" + (hoodFront + 6) + "' width='9' height='5' rx='1.5' fill='#fff4d6' stroke='#08090b' stroke-width='1.2'/>";
    o += "<rect x='" + (R - 1) + "' y='" + (belt + 4) + "' width='4' height='9' fill='#ff5f4d'/>";
    // extras
    if (s.spare === "rear") o += "<rect x='" + (R - 12) + "' y='" + (belt - 4) + "' width='11' height='" + (s.wr * 1.7) + "' rx='5' fill='#121417' stroke='#050607' stroke-width='1.5'/>";
    if (s.spare === "side") o += "<circle cx='" + (R + 18) + "' cy='" + (belt + 14) + "' r='13' fill='#121417' stroke='#050607' stroke-width='1.5'/><circle cx='" + (R + 18) + "' cy='" + (belt + 14) + "' r='6' fill='" + s.color + "'/>";
    if (s.rack) o += "<rect x='" + (R + 6) + "' y='" + (roofY - 7) + "' width='" + (ws - rk - R - 10) + "' height='3' fill='#16191c'/>" + [R + 12, (R + ws - rk) / 2, ws - rk - 8].map(function (x) { return "<rect x='" + x + "' y='" + (roofY - 6) + "' width='3' height='6' fill='#16191c'/>"; }).join("");
    if (s.lightbar) o += "<rect x='" + (ws - rk - 26) + "' y='" + (roofY - 6) + "' width='26' height='5' rx='1.5' fill='#16191c'/><rect x='" + (ws - rk - 24) + "' y='" + (roofY - 5) + "' width='22' height='2.5' fill='#fff4d6' opacity='.85'/>";
    if (s.snorkel) o += "<path d='M" + (ws + 18) + " " + (belt + 16) + " L" + (ws + 12) + " " + (belt + 2) + " L" + (ws - rk + 9) + " " + (roofY + 4) + " L" + (ws - rk + 11) + " " + (roofY - 4) + "' fill='none' stroke='#16191c' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/>";
    if (s.wide) o += "<path d='M" + (ws - 40) + " " + (belt + 2) + " h36' stroke='rgba(0,0,0,.35)' stroke-width='2'/>";
    // wheels on top
    o += wheel(s.ra, s.wr, s, id) + wheel(s.fa, s.wr, s, id);
    return o;
  }

  // ---------- hand-drawn rigs (owner, 2026-12-06: "make all the trucks look like how they do in real life") ----------
  // Each is drawn to its real proportions at about 48 units per metre (ground at y=150, facing right).
  function arch(x, cy, r, sill) { var dx = Math.sqrt(Math.max(0, r * r - (cy - sill) * (cy - sill))); return " L" + (x - dx).toFixed(1) + " " + sill + " A" + r + " " + r + " 0 0 1 " + (x + dx).toFixed(1) + " " + sill; }
  function trapArch(x, sill, top, wb, wt) { return " L" + (x - wb) + " " + sill + " L" + (x - wt) + " " + top + " L" + (x + wt) + " " + top + " L" + (x + wb) + " " + sill; }
  function tire(x, r, rim, uid, k) {
    var y = GROUND - r, o = "", n = Math.round(r * 1.25);
    o += "<g>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + r + "' fill='#1a1b1d'/>";
    for (var i = 0; i < n; i++) { // tread blocks around the edge
      var a = i / n * Math.PI * 2, a2 = a + Math.PI / n * 0.9;
      var p = function (ang, rr) { return (x + Math.cos(ang) * rr).toFixed(1) + " " + (y + Math.sin(ang) * rr).toFixed(1); };
      o += "<path d='M" + p(a, r - 0.5) + " L" + p(a2, r - 0.5) + " L" + p(a2, r - 4) + " L" + p(a, r - 4) + "Z' fill='#2a2c2f'/>";
    }
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r - 4.5) + "' fill='#202225'/>";
    o += "<circle cx='" + x + "' cy='" + y + "' r='" + (r - 6) + "' fill='none' stroke='#2c2f33' stroke-width='1'/>"; // sidewall lettering ring
    var rr = r * 0.56;
    if (rim.style === "steel") {
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + rr + "' fill='" + rim.color + "' stroke='#3a3a3a' stroke-width='1'/>";
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + (rr * 0.72) + "' fill='none' stroke='rgba(0,0,0,.25)' stroke-width='1.2'/>";
      for (var j = 0; j < 6; j++) { var b = j / 6 * Math.PI * 2; o += "<circle cx='" + (x + Math.cos(b) * rr * 0.5).toFixed(1) + "' cy='" + (y + Math.sin(b) * rr * 0.5).toFixed(1) + "' r='1' fill='#333'/>"; }
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + (rr * 0.3) + "' fill='" + shade(rim.color, -0.25) + "'/>";
    } else {
      var spokes = rim.spokes || 6;
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + rr + "' fill='" + shade(rim.color, -0.45) + "'/>";
      for (var q = 0; q < spokes; q++) {
        var c = q / spokes * Math.PI * 2 + 0.3, w = Math.PI / spokes * 0.55;
        var P2 = function (ang, rad) { return (x + Math.cos(ang) * rad).toFixed(1) + " " + (y + Math.sin(ang) * rad).toFixed(1); };
        o += "<path d='M" + P2(c - w * 0.6, rr * 0.3) + " L" + P2(c - w, rr * 0.92) + " L" + P2(c + w, rr * 0.92) + " L" + P2(c + w * 0.6, rr * 0.3) + "Z' fill='" + rim.color + "'/>";
      }
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + rr + "' fill='none' stroke='" + rim.color + "' stroke-width='2'/>";
      if (rim.style === "beadlock") for (var t = 0; t < 16; t++) { var e = t / 16 * Math.PI * 2; o += "<circle cx='" + (x + Math.cos(e) * (rr + 0.2)).toFixed(1) + "' cy='" + (y + Math.sin(e) * (rr + 0.2)).toFixed(1) + "' r='0.7' fill='#111'/>"; }
      o += "<circle cx='" + x + "' cy='" + y + "' r='" + (rr * 0.26) + "' fill='" + shade(rim.color, -0.2) + "' stroke='#111' stroke-width='.8'/>";
    }
    o += "<path d='M" + (x - r * 0.7) + " " + (y - r * 0.55) + " A" + r + " " + r + " 0 0 1 " + (x + r * 0.2) + " " + (y - r * 0.92) + "' fill='none' stroke='rgba(255,255,255,.10)' stroke-width='2'/>";
    return o + "</g>";
  }
  function well(x, cy, R, sill) { var dx = Math.sqrt(Math.max(0, R * R - (cy - sill) * (cy - sill))); return "<path d='M" + (x - dx).toFixed(1) + " " + sill + " A" + R + " " + R + " 0 0 1 " + (x + dx).toFixed(1) + " " + sill + " Z' fill='#16130f'/>"; }
  function trapWell(x, sill, top, wb, wt) { return "<path d='M" + (x - wb) + " " + sill + " L" + (x - wt) + " " + top + " L" + (x + wt) + " " + top + " L" + (x + wb) + " " + sill + " Z' fill='#16130f'/>"; }
  function flareRound(x, cy, R, color, w, bottom) {
    var a = R + 2, dy = cy - bottom, dx = Math.sqrt(Math.max(0, a * a - dy * dy));
    return "<path d='M" + (x - dx).toFixed(1) + " " + bottom + " A" + a + " " + a + " 0 0 1 " + (x + dx).toFixed(1) + " " + bottom + "' fill='none' stroke='" + color + "' stroke-width='" + (w || 5) + "'/>";
  }
  function flareSquare(x, cy, R, color, w, bottom) {
    var a = R + 3;
    return "<path d='M" + (x - a) + " " + bottom + " L" + (x - a + 1) + " " + (cy - R * 0.5) + " Q" + (x - a + 3) + " " + (cy - a) + " " + (x - R * 0.55) + " " + (cy - a) + " L" + (x + R * 0.55) + " " + (cy - a) + " Q" + (x + a - 3) + " " + (cy - a) + " " + (x + a - 1) + " " + (cy - R * 0.5) + " L" + (x + a) + " " + bottom + "' fill='none' stroke='" + color + "' stroke-width='" + (w || 6.5) + "' stroke-linejoin='round'/>";
  }
  function glass(pts, uid) {
    return "<path d='" + P(pts) + "' fill='url(#gl" + uid + ")' stroke='#111' stroke-width='1.2' stroke-linejoin='round'/>";
  }
  function defsFor(uid) {
    return "<defs><linearGradient id='gl" + uid + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#3d5263'/><stop offset='1' stop-color='#141c23'/></linearGradient>" +
      "<linearGradient id='sh" + uid + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff' stop-opacity='.30'/><stop offset='.22' stop-color='#fff' stop-opacity='.06'/><stop offset='.55' stop-color='#000' stop-opacity='0'/><stop offset='1' stop-color='#000' stop-opacity='.35'/></linearGradient>" +
      "<linearGradient id='rf" + uid + "' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#fff' stop-opacity='0'/><stop offset='.5' stop-color='#fff' stop-opacity='.22'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></linearGradient></defs>";
  }
  function paint(path, color, uid, extraTop) {
    // body colour, optional top colour above a line, then shading clipped to the body
    var o = "<clipPath id='bd" + uid + "'><path d='" + path + "'/></clipPath>";
    o += "<path d='" + path + "' fill='" + color + "'/>";
    if (extraTop) o += "<g clip-path='url(#bd" + uid + ")'>" + extraTop + "</g>";
    o += "<path d='" + path + "' fill='url(#sh" + uid + ")'/>";
    return o;
  }
  function outline(path) { return "<path d='" + path + "' fill='none' stroke='#141210' stroke-width='1.6' stroke-linejoin='round'/>"; }
  function shadowUnder(a, b) { return "<ellipse cx='" + ((a + b) / 2) + "' cy='" + (GROUND + 1.5) + "' rx='" + ((b - a) / 2 + 10) + "' ry='5' fill='rgba(40,25,10,.4)'/>"; }
  function line(d, c, w, op) { return "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='" + (w || 1) + "'" + (op != null ? " stroke-opacity='" + op + "'" : "") + " stroke-linecap='round' stroke-linejoin='round'/>"; }
  function rect(x, y, w, h, fill, rx, extra) { return "<rect x='" + x + "' y='" + y + "' width='" + w + "' height='" + h + "' rx='" + (rx || 0) + "' fill='" + fill + "'" + (extra || "") + "/>"; }

  var DETAIL = {
    // 2021+ Ford Bronco 4-door (Badlands): squared flares, black hardtop, round lamps in the grille, trail sights, rear-mounted spare
    "ford-bronco": function (uid) {
      var C = "#d8661f", fa = 238, ra = 97, r = 22, sill = 122, cy = 128, R = 27;
      var body = "M47 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L282 " + sill + " L282 94 Q282 89 275 89 L206 87 L191 62 L58 61 Q49 61 48 68 Z";
      var o = shadowUnder(40, 290);
      o += rect(33, 72, 14, 46, "#1d1e20", 6) + line("M36 76 V114 M40 74 V116 M44 76 V114", "#2c2e31", 1.4);
      o += paint(body, C, uid, rect(0, 0, 207, 88, "#1c1d1f")) + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[201, 86], [188, 65], [154, 65], [154, 86]], uid) + glass([[148, 86], [148, 65], [111, 65], [110, 86]], uid) + glass([[104, 86], [104, 65], [62, 65], [57, 86]], uid);
      o += "<path d='M188 65 L170 65 L178 86 L195 86 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M50 95 H278", "#fff", 1.4, 0.35) + line("M50 96.5 H278", "#000", 1, 0.25);
      o += line("M205 88 V120 M151 88 V120 M107 88 L107 102", "#000", 1.1, 0.5);
      o += rect(160, 99, 9, 2.6, "#1c1d1f", 1) + rect(115, 99, 9, 2.6, "#1c1d1f", 1) + line("M52 112 H276", "#000", 1, 0.25);
      o += "<path d='M204 87 l-2 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#1c1d1f'/>";
      o += rect(266, 84, 6, 4, "#1c1d1f", 1);
      [ra, fa].forEach(function (x) { o += flareSquare(x, cy, R, "#1c1d1f", 7, sill + 3); });
      o += rect(128, 120, 78, 6, "#1c1d1f", 2);
      o += rect(276, 108, 16, 13, "#1c1d1f", 2) + rect(288, 112, 4, 4, "#b33a26", 1) + rect(40, 110, 10, 12, "#1c1d1f", 2);
      o += "<circle cx='280' cy='97' r='4.2' fill='#fff6d8' stroke='#1c1d1f' stroke-width='1.6'/>" + rect(47, 70, 3, 22, "#b33a26", 1);
      o += rect(70, 92, 7, 6, "none", 1, " stroke='rgba(0,0,0,.35)' stroke-width='.8'");
      o += outline(body);
      o += tire(ra, r, { color: "#3b3f44", spokes: 6, style: "beadlock" }, uid) + tire(fa, r, { color: "#3b3f44", spokes: 6, style: "beadlock" }, uid);
      return o;
    },
    // 2018+ Jeep Wrangler JL Unlimited: trapezoid flares, flat fenders, upright hinged windshield, exposed door hinges, round headlamp
    "jeep-wrangler-jl": function (uid) {
      var C = "#5d6369", fa = 236, ra = 91, r = 21, sill = 121, top = 101;
      var body = "M47 " + sill + trapArch(ra, sill, top, 27, 19) + trapArch(fa, sill, top, 27, 19) + " L283 " + sill + " L283 89 L278 85 L209 84 L197 60 L56 59 Q47 59 47 66 Z";
      var o = shadowUnder(40, 290);
      o += rect(33, 70, 14, 46, "#1d1e20", 6) + line("M36 74 V112 M40 72 V114 M44 74 V112", "#2c2e31", 1.4);
      o += paint(body, C, uid, rect(0, 0, 210, 84, "#1c1d1f")) + trapWell(ra, sill, top, 27, 19) + trapWell(fa, sill, top, 27, 19);
      o += glass([[204, 83], [194, 63], [162, 63], [162, 83]], uid) + glass([[156, 83], [156, 63], [119, 63], [119, 83]], uid) + glass([[113, 83], [113, 63], [60, 63], [56, 83]], uid);
      o += "<path d='M194 63 L178 63 L186 83 L201 83 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M209 84 L198 61", "#1c1d1f", 2.2);
      o += line("M206 85 V119 M159 85 V119 M116 85 V102", "#000", 1.1, 0.5);
      [[202, 90], [202, 108], [156, 90], [156, 108]].forEach(function (h) { o += rect(h[0], h[1], 5, 4.5, "#1c1d1f", 1); });
      o += rect(167, 92, 9, 2.6, "#1c1d1f", 1) + rect(123, 92, 9, 2.6, "#1c1d1f", 1);
      o += "<path d='M206 84 l-1 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#1c1d1f'/>";
      o += line("M272 86 L266 64", "#1c1d1f", 0.9) + rect(271, 86, 6, 3, "#1c1d1f", 1);
      [ra, fa].forEach(function (x) { o += "<path d='M" + (x - 31) + " " + (sill + 3) + " L" + (x - 22) + " " + (top - 3) + " L" + (x + 22) + " " + (top - 3) + " L" + (x + 31) + " " + (sill + 3) + "' fill='none' stroke='#1c1d1f' stroke-width='7' stroke-linejoin='round'/>"; });
      o += rect(122, 119, 78, 6, "#1c1d1f", 2);
      o += rect(278, 107, 15, 13, "#1c1d1f", 2) + rect(40, 108, 10, 12, "#1c1d1f", 2);
      o += "<circle cx='282' cy='94' r='5' fill='#fff6d8' stroke='#1c1d1f' stroke-width='2'/>" + rect(47, 86, 3, 14, "#b33a26", 1);
      o += line("M282 90 V120", "#1c1d1f", 2);
      o += outline(body);
      o += tire(ra, r, { color: "#2b2e32", spokes: 5 }, uid) + tire(fa, r, { color: "#2b2e32", spokes: 5 }, uid);
      return o;
    },
    // Toyota FJ40 Land Cruiser hardtop: short wheelbase, white top with rounded corners and wrap-around rear windows, fender mirrors, round lamps, steel wheels
    "toyota-fj40": function (uid) {
      var C = "#6fa5c0", fa = 230, ra = 120, r = 19, sill = 119, cy = 131, R = 24;
      var body = "M87 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L272 " + sill + " L272 93 Q271 88 265 88 L215 86 L210 60 Q209 55 203 55 L97 55 Q87 55 87 65 Z";
      var o = shadowUnder(80, 280);
      o += paint(body, C, uid, "<path d='M0 0 H216 V86 H0 Z' fill='#f1efe8'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[210, 84], [206, 62], [180, 62], [180, 84]], uid) + glass([[174, 84], [174, 62], [134, 62], [134, 84]], uid) + glass([[128, 84], [128, 62], [99, 62], [93, 66], [93, 84]], uid);
      o += line("M199 62 V84", "#f1efe8", 2) + "<path d='M206 62 L192 62 L199 84 L210 84 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M90 96 H268", "#fff", 1.3, 0.4) + line("M90 97.5 H268", "#000", 1, 0.25);
      o += line("M214 87 V117 M177 87 V117", "#000", 1.1, 0.5) + rect(184, 92, 8, 2.4, "#c9ccd0", 1);
      o += line("M252 88 L247 75", "#c9ccd0", 1.4) + "<circle cx='246' cy='73' r='3.2' fill='#d9dde1' stroke='#555' stroke-width='.8'/>";
      o += rect(265, 110, 14, 8, "#2a2a2a", 1.5) + rect(80, 110, 10, 8, "#2a2a2a", 1.5);
      o += "<circle cx='270' cy='95' r='4.6' fill='#fff6d8' stroke='#c9ccd0' stroke-width='1.8'/>" + "<circle cx='269' cy='103' r='1.8' fill='#f0a24a'/>";
      o += "<circle cx='88' cy='98' r='2.2' fill='#b33a26'/>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, shade(C, -0.25), 3, sill + 1); });
      o += outline(body);
      o += tire(ra, r, { color: "#e7e3d8", style: "steel" }, uid) + tire(fa, r, { color: "#e7e3d8", style: "steel" }, uid);
      return o;
    },
    // Mercedes-Benz G-Class (W463): slab sides, near-vertical glass, drip rails, fender-top indicators, exposed hinges, rub strip, covered spare
    "mercedes-g-class": function (uid) {
      var C = "#2b2e33", fa = 236, ra = 97, r = 20, sill = 121, cy = 130, R = 25;
      var body = "M50 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L281 " + sill + " L281 91 L278 88 L216 86 L213 57 L54 55 Q50 55 50 59 Z";
      var o = shadowUnder(40, 290);
      o += rect(35, 68, 15, 46, "#1b1c1e", 7) + rect(37, 72, 11, 38, "#9aa0a6", 5) + "<circle cx='42.5' cy='88' r='3' fill='none' stroke='#2b2e33' stroke-width='1'/>";
      o += paint(body, C, uid) + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += rect(54, 58, 160, 27, "#141516", 2);
      o += glass([[211, 84], [209, 61], [172, 61], [172, 84]], uid) + glass([[167, 84], [167, 61], [128, 61], [128, 84]], uid) + glass([[123, 84], [123, 61], [58, 61], [58, 84]], uid);
      o += "<path d='M209 61 L194 61 L198 84 L211 84 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M214 56.5 L52 54.5", "#000", 1.6, 0.6) + line("M55 88 H278", "#fff", 1.2, 0.3);
      [[126, 206], [56, 68], [266, 279]].forEach(function (sg) { o += rect(sg[0], 101, sg[1] - sg[0], 3.5, "#141516", 1); });
      o += line("M214 87 V119 M170 87 V119 M126 87 V102", "#000", 1, 0.6);
      [[211, 90], [211, 108], [166, 90], [166, 108]].forEach(function (h) { o += rect(h[0], h[1], 4, 5, "#141516", 1); });
      o += rect(177, 92, 9, 2.4, "#bfc4c9", 1) + rect(133, 92, 9, 2.4, "#bfc4c9", 1);
      o += "<path d='M216 84 l-1 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#141516'/>";
      o += rect(256, 82, 13, 5, "#bfc4c9", 2) + rect(259, 83, 7, 3, "#f0a24a", 1);
      [ra, fa].forEach(function (x) { o += flareSquare(x, cy, R, shade(C, 0.14), 5, sill + 2); });
      o += rect(124, 121, 84, 4, "#141516", 2);
      o += rect(276, 108, 14, 13, "#141516", 2) + rect(43, 109, 9, 12, "#141516", 2);
      o += "<circle cx='280' cy='96' r='4.5' fill='#fff6d8' stroke='#bfc4c9' stroke-width='1.6'/>" + rect(50, 88, 3, 12, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#c4c9ce", spokes: 6 }, uid) + tire(fa, r, { color: "#c4c9ce", spokes: 6 }, uid);
      return o;
    },
    // Land Rover Defender 110 (classic): white roof with alpine windows, flat bonnet and wings, near-vertical screen, snorkel, rack, galvanised bumper, wolf wheels
    "defender-classic": function (uid) {
      var C = "#2f5a3d", fa = 235, ra = 101, r = 20, sill = 120, cy = 130, R = 25;
      var body = "M55 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L277 " + sill + " L277 92 Q277 89 273 89 L219 88 L215 58 Q214 54 209 54 L63 54 Q55 54 55 61 Z";
      var o = shadowUnder(42, 288);
      o += rect(41, 70, 14, 44, "#1b1c1e", 6) + line("M44 74 V110 M48 72 V112 M52 74 V110", "#2b2d30", 1.4);
      o += paint(body, C, uid, "<path d='M0 0 H220 V88 H0 Z' fill='#efede6'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += rect(66, 49, 146, 4, "#26282b", 1) + [74, 112, 150, 196].map(function (x) { return rect(x, 49, 3, 6, "#26282b"); }).join("");
      [[72, 100], [114, 140], [156, 186]].forEach(function (a) { o += glass([[a[0], 56.5], [a[1], 56.5], [a[1], 59.5], [a[0], 59.5]], uid); });
      o += glass([[212, 85], [209, 63], [180, 63], [180, 85]], uid) + glass([[174, 85], [174, 63], [140, 63], [140, 85]], uid) + glass([[132, 85], [132, 63], [64, 63], [62, 85]], uid);
      o += "<path d='M209 63 L196 63 L200 85 L212 85 Z' fill='url(#rf" + uid + ")'/>" + line("M98 63 V85", "#efede6", 2);
      o += line("M58 96 H274", "#000", 1, 0.3) + line("M219 89 V118 M177 89 V118 M135 89 V102", "#000", 1, 0.5);
      [[215, 92], [215, 106], [173, 92], [173, 106]].forEach(function (h) { o += rect(h[0], h[1], 4, 5, "#1b1c1e", 1); });
      o += rect(184, 95, 8, 2.4, "#1b1c1e", 1) + rect(142, 95, 8, 2.4, "#1b1c1e", 1);
      o += "<path d='M232 104 L227 89 L221 60 L222 52' fill='none' stroke='#1b1c1e' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/>" + rect(218, 47, 9, 6, "#1b1c1e", 2);
      o += "<path d='M218 88 l-1 -8 q0 -2 -2 -2 h-6 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#1b1c1e'/>";
      o += line("M224 88 Q248 86 272 89", "#000", 0.9, 0.35);
      [ra, fa].forEach(function (x) { o += flareSquare(x, cy, R, "#1b1c1e", 5, sill + 2); });
      o += rect(128, 119, 82, 5, "#1b1c1e", 2) + rect(272, 107, 15, 12, "#a9adb0", 1.5) + rect(46, 108, 10, 11, "#a9adb0", 1.5);
      o += rect(273, 92, 4, 10, "#2a2a2a", 1) + "<circle cx='276' cy='97' r='4.3' fill='#fff6d8' stroke='#2a2a2a' stroke-width='1.4'/>" + rect(55, 92, 3, 8, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#c8cbcd", style: "steel" }, uid) + tire(fa, r, { color: "#c8cbcd", style: "steel" }, uid);
      return o;
    },
    // Land Rover Defender 110 (2020+): softer box, black floating roof with alpine light, square rear side panel, short overhangs, black cladding
    "defender-new": function (uid) {
      var C = "#a3a08e", fa = 246, ra = 101, r = 21, sill = 120, cy = 129, R = 26;
      var body = "M47 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L287 " + sill + " L287 101 Q287 92 279 90 L223 86 L205 58 Q203 55 198 55 L60 55 Q49 55 48 64 Z";
      var o = shadowUnder(38, 296);
      o += rect(34, 70, 14, 44, "#1b1c1e", 6) + line("M37 74 V110 M41 72 V112 M45 74 V110", "#2b2d30", 1.4);
      o += paint(body, C, uid, "<path d='M0 0 H230 V60 H0 Z' fill='#1b1c1e'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += "<g clip-path='url(#bd" + uid + ")'>" + rect(52, 60, 172, 26, "#1b1c1e", 2) + "</g>";
      o += glass([[217, 84], [203, 62], [172, 62], [172, 84]], uid) + glass([[166, 84], [166, 62], [129, 62], [129, 84]], uid);
      o += rect(60, 62, 62, 22, C, 3) + rect(60, 62, 62, 22, "url(#sh" + uid + ")", 3) + rect(60, 62, 62, 22, "none", 3, " stroke='#1b1c1e' stroke-width='1.4'");
      o += glass([[66, 56], [118, 56], [118, 59], [66, 59]], uid);
      o += "<path d='M203 62 L188 62 L196 84 L211 84 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M52 88 H282", "#fff", 1.1, 0.3) + line("M222 88 V118 M169 88 V118 M126 88 V102", "#000", 1, 0.5);
      o += rect(177, 93, 10, 2.4, "#1b1c1e", 1) + rect(134, 93, 10, 2.4, "#1b1c1e", 1);
      o += "<path d='M222 85 l-2 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#1b1c1e'/>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, "#1b1c1e", 5, sill + 1); });
      o += rect(50, 115, 236, 6, "#1b1c1e", 2);
      o += rect(281, 106, 9, 14, "#1b1c1e", 2) + rect(42, 106, 8, 14, "#1b1c1e", 2);
      o += rect(278, 92, 9, 7, "#fff6d8", 3, " stroke='#1b1c1e' stroke-width='1.4'") + rect(48, 70, 3, 18, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#c4c9ce", spokes: 5 }, uid) + tire(fa, r, { color: "#c4c9ce", spokes: 5 }, uid);
      return o;
    },
    // Willys MB (1942): open tub with the door cut-out, flat fenders, fold-down screen, seat backs and wheel, rear spare, pioneer tools, white star
    "willys-mb": function (uid) {
      var C = "#55602f", fa = 212, ra = 115, r = 17, sill = 124, cy = 133, R = 21;
      var body = "M81 " + sill + arch(ra, cy, R, sill) + " L" + (fa - 22) + " " + sill + " L" + (fa - 22) + " 112 L" + (fa + 26) + " 110 L" + (fa + 26) + " " + sill + " L241 " + sill + " L241 102 L193 100 L190 102 L183 103 Q177 113 166 113 L151 113 Q144 113 141 105 L86 104 Q81 104 81 109 Z";
      var o = shadowUnder(70, 250);
      o += rect(70, 92, 12, 32, "#1b1c1e", 5) + line("M73 95 V121 M77 94 V122", "#2b2d30", 1.3);
      o += line("M193 100 L190 66", "#3b4322", 4) + line("M190 70 L188 98", "rgba(190,215,235,.5)", 2.2) + line("M186 66 L194 66", "#3b4322", 3);
      o += line("M156 104 L152 86 Q151 82 155 82 L161 82", "#3e3a2c", 6) + "<ellipse cx='178' cy='94' rx='2.5' ry='8' fill='none' stroke='#1b1c1e' stroke-width='2'/>" + line("M178 94 L188 100", "#1b1c1e", 2);
      o += paint(body, C, uid) + well(ra, cy, R, sill);
      o += "<path d='M" + (fa - 22) + " 112 L" + (fa + 26) + " 110' stroke='" + shade(C, -0.35) + "' stroke-width='2'/>";
      o += line("M95 113 H136", "#8a6a44", 2.4) + "<path d='M136 110 l6 3 l-6 3 z' fill='#8e9296'/>" + line("M98 118 H128", "#8a6a44", 2) + "<path d='M94 115 h6 v6 h-6 z' fill='#8e9296'/>";
      o += "<g transform='translate(216,111)'><circle r='5.2' fill='none' stroke='#f1efe8' stroke-width='1'/><path d='M0 -4 L1.2 -1.2 L4 -1.2 L1.8 .6 L2.6 3.6 L0 1.8 L-2.6 3.6 L-1.8 .6 L-4 -1.2 L-1.2 -1.2 Z' fill='#f1efe8'/></g>";
      o += "<circle cx='238' cy='105' r='3' fill='#e8e2c8' stroke='#1b1c1e' stroke-width='1'/>" + rect(236, 118, 12, 6, C, 1, " stroke='#1b1c1e' stroke-width='1'") + rect(76, 118, 8, 6, C, 1, " stroke='#1b1c1e' stroke-width='1'");
      o += line("M241 104 V122", "#1b1c1e", 1.4) + line("M84 104 V110", "#000", 0.8, 0.4) + rect(239, 103, 4, 17, "#2b3018", 1) + line("M240 106 V118 M242 106 V118", "#55602f", 0.7);
      o += "<text x='216' y='121' font-family='Arial,sans-serif' font-size='4' font-weight='700' fill='#f1efe8' text-anchor='middle'>USA 20128</text>";
      o += outline(body);
      o += tire(ra, r, { color: C, style: "steel" }, uid) + tire(fa, r, { color: C, style: "steel" }, uid);
      return o;
    },
    // Chevrolet K5 Blazer (square body): long hood, white removable top, big rear side glass, square-cut arches, chrome bumpers and trim, rally wheels
    "chevy-k5": function (uid) {
      var C = "#b02a22", fa = 241, ra = 114, r = 20, sill = 119, top = 102;
      var body = "M55 " + sill + trapArch(ra, sill, top, 28, 24) + trapArch(fa, sill, top, 28, 24) + " L282 " + sill + " L282 92 Q281 88 275 88 L199 86 L188 62 L61 61 Q55 61 55 67 Z";
      var o = shadowUnder(44, 292);
      o += paint(body, C, uid, "<path d='M0 0 H200 V86 H0 Z' fill='#efede6'/>") + trapWell(ra, sill, top, 28, 24) + trapWell(fa, sill, top, 28, 24);
      o += glass([[194, 84], [185, 64], [153, 64], [153, 84]], uid) + glass([[146, 84], [146, 64], [66, 64], [60, 84]], uid);
      o += line("M180 64 V84", "#efede6", 2) + "<path d='M185 64 L170 64 L178 84 L192 84 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M58 86.5 H200", "#d6dade", 1.4) + line("M58 98 H279", "#000", 1.2, 0.3) + line("M58 99.5 H279", "#fff", 1, 0.3);
      o += line("M199 88 V117 M150 88 V117", "#000", 1, 0.5) + rect(158, 92, 9, 2.4, "#d6dade", 1);
      o += "<path d='M198 85 l-1 -9 h-7 v6 q0 2 2 2 z' fill='#d6dade' stroke='#555' stroke-width='.6'/>";
      o += rect(268, 96, 6, 3, "#f0a24a", 1) + rect(57, 96, 5, 3, "#b33a26", 1);
      o += rect(276, 106, 14, 9, "#d6dade", 2, " stroke='#777' stroke-width='.8'") + rect(46, 106, 11, 9, "#d6dade", 2, " stroke='#777' stroke-width='.8'");
      o += rect(278, 91, 5, 9, "#fff6d8", 1, " stroke='#555' stroke-width='1'");
      o += outline(body);
      o += tire(ra, r, { color: "#d6dade", style: "steel" }, uid) + tire(fa, r, { color: "#d6dade", style: "steel" }, uid);
      return o;
    },
    // Toyota Tacoma TRD Pro (double cab, short bed): sloping hood with scoop, raked glass, bed rails, snorkel, black flares and wheels
    "toyota-trd-pro": function (uid) {
      var C = "#a7ab9e", fa = 244, ra = 89, r = 20, sill = 120, cy = 130, R = 25;
      var body = "M31 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L290 " + sill + " L290 97 Q289 91 281 89 L213 84 L191 62 L135 61 Q129 61 128 66 L127 84 L34 84 Q31 84 31 88 Z";
      var o = shadowUnder(24, 298);
      o += paint(body, C, uid) + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[205, 82], [189, 64], [161, 64], [161, 82]], uid) + glass([[155, 82], [155, 64], [135, 64], [132, 82]], uid);
      o += "<path d='M189 64 L175 64 L185 82 L199 82 Z' fill='url(#rf" + uid + ")'/>";
      o += rect(31, 83, 96, 3, shade(C, -0.35), 1) + line("M34 88 V118", "#000", 1, 0.45) + line("M127 86 V118 M158 84 V118 M207 85 V118", "#000", 1, 0.5);
      o += line("M36 96 H284", "#fff", 1.1, 0.3) + line("M36 97.5 H284", "#000", 0.9, 0.22);
      o += rect(166, 92, 9, 2.4, "#1b1c1e", 1) + rect(137, 92, 8, 2.4, "#1b1c1e", 1);
      o += "<path d='M226 84 L230 80.5 L246 81.5 L248 85 Z' fill='" + shade(C, -0.2) + "' stroke='#1b1c1e' stroke-width='.8'/>";
      o += "<path d='M216 103 L211 86 L195 62 L196 55' fill='none' stroke='#1b1c1e' stroke-width='4.5' stroke-linecap='round' stroke-linejoin='round'/>" + rect(192, 51, 8, 5, "#1b1c1e", 2);
      o += "<path d='M206 82 l-2 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#1b1c1e'/>";
      o += "<text x='60' y='93' font-family='Arial,sans-serif' font-size='6' font-weight='800' fill='#1b1c1e' text-anchor='middle' opacity='.75'>TRD PRO</text>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, "#1b1c1e", 4.5, sill + 1); });
      o += rect(128, 119, 78, 5, "#1b1c1e", 2);
      o += rect(285, 106, 9, 14, "#1b1c1e", 2) + rect(25, 108, 9, 11, "#1b1c1e", 2);
      o += rect(276, 89, 12, 5, "#fff6d8", 2, " stroke='#1b1c1e' stroke-width='1.2'") + rect(31, 88, 3, 12, "#b33a26", 1);
      o += rect(287, 95, 3, 10, "#1b1c1e", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#2b2e32", spokes: 6 }, uid) + tire(fa, r, { color: "#2b2e32", spokes: 6 }, uid);
      return o;
    },
    // Toyota Land Cruiser 80: big rounded box, overfenders, blacked-out pillars, roof rails, rub strip, snorkel
    "toyota-older": function (uid) {
      var C = "#6e2226", fa = 240, ra = 103, r = 20, sill = 120, cy = 130, R = 25;
      var body = "M48 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L280 " + sill + " L280 95 Q279 89 271 89 L206 86 L190 61 Q188 59 183 59 L57 59 Q48 59 48 67 Z";
      var o = shadowUnder(38, 290);
      o += paint(body, C, uid) + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += "<g clip-path='url(#bd" + uid + ")'>" + rect(50, 62, 158, 23, "#18191b") + "</g>";
      o += glass([[202, 84], [189, 64], [166, 64], [166, 84]], uid) + glass([[160, 84], [160, 64], [124, 64], [124, 84]], uid) + glass([[117, 84], [117, 64], [62, 64], [59, 84]], uid);
      o += "<path d='M189 64 L175 64 L184 84 L198 84 Z' fill='url(#rf" + uid + ")'/>";
      o += rect(60, 54, 126, 3, "#18191b", 1) + [66, 120, 176].map(function (x) { return rect(x, 54, 3, 6, "#18191b"); }).join("");
      [[124, 208], [52, 76], [266, 278]].forEach(function (sg) { o += rect(sg[0], 100, sg[1] - sg[0], 4, "#18191b", 1); });
      o += line("M206 87 V118 M163 87 V118 M121 87 V102", "#000", 1, 0.5);
      o += rect(170, 93, 9, 2.4, "#c4c9ce", 1) + rect(128, 93, 9, 2.4, "#c4c9ce", 1);
      o += "<path d='M217 104 L212 87 L196 61 L197 53' fill='none' stroke='#18191b' stroke-width='4.5' stroke-linecap='round' stroke-linejoin='round'/>" + rect(193, 49, 8, 5, "#18191b", 2);
      o += "<path d='M205 84 l-2 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#18191b'/>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, shade(C, -0.25), 6, sill + 1); });
      o += rect(275, 106, 10, 14, "#9aa0a6", 2) + rect(42, 106, 9, 13, "#9aa0a6", 2);
      o += rect(273, 90, 8, 6, "#fff6d8", 1.5, " stroke='#18191b' stroke-width='1.2'") + rect(274, 97, 6, 3, "#f0a24a", 1) + rect(48, 88, 3, 10, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#c4c9ce", spokes: 6 }, uid) + tire(fa, r, { color: "#c4c9ce", spokes: 6 }, uid);
      return o;
    },
    // Lexus GX 550 Overtrail: long flat roof, thick D-pillar, black roof and cladding, tall spindle grille, slim lamps, rack
    "lexus-gx": function (uid) {
      var C = "#6b6452", fa = 242, ra = 105, r = 20, sill = 120, cy = 130, R = 25;
      var body = "M47 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L286 " + sill + " L286 97 Q285 90 276 89 L216 86 L197 60 L55 58 Q47 58 47 66 Z";
      var o = shadowUnder(36, 296);
      o += paint(body, C, uid, "<path d='M0 0 H230 V61 H0 Z' fill='#18191b'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += "<g clip-path='url(#bd" + uid + ")'>" + rect(50, 61, 166, 24, "#18191b") + "</g>";
      o += glass([[211, 84], [195, 63], [168, 63], [168, 84]], uid) + glass([[162, 84], [162, 63], [124, 63], [124, 84]], uid) + glass([[118, 84], [118, 63], [80, 63], [84, 84]], uid);
      o += "<path d='M195 63 L180 63 L190 84 L205 84 Z' fill='url(#rf" + uid + ")'/>";
      o += rect(58, 53, 132, 3, "#18191b", 1) + [62, 124, 184].map(function (x) { return rect(x, 53, 3, 6, "#18191b"); }).join("");
      o += line("M52 90 H282", "#fff", 1.1, 0.32) + line("M215 87 V113 M165 87 V113 M121 87 V102", "#000", 1, 0.5);
      o += rect(172, 93, 10, 2.4, "#18191b", 1) + rect(129, 93, 10, 2.4, "#18191b", 1);
      o += "<path d='M214 84 l-2 -8 q0 -2 -2 -2 h-7 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#18191b'/>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, "#18191b", 5, sill + 1); });
      o += rect(48, 113, 238, 7, "#18191b", 2);
      o += "<path d='M281 92 L287 95 L287 116 L280 118 Z' fill='#18191b'/>" + rect(270, 89, 12, 3, "#fff6d8", 1.5, " stroke='#18191b' stroke-width='1'") + rect(47, 74, 3, 16, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#2b2e32", spokes: 6, style: "beadlock" }, uid) + tire(fa, r, { color: "#2b2e32", spokes: 6, style: "beadlock" }, uid);
      return o;
    },
    // Suzuki Jimny (JB74): tiny upright box, drip rails, round lamps, square black flares, black roof, steel wheels, rear spare
    "suzuki-jimny": function (uid) {
      var C = "#d9c232", fa = 220, ra = 112, r = 17, sill = 124, cy = 133, R = 21;
      var body = "M80 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L248 " + sill + " L248 97 Q247 92 242 92 L197 90 L191 68 L85 67 Q80 67 80 72 Z";
      var o = shadowUnder(66, 256);
      o += rect(66, 76, 14, 42, "#1b1c1e", 6) + line("M69 80 V114 M73 78 V116 M77 80 V114", "#2b2d30", 1.3);
      o += paint(body, C, uid, "<path d='M0 0 H198 V90 H0 Z' fill='#1b1c1e'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[193, 88], [188, 71], [152, 71], [152, 88]], uid) + glass([[145, 88], [145, 71], [88, 71], [86, 88]], uid);
      o += "<path d='M188 71 L176 71 L182 88 L193 88 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M191 67.5 L84 66.5", "#000", 1.4, 0.6) + line("M83 99 H245", "#000", 1, 0.25);
      o += line("M196 91 V122 M149 91 V122", "#000", 1, 0.5) + rect(156, 96, 8, 2.4, "#1b1c1e", 1);
      o += "<path d='M196 88 l-1 -7 q0 -2 -2 -2 h-6 q-2 0 -2 2 v4 q0 2 2 2 z' fill='#1b1c1e'/>";
      [ra, fa].forEach(function (x) { o += flareSquare(x, cy, R, "#1b1c1e", 5.5, sill + 2); });
      o += rect(242, 110, 11, 12, "#1b1c1e", 2) + rect(73, 112, 9, 10, "#1b1c1e", 2);
      o += "<circle cx='246' cy='99' r='4.3' fill='#fff6d8' stroke='#1b1c1e' stroke-width='1.6'/>" + rect(80, 96, 3, 12, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#3a3d41", style: "steel" }, uid) + tire(fa, r, { color: "#3a3d41", style: "steel" }, uid);
      return o;
    },
    // AM General HMMWV (4-door hardtop): long wheelbase, sloped slatted nose, flat roof and sloping rear deck, small armoured glass, portal hubs, tan
    "humvee": function (uid) {
      var C = "#b9a57a", fa = 246, ra = 88, r = 22, sill = 116, top = 98;
      var body = "M62 " + sill + trapArch(ra, sill, top, 30, 24) + trapArch(fa, sill, top, 30, 24) + " L283 " + sill + " L283 101 L270 90 L211 86 L204 64 L122 62 L74 84 L63 87 Z";
      var o = shadowUnder(54, 292);
      o += paint(body, C, uid) + trapWell(ra, sill, top, 30, 24) + trapWell(fa, sill, top, 30, 24);
      o += glass([[201, 82], [197, 67], [172, 67], [172, 82]], uid) + glass([[166, 82], [166, 67], [136, 67], [136, 82]], uid) + glass([[118, 66], [130, 66], [130, 82], [84, 82]], uid);
      o += "<path d='M197 67 L186 67 L190 82 L199 82 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M272 91 L283 101 M268 92.5 L279 102.5 M264 94 L275 104 M260 95.5 L271 105.5", "#2b2618", 1.6, 0.8);
      o += line("M66 92 H270", "#000", 1, 0.25) + line("M206 88 V114 M169 88 V114 M133 88 V102", "#000", 1.2, 0.55);
      o += rect(177, 90, 3, 7, "#2b2618", 1) + rect(140, 90, 3, 7, "#2b2618", 1);
      o += "<path d='M207 84 l-3 -12 h-8 v9 q0 2 2 2 z' fill='#2b2618'/>" + line("M90 62 L87 40", "#2b2618", 1);
      o += rect(277, 104, 14, 9, "#3b3523", 1.5) + rect(55, 104, 10, 9, "#3b3523", 1.5) + rect(280, 94, 4, 5, "#e8e2c8", 1) + rect(62, 90, 3, 5, "#b33a26", 1);
      o += outline(body);
      [ra, fa].forEach(function (x) { o += tire(x, r, { color: "#9a8a62", style: "steel" }, uid) + "<circle cx='" + x + "' cy='" + (GROUND - r) + "' r='4' fill='#6f6446' stroke='#2b2618' stroke-width='1'/>"; });
      return o;
    },
    // GMC Hummer EV pickup: long wheelbase, upright stance, black roof with sky panels, sail panels to a short bed, squared flares, front light bar
    "gmc-hummer-ev": function (uid) {
      var C = "#e3e3dc", fa = 252, ra = 87, r = 21, sill = 119, cy = 129, R = 26;
      var body = "M27 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L292 " + sill + " L292 92 Q291 86 283 85 L218 82 L205 58 L130 56 Q125 56 123 60 L118 82 L30 82 Q27 82 27 86 Z";
      var o = shadowUnder(18, 300);
      o += paint(body, C, uid, "<path d='M0 0 H214 V61 H0 Z' fill='#18191b'/>") + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[213, 80], [202, 62], [171, 62], [171, 80]], uid) + glass([[165, 80], [165, 62], [131, 62], [125, 80]], uid);
      o += rect(140, 57, 26, 3, "#2e3a44", 1) + rect(172, 57, 26, 3, "#2e3a44", 1);
      o += "<path d='M202 62 L188 62 L196 80 L209 80 Z' fill='url(#rf" + uid + ")'/>";
      o += rect(28, 81, 90, 3, "#18191b", 1) + line("M30 96 H286", "#000", 1.2, 0.3) + line("M30 97.5 H286", "#fff", 1, 0.5);
      o += line("M216 83 V117 M168 83 V117 M121 83 V117", "#000", 1, 0.45) + rect(176, 90, 10, 2.4, "#18191b", 1) + rect(132, 90, 10, 2.4, "#18191b", 1);
      o += "<path d='M216 80 l-2 -8 q0 -2 -2 -2 h-8 q-2 0 -2 2 v5 q0 2 2 2 z' fill='#18191b'/>";
      [ra, fa].forEach(function (x) { o += flareSquare(x, cy, R, "#18191b", 7, sill + 3); });
      o += rect(120, 118, 100, 5, "#18191b", 2) + rect(286, 106, 9, 14, "#18191b", 2) + rect(21, 106, 9, 13, "#18191b", 2);
      o += rect(283, 86, 9, 2.4, "#ffffff", 1, " stroke='#18191b' stroke-width='.6'") + rect(286, 90, 5, 6, "#fff6d8", 1) + rect(27, 86, 3, 14, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#2b2e32", spokes: 7, style: "beadlock" }, uid) + tire(fa, r, { color: "#2b2e32", spokes: 7, style: "beadlock" }, uid);
      return o;
    },
    // Rivian R1T: smooth body, steeply raked glass into a short cab, stadium-oval headlamps, gear tunnel door, flush handles
    "rivian-r1t": function (uid) {
      var C = "#3a6f97", fa = 250, ra = 84, r = 20, sill = 119, cy = 129, R = 25;
      var body = "M27 " + sill + arch(ra, cy, R, sill) + arch(fa, cy, R, sill) + " L292 " + sill + " L292 101 Q292 90 281 88 L223 84 L192 60 Q188 57 181 57 L146 58 Q133 60 129 67 L127 82 L31 82 Q27 82 27 88 Z";
      var o = shadowUnder(18, 300);
      o += paint(body, C, uid) + well(ra, cy, R, sill) + well(fa, cy, R, sill);
      o += glass([[215, 82], [191, 62], [168, 61], [168, 82]], uid) + glass([[162, 82], [162, 61], [146, 61], [134, 67], [132, 82]], uid);
      o += "<path d='M191 62 L178 62 L194 82 L208 82 Z' fill='url(#rf" + uid + ")'/>";
      o += rect(28, 81, 99, 2.4, shade(C, -0.4), 1) + line("M32 94 H284", "#fff", 1.2, 0.3);
      o += line("M220 85 V117 M165 85 V117 M128 85 V117 M116 86 V117 M116 86 H127 M116 117 H128", "#000", 1, 0.45);
      o += rect(172, 90, 12, 2, shade(C, -0.35), 1) + rect(138, 90, 12, 2, shade(C, -0.35), 1);
      o += "<path d='M218 82 l-3 -6 q-1 -2 -3 -2 h-6 q-2 0 -2 2 v3 q0 2 2 2 z' fill='#18191b'/>";
      [ra, fa].forEach(function (x) { o += flareRound(x, cy, R, "#18191b", 3.5, sill + 1); });
      o += rect(48, 116, 238, 4, "#18191b", 2);
      o += "<ellipse cx='287' cy='95' rx='3' ry='7' fill='#fff6d8' stroke='#18191b' stroke-width='1.2'/>" + line("M282 89 H292", "#ffffff", 1.6) + rect(27, 84, 3, 8, "#b33a26", 1);
      o += outline(body);
      o += tire(ra, r, { color: "#5c6168", spokes: 5 }, uid) + tire(fa, r, { color: "#5c6168", spokes: 5 }, uid);
      return o;
    },
    // Tesla Cybertruck: one stainless wedge from nose to tail, angular cladded arches, light bar, aero wheel covers
    "cybertruck": function (uid) {
      var C = "#b9bfc5", fa = 256, ra = 74, r = 21, sill = 117, top = 99;
      var hexArch = function (x) { return " L" + (x - 31) + " " + sill + " L" + (x - 25) + " " + (top + 7) + " L" + (x - 14) + " " + top + " L" + (x + 14) + " " + top + " L" + (x + 25) + " " + (top + 7) + " L" + (x + 31) + " " + sill; };
      var body = "M25 " + sill + hexArch(ra) + hexArch(fa) + " L295 " + sill + " L295 101 L292 96 L170 63 L25 82 Z";
      var o = shadowUnder(18, 302);
      o += "<linearGradient id='br" + uid + "' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#fff' stop-opacity='0'/><stop offset='.5' stop-color='#fff' stop-opacity='.18'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></linearGradient>";
      o += paint(body, C, uid) + "<path d='" + body + "' fill='url(#br" + uid + ")'/>";
      [ra, fa].forEach(function (x) { o += "<path d='M" + (x - 31) + " " + sill + " L" + (x - 25) + " " + (top + 7) + " L" + (x - 14) + " " + top + " L" + (x + 14) + " " + top + " L" + (x + 25) + " " + (top + 7) + " L" + (x + 31) + " " + sill + " Z' fill='#16130f'/>"; });
      o += glass([[236, 84], [171, 66], [128, 72], [118, 84]], uid);
      o += "<path d='M171 66 L160 67.5 L186 84 L200 84 Z' fill='url(#rf" + uid + ")'/>";
      o += line("M26 86 H248", "#000", 1, 0.35) + line("M168 86 V116 M120 86 V116", "#000", 1, 0.45);
      [ra, fa].forEach(function (x) { o += "<path d='M" + (x - 35) + " " + (sill + 1) + " L" + (x - 28) + " " + (top + 5) + " L" + (x - 16) + " " + (top - 3) + " L" + (x + 16) + " " + (top - 3) + " L" + (x + 28) + " " + (top + 5) + " L" + (x + 35) + " " + (sill + 1) + "' fill='none' stroke='#2a2c2f' stroke-width='5' stroke-linejoin='miter'/>"; });
      o += rect(110, 114, 108, 4, "#2a2c2f", 1);
      o += line("M262 87 L295 96", "#ffffff", 1.8) + line("M25 82 L25 88", "#ff4b3a", 2.4);
      o += "<path d='M232 82 l-1 -5 h-7 l1 5 z' fill='#2a2c2f'/>";
      o += outline(body);
      [ra, fa].forEach(function (x) { var y = GROUND - r; o += tire(x, r, { color: "#3a3d41", spokes: 6 }, uid) + "<polygon points='" + [0, 1, 2, 3, 4, 5].map(function (k) { var a = k / 6 * Math.PI * 2 + 0.5; return (x + Math.cos(a) * r * 0.58).toFixed(1) + "," + (y + Math.sin(a) * r * 0.58).toFixed(1); }).join(" ") + "' fill='#4a4e53' stroke='#202225' stroke-width='1'/>"; });
      return o;
    }
  };

  function svg(id, opts) {
    opts = opts || {};
    var s = RIGS[id] || RIGS["jeep-wrangler-jl"], uid = id.replace(/[^a-z0-9]/g, "");
    var art = DETAIL[id] ? defsFor(uid) + DETAIL[id](uid) : body(s, uid);
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180' role='img' aria-label='" + id.replace(/-/g, " ") + "'>" +
      (opts.bare ? "" : backdrop(uid)) + art + "</svg>";
  }

  return { svg: svg, ids: Object.keys(RIGS), specs: RIGS };
});
