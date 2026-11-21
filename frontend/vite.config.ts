import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const API_TARGET = process.env.API_TARGET ?? 'http://localhost:8000';
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

const apiProxy = {
  '/api': {
    target: API_TARGET,
    changeOrigin: true,
  },
};

/** Injeta lista de `/assets/*` e hash do build no `dist/sw.js` gerado. */
function injectSwPrecache(): Plugin {
  return {
    name: 'financas-sw-precache',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(ROOT_DIR, 'dist');
      const assetsDir = path.join(distDir, 'assets');
      const swPath = path.join(distDir, 'sw.js');
      const indexPath = path.join(distDir, 'index.html');

      if (!fs.existsSync(swPath)) return;

      const assets = fs.existsSync(assetsDir)
        ? fs
            .readdirSync(assetsDir)
            .filter((name) => !name.endsWith('.map'))
            .sort()
            .map((name) => `/assets/${name}`)
        : [];

      const indexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
      const buildHash = createHash('sha256')
        .update(`${assets.join('|')}\n${indexHtml}`)
        .digest('hex')
        .slice(0, 8);

      const originalSw = fs.readFileSync(swPath, 'utf8');
      const updatedSw = originalSw
        .replace('financas-static-__SW_BUILD__', `financas-static-${buildHash}`)
        .replace('/*__PRECACHE_ASSETS__*/[]', JSON.stringify(assets));

      fs.writeFileSync(swPath, updatedSw, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), injectSwPrecache()],
  server: {
    port: 5173,
    // host: true permite abrir o app pelo celular na mesma rede Wi-Fi.
    host: true,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    host: true,
    proxy: apiProxy,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
