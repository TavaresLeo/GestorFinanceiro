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
      <div className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#261D16]/85 to-[#16110D]/90 p-5 shadow-lg shadow-black/30 backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:shadow-[0_16px_40px_rgba(212,175,55,0.13)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-[#D4AF37]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/45 to-transparent"
        />

        <div className="relative flex items-center justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D4AF37]/85">
            Saldo líquido
          </p>
          <span className="badge border border-[#D4AF37]/25 bg-[#D4AF37]/10 text-[#FDE68A]">
            após faturas
          </span>
        </div>

        <p className="tabular relative mt-2 text-3xl font-bold tracking-tight text-[#FAF7F2]">
          <span className="mr-1.5 align-top text-sm font-medium text-[#FDE68A]/70">R$</span>
          {formatAmount(balance)}
        </p>

        <p className="relative mt-1 text-[11px] text-muted">
          Entradas menos saídas gerais e cartões no mês selecionado.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="glass p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:bg-[#1C1610]/85 hover:shadow-[0_16px_40px_rgba(212,175,55,0.13)]">
          <span className="badge border border-[#D4AF37]/25 bg-[#D4AF37]/10 text-[#FDE68A]">
            <ArrowUpIcon className="h-3 w-3" strokeWidth={2} />
            Entradas
          </span>
          <p className="tabular mt-2.5 text-lg font-semibold tracking-tight text-[#FDE68A]">
            <span className="mr-1 text-[11px] font-medium text-[#D4AF37]/60">R$</span>
            {formatAmount(income)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted">
            {report ? `${report.income.entries} lançamento(s)` : '—'}
          </p>
        </div>

        <div className="glass p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37]/50 hover:bg-[#1C1610]/85 hover:shadow-[0_16px_40px_rgba(212,175,55,0.13)]">
          <span className="badge border border-coral-400/25 bg-coral-500/10 text-coral-300">
            <ArrowDownIcon className="h-3 w-3" strokeWidth={2} />
            Saídas gerais
          </span>
          <p className="tabular mt-2.5 text-lg font-semibold tracking-tight text-coral-300">
            <span className="mr-1 text-[11px] font-medium text-coral-400/60">R$</span>
            {formatAmount(expenses)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted">
            {report ? `${report.generalExpenses.entries} lançamento(s)` : '—'}
          </p>
        </div>
      </div>
    </div>
  );
}
