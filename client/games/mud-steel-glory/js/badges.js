/* Mud, Steel & Glory: the 40 trail badges, painted in code. Each badge is a round watercolour
   patch built from layered scenery (sky, far ridges, the trail's signature feature, the track)
   chosen to match the real trail. MSGBadges.svg(trailId, size) -> SVG markup string. */
(function (root) {
  "use strict";
  // motif, sky [top,bottom], accent
  var T = {
    t1: ["switchback", ["#cfe3e8", "#f3e7c9"], "forest"], t2: ["hill", ["#d6e6e6", "#f2e6c8"], "forest"],
    t3: ["switchback", ["#f2c48a", "#f6e2b8"], "desert"], t4: ["hill", ["#d9e7df", "#f1e5c7"], "forest"],
    t5: ["granite", ["#bcd7ea", "#eaf1f2"], "lake"], t6: ["granite", ["#c6dcea", "#f1ead6"], "pines"],
    t7: ["creek", ["#cfe2ea", "#efe7d0"], "pines"], t8: ["granite", ["#a9cde6", "#e9f1f3"], "lake"],
    t9: ["switchback", ["#b7d3ea", "#edf2f3"], "snow"], t10: ["peaks", ["#a7c6e2", "#eef3f6"], "snow"],
    t11: ["dunes", ["#bfe0ea", "#f7ecd0"], "palms"], t12: ["hill", ["#d4e4e2", "#f0e4c6"], "forest"],
    t13: ["mud", ["#d8dfe0", "#ece0c4"], "forest"], t14: ["prairie", ["#f0d39c", "#f6ead0"], "rocks"],
    t15: ["lake", ["#c9e0ea", "#efe8d4"], "forest"], t16: ["hill", ["#d2e3dc", "#efe3c6"], "forest"],
    t17: ["dunes", ["#d0e2ea", "#f5ead0"], "forest"], t18: ["pit", ["#cfe0ea", "#f0e4cc"], "lake"],
    t19: ["rocks", ["#d6e3e0", "#efe2c4"], "forest"], t20: ["creek", ["#d3e5e6", "#efe6cc"], "forest"],
    t21: ["peaks", ["#b4cde4", "#eef2f4"], "pines"], t22: ["redrock", ["#f1c98f", "#f6e4bd"], "desert"],
    t23: ["lake", ["#bcd6e8", "#eef0ea"], "pines"], t24: ["hill", ["#cfe0e3", "#efe5ca"], "forest"],
    t25: ["hill", ["#c9d9de", "#e9e6d6"], "pines"], t26: ["rocks", ["#d3e2e3", "#eee3c8"], "forest"],
    t27: ["creek", ["#cfe1e6", "#eee4c8"], "rocks"], t28: ["mud", ["#e8d7b8", "#f2e2c4"], "pines"],
    t29: ["rocks", ["#d0e1e0", "#eee3c4"], "forest"], t30: ["hill", ["#d2e2e4", "#efe4c8"], "forest"],
    t31: ["canyon", ["#f3c68c", "#f7e5be"], "river"], t32: ["waterfall", ["#cfe3e6", "#eee6cc"], "rocks"],
    t33: ["fins", ["#f4c58a", "#f9e6c2"], "desert"], t34: ["slickrock", ["#f2bd85", "#f8e3c0"], "desert"],
    t35: ["mesa", ["#f0c18c", "#f7e4c0"], "river"], t36: ["canyon", ["#efb782", "#f6dfba"], "arch"],
    t37: ["mesa", ["#eeb98a", "#f8e6c6"], "cliff"], t38: ["creek", ["#d1e3e2", "#eee5c8"], "forest"],
    t39: ["hill", ["#d0e0e0", "#eee2c4"], "forest"], t40: ["rocks", ["#d4e3e6", "#eee4c8"], "pines"]
  };
  var C = {
    forest: ["#5f7d52", "#3f5c3b"], pines: ["#4f6e4a", "#2f4b33"], desert: ["#c98a52", "#9c5d34"], red: ["#c4683c", "#94462a"],
    granite: ["#b9b4ac", "#8d877f"], snow: ["#f5f8fa", "#c9d6df"], water: ["#7fb0d0", "#4f86ad"], sand: ["#e8c98a", "#c9a25f"],
    mud: ["#8a6040", "#5e3f27"], grass: ["#a9b46a", "#7f8b4c"], rock: ["#9b8f83", "#6e645b"]
  };
  function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function num(id) { return Number(String(id).replace(/\D/g, "")) || 1; }
  function ridge(r, y, amp, n, w) { var d = "M0 " + y; for (var i = 1; i <= n; i++) d += " L" + (i * w / n).toFixed(1) + " " + (y - amp * (0.3 + r() * 0.9) * (i % 2 ? 1 : 0.45)).toFixed(1); return d + " L" + w + " 200 L0 200Z"; }
  function smooth(r, y, amp, w) { var a = y - amp * r(), b = y - amp * r(); return "M0 " + y + " C" + w * 0.25 + " " + a + " " + w * 0.6 + " " + b + " " + w + " " + (y - amp * 0.3) + " L" + w + " 200 L0 200Z"; }
  function trees(r, n, y0, y1, col, scale) {
    var s = ""; for (var i = 0; i < n; i++) {
      var x = 18 + r() * 164, y = y0 + r() * (y1 - y0), h = (12 + r() * 12) * (scale || 1);
      s += "<path d='M" + x.toFixed(1) + " " + (y - h).toFixed(1) + " L" + (x + h * 0.38).toFixed(1) + " " + y.toFixed(1) + " L" + (x - h * 0.38).toFixed(1) + " " + y.toFixed(1) + "Z' fill='" + col + "'/>";
    } return s;
  }
  function scene(id) {
    var t = T[id] || T.t1, r = rng(num(id) * 9301 + 49297), m = t[0], acc = t[2], g = "";
    var sky = "<rect width='200' height='200' fill='url(#bg" + id + ")'/>";
    // far range
    var far = acc === "snow" || m === "peaks" ? ridge(r, 92, 52, 6, 200) : smooth(r, 104, 26, 200);
    var farCol = /desert|river|arch|cliff/.test(acc) || /redrock|fins|slickrock|canyon|mesa/.test(m) ? "#d9a377" : "#9fb3b8";
    g += "<path d='" + far + "' fill='" + farCol + "' opacity='.75'/>";
    if (acc === "snow" || m === "peaks") g += "<path d='" + far + "' fill='" + C.snow[0] + "' clip-path='url(#cap" + id + ")' opacity='.95'/>";
    switch (m) {
      case "slickrock":
        for (var i = 0; i < 4; i++) { var cx = 20 + i * 52 + r() * 10, ry = 30 + r() * 18; g += "<ellipse cx='" + cx + "' cy='" + (150 - i % 2 * 8) + "' rx='" + (40 + r() * 10) + "' ry='" + ry + "' fill='" + (i % 2 ? "#e3a86e" : "#d58f58") + "'/>"; }
        g += "<path d='M10 140 Q60 108 100 130 T190 120' stroke='#7a4a2a' stroke-width='3' fill='none' stroke-dasharray='6 5'/>";
        break;
      case "fins":
        for (var f = 0; f < 6; f++) { var x = 14 + f * 32; g += "<path d='M" + x + " 168 Q" + (x + 4) + " " + (92 + r() * 20) + " " + (x + 14) + " " + (96 + r() * 16) + " Q" + (x + 24) + " " + (100 + r() * 10) + " " + (x + 26) + " 168Z' fill='" + (f % 2 ? "#d0814a" : "#e19a5f") + "'/>"; }
        break;
      case "canyon":
        g += "<path d='M0 70 L40 74 L52 170 L0 170Z' fill='#b9592f'/><path d='M200 64 L156 72 L146 170 L200 170Z' fill='#a84d29'/>";
        if (acc === "arch") g += "<path d='M60 120 Q100 40 140 120 L128 120 Q100 70 72 120Z' fill='#c66a3b'/>";
        if (acc === "river") g += "<path d='M52 170 Q100 150 146 170Z' fill='" + C.water[0] + "'/>";
        break;
      case "mesa":
        g += "<path d='M24 120 L40 90 L120 90 L132 120Z' fill='#c4723f'/><path d='M120 132 L132 100 L176 100 L188 132Z' fill='#d2844c'/>";
        if (acc === "cliff") g += "<path d='M0 150 L90 132 L96 200 L0 200Z' fill='#9a4b2a'/><circle cx='86' cy='128' r='5' fill='#3a2a1a'/>";
        if (acc === "river") g += "<path d='M0 160 Q100 140 200 156 L200 172 Q100 156 0 176Z' fill='" + C.water[0] + "'/>";
        break;
      case "redrock":
        g += ridge(r, 140, 40, 7, 200).replace(/^/, "<path d='") + "' fill='#c4683c'/>";
        g += "<path d='M30 150 l14 -26 l16 26z M150 152 l10 -20 l12 20z' fill='#5e7a46'/>";
        break;
      case "granite":
        for (var b = 0; b < 6; b++) { var bx = 10 + r() * 170, by = 130 + r() * 30, bw = 22 + r() * 30; g += "<path d='M" + bx + " " + by + " q" + bw / 2 + " " + -(bw * 0.7) + " " + bw + " 0z' fill='" + (b % 2 ? C.granite[0] : C.granite[1]) + "'/>"; }
        if (acc === "lake") g += "<ellipse cx='118' cy='118' rx='50' ry='7' fill='" + C.water[0] + "'/>";
        g += trees(r, 5, 112, 130, C.pines[1], 1);
        break;
      case "peaks": case "switchback":
        g += "<path d='" + ridge(r, 150, 46, 5, 200) + "' fill='" + (acc === "desert" ? "#c98a52" : "#7f8f86") + "'/>";
        if (m === "switchback") g += "<path d='M40 182 L150 160 L60 146 L140 128 L80 114' stroke='#f1e3c2' stroke-width='4' fill='none' stroke-linejoin='round'/>";
        if (acc === "desert") g += "<path d='M150 170 v-26 m0 10 h-8 v-8 m8 12 h7 v-10' stroke='#4f6b3a' stroke-width='5' fill='none' stroke-linecap='round'/>";
        if (acc === "pines" || acc === "snow") g += trees(r, 7, 150, 176, C.pines[1], 1.1);
        if (id === "t9") g += "<path d='M168 104 v40' stroke='#e8f3f8' stroke-width='5'/>";
        break;
      case "creek": case "waterfall":
        g += "<path d='" + smooth(r, 128, 18, 200) + "' fill='" + C.forest[0] + "'/>";
        if (m === "waterfall") g += "<path d='M84 80 h32 v62 h-32z' fill='" + C.rock[1] + "'/><path d='M92 82 h16 v64 h-16z' fill='#e6f2f8'/>";
        g += "<path d='M0 160 Q60 140 100 156 T200 150 L200 176 Q140 164 100 176 T0 182Z' fill='" + C.water[0] + "'/>";
        g += trees(r, 9, 120, 146, C.forest[1], 1);
        if (acc === "rocks") g += "<path d='M30 170 q10 -12 22 0z M140 172 q12 -14 26 0z' fill='" + C.rock[0] + "'/>";
        break;
      case "lake":
        g += "<path d='" + smooth(r, 118, 24, 200) + "' fill='" + C.forest[1] + "'/><path d='M0 136 Q100 126 200 136 L200 160 L0 160Z' fill='" + C.water[0] + "'/>";
        g += trees(r, 8, 156, 178, C.pines[1], 1);
        break;
      case "dunes":
        g += "<path d='M0 150 Q50 118 100 146 T200 140 L200 200 L0 200Z' fill='" + C.sand[0] + "'/><path d='M0 170 Q70 146 130 166 T200 162 L200 200 L0 200Z' fill='" + C.sand[1] + "'/>";
        if (acc === "palms") g += "<path d='M150 160 q-4 -30 2 -50' stroke='#6b4b2a' stroke-width='4' fill='none'/><path d='M152 110 q-22 -6 -30 8 M152 110 q22 -8 30 6 M152 110 q-6 -16 -20 -18 M152 110 q8 -16 22 -16' stroke='#3f6b3a' stroke-width='5' fill='none' stroke-linecap='round'/>";
        else g += trees(r, 6, 116, 136, C.forest[1], 0.9);
        break;
      case "prairie":
        g += "<path d='M0 140 Q100 128 200 142 L200 200 L0 200Z' fill='" + C.grass[0] + "'/><path d='M40 156 q14 -16 30 0z M120 160 q16 -18 34 0z' fill='" + C.rock[0] + "'/>";
        g += "<path d='M70 182 q20 -8 10 -16 q-12 -8 6 -14' stroke='#6b4b2a' stroke-width='3' fill='none'/>";
        break;
      case "pit":
        g += "<path d='M10 120 L190 120 L170 170 L30 170Z' fill='#b5643a'/><path d='M30 132 L170 132 M42 146 L158 146 M54 158 L146 158' stroke='#d88a58' stroke-width='4'/>";
        g += trees(r, 6, 110, 122, C.pines[1], 0.8);
        break;
      case "mud":
        g += "<path d='" + smooth(r, 124, 18, 200) + "' fill='" + (acc === "pines" ? "#b8653a" : C.forest[0]) + "'/>";
        g += "<ellipse cx='100' cy='164' rx='80' ry='16' fill='" + C.mud[0] + "'/><path d='M30 168 Q100 150 170 166 M40 176 Q100 160 164 174' stroke='" + C.mud[1] + "' stroke-width='4' fill='none'/>";
        g += trees(r, 7, 118, 140, acc === "pines" ? C.pines[1] : C.forest[1], 1);
        break;
      case "rocks":
        g += "<path d='" + smooth(r, 130, 20, 200) + "' fill='" + C.forest[0] + "'/>";
        g += trees(r, 8, 118, 140, acc === "pines" ? C.pines[1] : C.forest[1], 1);
        for (var k = 0; k < 7; k++) { var rx = 6 + r() * 170, ry2 = 150 + r() * 28, rw = 18 + r() * 26; g += "<path d='M" + rx + " " + ry2 + " q" + rw * 0.3 + " " + -(rw * 0.6) + " " + rw * 0.7 + " " + -(rw * 0.3) + " q" + rw * 0.3 + " " + rw * 0.2 + " " + rw * 0.3 + " " + rw * 0.3 + "z' fill='" + (k % 2 ? C.rock[0] : C.rock[1]) + "'/>"; }
        break;
      default: // hill
        g += "<path d='" + smooth(r, 136, 30, 200) + "' fill='" + C.forest[0] + "'/>";
        g += trees(r, 12, 112, 160, acc === "pines" ? C.pines[1] : C.forest[1], 1);
        g += "<path d='M60 200 Q90 170 80 150 T110 120' stroke='#ead9b4' stroke-width='5' fill='none'/>";
    }
    return { sky: sky, body: g, top: t[1][0], bot: t[1][1] };
  }

  // chunk 191: each drawing gets its own ids. They were per trail, so with the Here card's medallion in a
  // closed drawer the trail guide's copy pointed at the hidden one's gradients and drew a dark blank.
  var seq = 0;
  function svg(id, size, opts) {
    var u = id + "-" + (++seq);
    return draw(id, size, opts).replace(new RegExp("(id='|#)(bg|cl|cap|arcb|arc|rim)" + id + "(?=['\\)])", "g"), "$1$2" + u);
  }
  function draw(id, size, opts) {
    opts = opts || {};
    var sc = scene(id), tr = root.MSGData.trails.filter(function (t) { return t.id === id; })[0];
    var name = tr ? tr.name.replace(/[“”"]/g, "").toUpperCase() : "";
    var st = tr ? root.MSGData.states[tr.state].name.toUpperCase() : "";
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 240' width='" + (size || 120) + "' height='" + (size || 120) + "' class='badge-svg" + (opts.grey ? " grey" : "") + "' role='img' aria-label='" + (tr ? tr.name.replace(/'/g, "&#39;") : "") + " badge'>" +
      "<defs><linearGradient id='bg" + id + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + sc.top + "'/><stop offset='1' stop-color='" + sc.bot + "'/></linearGradient>" +
      "<clipPath id='cl" + id + "'><circle cx='100' cy='100' r='86'/></clipPath><clipPath id='cap" + id + "'><rect y='0' width='200' height='70'/></clipPath>" +
      "<path id='arc" + id + "' d='M30 120 A90 90 0 0 1 210 120'/><path id='arcb" + id + "' d='M23 136 A98 98 0 0 0 217 136'/></defs>" +
      "<linearGradient id='rim" + id + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#c8a46a'/><stop offset='.5' stop-color='#7a5530'/><stop offset='1' stop-color='#a5814c'/></linearGradient>" +
      "<circle cx='120' cy='120' r='117' fill='#3b2a1c'/><circle cx='120' cy='120' r='113' fill='url(#rim" + id + ")'/>" +
      "<circle cx='120' cy='120' r='104' fill='none' stroke='#f6ecd9' stroke-opacity='.7' stroke-width='1.5' stroke-dasharray='4 4'/>" +
      "<g transform='translate(20,20)' clip-path='url(#cl" + id + ")'>" + sc.sky + sc.body + "</g>" +
      "<circle cx='120' cy='120' r='86' fill='none' stroke='#3b2a1c' stroke-width='4'/><circle cx='120' cy='120' r='89' fill='none' stroke='#f6ecd9' stroke-width='1.2' stroke-opacity='.8'/>" +
      "<text font-family='Avenir Next, Segoe UI, sans-serif' font-weight='800' font-size='" + (name.length > 22 ? 11 : 14) + "' letter-spacing='1' fill='#fff8ea'><textPath href='#arc" + id + "' startOffset='50%' text-anchor='middle'>" + name + "</textPath></text>" +
      "<text font-family='ui-monospace, Menlo, monospace' font-weight='700' font-size='10' letter-spacing='3' fill='#3b2a1c'><textPath href='#arcb" + id + "' startOffset='50%' text-anchor='middle'>" + st + " · " + (tr ? tr.difficulty : "") + " PTS</textPath></text>" +
      "</svg>";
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
  root.MSGBadges = { svg: svg, ornament: ornament, medal: medal, list: Object.keys(T) };
})(typeof self !== "undefined" ? self : this);
