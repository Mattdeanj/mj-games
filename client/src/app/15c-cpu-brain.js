/* ================================================================
 * CPU brain: corrections layered over the base CPU and its world and
 * tactics layers. Each one targets a mistake seen in CPU-vs-CPU games.
 * Tests can switch the layer off per seat (cpuBrainOff) to measure it
 * against the previous CPU.
 * ================================================================ */
const cpuBrainOff = new Set();

function usesCpuBrain(state, player) {
  return !cpuBrainOff.has(player) && localCpuDifficulty !== 'easy';
}

/* ---------- Memory of the current phase ----------
 * The base CPU scores each action on its own, so a unit could shuffle back and
 * forth between two squares all turn (aircraft over land move for free inside a
 * territory), burning the whole action budget. Remember where each unit has
 * been this phase and how often it has moved. */
let cpuPhaseMemory = { key: null, visited: new Map(), moves: new Map() };

function getCpuPhaseMemory(state) {
  const key = `${currentRoomId}|${state.turn}|${state.activePlayer}|${state.phase}`;
  if (cpuPhaseMemory.key !== key) cpuPhaseMemory = { key, visited: new Map(), moves: new Map() };
  return cpuPhaseMemory;
}

function getCpuActionMoverIds(action) {
  if (action.type === 'move') return [action.unitId];
  if (action.type === 'move_convoy') return action.unitIds || [];
  return [];
}

function noteCpuActionInMemory(state, action) {
  const ids = getCpuActionMoverIds(action);
  if (!ids.length) return;
  const memory = getCpuPhaseMemory(state);
  ids.forEach((id) => {
    const unit = state.units.find((candidate) => candidate.id === id);
    if (!unit) return;
    const seen = memory.visited.get(id) || new Set();
    seen.add(getTileKey(unit.row, unit.col));
    seen.add(getTileKey(action.toRow, action.toCol));
    memory.visited.set(id, seen);
    memory.moves.set(id, (memory.moves.get(id) || 0) + 1);
  });
}

function getCpuRepeatMovePenalty(state, action) {
  const ids = getCpuActionMoverIds(action);
  if (!ids.length) return 0;
  const memory = getCpuPhaseMemory(state);
  const destination = getTileKey(action.toRow, action.toCol);
  let penalty = 0;
  ids.forEach((id) => {
    const unit = state.units.find((candidate) => candidate.id === id);
    if (!unit) return;
    // Aircraft heading home to land, and transports collecting troops, may retrace their path.
    const landing = unit.isAircraft && getAvailableFriendlyCarrierForAircraft(state, unit, action.toRow, action.toCol);
    if (memory.visited.get(id)?.has(destination) && !landing) penalty += 600;
    const moves = memory.moves.get(id) || 0;
    if (moves >= 2) penalty += (moves - 1) * 70;
  });
  return penalty / ids.length;
}

/* ---------- Aircraft: no aimless sorties, no parking in the enemy's reach ----------
 * The base CPU gives any launch from a carrier a bonus, so planes flew out with
 * nothing to hit and sat in range of the enemy until they were shot down. */
const cpuAircraftTargetCache = new WeakMap();
function getCpuCachedAircraftTargets(state, unit, row, col) {
  let byState = cpuAircraftTargetCache.get(state);
  if (!byState) {
    byState = new Map();
    cpuAircraftTargetCache.set(state, byState);
  }
  const key = `${unit.id}|${row},${col}`;
  if (!byState.has(key)) byState.set(key, getCpuAircraftTargetsFromPosition(state, unit, row, col));
  return byState.get(key);
}

function getCpuAircraftMoveAdjustment(state, action) {
  if (action.type !== 'move') return 0;
  const unit = state.units.find((candidate) => candidate.id === action.unitId);
  if (!unit?.isAircraft || unit.type === 'drone') return 0;
  if (getAvailableFriendlyCarrierForAircraft(state, unit, action.toRow, action.toCol)) return 0;
  const targets = getCpuCachedAircraftTargets(state, unit, action.toRow, action.toCol);
  let adjustment = 0;
  if (unit.dockedOnCarrierId && targets.length === 0) adjustment -= 110;
  // Where it waits out the enemy's turn: expected hits there, against what it's worth.
  const willWaitHere = targets.length === 0 || unit.aircraftActionStage === 'attacked';
  if (willWaitHere) {
    const context = getCpuTacticalContext(state, unit.owner);
    const risk = Math.min(1.5, getCpuThreatAt(context, action.toRow, action.toCol) / Math.max(1, unit.hp));
    adjustment -= risk * (getCpuUnitValue(unit) * 0.6 + 25);
  }
  return adjustment;
}

/* ---------- Spending ----------
 * While an owned island of value 2+ lacked a dock, every unit build took a big
 * penalty so the CPU would save for the dock. When the dock could not be built
 * at all (enemy on the island, no ship to build it), the CPU sat on its money
 * for the rest of the game. */
const cpuDockNowCache = new WeakMap();
function canCpuBuildDockNow(state, player) {
  if (cpuDockNowCache.has(state)) return cpuDockNowCache.get(state);
  let answer = false;
  try {
    answer = getLegalBuildActions(state, player).some((action) => action.type === 'build_structure' && action.structureType === 'dock');
  } catch (error) {
    answer = false;
  }
  cpuDockNowCache.set(state, answer);
  return answer;
}

function getCpuBuildAdjustment(state, action) {
  if (action.type !== 'build_unit' || action.worldDrop) return 0;
  const player = state.activePlayer;
  let adjustment = 0;
  // Enemy stealth aircraft and no cruiser yet: save up for one rather than
  // spending the money on something else each turn.
  const cruiserCost = currentUnitRules?.cruiser?.cost;
  if (cruiserCost && action.unitType !== 'cruiser' && action.unitType !== 'marine') {
    const enemyStealthAir = state.units.filter((unit) =>
      isCpuEnemyOwner(state, unit.owner, player) && (unit.type === 'stealth_bomber' || unit.type === 'f35' || unit.type === 'f22')).length;
    const hasCruiser = state.units.some((unit) => unit.owner === player && unit.type === 'cruiser');
    const bank = state.players?.[player]?.bank || 0;
    if (enemyStealthAir >= 1 && !hasCruiser && bank < cruiserCost) adjustment -= 250;
  }
  const waitingForDock = state.islands.some((island) => island.owner === player && !island.hasDock && island.value >= 2);
  // (Not for Marines at the yard on a world map: they only stand on its water until a ship carries them, and this
  // pull had one fleet buy 70 of them over 40 turns and nothing else.)
  const idleWorldMarine = action.unitType === 'marine' && WorldMap.isWorldState(state) && !cpuStandoffSaveOff.has(player);
  if (waitingForDock && !canCpuBuildDockNow(state, player) && !idleWorldMarine) adjustment += 240;
  // Firepower per cost: helicopters (2 dice for 4) and submarines (2 dice at range 5 for 6)
  // outshoot destroyers and frigates for the money.
  const mix = (typeof window !== 'undefined' && window.__cpuMix) || { stealth_bomber: 60, submarine: 35, helicopter: 35 };
  adjustment += mix[action.unitType] || 0;
  // Money in the bank does nothing: lean toward real ships as it piles up.
  const bank = state.players?.[player]?.bank || 0;
  const cost = currentUnitRules?.[action.unitType]?.cost || 0;
  if (bank >= 10 && cost >= 4) adjustment += Math.min(60, (bank - 9) * 6);
  return adjustment;
}

/* ---------- World map: mass the army, then strike ----------
 * The world layer raised Marines wherever a border looked thin, so every
 * border ended up equally strong, no attack ever had good odds, and long
 * games stalled with both sides just raising Marines. Pick one staging
 * territory facing the best target and pour the new troops in there. */
const cpuStagingCache = new WeakMap();
function getCpuStaging(state, player) {
  let byPlayer = cpuStagingCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuStagingCache.set(state, byPlayer);
  }
  if (!byPlayer.has(player)) byPlayer.set(player, WorldMap.pickStagingTerritory(state, player, areOwnersAllied));
  return byPlayer.get(player);
}

function getCpuWorldFocusAdjustment(state, action) {
  if (!WorldMap.isWorldState(state)) return 0;
  const player = state.activePlayer;
  const staging = getCpuStaging(state, player);
  if (!staging) return 0;
  const plan = getCpuWorldPlan(state, player);
  if (action.type === 'build_unit' && action.worldDrop) {
    if (action.territoryId === staging.from) return 130;
    // Elsewhere only where the border would actually fall.
    return plan.need(action.territoryId) > 1 ? 0 : -45;
  }
  if (action.type === 'fortify') {
    if (action.to === staging.from) return 80 + action.unitIds.length * 8;
    if (action.from === staging.from) return -120;
  }
  return 0;
}

/* Risk attacks: the world layer charged an attack for any shortfall the
 * home territory already had, so a 62-troop army sat beside 5 defenders
 * because a big enemy stack was also next door. What matters is the change:
 * after a blitz only one troop stays behind either way, so weigh how much more
 * likely the home territory is to fall than if the army had stayed. */
function getCpuRiskLoseChance(defenders, enemyStack) {
  if (enemyStack < 2 || defenders <= 0) return enemyStack >= 1 && defenders <= 0 ? 1 : 0;
  return WorldMap.getRiskBattleOdds({ marines: enemyStack - 1 }, { marines: defenders }, true).win;
}

function getCpuWorldAttackCorrection(state, action, difficulty) {
  if (action.type !== 'attack' || !WorldMap.isWorldState(state)) return 0;
  const attacker = state.units.find((unit) => unit.id === action.attackerId);
  const target = state.units.find((unit) => unit.id === action.targetId);
  if (!attacker || !target || !WorldMap.isRiskBattle(attacker, target, state)) return 0;
  const armies = WorldMap.getRiskArmies(state, attacker, target, areOwnersAllied);
  const plan = getCpuWorldPlan(state, state.activePlayer);
  const home = plan.islandById.get(armies.from);
  if (!home || !plan.isMine(home.owner) || armies.amphibious) return 0;
  const odds = WorldMap.getRiskBattleOdds(WorldMap.countTroopTypes(armies.attackers), WorldMap.countTroopTypes(armies.defenders), true);
  const charged = Math.max(0, plan.need(armies.from, -Math.round(odds.aLoss))) * 15;
  const strongest = (plan.links[armies.from] || [])
    .filter((next) => next !== armies.to)
    .reduce((best, next) => Math.max(best, plan.enemyIn.get(next) || 0), 0);
  const mineHome = plan.mineIn.get(armies.from) || 0;
  const before = getCpuRiskLoseChance(mineHome, strongest);
  const after = getCpuRiskLoseChance(1, strongest);
  const continent = plan.continents.get(home.continent);
  const holdsContinent = continent && continent.mine === continent.all;
  const worth = 25 + (home.value || 1) * 6 + (holdsContinent ? 40 + (WorldMap.CONTINENT_BONUS[home.continent] || 0) * 15 : 0);
  const exposure = Math.max(0, after - before) * worth;
  const sharp = difficulty === 'hard' ? 1.15 : 1;
  const correction = (charged - exposure) * sharp;
  // Long shots stay off the table.
  return odds.win < 0.45 ? Math.min(0, correction) : correction;
}

/* Troops hopping off a ship and straight back on (or on and off again) wasted
 * whole turns. Once a ship has unloaded this phase nothing boards it again,
 * and nothing unloads from a ship that loaded here without sailing anywhere. */
function getCpuTransportShipAt(state, unit, row, col) {
  return state.units.find((candidate) => candidate.owner === unit.owner && candidate.id !== unit.id
    && candidate.row === row && candidate.col === col && !candidate.transportedByUnitId
    && ['amphibious', 'helicopter', 'swcc'].includes(candidate.type));
}

function getCpuTransportChurnPenalty(state, action) {
  if (action.type !== 'move') return 0;
  const unit = state.units.find((candidate) => candidate.id === action.unitId);
  if (!unit || !WorldMap.isFootTroop(unit)) return 0;
  const memory = getCpuPhaseMemory(state);
  if (unit.transportedByUnitId) {
    const ship = state.units.find((candidate) => candidate.id === unit.transportedByUnitId);
    const loadedAt = memory.loadedAt?.get(unit.transportedByUnitId);
    if (ship && loadedAt === getTileKey(ship.row, ship.col)) return 500;
    return 0;
  }
  const ship = getCpuTransportShipAt(state, unit, action.toRow, action.toCol);
  if (ship && memory.unloaded?.has(ship.id)) return 500;
  return 0;
}

function noteCpuTransportChurn(state, action) {
  if (action.type !== 'move') return;
  const unit = state.units.find((candidate) => candidate.id === action.unitId);
  if (!unit || !WorldMap.isFootTroop(unit)) return;
  const memory = getCpuPhaseMemory(state);
  memory.loadedAt = memory.loadedAt || new Map();
  memory.unloaded = memory.unloaded || new Set();
  if (unit.transportedByUnitId) {
    memory.unloaded.add(unit.transportedByUnitId);
  } else {
    const ship = getCpuTransportShipAt(state, unit, action.toRow, action.toCol);
    if (ship) memory.loadedAt.set(ship.id, getTileKey(ship.row, ship.col));
  }
}

/* ---------- Don't sail into a kill zone ----------
 * A loaded assault ship would steam deep into enemy waters for an island and
 * be sunk with its Marines next turn. Weigh how much more likely the unit is to
 * be destroyed where it ends up (and everything it carries) than where it is. */
function getCpuDeathChance(context, row, col, unit, state) {
  let threat = getCpuThreatAt(context, row, col);
  const escorted = unit.type !== 'destroyer' && getTileUnits(state, row, col)
    .some((other) => other.owner === unit.owner && other.type === 'destroyer' && other.id !== unit.id);
  if (escorted) threat *= 0.4; // destroyers on the square take the hits first
  return Math.min(1, (threat / Math.max(1, unit.hp)) ** 1.5);
}

function getCpuOverextensionPenalty(state, action, difficulty) {
  if (action.type !== 'move' && action.type !== 'move_convoy') return 0;
  const units = getCpuActionMoverIds(action)
    .map((id) => state.units.find((candidate) => candidate.id === id))
    .filter((unit) => unit && !unit.isAircraft && !(WorldMap.isWorldState(state) && WorldMap.isFootTroop(unit)));
  if (!units.length) return 0;
  const context = getCpuTacticalContext(state, state.activePlayer);
  const weight = difficulty === 'hard' ? 0.7 : 0.45;
  const total = units.reduce((sum, unit) => {
    const cargo = state.units
      .filter((other) => other.transportedByUnitId === unit.id || other.dockedOnCarrierId === unit.id)
      .reduce((value, other) => value + getCpuUnitValue(other), 0);
    const after = getCpuDeathChance(context, action.toRow, action.toCol, unit, state);
    const before = getCpuDeathChance(context, unit.row, unit.col, unit, state);
    return sum + Math.max(0, after - before) * (getCpuUnitValue(unit) + cargo) * weight;
  }, 0);
  return total / units.length;
}

/* ---------- Brain adjustments ---------- */
function getCpuBrainAdjustment(state, action, difficulty) {
  let adjustment = 0;
  adjustment -= getCpuRepeatMovePenalty(state, action);
  adjustment -= getCpuOverextensionPenalty(state, action, difficulty);
  adjustment += getCpuAircraftMoveAdjustment(state, action);
  adjustment += getCpuBuildAdjustment(state, action);
  adjustment += getCpuWorldFocusAdjustment(state, action);
  adjustment += getCpuWorldAttackCorrection(state, action, difficulty);
  adjustment -= getCpuTransportChurnPenalty(state, action);
  return adjustment;
}

const evaluateActionBeforeBrain = evaluateAction;
evaluateAction = function evaluateActionWithBrain(state, action, difficulty = localCpuDifficulty) {
  const score = evaluateActionBeforeBrain(state, action, difficulty);
  if (!usesCpuBrain(state, state.activePlayer) || !Number.isFinite(score)) return score;
  return score + getCpuBrainAdjustment(state, action, difficulty);
};

const executeCpuActionBeforeBrain = executeCpuAction;
executeCpuAction = function executeCpuActionWithMemory(action) {
  if (currentGameState && action) {
    noteCpuActionInMemory(currentGameState, action);
    noteCpuTransportChurn(currentGameState, action);
  }
  return executeCpuActionBeforeBrain(action);
};

/* ---------- Fewer duplicate choices ----------
 * Every Marine in a big army listed its own copy of the same attack and the
 * same move, so late world-map turns scored ten thousand near-identical
 * actions per step (half a second each on a laptop, far more on a phone).
 * A Risk battle uses the whole army whichever troop starts it, and one troop
 * stepping from A to B is the same as any other: keep one of each. */
function getCpuActionDedupKey(state, action) {
  if (WorldMap.isWorldState(state)) {
    if (action.type === 'attack') {
      const attacker = state.units.find((unit) => unit.id === action.attackerId);
      const target = state.units.find((unit) => unit.id === action.targetId);
      if (attacker && target && WorldMap.isFootTroop(attacker) && !attacker.transportedByUnitId && WorldMap.isRiskBattle(attacker, target, state)) {
        return `risk|${WorldMap.getTerritoryAt(state, attacker.row, attacker.col)}|${WorldMap.getTerritoryAt(state, target.row, target.col)}`;
      }
    }
    if (action.type === 'move') {
      const unit = state.units.find((candidate) => candidate.id === action.unitId);
      if (unit && WorldMap.isFootTroop(unit) && !unit.transportedByUnitId && unit.type === 'marine') {
        // Any square of the same territory is the same move (the army gathers on one square anyway).
        const to = WorldMap.getTerritoryAt(state, action.toRow, action.toCol);
        return `step|${unit.row},${unit.col}|${to || `${action.toRow},${action.toCol}`}|${unit.movedThisTurn ? 1 : 0}`;
      }
    }
  }
  return `${action.type}|${action.unitId || action.attackerId || ''}|${(action.unitIds || []).join(',')}|${action.targetId || ''}|${action.toRow ?? action.row ?? action.islandRow ?? ''},${action.toCol ?? action.col ?? action.islandCol ?? ''}|${action.unitType || action.structureType || ''}`;
}

const getLegalActionsBeforeBrain = getLegalActions;
getLegalActions = function getLegalActionsWithoutDuplicates(state, player) {
  const actions = getLegalActionsBeforeBrain(state, player);
  if (!usesCpuBrain(state, player)) return actions;
  const seen = new Set();
  return actions.filter((action) => {
    const key = getCpuActionDedupKey(state, action);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
