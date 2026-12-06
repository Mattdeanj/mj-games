/* Mud, Steel & Glory: gear card art, drawn as one family of line icons (owner, 2026-12-05:
   no photos). Each icon sits in a 64x64 box centred on 0,0, stroked in light steel with one
   accent fill in its group colour. tools/msg-gear.mjs writes assets/gear/<id>.svg.
   UMD: MSGGearArt.svg(id, group) -> SVG markup; MSGGearArt.GROUPS -> { group: { label, color } } */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MSGGearArt = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var GROUPS = {
    dice: { label: "Dice", color: "#f0a24a" },
    terrain: { label: "Terrain", color: "#6aa9cf" },
    save: { label: "Recovery", color: "#7fbf6a" },
    damage: { label: "Armour", color: "#e0714d" },
    move: { label: "Drive", color: "#5fb8b0" },
    rival: { label: "Rivals", color: "#d87aa0" }
  };
  // a = accent-filled shape, l = light line work
  function gearRing(cx, cy, r, teeth) {
    var d = "";
    for (var i = 0; i < teeth * 2; i++) {
      var a0 = i / (teeth * 2) * Math.PI * 2, a1 = (i + 1) / (teeth * 2) * Math.PI * 2, rr = i % 2 ? r : r + 4;
      d += (i ? "L" : "M") + (cx + Math.cos(a0) * rr).toFixed(1) + " " + (cy + Math.sin(a0) * rr).toFixed(1) + " L" + (cx + Math.cos(a1) * rr).toFixed(1) + " " + (cy + Math.sin(a1) * rr).toFixed(1);
    }
    return d + "Z";
  }
  function tire(r, blocks) {
    var o = "<circle r='" + r + "' class='l'/><circle r='" + (r * 0.55) + "' class='l'/>";
    for (var i = 0; i < blocks; i++) { var a = i / blocks * Math.PI * 2; o += "<path d='M" + (Math.cos(a) * r).toFixed(1) + " " + (Math.sin(a) * r).toFixed(1) + " L" + (Math.cos(a) * (r - 6)).toFixed(1) + " " + (Math.sin(a) * (r - 6)).toFixed(1) + "' class='l'/>"; }
    return o;
  }
  var ICONS = {
    "re-gear-kit": "<path d='" + gearRing(-8, -6, 13, 9) + "' class='a'/><circle cx='-8' cy='-6' r='5' class='l'/><path d='" + gearRing(13, 13, 8, 7) + "' class='l'/><circle cx='13' cy='13' r='3' class='l'/>",
    "portal-axels": tire(17, 10) + "<rect x='-7' y='-26' width='14' height='22' rx='3' class='a'/><path d='M0 -4 V0' class='l'/>",
    "traction-boards": "<g transform='rotate(-20)'><rect x='-24' y='-14' width='48' height='12' rx='3' class='a'/><rect x='-24' y='4' width='48' height='12' rx='3' class='l'/><path d='M-18 -14 v-4 M-8 -14 v-4 M2 -14 v-4 M12 -14 v-4 M-18 16 v4 M-8 16 v4 M2 16 v4 M12 16 v4' class='l'/></g>",
    "air-lockers": "<circle r='16' class='a'/><circle r='7' class='l'/><path d='M-16 0 H-26 M16 0 H26 M0 16 V26' class='l'/><path d='M4 -26 L-4 -14 H4 L-4 -2' class='l'/>",
    "beadlock-wheels": "<circle r='24' class='l'/><circle r='17' class='a'/>" + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) { var a = i / 12 * Math.PI * 2; return "<circle cx='" + (Math.cos(a) * 20.5).toFixed(1) + "' cy='" + (Math.sin(a) * 20.5).toFixed(1) + "' r='1.6' class='dot'/>"; }).join("") + "<circle r='6' class='l'/>",
    "coilovers": "<rect x='-6' y='-28' width='12' height='14' rx='3' class='a'/><path d='M0 -14 V26 M-8 26 H8' class='l'/><path d='M-13 -10 L13 -4 M-13 -2 L13 4 M-13 6 L13 12 M-13 14 L13 20' class='l'/>",
    "mud-tires": tire(18, 9) + "<path d='M-26 22 q8 -8 16 0 t16 0 t16 0' class='a-line'/><circle cx='20' cy='-20' r='3' class='a'/><circle cx='-21' cy='-18' r='2' class='a'/>",
    "limited-slip-differential": "<circle r='17' class='l'/><path d='" + gearRing(0, 0, 9, 8) + "' class='a'/><path d='M-24 -24 l8 8 M24 -24 l-8 8 M-24 24 l8 -8 M24 24 l-8 -8' class='l'/>",
    "40s-with-a-lift": tire(20, 12) + "<text x='0' y='6' class='num'>40</text><path d='M-28 -12 V-26 M-32 -22 l4 -4 l4 4' class='a-line'/>",
    "snorkel": "<path d='M-14 26 V-6 Q-14 -20 0 -20 H12' class='l thick'/><rect x='8' y='-27' width='18' height='14' rx='3' class='a'/><path d='M-24 14 q6 -5 12 0 t12 0' class='a-line'/>",
    "studded-tires": tire(18, 9) + [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { var a = (i + 0.5) / 9 * Math.PI * 2; return "<circle cx='" + (Math.cos(a) * 15).toFixed(1) + "' cy='" + (Math.sin(a) * 15).toFixed(1) + "' r='1.6' class='dot'/>"; }).join("") + "<path d='M22 -26 v12 M16 -20 h12 M18 -24 l8 8 M26 -24 l-8 8' class='a-line'/>",
    "winch": "<rect x='-24' y='-14' width='30' height='24' rx='5' class='a'/><path d='M-24 -6 H6 M-24 2 H6' class='l'/><path d='M6 -2 H20 q6 0 6 6 v4 a5 5 0 1 1 -8 4' class='l'/>",
    "shovel": "<path d='M-20 22 L8 -6' class='l thick'/><path d='M8 -6 L4 -16 L16 -28 L28 -16 L16 -4 Z' class='a'/><path d='M-26 16 L-14 28' class='l'/>",
    "spare-tire": tire(18, 9) + "<circle cx='18' cy='-18' r='9' class='a'/><path d='M18 -23 v10 M13 -18 h10' class='dark'/>",
    "zip-ties": "<path d='M-20 6 a18 14 0 1 1 26 10' class='l thick'/><rect x='2' y='10' width='12' height='9' rx='2' class='a'/><path d='M14 14 H28' class='l'/><path d='M-14 -4 l4 0 M-8 -12 l4 2 M2 -16 l3 4' class='l'/>",
    "roll-cage": "<path d='M-26 24 V-6 Q-26 -22 -10 -22 H14 Q26 -22 26 -6 V24' class='l thick'/><path d='M-26 4 H26 M-10 -22 L-26 4 M14 -22 L26 4' class='l'/><rect x='-8' y='6' width='16' height='18' rx='3' class='a'/>",
    "skid-plates": "<path d='M-26 -10 H26 L18 14 Q0 22 -18 14 Z' class='a'/><circle cx='-16' cy='-2' r='2' class='dark-dot'/><circle cx='16' cy='-2' r='2' class='dark-dot'/><circle cx='0' cy='8' r='2' class='dark-dot'/><path d='M-22 -18 l-4 -6 M0 -18 v-8 M22 -18 l4 -6' class='l'/>",
    "spotter": "<circle cx='-4' cy='-18' r='7' class='a'/><path d='M-4 -11 V12 M-4 12 L-14 28 M-4 12 L6 28 M-4 -4 L-18 6 M-4 -4 L12 -20' class='l'/><path d='M16 -26 l6 6 M18 -14 l8 0' class='a-line'/>",
    "v8-swap": "<path d='M-22 -10 L-10 -22 H10 L22 -10 V14 H-22 Z' class='a'/><text x='0' y='8' class='num dark'>V8</text><path d='M-22 2 H-28 M22 2 H28 M-14 14 V22 M14 14 V22' class='l'/>",
    "gas-cans": "<path d='M-16 -16 L-6 -26 H18 V26 H-16 Z' class='a'/><path d='M-6 -26 L-12 -32 M2 -26 V-20 H12 V-26' class='l'/><path d='M-10 -6 L12 18 M12 -6 L-10 18' class='dark'/>",
    "drone-survey": "<rect x='-8' y='-6' width='16' height='12' rx='3' class='a'/><path d='M-8 -2 L-20 -14 M8 -2 L20 -14 M-8 2 L-20 14 M8 2 L20 14' class='l'/><ellipse cx='-20' cy='-14' rx='8' ry='2.5' class='l'/><ellipse cx='20' cy='-14' rx='8' ry='2.5' class='l'/><ellipse cx='-20' cy='14' rx='8' ry='2.5' class='l'/><ellipse cx='20' cy='14' rx='8' ry='2.5' class='l'/><path d='M-6 26 L0 18 L6 26' class='a-line'/>",
    "rooftop-tent": "<path d='M-24 6 L0 -22 L24 6 Z' class='a'/><path d='M0 -22 V6 M-6 6 L0 -4 L6 6' class='dark'/><path d='M-28 12 H28 M-20 12 V20 M20 12 V20' class='l'/>",
    "tow-strap": "<path d='M-20 0 C -8 -14, 8 14, 20 0' class='a-line thick'/><path d='M-30 -8 a8 8 0 1 0 0 16 M30 -8 a8 8 0 1 1 0 16' class='l'/><path d='M-24 -8 v16 M24 -8 v16' class='l'/>"
  };
  function styled(markup, c) {
    var L = "fill:none;stroke:#f3e9d6;stroke-width:3;stroke-linecap:round;stroke-linejoin:round";
    var S = {
      "l thick": L + ";stroke-width:5", "l": L, "a": "fill:" + c + ";stroke:#241a12;stroke-width:2",
      "a-line thick": "fill:none;stroke:" + c + ";stroke-width:5;stroke-linecap:round", "a-line": "fill:none;stroke:" + c + ";stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round",
      "dot": "fill:#f3e9d6", "dark-dot": "fill:#241a12", "dark": "fill:none;stroke:#241a12;stroke-width:3;stroke-linecap:round",
      "num dark": "font:800 15px system-ui,sans-serif;fill:#241a12;text-anchor:middle", "num": "font:800 15px system-ui,sans-serif;fill:#f3e9d6;text-anchor:middle"
    };
    return markup.replace(/class='([^']+)'/g, function (m, k) { return "style='" + (S[k] || "") + "'"; });
  }
  var TERRAIN_ACCENT = { M: "#c08a5a", S: "#e9bf62", R: "#b3bac1", W: "#4aa8ef", N: "#e3eef7" };
  function svg(id, group, terrain) {
    var g = GROUPS[group] || GROUPS.dice, c = TERRAIN_ACCENT[terrain] || g.color, uid = id.replace(/[^a-z0-9]/g, "");
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 120' role='img' aria-label='" + id.replace(/-/g, " ") + "'>" +
      "<defs><radialGradient id='bg" + uid + "' cx='.5' cy='.45' r='.7'><stop offset='0' stop-color='" + c + "' stop-opacity='.28'/><stop offset='.55' stop-color='#3a2c20' stop-opacity='1'/><stop offset='1' stop-color='#241a12'/></radialGradient>" +
      "<filter id='gl" + uid + "' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='3'/></filter>" +
      "</defs>" +
      "<rect width='160' height='120' fill='url(#bg" + uid + ")'/>" +
      "<g stroke='rgba(240,220,180,.10)' fill='none'><circle cx='80' cy='60' r='44'/><circle cx='80' cy='60' r='54'/></g>" +
      "<g transform='translate(80,60) scale(1.25)'><g filter='url(#gl" + uid + ")' opacity='.45'>" + styled(ICONS[id].replace(/class='l( thick)?'/g, "class='a-line'"), c) + "</g>" + styled(ICONS[id], c) + "</g></svg>";
  }
  return { svg: svg, GROUPS: GROUPS, ids: Object.keys(ICONS) };
});
