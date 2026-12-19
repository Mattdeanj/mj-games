/* ================================================================
 * Desktop controls: drag the zoomed map with the mouse, and keyboard shortcuts.
 *
 * Zoomed in on a desktop, the map only moved with the scroll wheel or the scroll bars.
 * Now you can grab it and drag it, like a map app (a press that doesn't move still
 * clicks the square under it). And the keys you press most have letters:
 *   N  Next ready      E  End Phase (press twice, like the key)      U  Undo
 *   Esc  cancel the attack card, else let go of the unit
 *   + / -  zoom in / out      0  fit the whole board      L  game log
 * On desktops the action keys show their letter (13i-desk-layout.css).
 * ================================================================ */
const deskPanWrap = boardGrid?.closest('.board-wrap') || null;
let deskPan = null;
let deskPanSwallowClick = false;
const DESK_PAN_THRESHOLD = 6;

if (deskPanWrap) {
  deskPanWrap.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !deskPanWrap.classList.contains('board-zoomed')) return;
    deskPan = { id: event.pointerId, x: event.clientX, y: event.clientY, left: deskPanWrap.scrollLeft, top: deskPanWrap.scrollTop, moved: false };
  });
  window.addEventListener('pointermove', (event) => {
    if (!deskPan || event.pointerId !== deskPan.id) return;
    const dx = event.clientX - deskPan.x;
    const dy = event.clientY - deskPan.y;
    if (!deskPan.moved) {
      if (Math.hypot(dx, dy) < DESK_PAN_THRESHOLD) return;
      deskPan.moved = true;
      document.body.classList.add('board-panning');
      if (typeof hideCombatPreview === 'function' && !armedAttackTargetId) hideCombatPreview();
    }
    deskPanWrap.scrollLeft = deskPan.left - dx;
    deskPanWrap.scrollTop = deskPan.top - dy;
  });
  const endPan = (event) => {
    if (!deskPan || event.pointerId !== deskPan.id) return;
    if (deskPan.moved) {
      // The release after a drag isn't a click on the square under the pointer.
      deskPanSwallowClick = true;
      window.setTimeout(() => { deskPanSwallowClick = false; }, 0);
    }
    deskPan = null;
    document.body.classList.remove('board-panning');
  };
  window.addEventListener('pointerup', endPan);
  window.addEventListener('pointercancel', endPan);
  deskPanWrap.addEventListener('click', (event) => {
    if (!deskPanSwallowClick) return;
    deskPanSwallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  // Pictures on the board would otherwise start the browser's own drag.
  deskPanWrap.addEventListener('dragstart', (event) => {
    if (deskPanWrap.classList.contains('board-zoomed')) event.preventDefault();
  });
}

/* ---------- Keyboard shortcuts ---------- */
const DESK_SHORTCUTS = [
  { key: 'n', target: () => document.getElementById('next-ready-button'), cap: 'N' },
  { key: 'e', target: () => document.getElementById('end-turn-button'), cap: 'E' },
  { key: 'u', target: () => document.getElementById('undo-move-button'), cap: 'U' },
  { key: 'escape', target: () => document.getElementById('deselect-unit-button'), cap: 'Esc' },
  { key: 'l', target: () => document.getElementById('report-banner') },
  { key: '+', target: () => zoomControls?.querySelector('[data-zoom="in"]') },
  { key: '=', target: () => zoomControls?.querySelector('[data-zoom="in"]') },
  { key: '-', target: () => zoomControls?.querySelector('[data-zoom="out"]') },
  { key: '0', target: () => zoomControls?.querySelector('[data-zoom="fit"]') },
];

function isDeskKeyUsable(element) {
  return Boolean(element && !element.disabled && !element.classList.contains('hidden') && element.getClientRects().length
    && getComputedStyle(element).visibility !== 'hidden');
}

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.body.dataset.screen !== 'game' || !currentGameState) return;
  const active = document.activeElement;
  if (active && (active.matches('input, textarea, select') || active.isContentEditable)) return;
  if (typeof getTopModalShell === 'function' && getTopModalShell()) return;
  if (event.key === 'Escape') {
    const cancel = combatPreviewCard?.classList.contains('hidden') ? null : combatPreviewCard?.querySelector('.cp-cancel');
    const target = isDeskKeyUsable(cancel) ? cancel : document.getElementById('deselect-unit-button');
    if (isDeskKeyUsable(target)) {
      event.preventDefault();
      target.click();
    }
    return;
  }
  // Space and Enter belong to the focused key; letters only act when nothing else wants them.
  if (active instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter')) return;
  const shortcut = DESK_SHORTCUTS.find((entry) => entry.key === event.key.toLowerCase());
  if (!shortcut) return;
  const target = shortcut.target();
  if (!isDeskKeyUsable(target)) return;
  event.preventDefault();
  target.click();
});

// The action keys show their letter on desktops.
DESK_SHORTCUTS.forEach((entry) => {
  if (entry.cap) entry.target()?.setAttribute('data-key', entry.cap);
});
