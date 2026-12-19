/* ================================================================
 * Wide screens (tablets held sideways, laptops, desktops): a side column.
 *
 * The board used to sit centred with the orders panel, action keys, first-run
 * tips and shipyard menu floating over its right or left edge (on an iPad held
 * sideways a selected ship's orders covered a third of the board), the unit
 * guide ran on for thousands of pixels below the board, and in four-player
 * games the turn banner hid the third and fourth player cards.
 *
 * Now the board moves left (beside the first player's card) only as far as it
 * needs to, and the right-hand column holds, top to bottom: the other players'
 * cards, then the unit guide (or the shipyard menu, a tip or the guided-game
 * coach) scrolling inside its own box, then the orders panel and action keys.
 * The board narrows rather than slide under the column (computeBoardMetrics).
 * Styles: 13-wide-layout.css.
 * ================================================================ */
const WIDE_SIDE_MIN = 248;
const WIDE_SIDE_MAX = 360;
const WIDE_EDGE = 16;
const WIDE_GAP = 16;
/** Right edge of the left column (the first player's card), measured; a safe default until then. */
let wideLeftColumnRight = 191;

/* ---------- Desktops ----------
 * A mouse and a window at least 1100 x 600: the board takes the window's full height on the
 * left, and everything else lives in one console column on its right: the player cards in a
 * row at its top, the turn banner under them, then the unit guide (or the shipyard, a tip,
 * the attack card), then the orders panel and keys at its foot. The board and the column
 * sit together in the middle of a very wide window. Styles: 13i-desk-layout.css.
 */
const DESK_EDGE = 16;
const DESK_GAP = 16;
const DESK_COL_MIN = 400;
const DESK_COL_MAX = 620;
const deskPointerQuery = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;

function isDeskLayout() {
  if (!isWideSideLayout() || !deskPointerQuery?.matches) return false;
  const width = document.documentElement.clientWidth || window.innerWidth;
  return width >= 1100 && window.innerHeight >= 600;
}

function isWideSideLayout() {
  if (document.body.dataset.screen !== 'game' || isPhoneLayout()) return false;
  const width = document.documentElement.clientWidth || window.innerWidth;
  return width >= 960 && width >= window.innerHeight;
}

/** Widest the board may be so the side column keeps its minimum width (null when not wide). */
function getWideBoardWidthCap() {
  if (!isWideSideLayout()) return null;
  const width = document.documentElement.clientWidth || window.innerWidth;
  if (isDeskLayout()) return Math.floor(width - DESK_EDGE * 2 - DESK_GAP - DESK_COL_MIN);
  return Math.floor(width - wideLeftColumnRight - WIDE_SIDE_MIN - WIDE_GAP - WIDE_EDGE);
}

/** The board's width at zoom 1 (what the layout is planned around, even while zoomed in). */
function getUnzoomedBoardWidth() {
  const gridSize = currentGameState?.grid?.length || 0;
  if (!gridSize) return boardGrid?.offsetWidth || 0;
  const saved = boardZoomLevel;
  boardZoomLevel = 1;
  const { tileSize, gap, padding } = computeBoardMetrics(gridSize, isWorldMapState(currentGameState));
  boardZoomLevel = saved;
  const border = boardGrid ? (boardGrid.offsetWidth - boardGrid.clientWidth) : 2;
  return tileSize * gridSize + gap * (gridSize - 1) + padding * 2 + border;
}

function clearWideLayout() {
  clearDeskLayout();
  if (!document.body.classList.contains('wide-side')) return;
  document.body.classList.remove('wide-side', 'wide-guide-hidden');
  ['--wide-side-w', '--wide-board-x', '--wide-board-center', '--wide-board-center-in-wrap', '--wide-side-top', '--wide-frame-w', '--wide-p3-top', '--wide-p4-top']
    .forEach((name) => document.body.style.removeProperty(name));
}

let wideLayoutMoved = false;
function setWideVar(name, value) {
  if (document.body.style.getPropertyValue(name) === value) return;
  document.body.style.setProperty(name, value);
  wideLayoutMoved = true;
}

function syncWideLayout() {
  const wrap = boardGrid?.closest('.board-wrap');
  if (!wrap || !currentGameState || !isWideSideLayout()) {
    clearWideLayout();
    return;
  }
  wideLayoutMoved = !document.body.classList.contains('wide-side');
  document.body.classList.add('wide-side');
  if (isDeskLayout()) {
    syncDeskLayout(wrap);
    return;
  }
  clearDeskLayout();
  const width = document.documentElement.clientWidth || window.innerWidth;
  const wrapRect = wrap.getBoundingClientRect();
  const p1 = document.querySelector('body[data-screen="game"] .bank-slot.player-1');
  const p1Rect = p1?.getBoundingClientRect();
  if (p1Rect?.width) wideLeftColumnRight = Math.round(p1Rect.right + WIDE_GAP);

  // Side column: as wide as the room beside the board allows, within limits.
  const board = getUnzoomedBoardWidth();
  const side = Math.round(Math.max(WIDE_SIDE_MIN, Math.min(WIDE_SIDE_MAX, width - WIDE_EDGE - WIDE_GAP - wideLeftColumnRight - board)));
  // Board: centred when that leaves the column clear, else moved left just enough.
  const centred = (width - board) / 2;
  const rightmost = width - WIDE_EDGE - side - WIDE_GAP - board;
  const boardX = Math.round(Math.max(wideLeftColumnRight, Math.min(centred, rightmost)));
  setWideVar('--wide-side-w', `${side}px`);
  setWideVar('--wide-board-x', `${Math.max(0, boardX - Math.round(wrapRect.left))}px`);
  setWideVar('--wide-board-center', `${Math.round(boardX + board / 2)}px`);
  setWideVar('--wide-board-center-in-wrap', `${Math.round(boardX + board / 2 - wrapRect.left)}px`);
  setWideVar('--wide-frame-w', `${Math.max(320, Math.round(width - WIDE_EDGE - side - WIDE_GAP - wrapRect.left))}px`);

  // Players 3 and 4 stack under player 2 (the turn banner used to cover them).
  const slot = (n) => document.querySelector(`body[data-screen="game"] .bank-slot.player-${n}`);
  const visible = (element) => Boolean(element && element.getClientRects().length && getComputedStyle(element).display !== 'none');
  const p2 = slot(2);
  const p3 = slot(3);
  const p4 = slot(4);
  const p3Top = (p2?.offsetHeight || 93) + 10;
  setWideVar('--wide-p3-top', `${p3Top}px`);
  setWideVar('--wide-p4-top', `${p3Top + (visible(p3) ? p3.offsetHeight + 10 : 0)}px`);
  // The column's panels start under the lowest of those cards (they scroll with the page
  // only if it scrolls, which a wide game no longer does).
  let top = 12;
  [p2, p3, p4].forEach((element) => {
    if (!visible(element)) return;
    const rect = element.getBoundingClientRect();
    if (rect.height > 0) top = Math.max(top, Math.round(rect.bottom + window.scrollY + 12));
  });
  setWideVar('--wide-side-top', `${top}px`);

  // The guide shows when its box has room for its tabs and a card; else it stays out of the way.
  const actions = document.querySelector('body[data-screen="game"] .actions-grid');
  const actionsTop = actions?.getBoundingClientRect().top || window.innerHeight;
  document.body.classList.toggle('wide-guide-hidden', actionsTop - 12 - top < 150);

  // The zoom keys sit in the board's corner: follow it.
  if (wideLayoutMoved && typeof syncZoomControls === 'function') syncZoomControls();
}

const DESK_VARS = ['--desk-col-x', '--desk-col-right', '--desk-board-size', '--desk-banner-top', '--desk-hill-top'];
function clearDeskLayout() {
  if (!document.body.classList.contains('desk')) return;
  document.body.classList.remove('desk');
  DESK_VARS.forEach((name) => document.body.style.removeProperty(name));
  wideLayoutMoved = true;
}

function syncDeskLayout(wrap) {
  if (!document.body.classList.contains('desk')) {
    document.body.classList.add('desk');
    wideLayoutMoved = true;
  }
  const width = document.documentElement.clientWidth || window.innerWidth;
  const wrapRect = wrap.getBoundingClientRect();
  const board = getUnzoomedBoardWidth();
  const side = Math.round(Math.max(Math.min(DESK_COL_MIN, width - DESK_EDGE * 2 - DESK_GAP - board),
    Math.min(DESK_COL_MAX, width - DESK_EDGE * 2 - DESK_GAP - board)));
  const boardX = Math.round(Math.max(DESK_EDGE, (width - board - DESK_GAP - side) / 2));
  const colX = boardX + board + DESK_GAP;
  wideLeftColumnRight = boardX;
  setWideVar('--wide-side-w', `${side}px`);
  setWideVar('--desk-col-x', `${colX}px`);
  setWideVar('--desk-col-right', `${Math.max(DESK_EDGE, width - colX - side)}px`);
  setWideVar('--desk-board-size', `${board}px`);
  setWideVar('--wide-board-x', `${Math.max(0, boardX - Math.round(wrapRect.left))}px`);
  setWideVar('--wide-board-center', `${Math.round(boardX + board / 2)}px`);
  setWideVar('--wide-board-center-in-wrap', `${Math.round(boardX + board / 2 - wrapRect.left)}px`);
  setWideVar('--wide-frame-w', `${board}px`);

  // The column, top down: player cards, the turn banner (and King of the Hill's status), then the panels.
  const bankRow = document.querySelector('body[data-screen="game"] .bank-row');
  let top = Math.round((bankRow?.getBoundingClientRect().bottom || DESK_EDGE) + 10);
  setWideVar('--desk-banner-top', `${top}px`);
  const banner = document.querySelector('body[data-screen="game"] .pm-phase-banner');
  if (banner && !banner.classList.contains('hidden') && banner.getClientRects().length) {
    top = Math.round(banner.getBoundingClientRect().bottom + 10);
  }
  setWideVar('--desk-hill-top', `${top}px`);
  const hill = document.getElementById('hill-status-panel');
  if (hill && hill.getClientRects().length && getComputedStyle(hill).display !== 'none') {
    top = Math.round(hill.getBoundingClientRect().bottom + 10);
  }
  setWideVar('--wide-side-top', `${top + 2}px`);

  const actions = document.querySelector('body[data-screen="game"] .actions-grid');
  const actionsTop = actions?.getBoundingClientRect().top || window.innerHeight;
  document.body.classList.toggle('wide-guide-hidden', actionsTop - 12 - top < 150);
  if (wideLayoutMoved && typeof syncZoomControls === 'function') syncZoomControls();
}

onPremiumRender(() => syncWideLayout());
let wideLayoutTimer = null;
window.addEventListener('resize', () => {
  window.clearTimeout(wideLayoutTimer);
  wideLayoutTimer = window.setTimeout(() => {
    syncWideLayout();
    if (typeof syncZoomControls === 'function') syncZoomControls();
  }, 200);
});
// The orders panel grows and shrinks as units are picked: keep the guide's box above it.
const wideActionBar = document.querySelector('.actions-grid');
if (wideActionBar && 'ResizeObserver' in window) {
  new ResizeObserver(() => {
    if (document.body.classList.contains('wide-side')) syncWideLayout();
  }).observe(wideActionBar);
}
// The board can change size after the render that placed the column (a scrollbar going away,
// the tile size settling): follow it, so the column never overlaps or drifts from the board.
if (boardGrid && 'ResizeObserver' in window) {
  let wideBoardWidth = 0;
  new ResizeObserver(() => {
    const widthNow = boardGrid.offsetWidth;
    if (widthNow === wideBoardWidth || !document.body.classList.contains('wide-side')) return;
    wideBoardWidth = widthNow;
    syncWideLayout();
    if (typeof syncZoomControls === 'function') syncZoomControls();
  }).observe(boardGrid);
}
