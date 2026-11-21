import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  adviseHandler,
  indicatorsHandler,
  latestInsightHandler,
  marketRadarHandler,
  simulateHandler,
} from '../controllers/investments.controller.js';

export const investmentsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/indicators', indicatorsHandler);
  app.get('/market-radar', marketRadarHandler);
  app.post('/simulate', simulateHandler);
  app.post('/advise', adviseHandler);
  app.get('/insights/latest', latestInsightHandler);
};
