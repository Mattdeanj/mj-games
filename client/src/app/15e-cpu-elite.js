/* ================================================================
 * CPU levels 4 and 5: the look-ahead admirals.
 *
 * Levels 1 to 3 (Easy, Medium, Hard) score one action at a time. Levels 4 and
 * 5 start from the Hard CPU's score for each action, then play the best
 * candidates out on a copy of the board and judge the position that results:
 *   - material: what each side still has afloat, and how damaged it is
 *   - the reply: the best volley the enemy could fire back next turn, shot by
 *     shot, each enemy unit taking the target that costs this fleet most
 * So they shoot the unit that would have shot back, strike and then step out
 * of reach, and never park a carrier where the enemy can sink it.
 *
 * Level 4 plays out a few candidates, lets the look-ahead nudge the Hard CPU's
 * choice rather than overrule it, counts only the enemy's guns and keeps a
 * little randomness. Level 5 plays out far more (every attack, several moves
 * per unit, ways out of danger), gives the look-ahead the deciding say, also
 * plays out its own Tomahawks, torpedoes and Harpoons, counts the enemy's
 * loaded missiles in the reply, and never leaves a choice to chance.
 *
 * Both build the same fleets as Hard, and both read the board the way a player
 * does: units this fleet can't see (submerged submarines, unseen mines) are
 * left out of the look-ahead. The world map and the zombie fleet keep the Hard
 * CPU's play.
 *
 * Tuned with tests/e2e/level-bench.mjs (see docs/polish-log.md, 2026-12-10).
 * Tried and dropped because they lost games or changed nothing over 100-game
 * matches: assuming the enemy piles all its fire on one ship, valuing shots
 * still to come this turn, pressing harder when ahead, holding fire on losing
 * trades, closing the range before firing, and buying more aircraft,
 * submarines or torpedoes than Hard does.
 * ================================================================ */
const cpuEliteOff = new Set(); // tests: switch the look-ahead off for a seat

const CPU_ELITE_PROFILES = {
  4: { pool: 6, perUnitMoves: 1, escapeMoves: 1, weight: 0.25, reply: 0.8, missiles: false, noise: 12 },
  5: { pool: 14, perUnitMoves: 3, escapeMoves: 2, weight: 1.5, reply: 0.8, missiles: true, noise: 0 },
};

function usesCpuElite(state, player) {
  return getCpuLevelForPlayer(player, state) >= 4 &&
    !cpuEliteOff.has(player) &&
    !WorldMap.isWorldState(state) &&
    !(isZombieMode(state) && isZombieOwner(state, player));
}

const CPU_ELITE_IGNORED_TYPES = new Set(['mine', 'iceberg', 'flag_bridge']);

/* ---------- What a unit is worth ---------- */

function getCpuEliteCargoValues(state) {
  const cargo = new Map();
  state.units.forEach((unit) => {
    const hostId = unit.dockedOnCarrierId || unit.transportedByUnitId;
    if (!hostId || unit.hp <= 0) return;
    cargo.set(hostId, (cargo.get(hostId) || 0) + getCpuUnitValue(unit));
  });
  return cargo;
}

function getCpuEliteCarrierStake(state, unit, carrierCounts) {
  if (unit.type !== 'carrier') return 0;
  if (state.objectiveMode !== 'carrier_elimination') return 40;
  return (carrierCounts.get(unit.owner) || 0) <= 1 ? 420 : 130;
}

function getCpuEliteCarrierCounts(state) {
  const counts = new Map();
  state.units.forEach((unit) => {
    if (unit.type === 'carrier' && unit.hp > 0) counts.set(unit.owner, (counts.get(unit.owner) || 0) + 1);
  });
  return counts;
}

/* ---------- Where each enemy unit could strike next turn ---------- */

let cpuEliteZoneCache = { key: null, zones: new Map() };

/**
 * Where a unit can get to on its next turn, and what it can fire on from there.
 * Worked out once per unit and square each turn (other units in the way are ignored).
 */
function getCpuEliteZone(state, unit) {
  const cacheKey = `${currentRoomId}|${state.turn}|${state.activePlayer}`;
  if (cpuEliteZoneCache.key !== cacheKey) cpuEliteZoneCache = { key: cacheKey, zones: new Map() };
  const zoneKey = `${unit.id}|${unit.row},${unit.col}|${unit.dockedOnCarrierId || ''}`;
  if (cpuEliteZoneCache.zones.has(zoneKey)) return cpuEliteZoneCache.zones.get(zoneKey);
  let probe = unit;
  if (unit.dockedOnCarrierId) {
    // Aircraft on deck launch from wherever their carrier is.
    const host = state.units.find((candidate) => candidate.id === unit.dockedOnCarrierId);
    probe = host ? { ...unit, dockedOnCarrierId: null, row: host.row, col: host.col } : null;
  }
  let zone = null;
  if (probe && canUnitThreaten(probe, state)) {
    const shooter = NavalExtras.hasShipRadar(probe) ? { ...probe, radarOn: true } : probe;
    const tiles = getFreshReachTiles(probe, state).map(([row, col]) => [row, col]);
    tiles.push([probe.row, probe.col]);
    zone = { tiles, reach: new Set(tiles.map(([row, col]) => getTileKey(row, col))), threat: new Set(), strikes: new Map() };
    const range = getMaxAttackRange(shooter, state, CPU_LIT_SHIP);
    tiles.forEach(([row, col]) => addRangeDiamond(zone.threat, state, row, col, range));
  }
  cpuEliteZoneCache.zones.set(zoneKey, zone);
  return zone;
}

/** Squares a missile of this range could reach from anywhere the unit can get to. */
function getCpuEliteStrikeZone(state, zone, range) {
  if (!zone.strikes.has(range)) {
    const keys = new Set();
    zone.tiles.forEach(([row, col]) => addRangeDiamond(keys, state, row, col, range));
    zone.strikes.set(range, keys);
  }
  return zone.strikes.get(range);
}

const CPU_ELITE_MISSILE_SHIPS = new Set(['destroyer', 'submarine', 'frigate', 'battleship']);

/** The loaded missile or torpedo a unit could fire in place of its guns, if any. */
function getCpuEliteLoadedStrike(unit) {
  if (CPU_ELITE_MISSILE_SHIPS.has(unit.type)) {
    if ((unit.tomahawkCharges || 0) > 0) return { dice: 2, hitChance: 1, range: 5, tomahawk: true };
    if (unit.torpedoLoaded) return { dice: 2, hitChance: 1, range: 2, torpedo: true };
  }
  const weapon = NavalExtras.getSpecialWeapon(unit);
  if (!weapon || weapon.link || (unit.specialCharges || 0) <= 0) return null;
  if (weapon.autoDamage) return { dice: weapon.autoDamage, hitChance: 1, range: weapon.range };
  return { dice: Math.min(weapon.dice, weapon.maxDamage || weapon.dice), hitChance: 1 - currentConfig.diceHitChance, range: weapon.range };
}

function canCpuEliteStrikeHit(state, strike, zone, target) {
  if (target.isAircraft || target.type === 'iceberg') return false;
  if (target.type === 'submarine' && (target.submerged || strike.tomahawk)) return false;
  if (target.type === 'marine' || target.type === 'marine_raider' || target.type === 'seal') return false;
  if ((strike.tomahawk || strike.torpedo) && target.type === 'dock' && isDockProtectedByTower(target, state)) return false;
  if (strike.torpedo && !isWaterTile(state, target.row, target.col)) return false;
  if (currentUnitRules?.[target.type]?.stealthAdjacentOnly && !(strike.torpedo && target.type === 'submarine') &&
    !isCpuStealthStrippedAt(state, target, target.row, target.col)) return false;
  return getCpuEliteStrikeZone(state, zone, strike.range).has(getTileKey(target.row, target.col));
}

function isCpuEliteNextToReach(zone, row, col) {
  return zone.reach.has(getTileKey(row, col)) ||
    zone.reach.has(getTileKey(row - 1, col)) || zone.reach.has(getTileKey(row + 1, col)) ||
    zone.reach.has(getTileKey(row, col - 1)) || zone.reach.has(getTileKey(row, col + 1));
}

/** Could this enemy unit fire on this unit of ours next turn? Returns its dice, or 0. */
function getCpuEliteReplyDice(state, enemy, zone, target) {
  const rule = currentUnitRules?.[enemy.type];
  const targetRule = currentUnitRules?.[target.type];
  if (target.isAircraft && rule?.canAttackAir === false) return 0;
  if (target.type === 'submarine') {
    if (target.submerged || rule?.canAttackSub === false) return 0;
  }
  if (target.type === 'dock' && isDockProtectedByTower(target, state)) return 0;
  if (targetRule?.stealthAdjacentOnly && !isCpuStealthStrippedAt(state, target, target.row, target.col)) {
    if (rule?.canAttackSub === false) return 0;
    if (!isCpuEliteNextToReach(zone, target.row, target.col)) return 0;
  } else if (!zone.threat.has(getTileKey(target.row, target.col))) {
    return 0;
  }
  return Math.max(0, getUnitAttackDice(enemy, target, state) || 0);
}

/* ---------- Volleys: who shoots what, and what it costs ---------- */

function addCpuEliteHits(distribution, dice, hitChance, hp) {
  const hits = binomialDistribution(dice, hitChance);
  const next = new Array(hp + 1).fill(0);
  for (let taken = 0; taken <= hp; taken += 1) {
    const probability = distribution[taken];
    if (!probability) continue;
    for (let landed = 0; landed < hits.length; landed += 1) {
      next[Math.min(hp, taken + landed)] += probability * hits[landed];
    }
  }
  return next;
}

/** Expected value lost by a target with this damage spread: sunk in full, damaged in part. */
function getCpuEliteLoss(target, distribution) {
  let loss = distribution[target.hp] * target.worth;
  for (let taken = 1; taken < target.hp; taken += 1) {
    loss += distribution[taken] * target.worth * 0.3 * (taken / target.hp);
  }
  return loss;
}

/**
 * The best volley these shots can fire at these targets.
 * shots: [{ options: [{ index, dice, hitChance }] }], strongest first.
 * targets: [{ hp, worth, escorts: [index] }]. A ship with a destroyer beside it
 * can't be hurt until the destroyer is (probably) gone.
 */
function resolveCpuEliteVolley(shots, targets) {
  const spread = targets.map((target) => {
    const distribution = new Array(target.hp + 1).fill(0);
    distribution[0] = 1;
    return distribution;
  });
  let total = 0;
  const open = (index) => targets[index].escorts.every((escort) => spread[escort][targets[escort].hp] >= 0.5);
  const fire = (option) => {
    const target = targets[option.index];
    const next = addCpuEliteHits(spread[option.index], option.dice, option.hitChance, target.hp);
    return { next, gain: getCpuEliteLoss(target, next) - getCpuEliteLoss(target, spread[option.index]) };
  };
  shots.forEach((shot) => {
    let best = null;
    shot.options.forEach((option) => {
      if (!open(option.index)) return;
      const result = fire(option);
      if (!best || result.gain > best.gain) best = { option, ...result };
    });
    if (best && best.gain > 0) {
      spread[best.option.index] = best.next;
      total += best.gain;
    }
  });
  return total;
}

function getCpuEliteTargets(state, isTarget, cargo, carrierCounts) {
  const targets = [];
  state.units.forEach((unit) => {
    if (unit.hp <= 0 || unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    if (CPU_ELITE_IGNORED_TYPES.has(unit.type) || !isTarget(unit)) return;
    targets.push({
      unit,
      hp: Math.max(1, Math.ceil(unit.hp)),
      worth: getCpuUnitValue(unit) + (cargo.get(unit.id) || 0) + getCpuEliteCarrierStake(state, unit, carrierCounts),
      escorts: [],
    });
  });
  targets.forEach((target) => {
    if (target.unit.type === 'destroyer') return;
    targets.forEach((other, index) => {
      if (other.unit.type === 'destroyer' && other.unit.owner === target.unit.owner &&
        other.unit.row === target.unit.row && other.unit.col === target.unit.col) {
        target.escorts.push(index);
      }
    });
  });
  return targets;
}

/**
 * Expected value of this fleet that the enemy's best reply would destroy next
 * turn: every enemy unit this fleet can see, firing its guns or a loaded missile.
 */
function getCpuEliteReplyLoss(state, player, profile, cargo, carrierCounts) {
  const targets = getCpuEliteTargets(state, (unit) => unit.owner === player, cargo, carrierCounts);
  if (!targets.length) return 0;
  const shots = [];
  state.units.forEach((shooter) => {
    if (shooter.hp <= 0 || shooter.transportedByUnitId || CPU_ELITE_IGNORED_TYPES.has(shooter.type)) return;
    if (!isCpuEnemyOwner(state, shooter.owner, player)) return;
    const seen = shooter.dockedOnCarrierId ? state.units.find((host) => host.id === shooter.dockedOnCarrierId) : shooter;
    if (!seen || !isUnitVisibleToOwner(state, player, seen)) return;
    const zone = getCpuEliteZone(state, shooter);
    if (!zone) return;
    const hitChance = isNavalShipType(shooter) ? 0.55 : 1 - currentConfig.diceHitChance;
    const strike = profile.missiles ? getCpuEliteLoadedStrike(shooter) : null;
    const guns = [];
    const best = [];
    let gunPower = 0;
    let bestPower = 0;
    targets.forEach((target, index) => {
      const dice = getCpuEliteReplyDice(state, shooter, zone, target.unit);
      const gun = dice > 0 ? { index, dice, hitChance } : null;
      if (gun) {
        guns.push(gun);
        gunPower = Math.max(gunPower, dice * hitChance);
      }
      const missile = strike && canCpuEliteStrikeHit(state, strike, zone, target.unit)
        ? { index, dice: strike.dice, hitChance: strike.hitChance }
        : null;
      const pick = missile && (!gun || missile.dice * missile.hitChance >= gun.dice * gun.hitChance) ? missile : gun;
      if (pick) {
        best.push(pick);
        bestPower = Math.max(bestPower, pick.dice * pick.hitChance);
      }
    });
    // A missile takes the place of one attack; an aircraft's second pass is guns only.
    if (best.length) shots.push({ options: best, power: bestPower });
    const count = shooter.isAircraft ? getAircraftAttackLimit(shooter) : 1;
    for (let shot = 1; shot < count; shot += 1) {
      if (guns.length) shots.push({ options: guns, power: gunPower });
    }
  });
  if (!shots.length) return 0;
  shots.sort((a, b) => b.power - a.power);
  return resolveCpuEliteVolley(shots, targets);
}

/* ---------- Judging a position ---------- */

function evaluateCpuElitePosition(state, player, profile) {
  if (state.winner) {
    return areOwnersAllied(state, state.winner, player) ? 5000 : -5000;
  }
  const carrierCounts = getCpuEliteCarrierCounts(state);
  const cargo = getCpuEliteCargoValues(state);
  let material = 0;
  state.units.forEach((unit) => {
    if (unit.hp <= 0 || CPU_ELITE_IGNORED_TYPES.has(unit.type)) return;
    const side = unit.owner === player ? 1
      : isCpuEnemyOwner(state, unit.owner, player) ? -1
        : areOwnersAllied(state, unit.owner, player) ? 0.5 : 0;
    if (!side) return;
    const health = 0.4 + 0.6 * Math.min(1, unit.hp / (unit.maxHp || unit.hp || 1));
    material += side * (getCpuUnitValue(unit) * health + getCpuEliteCarrierStake(state, unit, carrierCounts));
  });
  return material - profile.reply * getCpuEliteReplyLoss(state, player, profile, cargo, carrierCounts);
}

/* ---------- Playing a candidate out ---------- */

function markCpuEliteAttacker(attacker) {
  if (attacker.isAircraft) {
    const remainingMove = typeof attacker.remainingMove === 'number' ? attacker.remainingMove : getMovementAllowance(attacker);
    attacker.aircraftActionsUsed = getAircraftActionsUsed(attacker) + 1;
    attacker.remainingMove = remainingMove;
    attacker.aircraftActionStage = 'attacked';
    attacker.hasActed = attacker.aircraftActionsUsed >= getAircraftAttackLimit(attacker) && remainingMove <= 0;
  } else if (canUnitSplitMove(attacker)) {
    attacker.aircraftActionStage = 'attacked';
  } else {
    attacker.attackedThisTurn = true;
    attacker.hasActed = Boolean(attacker.movedThisTurn);
  }
}

function removeCpuEliteUnit(state, unitId) {
  state.units = state.units.filter((unit) =>
    unit.id !== unitId && unit.dockedOnCarrierId !== unitId && unit.transportedByUnitId !== unitId);
}

/**
 * Expected position value after an attack: each number of hits, landed by the escort rule (escort
 * destroyers on the target's square take them first, the rest reach the target), then return fire or not.
 */
function evaluateCpuEliteAttack(base, action, player, profile) {
  const attacker = base.units.find((unit) => unit.id === action.attackerId);
  const target = base.units.find((unit) => unit.id === action.targetId);
  if (!attacker || !target) return null;
  const odds = getCpuAttackOdds(attacker, target, base);
  const flares = Boolean(target.isAircraft && target.flareLoaded);
  const counterHit = odds.exposed ? Math.max(0, Math.min(1, 1 - getCounterattackHitChance(target, base))) : 0;
  // Outcomes that leave the board the same are scored once.
  const outcomes = new Map();
  binomialDistribution(odds.dice, odds.pHit).forEach((probability, hits) => {
    if (!probability) return;
    const spread = getCpuEscortSpread(base, target, hits);
    let toTarget = Math.min(spread.toTarget, target.hp);
    if (flares && toTarget >= target.hp) toTarget = Math.max(0, target.hp - 1);
    const key = `${toTarget}|${spread.escorts.map((entry) => `${entry.unit.id}:${entry.lost}`).join(',')}`;
    const entry = outcomes.get(key) || { probability: 0, toTarget, escorts: spread.escorts };
    entry.probability += probability;
    outcomes.set(key, entry);
  });
  const after = (outcome, hitBack) => {
    const next = cloneGameState(base);
    const nextAttacker = next.units.find((unit) => unit.id === attacker.id);
    markCpuEliteAttacker(nextAttacker);
    outcome.escorts.forEach(({ unit, lost }) => {
      const escort = next.units.find((candidate) => candidate.id === unit.id);
      if (escort) escort.hp -= lost;
    });
    const nextTarget = next.units.find((unit) => unit.id === target.id);
    if (nextTarget) nextTarget.hp -= outcome.toTarget;
    if (hitBack) {
      if (nextAttacker.hp <= 1) removeCpuEliteUnit(next, attacker.id);
      else nextAttacker.hp -= 1;
    }
    removeCpuEliteSunk(next);
    updateWinner(next);
    return evaluateCpuElitePosition(next, player, profile);
  };
  let value = 0;
  outcomes.forEach((outcome) => {
    const sunk = outcome.toTarget >= target.hp;
    const hitBack = sunk ? 0 : counterHit;
    if (hitBack > 0.02) {
      value += outcome.probability * (hitBack * after(outcome, true) + (1 - hitBack) * after(outcome, false));
    } else {
      value += outcome.probability * after(outcome, false);
    }
  });
  return value;
}

function removeCpuEliteSunk(state) {
  const sunk = new Set(state.units.filter((unit) => unit.hp <= 0).map((unit) => unit.id));
  if (!sunk.size) return;
  state.units = state.units.filter((unit) =>
    !sunk.has(unit.id) && !sunk.has(unit.dockedOnCarrierId) && !sunk.has(unit.transportedByUnitId));
}

/** Expected position value after a missile or torpedo: Tomahawk, torpedo, Harpoon, SM-6, JASSM. */
function evaluateCpuEliteStrike(base, action, player, profile) {
  const actor = base.units.find((unit) => unit.id === action.actorId);
  const target = base.units.find((unit) => unit.id === action.targetId);
  if (!actor || !target) return null;
  const heavy = action.type === 'fire_tomahawk' || action.type === 'fire_torpedo';
  const weapon = heavy ? null : NavalExtras.getSpecialWeapon(actor);
  if (!heavy && (!weapon || weapon.link)) return null;
  const outcomes = new Map(); // damage -> probability
  if (heavy) {
    outcomes.set(2, 1);
  } else if (weapon.autoDamage) {
    outcomes.set(weapon.autoDamage, 1);
  } else {
    binomialDistribution(weapon.dice, getCpuHitChance(actor, target)).forEach((probability, hits) => {
      const damage = Math.min(hits, weapon.maxDamage || hits);
      outcomes.set(damage, (outcomes.get(damage) || 0) + probability);
    });
  }
  let value = 0;
  outcomes.forEach((probability, hits) => {
    if (probability <= 0) return;
    const next = cloneGameState(base);
    const nextActor = next.units.find((unit) => unit.id === actor.id);
    const nextTarget = next.units.find((unit) => unit.id === target.id);
    // Destroyers beside the target take missiles and torpedoes first.
    const damage = NavalExtras.soakHitsWithEscorts(next, nextTarget, hits, { includeTarget: false });
    nextTarget.hp -= damage;
    removeCpuEliteSunk(next);
    if (action.type === 'fire_tomahawk') nextActor.tomahawkCharges = Math.max(0, (nextActor.tomahawkCharges || 0) - 1);
    else if (action.type === 'fire_torpedo') nextActor.torpedoLoaded = false;
    else nextActor.specialCharges = Math.max(0, (nextActor.specialCharges || 0) - 1);
    markCpuEliteAttacker(nextActor);
    updateWinner(next);
    value += probability * evaluateCpuElitePosition(next, player, profile);
  });
  return value;
}

function evaluateCpuEliteCandidate(base, baseValue, action, player, profile) {
  if (action.type === 'attack') {
    const value = evaluateCpuEliteAttack(base, action, player, profile);
    return value === null ? 0 : value - baseValue;
  }
  if (action.type === 'fire_tomahawk' || action.type === 'fire_torpedo' || action.type === 'fire_special') {
    if (!profile.missiles) return 0;
    const value = evaluateCpuEliteStrike(base, action, player, profile);
    return value === null ? 0 : value - baseValue;
  }
  if (action.type === 'move' || action.type === 'move_convoy') {
    const payload = action.type === 'move'
      ? { unitId: action.unitId, toRow: action.toRow, toCol: action.toCol }
      : { unitIds: action.unitIds, toRow: action.toRow, toCol: action.toCol };
    const next = resolveMoveOnState(base, payload, { showToastOnError: false });
    if (!next) return 0;
    return evaluateCpuElitePosition(next, player, profile) - baseValue;
  }
  return 0; // captures, purchases and special weapons keep the Hard CPU's judgement
}

/* ---------- Choosing ---------- */

function getCpuEliteCandidates(state, player, scored, profile) {
  const picked = new Set();
  scored.slice(0, profile.pool).forEach((entry) => picked.add(entry));
  const perUnit = new Map();
  const context = profile.escapeMoves ? getCpuTacticalContext(state, player) : null;
  const escapes = new Map();
  scored.forEach((entry) => {
    if (!Number.isFinite(entry.score)) return;
    if (entry.action.type === 'attack' || entry.action.type === 'fire_tomahawk' || entry.action.type === 'fire_torpedo' || entry.action.type === 'fire_special') {
      picked.add(entry);
      return;
    }
    if (entry.action.type !== 'move') return;
    const seen = perUnit.get(entry.action.unitId) || 0;
    if (seen < profile.perUnitMoves && entry.score > -60) {
      perUnit.set(entry.action.unitId, seen + 1);
      picked.add(entry);
    }
    // Ways out for a unit standing in the enemy's reach: the best-scored squares nobody can hit.
    if (context) {
      const unit = state.units.find((candidate) => candidate.id === entry.action.unitId);
      if (!unit || unit.dockedOnCarrierId || getCpuThreatAt(context, unit.row, unit.col) <= 0) return;
      if (getCpuThreatAt(context, entry.action.toRow, entry.action.toCol) > 0) return;
      const found = escapes.get(unit.id) || 0;
      if (found < profile.escapeMoves) {
        escapes.set(unit.id, found + 1);
        picked.add(entry);
      }
    }
  });
  return [...picked];
}

function chooseCpuEliteAction(state, level) {
  const player = state.activePlayer;
  const profile = CPU_ELITE_PROFILES[level] || CPU_ELITE_PROFILES[4];
  const terminalAction = state.phase === 'build' ? { type: 'end_turn' } : { type: 'end_phase' };
  const legalActions = getLegalActions(state, player);
  if (legalActions.length === 0) return terminalAction;
  const scored = legalActions.map((action) => {
    try {
      return { action, score: evaluateAction(state, action, 'hard') };
    } catch (error) {
      return { action, score: Number.NEGATIVE_INFINITY };
    }
  }).sort((a, b) => b.score - a.score);

  if (state.phase === 'build') {
    return scored[0].score < -5 ? terminalAction : scored[0].action;
  }

  // Look ahead on a copy without the log (cheaper to clone) and without what this fleet can't see.
  const base = {
    ...state,
    log: [],
    units: state.units.filter((unit) =>
      !(unit.type === 'mine' && isCpuEnemyOwner(state, unit.owner, player) && !isUnitVisibleToOwner(state, player, unit))),
  };
  const baseValue = evaluateCpuElitePosition(base, player, profile);
  let best = null;
  getCpuEliteCandidates(state, player, scored, profile).forEach((entry) => {
    let change = 0;
    try {
      change = evaluateCpuEliteCandidate(base, baseValue, entry.action, player, profile);
    } catch (error) {
      change = 0;
    }
    const total = entry.score + profile.weight * change + Math.random() * profile.noise;
    if (!best || total > best.total) best = { action: entry.action, total };
  });

  if (!best || best.total < -5) return terminalAction;
  return best.action;
}

const chooseCpuActionBeforeElite = chooseCpuAction;
chooseCpuAction = function chooseCpuActionForSeat(state, difficulty = localCpuDifficulty) {
  // Each computer fleet plays at its own level (see getCpuLevelForPlayer).
  const player = state.activePlayer;
  const level = getCpuLevelForPlayer(player, state);
  const seatDifficulty = getCpuDifficultyForLevel(level);
  const previous = localCpuDifficulty;
  localCpuDifficulty = seatDifficulty;
  try {
    if (usesCpuElite(state, player) && !(isGauntletMode(state) && state.gauntletEnemyPlayers?.includes(player) && state.phase === 'build')) {
      try {
        return chooseCpuEliteAction(state, level);
      } catch (error) {
        console.error('CPU look-ahead failed, falling back to the Hard CPU', error);
      }
    }
    return chooseCpuActionBeforeElite(state, seatDifficulty);
  } finally {
    localCpuDifficulty = previous;
  }
};
