import type { AuthSession } from '../modules/auth/services/auth.service.js';

declare module 'fastify' {
  interface FastifyRequest {
    authSession?: AuthSession;
  }
}
