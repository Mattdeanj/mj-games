/* ================================================================
 * CPU doctrine (hard difficulty): the tactics a good player uses.
 *   - Radar discipline (EMCON): light up only to reach a target, go silent
 *     when a lit radar would just draw fire; cruisers keep radar on while
 *     enemy aircraft are about, since their intercepts need it.
 *   - Stealth: stealthy units (F-35, F-22, B-2, SWCC) can only be shot from
 *     next door unless a drone or a cruiser's radar strips them, so they work
 *     closer to the enemy than the plain threat map suggests, and avoid
 *     enemy drones and cruisers.
 *   - Drones: fly in to strip an enemy's stealth when a friendly shooter can
 *     then hit it, before the shooters fire.
 * ================================================================ */

function usesCpuDoctrine(difficulty = localCpuDifficulty) {
  return difficulty === 'hard';
}

/* ---------- Radar discipline ---------- */

function getCpuRadarActions(state, player) {
  if (state.phase !== 'action') return [];
  return state.units
    .filter((unit) => unit.owner === player && unit.hp > 0 && !unit.transportedByUnitId && !unit.dockedOnCarrierId &&
      NavalExtras.hasShipRadar(unit) && NavalExtras.canSwitchRadar(state, unit))
    .map((unit) => ({ type: NavalExtras.isRadarOn(unit) ? 'radar_off' : 'radar_on', actorId: unit.id }));
}

/** Enemy units that could put fire on this ship next turn, with its radar lit or silent. */
function getCpuRadarExposure(state, ship, radarOn) {
  const probe = { ...ship, radarOn };
  let exposure = 0;
  state.units.forEach((enemy) => {
    if (!isCpuEnemyOwner(state, enemy.owner, ship.owner) || enemy.hp <= 0) return;
    if (enemy.dockedOnCarrierId || enemy.transportedByUnitId || enemy.isAircraft) return;
    const dice = getUnitAttackDice(enemy, probe, state) || 0;
    if (dice <= 0) return;
    const range = getUnitAttackRange(enemy, probe, state);
    const reach = range + (getMovementAllowance(enemy) || 0);
    if (getDistance(enemy.row, enemy.col, ship.row, ship.col) <= reach) exposure += dice;
  });
  return exposure;
}

function getCpuRadarTargets(state, ship, radarOn) {
  const probe = { ...ship, radarOn };
  const canGun = canUnitInitiateManualAttack(ship);
  const canTomahawk = canUnitUseTomahawk(ship);
  if (!canGun && !canTomahawk) return [];
  return state.units.filter((enemy) =>
    isCpuEnemyOwner(state, enemy.owner, ship.owner) && enemy.hp > 0 &&
    !enemy.dockedOnCarrierId && !enemy.transportedByUnitId &&
    ((canGun && canCpuUnitHitTargetNow(probe, enemy, state)) ||
      (canTomahawk && isValidTomahawkTarget(probe, enemy, state))));
}

function evaluateCpuRadarAction(state, action) {
  const ship = state.units.find((unit) => unit.id === action.actorId);
  if (!ship) return -100;
  const turningOn = action.type === 'radar_on';
  const targetsOn = getCpuRadarTargets(state, ship, true);
  const targetsOff = getCpuRadarTargets(state, ship, false);
  const offIds = new Set(targetsOff.map((unit) => unit.id));
  const onlyWithRadar = targetsOn.filter((unit) => !offIds.has(unit.id));
  const bestOnly = onlyWithRadar.reduce((best, unit) => Math.max(best, getCpuUnitValue(unit)), 0);
  const exposureDelta = getCpuRadarExposure(state, ship, true) - getCpuRadarExposure(state, ship, false);
  // Cruiser intercepts only work with radar on.
  const enemyAircraftNear = ship.type === 'cruiser'
    ? state.units.filter((unit) => isCpuEnemyOwner(state, unit.owner, ship.owner) && unit.isAircraft && unit.type !== 'drone' &&
      !unit.dockedOnCarrierId && getDistance(unit.row, unit.col, ship.row, ship.col) <= (getMovementAllowance(unit) || 5) + 2).length
    : 0;
  const shipValue = getCpuUnitValue(ship);
  let score;
  if (turningOn) {
    score = -10 - exposureDelta * (8 + shipValue * 0.08);
    if (onlyWithRadar.length > 0) score += 120 + bestOnly * 0.4;
    if (enemyAircraftNear > 0) score += 90 + enemyAircraftNear * 25;
  } else {
    score = -10 + exposureDelta * (8 + shipValue * 0.08);
    if (onlyWithRadar.length > 0) score -= 150;
    if (enemyAircraftNear > 0) score -= 200;
  }
  return score;
}

/* ---------- Stealth ---------- */

function isCpuStealthUnit(unit) {
  return Boolean(getUnitRule(unit)?.stealthAdjacentOnly);
}

/** A player's enemies on the board, worked out once per state (the CPU asks hundreds of times). */
const cpuEnemyCache = new WeakMap();
function getCpuBoardEnemies(state, player) {
  let byPlayer = cpuEnemyCache.get(state);
  if (!byPlayer) {
    byPlayer = new Map();
    cpuEnemyCache.set(state, byPlayer);
  }
  let enemies = byPlayer.get(player);
  if (!enemies) {
    enemies = state.units.filter((candidate) => isCpuEnemyOwner(state, candidate.owner, player) && candidate.hp > 0 &&
      !candidate.dockedOnCarrierId && !candidate.transportedByUnitId);
    byPlayer.set(player, enemies);
  }
  return enemies;
}

/** Would an enemy see through this unit's stealth on (row, col)? */
function isCpuStealthStrippedAt(state, unit, row, col) {
  const enemies = getCpuBoardEnemies(state, unit.owner);
  if (enemies.some((enemy) => enemy.type === 'drone' && getDistance(enemy.row, enemy.col, row, col) <= getUnitRevealRadius(enemy) + 2)) return true;
  if (unit.isAircraft && enemies.some((enemy) => enemy.type === 'cruiser' && enemy.radarOn !== false &&
    getDistance(enemy.row, enemy.col, row, col) <= NavalExtras.CRUISER_RADAR + 1)) return true;
  return false;
}

/**
 * The base threat map treats every unit as visible from full range. A stealthy
 * unit that isn't spotted can only be shot from next door, so most of that
 * threat isn't real: hand back most of the risk penalty, unless an enemy drone
 * or cruiser would strip the stealth, or the move ends next to an enemy.
 */
function getCpuStealthMoveAdjustment(state, unit, toRow, toCol, difficulty) {
  if (!isCpuStealthUnit(unit)) return 0;
  const context = getCpuTacticalContext(state, unit.owner);
  const hp = Math.max(1, unit.hp);
  const risk = Math.min(1.5, getCpuThreatAt(context, toRow, toCol) / hp);
  const riskWeight = getCpuUnitValue(unit) * 0.4 * getCpuTacticsWeight(difficulty);
  const adjacentEnemy = getCpuBoardEnemies(state, unit.owner).some((enemy) => getDistance(enemy.row, enemy.col, toRow, toCol) <= 1);
  if (isCpuStealthStrippedAt(state, unit, toRow, toCol)) {
    return -25; // spotted: the full threat applies, and a bit more for walking into it
  }
  return risk * riskWeight * (adjacentEnemy ? 0.3 : 0.75);
}

/* ---------- Drones strip stealth for the shooters ---------- */

function getCpuDroneStripBonus(state, drone, toRow, toCol) {
  const player = drone.owner;
  const reveal = getUnitRevealRadius(drone);
  const shooters = state.units.filter((unit) => unit.owner === player && unit.id !== drone.id && unit.hp > 0 &&
    !unit.dockedOnCarrierId && !unit.transportedByUnitId && canUnitInitiateManualAttack(unit));
  let best = 0;
  state.units.forEach((enemy) => {
    if (!isCpuEnemyOwner(state, enemy.owner, player) || enemy.hp <= 0 || !isCpuStealthUnit(enemy)) return;
    if (enemy.dockedOnCarrierId || enemy.transportedByUnitId) return;
    if (getDistance(toRow, toCol, enemy.row, enemy.col) > reveal) return;
    if (hasAlliedSeaGuardianCoverageAtTile(state, player, enemy.row, enemy.col)) return; // already stripped
    // A shooter that has it in range but is held off only by stealth.
    const shooterCount = shooters.filter((unit) => {
      const distance = getDistance(unit.row, unit.col, enemy.row, enemy.col);
      return distance > 1 && distance <= getUnitAttackRange(unit, enemy, state) && (getUnitAttackDice(unit, enemy, state) || 0) > 0 &&
        !canCpuUnitHitTargetNow(unit, enemy, state);
    }).length;
    if (shooterCount > 0) best = Math.max(best, 230 + getCpuUnitValue(enemy) * 0.6 + Math.min(3, shooterCount) * 25);
  });
  return best;
}

/* ---------- Hook into the CPU ---------- */

const getLegalActionsBeforeDoctrine = getLegalActions;
getLegalActions = function getLegalActionsWithDoctrine(state, player) {
  const actions = getLegalActionsBeforeDoctrine(state, player);
  if (!usesCpuDoctrine() || WorldMap.isWorldState(state)) return actions;
  return [...actions, ...getCpuRadarActions(state, player)];
};

const evaluateActionBeforeDoctrine = evaluateAction;
evaluateAction = function evaluateActionWithDoctrine(state, action, difficulty = localCpuDifficulty) {
  if (action.type === 'radar_on' || action.type === 'radar_off') {
    return evaluateCpuRadarAction(state, action);
  }
  const score = evaluateActionBeforeDoctrine(state, action, difficulty);
  if (!usesCpuDoctrine(difficulty) || !Number.isFinite(score) || WorldMap.isWorldState(state)) return score;
  if (action.type === 'move') {
    const unit = state.units.find((candidate) => candidate.id === action.unitId);
    if (!unit) return score;
    if (unit.type === 'drone') return score + getCpuDroneStripBonus(state, unit, action.toRow, action.toCol);
    return score + getCpuStealthMoveAdjustment(state, unit, action.toRow, action.toCol, difficulty);
  }
  return score;
};

const executeCpuActionBeforeDoctrine = executeCpuAction;
executeCpuAction = function executeCpuActionWithDoctrine(action) {
  if (action && (action.type === 'radar_on' || action.type === 'radar_off')) {
    const on = action.type === 'radar_on';
    if (isLocalMode()) {
      applyLocalSetShipRadar(action.actorId, on);
    } else {
      ensureSocket().emit('set_ship_radar', { unitId: action.actorId, on });
    }
    return;
  }
  return executeCpuActionBeforeDoctrine(action);
};
