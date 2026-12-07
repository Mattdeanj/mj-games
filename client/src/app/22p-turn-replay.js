/* ================================================================
 * Their-turn replay: what the other fleets did since your last turn,
 * played back on the board one step at a time (moves as dashed routes
 * from where a ship was to where it is now, hits, sinkings, captures and
 * new arrivals), with a short bar over the turn banner that says what
 * each step was and a Skip key.
 *
 * - A snapshot of the board is taken as each of your turns ends (only what
 *   you could see then), kept per game on the device so it survives closing
 *   the app between online turns.
 * - When your turn comes back, the difference is turned into steps. Only
 *   what you can see now (or saw then) is shown: nothing hidden in fog.
 * - Online, if you weren't watching when their turn happened (the app was
 *   closed or in the background), the replay plays by itself before the turn
 *   briefing; otherwise the briefing and the match log offer a Replay key.
 * - Display only: nothing here changes the game.
 * ================================================================ */
const TURN_REPLAY_STORE_KEY = 'nw-turn-replay-snapshots';
const TURN_REPLAY_DONE_KEY = 'nw-turn-replay-turns';
const TURN_REPLAY_MAX_STEPS = 14;
const TURN_REPLAY_SKIP_TYPES = new Set(['mine', 'flag_bridge', 'iceberg', 'seal']);
const TURN_REPLAY_STRUCTURES = new Set(['dock', 'tower']);
const replaySeatSnapshots = new Map();
// `var`: read by earlier files (tips, briefing, turn callout) at run time.
var turnReplayRun = null;
var pendingTurnReplay = null;
var turnReplayAutoWaiting = false;
let turnReplayMissedLive = false;
const turnReplayAfterQueue = [];

function isTurnReplayShowing() {
  return Boolean(turnReplayRun);
}

/** True while a replay is on screen or about to start by itself. */
function isTurnReplayBusy() {
  return Boolean(turnReplayRun) || Boolean(turnReplayAutoWaiting);
}

/** Runs `fn` once the replay closes (right away when none is up or coming). */
function deferUntilTurnReplayEnds(fn) {
  if (!isTurnReplayBusy()) {
    fn();
    return;
  }
  turnReplayAfterQueue.push(fn);
}

function flushTurnReplayQueue() {
  const queued = turnReplayAfterQueue.splice(0);
  queued.forEach((fn) => {
    try {
      fn();
    } catch (error) {
      console.error('after replay', error);
    }
  });
}

function isTurnReplayGameOnScreen() {
  return document.visibilityState !== 'hidden' && document.body.dataset.screen === 'game';
}

/* ---------- Snapshots ---------- */
function snapshotForTurnReplay(state, seat) {
  const viewers = getTeamMembersForOwner(state, seat);
  return {
    turn: state.turn || 1,
    at: Date.now(),
    // Where the log stood: the lines after it say in what order things happened.
    logLength: Array.isArray(state.log) ? state.log.length : null,
    units: state.units.map((unit) => ({
      id: unit.id,
      owner: unit.owner,
      type: unit.type,
      row: unit.row,
      col: unit.col,
      hp: unit.hp,
      carried: Boolean(unit.dockedOnCarrierId || unit.transportedByUnitId),
      air: Boolean(unit.isAircraft || getUnitRule(unit).isAircraft),
      seen: isUnitVisibleToPlayers(state, unit, viewers),
    })),
  };
}

function storeTurnReplaySnapshot(seat, snapshot) {
  const store = readStoredJson(TURN_REPLAY_STORE_KEY, {});
  store[`${getGameEpochKey()}|${seat}`] = snapshot;
  // Keep the dozen most recent games' snapshots.
  const keys = Object.keys(store).sort((a, b) => (store[b]?.at || 0) - (store[a]?.at || 0));
  keys.slice(12).forEach((key) => delete store[key]);
  writeStoredJson(TURN_REPLAY_STORE_KEY, store);
}

function getTurnReplaySnapshot(seat) {
  if (replaySeatSnapshots.has(seat)) return replaySeatSnapshots.get(seat);
  const stored = readStoredJson(TURN_REPLAY_STORE_KEY, {})[`${getGameEpochKey()}|${seat}`];
  return stored && Array.isArray(stored.units) ? stored : null;
}

function hasHandledReplayTurn(key) {
  try {
    return JSON.parse(window.localStorage.getItem(TURN_REPLAY_DONE_KEY) || '[]').includes(key);
  } catch (error) {
    return false;
  }
}

function rememberReplayTurn(key) {
  try {
    const keys = JSON.parse(window.localStorage.getItem(TURN_REPLAY_DONE_KEY) || '[]').filter((entry) => entry !== key);
    keys.push(key);
    window.localStorage.setItem(TURN_REPLAY_DONE_KEY, JSON.stringify(keys.slice(-60)));
  } catch (error) {
    /* storage unavailable: fine */
  }
}

/* ---------- Steps ---------- */
function getTurnReplayUnitName(owner, type, seat) {
  const label = UNIT_LABELS[type] || type;
  if (owner === seat) return `Your ${label}`;
  if (typeof owner === 'number' || owner === 'pirate') return capitalizeLogLine(getLogUnitRef(owner, type));
  return capitalizeLogLine(withLogArticle(label));
}

function getTurnReplayColor(owner) {
  if (typeof owner === 'number') return getSeatColor(owner);
  return owner === 'pirate' ? '#e0574a' : '#c9d2dc';
}

/* ---------- Order and shooters, from the log ----------
 * The board diff says what changed; the engine's log lines since your turn ended
 * say in what order, and who fired. Lines are the engine's raw text (the match log
 * rewords them only for display), the same on the client and the server. */
function parseTurnReplayLog(lines) {
  const owner = (token) => (/^\d+$/.test(token) ? Number(token) : token);
  const square = (row, col) => ({ row: Number(row), col: Number(col) });
  const events = [];
  lines.forEach((line, index) => {
    if (typeof line !== 'string') return;
    let match = /^Player (\S+) (?:(\S+) moved|moved \d+ units) from \((\d+), (\d+)\) to \((\d+), (\d+)\)/.exec(line);
    if (match) {
      events.push({ kind: 'move', index, owner: owner(match[1]), type: match[2] || null, from: square(match[3], match[4]), to: square(match[5], match[6]) });
      return;
    }
    match = /^Player (\S+) (\S+) (?:attacked|torpedoed|hit) Player (\S+) (\S+)(?: with a Tomahawk)? for (\d+) damage/.exec(line);
    if (match) {
      events.push({ kind: 'attack', index, owner: owner(match[1]), type: match[2], targetOwner: owner(match[3]), targetType: match[4], damage: Number(match[5]) });
      return;
    }
    match = /^Player (\S+) (\S+) was destroyed/.exec(line);
    if (match) {
      events.push({ kind: 'destroyed', index, owner: owner(match[1]), type: match[2] });
      return;
    }
    match = /^Player (\S+) entered build phase/.exec(line);
    if (match) events.push({ kind: 'build', index, owner: owner(match[1]) });
  });
  return events;
}

/** Steps in the order they happened, hits and losses with the ship that fired. */
function orderTurnReplaySteps(steps, snapshot, state, seat) {
  const log = Array.isArray(state.log) ? state.log : null;
  const start = snapshot?.logLength;
  // Older snapshots (no log position) or a log that was cut: keep the grouped order.
  if (!log || typeof start !== 'number' || start < 0 || start > log.length) return steps;
  const events = parseTurnReplayLog(log.slice(start));
  if (!events.length) return steps;
  const viewers = getTeamMembersForOwner(state, seat);
  const isFriendly = (owner) => typeof owner === 'number' && areOwnersAllied(state, owner, seat);
  const sameSquare = (a, b) => a && b && a.row === b.row && a.col === b.col;
  const typeMatches = (event, type) => !event.type || event.type === type;
  const usedDestroyed = new Set();

  steps.forEach((step) => {
    step.order = null;
    if (step.kind === 'move') {
      const own = events.filter((event) => event.kind === 'move' && event.owner === step.owner && typeMatches(event, step.type));
      const arrived = own.filter((event) => sameSquare(event.to, step.at)).pop();
      const left = own.find((event) => sameSquare(event.from, step.from));
      step.order = (arrived || left)?.index ?? null;
    } else if (step.kind === 'hit') {
      const attack = events.find((event) => event.kind === 'attack' && event.damage > 0 &&
        event.targetOwner === step.owner && event.targetType === step.type);
      if (attack) {
        step.order = attack.index;
        step.attack = attack;
      }
    } else if (step.kind === 'sunk') {
      const destroyed = events.find((event) => event.kind === 'destroyed' && !usedDestroyed.has(event.index) &&
        event.owner === step.owner && event.type === step.type);
      if (destroyed) {
        usedDestroyed.add(destroyed.index);
        step.order = destroyed.index;
        step.attack = events.filter((event) => event.kind === 'attack' && event.index < destroyed.index &&
          event.targetOwner === step.owner && event.targetType === step.type).pop() || null;
      }
    } else if (step.kind === 'new') {
      const build = events.filter((event) => event.kind === 'build' && event.owner === step.owner).pop();
      if (build) step.order = build.index + 0.5;
    }
  });

  // Where a shooter stood when it fired: before or after its own move this turn.
  const moveById = new Map(steps.filter((step) => step.kind === 'move' && step.unitId).map((step) => [step.unitId, step]));
  steps.forEach((step) => {
    const attack = step.attack;
    delete step.attack;
    if (!attack) return;
    const candidates = state.units.filter((unit) => unit.owner === attack.owner && unit.type === attack.type &&
      unit.hp > 0 && !unit.dockedOnCarrierId && !unit.transportedByUnitId &&
      (isFriendly(unit.owner) || isUnitVisibleToPlayers(state, unit, viewers)));
    let best = null;
    candidates.forEach((unit) => {
      const move = moveById.get(unit.id);
      const at = move && typeof move.order === 'number' && move.order > attack.index ? move.from : { row: unit.row, col: unit.col };
      const distance = Math.abs(at.row - step.at.row) + Math.abs(at.col - step.at.col);
      if (!best || distance < best.distance) best = { at, distance };
    });
    if (!best) return;
    const shooterName = getTurnReplayUnitName(attack.owner, attack.type, seat);
    if (best.distance > 0) step.shooter = { owner: attack.owner, at: best.at };
    const target = step.name.replace(/^Your /, 'your ');
    const where = getLogSquare(step.at.row, step.at.col);
    if (step.kind === 'hit') {
      step.text = `${shooterName} hit ${target} at ${where}: ${step.amount} damage`;
    } else {
      step.text = `${step.name} ${step.verb} by ${shooterName.replace(/^Your /, 'your ')}`;
    }
  });

  // Steps the log can't place keep their group's spot: moves first, the rest last.
  const rank = (step) => (typeof step.order === 'number' ? step.order : (step.kind === 'move' ? -1 : Number.MAX_SAFE_INTEGER));
  return steps
    .map((step, position) => ({ step, position }))
    .sort((a, b) => rank(a.step) - rank(b.step) || a.position - b.position)
    .map(({ step }) => step);
}

/** What changed between your last turn's end and now, as replay steps. */
function buildTurnReplaySteps(snapshot, state, seat) {
  if (!snapshot || !state) return [];
  const viewers = getTeamMembersForOwner(state, seat);
  const isFriendly = (owner) => typeof owner === 'number' && areOwnersAllied(state, owner, seat);
  const square = (row, col) => getLogSquare(row, col);
  const before = new Map(snapshot.units.map((unit) => [unit.id, unit]));
  const moves = [];
  const arrivals = new Map();
  const outcomes = [];
  const nowIds = new Set();
  state.units.forEach((unit) => {
    nowIds.add(unit.id);
    if (TURN_REPLAY_SKIP_TYPES.has(unit.type) || unit.owner === 'neutral' || unit.owner == null) return;
    if (unit.dockedOnCarrierId || unit.transportedByUnitId) return;
    const visible = isFriendly(unit.owner) || isUnitVisibleToPlayers(state, unit, viewers);
    if (!visible) return;
    const was = before.get(unit.id);
    const name = getTurnReplayUnitName(unit.owner, unit.type, seat);
    const to = { row: unit.row, col: unit.col };
    if (!was) {
      if (unit.owner === seat || TURN_REPLAY_STRUCTURES.has(unit.type)) return;
      // Several arrivals on one square (a shipyard's builds) make one step.
      const arrivalKey = `${unit.owner}|${to.row},${to.col}`;
      const group = arrivals.get(arrivalKey) || { kind: 'new', owner: unit.owner, at: to, types: new Map() };
      group.types.set(unit.type, (group.types.get(unit.type) || 0) + 1);
      arrivals.set(arrivalKey, group);
      return;
    }
    if (was.owner !== unit.owner && isFriendly(was.owner) && !isFriendly(unit.owner)) {
      const taker = typeof unit.owner === 'number' ? getLogFleetName(unit.owner) : 'the enemy';
      outcomes.push({ kind: 'taken', owner: unit.owner, at: to, text: `${getTurnReplayUnitName(was.owner, was.type, seat)} was taken by ${taker}` });
      return;
    }
    if (unit.owner !== seat && (was.row !== unit.row || was.col !== unit.col)) {
      const from = { row: was.row, col: was.col };
      moves.push({ kind: 'move', owner: unit.owner, type: unit.type, unitId: unit.id, from, at: to, text: `${name} moved ${square(from.row, from.col)} → ${square(to.row, to.col)}` });
    }
    if (was.owner === unit.owner && typeof was.hp === 'number' && typeof unit.hp === 'number' && unit.hp < was.hp) {
      const damage = was.hp - unit.hp;
      outcomes.push({ kind: 'hit', owner: unit.owner, type: unit.type, name, at: to, amount: damage, text: `${name} took ${damage} damage at ${square(to.row, to.col)}` });
    }
  });
  snapshot.units.forEach((was) => {
    if (nowIds.has(was.id) || TURN_REPLAY_SKIP_TYPES.has(was.type) || was.owner === 'neutral' || was.owner == null) return;
    if (was.carried || (!was.seen && !isFriendly(was.owner))) return;
    const name = getTurnReplayUnitName(was.owner, was.type, seat);
    const isAircraft = Boolean(was.air);
    const verb = isAircraft ? 'was shot down' : (TURN_REPLAY_STRUCTURES.has(was.type) ? 'was destroyed' : 'was sunk');
    outcomes.push({ kind: 'sunk', owner: was.owner, type: was.type, name, verb, air: isAircraft, at: { row: was.row, col: was.col }, text: `${name} ${verb}` });
  });
  arrivals.forEach((group) => {
    const where = square(group.at.row, group.at.col);
    const entries = Array.from(group.types);
    group.count = entries.reduce((total, [, n]) => total + n, 0);
    group.text = group.count === 1
      ? `New: ${getTurnReplayUnitName(group.owner, entries[0][0], seat)} at ${where}`
      : `New for ${typeof group.owner === 'number' ? getLogFleetName(group.owner) : 'the enemy'} at ${where}: ${entries.map(([type, n]) => `${n > 1 ? `${n}× ` : ''}${UNIT_LABELS[type] || type}`).join(', ')}`;
    delete group.types;
  });
  const steps = orderTurnReplaySteps([...moves, ...arrivals.values(), ...outcomes], snapshot, state, seat);
  if (steps.length <= TURN_REPLAY_MAX_STEPS) return steps;
  const rest = steps.slice(TURN_REPLAY_MAX_STEPS - 1);
  return [
    ...steps.slice(0, TURN_REPLAY_MAX_STEPS - 1),
    { kind: 'group', items: rest, text: `…and ${rest.length} more ${rest.length === 1 ? 'change' : 'changes'}` },
  ];
}

function summarizeTurnReplaySteps(steps) {
  const flat = steps.flatMap((step) => (step.kind === 'group' ? step.items : [step]));
  const count = (kind) => flat.filter((step) => step.kind === kind).length;
  const parts = [];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  if (count('move')) parts.push(plural(count('move'), 'move', 'moves'));
  if (count('hit')) parts.push(plural(count('hit'), 'hit', 'hits'));
  if (count('sunk')) parts.push(plural(count('sunk'), 'loss', 'losses'));
  if (count('taken')) parts.push(`${count('taken')} taken`);
  const arrived = flat.filter((step) => step.kind === 'new').reduce((total, step) => total + (step.count || 1), 0);
  if (arrived) parts.push(`${arrived} new`);
  // Each part stays on one line when the text wraps.
  return parts.map((part) => part.replace(/ /g, '\u00a0')).join(' · ');
}

function getTurnReplayEventCount(steps) {
  return steps.flatMap((step) => (step.kind === 'group' ? step.items : [step]))
    .reduce((total, step) => total + (step.kind === 'new' ? step.count || 1 : 1), 0);
}

/** The replay for the turn in front of you, if there is anything to show. */
function getAvailableTurnReplay(seat = currentGameState?.activePlayer) {
  const state = currentGameState;
  const pending = pendingTurnReplay;
  if (!state || !pending || state.winner) return null;
  if (pending.epoch !== getGameEpochKey() || pending.seat !== seat || pending.seat !== state.activePlayer || pending.turn !== state.turn) return null;
  return pending.steps.length ? pending : null;
}

/* ---------- The bar ---------- */
const turnReplayBar = document.createElement('div');
turnReplayBar.id = 'nw-replay-bar';
turnReplayBar.className = 'nw-replay-bar hidden';
turnReplayBar.setAttribute('role', 'region');
turnReplayBar.setAttribute('aria-label', 'Replay of the last enemy turn');
turnReplayBar.innerHTML = `
  <div class="nw-replay-head"><span class="nw-replay-kicker"></span><span class="nw-replay-count"></span></div>
  <div class="nw-replay-text" aria-live="polite"></div>
  <div class="nw-replay-keys"></div>
  <div class="nw-replay-progress" aria-hidden="true"><i></i></div>`;
document.body.append(turnReplayBar);
const turnReplayKicker = turnReplayBar.querySelector('.nw-replay-kicker');
const turnReplayCount = turnReplayBar.querySelector('.nw-replay-count');
const turnReplayText = turnReplayBar.querySelector('.nw-replay-text');
const turnReplayKeys = turnReplayBar.querySelector('.nw-replay-keys');
const turnReplayProgress = turnReplayBar.querySelector('.nw-replay-progress i');
const turnReplayPhoneQuery = window.matchMedia('(max-width: 720px) and (orientation: portrait), (orientation: landscape) and (max-height: 500px)');

/** Over the turn banner, like the "Now acting" callout: never on the board. */
function placeTurnReplayBar() {
  const banner = document.getElementById('pm-phase-banner');
  // Its on-screen box (wide layouts centre the banner with a transform); re-placed
  // once its entrance animation has settled.
  const rect = banner && !banner.classList.contains('hidden') && banner.getClientRects().length ? banner.getBoundingClientRect() : null;
  const over = Boolean(rect && rect.height > 0 && rect.width >= 200 && rect.top >= 0 && rect.top < window.innerHeight);
  turnReplayBar.classList.toggle('over-banner', over);
  turnReplayBar.classList.toggle('is-phone', turnReplayPhoneQuery.matches);
  turnReplayBar.style.top = over ? `${Math.round(rect.top)}px` : '';
  turnReplayBar.style.left = over ? `${Math.round(rect.left)}px` : '';
  turnReplayBar.style.width = over ? `${Math.round(rect.width)}px` : '';
  turnReplayBar.style.minHeight = over ? `${Math.round(rect.height)}px` : '';
  // A narrow slot (the rail beside the board on landscape phones): keys go under the text.
  turnReplayBar.classList.toggle('narrow', turnReplayBar.offsetWidth < (turnReplayRun?.finished ? 420 : 340));
}

function setTurnReplayKeys(finished) {
  turnReplayKeys.innerHTML = finished
    ? '<button type="button" class="secondary-button" data-replay="again">Again</button><button type="button" data-replay="done">Done</button>'
    : '<button type="button" class="secondary-button" data-replay="skip">Skip</button>';
}

/* ---------- Drawing on the board ---------- */
function getTurnReplayLayer() {
  let layer = boardGrid?.querySelector('.nw-replay-layer');
  if (layer || !boardGrid) return layer;
  layer = document.createElement('div');
  layer.className = 'nw-replay-layer board-overlay';
  layer.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'nw-replay-lines');
  layer.append(svg);
  boardGrid.append(layer);
  return layer;
}

function clearTurnReplayLayer() {
  boardGrid?.querySelectorAll('.nw-replay-layer').forEach((layer) => layer.remove());
}

function addTurnReplayMark(layer, className, point, color, tag = '') {
  const mark = document.createElement('div');
  mark.className = `nw-rp-mark ${className}`;
  mark.style.left = `${point.left}px`;
  mark.style.top = `${point.top}px`;
  if (color) mark.style.setProperty('--rp-color', color);
  if (tag) {
    const label = document.createElement('span');
    label.className = 'nw-rp-tag';
    label.textContent = tag;
    mark.append(label);
  }
  layer.append(mark);
  return mark;
}

function drawTurnReplayStep(step, animate) {
  const layer = getTurnReplayLayer();
  if (!layer) return [];
  const svg = layer.querySelector('svg');
  svg.setAttribute('width', String(boardGrid.scrollWidth));
  svg.setAttribute('height', String(boardGrid.scrollHeight));
  layer.style.setProperty('--rp-size', `${Math.max(18, Math.round(currentBoardTileSize * 0.78))}px`);
  if (step.kind === 'group') return step.items.flatMap((item) => drawTurnReplayStep(item, false));
  const at = getBoardTileCenter(step.at.row, step.at.col);
  if (!at) return [];
  const color = getTurnReplayColor(step.owner);
  const drawn = [];
  if (step.kind === 'move') {
    const from = getBoardTileCenter(step.from.row, step.from.col);
    if (from) {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', from.left.toFixed(1));
      line.setAttribute('y1', from.top.toFixed(1));
      line.setAttribute('x2', at.left.toFixed(1));
      line.setAttribute('y2', at.top.toFixed(1));
      line.setAttribute('class', 'nw-rp-line');
      line.style.stroke = color;
      svg.append(line);
      drawn.push(line);
      drawn.push(addTurnReplayMark(layer, 'nw-rp-from', from, color));
      if (animate && !prefersReducedMotion()) {
        const dot = addTurnReplayMark(layer, 'nw-rp-dot', from, color);
        dot.animate(
          [{ transform: 'translate(0, 0)' }, { transform: `translate(${(at.left - from.left).toFixed(1)}px, ${(at.top - from.top).toFixed(1)}px)` }],
          { duration: 620, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
        );
        window.setTimeout(() => dot.remove(), 700);
      }
    }
    drawn.push(addTurnReplayMark(layer, 'nw-rp-to', at, color));
  }
  // A hit or loss with a known shooter: a tracer from the ship that fired.
  const shooterAt = (step.kind === 'hit' || step.kind === 'sunk') && step.shooter ? getBoardTileCenter(step.shooter.at.row, step.shooter.at.col) : null;
  if (shooterAt) {
    const shot = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    shot.setAttribute('x1', shooterAt.left.toFixed(1));
    shot.setAttribute('y1', shooterAt.top.toFixed(1));
    shot.setAttribute('x2', at.left.toFixed(1));
    shot.setAttribute('y2', at.top.toFixed(1));
    shot.setAttribute('class', 'nw-rp-shot');
    svg.append(shot);
    drawn.push(shot);
    drawn.push(addTurnReplayMark(layer, 'nw-rp-gun', shooterAt, getTurnReplayColor(step.shooter.owner)));
    if (animate && !prefersReducedMotion()) {
      const tracer = addTurnReplayMark(layer, 'nw-rp-tracer', shooterAt, '#ffd27a');
      tracer.animate(
        [{ transform: 'translate(0, 0)', opacity: 1 }, { transform: `translate(${(at.left - shooterAt.left).toFixed(1)}px, ${(at.top - shooterAt.top).toFixed(1)}px)`, opacity: 0.9 }],
        { duration: 360, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' },
      );
      window.setTimeout(() => tracer.remove(), 420);
    }
  }
  if (step.kind === 'hit') {
    drawn.push(addTurnReplayMark(layer, 'nw-rp-hit', at, '#ff6b57', `−${step.amount}`));
  } else if (step.kind === 'sunk') {
    drawn.push(addTurnReplayMark(layer, 'nw-rp-sunk', at, '#ff6b57', step.air ? 'Down' : 'Sunk'));
  } else if (step.kind === 'taken') {
    drawn.push(addTurnReplayMark(layer, 'nw-rp-taken', at, '#ffd27a', 'Taken'));
  } else if (step.kind === 'new') {
    drawn.push(addTurnReplayMark(layer, 'nw-rp-new', at, color, step.count > 1 ? `New ×${step.count}` : 'New'));
  }
  drawn.forEach((element) => element.classList.add('current'));
  return drawn;
}

/* ---------- Playing ---------- */
const TURN_REPLAY_STEP_MS = 1150;
// A shot gets a little longer: the tracer, then the hit.
const TURN_REPLAY_SHOT_MS = 1400;

function showTurnReplayStep(index) {
  const run = turnReplayRun;
  if (!run) return;
  window.clearTimeout(run.timer);
  boardGrid?.querySelectorAll('.nw-replay-layer .current').forEach((element) => {
    element.classList.remove('current');
    element.classList.add('past');
  });
  run.index = index;
  const total = run.steps.length;
  if (index >= total) {
    run.finished = true;
    turnReplayCount.textContent = '';
    turnReplayText.textContent = `That was their turn: ${summarizeTurnReplaySteps(run.steps)}.`;
    turnReplayProgress.style.width = '100%';
    setTurnReplayKeys(true);
    placeTurnReplayBar();
    return;
  }
  const step = run.steps[index];
  drawTurnReplayStep(step, true);
  turnReplayCount.textContent = `${index + 1}/${total}`;
  turnReplayText.textContent = step.text;
  turnReplayProgress.style.width = `${Math.round(((index + 1) / total) * 100)}%`;
  const focus = step.kind === 'group' ? step.items[0]?.at : step.at;
  if (focus) scrollTileIntoView(focus.row, focus.col);
  const stepMs = step.kind === 'group' ? TURN_REPLAY_STEP_MS * 1.6 : (step.shooter ? TURN_REPLAY_SHOT_MS : TURN_REPLAY_STEP_MS);
  run.timer = window.setTimeout(() => showTurnReplayStep(index + 1), stepMs);
}

function startTurnReplay(options = {}) {
  turnReplayAutoWaiting = false;
  const replay = getAvailableTurnReplay();
  if (!replay || !boardGrid) {
    flushTurnReplayQueue();
    return false;
  }
  closeTurnReplay({ keepQueue: true });
  if (typeof hideTurnCallout === 'function') hideTurnCallout();
  // A first-run tip showing steps aside (it comes back when the replay closes).
  if (activeTipId && activeTipId !== 'waiting' && !tipBubble.classList.contains('hidden')) {
    tipQueue.unshift(activeTipId);
    tipBubble.classList.add('hidden');
    activeTipId = null;
  }
  const others = Array.from(new Set(replay.steps.flatMap((step) => (step.kind === 'group' ? step.items : [step]))
    .map((step) => step.owner).filter((owner) => typeof owner === 'number' && owner !== replay.seat)));
  const whose = others.length === 1 ? `${getPossessiveName(getLogFleetName(others[0]))} turn` : 'their turns';
  turnReplayKicker.textContent = options.auto ? 'While you were away' : `Replay · ${whose}`;
  turnReplayRun = { steps: replay.steps, index: 0, timer: null, finished: false, state: currentGameState };
  setTurnReplayKeys(false);
  turnReplayBar.classList.remove('hidden');
  placeTurnReplayBar();
  window.setTimeout(() => { if (turnReplayRun) placeTurnReplayBar(); }, 650);
  pulseElement(turnReplayBar, 'nw-replay-in', 360);
  clearTurnReplayLayer();
  showTurnReplayStep(0);
  return true;
}

function closeTurnReplay(options = {}) {
  const run = turnReplayRun;
  if (run) window.clearTimeout(run.timer);
  turnReplayRun = null;
  turnReplayBar.classList.add('hidden');
  clearTurnReplayLayer();
  if (!options.keepQueue && !turnReplayAutoWaiting) flushTurnReplayQueue();
  if (run && !options.keepQueue && !activeTipId && tipQueue.length) showNextTip();
}

turnReplayBar.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('button[data-replay]') : null;
  if (!button) return;
  const action = button.dataset.replay;
  if (action === 'again') {
    clearTurnReplayLayer();
    setTurnReplayKeys(false);
    if (turnReplayRun) turnReplayRun.finished = false;
    placeTurnReplayBar();
    showTurnReplayStep(0);
    turnReplayKeys.querySelector('button')?.focus();
    return;
  }
  closeTurnReplay();
});

// Tapping the board means you're ready to play: the replay steps aside.
boardGrid?.addEventListener('pointerdown', () => {
  if (turnReplayRun) closeTurnReplay();
}, true);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && turnReplayRun && !getTopModalShell()) closeTurnReplay();
});
window.addEventListener('resize', () => {
  if (!turnReplayRun) return;
  placeTurnReplayBar();
  // Squares moved: redraw what has been shown so far.
  clearTurnReplayLayer();
  turnReplayRun.steps.slice(0, Math.min(turnReplayRun.index + 1, turnReplayRun.steps.length)).forEach((step) => drawTurnReplayStep(step, false));
  boardGrid?.querySelectorAll('.nw-replay-layer .current').forEach((element) => {
    element.classList.remove('current');
    element.classList.add('past');
  });
});
document.addEventListener('scroll', () => {
  if (turnReplayRun) placeTurnReplayBar();
}, { passive: true, capture: true });

// A dialog (log, rules, end report) or leaving the game ends the replay.
function syncTurnReplayWithScreen() {
  if (turnReplayRun && (getTopModalShell() || document.body.dataset.screen !== 'game')) closeTurnReplay();
}
const turnReplayScreenObserver = new MutationObserver(syncTurnReplayWithScreen);
turnReplayScreenObserver.observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
function watchTurnReplayModal(shell) {
  turnReplayScreenObserver.observe(shell, { attributes: true, attributeFilter: ['class'] });
}
document.querySelectorAll('.modal-shell').forEach(watchTurnReplayModal);
new MutationObserver((records) => {
  records.forEach((record) => record.addedNodes.forEach((node) => {
    if (node instanceof HTMLElement && node.classList.contains('modal-shell')) watchTurnReplayModal(node);
  }));
}).observe(document.body, { childList: true });

/* ---------- Watching the game ---------- */
function scheduleAutoTurnReplay() {
  turnReplayAutoWaiting = true;
  const tryStart = () => {
    if (!turnReplayAutoWaiting) return;
    if (!isTurnReplayGameOnScreen() || getTopModalShell()) {
      window.setTimeout(tryStart, 600);
      return;
    }
    if (!getAvailableTurnReplay()) {
      turnReplayAutoWaiting = false;
      flushTurnReplayQueue();
      return;
    }
    startTurnReplay({ auto: true });
  };
  window.setTimeout(tryStart, 350);
}

onPremiumStateChange((before, after) => {
  if (!after) return;
  if (turnReplayRun && after !== turnReplayRun.state) closeTurnReplay();
  if (after.winner) {
    pendingTurnReplay = null;
    turnReplayAutoWaiting = false;
    flushTurnReplayQueue();
    return;
  }
  if (before && before.turn > after.turn) replaySeatSnapshots.clear();
  const viewerSeats = getViewerPlayers(after);
  // One of your turns just ended: remember the board as you saw it.
  if (before && before.activePlayer !== after.activePlayer && viewerSeats.includes(before.activePlayer)) {
    const snapshot = snapshotForTurnReplay(before, before.activePlayer);
    replaySeatSnapshots.set(before.activePlayer, snapshot);
    storeTurnReplaySnapshot(before.activePlayer, snapshot);
  }
  const seat = after.activePlayer;
  if (!viewerSeats.includes(seat)) {
    // Someone else's move arrived while the game wasn't on screen.
    if (!before || !isTurnReplayGameOnScreen()) turnReplayMissedLive = true;
    return;
  }
  const turnStarted = !before || before.activePlayer !== seat || before.turn !== after.turn;
  if (!turnStarted) return;
  const missed = turnReplayMissedLive || !before;
  turnReplayMissedLive = false;
  const key = `${getGameEpochKey()}|${after.turn}|${seat}`;
  // Reopening a game mid-turn: the board already has your own moves on it.
  if (!before && hasHandledReplayTurn(key)) {
    pendingTurnReplay = null;
    return;
  }
  rememberReplayTurn(key);
  const snapshot = getTurnReplaySnapshot(seat);
  const steps = snapshot ? buildTurnReplaySteps(snapshot, after, seat) : [];
  pendingTurnReplay = { epoch: getGameEpochKey(), seat, turn: after.turn, steps };
  syncTurnReplayLogKey();
  if (!steps.length || isLocalMode() || !missed || activeScenario?.tutorial || !canInteract(after)) return;
  scheduleAutoTurnReplay();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  if (turnReplayRun) closeTurnReplay();
  if (currentGameState && !getViewerPlayers(currentGameState).includes(currentGameState.activePlayer)) turnReplayMissedLive = true;
});

/* ---------- Replay key in the match log ---------- */
const turnReplayLogKey = document.createElement('button');
turnReplayLogKey.type = 'button';
turnReplayLogKey.className = 'secondary-button nw-replay-log-key hidden';
turnReplayLogKey.innerHTML = '<span aria-hidden="true">▶</span> <span class="nw-replay-log-label">Replay their turn</span>';
logList?.parentElement?.querySelector('h3')?.after(turnReplayLogKey);

function syncTurnReplayLogKey() {
  const replay = getAvailableTurnReplay();
  turnReplayLogKey.classList.toggle('hidden', !replay);
  if (replay) {
    const events = getTurnReplayEventCount(replay.steps);
    turnReplayLogKey.querySelector('.nw-replay-log-label').textContent = `Replay their turn · ${events} ${events === 1 ? 'event' : 'events'}`;
  }
}

turnReplayLogKey.addEventListener('click', () => {
  closeSettingsModal();
  window.setTimeout(() => startTurnReplay(), 160);
});
const settingsModalForReplay = document.getElementById('settings-modal');
if (settingsModalForReplay) {
  new MutationObserver(syncTurnReplayLogKey).observe(settingsModalForReplay, { attributes: true, attributeFilter: ['class'] });
}
