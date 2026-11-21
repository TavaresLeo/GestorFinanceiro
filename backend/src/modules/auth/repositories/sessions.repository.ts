import { randomUUID } from 'node:crypto';
import type { Db } from '../../../db/connection.js';

export type SessionRow = {
  id: string;
  token_hash: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  user_agent: string | null;
};

export function insertSession(
  db: Db,
  params: { tokenHash: string; expiresAt: string; userAgent?: string | null },
): string {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO sessions (id, token_hash, expires_at, user_agent)
     VALUES (?, ?, ?, ?)`,
  ).run(id, params.tokenHash, params.expiresAt, params.userAgent ?? null);
  return id;
}

export function findSessionByTokenHash(db: Db, tokenHash: string): SessionRow | undefined {
  return db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash) as
    | SessionRow
    | undefined;
}

export function touchSession(db: Db, id: string, now: string): void {
  db.prepare('UPDATE sessions SET last_used_at = ? WHERE id = ?').run(now, id);
}

export function revokeSession(db: Db, id: string, now: string): void {
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(now, id);
}

/** Remove sessões expiradas há mais de 30 dias (higiene do arquivo local). */
export function purgeExpiredSessions(db: Db, before: string): number {
  const info = db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(before);
  return info.changes;
}
