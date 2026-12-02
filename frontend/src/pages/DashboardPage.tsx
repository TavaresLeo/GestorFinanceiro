import { useMemo, useState } from 'react';
import { useMonth } from '../hooks/useMonth';
import { useToast } from '../hooks/useToast';
import { useApiResource } from '../hooks/useApiResource';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { errorMessage } from '../services/api';
import { removeOutbox } from '../services/offline-queue';
import { reportsService } from '../services/reports.service';
import {
  transactionsService,
  type CreateTransactionPayload,
} from '../services/transactions.service';
import {
  isTransactionOutbox,
  mergePendingIntoReport,
  outboxToOptimisticTransaction,
} from '../lib/billing';
import { monthLabel, addMonths } from '../lib/dates';
import { formatBRL } from '../lib/money';
import { SummaryCards } from '../components/finance/SummaryCards';
import { DailyExpensesChecklist } from '../components/finance/DailyExpensesChecklist';
import { BudgetsSection } from '../components/finance/BudgetsSection';
import { FlowFilterTabs, type FlowFilter } from '../components/finance/FlowFilterTabs';
import { TransactionList } from '../components/finance/TransactionList';
import { TransactionForm } from '../components/finance/TransactionForm';
import { Button } from '../components/ui/Button';
import { Sheet } from '../components/ui/Sheet';
import { Surface } from '../components/ui/Surface';
import { CreditCardIcon, PlusIcon, RepeatIcon } from '../components/ui/icons';
import type { Transaction } from '../types/api';

/** Visão Geral: resumo do mês, lançamentos, importação de fixas e status rápido. */
export function DashboardPage() {
  const { month } = useMonth();
  const { show } = useToast();
  const { pendingItems, serverOnline } = useOfflineSync();

  const [filter, setFilter] = useState<FlowFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const transactions = useApiResource(
    (signal) => transactionsService.list(month, signal),
    [month],
  );
  const report = useApiResource((signal) => reportsService.monthly(month, signal), [month]);

  const pendingTransactions = useMemo(
    () =>
      pendingItems
        .filter((item) => isTransactionOutbox(item))
        .map(outboxToOptimisticTransaction)
        .filter((tx) => tx.monthRef === month)
        .reverse(),
    [pendingItems, month],
  );

  const items = useMemo(
    () => [...pendingTransactions, ...(transactions.data?.items ?? [])],
    [pendingTransactions, transactions.data?.items],
  );

  const mergedReport = useMemo(
    () => mergePendingIntoReport(report.data, pendingItems, month),
    [report.data, pendingItems, month],
  );

  const filtered = filter === 'all' ? items : items.filter((item) => item.type === filter);

  const counts: Partial<Record<FlowFilter, number>> = {
    all: items.length,
    income: items.filter((item) => item.type === 'income').length,
    expense: items.filter((item) => item.type === 'expense').length,
  };

  function refresh() {
    transactions.reload();
    report.reload();
  }

  async function handleCreate(payload: CreateTransactionPayload) {
    setSubmitting(true);
    try {
      const created = await transactionsService.create(payload);
      if (created.pendingSync) {
        show('Salvo na fila offline · será sincronizado ao reconectar.', 'info');
        setFormOpen(false);
      } else {
        show('Lançamento adicionado.', 'success');
        setFormOpen(false);
        refresh();
      }
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImport() {
    setImporting(true);
    try {
      const result = await transactionsService.importFixed(month, addMonths(month, -1));
      const createdLabel =
        result.created === 1 ? '1 conta fixa importada' : `${result.created} contas fixas importadas`;
      const skippedLabel =
        result.skipped === 0
          ? 'nenhuma duplicada'
          : result.skipped === 1
            ? '1 já existia e foi ignorada'
            : `${result.skipped} já existiam e foram ignoradas`;

      show(`${createdLabel} · ${skippedLabel}`, result.created > 0 ? 'success' : 'info');
      refresh();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setImporting(false);
    }
  }

  async function handleToggleStatus(transaction: Transaction) {
    if (transaction.pendingSync) return;
    setBusyId(transaction.id);
    try {
      await transactionsService.update(transaction.id, {
        status: transaction.status === 'paid' ? 'pending' : 'paid',
      });
      show(
        transaction.status === 'paid' ? 'Marcado como pendente.' : 'Marcado como pago.',
        'success',
      );
      refresh();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(transaction: Transaction) {
    if (transaction.pendingSync && transaction.outboxId) {
      setBusyId(transaction.id);
      try {
        await removeOutbox(transaction.outboxId);
        show('Lançamento removido da fila.', 'info');
      } finally {
        setBusyId(null);
      }
      return;
    }

    setBusyId(transaction.id);
    try {
      await transactionsService.remove(transaction.id);
      show('Lançamento removido.', 'success');
      refresh();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setBusyId(null);
    }
  }

  const hasAnyTransaction = Boolean(
    mergedReport?.income.entries ||
      mergedReport?.generalExpenses.entries ||
      (mergedReport?.cardsTotalCents ?? 0) > 0,
  );

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
      <div className="space-y-4 xl:col-span-5">
        <SummaryCards report={mergedReport} />

        <DailyExpensesChecklist
          onConsolidated={() => {
            report.reload();
            transactions.reload();
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setFormOpen(true)}>
            <PlusIcon className="h-4 w-4" />
            Novo lançamento
          </Button>
          <Button variant="ghost" onClick={() => void handleImport()} disabled={importing}>
            <RepeatIcon className="h-4 w-4" />
            {importing ? 'Importando…' : 'Importar fixas'}
          </Button>
        </div>

        <BudgetsSection />

        {hasAnyTransaction ? (
          <div className="glass-soft flex items-center justify-between px-4 py-3">
            <span className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-muted">
              <CreditCardIcon className="h-4 w-4 text-[var(--text-muted)]" />
              Cartões neste mês
            </span>
            <span className="tabular text-sm font-semibold text-[var(--text-primary)]">
              {formatBRL(mergedReport?.cardsTotalCents ?? 0)}
            </span>
          </div>
        ) : null}
      </div>

      <div className="space-y-4 xl:col-span-7">
        <div className="flex items-center justify-between gap-2 pt-1 xl:pt-0">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Lançamentos</h2>
          <span className="text-[11px] text-muted">{monthLabel(month)}</span>
        </div>

        <FlowFilterTabs value={filter} onChange={setFilter} counts={counts} />

        <Surface className="overflow-hidden">
          {transactions.loading && !transactions.data && pendingTransactions.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">Carregando lançamentos…</p>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm text-[var(--text-primary)]">
                {items.length === 0
                  ? `Nenhum lançamento em ${monthLabel(month)}.`
                  : 'Nenhum lançamento neste filtro.'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {items.length === 0
                  ? 'Adicione uma entrada/saída ou importe as contas fixas do mês anterior.'
                  : 'Troque o filtro para ver os demais lançamentos.'}
              </p>
            </div>
          ) : (
            <TransactionList
              items={filtered}
              busyId={busyId}
              onToggleStatus={(item) => void handleToggleStatus(item)}
              onRemove={(item) => void handleRemove(item)}
            />
          )}
        </Surface>

        {transactions.error && (serverOnline || items.length === 0) ? (
          <p className="text-center text-xs text-coral-400">{transactions.error}</p>
        ) : null}
      </div>

      <Sheet
        open={formOpen}
        title="Novo lançamento"
        subtitle={`${monthLabel(month)} · entrada ou saída geral`}
        onClose={() => setFormOpen(false)}
      >
        <TransactionForm onSubmit={handleCreate} submitting={submitting} />
      </Sheet>
    </div>
  );
}
