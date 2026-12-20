// Rules audit: King of the Hill and domination on the world map (and Three Isles), played by people through the real
// taps, offline and online. The games and taps are those of `world-action-people-parity.mjs` (marches, boarding,
// landings, Risk battles on the battle card; other picks are the computer's), in King of the Hill and domination
// games only. On top of its checks (same board online from the seat's own device, refused from another), this one
// checks the scoring and the end of the game:
//  1. King of the Hill: Hill Points change only at the start of a fleet's turn, only for that fleet, by 1 when it
//     holds the Hill territory then (its owner, troops or not) and by 0 when it doesn't; online gives the same points;
//  2. land never changes hands to one side while only another side's troops stand in it (an assault ship's new
//     harbor included), so the Hill can't be taken from under an army;
//  3. the winner is set the moment the rules say so and never before: every territory held by one side, else in
//     King of the Hill the first to the target (highest when two are over it, allies may tie), else in
//     domination the last side with anything left on the board; a finished game takes no more picks;
//  4. the goal panel (now and then, drawn by the real renderGame) names each fleet's Hill Points, who holds the
//     Hill and which territory it is, and in domination counts the enemy units left for the player to see.
// Run: node tests/e2e/world-score-people-parity.mjs   ("World scoring parity check passed.")   GAMES=10 SEED=3
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 10);
const STEPS = Number(process.env.STEPS || 700);
const SEED = Number(process.env.SEED || 1);
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 7919);
const pick = (list) => list[Math.floor(rand() * list.length)];

// A stand-in socket.io server with several people in it (one socket per person).
function createFakeIo() {
  let onConnection = () => {};
  const io = {
    on: (event, handler) => { if (event === 'connection') onConnection = handler; },
    rooms: new Set(),
    to: (target) => ({ emit: () => { if (!io.sockets.sockets.has(target)) io.rooms.add(target); } }),
    sockets: { sockets: new Map() },
  };
  const connect = (id, userId, username) => {
    const handlers = new Map();
    const emitted = [];
    const joined = { last: '' };
    const socket = { id, userId, username, data: {}, handshake: { auth: {} }, on: (e, h) => handlers.set(e, h),
      emit: (e, p) => emitted.push([e, p]), join: (r) => { io.rooms.add(r); joined.last = r; }, leave: () => {}, io };
    io.sockets.sockets.set(id, socket);
    onConnection(socket);
    return { id, userId, send: (e, p) => handlers.get(e)?.(p), emitted, joined };
  };
  return { io, connect };
}
const { io, connect } = createFakeIo();
attachRoomManager(io);
const people = [connect('ws-a', 9751, 'score-host'), connect('ws-b', 9752, 'score-guest-b'), connect('ws-c', 9753, 'score-guest-c'), connect('ws-d', 9754, 'score-guest-d')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

async function openRoom(settings, seats, humans, cpus) {
  const seatModes = {};
  for (const p of seats) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  people[0].emitted.length = 0;
  people[0].send('join_room', { roomId: '', settings: { ...settings, seatModes } });
  await tick();
  const err0 = people[0].emitted.find(([e]) => e === 'game_error');
  if (err0) throw new Error(`Host could not open a room: ${err0[1].message}`);
  const ready = people[0].emitted.find(([, p]) => p?.roomId);
  const id = String(ready?.[1]?.roomId || people[0].joined.last || '');
  if (!getRoomRecordForTests(id)) throw new Error(`No online room was created: ${id}`);
  const owner = { 1: people[0] };
  cpus.forEach((p) => { owner[p] = people[0]; });
  const guests = humans.filter((p) => p !== 1).sort((a, b) => a - b);
  for (let i = 0; i < guests.length; i += 1) {
    const guest = people[1 + i];
    guest.emitted.length = 0;
    guest.send('join_room', { roomId: id });
    await tick();
    const err = guest.emitted.find(([e]) => e === 'game_error');
    if (err) throw new Error(`Guest could not join: ${err[1].message}`);
    owner[guests[i]] = guest;
  }
  return { id, seatModes, owner };
}

// Every message of one pick, in order, from one person's device; refused if any is refused.
const serverTry = (roomInfo, state, sends, diceSeed, from) => {
  const r = getRoomRecordForTests(roomInfo.id);
  const realRandom = Math.random;
  if (diceSeed !== undefined) Math.random = seeded(diceSeed);
  r.state = JSON.parse(JSON.stringify(state));
  r.state.seatModes = { ...roomInfo.seatModes };
  r.undoMoveState = null; r.undoMovePlayer = null;
  const before = JSON.stringify(r.state);
  let error = null;
  try {
    for (const [event, payload] of sends) {
      from.emitted.length = 0;
      from.send(event, payload);
      const e = from.emitted.find(([name]) => name === 'game_error');
      if (e) { error = e[1].message; break; }
    }
  } finally { Math.random = realRandom; }
  const changed = JSON.stringify(getRoomRecordForTests(roomInfo.id).state) !== before;
  if (error) return { error, changed };
  return changed ? { ok: true, state: getRoomRecordForTests(roomInfo.id).state } : { error: '(nothing changed)', changed };
};

const viewSource = "(s) => ({ turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null, hill: Object.entries(s.hillPoints || {}).filter(([, v]) => v).map(([p, v]) => p + ':' + v).join(' '),"
  + " banks: Object.entries(s.players || {}).filter(([, v]) => v && typeof v.bank === 'number').map(([p, v]) => p + ':' + (v && v.bank) + '/' + ((v && v.reinforcements) || 0)).join(' '),"
  + " islands: (s.islands || []).filter((i) => i.territoryId).map((i) => i.territoryId + ':' + (i.owner || '-')).join(' '),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.owner + ':' + u.type + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? '>' + (s.units.find((x) => x.id === u.transportedByUnitId) || {}).type : '') + (u.dockedOnCarrierId ? '^' : '')).sort().join(' ') })";
const view = eval(viewSource);
const DICE = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal', 'risk_attack', 'assault']);

const { server, url } = await startTestServer(Number(process.env.PORT || 3271));
const browser = await launchBrowser();
let page;
const pageErrors = [];
async function freshPage() {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
  await page.waitForTimeout(400);
}


const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS }) => window.__nw.run(`(() => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat, socket, lost: connectionWasLost, scroll: scrollTileIntoView, timeout: window.setTimeout, touch: isTouchInteraction,
    fireControl: runFireControl, settled: isBoardSettled };
  const rnd = (${seededSource})(${seed});
  let toast = null; let toasts = []; let applied = null; let sent = []; let later = [];
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const view = ${viewSource};
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, marches: 0, marched: 0, boards: 0, landings: 0, landed: 0, battles: 0, blitz: 0, rounds: 0, storms: 0, won: 0, follows: 0, cardBack: 0, refusedTaps: 0, hillChecks: 0, standing: 0, overhead: 0, turnStarts: 0, heldStarts: 0, hillPoints: 0, wins: 0, panels: 0, refusedAfterWin: 0 };
  showToast = (m) => { toast = m; toasts.push(m); };
  setReportMessage = () => {};
  scrollTileIntoView = () => {};
  isTouchInteraction = () => true; // a phone: a tap on an enemy army opens the battle card
  runFireControl = (target, fire) => fire(); // the lock-on animation only delays the shot (an army firing at a plane overhead)
  isBoardSettled = () => true;
  // Work the taps schedule for later runs now (0 ms) or is kept to run by hand ("Roll once" brings the card back after 700 ms).
  window.setTimeout = (fn, ms, ...rest) => { if (!ms) { try { fn(...rest); } catch (e) {} return 0; } if (ms === 700) { later.push(fn); return 0; } return real.timeout.call(window, fn, ms, ...rest); };
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = clone(createInitialLocalGameState(normalized));
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, cpus.includes(Number(p)) ? 'cpu' : 'host']));
    state.cpuLevels = Object.fromEntries(cpus.map((p) => [p, levels[p] || 2]));
    localCpuPlayerNumbers = cpus.slice();
    localControlledPlayerNumbers = humans.slice();
    lastLocalSightSeat = null;
    const picks = [];
    let phaseActions = 0; let lastKey = ''; let lastEndSent = null;
    const territoryOf = (s, r, c) => WorldMap.getTerritoryAt(s, r, c);
    const troopsIn = (s, t, owner) => s.units.filter((u) => u.owner === owner && u.hp > 0 && WorldMap.isTroopOnLand(u, s) && territoryOf(s, u.row, u.col) === t);
    const resetUi = () => { selectedUnitId = null; selectedConvoyUnitIds = null; armedAttackTargetId = null; pendingRiskContinue = null; armyToFollow = null;
      riskPreferredTargetId = null; riskSuppressedTargetId = null; pendingSpecialWeaponAction = null; pendingBuildPlacementUnitType = null; placingReinforcements = false; closeArmySheet(); hideCombatPreview(); };
    const pressCard = (selector) => { const b = combatPreviewCard.querySelector(selector); if (!b || b.disabled) return false; b.click(); return true; };
    // One person's pick, played through the taps. Returns what the taps opened, for the checks.
    const exec = (action) => {
      resetUi();
      if (!action.tap) return executeCpuAction(action);
      const seen = {};
      if (action.ship) { selectedUnitId = action.ship; renderGame(currentGameState); }
      else handleWorldTerritoryTap(currentGameState, action.fromRow, action.fromCol, true);
      seen.selected = selectedUnitId;
      getSelectionModel(currentGameState); // as the board's redraw does
      handleWorldTerritoryTap(currentGameState, action.toRow, action.toCol, false);
      if (armySheet) { seen.sheet = armySheet.kind; seen.max = armySheet.max; armySheet.count = Math.min(armySheet.max, action.count || armySheet.max); seen.count = armySheet.count; executeArmySheet(); return seen; }
      if (armedAttackTargetId) {
        seen.card = armedAttackTargetId;
        seen.lead = (getRiskCardLead(currentGameState, currentGameState.units.find((u) => u.id === armedAttackTargetId)) || {}).id || null;
        const armed = currentGameState.units.find((u) => u.id === armedAttackTargetId);
        // The army shoots first at anything on that very square it can hit that isn't an army (a plane overhead).
        if (armed && !WorldMap.isTroopOnLand(armed, currentGameState)) seen.shot = pressCard('.cp-fire');
        else seen.pressed = pressCard('[data-risk-mode="' + action.mode + '"]') ? action.mode : null;
      }
      return seen;
    };
    const runOne = (base, action, diceSeed) => {
      let seen = null;
      const attempt = (online) => {
        currentGameState = clone(base);
        toast = null; toasts = []; applied = null; sent = []; later = [];
        armySheet = null; reinforcementToastTurnKey = base.turn + ':' + base.activePlayer;
        if (online) {
          isLocalMode = () => false;
          ensureSocket = () => ({ emit: (e, p) => { sent.push([e, p === undefined ? {} : p]); } });
          socket = { connected: true, emit: () => {} }; connectionWasLost = false;
        }
        let out;
        try {
          if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
          out = exec(action);
        } catch (e) { return { error: 'threw: ' + e.message + ' @ ' + String(e.stack).split('\\n').slice(1, 4).join(' | ') }; }
        finally { Math.random = rnd; isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket; connectionWasLost = real.lost; }
        if (!online) {
          seen = out || {};
          // What the board shows next: the real game draws the applied state, which picks a winning army up again.
          if (applied && action.tap) {
            try { syncReinforcementButton(applied); } catch (e) { problems.push('syncReinforcementButton threw: ' + e.message); }
            getSelectionModel(currentGameState);
            seen.after = { selected: selectedUnitId, army: selectedArmy ? selectedArmy.territoryId : null,
              targets: selectedArmy ? getArmyTargets(applied, selectedArmy).size : 0, toasts: toasts.slice() };
            if (later.length) { later.splice(0).forEach((fn) => { try { fn(); } catch (e) {} }); seen.after.cardBack = armedAttackTargetId; }
          }
        }
        resetUi();
        return applied ? { ok: true } : { error: toast || '(nothing changed)' };
      };
      const offline = attempt(false);
      const after = applied ? clone(applied) : null;
      const online = attempt(true);
      return { action, offline, sent: sent.slice(), after, online, seen };
    };
    applyLocalResolvedState = (s) => { applied = s; currentGameState = s; };
    applyGameState = (s) => { applied = s; currentGameState = s; };
    renderGame = () => {};
    // A person's taps in the action phase: everything the board would light for them.
    const personOptions = (s, me) => {
      currentGameState = clone(s); localPlayerNumber = me;
      const out = [];
      const lookup = WorldMap.getCellTerritoryLookup(s);
      const seenT = new Set();
      s.units.forEach((u) => {
        if (u.owner !== me || u.hp <= 0 || !WorldMap.isTroopOnLand(u, s)) return;
        const t = territoryOf(s, u.row, u.col);
        if (seenT.has(t)) return; seenT.add(t);
        const targets = getArmyTargets(currentGameState, { territoryId: t, owner: me });
        const byTarget = new Map();
        targets.forEach((target, key) => { const id = target.kind + ':' + (target.territoryId || key); if (!byTarget.has(id)) byTarget.set(id, []); byTarget.get(id).push([key, target]); });
        byTarget.forEach((cells) => {
          const [key, target] = cells[Math.floor(rnd() * cells.length)];
          const [r, c] = key.split(',').map(Number);
          out.push({ tap: true, kind: target.kind, from: t, fromRow: u.row, fromCol: u.col, toRow: r, toCol: c, to: target.territoryId || null, defenderId: target.defenderId || null });
        });
      });
      s.units.forEach((ship) => {
        if (ship.owner !== me || ship.hp <= 0 || WorldMap.isFootTroop(ship)) return;
        const landing = getLandingPlan(currentGameState, ship);
        const assaults = getAssaultTargets(currentGameState, ship);
        assaults.forEach((_, t) => landing.delete(t));
        const cellOf = (t) => { const cells = lookup.cellsById.get(t) || []; return cells[Math.floor(rnd() * cells.length)]; };
        landing.forEach((_, t) => { const c = cellOf(t); if (c) out.push({ tap: true, kind: 'land', ship: ship.id, to: t, toRow: c.row, toCol: c.col }); });
        assaults.forEach((d, t) => { const c = cellOf(t); if (c) out.push({ tap: true, kind: 'storm', ship: ship.id, to: t, toRow: c.row, toCol: c.col, defenderId: d.id }); });
      });
      return out;
    };
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      localPlayerNumber = me;
      currentGameState = clone(state);
      const where = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' ' + state.phase;
      let chosen = null;
      if (isPerson && state.phase === 'action' && phaseActions < 14 && rnd() < 0.8) {
        const options = personOptions(state, me);
        if (options.length) {
          const fights = options.filter((o) => o.kind === 'attack' || o.kind === 'storm');
          chosen = fights.length && rnd() < 0.55 ? fights[Math.floor(rnd() * fights.length)] : options[Math.floor(rnd() * options.length)];
          chosen.mode = rnd() < 0.6 ? 'risk_blitz' : 'risk_round';
          chosen.count = 1 + Math.floor(rnd() * 6);
          stats.personPicks += 1;
        }
      }
      if (!chosen) {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: where + ': ' + (chosen.kind || chosen.type) + ' ' + played.offline.error, picks, problems, stats };
      if (String(played.online.error || '').startsWith('threw')) problems.push(where + ': ' + (chosen.kind || chosen.type) + ' online path ' + played.online.error);
      applied = played.after;
      const s0 = state; const s1 = applied; const seen = played.seen || {};
      if (chosen.tap) {
        const what = chosen.kind + ' ' + (chosen.from || 'ship') + ' -> ' + (chosen.to || chosen.toRow + ',' + chosen.toCol);
        if (!s1) {
          stats.refusedTaps += 1;
          let detail = '';
          if (chosen.kind === 'land') {
            const st = clone(s0); currentGameState = st; localPlayerNumber = me;
            const ship = st.units.find((u) => u.id === chosen.ship);
            const plan = getLandingPlan(st, ship).get(chosen.to) || [];
            detail = ' ship ' + ship.type + '@' + ship.row + ',' + ship.col + (ship.dockedOnCarrierId ? ' docked' : '') + ' aboard ' + plan.map((u) => { const cell = getLandCellFor(st, u, chosen.to); toast = null; applied = null; if (cell) applyLocalMove({ unitId: u.id, toRow: cell[0], toCol: cell[1] }); return u.type + ' cell ' + JSON.stringify(cell) + ' -> ' + (applied ? 'ok' : toast); }).join('; ');
          }
          problems.push(where + ': a lit ' + what + ' was refused: ' + played.offline.error + ' ' + JSON.stringify(seen) + detail);
        }
        else {
          // (An army's shot at a plane overhead is a volley, sent shot by shot as the real game waits for each answer:
          // world-strike-people-parity.mjs replays those online.)
          if (!played.sent.length && seen.shot === undefined) problems.push(where + ': ' + what + ' plays offline but sends nothing online');
          if (chosen.kind === 'move') {
            stats.marches += 1; stats.marched += seen.count || 0;
            if (seen.sheet !== 'move') problems.push(where + ': ' + what + ' opened ' + (seen.sheet || seen.card || 'nothing'));
            const left = troopsIn(s1, chosen.from, me).length; const before = troopsIn(s0, chosen.from, me).length;
            const enemyThere = s0.units.some((u) => u.hp > 0 && WorldMap.isTroopOnLand(u, s0) && territoryOf(s0, u.row, u.col) === chosen.to && !areOwnersAllied(s0, u.owner, me));
            if (left < 1) problems.push(where + ': ' + what + ' left no troop behind');
            if (!enemyThere && before - left !== seen.count) problems.push(where + ': ' + what + ': the sheet said ' + seen.count + ', ' + (before - left) + ' went');
            if (!enemyThere && troopsIn(s1, chosen.to, me).length - troopsIn(s0, chosen.to, me).length !== seen.count) problems.push(where + ': ' + what + ': ' + seen.count + ' sent, ' + (troopsIn(s1, chosen.to, me).length - troopsIn(s0, chosen.to, me).length) + ' arrived (now ' + s1.units.filter((u) => u.owner === me && WorldMap.isFootTroop(u) && !s0.units.some((x) => x.id === u.id && x.row === u.row && x.col === u.col)).map((u) => u.id + '@' + u.row + ',' + u.col + ':' + territoryOf(s1, u.row, u.col) + ' hp' + u.hp).join(' ') + '; lost ' + s0.units.filter((u) => u.owner === me && !s1.units.some((x) => x.id === u.id)).map((u) => u.id).join(' ') + '; ' + (s1.log || []).slice(-3).join(' | ') + ')');
          } else if (chosen.kind === 'board') {
            stats.boards += 1;
            if (seen.sheet !== 'board') problems.push(where + ': ' + what + ' opened ' + (seen.sheet || 'nothing'));
            const aboard = (s) => s.units.filter((u) => u.owner === me && u.transportedByUnitId).length;
            if (aboard(s1) - aboard(s0) !== seen.count) problems.push(where + ': boarding ' + seen.count + ' put ' + (aboard(s1) - aboard(s0)) + ' aboard');
            if (troopsIn(s1, chosen.from, me).length < 1) problems.push(where + ': boarding left no troop behind in ' + chosen.from);
          } else if (chosen.kind === 'land') {
            stats.landings += 1; stats.landed += seen.count || 0;
            if (seen.sheet !== 'land') problems.push(where + ': ' + what + ' opened ' + (seen.sheet || seen.card || 'nothing'));
            const gained = troopsIn(s1, chosen.to, me).length - troopsIn(s0, chosen.to, me).length;
            if (gained !== seen.count) problems.push(where + ': landing ' + seen.count + ' put ' + gained + ' ashore in ' + chosen.to);
          } else if (seen.shot !== undefined) {
            stats.overhead += 1;
            if (!seen.shot) problems.push(where + ': ' + what + ': the card for the plane overhead had no Fire key');
          } else {
            stats.battles += 1; if (chosen.kind === 'storm') stats.storms += 1;
            if (chosen.mode === 'risk_blitz') stats.blitz += 1; else stats.rounds += 1;
            if (!seen.card || seen.pressed !== chosen.mode) problems.push(where + ': ' + what + ' card ' + JSON.stringify(seen));
            const lead = s0.units.find((u) => u.id === seen.lead);
            const defender = s0.units.find((u) => u.id === chosen.defenderId);
            if (!lead || lead.owner !== me) problems.push(where + ': ' + what + ': the card\\'s army is not the player\\'s');
            if (defender && areOwnersAllied(s0, defender.owner, me)) problems.push(where + ': ' + what + ': a battle against an ally');
            const battle = s1.lastRiskBattle;
            if (!battle || battle.seq === (s0.lastRiskBattle || {}).seq) problems.push(where + ': ' + what + ' fought no battle');
            else {
              if (battle.won) stats.won += 1;
              if (chosen.mode === 'risk_blitz' && !battle.won && lead && s1.units.some((u) => u.id === lead.id)) {
                const l1 = s1.units.find((u) => u.id === lead.id); const d1 = s1.units.find((u) => u.hp > 0 && WorldMap.isTroopOnLand(u, s1) && territoryOf(s1, u.row, u.col) === chosen.to && !areOwnersAllied(s1, u.owner, me));
                if (l1 && d1 && WorldMap.canRiskAttack(s1, l1, d1, areOwnersAllied) && !l1.attackedThisTurn) problems.push(where + ': Blitz stopped with the fight still on (' + battle.rounds.length + ' rounds)');
              }
              if (battle.won && chosen.kind === 'attack' && chosen.from && troopsIn(s1, chosen.from, me).length < 1) problems.push(where + ': a won battle from ' + chosen.from + ' left no troop at home');
              if (battle.won && !troopsIn(s1, chosen.to, me).length && !s1.units.some((u) => u.owner === me && territoryOf(s1, u.row, u.col) === chosen.to)) problems.push(where + ': won ' + chosen.to + ' but no troop moved in');
              // Keep attacking: the winners stay picked up when they can push on.
              const fresh = s1.units.filter((u) => u.owner === me && u.blitzTurn === s1.turn && !u.movedThisTurn && WorldMap.isTroopOnLand(u, s1) && territoryOf(s1, u.row, u.col) === chosen.to);
              const canPush = fresh.length && getArmyTargets(s1, { territoryId: chosen.to, owner: me }).size > 0;
              const after = seen.after || {};
              if (battle.won && canPush) {
                stats.follows += 1;
                if (after.army !== chosen.to || !after.targets) problems.push(where + ': won ' + chosen.to + ' with troops able to push on, but the army is not picked up (' + JSON.stringify(after) + ')');
              }
              if (battle.won && fresh.some((u) => !u.attackedThisTurn) && !(after.toasts || []).some((t) => /keep attacking/.test(t) && t.startsWith(territoryName(s1, chosen.to) + ' taken'))) problems.push(where + ': won ' + chosen.to + ' with fresh troops but no "' + territoryName(s1, chosen.to) + ' taken! ... keep attacking" toast (' + JSON.stringify(after.toasts) + ') fresh ' + s1.units.filter((u) => u.owner === me && u.blitzTurn === s1.turn && !u.movedThisTurn).map((u) => u.id + '@' + territoryOf(s1, u.row, u.col) + (u.attackedThisTurn ? ' attacked' : '')).join(' '));
              if (chosen.mode === 'risk_round' && !battle.won && s1.phase === 'action') {
                const l1 = lead && s1.units.find((u) => u.id === lead.id);
                const d1 = s1.units.find((u) => u.hp > 0 && WorldMap.isTroopOnLand(u, s1) && territoryOf(s1, u.row, u.col) === chosen.to && !areOwnersAllied(s1, u.owner, me));
                if (l1 && d1 && WorldMap.canRiskAttack(s1, l1, d1, areOwnersAllied)) {
                  stats.cardBack += 1;
                  if (!after.cardBack) problems.push(where + ': after "Roll once" with the fight still on, the battle card did not come back');
                }
              }
            }
          }
        }
      }
      if (s1 && played.offline.ok && !played.sent.length && !['end_phase', 'end_turn'].includes(chosen.type)) { if (!chosen.tap) problems.push(where + ': ' + JSON.stringify(chosen) + ' plays offline but sends nothing online'); }
      const keep = isPerson && state.phase === 'action' || chosen.type === 'end_turn' || step % 8 === 0;
      if (s1 && played.sent.length && keep) picks.push({ state: Object.assign(clone(state), { log: [] }), sent: played.sent, seed: diceSeed, view: view(s1), action: chosen, person: isPerson });
      phaseActions += 1;
      if (!s1 || (JSON.stringify(s1.units) === JSON.stringify(state.units) && s1.phase === state.phase && s1.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type) && JSON.stringify(s1.players) === JSON.stringify(state.players))) {
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
      if (chosen.type === 'end_turn' && played.sent.length) lastEndSent = played.sent;
      // Scoring and the end of the game, from the board before this pick (s0) to the board after it (state).
      {
        const a = s0; const b = state;
        const players = Object.keys(b.players || {}).map(Number).filter((p) => p >= 1 && p <= 4).sort((x, y) => x - y);
        const what = chosen.tap ? chosen.kind + ' ' + (chosen.from || 'ship') + ' -> ' + (chosen.to || chosen.toRow + ',' + chosen.toCol) : chosen.type;
        if (isKingOfTheHillMode(b) && b.hill) {
          stats.hillChecks += 1;
          const hp = (x) => x.hillPoints || {};
          const turnChanged = a.activePlayer !== b.activePlayer || a.turn !== b.turn;
          players.forEach((p) => {
            const d = (hp(b)[p] || 0) - (hp(a)[p] || 0);
            if (d && (!turnChanged || p !== b.activePlayer)) problems.push(where + ': ' + what + ': P' + p + ' Hill Points ' + (hp(a)[p] || 0) + ' -> ' + (hp(b)[p] || 0) + ' outside the start of its own turn');
          });
          if (turnChanged) {
            const p = b.activePlayer;
            const d = (hp(b)[p] || 0) - (hp(a)[p] || 0);
            const holder = getHillController(b);
            const want = holder === p ? 1 : 0;
            stats.turnStarts += 1; if (want) stats.hillPoints += 1;
            if (holder) stats.heldStarts += 1;
            if (d !== want) problems.push(where + ': ' + what + ': P' + p + ' began its turn ' + (holder ? 'with P' + holder + ' holding' : 'with nobody holding') + ' the Hill and got ' + d + ' Hill Point(s), not ' + want);
          }
        }
        // Who owns a territory: never one side while only another side's troops stand in it.
        const wrongOwners = (x) => {
          const out = new Map();
          (x.islands || []).forEach((isl) => {
            if (!isl.territoryId) return;
            const owners = new Set(x.units.filter((u) => u.hp > 0 && WorldMap.isTroopOnLand(u, x) && territoryOf(x, u.row, u.col) === isl.territoryId).map((u) => u.owner));
            if (owners.size !== 1) return;
            const o = [...owners][0];
            if (isl.owner === o || (isl.owner !== null && isl.owner !== undefined && areOwnersAllied(x, isl.owner, o))) return;
            const others = x.units.filter((u) => u.hp > 0 && u.owner !== o && territoryOf(x, u.row, u.col) === isl.territoryId).map((u) => 'P' + u.owner + ' ' + u.type + '@' + u.row + ',' + u.col + (u.transportedByUnitId ? ' aboard' : '') + (u.dockedOnCarrierId ? ' docked' : ''));
            out.set(isl.territoryId, 'P' + o + ' troops alone in ' + isl.territoryId + ' owned by ' + (isl.owner == null ? 'nobody' : 'P' + isl.owner) + (others.length ? ' (also there: ' + others.join(', ') + ')' : ''));
          });
          return out;
        };
        // Land taken from under another side's army is a broken rule; troops left standing in land another side
        // still owns (its last defender struck down, say) is how the rules play today, counted only.
        const ownerOf = (x, t) => ((x.islands || []).find((i) => i.territoryId === t) || {}).owner;
        const before = wrongOwners(a);
        wrongOwners(b).forEach((text, t) => {
          if (ownerOf(a, t) !== ownerOf(b, t)) problems.push(where + ': after ' + what + ': ' + text);
          else if (!before.has(t)) stats.standing += 1;
        });
        // The winner, as the rules name it.
        const team = (p) => (p ? players.filter((q) => areOwnersAllied(b, q, p)).join('+') : '-');
        let expected = WorldMap.getTerritoryWinner(b, players);
        if (!expected && b.objectiveMode === 'domination') expected = WorldMap.getAnnihilationWinner(b, players);
        if (!expected && isKingOfTheHillMode(b)) {
          const goal = (b.hill && b.hill.pointsToWin) || 5;
          const over = players.map((p) => ({ p, n: (b.hillPoints || {})[p] || 0 })).filter((x) => x.n >= goal).sort((x, y) => y.n - x.n);
          if (over.length === 1 || (over.length > 1 && over[0].n > over[1].n)) expected = over[0].p;
          else if (over.length > 1) { const top = over.filter((x) => x.n === over[0].n); if (top.every((x) => areOwnersAllied(b, x.p, top[0].p))) expected = top[0].p; }
        }
        if (a.winner && b.winner !== a.winner) problems.push(where + ': the winner changed from P' + a.winner + ' to ' + b.winner);
        else if (!a.winner && team(b.winner) !== team(expected)) problems.push(where + ': after ' + what + ' the winner is ' + (b.winner ? 'P' + b.winner : 'nobody') + ', the rules say ' + (expected ? 'P' + expected + ' (team ' + team(expected) + ')' : 'nobody') + ' (Hill ' + JSON.stringify(b.hillPoints || {}) + ')');
        if (b.winner && !a.winner) {
          stats.wins += 1;
          // A finished game takes no more picks: the end of the turn is refused.
          currentGameState = clone(b); applied = null; toast = null; localPlayerNumber = b.activePlayer;
          try { applyLocalEndTurn(); } catch (e) {}
          if (applied && (applied.turn !== b.turn || applied.activePlayer !== b.activePlayer)) problems.push(where + ': the turn could still be ended after P' + b.winner + ' won');
          applied = null;
          if (lastEndSent) picks.push({ state: Object.assign(clone(b), { log: [] }), sent: lastEndSent, seed: 1, view: view(b), action: { type: 'end_turn' }, person: false, refuse: true });
        }
        // The goal panel, drawn by the real renderGame now and then.
        if ((step % 9 === 0 || (b.hillPoints && JSON.stringify(b.hillPoints) !== JSON.stringify(a.hillPoints || {}))) && !b.winner) {
          currentGameState = clone(b); localPlayerNumber = b.activePlayer;
          try {
            real.renderGame(currentGameState);
            stats.panels += 1;
            const title = hillStatusTitle.textContent; const label = hillStatusLabel.textContent;
            if (isKingOfTheHillMode(b) && b.hill) {
              players.forEach((p) => { const n = (b.hillPoints || {})[p] || 0; const name = String(currentPlayerNames[p] || getTeamName(p)).replace(/ *[(][^()]*[)]$/, ''); if (title.indexOf(name + ' ' + n) < 0) problems.push(where + ': the goal panel reads "' + title + '", not ' + name + ' ' + n); });
              const hillT = b.islands.find((i) => i.territoryId && i.territoryId === WorldMap.getTerritoryAt(b, b.hill.row, b.hill.col));
              if (hillT && label.indexOf(hillT.territoryName) < 0) problems.push(where + ': the goal panel does not name the Hill territory ' + hillT.territoryName + ': "' + label + '"');
              const holder = getHillController(b);
              const holderName = holder ? (currentPlayerNames[holder] || getTeamName(holder)) : '';
              if (holder ? label.indexOf(holderName + ' controls the Hill') !== 0 : label.indexOf('uncontrolled') < 0) problems.push(where + ': the goal panel says "' + label + '" with ' + (holder ? 'P' + holder : 'nobody') + ' holding the Hill');
            } else if (b.objectiveMode === 'domination') {
              const viewer = (typeof getViewerSeat === 'function' ? getViewerSeat(b) : null) || b.activePlayer;
              const left = b.units.filter((u) => u.hp > 0 && typeof u.owner === 'number' && !areOwnersAllied(b, u.owner, viewer) && !['mine', 'flag_bridge', 'iceberg'].includes(u.type)).length;
              if (title.indexOf(left + ' enemy unit') < 0) problems.push(where + ': the domination panel reads "' + title + '", ' + left + ' enemy units are left for P' + viewer);
            }
          } catch (e) { problems.push(where + ': renderGame threw: ' + e.message); }
        }
      }
    }
    return { picks, problems, stats, end: { turn: state.turn, winner: state.winner, log: (state.log || []).slice(-6) } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight; scrollTileIntoView = real.scroll;
    window.setTimeout = real.timeout; isTouchInteraction = real.touch; runFireControl = real.fireControl; isBoardSettled = real.settled;
    selectedUnitId = null; selectedConvoyUnitIds = null; pendingBuildPlacementUnitType = null; armySheet = null; placingReinforcements = false;
    armedAttackTargetId = null; pendingRiskContinue = null; armyToFollow = null;
  }
})()`), { settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS });
const failures = [];
const totals = { games: 0, picks: 0, compared: 0, wrongTried: 0, ends: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''}${a.count ? ` x${a.count}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}`
    + `${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}${a.tapRow !== undefined ? ` tap ${a.tapRow},${a.tapCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ['king_of_hill', 'domination'][g % 2];
  const localPlayerCount = pick([2, 3, 3, 4]);
  const teamModes = { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  let cpus;
  do { cpus = seats.filter((p) => p !== 1 && rand() < 0.5); } while (!cpus.length);
  const humans = seats.filter((p) => !cpus.includes(p));
  const settings = {
    objectiveMode,
    boardLayoutMode: g % 3 === 2 ? 'three_isles' : 'world_map',
    weatherMode: 'clear',
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
  };
  const levels = Object.fromEntries(seats.map((p) => [p, 1 + Math.floor(rand() * 5)]));
  const label = `${settings.boardLayoutMode}/${objectiveMode}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  await freshPage();
  const roomInfo = await openRoom({ ...settings }, seats, humans, cpus);
  let out;
  try { out = await playGame(settings, gameSeed, levels, humans, cpus); } catch (e) { out = { error: String(e.message).split('\n')[0] }; }
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  Object.keys(out.stats || {}).forEach((k) => { totals[k] = (totals[k] || 0) + out.stats[k]; });
  if (out.end && process.env.VERBOSE) console.log(out.end.log.join(' | '));
  if (out.end) totals.ends.push(`${out.end.winner ? `P${out.end.winner} won` : 'unfinished'} t${out.end.turn}`);
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'} ${st.phase}`;
    const owner = roomInfo.owner[seat];
    if (p.person) {
      for (const other of people) {
        if (other === owner || !Object.values(roomInfo.owner).includes(other)) continue;
        totals.wrongTried += 1;
        const wrong = serverTry(roomInfo, st, p.sent, p.seed, other);
        if (!wrong.error || wrong.changed) failures.push(`${where}: online lets another person (${other.id}) send ${describe(st, p.action)}`);
      }
    }
    if (p.refuse) {
      const late = serverTry(roomInfo, st, p.sent, p.seed, owner);
      totals.refusedAfterWin = (totals.refusedAfterWin || 0) + 1;
      if (!late.error || late.changed) failures.push(`${where}: online lets P${seat} end the turn after P${st.winner} won`);
      continue;
    }
    const online = serverTry(roomInfo, st, p.sent, p.seed, owner);
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${p.sent.map((s) => s[0]).join(',')}): ${online.error}`); continue; }
    totals.compared += 1;
    const ov = view(online.state);
    const keys = DICE.has(p.action.type) ? Object.keys(p.view).filter((k) => k !== 'units') : Object.keys(p.view);
    const diffs = keys.filter((k) => p.view[k] !== ov[k]).map((k) => {
      if (k !== 'units' && k !== 'islands') return `${k}: offline ${p.view[k]} online ${ov[k]}`;
      const A = new Set(p.view[k].split(' ')); const B = new Set(ov[k].split(' '));
      return `${k}: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
    });
    if (diffs.length) failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}: ${totals.ends.join(', ')}.`);
console.log(`Picks compared online ${totals.compared} of ${totals.picks} (wrong-seat tries ${totals.wrongTried}); people's action picks ${totals.personPicks || 0}.`);
console.log(`Scoring: ${totals.hillChecks || 0} King of the Hill picks, ${totals.turnStarts || 0} turn starts (${totals.heldStarts || 0} with the Hill held, ${totals.hillPoints || 0} Hill Points), ${totals.wins || 0} wins (${totals.refusedAfterWin || 0} late ends tried online), ${totals.panels || 0} goal panels read; ${totals.standing || 0} times troops were left standing in land another side owns.`);
console.log(`People's taps: ${totals.marches || 0} marches (${totals.marched || 0} troops), ${totals.boards || 0} boardings, ${totals.landings || 0} landings (${totals.landed || 0} ashore), ${totals.battles || 0} battles (${totals.storms || 0} from the sea; ${totals.blitz || 0} Blitz, ${totals.rounds || 0} Roll once; ${totals.won || 0} won), ${totals.follows || 0} armies picked up to push on, ${totals.cardBack || 0} battle cards back after Roll once, ${totals.overhead || 0} planes overhead shot by armies; computer picks ${totals.cpuPicks || 0}.`);
if (pageErrors.length) failures.push(...[...new Set(pageErrors)].slice(0, 5).map((e) => `page error: ${e}`));
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  [...new Set(failures)].slice(0, 40).forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
console.log('World scoring parity check passed.');
process.exit(0);
