import { useMemo, useState } from 'react';
import { useMonth } from '../hooks/useMonth';
import { useToast } from '../hooks/useToast';
import { useApiResource } from '../hooks/useApiResource';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { errorMessage } from '../services/api';
import { reportsService } from '../services/reports.service';
import { mergePendingIntoReport } from '../lib/billing';
import { monthLabel } from '../lib/dates';
import { formatBRL } from '../lib/money';
import { CommitmentBar } from '../components/finance/CommitmentBar';
import { EvolutionChart } from '../components/finance/EvolutionChart';
import { CategoryBreakdown } from '../components/finance/CategoryBreakdown';
import { BudgetsSection } from '../components/finance/BudgetsSection';
import { Button } from '../components/ui/Button';
import { Surface } from '../components/ui/Surface';
import { DownloadIcon } from '../components/ui/icons';
import { cn } from '../lib/cn';

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-2 border-b border-[#E3D9CC]/35/[0.08] px-1 pb-2">
      <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">{title}</h2>
      {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
    </div>
  );
}

/** Relatório do mês: consolidação, isolamento por cartão e exportação CSV. */
export function ReportPage() {
  const { month } = useMonth();
  const { show } = useToast();
  const { pendingItems, serverOnline } = useOfflineSync();
  const [downloading, setDownloading] = useState(false);

  const report = useApiResource((signal) => reportsService.monthly(month, signal), [month]);
  const evolution = useApiResource(
    (signal) => reportsService.evolution(month, 6, signal),
    [month],
  );
  const categories = useApiResource(
    (signal) => reportsService.categories(month, signal),
    [month],
  );

  const data = useMemo(
    () => mergePendingIntoReport(report.data, pendingItems, month),
    [report.data, pendingItems, month],
  );

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await reportsService.monthlyCsv(month);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `relatorio-${month}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      show('Relatório CSV gerado.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-5">
        <Surface className="relative overflow-hidden p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-48 w-48 rounded-full bg-[#2D2014]/75 blur-3xl"
        />

        <div className="relative flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[var(--text-muted)]">
              Consolidado
            </p>
            <p className="mt-1 text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {monthLabel(month)}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void handleDownload()} disabled={downloading}>
            <DownloadIcon className="h-4 w-4" />
            {downloading ? 'Gerando…' : 'CSV'}
          </Button>
        </div>

        <dl className="relative mt-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-muted">Entradas</dt>
            <dd className="tabular font-semibold text-[var(--text-primary)]">
              {formatBRL(data?.income.totalCents ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted">Saídas gerais</dt>
            <dd className="tabular font-semibold text-[#F47791]">
              {formatBRL(data?.generalExpenses.totalCents ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-[#E3D9CC]/35/[0.08] pt-2.5">
            <dt className="text-[var(--text-primary)]">Cartões de crédito</dt>
            <dd className="tabular font-semibold text-[var(--text-primary)]">
              {formatBRL(data?.cardsTotalCents ?? 0)}
            </dd>
          </div>
          <div className="flex items-center justify-between border-t border-[#E3D9CC]/35/[0.08] pt-2.5">
            <dt className="font-semibold text-[var(--text-primary)]">Saldo líquido</dt>
            <dd
              className={cn(
                'tabular text-base font-bold',
                (data?.netBalanceCents ?? 0) >= 0 ? 'text-[var(--text-primary)]' : 'text-[#F47791]',
              )}
            >
              {formatBRL(data?.netBalanceCents ?? 0)}
            </dd>
          </div>
        </dl>

        <div className="relative mt-4 border-t border-[#E3D9CC]/35/[0.08] pt-4">
          <CommitmentBar percent={data?.commitmentPercent ?? null} />
        </div>
      </Surface>

      <BudgetsSection variant="report" />
      </div>

      <div className="space-y-4 xl:col-span-7">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Surface className="p-4">
        <SectionTitle title="Evolução financeira" hint="6 meses · toque em um mês" />
        {evolution.data ? (
          <EvolutionChart series={evolution.data.series} />
        ) : (
          <p className="py-8 text-center text-xs text-muted">
            {evolution.error ?? 'Carregando evolução…'}
          </p>
        )}
      </Surface>

      <Surface className="p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2 border-b border-[#E3D9CC]/35/[0.08] px-1 pb-2">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Gastos por categoria
          </h2>
          {categories.data ? (
            <span className="tabular text-[11px] font-medium text-muted">
              {formatBRL(categories.data.totalCents)}
            </span>
          ) : null}
        </div>
        {categories.data ? (
          <CategoryBreakdown items={categories.data.items} />
        ) : (
          <p className="py-8 text-center text-xs text-muted">
            {categories.error ?? 'Carregando categorias…'}
          </p>
        )}
      </Surface>
        </div>

      <section className="space-y-2">
        <h2 className="px-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">
          Por cartão (isolado)
        </h2>

        {data && data.cards.length === 0 ? (
          <Surface className="px-4 py-8 text-center text-sm text-muted">
            Nenhum cartão cadastrado.
          </Surface>
        ) : null}

        {data?.cards.map((card) => (
          <Surface key={card.cardId} className="flex items-center gap-3 px-4 py-3">
            <span
              className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-white/10"
              style={{ backgroundColor: card.color }}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{card.name}</p>
              <p className="text-[11px] text-muted">
                {card.entries} lançamento(s)
                {card.pendingCents > 0
                  ? ` · pendente ${formatBRL(card.pendingCents)}`
                  : ' · tudo pago'}
              </p>
            </div>
            <span className="tabular text-sm font-semibold text-[var(--text-primary)]">
              {formatBRL(card.totalCents)}
            </span>
          </Surface>
        ))}
      </section>

      {report.error && (serverOnline || !data) ? (
        <p className="text-center text-xs text-coral-400">{report.error}</p>
      ) : null}

      <p className="px-2 text-center text-[11px] leading-relaxed text-muted/70">
        O CSV inclui o resumo, uma seção por cartão e todos os lançamentos do mês.
      </p>
      </div>
    </div>
  );
}
