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

/**
 * Where `hits` hits on this target land under the escort rule (NavalExtras.soakHitsWithEscorts, as both
 * engines apply it): destroyers of the target's fleet on its square take them in turn until they sink, the
 * rest reach the target. Firing at a destroyer shares the hits round its square's destroyers.
 * Returns { toTarget, escorts: [{ unit, lost }] } (escorts other than the target).
 */
function getCpuEscortSpread(state, target, hits) {
  const pool = (state.units || []).filter((unit) =>
    unit.hp > 0 && unit.type === 'destroyer' && unit.owner === target.owner &&
    unit.row === target.row && unit.col === target.col && !unit.dockedOnCarrierId && !unit.transportedByUnitId);
  if (!pool.length || !(hits > 0)) return { toTarget: Math.max(0, hits), escorts: [] };
  const scratch = { units: pool.map((unit) => ({ ...unit })) };
  const scratchTarget = scratch.units.find((unit) => unit.id === target.id) || { ...target };
  const left = NavalExtras.soakHitsWithEscorts(scratch, scratchTarget, hits, { includeTarget: true });
  const escorts = [];
  let toTarget = left;
  scratch.units.forEach((copy, index) => {
    const lost = pool[index].hp - Math.max(0, copy.hp);
    if (copy.id === target.id) toTarget = lost;
    else if (lost > 0) escorts.push({ unit: pool[index], lost });
  });
  return { toTarget, escorts };
}

/** What `lost` hits on an escort destroyer are worth, scored as getCpuAttackTacticsBonus scores a target. */
function getCpuEscortLossWorth(unit, lost) {
  const worth = getCpuUnitValue(unit);
  const maxHp = Math.max(1, unit.maxHp || unit.hp);
  return (lost / maxHp) * worth * 0.45 + (lost >= unit.hp ? 120 + worth * 0.7 + (1 - unit.hp / maxHp) * 70 : 0);
}

/**
 * Where a missile or torpedo lands (fire_torpedo, fire_tomahawk, fire_special), as the engines fire them:
 * destroyers sharing a non-destroyer target's square take the damage first while afloat (soakHitsWithEscorts,
 * includeTarget false), and flares spoil a lethal hit on an aircraft. outcomes: [[damage, probability], ...].
 * Returns { expected, unguarded, killChance, escortGain }: damage reaching the target, what it would be with no
 * escorts there, the chance it sinks, and the worth of the escorts hurt or sunk on the way.
 */
function getCpuStrikeOdds(state, target, outcomes) {
  const flares = Boolean(target.isAircraft && target.flareLoaded);
  const hp = Math.max(0, target.hp);
  let expected = 0;
  let unguarded = 0;
  let killChance = 0;
  let escortGain = 0;
  outcomes.forEach(([damage, probability]) => {
    if (!(probability > 0) || !(damage > 0)) return;
    const spread = target.type === 'destroyer'
      ? { toTarget: damage, escorts: [] }
      : getCpuEscortSpread(state, target, damage);
    const lethal = spread.toTarget >= hp;
    if (!(flares && lethal)) expected += probability * Math.min(spread.toTarget, hp);
    if (lethal && spread.toTarget > 0 && !flares) killChance += probability;
    if (!(flares && damage >= hp)) unguarded += probability * Math.min(damage, hp);
    spread.escorts.forEach(({ unit, lost }) => { escortGain += probability * getCpuEscortLossWorth(unit, lost); });
  });
  return { expected, unguarded, killChance, escortGain };
}

/** Odds for one attacker firing at one target (mirrors the combat preview rules). */
function getCpuAttackOdds(attacker, target, state) {
  const dice = getUnitAttackDice(attacker, target, state);
  const pHit = getCpuHitChance(attacker, target);
  const escorts = getTileUnits(state, target.row, target.col)
    .filter((unit) => unit.owner === target.owner && unit.type === 'destroyer' && unit.id !== target.id && unit.hp > 0);
  const escortSoaks = escorts.length > 0 && target.type !== 'destroyer';
  const flares = Boolean(target.isAircraft && target.flareLoaded);
  const distribution = binomialDistribution(dice, pHit);
  let killChance = 0;
  let expected = 0;
  // Escort destroyers hurt on the way count too.
  let escortGain = 0;
  // Firing at an escort destroyer: hits left over once every destroyer there is gone are lost,
  // though they would have reached the ship it guards.
  let overflowLost = 0;
  const destroyerHp = target.type === 'destroyer'
    ? escorts.reduce((sum, unit) => sum + unit.hp, Math.max(0, target.hp)) : 0;
  distribution.forEach((probability, hits) => {
    if (!probability) return;
    const spread = getCpuEscortSpread(state, target, hits);
    const damage = spread.toTarget;
    expected += probability * Math.min(damage, target.hp);
    if (!flares && damage >= target.hp) killChance += probability;
    // Scored as getCpuAttackTacticsBonus scores the target: a kill, damage, and finishing the wounded.
    spread.escorts.forEach(({ unit, lost }) => { escortGain += probability * getCpuEscortLossWorth(unit, lost); });
    if (target.type === 'destroyer') overflowLost += probability * Math.max(0, hits - destroyerHp);
  });
  const exposed = isInCounterReach(attacker, target, state) && canUnitCounterattackAgainst(target, attacker, state);
  const counterChance = exposed ? (1 - killChance) * (1 - getCounterattackHitChance(target, state)) : 0;
  return { dice, pHit, expected, killChance, escortSoaks, escortGain, overflowLost, exposed, counterChance };
}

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

  // Escorts: the hits they soak never reach the escorted ship (its odds above count only what gets
  // through), but they land on the escorts, which count as a shot at them would. A shot at an escort
  // wastes what's left over once it's gone, when the ship it guards was in reach.
  if (odds.escortSoaks) bonus += odds.escortGain;
  if (target.type === 'destroyer' && odds.overflowLost > 0.05) {
    const guarded = getAttackableTargets(attacker, state).filter((unit) =>
      unit.type !== 'destroyer' && unit.owner === target.owner && unit.row === target.row && unit.col === target.col);
    if (guarded.length) {
      const worth = Math.max(...guarded.map((unit) => getCpuUnitValue(unit)));
      bonus -= odds.overflowLost * (50 + worth * 0.6);
    }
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
