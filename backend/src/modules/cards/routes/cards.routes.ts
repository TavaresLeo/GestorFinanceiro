import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  confirmImportHandler,
  createCardHandler,
  createPurchaseHandler,
  deleteCardHandler,
  deletePurchaseHandler,
  getCardHandler,
  listCardsHandler,
  previewImportHandler,
  statementHandler,
  updateCardHandler,
  updateInstallmentHandler,
} from '../controllers/cards.controller.js';

export const cardsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/', listCardsHandler);
  app.post('/', createCardHandler);
  app.get('/:id', getCardHandler);
  app.put('/:id', updateCardHandler);
  app.delete('/:id', deleteCardHandler);

  // Fatura: sempre de um único cartão em um único mês.
  app.get('/:id/statement', statementHandler);

  app.post('/:id/purchases', createPurchaseHandler);

  // Importação de fatura CSV: pré-visualiza e depois confirma em transação.
  app.post('/:id/import/preview', previewImportHandler);
  app.post('/:id/import/confirm', confirmImportHandler);
  app.delete('/:id/purchases/:purchaseId', deletePurchaseHandler);
  app.patch(
    '/:id/purchases/:purchaseId/installments/:installmentId',
    updateInstallmentHandler,
  );
};
