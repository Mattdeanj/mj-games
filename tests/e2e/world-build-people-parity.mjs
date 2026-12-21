// Rules audit: a person's build phase on the world map (and Three Isles) through the real taps, offline and online.
// Games start from the lobby's settings (2-4 fleets, free-for-all and teams, carrier / domination / King of the
// Hill); seat 1 and some others are people, the rest computers at levels 1-5. In the build phase a person plays as
// on the board: continent Marines placed by tapping a gold square (`handleWorldTerritoryTap`, which opens the army
// sheet) and picking how many on the sheet (`executeArmySheet`); a lit key from the build menu as drawn
// (`renderBuildButtons`, `buildUnit`), the Marine key then a tapped gold square and a count on the sheet, the
// Marine Raiders key then a tapped territory; the regroup the computer would pick; End turn. Taps also go on squares
// that don't take them (enemy land, the sea). The action phase plays the computer's pick for everyone. Checked:
//  1. every pick is sent online from the seat's own device, with all the messages the tap sends (the army sheet
//     sends one build_unit per Marine), and must leave the same units, islands, banks, Marines to place, turn,
//     phase and winner as offline, with the same dice; the same messages from another person are refused;
//  2. offline: a lit key is never refused; a ship key builds at the side's own yard; bought Marines land in the
//     tapped territory, as many as the sheet said, and cost that many times their price; Raiders land in the tapped
//     territory, never within 2 squares of an enemy yard nor on an enemy's square; placed Marines land in the
//     tapped territory and take that many off the count; a tap a rule refuses changes nothing and sends nothing;
//  3. Marines to place at the start of a turn are the continent bonus of what the side holds (getContinentBonus),
//     and the "Place Marines" key shows that count.
// ZOMBIE=1: zombie games instead (one zombie seat, the lobby's default, or more, never all; seat 1 a survivor or a
// zombie): zombies are allies of each other, so a Raider may drop beside a fellow zombie's yard, the continent bonus
// counts land a fellow zombie holds, and who has gone over must match offline and online.
// Run: node tests/e2e/world-build-people-parity.mjs   ("World build parity check passed.")   GAMES=10 SEED=3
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
const ZOMBIE = process.env.ZOMBIE === '1';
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
const people = [connect('wb-a', 9731, 'world-host'), connect('wb-b', 9732, 'world-guest-b'), connect('wb-c', 9733, 'world-guest-c'), connect('wb-d', 9734, 'world-guest-d')];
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

const viewSource = "(s) => ({ zombies: JSON.stringify(s.zombiePlayers || []), turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null,"
  + " banks: Object.entries(s.players || {}).filter(([, v]) => v && typeof v.bank === 'number').map(([p, v]) => p + ':' + (v && v.bank) + '/' + ((v && v.reinforcements) || 0)).join(' '),"
  + " islands: (s.islands || []).filter((i) => i.territoryId).map((i) => i.territoryId + ':' + (i.owner || '-')).join(' '),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.owner + ':' + u.type + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? '>' + (s.units.find((x) => x.id === u.transportedByUnitId) || {}).type : '') + (u.dockedOnCarrierId ? '^' : '')).sort().join(' ') })";
const view = eval(viewSource);
const DICE = new Set(['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board', 'auto_attack', 'saturation_strike', 'bombard', 'seal_raid', 'deploy_seal', 'risk_attack', 'assault']);

const { server, url } = await startTestServer(Number(process.env.PORT || 3268));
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
    sight: lastLocalSightSeat, socket, lost: connectionWasLost, scroll: scrollTileIntoView, timeout: window.setTimeout };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = [];
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const view = ${viewSource};
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, keys: 0, keysLit: 0, built: 0, bought: 0, boughtMarines: 0, raiders: 0, raiderMisses: 0, placed: 0, placedMarines: 0, badTaps: 0, regroups: 0, grants: 0, granted: 0 };
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  scrollTileIntoView = () => {};
  // The army sheet and toasts schedule work for later; run it now so a pick is complete when it returns.
  window.setTimeout = (fn, ms, ...rest) => { if (!ms) { try { fn(...rest); } catch (e) {} return 0; } return real.timeout.call(window, fn, ms, ...rest); };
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
    let phaseActions = 0; let lastKey = '';
    const territoryOf = (s, r, c) => WorldMap.getTerritoryAt(s, r, c);
    // A tap on the board as the board's own click handler takes it: the territory first, then the square.
    const boardTap = (r, c) => { if (!handleWorldTerritoryTap(currentGameState, r, c, false)) handleTileClick(r, c); };
    const sheetCount = () => (armySheet ? 1 + Math.floor(rnd() * armySheet.max) : 0);
    const finishSheet = (count) => { if (!armySheet) return null; const kind = armySheet.kind; armySheet.count = count; executeArmySheet(); return kind; };
    const exec = (action) => {
      pendingSpecialWeaponAction = null;
      if (action.type === 'place') {
        placingReinforcements = true;
        boardTap(action.tapRow, action.tapCol);
        action.sheet = finishSheet(action.count);
        return;
      }
      if (action.type === 'key') {
        pendingBuildPlacementUnitType = null; clearSelectionState();
        buildUnit(action.unitType);
        if (action.tapRow !== undefined && pendingBuildPlacementUnitType === action.unitType) {
          boardTap(action.tapRow, action.tapCol);
          action.sheet = finishSheet(action.count);
        }
        pendingBuildPlacementUnitType = null; closeArmySheet();
        return;
      }
      return executeCpuAction(action);
    };
    const runOne = (base, action, diceSeed) => {
      const attempt = (online) => {
        currentGameState = clone(base);
        toast = null; applied = null; sent = [];
        armySheet = null; placingReinforcements = false; reinforcementToastTurnKey = base.turn + ':' + base.activePlayer;
        if (online) {
          isLocalMode = () => false;
          ensureSocket = () => ({ emit: (e, p) => { sent.push([e, p === undefined ? {} : p]); } });
          socket = { connected: true, emit: () => {} }; connectionWasLost = false;
        }
        try {
          if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
          exec(action);
        } catch (e) { return { error: 'threw: ' + e.message }; }
        finally { Math.random = rnd; isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket; connectionWasLost = real.lost; closeArmySheet(); }
        return applied ? { ok: true } : { error: toast || '(nothing changed)' };
      };
      const offline = attempt(false);
      const after = applied ? clone(applied) : null;
      const online = attempt(true);
      return { action, offline, sent: sent.slice(), after, online };
    };
    // The real game moves on from each applied state; so does the army sheet's loop of builds.
    applyLocalResolvedState = (s) => { applied = s; currentGameState = s; };
    applyGameState = (s) => { applied = s; currentGameState = s; };
    renderGame = () => {};
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      localPlayerNumber = me;
      currentGameState = clone(state);
      const where = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' ' + state.phase;
      let chosen;
      const placeNow = isPerson && state.phase === 'action' && (state.players[me].reinforcements || 0) > 0 && rnd() < 0.5;
      if (isPerson && (state.phase === 'build' || placeNow)) {
        const done = phaseActions >= 12 || rnd() < 0.06;
        const toPlace = state.players[me].reinforcements || 0;
        const land = (state.islands || []).filter((i) => i.territoryId);
        const lookup = WorldMap.getCellTerritoryLookup(state);
        const randomLandCell = () => { const isl = land[Math.floor(rnd() * land.length)]; const cells = lookup.cellsById.get(isl.territoryId) || []; return cells[Math.floor(rnd() * cells.length)]; };
        const goldCells = WorldMap.getReinforcementCells(state, me, areOwnersAllied);
        let lit = [];
        try {
          renderBuildButtons(currentGameState);
          lit = [...document.querySelectorAll('#build-unit-list button')].filter((b) => !b.disabled);
        } catch (e) { problems.push(where + ': renderBuildButtons threw: ' + e.message); }
        const types = lit.map((b) => Object.keys(currentUnitRules).find((t) => (UNIT_LABELS[t] || t) === b.dataset.sortLabel)).filter(Boolean);
        stats.keysLit += types.length;
        const regroups = getLegalActions(clone(state), me).filter((a) => a.type === 'fortify');
        if (toPlace > 0 && (placeNow || !done && rnd() < 0.85)) {
          // Placing continent Marines: mostly a gold square, sometimes a square that won't take them.
          const cell = goldCells.length && rnd() < 0.8 ? goldCells[Math.floor(rnd() * goldCells.length)] : randomLandCell();
          chosen = { type: 'place', tapRow: cell.row, tapCol: cell.col, count: 1 + Math.floor(rnd() * toPlace), gold: goldCells.some((g) => g.row === cell.row && g.col === cell.col) };
        } else if (placeNow) { chosen = chooseCpuAction(clone(state)); stats.personPicks -= 1; stats.cpuPicks += 1;
        } else if (!done && types.length && rnd() < 0.7) {
          chosen = { type: 'key', unitType: types[Math.floor(rnd() * types.length)] }; stats.keys += 1;
          if (chosen.unitType === 'marine' && getWorldMarineDropCells(currentGameState).length) {
            const cell = goldCells.length && rnd() < 0.85 ? goldCells[Math.floor(rnd() * goldCells.length)] : randomLandCell();
            const cost = currentUnitRules.marine.cost; const max = Math.max(1, Math.floor(state.players[me].bank / cost));
            Object.assign(chosen, { tapRow: cell.row, tapCol: cell.col, count: 1 + Math.floor(rnd() * max), gold: goldCells.some((g) => WorldMap.getTerritoryAt(state, g.row, g.col) === WorldMap.getTerritoryAt(state, cell.row, cell.col)) });
          }
          if (chosen.unitType === 'marine_raider') {
            const drops = getMarineRaiderDeploymentTiles(state, me);
            const cell = drops.length && rnd() < 0.7 ? drops[Math.floor(rnd() * drops.length)] : randomLandCell();
            Object.assign(chosen, { tapRow: cell.row, tapCol: cell.col, count: 1, drops: drops.filter((d) => territoryOf(state, d.row, d.col) === territoryOf(state, cell.row, cell.col)).length });
          }
        } else if (!done && regroups.length && rnd() < 0.5) { chosen = regroups[Math.floor(rnd() * regroups.length)]; stats.regroups += 1; }
        else chosen = { type: 'end_turn' };
        stats.personPicks += 1;
      } else {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: where + ': ' + chosen.type + ' ' + played.offline.error, picks, problems, stats };
      if (String(played.online.error || '').startsWith('threw')) problems.push(where + ': ' + chosen.type + ' online path ' + played.online.error);
      applied = played.after;
      const s0 = state; const s1 = applied;
      const fresh = s1 ? s1.units.filter((u) => !s0.units.some((x) => x.id === u.id) && u.owner === me) : [];
      const marinesIn = (s, t) => s.units.filter((u) => u.owner === me && u.type === 'marine' && u.hp > 0 && !u.transportedByUnitId && territoryOf(s, u.row, u.col) === t).reduce((n, u) => n + (u.troops || u.count || 1), 0);
      if (chosen.type === 'place') {
        const t = territoryOf(s0, chosen.tapRow, chosen.tapCol);
        if (chosen.gold) {
          if (!s1) problems.push(where + ': placing on a gold square was refused: ' + played.offline.error);
          else {
            stats.placed += 1; stats.placedMarines += chosen.count;
            const left = (s0.players[me].reinforcements || 0) - chosen.count;
            if ((s1.players[me].reinforcements || 0) !== left) problems.push(where + ': placed ' + chosen.count + ' of ' + s0.players[me].reinforcements + ', ' + s1.players[me].reinforcements + ' left (expected ' + left + ')');
            const added = s1.units.filter((u) => u.owner === me && u.type === 'marine' && !u.transportedByUnitId).length - s0.units.filter((u) => u.owner === me && u.type === 'marine' && !u.transportedByUnitId).length;
            const freshOut = fresh.filter((u) => territoryOf(s1, u.row, u.col) !== t);
            if (freshOut.length) problems.push(where + ': placed Marines landed outside ' + t + ': ' + freshOut.map((u) => u.row + ',' + u.col).join(' '));
            if (played.sent.length !== 1 || played.sent[0][0] !== 'place_reinforcement' || (played.sent[0][1].count || 1) !== chosen.count) problems.push(where + ': placing ' + chosen.count + ' sends ' + JSON.stringify(played.sent));
            if (added !== chosen.count && fresh.length !== chosen.count && marinesIn(s1, t) - marinesIn(s0, t) !== chosen.count) problems.push(where + ': placing ' + chosen.count + ' added ' + added);
          }
        } else {
          stats.badTaps += 1;
          if (s1 && JSON.stringify(s1.units) !== JSON.stringify(s0.units)) problems.push(where + ': a tap off the gold squares (' + t + ') placed Marines');
          if (played.sent.some(([e]) => e === 'place_reinforcement')) problems.push(where + ': a tap off the gold squares sends ' + JSON.stringify(played.sent));
        }
      }
      if (chosen.type === 'key') {
        const cost = currentUnitRules[chosen.unitType].cost;
        const bankDrop = s1 ? s0.players[me].bank - s1.players[me].bank : 0;
        const anchor = (() => { currentGameState = clone(s0); localPlayerNumber = me; return getBuildAnchorForPlayer(me); })();
        if (chosen.unitType === 'marine' && chosen.tapRow !== undefined) {
          const t = territoryOf(s0, chosen.tapRow, chosen.tapCol);
          if (chosen.gold) {
            if (!s1) problems.push(where + ': the lit Marine key and a gold square in ' + t + ' built nothing: ' + played.offline.error);
            else {
              stats.bought += 1; stats.boughtMarines += chosen.count;
              if (bankDrop !== cost * chosen.count) problems.push(where + ': ' + chosen.count + ' Marines bought on the sheet cost ' + bankDrop + ', not ' + cost * chosen.count);
              const freshOut = fresh.filter((u) => territoryOf(s1, u.row, u.col) !== t);
              if (freshOut.length) problems.push(where + ': bought Marines landed outside ' + t);
              const n = played.sent.filter(([e, p]) => e === 'build_unit' && p.unitType === 'marine').length;
              if (n !== chosen.count) problems.push(where + ': buying ' + chosen.count + ' Marines sends ' + n + ' build messages');
            }
          } else {
            stats.badTaps += 1;
            if (s1) problems.push(where + ': the Marine key and a tap on ' + t + ' (not a gold territory) built something');
            if (played.sent.length) problems.push(where + ': the Marine key and a tap on ' + t + ' (not gold) sends ' + JSON.stringify(played.sent));
          }
        } else if (chosen.unitType === 'marine_raider') {
          const t = territoryOf(s0, chosen.tapRow, chosen.tapCol);
          if (chosen.drops) {
            if (!s1) problems.push(where + ': Raiders tapped onto ' + t + ' (' + chosen.drops + ' drop squares) built nothing: ' + played.offline.error);
            else {
              stats.raiders += 1;
              // Where they were dropped (the log line), not where they stand after: Raiders dropped into a territory with
              // no enemy army claim it, its harbor too, and gather on its army square, which may be that harbor's.
              const raider = fresh.find((u) => u.type === 'marine_raider');
              const dropLog = (s1.log || []).slice(-8).reverse().map((l) => /deployed Marine Raiders at \\((\\d+), (\\d+)\\)/.exec(l)).find(Boolean);
              const r = raider && (dropLog ? { row: Number(dropLog[1]), col: Number(dropLog[2]) } : raider);
              if (!r) problems.push(where + ': Raiders key built no Raiders');
              else {
                if (territoryOf(s1, r.row, r.col) !== t) problems.push(where + ': Raiders tapped onto ' + t + ' landed in ' + territoryOf(s1, r.row, r.col));
                const nearYard = (s0.shipyards || []).find((y) => !areOwnersAllied(s0, y.player, me) && Math.abs(y.row - r.row) + Math.abs(y.col - r.col) <= 2);
                if (nearYard) problems.push(where + ': Raiders dropped within 2 of P' + nearYard.player + "'s yard");
                if (s0.units.some((u) => u.row === r.row && u.col === r.col && u.hp > 0 && !areOwnersAllied(s0, u.owner, me))) problems.push(where + ': Raiders dropped onto an enemy square');
              }
              if (bankDrop !== cost) problems.push(where + ': Raiders cost ' + bankDrop);
            }
          } else {
            stats.raiderMisses += 1;
            if (s1) problems.push(where + ': Raiders tapped onto ' + t + ' with no drop square there built something');
            if (played.sent.length) problems.push(where + ': Raiders with no drop square in ' + t + ' sends ' + JSON.stringify(played.sent));
          }
        } else {
          if (!s1) problems.push(where + ': the lit ' + chosen.unitType + ' key was refused: ' + played.offline.error);
          else {
            stats.built += 1;
            if (bankDrop !== cost) problems.push(where + ': ' + chosen.unitType + ' cost ' + bankDrop + ', not ' + cost);
            fresh.filter((u) => !u.transportedByUnitId && !u.dockedOnCarrierId).forEach((u) => {
              if (!anchor || u.row !== anchor.row || u.col !== anchor.col) problems.push(where + ': ' + u.type + ' built at ' + u.row + ',' + u.col + ', not at the yard');
            });
            if (anchor && !(s0.shipyards || []).some((y) => y.row === anchor.row && y.col === anchor.col && y.player === me)) problems.push(where + ': built at a yard not its own');
          }
        }
      }
      if (s1 && played.offline.ok && !played.sent.length && !['end_phase', 'end_turn'].includes(chosen.type)) problems.push(where + ': ' + JSON.stringify(chosen) + ' plays offline but sends nothing online');
      // A new turn: Marines to place are the continent bonus, and the key shows them.
      if (s1 && s1.activePlayer !== me && !s1.winner) {
        const p = s1.activePlayer;
        const bonus = WorldMap.getContinentBonus(s1, p, areOwnersAllied).total;
        const has = s1.players[p].reinforcements || 0;
        if (humans.includes(p)) {
          stats.grants += 1; stats.granted += has;
          if (has !== bonus) problems.push('turn ' + s1.turn + ' P' + p + ': ' + has + ' Marines to place, continent bonus is ' + bonus);
          currentGameState = clone(s1); localPlayerNumber = p;
          placingReinforcements = false; reinforcementToastTurnKey = null;
          syncReinforcementButton(currentGameState);
          const btn = document.getElementById('place-reinforcements-button');
          const shown = btn && !btn.classList.contains('hidden') ? btn.textContent : '';
          const want = has > 0 ? ['Placing · ' + has + ' left', 'Place Marines · ' + has] : [''];
          if (!want.includes(shown)) problems.push('turn ' + s1.turn + ' P' + p + ': the key reads ' + JSON.stringify(shown) + ' with ' + has + ' to place');
        }
      }
      const keep = isPerson && (state.phase === 'build' || chosen.type === 'place') || chosen.type === 'end_turn' || step % 8 === 0;
      if (s1 && played.sent.length && keep) picks.push({ state: Object.assign(clone(state), { log: [] }), sent: played.sent, seed: diceSeed, view: view(s1), action: chosen, person: isPerson });
      phaseActions += 1;
      if (!s1 || (JSON.stringify(s1.units) === JSON.stringify(state.units) && s1.phase === state.phase && s1.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type) && JSON.stringify(s1.players) === JSON.stringify(state.players))) {
        if (isPerson && state.phase === 'build' && rnd() < 0.7) continue; // a refused tap: the person tries something else
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
    }
    return { picks, problems, stats, end: { turn: state.turn, winner: state.winner, log: (state.log || []).slice(-6) } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight; scrollTileIntoView = real.scroll;
    window.setTimeout = real.timeout;
    selectedUnitId = null; selectedConvoyUnitIds = null; pendingBuildPlacementUnitType = null; armySheet = null; placingReinforcements = false;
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
  const objectiveMode = ZOMBIE ? 'zombie' : ['carrier_elimination', 'domination', 'carrier_elimination', 'king_of_hill'][g % 4];
  const localPlayerCount = pick([2, 3, 3, 4]);
  const teamModes = ZOMBIE ? ['ffa'] : { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  let zombiePlayers = null;
  if (ZOMBIE) {
    zombiePlayers = rand() < 0.5 ? [localPlayerCount] : seats.filter(() => rand() < 0.5);
    if (!zombiePlayers.length || zombiePlayers.length === localPlayerCount) zombiePlayers = [1 + Math.floor(rand() * localPlayerCount)];
  }
  let cpus;
  do { cpus = seats.filter((p) => p !== 1 && rand() < 0.5); } while (!cpus.length);
  const humans = seats.filter((p) => !cpus.includes(p));
  const settings = {
    objectiveMode,
    boardLayoutMode: g % 5 === 4 ? 'three_isles' : 'world_map',
    weatherMode: 'clear',
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
    ...(zombiePlayers ? { zombiePlayers } : {}),
  };
  const levels = Object.fromEntries(seats.map((p) => [p, 1 + Math.floor(rand() * 5)]));
  const label = `${settings.boardLayoutMode}/${objectiveMode}${zombiePlayers ? ` ${zombiePlayers.join('+')}` : ''}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} #${g}`;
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
console.log(`Picks compared online ${totals.compared} of ${totals.picks} (wrong-seat tries ${totals.wrongTried}); people's build picks ${totals.personPicks || 0}, computer picks ${totals.cpuPicks || 0}.`);
console.log(`Continent Marines: ${totals.grants || 0} turns checked (${totals.granted || 0} granted), ${totals.placed || 0} placements (${totals.placedMarines || 0} Marines); build keys ${totals.keys || 0} (lit seen ${totals.keysLit || 0}): ${totals.built || 0} at the yard, ${totals.bought || 0} Marine buys (${totals.boughtMarines || 0} Marines), ${totals.raiders || 0} Raider drops, ${totals.raiderMisses || 0} Raider taps with nowhere to drop; taps that should be refused ${totals.badTaps || 0}; regroups ${totals.regroups || 0}.`);
if (pageErrors.length) failures.push(...[...new Set(pageErrors)].slice(0, 5).map((e) => `page error: ${e}`));
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  [...new Set(failures)].slice(0, 40).forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
console.log('World build parity check passed.');
process.exit(0);
