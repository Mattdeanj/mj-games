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
      chip.append(pennant);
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
    if (!isLastStandUnit(byId.get(chip.dataset.unitId))) return;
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
  const newLines = (nextState.log || []).slice((previousState.log || []).length);
  if (!newLines.length) return;
  const batches = parseAttackRolls(newLines);
  if (!batches.length) return;
  const batch = batches[batches.length - 1];
  const hits = batch.rolls.filter(Boolean).length;
  const viewers = getVisibilityPerspectivePlayers(nextState);
  const mine = viewers.some((player) => String(player) === String(batch.attackerOwner));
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
  const rect = boardGrid?.getBoundingClientRect();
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
 * there next turn. Pressing (or hovering) a tile lights up those enemies.
 */
let dangerCache = { state: null, viewerKey: '', zones: [] };

function getEnemyThreatZones(state, mover = null) {
  const viewers = getVisibilityPerspectivePlayers(state);
  // Your own radar changes how far enemy guns reach you, so the mover is part of the key.
  const viewerKey = `${viewers.join(',')}|${mover?.id || ''}|${NavalExtras.hasShipRadar(mover) ? NavalExtras.isRadarOn(mover) : '-'}`;
  if (dangerCache.state === state && dangerCache.viewerKey === viewerKey) return dangerCache.zones;
  const zones = state.units
    .filter((unit) => isEnemyOfViewer(state, unit) && isUnitVisibleToPlayers(state, unit, viewers) && canUnitThreaten(unit, state))
    .map((unit) => ({ unit, threat: getUnitThreatZone(unit, state, mover).threat }));
  dangerCache = { state, viewerKey, zones };
  return zones;
}

function getThreatsAgainst(state, mover, row, col) {
  const key = getTileKey(row, col);
  const moved = { ...mover, row, col };
  return getEnemyThreatZones(state, mover)
    .filter(({ unit, threat }) => {
      if (!threat.has(key)) return false;
      try {
        return getUnitAttackDice(unit, moved, state) > 0;
      } catch (error) {
        return true;
      }
    })
    .map(({ unit }) => unit);
}

function applyDangerPreview(state) {
  if (!boardGrid) return;
  boardGrid.querySelectorAll('.danger-badge').forEach((badge) => badge.remove());
  boardGrid.querySelectorAll('.move-danger').forEach((tile) => tile.classList.remove('move-danger', 'danger-1', 'danger-2', 'danger-3'));
  const mover = getSelectedUnit(state);
  if (!mover || !canInteract(state)) return;
  // World map: aircraft range over dozens of squares; badges there are noise.
  if (mover.isAircraft && WorldMap.isWorldState(state)) return;
  const moveTiles = boardGrid.querySelectorAll('.tile.move-target[data-tile-row]');
  if (!moveTiles.length) return;
  // World map: one badge per territory (on its anchor square), not one per square.
  const territoryBadged = new Set();
  moveTiles.forEach((tile) => {
    const row = Number(tile.dataset.tileRow);
    const col = Number(tile.dataset.tileCol);
    if (WorldMap.getTerritoryAt(state, row, col)) return; // world-map land: no per-square danger badges
    const count = getThreatsAgainst(state, mover, row, col).length;
    if (!count) return;
    tile.classList.add('move-danger', `danger-${Math.min(3, count)}`);
    const territoryId = WorldMap.getTerritoryAt(state, row, col);
    if (territoryId) {
      const island = state.islands.find((candidate) => candidate.territoryId === territoryId);
      const isAnchor = island && island.row === row && island.col === col;
      if (!isAnchor || territoryBadged.has(territoryId)) return;
      territoryBadged.add(territoryId);
    }
    const badge = document.createElement('span');
    badge.className = 'danger-badge';
    badge.textContent = count;
    badge.title = `${count} enemy unit${count === 1 ? '' : 's'} could hit you here next turn`;
    tile.append(badge);
  });
}

function highlightThreatSources(row, col) {
  clearThreatSources();
  const state = currentGameState;
  const mover = state && getSelectedUnit(state);
  if (!mover) return;
  getThreatsAgainst(state, mover, row, col).forEach((unit) => {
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
boardGrid?.addEventListener('pointerdown', (event) => {
  const tile = event.target instanceof Element ? event.target.closest('.tile.move-danger') : null;
  if (tile) highlightThreatSources(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol));
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => {
  boardGrid?.addEventListener(type, (event) => {
    if (type === 'pointerleave' || event.pointerType !== 'mouse') window.setTimeout(clearThreatSources, type === 'pointerup' ? 250 : 0);
  });
});

/** Called after each board render. */
function applyEngagementLayers(state) {
  decorateVeterans(state);
  applyLastStand(state);
  applyDangerPreview(state);
}
