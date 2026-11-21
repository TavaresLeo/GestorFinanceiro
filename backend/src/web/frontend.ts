import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';

/**
 * Serve o frontend compilado na mesma porta da API.
 * Dois níveis acima deste arquivo está a raiz do monorepo, tanto em
 * backend/src/web (tsx) quanto em backend/dist/web (compilado).
 */
const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../frontend/dist');

const INDEX_FILE = 'index.html';
const ASSETS_DIR = `${path.sep}assets${path.sep}`;

/** Assets carregam hash no nome; todo o resto precisa revalidar a cada deploy. */
function cacheControlFor(filePath: string): string {
  return filePath.includes(ASSETS_DIR) ? 'public, max-age=31536000, immutable' : 'no-cache';
}

/** Registra os estáticos e informa se há build para o SPA fallback usar. */
export function registerFrontend(app: FastifyInstance): boolean {
  if (!fs.existsSync(path.join(WEB_ROOT, INDEX_FILE))) {
    app.log.warn(
      `Frontend não encontrado em ${WEB_ROOT}. Rode "npm run build" para servir o app nesta porta.`,
    );
    return false;
  }

  app.register(fastifyStatic, {
    root: WEB_ROOT,
    setHeaders(res, filePath) {
      res.setHeader('Cache-Control', cacheControlFor(filePath));
    },
  });

  return true;
}
