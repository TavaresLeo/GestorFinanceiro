/**
 * Backup íntegro do SQLite em uso.
 *
 * Usa a API de backup online do better-sqlite3 (mesmo mecanismo do `.backup`
 * do CLI do SQLite): copia página por página com o banco em WAL e em uso,
 * sem parar o servidor e sem risco de copiar o arquivo no meio de uma escrita.
 *
 * Uso: npm run db:backup
 * Saída: backend/backups/financas-YYYY-MM-DD_HHMMSS.sqlite
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { getEnv } from '../config/env.js';
import { closeDb, getDb } from './connection.js';

function timestamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${day}_${time}`;
}

async function main(): Promise<void> {
  const { DATABASE_PATH } = getEnv();
  if (!fs.existsSync(DATABASE_PATH)) {
    throw new Error(`Banco não encontrado em ${DATABASE_PATH}. Rode "npm run db:migrate".`);
  }

  const backupDir = path.resolve(path.dirname(DATABASE_PATH), '..', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const target = path.join(backupDir, `financas-${timestamp()}.sqlite`);

  await getDb().backup(target);

  // A cópia herda o journal_mode WAL do original. Converter para DELETE
  // checkpointa e deixa UM arquivo autocontido, fácil de guardar/restaurar.
  const copy = new Database(target);
  try {
    copy.pragma('journal_mode = DELETE');

    const integrity = copy.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') {
      throw new Error(`integrity_check retornou "${String(integrity)}"`);
    }

    const size = (fs.statSync(target).size / 1024).toFixed(1);
    console.log(
      `[backup] OK: ${path.relative(process.cwd(), target)} (${size} kB) · integrity_check: ok`,
    );
  } finally {
    copy.close();
  }
}

try {
  await main();
} catch (error) {
  console.error('[backup] Falha ao gerar o backup:', error);
  process.exitCode = 1;
} finally {
  closeDb();
}
