// Rules audit: zombie mode played by people through the real tap path, offline and online, survivors and the zombie
// fleet alike. Games start from the lobby's own settings (2-4 fleets, one or more zombie seats, clear, fog and storms,
// four ocean maps), seat 1 always a person (a survivor or a zombie), the other seats people or computers. A person's
// moves go through the real taps (`handleTileClick` with the squares the board offers), leaning towards the nearest
// enemy they can see; other picks (attacks, specials, end of phase) come from what that side can see. Checked:
//  1. every pick is sent online from the seat's own device and must leave the same owners, units, turn and winner as
//     offline, with the same dice; the same message from anyone else is refused;
//  2. offline: a zombie seat's attacks (guns, specials, torpedoes, Tomahawks, ramming) only damage units next to the
//     attacker; a unit changes sides only by going over to the zombies, only when a zombie's shot (or a zombie's
//     return fire) sank it, and never a dock, tower, mine, iceberg or pirate; a unit that went over is spent until
//     the zombies' next turn (no strike or move in the turn it turned, aircraft included; radar switches and taking a
//     SEAL Team aboard are free); nothing comes back from
//     the zombies but by a capture;
//     survivors and zombies are each one side (no attack on your own side); the winner is set the moment the rules
//     say so and never before (the zombie fleet's last ship or aircraft gone: the survivors; the survivors' last
//     ship gone: the zombies); a finished game takes no more picks; the escort rule; a used-up move never comes back.
// Run: node tests/e2e/zombie-people-parity.mjs   ("Zombie people parity check passed.")   GAMES=24 SEED=3
// ALL_CPU=1: every seat a computer (levels 1-5), survivors and zombies alike; seat 1 is still the host's device online,
// so its picks are sent from there, but the computer chooses them. Also counts where the survivors' shots go.
import { createRequire } from 'node:module';
import { startTestServer, launchBrowser, ROOT } from './harness.mjs';

const require = createRequire(import.meta.url);
process.env.TS_NODE_TRANSPILE_ONLY = '1';
require(`${ROOT}/tests/server-test-shim.cjs`);
require('ts-node').register({ transpileOnly: true });
const { attachRoomManager, getRoomRecordForTests } = require(`${ROOT}/server/roomManager.ts`);

const GAMES = Number(process.env.GAMES || 16);
// 600: a long four-fleet game's picks (a board each) at 900 ran the page out of memory.
const STEPS = Number(process.env.STEPS || 600);
const EVERY = Number(process.env.EVERY || 10);
const SEED = Number(process.env.SEED || 1);
const ALL_CPU = process.env.ALL_CPU === '1';
const seededSource = `(start) => { let s = start; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }`;
const seeded = eval(seededSource);
const rand = seeded(SEED * 4421);
const pick = (list) => list[Math.floor(rand() * list.length)];

// A stand-in socket.io server with several people in it (as cpu-mode-parity.mjs, one socket per person).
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
// A is the host (seat 1 and the computer seats); B and C take the other people's seats.
const people = [connect('pp-a', 9721, 'zombie-host'), connect('pp-b', 9722, 'zombie-guest-b'), connect('pp-c', 9723, 'zombie-guest-c'), connect('pp-d', 9724, 'zombie-guest-d')];
const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

// A room laid out as this game: seat 1 the host, the other people's seats online, the rest computer seats.
let roomCounter = 0;
async function openRoom(settings, humans, cpus) {
  roomCounter += 1;
  const seatModes = {};
  for (let p = 1; p <= settings.localPlayerCount; p += 1) seatModes[p] = p === 1 ? 'host' : cpus.includes(p) ? 'cpu' : 'online';
  const roomId = `zpp${SEED}x${roomCounter}`;
  people[0].emitted.length = 0;
  people[0].send('join_room', { roomId: '', settings: { ...settings, seatModes } });
  await tick();
  const err0 = people[0].emitted.find(([e]) => e === 'game_error');
  if (err0) throw new Error(`Host could not open a room: ${err0[1].message}`);
  const ready = people[0].emitted.find(([, p]) => p?.roomId);
  const id = String(ready?.[1]?.roomId || people[0].joined.last || '');
  if (!getRoomRecordForTests(id)) throw new Error(`No online room was created for ${roomId}: ${id} ${JSON.stringify(people[0].emitted.map((e) => e[0]))} ${[...io.rooms].join(',')}`);
  // Online seats go to whoever joins next, lowest seat first.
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

const serverTry = (roomInfo, state, [event, payload], diceSeed, from) => {
  const r = getRoomRecordForTests(roomInfo.id);
  const realRandom = Math.random;
  if (diceSeed !== undefined) Math.random = seeded(diceSeed);
  r.state = JSON.parse(JSON.stringify(state));
  r.state.seatModes = { ...roomInfo.seatModes };
  r.undoMoveState = null; r.undoMovePlayer = null;
  from.emitted.length = 0;
  const before = JSON.stringify(r.state);
  try { from.send(event, payload); } finally { Math.random = realRandom; }
  const error = from.emitted.find(([e]) => e === 'game_error');
  const changed = JSON.stringify(getRoomRecordForTests(roomInfo.id).state) !== before;
  if (error) return { error: error[1].message, changed };
  return changed ? { ok: true, state: getRoomRecordForTests(roomInfo.id).state } : { error: '(nothing changed)', changed };
};

const flagViewSource = "(s) => ({ zombies: JSON.stringify(s.zombiePlayers || []),"
  + " islands: (s.islands || []).map((i) => (i.owner || 0) + (i.hasDock ? 'd' : '')).join(' '),"
  + " units: s.units.filter((u) => u.hp > 0).map((u) => u.id + ':' + u.owner + '@' + u.row + ',' + u.col + ':' + u.hp + (u.transportedByUnitId ? '>' + u.transportedByUnitId : '')).sort().join(' '),"
  + " turn: s.turn + ':' + s.activePlayer + ':' + s.phase, winner: s.winner || null })";
const flagView = eval(flagViewSource);
const { server, url } = await startTestServer(Number(process.env.PORT || 3273));
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true });
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.goto(`${url}/?hook=1`);
await page.waitForFunction(() => window.__nw);
await page.evaluate(() => window.__nw.start({ boardLayoutMode: 'open_ocean', weatherMode: 'foggy', seatModes: { 1: 'host', 2: 'cpu' } }, {}));
await page.waitForTimeout(400);

// One mixed game played offline: people's seats pick at random from what they can see, computer seats pick
// their own. Returns every pick (with the message it sends online) and the checks made on the device.
const playGame = (settings, seed, levels, humans, cpus) => page.evaluate(({ settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS, EVERY, ALL_CPU }) => window.__nw.run(`(() => {
  const allCpu = ${ALL_CPU ? 'true' : 'false'};
  const settings = ${JSON.stringify(settings)};
  const levels = ${JSON.stringify(levels)};
  const humans = ${JSON.stringify(humans)};
  const cpus = ${JSON.stringify(cpus)};
  const real = { showToast, applyLocalResolvedState, applyGameState, isLocalMode, ensureSocket, localPlayerNumber, currentGameState,
    random: Math.random, gameSetupSettings, renderGame, setReportMessage, cpus: localCpuPlayerNumbers, controlled: localControlledPlayerNumbers,
    sight: lastLocalSightSeat, socket, lost: connectionWasLost };
  const rnd = (${seededSource})(${seed});
  let toast = null; let applied = null; let sent = null;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  const flagView = ${flagViewSource};
  const isEscortBreak = (before, after, action) => {
    const out = [];
    const actors = new Set([action.attackerId, action.actorId, action.unitId, ...(action.unitIds || [])].filter(Boolean));
    before.units.forEach((u) => {
      if (actors.has(u.id)) return;
      if (u.type === 'destroyer' || u.hp <= 0 || u.dockedOnCarrierId || u.transportedByUnitId) return;
      const now = after.units.find((x) => x.id === u.id);
      if (!now || now.owner !== u.owner || !(now.hp < u.hp)) return;
      if (now.row !== u.row || now.col !== u.col) return;
      const escorts = after.units.filter((x) => x.type === 'destroyer' && x.owner === u.owner && x.row === u.row && x.col === u.col && x.hp > 0 && !x.dockedOnCarrierId && !x.transportedByUnitId
        && before.units.some((b) => b.id === x.id && b.row === u.row && b.col === u.col));
      if (escorts.length) out.push(u.type + '@' + u.row + ',' + u.col + ' lost ' + (u.hp - now.hp) + ' with ' + escorts.length + ' escort(s) afloat');
    });
    return out;
  };
  const hiddenFrom = (s, sidePlayers) => {
    const ids = new Set();
    if (!isFogWeather(s)) return ids;
    s.units.forEach((u) => {
      if (sidePlayers.some((p) => areOwnersAllied(s, u.owner, p))) return;
      if (!sidePlayers.some((p) => isUnitVisibleToOwner(s, p, u))) ids.add(u.id);
    });
    s.units.forEach((u) => { if ((u.dockedOnCarrierId && ids.has(u.dockedOnCarrierId)) || (u.transportedByUnitId && ids.has(u.transportedByUnitId))) ids.add(u.id); });
    return ids;
  };
  const namesHidden = (a, hidden) => [a.unitId, a.actorId, a.attackerId, a.targetId, ...(a.unitIds || [])].filter((id) => id && hidden.has(id));
  const problems = [];
  const stats = { personPicks: 0, cpuPicks: 0, handovers: 0, renders: 0, hiddenOnRender: 0, drawnUnits: 0, hiddenChecked: 0, taps: 0, captures: 0, infected: 0, infectedByPeople: 0, returnInfected: 0, zombieHits: 0, wins: 0, personWins: 0, zombieWins: 0, survivorShotsAir: 0, survivorShotsShips: 0, turnedSealRaids: 0 };
  const pn = (s) => Object.keys(s.players).map(Number);
  const pts = (rec, p) => Number((rec || {})[p] || 0);
  const zombieSeats = (s) => getZombiePlayersFromState(s);
  // The winner the rules give (zombie mode): the zombie fleet's last ship or aircraft gone, the first survivor seat;
  // the survivors' last ship gone, the first zombie seat; otherwise nobody yet.
  const ruleWinner = (s) => {
    const z = zombieSeats(s);
    const players = pn(s);
    if (!s.units.some((u) => u.hp > 0 && z.includes(u.owner) && (isNavalShipType(u) || u.isAircraft))) return players.filter((p) => !z.includes(p))[0] || null;
    if (!s.units.some((u) => u.hp > 0 && !z.includes(u.owner) && isHumanPlayerOwner(u.owner) && isNavalShipType(u))) return z[0];
    return null;
  };
  const ATTACKS = ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'attack_convoy', 'saturation_strike'];
  const checkZombie = (before, after, chosen, why) => {
    const z = zombieSeats(before);
    const me = before.activePlayer;
    const meZombie = z.includes(me);
    if (JSON.stringify(zombieSeats(after)) !== JSON.stringify(z)) problems.push(why + ': the zombie seats changed ' + z + ' -> ' + zombieSeats(after));
    const actorIds = [chosen.attackerId, chosen.actorId, chosen.unitId, ...(chosen.unitIds || [])].filter(Boolean);
    const actors = actorIds.map((id) => before.units.find((u) => u.id === id)).filter(Boolean);
    before.units.forEach((u) => {
      const now = after.units.find((x) => x.id === u.id);
      if (now && now.owner !== u.owner && isHumanPlayerOwner(u.owner)) {
        // A capture (SEAL Teams, boarding) changes a unit's side either way; only a sinking by a zombie infects.
        if (!ATTACKS.includes(chosen.type)) { stats.captures += 1; return; }
        if (z.includes(u.owner)) { problems.push(why + ': ' + u.type + ' came back from the zombies to P' + now.owner + ' after ' + chosen.type); return; }
        if (!z.includes(now.owner)) return;
        stats.infected += 1; if (humans.includes(me)) stats.infectedByPeople += 1;
        const bridgeOf = u.type === 'flag_bridge' && u.bridgeForUnitId ? after.units.find((x) => x.id === u.bridgeForUnitId) : null;
        if (!canZombieInfectUnit(u) && !(bridgeOf && z.includes(bridgeOf.owner))) problems.push(why + ': a ' + u.type + ' went over to the zombies');
        const carried = (id) => id && (actorIds.includes(id) || before.units.some((c) => c.id === id && (actorIds.includes(c.dockedOnCarrierId) || actorIds.includes(c.transportedByUnitId))));
        const byReturnFire = !meZombie && (actorIds.includes(u.id) || carried(u.dockedOnCarrierId) || carried(u.transportedByUnitId) || (bridgeOf && actorIds.includes(bridgeOf.id)));
        if (!meZombie && !byReturnFire) problems.push(why + ': ' + u.type + '@' + u.row + ',' + u.col + ' P' + u.owner + ' went over to the zombies after ' + chosen.type + ' by survivor P' + me);
        if (byReturnFire) stats.returnInfected += 1;
      }
      // A zombie's strike lands next door only.
      if (meZombie && ATTACKS.includes(chosen.type) && !z.includes(u.owner) && u.hp > 0 && (!now || now.hp < u.hp || now.owner !== u.owner) && actors.length) {
        if (u.type === 'mine') return;
        const near = actors.some((a) => getDistance(a.row, a.col, u.row, u.col) <= 1);
        stats.zombieHits += 1;
        if (!near) problems.push(why + ': zombie ' + actors.map((a) => a.type + '@' + a.row + ',' + a.col).join('+') + ' hit ' + u.type + '@' + u.row + ',' + u.col + ' ' + Math.min(...actors.map((a) => getDistance(a.row, a.col, u.row, u.col))) + ' squares away');
      }
    });
    const expected = ruleWinner(after);
    if (!before.winner && (after.winner || null) !== (expected || null)) {
      problems.push(why + ': winner ' + after.winner + ', the rules give ' + expected + ' (zombies ' + z.join(',') + ')');
    }
  };
  showToast = (m) => { toast = m; };
  setReportMessage = () => {};
  try {
    Math.random = rnd;
    const normalized = normalizeGameSetupSettings(settings);
    gameSetupSettings = normalized;
    let state = clone(createInitialLocalGameState(normalized));
    state.seatModes = Object.fromEntries(Object.keys(state.players).map((p) => [p, cpus.includes(Number(p)) ? 'cpu' : 'host']));
    state.cpuLevels = Object.fromEntries((allCpu ? cpus.concat([1]) : cpus).map((p) => [p, levels[p] || 2]));
    localCpuPlayerNumbers = cpus.slice();
    localControlledPlayerNumbers = humans.slice();
    lastLocalSightSeat = null;
    clearCpuFogSightings();
    const picks = [];
    let phaseActions = 0; let lastKey = ''; let lastPerson = null;
    // Units that went over to the zombies in this seat's turn: spent until the zombies' next turn starts.
    const turnedNow = new Set(); let turnedKey = '';
    // A person's tap: select the unit (or the stack's group), then tap the square, as on the board.
    const doTap = (action) => {
      selectedUnitId = action.unitIds ? null : action.unitId;
      selectedConvoyUnitIds = action.unitIds ? action.unitIds.slice() : null;
      pendingSpecialWeaponAction = null; pendingBuildPlacementUnitType = null;
      handleTileClick(action.tapRow, action.tapCol);
      selectedUnitId = null; selectedConvoyUnitIds = null;
    };
    const dist = (a, b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
    // The taps a person has: each own unit that can move (a sample of them), and each stack the picker lets
    // move as one, to each square the board lights up. Scored by how close it ends to that unit's flag goal.
    const tapChoices = (s, me) => {
      currentGameState = clone(s); localPlayerNumber = me;
      const out = [];
      const seen = hiddenFrom(s, getTeamMembersForOwner(s, me));
      const goalsFor = () => {
        return s.units.filter((u) => u.hp > 0 && typeof u.owner === 'number' && !areOwnersAllied(s, u.owner, me) && !seen.has(u.id));
      };
      const addFor = (unitId, unitIds) => {
        selectedUnitId = unitIds ? null : unitId; selectedConvoyUnitIds = unitIds || null;
        let keys = [];
        try { keys = [...getSelectionModel(currentGameState).validMoveKeys]; } catch (e) { problems.push('getSelectionModel threw: ' + e.message); }
        selectedUnitId = null; selectedConvoyUnitIds = null;
        const lead = s.units.find((u) => u.id === (unitIds ? unitIds[0] : unitId));
        const goals = unitIds ? goalsFor(null) : goalsFor(lead);
        keys.forEach((k) => {
          const [r, c] = k.split(',').map(Number);
          const score = goals.length ? Math.min(...goals.map((g) => dist(g, { row: r, col: c }))) : 50 + rnd();
          out.push(Object.assign({ type: 'tap', tapRow: r, tapCol: c, score: score + rnd() * 0.5 }, unitIds ? { unitIds } : { unitId }));
        });
      };
      const own = s.units.filter((u) => u.owner === me && u.hp > 0 && u.type !== 'flag_bridge' && !u.transportedByUnitId && !getUnitRule(u).isStructure);
      own.map((u) => [rnd(), u]).sort((a, b) => a[0] - b[0]).slice(0, 8).forEach(([, u]) => addFor(u.id));
      own.filter((u) => u.type === 'marine' || u.type === 'amphibious').forEach((u) => addFor(u.id));
      const tiles = {};
      own.filter((u) => !u.dockedOnCarrierId).forEach((u) => { (tiles[u.row + ',' + u.col] ||= []).push(u); });
      Object.values(tiles).forEach((group) => {
        if (group.length < 2 || rnd() < 0.5) return;
        const surface = group.filter((u) => !u.isAircraft);
        const max = currentConfig?.maxUnitsPerTile;
        if (typeof max !== 'number' || surface.length > max || group.some((u) => isUnitFullySpent(u))) return;
        if (group.some((u) => hasSealMarker(u, s) && u.type !== 'swcc')) return;
        addFor(null, group.map((u) => u.id));
      });
      return out;
    };
    const exec = (action) => (action.type === 'tap' ? doTap(action) : executeCpuAction(action));
    const runOne = (base, action, diceSeed) => {
      currentGameState = clone(base);
      toast = null; applied = null;
      let offline;
      try {
        if (diceSeed !== undefined) Math.random = (${seededSource})(diceSeed);
        exec(action);
        offline = applied ? { ok: true } : { error: toast || '(nothing changed)' };
      } catch (e) { offline = { error: 'threw: ' + e.message }; } finally { Math.random = rnd; }
      const after = applied ? clone(applied) : null;
      currentGameState = clone(base);
      sent = null;
      isLocalMode = () => false;
      ensureSocket = () => ({ emit: (e, p) => { sent = [e, p === undefined ? {} : p]; } });
      socket = { connected: true, emit: () => {} }; connectionWasLost = false;
      try { exec(action); } catch (e) { sent = null; } finally { isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; socket = real.socket; connectionWasLost = real.lost; }
      return { action, offline, sent, after };
    };
    applyLocalResolvedState = (s) => { applied = s; };
    applyGameState = (s) => { applied = s; };
    for (let step = 0; step < ${STEPS} && !state.winner; step += 1) {
      const me = state.activePlayer;
      const isPerson = humans.includes(me);
      const key = state.turn + ':' + me + ':' + state.phase;
      if (key !== lastKey) { phaseActions = 0; lastKey = key; }
      if (state.turn + ':' + me !== turnedKey) { turnedKey = state.turn + ':' + me; turnedNow.clear(); }
      // 1. Fog handed over on the device: whose view the board shows now.
      renderGame = () => {};
      localPlayerNumber = isPerson ? me : (lastPerson || humans[0]);
      const viewSide = getVisibilityPerspectivePlayers(state);
      const expectSeat = isPerson ? me : (lastPerson || humans[0]);
      const expectSide = getTeamMembersForOwner(state, expectSeat);
      if (JSON.stringify(viewSide.slice().sort()) !== JSON.stringify(expectSide.slice().sort())) {
        problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': the board shows side ' + viewSide.join('+') + ', expected ' + expectSide.join('+') + ' (last person P' + lastPerson + ')');
      }
      if (isPerson && lastPerson && lastPerson !== me) stats.handovers += 1;
      if (isFogWeather(state) && step % ${EVERY} === 0) {
        // Draw the board for this moment and look for enemy units the side holding the device can't see.
        const shownHidden = hiddenFrom(state, viewSide);
        currentGameState = clone(state);
        try { real.renderGame(currentGameState); } catch (e) { problems.push('renderGame threw: ' + e.message + ' ' + String(e.stack).split('\\n').slice(1, 4).join(' ')); }
        stats.renders += 1;
        const drawnAll = [...document.querySelectorAll('#board [data-unit-id], [data-unit-id]')].map((el) => el.dataset.unitId);
        stats.drawnUnits += new Set(drawnAll).size;
        stats.hiddenChecked += shownHidden.size;
        const drawn = drawnAll.filter((id) => shownHidden.has(id));
        if (drawn.length) {
          stats.hiddenOnRender += drawn.length;
          problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': the board drawn for side ' + viewSide.join('+') + ' shows hidden ' + [...new Set(drawn)].slice(0, 4).join(','));
        }
        renderGame = () => {};
      }
      localPlayerNumber = me;
      currentGameState = clone(state);
      const hidden = hiddenFrom(state, getTeamMembersForOwner(state, me));
      let chosen;
      if (isPerson && !allCpu) {
        // A person: a random action from what their side can see, a move resolved as a tap is.
        const view = Object.assign(clone(state), { units: clone(state).units.filter((u) => !hidden.has(u.id)) });
        const listed = [];
        getLegalActions(view, me).forEach((a) => {
          if (['end_phase', 'end_turn'].includes(a.type)) return;
          const r = resolveCpuFogMove(state, a);
          if (r) listed.push(r);
        });
        const attacks = listed.filter((a) => a.type !== 'move' && a.type !== 'move_convoy');
        const taps = state.phase === 'action' ? tapChoices(state, me) : [];
        const done = phaseActions >= 10 || (!listed.length && !taps.length) || rnd() < 0.06;
        if (done) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        else if (taps.length && (rnd() < 0.8 || !listed.length)) {
          // Lean towards the flags: the tap that gets a unit closest to its goal, often; any tap the board offers, otherwise.
          const best = taps.slice().sort((a, b) => a.score - b.score)[0];
          chosen = rnd() < 0.8 ? best : taps[Math.floor(rnd() * taps.length)];
          stats.taps += 1;
        } else chosen = (attacks.length && rnd() < 0.5 ? attacks[Math.floor(rnd() * attacks.length)] : listed[Math.floor(rnd() * listed.length)]);
        stats.personPicks += 1;
      } else {
        try { chosen = chooseCpuAction(clone(state)); } catch (e) { return { error: 'chooseCpuAction threw: ' + e.message, picks, problems, stats }; }
        if (phaseActions >= getCpuPhaseActionLimit(state)) chosen = { type: state.phase === 'build' ? 'end_turn' : 'end_phase' };
        stats.cpuPicks += 1;
        // Where the computer survivors' shots go: the zombies' aircraft, or their ships.
        const shotAt = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
        if (shotAt && ATTACKS.includes(chosen.type) && !zombieSeats(state).includes(me) && zombieSeats(state).includes(shotAt.owner)) {
          if (shotAt.isAircraft) stats.survivorShotsAir += 1; else stats.survivorShotsShips += 1;
        }
      }
      // 2. The fair view, a person's or the computer's.
      if (namesHidden(chosen, hidden).length) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' picked ' + JSON.stringify(chosen) + ' naming hidden ' + namesHidden(chosen, hidden).join(','));
      const tgt = chosen.targetId ? state.units.find((u) => u.id === chosen.targetId) : null;
      if (tgt && ['attack', 'fire_special', 'fire_torpedo', 'fire_tomahawk', 'ram', 'board'].includes(chosen.type) && (tgt.owner === me || areOwnersAllied(state, me, tgt.owner))) {
        problems.push('turn ' + state.turn + ' P' + me + ' attacks its own side: ' + chosen.type + ' -> P' + tgt.owner + ' ' + tgt.type);
      }
      // Radar on/off is a free switch, not a strike or a move.
      // Free steps, as for any ship that has moved and fired: radar switches, and taking aboard a SEAL Team already on
      // its square (it moves neither unit).
      const usesTurned = /^radar_|^load_seal_team$/.test(chosen.type) ? [] : [chosen.attackerId, chosen.actorId, chosen.unitId, ...(chosen.unitIds || [])].filter((id) => id && turnedNow.has(id));
      // A SEAL Team that went over aboard its ship may still raid from it that turn (SEAL raids aren't held back by a
      // spent ship or SEAL anywhere in the game): an open question for the owner (docs/polish-backlog.md), counted here.
      if (usesTurned.length && chosen.type === 'deploy_seal_team') { stats.turnedSealRaids += 1; usesTurned.length = 0; }
      if (usesTurned.length) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' is offered ' + chosen.type + ' with ' + usesTurned.join(',') + ', which went over to the zombies this turn');
      const diceSeed = Math.floor(rnd() * 1e9);
      const played = runOne(state, chosen, diceSeed);
      if (String(played.offline.error || '').startsWith('threw')) return { error: 'executeCpuAction ' + played.offline.error + ' on ' + chosen.type, picks, problems, stats };
      if (played.offline.error && !['end_phase', 'end_turn'].includes(chosen.type) && !(chosen.type === 'tap' && /blocked/.test(played.offline.error))) problems.push('turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ': offline refuses ' + JSON.stringify(chosen) + ': ' + played.offline.error);
      applied = played.after;
      if (applied && played.sent) picks.push({ state: Object.assign(clone(state), { log: (state.log || []).slice(-12) }), sent: played.sent, seed: diceSeed, view: flagView(applied), action: chosen, person: isPerson, offLog: (applied.log || []).slice((state.log || []).length) });
      if (applied && !['end_phase', 'end_turn'].includes(chosen.type)) isEscortBreak(state, applied, chosen).forEach((b) => problems.push('escort rule broken offline, ' + chosen.type + ': ' + b));
      if (applied) {
        const why = 'turn ' + state.turn + ' P' + me + (isPerson ? '' : ' (computer)') + ' after ' + chosen.type;
        checkZombie(state, applied, chosen, why);
        applied.units.forEach((u) => { const was = state.units.find((x) => x.id === u.id); if (was && was.owner !== u.owner && zombieSeats(applied).includes(u.owner) && u.owner === me) turnedNow.add(u.id); });
        if (applied.winner && !state.winner) { stats.wins += 1; if (isPerson) stats.personWins += 1; if (zombieSeats(applied).includes(applied.winner)) stats.zombieWins += 1; }
      }
      if (applied) {
        applied.units.forEach((u) => {
          const was = state.units.find((x) => x.id === u.id);
          const advance = ['attack', 'move', 'move_convoy'].includes(chosen.type) && (applied.log || []).slice((state.log || []).length).some((l) => /troops took/.test(String(l)));
          if (!advance && was && was.movedThisTurn && !was.transportedByUnitId && !was.dockedOnCarrierId && was.owner === u.owner && was.turnKey === u.turnKey
            && (u.row !== was.row || u.col !== was.col) && !u.transportedByUnitId && !u.dockedOnCarrierId && applied.turn === state.turn && applied.activePlayer === state.activePlayer) {
            problems.push('offline, ' + JSON.stringify(chosen) + ' moved ' + u.id + ' again after its move was used up');
          }
        });
      }
      phaseActions += 1;
      if (isPerson) lastPerson = me;
      if (!applied || JSON.stringify(applied.units) === JSON.stringify(state.units) && applied.phase === state.phase && applied.activePlayer === state.activePlayer && !['end_phase', 'end_turn'].includes(chosen.type)) {
        currentGameState = clone(state); applied = null;
        applyLocalEndTurn();
      }
      if (applied) state = clone(applied);
    }
    return { picks, problems, stats, end: { turn: state.turn, winner: state.winner } };
  } finally {
    showToast = real.showToast; applyLocalResolvedState = real.applyLocalResolvedState; applyGameState = real.applyGameState;
    isLocalMode = real.isLocalMode; ensureSocket = real.ensureSocket; localPlayerNumber = real.localPlayerNumber;
    currentGameState = real.currentGameState; Math.random = real.random; gameSetupSettings = real.gameSetupSettings;
    renderGame = real.renderGame; setReportMessage = real.setReportMessage; localCpuPlayerNumbers = real.cpus;
    localControlledPlayerNumbers = real.controlled; lastLocalSightSeat = real.sight;
  }
})()`), { settings, seed, levels, humans, cpus, seededSource, flagViewSource, STEPS, EVERY, ALL_CPU });

const failures = [];
const totals = { games: 0, picks: 0, personPicks: 0, cpuPicks: 0, wrongTried: 0, handovers: 0, renders: 0, drawnUnits: 0, hiddenChecked: 0, taps: 0, captures: 0, infected: 0, infectedByPeople: 0, returnInfected: 0, zombieHits: 0, wins: 0, personWins: 0, zombieWins: 0, survivorShotsAir: 0, survivorShotsShips: 0, turnedSealRaids: 0, rounds: [], modes: {} };
const describe = (state, a) => {
  const find = (id) => state.units.find((u) => u.id === id);
  const who = find(a.unitId || a.actorId || a.attackerId || (a.unitIds || [])[0]);
  const tgt = a.targetId ? find(a.targetId) : null;
  return `${a.type}${a.unitType ? ` ${a.unitType}` : ''} ${who ? `P${who.owner} ${who.type}@${who.row},${who.col}` : ''}${a.unitIds ? ` x${a.unitIds.length}` : ''}`
    + `${tgt ? ` -> P${tgt.owner} ${tgt.type}(${tgt.hp}hp)@${tgt.row},${tgt.col}` : ''}${a.toRow !== undefined ? ` -> ${a.toRow},${a.toCol}` : ''}${a.tapRow !== undefined ? ` tap ${a.tapRow},${a.tapCol}` : ''}`;
};
for (let g = 0; g < GAMES; g += 1) {
  const objectiveMode = 'zombie';
  const localPlayerCount = pick([2, 3, 3, 4]);
  const seats = Array.from({ length: localPlayerCount }, (_, i) => i + 1);
  // One zombie seat (the lobby's default, the last) or more, never all; seat 1 a survivor or a zombie.
  let zombiePlayers = rand() < 0.5 ? [localPlayerCount] : seats.filter(() => rand() < 0.5);
  if (!zombiePlayers.length || zombiePlayers.length === localPlayerCount) zombiePlayers = [1 + Math.floor(rand() * localPlayerCount)];
  // Seat 1 is always a person (online it is the host); the other seats are people or computers (every seat a
  // person in about a third of the games: pass & play).
  const cpus = ALL_CPU ? seats.filter((p) => p !== 1) : g % 3 === 1 ? [] : seats.filter((p) => p !== 1 && rand() < 0.5);
  const humans = seats.filter((p) => !cpus.includes(p));
  const settings = {
    objectiveMode,
    boardLayoutMode: pick(['random', 'open_ocean', 'strait', 'arctic']),
    weatherMode: ['clear', 'foggy', 'clear', 'stormy'][Math.floor(g / 3) % 4],
    localPlayerCount,
    zombiePlayers,
    seatModes: Object.fromEntries(seats.map((p) => [p, cpus.includes(p) ? 'cpu' : 'host'])),
  };
  const levels = { 1: 1 + Math.floor(rand() * 5), 2: 1 + Math.floor(rand() * 5), 3: 1 + Math.floor(rand() * 5), 4: 1 + Math.floor(rand() * 5) };
  const label = `${settings.weatherMode}/zombie ${zombiePlayers.join("+")}/${settings.boardLayoutMode}/${localPlayerCount}p ${ALL_CPU ? `all computers 1:L${levels[1]}` : `people ${humans.join(",")}`} computers ${cpus.map((p) => `${p}:L${levels[p]}`).join(",")} #${g}`;
  const gameSeed = Math.floor(rand() * 1e9);
  if (process.env.ONLY && Number(process.env.ONLY) !== g) continue;
  if (process.env.VERBOSE) console.log('game', label);
  const roomInfo = await openRoom({ ...settings }, humans, cpus);
  const out = await playGame(settings, gameSeed, levels, humans, cpus);
  totals.games += 1;
  if (out.error) failures.push(`${label}: ${out.error}`);
  (out.problems || []).forEach((p) => failures.push(`${label}: ${p}`));
  ['personPicks', 'cpuPicks', 'handovers', 'renders', 'drawnUnits', 'hiddenChecked', 'taps', 'captures', 'infected', 'infectedByPeople', 'returnInfected', 'zombieHits', 'wins', 'personWins', 'zombieWins', 'survivorShotsAir', 'survivorShotsShips', 'turnedSealRaids'].forEach((k) => { totals[k] += out.stats?.[k] || 0; });
  if (out.end) totals.rounds.push(`${out.end.turn}${out.end.winner ? `:P${out.end.winner}` : ''}`);
  for (const p of out.picks || []) {
    totals.picks += 1;
    const st = p.state;
    const seat = st.activePlayer;
    const where = `${label} turn ${st.turn} P${seat}${p.person ? '' : ' (computer)'}`;
    const owner = roomInfo.owner[seat];
    // 3a. Anyone else in the room sending the same message is refused and changes nothing.
    for (const other of people) {
      if (other === owner || !Object.values(roomInfo.owner).includes(other)) continue;
      totals.wrongTried += 1;
      const wrong = serverTry(roomInfo, st, p.sent, p.seed, other);
      if (!wrong.error || wrong.changed) failures.push(`${where}: online lets another person (${other.id}) send the ${p.person ? "person's" : "computer's"} ${describe(st, p.action)} (${p.sent[0]})`);
    }
    // 3b. The seat's own device, with the same dice: same board.
    const online = serverTry(roomInfo, st, p.sent, p.seed, owner);
    if (online.error) { failures.push(`${where}: online refuses ${describe(st, p.action)} (${p.sent[0]}): ${online.error}`); continue; }
    // Online seat 1's continent Marines wait for the host to place them; a computer seat masses its own: skip, as
    // cpu-fog-game-parity.mjs does.
    if ((p.offLog || []).some((l) => /massed/.test(String(l)))) continue;
    const ov = flagView(online.state);
    const diffs = Object.keys(p.view).filter((k) => JSON.stringify(p.view[k]) !== JSON.stringify(ov[k])).map((k) => {
      if (k !== 'units') return `${k}: offline ${JSON.stringify(p.view[k])} online ${JSON.stringify(ov[k])}`;
      const A = new Set(p.view.units.split(' ')); const B = new Set(ov.units.split(' '));
      return `units: offline only ${[...A].filter((x) => !B.has(x)).slice(0, 4).join(' ')} / online only ${[...B].filter((x) => !A.has(x)).slice(0, 4).join(' ')}`;
    });
    if (diffs.length) {
      failures.push(`${where}: boards differ after ${describe(st, p.action)}: ${diffs.join('; ')}`);
      if (process.env.DEBUG) console.log('DEBUG online', JSON.stringify(online.state.log.slice(-6)), 'offline', JSON.stringify((p.offLog || []).slice(-6)));
    }
  }
}

await browser.close();
server.close();
console.log(`Games ${totals.games}, picks replayed online ${totals.picks} (people ${totals.personPicks}, computers ${totals.cpuPicks}), sent from the wrong device ${totals.wrongTried}, hand-overs between people ${totals.handovers}, fog boards drawn and checked ${totals.renders} (${totals.drawnUnits} units drawn, ${totals.hiddenChecked} hidden enemy units not drawn); turns reached (winner) ${totals.rounds.join(' ')}.`);
console.log(`People's taps ${totals.taps}. Offline: zombie strikes on other fleets checked ${totals.zombieHits}, captures (either side) ${totals.captures}, units gone over to the zombies ${totals.infected} (by people's zombie seats ${totals.infectedByPeople}, by zombie return fire ${totals.returnInfected}), wins ${totals.wins} (by people ${totals.personWins}, by the zombies ${totals.zombieWins}). Computer survivors' shots at the zombies: aircraft ${totals.survivorShotsAir}, ships ${totals.survivorShotsShips}. SEAL raids from a ship that went over that turn: ${totals.turnedSealRaids}.`);
if (pageErrors.length) console.log('Page errors:', [...new Set(pageErrors)].slice(0, 5));
if (failures.length || pageErrors.length) {
  const counts = {};
  failures.forEach((f) => { const k = f.replace(/^.*?#\d+[^:]*: /, '').replace(/@\d+,\d+/g, '').replace(/\(\d+hp\)/g, '').replace(/ x\d+/, '').replace(/-> \d+,\d+/g, '').replace(/turn \d+ /, ''); counts[k] = (counts[k] || 0) + 1; });
  console.log(failures.slice(0, 20).join('\n'));
  console.log('\nBy kind:\n' + Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}  ${k}`).join('\n'));
  console.log(`Zombie people parity check FAILED (${failures.length} problems).`);
  process.exit(1);
}
console.log('Zombie people parity check passed.');
process.exit(0);
