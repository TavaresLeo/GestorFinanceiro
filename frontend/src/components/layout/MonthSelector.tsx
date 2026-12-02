import { useMonth } from '../../hooks/useMonth';
import { monthLabel } from '../../lib/dates';
import { cn } from '../../lib/cn';
import { ChevronLeftIcon, ChevronRightIcon } from '../ui/icons';

/** Seletor global de mês: comanda Dashboard, Cartões e Relatório ao mesmo tempo. */
export function MonthSelector() {
  const { month, isCurrentMonth, goPrevious, goNext, goCurrent } = useMonth();

  return (
    <div className="flex items-center justify-between gap-1 rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-1 backdrop-blur-md">
      <button
        type="button"
        onClick={goPrevious}
        aria-label="Mês anterior"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[#3A2919]/80 hover:text-[var(--text-primary)] active:scale-95"
      >
        <ChevronLeftIcon className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={goCurrent}
        title={isCurrentMonth ? 'Mês atual' : 'Voltar ao mês atual'}
        className="min-w-0 flex-1 rounded-full px-2 py-0.5 text-center transition hover:bg-[#3A2919]/80"
      >
        <span className="tabular block truncate text-xs font-semibold tracking-wide text-[var(--text-primary)]">
          {monthLabel(month)}
        </span>
        <span
          className={cn(
            'block text-[9px] uppercase tracking-[0.18em]',
            isCurrentMonth ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]',
          )}
        >
          {isCurrentMonth ? 'mês atual' : 'voltar ao atual'}
        </span>
      </button>

      <button
        type="button"
        onClick={goNext}
        aria-label="Próximo mês"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[#3A2919]/80 hover:text-[var(--text-primary)] active:scale-95"
      >
        <ChevronRightIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
