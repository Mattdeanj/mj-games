/**
 * A player card's name: "Green (CPU Hard)" keeps its bracketed part in its own span, so
 * the one-row cards of a three- or four-fleet game can put it on a short second line.
 * Reads the same everywhere else (the text is unchanged).
 */
function setBankCardName(strong, fullName) {
  if (!strong || strong.textContent === fullName) return;
  const match = /^(.+?)(\s*\([^()]+\))$/.exec(fullName);
  const name = document.createElement('span');
  name.className = 'bank-name';
  name.textContent = match ? match[1] : fullName;
  // Always present (empty when there's no bracketed part) so the one-row cards line up.
  const tag = document.createElement('span');
  tag.className = 'bank-tag';
  tag.textContent = match ? match[2] : '';
  strong.replaceChildren(name, tag);
  strong.title = fullName;
}

function renderGame(state) {
  const scrollPosition = captureGameScrollPosition();
  const interactionEnabled = canInteract(state);
  // A unit list left open when your turn ends would go stale while others move.
  if (!interactionEnabled && stackPickerModal.classList.contains('visible')) closeStackPicker();
  const playerNumbers = getPlayerNumbersFromState(state);
  const scoreLine = (scoreRecord) =>
    playerNumbers.map((playerNumber) => `${String(currentPlayerNames[playerNumber] || getTeamName(playerNumber)).replace(/\s*\([^()]*\)$/, '')} ${scoreRecord?.[playerNumber] ?? 0}`).join(' • ');

  const openSeats = getOpenOnlineSeats(state);
  Object.entries(playerBankViews).forEach(([playerKey, view]) => {
    const playerNumber = Number(playerKey);
    const isVisible = playerNumbers.includes(playerNumber);
    view.card?.closest('.bank-slot')?.classList.toggle('hidden', !isVisible);
    if (!isVisible) {
      return;
    }
    // The number is the fleet's materials: say so, small, so a first battle doesn't show a bare "2".
    // The Gauntlet's and Harbor Town's enemy waves never build (their bank only piles up), so
    // their card counts the units they still have on the board instead.
    const waveCount = getWaveEnemyCardCount(state, playerNumber);
    const bank = waveCount ?? (Number(state.players[playerNumber].bank) || 0);
    const bankKey = `${waveCount === null ? 'm' : 'w'}${bank}`;
    if (view.label.dataset.bank !== bankKey) {
      view.label.dataset.bank = bankKey;
      view.label.classList.toggle('bank-label-long', bank >= 100);
      view.label.innerHTML = waveCount === null
        ? `${bank}<small class="bank-unit"><span class="bank-unit-long"> ${bank === 1 ? 'material' : 'materials'}</span><span class="bank-unit-short" aria-hidden="true"> mat</span></small>`
        : `${bank}<small class="bank-unit"><span class="bank-unit-long"> ${bank === 1 ? 'unit' : 'units'} left</span><span class="bank-unit-short" aria-hidden="true"> left</span></small>`;
    }
    view.card.classList.toggle('wave-enemy', waveCount !== null);
    // Waves skip their build phase: no Build light that never comes on.
    view.build?.classList.toggle('hidden', waveCount !== null);
    // An online seat nobody has taken yet says so, rather than passing for a fleet in play.
    const seatOpen = openSeats.includes(playerNumber);
    setBankCardName(view.card.querySelector('strong'), seatOpen ? 'Open seat' : (currentPlayerNames[playerNumber] || getTeamName(playerNumber)));
    view.card.classList.toggle('seat-open', seatOpen);
    view.card.classList.toggle('active', state.activePlayer === playerNumber && !state.winner);
  });
  syncPhaseBadges(state);
  // Three or four fleets on an upright phone: the player cards share one row (06-phone.css).
  const bankRow = player1BankCard?.closest('.bank-row');
  if (bankRow) bankRow.classList.toggle('bank-row-many', playerNumbers.length >= 3);
  if (isKingOfTheHillMode(state) && state.hill) {
    const controller = getHillController(state);
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = `King of the Hill (${scoreLine(state.hillPoints)})`;
    // On the world map the Hill is a whole territory: name it. Holding it scores; no dock needed.
    const hillTerritory = WorldMap.isWorldState(state)
      ? state.islands.find((island) => island.territoryId && island.territoryId === WorldMap.getTerritoryAt(state, state.hill.row, state.hill.col))
      : null;
    const hillPlace = hillTerritory ? hillTerritory.territoryName : `${state.hill.row},${state.hill.col}`;
    const hillHint = hillTerritory ? ' Hold the territory to score.' : '';
    hillStatusLabel.textContent = controller
      ? `${currentPlayerNames[controller] || getTeamName(controller)} controls the Hill (${hillPlace}). First to ${state.hill.pointsToWin} wins.${hillHint}`
      : `The Hill (${hillPlace}) is uncontrolled. First to ${state.hill.pointsToWin} wins.${hillHint}`;
  } else if (isPirateKillerMode(state)) {
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = `Pirate Killer (${scoreLine(state.piratePoints)})`;
    hillStatusLabel.textContent = 'A fresh pirate raider appears on open water at the start of each turn. Destroy pirate ships to earn points. First to 10 wins.';
  } else if (isSmearEngineerMode(state)) {
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = `Smear the Engineer (${scoreLine(state.flagPoints)})`;
    hillStatusLabel.textContent = 'Carry the engineer flag on a lone ship to earn 1 point at the start of your turn. Dropped if the carrier is destroyed. First to 5 wins.';
  } else if (state.objectiveMode === 'gauntlet') {
    const format = state.gauntletStyle === 'coop' ? 'Co-op' : 'Solo';
    const difficulty = state.gauntletDifficulty === 'extreme' ? 'Extreme' : 'Normal';
    const remainingEnemies = getRemainingGauntletEnemyUnitCount(state);
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    // Short enough for a 393 px phone's goal line (it was cut off at "2 ENEMIES ...").
    hillStatusTitle.textContent = `The Gauntlet · Round ${state.gauntletRound || 1} of 10 · ${remainingEnemies} left`;
    hillStatusLabel.textContent = `${format} ${difficulty}: ${remainingEnemies} enemy unit${remainingEnemies === 1 ? '' : 's'} remaining. Destroy every wave while keeping at least one allied combat unit alive.`;
  } else if (state.objectiveMode === 'harbor_town') {
    const format = state.gauntletStyle === 'coop' ? 'Co-op' : 'Solo';
    const remainingEnemies = getRemainingGauntletEnemyUnitCount(state);
    const harborDisplayRound = getHarborTownDisplayRound(state);
    const harborRoundLabel = isHarborTownFinalBossFight(state)
      ? 'Final Boss Fight'
      : (harborDisplayRound ? `Round ${harborDisplayRound} of 6` : 'Take Harbor Town');
    const harborOwner = state.shipyards?.[0]?.player;
    const friendlyHarbor = harborOwner && (state.gauntletFriendlyPlayers || [1]).some((player) => areOwnersAllied(state, harborOwner, player));
    const turnCounts = state.harborTownRoundTurnCounts || {};
    const playerNumbers = getPlayerNumbersFromState(state);
    const lowestCompletedTurns = playerNumbers.length > 0
      ? Math.min(...playerNumbers.map((player) => turnCounts[player] || 0))
      : 0;
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = `Harbor Town · ${harborRoundLabel}${state.harborTownCaptured ? ` · ${remainingEnemies} left` : ''}`;
    hillStatusLabel.textContent = state.harborTownCaptured
      ? `${format}: ${remainingEnemies} mobile enemy unit${remainingEnemies === 1 ? '' : 's'} on the map. Next wave after everyone completes 5 turns (${lowestCompletedTurns}/5).`
      : `${format}: fight through the harbor guard, move a ship into the central shipyard, then survive 6 Harbor Town rounds. Harbor control: ${friendlyHarbor ? 'Friendly' : 'Enemy'}.`;
  } else if (isZombieMode(state) && getZombiePlayersFromState(state).length > 0) {
    const zombiePlayers = getZombiePlayersFromState(state);
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = 'Zombie Fleet';
    hillStatusLabel.textContent = `${zombiePlayers.map((playerNumber) => currentPlayerNames[playerNumber] || getTeamName(playerNumber)).join(' & ')} start${zombiePlayers.length > 1 ? '' : 's'} infected. Zombies must attack from adjacent range and win when the last enemy ship is infected.`;
  } else if (state.objectiveMode === 'domination') {
    const viewer = getViewerSeat?.(state) || state.activePlayer;
    const enemyLeft = (state.units || []).filter((unit) =>
      isHumanPlayerOwner(unit.owner) && !areOwnersAllied(state, unit.owner, viewer) &&
      unit.hp > 0 && !['mine', 'flag_bridge', 'iceberg'].includes(unit.type)).length;
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = `Domination · ${enemyLeft} enemy unit${enemyLeft === 1 ? '' : 's'} left`;
    hillStatusLabel.textContent = 'Wipe out every enemy unit to win: ships, aircraft, troops and docks.';
  } else if (WorldMap.isWorldState(state) && !WorldMap.usesLegacyWorldRules(state)) {
    // On the world map every mode shows its goal, with territories as the other way to win.
    const info = MODE_INFO[state.objectiveMode] || MODE_INFO.carrier_elimination;
    hillStatusPanel.classList.add('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'false');
    hillStatusTitle.textContent = info.name;
    hillStatusLabel.textContent = info.text;
  } else {
    hillStatusPanel.classList.remove('visible');
    hillStatusPanel.setAttribute('aria-hidden', 'true');
    hillStatusTitle.textContent = 'King of the Hill';
    hillStatusLabel.textContent = 'No Hill in this match.';
  }
  // World map: holding every territory is always a second way to win.
  if (WorldMap.isWorldState(state) && !WorldMap.usesLegacyWorldRules(state) && hillStatusPanel.classList.contains('visible')) {
    const territories = (state.islands || []).filter((island) => island.territoryId);
    const leader = playerNumbers
      .map((player) => ({ player, held: territories.filter((island) => island.owner === player).length }))
      .sort((a, b) => b.held - a.held)[0];
    const leaderLine = leader && leader.held > 0
      ? ` Most held: ${currentPlayerNames[leader.player] || getTeamName(leader.player)}, ${leader.held} of ${territories.length}.`
      : '';
    hillStatusLabel.textContent += ` Or hold all ${territories.length} territories.${leaderLine}`;
  }
  // The enemy count now lives in the banner's goal line.
  if (gauntletEnemyCounter) {
    gauntletEnemyCounter.classList.add('hidden');
    gauntletEnemyCounter.textContent = '';
  }

  endTurnButton.disabled = !interactionEnabled;
  if (!isEndPhaseConfirming() || state.phase !== 'action') {
    endTurnButton.classList.remove('confirming');
    endTurnButton.textContent = state.phase === 'build' ? 'End Turn' : 'End Phase';
  }
  const canUseAutoAttack =
    interactionEnabled &&
    state.phase === 'action' &&
    !localCpuPlayerNumbers.includes(state.activePlayer) &&
    getAutoAttackers(state).length > 0;
  autoAttackButton.classList.toggle('hidden', !canUseAutoAttack);
  autoAttackButton.disabled = !canUseAutoAttack;
  syncDeselectButton(state, interactionEnabled);
  if (canShowUndoMoveButton(state)) {
    undoMoveButton.classList.remove('hidden');
    undoMoveButton.disabled = !interactionEnabled;
  } else {
    undoMoveButton.classList.add('hidden');
    undoMoveButton.disabled = true;
  }
  renderCaptureActions(state);
  renderBuildButtons(state);
  // Phones: fold the HUD for a selected unit before the board is sized (18d-battle-dock.js).
  applyBattleDockMode(state);
  renderBoard(state);
  renderLog(state);
  renderUnitReference();

  if (state.winner) {
    winnerText.textContent =
      `${getWinningTeamLabel(state, state.winner)} win${getTeamMembersForOwner(state, state.winner).length > 1 ? '' : 's'} the battle.`;
    const turns = state.turn || 1;
    const detail = document.getElementById('winner-detail');
    if (detail) detail.textContent = [describeBattleWin(state), `Battle over after ${turns} turn${turns === 1 ? '' : 's'}.`].filter(Boolean).join(' ');
    winnerBox.classList.add('visible');
    // The result card takes the place of the action keys (13e-game-over.css).
    document.body.classList.add('game-over');
    if (typeof syncWinnerReportButton === 'function') syncWinnerReportButton();
    window.requestAnimationFrame(() => startVictoryCelebration(state));
  } else {
    winnerText.textContent = '';
    winnerBox.classList.remove('visible');
    document.body.classList.remove('game-over');
    if (typeof forgetEndOfGameReport === 'function') forgetEndOfGameReport();
    stopVictoryCelebration();
  }

  restoreGameScrollPosition(scrollPosition);
}

loginButton.addEventListener('click', () => {
  authenticate('login');
});

registerButton.addEventListener('click', () => {
  authenticate('register');
});

playLocalLoginButton.addEventListener('click', () => {
  setAuthError('');
  setGameMode(null);
  showScreen('lobby');
  loadOpenRooms();
});

startGameButton?.addEventListener('click', () => {
  startConfiguredGame();
});

captureActionButton.addEventListener('click', () => {
  if (!currentContextAction) {
    showToast('No special action is currently available.');
    return;
  }
  if (
    currentContextAction.type === 'fire_torpedo' ||
    currentContextAction.type === 'fire_tomahawk' ||
    currentContextAction.type === 'place_mine'
  ) {
    setPendingSpecialWeaponAction(currentContextAction);
    return;
  }
  executeContextAction(currentContextAction);
});

cancelMarineRaiderButton.addEventListener('click', () => {
  if (pendingBuildPlacementUnitType !== 'marine_raider' && pendingBuildPlacementUnitType !== 'marine') {
    return;
  }

  const wasRaider = pendingBuildPlacementUnitType === 'marine_raider';
  clearSelectionState();
  renderGame(currentGameState);
  showToast(`${wasRaider ? 'Marine Raider' : 'Marine'} purchase canceled. No resources were spent.`);
});

undoMoveButton.addEventListener('click', () => {
  if (!currentGameState || !canShowUndoMoveButton(currentGameState)) {
    return;
  }

  clearSelectionState();
  if (isLocalMode()) {
    if (!localUndoMoveState) {
      return;
    }
    const undoState = cloneGameState(localUndoMoveState);
    clearLocalUndoMove();
    applyGameState(undoState, { ...LOCAL_PLAYER_NAMES });
    return;
  }

  ensureSocket().emit('undo_last_move');
});

/** Deselect shows for your own selection, and for an enemy you tapped to look at
 * (its card, its threat range or its attack card). */
function syncDeselectButton(state = currentGameState, interactionEnabled = state ? canInteract(state) : false) {
  if (!state) return;
  const hasSelectedMover = Boolean(getSelectedUnit(state) || getSelectedConvoyUnits(state));
  const hasViewedUnit = Boolean(threatPreviewUnitId || armedAttackTargetId || focusedTile || combatPreviewTargetId);
  deselectUnitButton.classList.toggle('hidden', !hasSelectedMover && !hasViewedUnit);
  deselectUnitButton.disabled = hasSelectedMover ? !interactionEnabled : !hasViewedUnit;
}

deselectUnitButton.addEventListener('click', () => {
  if (!currentGameState) {
    return;
  }

  clearSelectionState();
  closeStackPicker();
  hideCombatPreview();
  renderGame(currentGameState);
});

autoAttackButton.addEventListener('click', () => {
  if (
    !currentGameState ||
    currentGameState.phase !== 'action' ||
    localCpuPlayerNumbers.includes(currentGameState.activePlayer) ||
    getAutoAttackers(currentGameState).length === 0
  ) {
    return;
  }

  // Review the odds first: open the attack card for the first marked target.
  if (!armedAttackTargetId) {
    const targetedIds = [...pruneAutoAttackTargets(currentGameState, currentGameState.activePlayer)];
    const target = targetedIds
      .map((id) => currentGameState.units.find((unit) => unit.id === id))
      .find((unit) => unit && getVolleyCandidates(currentGameState, unit).length > 0);
    if (target && targetedIds.length === 1) {
      clearSelectionState();
      armedAttackTargetId = target.id;
      showCombatPreview(target, { confirm: true });
      return;
    }
  }

  if (isLocalMode()) {
    applyLocalAutoAttack();
    return;
  }

  clearSelectionState();
  ensureSocket().emit('auto_attack', {
    targetedUnitIds: [...pruneAutoAttackTargets(currentGameState, currentGameState.activePlayer)],
  });
});

logoutButton.addEventListener('click', () => {
  logout();
});

if (boardLayoutDefaultRadio) {
  boardLayoutDefaultRadio.addEventListener('change', () => {
    if (boardLayoutDefaultRadio.checked) {
      applyBoardLayoutMode('default');
    }
  });
}

boardLayoutRandomRadio.addEventListener('change', () => {
  if (boardLayoutRandomRadio.checked) {
    applyBoardLayoutMode('random');
  }
});

boardLayoutArcticRadio.addEventListener('change', () => {
  if (boardLayoutArcticRadio.checked) {
    applyBoardLayoutMode('arctic');
  }
});

boardLayoutStraitRadio.addEventListener('change', () => {
  if (boardLayoutStraitRadio.checked) {
    applyBoardLayoutMode('strait');
  }
});

islandDensityScarceRadio.addEventListener('change', () => {
  if (islandDensityScarceRadio.checked) {
    applyIslandDensitySetting('scarce');
  }
});

islandDensityNormalRadio.addEventListener('change', () => {
  if (islandDensityNormalRadio.checked) {
    applyIslandDensitySetting('normal');
  }
});

islandDensityDenseRadio.addEventListener('change', () => {
  if (islandDensityDenseRadio.checked) {
    applyIslandDensitySetting('dense');
  }
});

arcticDensityScarceRadio.addEventListener('change', () => {
  if (arcticDensityScarceRadio.checked) {
    applyIslandDensitySetting('scarce');
  }
});

arcticDensityNormalRadio.addEventListener('change', () => {
  if (arcticDensityNormalRadio.checked) {
    applyIslandDensitySetting('normal');
  }
});

arcticDensityDenseRadio.addEventListener('change', () => {
  if (arcticDensityDenseRadio.checked) {
    applyIslandDensitySetting('dense');
  }
});

boardLayoutWorldMapRadio.addEventListener('change', () => {
  if (boardLayoutWorldMapRadio.checked) {
    applyBoardLayoutMode('world_map');
  }
});

boardLayoutThreeIslesRadio?.addEventListener('change', () => {
  if (boardLayoutThreeIslesRadio.checked) {
    applyBoardLayoutMode('three_isles');
  }
});

boardLayoutOpenOceanRadio.addEventListener('change', () => {
  if (boardLayoutOpenOceanRadio.checked) {
    applyBoardLayoutMode('open_ocean');
  }
});

boardLayoutCustomRadio.addEventListener('change', () => {
  if (boardLayoutCustomRadio.checked) {
    applyBoardLayoutMode('custom');
  }
});

weatherModeClearRadio.addEventListener('change', () => {
  if (weatherModeClearRadio.checked) {
    applyWeatherModeSetting('clear');
  }
});

weatherModeFoggyRadio.addEventListener('change', () => {
  if (weatherModeFoggyRadio.checked) {
    applyWeatherModeSetting('foggy');
  }
});

weatherModeStormyRadio?.addEventListener('change', () => {
  if (weatherModeStormyRadio.checked) {
    applyWeatherModeSetting('stormy');
  }
});

objectiveModeStandardRadio.addEventListener('change', () => {
  if (objectiveModeStandardRadio.checked) {
    applyObjectiveMode('carrier_elimination');
  }
});

/* Domination is the world map's natural mode: picking it moves to the world
   map. Any other map can still be chosen afterwards. */
objectiveModeDominationRadio?.addEventListener('change', () => {
  if (!objectiveModeDominationRadio.checked) return;
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    objectiveMode: 'domination',
    boardLayoutMode: 'world_map',
  });
  persistLobbySettings();
  syncLobbySettingsForm();
});

objectiveModeCaptureFlagRadio.addEventListener('change', () => {
  if (objectiveModeCaptureFlagRadio.checked) {
    applyObjectiveMode('capture_flag');
  }
});

objectiveModeKingOfHillRadio.addEventListener('change', () => {
  if (objectiveModeKingOfHillRadio.checked) {
    applyObjectiveMode('king_of_hill');
  }
});

objectiveModeSmearEngineerRadio.addEventListener('change', () => {
  if (objectiveModeSmearEngineerRadio.checked) {
    applyObjectiveMode('smear_engineer');
  }
});

objectiveModePirateKillerRadio.addEventListener('change', () => {
  if (objectiveModePirateKillerRadio.checked) {
    applyObjectiveMode('pirate_killer');
  }
});

objectiveModeZombieRadio.addEventListener('change', () => {
  if (objectiveModeZombieRadio.checked) {
    applyObjectiveMode('zombie');
  }
});

objectiveModeGauntletRadio.addEventListener('change', () => {
  if (objectiveModeGauntletRadio.checked) applyObjectiveMode('gauntlet');
});

objectiveModeHarborTownRadio.addEventListener('change', () => {
  if (objectiveModeHarborTownRadio.checked) applyObjectiveMode('harbor_town');
});

gauntletStyleSelect.addEventListener('change', () => {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    gauntletStyle: gauntletStyleSelect.value,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
});

gauntletDifficultySelect.addEventListener('change', () => {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    gauntletDifficulty: gauntletDifficultySelect.value,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
});

zombiePlayerSelect?.addEventListener('change', () => {
  const zombiePlayers = String(zombiePlayerSelect.value || '')
    .split(',')
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0);
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    zombiePlayers,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
});

localPlayerCount2Radio.addEventListener('change', () => {
  if (localPlayerCount2Radio.checked) {
    gameSetupSettings = normalizeGameSetupSettings({
      ...gameSetupSettings,
      localPlayerCount: 2,
    });
    persistLobbySettings();
    syncLobbySettingsForm();
  }
});

localPlayerCount3Radio.addEventListener('change', () => {
  if (localPlayerCount3Radio.checked) {
    gameSetupSettings = normalizeGameSetupSettings({
      ...gameSetupSettings,
      localPlayerCount: 3,
    });
    persistLobbySettings();
    syncLobbySettingsForm();
  }
});

localPlayerCount4Radio.addEventListener('change', () => {
  if (localPlayerCount4Radio.checked) {
    gameSetupSettings = normalizeGameSetupSettings({
      ...gameSetupSettings,
      localPlayerCount: 4,
    });
    persistLobbySettings();
    syncLobbySettingsForm();
  }
});

onlineSeatModeSelects.forEach((select) => {
  select.addEventListener('change', () => {
    const playerNumber = Number(select.dataset.seatModeSelect);
    if (!playerNumber) {
      return;
    }

    gameSetupSettings = normalizeGameSetupSettings({
      ...gameSetupSettings,
      seatModes: {
        ...(gameSetupSettings.seatModes || {}),
        [playerNumber]: select.value,
      },
    });
    persistLobbySettings();
    syncLobbySettingsForm();
  });
});

playerStartingResourceInputs.forEach((input) => {
  input.addEventListener('change', () => {
    const playerNumber = Number(input.dataset.playerStartingResources);
    if (!playerNumber) {
      return;
    }

    const nextValue = Math.max(0, Math.round(Number(input.value) || 0));
    gameSetupSettings = normalizeGameSetupSettings({
      ...gameSetupSettings,
      playerStartingResources: {
        ...(gameSetupSettings.playerStartingResources || {}),
        [playerNumber]: nextValue,
      },
    });
    persistLobbySettings();
    syncLobbySettingsForm();
  });
});

localTeamModeRadios.forEach((radio) => {
  radio.addEventListener('change', () => {
    if (radio.checked) {
      gameSetupSettings = normalizeGameSetupSettings({
        ...gameSetupSettings,
        localTeamMode: radio.value,
      });
      persistLobbySettings();
      syncLobbySettingsForm();
    }
  });
});

cpuLevelControls?.addEventListener('change', (event) => {
  const input = event.target;
  const seat = Number(input?.dataset?.cpuLevelSeat);
  if (!seat || !input.checked) return;
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    cpuLevels: { ...(gameSetupSettings.cpuLevels || {}), [seat]: Number(input.value) },
  });
  persistLobbySettings();
  syncLobbySettingsForm();
});

editCustomBoardButton.addEventListener('click', () => {
  openCustomBoardModal();
});

joinRoomButton.addEventListener('click', () => {
  joinRoom(joinRoomInput.value);
});

refreshRoomsButton.addEventListener('click', () => {
  loadOpenRooms();
});

// End Phase is a single tap (the two-tap confirm was removed by request).
var endPhaseConfirmUntil = 0;
var endPhaseConfirmTimer = null;
function isEndPhaseConfirming() {
  return Date.now() < endPhaseConfirmUntil;
}
function resetEndPhaseConfirm() {
  endPhaseConfirmUntil = 0;
  window.clearTimeout(endPhaseConfirmTimer);
  endTurnButton.classList.remove('confirming');
  if (currentGameState) endTurnButton.textContent = currentGameState.phase === 'build' ? 'End Turn' : 'End Phase';
}
endTurnButton.addEventListener('click', () => {
  resetEndPhaseConfirm();
  endTurn();
});

returnLobbyButton.addEventListener('click', () => {
  leaveCurrentGame();
});

endGameButton?.addEventListener('click', async () => {
  if (isLocalMode()) {
    if (!window.confirm(`End game ${currentRoomId || 'this game'} and remove it from Your Games?`)) {
      return;
    }
    removeSavedLocalGame();
    resetGameSessionState();
    setGameMode(null);
    showScreen(getExitScreen());
    if (authToken) {
      await loadOpenRooms();
    }
    showToast('Game ended.');
    return;
  }

  if (currentRoomId) {
    await endSavedGame(currentRoomId);
  }
});

gameRulesButton.addEventListener('click', () => {
  openRulesModal();
});

// In a game the Rules key lives in the More row (the old floating Rules key is hidden).
document.getElementById('more-rules-button')?.addEventListener('click', () => {
  openRulesModal();
});

closeRulesButton.addEventListener('click', () => {
  closeRulesModal();
});

rulesModal.addEventListener('click', (event) => {
  if (event.target === rulesModal) {
    closeRulesModal();
  }
});

gameSettingsButton.addEventListener('click', () => {
  openSettingsModal();
});

reportBanner.addEventListener('click', () => {
  openSettingsModal('log');
});

closeSettingsButton.addEventListener('click', () => {
  closeSettingsModal();
});

settingsReturnLobbyButton.addEventListener('click', () => {
  closeSettingsModal();
  leaveCurrentGame();
});

settingsEndGameButton?.addEventListener('click', () => {
  closeSettingsModal();
  endGameButton?.click();
});

settingsLogoutButton.addEventListener('click', () => {
  closeSettingsModal();
  logout();
});

settingsModal.addEventListener('click', (event) => {
  if (event.target === settingsModal) {
    closeSettingsModal();
  }
});

winnerReturnButton.addEventListener('click', () => {
  leaveCurrentGame();
});

// Phone controls: pinch the board to zoom, drag to pan, and tuck rarely used buttons away.
const moreActionsButton = document.getElementById('more-actions-button');
const actionsGridElement = document.querySelector('.actions-grid');
const boardWrapElement = boardGrid.closest('.board-wrap');
let boardPinch = null;

function getBoardTouchDistance(touches) {
  return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
}

function getBoardTouchMidpoint(touches) {
  return { x: (touches[0].clientX + touches[1].clientX) / 2, y: (touches[0].clientY + touches[1].clientY) / 2 };
}

function getMaxBoardZoomLevel() {
  const gridSize = currentGameState?.grid?.length || 10;
  const savedLevel = boardZoomLevel;
  boardZoomLevel = 1;
  const { tileSize } = computeBoardMetrics(gridSize, isWorldMapState(currentGameState));
  boardZoomLevel = savedLevel;
  return Math.max(1, BOARD_MAX_TILE_SIZE / Math.max(1, tileSize));
}

/** Sets the zoom level and keeps the board point under `focus` (screen coords) in place. */
function setBoardZoomLevel(level, focus = null) {
  const before = boardGrid.getBoundingClientRect();
  const anchor = focus
    ? { fx: (focus.x - before.left) / Math.max(1, before.width), fy: (focus.y - before.top) / Math.max(1, before.height), x: focus.x, y: focus.y }
    : { fx: 0.5, fy: 0.5, x: window.innerWidth / 2, y: before.top + before.height / 2 };
  boardZoomLevel = Math.min(getMaxBoardZoomLevel(), Math.max(1, level));
  if (boardZoomLevel < 1.08) boardZoomLevel = 1;
  boardWrapElement?.classList.toggle('board-zoomed', boardZoomLevel > 1);
  if (currentGameState) renderGame(currentGameState);
  const after = boardGrid.getBoundingClientRect();
  const dx = after.left + anchor.fx * after.width - anchor.x;
  const dy = after.top + anchor.fy * after.height - anchor.y;
  if (boardWrapElement) boardWrapElement.scrollLeft += dx;
  scrollBoardVertically(dy);
}

/** Desktop zooms inside the board's own scroller; phones scroll the page. */
function scrollBoardVertically(dy) {
  if (boardWrapElement && boardWrapElement.scrollHeight > boardWrapElement.clientHeight + 1 && getComputedStyle(boardWrapElement).overflowY !== 'visible') {
    boardWrapElement.scrollTop += dy;
  } else {
    window.scrollBy(0, dy);
  }
}

boardWrapElement?.addEventListener('touchstart', (event) => {
  if (event.touches.length !== 2 || !isPhoneLayout() || !currentGameState) return;
  event.preventDefault();
  const rect = boardGrid.getBoundingClientRect();
  const midpoint = getBoardTouchMidpoint(event.touches);
  boardPinch = {
    startDistance: Math.max(1, getBoardTouchDistance(event.touches)),
    startLevel: boardZoomLevel,
    maxLevel: getMaxBoardZoomLevel(),
    startMid: midpoint,
    mid: midpoint,
    ratio: 1,
    origin: { x: midpoint.x - rect.left, y: midpoint.y - rect.top },
  };
  boardGrid.style.transformOrigin = `${boardPinch.origin.x}px ${boardPinch.origin.y}px`;
  boardGrid.classList.add('board-pinching');
}, { passive: false });

boardWrapElement?.addEventListener('touchmove', (event) => {
  if (!boardPinch || event.touches.length !== 2) return;
  if (event.cancelable) event.preventDefault();
  const level = Math.min(boardPinch.maxLevel, Math.max(0.85, boardPinch.startLevel * (getBoardTouchDistance(event.touches) / boardPinch.startDistance)));
  boardPinch.ratio = level / boardPinch.startLevel;
  boardPinch.mid = getBoardTouchMidpoint(event.touches);
  const dx = boardPinch.mid.x - boardPinch.startMid.x;
  const dy = boardPinch.mid.y - boardPinch.startMid.y;
  boardGrid.style.transform = `translate(${dx}px, ${dy}px) scale(${boardPinch.ratio})`;
}, { passive: false });

function finishBoardPinch() {
  if (!boardPinch) return;
  const pinch = boardPinch;
  boardPinch = null;
  boardGrid.style.transform = '';
  boardGrid.style.transformOrigin = '';
  boardGrid.classList.remove('board-pinching');
  if (Math.abs(pinch.ratio - 1) < 0.03) return;
  // Keep the point that started under the fingers under where the fingers ended.
  const rect = boardGrid.getBoundingClientRect();
  const focus = { x: rect.left + pinch.origin.x, y: rect.top + pinch.origin.y };
  const shift = { x: pinch.mid.x - pinch.startMid.x, y: pinch.mid.y - pinch.startMid.y };
  setBoardZoomLevel(pinch.startLevel * pinch.ratio, focus);
  if (boardWrapElement) boardWrapElement.scrollLeft -= shift.x;
  window.scrollBy(0, -shift.y);
}

boardWrapElement?.addEventListener('touchend', (event) => {
  if (boardPinch && event.touches.length < 2) finishBoardPinch();
});
boardWrapElement?.addEventListener('touchcancel', () => finishBoardPinch());
function maybeShowPinchHint() {
  if (!isPhoneLayout() || boardZoomLevel > 1) return;
  try {
    if (window.localStorage.getItem('nw-pinch-hint')) return;
    window.localStorage.setItem('nw-pinch-hint', '1');
  } catch (error) {
    return;
  }
  showToast('Tip: pinch the board to zoom, drag to pan.');
}

// Stop iOS Safari zooming the whole page when the pinch is meant for the board.
document.addEventListener('gesturestart', (event) => {
  if (event.target instanceof Element && event.target.closest('.board-wrap')) event.preventDefault();
});

// Close the phone "More" row after any other action button is used.
actionsGridElement?.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (button && button !== moreActionsButton && actionsGridElement.classList.contains('show-more')) {
    actionsGridElement.classList.remove('show-more');
    moreActionsButton?.setAttribute('aria-expanded', 'false');
    if (moreActionsButton) moreActionsButton.textContent = 'More';
    resyncDockAfterMoreToggle();
  }
});

/**
 * With a ship selected the dock's keys share one row; More adds three keys (Main menu,
 * Rules, End game), which squeezed seven labels into one 393 px row ("DESELEC", "END PHA",
 * "MAIN M"). Re-count the keys (and re-measure the console's room) whenever More opens or closes.
 */
function resyncDockAfterMoreToggle() {
  if (typeof syncBattleDock === 'function' && document.body.dataset.screen === 'game') syncBattleDock();
}
moreActionsButton?.addEventListener('click', () => {
  const open = !actionsGridElement.classList.contains('show-more');
  actionsGridElement.classList.toggle('show-more', open);
  moreActionsButton.setAttribute('aria-expanded', String(open));
  moreActionsButton.textContent = open ? 'Less' : 'More';
  resyncDockAfterMoreToggle();
});

// Rematch: same settings and players, fresh board.
winnerRematchButton?.addEventListener('click', () => {
  if (!currentGameState?.winner) {
    return;
  }
  if (isLocalMode()) {
    // A mission or the training game starts over as itself (07a-scenarios.js).
    if (restartFinishedMission()) return;
    startFreshLocalGame(gameSetupSettings);
    return;
  }
  winnerRematchButton.disabled = true;
  winnerRematchButton.textContent = 'Starting...';
  ensureSocket().emit('request_rematch');
  window.setTimeout(() => {
    winnerRematchButton.disabled = false;
    winnerRematchButton.textContent = 'Play Again';
  }, 4000);
});

closeStackPickerButton.addEventListener('click', () => {
  closeStackPicker();
});

closeCustomBoardButton.addEventListener('click', () => {
  closeCustomBoardModal();
});

resetCustomBoardButton.addEventListener('click', () => {
  customBoardDraft = [];
  renderCustomBoardEditor();
});

saveCustomBoardButton.addEventListener('click', () => {
  if (customBoardDraft.length !== getRequiredCustomIslandCount()) {
    showToast(`Select exactly ${getRequiredCustomIslandCount()} island tiles.`);
    return;
  }

  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    boardLayoutMode: 'custom',
    customIslandCells: customBoardDraft,
  });
  persistLobbySettings();
  syncLobbySettingsForm();

  const action = pendingCustomBoardAction;
  closeCustomBoardModal();

  if (action) {
    const hasRemoteSeat = getLocalPlayerNumbers(gameSetupSettings).some(
      (playerNumber) => playerNumber > 1 && getSeatModeForPlayer(gameSetupSettings, playerNumber) === 'online',
    );
    if (hasRemoteSeat) {
      joinRoom('', withRotatedFirstPlayer(gameSetupSettings), true);
    } else {
      startFreshLocalGame(gameSetupSettings);
    }
  }
});

stackPickerModal.addEventListener('click', (event) => {
  if (event.target === stackPickerModal) {
    closeStackPicker();
  }
});

customBoardModal.addEventListener('click', (event) => {
  if (event.target === customBoardModal) {
    closeCustomBoardModal();
  }
});

boardGrid.addEventListener('click', (event) => {
  if (!currentGameState) {
    return;
  }

  const clickedTile = event.target.closest('.tile');
  const clickedInteractive = event.target.closest('.unit-chip, .tile-group-button');

  if (!clickedTile && !clickedInteractive) {
    selectedUnitId = null;
    selectedConvoyUnitIds = null;
    focusedTile = null;
    renderGame(currentGameState);
  }
});

usernameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    // The keyboard's key says "next": go on to the password unless it's already filled in.
    if (!passwordInput.value) {
      event.preventDefault();
      passwordInput.focus();
      return;
    }
    authenticate('login');
  }
});

[usernameInput, passwordInput].forEach((input) => {
  // A stale "wrong password" line goes away as soon as the player starts fixing it.
  input.addEventListener('input', () => {
    if (authError.textContent && !authRequestPending) setAuthError('');
  });
});

passwordInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    authenticate('login');
  }
});

joinRoomInput.addEventListener('input', () => {
  joinRoomInput.value = joinRoomInput.value
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 28);
});

document.addEventListener('keydown', (event) => {
  if (event.repeat) {
    return;
  }

  const activeTagName = document.activeElement?.tagName;
  if (activeTagName === 'INPUT' || activeTagName === 'TEXTAREA') {
    return;
  }

  if (event.key === 'c' || event.key === 'C') {
    if (tryKeyboardCapture()) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
});

registerOfflineWorker();
syncOfflineNotice();
await loadRules();
hydrateLobbySettings();
hydratePersistedAuth();
setAccountPill();
if (!(await restoreSession())) {
  showScreen('login');
  rememberPendingInvite();
} else {
  consumePendingInvite();
}
refreshTurnReminderButtons();
