import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import { loginHandler, logoutHandler, sessionHandler } from '../controllers/auth.controller.js';

export const authRoutes: FastifyPluginAsync = async (app) => {
  // Público: única porta de entrada do app.
  app.post('/login', loginHandler);

  // Privadas
  app.get('/session', { preHandler: requireAuth }, sessionHandler);
  app.post('/logout', { preHandler: requireAuth }, logoutHandler);
};
