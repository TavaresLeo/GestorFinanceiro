import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authService } from '../services/auth.service';
import {
  clearAuthToken,
  getAuthToken,
  isNetworkError,
  setAuthToken,
  setServerOnline,
  setUnauthorizedHandler,
} from '../services/api';
import { hasOfflineCredentials, saveOfflinePinHash, verifyOfflinePin } from '../services/storage';

type AuthStatus = 'checking' | 'locked' | 'unlocked';

type AuthValue = {
  status: AuthStatus;
  canUnlockOffline: boolean;
  login: (pin: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Dono do estado de sessão. O interceptor da camada de API avisa aqui quando
 * recebe 401, e o app volta imediatamente para a tela de PIN.
 * Em falhas de rede, preserva o token e o hash local do PIN para liberar
 * o acesso offline após verificação local.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() =>
    getAuthToken() ? 'checking' : 'locked',
  );
  const [canUnlockOffline, setCanUnlockOffline] = useState<boolean>(() => hasOfflineCredentials());

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCanUnlockOffline(false);
      setStatus('locked');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Token salvo no localStorage: confirma no servidor; se estiver offline, mantém credenciais para desbloqueio local.
  useEffect(() => {
    if (status !== 'checking') return;

    let active = true;
    authService
      .session()
      .then(() => {
        if (!active) return;
        setCanUnlockOffline(hasOfflineCredentials());
        setStatus('unlocked');
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (isNetworkError(error)) {
          setServerOnline(false);
          setCanUnlockOffline(hasOfflineCredentials());
        } else {
          setCanUnlockOffline(false);
        }
        setStatus('locked');
      });

    return () => {
      active = false;
    };
  }, [status]);

  const login = useCallback(async (pin: string) => {
    try {
      const result = await authService.login(pin);
      setAuthToken(result.token, result.expiresAt);
      saveOfflinePinHash(pin);
      setServerOnline(true);
      setCanUnlockOffline(true);
      setStatus('unlocked');
    } catch (error) {
      if (!isNetworkError(error)) {
        throw error;
      }

      setServerOnline(false);
      if (!hasOfflineCredentials()) {
        throw new Error('Servidor offline. Conecte-se ao PC para fazer o primeiro acesso.');
      }
      if (!verifyOfflinePin(pin)) {
        throw new Error('PIN incorreto.');
      }

      setCanUnlockOffline(true);
      setStatus('unlocked');
    }
  }, []);

  const logout = useCallback(async () => {
    let networkFailed = false;
    try {
      await authService.logout();
    } catch (error) {
      if (isNetworkError(error)) {
        networkFailed = true;
      }
    }

    if (!networkFailed) {
      clearAuthToken();
      setCanUnlockOffline(false);
    } else {
      setServerOnline(false);
      setCanUnlockOffline(hasOfflineCredentials());
    }
    setStatus('locked');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ status, canUnlockOffline, login, logout }),
    [status, canUnlockOffline, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return context;
}
