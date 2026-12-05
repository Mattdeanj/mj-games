/* ================================================================
 * Room join status: between tapping Join / Open Room / Resume and the
 * board appearing, the lobby says what is happening ("Joining HARBOR ·
 * Connecting to the game server…"), keeps a second tap from opening a
 * second room, offers Cancel, and turns a refusal ("Room not found")
 * into a clear message instead of a half-joined lobby.
 * The card is #share-room-box; joinRoom and the socket handlers in
 * 07-session-and-lobby.js call the note* functions below.
 * ================================================================ */

const roomJoinTitleText = document.getElementById('room-join-title-text');
const roomJoinDetail = document.getElementById('room-join-detail');
const roomJoinCancelButton = document.getElementById('room-join-cancel');
const ROOM_JOIN_SLOW_MS = 12000;

/** { roomName, creating, phase: 'connecting' | 'waiting' | 'unreachable' | 'slow', timer } */
// `var`, not `let`: resetGameSessionState (an earlier file) may run before this line has.
var roomJoin = null;

function isRoomJoinActive() {
  return Boolean(roomJoin);
}

function renderRoomJoinCard() {
  if (!roomJoinTitleText) return;
  const box = shareRoomBox;
  if (!roomJoin) {
    box.removeAttribute('data-phase');
    box.removeAttribute('aria-busy');
    roomJoinTitleText.textContent = 'Share this name';
    roomJoinDetail.textContent = '';
    roomJoinCancelButton.hidden = true;
    return;
  }
  const { roomName, creating, phase } = roomJoin;
  box.dataset.phase = phase;
  box.setAttribute('aria-busy', 'true');
  roomJoinTitleText.textContent = creating ? 'Opening a new room' : 'Joining room';
  shareRoomCode.textContent = creating ? '' : roomName;
  const offline = !navigator.onLine;
  roomJoinDetail.textContent = {
    connecting: 'Connecting to the game server…',
    waiting: creating ? 'Setting up the board…' : 'Taking your seat…',
    unreachable: offline
      ? "You're offline. Joins as soon as you're back."
      : "Can't reach the game server. Retrying…",
    slow: 'Still trying. The server is slow to answer; keep waiting or cancel.',
  }[phase] || '';
  roomJoinCancelButton.hidden = false;
}

function setRoomJoinPhase(phase) {
  if (!roomJoin) return;
  roomJoin.phase = phase;
  renderRoomJoinCard();
}

/** joinRoom asked for a room; `roomName` is empty when a new room is being opened. */
function noteRoomJoinStarted(roomName) {
  window.clearTimeout(roomJoin?.timer);
  roomJoin = { roomName: roomName || '', creating: !roomName, phase: 'connecting', timer: null };
  roomJoin.timer = window.setTimeout(() => {
    if (roomJoin && roomJoin.phase !== 'unreachable') setRoomJoinPhase('slow');
  }, ROOM_JOIN_SLOW_MS);
  syncRoomLabels();
  renderRoomJoinCard();
  revealRoomJoinCard();
}

/** The join request reached the server. */
function noteRoomJoinSent() {
  if (roomJoin && roomJoin.phase !== 'slow') setRoomJoinPhase('waiting');
}

/** True when the lost connection belongs to a join in progress (the card says so). */
function noteRoomJoinUnreachable() {
  if (!roomJoin) return false;
  setRoomJoinPhase('unreachable');
  return true;
}

function clearRoomJoinStatus() {
  if (!roomJoin) return;
  window.clearTimeout(roomJoin.timer);
  roomJoin = null;
  renderRoomJoinCard();
}

/** room_ready: the board takes over. */
function noteRoomJoinSettled() {
  clearRoomJoinStatus();
}

/** game_error while joining: back to a clean lobby, and say why. Returns true if handled. */
function noteRoomJoinFailed(message) {
  if (!roomJoin || document.body.dataset.screen === 'game') return false;
  const { roomName, creating } = roomJoin;
  const reason = String(message || 'The server turned the request down').trim().replace(/[.!]?$/, '.');
  leaveRoomJoin();
  showToast(creating ? `Couldn't open a room. ${reason}` : `Couldn't join ${roomName}. ${reason}`);
  return true;
}

/** Drop the half-made session: no socket, no room, local play as before. */
function leaveRoomJoin() {
  clearRoomJoinStatus();
  resetGameSessionState();
  setGameMode(null);
  syncRoomLabels();
}

/** Tapped from far down the lobby (Open Rooms, the sticky Open Room key): bring the card into view. */
function revealRoomJoinCard() {
  if (document.body.dataset.screen !== 'lobby' || shareRoomBox.style.display === 'none') return;
  const rect = shareRoomBox.getBoundingClientRect();
  const viewHeight = window.innerHeight || document.documentElement.clientHeight;
  if (rect.top >= 60 && rect.bottom <= viewHeight - 90) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  shareRoomBox.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
}

roomJoinCancelButton?.addEventListener('click', () => {
  leaveRoomJoin();
  loadOpenRooms();
});

window.addEventListener('online', () => {
  if (roomJoin?.phase === 'unreachable') renderRoomJoinCard();
});
window.addEventListener('offline', () => {
  if (roomJoin) setRoomJoinPhase('unreachable');
});
