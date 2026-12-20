/* ================================================================
 * Battleship fire patterns for the computer (levels 2 to 5).
 *
 * A person's attack card offers a battleship four ways to fire: all its dice
 * at the target, or one die at the target and the other two splashed onto a
 * random enemy above and below it (vertical), left and right (horizontal), or
 * onto the other enemies on the target's square (convoy). Until now the
 * computer always fired the first way. Once a computer level 2 or up has
 * picked a battleship's target, this picks the pattern whose shot is worth
 * most: each die is followed exactly as the engines land it (escort
 * destroyers soak a hit on their fleet's other units first, gunfire at a
 * destroyer is shared round the destroyers there, flares spoil a lethal hit),
 * every outcome of the dice is counted, and units the fleet would lose or
 * damage are valued as the computer values them elsewhere. A pattern is only
 * taken when it is clearly better (an escorted carrier's next-door ship, a
 * finished-off target's neighbours), so the computer's target choice stands.
 *
 * Fair play: in fog or storms only enemies this fleet can see count, as for
 * a person; a hidden ship on a splash square is not planned around.
 * The zombie fleet and the world map keep the plain shot.
 * ================================================================ */
const CPU_PATTERN_MIN_LEVEL = 2;
const CPU_PATTERN_MARGIN = 1.08; // a pattern must beat the plain shot by 8% (plus a little)

function getCpuPatternUnitWorth(state, unit) {
  let worth = getCpuUnitValue(unit);
  if (unit.type === 'carrier') worth += state.objectiveMode === 'carrier_elimination' ? 160 : 90;
  if (unit.carryingFlagOwner) worth += 240;
  return worth;
}

/** Every way the dice can land, with its chance: [{ hp: Map(id -> hp left), p }]. */
function enumerateCpuPatternDice(state, attacker, dice, sharedDestroyerGunfire, visible) {
  const unitsById = new Map(state.units.map((unit) => [unit.id, unit]));
  let outcomes = [{ hp: new Map(), flares: new Set(), p: 1 }];
  const hpOf = (outcome, unit) => (outcome.hp.has(unit.id) ? outcome.hp.get(unit.id) : unit.hp);
  const escortsOf = (outcome, unit, includeTarget) => state.units.filter((candidate) =>
    candidate.type === 'destroyer' &&
    candidate.owner === unit.owner &&
    candidate.row === unit.row &&
    candidate.col === unit.col &&
    !candidate.dockedOnCarrierId &&
    !candidate.transportedByUnitId &&
    (includeTarget || candidate.id !== unit.id) &&
    visible(candidate) &&
    hpOf(outcome, candidate) > 0);
  dice.forEach((die) => {
    const next = [];
    outcomes.forEach((outcome) => {
      // A die picks a random enemy on a splash square: each pick is equally likely.
      const choices = die.choices.filter((unit) => hpOf(outcome, unit) > 0);
      if (!choices.length) {
        next.push(outcome);
        return;
      }
      choices.forEach((recipient) => {
        const pick = outcome.p / choices.length;
        const hitChance = 1 - getAttackHitChance(attacker, recipient);
        next.push({ hp: outcome.hp, flares: outcome.flares, p: pick * (1 - hitChance) });
        const hp = new Map(outcome.hp);
        const flares = new Set(outcome.flares);
        if (die.gunfire && recipient.type === 'destroyer' && sharedDestroyerGunfire) {
          // Plain gunfire at a destroyer: the destroyers there share the hits in turn.
          const shared = escortsOf({ hp }, recipient, true);
          const turn = die.gunfireIndex % Math.max(1, shared.length);
          const struck = shared[turn] || recipient;
          hp.set(struck.id, hpOf({ hp }, struck) - 1);
        } else {
          const escorts = recipient.type === 'destroyer' ? [] : escortsOf({ hp }, recipient, false);
          if (escorts.length) {
            const escort = escorts[0];
            hp.set(escort.id, hpOf({ hp }, escort) - 1);
          } else if (recipient.isAircraft && recipient.flareLoaded && !flares.has(recipient.id) && hpOf({ hp }, recipient) <= 1) {
            flares.add(recipient.id);
          } else {
            hp.set(recipient.id, hpOf({ hp }, recipient) - 1);
          }
        }
        next.push({ hp, flares, p: pick * hitChance });
      });
    });
    outcomes = next;
  });
  return { outcomes, unitsById };
}

function scoreCpuPatternOutcomes(state, enumerated) {
  let score = 0;
  enumerated.outcomes.forEach((outcome) => {
    let value = 0;
    outcome.hp.forEach((hp, id) => {
      const unit = enumerated.unitsById.get(id);
      if (!unit) return;
      const worth = getCpuPatternUnitWorth(state, unit);
      if (hp <= 0) value += worth + 40;
      else value += (unit.hp - hp) * worth / Math.max(1, unit.maxHp || unit.hp) * 0.6;
    });
    score += outcome.p * value;
  });
  return score;
}

function getCpuPatternSplashChoices(state, attacker, row, col, visible) {
  return getEligibleBattleshipSplashTargets(state, attacker, row, col).filter(visible);
}

/** The dice of one way to fire, each with the units it may land on. */
function getCpuPatternDice(state, attacker, target, mode, visible) {
  const totalDice = getUnitAttackDice(attacker, target, state);
  if (mode === BATTLESHIP_ATTACK_MODES.unit) {
    return Array.from({ length: totalDice }, (unused, index) => ({ choices: [target], gunfire: true, gunfireIndex: index }));
  }
  const extra = Math.max(0, totalDice - (currentUnitRules?.battleship?.attackDice || 3));
  const dice = [{ choices: [target] }];
  if (mode === BATTLESHIP_ATTACK_MODES.convoy) {
    // The engines take the first two other enemies on the square, in board order.
    // (Only the ones this fleet can see: a hidden one is not planned around.)
    getEligibleBattleshipSplashTargets(state, attacker, target.row, target.col)
      .filter((candidate) => candidate.id !== target.id && visible(candidate))
      .slice(0, 2)
      .forEach((candidate) => dice.push({ choices: [candidate] }));
  } else {
    const offsets = mode === BATTLESHIP_ATTACK_MODES.vertical ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
    offsets.forEach(([dr, dc]) => {
      dice.push({ choices: getCpuPatternSplashChoices(state, attacker, target.row + dr, target.col + dc, visible) });
    });
  }
  for (let index = 0; index < extra; index += 1) dice.push({ choices: [target] });
  return dice;
}

/** The fire pattern a computer battleship should use on this target (BATTLESHIP_ATTACK_MODES). */
function getCpuBattleshipAttackMode(state, attacker, target) {
  const plain = BATTLESHIP_ATTACK_MODES.unit;
  if (!state || !attacker || !target || attacker.type !== 'battleship') return plain;
  if (getCpuLevelForPlayer(attacker.owner, state) < CPU_PATTERN_MIN_LEVEL) return plain;
  if (isWorldMapState(state) || (isZombieMode(state) && isZombieOwner(state, attacker.owner))) return plain;
  const fog = isFogWeather(state);
  const visible = (unit) => !fog || areOwnersAllied(state, unit.owner, attacker.owner) || isUnitVisibleToOwner(state, attacker.owner, unit);
  const shared = target.type === 'destroyer';
  const plainScore = scoreCpuPatternOutcomes(state,
    enumerateCpuPatternDice(state, attacker, getCpuPatternDice(state, attacker, target, plain, visible), shared, visible));
  let best = plain;
  let bestScore = plainScore * CPU_PATTERN_MARGIN + 2;
  [BATTLESHIP_ATTACK_MODES.vertical, BATTLESHIP_ATTACK_MODES.horizontal, BATTLESHIP_ATTACK_MODES.convoy].forEach((mode) => {
    if (!getBattleshipUnitTargetsForMode(attacker, state, mode).some((candidate) => candidate.id === target.id)) return;
    const dice = getCpuPatternDice(state, attacker, target, mode, visible);
    if (dice.slice(1).every((die) => !die.choices.length || die.choices[0].id === target.id)) return;
    const score = scoreCpuPatternOutcomes(state, enumerateCpuPatternDice(state, attacker, dice, shared, visible));
    if (score > bestScore) {
      best = mode;
      bestScore = score;
    }
  });
  return best;
}

const chooseCpuActionBeforePatterns = chooseCpuAction;
chooseCpuAction = function chooseCpuActionWithPatterns(state, difficulty = localCpuDifficulty) {
  const action = chooseCpuActionBeforePatterns(state, difficulty);
  if (!action || action.type !== 'attack' || action.attackMode) return action;
  const attacker = state?.units?.find((unit) => unit.id === action.attackerId);
  if (!attacker || attacker.type !== 'battleship') return action;
  const target = state.units.find((unit) => unit.id === action.targetId);
  const mode = getCpuBattleshipAttackMode(state, attacker, target);
  return mode === BATTLESHIP_ATTACK_MODES.unit ? action : { ...action, attackMode: mode };
};
