/*
 * World map, Risk rules on the client: placing continent-bonus Marines and
 * marching a territory's troops together. The rules themselves live in
 * shared/world-map.js so the server and local games agree.
 */
const placeReinforcementsButton = document.getElementById('place-reinforcements-button');
let placingReinforcements = false;
let reinforcementToastTurnKey = null;

function getLocalReinforcementCount(state) {
  if (!state || state.winner || !canInteract(state) || !WorldMap.isWorldState(state)) return 0;
  if (state.activePlayer !== localPlayerNumber && !localControlledPlayerNumbers.includes(state.activePlayer)) return 0;
  return state.players?.[state.activePlayer]?.reinforcements || 0;
}

/** New Marines this turn: switch placing on once and say where they came from. */
function noteNewReinforcements(state, count) {
  const key = `${state.turn}:${state.activePlayer}`;
  if (count <= 0 || reinforcementToastTurnKey === key) return;
  reinforcementToastTurnKey = key;
  placingReinforcements = true;
  const bonus = WorldMap.getContinentBonus(state, state.activePlayer);
  const names = bonus.continents.map((continent) => WorldMap.CONTINENT_NAMES[continent]).join(' & ');
  window.setTimeout(() => showToast(`${names ? `You hold ${names}: ` : ''}${count} Marines to place. Tap gold squares on your land.`), 0);
}

function isPlacingReinforcements(state) {
  const count = getLocalReinforcementCount(state);
  noteNewReinforcements(state, count);
  return placingReinforcements && count > 0;
}

function getLocalReinforcementCells(state) {
  return WorldMap.getReinforcementCells(state, state.activePlayer, areOwnersAllied);
}

function placeReinforcementAt(row, col) {
  if (isLocalMode()) {
    applyLocalPlaceReinforcement(row, col);
  } else {
    ensureSocket().emit('place_reinforcement', { row, col });
  }
}

let lastBlitzNoticeKey = null;
/** Tell the player when troops that just took enemy land can keep attacking. */
function noteKeepAttacking(state) {
  if (!state || !WorldMap.isWorldState(state) || !canInteract(state) || state.phase !== 'action') return;
  const fresh = state.units.filter((unit) => unit.owner === state.activePlayer && unit.blitzTurn === state.turn &&
    !unit.movedThisTurn && !unit.attackedThisTurn && (unit.owner === localPlayerNumber || localControlledPlayerNumbers.includes(unit.owner)));
  if (!fresh.length) return;
  const key = `${state.turn}:${fresh.map((unit) => unit.id).sort().join(',')}`;
  if (key === lastBlitzNoticeKey) return;
  lastBlitzNoticeKey = key;
  const island = state.islands.find((candidate) => candidate.territoryId === WorldMap.getTerritoryAt(state, fresh[0].row, fresh[0].col));
  window.setTimeout(() => showToast(`${island?.territoryName || 'Territory'} taken! Those troops can keep attacking.`), 0);
}

function syncReinforcementButton(state) {
  noteKeepAttacking(state);
  if (!placeReinforcementsButton) return;
  const count = getLocalReinforcementCount(state);
  noteNewReinforcements(state, count);
  if (count <= 0) placingReinforcements = false;
  placeReinforcementsButton.classList.toggle('hidden', count <= 0);
  placeReinforcementsButton.classList.toggle('placing', placingReinforcements && count > 0);
  placeReinforcementsButton.textContent = placingReinforcements ? `Placing · ${count} left` : `Place Marines · ${count}`;
}

placeReinforcementsButton?.addEventListener('click', () => {
  placingReinforcements = !placingReinforcements;
  if (placingReinforcements) {
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
  }
  if (currentGameState) renderGame(currentGameState);
});

/** Your troops in the same territory as this one that can still march this turn. */
function getTerritoryMarchGroup(unit, state) {
  if (!WorldMap.isTroopOnLand(unit, state)) return null;
  const here = WorldMap.getTerritoryAt(state, unit.row, unit.col);
  const troops = state.units.filter((candidate) =>
    candidate.owner === unit.owner &&
    WorldMap.isTroopOnLand(candidate, state) &&
    WorldMap.getTerritoryAt(state, candidate.row, candidate.col) === here);
  const ready = troops.filter((candidate) => !candidate.movedThisTurn);
  // One troop always stays to hold the territory.
  const marching = ready.length === troops.length ? ready.filter((candidate) => candidate.id !== unit.id).concat(unit).slice(1) : ready;
  return { here, troops, ready, marching };
}

/** Tapping a troop where you have an army: choose one, or march them all (one stays). */
function maybeOpenTerritoryMarch(unit) {
  const state = currentGameState;
  if (!state || state.phase !== 'action' || !WorldMap.isWorldState(state)) return false;
  const group = getTerritoryMarchGroup(unit, state);
  if (!group || group.troops.length < 2) return false;
  if (selectedUnitId === unit.id || (selectedConvoyUnitIds || []).includes(unit.id)) {
    // Tapping the selection again clears it, as with any unit.
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
    renderGame(state);
    return true;
  }
  const island = state.islands.find((candidate) => candidate.territoryId === group.here);
  stackPickerSubtitle.textContent = `${island?.territoryName || 'Territory'}: ${group.troops.length} troops. One must stay to hold it.`;
  const actions = [];
  if (group.marching.length >= 2) {
    const march = document.createElement('button');
    march.type = 'button';
    march.className = 'secondary-button';
    march.textContent = `March ${group.marching.length} together (1 stays)`;
    march.addEventListener('click', () => {
      selectedUnitId = null;
      selectedConvoyUnitIds = group.marching.map((candidate) => candidate.id);
      closeStackPicker();
      renderGame(state);
    });
    actions.push(march);
  }
  const buttons = group.troops.map((troop) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `picker-unit-button ${getTeamClass(troop.owner)}`;
    button.disabled = Boolean(troop.movedThisTurn) && !canUnitInitiateManualAttack(troop);
    const label = document.createElement('span');
    label.style.fontWeight = '700';
    label.style.fontSize = '0.8rem';
    label.textContent = `${UNIT_LABELS[troop.type] || troop.type}${troop.kills ? ` ${'★'.repeat(Math.min(troop.kills, 6))}` : ''}`;
    const status = document.createElement('span');
    status.style.fontSize = '0.7rem';
    status.style.marginLeft = '8px';
    status.textContent = getUnitStatusLabel(troop);
    const icon = createUnitIcon({ type: troop.type, owner: troop.owner, size: 'small', alt: UNIT_LABELS[troop.type] || troop.type });
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;width:100%';
    row.append(icon, label, status);
    button.append(row);
    button.addEventListener('click', () => {
      closeStackPicker();
      handleUnitClick(troop, { fromPicker: true });
    });
    return button;
  });
  focusedTile = { row: unit.row, col: unit.col };
  stackPickerList.replaceChildren(...actions, ...buttons);
  stackPickerModal.classList.add('visible');
  stackPickerModal.setAttribute('aria-hidden', 'false');
  return true;
}

/* ---------- Buying Marines onto your land ---------- */
function getWorldMarineDropCells(state) {
  if (!state || state.phase !== 'build' || !WorldMap.isWorldState(state)) return [];
  return WorldMap.getReinforcementCells(state, state.activePlayer, areOwnersAllied);
}

/* ---------- End-of-turn regroup ---------- */
let fortifyUnitIds = null;
let regroupMode = false;
const regroupButton = document.getElementById('regroup-button');

/** Territories where this player has troops to spare for a regroup. */
function canOfferRegroup(state) {
  if (!state || state.phase !== 'build' || state.winner || !canInteract(state) || !WorldMap.isWorldState(state)) return false;
  const player = state.activePlayer;
  if (!WorldMap.canFortifyThisTurn(state, player)) return false;
  const counts = new Map();
  state.units.forEach((unit) => {
    if (unit.owner !== player || !WorldMap.isTroopOnLand(unit, state)) return;
    const here = WorldMap.getTerritoryAt(state, unit.row, unit.col);
    counts.set(here, (counts.get(here) || 0) + 1);
  });
  return [...counts.values()].some((count) => count >= 2);
}

function isRegrouping(state) {
  if ((regroupMode || fortifyUnitIds) && !canOfferRegroup(state)) {
    regroupMode = false;
    fortifyUnitIds = null;
  }
  return regroupMode || Boolean(fortifyUnitIds);
}

function syncRegroupButton(state) {
  if (!regroupButton) return;
  const offer = canOfferRegroup(state);
  if (!offer) {
    regroupMode = false;
    fortifyUnitIds = null;
  }
  regroupButton.classList.toggle('hidden', !offer);
  regroupButton.textContent = regroupMode || fortifyUnitIds ? 'Cancel regroup' : 'Regroup troops';
}

regroupButton?.addEventListener('click', () => {
  if (regroupMode || fortifyUnitIds) {
    regroupMode = false;
    fortifyUnitIds = null;
  } else {
    regroupMode = true;
    pendingBuildPlacementUnitType = null;
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
    showToast('Tap a territory with 2+ of your troops. Once per turn, they can move through land you hold; one stays.');
  }
  if (currentGameState) renderGame(currentGameState);
});

function getSelectedFortifyGroup(state) {
  if (!fortifyUnitIds || !state || state.phase !== 'build' || !canInteract(state)) return null;
  const group = fortifyUnitIds.map((id) => state.units.find((unit) => unit.id === id)).filter(Boolean);
  if (group.length !== fortifyUnitIds.length || !WorldMap.isTerritoryGroup(group, state)) {
    fortifyUnitIds = null;
    return null;
  }
  return group;
}

function fortifyTroopsTo(group, row, col) {
  const unitIds = group.map((unit) => unit.id);
  fortifyUnitIds = null;
  regroupMode = false;
  if (isLocalMode()) {
    applyLocalFortify(unitIds, row, col);
  } else {
    ensureSocket().emit('fortify', { unitIds, row, col });
  }
}

/** Build phase on the world map: tapping your troops offers the once-a-turn regroup. */
function maybeOpenRegroup(unit) {
  const state = currentGameState;
  if (!state || state.phase !== 'build' || !regroupMode || !WorldMap.isWorldState(state) || !WorldMap.isTroopOnLand(unit, state)) return false;
  if (fortifyUnitIds) {
    fortifyUnitIds = null;
    renderGame(state);
    return true;
  }
  const here = WorldMap.getTerritoryAt(state, unit.row, unit.col);
  const troops = state.units.filter((candidate) => candidate.owner === unit.owner &&
    WorldMap.isTroopOnLand(candidate, state) && WorldMap.getTerritoryAt(state, candidate.row, candidate.col) === here);
  const island = state.islands.find((candidate) => candidate.territoryId === here);
  if (!WorldMap.canFortifyThisTurn(state, unit.owner)) {
    showToast('You have already regrouped this turn.');
    return true;
  }
  if (troops.length < 2) {
    showToast(`${island?.territoryName || 'This territory'} has one troop; it has to stay and hold it.`);
    return true;
  }
  stackPickerSubtitle.textContent = `Regroup from ${island?.territoryName || 'here'} (once per turn): move troops to any territory you hold that connects to it. One stays.`;
  const options = [];
  for (let count = troops.length - 1; count >= 1; count -= 1) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = count === troops.length - 1 ? 'secondary-button' : 'picker-unit-button';
    button.textContent = `Regroup ${count} troop${count === 1 ? '' : 's'}`;
    button.addEventListener('click', () => {
      const ordered = [unit].concat(troops.filter((candidate) => candidate.id !== unit.id));
      fortifyUnitIds = ordered.slice(0, count).map((candidate) => candidate.id);
      selectedUnitId = null;
      selectedConvoyUnitIds = null;
      closeStackPicker();
      renderGame(state);
      if (!WorldMap.getFortifyCells(ordered.slice(0, count), state, areOwnersAllied).length) {
        showToast('None of your other territories connect to this one.');
      }
    });
    options.push(button);
  }
  stackPickerList.replaceChildren(...options);
  stackPickerModal.classList.add('visible');
  stackPickerModal.setAttribute('aria-hidden', 'false');
  return true;
}
