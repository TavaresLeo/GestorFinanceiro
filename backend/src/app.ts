import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { ZodError } from 'zod';
import { getEnv } from './config/env.js';
import { HttpError } from './shared/http-error.js';
import { healthRoutes } from './routes/health.routes.js';
import { authRoutes } from './modules/auth/routes/auth.routes.js';
import { cardsRoutes } from './modules/cards/routes/cards.routes.js';
import { transactionsRoutes } from './modules/transactions/routes/transactions.routes.js';
import { reportsRoutes } from './modules/reports/routes/reports.routes.js';
import { budgetsRoutes } from './modules/budgets/routes/budgets.routes.js';
import { investmentsRoutes } from './modules/investments/routes/investments.routes.js';
import { registerFrontend } from './web/frontend.js';

/**
 * Monta a instância do Fastify sem escutar portas (facilita os testes com inject).
 * A API vive em /api; todo o resto é o app React compilado.
 */
export function buildApp(): FastifyInstance {
  const env = getEnv();

  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : env.NODE_ENV === 'test' ? 'silent' : 'debug',
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
          : undefined,
    },
  });

  app.register(cors, {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details ?? null },
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'validation_error',
          message: 'Dados inválidos.',
          details: error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
      });
    }

    if (typeof error.statusCode === 'number' && error.statusCode < 500) {
      return reply.status(error.statusCode).send({
        error: { code: error.code ?? 'bad_request', message: error.message },
      });
    }

    app.log.error(error);
    return reply.status(500).send({
      error: { code: 'internal_error', message: 'Erro interno no servidor.' },
    });
  });

  app.register(healthRoutes, { prefix: '/api' });
  app.register(authRoutes, { prefix: '/api/auth' });
  app.register(cardsRoutes, { prefix: '/api/cards' });
  app.register(transactionsRoutes, { prefix: '/api/transactions' });
  app.register(reportsRoutes, { prefix: '/api/reports' });
  app.register(budgetsRoutes, { prefix: '/api/budgets' });
  app.register(investmentsRoutes, { prefix: '/api/investments' });

  const servesFrontend = registerFrontend(app);

  /**
   * SPA fallback: GET fora de /api que não virou arquivo devolve o index.html
   * (o React resolve a tela). A API continua respondendo 404 em JSON.
   */
  app.setNotFoundHandler((request, reply) => {
    if (servesFrontend && request.method === 'GET' && !request.url.startsWith('/api')) {
      return reply.sendFile('index.html');
    }

    return reply.status(404).send({
      error: {
        code: 'not_found',
        message: `Rota ${request.method} ${request.url} não existe.`,
      },
    });
  });

  return app;
}
