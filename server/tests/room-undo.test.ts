import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { attachRoomManager, getRoomRecordForTests } from '../roomManager';
import { worldMapRules as typedWorldMapRules } from '../gameEngine';

const worldMapRules: any = typedWorldMapRules;

type Handler = (...args: any[]) => void;

/** A stand-in socket.io server: enough of it to drive the room handlers in-process. */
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
      join: () => {}, leave: () => {},
      io,
    };
    sockets.set(id, socket);
    onConnection(socket);
    const send = (event: string, payload?: any) => handlers.get(event)?.(payload);
    return { socket, send, emitted, errors: () => emitted.filter(([e]) => e === 'game_error').map(([, p]) => p.message) };
  };
  return { io, connect };
}

describe('online undo for placement, regroup and batch moves', () => {
  const { io, connect } = createFakeIo();
  attachRoomManager(io);
  const client = connect('s1', 9001, 'undo-tester');
  client.send('join_room', { roomId: '', settings: { boardLayoutMode: 'world_map', objectiveMode: 'carrier_elimination', cpuDifficulty: 'easy', seatModes: { 1: 'host', 2: 'cpu' } } });
  const roomId = String(Array.from(io.rooms)[0] || '');
  const room = (): any => getRoomRecordForTests(roomId)!;

  it('created the room', () => {
    assert.ok(room(), `room exists (errors: ${client.errors().join('; ')}; events: ${client.emitted.map(([e]) => e).join(',')})`);
    assert.ok(room().state.islands.some((island: any) => island.territoryId));
  });

  const setUp = (phase: 'action' | 'build', reinforcements = 0) => {
    const state: any = room().state;
    state.activePlayer = 1;
    state.phase = phase;
    state.players[1].reinforcements = reinforcements;
    const put = (territoryId: string, count: number) => {
      const island = state.islands.find((entry: any) => entry.territoryId === territoryId);
      island.owner = 1;
      const cell = island.cells[0];
      for (let index = 0; index < count; index += 1) {
        state.units.push({ id: `t-${territoryId}-${index}-${Math.random()}`, type: 'marine', owner: 1, row: cell.row, col: cell.col, hp: 1, maxHp: 1, hasActed: false, movedThisTurn: false, attackedThisTurn: false });
      }
    };
    state.units = state.units.filter((unit: any) => !worldMapRules.isFootTroop(unit) || unit.owner !== 1 || unit.transportedByUnitId);
    put('alaska', 5);
    put('alberta', 1);
    put('northwest', 1);
    room().undoMoveState = null;
    room().undoMovePlayer = null;
  };
  const troopsIn = (territoryId: string) => room().state.units.filter((unit: any) => unit.owner === 1 && worldMapRules.isFootTroop(unit) && !unit.transportedByUnitId
    && worldMapRules.getTerritoryAt(room().state, unit.row, unit.col) === territoryId).length;

  it('undoes a Marine placement', () => {
    setUp('build', 3);
    const cell = room().state.islands.find((entry: any) => entry.territoryId === 'alberta')!.cells[0];
    client.send('place_reinforcement', { row: cell.row, col: cell.col, count: 2 });
    assert.deepEqual(client.errors(), []);
    assert.equal(troopsIn('alberta'), 3);
    assert.equal(room().state.players[1].reinforcements, 1);
    client.send('undo_last_move');
    assert.deepEqual(client.errors(), []);
    assert.equal(troopsIn('alberta'), 1);
    assert.equal(room().state.players[1].reinforcements, 3);
  });

  it('undoes a regroup, and the regroup is available again', () => {
    setUp('build');
    const group = room().state.units.filter((unit: any) => unit.owner === 1 && worldMapRules.getTerritoryAt(room().state, unit.row, unit.col) === 'alaska').slice(0, 4);
    const cells = (worldMapRules as any).getFortifyCells(group, room().state, (_s: any, a: any, b: any) => a === b)
      .filter((cell: any) => worldMapRules.getTerritoryAt(room().state, cell.row, cell.col) === 'alberta');
    const w: any = worldMapRules;
    assert.ok(cells.length, `Alberta is a regroup target: phase=${room().state.phase} group=${w.isTerritoryGroup(group, room().state)} can=${w.canFortifyThisTurn(room().state, 1)} n=${group.length} all=${w.getFortifyCells(group, room().state, (_s: any, a: any, b: any) => a === b).length} albertaOwner=${room().state.islands.filter((i: any) => i.territoryId === 'alberta').map((i: any) => i.owner)} alaskaOwners=${room().state.islands.filter((i: any) => i.territoryId === 'alaska').map((i: any) => i.owner)} from=${w.getTerritoryAt(room().state, group[0].row, group[0].col)}`);
    client.send('fortify', { unitIds: group.map((unit: any) => unit.id), row: cells[0].row, col: cells[0].col });
    assert.deepEqual(client.errors(), []);
    assert.equal(troopsIn('alberta'), 5);
    client.send('undo_last_move');
    assert.equal(troopsIn('alberta'), 1);
    assert.equal(troopsIn('alaska'), 5);
    assert.ok((worldMapRules as any).canFortifyThisTurn(room().state, 1));
  });

  it('undoes a batch of moves as one step', () => {
    setUp('action');
    const movers = room().state.units.filter((unit: any) => unit.owner === 1 && worldMapRules.getTerritoryAt(room().state, unit.row, unit.col) === 'alaska').slice(0, 2);
    const target = room().state.islands.find((entry: any) => entry.territoryId === 'northwest')!.cells[0];
    client.send('move_unit', { unitId: movers[0].id, toRow: target.row, toCol: target.col });
    client.send('move_unit', { unitId: movers[1].id, toRow: target.row, toCol: target.col, keepUndo: true });
    assert.deepEqual(client.errors(), []);
    assert.equal(troopsIn('northwest'), 3);
    client.send('undo_last_move');
    assert.equal(troopsIn('northwest'), 1);
    assert.equal(troopsIn('alaska'), 5);
  });

  it('without keepUndo, undo takes back only the last move', () => {
    setUp('action');
    const movers = room().state.units.filter((unit: any) => unit.owner === 1 && worldMapRules.getTerritoryAt(room().state, unit.row, unit.col) === 'alaska').slice(0, 2);
    const target = room().state.islands.find((entry: any) => entry.territoryId === 'northwest')!.cells[0];
    client.send('move_unit', { unitId: movers[0].id, toRow: target.row, toCol: target.col });
    client.send('move_unit', { unitId: movers[1].id, toRow: target.row, toCol: target.col });
    client.send('undo_last_move');
    assert.equal(troopsIn('northwest'), 2);
  });

  it("a computer's move (sent by the host's device) can't be taken back, as offline", () => {
    setUp('action');
    const state: any = room().state;
    ['alaska', 'northwest'].forEach((id) => {
      state.islands.filter((entry: any) => entry.territoryId === id).forEach((island: any) => { island.owner = 2; });
      state.units.forEach((unit: any) => { if (unit.owner === 1 && worldMapRules.getTerritoryAt(state, unit.row, unit.col) === id) unit.owner = 2; });
    });
    state.activePlayer = 2;
    const movers = state.units.filter((unit: any) => unit.owner === 2 && worldMapRules.getTerritoryAt(state, unit.row, unit.col) === 'alaska');
    const target = state.islands.find((entry: any) => entry.territoryId === 'northwest')!.cells[0];
    client.emitted.length = 0;
    client.send('move_unit', { unitId: movers[0].id, toRow: target.row, toCol: target.col });
    assert.deepEqual(client.errors(), []);
    assert.equal(room().undoMoveState, null);
    const before = JSON.stringify(room().state);
    client.send('undo_last_move');
    assert.deepEqual(client.errors(), ['No move is available to undo.']);
    assert.equal(JSON.stringify(room().state), before);
  });
});
