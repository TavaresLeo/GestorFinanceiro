import { buildApp } from './app.js';
import { getEnv } from './config/env.js';
import { closeDb, getDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { consolidatePastDailyExpenses } from './services/daily-expenses.service.js';

async function main(): Promise<void> {
  const env = getEnv();

  const db = getDb();
  const { applied, version } = runMigrations(db);
  if (applied.length > 0) {
    console.log(`[db] Migrações aplicadas: ${applied.join(', ')} (schema v${version})`);
  }

  const catchup = consolidatePastDailyExpenses(db);
  if (catchup.consolidatedCount > 0) {
    console.log(`[daily-expenses] Catch-up automático consolidou ${catchup.consolidatedCount} gasto(s) pendente(s).`);
  }

  const app = buildApp();
  await app.listen({ host: env.HOST, port: env.PORT });

  const rolloverTimer = setInterval(() => {
    try {
      const result = consolidatePastDailyExpenses(getDb());
      if (result.consolidatedCount > 0) {
        app.log.info(
          `[daily-expenses] Virada 00:00 consolidou ${result.consolidatedCount} gasto(s) diário(s).`,
        );
      }
    } catch (error) {
      app.log.error(error, '[daily-expenses] Falha na consolidação automática');
    }
  }, 60_000);

  app.log.info(
    `API pronta em http://localhost:${env.PORT}/api/health — banco: ${env.DATABASE_PATH}`,
  );

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    app.log.info(`Recebido ${signal}, encerrando...`);
    clearInterval(rolloverTimer);
    await app.close();
    closeDb();
    process.exit(0);
  };

  process.once('SIGINT', (signal) => void shutdown(signal));
  process.once('SIGTERM', (signal) => void shutdown(signal));
}

main().catch((error) => {
  console.error('[server] Falha ao iniciar:', error);
  process.exit(1);
});
