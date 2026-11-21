import type { Card, Statement } from '../../types/api';
import { formatBRL } from '../../lib/money';
import { monthLabel } from '../../lib/dates';
import { ChipIcon } from '../ui/icons';

type VirtualCardProps = {
  card: Card;
  totals: Statement['totals'] | undefined;
  month: string;
};

/**
 * Cartão virtual estilizado: cor cadastrada do cartão dissolvida no fundo
 * escuro, chip minimalista e o total da fatura em destaque.
 */
export function VirtualCard({ card, totals, month }: VirtualCardProps) {
  return (
    <div
      className="relative aspect-[1.85/1] overflow-hidden rounded-[1.75rem] border border-white/10 shadow-glass sm:aspect-auto sm:min-h-[13rem]"
      style={{ backgroundImage: `linear-gradient(135deg, ${card.color} 0%, #0B1916 62%, #050E0C 100%)` }}
    >
      {/* Acetinado: escurece a cor para o texto branco respirar */}
      <div aria-hidden="true" className="absolute inset-0 bg-midnight/50" />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_18%_-10%,rgba(255,255,255,0.18),transparent_55%)]"
      />
      <div
        aria-hidden="true"
        className="absolute -right-20 -top-28 h-64 w-64 rounded-full border border-white/10"
      />
      <div
        aria-hidden="true"
        className="absolute -right-10 -top-16 h-44 w-44 rounded-full border border-white/[0.07]"
      />

      <div className="relative flex h-full flex-col justify-between p-4 sm:min-h-[13rem] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.3em] text-white/55">Cartão virtual</p>
            <p className="mt-1 truncate text-base font-bold tracking-tight text-white sm:text-lg">
              {card.name}
            </p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-white/45">
              {card.brand ?? 'Crédito'}
            </p>
          </div>

          <ChipIcon className="h-9 w-11 shrink-0 text-white/60" strokeWidth={1.2} />
        </div>

        <div className="mt-3 sm:mt-0 sm:flex sm:items-end sm:justify-between sm:gap-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-white/50">
              Fatura · {monthLabel(month)}
            </p>
            <p className="tabular mt-0.5 text-[26px] font-bold leading-tight tracking-tight text-white sm:mt-1 sm:text-3xl">
              {formatBRL(totals?.totalCents ?? 0)}
            </p>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] uppercase tracking-[0.14em] text-white/55 sm:mt-0 sm:flex-col sm:items-end sm:gap-1">
            <span>Fecha dia {card.closingDay}</span>
            <span>Vence dia {card.dueDay}</span>
            <span>
              Pendente{' '}
              <span className="tabular font-semibold text-gold-300">
                {formatBRL(totals?.pendingCents ?? 0)}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
