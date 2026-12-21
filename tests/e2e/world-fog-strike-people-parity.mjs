// Rules audit: a person's aircraft and ships striking armies on the world map (and Three Isles) in fog and storms,
// through the real taps, offline and online. The games and taps are those of `world-strike-people-parity.mjs` (a plane
// or ship picked then an enemy territory, the strike card's Fire, "Attack with troops instead", "Fire ships/aircraft
// instead"; other picks are the computer's), in foggy and stormy games. On top of its checks (same board online from
// the seat's own device, refused from another; only enemies in the tapped territory are hurt), this one checks the fog:
//  1. a picked plane or ship never lights an army the side can't see as a target, and a tap on that army's land
//     opens no attack card against it;
//  2. with nothing picked, a tap on a hidden army's land opens no strike card against it;
//  3. a shot at a hidden army is refused by both engines: offline (the computer's own attack path) and online (the
//     'attack' message from the seat's own device), for every shooter that could hit it in clear weather;
//  4. a strike card's volley only lists the player's ships and aircraft, and fires at the army the person saw.
// ZOMBIE=1: zombie games instead (one zombie seat, the lobby's default, or more, never all; seat 1 a survivor or a
// zombie): zombies are allies of each other, survivors of each other, and who has gone over must match offline and
// online.
// LAYOUT=three_isles: every game on Three Isles (9 territories on three islands).
// TEAMS=1: every game 4 fleets in two teams; then also every teammate's unit is in sight and a tap on a teammate's
// land opens no card against it.
// Run: node tests/e2e/world-fog-strike-people-parity.mjs   ("World fog strike parity check passed.")   GAMES=10 SEED=3
// DEBUG=1 adds detail to a failure; DUMP=/tmp/pick.json saves the first pick whose boards differ.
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
// TEAMS=1: every game 4 fleets in two teams (2 v 2 or 3 v 1): a teammate's army is a friend, never a hidden enemy,
// and every unit of the team is in sight (fog is shared).
const TEAMS = process.env.TEAMS === '1';
// LAYOUT=three_isles (or world_map) plays every game on that map; by default most games are on the world map.
const LAYOUT = process.env.LAYOUT || '';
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
const people = [connect('ws-a', 9771, 'fogstrike-host'), connect('ws-b', 9772, 'fogstrike-guest-b'), connect('ws-c', 9773, 'fogstrike-guest-c'), connect('ws-d', 9774, 'fogstrike-guest-d')];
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

const { server, url } = await startTestServer(Number(process.env.PORT || 3273));
const browser = await launchBrowser();
let page;
const pageErrors = [];
async function freshPage() {
  if (page) await page.close();
  page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${url}/?hook=1`);
  await page.waitForFunction(() => window.__nw);
  if (process.env.DEBUG) await page.evaluate(() => { window.__fsDebug = true; });
  await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'world_map', weatherMode: 'clear', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
  await page.waitForTimeout(400);
}


const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS }) => window.__nw.run(`(async () => {
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat, socket, lost: connectionWasLost, scroll: scrollTileIntoView, timeout: window.setTimeout, touch: isTouchInteraction,
    fireControl: runFireControl, settled: isBoardSettled, waitStep: waitForVolleyStep, fireVolley };
  const rnd = (${seededSource})(${seed});
  let toast = null; let toasts = []; let applied = null; let sent = []; let later = [];
  let offlineSteps = []; let replay = null; let lastVolley = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const view = ${viewSource};
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, strikes: 0, strikeShips: 0, strikeAir: 0, volleys: 0, volleyShots: 0, prefers: 0, suppress: 0,
    suppressShots: 0, battles: 0, kills: 0, returnFire: 0, refusedTaps: 0, noSwitch: 0, litTargets: 0, hiddenArmies: 0, hiddenPickedTaps: 0, hiddenBareTaps: 0, hiddenProbes: 0, mateUnits: 0, mateTaps: 0, gridTroopShots: 0 };
    let probes = [];
  showToast = (m) => { toast = m; toasts.push(m); };
  setReportMessage = () => {};
  scrollTileIntoView = () => {};
  isTouchInteraction = () => true; // a phone: a tap on a target opens the attack card
  runFireControl = (target, fire) => fire(); // the lock-on animation only delays the shot
  isBoardSettled = () => true;
  // Between shots of a volley the real game waits for the answer; online, the server's answer is the offline result.
  waitForVolleyStep = async () => { if (replay && replay.length) { const next = replay.shift(); currentGameState = clone(next); } };
  fireVolley = (...args) => { lastVolley = real.fireVolley(...args); return lastVolley; };
  window.setTimeout = (fn, ms, ...rest) => { if (!ms || ms === 350) { try { fn(...rest); } catch (e) {} return 0; } if (ms === 700) { later.push(fn); return 0; } return real.timeout.call(window, fn, ms, ...rest); };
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
    const resetUi = () => { selectedUnitId = null; selectedConvoyUnitIds = null; armedAttackTargetId = null; pendingRiskContinue = null; armyToFollow = null;
      riskPreferredTargetId = null; riskSuppressedTargetId = null; pendingSpecialWeaponAction = null; pendingBuildPlacementUnitType = null; placingReinforcements = false;
      volleyExcludedIds = new Set(); volleyWeaponMode = null; volleyInFlight = false; closeArmySheet(); hideCombatPreview(); };
    const press = (selector) => { const b = combatPreviewCard.querySelector(selector); if (!b || b.disabled) return false; b.click(); return true; };
    const cardKind = () => combatPreviewCard.classList.contains('hidden') ? null : combatPreviewCard.querySelector('[data-risk-mode]') ? 'battle' : combatPreviewCard.querySelector('.cp-fire') ? 'strike' : 'other';
    // One person's pick, played through the taps. Returns what the taps opened, for the checks.
    const exec = async (action) => {
      resetUi();
      lastVolley = null;
      if (!action.tap) return executeCpuAction(action);
      const seen = {};
      if (action.unit) { selectedUnitId = action.unit; renderGame(currentGameState); }
      else if (action.kind === 'suppress') handleWorldTerritoryTap(currentGameState, action.fromRow, action.fromCol, true);
      seen.selected = selectedUnitId;
      getSelectionModel(currentGameState); // as the board's redraw does
      handleWorldTerritoryTap(currentGameState, action.toRow, action.toCol, false);
      seen.card = cardKind(); seen.target = armedAttackTargetId;
      if (action.kind === 'prefer') {
        seen.switchKey = press('[data-risk-prefer]');
        seen.card2 = cardKind();
        seen.lead = (getRiskCardLead(currentGameState, currentGameState.units.find((u) => u.id === armedAttackTargetId)) || {}).id || null;
        seen.pressed = press('[data-risk-mode="' + action.mode + '"]');
      } else if (action.kind === 'suppress') {
        seen.switchKey = press('[data-risk-normal]');
        seen.card2 = cardKind();
        seen.volley = armedAttackTargetId ? getVolleyPlan(currentGameState, currentGameState.units.find((u) => u.id === armedAttackTargetId)).included.map((u) => u.id) : [];
        seen.pressed = press('.cp-fire');
      } else {
        const target = currentGameState.units.find((u) => u.id === armedAttackTargetId);
        seen.volley = target ? getVolleyPlan(currentGameState, target).included.map((u) => u.id) : [];
        seen.pressed = press('.cp-fire');
      }
      if (lastVolley) await lastVolley;
      return seen;
    };
    const runOne = async (base, action, diceSeed) => {
      let seen = null;
      const attempt = async (online) => {
        currentGameState = clone(base);
        toast = null; toasts = []; applied = null; sent = []; later = [];
        armySheet = null; reinforcementToastTurnKey = base.turn + ':' + base.activePlayer;
        if (online) {
          replay = offlineSteps.slice();
          isLocalMode = () => false;
          ensureSocket = () => ({ emit: (e, p) => { sent.push([e, p === undefined ? {} : p]); } });
          socket = { connected: true, emit: () => {} }; connectionWasLost = false;
        } else { offlineSteps = []; replay = null; }
        let out;
        try {
          if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
          out = await exec(action);
        } catch (e) { return { error: 'threw: ' + e.message + ' @ ' + String(e.stack).split('\\n').slice(1, 4).join(' | ') }; }
        finally { Math.random = rnd; isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket; connectionWasLost = real.lost; replay = null; }
        if (!online) seen = out || {};
        resetUi();
        return applied ? { ok: true } : { error: toast || '(nothing changed)' };
      };
      const offline = await attempt(false);
      const after = applied ? clone(applied) : null;
      const dbg = offlineSteps.map((st) => st.units.filter((u) => u.hp > 0 && action.to && WorldMap.isTroopOnLand(u, st) && territoryOf(st, u.row, u.col) === action.to).map((u) => u.id + ':' + u.hp).join(',') + ' | ' + (st.log || []).slice(-2).map((l) => typeof l === 'string' ? l : JSON.stringify(l)).join(' # '));
      const online = await attempt(true);
      return { action, offline, sent: sent.slice(), after, online, seen, dbg };
    };
    applyLocalResolvedState = (s) => { applied = s; currentGameState = s; offlineSteps.push(clone(s)); };
    applyGameState = (s) => { applied = s; currentGameState = s; offlineSteps.push(clone(s)); };
    renderGame = () => {};
    const cellOf = (s, t) => { const cells = WorldMap.getCellTerritoryLookup(s).cellsById.get(t) || []; return cells[Math.floor(rnd() * cells.length)]; };
    const enemyArmies = (s, me) => {
      const byT = new Map();
      s.units.forEach((u) => {
        if (u.hp <= 0 || !WorldMap.isTroopOnLand(u, s) || areOwnersAllied(s, u.owner, me) || !isUnitVisibleToOwner(s, me, u)) return;
        const t = territoryOf(s, u.row, u.col);
        if (t && !byT.has(t)) byT.set(t, u);
      });
      return byT;
    };
    // One hidden enemy troop per territory where the side sees none of that territory's enemies.
    const hiddenArmies = (s, me) => {
      const seenT = new Set(); const out = new Map();
      s.units.forEach((u) => { if (u.hp > 0 && WorldMap.isTroopOnLand(u, s) && !areOwnersAllied(s, u.owner, me) && isUnitVisibleToOwner(s, me, u)) seenT.add(territoryOf(s, u.row, u.col)); });
      s.units.forEach((u) => {
        if (u.hp <= 0 || !WorldMap.isTroopOnLand(u, s) || areOwnersAllied(s, u.owner, me) || isUnitVisibleToOwner(s, me, u)) return;
        const t = territoryOf(s, u.row, u.col);
        if (t && !seenT.has(t) && !out.has(t)) out.set(t, u);
      });
      return [...out.values()];
    };
    // A person's ways to hit an enemy army with ships and aircraft, as the board offers them.
    const personOptions = (s, me) => {
      currentGameState = clone(s); localPlayerNumber = me;
      const out = [];
      resetUi();
      // 1. A plane or ship picked, then an enemy territory it can hit.
      s.units.forEach((u) => {
        if (u.owner !== me || u.hp <= 0 || WorldMap.isFootTroop(u) || u.transportedByUnitId || getUnitRule(u).isStructure) return;
        resetUi(); selectedUnitId = u.id;
        const model = getSelectionModel(currentGameState);
        const assaults = getAssaultTargets(currentGameState, u);
        const ts = new Set();
        model.attackableTargetIds.forEach((id) => { const t = currentGameState.units.find((x) => x.id === id); if (t) { stats.litTargets += 1; if (!isUnitVisibleToOwner(currentGameState, me, t)) { problems.push('turn ' + s.turn + ' P' + me + ': a picked ' + u.type + ' lights a hidden ' + t.type + ' (P' + t.owner + ') as a target'); return; } } if (t && WorldMap.isTroopOnLand(t, currentGameState)) { const tt = territoryOf(currentGameState, t.row, t.col); if (tt && !assaults.has(tt)) ts.add(tt); } });
        ts.forEach((t) => { const c = cellOf(s, t); if (c) out.push({ tap: true, kind: 'strike', unit: u.id, air: Boolean(u.isAircraft), to: t, toRow: c.row, toCol: c.col }); });
        // 1. The picked unit, then a tap on a hidden army's land: no attack card against it.
        hiddenArmies(s, me).forEach((h) => {
          resetUi(); selectedUnitId = u.id; getSelectionModel(currentGameState);
          try { handleWorldTerritoryTap(currentGameState, h.row, h.col, false); } catch (e) { problems.push('turn ' + s.turn + ' P' + me + ': a tap on hidden land with a ' + u.type + ' picked threw: ' + e.message); }
          stats.hiddenPickedTaps += 1;
          const armed = currentGameState.units.find((x) => x.id === armedAttackTargetId);
          currentGameState = clone(s); applied = null; offlineSteps = []; // a tap may have flown the unit there: undo it
          if (armed && !isUnitVisibleToOwner(currentGameState, me, armed)) problems.push('turn ' + s.turn + ' P' + me + ': with a ' + u.type + ' picked, a tap on ' + territoryOf(s, h.row, h.col) + ' armed a shot at a hidden ' + armed.type);
          // 3. Both engines refuse a shot at it, from any shooter that could hit it in clear weather.
          const clear = clone(s); clear.weatherMode = 'clear'; clear.fogOfWar = false;
          let couldHit = false;
          try { couldHit = canAttackTarget(clear.units.find((x) => x.id === u.id), clear.units.find((x) => x.id === h.id), clear); } catch (e) {}
          if (couldHit && probes.length < 400) {
            stats.hiddenProbes += 1;
            if (canAttackTarget(u, h, s)) problems.push('turn ' + s.turn + ' P' + me + ': the client rules let a ' + u.type + ' shoot a hidden ' + h.type);
            probes.push({ state: Object.assign(clone(s), { log: [] }), sent: [['attack', { attackerIds: [u.id], targetId: h.id }]], seed: 7, where: 'turn ' + s.turn + ' P' + me + ' ' + u.type + ' at hidden ' + h.type });
          }
        });
      });
      resetUi();
      // 2. Nothing picked, a tap on a hidden army's land: no strike card against it.
      hiddenArmies(s, me).forEach((h) => {
        stats.hiddenArmies += 1;
        resetUi();
        try { handleWorldTerritoryTap(currentGameState, h.row, h.col, false); } catch (e) { problems.push('turn ' + s.turn + ' P' + me + ': a tap on hidden land threw: ' + e.message); }
        stats.hiddenBareTaps += 1;
        const armed = currentGameState.units.find((x) => x.id === armedAttackTargetId);
        currentGameState = clone(s); applied = null; offlineSteps = [];
        if (armed && !isUnitVisibleToOwner(currentGameState, me, armed)) problems.push('turn ' + s.turn + ' P' + me + ': a tap on ' + territoryOf(s, h.row, h.col) + ' opened a ' + (cardKind() || 'card') + ' against a hidden ' + armed.type);
      });
      resetUi();
      // 2. Nothing picked, an enemy army tapped that ships or aircraft can reach: the strike card (Fire, or troops instead).
      // 3. An army picked up, an enemy army next door: the battle card, then "Fire ships/aircraft instead".
      enemyArmies(s, me).forEach((defender, t) => {
        if (countNormalAttackers(currentGameState, defender) < 1) return;
        const c = cellOf(s, t); if (!c) return;
        if (s.units.some((u) => u.owner === me && WorldMap.isTroopOnLand(u, s) && territoryOf(s, u.row, u.col) === t)) return;
        out.push({ tap: true, kind: 'volley', to: t, toRow: c.row, toCol: c.col, defenderId: defender.id });
        if (getBestRiskArmyLead(currentGameState, defender)) out.push({ tap: true, kind: 'prefer', to: t, toRow: c.row, toCol: c.col, defenderId: defender.id });
        const seenFrom = new Set();
        s.units.forEach((u) => {
          if (u.owner !== me || u.hp <= 0 || !WorldMap.isTroopOnLand(u, s)) return;
          const from = territoryOf(s, u.row, u.col);
          if (seenFrom.has(from)) return; seenFrom.add(from);
          const targets = getArmyTargets(currentGameState, { territoryId: from, owner: me });
          const hit = [...targets.entries()].find(([, tg]) => tg.kind === 'attack' && (tg.territoryId === t || tg.defenderId === defender.id));
          if (!hit) return;
          const [r, cc] = hit[0].split(',').map(Number);
          out.push({ tap: true, kind: 'suppress', from, fromRow: u.row, fromCol: u.col, to: t, toRow: r, toCol: cc, defenderId: hit[1].defenderId || defender.id });
        });
      });
      resetUi();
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
      if (isPerson && state.phase === 'action' && phaseActions < 14 && rnd() < 0.85) {
        const options = personOptions(state, me);
        // 4. Team games: every teammate's unit is in sight (fog is shared), and a tap on a teammate's land with
        // nothing picked up opens no battle or strike card against it.
        state.units.forEach((u) => {
          if (u.hp <= 0 || u.owner === me || !areOwnersAllied(state, u.owner, me)) return;
          stats.mateUnits += 1;
          if (!isUnitVisibleToOwner(state, me, u)) problems.push('turn ' + state.turn + ' P' + me + ': a teammate\\'s ' + u.type + ' (P' + u.owner + ') is hidden from P' + me);
        });
        const mate = state.units.find((u) => u.hp > 0 && u.owner !== me && areOwnersAllied(state, u.owner, me) && WorldMap.isTroopOnLand(u, state));
        if (mate) {
          currentGameState = clone(state); localPlayerNumber = me; resetUi(); toast = null;
          try { handleWorldTerritoryTap(currentGameState, mate.row, mate.col, false); } catch (e) { problems.push('turn ' + state.turn + ' P' + me + ': a tap on a teammate\\'s land threw: ' + e.message); }
          stats.mateTaps += 1;
          const armedMate = currentGameState.units.find((u) => u.id === armedAttackTargetId);
          if (armedMate && areOwnersAllied(currentGameState, armedMate.owner, me)) problems.push('turn ' + state.turn + ' P' + me + ': a tap on a teammate\\'s land (' + territoryOf(state, mate.row, mate.col) + ') armed an attack on its ' + armedMate.type);
          resetUi(); currentGameState = clone(state); applied = null; offlineSteps = [];
        }
        if (options.length) {
          chosen = options[Math.floor(rnd() * options.length)];
          chosen.mode = rnd() < 0.6 ? 'risk_blitz' : 'risk_round';
          stats.personPicks += 1;
        }
      }
      if (!chosen) {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
      }
      // New ships get their names before the pick, as the real game does on every redraw (online, the server
      // names them after each message, and the names draw on the same dice).
      NavalExtras.assignShipNames(state);
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = await runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: where + ': ' + (chosen.kind || chosen.type) + ' ' + played.offline.error, picks, problems, stats };
      if (String(played.online.error || '').startsWith('threw')) problems.push(where + ': ' + (chosen.kind || chosen.type) + ' online path ' + played.online.error);
      applied = played.after;
      const s0 = state; const s1 = applied; const seen = played.seen || {};
      if (chosen.tap) {
        const what = chosen.kind + (chosen.unit ? ' ' + (s0.units.find((u) => u.id === chosen.unit) || {}).type : '') + (chosen.from ? ' from ' + chosen.from : '') + ' -> ' + chosen.to;
        if (!s1) {
          stats.refusedTaps += 1;
          problems.push(where + ': ' + what + ' did nothing: ' + played.offline.error + ' ' + JSON.stringify(seen));
        } else {
          if (!played.sent.length) problems.push(where + ': ' + what + ' plays offline but sends nothing online');
          const battle = s1.lastRiskBattle;
          const fought = battle && battle.seq !== (s0.lastRiskBattle || {}).seq;
          const shooters = new Set(played.sent.flatMap(([, p]) => p.attackerIds || [p.attackerId || p.actorId].filter(Boolean)));
          const hp = (s, id) => { const u = s.units.find((x) => x.id === id); return u ? u.hp : 0; };
          // Who was hurt: only enemies in the struck territory, and own units only by return fire on a shooter (or those aboard it).
          s0.units.forEach((u) => {
            if (hp(s1, u.id) >= u.hp) return;
            if (u.owner === me) { if (!shooters.has(u.id) && !shooters.has(u.transportedByUnitId) && !shooters.has(u.dockedOnCarrierId) && !fought) problems.push(where + ': ' + what + ': own ' + u.type + ' hurt without firing (' + u.id + '@' + u.row + ',' + u.col + (u.transportedByUnitId ? ' aboard ' + u.transportedByUnitId : '') + ' hp ' + u.hp + '->' + hp(s1, u.id) + '; sent ' + JSON.stringify(played.sent) + ')'); else stats.returnFire += 1; return; }
            if (areOwnersAllied(s0, u.owner, me)) { problems.push(where + ': ' + what + ': an ally\\'s ' + u.type + ' was hit'); return; }
            if (u.hp > 0 && hp(s1, u.id) <= 0) stats.kills += 1;
            // Anything standing in the struck territory (troops, a dock under a B-2's bomb stick) may be hit.
            const ashore = WorldMap.isTroopOnLand(u, s0) || (getUnitRule(u).isStructure && !u.isAircraft);
            if (!fought && !(ashore && territoryOf(s0, u.row, u.col) === chosen.to) && u.hp > 0) problems.push(where + ': ' + what + ': hit ' + u.type + ' outside ' + chosen.to);
          });
          shooters.forEach((id) => { const u = s0.units.find((x) => x.id === id); if (!u || u.owner !== me) problems.push(where + ': ' + what + ': fired with a unit that is not the player\\'s'); else if (WorldMap.isFootTroop(u) && !fought && WorldMap.isTroopOnLand(u, s0)) {
            // A troop's own gun range (one square) can reach across a border the map doesn't link (Congo's top square
            // touches Egypt's): both engines allow that shot, outside a Risk battle. An open question for the owner
            // (docs/polish-backlog.md), so counted here, not failed; any other troop shot is still a problem.
            const tgt = played.sent.map(([, p]) => s0.units.find((x) => x.id === p.targetId)).find(Boolean);
            const ft = territoryOf(s0, u.row, u.col); const tt = tgt && territoryOf(s0, tgt.row, tgt.col);
            if (tgt && WorldMap.isTroopOnLand(tgt, s0) && ft && tt && ft !== tt && !WorldMap.areTerritoriesAdjacent(ft, tt) && Math.abs(u.row - tgt.row) + Math.abs(u.col - tgt.col) <= 1) stats.gridTroopShots += 1;
            else problems.push(where + ': ' + what + ': a troop fired as a ship/aircraft');
          } });
          if (chosen.kind === 'strike') {
            stats.strikes += 1; if (chosen.air) stats.strikeAir += 1; else stats.strikeShips += 1;
            if (seen.card !== 'strike') problems.push(where + ': ' + what + ' opened ' + (seen.card || 'nothing') + ' (wanted the strike card)' + (window.__fsDebug ? ' ' + JSON.stringify({ seen, chosen, toasts, there: s0.units.filter((u) => u.hp > 0 && territoryOf(s0, u.row, u.col) === chosen.to).map((u) => u.owner + ':' + u.type + '@' + u.row + ',' + u.col + (isUnitVisibleToOwner(s0, me, u) ? '' : '(hidden)')), heli: s0.units.find((u) => u.id === chosen.unit) }) : ''));
            if (fought) problems.push(where + ': ' + what + ' fought a troop battle');
            // The card's volley fires safest first (out of return fire's reach), so the picked unit may not be needed.
            if (!(seen.volley || []).includes(chosen.unit)) problems.push(where + ': ' + what + ': the picked unit is not on the volley list');
            // (Aircraft fire before ships; a zombie shot that infects the target ends the volley before the picked unit fires.)
            if (!shooters.has(chosen.unit) && hp(s1, seen.target) > 0 && (s1.units.find((u) => u.id === seen.target) || {}).owner !== me && hp(s1, chosen.unit) > 0) problems.push(where + ': ' + what + ': the picked unit did not fire (' + [...shooters].join(',') + '; picked ' + JSON.stringify(s0.units.find((u) => u.id === chosen.unit)) + ' seen ' + JSON.stringify(seen) + ' sent ' + JSON.stringify(played.sent) + ')');
          } else if (chosen.kind === 'volley') {
            stats.volleys += 1; stats.volleyShots += played.sent.length;
            played.sent.forEach(([, p]) => { const t = s0.units.find((x) => x.id === p.targetId); if (t && !isUnitVisibleToOwner(s0, me, t)) problems.push(where + ': ' + what + ': the strike card fired at a hidden ' + t.type); });
            if (seen.card !== 'strike') problems.push(where + ': ' + what + ' opened ' + (seen.card || 'nothing') + ' (wanted the strike card)');
            if (fought) problems.push(where + ': ' + what + ' fought a troop battle');
            // (a target a zombie's shot infected has gone over to the shooter's side: the volley stops there)
            const turned = (s1.units.find((u) => u.id === chosen.defenderId) || {}).owner === me;
            (seen.volley || []).forEach((id) => { if (!turned && !shooters.has(id) && hp(s1, chosen.defenderId) > 0 && s1.units.some((u) => u.id === id && u.hp > 0)) problems.push(where + ': ' + what + ': a unit on the card\\'s list never fired while the target lived'); });
          } else if (chosen.kind === 'prefer') {
            stats.prefers += 1; stats.battles += fought ? 1 : 0;
            if (!seen.switchKey) problems.push(where + ': ' + what + ': no "Attack with troops instead" key on the strike card (' + JSON.stringify(seen) + ')');
            if (seen.card2 !== 'battle' || !seen.pressed) problems.push(where + ': ' + what + ': after "Attack with troops instead" ' + JSON.stringify(seen));
            if (!fought) problems.push(where + ': ' + what + ': no troop battle was fought');
          } else if (chosen.kind === 'suppress') {
            if (!seen.switchKey) { stats.noSwitch += 1; if (seen.card !== 'battle') problems.push(where + ': ' + what + ' opened ' + (seen.card || 'nothing') + ' (wanted the battle card)'); }
            else {
              stats.suppress += 1; stats.suppressShots += played.sent.length;
              if (seen.card2 !== 'strike' || !seen.pressed) problems.push(where + ': ' + what + ': after "Fire ships/aircraft instead" ' + JSON.stringify(seen));
              if (fought) problems.push(where + ': ' + what + ': "Fire ships/aircraft instead" fought a troop battle');
              if (!shooters.size) problems.push(where + ': ' + what + ': "Fire ships/aircraft instead" fired nothing');
            }
          }
        }
      }
      if (s1 && played.offline.ok && !played.sent.length && !['end_phase', 'end_turn'].includes(chosen.type)) { if (!chosen.tap) problems.push(where + ': ' + JSON.stringify(chosen) + ' plays offline but sends nothing online'); }
      const keep = isPerson && state.phase === 'action' || chosen.type === 'end_turn' || step % 8 === 0;
      if (s1 && played.sent.length && keep) picks.push({ state: Object.assign(clone(state), { log: [] }), sent: played.sent, seed: diceSeed, view: view(s1), action: chosen, person: isPerson, dbg: played.dbg });
      phaseActions += 1;
      if (!s1 || (JSON.stringify(s1.units) === JSON.stringify(state.units) && s1.phase === state.phase && s1.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type) && JSON.stringify(s1.players) === JSON.stringify(state.players))) {
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
    }
    return { picks, probes, problems, stats, end: { turn: state.turn, winner: state.winner, log: (state.log || []).slice(-6) } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight; scrollTileIntoView = real.scroll;
    window.setTimeout = real.timeout; isTouchInteraction = real.touch; runFireControl = real.fireControl; isBoardSettled = real.settled;
    waitForVolleyStep = real.waitStep; fireVolley = real.fireVolley;
    selectedUnitId = null; selectedConvoyUnitIds = null; pendingBuildPlacementUnitType = null; armySheet = null; placingReinforcements = false;
    armedAttackTargetId = null; pendingRiskContinue = null; armyToFollow = null;
  }
})()`), { settings, seed, levels, humans, cpus, seededSource, viewSource, STEPS });
const failures = [];
const totals = { games: 0, picks: 0, compared: 0, wrongTried: 0, probedOnline: 0, ends: [] };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''}${a.count ? ` x${a.count}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}`
    + `${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}${a.tapRow !== undefined ? ` tap ${a.tapRow},${a.tapCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = ZOMBIE ? 'zombie' : ['carrier_elimination', 'domination', 'carrier_elimination', 'king_of_hill'][g % 4];
  const weatherMode = g % 2 ? 'stormy' : 'foggy';
  const localPlayerCount = TEAMS ? 4 : pick([2, 3, 3, 4]);
  const teamModes = ZOMBIE ? ['ffa'] : TEAMS ? ['p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] : { 2: ['ffa'], 3: ['ffa', 'p12_vs_p3', 'p13_vs_p2'], 4: ['ffa', 'p12_vs_p34', 'p13_vs_p24', 'p123_vs_p4'] }[localPlayerCount];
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
    boardLayoutMode: LAYOUT || (g % 5 === 4 ? 'three_isles' : 'world_map'),
    weatherMode,
    localPlayerCount,
    localTeamMode: pick(teamModes),
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
    ...(zombiePlayers ? { zombiePlayers } : {}),
  };
  const levels = Object.fromEntries(seats.map((p) => [p, 1 + Math.floor(rand() * 5)]));
  const label = `${settings.boardLayoutMode}/${weatherMode}/${objectiveMode}${zombiePlayers ? ` ${zombiePlayers.join('+')}` : ''}/${localPlayerCount}p/${settings.localTeamMode} people ${humans.join(',')} #${g}`;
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
  for (const pr of out.probes || []) {
    totals.probedOnline += 1;
    const tried = serverTry(roomInfo, pr.state, pr.sent, pr.seed, roomInfo.owner[pr.state.activePlayer]);
    if (!tried.error) failures.push(`${label} ${pr.where}: online lets the shot at a hidden army through`);
  }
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
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${JSON.stringify(p.sent)}) dbg ${JSON.stringify(p.dbg)} ${JSON.stringify(p.action)}: ${online.error}`); continue; }
    totals.compared += 1;
    const ov = view(online.state);
    const keys = DICE.has(p.action.type) ? Object.keys(p.view).filter((k) => k !== 'units') : Object.keys(p.view);
    const diffs = keys.filter((k) => p.view[k] !== ov[k]).map((k) => {
      if (k !== 'units' && k !== 'islands') return `${k}: offline ${p.view[k]} online ${ov[k]}`;
      // Counted, so two of a kind against three still shows.
      const count = (str) => str.split(' ').reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
      const A = count(p.view[k]); const B = count(ov[k]);
      const only = (X, Y) => [...X.entries()].filter(([x, n]) => n > (Y.get(x) || 0)).map(([x, n]) => x + (n - (Y.get(x) || 0) > 1 ? ' x' + (n - (Y.get(x) || 0)) : '')).slice(0, 4).join(' ');
      return `${k}: offline only ${only(A, B)} / online only ${only(B, A)}${process.env.DEBUG ? ` action ${JSON.stringify(p.action)} sent ${JSON.stringify(p.sent)}` : ''}`;
    });
    if (diffs.length && process.env.DUMP) (await import('node:fs')).writeFileSync(process.env.DUMP, JSON.stringify(p));
    if (diffs.length) failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}${process.env.DEBUG ? ` offline steps ${JSON.stringify(p.dbg)} online log ${(online.state.log || []).slice(-3).map((l) => typeof l === 'string' ? l : JSON.stringify(l)).join(' # ')}` : ''}`);
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}: ${totals.ends.join(', ')}.`);
console.log(`Picks compared online ${totals.compared} of ${totals.picks} (wrong-seat tries ${totals.wrongTried}); people's action picks ${totals.personPicks || 0}.`);
console.log(`People's taps: ${totals.strikes || 0} strikes by a picked unit (${totals.strikeAir || 0} aircraft, ${totals.strikeShips || 0} ships), ${totals.volleys || 0} strike cards fired (${totals.volleyShots || 0} shots), ${totals.prefers || 0} "Attack with troops instead" (${totals.battles || 0} battles), ${totals.suppress || 0} "Fire ships/aircraft instead" (${totals.suppressShots || 0} shots; ${totals.noSwitch || 0} battle cards without it), ${totals.kills || 0} troops destroyed, ${totals.returnFire || 0} hurt by return fire; computer picks ${totals.cpuPicks || 0}.`);
console.log(`Fog: ${totals.litTargets || 0} targets lit for picked units, ${totals.hiddenArmies || 0} hidden armies (${totals.hiddenBareTaps || 0} bare taps, ${totals.hiddenPickedTaps || 0} taps with a unit picked), ${totals.hiddenProbes || 0} shots at hidden armies refused offline, ${totals.probedOnline} tried online; ${totals.mateUnits || 0} teammates' units in sight, ${totals.mateTaps || 0} taps on a teammate's land; ${totals.gridTroopShots || 0} troop gun shots across a border the map doesn't link.`);
if (pageErrors.length) failures.push(...[...new Set(pageErrors)].slice(0, 5).map((e) => `page error: ${e}`));
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  [...new Set(failures)].slice(0, 40).forEach((f) => console.log(' - ' + f));
  process.exit(1);
}
console.log('World fog strike parity check passed.');
process.exit(0);
