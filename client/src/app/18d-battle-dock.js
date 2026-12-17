/*
 * Battle dock (phones held upright). While you are working a unit or a target, the
 * whole board and the battle menu share the screen: the player cards and turn banner
 * above the board fold away, the board sits at the top, and the unit card, command
 * console, attack card and buttons fill the space under it, scrolling inside
 * themselves rather than pushing the board off screen.
 */

function isBattleDockLayout() {
  return document.body.dataset.screen === 'game' && isPhoneLayout() && !isPhoneLandscape();
}

function isBattleMenuOpen(state = currentGameState) {
  if (!state || state.winner) return false;
  return Boolean(
    selectedUnitId ||
    selectedConvoyUnitIds?.length ||
    armedAttackTargetId ||
    combatPreviewTargetId ||
    threatPreviewUnitId ||
    pendingSpecialWeaponAction,
  );
}

let battleDockWasOpen = false;

/**
 * Folds the HUD away (or brings it back) to match the selection. renderGame calls this
 * before it draws the board, so the board is sized and placed for the dock in the same
 * frame: it used to be drawn for the open HUD first, then jump to the top when the HUD
 * folded and grow half a second later (three moves for one tap on a ship).
 */
function applyBattleDockMode(state = currentGameState) {
  const menuOpen = isBattleMenuOpen(state);
  const open = isBattleDockLayout() && menuOpen;
  const railOpen = applyRailDockMode(menuOpen);
  const changed = document.body.classList.contains('battle-dock') !== open;
  document.body.classList.toggle('battle-dock', open);
  syncBattleDockKeyRows(open || railOpen);
  if (changed) {
    // The HUD above the board just appeared or folded away: re-place what hangs off the board.
    window.requestAnimationFrame(() => {
      if (typeof syncZoomControls === 'function') syncZoomControls();
      if (currentGameState && typeof syncNextReadyButton === 'function') syncNextReadyButton(currentGameState);
    });
  }
  return open;
}

/*
 * Rail dock (phones held sideways): the same idea for the control rail on the right.
 * Player cards, turn banner, unit card, orders and keys used to stack there with a
 * ship selected: ~510 px of panels in a 393 px tall rail, so the unit card was pushed
 * off the top of the screen (its name and HP hidden) and covered the player cards.
 * While a unit or target is being worked the cards and banner fold away (as they do
 * upright), and the orders scroll inside the room left between the unit card and keys.
 */
function isRailDockLayout() {
  return document.body.dataset.screen === 'game' && isPhoneLayout() && isPhoneLandscape();
}

function applyRailDockMode(menuOpen) {
  const open = isRailDockLayout() && menuOpen;
  if (document.body.classList.contains('rail-dock') !== open) document.body.classList.toggle('rail-dock', open);
  return open;
}

/** Caps the orders console so the unit card above it stays on screen (rail dock only). */
function syncRailDockConsole(consoleList) {
  if (!consoleList) return;
  const actions = document.querySelector('.actions-grid');
  const panel = document.querySelector('.unit-reference-panel');
  if (!actions) return;
  const insets = getSafeAreaInsets();
  const consoleHeight = consoleList.getBoundingClientRect().height;
  const keysHeight = actions.getBoundingClientRect().height - consoleHeight;
  // The folded unit card is capped at 104 px in the rail (08-landscape.css); it sits 12 px
  // above the keys' block, and 6 px stays clear at the top and bottom of the screen.
  const panelHeight = panel && panel.getClientRects().length ? Math.min(104, panel.getBoundingClientRect().height) : 0;
  const room = window.innerHeight - insets.top - insets.bottom - 12 - panelHeight - 12 - keysHeight - 6;
  consoleList.style.setProperty('--battle-console-max', `${Math.max(64, Math.floor(room))}px`);
}

function syncBattleDock() {
  const open = applyBattleDockMode();
  const consoleList = document.getElementById('capture-action-list');
  if (document.body.classList.contains('rail-dock')) {
    syncRailDockConsole(consoleList);
    battleDockWasOpen = false;
    return;
  }
  if (!open) {
    consoleList?.style.removeProperty('--battle-console-max');
    battleDockWasOpen = false;
    return;
  }
  if (!battleDockWasOpen) {
    // Entering battle mode: the board goes to the top of the screen.
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  battleDockWasOpen = true;
  const board = getBoardLayoutRect();
  const frame = boardGrid.closest('.board-wrap')?.getBoundingClientRect() || board;
  const boardBottom = Math.min(window.innerHeight * 0.62, Math.max(board.bottom, frame.bottom));
  const actions = document.querySelector('.actions-grid');
  const sheet = document.getElementById('unit-sheet');
  const sheetHeight = sheet && sheet.getClientRects().length ? sheet.getBoundingClientRect().height : 0;
  const consoleHeight = consoleList ? consoleList.getBoundingClientRect().height : 0;
  const buttonsHeight = actions ? actions.getBoundingClientRect().height - consoleHeight : 60;
  const safeBottom = window.innerHeight - (actions ? actions.getBoundingClientRect().bottom : window.innerHeight);
  const room = window.innerHeight - boardBottom - safeBottom - sheetHeight - buttonsHeight - 18;
  // Both used to be custom properties on <body>, which every element inherits: each change
  // (the board's bottom moves with every ship you tap) restyled the whole page. The
  // console's cap now sits on the console itself, and the dock's top is kept here.
  consoleList?.style.setProperty('--battle-console-max', `${Math.max(64, Math.floor(room))}px`);
  battleDockTopPx = Math.round(boardBottom + 6);
  // The dock just took its height: the zoom keys find their gap again once it lays out.
  window.requestAnimationFrame(() => { if (typeof syncZoomControls === 'function') syncZoomControls(); });
}

/** Viewport y where the battle dock starts under the board (0 before it first opens). */
let battleDockTopPx = 0;
function getBattleDockTopPx() {
  return battleDockTopPx;
}

/**
 * The dock's keys share one compact row, which holds four keys. With five or six
 * (Undo, Deselect, Attack, End Phase, More, Next) their labels were cut off ("DESELEC",
 * "END PHAS") on a 393 px phone and the keys were 34 px tall, so the context keys take
 * a row of their own above End Phase / More / Next. syncBattleDock measures the key
 * block after this, so the console under the board gives up the room.
 */
function syncBattleDockKeyRows(open) {
  const actions = document.querySelector('.actions-grid');
  if (!actions) return;
  // Computed display needs only styles, not a layout of the whole page before the board redraws.
  // More's own keys (Main menu, Rules, End game) always take a row of their own, so they
  // don't count towards the first row's four.
  const moreRowKeys = new Set(['return-lobby-button', 'more-rules-button', 'end-game-button', 'invite-button']);
  const keys = open
    ? [...actions.children].filter((el) => el.tagName === 'BUTTON' && !(moreRowKeys.has(el.id) && !el.classList.contains('invite-waiting')) && getComputedStyle(el).display !== 'none').length
    : 0;
  actions.classList.toggle('dock-two-rows', keys >= 5);
}

/**
 * When the attack card is up, keep both the attacker and the target in view: on a
 * zoomed board, scroll the board's frame to the midpoint between them.
 */
function centerBattlePair(attacker, target) {
  if (!attacker || !target || !boardGrid) return;
  const wrap = boardGrid.closest('.board-wrap');
  if (!wrap) return;
  const tileAt = (unit) => boardGrid.querySelector(`.tile[data-tile-row="${unit.row}"][data-tile-col="${unit.col}"]`);
  const a = tileAt(attacker);
  const b = tileAt(target);
  if (!a || !b) return;
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  const view = wrap.getBoundingClientRect();
  const visibleBottom = isBattleDockLayout() ? Math.min(view.bottom, getBattleDockTopPx() || view.bottom) : view.bottom;
  const inView = (r) => r.left >= view.left - 1 && r.right <= view.right + 1 && r.top >= view.top - 1 && r.bottom <= visibleBottom + 1;
  if (inView(ra) && inView(rb)) return;
  const midX = (ra.left + ra.right + rb.left + rb.right) / 4;
  const midY = (ra.top + ra.bottom + rb.top + rb.bottom) / 4;
  const scrollable = wrap.scrollHeight > wrap.clientHeight + 1 || wrap.scrollWidth > wrap.clientWidth + 1;
  if (scrollable) {
    wrap.scrollTo({
      left: wrap.scrollLeft + (midX - (view.left + view.width / 2)),
      top: wrap.scrollTop + (midY - (view.top + (visibleBottom - view.top) / 2)),
      behavior: 'smooth',
    });
  } else {
    window.scrollBy({ top: midY - (visibleBottom / 2), behavior: 'smooth' });
  }
}

window.addEventListener('resize', () => window.requestAnimationFrame(syncBattleDock));
