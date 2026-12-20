/* ================================================================
 * Combat preview & volleys.
 *
 * Picking a target lists every one of your units that can hit it. Each unit
 * can be toggled in or out, and the odds update live. Firing resolves the
 * volley as a sequence of ordinary attacks (units on the same tile fire
 * together), ranged units first, and stops as soon as the target goes down
 * so leftover units keep their action.
 * ================================================================ */
let volleyExcludedIds = new Set();
let volleyTargetId = null;
let volleyInFlight = false;
// Weapon picked on the attack card: null = guns (or whatever the selected unit has armed).
let volleyWeaponMode = null;
// Which of your ships does the ramming when the card is in Ram mode.
let ramRammerId = null;

/** Your ships that could ram this target right now. */
function getRammersFor(state, target) {
  if (!state || !target || state.phase !== 'action') return [];
  const isEnemy = (a, b) => !areOwnersAllied(state, a, b);
  return state.units.filter((unit) => unit.owner === state.activePlayer && isOwnUnit(unit) &&
    NavalExtras.getRamTargets(unit, state, isEnemy).some((candidate) => candidate.id === target.id));
}

function syncVolleyTarget(target) {
  if (volleyTargetId !== target.id) {
    volleyTargetId = target.id;
    volleyExcludedIds = new Set();
    volleyWeaponMode = null;
    ramRammerId = null;
  }
}

function binomialDistribution(n, p) {
  const out = [];
  let coefficient = 1;
  for (let k = 0; k <= n; k += 1) {
    if (k > 0) coefficient = (coefficient * (n - k + 1)) / k;
    out.push(coefficient * (p ** k) * ((1 - p) ** (n - k)));
  }
  return out;
}

function isSpecialAttackPendingFor(unit) {
  return Boolean(unit && pendingSpecialWeaponAction?.actorId === unit.id);
}

/**
 * Same eligibility the selection model uses (getAttackableTargets), so airborne
 * aircraft and marines riding on a ship can join in, not just ships. Aircraft
 * landed on a carrier have to launch first.
 */
function canUnitJoinVolley(unit, target, state) {
  return Boolean(unit && target) &&
    // World map troops fight troops in Risk battles, not in gun volleys.
    !WorldMap.isRiskBattle(unit, target, state) &&
    isOwnUnit(unit) &&
    unit.hp > 0 &&
    getAttackableTargets(unit, state).some((candidate) => candidate.id === target.id);
}

/** Every unit of yours that could fire on the target, the one you picked first. */
const SALVO_WEAPONS = new Set(['fire_torpedo', 'fire_tomahawk']);

/*
 * Special weapons (SM-6, Harpoon, JASSM, sensor link) sit on the card beside the
 * torpedo and Tomahawk, as weapon modes named "special:<key>".
 */
const SPECIAL_MODE_PREFIX = 'special:';
function isSpecialMode(mode) {
  return typeof mode === 'string' && mode.startsWith(SPECIAL_MODE_PREFIX);
}
function getSpecialModeWeapon(mode, unit) {
  const weapon = NavalExtras.getSpecialWeapon(unit);
  return weapon && isSpecialMode(mode) && weapon.key === mode.slice(SPECIAL_MODE_PREFIX.length) ? weapon : null;
}

/** Torpedo, Tomahawk or special weapon currently armed on the selected unit, if any. */
function getPendingSalvoWeapon(state) {
  const selectedUnit = getSelectedUnit(state);
  if (!selectedUnit || !isSpecialAttackPendingFor(selectedUnit)) return null;
  if (SALVO_WEAPONS.has(pendingSpecialWeaponAction.type)) return pendingSpecialWeaponAction.type;
  if (pendingSpecialWeaponAction.type === 'fire_special') {
    const weapon = NavalExtras.getSpecialWeapon(selectedUnit);
    return weapon ? `${SPECIAL_MODE_PREFIX}${weapon.key}` : null;
  }
  return null;
}

function canUnitFireSalvoWeapon(unit, target, state, weapon) {
  if (!unit || !target || !isOwnUnit(unit) || unit.dockedOnCarrierId || unit.owner !== state.activePlayer) return false;
  if (isSpecialMode(weapon)) {
    return Boolean(getSpecialModeWeapon(weapon, unit)) &&
      NavalExtras.getSpecialTargets(state, unit, getSpecialWeaponContext(state)).some((candidate) => candidate.id === target.id);
  }
  return weapon === 'fire_torpedo'
    ? canUnitUseTorpedo(unit) && isValidTorpedoTarget(unit, target, state)
    : canUnitUseTomahawk(unit) && isValidTomahawkTarget(unit, target, state);
}

/** Every one-shot weapon your fleet could put on this target now, with how many can fire it. */
function getCardWeaponOptions(state, target) {
  const options = [
    { key: 'fire_torpedo', label: 'Torpedo', range: 2 },
    { key: 'fire_tomahawk', label: 'Tomahawk', range: 5 },
  ];
  const seen = new Set();
  state.units.forEach((unit) => {
    const weapon = NavalExtras.getSpecialWeapon(unit);
    if (!weapon || !isOwnUnit(unit) || seen.has(weapon.key)) return;
    seen.add(weapon.key);
    options.push({ key: `${SPECIAL_MODE_PREFIX}${weapon.key}`, label: weapon.label, range: weapon.range });
  });
  return options
    .map((option) => ({ ...option, count: target ? getSalvoShooters(state, target, option.key).length : 0 }))
    .filter((option) => option.count > 0);
}

/** Short damage note for one shooter on the card. */
function getCardWeaponShort(unit, weapon) {
  const special = getSpecialModeWeapon(weapon, unit);
  if (special?.link) return '+1 die';
  if (special?.autoDamage) return `${special.autoDamage} dmg`;
  if (special) return `${special.dice}d`;
  return '2 dmg';
}

/** Your units that could put a torpedo / Tomahawk on this target right now. */
function getSalvoShooters(state, target, weapon) {
  return state.units.filter((unit) => canUnitFireSalvoWeapon(unit, target, state, weapon));
}

/** Torpedo/Tomahawk this attack will use: picked on the card, or armed on the selected unit. */
function getActiveSalvoWeapon(state, target) {
  if (volleyWeaponMode === 'ram') return null;
  if (volleyWeaponMode && target && getSalvoShooters(state, target, volleyWeaponMode).length > 0) {
    return volleyWeaponMode;
  }
  const pending = getPendingSalvoWeapon(state);
  if (pending) return pending;
  if (!target || state.phase !== 'action') return null;
  // Guns can't reach it: open the card on a weapon that can.
  const selectedUnit = getSelectedUnit(state);
  if (selectedUnit) {
    if (canUnitJoinVolley(selectedUnit, target, state)) return null;
    return getCardWeaponOptions(state, target).find((option) => canUnitFireSalvoWeapon(selectedUnit, target, state, option.key))?.key || null;
  }
  if (getSelectedConvoyUnits(state)) return null;
  if (state.units.some((unit) => canUnitJoinVolley(unit, target, state))) return null;
  return getCardWeaponOptions(state, target)[0]?.key || null;
}

function getVolleyCandidates(state, target) {
  if (volleyWeaponMode === 'ram' && volleyTargetId === target?.id) {
    const rammers = getRammersFor(state, target);
    if (rammers.length) return rammers;
  }
  const riskLead = getRiskCardLead(state, target);
  if (riskLead) return [riskLead];
  const selectedUnit = getSelectedUnit(state);
  const convoy = getSelectedConvoyUnits(state);
  const weapon = getActiveSalvoWeapon(state, target);
  if (weapon) {
    // Only units carrying that weapon (selected one first); everyone else stands down.
    const shooters = getSalvoShooters(state, target, weapon)
      .sort((a, b) => (b.id === selectedUnit?.id) - (a.id === selectedUnit?.id));
    // One sensor link per target is all it takes.
    if (isSpecialMode(weapon) && getSpecialModeWeapon(weapon, shooters[0])?.link) return shooters.slice(0, 1);
    return shooters;
  }
  if (selectedUnit && isSpecialAttackPendingFor(selectedUnit)) {
    return [selectedUnit];
  }
  if (state.phase !== 'action') {
    return selectedUnit ? [selectedUnit] : (convoy ? getConvoyAttackersForTarget(convoy, target, state) : []);
  }
  const lead = selectedUnit ? [selectedUnit] : (convoy ? getConvoyAttackersForTarget(convoy, target, state) : []);
  const leadIds = new Set(lead.map((unit) => unit.id));
  const others = state.units
    .filter((unit) => !leadIds.has(unit.id) && canUnitJoinVolley(unit, target, state))
    .sort((a, b) => getDistance(a.row, a.col, target.row, target.col) - getDistance(b.row, b.col, target.row, target.col));
  return [...lead, ...others];
}

function canGroupDrawReturnFire(group, target, state) {
  const primary = group[0];
  return isInCounterReach(primary, target, state) && canUnitCounterattackAgainst(target, primary, state);
}

/**
 * Splits the chosen attackers into firing groups (one per tile, since only units
 * sharing a tile can roll together) and orders them so units that would draw
 * return fire shoot last.
 */
function buildVolleyGroups(attackers, target, state, weapon = null) {
  if (weapon) {
    return attackers.map((unit) => [unit]);
  }
  // Each unit fires on its own (fireVolley sends them one at a time), and the
  // target fires back after each one, so the forecast models them the same way.
  const groups = attackers.map((unit) => [unit]);
  const leadId = attackers[0]?.id;
  return groups
    .map((group, index) => ({ group, index, tier: getVolleyFiringTier(group[0], target, state), lead: group[0]?.id === leadId }))
    .sort((a, b) => (a.tier - b.tier) || (b.lead - a.lead) || (a.index - b.index))
    .map(({ group }) => group);
}

/**
 * Firing order. Units safe from return fire go first: stealth units (usually
 * closest, so the best odds), then everything else out of reach. Units that
 * would draw return fire go last, cheapest to lose first: aircraft, then
 * infantry, then ships, and stealth units stripped of their stealth at the very end.
 */
function getVolleyFiringTier(unit, target, state) {
  const exposed = canGroupDrawReturnFire([unit], target, state);
  const stealth = Boolean(getUnitRule(unit)?.stealthAdjacentOnly);
  if (!exposed) return stealth ? 0 : 1;
  // Stealth stripped and in reach of return fire: the most valuable to keep, so absolutely last.
  if (stealth) return 5;
  if (unit.isAircraft) return 2;
  if (getUnitRule(unit)?.isTroop || isInfantryAttackType(unit)) return 3;
  return 4;
}

/** "5-inch gun + Sea Sparrow" for a mixed group; repeats collapse to "2× 5-inch gun". */
function getCombinedFireLabel(group, target, state = currentGameState) {
  const counts = new Map();
  group.forEach((unit) => {
    const name = getUnitBasicWeapon(unit, target, state).name;
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  const parts = Array.from(counts, ([name, count]) => (count > 1 ? `${count}× ${name}` : name));
  return parts.length > 2 ? 'Combined fire' : parts.join(' + ');
}

/** Damage model for one firing group: hit distribution plus how the hits land. */
function describeFiringGroup(group, target, state, special) {
  // special: pending weapon for this group (torpedo/Tomahawk/battleship mode) or null.
  const primary = group[0];
  let dice = 0;
  let pHit = 0;
  let fixedDamage = 0;
  let perDie = false;
  let weapon = group.length > 1 ? getCombinedFireLabel(group, target, state) : getUnitBasicWeapon(primary, target, state).name;
  const notes = [];

  let noCounter = false;
  let bypassEscorts = false;
  let distributionOverride = null;
  let stick = null;
  const specialWeapon = getSpecialModeWeapon(special, primary);
  if (specialWeapon) {
    // Stand-off shot: no return fire; escort destroyers still take the hits first.
    weapon = specialWeapon.label;
    noCounter = true;
    if (specialWeapon.link) {
      distributionOverride = [1];
      notes.push('Your other shots at it roll +1 die this turn');
    } else if (specialWeapon.autoDamage) {
      fixedDamage = specialWeapon.autoDamage;
      notes.push(`${specialWeapon.label} always hits`);
    } else {
      dice = specialWeapon.dice;
      pHit = 1 - getAttackHitChance(primary, target);
      const cap = specialWeapon.maxDamage || dice;
      const raw = binomialDistribution(dice, pHit);
      distributionOverride = raw.slice(0, cap + 1);
      distributionOverride[cap] = raw.slice(cap).reduce((sum, value) => sum + value, 0);
      if (specialWeapon.maxDamage) notes.push(`${specialWeapon.label} does at most ${specialWeapon.maxDamage} damage`);
    }
  } else if (special === 'fire_torpedo' || special === 'fire_tomahawk') {
    fixedDamage = 2;
    weapon = special === 'fire_torpedo' ? 'Torpedo' : 'Tomahawk';
  } else if (primary.type === 'battleship' && special && getBattleshipResolvedAttackMode(special) !== BATTLESHIP_ATTACK_MODES.unit) {
    const extra = Math.max(0, getUnitAttackDice(primary, target, state) - (currentUnitRules?.battleship?.attackDice || 0));
    dice = 1 + extra;
    pHit = 1 - getAttackHitChance(primary, target);
    perDie = true;
    weapon = 'Railgun salvo';
    if (getBattleshipResolvedAttackMode(special) === BATTLESHIP_ATTACK_MODES.convoy) {
      // getBattleshipModeTargets: one die on the target, one on each of up to two more units on its
      // square, then the bonus dice on the target. A die on a unit an escort shields still wears it down.
      const others = getEligibleBattleshipSplashTargets(state, primary, target.row, target.col)
        .filter((candidate) => candidate.id !== target.id).slice(0, 2);
      if (others.length) stick = [null, ...others, ...Array(extra).fill(null)];
      notes.push('Splash dice also hit the other units on that square');
    } else {
      notes.push('Splash dice also hit neighbouring units');
    }
  } else if (primary.type === 'stealth_bomber' && group.length === 1) {
    const others = getTileUnits(state, target.row, target.col).filter((candidate) =>
      candidate.id !== target.id && !candidate.isAircraft && !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId && canAttackTarget(primary, candidate, state));
    dice = others.length === 0 ? 3 : others.length === 1 ? 2 : 1;
    pHit = 1 - getAttackHitChance(primary, target);
    perDie = true;
    // The stick's other bombs land on the rest of the convoy: a hit there still wears down the escorts.
    if (others.length) stick = others.length === 1 ? [null, null, others[0]] : [null, others[0], others[1]];
    weapon = 'JDAM bombs';
    if (others.length) notes.push('The bomb stick spreads across the convoy');
  } else {
    dice = group.reduce((sum, unit) => sum + getUnitAttackDice(unit, target, state), 0);
    pHit = 1 - getAttackHitChance(primary, target);
  }
  const counterHit = !fixedDamage && !noCounter && canGroupDrawReturnFire(group, target, state)
    ? 1 - getCounterattackHitChance(target, state)
    : 0;
  const fixedDistribution = fixedDamage ? Array.from({ length: fixedDamage + 1 }, (_, hits) => (hits === fixedDamage ? 1 : 0)) : null;
  return {
    group,
    dice,
    pHit,
    fixedDamage,
    perDie,
    weapon,
    notes,
    counterHit,
    bypassEscorts,
    linkOnly: Boolean(specialWeapon?.link),
    // Special weapons (fireSpecial) don't share a destroyer target's hits with the destroyers beside it.
    standOff: Boolean(specialWeapon),
    stick,
    distribution: distributionOverride || fixedDistribution || binomialDistribution(dice, pHit),
  };
}

/**
 * Walks the volley group by group over the target's possible states (each escort destroyer's
 * hit points, the target's, flares loaded), following the engines' escort rules
 * (NavalExtras.soakHitsWithEscorts): escorts take the hits on a non-destroyer first, one at a time
 * while afloat; gunfire at a destroyer goes round the destroyers on its tile, target included;
 * torpedoes, Tomahawks, special weapons and single-die rolls hit a destroyer target alone.
 */
function estimateVolleyOutcome(groups, target, state, weapon = null) {
  const primary = groups[0]?.[0];
  const special = weapon || (isSpecialAttackPendingFor(primary) ? pendingSpecialWeaponAction.type : null);
  const tileDestroyers = getTileUnits(state, target.row, target.col)
    .filter((unit) => unit.owner === target.owner && unit.type === 'destroyer');
  const escorts = tileDestroyers.filter((unit) => unit.id !== target.id);
  const escortSoaks = escorts.length > 0 && target.type !== 'destroyer';
  const hasFlares = Boolean(target.isAircraft && target.flareLoaded);
  const notes = [];
  if (escortSoaks) notes.push(`Escort destroyer${escorts.length > 1 ? 's' : ''} soak hits until sunk (${escorts.reduce((sum, unit) => sum + unit.hp, 0)} HP)`);
  if (hasFlares) notes.push('Flares will spoil one lethal hit');

  const described = groups.map((group, index) => describeFiringGroup(group, target, state, weapon || index === 0 ? special : null));
  if (!weapon && target.type === 'destroyer' && tileDestroyers.length > 1 && described.some((entry) => !entry.fixedDamage && !entry.perDie)) {
    notes.push(`Gunfire is shared by the ${tileDestroyers.length} destroyers on that tile`);
  }
  described.forEach((entry) => entry.notes.forEach((note) => { if (!notes.includes(note)) notes.push(note); }));

  // The state walked through the volley: each escort destroyer's HP (tile order), the target's HP, flares.
  const escortIds = escorts.filter((unit) => unit.hp > 0).map((unit) => unit.id);
  const roundRobin = tileDestroyers.filter((unit) => unit.hp > 0 || unit.id === target.id).map((unit) => unit.id);
  const landHits = (escHps, hp, flare, hits, { includeTarget = false, perDie = false } = {}) => {
    // NavalExtras.soakHitsWithEscorts, then flares (consumeAircraftFlareIfNeeded).
    const esc = escHps.slice();
    let left = hp;
    let flareLeft = flare;
    if (target.type === 'destroyer') {
      if (!includeTarget) return [esc, left - hits, flareLeft];
      // Gunfire at a destroyer is dealt one hit at a time round the destroyers still afloat, target included.
      let turn = 0;
      for (let hit = 0; hit < hits; hit += 1) {
        const afloat = roundRobin.filter((id) => (id === target.id ? left : esc[escortIds.indexOf(id)]) > 0);
        if (!afloat.length) break;
        const id = afloat[turn % afloat.length];
        if (id === target.id) left -= 1; else esc[escortIds.indexOf(id)] -= 1;
        turn += 1;
      }
      return [esc, left, flareLeft];
    }
    let remaining = hits;
    let turn = 0;
    while (remaining > 0) {
      const afloat = esc.map((value, index) => index).filter((index) => esc[index] > 0);
      if (!afloat.length) break;
      esc[afloat[turn % afloat.length]] -= 1;
      remaining -= 1;
      turn += 1;
    }
    if (remaining > 0) {
      if (perDie) {
        for (let hit = 0; hit < remaining; hit += 1) {
          if (flareLeft && left <= 1) flareLeft = 0; else left -= 1;
        }
      } else if (flareLeft && remaining >= left) {
        flareLeft = 0; // A full attack is spoiled outright.
      } else {
        left -= remaining;
      }
    }
    return [esc, left, flareLeft];
  };
  const stateKey = (esc, hp, flare) => `${esc.join(',')}|${Math.max(0, hp)}|${flare}`;
  let states = new Map([[stateKey(escorts.filter((unit) => unit.hp > 0).map((unit) => unit.hp), target.hp, hasFlares ? 1 : 0), 1]]);
  const perGroup = [];
  described.forEach((entry) => {
    const next = new Map();
    let firesChance = 0;
    let aliveAfter = 0;
    // Enemy air defence fires on an attacking aircraft before its strike lands; one shot down never fires.
    const intercepts = getInterceptOutcomes(entry.group[0], state, target, !weapon);
    const downedChance = intercepts.reduce((sum, outcome) => sum + (outcome.downed ? outcome.p : 0), 0);
    const includeTarget = !entry.perDie && !entry.fixedDamage && !entry.standOff;
    states.forEach((probability, key) => {
      const [escText, hpText, flareText] = key.split('|');
      const escHps = escText ? escText.split(',').map(Number) : [];
      const hp = Number(hpText);
      const flare = Number(flareText);
      if (hp <= 0) {
        next.set(key, (next.get(key) || 0) + probability);
        return;
      }
      firesChance += probability;
      if (downedChance > 0) next.set(key, (next.get(key) || 0) + probability * downedChance);
      const add = (esc, nextHp, nextFlare, chance) => {
        const weight = probability * chance;
        const nextKey = stateKey(esc, nextHp, nextFlare);
        next.set(nextKey, (next.get(nextKey) || 0) + weight * (1 - downedChance));
        if (nextHp > 0) aliveAfter += weight;
      };
      if (entry.stick) {
        // Bomb by bomb (getStealthBomberModeTargets order): the target's own, then one on each convoy unit.
        for (let mask = 0; mask < (1 << entry.stick.length); mask += 1) {
          let chance = 1;
          let esc = escHps;
          let nextHp = hp;
          let nextFlare = flare;
          entry.stick.forEach((aim, index) => {
            const hit = Boolean(mask & (1 << index));
            const aimHit = aim === null ? entry.pHit : 1 - getAttackHitChance(entry.group[0], aim);
            chance *= hit ? aimHit : 1 - aimHit;
            if (!hit) return;
            if (aim === null) {
              if (nextHp > 0) [esc, nextHp, nextFlare] = landHits(esc, nextHp, nextFlare, 1, { perDie: true });
              return;
            }
            // applySingleDieAttackToTarget on that unit: a destroyer takes it itself; anything else is
            // shielded by the first destroyer of its own fleet still afloat on the square (the target too).
            if (aim.owner !== target.owner) return;
            const slot = escortIds.indexOf(aim.id);
            esc = esc.slice();
            if (aim.type === 'destroyer') { if (slot >= 0 && esc[slot] > 0) esc[slot] -= 1; return; }
            const shield = roundRobin.find((id) => (id === target.id ? nextHp : esc[escortIds.indexOf(id)]) > 0);
            if (shield === target.id) nextHp -= 1;
            else if (shield) esc[escortIds.indexOf(shield)] -= 1;
          });
          add(esc, nextHp, nextFlare, chance);
        }
        return;
      }
      entry.distribution.forEach((hitChance, hits) => {
        if (hitChance <= 0) return;
        const [esc, nextHp, nextFlare] = entry.bypassEscorts
          ? [escHps, hp - hits, flare]
          : landHits(escHps, hp, flare, hits, { includeTarget, perDie: entry.perDie });
        add(esc, nextHp, nextFlare, hitChance);
      });
    });
    // Return fire is one shot for 1 damage at this unit, only if it got its shot off and the target is still afloat.
    const startHp = entry.group[0]?.hp ?? 1;
    let counterChance = 0;
    let counterDamage = 0;
    let lossChance = 0;
    intercepts.forEach((outcome) => {
      const fired = firesChance * outcome.p;
      if (outcome.downed) {
        counterChance += fired;
        counterDamage += fired * startHp;
        lossChance += fired;
        return;
      }
      if (outcome.hp < startHp) counterChance += fired;
      counterDamage += fired * (startHp - outcome.hp);
      const returned = aliveAfter * outcome.p * entry.counterHit;
      const lethal = outcome.hp <= 1;
      const flareSaves = lethal && outcome.flare;
      counterChance += outcome.hp < startHp ? 0 : returned;
      if (!flareSaves) counterDamage += returned;
      if (lethal && !flareSaves) lossChance += returned;
    });
    perGroup.push({
      ...entry,
      firesChance,
      counterChance: Math.min(1, counterChance),
      counterDamage,
      lossChance: Math.min(1, lossChance),
    });
    states = next;
  });

  let killChance = 0;
  let expectedHp = 0;
  const hpDistribution = new Array(target.hp + 1).fill(0);
  states.forEach((probability, key) => {
    const hp = Math.max(0, Number(key.split('|')[1]));
    if (hp <= 0) killChance += probability;
    expectedHp += probability * hp;
    hpDistribution[hp] += probability;
  });
  return {
    perGroup,
    killChance,
    expected: target.hp - expectedHp,
    hpDistribution,
    counterChance: 1 - perGroup.reduce((stay, entry) => stay * (1 - entry.counterChance), 1),
    // What the return fire costs you: HP you expect to lose, and the chance it sinks one of yours.
    counterDamage: perGroup.reduce((sum, entry) => sum + entry.counterDamage, 0),
    lossChance: 1 - perGroup.reduce((stay, entry) => stay * (1 - entry.lossChance), 1),
    atRisk: perGroup.filter((entry) => entry.lossChance > 0).map((entry) => entry.group[0]),
    notes,
    special,
  };
}

/**
 * What enemy air defence (NavalExtras.interceptAircraft: active cruisers within radar, F-22s patrolling
 * the target) does to an attacking aircraft before it fires: each shot hits half the time, flares spoil
 * a lethal hit. A list of { p, downed, hp, flare }; one entry with p 1 for anything not intercepted.
 */
function getInterceptOutcomes(unit, state, target, guns = true) {
  const flare = Boolean(unit?.isAircraft && unit?.flareLoaded);
  const hp = unit?.hp ?? 1;
  // Only gun strikes are intercepted (stand-off weapons fire from outside the defences).
  if (!unit?.isAircraft || !guns) return [{ p: 1, downed: false, hp, flare }];
  const shots = NavalExtras.getInterceptingCruisers(state, unit, (a, b) => !areOwnersAllied(state, a, b), target).length;
  if (!shots) return [{ p: 1, downed: false, hp, flare }];
  return binomialDistribution(shots, 0.5).map((p, hits) => {
    let left = hp;
    let flares = flare;
    for (let hit = 0; hit < hits && left > 0; hit += 1) {
      if (flares && left <= 1) flares = false;
      else left -= 1;
    }
    return { p, downed: left <= 0, hp: left, flare: flares };
  });
}

function getVolleyPlan(state, target) {
  syncVolleyTarget(target);
  const candidates = getVolleyCandidates(state, target);
  let included = candidates.filter((unit) => !volleyExcludedIds.has(unit.id));
  if (included.length === 0 && candidates.length > 0) {
    volleyExcludedIds.delete(candidates[0].id);
    included = [candidates[0]];
  }
  const weapon = getActiveSalvoWeapon(state, target);
  const groups = buildVolleyGroups(included, target, state, weapon);
  const outcome = groups.length ? estimateVolleyOutcome(groups, target, state, weapon) : null;
  return { candidates, included, groups, outcome, weapon };
}

const combatPreviewCard = document.createElement('div');
combatPreviewCard.className = 'combat-preview hidden';
combatPreviewCard.setAttribute('role', 'dialog');
combatPreviewCard.setAttribute('aria-label', 'Attack preview');
document.body.append(combatPreviewCard);

/** "Saturation strike" key: shown when the tile holds more than one unit you can hit. */
function renderSaturationButton(plan, target, state) {
  if (plan.weapon || volleyWeaponMode === 'ram' || state.phase !== 'action') return '';
  const targets = getSaturationTargets(state, target.row, target.col);
  if (targets.length < 2) return '';
  const shooters = state.units.filter((unit) => isOwnUnit(unit) && unit.hp > 0 &&
    targets.some((candidate) => canUnitJoinVolley(unit, candidate, state))).length;
  return `<button type="button" class="cp-saturate" title="Every unit in range fires on every unit on this tile, stealth and ships first">
    <b>Saturation strike</b><small>${targets.length} targets · ${shooters} shooter${shooters === 1 ? '' : 's'}</small></button>`;
}

/** Return fire box: HP you expect to lose, and underneath, the chance of losing a unit. */
function renderReturnFireStat(outcome) {
  if (!(outcome.counterChance > 0)) {
    return '<div class="muted"><span>Return fire</span><b>—</b></div>';
  }
  const hp = outcome.counterDamage;
  const main = hp > 0 && hp < 0.05 ? '<0.1 HP' : `−${hp.toFixed(1)} HP`;
  let sub = 'no losses';
  if (outcome.lossChance > 0) {
    const who = outcome.atRisk.length === 1 ? (UNIT_LABELS[outcome.atRisk[0].type] || outcome.atRisk[0].type) : 'a unit';
    sub = `${formatPercent(outcome.lossChance)} lose ${who}`;
  }
  const level = outcome.lossChance >= 0.25 ? 'bad' : outcome.lossChance > 0 ? 'warn' : '';
  return `<div class="cp-return ${level}"><span>Return fire</span><b>${main}</b><small>${sub}</small></div>`;
}

function formatPercent(value) {
  if (value > 0 && value < 0.01) return '<1%';
  if (value < 1 && value > 0.99) return '>99%';
  return `${Math.round(value * 100)}%`;
}

function getKillWord(target) {
  if (target.isAircraft) return 'Shoot down';
  if (['dock', 'tower'].includes(target.type)) return 'Destroy';
  if (['marine', 'marine_raider', 'seal'].includes(target.type)) return 'Eliminate';
  return 'Sink';
}

/**
 * Enemy cruisers with their air-search radar on fire at aircraft that strike from
 * within their radar, before the strike lands (NavalExtras.interceptAircraft). One
 * line per exposed aircraft: who fires and the chance it is shot down first.
 */
function getAirDefenseWarnings(attackers, state, target = null) {
  const lines = [];
  lines.lossChance = 0;
  (attackers || []).filter((unit) => unit?.isAircraft).forEach((aircraft) => {
    const cruisers = NavalExtras.getInterceptingCruisers(state, aircraft, (a, b) => !areOwnersAllied(state, a, b), target);
    if (!cruisers.length) return;
    const shots = cruisers.length;
    const flares = aircraft.flareLoaded ? 1 : 0;
    // Each shot hits half the time; flares soak the first hit; a 1-HP plane is lost to one hit.
    const needed = Math.max(1, aircraft.hp || 1) + flares;
    let lost = 0;
    for (let hits = needed; hits <= shots; hits += 1) {
      lost += binomialChoose(shots, hits) * 0.5 ** shots;
    }
    lines.lossChance = Math.max(lines.lossChance, lost);
    const raptors = cruisers.filter((unit) => unit.type === 'f22').length;
    const ships = shots - raptors;
    const parts = [ships ? `${ships} cruiser${ships === 1 ? '' : 's'}` : '', raptors ? `${raptors} F-22${raptors === 1 ? '' : 's'}` : ''].filter(Boolean);
    const who = shots === 1 ? (raptors ? 'An enemy F-22' : 'Enemy cruiser') : `Enemy ${parts.join(' and ')}`;
    const name = UNIT_LABELS[aircraft.type] || aircraft.type;
    lines.push(lost > 0
      ? `${who} will fire on your ${name} before it strikes: ${formatPercent(lost)} it is shot down${flares ? ' (flares help)' : ''}`
      : `${who} will fire on your ${name} before it strikes; its flares should save it`);
  });
  return lines;
}

function binomialChoose(n, k) {
  let result = 1;
  for (let index = 1; index <= k; index += 1) result = (result * (n - k + index)) / index;
  return result;
}

function isTargetMarked(target) {
  return Boolean(target && currentGameState && pruneAutoAttackTargets(currentGameState, localPlayerNumber).has(target.id));
}

function hideCombatPreview() {
  combatPreviewTargetId = null;
  if (typeof syncDeselectButton === 'function') syncDeselectButton();
  combatPreviewCard.classList.add('hidden');
  if (typeof syncBattleDock === 'function') syncBattleDock();
}

function renderVolleyRows(plan, target, state, interactive) {
  if (plan.candidates.length <= 1) return '';
  const groupIndexById = new Map();
  plan.groups.forEach((group, index) => group.forEach((unit) => groupIndexById.set(unit.id, index)));
  const rows = plan.candidates.map((unit) => {
    const included = !volleyExcludedIds.has(unit.id);
    const groupIndex = groupIndexById.get(unit.id);
    const entry = groupIndex !== undefined ? plan.outcome?.perGroup[groupIndex] : null;
    const dice = getUnitAttackDice(unit, target, state);
    const exposed = !plan.weapon && canGroupDrawReturnFire([unit], target, state);
    const weaponName = plan.weapon ? '' : `${getUnitBasicWeapon(unit, target, state).name} · `;
    let meta = `${weaponName}Held back`;
    if (included && entry) {
      const order = `${groupIndex + 1}${['st', 'nd', 'rd'][groupIndex] || 'th'}`;
      const fires = entry.firesChance > 0.995 ? 'fires' : `fires ${formatPercent(entry.firesChance)}`;
      const counterText = (!exposed && !(entry.lossChance > 0)) || entry.counterChance <= 0
        ? ''
        : entry.lossChance > 0
          ? ` · <b class="cp-risk-sunk">sunk ${formatPercent(entry.lossChance)}</b>`
          : ` · hit ${formatPercent(entry.counterChance)}`;
      meta = `${weaponName}${order} · ${fires}${counterText}`;
    }
    const icon = getUnitIconPath(unit.type, unit.owner);
    return `<button type="button" class="cp-att${included ? ' on' : ''}" data-volley-unit="${unit.id}" ${interactive ? '' : 'tabindex="-1"'} aria-pressed="${included}">
      <span class="cp-check" aria-hidden="true"></span>
      ${icon ? `<img class="${getVeteranIconClass(unit).trim()}" src="${icon}" alt="" />` : ''}
      <span class="cp-att-name">${UNIT_LABELS[unit.type] || unit.type}<small>${meta}</small></span>
      <span class="cp-att-dice">${plan.weapon ? getCardWeaponShort(unit, plan.weapon) : `${dice}d`}${exposed ? '<em title="Adjacent: draws return fire">⚠</em>' : ''}</span>
    </button>`;
  }).join('');
  return `<div class="cp-volley">
    <div class="cp-volley-head"><span>In range (${plan.included.length}/${plan.candidates.length})</span>${interactive ? '<span>tap to toggle</span>' : '<span>click target to plan</span>'}</div>
    <div class="cp-volley-list">${rows}</div>
  </div>`;
}

/** Guns / Torpedo / Tomahawk switch, shown when a special weapon can reach the target. */
/** Battleship fire patterns that can be aimed at this target, as a switch on the card. */
/**
 * The battleship whose fire patterns the card offers: the selected one, or (when you
 * tapped the enemy directly) the first of your battleships that can pattern it.
 */
function getPatternBattleship(target, state) {
  const selectedUnit = getSelectedUnit(state);
  const canPattern = (unit) => unit && unit.type === 'battleship' &&
    BATTLESHIP_PATTERNS.some((pattern) => pattern.mode !== BATTLESHIP_ATTACK_MODES.unit &&
      getBattleshipUnitTargetsForMode(unit, state, pattern.mode).some((candidate) => candidate.id === target.id));
  if (selectedUnit) return canPattern(selectedUnit) ? selectedUnit : null;
  if (getSelectedConvoyUnits(state)) return null;
  return state.units.find((unit) => isOwnUnit(unit) && canPattern(unit)) || null;
}

function renderBattleshipPatternToggle(target, state) {
  if (volleyWeaponMode === 'ram' || getPendingSalvoWeapon(state)) return '';
  const battleship = getPatternBattleship(target, state);
  if (!battleship) return '';
  const pending = isSpecialAttackPendingFor(battleship) ? pendingSpecialWeaponAction.type : BATTLESHIP_ATTACK_MODES.unit;
  const buttons = BATTLESHIP_PATTERNS.map((pattern) => {
    const valid = getBattleshipUnitTargetsForMode(battleship, state, pattern.mode).some((candidate) => candidate.id === target.id);
    if (!valid) return '';
    const on = pending === pattern.mode;
    return `<button type="button" class="cp-pattern-opt${on ? ' on' : ''}" data-bb-pattern="${pattern.mode}" data-bb-actor="${battleship.id}" aria-pressed="${on}">${patternDiagram(pattern)}<span>${pattern.label}</span></button>`;
  }).filter(Boolean);
  if (buttons.length < 2) return '';
  const who = battleship.name ? NavalExtras.formatShipName(battleship) : 'Battleship';
  return `<div class="cp-pattern-toggle" role="group" aria-label="Battleship fire pattern"><small>${who} · fire pattern · Rng ${getUnitAttackRange(battleship, target, state)}</small>${buttons.join('')}</div>`;
}

/** Boarding and SEAL raids your units can make on this target, offered on the card too. */
let cardOps = [];
function renderCardOps(target, state) {
  cardOps = [];
  if (!target || isOwnUnit(target) || state.phase !== 'action') return '';
  const isEnemy = (a, b) => !areOwnersAllied(state, a, b);
  state.units.forEach((unit) => {
    if (!isOwnUnit(unit) || unit.owner !== state.activePlayer) return;
    if (['marine', 'marine_raider'].includes(unit.type) &&
      NavalExtras.getBoardTargets(unit, state, isEnemy).some((candidate) => candidate.id === target.id)) {
      cardOps.push({ label: 'Board & capture', range: 1, action: { type: 'board_ship', actorId: unit.id, targetId: target.id } });
    }
    if (getSealDeploymentTargetsForUnit(unit, state).some((cell) => cell.row === target.row && cell.col === target.col)) {
      cardOps.push({ label: 'SEAL raid', range: 1, action: { type: 'deploy_seal', actorId: unit.id, row: target.row, col: target.col } });
    }
  });
  // One button per kind of op.
  const seen = new Set();
  cardOps = cardOps.filter((op) => !seen.has(op.action.type) && seen.add(op.action.type));
  if (!cardOps.length) return '';
  const buttons = cardOps.map((op, index) =>
    `<button type="button" class="cp-weapon-opt cp-op-opt" data-card-op="${index}">${op.label}<span class="cp-weapon-range">Rng ${op.range}</span></button>`).join('');
  return `<div class="cp-weapon-toggle cp-ops" role="group" aria-label="Special ops"><span class="cp-target-distance">Special ops</span>${buttons}</div>`;
}

function renderWeaponToggle(plan, target, state) {
  const selectedUnit = getSelectedUnit(state);
  // A battleship firing mode is its own thing; the pattern switch covers it.
  if (selectedUnit && isSpecialAttackPendingFor(selectedUnit) && !SALVO_WEAPONS.has(pendingSpecialWeaponAction.type) &&
    pendingSpecialWeaponAction.type !== 'fire_special') {
    return renderBattleshipPatternToggle(target, state) + renderCardOps(target, state);
  }
  const options = getCardWeaponOptions(state, target);
  const rammerCount = getRammersFor(state, target).length;
  if (rammerCount > 0) options.push({ key: 'ram', label: 'Ram', count: rammerCount, range: 1 });
  if (!options.length) return renderBattleshipPatternToggle(target, state) + renderCardOps(target, state);
  const gunCount = state.units.filter((unit) => canUnitJoinVolley(unit, target, state)).length;
  // Gun reach of the selected ship against this target (radar included).
  const gunner = selectedUnit && !selectedUnit.isAircraft && canUnitJoinVolley(selectedUnit, target, state) ? selectedUnit : null;
  const buttons = [
    gunCount > 0 ? { key: 'guns', label: 'Guns', count: gunCount, range: gunner ? getUnitAttackRange(gunner, target, state) : null } : null,
    ...options,
  ].filter(Boolean).map((option) => {
    const active = volleyWeaponMode === 'ram'
      ? option.key === 'ram'
      : option.key === 'guns' ? !plan.weapon : plan.weapon === option.key;
    const range = option.range ? `<span class="cp-weapon-range">Rng ${option.range}</span>` : '';
    return `<button type="button" class="cp-weapon-opt${active ? ' on' : ''}" data-weapon-mode="${option.key}" aria-pressed="${active}">${option.label}<small>${option.count}</small>${range}</button>`;
  }).join('');
  const distance = selectedUnit ? Math.abs(selectedUnit.row - target.row) + Math.abs(selectedUnit.col - target.col) : null;
  const distanceNote = distance ? `<span class="cp-target-distance">Target ${distance} sq · ${distance * NM_PER_SQUARE} NM</span>` : '';
  return `<div class="cp-weapon-toggle" role="group" aria-label="Weapon">${distanceNote}${buttons}</div>${renderBattleshipPatternToggle(target, state)}${renderCardOps(target, state)}`;
}

function showCombatPreview(target, options = {}) {
  const state = currentGameState;
  if (!state || !target) return hideCombatPreview();
  syncVolleyTarget(target);
  if (options.confirm) {
    const rammers = getRammersFor(state, target);
    if (volleyWeaponMode === 'ram' && rammers.length) return showRamPreview(target, rammers, state);
    if (volleyWeaponMode === 'ram') volleyWeaponMode = null;
  }
  const riskLead = getRiskCardLead(state, target);
  if (riskLead) return showRiskPreview(target, riskLead, options);
  const plan = getVolleyPlan(state, target);
  if (!plan.outcome && options.confirm && getRammersFor(state, target).length) {
    // Nothing can shoot it, but something can ram it.
    volleyWeaponMode = 'ram';
    return showRamPreview(target, getRammersFor(state, target), state);
  }
  if (!plan.outcome) return hideCombatPreview();
  const { outcome } = plan;
  const label = (unit) => UNIT_LABELS[unit.type] || unit.type;
  const maxHp = target.maxHp || target.hp;
  const lead = plan.included[0];
  const single = outcome.perGroup.length === 1 ? outcome.perGroup[0] : null;

  const pips = [];
  const expectedLoss = Math.round(outcome.expected);
  for (let index = 0; index < maxHp; index += 1) {
    const alive = index < target.hp;
    const lost = alive && index >= target.hp - expectedLoss;
    pips.push(`<i class="${alive ? (lost ? 'pip-lost' : 'pip-hp') : 'pip-empty'}"></i>`);
  }
  // Chart: chance of each remaining-HP outcome, sunk first.
  const maxBar = Math.max(...outcome.hpDistribution, 0.0001);
  const bars = `<div class="cp-dist" aria-hidden="true">${outcome.hpDistribution.map((probability, hp) => (
    `<span class="${hp === 0 ? 'lethal' : ''}" title="${hp === 0 ? getKillWord(target) : `${hp} HP left`}: ${formatPercent(probability)}"><b style="height:${Math.max(4, (probability / maxBar) * 100)}%"></b><em>${hp === 0 ? '✕' : hp}</em></span>`
  )).join('')}</div><div class="cp-dist-caption">HP left after the attack</div>`;
  const totalDice = outcome.perGroup.reduce((sum, entry) => sum + entry.dice, 0);
  const firstSpecial = plan.weapon ? getSpecialModeWeapon(plan.weapon, lead) : null;
  const diceText = firstSpecial?.link
    ? '+1 die'
    : firstSpecial
      ? `${plan.included.length > 1 ? `${plan.included.length} × ` : ''}${firstSpecial.autoDamage ? `${firstSpecial.autoDamage} dmg` : `${firstSpecial.dice} × ${formatPercent(outcome.perGroup[0].pHit)}`}`
    : plan.weapon
    ? `${plan.included.length} × 2 dmg`
    : single?.fixedDamage
      ? `${single.fixedDamage} dmg`
      : `${totalDice} × ${formatPercent(outcome.perGroup[0].pHit)}`;
  const counterNote = outcome.perGroup.some((entry) => entry.counterHit > 0)
    ? 'If it survives, it fires back once after each adjacent unit (1 damage)'
    : 'No return fire';
  const airDefense = getAirDefenseWarnings(plan.weapon ? [] : plan.included, state, target);
  // The odds already count aircraft shot down before they strike (getInterceptOutcomes).
  const shownKill = outcome.killChance;
  const shownExpected = outcome.expected;
  const interactive = Boolean(options.confirm);
  const title = plan.included.length > 1 ? `${plan.included.length} units` : label(lead);
  const weapon = plan.weapon
    ? `${outcome.perGroup[0].weapon}${plan.included.length > 1 ? ' salvo' : ''}`
    : plan.included.length > 1 ? 'Volley' : outcome.perGroup[0].weapon;

  combatPreviewCard.innerHTML = `
    <div class="cp-head">
      <span class="cp-weapon">${weapon}</span>
      <strong>${title} <span class="cp-arrow">→</span> ${label(target)}</strong>
      ${lead ? `<span class="cp-track">TRK ${getTrackNumber(target)} · ${formatBearingRange(lead, target)}</span>` : ''}
    </div>
    <div class="cp-hp"><span>HP ${target.hp}/${maxHp}</span><div class="cp-pips">${pips.join('')}</div></div>
    <div class="cp-stats">
      <div><span>Dice</span><b>${diceText}</b></div>
      <div><span>Avg dmg</span><b>${shownExpected.toFixed(1)}</b></div>
      <div class="${shownKill >= 0.5 ? 'good' : ''}"><span>${getKillWord(target)}</span><b>${formatPercent(shownKill)}</b></div>
      ${renderReturnFireStat(outcome)}
    </div>
    ${interactive ? renderWeaponToggle(plan, target, state) : ''}
    ${renderVolleyRows(plan, target, state, interactive)}
    ${airDefense.length ? `<div class="cp-airdef">${airDefense.map((line) => `<span>⚠ ${line}</span>`).join('')}</div>` : ''}
    ${bars}
    <div class="cp-notes">${[counterNote, ...outcome.notes].map((note) => `<span>${note}</span>`).join('')}</div>
    ${interactive ? `<div class="cp-actions">
      ${renderSaturationButton(plan, target, state)}
      <button type="button" class="cp-cancel" aria-label="Cancel attack">Cancel</button>
      <button type="button" class="cp-fire">${firstSpecial?.link ? 'Link' : 'Fire'}${plan.included.length > 1 ? ` (${plan.included.length})` : ''}</button>
    </div>

    <div class="cp-hint">or ${isTouchInteraction() ? 'tap' : 'click'} the target again</div>` : ''}
  `;
  combatPreviewCard.classList.toggle('cp-armed', interactive);
  combatPreviewCard.classList.toggle('cp-has-volley', plan.candidates.length > 1);
  combatPreviewCard.classList.remove('hidden');
  combatPreviewTargetId = target.id;
  syncDeselectButton();
  positionCombatPreview(target);
}

function describeCardShip(unit) {
  const label = UNIT_LABELS[unit.type] || unit.type;
  return unit.name ? `${NavalExtras.formatShipName(unit)} <small>${label}</small>` : label;
}

/** The attack card in Ram mode: pick the rammer, see what the hit does. */
function showRamPreview(target, rammers, state) {
  const selectedUnit = getSelectedUnit(state);
  const rammer = rammers.find((unit) => unit.id === ramRammerId) ||
    rammers.find((unit) => unit.id === selectedUnit?.id) || rammers[0];
  ramRammerId = rammer.id;
  const preview = NavalExtras.previewRam(rammer, target, state);
  const maxHp = target.maxHp || target.hp;
  const lost = preview.escort ? 0 : Math.min(target.hp, preview.damage);
  const pips = [];
  for (let index = 0; index < maxHp; index += 1) {
    const alive = index < target.hp;
    pips.push(`<i class="${alive ? (index >= target.hp - lost ? 'pip-lost' : 'pip-hp') : 'pip-empty'}"></i>`);
  }
  const rows = rammers.length > 1 ? `<div class="cp-volley">
    <div class="cp-volley-head"><span>Can ram (${rammers.length})</span><span>pick one</span></div>
    <div class="cp-volley-list">${rammers.map((unit) => {
      const on = unit.id === rammer.id;
      const icon = getUnitIconPath(unit.type, unit.owner);
      return `<button type="button" class="cp-att cp-ram-pick${on ? ' on' : ''}" data-ram-unit="${unit.id}" aria-pressed="${on}">
        <span class="cp-check" aria-hidden="true"></span>
        ${icon ? `<img class="${getVeteranIconClass(unit).trim()}" src="${icon}" alt="" />` : ''}
        <span class="cp-att-name">${describeCardShip(unit)}<small>${unit.hp}/${unit.maxHp} HP left</small></span>
        <span class="cp-att-dice">${unit.hp} dmg</span>
      </button>`;
    }).join('')}</div>
  </div>` : '';
  const outcome = preview.escort ? 'Escort sinks' : preview.sinksTarget ? getKillWord(target) : `${target.hp - preview.damage} HP left`;
  combatPreviewCard.innerHTML = `
    <div class="cp-head">
      <span class="cp-weapon cp-weapon-ram">Ram</span>
      <strong>${describeCardShip(rammer)} <span class="cp-arrow">→</span> ${describeCardShip(target)}</strong>
    </div>
    <div class="cp-hp"><span>HP ${target.hp}/${maxHp}</span><div class="cp-pips">${pips.join('')}</div></div>
    <div class="cp-stats">
      <div><span>Damage</span><b>${preview.escort ? '—' : preview.damage}</b></div>
      <div class="${preview.sinksTarget || preview.escort ? 'good' : ''}"><span>Result</span><b>${outcome}</b></div>
      <div class="bad"><span>Your ship</span><b>Sinks</b></div>
      <div class="muted"><span>Odds</span><b>Certain</b></div>
    </div>
    ${renderWeaponToggle({ weapon: null }, target, state)}
    ${rows}
    <div class="cp-notes"><span>${preview.escort
      ? `Escort ${describeCardShip(preview.escort)} is on that tile and will take the hit instead.`
      : `Rams with the ${preview.damage} HP it has left, then goes down.`}</span><span>One ram per turn.</span></div>
    <div class="cp-actions">
      <button type="button" class="cp-cancel" aria-label="Cancel ram">Cancel</button>
      <button type="button" class="cp-fire cp-fire-ram">Ram</button>
    </div>
    <div class="cp-hint">or ${isTouchInteraction() ? 'tap' : 'click'} the target again</div>
  `;
  combatPreviewCard.classList.add('cp-armed');
  combatPreviewCard.classList.toggle('cp-has-volley', rammers.length > 1);
  combatPreviewCard.classList.remove('hidden');
  combatPreviewTargetId = target.id;
  syncDeselectButton();
  positionCombatPreview(target);
}

function executeRamFromCard(target) {
  const rammerId = ramRammerId;
  armedAttackTargetId = null;
  volleyWeaponMode = null;
  ramRammerId = null;
  hideCombatPreview();
  if (!rammerId || !target) return;
  if (isLocalMode()) applyLocalRam(rammerId, target.id);
  else ensureSocket().emit('ram_ship', { rammerId, targetId: target.id });
}

/** Opens the attack card on `target` already switched to Ram (e.g. from the ship's own Ram button). */
function openRamCard(rammerId, target) {
  syncVolleyTarget(target);
  volleyWeaponMode = 'ram';
  ramRammerId = rammerId;
  armedAttackTargetId = target.id;
  captureActionList?.classList.add('hidden');
  showCombatPreview(target, { confirm: true });
}

/** Where a docked phone card goes: centred above the action bar, or in the landscape rail. */
function getPhoneCardDock() {
  const bar = document.querySelector('.actions-grid')?.getBoundingClientRect();
  const barTop = bar?.top || window.innerHeight;
  if (isPhoneLandscape() && bar) {
    if (document.body.classList.contains('rail-dock')) {
      // Rail dock (18d-battle-dock.js): the card covers the unit card and orders down to
      // the keys, as it does upright; above the whole key block it had ~160 px and its
      // Fire row sat over the odds.
      const buttons = [...document.querySelectorAll('.actions-grid > button')].filter((button) => button.getClientRects().length);
      const keysTop = buttons.length ? Math.min(...buttons.map((button) => button.getBoundingClientRect().top)) : barTop;
      return { left: bar.left, width: bar.width, barTop: keysTop };
    }
    return { left: bar.left, width: bar.width, barTop };
  }
  const width = Math.min(420, window.innerWidth - 16);
  return { left: (window.innerWidth - width) / 2, width, barTop };
}

function positionCombatPreview(target) {
  if (combatPreviewCard.classList.contains('cp-armed') && typeof isBattleDockLayout === 'function' && isBattleDockLayout()) {
    // Phones held upright: the card takes the dock under the board (over the unit card
    // and console), down to the buttons, so the whole board stays in view.
    syncBattleDock();
    const dock = getPhoneCardDock();
    const dockTop = getBattleDockTopPx();
    const buttons = [...document.querySelectorAll('.actions-grid > button')].filter((button) => button.getClientRects().length);
    // A card with its own Cancel takes the action keys' place too (CSS hides them while it is
    // open): End Phase, Next and More can't be used mid-attack anyway, and the ~90 px they
    // take let the volley list show its ships instead of one row over Cancel / Fire.
    const coversKeys = buttons.length && combatPreviewCard.querySelector('.cp-cancel');
    const buttonsTop = !buttons.length
      ? window.innerHeight
      : coversKeys
        ? Math.max(...buttons.map((button) => button.getBoundingClientRect().bottom)) + 8
        : Math.min(...buttons.map((button) => button.getBoundingClientRect().top));
    const room = Math.max(160, buttonsTop - dockTop - 8);
    combatPreviewCard.style.width = `${dock.width}px`;
    combatPreviewCard.style.maxHeight = `${room}px`;
    combatPreviewCard.style.left = `${Math.round(dock.left)}px`;
    const height = combatPreviewCard.getBoundingClientRect().height;
    combatPreviewCard.style.top = `${Math.round(Math.max(dockTop, buttonsTop - 8 - height))}px`;
    const lead = getSelectedUnit(currentGameState) || getVolleyCandidates(currentGameState, target)?.[0];
    if (lead && target?.id) centerBattlePair(lead, target);
    return;
  }
  if (combatPreviewCard.classList.contains('cp-armed') && (window.innerWidth < 700 || isPhoneLandscape())) {
    // Phones: dock the card right above the action bar so Fire sits under the thumb.
    const dock = getPhoneCardDock();
    combatPreviewCard.style.width = `${dock.width}px`;
    combatPreviewCard.style.maxHeight = `${Math.max(160, dock.barTop - 16)}px`;
    const height = combatPreviewCard.getBoundingClientRect().height;
    combatPreviewCard.style.left = `${Math.round(dock.left)}px`;
    combatPreviewCard.style.top = `${Math.round(Math.max(8, dock.barTop - height - 8))}px`;
    return;
  }
  // Desktop world map: open cards (attack, battle, move/land/deploy sheets) sit in
  // the margin beside the board, so they never cover the territories in play.
  if (combatPreviewCard.classList.contains('cp-armed') && currentGameState && WorldMap.isWorldState(currentGameState) && !isPhoneLayout()) {
    const board = boardGrid.getBoundingClientRect();
    const space = board.left - 24;
    if (space >= 250) {
      const width = Math.min(360, space);
      combatPreviewCard.style.width = `${width}px`;
      combatPreviewCard.style.maxHeight = `${window.innerHeight - 24}px`;
      combatPreviewCard.style.left = `${Math.round(board.left - width - 12)}px`;
      const height = combatPreviewCard.getBoundingClientRect().height;
      combatPreviewCard.style.top = `${Math.round(Math.max(12, Math.min(board.top + 110, window.innerHeight - height - 12)))}px`;
      return;
    }
  }
  combatPreviewCard.style.width = '';
  combatPreviewCard.style.maxHeight = `${window.innerHeight - 16}px`;
  const tile = boardGrid?.querySelector(`[data-tile-row="${target.row}"][data-tile-col="${target.col}"]`);
  if (!tile) return;
  const rect = tile.getBoundingClientRect();
  const card = combatPreviewCard.getBoundingClientRect();
  const margin = 10;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = rect.right + margin;
  if (left + card.width > viewportWidth - 8) left = rect.left - card.width - margin;
  if (left < 8) left = Math.min(Math.max(8, rect.left + rect.width / 2 - card.width / 2), viewportWidth - card.width - 8);
  let top = rect.top + rect.height / 2 - card.height / 2;
  if (left === rect.right + margin || left === rect.left - card.width - margin) {
    top = Math.min(Math.max(8, top), viewportHeight - card.height - 8);
  } else {
    top = rect.top - card.height - margin;
    if (top < 8) top = rect.bottom + margin;
  }
  combatPreviewCard.style.left = `${Math.round(left)}px`;
  combatPreviewCard.style.top = `${Math.round(Math.max(8, top))}px`;
}

function getPreviewTargetFromElement(element) {
  if (!currentGameState || !(element instanceof Element)) return null;
  const selectionModel = getSelectionModel(currentGameState);
  const unitElement = element.closest('[data-unit-id]');
  if (unitElement) {
    const unit = currentGameState.units.find((candidate) => candidate.id === unitElement.dataset.unitId);
    if (unit && selectionModel.attackableTargetIds.has(unit.id)) return unit;
  }
  const tile = element.closest('.tile.attack-target');
  if (tile) {
    const targets = currentGameState.units.filter((unit) =>
      selectionModel.attackableTargetIds.has(unit.id) &&
      unit.row === Number(tile.dataset.tileRow) && unit.col === Number(tile.dataset.tileCol));
    if (targets.length >= 1) return targets[0];
  }
  return null;
}

// A count sheet (move / land / deploy) on the card stays put until it's used or cancelled.
const isCardHeldOpen = () => Boolean(armedAttackTargetId || (typeof armySheet !== 'undefined' && armySheet));

boardGrid?.addEventListener('pointerover', (event) => {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (!currentGameState || isCardHeldOpen()) return;
  const target = getPreviewTargetFromElement(event.target);
  if (target) {
    setHoverThreatUnit(null);
    if (combatPreviewTargetId !== target.id || combatPreviewCard.classList.contains('hidden')) {
      showCombatPreview(target);
    }
    return;
  }
  hideCombatPreview();
  const unitElement = event.target instanceof Element ? event.target.closest('[data-unit-id]') : null;
  const unit = unitElement
    ? currentGameState.units.find((candidate) => candidate.id === unitElement.dataset.unitId)
    : null;
  setHoverThreatUnit(unit && isEnemyOfViewer(currentGameState, unit) && canUnitThreaten(unit, currentGameState) ? unit.id : null);
});
boardGrid?.addEventListener('pointerleave', () => {
  if (!isCardHeldOpen()) hideCombatPreview();
  setHoverThreatUnit(null);
});
window.addEventListener('scroll', (event) => {
  if (!isCardHeldOpen() && !combatPreviewCard.contains(event.target)) hideCombatPreview();
}, { passive: true, capture: true });

/**
 * Decides whether a click on a target fires straight away or opens the plan.
 * Touch always previews first; a mouse previews when other units could join in.
 * Returns true when the click only opened (armed) the preview.
 */
function armAttackPreviewIfNeeded(unit, options = {}) {
  const fireNow = () => {
    armedAttackTargetId = null;
    hideCombatPreview();
    return false;
  };
  if ((options.confirmed || armedAttackTargetId === unit.id) && volleyWeaponMode === 'ram' && volleyTargetId === unit.id) {
    executeRamFromCard(unit);
    return true;
  }
  if (options.confirmed) {
    return fireNow();
  }
  if (armedAttackTargetId === unit.id) {
    // Tapping the target again fires too, through the same lock-on.
    runFireControl(unit, () => handleUnitClick(unit, { confirmed: true }));
    return true;
  }
  if (!isTouchInteraction() && !options.fromPicker && !options.forceArm) {
    const candidates = currentGameState ? getVolleyCandidates(currentGameState, unit) : [];
    if (candidates.length <= 1) {
      return fireNow();
    }
  }
  armedAttackTargetId = unit.id;
  showCombatPreview(unit, { confirm: true });
  return true;
}

/** Tapping the tile of the armed target again fires, even on a stacked tile. */
function confirmArmedTargetAt(row, col) {
  if (!armedAttackTargetId || !currentGameState) return false;
  const target = currentGameState.units.find((unit) => unit.id === armedAttackTargetId);
  if (!target || target.row !== row || target.col !== col) return false;
  handleUnitClick(target, { confirmed: true });
  return true;
}

function cancelArmedAttack() {
  armedAttackTargetId = null;
  volleyWeaponMode = null;
  ramRammerId = null;
  hideCombatPreview();
}

function isBoardSettled() {
  return !combatResolutionAnimationActive && !queuedGameStateApplication;
}

/** Resolves once a new game state has landed and its combat animation has played out. */
function waitForVolleyStep(previousState, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const poll = () => {
      const advanced = currentGameState !== previousState;
      if ((advanced && isBoardSettled()) || Date.now() - started > timeoutMs) {
        resolve();
        return;
      }
      window.setTimeout(poll, 40);
    };
    poll();
  });
}

/** Fires the planned volley group by group, stopping once the target is gone. */
async function fireVolley(target, { awaitLast = false } = {}) {
  const state = currentGameState;
  if (!state || volleyInFlight) return 0;
  const riskLead = getRiskCardLead(state, target);
  if (riskLead) {
    // Tapping the target again on a battle card blitzes.
    executeRiskAttack(target, riskLead, 'risk_blitz');
    return 0;
  }
  const plan = getVolleyPlan(state, target);
  armedAttackTargetId = null;
  hideCombatPreview();
  volleyTargetId = null;
  volleyExcludedIds = new Set();
  volleyWeaponMode = null;
  focusedTile = null;
  if (!plan.groups.length) return 0;
  let shots = 0;
  const weapon = plan.weapon;
  if (weapon) clearPendingSpecialWeaponAction();
  volleyInFlight = true;
  // Every unit fires on its own: its shot, then the target's return fire, then the next.
  const groups = weapon ? plan.groups : plan.groups.flatMap((group) => group.map((unit) => [unit]));
  try {
    if (!isBoardSettled()) await waitForVolleyStep(null, 4000);
    for (let index = 0; index < groups.length; index += 1) {
      const live = currentGameState?.units.find((unit) => unit.id === target.id);
      if (!live || live.hp <= 0 || !canInteract(currentGameState)) break;
      const ready = groups[index]
        .map((unit) => currentGameState.units.find((candidate) => candidate.id === unit.id))
        .filter((unit) => unit && (weapon
          ? canUnitFireSalvoWeapon(unit, live, currentGameState, weapon)
          : canUnitJoinVolley(unit, live, currentGameState)));
      if (!ready.length) continue;
      const attackerIds = ready.map((unit) => unit.id);
      const before = currentGameState;
      shots += 1;
      if (isSpecialMode(weapon)) {
        applyLocalFireSpecial(attackerIds[0], target.id); // sends it to the server when online
      } else if (weapon === 'fire_torpedo') {
        if (isLocalMode()) applyLocalFireTorpedo(attackerIds[0], target.id);
        else ensureSocket().emit('fire_torpedo', { attackerId: attackerIds[0], targetId: target.id });
      } else if (weapon === 'fire_tomahawk') {
        if (isLocalMode()) applyLocalFireTomahawk(attackerIds[0], target.id);
        else ensureSocket().emit('fire_tomahawk', { attackerId: attackerIds[0], targetId: target.id });
      } else if (isLocalMode()) {
        applyLocalAttack({ attackerIds, targetId: target.id });
      } else {
        ensureSocket().emit('attack', { attackerIds, targetId: target.id });
      }
      if (index < groups.length - 1 || awaitLast) {
        await waitForVolleyStep(before, 6000);
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    }
  } finally {
    volleyInFlight = false;
  }
  return shots;
}

/*
 * Saturation strike: everything in range fires on everything on the tile, one
 * target at a time. Targets go in the reverse of the firing order: stealth
 * units first (while they can be hit), then ships (carriers, then the most
 * valuable), then infantry, then aircraft, then structures.
 */
function getSaturationPriority(unit) {
  const rule = getUnitRule(unit) || {};
  if (rule.stealthAdjacentOnly) return 0;
  if (rule.isStructure) return 5;
  if (unit.isAircraft) return 4;
  if (rule.isTroop || isInfantryAttackType(unit)) return 3;
  return unit.type === 'carrier' ? 1 : 2;
}

/** Enemy units on the tile that at least one of your units can hit right now. */
function getSaturationTargets(state, row, col) {
  if (!state || state.phase !== 'action') return [];
  const shooters = state.units.filter((unit) => isOwnUnit(unit) && unit.hp > 0);
  return state.units
    .filter((unit) => unit.row === row && unit.col === col && unit.hp > 0 && !isOwnUnit(unit))
    .filter((target) => !getRiskCardLead(state, target) && shooters.some((unit) => canUnitJoinVolley(unit, target, state)))
    .sort((a, b) => (getSaturationPriority(a) - getSaturationPriority(b)) ||
      ((getUnitRule(b)?.cost || 0) - (getUnitRule(a)?.cost || 0)) || (a.hp - b.hp));
}

let saturationInFlight = false;
async function fireSaturationStrike(row, col) {
  if (saturationInFlight || volleyInFlight || !currentGameState) return;
  saturationInFlight = true;
  // Guns only: an armed torpedo or special weapon on the selected unit would hijack the volley.
  clearSelectionState();
  hideCombatPreview();
  volleyTargetId = null;
  volleyExcludedIds = new Set();
  volleyWeaponMode = null;
  const startingIds = getSaturationTargets(currentGameState, row, col).map((unit) => unit.id);
  const tried = new Set();
  try {
    if (!isBoardSettled()) await waitForVolleyStep(null, 4000);
    for (let pass = 0; pass < 24; pass += 1) {
      if (!canInteract(currentGameState)) break;
      const target = getSaturationTargets(currentGameState, row, col).find((unit) => !tried.has(unit.id));
      if (!target) break;
      const shots = await fireVolley(target, { awaitLast: true });
      const alive = currentGameState?.units.some((unit) => unit.id === target.id && unit.hp > 0);
      // Out of shooters for this one (or it survived everything): move on to the next.
      if (alive || shots === 0) tried.add(target.id);
    }
  } finally {
    saturationInFlight = false;
  }
  // Escorts sunk while soaking hits count too, so tally by who is left.
  const destroyed = startingIds.filter((id) => !currentGameState?.units.some((unit) => unit.id === id && unit.hp > 0)).length;
  if (startingIds.length > 0 && typeof showToast === 'function') {
    showToast(`Saturation strike: ${destroyed} of ${startingIds.length} destroyed.`);
  }
  renderGame(currentGameState);
}

combatPreviewCard.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button || !currentGameState) return;
  event.stopPropagation();
  const target = currentGameState.units.find((unit) => unit.id === armedAttackTargetId);
  if (button.classList.contains('cp-cancel') || !target) {
    cancelArmedAttack();
    return;
  }
  if (button.classList.contains('cp-mark')) {
    toggleAutoAttackTarget(target);
    armedAttackTargetId = null;
    hideCombatPreview();
    renderGame(currentGameState);
    showToast(isTargetMarked(target) ? 'Target marked.' : 'Target marker removed.');
    return;
  }
  if (button.dataset.cardOp) {
    const op = cardOps[Number(button.dataset.cardOp)];
    cancelArmedAttack();
    if (op) executeContextAction(op.action);
    return;
  }
  if (button.dataset.bbPattern) {
    const mode = button.dataset.bbPattern;
    // Picking a pattern from an enemy's card puts that battleship in command.
    const actorId = button.dataset.bbActor;
    if (actorId && mode !== BATTLESHIP_ATTACK_MODES.unit && getSelectedUnit(currentGameState)?.id !== actorId) {
      selectedUnitId = actorId;
      selectedConvoyUnitIds = null;
    }
    pendingSpecialWeaponAction = mode === BATTLESHIP_ATTACK_MODES.unit || !actorId
      ? null
      : { type: mode, actorId };
    volleyWeaponMode = null;
    volleyExcludedIds = new Set();
    renderGame(currentGameState);
    showCombatPreview(target, { confirm: true });
    return;
  }
  if (button.dataset.weaponMode) {
    const mode = button.dataset.weaponMode;
    if (mode === 'ram') {
      volleyWeaponMode = 'ram';
    } else if (mode === 'guns') {
      volleyWeaponMode = null;
      if (getPendingSalvoWeapon(currentGameState)) clearPendingSpecialWeaponAction();
    } else {
      volleyWeaponMode = mode;
    }
    volleyExcludedIds = new Set();
    showCombatPreview(target, { confirm: true });
    return;
  }
  if (button.dataset.ramUnit) {
    ramRammerId = button.dataset.ramUnit;
    showCombatPreview(target, { confirm: true });
    return;
  }
  if (button.classList.contains('cp-saturate')) {
    fireSaturationStrike(target.row, target.col);
    return;
  }
  if (button.classList.contains('cp-fire') && volleyWeaponMode === 'ram') {
    executeRamFromCard(target);
    return;
  }
  if (button.dataset.volleyUnit) {
    const unitId = button.dataset.volleyUnit;
    if (volleyExcludedIds.has(unitId)) {
      volleyExcludedIds.delete(unitId);
    } else {
      const plan = getVolleyPlan(currentGameState, target);
      if (plan.included.length <= 1) return; // keep at least one shooter
      volleyExcludedIds.add(unitId);
    }
    const scroll = combatPreviewCard.querySelector('.cp-volley-list')?.scrollTop || 0;
    showCombatPreview(target, { confirm: true });
    const list = combatPreviewCard.querySelector('.cp-volley-list');
    if (list) list.scrollTop = scroll;
    return;
  }
  if (button.classList.contains('cp-fire')) {
    runFireControl(target, () => handleUnitClick(target, { confirmed: true }));
  }
});

// Tapping anywhere else (another tile, a menu) stands the attack down.
document.addEventListener('pointerdown', (event) => {
  if (!armedAttackTargetId || !currentGameState) return;
  const element = event.target instanceof Element ? event.target : null;
  if (!element || combatPreviewCard.contains(element) || element.closest('#stack-picker-modal, [role="dialog"]')) return;
  const target = currentGameState.units.find((unit) => unit.id === armedAttackTargetId);
  const tile = element.closest('.tile[data-tile-row]');
  if (target && tile && Number(tile.dataset.tileRow) === target.row && Number(tile.dataset.tileCol) === target.col) return;
  if (element.closest('.tile.attack-target, .board-grid [data-unit-id]')) return; // re-arms on the new target
  cancelArmedAttack();
}, true);

function refreshArmedAttackPreview(state) {
  if (!armedAttackTargetId) return;
  const target = state.units.find((unit) => unit.id === armedAttackTargetId);
  if (!target || getVolleyCandidates(state, target).length === 0) {
    armedAttackTargetId = null;
    hideCombatPreview();
    return;
  }
  const scroll = combatPreviewCard.querySelector('.cp-volley-list')?.scrollTop || 0;
  showCombatPreview(target, { confirm: true });
  const list = combatPreviewCard.querySelector('.cp-volley-list');
  if (list) list.scrollTop = scroll;
}

