function handleReferenceTabInteraction(event) {
  const target = event.target instanceof Element
    ? event.target.closest('[data-reference-tab]')
    : null;
  const nextTab = target?.getAttribute('data-reference-tab');
  if (!nextTab) {
    return;
  }
  event.preventDefault();
  setReferenceTab(nextTab);
}

referenceTabRow?.addEventListener('click', handleReferenceTabInteraction);
referenceTabRow?.addEventListener('pointerup', handleReferenceTabInteraction);
unitReferenceTabButton?.addEventListener('click', () => setReferenceTab('units'));
weaponReferenceTabButton?.addEventListener('click', () => setReferenceTab('weapons'));
setReferenceTab('units');

function territoryCells(...pairs) {
  return pairs.map(([row, col]) => ({ row, col }));
}

const RAW_WORLD_MAP_TERRITORIES = Object.freeze([
  { territoryId: 'alaska', territoryName: 'Alaska', territoryAbbr: 'AK', continent: 'north-america', row: 5, col: 2, value: 1, cells: territoryCells([4, 2], [4, 3], [5, 2], [5, 3], [6, 2]) },
  { territoryId: 'northwest', territoryName: 'Northwest Territory', territoryAbbr: 'NWT', continent: 'north-america', row: 3, col: 4, value: 1, cells: territoryCells([3, 4], [3, 5], [3, 6], [4, 4], [4, 5], [4, 6]) },
  { territoryId: 'greenland', territoryName: 'Greenland', territoryAbbr: 'GR', continent: 'north-america', row: 2, col: 8, value: 2, cells: territoryCells([2, 8], [2, 9], [2, 10], [3, 8], [3, 9], [4, 9]) },
  { territoryId: 'alberta', territoryName: 'Alberta', territoryAbbr: 'AB', continent: 'north-america', row: 5, col: 4, value: 1, cells: territoryCells([5, 4], [5, 5], [6, 4], [6, 5]) },
  { territoryId: 'ontario', territoryName: 'Ontario', territoryAbbr: 'ON', continent: 'north-america', row: 5, col: 6, value: 2, cells: territoryCells([5, 6], [5, 7], [6, 6], [6, 7], [6, 8]) },
  { territoryId: 'quebec', territoryName: 'Quebec', territoryAbbr: 'QC', continent: 'north-america', row: 4, col: 8, value: 1, cells: territoryCells([4, 8], [4, 9], [5, 8], [5, 9], [6, 9]) },
  { territoryId: 'western_us', territoryName: 'Western United States', territoryAbbr: 'WUS', continent: 'north-america', row: 7, col: 4, value: 1, cells: territoryCells([7, 4], [7, 5], [8, 4], [8, 5], [8, 6]) },
  { territoryId: 'eastern_us', territoryName: 'Eastern United States', territoryAbbr: 'EUS', continent: 'north-america', row: 7, col: 6, value: 1, cells: territoryCells([7, 6], [7, 7], [7, 8], [8, 7], [8, 8]) },
  { territoryId: 'central_america', territoryName: 'Central America', territoryAbbr: 'CA', continent: 'north-america', row: 9, col: 6, value: 1, cells: territoryCells([9, 6], [9, 7], [10, 7], [10, 8], [11, 8], [12, 8], [12, 9], [13, 9]) },
  { territoryId: 'venezuela', territoryName: 'Venezuela', territoryAbbr: 'VE', continent: 'south-america', row: 12, col: 9, value: 1, cells: territoryCells([12, 9], [12, 10], [13, 9], [13, 10]) },
  { territoryId: 'peru', territoryName: 'Peru', territoryAbbr: 'PE', continent: 'south-america', row: 14, col: 9, value: 1, cells: territoryCells([14, 9], [14, 10], [15, 9], [16, 9]) },
  { territoryId: 'brazil', territoryName: 'Brazil', territoryAbbr: 'BR', continent: 'south-america', row: 13, col: 11, value: 2, cells: territoryCells([13, 11], [14, 11], [14, 12], [15, 11], [15, 12]) },
  { territoryId: 'argentina', territoryName: 'Argentina', territoryAbbr: 'AR', continent: 'south-america', row: 16, col: 10, value: 1, cells: territoryCells([16, 10], [17, 10], [18, 10], [18, 11]) },
  { territoryId: 'iceland', territoryName: 'Iceland', territoryAbbr: 'IC', continent: 'europe', row: 4, col: 13, value: 1, cells: territoryCells([4, 13], [4, 14]) },
  { territoryId: 'scandinavia', territoryName: 'Scandinavia', territoryAbbr: 'SC', continent: 'europe', row: 3, col: 16, value: 1, cells: territoryCells([3, 16], [4, 16], [4, 17], [5, 16]) },
  { territoryId: 'great_britain', territoryName: 'Great Britain', territoryAbbr: 'GB', continent: 'europe', row: 6, col: 13, value: 1, cells: territoryCells([6, 13], [6, 14], [7, 13]) },
  { territoryId: 'western_europe', territoryName: 'Western Europe', territoryAbbr: 'WE', continent: 'europe', row: 8, col: 14, value: 1, cells: territoryCells([8, 14], [8, 15], [9, 14]) },
  { territoryId: 'northern_europe', territoryName: 'Northern Europe', territoryAbbr: 'NE', continent: 'europe', row: 6, col: 15, value: 1, cells: territoryCells([6, 15], [6, 16], [7, 15], [7, 16]) },
  { territoryId: 'southern_europe', territoryName: 'Southern Europe', territoryAbbr: 'SE', continent: 'europe', row: 8, col: 16, value: 1, cells: territoryCells([8, 16], [8, 17], [9, 16], [9, 17]) },
  { territoryId: 'ukraine', territoryName: 'Ukraine', territoryAbbr: 'UKR', continent: 'europe', row: 5, col: 18, value: 2, cells: territoryCells([5, 18], [6, 18], [6, 19], [7, 18], [7, 19]) },
  { territoryId: 'north_africa', territoryName: 'North Africa', territoryAbbr: 'NAF', continent: 'africa', row: 10, col: 14, value: 2, cells: territoryCells([10, 14], [10, 15], [10, 16], [11, 14], [11, 15], [11, 16]) },
  { territoryId: 'egypt', territoryName: 'Egypt', territoryAbbr: 'EG', continent: 'africa', row: 10, col: 17, value: 1, cells: territoryCells([10, 17], [10, 18], [11, 17]) },
  { territoryId: 'east_africa', territoryName: 'East Africa', territoryAbbr: 'EAF', continent: 'africa', row: 12, col: 17, value: 2, cells: territoryCells([12, 17], [12, 18], [13, 17], [13, 18], [14, 18]) },
  { territoryId: 'congo', territoryName: 'Congo', territoryAbbr: 'CG', continent: 'africa', row: 13, col: 15, value: 1, cells: territoryCells([13, 15], [13, 16], [14, 15], [14, 16]) },
  { territoryId: 'south_africa', territoryName: 'South Africa', territoryAbbr: 'SAF', continent: 'africa', row: 15, col: 15, value: 2, cells: territoryCells([15, 15], [15, 16], [16, 15], [16, 16], [17, 16]) },
  { territoryId: 'madagascar', territoryName: 'Madagascar', territoryAbbr: 'MD', continent: 'africa', row: 15, col: 19, value: 1, cells: territoryCells([15, 19], [16, 19]) },
  { territoryId: 'ural', territoryName: 'Ural', territoryAbbr: 'UR', continent: 'asia', row: 5, col: 20, value: 1, cells: territoryCells([5, 20], [5, 21], [6, 20], [6, 21]) },
  { territoryId: 'siberia', territoryName: 'Siberia', territoryAbbr: 'SI', continent: 'asia', row: 3, col: 22, value: 2, cells: territoryCells([3, 22], [3, 23], [4, 22], [4, 23], [5, 22], [5, 23]) },
  { territoryId: 'yakutsk', territoryName: 'Yakutsk', territoryAbbr: 'YA', continent: 'asia', row: 3, col: 25, value: 1, cells: territoryCells([3, 25], [3, 26], [4, 25]) },
  { territoryId: 'kamchatka', territoryName: 'Kamchatka', territoryAbbr: 'KA', continent: 'asia', row: 4, col: 27, value: 2, cells: territoryCells([4, 27], [4, 28], [5, 27], [5, 28], [6, 28]) },
  { territoryId: 'irkutsk', territoryName: 'Irkutsk', territoryAbbr: 'IR', continent: 'asia', row: 6, col: 23, value: 1, cells: territoryCells([6, 23], [6, 24], [7, 23]) },
  { territoryId: 'mongolia', territoryName: 'Mongolia', territoryAbbr: 'MO', continent: 'asia', row: 7, col: 24, value: 1, cells: territoryCells([7, 24], [7, 25], [8, 24], [8, 25]) },
  { territoryId: 'japan', territoryName: 'Japan', territoryAbbr: 'JP', continent: 'asia', row: 8, col: 27, value: 1, cells: territoryCells([8, 27], [9, 27]) },
  { territoryId: 'afghanistan', territoryName: 'Afghanistan', territoryAbbr: 'AFG', continent: 'asia', row: 8, col: 20, value: 1, cells: territoryCells([8, 20], [8, 21], [9, 20], [9, 21]) },
  { territoryId: 'middle_east', territoryName: 'Middle East', territoryAbbr: 'ME', continent: 'asia', row: 10, col: 19, value: 1, cells: territoryCells([10, 19], [10, 20], [11, 19], [11, 20]) },
  { territoryId: 'india', territoryName: 'India', territoryAbbr: 'IN', continent: 'asia', row: 10, col: 21, value: 1, cells: territoryCells([10, 21], [10, 22], [11, 21], [11, 22], [12, 21], [12, 22]) },
  { territoryId: 'china', territoryName: 'China', territoryAbbr: 'CH', continent: 'asia', row: 8, col: 22, value: 2, cells: territoryCells([8, 22], [8, 23], [8, 24], [9, 22], [9, 23], [9, 24], [10, 23], [10, 24], [11, 23]) },
  { territoryId: 'siam', territoryName: 'Siam', territoryAbbr: 'SM', continent: 'asia', row: 12, col: 23, value: 1, cells: territoryCells([12, 23], [13, 23], [13, 24]) },
  { territoryId: 'indonesia', territoryName: 'Indonesia', territoryAbbr: 'ID', continent: 'australia', row: 14, col: 24, value: 1, cells: territoryCells([14, 24], [14, 25]) },
  { territoryId: 'new_guinea', territoryName: 'New Guinea', territoryAbbr: 'NG', continent: 'australia', row: 15, col: 26, value: 1, cells: territoryCells([15, 26], [15, 27]) },
  { territoryId: 'western_australia', territoryName: 'Western Australia', territoryAbbr: 'WA', continent: 'australia', row: 17, col: 24, value: 1, cells: territoryCells([17, 24], [17, 25], [18, 24], [18, 25]) },
  { territoryId: 'eastern_australia', territoryName: 'Eastern Australia', territoryAbbr: 'EA', continent: 'australia', row: 17, col: 26, value: 1, cells: territoryCells([17, 26], [17, 27], [18, 26], [18, 27], [19, 27]) },
]);

const WORLD_MAP_CONTINENT_ROW_OFFSETS = Object.freeze({
  'north-america': 1,
  'south-america': 3,
  europe: 2,
  africa: 5,
  asia: 2,
  australia: 8,
});

function offsetMapIslandRows(island, rowOffset) {
  return {
    ...island,
    row: island.row + rowOffset,
    cells: island.cells?.map((cell) => ({ row: cell.row + rowOffset, col: cell.col })) ?? [],
  };
}

const WORLD_MAP_TERRITORIES = Object.freeze(
  RAW_WORLD_MAP_TERRITORIES.map((island) =>
    offsetMapIslandRows(island, WORLD_MAP_CONTINENT_ROW_OFFSETS[island.continent] ?? 0),
  ),
);
let gameSetupSettings = { ...DEFAULT_GAME_SETUP_SETTINGS };
let customBoardDraft = [];
let pendingCustomBoardAction = null;
let localOpponentType = 'human';
let localCpuDifficulty = 'medium';
let cpuTurnTimer = null;
let onlineCpuFallbackTimer = null;
let cpuThinking = false;
let lastGameStateAppliedAt = Date.now();
let cpuPhaseActionKey = '';
let cpuPhaseActionCount = 0;
let pendingBuildPlacementUnitType = null;
let victoryFireworksTimer = null;
let victoryCelebrationWinnerKey = '';
let cachedOpenRooms = [];
let cachedActiveOnlineGames = [];

function showScreen(screenName) {
  document.body.dataset.screen = screenName;
  loginScreen.classList.toggle('visible', screenName === 'login');
  lobbyScreen.classList.toggle('visible', screenName === 'lobby');
  gameScreen.classList.toggle('visible', screenName === 'game');
  syncRoomLabels();
  if (screenName === 'game') {
    reportBanner.classList.add('visible');
    reportBannerText.textContent = 'Log';
  }
  if (screenName !== 'game') {
    stopVictoryCelebration();
    if (cpuTurnTimer) {
      window.clearTimeout(cpuTurnTimer);
      cpuTurnTimer = null;
    }
    cpuThinking = false;
    currentPlayerNames = { 1: null, 2: null, 3: null, 4: null };
    formattedLogEntries = [];
    reportQueue = [];
    selectedConvoyUnitIds = null;
    if (reportPlaybackTimer) {
      window.clearTimeout(reportPlaybackTimer);
      reportPlaybackTimer = null;
    }
    reportBanner.classList.remove('visible');
    reportBannerText.textContent = 'Log';
    closeRulesModal();
    closeSettingsModal();
    closeStackPicker();
    closeCustomBoardModal();
  }
}

function getExitScreen() {
  if (gameMode === 'local') {
    return localExitScreen;
  }

  return authToken ? 'lobby' : 'login';
}

function syncExitControls() {
  const exitScreen = getExitScreen();
  const returnLabel = exitScreen === 'lobby' ? 'Return to Lobby' : 'Return to Login';
  returnLobbyButton.textContent = returnLabel;
  settingsReturnLobbyButton.textContent = returnLabel;
  winnerReturnButton.textContent = exitScreen === 'lobby' ? 'Back to Lobby' : 'Back to Login';
  settingsLogoutButton.style.display = authToken ? 'block' : 'none';
}

function syncRoomLabels() {
  const roomName = normalizeRoomName(currentRoomId);
  const hasRoomName = Boolean(roomName);
  shareRoomCode.textContent = hasRoomName ? roomName : '';
  shareRoomBox.style.display = hasRoomName && document.body.dataset.screen !== 'game' ? 'block' : 'none';
  if (gameRoomLabel) {
    gameRoomLabel.textContent = hasRoomName ? roomName : '';
    gameRoomLabel.classList.toggle('hidden', !hasRoomName);
  }
}

function scrollGameViewToBoard() {
  if (document.body.dataset.screen !== 'game') {
    return;
  }

  const boardPanel = document.querySelector('.board-panel');
  if (!boardPanel) {
    return;
  }

  window.requestAnimationFrame(() => {
    const top = boardPanel.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo(0, Math.max(0, top));
  });
}

function captureGameScrollPosition() {
  if (document.body.dataset.screen !== 'game') {
    return null;
  }

  return {
    x: window.scrollX,
    y: window.scrollY,
  };
}

function restoreGameScrollPosition(scrollPosition) {
  if (!scrollPosition || document.body.dataset.screen !== 'game') {
    return;
  }

  window.requestAnimationFrame(() => {
    window.scrollTo(scrollPosition.x, scrollPosition.y);
  });
}

function setGameMode(nextMode) {
  gameMode = nextMode;
  syncExitControls();
  syncRoomLabels();
}

function isLocalMode() {
  return gameMode === 'local';
}

function isCpuOpponentEnabled() {
  return isLocalMode() && getCpuControlledPlayers().length > 0;
}

function getNormalizedLocalPlayerCount(settings = gameSetupSettings) {
  return settings?.localPlayerCount === 3 || settings?.localPlayerCount === 4 ? settings.localPlayerCount : 2;
}

function getValidLocalTeamModes(playerCount) {
  return LOCAL_TEAM_MODES_BY_PLAYER_COUNT[playerCount] || LOCAL_TEAM_MODES_BY_PLAYER_COUNT[2];
}

function getNormalizedLocalTeamMode(settings = gameSetupSettings) {
  const validModes = getValidLocalTeamModes(getNormalizedLocalPlayerCount(settings));
  return validModes.includes(settings?.localTeamMode) ? settings.localTeamMode : 'ffa';
}

function getLocalPlayerNumbers(settings = gameSetupSettings) {
  return [1, 2, 3, 4].slice(0, getNormalizedLocalPlayerCount(settings));
}

function getDefaultSeatModes(settings = gameSetupSettings) {
  const seatModes = { 1: 'host' };
  getLocalPlayerNumbers(settings).forEach((playerNumber) => {
    if (playerNumber > 1) {
      seatModes[playerNumber] = 'online';
    }
  });
  return seatModes;
}

function getNormalizedSeatModes(settings = gameSetupSettings) {
  const seatModes = { ...getDefaultSeatModes(settings), ...(settings?.seatModes || {}) };
  seatModes[1] = 'host';
  getLocalPlayerNumbers(settings).forEach((playerNumber) => {
    if (playerNumber === 1) {
      seatModes[playerNumber] = 'host';
      return;
    }
    if (!['host', 'online', 'cpu'].includes(seatModes[playerNumber])) {
      seatModes[playerNumber] = 'online';
    }
  });
  return seatModes;
}

function getSeatModeForPlayer(settings = gameSetupSettings, playerNumber) {
  return getNormalizedSeatModes(settings)[playerNumber] || (playerNumber === 1 ? 'host' : 'online');
}

function getEffectiveLocalSeatModes(settings = gameSetupSettings) {
  const seatModes = { ...getNormalizedSeatModes(settings) };
  getLocalPlayerNumbers(settings).forEach((playerNumber) => {
    if (seatModes[playerNumber] === 'online') {
      seatModes[playerNumber] = 'host';
    }
  });
  return seatModes;
}

