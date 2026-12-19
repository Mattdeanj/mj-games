function startLocalGame(restoredGame, settings = gameSetupSettings) {
  resetGameSessionState();
  const requestedSettings = normalizeGameSetupSettings(restoredGame?.settings || settings);
  const normalizedSettings = normalizeGameSetupSettings({
    ...requestedSettings,
    seatModes: getEffectiveLocalSeatModes(requestedSettings),
  });
  const localSeatModes = getEffectiveLocalSeatModes(normalizedSettings);
  gameSetupSettings = normalizedSettings;
  currentRoomId = normalizeRoomName(restoredGame?.id) || generateLocalRoomId();
  if (!currentRoomId) {
    showToast('All Navy room names are currently in use. End one of your saved games before starting another.');
    showScreen(authToken ? 'lobby' : 'login');
    return false;
  }
  localExitScreen = restoredGame?.localExitScreen || (authToken ? 'lobby' : 'login');
  setGameMode('local');
  localOpponentType = restoredGame?.localOpponentType || normalizedSettings.opponentType || 'human';
  localCpuDifficulty = restoredGame?.localCpuDifficulty || normalizedSettings.cpuDifficulty || 'medium';
  localControlledPlayerNumbers = getLocalPlayerNumbers(normalizedSettings).filter(
    (playerNumber) => localSeatModes[playerNumber] !== 'cpu',
  );
  lastLocalSightSeat = null;
  localCpuPlayerNumbers = getLocalPlayerNumbers(normalizedSettings).filter(
    (playerNumber) => localSeatModes[playerNumber] === 'cpu',
  );
  localPlayerNumber =
    restoredGame?.localPlayerNumber && localControlledPlayerNumbers.includes(restoredGame.localPlayerNumber)
      ? restoredGame.localPlayerNumber
      : (localControlledPlayerNumbers[0] || localCpuPlayerNumbers[0] || 1);
  currentPlayerNames =
    restoredGame?.currentPlayerNames || getLocalPlayerNamesForSettings(localOpponentType, localCpuDifficulty, normalizedSettings);
  restoreAutoAttackTargets(restoredGame?.autoAttackTargets);
  showScreen('game');
  applyGameState(
    restoredGame?.state ? cloneGameState(restoredGame.state) : createInitialLocalGameState(normalizedSettings),
    currentPlayerNames,
  );
  scrollGameViewToBoard();
  // The game's name ("SEAL TEAM SIX") in words, not a bare code: "New battle: Seal Team Six".
  const battleName = String(currentRoomId || '').toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  // A new mission opens on its briefing card, which already names it: the game's code name
  // in a toast under that card only stacked a second banner over the board's top on a phone.
  if (restoredGame || !currentGameState?.campaignMission) {
    showToast(restoredGame ? `Back to the battle: ${battleName}.` : `New battle: ${battleName}.`);
  }
  return true;
}

function restoreLocalGame(roomId) {
  const normalizedRoomId = normalizeRoomName(roomId);
  if (!normalizedRoomId) {
    return false;
  }

  const savedGame = getSavedLocalGames().find((game) => normalizeRoomName(game.id) === normalizedRoomId);
  if (!savedGame?.state) {
    removeSavedLocalGame(normalizedRoomId);
    return false;
  }

  const started = Boolean(startLocalGame({
    id: savedGame.id,
    state: savedGame.state,
    settings: savedGame.settings,
    localPlayerNumber: savedGame.localPlayerNumber,
    currentPlayerNames: savedGame.currentPlayerNames,
    localExitScreen: savedGame.localExitScreen,
    localOpponentType: savedGame.localOpponentType,
    localCpuDifficulty: savedGame.localCpuDifficulty,
  }));
  if (started) restoreSavedMission(savedGame);
  return started;
}

function setAccountPill() {
  if (authUsername) {
    accountPill.textContent = authUsername;
    accountPill.classList.add('visible');
  } else {
    accountPill.textContent = '';
    accountPill.classList.remove('visible');
  }

  syncExitControls();
  try {
    refreshTurnReminderButtons()?.catch?.(() => {});
  } catch (error) {
    // Called during boot before the reminder controls exist.
  }
}

function setAuthError(message) {
  authError.textContent = message || '';
}

/**
 * One voice for toasts. The rules engine (here and on the server) words its refusals for
 * developers ("Attack payload is invalid.", "Shipyard not found for your player."); the
 * player sees the same refusal in plain words. Unlisted messages pass through unchanged.
 * Built inside the function: toasts can fire during boot, before later files' constants exist.
 */
function toPlayerVoice(message) {
  if (typeof message !== 'string') return message;
  const plain = {
    'Shipyard not found for your player.': 'You have no shipyard to build at.',
    'Shipyard not found.': 'You have no shipyard to build at.',
    'One or more units were not found.': 'Some of those units are no longer on the board.',
    'Destination is not a valid move.': "Can't move there.",
    'Attack payload is invalid.': "That attack can't be made.",
    'Torpedo target is invalid.': "That can't be torpedoed.",
    'Tomahawk target is invalid.': "That isn't a Tomahawk target.",
    'Mine placement ship is invalid.': "That ship can't lay a mine.",
    'Unable to build that unit.': "That unit can't be built right now.",
    'Structure build failed.': "That can't be built there.",
    'Island capture failed.': "That island can't be captured right now.",
    'Island not found.': "Couldn't find that island.",
    'Carrier not found.': 'That carrier is no longer available.',
    'Tower must be destroyed first.': 'Destroy the island tower first.',
    'Enemy dock must be destroyed first.': 'Destroy the enemy dock first.',
    'No adjacent amphibious unit.': 'No amphibious unit is next to it.',
    'That is not a valid Raider drop tile.': "Raiders can't drop on that square.",
    'That submarine is already resurfaced.': 'That submarine is already surfaced.',
    'There is no compatible friendly ship with room for that helicopter here.': 'No friendly ship here can take that helicopter.',
    'Choose any land or coastal water tile that is not occupied by enemies and not within 2 tiles of an enemy shipyard.':
      'Pick a land or coastal water square with no enemies on it, at least 3 squares from an enemy shipyard.',
  };
  return plain[message.trim()] || message;
}

function showToast(message) {
  message = toPlayerVoice(message);
  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }

  const repeat = fillToast(message);
  // Where it was raised: a game's toast goes when the player leaves the game (06b).
  toastBanner.dataset.shownOn = document.body.dataset.screen || '';
  toastBanner.dataset.shownAt = String(Date.now());
  // Reading starts once a turn callout standing over the panel has gone.
  if (!repeat) toastShownAt = Date.now() + getTurnCalloutCoverMs();
  toastBanner.classList.add('visible');
  syncLiveStatusStack();
  if (!repeat) replayToastEntrance();

  // A turn callout standing over the panel (phones, a new turn) hides it for a moment:
  // the toast's reading time starts once the callout has gone (22j-turn-callout.js).
  const duration = toastDuration(message, repeat) + getTurnCalloutCoverMs();
  toastHideAt = Date.now() + duration;
  toastTimer = window.setTimeout(hideToast, duration);
}

/**
 * Connection status line. `tone` is 'warning' (lost / retrying), 'ok' (back online,
 * fades by itself) or 'error'; `detail` is an optional second, calmer line.
 */
function setConnectionBanner(message, { tone = 'warning', detail = '' } = {}) {
  fillStatusBanner(connectionBanner, message, detail);
  connectionBanner.classList.toggle('visible', Boolean(message));
  connectionBanner.dataset.tone = message ? tone : '';
  syncLiveStatusStack();
}

function setPlayerLeftBanner(message, detail = '') {
  fillStatusBanner(playerLeftBanner, message, detail);
  playerLeftBanner.dataset.tone = '';
  playerLeftBanner.classList.toggle('visible', Boolean(message));
  syncLiveStatusStack();
}

function getPlayerDisplayName(playerNumber) {
  return currentPlayerNames[playerNumber] || getTeamName(playerNumber);
}

function getPossessiveName(name) {
  return name.endsWith('s') ? `${name}'` : `${name}'s`;
}

/* ---------- The match log in plain words ----------
 * The rules engine (here and on the server) writes terse lines such as
 * "Player 2 destroyer moved from (3, 4) to (3, 6)." The log view rewords them for
 * players: fleet names (without the "(CPU Easy)" tag, so "Gray's Destroyer", not
 * "Gray (CPU Easy)'s destroyer"), unit names, and squares as the board labels them
 * ("D5"). The raw lines stay in the game state; the log's View key reads their
 * coordinates. */
const LOG_PLAIN_UNIT_IDS = Object.keys(UNIT_LABELS)
  .filter((id) => !['mine', 'pirate', 'tower', 'dock', 'iceberg', 'seal', 'admiral'].includes(id));
const LOG_UNIT_TOKEN = [
  ...Object.values(UNIT_LABELS).map((label) => label.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')),
  ...Object.keys(UNIT_LABELS),
].sort((a, b) => b.length - a.length).join('|');
const LOG_PLAYER_TOKEN = '([1-4]|pirate|engineer)';

function getLogFleetName(player) {
  if (player === 'pirate') return 'the pirates';
  if (player === 'engineer') return 'the Engineer';
  return String(getPlayerDisplayName(Number(player))).replace(/\s*\((?:CPU|Computer)\b[^)]*\)$/i, '');
}

function getLogUnitLabel(token) {
  return UNIT_LABELS[token] || token;
}

/** "Gray's Destroyer"; a pirate raider is "the Pirate Raider". */
function getLogUnitRef(player, token) {
  const label = getLogUnitLabel(token);
  if (player === 'pirate') return `the ${label}`;
  return `${getPossessiveName(getLogFleetName(player))} ${label}`;
}

/** "a Destroyer", "an F/A-18 Super Hornet", "an MH-60R Seahawk". */
function withLogArticle(label) {
  return `${/^([AEIOU]|F[-/]|M[HQ]-)/.test(label) ? 'an' : 'a'} ${label}`;
}

function getLogSquare(row, col) {
  return formatBoardCoordinateLabel(Number(row), Number(col));
}

function capitalizeLogLine(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Anything without its own wording: names, units and squares swapped in place. */
function rewordLogLine(entry) {
  return entry
    // "THE GAUNTLET: Round 4…" -> "The Gauntlet: Round 4…"
    .replace(/^([A-Z][A-Z' ]{3,}):/, (_match, title) => `${title.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase())}:`)
    .replace(new RegExp(`\\bPlayer ${LOG_PLAYER_TOKEN} (marines)\\b`, 'g'), (_match, player, word) => `${getPossessiveName(getLogFleetName(player))} ${word}`)
    .replace(new RegExp(`\\bPlayer ${LOG_PLAYER_TOKEN} (${LOG_UNIT_TOKEN})(?![\\w'])`, 'g'), (_match, player, unit) => getLogUnitRef(player, unit))
    .replace(new RegExp(`\\bPlayer ${LOG_PLAYER_TOKEN}'s\\b`, 'g'), (_match, player) => getPossessiveName(getLogFleetName(player)))
    .replace(new RegExp(`\\bPlayer ${LOG_PLAYER_TOKEN}\\b`, 'g'), (_match, player) => getLogFleetName(player))
    // "destroyer p1-destroyer-0" (an internal unit id) -> "Black's Destroyer"
    .replace(new RegExp(`\\b(${LOG_UNIT_TOKEN}) p([1-4])-[a-z_]+-\\d+\\b`, 'g'), (_match, unit, player) => getLogUnitRef(player, unit))
    .replace(/\(\s*(\d+),\s*(\d+)\s*\)/g, (_match, row, col) => getLogSquare(row, col))
    .replace(new RegExp(`\\b(from|onto|on|with|boarded|aboard|into|repaired) (${LOG_PLAIN_UNIT_IDS.join('|')})\\b`, 'g'), (_match, word, unit) => `${word} ${withLogArticle(getLogUnitLabel(unit))}`)
    .replace(new RegExp(`\\b(the) (${LOG_PLAIN_UNIT_IDS.join('|')})\\b`, 'g'), (_match, word, unit) => `${word} ${getLogUnitLabel(unit)}`)
    // "the incoming Gray's B-2" -> "Gray's incoming B-2"
    .replace(/\bthe incoming (\S+'s?) /g, '$1 incoming ')
    // A pirate raider's attack (the engine's present tense) reads like everyone else's.
    .replace(/ attacks (.+) with (\d+) (?:dice|die)\.$/, (_match, target, dice) => ` attacked ${target} with ${dice} ${Number(dice) === 1 ? 'die' : 'dice'}.`);
}

function formatLogEntries(entries) {
  let attackContext = null;
  const P = LOG_PLAYER_TOKEN;
  const U = `(${LOG_UNIT_TOKEN})`;
  const SQ = '\\((\\d+), ?(\\d+)\\)';
  const patterns = [
    [new RegExp(`^Player ${P} ${U} moved from ${SQ} to ${SQ}\\.$`), (m) =>
      `${getLogUnitRef(m[1], m[2])} moved from ${getLogSquare(m[3], m[4])} to ${getLogSquare(m[5], m[6])}.`],
    // A pirate's attack names its ship too ("Player pirate pirate attacks ..."), so its rolls are the pirates'.
    [new RegExp(`^Player ${P}(?: ${U})? attacks Player ${P} ${U} with (\\d+) (?:dice|dies|die)\\.$`), (m) => {
      attackContext = { attacker: m[1], defender: m[3] };
      const dice = Number(m[5]);
      const who = m[2] ? getLogUnitRef(m[1], m[2]) : getLogFleetName(m[1]);
      return `${who} attacked ${getLogUnitRef(m[3], m[4])} with ${dice} ${dice === 1 ? 'die' : 'dice'}.`;
    }],
    [/^Attack roll (\d+): (hit|miss) \((0?\.\d+)\)\.$/, (m) => (attackContext
      ? `${getLogFleetName(attackContext.attacker)} rolled a ${m[3]}${m[2] === 'hit' ? ' for a hit.' : '.'}`
      : null)],
    // A stand-off weapon's shot ("fired a Harpoon from ... at ...") names who rolls its dice.
    [new RegExp(`^Player ${P} fired an? .+ from \\S+ at Player ${P} \\S+\\.$`), (m) => {
      attackContext = { attacker: m[1], defender: m[2] };
      return null;
    }],
    [/^(?!Attack |Counterattack )(\S+) roll (\d+): (hit|miss) \((0?\.\d+)\)\.$/, (m) => (attackContext
      ? `${getLogFleetName(attackContext.attacker)} rolled a ${m[4]}${m[3] === 'hit' ? ' for a hit.' : '.'}`
      : null)],
    [/^(\S+): automatic hit\.$/, (m) => `The ${m[1]} hit automatically.`],
    [new RegExp(`^(Counterattack: )?Player ${P} ${U} (?:attacked|hit) Player ${P} ${U} for (\\d+) damage\\.$`), (m) => {
      const damage = Number(m[6]);
      const line = damage > 0
        ? `${getLogUnitRef(m[2], m[3])} hit ${getLogUnitRef(m[4], m[5])} for ${damage} damage.`
        : `${getLogUnitRef(m[2], m[3])} fired on ${getLogUnitRef(m[4], m[5])}: no damage.`;
      return m[1] ? `Counterattack: ${line}` : line;
    }],
    [new RegExp(`^Player ${P} ${U} was destroyed( by counterattack| by tower)?\\.$`), (m) =>
      `${capitalizeLogLine(getLogUnitRef(m[1], m[2]))} was destroyed${m[3] === ' by counterattack' ? ' in the counterattack' : m[3] === ' by tower' ? ' by a tower' : ''}.`],
    [/^Counterattack roll: (hit|miss) \((0?\.\d+)\)\.$/, (m) => (attackContext
      ? `${getLogFleetName(attackContext.defender)} rolled a ${m[2]} on counterattack${m[1] === 'hit' ? ' for a hit.' : '.'}`
      : null)],
    [new RegExp(`^Player ${P} built ${U} (?:at shipyard|on island) ${SQ}\\.$`), (m) =>
      `${getLogFleetName(m[1])} built ${withLogArticle(getLogUnitLabel(m[2]))} at ${getLogSquare(m[3], m[4])}.`],
    // Turn start boarding: both engines write unit type ids ("Player 1 f35 auto-loaded onto carrier").
    [new RegExp(`^Player ${P} ${U} auto-loaded onto ${U} at turn start\\.$`), (m) =>
      `${getLogUnitRef(m[1], m[2])} landed on ${withLogArticle(getLogUnitLabel(m[3]))} at the start of the turn.`],
    [new RegExp(`^Player ${P} ${U} auto-loaded a SEAL Team at turn start\\.$`), (m) =>
      `${getLogUnitRef(m[1], m[2])} took a SEAL Team aboard at the start of the turn.`],
    [new RegExp(`^Player ${P} ${U} auto-loaded (\\d+) infantry units? at turn start\\.$`), (m) =>
      `${getLogUnitRef(m[1], m[2])} took ${m[3] === '1' ? 'a squad' : `${m[3]} squads`} aboard at the start of the turn.`],
  ];

  return entries.map((entry) => {
    const text = String(entry ?? '');
    for (const [pattern, format] of patterns) {
      const match = text.match(pattern);
      if (!match) continue;
      const line = format(match);
      if (line) return capitalizeLogLine(line);
    }
    return capitalizeLogLine(rewordLogLine(text));
  });
}

function isRollReportEntry(entry) {
  return entry.includes(' rolled a ');
}

function setReportMessage(message) {
  reportBannerText.textContent = 'Log';
  reportBanner.classList.add('visible');
}

function playNextReportEntry() {
  if (reportPlaybackTimer || reportQueue.length === 0) {
    return;
  }

  const nextEntry = reportQueue.shift();
  if (!nextEntry) {
    return;
  }

  setReportMessage(nextEntry.message);
  reportPlaybackTimer = window.setTimeout(() => {
    reportPlaybackTimer = null;
    playNextReportEntry();
  }, nextEntry.delayMs);
}

function enqueueReportEntries(entries) {
  reportQueue = [];
  if (reportPlaybackTimer) {
    window.clearTimeout(reportPlaybackTimer);
    reportPlaybackTimer = null;
  }
  setReportMessage('Log');
}

async function fetchJson(url, options) {
  const headers = new Headers(options?.headers || {});
  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

function persistAuth() {
  if (authToken && authUsername) {
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ token: authToken, username: authUsername }),
    );
    return;
  }

  localStorage.removeItem(AUTH_STORAGE_KEY);
}

function clearPersistedAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

function hydratePersistedAuth() {
  const saved = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!saved) {
    return false;
  }

  try {
    const parsed = JSON.parse(saved);
    if (typeof parsed?.token !== 'string' || typeof parsed?.username !== 'string') {
      clearPersistedAuth();
      return false;
    }

    authToken = parsed.token;
    authUsername = parsed.username;
    return true;
  } catch {
    clearPersistedAuth();
    return false;
  }
}

/* ---------- Offline play ---------- */
/** A request that never reached the server (no connection), as opposed to one it refused. */
function isNetworkFailure(error) {
  return !navigator.onLine || error instanceof TypeError;
}

function syncOfflineNotice() {
  document.getElementById('offline-notice')?.classList.toggle('hidden', navigator.onLine);
  document.body.classList.toggle('is-offline', !navigator.onLine);
}

/** Keep a copy of the game on the device so local games open with no connection. */
function registerOfflineWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register(withBasePath('/offline-sw.js'), { scope: withBasePath('/') })
    .catch((error) => console.warn('Offline copy unavailable:', error));
}

window.addEventListener('offline', syncOfflineNotice);
window.addEventListener('online', () => {
  syncOfflineNotice();
  // Signed in before going offline: pick the session back up.
  if (authToken && document.body.dataset.screen === 'login') restoreSession();
});

async function restoreSession() {
  if (!authToken || !authUsername) {
    if (!hydratePersistedAuth()) {
      return false;
    }
  }

  try {
    const session = await fetchJson(withBasePath('/session'));
    authUsername = session.username;
    persistAuth();
    setAccountPill();
    setGameMode(null);
    showScreen('lobby');
    await loadOpenRooms();
    return true;
  } catch (error) {
    // Offline: keep the sign-in for when the connection returns; local play still works.
    if (isNetworkFailure(error)) {
      syncOfflineNotice();
      return false;
    }
    authToken = null;
    authUsername = null;
    clearPersistedAuth();
    setAccountPill();
    return false;
  }
}

async function loadRules() {
  const [mapData, unitRules, config] = await Promise.all([
    fetchJson(withBasePath('/rules/map.json')),
    fetchJson(withBasePath('/rules/units.json')),
    fetchJson(withBasePath('/rules/config.json')),
  ]);

  currentMapData = mapData;
  currentUnitRules = unitRules;
  currentConfig = config;
}

let authRequestPending = false;

/** Login / Register keys show "Signing in…" / "Creating account…" and can't be tapped twice. */
function setAuthBusy(endpoint) {
  authRequestPending = Boolean(endpoint);
  [loginButton, registerButton].forEach((button) => {
    if (!button) return;
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent;
    const busy = button.id === (endpoint === 'register' ? 'register-button' : 'login-button');
    button.textContent = endpoint && busy
      ? (endpoint === 'register' ? 'Creating account…' : 'Signing in…')
      : button.dataset.idleLabel;
    button.disabled = authRequestPending;
    button.classList.toggle('is-busy', Boolean(endpoint) && busy);
  });
  document.querySelector('.login-panel')?.setAttribute('aria-busy', authRequestPending ? 'true' : 'false');
}

async function authenticate(endpoint) {
  if (authRequestPending) return;
  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  if (!username || !password) {
    setAuthError(!username ? 'Enter a username.' : 'Enter a password.');
    (!username ? usernameInput : passwordInput).focus();
    return;
  }

  setAuthError('');
  setAuthBusy(endpoint);

  try {
    const data = await fetchJson(withBasePath(`/${endpoint}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    authToken = data.token;
    authUsername = data.username;
    persistAuth();
    setAccountPill();
    setGameMode(null);
    showScreen('lobby');
    await loadOpenRooms();
    consumePendingInvite();
  } catch (error) {
    setAuthError(isNetworkFailure(error)
      ? 'No connection. You can still play locally.'
      : error.message);
  } finally {
    setAuthBusy(null);
  }
}

function createJoinRoomPayload(roomId) {
  return {
    roomId,
    settings: normalizeGameSetupSettings(pendingJoinSettings ?? gameSetupSettings),
  };
}

function normalizeRoomName(roomId) {
  return (roomId || '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function ensureSocket() {
  if (socket) {
    socket.auth = { token: authToken };
    if (!socket.connected) {
      socket.connect();
    }
    return socket;
  }

  socket = io({
    autoConnect: false,
    auth: { token: authToken },
    path: withBasePath('/socket.io'),
    reconnection: true,
  });

  socket.on('connect', () => {
    noteSocketConnected();

    if (pendingJoinRoomId) {
      socket.emit('join_room', createJoinRoomPayload(pendingJoinRoomId));
      noteRoomJoinSent();
    } else if (pendingCreateRoomRequested) {
      // A new room was requested before the socket finished connecting.
      pendingCreateRoomRequested = false;
      socket.emit('join_room', createJoinRoomPayload(undefined));
      noteRoomJoinSent();
    }
  });

  socket.on('disconnect', () => {
    if (currentRoomId) {
      noteSocketLost();
      pendingJoinRoomId = currentRoomId;
    }
  });

  socket.io.on('reconnect_attempt', (attempt) => noteReconnectAttempt(attempt));

  socket.on('connect_error', (error) => {
    if (error?.message !== 'Unauthorized') {
      // Transport errors ("xhr poll error") mean nothing to a player: say what's happening.
      noteSocketUnreachable();
      return;
    }

    // The login screen says why (setAuthError), so no banner on top of it.
    authToken = null;
    authUsername = null;
    clearPersistedAuth();
    resetGameSessionState();
    setGameMode(null);
    setAccountPill();
    setAuthError('Your session expired. Please log in again.');
    showScreen('login');
  });

  socket.on('team_ping', (payload) => handleIncomingTeamPing(payload));

  socket.on('room_ready', ({ playerNumbers, cpuPlayerNumbers, roomId, playerNames, seatModes, cpuDifficulty }) => {
    // The server sends this to everyone seated whenever someone takes a seat: for a host
    // already at the board it means a friend joined, not that the room is new.
    const alreadyAtBoard = Boolean(currentGameState) && Boolean(currentRoomId) && currentRoomId === roomId
      && document.body.dataset.screen === 'game' && !isLocalMode();
    const openSeatsBefore = alreadyAtBoard ? getOpenOnlineSeats(currentGameState) : [];
    noteRoomJoinSettled();
    setGameMode('multiplayer');
    localControlledPlayerNumbers = Array.isArray(playerNumbers) ? playerNumbers : [];
    localCpuPlayerNumbers = Array.isArray(cpuPlayerNumbers) ? cpuPlayerNumbers : [];
    localPlayerNumber = localControlledPlayerNumbers[0] || localCpuPlayerNumbers[0] || 1;
    localCpuDifficulty =
      cpuDifficulty === 'easy' || cpuDifficulty === 'hard'
        ? cpuDifficulty
        : 'medium';
    currentRoomId = roomId || pendingJoinRoomId;
    pendingJoinRoomId = currentRoomId;
    pendingCreateRoomRequested = false;
    if (seatModes) {
      gameSetupSettings = normalizeGameSetupSettings({
        ...gameSetupSettings,
        seatModes,
      });
    }
    currentPlayerNames = playerNames || currentPlayerNames;
    syncRoomLabels();
    notePlayerRejoined();
    if (!noteOnlineSeatsFilled(openSeatsBefore)) showToast('Room ready.');
    showScreen('game');
    scrollGameViewToBoard();
    reportClientVisibility();
    if (currentGameState) {
      scheduleCpuTurnIfNeeded();
    }
  });

  socket.on('cpu_driver', ({ cpuPlayerNumbers }) => {
    // The server decides which connected player's browser runs the CPU seats.
    localCpuPlayerNumbers = Array.isArray(cpuPlayerNumbers) ? cpuPlayerNumbers : [];
    if (localCpuPlayerNumbers.length === 0 && onlineCpuFallbackTimer) {
      window.clearTimeout(onlineCpuFallbackTimer);
      onlineCpuFallbackTimer = null;
    }
    if (currentGameState) {
      scheduleCpuTurnIfNeeded();
    }
  });

  socket.on('game_state', ({ state, playerNames, undoMovePlayer }) => {
    multiplayerUndoMovePlayer = undoMovePlayer ?? null;
    if (currentGameState?.winner && state && !state.winner && state.turn <= 1) {
      // A rematch replaced the finished game: start clean instead of animating
      // every unit from its old position.
      stopVictoryCelebration();
      clearSelectionState();
      lastAnnouncedGauntletRound = null;
      currentGameState = null;
      if (winnerRematchButton) {
        winnerRematchButton.disabled = false;
        winnerRematchButton.textContent = 'Play Again';
      }
    }
    applyGameState(state, playerNames);
  });

  socket.on('game_error', ({ message }) => {
    if (noteRoomJoinFailed(message)) return;
    showToast(message);
  });

  socket.on('player_left', () => {
    setPlayerLeftBanner('Opponent disconnected', 'Waiting for them to rejoin.');
  });

  socket.on('room_closed', ({ roomId }) => {
    if (!roomId || roomId !== currentRoomId) {
      return;
    }

    showToast('This online game was ended and removed from the lobby.');
    resetGameSessionState();
    loadOpenRooms();
    showScreen('lobby');
  });

  socket.connect();
  return socket;
}

function reportClientVisibility() {
  if (socket?.connected && currentRoomId && !isLocalMode()) {
    socket.emit('client_visibility', { visible: !document.hidden });
  }
}

document.addEventListener('visibilitychange', reportClientVisibility);

async function endSavedGame(roomId) {
  if (!authToken) {
    showToast('Log in before managing online games.');
    return;
  }

  if (!roomId || !(await askEndGame(roomId))) {
    return;
  }

  try {
    await fetchJson(withBasePath(`/rooms/${encodeURIComponent(roomId)}/end`), {
      method: 'POST',
    });
    if (currentRoomId === roomId) {
      resetGameSessionState();
      showScreen('lobby');
    }
    await loadOpenRooms();
    showToast(`Ended game ${roomId}.`);
  } catch (error) {
    showToast(error?.message || 'Unable to end that game.');
  }
}

function renderLocalActiveGames() {
  return getSavedLocalGames().map((game) => ({
    ...game,
    source: 'local',
    updated_at: game.updatedAt || new Date().toISOString(),
  }));
}

function formatLobbyAgo(value) {
  const time = new Date(value || 0).getTime();
  if (!time) return '';
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(time).toLocaleDateString();
}

/**
 * Reads something declared in a later script file (22*), or returns `fallback`.
 * A signed-in player's lobby is first drawn during boot (`restoreSession` in
 * 21-render-game-and-boot.js), before the later files' `const`s exist; touching one
 * then throws (even `typeof`), which used to replace both lobby lists with an error.
 */
function readLateBinding(read, fallback = null) {
  try {
    return read();
  } catch (error) {
    if (error instanceof ReferenceError) return fallback;
    throw error;
  }
}

/** "Capture the Flag · Strait" for a saved game card. */
function describeSavedGameKind(game) {
  const state = game.state || {};
  const missionId = state.campaignMission;
  if (missionId && typeof getMission === 'function') {
    const mission = getMission(missionId);
    if (mission?.title) return { mode: 'Mission', map: mission.title, modeKey: state.objectiveMode || 'carrier_elimination' };
  }
  const modeKey = game.objectiveMode || state.objectiveMode || game.settings?.objectiveMode || 'carrier_elimination';
  const mapKey = game.boardLayoutMode || state.setupSettings?.boardLayoutMode || game.settings?.boardLayoutMode || 'default';
  const modeName = readLateBinding(() => MODE_INFO[modeKey]?.name) || modeKey.replace(/_/g, ' ');
  let mapName;
  if (modeKey === 'harbor_town') {
    mapName = 'Harbor Town';
  } else {
    const label = document.querySelector(`input[name="board-layout-mode"][value="${mapKey}"]`)?.closest('label');
    mapName = label?.querySelector('.layout-option-copy strong')?.firstChild?.textContent?.trim()
      || { default: 'Classic', world_map: 'World Map', three_isles: 'Three Isles', open_ocean: 'Open Ocean' }[mapKey]
      || mapKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return { mode: modeName, map: mapName, modeKey };
}

/** A lobby list that couldn't load: a plain-language reason and a Retry key. */
function makeLobbyLoadErrorState(text) {
  const emptyState = document.createElement('div');
  emptyState.className = 'empty-state lobby-load-error';
  emptyState.setAttribute('role', 'status');
  const message = document.createElement('span');
  message.textContent = text;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'refresh-button lobby-retry-button';
  retry.textContent = 'Retry';
  retry.addEventListener('click', () => loadOpenRooms());
  emptyState.append(message, retry);
  return emptyState;
}

function setRoomsRefreshBusy(busy) {
  if (!refreshRoomsButton) return;
  if (busy) {
    if (!refreshRoomsButton.dataset.idleLabel) refreshRoomsButton.dataset.idleLabel = refreshRoomsButton.textContent;
    refreshRoomsButton.textContent = '↻ Loading…';
  } else if (refreshRoomsButton.dataset.idleLabel) {
    refreshRoomsButton.textContent = refreshRoomsButton.dataset.idleLabel;
    delete refreshRoomsButton.dataset.idleLabel;
  }
  refreshRoomsButton.disabled = busy;
  refreshRoomsButton.setAttribute('aria-busy', busy ? 'true' : 'false');
}

var lobbyLoadSequence = 0;

async function loadOpenRooms() {
  const localGames = renderLocalActiveGames();
  const sequence = ++lobbyLoadSequence;

  try {
    let rooms = [];
    let activeGames = [];
    let loadError = null;
    if (authToken) {
      setRoomsRefreshBusy(true);
      try {
        [rooms, activeGames] = await Promise.all([
          fetchJson(withBasePath('/rooms')),
          fetchJson(withBasePath('/my-games')),
        ]);
      } catch (error) {
        loadError = error;
        rooms = [];
        activeGames = [];
      }
      // A newer refresh started while this one waited: let it draw the lists.
      if (sequence !== lobbyLoadSequence) return;
      setRoomsRefreshBusy(false);
    }

    if (loadError) {
      // Never show a raw "Failed to fetch" / "Load failed"; local saved games still list below.
      const offline = isNetworkFailure(loadError);
      openRoomList.replaceChildren(makeLobbyLoadErrorState(offline
        ? "Can't reach the game server. Check your connection, then retry."
        : "Couldn't load open rooms right now."));
    } else {
      cachedOpenRooms = rooms;
      cachedActiveOnlineGames = activeGames;
    }

    if (loadError) {
      // Handled above.
    } else if (!rooms.length) {
      const emptyState = document.createElement('div');
      emptyState.className = 'empty-state';
      emptyState.textContent = authToken
        ? 'No open rooms right now. Start a game with a remote seat to open one.'
        : 'Sign in to see public rooms.';
      openRoomList.replaceChildren(emptyState);
    } else {
      const roomCards = rooms.map((room) => {
        const item = document.createElement('div');
        item.className = 'open-room';

        const meta = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = room.id;
        const subtitle = document.createElement('small');
        const waitingPlayers =
          [room.player1_username, room.player2_username, room.player3_username, room.player4_username]
            .filter(Boolean);
        const seatSummary = waitingPlayers.length ? `${waitingPlayers.join(', ')} waiting` : 'Waiting for players';
        subtitle.textContent = [seatSummary, `opened ${formatLobbyAgo(room.created_at)}`].join(' · ');
        meta.append(title, subtitle);

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Join';
        button.addEventListener('click', () => {
          joinRoom(room.id);
        });

        item.append(meta, button);
        return item;
      });

      openRoomList.replaceChildren(...roomCards);
    }

    const allActiveGames = [
      ...localGames,
      ...activeGames.map((game) => ({ ...game, source: 'online' })),
    ];

    if (!allActiveGames.length) {
      const emptyState = document.createElement('div');
      emptyState.className = 'empty-state';
      emptyState.textContent = loadError
        ? 'Your online games will show here once the server is reachable.'
        : 'No saved games yet.';
      activeGameList.replaceChildren(emptyState);
    } else {
      const activeCards = allActiveGames
        .sort((a, b) => new Date(b.updated_at || b.updatedAt || 0).getTime() - new Date(a.updated_at || a.updatedAt || 0).getTime())
        .map((game) => {
        const item = document.createElement('div');
        item.className = 'open-room';

        const meta = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = game.id;
        const subtitle = document.createElement('small');
        if (game.source === 'local') {
          const seatSummary = getLocalPlayerNumbers(game.settings || DEFAULT_GAME_SETUP_SETTINGS)
            .map((playerNumber) => {
              const name = game.currentPlayerNames?.[playerNumber] || LOCAL_PLAYER_NAMES[playerNumber];
              return name;
            })
            .join(' vs ');
          subtitle.textContent = ['On this device', seatSummary, formatLobbyAgo(game.updated_at || game.updatedAt)].filter(Boolean).join(' · ');
        } else {
          const opponent =
            [game.player1_username, game.player2_username, game.player3_username, game.player4_username]
              .filter((name) => name && name !== authUsername)
              .join(', ');
          subtitle.textContent = [
            game.status === 'waiting' ? 'Waiting for players' : 'In progress',
            opponent ? `vs ${opponent}` : '',
            formatLobbyAgo(game.updated_at),
          ].filter(Boolean).join(' · ');
        }
        item.classList.add(game.source === 'local' ? 'pm-game-local' : 'pm-game-online');
        title.dataset.kind = game.source === 'local' ? '📱' : '🌐';
        const kind = describeSavedGameKind(game);
        const kindLine = document.createElement('span');
        kindLine.className = 'pm-game-kind';
        kindLine.innerHTML = `<b></b><i aria-hidden="true">·</i><span></span>`;
        kindLine.querySelector('b').textContent = kind.mode;
        kindLine.querySelector('span').textContent = kind.map;
        const thumbArt = readLateBinding(() => getModeArt(kind.modeKey));
        if (thumbArt) {
          const thumb = document.createElement('span');
          thumb.className = 'pm-game-thumb';
          thumb.setAttribute('aria-hidden', 'true');
          thumb.innerHTML = thumbArt;
          item.append(thumb);
        }
        meta.append(title, kindLine, subtitle);
        const actions = document.createElement('div');
        actions.className = 'pm-game-actions';

        const resumeButton = document.createElement('button');
        resumeButton.type = 'button';
        resumeButton.textContent = 'Resume';
        resumeButton.addEventListener('click', () => {
          if (game.source === 'local') {
            restoreLocalGame(game.id);
          } else {
            joinRoom(game.id);
          }
        });

        const endButton = document.createElement('button');
        endButton.type = 'button';
        endButton.className = 'secondary-button pm-end-game';
        endButton.textContent = 'End';
        endButton.title = `End ${game.id}`;
        endButton.addEventListener('click', async () => {
          if (game.source === 'local') {
            if (!(await askEndGame(game.id))) {
              return;
            }
            removeSavedLocalGame(game.id);
            if (currentRoomId === game.id && isLocalMode()) {
              resetGameSessionState();
              showScreen(authToken ? 'lobby' : 'login');
            }
            loadOpenRooms();
            showToast(`Ended game ${game.id}.`);
          } else {
            endSavedGame(game.id);
          }
        });

        actions.append(resumeButton, endButton);
        item.append(meta, actions);
        return item;
      });

      activeGameList.replaceChildren(...activeCards);
    }
  } catch (error) {
    console.error('Lobby lists failed to render', error);
    if (sequence !== lobbyLoadSequence) return;
    setRoomsRefreshBusy(false);
    openRoomList.replaceChildren(makeLobbyLoadErrorState("Couldn't load open rooms right now."));
  }
}

function joinRoom(roomId, settings = gameSetupSettings, allowCreate = false) {
  if (!authToken) {
    showToast('Log in before joining a room.');
    return;
  }

  const normalizedRoomId = normalizeRoomName(roomId);

  if (!normalizedRoomId && !allowCreate) {
    showToast('Enter a room name first.');
    return;
  }

  if (isRoomJoinActive()) {
    // A second tap while the first is on its way would open a second room.
    revealRoomJoinCard();
    return;
  }

  pendingJoinRoomId = normalizedRoomId || null;
  pendingJoinSettings = normalizeGameSetupSettings(settings);
  pendingCreateRoomRequested = !normalizedRoomId;
  currentRoomId = normalizedRoomId || null;
  setGameMode('multiplayer');
  noteRoomJoinStarted(normalizedRoomId);
  ensureSocket();
  if (socket.connected) {
    pendingCreateRoomRequested = false;
    socket.emit('join_room', createJoinRoomPayload(normalizedRoomId || undefined));
    noteRoomJoinSent();
  }
}

function leaveCurrentGame() {
  const destination = getExitScreen();

  if (isLocalMode() && currentGameState?.winner) {
    removeSavedLocalGame();
  }

  resetGameSessionState();
  setGameMode(null);
  showScreen(destination);

  if (destination === 'lobby' && authToken) {
    loadOpenRooms();
  }
}

function logout() {
  clearPersistedAuth();
  resetGameSessionState();
  authToken = null;
  authUsername = null;
  setGameMode(null);
  setAccountPill();
  setAuthError('');
  showScreen('login');
}

/* Who moves first rotates from one new game to the next: black, then grey,
   then green and red when they're playing. */
const FIRST_SEAT_KEY = 'nw-first-seat';
function withRotatedFirstPlayer(settings = gameSetupSettings) {
  const normalized = normalizeGameSetupSettings(settings);
  if (normalized.scenarioSetup || normalized.objectiveMode === 'gauntlet' || normalized.objectiveMode === 'harbor_town') {
    return { ...normalized, firstPlayer: 1 };
  }
  const players = getLocalPlayerNumbers(normalized);
  let count = 0;
  try {
    count = Math.max(0, Number(localStorage.getItem(FIRST_SEAT_KEY)) || 0);
    localStorage.setItem(FIRST_SEAT_KEY, String(count + 1));
  } catch (error) {
    count = Math.floor(Math.random() * players.length);
  }
  return { ...normalized, firstPlayer: players[count % players.length] || 1 };
}

function startFreshLocalGame(settings = gameSetupSettings) {
  startLocalGame(undefined, withRotatedFirstPlayer(settings));
}

function renderCustomBoardEditor() {
  if (!currentMapData) {
    customBoardGrid.replaceChildren();
    return;
  }

  const selectedLookup = new Map(
    customBoardDraft.map((cell, index) => [`${cell.row},${cell.col}`, index]),
  );
  const shipyardLookup = new Map(
    getCustomBoardMapData().shipyards.map((shipyard) => [`${shipyard.row},${shipyard.col}`, shipyard.player]),
  );

  fitCustomBoardTiles();
  const compactTiles = customBoardGrid.classList.contains('compact-tiles');
  customBoardCountLabel.textContent =
    `${customBoardDraft.length}/${getRequiredCustomIslandCount()} island tiles selected`;
  saveCustomBoardButton.disabled = customBoardDraft.length !== getRequiredCustomIslandCount();

  const rows = Array.from({ length: currentMapData.gridSize }, (_, rowIndex) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'board-row';
    rowElement.style.gridTemplateColumns = `repeat(${currentMapData.gridSize}, var(--tile-size))`;

    const cells = Array.from({ length: currentMapData.gridSize }, (_, colIndex) => {
      const tile = document.createElement('button');
      tile.type = 'button';

      const tileKey = `${rowIndex},${colIndex}`;
      const selectedIndex = selectedLookup.get(tileKey);
      const isSelected = selectedIndex !== undefined;
      const isReserved = isReservedCustomTile(rowIndex, colIndex);
      const shipyardOwner = shipyardLookup.get(tileKey);

      tile.className = `tile ${isSelected ? 'island' : 'water'}`;
      if (shipyardOwner) {
        tile.classList.add('shipyard', 'disabled');
      } else {
        tile.classList.add('clickable');
      }

      tile.disabled = isReserved;
      tile.addEventListener('click', () => {
        const existingIndex = customBoardDraft.findIndex(
          (cell) => cell.row === rowIndex && cell.col === colIndex,
        );

        if (existingIndex >= 0) {
          customBoardDraft.splice(existingIndex, 1);
        } else if (customBoardDraft.length < getRequiredCustomIslandCount()) {
          customBoardDraft.push({ row: rowIndex, col: colIndex });
        }

        renderCustomBoardEditor();
      });

      const top = document.createElement('div');
      top.className = 'tile-top';

      const coords = document.createElement('strong');
      coords.textContent = formatBoardCoordinateLabel(rowIndex, colIndex);
      top.append(coords);

      const markers = document.createElement('div');
      markers.className = 'tile-markers';

      if (shipyardOwner) {
        const marker = document.createElement('span');
        marker.className = 'marker';
        // A phone's small squares fit only "Yard"; the team colour and the title name it.
        marker.textContent = compactTiles ? 'Yard' : `${getTeamName(shipyardOwner)} Yard`;
        tile.title = `${getTeamName(shipyardOwner)} Yard`;
        marker.classList.add(getTeamClass(shipyardOwner));
        markers.append(marker);
      }

      if (isSelected) {
        const islandMarker = document.createElement('span');
        islandMarker.className = 'marker';
        islandMarker.textContent = `I${currentMapData.islands[selectedIndex].value}`;
        markers.append(islandMarker);
      }

      top.append(markers);
      tile.append(top, document.createElement('div'));
      return tile;
    });

    rowElement.append(...cells);
    return rowElement;
  });

  customBoardGrid.replaceChildren(...rows);
}

/**
 * Sizes the editor's squares to the card. They used the board's default size (~48 px), so
 * on a phone the 11-column editor was twice the screen's width: only columns 1-6 showed,
 * the card's text ran off its right edge and Save sat far below. Returns the square size.
 */
function fitCustomBoardTiles() {
  const wrap = customBoardGrid.parentElement;
  const columns = currentMapData?.gridSize || 11;
  if (!wrap) return 48;
  customBoardGrid.style.removeProperty('--tile-size');
  // Squares under 40 px get the compact spacing; decide that first so the gaps measured are the ones used.
  customBoardGrid.classList.toggle('compact-tiles', wrap.clientWidth < columns * 46 + 20);
  // The grid's gap is the space between rows; each row's own gap (the same) spaces the columns.
  const styles = getComputedStyle(customBoardGrid);
  const gap = parseFloat(styles.columnGap) || 0;
  const padding = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
  const room = wrap.clientWidth - padding - gap * (columns - 1);
  const size = Math.max(22, Math.min(48, Math.floor(room / columns)));
  customBoardGrid.style.setProperty('--tile-size', `${size}px`);
  return size;
}

window.addEventListener('resize', () => {
  if (customBoardModal.classList.contains('visible')) renderCustomBoardEditor();
});

function openCustomBoardModal(action = null) {
  // A saved board keeps only islands that may still stand: one on a 3rd or 4th fleet's starting yard (saved
  // with fewer fleets) is dropped, so it can't sit selected on a square that can't be tapped.
  customBoardDraft = normalizeGameSetupSettings(gameSetupSettings).customIslandCells
    .filter((cell) => cell.row >= 0 && cell.col >= 0 && cell.row < (currentMapData?.gridSize ?? 0)
      && cell.col < (currentMapData?.gridSize ?? 0) && !isReservedCustomTile(cell.row, cell.col))
    .map((cell) => ({ ...cell }));
  pendingCustomBoardAction = action;
  customBoardSubtitle.textContent = action
    ? 'Tap tiles to place islands, then create the game from this board.'
    : 'Tap tiles to place islands, then save this custom board for later.';
  saveCustomBoardButton.textContent = action ? 'Create Game' : 'Save Board';
  customBoardModal.classList.add('visible');
  customBoardModal.setAttribute('aria-hidden', 'false');
  renderCustomBoardEditor();
}

function closeCustomBoardModal() {
  customBoardModal.classList.remove('visible');
  customBoardModal.setAttribute('aria-hidden', 'true');
  pendingCustomBoardAction = null;
}

function applyBoardLayoutMode(mode) {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    boardLayoutMode: mode,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
}

function applyIslandDensitySetting(islandDensity) {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    islandDensity,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
}

function applyWeatherModeSetting(weatherMode) {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    weatherMode,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
}

function applyObjectiveMode(mode) {
  gameSetupSettings = normalizeGameSetupSettings({
    ...gameSetupSettings,
    objectiveMode: mode,
  });
  persistLobbySettings();
  syncLobbySettingsForm();
}

function startConfiguredGame() {
  // Lobby games never carry campaign tweaks from an earlier mission.
  if (gameSetupSettings.scenarioSetup) {
    gameSetupSettings = { ...gameSetupSettings };
    delete gameSetupSettings.scenarioSetup;
  }
  if (gameSetupSettings.boardLayoutMode === 'custom') {
    openCustomBoardModal('start');
    return;
  }

  const hasRemoteSeat = getLocalPlayerNumbers(gameSetupSettings).some(
    (playerNumber) => playerNumber > 1 && getSeatModeForPlayer(gameSetupSettings, playerNumber) === 'online',
  );

  if (hasRemoteSeat) {
    if (!navigator.onLine) {
      showToast("You're offline. Online opponents need a connection; pick Computer or Pass & play.");
      return;
    }
    if (!authToken) {
      showToast('Log in before starting a game with remote players.');
      return;
    }
    joinRoom('', withRotatedFirstPlayer(gameSetupSettings), true);
    return;
  }

  startFreshLocalGame(gameSetupSettings);
}

function openSettingsModal(mode = 'settings') {
  const logOnly = mode === 'log';
  settingsModal.classList.toggle('log-only', logOnly);
  settingsTitle.textContent = logOnly ? 'Game Log' : 'Settings';
  settingsSubtitle.textContent = logOnly
    ? 'Review everything that has happened in the match.'
    : 'Quick controls and the full match report.';
  settingsModal.classList.add('visible');
  settingsModal.setAttribute('aria-hidden', 'false');
}

function closeSettingsModal() {
  settingsModal.classList.remove('visible');
  settingsModal.setAttribute('aria-hidden', 'true');
}

function openRulesModal() {
  rulesModal.classList.add('visible');
  rulesModal.setAttribute('aria-hidden', 'false');
}

function closeRulesModal() {
  rulesModal.classList.remove('visible');
  rulesModal.setAttribute('aria-hidden', 'true');
}

function getShipyardForPlayer(playerNumber) {
  return currentGameState?.shipyards?.find((shipyard) => shipyard.player === playerNumber) || null;
}

// The yard where a fleet may repair its carrier: its own shipyard only (the rule in both engines:
// applyLocalRepairCarrier and the server's repairCarrierAtShipyard).
function getCarrierRepairShipyard(state, playerNumber) {
  return state?.shipyards?.find((shipyard) => shipyard.player === playerNumber) || null;
}

function getBuildAnchorForPlayer(playerNumber) {
  if (currentGameState?.objectiveMode === 'harbor_town') {
    return currentGameState.shipyards?.find((shipyard) =>
      areOwnersAllied(currentGameState, shipyard.player, playerNumber)
    ) || null;
  }

  const stateShipyard = getShipyardForPlayer(playerNumber);
  if (stateShipyard) {
    return stateShipyard;
  }

  return currentMapData?.shipyards?.find((shipyard) => shipyard.player === playerNumber) || null;
}

function getSelectedUnit(state) {
  if (selectedConvoyUnitIds?.length) {
    return null;
  }

  if (!selectedUnitId) {
    return null;
  }

  return state.units.find((unit) => unit.id === selectedUnitId) || null;
}

function getSelectedConvoyUnits(state) {
  if (!selectedConvoyUnitIds?.length) {
    return null;
  }

  const units = selectedConvoyUnitIds
    .map((unitId) => state.units.find((unit) => unit.id === unitId))
    .filter((unit) => Boolean(unit));

  if (units.length !== selectedConvoyUnitIds.length) {
    return null;
  }

  return units;
}

function getTileKey(row, col) {
  return `${row},${col}`;
}

function getDistance(rowA, colA, rowB, colB) {
  return Math.abs(rowA - rowB) + Math.abs(colA - colB);
}

function getTileUnits(state, row, col) {
  return state.units.filter(
    (unit) => unit.row === row && unit.col === col && !unit.dockedOnCarrierId && !unit.transportedByUnitId,
  );
}

function getDockedAircraftForCarrier(state, carrierId) {
  return state.units.filter((unit) => unit.dockedOnCarrierId === carrierId);
}

function getTransportedSealForUnit(state, unitId) {
  return state.units.find((unit) => unit.type === 'seal' && unit.transportedByUnitId === unitId) || null;
}

function isSubmergedSubmarine(unit) {
  return Boolean(unit && unit.type === 'submarine' && unit.submerged);
}

function isUnitEmbarkedOnSubmergedSubmarine(state, unit) {
  if (!unit?.transportedByUnitId) {
    return false;
  }

  const transport = state.units.find((candidate) => candidate.id === unit.transportedByUnitId) || null;
  return isSubmergedSubmarine(transport);
}

function getSealActionUnit(state, actorId) {
  const actor = state.units.find((unit) => unit.id === actorId) || null;
  if (!actor) {
    return null;
  }

  if (actor.type === 'seal') {
    if (isUnitEmbarkedOnSubmergedSubmarine(state, actor)) {
      return null;
    }
    return { seal: actor, actingUnit: actor };
  }

  if (isSubmergedSubmarine(actor)) {
    return null;
  }

  const transportedSeal = getTransportedSealForUnit(state, actor.id);
  if (!transportedSeal) {
    return null;
  }

  return { seal: transportedSeal, actingUnit: actor };
}

function hasSealMarker(unit, state = currentGameState) {
  return Boolean(unit?.carryingSealTeamId || (state && getTransportedSealForUnit(state, unit.id)));
}

function getMarineCapacity(unit) {
  return getUnitRule(unit).marineCapacity || 0;
}

function canUnitTransportMarine(unit) {
  return getMarineCapacity(unit) > 0;
}

function getTransportedMarinesForUnit(state, unitId) {
  return state.units.filter(
    (unit) => (unit.type === 'marine' || unit.type === 'marine_raider') && unit.transportedByUnitId === unitId,
  );
}

function getTransportedInfantryCountForUnit(state, unitId) {
  return getTransportedMarinesForUnit(state, unitId).length + (getTransportedSealForUnit(state, unitId) ? 1 : 0);
}

function getAvailableFriendlyTransportForMarine(state, marine, row, col) {
  if (!marine || (marine.type !== 'marine' && marine.type !== 'marine_raider')) {
    return null;
  }

  return getTileUnits(state, row, col).find((candidate) => {
    if (candidate.owner !== marine.owner || candidate.id === marine.id || !canUnitTransportMarine(candidate)) {
      return false;
    }

    if (isSubmergedSubmarine(candidate)) {
      return false;
    }

    if (candidate.type === 'swcc') {
      return getTransportedInfantryCountForUnit(state, candidate.id) < 1;
    }

    const transportedMarines = getTransportedMarinesForUnit(state, candidate.id).filter(
      (unit) => unit.id !== marine.id,
    );
    return transportedMarines.length < getMarineCapacity(candidate);
  }) || null;
}

