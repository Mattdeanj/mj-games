#!/usr/bin/env node
/**
 * Generates the game's unit, structure, and weapon icons as small SVG files.
 *
 *   node tools/build_unit_icons.mjs
 *
 * Output: client/assets/icons/<team>/<type>.svg for the four fleets, plus
 * client/assets/icons/neutral/*.svg and client/assets/icons/weapons/*.svg.
 *
 * Every icon is drawn top-down with the bow / nose pointing up, because the
 * client rotates units to face their direction of travel. Change a fleet's
 * colours in TEAMS below and re-run the script to restyle every icon at once.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'client', 'assets', 'icons');

// ---------------------------------------------------------------- palettes
const TEAMS = {
  black: {
    hullDark: '#0f1216', hull: '#262c33', hullLight: '#454e58',
    deck: '#30363e', deckLight: '#4a525c', deckLine: '#5c6570',
    super: '#4c555f', superLight: '#7a8590', superDark: '#2a3036',
    flightDeck: '#353a41', flightDeckLight: '#4a5058',
    accent: '#f2c94c', mark: '#e9eef3',
    camo: ['#2b3128', '#3e4638', '#1c2019'], skin: '#c99a76',
  },
  grey: {
    hullDark: '#5c6772', hull: '#8f9aa5', hullLight: '#c4ccd4',
    deck: '#7c8792', deckLight: '#a5afb9', deckLine: '#b9c2ca',
    super: '#b4bdc6', superLight: '#e3e8ec', superDark: '#7a858f',
    flightDeck: '#6d767f', flightDeckLight: '#858e97',
    accent: '#1f4e7a', mark: '#ffffff',
    camo: ['#8d8f84', '#a9aa9c', '#6c6e64'], skin: '#d2a682',
  },
  green: {
    hullDark: '#163a24', hull: '#2c6243', hullLight: '#4f8f68',
    deck: '#33573f', deckLight: '#4b7659', deckLine: '#6b9479',
    super: '#4a7a5a', superLight: '#7fb08e', superDark: '#24412f',
    flightDeck: '#33503e', flightDeckLight: '#41634d',
    accent: '#c8f7d4', mark: '#eafbef',
    camo: ['#355a33', '#4d7444', '#243f22'], skin: '#c08c68',
  },
  red: {
    hullDark: '#4a1210', hull: '#842c27', hullLight: '#b85048',
    deck: '#6b2f2b', deckLight: '#8d4741', deckLine: '#a8625b',
    super: '#9c4a43', superLight: '#cf827a', superDark: '#5a201d',
    flightDeck: '#57302c', flightDeckLight: '#6b3c37',
    accent: '#ffd9cf', mark: '#fff1ec',
    camo: ['#6b3a2e', '#8a5240', '#4a271f'], skin: '#c99a76',
  },
};

// ---------------------------------------------------------------- helpers
const r1 = (n) => Math.round(n * 10) / 10;

// Ships are drawn on a narrow grid and then widened by BEAM so they read at board
// size. Round fittings divide their x-radius by BEAM so they stay circular.
let BEAM = 1;

function svg(viewW, viewH, defs, body, beam = 1) {
  const content = beam === 1 ? body : `<g transform="scale(${beam} 1)">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(viewW * beam)} ${viewH}">` +
    `<defs>${defs}</defs>${content}</svg>\n`;
}

function ship(beam, draw) {
  return (p) => {
    BEAM = beam;
    try {
      return draw(p);
    } finally {
      BEAM = 1;
    }
  };
}

/** Horizontal gradient that makes a hull read as rounded. */
function hullGrad(id, p, dark = p.hullDark, mid = p.hull, light = p.hullLight) {
  return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="${dark}"/><stop offset=".28" stop-color="${mid}"/>` +
    `<stop offset=".5" stop-color="${light}"/><stop offset=".72" stop-color="${mid}"/>` +
    `<stop offset="1" stop-color="${dark}"/></linearGradient>`;
}

/** Vertical light-from-above gradient for raised blocks. */
function blockGrad(id, top, bottom) {
  return `<linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">` +
    `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
}

function radial(id, inner, outer, cx = '.4', cy = '.35') {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r=".7">` +
    `<stop offset="0" stop-color="${inner}"/><stop offset="1" stop-color="${outer}"/></radialGradient>`;
}

/** Grid of vertical-launch cells. */
function vlsCells(x, y, cols, rows, cell, gap, fill, stroke) {
  let out = `<rect x="${x - 1}" y="${y - 1}" width="${r1(cols * (cell + gap) - gap + 2)}" height="${r1(rows * (cell + gap) - gap + 2)}" rx="1" fill="${stroke}"/>`;
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      out += `<rect x="${r1(x + c * (cell + gap))}" y="${r1(y + r * (cell + gap))}" width="${cell}" height="${cell}" fill="${fill}"/>`;
    }
  }
  return out;
}

/** Single gun turret seen from above, barrel pointing up (or down when flipped). */
function gunMount(cx, cy, radius, barrelLength, p, flip = false) {
  const dir = flip ? 1 : -1;
  const barrelY = flip ? cy : cy - barrelLength;
  return `<rect x="${r1(cx - radius * 0.18)}" y="${r1(barrelY)}" width="${r1(radius * 0.36)}" height="${r1(barrelLength)}" rx="${r1(radius * 0.15)}" fill="${p.superDark}"/>` +
    `<ellipse cx="${cx}" cy="${cy}" rx="${r1(radius / BEAM)}" ry="${radius}" fill="url(#turret)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<ellipse cx="${r1(cx - (radius * 0.3) / BEAM)}" cy="${r1(cy + dir * radius * 0.25)}" rx="${r1((radius * 0.25) / BEAM)}" ry="${r1(radius * 0.25)}" fill="${p.superLight}" opacity=".45"/>`;
}

/** Big triple turret for the battleship. */
function tripleTurret(cx, cy, w, h, barrelLength, p, flip = false) {
  const barrels = [-0.28, 0, 0.28].map((offset) => {
    const bx = cx + offset * w;
    const by = flip ? cy + h / 2 - 2 : cy - h / 2 - barrelLength + 2;
    return `<rect x="${r1(bx - 2.2)}" y="${r1(by)}" width="4.4" height="${barrelLength}" rx="1.8" fill="${p.superDark}" stroke="${p.hullDark}" stroke-width=".5"/>` +
      `<rect x="${r1(bx - 0.7)}" y="${r1(by)}" width="1.4" height="${barrelLength}" fill="${p.superLight}" opacity=".4"/>`;
  }).join('');
  const top = flip ? cy + h / 2 : cy - h / 2;
  const face = flip
    ? `M${r1(cx - w / 2)},${r1(cy - h / 2)} L${r1(cx + w / 2)},${r1(cy - h / 2)} L${r1(cx + w / 2 - 3)},${r1(top)} L${r1(cx - w / 2 + 3)},${r1(top)} Z`
    : `M${r1(cx - w / 2 + 3)},${r1(top)} L${r1(cx + w / 2 - 3)},${r1(top)} L${r1(cx + w / 2)},${r1(cy + h / 2)} L${r1(cx - w / 2)},${r1(cy + h / 2)} Z`;
  return barrels +
    `<path d="${face}" fill="url(#turret)" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<rect x="${r1(cx - w * 0.3)}" y="${r1(cy - 2)}" width="${r1(w * 0.6)}" height="4" rx="1.5" fill="${p.superDark}" opacity=".55"/>`;
}

function helipad(cx, cy, size, p) {
  const s = size / 2;
  const sx = s / BEAM;
  return `<ellipse cx="${cx}" cy="${cy}" rx="${r1(sx)}" ry="${r1(s)}" fill="none" stroke="${p.mark}" stroke-width="1.1" opacity=".85"/>` +
    `<path d="M${r1(cx - sx * 0.38)},${r1(cy - s * 0.45)} V${r1(cy + s * 0.45)} M${r1(cx + sx * 0.38)},${r1(cy - s * 0.45)} V${r1(cy + s * 0.45)} M${r1(cx - sx * 0.38)},${r1(cy)} H${r1(cx + sx * 0.38)}" stroke="${p.mark}" stroke-width="1.3" opacity=".85"/>`;
}

// ---------------------------------------------------------------- ships
function destroyer(p) {
  const hull = 'M32,4 C40,30 46,72 47,122 L47,330 C47,343 44,351 40,356 L24,356 C20,351 17,343 17,330 L17,122 C18,72 24,30 32,4 Z';
  const deck = 'M32,12 C38,34 43,74 44,122 L44,328 C44,340 42,347 38,351 L26,351 C22,347 20,340 20,328 L20,122 C21,74 26,34 32,12 Z';
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super);
  return svg(64, 360, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.2"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    `<path d="M32,16 L32,40" stroke="${p.deckLine}" stroke-width=".8"/>` +
    `<circle cx="27" cy="30" r="1.2" fill="${p.hullDark}"/><circle cx="37" cy="30" r="1.2" fill="${p.hullDark}"/>` +
    gunMount(32, 60, 5.5, 18, p) +
    vlsCells(25, 76, 4, 4, 2.6, 1, p.superDark, p.hullDark) +
    // superstructure with SPY radar faces
    `<path d="M22,106 L42,106 L43,170 L21,170 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".9"/>` +
    `<path d="M23,108 L28,106 L28,114 L23,116 Z M41,108 L36,106 L36,114 L41,116 Z" fill="${p.superDark}"/>` +
    `<rect x="26" y="118" width="12" height="6" rx="1" fill="#1b2a38" opacity=".9"/>` +
    `<path d="M32,128 L32,160 M24,146 L40,146" stroke="${p.superDark}" stroke-width="1.6"/>` +
    `<circle cx="32" cy="146" r="2.6" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".8"/>` +
    // funnels
    `<rect x="24.5" y="178" width="15" height="17" rx="5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<ellipse cx="29" cy="186.5" rx="2.4" ry="5" fill="#0b0d10"/><ellipse cx="35" cy="186.5" rx="2.4" ry="5" fill="#0b0d10"/>` +
    `<rect x="24.5" y="206" width="15" height="17" rx="5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<ellipse cx="29" cy="214.5" rx="2.4" ry="5" fill="#0b0d10"/><ellipse cx="35" cy="214.5" rx="2.4" ry="5" fill="#0b0d10"/>` +
    `<circle cx="22.5" cy="200" r="2" fill="${p.superDark}"/><circle cx="41.5" cy="200" r="2" fill="${p.superDark}"/>` +
    vlsCells(24.5, 234, 4, 7, 2.6, 1, p.superDark, p.hullDark) +
    `<rect x="22" y="268" width="20" height="22" rx="2" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="21" y="292" width="22" height="56" rx="2" fill="${p.deckLight}" opacity=".55"/>` +
    helipad(32, 318, 16, p) +
    `<rect x="20" y="340" width="24" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

function frigate(p) {
  const hull = 'M28,4 C35,32 40,76 40,126 L40,330 C40,343 37,351 34,356 L22,356 C19,351 16,343 16,330 L16,126 C16,76 21,32 28,4 Z';
  const deck = 'M28,12 C33,36 37,78 37,126 L37,328 C37,340 35,347 32,351 L24,351 C21,347 19,340 19,328 L19,126 C19,78 23,36 28,12 Z';
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super);
  return svg(56, 360, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.2"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    gunMount(28, 62, 4.6, 16, p) +
    vlsCells(22, 80, 4, 4, 2.4, 0.9, p.superDark, p.hullDark) +
    `<path d="M19.5,104 L36.5,104 L37,184 L19,184 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".9"/>` +
    `<rect x="22.5" y="112" width="11" height="5" rx="1" fill="#1b2a38" opacity=".9"/>` +
    `<path d="M28,124 L28,168 M21,142 L35,142" stroke="${p.superDark}" stroke-width="1.4"/>` +
    `<rect x="23.5" y="150" width="9" height="9" rx="1.5" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".8"/>` +
    `<rect x="21.5" y="192" width="13" height="20" rx="5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<ellipse cx="28" cy="202" rx="3" ry="6" fill="#0b0d10"/>` +
    `<circle cx="20.5" cy="228" r="2" fill="${p.superDark}"/><circle cx="35.5" cy="228" r="2" fill="${p.superDark}"/>` +
    `<rect x="20" y="240" width="16" height="30" rx="2" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="19" y="274" width="18" height="70" rx="2" fill="${p.deckLight}" opacity=".55"/>` +
    helipad(28, 306, 14, p) +
    `<rect x="19" y="338" width="18" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

function battleship(p) {
  const hull = 'M50,4 C66,38 82,90 84,150 L84,298 C84,328 74,348 60,356 L40,356 C26,348 16,328 16,298 L16,150 C18,90 34,38 50,4 Z';
  const deck = 'M50,14 C63,44 77,92 79,150 L79,296 C79,324 70,342 58,349 L42,349 C30,342 21,324 21,296 L21,150 C23,92 37,44 50,14 Z';
  let planks = '';
  for (let x = 26; x <= 74; x += 4) planks += `M${x},40 V340 `;
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super);
  return svg(100, 360, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.4"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    `<clipPath id="dc"><path d="${deck}"/></clipPath>` +
    `<path d="${planks}" stroke="${p.deckLine}" stroke-width=".5" opacity=".45" clip-path="url(#dc)"/>` +
    `<circle cx="44" cy="40" r="1.6" fill="${p.hullDark}"/><circle cx="56" cy="40" r="1.6" fill="${p.hullDark}"/>` +
    tripleTurret(50, 104, 36, 26, 34, p) +
    tripleTurret(50, 146, 36, 26, 26, p) +
    // citadel superstructure
    `<path d="M34,162 L66,162 L70,250 L30,250 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<rect x="40" y="168" width="20" height="16" rx="3" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".8"/>` +
    `<circle cx="50" cy="176" r="4" fill="${p.superDark}"/>` +
    `<rect x="42" y="196" width="16" height="24" rx="7" fill="${p.superDark}"/>` +
    `<ellipse cx="50" cy="208" rx="5" ry="9" fill="#0b0d10"/>` +
    `<rect x="44" y="228" width="12" height="14" rx="2" fill="${p.superLight}" opacity=".8"/>` +
    gunMount(24.5, 186, 4, 10, p) + gunMount(75.5, 186, 4, 10, p) +
    gunMount(24.5, 226, 4, 10, p, true) + gunMount(75.5, 226, 4, 10, p, true) +
    `<rect x="40" y="254" width="20" height="10" rx="2" fill="${p.superDark}" opacity=".7"/>` +
    tripleTurret(50, 286, 36, 26, 30, p, true) +
    `<rect x="40" y="336" width="20" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

function submarine(p) {
  const hull = 'M25,6 C36,6 40,30 40,62 L40,218 C40,248 34,270 25,286 C16,270 10,248 10,218 L10,62 C10,30 14,6 25,6 Z';
  const defs = hullGrad('hull', p, p.hullDark, p.hull, p.hullLight) + blockGrad('sail', p.hullLight, p.hull);
  return svg(50, 300, defs,
    // stern planes and rudder sit under the hull
    `<path d="M6,256 L44,256 L42,264 L8,264 Z" fill="${p.hullDark}"/>` +
    `<rect x="23.4" y="248" width="3.2" height="40" rx="1.4" fill="${p.hullDark}"/>` +
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.2"/>` +
    `<path d="M25,14 L25,240" stroke="${p.hullLight}" stroke-width=".9" opacity=".35"/>` +
    // sail with fairwater planes
    `<rect x="12" y="86" width="26" height="4.5" rx="2" fill="${p.hullDark}"/>` +
    `<rect x="19.5" y="70" width="11" height="38" rx="5.5" fill="url(#sail)" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<circle cx="25" cy="78" r="1.6" fill="${p.hullLight}"/><circle cx="25" cy="85" r="1" fill="${p.hullLight}"/>` +
    `<rect x="17.5" y="132" width="15" height="40" rx="2" fill="${p.hullDark}" opacity=".45"/>` +
    `<circle cx="25" cy="190" r="1.8" fill="${p.hullDark}"/><circle cx="25" cy="44" r="1.8" fill="${p.hullDark}"/>` +
    `<rect x="21" y="286" width="8" height="8" rx="3" fill="${p.hullDark}"/>` +
    `<rect x="18" y="230" width="14" height="2.6" fill="${p.accent}" opacity=".85"/>`, BEAM);
}

function amphibious(p) {
  const hull = 'M50,4 C70,20 84,60 86,112 L86,394 L14,394 L14,112 C16,60 30,20 50,4 Z';
  const deck = 'M50,14 C66,28 80,64 82,112 L82,390 L18,390 L18,112 C20,64 34,28 50,14 Z';
  let spots = '';
  [96, 146, 196, 246, 296, 346].forEach((y) => {
    spots += `<circle cx="36" cy="${y}" r="9" fill="none" stroke="${p.mark}" stroke-width="1" opacity=".6"/>` +
      `<circle cx="36" cy="${y}" r="1.5" fill="${p.mark}" opacity=".6"/>`;
  });
  const defs = hullGrad('hull', p) + hullGrad('fd', p, p.flightDeck, p.flightDeck, p.flightDeckLight) +
    blockGrad('super', p.superLight, p.super);
  return svg(100, 400, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.4"/>` +
    `<path d="${deck}" fill="url(#fd)"/>` +
    `<path d="M50,40 V388" stroke="${p.mark}" stroke-width="1" stroke-dasharray="6 6" opacity=".5"/>` +
    spots +
    `<rect x="20" y="300" width="20" height="26" fill="none" stroke="${p.deckLine}" stroke-width="1" opacity=".7"/>` +
    // island
    `<path d="M70,168 L84,168 L84,262 L70,262 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<rect x="72" y="176" width="10" height="7" rx="1" fill="#1b2a38"/>` +
    `<path d="M77,190 V232 M71,210 H83" stroke="${p.superDark}" stroke-width="1.6"/>` +
    `<circle cx="77" cy="210" r="3" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".8"/>` +
    `<rect x="72" y="238" width="10" height="16" rx="3" fill="${p.superDark}"/>` +
    // parked helicopters / MV-22 shapes
    `<g fill="${p.superDark}" opacity=".85"><rect x="58" y="96" width="5" height="16" rx="2"/><rect x="52" y="102" width="17" height="2"/>` +
    `<rect x="58" y="296" width="5" height="16" rx="2"/><rect x="52" y="302" width="17" height="2"/></g>` +
    `<rect x="14" y="390" width="72" height="4" fill="${p.hullDark}"/>` +
    `<rect x="40" y="381" width="20" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

function carrier(p) {
  const deck = 'M58,4 C78,10 92,40 94,92 L96,378 L104,390 L100,432 L36,432 L14,402 L10,330 L24,224 L28,130 L26,92 C28,40 40,10 58,4 Z';
  const hull = 'M58,10 C76,16 88,44 90,92 L91,380 L88,428 L42,428 L30,398 L28,224 L30,130 L30,92 C32,44 42,16 58,10 Z';
  const jet = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})" fill="${p.superDark}" opacity=".9">` +
    `<path d="M0,-6 L1.4,-2 L6,1 L1.4,1.6 L1.2,4 L3,5.6 L-3,5.6 L-1.2,4 L-1.4,1.6 L-6,1 L-1.4,-2 Z"/></g>`;
  const defs = hullGrad('hull', p) + hullGrad('fd', p, p.flightDeck, p.flightDeck, p.flightDeckLight) +
    blockGrad('super', p.superLight, p.super);
  return svg(120, 440, defs,
    `<path d="${hull}" fill="url(#hull)"/>` +
    `<path d="${deck}" fill="url(#fd)" stroke="${p.hullDark}" stroke-width="1.6"/>` +
    // bow catapults
    `<path d="M50,26 V150 M68,30 V150" stroke="${p.mark}" stroke-width="1.2" opacity=".55"/>` +
    `<path d="M62,20 V230" stroke="${p.mark}" stroke-width="1.2" stroke-dasharray="7 7" opacity=".6"/>` +
    // angled landing deck
    `<path d="M22,236 L72,428" stroke="${p.mark}" stroke-width="1.6" stroke-dasharray="8 6" opacity=".9"/>` +
    `<path d="M16,250 L58,430 M34,226 L84,424" stroke="${p.mark}" stroke-width="1.3" opacity=".75"/>` +
    `<path d="M40,330 L50,326 M43,342 L53,338 M46,354 L56,350" stroke="${p.accent}" stroke-width="1.6" opacity=".9"/>` +
    // elevators
    `<rect x="88" y="170" width="10" height="22" fill="none" stroke="${p.deckLine}" stroke-width="1"/>` +
    `<rect x="88" y="320" width="10" height="22" fill="none" stroke="${p.deckLine}" stroke-width="1"/>` +
    // island
    `<path d="M84,234 L100,234 L100,296 L84,296 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<rect x="86" y="240" width="12" height="8" rx="1" fill="#1b2a38"/>` +
    `<path d="M92,252 V286 M85,268 H99" stroke="${p.superDark}" stroke-width="1.6"/>` +
    `<circle cx="92" cy="268" r="3.4" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".8"/>` +
    // parked aircraft along the bow and island
    jet(82, 54, 0) + jet(82, 74, 0) + jet(82, 94, 0) + jet(80, 130, -20) +
    jet(76, 196, 90) + jet(76, 214, 90) + jet(108 - 30, 320, 0) +
    `<rect x="44" y="424" width="36" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

function swcc(p) {
  const hull = 'M25,4 C35,10 41,28 42,50 L42,112 L8,112 L8,50 C9,28 15,10 25,4 Z';
  const defs = hullGrad('hull', p) + radial('helmet', p.camo[1], p.camo[2]) +
    `<linearGradient id="wake" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".75"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>`;
  const crew = [[25, 46], [17, 70], [33, 70], [25, 92]].map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="4.2" fill="url(#helmet)" stroke="#0b0d10" stroke-width=".7"/>`).join('');
  return svg(50, 136, defs,
    `<path d="M10,110 C8,120 4,128 0,136 L18,136 C16,128 16,120 20,112 Z M40,110 C42,120 46,128 50,136 L32,136 C34,128 34,120 30,112 Z" fill="url(#wake)" opacity=".8"/>` +
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.2"/>` +
    `<path d="M25,10 C33,16 37,30 38,50 L38,108 L12,108 L12,50 C13,30 17,16 25,10 Z" fill="${p.deck}"/>` +
    `<path d="M25,14 L25,34" stroke="${p.superDark}" stroke-width="2"/>` +
    `<rect x="17" y="54" width="16" height="10" rx="2" fill="${p.super}" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="18.5" y="55.5" width="13" height="3.5" rx="1" fill="#1b2a38"/>` +
    `<path d="M12,74 L4,66 M38,74 L46,66" stroke="${p.superDark}" stroke-width="2"/>` +
    crew +
    `<rect x="13" y="108" width="8" height="6" rx="1.5" fill="${p.superDark}"/><rect x="29" y="108" width="8" height="6" rx="1.5" fill="${p.superDark}"/>` +
    `<rect x="19" y="100" width="12" height="2.5" fill="${p.accent}" opacity=".9"/>`);
}

// ---------------------------------------------------------------- aircraft
// Real naval aircraft are painted in greys, so each fleet gets a tinted grey
// airframe and carries its colour on the tails and squadron markings.
const AIRFRAMES = {
  black: { base: '#4a525b', light: '#6c757f', dark: '#272c32', line: '#2f353c', tail: '#15181c', stripe: '#f2c94c' },
  grey: { base: '#a7b1ba', light: '#cdd4da', dark: '#77828c', line: '#8b959f', tail: '#1f4e7a', stripe: '#ffffff' },
  green: { base: '#6c8f76', light: '#95b79e', dark: '#43614b', line: '#56745e', tail: '#1f5a37', stripe: '#c8f7d4' },
  red: { base: '#a87e79', light: '#cba6a0', dark: '#734f4a', line: '#8c615c', tail: '#b0261f', stripe: '#ffd9cf' },
};

function airframe(p) {
  return AIRFRAMES[p.key] || AIRFRAMES.grey;
}

function airDefs(a, glassTop = '#cfe9ff', glassBottom = '#1b3550') {
  return `<linearGradient id="fus" x1="0" x2="1"><stop offset="0" stop-color="${a.dark}"/><stop offset=".3" stop-color="${a.base}"/>` +
    `<stop offset=".5" stop-color="${a.light}"/><stop offset=".7" stop-color="${a.base}"/><stop offset="1" stop-color="${a.dark}"/></linearGradient>` +
    `<linearGradient id="wingR" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${a.light}"/><stop offset="1" stop-color="${a.base}"/></linearGradient>` +
    `<linearGradient id="wingL" x1="1" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${a.light}"/><stop offset="1" stop-color="${a.base}"/></linearGradient>` +
    `<linearGradient id="tail" x1="0" x2="1"><stop offset="0" stop-color="${a.tail}"/><stop offset="1" stop-color="${shade(a.tail, 0.25)}"/></linearGradient>` +
    `<radialGradient id="glass" cx=".35" cy=".25" r=".8"><stop offset="0" stop-color="${glassTop}"/><stop offset=".55" stop-color="${glassBottom}"/><stop offset="1" stop-color="#0b1622"/></radialGradient>` +
    `<radialGradient id="nozzle"><stop offset="0" stop-color="#05070a"/><stop offset=".6" stop-color="#2a2f35"/><stop offset="1" stop-color="#5b636c"/></radialGradient>`;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Mirror a right-side path (x > 100) onto the left side of a 200-wide drawing. */
function mirrorX(d, axis = 100) {
  return d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${r1(axis * 2 - Number(x))},${y}`);
}

function sym(d, attrs, axis = 100) {
  const right = d.replace(/^M/, 'M');
  return `<path d="${right}" ${attrs.replace('url(#wingL)', 'url(#wingR)')}/><path d="${mirrorX(right, axis)}" ${attrs.replace('url(#wingR)', 'url(#wingL)')}/>`;
}

function aim9(x, y, length = 34) {
  return `<rect x="${x - 1.6}" y="${y}" width="3.2" height="${length}" rx="1.6" fill="#d9dde0" stroke="#5a6168" stroke-width=".5"/>` +
    `<path d="M${x - 4},${y + length - 4} L${x + 4},${y + length - 4} L${x},${y + length - 9} Z M${x - 3.5},${y + 6} L${x + 3.5},${y + 6} L${x},${y + 2} Z" fill="#9aa1a8"/>` +
    `<circle cx="${x}" cy="${y + 1}" r="1.4" fill="#7a8a96"/>`;
}

function roundel(x, y, r, color) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="1.2" opacity=".75"/>` +
    `<path d="M${x},${y - r * 0.7} L${r1(x + r * 0.2)},${r1(y - r * 0.15)} L${r1(x + r * 0.68)},${r1(y - r * 0.15)} L${r1(x + r * 0.3)},${r1(y + r * 0.2)} L${r1(x + r * 0.45)},${r1(y + r * 0.7)} L${x},${r1(y + r * 0.4)} L${r1(x - r * 0.45)},${r1(y + r * 0.7)} L${r1(x - r * 0.3)},${r1(y + r * 0.2)} L${r1(x - r * 0.68)},${r1(y - r * 0.15)} L${r1(x - r * 0.2)},${r1(y - r * 0.15)} Z" fill="${color}" opacity=".7"/>`;
}

/** F/A-18E/F Super Hornet: big LEX, trapezoid wings, twin canted tails. */
function hornet(p) {
  const a = airframe(p);
  const stroke = `stroke="${a.dark}" stroke-width=".9" stroke-linejoin="round"`;
  return svg(200, 240, airDefs(a),
    // stabilators
    sym('M110,190 L150,212 L149,226 L110,222 Z', `fill="url(#wingR)" ${stroke}`) +
    // wings with leading-edge flaps, trailing-edge flaps and ailerons
    sym('M118,100 L184,136 L186,152 L148,156 L120,160 Z', `fill="url(#wingR)" ${stroke}`) +
    sym('M122,106 L182,139', `fill="none" stroke="${a.line}" stroke-width=".8"`) +
    sym('M128,157 L150,154 M152,154 L184,150', `fill="none" stroke="${a.line}" stroke-width=".9"`) +
    // wingtip AIM-9s
    aim9(187, 118, 36) + aim9(13, 118, 36) +
    // fuselage with LEX
    `<path d="M100,4 C104,12 107,26 108,42 C110,56 113,70 118,96 L120,160 L113,204 L108,214 L92,214 L87,204 L80,160 L82,96 C87,70 90,56 92,42 C93,26 96,12 100,4 Z" fill="url(#fus)" ${stroke}/>` +
    sym('M108,50 C112,66 116,80 120,100', `fill="none" stroke="${a.line}" stroke-width=".8"`) +
    `<path d="M100,10 V40 M100,84 V200" stroke="${a.line}" stroke-width=".7" opacity=".7"/>` +
    sym('M106,120 H116 M106,140 H118 M104,176 H114', `fill="none" stroke="${a.line}" stroke-width=".6" opacity=".8"`) +
    // intakes peeking out under the LEX
    sym('M113,96 L120,98 L120,118 L114,116 Z', `fill="#14181c"`) +
    // canted vertical tails in squadron colour
    sym('M110,150 L116,148 L130,196 L124,199 Z', `fill="url(#tail)" stroke="#0b0d10" stroke-width=".7"`) +
    sym('M115,162 L121,184', `fill="none" stroke="${a.stripe}" stroke-width="1.6" opacity=".9"`) +
    // canopy
    `<path d="M100,40 C106,44 107,58 106,74 C105,82 102,86 100,86 C98,86 95,82 94,74 C93,58 94,44 100,40 Z" fill="url(#glass)" stroke="#11161b" stroke-width=".8"/>` +
    `<path d="M94.5,62 H105.5" stroke="#11161b" stroke-width="1.1"/><path d="M98,46 C97,52 97,58 97.5,64" stroke="#ffffff" stroke-width="1" opacity=".55" fill="none"/>` +
    // engine nozzles
    `<rect x="88" y="204" width="11" height="16" rx="4" fill="url(#nozzle)" stroke="#2b3036" stroke-width=".6"/>` +
    `<rect x="101" y="204" width="11" height="16" rx="4" fill="url(#nozzle)" stroke="#2b3036" stroke-width=".6"/>` +
    roundel(160, 140, 6, a.light === '#cdd4da' ? '#55606b' : a.stripe) + roundel(40, 140, 6, a.light === '#cdd4da' ? '#55606b' : a.stripe) +
    `<rect x="96" y="26" width="8" height="3" rx="1" fill="${a.stripe}" opacity=".8"/>`);
}

/** F-35C Lightning II: blended body, large diamond wing, single engine. */
function f35(p) {
  const a = airframe(p);
  const stroke = `stroke="${a.dark}" stroke-width=".9" stroke-linejoin="round"`;
  return svg(200, 220, airDefs(a, '#ffe7a3', '#5e4613'),
    sym('M113,172 L152,190 L150,206 L113,204 Z', `fill="url(#wingR)" ${stroke}`) +
    sym('M116,88 L186,138 L186,158 L116,164 Z', `fill="url(#wingR)" ${stroke}`) +
    sym('M160,124 L160,160', `fill="none" stroke="${a.line}" stroke-width=".9" stroke-dasharray="3 2"`) +
    sym('M120,94 L182,139', `fill="none" stroke="${a.line}" stroke-width=".7"`) +
    sym('M130,161 L184,156', `fill="none" stroke="${a.line}" stroke-width=".8"`) +
    // body: sharp chines, wide blended fuselage
    `<path d="M100,3 C104,10 108,22 110,36 L116,62 L119,88 L119,166 L112,192 L106,200 L94,200 L88,192 L81,166 L81,88 L84,62 L90,36 C92,22 96,10 100,3 Z" fill="url(#fus)" ${stroke}/>` +
    // diverterless intakes
    sym('M110,62 C116,64 118,70 118,78 L112,80 C112,72 111,66 110,62 Z', `fill="#14181c"`) +
    // weapons bay doors with sawtooth edges
    `<path d="M93,104 L95,100 L97,104 L99,100 L101,104 L103,100 L105,104 L107,100 M93,150 L107,150 M93,104 V150 M107,104 V150" fill="none" stroke="${a.line}" stroke-width=".7" opacity=".85"/>` +
    // canted twin tails
    sym('M108,148 L114,146 L128,190 L122,193 Z', `fill="url(#tail)" stroke="#0b0d10" stroke-width=".7"`) +
    sym('M113,160 L119,178', `fill="none" stroke="${a.stripe}" stroke-width="1.5" opacity=".9"`) +
    // frameless gold-tinted canopy
    `<path d="M100,30 C107,34 108,50 107,66 C106,74 103,78 100,78 C97,78 94,74 93,66 C92,50 93,34 100,30 Z" fill="url(#glass)" stroke="#11161b" stroke-width=".8"/>` +
    `<path d="M97.5,38 C96.5,46 96.5,54 97,60" stroke="#fff6d8" stroke-width="1" opacity=".6" fill="none"/>` +
    // single engine with serrated nozzle
    `<circle cx="100" cy="204" r="9" fill="url(#nozzle)" stroke="#2b3036" stroke-width=".8"/>` +
    `<circle cx="100" cy="204" r="9" fill="none" stroke="#6b737c" stroke-width="1.4" stroke-dasharray="2.2 1.4"/>` +
    roundel(156, 146, 5.5, a.light === '#cdd4da' ? '#55606b' : a.stripe) + roundel(44, 146, 5.5, a.light === '#cdd4da' ? '#55606b' : a.stripe));
}

/** MH-60R Seahawk: four-blade rotor over a stubby fuselage and long tail boom. */
function helicopter(p) {
  const a = airframe(p);
  const blade = (angle) => `<g transform="rotate(${angle} 100 92)"><path d="M98,92 L97,8 C97,4 103,4 103,8 L102,92 Z" fill="#1b1f24" opacity=".92"/>` +
    `<rect x="97" y="8" width="6" height="7" rx="2" fill="${a.stripe}" opacity=".85"/></g>`;
  return svg(200, 260, airDefs(a) +
    `<radialGradient id="disc"><stop offset="0" stop-color="#ffffff" stop-opacity=".02"/><stop offset=".8" stop-color="#ffffff" stop-opacity=".13"/><stop offset="1" stop-color="#ffffff" stop-opacity=".02"/></radialGradient>`,
    `<circle cx="100" cy="92" r="88" fill="url(#disc)"/>` +
    // tail boom, stabilator, tail rotor
    `<path d="M95,140 L105,140 L103,226 L97,226 Z" fill="url(#fus)" stroke="${a.dark}" stroke-width=".8"/>` +
    `<path d="M76,214 L124,214 L122,222 L78,222 Z" fill="url(#wingR)" stroke="${a.dark}" stroke-width=".8"/>` +
    `<rect x="96" y="222" width="10" height="18" rx="3" fill="url(#tail)" stroke="#0b0d10" stroke-width=".6"/>` +
    `<ellipse cx="108" cy="232" rx="3" ry="18" fill="#1b1f24" opacity=".55"/>` +
    // stub pylons with stores
    `<path d="M80,104 L120,104 L120,112 L80,112 Z" fill="${a.base}" stroke="${a.dark}" stroke-width=".8"/>` +
    `<rect x="72" y="98" width="6" height="22" rx="3" fill="#cfd4d8" stroke="#5a6168" stroke-width=".5"/><rect x="122" y="98" width="6" height="22" rx="3" fill="#cfd4d8" stroke="#5a6168" stroke-width=".5"/>` +
    // cabin
    `<path d="M100,30 C112,30 120,42 120,62 L120,130 C120,140 112,146 100,146 C88,146 80,140 80,130 L80,62 C80,42 88,30 100,30 Z" fill="url(#fus)" stroke="${a.dark}" stroke-width="1"/>` +
    `<path d="M88,38 C92,33 108,33 112,38 L114,50 L86,50 Z" fill="url(#glass)" stroke="#11161b" stroke-width=".8"/>` +
    `<path d="M100,34 V50" stroke="#11161b" stroke-width="1"/>` +
    // engine nacelles and exhausts
    `<rect x="85" y="74" width="12" height="34" rx="5" fill="${a.light}" stroke="${a.dark}" stroke-width=".8"/>` +
    `<rect x="103" y="74" width="12" height="34" rx="5" fill="${a.light}" stroke="${a.dark}" stroke-width=".8"/>` +
    `<rect x="87" y="104" width="8" height="6" rx="2" fill="#15181c"/><rect x="105" y="104" width="8" height="6" rx="2" fill="#15181c"/>` +
    `<rect x="94" y="122" width="12" height="4" fill="${a.stripe}" opacity=".85"/>` +
    blade(45) + blade(135) + blade(225) + blade(315) +
    `<circle cx="100" cy="92" r="7" fill="#2a3036" stroke="${a.light}" stroke-width="1"/><circle cx="100" cy="92" r="2.5" fill="${a.light}"/>`);
}

/** MQ-9B SeaGuardian: very long straight wings, slender body, Y-tail, pusher prop. */
function drone(p) {
  const a = airframe(p);
  const stroke = `stroke="${a.dark}" stroke-width=".8" stroke-linejoin="round"`;
  return svg(240, 150, airDefs(a),
    sym('M126,52 L234,56 L236,64 L232,66 L126,70 Z', `fill="url(#wingR)" ${stroke}`, 120) +
    sym('M140,68 L228,64', `fill="none" stroke="${a.line}" stroke-width=".7"`, 120) +
    `<rect x="164" y="70" width="5" height="14" rx="2.5" fill="#cfd4d8" stroke="#5a6168" stroke-width=".5"/><rect x="71" y="70" width="5" height="14" rx="2.5" fill="#cfd4d8" stroke="#5a6168" stroke-width=".5"/>` +
    // Y-tail
    sym('M122,118 L146,138 L143,141 L120,126 Z', `fill="url(#tail)" stroke="#0b0d10" stroke-width=".6"`, 120) +
    // fuselage with satcom bulge
    `<path d="M120,10 C128,10 131,22 131,36 L129,124 C128,130 124,134 120,134 C116,134 112,130 111,124 L109,36 C109,22 112,10 120,10 Z" fill="url(#fus)" ${stroke}/>` +
    `<ellipse cx="120" cy="26" rx="8" ry="12" fill="${a.light}" opacity=".7"/>` +
    `<path d="M120,40 V124" stroke="${a.line}" stroke-width=".6"/>` +
    `<rect x="116" y="100" width="8" height="10" rx="2" fill="#2a3036"/>` +
    // pusher propeller blur
    `<ellipse cx="120" cy="138" rx="16" ry="3" fill="#1b1f24" opacity=".55"/><circle cx="120" cy="138" r="2.4" fill="#2a3036"/>` +
    `<rect x="116" y="60" width="8" height="3" fill="${a.stripe}" opacity=".85"/>`);
}

/** B-2 Spirit: flying wing with the double-W trailing edge. */
function stealthBomber(p) {
  const a = airframe(p);
  const dark = { ...a, base: shade(a.dark, 0.08), light: a.base, dark: shade(a.dark, -0.2 < 0 ? 0 : 0) };
  return svg(260, 110, airDefs(dark, '#8fa3b5', '#121a22') +
    `<linearGradient id="bw" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${a.base}"/><stop offset=".6" stop-color="${a.dark}"/><stop offset="1" stop-color="${shade(a.dark, 0.05)}"/></linearGradient>`,
    `<path d="M130,6 L254,80 L238,90 L206,76 L178,98 L150,82 L130,96 L110,82 L82,98 L54,76 L22,90 L6,80 Z" fill="url(#bw)" stroke="#0e1114" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M130,10 L130,92" stroke="${a.light}" stroke-width=".7" opacity=".35"/>` +
    // dorsal hump with serrated intakes and exhaust trenches
    `<path d="M112,32 C118,24 142,24 148,32 L152,64 L108,64 Z" fill="${a.base}" opacity=".55"/>` +
    `<path d="M111,40 L114,36 L117,40 L120,36 L123,40 M137,40 L140,36 L143,40 L146,36 L149,40" stroke="#0b0d10" stroke-width="2" fill="none"/>` +
    `<path d="M108,66 L122,66 L120,80 L110,78 Z M138,66 L152,66 L150,78 L140,80 Z" fill="#2a3036" opacity=".8"/>` +
    // cockpit panes
    `<path d="M123,20 L128,18 L128,23 L123,24 Z M132,18 L137,20 L137,24 L132,23 Z" fill="url(#glass)"/>` +
    // control surfaces
    `<path d="M206,76 L238,90 M54,76 L22,90 M178,98 L150,82 M82,98 L110,82" stroke="${a.line}" stroke-width=".8" fill="none"/>` +
    roundel(196, 58, 5, a.stripe) + roundel(64, 58, 5, a.stripe));
}

// ---------------------------------------------------------------- infantry
/** One soldier seen from above, facing up, rifle held across the chest. */
function soldier(x, y, scale, p) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">` +
    // rifle angled forward from the right shoulder
    `<rect x="-1.6" y="-30" width="3.4" height="24" rx="1" fill="#15181b" transform="rotate(18 0 -6)"/>` +
    `<rect x="-0.4" y="-33" width="1.4" height="5" fill="#15181b" transform="rotate(18 0 -6)"/>` +
    // shoulders and plate carrier
    `<ellipse cx="0" cy="2" rx="15" ry="8" fill="url(#uniform)" stroke="#0b0d10" stroke-width=".9"/>` +
    `<rect x="-8" y="-4" width="16" height="12" rx="3" fill="${p.camo[2]}" stroke="#0b0d10" stroke-width=".7"/>` +
    // arms reaching to the rifle
    `<path d="M-12,0 C-10,-8 -4,-12 1,-14" stroke="${p.camo[0]}" stroke-width="5" stroke-linecap="round" fill="none"/>` +
    `<path d="M12,1 C12,-5 9,-9 5,-11" stroke="${p.camo[0]}" stroke-width="5" stroke-linecap="round" fill="none"/>` +
    `<circle cx="1.5" cy="-14" r="2.2" fill="${p.skin}"/><circle cx="5" cy="-11" r="2.2" fill="${p.skin}"/>` +
    // backpack with a team-colour stripe
    `<rect x="-6.5" y="6" width="13" height="11" rx="3" fill="${p.camo[0]}" stroke="#0b0d10" stroke-width=".7"/>` +
    `<rect x="-6.5" y="10" width="13" height="2.4" fill="${p.accent}" opacity=".9"/>` +
    // helmet with cover spots and night-vision mount
    `<circle cx="0" cy="-2" r="8.4" fill="url(#helmet)" stroke="#0b0d10" stroke-width=".9"/>` +
    `<circle cx="-3" cy="-4" r="1.8" fill="${p.camo[2]}" opacity=".55"/><circle cx="3" cy="0" r="1.6" fill="${p.camo[2]}" opacity=".55"/>` +
    `<circle cx="-2" cy="2.5" r="1.2" fill="${p.camo[2]}" opacity=".55"/>` +
    `<rect x="-2" y="-11.5" width="4" height="3.4" rx="1" fill="#15181b"/>` +
    `</g>`;
}

function infantryDefs(p) {
  return radial('helmet', p.camo[1], p.camo[0]) + radial('uniform', p.camo[1], p.camo[0], '.5', '.4');
}

function marine(p) {
  return svg(100, 112, infantryDefs(p),
    soldier(26, 82, 1.1, p) + soldier(74, 82, 1.1, p) + soldier(50, 42, 1.1, p));
}

function marineRaider(p) {
  const gores = Array.from({ length: 10 }, (_, i) => {
    const a0 = (i / 10) * Math.PI * 2;
    const a1 = ((i + 1) / 10) * Math.PI * 2;
    const R = 34;
    const fill = i % 2 === 0 ? 'url(#canopyA)' : 'url(#canopyB)';
    return `<path d="M50,40 L${r1(50 + Math.cos(a0) * R)},${r1(40 + Math.sin(a0) * R)} A${R},${R} 0 0,1 ${r1(50 + Math.cos(a1) * R)},${r1(40 + Math.sin(a1) * R)} Z" fill="${fill}"/>`;
  }).join('');
  const defs = infantryDefs(p) + radial('canopyA', p.camo[1], p.camo[0], '.5', '.5') + radial('canopyB', p.camo[0], p.camo[2], '.5', '.5');
  return svg(100, 116, defs,
    `<g opacity=".9">${gores}</g>` +
    `<circle cx="50" cy="40" r="34" fill="none" stroke="#0b0d10" stroke-width="1"/>` +
    `<circle cx="50" cy="40" r="5" fill="${p.camo[2]}" stroke="#0b0d10" stroke-width=".8"/>` +
    `<path d="M24,62 L50,92 M76,62 L50,92 M50,74 L50,92" stroke="#e8e2d0" stroke-width=".7" opacity=".7"/>` +
    soldier(50, 96, 0.9, p));
}

function seal(p) {
  const defs = infantryDefs(p) +
    `<radialGradient id="ripple"><stop offset=".6" stop-color="#ffffff" stop-opacity="0"/><stop offset=".85" stop-color="#ffffff" stop-opacity=".35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`;
  return svg(100, 124, defs,
    `<ellipse cx="50" cy="60" rx="46" ry="56" fill="url(#ripple)"/>` +
    // fins and legs
    `<path d="M40,84 L34,112 L44,114 L46,86 Z M60,84 L66,112 L56,114 L54,86 Z" fill="#101316" stroke="#000" stroke-width=".6"/>` +
    `<rect x="38" y="66" width="9" height="24" rx="4" fill="url(#uniform)" stroke="#0b0d10" stroke-width=".7"/>` +
    `<rect x="53" y="66" width="9" height="24" rx="4" fill="url(#uniform)" stroke="#0b0d10" stroke-width=".7"/>` +
    // torso, rebreather, arms and rifle
    `<ellipse cx="50" cy="52" rx="15" ry="20" fill="url(#uniform)" stroke="#0b0d10" stroke-width=".9"/>` +
    `<rect x="43" y="46" width="14" height="18" rx="4" fill="#1d2226" stroke="#0b0d10" stroke-width=".7"/>` +
    `<rect x="45" y="49" width="10" height="3" rx="1" fill="${p.accent}" opacity=".85"/>` +
    `<path d="M38,42 L44,18 M62,42 L56,18" stroke="${p.camo[0]}" stroke-width="5" stroke-linecap="round"/>` +
    `<rect x="48.2" y="2" width="3.6" height="26" rx="1.2" fill="#16191c"/>` +
    `<circle cx="50" cy="30" r="8" fill="url(#helmet)" stroke="#0b0d10" stroke-width=".9"/>` +
    `<rect x="45" y="22" width="10" height="5" rx="2" fill="#7fb6d6" stroke="#0b0d10" stroke-width=".6"/>`);
}

function admiral() {
  const defs = blockGrad('gold', '#f7dd85', '#c9971f');
  return svg(50, 112, defs,
    `<path d="M6,24 C6,10 16,4 25,4 C34,4 44,10 44,24 L44,108 L6,108 Z" fill="#14181d" stroke="#000" stroke-width="1"/>` +
    `<path d="M10,26 C10,14 18,9 25,9 C32,9 40,14 40,26 L40,104 L10,104 Z" fill="url(#gold)"/>` +
    `<circle cx="25" cy="20" r="3.4" fill="#e9c35a" stroke="#8a6512" stroke-width="1"/>` +
    `<g transform="translate(25 52)" fill="none" stroke="#e9eef3" stroke-width="2.2" stroke-linecap="round">` +
    `<path d="M0,-14 V14 M-8,-6 H8 M-11,6 C-9,14 -4,16 0,16 C4,16 9,14 11,6"/><circle cx="0" cy="-17" r="3"/></g>` +
    `<path d="M25,80 L28,88 L36,88 L29.6,93 L32,101 L25,96 L18,101 L20.4,93 L14,88 L22,88 Z" fill="#e9eef3" stroke="#6f7d8a" stroke-width=".6"/>`);
}

// ---------------------------------------------------------------- structures
function dock(p) {
  let planks = '';
  for (let y = 12; y < 70; y += 4) planks += `M52,${y} H68 `;
  const defs = blockGrad('quay', '#c9ccc8', '#8e938f') + blockGrad('wood', '#a77c4f', '#6f4f2e');
  return svg(120, 104, defs,
    `<rect x="4" y="66" width="112" height="34" rx="3" fill="url(#quay)" stroke="#3f4447" stroke-width="1.2"/>` +
    `<path d="M4,70 H116" stroke="#ffffff" stroke-width="1" opacity=".5"/>` +
    `<rect x="38" y="6" width="44" height="12" rx="1.5" fill="url(#wood)" stroke="#3e2a17" stroke-width="1"/>` +
    `<rect x="52" y="10" width="16" height="58" fill="url(#wood)" stroke="#3e2a17" stroke-width="1"/>` +
    `<path d="${planks}" stroke="#3e2a17" stroke-width=".6" opacity=".55"/>` +
    [[41, 12], [79, 12], [49, 30], [71, 30], [49, 52], [71, 52]].map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="2.6" fill="#22262a" stroke="#000" stroke-width=".5"/>`).join('') +
    // gantry crane on the quay
    `<rect x="14" y="72" width="22" height="22" rx="2" fill="${p.super}" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<path d="M25,83 L25,40 L31,40 L31,83" fill="${p.accent}" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<path d="M26,46 L30,52 M30,58 L26,64 M26,70 L30,76" stroke="${p.hullDark}" stroke-width=".7"/>` +
    // warehouse and team flag
    `<rect x="84" y="72" width="26" height="22" rx="1.5" fill="${p.hull}" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<path d="M84,83 H110" stroke="${p.hullLight}" stroke-width="1"/>` +
    `<rect x="72" y="74" width="1.6" height="22" fill="#22262a"/><path d="M73.6,74 L82,77 L73.6,80 Z" fill="${p.accent}" stroke="${p.hullDark}" stroke-width=".5"/>`);
}

function tower(p) {
  const oct = (cx, cy, r) => Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI / 8) + (i * Math.PI) / 4;
    return `${r1(cx + Math.cos(a) * r)},${r1(cy + Math.sin(a) * r)}`;
  }).join(' ');
  const defs = radial('concrete', '#d6d8d4', '#80857f', '.4', '.35') + radial('turret', p.superLight, p.super);
  return svg(100, 132, defs,
    `<polygon points="${oct(50, 82, 46)}" fill="url(#concrete)" stroke="#3f4447" stroke-width="1.5"/>` +
    `<polygon points="${oct(50, 82, 38)}" fill="none" stroke="#5f645f" stroke-width="1" stroke-dasharray="5 4"/>` +
    `<rect x="42.5" y="8" width="5" height="52" rx="2" fill="${p.superDark}"/><rect x="52.5" y="8" width="5" height="52" rx="2" fill="${p.superDark}"/>` +
    `<rect x="43.5" y="8" width="1.6" height="52" fill="${p.superLight}" opacity=".35"/><rect x="53.5" y="8" width="1.6" height="52" fill="${p.superLight}" opacity=".35"/>` +
    `<circle cx="50" cy="82" r="24" fill="url(#turret)" stroke="${p.hullDark}" stroke-width="1.4"/>` +
    `<rect x="38" y="72" width="24" height="6" rx="2" fill="${p.superDark}" opacity=".7"/>` +
    `<circle cx="50" cy="90" r="6" fill="${p.accent}" stroke="${p.hullDark}" stroke-width="1"/>` +
    `<ellipse cx="80" cy="112" rx="9" ry="5" fill="#e6e9ec" stroke="#3f4447" stroke-width="1" transform="rotate(-25 80 112)"/>`);
}

function mine(p) {
  const horns = [-60, -20, 20, 60, 120, 240, 160, 200].map((deg) =>
    `<g transform="rotate(${deg} 45 52)"><rect x="42.5" y="14" width="5" height="12" rx="1.5" fill="${p.superDark}"/><circle cx="45" cy="14" r="3.2" fill="${p.superLight}" stroke="${p.hullDark}" stroke-width=".7"/></g>`).join('');
  const defs = radial('sphere', p.hullLight, p.hullDark, '.36', '.32');
  let chain = '';
  for (let y = 88; y < 132; y += 7) chain += `<ellipse cx="45" cy="${y}" rx="2.6" ry="3.8" fill="none" stroke="#2b2f33" stroke-width="1.6"/>`;
  return svg(90, 134, defs,
    chain + horns +
    `<circle cx="45" cy="52" r="28" fill="url(#sphere)" stroke="${p.hullDark}" stroke-width="1.4"/>` +
    `<path d="M17,52 H73" stroke="${p.hullDark}" stroke-width="2" opacity=".6"/>` +
    `<path d="M20,46 H70" stroke="${p.hullLight}" stroke-width=".8" opacity=".4"/>` +
    `<circle cx="34" cy="40" r="5" fill="#ffffff" opacity=".18"/>` +
    `<rect x="36" y="49" width="18" height="6" rx="1.5" fill="${p.accent}" opacity=".85"/>`);
}

// ---------------------------------------------------------------- neutral
function pirate() {
  const sail = (y, w, h) => `<path d="M${50 - w / 2},${y} Q50,${y + h * 1.7} ${50 + w / 2},${y} L${50 + w / 2 - 2},${y + h} Q50,${y + h * 2.2} ${50 - w / 2 + 2},${y + h} Z" fill="url(#sail)" stroke="#000" stroke-width=".8" opacity=".96"/>`;
  const defs = hullGrad('hull', null, '#3a2412', '#6b4527', '#94673f') + blockGrad('sail', '#2e2e33', '#121216');
  return svg(100, 220, defs,
    `<path d="M50,2 L50,30" stroke="#5a3a1e" stroke-width="2.4"/>` +
    `<path d="M50,22 C66,40 72,80 72,120 L70,190 C68,204 62,212 56,214 L44,214 C38,212 32,204 30,190 L28,120 C28,80 34,40 50,22 Z" fill="url(#hull)" stroke="#24150a" stroke-width="1.4"/>` +
    `<path d="M50,30 C62,46 66,82 66,120 L64,188 C62,200 58,206 54,207 L46,207 C42,206 38,200 36,188 L34,120 C34,82 38,46 50,30 Z" fill="#a37a4e"/>` +
    Array.from({ length: 10 }, (_, i) => `<path d="M37,${60 + i * 14} H63" stroke="#6b4a2c" stroke-width=".6" opacity=".6"/>`).join('') +
    [64, 114, 166].map((y) => `<circle cx="50" cy="${y}" r="3.2" fill="#3a2412"/>`).join('') +
    sail(52, 64, 16) + sail(102, 72, 18) + sail(156, 58, 15) +
    `<g transform="translate(50 120)"><circle r="7" fill="#e9e4d6"/><circle cx="-2.6" cy="-1" r="1.8" fill="#121216"/><circle cx="2.6" cy="-1" r="1.8" fill="#121216"/>` +
    `<path d="M-3,4 H3" stroke="#121216" stroke-width="1.2"/><path d="M-11,-9 L11,9 M11,-9 L-11,9" stroke="#e9e4d6" stroke-width="2.2"/></g>` +
    `<path d="M50,196 L62,192 L58,198 Z" fill="#c81e1e"/>`);
}

function iceberg() {
  const defs = `<radialGradient id="under"><stop offset="0" stop-color="#bff3ff" stop-opacity=".75"/><stop offset="1" stop-color="#5fc6e6" stop-opacity="0"/></radialGradient>` +
    blockGrad('ice', '#ffffff', '#cfeaf6');
  return svg(110, 110, defs,
    `<ellipse cx="55" cy="58" rx="52" ry="48" fill="url(#under)"/>` +
    `<path d="M30,26 L58,12 L86,30 L94,62 L78,92 L46,98 L20,80 L16,48 Z" fill="url(#ice)" stroke="#6fb7d4" stroke-width="1.4"/>` +
    `<path d="M58,12 L54,48 L86,30 M54,48 L94,62 M54,48 L46,98 M54,48 L16,48 M54,48 L30,26" stroke="#9fd0e6" stroke-width="1" fill="none"/>` +
    `<path d="M58,12 L54,48 L30,26 Z" fill="#ffffff"/><path d="M54,48 L94,62 L78,92 Z" fill="#b9dfee" opacity=".8"/>` +
    `<path d="M54,48 L46,98 L20,80 Z" fill="#d5eef8" opacity=".9"/>`);
}

// ---------------------------------------------------------------- weapons
function torpedo() {
  const defs = blockGrad('body', '#9aa4ad', '#2e353b');
  return svg(200, 34, defs,
    `<path d="M14,9 L4,2 L8,17 L4,32 L14,25 Z" fill="#2b3035"/>` +
    `<rect x="12" y="7" width="160" height="20" rx="6" fill="url(#body)" stroke="#15191c" stroke-width="1.2"/>` +
    `<path d="M170,7 C186,7 196,12 196,17 C196,22 186,27 170,27 Z" fill="#c6a335" stroke="#15191c" stroke-width="1.2"/>` +
    `<rect x="60" y="7" width="3" height="20" fill="#15191c" opacity=".7"/><rect x="120" y="7" width="3" height="20" fill="#15191c" opacity=".7"/>` +
    `<path d="M16,12 H168" stroke="#ffffff" stroke-width="1.4" opacity=".3"/>`);
}

function tomahawk() {
  const defs = blockGrad('body', '#e9edf0', '#8c959c') +
    `<linearGradient id="flame" x1="1" x2="0"><stop offset="0" stop-color="#fff3b0"/><stop offset=".4" stop-color="#ff9a2e"/><stop offset="1" stop-color="#ff4d1a" stop-opacity="0"/></linearGradient>`;
  // Drawn pointing right: projectile sprites are rotated to their flight heading.
  return svg(100, 44, defs,
    `<g transform="translate(0 -13)">` +
    `<path d="M2,35 L16,30 L16,40 Z" fill="url(#flame)"/>` +
    `<path d="M40,31 L52,18 L58,18 L50,31 Z M40,39 L52,52 L58,52 L50,39 Z" fill="#6f7a82" stroke="#2b3035" stroke-width=".8"/>` +
    `<path d="M16,30 L22,26 L22,44 L16,40 Z" fill="#5a646b"/>` +
    `<rect x="16" y="30" width="70" height="10" rx="4" fill="url(#body)" stroke="#2b3035" stroke-width="1"/>` +
    `<path d="M86,30 C94,30 98,33 98,35 C98,37 94,40 86,40 Z" fill="#2f3a42" stroke="#2b3035" stroke-width="1"/>` +
    `<rect x="60" y="30" width="2" height="10" fill="#c81e1e" opacity=".8"/></g>`);
}

// ---------------------------------------------------------------- build
const PER_TEAM = {
  carrier: ship(1.28, carrier),
  destroyer: ship(1.45, destroyer),
  frigate: ship(1.45, frigate),
  battleship: ship(1.12, battleship),
  submarine: ship(1.35, submarine),
  amphibious: ship(1.1, amphibious),
  swcc,
  plane: hornet, f35, helicopter, drone, stealth_bomber: stealthBomber,
  marine, marine_raider: marineRaider, seal,
  dock, tower, mine,
};

function write(relPath, content) {
  const file = path.join(OUT, relPath);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
  return content.length;
}

let total = 0;
let count = 0;
for (const [team, palette] of Object.entries(TEAMS)) {
  palette.key = team;
  for (const [type, draw] of Object.entries(PER_TEAM)) {
    total += write(`${team}/${type}.svg`, draw(palette));
    count += 1;
  }
}
total += write('neutral/pirate.svg', pirate()); count += 1;
total += write('neutral/iceberg.svg', iceberg()); count += 1;
total += write('weapons/torpedo.svg', torpedo()); count += 1;
total += write('weapons/tomahawk.svg', tomahawk()); count += 1;
total += write('weapons/admiral.svg', admiral()); count += 1;
total += write('weapons/mine.svg', mine(TEAMS.black)); count += 1;
console.log(`Wrote ${count} icons (${(total / 1024).toFixed(1)} KB) to ${path.relative(ROOT, OUT)}`);
