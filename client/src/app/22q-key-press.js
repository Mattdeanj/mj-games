/* ---------- Keys that press under your finger ----------
 * Every key has a pressed look (`:active`), but on an iPhone it rarely showed:
 * Safari only applies :active while a touch listener exists on the page, and a quick
 * tap lifts before the next frame paints. So touching any key also marks it
 * `.nw-pressed` (styled like :active) for at least PRESS_MIN_MS; a finger that moves
 * off to scroll lets go at once. Board squares and unit chips are left alone (the
 * square's own highlight answers a tap there). Display only. */
const PRESS_MIN_MS = 110;
const PRESSABLE_SELECTOR = 'button, [role="button"], .mj-tab, .unit-sheet-peek';
let pressedKey = null;
let pressedSince = 0;
let pressReleaseTimer = 0;

// Without any touch listener iOS Safari never shows :active (passive: costs no scrolling).
document.addEventListener('touchstart', () => {}, { passive: true });

function releasePressedKey(immediately = false) {
  window.clearTimeout(pressReleaseTimer);
  pressReleaseTimer = 0;
  const key = pressedKey;
  if (!key) return;
  const left = immediately ? 0 : PRESS_MIN_MS - (performance.now() - pressedSince);
  const lift = () => {
    key.classList.remove('nw-pressed');
    if (pressedKey === key) pressedKey = null;
  };
  if (left > 0) pressReleaseTimer = window.setTimeout(lift, left);
  else lift();
}

document.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const key = event.target instanceof Element ? event.target.closest(PRESSABLE_SELECTOR) : null;
  if (!key || key.disabled || key.getAttribute('aria-disabled') === 'true' || key.closest('.board-grid')) return;
  releasePressedKey(true);
  pressedKey = key;
  pressedSince = performance.now();
  key.classList.add('nw-pressed');
}, { capture: true, passive: true });

document.addEventListener('pointerup', () => releasePressedKey(), { capture: true, passive: true });
document.addEventListener('pointercancel', () => releasePressedKey(true), { capture: true, passive: true });
// A drag that leaves the key (scrolling a list, sliding off a key to cancel) lets it up.
document.addEventListener('pointermove', (event) => {
  if (!pressedKey || pressReleaseTimer) return;
  const rect = pressedKey.getBoundingClientRect();
  const slack = 12;
  if (event.clientX < rect.left - slack || event.clientX > rect.right + slack
    || event.clientY < rect.top - slack || event.clientY > rect.bottom + slack) releasePressedKey(true);
}, { capture: true, passive: true });
window.addEventListener('blur', () => releasePressedKey(true));
document.addEventListener('visibilitychange', () => releasePressedKey(true));
