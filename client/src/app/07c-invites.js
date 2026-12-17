/* ================================================================
 * Invite links: share a link that drops a friend straight into your
 * online room (?room=CODE). Logged-out visitors are asked to log in
 * first and then joined automatically.
 * ================================================================ */
const inviteButton = document.getElementById('invite-button');
const PENDING_INVITE_KEY = 'nw-pending-invite';

function getInviteUrl(roomId = currentRoomId) {
  const url = new URL(withBasePath('/') || '/', window.location.origin);
  url.searchParams.set('room', roomId);
  return url.href;
}

/** Online seats that nobody has taken yet. */
function getOpenOnlineSeats(state = currentGameState) {
  if (isLocalMode() || !state) return [];
  const seatModes = state.seatModes || gameSetupSettings.seatModes || {};
  const playerCount = Number(state.setupSettings?.localPlayerCount) ||
    new Set((state.shipyards || []).map((shipyard) => shipyard.player).filter(Boolean)).size || 2;
  return [2, 3, 4]
    .filter((player) => player <= playerCount && !(state.gauntletEnemyPlayers || []).includes(player))
    .filter((player) => (seatModes[player] || 'online') === 'online' && !currentPlayerNames?.[player]);
}

/** The room's name for the waiting card and banner, '' outside online rooms. */
function getWaitingRoomName() {
  return currentRoomId && !isLocalMode() ? normalizeRoomName(currentRoomId) : '';
}

/** A friend took a seat that was open: name them, so the host knows the wait is over. */
function noteOnlineSeatsFilled(openSeatsBefore) {
  const joined = (openSeatsBefore || []).filter((player) => currentPlayerNames?.[player]);
  if (!joined.length) return false;
  const names = joined.map((player) => `${currentPlayerNames[player]} joined as ${getTeamName(player)}`);
  showToast(`${names.join('. ')}.`);
  return true;
}

async function shareInvite() {
  if (!currentRoomId || isLocalMode()) return;
  const url = getInviteUrl();
  const text = `Join my Naval Warfare game (room ${currentRoomId}).`;
  try {
    if (navigator.share && isTouchInteraction()) {
      await navigator.share({ title: 'Naval Warfare invite', text, url });
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast('Invite link copied. Send it to a friend.');
  } catch (error) {
    askConfirm('Copy this link and send it to a friend.', { title: 'Invite link', okLabel: 'Done', field: url });
  }
}

function syncInviteButton(state = currentGameState) {
  if (!inviteButton) return;
  const online = Boolean(currentRoomId && !isLocalMode() && state && !state.winner);
  const waiting = online && getOpenOnlineSeats(state).length > 0;
  inviteButton.classList.toggle('hidden', !online);
  inviteButton.classList.toggle('invite-waiting', waiting);
  inviteButton.textContent = waiting ? 'Invite a friend' : 'Invite link';
}

inviteButton?.addEventListener('click', shareInvite);

/** Called when someone opens an invite link while logged out. */
function rememberPendingInvite() {
  const roomId = new URLSearchParams(window.location.search).get('room');
  if (!roomId || authToken) return;
  try {
    window.sessionStorage.setItem(PENDING_INVITE_KEY, roomId);
  } catch (error) {
    // Ignore: the link still works after logging in if the URL is kept.
  }
  showToast(`Log in or register to join room ${roomId}.`);
}

function consumePendingInvite() {
  let roomId = null;
  try {
    roomId = window.sessionStorage.getItem(PENDING_INVITE_KEY);
    window.sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch (error) {
    roomId = null;
  }
  if (roomId && authToken) {
    joinRoom(roomId, gameSetupSettings, false);
    return true;
  }
  return consumeRoomDeepLink();
}
