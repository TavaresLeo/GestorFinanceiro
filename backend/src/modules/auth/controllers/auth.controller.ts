import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import { extractBearerToken } from '../../../middlewares/auth.middleware.js';
import { HttpError } from '../../../shared/http-error.js';
import { login, logout } from '../services/auth.service.js';

const loginBodySchema = z.object({
  pin: z.string().trim(),
});

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

type AttemptBucket = {
  count: number;
  resetAt: number;
};

const failedAttemptsByIp = new Map<string, AttemptBucket>();

function checkLoginRateLimit(ip: string, reply: FastifyReply): void {
  const now = Date.now();
  const bucket = failedAttemptsByIp.get(ip);
  if (!bucket) return;

  if (now >= bucket.resetAt) {
    failedAttemptsByIp.delete(ip);
    return;
  }

  if (bucket.count >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    reply.header('Retry-After', String(retryAfterSec));
    throw new HttpError(
      429,
      'too_many_requests',
      `Muitas tentativas inválidas de PIN. Aguarde ${Math.ceil(retryAfterSec / 60)} min para tentar novamente.`,
    );
  }
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  if (failedAttemptsByIp.size > 500) {
    for (const [key, entry] of failedAttemptsByIp.entries()) {
      if (now >= entry.resetAt) failedAttemptsByIp.delete(key);
    }
  }
  const current = failedAttemptsByIp.get(ip);
  if (!current || now >= current.resetAt) {
    failedAttemptsByIp.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    current.count += 1;
  }
}

export async function loginHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const ip = request.ip || 'unknown';
  checkLoginRateLimit(ip, reply);

  const { pin } = loginBodySchema.parse(request.body);
  try {
    const result = login(getDb(), pin, request.headers['user-agent'] ?? null);
    failedAttemptsByIp.delete(ip);
    return reply.status(200).send(result);
  } catch (error) {
    if (error instanceof HttpError && error.statusCode === 401) {
      recordFailedLogin(ip);
    }
    throw error;
  }
}

export async function sessionHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  return reply.status(200).send({ valid: true });
}

export async function logoutHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const token = extractBearerToken(request);
  if (!token) throw HttpError.unauthorized('Sessão ausente.');
  logout(getDb(), token);
  return reply.status(204).send();
}
