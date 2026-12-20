import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attachRoomManager, getRoomRecordForTests } from '../roomManager';
import { worldMapRules as typedWorldMapRules, getValidMoves } from '../gameEngine';

const worldMapRules: any = typedWorldMapRules;
type Handler = (...args: any[]) => void;

function createFakeIo() {
  let onConnection: Handler = () => {};
  const sockets = new Map<string, any>();
  const io: any = {
    on: (event: string, handler: Handler) => { if (event === 'connection') onConnection = handler; },
    rooms: new Set<string>(),
    to: (target: string) => ({ emit: () => { if (!sockets.has(target)) io.rooms.add(target); } }),
    sockets: { sockets },
  };
  const connect = (id: string, userId: number, username: string) => {
    const handlers = new Map<string, Handler>();
    const emitted: Array<[string, any]> = [];
    const socket: any = {
      id, userId, username, data: {}, handshake: { auth: {} },
      on: (event: string, handler: Handler) => handlers.set(event, handler),
      emit: (event: string, payload: any) => emitted.push([event, payload]),
      join: () => {}, leave: () => {}, io,
    };
    sockets.set(id, socket);
    onConnection(socket);
    const send = (event: string, payload?: any) => handlers.get(event)?.(payload);
    return { send, emitted, errors: () => emitted.filter(([e]) => e === 'game_error').map(([, p]) => p.message) };
  };
  return { io, connect };
}

// World map armies have no stacking limit on land (offline lets the computer march a whole army as
// one move). Online refused any march of more than 3 troops with the ships' convoy cap, so the
// computer's big marches stalled its turn (tests/e2e/world-cpu-parity.mjs). Ships keep the cap.
describe('online world map armies march as one', () => {
  const { io, connect } = createFakeIo();
  attachRoomManager(io);
  const client = connect('s1', 9131, 'army-tester');
  client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'world_map', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'cpu' } } });
  const roomId = String(Array.from(io.rooms)[0] || '');
  const room = (): any => getRoomRecordForTests(roomId)!;
  const troop = (id: string, owner: number, cell: any) => ({
    id, type: 'marine', owner, row: cell.row, col: cell.col, hp: 1, maxHp: 1, hasActed: false, movedThisTurn: false, attackedThisTurn: false,
  });

  it('five troops cross a border together (one stays home)', () => {
    const state: any = room().state;
    state.activePlayer = 1; state.phase = 'action'; state.winner = null;
    state.units = state.units.filter((unit: any) => !worldMapRules.isFootTroop(unit));
    const alaska = state.islands.find((entry: any) => entry.territoryId === 'alaska');
    const northwest = state.islands.find((entry: any) => entry.territoryId === 'northwest');
    alaska.owner = 1; northwest.owner = 1;
    const ids = ['m1', 'm2', 'm3', 'm4', 'm5'];
    // An Alaska square from which the army can step into Northwest.
    let to: any = null;
    for (const from of alaska.cells) {
      const group = ids.map((id) => troop(id, 1, from));
      const stays = troop('m0', 1, from); // the territory left behind keeps one troop
      const step = getValidMoves(group as any, { ...state, units: state.units.concat(group, [stays]) })
        .find(([r, c]) => worldMapRules.getTerritoryAt(state, r, c) === 'northwest');
      if (step) { state.units.push(...group, stays); to = { row: step[0], col: step[1] }; break; }
    }
    assert.ok(to, 'no Alaska square borders Northwest');
    client.emitted.length = 0;
    client.send('move_unit', { unitIds: ids, toRow: to.row, toCol: to.col });
    assert.deepEqual(client.errors(), []);
    const moved = room().state.units.filter((unit: any) => ids.includes(unit.id));
    assert.ok(moved.every((unit: any) => worldMapRules.getTerritoryAt(room().state, unit.row, unit.col) === 'northwest'));
  });

  // Flag games: troops in a territory stand on one square, so the troop carrying the flag is always in
  // the army. Offline the army marches with it and the flag goes along; online refused the march.
  it('an army with its flag carrier marches as one, flag and all', () => {
    const state: any = room().state;
    state.activePlayer = 1; state.phase = 'action'; state.winner = null; state.objectiveMode = 'smear_engineer';
    state.units = state.units.filter((unit: any) => !worldMapRules.isFootTroop(unit));
    const alaska = state.islands.find((entry: any) => entry.territoryId === 'alaska');
    const northwest = state.islands.find((entry: any) => entry.territoryId === 'northwest');
    alaska.owner = 1; northwest.owner = 1;
    const ids = ['f1', 'f2', 'f3'];
    let to: any = null;
    for (const from of alaska.cells) {
      const group = ids.map((id) => troop(id, 1, from));
      (group[0] as any).carryingFlagOwner = 'engineer';
      const stays = troop('f0', 1, from);
      const step = getValidMoves(group as any, { ...state, units: state.units.concat(group, [stays]) })
        .find(([r, c]) => worldMapRules.getTerritoryAt(state, r, c) === 'northwest');
      if (step) {
        state.units.push(...group, stays);
        state.flags = [{ owner: 'engineer', homeRow: 0, homeCol: 0, row: from.row, col: from.col, carriedByUnitId: 'f1' }];
        to = { row: step[0], col: step[1] };
        break;
      }
    }
    assert.ok(to, 'no Alaska square borders Northwest');
    client.emitted.length = 0;
    client.send('move_unit', { unitIds: ids, toRow: to.row, toCol: to.col });
    assert.deepEqual(client.errors(), []);
    const carrier = room().state.units.find((unit: any) => unit.id === 'f1');
    assert.equal(worldMapRules.getTerritoryAt(room().state, carrier.row, carrier.col), 'northwest');
    const flag = room().state.flags[0];
    assert.deepEqual([flag.row, flag.col], [carrier.row, carrier.col], 'the flag went with its troop');
  });
});
