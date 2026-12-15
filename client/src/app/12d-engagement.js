/* ================================================================
 * Engagement: veteran ranks, visible dice, last stands and danger
 * preview on move tiles.
 * ================================================================ */

/* ---------- Veteran ranks ----------
 * 3+ kills: gold trim and a pennant. 6+ kills: an ace pennant with a star.
 * Purely cosmetic.
 */
const VETERAN_KILLS = 3;
const ACE_KILLS = 6;

function getVeteranRank(unit) {
  const kills = unit?.kills || 0;
  if (kills >= ACE_KILLS) return 'ace';
  if (kills >= VETERAN_KILLS) return 'veteran';
  return null;
}

/** CSS class for a unit icon anywhere outside the board (picker, cards, summary). */
function getVeteranIconClass(unit) {
  const rank = getVeteranRank(unit);
  return rank ? ` vet-icon vet-icon-${rank}` : '';
}

function decorateVeterans(state) {
  if (!boardGrid) return;
  const byId = new Map(state.units.map((unit) => [unit.id, unit]));
  boardGrid.querySelectorAll('.unit-chip[data-unit-id], .unit-chip-mini[data-unit-id]').forEach((chip) => {
    const rank = getVeteranRank(byId.get(chip.dataset.unitId));
    if (!rank) return;
    chip.classList.add('unit-veteran', `unit-rank-${rank}`);
    if (!chip.querySelector('.vet-pennant')) {
      const pennant = document.createElement('span');
      pennant.className = 'vet-pennant';
      pennant.setAttribute('aria-hidden', 'true');
      // Before any last-stand fire, as a full redraw orders them (a ship on its last hit
      // point that then wins its promotion keeps its square between redraws).
      chip.insertBefore(pennant, chip.querySelector(':scope > .last-stand-fire'));
    }
  });
}

/* ---------- Last stand ----------
 * Units down to their last hit point burn harder; ships trail smoke when they
 * move. If your carrier is on 1 HP, the screen edge pulses red on your turn.
 */
function isLastStandUnit(unit) {
  return Boolean(unit && unit.maxHp > 1 && unit.hp === 1 &&
    !['mine', 'iceberg', 'flag_bridge', 'dock', 'tower'].includes(unit.type));
}

const criticalVignette = document.createElement('div');
criticalVignette.className = 'critical-vignette';
criticalVignette.setAttribute('aria-hidden', 'true');
document.body.append(criticalVignette);

function applyLastStand(state) {
  if (!boardGrid) return;
  const byId = new Map(state.units.map((unit) => [unit.id, unit]));
  boardGrid.querySelectorAll('.unit-chip[data-unit-id]').forEach((chip) => {
    if (!isLastStandUnit(byId.get(chip.dataset.unitId))) {
      // Squares that didn't change keep their elements between redraws (a repaired ship).
      chip.classList.remove('unit-last-stand');
      chip.querySelectorAll(':scope > .last-stand-fire').forEach((element) => element.remove());
      return;
    }
    chip.classList.add('unit-last-stand');
    if (!chip.querySelector('.last-stand-fire')) {
      const fire = document.createElement('span');
      fire.className = 'last-stand-fire';
      fire.setAttribute('aria-hidden', 'true');
      fire.innerHTML = '<i></i><i></i><i></i>';
      chip.append(fire);
    }
  });

  const myTurn = canInteract(state);
  const controlled = new Set(getControlledPlayerNumbers());
  const carrierCritical = myTurn && state.units.some((unit) =>
    unit.type === 'carrier' && unit.hp === 1 && controlled.has(unit.owner) && unit.owner === state.activePlayer);
  document.body.classList.toggle('carrier-critical', carrierCritical && !prefersReducedMotion());
}

/* ---------- Visible dice ----------
 * After an attack resolves, a dice tray shows each die landing: hits light up,
 * misses fade. Return fire gets its own row.
 */
const diceTray = document.createElement('div');
diceTray.className = 'dice-tray hidden';
diceTray.setAttribute('aria-live', 'polite');
document.body.append(diceTray);
let diceTrayTimer = null;

function parseAttackRolls(lines) {
  const batches = [];
  let current = null;
  const start = (header) => {
    current = { header, attackerType: null, attackerOwner: null, targetType: null, targetOwner: null, rolls: [], counter: [] };
    batches.push(current);
  };
  lines.forEach((line) => {
    const attackMatch = line.match(/^Player (\S+) attacks Player (\S+) (\S+) with/);
    if (attackMatch) {
      start(line);
      current.attackerOwner = attackMatch[1];
      current.targetOwner = attackMatch[2];
      current.targetType = attackMatch[3];
      return;
    }
    const towerRoll = /^Tower attack roll \d+: (hit|miss)/.exec(line);
    if (towerRoll) {
      if (!current || current.attackerType !== 'tower') {
        start(line);
        current.attackerType = 'tower';
      }
      current.rolls.push(towerRoll[1] === 'hit');
      return;
    }
    const roll = /^(?:Attack roll \d+|Primary die|Splash die \d+|(?:Admiral )?[Bb]onus die(?: \d+)?): (hit|miss)/.exec(line);
    if (roll) {
      if (!current) start(line);
      current.rolls.push(roll[1] === 'hit');
      return;
    }
    const counter = /^Counterattack roll: (hit|miss)/.exec(line);
    if (counter && current) {
      current.counter.push(counter[1] === 'hit');
      return;
    }
    const who = /^Player (\S+) (\w+) (?:attacked|hit) Player (\S+) (\w+)/.exec(line);
    if (who && current && !current.attackerType) {
      current.attackerOwner = who[1];
      current.attackerType = who[2];
      if (!current.targetType) {
        current.targetOwner = who[3];
        current.targetType = who[4];
      }
    }
  });
  return batches.filter((batch) => batch.rolls.length > 0);
}

function renderDiceIcon(type, owner) {
  if (!type) return '';
  const ownerNumber = Number(owner);
  const path = getUnitIconPath(type, Number.isFinite(ownerNumber) ? ownerNumber : owner);
  return path ? `<img class="dice-unit" src="${path}" alt="${UNIT_LABELS[type] || type}" />` : '';
}

function renderDiceRow(results, offset = 0) {
  return results.map((hit, index) => `<span class="die ${hit ? 'die-hit' : 'die-miss'}" style="--i:${index + offset}"><b></b></span>`).join('');
}

function showDiceTray(previousState, nextState) {
  if (!previousState || !nextState) return;
  const newLines = NavalExtras.getNewLogLines(previousState, nextState);
  if (!newLines.length) return;
  const batches = parseAttackRolls(newLines);
  if (!batches.length) return;
  const batch = batches[batches.length - 1];
  const hits = batch.rolls.filter(Boolean).length;
  const viewers = getVisibilityPerspectivePlayers(nextState);
  const mine = viewers.some((player) => String(player) === String(batch.attackerOwner));
  // Fog: two other fleets' battle stays hidden, as their shots do (canViewerSeeProjectileAnimation).
  const sides = (owner) => viewers.some((player) => String(player) === String(owner)
    || areOwnersAllied(nextState, player, Number(owner) || owner));
  if (isFogWeather(nextState) && !sides(batch.attackerOwner) && !sides(batch.targetOwner)) return;
  diceTray.innerHTML = `
    <div class="dice-line">
      <span class="dice-who ${mine ? 'dice-mine' : 'dice-enemy'}">${renderDiceIcon(batch.attackerType, batch.attackerOwner)}<span class="dice-arrow">→</span>${renderDiceIcon(batch.targetType, batch.targetOwner)}</span>
      <span class="dice-row">${renderDiceRow(batch.rolls)}</span>
      <span class="dice-count"><b>${hits}</b>/${batch.rolls.length}</span>
    </div>
    ${batch.counter.length ? `<div class="dice-line dice-counter">
      <span class="dice-who">${renderDiceIcon(batch.targetType, batch.targetOwner)}<span class="dice-arrow">↩</span></span>
      <span class="dice-row">${renderDiceRow(batch.counter, batch.rolls.length)}</span>
      <span class="dice-count"><b>${batch.counter.filter(Boolean).length}</b>/${batch.counter.length}</span>
    </div>` : ''}`;
  diceTray.classList.remove('hidden', 'dice-out');
  // Restart the tumble animation.
  void diceTray.offsetWidth;
  diceTray.classList.add('dice-in');
  positionDiceTray();
  window.clearTimeout(diceTrayTimer);
  const settle = 550 + (batch.rolls.length + batch.counter.length) * 90;
  diceTrayTimer = window.setTimeout(() => {
    diceTray.classList.add('dice-out');
    diceTrayTimer = window.setTimeout(() => diceTray.classList.add('hidden'), 350);
  }, settle + 1500);
}

function positionDiceTray() {
  const rect = (boardGrid ? getBoardLayoutRect() : null);
  const shellRect = boardGrid?.parentElement?.getBoundingClientRect();
  const width = diceTray.getBoundingClientRect().width;
  if (!rect) return;
  // Just inside the top of the visible board, clear of the score banners.
  const top = Math.min(window.innerHeight - 120, Math.max(8, rect.top, shellRect?.top || 0) + 10);
  diceTray.style.top = `${Math.round(top)}px`;
  diceTray.style.left = `${Math.round(Math.max(8, rect.left + rect.width / 2 - width / 2))}px`;
}

/* ---------- Danger preview on move tiles ----------
 * Each tile you could move to shows how many visible enemies could hit you
 * there next turn. Holding (or hovering) a tile lights up those enemies.
 *
 * Stealthy units (F-22, F-35, B-2, SWCC) and submerged submarines follow the
 * real targeting rules: only enemies that can get next to them count, unless an
 * enemy drone could fly in range at the start of their turn and strip the
 * stealth (or, for stealth aircraft, an enemy cruiser could bring its radar in
 * range). A convoy shows the number for its most exposed member.
 */
let dangerCache = { state: null, byKey: new Map() };

/** Tiles an enemy unit could move to on its next turn (its current one if it can't move). */
const nextTurnReachCache = new WeakMap();
function getNextTurnReach(unit, state) {
  let byUnit = nextTurnReachCache.get(state);
  if (!byUnit) {
    byUnit = new Map();
    nextTurnReachCache.set(state, byUnit);
  }
  if (!byUnit.has(unit.id)) byUnit.set(unit.id, computeNextTurnReach(unit, state));
  return byUnit.get(unit.id);
}
function computeNextTurnReach(unit, state) {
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

function getEnemyThreatZones(state, mover = null) {
  const viewers = getVisibilityPerspectivePlayers(state);
  // Your own radar changes how far enemy guns reach you, so the mover is part of the key.
  const viewerKey = `${viewers.join(',')}|${mover?.id || ''}|${NavalExtras.hasShipRadar(mover) ? NavalExtras.isRadarOn(mover) : '-'}`;
  if (dangerCache.state !== state) dangerCache = { state, byKey: new Map() };
  const cached = dangerCache.byKey.get(viewerKey);
  if (cached) return cached;
  const visibleEnemies = state.units.filter((unit) => isEnemyOfViewer(state, unit) && isUnitVisibleToPlayers(state, unit, viewers));
  const zones = visibleEnemies
    .filter((unit) => canUnitThreaten(unit, state))
    .map((unit) => {
      // Same as the threat zone you see when tapping an enemy: where it can move,
      // plus its gun range from there (radar assumed on: it can always switch once).
      const reach = new Set();
      const threat = new Set();
      const shooter = NavalExtras.hasShipRadar(unit) ? { ...unit, radarOn: true } : unit;
      const range = getMaxAttackRange(shooter, state, mover);
      getNextTurnReach(unit, state).forEach(([row, col]) => {
        reach.add(getTileKey(row, col));
        addRangeDiamond(threat, state, row, col, range);
      });
      return { unit, reach, threat };
    });
  // Aircraft parked on a visible carrier / assault ship, and troops riding a ship,
  // can launch (or fire from the deck) next turn: count them too.
  visibleEnemies
    .filter((host) => !host.dockedOnCarrierId && !host.transportedByUnitId && host.hp > 0)
    .forEach((host) => {
      const aboard = state.units.filter((unit) => unit.hp > 0 && unit.id !== host.id &&
        (unit.dockedOnCarrierId === host.id || unit.transportedByUnitId === host.id));
      if (!aboard.length) return;
      const hostReach = getNextTurnReach(host, state);
      aboard.forEach((unit) => {
        const zone = getEmbarkedThreat(unit, host, state, mover, hostReach);
        if (zone.threat.size > 0) zones.push(zone);
      });
    });
  // Drones (and cruiser radar, against aircraft) that could strip stealth next turn.
  const strippers = visibleEnemies
    .filter((unit) => !unit.dockedOnCarrierId && !unit.transportedByUnitId && unit.hp > 0 &&
      (unit.type === 'drone' || unit.type === 'cruiser'))
    .map((unit) => {
      const isDrone = unit.type === 'drone';
      const radius = isDrone ? getUnitRevealRadius(unit) : NavalExtras.CRUISER_RADAR;
      const cover = new Set();
      getNextTurnReach(unit, state).forEach(([row, col]) => addRangeDiamond(cover, state, row, col, radius));
      return { unit, isDrone, cover };
    });
  const entry = { zones, strippers };
  dangerCache.byKey.set(viewerKey, entry);
  return entry;
}

function isHiddenFromRange(unit) {
  return Boolean(getUnitRule(unit)?.stealthAdjacentOnly) || (unit.type === 'submarine' && unit.submerged);
}

function getThreatsAgainst(state, mover, row, col) {
  const key = getTileKey(row, col);
  const moved = { ...mover, row, col };
  const { zones, strippers } = getEnemyThreatZones(state, mover);
  const canHurt = (unit) => {
    try {
      return getUnitAttackDice(unit, moved, state) > 0;
    } catch (error) {
      return true;
    }
  };
  if (!isHiddenFromRange(mover)) {
    return zones.filter(({ unit, threat }) => threat.has(key) && canHurt(unit)).map(({ unit }) => unit);
  }
  // Stealth or submerged: does an enemy drone (or cruiser radar, for aircraft) reach this square next turn?
  const submerged = mover.type === 'submarine' && mover.submerged;
  const droneStrip = strippers.some(({ isDrone, cover }) => isDrone && cover.has(key));
  const radarStrip = !submerged && mover.isAircraft && strippers.some(({ isDrone, cover }) => !isDrone && cover.has(key));
  const stripped = droneStrip || radarStrip;
  return zones.filter(({ unit, reach, threat }) => {
    if (!threat.has(key) || !canHurt(unit)) return false;
    const rule = getUnitRule(unit);
    if (submerged) {
      // Submerged: needs a drone over it, and an enemy that hunts subs right next to it.
      if (!droneStrip || rule?.canAttackSub === false) return false;
    } else if (stripped) {
      return true;
    } else if (rule?.canAttackSub === false) {
      return false; // can't engage stealth at all without help
    }
    // It must be able to end its move next to you.
    for (const tileKey of reach) {
      const [r, c] = tileKey.split(',').map(Number);
      if (Math.abs(r - row) + Math.abs(c - col) <= 1) return true;
    }
    return false;
  }).map(({ unit }) => unit);
}

/** For a convoy, the member that would be hit by the most enemies on that square. */
function getMostExposedThreats(state, movers, row, col) {
  let worst = [];
  movers.forEach((member) => {
    const threats = getThreatsAgainst(state, member, row, col);
    if (threats.length > worst.length) worst = threats;
  });
  return worst;
}

function getDangerMovers(state) {
  const convoy = getSelectedConvoyUnits(state);
  if (convoy?.length) return convoy;
  const mover = getSelectedUnit(state);
  return mover ? [mover] : [];
}

function applyDangerPreview(state) {
  if (!boardGrid) return;
  boardGrid.querySelectorAll('.danger-badge').forEach((badge) => badge.remove());
  boardGrid.querySelectorAll('.move-danger').forEach((tile) => tile.classList.remove('move-danger', 'danger-1', 'danger-2', 'danger-3'));
  const movers = getDangerMovers(state);
  if (!movers.length || !canInteract(state)) return;
  // World map: aircraft range over dozens of squares; badges there are noise.
  if (movers.some((mover) => mover.isAircraft) && WorldMap.isWorldState(state)) return;
  const moveTiles = boardGrid.querySelectorAll('.tile.move-target[data-tile-row]');
  if (!moveTiles.length) return;
  moveTiles.forEach((tile) => {
    const row = Number(tile.dataset.tileRow);
    const col = Number(tile.dataset.tileCol);
    if (WorldMap.getTerritoryAt(state, row, col)) return; // world-map land: no per-square danger badges
    const count = getMostExposedThreats(state, movers, row, col).length;
    if (!count) return;
    tile.classList.add('move-danger', `danger-${Math.min(3, count)}`);
    const badge = document.createElement('span');
    // Top right by default (07-tactical.css); a square with a marker across its top ("Yard")
    // and no units over its foot takes the bottom corner instead.
    // A square with both (a unit in its yard) puts it halfway down on short phones, where the
    // marker's text runs into the corner.
    const marked = Boolean(tile.querySelector('.tile-markers .marker'));
    const manned = Boolean(tile.querySelector('.tile-unit-area [data-unit-id]'));
    badge.className = marked && !manned ? 'danger-badge danger-badge-low' : (marked ? 'danger-badge danger-badge-mid' : 'danger-badge');
    badge.textContent = count;
    badge.title = movers.length > 1
      ? `${count} enemy unit${count === 1 ? '' : 's'} could hit your most exposed ship here next turn`
      : `${count} enemy unit${count === 1 ? '' : 's'} could hit you here next turn`;
    tile.append(badge);
  });
}

function highlightThreatSources(row, col) {
  clearThreatSources();
  const state = currentGameState;
  const movers = state ? getDangerMovers(state) : [];
  if (!movers.length) return;
  getMostExposedThreats(state, movers, row, col).forEach((unit) => {
    boardGrid?.querySelectorAll(`[data-unit-id="${CSS.escape(unit.id)}"]`).forEach((element) => element.classList.add('threat-source'));
  });
}

function clearThreatSources() {
  boardGrid?.querySelectorAll('.threat-source').forEach((element) => element.classList.remove('threat-source'));
}

boardGrid?.addEventListener('pointerover', (event) => {
  const tile = event.target instanceof Element ? event.target.closest('.tile.move-danger') : null;
  if (!tile) {
    if (event.pointerType === 'mouse') clearThreatSources();
    return;
  }
  if (event.pointerType === 'mouse') highlightThreatSources(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol));
});
/* On a phone a tap moves the ship, so the enemies behind a count were only
   seen with a mouse. Press and hold a red number instead: the enemies light up
   and stay lit for a moment, a toast names them, and letting go doesn't move. */
const DANGER_HOLD_MS = 380;
let dangerHold = null;
let dangerHoldClearTimer = 0;

function describeThreatList(units) {
  const counts = new Map();
  units.forEach((unit) => {
    const label = UNIT_LABELS[unit.type] || unit.type;
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  return [...counts].map(([label, count]) => (count > 1 ? `${label} ×${count}` : label)).join(', ');
}

function finishDangerHold(row, col) {
  const state = currentGameState;
  const movers = state ? getDangerMovers(state) : [];
  if (!movers.length) return;
  const threats = getMostExposedThreats(state, movers, row, col);
  if (!threats.length) return;
  suppressNextBoardClick = true; // letting go must not move the ship (12b-battle-feel.js)
  if (typeof cancelLongPress === 'function') cancelLongPress(); // and not open the team ping menu
  highlightThreatSources(row, col);
  if (typeof buzz === 'function') buzz(12);
  const count = threats.length;
  const who = movers.length > 1 ? 'your most exposed ship' : 'you';
  showToast(`${count} enem${count === 1 ? 'y' : 'ies'} could hit ${who} at ${formatBoardCoordinateLabel(row, col)} next turn: ${describeThreatList(threats)}.`);
}

function clearDangerHold() {
  if (!dangerHold) return;
  window.clearTimeout(dangerHold.timer);
  dangerHold = null;
}

boardGrid?.addEventListener('pointerdown', (event) => {
  const tile = event.target instanceof Element ? event.target.closest('.tile.move-danger') : null;
  clearDangerHold();
  if (!tile) return;
  window.clearTimeout(dangerHoldClearTimer);
  const row = Number(tile.dataset.tileRow);
  const col = Number(tile.dataset.tileCol);
  highlightThreatSources(row, col);
  if (event.pointerType === 'mouse') return; // a mouse sees them on hover
  dangerHold = {
    x: event.clientX,
    y: event.clientY,
    held: false,
    timer: window.setTimeout(() => {
      if (!dangerHold) return;
      dangerHold.held = true;
      finishDangerHold(row, col);
    }, DANGER_HOLD_MS),
  };
});
boardGrid?.addEventListener('pointermove', (event) => {
  if (!dangerHold || dangerHold.held) return;
  if (Math.hypot(event.clientX - dangerHold.x, event.clientY - dangerHold.y) >= 10) {
    clearDangerHold();
    clearThreatSources();
  }
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => {
  boardGrid?.addEventListener(type, (event) => {
    const held = Boolean(dangerHold?.held);
    clearDangerHold();
    if (type !== 'pointerleave' && event.pointerType === 'mouse') return;
    window.clearTimeout(dangerHoldClearTimer);
    // After a hold the enemies stay lit long enough to look at them.
    dangerHoldClearTimer = window.setTimeout(clearThreatSources, held ? 2200 : (type === 'pointerup' ? 250 : 0));
  });
});

/** Called after each board render. */
function applyEngagementLayers(state) {
  decorateVeterans(state);
  applyLastStand(state);
  applyDangerPreview(state);
  if (typeof applyThreatOverlay === 'function') applyThreatOverlay(state);
  if (typeof applyBoardAccessibility === 'function') applyBoardAccessibility(state);
}
