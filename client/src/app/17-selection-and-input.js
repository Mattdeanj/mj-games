function getConvoyAttackersForTarget(convoyUnits, target, state) {
  return (convoyUnits || []).filter(
    (unit) => getAttackableTargets(unit, state).some((candidate) => candidate.id === target.id),
  );
}

function getSelectionModel(state) {
  const selectedUnit = getSelectedUnit(state);
  const selectedConvoyUnits = getSelectedConvoyUnits(state);
  const selectedMover = selectedConvoyUnits ?? selectedUnit;
  const validMoveKeys = new Set();
  const attackableTargetIds = new Set();
  const attackableTileKeys = new Set();
  const specialActionTileKeys = new Set();

  if (selectedMover && canInteract(state) && (Array.isArray(selectedMover) ? canGroupActDuringCurrentPhase(state, selectedMover) : canUnitActDuringCurrentPhase(state, selectedMover))) {
    const originRow = Array.isArray(selectedMover) ? selectedMover[0].row : selectedMover.row;
    const originCol = Array.isArray(selectedMover) ? selectedMover[0].col : selectedMover.col;
    const validMoves = Array.isArray(selectedMover)
      ? getValidMovesForGroup(selectedMover, state)
      : getValidMovesForUnit(selectedMover, state);

    validMoves.forEach(([row, col]) => {
      if (row !== originRow || col !== originCol) {
        validMoveKeys.add(getTileKey(row, col));
      }
    });

    // Battleships attack like any ship (Single: the railgun's 3 dice at one target);
    // Column, Row and Convoy patterns arm from the console.
    if (!Array.isArray(selectedMover)) {
      getAttackableTargets(selectedMover, state).forEach((target) => {
        attackableTargetIds.add(target.id);
        attackableTileKeys.add(getTileKey(target.row, target.col));
      });
      // One-shot weapons (torpedo, Tomahawk, SM-6, Harpoon, JASSM, sensor link) reach
      // their own targets: tapping one opens the battle card on that weapon.
      if (state.phase === 'action' && isOwnUnit(selectedMover) && selectedMover.owner === state.activePlayer && !selectedMover.dockedOnCarrierId) {
        [
          ...(canUnitUseTorpedo(selectedMover) ? getTorpedoTargetsForUnit(selectedMover, state) : []),
          ...(canUnitUseTomahawk(selectedMover) ? getTomahawkTargetsForUnit(selectedMover, state) : []),
          ...(NavalExtras.getSpecialWeapon(selectedMover)
            ? NavalExtras.getSpecialTargets(state, selectedMover, getSpecialWeaponContext(state))
            : []),
        ].forEach((target) => {
          if (isOwnUnit(target)) return; // the sensor link only marks enemies here
          attackableTargetIds.add(target.id);
          attackableTileKeys.add(getTileKey(target.row, target.col));
        });
      }
    } else if (Array.isArray(selectedMover)) {
      // A selected convoy can make a combined attack: any enemy that at least
      // one convoy member can hit is a target.
      selectedMover
        .forEach((unit) => {
          getAttackableTargets(unit, state).forEach((target) => {
            attackableTargetIds.add(target.id);
            attackableTileKeys.add(getTileKey(target.row, target.col));
          });
        });
    }
  }

  if (isPlacingReinforcements(state)) {
    getLocalReinforcementCells(state).forEach((cell) => specialActionTileKeys.add(getTileKey(cell.row, cell.col)));
  }

  if (pendingBuildPlacementUnitType === 'marine' && canInteract(state) && state.phase === 'build') {
    getWorldMarineDropCells(state).forEach((cell) => specialActionTileKeys.add(getTileKey(cell.row, cell.col)));
    const yard = getBuildAnchorForPlayer(localPlayerNumber);
    if (yard) specialActionTileKeys.add(getTileKey(yard.row, yard.col));
  }

  // World map regroup (build phase): territory you hold that connects to the troops'.
  const fortifyGroup = getSelectedFortifyGroup(state);
  if (fortifyGroup) {
    WorldMap.getFortifyCells(fortifyGroup, state, areOwnersAllied).forEach((cell) => validMoveKeys.add(getTileKey(cell.row, cell.col)));
  }

  if (pendingBuildPlacementUnitType === 'marine_raider' && canInteract(state) && state.phase === 'build') {
    getMarineRaiderDeploymentTiles(state, localPlayerNumber, true).forEach((target) => {
      specialActionTileKeys.add(getTileKey(target.row, target.col));
    });
  }

  if (
    selectedUnit &&
    pendingSpecialWeaponAction &&
    pendingSpecialWeaponAction.actorId === selectedUnit.id
  ) {
    if (pendingSpecialWeaponAction.type === 'fire_torpedo') {
      getTorpedoTargetsForUnit(selectedUnit, state).forEach((target) => {
        attackableTargetIds.add(target.id);
        attackableTileKeys.add(getTileKey(target.row, target.col));
      });
    } else if (pendingSpecialWeaponAction.type === 'fire_tomahawk') {
      getTomahawkTargetsForUnit(selectedUnit, state).forEach((target) => {
        attackableTargetIds.add(target.id);
        attackableTileKeys.add(getTileKey(target.row, target.col));
      });
    } else if (pendingSpecialWeaponAction.type === 'fire_special') {
      NavalExtras.getSpecialTargets(state, selectedUnit, getSpecialWeaponContext(state)).forEach((target) => {
        attackableTargetIds.add(target.id);
        attackableTileKeys.add(getTileKey(target.row, target.col));
      });
    } else if (pendingSpecialWeaponAction.type === 'place_mine') {
      getMinePlacementTilesForUnit(selectedUnit, state).forEach((target) => {
        specialActionTileKeys.add(getTileKey(target.row, target.col));
      });
    } else if (
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.vertical ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.horizontal ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.convoy ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.unit
    ) {
      getBattleshipUnitTargetsForMode(selectedUnit, state, pendingSpecialWeaponAction.type).forEach((target) => {
        attackableTargetIds.add(target.id);
        attackableTileKeys.add(getTileKey(target.row, target.col));
      });
    }
  }

  return {
    selectedUnit,
    selectedConvoyUnits,
    validMoveKeys,
    attackableTargetIds,
    attackableTileKeys,
    specialActionTileKeys,
  };
}

function getGroupSummary(tileUnits) {
  const counts = new Map();

  tileUnits.forEach((unit) => {
    const label = `${unit.owner === localPlayerNumber ? 'Y' : `P${unit.owner}`} ${UNIT_ABBREVIATIONS[unit.type] || unit.type}`;
    counts.set(label, (counts.get(label) || 0) + 1);
  });

  return Array.from(counts.entries())
    .slice(0, 2)
    .map(([label, count]) => (count > 1 ? `${label}x${count}` : label))
    .join(' • ');
}

function getUnitStatusLabel(unit) {
  if (unit.dockedOnCarrierId) {
    return 'Landed';
  }

  if (
    unit.transportedByUnitId &&
    (unit.type === 'marine' || unit.type === 'marine_raider')
  ) {
    return unit.attackedThisTurn ? 'Embarked' : 'Can fire';
  }

  if (unit.transportedByUnitId && unit.type !== 'seal') {
    return 'Embarked';
  }

  if (unit.type === 'submarine' && unit.submerged) {
    return unit.attackedThisTurn && !unit.movedThisTurn ? 'Submerged • Move' : 'Submerged';
  }

  if (unit.isAircraft) {
    const actionsUsed = getAircraftActionsUsed(unit);
    if (unit.type === 'drone') {
      const hasMoveLeft = typeof unit.remainingMove === 'number'
        ? unit.remainingMove > 0
        : !unit.aircraftActionStage && !unit.hasActed;
      return hasMoveLeft ? 'Can move' : 'Acted';
    }
    if (actionsUsed >= getAircraftAttackLimit(unit)) {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Can move' : 'Acted';
    }
    if (unit.type === 'stealth_bomber' && actionsUsed === 1 && unit.aircraftActionStage === 'attacked') {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Can move' : 'Acted';
    }
    if (actionsUsed === 1) {
      return '1 strike left';
    }
    if (unit.aircraftActionStage === 'moved') {
      return 'Can fire';
    }
  }

  if (canUnitSplitMove(unit)) {
    if (unit.aircraftActionStage === 'attacked') {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Can move' : 'Acted';
    }
    if (unit.aircraftActionStage === 'moved') {
      return 'Can fire';
    }
  }

  if (!unit.isAircraft && unit.movedThisTurn && !unit.attackedThisTurn) {
    return 'Can fire';
  }

  if (!unit.isAircraft && unit.attackedThisTurn && !unit.movedThisTurn) {
    return 'Can move';
  }

  return unit.hasActed ? 'Acted' : 'Ready';
}

function isUnitFullySpent(unit) {
  return unit.hasActed;
}

function shouldShowUnitHp(unit) {
  return unit?.type !== 'iceberg' && unit?.type !== 'mine';
}

function getShipBadgePrefix(unit) {
  switch (unit?.type) {
    case 'carrier':
      return 'C';
    case 'destroyer':
      return 'D';
    case 'submarine':
      return 'S';
    case 'frigate':
      return 'F';
    case 'cruiser':
      return 'CG';
    case 'battleship':
      return 'B';
    case 'swcc':
      return 'W';
    case 'amphibious':
      return 'A';
    default:
      return '';
  }
}

function formatUnitHpBadgeText(unit, compact = false) {
  const shipPrefix = !unit?.isAircraft ? getShipBadgePrefix(unit) : '';
  const hpText = compact ? `${unit.hp}` : `${unit.hp}/${unit.maxHp}`;
  const prefix = shipPrefix ? `${shipPrefix}${compact ? '' : ' '}` : '';
  return `${prefix}${hpText}${unit.carryingFlagOwner ? (compact ? 'F' : ' F') : ''}${hasSealMarker(unit, currentGameState) ? (compact ? 'S' : ' S') : ''}`;
}

function canInteract(state) {
  const controlledPlayers = getControlledPlayerNumbers();
  return Boolean(
    state &&
      controlledPlayers.length > 0 &&
      controlledPlayers.includes(state.activePlayer) &&
      !state.winner &&
      // Online moves wait while the link is down (the browser can report offline before the socket notices).
      (isLocalMode() || (socket && socket.connected && !connectionWasLost)),
  );
}

function isOwnUnit(unit) {
  return localPlayerNumber !== null && unit.owner === localPlayerNumber;
}

function focusTile(row, col) {
  if (focusedTile && focusedTile.row === row && focusedTile.col === col) {
    focusedTile = null;
  } else {
    focusedTile = { row, col };
  }
}

function openStackPicker(row, col, tileUnits, selectionModel) {
  // World map: troops aboard a ship are handled through the ship (Land Marines), not picked one by one.
  if (currentGameState && WorldMap.isWorldState(currentGameState)) {
    const withoutCargo = tileUnits.filter((unit) => !(WorldMap.isFootTroop(unit) && unit.transportedByUnitId));
    if (withoutCargo.length !== tileUnits.length) {
      if (withoutCargo.length === 1) {
        handleUnitClick(withoutCargo[0], { fromPicker: true });
        return;
      }
      tileUnits = withoutCargo;
    }
  }
  // World map: a square of only your troops opens the territory's army instead.
  const ownTroops = tileUnits.filter((unit) => isOwnUnit(unit) && WorldMap.isTroopOnLand(unit, currentGameState));
  if (ownTroops.length > 0 && ownTroops.length === tileUnits.length) {
    selectArmy(currentGameState, WorldMap.getTerritoryAt(currentGameState, row, col), ownTroops[0].owner);
    return;
  }
  focusedTile = { row, col };
  const stackActions = [];
  const pickerUnits = tileUnits.filter(
    (unit) => unit.type !== 'flag_bridge' || unit.owner !== localPlayerNumber || selectionModel.attackableTargetIds.has(unit.id),
  );
  const ownUnits = pickerUnits.filter((unit) => isOwnUnit(unit) && unit.type !== 'flag_bridge' && !unit.dockedOnCarrierId && !unit.transportedByUnitId);
  const airborneAircraft = ownUnits.filter((unit) => unit.isAircraft);
  const surfaceUnits = ownUnits.filter((unit) => !unit.isAircraft);
  const launchableCarriers = tileUnits.filter((unit) => {
    if (!isOwnUnit(unit) || unit.type !== 'carrier') {
      return false;
    }

    const dockedAircraft = getDockedAircraftForCarrier(currentGameState, unit.id).filter(
      (aircraft) => !aircraft.hasActed,
    );
    return dockedAircraft.length > 1;
  });
  const canOfferConvoy =
    canInteract(currentGameState) &&
    currentGameState?.phase === 'action' &&
    ownUnits.length > 1;
  const pickGroup = (unitIds) => {
    selectedUnitId = null;
    selectedConvoyUnitIds = unitIds;
    closeStackPicker();
    renderGame(currentGameState);
  };

  launchableCarriers.forEach((carrier) => {
    const dockedAircraft = getDockedAircraftForCarrier(currentGameState, carrier.id).filter(
      (aircraft) => !aircraft.hasActed,
    );
    stackActions.push(createStackGroupButton({
      label: `Launch all ${dockedAircraft.length} aircraft`,
      detail: `From ${carrier.name ? NavalExtras.formatShipName(carrier) : 'the carrier'}: ${describeStackGroupPace(dockedAircraft)}`,
      onPick: () => pickGroup(dockedAircraft.map((aircraft) => aircraft.id)),
    }));
  });

  if (airborneAircraft.length > 1 && surfaceUnits.length > 0) {
    const someAircraftSpent = airborneAircraft.some((aircraft) => aircraft.hasActed);
    stackActions.push(createStackGroupButton({
      label: `Fly all ${airborneAircraft.length} aircraft`,
      detail: `The ships stay: ${describeStackGroupPace(airborneAircraft)}`,
      reason: someAircraftSpent ? 'One of them has already acted this turn' : '',
      onPick: () => pickGroup(airborneAircraft.map((aircraft) => aircraft.id)),
    }));
  }

  if (canOfferConvoy && typeof currentConfig?.maxUnitsPerTile === 'number') {
    const maxUnitsPerTile = currentConfig?.maxUnitsPerTile;
    const exceedsLimit = surfaceUnits.length > maxUnitsPerTile;
    const someSpent = ownUnits.some((unit) => isUnitFullySpent(unit));
    const hasFlagCarrier = ownUnits.some(
      (unit) => unit.carryingFlagOwner || (hasSealMarker(unit, currentGameState) && unit.type !== 'swcc'),
    );
    let reason = '';
    if (exceedsLimit) {
      reason = `A convoy takes at most ${maxUnitsPerTile} ships or troops (aircraft don't count)`;
    } else if (someSpent) {
      reason = 'One of them has already acted this turn';
    } else if (hasFlagCarrier) {
      reason = 'A ship carrying a flag or SEAL Team moves alone';
    }
    stackActions.push(createStackGroupButton({
      label: `Move all ${ownUnits.length} together`,
      detail: `${describeStackGroup(ownUnits)}: ${describeStackGroupPace(ownUnits)}`,
      reason,
      onPick: () => pickGroup(ownUnits.map((unit) => unit.id)),
    }));
  }

  const square = formatBoardCoordinateLabel(row, col);
  const hasEnemyTarget = pickerUnits.some((unit) => selectionModel.attackableTargetIds.has(unit.id));
  stackPickerSubtitle.textContent = stackActions.length
    ? `${square}: pick one, or move them together.`
    : hasEnemyTarget
      ? `${square}: pick a target.`
      : `${square}: pick one.`;

  const targetedEnemyIds = pruneAutoAttackTargets(currentGameState, localPlayerNumber);
  const buttons = pickerUnits.map((unit) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `picker-unit-button ${getTeamClass(unit.owner)}`;
    const canToggleEnemyTarget =
      !selectionModel.selectedUnit &&
      !selectionModel.selectedConvoyUnits &&
      isEnemyUnitTargetableByPlayer(unit, currentGameState, localPlayerNumber);

    if (selectedUnitId === unit.id) {
      button.classList.add('selected');
    }

    if (selectionModel.attackableTargetIds.has(unit.id)) {
      button.classList.add('attackable');
    }

    if (targetedEnemyIds.has(unit.id)) {
      button.classList.add('auto-attack-targeted');
    }

    const canChooseEnemy = selectionModel.attackableTargetIds.has(unit.id);
    const canChooseOwn = isOwnUnit(unit) && unit.type !== 'flag_bridge';
    button.disabled = !canChooseEnemy && !canChooseOwn && !canToggleEnemyTarget;

    fillStackPickerUnitButton(button, unit, { inReach: canChooseEnemy && !isOwnUnit(unit) });
    button.addEventListener('click', () => {
      // Picking a unit always closes the list; picking an enemy opens the attack card.
      closeStackPicker();
      handleUnitClick(unit, { fromPicker: true });
    });

    return button;
  });

  stackPickerList.replaceChildren(...stackActions, ...buttons);
  stackPickerModal.classList.add('visible');
  stackPickerModal.setAttribute('aria-hidden', 'false');
}

function closeStackPicker() {
  stackPickerModal.classList.remove('visible');
  stackPickerModal.setAttribute('aria-hidden', 'true');
  stackPickerList.replaceChildren();
}

/**
 * The finished board: no more orders, but tapping a unit shows its card (and its reach)
 * so players can look over the final position. Tapping it again puts the card away.
 */
function inspectFinishedBoardUnit(unit) {
  if (!unit) return;
  selectedUnitId = null;
  selectedConvoyUnitIds = null;
  armedAttackTargetId = null;
  threatPreviewUnitId = threatPreviewUnitId === unit.id ? null : unit.id;
  focusedTile = threatPreviewUnitId ? { row: unit.row, col: unit.col } : null;
  renderGame(currentGameState);
}

function handleUnitClick(unit, options = {}) {
  if (currentGameState?.winner && unit) {
    inspectFinishedBoardUnit(unit);
    return;
  }
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  // World map troops act as one army per territory.
  if (isOwnUnit(unit) && currentGameState && WorldMap.isWorldState(currentGameState) && WorldMap.isTroopOnLand(unit, currentGameState)) {
    selectArmy(currentGameState, WorldMap.getTerritoryAt(currentGameState, unit.row, unit.col), unit.owner);
    return;
  }

  if (isOwnUnit(unit)) {
    threatPreviewUnitId = null;
    armedAttackTargetId = null;
    hideCombatPreview();
    clearPendingSpecialWeaponAction();
    selectedConvoyUnitIds = null;
    focusedTile = { row: unit.row, col: unit.col };
    selectedUnitId = selectedUnitId === unit.id ? null : unit.id;
    renderGame(currentGameState);
    return;
  }

  const selectedUnit = getSelectedUnit(currentGameState);
  const selectedConvoyUnits = getSelectedConvoyUnits(currentGameState);
  const selectionModel = getSelectionModel(currentGameState);

  if (!selectedUnit && !selectedConvoyUnits) {
    // Nothing selected: if any of your units can reach this enemy, open the attack
    // card listing all of them. Otherwise show where the enemy can strike next turn.
    // While the training coach asks for the threat zone, the tap shows it (the card would hide it).
    const volleyCandidates = isTutorialThreatStep() ? [] : getVolleyCandidates(currentGameState, unit);
    if (volleyCandidates.length > 0) {
      threatPreviewUnitId = null;
      if (armAttackPreviewIfNeeded(unit, { ...options, forceArm: true })) {
        return;
      }
      fireVolley(unit);
      return;
    }
    threatPreviewUnitId = threatPreviewUnitId === unit.id ? null : unit.id;
    if (toggleAutoAttackTarget(unit)) {
      focusedTile = { row: unit.row, col: unit.col };
    }
    renderGame(currentGameState);
    return;
  }

  if (!selectedUnit && selectedConvoyUnits && selectionModel.attackableTargetIds.has(unit.id)) {
    // Combined attack: every convoy member that can hit this target fires together.
    const attackerIds = getConvoyAttackersForTarget(selectedConvoyUnits, unit, currentGameState).map((attacker) => attacker.id);
    if (attackerIds.length === 0) {
      return;
    }
    if (armAttackPreviewIfNeeded(unit, options)) {
      return;
    }
    fireVolley(unit);
    return;
  }

  // An armed special weapon fires straight at the tapped target, after the lock-on.
  if (selectedUnit && pendingSpecialWeaponAction?.type === 'fire_special' && pendingSpecialWeaponAction.actorId === selectedUnit.id) {
    if (selectionModel.attackableTargetIds.has(unit.id)) {
      runFireControl(unit, () => applyLocalFireSpecial(selectedUnit.id, unit.id));
    } else {
      showToast(`${NavalExtras.getSpecialWeapon(selectedUnit)?.label || 'That weapon'} can't reach that target.`);
    }
    return;
  }

  if (!selectedUnit || !selectionModel.attackableTargetIds.has(unit.id)) {
    if (selectedUnit && getRammersFor(currentGameState, unit).some((rammer) => rammer.id === selectedUnit.id)) {
      if (armedAttackTargetId === unit.id && volleyWeaponMode === 'ram') executeRamFromCard(unit);
      else openRamCard(selectedUnit.id, unit);
      return;
    }
    // Inside your range ring but its radar is silent: say why you can't fire.
    const note = selectedUnit && getRadarReachNote(selectedUnit, unit, currentGameState);
    if (note?.kind === 'silent') {
      showToast(`Silent ship: your guns reach ${note.reach} against it, and it is ${note.distance} away.`);
    }
    return;
  }

  if (armAttackPreviewIfNeeded(unit, options)) {
    return;
  }

  focusedTile = null;
  if (
    pendingSpecialWeaponAction &&
    pendingSpecialWeaponAction.actorId === selectedUnit.id
  ) {
    if (pendingSpecialWeaponAction.type === 'fire_torpedo' || pendingSpecialWeaponAction.type === 'fire_tomahawk') {
      // Fires the selected unit's weapon plus any others left in the salvo.
      fireVolley(unit);
      return;
    }

    if (
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.unit ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.vertical ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.horizontal ||
      pendingSpecialWeaponAction.type === BATTLESHIP_ATTACK_MODES.convoy
    ) {
      const attackMode = pendingSpecialWeaponAction.type;
      clearPendingSpecialWeaponAction();
      if (isLocalMode()) {
        applyLocalAttack({ attackerIds: [selectedUnit.id], targetId: unit.id, attackMode });
      } else {
        ensureSocket().emit('attack', { attackerIds: [selectedUnit.id], targetId: unit.id, attackMode });
      }
      return;
    }
  }

  // Plain attack: the selected unit plus anything else you left in the volley.
  fireVolley(unit);
}

function handleTileClick(row, col) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isPlacingReinforcements(currentGameState) &&
    getLocalReinforcementCells(currentGameState).some((cell) => cell.row === row && cell.col === col)) {
    placeReinforcementAt(row, col);
    return;
  }

  if (pendingBuildPlacementUnitType === 'marine' && currentGameState.phase === 'build') {
    const yard = getBuildAnchorForPlayer(localPlayerNumber);
    const onYard = yard && yard.row === row && yard.col === col;
    if (onYard || getWorldMarineDropCells(currentGameState).some((cell) => cell.row === row && cell.col === col)) {
      pendingBuildPlacementUnitType = null;
      if (isLocalMode()) {
        applyLocalBuildUnit('marine', row, col);
      } else {
        ensureSocket().emit('build_unit', { unitType: 'marine', atRow: row, atCol: col });
      }
      return;
    }
  }

  const fortifyGroup = getSelectedFortifyGroup(currentGameState);
  if (fortifyGroup) {
    if (WorldMap.getFortifyCells(fortifyGroup, currentGameState, areOwnersAllied).some((cell) => cell.row === row && cell.col === col)) {
      fortifyTroopsTo(fortifyGroup, row, col);
    }
    return;
  }

  if (
    pendingBuildPlacementUnitType === 'marine_raider' &&
    currentGameState.phase === 'build' &&
    getMarineRaiderDeploymentTiles(currentGameState, localPlayerNumber).some((tile) => tile.row === row && tile.col === col)
  ) {
    if (isLocalMode()) {
      applyLocalBuildUnit('marine_raider', row, col);
    } else {
      pendingBuildPlacementUnitType = null;
      ensureSocket().emit('build_unit', { unitType: 'marine_raider', atRow: row, atCol: col });
    }
    return;
  }

  // In fog a lit drop square can hold an enemy the side couldn't see: the drop is refused, as a move into one is.
  if (
    pendingBuildPlacementUnitType === 'marine_raider' &&
    currentGameState.phase === 'build' &&
    getMarineRaiderDeploymentTiles(currentGameState, localPlayerNumber, true).some((tile) => tile.row === row && tile.col === col)
  ) {
    showToast('Raiders can\'t drop there.');
    return;
  }

  const selectedUnit = getSelectedUnit(currentGameState);
  const selectionModel = getSelectionModel(currentGameState);

  if (
    selectedUnit &&
    pendingSpecialWeaponAction &&
    pendingSpecialWeaponAction.actorId === selectedUnit.id &&
    pendingSpecialWeaponAction.type === 'place_mine' &&
    selectionModel.specialActionTileKeys.has(getTileKey(row, col))
  ) {
    focusedTile = null;
    clearPendingSpecialWeaponAction();
    if (isLocalMode()) {
      applyLocalPlaceMine(selectedUnit.id, row, col);
    } else {
      ensureSocket().emit('place_mine', { attackerId: selectedUnit.id, row, col });
    }
    return;
  }

  const selectedConvoyUnits = getSelectedConvoyUnits(currentGameState);
  const selectedMover = selectedConvoyUnits ?? selectedUnit;
  if (!selectedMover) {
    return;
  }

  if (!selectionModel.validMoveKeys.has(getTileKey(row, col))) {
    return;
  }

  focusedTile = null;
  const resolvedDestination = getResolvedMoveDestination(selectedMover, currentGameState, row, col);
  const moverOrigin = Array.isArray(selectedMover) ? selectedMover[0] : selectedMover;
  if (resolvedDestination.row === moverOrigin.row && resolvedDestination.col === moverOrigin.col) {
    // Cut short before the first square it could stop on: it stays put and can still move.
    showToast('That way is blocked, with nowhere on it to stop. Pick another square.');
    return;
  }
  const payload = Array.isArray(selectedMover)
    ? { unitIds: selectedMover.map((unit) => unit.id), toRow: resolvedDestination.row, toCol: resolvedDestination.col }
    : { unitId: selectedMover.id, toRow: resolvedDestination.row, toCol: resolvedDestination.col };

  if (isLocalMode()) {
    applyLocalMove(payload);
    if (!Array.isArray(selectedMover) && selectedMover.type === 'drone' && resolvedDestination.interrupted) {
      showToast('Drone stopped after revealing an enemy contact.');
    }
    return;
  }

  ensureSocket().emit('move_unit', payload);
  if (!Array.isArray(selectedMover) && selectedMover.type === 'drone' && resolvedDestination.interrupted) {
    showToast('Drone stopped after revealing an enemy contact.');
  }
}

/* A tap on a frozen field (Arctic Pass) with nothing selected used to do nothing at all:
 * say what it is, in the engine's own terms (14-local-engine.js refuses captures and builds). */
function explainTerrainTap(row, col) {
  const state = currentGameState;
  const island = state?.islands?.find((entry) => entry.row === row && entry.col === col);
  if (!island?.isFrozen || isArcticHillIsland(state, island)) return;
  if (getSelectedUnit(state) || getSelectedConvoyUnits(state)) return;
  if (state.units.some((unit) => unit.row === row && unit.col === col && unit.hp > 0)) return;
  showToast('Frozen field: ice-bound land. It can\'t be captured, and docks and towers can\'t be built on it.');
}

function buildUnit(unitType) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (unitType === 'marine_raider') {
    if (pendingBuildPlacementUnitType === 'marine_raider') {
      pendingBuildPlacementUnitType = null;
      clearSelectionState();
      renderGame(currentGameState);
      return;
    }

    if (isLocalMode()) {
      applyLocalBuildUnit(unitType);
    } else {
      clearSelectionState();
      pendingBuildPlacementUnitType = 'marine_raider';
      renderGame(currentGameState);
      showToast('Choose any land or coastal water tile that is not occupied by enemies and not within 2 tiles of an enemy shipyard.');
    }
    return;
  }

  // World map: a Marine can be raised on any territory you hold, or at the shipyard.
  if (unitType === 'marine' && getWorldMarineDropCells(currentGameState).length > 0) {
    if (pendingBuildPlacementUnitType === 'marine') {
      pendingBuildPlacementUnitType = null;
      clearSelectionState();
    } else {
      clearSelectionState();
      pendingBuildPlacementUnitType = 'marine';
      showToast('Tap a gold square on land you hold, or your shipyard.');
    }
    renderGame(currentGameState);
    return;
  }

  pendingBuildPlacementUnitType = null;
  const shipyard = getBuildAnchorForPlayer(localPlayerNumber);
  if (!shipyard) {
    showToast('Shipyard not found for your player.');
    return;
  }

  if (isLocalMode()) {
    applyLocalBuildUnit(unitType);
    return;
  }

  ensureSocket().emit('build_unit', { unitType, atRow: shipyard.row, atCol: shipyard.col });
}

function buyTorpedo(unitId) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuyTorpedo(unitId);
    return;
  }

  ensureSocket().emit('buy_torpedo', { unitId });
}

function buyTomahawk(unitId) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuyTomahawk(unitId);
    return;
  }

  ensureSocket().emit('buy_tomahawk', { unitId });
}

function buyMine(unitId) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuyMine(unitId);
    return;
  }

  ensureSocket().emit('buy_mine', { unitId });
}

function buyFlare(unitId) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuyFlare(unitId);
    return;
  }

  ensureSocket().emit('buy_flare', { unitId });
}

function buyAdmiral(unitId) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuyAdmiral(unitId);
    return;
  }

  ensureSocket().emit('buy_admiral', { unitId });
}

function buildStructure(structureType, islandRow, islandCol) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalBuildStructure(structureType, islandRow, islandCol);
    return;
  }

  ensureSocket().emit('build_structure', { structureType, islandRow, islandCol });
}

function repairCarrier() {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalRepairCarrier();
    return;
  }

  ensureSocket().emit('repair_carrier');
}

function captureSelectedIsland(islandRow, islandCol) {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalCaptureIsland(islandRow, islandCol);
    return;
  }

  ensureSocket().emit('capture_island', { islandRow, islandCol });
}

function tryKeyboardCapture() {
  if (!currentGameState || document.body.dataset.screen !== 'game') {
    return false;
  }

  if (!canInteract(currentGameState) || !['action', 'build'].includes(currentGameState.phase)) {
    showToast('Your assault ship builds harbors during your turn.');
    return true;
  }

  const selectedUnit = getSelectedUnit(currentGameState);
  const capturableIslands = getCapturableIslandsForUnit(selectedUnit, currentGameState);
  if (capturableIslands.length === 0) {
    showToast('Select an amphibious unit next to an island you can capture.');
    return true;
  }

  const island = capturableIslands[0];
  captureSelectedIsland(island.row, island.col);
  return true;
}

function endTurn() {
  if (!currentGameState || !canInteract(currentGameState)) {
    return;
  }

  if (isLocalMode()) {
    applyLocalEndTurn();
    return;
  }

  ensureSocket().emit(currentGameState.phase === 'build' ? 'end_turn' : 'end_phase');
}

function syncPhaseBadges(state) {
  const seated = getPlayerNumbersFromState(state);
  Object.entries(playerBankViews).forEach(([playerKey, view]) => {
    const playerNumber = Number(playerKey);
    const isVisible = seated.includes(playerNumber);
    view.card?.closest('.bank-slot')?.classList.toggle('hidden', !isVisible);
    // A finished battle has no one acting: the last mover's card and phase chip stay dark.
    const isActive = state.activePlayer === playerNumber && !state.winner;
    view.action?.classList.toggle('current', isVisible && isActive && state.phase === 'action');
    view.build?.classList.toggle('current', isVisible && isActive && state.phase === 'build');
    syncFleetResultChip(state, playerNumber, view, isVisible);
  });
}

/**
 * Finished board: the phase lights give way to a "Winner" plate on the winning fleet (and its
 * allies), so the cards say how the battle ended (they read as if play had only paused).
 */
function syncFleetResultChip(state, playerNumber, view, isVisible) {
  const row = view.action?.closest('.bank-phase-row');
  if (!row) return;
  const won = Boolean(isVisible && state.winner && (state.winner === playerNumber || areOwnersAllied(state, state.winner, playerNumber)));
  row.classList.toggle('fleet-finished', Boolean(isVisible && state.winner));
  view.card?.classList.toggle('fleet-won', won);
  let chip = row.querySelector('.fleet-result-chip');
  if (won && !chip) {
    chip = document.createElement('span');
    chip.className = 'phase-chip fleet-result-chip';
    chip.textContent = 'Winner';
    row.prepend(chip);
  } else if (!won && chip) {
    chip.remove();
  }
}

/* The build menu can fold down to its header so you can see your shipyard while
 * choosing. It opens again at the start of each build phase. */
let buildPanelCollapsed = false;
let buildPanelPhaseKey = '';

function setBuildPanelCollapsed(collapsed) {
  buildPanelCollapsed = Boolean(collapsed);
  const panel = document.getElementById('build-units-panel');
  const toggle = document.getElementById('build-panel-toggle');
  if (panel) panel.classList.toggle('build-collapsed', buildPanelCollapsed);
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(!buildPanelCollapsed));
    toggle.textContent = buildPanelCollapsed ? 'Show' : 'Hide';
    toggle.setAttribute('aria-label', buildPanelCollapsed ? 'Show build menu' : 'Hide build menu');
  }
}

function syncBuildPanelCollapse(state, bank) {
  const key = `${state.turn || 1}|${state.activePlayer}|${state.phase}`;
  if (key !== buildPanelPhaseKey) {
    buildPanelPhaseKey = key;
    if (state.phase === 'build') buildPanelCollapsed = false;
  }
  const bankLabel = document.getElementById('build-panel-bank');
  if (bankLabel) bankLabel.textContent = `${bank} to spend`;
  setBuildPanelCollapsed(buildPanelCollapsed);
}

document.getElementById('build-panel-toggle')?.addEventListener('click', () => {
  setBuildPanelCollapsed(!buildPanelCollapsed);
  syncBuildPanelJump();
  // Phones: the board re-centres (or rises above the menu) and the coach card refits.
  if (typeof syncBoardFit === 'function') syncBoardFit();
});

function renderBuildButtons(state) {
  const interactionEnabled = canInteract(state);
  const inBuildPhase = state.phase === 'build';
  const choosingMarineRaiderLanding = pendingBuildPlacementUnitType === 'marine_raider' || pendingBuildPlacementUnitType === 'marine';
  const activeMarineRaider = getActiveMarineRaiderBuildUnit(state);
  const marineRaiderDeploymentActive = choosingMarineRaiderLanding || Boolean(activeMarineRaider);
  const shipyard = getBuildAnchorForPlayer(localPlayerNumber);
  const bank = localPlayerNumber ? state.players[localPlayerNumber].bank : 0;
  const repairCost = currentConfig?.repairCostPerHp ?? 2;
  const repairYard = getCarrierRepairShipyard(state, localPlayerNumber);
  const repairableCarrier = repairYard
    ? state.units.find(
        (unit) =>
          unit.owner === localPlayerNumber &&
          unit.type === 'carrier' &&
          unit.row === repairYard.row &&
          unit.col === repairYard.col &&
          unit.hp < unit.maxHp,
      )
    : null;

  const buildableUnitTypes = currentUnitRules
    ? Object.keys(currentUnitRules)
      .filter((unitType) => unitType !== 'tower' && unitType !== 'dock' && unitType !== 'pirate' && unitType !== 'iceberg' && unitType !== 'mine' && unitType !== 'flag_bridge')
      .sort((a, b) => {
        // Infantry first, then aircraft, then ships; cheapest first inside each group.
        const groupDelta = getBuildMenuGroup(a).order - getBuildMenuGroup(b).order;
        if (groupDelta !== 0) {
          return groupDelta;
        }
        const costDelta = (currentUnitRules[a]?.cost ?? 0) - (currentUnitRules[b]?.cost ?? 0);
        if (costDelta !== 0) {
          return costDelta;
        }
        return (UNIT_LABELS[a] || a).localeCompare(UNIT_LABELS[b] || b);
      })
    : [];
  const shipsAtShipyard = shipyard && localPlayerNumber
    ? countFriendlyShipsAtShipyard(state, localPlayerNumber, shipyard.row, shipyard.col)
    : 0;

  const unitButtons = buildableUnitTypes.map((unitType) => {
    const button = document.createElement('button');
    const cost = currentUnitRules[unitType].cost;
    const blockedByShipyardCapacity =
      isShipyardShipCapacityUnitType(unitType) &&
      shipsAtShipyard + getShipyardShipBuildCount(unitType) > 3;
    button.type = 'button';
    button.disabled = !interactionEnabled || !inBuildPhase || !shipyard || bank < cost || blockedByShipyardCapacity;
    button.dataset.sortCost = String(cost);
    button.dataset.sortLabel = UNIT_LABELS[unitType] || unitType;

    fillBuildUnitKey(button, unitType, { cost, bank, yardFull: blockedByShipyardCapacity, ownerNumber: localPlayerNumber });

    button.addEventListener('click', () => {
      buildUnit(unitType);
    });
    return button;
  });

  // A small heading before each group: Infantry, Aircraft, Ships.
  const groupedButtons = [];
  let lastGroup = null;
  buildableUnitTypes.forEach((unitType, index) => {
    const group = getBuildMenuGroup(unitType);
    if (group.label !== lastGroup) {
      groupedButtons.push(createBuildGroupHeading(group.label));
      lastGroup = group.label;
    }
    groupedButtons.push(unitButtons[index]);
  });
  buildUnitList.replaceChildren(...groupedButtons);

  const ownedIslands = state.islands.filter(
    (island) =>
      island.owner === localPlayerNumber &&
      !island.isRocky &&
      !island.isHarborTown &&
      !(island.isFrozen && !isArcticHillIsland(state, island)),
  );
  // Weapons and repairs for ships at the shipyard, then works on your islands.
  const refitButtons = [];
  const worksButtons = [];
  const canSpend = interactionEnabled && inBuildPhase;
  const unitName = (unit) => UNIT_LABELS[unit.type] || unit.type;
  const addKey = (list, { cost, sortLabel, onClick, blocked = false, ...key }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = !canSpend || bank < cost || blocked;
    button.dataset.sortCost = String(cost);
    button.dataset.sortLabel = sortLabel;
    fillBuildExtraKey(button, { ...key, cost, bank });
    button.addEventListener('click', onClick);
    list.push(button);
    return button;
  };
  const weaponIcon = (key, fallback, alt) => createSpecialWeaponButtonIcon(SPECIAL_WEAPON_ICON_PATHS[key], fallback, alt);
  const unitIcon = (type, alt) => createUnitIcon({ type, owner: localPlayerNumber || 1, size: 'small', alt });
  const atShipyard = (unit) => Boolean(shipyard) && unit.owner === localPlayerNumber && unit.row === shipyard.row && unit.col === shipyard.col;
  const isTorpedoHull = (unit) => ['destroyer', 'submarine', 'frigate', 'battleship'].includes(unit.type);
  // One key per kind of ship, not one per ship: everything at the yard shares a square, so
  // "Flares: F/A-18 Super Hornet 1 / 2 / 3" named planes nobody could tell apart on the board.
  // Ships that differ (HP, what they already carry) keep keys of their own.
  const upgradeGroups = (units) => {
    const groups = new Map();
    units.forEach((unit) => {
      const kit = [unit.hp, unit.maxHp, unit.torpedoLoaded, unit.mineLoaded, unit.flareLoaded, unit.admiralLoaded,
        unit.tomahawkCharges || 0, unit.specialCharges || 0].join('|');
      const key = `${unit.type}|${kit}`;
      if (!groups.has(key)) groups.set(key, { unit, count: 0 });
      groups.get(key).count += 1;
    });
    const list = [...groups.values()];
    return list.map((group) => {
      const name = unitName(group.unit);
      const split = list.filter((other) => other.unit.type === group.unit.type).length > 1;
      const hp = split ? ` · HP ${group.unit.hp}/${group.unit.maxHp}` : '';
      return {
        ...group,
        target: `${name}${group.count > 1 ? ` ×${group.count}` : ''}${hp}`,
        spokenTarget: `${name}${group.count > 1 ? ` (one of ${group.count})` : ''}${hp ? `, HP ${group.unit.hp} of ${group.unit.maxHp}` : ''}`,
      };
    });
  };

  if (repairableCarrier) {
    const repaired = Boolean(repairableCarrier.repairedThisTurn);
    addKey(refitButtons, {
      cost: repairCost,
      sortLabel: 'Repair Carrier',
      blocked: repaired,
      blockedReason: repaired ? 'Already repaired this turn' : '',
      icon: unitIcon('carrier', ''),
      name: 'Repair carrier',
      target: `HP ${repairableCarrier.hp} / ${repairableCarrier.maxHp}`,
      effect: '+1 HP at the shipyard',
      onClick: () => repairCarrier(),
    });
  }

  upgradeGroups(state.units.filter((unit) => atShipyard(unit) && isTorpedoHull(unit) && !unit.torpedoLoaded))
    .forEach(({ unit, target, spokenTarget }) => {
      const button = addKey(refitButtons, {
        cost: 2,
        sortLabel: `Load Torpedo on ${target}`,
        icon: weaponIcon('torpedo', 'T', ''),
        name: 'Torpedo',
        target,
        spokenTarget,
        effect: 'One-use 2-damage shot, any direction',
        onClick: () => buyTorpedo(unit.id),
      });
      // Weapons the ship already carries, so you can see what you'd be adding to.
      const carried = createWeaponMarkerIcons(unit, 'normal');
      if (carried) button.querySelector('.build-key-target')?.append(carried);
    });

  // Special-weapon reloads: cruisers, F-22s, F-35s and B-2s at the shipyard.
  upgradeGroups(state.units.filter((unit) => {
    const weapon = NavalExtras.getSpecialWeapon(unit);
    return weapon && atShipyard(unit) && (unit.specialCharges || 0) < weapon.charges;
  })).forEach(({ unit, target, spokenTarget }) => {
    const weapon = NavalExtras.getSpecialWeapon(unit);
    addKey(refitButtons, {
      cost: weapon.reloadCost,
      sortLabel: `Reload ${weapon.label} ${target}`,
      icon: unitIcon(unit.type, ''),
      name: `Reload ${weapon.label}`,
      target,
      spokenTarget,
      effect: weapon.summary,
      onClick: () => applyLocalBuySpecial(unit.id),
    });
  });

  upgradeGroups(state.units.filter((unit) => atShipyard(unit) && isTorpedoHull(unit) &&
    (unit.tomahawkCharges || 0) < (unit.type === 'battleship' ? 2 : 1)))
    .forEach(({ unit, target, spokenTarget }) => {
      addKey(refitButtons, {
        cost: 5,
        sortLabel: `Load Tomahawk on ${target}`,
        icon: weaponIcon('tomahawk', 'M', ''),
        name: 'Tomahawk',
        target,
        spokenTarget,
        effect: unit.type === 'battleship'
          ? `Reload: ${unit.tomahawkCharges || 0} of 2 aboard`
          : 'One-use 2-damage long-range strike',
        onClick: () => buyTomahawk(unit.id),
      });
    });

  upgradeGroups(state.units.filter((unit) => atShipyard(unit) && isTorpedoHull(unit) && !unit.mineLoaded))
    .forEach(({ unit, target, spokenTarget }) => {
      addKey(refitButtons, {
        cost: 3,
        sortLabel: `Load Mine on ${target}`,
        icon: weaponIcon('mine', 'N', ''),
        name: 'Mine',
        target,
        spokenTarget,
        effect: 'One-use mine beside the ship, 3 instant damage',
        onClick: () => buyMine(unit.id),
      });
    });

  upgradeGroups(state.units.filter((unit) => atShipyard(unit) && unit.isAircraft && !unit.flareLoaded))
    .forEach(({ unit, target, spokenTarget }) => {
      addKey(refitButtons, {
        cost: 2,
        sortLabel: `Load Flares on ${target}`,
        icon: weaponIcon('flare', 'F', ''),
        name: 'Flares',
        target,
        spokenTarget,
        effect: 'Saves the aircraft from one killing hit',
        onClick: () => buyFlare(unit.id),
      });
    });

  upgradeGroups(state.units.filter((unit) => atShipyard(unit) &&
    (unit.type === 'carrier' || unit.type === 'battleship') && !unit.admiralLoaded))
    .forEach(({ unit, target, spokenTarget }) => {
      addKey(refitButtons, {
        cost: 9,
        sortLabel: `Load Admiral on ${target}`,
        icon: createSpecialWeaponButtonIcon(ADMIRAL_ICON_PATH, 'A', ''),
        name: 'Admiral',
        target,
        spokenTarget,
        effect: 'Flagship upgrade',
        onClick: () => buyAdmiral(unit.id),
      });
    });

  ownedIslands.forEach((island) => {
    const islandLabel = island.territoryName || formatBoardCoordinateLabel(island.row, island.col);
    // An island your Marines took by landing: its keys show only while they are still on it.
    if (NavalExtras.islandNeedsMarinesToBuild(state, island, localPlayerNumber)) return;
    if (!island.hasDock) {
      addKey(worksButtons, {
        cost: 2,
        sortLabel: `Dock ${islandLabel}`,
        icon: unitIcon('dock', ''),
        name: 'Dock',
        target: islandLabel,
        effect: 'A harbor: the island pays its number every turn',
        onClick: () => buildStructure('dock', island.row, island.col),
      });
    }
    if (!island.hasTower) {
      addKey(worksButtons, {
        cost: 3,
        sortLabel: `Tower ${islandLabel}`,
        icon: unitIcon('tower', ''),
        name: 'Tower',
        target: islandLabel,
        onClick: () => buildStructure('tower', island.row, island.col),
      });
    }
  });

  // Harbors your assault ships can build: any island beside one of them that you
  // don't hold yet (the same action as "Build harbor" on the ship in the action phase).
  const harborSites = new Map();
  state.units
    .filter((unit) => unit.type === 'amphibious' && unit.owner === localPlayerNumber && unit.hp > 0)
    .forEach((unit) => {
      getCapturableIslandsForUnit(unit, state).forEach((island) => harborSites.set(`${island.row},${island.col}`, island));
    });
  harborSites.forEach((island) => {
    const islandLabel = island.territoryName || formatBoardCoordinateLabel(island.row, island.col);
    addKey(worksButtons, {
      cost: 2,
      sortLabel: `Harbor ${islandLabel}`,
      icon: unitIcon('amphibious', ''),
      name: 'Harbor',
      target: islandLabel,
      effect: 'Built by your assault ship; claims the island',
      onClick: () => captureSelectedIsland(island.row, island.col),
    });
  });

  const byCostThenName = (a, b) => (Number(a.dataset.sortCost || '0') - Number(b.dataset.sortCost || '0'))
    || (a.dataset.sortLabel || '').localeCompare(b.dataset.sortLabel || '');
  refitButtons.sort(byCostThenName);
  worksButtons.sort(byCostThenName);
  // Four "Flares" keys don't each need the same sentence: only the first of a kind says
  // what it does (every key still speaks it and shows it on hover).
  const explained = new Set();
  [...refitButtons, ...worksButtons].forEach((button) => {
    const kind = button.querySelector('.build-key-name')?.textContent;
    const effect = button.querySelector('.build-key-stats');
    if (effect && explained.has(kind)) effect.closest('.build-key-meta').remove();
    explained.add(kind);
  });
  const structureButtons = [...refitButtons, ...worksButtons];
  if (structureButtons.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Nothing to refit or build on your islands right now.';
    buildStructureList.replaceChildren(empty);
  } else {
    buildStructureList.replaceChildren(
      ...(refitButtons.length ? [createBuildGroupHeading('Weapons and repairs'), ...refitButtons] : []),
      ...(worksButtons.length ? [createBuildGroupHeading('Island works'), ...worksButtons] : []),
    );
  }

  const hasAnyBuildOptions = unitButtons.length > 0 || structureButtons.length > 0;
  buildUnitsPanel.classList.toggle(
    'hidden',
    !interactionEnabled || !inBuildPhase || !hasAnyBuildOptions || marineRaiderDeploymentActive || isRegrouping(state),
  );
  syncBuildPanelCollapse(state, bank);
  syncBuildPanelJump();

  marineRaiderDeploymentPanel.classList.toggle(
    'hidden',
    !interactionEnabled || !inBuildPhase || !marineRaiderDeploymentActive,
  );

  const placingPlainMarine = pendingBuildPlacementUnitType === 'marine';
  const deploymentTitle = marineRaiderDeploymentPanel.querySelector('.section-label');
  if (deploymentTitle) deploymentTitle.textContent = placingPlainMarine ? 'Raise Marines' : 'Marine Raider Deployment';
  cancelMarineRaiderButton.textContent = placingPlainMarine ? 'Cancel' : 'Cancel Marine Raiders';
  if (placingPlainMarine) {
    marineRaiderDeploymentStatus.textContent = 'Tap a gold square on a territory you hold, or your shipyard, to raise the Marines there.';
    cancelMarineRaiderButton.classList.remove('hidden');
  } else if (choosingMarineRaiderLanding) {
    marineRaiderDeploymentStatus.textContent =
      'Choose a highlighted land or coastal-water tile. You will not be charged until the Raiders land.';
    cancelMarineRaiderButton.classList.remove('hidden');
  } else if (activeMarineRaider) {
    const remainingActions = [];
    if (!activeMarineRaider.attackedThisTurn) {
      remainingActions.push('attack');
    }
    if (!activeMarineRaider.movedThisTurn) {
      remainingActions.push('move');
    }
    marineRaiderDeploymentStatus.textContent =
      `Marine Raiders deployed. Complete their ${remainingActions.join(' and ')} before returning to the unit store.`;
    cancelMarineRaiderButton.classList.add('hidden');
  } else {
    marineRaiderDeploymentStatus.textContent = '';
    cancelMarineRaiderButton.classList.add('hidden');
  }
}


/** Which buy-menu group a unit belongs to: infantry, then aircraft, then ships. */
function getBuildMenuGroup(unitType) {
  if (['marine', 'marine_raider', 'seal'].includes(unitType)) return { order: 0, label: 'Infantry' };
  if (currentUnitRules?.[unitType]?.isAircraft) return { order: 1, label: 'Aircraft' };
  return { order: 2, label: 'Ships' };
}
