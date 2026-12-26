// Original airbrush artwork. Two side panels share the scene but face opposite
// directions. Letter outlines are placed AFTER reflection. Last strip is the hood.
import { Resvg } from "@resvg/resvg-js";
import jpeg from "jpeg-js";
export function artwork() {
  let seed = 1950;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let svg = "",
    add = (x) => (svg += x);
  const path = (d, fill = "none", stroke = "none", w = 1) =>
    add(
      `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" fill-rule="evenodd"/>`,
    );
  const group = (t) => add('<g transform="' + t + '">'),
    end = () => add("</g>");
  const circle = (x, y, r, c) => add(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
  const glow = (d, c, w = 2) => {
    for (let k of [6, 3, 1]) {
      add('<g opacity="' + (k === 1 ? 1 : k === 3 ? 0.32 : 0.11) + '">');
      path(d, "none", c, w * k);
      end();
    }
  };
  const defs = `<defs>
<linearGradient id="fog" x2="0" y2="1"><stop stop-color="#08090d"/><stop offset=".21" stop-color="#0d0a19"/><stop offset=".5" stop-color="#502457"/><stop offset=".76" stop-color="#271238"/><stop offset="1" stop-color="#065e44"/></linearGradient>
<radialGradient id="bone"><stop stop-color="#060410"/><stop offset=".72" stop-color="#161226"/><stop offset="1" stop-color="#7763a3"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#f3fbff"/><stop offset=".64" stop-color="#f7fafc"/><stop offset=".68" stop-color="#d6b0ff"/><stop offset=".71" stop-color="#bc69eb"/><stop offset="1" stop-color="#632572" stop-opacity="0"/></radialGradient>
<linearGradient id="lime" x2="0" y2="1"><stop stop-color="#137641"/><stop offset=".48" stop-color="#50ec35"/><stop offset="1" stop-color="#006239"/></linearGradient>
<linearGradient id="silver" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".65" stop-color="#ffebd2"/><stop offset="1" stop-color="#ed7264"/></linearGradient>
<linearGradient id="edge"><stop stop-color="#08090d"/><stop offset=".12" stop-color="#08090d" stop-opacity="0"/><stop offset=".91" stop-color="#08090d" stop-opacity="0"/><stop offset="1" stop-color="#08090d"/></linearGradient>
</defs>`;
  path("M0 0H1490V768H0Z", "url(#fog)");
  for (let i = 0; i < 64; i++) {
    let x = rand() * 1400,
      y = 115 + rand() * 530;
    add('<g opacity="' + (0.06 + rand() * 0.25) + '">');
    glow(`M${x} ${y}c-260 90 130 -58 170 -6s-220 25 -55 73`, i % 2 ? "#b673ff" : "#6638b8", rand() * 6);
    end();
  }
  circle(1220, 502, 145, "url(#halo)");
  for (let i = 0; i < 130; i++) circle(rand() * 1380, 165 + rand() * 360, rand() * 1.7, "#def6ff");
  function tree(x, y, l, a, n) {
    if (n === 0) return;
    let u = x + Math.sin(a) * l,
      v = y - Math.cos(a) * l;
    path(`M${x} ${y}L${u} ${v}`, "none", "#0c0813", 0.49 * n * n);
    tree(u, v, l * 0.77, a + rand() * 0.61 - 0.24, n - 1);
    tree(u, v, l * 0.7, a - rand() * 0.86, n - 1);
  }
  for (let x of [152, 434, 615, 892, 1108, 1348]) tree(x, 593, 71, 0.23, 6);
  for (let [x, y, k] of [
    [1179, 505, 0.68],
    [1230, 473, 1],
    [1261, 520, 0.58],
  ]) {
    group(`translate(${x} ${y}) scale(${k})`);
    path("M-30 95L-22 0H-34Q-8 -24 -5 -71L29 3H20L34 98Z", "#0a111d", "#315953", 4);
    path("M-34 1L-8 -32L29 3M-26 36H29", "none", "#63c769", 3);
    for (let j of [-1, 1]) for (let h of [9, 48]) path(`M${j * 11 - 3} ${h}h6v14h-6Z`, "#ffad32");
    end();
  }
  for (let i = 0; i < 4; i++) {
    let y = 510 + i * 69;
    path(`M0 ${y} q300 -100 650 0t850 0v280H0Z`, "#0a1a23", "#239762", 3);
    for (let j = 0; j < 20; j++) {
      let x = rand() * 1470;
      group(`translate(${x} ${y + rand() * 42 - 57 * Math.sin(x * 0.007)}) scale(${0.67 + i * 0.23}) rotate(${rand() * 32 - 16})`);
      path(j % 3 ? "M-19 9L-16 -35Q0 -60 16 -35L19 9Z" : "M-6 9V-33H-23V-44H-6V-61H6V-44H23V-33H6V9Z", "#152230", "#68f98b", 2);
      if (j % 3) path("M-8 -23H9M-6 -15H6M-11 -8H10", "none", "#47b487", 2);
      end();
    }
    for (let j = 0; j < 8; j++) {
      let x = rand() * 1330;
      glow(`M${x} ${y + rand() * 38}c-95 -17 123 -20 173 -8s-93 14 26 25`, j % 3 ? "#42ee9a" : "#9ffff6", 1.6 + rand() * 2);
    }
  }
  for (let i = 0; i < 6; i++) {
    let start = i * 240;
    glow(`M${start} 431 q89 -23 102 9 t91 14q-44 2 3 -17t81 12`, "#9475cf", 2);
  }
  path("M0 0H1490V768H0Z", "url(#edge)");
  // Spectral face above the rear wheel arch.
  group("translate(785 230) scale(1.11)");
  path(
    "M-63 64 Q-110 42 -97 12 C-148 -93 -57 -125 0 -122 C96 -121 121 -62 94 9 Q114 32 67 51 L52 106 Q3 147 -57 108Z",
    "url(#bone)",
    "#987dc5",
    3,
  );
  for (let k of [-1, 1]) {
    group("scale(" + k + " 1)");
    path("M12 -33 Q24 -42 46 -57 C81 -75 101 -12 66 4 L36 13 Q10 12 12 -33Z", "#030208", "#ede3ff", 4);
    for (let d of [
      "M4 -108Q32 -76 8 -44Q71 -99 92 -49",
      "M21 21Q62 20 92 -1Q103 21 77 29L56 33L46 75",
      "M2 44Q34 42 39 65",
      "M6 -121Q78 -114 93 -56L106 3",
      "M6 -49L13 -18L20 -2",
      "M70 39Q86 26 149 63Q112 52 91 54L150 101",
    ])
      glow(d, "#bcbbff", 2.6);
    for (let i = 0; i < 6; i++) {
      add('<g opacity=".4">');
      glow(`M${22 + 7 * i} -91 q93 14 64 98 t${70 + i * 9} 45`, "#986cef", 1.3);
      end();
    }
    for (let i = 0; i < 6; i++) {
      group(`translate(${i * 7} ${i * i * 0.31}) rotate(${i * 1.5})`);
      path("M0 62L4 56L7 63L6 78H1ZM1 82L6 81L6 101L2 103Z", "#dfecff");
      end();
    }
    end();
  }
  path("M0 -17Q-7 -5 -17 27Q-17 39 0 26 Q22 41 15 22Z", "#050413", "#ecedff", 3);
  end();
  function flame(w, h) {
    group(`scale(${w / 680} ${h / 160})`);
    let d =
      "M680 4Q620 0 567 28C499 66 424 -17 331 21C444 8 448 51 502 48C379 99 303 3 195 53C252 39 284 63 318 75C213 95 145 24 0 98C145 54 201 134 341 101C458 70 404 126 307 138C445 156 469 66 563 88C526 118 490 151 407 143C514 194 580 98 680 160Z";
    path(d, "url(#lime)", "#e64a24", 9);
    path(d, "none", "#e6ff71", 4);
    end();
  }
  group("translate(1370 405)");
  flame(710, 145);
  end();
  group("translate(1460 535)");
  flame(640, 151);
  end();
  const scene = svg;
  svg = "";
  const glyphs = {
    G: "M40 17H27V11H13V49H27V35H20V24H40V60H4L0 52V8L6 0H36L40 6Z",
    R: "M0 0H34L40 7V26L32 32L42 60H28L18 36H13V60H0ZM13 11V25H27V11Z",
    A: "M0 60L10 0H32L42 60H28L26 47H15L13 60ZM16 36H25L20 10Z",
    V: "M0 0H14L21 46L28 0H42L31 60H11Z",
    E: "M0 0H36V11H13V23H33V34H13V49H37V60H0Z",
    D: "M0 0H29L40 11V49L29 60H0ZM13 11V49H22L27 44V16L22 11Z",
    I: "M0 0H17V60H0Z",
  };
  for (let side of [0, 1]) {
    group(`translate(0 ${768 * side})`);
    if (side) group("translate(2048 0) scale(-1 1)");
    add(scene);
    if (side) end();
    group(`translate(${side ? 1445 : 71} 151) skewY(${side ? 2 : -2}) scale(1.04 1.25)`);
    for (let pass of [0, 1]) {
      let x = 0;
      for (let ch of "GRAVE DIGGER") {
        if (ch === " ") {
          x += 17;
          continue;
        }
        group("translate(" + x + " 0)");
        if (!pass) {
          path(glyphs[ch], "#cc1424", "#d10b21", 13);
          for (let j = 0; j < 6; j++)
            path("M" + rand() * (ch === "I" ? 17 : 37) + " 56l2 " + (8 + rand() * 16), "none", "#f21523", rand() * 4 + 1);
        } else path(glyphs[ch], "url(#silver)", "#fffcf1", 1.2);
        end();
        x += ch === "I" ? 22 : 46;
      }
    }
    end();
    end();
  }
  add('<rect y="1536" width="2048" height="512" fill="#08090d"/>');
  for (let i = 0; i < 4; i++) {
    group("translate(40 " + (1540 + i * 125) + ") scale(-1 1) translate(-685 0)");
    flame(690, 120);
    end();
  }
  // A shorter set of tongues rolls back from the visor into the black roof.
  for (let i = 0; i < 4; i++) {
    group("translate(740 " + (1559 + i * 109) + ") scale(-1 1) translate(-368 0)");
    flame(368 - (i % 2) * 12, 110);
    end();
  }
  const img = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048">${defs}<rect width="2048" height="2048" fill="#08090d"/>${svg}</svg>`,
  ).render();
  return jpeg.encode({ width: 2048, height: 2048, data: img.pixels }, 77).data;
}
