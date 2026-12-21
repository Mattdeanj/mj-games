/* ================================================================
 * Premium layer, part 5: progress. A per-game tracker, the end-of-game
 * report, medals, the career profile and cosmetics you unlock by playing.
 * ================================================================ */

/* ---------- Medals ---------- */
const MEDALS = [
  { id: 'first_blood', icon: '🩸', name: 'First Blood', text: 'Destroy your first enemy unit.', xp: 25 },
  { id: 'first_victory', icon: '🏆', name: 'First Victory', text: 'Win a battle.', xp: 50 },
  { id: 'trainee', icon: '🎓', name: 'Graduate', text: 'Finish the guided first game.', xp: 25 },
  { id: 'continental', icon: '🌍', name: 'Continental', text: 'Hold a whole continent on the world map.', xp: 40 },
  { id: 'world_conqueror', icon: '👑', name: 'World Conqueror', text: 'Win on the world map.', xp: 120 },
  { id: 'blitzkrieg', icon: '⚡', name: 'Blitzkrieg', text: 'Take 3 territories in one turn.', xp: 60 },
  { id: 'hat_trick', icon: '🎯', name: 'Hat Trick', text: 'Destroy 3 enemy units in one turn.', xp: 60 },
  { id: 'carrier_killer', icon: '⚓', name: 'Carrier Killer', text: 'Sink an enemy aircraft carrier.', xp: 50 },
  { id: 'flawless', icon: '💎', name: 'Flawless', text: 'Win losing 2 units or fewer.', xp: 120 },
  { id: 'lightning_war', icon: '⏱', name: 'Lightning War', text: 'Win in 12 turns or fewer.', xp: 80 },
  { id: 'marathon', icon: '🏃', name: 'Marathon', text: 'Fight a battle 30 turns or longer.', xp: 50 },
  { id: 'tactician', icon: '🧠', name: 'Tactician', text: 'Beat a Hard computer opponent.', xp: 150 },
  { id: 'island_hopper', icon: '🏝', name: 'Island Hopper', text: 'Capture 5 islands or territories in one game.', xp: 60 },
  { id: 'against_odds', icon: '🎲', name: 'Against the Odds', text: 'Win a Risk battle attacking a bigger army.', xp: 60 },
  { id: 'team_player', icon: '🤝', name: 'Team Player', text: 'Win a team game.', xp: 60 },
  { id: 'ace', icon: '✈', name: 'Ace', text: 'One unit destroys 6 enemies.', xp: 80 },
  { id: 'veteran', icon: '🎖', name: 'Veteran', text: 'Play 10 games.', xp: 100 },
  { id: 'centurion', icon: '💯', name: 'Centurion', text: '100 career kills.', xp: 200 },
];

function hasMedal(id) {
  return Boolean(premiumProfile.medals[id]);
}

const medalToast = document.createElement('div');
medalToast.className = 'pm-medal-toast hidden';
document.body.append(medalToast);
const medalToastQueue = [];
let medalToastBusy = false;

function showNextMedalToast() {
  const medal = medalToastQueue.shift();
  if (!medal) {
    medalToastBusy = false;
    return;
  }
  medalToastBusy = true;
  medalToast.innerHTML = `<span class="pm-medal-icon">${medal.icon}</span><span><small>Medal earned</small><strong>${escapeHtml(medal.name)}</strong><em>${escapeHtml(medal.text)}</em></span>`;
  medalToast.classList.remove('hidden', 'out');
  pulseElement(medalToast, 'pm-medal-in', 600);
  window.setTimeout(() => medalToast.classList.add('out'), 2800);
  window.setTimeout(() => {
    medalToast.classList.add('hidden');
    showNextMedalToast();
  }, 3200);
}

/** Awards a medal once; returns true if it was new. */
let medalsSilent = false;
function awardMedal(id, silent = medalsSilent) {
  if (hasMedal(id)) return false;
  const medal = MEDALS.find((entry) => entry.id === id);
  if (!medal) return false;
  premiumProfile.medals[id] = Date.now();
  premiumProfile.xp += medal.xp;
  saveProfile();
  if (gameTrack) gameTrack.newMedals.push(id);
  if (!premiumQuiet && !silent) {
    medalToastQueue.push(medal);
    if (!medalToastBusy) showNextMedalToast();
  }
  return true;
}

/* ---------- Cosmetics ---------- */
const COSMETICS = {
  theme: [
    { id: 'classic', name: 'Classic', unlock: null },
    { id: 'arctic', name: 'Arctic Dawn', unlock: { level: 2 } },
    { id: 'midnight', name: 'Midnight Watch', unlock: { level: 3 } },
    { id: 'parchment', name: 'Old Chart', unlock: { level: 5 } },
    { id: 'sunset', name: 'Red Sunset', unlock: { medal: 'tactician' } },
    { id: 'steel', name: 'Gunmetal', unlock: { medal: 'veteran' } },
  ],
  flag: Object.entries(PREMIUM_FLAGS).map(([id, flag]) => ({
    id,
    name: `${flag.glyph} ${flag.label}`,
    unlock: {
      anchor: null, star: { medal: 'first_victory' }, trident: { level: 2 }, eagle: { medal: 'world_conqueror' },
      skull: { medal: 'carrier_killer' }, crown: { medal: 'tactician' }, lightning: { medal: 'blitzkrieg' }, dragon: { level: 8 },
    }[id],
  })),
  skin: [
    { id: 'standard', name: 'Standard issue', unlock: null },
    { id: 'gold', name: 'Gold trim', unlock: { level: 4 } },
    { id: 'neon', name: 'Neon glow', unlock: { medal: 'hat_trick' } },
    { id: 'ghost', name: 'Ghost grey', unlock: { medal: 'flawless' } },
  ],
};

function isCosmeticUnlocked(item) {
  if (!item.unlock) return true;
  if (item.unlock.level) return getProfileLevel().level >= item.unlock.level;
  if (item.unlock.medal) return hasMedal(item.unlock.medal);
  return false;
}

function describeUnlock(item) {
  if (!item.unlock) return '';
  if (item.unlock.level) return `Reach level ${item.unlock.level}`;
  const medal = MEDALS.find((entry) => entry.id === item.unlock.medal);
  return medal ? `Earn ${medal.name}` : '';
}

/** The lock line under a locked cosmetic: what unlocks it, plus how far off it is for level unlocks. */
function describeUnlockProgress(item) {
  const base = describeUnlock(item);
  if (item.unlock?.medal && !hasMedal(item.unlock.medal)) {
    const progress = getMedalProgress(item.unlock.medal);
    return progress ? `${base} · ${Math.min(progress.have, progress.need)} / ${progress.need} ${progress.unit}` : base;
  }
  if (!item.unlock?.level) return base;
  // XP needed to reach the start of the target level (levels need 100, 200, 300, ... XP each).
  let floor = 0;
  for (let level = 1; level < item.unlock.level; level += 1) floor += level * 100;
  const remaining = Math.max(0, floor - premiumProfile.xp);
  return remaining > 0 ? `${base} · ${remaining} XP to go` : base;
}

const COSMETIC_SLOT_NAMES = { theme: 'theme', flag: 'flag', skin: 'finish' };

/** Ids ("slot:id") of every cosmetic unlocked right now, to spot new unlocks after a battle. */
function getUnlockedCosmeticKeys() {
  return new Set(Object.entries(COSMETICS).flatMap(([slot, items]) => items.filter((item) => item.unlock && isCosmeticUnlocked(item)).map((item) => `${slot}:${item.id}`)));
}

function describeNewUnlocks(before) {
  return Object.entries(COSMETICS).flatMap(([slot, items]) => items
    .filter((item) => item.unlock && isCosmeticUnlocked(item) && !before.has(`${slot}:${item.id}`))
    .map((item) => `${item.name} ${COSMETIC_SLOT_NAMES[slot]}`));
}

function formatMedalDate(stamp) {
  const date = new Date(Number(stamp));
  if (!Number.isFinite(date.getTime()) || Number(stamp) < 1e11) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/* ---------- Per-game tracker ---------- */
let gameTrack = null;

function getStrengthValue(state, player) {
  if (WorldMap.isWorldState(state)) {
    return (state.islands || []).filter((island) => island.territoryId && island.owner === player).length;
  }
  // Fleet strength: what the surviving fleet would cost to build.
  return state.units
    .filter((unit) => unit.owner === player && !['mine', 'iceberg', 'flag_bridge'].includes(unit.type))
    .reduce((sum, unit) => sum + (currentUnitRules?.[unit.type]?.cost || 1), 0);
}

function startGameTrack(state) {
  const players = getPlayerNumbersFromState(state);
  gameTrack = {
    key: getGameEpochKey(),
    startedAt: Date.now(),
    world: WorldMap.isWorldState(state),
    players,
    history: [],
    kills: Object.fromEntries(players.map((p) => [p, 0])),
    losses: Object.fromEntries(players.map((p) => [p, 0])),
    captures: Object.fromEntries(players.map((p) => [p, 0])),
    turnKills: {},
    turnCaptures: {},
    units: {},
    biggest: null,
    newMedals: [],
    finished: false,
    cpuHard: isLocalMode() && localCpuPlayerNumbers.length > 0 && localCpuPlayerNumbers.every((seat) => getCpuLevelForPlayer(seat, state) >= 3),
  };
  recordStrength(state);
}

function recordStrength(state) {
  if (!gameTrack) return;
  const turn = state.turn || 1;
  const last = gameTrack.history[gameTrack.history.length - 1];
  const values = Object.fromEntries(gameTrack.players.map((p) => [p, getStrengthValue(state, p)]));
  if (last && last.turn === turn) last.values = values;
  else gameTrack.history.push({ turn, values });
}

function noteUnitCredit(unit) {
  if (!unit || !unit.kills) return;
  const entry = gameTrack.units[unit.id];
  if (!entry || unit.kills > entry.kills) {
    gameTrack.units[unit.id] = { kills: unit.kills, type: unit.type, owner: unit.owner, name: unit.name || null };
  }
}

onPremiumStateChange((before, after) => {
  if (!after) return;
  const fresh = !gameTrack || gameTrack.key !== getGameEpochKey() || (before && before.turn > after.turn) || (gameTrack.finished && !after.winner);
  if (fresh) startGameTrack(after);
  if (!before || fresh) return;
  // Medals won by the final blow are shown on the end-of-game report instead of as toasts.
  medalsSilent = Boolean(after.winner);
  try {
    trackStateChange(before, after);
  } finally {
    medalsSilent = false;
  }
});

function trackStateChange(before, after) {
  const viewers = getViewerPlayers(after);
  const actor = before.activePlayer;
  const turnKey = `${after.turn}:${actor}`;
  const afterIds = new Set(after.units.map((unit) => unit.id));
  let viewerKillsNow = 0;
  let destroyedNow = 0;
  before.units.forEach((unit) => {
    if (afterIds.has(unit.id) || ['mine', 'iceberg', 'flag_bridge'].includes(unit.type)) return;
    if (unit.owner in gameTrack.losses) gameTrack.losses[unit.owner] += 1;
    const killer = areOwnersAllied(before, actor, unit.owner) ? null : actor;
    if (killer && killer in gameTrack.kills) gameTrack.kills[killer] += 1;
    destroyedNow += 1;
    if (killer && viewers.includes(killer)) {
      viewerKillsNow += 1;
      gameTrack.turnKills[turnKey] = (gameTrack.turnKills[turnKey] || 0) + 1;
      if (unit.type === 'carrier') awardMedal('carrier_killer');
    }
  });
  after.units.forEach(noteUnitCredit);
  if (viewerKillsNow) {
    awardMedal('first_blood');
    if ((gameTrack.turnKills[turnKey] || 0) >= 3) awardMedal('hat_trick');
  }
  if (after.units.some((unit) => viewers.includes(unit.owner) && (unit.kills || 0) >= 6)) awardMedal('ace');
  // Captures
  (after.islands || []).forEach((island, index) => {
    const was = before.islands?.[index];
    if (!was || !island.owner || was.owner === island.owner) return;
    if (island.owner in gameTrack.captures) gameTrack.captures[island.owner] += 1;
    if (viewers.includes(island.owner)) gameTrack.turnCaptures[turnKey] = (gameTrack.turnCaptures[turnKey] || 0) + 1;
  });
  if ((gameTrack.turnCaptures[turnKey] || 0) >= 3 && gameTrack.world) awardMedal('blitzkrieg');
  if (viewers.reduce((sum, p) => sum + (gameTrack.captures[p] || 0), 0) >= 5) awardMedal('island_hopper');
  if (gameTrack.world && WorldMap.getContinentBonus) {
    if (viewers.some((p) => WorldMap.getContinentBonus(after, p).continents.length > 0)) awardMedal('continental');
  }
  // Biggest battle
  const battle = after.lastRiskBattle;
  if (battle && battle.seq !== before.lastRiskBattle?.seq) {
    const size = (battle.attackLost || 0) + (battle.defendLost || 0);
    const name = after.islands.find((island) => island.territoryId === battle.to)?.territoryName || 'a territory';
    if (!gameTrack.biggest || size > gameTrack.biggest.size) {
      gameTrack.biggest = { size, text: `${getSeatName(battle.attacker)} ${battle.won ? 'took' : 'attacked'} ${name}: ${battle.attackLost} lost, ${battle.defendLost} destroyed in ${battle.rounds.length} round${battle.rounds.length === 1 ? '' : 's'}` };
    }
    if (battle.won && viewers.includes(battle.attacker)) {
      const defenders = before.units.filter((unit) => WorldMap.isFootTroop(unit) && WorldMap.isTroopOnLand(unit, before) && WorldMap.getTerritoryAt(before, unit.row, unit.col) === battle.to).length;
      const attackers = battle.from && battle.from !== 'sea'
        ? before.units.filter((unit) => WorldMap.isFootTroop(unit) && unit.owner === battle.attacker && WorldMap.isTroopOnLand(unit, before) && WorldMap.getTerritoryAt(before, unit.row, unit.col) === battle.from).length
        : 0;
      if (attackers && defenders > attackers) awardMedal('against_odds');
      gameTrack.battlesWon = (gameTrack.battlesWon || 0) + 1;
    }
  } else if (destroyedNow >= 2 && (!gameTrack.biggest || destroyedNow > gameTrack.biggest.size)) {
    gameTrack.biggest = { size: destroyedNow, text: `${getSeatName(actor)} destroyed ${destroyedNow} units in one strike on turn ${after.turn}` };
  }
  if (before.turn !== after.turn || before.activePlayer !== after.activePlayer || after.winner) recordStrength(after);
  if (after.winner && !gameTrack.finished) {
    gameTrack.finished = true;
    window.setTimeout(() => finishGameTrack(after), 1400);
  }
}

/* ---------- End of game ---------- */
function didViewerSideWin(state) {
  return getViewerPlayers(state).some((player) => state.winner === player || areOwnersAllied(state, state.winner, player));
}

function finishGameTrack(state) {
  const track = gameTrack;
  if (!track) return;
  const viewers = getViewerPlayers(state);
  const opponents = track.players.filter((p) => !viewers.includes(p));
  const counts = viewers.length > 0 && opponents.length > 0;
  const won = didViewerSideWin(state);
  const turns = state.turn || 1;
  const xpBefore = premiumProfile.xp;
  const levelBefore = getProfileLevel().level;
  const unlockedBefore = getUnlockedCosmeticKeys();
  let recordedEntry = null;
  if (counts) {
    const kills = viewers.reduce((sum, p) => sum + (track.kills[p] || 0), 0);
    const losses = viewers.reduce((sum, p) => sum + (track.losses[p] || 0), 0);
    const captures = viewers.reduce((sum, p) => sum + (track.captures[p] || 0), 0);
    premiumProfile.games += 1;
    premiumProfile.wins += won ? 1 : 0;
    premiumProfile.losses += won ? 0 : 1;
    premiumProfile.kills += kills;
    premiumProfile.losses_units += losses;
    premiumProfile.captures += captures;
    premiumProfile.battlesWon += track.battlesWon || 0;
    premiumProfile.turnsPlayed += turns;
    premiumProfile.longestGame = Math.max(premiumProfile.longestGame || 0, turns);
    if (won) premiumProfile.fastestWin = premiumProfile.fastestWin ? Math.min(premiumProfile.fastestWin, turns) : turns;
    Object.values(track.units).filter((unit) => viewers.includes(unit.owner)).forEach((unit) => {
      premiumProfile.unitKills[unit.type] = (premiumProfile.unitKills[unit.type] || 0) + unit.kills;
    });
    premiumProfile.xp += 50 + (won ? 100 : 0) + (kills * 5) + (captures * 10);
    recordedEntry = {
      at: Date.now(), won, turns, kills, losses,
      mode: track.world ? 'World map' : (MODE_INFO[state.objectiveMode]?.name || 'Battle'),
      map: describeReportMap(state),
      minutes: Math.max(1, Math.round((Date.now() - track.startedAt) / 60000)),
      opponent: opponents.map((p) => getSeatName(p)).join(', '),
    };
    premiumProfile.recordedGames.push(recordedEntry);
    saveProfile();
    if (won) awardMedal('first_victory', true);
    if (won && track.world) awardMedal('world_conqueror', true);
    if (won && losses <= 2) awardMedal('flawless', true);
    if (won && turns <= 12) awardMedal('lightning_war', true);
    if (turns >= 30) awardMedal('marathon', true);
    if (won && track.cpuHard) awardMedal('tactician', true);
    if (won && viewers.some((p) => getTeamMembersForOwner(state, p).length > 1)) awardMedal('team_player', true);
    if (premiumProfile.games >= 10) awardMedal('veteran', true);
    if (premiumProfile.kills >= 100) awardMedal('centurion', true);
  }
  if (getScenarioProgress().has('tutorial')) awardMedal('trainee', true);
  const outcome = {
    counts, won, xpGained: premiumProfile.xp - xpBefore, xpBefore, levelBefore, newUnlocks: describeNewUnlocks(unlockedBefore),
  };
  const report = buildEndReportData(state, track, outcome);
  if (recordedEntry) {
    // Kept with the game so the profile's history can open the same report later.
    recordedEntry.report = report;
    saveProfile();
  }
  showEndOfGameReport(state, track, outcome, report);
}

/** "Three Isles", "Harbor Town" or a mission's title, for the history list. */
function describeReportMap(state) {
  try {
    if (WorldMap.isWorldState(state)) return '';
    // A local game's layout is the settings it started with. An online room's state carries
    // the room's setup (`setupSettings`), so online battles name their map too; an older
    // room without it names only missions and Harbor Town.
    const local = isLocalMode();
    const roomLayout = state.setupSettings?.boardLayoutMode;
    if (!local && !roomLayout && !state.campaignMission && state.objectiveMode !== 'harbor_town') return '';
    return describeSavedGameKind({ state, boardLayoutMode: local ? gameSetupSettings.boardLayoutMode : roomLayout }).map || '';
  } catch (error) {
    return '';
  }
}

/**
 * The line under the report's headline. describeBattleWin tells it from the winner's side
 * ("Sank every enemy aircraft carrier."), which under "Defeat" read as if the loser had done it.
 * A loser gets it from their own side where there is a plain way to say it, and otherwise the
 * winner's name in front.
 */
function describeBattleResultForViewer(state, outcome) {
  const reason = describeBattleWin(state);
  if (!outcome.counts || outcome.won || !reason) return reason;
  const world = typeof WorldMap !== 'undefined' && WorldMap.isWorldState(state);
  if (!world && (!state.objectiveMode || state.objectiveMode === 'carrier_elimination')) return 'Your last aircraft carrier was sunk.';
  if (!world && state.objectiveMode === 'domination') return 'Your last unit was wiped out.';
  return `${getWinningTeamLabel(state, state.winner)}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
}

/**
 * Everything the end-of-game report shows, as plain data: drawn right away at the end of a
 * battle, and stored with the game so the profile's history can draw it again later
 * (names and colours are copied, since the seats are gone by then).
 */
function buildEndReportData(state, track, outcome) {
  const mvp = Object.values(track.units).sort((a, b) => b.kills - a.kills)[0];
  const turns = state.turn || 1;
  return {
    v: 1,
    at: Date.now(),
    counts: Boolean(outcome.counts),
    won: Boolean(outcome.won),
    headline: outcome.counts ? (outcome.won ? 'Victory' : 'Defeat') : `${getWinningTeamLabel(state, state.winner)} win${getTeamMembersForOwner(state, state.winner).length > 1 ? '' : 's'}`,
    winnerLabel: getWinningTeamLabel(state, state.winner),
    reason: describeBattleResultForViewer(state, outcome),
    turns,
    minutes: Math.max(1, Math.round((Date.now() - track.startedAt) / 60000)),
    world: Boolean(track.world),
    mode: track.world ? 'World map' : (MODE_INFO[state.objectiveMode]?.name || 'Battle'),
    map: describeReportMap(state),
    xpGained: outcome.counts ? outcome.xpGained : 0,
    players: track.players.map((player) => ({
      seat: player,
      name: getSeatName(player),
      color: getSeatColor(player),
      dashed: getTeamClass(player) === 'team-grey',
      darkLine: isDarkSeatColor(getSeatColor(player)),
      kills: track.kills[player] || 0,
      losses: track.losses[player] || 0,
      captures: track.captures[player] || 0,
      winner: Boolean(state.winner && areOwnersAllied(state, state.winner, player)),
    })),
    history: track.history.map((point) => ({ turn: point.turn, values: { ...point.values } })),
    mvp: mvp ? { label: mvp.name || UNIT_LABELS[mvp.type] || mvp.type, owner: getSeatName(mvp.owner), kills: mvp.kills } : null,
    biggest: track.biggest ? { size: track.biggest.size, text: track.biggest.text } : null,
    medals: [...track.newMedals],
  };
}

/** True for seat colours too dark to read on the dark chart panel without a light casing. */
function isDarkSeatColor(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return false;
  const n = parseInt(match[1], 16);
  const luma = (0.299 * (n >> 16)) + (0.587 * ((n >> 8) & 255)) + (0.114 * (n & 255));
  return luma < 70;
}

/** The strength chart from report data (`players` carry their own name and colour). */
function renderStrengthChart(report) {
  const points = report.history;
  if (points.length < 2) return '<div class="pm-chart-empty">The battle was too short to chart.</div>';
  const width = 320;
  const height = 140;
  const pad = { left: 28, right: 10, top: 10, bottom: 22 };
  const maxValue = Math.max(1, ...points.flatMap((point) => Object.values(point.values)));
  const minTurn = points[0].turn;
  const maxTurn = Math.max(minTurn + 1, points[points.length - 1].turn);
  const x = (turn) => pad.left + ((turn - minTurn) / (maxTurn - minTurn)) * (width - pad.left - pad.right);
  const y = (value) => pad.top + (1 - value / maxValue) * (height - pad.top - pad.bottom);
  const lines = report.players.map((player) => {
    const d = points.map((point, index) => `${index ? 'L' : 'M'}${x(point.turn).toFixed(1)} ${y(point.values[player.seat] || 0).toFixed(1)}`).join('');
    const color = safeReportColor(player.color);
    // The chart sits on a dark panel: each line gets a casing so dark seats (Black) stay visible.
    const casing = player.darkLine ? 'pm-chart-casing light' : 'pm-chart-casing';
    return `<path class="${casing}" d="${d}" fill="none" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" ${player.dashed ? 'stroke-dasharray="7 4"' : ''}/>`;
  }).join('');
  const ticks = [0, Math.round(maxValue / 2), maxValue].map((value) => `<text x="${pad.left - 6}" y="${y(value) + 4}" text-anchor="end">${value}</text><line x1="${pad.left}" x2="${width - pad.right}" y1="${y(value)}" y2="${y(value)}"/>`).join('');
  return `<svg class="pm-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${report.world ? 'Territories' : 'Fleet strength'} by turn">
    <g class="pm-chart-grid">${ticks}</g>${lines}
    <text class="pm-chart-axis" x="${pad.left}" y="${height - 4}">Turn ${minTurn}</text><text class="pm-chart-axis" x="${width - pad.right}" y="${height - 4}" text-anchor="end">Turn ${maxTurn}</text></svg>
    <div class="pm-chart-legend">${report.players.map((player) => `<span><i style="background:${safeReportColor(player.color)}"></i>${escapeHtml(player.name)}</span>`).join('')}</div>`;
}

/**
 * A fleet's name cell: "Gray (CPU Easy)" used to wrap over three lines beside the numbers on a
 * phone. The seat name keeps the line (shortened with … if it must), with the bracketed part
 * ("CPU Easy", "Team 2") as a small second line; the winner's trophy leads, so it never wraps.
 */
function renderEndTableName(player) {
  const name = String(player.name || '');
  const match = /^(.+?)\s*\(([^()]+)\)$/.exec(name);
  const main = match ? match[1] : name;
  const sub = match ? match[2] : '';
  return `<span class="pm-end-fleet" title="${escapeHtml(name)}"><i style="background:${safeReportColor(player.color)}"></i>`
    + `<span class="pm-end-fleet-name"><b>${escapeHtml(main)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</span>`
    + `${player.winner ? '<em aria-label="winner">🏆</em>' : ''}</span>`;
}

/** Stored colours go into style attributes: only plain hex colours get through. */
function safeReportColor(color) {
  return /^#[0-9a-f]{3,8}$/i.test(color || '') ? color : '#9aa3ad';
}

const endReport = document.createElement('div');
endReport.className = 'modal-shell pm-end-report';
endReport.setAttribute('aria-hidden', 'true');
document.body.append(endReport);

let endReportArchived = false;
/** The finished game's report, so the Report key on the finished board can open it again. */
let lastEndOfGameReport = null;

function showEndOfGameReport(state, track, outcome, report = buildEndReportData(state, track, outcome)) {
  if (document.body.dataset.screen !== 'game' || premiumQuiet) return;
  endReportArchived = false;
  lastEndOfGameReport = { state, track, outcome, report };
  syncWinnerReportButton();
  // A finished mission offers the next chapter after a win, a retry after a loss.
  const mission = typeof getFinishedMissionFollowUp === 'function' ? getFinishedMissionFollowUp(state) : null;
  const next = mission?.next ? `<button type="button" class="pm-end-primary" data-end="next" aria-label="Next mission: ${escapeHtml(mission.next.title)}">Next mission</button>` : '';
  // Beside Next mission the three smaller keys share a row: "Replay" keeps whole there.
  const againLabel = mission && !mission.won ? 'Retry mission' : next ? 'Replay' : 'Play again';
  endReport.innerHTML = renderEndReportCard(report, {
    xp: renderEndXp(outcome, getProfileLevel()),
    actions: `${next}<button type="button" class="${next ? 'secondary-button' : 'pm-end-primary'}" data-end="again">${againLabel}</button>
        <button type="button" class="secondary-button" data-end="board">View board</button>
        <button type="button" class="secondary-button" data-end="lobby">${getExitScreen() === 'lobby' ? 'Lobby' : 'Main menu'}</button>`,
  });
  endReport.querySelector('.pm-end-actions')?.classList.toggle('has-next', Boolean(next));
  endReport.classList.remove('archived');
  endReport.classList.add('visible');
  endReport.setAttribute('aria-hidden', 'false');
  // A first-run tip left open from the last turn would sit over the finished board.
  document.querySelector('.pm-tip')?.classList.add('hidden');
  // The XP bar fills from where it stood before the battle (CSS skips the motion when reduced).
  const fill = endReport.querySelector('.pm-end-xp .pm-bar i[data-to]');
  if (fill) window.requestAnimationFrame(() => window.requestAnimationFrame(() => { fill.style.width = `${fill.dataset.to}%`; }));
}

/** Finished board: Report shows only once this game's report exists. */
function syncWinnerReportButton() {
  const button = document.getElementById('winner-report-button');
  if (!button) return;
  const ready = Boolean(lastEndOfGameReport && currentGameState?.winner);
  button.classList.toggle('hidden', !ready);
  button.closest('.winner-actions')?.classList.toggle('has-report', ready);
}

/** A new game (or a rematch) drops the last one's report. */
function forgetEndOfGameReport() {
  if (!lastEndOfGameReport) return;
  lastEndOfGameReport = null;
  syncWinnerReportButton();
}

document.getElementById('winner-report-button')?.addEventListener('click', () => {
  if (!lastEndOfGameReport || !currentGameState?.winner) return;
  const { state, track, outcome, report } = lastEndOfGameReport;
  showEndOfGameReport(state, track, outcome, report);
});

/** One sentence for the report's empty parts: "No unit scored a kill and there were no large clashes." */
function describeQuietReport({ charted, mvp, biggest }) {
  const parts = [
    charted ? '' : 'the battle was too short to chart',
    mvp ? '' : 'no unit scored a kill',
    biggest ? '' : 'there were no large clashes',
  ].filter(Boolean);
  if (!parts.length) return '';
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** The report card itself, shared by the end of a battle and the profile's history. */
function renderEndReportCard(report, { xp = '', actions = '', dateLine = '' } = {}) {
  const medals = (report.medals || []).map((id) => MEDALS.find((medal) => medal.id === id)).filter(Boolean);
  const turns = report.turns || 1;
  const where = [report.mode, report.map].filter(Boolean).join(' · ');
  const mvp = report.mvp;
  const biggest = report.biggest;
  // A short or quiet battle used to fill the card with three empty boxes ("too short to chart",
  // an MVP of "—", a biggest battle of "—") that pushed the fleet table off a phone's screen.
  // What's missing is now one line, and only what happened gets a box.
  const charted = (report.history?.length || 0) >= 2;
  const quiet = describeQuietReport({ charted, mvp, biggest });
  return `
    <div class="modal-card pm-end-card ${report.counts ? (report.won ? 'won' : 'lost') : ''}" role="dialog" aria-modal="true" aria-labelledby="pm-end-title">
      <div class="pm-end-hero">
        ${dateLine ? `<small class="pm-end-date">${escapeHtml(dateLine)}</small>` : ''}
        <small>${escapeHtml(report.winnerLabel || '')} · ${turns} turn${turns === 1 ? '' : 's'} · ${report.minutes || 1} min</small>
        <h2 id="pm-end-title">${escapeHtml(report.headline)}</h2>
        ${report.reason ? `<p class="pm-end-reason">${escapeHtml(report.reason)}</p>` : ''}
        ${dateLine && where ? `<p class="pm-end-where">${escapeHtml(where)}</p>` : ''}
      </div>
      ${charted ? `<section><h3>${report.world ? 'Territories held' : 'Fleet strength'}</h3>${renderStrengthChart(report)}</section>` : ''}
      ${mvp || biggest ? `<section class="pm-end-highlights${mvp && biggest ? '' : ' single'}">
        ${mvp ? `<div><small>MVP</small><strong>${escapeHtml(mvp.label)}</strong><em>${escapeHtml(mvp.owner)} · ${mvp.kills} kill${mvp.kills === 1 ? '' : 's'}</em></div>` : ''}
        ${biggest ? `<div><small>Biggest battle</small><strong>${biggest.size} units</strong><em>${escapeHtml(biggest.text)}</em></div>` : ''}
      </section>` : ''}
      ${quiet ? `<p class="pm-end-quiet">${quiet}</p>` : ''}
      <section><h3>By fleet</h3><table class="pm-end-table"><thead><tr><th></th><th>Kills</th><th>Lost</th><th>Captures</th></tr></thead><tbody>
        ${report.players.map((player) => `<tr><td>${renderEndTableName(player)}</td><td>${player.kills}</td><td>${player.losses}</td><td>${player.captures}</td></tr>`).join('')}
      </tbody></table></section>
      ${medals.length ? `<section><h3>Medals earned</h3><div class="pm-end-medals">${medals.map((medal) => `<span title="${escapeHtml(medal.text)}"><b>${medal.icon}</b>${escapeHtml(medal.name)}</span>`).join('')}</div></section>` : ''}
      ${xp}
      <div class="pm-end-actions">
        ${actions}
      </div>
    </div>`;
}

/** A past battle's report from the profile's history (no Play again: Back returns to the list). */
function showArchivedEndReport(game) {
  const report = game?.report;
  if (!report || !Array.isArray(report.players) || !Array.isArray(report.history)) return false;
  endReportArchived = true;
  const xp = report.counts && report.xpGained ? `<section class="pm-end-xp"><div><strong>+${Number(report.xpGained) || 0} XP</strong><span>earned this battle</span></div></section>` : '';
  endReport.innerHTML = renderEndReportCard(report, {
    xp,
    dateLine: formatHistoryDate(game.at),
    actions: `<button type="button" class="pm-end-primary" data-end="profile" aria-label="Back to battle history"><span aria-hidden="true">‹ </span>History</button>
        <button type="button" class="secondary-button" data-end="close">Close</button>`,
  });
  endReport.classList.add('archived', 'visible');
  endReport.setAttribute('aria-hidden', 'false');
  endReport.querySelector('.pm-end-card')?.scrollTo?.(0, 0);
  return true;
}

/** "Mon 7 Dec, 14:05" (with the year when it isn't this year). */
function formatHistoryDate(stamp) {
  const date = new Date(Number(stamp));
  if (!Number.isFinite(date.getTime()) || Number(stamp) < 1e11) return '';
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit',
  });
}

/** XP earned this battle; a promotion gets its own line with the new rank and anything it unlocked. */
function renderEndXp(outcome, level) {
  const unlocks = outcome.newUnlocks || [];
  if (!outcome.counts && !unlocks.length) return '';
  const promoted = outcome.counts && level.level > outcome.levelBefore;
  const span = level.next - level.floor;
  const to = Math.round(((premiumProfile.xp - level.floor) / span) * 100);
  const from = promoted ? 0 : Math.max(0, Math.min(to, Math.round((((outcome.xpBefore ?? premiumProfile.xp) - level.floor) / span) * 100)));
  const promo = promoted ? `<div class="pm-end-promo" role="status"><b aria-hidden="true">${level.level}</b><span><small>Promoted</small><strong>${escapeHtml(level.rank)} · Level ${level.level}</strong></span></div>` : '';
  const unlockLine = unlocks.length ? `<div class="pm-end-unlocks"><span>Unlocked · equip in your profile</span><ul>${unlocks.map((name) => `<li>${escapeHtml(name)}</li>`).join('')}</ul></div>` : '';
  const bar = outcome.counts ? `<div><strong>+${outcome.xpGained} XP</strong><span>${promoted ? `${level.next - premiumProfile.xp} XP to level ${level.level + 1}` : `${escapeHtml(level.rank)} · Level ${level.level}`}</span></div>
    <span class="pm-bar big" role="progressbar" aria-label="Progress to level ${level.level + 1}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${to}"><i style="width:${from}%" data-to="${to}"></i></span>` : '';
  return `<section class="pm-end-xp${promoted ? ' promoted' : ''}">${promo}${bar}${unlockLine}</section>`;
}

function closeEndReport() {
  endReport.classList.remove('visible', 'archived');
  endReport.setAttribute('aria-hidden', 'true');
  // The board doesn't resize under an open dialog (syncBoardFit), and the finished board
  // may not redraw again: fit it now that the report is gone. It sometimes stayed at the
  // size it had before the result card took the dock, with its bottom rows under the
  // unit guide (393x660).
  window.requestAnimationFrame(() => {
    if (document.body.dataset.screen === 'game' && currentGameState && typeof syncBoardFit === 'function') syncBoardFit();
  });
}

endReport.addEventListener('click', (event) => {
  if (event.target === endReport) {
    closeEndReport();
    // A past battle's report goes back to the history it was opened from.
    if (endReportArchived) returnToBattleHistory();
    return;
  }
  const button = event.target instanceof Element ? event.target.closest('button[data-end]') : null;
  if (!button) return;
  closeEndReport();
  if (button.dataset.end === 'profile') returnToBattleHistory();
  else if (button.dataset.end === 'again') winnerRematchButton?.click();
  else if (button.dataset.end === 'next') startNextMission();
  else if (button.dataset.end === 'lobby') document.getElementById('winner-return-button')?.click();
});

/* ---------- Profile ---------- */
const profileModal = document.createElement('div');
profileModal.className = 'modal-shell pm-profile';
profileModal.setAttribute('aria-hidden', 'true');
document.body.append(profileModal);
let profileTab = 'career';

function getFavoriteUnit() {
  const entries = Object.entries(premiumProfile.unitKills).filter(([, kills]) => kills > 0).sort((a, b) => b[1] - a[1]);
  return entries[0] ? `${UNIT_LABELS[entries[0][0]] || entries[0][0]} (${entries[0][1]} kills)` : '—';
}

/** Cosmetics a medal unlocks ("Red Sunset theme"), named on its row so a locked medal says what it's worth. */
function getMedalUnlockNames(medalId) {
  return Object.entries(COSMETICS).flatMap(([slot, items]) => items
    .filter((item) => item.unlock?.medal === medalId)
    .map((item) => `${item.name} ${COSMETIC_SLOT_NAMES[slot]}`));
}

/** Medals that count up across battles show how far along they are ("7 / 10 battles"). */
function getMedalProgress(medalId) {
  if (medalId === 'veteran') return { have: Number(premiumProfile.games) || 0, need: 10, unit: 'battles' };
  if (medalId === 'centurion') return { have: Number(premiumProfile.kills) || 0, need: 100, unit: 'kills' };
  return null;
}

function renderMedalRow(medal) {
  const got = hasMedal(medal.id);
  const date = got ? formatMedalDate(premiumProfile.medals[medal.id]) : '';
  // What a medal unlocks matters while it's still to earn; an earned one's unlock is already in Cosmetics.
  const unlocks = got ? [] : getMedalUnlockNames(medal.id);
  const unlockText = unlocks.length ? ` Unlocks ${unlocks.join(' and ')}.` : '';
  const progress = got ? null : getMedalProgress(medal.id);
  const progressText = progress ? `${Math.min(progress.have, progress.need)} / ${progress.need} ${progress.unit}` : '';
  const percent = progress ? Math.round((Math.min(progress.have, progress.need) / progress.need) * 100) : 0;
  const status = got ? `✓ ${date || 'Earned'}` : `+${medal.xp} XP`;
  const spoken = `${medal.name}, ${got ? `earned${date ? ` ${date}` : ''}` : 'not earned yet'}. ${medal.text}${progressText ? ` ${progressText}.` : ''}${unlockText} ${medal.xp} XP.`;
  return `<li class="pm-medal ${got ? 'earned' : 'locked'}" aria-label="${escapeHtml(spoken)}">
    <b aria-hidden="true">${medal.icon}</b>
    <span aria-hidden="true"><strong>${escapeHtml(medal.name)}</strong><small>${escapeHtml(medal.text)}${unlocks.length ? ` <i>Unlocks ${escapeHtml(unlocks.join(' and '))}.</i>` : ''}</small>${progress ? `<span class="pm-medal-progress"><span class="pm-bar"><i style="width:${percent}%"></i></span><small>${escapeHtml(progressText)}</small></span>` : ''}</span>
    <em aria-hidden="true">${escapeHtml(status)}</em></li>`;
}

/**
 * Medals tab: a progress meter, then the earned medals (newest first) and the ones still to earn,
 * as compact rows (18 two-column tiles were about five screens on a 660 px phone).
 */
function renderMedalsTab(earned) {
  const percent = Math.round((earned / MEDALS.length) * 100);
  const won = [...MEDALS].filter((medal) => hasMedal(medal.id))
    .sort((a, b) => (Number(premiumProfile.medals[b.id]) || 0) - (Number(premiumProfile.medals[a.id]) || 0));
  // Still to earn: the ones already under way first, then by reward, smallest first (the nearer goals).
  const open = MEDALS.filter((medal) => !hasMedal(medal.id)).sort((a, b) => {
    const pa = getMedalProgress(a.id);
    const pb = getMedalProgress(b.id);
    const ra = pa && pa.have > 0 ? 0 : 1;
    const rb = pb && pb.have > 0 ? 0 : 1;
    return ra - rb || a.xp - b.xp;
  });
  const meter = `<div class="pm-medal-meter"><div><strong>${earned} of ${MEDALS.length} earned</strong><span>${earned ? `${MEDALS.length - earned} to go` : 'Play a battle to earn your first'}</span></div>
    <span class="pm-bar big" role="progressbar" aria-label="Medals earned" aria-valuemin="0" aria-valuemax="${MEDALS.length}" aria-valuenow="${earned}"><i style="width:${percent}%"></i></span></div>`;
  const group = (title, list) => (list.length ? `<h3 class="pm-medal-group">${title} <span>${list.length}</span></h3><ul class="pm-medal-grid pm-medal-list">${list.map(renderMedalRow).join('')}</ul>` : '');
  return `${meter}${group('Earned', won)}${group('Still to earn', open)}`;
}

let profileHistoryAll = false;
let historyReturnIndex = -1;

/** Back from a past battle's report: the profile again, with that battle's row in view and focused. */
function returnToBattleHistory() {
  openProfile('career');
  const row = profileModal.querySelector(`[data-history-index="${historyReturnIndex}"]`);
  if (!row) return;
  window.requestAnimationFrame(() => {
    row.scrollIntoView({ block: 'center' });
    row.focus({ preventScroll: true });
  });
}
const PROFILE_HISTORY_SHORT = 6;

/**
 * Recent battles, newest first: result, mode and map, opponent, length and date. A battle
 * finished since the history kept reports is a key that opens its end-of-game report.
 */
function renderBattleHistory() {
  const games = premiumProfile.recordedGames;
  if (!games.length) {
    return '<h3>Recent battles</h3><div class="empty-state pm-empty"><b aria-hidden="true">⚓</b><span><strong>No battles logged yet</strong>Finish a game against the computer or a friend and it will show here, with its report.</span></div>';
  }
  const indexed = games.map((game, index) => ({ game, index })).reverse();
  const shown = profileHistoryAll ? indexed : indexed.slice(0, PROFILE_HISTORY_SHORT);
  const rows = shown.map(({ game, index }) => {
    const turns = Number(game.turns) || 1;
    const where = [game.mode, game.map].filter(Boolean).join(' · ');
    const length = `${turns} turn${turns === 1 ? '' : 's'}${game.minutes ? ` · ${game.minutes} min` : ''}`;
    const date = formatMedalDate(game.at);
    const result = game.won ? 'Won' : 'Lost';
    const body = `<b>${result}</b><span><strong>${escapeHtml(where || 'Battle')}</strong><small>vs ${escapeHtml(game.opponent || '—')}</small></span><em>${escapeHtml(length)}${date ? `<br>${escapeHtml(date)}` : ''}</em>`;
    if (!game.report) return `<li class="${game.won ? 'won' : 'lost'}"><div class="pm-history-row">${body}</div></li>`;
    const label = `${result}: ${where || 'Battle'} vs ${game.opponent || 'unknown'}, ${length}${date ? `, ${date}` : ''}. Open report`;
    return `<li class="${game.won ? 'won' : 'lost'} has-report"><button type="button" class="pm-history-row" data-history-index="${index}" aria-label="${escapeHtml(label)}">${body}<i class="pm-history-open" aria-hidden="true">›</i></button></li>`;
  }).join('');
  const wins = games.filter((game) => game.won).length;
  const more = indexed.length > PROFILE_HISTORY_SHORT
    ? `<button type="button" class="secondary-button pm-history-more" data-history-more>${profileHistoryAll ? 'Show fewer' : `Show all ${indexed.length}`}</button>`
    : '';
  const hint = games.some((game) => game.report) ? '<p class="pm-history-hint">Tap a battle for its report.</p>' : '';
  return `<div class="pm-history-head"><h3>Recent battles</h3><span>${wins} won · ${games.length - wins} lost</span></div>${hint}<ul class="pm-recent">${rows}</ul>${more}`;
}

/**
 * Career tab: where the campaign stands (chapter lights, missions done, what's next) with a key
 * that opens the mission picker, which itself opens on the next mission.
 */
function renderCampaignProgress() {
  if (typeof CAMPAIGN_MISSIONS === 'undefined' || !CAMPAIGN_MISSIONS.length) return '';
  const done = getScenarioProgress();
  const total = CAMPAIGN_MISSIONS.length;
  const completed = CAMPAIGN_MISSIONS.filter((mission) => done.has(mission.id)).length;
  const next = getNextCampaignMission(done);
  const lights = CAMPAIGN_MISSIONS.map((mission) => {
    const state = done.has(mission.id) ? 'done' : mission === next ? 'next' : isMissionUnlocked(mission, done) ? 'open' : 'locked';
    return `<i class="scenario-light scenario-light-${state}"></i>`;
  }).join('');
  let line;
  let key;
  if (completed === total) {
    line = 'Campaign won. Replay any chapter.';
    key = 'Replay a mission';
  } else if (!completed && !done.has(TUTORIAL_MISSION.id)) {
    line = 'Begin with the guided first battle, then chapter 1.';
    key = 'Start training';
  } else {
    line = next ? `Next up: chapter ${next.chapter}, ${next.title}.` : 'Pick a mission to play.';
    key = completed ? 'Continue' : 'Start the campaign';
  }
  const spoken = `${completed} of ${total} missions complete`;
  return `<section class="pm-campaign${completed === total ? ' won' : ''}" aria-label="Campaign progress">
    <div class="pm-campaign-head"><h3>Campaign: ${escapeHtml(CAMPAIGN_NAME)}</h3><span><span class="scenario-lights" aria-hidden="true">${lights}</span><b role="img" aria-label="${spoken}">${completed} / ${total}</b></span></div>
    <p>${escapeHtml(line)}</p>
    <button type="button" class="pm-campaign-key" data-profile-campaign>${escapeHtml(key)}</button>
  </section>`;
}

function renderProfile() {
  const level = getProfileLevel();
  const progress = Math.round(((premiumProfile.xp - level.floor) / (level.next - level.floor)) * 100);
  const winRate = premiumProfile.games ? Math.round((premiumProfile.wins / premiumProfile.games) * 100) : 0;
  const stats = [
    ['Battles', premiumProfile.games], ['Wins', premiumProfile.wins], ['Win rate', `${winRate}%`],
    ['Kills', premiumProfile.kills], ['Captures', premiumProfile.captures], ['Risk battles won', premiumProfile.battlesWon],
    ['Longest battle', premiumProfile.longestGame ? `${premiumProfile.longestGame} turns` : '—'],
    ['Fastest win', premiumProfile.fastestWin ? `${premiumProfile.fastestWin} turns` : '—'],
    ['Favourite unit', getFavoriteUnit()],
  ];
  const earned = MEDALS.filter((medal) => hasMedal(medal.id)).length;
  const tabBody = {
    // A brand-new commander gets one line about what will collect here, not nine zeros and dashes.
    career: !premiumProfile.games && !premiumProfile.recordedGames.length
      ? `${renderCampaignProgress()}<div class="empty-state pm-empty pm-career-empty"><b aria-hidden="true">⚓</b><span><strong>Your record starts with your first battle</strong>Finish a game against the computer or a friend: your wins, kills, fastest win and each battle's report collect here.</span></div>`
      : `${renderCampaignProgress()}<div class="pm-stat-grid">${stats.map(([label, value]) => `<div${label === 'Favourite unit' ? ' class="pm-stat-text"' : ''}><small>${label}</small><strong>${escapeHtml(value)}</strong></div>`).join('')}</div>
      ${renderBattleHistory()}`,
    medals: renderMedalsTab(earned),
    style: Object.entries(COSMETICS).map(([slot, items]) => `<h3>${{ theme: 'Board theme', flag: 'Capture flag', skin: 'Fleet finish' }[slot]}</h3>
      <div class="pm-cosmetic-row">${items.map((item) => {
        const unlocked = isCosmeticUnlocked(item);
        const chosen = premiumPrefs[slot] === item.id;
        const status = unlocked ? (chosen ? '✓ Equipped' : 'Tap to use') : `🔒 ${describeUnlockProgress(item)}`;
        return `<button type="button" class="pm-cosmetic ${chosen ? 'chosen' : ''} ${unlocked ? '' : 'locked'}" data-cosmetic-slot="${slot}" data-cosmetic-id="${item.id}" ${unlocked ? '' : 'disabled'} ${chosen ? 'aria-pressed="true"' : ''} aria-label="${escapeHtml(`${item.name}: ${status.replace(/^[✓🔒] /u, unlocked ? '' : 'locked, ')}`)}">
          <span class="pm-swatch pm-swatch-${slot}-${item.id}" aria-hidden="true">${slot === 'flag' ? escapeHtml(PREMIUM_FLAGS[item.id]?.glyph || '') : ''}</span><strong aria-hidden="true">${escapeHtml(item.name)}</strong><small aria-hidden="true">${escapeHtml(status)}</small></button>`;
      }).join('')}</div>`).join(''),
  }[profileTab];
  profileModal.innerHTML = `
    <div class="modal-card pm-profile-card" role="dialog" aria-modal="true" aria-labelledby="pm-profile-title">
      <div class="modal-top">
        <div class="pm-profile-id">
          <span class="pm-rank-badge">${level.level}</span>
          <div><h2 id="pm-profile-title"><input class="pm-callsign" value="${escapeHtml(getProfileCallsign())}" maxlength="20" aria-label="Callsign"/></h2>
          <p class="hint">${escapeHtml(level.rank)} · ${premiumProfile.xp} XP</p></div>
        </div>
        <button type="button" class="secondary-button" data-profile-close>Close</button>
      </div>
      <div class="pm-xp"><span class="pm-bar big"><i style="width:${progress}%"></i></span><small>${level.next - premiumProfile.xp} XP to level ${level.level + 1}</small></div>
      <div class="pm-profile-tabbar">
        <div class="pm-rule-tabs" role="tablist">${['career', 'medals', 'style'].map((tab) => `<button type="button" data-profile-tab="${tab}" class="${tab === profileTab ? 'active' : ''}">${{ career: 'Career', medals: 'Medals', style: 'Cosmetics' }[tab]}</button>`).join('')}</div>
        <button type="button" class="secondary-button pm-tabbar-close" data-profile-close-bar aria-label="Close profile">Close</button>
      </div>
      <div class="pm-profile-body">${tabBody}</div>
    </div>`;
}

/* Short landscape screens scroll the whole card: once its header (and Close) has scrolled
 * away, the sticky tab bar shows a Close of its own (11-mechanical.css). */
function syncProfileTabbar() {
  const card = profileModal.querySelector('.pm-profile-card');
  const bar = card?.querySelector('.pm-profile-tabbar');
  const top = card?.querySelector('.modal-top');
  if (!bar || !top) return;
  const stuck = card.scrollTop > 0 && top.getBoundingClientRect().bottom <= card.getBoundingClientRect().top + 4;
  bar.classList.toggle('pm-tabbar-stuck', stuck);
}
profileModal.addEventListener('scroll', syncProfileTabbar, { capture: true, passive: true });

function openProfile(tab = profileTab) {
  profileTab = tab;
  renderProfile();
  profileModal.classList.add('visible');
  profileModal.setAttribute('aria-hidden', 'false');
}

function closeProfile() {
  profileModal.classList.remove('visible');
  profileModal.setAttribute('aria-hidden', 'true');
  syncProfileButtons();
}

profileModal.addEventListener('click', (event) => {
  if (event.target === profileModal) {
    closeProfile();
    return;
  }
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  if (target.closest('[data-profile-close], [data-profile-close-bar]')) closeProfile();
  if (target.closest('[data-profile-campaign]')) {
    closeProfile();
    openScenarioModal();
    return;
  }
  const historyRow = target.closest('[data-history-index]');
  if (historyRow) {
    const game = premiumProfile.recordedGames[Number(historyRow.dataset.historyIndex)];
    if (game?.report) {
      closeProfile();
      historyReturnIndex = Number(historyRow.dataset.historyIndex);
      showArchivedEndReport(game);
    }
    return;
  }
  if (target.closest('[data-history-more]')) {
    profileHistoryAll = !profileHistoryAll;
    // Whichever box scrolls (the list, or the whole card on short screens) keeps its place.
    const scrollers = ['.pm-profile-card', '.pm-profile-body'];
    const tops = scrollers.map((selector) => profileModal.querySelector(selector)?.scrollTop || 0);
    renderProfile();
    scrollers.forEach((selector, index) => {
      const box = profileModal.querySelector(selector);
      if (box) box.scrollTop = tops[index];
    });
    syncProfileTabbar();
    profileModal.querySelector('[data-history-more]')?.focus();
    return;
  }
  const tab = target.closest('[data-profile-tab]');
  if (tab) {
    profileTab = tab.dataset.profileTab;
    renderProfile();
  }
  const cosmetic = target.closest('[data-cosmetic-slot]');
  if (cosmetic && !cosmetic.disabled) {
    setPremiumPref(cosmetic.dataset.cosmeticSlot, cosmetic.dataset.cosmeticId);
    renderProfile();
    if (currentGameState && document.body.dataset.screen === 'game') renderGame(currentGameState);
  }
});
profileModal.addEventListener('change', (event) => {
  const input = event.target instanceof HTMLInputElement && event.target.classList.contains('pm-callsign') ? event.target : null;
  if (!input) return;
  premiumProfile.callsign = input.value.trim().slice(0, 20);
  saveProfile();
  syncProfileButtons();
});

/* Profile buttons: in the lobby next to Training, and in the in-game Settings sheet. */
const lobbyButtonRow = document.querySelector('#lobby-screen .button-row');
const lobbyProfileButton = document.createElement('button');
lobbyProfileButton.type = 'button';
lobbyProfileButton.className = 'secondary-button pm-profile-button';
lobbyButtonRow?.prepend(lobbyProfileButton);
lobbyProfileButton.addEventListener('click', () => openProfile('career'));
const settingsProfileButton = document.createElement('button');
settingsProfileButton.type = 'button';
settingsProfileButton.className = 'secondary-button pm-settings-profile';
settingsProfileButton.textContent = 'Profile, medals & cosmetics';
document.getElementById('settings-logout-button')?.after(settingsProfileButton);
settingsProfileButton.addEventListener('click', () => {
  closeSettingsModal();
  openProfile('career');
});

function syncProfileButtons() {
  const level = getProfileLevel();
  lobbyProfileButton.innerHTML = `<span class="pm-rank-badge small">${level.level}</span><span><strong>${escapeHtml(getProfileCallsign())}</strong><small>${escapeHtml(level.rank)} · ${MEDALS.filter((medal) => hasMedal(medal.id)).length} medals</small></span>`;
}
syncProfileButtons();
new MutationObserver(() => {
  if (document.body.dataset.screen === 'lobby') syncProfileButtons();
  applyPremiumCosmetics();
}).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
onPremiumRender(() => {
  const team = currentGameState ? getTeamClass(getViewerSeat(currentGameState)) : '';
  if (document.body.dataset.myTeam !== team) document.body.dataset.myTeam = team;
});
