/* ================================================================
 * Lobby art: illustrated scenes for each win condition, and live
 * previews of each map drawn from a real generated board.
 * ================================================================ */

let lobbyArtSeq = 0;

/* Older Safari lacks roundRect: fall back to square corners. */
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRectFallback(x, y, w, h) {
    this.rect(x, y, w, h);
  };
}

/* ---------- Scene kit (side view, 200 × 120) ---------- */
function artFrame(scene, options = {}) {
  const {
    sky = ['#0b2440', '#3a7aa6'],
    sea = ['#1d5f8c', '#0a2a45'],
    glow = '#ffd48a',
    glowX = 150,
    glowY = 50,
    horizon = 66,
    extraDefs = '',
    over = '',
  } = options;
  const id = `lart${lobbyArtSeq += 1}`;
  const glitter = Array.from({ length: 7 }, (_, index) => {
    const y = horizon + 4 + index * 6.5;
    const width = 26 - index * 2.5;
    return `<path d="M${glowX - width / 2 + (index % 2) * 4} ${y} h${width}" stroke="${glow}" stroke-opacity="${0.55 - index * 0.06}" stroke-width="1.1" stroke-linecap="round"/>`;
  }).join('');
  const swell = Array.from({ length: 6 }, (_, index) => {
    const y = horizon + 8 + index * 9;
    return `<path d="M0 ${y} Q 25 ${y - 2.5} 50 ${y} T 100 ${y} T 150 ${y} T 200 ${y}" stroke="#bfe3ff" stroke-opacity="${0.12 + index * 0.02}" stroke-width="0.8" fill="none"/>`;
  }).join('');
  return `<svg class="pm-mode-art" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sea[0]}"/><stop offset="1" stop-color="${sea[1]}"/></linearGradient>
      <radialGradient id="${id}g" cx="${glowX / 200}" cy="${glowY / 120}" r="0.5"><stop offset="0" stop-color="${glow}" stop-opacity="0.9"/><stop offset="0.18" stop-color="${glow}" stop-opacity="0.3"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}v" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
      ${extraDefs.replaceAll('$id', id)}
    </defs>
    <rect width="200" height="${horizon}" fill="url(#${id}s)"/>
    <rect y="${horizon}" width="200" height="${120 - horizon}" fill="url(#${id}w)"/>
    <rect width="200" height="120" fill="url(#${id}g)"/>
    <path d="M0 ${horizon} H200" stroke="#ffffff" stroke-opacity="0.18" stroke-width="0.6"/>
    ${glitter}${swell}
    ${scene.replaceAll('$id', id)}
    ${over.replaceAll('$id', id)}
    <rect width="200" height="120" fill="url(#${id}v)"/>
  </svg>`;
}

const SHIP_SHAPES = {
  carrier: (fill, accent) => `
    <path d="M-50 0 L44 0 L52 -6 L-53 -6 Z" fill="${fill}"/>
    <path d="M-49 -1.6 H45" stroke="#8a2622" stroke-width="1.6"/>
    <path d="M-57 -6 L57 -6 L54 -9.5 L-58 -9.5 Z" fill="${accent}"/>
    <path d="M-44 -7.8 H34" stroke="#e9eef3" stroke-width="0.6" stroke-dasharray="3 2.4" opacity="0.8"/>
    <path d="M16 -9.5 V-21 H26 L28.5 -9.5 Z" fill="${fill}"/>
    <rect x="17.5" y="-19.5" width="8" height="1.6" fill="#9fd8ff" opacity="0.85"/>
    <rect x="17.5" y="-16.5" width="8" height="1.2" fill="#9fd8ff" opacity="0.5"/>
    <path d="M21.5 -21 V-30 M18 -26.5 H25 M19 -29 H24" stroke="${fill}" stroke-width="1.1"/>
    <path d="M-36 -10 l7 -2.2 l1 2.2 Z M-22 -10 l7 -2.2 l1 2.2 Z M-8 -10 l7 -2.2 l1 2.2 Z" fill="#aeb9c4"/>`,
  destroyer: (fill, accent) => `
    <path d="M-42 0 L36 0 Q44 -2 49 -7.5 L-43 -7.5 Z" fill="${fill}"/>
    <path d="M-41 -1.6 H38" stroke="#8a2622" stroke-width="1.5"/>
    <path d="M-10 -7.5 V-14.5 H11 L14 -7.5 Z" fill="${accent}"/>
    <path d="M-5 -14.5 V-20 H8 V-14.5 Z" fill="${fill}"/>
    <rect x="-3.5" y="-18.6" width="10" height="1.4" fill="#9fd8ff" opacity="0.85"/>
    <path d="M1.5 -20 V-32 M-3 -27.5 H6 M-1.5 -30.5 H4.5" stroke="${fill}" stroke-width="1"/>
    <path d="M-23 -7.5 V-14 H-16 V-7.5 Z" fill="${accent}"/>
    <rect x="22" y="-10.8" width="7" height="3.3" rx="1" fill="${accent}"/>
    <path d="M28.5 -9.6 L38 -11" stroke="${fill}" stroke-width="1.3" stroke-linecap="round"/>
    <rect x="-35" y="-10.8" width="6.5" height="3.3" rx="1" fill="${accent}"/>
    <path d="M-35 -9.6 L-42 -10.8" stroke="${fill}" stroke-width="1.3" stroke-linecap="round"/>`,
  submarine: (fill) => `
    <path d="M-42 0 Q-47 -3 -38 -5.5 L34 -5.5 Q46 -4.5 47 0 Z" fill="${fill}"/>
    <path d="M-6 -5.5 V-14 H6 L9 -5.5 Z" fill="${fill}"/>
    <path d="M1 -14 V-21 H4" stroke="${fill}" stroke-width="1" fill="none"/>`,
  galleon: (fill) => `
    <path d="M-36 -9 Q-33 4 -20 4 L24 4 Q34 2 38 -7 L-38 -10 Z" fill="${fill}"/>
    <path d="M-38 -10 L-38 -18 L-24 -18 L-22 -10 Z" fill="${fill}"/>
    <path d="M-34 -2 H30" stroke="#c49a52" stroke-width="0.8" opacity="0.8"/>
    <path d="M-12 -10 V-56 M10 -8 V-48 M-28 -18 V-40 M38 -7 L54 -15" stroke="#2b1a0f" stroke-width="1.6"/>
    <path d="M-27 -50 Q-12 -45 3 -50 L3 -32 Q-12 -27 -27 -32 Z" fill="#141518"/>
    <path d="M-25 -30 Q-12 -25 1 -30 L1 -16 Q-12 -12 -25 -16 Z" fill="#141518"/>
    <path d="M-2 -43 Q10 -39 22 -43 L22 -27 Q10 -23 -2 -27 Z" fill="#141518"/>
    <path d="M-38 -37 Q-28 -34 -18 -37 L-18 -24 Q-28 -21 -38 -24 Z" fill="#141518"/>
    <path d="M-12 -56 h13 l-3.5 4 l3.5 4 h-13 Z" fill="#0b0b0b"/>
    <circle cx="-6" cy="-52.5" r="1.8" fill="#f2efe6"/>
    <path d="M-8.5 -49.8 l5 0" stroke="#f2efe6" stroke-width="0.9"/>`,
  boat: (fill, accent) => `
    <path d="M-17 0 L12 0 L19 -5.5 L-17 -5.5 Z" fill="${fill}"/>
    <path d="M-9 -5.5 V-11 H5 V-5.5 Z" fill="${accent}"/>
    <rect x="-7" y="-10" width="10" height="1.4" fill="#9fd8ff" opacity="0.8"/>`,
};

function shipArt(kind, x, y, scale, fill = '#1b1e24', { flip = false, accent = '#3c434e', wake = true, glow = null } = {}) {
  const shape = SHIP_SHAPES[kind](fill, accent);
  const wakeLines = wake
    ? `<path d="M-46 1.2 Q-62 3.5 -86 2.5 M-40 2.4 Q-58 6 -80 6.5" stroke="#e6f6ff" stroke-opacity="0.55" stroke-width="1.2" fill="none" stroke-linecap="round"/>`
    : '';
  const reflection = `<g transform="scale(1 -0.45)" opacity="0.18">${shape}</g>`;
  const halo = glow ? `<ellipse cx="0" cy="-8" rx="62" ry="22" fill="${glow}" opacity="0.28"/>` : '';
  return `<g transform="translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})">${halo}${wakeLines}${reflection}${shape}</g>`;
}

function islandArt(x, y, width = 60, { palms = 1, color = '#cfae63', green = '#3f7d4a' } = {}) {
  const half = width / 2;
  const palm = (px, py, lean) => `
    <path d="M${px} ${py} q${lean} -9 ${lean * 2.2} -17" stroke="#5b3d1f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <g transform="translate(${px + lean * 2.2} ${py - 17})" fill="#2f6e3c">
      <path d="M0 0 q-8 -1 -12 5 q6 -5 12 -5"/><path d="M0 0 q8 -1 12 5 q-6 -5 -12 -5"/>
      <path d="M0 0 q-5 -6 -11 -6 q7 1 11 6"/><path d="M0 0 q5 -6 11 -6 q-7 1 -11 6"/>
    </g>`;
  return `<g>
    <path d="M${x - half} ${y} Q${x - half * 0.55} ${y - 13} ${x} ${y - 15} Q${x + half * 0.55} ${y - 13} ${x + half} ${y} Z" fill="${color}"/>
    <path d="M${x - half * 0.62} ${y - 5} Q${x - half * 0.25} ${y - 16} ${x + half * 0.1} ${y - 15.5} Q${x + half * 0.45} ${y - 12} ${x + half * 0.6} ${y - 5} Z" fill="${green}"/>
    <path d="M${x - half - 4} ${y + 1} Q${x} ${y + 4} ${x + half + 4} ${y + 1}" stroke="#e8fbff" stroke-opacity="0.6" stroke-width="1" fill="none"/>
    ${palms > 0 ? palm(x - half * 0.3, y - 12, -2) : ''}${palms > 1 ? palm(x + half * 0.25, y - 12, 2) : ''}
  </g>`;
}

function flagArt(x, y, color, height = 22, emblem = '') {
  return `<g><path d="M${x} ${y} V${y - height}" stroke="#eef2f5" stroke-width="1.3"/>
    <path d="M${x} ${y - height} q7 -2 14 1 q-2 4 0 8 q-7 -3 -14 -1 Z" fill="${color}"/>
    ${emblem}</g>`;
}

function reticleArt(x, y, r = 16) {
  return `<g stroke="#ff4d3d" stroke-width="1.4" fill="none" opacity="0.95">
    <circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" stroke-dasharray="2 2"/>
    <path d="M${x - r - 6} ${y} H${x - r * 0.55} M${x + r * 0.55} ${y} H${x + r + 6} M${x} ${y - r - 6} V${y - r * 0.55} M${x} ${y + r * 0.55} V${y + r + 6}"/>
  </g><circle cx="${x}" cy="${y}" r="${r + 8}" fill="#ff4d3d" opacity="0.08"/>`;
}

function splashArt(x, y, size = 1) {
  return `<g transform="translate(${x} ${y}) scale(${size})" fill="#f4fbff">
    <path d="M-6 0 Q-5 -9 -3 -12 Q-2 -6 0 -16 Q2 -6 3 -12 Q5 -9 6 0 Z" opacity="0.9"/>
    <ellipse cx="0" cy="0.5" rx="9" ry="1.6" opacity="0.6"/></g>`;
}

function flashArt(x, y) {
  return `<g transform="translate(${x} ${y})"><circle r="6" fill="#ffd36a" opacity="0.35"/>
    <path d="M0 -5 L1.6 -1.6 L5 0 L1.6 1.6 L0 5 L-1.6 1.6 L-5 0 L-1.6 -1.6 Z" fill="#ffe9a8"/></g>`;
}

const MODE_SCENES = {
  carrier_elimination: () => artFrame(`
      ${shipArt('destroyer', 46, 92, 0.55, '#1b1e24', { accent: '#3c434e' })}
      ${flashArt(68, 85)}
      <path d="M68 85 Q105 40 136 70" stroke="#ffd36a" stroke-width="1" stroke-dasharray="2.5 2.5" fill="none" opacity="0.9"/>
      ${shipArt('carrier', 142, 78, 0.62, '#59636f', { accent: '#7d8895', flip: true })}
      ${reticleArt(142, 72, 15)}
      ${splashArt(122, 80, 0.7)}`,
  { sky: ['#13233a', '#c9714a'], glow: '#ffb36b', glowX: 40, glowY: 60 }),

  capture_flag: () => artFrame(`
      ${islandArt(132, 76, 74, { palms: 1 })}
      <rect x="140" y="52" width="16" height="10" fill="#8a6a3a"/><path d="M138 52 h20 l-10 -7 Z" fill="#6e4b25"/>
      ${flagArt(126, 62, '#d23b30', 24)}
      ${shipArt('boat', 58, 96, 0.9, '#1b1e24', { accent: '#3c434e' })}
      ${flagArt(57, 86, '#d23b30', 14)}
      <path d="M44 98 Q24 104 8 100" stroke="#f2c65b" stroke-width="1.1" stroke-dasharray="3 3" fill="none"/>
      <path d="M10 96 l-6 4 l6 4" stroke="#f2c65b" stroke-width="1.2" fill="none"/>`,
  { sky: ['#0d2a4a', '#5fa3cf'], glow: '#fff3c4', glowX: 170, glowY: 30 }),

  king_of_hill: () => artFrame(`
      ${islandArt(100, 82, 96, { palms: 2 })}
      <g fill="#6c6f75"><rect x="84" y="52" width="32" height="16"/><rect x="80" y="46" width="8" height="22"/><rect x="112" y="46" width="8" height="22"/>
        <path d="M80 46 h2 v-3 h2 v3 h2 v-3 h2 v3 M112 46 h2 v-3 h2 v3 h2 v-3 h2 v3" stroke="#6c6f75" stroke-width="2"/></g>
      <rect x="96" y="60" width="8" height="8" rx="4" fill="#2a2d33"/>
      <path d="M88 36 l6 -9 l6 6 l6 -6 l6 9 Z" fill="#f2c65b" stroke="#8a6a12" stroke-width="0.8"/>
      <circle cx="100" cy="32" r="16" fill="#f2c65b" opacity="0.14"/>
      ${shipArt('destroyer', 30, 98, 0.45, '#1b1e24')}
      ${shipArt('destroyer', 172, 100, 0.45, '#8f9aa6', { flip: true, accent: '#b5bfc9' })}`,
  { sky: ['#1b2a48', '#e0a25f'], glow: '#ffd48a', glowX: 100, glowY: 40 }),

  smear_engineer: () => artFrame(`
      ${shipArt('destroyer', 104, 90, 0.6, '#1b1e24')}
      <path d="M105 72 V48" stroke="#eef2f5" stroke-width="1.4"/>
      <path d="M105 48 q10 -3 20 1 q-3 6 0 12 q-10 -4 -20 -1 Z" fill="#f2c65b"/>
      <path d="M112 53 l6 6 m-6 0 l2 -2 m2 -2 l2 -2" stroke="#3a2a06" stroke-width="1.4" stroke-linecap="round"/>
      ${shipArt('boat', 40, 98, 0.7, '#8f9aa6', { accent: '#b5bfc9' })}
      ${shipArt('boat', 172, 102, 0.7, '#2f8a5a', { accent: '#4fae7c', flip: true })}
      <path d="M58 92 h14 M60 96 h10 M150 98 h-12 M148 102 h-9" stroke="#e6f6ff" stroke-opacity="0.6" stroke-width="1" stroke-linecap="round"/>`,
  { sky: ['#0f2b47', '#6ab0d8'], glow: '#fff3c4', glowX: 40, glowY: 30 }),

  pirate_killer: () => artFrame(`
      ${shipArt('galleon', 104, 96, 0.85, '#3b2414')}
      ${splashArt(52, 98, 0.8)}${splashArt(160, 100, 0.65)}
      ${shipArt('destroyer', 24, 104, 0.38, '#1b1e24', { wake: false })}
      ${flashArt(38, 99)}
      <text x="170" y="30" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#f2c65b">+1</text>`,
  { sky: ['#1a1230', '#b4523a'], glow: '#ff9c5c', glowX: 150, glowY: 62 }),

  zombie: () => artFrame(`
      <circle cx="160" cy="26" r="10" fill="#d8ffcf" opacity="0.85"/>
      ${shipArt('destroyer', 64, 92, 0.55, '#1f3d26', { accent: '#2f5c39', glow: '#6dff7a' })}
      ${shipArt('destroyer', 150, 100, 0.5, '#1f3d26', { accent: '#2f5c39', glow: '#6dff7a', flip: true })}
      <path d="M0 84 Q40 76 80 84 T160 82 T200 86 V120 H0 Z" fill="#7dff8a" opacity="0.12"/>
      <path d="M0 96 Q50 90 100 97 T200 95" stroke="#9dff9d" stroke-opacity="0.35" stroke-width="3" fill="none"/>
      <g fill="#c8ffc4" opacity="0.8"><circle cx="61" cy="62" r="2.4"/><circle cx="66" cy="62" r="2.4"/><path d="M59.5 66 h8" stroke="#c8ffc4" stroke-width="1"/></g>`,
  { sky: ['#06140c', '#22492d'], sea: ['#173b2a', '#07150e'], glow: '#9dff9d', glowX: 160, glowY: 26 }),

  gauntlet: () => artFrame(`
      ${[0, 1, 2].map((row) => [0, 1, 2, 3].map((index) => shipArt('destroyer', 112 + index * 24 + row * 6, 70 + row * 6, 0.18 + row * 0.04, '#7d1f1f', { flip: true, wake: false, accent: '#a33a3a' })).join('')).join('')}
      ${shipArt('destroyer', 46, 100, 0.62, '#1b1e24')}
      <g font-family="system-ui, sans-serif" font-weight="800" font-size="8" fill="#ffb3a8"><text x="168" y="62">WAVE 10</text></g>`,
  { sky: ['#1b0f1a', '#7a2c2c'], glow: '#ff6a4d', glowX: 150, glowY: 66 }),

  harbor_town: () => artFrame(`
      <path d="M110 70 L118 54 H200 V70 Z" fill="#7d6a4b"/>
      <path d="M110 70 H200 V76 H106 Z" fill="#5d4c34"/>
      ${[0, 1, 2, 3].map((index) => `<g transform="translate(${124 + index * 15} ${index % 2 ? 42 : 44})"><rect width="11" height="12" fill="${['#e8d9b5', '#d9c49a', '#efe2c4', '#d4bd8c'][index]}"/><path d="M-1.5 0 L5.5 -7 L12.5 0 Z" fill="#b5523b"/><rect x="4" y="6" width="3" height="6" fill="#5a3a22"/><rect x="1.5" y="2.5" width="2.5" height="2.5" fill="#ffd77a"/></g>`).join('')}
      <rect x="186" y="26" width="6" height="28" fill="#f2efe6"/><rect x="186" y="34" width="6" height="4" fill="#c0302e"/><rect x="185" y="22" width="8" height="5" fill="#ffd77a"/>
      <path d="M189 24 L120 6 L120 18 Z" fill="#fff3b0" opacity="0.18"/>
      <path d="M104 74 h22 M108 74 v8 M118 74 v8" stroke="#4a3a26" stroke-width="2"/>
      <path d="M150 54 V38 L162 38" stroke="#3a3f47" stroke-width="1.6" fill="none"/>
      ${shipArt('destroyer', 48, 96, 0.55, '#1b1e24')}`,
  { sky: ['#0e2340', '#e7955a'], glow: '#ffcf8a', glowX: 60, glowY: 58 }),
};

function getModeArt(mode) {
  return (MODE_SCENES[mode] || MODE_SCENES.carrier_elimination)();
}

/* ---------- Live map previews: a real generated board, drawn small ---------- */
const mapPreviewCache = new Map();

function getPreviewSettings(layout) {
  const base = normalizeGameSetupSettings(gameSetupSettings);
  const objective = ['harbor_town'].includes(base.objectiveMode) ? 'carrier_elimination' : base.objectiveMode;
  return normalizeGameSetupSettings({ ...base, boardLayoutMode: layout, objectiveMode: objective });
}

function buildPreviewState(layout) {
  const settings = getPreviewSettings(layout);
  const key = `${layout}|${settings.islandDensity}|${getNormalizedLocalPlayerCount(settings)}|${(settings.customIslandCells || []).length}`;
  if (mapPreviewCache.has(key)) return mapPreviewCache.get(key);
  let state = null;
  try {
    if (layout !== 'custom' || isCustomBoardReady(settings)) state = createInitialLocalGameState(settings);
  } catch (error) {
    state = null;
  }
  mapPreviewCache.set(key, state);
  return state;
}

const PREVIEW_TEAM = { 1: '#1d2026', 2: '#c9d2dc', 3: '#2f9a63', 4: '#d0423c' };

function renderFlatBoard(layout, side) {
  const flat = document.createElement('canvas');
  flat.width = side;
  flat.height = side;
  const ctx = flat.getContext('2d');
  const width = side;
  const height = side;

  const state = buildPreviewState(layout);
  const size = state?.grid?.length || 12;
  const board = side;
  const ox = 0;
  const oy = 0;
  const cell = board / size;
  const isWorld = layout === 'world_map';
  const isArctic = layout === 'arctic';

  // Board with a soft shadow, rounded corners, and depth in the water.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ox, oy, board, board, 10);
  const water = ctx.createRadialGradient(ox + board * 0.45, oy + board * 0.35, board * 0.1, ox + board / 2, oy + board / 2, board * 0.75);
  if (isWorld) {
    water.addColorStop(0, '#b6dced');
    water.addColorStop(1, '#7fb6d1');
  } else if (isArctic) {
    water.addColorStop(0, '#3f78a3');
    water.addColorStop(1, '#173e60');
  } else {
    water.addColorStop(0, '#2b7cb2');
    water.addColorStop(1, '#0f3d63');
  }
  ctx.fillStyle = water;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ox, oy, board, board, 10);
  ctx.clip();

  // Faint grid, like the real board.
  ctx.strokeStyle = isWorld ? 'rgba(20,50,80,0.08)' : 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let index = 1; index < size; index += 1) {
    ctx.beginPath();
    ctx.moveTo(ox + index * cell, oy);
    ctx.lineTo(ox + index * cell, oy + board);
    ctx.moveTo(ox, oy + index * cell);
    ctx.lineTo(ox + board, oy + index * cell);
    ctx.stroke();
  }

  if (isWorld && WorldMap.COAST_PATH) {
    const scale = board / WorldMap.GRID_SIZE;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const coast = new Path2D(WorldMap.COAST_PATH);
    ctx.fillStyle = '#d4b56a';
    ctx.fill(coast);
    // Each territory in its continent's colour, as on the real board.
    (state?.islands || []).forEach((island) => {
      const art = island.territoryId && WorldMap.getTerritoryArt?.(island.territoryId);
      if (!art?.path) return;
      ctx.fillStyle = WorldMap.CONTINENTS?.[island.continent]?.color || '#c9a85c';
      ctx.fill(new Path2D(art.path));
    });
    ctx.strokeStyle = '#2f2518';
    ctx.lineWidth = 0.12;
    ctx.stroke(coast);
    ctx.restore();
  } else if (state) {
    const landCells = [];
    (state.islands || []).forEach((island) => {
      getIslandCells(island).forEach((entry) => landCells.push({ ...entry, island }));
    });
    // Shallows first, then the land on top.
    landCells.forEach(({ row, col, island }) => {
      ctx.fillStyle = island.isFrozen ? 'rgba(220,240,255,0.35)' : 'rgba(150,220,235,0.35)';
      ctx.beginPath();
      ctx.roundRect(ox + col * cell - cell * 0.18, oy + row * cell - cell * 0.18, cell * 1.36, cell * 1.36, cell * 0.5);
      ctx.fill();
    });
    landCells.forEach(({ row, col, island }) => {
      const x = ox + col * cell;
      const y = oy + row * cell;
      let fill = '#d9bd76';
      if (island.isFrozen) fill = '#eef7fc';
      else if (island.isRocky) fill = '#8c8f93';
      else if (island.isHarborTown) fill = '#c99a5b';
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x + cell * 0.06, y + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.28);
      ctx.fill();
      if (!island.isFrozen && !island.isRocky) {
        ctx.fillStyle = '#4f8f4f';
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.24 + (island.value || 1) * cell * 0.03, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    if (isArctic) {
      (state.units || []).filter((unit) => unit.type === 'iceberg').forEach((unit) => {
        const x = ox + (unit.col + 0.5) * cell;
        const y = oy + (unit.row + 0.5) * cell;
        ctx.fillStyle = '#f6fcff';
        ctx.beginPath();
        ctx.moveTo(x - cell * 0.32, y + cell * 0.22);
        ctx.lineTo(x - cell * 0.05, y - cell * 0.3);
        ctx.lineTo(x + cell * 0.3, y + cell * 0.22);
        ctx.closePath();
        ctx.fill();
      });
    }
  } else if (layout === 'custom') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(ox + board * 0.2, oy + board * 0.2, board * 0.6, board * 0.6);
    ctx.setLineDash([]);
  }

  // Shipyards and the starting fleets.
  if (state) {
    (state.shipyards || []).forEach((yard) => {
      const owner = yard.owner || yard.player;
      const x = ox + (yard.col + 0.5) * cell;
      const y = oy + (yard.row + 0.5) * cell;
      ctx.fillStyle = PREVIEW_TEAM[owner] || '#f2c65b';
      ctx.strokeStyle = owner === 2 ? '#1d2026' : '#f6e7bd';
      ctx.lineWidth = Math.max(1.2, cell * 0.12);
      ctx.beginPath();
      ctx.roundRect(x - cell * 0.42, y - cell * 0.42, cell * 0.84, cell * 0.84, cell * 0.2);
      ctx.fill();
      ctx.stroke();
    });
    const seen = new Set();
    (state.units || []).forEach((unit) => {
      if (unit.transportedByUnitId || unit.dockedOnCarrierId || ['iceberg', 'mine', 'flag_bridge', 'pirate'].includes(unit.type)) return;
      const key = `${unit.row},${unit.col}`;
      if (seen.has(key)) return;
      seen.add(key);
      const x = ox + (unit.col + 0.5) * cell;
      const y = oy + (unit.row + 0.5) * cell;
      ctx.fillStyle = PREVIEW_TEAM[unit.owner] || '#f2c65b';
      ctx.beginPath();
      ctx.ellipse(x, y, cell * 0.34, cell * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }
  ctx.restore();

  return flat;
}

/* The board shown at an angle, like a table-top game, with a little depth. */
function drawMapPreview(canvas, layout) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  const backdrop = ctx.createRadialGradient(width * 0.5, height * 0.35, 10, width * 0.5, height * 0.5, width * 0.7);
  backdrop.addColorStop(0, layout === 'world_map' ? '#2c4f6c' : layout === 'arctic' ? '#3a5a78' : '#1f4466');
  backdrop.addColorStop(1, '#07121f');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);
  const side = 320;
  const flat = renderFlatBoard(layout, side);
  const scale = (width * 0.9) / (side * Math.SQRT2);
  const squash = 0.56;
  const place = (dy) => {
    ctx.translate(width / 2, height / 2 + dy);
    ctx.scale(1, squash);
    ctx.rotate(Math.PI / 4);
    ctx.scale(scale, scale);
    ctx.translate(-side / 2, -side / 2);
  };
  // Shadow and the board's edge, then the board on top.
  ctx.save();
  place(14);
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#05101b';
  ctx.beginPath();
  ctx.roundRect(0, 0, side, side, 14);
  ctx.fill();
  ctx.restore();
  ctx.save();
  place(7);
  ctx.fillStyle = layout === 'world_map' ? '#4f7d97' : '#0b2c49';
  ctx.beginPath();
  ctx.roundRect(0, 0, side, side, 14);
  ctx.fill();
  ctx.restore();
  ctx.save();
  place(0);
  ctx.beginPath();
  ctx.roundRect(0, 0, side, side, 14);
  ctx.clip();
  ctx.drawImage(flat, 0, 0);
  ctx.restore();
  // A soft sheen across the top of the board.
  const sheen = ctx.createLinearGradient(0, 0, 0, height);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  if (layout === 'custom') {
    ctx.save();
    ctx.translate(width * 0.7, height * 0.52);
    ctx.rotate(-Math.PI / 4);
    const unit = height * 0.6;
    ctx.fillStyle = '#f2c65b';
    ctx.fillRect(-unit * 0.06, -unit * 0.3, unit * 0.12, unit * 0.44);
    ctx.fillStyle = '#e9a0a0';
    ctx.fillRect(-unit * 0.06, -unit * 0.38, unit * 0.12, unit * 0.08);
    ctx.beginPath();
    ctx.moveTo(-unit * 0.06, unit * 0.14);
    ctx.lineTo(unit * 0.06, unit * 0.14);
    ctx.lineTo(0, unit * 0.24);
    ctx.closePath();
    ctx.fillStyle = '#f6e7c4';
    ctx.fill();
    ctx.restore();
  }
}

function createMapPreview(layout) {
  const canvas = document.createElement('canvas');
  canvas.className = 'pm-mode-art pm-map-art';
  canvas.width = 400;
  canvas.height = 240;
  canvas.dataset.previewLayout = layout;
  canvas.setAttribute('aria-hidden', 'true');
  drawMapPreview(canvas, layout);
  return canvas;
}

function refreshMapPreviews() {
  document.querySelectorAll('canvas[data-preview-layout]').forEach((canvas) => drawMapPreview(canvas, canvas.dataset.previewLayout));
}
