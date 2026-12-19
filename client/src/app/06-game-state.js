function createArcticIcebergs(map, islands, density = gameSetupSettings.islandDensity) {
  const icebergCount = density === 'scarce'
    ? 2
    : density === 'dense'
      ? 6
      : 4;
  const reserved = getReservedStartingKeys(map);
  const islandKeys = new Set(
    islands
      .flatMap((island) => (island.cells?.length ? island.cells : [{ row: island.row, col: island.col }]))
      .map((cell) => `${cell.row},${cell.col}`),
  );
  const candidates = [];

  for (let row = 0; row < map.gridSize; row += 1) {
    for (let col = 0; col < map.gridSize; col += 1) {
      const key = `${row},${col}`;
      if (reserved.has(key) || islandKeys.has(key)) {
        continue;
      }
      candidates.push({ row, col });
    }
  }

  return shuffleInPlace(candidates).slice(0, icebergCount);
}

function createIslandLayout(settings = gameSetupSettings, mapOverride = null) {
  const normalizedSettings = normalizeGameSetupSettings(settings);
  const activeMapData = mapOverride || resolveMapDataForSettings(settings);

  if (normalizedSettings.objectiveMode === 'harbor_town') {
    const specialIslands = activeMapData.islands.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
    }));
    const specialKeys = new Set(
      specialIslands.flatMap((island) =>
        (island.cells?.length ? island.cells : [{ row: island.row, col: island.col }])
          .map((cell) => `${cell.row},${cell.col}`),
      ),
    );
    getHarborTownApproachChannelKeys().forEach((key) => specialKeys.add(key));
    const randomIslands = createBalancedRandomIslandLayout(activeMapData, { density: 'dense', reservedKeys: specialKeys })
      .filter((island) => !specialKeys.has(`${island.row},${island.col}`))
      .map((island) => ({ ...island, isRocky: true }));
    return [...specialIslands, ...randomIslands];
  }

  if (normalizedSettings.boardLayoutMode === 'open_ocean') {
    if (normalizedSettings.objectiveMode === 'king_of_hill') {
      const centerRow = Math.floor(activeMapData.gridSize / 2);
      const centerCol = Math.floor(activeMapData.gridSize / 2);
      return [{ row: centerRow, col: centerCol, value: 3 }];
    }

    return [];
  }

  if (normalizedSettings.boardLayoutMode === 'three_isles') {
    return THREE_ISLES_TERRITORIES.map((island) => ({ ...island, cells: island.cells.map((cell) => ({ ...cell })) }));
  }

  if (normalizedSettings.boardLayoutMode === 'world_map') {
    return WORLD_MAP_TERRITORIES.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
    }));
  }

  if (normalizedSettings.boardLayoutMode === 'arctic') {
    return createBalancedRandomIslandLayout(activeMapData, { frozen: true });
  }

  if (normalizedSettings.boardLayoutMode === 'custom') {
    return activeMapData.islands.map((island, index) => ({
      row: normalizedSettings.customIslandCells[index].row,
      col: normalizedSettings.customIslandCells[index].col,
      value: island.value,
    }));
  }

  if (!normalizedSettings.randomizeTerrain) {
    return activeMapData.islands.map((island) => ({
      ...island,
      cells: island.cells?.map((cell) => ({ ...cell })) ?? [],
    }));
  }

  return createBalancedRandomIslandLayout(activeMapData);
}

function createInitialLocalGameState(settings = gameSetupSettings) {
  const baseActiveMapData = resolveMapDataForSettings(settings);
  const activeMapData = normalizeGameSetupSettings(settings).objectiveMode === 'harbor_town'
    ? baseActiveMapData
    : augmentLocalMapDataForPlayerCount(baseActiveMapData, settings);
  const normalizedStartingResources = getNormalizedPlayerStartingResources(settings);
  const activePlayers = getLocalPlayerNumbers(settings);
  const zombiePlayers = normalizeGameSetupSettings(settings).objectiveMode === 'zombie'
    ? getNormalizedZombiePlayers(settings)
    : [];
  const isWaveObjective = normalizeGameSetupSettings(settings).objectiveMode === 'gauntlet' || normalizeGameSetupSettings(settings).objectiveMode === 'harbor_town';
  const gauntletFriendlyPlayers = isWaveObjective
    ? (normalizeGameSetupSettings(settings).gauntletStyle === 'coop' ? [1, 2] : [1])
    : undefined;
  const gauntletEnemyPlayers = isWaveObjective
    ? activePlayers.filter((player) => player > (normalizeGameSetupSettings(settings).gauntletStyle === 'coop' ? 2 : 1))
    : undefined;
  const units = [];
  const grid = Array.from({ length: activeMapData.gridSize }, () =>
    Array.from({ length: activeMapData.gridSize }, () => 0),
  );

  const islands = createIslandLayout(settings, activeMapData).map((island) => {
    const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];
    cells.forEach((cell) => {
      grid[cell.row][cell.col] = 1;
    });

    return {
      row: island.row,
      col: island.col,
      value: island.value,
      owner: null,
      hasDock: false,
      hasTower: false,
      storedResources: 0,
      territoryId: island.territoryId,
      territoryName: island.territoryName,
      territoryAbbr: island.territoryAbbr,
      continent: island.continent,
      cells: cells.map((cell) => ({ ...cell })),
      isFrozen: island.isFrozen === true,
      isRocky: island.isRocky === true,
      isFortified: island.isFortified === true,
      isHarborTown: island.isHarborTown === true,
    };
  });
  const hillIsland =
    normalizeGameSetupSettings(settings).objectiveMode === 'king_of_hill'
      ? resolveHillIslandLayout(activeMapData, islands)
      : null;
  if (normalizeGameSetupSettings(settings).boardLayoutMode === 'arctic' && hillIsland) {
    hillIsland.isFrozen = false;
  }
  if (hillIsland) {
    grid[hillIsland.row][hillIsland.col] = 1;
    // A hill made for the match (no island at the centre) is a full island like the rest, as online.
    if (!('owner' in hillIsland)) {
      Object.assign(hillIsland, {
        owner: null, hasDock: false, hasTower: false, storedResources: 0,
        cells: [{ row: hillIsland.row, col: hillIsland.col }],
        isFrozen: false, isRocky: false, isFortified: false, isHarborTown: false,
      });
    }
  }

  const state = {
    turn: 1,
    activePlayer: normalizeGameSetupSettings(settings).firstPlayer || 1,
    firstPlayer: normalizeGameSetupSettings(settings).firstPlayer || 1,
    phase: 'action',
    weatherMode: normalizeGameSetupSettings(settings).weatherMode || 'clear',
    objectiveMode: normalizeGameSetupSettings(settings).objectiveMode,
    winRules: 2,
    cpuDifficulty: normalizeGameSetupSettings(settings).cpuDifficulty,
    cpuLevels: normalizeGameSetupSettings(settings).cpuLevels,
    gauntletRound: isWaveObjective ? (normalizeGameSetupSettings(settings).objectiveMode === 'harbor_town' ? 4 : 1) : undefined,
    gauntletDifficulty: normalizeGameSetupSettings(settings).gauntletDifficulty,
    gauntletStyle: normalizeGameSetupSettings(settings).gauntletStyle,
    gauntletFriendlyPlayers,
    gauntletEnemyPlayers,
    zombiePlayer: zombiePlayers[0] || null,
    zombiePlayers,
    harborTownCaptured: false,
    harborTownRoundTurnCounts: {},
    teamMode: isWaveObjective
      ? normalizeGameSetupSettings(settings).localTeamMode
      : getNormalizedLocalTeamMode(settings),
    teams: isWaveObjective
      ? Object.fromEntries(activePlayers.map((player) => [
          player,
          player <= (normalizeGameSetupSettings(settings).gauntletStyle === 'coop' ? 2 : 1) ? 1 : 2,
        ]))
      : getLocalTeamAssignmentsForSettings(settings),
    seatModes: getNormalizedSeatModes(settings),
    players: getLocalPlayerNumbers(settings).reduce((players, playerNumber) => {
      players[playerNumber] = {
        bank: normalizedStartingResources[playerNumber] ?? activeMapData.startingResources,
      };
      return players;
    }, {}),
    units,
    islands,
    hill: hillIsland
      ? {
          row: hillIsland.row,
          col: hillIsland.col,
          pointsToWin: 5,
        }
      : null,
    hillPoints: createPlayerScoreRecord(getLocalPlayerNumbers(settings)),
    flagPoints: createPlayerScoreRecord(getLocalPlayerNumbers(settings)),
    piratePoints: createPlayerScoreRecord(getLocalPlayerNumbers(settings)),
    flags: createFlagsForState(activeMapData, settings, grid, islands),
    shipyards: activeMapData.shipyards
      .filter((shipyard) => normalizeGameSetupSettings(settings).objectiveMode !== 'gauntlet' || !(gauntletEnemyPlayers || []).includes(shipyard.player))
      .map((shipyard) => ({ ...shipyard })),
    decorativeSailboats: [],
    droppedResources: [],
    grid,
    log: [],
    winner: null,
  };

  if (zombiePlayers.length > 0) {
    state.log.push(`${zombiePlayers.map((playerNumber) => `Player ${playerNumber}`).join(' & ')} begin${zombiePlayers.length > 1 ? '' : 's'} the match as the zombie fleet.`);
  }

  const addStartingForce = (owner, entries) => {
    entries.forEach((entry) => {
      const createdUnit = createUnitFromRules(state, owner, entry.type, entry.row, entry.col, false);
      state.units.push(createdUnit);

      if (entry.type === 'carrier') {
        for (let index = 0; index < activeMapData.carrierStartingPlanes; index += 1) {
          const plane = createUnitFromRules(state, owner, 'plane', entry.row, entry.col, false);
          plane.dockedOnCarrierId = createdUnit.id;
          state.units.push(plane);
        }
      }

      if (entry.type === 'amphibious') {
        for (let index = 0; index < activeMapData.amphStartingHelicopters; index += 1) {
          const helicopter = createUnitFromRules(state, owner, 'helicopter', entry.row, entry.col, false);
          helicopter.dockedOnCarrierId = createdUnit.id;
          state.units.push(helicopter);
        }

        for (let index = 0; index < activeMapData.amphStartingMarines; index += 1) {
          const marine = createUnitFromRules(state, owner, 'marine', entry.row, entry.col, false);
          marine.transportedByUnitId = createdUnit.id;
          state.units.push(marine);
        }
      }
    });
  };

  if (state.objectiveMode === 'harbor_town') {
    const enemyOwner = state.gauntletEnemyPlayers?.[0] || 2;
    state.islands
      .filter((island) => island.isFortified)
      .forEach((island) => {
      island.owner = enemyOwner;
      island.hasDock = true;
      island.hasTower = true;
      island.storedResources = island.value;
    });
    normalizeStructureUnits(state);
    state.decorativeSailboats = createHarborTownSailboats(state);
  }

  const gauntletEnemies = new Set(state.gauntletEnemyPlayers || []);
  getLocalPlayerNumbers(settings).forEach((playerNumber) => {
    if (gauntletEnemies.has(playerNumber)) return;
    addStartingForce(playerNumber, activeMapData.startingUnits[getStartingUnitsKeyForPlayer(playerNumber)] || []);
  });
  if (state.objectiveMode === 'gauntlet') {
    spawnGauntletWave(state, 1);
  } else if (state.objectiveMode === 'harbor_town') {
    spawnGauntletWave(state, 1);
    spawnGauntletWave(state, 2);
    spawnGauntletWave(state, 3);
  }

  if (normalizeGameSetupSettings(settings).boardLayoutMode === 'arctic') {
    createArcticIcebergs(activeMapData, islands, normalizeGameSetupSettings(settings).islandDensity).forEach((iceberg, index) => {
      const createdIceberg = createUnitFromRules(state, 'neutral', 'iceberg', iceberg.row, iceberg.col, false);
      createdIceberg.id = `iceberg-${index}`;
      state.units.push(createdIceberg);
    });
  }

  applyScenarioSetup(state, settings?.scenarioSetup);
  NavalExtras.assignShipNames(state);
  return state;
}

/** Missiles (not gun rounds or torpedoes) can be shot down by a ship's defences. */
function isInterceptableProjectile(projectile) {
  return Boolean(getProjectileProfile(projectile.type).interceptable);
}

/** Submarines carry no air defence, so only surface ships intercept. */
function tileHasDefendingSurfaceShip(state, row, col, owner) {
  return Boolean(state?.units?.some((unit) =>
    unit.row === row && unit.col === col && unit.hp > 0 &&
    (owner === undefined || unit.owner === owner) &&
    NavalExtras.hasShipRadar(unit) && !unit.dockedOnCarrierId && !unit.transportedByUnitId));
}

function applyGameState(state, playerNames, options = {}) {
  // Ships spawned outside the normal action path (waves, turn start) get named here too.
  if (state && isLocalMode()) NavalExtras.assignShipNames(state);
  if (combatResolutionAnimationActive && !options.skipProjectileDelay) {
    const queuedState = cloneGameState(state);
    delete queuedState.pendingHitTileKeys;
    delete queuedState.pendingMissTileKeys;
    delete queuedState.pendingBattleCryTileKeys;
    delete queuedState.pendingFlareTileKeys;
    delete queuedState.pendingProjectileAnimations;
    queuedGameStateApplication = { state: queuedState, playerNames };
    return;
  }

  lastGameStateAppliedAt = Date.now();
  const previousLogLength = currentGameState?.log.length ?? 0;
  const previousState = currentGameState;
  const normalizedState = normalizeStructureUnits(cloneGameState(state));
  if (onlineCpuFallbackTimer) {
    window.clearTimeout(onlineCpuFallbackTimer);
    onlineCpuFallbackTimer = null;
  }
  const turnOrPhaseChanged = Boolean(
    previousState &&
    (previousState.activePlayer !== normalizedState.activePlayer || previousState.phase !== normalizedState.phase)
  );
  const moveEffectDescriptors = getMoveAnimationDescriptors(previousState, normalizedState);
  const hitEffectsByTile = new Map();
  getHitEffectTileKeys(previousState, normalizedState).forEach(({ tileKey, effectType }) => {
    hitEffectsByTile.set(tileKey, effectType);
  });
  ((normalizedState.pendingHitTileKeys || []).filter(Boolean)).forEach((tileKey) => {
    hitEffectsByTile.set(tileKey, 'destroy');
  });
  ((normalizedState.pendingMissTileKeys || []).filter(Boolean)).forEach((tileKey) => {
    if (!hitEffectsByTile.has(tileKey)) {
      hitEffectsByTile.set(tileKey, 'miss');
    }
  });
  ((normalizedState.pendingBattleCryTileKeys || []).filter(Boolean)).forEach((tileKey) => {
    hitEffectsByTile.set(tileKey, 'hooyah');
  });
  ((normalizedState.pendingFlareTileKeys || []).filter(Boolean)).forEach((tileKey) => {
    hitEffectsByTile.set(tileKey, 'flare');
  });
  const projectileAnimations = Array.isArray(normalizedState.pendingProjectileAnimations)
    ? normalizedState.pendingProjectileAnimations
      .filter((entry) => entry && isKnownProjectileType(entry.type))
      .map((entry) => ({ ...entry }))
    : [];
  const projectileAnimationKey = getProjectileAnimationBatchKey(normalizedState, projectileAnimations);
  const projectilesAlreadyPlayed = hasRecentlyPlayedProjectileAnimationBatch(projectileAnimationKey);
  if (projectilesAlreadyPlayed) {
    projectileAnimations.length = 0;
  }
  const missedDiceByTile = new Map();
  (normalizedState.pendingMissTileKeys || []).filter(Boolean).forEach((tileKey) => {
    missedDiceByTile.set(tileKey, (missedDiceByTile.get(tileKey) || 0) + 1);
  });
  missedDiceByTile.forEach((missedDice, tileKey) => {
    const tileProjectiles = projectileAnimations.filter(
      (projectile) => `${projectile.targetRow},${projectile.targetCol}` === tileKey,
    );
    // Rapid-fire weapons draw several rounds per die: count misses in whole dice.
    const perDie = tileProjectiles.map((projectile) => getProjectilesPerDie(projectile.type));
    const projectilesPerDie = perDie.length && perDie.every((count) => count === perDie[0]) ? perDie[0] : 1;
    tileProjectiles
      .slice(-Math.min(tileProjectiles.length, missedDice * projectilesPerDie))
      .forEach((projectile) => {
        projectile.missed = true;
      });
  });
  // A missile that misses a surface ship was shot down by its defences:
  // show an interceptor and a mid-air blast instead of a splash.
  const defenceState = previousState || normalizedState;
  projectileAnimations.forEach((projectile) => {
    // Air-defence missiles burst beside aircraft but strike ships like any other missile.
    projectile.targetIsAircraft = Boolean(defenceState?.units?.some((unit) =>
      unit.row === projectile.targetRow && unit.col === projectile.targetCol && unit.isAircraft &&
      (projectile.targetOwner === undefined || unit.owner === projectile.targetOwner)));
    if (projectile.missed && isInterceptableProjectile(projectile) &&
      tileHasDefendingSurfaceShip(defenceState, projectile.targetRow, projectile.targetCol, projectile.targetOwner)) {
      projectile.intercepted = true;
    }
  });
  missedDiceByTile.forEach((missedDice, tileKey) => {
    const intercepted = projectileAnimations.filter((projectile) => projectile.intercepted && `${projectile.targetRow},${projectile.targetCol}` === tileKey).length;
    if (intercepted >= missedDice && hitEffectsByTile.get(tileKey) === 'miss') {
      hitEffectsByTile.delete(tileKey);
    }
  });
  const hitEffectTileKeys = options.forcedHitEffects || Array.from(hitEffectsByTile.entries()).map(
    ([tileKey, effectType]) => ({
      tileKey,
      effectType,
    }),
  );
  delete normalizedState.pendingHitTileKeys;
  delete normalizedState.pendingMissTileKeys;
  delete normalizedState.pendingBattleCryTileKeys;
  delete normalizedState.pendingFlareTileKeys;
  delete normalizedState.pendingProjectileAnimations;
  if (projectileAnimations.length > 0 && previousState && !options.skipProjectileDelay) {
    rememberProjectileAnimationBatch(projectileAnimationKey);
    combatResolutionAnimationActive = true;
    boardGrid.style.pointerEvents = 'none';
    // The shots resolve exactly once: when they land, or from the watchdog / an
    // animation error, so a glitch in the effects can never leave the board frozen.
    let shotsResolved = false;
    let shotsWatchdog = null;
    const resolveShots = () => {
      if (shotsResolved) return;
      shotsResolved = true;
      window.clearTimeout(shotsWatchdog);
      projectileImpactTimers.delete(shotsWatchdog);
      combatResolutionAnimationActive = false;
      boardGrid.style.pointerEvents = '';
      applyGameState(normalizedState, playerNames, {
        skipProjectileDelay: true,
        forcedHitEffects: hitEffectTileKeys,
      });

      const queuedApplication = queuedGameStateApplication;
      queuedGameStateApplication = null;
      if (queuedApplication) {
        applyGameState(queuedApplication.state, queuedApplication.playerNames);
      }
    };
    shotsWatchdog = window.setTimeout(() => {
      console.warn('Combat animation took too long; resolving the shots.');
      resolveShots();
    }, 9000);
    projectileImpactTimers.add(shotsWatchdog); // cleared with the game if you leave it
    try {
      triggerProjectileAnimations(projectileAnimations, [], resolveShots);
    } catch (error) {
      console.error('Combat animation failed', error);
      resolveShots();
    }
    return;
  }

  if (turnOrPhaseChanged) {
    clearSelectionState();
  }
  const nextCpuPhaseKey = getCpuPhaseActionKey(normalizedState);
  if (cpuPhaseActionKey !== nextCpuPhaseKey) {
    cpuPhaseActionKey = nextCpuPhaseKey;
    cpuPhaseActionCount = 0;
  }
  // Online seats nobody had taken yet: once a name arrives for one, say who joined.
  const openSeatsBefore = previousState && !isLocalMode() ? getOpenOnlineSeats(previousState) : [];
  currentGameState = normalizedState;
  currentPlayerNames = isLocalMode()
    ? getLocalPlayerNamesForSettings(localOpponentType, localCpuDifficulty)
    : (playerNames || currentPlayerNames);
  noteOnlineSeatsFilled(openSeatsBefore);
  formattedLogEntries = []; // formatted when the log is opened
  if (
    isGauntletMode(currentGameState) &&
    currentGameState.gauntletRound &&
    currentGameState.gauntletRound !== lastAnnouncedGauntletRound
  ) {
    lastAnnouncedGauntletRound = currentGameState.gauntletRound;
    const banner = document.createElement('div');
    banner.className = 'gauntlet-round-banner';
    if (isHarborTownFinalBossFight(currentGameState)) {
      banner.classList.add('final-boss-fight');
    }
    banner.textContent = getWaveBannerText(currentGameState);
    document.body.append(banner);
    window.setTimeout(() => banner.remove(), 2500);
  }

  reportBannerText.textContent = 'Log';

  if (
    selectedUnitId &&
    !currentGameState.units.some((unit) => unit.id === selectedUnitId && unit.owner === localPlayerNumber)
  ) {
    selectedUnitId = null;
  }

  if (
    selectedConvoyUnitIds &&
    !selectedConvoyUnitIds.every((unitId) =>
      currentGameState.units.some((unit) => unit.id === unitId && unit.owner === localPlayerNumber),
    )
  ) {
    selectedConvoyUnitIds = null;
  }

  if (
    focusedTile &&
    !currentGameState.units.some((unit) => unit.row === focusedTile.row && unit.col === focusedTile.col)
  ) {
    focusedTile = null;
  }

  setPlayerLeftBanner('');
  if (isLocalMode()) {
    if (localControlledPlayerNumbers.includes(currentGameState.activePlayer)) {
      localPlayerNumber = currentGameState.activePlayer;
    } else if (localControlledPlayerNumbers.length > 0) {
      localPlayerNumber = localControlledPlayerNumbers[0];
    } else {
      localPlayerNumber = localCpuPlayerNumbers.includes(currentGameState.activePlayer)
        ? currentGameState.activePlayer
        : (localCpuPlayerNumbers[0] || 1);
    }
    persistLocalGame();
  } else if (Array.isArray(localControlledPlayerNumbers) && localControlledPlayerNumbers.length > 0) {
    if (localControlledPlayerNumbers.includes(currentGameState.activePlayer)) {
      localPlayerNumber = currentGameState.activePlayer;
    } else {
      localPlayerNumber = localControlledPlayerNumbers[0];
    }
  } else if (Array.isArray(localCpuPlayerNumbers) && localCpuPlayerNumbers.length > 0) {
    localPlayerNumber = localCpuPlayerNumbers.includes(currentGameState.activePlayer)
      ? currentGameState.activePlayer
      : localCpuPlayerNumbers[0];
  }

  getControlledPlayerNumbers().forEach((playerNumber) => {
    pruneAutoAttackTargets(currentGameState, playerNumber);
  });

  const activeMarineRaider = getActiveMarineRaiderBuildUnit(currentGameState);
  if (activeMarineRaider) {
    selectedUnitId = activeMarineRaider.id;
    selectedConvoyUnitIds = null;
    focusedTile = { row: activeMarineRaider.row, col: activeMarineRaider.col };
    pendingBuildPlacementUnitType = null;
  }

  renderGame(currentGameState);
  triggerMoveEffects(moveEffectDescriptors);
  triggerUnitTravelAnimations(moveEffectDescriptors);
  const aftermathState = currentGameState;
  if (projectileAnimations.length > 0) {
    triggerProjectileAnimations(projectileAnimations, hitEffectTileKeys, () => spawnCombatAftermathFx(previousState, aftermathState));
  } else {
    triggerHitEffects(hitEffectTileKeys);
    spawnCombatAftermathFx(previousState, aftermathState);
  }
  scheduleCpuTurnIfNeeded();
}

