import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { loadEnvFile } from 'node:process';
import { resolveProjectPath } from './paths';

type BetterSqliteDatabase = {
  pragma: (sql: string) => void;
  exec: (sql: string) => void;
  prepare: (sql: string) => unknown;
};

type UserRecord = {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
};

type RoomRecord = {
  id: string;
  player1_id: number | null;
  player2_id: number | null;
  player3_id: number | null;
  player4_id: number | null;
  game_state: string;
  status: string;
  winner: number | null;
  created_at: string;
  updated_at: string;
};

type StatementResult = {
  get?: (...args: any[]) => any;
  all?: (...args: any[]) => any[];
  run?: (...args: any[]) => { lastInsertRowid?: number | bigint; changes?: number };
};

type DatabaseLike = BetterSqliteDatabase & {
  prepare: (sql: string) => StatementResult;
};

try {
  loadEnvFile('.env');
} catch {
  // Local development can still rely on shell-provided env vars.
}

const defaultDatabasePath = './data/naval_warfare.db';
const resolvedDatabasePath = process.env.DB_PATH ?? defaultDatabasePath;
const databasePath = path.isAbsolute(resolvedDatabasePath)
  ? resolvedDatabasePath
  : resolveProjectPath(resolvedDatabasePath);
const dataDirectory = path.dirname(databasePath);

mkdirSync(dataDirectory, { recursive: true });

function nowIso(): string {
  return new Date().toISOString();
}

function createInMemoryDb(): DatabaseLike {
  const users: UserRecord[] = [];
  const rooms: RoomRecord[] = [];
  let nextUserId = 1;

  function normalizeSql(sql: string): string {
    return sql.replace(/\s+/g, ' ').trim();
  }

  function prepare(sql: string): StatementResult {
    const normalized = normalizeSql(sql);

    if (normalized === 'SELECT id, username, password_hash FROM users WHERE username = ?') {
      return {
        get: (username: string) => users.find((user) => user.username === username),
      };
    }

    if (normalized === 'INSERT INTO users (username, password_hash) VALUES (?, ?)') {
      return {
        run: (username: string, passwordHash: string) => {
          const user: UserRecord = {
            id: nextUserId,
            username,
            password_hash: passwordHash,
            created_at: nowIso(),
          };
          nextUserId += 1;
          users.push(user);
          return { lastInsertRowid: user.id, changes: 1 };
        },
      };
    }

    if (
      normalized ===
      'SELECT rooms.id, rooms.player1_id, rooms.player2_id, rooms.player3_id, rooms.player4_id, rooms.status, rooms.created_at, player1.username AS player1_username, player2.username AS player2_username, player3.username AS player3_username, player4.username AS player4_username FROM rooms LEFT JOIN users AS player1 ON player1.id = rooms.player1_id LEFT JOIN users AS player2 ON player2.id = rooms.player2_id LEFT JOIN users AS player3 ON player3.id = rooms.player3_id LEFT JOIN users AS player4 ON player4.id = rooms.player4_id WHERE rooms.status = \'waiting\' ORDER BY rooms.created_at ASC'
    ) {
      return {
        all: () =>
          rooms
            .filter((room) => room.status === 'waiting')
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map((room) => ({
              id: room.id,
              player1_id: room.player1_id,
              player2_id: room.player2_id,
              player3_id: room.player3_id,
              player4_id: room.player4_id,
              player1_username: users.find((user) => user.id === room.player1_id)?.username ?? null,
              player2_username: users.find((user) => user.id === room.player2_id)?.username ?? null,
              player3_username: users.find((user) => user.id === room.player3_id)?.username ?? null,
              player4_username: users.find((user) => user.id === room.player4_id)?.username ?? null,
              status: room.status,
              created_at: room.created_at,
            })),
      };
    }

    if (
      normalized ===
      'SELECT rooms.id, rooms.status, rooms.updated_at, player1.username AS player1_username, player2.username AS player2_username, player3.username AS player3_username, player4.username AS player4_username FROM rooms LEFT JOIN users AS player1 ON player1.id = rooms.player1_id LEFT JOIN users AS player2 ON player2.id = rooms.player2_id LEFT JOIN users AS player3 ON player3.id = rooms.player3_id LEFT JOIN users AS player4 ON player4.id = rooms.player4_id WHERE (rooms.player1_id = ? OR rooms.player2_id = ? OR rooms.player3_id = ? OR rooms.player4_id = ?) AND rooms.status IN (\'waiting\', \'active\') ORDER BY rooms.updated_at DESC'
    ) {
      return {
        all: (userIdA: number, userIdB: number, userIdC: number, userIdD: number) =>
          rooms
            .filter(
              (room) =>
                (room.player1_id === userIdA ||
                  room.player2_id === userIdB ||
                  room.player3_id === userIdC ||
                  room.player4_id === userIdD) &&
                (room.status === 'waiting' || room.status === 'active'),
            )
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
            .map((room) => ({
              id: room.id,
              status: room.status,
              updated_at: room.updated_at,
              player1_username: users.find((user) => user.id === room.player1_id)?.username ?? null,
              player2_username: users.find((user) => user.id === room.player2_id)?.username ?? null,
              player3_username: users.find((user) => user.id === room.player3_id)?.username ?? null,
              player4_username: users.find((user) => user.id === room.player4_id)?.username ?? null,
            })),
      };
    }

    if (normalized === 'SELECT id, player1_id, player2_id, player3_id, player4_id, game_state FROM rooms WHERE id = ?') {
      return {
        get: (roomId: string) => {
          const room = rooms.find((candidate) => candidate.id === roomId);
          if (!room) {
            return undefined;
          }

          return {
            id: room.id,
            player1_id: room.player1_id,
            player2_id: room.player2_id,
            player3_id: room.player3_id,
            player4_id: room.player4_id,
            game_state: room.game_state,
          };
        },
      };
    }

    if (normalized === 'SELECT id, status FROM rooms WHERE id = ?') {
      return {
        get: (roomId: string) => {
          const room = rooms.find((candidate) => candidate.id === roomId);
          if (!room) {
            return undefined;
          }

          return {
            id: room.id,
            status: room.status,
          };
        },
      };
    }

    if (
      normalized ===
      'INSERT INTO rooms (id, player1_id, player2_id, player3_id, player4_id, game_state, status, winner) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ) {
      return {
        run: (
          id: string,
          player1Id: number | null,
          player2Id: number | null,
          player3Id: number | null,
          player4Id: number | null,
          gameState: string,
          status: string,
          winner: number | null,
        ) => {
          const timestamp = nowIso();
          rooms.push({
            id,
            player1_id: player1Id,
            player2_id: player2Id,
            player3_id: player3Id,
            player4_id: player4Id,
            game_state: gameState,
            status,
            winner,
            created_at: timestamp,
            updated_at: timestamp,
          });
          return { changes: 1 };
        },
      };
    }

    if (
      normalized ===
      'UPDATE rooms SET player1_id = ?, player2_id = ?, player3_id = ?, player4_id = ?, status = ?, winner = ?, updated_at = datetime(\'now\') WHERE id = ?'
    ) {
      return {
        run: (
          player1Id: number | null,
          player2Id: number | null,
          player3Id: number | null,
          player4Id: number | null,
          status: string,
          winner: number | null,
          roomId: string,
        ) => {
          const room = rooms.find((candidate) => candidate.id === roomId);
          if (!room) {
            return { changes: 0 };
          }

          room.player1_id = player1Id;
          room.player2_id = player2Id;
          room.player3_id = player3Id;
          room.player4_id = player4Id;
          room.status = status;
          room.winner = winner;
          room.updated_at = nowIso();
          return { changes: 1 };
        },
      };
    }

    if (
      normalized ===
      'UPDATE rooms SET player1_id = ?, player2_id = ?, player3_id = ?, player4_id = ?, game_state = ?, status = ?, winner = ?, updated_at = datetime(\'now\') WHERE id = ?'
    ) {
      return {
        run: (
          player1Id: number | null,
          player2Id: number | null,
          player3Id: number | null,
          player4Id: number | null,
          gameState: string,
          status: string,
          winner: number | null,
          roomId: string,
        ) => {
          const room = rooms.find((candidate) => candidate.id === roomId);
          if (!room) {
            return { changes: 0 };
          }

          room.player1_id = player1Id;
          room.player2_id = player2Id;
          room.player3_id = player3Id;
          room.player4_id = player4Id;
          room.game_state = gameState;
          room.status = status;
          room.winner = winner;
          room.updated_at = nowIso();
          return { changes: 1 };
        },
      };
    }

    if (
      normalized ===
      'UPDATE rooms SET game_state = ?, status = ?, winner = ?, updated_at = datetime(\'now\') WHERE id = ?'
    ) {
      return {
        run: (
          gameState: string,
          status: string,
          winner: number | null,
          roomId: string,
        ) => {
          const room = rooms.find((candidate) => candidate.id === roomId);
          if (!room) {
            return { changes: 0 };
          }

          room.game_state = gameState;
          room.status = status;
          room.winner = winner;
          room.updated_at = nowIso();
          return { changes: 1 };
        },
      };
    }

    if (normalized === 'SELECT username FROM users WHERE id = ?') {
      return {
        get: (id: number) => {
          const user = users.find((candidate) => candidate.id === id);
          return user ? { username: user.username } : undefined;
        },
      };
    }

    throw new Error(`Unsupported in-memory SQL statement: ${normalized}`);
  }

  return {
    pragma: () => undefined,
    exec: () => undefined,
    prepare,
  };
}

function createDatabase(): DatabaseLike {
  try {
    const betterSqlite = require('better-sqlite3') as new (file: string) => BetterSqliteDatabase;
    return new betterSqlite(databasePath) as DatabaseLike;
  } catch (error) {
    console.warn(
      'Falling back to in-memory database for local testing because better-sqlite3 could not load.',
      error,
    );
    return createInMemoryDb();
  }
}

export const db = createDatabase();

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function init(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      player1_id INTEGER REFERENCES users(id),
      player2_id INTEGER REFERENCES users(id),
      player3_id INTEGER REFERENCES users(id),
      player4_id INTEGER REFERENCES users(id),
      game_state TEXT NOT NULL,
      status TEXT DEFAULT 'waiting',
      winner INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  try {
    db.exec(`ALTER TABLE rooms ADD COLUMN player3_id INTEGER REFERENCES users(id);`);
  } catch {}
  try {
    db.exec(`ALTER TABLE rooms ADD COLUMN player4_id INTEGER REFERENCES users(id);`);
  } catch {}
}

init();
