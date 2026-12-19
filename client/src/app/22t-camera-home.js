/* ================================================================
 * Zoomed in, the map comes back to where you left it.
 *
 * While you are zoomed in, the camera follows other fleets' moves and swings to shots that
 * land off screen. It used to stay wherever the last of those left it, so after every
 * computer turn you had to scroll back to the part of the map you were working on.
 *
 * Now the view you set (scrolling, dragging the scroll bars, the zoom keys, Next ready)
 * is remembered, and once the action is over and it's your move again, the map glides
 * back to it. If you scroll or click in the meantime, your new view wins.
 * ================================================================ */
const cameraWrap = boardGrid?.closest('.board-wrap') || null;
/** Your own view of the zoomed map: { left, top }, in the frame's scroll coordinates. */
let cameraHome = null;
/** Time of your last scroll, click or key, and of the last move the camera made on its own. */
let cameraUserInputAt = 0;
let cameraAutoMovedAt = 0;
let cameraPointerHeld = false;
let cameraReturnTimer = null;
const CAMERA_USER_WINDOW_MS = 900;
const CAMERA_RETURN_DELAY_MS = 1200;

function isCameraZoomed() {
  return Boolean(cameraWrap?.classList.contains('board-zoomed')) && document.body.dataset.screen === 'game';
}

function isCameraUserMoving() {
  return cameraPointerHeld || performance.now() - cameraUserInputAt < CAMERA_USER_WINDOW_MS;
}

function saveCameraHome() {
  cameraHome = isCameraZoomed() ? { left: cameraWrap.scrollLeft, top: cameraWrap.scrollTop } : null;
}

function noteCameraUserInput() {
  cameraUserInputAt = performance.now();
}

if (cameraWrap) {
  ['wheel', 'keydown', 'touchstart'].forEach((type) => window.addEventListener(type, noteCameraUserInput, { capture: true, passive: true }));
  window.addEventListener('pointerdown', () => {
    noteCameraUserInput();
    cameraPointerHeld = true;
  }, { capture: true, passive: true });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => {
    cameraPointerHeld = false;
    noteCameraUserInput();
  }, { capture: true, passive: true }));

  cameraWrap.addEventListener('scroll', () => {
    if (!isCameraZoomed()) {
      cameraHome = null;
      return;
    }
    if (!cameraHome || isCameraUserMoving()) {
      // You moved the map (or zoomed): this is your view now.
      saveCameraHome();
      return;
    }
    cameraAutoMovedAt = performance.now();
    scheduleCameraReturn();
  }, { passive: true });
}

function scheduleCameraReturn(delay = CAMERA_RETURN_DELAY_MS) {
  window.clearTimeout(cameraReturnTimer);
  cameraReturnTimer = window.setTimeout(returnCameraHome, delay);
}

function returnCameraHome() {
  if (!cameraHome || !isCameraZoomed()) return;
  // You scrolled or clicked after the camera moved: keep what you're looking at.
  if (cameraUserInputAt > cameraAutoMovedAt || cameraPointerHeld) {
    saveCameraHome();
    return;
  }
  // Wait for the action to finish and the turn to come back to you.
  const busy = combatResolutionAnimationActive || !currentGameState || currentGameState.winner
    ? Boolean(combatResolutionAnimationActive)
    : !canInteract(currentGameState);
  if (busy) {
    scheduleCameraReturn(700);
    return;
  }
  const { left, top } = cameraHome;
  if (Math.abs(cameraWrap.scrollLeft - left) < 2 && Math.abs(cameraWrap.scrollTop - top) < 2) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  cameraWrap.scrollTo({ left, top, behavior: reduce ? 'auto' : 'smooth' });
}
