import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import {
  deleteCopilotHistoryHandler,
  getCopilotHistoryHandler,
  postCopilotChatHandler,
} from '../controllers/copilot.controller.js';

export const copilotRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', requireAuth);

  app.get('/history', getCopilotHistoryHandler);
  app.post('/chat', postCopilotChatHandler);
  app.delete('/history', deleteCopilotHistoryHandler);
};
