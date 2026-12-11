/* ================================================================
 * CPU tactics layer.
 *
 * The base CPU scores one action at a time with hand-tuned heuristics. This
 * layer adds probability-aware judgement on top:
 *   - attacks are valued by real kill odds and expected damage, not dice count
 *   - focus fire: finish wounded units, set up kills other units can complete
 *   - return fire: weigh the counterattack risk, let ranged units shoot first
 *   - escorts: don't waste shots that a destroyer will soak
 *   - moves: read a next-turn threat map, keep valuable ships out of it, retreat
 *     wounded ships, and step into firing positions (ideally outside the
 *     enemy's own reach)
 * Medium uses it at reduced weight, Hard at full weight.
 * ================================================================ */
const cpuTacticsCache = new WeakMap();

function getCpuTacticsWeight(difficulty) {
  if (difficulty === 'hard') return 1;
  if (difficulty === 'medium' || !difficulty) return 0.55;
  return 0;
}

function getCpuHitChance(attacker, target) {
  return Math.max(0, Math.min(1, 1 - getAttackHitChance(attacker, target)));
}

function getCpuReadyAttackers(state, player) {
  return state.units.filter((unit) =>
    unit.owner === player &&
    unit.hp > 0 &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId &&
    canUnitInitiateManualAttack(unit));
}

/* The same three tests as always, cheapest first: the computer asks this for every square a
 * ship could move to against every enemy, and most enemies are simply out of range, so the
 * targeting rules (the slowest check) now run only for ones in reach. All three only read. */
function canCpuUnitHitTargetNow(unit, target, state) {
  return getDistance(unit.row, unit.col, target.row, target.col) <= getUnitAttackRange(unit, target, state) &&
    getUnitAttackDice(unit, target, state) > 0 &&
    canAttackTarget(unit, target, state);
}

const CPU_LIT_SHIP = { type: 'destroyer', radarOn: true };

/** Per-state context: enemy threat map for next turn and our ready shooters. */
function getCpuTacticalContext(state, player) {
  const cached = cpuTacticsCache.get(state);
  if (cached && cached.player === player) return cached;
  const threat = new Map(); // tileKey -> expected hits an enemy volley could land there next turn
  const threatSources = new Map(); // tileKey -> number of enemy units that can reach it
  state.units.forEach((enemyUnit) => {
    if (!isCpuEnemyOwner(state, enemyUnit.owner, player)) return;
    if (!canUnitThreaten(enemyUnit, state)) return;
    const dice = getUnitAttackDice(enemyUnit, null, state);
    // Measured against a lit ship: the computer keeps its radar on.
    const { threat: zone } = getUnitThreatZone(enemyUnit, state, CPU_LIT_SHIP);
    zone.forEach((key) => {
      threat.set(key, (threat.get(key) || 0) + dice * 0.6);
      threatSources.set(key, (threatSources.get(key) || 0) + 1);
    });
  });
  const context = { player, threat, threatSources, readyAttackers: getCpuReadyAttackers(state, player) };
  cpuTacticsCache.set(state, context);
  return context;
}

function getCpuThreatAt(context, row, col) {
  return context.threat.get(getTileKey(row, col)) || 0;
}

/** Odds for one attacker firing at one target (mirrors the combat preview rules). */
function getCpuAttackOdds(attacker, target, state) {
  const dice = getUnitAttackDice(attacker, target, state);
  const pHit = getCpuHitChance(attacker, target);
  const escorts = getTileUnits(state, target.row, target.col)
    .filter((unit) => unit.owner === target.owner && unit.type === 'destroyer' && unit.id !== target.id);
  const escortSoaks = escorts.length > 0 && target.type !== 'destroyer';
  const flares = Boolean(target.isAircraft && target.flareLoaded);
  const distribution = binomialDistribution(dice, pHit);
  let killChance = 0;
  let expected = 0;
  distribution.forEach((probability, hits) => {
    const damage = escortSoaks ? 0 : hits;
    expected += probability * Math.min(damage, target.hp);
    if (!flares && damage >= target.hp) killChance += probability;
  });
  const exposed = isInCounterReach(attacker, target, state) && canUnitCounterattackAgainst(target, attacker, state);
  const counterChance = exposed ? (1 - killChance) * (1 - getCounterattackHitChance(target, state)) : 0;
  return { dice, pHit, expected, killChance, escortSoaks, exposed, counterChance };
}

/** Extra score for an attack action. */
function getCpuAttackTacticsBonus(state, attacker, target, difficulty) {
  const weight = getCpuTacticsWeight(difficulty);
  if (!weight || !attacker || !target) return 0;
  const player = attacker.owner;
  const context = getCpuTacticalContext(state, player);
  const odds = getCpuAttackOdds(attacker, target, state);
  const targetValue = getCpuUnitValue(target);
  const attackerValue = getCpuUnitValue(attacker);
  const maxHp = target.maxHp || target.hp || 1;
  let bonus = 0;

  // Kill odds and real expected damage.
  bonus += odds.killChance * (120 + targetValue * 0.7);
  bonus += (odds.expected / maxHp) * targetValue * 0.45;

  // Focus fire: wounded targets are worth finishing.
  bonus += (1 - target.hp / maxHp) * 70;

  // Set-up kills: can the rest of the fleet finish what this shot starts?
  const followUps = context.readyAttackers.filter((unit) =>
    unit.id !== attacker.id && canCpuUnitHitTargetNow(unit, target, state));
  const followUpExpected = followUps.reduce((sum, unit) =>
    sum + getUnitAttackDice(unit, target, state) * getCpuHitChance(unit, target), 0);
  if (!odds.escortSoaks && odds.killChance < 0.9 && odds.expected + followUpExpected >= target.hp) {
    bonus += 55;
  }

  // Shots a destroyer escort will soak are mostly wasted on the escorted ship.
  if (odds.escortSoaks) {
    bonus -= 70 + targetValue * 0.25;
  }

  // Return fire: weigh the risk, and let units that won't draw it shoot first.
  if (odds.exposed) {
    const lethal = attacker.hp <= 1;
    bonus -= odds.counterChance * (attackerValue * (lethal ? 0.9 : 0.3) + 20);
    const safeShooterAvailable = followUps.some((unit) =>
      !(isInCounterReach(unit, target, state) && canUnitCounterattackAgainst(target, unit, state)));
    if (safeShooterAvailable && odds.killChance < 0.95) {
      bonus -= 45;
    }
  }

  return bonus * weight;
}

/** Extra score for a single-unit move. */
function getCpuMoveTacticsBonus(state, unit, toRow, toCol, difficulty) {
  const weight = getCpuTacticsWeight(difficulty);
  if (!weight || !unit) return 0;
  const player = unit.owner;
  const context = getCpuTacticalContext(state, player);
  const unitValue = getCpuUnitValue(unit);
  const maxHp = unit.maxHp || unit.hp || 1;
  const hp = Math.max(1, unit.hp);
  const precious = unit.type === 'carrier' || Boolean(unit.carryingFlagOwner) || unit.admiralLoaded;
  let bonus = 0;

  // Danger next turn: expected hits relative to remaining HP.
  const riskAt = (row, col) => Math.min(1.5, getCpuThreatAt(context, row, col) / hp);
  const riskBefore = riskAt(unit.row, unit.col);
  const riskAfter = riskAt(toRow, toCol);
  const riskWeight = unitValue * (precious ? 0.75 : 0.4);
  bonus -= riskAfter * riskWeight;
  bonus += riskBefore * riskWeight * 0.5; // credit for getting out of danger

  // Wounded ships pull back toward the home yard.
  if (!unit.isAircraft && unit.hp / maxHp <= 0.5) {
    const yard = getCpuHomeShipyard(state, player);
    if (yard) {
      const closer = getDistance(unit.row, unit.col, yard.row, yard.col) - getDistance(toRow, toCol, yard.row, yard.col);
      bonus += closer * 14;
    }
  }

  // Firing positions: step into range of something worth shooting.
  const canStillAttack = canUnitInitiateManualAttack(unit) && getUnitAttackDice(unit, null, state) > 0;
  if (canStillAttack && !unit.isAircraft) {
    const moved = { ...unit, row: toRow, col: toCol };
    let bestTarget = null;
    let bestValue = 0;
    state.units.forEach((enemyUnit) => {
      if (!isCpuEnemyOwner(state, enemyUnit.owner, player) || enemyUnit.hp <= 0) return;
      if (enemyUnit.dockedOnCarrierId || enemyUnit.transportedByUnitId) return;
      if (!canCpuUnitHitTargetNow(moved, enemyUnit, state)) return;
      const value = getCpuUnitValue(enemyUnit) * (1 + (1 - enemyUnit.hp / (enemyUnit.maxHp || 1)));
      if (value > bestValue) {
        bestValue = value;
        bestTarget = enemyUnit;
      }
    });
    if (bestTarget) {
      bonus += Math.min(70, 18 + bestValue * 0.22);
      // Stand-off: in our range but outside theirs.
      const theirRange = getMaxAttackRange(bestTarget, state);
      if (getDistance(toRow, toCol, bestTarget.row, bestTarget.col) > theirRange) {
        bonus += 28;
      }
    }
  }

  return bonus * weight;
}
