/*
 * CPU strategy for the world map (Risk rules).
 *
 * The general CPU scores every legal action. On the world map this layer
 * adds the moves that only exist there (landing troops, marching armies,
 * regrouping, raising Marines on your land) and re-scores troop actions
 * around a plan: pick a continent worth taking, take its territories,
 * break enemy continent bonuses, keep the borders manned and the interior
 * thin.
 */

const cpuWorldPlanCache = new WeakMap();

/** One strategic picture per game state: who holds what, where the pressure is. */
function getCpuWorldPlan(state, player) {
  let byPlayer = cpuWorldPlanCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuWorldPlanCache.set(state, byPlayer);
  }
  if (byPlayer.has(player)) return byPlayer.get(player);

  const links = WorldMap.RISK_LINKS;
  const territories = state.islands.filter((island) => island.territoryId);
  const islandById = new Map(territories.map((island) => [island.territoryId, island]));
  const isMine = (owner) => owner === player;
  const isEnemy = (owner) => owner !== null && owner !== undefined && !areOwnersAllied(state, owner, player);

  // Troops (and anything else that fights on land) per territory.
  const mineIn = new Map();
  const enemyIn = new Map();
  const enemyStructuresIn = new Map();
  state.units.forEach((unit) => {
    if (unit.transportedByUnitId || unit.dockedOnCarrierId || unit.type === 'mine') return;
    const territoryId = WorldMap.getTerritoryAt(state, unit.row, unit.col);
    if (!territoryId) return;
    if (WorldMap.isFootTroop(unit)) {
      const map = unit.owner === player ? mineIn : isEnemy(unit.owner) ? enemyIn : null;
      if (map) map.set(territoryId, (map.get(territoryId) || 0) + 1);
    } else if (isEnemy(unit.owner) && unit.type !== 'dock') {
      // Docks don't stop troops: they come with the land.
      enemyStructuresIn.set(territoryId, (enemyStructuresIn.get(territoryId) || 0) + 1);
    }
  });

  // Enemy troops that could strike each territory next turn. Each battle is fought
  // from one territory, so the biggest neighbouring army counts in full and the
  // rest at half: counting them all in full froze both sides behind ever-growing
  // stacks that never dared attack.
  const threat = new Map();
  territories.forEach((island) => {
    const id = island.territoryId;
    let biggest = 0;
    let rest = 0;
    [id, ...(links[id] || [])].forEach((next) => {
      const count = enemyIn.get(next) || 0;
      if (count > biggest) {
        rest += biggest;
        biggest = count;
      } else {
        rest += count;
      }
    });
    threat.set(id, biggest + Math.ceil(rest / 2));
  });

  // Continents: how close we are, and who holds a whole one.
  const continents = new Map();
  territories.forEach((island) => {
    const entry = continents.get(island.continent) || { all: 0, mine: 0, enemy: 0, enemyTroops: 0, owners: new Set() };
    entry.all += 1;
    if (isMine(island.owner)) entry.mine += 1;
    if (isEnemy(island.owner)) entry.enemy += 1;
    entry.enemyTroops += enemyIn.get(island.territoryId) || 0;
    entry.owners.add(island.owner);
    continents.set(island.continent, entry);
  });

  // The continent to go for: high bonus, already partly ours, lightly defended, small.
  let targetContinent = null;
  let bestContinentScore = -Infinity;
  continents.forEach((entry, continent) => {
    if (entry.mine === entry.all) return;
    const bonus = WorldMap.CONTINENT_BONUS[continent] || 0;
    const presence = territories.some((island) => island.continent === continent &&
      (isMine(island.owner) || (links[island.territoryId] || []).some((next) => isMine(islandById.get(next)?.owner))));
    const score = bonus * 9 + (entry.mine / entry.all) * 70 - entry.enemyTroops * 7 - (entry.all - entry.mine) * 4 + (presence ? 25 : 0);
    if (score > bestContinentScore) {
      bestContinentScore = score;
      targetContinent = continent;
    }
  });

  const plan = {
    player, links, islandById, mineIn, enemyIn, enemyStructuresIn, threat, continents, targetContinent,
    isMine, isEnemy,
  };

  /** What taking a territory is worth to us. */
  plan.territoryValue = (id) => {
    const island = islandById.get(id);
    if (!island) return 0;
    const entry = continents.get(island.continent);
    const bonus = WorldMap.CONTINENT_BONUS[island.continent] || 0;
    let value = 20 + (island.value || 1) * 6;
    if (island.continent === targetContinent) value += 35;
    if (entry) {
      value += (entry.mine / entry.all) * 40;
      // The last piece of a continent.
      if (!isMine(island.owner) && entry.mine === entry.all - 1) value += 120 + bonus * 15;
      // Breaking an enemy's continent bonus.
      if (isEnemy(island.owner) && entry.enemy === entry.all) value += 70 + bonus * 12;
    }
    if (isEnemy(island.owner)) value += 15;
    if (island.hasDock && !isMine(island.owner)) value += 30; // its dock's income comes with it
    return value;
  };

  /** How many more troops a territory of ours needs to hold against its neighbours. */
  plan.need = (id, delta = 0) => (threat.get(id) || 0) + 1 - ((mineIn.get(id) || 0) + delta);

  plan.isFrontier = (id) => (links[id] || []).some((next) => !isMine(islandById.get(next)?.owner));

  byPlayer.set(player, plan);
  return plan;
}

/** World map: moves only this map has, added to the normal list. */
function getCpuWorldExtraActions(state, player) {
  const actions = [];
  const plan = getCpuWorldPlan(state, player);

  if (state.phase === 'action') {
    // Marines aboard ships can land on any coast next to them.
    state.units
      .filter((unit) => unit.owner === player && WorldMap.isFootTroop(unit) && unit.transportedByUnitId && !unit.movedThisTurn)
      .forEach((unit) => {
        getValidMovesForUnit(unit, state)
          .filter(([row, col]) => (row !== unit.row || col !== unit.col) && WorldMap.getTerritoryAt(state, row, col))
          .forEach(([row, col]) => actions.push({ type: 'move', unitId: unit.id, toRow: row, toCol: col }));
      });

    // Amphibious assaults: troops aboard ships storming an enemy army on the shore.
    state.units
      .filter((unit) => unit.owner === player && WorldMap.isFootTroop(unit) && unit.transportedByUnitId && canUnitInitiateManualAttack(unit))
      .forEach((unit) => {
        getAttackableTargets(unit, state).forEach((target) => {
          if (WorldMap.isRiskBattle(unit, target, state)) {
            actions.push({ type: 'attack', attackerId: unit.id, attackerIds: [unit.id], targetId: target.id });
          }
        });
      });

    // Armies: march everything but one out of a territory together.
    const byTerritory = new Map();
    state.units.forEach((unit) => {
      if (unit.owner !== player || !WorldMap.isTroopOnLand(unit, state)) return;
      const id = WorldMap.getTerritoryAt(state, unit.row, unit.col);
      if (!byTerritory.has(id)) byTerritory.set(id, []);
      byTerritory.get(id).push(unit);
    });
    byTerritory.forEach((troops) => {
      const ready = troops.filter((unit) => !unit.movedThisTurn);
      const marching = ready.length === troops.length ? ready.slice(1) : ready;
      if (marching.length < 2) return;
      const seen = new Set();
      getValidMovesForGroup(marching, state).forEach(([row, col]) => {
        const id = WorldMap.getTerritoryAt(state, row, col);
        if (!id || id === WorldMap.getTerritoryAt(state, marching[0].row, marching[0].col) || seen.has(id)) return;
        seen.add(id);
        actions.push({ type: 'move_convoy', unitIds: marching.map((unit) => unit.id), toRow: row, toCol: col });
        // A big army can also send a detachment sized to hold the new ground.
        const detachment = Math.max(2, (plan.threat.get(id) || 0) + 2);
        if (detachment < marching.length) {
          actions.push({ type: 'move_convoy', unitIds: marching.slice(0, detachment).map((unit) => unit.id), toRow: row, toCol: col });
        }
      });
    });
  }

  if (state.phase === 'build') {
    const bank = state.players?.[player]?.bank ?? 0;
    // Marines raised straight onto our border territories.
    if (bank >= (currentUnitRules?.marine?.cost ?? 1)) {
      const seen = new Set();
      WorldMap.getReinforcementCells(state, player, areOwnersAllied).forEach((cell) => {
        const id = WorldMap.getTerritoryAt(state, cell.row, cell.col);
        if (seen.has(id) || !plan.isFrontier(id)) return;
        seen.add(id);
        actions.push({ type: 'build_unit', unitType: 'marine', row: cell.row, col: cell.col, worldDrop: true, territoryId: id });
      });
    }

    // Regroup: interior troops to the border that needs them most.
    if (WorldMap.canFortifyThisTurn(state, player)) {
      const byTerritory = new Map();
      state.units.forEach((unit) => {
        if (unit.owner !== player || !WorldMap.isTroopOnLand(unit, state)) return;
        const id = WorldMap.getTerritoryAt(state, unit.row, unit.col);
        if (!byTerritory.has(id)) byTerritory.set(id, []);
        byTerritory.get(id).push(unit);
      });
      byTerritory.forEach((troops, from) => {
        if (troops.length < 2) return;
        const spare = plan.isFrontier(from) ? Math.max(0, -plan.need(from)) : troops.length - 1;
        if (spare <= 0) return;
        const group = troops.slice(0, Math.min(spare, troops.length - 1));
        const seen = new Set();
        WorldMap.getFortifyCells(group, state, areOwnersAllied).forEach((cell) => {
          const id = WorldMap.getTerritoryAt(state, cell.row, cell.col);
          if (seen.has(id)) return;
          seen.add(id);
          actions.push({ type: 'fortify', unitIds: group.map((unit) => unit.id), toRow: cell.row, toCol: cell.col, from, to: id });
        });
      });
    }
  }

  return actions;
}

/** Strategic score for world-map troop actions, or null to use the normal score. */
function evaluateCpuWorldAction(state, action, difficulty) {
  const player = state.activePlayer;
  const plan = getCpuWorldPlan(state, player);
  const sharp = difficulty === 'hard' ? 1.15 : difficulty === 'easy' ? 0.7 : 1;

  if (action.type === 'fortify') {
    const moving = action.unitIds.length;
    const gain = plan.need(action.to) * 22 + (plan.isFrontier(action.to) ? 30 : -40) + (plan.islandById.get(action.to)?.continent === plan.targetContinent ? 15 : 0);
    const loss = plan.isFrontier(action.from) ? Math.max(0, plan.need(action.from, -moving)) * 30 : 0;
    return (gain - loss + moving * 6) * sharp;
  }

  if (action.type === 'build_unit' && action.unitType === 'marine') {
    const id = action.worldDrop ? action.territoryId : WorldMap.getTerritoryAt(state, action.row, action.col);
    const need = id ? plan.need(id) : 0;
    // A stand-off: our army here is already big and the enemy's beside it only keeps pace, so one more Marine
    // changes nothing, and two sides doing this every turn mass hundreds without ever attacking. Save the money
    // instead (a ship to hunt their carrier or a landing on empty islands scores well once it's affordable).
    // A real gap (they outnumber us by more than a quarter) is still filled.
    const mine = plan.mineIn.get(id) || 0;
    if (!cpuStandoffSaveOff.has(player)) {
      if (id && mine >= CPU_STANDOFF_STACK && need <= Math.ceil(mine / 4)) return -15;
      // Marines raised at the shipyard stand on its water until a ship carries them. With two or more already
      // waiting there, another one is money thrown away (games were seen with 70 Marines parked at a yard and
      // nothing else built for 40 turns): save it, so a transport or a warship can be bought.
      if (!id && state.units.filter((unit) => unit.owner === player && unit.hp > 0 && WorldMap.isFootTroop(unit) &&
        !unit.transportedByUnitId && !WorldMap.getTerritoryAt(state, unit.row, unit.col)).length >= 2) return -15;
    }
    if (!action.worldDrop) return 10; // Marines at the shipyard are slow on this map; raise them on land.
    const opportunity = (plan.links[id] || [])
      .filter((next) => !plan.isMine(plan.islandById.get(next)?.owner))
      .reduce((best, next) => Math.max(best, plan.territoryValue(next)), 0);
    return (95 + Math.max(0, need) * 30 + opportunity * 0.5) * sharp;
  }

  const movingUnits = action.type === 'move'
    ? [state.units.find((unit) => unit.id === action.unitId)].filter(Boolean)
    : action.type === 'move_convoy'
      ? action.unitIds.map((id) => state.units.find((unit) => unit.id === id)).filter(Boolean)
      : [];
  if (movingUnits.length && movingUnits.every((unit) => WorldMap.isFootTroop(unit))) {
    const to = WorldMap.getTerritoryAt(state, action.toRow, action.toCol);
    if (!to) return null; // boarding a ship: leave it to the normal rules
    const from = movingUnits[0].transportedByUnitId ? null : WorldMap.getTerritoryAt(state, movingUnits[0].row, movingUnits[0].col);
    if (from === to) return -60;
    const n = movingUnits.length;
    const target = plan.islandById.get(to);
    const exposure = from && plan.isMine(plan.islandById.get(from)?.owner)
      ? Math.max(0, plan.need(from, -n)) * (plan.islandById.get(from)?.continent === plan.targetContinent ? 30 : 22)
      : 0;
    if (target && !plan.isMine(target.owner) && !(plan.enemyIn.get(to) || 0) && !(plan.enemyStructuresIn.get(to) || 0)) {
      // Taking ground. Bring enough to hold it against what borders it.
      const holdBonus = Math.min(n, (plan.threat.get(to) || 0) + 1) * 14;
      const overkill = Math.min(80, Math.max(0, n - ((plan.threat.get(to) || 0) + 2)) * 8);
      return (170 + plan.territoryValue(to) + holdBonus - overkill - exposure) * sharp;
    }
    if (target && plan.isMine(target.owner)) {
      // Credit only what these troops add where they go and take from where they
      // leave. (Scoring the whole surplus made every single Marine stepping out of
      // a big army worth thousands, so turns went on trickling troops about.)
      const filled = Math.min(n, Math.max(0, plan.need(to))) * 20;
      const fromSurplus = from ? Math.min(n, Math.max(0, -plan.need(from))) * 3 : 0;
      const leftShort = from ? Math.max(0, plan.need(from, -n)) * 12 : 0;
      return (filled + fromSurplus - leftShort - 15 - exposure * 0.5) * sharp;
    }
    return -30;
  }

  // Troops against troops: a Risk battle, judged by its real odds.
  if (action.type === 'attack') {
    const attacker = state.units.find((unit) => unit.id === action.attackerId);
    const target = state.units.find((unit) => unit.id === action.targetId);
    if (attacker && target && WorldMap.isRiskBattle(attacker, target, state)) {
      const armies = WorldMap.getRiskArmies(state, attacker, target, areOwnersAllied);
          const odds = WorldMap.getRiskBattleOdds(WorldMap.countTroopTypes(armies.attackers), WorldMap.countTroopTypes(armies.defenders), armies.from !== armies.to && !armies.amphibious);
      const prize = plan.territoryValue(armies.to) + (plan.isMine(plan.islandById.get(armies.to)?.owner) ? 120 : 60);
      // Losing an army on the border also opens our own territory.
      const exposure = plan.isMine(plan.islandById.get(armies.from)?.owner) ? Math.max(0, plan.need(armies.from, -Math.round(odds.aLoss))) * 15 : 0;
      const score = odds.win * prize + odds.dLoss * 22 - odds.aLoss * 26 - exposure;
      return (odds.win < (difficulty === 'easy' ? 0.3 : 0.45) ? Math.min(score, -10) : score) * sharp;
    }
  }

  if (action.type === 'capture_island') {
    const id = WorldMap.getTerritoryAt(state, action.islandRow, action.islandCol);
    return id ? (140 + plan.territoryValue(id)) * sharp : null;
  }

  return null;
}

/** Extra pull on world-map attacks: clear the way into territory we want. */
function getCpuWorldAttackBonus(state, action) {
  const target = state.units.find((unit) => unit.id === action.targetId);
  if (!target) return 0;
  const id = WorldMap.getTerritoryAt(state, target.row, target.col);
  if (!id) return 0;
  const plan = getCpuWorldPlan(state, state.activePlayer);
  const defenders = (plan.enemyIn.get(id) || 0) + (plan.enemyStructuresIn.get(id) || 0);
  let bonus = plan.territoryValue(id) * 0.6;
  if (defenders <= 1) bonus += 50; // last defender: the territory opens up
  if (plan.isMine(plan.islandById.get(id)?.owner)) bonus += 60; // throw invaders out
  return bonus;
}

/** Transports with Marines aboard head for the best landing on the target continent. */
function getCpuWorldTransportBonus(state, action) {
  if (action.type !== 'move') return 0;
  const ship = state.units.find((unit) => unit.id === action.unitId);
  if (!ship || WorldMap.isFootTroop(ship)) return 0;
  const aboard = state.units.filter((unit) => unit.transportedByUnitId === ship.id && WorldMap.isFootTroop(unit)).length;
  if (!aboard) return 0;
  const plan = getCpuWorldPlan(state, state.activePlayer);
  const lookup = WorldMap.getCellTerritoryLookup(state);
  let best = null;
  state.islands.forEach((island) => {
    if (!island.territoryId || plan.isMine(island.owner) || (plan.enemyIn.get(island.territoryId) || 0) > aboard) return;
    const value = plan.territoryValue(island.territoryId);
    (lookup.cellsById.get(island.territoryId) || []).forEach((cell) => {
      const before = Math.max(Math.abs(cell.row - ship.row), Math.abs(cell.col - ship.col));
      const after = Math.max(Math.abs(cell.row - action.toRow), Math.abs(cell.col - action.toCol));
      const score = value - after * 12;
      if (!best || score > best.score) best = { score, before, after, value };
    });
  });
  if (!best) return 0;
  return (best.before - best.after) * 22 + (best.after <= 1 ? 40 + best.value * 0.3 : 0);
}

// Hook the world layer into the general CPU. (Tests can switch it off per seat to compare.)
const cpuWorldStrategyOff = new Set();
// Stand-off saving (see the Marine drop above): the army size from which a drop that only keeps pace is skipped.
// Tests can switch it off per seat (tests/e2e/world-standoff-bench.mjs).
const CPU_STANDOFF_STACK = 8;
const cpuStandoffSaveOff = new Set();
const usesCpuWorldStrategy = (state, player) => WorldMap.isWorldState(state) && !cpuWorldStrategyOff.has(player);
const getLegalActionsBase = getLegalActions;
getLegalActions = function getLegalActionsWithWorld(state, player) {
  const actions = getLegalActionsBase(state, player);
  if (!usesCpuWorldStrategy(state, player)) return actions;
  return actions.concat(getCpuWorldExtraActions(state, player));
};

const evaluateActionBase = evaluateAction;
evaluateAction = function evaluateActionWithWorld(state, action, difficulty = localCpuDifficulty) {
  if (!usesCpuWorldStrategy(state, state.activePlayer)) return evaluateActionBase(state, action, difficulty);
  const world = evaluateCpuWorldAction(state, action, difficulty);
  if (world !== null) return world;
  let score = evaluateActionBase(state, action, difficulty);
  if (action.type === 'attack') score += getCpuWorldAttackBonus(state, action);
  score += getCpuWorldTransportBonus(state, action);
  return score;
};
