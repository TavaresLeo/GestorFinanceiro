import { buildApp } from './app.js';
import { getEnv } from './config/env.js';
import { closeDb, getDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';

async function main(): Promise<void> {
  const env = getEnv();

  const { applied, version } = runMigrations(getDb());
  if (applied.length > 0) {
    console.log(`[db] Migrações aplicadas: ${applied.join(', ')} (schema v${version})`);
  }

  const app = buildApp();
  await app.listen({ host: env.HOST, port: env.PORT });

  app.log.info(
    `API pronta em http://localhost:${env.PORT}/api/health — banco: ${env.DATABASE_PATH}`,
  );

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    app.log.info(`Recebido ${signal}, encerrando...`);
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
