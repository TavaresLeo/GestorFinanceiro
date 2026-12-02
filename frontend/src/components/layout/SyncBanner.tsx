import { useOfflineSync } from '../../hooks/useOfflineSync';
import { cn } from '../../lib/cn';
import { ClockIcon, CloudOffIcon, RefreshIcon } from '../ui/icons';

/** Banner compacto no topo do conteúdo indicando modo offline ou itens na fila. */
export function SyncBanner() {
  const { pendingCount, serverOnline, isSyncing, syncNow } = useOfflineSync();

  if (serverOnline && pendingCount === 0 && !isSyncing) {
    return null;
  }

  if (pendingCount > 0) {
    return (
      <div
        role="status"
        className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-gold-400/30 bg-[#1B1609]/85 px-3.5 py-2.5 text-xs text-gold-300 shadow-soft backdrop-blur-md"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ClockIcon className="h-4 w-4 shrink-0 text-gold-400" />
          <span className="truncate font-medium">
            {isSyncing
              ? 'Sincronizando com o PC…'
              : `${pendingCount} ${
                  pendingCount === 1 ? 'lançamento' : 'lançamentos'
                } aguardando conexão com o PC`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void syncNow(true)}
          disabled={isSyncing}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-gold-400/35 bg-gold-400/15 px-2.5 py-1.5 text-[11px] font-semibold text-gold-300 transition hover:bg-gold-400/25 disabled:opacity-60"
        >
          <RefreshIcon className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
          Sincronizar agora
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-3.5 py-2 text-xs text-muted backdrop-blur-md"
    >
      <div className="flex min-w-0 items-center gap-2">
        <CloudOffIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
        <span className="truncate">Servidor offline · exibindo dados salvos</span>
      </div>

      <button
        type="button"
        onClick={() => void syncNow(true)}
        disabled={isSyncing}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#FFBE5A]/20 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-[#FFB52E]/45 disabled:opacity-60"
      >
        <RefreshIcon className={cn('h-3 w-3', isSyncing && 'animate-spin')} />
        Verificar
      </button>
    </div>
  );
}
