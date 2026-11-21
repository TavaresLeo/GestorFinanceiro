import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  createTransactionHandler,
  deleteTransactionHandler,
  importFixedHandler,
  listTransactionsHandler,
  updateTransactionHandler,
} from '../controllers/transactions.controller.js';

export const transactionsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/', listTransactionsHandler);
  app.post('/', createTransactionHandler);
  app.put('/:id', updateTransactionHandler);
  app.delete('/:id', deleteTransactionHandler);

  // Clonagem idempotente das despesas fixas do mês anterior.
  app.post('/import-fixed', importFixedHandler);
};
