/*
 * Per-weapon look and flight. Every basic attack and special weapon has its own
 * projectile type (see getBasicAttackWeapon in shared/naval-extras.js); this
 * table says how each one is drawn, how it flies and what it does at each end.
 *
 *   path:    straight | arc (Tomahawk/Maverick) | lob (gun shell) | vls (vertical
 *            launch, then turn) | skim (Harpoon sea-skim + pop-up) | stealth (JASSM
 *            drop, then low weave) | drop (free-fall bomb) | glide (winged bomb)
 *            | airdrop (helicopter torpedo: falls, splashes in, then runs)
 *   trail:   exhaust | thin | smoke | torpedo | none
 *   burst:   projectiles per die (rapid-fire weapons show three rounds a die)
 *   cadence: ms between consecutive rounds
 *   speed:   [minimum flight ms, ms per tile]
 */
const PROJECTILE_PROFILES = {
  torpedo:      { name: 'Torpedo', path: 'straight', speed: [900, 380], cadence: 70, trail: 'torpedo', art: 'icon:torpedo', easing: 'cubic-bezier(0.3, 0, 0.6, 1)', cinematic: true },
  heavytorpedo: { name: 'Mk 48 torpedo', path: 'straight', speed: [820, 330], cadence: 260, trail: 'torpedo', art: 'icon:torpedo', easing: 'cubic-bezier(0.35, 0, 0.55, 1)', cinematic: true },
  mk54:         { name: 'Mk 54 torpedo', path: 'airdrop', speed: [1000, 300], cadence: 200, trail: 'none', art: 'mk54', easing: 'linear', cinematic: true },
  tomahawk:     { name: 'Tomahawk', path: 'arc', speed: [980, 340], cadence: 70, trail: 'exhaust', art: 'icon:tomahawk', interceptable: true, cinematic: true },
  subharpoon:   { name: 'Sub-Harpoon', path: 'breach', speed: [1500, 330], cadence: 380, trail: 'none', art: 'harpoon', easing: 'linear', interceptable: true, cinematic: true },
  ciws:         { name: 'Phalanx CIWS', path: 'straight', speed: [200, 70], cadence: 26, trail: 'none', art: 'ciws', easing: 'linear', burst: 5 },
  hydra:        { name: 'Hydra rockets', path: 'ripple', speed: [420, 150], cadence: 75, trail: 'thin', art: 'hydra', easing: 'cubic-bezier(0.25, 0.3, 0.6, 1)', burst: 2, cinematic: true },
  harpoon:      { name: 'Harpoon', path: 'skim', speed: [1150, 360], cadence: 120, trail: 'thin', art: 'harpoon', easing: 'linear', interceptable: true, cinematic: true },
  jassm:        { name: 'JASSM', path: 'stealth', speed: [1200, 330], cadence: 240, trail: 'none', art: 'jassm', easing: 'linear', interceptable: true, cinematic: true },
  sm6:          { name: 'SM-6', path: 'vls', speed: [900, 250], cadence: 130, trail: 'thin', art: 'sm6', easing: 'cubic-bezier(0.4, 0, 0.75, 1)', interceptable: true },
  sm2:          { name: 'SM-2', path: 'vls', speed: [760, 210], cadence: 160, trail: 'thin', art: 'sm2', easing: 'cubic-bezier(0.4, 0, 0.75, 1)' },
  essm:         { name: 'Sea Sparrow', path: 'vls', speed: [640, 190], cadence: 150, trail: 'thin', art: 'essm', easing: 'cubic-bezier(0.4, 0, 0.75, 1)' },
  aam:          { name: 'Air-to-air missile', path: 'straight', speed: [520, 150], cadence: 220, trail: 'smoke', art: 'aam', easing: 'cubic-bezier(0.5, 0, 0.9, 0.7)', cinematic: true },
  agm:          { name: 'Maverick', path: 'arc', speed: [740, 270], cadence: 70, trail: 'thin', art: 'agm', interceptable: true, cinematic: true },
  hellfire:     { name: 'Hellfire', path: 'arc', speed: [560, 210], cadence: 240, trail: 'thin', art: 'hellfire', interceptable: true, cinematic: true },
  glidebomb:    { name: 'Glide bomb', path: 'glide', speed: [1150, 300], cadence: 180, trail: 'none', art: 'glidebomb', easing: 'cubic-bezier(0.3, 0, 0.7, 1)', cinematic: true },
  bomb:         { name: 'JDAM', path: 'drop', speed: [900, 160], cadence: 170, trail: 'none', art: 'bomb', easing: 'cubic-bezier(0.45, 0, 0.85, 0.6)', cinematic: true },
  rocket:       { name: 'Carl Gustaf', path: 'straight', speed: [380, 140], cadence: 380, trail: 'thin', art: 'rocket', easing: 'cubic-bezier(0.2, 0.4, 0.6, 1)' },
  railgun:      { name: 'Railgun', path: 'straight', speed: [130, 45], cadence: 150, trail: 'none', art: 'railgun', easing: 'linear' },
  shell:        { name: '5-inch gun', path: 'lob', speed: [620, 200], cadence: 260, trail: 'none', art: 'shell', easing: 'linear' },
  autocannon:   { name: 'Autocannon', path: 'lob', speed: [360, 120], cadence: 85, trail: 'none', art: 'autocannon', easing: 'linear', burst: 3, low: true },
  bullets:      { name: 'Machine gun', path: 'straight', speed: [420, 180], cadence: 75, trail: 'none', art: 'bullets', easing: 'linear', burst: 3 },
  rifles:       { name: 'Rifle fire', path: 'straight', speed: [320, 140], cadence: 60, trail: 'none', art: 'rifles', easing: 'linear', burst: 3 },
  link:         { name: 'Sensor link', path: 'straight', speed: [420, 180], cadence: 75, trail: 'none', art: 'link', easing: 'linear' },
};

function getProjectileProfile(type) {
  return PROJECTILE_PROFILES[type] || PROJECTILE_PROFILES.bullets;
}

function isKnownProjectileType(type) {
  return Object.prototype.hasOwnProperty.call(PROJECTILE_PROFILES, type);
}

/** Rapid-fire weapons show three rounds per die; everything else one. */
function getProjectilesPerDie(type) {
  return NavalExtras.getProjectilesPerDie(type);
}

/* ---------------- Artwork ---------------- */

const PROJECTILE_ART = {
  sm2: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 28">
    <rect x="12" y="10" width="88" height="8" rx="4" fill="#eef2f5"/>
    <rect x="12" y="10" width="20" height="8" fill="#c9d0d6"/>
    <polygon points="100,10 116,14 100,18" fill="#7d8a96"/>
    <rect x="58" y="10" width="4" height="8" fill="#c93b2b"/>
    <polygon points="30,10 18,2 14,2 20,10" fill="#a8b2bb"/><polygon points="30,18 18,26 14,26 20,18" fill="#a8b2bb"/>
    <polygon points="76,10 70,5 66,5 70,10" fill="#bcc5cd"/><polygon points="76,18 70,23 66,23 70,18" fill="#bcc5cd"/>
  </svg>`,
  essm: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 26">
    <rect x="12" y="9" width="70" height="8" rx="4" fill="#f4f6f8"/>
    <polygon points="82,9 96,13 82,17" fill="#9aa5ae"/>
    <rect x="44" y="9" width="3" height="8" fill="#d8b23a"/>
    <polygon points="26,9 16,2 12,2 18,9" fill="#a7b0b8"/><polygon points="26,17 16,24 12,24 18,17" fill="#a7b0b8"/>
  </svg>`,
  aam: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 24">
    <rect x="10" y="9" width="96" height="6" rx="3" fill="#f1f3f5"/>
    <polygon points="106,9 118,12 106,15" fill="#6f7b86"/>
    <rect x="80" y="9" width="3" height="6" fill="#d8b23a"/>
    <polygon points="24,9 14,1 10,1 16,9" fill="#9ca6af"/><polygon points="24,15 14,23 10,23 16,15" fill="#9ca6af"/>
    <polygon points="66,9 60,4 56,4 60,9" fill="#b7c0c8"/><polygon points="66,15 60,20 56,20 60,15" fill="#b7c0c8"/>
  </svg>`,
  hellfire: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 28">
    <rect x="10" y="9" width="54" height="10" rx="4" fill="#5d6a48"/>
    <path d="M64 9 Q76 14 64 19 Z" fill="#3f4a33"/>
    <rect x="46" y="9" width="3" height="10" fill="#d8b23a"/>
    <polygon points="40,9 34,3 30,3 32,9" fill="#4a5638"/><polygon points="40,19 34,25 30,25 32,19" fill="#4a5638"/>
    <polygon points="18,9 12,3 8,3 10,9" fill="#4a5638"/><polygon points="18,19 12,25 8,25 10,19" fill="#4a5638"/>
  </svg>`,
  harpoon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40">
    <rect x="12" y="15" width="86" height="10" rx="5" fill="#dfe4e8"/>
    <path d="M98 15 Q114 20 98 25 Z" fill="#8995a0"/>
    <rect x="12" y="15" width="16" height="10" fill="#b5bec6"/>
    <polygon points="60,15 48,2 42,2 48,15" fill="#aab4bd"/><polygon points="60,25 48,38 42,38 48,25" fill="#aab4bd"/>
    <polygon points="26,15 18,7 14,7 16,15" fill="#9aa5ae"/><polygon points="26,25 18,33 14,33 16,25" fill="#9aa5ae"/>
    <rect x="30" y="18" width="10" height="4" rx="1" fill="#6d7882"/>
  </svg>`,
  jassm: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 44">
    <polygon points="8,17 92,15 114,22 92,29 8,27" fill="#3b434b"/>
    <polygon points="92,15 114,22 92,22" fill="#4c555e"/>
    <polygon points="62,17 40,2 34,2 46,17" fill="#2d343a"/><polygon points="62,27 40,42 34,42 46,27" fill="#2d343a"/>
    <polygon points="16,17 8,9 6,9 10,17" fill="#2d343a"/>
    <line x1="20" y1="22" x2="88" y2="22" stroke="#59636d" stroke-width="1"/>
  </svg>`,
  glidebomb: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 44">
    <rect x="14" y="18" width="58" height="8" rx="4" fill="#7c858d"/>
    <path d="M72 18 Q84 22 72 26 Z" fill="#5b646c"/>
    <polygon points="52,18 30,2 26,4 40,18" fill="#5f686f"/><polygon points="52,26 30,42 26,40 40,26" fill="#5f686f"/>
    <polygon points="20,18 12,10 10,12 14,18" fill="#5f686f"/><polygon points="20,26 12,34 10,32 14,26" fill="#5f686f"/>
    <rect x="60" y="18" width="3" height="8" fill="#d8b23a"/>
  </svg>`,
  bomb: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 40">
    <path d="M18 14 L60 13 Q80 14 82 20 Q80 26 60 27 L18 26 Z" fill="#5a6447"/>
    <rect x="18" y="13" width="14" height="14" fill="#7c8590"/>
    <polygon points="22,13 8,4 6,8 16,14" fill="#6b747e"/><polygon points="22,27 8,36 6,32 16,26" fill="#6b747e"/>
    <rect x="62" y="14" width="3" height="12" fill="#d8b23a"/>
    <rect x="44" y="18" width="10" height="4" rx="1" fill="#46503a"/>
  </svg>`,
  mk54: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 26">
    <rect x="12" y="8" width="62" height="10" rx="5" fill="#e0a12a"/>
    <path d="M74 8 Q86 13 74 18 Z" fill="#c4851a"/>
    <rect x="12" y="8" width="12" height="10" fill="#4b5560"/>
    <polygon points="12,8 4,3 4,8" fill="#4b5560"/><polygon points="12,18 4,23 4,18" fill="#4b5560"/>
  </svg>`,
  hydra: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 16">
    <rect x="10" y="5" width="44" height="6" rx="3" fill="#e9ecef"/>
    <path d="M54 5 Q64 8 54 11 Z" fill="#5d6a48"/>
    <rect x="40" y="5" width="6" height="6" fill="#5d6a48"/>
    <polygon points="14,5 6,1 6,5" fill="#8a949d"/><polygon points="14,11 6,15 6,11" fill="#8a949d"/>
  </svg>`,
  rocket: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 22">
    <rect x="12" y="7" width="40" height="8" rx="3" fill="#6e7752"/>
    <path d="M52 7 Q64 11 52 15 Z" fill="#4c5338"/>
    <polygon points="16,7 8,2 8,7" fill="#4c5338"/><polygon points="16,15 8,20 8,15" fill="#4c5338"/>
  </svg>`,
};
const projectileArtCache = new Map();

function getProfileArtUri(key) {
  if (key.startsWith('icon:')) return SPECIAL_WEAPON_ICON_PATHS[key.slice(5)];
  if (projectileArtCache.has(key)) return projectileArtCache.get(key);
  const markup = PROJECTILE_ART[key];
  const uri = markup ? `data:image/svg+xml;utf8,${encodeURIComponent(markup.trim())}` : getProjectileSvgDataUri(key);
  projectileArtCache.set(key, uri);
  return uri;
}

/* ---------------- Flight paths ---------------- */

const smoothStep = (value) => value * value * (3 - 2 * value);

/** Lift (px above the straight line) through a list of [t, lift] knots, eased between them. */
function liftThroughKnots(knots, t) {
  for (let index = 1; index < knots.length; index += 1) {
    const [t1, l1] = knots[index];
    const [t0, l0] = knots[index - 1];
    if (t <= t1) return l0 + (l1 - l0) * smoothStep((t - t0) / Math.max(1e-6, t1 - t0));
  }
  return knots[knots.length - 1][1];
}

/**
 * Keyframes for a projectile whose screen position at time t comes from
 * pointAt(t) -> { x, y, scale }. The nose follows the direction of travel.
 */
function buildPathKeyframes(pointAt, steps = 16, { fixedAngle = null } = {}) {
  const frames = [];
  let previousAngle = null;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const point = pointAt(t);
    let angle = fixedAngle;
    if (angle === null) {
      const a = pointAt(Math.max(0, t - 0.02));
      const b = pointAt(Math.min(1, t + 0.02));
      angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      if (previousAngle !== null) {
        while (angle - previousAngle > 180) angle -= 360;
        while (angle - previousAngle < -180) angle += 360;
      }
      previousAngle = angle;
    }
    frames.push({
      left: `${point.x}px`,
      top: `${point.y}px`,
      transform: `translate(-50%, -50%) rotate(${angle}deg) scale(${(point.scale ?? 1).toFixed(3)})`,
      ...(point.opacity !== undefined ? { opacity: point.opacity } : {}),
      offset: t,
    });
  }
  return frames;
}

/** The path a projectile of this profile takes from (x0,y0) to (x1,y1). */
function buildProfileKeyframes(profile, x0, y0, x1, y1, angleDegrees, { tileSize = 64, sequenceIndex = 0 } = {}) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const lerp = (t) => ({ x: x0 + dx * t, y: y0 + dy * t });
  switch (profile.path) {
    case 'arc':
      return buildMissileArcKeyframes(x0, y0, x1, y1, profile.art === 'icon:tomahawk'
        ? Math.min(76, 18 + length * 0.22)
        : Math.min(34, 10 + length * 0.12));
    case 'lob': {
      // Ballistic: up and over, the round grows a little at the top of its flight.
      const height = profile.low ? Math.min(18, 4 + length * 0.08) : Math.min(58, 10 + length * 0.24);
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        const arc = Math.sin(Math.PI * t);
        return { x: p.x, y: p.y - arc * height, scale: 1 + arc * (profile.low ? 0.1 : 0.35) };
      }, 12);
    }
    case 'vls': {
      // Straight up out of the launch cell, then pitch over toward the target.
      const rise = Math.min(tileSize * 1.1, 26 + length * 0.12);
      const apexX = x0 + dx * 0.08;
      const apexY = y0 - rise;
      const controlX = x0 + dx * 0.35;
      const controlY = Math.min(apexY, y1) - rise * 0.6;
      return buildPathKeyframes((t) => {
        if (t <= 0.22) {
          const u = t / 0.22;
          return { x: x0 + (apexX - x0) * u * u, y: y0 - rise * smoothStep(u) * 0.98 - u * 0.5, scale: 0.75 + u * 0.35 };
        }
        const u = (t - 0.22) / 0.78;
        const inv = 1 - u;
        return {
          x: inv * inv * apexX + 2 * inv * u * controlX + u * u * x1,
          y: inv * inv * apexY + 2 * inv * u * controlY + u * u * y1,
          scale: 1.1 - u * 0.15,
        };
      }, 18);
    }
    case 'skim': {
      // Harpoon: boost up, drop to wave-top, run flat, pop up and dive at the end.
      const high = Math.min(44, 14 + length * 0.12);
      const knots = [[0, 0], [0.1, high * 0.55], [0.2, high * 0.06], [0.78, high * 0.06], [0.9, high], [1, 0]];
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        const lift = liftThroughKnots(knots, t);
        return { x: p.x, y: p.y - lift, scale: 0.82 + (lift / high) * 0.38 };
      }, 22);
    }
    case 'breach': {
      // Sub-Harpoon: the capsule rises from the boat, breaks the surface, the
      // booster lights and it settles into a sea-skim, popping up at the end.
      const high = Math.min(44, 14 + length * 0.12);
      const breachAt = 0.24;
      const knots = [[breachAt, 0], [0.34, high * 0.75], [0.44, high * 0.06], [0.8, high * 0.06], [0.91, high], [1, 0]];
      const bx = x0 + dx * 0.06;
      const by = y0 + dy * 0.06;
      return buildPathKeyframes((t) => {
        if (t <= breachAt) {
          const u = t / breachAt;
          return { x: x0 + (bx - x0) * u, y: y0 + (by - y0) * u, scale: 0.45 + u * 0.25, opacity: 0.25 + u * 0.35 };
        }
        const u = (t - breachAt) / (1 - breachAt);
        const lift = liftThroughKnots(knots, t);
        return { x: bx + (x1 - bx) * u, y: by + (y1 - by) * u - lift, scale: 0.82 + (lift / high) * 0.38, opacity: 1 };
      }, 26);
    }
    case 'ripple': {
      // Rockets rippled off a gunship hovering just off the deck, each a touch off-line.
      const hover = tileSize * 0.38;
      const spread = ((sequenceIndex % 4) - 1.5) * Math.min(5, tileSize * 0.06);
      const sx = x0 + nx * spread * 0.6;
      const sy = y0 - hover;
      const ex = x1 + nx * spread;
      const ey = y1 + ny * spread;
      return buildPathKeyframes((t) => ({
        x: sx + (ex - sx) * t,
        y: sy + (ey - sy) * t - Math.sin(Math.PI * t) * 4,
        scale: 1.05 - t * 0.2,
      }), 8);
    }
    case 'stealth': {
      // JASSM: falls clear of the bomber, the engine lights, then a low weaving run.
      const weave = Math.min(10, 3 + length * 0.03);
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        const drop = t < 0.16 ? (1 - smoothStep(t / 0.16)) * 14 : 0;
        const side = Math.sin(t * Math.PI * 3 + sequenceIndex) * weave * Math.sin(Math.PI * t);
        return { x: p.x + nx * side, y: p.y + ny * side - drop, scale: t < 0.16 ? 1.08 - t * 0.9 : 0.94 };
      }, 22);
    }
    case 'drop': {
      // Free-fall bomb: carried forward, falling away from the viewer (shrinks).
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        return { x: p.x, y: p.y - Math.sin(Math.PI * t * 0.85) * Math.min(16, length * 0.06), scale: 1.2 - t * 0.6 };
      }, 12, { fixedAngle: angleDegrees });
    }
    case 'glide': {
      // Winged glide bomb: a long shallow S-turn onto the target, slowly descending.
      const sway = Math.min(14, 4 + length * 0.05);
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        const side = Math.sin(t * Math.PI * 2) * sway * (1 - t);
        return { x: p.x + nx * side, y: p.y + ny * side, scale: 1.12 - t * 0.42 };
      }, 18);
    }
    case 'airdrop': {
      // Helicopter torpedo: falls under its chute, splashes in, runs underwater.
      return buildPathKeyframes((t) => {
        const p = lerp(t);
        if (t < 0.3) return { x: p.x, y: p.y, scale: 1.1 - (t / 0.3) * 0.45 };
        return { x: p.x, y: p.y, scale: 0.65, opacity: 0.8 };
      }, 10, { fixedAngle: angleDegrees });
    }
    default:
      return [
        { left: `${x0}px`, top: `${y0}px`, transform: `translate(-50%, -50%) rotate(${angleDegrees}deg)`, offset: 0 },
        { left: `${x1}px`, top: `${y1}px`, transform: `translate(-50%, -50%) rotate(${angleDegrees}deg)`, offset: 1 },
      ];
  }
}

/* ---------------- Launch and impact ---------------- */

/** What happens at the shooter as the round leaves. */
function spawnProfileLaunch(type, projectile, point, angle, delay) {
  if (!boardGrid) return;
  const first = (projectile.sequenceIndex || 0) === 0;
  const index = projectile.sequenceIndex || 0;
  const reduced = prefersReducedMotion();
  switch (type) {
    case 'shell':
      spawnBoardFx('fx-muzzle fx-gun-flash', point.left, point.top, delay, angle, 700);
      if (!reduced) {
        window.setTimeout(() => {
          spawnSmokePlume(point, 2, { spread: 0.25, life: 1600 });
          if (first) shakeBoard(0.25);
        }, Math.max(0, delay));
      }
      return;
    case 'autocannon':
      if (index % 3 === 0) spawnBoardFx('fx-muzzle-small fx-gun-flash', point.left, point.top, delay, angle, 500);
      return;
    case 'bullets':
      if (first) spawnBoardFx('fx-muzzle-small', point.left, point.top, delay, angle, 700);
      return;
    case 'rifles':
      if (index % 2 === 0) spawnBoardFx('fx-muzzle-small fx-muzzle-tiny', point.left, point.top, delay, angle, 400);
      return;
    case 'rocket':
      // Recoilless: a flash out front and a back-blast behind the gunner.
      spawnBoardFx('fx-muzzle', point.left, point.top, delay, angle, 700);
      spawnBoardFx('fx-backblast', point.left, point.top, delay, angle + 180, 900);
      if (!reduced) window.setTimeout(() => spawnSmokePlume(point, 2, { spread: 0.35, life: 1500 }), Math.max(0, delay));
      return;
    case 'sm6':
    case 'sm2':
    case 'essm':
      // Vertical launch: a flare straight up out of the deck and a cloud of booster smoke.
      if (!reduced) {
        window.setTimeout(() => {
          spawnFx(`fx-launch-flare${type === 'sm6' ? ' fx-gun-blast' : ''}`, point.left, point.top, { life: 800, vars: { '--heading': '-90deg' } });
          spawnSmokePlume(point, type === 'essm' ? 2 : 3, { spread: 0.3, life: 2000 });
          if (type === 'sm6' && first) shakeBoard(0.4);
        }, Math.max(0, delay));
      } else {
        spawnBoardFx('fx-muzzle', point.left, point.top, delay, angle, 700);
      }
      return;
    case 'aam':
    case 'hellfire':
    case 'agm':
    case 'harpoon':
      spawnBoardFx('fx-muzzle fx-rail-launch', point.left, point.top, delay, angle, 700);
      return;
    case 'ciws':
      // One long buzz: a steady barrel glow for the burst, not a flash per round.
      if (first) spawnBoardFx('fx-ciws-glow', point.left, point.top, delay, angle, 900);
      return;
    case 'hydra':
      if (first) {
        // The Viper lifts off the deck and noses toward the target before it fires.
        spawnBoardFx('fx-gunship', point.left, point.top - (currentBoardTileSize || 64) * 0.38, Math.max(0, delay - 420), angle, 420 + 1400);
      }
      spawnBoardFx('fx-muzzle-small', point.left, point.top - (currentBoardTileSize || 64) * 0.38, delay, angle, 400);
      return;
    case 'subharpoon':
      spawnBoardFx('fx-torpedo-launch', point.left, point.top, delay, angle, 700);
      return;
    case 'heavytorpedo':
      spawnBoardFx('fx-torpedo-launch', point.left, point.top, delay, angle, 700);
      if (!reduced) window.setTimeout(() => spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { life: 800 }), Math.max(0, delay));
      return;
    case 'bomb':
    case 'glidebomb':
    case 'jassm':
    case 'mk54':
      // Released, not fired: just the bay doors / pylon kicking it clear.
      if (first) spawnBoardFx('fx-release', point.left, point.top, delay, angle, 600);
      return;
    default:
      if (type !== 'link' && type !== 'railgun') spawnBoardFx('fx-muzzle', point.left, point.top, delay, angle, 700);
  }
}

function airburst(point, size, { big = false } = {}) {
  spawnFx('fx-intercept-flash', point.left, point.top, { life: 700 });
  spawnFx(big ? 'fx-big-blast fx-big-blast-small' : 'fx-flak-burst', point.left, point.top, { life: 1100 });
  spawnSparkBurst(point, big ? 12 : 8, size * 0.9, 700);
  spawnSmokePlume(point, 2, { spread: 0.25, delay: 150, life: 1800 });
}

/**
 * What happens where the round lands. Returns true when it drew the impact,
 * false to fall back to the generic flash.
 */
function spawnProfileImpact(type, projectile, point, delay) {
  if (!boardGrid) return false;
  const reduced = prefersReducedMotion();
  const size = currentBoardTileSize || 64;
  const index = projectile.sequenceIndex || 0;
  const missed = Boolean(projectile.missed);
  if (reduced) {
    spawnBoardFx(missed ? 'fx-splash' : 'fx-impact', point.left, point.top, delay, 0, 900);
    return true;
  }
  const at = (fn) => window.setTimeout(fn, Math.max(0, delay));
  switch (type) {
    case 'shell':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column fx-water-column-small', point.left, point.top, { life: 1600 });
        } else {
          spawnFx('fx-shell-burst', point.left, point.top, { life: 1100 });
          spawnSparkBurst(point, 5, size * 0.7, 550);
          spawnSmokePlume(point, 1, { spread: 0.2, delay: 160, dark: true, life: 1800 });
        }
        if (index === 0) shakeBoard(0.35);
      });
      return true;
    case 'autocannon':
      if (index % 3 !== 2 && (projectile.sequenceCount || 1) > 1) {
        spawnBoardFx(missed ? 'fx-splash fx-splash-tiny' : 'fx-impact-small', point.left, point.top, delay, 0, 600);
        return true;
      }
      at(() => {
        spawnFx(missed ? 'fx-water-column fx-water-column-tiny' : 'fx-flak-burst', point.left, point.top, { life: 900 });
        if (!missed) spawnSparkBurst(point, 4, size * 0.5, 450);
      });
      return true;
    case 'rocket':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column fx-water-column-small', point.left, point.top, { life: 1500 });
        } else {
          spawnFx('fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1100 });
          spawnSparkBurst(point, 7, size * 0.7, 600);
          spawnSmokePlume(point, 2, { spread: 0.25, delay: 150, dark: true, life: 2000 });
        }
        shakeBoard(0.4);
      });
      return true;
    case 'sm2':
    case 'essm':
    case 'aam':
      // Proximity fuze: detonates beside an aircraft; a miss just runs out of fuel.
      at(() => {
        if (missed) {
          spawnFx('fx-smoke', point.left, point.top, { life: 1600, vars: { '--dx': '6px', '--dy': '-10px', '--s': '0.8' } });
        } else if (projectile.targetIsAircraft === false) {
          spawnFx('fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1200 });
          spawnSparkBurst(point, 8, size * 0.8, 650);
          spawnSmokePlume(point, 3, { spread: 0.3, delay: 200, dark: true, life: 2400 });
          shakeBoard(0.5);
        } else {
          airburst(point, size, { big: type === 'aam' });
        }
        if (navigator.vibrate && index === 0 && !missed) navigator.vibrate(25);
      });
      return true;
    case 'sm6':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column fx-water-column-small', point.left, point.top, { life: 1600 });
        } else {
          spawnFx('fx-intercept-flash', point.left, point.top, { life: 600 });
          spawnFx('fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1200 });
          spawnSparkBurst(point, 9, size * 0.85, 650);
          spawnSmokePlume(point, 3, { spread: 0.3, delay: 200, dark: true, life: 2400 });
        }
        shakeBoard(0.6);
        if (navigator.vibrate && index === 0) navigator.vibrate(35);
      });
      return true;
    case 'hellfire':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column fx-water-column-small', point.left, point.top, { life: 1500 });
        } else {
          spawnFx('fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1200 });
          spawnSparkBurst(point, 8, size * 0.75, 600);
          spawnDebris(point, 4);
          spawnSmokePlume(point, 3, { spread: 0.3, delay: 200, dark: true, life: 2400 });
        }
        shakeBoard(0.6);
        if (navigator.vibrate) navigator.vibrate(30);
      });
      return true;
    case 'ciws':
      if (index % 5 !== 4) {
        spawnBoardFx(missed ? 'fx-splash fx-splash-tiny' : 'fx-impact-small fx-ciws-hit', point.left + (Math.random() - 0.5) * 8, point.top + (Math.random() - 0.5) * 8, delay, 0, 500);
        return true;
      }
      at(() => {
        if (missed) {
          spawnFx('fx-water-column fx-water-column-tiny', point.left, point.top, { life: 900 });
        } else {
          spawnSparkBurst(point, 7, size * 0.6, 500);
          spawnFx('fx-flak-burst', point.left, point.top, { life: 900 });
        }
      });
      return true;
    case 'hydra':
      at(() => {
        const jitter = { left: point.left + (Math.random() - 0.5) * size * 0.3, top: point.top + (Math.random() - 0.5) * size * 0.3 };
        if (missed) {
          spawnFx('fx-smoke fx-smoke-dark', jitter.left, jitter.top, { life: 1500, vars: { '--dx': '0px', '--dy': '-12px', '--s': '0.9' } });
        } else {
          spawnFx('fx-big-blast fx-big-blast-small', jitter.left, jitter.top, { life: 1000 });
          spawnSparkBurst(jitter, 4, size * 0.5, 500);
          if (index % 2 === 0) spawnSmokePlume(jitter, 1, { spread: 0.2, delay: 120, dark: true, life: 2000 });
        }
        if (index % 3 === 0) shakeBoard(0.35);
      });
      return true;
    case 'subharpoon':
    case 'harpoon':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column', point.left, point.top, { life: 1700 });
        } else {
          // Penetrates the hull before the warhead goes: a beat, then a big fireball.
          spawnFx('fx-impact-small', point.left, point.top, { life: 400 });
          spawnFx('fx-big-blast', point.left, point.top, { delay: 90, life: 1300 });
          spawnSparkBurst(point, 12, size, 750);
          spawnDebris(point, 9);
          spawnSmokePlume(point, 6, { spread: 0.35, delay: 300, dark: true, life: 3200 });
          spawnFx('fx-ram-shock', point.left, point.top, { delay: 90, life: 900 });
        }
        shakeBoard(missed ? 0.5 : 1.2);
        if (navigator.vibrate) navigator.vibrate(missed ? 30 : [40, 30, 90]);
      });
      return true;
    case 'jassm':
      at(() => {
        if (missed) {
          spawnFx('fx-water-column', point.left, point.top, { life: 1700 });
          shakeBoard(0.5);
          return;
        }
        spawnFx('fx-intercept-flash', point.left, point.top, { life: 600 });
        spawnFx('fx-big-blast', point.left, point.top, { life: 1300 });
        spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
        // Secondary explosion as the ship's own stores go up.
        spawnFx('fx-big-blast fx-big-blast-small', point.left + size * 0.12, point.top - size * 0.06, { delay: 320, life: 1200 });
        spawnSparkBurst(point, 14, size, 800);
        spawnDebris(point, 10);
        spawnSmokePlume(point, 6, { spread: 0.4, delay: 300, dark: true, life: 3400 });
        shakeBoard(1.3);
        if (navigator.vibrate) navigator.vibrate([50, 40, 120]);
      });
      return true;
    case 'glidebomb':
    case 'bomb':
      at(() => {
        const big = type === 'bomb';
        if (missed) {
          spawnFx('fx-water-column', point.left, point.top, { life: 1700 });
          spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
        } else {
          spawnFx(big ? 'fx-big-blast' : 'fx-big-blast fx-big-blast-small', point.left, point.top, { life: 1300 });
          spawnFx('fx-ram-shock', point.left, point.top, { life: 900 });
          spawnSparkBurst(point, big ? 12 : 9, size * 0.9, 700);
          spawnDebris(point, big ? 8 : 5);
          spawnSmokePlume(point, big ? 5 : 3, { spread: 0.35, delay: 220, dark: true, life: 3000 });
        }
        shakeBoard(big ? 1 : 0.8);
        if (navigator.vibrate) navigator.vibrate(big ? [40, 20, 60] : 40);
      });
      return true;
    case 'heavytorpedo':
    case 'mk54':
      at(() => {
        const heavy = type === 'heavytorpedo';
        spawnFx(missed || !heavy ? 'fx-water-column fx-water-column-small' : 'fx-water-column', point.left, point.top, { life: 1700 });
        spawnFx('fx-ram-shock fx-ram-shock-late', point.left, point.top, { life: 1000 });
        for (let spray = 0; spray < (heavy ? 8 : 5); spray += 1) {
          const angle = (Math.PI * 2 * spray) / (heavy ? 8 : 5);
          spawnFx('fx-ram-spray', point.left, point.top, {
            delay: 60 + Math.random() * 80,
            life: 1200,
            vars: { '--dx': `${Math.cos(angle) * size * 0.35}px`, '--dy': `${Math.sin(angle) * size * 0.35 - size * 0.12}px`, '--s': heavy ? '1' : '0.7' },
          });
        }
        if (!missed) {
          spawnFx('fx-hit-fire', point.left, point.top, { delay: 120, life: 900 });
          spawnSmokePlume(point, heavy ? 3 : 2, { spread: 0.3, delay: 300, dark: true, life: 2200 });
        }
        shakeBoard(missed ? 0.4 : heavy ? 1.1 : 0.7);
        if (navigator.vibrate) navigator.vibrate(heavy ? [30, 30, 70] : 40);
      });
      return true;
    default:
      return false;
  }
}

/** Extra mid-flight beats: the helicopter torpedo splashing in, the JASSM engine lighting. */
function spawnProfileMidFlight(type, projectile, frames, delay, flightMs, sprite) {
  if (!boardGrid || prefersReducedMotion()) return;
  if (type === 'mk54') {
    const entry = frames[Math.round((frames.length - 1) * 0.3)];
    const x = parseFloat(entry.left);
    const y = parseFloat(entry.top);
    spawnBoardFx('fx-splash', x, y, delay + flightMs * 0.3, 0, 900);
    return { trail: 'torpedo', start: delay + flightMs * 0.3, length: flightMs * 0.7 };
  }
  if (type === 'jassm') return { trail: 'thin', start: delay + flightMs * 0.16, length: flightMs * 0.84 };
  if (type === 'subharpoon') {
    // Bubbles while the capsule rises, then a burst of spray as it breaks the surface.
    const breach = frames[Math.round((frames.length - 1) * 0.24)];
    const x = parseFloat(breach.left);
    const y = parseFloat(breach.top);
    const at = delay + flightMs * 0.24;
    startProjectileTrail(sprite, 'torpedo', delay, flightMs * 0.24);
    window.setTimeout(() => {
      spawnFx('fx-water-column fx-water-column-small', x, y, { life: 1500 });
      spawnFx('fx-launch-flare', x, y, { delay: 90, life: 700, vars: { '--heading': '-90deg' } });
      spawnSmokePlume({ left: x, top: y }, 3, { spread: 0.3, delay: 120, life: 2200 });
    }, Math.max(0, at));
    return { trail: 'exhaust', start: at + 80, length: flightMs * 0.76 - 80 };
  }
  if (type === 'glidebomb' || type === 'bomb') return null;
  return null;
}
