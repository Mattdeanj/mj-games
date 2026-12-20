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
  const bonus = WorldMap.getContinentBonus(state, state.activePlayer, areOwnersAllied);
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
  // The note is about the land just taken (troops fresh from an earlier win may stand elsewhere), and is
  // keyed by it too, so troops pushing on into a second territory get it again.
  const taken = state.lastRiskBattle?.won ? state.lastRiskBattle.to : null;
  const lead = fresh.find((unit) => WorldMap.getTerritoryAt(state, unit.row, unit.col) === taken) || fresh[0];
  const here = WorldMap.getTerritoryAt(state, lead.row, lead.col);
  const key = `${state.turn}:${here}:${fresh.map((unit) => unit.id).sort().join(',')}`;
  if (key === lastBlitzNoticeKey) return;
  lastBlitzNoticeKey = key;
  const island = state.islands.find((candidate) => candidate.territoryId === here);
  window.setTimeout(() => showToast(`${island?.territoryName || 'Territory'} taken! Those troops can keep attacking.`), 0);
}

function syncReinforcementButton(state) {
  noteKeepAttacking(state);
  showRiskDiceTray(state);
  continueRiskBattle(state);
  syncLandTroopsButton(state);
  followArmy(state);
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
  // An army picked up in the build phase is a regroup too: keep the build menu out of the way.
  return regroupMode || Boolean(fortifyUnitIds) || Boolean(state?.phase === 'build' && selectedArmy);
}

function syncRegroupButton(state) {
  if (!regroupButton) return;
  const offer = canOfferRegroup(state);
  if (!offer) {
    regroupMode = false;
    fortifyUnitIds = null;
  }
  const active = regroupMode || fortifyUnitIds || (state?.phase === 'build' && selectedArmy);
  regroupButton.classList.toggle('hidden', !offer);
  regroupButton.textContent = active ? 'Done regrouping' : 'Regroup troops';
}

regroupButton?.addEventListener('click', () => {
  if (regroupMode || fortifyUnitIds || selectedArmy) {
    regroupMode = false;
    fortifyUnitIds = null;
    selectedUnitId = null;
    closeArmySheet();
  } else {
    regroupMode = true;
    pendingBuildPlacementUnitType = null;
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
    showToast('Tap the army to regroup from, then where it should go. Once per turn, through land you hold; one stays.');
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

/* ---------- Risk battles: troops against troops ---------- */
let riskSuppressedTargetId = null; // "use ships/aircraft instead" for this target
let pendingRiskContinue = null;

/** The troop that leads a Risk battle against this target, or null for a normal attack. */
function getRiskCardLead(state, target) {
  if (!state || !target || state.phase !== 'action' || !WorldMap.isWorldState(state) || !WorldMap.isTroopOnLand(target, state)) return null;
  if (riskSuppressedTargetId === target.id) return null;
  const selected = getSelectedUnit(state);
  const able = (unit) => unit && isOwnUnit(unit) && unit.owner === state.activePlayer &&
    WorldMap.isRiskBattle(unit, target, state) && WorldMap.canRiskAttack(state, unit, target, areOwnersAllied);
  if (selected && !WorldMap.isFootTroop(selected)) {
    // A ship carrying troops: they storm the shore (its guns are the alternative on the card).
    return state.units.find((unit) => unit.transportedByUnitId === selected.id && able(unit)) || null;
  }
  if (selected) return able(selected) ? selected : null;
  if (getSelectedConvoyUnits(state)) {
    return getSelectedConvoyUnits(state).find(able) || null;
  }
  // Nothing selected: aircraft and ships in range strike first; if none can,
  // the biggest neighbouring army fights (or the player chose troops on the card).
  if (riskPreferredTargetId !== target.id && countNormalAttackers(state, target) > 0) return null;
  return getBestRiskArmyLead(state, target);
}

/** The troop leading your biggest army that can attack this target (land armies before ships' troops). */
function getBestRiskArmyLead(state, target) {
  let best = null;
  let bestSize = 0;
  state.units.forEach((unit) => {
    if (!unit || !isOwnUnit(unit) || unit.owner !== state.activePlayer) return;
    if (!WorldMap.isRiskBattle(unit, target, state) || !WorldMap.canRiskAttack(state, unit, target, areOwnersAllied)) return;
    const size = WorldMap.getRiskArmies(state, unit, target, areOwnersAllied).attackers.length + (unit.transportedByUnitId ? 0 : 0.5);
    if (size > bestSize) {
      best = unit;
      bestSize = size;
    }
  });
  return best;
}

let riskPreferredTargetId = null; // "attack with troops instead" chosen on the strike card

function countNormalAttackers(state, target) {
  return state.units.filter((unit) => unit.owner === state.activePlayer && canUnitJoinVolley(unit, target, state)).length;
}

function showRiskPreview(target, lead, options = {}) {
  const state = currentGameState;
  const armies = WorldMap.getRiskArmies(state, lead, target, areOwnersAllied);
  const crossing = armies.from !== armies.to && !armies.amphibious;
  const odds = WorldMap.getRiskBattleOdds(WorldMap.countTroopTypes(armies.attackers), WorldMap.countTroopTypes(armies.defenders), crossing);
  const makeup = WorldMap.getRiskArmyMakeup(armies);
  const raiderNote = makeup.attackRaiderDice || makeup.defendRaiderDice
    ? `<span>★ Raider/SEAL dice roll two and keep the best (yours ${makeup.attackRaiderDice}, theirs ${makeup.defendRaiderDice}).</span>`
    : '';
  const name = (id) => state.islands.find((island) => island.territoryId === id)?.territoryName || id;
  const interactive = Boolean(options.confirm);
  const others = countNormalAttackers(state, target);
  const pct = (value) => `${Math.round(value * 100)}%`;
  combatPreviewCard.innerHTML = `
    <div class="cp-head">
      <span class="cp-weapon">${armies.amphibious ? 'Amphibious assault' : 'Battle'} for ${name(armies.to)}</span>
      <strong>${armies.attackers.length} ${armies.amphibious ? 'aboard' : `troop${armies.attackers.length === 1 ? '' : 's'}`} <span class="cp-arrow">→</span> ${armies.defenders.length} defending</strong>
    </div>
    <div class="cp-stats">
      <div><span>Your dice</span><b>${armies.attackDice}${makeup.attackRaiderDice ? `<small>★${makeup.attackRaiderDice}</small>` : ''}</b></div>
      <div><span>Their dice</span><b>${armies.defendDice}${makeup.defendRaiderDice ? `<small>★${makeup.defendRaiderDice}</small>` : ''}</b></div>
      <div class="${odds.win >= 0.5 ? 'good' : 'bad'}"><span>Blitz wins</span><b>${pct(odds.win)}</b></div>
      <div><span>Losses</span><b>~${odds.aLoss.toFixed(1)} / ${odds.dLoss.toFixed(1)}</b></div>
    </div>
    <div class="cp-notes"><span>6-sided dice, highest pairs compared, ties go to the defender.</span>${raiderNote}${armies.amphibious ? '<span>Assault from the sea: everyone aboard rolls; winning storms them ashore.</span>' : crossing ? '<span>One troop stays behind; winning moves the rest in.</span>' : ''}</div>
    ${interactive ? `<div class="cp-actions risk-actions">
      <button type="button" class="cp-cancel" aria-label="Retreat">Retreat</button>
      <button type="button" class="cp-risk" data-risk-mode="risk_round">Roll once</button>
      <button type="button" class="cp-fire" data-risk-mode="risk_blitz">Blitz</button>
    </div>
    ${others ? `<button type="button" class="cp-mark" data-risk-normal="1">Fire ships/aircraft instead (${others})</button>` : ''}
    <div class="cp-hint">Blitz keeps rolling until you win or can't attack any more</div>` : ''}
  `;
  combatPreviewCard.classList.toggle('cp-armed', interactive);
  combatPreviewCard.classList.remove('cp-has-volley');
  combatPreviewCard.classList.remove('hidden');
  combatPreviewTargetId = target.id;
  positionCombatPreview(target);
}

function executeRiskAttack(target, lead, mode) {
  armedAttackTargetId = null;
  hideCombatPreview();
  const state = currentGameState;
  const armies = WorldMap.getRiskArmies(state, lead, target, areOwnersAllied);
  pendingRiskContinue = mode === 'risk_round'
    ? { leadId: lead.id, to: armies.to, seq: state.lastRiskBattle?.seq || 0 }
    : null;
  // If they win and move in, keep the army picked up so it can push on.
  armyToFollow = { territoryId: armies.to, owner: lead.owner, turn: state.turn };
  const payload = { attackerIds: [lead.id], targetId: target.id, attackMode: mode };
  if (isLocalMode()) {
    applyLocalAttack(payload);
  } else {
    ensureSocket().emit('attack', payload);
  }
}

// On the aircraft/ships card for an enemy army, offer the troop battle too.
const showCombatPreviewBase = showCombatPreview;
showCombatPreview = function showCombatPreviewWithTroopOption(target, options = {}) {
  const result = showCombatPreviewBase(target, options);
  const state = currentGameState;
  if (state && options.confirm && !combatPreviewCard.classList.contains('army-sheet')) addTargetSwitcher(state, target);
  if (!state || !options.confirm || !WorldMap.isWorldState(state) || combatPreviewCard.classList.contains('army-sheet')) return result;
  if (getSelectedUnit(state) || getRiskCardLead(state, target)) return result; // already a battle card, or a unit chose
  const lead = getBestRiskArmyLead(state, target);
  if (!lead) return result;
  const armies = WorldMap.getRiskArmies(state, lead, target, areOwnersAllied);
  const from = armies.amphibious ? 'your ships' : (state.islands.find((island) => island.territoryId === armies.from)?.territoryName || 'next door');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cp-mark';
  button.dataset.riskPrefer = '1';
  button.textContent = `Attack with troops instead (${armies.attackers.length} in ${from})`;
  const hint = combatPreviewCard.querySelector('.cp-hint');
  if (hint) hint.before(button); else combatPreviewCard.append(button);
  positionCombatPreview(target);
  return result;
};

/* ---------- Switching targets on the attack card ----------
 * Several enemies in one place (an army plus a plane or two over it, or a
 * stack at sea): a row of chips on the card switches between them. On the
 * world map "one place" is the whole territory; an army is one chip. */
function getSwitchableTargets(state, target) {
  const viewers = getVisibilityPerspectivePlayers(state);
  const territoryId = WorldMap.isWorldState(state) ? WorldMap.getTerritoryAt(state, target.row, target.col) : null;
  const sameSpot = (unit) => (territoryId
    ? WorldMap.getTerritoryAt(state, unit.row, unit.col) === territoryId
    : unit.row === target.row && unit.col === target.col);
  const enemies = state.units.filter((unit) => unit.type !== 'mine' && !unit.transportedByUnitId && !unit.dockedOnCarrierId &&
    !isOwnUnit(unit) && !areOwnersAllied(state, unit.owner, state.activePlayer) && sameSpot(unit) &&
    isUnitVisibleToPlayers(state, unit, viewers));
  const chips = [];
  const armies = new Map();
  enemies.forEach((unit) => {
    if (territoryId && WorldMap.isTroopOnLand(unit, state)) {
      if (!armies.has(unit.owner)) armies.set(unit.owner, []);
      armies.get(unit.owner).push(unit);
      return;
    }
    chips.push({ unit, label: UNIT_LABELS[unit.type] || unit.type, ids: [unit.id] });
  });
  armies.forEach((troops) => {
    const lead = troops.find((unit) => unit.id === target.id) || troops[0];
    chips.unshift({ unit: lead, label: `Army ×${troops.length}`, ids: troops.map((unit) => unit.id) });
  });
  return chips.filter((chip) => getVolleyCandidates(state, chip.unit).length > 0);
}

function addTargetSwitcher(state, target) {
  const chips = getSwitchableTargets(state, target);
  if (chips.length < 2) return;
  const row = document.createElement('div');
  row.className = 'cp-targets';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Switch target');
  chips.forEach((chip) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `cp-target-chip ${getTeamClass(chip.unit.owner)}${chip.ids.includes(target.id) ? ' active' : ''}`;
    button.dataset.switchTarget = chip.unit.id;
    button.textContent = chip.label;
    row.append(button);
  });
  combatPreviewCard.prepend(row);
  positionCombatPreview(target);
}

// Battle-card buttons (before the general card handler).
combatPreviewCard.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button || !currentGameState) return;
  const target = currentGameState.units.find((unit) => unit.id === combatPreviewTargetId);
  if (!target) return;
  if (button.dataset.switchTarget) {
    event.stopImmediatePropagation();
    const next = currentGameState.units.find((unit) => unit.id === button.dataset.switchTarget);
    if (!next || next.id === target.id) return;
    riskPreferredTargetId = null;
    riskSuppressedTargetId = null;
    volleyWeaponMode = null;
    armedAttackTargetId = next.id;
    showCombatPreview(next, { confirm: true });
    return;
  }
  if (button.dataset.riskPrefer) {
    event.stopImmediatePropagation();
    riskPreferredTargetId = target.id;
    riskSuppressedTargetId = null;
    showCombatPreview(target, { confirm: true });
    return;
  }
  if (button.dataset.riskNormal) {
    event.stopImmediatePropagation();
    riskSuppressedTargetId = target.id;
    riskPreferredTargetId = null;
    showCombatPreview(target, { confirm: true });
    return;
  }
  if (button.dataset.riskMode) {
    const lead = getRiskCardLead(currentGameState, target);
    if (!lead) return;
    event.stopImmediatePropagation();
    executeRiskAttack(target, lead, button.dataset.riskMode);
  }
}, true);

/** After "Roll once", offer the next roll (or say how it ended). */
function continueRiskBattle(state) {
  const battle = state?.lastRiskBattle;
  if (!pendingRiskContinue || !battle || battle.seq <= pendingRiskContinue.seq) return;
  const { leadId, to } = pendingRiskContinue;
  pendingRiskContinue = null;
  if (battle.won || state.phase !== 'action' || !canInteract(state)) return;
  const lead = state.units.find((unit) => unit.id === leadId);
  const defender = lead && state.units.find((unit) => WorldMap.isTroopOnLand(unit, state) &&
    WorldMap.getTerritoryAt(state, unit.row, unit.col) === to && !areOwnersAllied(state, unit.owner, lead.owner));
  if (!lead || !defender || !WorldMap.canRiskAttack(state, lead, defender, areOwnersAllied)) return;
  window.setTimeout(() => {
    if (!currentGameState || currentGameState.phase !== 'action') return;
    selectedUnitId = lead.id;
    armedAttackTargetId = defender.id;
    showCombatPreview(defender, { confirm: true });
  }, 700);
}

/* Risk dice tray: red attack dice against white defence dice, last round shown. */
let lastRiskTraySeq = null;
function showRiskDiceTray(state) {
  const battle = state?.lastRiskBattle;
  if (!state || typeof diceTray === 'undefined' || !diceTray) return;
  if (lastRiskTraySeq === null) {
    // First look at this game: don't replay a battle from before it loaded.
    lastRiskTraySeq = battle ? battle.seq : 0;
    return;
  }
  if (!battle || battle.seq === lastRiskTraySeq) return;
  lastRiskTraySeq = battle.seq;
  const last = battle.rounds[battle.rounds.length - 1];
  if (!last) return;
  const face = (value, kind, lost, raider) => `<span class="risk-die ${kind}${lost ? ' lost' : ''}${raider ? ' raider' : ''}">${value}</span>`;
  const pairs = Math.min(last.attack.length, last.defend.length);
  const attack = last.attack.map((value, i) => face(value, 'att', i < pairs && value <= last.defend[i], last.attackRaider?.[i])).join('');
  const defend = last.defend.map((value, i) => face(value, 'def', i < pairs && last.attack[i] > value, last.defendRaider?.[i])).join('');
  const name = state.islands.find((island) => island.territoryId === battle.to)?.territoryName || battle.to;
  const result = battle.won ? `${name} cleared` : battle.rounds.length > 1 ? 'Stopped' : '';
  diceTray.innerHTML = `
    <div class="dice-line risk-line"><span class="dice-row">${attack}</span><span class="risk-vs">vs</span><span class="dice-row">${defend}</span></div>
    <div class="dice-line risk-summary">${battle.rounds.length > 1 ? `${battle.rounds.length} rounds · ` : ''}lost ${battle.attackLost} · destroyed ${battle.defendLost}${result ? ` · <b>${result}</b>` : ''}</div>`;
  diceTray.classList.remove('hidden', 'dice-out');
  void diceTray.offsetWidth;
  diceTray.classList.add('dice-in');
  if (typeof positionDiceTray === 'function') positionDiceTray();
  window.clearTimeout(diceTrayTimer);
  diceTrayTimer = window.setTimeout(() => {
    diceTray.classList.add('dice-out');
    diceTrayTimer = window.setTimeout(() => diceTray.classList.add('hidden'), 350);
  }, 2200);
}
