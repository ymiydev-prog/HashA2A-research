import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { config } from '../config.js';
import { logger } from './logger.js';

export type DatabaseInstance = Database.Database;

function initializeSchema(db: DatabaseInstance): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      payer_account_id TEXT,
      paid INTEGER NOT NULL DEFAULT 0,
      content TEXT,
      summary TEXT,
      title TEXT,
      content_type TEXT,
      tx_id TEXT,
      messages TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at);
  `);
}

export function createDatabase(path = config.sqlite.path): DatabaseInstance {
  try {
    mkdirSync(dirname(path), { recursive: true });
  } catch (err) {
    logger.warn({ err, path }, 'Could not create SQLite directory');
  }

  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  initializeSchema(db);
  logger.info({ path }, 'SQLite database initialized');
  return db;
}
