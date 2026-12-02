import { cn } from '../../lib/cn';
import { formatBRL } from '../../lib/money';
import { formatDateBR, monthLabelShort } from '../../lib/dates';
import type { StatementItem } from '../../types/api';
import { CheckIcon, ClockIcon } from '../ui/icons';

type StatementListProps = {
  items: StatementItem[];
  busyId: number | null;
  onToggleStatus: (item: StatementItem) => void;
};

/** Parcelas do cartão selecionado naquele mês — nunca misturadas com outros cartões. */
export function StatementList({ items, busyId, onToggleStatus }: StatementListProps) {
  return (
    <ul className="divide-y divide-emerald-500/[0.07]">
      {items.map((item) => {
        const isPaid = item.status === 'paid';
        const isPendingSync = Boolean(item.pendingSync);
        const busy = busyId === item.id;

        return (
          <li
            key={item.id}
            className={cn('flex items-center gap-3 px-4 py-3.5', isPendingSync && 'bg-gold-400/[0.03]')}
          >
            <span className="tabular flex h-9 min-w-[3.25rem] shrink-0 items-center justify-center rounded-xl border border-[#FFBE5A]/20 bg-gradient-to-r from-[#FFB52E] to-[#F59E0B]/[0.07] px-2 font-mono text-[10px] font-medium text-emerald-200">
              {item.installmentNumber}/{item.installmentsTotal}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                {item.description}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-muted">
                {[
                  item.category ?? 'Sem categoria',
                  `vence ${formatDateBR(item.dueOn)}`,
                  item.billingMonth !== item.purchasedOn.slice(0, 7)
                    ? `compra em ${monthLabelShort(item.purchasedOn.slice(0, 7))}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <span className="tabular shrink-0 text-sm font-semibold text-[var(--text-primary)]">
              {formatBRL(item.amountCents).replace('R$', '').trim()}
            </span>

            {isPendingSync ? (
              <span className="badge shrink-0 border border-gold-400/30 bg-gold-400/10 text-gold-300">
                <ClockIcon className="h-3 w-3 text-gold-400" />
                Na fila
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onToggleStatus(item)}
                disabled={busy}
                aria-label={`Marcar parcela como ${isPaid ? 'pendente' : 'paga'}`}
                className={cn(
                  'badge shrink-0 border transition duration-200 disabled:opacity-40',
                  isPaid
                    ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)] hover:bg-[#3A2919]/80'
                    : 'border-gold-400/25 bg-gold-400/10 text-gold-300 hover:bg-gold-400/20',
                )}
              >
                {isPaid ? <CheckIcon className="h-3 w-3" strokeWidth={2.2} /> : <ClockIcon className="h-3 w-3" />}
                {isPaid ? 'Pago' : 'Pendente'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
