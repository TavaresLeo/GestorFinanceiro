import crypto from 'node:crypto';
import type { Db } from '../../../db/connection.js';
import { getEnv } from '../../../config/env.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  findSessionByTokenHash,
  insertSession,
  revokeSession,
  touchSession,
} from '../repositories/sessions.repository.js';

export type AuthSession = {
  id: string;
  expiresAt: string;
};

export type LoginResult = {
  token: string;
  expiresAt: string;
  ttlHours: number;
};

const PIN_SALT = 'financas::pin::v1';
const PIN_PATTERN = /^\d{4,6}$/;

function digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value).digest();
}

/**
 * Comparação em tempo constante: o hash iguala os tamanhos, então
 * timingSafeEqual nunca lança por comprimentos diferentes.
 */
function pinMatches(provided: string, expected: string): boolean {
  return crypto.timingSafeEqual(digest(`${PIN_SALT}:${provided}`), digest(`${PIN_SALT}:${expected}`));
}

/** O token em claro só existe no cliente; no banco fica apenas o SHA-256. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function login(db: Db, pin: string, userAgent?: string | null): LoginResult {
  const env = getEnv();

  if (!PIN_PATTERN.test(pin)) {
    throw HttpError.unauthorized('PIN inválido: informe de 4 a 6 dígitos.');
  }
  if (!pinMatches(pin, env.ACCESS_PIN)) {
    throw HttpError.unauthorized('PIN incorreto.');
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  insertSession(db, { tokenHash: hashToken(token), expiresAt, userAgent });

  return { token, expiresAt, ttlHours: env.SESSION_TTL_HOURS };
}

export function authenticate(db: Db, token: string): AuthSession {
  const session = findSessionByTokenHash(db, hashToken(token));

  if (!session || session.revoked_at) {
    throw HttpError.unauthorized('Sessão ausente ou expirada. Entre com o PIN novamente.');
  }
  if (session.expires_at <= new Date().toISOString()) {
    throw HttpError.unauthorized('Sessão expirada. Entre com o PIN novamente.');
  }

  touchSession(db, session.id, new Date().toISOString());
  return { id: session.id, expiresAt: session.expires_at };
}

export function logout(db: Db, token: string): void {
  const session = findSessionByTokenHash(db, hashToken(token));
  if (!session) return;
  revokeSession(db, session.id, new Date().toISOString());
}
