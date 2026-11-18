/* ================================================================
 * Training & scenarios: a guided first match and a set of hand-made
 * missions, each a local game against the CPU with a custom fleet.
 * ================================================================ */
const SCENARIO_PROGRESS_KEY = 'nw-scenarios-complete';

function getScenarioProgress() {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SCENARIO_PROGRESS_KEY) || '[]'));
  } catch (error) {
    return new Set();
  }
}

function markScenarioComplete(id) {
  const done = getScenarioProgress();
  done.add(id);
  try {
    window.localStorage.setItem(SCENARIO_PROGRESS_KEY, JSON.stringify([...done]));
  } catch (error) {
    // Storage may be unavailable (private mode); progress just isn't kept.
  }
}

/** Water tiles nearest the player's shipyard that nothing occupies yet. */
function getScenarioDeployTiles(state, player, { skip = 0 } = {}) {
  const yard = state.shipyards?.find((shipyard) => shipyard.player === player);
  if (!yard) return [];
  const occupied = new Set(state.units.map((unit) => getTileKey(unit.row, unit.col)));
  const tiles = [];
  state.grid.forEach((row, r) => row.forEach((cell, c) => {
    if (cell !== 0 || occupied.has(getTileKey(r, c))) return;
    tiles.push({ row: r, col: c, distance: getDistance(r, c, yard.row, yard.col) });
  }));
  tiles.sort((a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col);
  return tiles.slice(skip);
}

function replaceScenarioFleet(state, player, types) {
  const removed = new Set(state.units
    .filter((unit) => unit.owner === player && !getUnitRule(unit).isStructure)
    .map((unit) => unit.id));
  state.units = state.units.filter((unit) => !removed.has(unit.id) && !removed.has(unit.dockedOnCarrierId) && !removed.has(unit.transportedByUnitId));
  addScenarioUnits(state, player, types);
}

function addScenarioUnits(state, player, types, options = {}) {
  const tiles = getScenarioDeployTiles(state, player, options);
  types.forEach((type, index) => {
    const tile = tiles[index];
    if (!tile) return;
    state.units.push(createUnitFromRules(state, player, type, tile.row, tile.col, false));
  });
}

/** Places a unit on the nearest free water tile `steps` tiles from the player's yard toward the enemy. */
function addScenarioForwardUnit(state, owner, type, fromPlayer, toPlayer, fraction, hp = null) {
  const from = state.shipyards?.find((shipyard) => shipyard.player === fromPlayer);
  const to = state.shipyards?.find((shipyard) => shipyard.player === toPlayer);
  if (!from || !to) return null;
  const row = Math.round(from.row + (to.row - from.row) * fraction);
  const col = Math.round(from.col + (to.col - from.col) * fraction);
  const occupied = new Set(state.units.map((unit) => getTileKey(unit.row, unit.col)));
  let best = null;
  state.grid.forEach((line, r) => line.forEach((cell, c) => {
    if (cell !== 0 || occupied.has(getTileKey(r, c))) return;
    const distance = getDistance(r, c, row, col);
    if (!best || distance < best.distance) best = { row: r, col: c, distance };
  }));
  if (!best) return null;
  const unit = createUnitFromRules(state, owner, type, best.row, best.col, false);
  if (hp) unit.hp = hp;
  state.units.push(unit);
  return unit;
}

const SCENARIOS = [
  {
    id: 'tutorial',
    tutorial: true,
    title: 'First Command',
    tag: 'Tutorial',
    blurb: 'A guided first battle: select, move, read the threat zones, fire, and build.',
    briefing: 'Welcome aboard, Commander. An enemy scout has wandered close to your shipyard. Follow the coach at the top of the screen.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'open_ocean', cpuDifficulty: 'easy', weatherMode: 'clear' },
    setup(state) {
      addScenarioForwardUnit(state, 2, 'frigate', 1, 2, 0.32, 1);
    },
  },
  {
    id: 'wolfpack',
    title: 'Wolfpack',
    tag: 'Submarines',
    blurb: 'Three submarines and one destroyer against a carrier group. Strike from the deep.',
    briefing: 'Your boats are quiet and fast. The enemy carrier is the only target that matters. Torpedoes hit hard; keep the destroyer close as a screen.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'open_ocean', cpuDifficulty: 'medium', weatherMode: 'clear', openOceanStartingResources: 20 },
    setup(state) {
      replaceScenarioFleet(state, 1, ['submarine', 'submarine', 'submarine', 'destroyer']);
    },
  },
  {
    id: 'storm-front',
    title: 'Storm Front',
    tag: 'Weather',
    blurb: 'A squall line hides both fleets. Scout, find their carrier, and strike first.',
    briefing: 'Visibility is down to a single tile. Ghost markers show where you last saw enemy ships. Move in pairs and use the threat overlay.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'strait', cpuDifficulty: 'medium', weatherMode: 'stormy' },
    setup() {},
  },
  {
    id: 'hold-the-line',
    title: 'Hold the Line',
    tag: 'Survival',
    blurb: 'A battleship-led squadron must survive ten escalating enemy waves.',
    briefing: 'Waves arrive every turn. Keep the battleship screened by frigates and let the enemy come to you.',
    settings: { objectiveMode: 'gauntlet', gauntletStyle: 'solo', gauntletDifficulty: 'normal', boardLayoutMode: 'open_ocean', weatherMode: 'clear' },
    setup(state) {
      addScenarioUnits(state, 1, ['battleship', 'frigate', 'frigate']);
    },
  },
  {
    id: 'island-hopper',
    title: 'Island Hopper',
    tag: 'Territory',
    blurb: 'King of the Hill with two extra amphibious ships. Take the hill island and hold it.',
    briefing: 'Amphibious ships capture islands. Seize the marked central island, build a harbor, and score a point every turn you hold it.',
    settings: { objectiveMode: 'king_of_hill', boardLayoutMode: 'random', cpuDifficulty: 'medium', weatherMode: 'clear' },
    setup(state) {
      addScenarioUnits(state, 1, ['amphibious', 'amphibious']);
    },
  },
  {
    id: 'admirals-exam',
    title: "Admiral's Exam",
    tag: 'Hard CPU',
    blurb: 'Even fleets, fog of war, and the CPU at its sharpest. Prove you can command.',
    briefing: 'The Hard CPU focuses fire, keeps its carrier out of reach and shoots from stand-off range. So should you.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'random', cpuDifficulty: 'hard', weatherMode: 'foggy' },
    setup() {},
  },
];

function startScenario(id) {
  const scenario = SCENARIOS.find((entry) => entry.id === id);
  if (!scenario) return;
  closeScenarioModal();
  const settings = normalizeGameSetupSettings({
    ...DEFAULT_GAME_SETUP_SETTINGS,
    ...scenario.settings,
    opponentType: 'cpu',
    localPlayerCount: 2,
    localTeamMode: 'ffa',
    seatModes: { 1: 'host', 2: 'cpu' },
  });
  const state = createInitialLocalGameState(settings);
  scenario.setup(state);
  const started = startLocalGame({
    state,
    settings,
    localOpponentType: 'cpu',
    localCpuDifficulty: settings.cpuDifficulty,
    localExitScreen: authToken ? 'lobby' : 'login',
  });
  if (!started) return;
  activeScenario = { id: scenario.id, tutorial: Boolean(scenario.tutorial), step: 0, done: false };
  showToast(`${scenario.title}: ${scenario.briefing}`);
  if (currentGameState) renderGame(currentGameState);
}

/* ---------- Scenario picker ---------- */
const scenarioModal = document.getElementById('scenario-modal');
const scenarioList = document.getElementById('scenario-list');

function openScenarioModal() {
  if (!scenarioModal || !scenarioList) return;
  const done = getScenarioProgress();
  scenarioList.innerHTML = SCENARIOS.map((scenario) => `
    <button type="button" class="scenario-card${scenario.tutorial ? ' scenario-tutorial' : ''}" data-scenario-id="${scenario.id}">
      <span class="scenario-tag">${scenario.tag}${done.has(scenario.id) ? ' · ✓ Complete' : ''}</span>
      <strong>${scenario.title}</strong>
      <span class="scenario-blurb">${scenario.blurb}</span>
    </button>`).join('');
  scenarioModal.classList.add('visible');
  scenarioModal.setAttribute('aria-hidden', 'false');
}

function closeScenarioModal() {
  scenarioModal?.classList.remove('visible');
  scenarioModal?.setAttribute('aria-hidden', 'true');
}

scenarioList?.addEventListener('click', (event) => {
  const card = event.target instanceof Element ? event.target.closest('[data-scenario-id]') : null;
  if (card) startScenario(card.dataset.scenarioId);
});
document.getElementById('close-scenario-button')?.addEventListener('click', closeScenarioModal);
scenarioModal?.addEventListener('click', (event) => {
  if (event.target === scenarioModal) closeScenarioModal();
});
document.querySelectorAll('[data-open-scenarios]').forEach((button) => {
  button.addEventListener('click', openScenarioModal);
});

/* ---------- Tutorial coach ---------- */
const TUTORIAL_STEPS = [
  {
    title: 'Select a ship',
    text: 'Your fleet is <b>black</b> and starts stacked at your shipyard. Tap the glowing stack and choose the <b>Destroyer</b> from the list.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 1 && unit.type === 'destroyer'),
    done: (state) => getSelectedUnit(state)?.owner === 1,
  },
  {
    title: 'Move',
    text: 'Outlined tiles show where it can sail this turn. Move toward the enemy <b>frigate</b>.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    done: (state) => state.units.some((unit) => unit.owner === 1 && unit.movedThisTurn),
  },
  {
    title: 'Read the threat',
    text: 'With nothing selected, tap (or hover) the enemy frigate. The <b>red striped zone</b> is everywhere it could hit next turn.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    done: () => Boolean(threatPreviewUnitId || hoverThreatUnitId),
    skippable: true,
  },
  {
    title: 'Open fire',
    text: 'Select a ship in range, then tap the frigate. The card shows your dice, sink chance and return fire, and lists every unit that can join the volley. Press <b>Fire</b>. Out of range? End the phase and close in next turn.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    done: (state) => (state.log || []).some((line) => /^Player 1 [a-z_]+ attacked/.test(line)),
    skippable: true,
  },
  {
    title: 'End the action phase',
    text: 'When your ships are done, press <b>End Phase</b>.',
    highlightSelector: '#end-turn-button',
    done: (state) => state.phase === 'build' || state.activePlayer !== 1,
  },
  {
    title: 'Build',
    text: 'In the build phase, spend your bank at the shipyard: new ships, torpedoes, flares and more. Then press <b>End Turn</b> to let the enemy move.',
    highlightSelector: '#end-turn-button',
    done: (state) => state.activePlayer !== 1,
  },
  {
    title: 'You have the conn',
    text: 'That is the loop: move, fire, build. Capture islands for income and <b>sink the enemy carrier</b> to win. On phones, pinch to zoom and swipe up the unit sheet for stats.',
    final: true,
  },
];

const tutorialCoach = document.createElement('div');
tutorialCoach.className = 'tutorial-coach hidden';
tutorialCoach.setAttribute('role', 'status');
document.body.append(tutorialCoach);

tutorialCoach.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button || !activeScenario) return;
  if (button.dataset.coach === 'next') {
    activeScenario.step += 1;
  } else if (button.dataset.coach === 'close') {
    activeScenario.tutorial = false;
    if (activeScenario.step >= TUTORIAL_STEPS.length - 1) markScenarioComplete('tutorial');
  }
  if (currentGameState) updateScenarioOverlay(currentGameState);
});

function updateScenarioOverlay(state) {
  document.querySelectorAll('.tutorial-pulse').forEach((element) => element.classList.remove('tutorial-pulse'));
  if (!activeScenario || document.body.dataset.screen !== 'game') {
    tutorialCoach.classList.add('hidden');
    return;
  }
  if (state.winner && !activeScenario.done) {
    activeScenario.done = true;
    if (state.winner === 1 || (Array.isArray(state.winner) && state.winner.includes(1))) {
      markScenarioComplete(activeScenario.id);
      showToast('Mission complete. Well commanded.');
    }
  }
  if (!activeScenario.tutorial) {
    tutorialCoach.classList.add('hidden');
    return;
  }
  // Advance through any steps already satisfied.
  while (activeScenario.step < TUTORIAL_STEPS.length - 1 && TUTORIAL_STEPS[activeScenario.step].done?.(state)) {
    activeScenario.step += 1;
  }
  const step = TUTORIAL_STEPS[activeScenario.step];
  tutorialCoach.innerHTML = `
    <div class="coach-progress">Training · ${activeScenario.step + 1} / ${TUTORIAL_STEPS.length}</div>
    <strong>${step.title}</strong>
    <p>${step.text}</p>
    <div class="coach-actions">
      <button type="button" class="secondary-button" data-coach="close">${step.final ? 'Got it' : 'End tutorial'}</button>
      ${step.skippable ? '<button type="button" class="secondary-button" data-coach="next">Skip</button>' : ''}
    </div>`;
  tutorialCoach.classList.remove('hidden');
  if (step.highlight) {
    step.highlight(state).forEach((unit) => {
      boardGrid?.querySelectorAll(`[data-unit-id="${unit.id}"]`).forEach((element) => element.classList.add('tutorial-pulse'));
    });
  }
  if (step.highlightSelector) {
    document.querySelector(step.highlightSelector)?.classList.add('tutorial-pulse');
  }
}
