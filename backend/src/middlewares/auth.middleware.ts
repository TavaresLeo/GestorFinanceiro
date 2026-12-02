import type { FastifyReply, FastifyRequest } from 'fastify';
import { getDb } from '../db/connection.js';
import { HttpError } from '../shared/http-error.js';
import { authenticate } from '../modules/auth/services/auth.service.js';

/** Extrai o token de `Authorization: Bearer <token>`. */
export function extractBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;

  const [scheme, value] = header.split(' ');
  if (!value || scheme?.toLowerCase() !== 'bearer') return null;

  const token = value.trim();
  return token.length > 0 ? token : null;
}

/**
 * preHandler aplicado nos plugins de rota.
 * Por padrão permite acesso direto sem PIN (para reativar o bloqueio por PIN,
 * defina REQUIRE_AUTH=true no backend/.env).
 */
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  if (process.env.REQUIRE_AUTH !== 'true') {
    return;
  }

  const token = extractBearerToken(request);
  if (!token) {
    throw HttpError.unauthorized('Sessão ausente ou expirada. Entre com o PIN novamente.');
  }

  request.authSession = authenticate(getDb(), token);
}
