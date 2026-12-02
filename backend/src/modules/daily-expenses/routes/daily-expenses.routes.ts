import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  consolidateDailyExpensesHandler,
  createDailyExpenseHandler,
  deleteDailyExpenseHandler,
  listTodayDailyExpensesHandler,
  toggleDailyExpenseHandler,
} from '../controllers/daily-expenses.controller.js';

export const dailyExpensesRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/today', listTodayDailyExpensesHandler);
  app.post('/', createDailyExpenseHandler);
  app.patch('/:id/toggle', toggleDailyExpenseHandler);
  app.delete('/:id', deleteDailyExpenseHandler);
  app.post('/consolidate', consolidateDailyExpensesHandler);
};
