/* ================================================================
 * Tactical overlays: weapon range, enemy threat zones, combat preview,
 * fog-of-war ghosts, damage smoke, wreck effects and weather.
 * ================================================================ */
let lastPointerType = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse';
document.addEventListener('pointerdown', (event) => {
  lastPointerType = event.pointerType || lastPointerType;
}, true);

function isTouchInteraction() {
  return lastPointerType === 'touch' || lastPointerType === 'pen';
}

/** Gun reach, with radar applied. `against` (a ship) adds its radar's +1 / -1 too. */
function getMaxAttackRange(unit, state, against = null) {
  if (!unit) return 0;
  const rule = currentUnitRules?.[unit.type];
  const aura = state && getFriendlyFrigateAuraUnit(state, unit) ? 1 : 0;
  const base = unit.type === 'amphibious'
    ? Math.max(rule?.landAttackRange || 0, rule?.waterAttackRange || 0) + aura
    : (rule?.range || 0) + aura;
  return NavalExtras.applyRadarToGunRange(base, unit, against);
}

const RADAR_LIT_SHIP = { type: 'destroyer', radarOn: true };
const RADAR_SILENT_SHIP = { type: 'destroyer', radarOn: false };

/** Gun reach against each kind of target: silent ships, everything else, lit ships. */
function getRadarRangeSpread(unit, state) {
  return {
    silent: getMaxAttackRange(unit, state, RADAR_SILENT_SHIP),
    other: getMaxAttackRange(unit, state),
    lit: getMaxAttackRange(unit, state, RADAR_LIT_SHIP),
  };
}

/**
 * When your selected ship's guns are aimed: does this enemy ship's radar put it
 * out of reach inside your ring ('silent'), or in reach beyond it ('lit')?
 */
function getRadarReachNote(shooter, target, state) {
  if (!shooter || !target || !NavalExtras.hasShipRadar(target) || !NavalExtras.hasShipRadar(shooter)) return null;
  if (!isUnitVisibleToOwner(state, shooter.owner, target)) return null;
  if (getUnitAttackDice(shooter, target, state) <= 0) return null;
  const distance = Math.abs(shooter.row - target.row) + Math.abs(shooter.col - target.col);
  const ring = getMaxAttackRange(shooter, state);
  const reach = getUnitAttackRange(shooter, target, state);
  if (distance <= ring && distance > reach) return { kind: 'silent', distance, reach };
  if (distance > ring && distance <= reach) return { kind: 'lit', distance, reach };
  return null;
}

function addRangeDiamond(keys, state, row, col, radius) {
  for (let dr = -radius; dr <= radius; dr += 1) {
    const span = radius - Math.abs(dr);
    for (let dc = -span; dc <= span; dc += 1) {
      const r = row + dr;
      const c = col + dc;
      if (state.grid?.[r] && typeof state.grid[r][c] !== 'undefined') {
        keys.add(getTileKey(r, c));
      }
    }
  }
}

function canUnitThreaten(unit, state) {
  return Boolean(unit) &&
    unit.hp > 0 &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId &&
    !['mine', 'iceberg', 'flag_bridge'].includes(unit.type) &&
    getMaxAttackRange(unit, state) > 0 &&
    getUnitAttackDice(unit, null, state) > 0;
}

/** Tiles the unit could fire on right now from where it sits. */
function getUnitRangeKeys(unit, state) {
  const keys = new Set();
  if (canUnitThreaten(unit, state)) {
    addRangeDiamond(keys, state, unit.row, unit.col, getMaxAttackRange(unit, state));
  }
  return keys;
}

/** Where an enemy could move next turn, and everything it could hit from there. */
/**
 * `against` is the ship being threatened (its radar shifts their reach).
 * Enemy ships are assumed to turn radar on for their turn: they can always switch once.
 */
function getUnitThreatZone(unit, state, against = null) {
  const reach = new Set();
  const threat = new Set();
  if (!canUnitThreaten(unit, state)) {
    // A carrier or assault ship with nothing of its own still brings its air wing / troops.
    getEmbarkedThreatZones(unit, state, against).forEach((zone) => mergeZone(reach, threat, zone));
    return { reach, threat };
  }
  const fresh = {
    ...unit,
    hasActed: false,
    movedThisTurn: false,
    attackedThisTurn: false,
    aircraftActionsUsed: 0,
    aircraftActionStage: null,
  };
  delete fresh.remainingMove;
  let tiles = [[unit.row, unit.col]];
  try {
    const moves = findReachableTiles(fresh, state).validMoves;
    if (moves.length > 0) tiles = moves;
  } catch (error) {
    // Fall back to the unit's current tile.
  }
  const shooter = NavalExtras.hasShipRadar(unit) ? { ...unit, radarOn: true } : unit;
  const range = getMaxAttackRange(shooter, state, against);
  tiles.forEach(([row, col]) => {
    reach.add(getTileKey(row, col));
    addRangeDiamond(threat, state, row, col, range);
  });
  // Tapping a carrier shows what its aircraft (and any troops aboard) could hit too.
  getEmbarkedThreatZones(unit, state, against).forEach((zone) => mergeZone(reach, threat, zone));
  return { reach, threat };
}

function mergeZone(reach, threat, zone) {
  zone.reach.forEach((key) => reach.add(key));
  zone.threat.forEach((key) => threat.add(key));
}

/** Tiles a unit could move to on its next turn (its own tile if it can't move). */
function getFreshReachTiles(unit, state) {
  const fresh = { ...unit, hasActed: false, movedThisTurn: false, attackedThisTurn: false, aircraftActionsUsed: 0, aircraftActionStage: null };
  delete fresh.remainingMove;
  try {
    const moves = findReachableTiles(fresh, state).validMoves;
    if (moves.length > 0) return moves;
  } catch (error) {
    // Fall back to where it is.
  }
  return [[unit.row, unit.col]];
}

/** F/A-18s must stay within 4 of a carrier or shipyard, so a launch can't take one further. */
const CARRIER_SUPPORT_RADIUS = 4;

/**
 * Aircraft parked on a carrier / assault ship, and troops riding a ship, threaten
 * too: next turn the host can move, the aircraft launch (that spends one of their
 * two actions) and fly their full move, then strike; troops fire from the ship.
 * `hostReach` lets callers reuse the host's reach.
 */
function getEmbarkedThreat(unit, host, state, against = null, hostReach = null) {
  const reach = new Set();
  const threat = new Set();
  const launched = { ...unit, row: host.row, col: host.col, dockedOnCarrierId: undefined, transportedByUnitId: undefined };
  if (!canUnitThreaten(launched, state)) return { unit: launched, reach, threat };
  const hostTiles = hostReach || getFreshReachTiles(host, state);
  const range = getMaxAttackRange(launched, state, against);
  if (unit.isAircraft) {
    const move = getUnitRule(unit)?.move || 0;
    const radius = unit.type === 'plane' ? Math.min(move, CARRIER_SUPPORT_RADIUS) : move;
    hostTiles.forEach(([row, col]) => addRangeDiamond(reach, state, row, col, radius));
  } else {
    hostTiles.forEach(([row, col]) => reach.add(getTileKey(row, col)));
  }
  reach.forEach((key) => {
    const [row, col] = key.split(',').map(Number);
    addRangeDiamond(threat, state, row, col, range);
  });
  return { unit: launched, reach, threat };
}

function getEmbarkedThreatZones(host, state, against = null) {
  if (!host || !state?.units) return [];
  const aboard = state.units.filter((unit) => unit.hp > 0 && unit.id !== host.id &&
    (unit.dockedOnCarrierId === host.id || unit.transportedByUnitId === host.id));
  if (!aboard.length) return [];
  const hostReach = getFreshReachTiles(host, state);
  return aboard.map((unit) => getEmbarkedThreat(unit, host, state, against, hostReach)).filter((zone) => zone.threat.size > 0);
}

function getBoardTileLookup() {
  const lookup = new Map();
  boardGrid?.querySelectorAll('.tile[data-tile-row]').forEach((tile) => {
    lookup.set(getTileKey(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol)), tile);
  });
  return lookup;
}

function paintZone(tileLookup, keys, className, innerKeys = null) {
  const edges = [['n', -1, 0], ['s', 1, 0], ['w', 0, -1], ['e', 0, 1]];
  keys.forEach((key) => {
    const tile = tileLookup.get(key);
    if (!tile) return;
    const [row, col] = key.split(',').map(Number);
    const mark = document.createElement('div');
    mark.className = `zone-mark ${className}`;
    edges.forEach(([edge, dr, dc]) => {
      if (!keys.has(getTileKey(row + dr, col + dc))) mark.classList.add(`edge-${edge}`);
    });
    if (innerKeys?.has(key)) mark.classList.add('zone-inner');
    tile.append(mark);
  });
}

function isEnemyOfViewer(state, unit) {
  const viewers = getVisibilityPerspectivePlayers(state);
  if (!viewers.length) return false;
  return !viewers.some((player) => areOwnersAllied(state, player, unit.owner));
}

function applyTacticalOverlays(state) {
  if (!boardGrid || !state) return;
  boardGrid.querySelectorAll('.zone-mark').forEach((element) => element.remove());
  // Set the board's class once, at the end: taking it off and putting it back in the same
  // redraw made the page restyle every square on the board.
  let showing = null;
  try {
    showing = paintTacticalOverlays(state);
  } finally {
    boardGrid.classList.toggle('showing-threat', showing === 'threat');
    boardGrid.classList.toggle('showing-range', showing === 'range');
  }
}

/** Paints the threat or range zone; returns which one it painted (or null). */
function paintTacticalOverlays(state) {
  const tileLookup = getBoardTileLookup();
  const viewers = getVisibilityPerspectivePlayers(state);

  const threatId = hoverThreatUnitId || threatPreviewUnitId;
  const threatUnit = threatId ? state.units.find((unit) => unit.id === threatId) : null;
  if (threatPreviewUnitId && !state.units.some((unit) => unit.id === threatPreviewUnitId)) {
    threatPreviewUnitId = null;
  }
  if (threatUnit && isUnitVisibleToPlayers(state, threatUnit, viewers) && isEnemyOfViewer(state, threatUnit)) {
    const selected = getSelectedUnit(state);
    const against = selected && !isEnemyOfViewer(state, selected) ? selected : null;
    const { reach, threat } = getUnitThreatZone(threatUnit, state, against);
    if (threat.size > 0) {
      paintZone(tileLookup, threat, 'zone-threat', reach);
      return 'threat';
    }
  }

  const selected = getSelectedUnit(state);
  if (selected && canInteract(state) && canUnitInitiateManualAttack(selected)) {
    const keys = getUnitRangeKeys(selected, state);
    if (keys.size > 0) {
      paintZone(tileLookup, keys, 'zone-range');
      return 'range';
    }
  }
  return null;
}

function setHoverThreatUnit(unitId) {
  if (hoverThreatUnitId === unitId) return;
  hoverThreatUnitId = unitId;
  if (currentGameState) {
    applyTacticalOverlays(currentGameState);
    renderUnitSheet(currentGameState);
  }
}

/* ---------- Fog of war: last-known enemy positions ---------- */
const fogGhostMemory = new Map();

function applyFogGhosts(state, viewerPlayers, revealedKeys) {
  if (!boardGrid) return;
  boardGrid.querySelectorAll('.fog-ghost').forEach((element) => element.remove());
  if (!isFogWeather(state) || !viewerPlayers?.length) return;
  const perspectiveKey = [...viewerPlayers].sort().join(',');
  const turn = Number(state.turn) || 0;
  let memory = fogGhostMemory.get(perspectiveKey);
  if (!memory || turn < memory.turn) {
    memory = { turn, seen: new Map() };
    fogGhostMemory.set(perspectiveKey, memory);
  }
  memory.turn = turn;
  const liveById = new Map(state.units.map((unit) => [unit.id, unit]));
  state.units.forEach((unit) => {
    if (!isEnemyOfViewer(state, unit) || unit.hp <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    if (['mine', 'iceberg', 'flag_bridge', 'dock', 'tower'].includes(unit.type)) return;
    if (unit.type === 'submarine' && unit.submerged) return;
    if (isUnitVisibleToPlayers(state, unit, viewerPlayers)) {
      memory.seen.set(unit.id, { type: unit.type, owner: unit.owner, row: unit.row, col: unit.col, turn });
    }
  });
  const ghostsByTile = new Map();
  memory.seen.forEach((ghost, unitId) => {
    const live = liveById.get(unitId);
    if (live && isUnitVisibleToPlayers(state, live, viewerPlayers)) return;
    if (revealedKeys.has(getTileKey(ghost.row, ghost.col))) {
      memory.seen.delete(unitId);
      return;
    }
    const key = getTileKey(ghost.row, ghost.col);
    ghostsByTile.set(key, [...(ghostsByTile.get(key) || []), ghost]);
  });
  const tileLookup = getBoardTileLookup();
  ghostsByTile.forEach((ghosts, key) => {
    const tile = tileLookup.get(key);
    if (!tile) return;
    const ghostElement = document.createElement('div');
    ghostElement.className = 'fog-ghost';
    ghosts.slice(0, 2).forEach((ghost) => {
      const icon = createUnitIcon({ type: ghost.type, owner: ghost.owner, size: 'normal', alt: '' });
      ghostElement.append(icon);
    });
    const newest = Math.max(...ghosts.map((ghost) => ghost.turn));
    const age = Math.max(0, turn - newest);
    const tag = document.createElement('span');
    tag.className = 'fog-ghost-tag';
    tag.textContent = age === 0 ? '?' : `${age}T`;
    ghostElement.append(tag);
    ghostElement.title = `Last seen: ${ghosts.map((ghost) => UNIT_LABELS[ghost.type] || ghost.type).join(', ')}${age ? ` · ${age} turn${age === 1 ? '' : 's'} ago` : ' · this turn'}`;
    tile.append(ghostElement);
  });
}

/* ---------- Damage smoke on wounded units ---------- */
function decorateDamagedUnits(state) {
  if (!boardGrid) return;
  const byId = new Map(state.units.map((unit) => [unit.id, unit]));
  boardGrid.querySelectorAll('.unit-chip[data-unit-id], .unit-chip-mini[data-unit-id]').forEach((chip) => {
    // Squares that didn't change keep their elements between redraws: start clean.
    chip.querySelectorAll(':scope > .damage-smoke').forEach((element) => element.remove());
    chip.classList.remove('unit-damaged', 'unit-critical');
    const unit = byId.get(chip.dataset.unitId);
    if (!unit || !unit.maxHp || unit.maxHp <= 1 || unit.hp >= unit.maxHp) return;
    if (['mine', 'iceberg', 'flag_bridge'].includes(unit.type)) return;
    const ratio = unit.hp / unit.maxHp;
    if (ratio > 0.5) return;
    chip.classList.add('unit-damaged');
    if (unit.hp === 1) chip.classList.add('unit-critical');
    const smoke = document.createElement('span');
    smoke.className = 'damage-smoke';
    smoke.setAttribute('aria-hidden', 'true');
    smoke.innerHTML = '<i></i><i></i><i></i>';
    // Same place as on a fresh square: before the veteran pennant and the last-stand fire
    // (12d-engagement.js), which a kept square may already carry.
    chip.insertBefore(smoke, chip.querySelector(':scope > .vet-pennant, :scope > .last-stand-fire'));
  });
}

/* ---------- Weather layer ---------- */
function applyWeatherLayer(state) {
  if (!boardGrid) return;
  const mode = isWorldMapState(state) ? 'clear' : (state.weatherMode || 'clear');
  let layer = boardGrid.querySelector('.weather-layer');
  if (mode === 'clear') {
    layer?.remove();
    return;
  }
  if (!layer || layer.dataset.mode !== mode) {
    layer?.remove();
    layer = document.createElement('div');
    layer.className = `weather-layer board-overlay weather-${mode}`;
    layer.dataset.mode = mode;
    layer.setAttribute('aria-hidden', 'true');
    const parts = mode === 'stormy'
      ? ['mist mist-a', 'rain rain-far', 'rain rain-near', 'lightning']
      : ['mist mist-a', 'mist mist-b'];
    parts.forEach((className) => {
      const part = document.createElement('div');
      part.className = className;
      layer.append(part);
    });
    boardGrid.append(layer);
  }
}

/* ---------- Combat aftermath: smoke, wrecks, crashing aircraft ---------- */
// Smoke, wakes, sparks and trails are decorative: past this many alive at once,
// new ones are skipped so a big battle can't pile up hundreds of animated layers.
let liveFxCount = 0;
const MAX_LIVE_FX = 90;
function spawnFx(className, left, top, { delay = 0, life = 1600, vars = {} } = {}) {
  if (!boardGrid || liveFxCount >= MAX_LIVE_FX) return null;
  liveFxCount += 1;
  const fx = document.createElement('div');
  fx.className = `board-fx2 board-overlay ${className}`;
  fx.style.left = `${left}px`;
  fx.style.top = `${top}px`;
  fx.style.animationDelay = `${delay}ms`;
  Object.entries(vars).forEach(([name, value]) => fx.style.setProperty(name, value));
  boardGrid.append(fx);
  window.setTimeout(() => {
    fx.remove();
    liveFxCount = Math.max(0, liveFxCount - 1);
  }, delay + life);
  return fx;
}

function spawnSmokePlume(center, count, { spread = 0.3, delay = 0, dark = false, life = 2400 } = {}) {
  const size = currentBoardTileSize || 64;
  for (let index = 0; index < count; index += 1) {
    spawnFx(`fx-smoke${dark ? ' fx-smoke-dark' : ''}`,
      center.left + (Math.random() - 0.5) * size * spread,
      center.top + (Math.random() - 0.5) * size * spread,
      {
        delay: delay + index * 110 + Math.random() * 80,
        life,
        vars: {
          '--dx': `${(Math.random() * 0.5 + 0.15) * size * (Math.random() < 0.5 ? -0.4 : 0.6)}px`,
          '--dy': `${-(0.45 + Math.random() * 0.45) * size}px`,
          '--s': `${0.55 + Math.random() * 0.6}`,
        },
      });
  }
}

function spawnDebris(center, count) {
  const size = currentBoardTileSize || 64;
  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count + Math.random() * 0.6;
    const distance = size * (0.35 + Math.random() * 0.35);
    spawnFx('fx-debris', center.left, center.top, {
      delay: Math.random() * 60,
      life: 900,
      vars: {
        '--dx': `${Math.cos(angle) * distance}px`,
        '--dy': `${Math.sin(angle) * distance}px`,
        '--r': `${Math.round(Math.random() * 540 - 270)}deg`,
      },
    });
  }
}

function spawnWreck(unit, center) {
  const kind = ['dock', 'tower'].includes(unit.type) ? 'structure' : getTravelKind(unit.type);
  const size = currentBoardTileSize || 64;
  spawnFx('fx-wreck-blast', center.left, center.top, { life: 900 });
  spawnDebris(center, kind === 'infantry' ? 4 : 9);

  const wreck = document.createElement('div');
  wreck.className = `combat-wreck board-overlay wreck-${kind}`;
  wreck.style.left = `${center.left}px`;
  wreck.style.top = `${center.top}px`;
  const heading = canUnitReorient(unit) ? getUnitFacingDegrees(unit) : 0;
  wreck.style.setProperty('--heading', `${heading}deg`);
  const body = document.createElement('div');
  body.className = 'wreck-body';
  body.append(createUnitIcon({ type: unit.type, owner: unit.owner, size: 'normal', alt: '' }));
  wreck.append(body);
  boardGrid.append(wreck);
  window.setTimeout(() => wreck.remove(), 3200);

  if (kind === 'air') {
    // Spiral down trailing smoke, then splash.
    const drift = { x: size * 0.32, y: size * 0.42 };
    for (let index = 0; index < 7; index += 1) {
      const t = index / 6;
      spawnFx('fx-smoke fx-smoke-dark fx-smoke-trail',
        center.left + drift.x * t + Math.sin(t * 6) * size * 0.08,
        center.top + drift.y * t,
        { delay: index * 170, life: 1800, vars: { '--dx': '0px', '--dy': `${-size * 0.18}px`, '--s': `${0.45 + t * 0.3}` } });
    }
    spawnFx('fx-crash-splash', center.left + drift.x, center.top + drift.y, { delay: 1250, life: 1300 });
  } else if (kind === 'ship' || kind === 'sub') {
    spawnSmokePlume(center, 6, { spread: 0.45, dark: true, life: 2800 });
    // Oil spreads out from the hull, then stays on the tile (see applyOilSlicks).
    spawnFx('fx-oil-slick', center.left, center.top, { delay: 500, life: 2600, vars: { '--heading': `${heading}deg` } });
    spawnSinkingBubbles(center, size);
  } else {
    spawnSmokePlume(center, kind === 'structure' ? 7 : 3, { spread: 0.5, dark: true, life: 2600 });
  }
}

/** Air escaping as the hull goes under: streams of bubbles, a few big gulps, foam rings. */
function spawnSinkingBubbles(center, size) {
  const spread = size * 0.42;
  for (let index = 0; index < 26; index += 1) {
    const big = index % 6 === 0;
    spawnFx(`fx-bubble${big ? ' fx-bubble-big' : ''}`,
      center.left + (Math.random() - 0.5) * spread,
      center.top + (Math.random() - 0.5) * spread * 0.7,
      {
        delay: 700 + Math.random() * 3200,
        life: 1500,
        vars: {
          '--b': `${(big ? 9 : 3) + Math.random() * (big ? 6 : 5)}px`,
          '--rise': `${-(6 + Math.random() * 12)}px`,
          '--drift': `${(Math.random() - 0.5) * 8}px`,
        },
      });
  }
  [1100, 2200, 3300].forEach((delay, index) => {
    spawnFx('fx-gulp-ring', center.left + (Math.random() - 0.5) * size * 0.15, center.top + (Math.random() - 0.5) * size * 0.15, {
      delay,
      life: 1400,
      vars: { '--ring': `${size * (0.32 - index * 0.06)}px` },
    });
  });
}

function spawnCombatAftermathFx(previousState, nextState) {
  showDiceTray(previousState, nextState);
  if (!previousState || !nextState || !boardGrid || prefersReducedMotion()) return;
  const viewerPlayers = getVisibilityPerspectivePlayers(nextState);
  const nextById = new Map(nextState.units.map((unit) => [unit.id, unit]));
  const newLogText = NavalExtras.getNewLogLines(previousState, nextState).join('\n').toLowerCase();
  const ram = getNewRam(previousState, nextState);
  const ramHandled = ram ? playRamCinematic(previousState, nextState, ram) : new Set();
  previousState.units.forEach((before) => {
    if (ramHandled.has(before.id)) return;
    if (before.dockedOnCarrierId || before.transportedByUnitId) return;
    if (['mine', 'flag_bridge', 'iceberg'].includes(before.type)) return;
    if (!isUnitVisibleToPlayers(previousState, before, viewerPlayers)) return;
    const after = nextById.get(before.id);
    const center = getBoardTileCenter(before.row, before.col);
    if (!center) return;
    if (!after) {
      if (newLogText.includes(`${String(before.type).toLowerCase()} was destroyed`)) {
        spawnWreck(before, center);
        const kind = getTravelKind(before.type);
        if ((kind === 'ship' || kind === 'sub') && !['dock', 'tower'].includes(before.type)) {
          recordOilSlick(nextState, before.row, before.col);
          applyOilSlicks(nextState);
          playKillcam(before.row, before.col);
        }
      }
    } else if (after.owner === before.owner && after.hp < before.hp) {
      const lost = before.hp - after.hp;
      spawnFx('fx-hit-fire', center.left, center.top, { life: 900 });
      spawnSmokePlume(center, 2 + lost, { spread: 0.35, life: 2000 });
    }
  });
}

/* ---------- Ship wakes: Kelvin chevrons left behind on the water ---------- */
function startWakeTrail(travelSprite, kind, duration) {
  if (!boardGrid || (kind !== 'ship' && kind !== 'sub')) return;
  const size = currentBoardTileSize || 64;
  const spacing = Math.max(9, size * 0.2);
  let last = null;
  const start = performance.now();
  const step = (now) => {
    if (!travelSprite.isConnected || now - start > duration + 60) return;
    // Layout position (not screen position): the camera may be zooming the board.
    const style = getComputedStyle(travelSprite);
    const point = { x: parseFloat(style.left), y: parseFloat(style.top) };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      window.requestAnimationFrame(step);
      return;
    }
    if (!last) {
      last = point;
    } else {
      const dx = point.x - last.x;
      const dy = point.y - last.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= spacing) {
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        spawnFx(kind === 'sub' ? 'fx-wake-chevron fx-wake-sub' : 'fx-wake-chevron', last.x, last.y, {
          life: 2600,
          vars: { '--heading': `${angle}deg`, '--w': `${size * 0.42}px` },
        });
        last = point;
      }
    }
    window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

