/* ================================================================
 * Training & scenarios: a guided first match and a set of hand-made
 * missions, each a local game against the computer with a custom fleet.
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
  if (typeof refreshMissionsTile === 'function') refreshMissionsTile();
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
    // A mission fleet without a carrier (Wolfpack's boats): a carrier game must not count it out before it moves.
    if (!(types || []).includes('carrier')) state.carrierlessPlayers = [...new Set([...(state.carrierlessPlayers || []), owner])];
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
    tag: 'Chapter 6 · Finale',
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
  lastScenarioLaunch = { id: mission.id, mode };
  if (currentGameState) renderGame(currentGameState);
}

/* ---------- After a mission: retry it, or go on to the next ---------- */
/* Play again used to start a plain rematch of the mission's settings: the training coach
   didn't come back, and a won mission only said "Next up: Wolfpack" in a toast, so the next
   chapter meant Lobby, Training, then finding it in the list. */
let lastScenarioLaunch = null; // { id, mode }: the mission last started on this device

/** The finished local mission's follow-ups: { mission, mode, won, next }, or null. */
function getFinishedMissionFollowUp(state = currentGameState) {
  if (!state?.winner || !state.campaignMission || !isLocalMode()) return null;
  if (!lastScenarioLaunch || lastScenarioLaunch.id !== state.campaignMission) return null;
  const mission = getMission(state.campaignMission);
  if (!mission) return null;
  const won = didViewerWin(state);
  const next = won ? CAMPAIGN_MISSIONS.find((entry) => entry.chapter === (mission.chapter || 0) + 1) || null : null;
  return { mission, mode: lastScenarioLaunch.mode, won, next };
}

/* A saved mission picked up again from the lobby: the device forgot how it was started, so
   the finished board had no Next mission key and the training coach never came back. The
   save now keeps the mission's way of playing and the coach's step; older saves are read
   from their seats (a second seat on this device is co-op). */
function getSavedMissionRecord(state) {
  if (!state?.campaignMission) return undefined;
  return {
    mode: lastScenarioLaunch?.id === state.campaignMission ? lastScenarioLaunch.mode : undefined,
    coach: activeScenario?.id === state.campaignMission ? { tutorial: Boolean(activeScenario.tutorial), step: activeScenario.step || 0 } : undefined,
  };
}

function restoreSavedMission(saved) {
  const state = currentGameState;
  const mission = state?.campaignMission ? getMission(state.campaignMission) : null;
  if (!mission) return;
  const record = saved?.scenario || {};
  const mode = record.mode || (mission.coop && saved?.settings?.seatModes?.[2] === 'host' ? 'coop-local' : 'solo');
  lastScenarioLaunch = { id: mission.id, mode };
  activeScenario = {
    id: mission.id,
    tutorial: record.coach ? Boolean(record.coach.tutorial) : Boolean(mission.tutorial),
    step: Math.max(0, Number(record.coach?.step) || 0),
    done: false,
  };
  updateScenarioOverlay(state);
}

/** Play again on a finished mission: the same mission and mode, coach and briefing included. */
function restartFinishedMission() {
  const followUp = getFinishedMissionFollowUp();
  if (!followUp) return false;
  startScenario(followUp.mission.id, followUp.mode);
  return true;
}

/** Next mission: the next chapter, played the same way (solo or co-op on this device). */
function startNextMission() {
  const followUp = getFinishedMissionFollowUp();
  if (!followUp?.next) return false;
  markScenarioComplete(followUp.mission.id);
  startScenario(followUp.next.id, followUp.next.coop ? followUp.mode : 'solo');
  return true;
}

/** The finished board's keys: Next mission after a win, Retry mission after a loss. */
function syncWinnerMissionKeys(state) {
  const nextButton = document.getElementById('winner-next-button');
  const followUp = getFinishedMissionFollowUp(state);
  const next = followUp?.next || null;
  if (nextButton) {
    nextButton.classList.toggle('hidden', !next);
    nextButton.textContent = 'Next mission';
    nextButton.setAttribute('aria-label', next ? `Next mission: ${next.title}` : 'Next mission');
  }
  nextButton?.closest('.winner-actions')?.classList.toggle('has-next', Boolean(next));
  if (winnerRematchButton && isLocalMode()) {
    winnerRematchButton.classList.toggle('secondary-button', Boolean(next));
    winnerRematchButton.textContent = followUp && !followUp.won ? 'Retry mission' : 'Play Again';
  }
}
document.getElementById('winner-next-button')?.addEventListener('click', () => startNextMission());

/* ---------- Mission picker ---------- */
const scenarioModal = document.getElementById('scenario-modal');
const scenarioList = document.getElementById('scenario-list');

/** The map's name as the lobby shows it ("Island Chain"), for a mission's facts line. */
function getMissionMapName(settings) {
  if (settings.objectiveMode === 'harbor_town') return 'Harbor Town';
  const key = settings.boardLayoutMode || 'default';
  const label = document.querySelector(`input[name="board-layout-mode"][value="${key}"]`)?.closest('label');
  return label?.querySelector('.layout-option-copy strong')?.firstChild?.textContent?.trim()
    || { default: 'Classic', world_map: 'World Map', three_isles: 'Three Isles', open_ocean: 'Open Ocean' }[key]
    || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** What a mission is fought with, in short chips: map, who you face, weather. */
function getMissionFacts(mission) {
  const settings = mission.solo.settings;
  const facts = [getMissionMapName(settings)];
  if (['gauntlet', 'harbor_town'].includes(settings.objectiveMode)) {
    facts.push('Enemy waves');
  } else {
    const level = getCpuLevelFromDifficulty(settings.cpuDifficulty);
    facts.push(`Computer ${level} · ${CPU_LEVEL_NAMES[level]}`);
  }
  facts.push({ foggy: 'Fog', stormy: 'Storm' }[settings.weatherMode] || 'Clear skies');
  return facts;
}

/** The first campaign mission that is open and not finished yet. */
function getNextCampaignMission(done = getScenarioProgress()) {
  return CAMPAIGN_MISSIONS.find((mission) => !done.has(mission.id) && isMissionUnlocked(mission, done)) || null;
}

function renderMissionCard(mission, done, nextId = null) {
  const unlocked = isMissionUnlocked(mission, done);
  const complete = done.has(mission.id);
  const isNext = mission.id === nextId;
  const previous = mission.chapter ? CAMPAIGN_MISSIONS.find((entry) => entry.chapter === mission.chapter - 1) : null;
  const key = (mode, label, sub, extra = '') => `<button type="button" class="scenario-key${mode === 'solo' ? ' scenario-key-primary' : ''}" data-scenario-id="${mission.id}" data-mode="${mode}"${extra}><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
  let modes;
  if (!unlocked) {
    modes = `<p class="scenario-lock-note">Finish chapter ${previous?.chapter ?? ''}, ${previous?.title ?? 'the previous mission'}, to unlock.</p>`;
  } else if (mission.coop) {
    modes = `<div class="scenario-modes">
        ${key('solo', complete ? 'Replay' : 'Solo', complete ? 'solo' : '', ` aria-label="${complete ? 'Replay' : 'Play'} ${mission.title} solo"`)}
        ${key('coop-local', 'Co-op', 'this device', ` title="Two players taking turns on this device" aria-label="Play ${mission.title} co-op on this device"`)}
        ${key('coop-online', authToken ? 'Co-op' : 'Online', authToken ? 'online' : 'log in first', ` title="Creates an online room and an invite link for your wingman" aria-label="Play ${mission.title} co-op online${authToken ? '' : ' (log in first)'}"`)}
      </div>`;
  } else {
    modes = `<div class="scenario-modes">${key('solo', complete ? 'Play again' : 'Start', '', ` aria-label="${complete ? 'Play again' : 'Start'}: ${mission.title}"`)}</div>`;
  }
  const status = complete ? '<span class="scenario-status scenario-status-done">✓ Complete</span>'
    : isNext ? '<span class="scenario-status scenario-status-next">Next up</span>'
      : unlocked ? '' : '<span class="scenario-status scenario-status-locked">🔒 Locked</span>';
  const facts = mission.chapter
    ? `<ul class="scenario-facts" aria-label="Mission details">${getMissionFacts(mission).map((fact) => `<li>${fact}</li>`).join('')}</ul>`
    : '';
  return `<div class="scenario-card${mission.tutorial ? ' scenario-tutorial' : ''}${unlocked ? '' : ' scenario-locked'}${complete ? ' scenario-complete' : ''}${isNext ? ' scenario-next' : ''}" data-mission-card="${mission.id}">
    <div class="scenario-card-head"><span class="scenario-tag">${mission.tag}</span>${status}</div>
    <strong>${mission.title}</strong>
    <span class="scenario-blurb">${mission.blurb}</span>
    ${facts}
    ${modes}
  </div>`;
}

function openScenarioModal() {
  if (!scenarioModal || !scenarioList) return;
  const done = getScenarioProgress();
  const completed = CAMPAIGN_MISSIONS.filter((mission) => done.has(mission.id)).length;
  const next = getNextCampaignMission(done);
  const lights = CAMPAIGN_MISSIONS.map((mission) => {
    const state = done.has(mission.id) ? 'done' : mission === next ? 'next' : isMissionUnlocked(mission, done) ? 'open' : 'locked';
    return `<i class="scenario-light scenario-light-${state}" title="Chapter ${mission.chapter}: ${mission.title}"></i>`;
  }).join('');
  scenarioList.innerHTML = `
    <div class="scenario-section">
      <div class="scenario-section-head"><strong>Training</strong></div>
      <div class="scenario-grid">${renderMissionCard(TUTORIAL_MISSION, done)}</div>
    </div>
    <div class="scenario-section">
      <div class="scenario-section-head"><strong>Campaign: ${CAMPAIGN_NAME}</strong>
        <span class="scenario-progress"><span class="scenario-lights" aria-hidden="true">${lights}</span>${completed} of ${CAMPAIGN_MISSIONS.length} complete${completed === CAMPAIGN_MISSIONS.length ? ': campaign won' : ''}</span>
        <span class="scenario-section-note">Play each mission solo, or co-op with a friend.</span></div>
      <div class="scenario-grid">${CAMPAIGN_MISSIONS.map((mission) => renderMissionCard(mission, done, next?.id)).join('')}</div>
    </div>`;
  scenarioModal.classList.add('visible');
  scenarioModal.setAttribute('aria-hidden', 'false');
  // Once the campaign is under way, open on the mission that's next rather than the tutorial.
  scenarioList.scrollTop = 0;
  if (next && completed > 0) {
    const card = scenarioList.querySelector(`[data-mission-card="${next.id}"]`);
    if (card) scenarioList.scrollTop = Math.max(0, card.getBoundingClientRect().top - scenarioList.getBoundingClientRect().top - 8);
  }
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
function didTutorialPlayerAttack(state) {
  return (state.log || []).some((line) => /^Player 1 [a-z_]+ attacked/.test(line));
}

const TUTORIAL_STEPS = [
  {
    title: 'Select a ship',
    hint: 'Tap the glowing stack, then pick the Destroyer.',
    text: 'Your fleet is <b>black</b> and starts stacked at your shipyard. Tap the glowing stack and choose the <b>Destroyer</b> from the list.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 1 && unit.type === 'destroyer'),
    done: (state) => getSelectedUnit(state)?.owner === 1,
  },
  {
    title: 'Move',
    hint: 'Tap an outlined tile toward the enemy frigate.',
    text: 'Outlined tiles show where it can sail this turn. Move toward the enemy <b>frigate</b>.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    // Firing first passes it too (the whole stack is in range of the frigate from the start):
    // the coach used to keep asking for a move toward a frigate that was already sunk.
    done: (state) => state.units.some((unit) => unit.owner === 1 && unit.movedThisTurn) || didTutorialPlayerAttack(state),
  },
  {
    title: 'Read the threat',
    hint: 'Deselect, then tap the enemy frigate to see its reach.',
    text: 'With nothing selected, tap (or hover) the enemy frigate. The <b>red striped zone</b> is everywhere it could hit next turn.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    // Firing at the frigate first (or sinking it, which leaves nothing to read) passes this
    // step too: the coach used to wait here for good.
    done: (state) => Boolean(threatPreviewUnitId || hoverThreatUnitId) || didTutorialPlayerAttack(state)
      || !state.units.some((unit) => unit.owner === 2 && unit.type === 'frigate' && unit.hp > 0),
    skippable: true,
  },
  {
    title: 'Open fire',
    hint: 'Select a ship in range, tap the frigate, press Fire.',
    text: 'Select a ship in range, then tap the frigate. The card shows your dice, sink chance and return fire, and lists every unit that can join the volley. Press <b>Fire</b>. Out of range? End the phase and close in next turn.',
    highlight: (state) => state.units.filter((unit) => unit.owner === 2 && unit.type === 'frigate'),
    done: (state) => didTutorialPlayerAttack(state),
    skippable: true,
  },
  {
    title: 'End the action phase',
    hint: 'Ships done? Press End Phase.',
    text: 'When your ships are done, press <b>End Phase</b>.',
    highlightSelector: '#end-turn-button',
    done: (state) => state.phase === 'build' || state.activePlayer !== 1,
  },
  {
    title: 'Build',
    hint: 'Buy at the shipyard, then press End Turn.',
    text: 'In the build phase, spend your bank at the shipyard: new ships, torpedoes, flares and more. Then press <b>End Turn</b> to let the enemy move.',
    highlightSelector: '#end-turn-button',
    done: (state) => state.activePlayer !== 1,
  },
  {
    title: 'You have the conn',
    hint: 'Move, fire, build. Sink the enemy carrier to win.',
    text: 'That is the loop: move, fire, build. Capture islands for income and <b>sink the enemy carrier</b> to win. On phones, pinch to zoom and swipe up the unit sheet for stats.',
    final: true,
  },
];

/** The coach is asking for the enemy frigate's threat zone ("Read the threat"). */
function isTutorialThreatStep() {
  return Boolean(activeScenario?.tutorial && TUTORIAL_STEPS[activeScenario.step]?.title === 'Read the threat');
}

const tutorialCoach = document.createElement('div');
tutorialCoach.className = 'tutorial-coach hidden';
tutorialCoach.setAttribute('role', 'status');
document.body.append(tutorialCoach);

/* The card is redrawn on every render; only touch the DOM when its content changes,
   so VoiceOver doesn't re-read it and a key isn't swapped out under a finger. */
let tutorialCoachMarkup = '';
function setTutorialCoachMarkup(html) {
  if (html === tutorialCoachMarkup) return;
  tutorialCoachMarkup = html;
  tutorialCoach.innerHTML = html;
}

/* Phone portrait: when the full card would sit on the board, it folds to a slim strip
   (step, title, one-line hint, More) and the board is fitted below it (22h-board-fit.js).
   More opens the full card over the board until Less or the next step. */
let tutorialCoachExpanded = false;
let tutorialCoachShownStep = null;
let tutorialCoachReserveBottom = 0; // viewport y the board stays below, or 0

function fitTutorialCoach() {
  const portrait = typeof isPortraitPhoneGame === 'function' && isPortraitPhoneGame();
  // A mission briefing folds the same way: it used to stay full over the board, and once a
  // ship was tapped (the board rises for its card) it hid most of the board at 393x660.
  const tutorialStep = tutorialCoach.dataset.mode === 'tutorial' || tutorialCoach.dataset.mode === 'briefing';
  const shown = !tutorialCoach.classList.contains('hidden') && Boolean(boardGrid?.isConnected);
  if (shown && isLandscapeRailGame()) {
    fitTutorialCoachInRail(tutorialCoach.dataset.mode === 'tutorial');
    return;
  }
  clearTutorialCoachRail();
  placeTutorialCoachUnderCards(portrait && shown);
  if (!portrait || !tutorialStep || !shown) {
    tutorialCoach.classList.remove('coach-compact', 'coach-open');
    tutorialCoachReserveBottom = 0;
    return;
  }
  // Full card when the board still gets its full width below it; else the folded strip.
  // (Measured against the board's width-fit size, not its current size, so the choice
  // doesn't flip back and forth as the board resizes around the card.)
  tutorialCoach.classList.remove('coach-compact', 'coach-open');
  // The shipyard menu needs the room: fold to the strip while it shows (open or folded,
  // so the board doesn't jump on Hide/Show) and the board rises above it.
  const buildMenuOpen = typeof isBuildPanelShown === 'function' && isBuildPanelShown();
  const fullBottom = tutorialCoach.offsetTop + tutorialCoach.offsetHeight;
  const rows = currentGameState?.grid?.length || 1;
  const cols = currentGameState?.grid?.[0]?.length || rows;
  const wrapWidth = boardGrid.closest('.board-wrap')?.clientWidth || window.innerWidth;
  const fitHeight = Math.min(wrapWidth * (rows / cols), rows * BOARD_MAX_TILE_SIZE);
  const spaceTop = Math.max(getBoardBaseTop() - window.scrollY, fullBottom + BOARD_FIT_MARGIN);
  if (!buildMenuOpen && getPhoneDockTop() - spaceTop - BOARD_FIT_MARGIN * 2 >= fitHeight - 2) {
    tutorialCoachReserveBottom = Math.ceil(fullBottom);
    return;
  }
  tutorialCoach.classList.add('coach-compact');
  tutorialCoachReserveBottom = Math.ceil(tutorialCoach.offsetTop + tutorialCoach.offsetHeight);
  if (tutorialCoachExpanded) tutorialCoach.classList.add('coach-open');
}
window.addEventListener('resize', () => {
  if (!tutorialCoach.classList.contains('hidden')) window.requestAnimationFrame(fitTutorialCoach);
});

/* Phone portrait: the card used to sit at the very top, over the player cards, so a mission's
   briefing (and every guided-game step) hid whose turn it was and each fleet's materials. It
   now takes the phase banner's slot under the cards (the banner only repeats the turn and
   phase there; it waits underneath), the way the turn callout does (22j-turn-callout.js). */
function placeTutorialCoachUnderCards(on) {
  const bank = on ? getVisibleRect('body[data-screen="game"] .bank-row') : null;
  if (!bank) {
    tutorialCoach.classList.remove('coach-under-cards');
    tutorialCoach.style.removeProperty('top');
    tutorialCoach.style.removeProperty('min-height');
    return;
  }
  const banner = getVisibleRect('#pm-phase-banner');
  const top = Math.round(banner ? banner.top : bank.bottom + 8);
  tutorialCoach.classList.add('coach-under-cards');
  tutorialCoach.style.top = `${Math.max(0, top)}px`;
  if (banner) tutorialCoach.style.minHeight = `${Math.round(banner.height)}px`;
  else tutorialCoach.style.removeProperty('min-height');
}

/* Phone held sideways: the board fills the left and the controls stack in a rail on
   the right (08-landscape.css). The card moves into the rail, over the phase banner,
   so it never sits on the board: full when it fits above the unit guide, else the
   folded strip; More opens it down to the action keys (scrolling if it must).
   An open build menu starts below it. Mission briefings show in full there. */
function isLandscapeRailGame() {
  return document.body.dataset.screen === 'game' && typeof isPhoneLandscape === 'function' && isPhoneLandscape();
}

function clearTutorialCoachRail() {
  if (!tutorialCoach.classList.contains('coach-rail')) return;
  tutorialCoach.classList.remove('coach-rail');
  ['top', 'min-height', '--coach-rail-max'].forEach((name) => tutorialCoach.style.removeProperty(name));
  document.body.classList.remove('coach-in-rail');
  document.body.style.removeProperty('--coach-rail-bottom');
}

function getVisibleRect(selector) {
  const element = document.querySelector(selector);
  if (!element || element.classList.contains('hidden') || getComputedStyle(element).display === 'none') return null;
  const rect = element.getBoundingClientRect();
  return rect.height > 0 ? rect : null;
}

function fitTutorialCoachInRail(tutorialStep) {
  tutorialCoachReserveBottom = 0;
  tutorialCoach.classList.add('coach-rail');
  const gap = 6;
  const bank = getVisibleRect('body[data-screen="game"] .bank-row');
  const banner = getVisibleRect('#pm-phase-banner');
  const actions = getVisibleRect('body[data-screen="game"] .actions-grid');
  const guide = getVisibleRect('body[data-screen="game"] .unit-reference-panel');
  const buildOpen = Boolean(getVisibleRect('body[data-screen="game"] .floating-build-panel'));
  // The phase banner's slot (the card stands in for it), else just under the player cards.
  const top = Math.round(banner ? banner.top : (bank ? bank.bottom + gap : gap));
  const actionsTop = actions ? actions.top : window.innerHeight;
  const foldedRoom = Math.max(0, (guide ? Math.min(guide.top, actionsTop) : actionsTop) - gap - top);
  tutorialCoach.style.top = `${top}px`;
  tutorialCoach.style.setProperty('--coach-rail-max', `${Math.max(120, Math.floor(actionsTop - gap - top))}px`);
  if (banner) tutorialCoach.style.minHeight = `${Math.round(banner.height)}px`;
  else tutorialCoach.style.removeProperty('min-height');
  tutorialCoach.classList.remove('coach-compact', 'coach-open');
  if (tutorialStep && (buildOpen || tutorialCoach.offsetHeight > foldedRoom)) {
    tutorialCoach.classList.add('coach-compact');
    if (tutorialCoachExpanded) tutorialCoach.classList.add('coach-open');
  }
  document.body.classList.add('coach-in-rail');
  document.body.style.setProperty('--coach-rail-bottom', `${Math.ceil(top + tutorialCoach.offsetHeight + gap)}px`);
}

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
    tutorialCoachReserveBottom = 0;
    clearTutorialCoachRail();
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
  if (button.dataset.coach === 'toggle') {
    tutorialCoachExpanded = !tutorialCoachExpanded;
  } else if (button.dataset.coach === 'brief') {
    if (currentGameState?.campaignMission) briefedMissionGames.add(getMissionGameKey(currentGameState));
    tutorialCoachExpanded = false;
  } else if (!activeScenario) {
    return;
  } else if (button.dataset.coach === 'next') {
    activeScenario.step += 1;
  } else if (button.dataset.coach === 'close') {
    activeScenario.tutorial = false;
    if (activeScenario.step >= TUTORIAL_STEPS.length - 1) markScenarioComplete('tutorial');
    else showToast('Tutorial ended. Replay it any time from Training.');
  }
  if (currentGameState) updateScenarioOverlay(currentGameState);
});

function updateScenarioOverlay(state) {
  syncWinnerMissionKeys(state);
  document.querySelectorAll('.tutorial-pulse').forEach((element) => element.classList.remove('tutorial-pulse'));
  const mission = state?.campaignMission ? getMission(state.campaignMission) : null;
  if (document.body.dataset.screen !== 'game' || (!activeScenario && !mission)) {
    tutorialCoach.classList.add('hidden');
    fitTutorialCoach();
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
    if (tutorialCoachShownStep !== `brief:${mission.id}`) {
      tutorialCoachShownStep = `brief:${mission.id}`;
      tutorialCoachExpanded = false;
    }
    tutorialCoach.dataset.mode = 'briefing';
    // Folded on a phone (fitTutorialCoach): the title, the mission's one-line goal and More.
    setTutorialCoachMarkup(`
      <div class="coach-head">
        <div class="coach-title">
          <div class="coach-progress">${mission.chapter ? `${CAMPAIGN_NAME} · ${mission.tag}` : mission.tag}</div>
          <strong>${mission.title}</strong>
        </div>
        <button type="button" class="secondary-button coach-toggle" data-coach="toggle" aria-expanded="${tutorialCoachExpanded}">${tutorialCoachExpanded ? 'Less' : 'More'}</button>
      </div>
      <p class="coach-hint">${mission.blurb}</p>
      <p class="coach-text">${mission.briefing}</p>
      ${coopNote}
      <div class="coach-actions"><button type="button" class="coach-primary" data-coach="brief">Begin mission</button></div>`);
    tutorialCoach.classList.remove('hidden');
    fitTutorialCoach();
    return;
  }

  if (!activeScenario || !activeScenario.tutorial) {
    tutorialCoach.classList.add('hidden');
    fitTutorialCoach();
    return;
  }
  // Advance through any steps already satisfied.
  while (activeScenario.step < TUTORIAL_STEPS.length - 1 && TUTORIAL_STEPS[activeScenario.step].done?.(state)) {
    activeScenario.step += 1;
  }
  // Ended the action phase before firing (the card says to close in next turn)? Show the
  // build step for this build phase, then pick "Open fire" back up next turn.
  const buildIndex = TUTORIAL_STEPS.findIndex((entry) => entry.title === 'Build');
  const interlude = state.phase === 'build' && state.activePlayer === 1 && activeScenario.step < buildIndex;
  const stepIndex = interlude ? buildIndex : activeScenario.step;
  const step = TUTORIAL_STEPS[stepIndex];
  if (tutorialCoachShownStep !== stepIndex) {
    tutorialCoachShownStep = stepIndex;
    tutorialCoachExpanded = false;
  }
  const progress = interlude ? 'Training · Build phase' : `Training · ${stepIndex + 1} / ${TUTORIAL_STEPS.length}`;
  tutorialCoach.dataset.mode = 'tutorial';
  setTutorialCoachMarkup(`
    <div class="coach-head">
      <div class="coach-title">
        <div class="coach-progress">${progress}</div>
        <strong>${step.title}</strong>
      </div>
      <button type="button" class="secondary-button coach-toggle" data-coach="toggle" aria-expanded="${tutorialCoachExpanded}">${tutorialCoachExpanded ? 'Less' : 'More'}</button>
    </div>
    <p class="coach-hint">${step.hint}</p>
    <p class="coach-text">${step.text}</p>
    <div class="coach-actions">
      <button type="button" class="secondary-button" data-coach="close">${step.final ? 'Got it' : 'End tutorial'}</button>
      ${step.skippable && !interlude ? '<button type="button" class="secondary-button" data-coach="next">Skip</button>' : ''}
    </div>`);
  tutorialCoach.classList.remove('hidden');
  fitTutorialCoach();
  if (step.highlight) {
    step.highlight(state).forEach((unit) => {
      boardGrid?.querySelectorAll(`[data-unit-id="${unit.id}"]`).forEach((element) => element.classList.add('tutorial-pulse'));
    });
  }
  if (step.highlightSelector) {
    document.querySelector(step.highlightSelector)?.classList.add('tutorial-pulse');
  }
}
