import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/api';
import { subscribeSyncCompleted } from './useOfflineSync';

type ResourceState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

/**
 * Carrega um recurso da API com cancelamento automático (AbortSignal) e um
 * `reload()` para disparar depois de criar/editar/excluir ou sincronizar offline.
 */
export function useApiResource<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  deps: ReadonlyArray<unknown>,
) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [version, setVersion] = useState(0);
  const [state, setState] = useState<ResourceState<T>>({
    data: null,
    loading: true,
    error: null,
  });

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => subscribeSyncCompleted(reload), [reload]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setState((current) => ({ ...current, loading: true, error: null }));

    loaderRef
      .current(controller.signal)
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return;
        // 401 já é tratado pelo interceptor (volta para o PIN).
        if (error instanceof ApiError && error.status === 401) {
          setState((current) => ({ ...current, loading: false }));
          return;
        }
        setState((current) => ({
          ...current,
          loading: false,
          error: error instanceof Error ? error.message : 'Falha ao carregar.',
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  return { ...state, reload };
}
