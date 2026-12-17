/* ================================================================
 * Phone portrait: the board sits centred in the open space between the
 * top of the game (player cards / turn banner, or the screen top when they
 * are tucked away) and the bottom dock (unit guide strip + action bar), and
 * shrinks just enough that the dock never covers a row.
 *
 * The unit guide counts at its collapsed height (with a unit's summary showing)
 * even while it is pulled up: dragging it open is a deliberate peek, not a
 * reason to resize the board.
 * Tips are temporary and do not count. The build menu counts at its folded
 * height (its "Shipyard · Show" bar) whenever it shows; while the
 * build panel shows the board sits at the top of its space (not centred) and
 * the open panel stops just below the shipyard you are building at (see below).
 * The guided game's folded coach strip does count: the board starts below it.
 * ================================================================ */
const BOARD_FIT_MARGIN = 8;
/** Room the folded build menu takes above the action keys (measured while folded). */
let foldedBuildBarReserve = 62;
let boardFitRerenderPending = false;
/** Whether the board's margin-top is this file's centring offset (portrait phones only). */
let boardFitOffsetApplied = false;

function isPortraitPhoneGame() {
  return document.body.dataset.screen === 'game' && isPhoneLayout() && !isPhoneLandscape();
}

/** Viewport y where the bottom dock begins. */
function getPhoneDockTop({ worstCase = true, resting = false } = {}) {
  let top = window.innerHeight;
  const bar = document.querySelector('body[data-screen="game"] .actions-grid');
  // The unit guide strip sits 6 px above the keys (06-phone.css), but follows them a frame
  // or more late (--action-bar-height is set from a ResizeObserver), so it's placed from
  // where the keys are: the board no longer draws for the strip's old spot and then
  // resizes once it lands (selecting or deselecting a ship).
  let dockGuideBottom = null;
  if (bar) {
    const rect = bar.getBoundingClientRect();
    if (rect.height > 0) {
      const barTop = document.body.classList.contains('battle-dock') ? getBattleDockBarTop(bar, rect) : rect.top;
      dockGuideBottom = barTop - 6;
      top = Math.min(top, barTop);
    }
  }
  // Build phase: the menu's folded "Shipyard · Show" bar sits on the dock. Budget for it
  // while the menu shows at all (open or folded), so folding it never covers the bottom
  // row and the board doesn't change size each time it folds. The open menu itself is
  // capped below the shipyard instead (fitBuildPanelToShipyard).
  if (isBuildPanelShown()) {
    const panel = document.getElementById('build-units-panel');
    if (panel.classList.contains('build-collapsed')) {
      const rect = panel.getBoundingClientRect();
      if (rect.height > 0) foldedBuildBarReserve = Math.max(0, Math.round(top - rect.top));
    }
    top -= foldedBuildBarReserve;
  }
  const guide = document.querySelector('body[data-screen="game"] .unit-reference-panel');
  if (guide && getComputedStyle(guide).display !== 'none') {
    const rect = guide.getBoundingClientRect();
    // Always budget for the taller strip it shows once a unit is tapped, so the
    // board doesn't change size every time you look at something.
    if (rect.height > 0) {
      // Deck Controls (99-cic): a picked ship's card adds a stats strip on upright phones.
      // Its height is fixed by 99-cic.css (--deck-height + 66 px), so budget it before the
      // card is drawn: measuring the card once it appeared moved the board twice.
      // (99-cic.js marks the reference cards with data-portrait when the deck is in use.)
      const deck = guide.querySelector('[data-portrait]')
        && window.matchMedia('(max-width:600px) and (orientation:portrait)').matches
        && !resting && (worstCase || document.body.classList.contains('battle-dock'));
      const deckHeight = Math.min(102, Math.max(60, window.innerHeight * 0.14 - 46)) + 66 + 2;
      const cap = deck ? Math.max(112, Math.ceil(deckHeight))
        : guide.classList.contains('sheet-has-subject') ? 112 : 68;
      // Folded, the strip eases between 68 and 112 px (06-phone.css): centre against the
      // height it's heading for, not one frame of the transition.
      const settled = Math.min(cap, guide.scrollHeight + (guide.offsetHeight - guide.clientHeight));
      let shown = guide.classList.contains('sheet-expanded') ? cap : settled;
      // Resting: the folded strip as it looks with nothing picked (a ship card only shows in
      // the battle dock, which keeps the board's resting size).
      if (resting) shown = Math.min(68, shown);
      top = Math.min(top, (dockGuideBottom ?? rect.bottom) - (worstCase ? Math.max(112, shown) : shown));
    }
  }
  return top;
}

/* Battle dock (18d-battle-dock.js): the orders panel scrolls in whatever room the board
 * leaves (--battle-console-max), so its rendered height follows the board's. Budgeting the
 * board against that height fed back on itself: a smaller board gave the panel more room,
 * the panel grew, the board shrank again, every few hundred ms, down to the smallest
 * squares (393x660). The board budgets for the panel's own content instead, up to a cap,
 * which doesn't depend on the board. */
const BATTLE_CONSOLE_RESERVE_MIN = 150;
const BATTLE_CONSOLE_SLACK = 12;

function getBattleDockBarTop(bar, rect) {
  const list = document.getElementById('capture-action-list');
  const inBar = list && bar.contains(list) && list.getClientRects().length > 0;
  const shown = inBar ? list.getBoundingClientRect().height : 0;
  const natural = inBar ? list.scrollHeight : 0;
  const cap = Math.max(BATTLE_CONSOLE_RESERVE_MIN, Math.round(window.innerHeight * 0.3));
  // syncBattleDock (18d) leaves the console a few px less than this budget (its gaps round
  // differently). When the console then clipped, its content shrank, the board grew, and the
  // two chased each other for several frames: keep that slack in hand.
  const slack = natural > 0 ? BATTLE_CONSOLE_SLACK : 0;
  return rect.bottom - (rect.height - shown) - Math.min(natural + slack, cap);
}

/** Page y where the board would start with no centring offset. */
function getBoardBaseTop() {
  if (!boardGrid) return 0;
  const offset = Number.parseFloat(boardGrid.style.marginTop) || 0;
  return getBoardLayoutRect().top + window.scrollY - offset;
}

/** Page y the board must start below: the guided game's coach strip (07a-scenarios.js), else 0. */
function getPhoneBoardTopFloor() {
  const bottom = typeof tutorialCoachReserveBottom === 'number' ? tutorialCoachReserveBottom : 0;
  return bottom > 0 ? bottom + window.scrollY + BOARD_FIT_MARGIN : 0;
}

/** Where the board's free space starts: its natural top, or below the coach strip. */
function getBoardSpaceTop() {
  return Math.max(getBoardBaseTop(), getPhoneBoardTopFloor());
}

/** Shorter screens than this keep room under the board for a selected ship's card. */
const ROOMY_PHONE_HEIGHT = 700;

/** Height the board may use, or null when it should just fit the width. Measured live.
 * Phones at least 700 px tall: with nothing selected the board takes all the room between
 * the top of the game and the dock (Matt, 2026-12-17: "display the map as big as possible"),
 * no longer keeping room for the unit guide's taller strip. With a ship selected the battle
 * dock sizes it, as before. Shorter phones keep that room, so the board doesn't move when a
 * ship is picked there. A finished battle lets you look any ship over without the battle
 * dock, so its card can grow under the board: it keeps the room too. */
function getPhoneBoardHeightBudget() {
  if (!isPortraitPhoneGame() || boardZoomLevel > 1 || !boardGrid?.isConnected) return null;
  const resting = window.innerHeight >= ROOMY_PHONE_HEIGHT && !document.body.classList.contains('battle-dock')
    && !currentGameState?.winner;
  return Math.max(160, Math.floor(getPhoneDockTop({ worstCase: !resting, resting }) - getBoardSpaceTop() - BOARD_FIT_MARGIN * 2));
}

/* The zoom keys (22a-premium-map.js syncZoomControls) stand in a row in the gap above or
 * below the board, or in a column in the margin beside it. The board used to give up about
 * 34 px of width to make room for them beside it (Matt, 2026-12-17: "use all the horizontal
 * room"), so it now takes its full size: when the height is what limits it, the unit guide's
 * taller-strip allowance leaves an empty band under the board, and the keys sit there. */
const ZOOM_KEYS_ROOM = 34; // a compact key (28 px) and its 6 px of breathing room

/** Portrait phones: the board's size (px) given the screen width it may use and its height budget. */
function fitBoardForZoomKeys(width, budget) {
  return Math.min(width, budget);
}

/** Whether the zoom keys need the gap above the board: no room for them beside or below it. */
function zoomKeysNeedGapAbove() {
  const grid = getBoardLayoutRect();
  if (grid.width <= 0 || window.innerWidth - 4 - grid.right >= ZOOM_KEYS_ROOM) return false;
  return typeof getZoomKeysGapBelow !== 'function' || getZoomKeysGapBelow() < ZOOM_KEYS_ROOM + 4;
}

/** After a render: centre the board in its space, and re-fit it if the space changed since it was drawn. */
function syncBoardFit() {
  const wrap = boardGrid?.closest('.board-wrap');
  if (!wrap) return;
  // The coach card picks full or folded from the space it sees now (07a-scenarios.js).
  if (typeof fitTutorialCoach === 'function' && !tutorialCoach.classList.contains('hidden')) fitTutorialCoach();
  if (!isPortraitPhoneGame()) {
    // Tablets and desktops use the same margin for the turn banner (22b-premium-turn.js).
    if (boardFitOffsetApplied) boardGrid.style.removeProperty('margin-top');
    boardFitOffsetApplied = false;
    fitBuildPanelToShipyard();
    return;
  }
  // Did the space change after the board was drawn (player cards tucked away, a console row appeared)?
  const gridSize = currentGameState?.grid?.length || 0;
  const isWorld = isWorldMapState(currentGameState);
  const metrics = gridSize ? computeBoardMetrics(gridSize, isWorld) : null;
  const wanted = metrics ? metrics.tileSize : currentBoardTileSize;
  // The next redraw reuses this size while the page around the board stays the same (18-hud.js).
  if (metrics) rememberBoardMetrics(gridSize, isWorld, metrics);
  if (boardZoomLevel <= 1 && wanted !== currentBoardTileSize) {
    // Never resize under an open list, dialog or a shot in flight; the next render picks it up.
    const busy = document.querySelector('.modal-shell.visible, #stack-picker-modal.visible, .combat-preview:not(.hidden)') ||
      (typeof isBoardSettled === 'function' && !isBoardSettled()) || boardFitRerenderPending;
    if (!busy && currentGameState) {
      boardFitRerenderPending = true;
      window.requestAnimationFrame(() => {
        boardFitRerenderPending = false;
        if (currentGameState && document.body.dataset.screen === 'game') renderGame(currentGameState);
      });
      return;
    }
  }
  // Centre against the dock as it looks now (the size already allows for the taller strip).
  const baseTop = getBoardBaseTop();
  const spaceTop = getBoardSpaceTop();
  // Battle dock: centre against the strip's full unit-card height straight away (it grows
  // into it a moment later), so the board doesn't settle twice after a tap on a ship.
  const settledDock = document.body.classList.contains('battle-dock');
  const space = Math.floor(getPhoneDockTop({ worstCase: settledDock }) - spaceTop - BOARD_FIT_MARGIN * 2);
  const boardHeight = getBoardLayoutRect().height;
  // Below the coach strip, even when zoomed in.
  const floorShift = Math.max(0, Math.ceil(spaceTop - baseTop));
  // Build phase: keep the board at the top, so it doesn't jump when the menu folds or opens.
  let centre = boardZoomLevel > 1 || isBuildPanelShown() ? 0 : Math.max(0, Math.floor((space - boardHeight) / 2));
  // No margin beside the board for the zoom keys: keep a row's worth of the slack above it.
  if (boardZoomLevel <= 1 && centre < ZOOM_KEYS_ROOM && zoomKeysNeedGapAbove()) {
    centre = Math.max(centre, Math.min(Math.max(0, Math.floor(space - boardHeight)), ZOOM_KEYS_ROOM));
  }
  const offset = floorShift + centre;
  // Set on the board itself: a custom property on its frame used to be inherited by every
  // square, so each shift (the turn banner swapping for the "Now acting" card) restyled
  // the whole board (about 20x the work of moving one margin).
  boardFitOffsetApplied = true;
  if (boardGrid.style.marginTop !== `${offset}px`) {
    boardGrid.style.marginTop = `${offset}px`;
    // The zoom keys sit in the board's corner: follow it.
  }
  fitBuildPanelToShipyard();
  // The keys follow the board's corner and the dock's top (a strip that grew under them).
  if (typeof syncZoomControls === 'function') syncZoomControls();
}

/* Build phase, phone portrait: the shipyard menu rises from the dock and used to
 * cover the shipyard row. With the board at the top of its space, the menu is
 * capped so its top sits just below the shipyard you are building at (never
 * shorter than its header and a row of keys; its list scrolls). */
const BUILD_PANEL_MIN_HEIGHT = 156;

function isBuildPanelShown() {
  const panel = document.getElementById('build-units-panel');
  return Boolean(panel && !panel.classList.contains('hidden') && panel.getClientRects().length);
}

function isBuildPanelOpen() {
  return isBuildPanelShown() && !document.getElementById('build-units-panel').classList.contains('build-collapsed');
}

function fitBuildPanelToShipyard() {
  const panel = document.getElementById('build-units-panel');
  if (!panel) return;
  const anchor = isPortraitPhoneGame() && boardZoomLevel <= 1 && isBuildPanelOpen() && currentGameState &&
    typeof getBuildAnchorForPlayer === 'function' ? getBuildAnchorForPlayer(currentGameState.activePlayer) : null;
  const tile = anchor ? boardGrid?.querySelector(`[data-tile-row="${anchor.row}"][data-tile-col="${anchor.col}"]`) : null;
  const current = panel.style.maxHeight;
  if (!tile) {
    if (current) panel.style.removeProperty('max-height');
    return;
  }
  // Measure against the menu's own cap (06b-build-panel.css), not the last inline one.
  panel.style.removeProperty('max-height');
  const rect = panel.getBoundingClientRect();
  const room = Math.floor(rect.bottom - tile.getBoundingClientRect().bottom - BOARD_FIT_MARGIN);
  if (room < rect.height) panel.style.maxHeight = `${Math.max(BUILD_PANEL_MIN_HEIGHT, room)}px`;
  // A shorter menu may now scroll: its header's Upgrades key follows (17c-build-keys.js).
  if (typeof syncBuildPanelJump === 'function') syncBuildPanelJump();
}

// The size is worked out while the board renders; if the dock changes size
// afterwards (a console row appears), re-fit once things are quiet.
onPremiumRender(() => syncBoardFit());
let boardFitTimer = null;
function scheduleBoardFit() {
  window.clearTimeout(boardFitTimer);
  boardFitTimer = window.setTimeout(() => syncBoardFit(), 200);
}
window.addEventListener('resize', scheduleBoardFit);
if (typeof ResizeObserver === 'function') {
  const boardFitObserver = new ResizeObserver(scheduleBoardFit);
  const observed = new WeakSet();
  onPremiumRender(() => {
    document.querySelectorAll('body[data-screen="game"] .actions-grid, body[data-screen="game"] .unit-reference-panel')
      .forEach((element) => {
        if (observed.has(element)) return;
        observed.add(element);
        boardFitObserver.observe(element);
      });
  });
}
