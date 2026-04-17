import bcrypt from 'bcrypt';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import {
  applyMove,
  applyResourcePhase,
  cloneGameState,
  getValidMoves,
  mapData,
  resolveAttack,
  resolveSupplyChain,
  unitRules,
} from './gameEngine';
import { db } from './db';
import type { GameState, Island, Unit, UnitType } from './types';

type PlayerNumber = 1 | 2;

type RoomRecord = {
  state: GameState;
  sockets: { 1?: string; 2?: string };
};

type RoomUserRecord = {
  1?: string;
  2?: string;
};

type RoomRow = {
  id: string;
  player1_id: number | null;
  player2_id: number | null;
  game_state: string;
  status: string;
  winner: number | null;
};

const roomMap = new Map<string, RoomRecord>();
const roomUsers = new Map<string, RoomUserRecord>();
const socketToRoom = new Map<string, string>();
const placeholderPassword = bcrypt.hashSync('naval-warfare-placeholder', 10);

const selectRoomStmt = db.prepare(
  'SELECT id, player1_id, player2_id, game_state, status, winner FROM rooms WHERE id = ?',
) as { get: (roomId: string) => RoomRow | undefined };

const insertRoomStmt = db.prepare(`
  INSERT INTO rooms (id, player1_id, player2_id, game_state, status, winner)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const updateRoomPlayersStmt = db.prepare(`
  UPDATE rooms
  SET player1_id = ?, player2_id = ?, status = ?, winner = ?, updated_at = datetime('now')
  WHERE id = ?
`);

const updateRoomStateStmt = db.prepare(`
  UPDATE rooms
  SET game_state = ?, status = ?, winner = ?, updated_at = datetime('now')
  WHERE id = ?
`);

const selectUserByUsernameStmt = db.prepare(
  'SELECT id, username FROM users WHERE username = ?',
) as { get: (username: string) => { id: number; username: string } | undefined };

const selectUsernameByIdStmt = db.prepare(
  'SELECT username FROM users WHERE id = ?',
) as { get: (id: number) => { username: string } | undefined };

const insertUserStmt = db.prepare(
  'INSERT INTO users (username, password_hash) VALUES (?, ?)',
) as { run: (username: string, passwordHash: string) => { lastInsertRowid: number | bigint } };

export function generateRoomId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  while (true) {
    let candidate = '';

    for (let index = 0; index < 6; index += 1) {
      candidate += alphabet[Math.floor(Math.random() * alphabet.length)];
    }

    if (!roomMap.has(candidate) && !selectRoomStmt.get(candidate)) {
      return candidate;
    }
  }
}

function getNextUnitId(state: GameState, owner: PlayerNumber, type: UnitType): string {
  let maxIndex = -1;

  state.units.forEach((unit) => {
    const prefix = `p${owner}-${type}-`;
    if (!unit.id.startsWith(prefix)) {
      return;
    }

    const parsedIndex = Number(unit.id.slice(prefix.length));
    if (Number.isFinite(parsedIndex)) {
      maxIndex = Math.max(maxIndex, parsedIndex);
    }
  });

  return `p${owner}-${type}-${maxIndex + 1}`;
}

function createUnitFromRules(
  state: GameState,
  owner: PlayerNumber,
  type: UnitType,
  row: number,
  col: number,
  hasActed: boolean,
): Unit {
  const rule = unitRules[type];

  if (!rule) {
    throw new Error(`Missing unit rule for "${type}"`);
  }

  return {
    id: getNextUnitId(state, owner, type),
    type,
    owner,
    hp: rule.hp,
    maxHp: rule.hp,
    row,
    col,
    cargo: 0,
    hasActed,
    isAircraft: Boolean(rule.isAircraft),
  };
}

function createInitialGameState(): GameState {
  const units: Unit[] = [];
  const grid = Array.from({ length: mapData.gridSize }, () =>
    Array.from({ length: mapData.gridSize }, () => 0),
  );

  const islands: Island[] = mapData.islands.map((island) => {
    grid[island.row][island.col] = 1;

    return {
      row: island.row,
      col: island.col,
      value: island.value,
      owner: null,
      hasDock: false,
      hasTower: false,
      storedResources: 0,
    };
  });

  const state: GameState = {
    turn: 1,
    activePlayer: 1,
    phase: 'action',
    players: {
      1: { bank: mapData.startingResources },
      2: { bank: mapData.startingResources },
    },
    units,
    islands,
    droppedResources: [],
    grid,
    log: [],
    winner: null,
  };

  const addStartingForce = (
    owner: PlayerNumber,
    entries: Array<{ type: string; row: number; col: number }>,
  ): void => {
    entries.forEach((entry) => {
      const type = entry.type as UnitType;
      state.units.push(createUnitFromRules(state, owner, type, entry.row, entry.col, false));

      if (type === 'carrier') {
        for (let index = 0; index < mapData.carrierStartingPlanes; index += 1) {
          state.units.push(createUnitFromRules(state, owner, 'plane', entry.row, entry.col, false));
        }
      }

      if (type === 'amphibious') {
        for (let index = 0; index < mapData.amphStartingHelicopters; index += 1) {
          state.units.push(
            createUnitFromRules(state, owner, 'helicopter', entry.row, entry.col, false),
          );
        }
      }
    });
  };

  addStartingForce(1, mapData.startingUnits.player1);
  addStartingForce(2, mapData.startingUnits.player2);

  return state;
}

function emitGameError(socket: Socket, message: string): void {
  socket.emit('game_error', { message });
}

function getShipyardForPlayer(player: PlayerNumber): { row: number; col: number } | undefined {
  return mapData.shipyards.find((shipyard) => shipyard.player === player);
}

function getSocketPlayerNumber(room: RoomRecord, socketId: string): PlayerNumber | null {
  if (room.sockets[1] === socketId) {
    return 1;
  }

  if (room.sockets[2] === socketId) {
    return 2;
  }

  return null;
}

function getUnitAttackRange(unit: Unit): number {
  return unitRules[unit.type]?.range ?? 0;
}

function getUnitAttackDice(unit: Unit): number {
  return unitRules[unit.type]?.attackDice ?? 0;
}

function getPlayerLabel(player: PlayerNumber): string {
  return `Player ${player}`;
}

function ensureUser(username: string): number {
  const existingUser = selectUserByUsernameStmt.get(username);
  if (existingUser) {
    return existingUser.id;
  }

  const result = insertUserStmt.run(username, placeholderPassword);
  return typeof result.lastInsertRowid === 'bigint'
    ? Number(result.lastInsertRowid)
    : result.lastInsertRowid;
}

function loadRoomUsersFromRow(row: RoomRow): RoomUserRecord {
  return {
    1: row.player1_id ? selectUsernameByIdStmt.get(row.player1_id)?.username : undefined,
    2: row.player2_id ? selectUsernameByIdStmt.get(row.player2_id)?.username : undefined,
  };
}

function persistRoomPlayers(roomId: string, users: RoomUserRecord, state: GameState): void {
  const player1Id = users[1] ? ensureUser(users[1]) : null;
  const player2Id = users[2] ? ensureUser(users[2]) : null;
  const status = state.winner ? 'finished' : users[2] ? 'active' : 'waiting';

  updateRoomPlayersStmt.run(player1Id, player2Id, status, state.winner, roomId);
}

function persistRoomState(roomId: string, state: GameState): void {
  const users = roomUsers.get(roomId) ?? {};
  const status = state.winner ? 'finished' : users[2] ? 'active' : 'waiting';

  updateRoomStateStmt.run(JSON.stringify(state), status, state.winner, roomId);
}

function loadRoom(roomId: string): { room: RoomRecord; users: RoomUserRecord } | null {
  const existingRoom = roomMap.get(roomId);
  if (existingRoom) {
    return {
      room: existingRoom,
      users: roomUsers.get(roomId) ?? {},
    };
  }

  const row = selectRoomStmt.get(roomId);
  if (!row) {
    return null;
  }

  const room: RoomRecord = {
    state: JSON.parse(row.game_state) as GameState,
    sockets: {},
  };
  const users = loadRoomUsersFromRow(row);

  roomMap.set(roomId, room);
  roomUsers.set(roomId, users);

  return { room, users };
}

function broadcastState(io: SocketIOServer, roomId: string, state: GameState): void {
  io.to(roomId).emit('game_state', { state });
}

function loadRoomForAction(socket: Socket): { roomId: string; room: RoomRecord; player: PlayerNumber } | null {
  const roomId = socketToRoom.get(socket.id);
  if (!roomId) {
    emitGameError(socket, 'Join a room before taking actions.');
    return null;
  }

  const loaded = loadRoom(roomId);
  if (!loaded) {
    emitGameError(socket, 'Room not found.');
    return null;
  }

  const player = getSocketPlayerNumber(loaded.room, socket.id);
  if (!player) {
    emitGameError(socket, 'You are not an active player in this room.');
    return null;
  }

  return { roomId, room: loaded.room, player };
}

function findRoomBySocket(socketId: string): { roomId: string; room: RoomRecord } | null {
  const roomId = socketToRoom.get(socketId);
  if (!roomId) {
    return null;
  }

  const room = roomMap.get(roomId);
  if (!room) {
    return null;
  }

  return { roomId, room };
}

export function attachRoomManager(io: SocketIOServer): void {
  io.on('connection', (socket) => {
    socket.on('join_room', (payload: { roomId?: string; username?: string }) => {
      const username = payload.username?.trim();
      const requestedRoomId = payload.roomId?.trim().toUpperCase();
      const roomId = requestedRoomId && requestedRoomId.length > 0 ? requestedRoomId : generateRoomId();

      if (!username) {
        emitGameError(socket, 'Username is required.');
        return;
      }

      const loaded = loadRoom(roomId);

      if (!loaded) {
        const player1Id = ensureUser(username);
        const state = createInitialGameState();
        const room: RoomRecord = {
          state,
          sockets: { 1: socket.id },
        };
        const users: RoomUserRecord = { 1: username };

        insertRoomStmt.run(roomId, player1Id, null, JSON.stringify(state), 'waiting', null);
        roomMap.set(roomId, room);
        roomUsers.set(roomId, users);
        socketToRoom.set(socket.id, roomId);
        socket.join(roomId);
        socket.emit('room_ready', { playerNumber: 1, roomId });
        return;
      }

      const { room, users } = loaded;
      let playerNumber: PlayerNumber | null = null;

      if (users[1] === username && !room.sockets[1]) {
        playerNumber = 1;
      } else if (users[2] === username && !room.sockets[2]) {
        playerNumber = 2;
      } else if (!users[1]) {
        users[1] = username;
        playerNumber = 1;
      } else if (!users[2]) {
        users[2] = username;
        playerNumber = 2;
      }

      if (!playerNumber) {
        emitGameError(socket, 'Room is full');
        return;
      }

      room.sockets[playerNumber] = socket.id;
      roomUsers.set(roomId, users);
      persistRoomPlayers(roomId, users, room.state);
      socketToRoom.set(socket.id, roomId);
      socket.join(roomId);

      if (room.sockets[1] && room.sockets[2]) {
        io.to(room.sockets[1]).emit('room_ready', { playerNumber: 1, roomId });
        io.to(room.sockets[2]).emit('room_ready', { playerNumber: 2, roomId });
        broadcastState(io, roomId, room.state);
        return;
      }

      socket.emit('room_ready', { playerNumber, roomId });
      socket.emit('game_state', { state: room.state });
    });

    socket.on('move_unit', (payload: { unitId?: string; toRow?: number; toCol?: number }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      const unit = room.state.units.find((candidate) => candidate.id === payload.unitId);
      if (!unit) {
        emitGameError(socket, 'Unit not found.');
        return;
      }

      if (unit.owner !== player) {
        emitGameError(socket, 'You can only move your own units.');
        return;
      }

      if (unit.hasActed) {
        emitGameError(socket, 'That unit has already acted this turn.');
        return;
      }

      if (typeof payload.toRow !== 'number' || typeof payload.toCol !== 'number') {
        emitGameError(socket, 'Move destination is invalid.');
        return;
      }

      const validMoves = getValidMoves(unit, room.state);
      const isValidDestination = validMoves.some(
        ([row, col]) => row === payload.toRow && col === payload.toCol,
      );

      if (!isValidDestination) {
        emitGameError(socket, 'Destination is not a valid move.');
        return;
      }

      const nextState = applyMove(unit, payload.toRow, payload.toCol, room.state);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state);
    });

    socket.on('attack', (payload: { attackerIds?: string[]; targetId?: string }) => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
        return;
      }

      const attackerIds = Array.isArray(payload.attackerIds) ? payload.attackerIds : [];
      const target = room.state.units.find((candidate) => candidate.id === payload.targetId);

      if (attackerIds.length === 0 || !target) {
        emitGameError(socket, 'Attack payload is invalid.');
        return;
      }

      if (target.owner === player) {
        emitGameError(socket, 'You can only attack enemy units.');
        return;
      }

      const attackers = attackerIds
        .map((attackerId) => room.state.units.find((candidate) => candidate.id === attackerId))
        .filter((unit): unit is Unit => Boolean(unit));

      if (attackers.length !== attackerIds.length) {
        emitGameError(socket, 'One or more attackers were not found.');
        return;
      }

      const [origin] = attackers;
      const sameTile = attackers.every((unit) => unit.row === origin.row && unit.col === origin.col);
      const allValidAttackers = attackers.every((unit) => {
        const distance = Math.abs(unit.row - target.row) + Math.abs(unit.col - target.col);

        return (
          unit.owner === player &&
          !unit.hasActed &&
          getUnitAttackDice(unit) > 0 &&
          distance <= getUnitAttackRange(unit)
        );
      });

      if (!sameTile || !allValidAttackers) {
        emitGameError(socket, 'Attackers must belong to you, be ready to act, and be in range.');
        return;
      }

      const nextState = resolveAttack(attackerIds, target.id, room.state);
      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state);
    });

    socket.on(
      'build_unit',
      (payload: { unitType?: string; atRow?: number; atCol?: number }) => {
        const loaded = loadRoomForAction(socket);
        if (!loaded) {
          return;
        }

        const { roomId, room, player } = loaded;
        const shipyard = getShipyardForPlayer(player);
        const unitType = payload.unitType as UnitType | undefined;

        if (room.state.activePlayer !== player) {
          emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
          return;
        }

        if (!shipyard || !unitType || !unitRules[unitType]) {
          emitGameError(socket, 'Unable to build that unit.');
          return;
        }

        if (typeof payload.atRow !== 'number' || typeof payload.atCol !== 'number') {
          emitGameError(socket, 'Build location is invalid.');
          return;
        }

        if (payload.atRow !== shipyard.row || payload.atCol !== shipyard.col) {
          emitGameError(socket, 'Units can only be built at your shipyard.');
          return;
        }

        const cost = unitRules[unitType].cost;
        if (room.state.players[player].bank < cost) {
          emitGameError(socket, 'Not enough resources.');
          return;
        }

        const nextState = cloneGameState(room.state);
        nextState.players[player].bank -= cost;
        nextState.units.push(
          createUnitFromRules(nextState, player, unitType, shipyard.row, shipyard.col, true),
        );
        nextState.log.push(
          `${getPlayerLabel(player)} built ${unitType} at shipyard (${shipyard.row}, ${shipyard.col}).`,
        );

        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state);
      },
    );

    socket.on(
      'build_structure',
      (payload: {
        structureType?: 'dock' | 'tower';
        islandRow?: number;
        islandCol?: number;
      }) => {
        const loaded = loadRoomForAction(socket);
        if (!loaded) {
          return;
        }

        const { roomId, room, player } = loaded;

        if (room.state.activePlayer !== player) {
          emitGameError(socket, `${getPlayerLabel(player)} cannot act right now.`);
          return;
        }

        if (
          typeof payload.islandRow !== 'number' ||
          typeof payload.islandCol !== 'number' ||
          (payload.structureType !== 'dock' && payload.structureType !== 'tower')
        ) {
          emitGameError(socket, 'Structure payload is invalid.');
          return;
        }

        const island = room.state.islands.find(
          (candidate) => candidate.row === payload.islandRow && candidate.col === payload.islandCol,
        );

        if (!island || island.owner !== player) {
          emitGameError(socket, 'You can only build on islands you own.');
          return;
        }

        if (payload.structureType === 'dock' && island.hasDock) {
          emitGameError(socket, 'That island already has a dock.');
          return;
        }

        if (payload.structureType === 'tower' && island.hasTower) {
          emitGameError(socket, 'That island already has a tower.');
          return;
        }

        const cost = payload.structureType === 'dock' ? 2 : 3;
        if (room.state.players[player].bank < cost) {
          emitGameError(socket, 'Not enough resources.');
          return;
        }

        const nextState = cloneGameState(room.state);
        const nextIsland = nextState.islands.find(
          (candidate) => candidate.row === payload.islandRow && candidate.col === payload.islandCol,
        );

        if (!nextIsland) {
          emitGameError(socket, 'Island not found.');
          return;
        }

        nextState.players[player].bank -= cost;

        if (payload.structureType === 'dock') {
          nextIsland.hasDock = true;
        } else {
          nextIsland.hasTower = true;
          nextState.units.push(
            createUnitFromRules(
              nextState,
              player,
              'tower',
              payload.islandRow,
              payload.islandCol,
              true,
            ),
          );
        }

        nextState.log.push(
          `${getPlayerLabel(player)} built ${payload.structureType} on island (${payload.islandRow}, ${payload.islandCol}).`,
        );

        persistRoomState(roomId, nextState);
        room.state = nextState;
        broadcastState(io, roomId, room.state);
      },
    );

    socket.on('end_turn', () => {
      const loaded = loadRoomForAction(socket);
      if (!loaded) {
        return;
      }

      const { roomId, room, player } = loaded;

      if (room.state.activePlayer !== player) {
        emitGameError(socket, `${getPlayerLabel(player)} cannot end this turn.`);
        return;
      }

      const nextPlayer: PlayerNumber = player === 1 ? 2 : 1;
      let nextState = cloneGameState(room.state);

      nextState.units = nextState.units.map((unit) =>
        unit.owner === player
          ? {
              ...unit,
              hasActed: false,
              remainingMove: undefined,
              aircraftActionStage: undefined,
            }
          : unit,
      );
      nextState.activePlayer = nextPlayer;
      nextState.turn = nextPlayer === 1 ? nextState.turn + 1 : nextState.turn;
      nextState.phase = 'action';
      nextState.log.push(`${getPlayerLabel(player)} ended their turn.`);
      nextState = resolveSupplyChain(nextPlayer, nextState);
      nextState = applyResourcePhase(nextState, nextPlayer);

      persistRoomState(roomId, nextState);
      room.state = nextState;
      broadcastState(io, roomId, room.state);
    });

    socket.on('disconnect', () => {
      const located = findRoomBySocket(socket.id);
      if (!located) {
        return;
      }

      const { room, roomId } = located;

      if (room.sockets[1] === socket.id) {
        delete room.sockets[1];
        if (room.sockets[2]) {
          io.to(room.sockets[2]).emit('player_left');
        }
      } else if (room.sockets[2] === socket.id) {
        delete room.sockets[2];
        if (room.sockets[1]) {
          io.to(room.sockets[1]).emit('player_left');
        }
      }

      socketToRoom.delete(socket.id);
      socket.leave(roomId);
    });
  });
}
