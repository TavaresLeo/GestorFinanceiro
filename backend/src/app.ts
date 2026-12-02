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
import { newsRoutes } from './modules/news/routes/news.routes.js';
import { copilotRoutes } from './modules/copilot/routes/copilot.routes.js';
import { dailyExpensesRoutes } from './modules/daily-expenses/routes/daily-expenses.routes.js';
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
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'req.body.pin'],
        censor: '[REDACTED]',
      },
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
          : undefined,
    },
  });

  const allowedOrigins = new Set<string>([
    // Origens nativas do Capacitor (Android/iOS)
    'https://localhost',
    'capacitor://localhost',
    // Origens locais de desenvolvimento e produção local
    'http://127.0.0.1:8000',
    'http://localhost:8000',
    // Origens explícitas do .env (CORS_ORIGINS / CORS_ORIGIN)
    ...env.CORS_ORIGINS,
  ]);

  app.register(cors, {
    origin: (origin, callback) => {
      // Permite requisições sem cabeçalho Origin (ex.: curl, healthchecks locais, server-side).
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.has(normalized)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
    exposedHeaders: ['X-Financas-Cache', 'X-Idempotency-Replayed'],
    credentials: true,
    maxAge: 86400,
  });

  // Cabeçalhos HTTP de segurança (compatível com PWA e fontes locais/Google Fonts).
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    reply.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    );
    return payload;
  });

  // Guarda de idempotência (24h) para sincronização offline-first sem duplicação.
  const idempotencyStore = new Map<string, { statusCode: number; payload: string; expiresAt: number }>();
  const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

  app.addHook('preHandler', async (request, reply) => {
    if (request.method !== 'POST') return;
    const rawKey = request.headers['x-idempotency-key'];
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key || key.length > 128) return;

    const cacheKey = `${request.url}::${key}`;
    const existing = idempotencyStore.get(cacheKey);
    if (existing && Date.now() < existing.expiresAt) {
      return reply
        .status(existing.statusCode)
        .header('Content-Type', 'application/json; charset=utf-8')
        .header('X-Idempotency-Replayed', 'true')
        .send(existing.payload);
    }
  });

  app.addHook('onSend', async (request, reply, payload) => {
    if (request.method !== 'POST' || reply.statusCode < 200 || reply.statusCode >= 300) {
      return payload;
    }
    const rawKey = request.headers['x-idempotency-key'];
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!key || key.length > 128 || typeof payload !== 'string') return payload;

    const now = Date.now();
    if (idempotencyStore.size > 1000) {
      for (const [k, v] of idempotencyStore.entries()) {
        if (now >= v.expiresAt) idempotencyStore.delete(k);
      }
    }
    idempotencyStore.set(`${request.url}::${key}`, {
      statusCode: reply.statusCode,
      payload,
      expiresAt: now + IDEMPOTENCY_TTL_MS,
    });
    return payload;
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
  app.register(newsRoutes, { prefix: '/api/news' });
  app.register(copilotRoutes, { prefix: '/api/copilot' });
  app.register(dailyExpensesRoutes, { prefix: '/api/daily-expenses' });

  const servesFrontend = registerFrontend(app);

  /**
   * SPA fallback: GET fora de /api que não virou arquivo devolve o index.html
   * (o React resolve a tela). A API continua respondendo 404 em JSON.
   */
  app.setNotFoundHandler((request, reply) => {
    if (
      servesFrontend &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !request.url.startsWith('/api')
    ) {
      return reply.code(200).sendFile('index.html');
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
