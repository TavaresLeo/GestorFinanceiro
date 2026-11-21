import { closeDb, getDb } from './connection.js';
import { runMigrations } from './migrate.js';

try {
  const db = getDb();
  const { applied, version } = runMigrations(db);

  if (applied.length === 0) {
    console.log(`[db] Banco já atualizado (schema v${version}).`);
  } else {
    console.log(`[db] Migrações aplicadas: ${applied.join(', ')}`);
    console.log(`[db] Schema agora na versão v${version}.`);
  }
} catch (error) {
  console.error('[db] Falha ao migrar:', error);
  process.exitCode = 1;
} finally {
  closeDb();
}
