function clearCpuTurnTimer() {
  if (cpuTurnTimer) {
    window.clearTimeout(cpuTurnTimer);
    cpuTurnTimer = null;
  }
}

function getCpuPhaseActionLimit(state) {
  // The world map has armies to march and Marines to raise: allow more per phase.
  // (Raised once the CPU's choices got fast enough: a big army used to run out
  // of actions with troops still waiting to move.)
  if (state && WorldMap.isWorldState(state)) {
    return state.phase === 'build' ? 30 : 60;
  }
  return state?.phase === 'build' ? 6 : 20;
}

function getCpuPhaseActionKey(state) {
  if (!state) {
    return '';
  }
  return `${state.turn}:${state.activePlayer}:${state.phase}`;
}

function getCpuDifficultyProfile(difficulty = localCpuDifficulty) {
  if (difficulty === 'easy') {
    return { topPoolSize: 6, noise: 65, minimumScoreToAct: -20 };
  }

  if (difficulty === 'hard') {
    return { topPoolSize: 2, noise: 4, minimumScoreToAct: -5 };
  }

  return { topPoolSize: 4, noise: 24, minimumScoreToAct: -10 };
}

function getControlledPlayerNumbers() {
  if (isLocalMode()) {
    return Array.isArray(localControlledPlayerNumbers) ? localControlledPlayerNumbers : [];
  }

  return Array.isArray(localControlledPlayerNumbers) ? localControlledPlayerNumbers : [];
}

function getCpuControlledPlayers() {
  if (isLocalMode()) {
    return Array.isArray(localCpuPlayerNumbers) ? localCpuPlayerNumbers : [];
  }

  return Array.isArray(localCpuPlayerNumbers) ? localCpuPlayerNumbers : [];
}

function getCpuControlledPlayer() {
  return getCpuControlledPlayers().find((playerNumber) => currentGameState?.activePlayer === playerNumber)
    || getCpuControlledPlayers()[0]
    || null;
}

function getCpuThinkingLabel() {
  const cpuPlayer = getCpuControlledPlayer();
  return (cpuPlayer && currentPlayerNames[cpuPlayer]) || 'CPU';
}

function getCpuBuildAnchor(state, player) {
  if (!player) {
    return null;
  }

  // The same yard both engines build and refit at (getBuildAnchorForPlayer, the server's
  // build_unit / buy_* handlers): in harbor town the one yard while an ally holds it, otherwise the
  // fleet's OWN yard, never a teammate's (refits planned there were refused).
  if (state.objectiveMode === 'harbor_town') {
    return state.shipyards?.find((shipyard) => areOwnersAllied(state, shipyard.player, player)) || null;
  }

  return state.shipyards?.find((shipyard) => shipyard.player === player)
    || currentMapData?.shipyards?.find((shipyard) => shipyard.player === player)
    || null;
}

function getCpuHomeShipyard(state, player) {
  return getCpuBuildAnchor(state, player);
}

/**
 * The player's aircraft with nothing to strike: no enemy it can see within one move and a shot
 * (drones and planes landed on a carrier don't count). Hard keeps these from piling up.
 */
function getCpuIdleAircraftCount(state, player) {
  const enemies = state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, player) && unit.hp > 0
    && !unit.dockedOnCarrierId && !unit.transportedByUnitId && !getUnitRule(unit).isStructure
    && unit.type !== 'mine' && unit.type !== 'iceberg' && isUnitVisibleToOwner(state, player, unit));
  return state.units.filter((unit) => {
    if (unit.owner !== player || !unit.isAircraft || unit.type === 'drone' || unit.hp <= 0) return false;
    if (unit.dockedOnCarrierId || unit.transportedByUnitId) return false;
    const reach = getMovementAllowance(unit) + Math.max(1, getMaxAttackRange(unit, state) || 0);
    return !enemies.some((enemy) => getDistance(unit.row, unit.col, enemy.row, enemy.col) <= reach);
  }).length;
}

function getCpuMarinePickupCapacityAtShipyard(state, player) {
  const shipyard = getCpuBuildAnchor(state, player);
  if (!shipyard) {
    return 0;
  }

  return state.units
    .filter(
      (unit) =>
        unit.owner === player &&
        unit.row === shipyard.row &&
        unit.col === shipyard.col &&
        canUnitTransportMarine(unit),
    )
    .reduce((total, unit) => {
      const capacity = getMarineCapacity(unit);
      const embarked = getTransportedMarinesForUnit(state, unit.id).length;
      return total + Math.max(capacity - embarked, 0);
    }, 0);
}

function getCpuLooseMarinesAtShipyard(state, player) {
  const shipyard = getCpuBuildAnchor(state, player);
  if (!shipyard) {
    return 0;
  }

  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      (unit.type === 'marine' || unit.type === 'marine_raider') &&
      !unit.transportedByUnitId &&
      unit.row === shipyard.row &&
      unit.col === shipyard.col,
  ).length;
}

function getCarrierCountForPlayer(state, player) {
  return state.units.filter((unit) => unit.owner === player && unit.type === 'carrier').length;
}

function getCpuUnitValue(unit) {
  const rule = currentUnitRules?.[unit.type];
  const baseCost = rule?.cost ?? 0;
  let value = baseCost * 5 + (unit.maxHp || 1) * 4 + (getUnitAttackDice(unit, null, currentGameState) || 0) * 3;

  switch (unit.type) {
    case 'carrier':
      value += 90;
      break;
    case 'submarine':
      value += 28;
      break;
    case 'destroyer':
      value += 26;
      break;
    case 'frigate':
      value += 22;
      break;
    case 'cruiser':
      value += 30;
      break;
    case 'amphibious':
      value += 30;
      break;
    case 'swcc':
      value += 34;
      break;
    case 'marine':
      value += 12;
      break;
    case 'marine_raider':
      value += 20;
      break;
    case 'plane':
      value += 20;
      break;
    case 'f35':
      value += 26;
      break;
    case 'f22':
      value += 30;
      break;
    case 'helicopter':
      value += 18;
      break;
    case 'tower':
      value += 16;
      break;
    case 'dock':
      value += 15;
      break;
    case 'seal':
      value += 24;
      break;
    default:
      break;
  }

  if (unit.carryingFlagOwner) {
    value += 140;
  }

  if (hasSealMarker(unit, currentGameState)) {
    value += 24;
  }

  return value;
}

function getCpuLooseFriendlyMarines(state, player) {
  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      (unit.type === 'marine' || unit.type === 'marine_raider') &&
      !unit.transportedByUnitId &&
      !unit.dockedOnCarrierId,
  );
}

function getCpuMarineTransportVacancy(state, unit) {
  if (!canUnitTransportMarine(unit)) {
    return 0;
  }

  return Math.max(
    0,
    unit.type === 'swcc'
      ? 1 - getTransportedInfantryCountForUnit(state, unit.id)
      : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length,
  );
}

function getCpuEnemyPlayers(state, player) {
  return getPlayerNumbersFromState(state).filter((candidate) => !areOwnersAllied(state, candidate, player));
}

function getCpuPrimaryEnemyPlayer(state, player) {
  const enemies = getCpuEnemyPlayers(state, player);
  return enemies[0] || (player === 1 ? 2 : 1);
}

function isCpuEnemyOwner(state, owner, player) {
  return !areOwnersAllied(state, owner, player);
}

function getCpuHarborTownShipyard(state) {
  if (state?.objectiveMode !== 'harbor_town') {
    return null;
  }
  return state.shipyards?.[0] || null;
}

// Harbor Town: squares a ship sails from each water square to the central yard, going round land
// (moves cost as in findReachableTiles: 1 a side step, 2 a diagonal, so 4-way steps give the same count).
// Squares the sea doesn't reach fall back to the straight line plus a margin. Cached per board.
const cpuHarborSeaDistanceCache = new WeakMap();
function getCpuHarborSeaDistance(state, yard, row, col) {
  let distances = cpuHarborSeaDistanceCache.get(state);
  if (!distances || distances.yardKey !== getTileKey(yard.row, yard.col)) {
    distances = new Map([[getTileKey(yard.row, yard.col), 0]]);
    distances.yardKey = getTileKey(yard.row, yard.col);
    const queue = [[yard.row, yard.col]];
    for (let index = 0; index < queue.length; index += 1) {
      const [fromRow, fromCol] = queue[index];
      const nextDistance = distances.get(getTileKey(fromRow, fromCol)) + 1;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([rowDelta, colDelta]) => {
        const nextRow = fromRow + rowDelta;
        const nextCol = fromCol + colDelta;
        const key = getTileKey(nextRow, nextCol);
        if (distances.has(key) || !isWithinBounds(state, nextRow, nextCol) || !isWaterTile(state, nextRow, nextCol)) {
          return;
        }
        distances.set(key, nextDistance);
        queue.push([nextRow, nextCol]);
      });
    }
    cpuHarborSeaDistanceCache.set(state, distances);
  }
  const distance = distances.get(getTileKey(row, col));
  return distance === undefined ? getDistance(row, col, yard.row, yard.col) + 24 : distance;
}

function isCpuHarborTownFriendlyPlayer(state, player) {
  if (state?.objectiveMode !== 'harbor_town') {
    return false;
  }
  return (state.gauntletFriendlyPlayers || [1]).some((friendlyPlayer) => areOwnersAllied(state, friendlyPlayer, player));
}

// How many enemy units can hit something on each tile. Worked out once per
// state and player (it was redone for every candidate move, which dominated
// CPU thinking time on crowded boards).
const cpuThreatCountCache = new WeakMap();
/* Per-state caches for the CPU: the same questions get asked for every candidate move. */
const cpuReachCache = new WeakMap();
function getCpuReach(unit, state) {
  let byUnit = cpuReachCache.get(state);
  if (!byUnit) {
    byUnit = new Map();
    cpuReachCache.set(state, byUnit);
  }
  const key = `${unit.id}|${unit.row},${unit.col}`;
  if (!byUnit.has(key)) byUnit.set(key, findReachableTiles(unit, state));
  return byUnit.get(key);
}

function getCpuShortestMoveDistance(unit, state, row, col) {
  return getCpuReach(unit, state).minDistanceToTile.get(getTileKey(row, col));
}

const cpuSupportCache = new WeakMap();
function hasCpuSupportAt(state, unit, row, col) {
  let byKey = cpuSupportCache.get(state);
  if (!byKey) {
    byKey = new Map();
    cpuSupportCache.set(state, byKey);
  }
  const key = `${unit.id}|${row},${col}`;
  if (!byKey.has(key)) byKey.set(key, hasCompatibleSupportTransport(state, unit, row, col));
  return byKey.get(key);
}

function getCpuEnemyThreatCountAtTile(state, player, row, col) {
  let byPlayer = cpuThreatCountCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuThreatCountCache.set(state, byPlayer);
  }
  let counts = byPlayer.get(player);
  if (!counts || counts.unitCount !== state.units.length) {
    counts = new Map();
    counts.unitCount = state.units.length;
    // World map armies: every troop in a stack reaches the same squares, so ask once per stack.
    const stackTiles = new Map();
    state.units.forEach((unit) => {
      if (areOwnersAllied(state, unit.owner, player) || unit.dockedOnCarrierId || unit.transportedByUnitId) {
        return;
      }
      const stackKey = WorldMap.isFootTroop(unit) ? `${unit.owner}|${unit.type}|${unit.row},${unit.col}|${unit.hasActed ? 1 : 0}` : null;
      let tiles = stackKey ? stackTiles.get(stackKey) : null;
      if (!tiles) {
        tiles = new Set(getAttackableTargets(unit, state).map((target) => `${target.row},${target.col}`));
        if (stackKey) stackTiles.set(stackKey, tiles);
      }
      tiles.forEach((key) => counts.set(key, (counts.get(key) || 0) + 1));
    });
    byPlayer.set(player, counts);
  }
  return counts.get(`${row},${col}`) || 0;
}

function getCpuBestCarrierTarget(state, player) {
  const enemyCarriers = state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, player) && unit.type === 'carrier');
  if (enemyCarriers.length === 0) {
    // In fog with no enemy carrier in sight, head for where one was last seen (the freshest
    // sighting, nearest home among equals), else for where the enemy fleets come from: the
    // nearest enemy shipyard (on the map for everyone), as a person would.
    if (!state.cpuFogView) return null;
    const home = getCpuHomeShipyard(state, player);
    const remembered = (state.cpuLastSeenCarriers || []).filter((sighting) => isCpuEnemyOwner(state, sighting.owner, player));
    if (remembered.length) {
      const freshest = Math.max(...remembered.map((sighting) => sighting.turn));
      const fresh = remembered.filter((sighting) => sighting.turn === freshest);
      return home
        ? fresh.sort((a, b) => getDistance(a.row, a.col, home.row, home.col) - getDistance(b.row, b.col, home.row, home.col))[0]
        : fresh[0];
    }
    const yards = getCpuEnemyPlayers(state, player).map((owner) => getCpuHomeShipyard(state, owner)).filter(Boolean);
    if (!yards.length) return null;
    return home
      ? yards.sort((a, b) => getDistance(a.row, a.col, home.row, home.col) - getDistance(b.row, b.col, home.row, home.col))[0]
      : yards[0];
  }

  const ownShipyard = getCpuHomeShipyard(state, player);
  if (!ownShipyard) {
    return enemyCarriers[0];
  }

  return enemyCarriers.slice().sort(
    (a, b) =>
      getDistance(a.row, a.col, ownShipyard.row, ownShipyard.col) -
      getDistance(b.row, b.col, ownShipyard.row, ownShipyard.col),
  )[0];
}

function getCpuZombieInfectionTargets(state, player) {
  if (!isZombieMode(state) || !isZombieOwner(state, player)) {
    return [];
  }

  return state.units.filter(
    (unit) =>
      !areOwnersAllied(state, unit.owner, player) &&
      canZombieInfectUnit(unit) &&
      unit.hp > 0 &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
}

function getCpuZombieMovePressure(state, unit, action, player) {
  const targets = getCpuZombieInfectionTargets(state, player);
  if (targets.length === 0) {
    return 0;
  }

  const currentDistance = Math.min(
    ...targets.map((target) => getDistance(unit.row, unit.col, target.row, target.col)),
  );
  const nextDistance = Math.min(
    ...targets.map((target) => getDistance(action.toRow, action.toCol, target.row, target.col)),
  );
  let score = (currentDistance - nextDistance) * 150;
  const projectedUnit = { ...unit, row: action.toRow, col: action.toCol };
  const adjacentTargets = targets.filter(
    (target) => getDistance(action.toRow, action.toCol, target.row, target.col) === 1,
  );

  if (adjacentTargets.length > 0) {
    score += 520;
    const attackableTargets = adjacentTargets.filter(
      (target) =>
        getUnitAttackDice(projectedUnit, target, state) > 0 &&
        canAttackTarget(projectedUnit, target, state),
    );
    if (attackableTargets.length > 0) {
      score += 280 + Math.max(
        ...attackableTargets.map(
          (target) => getCpuUnitValue(target) + Math.max(0, 4 - target.hp) * 45,
        ),
      );
    }
  } else if (nextDistance === 2) {
    score += 170;
  }

  if (nextDistance > currentDistance) {
    score -= 260;
  }

  return score;
}

function getCpuPirateTarget(state, player) {
  const pirates = state.units.filter(
    (unit) => isPirateOwner(unit.owner, unit.type) && unit.type === 'pirate' && !unit.dockedOnCarrierId && !unit.transportedByUnitId,
  );
  if (pirates.length === 0) {
    return null;
  }

  const ownUnits = state.units.filter(
    (unit) =>
      unit.owner === player &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      unit.type !== 'dock' &&
      unit.type !== 'tower' &&
      unit.type !== 'mine',
  );

  if (ownUnits.length === 0) {
    return pirates[0];
  }

  return pirates.slice().sort((a, b) => {
    const aDistance = Math.min(...ownUnits.map((unit) => getDistance(unit.row, unit.col, a.row, a.col)));
    const bDistance = Math.min(...ownUnits.map((unit) => getDistance(unit.row, unit.col, b.row, b.col)));
    if (aDistance !== bDistance) {
      return aDistance - bDistance;
    }
    return a.hp - b.hp;
  })[0];
}

function getCpuIslandTarget(state, player) {
  const islands = state.islands.filter((island) => !island.owner || !areOwnersAllied(state, island.owner, player));
  if (islands.length === 0) {
    return null;
  }

  const ownShipyard = getCpuHomeShipyard(state, player);

  return islands.slice().sort((a, b) => {
    const aDistance = ownShipyard ? getDistance(ownShipyard.row, ownShipyard.col, a.row, a.col) : 0;
    const bDistance = ownShipyard ? getDistance(ownShipyard.row, ownShipyard.col, b.row, b.col) : 0;
    const aScore =
      (a.owner && !areOwnersAllied(state, a.owner, player) ? 40 : 0) +
      (a.value >= 3 ? 240 : a.value === 2 ? 150 : 10) +
      (a.hasDock ? 30 : 0) -
      aDistance * (a.value >= 2 ? 10 : 18);
    const bScore =
      (b.owner && !areOwnersAllied(state, b.owner, player) ? 40 : 0) +
      (b.value >= 3 ? 240 : b.value === 2 ? 150 : 10) +
      (b.hasDock ? 30 : 0) -
      bDistance * (b.value >= 2 ? 10 : 18);
    if (aScore !== bScore) {
      return bScore - aScore;
    }
    if (a.value !== b.value) {
      return b.value - a.value;
    }
    if (aDistance !== bDistance) {
      return aDistance - bDistance;
    }
    return 0;
  })[0];
}

function getCpuIslandPressureScore(state, island, player) {
  if (!island) {
    return 0;
  }

  const ownShipyard = getCpuHomeShipyard(state, player);
  const distanceFromShipyard = ownShipyard ? getDistance(ownShipyard.row, ownShipyard.col, island.row, island.col) : 0;
  let score = (island.value >= 3 ? 220 : island.value === 2 ? 140 : 12) + (island.storedResources || 0) * 10;

  if (island.owner && !areOwnersAllied(state, island.owner, player)) {
    score += 34;
  }

  if (island.hasDock) {
    score += 34;
  }

  if (island.hasTower) {
    score += 16;
  }

  if (island.value <= 1) {
    score -= 35;
  }

  score -= distanceFromShipyard * (island.value >= 2 ? 8 : 16);

  if (state.hill && island.row === state.hill.row && island.col === state.hill.col) {
    score += 140;
  }

  return score;
}

function getCpuEscortAnchorUnits(state, player) {
  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      (unit.type === 'carrier' || unit.type === 'amphibious'),
  );
}

function getCpuBestEscortTarget(state, player) {
  const anchors = getCpuEscortAnchorUnits(state, player);
  if (anchors.length === 0) {
    return null;
  }

  const scored = anchors.map((unit) => {
    const localDestroyers = getTileUnits(state, unit.row, unit.col).filter(
      (candidate) => areOwnersAllied(state, candidate.owner, player) && candidate.type === 'destroyer',
    ).length;
    const nearbyThreat = state.units.filter((candidate) => {
      if (areOwnersAllied(state, candidate.owner, player) || candidate.dockedOnCarrierId || candidate.transportedByUnitId) {
        return false;
      }

      const distance = getDistance(candidate.row, candidate.col, unit.row, unit.col);
      return distance <= 4;
    }).length;

    let score = unit.type === 'carrier' ? 70 : 46;
    score += nearbyThreat * 20;
    score -= localDestroyers * 26;

    return { unit, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score > 0 ? scored[0].unit : null;
}

/*
 * A fleet that is far ahead stops sitting on its lead. In carrier and domination free-for-alls, when this
 * fleet's worth is at least twice that of the strongest enemy fleet it can see, Hard picks a kill
 * target: the weakest enemy's nearest visible carrier (or, in fog, that enemy's shipyard). Its spare
 * escorts and idle aircraft then close in (see the "move" scoring in evaluateAction); each carrier
 * still keeps one destroyer. Only what the fleet can see counts. Cached per state and player.
 */
const CPU_PRESS_LEAD_RATIO = 2;
const cpuPressCache = new WeakMap();
function getCpuFleetWorth(unit) {
  return getCpuUnitValue(unit) * Math.max(0.25, (unit.hp || 1) / (unit.maxHp || unit.hp || 1));
}

function getCpuPressTarget(state, player) {
  if (!['carrier_elimination', 'domination'].includes(state?.objectiveMode) || isWorldMapState(state)
    || (isZombieMode(state) && isZombieOwner(state, player))) {
    return null;
  }
  let byPlayer = cpuPressCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuPressCache.set(state, byPlayer);
  }
  // Free-for-alls only: in a one-on-one (or team) battle, pressing a lead lost games (measured
  // 2026-12-10 and 2026-12-16 with tests/e2e/level-bench.mjs), so those keep the old caution.
  const seats = getPlayerNumbersFromState(state);
  if (seats.length < 3 || seats.some((seat) => seat !== player && areOwnersAllied(state, seat, player))) {
    return null;
  }
  const cacheKey = `${state.turn}|${state.units.length}`;
  const cached = byPlayer.get(player);
  if (cached && cached.key === cacheKey) return cached.result;
  const ownWorth = { value: 0, ships: [] };
  const enemyWorth = new Map();
  state.units.forEach((unit) => {
    if (unit.hp <= 0 || ['mine', 'flag_bridge', 'iceberg'].includes(unit.type) || getUnitRule(unit).isStructure) return;
    if (unit.owner === player) {
      ownWorth.value += getCpuFleetWorth(unit);
      if (!unit.isAircraft && !unit.dockedOnCarrierId && !unit.transportedByUnitId) ownWorth.ships.push(unit);
      return;
    }
    if (areOwnersAllied(state, unit.owner, player) || !isUnitVisibleToOwner(state, player, unit)) return;
    enemyWorth.set(unit.owner, (enemyWorth.get(unit.owner) || 0) + getCpuFleetWorth(unit));
  });
  getCpuEnemyPlayers(state, player).forEach((owner) => {
    if (!enemyWorth.has(owner) && state.units.some((unit) => unit.owner === owner && unit.type === 'carrier')) enemyWorth.set(owner, 0);
  });
  const strongest = Math.max(0, ...enemyWorth.values());
  let result = null;
  if (enemyWorth.size > 0 && ownWorth.ships.length >= 4 && ownWorth.value >= Math.max(1, strongest) * CPU_PRESS_LEAD_RATIO) {
    const centre = {
      row: ownWorth.ships.reduce((sum, unit) => sum + unit.row, 0) / ownWorth.ships.length,
      col: ownWorth.ships.reduce((sum, unit) => sum + unit.col, 0) / ownWorth.ships.length,
    };
    const candidates = [];
    state.units.forEach((unit) => {
      if (unit.type !== 'carrier' || !enemyWorth.has(unit.owner) || unit.dockedOnCarrierId) return;
      if (!isUnitVisibleToOwner(state, player, unit)) return;
      candidates.push({ row: unit.row, col: unit.col, owner: unit.owner, unit });
    });
    if (candidates.length === 0) {
      enemyWorth.forEach((worth, owner) => {
        const yard = getCpuHomeShipyard(state, owner);
        if (yard) candidates.push({ row: yard.row, col: yard.col, owner, unit: null });
      });
    }
    // Finish the weakest fleet first; among its carriers, the nearest.
    const rank = (candidate) => getDistance(Math.round(centre.row), Math.round(centre.col), candidate.row, candidate.col)
      + (enemyWorth.get(candidate.owner) / Math.max(1, strongest)) * 8;
    candidates.sort((a, b) => rank(a) - rank(b));
    result = candidates[0] || null;
  }
  byPlayer.set(player, { key: cacheKey, result });
  return result;
}

/** Hard (levels 3-5) in a carrier or domination free-for-all of three or more fleets, no allies. */
let CPU_FFA_DRIFT = 8;
function isCpuFreeForAllBattle(state, player, difficulty) {
  if (difficulty !== 'hard' || !['carrier_elimination', 'domination'].includes(state?.objectiveMode)
    || isWorldMapState(state) || isZombieMode(state)) return false;
  const seats = getPlayerNumbersFromState(state);
  return seats.length >= 3 && !seats.some((seat) => seat !== player && areOwnersAllied(state, seat, player));
}

function getCpuOwnEscortsOnTile(state, player, row, col) {
  return getTileUnits(state, row, col).filter(
    (candidate) => candidate.owner === player && (candidate.type === 'destroyer' || candidate.type === 'frigate'),
  ).length;
}

function getCpuCarrierEscortNeed(state, player) {
  const carriers = state.units.filter(
    (unit) =>
      unit.owner === player &&
      unit.type === 'carrier' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );

  if (carriers.length === 0) {
    return null;
  }

  const scored = carriers.map((carrier) => {
    const destroyersOnTile = getTileUnits(state, carrier.row, carrier.col).filter(
      (unit) => areOwnersAllied(state, unit.owner, player) && unit.type === 'destroyer',
    ).length;
    const nearbyThreat = state.units.filter((candidate) => {
      if (areOwnersAllied(state, candidate.owner, player) || candidate.dockedOnCarrierId || candidate.transportedByUnitId) {
        return false;
      }

      return getDistance(candidate.row, candidate.col, carrier.row, carrier.col) <= 5;
    }).length;

    return {
      carrier,
      destroyersOnTile,
      score: (destroyersOnTile === 0 ? 220 : 0) + nearbyThreat * 28 - destroyersOnTile * 40,
    };
  }).sort((a, b) => b.score - a.score);

  return scored[0] || null;
}

function getCpuEnemyFlag(state, player) {
  return (state.flags || []).find((flag) => !areOwnersAllied(state, flag.owner, player)) || null;
}

function getCpuOwnFlag(state, player) {
  return (state.flags || []).find((flag) => flag.owner === player) || null;
}

function getCpuLooseFriendlySealTargets(state, player) {
  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      unit.type === 'seal' &&
      !unit.transportedByUnitId,
  );
}

/** A move that would take a surface ship onto a mine its own side laid (it goes off under them too). */
function isCpuMoveOntoOwnSideMine(state, action, player) {
  if ((action.type !== 'move' && action.type !== 'move_convoy') || action.toRow === undefined) {
    return false;
  }
  const mine = state.units.some((unit) => unit.type === 'mine' && unit.hp > 0 && unit.row === action.toRow
    && unit.col === action.toCol && areOwnersAllied(state, unit.owner, player));
  if (!mine) {
    return false;
  }
  const ids = action.type === 'move' ? [action.unitId] : (action.unitIds || []);
  return state.units.some((unit) => ids.includes(unit.id) && !unit.isAircraft && !getUnitRule(unit)?.isAircraft
    && unit.type !== 'submarine');
}

function getCpuMinePlacementScore(state, player, row, col) {
  // Never on a yard of its own side: ships come home and are built there.
  if ((state.shipyards || []).some((yard) => yard.row === row && yard.col === col && areOwnersAllied(state, yard.player, player))) {
    return -100;
  }
  let score = 10;
  const ownShipyard = getCpuHomeShipyard(state, player);
  const enemySurfaceUnits = state.units.filter(
    (unit) =>
      !areOwnersAllied(state, unit.owner, player) &&
      !isPirateOwner(unit.owner, unit.type) &&
      !isNeutralOwner(unit.owner, unit.type) &&
      !unit.isAircraft &&
      unit.type !== 'submarine' &&
      unit.type !== 'mine' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId,
  );
  const nearbyEnemies = enemySurfaceUnits.filter((unit) => getDistance(unit.row, unit.col, row, col) <= 2).length;
  const nearbyFriendlies = state.units.filter(
    (unit) =>
      areOwnersAllied(state, unit.owner, player) &&
      !unit.isAircraft &&
      unit.type !== 'submarine' &&
      unit.type !== 'mine' &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      getDistance(unit.row, unit.col, row, col) <= 1,
  ).length;

  score += nearbyEnemies * 22;
  score -= nearbyFriendlies * 18;

  if (ownShipyard) {
    const distanceToShipyard = getDistance(row, col, ownShipyard.row, ownShipyard.col);
    if (distanceToShipyard <= 2) {
      score += 26;
    }
  }

  if (state.boardLayoutMode === 'strait') {
    score += 16;
  }

  if (state.hill && getDistance(row, col, state.hill.row, state.hill.col) <= 1) {
    score += 20;
  }

  return score;
}

function getCpuShipsAtShipyard(state, player) {
  const shipyard = getCpuBuildAnchor(state, player);
  if (!shipyard) {
    return [];
  }

  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      unit.row === shipyard.row &&
      unit.col === shipyard.col &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId &&
      isShipyardShipCapacityUnitType(unit.type),
  );
}

function getCpuCarrierAircraftCapacity(state, player) {
  return state.units
    .filter((unit) => unit.owner === player && unit.type === 'carrier' && !unit.transportedByUnitId)
    .reduce((total, carrier) => total + getCarrierAircraftCapacity(carrier), 0);
}

function getCpuCarrierAircraftCount(state, player) {
  return state.units.filter(
    (unit) =>
      unit.owner === player &&
      unit.isAircraft &&
      unit.type !== 'stealth_bomber' &&
      unit.type !== 'f22',
  ).length;
}

function canCpuCarrierRecoverAircraft(state, carrier, aircraft) {
  if (!carrier || !aircraft || carrier.owner !== aircraft.owner) {
    return false;
  }

  const allowedTypes = getTransportableAircraftTypes(carrier);
  if (!allowedTypes.includes(aircraft.type)) {
    return false;
  }

  const capacity = getCarrierAircraftCapacity(carrier);
  if (capacity <= 0) {
    return false;
  }

  const currentlyDocked = getDockedAircraftForCarrier(state, carrier.id).filter(
    (candidate) => candidate.id !== aircraft.id,
  ).length;
  return currentlyDocked < capacity;
}

function getCpuNearestAircraftLandingDistance(state, aircraft, row, col) {
  if (!aircraft?.isAircraft) {
    return Number.POSITIVE_INFINITY;
  }

  const carriers = state.units.filter(
    (unit) =>
      unit.owner === aircraft.owner &&
      unit.type !== 'flag_bridge' &&
      !unit.transportedByUnitId &&
      !unit.dockedOnCarrierId &&
      canCpuCarrierRecoverAircraft(state, unit, aircraft),
  );

  if (carriers.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.min(...carriers.map((carrier) => getDistance(row, col, carrier.row, carrier.col)));
}

function getCpuAircraftTargetsFromPosition(state, aircraft, row, col) {
  if (!aircraft?.isAircraft) {
    return [];
  }

  // Asked hundreds of times per decision (every square every plane could reach),
  // so cache it, and preview with a shallow copy instead of cloning the whole game.
  let byState = cpuAircraftPreviewCache.get(state);
  if (!byState) {
    byState = new Map();
    cpuAircraftPreviewCache.set(state, byState);
  }
  const cacheKey = `${aircraft.id}|${row},${col}`;
  if (byState.has(cacheKey)) {
    return byState.get(cacheKey);
  }
  if (!state.units.some((candidate) => candidate.id === aircraft.id)) {
    return [];
  }

  let result;
  if (aircraft.type === 'seal') {
    const previewState = cloneGameState(state);
    const previewUnit = previewState.units.find((candidate) => candidate.id === aircraft.id);
    previewUnit.row = row;
    previewUnit.col = col;
    previewUnit.dockedOnCarrierId = undefined;
    clearSealTransportLink(previewState, previewUnit);
    result = getAttackableTargets(previewUnit, previewState);
  } else {
    const previewUnit = { ...aircraft, row, col, dockedOnCarrierId: undefined, transportedByUnitId: undefined };
    const previewState = { ...state, units: state.units.map((candidate) => (candidate.id === aircraft.id ? previewUnit : candidate)) };
    result = getAttackableTargets(previewUnit, previewState);
  }
  byState.set(cacheKey, result);
  return result;
}
const cpuAircraftPreviewCache = new WeakMap();

function getCpuDroneSafeAnchors(state, player) {
  const anchors = [];
  const shipyard = getCpuHomeShipyard(state, player);
  if (shipyard) {
    anchors.push({ row: shipyard.row, col: shipyard.col });
  }

  state.units
    .filter(
      (unit) =>
        unit.owner === player &&
        !unit.isAircraft &&
        !unit.dockedOnCarrierId &&
        !unit.transportedByUnitId &&
        (unit.type === 'carrier' ||
          unit.type === 'battleship' ||
          unit.type === 'destroyer' ||
          unit.type === 'frigate'),
    )
    .forEach((unit) => anchors.push({ row: unit.row, col: unit.col }));

  return anchors;
}

function getCpuNearestDistanceToPositions(row, col, positions) {
  return positions.length > 0
    ? Math.min(...positions.map((position) => getDistance(row, col, position.row, position.col)))
    : Number.POSITIVE_INFINITY;
}

function getCpuDroneCoverageTargets(state, player, row, col) {
  return state.units.filter((unit) => {
    if (
      areOwnersAllied(state, unit.owner, player) ||
      isNeutralOwner(unit.owner, unit.type) ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId ||
      unit.type === 'mine' ||
      unit.type === 'iceberg'
    ) {
      return false;
    }

    return getDistance(row, col, unit.row, unit.col) <= 2;
  });
}

function evaluateCpuDroneMove(state, unit, action, player) {
  const enemies = state.units.filter(
    (candidate) =>
      !areOwnersAllied(state, candidate.owner, player) &&
      !isNeutralOwner(candidate.owner, candidate.type) &&
      !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId &&
      candidate.type !== 'mine' &&
      candidate.type !== 'iceberg',
  );
  const safeAnchors = getCpuDroneSafeAnchors(state, player);
  const currentEnemyDistance = getCpuNearestDistanceToPositions(unit.row, unit.col, enemies);
  const nextEnemyDistance = getCpuNearestDistanceToPositions(action.toRow, action.toCol, enemies);
  const currentSafetyDistance = getCpuNearestDistanceToPositions(unit.row, unit.col, safeAnchors);
  const nextSafetyDistance = getCpuNearestDistanceToPositions(action.toRow, action.toCol, safeAnchors);
  const distanceSpent = getCpuShortestMoveDistance(unit, state, action.toRow, action.toCol);
  const movementAvailable =
    typeof unit.remainingMove === 'number'
      ? unit.remainingMove
      : getMovementAllowance(unit);
  const remainingAfterMove = Math.max(movementAvailable - distanceSpent, 0);
  const coverageTargets = getCpuDroneCoverageTargets(state, player, action.toRow, action.toCol);
  const hasAlreadyScouted = unit.movedThisTurn || typeof unit.remainingMove === 'number';
  let score = 0;

  if (hasAlreadyScouted) {
    const currentCoverageTargets = getCpuDroneCoverageTargets(state, player, unit.row, unit.col);
    const supportsImmediateAttack = currentCoverageTargets.some((coveredTarget) =>
      state.units.some(
        (ally) =>
          areOwnersAllied(state, ally.owner, player) &&
          ally.id !== unit.id &&
          !ally.dockedOnCarrierId &&
          !ally.transportedByUnitId &&
          getAttackableTargets(ally, state).some((target) => target.id === coveredTarget.id),
      ),
    );
    score += (nextEnemyDistance - currentEnemyDistance) * 90;
    if (Number.isFinite(currentSafetyDistance) && Number.isFinite(nextSafetyDistance)) {
      score += (currentSafetyDistance - nextSafetyDistance) * 55;
    }
    if (nextSafetyDistance === 0) {
      score += 190;
    } else if (nextSafetyDistance <= 1) {
      score += 105;
    }
    if (nextEnemyDistance <= 1) {
      score -= 700;
    } else if (nextEnemyDistance === 2) {
      score -= 210;
    } else if (nextEnemyDistance >= 4) {
      score += 80;
    }
    if (remainingAfterMove <= 0 && nextEnemyDistance <= 3) {
      score -= 320;
    }
    if (supportsImmediateAttack && currentEnemyDistance > 1) {
      score -= 280;
    }
    return score;
  }

  coverageTargets.forEach((target) => {
    const targetRule = getUnitRule(target);
    const stripsStealth = Boolean(targetRule?.stealthAdjacentOnly);
    const detectsSubmergedSub = target.type === 'submarine' && target.submerged;
    score += 35 + Math.floor(getCpuUnitValue(target) * 0.2);
    if (stripsStealth) {
      score += 155;
    }
    if (detectsSubmergedSub) {
      score += 220;
    }
    if (isFogWeather(state)) {
      score += 55;
    }
  });

  if (coverageTargets.length === 0) {
    score -= 130;
  }
  if (nextEnemyDistance <= 1) {
    score -= 650;
  } else if (nextEnemyDistance === 2 && coverageTargets.length > 0) {
    score += 110;
  }

  const canWithdrawToSafety =
    Number.isFinite(nextSafetyDistance) &&
    nextSafetyDistance <= remainingAfterMove;
  if (canWithdrawToSafety) {
    score += 150;
  } else if (nextEnemyDistance <= 3) {
    score -= 260;
  }

  if (distanceSpent > 3) {
    score -= (distanceSpent - 3) * 65;
  }

  return score;
}

function getLegalBuildActions(state, player) {
  const actions = [];
  const bank = state.players?.[player]?.bank ?? 0;
  const shipyard = getCpuBuildAnchor(state, player);
  const repairCost = currentConfig?.repairCostPerHp ?? 2;

  if (state.phase !== 'build') {
    return actions;
  }

  if (shipyard) {
    Object.keys(currentUnitRules || {})
      .filter((unitType) => unitType !== 'tower' && unitType !== 'dock' && unitType !== 'pirate' && unitType !== 'iceberg' && unitType !== 'mine' && unitType !== 'flag_bridge' && unitType !== 'marine_raider')
      .forEach((unitType) => {
        const rule = currentUnitRules[unitType];
        const activeDroneCount = unitType === 'drone'
          ? state.units.filter((unit) => unit.owner === player && unit.type === 'drone').length
          : 0;
        const blockedByShipyardCapacity =
          isShipyardShipCapacityUnitType(unitType) &&
          countFriendlyShipsAtShipyard(state, player, shipyard.row, shipyard.col) + getShipyardShipBuildCount(unitType) > 3;
        if (!rule || bank < rule.cost || blockedByShipyardCapacity || activeDroneCount >= 2) {
          return;
        }

        actions.push({
          type: 'build_unit',
          unitType,
          row: shipyard.row,
          col: shipyard.col,
        });
      });

    state.units
      .filter(
        (unit) =>
          unit.owner === player &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.dockedOnCarrierId &&
          !unit.transportedByUnitId &&
          (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate'),
      )
      .forEach((unit) => {
        if (!unit.torpedoLoaded && bank >= 2) {
          actions.push({ type: 'buy_torpedo', unitId: unit.id });
        }
        // Destroyers start with their one Tomahawk aboard (tomahawkCharges 1, tomahawkLoaded unset).
        if ((unit.tomahawkCharges || 0) < 1 && bank >= 5) {
          actions.push({ type: 'buy_tomahawk', unitId: unit.id });
        }
        if (!unit.mineLoaded && bank >= 3) {
          actions.push({ type: 'buy_mine', unitId: unit.id });
        }
      });

    state.units
      .filter((unit) => unit.owner === player && unit.row === shipyard.row && unit.col === shipyard.col &&
        !unit.dockedOnCarrierId && !unit.transportedByUnitId)
      .forEach((unit) => {
        const weapon = NavalExtras.getSpecialWeapon(unit);
        if (weapon && (unit.specialCharges || 0) < weapon.charges && bank >= weapon.reloadCost) {
          actions.push({ type: 'buy_special', unitId: unit.id });
        }
      });

    state.units
      .filter(
        (unit) =>
          unit.owner === player &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.dockedOnCarrierId &&
          !unit.transportedByUnitId &&
          unit.isAircraft &&
          !unit.flareLoaded &&
          bank >= 2,
      )
      .forEach((unit) => {
        actions.push({ type: 'buy_flare', unitId: unit.id });
      });

    state.units
      .filter(
        (unit) =>
          unit.owner === player &&
          (unit.type === 'carrier' || unit.type === 'battleship') &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.admiralLoaded &&
          bank >= 9,
      )
      .forEach((unit) => {
        actions.push({ type: 'buy_admiral', unitId: unit.id });
      });

    // Repairs happen only at the fleet's own yard (applyLocalRepairCarrier and the server), not at
    // a teammate's yard or an ally-held harbor-town yard that the build anchor may point to.
    const repairYard = getCarrierRepairShipyard(state, player);
    const repairableCarrier = repairYard && state.units.find(
      (unit) =>
        unit.owner === player &&
        unit.type === 'carrier' &&
        unit.row === repairYard.row &&
        unit.col === repairYard.col &&
        unit.hp < unit.maxHp &&
        !unit.repairedThisTurn &&
        bank >= repairCost,
    );
    if (repairableCarrier) {
      actions.push({
        type: 'repair_carrier',
        unitId: repairableCarrier.id,
      });
    }
  }

  state.islands
    // Not an island its Marines took and then left: the rules refuse building there.
    .filter((island) => island.owner === player && !NavalExtras.islandNeedsMarinesToBuild(state, island, player))
    .forEach((island) => {
      if (!island.hasDock && bank >= 2) {
        actions.push({
          type: 'build_structure',
          structureType: 'dock',
          islandRow: island.row,
          islandCol: island.col,
        });
      }

      if (!island.hasTower && bank >= 3) {
        actions.push({
          type: 'build_structure',
          structureType: 'tower',
          islandRow: island.row,
          islandCol: island.col,
        });
      }
    });

  return actions;
}

function getLegalActionPhaseActions(state, player) {
  const actions = [];
  // Last-ditch rams and prize crews (see shared/naval-extras.js).
  const isEnemyOwner = (a, b) => !areOwnersAllied(state, a, b);
  state.units.forEach((unit) => {
    if (unit.owner !== player) return;
    NavalExtras.getRamTargets(unit, state, isEnemyOwner).forEach((target) => actions.push({ type: 'ram', unitId: unit.id, targetId: target.id }));
    NavalExtras.getBoardTargets(unit, state, isEnemyOwner).forEach((target) => actions.push({ type: 'board', unitId: unit.id, targetId: target.id }));
  });
  const ownUnits = state.units.filter(
    (unit) =>
      unit.owner === player &&
      (!unit.dockedOnCarrierId || unit.isAircraft) &&
      !unit.transportedByUnitId,
  );

  // World map: troops standing together in the same condition have the same
  // options. Work them out once per kind of troop, not once per Marine.
  const worldTroopClasses = WorldMap.isWorldState(state) ? new Set() : null;
  ownUnits.forEach((unit) => {
    if (worldTroopClasses && WorldMap.isFootTroop(unit)) {
      const troopClass = `${unit.type}|${unit.row},${unit.col}|${unit.movedThisTurn ? 1 : 0}${unit.hasActed ? 1 : 0}${unit.attackedThisTurn ? 1 : 0}|${unit.hp}|${unit.blitzTurn || 0}|${unit.remainingMove ?? ''}`;
      if (worldTroopClasses.has(troopClass)) return;
      worldTroopClasses.add(troopClass);
    }
    const moves = getValidMovesForUnit(unit, state)
      .filter(([row, col]) => row !== unit.row || col !== unit.col);

    moves.forEach(([row, col]) => {
      actions.push({
        type: 'move',
        unitId: unit.id,
        toRow: row,
        toCol: col,
      });
    });

    getAttackableTargets(unit, state).forEach((target) => {
      actions.push({
        type: 'attack',
        attackerId: unit.id,
        targetId: target.id,
      });
    });

    getCapturableIslandsForUnit(unit, state).forEach((island) => {
      actions.push({
        type: 'capture_island',
        unitId: unit.id,
        islandRow: island.row,
        islandCol: island.col,
      });
    });

    const loadableSeal = getLoadableSealForUnit(unit, state);
    if (loadableSeal) {
      actions.push({
        type: 'load_seal_team',
        unitId: unit.id,
        sealId: loadableSeal.id,
      });
    }

    getSealDeploymentTargetsForUnit(unit, state).forEach((target) => {
      actions.push({
        type: 'deploy_seal_team',
        unitId: unit.id,
        targetRow: target.row,
        targetCol: target.col,
      });
    });

    getTorpedoTargetsForUnit(unit, state).forEach((target) => {
      actions.push({
        type: 'fire_torpedo',
        actorId: unit.id,
        targetId: target.id,
      });
    });

    getTomahawkTargetsForUnit(unit, state).forEach((target) => {
      actions.push({
        type: 'fire_tomahawk',
        actorId: unit.id,
        targetId: target.id,
      });
    });

    // Special weapons: SM-6 salvo, Harpoon, JASSM, sensor link.
    if (NavalExtras.getSpecialWeapon(unit)) {
      NavalExtras.getSpecialTargets(state, unit, getSpecialWeaponContext(state)).forEach((target) => {
        actions.push({ type: 'fire_special', actorId: unit.id, targetId: target.id });
      });
    }

    getMinePlacementTilesForUnit(unit, state).forEach((target) => {
      actions.push({
        type: 'place_mine',
        actorId: unit.id,
        row: target.row,
        col: target.col,
      });
    });
  });

  const tileGroups = new Map();
  ownUnits.forEach((unit) => {
    const key = `${unit.row},${unit.col}`;
    if (!tileGroups.has(key)) {
      tileGroups.set(key, []);
    }
    tileGroups.get(key).push(unit);
  });

  tileGroups.forEach((tileUnits) => {
    const convoyUnits = tileUnits.filter(
      (unit) =>
        !unit.isAircraft &&
        !unit.carryingFlagOwner &&
        (!unit.carryingSealTeamId || unit.type === 'swcc') &&
        canUnitInitiateMovement(unit),
    );

    if (convoyUnits.length < 2 || convoyUnits.length > (currentConfig?.maxUnitsPerTile || 3)) {
      return;
    }

    getValidMovesForGroup(convoyUnits, state)
      .filter(([row, col]) => row !== convoyUnits[0].row || col !== convoyUnits[0].col)
      .forEach(([row, col]) => {
        actions.push({
          type: 'move_convoy',
          unitIds: convoyUnits.map((unit) => unit.id),
          toRow: row,
          toCol: col,
        });
      });
  });

  return actions;
}

function getLegalActions(state, player) {
  if (state.phase === 'build') {
    return getLegalBuildActions(state, player);
  }

  return getLegalActionPhaseActions(state, player);
}

function evaluateBuildOption(state, action, difficulty) {
  const player = state.activePlayer;
  const enemy = getCpuPrimaryEnemyPlayer(state, player);
  const unitCounts = state.units.filter((unit) => unit.owner === player).reduce((counts, unit) => {
    counts[unit.type] = (counts[unit.type] || 0) + 1;
    return counts;
  }, {});
  const enemyCounts = state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, player)).reduce((counts, unit) => {
    counts[unit.type] = (counts[unit.type] || 0) + 1;
    return counts;
  }, {});
  const ownedIslands = state.islands.filter((island) => island.owner === player);
  const ownedDockCount = ownedIslands.filter((island) => island.hasDock).length;
  const docklessOwnedIslands = ownedIslands.filter((island) => !island.hasDock).length;
  const docklessPriorityIslands = ownedIslands.filter((island) => !island.hasDock && island.value >= 2).length;

  if (action.type === 'repair_carrier') {
    const shipyard = getCarrierRepairShipyard(state, player);
    const threat = shipyard ? getCpuEnemyThreatCountAtTile(state, player, shipyard.row, shipyard.col) : 0;
    return 40 + threat * 20;
  }

  if (action.type === 'build_structure') {
    const island = getIslandAtCell(state, action.islandRow, action.islandCol);
    if (!island) {
      return -100;
    }

    if (action.structureType === 'dock') {
      return 220 +
        (island.value >= 3 ? 520 : island.value === 2 ? 360 : 24) +
        island.storedResources * 8 +
        docklessOwnedIslands * 40 +
        docklessPriorityIslands * 110 +
        (ownedDockCount === 0 ? 140 : 0) +
        (state.objectiveMode === 'capture_flag' ? -6 : 0) +
        (state.hill && island.row === state.hill.row && island.col === state.hill.col ? 110 : 0);
    }

    const nearbyEnemy = state.units.some(
      (unit) =>
        isCpuEnemyOwner(state, unit.owner, player) &&
        getDistance(unit.row, unit.col, island.row, island.col) <= 4,
    );
    return 10 + island.value * 8 + (nearbyEnemy ? 24 : 0) + (difficulty === 'hard' ? 12 : 0) - docklessPriorityIslands * 90;
  }

  if (action.type === 'buy_torpedo') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) {
      return -100;
    }
    const immediateTargets = getTorpedoTargetsForUnit(unit, state).length;
    if (immediateTargets === 0) {
      return ((enemyCounts.submarine || 0) > 0 || getCarrierCountForPlayer(state, enemy) > 0) ? -20 : -42;
    }
    return 6 + immediateTargets * 22 + getCarrierCountForPlayer(state, enemy) * 6 + ((enemyCounts.submarine || 0) > 0 ? 12 : 0);
  }

  if (action.type === 'buy_tomahawk') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) {
      return -100;
    }
    const immediateTargets = getTomahawkTargetsForUnit(unit, state).length;
    const enemyStructures = state.units.filter(
      (candidate) => isCpuEnemyOwner(state, candidate.owner, player) && (candidate.type === 'dock' || candidate.type === 'tower'),
    ).length;
    if (immediateTargets === 0) {
      return enemyStructures > 0 ? -18 : -34;
    }
    return 4 + immediateTargets * 16 + enemyStructures * 10 + (state.islands.some((island) => island.owner && !areOwnersAllied(state, island.owner, player)) ? 8 : 0);
  }

  if (action.type === 'buy_mine') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) {
      return -100;
    }
    const placementValue = getCpuMinePlacementScore(state, player, unit.row, unit.col);
    if (placementValue < 34) {
      return -38;
    }
    return -2 + Math.floor(placementValue * 0.45);
  }

  if (action.type === 'buy_special') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    const weapon = NavalExtras.getSpecialWeapon(unit);
    if (!unit || !weapon) return -100;
    const enemyNearby = state.units.some((candidate) => isCpuEnemyOwner(state, candidate.owner, player) &&
      !getUnitRule(candidate).isStructure && getDistance(candidate.row, candidate.col, unit.row, unit.col) <= 8);
    return (enemyNearby ? 20 : 12) + (weapon.charges - (unit.specialCharges || 0)) * 4;
  }

  if (action.type === 'buy_flare') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit || unit.type === 'drone') {
      return -100; // drones are unarmed scouts: flares are wasted on them
    }
    const enemyThreatNearby = state.units.some(
      (candidate) =>
        !areOwnersAllied(state, candidate.owner, player) &&
        candidate.owner !== 'pirate' &&
        !candidate.isStructure &&
        getDistance(candidate.row, candidate.col, unit.row, unit.col) <= 5,
    );
    return enemyThreatNearby ? 18 : 8;
  }

  if (action.type === 'buy_admiral') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) {
      return -100;
    }
    const nearbyAircraft = state.units.filter(
      (candidate) => candidate.owner === player && candidate.isAircraft,
    ).length;
    const escortNeed = getCpuCarrierEscortNeed(state, player);
    return 24 + nearbyAircraft * 4 + ((escortNeed?.carrier?.id === unit.id) ? 16 : 0);
  }

  if (action.type !== 'build_unit') {
    return -100;
  }

  const unitType = action.unitType;
  const cost = currentUnitRules?.[unitType]?.cost ?? 0;
  const marinePickupCapacity = getCpuMarinePickupCapacityAtShipyard(state, player);
  const looseMarinesAtShipyard = getCpuLooseMarinesAtShipyard(state, player);
  const shipsAtShipyard = getCpuShipsAtShipyard(state, player).length;
  const totalCarrierCapacity = getCpuCarrierAircraftCapacity(state, player);
  const totalCarrierAircraft = getCpuCarrierAircraftCount(state, player);
  let score = 10 - cost;

  // Aircraft with nothing in reach sit where they are turn after turn: long all-computer games
  // piled 14 helicopters on a shipyard and 31 on a destroyer group. Hard (and levels 4-5)
  // stops buying more aircraft while three or more already wait with nothing to strike.
  if (difficulty === 'hard' && currentUnitRules?.[unitType]?.isAircraft) {
    score -= Math.max(0, getCpuIdleAircraftCount(state, player) - 2) * 35;
  }

  // Diminishing returns: a mixed fleet beats a pile of one hull type.
  if (!['marine', 'drone', 'plane', 'f35', 'f22', 'helicopter'].includes(unitType)) {
    score -= Math.max(0, (unitCounts[unitType] || 0) - 2) * 9;
  }

  switch (unitType) {
    case 'battleship': {
      // Heavy guns: worth it once the yard can afford one and the enemy has ships to shell.
      const enemySurface = (enemyCounts.destroyer || 0) + (enemyCounts.frigate || 0) + (enemyCounts.carrier || 0) + (enemyCounts.amphibious || 0);
      score += 40 + Math.min(30, enemySurface * 4) + (unitCounts.battleship ? -30 : 0);
      if (difficulty === 'hard') score += 10;
      break;
    }
    case 'destroyer':
      score += 50;
      if ((enemyCounts.amphibious || 0) > (unitCounts.destroyer || 0)) {
        score += 18;
      }
      if (ownedIslands.length > 0) {
        score += 18;
      }
      if (difficulty === 'hard') {
        const carrierEscortNeed = getCpuCarrierEscortNeed(state, player);
        if (carrierEscortNeed?.destroyersOnTile === 0) {
          score += 170;
        }
        const escortTarget = getCpuBestEscortTarget(state, player);
        if (escortTarget) {
          score += escortTarget.type === 'carrier' ? 54 : 42;
        }
      }
      break;
    case 'frigate':
      score += 20;
      if (difficulty === 'hard') {
        const escortTarget = getCpuBestEscortTarget(state, player);
        if (escortTarget) {
          score += escortTarget.type === 'carrier' ? 40 : 26;
        }
      }
      break;
    case 'cruiser': {
      // Air defense: worth it against an enemy that flies, especially stealth aircraft.
      // Count every enemy aircraft, docked ones too: they launch next turn.
      const enemyAir = state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, player) && unit.isAircraft).length;
      const enemyStealthAir = (enemyCounts.stealth_bomber || 0) + (enemyCounts.f35 || 0) + (enemyCounts.f22 || 0);
      score += 10 + Math.min(95, enemyAir * 6 + enemyStealthAir * 16) + (unitCounts.cruiser ? -25 * unitCounts.cruiser : 18);
      // The first cruiser is the answer to enemy stealth aircraft: buy it before another destroyer.
      if (enemyStealthAir >= 1 && !unitCounts.cruiser) score += 45;
      break;
    }
    case 'submarine':
      // Long-range hunters; best when the enemy is light on destroyers to find them.
      score += 30 + getCarrierCountForPlayer(state, enemy) * 12 + ((enemyCounts.destroyer || 0) <= 1 ? 14 : 0);
      break;
    case 'amphibious':
      score += state.islands.length > 0 ? 46 : 6;
      if ((unitCounts.amphibious || 0) === 0) {
        score += 36;
      }
      if (difficulty === 'hard' && state.islands.length > 0) {
        score += 24;
      }
      break;
    case 'swcc':
      score += state.objectiveMode === 'capture_flag' ? 18 : 10;
      if (shipsAtShipyard >= 1) {
        score -= 120;
      }
      break;
    case 'carrier':
      score += state.players[player].bank >= 14 ? 12 : -24;
      break;
    case 'plane':
      score += state.objectiveMode === 'carrier_elimination' || state.objectiveMode === 'domination' ? 2 : -4;
      if (totalCarrierCapacity <= 0) {
        score -= 200;
      }
      if (shipsAtShipyard >= 2) {
        score -= 90;
      }
      if (totalCarrierAircraft >= totalCarrierCapacity) {
        score -= 150;
      }
      break;
    case 'f22': {
      // Air superiority: worth it once the enemy flies.
      const enemyJets = state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, player) && unit.isAircraft && unit.type !== 'drone').length;
      // Flies from the shipyard like the bomber: no carrier space needed.
      score += enemyJets >= 2 ? 8 + Math.min(20, enemyJets * 3) : -12;
      break;
    }
    case 'f35':
      score += state.objectiveMode === 'carrier_elimination' || state.objectiveMode === 'domination' ? 4 : -10;
      if (totalCarrierCapacity <= 0) {
        score -= 200;
      }
      if (shipsAtShipyard >= 2) {
        score -= 145;
      }
      if (totalCarrierAircraft >= Math.max(totalCarrierCapacity - 1, 0)) {
        score -= 190;
      }
      break;
    case 'helicopter':
      score += state.objectiveMode === 'capture_flag' ? 18 : 10;
      if (shipsAtShipyard >= 2) {
        score -= 55;
      }
      break;
    case 'drone': {
      const activeDroneCount = unitCounts.drone || 0;
      const enemyStealthCount = state.units.filter((candidate) => {
        if (areOwnersAllied(state, candidate.owner, player)) {
          return false;
        }
        const rule = getUnitRule(candidate);
        return Boolean(rule?.stealthAdjacentOnly) || (candidate.type === 'submarine' && candidate.submerged);
      }).length;

      if (activeDroneCount >= 2) {
        score -= 1000;
      } else if (activeDroneCount === 1) {
        score += isFogWeather(state) || enemyStealthCount >= 2 ? 18 : -115;
      } else {
        score += isFogWeather(state) ? 62 : enemyStealthCount > 0 ? 54 : 20;
      }
      break;
    }
    case 'seal':
      score += state.objectiveMode === 'capture_flag' ? 4 : 12;
      break;
    case 'marine':
      score -= 110;
      if ((unitCounts.marine || 0) >= 2) {
        score -= 120;
      }
      if (marinePickupCapacity <= looseMarinesAtShipyard) {
        score -= 180;
      } else {
        score += 4;
        if (state.islands.length > 0) {
          score += 4;
        }
      }
      break;
    case 'marine_raider':
      score -= state.islands.length > 0 ? 6 : 30;
      break;
    default:
      break;
  }

  if (docklessPriorityIslands > 0) {
    score -= 240;
    if (unitType === 'amphibious') {
      score += 80;
    }
    if (unitType === 'destroyer') {
      score += 35;
    }
  }

  if (difficulty === 'easy') {
    score -= 10;
  } else if (difficulty === 'hard') {
    score += 10;
  }

  return score;
}

/** How many of a player's ready units can hit each target, worked out once per state. */
const cpuShootersCache = new WeakMap();
function getCpuShootersByTarget(state, player) {
  let byPlayer = cpuShootersCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuShootersCache.set(state, byPlayer);
  }
  let counts = byPlayer.get(player);
  if (!counts) {
    counts = new Map();
    state.units.forEach((unit) => {
      if (unit.owner !== player || unit.type === 'f35' || !canUnitInitiateManualAttack(unit)) return;
      getAttackableTargets(unit, state).forEach((target) => counts.set(target.id, (counts.get(target.id) || 0) + 1));
    });
    byPlayer.set(player, counts);
  }
  return counts;
}

/**
 * Scores a special-weapon shot by its real kill odds and expected damage. Big
 * missiles are saved for targets worth them; a sensor link goes out before the
 * fleet fires, so it scores above ordinary attacks when ships can follow it up.
 */
function evaluateCpuSpecialWeapon(state, action, player) {
  const actor = state.units.find((unit) => unit.id === action.actorId);
  const target = state.units.find((unit) => unit.id === action.targetId);
  const weapon = NavalExtras.getSpecialWeapon(actor);
  if (!actor || !target || !weapon) return -100;
  const value = getCpuUnitValue(target);
  if (weapon.link) {
    const shooters = Math.max(0, getCpuShootersByTarget(state, player).get(target.id) || 0);
    if (shooters === 0) return -40;
    return (shooters >= 2 ? 230 : 130) + Math.min(4, shooters) * 20 + value * 0.5;
  }
  const maxHp = target.maxHp || target.hp || 1;
  // Damage as fireSpecial deals it (a Harpoon always lands; dice capped at maxDamage), then landed as the
  // engines land it: escort destroyers on the target's square first, flares spoil a lethal hit.
  const outcomes = weapon.autoDamage
    ? [[Math.min(weapon.autoDamage, weapon.maxDamage || weapon.autoDamage), 1]]
    : binomialDistribution(weapon.dice, Math.max(0, Math.min(1, 1 - getAttackHitChance(actor, target))))
      .map((probability, hits) => [Math.min(hits, weapon.maxDamage || hits), probability]);
  const strike = getCpuStrikeOdds(state, target, outcomes);
  const { killChance, expected } = strike;
  let score = 40 + killChance * (140 + value * 0.8) + (expected / maxHp) * value * 0.6 + strike.escortGain;
  // Don't burn a one-shot missile on a cheap target it won't sink.
  if (killChance < 0.3 && value < 60 && !weapon.salvo && strike.escortGain < 60) score -= 60;
  if (target.type === 'carrier') {
    const reach = strike.unguarded > 0 ? expected / strike.unguarded : 0;
    score += (state.objectiveMode === 'carrier_elimination' ? 160 : 60) * reach;
  }
  // A normal attack here would draw return fire; the stand-off weapon doesn't.
  if (isInCounterReach(actor, target, state) && canUnitCounterattackAgainst(target, actor, state)) score += 30;
  if (weapon.salvo && actor.specialTurnKey === `${state.turn}:${state.activePlayer}`) score += 30;
  return score;
}

function evaluateAction(state, action, difficulty = localCpuDifficulty) {
  if (action.type === 'ram' || action.type === 'board') {
    return evaluateCpuRamOrBoard(state, action);
  }
  const player = state.activePlayer;
  if (isCpuMoveOntoOwnSideMine(state, action, player)) {
    return -150;
  }
  const enemy = getCpuPrimaryEnemyPlayer(state, player);
  const zombieCpu = isZombieMode(state) && isZombieOwner(state, player);
  const zombieTargets = zombieCpu ? getCpuZombieInfectionTargets(state, player) : [];
  const bestEnemyCarrier = getCpuBestCarrierTarget(state, player);
  const bestPirateTarget = getCpuPirateTarget(state, player);
  const bestIslandTarget = getCpuIslandTarget(state, player);
  const ownShipyard = getCpuHomeShipyard(state, player);

  if (action.type === 'end_phase' || action.type === 'end_turn') {
    if (zombieCpu && state.phase === 'action' && zombieTargets.length > 0) {
      return -300;
    }
    return difficulty === 'easy' ? 5 : 0;
  }

  if (
    action.type === 'build_unit' ||
    action.type === 'build_structure' ||
    action.type === 'repair_carrier' ||
    action.type === 'buy_torpedo' ||
    action.type === 'buy_tomahawk' ||
    action.type === 'buy_mine' ||
    action.type === 'buy_flare' ||
    action.type === 'buy_special' ||
    action.type === 'buy_admiral'
  ) {
    return evaluateBuildOption(state, action, difficulty);
  }

  if (action.type === 'capture_island') {
    if (zombieCpu) {
      return -180;
    }
    const island = getIslandAtCell(state, action.islandRow, action.islandCol);
    if (!island) {
      return -100;
    }

    let score = (
      80 +
      (island.value >= 3 ? 260 : island.value === 2 ? 180 : 18) +
      island.storedResources * 10 +
      (island.owner && !areOwnersAllied(state, island.owner, player) ? 35 : 0) +
      (state.objectiveMode === 'capture_flag' ? -20 : 0) +
      (state.hill && island.row === state.hill.row && island.col === state.hill.col ? 220 : 0)
    );

    if (island.value >= 2) {
      score += 180;
    } else {
      score -= 40;
    }

    if (difficulty === 'hard') {
      score += getCpuIslandPressureScore(state, island, player);
    }

    return score;
  }

  if (action.type === 'load_seal_team') {
    return 22;
  }

  if (action.type === 'deploy_seal_team') {
    const targetIsland = getIslandAtCell(state, action.targetRow, action.targetCol);
    if (targetIsland && targetIsland.owner && !areOwnersAllied(state, targetIsland.owner, player)) {
      return 100 + targetIsland.value * 20 + (targetIsland.hasTower ? 18 : 0) + (targetIsland.hasDock ? 20 : 0);
    }

    const targetUnit = getTileUnits(state, action.targetRow, action.targetCol).find(
      (unit) => isCpuEnemyOwner(state, unit.owner, player) && isCapturableBySealUnit(unit),
    );
    return targetUnit ? 80 + getCpuUnitValue(targetUnit) : -100;
  }

  if (action.type === 'fire_torpedo') {
    const attacker = state.units.find((unit) => unit.id === action.actorId);
    const target = state.units.find((unit) => unit.id === action.targetId);
    if (!attacker || !target) {
      return -100;
    }

    // Its 2 damage lands as the engines land it: escort destroyers on the target's square take it first,
    // flares spoil a lethal hit. Bonuses for the target count only the share that reaches it; escorts hurt or
    // sunk on the way count as a shot at them would.
    const strike = getCpuStrikeOdds(state, target, [[2, 1]]);
    const reach = strike.unguarded > 0 ? strike.expected / strike.unguarded : 0;
    let score = 80 + getCpuUnitValue(target) * reach + strike.escortGain;
    if (isPirateOwner(target.owner, target.type) && state.objectiveMode === 'pirate_killer') {
      score += 260 * reach;
    }
    if (target.type === 'submarine') {
      score += 90 * reach;
    }
    if (target.type === 'carrier') {
      score += (state.objectiveMode === 'carrier_elimination' ? 220 : 120) * reach;
    }
    score += 130 * strike.killChance;
    if (zombieCpu && canZombieInfectUnit(target)) {
      score += 620 * reach + 760 * strike.killChance;
    }
    return score;
  }

  if (action.type === 'fire_tomahawk') {
    const attacker = state.units.find((unit) => unit.id === action.actorId);
    const target = state.units.find((unit) => unit.id === action.targetId);
    if (!attacker || !target) {
      return -100;
    }

    // As a torpedo: 2 damage, escorts first, flares spoil a lethal hit.
    const strike = getCpuStrikeOdds(state, target, [[2, 1]]);
    const reach = strike.unguarded > 0 ? strike.expected / strike.unguarded : 0;
    let score = 76 + getCpuUnitValue(target) * reach + strike.escortGain;
    if (target.type === 'dock') {
      score += 120 * reach;
    }
    if (target.type === 'tower') {
      score += 70 * reach;
    }
    if (target.type === 'carrier') {
      score += (state.objectiveMode === 'carrier_elimination' ? 180 : 90) * reach;
    }
    score += 120 * strike.killChance;
    if (isPirateOwner(target.owner, target.type) && state.objectiveMode === 'pirate_killer') {
      score += 220 * reach;
    }
    if (zombieCpu && canZombieInfectUnit(target)) {
      score += 620 * reach + 760 * strike.killChance;
    }
    return score;
  }

  if (action.type === 'fire_special') {
    return evaluateCpuSpecialWeapon(state, action, player);
  }

  if (action.type === 'place_mine') {
    return getCpuMinePlacementScore(state, player, action.row, action.col);
  }

  if (action.type === 'attack') {
    const attacker = state.units.find((unit) => unit.id === action.attackerId);
    const target = state.units.find((unit) => unit.id === action.targetId);
    if (!attacker || !target) {
      return -100;
    }

    // Dice that can reach the target: escort destroyers on its square take hits first.
    const escortSpread = getCpuEscortSpread(state, target, getUnitAttackDice(attacker, target, state));
    const expectedDamage = escortSpread.toTarget;
    let score = 72 + getCpuUnitValue(target);
    // Escorts those dice would sink on the way count as kills too (firing at the ship they guard
    // sinks them just as surely as firing at them, and what's left over reaches the ship).
    escortSpread.escorts.forEach(({ unit, lost }) => {
      if (lost >= unit.hp) score += 60 + getCpuUnitValue(unit) * 0.9;
    });
    if (zombieCpu && canZombieInfectUnit(target)) {
      score += 700 + Math.max(0, 5 - target.hp) * 60;
      if (expectedDamage >= target.hp) {
        score += 900;
      }
    }
    if (isPirateOwner(target.owner, target.type) && state.objectiveMode === 'pirate_killer') {
      score += 220;
      if (expectedDamage >= target.hp) {
        score += 280;
      }
    }
    if (expectedDamage >= target.hp) {
      score += 95 + getCpuUnitValue(target) * 0.55;
    }

    if (target.type === 'carrier') {
      score += state.objectiveMode === 'carrier_elimination' ? 160 : 90;
      if (getCarrierCountForPlayer(state, enemy) === 1) {
        score += 220;
      }
    }

    if (target.carryingFlagOwner) {
      score += 240;
    }

    if (target.type === 'dock') {
      score += 110;
      if (state.hill && target.row === state.hill.row && target.col === state.hill.col) {
        score += 180;
      }
      if (difficulty === 'hard') {
        const island = getIslandAtCell(state, target.row, target.col);
        score += 70 + getCpuIslandPressureScore(state, island, player);
      }
    }

    if (target.type === 'tower') {
      const protectedDock = state.units.some(
        (unit) =>
          unit.owner === target.owner &&
          unit.type === 'dock' &&
          unit.row === target.row &&
          unit.col === target.col,
      );
      if (protectedDock) {
        score += 44;
      }
      if (state.hill && target.row === state.hill.row && target.col === state.hill.col) {
        score += 60;
      }
      if (difficulty === 'hard') {
        const island = getIslandAtCell(state, target.row, target.col);
        score += 36 + Math.floor(getCpuIslandPressureScore(state, island, player) * 0.6);
      }
    }

    if (isInCounterReach(attacker, target, state) && canUnitCounterattackAgainst(target, attacker, state) && attacker.hp === 1) {
      score -= 30 + getCpuUnitValue(attacker) * 0.25;
    }

    if (!zombieCpu) {
      score += getCpuAttackTacticsBonus(state, attacker, target, difficulty);
    }

    if (attacker.isAircraft) {
      const returnDistance = getCpuNearestAircraftLandingDistance(state, attacker, attacker.row, attacker.col);
      const remainingAfterAttack = typeof attacker.remainingMove === 'number'
        ? attacker.remainingMove
        : getMovementAllowance(attacker);
      const actionsAfterAttack = getAircraftActionsUsed(attacker) + 1;
      const canLandAfterAttack =
        actionsAfterAttack < 2 &&
        Number.isFinite(returnDistance) &&
        returnDistance <= remainingAfterAttack;
      if (canLandAfterAttack) {
        score += 40;
      } else {
        score -= actionsAfterAttack >= 2 ? 45 : 20;
      }
    }

    return score;
  }

  if (action.type === 'move_convoy') {
    const convoyUnits = (action.unitIds || [])
      .map((unitId) => state.units.find((candidate) => candidate.id === unitId))
      .filter((unit) => Boolean(unit));

    if (convoyUnits.length === 0) {
      return -100;
    }

    let score = convoyUnits.reduce(
      (total, unit) =>
        total + evaluateAction(
          state,
          { type: 'move', unitId: unit.id, toRow: action.toRow, toCol: action.toCol },
          difficulty,
        ),
      0,
    ) / convoyUnits.length;

    if (convoyUnits.some((unit) => unit.type === 'carrier') && convoyUnits.some((unit) => unit.type === 'destroyer')) {
      score += 180;
    }

    if (convoyUnits.some((unit) => (unit.type === 'carrier' || unit.type === 'battleship') && unit.admiralLoaded)) {
      score += 70;
    }

    if (ownShipyard && convoyUnits.every((unit) => unit.row === ownShipyard.row && unit.col === ownShipyard.col)) {
      score += 85;
    }

    return score;
  }

  if (action.type === 'move') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) {
      return -100;
    }

    let score = -4;
    const pressTarget = difficulty === 'hard' && !zombieCpu ? getCpuPressTarget(state, player) : null;
    if (unit.isAircraft && unit.dockedOnCarrierId) {
      score += state.objectiveMode === 'gauntlet' ? 260 : 90;
    }
    const currentThreat = getCpuEnemyThreatCountAtTile(state, player, unit.row, unit.col);
    const nextThreat = getCpuEnemyThreatCountAtTile(state, player, action.toRow, action.toCol);
    if (zombieCpu) {
      score += getCpuZombieMovePressure(state, unit, action, player);
    } else {
      score += Math.max(currentThreat - nextThreat, -2) * 18;
    }

    if (unit.carryingFlagOwner) {
      const homeShipyard = getCpuHomeShipyard(state, player);
      if (homeShipyard) {
        const oldDistance = getDistance(unit.row, unit.col, homeShipyard.row, homeShipyard.col);
        const newDistance = getDistance(action.toRow, action.toCol, homeShipyard.row, homeShipyard.col);
        score += (oldDistance - newDistance) * 70;
        if (action.toRow === homeShipyard.row && action.toCol === homeShipyard.col) {
          score += 1000;
        }
      }
    }

    if (
      ownShipyard &&
      unit.row === ownShipyard.row &&
      unit.col === ownShipyard.col &&
      isShipyardShipCapacityUnitType(unit.type) &&
      (action.toRow !== ownShipyard.row || action.toCol !== ownShipyard.col)
    ) {
      score += unit.type === 'amphibious' ? 125 : 95;
    }

    const enemyFlag = getCpuEnemyFlag(state, player);
    if (enemyFlag && !enemyFlag.carriedByUnitId) {
      const oldDistance = getDistance(unit.row, unit.col, enemyFlag.row, enemyFlag.col);
      const newDistance = getDistance(action.toRow, action.toCol, enemyFlag.row, enemyFlag.col);
      score += (oldDistance - newDistance) * 30;
      if (action.toRow === enemyFlag.row && action.toCol === enemyFlag.col && isEligibleFlagCarrier(unit)) {
        score += 220;
      }
    }

    const ownFlag = getCpuOwnFlag(state, player);
    if (ownFlag?.carriedByUnitId) {
      const enemyFlagCarrier = state.units.find((candidate) => candidate.id === ownFlag.carriedByUnitId);
      if (enemyFlagCarrier) {
        const oldDistance = getDistance(unit.row, unit.col, enemyFlagCarrier.row, enemyFlagCarrier.col);
        const newDistance = getDistance(action.toRow, action.toCol, enemyFlagCarrier.row, enemyFlagCarrier.col);
        score += (oldDistance - newDistance) * 35;
      }
    }

    if (bestEnemyCarrier && !zombieCpu) {
      const oldDistance = getDistance(unit.row, unit.col, bestEnemyCarrier.row, bestEnemyCarrier.col);
      const newDistance = getDistance(action.toRow, action.toCol, bestEnemyCarrier.row, bestEnemyCarrier.col);
      score += (oldDistance - newDistance) * (state.objectiveMode === 'carrier_elimination' ? 16 : state.objectiveMode === 'domination' ? 11 : 8);
    }

    const enemyStructures = state.units.filter(
      (candidate) =>
        isCpuEnemyOwner(state, candidate.owner, player) &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        (candidate.type === 'dock' || candidate.type === 'tower'),
    );
    if (enemyStructures.length > 0 && !unit.isAircraft && !zombieCpu) {
      const currentStructureDistance = Math.min(
        ...enemyStructures.map((candidate) => getDistance(unit.row, unit.col, candidate.row, candidate.col)),
      );
      const nextStructureDistance = Math.min(
        ...enemyStructures.map((candidate) => getDistance(action.toRow, action.toCol, candidate.row, candidate.col)),
      );
      score += (currentStructureDistance - nextStructureDistance) * 18;
    }

    const enemyCombatUnits = state.units.filter(
      (candidate) =>
        isCpuEnemyOwner(state, candidate.owner, player) &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        candidate.type !== 'dock' &&
        candidate.type !== 'tower' &&
        candidate.type !== 'mine' &&
        candidate.type !== 'iceberg',
    );
    if (enemyCombatUnits.length > 0 && !unit.isAircraft && !zombieCpu) {
      const currentEnemyDistance = Math.min(
        ...enemyCombatUnits.map((candidate) => getDistance(unit.row, unit.col, candidate.row, candidate.col)),
      );
      const nextEnemyDistance = Math.min(
        ...enemyCombatUnits.map((candidate) => getDistance(action.toRow, action.toCol, candidate.row, candidate.col)),
      );
      score += (currentEnemyDistance - nextEnemyDistance) * 12;
    }

    // Domination: every enemy unit has to go. As they dwindle, close in on the survivors.
    if (state.objectiveMode === 'domination' && !zombieCpu) {
      const survivors = state.units.filter((candidate) =>
        isCpuEnemyOwner(state, candidate.owner, player) &&
        isHumanPlayerOwner(candidate.owner) &&
        candidate.hp > 0 &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        !['mine', 'flag_bridge', 'iceberg'].includes(candidate.type));
      if (survivors.length > 0 && survivors.length <= 10) {
        const nearest = (row, col) => Math.min(...survivors.map((candidate) => getDistance(row, col, candidate.row, candidate.col)));
        const pull = (11 - survivors.length) * (unit.isAircraft ? 5 : 7);
        score += (nearest(unit.row, unit.col) - nearest(action.toRow, action.toCol)) * pull;
      }
    }

    const harborTownShipyard = getCpuHarborTownShipyard(state);
    if (
      harborTownShipyard &&
      isCpuHarborTownFriendlyPlayer(state, player) &&
      !unit.isAircraft &&
      !unit.dockedOnCarrierId &&
      !unit.transportedByUnitId
    ) {
      // Ships are pulled by the way in by sea, not the straight line: a yard behind its island can need a
      // first move that sails away from it, and the straight-line pull left such a fleet parked for good.
      const harborDistance = (row, col) => (isNavalShipType(unit)
        ? getCpuHarborSeaDistance(state, harborTownShipyard, row, col)
        : getDistance(row, col, harborTownShipyard.row, harborTownShipyard.col));
      const oldHarborDistance = harborDistance(unit.row, unit.col);
      const newHarborDistance = harborDistance(action.toRow, action.toCol);
      const friendlyControlsHarbor = areOwnersAllied(state, harborTownShipyard.player, player);

      if (!friendlyControlsHarbor) {
        score += (oldHarborDistance - newHarborDistance) * (isNavalShipType(unit) ? 135 : 70);
        if (
          isNavalShipType(unit) &&
          action.toRow === harborTownShipyard.row &&
          action.toCol === harborTownShipyard.col
        ) {
          score += 1100;
        }
      } else {
        score += Math.max(0, 4 - newHarborDistance) * 12;
        if (enemyCombatUnits.length > 0) {
          const currentEnemyDistance = Math.min(
            ...enemyCombatUnits.map((candidate) => getDistance(unit.row, unit.col, candidate.row, candidate.col)),
          );
          const nextEnemyDistance = Math.min(
            ...enemyCombatUnits.map((candidate) => getDistance(action.toRow, action.toCol, candidate.row, candidate.col)),
          );
          score += (currentEnemyDistance - nextEnemyDistance) * 28;
        }
      }
    }

    const carrierEscortNeed = difficulty === 'hard' && !zombieCpu ? getCpuCarrierEscortNeed(state, player) : null;
    if (carrierEscortNeed?.carrier) {
      const escortCarrier = carrierEscortNeed.carrier;
      const movingOntoCarrierTile = action.toRow === escortCarrier.row && action.toCol === escortCarrier.col;
      const startingOnCarrierTile = unit.row === escortCarrier.row && unit.col === escortCarrier.col;

      if (unit.type === 'destroyer') {
        const oldDistance = getDistance(unit.row, unit.col, escortCarrier.row, escortCarrier.col);
        const newDistance = getDistance(action.toRow, action.toCol, escortCarrier.row, escortCarrier.col);
        score += (oldDistance - newDistance) * 52;

        if (carrierEscortNeed.destroyersOnTile === 0 && movingOntoCarrierTile) {
          score += 240;
        }

        if (startingOnCarrierTile && !movingOntoCarrierTile
          && !(pressTarget && carrierEscortNeed.destroyersOnTile >= 2)) {
          score -= 320;
        }
      }

      if (unit.type === 'carrier') {
        const destinationDestroyers = getTileUnits(state, action.toRow, action.toCol).filter(
          (candidate) => candidate.owner === player && candidate.type === 'destroyer' && candidate.id !== unit.id,
        ).length;
        const currentDestroyers = getTileUnits(state, unit.row, unit.col).filter(
          (candidate) => candidate.owner === player && candidate.type === 'destroyer',
        ).length;

        if (currentDestroyers > 0 && destinationDestroyers === 0) {
          score -= 220;
        }
      }
    }

    if (bestPirateTarget && state.objectiveMode === 'pirate_killer') {
      const oldDistance = getDistance(unit.row, unit.col, bestPirateTarget.row, bestPirateTarget.col);
      const newDistance = getDistance(action.toRow, action.toCol, bestPirateTarget.row, bestPirateTarget.col);
      score += (oldDistance - newDistance) * 34;
    }

    if (state.hill) {
      const oldDistance = getDistance(unit.row, unit.col, state.hill.row, state.hill.col);
      const newDistance = getDistance(action.toRow, action.toCol, state.hill.row, state.hill.col);
      score += (oldDistance - newDistance) * (state.objectiveMode === 'king_of_hill' ? 32 : 6);

      if (unit.type === 'amphibious' && newDistance <= 1 && state.objectiveMode === 'king_of_hill') {
        score += 80;
      }
    }

    if (unit.type === 'amphibious' && bestIslandTarget) {
      const oldDistance = getDistance(unit.row, unit.col, bestIslandTarget.row, bestIslandTarget.col);
      const newDistance = getDistance(action.toRow, action.toCol, bestIslandTarget.row, bestIslandTarget.col);
      score += (oldDistance - newDistance) * 52;
    }

    if ((unit.type === 'marine' || unit.type === 'marine_raider') && !unit.transportedByUnitId && bestIslandTarget) {
      const oldDistance = getDistance(unit.row, unit.col, bestIslandTarget.row, bestIslandTarget.col);
      const newDistance = getDistance(action.toRow, action.toCol, bestIslandTarget.row, bestIslandTarget.col);
      score += (oldDistance - newDistance) * (unit.type === 'marine_raider' ? 42 : 30);
    }

    if (getCpuMarineTransportVacancy(state, unit) > 0) {
      const looseMarines = getCpuLooseFriendlyMarines(state, player);
      if (looseMarines.length > 0) {
        const currentBest = Math.min(...looseMarines.map((marine) => getDistance(unit.row, unit.col, marine.row, marine.col)));
        const nextBest = Math.min(...looseMarines.map((marine) => getDistance(action.toRow, action.toCol, marine.row, marine.col)));
        score += (currentBest - nextBest) * (unit.type === 'amphibious' ? 28 : 16);
        if (looseMarines.some((marine) => marine.row === action.toRow && marine.col === action.toCol)) {
          score += unit.type === 'amphibious' ? 95 : 55;
        }
      }
    }

    const looseSealTargets = getCpuLooseFriendlySealTargets(state, player);
    if (looseSealTargets.length > 0 && canUnitTransportSeal(unit) && !hasSealMarker(unit, state)) {
      const currentBest = Math.min(
        ...looseSealTargets.map((seal) => getDistance(unit.row, unit.col, seal.row, seal.col)),
      );
      const nextBest = Math.min(
        ...looseSealTargets.map((seal) => getDistance(action.toRow, action.toCol, seal.row, seal.col)),
      );
      score += (currentBest - nextBest) * 18;
    }

    if (unit.type === 'carrier' && ownShipyard) {
      const damagedDockedAircraft = state.units.some(
        (candidate) =>
          candidate.owner === player &&
          candidate.isAircraft &&
          candidate.dockedOnCarrierId === unit.id,
      );
      if (damagedDockedAircraft) {
        const oldDistance = getDistance(unit.row, unit.col, ownShipyard.row, ownShipyard.col);
        const newDistance = getDistance(action.toRow, action.toCol, ownShipyard.row, ownShipyard.col);
        score += (oldDistance - newDistance) * 4;
      }
    }

    if (unit.type === 'drone') {
      score += evaluateCpuDroneMove(state, unit, action, player);
    } else if (unit.isAircraft) {
      const currentLandingDistance = getCpuNearestAircraftLandingDistance(state, unit, unit.row, unit.col);
      const nextLandingDistance = getCpuNearestAircraftLandingDistance(state, unit, action.toRow, action.toCol);
      const distanceSpent = getCpuShortestMoveDistance(unit, state, action.toRow, action.toCol);
      const remainingAfterMove = Math.max(getMovementAllowance(unit) - distanceSpent, 0);
      const attackTargetsFromDestination = getCpuAircraftTargetsFromPosition(state, unit, action.toRow, action.toCol);
      const canLandAtDestination = Boolean(
        getAvailableFriendlyCarrierForAircraft(state, unit, action.toRow, action.toCol),
      );

      if (unit.aircraftActionStage === 'attacked') {
        if (canLandAtDestination) {
          score += 260;
        } else {
          if (Number.isFinite(currentLandingDistance) && Number.isFinite(nextLandingDistance)) {
            score += (currentLandingDistance - nextLandingDistance) * 70;
          }
          if (!hasCpuSupportAt(state, unit, action.toRow, action.toCol)) {
            score -= 220;
          }
        }
      } else {
        if (attackTargetsFromDestination.length > 0) {
          const bestTargetValue = Math.max(...attackTargetsFromDestination.map((target) => getCpuUnitValue(target)));
          score += 90 + Math.floor(bestTargetValue * 0.2);
          if (Number.isFinite(nextLandingDistance) && nextLandingDistance <= remainingAfterMove) {
            score += 95;
          } else if (hasCpuSupportAt(state, unit, action.toRow, action.toCol)) {
            score += 12;
          } else {
            score -= 120;
          }
        } else {
          score -= 24;
          if (Number.isFinite(currentLandingDistance) && Number.isFinite(nextLandingDistance)) {
            score += (currentLandingDistance - nextLandingDistance) * 10;
          }
          // Far ahead: stage idle aircraft forward, onto a square where they can land or be carried.
          if (pressTarget && (canLandAtDestination || hasCpuSupportAt(state, unit, action.toRow, action.toCol))) {
            const gain = getDistance(unit.row, unit.col, pressTarget.row, pressTarget.col)
              - getDistance(action.toRow, action.toCol, pressTarget.row, pressTarget.col);
            if (gain > 0) score += 20 + gain * 8;
          }
        }
      }
    }

    if (difficulty === 'hard' && (unit.type === 'destroyer' || unit.type === 'frigate')) {
      const escortTarget = getCpuBestEscortTarget(state, player);
      if (escortTarget && escortTarget.id !== unit.id) {
        const oldDistance = getDistance(unit.row, unit.col, escortTarget.row, escortTarget.col);
        const newDistance = getDistance(action.toRow, action.toCol, escortTarget.row, escortTarget.col);
        score += (oldDistance - newDistance) * (escortTarget.type === 'carrier' ? 34 : 24);

        if (action.toRow === escortTarget.row && action.toCol === escortTarget.col) {
          score += escortTarget.type === 'carrier' ? 125 : 100;
        }

        if (oldDistance === 0 && newDistance > 0
          && !(pressTarget && getCpuOwnEscortsOnTile(state, player, escortTarget.row, escortTarget.col) >= 2)) {
          score -= escortTarget.type === 'carrier' ? 160 : 105;
        }
      }
    }

    if (difficulty === 'hard' && unit.type === 'amphibious' && bestIslandTarget) {
      score += 10;
      if (bestIslandTarget.owner && !areOwnersAllied(state, bestIslandTarget.owner, player)) {
        score += 14;
      }
      if (bestIslandTarget.hasDock) {
        score += 18;
      }
    }

    // Far ahead: every ship but the carriers, landing craft and a carrier's last escort closes in.
    if (pressTarget && !unit.isAircraft && !['carrier', 'amphibious', 'marine', 'marine_raider'].includes(unit.type)) {
      const escortsHere = getCpuOwnEscortsOnTile(state, player, unit.row, unit.col);
      const guardingCarrier = getTileUnits(state, unit.row, unit.col).some((candidate) => candidate.owner === player && candidate.type === 'carrier');
      if (!(guardingCarrier && escortsHere <= 1 && (unit.type === 'destroyer' || unit.type === 'frigate'))) {
        score += (getDistance(unit.row, unit.col, pressTarget.row, pressTarget.col)
          - getDistance(action.toRow, action.toCol, pressTarget.row, pressTarget.col)) * 14;
      }
    }

    // Free-for-all stand-off: a ship out of every enemy's reach drifts toward the middle of the board,
    // where the fleets meet, instead of waiting at home for a fight that never comes.
    if (!pressTarget && CPU_FFA_DRIFT > 0 && currentThreat === 0 && nextThreat === 0 && !unit.isAircraft
      && !['amphibious', 'marine', 'marine_raider'].includes(unit.type) && isCpuFreeForAllBattle(state, player, difficulty)) {
      const midRow = (state.grid?.length || 0) / 2;
      const midCol = (state.grid?.[0]?.length || 0) / 2;
      const away = (row, col) => Math.max(0, Math.abs(row + 0.5 - midRow) + Math.abs(col + 0.5 - midCol) - 3);
      score += (away(unit.row, unit.col) - away(action.toRow, action.toCol)) * CPU_FFA_DRIFT;
    }

    if (nextThreat > 0 && !zombieCpu) {
      score -= Math.min(getCpuUnitValue(unit) * 0.18, 55);
    }

    if (!zombieCpu && !unit.isAircraft) {
      score += getCpuMoveTacticsBonus(state, unit, action.toRow, action.toCol, difficulty);
    }

    return score;
  }

  return -50;
}

function chooseCpuAction(state, difficulty = localCpuDifficulty) {
  const player = state.activePlayer;
  if (
    isGauntletMode(state) &&
    state.gauntletEnemyPlayers?.includes(player) &&
    state.phase === 'build'
  ) {
    return { type: 'end_turn' };
  }
  const profile = getCpuDifficultyProfile(difficulty);
  const legalActions = getLegalActions(state, player);
  const terminalAction = state.phase === 'build' ? { type: 'end_turn' } : { type: 'end_phase' };

  if (legalActions.length === 0) {
    return terminalAction;
  }

  const scoredActions = legalActions.map((action) => {
    try {
      return {
        action,
        score: evaluateAction(state, action, difficulty),
      };
    } catch (error) {
      return {
        action,
        score: Number.NEGATIVE_INFINITY,
      };
    }
  });
  scoredActions.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const biased = scoredActions.filter((entry) => entry.score >= profile.minimumScoreToAct);
    if (biased.length === 0) {
      return terminalAction;
    }
    const sample = biased.slice(0, Math.min(profile.topPoolSize, biased.length));
    return sample[Math.floor(Math.random() * sample.length)].action;
  }

  const topScore = scoredActions[0].score;
  if (topScore < profile.minimumScoreToAct) {
    return terminalAction;
  }

  const viable = scoredActions
    .map((entry) => ({
      ...entry,
      noisyScore: entry.score + (Math.random() * profile.noise),
    }))
    .sort((a, b) => b.noisyScore - a.noisyScore)
    .slice(0, profile.topPoolSize);

  return viable[0]?.action || terminalAction;
}

function executeCpuAction(action) {
  if (!isLocalMode()) {
    const liveSocket = ensureSocket();
    switch (action.type) {
      case 'move_convoy':
        liveSocket.emit('move_unit', { unitIds: action.unitIds, toRow: action.toRow, toCol: action.toCol });
        return;
      case 'move':
        liveSocket.emit('move_unit', { unitId: action.unitId, toRow: action.toRow, toCol: action.toCol });
        return;
      case 'attack':
        liveSocket.emit('attack', { attackerIds: [action.attackerId], targetId: action.targetId, ...(action.attackMode ? { attackMode: action.attackMode } : {}) });
        return;
      case 'ram':
        liveSocket.emit('ram_ship', { rammerId: action.unitId, targetId: action.targetId });
        return;
      case 'board':
        liveSocket.emit('board_ship', { marineId: action.unitId, targetId: action.targetId });
        return;
      case 'capture_island':
        liveSocket.emit('capture_island', { islandRow: action.islandRow, islandCol: action.islandCol });
        return;
      case 'build_unit':
        // The server needs to know where: the shipyard, or (world map) a territory for Marines.
        liveSocket.emit('build_unit', { unitType: action.unitType, atRow: action.row, atCol: action.col });
        return;
      case 'fortify':
        liveSocket.emit('fortify', { unitIds: action.unitIds, row: action.toRow, col: action.toCol });
        return;
      case 'build_structure':
        liveSocket.emit('build_structure', {
          structureType: action.structureType,
          islandRow: action.islandRow,
          islandCol: action.islandCol,
        });
        return;
      case 'buy_torpedo':
        liveSocket.emit('buy_torpedo', { unitId: action.unitId });
        return;
      case 'buy_tomahawk':
        liveSocket.emit('buy_tomahawk', { unitId: action.unitId });
        return;
      case 'buy_mine':
        liveSocket.emit('buy_mine', { unitId: action.unitId });
        return;
      case 'buy_flare':
        liveSocket.emit('buy_flare', { unitId: action.unitId });
        return;
      case 'buy_admiral':
        liveSocket.emit('buy_admiral', { unitId: action.unitId });
        return;
      case 'repair_carrier':
        liveSocket.emit('repair_carrier');
        return;
      case 'load_seal_team':
        liveSocket.emit('load_seal_team', { transportId: action.unitId });
        return;
      case 'deploy_seal_team':
        liveSocket.emit('deploy_seal_team', {
          transportId: action.unitId,
          targetRow: action.targetRow,
          targetCol: action.targetCol,
        });
        return;
      case 'fire_torpedo':
        liveSocket.emit('fire_torpedo', { attackerId: action.actorId, targetId: action.targetId });
        return;
      case 'fire_tomahawk':
        liveSocket.emit('fire_tomahawk', { attackerId: action.actorId, targetId: action.targetId });
        return;
      case 'place_mine':
        liveSocket.emit('place_mine', { attackerId: action.actorId, row: action.row, col: action.col });
        return;
      case 'fire_special':
        liveSocket.emit('fire_special', { actorId: action.actorId, targetId: action.targetId });
        return;
      case 'buy_special':
        liveSocket.emit('buy_special', { unitId: action.unitId });
        return;
      case 'end_phase':
      case 'end_turn':
      default:
        liveSocket.emit(currentGameState?.phase === 'build' ? 'end_turn' : 'end_phase');
        return;
    }
  }

  switch (action.type) {
    case 'move_convoy':
      applyLocalMove({ unitIds: action.unitIds, toRow: action.toRow, toCol: action.toCol });
      return;
    case 'move':
      applyLocalMove({ unitId: action.unitId, toRow: action.toRow, toCol: action.toCol });
      return;
    case 'attack':
      applyLocalAttack({ attackerIds: [action.attackerId], targetId: action.targetId, ...(action.attackMode ? { attackMode: action.attackMode } : {}) });
      return;
    case 'ram':
      applyLocalRam(action.unitId, action.targetId);
      return;
    case 'board':
      applyLocalBoarding(action.unitId, action.targetId);
      return;
    case 'capture_island':
      applyLocalCaptureIsland(action.islandRow, action.islandCol);
      return;
    case 'build_unit':
      if (action.worldDrop) {
        applyLocalBuildUnit(action.unitType, action.row, action.col);
      } else {
        applyLocalBuildUnit(action.unitType);
      }
      return;
    case 'build_structure':
      applyLocalBuildStructure(action.structureType, action.islandRow, action.islandCol);
      return;
    case 'buy_torpedo':
      applyLocalBuyTorpedo(action.unitId);
      return;
    case 'buy_tomahawk':
      applyLocalBuyTomahawk(action.unitId);
      return;
    case 'buy_mine':
      applyLocalBuyMine(action.unitId);
      return;
    case 'buy_flare':
      applyLocalBuyFlare(action.unitId);
      return;
    case 'buy_admiral':
      applyLocalBuyAdmiral(action.unitId);
      return;
    case 'repair_carrier':
      applyLocalRepairCarrier();
      return;
    case 'load_seal_team':
      applyLocalLoadSealTeam(action.unitId);
      return;
    case 'deploy_seal_team':
      applyLocalDeploySealTeam(action.unitId, action.targetRow, action.targetCol);
      return;
    case 'fire_torpedo':
      applyLocalFireTorpedo(action.actorId, action.targetId);
      return;
    case 'fire_tomahawk':
      applyLocalFireTomahawk(action.actorId, action.targetId);
      return;
    case 'place_mine':
      applyLocalPlaceMine(action.actorId, action.row, action.col);
      return;
    case 'fire_special':
      applyLocalFireSpecial(action.actorId, action.targetId);
      return;
    case 'buy_special':
      applyLocalBuySpecial(action.unitId);
      return;
    case 'fortify':
      applyLocalFortify(action.unitIds, action.toRow, action.toCol);
      return;
    case 'end_phase':
    case 'end_turn':
    default:
      applyLocalEndTurn();
  }
}

function getCpuTurnSnapshot(state) {
  if (!state) {
    return 'no-state';
  }

  // Compare every player's bank and every unit field, so purchases by players 3-4
  // (or weapon/flare buys that only change a unit's loadout) count as progress.
  return JSON.stringify({
    turn: state.turn,
    activePlayer: state.activePlayer,
    phase: state.phase,
    winner: state.winner,
    players: state.players,
    units: state.units,
    islands: state.islands.map((island) => ({
      row: island.row,
      col: island.col,
      owner: island.owner,
      hasDock: island.hasDock,
      hasTower: island.hasTower,
      storedResources: island.storedResources,
      isFrozen: island.isFrozen,
      isRocky: island.isRocky,
      isFortified: island.isFortified,
      isHarborTown: island.isHarborTown,
    })),
    flags: (state.flags || []).map((flag) => ({
      owner: flag.owner,
      row: flag.row,
      col: flag.col,
      carriedByUnitId: flag.carriedByUnitId,
    })),
  });
}

function forceCpuPhaseEnd(message) {
  if (message) {
    setReportMessage(message);
  }
  try {
    if (isLocalMode()) {
      applyLocalEndTurn();
    } else {
      ensureSocket().emit(currentGameState?.phase === 'build' ? 'end_turn' : 'end_phase');
    }
  } catch (error) {
    console.error('CPU could not end its phase', error);
    showToast('The computer got stuck ending its turn. Tap End Phase to carry on.');
  }
}

function runCpuTurn() {
  try {
    runCpuTurnStep();
  } catch (error) {
    // Never let an exception silently kill the CPU loop: log it and end the phase.
    console.error('CPU turn failed', error);
    if (currentGameState && !currentGameState.winner && getCpuControlledPlayers().includes(currentGameState.activePlayer)) {
      const fallbackLabel = currentGameState.phase === 'build' ? 'ending its turn' : 'ending its phase';
      forceCpuPhaseEnd(`${getCpuThinkingLabel()} hit a snag and is ${fallbackLabel}.`);
    }
  }
}

function runCpuTurnStep() {
  clearCpuTurnTimer();
  cpuThinking = false;

  if (!currentGameState || currentGameState.winner || getCpuControlledPlayers().length === 0) {
    return;
  }

  if (combatResolutionAnimationActive) {
    // The resolved state is applied (and the CPU rescheduled) when the shots land.
    return;
  }

  const cpuPlayer = getCpuControlledPlayer();
  if (!cpuPlayer || currentGameState.activePlayer !== cpuPlayer) {
    return;
  }

  if (cpuPhaseActionCount >= getCpuPhaseActionLimit(currentGameState)) {
    const fallbackLabel = currentGameState.phase === 'build' ? 'ending its turn' : 'ending its phase';
    setReportMessage(`${getCpuThinkingLabel()} completed enough actions and is ${fallbackLabel}.`);
    if (isLocalMode()) {
      applyLocalEndTurn();
    } else {
      ensureSocket().emit(currentGameState.phase === 'build' ? 'end_turn' : 'end_phase');
    }
    return;
  }

  const beforeSnapshot = getCpuTurnSnapshot(currentGameState);
  const beforePhase = currentGameState.phase;
  const action = chooseCpuAction(currentGameState, localCpuDifficulty);
  cpuPhaseActionCount += 1;

  try {
    executeCpuAction(action);
  } catch (error) {
    console.error('CPU action failed', action, error);
    const fallbackLabel = beforePhase === 'build' ? 'ending its turn' : 'ending its phase';
    forceCpuPhaseEnd(`${getCpuThinkingLabel()} hit a snag and is ${fallbackLabel}.`);
    return;
  }

  if (!isLocalMode()) {
    if (onlineCpuFallbackTimer) {
      window.clearTimeout(onlineCpuFallbackTimer);
    }
    onlineCpuFallbackTimer = window.setTimeout(() => {
      onlineCpuFallbackTimer = null;
      if (
        currentGameState &&
        !currentGameState.winner &&
        getCpuControlledPlayers().length > 0 &&
        currentGameState.activePlayer === cpuPlayer &&
        currentGameState.phase === beforePhase &&
        getCpuTurnSnapshot(currentGameState) === beforeSnapshot
      ) {
        const fallbackLabel = beforePhase === 'build' ? 'ending its turn' : 'ending its phase';
        setReportMessage(`${getCpuThinkingLabel()} stalled on an online action, so it is ${fallbackLabel}.`);
        ensureSocket().emit(beforePhase === 'build' ? 'end_turn' : 'end_phase');
      }
    }, 1800);
    return;
  }

  if (
    currentGameState &&
    !currentGameState.winner &&
    !combatResolutionAnimationActive &&
    getCpuControlledPlayers().length > 0 &&
    currentGameState.activePlayer === cpuPlayer &&
    getCpuTurnSnapshot(currentGameState) === beforeSnapshot
  ) {
    const fallbackLabel = beforePhase === 'build' ? 'ending its turn' : 'ending its phase';
    setReportMessage(`${getCpuThinkingLabel()} stalled on an action, so it is ${fallbackLabel}.`);
    if (isLocalMode()) {
      applyLocalEndTurn();
    } else {
      ensureSocket().emit(currentGameState.phase === 'build' ? 'end_turn' : 'end_phase');
    }
  }
}

function scheduleCpuTurnIfNeeded() {
  clearCpuTurnTimer();
  cpuThinking = false;

  if (!currentGameState || currentGameState.winner || getCpuControlledPlayers().length === 0) {
    return;
  }

  const cpuPlayer = getCpuControlledPlayer();
  if (!cpuPlayer || currentGameState.activePlayer !== cpuPlayer) {
    return;
  }

  if (combatResolutionAnimationActive) {
    return;
  }

  cpuThinking = true;
  setReportMessage(`${getCpuThinkingLabel()} is thinking...`);
  // "Quick computer turns" (on by default) trims the pause between its actions;
  // its moves and shots still animate in full.
  let quick = true;
  try {
    quick = premiumPrefs.quickCpu !== false; // read late: the preferences load after this file
  } catch (error) {
    quick = true;
  }
  cpuTurnTimer = window.setTimeout(() => {
    cpuTurnTimer = null;
    runCpuTurn();
  }, quick ? (currentGameState.phase === 'build' ? 120 : 200) : 500);
}

// Safety net: if a CPU seat is active but nothing is scheduled, waiting on the
// server, or animating, restart its turn loop instead of leaving the game stuck.
window.setInterval(() => {
  if (
    !currentGameState ||
    currentGameState.winner ||
    cpuTurnTimer ||
    onlineCpuFallbackTimer ||
    combatResolutionAnimationActive ||
    document.hidden ||
    !getCpuControlledPlayers().includes(currentGameState.activePlayer) ||
    Date.now() - lastGameStateAppliedAt < 4000
  ) {
    return;
  }
  lastGameStateAppliedAt = Date.now();
  scheduleCpuTurnIfNeeded();
}, 2000);

function canUnitEndOnTile(unit, state, row, col) {
  if (!currentConfig || !isWithinBounds(state, row, col)) {
    return false;
  }

  if (unit.row === row && unit.col === col) {
    return true;
  }

  if (!canUnitUseTerrain(unit, state, row, col)) {
    return false;
  }

  if (!hasCompatibleSupportTransport(state, unit, row, col)) {
    return false;
  }

    const occupancy = getDestinationOccupancy(unit, state, row, col);
    if (occupancy.enemyOccupants.length > 0) {
      return false;
    }

    const marineBoardingTransport = (unit.type === 'marine' || unit.type === 'marine_raider')
      ? getAvailableFriendlyTransportForMarine(state, unit, row, col)
      : null;

    if (!canMarineOccupyDestination(unit, state, row, col)) {
      return false;
    }

    if (getAvailableFriendlyCarrierForAircraft(state, unit, row, col)) {
      return true;
    }

    if (marineBoardingTransport) {
      return true;
    }

    if (canTransportPickUpDestinationMarines(unit, state, row, col)) {
      return true;
    }

    const destinationIsFriendlyShipyard = isFriendlyShipyardTile(unit.owner, row, col, state);

    if (
      (unit.carryingFlagOwner || (hasSealMarker(unit, state) && unit.type !== 'swcc')) &&
      occupancy.friendlyOccupants.length > 0 &&
      !destinationIsFriendlyShipyard
    ) {
      return false;
    }

    if (
      occupancy.friendlyOccupants.some((candidate) => candidate.carryingFlagOwner || (hasSealMarker(candidate, state) && candidate.type !== 'swcc')) &&
      !destinationIsFriendlyShipyard
    ) {
      return false;
    }

    if (unit.isAircraft) {
      return true;
    }

    const friendlySurfaceCount = occupancy.friendlyOccupants.filter((candidate) => !candidate.isAircraft).length;
    return friendlySurfaceCount + 1 <= currentConfig.maxUnitsPerTile;
  }



/**
 * Rams only when the ship is likely lost anyway (crippled and under threat) or
 * the ram finishes something valuable. Captures are almost always worth it.
 */
function evaluateCpuRamOrBoard(state, action) {
  const unit = state.units.find((candidate) => candidate.id === action.unitId);
  const target = state.units.find((candidate) => candidate.id === action.targetId);
  if (!unit || !target) return -Infinity;
  const targetValue = getCpuUnitValue(target);
  if (action.type === 'board') {
    return 60 + targetValue * 1.1;
  }
  const unitValue = getCpuUnitValue(unit);
  const preview = NavalExtras.previewRam(unit, target, state);
  const threatened = getCpuEnemyThreatCountAtTile(state, unit.owner, unit.row, unit.col) > 0;
  const doomed = unit.hp <= 1 && threatened;
  let score = preview.escort
    ? getCpuUnitValue(preview.escort) * 0.8
    : preview.sinksTarget
      ? targetValue * 1.1 + (target.type === 'carrier' ? 200 : 0)
      : (preview.damage / Math.max(1, target.maxHp || target.hp)) * targetValue * 0.5;
  score -= doomed ? unitValue * 0.15 : unitValue * 0.9;
  return score - 20;
}
