import { formatAmount } from '../../lib/money';
import type { MonthlyReport } from '../../types/api';
import { ArrowDownIcon, ArrowUpIcon } from '../ui/icons';

/** Resumo do mês: hero card de saldo líquido + entradas e saídas lado a lado. */
export function SummaryCards({ report }: { report: MonthlyReport | null }) {
  const income = report?.income.totalCents ?? 0;
  const expenses = report?.generalExpenses.totalCents ?? 0;
  const balance = report?.netBalanceCents ?? 0;

  return (
    <div className="space-y-3">
      {/* Hero: saldo líquido */}
      <div className="glass-card relative overflow-hidden p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FFB52E]/40 hover:bg-[#3A2919]/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-[#FFB52E]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FFD580]/30 to-transparent"
        />

        <div className="relative flex items-center justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#FFD580]">
            Saldo líquido
          </p>
          <span className="badge border border-[#FFBE5A]/25 bg-[#17120D]/80 text-[#FFD580]">
            após faturas
          </span>
        </div>

        <p className="tabular relative mt-2.5 text-3xl font-bold tracking-tight text-[#F5F0E8] sm:text-4xl">
          <span className="mr-1.5 align-top text-sm font-medium text-[#FFB52E]/85">R$</span>
          {formatAmount(balance)}
        </p>

        <p className="relative mt-1.5 text-[11px] text-[#A9A198]">
          Entradas menos saídas gerais e cartões no mês selecionado.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="glass p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#55DDA5]/35 hover:bg-[#3A2919]/80">
          <span className="badge border border-[#55DDA5]/30 bg-[#55DDA5]/10 text-[#55DDA5]">
            <ArrowUpIcon className="h-3 w-3" strokeWidth={2} />
            Entradas
          </span>
          <p className="tabular mt-2.5 text-lg font-semibold tracking-tight text-[#55DDA5]">
            <span className="mr-1 text-[11px] font-medium text-[#55DDA5]/75">R$</span>
            {formatAmount(income)}
          </p>
          <p className="mt-0.5 text-[10px] text-[#A9A198]">
            {report ? `${report.income.entries} lançamento(s)` : '—'}
          </p>
        </div>

        <div className="glass p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F47791]/35 hover:bg-[#3A2919]/80">
          <span className="badge border border-[#F47791]/30 bg-[#F47791]/10 text-[#F47791]">
            <ArrowDownIcon className="h-3 w-3" strokeWidth={2} />
            Saídas gerais
          </span>
          <p className="tabular mt-2.5 text-lg font-semibold tracking-tight text-[#F47791]">
            <span className="mr-1 text-[11px] font-medium text-[#F47791]/75">R$</span>
            {formatAmount(expenses)}
          </p>
          <p className="mt-0.5 text-[10px] text-[#A9A198]">
            {report ? `${report.generalExpenses.entries} lançamento(s)` : '—'}
          </p>
        </div>
      </div>
    </div>
  );
}
