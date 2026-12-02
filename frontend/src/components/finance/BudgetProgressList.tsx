import { formatBRL } from '../../lib/money';
import { cn } from '../../lib/cn';
import { PencilIcon, TrashIcon } from '../ui/icons';
import type { BudgetItem, BudgetStatus } from '../../types/api';

type Tone = { bar: string; text: string; pill: string; label: string };

const TONES: Record<BudgetStatus, Tone> = {
  ok: {
    bar: 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-300',
    text: 'text-[var(--text-primary)]',
    pill: 'border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]',
    label: 'Dentro do teto',
  },
  warning: {
    bar: 'bg-gradient-to-r from-amber-500 to-gold-300',
    text: 'text-gold-300',
    pill: 'border border-gold-400/25 bg-gold-400/10 text-gold-300',
    label: 'Atenção',
  },
  exceeded: {
    bar: 'bg-gradient-to-r from-coral-500 to-coral-300',
    text: 'text-[#F47791]',
    pill: 'border border-coral-400/25 bg-coral-500/10 text-[#F47791]',
    label: 'Estourou',
  },
};

/** 90 => "90" · 86.5 => "86,5" */
function formatPercent(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');
}

type BudgetProgressListProps = {
  items: BudgetItem[];
  busyId: string | null;
  onEdit: (item: BudgetItem) => void;
  onRemove: (item: BudgetItem) => void;
};

/** Metas do mês: consumo vs. teto, restante (ou excedido) e ações rápidas. */
export function BudgetProgressList({
  items,
  busyId,
  onEdit,
  onRemove,
}: BudgetProgressListProps) {
  return (
    <ul className="divide-y divide-emerald-500/[0.07]">
      {items.map((item) => {
        const tone = TONES[item.status];
        const width = Math.min(Math.max(item.usagePercent, 0), 100);
        const split =
          item.spentCardsCents > 0
            ? `Geral ${formatBRL(item.spentGeneralCents)} · Cartões ${formatBRL(item.spentCardsCents)}`
            : null;

        return (
          <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                    {item.category}
                  </span>
                  <span className={cn('badge px-2 py-0.5 text-[9px] uppercase tracking-wide', tone.pill)}>
                    {tone.label}
                  </span>
                </div>
                <p className="tabular mt-1 text-[11px] text-muted">
                  {formatBRL(item.spentTotalCents)} de {formatBRL(item.limitCents)} ·{' '}
                  {formatPercent(item.usagePercent)}%
                </p>
              </div>

              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  disabled={busyId === item.id}
                  aria-label={`Editar meta de ${item.category}`}
                  className="rounded-xl p-2 text-muted transition hover:bg-[#3A2919]/80 hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  <PencilIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(item)}
                  disabled={busyId === item.id}
                  aria-label={`Remover meta de ${item.category}`}
                  className="rounded-xl p-2 text-muted transition hover:bg-coral-500/10 hover:text-coral-400 disabled:opacity-50"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]"
              role="progressbar"
              aria-label={`Uso da meta de ${item.category}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(width)}
            >
              <div
                className={cn('h-full rounded-full transition-all duration-300 ease-smooth', tone.bar)}
                style={{ width: `${width}%` }}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className={cn('text-[11px]', tone.text)}>
                {item.remainingCents >= 0
                  ? `Restam ${formatBRL(item.remainingCents)}`
                  : `Excedeu ${formatBRL(Math.abs(item.remainingCents))}`}
              </span>
              {split ? <span className="text-[11px] text-muted/70">{split}</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
