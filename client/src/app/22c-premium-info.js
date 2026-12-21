/* ================================================================
 * Premium layer, part 4: information. A clearer game log (icons,
 * colours, filters, tap to jump), illustrated rules with a unit guide,
 * a mode picker with previews, and consistent fleet names.
 * ================================================================ */

/* ---------- Clear naming: no raw unit ids or "Player 2" left in text ---------- */
const RAW_UNIT_ID_PATTERN = new RegExp(`\\b(${Object.keys(UNIT_LABELS).filter((key) => key.includes('_')).sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');
function cleanDisplayText(text) {
  return String(text)
    .replace(/\b[Pp]layer ([1-4])\b/g, (_match, player) => getPlayerDisplayName(Number(player)))
    .replace(/\bP([1-4])\b/g, (_match, player) => getPlayerDisplayName(Number(player)))
    .replace(RAW_UNIT_ID_PATTERN, (match) => UNIT_LABELS[match] || match);
}

const premiumBaseFormatLogEntries = formatLogEntries;
// Leftover raw names only. Not the "P1" shorthand: in the log that is a board square.
formatLogEntries = function premiumFormatLogEntries(entries) {
  return premiumBaseFormatLogEntries(entries).map((line) => String(line)
    .replace(/\bPlayer ([1-4])\b/g, (_match, player) => getLogFleetName(player))
    .replace(RAW_UNIT_ID_PATTERN, (match) => UNIT_LABELS[match] || match)
    // The key that does this is "Build harbor"; the engines' log line calls the same thing a dock.
    .replace(/\bBuilt dock for\b/g, 'Built a harbor for'));
};

/* ---------- Game log ---------- */
const LOG_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'battle', label: 'Battles', icon: '⚔' },
  { id: 'capture', label: 'Captures', icon: '🚩' },
  { id: 'build', label: 'Builds', icon: '🛠' },
  { id: 'move', label: 'Moves', icon: '➜' },
];
let logFilter = 'all';

function categorizeLogEntry(raw) {
  const text = raw.toLowerCase();
  if (/(captur|claimed|took |takes |holds |conquer|secured)/.test(text)) return 'capture';
  if (/(attack|hit |rolled|destroyed|sunk|counter|battle|blitz|damage|avenge|shot down|dice)/.test(text)) return 'battle';
  if (/(built|bought|loaded|placed|repair|deployed|purchase)/.test(text)) return 'build';
  if (/(moved|landed|boarded|embark|disembark|regroup|launched|sailed|fortif)/.test(text)) return 'move';
  return 'other';
}

function getLogEntryJump(raw) {
  const coords = Array.from(raw.matchAll(/\((\d+), ?(\d+)\)/g));
  if (coords.length) {
    const last = coords[coords.length - 1];
    return { row: Number(last[1]), col: Number(last[2]) };
  }
  const state = currentGameState;
  if (state && WorldMap.isWorldState(state)) {
    const lower = raw.toLowerCase();
    const island = (state.islands || [])
      .filter((entry) => entry.territoryName)
      .sort((a, b) => b.territoryName.length - a.territoryName.length)
      .find((entry) => lower.includes(entry.territoryName.toLowerCase()));
    if (island?.cells?.length) {
      const art = WorldMap.getTerritoryArt?.(island.territoryId);
      return art?.label ? { row: Math.floor(art.label.y), col: Math.floor(art.label.x) } : island.cells[0];
    }
  }
  return null;
}

function ensureLogToolbar() {
  let toolbar = document.getElementById('pm-log-filters');
  if (toolbar) return toolbar;
  toolbar = document.createElement('div');
  toolbar.id = 'pm-log-filters';
  toolbar.className = 'pm-log-filters';
  toolbar.setAttribute('role', 'tablist');
  toolbar.innerHTML = LOG_CATEGORIES.map((category) => `<button type="button" role="tab" data-log-filter="${category.id}">${category.icon ? `<span>${category.icon}</span>` : ''}${category.label}</button>`).join('');
  logList.before(toolbar);
  toolbar.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button[data-log-filter]') : null;
    if (!button) return;
    logFilter = button.dataset.logFilter;
    if (currentGameState) renderLog(currentGameState, { force: true });
  });
  return toolbar;
}

/* What an empty log says: the whole log is quiet, or the chosen filter has nothing (with a way back to All). */
const LOG_EMPTY_FILTER_TEXT = {
  battle: 'No battles yet.',
  capture: 'No captures yet.',
  build: 'No ships built yet.',
  move: 'No moves yet.',
};
function renderLogEmptyState(total) {
  const empty = document.createElement('div');
  empty.className = 'empty-state pm-log-empty';
  empty.setAttribute('role', 'status');
  // Under All, a log of only hidden lines (a phase change at the start of a game) is quiet too.
  if (!total || logFilter === 'all') {
    empty.innerHTML = '<b aria-hidden="true">⚓</b><strong>The log is quiet</strong><span>Moves, shots, builds and captures are recorded here as the battle unfolds.</span>';
    return empty;
  }
  const icon = LOG_CATEGORIES.find((entry) => entry.id === logFilter)?.icon || '•';
  empty.innerHTML = `<b aria-hidden="true">${icon}</b><strong>${escapeHtml(LOG_EMPTY_FILTER_TEXT[logFilter] || 'Nothing of that kind yet.')}</strong><button type="button" class="secondary-button" data-log-show-all>Show all ${total} event${total === 1 ? '' : 's'}</button>`;
  empty.querySelector('[data-log-show-all]').addEventListener('click', () => {
    logFilter = 'all';
    if (currentGameState) renderLog(currentGameState, { force: true });
    document.querySelector('#pm-log-filters button[data-log-filter="all"]')?.focus();
  });
  return empty;
}

/* One battle, one card: the engine logs an attack as several lines (the shot, each roll, missiles
   shot down, the damage, the return fire). Read newest first they ran backwards ("Counterattack:
   none" above the shot it answered). They now fold into one card: the outcome as its headline,
   the rest beneath in the order it happened. Turns get a divider ("Turn 4 · Black") in place of
   the "ended their turn" / "entered build phase" lines. */
const LOG_ATTACK_START = /^(?:Player \S+(?: \S+)? attacks Player (?:[1-4]|pirate|engineer) \S+ with \d+ (?:dice|die)|Tower \S+ attacks Player (?:[1-4]|pirate|engineer) \S+ with \d+ (?:dice|die)|Player (?:[1-4]|pirate|engineer) fired an? .+ from \S+ at Player (?:[1-4]|pirate|engineer) \S+|Player (?:[1-4]|pirate|engineer) used .+ (?:targeting|bombing) with \S+)\.$/;
const LOG_ATTACK_PART = /^(?:Attack roll|Counterattack|Defensive fire|Escort rule|(?!Attack |Counterattack )\S+ roll \d+: (?:hit|miss)|\S+: automatic hit\.|Player (?:[1-4]|pirate|engineer) \S+ (?:attacked|hit|torpedoed) Player (?:[1-4]|pirate|engineer) \S+ (?:for|with a Tomahawk for) \d+ damage|Player (?:[1-4]|pirate|engineer) \S+ was destroyed|Player (?:[1-4]|pirate|engineer) (?:\S+ )?infected Player|Player (?:[1-4]|pirate|engineer) \S+ burned flares and escaped|Player [1-4] destroyed a pirate ship and earned |Player (?:[1-4]|pirate|engineer) \S+ deployed flares and avoided destruction|Player [1-4]'s .+ was lost at sea when its transport sank)/;
const LOG_ATTACK_RESULT = /^Player ([1-4]|pirate|engineer) (\S+) (?:(?:(?:attacked|hit|torpedoed) Player (?:[1-4]|pirate|engineer) \S+|hit Player (?:[1-4]|pirate|engineer) \S+ with a Tomahawk) for \d+ damage|infected Player (?:[1-4]|pirate|engineer) \S+(?: with an? (?:torpedo|Tomahawk) strike)?)\.$|^Player (?:[1-4]|pirate|engineer) \S+ burned flares and escaped/;
const LOG_INTERCEPT = /^Intercept: /;
const LOG_FIRE_START = /^Player (?:[1-4]|pirate|engineer) fired an? /;
const LOG_INTERCEPT_DOWN = /^Intercept: .+ shot down /;
const LOG_RAM = /^Player (?:[1-4]|pirate|engineer) \S+(?: \([^)]*\))? rammed /;
const LOG_DESTROYED = /^Player (?:[1-4]|pirate|engineer) \S+ was destroyed/;
const LOG_MINE = /^A mine at \((\d+), ?(\d+)\) exploded under Player ([1-4]|pirate|engineer) (\S+) /;
const LOG_MOVE = /^Player ([1-4]|pirate|engineer) (\S+) moved from \((\d+), ?(\d+)\) to \((\d+), ?(\d+)\)\.$/;
const LOG_RISK_ROUND = /^Battle for (.+?): /;
const LOG_RISK_END = /^.+ (?:won|broke off) the battle for (.+?) \(/;
const LOG_RISK_TAKE = /^.+'s troops took /;
const LOG_TURN_END = /^Player ([1-4]) ended their turn\.$/;
const LOG_PHASE_LINE = /^Player [1-4] entered (?:build|action) phase\.$/;
/** Lines that only explain an attack (dice, return fire): meaningless once their attack is gone. */
const LOG_ORPHAN_DETAIL = /^(?:Attack roll|Counterattack|Defensive fire|Escort rule|(?!Attack |Counterattack )\S+ roll \d+: (?:hit|miss)|\S+: automatic hit\.)/;
const LOG_COUNTER_NONE = {
  'Counterattack: none (attacker out of range).': 'No return fire: out of range.',
  'Counterattack: none (stand-off weapon).': 'No return fire: a stand-off weapon.',
  'Counterattack: none.': 'No return fire.',
  'Counterattack: defender destroyed.': 'No return fire: the target went down.',
  'Counterattack: miss.': 'Return fire missed.',
};

function makeLogEntry(raw, text, details = []) {
  const jumpLine = [raw, ...details.map((part) => part.raw)].reverse().find((line) => getLogEntryJump(line));
  const move = raw.match(LOG_MOVE);
  return {
    raw,
    category: categorizeLogEntry(raw),
    player: Number(raw.match(/Player ([1-4])/)?.[1]) || null,
    jump: jumpLine ? getLogEntryJump(jumpLine) : null,
    text,
    details: details.map((part) => ({ text: part.text, raw: part.raw, key: part.key || / was destroyed\b| earned \d+ Pirate Point| avoided destruction| was lost at sea /.test(part.raw) })),
    move: move && !details.length ? { unit: `${move[1]} ${move[2]}`, from: `${move[3]},${move[4]}`, to: `${move[5]},${move[6]}` } : null,
  };
}

/* A world-map round, "Battle for Peru: Black rolled 6-4, Gray rolled 5 (attacker lost 0, defender lost 1)."
   reads as "Round 1: Black 6-4 vs Gray 5. Gray lost 1." under its battle's outcome. */
function formatRiskRound(text, round) {
  const m = String(text).match(/^Battle for .+?: (.+) rolled ([\d-]+), (.+) rolled ([\d-]+) \(attacker lost (\d+), defender lost (\d+)\)\.$/);
  if (!m) return text;
  const losses = [[m[1], Number(m[5])], [m[3], Number(m[6])]].filter(([, lost]) => lost > 0).map(([who, lost]) => `${who} lost ${lost}`);
  return `Round ${round}: ${m[1]} ${m[2]} vs ${m[3]} ${m[4]}.${losses.length ? ` ${losses.join(', ')}.` : ''}`;
}

function buildLogDisplayGroups(state, raw, formatted) {
  const groups = [{ player: null, entries: [] }];
  let current = groups[0];
  const lineAt = (at) => String(raw[at] ?? '');
  const part = (at, extra = {}) => ({ raw: lineAt(at), text: LOG_COUNTER_NONE[raw[at]] || formatted[at] || lineAt(at), ...extra });
  // Long games trim the log to its latest lines (shared/naval-extras.js), so it can open
  // part-way through a battle: a stray "No return fire." or "Attack roll ..." whose attack
  // was cut off. Those say nothing on their own.
  let first = 0;
  while (first < raw.length && LOG_ORPHAN_DETAIL.test(lineAt(first))) first += 1;
  for (let index = first; index < raw.length; index += 1) {
    const line = lineAt(index);
    const ended = line.match(LOG_TURN_END);
    if (ended) {
      current.player = Number(ended[1]);
      current = { player: null, entries: [] };
      groups.push(current);
      continue;
    }
    if (LOG_PHASE_LINE.test(line)) continue;

    // A world-map battle: its rounds, the land it took, and how it ended.
    const risk = line.match(LOG_RISK_ROUND);
    if (risk) {
      const parts = [];
      let next = index;
      let end = null;
      while (next < raw.length) {
        const candidate = lineAt(next);
        if (candidate.match(LOG_RISK_ROUND)?.[1] === risk[1]) parts.push(part(next, { text: formatRiskRound(formatted[next] || candidate, parts.filter((p) => LOG_RISK_ROUND.test(p.raw)).length + 1) }));
        else if (LOG_RISK_TAKE.test(candidate)) parts.push(part(next, { key: true }));
        else if (candidate.match(LOG_RISK_END)?.[1] === risk[1]) { end = part(next); next += 1; break; }
        else break;
        next += 1;
      }
      const headline = end || parts.pop();
      const entry = makeLogEntry(headline.raw, headline.text, parts);
      entry.category = 'battle';
      if (parts.some((p) => LOG_RISK_TAKE.test(p.raw))) entry.alsoIn = 'capture';
      current.entries.push(entry);
      index = next - 1;
      continue;
    }

    // Air defence fires before the strike lands: its lines open the attack that follows, or
    // stand as their own card when every attacker was shot down.
    const intercepts = [];
    let at = index;
    while (at < raw.length && LOG_INTERCEPT.test(lineAt(at))) {
      intercepts.push(part(at));
      at += 1;
    }
    // (Only aircraft are intercepted; a torpedo or missile shot that follows is a new action.)
    if (intercepts.length && (!LOG_ATTACK_START.test(lineAt(at)) || LOG_FIRE_START.test(lineAt(at)))) {
      const downIndex = intercepts.findIndex((p) => LOG_INTERCEPT_DOWN.test(p.raw));
      const headline = intercepts.splice(downIndex >= 0 ? downIndex : intercepts.length - 1, 1)[0];
      const entry = makeLogEntry(headline.raw, headline.text, intercepts);
      entry.category = 'battle';
      current.entries.push(entry);
      index = at - 1;
      continue;
    }
    const opener = lineAt(at);

    if (LOG_RAM.test(opener)) {
      const parts = [];
      let next = at + 1;
      while (next < raw.length && LOG_DESTROYED.test(lineAt(next))) { parts.push(part(next)); next += 1; }
      const entry = makeLogEntry(opener, formatted[at] || opener, parts);
      entry.category = 'battle';
      current.entries.push(entry);
      index = next - 1;
      continue;
    }

    // A mine that went off under a ship that just moved: one card, the blast as its headline.
    const mine = opener.match(LOG_MINE);
    const before = current.entries[current.entries.length - 1];
    if (mine && before?.move && before.move.unit === `${mine[3]} ${mine[4]}` && before.move.to === `${mine[1]},${mine[2]}`) {
      current.entries.pop();
      const entry = makeLogEntry(opener, formatted[at] || opener, [{ raw: before.raw, text: before.text }]);
      entry.category = 'battle';
      current.entries.push(entry);
      continue;
    }

    if (!LOG_ATTACK_START.test(opener)) {
      current.entries.push(makeLogEntry(line, formatted[index] || line));
      continue;
    }
    // Gather the attack's lines; a single damage line becomes the headline.
    const parts = [];
    let next = at + 1;
    while (next < raw.length && LOG_ATTACK_PART.test(lineAt(next)) && !LOG_ATTACK_START.test(lineAt(next))) {
      parts.push(part(next));
      next += 1;
    }
    const results = parts.filter((p) => LOG_ATTACK_RESULT.test(p.raw));
    let headline;
    let details;
    if (results.length === 1) {
      headline = results[0].text;
      details = [...intercepts, part(at), ...parts.filter((p) => p !== results[0])];
    } else {
      headline = formatted[at] || opener;
      details = [...intercepts, ...parts];
    }
    // An aircraft that moved, struck and moved on: its two legs join the battle card.
    const shooter = results[0]?.raw.match(LOG_ATTACK_RESULT);
    const after = lineAt(next).match(LOG_MOVE);
    if (shooter && before?.move && before.move.unit === `${shooter[1]} ${shooter[2]}`
      && after && `${after[1]} ${after[2]}` === before.move.unit && `${after[3]},${after[4]}` === before.move.to) {
      current.entries.pop();
      details = [{ raw: before.raw, text: before.text }, ...details, part(next)];
      next += 1;
    }
    const entry = makeLogEntry(opener, headline, details);
    entry.category = 'battle';
    current.entries.push(entry);
    index = next - 1;
  }
  current.player = Number(state?.activePlayer) || null;
  const split = splitLogTurnGroups(groups);
  numberLogTurns(state, split);
  return split;
}

/* The pirates move and fire between two fleets' turns: their lines get a "Pirates" divider of their
   own instead of opening the next fleet's turn. A fleet's shipyard income ("Black gained 1 shipyard
   income.", one card every turn) becomes "+1 income" on its turn divider. */
const LOG_PIRATE_LINE = /^(?:A pirate ship appeared at |Player pirate )/;
const LOG_INCOME = /^Player ([1-4]) gained (\d+) shipyard income\.$/;
function splitLogTurnGroups(groups) {
  const split = [];
  groups.forEach((group) => {
    let lead = 0;
    while (lead < group.entries.length && LOG_PIRATE_LINE.test(group.entries[lead].raw)) lead += 1;
    if (lead) split.push({ player: 'pirate', entries: group.entries.slice(0, lead) });
    const rest = { ...group, entries: [], income: 0 };
    group.entries.slice(lead).forEach((entry) => {
      const income = entry.raw.match(LOG_INCOME);
      if (income && group.player && Number(income[1]) === group.player) rest.income += Number(income[2]);
      else rest.entries.push(entry);
    });
    split.push(rest);
  });
  return split;
}

/* Turn numbers, counted back from the current one the way the engine counts: a new turn
   starts when play comes round to whoever moved first. */
function numberLogTurns(state, groups) {
  const seats = getPlayerNumbersFromState(state);
  const first = state?.firstPlayer || seats[0];
  const order = (seat) => (seats.indexOf(seat) - seats.indexOf(first) + seats.length) % seats.length;
  let turn = Number(state?.turn) || 0;
  let later = null;
  for (let g = groups.length - 1; g >= 0; g -= 1) {
    const group = groups[g];
    if (!seats.includes(group.player)) { group.turn = null; continue; }
    if (later && seats.includes(group.player) && seats.includes(later.player) && order(later.player) <= order(group.player)) turn -= 1;
    group.turn = turn > 0 && seats.includes(group.player) ? turn : null;
    later = group;
  }
}

function renderLogTurnDivider(group, isCurrent) {
  const item = document.createElement('li');
  item.className = 'pm-log-turn';
  const pirates = group.player === 'pirate';
  item.style.setProperty('--pm-color', pirates ? '#b8473d' : getSeatColor(group.player));
  const name = pirates ? 'Pirates' : getLogFleetName(group.player);
  const income = group.income ? `<em class="pm-log-income">+${group.income} income</em>` : '';
  item.innerHTML = `<span>${group.turn ? `Turn ${group.turn} · ` : ''}${escapeHtml(name)}</span>${income}${isCurrent ? '<small>now</small>' : ''}`;
  return item;
}

function renderLogEntryItem(entry) {
  const item = document.createElement('li');
  item.className = `pm-log-entry pm-log-${entry.category}${entry.jump ? ' pm-log-jump' : ''}`;
  item.style.setProperty('--pm-color', entry.player ? getSeatColor(entry.player) : 'transparent');
  if (entry.jump) {
    item.dataset.row = entry.jump.row;
    item.dataset.col = entry.jump.col;
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
  }
  const icon = entry.icon || LOG_CATEGORIES.find((category) => category.id === entry.category)?.icon || '•';
  const details = entry.details.length
    ? `<span class="pm-log-details">${entry.details.map((line) => (line.key ? `<strong>${escapeHtml(line.text)}</strong>` : `<span>${escapeHtml(line.text)}</span>`)).join('')}</span>`
    : '';
  item.innerHTML = `<span class="pm-log-icon" aria-hidden="true">${icon}</span><span class="pm-log-text">${escapeHtml(entry.text)}${details}</span>${entry.jump ? '<span class="pm-log-go">View</span>' : ''}`;
  return item;
}

/* ---------- Fog: the log keeps other fleets' secrets ----------
 * In fog or a storm the board hides what your ships can't see, but the log listed every
 * enemy move with its squares ("Gray's Destroyer moved from G10 to F7.") and a View key that
 * jumped there. Now a card stays only when your side (you or an ally) is in it: your own
 * moves and builds, shots you fired or took. Captures stay too (island colours show on the
 * board anyway). The rest of a turn's cards fold into one "Hidden by the fog" line. Once the
 * battle is over the whole log opens up. */
const LOG_FOG_PLAYER = /\bPlayer ([1-4]|pirate)\b|\bp([1-4])-[a-z_]/g;
const LOG_FOG_PIRATE_APPEARS = /^A pirate ship appeared at /;

function getLogFogViewers(state) {
  if (!state || state.winner || !isFogWeather(state)) return null;
  const viewers = getVisibilityPerspectivePlayers(state);
  return viewers.length ? viewers : null;
}

function isLogEntrySeenInFog(state, entry, viewers) {
  if (entry.category === 'capture') return true;
  const lines = [entry.raw, ...entry.details.map((part) => part.raw || '')];
  const owners = new Set();
  lines.forEach((line) => {
    for (const match of String(line).matchAll(LOG_FOG_PLAYER)) owners.add(match[1] === 'pirate' ? 'pirate' : Number(match[1] || match[2]));
  });
  const ours = (owner) => viewers.some((player) => player === owner || areOwnersAllied(state, player, owner));
  if ([...owners].some(ours)) return true;
  // A battle card's headline can be its result line ("Gray's B-2 hit Black's Destroyer"),
  // whose raw text isn't kept on the card: look for your side's units by name too.
  const text = [entry.text, ...entry.details.map((part) => part.text || '')].join(' ');
  const seats = getPlayerNumbersFromState(state).filter(ours);
  if (seats.some((seat) => text.includes(`${getLogFleetName(seat)}'s `))) return true;
  if (!owners.size) return !LOG_FOG_PIRATE_APPEARS.test(entry.raw);
  return false;
}

function veilLogGroupsInFog(state, groups) {
  const viewers = getLogFogViewers(state);
  if (!viewers) return groups;
  return groups.map((group) => {
    const entries = [];
    let veil = null;
    group.entries.forEach((entry) => {
      if (isLogEntrySeenInFog(state, entry, viewers)) {
        entries.push(entry);
        return;
      }
      if (!veil) {
        veil = { raw: '', category: 'move', icon: '≈', player: Number(group.player) || null, jump: null, text: '', details: [], move: null, hidden: 0 };
        entries.push(veil);
      }
      veil.hidden += 1;
    });
    if (veil) {
      const who = group.player === 'pirate' ? 'The pirates' : (Number(group.player) ? getLogFleetName(group.player) : 'Other fleets');
      veil.text = `Hidden by the fog: ${who} took ${veil.hidden} ${veil.hidden === 1 ? 'action' : 'actions'} out of sight.`;
    }
    return { ...group, entries };
  });
}

let logRenderedKey = '';
renderLog = function premiumRenderLog(state, options = {}) {
  const raw = state?.log || [];
  // Up to 300 entries are rebuilt each time: only do it while the log is on
  // screen, and only when there is something new.
  // A class check, not offsetParent: reading layout here forced a full reflow every render.
  const visible = Boolean(document.getElementById('settings-modal')?.classList.contains('visible')) || options.force;
  const fogViewers = getLogFogViewers(state);
  const key = `${state?.logTrimmed || 0}|${raw.length}|${raw[raw.length - 1] || ''}|${logFilter}|${fogViewers ? fogViewers.join(',') : ''}`;
  if (!visible || key === logRenderedKey) return;
  logRenderedKey = key;
  const formatted = formattedLogEntries.length === raw.length ? formattedLogEntries : (formattedLogEntries = formatLogEntries(raw));
  const toolbar = ensureLogToolbar();
  toolbar.querySelectorAll('button').forEach((button) => {
    const on = button.dataset.logFilter === logFilter;
    button.classList.toggle('active', on);
    button.setAttribute('aria-selected', String(on));
  });
  const items = [];
  const groups = veilLogGroupsInFog(state, buildLogDisplayGroups(state, raw, formatted));
  for (let g = groups.length - 1; g >= 0 && items.length < 300; g -= 1) {
    const group = groups[g];
    const shown = [];
    for (let e = group.entries.length - 1; e >= 0 && items.length + shown.length < 300; e -= 1) {
      const entry = group.entries[e];
      if (logFilter !== 'all' && entry.category !== logFilter && entry.alsoIn !== logFilter) continue;
      shown.push(renderLogEntryItem(entry));
    }
    if (!shown.length && !(group.income && logFilter === 'all')) continue;
    if (group.player) items.push(renderLogTurnDivider(group, g === groups.length - 1 && !state?.winner));
    items.push(...shown);
  }
  if (!items.length) {
    logList.replaceChildren(renderLogEmptyState(raw.length));
    return;
  }
  logList.replaceChildren(...items);
};

function jumpToBoardTile(row, col) {
  closeSettingsModal();
  window.setTimeout(() => {
    scrollTileIntoView(row, col);
    const center = getBoardTileCenter(row, col);
    if (center) spawnBoardOverlay('pm-jump-ping', center, '', 1600);
  }, 120);
}

logList?.addEventListener('click', (event) => {
  const item = event.target instanceof Element ? event.target.closest('.pm-log-jump') : null;
  if (item) jumpToBoardTile(Number(item.dataset.row), Number(item.dataset.col));
});
logList?.addEventListener('keydown', (event) => {
  const item = event.target instanceof Element ? event.target.closest('.pm-log-jump') : null;
  if (item && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    jumpToBoardTile(Number(item.dataset.row), Number(item.dataset.col));
  }
});

/* ---------- Preferences in the Settings sheet ---------- */
const PREF_TOGGLES = [
  ['briefing', 'Turn briefing', 'A summary of what changed when your turn starts.'],
  ['autoAdvance', 'Auto-advance', 'Move on when nothing can act or there is nothing to spend.'],
  ['tips', 'First-time tips', 'Short hints the first time something comes up.'],
  ['cameraFollow', 'Follow the action', 'The board scrolls to show enemy moves and attacks.'],
  ['handoff', 'Pass & play cover', 'Covers the board between players\' turns until the next one taps Start. Always on in fog and storms.'],
  ['quickCpu', 'Quick computer turns', 'Shorter pauses between the computer\'s moves. Its moves and attacks still play out.'],
];
const prefsPanel = document.createElement('div');
prefsPanel.className = 'pm-prefs';
function renderPrefsPanel() {
  prefsPanel.innerHTML = `<h3>Play</h3>${PREF_TOGGLES.map(([key, label, hint]) => `
    <label class="pm-pref-row"><span><strong>${label}</strong><small>${hint}</small></span>
      <input type="checkbox" role="switch" data-pref="${key}" ${premiumPrefs[key] ? 'checked' : ''}/></label>`).join('')}
    <button type="button" class="secondary-button" data-reset-tips>Show first-time tips again</button>`;
}
renderPrefsPanel();
document.getElementById('settings-logout-button')?.after(prefsPanel);
prefsPanel.addEventListener('change', (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (input?.dataset.pref) setPremiumPref(input.dataset.pref, input.checked);
});
prefsPanel.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('[data-reset-tips]')) return;
  premiumProfile.tipsSeen = {};
  saveProfile();
  setPremiumPref('tips', true);
  renderPrefsPanel();
  showToast('Tips will show again as things come up.');
});
const premiumBaseOpenSettingsModal = openSettingsModal;
openSettingsModal = function premiumOpenSettingsModal(mode = 'settings') {
  renderPrefsPanel();
  const result = premiumBaseOpenSettingsModal(mode);
  logRenderedKey = '';
  if (currentGameState) renderLog(currentGameState, { force: true });
  return result;
};

/* ---------- Illustrated rules and the unit guide ---------- */
const RULE_ART = {
  turn: `<svg viewBox="0 0 220 70"><rect x="4" y="14" width="96" height="42" rx="10" fill="#1d5e8c"/><text x="52" y="40" text-anchor="middle" fill="#fff" font-size="15" font-weight="700">1 Action</text>
    <path d="M106 35h12" stroke="#f2c65b" stroke-width="4" stroke-linecap="round"/><path d="M114 28l8 7-8 7" fill="none" stroke="#f2c65b" stroke-width="4" stroke-linecap="round"/>
    <rect x="124" y="14" width="92" height="42" rx="10" fill="#b98a2e"/><text x="170" y="40" text-anchor="middle" fill="#fff" font-size="15" font-weight="700">2 Build</text></svg>`,
  move: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#1d4f78"/>${Array.from({ length: 5 }, (_, i) => `<rect x="${20 + i * 38}" y="18" width="34" height="34" rx="5" fill="${i < 3 ? 'rgba(242,198,91,0.35)' : 'rgba(255,255,255,0.08)'}" stroke="${i < 3 ? '#f2c65b' : 'rgba(255,255,255,0.2)'}"/>`).join('')}
    <path d="M30 42 l10 -14 l10 14 z" fill="#1c1c1f" stroke="#fff" stroke-width="1.5"/><path d="M60 35h60" stroke="#f2c65b" stroke-width="3" stroke-dasharray="4 5"/></svg>`,
  attack: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#1d4f78"/><path d="M30 46 l14 -18 l14 18 z" fill="#1c1c1f" stroke="#fff" stroke-width="1.5"/>
    <path d="M60 36 L150 36" stroke="#ff5a3c" stroke-width="4"/><path d="M146 28l12 8-12 8z" fill="#ff5a3c"/><path d="M162 46 l14 -18 l14 18 z" fill="#9aa6b4" stroke="#222" stroke-width="1.5"/>
    <circle cx="176" cy="22" r="9" fill="none" stroke="#ff5a3c" stroke-width="2"/></svg>`,
  capture: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#1d4f78"/><path d="M60 54 Q110 10 160 54 Z" fill="#c9b27a" stroke="#6a5328"/>
    <path d="M110 18 V48" stroke="#fff" stroke-width="2.5"/><path d="M110 18 h22 l-6 6 6 6 h-22z" fill="#f2c65b"/><text x="176" y="30" fill="#f2c65b" font-size="14" font-weight="800">+2</text></svg>`,
  dice: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#14324d"/>${[6, 4, 2].map((v, i) => `<rect x="${14 + i * 34}" y="20" width="28" height="28" rx="6" fill="#c8352e"/><text x="${28 + i * 34}" y="40" text-anchor="middle" fill="#fff" font-size="15" font-weight="800">${v}</text>`).join('')}
    <text x="122" y="40" fill="#cfe0ef" font-size="12" font-weight="700">vs</text>${[5, 4].map((v, i) => `<rect x="${144 + i * 34}" y="20" width="28" height="28" rx="6" fill="#f4efe2"/><text x="${158 + i * 34}" y="40" text-anchor="middle" fill="#1b2430" font-size="15" font-weight="800">${v}</text>`).join('')}</svg>`,
  lanes: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#9cc8de"/><path d="M10 10 h70 v50 h-70z" fill="#e0bd45" stroke="#2f2518"/><path d="M140 10 h70 v50 h-70z" fill="#7ca85a" stroke="#2f2518"/>
    <path d="M80 35 H140" stroke="#18222f" stroke-width="2.5" stroke-dasharray="6 5"/><circle cx="45" cy="35" r="10" fill="#1c1c1f"/><text x="45" y="39" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">5</text></svg>`,
  continent: `<svg viewBox="0 0 220 70"><rect width="220" height="70" rx="10" fill="#9cc8de"/><path d="M30 12 h90 v46 h-90z" fill="#6c8fd3" stroke="#2f2518"/><path d="M30 12 h90 v46 h-90z" fill="#1c1c1f" opacity="0.35"/>
    <rect x="132" y="22" width="62" height="26" rx="13" fill="#1c1c1f" stroke="#f2c65b" stroke-width="2"/><text x="163" y="40" text-anchor="middle" fill="#fff6d6" font-size="14" font-weight="800">★+5</text></svg>`,
};

const RULE_SECTIONS = {
  basics: {
    label: 'Basics',
    cards: [
      ['turn', 'Two phases a turn', 'In the Action phase your units move and attack. In the Build phase you spend materials at your shipyard. Press End Phase, then End Turn.'],
      ['move', 'Moving', 'Tap a unit: highlighted squares show where it can go. On the world map, drag from your territory to another to move.'],
      ['capture', 'Income', 'Islands you hold pay materials every turn. Docks store extra income on an island.'],
    ],
  },
  combat: {
    label: 'Combat',
    cards: [
      ['attack', 'Attacking', 'Tap an enemy in range. The card shows your dice, the chance to sink it and any return fire. Units in range can join the volley.'],
      ['dice', 'Counterattacks', 'Most targets shoot back if they survive. Stealth units and some aircraft are immune. Hits land first on escorts sharing a square.'],
    ],
  },
  world: {
    label: 'World map',
    cards: [
      ['lanes', 'Armies and sea lanes', 'Troops move one territory at a time and must leave one behind. They cross water only on the dashed sea lanes, or aboard ships.'],
      ['dice', 'Risk battles', 'Troop fights use Risk dice: up to 3 attack dice against 2 defence dice, highest pairs compared, ties to the defender. Raiders roll two dice and keep the best. Raiders die first, SEALs last.'],
      ['continent', 'Continents', 'Hold a whole continent for its bonus Marines each turn. Teammates share a continent they hold together, split by how much each holds.'],
      ['capture', 'Winning', 'Holding every territory wins in any mode. The mode you picked can win too: sink the carriers in Carrier Hunt, wipe everyone out in Domination, and so on. Aircraft never hold ground: boots are needed to capture.'],
    ],
  },
  modes: {
    label: 'Modes',
    cards: null,
  },
  units: {
    label: 'Units',
    cards: null,
  },
};

const MODE_INFO = {
  carrier_elimination: { name: 'Carrier Hunt', tag: 'Classic', text: 'Sink every enemy aircraft carrier to win.' },
  domination: { name: 'Domination', tag: 'Conquest', text: 'Wipe out every enemy unit, ships, troops and docks alike. Opens on the World Map, but plays on any map.' },
  capture_flag: { name: 'Capture the Flag', tag: 'Objective', text: 'Steal the enemy flag and carry it to your shipyard on a boat.' },
  king_of_hill: { name: 'King of the Hill', tag: 'Score race', text: 'Hold the Hill island at the start of your turns to score.' },
  smear_engineer: { name: 'Smear the Engineer', tag: 'Chaos', text: 'Carry the engineer flag on a lone ship to score each turn.' },
  pirate_killer: { name: 'Pirate Killer', tag: 'Score race', text: 'A pirate spawns every turn. First to sink 10 wins.' },
  zombie: { name: 'Zombie Fleet', tag: 'Survival', text: 'Infected fleets turn the ships they sink.' },
  gauntlet: { name: 'The Gauntlet', tag: 'Co-op', text: 'Survive ten waves of enemies, alone or with a friend.' },
  harbor_town: { name: 'Harbor Town', tag: 'Co-op', text: 'Take the harbor, then hold it through six rounds.' },
};

const MAP_INFO = {
  random: { tag: 'Varied', art: 'random' },
  arctic: { tag: 'Icebergs', art: 'arctic' },
  strait: { tag: 'Choke point', art: 'strait' },
  world_map: { tag: 'Risk rules', art: 'world' },
  three_isles: { tag: 'Risk rules', art: 'isles' },
  open_ocean: { tag: 'Pure naval', art: 'ocean' },
  custom: { tag: 'Your design', art: 'custom' },
};

function getModePreviewSvg(kind) {
  const sea = '<rect width="96" height="60" rx="8" fill="#1d4f78"/><path d="M0 48 Q12 44 24 48 T48 48 T72 48 T96 48" stroke="#5fa3cf" stroke-width="1.5" fill="none" opacity="0.6"/>';
  const ship = (x, y, color = '#1c1c1f', w = 22) => `<path d="M${x} ${y} h${w} l-3 5 h${-w + 6} z" fill="${color}" stroke="#fff" stroke-width="0.8"/><rect x="${x + w / 2 - 3}" y="${y - 5}" width="6" height="5" fill="${color}"/>`;
  const island = (x, y, r = 10, fill = '#c9b27a') => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.6}" fill="${fill}" stroke="#6a5328" stroke-width="0.8"/>`;
  const arts = {
    carrier_elimination: `${sea}${ship(18, 30, '#9aa6b4', 34)}<circle cx="35" cy="29" r="12" fill="none" stroke="#ff5a3c" stroke-width="2"/><path d="M35 13v8M35 37v8M19 29h8M43 29h8" stroke="#ff5a3c" stroke-width="2"/>${ship(62, 44)}`,
    capture_flag: `${sea}${island(48, 34, 16)}<path d="M48 12v20" stroke="#fff" stroke-width="2"/><path d="M48 12h16l-4 5 4 5h-16z" fill="#c0302e"/>${ship(12, 50)}`,
    king_of_hill: `${sea}${island(48, 36, 18, '#d9c27f')}<path d="M36 26l4-10 8 7 8-7 4 10z" fill="#f2c65b" stroke="#7a5a12"/>${ship(70, 50, '#9aa6b4')}`,
    smear_engineer: `${sea}${ship(34, 34, '#1c1c1f', 26)}<path d="M47 12v16" stroke="#fff" stroke-width="2"/><path d="M47 12h14l-4 4 4 4h-14z" fill="#f2c65b"/>`,
    pirate_killer: `${sea}${ship(30, 36, '#3b2414', 30)}<text x="45" y="24" text-anchor="middle" font-size="16">☠</text>`,
    zombie: `${sea}${ship(14, 30, '#3c8f3a')}${ship(52, 40, '#3c8f3a')}<circle cx="70" cy="18" r="7" fill="#7cff6b" opacity="0.6"/>`,
    gauntlet: `${sea}${[0, 1, 2].map((i) => `<path d="M${60 + i * 10} ${14 + i * 12}l-10 6 10 6" fill="none" stroke="#ff8a5c" stroke-width="2"/>`).join('')}${ship(10, 34)}`,
    harbor_town: `${sea}<rect x="54" y="12" width="36" height="30" fill="#c9b27a"/>${[0, 1, 2].map((i) => `<path d="M${57 + i * 11} 26l5-7 5 7v10h-10z" fill="#b5523b"/>`).join('')}<rect x="44" y="36" width="12" height="4" fill="#6a5328"/>${ship(10, 40)}`,
    random: `${sea}${island(20, 20, 8)}${island(60, 16, 10)}${island(40, 40, 9)}${island(78, 44, 7)}`,
    arctic: `<rect width="96" height="60" rx="8" fill="#5d8fb3"/>${[[18, 18], [62, 14], [44, 40], [80, 42]].map(([x, y]) => `<path d="M${x - 8} ${y + 5}l5-10 6 3 5 7z" fill="#eef6fb" stroke="#9cc4dc"/>`).join('')}${island(30, 46, 7, '#e8eef2')}`,
    strait: `${sea}<path d="M0 0h96v18 Q60 26 48 22 Q30 18 0 24z" fill="#c9b27a" stroke="#6a5328"/><path d="M0 60h96V40 Q60 34 48 38 Q30 42 0 36z" fill="#c9b27a" stroke="#6a5328"/>${ship(38, 30)}`,
    world: `<rect width="96" height="60" rx="8" fill="#9cc8de"/><svg x="4" y="2" width="88" height="56" viewBox="0 0 ${WorldMap.GRID_SIZE} ${WorldMap.GRID_SIZE}" preserveAspectRatio="none"><path d="${WorldMap.COAST_PATH}" fill="#c9a85c" stroke="#2f2518" stroke-width="0.15"/></svg>`,
    isles: `<rect width="96" height="60" rx="8" fill="#9cc8de"/><svg x="18" y="2" width="60" height="56" viewBox="0 0 11 11" preserveAspectRatio="none"><path d="${WorldMap.ATLASES.isles.coastPath}" fill="#c9a85c" stroke="#2f2518" stroke-width="0.12"/></svg>`,
    ocean: `${sea}<path d="M0 22 Q12 18 24 22 T48 22 T72 22 T96 22" stroke="#5fa3cf" stroke-width="1.5" fill="none" opacity="0.6"/>${ship(16, 30)}${ship(60, 20, '#9aa6b4')}`,
    custom: `${sea}${Array.from({ length: 6 }, (_, c) => Array.from({ length: 4 }, (_, r) => `<rect x="${8 + c * 14}" y="${4 + r * 14}" width="12" height="12" fill="${(c + r * 3) % 5 === 0 ? '#c9b27a' : 'rgba(255,255,255,0.08)'}"/>`).join('')).join('')}<path d="M70 44l14-14 4 4-14 14h-4z" fill="#f2c65b" stroke="#7a5a12"/>`,
  };
  return `<svg class="pm-mode-art" viewBox="0 0 96 60" aria-hidden="true">${arts[kind] || sea}</svg>`;
}

function decorateModePicker() {
  document.querySelectorAll('input[name="objective-mode"], input[name="board-layout-mode"]').forEach((input) => {
    const label = input.closest('.layout-option');
    if (!label || label.querySelector('.pm-mode-art')) return;
    const isMap = input.name === 'board-layout-mode';
    const info = isMap ? MAP_INFO[input.value] : MODE_INFO[input.value];
    const kind = isMap ? info?.art : input.value;
    label.classList.add('pm-mode-card');
    label.insertAdjacentHTML('afterbegin', getModePreviewSvg(kind));
    const strong = label.querySelector('.layout-option-copy strong');
    if (strong && info?.tag) strong.insertAdjacentHTML('afterend', `<em class="pm-mode-tag">${info.tag}</em>`);
    label.closest('.layout-option-list')?.classList.add('pm-mode-grid');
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
/* Decorated once the lobby art (22e) is loaded: see 22f. */

/** Says what the guide's shorthand means where a card uses it (the battleship's "3*", the landing ship's "W / L"). */
function unitGuideStatNote(type, rule) {
  if (type === 'battleship') {
    return `<p class="pm-unit-note">* ${rule.attackDice ?? 0} railgun dice: before firing, choose one target, a row, a column or a convoy to spread them over.</p>`;
  }
  if (type === 'amphibious') {
    return '<p class="pm-unit-note">W: against ships at sea. L: against targets on land.</p>';
  }
  return '';
}

function renderUnitGuide(filter = 'all') {
  const rules = currentUnitRules || {};
  const order = ['carrier', 'battleship', 'cruiser', 'destroyer', 'frigate', 'submarine', 'amphibious', 'swcc', 'plane', 'f35', 'f22', 'helicopter', 'drone', 'stealth_bomber', 'marine', 'marine_raider', 'seal', 'dock', 'tower'];
  const kindOf = (type) => {
    const rule = rules[type] || {};
    if (rule.isStructure || ['dock', 'tower'].includes(type)) return 'structures';
    if (rule.isAircraft) return 'aircraft';
    if (['marine', 'marine_raider', 'seal'].includes(type)) return 'troops';
    return 'ships';
  };
  const visible = order.filter((type) => rules[type] && (filter === 'all' || kindOf(type) === filter));
  const maxOf = (key) => Math.max(1, ...order.map((type) => Number(rules[type]?.[key]) || 0));
  const bar = (value, max) => `<span class="pm-bar"><i style="width:${Math.round((Math.min(value, max) / max) * 100)}%"></i></span>`;
  const chips = ['all', 'ships', 'aircraft', 'troops', 'structures'].map((kind) => `<button type="button" data-unit-filter="${kind}" class="${kind === filter ? 'active' : ''}">${kind[0].toUpperCase()}${kind.slice(1)}</button>`).join('');
  const cards = visible.map((type) => {
    const rule = rules[type];
    const attack = type === 'amphibious' ? (rule.landAttackDice || 0) : Math.max(rule.attackDice || 0, rule.antiAirDice || 0);
    const range = type === 'amphibious' ? (rule.landAttackRange || 0) : (rule.range || 0);
    const special = (getUnitSpecialRuleTextSafe(type, rule).match(/^[^.]*\./) || [''])[0];
    return `<article class="pm-unit-card">
      <header><span class="pm-unit-icon" data-icon-type="${type}"></span><div><strong>${escapeHtml(UNIT_LABELS[type] || type)}</strong><small>${kindOf(type).replace(/s$/, '')} · ${rule.cost ?? 0} materials</small></div></header>
      <dl>
        <div><dt>Health</dt><dd>${bar(rule.hp || 0, 5)}<b>${rule.hp ?? 0}</b></dd></div>
        <div><dt>Move</dt><dd>${bar(rule.move || 0, maxOf('move'))}<b>${rule.move ?? 0}</b></dd></div>
        <div><dt>Range</dt><dd>${bar(range, maxOf('range'))}<b>${formatUnitRange(type, rule)}</b></dd></div>
        <div><dt>Attack</dt><dd>${bar(attack, 4)}<b>${formatUnitAttack(type, rule)}</b></dd></div>
      </dl>
      ${special ? `<p>${escapeHtml(special)}</p>` : ''}
      ${unitGuideStatNote(type, rule)}
    </article>`;
  }).join('');
  return `<div class="pm-unit-filters">${chips}</div><div class="pm-unit-grid">${cards || '<div class="empty-state">Unit stats load when you start a game.</div>'}</div>`;
}

function getUnitSpecialRuleTextSafe(type, rule) {
  try {
    return String(getUnitSpecialRuleText(type, rule) || '');
  } catch (error) {
    return '';
  }
}

function renderRulesSection(sectionId) {
  if (sectionId === 'units') return renderUnitGuide(rulesUnitFilter);
  if (sectionId === 'modes') {
    return `<div class="pm-rule-grid">${Object.entries(MODE_INFO).map(([id, info]) => `
      <article class="pm-rule-card">${getModeArt(id)}<div><strong>${info.name} <em class="pm-mode-tag">${info.tag}</em></strong><p>${info.text}</p></div></article>`).join('')}</div>`;
  }
  const section = RULE_SECTIONS[sectionId] || RULE_SECTIONS.basics;
  return `<div class="pm-rule-grid">${section.cards.map(([art, title, text]) => `
    <article class="pm-rule-card"><div class="pm-rule-art">${RULE_ART[art] || ''}</div><div><strong>${title}</strong><p>${text}</p></div></article>`).join('')}</div>`;
}

let rulesSection = 'basics';
let rulesUnitFilter = 'all';
const rulesBody = rulesModal?.querySelector('.stack-picker-list');

function paintUnitIcons(root) {
  root.querySelectorAll('[data-icon-type]').forEach((slot) => {
    if (slot.firstChild) return;
    slot.append(createUnitIcon({ type: slot.dataset.iconType, owner: 1, size: 'small', alt: '' }));
  });
}

function renderPremiumRules() {
  if (!rulesBody) return;
  rulesBody.classList.add('pm-rules');
  rulesBody.innerHTML = `<div class="pm-rule-tabs" role="tablist">${Object.entries(RULE_SECTIONS).map(([id, section]) => `<button type="button" role="tab" data-rule-tab="${id}" aria-selected="${id === rulesSection}" class="${id === rulesSection ? 'active' : ''}">${section.label}</button>`).join('')}</div>
    <div class="pm-rule-body">${renderRulesSection(rulesSection)}</div>`;
  paintUnitIcons(rulesBody);
  const subtitle = rulesModal.querySelector('.modal-top .hint');
  if (subtitle) subtitle.textContent = 'How to play, with pictures.';
}

async function openPremiumRules(section = rulesSection) {
  rulesSection = section;
  if (!currentUnitRules) {
    try {
      currentUnitRules = await fetchJson(withBasePath('/rules/units.json'));
    } catch (error) {
      /* the unit tab says stats load later */
    }
  }
  renderPremiumRules();
  rulesModal.classList.add('visible');
  rulesModal.setAttribute('aria-hidden', 'false');
}

openRulesModal = function premiumOpenRulesModal() {
  const world = currentGameState && WorldMap.isWorldState(currentGameState) && document.body.dataset.screen === 'game';
  openPremiumRules(world && rulesSection === 'basics' ? 'world' : rulesSection);
};

rulesBody?.addEventListener('click', (event) => {
  const tab = event.target instanceof Element ? event.target.closest('[data-rule-tab]') : null;
  const filter = event.target instanceof Element ? event.target.closest('[data-unit-filter]') : null;
  if (tab) {
    rulesSection = tab.dataset.ruleTab;
    renderPremiumRules();
  } else if (filter) {
    rulesUnitFilter = filter.dataset.unitFilter;
    renderPremiumRules();
  }
});
