/* ================================================================
 * Lobby layout: mode and map carousels with real art, compact
 * segmented choices, a one-tap opponent picker, and a start bar that
 * always shows what you're about to play. The original inputs stay in
 * place (and keep their listeners); this only rearranges and dresses them.
 * ================================================================ */

const lobbyCard = document.querySelector('#lobby-screen .lobby-settings-card');
const lobbyChoiceBlock = lobbyCard?.querySelector('.settings-choice-block');

/* ---------- Art on the mode and map cards ---------- */
function decorateLobbyCards() {
  document.querySelectorAll('input[name="objective-mode"], input[name="board-layout-mode"]').forEach((input) => {
    const label = input.closest('.layout-option');
    if (!label) return;
    const isMap = input.name === 'board-layout-mode';
    label.querySelector('.pm-mode-art')?.remove();
    label.classList.add('pm-mode-card');
    const art = isMap ? createMapPreview(input.value) : document.createRange().createContextualFragment(getModeArt(input.value));
    label.prepend(art);
    const info = isMap ? MAP_INFO[input.value] : MODE_INFO[input.value];
    const strong = label.querySelector('.layout-option-copy strong');
    if (strong && info?.tag && !label.querySelector('.pm-mode-tag')) strong.insertAdjacentHTML('afterend', `<em class="pm-mode-tag">${info.tag}</em>`);
    if (!label.querySelector('.pm-check')) label.insertAdjacentHTML('beforeend', '<span class="pm-check" aria-hidden="true">✓</span>');
    label.closest('.layout-option-list')?.classList.add('pm-mode-grid', 'pm-carousel');
  });
  // Sub-choices (island density) sit under the cards rather than inside the grid.
  document.querySelectorAll('.layout-option-list.pm-mode-grid').forEach((grid) => {
    let anchor = grid;
    Array.from(grid.children).filter((child) => child.classList.contains('layout-option-list')).forEach((sub) => {
      sub.classList.add('pm-sub-options');
      anchor.after(sub);
      anchor = sub;
    });
  });
}

/* ---------- Segmented choices ----------
 * Short option lists (weather, density, fleets, skill, teams) become a row of
 * pills; the chosen option's description shows underneath. */
function makeSegmented(list) {
  if (!list || list.classList.contains('pm-seg')) return;
  list.classList.add('pm-seg');
  const hint = document.createElement('p');
  hint.className = 'pm-seg-hint';
  list.after(hint);
  list.addEventListener('change', () => syncSegmentedHint(list));
  syncSegmentedHint(list);
}

function syncSegmentedHint(list) {
  const hint = list.nextElementSibling;
  if (!hint?.classList.contains('pm-seg-hint')) return;
  const chosen = list.querySelector('input[type="radio"]:checked');
  hint.textContent = chosen?.closest('.layout-option')?.querySelector('small')?.textContent || '';
}

function getListAfterDivider(title) {
  const divider = Array.from(lobbyCard?.querySelectorAll('.settings-choice-divider') || [])
    .find((element) => element.querySelector('strong')?.textContent.trim() === title);
  let next = divider?.nextElementSibling;
  while (next && !next.classList.contains('layout-option-list')) next = next.nextElementSibling;
  return { divider, list: next };
}

/* ---------- Opponent picker ---------- */
const OPPONENT_CHOICES = [
  { id: 'cpu', label: 'Computer', icon: '🤖', hint: 'Every other fleet is played by the computer.' },
  { id: 'host', label: 'Pass & play', icon: '📱', hint: 'Take turns on this device with friends.' },
  { id: 'online', label: 'Online', icon: '🌐', hint: 'Friends join from their own devices with the room name.' },
];
const opponentPicker = document.createElement('div');
opponentPicker.className = 'pm-opponents';
opponentPicker.innerHTML = `
  <div class="settings-choice-divider"><strong>Opponents</strong><span>Who you're playing against.</span></div>
  <div class="pm-opponent-row" role="radiogroup" aria-label="Opponents">
    ${OPPONENT_CHOICES.map((choice) => `<button type="button" role="radio" data-opponent="${choice.id}"><span>${choice.icon}</span>${choice.label}</button>`).join('')}
  </div>
  <p class="pm-seg-hint pm-opponent-hint"></p>`;

function getOtherSeatSelects() {
  return onlineSeatModeSelects.filter((select) => Number(select.dataset.seatModeSelect) > 1 && !select.disabled);
}

function getOpponentChoice() {
  const modes = getOtherSeatSelects().map((select) => select.value);
  if (!modes.length) return null;
  return modes.every((mode) => mode === modes[0]) ? modes[0] : 'mixed';
}

function getAllOtherSeatSelects() {
  return onlineSeatModeSelects.filter((select) => Number(select.dataset.seatModeSelect) > 1);
}

/* Every seat beyond the first, hidden ones too, so adding a fleet later keeps the choice. */
function setOpponentChoice(mode) {
  getAllOtherSeatSelects().forEach((select) => {
    if (select.value === mode) return;
    select.value = mode;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

opponentPicker.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('[data-opponent]') : null;
  if (!button || button.disabled) return;
  setOpponentChoice(button.dataset.opponent);
});

function syncOpponentPicker() {
  const current = getOpponentChoice();
  const signedIn = Boolean(authToken);
  opponentPicker.querySelectorAll('[data-opponent]').forEach((button) => {
    const on = button.dataset.opponent === current;
    button.classList.toggle('active', on);
    button.setAttribute('aria-checked', String(on));
    if (button.dataset.opponent === 'online') {
      button.disabled = !signedIn;
      button.title = signedIn ? '' : 'Sign in to play online';
    }
  });
  const hint = opponentPicker.querySelector('.pm-opponent-hint');
  const choice = OPPONENT_CHOICES.find((entry) => entry.id === current);
  hint.textContent = current === 'mixed'
    ? 'A mix of players: see Seats below.'
    : (choice?.hint || '') + (!signedIn && current !== 'online' ? ' Sign in to play online.' : '');
}

/* ---------- Seats tuck away ---------- */
function wrapSeatsInDetails() {
  const { divider, list } = getListAfterDivider('Seats & starting materials');
  if (!divider || !list || divider.closest('details')) return;
  const details = document.createElement('details');
  details.className = 'pm-seats';
  const summary = document.createElement('summary');
  summary.innerHTML = '<span>Seats &amp; starting materials</span><small>Who plays each fleet, handicaps</small>';
  divider.before(details);
  details.append(summary, list);
  divider.remove();
}

/* ---------- Start bar ---------- */
const startBar = document.createElement('div');
startBar.className = 'pm-start-bar';
startBar.innerHTML = '<div class="pm-start-summary"><strong></strong><span></span></div>';

function getChosenLabel(name) {
  const input = document.querySelector(`input[name="${name}"]:checked`);
  return input?.closest('.layout-option')?.querySelector('.layout-option-copy strong')?.textContent.trim() || '';
}

/** "level 3", or "levels 2 · 5 · 5" when the computer fleets differ. */
function getCpuLevelSummary() {
  const seatModes = getEffectiveLocalSeatModes(gameSetupSettings);
  const levels = getLocalPlayerNumbers(gameSetupSettings)
    .filter((seat) => seatModes[seat] === 'cpu')
    .map((seat) => getCpuLevelForSeat(gameSetupSettings, seat));
  if (!levels.length) return 'level 2';
  return levels.every((level) => level === levels[0]) ? `level ${levels[0]}` : `levels ${levels.join(' · ')}`;
}

function syncStartBar() {
  const mode = getChosenLabel('objective-mode');
  const map = gameSetupSettings.objectiveMode === 'harbor_town' ? 'Harbor Town map' : getChosenLabel('board-layout-mode');
  const fleets = getNormalizedLocalPlayerCount(gameSetupSettings);
  const opponents = getOpponentChoice();
  const seatModes = getEffectiveLocalSeatModes(gameSetupSettings);
  const hasCpuSeat = getLocalPlayerNumbers(gameSetupSettings).some((seat) => seatModes[seat] === 'cpu');
  const who = opponents === 'cpu'
    ? `vs Computer (${getCpuLevelSummary()})`
    : opponents === 'host' ? 'Pass & play' : opponents === 'online' ? 'Online' : `Mixed seats${hasCpuSeat ? ` (CPU ${getCpuLevelSummary()})` : ''}`;
  const weather = getChosenLabel('weather-mode');
  startBar.querySelector('strong').textContent = mode;
  startBar.querySelector('span').textContent = `${map} · ${fleets} fleets · ${who}${weather && weather !== 'Clear' ? ` · ${weather}` : ''}`;
}

/* ---------- Layout ---------- */
function arrangeLobby() {
  if (!lobbyCard || !lobbyChoiceBlock || lobbyCard.dataset.arranged) return;
  lobbyCard.dataset.arranged = '1';
  decorateLobbyCards();
  // The panel heading already says "New battle".
  lobbyCard.querySelector(':scope > div > .section-label')?.parentElement.classList.add('pm-setup-label');

  // Fleets, opponents, then skill and teams; weather last.
  const fleets = getListAfterDivider('Fleets');
  const weather = getListAfterDivider('Weather');
  const skill = getListAfterDivider('Computer skill');
  const teams = getListAfterDivider('Teams');
  wrapSeatsInDetails();
  const seats = lobbyChoiceBlock.querySelector('details.pm-seats');

  const players = document.createElement('section');
  players.className = 'pm-lobby-section';
  if (fleets.divider) players.append(opponentPicker, fleets.divider, fleets.list);
  if (skill.divider) players.append(skill.divider, skill.list);
  if (teams.divider) players.append(teams.divider, teams.list);
  if (seats) players.append(seats);
  const conditions = document.createElement('section');
  conditions.className = 'pm-lobby-section';
  if (weather.divider) conditions.append(weather.divider, weather.list);
  lobbyChoiceBlock.append(players, conditions);

  [fleets.list, weather.list, teams.list, randomDensityControls, arcticDensityControls].forEach(makeSegmented);
  // Computer skill: one row of five keys per computer fleet.
  skill.list?.querySelectorAll('.cpu-level-row > .layout-option-list').forEach(makeSegmented);
  teams.divider?.classList.add('pm-teams-divider');
  skill.divider?.classList.add('pm-skill-divider');

  // The start button lives in a bar that sticks to the bottom of the screen.
  const startButton = document.getElementById('start-game-button');
  if (startButton) {
    startButton.before(startBar);
    startBar.append(startButton);
  }
}

/* ---------- Header: profile, quick links, sign-in ---------- */
/* Header buttons are small tiles: an icon, a one-word label, and a state when there is one. */
function makeTile(button, icon, label, state = '') {
  button.classList.add('pm-tile');
  button.innerHTML = `<span class="pm-tile-icon" aria-hidden="true">${icon}</span><span class="pm-tile-label">${label}</span>${state ? `<small class="pm-tile-state">${state}</small>` : ''}`;
}

/* The Training tile also carries the campaign: "Start here" before the first
 * mission, then chapters done ("2 / 6"), then "Won" (07a-scenarios.js). */
function refreshMissionsTile() {
  const tile = document.querySelector('#lobby-screen .pm-missions-tile');
  if (!tile) return;
  const done = getScenarioProgress();
  const total = CAMPAIGN_MISSIONS.length;
  const completed = CAMPAIGN_MISSIONS.filter((mission) => done.has(mission.id)).length;
  let state = `${completed} / ${total}`;
  let spoken = `Training and campaign: ${completed} of ${total} missions complete`;
  if (!completed && !done.has(TUTORIAL_MISSION.id)) {
    state = 'Start here';
    spoken = 'Training and campaign: start with the guided first battle';
  } else if (completed === total) {
    state = 'Won';
    spoken = 'Training and campaign: campaign won';
  }
  makeTile(tile, '🎯', 'Training', state);
  tile.setAttribute('aria-label', spoken);
  tile.classList.toggle('pm-tile-on', completed === total);
}

function arrangeLobbyHeader() {
  const row = document.querySelector('#lobby-screen .lobby-panel .button-row');
  if (!row || row.dataset.arranged) return;
  row.dataset.arranged = '1';
  row.classList.add('pm-lobby-actions');
  const training = row.querySelector('[data-open-scenarios]');
  if (training) training.classList.add('pm-missions-tile');
  refreshMissionsTile();
  const rules = document.createElement('button');
  rules.type = 'button';
  rules.className = 'secondary-button';
  makeTile(rules, '📖', 'How to play');
  rules.addEventListener('click', () => openRulesModal());
  training?.after(rules);
  // Sign-out moves to a quiet link at the bottom of the panel.
  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) {
    logoutButton.classList.add('pm-signout');
    lobbyCard?.parentElement?.append(logoutButton);
  }
}

function syncLobbyHeader() {
  const signedIn = Boolean(authToken);
  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) logoutButton.textContent = signedIn ? `Sign out${authUsername ? ` (${authUsername})` : ''}` : 'Sign in to play online';
  document.querySelectorAll('[data-turn-reminders]').forEach((button) => {
    button.hidden = !signedIn;
  });
  document.body.classList.toggle('pm-signed-out', !signedIn);
}

/* ---------- Keep it all in step with the form ---------- */
function syncLobbyExtras() {
  syncOpponentPicker();
  document.querySelectorAll('.pm-seg').forEach(syncSegmentedHint);
  // Teams only matter with 3+ fleets; skill only with a computer seat.
  const teamsShown = getNormalizedLocalPlayerCount(gameSetupSettings) > 2;
  document.querySelector('.pm-teams-divider')?.classList.toggle('hidden', !teamsShown);
  const teamsHint = localTeamModeControls?.nextElementSibling;
  if (teamsHint?.classList.contains('pm-seg-hint')) teamsHint.classList.toggle('hidden', !teamsShown);
  const hasCpu = getLocalPlayerNumbers(gameSetupSettings).some((player) => getEffectiveLocalSeatModes(gameSetupSettings)[player] === 'cpu');
  const skillDivider = document.querySelector('.pm-skill-divider');
  skillDivider?.classList.toggle('hidden', !hasCpu);
  const skillList = skillDivider?.nextElementSibling;
  skillList?.classList.toggle('hidden', !hasCpu);
  [randomDensityControls, arcticDensityControls].forEach((list) => {
    const hint = list?.nextElementSibling;
    if (hint?.classList.contains('pm-seg-hint')) hint.style.display = list.style.display === 'none' ? 'none' : '';
  });
  refreshMapPreviews();
  syncStartBar();
  syncLobbyHeader();
}

const syncLobbySettingsFormBeforeLobby = syncLobbySettingsForm;
syncLobbySettingsForm = function syncLobbySettingsFormWithLayout() {
  const result = syncLobbySettingsFormBeforeLobby();
  try {
    syncLobbyExtras();
  } catch (error) {
    console.error('lobby extras', error);
  }
  return result;
};

/* Signed out, an "online" seat can't start: default those seats to the computer. */
function settleSignedOutSeats() {
  if (authToken) return;
  if (getAllOtherSeatSelects().some((select) => select.value === 'online')) {
    getAllOtherSeatSelects().forEach((select) => {
      if (select.value !== 'online') return;
      select.value = 'cpu';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
}

/* Scroll the chosen card into view in each carousel. */
function revealChosenCards() {
  document.querySelectorAll('.pm-carousel').forEach((list) => {
    const chosen = list.querySelector('input:checked')?.closest('.layout-option');
    if (!chosen || list.scrollWidth <= list.clientWidth + 4) return;
    const inset = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    list.scrollLeft += chosen.getBoundingClientRect().left - list.getBoundingClientRect().left - inset;
    syncCarouselDots(list);
  });
}

/* ---------- Taps that land while a row is still gliding ----------
 * On a phone, a tap during the swipe's glide or snap only stops the scroll, so
 * the card wasn't picked. Treat any short, still touch on a card as a pick. */
function enableInstantCardTaps(list) {
  if (!list || list.dataset.instantTaps) return;
  list.dataset.instantTaps = '1';
  // A tap while the row is still gliding or snapping only stops the scroll in
  // the browser; it never becomes a click. Pick the card under the finger
  // ourselves. The card is remembered at touch-down, because the row may
  // still be sliding underneath when the finger lifts.
  let touch = null;
  const cardAt = (x, y) => {
    const card = document.elementFromPoint(x, y)?.closest('.pm-mode-card');
    return card && list.contains(card) ? card : null;
  };
  const choose = (card) => {
    const input = card?.querySelector('input');
    if (!input || input.disabled || input.checked) return;
    input.checked = true;
    // Paint the tick first, then let the lobby catch up.
    requestAnimationFrame(() => input.dispatchEvent(new Event('change', { bubbles: true })));
  };
  const finish = (event, cancelled) => {
    const begun = touch;
    touch = null;
    if (!begun || begun.moved || performance.now() - begun.time > 900) return;
    const point = event.changedTouches?.[0];
    // The card the finger landed on wins, even if the row slid on underneath.
    const card = begun.card || (!cancelled && point && cardAt(point.clientX, point.clientY));
    if (!card) return;
    if (!cancelled && event.cancelable) event.preventDefault();
    choose(card);
  };
  list.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) {
      touch = null;
      return;
    }
    const point = event.touches[0];
    touch = { x: point.clientX, y: point.clientY, time: performance.now(), moved: false, card: cardAt(point.clientX, point.clientY) };
  }, { passive: true });
  list.addEventListener('touchmove', (event) => {
    if (!touch) return;
    const point = event.touches[0];
    if (point && Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 12) touch.moved = true;
  }, { passive: true });
  list.addEventListener('touchend', (event) => finish(event, false), { passive: false });
  // Some phones report a tap that stops a fling as cancelled.
  list.addEventListener('touchcancel', (event) => finish(event, true), { passive: true });
}

/* ---------- Carousel dots: how many cards there are, and where you are ---------- */
function addCarouselDots(list) {
  if (!list || list.nextElementSibling?.classList.contains('pm-dots')) return;
  const dots = document.createElement('div');
  dots.className = 'pm-dots';
  dots.setAttribute('aria-hidden', 'true');
  const cards = [...list.querySelectorAll(':scope > .pm-mode-card')];
  dots.innerHTML = cards.map(() => '<button type="button" tabindex="-1"></button>').join('');
  dots.addEventListener('click', (event) => {
    const index = [...dots.children].indexOf(event.target);
    const card = cards[index];
    if (!card) return;
    const inset = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    list.scrollBy({ left: card.getBoundingClientRect().left - list.getBoundingClientRect().left - inset, behavior: 'smooth' });
  });
  list.after(dots);
  let frame = 0;
  list.addEventListener('scroll', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => syncCarouselDots(list));
  }, { passive: true });
  list.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => syncCarouselDots(list));
  });
  syncCarouselDots(list);
}

function syncCarouselDots(list) {
  const dots = list.nextElementSibling?.classList.contains('pm-dots') ? list.nextElementSibling : null;
  if (!dots) return;
  const cards = [...list.querySelectorAll(':scope > .pm-mode-card')];
  // Card offsets are fixed while scrolling: compare them with scrollLeft
  // instead of measuring every card on every frame.
  // The first card sits at scrollLeft 0; each card snaps at its distance from it.
  const firstLeft = cards[0]?.offsetLeft || 0;
  let current = 0;
  let best = Infinity;
  cards.forEach((card, index) => {
    const distance = Math.abs(card.offsetLeft - firstLeft - list.scrollLeft);
    if (distance < best) {
      best = distance;
      current = index;
    }
  });
  // At the far end the last card can't reach the start edge: count it as current.
  if (list.scrollLeft > 4 && list.scrollLeft + list.clientWidth >= list.scrollWidth - 4) current = cards.length - 1;
  [...dots.children].forEach((dot, index) => {
    dot.classList.toggle('active', index === current);
    dot.classList.toggle('chosen', Boolean(cards[index]?.querySelector('input:checked')));
  });
  dots.hidden = list.scrollWidth <= list.clientWidth + 4;
}

/* ---------- Your games, joining and open rooms ---------- */
function arrangeLobbyPanels() {
  const layout = document.querySelector('#lobby-screen .lobby-layout');
  const sidePanel = layout?.lastElementChild;
  if (!layout || !sidePanel || layout.dataset.arranged) return;
  layout.dataset.arranged = '1';
  sidePanel.classList.add('pm-rooms-panel');

  // "Your games" gets a panel of its own, so phones can show it first when a game is going.
  const gamesPanel = document.createElement('div');
  gamesPanel.className = 'panel lobby-panel pm-games-panel';
  const gamesIntro = activeGameList.previousElementSibling;
  const gamesLabel = gamesIntro?.previousElementSibling;
  gamesPanel.append(...[gamesLabel, gamesIntro, activeGameList].filter(Boolean));
  sidePanel.before(gamesPanel);

  // Refresh sits beside the "Open rooms" heading it refreshes.
  const roomsLabel = sidePanel.querySelector('.section-label');
  roomsLabel?.removeAttribute('style');
  if (roomsLabel && refreshRoomsButton) {
    const head = document.createElement('div');
    head.className = 'pm-rooms-head';
    roomsLabel.before(head);
    head.append(roomsLabel, refreshRoomsButton);
    refreshRoomsButton.textContent = '↻ Refresh';
  }

  // Joining by name is one row: the name and a Join button.
  const joinGrid = joinRoomInput?.closest('.form-grid');
  const joinBlock = joinGrid?.parentElement;
  if (joinBlock && joinRoomButton) {
    joinBlock.classList.add('pm-join');
    const label = joinBlock.querySelector('.section-label');
    if (label) label.textContent = "Join a friend's room";
    const row = document.createElement('div');
    row.className = 'pm-join-row';
    joinGrid.replaceWith(row);
    row.append(joinRoomInput, joinRoomButton);
    joinRoomButton.textContent = 'Join';
    joinRoomInput.placeholder = 'Room name';
  }

  new MutationObserver(syncGamesPanel).observe(activeGameList, { childList: true });
  syncGamesPanel();
}

function syncGamesPanel() {
  const count = activeGameList.querySelectorAll('.open-room').length;
  document.querySelector('.pm-games-panel')?.classList.toggle('pm-has-games', count > 0);
}

/* Turn reminders show as a tile with a bell and a one-word state. */
const refreshTurnReminderButtonsBeforeTiles = refreshTurnReminderButtons;
refreshTurnReminderButtons = async function refreshTurnReminderTiles() {
  await refreshTurnReminderButtonsBeforeTiles();
  turnReminderButtons.forEach((button) => {
    if (!button.closest('.pm-lobby-actions')) return;
    const text = button.textContent.trim();
    const on = button.getAttribute('aria-pressed') === 'true';
    let state = on ? 'On' : 'Off';
    if (/Home Screen/i.test(text)) state = 'Set up';
    else if (/blocked/i.test(text)) state = 'Blocked';
    else if (/unavailable/i.test(text)) state = 'Not here';
    else if (/log in/i.test(text)) state = 'Sign in';
    button.setAttribute('aria-label', text);
    makeTile(button, on ? '🔔' : '🔕', 'Reminders', state);
    button.classList.toggle('pm-tile-on', on);
  });
};

arrangeLobbyHeader();
arrangeLobby();
arrangeLobbyPanels();
document.querySelectorAll('.pm-carousel').forEach((list) => {
  addCarouselDots(list);
  enableInstantCardTaps(list);
});
refreshTurnReminderButtons()?.catch?.(() => {});
syncLobbySettingsForm();
new MutationObserver(() => {
  if (document.body.dataset.screen === 'lobby') {
    settleSignedOutSeats();
    syncLobbySettingsForm();
    window.requestAnimationFrame(revealChosenCards);
  }
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

// A signed-in player's lists were first drawn during boot, before this file's mode art
// existed (see `readLateBinding`): draw them again so the saved-game cards get their art.
if (document.body.dataset.screen === 'lobby' && authToken && activeGameList.querySelector('.open-room:not(:has(.pm-game-thumb))')) {
  loadOpenRooms();
}
