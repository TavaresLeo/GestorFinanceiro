import { cn } from '../../lib/cn';
import { formatBRL } from '../../lib/money';
import { formatDateBR } from '../../lib/dates';
import type { Transaction } from '../../types/api';
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, ClockIcon, TrashIcon } from '../ui/icons';

type TransactionListProps = {
  items: Transaction[];
  busyId: number | null;
  onToggleStatus: (transaction: Transaction) => void;
  onRemove: (transaction: Transaction) => void;
};

/** Lista de lançamentos do mês com troca rápida de Pago/Pendente. */
export function TransactionList({
  items,
  busyId,
  onToggleStatus,
  onRemove,
}: TransactionListProps) {
  return (
    <ul className="divide-y divide-emerald-500/[0.07]">
      {items.map((item) => {
        const isIncome = item.type === 'income';
        const isPaid = item.status === 'paid';
        const isPendingSync = Boolean(item.pendingSync);
        const busy = busyId === item.id;

        return (
          <li
            key={item.id}
            className={cn('flex items-center gap-3 px-4 py-3.5', isPendingSync && 'bg-gold-400/[0.03]')}
          >
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border',
                isIncome
                  ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]'
                  : 'border-coral-400/20 bg-coral-500/10 text-[#F47791]',
              )}
            >
              {isIncome ? (
                <ArrowUpIcon className="h-4 w-4" strokeWidth={1.8} />
              ) : (
                <ArrowDownIcon className="h-4 w-4" strokeWidth={1.8} />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                {item.description}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 truncate text-[11px] text-muted">
                <span>{item.category ?? 'Sem categoria'}</span>
                <span className="text-emerald-500/40">·</span>
                <span>{formatDateBR(item.occurredOn)}</span>
                {item.isFixed ? (
                  <span className="badge border border-[#FFBE5A]/20 bg-gradient-to-r from-[#FFB52E] to-[#F59E0B]/[0.07] px-1.5 py-0 text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
                    Fixa
                  </span>
                ) : null}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <span
                className={cn(
                  'tabular text-sm font-semibold',
                  isIncome ? 'text-[var(--text-primary)]' : 'text-[var(--text-primary)]',
                )}
              >
                {isIncome ? '+' : '−'} {formatBRL(item.amountCents).replace('R$', '').trim()}
              </span>

              {isPendingSync ? (
                <span className="badge border border-gold-400/30 bg-gold-400/10 text-gold-300">
                  <ClockIcon className="h-3 w-3 text-gold-400" />
                  Na fila
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleStatus(item)}
                  disabled={busy}
                  aria-label={`Marcar como ${isPaid ? 'pendente' : 'pago'}`}
                  className={cn(
                    'badge border transition duration-200 disabled:opacity-40',
                    isPaid
                      ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)] hover:bg-[#3A2919]/80'
                      : 'border-gold-400/25 bg-gold-400/10 text-gold-300 hover:bg-gold-400/20',
                  )}
                >
                  {isPaid ? <CheckIcon className="h-3 w-3" strokeWidth={2.2} /> : <ClockIcon className="h-3 w-3" />}
                  {isPaid ? 'Pago' : 'Pendente'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onRemove(item)}
              disabled={busy}
              aria-label={`Excluir ${item.description}`}
              className="rounded-xl p-1.5 text-muted/50 transition hover:bg-coral-500/10 hover:text-coral-400 disabled:opacity-40"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
