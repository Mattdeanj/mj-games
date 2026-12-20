/* ================================================================
 * Battle feel: "Next ready" unit cycling, team pings for allies,
 * a killcam when a ship goes down, and oil slicks that linger.
 * ================================================================ */

/* ---------- Next ready unit ---------- */
const nextReadyButton = document.getElementById('next-ready-button');

/* Where every unit stood when the current action phase began, so a unit that
   has moved at all (alone or in a convoy) no longer counts as ready. */
let turnStartPositions = { key: null, positions: new Map() };
/* Units you cycled past with Next ready without doing anything: dropped from the count this turn. */
let skippedReadyIds = new Set();
let lastNextReadyId = null;

function syncTurnStartPositions(state) {
  const key = `${currentRoomId || 'local'}:${state.turn}:${state.activePlayer}:${state.phase}`;
  if (turnStartPositions.key === key) return;
  turnStartPositions = { key, positions: new Map(state.units.map((unit) => [unit.id, `${unit.row},${unit.col}`])) };
  skippedReadyIds = new Set();
  lastNextReadyId = null;
}

/** True once a unit has done anything this turn: moved (alone or in a convoy), fired, or flown. */
function hasUnitBeenUsedThisTurn(unit) {
  if (unit.hasActed || unit.movedThisTurn || unit.attackedThisTurn) return true;
  // Troops that just took an enemy territory are fresh again (world map).
  if (unit.blitzTurn === currentGameState?.turn) return false;
  if ((unit.aircraftActionsUsed || 0) > 0 || unit.aircraftActionStage) return true;
  if (typeof unit.remainingMove === 'number') return true; // part of its move already spent
  const start = turnStartPositions.positions.get(unit.id);
  return Boolean(start && start !== `${unit.row},${unit.col}`);
}

/** Units you haven't touched yet this action phase that could still do something, shooters first. */
/* Each redraw asks for the ready list up to three times (Next ready key, its count, the
 * phase banner), and each answer works out every idle ship's moves and targets: the
 * biggest piece of game logic in a busy board's redraw. The answer only changes with the
 * game itself, so it is kept until the game state (compared as text, which costs far less
 * than the path search) or the skipped list changes. */
let readyUnitsMemo = { key: null, ids: [] };

function getReadyUnits(state) {
  if (!state || state.phase !== 'action' || state.winner || !canInteract(state)) return [];
  syncTurnStartPositions(state);
  let key = null;
  try {
    key = `${localPlayerNumber}|${turnStartPositions.key}|${[...skippedReadyIds].join(',')}|${JSON.stringify(state)}`;
  } catch (error) {
    key = null;
  }
  if (key && readyUnitsMemo.key === key) {
    const byId = new Map(state.units.map((unit) => [unit.id, unit]));
    return readyUnitsMemo.ids.map((id) => byId.get(id)).filter(Boolean);
  }
  const result = computeReadyUnits(state);
  readyUnitsMemo = { key, ids: result.map((unit) => unit.id) };
  return result;
}

function computeReadyUnits(state) {
  const ready = [];
  state.units.forEach((unit) => {
    if (!isOwnUnit(unit) || unit.owner !== state.activePlayer || unit.hp <= 0 || hasUnitBeenUsedThisTurn(unit)) return;
    if (skippedReadyIds.has(unit.id)) return;
    if (['mine', 'iceberg', 'flag_bridge', 'dock'].includes(unit.type) || unit.transportedByUnitId) return;
    let canShoot = false;
    let canMove = false;
    try {
      canShoot = canUnitInitiateManualAttack(unit) && getAttackableTargets(unit, state).length > 0;
      if (WorldMap.isWorldState(state) && WorldMap.isTroopOnLand(unit, state)) {
        // World map: an army moves by territory (march, board a ship, attack next door), never inside its
        // own one, so it is ready only when the board would light a square for it.
        canMove = !unit.movedThisTurn && getArmyTargets(state, { territoryId: WorldMap.getTerritoryAt(state, unit.row, unit.col), owner: unit.owner }).size > 0;
      } else {
        canMove = !unit.movedThisTurn && findReachableTiles(unit, state).validMoves.some(([row, col]) => row !== unit.row || col !== unit.col);
      }
    } catch (error) {
      return;
    }
    if (canShoot || canMove) ready.push({ unit, canShoot });
  });
  ready.sort((a, b) => (b.canShoot - a.canShoot) || a.unit.row - b.unit.row || a.unit.col - b.unit.col);
  // World map: an army is one stop, not one per troop.
  const seenArmies = new Set();
  return ready.map((entry) => entry.unit).filter((unit) => {
    if (!WorldMap.isWorldState(state) || !WorldMap.isTroopOnLand(unit, state)) return true;
    const key = WorldMap.getTerritoryAt(state, unit.row, unit.col);
    if (seenArmies.has(key)) return false;
    seenArmies.add(key);
    return true;
  });
}

function scrollTileIntoView(row, col) {
  const tile = boardGrid?.querySelector(`.tile[data-tile-row="${row}"][data-tile-col="${col}"]`);
  if (!tile) return;
  const rect = tile.getBoundingClientRect();
  // Landscape phones have the controls beside the board, not below it.
  const margin = isPhoneLandscape() ? 8 : 80;
  const bottomReserve = isPhoneLandscape() ? 8 : 180;
  const offscreen = rect.top < margin || rect.bottom > window.innerHeight - bottomReserve || rect.left < 0 || rect.right > window.innerWidth;
  if (offscreen) tile.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
}

function selectNextReadyUnit() {
  const state = currentGameState;
  const ready = getReadyUnits(state);
  const currentIndex = ready.findIndex((unit) => unit.id === selectedUnitId);
  // Pressing Next ready again on a unit it handed you (and you left alone) skips it for the turn.
  const skipping = currentIndex >= 0 && selectedUnitId === lastNextReadyId;
  if (skipping) skippedReadyIds.add(selectedUnitId);
  const remaining = skipping ? [...ready.slice(currentIndex + 1), ...ready.slice(0, currentIndex)] : ready;
  if (!remaining.length) {
    lastNextReadyId = null;
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
    renderGame(state);
    showToast('No units left to act. End the phase when you are ready.');
    return;
  }
  const next = skipping ? remaining[0] : ready[(currentIndex + 1) % ready.length];
  lastNextReadyId = next.id;
  threatPreviewUnitId = null;
  armedAttackTargetId = null;
  hideCombatPreview();
  clearPendingSpecialWeaponAction();
  selectedConvoyUnitIds = null;
  selectedUnitId = next.id;
  focusedTile = { row: next.row, col: next.col };
  renderGame(state);
  scrollTileIntoView(next.row, next.col);
}

function syncNextReadyButton(state) {
  if (!nextReadyButton) return;
  const count = getReadyUnits(state).length;
  nextReadyButton.classList.toggle('hidden', count === 0);
  // " ready" drops on 320 px phones (CSS) so the key's count stays visible.
  const short = isPhoneLandscape() || document.body.classList.contains("battle-dock");
  nextReadyButton.innerHTML = `Next${short ? '' : '<span class="next-ready-long"> ready</span>'} · ${Number(count)}`;
  fitNextReadyLabel();
  nextReadyButton.setAttribute('aria-label', `Select the next unit that can still act (${count} left)`);
}

nextReadyButton?.addEventListener('click', selectNextReadyUnit);

/* The key's width comes from the dock, not its text. When "Next ready · N" is wider than the key
   (a two-digit count, or iPhones before the title font loads: the fallback is much wider),
   drop " ready" so the label stays inside its box. */
function fitNextReadyLabel() {
  if (!nextReadyButton || nextReadyButton.classList.contains('hidden')) return;
  const long = nextReadyButton.querySelector('.next-ready-long');
  if (!long || !nextReadyButton.clientWidth) return;
  long.hidden = false;
  // Leave room for the gold key's inner ring (about 3 px a side) as well as the padding.
  const cs = getComputedStyle(nextReadyButton);
  const room = nextReadyButton.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6;
  const range = document.createRange();
  range.selectNodeContents(nextReadyButton);
  if (range.getBoundingClientRect().width > room) long.hidden = true;
}
window.addEventListener('resize', fitNextReadyLabel);
document.fonts?.addEventListener?.('loadingdone', fitNextReadyLabel);

/* ---------- Team pings ---------- */
const PING_KINDS = {
  attack: { icon: '⚔', label: 'Attack here' },
  defend: { icon: '🛡', label: 'Defend here' },
  danger: { icon: '⚠', label: 'Danger' },
  moving: { icon: '➜', label: 'Heading here' },
};
const PING_LIFETIME_MS = 20000;
let teamPings = [];
let pingMenuTile = null;

const pingMenu = document.createElement('div');
pingMenu.className = 'ping-menu hidden';
pingMenu.setAttribute('role', 'menu');
pingMenu.innerHTML = Object.entries(PING_KINDS)
  .map(([kind, info]) => `<button type="button" role="menuitem" data-ping="${kind}"><span>${info.icon}</span>${info.label}</button>`)
  .join('') + '<button type="button" class="ping-cancel" data-ping="">Cancel</button>';
document.body.append(pingMenu);

/** Pings are for teammates: allied human seats on this device or online. */
function hasHumanAlly(state) {
  if (!state) return false;
  const me = isLocalMode() ? state.activePlayer : localPlayerNumber;
  const humans = isLocalMode()
    ? (localControlledPlayerNumbers || [])
    : [1, 2, 3, 4].filter((player) => (state.seatModes?.[player] || 'online') !== 'cpu' && player <= (Number(state.setupSettings?.localPlayerCount) || 4));
  return humans.some((player) => player !== me && areOwnersAllied(state, me, player));
}

function getPingSender(state) {
  return isLocalMode() ? state.activePlayer : localPlayerNumber;
}

function addTeamPing(ping) {
  teamPings = teamPings.filter((entry) => entry.player !== ping.player || (ping.unitId
    ? entry.unitId !== ping.unitId
    : entry.unitId || entry.row !== ping.row || entry.col !== ping.col));
  teamPings.push({ ...ping, at: Date.now() });
  if (currentGameState) applyTeamPings(currentGameState);
  window.setTimeout(() => {
    teamPings = teamPings.filter((entry) => Date.now() - entry.at < PING_LIFETIME_MS);
    if (currentGameState) applyTeamPings(currentGameState);
  }, PING_LIFETIME_MS + 50);
}

function sendTeamPing(kind, row, col, unitId = null) {
  const state = currentGameState;
  if (!state || !PING_KINDS[kind]) return;
  const ping = { kind, row, col, unitId: unitId || undefined, player: getPingSender(state) };
  addTeamPing(ping);
  if (!isLocalMode()) ensureSocket().emit('team_ping', { kind, row, col, unitId: unitId || undefined });
  playFeedback('ping', 15);
}

function applyTeamPings(state) {
  if (!boardGrid) return;
  boardGrid.querySelectorAll('.team-ping').forEach((element) => element.remove());
  const now = Date.now();
  teamPings = teamPings.filter((entry) => now - entry.at < PING_LIFETIME_MS);
  const lookup = getBoardTileLookup();
  // Pings on a unit follow it; if that unit is gone, so is the ping.
  teamPings = teamPings.filter((entry) => !entry.unitId || state.units.some((unit) => unit.id === entry.unitId));
  teamPings.forEach((ping) => {
    const unit = ping.unitId ? state.units.find((candidate) => candidate.id === ping.unitId) : null;
    const tile = lookup.get(unit ? getTileKey(unit.row, unit.col) : getTileKey(ping.row, ping.col));
    if (!tile) return;
    const marker = document.createElement('div');
    marker.className = `team-ping ping-${ping.kind} ${getTeamClass(ping.player)}${unit ? ' ping-on-unit' : ''}`;
    marker.style.animationDelay = `${-(now - ping.at)}ms`;
    marker.innerHTML = `<span class="team-ping-ring"></span><span class="team-ping-icon">${PING_KINDS[ping.kind].icon}</span>`;
    marker.title = `${getTeamName(ping.player)}: ${PING_KINDS[ping.kind].label}${unit ? ` · ${describePingUnit(unit)}` : ''}`;
    tile.append(marker);
  });
}

function describePingUnit(unit) {
  const label = UNIT_LABELS[unit.type] || unit.type;
  return unit.name ? `${NavalExtras.formatShipName(unit)} (${label})` : label;
}

/** The unit a press landed on, or the most relevant unit on that tile. */
function getPingUnitAt(state, row, col, element) {
  const pressed = element?.closest?.('[data-unit-id]')?.dataset.unitId;
  const viewers = getVisibilityPerspectivePlayers(state);
  const visible = state.units.filter((unit) => unit.row === row && unit.col === col &&
    !unit.dockedOnCarrierId && !unit.transportedByUnitId && isUnitVisibleToPlayers(state, unit, viewers) &&
    !['dock', 'tower', 'mine', 'iceberg', 'flag_bridge'].includes(unit.type));
  return visible.find((unit) => unit.id === pressed) ||
    visible.find((unit) => isEnemyOfViewer(state, unit)) ||
    visible[0] || null;
}

function openPingMenu(row, col, clientX, clientY, element = null) {
  const unit = currentGameState ? getPingUnitAt(currentGameState, row, col, element) : null;
  pingMenuTile = { row, col, unitId: unit?.id || null };
  const head = pingMenu.querySelector('.ping-head') || pingMenu.insertBefore(document.createElement('div'), pingMenu.firstChild);
  head.className = 'ping-head';
  head.textContent = unit ? `On ${describePingUnit(unit)} · follows it` : `On square ${formatBoardCoordinateLabel(row, col)}`;
  pingMenu.classList.remove('hidden');
  const rect = pingMenu.getBoundingClientRect();
  pingMenu.style.left = `${Math.round(Math.min(Math.max(8, clientX - rect.width / 2), window.innerWidth - rect.width - 8))}px`;
  pingMenu.style.top = `${Math.round(Math.min(Math.max(8, clientY - rect.height - 16), window.innerHeight - rect.height - 8))}px`;
}

function closePingMenu() {
  pingMenuTile = null;
  pingMenu.classList.add('hidden');
}

pingMenu.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button) return;
  const tile = pingMenuTile;
  closePingMenu();
  if (button.dataset.ping && tile) sendTeamPing(button.dataset.ping, tile.row, tile.col, tile.unitId);
});

document.addEventListener('pointerdown', (event) => {
  if (pingMenu.classList.contains('hidden')) return;
  if (event.target instanceof Element && pingMenu.contains(event.target)) return;
  closePingMenu();
}, true);

// Long-press a tile (phones) or right-click it (desktop) to ping your team.
let longPress = null;
let suppressNextBoardClick = false;
boardGrid?.addEventListener('pointerdown', (event) => {
  if (!currentGameState || !hasHumanAlly(currentGameState) || event.button > 0) return;
  const tile = event.target instanceof Element ? event.target.closest('.tile[data-tile-row]') : null;
  if (!tile) return;
  const start = { x: event.clientX, y: event.clientY };
  const pressedElement = event.target;
  longPress = {
    start,
    timer: window.setTimeout(() => {
      suppressNextBoardClick = true;
      longPress = null;
      openPingMenu(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol), start.x, start.y, pressedElement);
    }, 520),
  };
});
const cancelLongPress = (event) => {
  if (!longPress) return;
  if (event?.type === 'pointermove' && Math.hypot(event.clientX - longPress.start.x, event.clientY - longPress.start.y) < 10) return;
  window.clearTimeout(longPress.timer);
  longPress = null;
};
['pointerup', 'pointercancel', 'pointermove'].forEach((type) => boardGrid?.addEventListener(type, cancelLongPress));
boardGrid?.addEventListener('click', (event) => {
  if (suppressNextBoardClick) {
    suppressNextBoardClick = false;
    event.stopPropagation();
    event.preventDefault();
  }
}, true);
boardGrid?.addEventListener('contextmenu', (event) => {
  // Never show the phone's own image/link menu on the board.
  event.preventDefault();
  if (!currentGameState || !hasHumanAlly(currentGameState)) return;
  const tile = event.target instanceof Element ? event.target.closest('.tile[data-tile-row]') : null;
  if (!tile) return;
  openPingMenu(Number(tile.dataset.tileRow), Number(tile.dataset.tileCol), event.clientX, event.clientY, event.target);
});

function handleIncomingTeamPing(payload) {
  const state = currentGameState;
  if (!state || !payload || !PING_KINDS[payload.kind]) return;
  if (payload.player === localPlayerNumber) return;
  if (!areOwnersAllied(state, payload.player, localPlayerNumber)) return;
  const unit = payload.unitId ? state.units.find((candidate) => candidate.id === payload.unitId) : null;
  addTeamPing({ kind: payload.kind, row: payload.row, col: payload.col, unitId: unit?.id, player: payload.player });
  showToast(`${currentPlayerNames?.[payload.player] || getTeamName(payload.player)}: ${PING_KINDS[payload.kind].label} (${unit ? describePingUnit(unit) : formatBoardCoordinateLabel(payload.row, payload.col)})`);
  playFeedback('ping', [20, 40, 20]);
}

/* ---------- Killcam ---------- */
let killcamActive = false;

/** Briefly pushes the camera in on a ship as it goes down. */
function playKillcam(row, col) {
  if (!boardGrid || killcamActive || prefersReducedMotion() || boardGrid.classList.contains('board-pinching')) return;
  const tile = boardGrid.querySelector(`.tile[data-tile-row="${row}"][data-tile-col="${col}"]`);
  if (!tile) return;
  killcamActive = true;
  scrollTileIntoView(row, col);
  const gridRect = boardGrid.getBoundingClientRect();
  const tileRect = tile.getBoundingClientRect();
  const originX = tileRect.left - gridRect.left + tileRect.width / 2;
  const originY = tileRect.top - gridRect.top + tileRect.height / 2;
  const zoom = Math.min(2.1, Math.max(1.5, 170 / Math.max(24, tileRect.width)));
  document.body.classList.add('killcam-on');
  const animation = boardGrid.animate([
    { transform: 'scale(1)', transformOrigin: `${originX}px ${originY}px` },
    { transform: `scale(${zoom})`, transformOrigin: `${originX}px ${originY}px`, offset: 0.22 },
    { transform: `scale(${zoom * 1.04})`, transformOrigin: `${originX}px ${originY}px`, offset: 0.78 },
    { transform: 'scale(1)', transformOrigin: `${originX}px ${originY}px` },
  ], { duration: 2300, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
  const finish = () => {
    killcamActive = false;
    document.body.classList.remove('killcam-on');
  };
  animation.addEventListener('finish', finish);
  animation.addEventListener('cancel', finish);
}

/* ---------- Oil slicks that linger ----------
 * A sunk ship leaves dark oil for one full round, a lighter sheen for the
 * next round, and then the water is clear again.
 */
let oilSlicks = [];
let oilSlickGameKey = null;

function getRoundClock(state) {
  return { turn: Number(state.turn) || 0, player: Number(state.activePlayer) || 0 };
}

function compareRoundClock(a, b) {
  return a.turn - b.turn || a.player - b.player;
}

function recordOilSlick(state, row, col) {
  const clock = getRoundClock(state);
  oilSlicks = oilSlicks.filter((slick) => !(slick.row === row && slick.col === col));
  oilSlicks.push({ row, col, ...clock, seed: Math.floor(Math.random() * 4) });
}

function applyOilSlicks(state) {
  if (!boardGrid || !state) return;
  const gameKey = `${currentRoomId || 'local'}`;
  const now = getRoundClock(state);
  if (oilSlickGameKey !== gameKey || oilSlicks.some((slick) => compareRoundClock(now, slick) < 0)) {
    // New game, or the clock went backwards (rematch, undo): start clean.
    oilSlicks = oilSlicks.filter((slick) => oilSlickGameKey === gameKey && compareRoundClock(now, slick) >= 0);
    oilSlickGameKey = gameKey;
  }
  boardGrid.querySelectorAll('.tile-oil').forEach((element) => element.remove());
  const lookup = getBoardTileLookup();
  oilSlicks = oilSlicks.filter((slick) => {
    const darkUntil = { turn: slick.turn + 1, player: slick.player };
    const gone = { turn: slick.turn + 2, player: slick.player };
    if (compareRoundClock(now, gone) >= 0) return false;
    const tile = lookup.get(getTileKey(slick.row, slick.col));
    if (tile) {
      const oil = document.createElement('div');
      oil.className = `tile-oil oil-shape-${slick.seed} ${compareRoundClock(now, darkUntil) < 0 ? 'oil-dark' : 'oil-light'}`;
      oil.setAttribute('aria-hidden', 'true');
      tile.append(oil);
    }
    return true;
  });
}

/* ---------- Ram / prize-crew confirmation ---------- */
const shipActionCard = document.createElement('div');
shipActionCard.className = 'combat-preview ship-action-card hidden';
shipActionCard.setAttribute('role', 'dialog');
document.body.append(shipActionCard);
let pendingShipAction = null;

function describeShip(unit) {
  if (!unit) return '';
  const label = UNIT_LABELS[unit.type] || unit.type;
  const name = NavalExtras.formatShipName(unit);
  return name ? `${name} <small>(${label})</small>` : label;
}

function closeShipActionCard() {
  pendingShipAction = null;
  shipActionCard.classList.add('hidden');
  shipActionCard.classList.remove('cp-armed');
}

function confirmShipAction(action) {
  const state = currentGameState;
  const actor = state?.units.find((unit) => unit.id === action.actorId);
  const target = state?.units.find((unit) => unit.id === action.targetId);
  if (!actor || !target) return;
  if (action.type === 'ram_ship') {
    openRamCard(actor.id, target);
    return;
  }
  pendingShipAction = action;
  let body;
  if (action.type === 'ram_ship') {
    const preview = NavalExtras.previewRam(actor, target, state);
    body = `
      <div class="cp-head"><span class="cp-weapon">Ram</span><strong>${describeShip(actor)} <span class="cp-arrow">→</span> ${describeShip(target)}</strong></div>
      <div class="cp-stats">
        <div><span>Damage</span><b>${preview.escort ? '—' : preview.damage}</b></div>
        <div class="${preview.sinksTarget || preview.escort ? 'good' : ''}"><span>${preview.escort ? 'Escort' : 'Target'}</span><b>${preview.escort ? 'Sinks' : preview.sinksTarget ? 'Sinks' : `${target.hp - preview.damage} HP left`}</b></div>
        <div class="bad"><span>Your ship</span><b>Lost</b></div>
        <div class="muted"><span>Return fire</span><b>—</b></div>
      </div>
      <div class="cp-notes"><span>${preview.escort
        ? `Escort ${describeShip(preview.escort)} throws itself in the way and sinks; the target is untouched.`
        : `Your ship hits with the ${preview.damage} HP it has left, then goes down.`}</span><span>One ram per turn.</span></div>`;
  } else {
    body = `
      <div class="cp-head"><span class="cp-weapon">Prize crew</span><strong>Marines <span class="cp-arrow">→</span> ${describeShip(target)}</strong></div>
      <div class="cp-notes"><span>The crippled ship joins your fleet with 1 HP and can act from next turn.</span><span>The marines become its crew (the marine unit is used up). Anything the enemy had aboard is lost.</span></div>`;
  }
  shipActionCard.innerHTML = `${body}
    <div class="cp-actions">
      <button type="button" class="cp-cancel">Cancel</button>
      <button type="button" class="cp-fire">${action.type === 'ram_ship' ? 'Ram' : 'Board'}</button>
    </div>`;
  shipActionCard.classList.remove('hidden');
  shipActionCard.classList.add('cp-armed');
  // Same placement as the attack card: above the action bar on phones, beside the target otherwise.
  if (window.innerWidth < 700 || isPhoneLandscape()) {
    const dock = getPhoneCardDock();
    shipActionCard.style.width = `${dock.width}px`;
    shipActionCard.style.left = `${Math.round(dock.left)}px`;
    shipActionCard.style.top = `${Math.round(Math.max(8, dock.barTop - shipActionCard.getBoundingClientRect().height - 8))}px`;
  } else {
    shipActionCard.style.width = '';
    const tile = boardGrid?.querySelector(`.tile[data-tile-row="${target.row}"][data-tile-col="${target.col}"]`);
    const rect = tile?.getBoundingClientRect();
    const card = shipActionCard.getBoundingClientRect();
    const left = rect ? Math.min(rect.right + 10, window.innerWidth - card.width - 8) : (window.innerWidth - card.width) / 2;
    const top = rect ? Math.min(Math.max(8, rect.top + rect.height / 2 - card.height / 2), window.innerHeight - card.height - 8) : 80;
    shipActionCard.style.left = `${Math.round(left)}px`;
    shipActionCard.style.top = `${Math.round(top)}px`;
  }
}

shipActionCard.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button) return;
  const action = pendingShipAction;
  closeShipActionCard();
  if (!action || !button.classList.contains('cp-fire')) return;
  if (action.type === 'ram_ship') {
    if (isLocalMode()) applyLocalRam(action.actorId, action.targetId);
    else ensureSocket().emit('ram_ship', { rammerId: action.actorId, targetId: action.targetId });
  } else if (action.type === 'board_ship') {
    if (isLocalMode()) applyLocalBoarding(action.actorId, action.targetId);
    else ensureSocket().emit('board_ship', { marineId: action.actorId, targetId: action.targetId });
  }
});

document.addEventListener('pointerdown', (event) => {
  if (!pendingShipAction) return;
  if (event.target instanceof Element && (shipActionCard.contains(event.target) || event.target.closest('#capture-action-list, #capture-action-button'))) return;
  closeShipActionCard();
}, true);

/* ---------- Service record ---------- */
/* The unit card's status line is one line that shortens with "…": the record went first
   ("★ 1 dmg dealt Ready · rad…"), so the status got cut and the two ran together. The
   status leads now and the record follows it; kills are the marks on the row below
   (renderKillMarks), so the card shows only the damage here. */
function renderServiceRecordTail(unit) {
  if (!unit?.damageDealt) return '';
  return ` · <span class="service-damage">${unit.damageDealt} dmg dealt</span>`;
}

/** Hover titles on the board show each ship's name and record. */
function decorateUnitNames(state) {
  if (!boardGrid) return;
  const byId = new Map(state.units.map((unit) => [unit.id, unit]));
  boardGrid.querySelectorAll('[data-unit-id]').forEach((element) => {
    const unit = byId.get(element.dataset.unitId);
    if (!unit?.name) return;
    const kills = unit.kills ? ` · ${'★'.repeat(Math.min(5, unit.kills))}${unit.kills > 5 ? `×${unit.kills}` : ''}` : '';
    element.title = `${NavalExtras.formatShipName(unit)} (${UNIT_LABELS[unit.type] || unit.type}) · HP ${unit.hp}/${unit.maxHp}${kills}`;
  });
}
