import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  newsFeedHandler,
  refreshWeeklyBriefingHandler,
  weeklyBriefingHandler,
} from '../controllers/news.controller.js';

export const newsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/feed', newsFeedHandler);
  app.get('/weekly-briefing', weeklyBriefingHandler);
  app.post('/weekly-briefing/refresh', refreshWeeklyBriefingHandler);
};
