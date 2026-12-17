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

// Territory layout comes from shared/world-map.js (also used by the server).
const WORLD_MAP_TERRITORIES = Object.freeze(WorldMap.getTerritories());
const THREE_ISLES_TERRITORIES = Object.freeze(WorldMap.getTerritories('isles'));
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
  // Leaving a local game: save it now, while the settings are still its own. A save queued
  // a moment earlier (05-units.js) used to fire on the lobby after its setup had replaced
  // them, so a pass & play game could reopen with the other seat played by the computer.
  if (screenName !== 'game' && document.body.dataset.screen === 'game') flushLocalGameSave();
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
    document.body.classList.remove('game-over');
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
  // Signed out, "leaving" lands on the start screen (Play locally, Training…): call it the
  // main menu rather than "Login", which read like a sign-in step.
  const toLobby = exitScreen === 'lobby';
  returnLobbyButton.textContent = toLobby ? 'Lobby' : 'Main menu';
  returnLobbyButton.setAttribute('aria-label', toLobby ? 'Leave game for the lobby' : 'Leave game for the main menu');
  // One label everywhere you can leave a game: the More row, Settings, the win box and the report.
  settingsReturnLobbyButton.textContent = toLobby ? 'Lobby' : 'Main menu';
  winnerReturnButton.textContent = toLobby ? 'Lobby' : 'Main menu';
  settingsLogoutButton.style.display = authToken ? 'block' : 'none';
}

function syncRoomLabels() {
  const roomName = normalizeRoomName(currentRoomId);
  const hasRoomName = Boolean(roomName);
  const joining = isRoomJoinActive();
  shareRoomCode.textContent = hasRoomName ? roomName : '';
  shareRoomBox.style.display = (hasRoomName || joining) && !isLocalMode() && document.body.dataset.screen !== 'game' ? '' : 'none';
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

// Kept up to date from scroll events: reading scrollX/scrollY at the start of a
// render forced a layout of the whole page first.
const lastPageScroll = { x: window.scrollX, y: window.scrollY };
window.addEventListener('scroll', () => {
  lastPageScroll.x = window.scrollX;
  lastPageScroll.y = window.scrollY;
}, { passive: true });

function captureGameScrollPosition() {
  if (document.body.dataset.screen !== 'game') {
    return null;
  }

  return { x: lastPageScroll.x, y: lastPageScroll.y };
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

