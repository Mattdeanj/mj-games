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
    return "<defs><linearGradient id='bg-" + id + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#1e252c'/><stop offset='.75' stop-color='#11151a'/><stop offset='1' stop-color='#0b0d10'/></linearGradient>" +
      "<radialGradient id='glow-" + id + "' cx='.7' cy='.85' r='.6'><stop offset='0' stop-color='#ffb22e' stop-opacity='.18'/><stop offset='1' stop-color='#ffb22e' stop-opacity='0'/></radialGradient></defs>" +
      "<rect width='320' height='180' fill='url(#bg-" + id + ")'/><rect width='320' height='180' fill='url(#glow-" + id + ")'/>" +
      "<g fill='none' stroke='rgba(220,232,242,.06)' stroke-width='1'>" + lines.replace(/ class='rg-topo'/g, "") + "</g>" +
      "<path d='M0 " + GROUND + " H320 V180 H0 Z' fill='#0a0c0e'/><path d='M0 " + GROUND + " H320' stroke='rgba(255,178,46,.25)' stroke-width='1'/>" +
      "<g stroke='rgba(255,255,255,.05)' stroke-width='1'><path d='M12 160 h40 M90 168 h60 M190 158 h30 M240 170 h50'/></g>";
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
    o += "<ellipse cx='" + ((F + R) / 2) + "' cy='" + (GROUND + 2) + "' rx='" + ((F - R) / 2 + 8) + "' ry='6' fill='rgba(0,0,0,.6)'/>";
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

  function svg(id, opts) {
    opts = opts || {};
    var s = RIGS[id] || RIGS["jeep-wrangler-jl"], uid = id.replace(/[^a-z0-9]/g, "");
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 180' role='img' aria-label='" + id.replace(/-/g, " ") + "'>" +
      (opts.bare ? "" : backdrop(uid)) + body(s, uid) + "</svg>";
  }

  return { svg: svg, ids: Object.keys(RIGS), specs: RIGS };
});
