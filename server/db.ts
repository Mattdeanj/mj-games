import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnvFile } from 'node:process';
import Database from 'better-sqlite3';

try {
  loadEnvFile('.env');
} catch {
  // Local development can still rely on shell-provided env vars.
}

const defaultDatabasePath = './data/naval_warfare.db';
const resolvedDatabasePath = process.env.DB_PATH ?? defaultDatabasePath;
const databasePath = join(__dirname, '..', resolvedDatabasePath);
const dataDirectory = join(databasePath, '..');

mkdirSync(dataDirectory, { recursive: true });

export const db = new Database(databasePath);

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
      game_state TEXT NOT NULL,
      status TEXT DEFAULT 'waiting',
      winner INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

init();
