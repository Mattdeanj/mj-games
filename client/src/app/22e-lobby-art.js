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
/* Every scene is built from the same parts: a sky with real clouds, a sun or moon
 * whose light runs down the water, scattered wave marks, and ships that sit in the
 * sea with bow foam, a wake and a shadow. Islands expose their surface height so
 * anything placed on them stands on the ground. */

function makeArtRandom(seed) {
  let value = (seed * 2654435761) >>> 0 || 1;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const artNum = (value) => Math.round(value * 100) / 100;

function artStops(colors, opacities = null) {
  return colors.map((color, index) => {
    const offset = colors.length === 1 ? 0 : index / (colors.length - 1);
    const opacity = opacities ? ` stop-opacity="${opacities[index]}"` : '';
    return `<stop offset="${artNum(offset)}" stop-color="${color}"${opacity}/>`;
  }).join('');
}

/* A puffy cloud with a flat base. */
function cloudArt(x, y, width, color = '#ffffff', opacity = 0.8) {
  const w = width;
  return `<path d="M${artNum(x - w / 2)} ${y}
    a${artNum(w * 0.15)} ${artNum(w * 0.15)} 0 0 1 ${artNum(w * 0.2)} ${artNum(-w * 0.12)}
    a${artNum(w * 0.2)} ${artNum(w * 0.2)} 0 0 1 ${artNum(w * 0.34)} ${artNum(-w * 0.08)}
    a${artNum(w * 0.15)} ${artNum(w * 0.15)} 0 0 1 ${artNum(w * 0.26)} ${artNum(w * 0.1)}
    a${artNum(w * 0.1)} ${artNum(w * 0.1)} 0 0 1 ${artNum(w * 0.2)} ${artNum(w * 0.1)} Z"
    fill="${color}" opacity="${opacity}"/>`;
}

/* A long thin band of cloud, lit from below at dawn or dusk. */
function streakArt(x, y, width, color, opacity = 0.35, height = 2.6) {
  return `<rect x="${artNum(x - width / 2)}" y="${artNum(y - height / 2)}" width="${width}" height="${height}" rx="${height / 2}" fill="${color}" opacity="${opacity}"/>`;
}

function sunPathArt(x, horizon, color, random, spread = 1, strength = 1) {
  let out = '';
  for (let index = 0; index < 18; index += 1) {
    const t = index / 17;
    const y = horizon + 1.4 + (120 - horizon) * Math.pow(t, 1.3);
    const width = (3 + t * 24) * spread * (0.5 + random() * 0.7);
    const offset = (random() - 0.5) * (3 + t * 16) * spread;
    const opacity = Math.max(0.08, (0.8 - t * 0.6) * strength);
    out += `<path d="M${artNum(x + offset - width / 2)} ${artNum(y)} h${artNum(width)}" stroke="${color}" stroke-opacity="${artNum(opacity)}" stroke-width="${artNum(0.7 + t * 1.1)}" stroke-linecap="round"/>`;
  }
  return out;
}

function waveMarksArt(horizon, random, color, count = 26) {
  let out = '';
  for (let index = 0; index < count; index += 1) {
    const t = Math.pow(random(), 0.75);
    const y = horizon + 3 + (116 - horizon) * t;
    const x = random() * 206 - 3;
    const width = 3 + t * 11;
    out += `<path d="M${artNum(x)} ${artNum(y)} q${artNum(width / 2)} ${artNum(-0.9 - t * 1.3)} ${artNum(width)} 0" stroke="${color}" stroke-opacity="${artNum(0.12 + t * 0.22)}" stroke-width="${artNum(0.55 + t * 0.7)}" fill="none" stroke-linecap="round"/>`;
  }
  return out;
}

function sceneArt({
  seed = 1,
  horizon = 70,
  sky,
  sea,
  sun = null,
  stars = 0,
  clouds = '',
  far = '',
  body = '',
  defs = '',
  haze = null,
  waves = '#d6efff',
  waveCount = 26,
}) {
  const id = `lart${lobbyArtSeq += 1}`;
  const random = makeArtRandom(seed);
  const fill = (text) => text.replaceAll('$id', id);
  const starField = Array.from({ length: stars }, () => {
    const x = random() * 200;
    const y = random() * (horizon - 16);
    return `<circle cx="${artNum(x)}" cy="${artNum(y)}" r="${artNum(0.3 + random() * 0.55)}" fill="#ffffff" opacity="${artNum(0.35 + random() * 0.5)}"/>`;
  }).join('');
  let sunLayer = '';
  let sunDefs = '';
  if (sun) {
    sunDefs = `<radialGradient id="${id}g" cx="${sun.x}" cy="${sun.y}" r="${sun.r * 7}" gradientUnits="userSpaceOnUse">
        ${artStops([sun.glow, sun.glow, sun.glow], [0.7, 0.22, 0])}</radialGradient>
      <clipPath id="${id}sky"><rect width="200" height="${horizon}"/></clipPath>`;
    const craters = sun.moon
      ? `<circle cx="${sun.x - sun.r * 0.3}" cy="${sun.y - sun.r * 0.2}" r="${artNum(sun.r * 0.22)}" fill="#000" opacity="0.08"/>
         <circle cx="${sun.x + sun.r * 0.35}" cy="${sun.y + sun.r * 0.25}" r="${artNum(sun.r * 0.16)}" fill="#000" opacity="0.08"/>
         <circle cx="${sun.x + sun.r * 0.1}" cy="${sun.y - sun.r * 0.5}" r="${artNum(sun.r * 0.1)}" fill="#000" opacity="0.07"/>`
      : '';
    sunLayer = `<rect width="200" height="120" fill="url(#${id}g)"/>
      <g clip-path="url(#${id}sky)"><circle cx="${sun.x}" cy="${sun.y}" r="${sun.r}" fill="${sun.color}"/>${craters}</g>`;
  }
  const hazeColor = haze || (Array.isArray(sky) ? sky[sky.length - 1] : sky);
  return `<svg class="pm-mode-art" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">${artStops(sky)}</linearGradient>
      <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1">${artStops(sea)}</linearGradient>
      <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1">${artStops([hazeColor, hazeColor, hazeColor], [0, 0.5, 0])}</linearGradient>
      <linearGradient id="${id}wake" x1="1" y1="0" x2="0" y2="0">${artStops(['#f4fbff', '#f4fbff'], [0.85, 0])}</linearGradient>
      <radialGradient id="${id}fire">${artStops(['#ffb45c', '#ff7a2f', '#ff7a2f'], [0.65, 0.22, 0])}</radialGradient>
      <radialGradient id="${id}v" cx="0.5" cy="0.45" r="0.78">${artStops(['#000', '#000'], [0, 0.42])}</radialGradient>
      ${sunDefs}
      ${fill(defs)}
    </defs>
    <rect width="200" height="${horizon}" fill="url(#${id}s)"/>
    ${starField}
    ${sunLayer}
    ${fill(clouds)}
    <rect y="${horizon}" width="200" height="${120 - horizon}" fill="url(#${id}w)"/>
    ${fill(far)}
    <rect y="${horizon - 5}" width="200" height="9" fill="url(#${id}h)"/>
    ${sun && sun.path ? sunPathArt(sun.x, horizon, sun.path, random, sun.spread || 1, sun.strength || 1) : ''}
    ${waveMarksArt(horizon, random, waves, waveCount)}
    ${fill(body)}
    <rect width="200" height="120" fill="url(#${id}v)"/>
  </svg>`;
}

/* Ships face right, waterline at y = 0. */
const SHIP_KINDS = {
  destroyer: {
    bow: 50,
    stern: -44,
    lights: [-36, -28, -20, -4, 4, 12, 20, 28],
    draw: (fill, accent) => `
      <path d="M-44 -7 L-41 0 L38 0 Q45 -2.6 50 -9 Z" fill="${fill}"/>
      <path d="M-41.6 -1.3 L38.6 -1.3" stroke="#7a2320" stroke-width="1.3"/>
      <path d="M-44 -7 L50 -9" stroke="${accent}" stroke-width="0.9"/>
      <path d="M-39 -7.2 V-11.5 H-29 V-7.3 Z" fill="${accent}"/>
      <path d="M-26 -7.4 L-25 -15 L-18.5 -15 L-17.5 -7.5 Z" fill="${fill}"/>
      <path d="M-25.4 -14 H-18.2" stroke="${accent}" stroke-width="1.2"/>
      <path d="M-14 -7.6 L-14 -15 L6 -15 L10 -7.9 Z" fill="${accent}"/>
      <path d="M-8 -15 L-8 -20.5 L5 -20.5 L7.5 -15 Z" fill="${fill}"/>
      <rect x="-6.5" y="-19.4" width="11.5" height="1.5" rx="0.4" fill="#a8dcff" opacity="0.9"/>
      <path d="M-1 -20.5 V-33 M-5.5 -28.5 H3.5 M-4 -31 H2" stroke="${fill}" stroke-width="1.1"/>
      <rect x="13" y="-9.6" width="6" height="1.4" fill="${accent}"/>
      <path d="M22 -8.3 Q22 -12 26 -12 H28.5 Q30.5 -12 31 -8.5 Z" fill="${accent}"/>
      <path d="M30 -10.2 L40.5 -11.8" stroke="${fill}" stroke-width="1.2" stroke-linecap="round"/>`,
  },
  carrier: {
    bow: 58,
    stern: -54,
    lights: [-44, -34, -24, -14, -4, 6, 16, 26, 36],
    draw: (fill, accent) => `
      <path d="M-54 -8 L-50 0 L46 0 Q53 -3 58 -10 Z" fill="${fill}"/>
      <path d="M-50.6 -1.3 L47 -1.3" stroke="#7a2320" stroke-width="1.4"/>
      <path d="M-60 -8 L60 -10.2 L58 -13.2 L-58 -11.2 Z" fill="${accent}"/>
      <path d="M-50 -11.7 L50 -12.6" stroke="#eef3f7" stroke-width="0.6" stroke-dasharray="3.2 2.6" opacity="0.7"/>
      ${[-46, -36, -26, 36, 45].map((x) => `<path d="M${x} -12.6 l7 -0.5 l1.4 -2.2 h-1.5 l-2 1.7 l-4.6 0.2 Z" fill="#a9b4bf"/>`).join('')}
      <path d="M12 -12.4 L12 -25 L24 -25 L26.5 -12.8 Z" fill="${fill}"/>
      <rect x="13.4" y="-23.4" width="9.6" height="1.7" rx="0.4" fill="#a8dcff" opacity="0.9"/>
      <rect x="13.4" y="-19.6" width="9.6" height="1.2" rx="0.4" fill="#a8dcff" opacity="0.5"/>
      <rect x="14" y="-28" width="6" height="3" fill="${accent}"/>
      <path d="M18 -28 V-38 M14.5 -34.5 H21.5 M15.5 -37 H20.5" stroke="${fill}" stroke-width="1.1"/>`,
  },
  boat: {
    bow: 20,
    stern: -18,
    lights: [-12, -4, 4, 12],
    draw: (fill, accent) => `
      <path d="M-18 -5 L-16 0 L12 0 Q17 -2 20 -6.2 Z" fill="${fill}"/>
      <path d="M-16.4 -1.1 L12.6 -1.1" stroke="#7a2320" stroke-width="1"/>
      <path d="M-18 -5 L20 -6.2" stroke="${accent}" stroke-width="0.8"/>
      <path d="M-9 -5.4 V-11 H4 L7.5 -5.7 Z" fill="${accent}"/>
      <rect x="-7.2" y="-9.9" width="10.6" height="1.6" rx="0.4" fill="#a8dcff" opacity="0.9"/>
      <path d="M-3 -11 V-16 M-5.4 -14.4 H-0.6" stroke="${fill}" stroke-width="0.9"/>`,
  },
  galleon: {
    bow: 46,
    stern: -38,
    lights: [],
    draw: (fill) => `
      <path d="M38 -9 L54 -17" stroke="#2b1a0f" stroke-width="1.4"/>
      <path d="M-12 -10 V-58 M10 -9 V-50 M-28 -16 V-40" stroke="#2b1a0f" stroke-width="1.7"/>
      <path d="M-27 -52 Q-12 -47 3 -52 L3 -34 Q-12 -29 -27 -34 Z" fill="#141518"/>
      <path d="M-25 -31 Q-12 -26 1 -31 L1 -18 Q-12 -14 -25 -18 Z" fill="#141518"/>
      <path d="M-1 -45 Q11 -41 23 -45 L23 -29 Q11 -25 -1 -29 Z" fill="#141518"/>
      <path d="M1 -26 Q11 -22 21 -26 L21 -14 Q11 -11 1 -14 Z" fill="#141518"/>
      <path d="M-38 -38 Q-28 -35 -18 -38 L-18 -25 Q-28 -22 -38 -25 Z" fill="#141518"/>
      <path d="M12 -15 L36 -10 L12 -9 Z" fill="#1d1e22"/>
      <path d="M-12 -58 h13 l-3.5 4.2 l3.5 4.2 h-13 Z" fill="#0b0b0b"/>
      <circle cx="-6" cy="-54.6" r="1.8" fill="#f2efe6"/>
      <path d="M-8.6 -51.8 h5.2" stroke="#f2efe6" stroke-width="0.9"/>
      <path d="M-38 -11 Q-36 0 -24 0 L28 0 Q38 -2 46 -10 L-30 -11 Z" fill="${fill}"/>
      <path d="M-40 -11 L-40 -20 L-24 -20 L-22 -11 Z" fill="${fill}"/>
      <path d="M-36 -4.5 H34" stroke="#c49a52" stroke-width="0.9" opacity="0.8"/>
      ${[-26, -16, -6, 4, 14, 24].map((x) => `<rect x="${x}" y="-8.4" width="3" height="2.2" fill="#120a05"/>`).join('')}`,
  },
};

function shipArt(kind, x, y, scale, {
  fill = '#1a2029',
  accent = '#37414d',
  flip = false,
  wake = 1,
  shadow = true,
  lights = null,
  filter = '',
  opacity = 1,
} = {}) {
  const spec = SHIP_KINDS[kind];
  const shape = spec.draw(fill, accent);
  const length = spec.bow - spec.stern;
  const wakeLength = length * 0.9 * wake;
  const wakeLayer = wake > 0
    ? `<path d="M${spec.stern + 2} -1.2 Q${spec.stern - wakeLength * 0.4} -0.6 ${spec.stern - wakeLength} 1 L${spec.stern - wakeLength} 2.4 Q${spec.stern - wakeLength * 0.4} 2.6 ${spec.stern + 2} 1.4 Z" fill="url(#$idwake)"/>
       <path d="M${spec.stern - 4} 3 Q${spec.stern - wakeLength * 0.45} 4.6 ${spec.stern - wakeLength * 0.8} 4.2" stroke="#f4fbff" stroke-opacity="0.35" stroke-width="0.9" fill="none" stroke-linecap="round"/>
       <path d="M${spec.bow - 11} -0.6 Q${spec.bow - 4} -2.2 ${spec.bow + 2} 0.4 Q${spec.bow - 5} 2 ${spec.bow - 12} 1.2 Z" fill="#f4fbff" opacity="0.85"/>`
    : '';
  const shadowLayer = shadow
    ? `<ellipse cx="${(spec.bow + spec.stern) / 2}" cy="1.4" rx="${length / 2}" ry="2" fill="#000" opacity="0.28"/>
       <g transform="translate(0 0.8) scale(1 -0.32)" opacity="0.14">${shape}</g>`
    : '';
  const portholes = lights
    ? spec.lights.map((lx) => `<circle cx="${lx}" cy="-4.2" r="1.1" fill="${lights}"/>`).join('')
    : '';
  const filterAttr = filter ? ` filter="url(#${filter})"` : '';
  return `<g transform="translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})" opacity="${opacity}">
    ${shadowLayer}${wakeLayer}<g${filterAttr}>${shape}${portholes}</g></g>`;
}

/* An island whose surface height is known, so things placed on it stand on the ground. */
let islandClipSeq = 0;
function makeIsland(cx, base, half, height) {
  const top = (x) => {
    const u = (x - cx) / half;
    if (Math.abs(u) >= 1) return base;
    return base - height * Math.pow(1 - u * u, 0.75);
  };
  const outline = (centerX, baseY, halfWidth, peak) => {
    let d = `M${artNum(centerX - halfWidth)} ${artNum(baseY)}`;
    for (let index = 1; index < 24; index += 1) {
      const px = centerX - halfWidth + (halfWidth * 2 * index) / 24;
      const u = (px - centerX) / halfWidth;
      d += ` L${artNum(px)} ${artNum(baseY - peak * Math.pow(1 - u * u, 0.75))}`;
    }
    return `${d} L${artNum(centerX + halfWidth)} ${artNum(baseY)} Z`;
  };
  const ground = (x, width) => Math.max(top(x - width / 2), top(x), top(x + width / 2)) + 0.6;
  const draw = ({ sand = '#d8b56c', green = '#3f7f48', shade = '#000', light = 'left' } = {}) => {
    islandClipSeq += 1;
    const clip = `$id-isl${islandClipSeq}`;
    const shadeX = light === 'left' ? cx : cx - half;
    return `<clipPath id="${clip}"><path d="${outline(cx, base, half, height)}"/></clipPath>
      <path d="M${cx - half - 5} ${base + 0.8} Q${cx} ${base + 3.6} ${cx + half + 5} ${base + 0.8}" stroke="#f4fbff" stroke-opacity="0.7" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <ellipse cx="${cx}" cy="${base + 1.2}" rx="${half + 2}" ry="2" fill="#000" opacity="0.18"/>
      <g clip-path="url(#${clip})">
        <rect x="${cx - half}" y="${base - height - 1}" width="${half * 2}" height="${height + 1}" fill="${sand}"/>
        <path d="${outline(cx, base - height * 0.2, half * 0.8, height * 0.8)}" fill="${green}"/>
        <rect x="${shadeX}" y="${base - height - 1}" width="${half}" height="${height + 1}" fill="${shade}" opacity="0.13"/>
        <path d="M${cx - half} ${base - 0.6} H${cx + half}" stroke="#a88648" stroke-width="1.4" opacity="0.6"/>
      </g>`;
  };
  return { top, ground, draw };
}

function palmArt(x, y, lean = -2, size = 1) {
  const tipX = x + lean * 2.2 * size;
  const tipY = y - 17 * size;
  const leaf = (dx, dy, bend) => `<path d="M0 0 q${dx * 0.5} ${dy * 0.5 - bend} ${dx} ${dy} q${-dx * 0.5} ${-dy * 0.3} ${-dx} ${-dy}" />`;
  return `<path d="M${x} ${y} q${lean * size} ${-9 * size} ${lean * 2.2 * size} ${-17 * size}" stroke="#5b3d1f" stroke-width="${1.7 * size}" fill="none" stroke-linecap="round"/>
    <g transform="translate(${tipX} ${tipY}) scale(${size})" fill="#2f6e3c">
      ${leaf(-12, 5, 3)}${leaf(12, 5, 3)}${leaf(-10, -4, 1)}${leaf(10, -4, 1)}${leaf(-3, 8, 1)}
      <circle cx="0" cy="0.6" r="1.4" fill="#4a2e14"/>
    </g>`;
}

function hutArt(x, ground, { width = 13, height = 8.5, wall = '#b98a52', roof = '#7a4b25' } = {}) {
  const left = x - width / 2;
  return `<rect x="${left}" y="${ground - height}" width="${width}" height="${height + 1.5}" fill="${wall}"/>
    <rect x="${x + width * 0.12}" y="${ground - height}" width="${width * 0.38}" height="${height + 1.5}" fill="#000" opacity="0.12"/>
    <path d="M${left - 2} ${ground - height + 0.4} L${x} ${ground - height - 7} L${left + width + 2} ${ground - height + 0.4} Z" fill="${roof}"/>
    <rect x="${x - 1.8}" y="${ground - 5.4}" width="3.6" height="6.4" fill="#3a2410"/>
    <rect x="${left + 1.6}" y="${ground - height + 2}" width="2.6" height="2.4" fill="#ffd98a"/>`;
}

function flagArt(x, ground, color, height = 22, { emblem = '', dir = 1, ghost = false } = {}) {
  const top = ground - height;
  const w = 15 * dir;
  const cloth = `M${x} ${top} q${artNum(w * 0.45)} -2.4 ${w} 0.8 q${artNum(-dir * 1.6)} 4.4 0 9 q${artNum(-w * 0.5)} -3.2 ${-w} -0.8 Z`;
  const flag = ghost
    ? `<path d="${cloth}" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-dasharray="1.8 1.6" opacity="0.75"/>`
    : `<path d="${cloth}" fill="${color}"/><path d="M${x} ${artNum(top + 4.6)} q${artNum(w * 0.5)} -1.4 ${artNum(w * 0.98)} 1" stroke="#000" stroke-opacity="0.12" stroke-width="1.6" fill="none"/>`;
  return `<path d="M${x} ${ground} V${top - 1}" stroke="#eef2f5" stroke-width="1.2"/>
    <circle cx="${x}" cy="${top - 1.4}" r="1" fill="#f2c65b"/>
    ${flag}${emblem}`;
}

function crownArt(x, y, size = 1) {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    <circle r="15" fill="#ffd66b" opacity="0.18"/>
    <circle r="9" fill="#ffd66b" opacity="0.22"/>
    <path d="M-10 4.5 V-3.5 L-4.6 1 L0 -7 L4.6 1 L10 -3.5 V4.5 Z" fill="#f4c64f" stroke="#8a6512" stroke-width="0.8" stroke-linejoin="round"/>
    <rect x="-10" y="3" width="20" height="3.4" rx="0.6" fill="#e0ac2f" stroke="#8a6512" stroke-width="0.8"/>
    <circle cx="-10" cy="-4.6" r="1.4" fill="#fff1c2"/><circle cx="0" cy="-8.2" r="1.5" fill="#fff1c2"/><circle cx="10" cy="-4.6" r="1.4" fill="#fff1c2"/>
    <circle cx="0" cy="4.7" r="1.1" fill="#d0342c"/><circle cx="-5.5" cy="4.7" r="0.8" fill="#2f6fb5"/><circle cx="5.5" cy="4.7" r="0.8" fill="#2f6fb5"/>
  </g>`;
}

function blastArt(x, y, size = 1, smoke = '#3b3a40') {
  const puffs = Array.from({ length: 7 }, (_, index) => {
    const px = x + (index * 2.4 + Math.sin(index * 1.3) * 1.6) * size;
    const py = y - (3 + index * 5.2) * size;
    const r = (3 + index * 1.5) * size;
    return `<circle cx="${artNum(px)}" cy="${artNum(py)}" r="${artNum(r)}" fill="${smoke}" opacity="${artNum(0.6 - index * 0.07)}"/>
      <circle cx="${artNum(px - r * 0.35)}" cy="${artNum(py - r * 0.3)}" r="${artNum(r * 0.45)}" fill="#ffffff" opacity="${artNum(0.07)}"/>`;
  }).join('');
  return `<circle cx="${x}" cy="${y}" r="${18 * size}" fill="url(#$idfire)"/>
    ${puffs}
    <path d="M${x - 6 * size} ${y + 1} Q${x - 5 * size} ${y - 6 * size} ${x - 1.5 * size} ${y - 3 * size} Q${x} ${y - 9 * size} ${x + 2 * size} ${y - 3.5 * size} Q${x + 5.5 * size} ${y - 6.5 * size} ${x + 6 * size} ${y + 1} Z" fill="#ff7a2f"/>
    <path d="M${x - 3.6 * size} ${y + 1} Q${x - 2.5 * size} ${y - 3.6 * size} ${x} ${y - 5 * size} Q${x + 2.6 * size} ${y - 3.6 * size} ${x + 3.6 * size} ${y + 1} Z" fill="#ffc14d"/>
    <ellipse cx="${x}" cy="${y - 0.5}" rx="${2 * size}" ry="${1.6 * size}" fill="#fff3c4"/>`;
}

function splashArt(x, y, size = 1) {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    <ellipse cx="0" cy="0.6" rx="10" ry="1.8" fill="#f4fbff" opacity="0.55"/>
    <path d="M-5 0.4 Q-5.5 -8 -3.2 -11 Q-2 -6 -0.4 -17 Q1.6 -7 3 -11.5 Q5.4 -7 5 0.4 Z" fill="#f4fbff" opacity="0.92"/>
    <circle cx="-7" cy="-9" r="0.9" fill="#f4fbff" opacity="0.8"/><circle cx="6.8" cy="-13" r="0.8" fill="#f4fbff" opacity="0.8"/><circle cx="-2.6" cy="-19" r="0.7" fill="#f4fbff" opacity="0.7"/>
  </g>`;
}

function muzzleArt(x, y, dir = 1, size = 1) {
  return `<g transform="translate(${x} ${y}) scale(${dir * size} ${size})">
    <circle cx="7" cy="-1" r="4.5" fill="#d9d4cc" opacity="0.45"/><circle cx="11" cy="-3" r="3.2" fill="#d9d4cc" opacity="0.3"/>
    <path d="M0 0 L5 -2.6 L4 -0.3 L8 0 L4 0.6 L5 2.6 Z" fill="#ffd36a"/>
    <circle cx="1" cy="0" r="1.6" fill="#fff4c9"/>
  </g>`;
}

function fogArt(x, y, width, height, opacity = 0.5) {
  return `<ellipse cx="${x}" cy="${y}" rx="${width / 2}" ry="${height / 2}" fill="url(#$idfog)" opacity="${opacity}"/>`;
}

function houseArt(x, ground, width, height, wall, roof, lit = true) {
  const left = x - width / 2;
  const windows = lit
    ? `<rect x="${left + 2}" y="${ground - height + 2.5}" width="2.4" height="2.6" fill="#ffd77a"/>
       <rect x="${left + width - 4.4}" y="${ground - height + 2.5}" width="2.4" height="2.6" fill="#ffd77a" opacity="${height > 10 ? 1 : 0}"/>`
    : '';
  return `<rect x="${left}" y="${ground - height}" width="${width}" height="${height}" fill="${wall}"/>
    <rect x="${left + width * 0.62}" y="${ground - height}" width="${width * 0.38}" height="${height}" fill="#000" opacity="0.14"/>
    <path d="M${left - 1.2} ${ground - height + 0.3} L${x} ${ground - height - width * 0.5} L${left + width + 1.2} ${ground - height + 0.3} Z" fill="${roof}"/>
    ${windows}
    <rect x="${x - 1.3}" y="${ground - 4.6}" width="2.6" height="4.6" fill="#4a2f1c"/>`;
}

function jetArt(x, y, size = 1, dir = 1, color = '#1c2430') {
  return `<g transform="translate(${x} ${y}) scale(${dir * size} ${size})" fill="${color}">
    <path d="M-9 0 L4 -1 Q8.5 -0.9 10.5 0 Q8.5 0.9 4 1 L-9 0.6 Z"/>
    <path d="M-1 0.2 L-6 3.6 L-3 3.6 L3 0.4 Z"/><path d="M-7.5 -0.2 L-10 -4.4 L-7.6 -4.4 L-4.6 -0.6 Z"/>
  </g>`;
}

const MODE_SCENES = {
  /* Our destroyer's missile has just struck the enemy carrier. */
  carrier_elimination: () => sceneArt({
    seed: 11,
    horizon: 70,
    sky: ['#111a33', '#4b3658', '#e8865a'],
    sea: ['#2d4466', '#0b192c'],
    sun: { x: 44, y: 69, r: 10, color: '#ffdca6', glow: '#ff9a5a', path: '#ffc58a' },
    clouds: `${streakArt(146, 34, 60, '#f4a68a', 0.32)}${streakArt(160, 40, 38, '#f4a68a', 0.22, 2)}${streakArt(28, 46, 36, '#f4a68a', 0.3, 2.2)}${cloudArt(92, 28, 30, '#c98fa0', 0.22)}`,
    far: shipArt('destroyer', 186, 70.6, 0.11, { fill: '#3b3450', accent: '#3b3450', wake: 0, shadow: false }),
    defs: `<linearGradient id="$idtrail" x1="0" y1="0" x2="1" y2="0">${artStops(['#ffffff', '#ffffff'], [0.05, 0.75])}</linearGradient>`,
    body: `
      ${shipArt('carrier', 138, 83, 0.58, { fill: '#67717e', accent: '#8b96a3', flip: true, wake: 0.5 })}
      ${splashArt(104, 87, 0.55)}
      <path d="M55 93 C 70 50, 106 42, 127 73" stroke="url(#$idtrail)" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${blastArt(128, 75, 0.95)}
      ${shipArt('destroyer', 44, 101, 0.62)}
      <circle cx="55.5" cy="92.4" r="2.2" fill="#e9e4dc" opacity="0.32"/>`,
  }),

  /* Total victory: the enemy's last ships go down, our flag flies over the coast. */
  domination: () => {
    const sinking = (x, y, scale, angle, clip, fill, accent) => `
      <g clip-path="url(#${clip})"><g transform="translate(${x} ${y}) rotate(${angle}) scale(${-scale} ${scale})">${SHIP_KINDS.destroyer.draw(fill, accent)}</g></g>
      <ellipse cx="${x}" cy="${y + 0.6}" rx="${14 * scale / 0.5}" ry="${1.6 * scale / 0.5}" fill="#f4fbff" opacity="0.7"/>
      <ellipse cx="${x}" cy="${y + 0.4}" rx="${22 * scale / 0.5}" ry="${2.4 * scale / 0.5}" fill="none" stroke="#f4fbff" stroke-opacity="0.35" stroke-width="0.8"/>`;
    return sceneArt({
      seed: 99,
      horizon: 70,
      sky: ['#151a36', '#5a3a5c', '#ec8f55'],
      sea: ['#344a6a', '#0b182b'],
      sun: { x: 148, y: 68, r: 12, color: '#ffd7a0', glow: '#ff9150', path: '#ffbd85' },
      clouds: `${streakArt(120, 28, 70, '#f7b08a', 0.28)}${streakArt(140, 36, 40, '#f7b08a', 0.2, 2)}${cloudArt(48, 44, 40, '#8a5a78', 0.35)}`,
      defs: `<clipPath id="$idsink"><rect width="200" height="88.2"/></clipPath><clipPath id="$idsink2"><rect width="200" height="73.6"/></clipPath>`,
      far: `
        <path d="M160 70.6 Q166 66.4 173 65.6 Q179 61.6 186 62.4 Q193 60.2 200 61 V70.6 Z" fill="#2b2f45"/>
        <path d="M160 70.6 Q180 69.4 200 70" stroke="#ffbd85" stroke-opacity="0.35" stroke-width="0.6" fill="none"/>
        ${flagArt(178, 63.2, '#f2c65b', 12, { dir: -1 })}
        ${sinking(168, 73.6, 0.16, -32, '$idsink2', '#3b3450', '#4a4262')}
        ${blastArt(166, 70.6, 0.35, '#2a2533')}`,
      body: `
        <path d="M84 30 h-22 M75 35 h-18 M95 35 h-18" stroke="#ffffff" stroke-opacity="0.28" stroke-width="0.6" stroke-linecap="round"/>
        ${jetArt(92, 30, 0.72)}${jetArt(83, 35, 0.72)}${jetArt(103, 35, 0.72)}
        ${sinking(122, 88.2, 0.5, -24, '$idsink', '#77818e', '#9aa4b0')}
        ${blastArt(117, 82, 0.7)}
        ${shipArt('destroyer', 30, 108, 0.42, { wake: 1.1 })}
        ${shipArt('carrier', 66, 102, 0.55, { wake: 1 })}`,
    });
  },

  /* Our boat slips home with the enemy's flag; their pole stands empty. */
  capture_flag: () => {
    const island = makeIsland(148, 79, 44, 15);
    const home = makeIsland(18, 68.6, 15, 4.2);
    return sceneArt({
      seed: 22,
      horizon: 68,
      sky: ['#2766a1', '#8cc6e8'],
      sea: ['#2a7cb0', '#0d3a5e'],
      sun: { x: 158, y: 20, r: 7, color: '#fffbe8', glow: '#fff1b8', path: '#fff6d0', strength: 0.55, spread: 0.7 },
      clouds: `${cloudArt(60, 36, 42, '#ffffff', 0.9)}${cloudArt(88, 28, 22, '#ffffff', 0.65)}${cloudArt(124, 46, 30, '#ffffff', 0.6)}`,
      far: `${home.draw({ sand: '#7fa9c2', green: '#5f8fa6', shade: '#000' })}
        ${flagArt(22, home.ground(22, 2), '#2f6fb5', 9)}`,
      body: `
        ${island.draw()}
        ${palmArt(128, island.ground(128, 2), -2.2)}
        ${hutArt(165, island.ground(165, 13))}
        ${flagArt(148, island.ground(148, 2), '#d23b30', 20, { ghost: true })}
        <path d="M120 82 Q100 98 78 96 Q46 92 28 71" stroke="#ffe08a" stroke-width="1.1" stroke-dasharray="2.6 2.6" fill="none" opacity="0.85"/>
        ${shipArt('boat', 80, 97, 1.15, { flip: true, wake: 1.1 })}
        ${flagArt(94, 90.5, '#d23b30', 17)}`,
    });
  },

  /* A fort on the central hill, with the crown that scores each turn. */
  king_of_hill: () => {
    const island = makeIsland(100, 86, 64, 22);
    const g = island.ground(100, 36);
    const tower = (x, h) => `<rect x="${x}" y="${g - h}" width="9" height="${h}" fill="#4f4a57"/>
      <path d="M${x} ${g - h} v-2.6 h2 v1.4 h1.6 v-1.4 h1.8 v1.4 h1.6 v-1.4 h2 v2.6 Z" fill="#4f4a57"/>
      <rect x="${x + 3.4}" y="${g - h + 5}" width="2.2" height="3.4" rx="1" fill="#ffd68a"/>`;
    return sceneArt({
      seed: 33,
      horizon: 71,
      sky: ['#1a2550', '#a8657c', '#f4b86a'],
      sea: ['#3a5577', '#0d1f35'],
      sun: { x: 100, y: 54, r: 13, color: '#ffe3a6', glow: '#ffbe6b', path: '#ffd28f' },
      clouds: `${streakArt(34, 32, 52, '#f7c3a0', 0.32)}${streakArt(160, 26, 46, '#f7c3a0', 0.3)}${streakArt(170, 33, 30, '#f7c3a0', 0.2, 2)}`,
      body: `
        ${island.draw({ sand: '#cfa565', green: '#3d6e45' })}
        ${palmArt(66, island.ground(66, 2), -2.4, 0.95)}
        ${palmArt(136, island.ground(136, 2), 2.4, 0.95)}
        <rect x="86" y="${g - 11}" width="28" height="12" fill="#5b5563"/>
        <path d="M86 ${g - 11} v-2.2 ${Array.from({ length: 7 }, () => 'h2 v1.2 h2 v-1.2').join(' ')} v2.2 Z" fill="#5b5563"/>
        ${tower(81, 19)}${tower(110, 19)}
        <rect x="95" y="${g - 24}" width="10" height="24" fill="#57515f"/>
        <path d="M95 ${g - 24} v-2.4 h2 v1.3 h2 v-1.3 h2 v1.3 h2 v-1.3 h2 v2.4 Z" fill="#57515f"/>
        <path d="M97 ${g + 1} V${g - 5} Q100 ${g - 9} 103 ${g - 5} V${g + 1} Z" fill="#231f26"/>
        <rect x="98.8" y="${g - 19}" width="2.4" height="3.6" rx="1.1" fill="#ffd68a"/>
        ${crownArt(100, g - 38, 1)}
        ${shipArt('destroyer', 30, 103, 0.5)}
        ${shipArt('destroyer', 172, 105, 0.5, { fill: '#8e98a4', accent: '#b9c2cc', flip: true })}`,
    });
  },

  /* Everyone chases the ship carrying the engineer's flag. */
  smear_engineer: () => {
    const wrench = `<g transform="translate(76 70.4) rotate(-40) scale(0.85)" fill="#3a2a06">
      <rect x="-0.9" y="-1" width="1.8" height="7.5" rx="0.8"/>
      <path d="M-2.8 -1.2 A3.1 3.1 0 1 1 2.8 -1.2 L1.3 -1.2 L1.3 -3.8 L-1.3 -3.8 L-1.3 -1.2 Z"/></g>`;
    return sceneArt({
      seed: 44,
      horizon: 66,
      sky: ['#1b4b7a', '#7fbbe0'],
      sea: ['#2475a8', '#0b3557'],
      sun: { x: 96, y: 22, r: 7, color: '#fffbe8', glow: '#fff1b8', path: '#fff6d0', strength: 0.4, spread: 0.6 },
      clouds: `${cloudArt(150, 34, 46, '#ffffff', 0.85)}${cloudArt(132, 24, 22, '#ffffff', 0.55)}${cloudArt(40, 42, 30, '#ffffff', 0.5)}`,
      far: shipArt('boat', 52, 72, 0.42, { fill: '#a83a33', accent: '#c7554c', wake: 0.8 }),
      body: `
        ${shipArt('destroyer', 104, 93, 0.6, { wake: 1.3 })}
        ${flagArt(84, 88.6, '#f2c65b', 22, { dir: -1 })}
        ${wrench.replace('translate(76 70.4)', 'translate(76.4 71.2)')}
        ${splashArt(130, 95, 0.55)}
        ${shipArt('destroyer', 30, 106, 0.48, { fill: '#8e98a4', accent: '#b9c2cc' })}
        ${shipArt('boat', 176, 101, 0.85, { fill: '#2b8556', accent: '#46a774', flip: true })}`,
    });
  },

  /* Sinking pirates scores points: one galleon under fire, more on the horizon. */
  pirate_killer: () => sceneArt({
    seed: 55,
    horizon: 70,
    sky: ['#1a1030', '#6b2c45', '#e0703f'],
    sea: ['#3a3150', '#0e0f1f'],
    sun: { x: 160, y: 67, r: 11, color: '#ffcf8a', glow: '#ff7a45', path: '#ffb070' },
    clouds: `${cloudArt(46, 30, 64, '#2a1a35', 0.75)}${cloudArt(70, 22, 34, '#2a1a35', 0.6)}${streakArt(150, 46, 40, '#f49a70', 0.3, 2)}`,
    far: `${shipArt('galleon', 184, 70.6, 0.1, { fill: '#1d1220', wake: 0, shadow: false })}${shipArt('galleon', 196, 70.8, 0.09, { fill: '#1d1220', wake: 0, shadow: false })}`,
    body: `
      ${shipArt('galleon', 120, 96, 0.72, { fill: '#3b2414', flip: true, wake: 0.4 })}
      ${muzzleArt(98, 90, -1, 0.9)}
      ${splashArt(152, 94, 0.5)}
      <path d="M56 99 Q80 76 98 86" stroke="#ffcf70" stroke-width="0.9" stroke-dasharray="2 2" fill="none" opacity="0.8"/>
      ${splashArt(80, 99, 0.7)}
      ${shipArt('destroyer', 34, 107, 0.5)}
      ${muzzleArt(55, 101, 1, 0.8)}`,
  }),

  /* Ghost ships glow out of the fog; our searchlight finds one. */
  zombie: () => sceneArt({
    seed: 66,
    horizon: 68,
    sky: ['#030a08', '#0f2a20', '#1d4433'],
    sea: ['#163a2c', '#04100b'],
    sun: { x: 154, y: 24, r: 9, color: '#dcffd2', glow: '#7dff9a', path: '#9dffb0', moon: true, strength: 0.6 },
    stars: 22,
    waves: '#9dffb0',
    defs: `<radialGradient id="$idfog">${artStops(['#a6ffbe', '#a6ffbe'], [0.5, 0])}</radialGradient>
      <filter id="$idghost" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.4" result="b"/>
        <feFlood flood-color="#8dff9a" flood-opacity="0.9"/><feComposite in2="b" operator="in" result="g"/>
        <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <linearGradient id="$idbeam" x1="0" y1="0" x2="1" y2="0">${artStops(['#fff7c4', '#fff7c4'], [0.55, 0])}</linearGradient>`,
    far: `${fogArt(60, 70, 110, 8, 0.7)}${fogArt(170, 73, 90, 9, 0.6)}`,
    body: `
      ${shipArt('destroyer', 176, 76, 0.3, { fill: '#1d3f2a', accent: '#2c5a3c', flip: true, lights: '#b8ffb0', filter: '$idghost', opacity: 0.85, wake: 0.5 })}
      ${shipArt('destroyer', 136, 87, 0.56, { fill: '#1d3f2a', accent: '#2c5a3c', flip: true, lights: '#b8ffb0', filter: '$idghost', opacity: 0.92, wake: 0.6 })}
      ${fogArt(110, 90, 150, 7, 0.45)}
      <path d="M43 90.5 L142 66 L142 88 Z" fill="url(#$idbeam)"/>
      ${shipArt('destroyer', 44, 103, 0.58, { fill: '#121820', accent: '#28313b' })}
      <circle cx="43" cy="90.5" r="1.6" fill="#fff7c4"/>`,
  }),

  /* Wave after wave on the horizon, two allied ships holding the line. */
  gauntlet: () => sceneArt({
    seed: 77,
    horizon: 66,
    sky: ['#16070f', '#5a1a24', '#b03a2c'],
    sea: ['#5a2630', '#0c0610'],
    sun: { x: 140, y: 67, r: 18, color: '#ff9a6a', glow: '#ff4d2d', path: '#ff8a5a' },
    clouds: `${streakArt(50, 30, 70, '#ff8a6a', 0.22)}${streakArt(64, 37, 40, '#ff8a6a', 0.18, 2)}`,
    far: Array.from({ length: 9 }, (_, index) => shipArt('destroyer', 94 + index * 13, 67.2, 0.11, { fill: '#3a0f15', accent: '#3a0f15', flip: true, wake: 0, shadow: false })).join(''),
    body: `
      ${Array.from({ length: 5 }, (_, index) => shipArt('destroyer', 104 + index * 23, 74, 0.2, { fill: '#5e1a20', accent: '#7e2a30', flip: true, wake: 0.5 })).join('')}
      ${Array.from({ length: 3 }, (_, index) => shipArt('destroyer', 124 + index * 34, 85, 0.32, { fill: '#7a2228', accent: '#a03a3f', flip: true, wake: 0.6 })).join('')}
      ${splashArt(112, 97, 0.6)}${splashArt(76, 89, 0.42)}
      ${shipArt('destroyer', 42, 100, 0.55)}
      ${shipArt('destroyer', 82, 111, 0.5, { fill: '#1e3a5f', accent: '#30588a' })}
      ${muzzleArt(66, 94, 1, 0.8)}`,
  }),

  /* Defend the harbor town: allied ships in front of the quay, enemies on the horizon. */
  harbor_town: () => {
    const quay = 63;
    const houses = [
      [138, 12, 10, '#e8d9b5', '#b5523b'],
      [151, 11, 14, '#d9c49a', '#8f4a32'],
      [164, 13, 9, '#efe2c4', '#b5523b'],
      [177, 11, 12, '#d4bd8c', '#7d4a2c'],
      [190, 12, 8, '#e3cfa6', '#8f4a32'],
    ].map(([x, w, h, wall, roof]) => houseArt(x, quay, w, h, wall, roof)).join('');
    return sceneArt({
      seed: 88,
      horizon: 71,
      sky: ['#13254a', '#7c5a7a', '#f0a868'],
      sea: ['#2d4b6e', '#0b1b2e'],
      sun: { x: 36, y: 64, r: 9, color: '#ffe0a8', glow: '#ffad66', path: '#ffc890' },
      clouds: `${streakArt(70, 30, 56, '#f7c3a0', 0.3)}${streakArt(46, 38, 36, '#f7c3a0', 0.22, 2)}`,
      defs: `<linearGradient id="$idbeam" x1="1" y1="0" x2="0" y2="0">${artStops(['#fff3b0', '#fff3b0'], [0.4, 0])}</linearGradient>`,
      far: `${shipArt('destroyer', 12, 71.6, 0.13, { fill: '#3a2f3f', accent: '#3a2f3f', wake: 0.6, shadow: false })}
        ${shipArt('destroyer', 30, 72.2, 0.16, { fill: '#3a2f3f', accent: '#3a2f3f', wake: 0.6, shadow: false })}`,
      body: `
        <path d="M122 ${quay - 34} L30 14 L30 34 Z" fill="url(#$idbeam)"/>
        <path d="M116 ${quay} H200 V78 H112 Z" fill="#5b4a3c"/>
        <path d="M116 ${quay} H200 V${quay + 2.2} H115.4 Z" fill="#7c6750"/>
        <path d="M118 68 H200 M116 73 H200" stroke="#4a3b2f" stroke-width="0.6"/>
        ${[128, 140, 152, 164, 176, 188].map((x, index) => `<path d="M${x + (index % 2) * 6} ${quay + 2.2} v4.8 M${x + 3 + (index % 2) * 6} 68 v5" stroke="#4a3b2f" stroke-width="0.6"/>`).join('')}
        <ellipse cx="156" cy="78.6" rx="46" ry="1.6" fill="#000" opacity="0.25"/>
        ${houses}
        <path d="M118 ${quay} L119.4 ${quay - 30} H124.6 L126 ${quay} Z" fill="#f2efe6"/>
        <path d="M118.6 ${quay - 10} L125.4 ${quay - 10} L125 ${quay - 15} L119 ${quay - 15} Z M119.2 ${quay - 22} L124.8 ${quay - 22} L124.5 ${quay - 26} L119.5 ${quay - 26} Z" fill="#c0302e"/>
        <rect x="117.6" y="${quay - 31.4}" width="8.8" height="1.6" fill="#3a3f47"/>
        <rect x="119.4" y="${quay - 36}" width="5.2" height="4.6" fill="#ffe08a"/>
        <path d="M118.6 ${quay - 36} L122 ${quay - 40} L125.4 ${quay - 36} Z" fill="#3a3f47"/>
        <path d="M94 74 H114" stroke="#6b5440" stroke-width="2"/>
        <path d="M97 74 V80 M104 74 V80 M111 74 V80" stroke="#4a3b2f" stroke-width="1.2"/>
        ${shipArt('boat', 102, 80.5, 0.5, { fill: '#3a4250', accent: '#56606e', flip: true, wake: 0 })}
        ${shipArt('destroyer', 74, 98, 0.55, { flip: true, wake: 0.6 })}
        ${shipArt('destroyer', 146, 106, 0.5, { fill: '#1e3a5f', accent: '#30588a', flip: true, wake: 0.6 })}`,
    });
  },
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

function getPreviewKey(layout, settings = getPreviewSettings(layout)) {
  return `${layout}|${settings.islandDensity}|${getNormalizedLocalPlayerCount(settings)}|${(settings.customIslandCells || []).length}`;
}

function buildPreviewState(layout) {
  const settings = getPreviewSettings(layout);
  const key = getPreviewKey(layout, settings);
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
  const isWorld = layout === 'world_map' || layout === 'three_isles';
  const atlas = layout === 'three_isles' ? WorldMap.ATLASES.isles : WorldMap.ATLASES.world;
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

  if (!isWorld) {
    const random = makeArtRandom(layout.length * 97 + size);
    ctx.strokeStyle = 'rgba(220,242,255,0.16)';
    ctx.lineWidth = Math.max(1, board / 220);
    ctx.lineCap = 'round';
    for (let index = 0; index < 46; index += 1) {
      const x = ox + random() * board;
      const y = oy + random() * board;
      const w = board * (0.025 + random() * 0.025);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w / 2, y - w * 0.35, x + w, y);
      ctx.stroke();
    }
  }

  if (isWorld && atlas.coastPath) {
    const scale = board / atlas.gridSize;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    const coast = new Path2D(atlas.coastPath);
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
    // Land: neighbouring cells merge into one island with a beach and a green heart.
    const groups = { sand: new Set(), ice: new Set(), rock: new Set() };
    (state.islands || []).forEach((island) => {
      const group = island.isFrozen ? groups.ice : island.isRocky ? groups.rock : groups.sand;
      getIslandCells(island).forEach(({ row, col }) => group.add(`${row},${col}`));
    });
    const blob = (cells, inset, radius, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      cells.forEach((key) => {
        const [row, col] = key.split(',').map(Number);
        const x = ox + col * cell;
        const y = oy + row * cell;
        const span = cell - inset * 2;
        ctx.roundRect(x + inset, y + inset, span, span, radius);
        const right = cells.has(`${row},${col + 1}`);
        const down = cells.has(`${row + 1},${col}`);
        if (right) ctx.rect(x + cell / 2, y + inset, cell, span);
        if (down) ctx.rect(x + inset, y + cell / 2, span, cell);
        if (right && down && cells.has(`${row + 1},${col + 1}`)) ctx.rect(x + cell / 2, y + cell / 2, cell, cell);
      });
      ctx.fill('nonzero');
    };
    const allLand = new Set([...groups.sand, ...groups.ice, ...groups.rock]);
    blob(allLand, -cell * 0.24, cell * 0.55, isArctic ? 'rgba(225,244,255,0.22)' : 'rgba(150,225,240,0.26)');
    blob(groups.sand, cell * 0.03, cell * 0.4, '#dcc07a');
    blob(groups.sand, cell * 0.17, cell * 0.34, '#4f8f4f');
    blob(groups.rock, cell * 0.03, cell * 0.4, '#8c9096');
    blob(groups.rock, cell * 0.26, cell * 0.3, '#6c7076');
    // Frozen fields as on the board: a flat grey-blue slab of pack ice with a shadow on the
    // water, a thickness edge, snow drifts and a crack, so they don't read as the icebergs.
    ctx.save();
    ctx.translate(cell * 0.03, cell * 0.06);
    blob(groups.ice, cell * 0.06, cell * 0.36, 'rgba(6,38,66,0.45)');
    ctx.translate(-cell * 0.03, -cell * 0.035);
    blob(groups.ice, cell * 0.06, cell * 0.36, '#7ea2b9');
    ctx.restore();
    blob(groups.ice, cell * 0.06, cell * 0.36, '#c9dce7');
    blob(groups.ice, cell * 0.3, cell * 0.22, 'rgba(251,253,254,0.75)');
    ctx.strokeStyle = '#7898ad';
    ctx.lineWidth = Math.max(0.8, cell * 0.035);
    ctx.lineCap = 'round';
    groups.ice.forEach((key) => {
      const [row, col] = key.split(',').map(Number);
      const x = ox + col * cell;
      const y = oy + row * cell;
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.3, y + cell * 0.22);
      ctx.lineTo(x + cell * 0.44, y + cell * 0.42);
      ctx.lineTo(x + cell * 0.4, y + cell * 0.58);
      ctx.lineTo(x + cell * 0.56, y + cell * 0.74);
      ctx.stroke();
    });
    if (isArctic) {
      (state.units || []).filter((unit) => unit.type === 'iceberg').forEach((unit) => {
        const x = ox + (unit.col + 0.5) * cell;
        const y = oy + (unit.row + 0.5) * cell;
        ctx.fillStyle = '#f6fcff';
        ctx.beginPath();
        ctx.moveTo(x - cell * 0.34, y + cell * 0.24);
        ctx.lineTo(x - cell * 0.08, y - cell * 0.32);
        ctx.lineTo(x + cell * 0.08, y - cell * 0.1);
        ctx.lineTo(x + cell * 0.32, y + cell * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#bcdcef';
        ctx.beginPath();
        ctx.moveTo(x - cell * 0.08, y - cell * 0.32);
        ctx.lineTo(x + cell * 0.08, y - cell * 0.1);
        ctx.lineTo(x + cell * 0.32, y + cell * 0.24);
        ctx.lineTo(x + cell * 0.02, y + cell * 0.24);
        ctx.closePath();
        ctx.fill();
      });
    }
  } else if (layout === 'custom') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.fillStyle = 'rgba(220,192,122,0.18)';
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.setLineDash([cell * 0.28, cell * 0.2]);
    [[0.18, 0.3, 0.2, 0.14], [0.55, 0.2, 0.14, 0.22], [0.3, 0.62, 0.24, 0.14], [0.66, 0.6, 0.14, 0.14]].forEach(([x, y, w, h]) => {
      ctx.beginPath();
      ctx.roundRect(ox + board * x, oy + board * y, board * w, board * h, cell * 0.4);
      ctx.fill();
      ctx.stroke();
    });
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
  backdrop.addColorStop(0, (layout === 'world_map' || layout === 'three_isles') ? '#2c4f6c' : layout === 'arctic' ? '#3a5a78' : '#1f4466');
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
  ctx.fillStyle = (layout === 'world_map' || layout === 'three_isles') ? '#4f7d97' : '#0b2c49';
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
  canvas.dataset.previewKey = getPreviewKey(layout);
  return canvas;
}

/* Redraw only the previews whose map actually changed (density, fleets, custom
   islands), and only after the tap has painted: picking a mode used to redraw all
   six boards straight away, which held up the next tap on a phone. */
let mapPreviewRefreshTimer = 0;
function refreshMapPreviews() {
  clearTimeout(mapPreviewRefreshTimer);
  mapPreviewRefreshTimer = setTimeout(() => {
    document.querySelectorAll('canvas[data-preview-layout]').forEach((canvas) => {
      const layout = canvas.dataset.previewLayout;
      const key = getPreviewKey(layout);
      if (canvas.dataset.previewKey === key) return;
      canvas.dataset.previewKey = key;
      drawMapPreview(canvas, layout);
    });
  }, 80);
}
