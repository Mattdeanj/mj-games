/* Mud, Steel & Glory. Each round patch uses the same painting as its trail. */
(function (root) {
  "use strict";
  // Horizontal focus as a percent of the original panorama. Keep the arch,
  // waterfall, switchback or other landmark inside the circular opening.
  var focus = [
    73, 76, 25, 60, 55, 79, 52, 26, 86, 51,
    77, 24, 48, 56, 76, 55, 43, 39, 70, 46,
    42, 48, 45, 45, 48, 50, 53, 63, 31, 71,
    55, 57, 45, 42, 22, 53, 71, 33, 31, 68
  ];
  var seq = 0;
  function escape(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "&#39;");
  }
  function svg(id, size, opts) {
    var tr = root.MSGData.trails.find(function (t) { return t.id === id; });
    if (!tr) return "";
    var key = "patch-" + (++seq), small = size <= 72, radius = small ? 103 : 84;
    var state = root.MSGData.states[tr.state].name;
    var ink = /^(UT|AZ|NV|TX)$/.test(tr.state) ? "#662e21" :
      /^(CO|MT|NH|MI|MN|WI|CA)$/.test(tr.state) ? "#18384a" : "#173e32";
    var gold = "#eab463", paper = "#fff1ce";
    var name = tr.name.replace(/[“”"]/g, "").toUpperCase();
    var center = focus[Number(id.slice(1)) - 1] || 50;
    var h = 2 * radius + 2, w = h * 960 / 222;
    function ring(r, fill, stroke, width, extra) {
      return "<circle cx='120' cy='120' r='" + r + "' fill='" + fill + "' stroke='" + stroke +
        "' stroke-width='" + width + "' " + (extra || "") + "/>";
    }
    function inscription(label, arc, font, spacing, color) {
      return "<text fill='" + color + "' font-family='Avenir Next,Segoe UI,sans-serif' font-weight='800' font-size='" + font +
        "' letter-spacing='" + spacing + "'><textPath href='#" + key + arc + "' startOffset='50%' text-anchor='middle'>" +
        escape(label) + "</textPath></text>";
    }
    var band = small ? "" :
      inscription(name, "-top", Math.min(17, 361 / name.length), name.length > 20 ? .6 : 1.3, paper) +
      inscription(state.toUpperCase(), "-foot", 14, 2.5, paper) +
      "<path fill='" + gold + "' d='M21 111l3 7 6 2-6 2-3 7-3-7-6-2 6-2Z M219 111l3 7 6 2-6 2-3 7-3-7-6-2 6-2Z'/>";
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 240' width='" + (size || 120) +
      "' height='" + (size || 120) + "' class='badge-svg" + (opts && opts.grey ? " grey" : "") +
      "' role='img' aria-label='" + escape(tr.name + ", " + state + ", " + tr.difficulty + " points badge") + "'>" +
      "<defs><clipPath id='" + key + "'><circle cx='120' cy='120' r='" + radius + "'/></clipPath>" +
      "<path id='" + key + "-top' d='M27 120A93 93 0 0 1 213 120'/>" +
      "<path id='" + key + "-foot' d='M16 120A104 104 0 0 0 224 120'/></defs>" +
      ring(117, ink, "#281f17", 4) + ring(114, "none", gold, 3) +
      ring(110, "none", paper, 1.3, "stroke-dasharray='4 3' opacity='.78'") +
      "<image href='" + tr.art + "' x='" + (120 - w * center / 100) + "' y='" + (120 - h / 2) +
      "' width='" + w + "' height='" + h + "' clip-path='url(#" + key + ")'/>" +
      ring(radius, "none", gold, 3) + band +
      "<g transform='translate(120 " + (small ? 185 : 179) + ") scale(" + (small ? 1.43 : 1) + ")'>" +
      "<path d='M-25-19H25V3Q25 14 0 23Q-25 14-25 3Z' fill='" + ink + "' stroke='" + gold + "' stroke-width='2.5'/>" +
      "<text y='" + (small ? 9 : 2) + "' font-family='Georgia,serif' font-size='" + (small ? 31 : 24) +
      "' font-weight='bold' fill='" + paper + "' text-anchor='middle'>" + tr.difficulty + "</text>" +
      (small ? "" : "<text y='13' font-family='sans-serif' font-size='9' letter-spacing='1' font-weight='bold' fill='" + gold + "' text-anchor='middle'>PTS</text>") +
      "</g></svg>";
  }
  // Passport artwork uses the sheet's inks. No document-global SVG IDs or external images.
  function ornament(kind) {
    var d = "";
    if (kind === "laurel") {
      d = '<path d="M37 95Q0 61 25 6"/>';
      for (var i = 0; i < 10; i++) {
        var t = i / 10, x = 37 - 74*t + 62*t*t, y = 95 - 68*t - 21*t*t;
        d += '<g transform="translate(' + x + ' ' + y + ') rotate(' + (-45 + 74*t) + ')"><path fill="currentColor" d="M0 0Q-9-2-9-12Q-2-10 0 0M0-3Q7-6 7-15Q1-13 0-3"/></g>';
      }
    } else if (kind === "rays") {
      for (var a = 0; a < 360; a += 4) d += '<path transform="rotate(' + a + ' 100 100)" d="M100 15V' + (a % 12 ? 7 : 1) + '"/>';
    } else {
      // An engraved butte, repeated as a small rank insignia and in the claim margin.
      d = '<path d="M2 61l18-5 7-6 9-2 6-7 4-21 4-3 2-7 16-1 2 4 6 1 5 24 9 6 8 9 20 6M6 65l23-5 14-8 10-3 4-5 20 2 22 12 18 4M31 61l19-6 18-2 28 7M20 67l30-5 31-2 23 4M47 23l7-2 12 1 9-2M43 40l9-4 15 2 11-3M49 24l-3 12m6-13-2 12m5-23-1 6m4-6-1 7m5-7 1 6m2-6 1 7m3-3 2 4m-9 5 1 10m3-11 2 10m2-11 3 10m0-10 2 10M48 40l-10 9m14-9-7 9m11-11-5 8m20-7 5 4m-2-5 9 8m-6-8 10 8M5 54l13-3 15-11 7-1M85 39l7 2 11 7 13 3M9 60l-4-4m5 4v-8m1 7 4-4m87 3-4-5m5 5 2-9m0 9 6-5M57 66l13-2 12 1"/>';
    }
    var box = kind === "laurel" ? "0 0 44 100" : kind === "rays" ? "0 0 200 200" : "0 0 120 70";
    return '<svg class="pass-' + kind + '" aria-hidden="true" viewBox="' + box + '" fill="none" stroke="currentColor" stroke-width="' + (kind === "rays" ? .35 : 1.5) + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  }

  // In the same order as medals() in ui.js. The metal and ribbon change when earned.
  var medalMarks = [
    'M21 57V32Q28 27 35 32T47 31V48Q41 52 34 48T21 49M21 38Q28 34 34 38T47 37M21 44Q28 40 34 44T47 43M27 30V47M34 32V48M41 34V49',
    'M16 45L26 33L30 37L36 28L49 45M31 36L36 38L39 34M23 47L27 44V56M23 56H31M39 44Q34 44 34 50T39 56Q44 56 44 50T39 44',
    'M15 55L19 50L22 37L29 31H39L45 38L47 51L50 55H39L38 42L34 39L30 40L26 48L25 55ZM22 37L29 40M39 32L34 39M42 43L46 46M20 48L25 51',
    'M15 49Q20 42 23 37Q30 26 42 34Q31 34 35 42Q40 49 49 44M16 52Q25 44 28 38Q28 48 38 50T50 49M22 55Q28 49 34 54T45 54',
    'M21 54H44Q49 54 48 49V34H45M17 50H39Q44 50 43 46V30H17ZM18 46L26 37L32 43L36 39L42 46M36 35h.2',
    'M14 34L20 36L21 33L34 35L36 38L41 37L45 33L50 34L47 41L43 44L45 53L41 50L39 46L33 47L30 52L26 47L18 45L15 41ZM22 39L25 42L30 37',
    'M23 31H41Q41 47 32 48Q23 47 23 31ZM23 34H16Q16 43 25 43M41 34H48Q48 43 39 43M32 48V54M25 56H39M27 35Q27 41 30 43'
  ];
  function medal(i) {
    var checks = i === 0 ? '<path fill="currentColor" stroke="none" d="M21 32L27 30V36L21 38ZM27 36L34 38V44L27 42ZM34 32L41 34V40L34 38ZM41 40L47 37V43L41 46ZM21 44L27 42V47L21 49ZM34 44L41 46V49L34 48Z"/>' : "";
    return '<svg class="award" aria-hidden="true" viewBox="0 0 64 74" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none">' +
      '<path class="ribbon" d="M9 2H55L40 25H24Z"/><path d="M16 3L27 21M48 3L37 21" stroke="var(--wheat)" stroke-width="3"/>' +
      '<circle cx="32" cy="44" r="27" fill="var(--edge-hi)"/><circle cx="32" cy="42" r="27" class="brass"/>' +
      '<circle cx="32" cy="42" r="24" stroke="var(--ivory)" stroke-width="1.5"/><circle cx="32" cy="42" r="21.5" stroke-dasharray="1 3" stroke-width="1"/>' +
      '<path d="' + medalMarks[i] + '" stroke-width="2.3"/>' + checks + '</svg>';
  }
  root.MSGBadges = { svg: svg, ornament: ornament, medal: medal, list: root.MSGData.trails.map(function (t) { return t.id; }) };
})(typeof self !== "undefined" ? self : this);
