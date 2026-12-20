/*
 * World map armies, played like the Risk app:
 *  - each player's troops in a territory are one army with one counter;
 *  - tap anywhere in a territory to pick it (no hunting for unit icons);
 *  - tap your army, then a highlighted territory to move or attack;
 *  - a count sheet (−/+) decides how many go; deploying works the same way.
 * Rules live in shared/world-map.js; this file is the touch layer.
 */
let selectedArmy = null; // { territoryId, owner }
let armySheet = null; // { kind: 'move' | 'regroup' | 'reinforce' | 'buy', ... }

const isWorldTroopOnLand = (unit, state) => Boolean(state) && WorldMap.isWorldState(state) && WorldMap.isTroopOnLand(unit, state);

function getArmyTroops(state, territoryId, owner) {
  return state.units.filter((unit) => unit.owner === owner && WorldMap.isTroopOnLand(unit, state) &&
    WorldMap.getTerritoryAt(state, unit.row, unit.col) === territoryId);
}

function territoryName(state, territoryId) {
  return state.islands.find((island) => island.territoryId === territoryId)?.territoryName || territoryId;
}

function isMyTurnForArmies(state) {
  return Boolean(state) && canInteract(state) && !state.winner &&
    (state.activePlayer === localPlayerNumber || localControlledPlayerNumbers.includes(state.activePlayer));
}

/** Troops that can go: in the action phase the ready ones, in the build phase (regroup) any; one always stays. */
function getArmyMovers(state, army) {
  const troops = getArmyTroops(state, army.territoryId, army.owner)
    .sort((a, b) => (b.kills || 0) - (a.kills || 0) || (b.type === 'marine_raider') - (a.type === 'marine_raider'));
  if (state.phase === 'build') return troops.slice(0, Math.max(0, troops.length - 1));
  const ready = troops.filter((unit) => !unit.movedThisTurn);
  return ready.length === troops.length ? ready.slice(0, ready.length - 1) : ready;
}

/** The movers that board a ship from the boarding sheet: Marines and Raiders (a SEAL Team boards with its own Board key). */
function getArmyBoarders(state, army) {
  return getArmyMovers(state, army).filter((unit) => unit.type !== 'seal');
}

/** Where this army can go: territory id per highlighted square (plus water squares to board a ship). */
function getArmyTargets(state, army) {
  const targets = new Map();
  const troops = getArmyTroops(state, army.territoryId, army.owner);
  if (!troops.length) return targets;
  const movers = getArmyMovers(state, army);
  if (state.phase === 'build') {
    if (movers.length && WorldMap.canFortifyThisTurn(state, army.owner)) {
      WorldMap.getFortifyCells(movers, state, areOwnersAllied).forEach((cell) => {
        targets.set(getTileKey(cell.row, cell.col), { kind: 'regroup', territoryId: WorldMap.getTerritoryAt(state, cell.row, cell.col) });
      });
    }
    return targets;
  }
  if (state.phase !== 'action') return targets;
  if (movers.length) {
    // Ships next to the territory with room aboard.
    const boarders = getArmyBoarders(state, army);
    if (boarders.length) {
      getValidMovesForUnit(boarders[0], state).forEach(([row, col]) => {
        if (!WorldMap.getTerritoryAt(state, row, col) && getFreeTroopSpace(state, army.owner, row, col) > 0) {
          targets.set(getTileKey(row, col), { kind: 'board', row, col });
        }
      });
    }
    const probe = movers.length === 1 ? movers[0] : movers;
    const moves = movers.length === 1 ? getValidMovesForUnit(probe, state) : getValidMovesForGroup(probe, state);
    moves.forEach(([row, col]) => {
      const territoryId = WorldMap.getTerritoryAt(state, row, col);
      if (!territoryId || territoryId === army.territoryId) return;
      targets.set(getTileKey(row, col), { kind: 'move', territoryId });
    });
    // Every square of a reachable territory counts (the army gathers on one anyway).
    const lookup = WorldMap.getCellTerritoryLookup(state);
    [...new Set([...targets.values()].filter((t) => t.territoryId).map((t) => t.territoryId))].forEach((territoryId) => {
      (lookup.cellsById.get(territoryId) || []).forEach((cell) => {
        const key = getTileKey(cell.row, cell.col);
        if (!targets.has(key)) targets.set(key, { kind: 'move', territoryId });
      });
    });
  }
  // Risk battles against neighbouring enemy armies the side can see (in fog a hidden army is not lit: the
  // counter isn't drawn either, and the computer plays from the same view).
  const lead = troops[0];
  state.units.forEach((enemy) => {
    if (!WorldMap.isTroopOnLand(enemy, state) || areOwnersAllied(state, enemy.owner, army.owner)) return;
    if (!isUnitVisibleToOwner(state, army.owner, enemy)) return;
    if (!WorldMap.isRiskBattle(lead, enemy, state) || !WorldMap.canRiskAttack(state, lead, enemy, areOwnersAllied)) return;
    const territoryId = WorldMap.getTerritoryAt(state, enemy.row, enemy.col);
    const lookup = WorldMap.getCellTerritoryLookup(state);
    (lookup.cellsById.get(territoryId) || []).forEach((cell) => {
      targets.set(getTileKey(cell.row, cell.col), { kind: 'attack', territoryId, defenderId: enemy.id });
    });
  });
  return targets;
}

/* ---------- Ships and troops ---------- */
/** Troops aboard this ship that can still land, per territory they can reach. */
function getLandingPlan(state, ship) {
  const plan = new Map();
  if (!ship || state.phase !== 'action' || !WorldMap.isWorldState(state)) return plan;
  state.units.forEach((unit) => {
    if (unit.transportedByUnitId !== ship.id || !WorldMap.isFootTroop(unit) || unit.movedThisTurn) return;
    const seen = new Set();
    getValidMovesForUnit(unit, state).forEach(([row, col]) => {
      // The square it rides on (a helicopter over land) is not a landing: both engines treat that move as nothing.
      if (row === unit.row && col === unit.col) return;
      const territoryId = WorldMap.getTerritoryAt(state, row, col);
      if (!territoryId || seen.has(territoryId)) return;
      seen.add(territoryId);
      if (!plan.has(territoryId)) plan.set(territoryId, []);
      plan.get(territoryId).push(unit);
    });
  });
  return plan;
}

/** Enemy armies the troops aboard this ship could storm, by territory. */
function getAssaultTargets(state, ship) {
  const targets = new Map();
  if (!ship || state.phase !== 'action' || !WorldMap.isWorldState(state)) return targets;
  const aboard = state.units.find((unit) => unit.transportedByUnitId === ship.id && WorldMap.isFootTroop(unit));
  if (!aboard) return targets;
  state.units.forEach((enemy) => {
    if (!WorldMap.isTroopOnLand(enemy, state) || areOwnersAllied(state, enemy.owner, ship.owner)) return;
    if (!isUnitVisibleToOwner(state, ship.owner, enemy)) return; // fog: only armies the side can see
    if (!WorldMap.isRiskBattle(aboard, enemy, state) || !WorldMap.canRiskAttack(state, aboard, enemy, areOwnersAllied)) return;
    const territoryId = WorldMap.getTerritoryAt(state, enemy.row, enemy.col);
    if (!targets.has(territoryId)) targets.set(territoryId, enemy);
  });
  return targets;
}

/** Room left for troops on the transports at a square. */
function getFreeTroopSpace(state, owner, row, col) {
  return getTileUnits(state, row, col)
    .filter((unit) => unit.owner === owner && canUnitTransportMarine(unit) && !isSubmergedSubmarine(unit))
    .reduce((sum, ship) => sum + Math.max(0, (ship.type === 'swcc' ? 1 : getMarineCapacity(ship)) - getTransportedMarinesForUnit(state, ship.id).length), 0);
}

function getLandCellFor(state, unit, territoryId) {
  const preferred = WorldMap.getTroopCell(state, territoryId, unit.owner, areOwnersAllied);
  const legal = getValidMovesForUnit(unit, state).filter(([row, col]) => (row !== unit.row || col !== unit.col) &&
    WorldMap.getTerritoryAt(state, row, col) === territoryId);
  return pickTroopCell(state, [unit], legal, preferred);
}

/**
 * The square troops sent into a territory go to: the army's own square when it can, and never, if
 * another will do, one where a friendly helicopter or transport waits, since a lone Marine moved
 * there climbs aboard instead of standing on the land it was sent to hold.
 */
function pickTroopCell(state, group, legal, preferred) {
  const staysAshore = ([r, c]) => group.length !== 1 || !getAvailableFriendlyTransportForMarine(state, group[0], r, c);
  const isPreferred = ([r, c]) => preferred && r === preferred.row && c === preferred.col;
  return legal.find((cell) => isPreferred(cell) && staysAshore(cell)) || legal.find(staysAshore) ||
    legal.find(isPreferred) || legal[0] || null;
}

/** Moves troops one at a time (each landing/boarding is its own legal move). */
function sendTroopMoves(moves) {
  // The whole batch undoes as one step: every move after the first keeps the first snapshot.
  let sent = 0;
  if (isLocalMode()) {
    moves.forEach((build) => {
      const payload = build(currentGameState);
      if (payload) applyLocalMove(sent++ > 0 ? { ...payload, keepUndo: true } : payload);
    });
  } else {
    const snapshot = currentGameState;
    moves.forEach((build) => {
      const payload = build(snapshot);
      if (payload) ensureSocket().emit('move_unit', sent++ > 0 ? { ...payload, keepUndo: true } : payload);
    });
  }
}

/** Keeps the army selection in step with the selected unit, and adds its targets to the board highlights. */
function decorateArmySelection(state, model) {
  if (!state || !WorldMap.isWorldState(state)) {
    selectedArmy = null;
    return model;
  }
  const selected = model.selectedUnit || getSelectedUnit(state);
  // A plane or ship: any enemy army it can hit lights up as a whole territory.
  if (selected && isOwnUnit(selected) && !WorldMap.isFootTroop(selected)) {
    const lookupForStrike = WorldMap.getCellTerritoryLookup(state);
    state.units.forEach((enemy) => {
      if (!model.attackableTargetIds.has(enemy.id) || !WorldMap.isTroopOnLand(enemy, state)) return;
      const territoryId = WorldMap.getTerritoryAt(state, enemy.row, enemy.col);
      (lookupForStrike.cellsById.get(territoryId) || []).forEach((cell) => {
        const key = getTileKey(cell.row, cell.col);
        model.attackableTileKeys.add(key);
        model.validMoveKeys.delete(key);
      });
    });
  }
  // A ship carrying troops: the territories they can land on light up too,
  // and enemy armies on the shore they can storm show red.
  if (selected && isOwnUnit(selected) && !WorldMap.isFootTroop(selected)) {
    const assaults = getAssaultTargets(state, selected);
    const lookupForAssault = WorldMap.getCellTerritoryLookup(state);
    assaults.forEach((defender, territoryId) => {
      (lookupForAssault.cellsById.get(territoryId) || []).forEach((cell) => {
        const key = getTileKey(cell.row, cell.col);
        model.attackableTileKeys.add(key);
        model.validMoveKeys.delete(key);
      });
      model.attackableTargetIds.add(defender.id);
    });
    const landing = getLandingPlan(state, selected);
    assaults.forEach((_, territoryId) => landing.delete(territoryId));
    if (landing.size) {
      const lookup = WorldMap.getCellTerritoryLookup(state);
      model.landingTargets = new Map();
      landing.forEach((units, territoryId) => {
        (lookup.cellsById.get(territoryId) || []).forEach((cell) => {
          const key = getTileKey(cell.row, cell.col);
          model.validMoveKeys.add(key);
          model.landingTargets.set(key, territoryId);
        });
      });
    }
  }
  if (selected && isOwnUnit(selected) && isWorldTroopOnLand(selected, state)) {
    selectedArmy = { territoryId: WorldMap.getTerritoryAt(state, selected.row, selected.col), owner: selected.owner };
  } else {
    selectedArmy = null;
    return model;
  }
  const targets = getArmyTargets(state, selectedArmy);
  model.validMoveKeys = new Set();
  targets.forEach((target, key) => {
    if (target.kind === 'attack') {
      model.attackableTileKeys.add(key);
      model.attackableTargetIds.add(target.defenderId);
    } else {
      model.validMoveKeys.add(key);
    }
  });
  model.armyTargets = targets;
  return model;
}

const getSelectionModelBase = getSelectionModel;
getSelectionModel = function getSelectionModelWithArmies(state) {
  return decorateArmySelection(state, getSelectionModelBase(state));
};

function selectArmy(state, territoryId, owner) {
  const troops = getArmyTroops(state, territoryId, owner);
  if (!troops.length) return;
  closeArmySheet();
  hideCombatPreview();
  armedAttackTargetId = null;
  selectedConvoyUnitIds = null;
  pendingSpecialWeaponAction = null;
  const lead = troops.find((unit) => !unit.movedThisTurn) || troops[0];
  selectedUnitId = lead.id;
  focusedTile = { row: lead.row, col: lead.col };
  renderGame(state);
  const targets = getArmyTargets(state, { territoryId, owner });
  if (!targets.size) {
    showToast(state.phase === 'build'
      ? (WorldMap.canFortifyThisTurn(state, owner) ? `${territoryName(state, territoryId)}: one troop has to stay, and no land you hold connects to it.` : 'You have already regrouped this turn.')
      : troops.length === 1 ? `${territoryName(state, territoryId)} has one troop: it has to stay and hold it.` : 'These troops have already moved this turn.');
  }
}

/* ---------- Count sheet (move / regroup / deploy / raise) ---------- */
// Anything that hides the attack card also drops a count sheet that was using it.
const hideCombatPreviewBase = hideCombatPreview;
hideCombatPreview = function hideCombatPreviewAndSheet() {
  armySheet = null;
  combatPreviewCard.classList.remove('army-sheet');
  hideCombatPreviewBase();
};

function closeArmySheet() {
  if (!armySheet) return;
  armySheet = null;
  combatPreviewCard.classList.add('hidden');
  combatPreviewCard.classList.remove('army-sheet');
}

function renderArmySheet() {
  const state = currentGameState;
  if (!armySheet || !state) return;
  const sheet = armySheet;
  const titles = {
    move: `Move to ${territoryName(state, sheet.to)}`,
    regroup: `Regroup to ${territoryName(state, sheet.to)}`,
    reinforce: `Deploy to ${territoryName(state, sheet.to)}`,
    buy: `Raise Marines in ${territoryName(state, sheet.to)}`,
    land: `Land on ${territoryName(state, sheet.to)}`,
    board: 'Board the ship',
  };
  const staying = (sheet.total || 0) - sheet.count;
  const ship = sheet.shipId ? state.units.find((unit) => unit.id === sheet.shipId) : null;
  const subtitle = sheet.kind === 'land'
    ? `From ${UNIT_LABELS[ship?.type] || 'the ship'} · ${sheet.max} aboard can land`
    : sheet.kind === 'board'
      ? `From ${territoryName(state, sheet.from)} · ${staying} stay${staying === 1 ? 's' : ''} behind · room for ${sheet.max}`
      : sheet.kind === 'move' || sheet.kind === 'regroup'
    ? `From ${territoryName(state, sheet.from)} · ${staying} stay${staying === 1 ? 's' : ''} behind`
    : sheet.kind === 'reinforce'
      ? `${sheet.max} Marine${sheet.max === 1 ? '' : 's'} waiting to deploy`
      : `${sheet.cost} each · you have ${sheet.bank}`;
  const verb = { move: 'Move', regroup: 'Regroup', reinforce: 'Deploy', buy: 'Raise', land: 'Land', board: 'Board' }[sheet.kind];
  combatPreviewCard.innerHTML = `
    <div class="cp-head">
      <span class="cp-weapon">${sheet.kind === 'buy' ? 'Build phase' : sheet.kind === 'regroup' ? 'End of turn' : sheet.kind === 'land' ? 'Amphibious landing' : 'Troops'}</span>
      <strong>${titles[sheet.kind]}</strong>
    </div>
    <div class="army-sub">${subtitle}</div>
    <div class="army-stepper" role="group" aria-label="How many">
      <button type="button" data-army-step="-1" ${sheet.count <= 1 ? 'disabled' : ''} aria-label="Fewer">−</button>
      <output>${sheet.count}</output>
      <button type="button" data-army-step="1" ${sheet.count >= sheet.max ? 'disabled' : ''} aria-label="More">+</button>
      <button type="button" class="army-max" data-army-max="1" ${sheet.count >= sheet.max ? 'disabled' : ''}>All ${sheet.max}</button>
    </div>
    ${sheet.harbor ? `<button type="button" class="army-harbor" data-army-harbor="1">Build harbor here instead · 2</button>` : ''}
    <div class="cp-actions">
      <button type="button" class="cp-cancel" data-army-cancel="1">Cancel</button>
      <button type="button" class="cp-fire army-go" data-army-go="1">${verb} ${sheet.count}${sheet.kind === 'buy' ? ` (${sheet.count * sheet.cost})` : ''}</button>
    </div>`;
  combatPreviewCard.classList.add('cp-armed', 'army-sheet');
  combatPreviewCard.classList.remove('hidden', 'cp-has-volley');
  combatPreviewTargetId = null;
  const lookup = WorldMap.getCellTerritoryLookup(state);
  const cell = sheet.to ? (lookup.cellsById.get(sheet.to) || [])[0] : { row: sheet.row, col: sheet.col };
  positionCombatPreview(cell ? { row: cell.row, col: cell.col } : { row: 0, col: 0 });
}

function openArmySheet(sheet) {
  hideCombatPreview();
  armedAttackTargetId = null;
  armySheet = { ...sheet, count: Math.max(1, Math.min(sheet.max, sheet.count ?? sheet.max)) };
  renderArmySheet();
}

function executeArmySheet() {
  const state = currentGameState;
  const sheet = armySheet;
  if (!state || !sheet) return;
  closeArmySheet();
  const count = sheet.count;
  if (sheet.kind === 'reinforce') {
    const cell = WorldMap.getTroopCell(state, sheet.to, state.activePlayer, areOwnersAllied);
    placingReinforcements = (state.players[state.activePlayer].reinforcements || 0) - count > 0;
    if (isLocalMode()) applyLocalPlaceReinforcement(cell.row, cell.col, count);
    else ensureSocket().emit('place_reinforcement', { row: cell.row, col: cell.col, count });
    return;
  }
  if (sheet.kind === 'buy') {
    const cell = WorldMap.getTroopCell(state, sheet.to, state.activePlayer, areOwnersAllied);
    pendingBuildPlacementUnitType = null;
    for (let index = 0; index < count; index += 1) {
      if (isLocalMode()) applyLocalBuildUnit('marine', cell.row, cell.col);
      else ensureSocket().emit('build_unit', { unitType: 'marine', atRow: cell.row, atCol: cell.col });
    }
    selectedUnitId = null;
    if (isLocalMode()) renderGame(currentGameState);
    return;
  }
  if (sheet.kind === 'land') {
    const ship = state.units.find((unit) => unit.id === sheet.shipId);
    const units = (getLandingPlan(state, ship).get(sheet.to) || []).slice(0, count).map((unit) => unit.id);
    selectedUnitId = null;
    if (ship) {
      // Ghost counter from the ship's square onto the shore.
      const shipTile = boardGrid.querySelector(`.tile[data-tile-row="${ship.row}"][data-tile-col="${ship.col}"]`);
      const lookup = WorldMap.getCellTerritoryLookup(state);
      if (shipTile && lookup) slideArmyFromTile(state, shipTile, sheet.to, units.length);
    }
    sendTroopMoves(units.map((id) => (current) => {
      const unit = current.units.find((candidate) => candidate.id === id);
      const cell = unit && getLandCellFor(current, unit, sheet.to);
      return cell ? { unitId: id, toRow: cell[0], toCol: cell[1] } : null;
    }));
    return;
  }
  if (sheet.kind === 'board') {
    const units = getArmyBoarders(state, { territoryId: sheet.from, owner: state.activePlayer }).slice(0, count).map((unit) => unit.id);
    selectedUnitId = null;
    sendTroopMoves(units.map((id) => () => ({ unitId: id, toRow: sheet.row, toCol: sheet.col })));
    return;
  }
  const army = { territoryId: sheet.from, owner: state.activePlayer };
  const group = getArmyMovers(state, army).slice(0, count);
  if (!group.length) return;
  if (sheet.kind === 'regroup') {
    const cells = WorldMap.getFortifyCells(group, state, areOwnersAllied).filter((cell) => WorldMap.getTerritoryAt(state, cell.row, cell.col) === sheet.to);
    if (!cells.length) return showToast('Those troops cannot regroup there.');
    selectedUnitId = null;
    fortifyTroopsTo(group, cells[0].row, cells[0].col);
    return;
  }
  const moves = group.length === 1 ? getValidMovesForUnit(group[0], state) : getValidMovesForGroup(group, state);
  const preferred = WorldMap.getTroopCell(state, sheet.to, state.activePlayer, areOwnersAllied);
  const legal = moves.filter(([row, col]) => WorldMap.getTerritoryAt(state, row, col) === sheet.to);
  const [row, col] = pickTroopCell(state, group, legal, preferred) || [];
  if (typeof row !== 'number') return showToast('Those troops cannot reach it.');
  selectedUnitId = null;
  const payload = group.length === 1
    ? { unitId: group[0].id, toRow: row, toCol: col }
    : { unitIds: group.map((unit) => unit.id), toRow: row, toCol: col };
  slideArmyToken(state, sheet.from, sheet.to, count);
  armyToFollow = { territoryId: sheet.to, owner: state.activePlayer, turn: state.turn };
  if (isLocalMode()) applyLocalMove(payload);
  else ensureSocket().emit('move_unit', payload);
}

/* After taking enemy land the army is fresh: keep it picked up so it can push on. */
let armyToFollow = null;
function followArmy(state) {
  if (!armyToFollow || !state || state.turn !== armyToFollow.turn || state.phase !== 'action') {
    armyToFollow = null;
    return;
  }
  const { territoryId, owner } = armyToFollow;
  const troops = getArmyTroops(state, territoryId, owner);
  if (!troops.length) return; // the move may not have arrived yet (online)
  armyToFollow = null;
  if (troops.some((unit) => unit.blitzTurn === state.turn && !unit.movedThisTurn) && getArmyTargets(state, { territoryId, owner }).size) {
    window.setTimeout(() => selectArmy(currentGameState, territoryId, owner), 0);
  }
}

function slideArmyFromTile(state, fromTile, toTerritory, count) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const toCell = WorldMap.getTroopCell(state, toTerritory, state.activePlayer, areOwnersAllied);
  const toTile = toCell && boardGrid.querySelector(`.tile[data-tile-row="${toCell.row}"][data-tile-col="${toCell.col}"]`);
  if (!toTile) return;
  const a = fromTile.getBoundingClientRect();
  const b = toTile.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = `army-token army-ghost ${getTeamClass(state.activePlayer)}`;
  ghost.textContent = String(count);
  ghost.style.cssText = `position:fixed;left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px;--tile-size:${a.width}px;z-index:50;pointer-events:none;transition:left .38s cubic-bezier(.3,.7,.2,1),top .38s cubic-bezier(.3,.7,.2,1),opacity .2s .3s;`;
  document.body.append(ghost);
  requestAnimationFrame(() => {
    ghost.style.left = `${b.left + b.width / 2}px`;
    ghost.style.top = `${b.top + b.height / 2}px`;
    ghost.style.opacity = '0';
  });
  window.setTimeout(() => ghost.remove(), 650);
}

/** A counter slides from one territory to the other while the move resolves. */
function slideArmyToken(state, fromTerritory, toTerritory, count) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const fromCell = fromTerritory === 'sea' ? null : WorldMap.getTroopCell(state, fromTerritory, state.activePlayer, areOwnersAllied);
  const toCell = WorldMap.getTroopCell(state, toTerritory, state.activePlayer, areOwnersAllied);
  const tileAt = (cell) => cell && boardGrid.querySelector(`.tile[data-tile-row="${cell.row}"][data-tile-col="${cell.col}"]`);
  const fromTile = tileAt(fromCell);
  const toTile = tileAt(toCell);
  if (!fromTile || !toTile) return;
  const a = fromTile.getBoundingClientRect();
  const b = toTile.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = `army-token army-ghost ${getTeamClass(state.activePlayer)}`;
  ghost.textContent = String(count);
  ghost.style.cssText = `position:fixed;left:${a.left + a.width / 2}px;top:${a.top + a.height / 2}px;--tile-size:${a.width}px;z-index:50;pointer-events:none;transition:left .38s cubic-bezier(.3,.7,.2,1),top .38s cubic-bezier(.3,.7,.2,1),opacity .2s .3s;`;
  document.body.append(ghost);
  requestAnimationFrame(() => {
    ghost.style.left = `${b.left + b.width / 2}px`;
    ghost.style.top = `${b.top + b.height / 2}px`;
    ghost.style.opacity = '0';
  });
  window.setTimeout(() => ghost.remove(), 650);
}

combatPreviewCard.addEventListener('click', (event) => {
  if (!armySheet) return;
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button) return;
  event.stopImmediatePropagation();
  if (button.dataset.armyStep) {
    armySheet.count = Math.max(1, Math.min(armySheet.max, armySheet.count + Number(button.dataset.armyStep)));
    renderArmySheet();
  } else if (button.dataset.armyMax) {
    armySheet.count = armySheet.max;
    renderArmySheet();
  } else if (button.dataset.armyHarbor) {
    const harbor = armySheet.harbor;
    closeArmySheet();
    if (harbor) captureSelectedIsland(harbor.row, harbor.col);
  } else if (button.dataset.armyCancel) {
    closeArmySheet();
  } else if (button.dataset.armyGo) {
    executeArmySheet();
  }
}, true);

/* ---------- Territory taps ---------- */
function getPlaceableTerritories(state) {
  return new Set(WorldMap.getReinforcementCells(state, state.activePlayer, areOwnersAllied)
    .map((cell) => WorldMap.getTerritoryAt(state, cell.row, cell.col)));
}

/** Returns true when the tap was a world-map troop action (and nothing else should handle it). */
/**
 * With a non-troop unit (or a convoy) selected, tapping the board moves it there or
 * attacks what is there. A territory tap counts for its nearest square the unit can reach.
 */
function moveOrStrikeWithSelection(state, row, col, territoryId) {
  if (state.phase !== 'action') return false;
  const selected = getSelectedUnit(state);
  const convoy = typeof getSelectedConvoyUnits === 'function' ? getSelectedConvoyUnits(state) : null;
  if (convoy?.length) {
    if (convoy.some((unit) => !isOwnUnit(unit))) return false;
  } else if (!selected || !isOwnUnit(selected) || WorldMap.isFootTroop(selected)) {
    return false;
  }
  const model = getSelectionModel(state);
  // Something to hit right on this square (an enemy ship or aircraft) comes first.
  const target = getTileUnits(state, row, col).find((unit) => model.attackableTargetIds.has(unit.id));
  if (target) {
    handleUnitClick(target);
    return true;
  }
  if (model.validMoveKeys.has(getTileKey(row, col))) {
    handleTileClick(row, col);
    return true;
  }
  if (!territoryId) return false;
  const cells = WorldMap.getCellTerritoryLookup(state)?.cellsById.get(territoryId) || [];
  const reachable = cells
    .filter((cell) => model.validMoveKeys.has(getTileKey(cell.row, cell.col)))
    .sort((a, b) => (Math.abs(a.row - row) + Math.abs(a.col - col)) - (Math.abs(b.row - row) + Math.abs(b.col - col)));
  if (reachable.length) {
    handleTileClick(reachable[0].row, reachable[0].col);
    return true;
  }
  return false;
}

function handleWorldTerritoryTap(state, row, col, fromToken) {
  if (!isMyTurnForArmies(state)) return false;
  const territoryId = WorldMap.getTerritoryAt(state, row, col);
  const player = state.activePlayer;

  // Deploying continent Marines: any square of a territory you hold.
  if (isPlacingReinforcements(state)) {
    if (territoryId && getPlaceableTerritories(state).has(territoryId)) {
      const max = state.players[player].reinforcements || 0;
      openArmySheet({ kind: 'reinforce', to: territoryId, max, count: max });
      return true;
    }
    return false;
  }

  // Raising bought Marines on your land.
  if (pendingBuildPlacementUnitType === 'marine' && state.phase === 'build') {
    if (territoryId && getPlaceableTerritories(state).has(territoryId)) {
      const cost = currentUnitRules?.marine?.cost ?? 1;
      const bank = state.players[player].bank || 0;
      const max = Math.max(1, Math.floor(bank / cost));
      openArmySheet({ kind: 'buy', to: territoryId, max, count: 1, cost, bank });
      return true;
    }
    return false;
  }

  if (armedAttackTargetId) return false; // the battle card is waiting for a confirm tap

  // Dropping Marine Raiders: tap anywhere in a territory; they land on a free square there.
  if (pendingBuildPlacementUnitType === 'marine_raider' && state.phase === 'build') {
    if (!territoryId) return false;
    const drops = getMarineRaiderDeploymentTiles(state, player);
    const here = drops.find((tile) => tile.row === row && tile.col === col) ||
      drops.find((tile) => WorldMap.getTerritoryAt(state, tile.row, tile.col) === territoryId);
    if (here) handleTileClick(here.row, here.col);
    else showToast('Raiders can\'t drop there.');
    return true;
  }

  // A ship carrying troops is selected: tap a red shore to storm it, a lit one to land.
  const selectedShip = getSelectedUnit(state);
  if (selectedShip && isOwnUnit(selectedShip) && !WorldMap.isFootTroop(selectedShip) && territoryId) {
    const assault = getAssaultTargets(state, selectedShip).get(territoryId);
    if (assault) {
      handleUnitClick(assault);
      return true;
    }
    // A plane or ship that can hit the enemy army there: attack it (anywhere in the territory).
    const model = getSelectionModel(state);
    const struck = state.units.find((unit) => model.attackableTargetIds.has(unit.id) && WorldMap.isTroopOnLand(unit, state) &&
      WorldMap.getTerritoryAt(state, unit.row, unit.col) === territoryId);
    if (struck) {
      handleUnitClick(struck);
      return true;
    }
    // An assault ship beside a territory it can claim can build a harbor there (the
    // same as "Build harbor" in its console), as a tap on the island does elsewhere.
    const harborSite = selectedShip.type === 'amphibious' && state.phase === 'action'
      ? getCapturableIslandsForUnit(selectedShip, state)
        .find((island) => island.territoryId === territoryId || islandContainsCell(island, row, col))
      : null;
    const landing = getLandingPlan(state, selectedShip);
    if (landing.has(territoryId)) {
      // Troops aboard: the landing sheet, with the harbor offered beside it.
      const max = landing.get(territoryId).length;
      openArmySheet({ kind: 'land', shipId: selectedShip.id, to: territoryId, max, count: max,
        harbor: harborSite ? { row: harborSite.row, col: harborSite.col } : null });
      return true;
    }
    if (harborSite) {
      captureSelectedIsland(harborSite.row, harborSite.col);
      return true;
    }
  }

  // A plane, ship or convoy is selected: a tap means "go there" or "hit that",
  // even on a territory where your own troops stand.
  if (moveOrStrikeWithSelection(state, row, col, territoryId)) return true;

  // The army picked up is kept by the last redraw; between a sent move and the next redraw
  // (online, until the server answers) it can be stale, so read it afresh first.
  if (selectedArmy) getSelectionModel(state);
  if (selectedArmy) {
    // Something the army can shoot on this very square (an enemy plane overhead) comes first.
    const modelHere = getSelectionModel(state);
    const shootHere = getTileUnits(state, row, col).find((unit) => modelHere.attackableTargetIds.has(unit.id) && !WorldMap.isTroopOnLand(unit, state));
    if (shootHere) {
      handleUnitClick(shootHere);
      return true;
    }
    const target = modelHere.armyTargets?.get(getTileKey(row, col));
    if (target?.kind === 'move' || target?.kind === 'regroup') {
      const movers = getArmyMovers(state, selectedArmy);
      const troops = getArmyTroops(state, selectedArmy.territoryId, selectedArmy.owner);
      openArmySheet({
        kind: target.kind, from: selectedArmy.territoryId, to: target.territoryId,
        max: movers.length, count: movers.length, total: troops.length,
      });
      return true;
    }
    if (target?.kind === 'board') {
      const movers = getArmyBoarders(state, selectedArmy);
      const space = getFreeTroopSpace(state, selectedArmy.owner, row, col);
      const max = Math.min(movers.length, space);
      if (max < 1) {
        showToast('No room aboard.');
        return true;
      }
      const troops = getArmyTroops(state, selectedArmy.territoryId, selectedArmy.owner);
      openArmySheet({ kind: 'board', from: selectedArmy.territoryId, row, col, max, count: max, total: troops.length });
      return true;
    }
    if (target?.kind === 'attack') {
      const defender = state.units.find((unit) => unit.id === target.defenderId);
      if (defender) handleUnitClick(defender);
      return true;
    }
    // Enemy aircraft (or anything else the army can shoot) on the tapped square or territory.
    const model = getSelectionModel(state);
    const shootable = getTileUnits(state, row, col).find((unit) => model.attackableTargetIds.has(unit.id) && !WorldMap.isTroopOnLand(unit, state)) ||
      (territoryId && state.units.find((unit) => model.attackableTargetIds.has(unit.id) && !WorldMap.isTroopOnLand(unit, state) &&
        WorldMap.getTerritoryAt(state, unit.row, unit.col) === territoryId));
    if (shootable) {
      handleUnitClick(shootable);
      return true;
    }
    if (territoryId === selectedArmy.territoryId) {
      closeArmySheet();
      selectedUnitId = null;
      renderGame(state);
      return true;
    }
  }

  if (armySheet) closeArmySheet();

  // Picking up one of your armies.
  if (territoryId && (state.phase === 'action' || state.phase === 'build') && getArmyTroops(state, territoryId, player).length) {
    const ownOthersHere = getTileUnits(state, row, col).some((unit) => unit.owner === player && !WorldMap.isFootTroop(unit) && !getUnitRule(unit).isStructure);
    if (fromToken || !ownOthersHere) {
      selectArmy(state, territoryId, player);
      return true;
    }
  }

  // Tapping an enemy army with nothing picked up: your aircraft and ships in range
  // strike first; if none can, your biggest army next door attacks.
  if (territoryId && state.phase === 'action' && !getSelectedUnit(state)) {
    const defender = state.units.find((unit) => WorldMap.isTroopOnLand(unit, state) &&
      WorldMap.getTerritoryAt(state, unit.row, unit.col) === territoryId && !areOwnersAllied(state, unit.owner, player) &&
      isUnitVisibleToOwner(state, player, unit));
    if (defender && (countNormalAttackers(state, defender) > 0 || getBestRiskArmyLead(state, defender))) {
      riskPreferredTargetId = null;
      riskSuppressedTargetId = null;
      handleUnitClick(defender);
      return true;
    }
  }
  if (selectedArmy) {
    selectedUnitId = null;
    renderGame(state);
    return true;
  }
  return false;
}

boardGrid?.addEventListener('click', (event) => {
  const state = currentGameState;
  if (!state || !WorldMap.isWorldState(state)) return;
  const element = event.target instanceof Element ? event.target : null;
  const tile = element?.closest('.tile[data-tile-row]');
  if (!tile) return;
  const fromToken = Boolean(element.closest('.army-token'));
  if (handleWorldTerritoryTap(state, Number(tile.dataset.tileRow), Number(tile.dataset.tileCol), fromToken)) {
    event.stopPropagation();
    event.preventDefault();
  }
}, true);

/* "Land Marines" button for a selected ship with troops aboard. */
const landTroopsButton = document.getElementById('land-troops-button');
function syncLandTroopsButton(state) {
  if (!landTroopsButton) return;
  const ship = state && isMyTurnForArmies(state) ? getSelectedUnit(state) : null;
  const plan = ship && isOwnUnit(ship) && !WorldMap.isFootTroop(ship) ? getLandingPlan(state, ship) : new Map();
  const aboard = new Set();
  plan.forEach((units) => units.forEach((unit) => aboard.add(unit.id)));
  landTroopsButton.classList.toggle('hidden', aboard.size === 0);
  landTroopsButton.textContent = `Land Marines · ${aboard.size}`;
}

landTroopsButton?.addEventListener('click', () => {
  const state = currentGameState;
  const ship = state && getSelectedUnit(state);
  const plan = ship ? getLandingPlan(state, ship) : new Map();
  if (plan.size === 1) {
    const [[territoryId, units]] = [...plan.entries()];
    openArmySheet({ kind: 'land', shipId: ship.id, to: territoryId, max: units.length, count: units.length });
  } else if (plan.size > 1) {
    showToast('Tap a lit territory to land them there.');
  }
});

/* ---------- Territory-shaped highlights ---------- */
/**
 * The square-by-square highlights don't fit Risk-shaped land, so on the
 * world map whole territories light up instead: where the selected army is,
 * where it can go, what it can attack, where Marines can be placed.
 */
function createWorldHighlightLayer(state, metrics, model) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'wm-highlight-layer');
  svg.setAttribute('viewBox', `0 0 ${state.grid.length} ${state.grid.length}`);
  const padding = metrics?.padding ?? 6;
  const tile = metrics?.tileSize ?? currentBoardTileSize ?? 40;
  const gap = metrics?.gap ?? 0;
  const size = (state.grid.length * tile) + ((state.grid.length - 1) * gap);
  svg.style.cssText = `left:${padding}px;top:${padding}px;width:${size}px;height:${size}px;`;
  if (!model || !canInteract(state)) return svg;
  const kinds = new Map();
  const mark = (keys, kind) => keys?.forEach((key) => {
    const [row, col] = key.split(',').map(Number);
    const territoryId = WorldMap.getTerritoryAt(state, row, col);
    if (territoryId && !kinds.has(territoryId)) kinds.set(territoryId, kind);
  });
  if (selectedArmy) kinds.set(selectedArmy.territoryId, 'source');
  const selected = getSelectedUnit(state);
  if (selected && !selectedArmy) {
    const here = WorldMap.getTerritoryAt(state, selected.row, selected.col);
    if (here) kinds.set(here, 'source');
  }
  mark(model.attackableTileKeys, 'attack');
  if (isPlacingReinforcements(state) || pendingBuildPlacementUnitType === 'marine' || pendingBuildPlacementUnitType === 'marine_raider') mark(model.specialActionTileKeys, 'place');
  mark(model.validMoveKeys, model.landingTargets ? 'land' : 'move');
  kinds.forEach((kind, territoryId) => {
    const art = WorldMap.getTerritoryArt(territoryId);
    if (!art?.path) return;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', art.path);
    path.setAttribute('class', `wm-hl wm-hl-${kind}`);
    svg.append(path);
  });
  return svg;
}

/* ---------- Army counters ---------- */
/** One counter per army on its square, in the player's colour (instead of a pile of Marine icons). */
function renderArmyTokens(state, tile, row, col, tileUnits, viewerPlayers, selectionModel) {
  const armies = new Map();
  tileUnits.forEach((unit) => {
    if (!WorldMap.isTroopOnLand(unit, state) || !isUnitVisibleToPlayers(state, unit, viewerPlayers)) return;
    if (!armies.has(unit.owner)) armies.set(unit.owner, []);
    armies.get(unit.owner).push(unit);
  });
  let index = 0;
  armies.forEach((troops, owner) => {
    const token = document.createElement('button');
    token.type = 'button';
    token.className = `army-token ${getTeamClass(owner)}`;
    if (index > 0) token.classList.add('army-token-second');
    index += 1;
    const territoryId = WorldMap.getTerritoryAt(state, row, col);
    if (selectedArmy && selectedArmy.owner === owner && selectedArmy.territoryId === territoryId) token.classList.add('selected');
    if (troops.some((unit) => selectionModel.attackableTargetIds.has(unit.id))) token.classList.add('attackable');
    const myTurn = owner === state.activePlayer && isMyTurnForArmies(state) && state.phase === 'action';
    if (myTurn && troops.some((unit) => !unit.movedThisTurn) && troops.length > 1) token.classList.add('ready');
    if (troops.some((unit) => (unit.kills || 0) >= 3)) token.classList.add('veteran');
    token.textContent = String(troops.length);
    token.setAttribute('aria-label', `${getTeamName(owner)} army: ${troops.length} troop${troops.length === 1 ? '' : 's'} in ${territoryName(state, territoryId)}`);
    tile.append(token);
  });
}
