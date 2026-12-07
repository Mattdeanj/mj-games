/* ================================================================
 * Portrait tablets (and any tablet/desktop window taller than it is wide):
 * a band under the board.
 *
 * Wide screens get a side column (22n-wide-layout.js), phones a bottom dock.
 * Upright tablets had neither: at 820x1180 a selected ship's orders panel
 * (560 x 420 px) covered the board's lower right rows, the shipyard menu and
 * first-run tips sat on its left and right edges, the unit guide ran on for
 * ~6000 px below the board, and in four-player games the turn banner hid the
 * third and fourth player cards.
 *
 * Now the board shrinks a little (centred, under the player cards and banner)
 * so a band fits under it: the orders panel and action keys on the right, and
 * on the left the unit guide in its own scrolling box (or the shipyard menu,
 * a first-run tip or the guided game's coach card). Nothing in the band covers
 * the board. With three or four fleets the turn banner moves under the row of
 * player cards. Styles: 13b-tall-layout.css.
 * ================================================================ */
const TALL_GAP = 12;
const TALL_EDGE = 16;
/** Board top (page y, at zoom 1) last measured; used by computeBoardMetrics. */
let tallBoardTop = 124;
let tallBoardTopUsed = null;

function isTallBandLayout() {
  if (document.body.dataset.screen !== 'game' || isPhoneLayout()) return false;
  if (typeof isWideSideLayout === 'function' && isWideSideLayout()) return false;
  const width = document.documentElement.clientWidth || window.innerWidth;
  return window.innerHeight > width;
}

/** Height of the band under the board: about a third of the screen. */
function getTallBandHeight() {
  return Math.round(Math.max(300, Math.min(400, window.innerHeight * 0.3)));
}

/** Tallest the board may be so the band fits under it (null when not in this layout). */
function getTallBoardHeightCap() {
  if (!isTallBandLayout()) return null;
  tallBoardTopUsed = tallBoardTop;
  // The board's own border and the margin between it and the band.
  return Math.floor(window.innerHeight - tallBoardTop - getTallBandHeight() - TALL_GAP - 4);
}

function clearTallLayout() {
  if (!document.body.classList.contains('tall-band')) return;
  document.body.classList.remove('tall-band', 'tall-band-crowded', 'tall-guide-hidden');
  ['--tall-band-h', '--tall-side-w', '--tall-left-w', '--tall-banner-top', '--tall-banner-left']
    .forEach((name) => document.body.style.removeProperty(name));
}

let tallLayoutMoved = false;
function setTallVar(name, value) {
  if (document.body.style.getPropertyValue(name) === value) return;
  document.body.style.setProperty(name, value);
  tallLayoutMoved = true;
}

let tallRerenderPending = false;
function syncTallLayout() {
  const wrap = boardGrid?.closest('.board-wrap');
  if (!wrap || !currentGameState || !isTallBandLayout()) {
    clearTallLayout();
    return;
  }
  tallLayoutMoved = !document.body.classList.contains('tall-band');
  document.body.classList.add('tall-band');
  const width = document.documentElement.clientWidth || window.innerWidth;
  const band = getTallBandHeight();
  // Orders and keys on the right; the guide (or shipyard, tip, coach) takes the rest.
  const side = Math.round(Math.max(300, Math.min(380, width * 0.44)));
  setTallVar('--tall-band-h', `${band}px`);
  setTallVar('--tall-side-w', `${side}px`);
  setTallVar('--tall-left-w', `${Math.max(240, width - TALL_EDGE * 2 - TALL_GAP - side)}px`);

  // Three or four fleets: the banner moves under the row of player cards (it used to
  // hide the 3rd and 4th), beside the first player's column (its log key and pills).
  const slot = (n) => document.querySelector(`body[data-screen="game"] .bank-slot.player-${n}`);
  const visible = (element) => Boolean(element && element.getClientRects().length && getComputedStyle(element).display !== 'none');
  const crowded = visible(slot(3)) || visible(slot(4));
  document.body.classList.toggle('tall-band-crowded', crowded);
  if (crowded) {
    const wrapRect = wrap.getBoundingClientRect();
    let cardsBottom = 0;
    [2, 3, 4].forEach((n) => {
      const element = slot(n);
      if (visible(element)) cardsBottom = Math.max(cardsBottom, element.getBoundingClientRect().bottom);
    });
    const p1 = slot(1)?.getBoundingClientRect();
    setTallVar('--tall-banner-top', `${Math.max(60, Math.round(cardsBottom - wrapRect.top + 8))}px`);
    setTallVar('--tall-banner-left', `${Math.round((p1?.width ? p1.right : 170) - wrapRect.left + TALL_GAP)}px`);
  }

  // The guide needs room for its tabs and a card; a short band leaves it out of the way.
  document.body.classList.toggle('tall-guide-hidden', band < 200);

  // The board's top depends on the banner's height (it pushes the board down): when it
  // moved since the board was sized, size it again so the band never covers a row.
  if (!document.querySelector('.board-wrap.board-zoomed')) {
    const top = Math.round(boardGrid.getBoundingClientRect().top + window.scrollY);
    if (top > 0 && Math.abs(top - tallBoardTop) > 2) {
      tallBoardTop = top;
      if (tallBoardTopUsed !== null && Math.abs(tallBoardTopUsed - top) > 2 && !tallRerenderPending) {
        tallRerenderPending = true;
        window.requestAnimationFrame(() => {
          tallRerenderPending = false;
          if (currentGameState && isTallBandLayout()) renderGame(currentGameState);
        });
      }
    }
  }
  if (tallLayoutMoved && typeof syncZoomControls === 'function') syncZoomControls();
}

onPremiumRender(() => syncTallLayout());
let tallLayoutTimer = null;
window.addEventListener('resize', () => {
  window.clearTimeout(tallLayoutTimer);
  tallLayoutTimer = window.setTimeout(() => {
    syncTallLayout();
    if (typeof syncZoomControls === 'function') syncZoomControls();
  }, 200);
});
