/* ================================================================
 * Connection status: calm, plain-language lines for an online game
 * that loses its connection, retries, and comes back. In a game they
 * sit exactly over the phase banner (never on the board); on the menu
 * screens they keep their usual place in the banner stack.
 * Toasts (showToast) share the same in-game panel, so feedback like
 * "Not enough resources." or a rejected move is actually seen.
 * ================================================================ */

const liveStatusStack = document.querySelector('.banner-stack');
connectionBanner.setAttribute('role', 'status');
connectionBanner.setAttribute('aria-live', 'polite');
playerLeftBanner.setAttribute('role', 'status');
playerLeftBanner.setAttribute('aria-live', 'polite');
toastBanner.setAttribute('role', 'status');
toastBanner.setAttribute('aria-live', 'polite');

let connectionWasLost = false;
let reconnectAttemptNumber = 0;
let connectionOkTimer = null;
let playerLeftOkTimer = null;

/** Title in bold plus an optional quieter detail; text only, never HTML. */
function fillStatusBanner(banner, message, detail) {
  banner.replaceChildren();
  if (!message) return;
  const dot = document.createElement('span');
  dot.className = 'banner-dot';
  dot.setAttribute('aria-hidden', 'true');
  const title = document.createElement('strong');
  title.className = 'banner-title';
  title.textContent = message;
  banner.append(dot, title);
  if (detail) {
    const more = document.createElement('span');
    more.className = 'banner-detail';
    more.textContent = detail;
    banner.append(more);
  }
}

function showConnectionLostBanner() {
  // In a game the board is paused too (syncLinkDownBoard), so the line says so.
  const paused = isOnlineGameOnScreen() ? ' Moves are paused.' : '';
  if (!navigator.onLine) {
    setConnectionBanner("You're offline", { detail: paused ? `Moves are paused until you're back.` : 'The game rejoins when your connection is back.' });
  } else {
    setConnectionBanner('Connection lost', {
      detail: `${reconnectAttemptNumber > 1 ? `Reconnecting… (try ${reconnectAttemptNumber})` : 'Reconnecting…'}${paused}`,
    });
  }
  syncLinkDownBoard();
}

/* ---------- A paused board while an online game reconnects ----------
 * Moves can't reach the server while the link is down, so the board dims (it is
 * never covered) and taps on it point at the status line instead of silently
 * doing nothing. Everything comes back as soon as the socket reconnects. */
let linkDownBoardShown = false;

function isOnlineGameOnScreen() {
  return Boolean(currentRoomId && currentGameState && !isLocalMode() && document.body.dataset.screen === 'game');
}

function isOnlineLinkDown() {
  return Boolean(connectionWasLost && isOnlineGameOnScreen());
}

function syncLinkDownBoard() {
  const down = isOnlineLinkDown();
  document.body.classList.toggle('nw-link-down', down);
  boardGrid?.setAttribute('aria-disabled', down ? 'true' : 'false');
  if (down === linkDownBoardShown) return;
  linkDownBoardShown = down;
  // Redraw so move squares, attack marks and the action keys reflect the pause (or come back).
  if (currentGameState && typeof renderGame === 'function') renderGame(currentGameState);
}

/** A tap on the paused board: draw the eye to the status line (and say it again for screen readers). */
function nudgeLinkDownBanner() {
  if (!connectionBanner.classList.contains('visible')) showConnectionLostBanner();
  connectionBanner.classList.remove('nw-nudge');
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    void connectionBanner.offsetWidth;
    connectionBanner.classList.add('nw-nudge');
  }
  if (typeof buzz === 'function') buzz(20);
}

boardGrid?.addEventListener('click', (event) => {
  if (!isOnlineLinkDown()) return;
  event.stopPropagation();
  event.preventDefault();
  nudgeLinkDownBanner();
}, true);
connectionBanner.addEventListener('animationend', () => connectionBanner.classList.remove('nw-nudge'));

function flashConnectionOk(message, detail) {
  window.clearTimeout(connectionOkTimer);
  setConnectionBanner(message, { tone: 'ok', detail });
  connectionOkTimer = window.setTimeout(() => {
    if (connectionBanner.dataset.tone === 'ok') setConnectionBanner('');
  }, 2600);
}

function noteSocketConnected() {
  const recovered = connectionWasLost && Boolean(currentRoomId);
  connectionWasLost = false;
  reconnectAttemptNumber = 0;
  if (recovered) {
    flashConnectionOk('Reconnected', 'Back in the game.');
  } else if (connectionBanner.dataset.tone !== 'ok') {
    setConnectionBanner('');
  }
  syncLinkDownBoard();
}

function noteSocketLost() {
  window.clearTimeout(connectionOkTimer);
  if (noteRoomJoinUnreachable()) return; // the lobby's join card says it
  connectionWasLost = true;
  reconnectAttemptNumber = 0;
  showConnectionLostBanner();
}

function noteReconnectAttempt(attempt) {
  if (!currentRoomId || !connectionWasLost) return;
  reconnectAttemptNumber = Number(attempt) || 0;
  showConnectionLostBanner();
}

/** The socket couldn't reach the server (as opposed to the server turning us away). */
function noteSocketUnreachable() {
  if (noteRoomJoinUnreachable()) return;
  if (currentRoomId) {
    connectionWasLost = true;
    showConnectionLostBanner();
    return;
  }
  setConnectionBanner("Can't reach the game server", {
    detail: navigator.onLine ? 'Retrying… Local games still work.' : "You're offline. Local games still work.",
  });
}

/** room_ready: everyone's seat is connected again. */
function notePlayerRejoined() {
  const wasWaiting = playerLeftBanner.classList.contains('visible') && Boolean(currentGameState);
  window.clearTimeout(playerLeftOkTimer);
  if (!wasWaiting) {
    setPlayerLeftBanner('');
    return;
  }
  setPlayerLeftBanner('Opponent is back', 'Play on.');
  playerLeftBanner.dataset.tone = 'ok';
  playerLeftOkTimer = window.setTimeout(() => {
    if (playerLeftBanner.dataset.tone === 'ok') {
      playerLeftBanner.dataset.tone = '';
      setPlayerLeftBanner('');
    }
  }, 2600);
}

window.addEventListener('offline', () => {
  // Don't wait for the socket's ping timeout to notice.
  if (currentRoomId && socket && !isRoomJoinActive()) {
    connectionWasLost = true;
    showConnectionLostBanner();
  }
});

window.addEventListener('online', () => {
  if (!currentRoomId || !connectionWasLost) return;
  if (socket?.connected) {
    noteSocketConnected(); // a short blip the socket rode out
  } else {
    showConnectionLostBanner();
  }
});

/* ---------- Toasts ---------- */
/** Long enough to read: about 3 s for a short line, up to 7 s for a long hint. */
function toastReadingTime(message) {
  const length = String(message || '').length;
  return Math.min(7000, Math.max(3000, 1200 + length * 55));
}

let toastRepeatCount = 0;
let toastHideAt = 0;
let toastShownAt = 0;

/**
 * Writes the toast text. The same message again while it is still up (tapping an
 * invalid move twice, say) isn't flashed again: it counts ("×2") so the tap still
 * reads as heard. Returns true for such a repeat.
 */
function fillToast(message) {
  const text = String(message ?? '');
  const showing = toastBanner.classList.contains('visible') && toastBanner.dataset.message;
  const repeat = Boolean(showing) && toastBanner.dataset.message === text;
  // A different message while one is still up: the one being replaced stays a moment as a
  // dimmer line underneath, so two quick messages (a hit, then "Ship sunk") are both read.
  if (showing && !repeat) keepEarlierToast(toastBanner.dataset.message);
  toastRepeatCount = repeat ? toastRepeatCount + 1 : 1;
  toastBanner.dataset.message = text;
  toastBanner.textContent = text;
  if (toastRepeatCount > 1) {
    const count = document.createElement('span');
    count.className = 'toast-count';
    count.setAttribute('aria-hidden', 'true');
    count.textContent = `×${toastRepeatCount}`;
    toastBanner.append(' ', count);
  }
  renderEarlierToast();
  return repeat;
}

/* ---------- The line a new toast replaced ---------- */
const TOAST_EARLIER_MIN_MS = 1800;
let toastEarlier = null; // { text, timer }

function keepEarlierToast(text) {
  if (!text || text === toastEarlier?.text) return;
  clearEarlierToast();
  // It stays for what was left of its own reading time, but long enough to finish reading.
  const left = Math.max(TOAST_EARLIER_MIN_MS, toastHideAt - Date.now());
  toastEarlier = { text, timer: window.setTimeout(dropEarlierToast, left) };
}

function clearEarlierToast() {
  if (toastEarlier) window.clearTimeout(toastEarlier.timer);
  toastEarlier = null;
}

function dropEarlierToast() {
  clearEarlierToast();
  toastBanner.querySelector('.toast-earlier')?.remove();
  if (toastBanner.classList.contains('visible')) syncLiveStatusStack();
}

/** Adds the earlier line under the new message (already announced, so screen readers skip it). */
function renderEarlierToast() {
  toastBanner.querySelector('.toast-earlier')?.remove();
  if (!toastEarlier || toastEarlier.text === toastBanner.dataset.message) return;
  const line = document.createElement('span');
  line.className = 'toast-earlier';
  line.setAttribute('aria-hidden', 'true');
  line.textContent = toastEarlier.text;
  toastBanner.append(line);
}

/**
 * In a game the lines sit over the phase banner (or the unit guide strip) and must not
 * grow past it onto the board: if the earlier line doesn't fit there, it goes.
 */
function fitEarlierToast() {
  const line = toastBanner.querySelector('.toast-earlier');
  if (!line || !liveStatusStack.classList.contains('over-phase')) return;
  const room = Number.parseFloat(liveStatusStack.dataset.room) || 0;
  if (room > 0 && liveStatusStack.getBoundingClientRect().height > room + 1) {
    clearEarlierToast();
    line.remove();
  }
}

/**
 * The turn callout (22j-turn-callout.js) has just covered the status panel for `ms`: a toast
 * that is up keeps the reading time it had left, counted from when the callout goes.
 * ("New battle: Seal Team Six." used to spend half its three seconds under "Now acting".)
 */
function deferToastBy(ms) {
  if (!toastTimer || !toastBanner.classList.contains('visible') || !(ms > 0)) return;
  const left = Math.max(0, toastHideAt - Date.now());
  window.clearTimeout(toastTimer);
  toastShownAt = Math.max(toastShownAt, Date.now() + ms);
  toastHideAt = Date.now() + ms + left;
  toastTimer = window.setTimeout(hideToast, ms + left);
}

/** A repeat was already read: keep it up a little longer, not the full reading time again. */
function toastDuration(message, repeat) {
  const full = toastReadingTime(message);
  if (!repeat) return full;
  return Math.min(full, Math.max(2500, toastHideAt - Date.now()));
}

/** Clears the toast (its timer ran out, or the player tapped it away). */
function hideToast() {
  window.clearTimeout(toastTimer);
  toastTimer = null;
  toastRepeatCount = 0;
  clearEarlierToast();
  toastBanner.classList.remove('visible', 'nw-toast-in');
  toastBanner.textContent = '';
  delete toastBanner.dataset.message;
  syncLiveStatusStack();
}

/**
 * Leaving a game for the lobby took its toasts along: "New battle: Seal Team Six." still sat
 * over the login card, then came back as the earlier line under "Back to the battle" when the
 * game was resumed. A toast raised in the game goes with it; one raised as the player left
 * (within a moment, e.g. why the game closed) stays to be read.
 */
let toastScreenWas = document.body.dataset.screen || '';
new MutationObserver(() => {
  const screen = document.body.dataset.screen || '';
  const left = toastScreenWas === 'game' && screen !== 'game';
  toastScreenWas = screen;
  if (!left || !toastBanner.classList.contains('visible')) return;
  const age = Date.now() - (Number(toastBanner.dataset.shownAt) || 0);
  if (toastBanner.dataset.shownOn === 'game' && age > 600) hideToast();
  else dropEarlierToast();
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

// Tap a toast to clear it, uncovering the phase banner underneath.
toastBanner.title = 'Tap to dismiss';
toastBanner.addEventListener('click', () => {
  if (toastBanner.classList.contains('visible')) hideToast();
});

/** A new message replacing an old one fades in again, so the change is noticed. */
function replayToastEntrance() {
  toastBanner.classList.remove('nw-toast-in');
  void toastBanner.offsetWidth;
  toastBanner.classList.add('nw-toast-in');
}

/* ---------- Placement in a game ---------- */
// Over the dock's unit card a toast keeps to the card's name row (the stats row stays readable).
const DOCKED_TOAST_ROOM = 64;
// A toast already up this long when a unit is selected has been read: selecting dismisses it,
// so the unit's card isn't hidden under old news ("New battle: ..." on the first tap).
const TOAST_READ_BEFORE_SELECT_MS = 1200;
// The fixed top spot is clear of the board only when the board starts below this.
const TOAST_TOP_ROOM = 64;
// Only the folded guide strip (a landscape phone's rail), not a desktop's open guide panel.
const TOAST_RAIL_MAX = 120;

function placeLiveStatusStack() {
  const inGame = document.body.dataset.screen === 'game';
  const live = liveStatusStack.classList.contains('nw-live');
  const phase = document.getElementById('pm-phase-banner');
  let rect = inGame && live && phase && !phase.classList.contains('hidden') ? phase.getBoundingClientRect() : null;
  // Battle dock (phones, a unit selected): the phase banner folds away and the board takes
  // the top of the screen, so the lines sit over the unit guide strip on the dock instead.
  if (inGame && live && document.body.classList.contains('battle-dock')) {
    const guide = document.querySelector('body[data-screen="game"] .unit-reference-panel');
    const box = guide ? guide.getBoundingClientRect() : null;
    if (box && box.height > 0) rect = box;
  }
  // No phase banner (the battle is over, so it folds away): on a landscape phone the default spot,
  // top centre, landed on the board's top rows and the first player card ("New battle: ..." over
  // the win). Where the board reaches the top of the screen, the lines sit on the unit guide strip
  // in the side rail instead, as long as that strip is beside the board, not over it.
  if (inGame && live && !(rect && rect.height > 0)) {
    const board = document.getElementById('board-grid')?.getBoundingClientRect();
    const guide = document.querySelector('body[data-screen="game"] .unit-reference-panel');
    const box = guide ? guide.getBoundingClientRect() : null;
    const besideBoard = board && box && (box.left >= board.right || box.right <= board.left);
    if (board && board.height > 0 && board.top < TOAST_TOP_ROOM && box && box.height > 0 && box.height <= TOAST_RAIL_MAX && besideBoard) rect = box;
  }
  const over = Boolean(rect && rect.height > 0 && rect.bottom > 0);
  // Over the dock's strip (a unit selected) the panel takes only the lines' own height, so the
  // selected unit's stats row under it stays in view (it used to blank the whole card).
  const docked = over && document.body.classList.contains('battle-dock');
  liveStatusStack.classList.toggle('over-phase', over);
  liveStatusStack.classList.toggle('over-dock', docked);
  liveStatusStack.style.top = over ? `${Math.round(rect.top)}px` : '';
  liveStatusStack.style.left = over ? `${Math.round(rect.left)}px` : '';
  liveStatusStack.style.width = over ? `${Math.round(rect.width)}px` : '';
  liveStatusStack.style.minHeight = over && !docked ? `${Math.round(rect.height)}px` : '';
  liveStatusStack.dataset.room = over ? String(Math.round(docked ? Math.min(rect.height, DOCKED_TOAST_ROOM) : rect.height)) : '';
  fitEarlierToast();
}

function syncLiveStatusStack() {
  if (!liveStatusStack) return;
  const live = connectionBanner.classList.contains('visible')
    || playerLeftBanner.classList.contains('visible')
    || toastBanner.classList.contains('visible');
  liveStatusStack.classList.toggle('nw-live', live);
  placeLiveStatusStack();
  if (live) {
    // The phase banner may still be settling from its entrance animation.
    window.setTimeout(placeLiveStatusStack, 650);
  }
}

window.addEventListener('resize', () => liveStatusStack?.classList.contains('nw-live') && placeLiveStatusStack());
window.addEventListener('scroll', () => liveStatusStack?.classList.contains('nw-live') && placeLiveStatusStack(), { passive: true, capture: true });
new MutationObserver(() => { syncLiveStatusStack(); syncLinkDownBoard(); }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
// The battle dock folding in or out moves the slot the lines sit in.
let liveStatusDocked = document.body.classList.contains('battle-dock');
new MutationObserver(() => {
  const docked = document.body.classList.contains('battle-dock');
  if (docked === liveStatusDocked) return;
  liveStatusDocked = docked;
  if (docked && toastBanner.classList.contains('visible') && Date.now() - toastShownAt >= TOAST_READ_BEFORE_SELECT_MS) {
    hideToast();
    return;
  }
  if (liveStatusStack?.classList.contains('nw-live')) {
    placeLiveStatusStack();
    // The strip grows into its unit card height just after.
    window.setTimeout(placeLiveStatusStack, 320);
  }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
