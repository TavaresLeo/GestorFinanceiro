import { api } from './api';
import type { LoginResponse } from '../types/api';

const AUTH_TIMEOUT_MS = 4000;

export const authService = {
  login: (pin: string) => api.post<LoginResponse>('/auth/login', { pin }, AUTH_TIMEOUT_MS),

  session: () => api.get<{ valid: boolean }>('/auth/session', undefined, AUTH_TIMEOUT_MS),

  logout: () => api.post<void>('/auth/logout', undefined, AUTH_TIMEOUT_MS),
};
