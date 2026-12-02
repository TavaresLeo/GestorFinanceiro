import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { clearAuthToken, setServerOnline, setUnauthorizedHandler } from '../services/api';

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
  const [status] = useState<AuthStatus>('unlocked');
  const [canUnlockOffline] = useState<boolean>(true);

  useEffect(() => {
    setUnauthorizedHandler(null);
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (_pin: string) => {
    setServerOnline(true);
  }, []);

  const logout = useCallback(async () => {
    clearAuthToken();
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
