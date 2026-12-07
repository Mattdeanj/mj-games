/* ================================================================
 * Board accessibility: names for what VoiceOver (or a keyboard) lands on.
 * Runs after every board render (12d-engagement.js applyEngagementLayers).
 * - Each unit key says where it is and whose: "C4, Red (yours): USS Kidd (Destroyer) · HP 2 of 2 · Ready".
 *   Its hover tooltip (`title`) is unchanged; it never said the team.
 * - An empty square you can act on (move, attack, place, capture) becomes a key you can
 *   reach and press: "D5: move here". Enter or Space presses it, like a tap.
 * Display only: the tap handlers are the board's own.
 * ================================================================ */
boardGrid?.setAttribute('role', 'group');

function describeBoardTileAction(tile) {
  if (tile.classList.contains('reinforce-target')) return 'place here';
  if (tile.classList.contains('move-target')) return 'move here';
  if (tile.dataset.capturableIsland === 'true') return 'capture this island';
  if (tile.classList.contains('attack-target')) return 'target this square';
  return '';
}

function labelBoardUnitKey(button, unit, coord, tileAction) {
  // "yours" only when this device plays one fleet (not for pass and play).
  const controlled = getControlledPlayerNumbers();
  const mine = controlled.length === 1 ? controlled[0] === unit.owner : (controlled.length === 0 && isOwnUnit(unit));
  const typeLabel = UNIT_LABELS[unit.type] || unit.type;
  const name = unit.name ? `${NavalExtras.formatShipName(unit)} (${typeLabel})` : typeLabel;
  const parts = [`${coord}, ${getTeamName(unit.owner)}${mine ? ' (yours)' : ''}: ${name}`];
  if (shouldShowUnitHp(unit)) parts.push(`HP ${unit.hp} of ${unit.maxHp}`);
  if (unit.carryingFlagOwner) parts.push(`carrying ${getTeamName(unit.carryingFlagOwner)} flag`);
  if (mine) parts.push(getUnitStatusLabel(unit));
  if (button.classList.contains('selected')) parts.push('selected');
  if (button.classList.contains('attackable')) parts.push('in your range');
  else if (tileAction && !mine) parts.push(tileAction);
  button.setAttribute('aria-label', parts.join(' · '));
}

function applyBoardAccessibility(state) {
  if (!boardGrid || !state?.grid) return;
  const size = state.grid.length;
  boardGrid.setAttribute('aria-label', `Board, ${size} by ${size} squares`);
  const interactive = typeof canInteract === 'function' && canInteract(state);
  const unitsById = new Map(state.units.map((unit) => [String(unit.id), unit]));
  boardGrid.querySelectorAll('.tile').forEach((tile) => {
    const coord = tile.querySelector('.tile-top strong')?.textContent?.trim() || '';
    const action = interactive && tile.classList.contains('clickable') ? describeBoardTileAction(tile) : '';
    const unitKeys = tile.querySelectorAll('button[data-unit-id]');
    unitKeys.forEach((button) => {
      const unit = unitsById.get(button.dataset.unitId);
      if (unit) labelBoardUnitKey(button, unit, coord, action);
    });
    if (action && !unitKeys.length) {
      tile.setAttribute('role', 'button');
      tile.tabIndex = 0;
      tile.setAttribute('aria-label', `${coord}: ${action}`);
    } else if (tile.getAttribute('role') === 'button') {
      tile.removeAttribute('role');
      tile.removeAttribute('tabindex');
      tile.removeAttribute('aria-label');
    }
  });
  if (typeof restoreBoardKeyboardFocus === 'function') restoreBoardKeyboardFocus();
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const tile = event.target;
  if (!(tile instanceof HTMLElement) || !tile.matches('.board-grid .tile[role="button"]')) return;
  event.preventDefault();
  tile.click();
});

/* ---------- Moving around the board with the arrow keys ----------
 * From any board key (a unit, or a square you can act on), an arrow key jumps to the
 * nearest key in that direction: straight along the row or column first, then the
 * closest one off to the side. Home / End jump to the first / last key on the board.
 * After a key press redraws the board, focus returns to the same square (keyboard only:
 * touch and mouse taps never move focus, so the page never scrolls on its own). */
const BOARD_KEY_SELECTOR = '.tile[role="button"], .tile button[data-unit-id]';
let boardKeyboardFocus = null;
let boardLastInputKeyboard = false;

function getBoardKeyPosition(element) {
  const tile = element.closest('.tile');
  const row = Number(tile?.dataset.tileRow);
  const col = Number(tile?.dataset.tileCol);
  return Number.isFinite(row) && Number.isFinite(col) ? { row, col, tile } : null;
}

function listBoardKeys() {
  return [...boardGrid.querySelectorAll(BOARD_KEY_SELECTOR)].filter((element) => {
    if (element.disabled || element.closest('.hidden')) return false;
    return element.getClientRects().length > 0;
  });
}

/** The nearest board key from `from` in a direction (dRow, dCol), or null at the edge. */
function findBoardKeyInDirection(from, dRow, dCol) {
  const start = getBoardKeyPosition(from);
  if (!start) return null;
  let best = null;
  let bestScore = Infinity;
  for (const element of listBoardKeys()) {
    const pos = getBoardKeyPosition(element);
    if (!pos || pos.tile === start.tile) continue;
    const along = dRow ? (pos.row - start.row) * dRow : (pos.col - start.col) * dCol;
    if (along <= 0) continue;
    const side = Math.abs(dRow ? pos.col - start.col : pos.row - start.row);
    // Prefer staying in line: a key two squares to the side counts like five more ahead.
    const score = along + side * 2.5 + (side ? 0.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = element;
    }
  }
  return best;
}

const BOARD_ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

document.addEventListener('keydown', (event) => {
  boardLastInputKeyboard = true;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const from = event.target;
  if (!(from instanceof HTMLElement) || !boardGrid?.contains(from) || !from.matches(BOARD_KEY_SELECTOR)) return;
  let next = null;
  if (BOARD_ARROWS[event.key]) {
    const [dRow, dCol] = BOARD_ARROWS[event.key];
    next = findBoardKeyInDirection(from, dRow, dCol);
  } else if (event.key === 'Home' || event.key === 'End') {
    const keys = listBoardKeys();
    next = event.key === 'Home' ? keys[0] : keys[keys.length - 1];
  } else {
    return;
  }
  // At the edge the key does nothing (and the page doesn't scroll instead).
  event.preventDefault();
  if (next && next !== from) next.focus();
});

document.addEventListener('pointerdown', () => { boardLastInputKeyboard = false; }, true);

boardGrid?.addEventListener('focusin', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.matches(BOARD_KEY_SELECTOR)) return;
  const pos = getBoardKeyPosition(target);
  boardKeyboardFocus = pos ? { row: pos.row, col: pos.col, unitId: target.dataset.unitId || '' } : null;
});

document.addEventListener('focusin', (event) => {
  if (boardKeyboardFocus && event.target instanceof Node && !boardGrid?.contains(event.target)) boardKeyboardFocus = null;
});

/** After a redraw replaced the focused square: put focus back on it (same unit if it's still there). */
function restoreBoardKeyboardFocus() {
  if (!boardKeyboardFocus || !boardLastInputKeyboard || !boardGrid) return;
  const active = document.activeElement;
  if (active && active !== document.body && document.contains(active)) return;
  const { row, col, unitId } = boardKeyboardFocus;
  const tile = boardGrid.querySelector(`.tile[data-tile-row="${row}"][data-tile-col="${col}"]`);
  const keys = tile ? [...tile.querySelectorAll('button[data-unit-id]')] : [];
  let target = keys.find((key) => key.dataset.unitId === unitId) || keys[0]
    || (tile?.getAttribute('role') === 'button' ? tile : null);
  if (!target) {
    // The square is no longer a key (say, the move was made): the nearest key instead.
    let bestDistance = Infinity;
    for (const element of listBoardKeys()) {
      const pos = getBoardKeyPosition(element);
      const distance = pos ? Math.abs(pos.row - row) + Math.abs(pos.col - col) : Infinity;
      if (distance < bestDistance) {
        bestDistance = distance;
        target = element;
      }
    }
  }
  if (target) target.focus({ preventScroll: true });
}
