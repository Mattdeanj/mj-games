function canUnitTransportSeal(unit) {
  return (getUnitRule(unit).sealCapacity || 0) > 0;
}

function getFriendlyFrigateAuraUnit(state, unit) {
  return getTileUnits(state, unit.row, unit.col).find(
    (candidate) => candidate.owner === unit.owner && candidate.hp > 0 && candidate.type === 'frigate',
  ) || null;
}

function getLoadableSealForUnit(unit, state) {
  if (!unit || !canUnitTransportSeal(unit) || unit.carryingSealTeamId) {
    return null;
  }

  if (isSubmergedSubmarine(unit)) {
    return null;
  }

  if (unit.type === 'swcc' && getTransportedInfantryCountForUnit(state, unit.id) >= 1) {
    return null;
  }

  return state.units.find(
    (candidate) =>
      candidate.type === 'seal' &&
      !candidate.transportedByUnitId &&
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
    candidate.id !== unit.id,
  ) || null;
}

function getBoardableTransportsForSeal(unit, state) {
  if (!unit || unit.type !== 'seal' || unit.transportedByUnitId || !isOwnUnit(unit)) {
    return [];
  }

  return state.units.filter(
    (candidate) =>
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
      candidate.id !== unit.id &&
      !isSubmergedSubmarine(candidate) &&
      canUnitTransportSeal(candidate) &&
      !candidate.carryingSealTeamId &&
      (candidate.type !== 'swcc' || getTransportedInfantryCountForUnit(state, candidate.id) < 1),
  );
}

function clearSealTransportLink(state, seal) {
  if (!seal?.transportedByUnitId) {
    return;
  }

  const transport = state.units.find((unit) => unit.id === seal.transportedByUnitId) || null;
  if (transport?.carryingSealTeamId === seal.id) {
    transport.carryingSealTeamId = undefined;
  }
  seal.transportedByUnitId = undefined;
}

function releaseFlagFromUnit(state, unit) {
  if (!unit?.carryingFlagOwner || !state?.flags) {
    return;
  }

  const flag = state.flags.find((candidate) => candidate.carriedByUnitId === unit.id);
  if (flag) {
    flag.carriedByUnitId = undefined;
    flag.row = unit.row;
    flag.col = unit.col;
  }
  unit.carryingFlagOwner = undefined;
}

function canZombieInfectUnit(unit) {
  return Boolean(
    unit &&
    isHumanPlayerOwner(unit.owner) &&
    unit.type !== 'dock' &&
    unit.type !== 'tower' &&
    unit.type !== 'flag_bridge' &&
    unit.type !== 'mine' &&
    unit.type !== 'iceberg' &&
    unit.type !== 'pirate'
  );
}

function infectUnitAndAttachments(state, unit, newOwner) {
  const queue = [unit.id];
  const visited = new Set();

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || visited.has(currentId)) {
      continue;
    }
    visited.add(currentId);
    const currentUnit = state.units.find((candidate) => candidate.id === currentId);
    if (!currentUnit) {
      continue;
    }

    releaseFlagFromUnit(state, currentUnit);
    currentUnit.owner = newOwner;
    currentUnit.hp = currentUnit.maxHp;
    currentUnit.cargo = 0;
    currentUnit.submerged = false;
    currentUnit.hasActed = true;
    currentUnit.movedThisTurn = true;
    currentUnit.attackedThisTurn = true;
    currentUnit.repairedThisTurn = false;
    currentUnit.remainingMove = undefined;
    // Spent for the rest of this turn, aircraft and split-move units too: their strikes are counted
    // by aircraftActionsUsed / aircraftActionStage, not attackedThisTurn, so a fresh count let a
    // unit that had just turned strike (and then fly on) in the same turn. The turn start resets these.
    currentUnit.aircraftActionStage = canUnitSplitMove(currentUnit) ? 'attacked' : undefined;
    currentUnit.aircraftActionsUsed = currentUnit.isAircraft ? getAircraftAttackLimit(currentUnit) : 0;
    currentUnit.convoyAttackBonus = false;

    state.units.forEach((candidate) => {
      if (
        candidate.dockedOnCarrierId === currentId ||
        candidate.transportedByUnitId === currentId ||
        candidate.bridgeForUnitId === currentId
      ) {
        queue.push(candidate.id);
      }
    });
  }
}

function infectTargetIfZombieKill(state, attacker, target) {
  if (!isZombieMode(state) || !isZombieOwner(state, attacker?.owner) || target.hp > 0 || !canZombieInfectUnit(target)) {
    return false;
  }

  infectUnitAndAttachments(state, target, attacker.owner);
  return true;
}

function resolveMarineEmbark(state, movedUnits) {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if ((unit.type === 'marine' || unit.type === 'marine_raider') && !unit.transportedByUnitId) {
    const transport = getAvailableFriendlyTransportForMarine(state, unit, unit.row, unit.col);
    if (!transport) {
      return;
    }

    unit.transportedByUnitId = transport.id;
    unit.row = transport.row;
    unit.col = transport.col;
    state.log.push(`Player ${unit.owner} ${unit.type === 'marine_raider' ? 'Marine Raiders' : 'Marine Squad'} boarded ${transport.type}.`);
    return;
  }

  if (!canUnitTransportMarine(unit) || unit.dockedOnCarrierId || unit.transportedByUnitId) {
    return;
  }

  if (isSubmergedSubmarine(unit)) {
    return;
  }

  const availableSlots = unit.type === 'swcc'
    ? Math.max(0, 1 - getTransportedInfantryCountForUnit(state, unit.id))
    : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length;
  if (availableSlots <= 0) {
    return;
  }

  const looseMarines = state.units.filter(
    (candidate) =>
      (candidate.type === 'marine' || candidate.type === 'marine_raider') &&
      !candidate.transportedByUnitId &&
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
      candidate.id !== unit.id,
  );

  const boarded = looseMarines.slice(0, availableSlots);
  boarded.forEach((marine) => {
    marine.transportedByUnitId = unit.id;
    marine.row = unit.row;
    marine.col = unit.col;
  });

  if (boarded.length > 0) {
    state.log.push(
      `Player ${unit.owner} ${unit.type} picked up ${boarded.length} infantry unit${boarded.length === 1 ? '' : 's'}.`,
    );
  }
}

function resolveAircraftEmbark(state, movedUnits) {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!unit.isAircraft || unit.type === 'helicopter' || unit.dockedOnCarrierId) {
    return;
  }

  const host = getAvailableFriendlyCarrierForAircraft(state, unit, unit.row, unit.col);
  if (!host) {
    return;
  }

  unit.dockedOnCarrierId = host.id;
  unit.row = host.row;
  unit.col = host.col;
  state.log.push(`Player ${unit.owner} ${UNIT_LABELS[unit.type] || unit.type} landed on ${UNIT_LABELS[host.type] || host.type}.`);
}

function autoLoadLooseMarinesForPlayer(state, player) {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !canUnitTransportMarine(unit) ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    if (isSubmergedSubmarine(unit)) {
      continue;
    }

    const availableSlots = unit.type === 'swcc'
      ? Math.max(0, 1 - getTransportedInfantryCountForUnit(state, unit.id))
      : getMarineCapacity(unit) - getTransportedMarinesForUnit(state, unit.id).length;
    if (availableSlots <= 0) {
      continue;
    }

    const looseMarines = state.units.filter(
      (candidate) =>
        (candidate.type === 'marine' || candidate.type === 'marine_raider') &&
        !candidate.transportedByUnitId &&
        candidate.owner === unit.owner &&
        candidate.row === unit.row &&
        candidate.col === unit.col &&
        candidate.id !== unit.id,
    );

    const boarded = looseMarines.slice(0, availableSlots);
    boarded.forEach((marine) => {
      marine.transportedByUnitId = unit.id;
      marine.row = unit.row;
      marine.col = unit.col;
    });

    if (boarded.length > 0) {
      state.log.push(
        `Player ${unit.owner} ${unit.type} auto-loaded ${boarded.length} infantry unit${boarded.length === 1 ? '' : 's'} at turn start.`,
      );
    }
  }
}

function isCapturableBySealUnit(unit) {
  return unit?.type === 'destroyer' || unit?.type === 'amphibious';
}

function getSealDeploymentTargetsForUnit(unit, state) {
  if (!unit || !isOwnUnit(unit)) {
    return [];
  }

  const actionContext = getSealActionUnit(state, unit.id);
  if (!actionContext) {
    return [];
  }

  const { seal } = actionContext;

  const targets = [];
  const deltas = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  deltas.forEach(([rowDelta, colDelta]) => {
    const row = seal.row + rowDelta;
    const col = seal.col + colDelta;
    if (!isWithinBounds(state, row, col)) {
      return;
    }

    const island = getIslandAtCell(state, row, col);
    if (island?.owner && !areOwnersAllied(state, island.owner, unit.owner)) {
      // World maps: land with enemies still in it can't be raided (troops must clear it first).
      if (!island.territoryId || !WorldMap.isWorldState(state) ||
        WorldMap.canSealRaidTerritory(state, island.territoryId, unit.owner, areOwnersAllied)) {
        targets.push({ type: 'island', row, col });
      }
      return;
    }

    const targetUnit = getTileUnits(state, row, col).find(
      (candidate) => !areOwnersAllied(state, candidate.owner, unit.owner) && isCapturableBySealUnit(candidate),
    );
    if (targetUnit) {
      targets.push({ type: 'unit', row, col, unitId: targetUnit.id });
    }
  });

  return targets;
}

function getSealTargetLabel(target, state) {
  if (!target) {
    return '';
  }

  if (target.type === 'island') {
    const island = getIslandAtCell(state, target.row, target.col);
    if (island?.territoryName) {
      return island.territoryName;
    }
    return `Island ${formatBoardCoordinateLabel(target.row, target.col)}`;
  }

  const targetUnit = target.unitId
    ? state.units.find((unit) => unit.id === target.unitId)
    : getTileUnits(state, target.row, target.col).find((unit) => isCapturableBySealUnit(unit));
  const targetName = targetUnit ? (UNIT_LABELS[targetUnit.type] || targetUnit.type) : 'Unit';
  return `${targetName} ${formatBoardCoordinateLabel(target.row, target.col)}`;
}

function canUnitUseTorpedo(unit) {
  return Boolean(
    unit &&
      unit.torpedoLoaded &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

function canUnitUseTomahawk(unit) {
  return Boolean(
    unit &&
      (unit.tomahawkCharges || 0) > 0 &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

function canUnitUseMine(unit) {
  return Boolean(
    unit &&
      unit.mineLoaded &&
      (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
      !unit.attackedThisTurn,
  );
}

function isWaterTile(state, row, col) {
  return Boolean(state?.grid?.[row]?.[col] === 0);
}

function isStraightLineTorpedoShot(attacker, target, state) {
  // Torpedoes run up to 2 squares in any direction, diagonals included. Only land or an
  // iceberg between the shooter and the target blocks the shot; ships in between don't.
  if (!attacker || !target) {
    return false;
  }

  const distance = getDistance(attacker.row, attacker.col, target.row, target.col);
  if (distance < 1 || distance > 2) {
    return false;
  }

  if (!isWaterTile(state, attacker.row, attacker.col) || !isWaterTile(state, target.row, target.col)) {
    return false;
  }

  if (distance === 1) {
    return true;
  }

  const isClear = (row, col) =>
    isWaterTile(state, row, col) &&
    !state.units.some((unit) => unit.type === 'iceberg' && unit.row === row && unit.col === col);
  const rowStep = Math.sign(target.row - attacker.row);
  const colStep = Math.sign(target.col - attacker.col);
  const waypoints = [];
  if (rowStep) waypoints.push([attacker.row + rowStep, attacker.col]);
  if (colStep) waypoints.push([attacker.row, attacker.col + colStep]);
  return waypoints.some(([row, col]) => isClear(row, col));
}

/**
 * Stealthy units (F-22, F-35, B-2, SWCC, SEAL Team, submarine) can only be shot
 * from next door unless the shooter's side has a drone over them, or (aircraft
 * only) an air-defense cruiser has them on radar. One-shot weapons follow the
 * same rule as guns; before this, Tomahawks, SM-6s, Harpoons and JASSMs could hit
 * a SWCC or SEAL Team from range. Torpedoes still reach submarines at 2: that is
 * what they're for.
 */
function isStealthShotBlocked(attacker, target, state, { torpedo = false } = {}) {
  if (!attacker || !target || target.type === 'flag_bridge' || !getUnitRule(target)?.stealthAdjacentOnly) return false;
  if (torpedo && target.type === 'submarine') return false;
  if (getDistance(attacker.row, attacker.col, target.row, target.col) <= 1) return false;
  const droneStrip = hasAlliedSeaGuardianCoverageAtTile(state, attacker.owner, target.row, target.col) &&
    !(target.type === 'submarine' && target.submerged);
  return !droneStrip && !isAircraftUnderCruiserRadar(state, attacker.owner, target);
}

function isValidTorpedoTarget(attacker, target, state) {
  if (isZombieOwner(state, attacker.owner)) {
    if (getDistance(attacker.row, attacker.col, target.row, target.col) > 1) {
      return false;
    }
  }
  if (
    !target ||
    areOwnersAllied(state, target.owner, attacker.owner) ||
    target.isAircraft ||
    target.type === 'marine' ||
    target.type === 'marine_raider' ||
    target.type === 'seal' ||
    target.type === 'iceberg' ||
    target.type === 'mine' || // mines can't be attacked (Special Weapons: Mine)
    target.dockedOnCarrierId
  ) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (isStealthShotBlocked(attacker, target, state, { torpedo: true })) {
    return false;
  }

  return isStraightLineTorpedoShot(attacker, target, state);
}

/** A surface ship needs its radar on to guide a Tomahawk; submarines fire without one. */
function isTomahawkRadarReady(unit) {
  return !NavalExtras.hasShipRadar(unit) || NavalExtras.isRadarOn(unit);
}

function isValidTomahawkTarget(attacker, target, state) {
  if (!isTomahawkRadarReady(attacker)) {
    return false;
  }
  if (isZombieOwner(state, attacker.owner)) {
    if (getDistance(attacker.row, attacker.col, target.row, target.col) > 1) {
      return false;
    }
  }
  if (
    !target ||
    areOwnersAllied(state, target.owner, attacker.owner) ||
    target.isAircraft ||
    target.type === 'submarine' ||
    target.type === 'marine' ||
    target.type === 'marine_raider' ||
    target.type === 'seal' ||
    target.type === 'iceberg' ||
    target.type === 'mine' || // mines can't be attacked (Special Weapons: Mine)
    target.dockedOnCarrierId
  ) {
    return false;
  }

  if (!isUnitVisibleToOwner(state, attacker.owner, target)) {
    return false;
  }

  if (isStealthShotBlocked(attacker, target, state)) {
    return false;
  }

  return getDistance(attacker.row, attacker.col, target.row, target.col) <= 5;
}

function canPlaceMineAt(attacker, row, col, state) {
  if (!attacker || !canUnitUseMine(attacker)) {
    return false;
  }

  if (getDistance(attacker.row, attacker.col, row, col) !== 1) {
    return false;
  }

  if (!isWithinBounds(state, row, col) || !isWaterTile(state, row, col)) {
    return false;
  }

  const occupants = getTileUnits(state, row, col);
  return occupants.every((unit) => unit.isAircraft);
}

function getTorpedoTargetsForUnit(unit, state) {
  if (!unit || unit.owner !== state.activePlayer || !canUnitUseTorpedo(unit) || unit.dockedOnCarrierId) {
    return [];
  }

  return state.units.filter((candidate) =>
    isValidTorpedoTarget(unit, candidate, state),
  );
}

function getTomahawkTargetsForUnit(unit, state) {
  if (!unit || unit.owner !== state.activePlayer || !canUnitUseTomahawk(unit) || unit.dockedOnCarrierId) {
    return [];
  }

  return state.units.filter((candidate) =>
    isValidTomahawkTarget(unit, candidate, state),
  );
}

function getMinePlacementTilesForUnit(unit, state) {
  if (!unit || unit.owner !== state.activePlayer || !canUnitUseMine(unit) || unit.dockedOnCarrierId) {
    return [];
  }

  return [
    { row: unit.row - 1, col: unit.col },
    { row: unit.row + 1, col: unit.col },
    { row: unit.row, col: unit.col - 1 },
    { row: unit.row, col: unit.col + 1 },
  ].filter((candidate) => canPlaceMineAt(unit, candidate.row, candidate.col, state));
}

function getBattleshipUnitTargetsForMode(unit, state, mode) {
  if (!unit || unit.type !== 'battleship' || unit.owner !== state.activePlayer || unit.dockedOnCarrierId || !canUnitInitiateManualAttack(unit)) {
    return [];
  }

  return getAttackableTargets(unit, state).filter((target) => {
    if (mode !== BATTLESHIP_ATTACK_MODES.convoy) {
      return true;
    }

    const convoyTargets = getTileUnits(state, target.row, target.col).filter(
      (candidate) =>
        !areOwnersAllied(state, candidate.owner, unit.owner) &&
        !candidate.dockedOnCarrierId &&
        !candidate.transportedByUnitId &&
        canAttackTarget(unit, candidate, state),
    );
    return convoyTargets.length > 1;
  });
}

function getBattleshipModePrompt(mode) {
  if (mode === BATTLESHIP_ATTACK_MODES.vertical) {
    return 'Vertical Target selected. Click a target to roll 1 die on it and 1 die on a random eligible unit above and below it.';
  }

  if (mode === BATTLESHIP_ATTACK_MODES.horizontal) {
    return 'Horizontal Target selected. Click a target to roll 1 die on it and 1 die on a random eligible unit to its left and right.';
  }

  if (mode === BATTLESHIP_ATTACK_MODES.convoy) {
    return 'Convoy Target selected. Click a stacked enemy tile to roll 1 die across up to 3 eligible units on that tile.';
  }

  if (mode === BATTLESHIP_ATTACK_MODES.unit) {
    return 'Unit Target selected. Click one enemy unit to roll all 3 dice against it.';
  }

  return '';
}

function getTorpedoLabel(target) {
  return `${UNIT_LABELS[target.type] || target.type} ${formatBoardCoordinateLabel(target.row, target.col)}`;
}

function getTomahawkLabel(target) {
  return `${UNIT_LABELS[target.type] || target.type} ${formatBoardCoordinateLabel(target.row, target.col)}`;
}

function getWeaponMarkerText(unit) {
  let marker = '';
  if (unit?.torpedoLoaded) {
    marker += ' T';
  }
  if (unit?.tomahawkLoaded) {
    marker += ' M';
  }
  if (unit?.mineLoaded) {
    marker += ' N';
  }
  if (unit?.flareLoaded) {
    marker += ' F';
  }
  if (unit?.admiralLoaded) {
    marker += ' A';
  }
  return marker;
}

function getWeaponStatusText(unit) {
  const parts = [];
  if (unit?.torpedoLoaded) {
    parts.push('torpedo loaded');
  }
  if (unit?.tomahawkLoaded) {
    parts.push('Tomahawk loaded');
  }
  if (unit?.mineLoaded) {
    parts.push('mine loaded');
  }
  if (unit?.flareLoaded) {
    parts.push('flares loaded');
  }
  if (unit?.admiralLoaded) {
    parts.push('Admiral aboard');
  }
  return parts.length ? ` carrying ${parts.join(' and ')}` : '';
}

function hasActiveStealth(unit, state = currentGameState) {
  if (!unit || !state || !getUnitRule(unit).stealthAdjacentOnly) {
    return false;
  }

  const stealthStrippedByDrone = state.units.some(
    (candidate) =>
      candidate.type === 'drone' &&
      candidate.hp > 0 &&
      !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId &&
      !areOwnersAllied(state, candidate.owner, unit.owner) &&
      isTileWithinDroneReveal(candidate, unit.row, unit.col),
  );

  return !stealthStrippedByDrone;
}

function createWeaponMarkerIcons(unit, size = 'normal', options = {}) {
  const { forDarkBackground = false } = options;
  const weapons = [];
  if (hasActiveStealth(unit)) {
    weapons.push({
      src: STEALTH_GHOST_ICON_PATH,
      fallback: 'G',
      alt: 'Stealth active',
      preserveColor: true,
    });
  }
  if (unit?.torpedoLoaded) {
    weapons.push({ src: SPECIAL_WEAPON_ICON_PATHS.torpedo, fallback: 'T', alt: 'Torpedo loaded', preserveColor: false });
  }
  if (unit?.tomahawkLoaded) {
    weapons.push({ src: SPECIAL_WEAPON_ICON_PATHS.tomahawk, fallback: 'M', alt: 'Tomahawk loaded', preserveColor: false });
  }
  if (unit?.mineLoaded) {
    weapons.push({ src: SPECIAL_WEAPON_ICON_PATHS.mine, fallback: 'N', alt: 'Mine loaded', preserveColor: false });
  }
  if (unit?.flareLoaded) {
    weapons.push({ src: SPECIAL_WEAPON_ICON_PATHS.flare, fallback: 'F', alt: 'Flares loaded', preserveColor: false });
  }
  if (unit?.admiralLoaded) {
    weapons.push({ src: ADMIRAL_ICON_PATH, fallback: 'A', alt: 'Admiral aboard', preserveColor: true });
  }
  if (weapons.length === 0) {
    return null;
  }

  const iconSize = size === 'mini' ? 8 : 10;
  const wrap = document.createElement('span');
  wrap.className = 'weapon-markers';
  wrap.style.display = 'inline-flex';
  wrap.style.alignItems = 'center';
  wrap.style.gap = size === 'mini' ? '1px' : '2px';
  wrap.style.marginLeft = '2px';

  weapons.forEach((weapon) => {
    if (weapon.src) {
      const img = document.createElement('img');
      img.src = weapon.src;
      img.alt = weapon.alt;
      img.style.width = `${iconSize}px`;
      img.style.height = `${iconSize}px`;
      img.style.objectFit = 'contain';
      img.style.display = 'block';
      if (weapon.preserveColor) img.dataset.keep = 'true';
      if (forDarkBackground && !weapon.preserveColor) {
        img.style.filter = 'brightness(0) invert(1)';
      }
      wrap.append(img);
      return;
    }

    const fallback = document.createElement('span');
    fallback.textContent = weapon.fallback;
    fallback.style.fontSize = size === 'mini' ? '0.4rem' : '0.46rem';
    fallback.style.fontWeight = '700';
    wrap.append(fallback);
  });

  return wrap;
}

function getSpecialWeaponPrompt(action) {
  if (!action) {
    return '';
  }

  if (action.type === 'fire_torpedo') {
    return 'Torpedo selected. Click an enemy ship on the board or in its unit picker to fire.';
  }

  if (action.type === 'fire_tomahawk') {
    return 'Tomahawk selected. Click an enemy ship or land target on the board or in its unit picker to fire.';
  }

  if (action.type === 'place_mine') {
    return 'Mine selected. Click an adjacent water tile to place it.';
  }

  if (
    action.type === BATTLESHIP_ATTACK_MODES.vertical ||
    action.type === BATTLESHIP_ATTACK_MODES.horizontal ||
    action.type === BATTLESHIP_ATTACK_MODES.convoy ||
    action.type === BATTLESHIP_ATTACK_MODES.unit
  ) {
    return getBattleshipModePrompt(action.type);
  }

  return '';
}

function setPendingSpecialWeaponAction(action) {
  pendingSpecialWeaponAction = action;
  renderGame(currentGameState);
}

function clearPendingSpecialWeaponAction() {
  pendingSpecialWeaponAction = null;
}

function executeContextAction(action) {
  if (!action) {
    showToast('No special action is currently available.');
    return;
  }

  if (action.type === 'load_seal') {
    if (isLocalMode()) {
      applyLocalLoadSealTeam(action.actorId);
    } else {
      ensureSocket().emit('load_seal_team', { transportId: action.actorId });
    }
    return;
  }

  if (action.type === 'board_seal') {
    if (isLocalMode()) {
      applyLocalLoadSealTeam(action.transportId);
    } else {
      ensureSocket().emit('load_seal_team', { transportId: action.transportId });
    }
    return;
  }

  if (action.type === 'ram_ship' || action.type === 'board_ship') {
    confirmShipAction(action);
    return;
  }

  if (action.type === 'deploy_seal') {
    if (isLocalMode()) {
      applyLocalDeploySealTeam(action.actorId, action.row, action.col);
    } else {
      ensureSocket().emit('deploy_seal_team', {
        transportId: action.actorId,
        targetRow: action.row,
        targetCol: action.col,
      });
    }
    return;
  }

  if (action.type === 'capture_island') {
    captureSelectedIsland(action.row, action.col);
    return;
  }

  if (action.type === 'fire_torpedo') {
    if (isLocalMode()) {
      applyLocalFireTorpedo(action.actorId, action.targetId);
    } else {
      ensureSocket().emit('fire_torpedo', { attackerId: action.actorId, targetId: action.targetId });
    }
    return;
  }

  if (action.type === 'fire_tomahawk') {
    if (isLocalMode()) {
      applyLocalFireTomahawk(action.actorId, action.targetId);
    } else {
      ensureSocket().emit('fire_tomahawk', { attackerId: action.actorId, targetId: action.targetId });
    }
    return;
  }

  if (action.type === 'place_mine') {
    if (isLocalMode()) {
      applyLocalPlaceMine(action.actorId, action.row, action.col);
    } else {
      ensureSocket().emit('place_mine', { attackerId: action.actorId, row: action.row, col: action.col });
    }
    return;
  }

  if (action.type === 'radar_on' || action.type === 'radar_off') {
    const on = action.type === 'radar_on';
    if (isLocalMode()) {
      applyLocalSetShipRadar(action.actorId, on);
    } else {
      ensureSocket().emit('set_ship_radar', { unitId: action.actorId, on });
    }
    return;
  }

  if (action.type === 'submerge_submarine' || action.type === 'resurface_submarine') {
    const submerged = action.type === 'submerge_submarine';
    if (isLocalMode()) {
      applyLocalToggleSubmarineSubmerged(action.actorId, submerged);
    } else {
      ensureSocket().emit('toggle_submarine_submerged', { unitId: action.actorId, submerged });
    }
    return;
  }

  if (action.type === 'land_helicopter' || action.type === 'take_off_helicopter') {
    const landed = action.type === 'land_helicopter';
    if (isLocalMode()) {
      applyLocalSetHelicopterLanded(action.actorId, landed);
    } else {
      ensureSocket().emit('set_helicopter_landed', { unitId: action.actorId, landed });
    }
    return;
  }

  if (
    action.type === BATTLESHIP_ATTACK_MODES.vertical ||
    action.type === BATTLESHIP_ATTACK_MODES.horizontal ||
    action.type === BATTLESHIP_ATTACK_MODES.convoy ||
    action.type === BATTLESHIP_ATTACK_MODES.unit
  ) {
    setPendingSpecialWeaponAction(action);
  }
}

