/* ================================================================
 * Premium layer, part 3: the turn. A phase banner, a briefing at the
 * start of your turn, auto-advance when nothing can act, first-time
 * tips, and a friendlier guided first game.
 * ================================================================ */

/* ---------- Phase banner ---------- */
const phaseBanner = document.createElement('div');
phaseBanner.id = 'pm-phase-banner';
phaseBanner.className = 'pm-phase-banner hidden';
phaseBanner.setAttribute('role', 'status');
phaseBanner.setAttribute('aria-live', 'polite');
const bankRowElement = document.querySelector('.board-wrap .bank-row');
bankRowElement?.after(phaseBanner);
let phaseBannerKey = '';

/**
 * Aircraft of this seat left in the air, inside an enemy's reach, that could still move.
 * End Phase is one tap by the owner's request, so this is only a line in the turn banner:
 * a new player's first flight is easily left in the open and shot down in the reply.
 * One answer per state object (the banner is redrawn on every render).
 */
const exposedAircraftCounts = new WeakMap();
function countExposedAircraftThatCanMove(state, seat) {
  if (!state || state.winner || !canInteract(state)) return 0;
  if (exposedAircraftCounts.has(state)) return exposedAircraftCounts.get(state);
  let count = 0;
  try {
    count = state.units.filter((unit) => unit.owner === seat && unit.isAircraft && unit.type !== 'drone'
      && !unit.dockedOnCarrierId && !unit.transportedByUnitId && getUnitStatusLabel(unit) !== 'Acted'
      && getThreatsAgainst(state, unit, unit.row, unit.col).length > 0).length;
  } catch (error) { count = 0; }
  exposedAircraftCounts.set(state, count);
  return count;
}

function getPhaseHint(state) {
  const world = WorldMap.isWorldState(state);
  if (state.phase === 'action') {
    const ready = getReadyUnits(state).length;
    const tail = ready ? ` · ${ready} ready` : ' · everyone has acted';
    // An online room still waiting for a friend: the board was the only sign, and the room's
    // name (to read out to them) is hidden on phones.
    const room = getOpenOnlineSeats(state).length ? getWaitingRoomName() : '';
    if (room) return `${room}: waiting for a friend${tail}`;
    const exposed = world ? 0 : countExposedAircraftThatCanMove(state, state.activePlayer);
    if (exposed) return `${exposed} aircraft in enemy reach can still move: pull back or strike before End Phase.${tail}`;
    return world
      ? `Move armies one territory at a time and attack. Drag from your land to move.${tail}`
      : `Move and fire with your fleet, then End Phase.${tail}`;
  }
  const reinforcements = state.players?.[state.activePlayer]?.reinforcements || 0;
  if (world && reinforcements) return `Place ${reinforcements} Marine${reinforcements === 1 ? '' : 's'} on your land, buy units, regroup once, then End Turn.`;
  if (world) return 'Buy units or Marines for your land, regroup once, then End Turn.';
  return 'Spend your bank at the shipyard, then End Turn.';
}

/**
 * The match objective as one short line for the banner, plus the full rules for
 * when it is tapped. Reads the objective panel's text (renderGame fills it in for
 * every scored mode) and covers the modes that have no panel.
 */
let phaseGoalOpen = false;
function getObjectiveGoal(state) {
  if (hillStatusPanel.classList.contains('visible')) {
    const race = getObjectiveScoreRace(state);
    // Scored modes: the mode's name may shorten, the score beside it never does (on a phone the
    // line read "King of the Hill (Black 2 • Gray (CPU Me…" with Gray's points cut off).
    if (race) return { title: race.name, scores: race.scores, target: race.target, detail: hillStatusLabel.textContent.trim() };
    const title = hillStatusTitle.textContent.trim();
    // Wave modes: the count of enemies left stays whole beside the round, as the carrier count does
    // (on a phone it read "THE GAUNTLET · ROUND 1 OF 10 · 2 ENEMIES …").
    const waves = isGauntletMode(state) ? /^(.*) · (\d+) left$/.exec(title) : null;
    if (waves) {
      return { title: waves[1], badge: `${waves[2]} left`, spoken: `${waves[2]} enem${waves[2] === '1' ? 'y' : 'ies'} left`,
        detail: hillStatusLabel.textContent.trim() };
    }
    return { title, detail: hillStatusLabel.textContent.trim() };
  }
  const viewer = getViewerSeat?.(state) || state.activePlayer;
  if (state.objectiveMode === 'capture_flag') {
    return { title: 'Capture the Flag', detail: 'Steal the enemy flag and bring it back to your own shipyard to win.' };
  }
  if (!state.objectiveMode || state.objectiveMode === 'carrier_elimination') {
    const carriers = (state.units || []).filter((unit) => unit.type === 'carrier' && unit.hp > 0 &&
      isHumanPlayerOwner(unit.owner) && !areOwnersAllied(state, unit.owner, viewer)).length;
    return {
      title: 'Sink the carriers',
      // Kept whole beside the title (it shortened to "… 1 ENEMY CARRIER L…" on a 320 px phone).
      badge: `${carriers} left`,
      spoken: `${carriers} enemy carrier${carriers === 1 ? '' : 's'} left`,
      // A mission fleet sent out without a carrier (Wolfpack) is beaten only when its last ship goes.
      detail: (state.carrierlessPlayers || []).includes(viewer)
        ? 'Sink every enemy aircraft carrier to win. You have no carrier this mission: you are beaten only if every ship of yours is sunk.'
        : 'Sink every enemy aircraft carrier to win. Their other ships can keep fighting, but a fleet without a carrier is beaten.',
    };
  }
  return null;
}

phaseBanner.addEventListener('click', (event) => {
  const goal = event.target instanceof Element ? event.target.closest('.pm-pb-goal') : null;
  if (!goal) return;
  phaseGoalOpen = !phaseGoalOpen;
  phaseBannerKey = '';
  if (currentGameState) {
    renderPhaseBanner(currentGameState);
    positionPhaseBannerInRail();
  }
});

/** Points modes: each fleet's score and the target, or null for modes that aren't a race to points. */
function getObjectiveScoreRace(state) {
  let race = null;
  if (isKingOfTheHillMode(state) && state.hill) race = { name: 'King of the Hill', record: state.hillPoints, target: state.hill.pointsToWin ?? 5 };
  else if (isPirateKillerMode(state)) race = { name: 'Pirate Killer', record: state.piratePoints, target: 10 };
  else if (isSmearEngineerMode(state)) race = { name: 'Smear the Engineer', record: state.flagPoints, target: 5 };
  if (!race) return null;
  const scores = getPlayerNumbersFromState(state).map((seat) => ({ seat, points: Number(race.record?.[seat]) || 0 }));
  return { name: race.name, scores, target: race.target };
}

/** The score as a coloured dot and points per fleet ("● 2 ● 0 /5"); names go to screen readers and the title. */
function renderGoalScore(goal) {
  if (!goal.scores?.length) return '';
  const spoken = goal.scores.map(({ seat, points }) => `${getShortSeatName(seat)} ${points}`).join(', ');
  return `<span class="pm-goal-score" aria-label="${escapeHtml(`${spoken}, first to ${goal.target}`)}">` +
    goal.scores.map(({ seat, points }) => `<b aria-hidden="true"><i style="background:${getSeatColor(seat)}"></i>${points}</b>`).join('') +
    `<small aria-hidden="true">/${goal.target}</small></span>`;
}

/** A seat's name without its bracketed part: "Gray (CPU Medium)" -> "Gray". */
function getShortSeatName(seat) {
  return String(getSeatName(seat) || '').replace(/\s*\([^()]*\)$/, '') || getTeamName(seat);
}

function renderPhaseGoal(state) {
  const goal = getObjectiveGoal(state);
  if (!goal || !goal.title) return '';
  const tip = goal.scores ? `${goal.scores.map(({ seat, points }) => `${getShortSeatName(seat)} ${points}`).join(' · ')} (first to ${goal.target}). ${goal.detail || ''}` : (goal.detail || '');
  return `<button type="button" class="pm-pb-goal" aria-expanded="${phaseGoalOpen}" title="${escapeHtml(tip.trim())}">` +
    `<span class="pm-goal-mark" aria-hidden="true"></span><span class="pm-goal-text">${escapeHtml(goal.title)}</span>${renderGoalScore(goal)}` +
    (goal.badge ? `<span class="pm-goal-score" aria-label="${escapeHtml(goal.spoken || goal.badge)}"><span aria-hidden="true">${escapeHtml(goal.badge)}</span></span>` : '') +
    `<span class="pm-goal-more" aria-hidden="true">${phaseGoalOpen ? '▴' : '▾'}</span></button>` +
    (phaseGoalOpen && goal.detail ? `<div class="pm-pb-goal-detail">${escapeHtml(goal.detail)}</div>` : '');
}

function renderPhaseBanner(state) {
  const show = Boolean(state) && document.body.dataset.screen === 'game' && !state.winner;
  phaseBanner.classList.toggle('hidden', !show);
  if (!show) return;
  const mine = canInteract(state);
  const actor = getSeatName(state.activePlayer);
  const goalHtml = renderPhaseGoal(state);
  const activeSeatOpen = !mine && getOpenOnlineSeats(state).includes(state.activePlayer);
  const key = `${state.turn}|${state.activePlayer}|${state.phase}|${mine}|${getPhaseHint(state)}|${goalHtml}|${activeSeatOpen}`;
  if (key === phaseBannerKey) return;
  const phaseChanged = phaseBannerKey.split('|').slice(0, 3).join('|') !== key.split('|').slice(0, 3).join('|');
  phaseBannerKey = key;
  phaseBanner.style.setProperty('--pm-color', getSeatColor(state.activePlayer));
  phaseBanner.classList.toggle('theirs', !mine);
  phaseBanner.classList.toggle('light-team', getTeamClass(state.activePlayer) === 'team-grey');
  phaseBanner.innerHTML = mine
    ? `<div class="pm-pb-top">
        <span class="pm-pb-who"><i></i>${escapeHtml(actor)}<span class="pm-pb-turn"> · Turn ${state.turn || 1}</span></span>
        <span class="pm-pb-steps">
          <b class="${state.phase === 'action' ? 'on' : 'done'}"><span class="n">1 </span>Action</b><em>›</em><b class="${state.phase === 'build' ? 'on' : ''}"><span class="n">2 </span>Build</b>
        </span>
      </div>
      <div class="pm-pb-hint">${escapeHtml(getPhaseHint(state))}</div>${goalHtml}`
    : activeSeatOpen
      ? `<div class="pm-pb-top">
        <span class="pm-pb-who"><i></i>${escapeHtml(getPossessiveName(getTeamName(state.activePlayer)))} seat is open</span>
        <span class="pm-pb-wait"><s></s><s></s><s></s></span>
      </div>
      <div class="pm-pb-hint">Waiting for a friend to join ${escapeHtml(getWaitingRoomName())}.</div>${goalHtml}`
      : `<div class="pm-pb-top">
        <span class="pm-pb-who"><i></i>${escapeHtml(actor)} is ${state.phase === 'build' ? 'building' : 'moving'}</span>
        <span class="pm-pb-wait"><s></s><s></s><s></s></span>
      </div>${goalHtml}`;
  if (phaseChanged) pulseElement(phaseBanner, 'pm-banner-in', 700);
}

function positionPhaseBannerInRail() {
  // Tablets and desktops: the banner floats over the top of the board area; push
  // the board down by however much the banner reaches past the player cards.
  if (!isPhoneLayout() && document.body.dataset.screen === 'game') {
    const current = parseFloat(boardGrid.style.marginTop) || 0;
    const visible = !phaseBanner.classList.contains('hidden');
    let reach = visible ? phaseBanner.getBoundingClientRect().bottom : 0;
    // Upright tablets (22o-tall-layout.js): the board is narrower than the window, so it also
    // clears the first player's column (phase chips, room label, Log key) on its left.
    const firstSlot = document.body.classList.contains('tall-band') ? bankRowElement?.querySelector('.bank-slot.player-1') : null;
    if (firstSlot?.getClientRects().length) reach = Math.max(reach, firstSlot.getBoundingClientRect().bottom);
    const overlap = reach ? reach + 6 - (getBoardLayoutRect().top - current) : 0;
    const push = Math.max(0, Math.round(overlap));
    if (push !== current) boardGrid.style.marginTop = push ? `${push}px` : '';
  } else if (boardGrid.style.marginTop && !isPortraitPhoneGame()) {
    // Portrait phones: the margin is the board's centring offset (22h-board-fit.js).
    boardGrid.style.marginTop = '';
  }
  if (!isPhoneLandscape() || !bankRowElement) {
    phaseBanner.style.top = '';
    return;
  }
  const bottom = bankRowElement.getBoundingClientRect().bottom;
  phaseBanner.style.top = `${Math.round(bottom + 6)}px`;
}

onPremiumRender((state) => {
  renderPhaseBanner(state);
  positionPhaseBannerInRail();
  window.requestAnimationFrame(() => {
    syncBoardDockClearance();
    syncBattleDock();
    // Wait for the unit card to settle at its new height before scrolling.
    window.setTimeout(() => {
      syncBoardDockClearance();
      syncBattleDock();
      if (!document.body.classList.contains('battle-dock')) revealSelectedUnitAboveDock(currentGameState);
    }, 220);
  });
});
window.addEventListener('resize', positionPhaseBannerInRail);

/* ---------- Turn-start briefing ---------- */
const briefingCard = document.createElement('div');
briefingCard.className = 'pm-briefing hidden';
briefingCard.setAttribute('role', 'dialog');
briefingCard.setAttribute('aria-label', 'Turn briefing');
document.body.append(briefingCard);
/* What each seat could see when its last turn ended, to report what changed. */
const seatSnapshots = new Map();
/* Turns already briefed, remembered across visits so reopening a game mid-turn doesn't brief again. */
const BRIEFED_TURNS_KEY = 'nw-briefed-turns';
function hasBriefedTurn(key) {
  try {
    return JSON.parse(window.localStorage.getItem(BRIEFED_TURNS_KEY) || '[]').includes(key);
  } catch (error) {
    return false;
  }
}
function rememberBriefedTurn(key) {
  try {
    const keys = JSON.parse(window.localStorage.getItem(BRIEFED_TURNS_KEY) || '[]').filter((entry) => entry !== key);
    keys.push(key);
    window.localStorage.setItem(BRIEFED_TURNS_KEY, JSON.stringify(keys.slice(-60)));
  } catch (error) {
    /* storage unavailable: fine */
  }
}

function snapshotForSeat(state, seat) {
  return {
    turn: state.turn,
    units: new Map(state.units.filter((unit) => unit.owner === seat).map((unit) => [unit.id, { type: unit.type, hp: unit.hp }])),
    islands: (state.islands || []).map((island, index) => ({ key: getIslandKey(island, index), owner: island.owner || null, name: island.territoryName || null })),
    bank: state.players?.[seat]?.bank ?? 0,
  };
}

function countThreatenedUnits(state, seat) {
  const viewers = getVisibilityPerspectivePlayers(state);
  const threatened = new Set();
  const enemies = state.units.filter((unit) => unit.owner !== 'neutral' && !areOwnersAllied(state, unit.owner, seat)
    && !unit.transportedByUnitId && !unit.dockedOnCarrierId && isUnitVisibleToPlayers(state, unit, viewers));
  enemies.slice(0, 80).forEach((enemy) => {
    try {
      getAttackableTargets(enemy, state).forEach((target) => {
        if (target.owner === seat) threatened.add(target.id);
      });
    } catch (error) {
      /* units with odd rules: ignore */
    }
  });
  return threatened.size;
}

function buildBriefingLines(state, seat) {
  const lines = [];
  const previous = seatSnapshots.get(seat);
  const world = WorldMap.isWorldState(state);
  const bank = state.players?.[seat]?.bank ?? 0;
  if (previous) {
    const income = bank - previous.bank;
    if (income > 0) lines.push({ icon: '💰', text: `+${income} materials came in · bank ${bank}`, tone: 'good' });
    else lines.push({ icon: '💰', text: `Bank ${bank}`, tone: '' });
    const lost = [];
    const hurt = [];
    const nowById = new Map(state.units.map((unit) => [unit.id, unit]));
    previous.units.forEach((info, id) => {
      const now = nowById.get(id);
      if (!now) lost.push(UNIT_LABELS[info.type] || info.type);
      else if (now.hp < info.hp) hurt.push(UNIT_LABELS[info.type] || info.type);
    });
    if (lost.length) {
      const counts = lost.reduce((map, name) => map.set(name, (map.get(name) || 0) + 1), new Map());
      lines.push({ icon: '💥', text: `Lost ${lost.length}: ${Array.from(counts).map(([name, count]) => (count > 1 ? `${count}× ${name}` : name)).join(', ')}`, tone: 'bad' });
    }
    if (hurt.length) lines.push({ icon: '🩹', text: `Damaged: ${hurt.slice(0, 3).join(', ')}${hurt.length > 3 ? ` +${hurt.length - 3}` : ''}`, tone: 'warn' });
    const before = new Map(previous.islands.map((island) => [island.key, island]));
    const taken = [];
    const gained = [];
    (state.islands || []).forEach((island, index) => {
      const was = before.get(getIslandKey(island, index));
      if (!was || was.owner === (island.owner || null)) return;
      if (was.owner === seat) taken.push(island.territoryName || 'an island');
      else if (island.owner === seat) gained.push(island.territoryName || 'an island');
    });
    if (taken.length) lines.push({ icon: '🏴', text: `Enemy took ${taken.slice(0, 3).join(', ')}${taken.length > 3 ? ` +${taken.length - 3}` : ''}`, tone: 'bad' });
    if (gained.length) lines.push({ icon: '🚩', text: `You hold ${gained.slice(0, 3).join(', ')}`, tone: 'good' });
    if (!lost.length && !hurt.length && !taken.length) lines.push({ icon: '🌊', text: 'Quiet night: no losses since your last turn.', tone: 'good' });
  } else {
    lines.push({ icon: '💰', text: `Bank ${bank}`, tone: '' });
    if ((state.turn || 1) <= 1) lines.push({ icon: '🎯', text: getOpeningGoal(state), tone: '' });
  }
  if (world) {
    const reinforcements = state.players?.[seat]?.reinforcements || 0;
    if (reinforcements) {
      const bonus = WorldMap.getContinentBonus(state, seat, areOwnersAllied);
      const names = bonus.continents.map((continent) => `${WorldMap.CONTINENT_NAMES[continent]} +${bonus.amounts?.[continent] ?? WorldMap.CONTINENT_BONUS[continent]}`).join(', ');
      lines.push({ icon: '🎖', text: `${reinforcements} Marines to place${names ? ` (${names})` : ''}`, tone: 'good' });
    }
    const held = (state.islands || []).filter((island) => island.territoryId && island.owner === seat).length;
    const total = (state.islands || []).filter((island) => island.territoryId).length;
    lines.push({ icon: '🗺', text: `You hold ${held} of ${total} territories`, tone: '' });
  }
  const threatened = countThreatenedUnits(state, seat);
  if (threatened) lines.push({ icon: '⚠️', text: `${threatened} of your units ${threatened === 1 ? 'is' : 'are'} within enemy reach`, tone: 'warn' });
  return lines;
}

function getOpeningGoal(state) {
  if (WorldMap.isWorldState(state) && WorldMap.usesLegacyWorldRules(state)) return 'Goal: hold every territory, or wipe out every enemy.';
  const goals = {
    carrier_elimination: 'Goal: sink every enemy aircraft carrier.',
    domination: 'Goal: wipe out every enemy unit.',
    capture_flag: 'Goal: steal the enemy flag and bring it home.',
    king_of_hill: 'Goal: hold the Hill to score points.',
    smear_engineer: 'Goal: carry the engineer flag on a lone ship.',
    pirate_killer: 'Goal: sink the most pirates.',
    zombie: 'Goal: survive the zombie fleet.',
    gauntlet: 'Goal: survive every wave.',
    harbor_town: 'Goal: take and hold Harbor Town.',
  };
  const goal = goals[state.objectiveMode] || 'Goal: destroy the enemy fleet.';
  return WorldMap.isWorldState(state) ? `${goal.replace(/\.$/, '')}, or hold every territory.` : goal;
}

function showTurnBriefing(state, seat) {
  const lines = buildBriefingLines(state, seat);
  const passAndPlay = getViewerPlayers(state).length > 1;
  const replay = getAvailableTurnReplay(seat);
  const replayEvents = replay ? getTurnReplayEventCount(replay.steps) : 0;
  briefingCard.style.setProperty('--pm-color', getSeatColor(seat));
  briefingCard.innerHTML = `
    <div class="pm-brief-head">
      <span class="pm-brief-kicker">${passAndPlay ? `${escapeHtml(getSeatName(seat))}'s turn` : 'Your turn'} · Turn ${state.turn || 1}</span>
      <strong>${seatSnapshots.has(seat) ? 'Since your last turn' : ((state.turn || 1) > 1 ? 'Situation report' : 'Opening orders')}</strong>
    </div>
    <ul>${lines.map((line) => `<li class="${line.tone}"><span>${line.icon}</span>${escapeHtml(line.text)}</li>`).join('')}</ul>
    ${replayEvents ? `<button type="button" class="secondary-button pm-brief-replay" data-brief="replay"><span aria-hidden="true">▶</span> Replay their turn <small>${replayEvents} ${replayEvents === 1 ? 'event' : 'events'}</small></button>` : ''}
    <div class="pm-brief-actions">
      <button type="button" class="secondary-button" data-brief="off">Don't show</button>
      <button type="button" data-brief="go">To battle</button>
    </div>`;
  briefingCard.classList.remove('hidden', 'out');
  pulseElement(briefingCard, 'pm-brief-in', 500);
  // A tip already showing steps aside until the briefing closes.
  if (activeTipId && activeTipId !== 'waiting' && !tipBubble.classList.contains('hidden')) {
    tipQueue.unshift(activeTipId);
    tipBubble.classList.add('hidden');
    activeTipId = null;
  }
}

function hideTurnBriefing() {
  if (briefingCard.classList.contains('hidden')) return;
  briefingCard.classList.add('out');
  window.setTimeout(() => {
    briefingCard.classList.add('hidden');
    if (!activeTipId && tipQueue.length) showNextTip();
  }, 220);
}

briefingCard.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-brief]') : null;
  if (!button) return;
  if (button.dataset.brief === 'replay') {
    briefingCard.classList.add('hidden');
    startTurnReplay();
    return;
  }
  if (button.dataset.brief === 'off') {
    setPremiumPref('briefing', false);
    showToast('Turn briefings off. Turn them back on in Settings.');
  }
  hideTurnBriefing();
});
boardGrid?.addEventListener('pointerdown', hideTurnBriefing);

onPremiumStateChange((before, after) => {
  if (!after) return;
  if (!canInteract(after) || after.winner) hideTurnBriefing();
  // Remember what each of your seats could see as its turn ends.
  if (before && before.activePlayer !== after.activePlayer && getViewerPlayers(after).includes(before.activePlayer)) {
    seatSnapshots.set(before.activePlayer, snapshotForSeat(before, before.activePlayer));
  }
  if (before && before.turn > after.turn) seatSnapshots.clear();
  const seat = after.activePlayer;
  const key = `${getGameEpochKey()}|${after.turn}|${seat}`;
  const turnStarted = !before || before.activePlayer !== seat || before.turn !== after.turn;
  if (!turnStarted || after.winner || after.phase !== 'action' || !canInteract(after) || hasBriefedTurn(key)) return;
  // Turn 1 has nothing to report yet, and the "Now acting" banner (or a mission card) already opens the game.
  if ((after.turn || 1) <= 1) return;
  rememberBriefedTurn(key);
  if (!premiumPrefs.briefing || premiumQuiet || activeScenario?.tutorial || document.body.dataset.screen !== 'game') return;
  window.setTimeout(() => {
    if (activeScenario?.tutorial || !currentGameState || !canInteract(currentGameState)) return;
    if (currentGameState === after || (currentGameState?.activePlayer === seat && currentGameState?.turn === after.turn)) {
      // The pass & play cover and a replay of their turn playing by itself come first; the briefing follows them.
      deferUntilHandoffEnds(() => deferUntilTurnReplayEnds(() => {
        if (currentGameState && !currentGameState.winner && currentGameState.activePlayer === seat && currentGameState.turn === after.turn && canInteract(currentGameState)) {
          showTurnBriefing(currentGameState, seat);
        }
      }));
    }
  }, 450);
});

/* ---------- Auto-advance when nothing can act ---------- */
const autoAdvanceChip = document.createElement('div');
autoAdvanceChip.className = 'pm-auto-advance hidden';
autoAdvanceChip.setAttribute('role', 'status');
document.body.append(autoAdvanceChip);
let autoAdvanceTimer = null;
let autoAdvanceKey = null;
const autoAdvanceDeclined = new Set();

function cancelAutoAdvance() {
  window.clearTimeout(autoAdvanceTimer);
  autoAdvanceTimer = null;
  autoAdvanceKey = null;
  autoAdvanceChip.classList.add('hidden');
}

/* Stricter than "ready": a ship that moved but can still fire, or a plane still on its carrier, counts. */
const stillActCache = new WeakMap();
function canAnyUnitStillAct(state) {
  if (stillActCache.has(state)) return stillActCache.get(state);
  const answer = state.units.some((unit) => {
    if (unit.owner !== state.activePlayer || !isOwnUnit(unit) || unit.hp <= 0) return false;
    if (['mine', 'iceberg', 'flag_bridge', 'dock', 'tower'].includes(unit.type)) return false;
    try {
      if (!unit.attackedThisTurn && canUnitInitiateManualAttack(unit) && getAttackableTargets(unit, state).length > 0) return true;
      return findReachableTiles(unit, state).validMoves.some(([row, col]) => row !== unit.row || col !== unit.col);
    } catch (error) {
      return true; // unsure: let the player decide
    }
  });
  stillActCache.set(state, answer);
  return answer;
}

function getAutoAdvanceReason(state) {
  if (!premiumPrefs.autoAdvance || premiumQuiet || !state || state.winner || !canInteract(state)) return null;
  if (activeScenario?.tutorial || combatResolutionAnimationActive) return null;
  if (isHandoffShowing()) return null;
  if (typeof armySheet !== 'undefined' && armySheet) return null;
  if (getSelectedUnit(state) || pendingBuildPlacementUnitType || pendingSpecialWeaponAction) return null;
  if (state.players?.[state.activePlayer]?.reinforcements) return null;
  if (typeof selectedArmy !== 'undefined' && selectedArmy) return null;
  if (state.phase === 'action') {
    if (skippedReadyIds.size > 0) return null;
    return canAnyUnitStillAct(state) ? null : 'Nothing left to move';
  }
  if (state.phase === 'build') {
    if ((state.players?.[state.activePlayer]?.bank ?? 0) > 0) return null;
    if (typeof canOfferRegroup === 'function' && canOfferRegroup(state)) return null;
    return 'No materials to spend';
  }
  return null;
}

function syncAutoAdvance(state) {
  const reason = getAutoAdvanceReason(state);
  const key = reason ? `${getGameEpochKey()}|${state.turn}|${state.activePlayer}|${state.phase}` : null;
  if (!reason || autoAdvanceDeclined.has(key)) {
    cancelAutoAdvance();
    return;
  }
  if (autoAdvanceKey === key) return;
  cancelAutoAdvance();
  autoAdvanceKey = key;
  const next = state.phase === 'action' ? 'Build phase' : 'Ending turn';
  autoAdvanceChip.innerHTML = `<span>${escapeHtml(reason)} · ${next}…</span><button type="button">Wait</button><i></i>`;
  autoAdvanceChip.classList.remove('hidden');
  pulseElement(autoAdvanceChip, 'pm-chip-in', 400);
  autoAdvanceTimer = window.setTimeout(() => {
    const live = currentGameState;
    autoAdvanceChip.classList.add('hidden');
    autoAdvanceTimer = null;
    if (live && getAutoAdvanceReason(live) && `${getGameEpochKey()}|${live.turn}|${live.activePlayer}|${live.phase}` === key) endTurn();
  }, 1800);
}

autoAdvanceChip.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('button')) return;
  if (autoAdvanceKey) autoAdvanceDeclined.add(autoAdvanceKey);
  cancelAutoAdvance();
});
onPremiumRender((state) => window.setTimeout(() => syncAutoAdvance(currentGameState || state), 0));

/* ---------- First-time tips ---------- */
const tipBubble = document.createElement('div');
tipBubble.className = 'pm-tip hidden';
tipBubble.setAttribute('role', 'note');
document.body.append(tipBubble);
let activeTipId = null;
const tipQueue = [];

const FIRST_TIPS = {
  fleet: { title: 'Your fleet', text: 'Your whole fleet starts stacked on one square: the one glowing amber. Tap it to pick a ship, or move them all together.' },
  select: { title: 'Moving', text: 'Highlighted squares show where this unit can go. Red targets can be attacked. Tap one to see the odds first.' },
  undo: { title: 'Changed your mind?', text: 'Undo takes back your last move, landing, Marine placement or regroup, as long as nothing was revealed.' },
  build: { title: 'Build phase', text: 'Spend materials at your shipyard. New units appear next to it and can act next turn.' },
  landing: { title: 'Marines ashore', text: 'Marines who land on an island nobody holds take it for your fleet. It pays materials once it has a harbor (2 materials): build one in your build phase while the Marines are still on it, or with an Amphibious Assault Ship beside it.' },
  capture: { title: 'Territory taken', text: 'An island with your harbor pays its number in materials every turn. Take more with Build harbor on an Amphibious Assault Ship beside one (2 materials).' },
  world: { title: 'World map', text: 'Troops move one territory at a time and cross water only on the dashed sea lanes. Drag from your land to another territory to move or attack.' },
  risk: { title: 'Risk battles', text: 'Attackers roll up to 3 dice, defenders up to 2. Highest dice are compared, and ties go to the defender. Blitz keeps rolling for you.' },
  continent: { title: 'Continent bonus', text: 'Holding a whole continent pays the badge on the map in extra Marines every turn. Teammates share a continent they hold together.' },
  zoom: { title: 'Zoom', text: 'Use + and − (or pinch) to zoom. While zoomed, the overview map in the corner shows where you are; tap it to jump.' },
  danger: { title: 'Red numbers', text: 'A red number on a square counts the enemy units that could hit you there next turn. Fewer is safer. Press and hold a number to see which enemies.' },
  enemy: { title: 'Enemy turn', text: 'Red arrows show every attack. The camera follows the action while you watch.' },
};

/* Tips about one moment of play step aside when the game moves past it: the Undo tip
   left up after End Phase covered the score and phase cards through the build phase, with
   the Build phase tip (the one that mattered then) waiting behind it. A tip that goes stale
   while queued is dropped; it comes back the next time it fits. */
const TIP_FITS = {
  fleet: (state) => canInteract(state) && state.phase === 'action' && !getSelectedUnit(state) && !selectedConvoyUnitIds,
  select: (state) => canInteract(state) && state.phase !== 'build',
  undo: (state) => canInteract(state) && state.phase !== 'build',
  landing: (state) => canInteract(state) && state.phase !== 'build',
  danger: (state) => canInteract(state) && state.phase !== 'build' && Boolean(getSelectedUnit(state) || selectedConvoyUnitIds),
  build: (state) => canInteract(state) && state.phase === 'build',
  enemy: (state) => !canInteract(state),
};

function doesTipFit(id, state = currentGameState) {
  return !state || state.winner ? false : !TIP_FITS[id] || TIP_FITS[id](state);
}

function queueTip(id) {
  if (!premiumPrefs.tips || premiumQuiet || premiumProfile.tipsSeen[id] || tipQueue.includes(id) || activeTipId === id) return;
  if (activeScenario?.tutorial) return;
  tipQueue.push(id);
  if (!activeTipId) showNextTip();
}

function isBriefingOpen() {
  // The their-turn replay counts too: tips wait for it.
  return !briefingCard.classList.contains('hidden') || isTurnReplayBusy();
}

function showNextTip() {
  // One card at a time: tips wait for the briefing to close.
  if (isBriefingOpen() || document.body.dataset.screen !== 'game') {
    activeTipId = activeTipId || 'waiting';
    window.setTimeout(() => {
      if (activeTipId === 'waiting') activeTipId = null;
      if (!activeTipId && tipQueue.length) showNextTip();
    }, 900);
    return;
  }
  let id = tipQueue.shift();
  while (id && !doesTipFit(id)) id = tipQueue.shift();
  if (!id) {
    activeTipId = null;
    tipBubble.classList.add('hidden');
    return;
  }
  activeTipId = id;
  premiumProfile.tipsSeen[id] = Date.now();
  saveProfile();
  const tip = FIRST_TIPS[id];
  tipBubble.innerHTML = `<span class="pm-tip-badge">Tip</span><strong>${escapeHtml(tip.title)}</strong><p>${escapeHtml(tip.text)}</p>
    <div><button type="button" class="secondary-button" data-tip="off">No more tips</button><button type="button" data-tip="ok">Got it</button></div>`;
  tipBubble.classList.remove('hidden');
  placeTipBubble();
  schedulePlaceTipBubble();
  pulseElement(tipBubble, 'pm-tip-in', 400);
}

/* Phone portrait: a tip never sits on the board. It takes the bottom slot (over the unit
   guide, above the action keys) when that is clear of the board, otherwise the top slot
   (over the score and phase cards). While the shipyard menu is up it always goes to the top,
   so it never covers the keys you build with. If neither slot clears the board (a short
   phone with the player cards tucked away) it takes the one that covers less, in its
   compact form. */
function getTipBoardOverlap(boardRect) {
  const rect = tipBubble.getBoundingClientRect();
  if (!rect.height) return 0;
  const top = Math.max(rect.top, boardRect.top, 0);
  const bottom = Math.min(rect.bottom, boardRect.bottom, window.innerHeight);
  return Math.max(0, bottom - top);
}

function placeTipBubble() {
  const shown = !tipBubble.classList.contains('hidden');
  const portrait = shown && typeof isPortraitPhoneGame === 'function' && isPortraitPhoneGame();
  const boardRect = portrait && boardGrid?.isConnected ? getBoardLayoutRect() : null;
  if (!portrait || !boardRect?.height) {
    tipBubble.classList.remove('pm-tip-top', 'pm-tip-compact');
    return;
  }
  tipBubble.classList.remove('pm-tip-compact');
  if (isBuildPanelShown()) {
    tipBubble.classList.add('pm-tip-top');
    if (getTipBoardOverlap(boardRect) > 0) tipBubble.classList.add('pm-tip-compact');
    return;
  }
  tipBubble.classList.remove('pm-tip-top');
  const bottomOverlap = getTipBoardOverlap(boardRect);
  if (!bottomOverlap) {
    // The bottom slot is over the selected unit's stats and keys: take less of them.
    if (currentGameState && (getSelectedUnit(currentGameState) || selectedConvoyUnitIds)) tipBubble.classList.add('pm-tip-compact');
    return;
  }
  tipBubble.classList.add('pm-tip-top');
  const topOverlap = getTipBoardOverlap(boardRect);
  if (!topOverlap) return;
  tipBubble.classList.add('pm-tip-compact');
  const compactTop = getTipBoardOverlap(boardRect);
  tipBubble.classList.remove('pm-tip-top');
  const compactBottom = getTipBoardOverlap(boardRect);
  tipBubble.classList.toggle('pm-tip-top', compactTop < compactBottom);
}

let tipPlaceFrame = 0;
let tipPlaceTimer = 0;
function schedulePlaceTipBubble() {
  if (tipBubble.classList.contains('hidden')) return;
  if (!tipPlaceFrame) {
    tipPlaceFrame = window.requestAnimationFrame(() => {
      tipPlaceFrame = 0;
      placeTipBubble();
    });
  }
  // Once more after the board's own glide (selecting a unit can lift it under the tip).
  window.clearTimeout(tipPlaceTimer);
  tipPlaceTimer = window.setTimeout(placeTipBubble, 450);
}

tipBubble.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-tip]') : null;
  if (!button) return;
  if (button.dataset.tip === 'off') {
    setPremiumPref('tips', false);
    tipQueue.length = 0;
  }
  tipBubble.classList.add('hidden');
  window.setTimeout(showNextTip, 250);
});

onPremiumRender((state) => {
  if (activeScenario?.tutorial && (tipQueue.length || !tipBubble.classList.contains('hidden'))) {
    // The guided game has its own coach. A tip queued on the board's first render, before the
    // mission was marked as training, used to open on top of the coach's card. It is taken
    // down and counts as unseen, so it comes back in the player's first real battle.
    if (FIRST_TIPS[activeTipId] && !tipBubble.classList.contains('hidden')) {
      delete premiumProfile.tipsSeen[activeTipId];
      saveProfile();
    }
    tipQueue.length = 0;
    tipBubble.classList.add('hidden');
    if (activeTipId !== 'waiting') activeTipId = null;
  }
  if (state?.winner) {
    // The battle is over: drop any tip still showing or waiting.
    tipQueue.length = 0;
    tipBubble.classList.add('hidden');
    if (activeTipId !== 'waiting') activeTipId = null;
  }
  // Placed in the next frame, before it paints: measuring here, mid-render, forced the
  // page's layout on every redraw (computer turns included) while a tip showed. The board
  // also settles after the render (fit, centring, the player cards tucking away).
  if (state && !state.winner && TIP_FITS[activeTipId] && !tipBubble.classList.contains('hidden') && !doesTipFit(activeTipId, state)) {
    tipBubble.classList.add('hidden');
    activeTipId = null;
    // The tip for the new moment is usually queued just below, which shows it at once.
    window.setTimeout(() => { if (!activeTipId && tipQueue.length) showNextTip(); }, 250);
  }
  schedulePlaceTipBubble();
  if (!state || document.body.dataset.screen !== 'game' || state.winner) return;
  const mine = canInteract(state);
  if (WorldMap.isWorldState(state)) queueTip('world');
  if (mine && state.phase === 'action' && (state.turn || 1) <= 1 && boardGrid?.querySelector('.tile.fleet-start')) queueTip('fleet');
  if (mine && getSelectedUnit(state)) queueTip('select');
  // Landing Marines on an empty island looks like the way to take it, and nothing happened.
  if (mine && !WorldMap.isWorldState(state) && !premiumProfile.tipsSeen.landing && state.units.some((unit) => unit.owner === state.activePlayer
    && (unit.type === 'marine' || unit.type === 'marine_raider') && !unit.transportedByUnitId
    && (state.islands || []).some((island) => !island.hasDock && !island.isHarborTown
      && (island.cells || [island]).some((cell) => cell.row === unit.row && cell.col === unit.col)))) queueTip('landing');
  // The red counts on move squares (applyDangerPreview) had no word on a phone: their
  // explanation lived only in a hover title.
  if (mine && (getSelectedUnit(state) || selectedConvoyUnitIds) && boardGrid?.querySelector('.danger-badge')) queueTip('danger');
  if (mine && canShowUndoMoveButton(state)) queueTip('undo');
  if (mine && state.phase === 'build') queueTip('build');
  if (mine && (state.players?.[state.activePlayer]?.reinforcements || 0) > 0) queueTip('continent');
  if (boardZoomLevel > 1) queueTip('zoom');
  if (!mine && state.turn > 1) queueTip('enemy');
});

onPremiumStateChange((before, after) => {
  if (!before || !after) return;
  if (after.lastRiskBattle && after.lastRiskBattle.seq !== before.lastRiskBattle?.seq && getViewerPlayers(after).includes(after.lastRiskBattle.attacker)) queueTip('risk');
  const viewers = getViewerPlayers(after);
  const gained = (after.islands || []).some((island, index) => island.owner && viewers.includes(island.owner) && before.islands?.[index] && before.islands[index].owner !== island.owner);
  if (gained) queueTip('capture');
});

/* ---------- Guided first game ---------- */
const coachArrow = document.createElement('div');
coachArrow.className = 'pm-coach-arrow hidden';
coachArrow.innerHTML = '<span>▼</span>';
document.body.append(coachArrow);

function placeCoachArrow() {
  const target = document.querySelector('.tutorial-pulse');
  if (!target || document.body.dataset.screen !== 'game' || tutorialCoach.classList.contains('hidden')) {
    coachArrow.classList.add('hidden');
    return;
  }
  const rect = target.getBoundingClientRect();
  if (!rect.width) {
    coachArrow.classList.add('hidden');
    return;
  }
  // Point up from below when there's no room above the target (screen top, or the coach card).
  // The card only counts when it is above the target (sideways it sits in the rail, off the board),
  // and never point from below a key at the bottom of the screen.
  const coach = tutorialCoach.getBoundingClientRect();
  const coachOver = coach.left < rect.right && coach.right > rect.left;
  const below = rect.top < Math.max(70, coachOver ? coach.bottom + 30 : 0) && rect.bottom + 30 <= window.innerHeight;
  coachArrow.classList.toggle('below', below);
  coachArrow.style.left = `${rect.left + rect.width / 2}px`;
  coachArrow.style.top = `${below ? rect.bottom + 4 : rect.top - 4}px`;
  coachArrow.classList.remove('hidden');
}

if (typeof updateScenarioOverlay === 'function') {
  const premiumBaseUpdateScenarioOverlay = updateScenarioOverlay;
  updateScenarioOverlay = function premiumUpdateScenarioOverlay(state) {
    const result = premiumBaseUpdateScenarioOverlay(state);
    window.requestAnimationFrame(placeCoachArrow);
    return result;
  };
}
window.addEventListener('scroll', () => window.requestAnimationFrame(placeCoachArrow), { passive: true });
window.addEventListener('resize', placeCoachArrow);
window.addEventListener('resize', placeTipBubble);
window.addEventListener('scroll', schedulePlaceTipBubble, { passive: true });

/* Welcome card: the first time someone reaches the lobby, offer the guided game. */
const welcomeCard = document.createElement('div');
welcomeCard.className = 'modal-shell pm-welcome';
welcomeCard.setAttribute('aria-hidden', 'true');
welcomeCard.innerHTML = `
  <div class="modal-card pm-welcome-card" role="dialog" aria-modal="true" aria-labelledby="pm-welcome-title">
    <div class="pm-welcome-art" aria-hidden="true">
      <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="pmw-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a6f9e"/><stop offset="1" stop-color="#0f3554"/></linearGradient></defs>
        <rect width="320" height="120" fill="url(#pmw-sea)"/>
        <path d="M0 88 Q40 80 80 88 T160 88 T240 88 T320 88 V120 H0Z" fill="#0b2a44" opacity="0.7"/>
        <path d="M70 78 L200 78 L188 92 L84 92 Z" fill="#23262d"/><rect x="118" y="62" width="34" height="16" fill="#2f343d"/><rect x="130" y="50" width="6" height="12" fill="#2f343d"/>
        <path d="M160 70 L196 70" stroke="#2f343d" stroke-width="4"/><circle cx="255" cy="34" r="16" fill="#f2c65b" opacity="0.9"/>
        <path d="M0 98 Q30 92 60 98 T120 98 T180 98 T240 98 T320 98" stroke="#7fc1e6" stroke-width="2" fill="none" opacity="0.6"/></svg>
    </div>
    <h2 id="pm-welcome-title">Welcome aboard, Admiral</h2>
    <p>Command a fleet, take islands, and sink the enemy. The guided game teaches the basics in about two minutes.</p>
    <div class="pm-welcome-actions">
      <button type="button" data-welcome="play">Play the guided game</button>
      <button type="button" class="secondary-button" data-welcome="rules">How to play</button>
      <button type="button" class="secondary-button" data-welcome="skip">I know the ropes</button>
    </div>
  </div>`;
document.body.append(welcomeCard);

function closeWelcome() {
  welcomeCard.classList.remove('visible');
  welcomeCard.setAttribute('aria-hidden', 'true');
  premiumProfile.welcomed = true;
  saveProfile();
}

welcomeCard.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-welcome]') : null;
  if (!button) return;
  const choice = button.dataset.welcome;
  closeWelcome();
  if (choice === 'play') startScenario('tutorial', 'solo');
  else if (choice === 'rules' && typeof openPremiumRules === 'function') openPremiumRules('basics');
});

/* A brand-new player meets the welcome on the start (sign-in) screen, before choosing
 * Play Locally or signing in; it comes up in the lobby for anyone who skipped past it there. */
function isWelcomeScreen() {
  return document.body.dataset.screen === 'lobby' || document.body.dataset.screen === 'login';
}

/* The offline copy (a claude.ai artifact) can't count on keeping localStorage between
 * visits or versions, so it never pops the welcome up; the guided game stays under Training. */
function maybeShowWelcome() {
  if (premiumQuiet || premiumProfile.welcomed || window.MJ_OFFLINE_COPY || !isWelcomeScreen()) return;
  if (getScenarioProgress().has('tutorial')) {
    premiumProfile.welcomed = true;
    saveProfile();
    return;
  }
  welcomeCard.classList.add('visible');
  welcomeCard.setAttribute('aria-hidden', 'false');
}

new MutationObserver(() => {
  if (isWelcomeScreen()) window.setTimeout(maybeShowWelcome, 400);
  else {
    welcomeCard.classList.remove('visible');
    welcomeCard.setAttribute('aria-hidden', 'true');
  }
  if (document.body.dataset.screen !== 'game') {
    coachArrow.classList.add('hidden');
    briefingCard.classList.add('hidden');
    tipBubble.classList.add('hidden');
    cancelAutoAdvance();
  }
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
if (isWelcomeScreen()) window.setTimeout(maybeShowWelcome, 400);
