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
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
function battleship(base) {
  const p = shipPalette(base);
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

function swcc(base) {
  const p = shipPalette(base);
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

// Ships use fleet-tinted greys (real warships are haze grey); fleet colour also
// shows in deck markings and flags.
const SHIP_TINTS = {
  black: { deck: '#2c3137', deckLight: '#3b4148', hull: '#3c434b', hullDark: '#191d21', hullLight: '#59626b', super: '#5c656e', superLight: '#838c95', superDark: '#2f353b', line: '#6b747d', flightDeck: '#30353b', flightDeckLight: '#41474e' },
  grey: { deck: '#6b747c', deckLight: '#7f8890', hull: '#8f99a2', hullDark: '#5d666f', hullLight: '#b6bfc7', super: '#abb4bc', superLight: '#d5dbe0', superDark: '#76808a', line: '#9aa3ab', flightDeck: '#5c646c', flightDeckLight: '#6f777f' },
  green: { deck: '#475e4e', deckLight: '#567060', hull: '#5d806a', hullDark: '#344a3c', hullLight: '#83a58f', super: '#7e9e88', superLight: '#a7c2b0', superDark: '#4b6553', line: '#7b9585', flightDeck: '#435547', flightDeckLight: '#536658' },
  red: { deck: '#6a4b47', deckLight: '#7d5b56', hull: '#93655e', hullDark: '#583a36', hullLight: '#ba8f88', super: '#a98079', superLight: '#cfaaa4', superDark: '#6c4c47', line: '#977a76', flightDeck: '#583f3b', flightDeckLight: '#694c47' },
};

function shipPalette(p) {
  return { ...p, ...(SHIP_TINTS[p.key] || {}) };
}

function darken(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c * (1 - amount));
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** Tiny parked jet (F/A-18 planform) for carrier and amphibious decks. */
function parkedJet(x, y, rotation, fill, scale = 1) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})" fill="${fill}" stroke="#0b0d10" stroke-width=".3">` +
    `<path d="M0,-7 L1.2,-3 L1.6,-1 L6.5,1.4 L6.5,2.6 L1.6,2.2 L1.4,4.4 L3.4,5.8 L3.4,6.6 L-3.4,6.6 L-3.4,5.8 L-1.4,4.4 L-1.6,2.2 L-6.5,2.6 L-6.5,1.4 L-1.6,-1 L-1.2,-3 Z"/></g>`;
}

/** Tiny parked MV-22 Osprey (tiltrotor) for amphibious decks. */
function parkedOsprey(x, y, rotation, fill) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})" stroke="#0b0d10" stroke-width=".3">` +
    `<rect x="-1.6" y="-8" width="3.2" height="16" rx="1.4" fill="${fill}"/><rect x="-8" y="-2" width="16" height="2.4" fill="${fill}"/>` +
    `<circle cx="-8" cy="-0.8" r="4.6" fill="#ffffff" opacity=".18" stroke="none"/><circle cx="8" cy="-0.8" r="4.6" fill="#ffffff" opacity=".18" stroke="none"/>` +
    `<rect x="-4" y="6" width="8" height="1.6" fill="${fill}"/></g>`;
}

function octagon(cx, cy, r, fill) {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    return `${r1(cx + (Math.cos(a) * r) / BEAM)},${r1(cy + Math.sin(a) * r)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke="#0b0d10" stroke-width=".5"/>`;
}

/** Arleigh Burke-class destroyer (Flight IIA). */
function destroyer(base) {
  const p = shipPalette(base);
  const hull = 'M32,4 C40,22 45,60 46.5,112 L47,332 C47,360 45,382 42,394 L22,394 C19,382 17,360 17,332 L17.5,112 C19,60 24,22 32,4 Z';
  const deck = 'M32,10 C38,26 43,62 44.5,112 L45,330 C45,358 43,378 40.5,389 L23.5,389 C21,378 19,358 19,330 L19.5,112 C21,62 26,26 32,10 Z';
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super);
  return svg(64, 400, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.1"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    `<path d="M24,56 L32,47 L40,56" fill="none" stroke="${p.superLight}" stroke-width="1"/>` +
    `<circle cx="28.5" cy="34" r="1.1" fill="${p.hullDark}"/><circle cx="35.5" cy="34" r="1.1" fill="${p.hullDark}"/>` +
    // Mk45 5-inch gun: faceted turret and long barrel
    `<rect x="31" y="40" width="2" height="26" rx=".8" fill="${p.superDark}"/>` +
    `<polygon points="28,64 36,64 38,70 37,79 27,79 26,70" fill="url(#turret)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    // forward 32-cell VLS
    vlsCells(25.2, 86, 4, 8, 2.6, 0.8, p.superDark, p.hullDark) +
    // deckhouse with bridge and the forward SPY-1D faces
    `<polygon points="22,122 42,122 44,131 44,180 20,180 20,131" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="22.5" y="126" width="19" height="3.6" rx="1" fill="#16222e"/>` +
    octagon(22.6, 140, 4.6, '#2e3b48') + octagon(41.4, 140, 4.6, '#2e3b48') +
    `<path d="M26,154 L32,166 L38,154 M21,160 H43" stroke="${p.superDark}" stroke-width="1.3" fill="none"/>` +
    `<circle cx="32" cy="160" r="2.6" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".7"/>` +
    // two boxy funnels with exhaust pipes
    `<rect x="25" y="188" width="14" height="17" rx="3" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<circle cx="29" cy="194" r="2" fill="#0b0d10"/><circle cx="35" cy="194" r="2" fill="#0b0d10"/><circle cx="32" cy="200" r="1.8" fill="#0b0d10"/>` +
    `<rect x="25" y="218" width="14" height="17" rx="3" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<circle cx="29" cy="224" r="2" fill="#0b0d10"/><circle cx="35" cy="224" r="2" fill="#0b0d10"/><circle cx="32" cy="230" r="1.8" fill="#0b0d10"/>` +
    // RHIBs on davits
    `<rect x="17.5" y="196" width="4" height="15" rx="2" fill="#e9e3d6" stroke="#5a5f64" stroke-width=".4"/>` +
    `<rect x="42.5" y="196" width="4" height="15" rx="2" fill="#e9e3d6" stroke="#5a5f64" stroke-width=".4"/>` +
    // aft deckhouse with aft-facing SPY-1D faces and CIWS
    `<rect x="21" y="240" width="22" height="18" rx="2" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    octagon(22.6, 252, 4.2, '#2e3b48') + octagon(41.4, 252, 4.2, '#2e3b48') +
    `<circle cx="32" cy="246" r="3" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".6"/>` +
    // aft 64-cell VLS
    vlsCells(25.2, 264, 4, 16, 2.6, 0.8, p.superDark, p.hullDark) +
    // twin hangars and flight deck
    `<rect x="21" y="324" width="22" height="22" rx="1.5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<path d="M32,324 V346" stroke="${p.superDark}" stroke-width=".9"/>` +
    `<rect x="20.5" y="348" width="23" height="40" rx="1.5" fill="${p.deckLight}" opacity=".6"/>` +
    `<path d="M32,348 V388" stroke="${p.mark}" stroke-width=".8" stroke-dasharray="3 2" opacity=".85"/>` +
    helipad(32, 366, 15, p) +
    `<rect x="21" y="384" width="22" height="2.5" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

/** Ticonderoga-class Aegis cruiser: guns fore and aft, two missile blocks,
 * twin deckhouses carrying the SPY-1 arrays, and a raised air-search radar. */
function cruiser(base) {
  const p = shipPalette(base);
  const hull = 'M33,3 C42,22 47,62 48.5,116 L49,336 C49,364 47,384 43.5,396 L22.5,396 C19,384 17,364 17,336 L17.5,116 C19,62 24,22 33,3 Z';
  const deck = 'M33,9 C40,26 45,64 46.5,116 L47,334 C47,362 45,380 42,391 L24,391 C21,380 19,362 19,334 L19.5,116 C21,64 26,26 33,9 Z';
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super) +
    radial('dome', '#f4f7fa', '#9aa7b3', '.38', '.32');
  const gun = (y, flip) => flip
    ? `<rect x="32" y="${y + 6}" width="2" height="22" rx=".8" fill="${p.superDark}"/>` +
      `<polygon points="29,${y - 9} 37,${y - 9} 39,${y - 3} 38,${y + 6} 28,${y + 6} 27,${y - 3}" fill="url(#turret)" stroke="${p.hullDark}" stroke-width=".7"/>`
    : `<rect x="32" y="${y - 26}" width="2" height="22" rx=".8" fill="${p.superDark}"/>` +
      `<polygon points="28,${y - 6} 38,${y - 6} 39,${y + 3} 37,${y + 9} 29,${y + 9} 27,${y + 3}" fill="url(#turret)" stroke="${p.hullDark}" stroke-width=".7"/>`;
  return svg(66, 400, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.1"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    `<path d="M25,52 L33,43 L41,52" fill="none" stroke="${p.superLight}" stroke-width="1"/>` +
    gun(72, false) +
    // forward 61-cell VLS
    vlsCells(24.6, 90, 5, 6, 2.8, 0.8, p.superDark, p.hullDark) +
    // forward deckhouse with bridge and two SPY-1 faces
    `<polygon points="21,126 45,126 47,136 47,186 19,186 19,136" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="22" y="130" width="22" height="3.6" rx="1" fill="#16222e"/>` +
    octagon(20.8, 146, 5, '#2e3b48') + octagon(45.2, 146, 5, '#2e3b48') +
    // raised air-search radar on the mast: the cruiser's tell
    `<path d="M24,170 H42" stroke="${p.superDark}" stroke-width="1.4"/>` +
    `<circle cx="33" cy="164" r="10.5" fill="url(#dome)" stroke="${p.superDark}" stroke-width="1"/>` +
    `<path d="M24.5,164 H41.5 M33,155.5 V172.5" stroke="${p.superDark}" stroke-width=".7" opacity=".7"/>` +
    // two funnels
    `<rect x="25.5" y="194" width="15" height="18" rx="3.5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<circle cx="29.5" cy="200" r="2" fill="#0b0d10"/><circle cx="36.5" cy="200" r="2" fill="#0b0d10"/><circle cx="33" cy="206" r="1.8" fill="#0b0d10"/>` +
    `<rect x="25.5" y="220" width="15" height="18" rx="3.5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<circle cx="29.5" cy="226" r="2" fill="#0b0d10"/><circle cx="36.5" cy="226" r="2" fill="#0b0d10"/><circle cx="33" cy="232" r="1.8" fill="#0b0d10"/>` +
    // boats and Harpoon canisters
    `<rect x="18" y="198" width="4" height="15" rx="2" fill="#e9e3d6" stroke="#5a5f64" stroke-width=".4"/>` +
    `<rect x="44" y="198" width="4" height="15" rx="2" fill="#e9e3d6" stroke="#5a5f64" stroke-width=".4"/>` +
    `<g fill="${p.superDark}" stroke="${p.hullDark}" stroke-width=".4"><rect x="19" y="244" width="10" height="2.2" transform="rotate(-22 24 245)"/><rect x="19" y="248.5" width="10" height="2.2" transform="rotate(-22 24 249.5)"/>` +
    `<rect x="37" y="244" width="10" height="2.2" transform="rotate(22 42 245)"/><rect x="37" y="248.5" width="10" height="2.2" transform="rotate(22 42 249.5)"/></g>` +
    // aft deckhouse with the other two SPY-1 faces
    `<rect x="21" y="258" width="24" height="24" rx="2" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    octagon(21.6, 270, 4.6, '#2e3b48') + octagon(44.4, 270, 4.6, '#2e3b48') +
    `<circle cx="33" cy="266" r="3" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".6"/>` +
    // aft 61-cell VLS
    vlsCells(24.6, 288, 5, 6, 2.8, 0.8, p.superDark, p.hullDark) +
    // hangar and flight deck, aft gun on the fantail
    `<rect x="22" y="314" width="22" height="20" rx="1.5" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<rect x="21" y="336" width="24" height="30" rx="1.5" fill="${p.deckLight}" opacity=".6"/>` +
    helipad(33, 351, 13, p) +
    gun(376, true) +
    `<rect x="22" y="388" width="22" height="2.5" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

/** Constellation-class guided-missile frigate. */
function frigate(base) {
  const p = shipPalette(base);
  const hull = 'M28,4 C35,24 40,66 40.5,118 L40.5,334 C40.5,362 38.5,382 36,394 L20,394 C17.5,382 15.5,362 15.5,334 L15.5,118 C16,66 21,24 28,4 Z';
  const deck = 'M28,10 C33,28 37.5,68 38.5,118 L38.5,332 C38.5,360 36.5,378 34.5,389 L21.5,389 C19.5,378 17.5,360 17.5,332 L17.5,118 C18.5,68 23,28 28,10 Z';
  const defs = hullGrad('hull', p) + hullGrad('deck', p, p.deck, p.deck, p.deckLight) +
    blockGrad('super', p.superLight, p.super) + radial('turret', p.superLight, p.super);
  return svg(56, 400, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.1"/>` +
    `<path d="${deck}" fill="url(#deck)"/>` +
    `<path d="M21,50 L28,42 L35,50" fill="none" stroke="${p.superLight}" stroke-width="1"/>` +
    // Mk110 57 mm gun in a stealth shield
    `<rect x="27.2" y="44" width="1.6" height="16" fill="${p.superDark}"/>` +
    `<polygon points="25,58 31,58 33,64 31,70 25,70 23,64" fill="url(#turret)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    // 32-cell VLS
    vlsCells(21.4, 80, 4, 8, 2.4, 0.8, p.superDark, p.hullDark) +
    // superstructure with integrated mast and SPY-6 arrays
    `<polygon points="19,114 37,114 38.5,124 38.5,190 17.5,190 17.5,124" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".8"/>` +
    `<rect x="20" y="117" width="16" height="3.4" rx="1" fill="#16222e"/>` +
    `<rect x="17.8" y="130" width="4" height="9" fill="#2e3b48"/><rect x="34.2" y="130" width="4" height="9" fill="#2e3b48"/>` +
    `<polygon points="22,146 34,146 35.5,168 20.5,168" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".7"/>` +
    `<circle cx="28" cy="157" r="3.2" fill="${p.superDark}"/>` +
    `<rect x="24" y="180" width="8" height="5" fill="#2e3b48"/>` +
    // single funnel
    `<rect x="22" y="196" width="12" height="20" rx="4" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<ellipse cx="25.5" cy="206" rx="2" ry="5" fill="#0b0d10"/><ellipse cx="30.5" cy="206" rx="2" ry="5" fill="#0b0d10"/>` +
    // NSM launchers set across the deck
    `<g fill="${p.superDark}" stroke="${p.hullDark}" stroke-width=".4"><rect x="18" y="224" width="9" height="2" transform="rotate(-25 22 225)"/><rect x="18" y="228" width="9" height="2" transform="rotate(-25 22 229)"/>` +
    `<rect x="29" y="224" width="9" height="2" transform="rotate(25 34 225)"/><rect x="29" y="228" width="9" height="2" transform="rotate(25 34 229)"/></g>` +
    // hangar with RAM launcher, flight deck
    `<rect x="18.5" y="244" width="19" height="52" rx="2" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".7"/>` +
    `<circle cx="28" cy="252" r="3.2" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".6"/>` +
    `<rect x="18" y="298" width="20" height="88" rx="1.5" fill="${p.deckLight}" opacity=".55"/>` +
    `<path d="M28,298 V386" stroke="${p.mark}" stroke-width=".8" stroke-dasharray="3 2" opacity=".85"/>` +
    helipad(28, 330, 14, p) +
    `<rect x="18.5" y="382" width="19" height="2.5" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

/** Virginia-class attack submarine. */
function submarine(base) {
  // Submarines are near-black whatever the fleet; the fleet shows as a tint.
  const tinted = shipPalette(base);
  const p = { ...tinted, hullDark: darken(tinted.hull, 0.72), hull: darken(tinted.hull, 0.55), hullLight: darken(tinted.hullLight, 0.35) };
  const hull = 'M25,6 C34,6 40,22 40,48 L40,214 C40,244 34,266 28,282 L22,282 C16,266 10,244 10,214 L10,48 C10,22 16,6 25,6 Z';
  let tiles = '';
  for (let y = 20; y < 270; y += 6) tiles += `M10,${y} H40 `;
  const defs = hullGrad('hull', p, p.hullDark, shade(p.hullDark, 0.18), shade(p.hull, 0.1)) + blockGrad('sail', shade(p.hull, 0.05), p.hullDark) +
    `<clipPath id="hc"><path d="${hull}"/></clipPath>`;
  return svg(50, 300, defs,
    // stern planes with end plates and the upper rudder
    `<path d="M10,256 L3,262 L3,268 L10,266 Z M40,256 L47,262 L47,268 L40,266 Z" fill="${p.hullDark}" stroke="#05070a" stroke-width=".5"/>` +
    `<rect x="1.5" y="258" width="2.6" height="12" rx="1" fill="${p.hullDark}"/><rect x="45.9" y="258" width="2.6" height="12" rx="1" fill="${p.hullDark}"/>` +
    `<path d="${hull}" fill="url(#hull)" stroke="#05070a" stroke-width="1.1"/>` +
    // anechoic tile courses
    `<path d="${tiles}" stroke="#000" stroke-width=".35" opacity=".35" clip-path="url(#hc)"/>` +
    `<path d="M25,12 V270" stroke="${p.hullLight}" stroke-width=".8" opacity=".25"/>` +
    // Virginia Payload Tubes ahead of the sail
    `<circle cx="25" cy="36" r="5" fill="${p.hullDark}" stroke="${p.hullLight}" stroke-width=".6" opacity=".9"/>` +
    `<circle cx="25" cy="52" r="5" fill="${p.hullDark}" stroke="${p.hullLight}" stroke-width=".6" opacity=".9"/>` +
    // sail: clean teardrop, no sail planes, with masts
    `<path d="M25,70 C30,70 31.6,79 31.6,90 L31.2,108 C31,111.5 28.5,114 25,114 C21.5,114 19,111.5 18.8,108 L18.4,90 C18.4,79 20,70 25,70 Z" fill="url(#sail)" stroke="#05070a" stroke-width=".9"/>` +
    `<circle cx="25" cy="80" r="1.3" fill="${p.hullLight}"/><rect x="24" y="86" width="2" height="4" rx="1" fill="${p.hullLight}"/><circle cx="25" cy="95" r="1" fill="${p.hullLight}"/>` +
    `<rect x="21" y="136" width="8" height="16" rx="2" fill="#000" opacity=".35"/>` +
    // pumpjet propulsor
    `<rect x="20" y="280" width="10" height="12" rx="3.5" fill="${p.hullDark}" stroke="#05070a" stroke-width=".6"/>` +
    `<path d="M21,286 H29" stroke="${p.hullLight}" stroke-width=".5" opacity=".5"/>` +
    `<rect x="20" y="226" width="10" height="2.6" fill="${p.accent}" opacity=".85"/>`, BEAM);
}

/** America-class amphibious assault ship. */
function amphibious(base) {
  const p = shipPalette(base);
  const deck = 'M50,8 C64,10 77,24 83,50 L86,64 L86,392 L14,392 L14,64 L17,50 C23,24 36,10 50,8 Z';
  const hull = 'M50,4 C66,6 80,22 86,50 L88,66 L88,396 L12,396 L12,66 L14,50 C20,22 34,6 50,4 Z';
  let spots = '';
  [78, 112, 146, 180, 214, 248, 282, 316, 350].forEach((y) => {
    spots += `<circle cx="34" cy="${y}" r="10" fill="none" stroke="${p.mark}" stroke-width=".9" stroke-dasharray="2 1.6" opacity=".7"/>` +
      `<circle cx="34" cy="${y}" r="1.4" fill="${p.mark}" opacity=".7"/>`;
  });
  const defs = hullGrad('hull', p) + hullGrad('fd', p, p.flightDeck, p.flightDeck, p.flightDeckLight) + blockGrad('super', p.superLight, p.super);
  return svg(100, 400, defs,
    `<path d="${hull}" fill="url(#hull)" stroke="${p.hullDark}" stroke-width="1.2"/>` +
    `<path d="${deck}" fill="url(#fd)"/>` +
    `<path d="M50,30 V390" stroke="${p.mark}" stroke-width=".8" opacity=".35"/>` +
    `<path d="M52,40 V390" stroke="${p.accent}" stroke-width="1" stroke-dasharray="6 5" opacity=".7"/>` +
    spots +
    // deck-edge elevators (port mid, starboard aft of the island)
    `<rect x="6" y="236" width="12" height="28" fill="${p.flightDeckLight}" stroke="${p.line}" stroke-width=".8"/>` +
    `<rect x="82" y="252" width="12" height="30" fill="${p.flightDeckLight}" stroke="${p.line}" stroke-width=".8"/>` +
    // island with bridge, two stacks, mast and radars
    `<path d="M70,128 L84,124 L86,130 L86,212 L70,212 Z" fill="url(#super)" stroke="${p.hullDark}" stroke-width=".9"/>` +
    `<rect x="71.5" y="132" width="12" height="4" rx="1" fill="#16222e"/>` +
    `<rect x="72" y="146" width="10" height="12" rx="3" fill="${p.superDark}"/><ellipse cx="77" cy="152" rx="3" ry="4" fill="#0b0d10"/>` +
    `<path d="M77,164 V194 M71,178 H85" stroke="${p.superDark}" stroke-width="1.4"/>` +
    `<rect x="70.5" y="176" width="13" height="2.6" rx="1" fill="${p.superLight}"/>` +
    `<circle cx="77" cy="188" r="3" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".7"/>` +
    `<rect x="72" y="196" width="10" height="12" rx="3" fill="${p.superDark}"/><ellipse cx="77" cy="202" rx="3" ry="4" fill="#0b0d10"/>` +
    // parked MV-22s and F-35Bs
    parkedOsprey(74, 300, 0, p.superDark) + parkedOsprey(74, 330, 0, p.superDark) + parkedOsprey(74, 360, 0, p.superDark) +
    parkedJet(72, 86, 0, p.superDark, 1.1) + parkedJet(72, 104, 0, p.superDark, 1.1) +
    `<text x="50" y="52" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="16" fill="${p.mark}" opacity=".75">6</text>` +
    `<rect x="40" y="386" width="20" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
}

/** Gerald R. Ford-class carrier: island aft on starboard, 9-degree angled deck. */
function carrier(base) {
  const p = shipPalette(base);
  const deck = 'M62,6 C74,8 84,22 88,44 L92,90 L94,92 L94,250 L96,252 L96,350 L94,352 L94,410 L90,428 L50,432 L34,430 L26,420 L14,378 L8,330 L6,300 L10,280 L20,232 L30,190 L34,150 L36,90 C38,46 46,18 62,6 Z';
  // Angled-deck centreline runs about 9 degrees off the ship's axis.
  const cl = { x0: 32, y0: 424, x1: 66, y1: 198 };
  const len = Math.hypot(cl.x1 - cl.x0, cl.y1 - cl.y0);
  const ux = (cl.x1 - cl.x0) / len;
  const uy = (cl.y1 - cl.y0) / len;
  const nx = -uy;
  const ny = ux;
  const along = (t, off) => [r1(cl.x0 + ux * len * t + nx * off), r1(cl.y0 + uy * len * t + ny * off)];
  const line = (t0, t1, off) => { const [a, b] = along(t0, off); const [c, d] = along(t1, off); return `M${a},${b} L${c},${d}`; };
  let wires = '';
  [0.1, 0.14, 0.18].forEach((t) => { wires += line(t, t, 0) + ' '; const [a, b] = along(t, -12); const [c, d] = along(t, 12); wires += `M${a},${b} L${c},${d} `; });
  const defs = hullGrad('fd', p, p.flightDeck, p.flightDeck, p.flightDeckLight) + blockGrad('super', p.superLight, p.super);
  const jets = [
    [84, 40, -20], [86, 58, -20], [87, 76, -20], [88, 120, 0], [88, 138, 0],
    [86, 318, 180], [86, 336, 180], [86, 354, 180], [84, 380, 160], [80, 400, 160],
    [44, 60, 20], [42, 78, 20],
  ].map(([x, y, r]) => parkedJet(x, y, r, p.superDark, 1.15)).join('');
  return svg(104, 440, defs,
    `<path d="${deck}" fill="#000" opacity=".35" transform="translate(2 3)"/>` +
    `<path d="${deck}" fill="url(#fd)" stroke="${p.hullDark}" stroke-width="1.4" stroke-linejoin="round"/>` +
    // bow catapults with blast deflectors
    `<path d="M54,26 V112 M72,30 V112" stroke="${p.mark}" stroke-width="1" opacity=".55"/>` +
    `<rect x="50" y="114" width="8" height="3" fill="${p.line}"/><rect x="68" y="114" width="8" height="3" fill="${p.line}"/>` +
    // angled landing area: edge lines, dashed centreline, foul line, arresting wires
    `<path d="${line(0.02, 1, -13)} ${line(0.02, 1, 13)}" stroke="${p.mark}" stroke-width="1.1" opacity=".75"/>` +
    `<path d="${line(0.02, 1, 0)}" stroke="${p.accent}" stroke-width="1.3" stroke-dasharray="7 5" opacity=".9"/>` +
    `<path d="${wires}" stroke="${p.mark}" stroke-width=".9" opacity=".8"/>` +
    // waist catapults on the angled deck
    `<path d="${line(0.62, 0.95, -6)} ${line(0.55, 0.9, 6)}" stroke="${p.mark}" stroke-width=".9" opacity=".5"/>` +
    `<path d="M66,198 L94,206" stroke="#d94a3a" stroke-width="1.2" stroke-dasharray="3 2" opacity=".85"/>` +
    // deck-edge elevators: two starboard forward of the island, one port aft
    `<rect x="93" y="150" width="10" height="24" fill="${p.flightDeckLight}" stroke="${p.line}" stroke-width=".8"/>` +
    `<rect x="93" y="200" width="10" height="24" fill="${p.flightDeckLight}" stroke="${p.line}" stroke-width=".8"/>` +
    `<rect x="1" y="338" width="11" height="24" fill="${p.flightDeckLight}" stroke="${p.line}" stroke-width=".8"/>` +
    // island set well aft (Ford), with bridge, mast and dual-band radar faces
    `<path d="M84,272 L96,268 L100,274 L100,308 L96,312 L84,310 Z" fill="${p.super}" stroke="${p.hullDark}" stroke-width=".9"/>` +
    `<rect x="86" y="274" width="11" height="4" rx="1" fill="#16222e"/>` +
    octagon(86, 286, 3.6, '#2e3b48') + octagon(98, 286, 3.6, '#2e3b48') +
    `<path d="M92,290 V306 M86,298 H99" stroke="${p.superDark}" stroke-width="1.3"/>` +
    `<circle cx="92" cy="298" r="2.6" fill="${p.superLight}" stroke="${p.superDark}" stroke-width=".6"/>` +
    jets +
    `<text x="62" y="52" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="17" fill="${p.mark}" opacity=".8">78</text>` +
    `<rect x="48" y="424" width="30" height="3" fill="${p.accent}" opacity=".9"/>`, BEAM);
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

// Aircraft are drawn on outlines traced from reference silhouettes
// (tools/trace_aircraft.py -> tools/aircraft_outlines.json), so their planforms
// match the real aircraft. Shading, glass, tails and fleet colours go on top.
const OUTLINES = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'aircraft_outlines.json'), 'utf8'));

function pathBounds(d) {
  const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const xs = nums.map((n) => n[0]);
  const ys = nums.map((n) => n[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/**
 * Shared renderer for a traced airframe.
 * options.glassBelow: holes whose centre is above this y are canopy glass; the rest are dark.
 * options.accentFill: (bounds) => fill colour for lighter painted details, or null to skip.
 * options.extras: (a, outline) => extra SVG drawn on top.
 */
function tracedAircraft(type, p, options = {}) {
  const outline = OUTLINES[type];
  const a = airframe(p);
  const w = outline.width;
  const h = outline.height;
  const body = outline.outline.join(' ');
  const glassTop = options.glassTop || '#cfe9ff';
  const glassBottom = options.glassBottom || '#1b3550';
  const defs = airDefs(a, glassTop, glassBottom) +
    `<clipPath id="body"><path d="${body}"/></clipPath>` +
    `<linearGradient id="lit" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset=".36" stop-color="#000" stop-opacity="0"/>` +
    `<stop offset=".5" stop-color="#fff" stop-opacity=".24"/><stop offset=".64" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>` +
    `<linearGradient id="litV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>`;
  const holes = outline.holes.map((d) => {
    const b = pathBounds(d);
    const isGlass = b.cy < (options.glassBelow ?? h * 0.45);
    return `<path d="${d}" fill="${isGlass ? 'url(#glass)' : '#14181c'}" stroke="#0b0e12" stroke-width=".7"/>`;
  }).join('');
  const accents = options.accentFill
    ? outline.accents.map((d) => {
      const fill = options.accentFill(pathBounds(d), a);
      return fill ? `<path d="${d}" fill="${fill}" stroke="#0b0d10" stroke-width=".6"/>` : '';
    }).join('')
    : '';
  return svg(w, h, defs,
    `<path d="${body}" fill="${a.base}"/>` +
    `<g clip-path="url(#body)"><rect width="${w}" height="${h}" fill="url(#lit)"/><rect width="${w}" height="${h}" fill="url(#litV)"/>` +
    `<path d="M${r1(w / 2)},0 V${h}" stroke="${a.line}" stroke-width=".7" opacity=".7"/>${options.underlay ? options.underlay(a, outline) : ''}</g>` +
    `<path d="${body}" fill="none" stroke="${a.dark}" stroke-width="1.1" stroke-linejoin="round"/>` +
    holes + accents + (options.extras ? options.extras(a, outline) : ''));
}

function mixHex(from, to, amount) {
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (shiftBy) => Math.round(((a >> shiftBy) & 255) + ((((b >> shiftBy) & 255) - ((a >> shiftBy) & 255)) * amount));
  return `#${((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1)}`;
}

/**
 * Jets built as layered models (tools/aircraft_planforms.py): wings, fuselage,
 * bulges and stealth facets, cast shadows, canted tails and canopy, lit from
 * the upper left. Each layer kind is painted here in the fleet's colours.
 */
function layeredAircraft(type, p, glassTop, glassBottom) {
  const a = airframe(p);
  const model = OUTLINES[type];
  const w = model.width;
  const h = model.height;
  const mark = a.light === '#cdd4da' ? '#55606b' : a.stripe;
  const tone = (t) => (t >= 0 ? mixHex(a.base, '#ffffff', t) : mixHex(a.base, '#000000', -t));
  const ink = mixHex(a.dark, '#000000', 0.45);
  const solid = new Set(['skin', 'wing', 'body', 'tail', 'tailEdge', 'nozzle', 'nozzleBox', 'missile', 'store']);
  const defs = airDefs(a, glassTop, glassBottom) +
    `<linearGradient id="skinL" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${tone(0.2)}"/><stop offset="1" stop-color="${tone(0.02)}"/></linearGradient>` +
    `<linearGradient id="skinR" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${tone(0.04)}"/><stop offset="1" stop-color="${tone(-0.16)}"/></linearGradient>` +
    `<linearGradient id="skinC" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${tone(0.16)}"/><stop offset="1" stop-color="${tone(-0.14)}"/></linearGradient>` +
    `<linearGradient id="hull" x1="0" x2="1"><stop offset="0" stop-color="${tone(-0.05)}"/><stop offset=".3" stop-color="${tone(0.28)}"/>` +
    `<stop offset=".55" stop-color="${tone(0.05)}"/><stop offset="1" stop-color="${tone(-0.3)}"/></linearGradient>` +
    `<linearGradient id="tube" x1="0" x2="1"><stop offset="0" stop-color="${tone(-0.12)}"/><stop offset=".3" stop-color="${tone(0.4)}"/>` +
    `<stop offset=".5" stop-color="${tone(0.12)}"/><stop offset="1" stop-color="${tone(-0.32)}"/></linearGradient>` +
    `<linearGradient id="finL" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${mixHex(a.tail, '#000000', 0.15)}"/><stop offset="1" stop-color="${mixHex(a.tail, '#000000', 0.45)}"/></linearGradient>` +
    `<linearGradient id="finR" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${mixHex(a.tail, '#ffffff', 0.42)}"/><stop offset="1" stop-color="${a.tail}"/></linearGradient>` +
    `<linearGradient id="metal" x1="0" x2="1"><stop offset="0" stop-color="#3a4047"/><stop offset=".35" stop-color="#8a939c"/><stop offset=".6" stop-color="#4c535b"/><stop offset="1" stop-color="#22272c"/></linearGradient>` +
    `<linearGradient id="litV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient>` +
    `<linearGradient id="skin" x1="0" x2="1" y1="0" y2=".25"><stop offset="0" stop-color="${tone(0.22)}"/><stop offset=".42" stop-color="${tone(0.1)}"/>` +
    `<stop offset=".58" stop-color="${tone(-0.02)}"/><stop offset="1" stop-color="${tone(-0.2)}"/></linearGradient>` +
    [...new Set(model.layers.filter((l) => l.blur).map((l) => l.blur))]
      .map((b) => `<filter id="blur${String(b).replace('.', '_')}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${b}"/></filter>`).join('') +
    `<clipPath id="body">${model.layers.filter((l) => solid.has(l.kind)).map((l) => `<path d="${l.d}"/>`).join('')}</clipPath>`;
  const clipped = (inner) => `<g clip-path="url(#body)">${inner}</g>`;
  const blurred = (l, fill) => clipped(`<path d="${l.d}" fill="${fill}" opacity="${l.tone}" filter="url(#blur${String(l.blur).replace('.', '_')})"/>`);
  const paint = {
    skin: (l) => `<path d="${l.d}" fill="url(#skin)"/>`,
    glow: (l) => blurred(l, '#ffffff'),
    dim: (l) => blurred(l, '#000000'),
    camo: (l) => clipped(`<path d="${l.d}" fill="${tone(-0.13)}"/>`),
    ram: (l) => clipped(`<path d="${l.d}" fill="${tone(-0.24)}"/>`),
    crease: (l) => `<path d="${l.d}" stroke="${l.side === 'R' ? tone(-0.42) : tone(0.62)}" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round" opacity="${l.side === 'R' ? 0.75 : 0.9}" fill="none"/>`,
    panel: (l) => `<path d="${l.d}" stroke="${tone(-0.3)}" stroke-width=".6" fill="none"/>`,
    wing: (l) => `<path d="${l.d}" fill="url(#skin${l.side || 'C'})"/>`,
    body: (l) => `<path d="${l.d}" fill="url(#hull)"/>`,
    tube: (l) => `<path d="${l.d}" fill="url(#tube)"/>`,
    facet: (l) => `<path d="${l.d}" fill="${tone(l.tone)}" stroke="${tone(l.tone - 0.12)}" stroke-width=".35" stroke-linejoin="round"/>`,
    hilite: (l) => `<path d="${l.d}" fill="#ffffff" opacity="${l.tone}"/>`,
    shade: (l) => `<path d="${l.d}" fill="#000000" opacity="${l.tone}"/>`,
    shadow: (l) => `<path d="${l.d}" fill="#000000" opacity=".3"/>`,
    tailEdge: (l) => `<path d="${l.d}" fill="${mixHex(a.tail, '#000000', 0.6)}" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/>`,
    tail: (l) => `<path d="${l.d}" fill="url(#fin${l.side})" stroke="${ink}" stroke-width=".8" stroke-linejoin="round"/>`,
    stripe: (l) => `<path d="${l.d}" stroke="${a.stripe}" stroke-width="2" stroke-linecap="round" opacity=".95" fill="none"/>`,
    glass: (l) => `<path d="${l.d}" fill="url(#glass)" stroke="${ink}" stroke-width="1"/>`,
    glint: (l) => `<path d="${l.d}" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".75" fill="none"/>`,
    frame: (l) => `<path d="${l.d}" stroke="#10151a" stroke-width="1.4" fill="none"/>`,
    dark: (l) => `<path d="${l.d}" fill="#121519"/>`,
    trench: (l) => `<path d="${l.d}" fill="${tone(-0.5)}" stroke="${ink}" stroke-width=".6"/>`,
    nozzle: (l) => `<path d="${l.d}" fill="url(#metal)"/>`,
    nozzleBox: (l) => `<path d="${l.d}" fill="url(#metal)"/>`,
    missile: (l) => `<path d="${l.d}" fill="#e6e9ec" stroke="#5a6168" stroke-width=".5"/>`,
    missileFin: (l) => `<path d="${l.d}" fill="#9aa1a8" stroke="#5a6168" stroke-width=".4"/>`,
    seeker: (l) => `<path d="${l.d}" fill="#6d7f8c"/>`,
    store: (l) => `<path d="${l.d}" fill="${tone(0.3)}" stroke="${ink}" stroke-width=".5"/>`,
    line: (l) => `<path d="${l.d}" stroke="${tone(-0.32)}" stroke-width=".8" fill="none" opacity=".9"/>`,
    zig: (l) => `<path d="${l.d}" stroke="${tone(-0.36)}" stroke-width=".9" fill="none" stroke-linejoin="miter"/>`,
    edgeHi: (l) => `<path d="${l.d}" stroke="${tone(0.6)}" stroke-width="1.2" stroke-linecap="round" opacity="${l.side === 'R' ? 0.45 : 0.9}" fill="none"/>`,
    roundel: (l) => roundel(l.x, l.y, Math.max(5, l.r * 1.6), mark),
    disc: (l) => `<path d="${l.d}" fill="#ffffff" opacity=".08" stroke="#ffffff" stroke-opacity=".12" stroke-width=".8"/>`,
    blade: (l) => `<path d="${l.d}" fill="#30363d" stroke="${ink}" stroke-width=".7" stroke-linejoin="round"/>`,
    bladeHi: (l) => `<path d="${l.d}" stroke="#7d8790" stroke-width="1" opacity=".8" fill="none"/>`,
    tip: (l) => `<path d="${l.d}" fill="${a.stripe === '#ffffff' ? '#f2c94c' : a.stripe}"/>`,
    hub: (l) => `<path d="${l.d}" fill="url(#metal)" stroke="${ink}" stroke-width=".8"/>`,
    hubCap: (l) => `<path d="${l.d}" fill="${tone(0.4)}"/>`,
  };
  // A dark keyline round the whole airframe keeps the silhouette crisp on the board.
  const keyline = model.layers.filter((l) => solid.has(l.kind))
    .map((l) => `<path d="${l.d}" fill="${ink}" stroke="${ink}" stroke-width="${model.keyline || 2.6}" stroke-linejoin="round"/>`).join('');
  const layers = model.layers.map((l) => paint[l.kind](l)).join('');
  return svg(w, h, defs, keyline + layers +
    `<g clip-path="url(#body)"><rect width="${w}" height="${h}" fill="url(#litV)"/></g>`);
}

/** F/A-18E/F Super Hornet: long LEX, dogtooth wing, outward-canted twin tails, wingtip AIM-9s. */
function hornet(p) {
  return layeredAircraft('plane', p, '#cfe9ff', '#1b3550');
}

/** F-35C Lightning II: big carrier wing, caret intakes, single nozzle, gold canopy. */
function f35(p) {
  return layeredAircraft('f35', p, '#ffe7a3', '#5e4613');
}

/** F-22 Raptor: chined nose, 42-degree diamond wing, caret intakes, 2-D nozzles. */
function f22(p) {
  return layeredAircraft('f22', p, '#ffe7a3', '#6a4c10');
}

/** MH-60R Seahawk: four-blade rotor, engine cowlings, torpedo and Hellfires on the pylons. */
function helicopter(p) {
  return layeredAircraft('helicopter', p, '#cfe9ff', '#1b3550');
}

/** MQ-9 Reaper / SeaGuardian: long straight wing, satcom nose, V-tail, pusher prop. */
function drone(p) {
  return layeredAircraft('drone', p, '#cfe9ff', '#1b3550');
}

/** B-2 Spirit: 33-degree flying wing, double-W trailing edge, sawtooth intakes, exhaust trenches. */
function stealthBomber(p) {
  return layeredAircraft('stealth_bomber', p, '#8fa3b5', '#121a22');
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
    `<path d="M45,31 L47,17 L52,17 L55,31 Z M45,39 L47,53 L52,53 L55,39 Z" fill="#6f7a82" stroke="#2b3035" stroke-width=".8"/>` +
    `<path d="M16,30 L22,26 L22,44 L16,40 Z" fill="#5a646b"/>` +
    `<rect x="16" y="30" width="70" height="10" rx="4" fill="url(#body)" stroke="#2b3035" stroke-width="1"/>` +
    `<path d="M86,30 C94,30 98,33 98,35 C98,37 94,40 86,40 Z" fill="#2f3a42" stroke="#2b3035" stroke-width="1"/>` +
    `<rect x="60" y="30" width="2" height="10" fill="#c81e1e" opacity=".8"/></g>`);
}

// ---------------------------------------------------------------- build
const PER_TEAM = {
  carrier: ship(1.18, carrier),
  destroyer: ship(1.45, destroyer),
  cruiser: ship(1.5, cruiser),
  frigate: ship(1.45, frigate),
  battleship: ship(1.42, battleship),
  submarine: ship(1.2, submarine),
  amphibious: ship(1.1, amphibious),
  swcc,
  plane: hornet, f35, f22, helicopter, drone, stealth_bomber: stealthBomber,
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
