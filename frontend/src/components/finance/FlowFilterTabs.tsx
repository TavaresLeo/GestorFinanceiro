import { useId } from 'react';
import { cn } from '../../lib/cn';

const OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'income', label: 'Entradas' },
  { value: 'expense', label: 'Saídas' },
] as const;

export type FlowFilter = (typeof OPTIONS)[number]['value'];

export function FlowFilterTabs({
  value,
  onChange,
  counts,
}: {
  value: FlowFilter;
  onChange: (value: FlowFilter) => void;
  counts?: Partial<Record<FlowFilter, number>>;
}) {
  const listId = useId();

  return (
    <div
      role="tablist"
      aria-label="Filtrar lançamentos"
      className="flex gap-1 rounded-full border border-[#D4AF37]/10 bg-white/[0.02] p-1 backdrop-blur"
    >
      {OPTIONS.map((option) => {
        const active = value === option.value;
        const count = counts?.[option.value];

        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            id={`${listId}-${option.value}`}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold tracking-tight transition duration-200',
              active
                ? 'bg-[#D4AF37]/15 text-[#FDE68A] shadow-[inset_0_0_0_1px_rgba(212,175,55,0.2)]'
                : 'text-muted hover:text-mint-100',
            )}
          >
            {option.label}
            {count !== undefined ? (
              <span
                className={cn(
                  'tabular rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                  active ? 'bg-[#D4AF37]/20 text-emerald-200' : 'bg-white/[0.04] text-muted/80',
                )}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
