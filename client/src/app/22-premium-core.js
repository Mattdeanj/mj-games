/* ================================================================
 * Premium layer, part 1: preferences, the player's profile store, and a
 * hook that sees every game state change (before → after). The other
 * 22x files build on these.
 * ================================================================ */

function readStoredJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch (error) {
    return { ...fallback };
  }
}

function writeStoredJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    /* private mode or full storage: keep going in memory */
  }
}

/* ---------- Preferences ---------- */
const PREMIUM_PREFS_KEY = 'nw-prefs';
const PREMIUM_DEFAULT_PREFS = Object.freeze({
  autoAdvance: true,
  briefing: true,
  handoff: true,
  tips: true,
  cameraFollow: true,
  quickCpu: true,
  sound: false,
  haptics: true,
  attackArrows: false,
  theme: 'classic',
  flag: 'anchor',
  skin: 'standard',
});
let premiumPrefs = readStoredJson(PREMIUM_PREFS_KEY, PREMIUM_DEFAULT_PREFS);

function setPremiumPref(key, value) {
  premiumPrefs = { ...premiumPrefs, [key]: value };
  writeStoredJson(PREMIUM_PREFS_KEY, premiumPrefs);
  applyPremiumCosmetics();
}

/* Automated browsers (tests) get none of the pop-ups or auto-advance unless they ask with ?premium=1. */
const premiumQuiet = Boolean(window.navigator?.webdriver) && !/[?&]premium=1/.test(window.location.search);

/* ---------- Profile (career stats, medals, unlocks) ---------- */
const PROFILE_KEY = 'nw-profile';
const PROFILE_DEFAULT = Object.freeze({
  callsign: '',
  games: 0,
  wins: 0,
  losses: 0,
  kills: 0,
  losses_units: 0,
  captures: 0,
  battlesWon: 0,
  continents: 0,
  turnsPlayed: 0,
  longestGame: 0,
  fastestWin: 0,
  xp: 0,
  unitKills: {},
  unitBuilds: {},
  medals: {},
  tipsSeen: {},
  welcomed: false,
  recordedGames: [],
});
let premiumProfile = readStoredJson(PROFILE_KEY, PROFILE_DEFAULT);
['unitKills', 'unitBuilds', 'medals', 'tipsSeen'].forEach((key) => {
  if (!premiumProfile[key] || typeof premiumProfile[key] !== 'object') premiumProfile[key] = {};
});
if (!Array.isArray(premiumProfile.recordedGames)) premiumProfile.recordedGames = [];

function saveProfile() {
  premiumProfile.recordedGames = premiumProfile.recordedGames.slice(-40);
  // Full end-of-game reports are kept for the 20 most recent battles (a few KB each).
  premiumProfile.recordedGames.slice(0, -20).forEach((game) => { if (game && game.report) delete game.report; });
  writeStoredJson(PROFILE_KEY, premiumProfile);
}

const RANKS = [
  'Ensign', 'Lieutenant (jg)', 'Lieutenant', 'Lieutenant Commander', 'Commander',
  'Captain', 'Commodore', 'Rear Admiral', 'Vice Admiral', 'Admiral', 'Fleet Admiral',
];

function getProfileLevel(xp = premiumProfile.xp) {
  // 0, 100, 300, 600, 1000, ... XP for each level.
  let level = 1;
  let needed = 100;
  let floor = 0;
  while (xp >= floor + needed && level < 60) {
    floor += needed;
    level += 1;
    needed = level * 100;
  }
  return { level, floor, next: floor + needed, rank: RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 2))] };
}

function getProfileCallsign() {
  if (premiumProfile.callsign) return premiumProfile.callsign;
  if (typeof authUsername === 'string' && authUsername) return authUsername;
  return 'Commander';
}

/* ---------- Who is watching ---------- */
function getViewerPlayers(state = currentGameState) {
  if (Array.isArray(localControlledPlayerNumbers) && localControlledPlayerNumbers.length) return localControlledPlayerNumbers;
  return localPlayerNumber ? [localPlayerNumber] : [];
}

/** The seat this device plays: the active one in a pass-and-play game, otherwise the first it controls. */
function getViewerSeat(state = currentGameState) {
  const viewers = getViewerPlayers(state);
  if (state && viewers.includes(state.activePlayer)) return state.activePlayer;
  return viewers[0] || null;
}

function isViewerSide(state, owner) {
  if (!state || owner === null || owner === undefined) return false;
  return getViewerPlayers(state).some((player) => player === owner || areOwnersAllied(state, player, owner));
}

function isCpuSeat(player) {
  return isLocalMode() && Array.isArray(localCpuPlayerNumbers) && localCpuPlayerNumbers.includes(player);
}

function getSeatName(player) {
  if (player === 'pirate') return 'Pirates';
  return getPlayerDisplayName(player);
}

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

const PREMIUM_TEAM_COLORS = Object.freeze({ 1: '#23262d', 2: '#9aa6b4', 3: '#2f8a5a', 4: '#b23a3a', pirate: '#7a4b1f' });
function getSeatColor(player) {
  return PREMIUM_TEAM_COLORS[player] || '#5b6b7d';
}

/* ---------- Board geometry ---------- */
/** Board-local pixel position of a grid point (x = column, y = row, fractional, in grid units). */
function getBoardPointForGrid(x, y) {
  const row = Math.max(0, Math.floor(y));
  const col = Math.max(0, Math.floor(x));
  const center = getBoardTileCenter(row, col);
  if (!center) return null;
  const pitch = getBoardTilePitch();
  return { left: center.left + ((x - col - 0.5) * pitch), top: center.top + ((y - row - 0.5) * pitch) };
}

function getBoardTilePitch() {
  const a = getBoardTileCenter(0, 0);
  const b = getBoardTileCenter(0, 1);
  return a && b ? Math.max(1, b.left - a.left) : (currentBoardTileSize || 30);
}

/** Middle of a world-map territory (its name), or of an island, in board pixels. */
function getTerritoryBoardPoint(state, territoryId) {
  const art = WorldMap.getTerritoryArt?.(territoryId);
  if (art?.label) return getBoardPointForGrid(art.label.x, art.label.y);
  const island = state?.islands?.find((entry) => entry.territoryId === territoryId);
  const cell = island?.cells?.[0];
  return cell ? getBoardTileCenter(cell.row, cell.col) : null;
}

function getIslandBoardPoint(state, island) {
  if (island.territoryId && WorldMap.isWorldState(state)) return getTerritoryBoardPoint(state, island.territoryId);
  const cells = getIslandCells(island);
  if (!cells.length) return null;
  const row = cells.reduce((sum, cell) => sum + cell.row, 0) / cells.length;
  const col = cells.reduce((sum, cell) => sum + cell.col, 0) / cells.length;
  return getBoardPointForGrid(col + 0.5, row + 0.5);
}

function getIslandKey(island, index) {
  return island.territoryId || island.id || `${index}`;
}

/**
 * The board's box on screen as laid out, without the battle camera's push-in (12b, 13a,
 * 12c scale the board with a transform for a second or two, and a pinch scales it live).
 * Things placed around the board (zoom keys, dice tray, its centring, the minimap) used
 * to measure the zoomed box mid-shot: the zoom keys landed on a player card or mid-board
 * and stayed there, the dice tray sat over the scores, and the board re-centred wrongly.
 * Effects that follow the picture (shots, the killcam itself) still want the zoomed box.
 */
function getBoardLayoutRect() {
  const rect = boardGrid.getBoundingClientRect();
  const style = getComputedStyle(boardGrid);
  if (!style.transform || style.transform === 'none' || typeof DOMMatrixReadOnly !== 'function') return rect;
  const matrix = new DOMMatrixReadOnly(style.transform);
  // Only a plain scale and shift (what the camera and a shake use) can be undone this way.
  if (Math.abs(matrix.b) > 1e-6 || Math.abs(matrix.c) > 1e-6 || !matrix.a || !matrix.d) return rect;
  const [originX = 0, originY = 0] = style.transformOrigin.split(' ').map((value) => Number.parseFloat(value) || 0);
  // A point p of the box shows at origin + scale * (p - origin) + shift.
  const left = rect.left - originX * (1 - matrix.a) - matrix.e;
  const top = rect.top - originY * (1 - matrix.d) - matrix.f;
  return DOMRect.fromRect({ x: left, y: top, width: rect.width / matrix.a, height: rect.height / matrix.d });
}

/** Board pixel point → screen point (for fixed-position overlays). */
function boardPointToScreen(point) {
  if (!point || !boardGrid) return null;
  const rect = boardGrid.getBoundingClientRect();
  const scale = boardGrid.offsetWidth ? rect.width / boardGrid.offsetWidth : 1;
  return { x: rect.left + (point.left * scale), y: rect.top + (point.top * scale) };
}

function spawnBoardOverlay(className, point, html = '', lifetimeMs = 1600) {
  if (!boardGrid || !point) return null;
  const element = document.createElement('div');
  element.className = `board-overlay ${className}`;
  element.style.left = `${point.left}px`;
  element.style.top = `${point.top}px`;
  if (html) element.innerHTML = html;
  boardGrid.append(element);
  window.setTimeout(() => element.remove(), lifetimeMs);
  return element;
}

/* ---------- State change hook ---------- */
const premiumStateListeners = [];
function onPremiumStateChange(listener) {
  premiumStateListeners.push(listener);
}

/* ---------- Which game is this? ----------
 * Room names get reused (local names come from a fixed list, online rooms can be
 * restarted), so "room" alone can't tell one game from the next. Each room keeps
 * an epoch that moves on whenever a new game starts there: the turn goes back
 * down, or a finished game is followed by a live one. */
const GAME_EPOCHS_KEY = 'nw-game-epochs';
let gameEpochs = readStoredJson(GAME_EPOCHS_KEY, {});

function noteGameEpoch(state) {
  if (!state || !currentRoomId) return;
  const room = currentRoomId;
  const record = gameEpochs[room] ? { ...gameEpochs[room] } : { epoch: 0, turn: 0, done: false };
  const turn = state.turn || 1;
  const done = Boolean(state.winner);
  if (record.turn > turn || (record.done && !done)) record.epoch += 1;
  if (record.turn === turn && record.done === done && gameEpochs[room]) return;
  record.turn = turn;
  record.done = done;
  record.at = Date.now();
  gameEpochs[room] = record;
  const rooms = Object.keys(gameEpochs);
  if (rooms.length > 80) {
    rooms.sort((a, b) => (gameEpochs[a].at || 0) - (gameEpochs[b].at || 0)).slice(0, rooms.length - 80).forEach((key) => delete gameEpochs[key]);
  }
  writeStoredJson(GAME_EPOCHS_KEY, gameEpochs);
}

/** A key for the game in front of you, distinct from earlier games in the same room. */
function getGameEpochKey() {
  const room = currentRoomId || 'local';
  return `${room}#${gameEpochs[room]?.epoch || 0}`;
}

const premiumBaseApplyGameState = applyGameState;
applyGameState = function premiumApplyGameState(state, playerNames, options = {}) {
  noteGameEpoch(state);
  const before = currentGameState;
  const result = premiumBaseApplyGameState(state, playerNames, options);
  const after = currentGameState;
  if (after && after !== before) {
    // Tiles hit or missed this update, for arrows and camera follow.
    const targetKeys = new Set([
      ...((state?.pendingHitTileKeys) || []),
      ...((state?.pendingMissTileKeys) || []),
      ...((options.forcedHitEffects || []).map((entry) => entry.tileKey)),
    ].filter(Boolean));
    const meta = { targetKeys };
    premiumStateListeners.forEach((listener) => {
      try {
        listener(before, after, meta);
      } catch (error) {
        console.error('premium hook', error);
      }
    });
  }
  return result;
};

/* Things drawn after every render (badges, minimap, banner) hook in here. */
const premiumRenderListeners = [];
function onPremiumRender(listener) {
  premiumRenderListeners.push(listener);
}
const premiumBaseRenderGame = renderGame;
renderGame = function premiumRenderGame(state) {
  const result = premiumBaseRenderGame(state);
  premiumRenderListeners.forEach((listener) => {
    try {
      listener(state);
    } catch (error) {
      console.error('premium render', error);
    }
  });
  return result;
};

/* ---------- Haptics-free "pulse" helper for buttons and tiles ---------- */
function pulseElement(element, className = 'pm-pulse', ms = 1200) {
  if (!element) return;
  // Restarting a pulse that is still playing needs a reflow in between; a fresh one
  // doesn't (that forced reflow came at the start of every turn, mid board redraw).
  if (element.classList.contains(className)) {
    element.classList.remove(className);
    void element.offsetWidth;
  }
  element.classList.add(className);
  window.setTimeout(() => element.classList.remove(className), ms);
}

/* ---------- Cosmetics are applied from preferences ---------- */
function applyPremiumCosmetics() {
  document.body.dataset.theme = premiumPrefs.theme || 'classic';
  document.body.dataset.skin = premiumPrefs.skin || 'standard';
  const seat = currentGameState ? getViewerSeat(currentGameState) : null;
  document.body.dataset.myTeam = seat ? getTeamClass(seat) : '';
}
applyPremiumCosmetics();
