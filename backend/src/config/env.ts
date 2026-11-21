import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

/**
 * Contrato do ambiente. Falha rápido e com mensagem clara se algo essencial
 * estiver errado (ex.: PIN fora do formato 4–6 dígitos).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Prefixo APP_ evita colisão com variáveis genéricas do sistema (ex.: PORT).
  APP_HOST: z.string().min(1).default('0.0.0.0'),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(8000),
  DATABASE_PATH: z.string().min(1).default('./data/financas.sqlite'),
  ACCESS_PIN: z
    .string()
    .regex(/^\d{4,6}$/, 'ACCESS_PIN deve conter de 4 a 6 dígitos numéricos'),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().max(24 * 365).default(168),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_BASE_URL: z.string().optional().default(''),
  LLM_MODEL: z.string().optional().default('gpt-4o-mini'),
  FII_API_URL: z.string().optional().default(''),
  FII_API_KEY: z.string().optional().default(''),
  BROKER_BUY_URL_TEMPLATE: z.string().optional().default(''),
});

export type AppEnv = {
  NODE_ENV: 'development' | 'test' | 'production';
  HOST: string;
  PORT: number;
  /** Caminho absoluto do arquivo SQLite. */
  DATABASE_PATH: string;
  ACCESS_PIN: string;
  SESSION_TTL_HOURS: number;
  /** Lista de origens permitidas para o navegador/PWA. */
  CORS_ORIGINS: string[];
  LLM_API_KEY: string;
  LLM_BASE_URL: string;
  LLM_MODEL: string;
  FII_API_URL: string;
  FII_API_KEY: string;
  BROKER_BUY_URL_TEMPLATE: string;
};

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    console.error(`[config] Variáveis de ambiente inválidas:\n${details}\n`);
    console.error('[config] Copie backend/.env.example para backend/.env e ajuste os valores.');
    process.exit(1);
  }

  const data = parsed.data;
  cached = {
    NODE_ENV: data.NODE_ENV,
    HOST: data.APP_HOST,
    PORT: data.APP_PORT,
    DATABASE_PATH: path.resolve(process.cwd(), data.DATABASE_PATH),
    ACCESS_PIN: data.ACCESS_PIN,
    SESSION_TTL_HOURS: data.SESSION_TTL_HOURS,
    CORS_ORIGINS: data.CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    LLM_API_KEY: data.LLM_API_KEY.trim(),
    LLM_BASE_URL: data.LLM_BASE_URL.trim().replace(/\/+$/, ''),
    LLM_MODEL: data.LLM_MODEL.trim() || 'gpt-4o-mini',
    FII_API_URL: data.FII_API_URL.trim().replace(/\/+$/, ''),
    FII_API_KEY: data.FII_API_KEY.trim(),
    BROKER_BUY_URL_TEMPLATE: data.BROKER_BUY_URL_TEMPLATE.trim(),
  };

  return cached;
}

export const isProduction = (): boolean => getEnv().NODE_ENV === 'production';
