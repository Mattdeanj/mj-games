/* The unit list ("Choose piece") as a sheet on phones held upright.
 * It used to be a centred dialog over the board, so the square you tapped was hidden while
 * you chose. On a portrait phone it now slides in from the screen edge away from that square
 * (bottom, or top when the square sits low on the board), sized so the square stays in view,
 * and the square is lit with an amber ring while the rest of the screen dims. A drag on the
 * sheet's handle toward its edge closes it. Every opener (unit stacks, world-map troops,
 * fortify counts) goes through `stackPickerModal`, so this watches its `visible` class.
 * Tablets, desktops and landscape phones keep the centred dialog. */
const PICKER_SHEET_GAP = 10; // px between the square and the sheet
const PICKER_SHEET_MIN = 240; // px; never squeeze the list below this
const PICKER_SHEET_CLOSE_DRAG = 70; // px dragged toward the edge that closes it
const PICKER_SHEET_FLICK = 0.45; // px per ms toward the edge: a flick closes it from 16 px

let pickerSheetSpot = null;
let pickerSheetHandle = null;
let pickerSheetFrame = 0;
let pickerSheetDrag = null;

function getPickerSheetTile() {
  if (!focusedTile || !boardGrid) return null;
  return boardGrid.querySelector(`[data-tile-row="${focusedTile.row}"][data-tile-col="${focusedTile.col}"]`);
}

function ensurePickerSheetParts() {
  const card = stackPickerModal?.querySelector('.modal-card');
  if (!card) return null;
  if (!pickerSheetSpot) {
    pickerSheetSpot = document.createElement('div');
    pickerSheetSpot.className = 'pm-picker-spot';
    pickerSheetSpot.setAttribute('aria-hidden', 'true');
    stackPickerModal.prepend(pickerSheetSpot);
  }
  if (!pickerSheetHandle) {
    pickerSheetHandle = document.createElement('div');
    pickerSheetHandle.className = 'pm-picker-handle';
    pickerSheetHandle.setAttribute('aria-hidden', 'true');
    card.prepend(pickerSheetHandle);
    bindPickerSheetDrag(card);
  }
  return card;
}

/** Puts the sheet on the side of the screen away from the tapped square. */
function placeStackPickerSheet() {
  if (!stackPickerModal?.classList.contains('visible')) return;
  const tile = getPickerSheetTile();
  const usable = typeof isPortraitPhoneGame === 'function' && isPortraitPhoneGame() && tile;
  const card = ensurePickerSheetParts();
  if (!usable || !card) {
    clearStackPickerSheet();
    return;
  }
  const rect = tile.getBoundingClientRect();
  const viewHeight = window.innerHeight;
  const below = Math.floor(viewHeight - rect.bottom - PICKER_SHEET_GAP);
  const above = Math.floor(rect.top - PICKER_SHEET_GAP);
  // Prefer the bottom (thumb reach); go to the top only when the square sits low.
  const edge = below >= PICKER_SHEET_MIN || below >= above ? 'bottom' : 'top';
  const room = Math.max(PICKER_SHEET_MIN, edge === 'bottom' ? below : above);
  const wasSheet = stackPickerModal.classList.contains('pm-picker-sheet');
  stackPickerModal.classList.add('pm-picker-sheet');
  stackPickerModal.dataset.edge = edge;
  card.style.maxHeight = `${Math.min(room, Math.round(viewHeight * 0.72))}px`;
  card.style.transform = '';
  pickerSheetSpot.style.left = `${Math.round(rect.left) - 3}px`;
  pickerSheetSpot.style.top = `${Math.round(rect.top) - 3}px`;
  pickerSheetSpot.style.width = `${Math.round(rect.width) + 6}px`;
  pickerSheetSpot.style.height = `${Math.round(rect.height) + 6}px`;
  if (!wasSheet) {
    card.classList.remove('pm-picker-enter');
    // Restart the slide-in (the CSS drops it under reduced motion).
    void card.offsetWidth;
    card.classList.add('pm-picker-enter');
  }
}

function clearStackPickerSheet() {
  if (!stackPickerModal) return;
  stackPickerModal.classList.remove('pm-picker-sheet');
  delete stackPickerModal.dataset.edge;
  const card = stackPickerModal.querySelector('.modal-card');
  if (card) {
    card.style.maxHeight = '';
    card.style.transform = '';
    card.classList.remove('pm-picker-enter', 'pm-picker-dragging');
  }
  pickerSheetDrag = null;
}

function schedulePickerSheetPlacement() {
  if (pickerSheetFrame) return;
  pickerSheetFrame = window.requestAnimationFrame(() => {
    pickerSheetFrame = 0;
    placeStackPickerSheet();
    watchPickerSheetTile();
  });
}

/* The board can still settle after the list opens (a deferred re-fit, the turn banner
 * swapping): while it's open, follow the square if it moves. One rect read per frame. */
let pickerSheetWatch = 0;
let pickerSheetTileKey = '';
function watchPickerSheetTile() {
  if (pickerSheetWatch) return;
  const step = () => {
    pickerSheetWatch = 0;
    if (!stackPickerModal.classList.contains('pm-picker-sheet')) {
      pickerSheetTileKey = '';
      return;
    }
    const rect = getPickerSheetTile()?.getBoundingClientRect();
    const key = rect ? `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.width)}` : '';
    if (pickerSheetTileKey && key !== pickerSheetTileKey && !pickerSheetDrag) placeStackPickerSheet();
    pickerSheetTileKey = key;
    pickerSheetWatch = window.requestAnimationFrame(step);
  };
  pickerSheetWatch = window.requestAnimationFrame(step);
}

/* Drag the handle (or the title row) toward the sheet's edge to close it. */
function bindPickerSheetDrag(card) {
  const isGrip = (target) => target instanceof Element
    && (target.closest('.pm-picker-handle') || (target.closest('.modal-top') && !target.closest('button')));
  card.addEventListener('pointerdown', (event) => {
    if (!stackPickerModal.classList.contains('pm-picker-sheet') || !isGrip(event.target)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pickerSheetDrag = { id: event.pointerId, startY: event.clientY, offset: 0, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
    card.classList.add('pm-picker-dragging');
    try { card.setPointerCapture(event.pointerId); } catch (error) { /* already released */ }
  });
  card.addEventListener('pointermove', (event) => {
    if (!pickerSheetDrag || event.pointerId !== pickerSheetDrag.id) return;
    const sign = stackPickerModal.dataset.edge === 'top' ? -1 : 1;
    // Toward the edge follows the finger; away from it only gives a little.
    const raw = (event.clientY - pickerSheetDrag.startY) * sign;
    const offset = raw > 0 ? raw : raw / 6;
    pickerSheetDrag.offset = offset;
    const dt = event.timeStamp - pickerSheetDrag.lastT;
    if (dt > 0) {
      const instant = ((event.clientY - pickerSheetDrag.lastY) * sign) / dt;
      pickerSheetDrag.velocity = pickerSheetDrag.velocity * 0.35 + instant * 0.65;
      pickerSheetDrag.lastY = event.clientY;
      pickerSheetDrag.lastT = event.timeStamp;
    }
    card.style.transform = `translateY(${Math.round(offset * sign)}px)`;
  });
  const finish = (event) => {
    if (!pickerSheetDrag || event.pointerId !== pickerSheetDrag.id) return;
    const { offset, lastT } = pickerSheetDrag;
    const flick = event.timeStamp - lastT < 90 && pickerSheetDrag.velocity >= PICKER_SHEET_FLICK && offset >= 16;
    pickerSheetDrag = null;
    card.classList.remove('pm-picker-dragging');
    if (event.type === 'pointerup' && (offset >= PICKER_SHEET_CLOSE_DRAG || flick)) {
      closeStackPicker();
      return;
    }
    card.style.transform = '';
  };
  card.addEventListener('pointerup', finish);
  card.addEventListener('pointercancel', finish);
}

if (stackPickerModal) {
  // Only the open/closed change matters (the sheet's own class edits fire this too).
  let pickerSheetOpen = false;
  new MutationObserver(() => {
    const open = stackPickerModal.classList.contains('visible');
    if (open === pickerSheetOpen) return;
    pickerSheetOpen = open;
    if (open) schedulePickerSheetPlacement();
    else clearStackPickerSheet();
  }).observe(stackPickerModal, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', schedulePickerSheetPlacement);
  window.visualViewport?.addEventListener('resize', schedulePickerSheetPlacement);
}
