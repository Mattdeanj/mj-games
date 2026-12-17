/* ================================================================
 * Premium layer, part 2: the board. Capture moments and continent
 * fanfare, attack arrows, loss numbers that pop, pip dice, a smoother
 * camera (zoom buttons, wheel zoom, following the action), an overview
 * map while zoomed, and drag-to-move.
 * ================================================================ */

/* ---------- Capture moments ---------- */
const PREMIUM_FLAGS = Object.freeze({
  anchor: { label: 'Anchor', glyph: '⚓' },
  star: { label: 'Star', glyph: '★' },
  trident: { label: 'Trident', glyph: '🔱' },
  eagle: { label: 'Eagle', glyph: '🦅' },
  skull: { label: 'Jolly Roger', glyph: '☠' },
  crown: { label: 'Crown', glyph: '♛' },
  lightning: { label: 'Lightning', glyph: '⚡' },
  dragon: { label: 'Dragon', glyph: '🐉' },
});

function getFlagGlyphFor(owner) {
  if (isViewerSide(currentGameState, owner) && getViewerPlayers().includes(owner)) {
    return PREMIUM_FLAGS[premiumPrefs.flag]?.glyph || '⚓';
  }
  return '⚑';
}

function showCaptureMoment(state, island, previousOwner, withText = true) {
  const point = getIslandBoardPoint(state, island);
  if (!point) return;
  const owner = island.owner;
  const mine = getViewerPlayers().includes(owner);
  const lost = previousOwner && getViewerPlayers().includes(previousOwner);
  const ripple = spawnBoardOverlay('pm-capture-ripple', point, '', 1500);
  ripple?.style.setProperty('--pm-color', getSeatColor(owner));
  const flag = spawnBoardOverlay(`pm-flag-plant ${getTeamClass(owner)}`, point, `<span class="pm-flag-pole"></span><span class="pm-flag-cloth">${escapeHtml(getFlagGlyphFor(owner))}</span>`, 1900);
  flag?.style.setProperty('--pm-color', getSeatColor(owner));
  if (withText && (mine || lost)) {
    const text = mine ? 'Captured' : 'Lost';
    spawnBoardOverlay(`pm-capture-text ${mine ? 'gain' : 'loss'}`, { left: point.left, top: point.top - 18 }, escapeHtml(text), 1700);
  }
}

function showContinentFanfare(state, continentId, holder) {
  const name = WorldMap.CONTINENT_NAMES?.[continentId] || WorldMap.CONTINENTS?.[continentId]?.name || continentId;
  const bonus = WorldMap.CONTINENT_BONUS?.[continentId] || 0;
  const banner = document.createElement('div');
  const mine = isViewerSide(state, holder.owner);
  banner.className = `pm-fanfare ${mine ? 'mine' : 'theirs'}`;
  banner.style.setProperty('--pm-color', getSeatColor(holder.owner));
  const who = holder.team ? `${getSeatName(holder.owner)}'s team` : getSeatName(holder.owner);
  banner.innerHTML = `
    <div class="pm-fanfare-kicker">${mine ? 'Continent secured' : 'Continent lost to the enemy'}</div>
    <div class="pm-fanfare-title">${escapeHtml(name)}</div>
    <div class="pm-fanfare-sub">${escapeHtml(who)} · +${bonus} Marines every turn${holder.team ? ' (shared)' : ''}</div>`;
  document.body.append(banner);
  if (mine && !prefersReducedMotion()) {
    const burst = document.createElement('div');
    burst.className = 'pm-confetti';
    for (let index = 0; index < 28; index += 1) {
      const bit = document.createElement('i');
      bit.style.setProperty('--x', `${(Math.random() * 2 - 1) * 46}vw`);
      bit.style.setProperty('--y', `${-20 - Math.random() * 40}vh`);
      bit.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      bit.style.setProperty('--d', `${Math.random() * 200}ms`);
      bit.style.background = ['#f2c65b', '#ffffff', getSeatColor(holder.owner), '#6fc3ff'][index % 4];
      burst.append(bit);
    }
    document.body.append(burst);
    window.setTimeout(() => burst.remove(), 2400);
  }
  window.setTimeout(() => banner.classList.add('out'), 2600);
  window.setTimeout(() => banner.remove(), 3200);
}

onPremiumStateChange((before, after) => {
  if (!before || !after || document.body.dataset.screen !== 'game') return;
  if (before.turn > after.turn) return; // new game or rematch
  const previousOwners = new Map((before.islands || []).map((island, index) => [getIslandKey(island, index), island.owner || null]));
  const changed = (after.islands || []).filter((island, index) => {
    const was = previousOwners.get(getIslandKey(island, index));
    return was !== undefined && island.owner && was !== island.owner;
  });
  // A burst of captures (a blitz) gets ripples and flags; the words only when it's one or two.
  changed.slice(0, 6).forEach((island) => {
    const index = after.islands.indexOf(island);
    showCaptureMoment(after, island, previousOwners.get(getIslandKey(island, index)), changed.length <= 2);
  });
  if (WorldMap.isWorldState(after) && WorldMap.getContinentHolders) {
    const held = WorldMap.getContinentHolders(before, areOwnersAllied);
    const holds = WorldMap.getContinentHolders(after, areOwnersAllied);
    Object.entries(holds).forEach(([continentId, holder]) => {
      const previous = held[continentId];
      if (holder && (!previous || previous.owner !== holder.owner) && !(previous && areOwnersAllied(after, previous.owner, holder.owner))) {
        showContinentFanfare(after, continentId, holder);
      }
    });
  }
});

/* ---------- Attack arrows ---------- */
function drawAttackArrow(from, to, owner) {
  // The red attacker-to-target arrow was removed by request; the shots show the line of fire.
  return;
  const dx = to.left - from.left;
  const dy = to.top - from.top;
  const length = Math.hypot(dx, dy);
  if (length < 6) return;
  const arrow = document.createElement('div');
  arrow.className = 'board-overlay pm-attack-arrow';
  arrow.style.left = `${from.left}px`;
  arrow.style.top = `${from.top}px`;
  arrow.style.width = `${length}px`;
  arrow.style.setProperty('--pm-angle', `${Math.atan2(dy, dx)}rad`);
  arrow.style.setProperty('--pm-color', owner && getTeamClass(owner) === 'team-grey' ? '#d9e2ec' : '#ff5a3c');
  arrow.innerHTML = '<span class="pm-arrow-shaft"></span><span class="pm-arrow-head"></span>';
  boardGrid.append(arrow);
  window.setTimeout(() => arrow.remove(), 1500);
}

function getUnitBoardPoint(unit) {
  return unit ? getBoardTileCenter(unit.row, unit.col) : null;
}

onPremiumStateChange((before, after, meta) => {
  if (!before || !after || before.turn > after.turn) return;
  // Risk battles: one arrow, territory to territory.
  const battle = after.lastRiskBattle;
  if (battle && battle.seq !== before.lastRiskBattle?.seq) {
    const to = getTerritoryBoardPoint(after, battle.to);
    const from = battle.from && battle.from !== 'sea' && battle.from !== battle.to ? getTerritoryBoardPoint(after, battle.from) : null;
    if (from && to) drawAttackArrow(from, to, battle.attacker);
    premiumFollowPoint(to);
    return;
  }
  const targets = Array.from(meta?.targetKeys || []);
  if (!targets.length) return;
  const beforeById = new Map(before.units.map((unit) => [unit.id, unit]));
  const attackers = after.units.filter((unit) => {
    const was = beforeById.get(unit.id);
    if (!was || unit.transportedByUnitId || unit.dockedOnCarrierId) return false;
    return (unit.attackedThisTurn && !was.attackedThisTurn) || ((unit.aircraftActionsUsed || 0) > (was.aircraftActionsUsed || 0) && unit.attackedThisTurn);
  });
  const targetPoints = targets.map((key) => {
    const [row, col] = key.split(',').map(Number);
    return { row, col, point: getBoardTileCenter(row, col) };
  }).filter((entry) => entry.point);
  // Fog: as with the shots themselves (canViewerSeeProjectileAnimation), an arrow is drawn when
  // your side fired or was fired on, or the shooter is in sight. Two hidden fleets trading fire
  // drew a line from each hidden shooter, and the camera went to look.
  const fog = isFogWeather(after);
  const viewers = fog ? getVisibilityPerspectivePlayers(after) : [];
  const ours = (owner) => viewers.some((player) => areOwnersAllied(after, player, owner));
  const oursAt = (row, col) => [...before.units, ...after.units].some((unit) => unit.row === row && unit.col === col && ours(unit.owner));
  let seen = !fog;
  attackers.slice(0, 6).forEach((attacker) => {
    const nearest = targetPoints.reduce((best, entry) => {
      const distance = Math.abs(entry.row - attacker.row) + Math.abs(entry.col - attacker.col);
      return !best || distance < best.distance ? { ...entry, distance } : best;
    }, null);
    if (!nearest) return;
    if (fog && !ours(attacker.owner) && !oursAt(nearest.row, nearest.col) && !isUnitVisibleToPlayers(after, attacker, viewers)) return;
    seen = true;
    drawAttackArrow(getUnitBoardPoint(attacker), nearest.point, attacker.owner);
  });
  if (fog && !seen) seen = targetPoints.some((entry) => oursAt(entry.row, entry.col));
  if (targetPoints[0] && seen) premiumFollowPoint(targetPoints[0].point);
});

/* ---------- Numbers that pop: army losses on the world map, income on your bank ---------- */
function countFootTroopsByTerritory(state) {
  const counts = new Map();
  state.units.forEach((unit) => {
    if (!WorldMap.isFootTroop(unit) || unit.transportedByUnitId || !WorldMap.isTroopOnLand(unit, state)) return;
    const territory = WorldMap.getTerritoryAt(state, unit.row, unit.col);
    if (!territory) return;
    const key = `${territory}|${unit.owner}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return counts;
}

onPremiumStateChange((before, after) => {
  if (!before || !after || before.turn > after.turn || prefersReducedMotion()) return;
  if (WorldMap.isWorldState(after) && before.lastRiskBattle?.seq !== after.lastRiskBattle?.seq) {
    const was = countFootTroopsByTerritory(before);
    const now = countFootTroopsByTerritory(after);
    let index = 0;
    was.forEach((count, key) => {
      const remaining = now.get(key) || 0;
      if (remaining >= count) return;
      const [territory] = key.split('|');
      // Troops that walked into the territory they just took aren't losses.
      const battle = after.lastRiskBattle;
      const advanced = battle && territory === battle.from ? (battle.advanced || 0) : 0;
      const lost = count - remaining - advanced;
      if (lost <= 0) return;
      const point = getTerritoryBoardPoint(after, territory);
      if (!point) return;
      const floater = spawnBoardOverlay('board-floater floater-damage pm-pop', { left: point.left + (index * 6), top: point.top - 6 }, `−${lost}`, 1700);
      if (floater) floater.style.animationDelay = `${index * 90}ms`;
      index += 1;
    });
  }
  // Income landing in your bank.
  getViewerPlayers(after).forEach((player) => {
    const gained = (after.players?.[player]?.bank ?? 0) - (before.players?.[player]?.bank ?? 0);
    if (gained <= 0 || after.activePlayer !== player || before.activePlayer === player) return;
    const card = playerBankViews?.[player]?.card;
    if (!card) return;
    const chip = document.createElement('span');
    chip.className = 'pm-bank-pop';
    chip.textContent = `+${gained}`;
    card.append(chip);
    window.setTimeout(() => chip.remove(), 1700);
  });
});

/* ---------- Proper dice: pip faces that tumble and land ---------- */
const PIP_LAYOUTS = {
  1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9],
};
function renderPipFace(value) {
  return `<span class="pm-face">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => `<i class="${PIP_LAYOUTS[value]?.includes(slot) ? 'on' : ''}"></i>`).join('')}</span>`;
}

function upgradeRiskDice() {
  if (typeof diceTray === 'undefined' || !diceTray) return;
  diceTray.querySelectorAll('.risk-die:not(.pm-die)').forEach((die, index) => {
    const value = Math.max(1, Math.min(6, Number(die.textContent) || 1));
    die.classList.add('pm-die');
    die.setAttribute('aria-label', `${value}`);
    die.style.setProperty('--pm-i', index);
    die.style.setProperty('--pm-spin', `${(index % 2 ? -1 : 1) * (360 + (value * 60))}deg`);
    die.innerHTML = renderPipFace(value);
  });
}

if (typeof showRiskDiceTray === 'function') {
  const premiumBaseShowRiskDiceTray = showRiskDiceTray;
  showRiskDiceTray = function premiumShowRiskDiceTray(state) {
    const result = premiumBaseShowRiskDiceTray(state);
    upgradeRiskDice();
    return result;
  };
}

/* ---------- Camera ---------- */
const boardWrapForCamera = boardGrid?.closest('.board-wrap');

/** Gently brings a board point into view while someone else is moving (and you're zoomed or it's offscreen). */
function premiumFollowPoint(point) {
  if (!point || !premiumPrefs.cameraFollow || !currentGameState || canInteract(currentGameState)) return;
  const screen = boardPointToScreen(point);
  if (!screen) return;
  const margin = 60;
  const wrapRect = boardWrapForCamera?.getBoundingClientRect();
  const offX = wrapRect && (screen.x < wrapRect.left + margin || screen.x > wrapRect.right - margin);
  const offY = screen.y < margin || screen.y > window.innerHeight - (isPhoneLandscape() ? margin : 200);
  if (!offX && !offY) return;
  if (offX && boardWrapForCamera) {
    boardWrapForCamera.scrollTo({ left: boardWrapForCamera.scrollLeft + (screen.x - (wrapRect.left + wrapRect.width / 2)), behavior: 'smooth' });
  }
  if (offY) {
    const dy = screen.y - window.innerHeight / 2.4;
    if (boardWrapForCamera && boardWrapForCamera.scrollHeight > boardWrapForCamera.clientHeight + 1 && getComputedStyle(boardWrapForCamera).overflowY !== 'visible') {
      boardWrapForCamera.scrollTo({ top: boardWrapForCamera.scrollTop + dy, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: window.scrollY + dy, behavior: 'smooth' });
    }
  }
}

/* Moves (not attacks) on someone else's turn: follow the unit that moved. */
onPremiumStateChange((before, after, meta) => {
  if (!before || !after || canInteract(after) || meta?.targetKeys?.size) return;
  const beforeById = new Map(before.units.map((unit) => [unit.id, unit]));
  // In fog the camera only goes where you can see: panning to a hidden ship gave its square away.
  const viewers = getVisibilityPerspectivePlayers(after);
  const mover = after.units.find((unit) => {
    const was = beforeById.get(unit.id);
    return was && (was.row !== unit.row || was.col !== unit.col) && !unit.transportedByUnitId
      && isUnitVisibleToPlayers(after, unit, viewers);
  });
  if (mover) window.setTimeout(() => premiumFollowPoint(getBoardTileCenter(mover.row, mover.col)), 260);
});

const zoomControls = document.createElement('div');
zoomControls.className = 'pm-zoom-controls';
zoomControls.innerHTML = `
  <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
  <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
  <button type="button" data-zoom="fit" aria-label="Fit the whole board">⤢</button>`;
document.body.append(zoomControls);

function syncZoomControls() {
  const inGame = document.body.dataset.screen === 'game' && Boolean(currentGameState);
  zoomControls.classList.toggle('visible', inGame);
  if (!inGame || !boardWrapForCamera) return;
  const area = getVisibleBoardArea();
  // Phones: small buttons tucked into the board's corner, covering as little as possible.
  const compact = isPhoneLayout();
  const inset = compact ? 3 : 8;
  const size = compact ? 28 : 36;
  zoomControls.classList.toggle('compact', compact);
  const max = getMaxBoardZoomLevel();
  zoomControls.querySelector('[data-zoom="in"]').disabled = boardZoomLevel >= max - 0.01;
  // Zoomed all the way out there is nothing to zoom out of: show just "+".
  zoomControls.querySelector('[data-zoom="out"]').classList.toggle('hidden', boardZoomLevel <= 1);
  zoomControls.querySelector('[data-zoom="fit"]').classList.toggle('hidden', boardZoomLevel <= 1);
  // Upright phone with the board centred below a gap: the keys sit in a row in that gap,
  // over the board's right edge, instead of on its top-right squares.
  const above = compact && boardZoomLevel <= 1 && getZoomKeysGapAbove() >= size + 6;
  zoomControls.classList.toggle('pm-zoom-above', above);
  if (above) zoomControls.classList.remove('pm-zoom-below', 'pm-zoom-beside', 'pm-zoom-in-dock');
  if (above) {
    // Anchored by its right edge: a redraw under an open sheet (where the keys are display:none
    // and measure 0 wide) used to place them a key's width past the board, off the screen.
    zoomControls.style.top = `${Math.round(area.top - size - 4)}px`;
    zoomControls.style.left = 'auto';
    zoomControls.style.right = `${Math.round(document.documentElement.clientWidth - area.right)}px`;
    return;
  }
  // Upright phone whose board fills its height: a row in the empty band under the board
  // (the room kept for the unit guide's taller strip), right-aligned with the board.
  const below = compact && boardZoomLevel <= 1 && getZoomKeysGapBelow() >= size + 8;
  zoomControls.classList.toggle('pm-zoom-below', below);
  if (below) {
    zoomControls.style.top = `${Math.round(area.bottom + 4)}px`;
    zoomControls.style.left = 'auto';
    zoomControls.style.right = `${Math.round(document.documentElement.clientWidth - area.right)}px`;
    zoomControls.classList.remove('pm-zoom-beside', 'pm-zoom-in-dock');
    return;
  }
  // Full-width board with no gap left above or below: the keys sit in the empty top-right
  // corner of the folded unit guide strip, just under the board.
  const strip = compact && boardZoomLevel <= 1 && getZoomKeysGapBeside() < size + 6 ? getEmptyGuideStripRect() : null;
  zoomControls.classList.toggle('pm-zoom-in-dock', Boolean(strip));
  if (strip) {
    zoomControls.classList.remove('pm-zoom-beside');
    zoomControls.style.top = `${Math.round(strip.top + 6)}px`;
    zoomControls.style.left = 'auto';
    zoomControls.style.right = `${Math.round(document.documentElement.clientWidth - strip.right + 6)}px`;
    return;
  }
  zoomControls.style.right = 'auto';
  // Short upright phones (no gap above) usually leave a margin beside the narrower board:
  // the keys stand in a column there, just right of its top-right corner.
  // (Sideways, the gap already leaves 4 px before the rail, so 4 more beside the board will do.)
  const besideRoom = isPhoneLandscape() ? size + 4 : size + 6;
  const beside = compact && !above && boardZoomLevel <= 1 && getZoomKeysGapBeside() >= besideRoom;
  zoomControls.classList.toggle('pm-zoom-beside', beside);
  if (beside) {
    zoomControls.style.top = `${Math.round(area.top)}px`;
    zoomControls.style.left = `${Math.round(area.right + 4)}px`;
    return;
  }
  zoomControls.style.top = `${Math.min(area.top + inset, window.innerHeight - 140)}px`;
  zoomControls.style.left = `${area.right - size - inset - (compact ? 0 : 2)}px`;
}

/** The empty margin right of the board: up to the screen edge less 4 px on upright phones, up
 * to the control rail on sideways ones (0 elsewhere). */
function getZoomKeysGapBeside() {
  if (isPhoneLayout() && isPhoneLandscape()) {
    // Sideways phone: the margin between the board and the control rail (18-hud.js sizes
    // the rail to leave one), so the keys no longer sit on the board's top-right squares.
    const grid = getBoardLayoutRect();
    const rail = document.querySelector('.actions-grid')?.getBoundingClientRect();
    if (!rail || grid.width <= 0) return 0;
    return Math.max(0, rail.left - 4 - grid.right);
  }
  if (typeof isPortraitPhoneGame !== 'function' || !isPortraitPhoneGame() || !boardFitOffsetApplied) return 0;
  const grid = getBoardLayoutRect();
  if (grid.top < 0 || grid.width <= 0) return 0;
  return Math.max(0, window.innerWidth - 4 - grid.right);
}

/** Portrait phones: the empty band between the board's bottom and the dock as it shows now
 * (unit guide strip, folded build bar or orders), 0 elsewhere or while the build menu is open
 * (it rises over that band). */
function getZoomKeysGapBelow() {
  if (typeof isPortraitPhoneGame !== 'function' || !isPortraitPhoneGame() || !boardFitOffsetApplied) return 0;
  if (typeof isBuildPanelOpen === 'function' && isBuildPanelOpen()) return 0;
  const grid = getBoardLayoutRect();
  if (grid.width <= 0 || grid.bottom > window.innerHeight) return 0;
  return Math.max(0, Math.floor(getShownDockTop() - grid.bottom));
}

/** Viewport y of the top of whatever the dock shows now (guide strip or unit card, folded
 * build bar, orders and keys), as laid out, not as budgeted. */
function getShownDockTop() {
  let top = window.innerHeight;
  document.querySelectorAll('body[data-screen="game"] .actions-grid, body[data-screen="game"] .unit-reference-panel:not(.sheet-expanded), #build-units-panel:not(.hidden)')
    .forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.height > 0 && rect.top > 0) top = Math.min(top, rect.top);
    });
  return top;
}

/** The folded unit guide strip with nothing picked: its top-right corner is empty, so a
 * full-width board that leaves no gap puts the keys there (null when it isn't showing). */
function getEmptyGuideStripRect() {
  if (typeof isPortraitPhoneGame !== 'function' || !isPortraitPhoneGame()) return null;
  const guide = document.querySelector('body[data-screen="game"] .unit-reference-panel');
  if (!guide || guide.classList.contains('sheet-has-subject') || guide.classList.contains('sheet-expanded')) return null;
  if (getComputedStyle(guide).display === 'none') return null;
  const rect = guide.getBoundingClientRect();
  return rect.height >= 60 && rect.top > 0 ? rect : null;
}

/** Portrait phones: the empty space the board's centring leaves above it (0 elsewhere). */
function getZoomKeysGapAbove() {
  if (typeof isPortraitPhoneGame !== 'function' || !isPortraitPhoneGame() || !boardFitOffsetApplied) return 0;
  const offset = Number.parseFloat(boardGrid.style.marginTop) || 0;
  return getBoardLayoutRect().top < 0 ? 0 : offset;
}

/** The part of the screen where the board shows (beside the landscape rail, inside the scroller). */
function getVisibleBoardArea() {
  const grid = getBoardLayoutRect();
  const wrap = boardWrapForCamera?.getBoundingClientRect() || grid;
  const railLeft = isPhoneLandscape() ? window.innerWidth - getLandscapeRailWidth() - 12 : window.innerWidth;
  return {
    left: Math.max(grid.left, wrap.left, 0),
    right: Math.min(grid.right, wrap.right, railLeft, window.innerWidth),
    top: Math.max(grid.top, 0),
    bottom: Math.min(grid.bottom, window.innerHeight),
  };
}

function zoomBoardAroundScreenCenter(level) {
  const area = getVisibleBoardArea();
  const focus = { x: (area.left + area.right) / 2, y: (area.top + area.bottom) / 2 };
  setBoardZoomLevel(level, focus);
  syncZoomControls();
  syncMinimap();
}

zoomControls.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-zoom]') : null;
  if (!button || !currentGameState) return;
  const kind = button.dataset.zoom;
  if (kind === 'in') zoomBoardAroundScreenCenter(Math.min(getMaxBoardZoomLevel(), boardZoomLevel * 1.5));
  else if (kind === 'out') zoomBoardAroundScreenCenter(Math.max(1, boardZoomLevel / 1.5));
  else zoomBoardAroundScreenCenter(1);
});

// Desktop: ctrl/⌘ + wheel (or a trackpad pinch) zooms around the pointer.
boardWrapForCamera?.addEventListener('wheel', (event) => {
  if (!(event.ctrlKey || event.metaKey) || !currentGameState) return;
  event.preventDefault();
  const factor = Math.exp(-event.deltaY * 0.004);
  setBoardZoomLevel(Math.min(getMaxBoardZoomLevel(), Math.max(1, boardZoomLevel * factor)), { x: event.clientX, y: event.clientY });
  syncZoomControls();
  syncMinimap();
}, { passive: false });

/* ---------- Overview map while zoomed ---------- */
const minimap = document.createElement('div');
minimap.className = 'pm-minimap';
minimap.setAttribute('aria-label', 'Overview map: tap to jump there');
minimap.innerHTML = '<canvas width="240" height="240"></canvas><span class="pm-minimap-view"></span>';
document.body.append(minimap);
const minimapCanvas = minimap.querySelector('canvas');
const minimapView = minimap.querySelector('.pm-minimap-view');
let minimapKey = '';

function drawMinimap(state) {
  const ctx = minimapCanvas.getContext('2d');
  const size = state.grid.length;
  const px = minimapCanvas.width / size;
  const isWorld = WorldMap.isWorldState(state);
  ctx.fillStyle = isWorld ? '#9cc8de' : '#1d4f78';
  ctx.fillRect(0, 0, minimapCanvas.width, minimapCanvas.height);
  const ownerByCell = new Map();
  (state.islands || []).forEach((island) => {
    getIslandCells(island).forEach((cell) => ownerByCell.set(`${cell.row},${cell.col}`, island));
  });
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const island = ownerByCell.get(`${row},${col}`);
      const land = state.grid[row]?.[col];
      if (!island && !land) continue;
      if (island?.owner) ctx.fillStyle = getSeatColor(island.owner);
      else if (isWorld && island?.continent) ctx.fillStyle = WorldMap.CONTINENTS[island.continent]?.color || '#b9a36a';
      else ctx.fillStyle = '#c9b27a';
      ctx.fillRect(col * px, row * px, Math.ceil(px), Math.ceil(px));
    }
  }
  const viewers = getVisibilityPerspectivePlayers(state);
  state.units.forEach((unit) => {
    if (unit.transportedByUnitId || unit.dockedOnCarrierId || ['iceberg', 'mine', 'flag_bridge'].includes(unit.type)) return;
    if (!isUnitVisibleToPlayers(state, unit, viewers)) return;
    ctx.fillStyle = getSeatColor(unit.owner);
    ctx.strokeStyle = getTeamClass(unit.owner) === 'team-black' ? '#ffffff' : '#111111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc((unit.col + 0.5) * px, (unit.row + 0.5) * px, Math.max(2.5, px * 0.32), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

function syncMinimap() {
  const state = currentGameState;
  const show = Boolean(state) && document.body.dataset.screen === 'game' && boardZoomLevel > 1.01;
  minimap.classList.toggle('visible', show);
  if (!show || !boardWrapForCamera) return;
  const key = `${state.turn}|${state.activePlayer}|${state.phase}|${state.units.length}|${state.units.map((unit) => `${unit.row}.${unit.col}`).join(',')}|${state.islands.map((island) => island.owner || 0).join('')}`;
  if (key !== minimapKey) {
    minimapKey = key;
    drawMinimap(state);
  }
  const grid = getBoardLayoutRect();
  const visible = getVisibleBoardArea();
  minimap.style.left = `${visible.left + 8}px`;
  minimap.style.top = `${Math.min(visible.top + 8, window.innerHeight - 130)}px`;
  const box = minimap.getBoundingClientRect();
  const fx = (value) => ((value - grid.left) / Math.max(1, grid.width)) * box.width;
  const fy = (value) => ((value - grid.top) / Math.max(1, grid.height)) * box.height;
  minimapView.style.left = `${fx(visible.left)}px`;
  minimapView.style.top = `${fy(visible.top)}px`;
  minimapView.style.width = `${Math.max(6, fx(visible.right) - fx(visible.left))}px`;
  minimapView.style.height = `${Math.max(6, fy(visible.bottom) - fy(visible.top))}px`;
}

function panBoardToMinimapPoint(clientX, clientY) {
  const box = minimap.getBoundingClientRect();
  const fx = (clientX - box.left) / box.width;
  const fy = (clientY - box.top) / box.height;
  const grid = getBoardLayoutRect();
  const targetX = grid.left + (fx * grid.width);
  const targetY = grid.top + (fy * grid.height);
  const area = getVisibleBoardArea();
  boardWrapForCamera.scrollLeft += targetX - ((area.left + area.right) / 2);
  scrollBoardVertically(targetY - ((area.top + area.bottom) / 2));
  syncMinimap();
}

let minimapDragging = false;
minimap.addEventListener('pointerdown', (event) => {
  minimapDragging = true;
  minimap.setPointerCapture?.(event.pointerId);
  panBoardToMinimapPoint(event.clientX, event.clientY);
  event.preventDefault();
});
minimap.addEventListener('pointermove', (event) => {
  if (minimapDragging) panBoardToMinimapPoint(event.clientX, event.clientY);
});
['pointerup', 'pointercancel'].forEach((type) => minimap.addEventListener(type, () => { minimapDragging = false; }));

let minimapScrollFrame = null;
function scheduleCameraSync() {
  if (minimapScrollFrame) return;
  minimapScrollFrame = window.requestAnimationFrame(() => {
    minimapScrollFrame = null;
    syncMinimap();
    syncZoomControls();
  });
}
window.addEventListener('scroll', scheduleCameraSync, { passive: true });
boardWrapForCamera?.addEventListener('scroll', scheduleCameraSync, { passive: true });
window.addEventListener('resize', scheduleCameraSync);
onPremiumRender(() => scheduleCameraSync());

/* ---------- Drag to move ---------- */
const dragLine = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
dragLine.setAttribute('class', 'pm-drag-line');
dragLine.innerHTML = `<defs><marker id="pm-drag-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#f2c65b"/></marker></defs>
  <line x1="0" y1="0" x2="0" y2="0" stroke="#f2c65b" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 10" marker-end="url(#pm-drag-head)"/>`;
document.body.append(dragLine);
const dragLineEl = dragLine.querySelector('line');
let boardDrag = null;
let suppressBoardClickUntil = 0;

function getTileFromPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  return element instanceof Element ? element.closest('.tile[data-tile-row]') : null;
}

function getDragOrigin(state, tile) {
  if (!state || !tile || !canInteract(state) || state.phase !== 'action') return null;
  const row = Number(tile.dataset.tileRow);
  const col = Number(tile.dataset.tileCol);
  const world = WorldMap.isWorldState(state);
  const territory = world ? WorldMap.getTerritoryAt(state, row, col) : null;
  const mine = state.units.filter((unit) => isOwnUnit(unit) && unit.owner === state.activePlayer && !unit.transportedByUnitId && !unit.dockedOnCarrierId
    && !['mine', 'dock', 'tower', 'flag_bridge'].includes(unit.type)
    && (territory
      ? WorldMap.isTroopOnLand(unit, state) && WorldMap.getTerritoryAt(state, unit.row, unit.col) === territory
      : unit.row === row && unit.col === col));
  if (!mine.length) return null;
  // A mixed stack on one square opens a chooser instead; drag only when the pick is obvious.
  if (!territory && mine.length > 1) return null;
  if (mine.every((unit) => hasUnitBeenUsedThisTurn(unit) && !unit.remainingMove)) return null;
  return { row, col, territory };
}

function setDragHover(tile) {
  if (boardDrag?.hover === tile) return;
  boardDrag?.hover?.classList.remove('pm-drag-over');
  if (boardDrag) boardDrag.hover = tile;
  tile?.classList.add('pm-drag-over');
}

function endBoardDrag(commit, clientX, clientY) {
  const drag = boardDrag;
  boardDrag = null;
  dragLine.classList.remove('visible');
  drag?.hover?.classList.remove('pm-drag-over');
  document.body.classList.remove('pm-dragging');
  if (!drag?.active || !commit) return;
  suppressBoardClickUntil = Date.now() + 450;
  const target = getTileFromPoint(clientX, clientY);
  if (!target || (target.dataset.tileRow === String(drag.row) && target.dataset.tileCol === String(drag.col))) return;
  // Same as tapping the army, then tapping where it should go.
  const originTile = boardGrid.querySelector(`.tile[data-tile-row="${drag.row}"][data-tile-col="${drag.col}"]`);
  if (!originTile) return;
  clearSelectionState();
  if (typeof selectedArmy !== 'undefined') selectedArmy = null;
  originTile.click();
  const state = currentGameState;
  const picked = getSelectedUnit(state) || getSelectedConvoyUnits?.(state) || (typeof selectedArmy !== 'undefined' && selectedArmy);
  if (!picked) return;
  window.setTimeout(() => {
    const destination = boardGrid.querySelector(`.tile[data-tile-row="${target.dataset.tileRow}"][data-tile-col="${target.dataset.tileCol}"]`);
    destination?.click();
  }, 30);
}

boardGrid?.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || boardDrag || combatResolutionAnimationActive) return;
  const tile = event.target instanceof Element ? event.target.closest('.tile[data-tile-row]') : null;
  const origin = getDragOrigin(currentGameState, tile);
  if (!origin) return;
  boardDrag = { ...origin, originTile: tile, startX: event.clientX, startY: event.clientY, pointerId: event.pointerId, active: false, hover: null };
});

window.addEventListener('pointermove', (event) => {
  if (!boardDrag || event.pointerId !== boardDrag.pointerId) return;
  const distance = Math.hypot(event.clientX - boardDrag.startX, event.clientY - boardDrag.startY);
  if (!boardDrag.active) {
    if (distance < 14) return;
    boardDrag.active = true;
    document.body.classList.add('pm-dragging');
    dragLine.classList.add('visible');
    const rect = boardDrag.originTile.getBoundingClientRect();
    boardDrag.startX = rect.left + rect.width / 2;
    boardDrag.startY = rect.top + rect.height / 2;
  }
  dragLineEl.setAttribute('x1', boardDrag.startX);
  dragLineEl.setAttribute('y1', boardDrag.startY);
  dragLineEl.setAttribute('x2', event.clientX);
  dragLineEl.setAttribute('y2', event.clientY);
  setDragHover(getTileFromPoint(event.clientX, event.clientY));
});

window.addEventListener('pointerup', (event) => {
  if (boardDrag && event.pointerId === boardDrag.pointerId) endBoardDrag(true, event.clientX, event.clientY);
});
window.addEventListener('pointercancel', (event) => {
  // Touch scrolling cancels the pointer: no drag then.
  if (boardDrag && event.pointerId === boardDrag.pointerId && !boardDrag.active) boardDrag = null;
  else if (boardDrag && event.pointerId === boardDrag.pointerId) endBoardDrag(false);
});

// A finger that starts on your own army drags it rather than scrolling the page.
boardGrid?.addEventListener('touchmove', (event) => {
  if (!boardDrag) return;
  if (event.touches.length > 1) {
    boardDrag.hover?.classList.remove('pm-drag-over');
    boardDrag = null;
    dragLine.classList.remove('visible');
    document.body.classList.remove('pm-dragging');
    return;
  }
  if (event.cancelable) event.preventDefault();
}, { passive: false });

// Touch: pointer events stop once the browser decides to scroll, so finish the drag from touch events too.
boardGrid?.addEventListener('touchend', (event) => {
  if (!boardDrag?.active) return;
  const touch = event.changedTouches[0];
  if (touch) endBoardDrag(true, touch.clientX, touch.clientY);
});

window.addEventListener('click', (event) => {
  if (Date.now() < suppressBoardClickUntil && event.isTrusted && event.target instanceof Element && event.target.closest('.board-grid')) {
    event.stopPropagation();
    event.preventDefault();
  }
}, true);
boardGrid?.addEventListener('dragstart', (event) => event.preventDefault());

/* Leaving the game takes the floating board controls with it. */
new MutationObserver(() => {
  scheduleCameraSync();
  if (document.body.dataset.screen !== 'game') {
    zoomControls.classList.remove('visible');
    minimap.classList.remove('visible');
    if (boardDrag) endBoardDrag(false);
  }
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
