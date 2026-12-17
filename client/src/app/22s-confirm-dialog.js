/* In-page confirm dialog. Browser dialogs (window.confirm / prompt) don't show inside
 * the claude.ai offline copy (it reports "asked you a question that can't be shown")
 * and look out of place in a home-screen app, so the game asks with its own dialog.
 * askConfirm(message, options) resolves true (OK key) or false (Cancel, backdrop, Escape).
 * The shared modal code (22i-modal-focus.js) handles focus, Tab and Escape. */
let confirmDialogShell = null;
let confirmDialogResolve = null;

function getConfirmDialogShell() {
  if (confirmDialogShell?.isConnected) return confirmDialogShell;
  const shell = document.createElement('div');
  shell.id = 'confirm-dialog-modal';
  shell.className = 'modal-shell confirm-dialog-shell';
  shell.setAttribute('aria-hidden', 'true');
  shell.innerHTML = `
    <div class="modal-card confirm-dialog-card" role="alertdialog" aria-modal="true"
         aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message">
      <h2 id="confirm-dialog-title"></h2>
      <p id="confirm-dialog-message" class="confirm-dialog-message"></p>
      <input id="confirm-dialog-field" class="confirm-dialog-field" type="text" readonly hidden>
      <div class="confirm-dialog-keys">
        <button id="close-confirm-dialog" class="secondary-button" type="button">Cancel</button>
        <button id="confirm-dialog-ok" class="confirm-dialog-ok" type="button">OK</button>
      </div>
    </div>`;
  shell.addEventListener('click', (event) => {
    if (event.target === shell) settleConfirmDialog(false);
  });
  shell.querySelector('#close-confirm-dialog').addEventListener('click', () => settleConfirmDialog(false));
  shell.querySelector('#confirm-dialog-ok').addEventListener('click', () => settleConfirmDialog(true));
  document.body.appendChild(shell);
  confirmDialogShell = shell;
  return shell;
}

function settleConfirmDialog(answer) {
  const shell = confirmDialogShell;
  if (shell) {
    shell.classList.remove('visible');
    shell.setAttribute('aria-hidden', 'true');
  }
  const resolve = confirmDialogResolve;
  confirmDialogResolve = null;
  if (resolve) resolve(answer);
}

/**
 * @param {string} message
 * @param {{title?: string, okLabel?: string, cancelLabel?: string, danger?: boolean, field?: string}} [options]
 *   `field` shows a read-only, pre-selected text box (for a link to copy) and hides Cancel.
 * @returns {Promise<boolean>}
 */
function askConfirm(message, options = {}) {
  // A second question replaces an unanswered first one (which counts as Cancel).
  if (confirmDialogResolve) settleConfirmDialog(false);
  const shell = getConfirmDialogShell();
  shell.querySelector('#confirm-dialog-title').textContent = options.title || 'Are you sure?';
  shell.querySelector('#confirm-dialog-message').textContent = message || '';
  const field = shell.querySelector('#confirm-dialog-field');
  const cancel = shell.querySelector('#close-confirm-dialog');
  const ok = shell.querySelector('#confirm-dialog-ok');
  field.hidden = options.field == null;
  field.value = options.field ?? '';
  cancel.hidden = options.field != null;
  cancel.textContent = options.cancelLabel || 'Cancel';
  ok.textContent = options.okLabel || 'OK';
  ok.classList.toggle('confirm-dialog-danger', Boolean(options.danger));
  shell.classList.add('visible');
  shell.setAttribute('aria-hidden', 'false');
  window.requestAnimationFrame(() => {
    if (!shell.classList.contains('visible')) return;
    const target = options.field != null ? field : ok;
    try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
    if (options.field != null) field.select();
  });
  return new Promise((resolve) => { confirmDialogResolve = resolve; });
}

function askEndGame(roomId) {
  return askConfirm(`End game ${roomId || 'this game'} and remove it from Your Games? This can't be undone.`, {
    title: 'End this game?',
    okLabel: 'End game',
    cancelLabel: 'Keep it',
    danger: true,
  });
}
