import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { getEnv } from '../config/env.js';

export type Db = Database.Database;

let connection: Db | null = null;

/**
 * Abre (uma única vez) o arquivo SQLite local. O diretório é criado se não
 * existir, para que o primeiro `npm run db:migrate` funcione numa máquina limpa.
 */
export function getDb(): Db {
  if (connection) return connection;

  const { DATABASE_PATH } = getEnv();
  fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });

  const db = new Database(DATABASE_PATH);

  // WAL: leituras não bloqueiam escritas — bom para um app pessoal local.
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 10000');
  db.pragma('synchronous = NORMAL');

  connection = db;
  return db;
}

export function closeDb(): void {
  if (!connection) return;
  connection.close();
  connection = null;
}

/** Usado pelo healthcheck: prova que o arquivo responde a uma query real. */
export function isDatabaseReady(): boolean {
  try {
    getDb().prepare('SELECT 1 AS ok').get();
    return true;
  } catch {
    return false;
  }
}
