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
      <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950/70 to-[#0B1916]/90 p-5 shadow-lg shadow-black/30 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-emerald-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent"
        />

        <div className="relative flex items-center justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-emerald-400/80">
            Saldo líquido
          </p>
          <span className="badge border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
            após faturas
          </span>
        </div>

        <p className="tabular relative mt-2 text-3xl font-bold tracking-tight text-emerald-50">
          <span className="mr-1.5 align-top text-sm font-medium text-emerald-300/70">R$</span>
          {formatAmount(balance)}
        </p>

        <p className="relative mt-1 text-[11px] text-muted">
          Entradas menos saídas gerais e cartões no mês selecionado.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="glass p-4">
          <span className="badge border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
            <ArrowUpIcon className="h-3 w-3" strokeWidth={2} />
            Entradas
          </span>
          <p className="tabular mt-2.5 text-lg font-semibold tracking-tight text-emerald-300">
            <span className="mr-1 text-[11px] font-medium text-emerald-400/60">R$</span>
            {formatAmount(income)}
          </p>
          <p className="mt-0.5 text-[10px] text-muted">
            {report ? `${report.income.entries} lançamento(s)` : '—'}
          </p>
        </div>

        <div className="glass p-4">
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
