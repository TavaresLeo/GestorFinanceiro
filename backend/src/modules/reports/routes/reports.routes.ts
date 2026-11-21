import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  categoriesHandler,
  evolutionHandler,
  monthlyCsvHandler,
  monthlyReportHandler,
} from '../controllers/reports.controller.js';

export const reportsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/monthly', monthlyReportHandler);
  app.get('/monthly/csv', monthlyCsvHandler);
  app.get('/evolution', evolutionHandler);
  app.get('/categories', categoriesHandler);
};
