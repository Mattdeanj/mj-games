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

function svg(viewW, viewH, defs, body, beam = 1) {
  const content = beam === 1 ? body : `<g transform="scale(${beam} 1)">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(viewW * beam)} ${viewH}">` +
    `<defs>${defs}</defs>${content}</svg>\n`;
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

// ---------------------------------------------------------------- ships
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

// Ships are drawn from layered models (tools/ship_models.py -> tools/ship_models.json):
// hull and deck, raised superstructure blocks with cast shadows, weapons, sensors and
// markings, each painted here in the fleet's colours.
const SHIP_MODELS = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'ship_models.json'), 'utf8'));

/** Submarines are near-black whatever the fleet; the fleet shows as a tint. */
function submarinePalette(base) {
  const t = shipPalette(base);
  return { ...t, hullDark: darken(t.hull, 0.78), hull: darken(t.hull, 0.6), hullLight: darken(t.hullLight, 0.38) };
}

function layeredShip(type, p) {
  const model = SHIP_MODELS[type];
  const w = model.width;
  const h = model.height;
  const ink = darken(p.hullDark, 0.55);
  const mix = (a, b, t) => mixHex(a, b, t);
  const blurs = [...new Set(model.layers.filter((l) => l.blur).map((l) => l.blur))];
  const blurId = (b) => `b${String(b).replace('.', '_')}`;
  const defs =
    `<linearGradient id="hullG" x1="0" x2="1"><stop offset="0" stop-color="${p.hullLight}"/><stop offset=".45" stop-color="${p.hull}"/><stop offset="1" stop-color="${p.hullDark}"/></linearGradient>` +
    `<linearGradient id="deckG" x1="0" x2="1" y1="0" y2=".3"><stop offset="0" stop-color="${p.deckLight}"/><stop offset=".55" stop-color="${p.deck}"/><stop offset="1" stop-color="${mix(p.deck, '#000000', 0.12)}"/></linearGradient>` +
    `<pattern id="nonskid" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="none"/><circle cx="1" cy="1" r=".35" fill="#000" opacity=".18"/><circle cx="2.5" cy="2.2" r=".3" fill="#fff" opacity=".08"/></pattern>` +
    `<linearGradient id="fdG" x1="0" x2="1" y1="0" y2=".2"><stop offset="0" stop-color="${p.flightDeckLight}"/><stop offset="1" stop-color="${p.flightDeck}"/></linearGradient>` +
 `<linearGradient id="sideG" x1="0" x2="1" y1="0" y2=".4"><stop offset="0" stop-color="${mix(p.superLight, '#ffffff', 0.25)}"/><stop offset=".5" stop-color="${p.super}"/><stop offset="1" stop-color="${mix(p.superDark, '#000000', 0.2)}"/></linearGradient>` +
    `<linearGradient id="roofG" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${mix(p.superLight, p.super, 0.35)}"/><stop offset="1" stop-color="${mix(p.super, p.superDark, 0.25)}"/></linearGradient>` +
    `<linearGradient id="roof2G" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${p.superLight}"/><stop offset="1" stop-color="${p.super}"/></linearGradient>` +
    `<linearGradient id="arrayG" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#4a5b6c"/><stop offset="1" stop-color="#1b2530"/></linearGradient>` +
    `<radialGradient id="turretG" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${mix(p.superLight, '#ffffff', 0.2)}"/><stop offset="1" stop-color="${p.super}"/></radialGradient>` +
    `<radialGradient id="domeG" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#d9dfe4"/><stop offset="1" stop-color="#8b97a2"/></radialGradient>` +
    `<radialGradient id="tubeG" cx=".3" cy=".5" r=".9"><stop offset="0" stop-color="${p.hullLight}"/><stop offset="1" stop-color="${p.hullDark}"/></radialGradient>` +
    `<linearGradient id="subG" x1="0" x2="1"><stop offset="0" stop-color="${p.hullDark}"/><stop offset=".3" stop-color="${p.hullLight}"/><stop offset=".55" stop-color="${p.hull}"/><stop offset="1" stop-color="${p.hullDark}"/></linearGradient>` +
    blurs.map((b) => `<filter id="${blurId(b)}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${b}"/></filter>`).join('') +
    `<clipPath id="hc">${model.layers.filter((l) => l.kind === 'hull').map((l) => `<path d="${l.d}"/>`).join('')}</clipPath>`;
  const blurred = (l, fill) => `<path d="${l.d}" fill="${fill}" opacity="${l.tone}" filter="url(#${blurId(l.blur)})"/>`;
  const stroke = (l, color, width, extra = '') => `<path d="${l.d}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const paint = {
    hullShadow: (l) => blurred(l, '#000000'),
    castShadow: (l) => blurred(l, '#000000'),
    glow: (l) => `<g clip-path="url(#hc)">${blurred(l, '#ffffff')}</g>`,
    dim: (l) => (l.clip === 'roof' ? blurred(l, '#000000') : `<g clip-path="url(#hc)">${blurred(l, '#000000')}</g>`),
    subPlane: (l) => `<path d="${l.d}" fill="${p.hull}" stroke="${ink}" stroke-width=".7"/>`,
    foam: (l) => blurred(l, '#ffffff'),
    hull: (l) => `<path d="${l.d}" fill="url(#hullG)" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
    subHull: (l) => `<path d="${l.d}" fill="url(#subG)" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
    deck: (l) => `<path d="${l.d}" fill="url(#deckG)"/><path d="${l.d}" fill="url(#nonskid)" opacity=".5"/>`,
    flightDeck: (l) => `<path d="${l.d}" fill="url(#fdG)" stroke="${mix(p.flightDeck, '#000000', 0.3)}" stroke-width=".5"/>`,
    deckPlate: (l) => `<path d="${l.d}" fill="${mix(p.deck, '#000000', 0.1)}" stroke="${mix(p.deck, '#000000', 0.35)}" stroke-width=".4"/>`,
    side: (l) => `<path d="${l.d}" fill="url(#sideG)" stroke="${ink}" stroke-width=".7" stroke-linejoin="round"/>`,
    cps: (l) => `<path d="${l.d}" fill="${mix(p.deck, p.superLight, 0.3)}" stroke="${ink}" stroke-width=".5"/>`,
    lens: (l) => `<path d="${l.d}" fill="#7a5a1c" stroke="#2a1d06" stroke-width=".4"/>`,
    antenna: (l) => `<path d="${l.d}" fill="${mix(p.superDark, '#000000', 0.2)}" stroke="${ink}" stroke-width=".3"/>`,
    catwalk: (l) => `<path d="${l.d}" fill="${mix(p.hullDark, '#000000', 0.25)}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
    elevator: (l) => `<path d="${l.d}" fill="${p.flightDeckLight}" stroke="${mix(p.flightDeck, '#000000', 0.45)}" stroke-width=".7"/>`,
    cat: (l) => stroke(l, mix(p.flightDeckLight, '#ffffff', 0.35), l.w * 2.2, ' opacity=".7"'),
    jbd: (l) => `<path d="${l.d}" fill="${mix(p.flightDeckLight, p.super, 0.4)}" stroke="${ink}" stroke-width=".4"/>`,
    hatch: (l) => `<path d="${l.d}" fill="${mix(p.hull, '#000000', 0.25)}" stroke="#000000" stroke-width=".5" stroke-opacity=".6"/>`,
    tileSeam: (l) => stroke(l, p.hullLight, 0.6, ' opacity=".25"'),
    subSail: (l) => `<path d="${l.d}" fill="url(#subG)" stroke="${ink}" stroke-width=".8"/>`,
    subFillet: (l) => `<path d="${l.d}" fill="${p.hull}" stroke="${ink}" stroke-width=".4" stroke-opacity=".5"/>`,
    mast: (l) => `<path d="${l.d}" fill="${p.hullLight}" stroke="${ink}" stroke-width=".3"/>`,
    rubberRail: (l) => `<path d="${l.d}" fill="none" stroke="#1a1d21" stroke-width="2.2" stroke-linejoin="round"/>`,
    crewBody: (l) => `<path d="${l.d}" fill="${p.camo[0]}" stroke="#0b0d10" stroke-width=".4"/>`,
    raft: (l) => `<path d="${l.d}" fill="#e8e4da" stroke="#5b6066" stroke-width=".3"/>`,
    lifeline: (l) => stroke(l, mix(p.deckLight, '#ffffff', 0.35), 0.45, ' opacity=".7"'),
    grille: (l) => `<path d="${l.d}" fill="${mix(p.superDark, '#000000', 0.35)}" stroke="${ink}" stroke-width=".4"/>`,
    roof: (l) => `<path d="${l.d}" fill="url(#roofG)" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/>`,
    roof2: (l) => `<path d="${l.d}" fill="url(#roof2G)" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/>`,
    pilothouse: (l) => `<path d="${l.d}" fill="${mix(p.super, p.superDark, 0.4)}" stroke="${ink}" stroke-width=".4"/>`,
    panel: (l) => stroke(l, mix(p.super, '#000000', 0.3), 0.5),
    window: (l) => `<path d="${l.d}" fill="#142230" stroke="${ink}" stroke-width=".4"/>`,
    glint: (l) => stroke(l, '#ffffff', 0.6, ' opacity=".6"'),
    array: (l) => `<path d="${l.d}" fill="url(#arrayG)" stroke="${ink}" stroke-width=".4"/>`,
    vlsPlate: (l) => `<path d="${l.d}" fill="${mix(p.deck, '#000000', 0.32)}" stroke="${ink}" stroke-width=".5"/>`,
    vlsCell: (l) => `<path d="${l.d}" fill="${mix(p.deck, p.superLight, 0.25)}" stroke="${mix(p.deck, '#000000', 0.5)}" stroke-width=".25"/>`,
    turret: (l) => `<path d="${l.d}" fill="url(#turretG)" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/>`,
    turretHi: (l) => stroke(l, '#ffffff', 0.6, ' opacity=".55"'),
    barrel: (l) => `<path d="${l.d}" fill="${mix(p.superDark, '#000000', 0.2)}" stroke="${ink}" stroke-width=".3"/>`,
    dome: (l) => `<path d="${l.d}" fill="url(#domeG)" stroke="${mix(ink, '#888888', 0.3)}" stroke-width=".4"/>`,
    launcher: (l) => `<path d="${l.d}" fill="${mix(p.super, p.superDark, 0.5)}" stroke="${ink}" stroke-width=".4"/>`,
    dark: (l) => `<path d="${l.d}" fill="#0d1014"/>`,
    boat: (l) => `<path d="${l.d}" fill="#ece6d9" stroke="#4f555b" stroke-width=".4"/>`,
    boatInner: (l) => `<path d="${l.d}" fill="#9aa1a8"/>`,
    breakwater: (l) => `<path d="${l.d}" fill="${p.superLight}" stroke="${ink}" stroke-width=".4"/>`,
    chain: (l) => stroke(l, mix(p.deck, '#000000', 0.55), 0.7, ' stroke-dasharray=".8 .5"'),
    fitting: (l) => `<path d="${l.d}" fill="${mix(p.deck, '#000000', 0.45)}"/>`,
    spar: (l) => stroke(l, mix(p.superDark, '#000000', 0.25), l.w * 2.2),
    sparShadow: (l) => `<path d="${l.d}" stroke="#000000" stroke-width="${l.w * 2.2}" opacity=".28" fill="none" stroke-linecap="round" filter="url(#${blurId(l.blur)})"/>`,
    flag: (l) => `<path d="${l.d}" fill="${p.accent}" stroke="${ink}" stroke-width=".3"/>`,
    accent: (l) => `<path d="${l.d}" fill="${p.accent}" opacity=".95"/>`,
    mark: (l) => stroke(l, p.mark, l.w * 2.2, `${l.dash ? ` stroke-dasharray="${l.dash}"` : ''} opacity=".85"`),
    markFill: (l) => `<path d="${l.d}" fill="${p.mark}" opacity=".85"/>`,
    accentLine: (l) => stroke(l, p.accent, l.w * 2.2, `${l.dash ? ` stroke-dasharray="${l.dash}"` : ''} opacity=".95"`),
    warn: (l) => stroke(l, '#d94a3a', l.w * 2.2, `${l.dash ? ` stroke-dasharray="${l.dash}"` : ''} opacity=".9"`),
    craft: (l) => `<path d="${l.d}" fill="${mix(p.superLight, p.super, 0.35)}" stroke="${ink}" stroke-width=".35" stroke-linejoin="round"/>`,
    craftTail: (l) => `<path d="${l.d}" fill="${p.accent === '#ffffff' ? '#1f4e7a' : p.accent}"/>`,
    craftGlass: (l) => `<path d="${l.d}" fill="#1b3550"/>`,
    disc: (l) => `<path d="${l.d}" fill="#ffffff" opacity=".12" stroke="#ffffff" stroke-opacity=".2" stroke-width=".4"/>`,
    rotor: (l) => stroke(l, '#262b31', l.w * 2.2),
    rubber: (l) => `<path d="${l.d}" fill="${mix(p.hullDark, '#000000', 0.3)}"/>`,
    tile: (l) => stroke(l, '#000000', 0.3, ' opacity=".35"'),
    crew: (l) => `<path d="${l.d}" fill="${p.camo[1]}" stroke="#0b0d10" stroke-width=".5"/>`,
    text: (l) => `<text x="${l.x}" y="${l.y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${l.size}" fill="${p.mark}" opacity=".82">${l.text}</text>`,
  };
  const body = model.layers.map((l) => {
    const draw = paint[l.kind];
    if (!draw) throw new Error(`ship layer kind ${l.kind} has no paint`);
    return draw(l);
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>\n`;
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

function roundel(x, y, r, color) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="1.2" opacity=".75"/>` +
    `<path d="M${x},${y - r * 0.7} L${r1(x + r * 0.2)},${r1(y - r * 0.15)} L${r1(x + r * 0.68)},${r1(y - r * 0.15)} L${r1(x + r * 0.3)},${r1(y + r * 0.2)} L${r1(x + r * 0.45)},${r1(y + r * 0.7)} L${x},${r1(y + r * 0.4)} L${r1(x - r * 0.45)},${r1(y + r * 0.7)} L${r1(x - r * 0.3)},${r1(y + r * 0.2)} L${r1(x - r * 0.68)},${r1(y - r * 0.15)} L${r1(x - r * 0.2)},${r1(y - r * 0.15)} Z" fill="${color}" opacity=".7"/>`;
}

// Aircraft are layered models from tools/aircraft_planforms.py
// (-> tools/aircraft_outlines.json), built from each aircraft's real dimensions.
const OUTLINES = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'aircraft_outlines.json'), 'utf8'));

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
  carrier: (p) => layeredShip('carrier', shipPalette(p)),
  destroyer: (p) => layeredShip('destroyer', shipPalette(p)),
  cruiser: (p) => layeredShip('cruiser', shipPalette(p)),
  frigate: (p) => layeredShip('frigate', shipPalette(p)),
  battleship: (p) => layeredShip('battleship', shipPalette(p)),
  submarine: (p) => layeredShip('submarine', submarinePalette(p)),
  amphibious: (p) => layeredShip('amphibious', shipPalette(p)),
  swcc: (p) => layeredShip('swcc', shipPalette(p)),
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
