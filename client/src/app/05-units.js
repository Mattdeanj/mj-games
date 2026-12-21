function getLocallyUnavailableRoomNames() {
  const localRoomIds = getSavedLocalGames().map((game) => normalizeRoomName(game.id));
  const remoteRoomIds = [
    ...cachedOpenRooms.map((room) => normalizeRoomName(room.id)),
    ...cachedActiveOnlineGames.map((game) => normalizeRoomName(game.id)),
  ];
  return new Set([...localRoomIds, ...remoteRoomIds].filter(Boolean));
}

function generateLocalRoomId() {
  const unavailable = getLocallyUnavailableRoomNames();
  for (const candidate of NAVY_ROOM_NAMES) {
    if (!unavailable.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/*
 * Saving rewrote every saved game to localStorage after every single action: a
 * big synchronous JSON round trip that grows with the board and the log, and a
 * full storage quota threw mid-update and froze the game. Saves now happen at
 * most every couple of seconds (and when the app is backgrounded), and a failed
 * save is skipped instead of breaking the turn.
 */
let persistLocalGameTimer = null;
function persistLocalGame() {
  if (persistLocalGameTimer) return;
  persistLocalGameTimer = window.setTimeout(() => {
    persistLocalGameTimer = null;
    persistLocalGameNow();
  }, 2000);
}
function cancelPendingLocalGameSave() {
  if (persistLocalGameTimer) window.clearTimeout(persistLocalGameTimer);
  persistLocalGameTimer = null;
}
function flushLocalGameSave() {
  if (!persistLocalGameTimer) return;
  window.clearTimeout(persistLocalGameTimer);
  persistLocalGameTimer = null;
  persistLocalGameNow();
}
window.addEventListener('pagehide', flushLocalGameSave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushLocalGameSave();
});

function persistLocalGameNow() {
  // Left the game since the save was queued: the exit path already handled it.
  if (!isLocalMode() || !currentGameState) return;
  try {
    persistLocalGameUnsafe();
  } catch (error) {
    console.warn('Could not save the local game:', error);
  }
}

function persistLocalGameUnsafe() {
  if (!isLocalMode() || !currentGameState) {
    removeSavedLocalGame();
    return;
  }

  if (currentGameState.winner || !currentRoomId) {
    removeSavedLocalGame();
    return;
  }

  // One save per mission: every fresh start of the guided game (or a campaign mission) used
  // to leave its abandoned run behind as another card at the top of the lobby.
  const mission = currentGameState.campaignMission;
  const localGames = getSavedLocalGames().filter(
    (game) => normalizeRoomName(game.id) !== normalizeRoomName(currentRoomId)
      && !(mission && game.state?.campaignMission === mission),
  );
  localGames.unshift({
      id: currentRoomId,
      state: currentGameState,
      autoAttackTargets: serializeAutoAttackTargets(),
      settings: gameSetupSettings,
      localPlayerNumber,
      currentPlayerNames,
      localExitScreen,
      localOpponentType,
      localCpuDifficulty,
      scenario: getSavedMissionRecord(currentGameState),
      updatedAt: new Date().toISOString(),
    });
  setSavedLocalGames(localGames);
}

function clearSelectionState() {
  threatPreviewUnitId = null;
  armedAttackTargetId = null;
  selectedUnitId = null;
  selectedConvoyUnitIds = null;
  focusedTile = null;
  pendingSpecialWeaponAction = null;
  pendingBuildPlacementUnitType = null;
}

function clearLocalUndoMove() {
  localUndoMoveState = null;
}

function setLocalUndoMoveState(state) {
  localUndoMoveState = cloneGameState(state);
}

function applyLocalResolvedState(nextState, options = {}) {
  if (!options.preserveUndoMove) {
    clearLocalUndoMove();
  }
  if (options.credit && currentGameState) {
    NavalExtras.creditCombat(options.previousState || currentGameState, nextState, options.credit);
  }
  NavalExtras.assignShipNames(nextState);
  NavalExtras.trimLog(nextState);
  applyGameState(nextState, { ...LOCAL_PLAYER_NAMES });
}

function canShowUndoMoveButton(state = currentGameState) {
  if (!state || state.winner) {
    return false;
  }

  if (isLocalMode()) {
    return Boolean(localUndoMoveState) && localControlledPlayerNumbers.includes(state.activePlayer);
  }

  return (
    Boolean(multiplayerUndoMovePlayer) &&
    multiplayerUndoMovePlayer === state.activePlayer &&
    localControlledPlayerNumbers.includes(multiplayerUndoMovePlayer)
  );
}

function resetGameSessionState() {
  flushLocalGameSave(); // save the game you're leaving before its state is cleared
  activeScenario = null;
  stopVictoryCelebration();
  clearCpuFogSightings(); // the computers' last sightings belong to the game being left (15f-cpu-fog.js)
  clearSelectionState();
  autoAttackTargetIdsByPlayer.clear();
  lastAnnouncedGauntletRound = null;
  clearLocalUndoMove();
  combatResolutionAnimationActive = false;
  queuedGameStateApplication = null;
  recentlyPlayedProjectileAnimationKeys.clear();
  projectileImpactTimers.forEach((timer) => window.clearTimeout(timer));
  projectileImpactTimers.clear();
  if (boardGrid) {
    boardGrid.style.pointerEvents = '';
  }
  multiplayerUndoMovePlayer = null;
  localPlayerNumber = null;
  localControlledPlayerNumbers = [];
  localCpuPlayerNumbers = [];
  lastLocalSightSeat = null;
  localOpponentType = 'human';
  localCpuDifficulty = 'medium';
  currentRoomId = null;
  pendingJoinRoomId = null;
  pendingJoinSettings = null;
  pendingCreateRoomRequested = false;
  currentGameState = null;
  cpuPhaseActionKey = '';
  cpuPhaseActionCount = 0;
  currentPlayerNames = { 1: null, 2: null, 3: null, 4: null };
  formattedLogEntries = [];
  reportQueue = [];
  if (cpuTurnTimer) {
    window.clearTimeout(cpuTurnTimer);
    cpuTurnTimer = null;
  }
  if (onlineCpuFallbackTimer) {
    window.clearTimeout(onlineCpuFallbackTimer);
    onlineCpuFallbackTimer = null;
  }
  cpuThinking = false;
  clearRoomJoinStatus();
  shareRoomBox.style.display = 'none';
  setPlayerLeftBanner('');
  setConnectionBanner('');
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  syncRoomLabels();
}

function isHumanPlayerOwner(owner) {
  return owner === 1 || owner === 2 || owner === 3 || owner === 4;
}

function isPirateOwner(owner, unitType = null) {
  return owner === 'pirate' || (owner === 3 && unitType === 'pirate');
}

function isNeutralOwner(owner, unitType = null) {
  return owner === 'neutral' || (owner === 3 && unitType === 'iceberg');
}

function cloneGameState(state) {
  const playerNumbers = getPlayerNumbersFromState(state);
  return {
    ...state,
    players: playerNumbers.reduce((players, playerNumber) => {
      players[playerNumber] = { ...state.players[playerNumber] };
      return players;
    }, {}),
    teams: { ...(state.teams || {}) },
    seatModes: { ...(state.seatModes || {}) },
    units: state.units.map((unit) => ({ ...unit })),
    islands: state.islands.map((island) => ({ ...island })),
    flags: (state.flags || []).map((flag) => ({ ...flag })),
    hill: state.hill ? { ...state.hill } : null,
    hillPoints: createPlayerScoreRecord(playerNumbers, state.hillPoints),
    flagPoints: createPlayerScoreRecord(playerNumbers, state.flagPoints),
    piratePoints: createPlayerScoreRecord(playerNumbers, state.piratePoints),
    shipyards: (state.shipyards || []).map((shipyard) => ({ ...shipyard })),
    decorativeSailboats: (state.decorativeSailboats || []).map((sailboat) => ({ ...sailboat })),
    harborTownRoundTurnCounts: state.harborTownRoundTurnCounts ? { ...state.harborTownRoundTurnCounts } : undefined,
    droppedResources: state.droppedResources.map((pile) => ({ ...pile })),
    grid: state.grid.map((row) => [...row]),
    log: [...state.log],
  };
}

function getHarborTownSailboatWaterTiles(state) {
  if (state?.objectiveMode !== 'harbor_town') {
    return [];
  }

  const candidates = new Map();
  (state.islands || [])
    .filter((island) => island.isHarborTown)
    .flatMap((island) => island.cells?.length ? island.cells : [{ row: island.row, col: island.col }])
    .forEach((cell) => {
      [
        { row: cell.row - 1, col: cell.col },
        { row: cell.row - 1, col: cell.col + 1 },
        { row: cell.row + 1, col: cell.col },
        { row: cell.row + 1, col: cell.col - 1 },
        { row: cell.row, col: cell.col - 1 },
        { row: cell.row + 1, col: cell.col + 1 },
        { row: cell.row, col: cell.col + 1 },
        { row: cell.row - 1, col: cell.col - 1 },
      ].forEach((candidate) => {
        if (
          candidate.row >= 0 &&
          candidate.row < state.grid.length &&
          candidate.col >= 0 &&
          candidate.col < (state.grid[candidate.row]?.length || 0) &&
          state.grid[candidate.row][candidate.col] === 0
        ) {
          candidates.set(`${candidate.row},${candidate.col}`, candidate);
        }
      });
    });

  return Array.from(candidates.values()).sort((a, b) => a.row - b.row || a.col - b.col);
}

function createHarborTownSailboats(state) {
  const harborWaterTiles = getHarborTownSailboatWaterTiles(state);
  const preferredIndexes = [0, 2, 4, 6, 8, 10];
  return preferredIndexes
    .map((index, sailboatIndex) => {
      const tile = harborWaterTiles[index % harborWaterTiles.length];
      return tile
        ? {
            id: `harbor-sailboat-${sailboatIndex + 1}`,
            row: tile.row,
            col: tile.col,
            facingDegrees: sailboatIndex % 2 === 0 ? 90 : 270,
          }
        : null;
    })
    .filter(Boolean);
}

function ensureHarborTownSailboats(state) {
  if (state?.objectiveMode === 'harbor_town' && (!state.decorativeSailboats || state.decorativeSailboats.length === 0)) {
    state.decorativeSailboats = createHarborTownSailboats(state);
  }
}

function resolveHarborTownSailboatDrift(state) {
  if (state?.objectiveMode !== 'harbor_town') {
    return state;
  }

  const nextState = cloneGameState(state);
  ensureHarborTownSailboats(nextState);
  const harborWaterTiles = getHarborTownSailboatWaterTiles(nextState);
  if (!nextState.decorativeSailboats || harborWaterTiles.length === 0) {
    return nextState;
  }

  const waterTileKeys = new Set(harborWaterTiles.map((tile) => `${tile.row},${tile.col}`));
  const occupied = new Set();
  nextState.decorativeSailboats = nextState.decorativeSailboats.map((sailboat, index) => {
    const candidates = [
      { row: sailboat.row, col: sailboat.col + 1 },
      { row: sailboat.row + 1, col: sailboat.col },
      { row: sailboat.row, col: sailboat.col - 1 },
      { row: sailboat.row - 1, col: sailboat.col },
    ].filter((candidate) => waterTileKeys.has(`${candidate.row},${candidate.col}`));
    const openCandidates = candidates.filter((candidate) => !occupied.has(`${candidate.row},${candidate.col}`));
    const destination = openCandidates[(state.turn + state.activePlayer + index) % Math.max(openCandidates.length, 1)] || sailboat;
    occupied.add(`${destination.row},${destination.col}`);

    return {
      ...sailboat,
      row: destination.row,
      col: destination.col,
      facingDegrees: destination.row === sailboat.row && destination.col === sailboat.col
        ? sailboat.facingDegrees
        : getMovementFacingDegrees(sailboat.row, sailboat.col, destination.row, destination.col),
    };
  });

  return nextState;
}

function pruneProjectileAnimationBatchMemory(now = Date.now()) {
  recentlyPlayedProjectileAnimationKeys.forEach((expiresAt, key) => {
    if (expiresAt <= now) {
      recentlyPlayedProjectileAnimationKeys.delete(key);
    }
  });
}

function getProjectileAnimationBatchKey(state, projectiles) {
  if (!state || !Array.isArray(projectiles) || projectiles.length === 0) {
    return '';
  }

  const log = Array.isArray(state.log) ? state.log : [];
  return JSON.stringify({
    room: currentRoomId || 'local',
    turn: state.turn,
    activePlayer: state.activePlayer,
    phase: state.phase,
    logLength: log.length,
    lastLog: log[log.length - 1] || '',
    projectiles: projectiles.map((projectile) => ({
      type: projectile.type,
      attackerRow: projectile.attackerRow,
      attackerCol: projectile.attackerCol,
      targetRow: projectile.targetRow,
      targetCol: projectile.targetCol,
      attackerOwner: projectile.attackerOwner,
      targetOwner: projectile.targetOwner,
      sequenceIndex: projectile.sequenceIndex ?? 0,
      sequenceCount: projectile.sequenceCount ?? 1,
    })),
  });
}

function hasRecentlyPlayedProjectileAnimationBatch(key) {
  if (!key) {
    return false;
  }

  const now = Date.now();
  pruneProjectileAnimationBatchMemory(now);
  return recentlyPlayedProjectileAnimationKeys.has(key);
}

function rememberProjectileAnimationBatch(key) {
  if (!key) {
    return;
  }

  pruneProjectileAnimationBatchMemory();
  recentlyPlayedProjectileAnimationKeys.set(key, Date.now() + 30000);
}

function getNextUnitId(state, owner, type) {
  let maxIndex = -1;
  const prefix = `p${owner}-${type}-`;

  state.units.forEach((unit) => {
    if (!unit.id.startsWith(prefix)) {
      return;
    }

    const parsedIndex = Number(unit.id.slice(prefix.length));
    if (Number.isFinite(parsedIndex)) {
      maxIndex = Math.max(maxIndex, parsedIndex);
    }
  });

  return `p${owner}-${type}-${maxIndex + 1}`;
}

function createUnitFromRules(state, owner, type, row, col, hasActed) {
  const rule = currentUnitRules?.[type];
  if (!rule) {
    throw new Error(`Missing unit rule for ${type}`);
  }

  return {
    id: getNextUnitId(state, owner, type),
    type,
    owner,
    hp: rule.hp,
    maxHp: rule.hp,
    row,
    col,
    cargo: 0,
    hasActed,
    isAircraft: Boolean(rule.isAircraft),
    dockedOnCarrierId: undefined,
    transportedByUnitId: undefined,
    repairedThisTurn: false,
    movedThisTurn: false,
    attackedThisTurn: false,
    carryingFlagOwner: undefined,
    carryingSealTeamId: undefined,
    torpedoLoaded: Boolean(rule.startsWithTorpedo), // submarines come with one torpedo
    tomahawkLoaded: false,
    tomahawkCharges: rule.startsWithTomahawk ? 1 : 0, // destroyers come with one Tomahawk
    mineLoaded: Boolean(rule.startsWithMine), // frigates come with one mine
    specialCharges: NavalExtras.getSpecialWeaponCharges(type), // cruiser SM-6s, F/A-18 Harpoon, B-2 JASSM, F-35 sensor link
    flareLoaded: Boolean(rule.startsWithFlare), // B-2: comes with one set of flares
    admiralLoaded: false,
    convoyAttackBonus: false,
    bridgeForUnitId: undefined,
    raiderBuildReady: false,
    submerged: false,
    facingDegrees: 0,
  };
}

function isNavalShipType(unitOrType) {
  const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
  return type === 'carrier' ||
    type === 'battleship' ||
    type === 'destroyer' ||
    type === 'cruiser' ||
    type === 'frigate' ||
    type === 'submarine' ||
    type === 'amphibious' ||
    type === 'swcc' ||
    type === 'pirate';
}

function isInfantryAttackType(unitOrType) {
  const type = typeof unitOrType === 'string' ? unitOrType : unitOrType?.type;
  return type === 'marine' || type === 'marine_raider' || type === 'seal';
}

function getAttachedFlagBridge(state, carrierId) {
  return state.units.find((unit) => unit.type === 'flag_bridge' && unit.bridgeForUnitId === carrierId) || null;
}

function hasAdmiralAttackAura(state, unit) {
  if (!state || !unit || !isNavalShipType(unit)) {
    return false;
  }
  return state.units.some((candidate) =>
    candidate.owner === unit.owner &&
    candidate.row === unit.row &&
    candidate.col === unit.col &&
    candidate.admiralLoaded &&
    (candidate.type === 'carrier' || candidate.type === 'battleship')
  );
}

function createFlagBridgeForCarrier(state, carrier) {
  const bridge = createUnitFromRules(state, carrier.owner, 'flag_bridge', carrier.row, carrier.col, true);
  bridge.id = `${carrier.id}-flag-bridge`;
  bridge.bridgeForUnitId = carrier.id;
  bridge.hasActed = true;
  bridge.movedThisTurn = true;
  bridge.attackedThisTurn = true;
  return bridge;
}

function isCaptureFlagMode(state) {
  return state?.objectiveMode === 'capture_flag';
}

function isSmearEngineerMode(state) {
  return state?.objectiveMode === 'smear_engineer';
}

function isArcticHillIsland(state, island) {
  if (!state || !island) {
    return false;
  }

  const cells = island.cells?.length ? island.cells : [{ row: island.row, col: island.col }];

  if (isKingOfTheHillMode(state) && state.hill) {
    return cells.some((cell) => cell.row === state.hill?.row && cell.col === state.hill?.col);
  }

  return false;
}

function isPirateKillerMode(state) {
  return state?.objectiveMode === 'pirate_killer';
}

function isZombieMode(state) {
  return state?.objectiveMode === 'zombie';
}

function isGauntletMode(state) {
  return state?.objectiveMode === 'gauntlet' || state?.objectiveMode === 'harbor_town';
}

function isHarborTownMode(state) {
  return state?.objectiveMode === 'harbor_town';
}

function getHarborTownDisplayRound(state) {
  if (!isHarborTownMode(state) || !state.harborTownCaptured) {
    return null;
  }
  return Math.max(1, (state.gauntletRound || 5) - 4);
}

function isHarborTownFinalBossFight(state) {
  return isHarborTownMode(state) && state.harborTownCaptured && (state.gauntletRound || 0) >= 10;
}

function getWaveBannerText(state) {
  const roundWords = ['ZERO','ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN'];
  if (isHarborTownMode(state)) {
    if (isHarborTownFinalBossFight(state)) {
      return 'FINAL BOSS FIGHT';
    }
    const harborRound = getHarborTownDisplayRound(state);
    if (!harborRound) {
      return 'TAKE HARBOR TOWN';
    }
    return `ROUND ${roundWords[harborRound] || harborRound}`;
  }
  return `ROUND ${roundWords[state.gauntletRound] || state.gauntletRound}`;
}

function getWaveLogLabel(state, round) {
  if (isHarborTownMode(state)) {
    return round >= 10 ? 'HARBOR TOWN: Final boss fight' : round < 5 ? 'HARBOR TOWN: Harbor guard' : `HARBOR TOWN: Round ${round - 4}`;
  }
  return `THE GAUNTLET: Round ${round}`;
}

function getZombiePlayersFromState(state) {
  if (!isZombieMode(state)) {
    return [];
  }

  const source = Array.isArray(state?.zombiePlayers) && state.zombiePlayers.length > 0
    ? state.zombiePlayers
    : (state?.zombiePlayer ? [state.zombiePlayer] : []);

  return source
    .map((playerNumber) => Number(playerNumber))
    .filter((playerNumber, index, array) =>
      isHumanPlayerOwner(playerNumber) && array.indexOf(playerNumber) === index
    )
    .sort((a, b) => a - b);
}

function isZombieOwner(state, owner) {
  return getZombiePlayersFromState(state).includes(owner);
}

function shouldShowZombieMistForUnit(state, unit) {
  return Boolean(
    state &&
    unit &&
    isZombieOwner(state, unit.owner) &&
    (isNavalShipType(unit) || unit.isAircraft)
  );
}

function isFlagObjectiveMode(state) {
  return isCaptureFlagMode(state) || isSmearEngineerMode(state);
}

function isEligibleFlagCarrier(unit) {
  return Boolean(unit) && !unit.isAircraft && !getUnitRule(unit).isStructure;
}

function getFlagForOwner(state, owner) {
  return state?.flags?.find((flag) => flag.owner === owner);
}

function getLooseFlagAtTile(state, row, col) {
  return state?.flags?.find(
    (flag) => !flag.carriedByUnitId && flag.row === row && flag.col === col,
  );
}

function getAlliedShipyardAtTile(state, owner, row, col) {
  return (state?.shipyards || []).find(
    (shipyard) =>
      shipyard.row === row &&
      shipyard.col === col &&
      areOwnersAllied(state, shipyard.player, owner),
  ) || null;
}

function syncCarriedFlagToUnit(state, unit) {
  const flag = unit?.carryingFlagOwner ? (state?.flags || []).find((candidate) => candidate.carriedByUnitId === unit.id) : null;
  if (flag) {
    flag.row = unit.row;
    flag.col = unit.col;
  }
}

function resolveFlagInteractions(state, movedUnits) {
  if (!isFlagObjectiveMode(state) || movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!isEligibleFlagCarrier(unit)) {
    return;
  }

  if (unit.type === 'submarine' && unit.submerged) {
    return;
  }

  if (unit.carryingFlagOwner) {
    const carriedFlag = getFlagForOwner(state, unit.carryingFlagOwner);
    if (carriedFlag) {
      carriedFlag.row = unit.row;
      carriedFlag.col = unit.col;
    }
  } else {
    const looseFlag = getLooseFlagAtTile(state, unit.row, unit.col);
    if (
      looseFlag &&
      getTileUnits(state, unit.row, unit.col).length === 1 &&
      !(
        areOwnersAllied(state, looseFlag.owner, unit.owner) &&
        looseFlag.homeRow === looseFlag.row &&
        looseFlag.homeCol === looseFlag.col
      )
    ) {
      unit.carryingFlagOwner = looseFlag.owner;
      looseFlag.carriedByUnitId = unit.id;
      looseFlag.row = unit.row;
      looseFlag.col = unit.col;
      state.log.push(
        looseFlag.owner === 'engineer'
          ? `Player ${unit.owner} ${unit.type} picked up the Engineer flag.`
          : `Player ${unit.owner} ${unit.type} picked up Player ${looseFlag.owner}'s flag.`,
      );
    }
  }

  if (!unit.carryingFlagOwner) {
    return;
  }

  if (isSmearEngineerMode(state)) {
    return;
  }

  const carriedFlag = getFlagForOwner(state, unit.carryingFlagOwner);
  const alliedShipyard = getAlliedShipyardAtTile(state, unit.owner, unit.row, unit.col);
  if (!carriedFlag || !alliedShipyard) {
    return;
  }

  if (!areOwnersAllied(state, carriedFlag.owner, unit.owner)) {
    state.winner = unit.owner;
    state.log.push(`Player ${unit.owner} returned Player ${carriedFlag.owner}'s flag to their shipyard and wins.`);
    return;
  }

  carriedFlag.carriedByUnitId = undefined;
  carriedFlag.row = carriedFlag.homeRow;
  carriedFlag.col = carriedFlag.homeCol;
  unit.carryingFlagOwner = undefined;
  state.log.push(`Player ${unit.owner} returned their flag to base.`);
}

function resolveSealPickup(state, movedUnits) {
  if (movedUnits.length !== 1) {
    return;
  }

  const unit = movedUnits[0];
  if (!canUnitTransportSeal(unit) || unit.carryingSealTeamId) {
    return;
  }

  if (isSubmergedSubmarine(unit)) {
    return;
  }

  const looseSeal = state.units.find(
    (candidate) =>
      candidate.type === 'seal' &&
      !candidate.transportedByUnitId &&
      candidate.owner === unit.owner &&
      candidate.row === unit.row &&
      candidate.col === unit.col &&
      candidate.id !== unit.id,
  );

  if (!looseSeal) {
    return;
  }

  if (unit.type === 'swcc' && getTransportedInfantryCountForUnit(state, unit.id) >= 1) {
    return;
  }

  looseSeal.transportedByUnitId = unit.id;
  looseSeal.row = unit.row;
  looseSeal.col = unit.col;
  unit.carryingSealTeamId = looseSeal.id;
  state.log.push(`Player ${unit.owner} ${unit.type} picked up a SEAL Team.`);
}

function autoLoadLooseSealsForPlayer(state, player) {
  for (let index = state.units.length - 1; index >= 0; index -= 1) {
    const unit = state.units[index];
    if (
      unit.owner !== player ||
      !canUnitTransportSeal(unit) ||
      unit.carryingSealTeamId ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId
    ) {
      continue;
    }

    if (isSubmergedSubmarine(unit)) {
      continue;
    }

    const looseSeal = state.units.find(
      (candidate) =>
        candidate.type === 'seal' &&
        !candidate.transportedByUnitId &&
        candidate.owner === unit.owner &&
        candidate.row === unit.row &&
        candidate.col === unit.col &&
        candidate.id !== unit.id,
    );

    if (!looseSeal) {
      continue;
    }

    if (unit.type === 'swcc' && getTransportedInfantryCountForUnit(state, unit.id) >= 1) {
      continue;
    }

    looseSeal.transportedByUnitId = unit.id;
    looseSeal.row = unit.row;
    looseSeal.col = unit.col;
    unit.carryingSealTeamId = looseSeal.id;
    state.log.push(`Player ${unit.owner} ${unit.type} auto-loaded a SEAL Team at turn start.`);
  }
}

function getReservedStartingKeys(map = currentMapData) {
  const reserved = new Set();

  map.shipyards.forEach((shipyard) => {
    reserved.add(`${shipyard.row},${shipyard.col}`);
  });

  Object.values(map.startingUnits || {}).forEach((entries) => {
    (entries || []).forEach((entry) => {
      if (entry) {
        reserved.add(`${entry.row},${entry.col}`);
      }
    });
  });

  return reserved;
}

function getRequiredCustomIslandCount() {
  return currentMapData?.islands?.length ?? 0;
}

// The board a custom layout is laid on: the map with the yards and fleets of every seat in the game (a 3rd and 4th
// fleet start mid-edge), as the game itself and the server build it (createInitialLocalGameState, createInitialGameState).
function getCustomBoardMapData(settings = gameSetupSettings) {
  return currentMapData ? augmentLocalMapDataForPlayerCount(currentMapData, settings) : currentMapData;
}

function isReservedCustomTile(row, col, settings = gameSetupSettings) {
  return getReservedStartingKeys(getCustomBoardMapData(settings)).has(`${row},${col}`);
}

function isCustomBoardReady(settings = gameSetupSettings) {
  const normalizedSettings = normalizeGameSetupSettings(settings);
  if (normalizedSettings.boardLayoutMode !== 'custom') {
    return false;
  }

  const requiredCount = getRequiredCustomIslandCount();
  if (normalizedSettings.customIslandCells.length !== requiredCount) {
    return false;
  }

  const seen = new Set();
  return normalizedSettings.customIslandCells.every((cell) => {
    const inBounds =
      cell.row >= 0 &&
      cell.row < currentMapData.gridSize &&
      cell.col >= 0 &&
      cell.col < currentMapData.gridSize;
    const key = `${cell.row},${cell.col}`;
    if (!inBounds || isReservedCustomTile(cell.row, cell.col, settings) || seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function shuffleInPlace(items, random = Math.random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }

  return items;
}

function getHarborTownApproachChannelKeys() {
  return [
    '0,0',
    '1,0',
    '2,0',
    '3,0',
    '4,0',
    '5,0',
    '6,0',
    '6,1',
    '6,2',
    '6,3',
    '6,4',
    '6,5',
    '5,5',
  ];
}

// True when every yard on the map can reach every other by sea (ships step to any of the 8 squares around them),
// with islands on the given squares.
function areShipyardsConnectedBySea(map, islandCells) {
  const yards = map.shipyards || [];
  if (yards.length < 2) return true;
  const land = new Set(islandCells.map((cell) => `${cell.row},${cell.col}`));
  const seen = new Set([`${yards[0].row},${yards[0].col}`]);
  const queue = [[yards[0].row, yards[0].col]];
  while (queue.length) {
    const [row, col] = queue.shift();
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        const key = `${r},${c}`;
        if (r < 0 || c < 0 || r >= map.gridSize || c >= map.gridSize || seen.has(key) || land.has(key)) continue;
        seen.add(key);
        queue.push([r, c]);
      }
    }
  }
  return yards.every((yard) => seen.has(`${yard.row},${yard.col}`));
}

function createBalancedRandomIslandLayout(map, options = {}) {
  const { frozen = false, density = gameSetupSettings.islandDensity, reservedKeys = new Set() } = options;
  const reserved = getReservedStartingKeys(map);
  reservedKeys.forEach((key) => reserved.add(key));
  const centerRow = Math.floor(map.gridSize / 2);
  const centerCol = Math.floor(map.gridSize / 2);
  const centerKey = `${centerRow},${centerCol}`;
  const sideValues = density === 'scarce'
    ? [3, 2, 2, 1]
    : density === 'dense'
      ? [3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1]
      : [3, 2, 2, 2, 1, 1];
  const sideCount = sideValues.length;
  const leftCandidates = [];
  const rightCandidates = [];

  for (let row = 0; row < map.gridSize; row += 1) {
    for (let col = 0; col < centerCol; col += 1) {
      const key = `${row},${col}`;
      if (!reserved.has(key)) {
        leftCandidates.push({ row, col });
      }
    }

    for (let col = centerCol + 1; col < map.gridSize; col += 1) {
      const key = `${row},${col}`;
      if (!reserved.has(key)) {
        rightCandidates.push({ row, col });
      }
    }
  }

  // A dense board can, rarely (about 1 in 2,000), ring a fleet's yard with islands so it can never sail out;
  // deal again until every yard can reach every other by sea (the server does the same, dice for dice).
  let chosenLeft = shuffleInPlace([...leftCandidates]).slice(0, sideCount);
  let chosenRight = shuffleInPlace([...rightCandidates]).slice(0, sideCount);
  for (let attempt = 0; attempt < 20 && reservedKeys.size === 0
    && !areShipyardsConnectedBySea(map, [...chosenLeft, ...chosenRight, ...(reserved.has(centerKey) ? [] : [{ row: centerRow, col: centerCol }])]); attempt += 1) {
    chosenLeft = shuffleInPlace([...leftCandidates]).slice(0, sideCount);
    chosenRight = shuffleInPlace([...rightCandidates]).slice(0, sideCount);
  }
  const leftIslands = chosenLeft.map((cell, index) => {
    const value = sideValues[index] ?? 1;
    return { row: cell.row, col: cell.col, value, isFrozen: frozen };
  });
  const rightIslands = chosenRight.map((cell, index) => {
    const value = sideValues[index] ?? 1;
    return { row: cell.row, col: cell.col, value, isFrozen: frozen };
  });

  const islands = [...leftIslands, ...rightIslands];

  if (!reserved.has(centerKey)) {
    islands.push({ row: centerRow, col: centerCol, value: 1, isFrozen: frozen });
  }

  return islands;
}

