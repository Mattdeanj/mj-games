function isKingOfTheHillMode(state) {
  return state?.objectiveMode === 'king_of_hill';
}

function getHillIsland(state) {
  if (!state?.hill) {
    return null;
  }

  return getIslandAtCell(state, state.hill.row, state.hill.col);
}

function getHillController(state) {
  const hillIsland = getHillIsland(state);
  if (!hillIsland || !hillIsland.owner) {
    return null;
  }
  // World Map and Three Isles: the Hill is a territory, and holding it is enough.
  if (WorldMap.isWorldState(state)) {
    return hillIsland.owner;
  }
  if (!hillIsland.hasDock) {
    return null;
  }

  return hillIsland.owner;
}

function logHillControlTransition(previousState, nextState) {
  if (!isKingOfTheHillMode(nextState) || !nextState.hill) {
    return;
  }

  const previousController = getHillController(previousState);
  const nextController = getHillController(nextState);

  if (previousController === nextController) {
    return;
  }

  if (previousController && !nextController) {
    nextState.log.push(`Player ${previousController} lost control of the Hill.`);
    return;
  }

  if (!previousController && nextController) {
    nextState.log.push(`Player ${nextController} captured the Hill.`);
    return;
  }

  if (previousController && nextController) {
    nextState.log.push(`Player ${previousController} lost control of the Hill.`);
    nextState.log.push(`Player ${nextController} captured the Hill.`);
  }
}

function persistLobbySettings() {
  localStorage.setItem(
    LOBBY_SETTINGS_STORAGE_KEY,
    JSON.stringify(gameSetupSettings),
  );
}

/* ---------- Computer skill: one row of five keys per computer fleet ---------- */
const CPU_LEVEL_BLURBS = {
  1: 'Easy. Learning the ropes: makes plenty of mistakes.',
  2: 'Medium. A fair fight: plays sensibly, sometimes slips.',
  3: 'Hard. A real admiral: focuses fire, protects its carriers, masses its armies.',
  4: 'Brutal. Looks a move ahead and keeps its ships out of your best reply.',
  5: 'Merciless. Plays out every shot and missile against your best reply before it commits.',
};

function buildCpuLevelControls() {
  if (!cpuLevelControls || cpuLevelControls.childElementCount) return;
  cpuLevelControls.innerHTML = [2, 3, 4].map((seat) => `
    <div class="cpu-level-row" data-cpu-level-row="${seat}">
      <span class="cpu-level-seat">${getTeamName(seat)}</span>
      <div class="layout-option-list" role="radiogroup" aria-label="${getTeamName(seat)} computer level">
        ${[1, 2, 3, 4, 5].map((level) => `
          <label class="layout-option" for="cpu-level-${seat}-${level}">
            <input id="cpu-level-${seat}-${level}" type="radio" name="cpu-level-${seat}" value="${level}" data-cpu-level-seat="${seat}" aria-label="Level ${level}, ${CPU_LEVEL_NAMES[level]}" />
            <span class="layout-option-copy"><strong>${level}</strong><small>${CPU_LEVEL_BLURBS[level]}</small></span>
          </label>`).join('')}
      </div>
    </div>`).join('');
}

function syncCpuLevelControls() {
  if (!cpuLevelControls) return;
  buildCpuLevelControls();
  const seatModes = getEffectiveLocalSeatModes(gameSetupSettings);
  const seats = getLocalPlayerNumbers(gameSetupSettings);
  cpuLevelControls.querySelectorAll('[data-cpu-level-row]').forEach((row) => {
    const seat = Number(row.dataset.cpuLevelRow);
    const shown = seats.includes(seat) && seatModes[seat] === 'cpu';
    row.hidden = !shown;
    const level = getCpuLevelForSeat(gameSetupSettings, seat);
    const asHard = getCpuLevelPlaysAsHardNote(gameSetupSettings, seat);
    row.querySelectorAll('input[type="radio"]').forEach((input) => {
      input.checked = Number(input.value) === level;
      input.disabled = !shown;
      const value = Number(input.value);
      const blurb = input.closest('.layout-option')?.querySelector('small');
      const text = value >= 4 && asHard ? `${CPU_LEVEL_BLURBS[value]} ${asHard}` : CPU_LEVEL_BLURBS[value];
      if (blurb && blurb.textContent !== text) blurb.textContent = text;
    });
    // The chosen level's line under the keys (22f-lobby.js) follows the new text.
    const list = row.querySelector('.layout-option-list');
    if (list && typeof syncSegmentedHint === 'function') syncSegmentedHint(list);
  });
}

/**
 * Levels 4 and 5 add a look-ahead that doesn't model the world map's army battles or the
 * zombie fleet's infection; there they play as Hard (15e-cpu-elite.js usesCpuElite).
 * The lobby says so rather than promise more than the fleet will do.
 */
function getCpuLevelPlaysAsHardNote(settings, seat) {
  if (settings?.boardLayoutMode === 'world_map') return 'On the world map it plays as Hard.';
  if (settings?.objectiveMode === 'zombie' && getNormalizedZombiePlayers(settings).includes(seat)) {
    return 'As the zombie fleet it plays as Hard.';
  }
  return '';
}

function syncLobbySettingsForm() {
  if (boardLayoutDefaultRadio) {
    boardLayoutDefaultRadio.checked = gameSetupSettings.boardLayoutMode === 'default';
  }
  const harborTownMapLocked = gameSetupSettings.objectiveMode === 'harbor_town';
  boardLayoutRandomRadio.checked = gameSetupSettings.boardLayoutMode === 'random';
  boardLayoutArcticRadio.checked = gameSetupSettings.boardLayoutMode === 'arctic';
  boardLayoutStraitRadio.checked = gameSetupSettings.boardLayoutMode === 'strait';
  randomDensityControls.style.display = gameSetupSettings.boardLayoutMode === 'random' ? 'grid' : 'none';
  arcticDensityControls.style.display = gameSetupSettings.boardLayoutMode === 'arctic' ? 'grid' : 'none';
  islandDensityScarceRadio.checked = gameSetupSettings.islandDensity === 'scarce';
  islandDensityNormalRadio.checked = gameSetupSettings.islandDensity === 'normal';
  islandDensityDenseRadio.checked = gameSetupSettings.islandDensity === 'dense';
  arcticDensityScarceRadio.checked = gameSetupSettings.islandDensity === 'scarce';
  arcticDensityNormalRadio.checked = gameSetupSettings.islandDensity === 'normal';
  arcticDensityDenseRadio.checked = gameSetupSettings.islandDensity === 'dense';
  islandDensityScarceRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'random';
  islandDensityNormalRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'random';
  islandDensityDenseRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'random';
  arcticDensityScarceRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'arctic';
  arcticDensityNormalRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'arctic';
  arcticDensityDenseRadio.disabled = harborTownMapLocked || gameSetupSettings.boardLayoutMode !== 'arctic';
  boardLayoutWorldMapRadio.checked = gameSetupSettings.boardLayoutMode === 'world_map';
  if (boardLayoutThreeIslesRadio) boardLayoutThreeIslesRadio.checked = gameSetupSettings.boardLayoutMode === 'three_isles';
  boardLayoutOpenOceanRadio.checked = gameSetupSettings.boardLayoutMode === 'open_ocean';
  weatherModeClearRadio.checked = gameSetupSettings.weatherMode !== 'foggy' && gameSetupSettings.weatherMode !== 'stormy';
  if (weatherModeStormyRadio) weatherModeStormyRadio.checked = gameSetupSettings.weatherMode === 'stormy';
  weatherModeFoggyRadio.checked = gameSetupSettings.weatherMode === 'foggy';
  boardLayoutCustomRadio.checked = gameSetupSettings.boardLayoutMode === 'custom';
  [
    boardLayoutDefaultRadio,
    boardLayoutRandomRadio,
    boardLayoutArcticRadio,
    boardLayoutStraitRadio,
    boardLayoutWorldMapRadio,
    boardLayoutThreeIslesRadio,
    boardLayoutOpenOceanRadio,
    boardLayoutCustomRadio,
  ].filter(Boolean).forEach((radio) => {
    radio.disabled = harborTownMapLocked;
    const option = radio.closest('.layout-option');
    if (option) {
      option.title = harborTownMapLocked ? 'Harbor Town uses its own dedicated map.' : '';
    }
  });
  if (mapChoiceSection) {
    mapChoiceSection.classList.toggle('setup-section-disabled', harborTownMapLocked);
    mapChoiceSection.setAttribute('aria-disabled', harborTownMapLocked ? 'true' : 'false');
    mapChoiceSection.title = harborTownMapLocked ? 'Harbor Town uses its own dedicated map.' : '';
  }
  if (mapChoiceHelper) {
    mapChoiceHelper.textContent = harborTownMapLocked
      ? 'Harbor Town brings its own map.'
      : 'Where the battle is fought.';
  }
  objectiveModeStandardRadio.checked =
    gameSetupSettings.objectiveMode !== 'domination' &&
    gameSetupSettings.objectiveMode !== 'capture_flag' &&
    gameSetupSettings.objectiveMode !== 'king_of_hill' &&
    gameSetupSettings.objectiveMode !== 'smear_engineer' &&
    gameSetupSettings.objectiveMode !== 'pirate_killer' &&
    gameSetupSettings.objectiveMode !== 'zombie' &&
    gameSetupSettings.objectiveMode !== 'gauntlet' &&
    gameSetupSettings.objectiveMode !== 'harbor_town';
  if (objectiveModeDominationRadio) objectiveModeDominationRadio.checked = gameSetupSettings.objectiveMode === 'domination';
  objectiveModeCaptureFlagRadio.checked = gameSetupSettings.objectiveMode === 'capture_flag';
  objectiveModeKingOfHillRadio.checked = gameSetupSettings.objectiveMode === 'king_of_hill';
  objectiveModeSmearEngineerRadio.checked = gameSetupSettings.objectiveMode === 'smear_engineer';
  objectiveModePirateKillerRadio.checked = gameSetupSettings.objectiveMode === 'pirate_killer';
  objectiveModeZombieRadio.checked = gameSetupSettings.objectiveMode === 'zombie';
  objectiveModeGauntletRadio.checked = gameSetupSettings.objectiveMode === 'gauntlet';
  objectiveModeHarborTownRadio.checked = gameSetupSettings.objectiveMode === 'harbor_town';
  gauntletControls.style.display = (gameSetupSettings.objectiveMode === 'gauntlet' || gameSetupSettings.objectiveMode === 'harbor_town') ? 'grid' : 'none';
  if (gauntletDifficultyOption) {
    gauntletDifficultyOption.style.display = gameSetupSettings.objectiveMode === 'harbor_town' ? 'none' : '';
  }
  gauntletStyleSelect.value = gameSetupSettings.gauntletStyle || 'solo';
  gauntletDifficultySelect.value = gameSetupSettings.gauntletDifficulty || 'normal';
  if (zombiePlayerControls) {
    zombiePlayerControls.style.display = gameSetupSettings.objectiveMode === 'zombie' ? 'grid' : 'none';
  }
  if (zombiePlayerSelect) {
    const playerCount = getNormalizedLocalPlayerCount(gameSetupSettings);
    const zombiePlayers = getNormalizedZombiePlayers(gameSetupSettings);
    const zombieValue = zombiePlayers.join(',');
    zombiePlayerSelect.innerHTML = '';
    getZombiePlayerPresetOptions(playerCount).forEach((players) => {
      const option = document.createElement('option');
      option.value = players.join(',');
      option.textContent = formatZombiePlayerPresetLabel(players);
      zombiePlayerSelect.append(option);
    });
    zombiePlayerSelect.value = zombieValue;
  }
  localPlayerCount2Radio.checked = getNormalizedLocalPlayerCount(gameSetupSettings) === 2;
  localPlayerCount3Radio.checked = getNormalizedLocalPlayerCount(gameSetupSettings) === 3;
  localPlayerCount4Radio.checked = getNormalizedLocalPlayerCount(gameSetupSettings) === 4;
  const gauntletSetupLocked = gameSetupSettings.objectiveMode === 'gauntlet' || gameSetupSettings.objectiveMode === 'harbor_town';
  localPlayerCount2Radio.disabled = gauntletSetupLocked;
  localPlayerCount3Radio.disabled = gauntletSetupLocked;
  localPlayerCount4Radio.disabled = gauntletSetupLocked;
  [localPlayerCount2Radio, localPlayerCount3Radio, localPlayerCount4Radio].forEach((radio) => {
    const option = radio.closest('.layout-option');
    if (option) {
      option.style.opacity = gauntletSetupLocked ? '0.45' : '';
      option.title = gauntletSetupLocked ? 'Gauntlet player count is set by Solo/Co-op and Normal/Extreme.' : '';
    }
  });
  const seatModes = getNormalizedSeatModes(gameSetupSettings);
  const playerStartingResources = getNormalizedPlayerStartingResources(gameSetupSettings);
  if (onlineSeatModeControls) {
    onlineSeatModeControls.style.display = 'grid';
  }
  onlineSeatModeSelects.forEach((select) => {
    const playerNumber = Number(select.dataset.seatModeSelect);
    const isVisible = playerNumber <= getNormalizedLocalPlayerCount(gameSetupSettings);
    select.value = seatModes[playerNumber] || 'online';
    select.disabled = !isVisible;
    const option = select.closest('.layout-option');
    if (option) {
      option.style.display = isVisible ? '' : 'none';
    }
  });
  playerStartingResourceInputs.forEach((input) => {
    const playerNumber = Number(input.dataset.playerStartingResources);
    const isVisible = playerNumber <= getNormalizedLocalPlayerCount(gameSetupSettings);
    input.value = String(playerStartingResources[playerNumber] ?? getDefaultStartingResourcesForSettings(gameSetupSettings));
    input.disabled = !isVisible;
    const option = input.closest('.layout-option');
    if (option && playerNumber !== 1) {
      option.style.display = isVisible ? '' : 'none';
    }
  });
  const validTeamModes = new Set(getValidLocalTeamModes(getNormalizedLocalPlayerCount(gameSetupSettings)));
  const showTeamModeControls = getNormalizedLocalPlayerCount(gameSetupSettings) > 2;
  const zombieTeamsLocked = gameSetupSettings.objectiveMode === 'zombie';
  const teamsLocked = zombieTeamsLocked || gauntletSetupLocked;
  if (localTeamModeControls) {
    localTeamModeControls.style.display = showTeamModeControls ? 'grid' : 'none';
    localTeamModeControls.style.opacity = teamsLocked ? '0.45' : '';
    localTeamModeControls.style.pointerEvents = teamsLocked ? 'none' : '';
    localTeamModeControls.setAttribute('aria-disabled', teamsLocked ? 'true' : 'false');
    localTeamModeControls.title = zombieTeamsLocked
      ? 'Zombie Fleet automatically teams all survivors against the selected zombie players.'
      : gauntletSetupLocked
        ? 'The Gauntlet automatically teams the co-op players against every enemy CPU.'
        : '';
  }
  localTeamModeRadios.forEach((radio) => {
    radio.checked = gameSetupSettings.localTeamMode === radio.value;
    radio.disabled = teamsLocked || !validTeamModes.has(radio.value) || !showTeamModeControls;
    const option = radio.closest('.layout-option');
    if (option) {
      option.style.display = validTeamModes.has(radio.value) && showTeamModeControls ? '' : 'none';
    }
  });
  syncCpuLevelControls();

  const requiredIslands = currentMapData?.islands?.length ?? 0;
  const selectedCount = gameSetupSettings.customIslandCells?.length ?? 0;
  const isReady = isCustomBoardReady(gameSetupSettings);
  customLayoutControls.classList.toggle('visible', gameSetupSettings.boardLayoutMode === 'custom');
  customLayoutStatus.textContent =
    selectedCount === 0
      ? `No custom board saved yet. Select ${requiredIslands} island tiles.`
      : selectedCount === requiredIslands && !isReady
      ? 'An island sits on a fleet\'s starting yard. Edit the board to move it.'
      : `${selectedCount}/${requiredIslands} island tiles selected.`;
  customLayoutStatus.classList.toggle('ready', isReady);
  if (startGameButton) {
    const hasRemoteSeat = getLocalPlayerNumbers(gameSetupSettings).some(
      (playerNumber) => playerNumber > 1 && getSeatModeForPlayer(gameSetupSettings, playerNumber) === 'online',
    );
    startGameButton.textContent = hasRemoteSeat ? 'Open room ▸' : 'Start ▸';
  }
}

function hydrateLobbySettings() {
  const saved = localStorage.getItem(LOBBY_SETTINGS_STORAGE_KEY);
  if (!saved) {
    gameSetupSettings = normalizeGameSetupSettings();
    syncLobbySettingsForm();
    return;
  }

  try {
    gameSetupSettings = normalizeGameSetupSettings(JSON.parse(saved));
  } catch {
    gameSetupSettings = normalizeGameSetupSettings();
  }

  syncLobbySettingsForm();
}

function getSavedLocalGames() {
  const legacySave = localStorage.getItem(LOCAL_GAME_STORAGE_KEY);
  const saved = localStorage.getItem(LOCAL_GAMES_STORAGE_KEY);

  let localGames = [];
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        localGames = parsed.filter((game) => game?.id && game?.state);
      }
    } catch {
      localGames = [];
    }
  }

  if (legacySave) {
    try {
      const parsed = JSON.parse(legacySave);
      if (parsed?.state) {
        const migratedId = normalizeRoomName(parsed.id) || NAVY_ROOM_NAMES[0];
        if (!localGames.some((game) => game.id === migratedId)) {
          localGames.push({
            id: migratedId,
            ...parsed,
          });
        }
      }
    } catch {
      // Ignore bad legacy saves.
    }
    localStorage.removeItem(LOCAL_GAME_STORAGE_KEY);
    localStorage.setItem(LOCAL_GAMES_STORAGE_KEY, JSON.stringify(localGames));
  }

  return localGames;
}

function setSavedLocalGames(localGames) {
  localStorage.setItem(LOCAL_GAMES_STORAGE_KEY, JSON.stringify(localGames));
}

function removeSavedLocalGame(roomId = currentRoomId) {
  cancelPendingLocalGameSave(); // a queued save must not bring the game back
  const normalizedRoomId = normalizeRoomName(roomId);
  if (!normalizedRoomId) {
    return;
  }
  const remainingGames = getSavedLocalGames().filter((game) => normalizeRoomName(game.id) !== normalizedRoomId);
  setSavedLocalGames(remainingGames);
}

function clearLocalGameStorage() {
  localStorage.removeItem(LOCAL_GAME_STORAGE_KEY);
  localStorage.removeItem(LOCAL_GAMES_STORAGE_KEY);
}

