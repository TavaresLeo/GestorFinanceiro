/**
 * Camada única de acesso à API.
 *
 * - Injeta automaticamente `Authorization: Bearer <token>` a partir do
 *   token guardado no localStorage.
 * - Em qualquer 401 (sessão revogada/expirada), limpa sessão e PIN offline e
 *   dispara o handler registrado pela autenticação, devolvendo o app ao PIN.
 * - Rastreia o status de conectividade com o servidor (timeout / `X-Financas-Cache: HIT`).
 */

import { clearStoredSession, getStoredToken, setStoredToken } from './storage';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const API_BASE = RAW_API_BASE
  ? RAW_API_BASE.endsWith('/api')
    ? RAW_API_BASE
    : `${RAW_API_BASE}/api`
  : '/api';
const DEFAULT_TIMEOUT_MS = 8000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, message: string, code = 'error', details: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let authToken: string | null = getStoredToken();
let unauthorizedHandler: (() => void) | null = null;
let serverOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
const serverOnlineListeners = new Set<(online: boolean) => void>();

export function isServerOnline(): boolean {
  return serverOnline;
}

export function setServerOnline(online: boolean): void {
  if (serverOnline === online) return;
  serverOnline = online;
  serverOnlineListeners.forEach((listener) => listener(online));
}

export function subscribeServerOnline(listener: (online: boolean) => void): () => void {
  serverOnlineListeners.add(listener);
  return () => {
    serverOnlineListeners.delete(listener);
  };
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return false;
  if (error instanceof TypeError) return true;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'NetworkError')) {
    return true;
  }
  return false;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setAuthToken(token: string | null, expiresAt?: string | null): void {
  authToken = token;
  if (token) {
    setStoredToken(token, expiresAt);
  } else {
    clearStoredSession();
  }
}

export function clearAuthToken(): void {
  authToken = null;
  clearStoredSession();
}

/** Registra o que fazer quando o backend responder 401. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function readErrorMessage(response: Response): Promise<{ message: string; code: string; details: unknown }> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string; code?: string; details?: unknown };
    };
    return {
      message: body.error?.message ?? `Erro ${response.status}`,
      code: body.error?.code ?? 'error',
      details: body.error?.details ?? null,
    };
  } catch {
    return { message: `Erro ${response.status}`, code: 'error', details: null };
  }
}

type RequestOptions = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
};

async function request<T>(path: string, options: RequestOptions): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method,
      headers,
      signal: controller.signal,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (caught) {
    if (options.signal?.aborted && !timedOut) {
      throw caught;
    }
    setServerOnline(false);
    if (timedOut) {
      throw new DOMException('Tempo limite de conexão esgotado.', 'AbortError');
    }
    throw caught;
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (response.headers.get('X-Financas-Cache') === 'HIT') {
    setServerOnline(false);
  } else {
    setServerOnline(true);
  }

  if (!response.ok) {
    const { message, code, details } = await readErrorMessage(response);

    // O login é a única rota em que 401 significa "PIN errado", não sessão perdida.
    if (response.status === 401 && path !== '/auth/login') {
      clearAuthToken();
      unauthorizedHandler?.();
    }

    throw new ApiError(response.status, message, code, details);
  }

  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal, timeoutMs?: number) =>
    request<T>(path, { method: 'GET', signal, timeoutMs }),

  post: <T>(path: string, body?: unknown, timeoutMs?: number, headers?: Record<string, string>) =>
    request<T>(path, { method: 'POST', body, timeoutMs, headers }),

  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),

  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),

  /** Download autenticado (o token precisa ir no header, não em um <a href>). */
  async blob(path: string): Promise<Blob> {
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, { headers });
    } catch (caught) {
      setServerOnline(false);
      throw caught;
    }

    setServerOnline(true);

    if (!response.ok) {
      const { message, code, details } = await readErrorMessage(response);
      if (response.status === 401) {
        clearAuthToken();
        unauthorizedHandler?.();
      }
      throw new ApiError(response.status, message, code, details);
    }
    return response.blob();
  },
};

/** Mensagem amigável para qualquer erro capturado na UI. */
export function errorMessage(error: unknown): string {
  if (isNetworkError(error)) return 'Sem conexão com o servidor.';
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Algo deu errado. Tente novamente.';
}
