/* ---------- Pass & play: hand the device over ----------
 * In a pass-and-play game the board used to flip straight to the next fleet the moment
 * End Turn was tapped: whoever had just played saw the next player's fleet, bank and (in
 * fog or a storm) everything that player's ships can see, and nothing said whose turn it
 * was until turn 2's briefing. Now an opaque cover comes up as another person's turn
 * starts on this device and stays until they tap "Start <name>'s turn".
 * Clear weather: Settings > "Pass & play cover" can turn it off. Fog and storms: always on,
 * since the board would show the next fleet's sight. */
const handoffShell = document.createElement('div');
handoffShell.className = 'modal-shell pm-handoff';
handoffShell.setAttribute('aria-hidden', 'true');
handoffShell.innerHTML = `
  <div class="modal-card pm-handoff-card" role="dialog" aria-modal="true" aria-labelledby="pm-handoff-title" aria-describedby="pm-handoff-text">
    <span class="pm-handoff-kicker"></span>
    <div class="pm-handoff-seat" aria-hidden="true"><span class="pm-handoff-swatch"></span></div>
    <h2 id="pm-handoff-title"></h2>
    <p id="pm-handoff-text"></p>
    <ul class="pm-handoff-facts"></ul>
    <button type="button" data-handoff="go"></button>
  </div>`;
document.body.append(handoffShell);

let handoffSeat = null;
let handoffEpoch = null;
let handoffLastHumanSeat = null;
const handoffAfterQueue = [];

function isHandoffShowing() {
  return handoffShell.classList.contains('visible');
}

/** Runs `fn` once the next player has taken the device (right away when no cover is up). */
function deferUntilHandoffEnds(fn) {
  if (!isHandoffShowing()) {
    fn();
    return;
  }
  handoffAfterQueue.push(fn);
}

function isPassAndPlayState(state) {
  return Boolean(state) && isLocalMode() && getViewerPlayers(state).length > 1;
}

function needsHandoffCover(state) {
  if (isFogWeather(state)) return true;
  return premiumPrefs.handoff !== false;
}

function describeHandoffFacts(state, seat) {
  const facts = [];
  const bank = state.players?.[seat]?.bank;
  if (Number.isFinite(bank)) facts.push(`${bank} ${bank === 1 ? 'material' : 'materials'} in the bank`);
  const ships = state.units.filter((unit) => unit.owner === seat && unit.hp > 0
    && !['mine', 'iceberg', 'flag_bridge', 'dock', 'tower'].includes(unit.type)).length;
  if (ships) facts.push(`${ships} ${ships === 1 ? 'unit' : 'units'} in play`);
  if (isFogWeather(state)) facts.push(state.weatherMode === 'stormy' ? 'Storm: you only see near your own units' : 'Fog: you only see near your own units');
  return facts;
}

function showHandoff(state, seat, { resumed = false } = {}) {
  handoffSeat = seat;
  const name = getSeatName(seat);
  const fog = isFogWeather(state);
  handoffShell.style.setProperty('--pm-color', getSeatColor(seat));
  handoffShell.querySelector('.pm-handoff-kicker').textContent = `${resumed ? 'Back to the battle' : 'Pass & play'} · Turn ${state.turn || 1}`;
  handoffShell.querySelector('#pm-handoff-title').textContent = resumed ? `${getPossessiveName(name)} turn` : `Pass to ${name}`;
  handoffShell.querySelector('#pm-handoff-text').textContent = resumed
    ? `Fog is up, so the board stays covered until ${name} has the device.`
    : fog
      ? `Fog is up, so the board stays covered until ${name} has the device: nobody sees another fleet's view.`
      : `Hand the device to ${name}. The board stays covered until ${name} is ready.`;
  handoffShell.querySelector('.pm-handoff-facts').innerHTML = describeHandoffFacts(state, seat)
    .map((fact) => `<li>${escapeHtml(fact)}</li>`).join('');
  const key = handoffShell.querySelector('[data-handoff="go"]');
  key.textContent = `Start ${name}'s turn`;
  document.body.classList.add('pm-handoff-up');
  handoffShell.classList.add('visible');
  handoffShell.setAttribute('aria-hidden', 'false');
  pulseElement(handoffShell.querySelector('.pm-handoff-card'), 'pm-handoff-in', 420);
}

function hideHandoff() {
  if (!isHandoffShowing()) return;
  handoffShell.classList.remove('visible');
  handoffShell.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('pm-handoff-up');
  handoffSeat = null;
  const queued = handoffAfterQueue.splice(0);
  queued.forEach((fn) => {
    try {
      fn();
    } catch (error) {
      console.error('after handoff', error);
    }
  });
  // Auto-advance waits while the board is covered; it may move on now.
  if (currentGameState) syncAutoAdvance(currentGameState);
}

handoffShell.addEventListener('click', (event) => {
  const key = event.target instanceof Element ? event.target.closest('[data-handoff="go"]') : null;
  if (!key) return; // A tap beside the card must not uncover the board.
  hideHandoff();
});

onPremiumStateChange((before, after) => {
  if (!after) return;
  const epoch = getGameEpochKey();
  if (epoch !== handoffEpoch) {
    // A new or reopened game: whoever opened it is holding the device.
    handoffEpoch = epoch;
    handoffLastHumanSeat = getViewerPlayers(after).includes(after.activePlayer) ? after.activePlayer : null;
    hideHandoff();
    return;
  }
  if (after.winner || !isPassAndPlayState(after) || activeScenario?.tutorial) {
    hideHandoff();
    return;
  }
  const seat = after.activePlayer;
  if (!getViewerPlayers(after).includes(seat) || isCpuSeat(seat)) return;
  if (seat === handoffLastHumanSeat) return;
  handoffLastHumanSeat = seat;
  if (premiumQuiet || !needsHandoffCover(after) || document.body.dataset.screen !== 'game') return;
  showHandoff(after, seat);
});

/**
 * A saved pass & play game reopened in fog or a storm: whoever opened it may not be the
 * player whose turn it is, and the board would show that fleet's sight at once. Cover it
 * until they take the device. (Clear weather has nothing to hide: the game just opens.)
 */
function coverResumedPassAndPlay() {
  const state = currentGameState;
  if (!state || state.winner || !isPassAndPlayState(state) || activeScenario?.tutorial || !isFogWeather(state)) return;
  const seat = state.activePlayer;
  if (!getViewerPlayers(state).includes(seat) || isCpuSeat(seat)) return;
  if (premiumQuiet || document.body.dataset.screen !== 'game') return;
  handoffLastHumanSeat = seat;
  showHandoff(state, seat, { resumed: true });
}

const handoffBaseRestoreLocalGame = restoreLocalGame;
restoreLocalGame = function handoffRestoreLocalGame(roomId) {
  const started = handoffBaseRestoreLocalGame(roomId);
  if (started) coverResumedPassAndPlay();
  return started;
};

new MutationObserver(() => {
  if (document.body.dataset.screen !== 'game') hideHandoff();
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
