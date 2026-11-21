import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './connection.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export type MigrationResult = {
  applied: string[];
  version: number;
};

function listMigrationFiles(): string[] {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
}

/** Versão atual do schema, guardada no header do arquivo SQLite. */
export function getSchemaVersion(db: Db): number {
  const row = db.pragma('user_version', { simple: true });
  return typeof row === 'number' ? row : Number(row);
}

/**
 * Aplica, em ordem, todas as migrações pendentes.
 * Cada arquivo roda dentro de uma transação: ou entra inteiro, ou nada.
 * O número do arquivo (001, 002...) define a versão do schema.
 */
export function runMigrations(db: Db): MigrationResult {
  const currentVersion = getSchemaVersion(db);
  const files = listMigrationFiles();
  const applied: string[] = [];

  for (const file of files) {
    const version = Number.parseInt(file.slice(0, 3), 10);
    if (Number.isNaN(version)) {
      throw new Error(`Migração com nome inválido (esperado NNN_nome.sql): ${file}`);
    }
    if (version <= currentVersion) continue;

    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const apply = db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${version}`);
    });

    apply();
    applied.push(file);
  }

  return { applied, version: getSchemaVersion(db) };
}
