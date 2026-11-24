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
function getScenarioDeployTiles(state, player) {
  const yard = state.shipyards?.find((shipyard) => shipyard.player === player) ||
    state.units.find((unit) => unit.owner === player && !getUnitRule(unit).isStructure && !unit.dockedOnCarrierId);
  if (!yard) return [];
  const occupied = new Set(state.units.map((unit) => getTileKey(unit.row, unit.col)));
  const tiles = [];
  state.grid.forEach((row, r) => row.forEach((cell, c) => {
    if (cell !== 0 || occupied.has(getTileKey(r, c))) return;
    tiles.push({ row: r, col: c, distance: getDistance(r, c, yard.row, yard.col) });
  }));
  tiles.sort((a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col);
  return tiles;
}

/**
 * Mirror of applyScenarioSetup in server/roomManager.ts: campaign tweaks applied
 * after the normal setup (replace fleets, reinforcements, forward units, bank).
 */
function applyScenarioSetup(state, setup) {
  if (!setup || !state) return;
  if (setup.missionId) state.campaignMission = setup.missionId;
  Object.entries(setup.fleets || {}).forEach(([player, types]) => {
    const owner = Number(player);
    const removed = new Set(state.units
      .filter((unit) => unit.owner === owner && !getUnitRule(unit).isStructure)
      .map((unit) => unit.id));
    state.units = state.units.filter((unit) => !removed.has(unit.id) && !removed.has(unit.dockedOnCarrierId) && !removed.has(unit.transportedByUnitId));
    const tiles = getScenarioDeployTiles(state, owner);
    (types || []).forEach((type, index) => {
      if (tiles[index]) state.units.push(createUnitFromRules(state, owner, type, tiles[index].row, tiles[index].col, false));
    });
  });
  (setup.reinforcements || []).forEach(({ owner, types }) => {
    const tiles = getScenarioDeployTiles(state, owner);
    (types || []).forEach((type, index) => {
      if (tiles[index]) state.units.push(createUnitFromRules(state, owner, type, tiles[index].row, tiles[index].col, false));
    });
  });
  (setup.forward || []).forEach(({ owner, type, from, toward, fraction, hp }) => {
    const a = state.shipyards?.find((shipyard) => shipyard.player === from);
    const b = state.shipyards?.find((shipyard) => shipyard.player === toward);
    if (!a || !b) return;
    const row = Math.round(a.row + (b.row - a.row) * fraction);
    const col = Math.round(a.col + (b.col - a.col) * fraction);
    const occupied = new Set(state.units.map((unit) => getTileKey(unit.row, unit.col)));
    let best = null;
    state.grid.forEach((line, r) => line.forEach((cell, c) => {
      if (cell !== 0 || occupied.has(getTileKey(r, c))) return;
      const distance = getDistance(r, c, row, col);
      if (!best || distance < best.distance) best = { row: r, col: c, distance };
    }));
    if (!best) return;
    const unit = createUnitFromRules(state, owner, type, best.row, best.col, false);
    if (hp) unit.hp = Math.min(unit.maxHp, hp);
    state.units.push(unit);
  });
  Object.entries(setup.bonusResources || {}).forEach(([player, amount]) => {
    const record = state.players?.[Number(player)];
    if (record) record.bank = Math.max(0, record.bank + (amount || 0));
  });
}

/* ---------- Missions ----------
 * Every mission plays solo (you vs the CPU) or co-op (you and a friend, on this
 * device or online, allied against the CPU). Battle missions use a 3-seat
 * team game in co-op: players 1 and 2 against CPU player 3, who gets extra
 * ships and money to make up for facing two commanders.
 */
const TUTORIAL_MISSION = {
  id: 'tutorial',
  tutorial: true,
  title: 'First Command',
  tag: 'Training',
  blurb: 'A guided first battle: select, move, read the threat zones, fire, and build.',
  briefing: 'An enemy scout has wandered close to your shipyard. Follow the coach at the top of the screen.',
  solo: { settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'open_ocean', cpuDifficulty: 'easy' }, setup: { forward: [{ owner: 2, type: 'frigate', from: 1, toward: 2, fraction: 0.32, hp: 1 }] } },
};

function battleMission({ id, chapter, title, tag, blurb, briefing, settings, humans = null, enemy = {}, coopEnemy = {} }) {
  const humanFleet = (owner) => (humans?.fleet ? { [owner]: humans.fleet } : {});
  return {
    id,
    chapter,
    title,
    tag,
    blurb,
    briefing,
    solo: {
      settings,
      setup: {
        fleets: humanFleet(1),
        reinforcements: [...(humans?.extra ? [{ owner: 1, types: humans.extra }] : []), ...(enemy.extra ? [{ owner: 2, types: enemy.extra }] : [])],
        forward: (enemy.forward || []).map((entry) => ({ ...entry, owner: 2, from: 1, toward: 2 })),
        bonusResources: enemy.bonus ? { 2: enemy.bonus } : {},
      },
    },
    coop: {
      settings: { ...settings, localPlayerCount: 3, localTeamMode: 'p12_vs_p3' },
      setup: {
        fleets: { ...humanFleet(1), ...humanFleet(2) },
        reinforcements: [
          ...(humans?.extra ? [{ owner: 1, types: humans.extra }, { owner: 2, types: humans.extra }] : []),
          { owner: 3, types: [...(enemy.extra || []), ...(coopEnemy.extra || ['destroyer', 'frigate'])] },
        ],
        forward: (enemy.forward || []).map((entry) => ({ ...entry, owner: 3, from: 1, toward: 3 })),
        bonusResources: { 3: (enemy.bonus || 0) + (coopEnemy.bonus ?? 25) },
      },
    },
  };
}

function waveMission({ id, chapter, title, tag, blurb, briefing, settings, extra = [] }) {
  return {
    id,
    chapter,
    title,
    tag,
    blurb,
    briefing,
    solo: { settings: { ...settings, gauntletStyle: 'solo' }, setup: { reinforcements: extra.length ? [{ owner: 1, types: extra }] : [] } },
    coop: { settings: { ...settings, gauntletStyle: 'coop' }, setup: { reinforcements: extra.length ? [{ owner: 1, types: extra }, { owner: 2, types: extra }] : [] } },
  };
}

const CAMPAIGN_NAME = 'Operation Trident';
const CAMPAIGN_MISSIONS = [
  battleMission({
    id: 'c1-shakedown',
    chapter: 1,
    title: 'Shakedown Cruise',
    tag: 'Chapter 1',
    blurb: 'Your first command against a green crew. Sink their carrier.',
    briefing: 'Fleet Command wants to see you handle a full strike group. The enemy is inexperienced, but their scout is already probing your yard.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'open_ocean', cpuDifficulty: 'easy', weatherMode: 'clear' },
    enemy: { forward: [{ type: 'frigate', fraction: 0.35, hp: 1 }] },
    coopEnemy: { extra: ['frigate'], bonus: 15 },
  }),
  battleMission({
    id: 'c2-wolfpack',
    chapter: 2,
    title: 'Wolfpack',
    tag: 'Chapter 2 · Submarines',
    blurb: 'Submarines and a lone destroyer against a carrier group. Strike from the deep.',
    briefing: 'Your surface fleet is in dry dock. Take the boats, stay quiet, and put torpedoes into their carrier.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'open_ocean', cpuDifficulty: 'medium', weatherMode: 'clear' },
    humans: { fleet: ['submarine', 'submarine', 'submarine', 'destroyer'] },
  }),
  battleMission({
    id: 'c3-storm-front',
    chapter: 3,
    title: 'Storm Front',
    tag: 'Chapter 3 · Weather',
    blurb: 'A squall line hides both fleets. Scout, find their carrier, and strike first.',
    briefing: 'Visibility is a single tile. Ghost markers show where you last saw enemy ships. Move in pairs and use the threat overlay.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'random', cpuDifficulty: 'medium', weatherMode: 'stormy' },
    enemy: { extra: ['destroyer'] },
  }),
  waveMission({
    id: 'c4-hold-the-line',
    chapter: 4,
    title: 'Hold the Line',
    tag: 'Chapter 4 · Survival',
    blurb: 'A battleship-led squadron must survive ten escalating enemy waves.',
    briefing: 'They are throwing everything at the yard. Screen the battleship with frigates and let them come to you.',
    settings: { objectiveMode: 'gauntlet', gauntletDifficulty: 'normal', boardLayoutMode: 'open_ocean', weatherMode: 'clear' },
    extra: ['battleship', 'frigate'],
  }),
  waveMission({
    id: 'c5-harbor-assault',
    chapter: 5,
    title: 'Harbor Assault',
    tag: 'Chapter 5 · Assault',
    blurb: 'Seize the enemy harbor town, then hold it against their counter-attack.',
    briefing: 'Intelligence located their forward harbor. Take it with amphibious ships, then dig in.',
    settings: { objectiveMode: 'harbor_town', gauntletDifficulty: 'normal', weatherMode: 'clear' },
    extra: ['amphibious'],
  }),
  battleMission({
    id: 'c6-trident',
    chapter: 6,
    title: 'Operation Trident',
    tag: 'Finale · Hard CPU',
    blurb: 'Their best admiral, a reinforced fleet, and fog over the whole theatre.',
    briefing: 'This is it. Their flagship group is reinforced with a battleship and they fight smart: focus fire, stand-off shots, carrier kept out of reach. Do the same.',
    settings: { objectiveMode: 'carrier_elimination', boardLayoutMode: 'random', cpuDifficulty: 'hard', weatherMode: 'foggy' },
    humans: { extra: ['amphibious'] },
    enemy: { extra: ['battleship', 'destroyer'], bonus: 10 },
    coopEnemy: { extra: ['battleship', 'frigate'], bonus: 30 },
  }),
];

const ALL_MISSIONS = [TUTORIAL_MISSION, ...CAMPAIGN_MISSIONS];

function getMission(id) {
  return ALL_MISSIONS.find((mission) => mission.id === id) || null;
}

function isMissionUnlocked(mission, done = getScenarioProgress()) {
  if (!mission.chapter || mission.chapter === 1) return true;
  const previous = CAMPAIGN_MISSIONS.find((entry) => entry.chapter === mission.chapter - 1);
  return !previous || done.has(previous.id);
}

/** mode: 'solo' | 'coop-local' | 'coop-online' */
function getMissionSettings(mission, mode) {
  const variant = mode === 'solo' || !mission.coop ? mission.solo : mission.coop;
  const coop = mode !== 'solo' && Boolean(mission.coop);
  const playerCount = variant.settings.localPlayerCount || 2;
  const isWave = ['gauntlet', 'harbor_town'].includes(variant.settings.objectiveMode);
  const seatModes = { 1: 'host' };
  if (!isWave) {
    for (let player = 2; player <= playerCount; player += 1) seatModes[player] = 'cpu';
  }
  if (coop) seatModes[2] = mode === 'coop-online' ? 'online' : 'host';
  return normalizeGameSetupSettings({
    ...DEFAULT_GAME_SETUP_SETTINGS,
    localTeamMode: 'ffa',
    ...variant.settings,
    ...(isWave ? {} : { localPlayerCount: playerCount }),
    opponentType: 'cpu',
    seatModes,
    scenarioSetup: { missionId: mission.id, ...variant.setup },
  });
}

function startScenario(id, mode = 'solo') {
  const mission = getMission(id);
  if (!mission) return;
  if (!isMissionUnlocked(mission)) {
    showToast('Finish the previous chapter to unlock this mission.');
    return;
  }
  // Missions are written for you to move first.
  const settings = { ...getMissionSettings(mission, mode), firstPlayer: 1 };
  closeScenarioModal();
  if (mode === 'coop-online') {
    if (!authToken) {
      showToast('Log in to play co-op online. Then share the invite link with your wingman.');
      return;
    }
    gameSetupSettings = settings;
    joinRoom('', settings, true);
    return;
  }
  const started = startLocalGame(undefined, settings);
  if (!started) return;
  activeScenario = { id: mission.id, tutorial: Boolean(mission.tutorial), step: 0, done: false };
  if (currentGameState) renderGame(currentGameState);
}

/* ---------- Mission picker ---------- */
const scenarioModal = document.getElementById('scenario-modal');
const scenarioList = document.getElementById('scenario-list');

function renderMissionCard(mission, done) {
  const unlocked = isMissionUnlocked(mission, done);
  const complete = done.has(mission.id);
  const modes = mission.coop
    ? `<div class="scenario-modes">
        <button type="button" data-scenario-id="${mission.id}" data-mode="solo"${unlocked ? '' : ' disabled'}>Solo</button>
        <button type="button" data-scenario-id="${mission.id}" data-mode="coop-local"${unlocked ? '' : ' disabled'} title="Two players taking turns on this device">Co-op · this device</button>
        <button type="button" data-scenario-id="${mission.id}" data-mode="coop-online"${unlocked ? '' : ' disabled'} title="Creates an online room and an invite link for your wingman">Co-op · online</button>
      </div>`
    : `<div class="scenario-modes"><button type="button" data-scenario-id="${mission.id}" data-mode="solo">Start</button></div>`;
  return `<div class="scenario-card${mission.tutorial ? ' scenario-tutorial' : ''}${unlocked ? '' : ' scenario-locked'}${complete ? ' scenario-complete' : ''}">
    <span class="scenario-tag">${mission.tag}${complete ? ' · ✓ Complete' : unlocked ? '' : ' · 🔒 Locked'}</span>
    <strong>${mission.title}</strong>
    <span class="scenario-blurb">${mission.blurb}</span>
    ${modes}
  </div>`;
}

function openScenarioModal() {
  if (!scenarioModal || !scenarioList) return;
  const done = getScenarioProgress();
  const completed = CAMPAIGN_MISSIONS.filter((mission) => done.has(mission.id)).length;
  scenarioList.innerHTML = `
    <div class="scenario-section">
      <div class="scenario-section-head"><strong>Training</strong></div>
      <div class="scenario-grid">${renderMissionCard(TUTORIAL_MISSION, done)}</div>
    </div>
    <div class="scenario-section">
      <div class="scenario-section-head"><strong>Campaign: ${CAMPAIGN_NAME}</strong><span>${completed} / ${CAMPAIGN_MISSIONS.length} complete · play solo or co-op with a friend</span></div>
      <div class="scenario-grid">${CAMPAIGN_MISSIONS.map((mission) => renderMissionCard(mission, done)).join('')}</div>
    </div>`;
  scenarioModal.classList.add('visible');
  scenarioModal.setAttribute('aria-hidden', 'false');
}

function closeScenarioModal() {
  scenarioModal?.classList.remove('visible');
  scenarioModal?.setAttribute('aria-hidden', 'true');
}

scenarioList?.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-scenario-id]') : null;
  if (button && !button.disabled) startScenario(button.dataset.scenarioId, button.dataset.mode || 'solo');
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

/* Mission briefings already dismissed, remembered across visits so a game you return to doesn't brief again. */
const BRIEFED_MISSIONS_KEY = 'nw-briefed-missions';
const briefedMissionGames = (() => {
  let saved = [];
  try {
    saved = JSON.parse(window.localStorage.getItem(BRIEFED_MISSIONS_KEY) || '[]');
  } catch (error) {
    saved = [];
  }
  const set = new Set(Array.isArray(saved) ? saved : []);
  const add = set.add.bind(set);
  set.add = (key) => {
    add(key);
    try {
      window.localStorage.setItem(BRIEFED_MISSIONS_KEY, JSON.stringify(Array.from(set).slice(-60)));
    } catch (error) {
      /* storage full or private mode: keep it in memory */
    }
    return set;
  };
  return set;
})();
const finishedMissionGames = new Set();

// Leaving the game hides the coach card right away (it only redraws while a game renders).
new MutationObserver(() => {
  if (document.body.dataset.screen !== 'game') {
    tutorialCoach.classList.add('hidden');
    document.querySelectorAll('.tutorial-pulse').forEach((element) => element.classList.remove('tutorial-pulse'));
  }
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

function getMissionGameKey(state) {
  // The epoch tells this game apart from an earlier one that used the same room name.
  const game = typeof getGameEpochKey === 'function' ? getGameEpochKey() : (currentRoomId || 'local');
  return `${game}:${state.campaignMission}`;
}

function didViewerWin(state) {
  if (!state.winner) return false;
  const viewers = localControlledPlayerNumbers?.length ? localControlledPlayerNumbers : [localPlayerNumber || 1];
  return viewers.some((player) => state.winner === player || areOwnersAllied(state, state.winner, player));
}

tutorialCoach.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!button) return;
  if (button.dataset.coach === 'brief') {
    if (currentGameState?.campaignMission) briefedMissionGames.add(getMissionGameKey(currentGameState));
  } else if (!activeScenario) {
    return;
  } else if (button.dataset.coach === 'next') {
    activeScenario.step += 1;
  } else if (button.dataset.coach === 'close') {
    activeScenario.tutorial = false;
    if (activeScenario.step >= TUTORIAL_STEPS.length - 1) markScenarioComplete('tutorial');
  }
  if (currentGameState) updateScenarioOverlay(currentGameState);
});

function updateScenarioOverlay(state) {
  document.querySelectorAll('.tutorial-pulse').forEach((element) => element.classList.remove('tutorial-pulse'));
  const mission = state?.campaignMission ? getMission(state.campaignMission) : null;
  if (document.body.dataset.screen !== 'game' || (!activeScenario && !mission)) {
    tutorialCoach.classList.add('hidden');
    return;
  }

  // Mission result (works online too: the mission id travels with the game state).
  if (mission && state.winner && !finishedMissionGames.has(getMissionGameKey(state))) {
    finishedMissionGames.add(getMissionGameKey(state));
    if (didViewerWin(state)) {
      markScenarioComplete(mission.id);
      const next = CAMPAIGN_MISSIONS.find((entry) => entry.chapter === (mission.chapter || 0) + 1);
      showToast(next ? `Mission complete. Next up: ${next.title}.` : mission.chapter ? `${CAMPAIGN_NAME} complete. Outstanding, Admiral.` : 'Mission complete. Well commanded.');
    }
  }

  // Briefing card at the start of a campaign mission.
  // Only at the very start: once the first turn is over, the mission is underway and the briefing is done.
  if (mission && !mission.tutorial && (state.turn || 1) > 1) briefedMissionGames.add(getMissionGameKey(state));
  if (mission && !mission.tutorial && !state.winner && !briefedMissionGames.has(getMissionGameKey(state))) {
    const coopNote = !isLocalMode() && getOpenOnlineSeats(state).length
      ? '<p class="coach-note">Waiting for your wingman: use <b>Invite a friend</b> to send them the link.</p>'
      : '';
    tutorialCoach.innerHTML = `
      <div class="coach-progress">${mission.chapter ? `${CAMPAIGN_NAME} · ${mission.tag}` : mission.tag}</div>
      <strong>${mission.title}</strong>
      <p>${mission.briefing}</p>
      ${coopNote}
      <div class="coach-actions"><button type="button" class="secondary-button" data-coach="brief">Begin mission</button></div>`;
    tutorialCoach.classList.remove('hidden');
    return;
  }

  if (!activeScenario || !activeScenario.tutorial) {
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
