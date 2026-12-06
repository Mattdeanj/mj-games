/* Modal keyboard and screen-reader behaviour, shared by every `.modal-shell`
 * (rules, settings, scenarios, stack picker, custom board, welcome, end report, profile):
 * - opening moves focus into the dialog, so VoiceOver and keyboards start there;
 * - Tab / Shift+Tab stay inside the top dialog;
 * - Escape closes the top dialog the same way its Close key (or a backdrop tap) does;
 * - closing puts focus back on the key that opened it;
 * - everything behind the top dialog is `inert`, so VoiceOver's swipe and taps can't
 *   wander onto the board or the lobby (status lines and toasts stay live).
 * The dialogs keep their own open/close code; this watches their `visible` class. */
const MODAL_FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const modalOpeners = new WeakMap();
const watchedModalShells = new WeakSet();

function isModalShellOpen(shell) {
  return shell.classList.contains('visible') && shell.getClientRects().length > 0;
}

function getTopModalShell() {
  const open = [...document.querySelectorAll('.modal-shell.visible')].filter(isModalShellOpen);
  if (!open.length) return null;
  // Highest z-index wins; among equals the later one in the page paints on top.
  return open.reduce((top, shell) => {
    const z = Number.parseInt(getComputedStyle(shell).zIndex, 10) || 0;
    const topZ = Number.parseInt(getComputedStyle(top).zIndex, 10) || 0;
    return z >= topZ ? shell : top;
  });
}

function getModalDialog(shell) {
  return shell.querySelector('[role="dialog"]') || shell.querySelector('.modal-card') || shell;
}

function getModalFocusables(shell) {
  return [...getModalDialog(shell).querySelectorAll(MODAL_FOCUSABLE)]
    .filter((element) => element.getClientRects().length > 0 && !element.closest('[aria-hidden="true"]:not(.modal-shell)'));
}

function focusModalDialog(shell) {
  const dialog = getModalDialog(shell);
  if (dialog.contains(document.activeElement)) return;
  if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
  dialog.classList.add('modal-focus-target');
  try {
    dialog.focus({ preventScroll: true });
  } catch (error) {
    dialog.focus();
  }
}

function canReturnFocusTo(element) {
  return element instanceof HTMLElement && element.isConnected && element !== document.body
    && element.getClientRects().length > 0 && !element.closest('.modal-shell:not(.visible)');
}

/* Status lines and toasts announce themselves; they must keep working behind a dialog. */
const MODAL_INERT_EXEMPT = '#toast-banner, #connection-banner, #player-left-banner, [role="status"], [role="alert"], [aria-live]';
const modalInertElements = new Set();
let modalInertTop = null;

function releaseModalInert() {
  modalInertElements.forEach((element) => {
    element.inert = false;
    delete element.dataset.modalInert;
  });
  modalInertElements.clear();
}

/** Marks `element` inert, or, when it holds a live status line, its other children. */
function inertBehindModal(element) {
  if (!(element instanceof HTMLElement) || element.inert) return;
  if (['SCRIPT', 'STYLE', 'TEMPLATE', 'LINK'].includes(element.tagName)) return;
  if (element.matches(MODAL_INERT_EXEMPT)) return;
  if (element.querySelector(MODAL_INERT_EXEMPT)) {
    [...element.children].forEach(inertBehindModal);
    return;
  }
  element.inert = true;
  element.dataset.modalInert = '1';
  modalInertElements.add(element);
}

function syncModalInert() {
  const top = getTopModalShell();
  if (top === modalInertTop) return;
  modalInertTop = top;
  releaseModalInert();
  if (!top || !('inert' in HTMLElement.prototype)) return;
  // Inert every sibling of the dialog and of each of its ancestors, up to <body>.
  for (let node = top; node && node !== document.body; node = node.parentElement) {
    const parent = node.parentElement;
    if (!parent) break;
    [...parent.children].forEach((sibling) => {
      if (sibling !== node) inertBehindModal(sibling);
    });
  }
}

function handleModalShellChange(shell) {
  syncModalInert();
  const open = isModalShellOpen(shell);
  const wasOpen = shell.dataset.modalOpen === '1';
  if (open === wasOpen) return;
  shell.dataset.modalOpen = open ? '1' : '0';
  if (open) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !shell.contains(active)) modalOpeners.set(shell, active);
    // Wait a frame so content rendered right after `visible` (rules tabs, profile) is in place.
    window.requestAnimationFrame(() => {
      if (isModalShellOpen(shell)) focusModalDialog(shell);
    });
    return;
  }
  const opener = modalOpeners.get(shell);
  modalOpeners.delete(shell);
  const active = document.activeElement;
  const focusWasInside = !active || active === document.body || shell.contains(active);
  if (!focusWasInside) return;
  const next = getTopModalShell();
  if (next) {
    focusModalDialog(next);
  } else if (canReturnFocusTo(opener)) {
    try {
      opener.focus({ preventScroll: true });
    } catch (error) {
      opener.focus();
    }
  } else if (active && shell.contains(active)) {
    active.blur();
  }
}

function watchModalShell(shell) {
  if (watchedModalShells.has(shell)) return;
  watchedModalShells.add(shell);
  shell.dataset.modalOpen = isModalShellOpen(shell) ? '1' : '0';
  new MutationObserver(() => handleModalShellChange(shell))
    .observe(shell, { attributes: true, attributeFilter: ['class'] });
}

document.querySelectorAll('.modal-shell').forEach(watchModalShell);
syncModalInert();
new MutationObserver((records) => {
  records.forEach((record) => record.addedNodes.forEach((node) => {
    if (node instanceof HTMLElement && node.classList.contains('modal-shell')) watchModalShell(node);
  }));
}).observe(document.body, { childList: true });

function closeTopModal(shell) {
  const closeKey = shell.querySelector('[id^="close-"], [data-profile-close], [data-welcome="skip"]');
  if (closeKey instanceof HTMLElement && closeKey.getClientRects().length > 0) {
    closeKey.click();
  } else {
    // Every other dialog closes on a backdrop tap: a click aimed at the shell itself.
    shell.click();
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' && event.key !== 'Tab') return;
  const shell = getTopModalShell();
  if (!shell) return;
  if (event.key === 'Escape') {
    if (event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    closeTopModal(shell);
    return;
  }
  const focusables = getModalFocusables(shell);
  const dialog = getModalDialog(shell);
  if (!focusables.length) {
    event.preventDefault();
    focusModalDialog(shell);
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  const outside = !dialog.contains(active);
  if (event.shiftKey && (outside || active === first || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (outside || active === last)) {
    event.preventDefault();
    first.focus();
  }
}, true);
