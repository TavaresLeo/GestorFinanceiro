import type { FastifyPluginAsync } from 'fastify';
import { isDatabaseReady } from '../db/connection.js';
import { getSchemaVersion } from '../db/migrate.js';
import { getDb } from '../db/connection.js';

/**
 * GET /api/health — usado pelo frontend e por você para confirmar que o
 * servidor e o arquivo SQLite estão de pé.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', async () => {
    const databaseOk = isDatabaseReady();

    return {
      status: databaseOk ? 'ok' : 'degraded',
      database: databaseOk ? 'connected' : 'unreachable',
      schemaVersion: databaseOk ? getSchemaVersion(getDb()) : null,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  });
};
