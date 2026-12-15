function getDefaultStartingResourcesForSettings(settings = gameSetupSettings) {
  const boardLayoutMode = settings?.boardLayoutMode;
  if (boardLayoutMode === 'open_ocean' || boardLayoutMode === 'arctic') {
    return settings?.openOceanStartingResources ?? 30;
  }
  return currentMapData?.startingResources ?? 30;
}

function getZombiePlayerPresetOptions(playerCount) {
  const players = [1, 2, 3, 4].slice(0, playerCount);
  const options = [];

  function buildOptions(startIndex, current) {
    if (current.length > 0 && current.length < players.length) {
      options.push([...current]);
    }
    for (let index = startIndex; index < players.length; index += 1) {
      current.push(players[index]);
      buildOptions(index + 1, current);
      current.pop();
    }
  }

  buildOptions(0, []);
  return options;
}

function formatZombiePlayerPresetLabel(players) {
  if (!Array.isArray(players) || players.length === 0) {
    return 'No zombies';
  }
  if (players.length === 1) {
    return `Player ${players[0]} starts as the zombie`;
  }
  return `Players ${players.join(' & ')} start as zombies`;
}

function getDefaultZombiePlayersForSettings(settings = gameSetupSettings) {
  const playerCount = getNormalizedLocalPlayerCount(settings);
  return [playerCount];
}

function getNormalizedZombiePlayers(settings = gameSetupSettings) {
  const playerCount = getNormalizedLocalPlayerCount(settings);
  const allowed = new Set([1, 2, 3, 4].slice(0, playerCount));
  const source = Array.isArray(settings?.zombiePlayers) ? settings.zombiePlayers : [];
  const normalized = source
    .map((value) => Number(value))
    .filter((value, index, array) => allowed.has(value) && array.indexOf(value) === index)
    .sort((a, b) => a - b);

  if (normalized.length > 0 && normalized.length < playerCount) {
    return normalized;
  }

  return getDefaultZombiePlayersForSettings(settings);
}

function getNormalizedPlayerStartingResources(settings = gameSetupSettings) {
  const defaultAmount = getDefaultStartingResourcesForSettings(settings);
  const source = settings?.playerStartingResources || {};
  return getLocalPlayerNumbers(settings).reduce((resources, playerNumber) => {
    const requested = Number(source[playerNumber]);
    resources[playerNumber] = Number.isFinite(requested) && requested >= 0
      ? Math.round(requested)
      : defaultAmount;
    return resources;
  }, {});
}

function getLocalTeamAssignmentsForSettings(settings = gameSetupSettings) {
  const assignmentTemplate = LOCAL_TEAM_ASSIGNMENTS[getNormalizedLocalTeamMode(settings)] || LOCAL_TEAM_ASSIGNMENTS.ffa;
  return getLocalPlayerNumbers(settings).reduce((assignments, playerNumber) => {
    assignments[playerNumber] = assignmentTemplate[playerNumber] ?? playerNumber;
    return assignments;
  }, {});
}

/**
 * Online games: the server's state always carries all four seats (`players[3]`, `players[4]`
 * with a bank of 0), even in a two-fleet room, so the cards, the score lines and the end report
 * listed a Green and a Red fleet that weren't playing. A seat past the room's fleet count that
 * has no materials, no units and isn't acting is not in the game. Local states only hold the
 * seats in play and carry no setupSettings, so they're never filtered.
 */
function isUnseatedPlayer(state, playerNumber) {
  const settings = state?.setupSettings;
  if (!settings || playerNumber <= getNormalizedLocalPlayerCount(settings)) return false;
  if (state.activePlayer === playerNumber || Number(state.players?.[playerNumber]?.bank) > 0) return false;
  return !(state.units || []).some((unit) => unit.owner === playerNumber);
}

// Called thousands of times per CPU decision: cache per players record (a new
// record comes with every cloned state). Callers get their own copy.
const playerNumbersCache = new WeakMap();
function getPlayerNumbersFromState(state) {
  const players = state?.players;
  if (!players) return [];
  let cached = playerNumbersCache.get(players);
  if (!cached || cached.keyCount !== Object.keys(players).length) {
    const list = Object.keys(players)
      .map((key) => Number(key))
      .filter((playerNumber) => playerNumber >= 1 && playerNumber <= 4 && !isUnseatedPlayer(state, playerNumber))
      .sort((a, b) => a - b);
    cached = { list, keyCount: Object.keys(players).length };
    playerNumbersCache.set(players, cached);
  }
  return cached.list.slice();
}

function getTeamIdForOwner(state, owner) {
  if (!isHumanPlayerOwner(owner)) {
    return null;
  }
  return state?.teams?.[owner] ?? owner;
}

function areOwnersAllied(state, ownerA, ownerB) {
  if (ownerA === ownerB) {
    return true;
  }
  if (!isHumanPlayerOwner(ownerA) || !isHumanPlayerOwner(ownerB)) {
    return false;
  }
  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    return zombiePlayers.includes(ownerA) === zombiePlayers.includes(ownerB);
  }
  return getTeamIdForOwner(state, ownerA) === getTeamIdForOwner(state, ownerB);
}

const teamMembersCache = new WeakMap();
function getTeamMembersForOwner(state, owner) {
  if (!isHumanPlayerOwner(owner)) {
    return [];
  }
  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    const ownerIsZombie = zombiePlayers.includes(owner);
    return getPlayerNumbersFromState(state).filter((playerNumber) =>
      ownerIsZombie ? zombiePlayers.includes(playerNumber) : !zombiePlayers.includes(playerNumber)
    );
  }
  let byOwner = teamMembersCache.get(state);
  if (!byOwner || byOwner.teams !== state.teams) {
    byOwner = { teams: state.teams, members: new Map() };
    teamMembersCache.set(state, byOwner);
  }
  if (!byOwner.members.has(owner)) {
    const teamId = getTeamIdForOwner(state, owner);
    byOwner.members.set(owner, getPlayerNumbersFromState(state).filter((playerNumber) => getTeamIdForOwner(state, playerNumber) === teamId));
  }
  return byOwner.members.get(owner).slice();
}

function isFogWeather(state) {
  return state?.weatherMode === 'foggy' || state?.weatherMode === 'stormy';
}

/* The last person on this device to take a turn. In pass & play the board keeps their view
 * while a computer fleet plays, since they are still holding the device: falling back to the
 * first seat showed Black's fog view to Gray during the computer's turn. Cleared for a new game. */
let lastLocalSightSeat = null;

function getVisibilityPerspectiveAnchor(state) {
  if (!state) {
    return null;
  }

  if (isLocalMode()) {
    if (localControlledPlayerNumbers.includes(state.activePlayer)) {
      lastLocalSightSeat = state.activePlayer;
      return state.activePlayer;
    }
    if (lastLocalSightSeat && localControlledPlayerNumbers.includes(lastLocalSightSeat)) {
      return lastLocalSightSeat;
    }
    return localPlayerNumber || localControlledPlayerNumbers[0] || null;
  }

  if (localControlledPlayerNumbers.includes(state.activePlayer)) {
    return state.activePlayer;
  }

  return localPlayerNumber || localControlledPlayerNumbers[0] || null;
}

function getVisibilityPerspectivePlayers(state) {
  const anchor = getVisibilityPerspectiveAnchor(state);
  return anchor ? getTeamMembersForOwner(state, anchor) : [];
}

function getUnitRevealRadius(unit) {
  // Emissions control: a ship with radar on sees 1 further in fog.
  return Math.max(1, getUnitRule(unit).revealRadius || 1) + NavalExtras.getRadarSightBonus(unit);
}

/** A ship with radar is spotted from 1 further when lit, 1 closer when silent (always when adjacent). */
function isRadarShipSpotted(state, viewerPlayers, target) {
  return state.units.some((viewer) =>
    viewer.hp > 0 &&
    !viewer.dockedOnCarrierId &&
    !viewer.transportedByUnitId &&
    viewer.type !== 'mine' &&
    viewer.type !== 'flag_bridge' &&
    viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, viewer.owner)) &&
    (Math.abs(viewer.row - target.row) + Math.abs(viewer.col - target.col)) <= NavalExtras.getSpotDistance(getUnitRevealRadius(viewer), target));
}

function isTileWithinDroneReveal(unit, row, col) {
  return (Math.abs(unit.row - row) + Math.abs(unit.col - col)) <= getUnitRevealRadius(unit);
}

function hasAlliedSeaGuardianCoverageAtTile(state, ownerOrPlayers, row, col) {
  if (!state) {
    return false;
  }

  const viewerPlayers = Array.isArray(ownerOrPlayers)
    ? ownerOrPlayers
    : getTeamMembersForOwner(state, ownerOrPlayers);
  if (!Array.isArray(viewerPlayers) || viewerPlayers.length === 0) {
    return false;
  }

  return state.units.some((unit) =>
    unit.type === 'drone' &&
    unit.hp > 0 &&
    !unit.dockedOnCarrierId &&
    !unit.transportedByUnitId &&
    viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)) &&
    isTileWithinDroneReveal(unit, row, col)
  );
}

function getFogRevealTileKeysForPlayers(state, viewerPlayers) {
  const revealed = new Set();
  if (!state || !Array.isArray(viewerPlayers) || viewerPlayers.length === 0) {
    return revealed;
  }

  state.units.forEach((unit) => {
    if (
      !viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner)) ||
      unit.hp <= 0 ||
      unit.dockedOnCarrierId ||
      unit.transportedByUnitId ||
      unit.type === 'mine' ||
      unit.type === 'flag_bridge'
    ) {
      return;
    }

    const revealRadius = getUnitRevealRadius(unit);
    for (let rowDelta = -revealRadius; rowDelta <= revealRadius; rowDelta += 1) {
      for (let colDelta = -revealRadius; colDelta <= revealRadius; colDelta += 1) {
        if ((Math.abs(rowDelta) + Math.abs(colDelta)) > revealRadius) {
          continue;
        }
        const row = unit.row + rowDelta;
        const col = unit.col + colDelta;
        if (!state.grid?.[row] || typeof state.grid[row][col] === 'undefined') {
          continue;
        }
        revealed.add(getTileKey(row, col));
      }
    }
  });

  return revealed;
}

function isUnitVisibleToPlayers(state, unit, viewerPlayers) {
  if (!unit) {
    return false;
  }

  if (!isFogWeather(state)) {
    return true;
  }

  if (viewerPlayers.some((playerNumber) => areOwnersAllied(state, playerNumber, unit.owner))) {
    return true;
  }

  if (hasAlliedSeaGuardianCoverageAtTile(state, viewerPlayers, unit.row, unit.col)) {
    return true;
  }

  // Air-defense cruiser radar sees aircraft within 2 squares, stealth included.
  if (isAircraftUnderCruiserRadar(state, viewerPlayers, unit)) {
    return true;
  }

  if (NavalExtras.hasShipRadar(unit)) {
    return isRadarShipSpotted(state, viewerPlayers, unit);
  }

  const revealed = getFogRevealTileKeysForPlayers(state, viewerPlayers);
  return revealed.has(getTileKey(unit.row, unit.col));
}

function isAircraftUnderCruiserRadar(state, ownerOrPlayers, unit) {
  if (!state || !unit?.isAircraft) return false;
  const viewerPlayers = Array.isArray(ownerOrPlayers) ? ownerOrPlayers : getTeamMembersForOwner(state, ownerOrPlayers);
  return NavalExtras.hasCruiserRadarCoverage(
    state,
    (cruiser) => viewerPlayers.some((player) => areOwnersAllied(state, player, cruiser.owner)),
    unit.row,
    unit.col,
  );
}

function isUnitVisibleToOwner(state, owner, unit) {
  const viewerPlayers = getTeamMembersForOwner(state, owner);
  return isUnitVisibleToPlayers(state, unit, viewerPlayers);
}

function getAutoAttackTargetIds(player = localPlayerNumber) {
  if (!player) {
    return new Set();
  }
  if (!autoAttackTargetIdsByPlayer.has(player)) {
    autoAttackTargetIdsByPlayer.set(player, new Set());
  }
  return autoAttackTargetIdsByPlayer.get(player);
}

function serializeAutoAttackTargets() {
  return Object.fromEntries(
    [...autoAttackTargetIdsByPlayer.entries()].map(([player, targetIds]) => [
      player,
      [...targetIds],
    ]),
  );
}

function restoreAutoAttackTargets(savedTargets) {
  autoAttackTargetIdsByPlayer.clear();
  return; // markers are no longer used; drop any saved ones
  autoAttackTargetIdsByPlayer.clear();
  if (!savedTargets || typeof savedTargets !== 'object') {
    return;
  }
  Object.entries(savedTargets).forEach(([player, targetIds]) => {
    const playerNumber = Number(player);
    if (!Number.isInteger(playerNumber) || !Array.isArray(targetIds)) {
      return;
    }
    autoAttackTargetIdsByPlayer.set(
      playerNumber,
      new Set(targetIds.filter((unitId) => typeof unitId === 'string')),
    );
  });
}

function isEnemyUnitTargetableByPlayer(unit, state, player = localPlayerNumber) {
  if (
    !unit ||
    !state ||
    !player ||
    unit.hp <= 0 ||
    unit.dockedOnCarrierId ||
    unit.transportedByUnitId ||
    areOwnersAllied(state, player, unit.owner) ||
    !isUnitVisibleToOwner(state, player, unit) ||
    (unit.type === 'submarine' && unit.submerged)
  ) {
    return false;
  }

  if (!hasActiveStealth(unit, state)) {
    return true;
  }

  return state.units.some(
    (candidate) =>
      areOwnersAllied(state, player, candidate.owner) &&
      candidate.hp > 0 &&
      !candidate.dockedOnCarrierId &&
      !candidate.transportedByUnitId &&
      getDistance(candidate.row, candidate.col, unit.row, unit.col) <= 1 &&
      canAttackTarget(candidate, unit, state),
  );
}

function pruneAutoAttackTargets(state, player = localPlayerNumber) {
  const targetIds = getAutoAttackTargetIds(player);
  [...targetIds].forEach((unitId) => {
    const unit = state?.units?.find((candidate) => candidate.id === unitId);
    if (!isEnemyUnitTargetableByPlayer(unit, state, player)) {
      targetIds.delete(unitId);
    }
  });
  return targetIds;
}

function toggleAutoAttackTarget(unit) {
  if (!isEnemyUnitTargetableByPlayer(unit, currentGameState, localPlayerNumber)) {
    return false;
  }

  // Target marking (the red crosshair) was removed; tapping an enemy no longer tags it.
  return false;
}

function createTargetCrosshairIcon() {
  const wrap = document.createElement('div');
  wrap.className = 'target-crosshair';
  wrap.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '7');
  svg.setAttribute('stroke-linecap', 'round');
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circle.setAttribute('cx', '50');
  circle.setAttribute('cy', '50');
  circle.setAttribute('r', '31');
  const paths = [
    ['M50 2V21'],
    ['M50 79V98'],
    ['M2 50H21'],
    ['M79 50H98'],
  ];
  svg.append(circle);
  paths.forEach(([pathData]) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    svg.append(path);
  });
  wrap.append(svg);
  return wrap;
}

function getWinningTeamLabel(state, owner) {
  const members = getTeamMembersForOwner(state, owner);
  if (isZombieMode(state)) {
    const zombiePlayers = getZombiePlayersFromState(state);
    // "Gray (CPU Medium)" inside the side's brackets read "Zombie Fleet (Gray (CPU Medium))".
    const names = members.map((playerNumber) => String(currentPlayerNames[playerNumber] || getTeamName(playerNumber))
      .replace(/\s*\(([^()]+)\)$/, ', $1')).join(' & ');
    return zombiePlayers.includes(owner) ? `Zombie Fleet (${names})` : `Survivors (${names})`;
  }
  if (members.length <= 1) {
    return currentPlayerNames[owner] || getTeamName(owner);
  }
  return members.map((playerNumber) => currentPlayerNames[playerNumber] || getTeamName(playerNumber)).join(' & ');
}

/**
 * How the finished battle was won, as one short sentence about the winning side, read from
 * the final state (each mode's win check is in updateWinner, 10-npc-factions.js). The rules
 * aren't changed here; this only names which one ended the game. '' when it can't tell.
 */
function describeBattleWin(state) {
  const winner = state?.winner;
  if (!winner) return '';
  const playerNumbers = getPlayerNumbersFromState(state);
  const won = (player) => player === winner || areOwnersAllied(state, player, winner);
  if (typeof WorldMap !== 'undefined' && WorldMap.isWorldState(state)) {
    if (WorldMap.usesLegacyWorldRules(state)) return 'Took the map: every territory, or every rival wiped out.';
    if (WorldMap.getTerritoryWinner(state, playerNumbers)) return 'Held every territory on the map.';
  }
  const target = (fallback, value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : fallback);
  switch (state.objectiveMode) {
    case 'domination':
      return 'Wiped out every enemy unit.';
    case 'gauntlet':
    case 'harbor_town': {
      const friendly = state.gauntletFriendlyPlayers || [1];
      if (!friendly.some(won)) return 'Every allied combat unit was lost.';
      return isHarborTownMode(state) ? 'Held Harbor Town through the final round.' : 'Survived all 10 rounds of the Gauntlet.';
    }
    case 'pirate_killer':
      return 'First to 10 pirate kills.';
    case 'king_of_hill':
      return `First to ${target(5, state.hill?.pointsToWin)} points on the Hill.`;
    case 'smear_engineer':
      return 'First to 5 points carrying the engineer flag.';
    case 'capture_flag':
      return 'Brought the enemy flag home to their shipyard.';
    case 'zombie': {
      const zombies = getZombiePlayersFromState(state);
      if (!zombies.length) break;
      return zombies.includes(winner) ? 'Every survivor ship was infected or sunk.' : 'The zombie fleet was sunk.';
    }
    default:
      break;
  }
  if (!state.objectiveMode || state.objectiveMode === 'carrier_elimination') return 'Sank every enemy aircraft carrier.';
  return '';
}

function createPlayerScoreRecord(playerNumbers, source = {}) {
  const record = {};
  playerNumbers.forEach((playerNumber) => {
    record[playerNumber] = source?.[playerNumber] ?? 0;
  });
  return record;
}

/* ---------- Computer skill levels ----------
 * Levels 1 to 5, set per computer fleet (settings.cpuLevels / state.cpuLevels,
 * keyed by seat). 1 to 3 are the Easy, Medium and Hard CPUs; 4 and 5 are the
 * look-ahead CPUs (15e-cpu-elite.js). A seat without its own level uses the
 * game-wide cpuDifficulty, which is how games saved before levels existed load. */
const CPU_LEVEL_NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Brutal', 5: 'Merciless' };

function getCpuLevelFromDifficulty(difficulty) {
  return difficulty === 'easy' ? 1 : difficulty === 'hard' ? 3 : 2;
}

function getCpuDifficultyForLevel(level) {
  return level <= 1 ? 'easy' : level === 2 ? 'medium' : 'hard';
}

function isValidCpuLevel(level) {
  return Number.isInteger(level) && level >= 1 && level <= 5;
}

/** Only the seats that were given a level of their own. */
function getNormalizedCpuLevels(settings) {
  const levels = {};
  [1, 2, 3, 4].forEach((playerNumber) => {
    const level = Number(settings?.cpuLevels?.[playerNumber]);
    if (isValidCpuLevel(level)) levels[playerNumber] = level;
  });
  return levels;
}

function getCpuLevelForSeat(settings, playerNumber) {
  const level = Number(settings?.cpuLevels?.[playerNumber]);
  return isValidCpuLevel(level) ? level : getCpuLevelFromDifficulty(settings?.cpuDifficulty);
}

function getCpuLevelForPlayer(playerNumber, state = currentGameState) {
  const level = Number(state?.cpuLevels?.[playerNumber]);
  if (isValidCpuLevel(level)) return level;
  return getCpuLevelFromDifficulty(state?.cpuDifficulty || localCpuDifficulty);
}

function getLocalPlayerNamesForSettings(
  opponentType = localOpponentType,
  difficulty = localCpuDifficulty,
  settings = gameSetupSettings,
) {
  const seatModes = getEffectiveLocalSeatModes(settings);
  const playerCount = getNormalizedLocalPlayerCount(settings);
  if (opponentType === 'cpu' && playerCount === 2 && seatModes[2] !== 'cpu') {
    return { ...LOCAL_PLAYER_NAMES, 2: `${getTeamName(2)} (CPU ${CPU_LEVEL_NAMES[getCpuLevelForSeat({ ...settings, cpuDifficulty: difficulty }, 2)]})` };
  }

  const playerNames = {};
  getLocalPlayerNumbers(settings).forEach((playerNumber) => {
    if (seatModes[playerNumber] === 'cpu') {
      const level = CPU_LEVEL_NAMES[getCpuLevelForSeat({ ...settings, cpuDifficulty: difficulty }, playerNumber)];
      playerNames[playerNumber] = `${getTeamName(playerNumber)} (CPU ${level})`;
    } else {
      playerNames[playerNumber] = LOCAL_PLAYER_NAMES[playerNumber];
    }
  });
  return playerNames;
}

