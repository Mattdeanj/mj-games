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
    getMarineRaiderDeploymentTiles(state, localPlayerNumber).forEach((target) => {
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
    return unit.attackedThisTurn ? 'Embarked' : 'Attack';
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
      return hasMoveLeft ? 'Move' : 'Acted';
    }
    if (actionsUsed >= getAircraftAttackLimit(unit)) {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Move' : 'Acted';
    }
    if (unit.type === 'stealth_bomber' && actionsUsed === 1 && unit.aircraftActionStage === 'attacked') {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Move' : 'Acted';
    }
    if (actionsUsed === 1) {
      return 'Action 2';
    }
    if (unit.aircraftActionStage === 'moved') {
      return 'Attack';
    }
  }

  if (canUnitSplitMove(unit)) {
    if (unit.aircraftActionStage === 'attacked') {
      return typeof unit.remainingMove === 'number' && unit.remainingMove > 0 ? 'Move' : 'Acted';
    }
    if (unit.aircraftActionStage === 'moved') {
      return 'Attack';
    }
  }

  if (!unit.isAircraft && unit.movedThisTurn && !unit.attackedThisTurn) {
    return 'Attack';
  }

  if (!unit.isAircraft && unit.attackedThisTurn && !unit.movedThisTurn) {
    return 'Move';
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
  stackPickerSubtitle.textContent = `${formatBoardCoordinateLabel(row, col)}: pick a unit, or move them together.`;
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

  launchableCarriers.forEach((carrier) => {
    const dockedAircraft = getDockedAircraftForCarrier(currentGameState, carrier.id).filter(
      (aircraft) => !aircraft.hasActed,
    );
    const launchButton = document.createElement('button');
    launchButton.type = 'button';
    launchButton.className = 'secondary-button';
    launchButton.textContent = `Launch All Aircraft (${dockedAircraft.length})`;
    launchButton.addEventListener('click', () => {
      selectedUnitId = null;
      selectedConvoyUnitIds = dockedAircraft.map((aircraft) => aircraft.id);
      closeStackPicker();
      renderGame(currentGameState);
    });
    stackActions.push(launchButton);
  });

  if (airborneAircraft.length > 1 && surfaceUnits.length > 0) {
    const moveAircraftButton = document.createElement('button');
    moveAircraftButton.type = 'button';
    moveAircraftButton.className = 'secondary-button';
    moveAircraftButton.textContent = `Move All Aircraft (${airborneAircraft.length})`;
    const someAircraftSpent = airborneAircraft.some((aircraft) => aircraft.hasActed);
    moveAircraftButton.disabled = someAircraftSpent;
    if (someAircraftSpent) {
      moveAircraftButton.title = 'All airborne aircraft must still be able to move.';
    }
    moveAircraftButton.addEventListener('click', () => {
      if (moveAircraftButton.disabled) {
        return;
      }
      selectedUnitId = null;
      selectedConvoyUnitIds = airborneAircraft.map((aircraft) => aircraft.id);
      closeStackPicker();
      renderGame(currentGameState);
    });
    stackActions.push(moveAircraftButton);
  }

  if (canOfferConvoy && typeof currentConfig?.maxUnitsPerTile === 'number') {
    const maxUnitsPerTile = currentConfig?.maxUnitsPerTile;
    const convoyButton = document.createElement('button');
    convoyButton.type = 'button';
    convoyButton.className = 'secondary-button';
    convoyButton.textContent = `Move as Convoy (${surfaceUnits.length} surface + ${airborneAircraft.length} air)`;
    const exceedsLimit = surfaceUnits.length > maxUnitsPerTile;
    const someSpent = ownUnits.some((unit) => isUnitFullySpent(unit));
    const hasFlagCarrier = ownUnits.some(
      (unit) => unit.carryingFlagOwner || (hasSealMarker(unit, currentGameState) && unit.type !== 'swcc'),
    );
    convoyButton.disabled = exceedsLimit || someSpent || hasFlagCarrier;
    if (exceedsLimit) {
      convoyButton.title = `Convoys can include at most ${maxUnitsPerTile} ships or infantry. Aircraft do not count toward this limit.`;
    } else if (someSpent) {
      convoyButton.title = 'All convoy units must still be able to move.';
    } else if (hasFlagCarrier) {
      convoyButton.title = 'Units carrying a flag or SEAL Team must move alone.';
    }
    convoyButton.addEventListener('click', () => {
      if (convoyButton.disabled) {
        return;
      }

      selectedUnitId = null;
      selectedConvoyUnitIds = ownUnits.map((unit) => unit.id);
      closeStackPicker();
      renderGame(currentGameState);
    });
    stackActions.push(convoyButton);
  }

  const buttons = pickerUnits.map((unit) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `picker-unit-button ${getTeamClass(unit.owner)}`;
    const targetedEnemyIds = pruneAutoAttackTargets(currentGameState, localPlayerNumber);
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

    // Create icon + text layout
    const iconWrap = document.createElement('div');
    iconWrap.style.display = 'flex';
    iconWrap.style.alignItems = 'center';
    iconWrap.style.gap = '10px';
    iconWrap.style.width = '100%';

    const unitIcon = createUnitIcon({
      type: unit.type,
      owner: unit.owner,
      size: 'small',
      alt: `${UNIT_LABELS[unit.type] || unit.type}`
    });
    const veteranClass = getVeteranIconClass(unit).trim();
    if (veteranClass) unitIcon.classList.add(...veteranClass.split(' '));
    const pickerWeaponIcons = createWeaponMarkerIcons(unit, 'normal');
    if (pickerWeaponIcons) {
      pickerWeaponIcons.style.marginLeft = '6px';
      pickerWeaponIcons.style.flexShrink = '0';
    }

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `${UNIT_LABELS[unit.type] || unit.type}${unit.name ? ` · ${NavalExtras.formatShipName(unit)}` : ''}${unit.kills ? ` ${unit.kills > 5 ? `★×${unit.kills}` : '★'.repeat(unit.kills)}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = shouldShowUnitHp(unit)
      ? `HP ${unit.hp}/${unit.maxHp} • ${getUnitStatusLabel(unit)}`
      : getUnitStatusLabel(unit);

    textWrap.append(primaryText, secondaryText);
    iconWrap.append(unitIcon);
    if (pickerWeaponIcons) {
      iconWrap.append(pickerWeaponIcons);
    }
    iconWrap.append(textWrap);
    button.append(iconWrap);

    button.title = shouldShowUnitHp(unit)
      ? `${UNIT_LABELS[unit.type] || unit.type} • HP ${unit.hp}/${unit.maxHp} • ${getUnitStatusLabel(unit)}`
      : `${UNIT_LABELS[unit.type] || unit.type} • ${getUnitStatusLabel(unit)}`;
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

function handleUnitClick(unit, options = {}) {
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
    const volleyCandidates = getVolleyCandidates(currentGameState, unit);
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
  Object.entries(playerBankViews).forEach(([playerKey, view]) => {
    const playerNumber = Number(playerKey);
    const isVisible = Boolean(state.players?.[playerNumber]);
    view.card?.closest('.bank-slot')?.classList.toggle('hidden', !isVisible);
    const isActive = state.activePlayer === playerNumber;
    view.action?.classList.toggle('current', isVisible && isActive && state.phase === 'action');
    view.build?.classList.toggle('current', isVisible && isActive && state.phase === 'build');
  });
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
  const repairableCarrier = shipyard
    ? state.units.find(
        (unit) =>
          unit.owner === localPlayerNumber &&
          unit.type === 'carrier' &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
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

    button.style.display = 'flex';
    button.style.alignItems = 'center';
    button.style.gap = '10px';
    button.style.textAlign = 'left';

    const unitIcon = createUnitIcon({
      type: unitType,
      owner: localPlayerNumber || 1,
      size: 'small',
      alt: `${UNIT_LABELS[unitType] || unitType}`
    });

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `${UNIT_LABELS[unitType] || unitType}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = blockedByShipyardCapacity ? `Cost: ${cost} (yard full)` : `Cost: ${cost}`;

    textWrap.append(primaryText, secondaryText);
    button.append(unitIcon, textWrap);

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
      const heading = document.createElement('div');
      heading.className = 'build-group-heading';
      heading.textContent = group.label;
      groupedButtons.push(heading);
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
  const structureButtons = [];

  if (repairableCarrier) {
    const repairButton = document.createElement('button');
    repairButton.type = 'button';
    repairButton.disabled =
      !interactionEnabled ||
      !inBuildPhase ||
      bank < repairCost ||
      Boolean(repairableCarrier.repairedThisTurn);
    repairButton.dataset.sortCost = String(repairCost);
    repairButton.dataset.sortLabel = 'Repair Carrier';

    repairButton.style.display = 'flex';
    repairButton.style.alignItems = 'center';
    repairButton.style.gap = '10px';
    repairButton.style.textAlign = 'left';

    const carrierIcon = createUnitIcon({
      type: 'carrier',
      owner: localPlayerNumber || 1,
      size: 'small',
      alt: 'Carrier',
    });

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Repair Carrier (${repairableCarrier.hp}/${repairableCarrier.maxHp})`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = repairableCarrier.repairedThisTurn
      ? 'Already repaired this turn'
      : `Cost: ${repairCost} for +1 HP at shipyard`;

    textWrap.append(primaryText, secondaryText);
    repairButton.append(carrierIcon, textWrap);
    repairButton.addEventListener('click', () => {
      repairCarrier();
    });
    structureButtons.push(repairButton);
  }

  const torpedoEligibleUnits = shipyard
    ? state.units.filter(
        (unit) =>
          unit.owner === localPlayerNumber &&
          (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.torpedoLoaded,
      )
    : [];

  torpedoEligibleUnits.forEach((unit, index) => {
    const torpedoButton = document.createElement('button');
    torpedoButton.type = 'button';
    torpedoButton.disabled = !interactionEnabled || !inBuildPhase || bank < 2;
    torpedoButton.dataset.sortCost = '2';
    torpedoButton.dataset.sortLabel = `Load Torpedo on ${UNIT_LABELS[unit.type] || unit.type}${torpedoEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    torpedoButton.style.display = 'flex';
    torpedoButton.style.alignItems = 'center';
    torpedoButton.style.gap = '10px';
    torpedoButton.style.textAlign = 'left';

    const weaponIcon = createSpecialWeaponButtonIcon(
      SPECIAL_WEAPON_ICON_PATHS.torpedo,
      'T',
      'Torpedo',
    );

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Load Torpedo on ${UNIT_LABELS[unit.type] || unit.type}${torpedoEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = 'Cost: 2 • One-use 2-damage shot, any direction';

    secondaryText.style.display = 'inline-flex';
    secondaryText.style.alignItems = 'center';
    secondaryText.style.gap = '4px';
    const pickerWeaponIcons = createWeaponMarkerIcons(unit, 'normal');
    if (pickerWeaponIcons) {
      secondaryText.append(pickerWeaponIcons);
    }

    textWrap.append(primaryText, secondaryText);
    torpedoButton.append(weaponIcon, textWrap);
    torpedoButton.addEventListener('click', () => {
      buyTorpedo(unit.id);
    });
    structureButtons.push(torpedoButton);
  });

  // Special-weapon reloads: cruisers, F-22s, F-35s and B-2s at the shipyard.
  (shipyard ? state.units.filter((unit) => {
    const weapon = NavalExtras.getSpecialWeapon(unit);
    return weapon && unit.owner === localPlayerNumber && unit.row === shipyard.row && unit.col === shipyard.col &&
      (unit.specialCharges || 0) < weapon.charges;
  }) : []).forEach((unit) => {
    const weapon = NavalExtras.getSpecialWeapon(unit);
    const reloadButton = document.createElement('button');
    reloadButton.type = 'button';
    reloadButton.disabled = !interactionEnabled || !inBuildPhase || bank < weapon.reloadCost;
    reloadButton.dataset.sortCost = String(weapon.reloadCost);
    reloadButton.dataset.sortLabel = `Reload ${weapon.label}`;
    reloadButton.style.display = 'flex';
    reloadButton.style.alignItems = 'center';
    reloadButton.style.gap = '10px';
    reloadButton.style.textAlign = 'left';
    const icon = createUnitIcon({ type: unit.type, owner: localPlayerNumber || 1, size: 'small', alt: UNIT_LABELS[unit.type] || unit.type });
    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';
    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Reload ${weapon.label} on ${UNIT_LABELS[unit.type] || unit.type}`;
    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = `Cost: ${weapon.reloadCost} • ${weapon.summary}`;
    textWrap.append(primaryText, secondaryText);
    reloadButton.append(icon, textWrap);
    reloadButton.addEventListener('click', () => applyLocalBuySpecial(unit.id));
    structureButtons.push(reloadButton);
  });

  const tomahawkEligibleUnits = shipyard
    ? state.units.filter(
        (unit) =>
          unit.owner === localPlayerNumber &&
          (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          (unit.tomahawkCharges || 0) < (unit.type === 'battleship' ? 2 : 1),
      )
    : [];

  tomahawkEligibleUnits.forEach((unit, index) => {
    const tomahawkButton = document.createElement('button');
    tomahawkButton.type = 'button';
    tomahawkButton.disabled = !interactionEnabled || !inBuildPhase || bank < 5;
    tomahawkButton.dataset.sortCost = '5';
    tomahawkButton.dataset.sortLabel = `Load Tomahawk on ${UNIT_LABELS[unit.type] || unit.type}${tomahawkEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    tomahawkButton.style.display = 'flex';
    tomahawkButton.style.alignItems = 'center';
    tomahawkButton.style.gap = '10px';
    tomahawkButton.style.textAlign = 'left';

    const weaponIcon = createSpecialWeaponButtonIcon(
      SPECIAL_WEAPON_ICON_PATHS.tomahawk,
      'M',
      'Tomahawk Missile',
    );

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Load Tomahawk on ${UNIT_LABELS[unit.type] || unit.type}${tomahawkEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = unit.type === 'battleship'
      ? `Cost: 5 • Reload Tomahawk (${unit.tomahawkCharges || 0}/2)`
      : 'Cost: 5 • One-use 2-damage long-range strike';

    textWrap.append(primaryText, secondaryText);
    tomahawkButton.append(weaponIcon, textWrap);
    tomahawkButton.addEventListener('click', () => {
      buyTomahawk(unit.id);
    });
    structureButtons.push(tomahawkButton);
  });

  const mineEligibleUnits = shipyard
    ? state.units.filter(
        (unit) =>
          unit.owner === localPlayerNumber &&
          (unit.type === 'destroyer' || unit.type === 'submarine' || unit.type === 'frigate' || unit.type === 'battleship') &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.mineLoaded,
      )
    : [];

  mineEligibleUnits.forEach((unit, index) => {
    const mineButton = document.createElement('button');
    mineButton.type = 'button';
    mineButton.disabled = !interactionEnabled || !inBuildPhase || bank < 3;
    mineButton.dataset.sortCost = '3';
    mineButton.dataset.sortLabel = `Load Mine on ${UNIT_LABELS[unit.type] || unit.type}${mineEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    mineButton.style.display = 'flex';
    mineButton.style.alignItems = 'center';
    mineButton.style.gap = '10px';
    mineButton.style.textAlign = 'left';

    const weaponIcon = createSpecialWeaponButtonIcon(
      SPECIAL_WEAPON_ICON_PATHS.mine,
      'N',
      'Mine',
    );

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Load Mine on ${UNIT_LABELS[unit.type] || unit.type}${mineEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = 'Cost: 3 • One-use adjacent mine • 3 instant damage';

    textWrap.append(primaryText, secondaryText);
    mineButton.append(weaponIcon, textWrap);
    mineButton.addEventListener('click', () => {
      buyMine(unit.id);
    });
    structureButtons.push(mineButton);
  });

  const flareEligibleUnits = shipyard
    ? state.units.filter(
        (unit) =>
          unit.owner === localPlayerNumber &&
          unit.isAircraft &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.flareLoaded,
      )
    : [];

  flareEligibleUnits.forEach((unit, index) => {
    const flareButton = document.createElement('button');
    flareButton.type = 'button';
    flareButton.disabled = !interactionEnabled || !inBuildPhase || bank < 2;
    flareButton.dataset.sortCost = '2';
    flareButton.dataset.sortLabel = `Load Flares on ${UNIT_LABELS[unit.type] || unit.type}${flareEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    flareButton.style.display = 'flex';
    flareButton.style.alignItems = 'center';
    flareButton.style.gap = '10px';
    flareButton.style.textAlign = 'left';

    const weaponIcon = createSpecialWeaponButtonIcon(
      SPECIAL_WEAPON_ICON_PATHS.flare,
      'F',
      'Flares',
    );

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Load Flares on ${UNIT_LABELS[unit.type] || unit.type}${flareEligibleUnits.length > 1 ? ` ${index + 1}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = 'Cost: 2 • One lethal hit becomes a flare save instead of a kill';

    textWrap.append(primaryText, secondaryText);
    flareButton.append(weaponIcon, textWrap);
    flareButton.addEventListener('click', () => {
      buyFlare(unit.id);
    });
    structureButtons.push(flareButton);
  });

  const admiralEligibleCarriers = shipyard
    ? state.units.filter(
        (unit) =>
          unit.owner === localPlayerNumber &&
          (unit.type === 'carrier' || unit.type === 'battleship') &&
          unit.row === shipyard.row &&
          unit.col === shipyard.col &&
          !unit.admiralLoaded,
      )
    : [];

  admiralEligibleCarriers.forEach((unit, index) => {
    const admiralButton = document.createElement('button');
    admiralButton.type = 'button';
    admiralButton.disabled = !interactionEnabled || !inBuildPhase || bank < 9;
    admiralButton.dataset.sortCost = '9';
    admiralButton.dataset.sortLabel = `Load Admiral on ${UNIT_LABELS[unit.type] || unit.type}${admiralEligibleCarriers.length > 1 ? ` ${index + 1}` : ''}`;

    admiralButton.style.display = 'flex';
    admiralButton.style.alignItems = 'center';
    admiralButton.style.gap = '10px';
    admiralButton.style.textAlign = 'left';

    const admiralIcon = createSpecialWeaponButtonIcon(
      ADMIRAL_ICON_PATH,
      'A',
      'Admiral',
    );

    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';

    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Load Admiral on ${UNIT_LABELS[unit.type] || unit.type}${admiralEligibleCarriers.length > 1 ? ` ${index + 1}` : ''}`;

    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = 'Cost: 9 • Flagship upgrade • carrier only';

    textWrap.append(primaryText, secondaryText);
    admiralButton.append(admiralIcon, textWrap);
    admiralButton.addEventListener('click', () => {
      buyAdmiral(unit.id);
    });
    structureButtons.push(admiralButton);
  });

  ownedIslands.forEach((island) => {
    const islandLabel = island.territoryName || formatBoardCoordinateLabel(island.row, island.col);

    if (!island.hasDock) {
      const dockButton = document.createElement('button');
      dockButton.type = 'button';
      dockButton.disabled = !interactionEnabled || !inBuildPhase || bank < 2;
      dockButton.dataset.sortCost = '2';
      dockButton.dataset.sortLabel = `Dock ${islandLabel}`;

      dockButton.style.display = 'flex';
      dockButton.style.alignItems = 'center';
      dockButton.style.gap = '10px';
      dockButton.style.textAlign = 'left';

      const dockIcon = createUnitIcon({
        type: 'dock',
        owner: localPlayerNumber || 1,
        size: 'small',
        alt: 'Dock'
      });

      const textWrap = document.createElement('div');
      textWrap.style.display = 'flex';
      textWrap.style.flexDirection = 'column';
      textWrap.style.gap = '2px';

      const primaryText = document.createElement('span');
      primaryText.style.fontWeight = '700';
      primaryText.style.fontSize = '0.8rem';
      primaryText.textContent = `Dock ${islandLabel}`;

      const secondaryText = document.createElement('span');
      secondaryText.style.fontSize = '0.7rem';
      secondaryText.style.opacity = '0.9';
      secondaryText.textContent = `Cost: 2`;

      textWrap.append(primaryText, secondaryText);
      dockButton.append(dockIcon, textWrap);

      dockButton.addEventListener('click', () => {
        buildStructure('dock', island.row, island.col);
      });
      structureButtons.push(dockButton);
    }

    if (!island.hasTower) {
      const towerButton = document.createElement('button');
      towerButton.type = 'button';
      towerButton.disabled = !interactionEnabled || !inBuildPhase || bank < 3;
      towerButton.dataset.sortCost = '3';
      towerButton.dataset.sortLabel = `Tower ${islandLabel}`;

      towerButton.style.display = 'flex';
      towerButton.style.alignItems = 'center';
      towerButton.style.gap = '10px';
      towerButton.style.textAlign = 'left';

      const towerIcon = createUnitIcon({
        type: 'tower',
        owner: localPlayerNumber || 1,
        size: 'small',
        alt: 'Tower'
      });

      const textWrap = document.createElement('div');
      textWrap.style.display = 'flex';
      textWrap.style.flexDirection = 'column';
      textWrap.style.gap = '2px';

      const primaryText = document.createElement('span');
      primaryText.style.fontWeight = '700';
      primaryText.style.fontSize = '0.8rem';
      primaryText.textContent = `Tower ${islandLabel}`;

      const secondaryText = document.createElement('span');
      secondaryText.style.fontSize = '0.7rem';
      secondaryText.style.opacity = '0.9';
      secondaryText.textContent = `Cost: 3`;

      textWrap.append(primaryText, secondaryText);
      towerButton.append(towerIcon, textWrap);

      towerButton.addEventListener('click', () => {
        buildStructure('tower', island.row, island.col);
      });
      structureButtons.push(towerButton);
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
    const harborButton = document.createElement('button');
    harborButton.type = 'button';
    harborButton.disabled = !interactionEnabled || !inBuildPhase || bank < 2;
    harborButton.dataset.sortCost = '2';
    harborButton.dataset.sortLabel = `Harbor ${islandLabel}`;
    harborButton.style.display = 'flex';
    harborButton.style.alignItems = 'center';
    harborButton.style.gap = '10px';
    harborButton.style.textAlign = 'left';
    const harborIcon = createUnitIcon({ type: 'amphibious', owner: localPlayerNumber || 1, size: 'small', alt: 'Assault ship' });
    const textWrap = document.createElement('div');
    textWrap.style.display = 'flex';
    textWrap.style.flexDirection = 'column';
    textWrap.style.gap = '2px';
    const primaryText = document.createElement('span');
    primaryText.style.fontWeight = '700';
    primaryText.style.fontSize = '0.8rem';
    primaryText.textContent = `Harbor ${islandLabel}`;
    const secondaryText = document.createElement('span');
    secondaryText.style.fontSize = '0.7rem';
    secondaryText.style.opacity = '0.9';
    secondaryText.textContent = 'Cost: 2 • built by your assault ship • claims the island';
    textWrap.append(primaryText, secondaryText);
    harborButton.append(harborIcon, textWrap);
    harborButton.addEventListener('click', () => captureSelectedIsland(island.row, island.col));
    structureButtons.push(harborButton);
  });

  if (structureButtons.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No available structure builds right now.';
    buildStructureList.replaceChildren(empty);
  } else {
    structureButtons.sort((a, b) => {
      const costDelta = Number(a.dataset.sortCost || '0') - Number(b.dataset.sortCost || '0');
      if (costDelta !== 0) {
        return costDelta;
      }
      return (a.dataset.sortLabel || '').localeCompare(b.dataset.sortLabel || '');
    });
    buildStructureList.replaceChildren(...structureButtons);
  }

  const hasAnyBuildOptions = unitButtons.length > 0 || structureButtons.length > 0;
  buildUnitsPanel.classList.toggle(
    'hidden',
    !interactionEnabled || !inBuildPhase || !hasAnyBuildOptions || marineRaiderDeploymentActive || isRegrouping(state),
  );
  syncBuildPanelCollapse(state, bank);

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
