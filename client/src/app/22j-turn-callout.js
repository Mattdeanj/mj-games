/* Turn callout: a short "Now acting · Black fleet · Action phase" card when the
 * active seat changes. It watches the bank cards (the seat that turns `active`),
 * and reads the game state so it stays out of the way:
 * - never once the game has a winner (the win banner and end report speak then);
 * - never over an open dialog (it sits above them, z-index 9000), and an open
 *   dialog sends a showing callout away;
 * - on phones (portrait, or held sideways where the banner is in the right-hand
 *   rail) it sits exactly over the phase banner, never on the board. */
const turnCallout = document.createElement('div');
turnCallout.id = 'nw-turn-callout';
turnCallout.setAttribute('role', 'status');
turnCallout.setAttribute('aria-live', 'polite');
turnCallout.innerHTML =
  '<div class="nw-turn-kicker">Now acting</div>' +
  '<div class="nw-turn-title"></div>' +
  '<div class="nw-turn-sub"></div>';
document.body.appendChild(turnCallout);

const turnCalloutTitle = turnCallout.querySelector('.nw-turn-title');
const turnCalloutSub = turnCallout.querySelector('.nw-turn-sub');
const turnCalloutPhoneQuery = window.matchMedia('(max-width: 720px) and (orientation: portrait), (orientation: landscape) and (max-height: 500px)');
let turnCalloutHideTimer = null;
let turnCalloutCard = null;
// How long the callout stays up, and its fade out (06-phone.css).
const TURN_CALLOUT_MS = 1500;

/**
 * Milliseconds the callout will still cover the status panel (toasts, connection lines):
 * on phones both sit exactly over the phase banner, the callout on top. 0 otherwise.
 * Reads the page only (no bindings of this file), so a toast shown while the app is still
 * starting up can ask before this file has run.
 */
function getTurnCalloutCoverMs() {
  const callout = document.getElementById('nw-turn-callout');
  if (!callout?.classList.contains('is-showing') || !callout.classList.contains('over-banner')) return 0;
  if (!document.querySelector('.banner-stack')?.classList.contains('over-phase')) return 0;
  const fadeMs = 280;
  return Math.max(0, (Number(callout.dataset.hideAt) || 0) - Date.now()) + fadeMs;
}

function isTurnCalloutGameVisible() {
  return Boolean(document.getElementById('game-screen')?.classList.contains('visible'));
}

/** True when a callout would be wrong or in the way right now. */
function shouldHoldTurnCallout() {
  return !isTurnCalloutGameVisible() || Boolean(currentGameState?.winner) || Boolean(getTopModalShell())
    // Phones with a unit selected: the banner it stands in for is folded away and the
    // board has the top of the screen (18d-battle-dock.js).
    || document.body.classList.contains('battle-dock');
}

function getTurnCalloutPhase(card) {
  return card.closest('.bank-slot')?.querySelector('.phase-chip.current')?.textContent?.trim() || '';
}

// Where an element sits once its own entrance animation settles (offsets ignore transforms).
function getTurnCalloutLayoutBox(element) {
  let top = 0;
  let left = 0;
  for (let node = element; node; node = node.offsetParent) {
    top += node.offsetTop;
    left += node.offsetLeft;
  }
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    top -= node.scrollTop;
    left -= node.scrollLeft;
  }
  top -= window.scrollY;
  left -= window.scrollX;
  return { top, left, width: element.offsetWidth, height: element.offsetHeight };
}

// Phones: sit exactly over the phase banner, so the callout briefly
// stands in for it and never lands on the board or the turn card.
function placeTurnCallout() {
  const banner = document.getElementById('pm-phase-banner');
  const rect = turnCalloutPhoneQuery.matches && banner && !banner.classList.contains('hidden') ? getTurnCalloutLayoutBox(banner) : null;
  const over = Boolean(rect && rect.height > 0);
  turnCallout.classList.toggle('over-banner', over);
  turnCallout.style.top = over ? `${Math.round(rect.top)}px` : '';
  turnCallout.style.left = over ? `${Math.round(rect.left + rect.width / 2)}px` : '';
  turnCallout.style.width = over ? `${Math.round(rect.width)}px` : '';
  turnCallout.style.minHeight = over ? `${Math.round(rect.height)}px` : '';
}

function isTurnCalloutOverCoach() {
  const coach = document.querySelector('.tutorial-coach:not(.hidden)');
  if (!coach) return false;
  const a = coach.getBoundingClientRect();
  const b = turnCallout.classList.contains('over-banner')
    ? { top: Number.parseFloat(turnCallout.style.top) || 0, height: Number.parseFloat(turnCallout.style.minHeight) || 0 }
    : turnCallout.getBoundingClientRect();
  const left = turnCallout.classList.contains('over-banner')
    ? (Number.parseFloat(turnCallout.style.left) || 0) - (Number.parseFloat(turnCallout.style.width) || 0) / 2
    : b.left;
  const width = turnCallout.classList.contains('over-banner') ? Number.parseFloat(turnCallout.style.width) || 0 : b.width;
  return a.width > 0 && a.height > 0 && a.left < left + width && left < a.right && a.top < b.top + b.height && b.top < a.bottom;
}

function hideTurnCallout() {
  clearTimeout(turnCalloutHideTimer);
  delete turnCallout.dataset.hideAt;
  turnCallout.classList.remove('is-showing');
  document.body.classList.remove('turn-callout-over-banner');
  turnCalloutCard = null;
}

function showTurnCallout(card) {
  if (shouldHoldTurnCallout() || !card.classList.contains('active') || isTurnReplayBusy()) return;
  // An online seat nobody has taken: the phase banner says the room is waiting for a friend
  // ("Open seat fleet · Action phase" read as if someone were playing it).
  if (card.classList.contains('seat-open')) return;
  const name = (card.querySelector('strong')?.textContent || 'Fleet').replace(/\s*Bank$/, '').trim();
  const phase = getTurnCalloutPhase(card);
  turnCalloutTitle.textContent = `${name} fleet`;
  turnCalloutSub.textContent = phase ? `${phase} phase` : '';
  placeTurnCallout();
  // The guided game's coach card (or a mission briefing) already says whose move it is
  // and sits in the same slot: don't stack the callout on top of it.
  if (isTurnCalloutOverCoach()) return;
  turnCallout.classList.add('is-showing');
  // Over the phase banner the callout fades in over the banner and any toast sitting on it:
  // for a moment all three read through each other ("BLACK · TURN 1" / "New battle: ..." /
  // "Black fleet"). They step back while it is up (06-phone.css) and return as it goes.
  document.body.classList.toggle('turn-callout-over-banner', turnCallout.classList.contains('over-banner'));
  turnCalloutCard = card;
  clearTimeout(turnCalloutHideTimer);
  turnCallout.dataset.hideAt = String(Date.now() + TURN_CALLOUT_MS);
  turnCalloutHideTimer = setTimeout(hideTurnCallout, TURN_CALLOUT_MS);
  // A toast already up (the new battle's name, a hit) waits out the callout instead of
  // spending its reading time under it.
  deferToastBy(getTurnCalloutCoverMs());
}

// While the callout is up: the game ended or a dialog opened, so let it go now;
// or the player moved on (ended the phase), so keep its phase line true and let it go early.
function syncTurnCallout() {
  if (!turnCalloutCard) return;
  if (shouldHoldTurnCallout()) {
    hideTurnCallout();
    return;
  }
  const phase = getTurnCalloutPhase(turnCalloutCard);
  const text = phase ? `${phase} phase` : '';
  if (turnCalloutSub.textContent === text) return;
  turnCalloutSub.textContent = text;
  hideTurnCallout();
}

const turnCalloutCards = Array.from(document.querySelectorAll('.bank-card'));
const turnCalloutWasActive = new Map(turnCalloutCards.map((card) => [card, card.classList.contains('active')]));
const turnCalloutObserver = new MutationObserver(() => {
  syncTurnCallout();
  turnCalloutCards.forEach((card) => {
    const isActive = card.classList.contains('active');
    if (isActive && !turnCalloutWasActive.get(card)) setTimeout(() => showTurnCallout(card), 0);
    turnCalloutWasActive.set(card, isActive);
  });
});
document.querySelectorAll('.bank-slot .phase-chip').forEach((chip) => turnCalloutObserver.observe(chip, { attributes: true, attributeFilter: ['class'] }));
turnCalloutCards.forEach((card) => turnCalloutObserver.observe(card, { attributes: true, attributeFilter: ['class'] }));

// A dialog opening (rules, log, end report…) sends the callout away at once.
const turnCalloutModalObserver = new MutationObserver(syncTurnCallout);
function watchTurnCalloutModal(shell) {
  turnCalloutModalObserver.observe(shell, { attributes: true, attributeFilter: ['class'] });
}
document.querySelectorAll('.modal-shell').forEach(watchTurnCalloutModal);
// So does selecting a unit on a phone (the battle dock folds the banner away).
new MutationObserver(syncTurnCallout).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// So does the win banner, which shows as soon as the game has a winner.
if (winnerBox) watchTurnCalloutModal(winnerBox);
new MutationObserver((records) => {
  records.forEach((record) => record.addedNodes.forEach((node) => {
    if (node instanceof HTMLElement && node.classList.contains('modal-shell')) watchTurnCalloutModal(node);
  }));
}).observe(document.body, { childList: true });
