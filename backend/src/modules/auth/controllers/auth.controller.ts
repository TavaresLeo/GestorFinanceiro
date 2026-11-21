import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import { extractBearerToken } from '../../../middlewares/auth.middleware.js';
import { HttpError } from '../../../shared/http-error.js';
import { login, logout } from '../services/auth.service.js';

const loginBodySchema = z.object({
  pin: z.string().trim(),
});

export async function loginHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { pin } = loginBodySchema.parse(request.body);
  const result = login(getDb(), pin, request.headers['user-agent'] ?? null);
  return reply.status(200).send(result);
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
