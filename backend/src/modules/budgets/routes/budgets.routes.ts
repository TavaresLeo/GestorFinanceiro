import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  budgetCategoriesHandler,
  deleteBudgetHandler,
  listBudgetsHandler,
  upsertBudgetHandler,
} from '../controllers/budgets.controller.js';

export const budgetsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/', listBudgetsHandler);
  // Antes de /:id para o literal nunca ser lido como id.
  app.get('/categories', budgetCategoriesHandler);
  app.put('/', upsertBudgetHandler);
  app.delete('/:id', deleteBudgetHandler);
};
