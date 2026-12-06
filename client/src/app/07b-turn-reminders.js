/* ================================================================
 * Turn reminders: Web Push notifications when it's your turn in an online
 * game you aren't looking at, plus a tab-title alert while the tab is in the
 * background. The server decides when to push (see server/push.ts).
 * ================================================================ */
const turnReminderButtons = [...document.querySelectorAll('[data-turn-reminders]')];
const BASE_DOCUMENT_TITLE = document.title;
let turnReminderRegistration = null;

function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function isIosBrowserTab() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

function urlBase64ToUint8Array(value) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const raw = window.atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function getTurnReminderRegistration() {
  if (turnReminderRegistration) return turnReminderRegistration;
  const registration = await navigator.serviceWorker.register(withBasePath('/client/sw.js'), { scope: withBasePath('/client/') });
  // `navigator.serviceWorker.ready` only resolves for workers that control this page,
  // and this one is scoped to /client/, so wait for activation directly.
  const worker = registration.installing || registration.waiting || registration.active;
  if (worker && worker.state !== 'activated') {
    await new Promise((resolve) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve();
      });
      window.setTimeout(resolve, 4000);
    });
  }
  turnReminderRegistration = registration;
  return registration;
}

async function getCurrentPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration(withBasePath('/client/'));
    return registration ? await registration.pushManager.getSubscription() : null;
  } catch (error) {
    return null;
  }
}

async function refreshTurnReminderButtons() {
  if (!turnReminderButtons.length) return;
  let label = 'Turn reminders: Off';
  let disabled = false;
  let title = 'Get a notification when it is your turn in an online game.';
  if (!authToken) {
    label = 'Turn reminders (log in first)';
    disabled = true;
  } else if (isIosBrowserTab()) {
    label = 'Turn reminders: add to Home Screen first';
    title = 'On iPhone and iPad, notifications work once the game is added to your Home Screen (Share → Add to Home Screen).';
  } else if (!isPushSupported()) {
    // Left tappable so a tap can say why (a dimmed key that does nothing explains nothing).
    label = 'Turn reminders unavailable here';
    title = 'This browser cannot show notifications.';
  } else if (Notification.permission === 'denied') {
    label = 'Turn reminders blocked in browser settings';
    title = 'Notifications are blocked for this site in your browser settings.';
  } else if (await getCurrentPushSubscription()) {
    label = 'Turn reminders: On';
  }
  turnReminderButtons.forEach((button) => {
    button.textContent = label;
    button.disabled = disabled;
    button.title = title;
    button.setAttribute('aria-pressed', String(label.endsWith('On')));
  });
}

async function toggleTurnReminders() {
  if (isIosBrowserTab()) {
    showToast('On iPhone/iPad: tap Share → Add to Home Screen, open the game from there, then turn reminders on.');
    return;
  }
  if (!authToken) return;
  if (!isPushSupported()) {
    showToast('This browser can\'t show notifications, so turn reminders can\'t work here. Try Chrome, Edge or Firefox, or Safari from the Home Screen on iPhone.');
    return;
  }
  if (Notification.permission === 'denied') {
    showToast('Notifications are blocked for this site. Allow them in your browser\'s site settings, then tap Reminders again.');
    return;
  }
  try {
    const existing = await getCurrentPushSubscription();
    if (existing) {
      await fetchJson(withBasePath('/push/unsubscribe'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: existing.endpoint }),
      }).catch(() => undefined);
      await existing.unsubscribe();
      showToast('Turn reminders off.');
    } else {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast('Notifications were not allowed, so reminders stay off.');
      } else {
        const { publicKey } = await fetchJson(withBasePath('/push/public-key'));
        const registration = await getTurnReminderRegistration();
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
        await fetchJson(withBasePath('/push/subscribe'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        });
        showToast('Turn reminders on. You will be notified when your fleet is up.');
      }
    }
  } catch (error) {
    showToast('Could not change turn reminders on this device.');
  }
  refreshTurnReminderButtons();
}

turnReminderButtons.forEach((button) => button.addEventListener('click', toggleTurnReminders));

/** Background tab: put the turn in the title so it shows in the tab strip. */
let turnTitleAlertActive = false;
function updateTurnTitleAlert(state) {
  const myTurn = Boolean(state && !isLocalMode() && !state.winner && canInteract(state));
  if (myTurn && document.hidden && !turnTitleAlertActive) {
    turnTitleAlertActive = true;
    document.title = '▶ Your turn · Naval Warfare';
  } else if (!myTurn && turnTitleAlertActive) {
    turnTitleAlertActive = false;
    document.title = BASE_DOCUMENT_TITLE;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && turnTitleAlertActive) {
    turnTitleAlertActive = false;
    document.title = BASE_DOCUMENT_TITLE;
  }
});

/** Opening a reminder lands in that room (?room=CODE), once logged in. */
function consumeRoomDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get('room');
  if (!roomId || !authToken) return false;
  params.delete('room');
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  joinRoom(roomId, gameSetupSettings, false);
  return true;
}

navigator.serviceWorker?.addEventListener('message', (event) => {
  if (event.data?.type !== 'open-room' || !event.data.url) return;
  const url = new URL(event.data.url);
  const roomId = url.searchParams.get('room');
  if (roomId && authToken && currentRoomId !== roomId) {
    joinRoom(roomId, gameSetupSettings, false);
  }
});
