import { formatBRL } from '../../lib/money';
import { cn } from '../../lib/cn';
import type { CategoryItem } from '../../types/api';

const BAR_COLORS = [
  'bg-gradient-to-r from-emerald-600 to-emerald-300',
  'bg-gradient-to-r from-teal-600 to-teal-300',
  'bg-gradient-to-r from-sky-600 to-sky-300',
  'bg-gradient-to-r from-amber-600 to-gold-300',
  'bg-gradient-to-r from-fuchsia-600 to-fuchsia-300',
  'bg-gradient-to-r from-coral-500 to-coral-300',
];

/** Barras horizontais proporcionais ao maior gasto do mês. */
export function CategoryBreakdown({ items }: { items: CategoryItem[] }) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">Sem gastos neste mês.</p>;
  }

  const max = Math.max(...items.map((item) => item.totalCents), 1);

  return (
    <ul className="space-y-4">
      {items.map((item, index) => {
        const split = [
          item.generalCents > 0 ? `Geral ${formatBRL(item.generalCents)}` : null,
          item.cardsCents > 0 ? `Cartões ${formatBRL(item.cardsCents)}` : null,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <li key={item.category}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm text-[var(--text-primary)]">{item.category}</span>
              <span className="tabular shrink-0 text-sm font-semibold text-[var(--text-primary)]">
                {formatBRL(item.totalCents)}
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300 ease-smooth',
                  BAR_COLORS[index % BAR_COLORS.length],
                )}
                style={{ width: `${(item.totalCents / max) * 100}%` }}
              />
            </div>

            <p className="mt-1.5 text-[11px] text-muted/80">
              {split ? `${split} · ` : ''}
              {item.percentOfTotal.toFixed(1).replace('.', ',')}% dos gastos
            </p>
          </li>
        );
      })}
    </ul>
  );
}
