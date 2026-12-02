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
      className="flex gap-1 rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-1 backdrop-blur-md"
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
                ? 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-[#0B0907] shadow-[0_4px_12px_rgba(0,0,0,0.2)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {option.label}
            {count !== undefined ? (
              <span
                className={cn(
                  'tabular rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                  active ? 'bg-black/15 text-current' : 'bg-white/[0.08] text-[var(--text-muted)]',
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
