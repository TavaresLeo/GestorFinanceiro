import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import {
  ApiError,
  api,
  isNetworkError,
  isServerOnline,
  setServerOnline,
  subscribeServerOnline,
} from '../services/api';
import {
  listOutbox,
  removeOutbox,
  subscribeOutbox,
  type OutboxItem,
} from '../services/offline-queue';

type OfflineSyncValue = {
  pendingItems: OutboxItem[];
  pendingCount: number;
  serverOnline: boolean;
  isSyncing: boolean;
  syncNow: (manual?: boolean) => Promise<void>;
};

const OfflineSyncContext = createContext<OfflineSyncValue | null>(null);
const syncCompletedListeners = new Set<() => void>();

export function subscribeSyncCompleted(listener: () => void): () => void {
  syncCompletedListeners.add(listener);
  return () => {
    syncCompletedListeners.delete(listener);
  };
}

function notifySyncCompleted(): void {
  syncCompletedListeners.forEach((listener) => listener());
}

/** Motor de sincronização sequencial da fila `outbox` com gatilhos automáticos e manual. */
export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const { show } = useToast();

  const [pendingItems, setPendingItems] = useState<OutboxItem[]>([]);
  const [serverOnline, setServerOnlineState] = useState<boolean>(() => isServerOnline());
  const [isSyncing, setIsSyncing] = useState(false);

  const syncingRef = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  const pendingCountRef = useRef(pendingItems.length);
  pendingCountRef.current = pendingItems.length;

  const refreshOutbox = useCallback(async () => {
    try {
      const items = await listOutbox();
      setPendingItems(items);
    } catch {
      // IndexedDB indisponível.
    }
  }, []);

  useEffect(() => {
    void refreshOutbox();
    return subscribeOutbox(() => {
      void refreshOutbox();
    });
  }, [refreshOutbox]);

  useEffect(() => {
    const unsubscribe = subscribeServerOnline(setServerOnlineState);
    const onOffline = () => setServerOnline(false);
    window.addEventListener('offline', onOffline);
    return () => {
      unsubscribe();
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const syncNow = useCallback(
    async (manual = false) => {
      if (statusRef.current !== 'unlocked') return;
      if (syncingRef.current) return;

      const runSync = async () => {
        syncingRef.current = true;
        setIsSyncing(true);

        let syncedCount = 0;
        let brokeOnNetworkError = false;

        try {
          const items = await listOutbox().catch(() => [] as OutboxItem[]);

          if (items.length === 0) {
            if (manual || !isServerOnline()) {
              try {
                await api.get('/health', undefined, 4000);
                setServerOnline(true);
                notifySyncCompleted();
                if (manual) show('Conexão com o PC restabelecida.', 'success');
              } catch (err) {
                if (isNetworkError(err)) {
                  setServerOnline(false);
                  if (manual) show('Servidor ainda offline.', 'info');
                }
              }
            }
            return;
          }

          for (const item of items) {
            const apiPath = item.url.startsWith('/api') ? item.url.slice(4) : item.url;
            try {
              await api.post(apiPath, item.body, 8000, { 'X-Idempotency-Key': item.id });
              await removeOutbox(item.id);
              syncedCount += 1;
            } catch (err) {
              if (isNetworkError(err)) {
                brokeOnNetworkError = true;
                setServerOnline(false);
                if (manual) show('Servidor inacessível · itens mantidos na fila.', 'info');
                break;
              }
              if (err instanceof ApiError) {
                if (err.status === 401) {
                  break;
                }
                if (err.status >= 400 && err.status < 500) {
                  await removeOutbox(item.id);
                  show(err.message, 'error');
                  continue;
                }
              }
              break;
            }
          }
        } finally {
          syncingRef.current = false;
          setIsSyncing(false);

          const remaining = await listOutbox().catch(() => [] as OutboxItem[]);
          setPendingItems(remaining);

          if (syncedCount > 0) {
            if (!brokeOnNetworkError) {
              setServerOnline(true);
            }
            notifySyncCompleted();
            show(
              syncedCount === 1
                ? '1 lançamento sincronizado com o PC.'
                : `${syncedCount} lançamentos sincronizados com o PC.`,
              'success',
            );
          }
        }
      };

      const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
      if (locks && typeof locks.request === 'function') {
        await locks.request('financas-outbox-sync', { ifAvailable: true }, async (lock) => {
          if (!lock) return;
          await runSync();
        });
      } else {
        await runSync();
      }
    },
    [show],
  );

  // 1. Dispara quando o app inicia/desbloqueia e há itens na fila.
  useEffect(() => {
    if (status !== 'unlocked') return;
    let active = true;
    listOutbox()
      .then((items) => {
        if (active && items.length > 0) {
          void syncNow(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [status, syncNow]);

  // 2 e 3. Dispara ao voltar online ou quando o PWA retorna ao primeiro plano.
  useEffect(() => {
    const onOnline = () => {
      void syncNow(false);
    };
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        (pendingCountRef.current > 0 || !isServerOnline())
      ) {
        void syncNow(false);
      }
    };

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [syncNow]);

  const value = useMemo<OfflineSyncValue>(
    () => ({
      pendingItems,
      pendingCount: pendingItems.length,
      serverOnline,
      isSyncing,
      syncNow,
    }),
    [pendingItems, serverOnline, isSyncing, syncNow],
  );

  return createElement(OfflineSyncContext.Provider, { value }, children);
}

export function useOfflineSync(): OfflineSyncValue {
  const context = useContext(OfflineSyncContext);
  if (!context) {
    throw new Error('useOfflineSync precisa estar dentro de <OfflineSyncProvider>.');
  }
  return context;
}
