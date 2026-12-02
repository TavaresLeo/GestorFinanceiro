import { cn } from '../../lib/cn';

type CommitmentBarProps = {
  /** Percentual da renda comprometida; `null` quando não há entradas no mês. */
  percent: number | null;
};

function toneFor(percent: number | null): { bar: string; text: string; label: string } {
  if (percent === null) {
    return { bar: 'bg-white/10', text: 'text-muted', label: 'Sem entradas no mês' };
  }
  if (percent <= 50) {
    return {
      bar: 'bg-gradient-to-r from-emerald-600 to-emerald-300',
      text: 'text-[var(--text-primary)]',
      label: 'Saudável',
    };
  }
  if (percent <= 75) {
    return {
      bar: 'bg-gradient-to-r from-amber-500 to-gold-300',
      text: 'text-gold-300',
      label: 'Atenção',
    };
  }
  return {
    bar: 'bg-gradient-to-r from-coral-500 to-coral-300',
    text: 'text-[#F47791]',
    label: 'Comprometido',
  };
}

/** Barra visual de comprometimento da renda (limitada a 100% na largura). */
export function CommitmentBar({ percent }: CommitmentBarProps) {
  const tone = toneFor(percent);
  const width = Math.min(percent ?? 0, 100);

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
          Comprometimento da renda
        </span>
        <span className={cn('tabular text-sm font-semibold', tone.text)}>
          {percent === null ? '—' : `${percent.toFixed(1).replace('.', ',')}%`}
        </span>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
        aria-label="Comprometimento da renda"
      >
        <div
          className={cn('h-full rounded-full transition-all duration-300 ease-smooth', tone.bar)}
          style={{ width: `${width}%` }}
        />
      </div>

      <p className={cn('mt-2 text-[11px]', tone.text)}>{tone.label}</p>
    </div>
  );
}
