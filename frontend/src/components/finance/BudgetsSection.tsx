import { useState } from 'react';
import { useApiResource } from '../../hooks/useApiResource';
import { useMonth } from '../../hooks/useMonth';
import { useToast } from '../../hooks/useToast';
import { errorMessage } from '../../services/api';
import { budgetsService } from '../../services/budgets.service';
import { monthLabel } from '../../lib/dates';
import { BudgetForm } from './BudgetForm';
import { BudgetProgressList } from './BudgetProgressList';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Surface } from '../ui/Surface';
import { PlusIcon } from '../ui/icons';
import type { BudgetItem, UpsertBudgetPayload } from '../../types/api';

type BudgetsSectionProps = {
  /**
   * `dashboard` esconde o bloco quando não há metas (mostra só o atalho);
   * `report` mantém o card sempre visível.
   */
  variant?: 'dashboard' | 'report';
};

/** Metas do mês: acompanhamento do consumo e gestão (criar/editar/remover). */
export function BudgetsSection({ variant = 'dashboard' }: BudgetsSectionProps) {
  const { month } = useMonth();
  const { show } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const budgets = useApiResource((signal) => budgetsService.list(month, signal), [month]);
  const suggestions = useApiResource((signal) => budgetsService.categories(signal), []);

  const items = budgets.data?.items ?? [];

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(item: BudgetItem) {
    setEditing(item);
    setFormOpen(true);
  }

  async function handleSubmit(payload: UpsertBudgetPayload) {
    setSubmitting(true);
    try {
      await budgetsService.upsert(payload);
      show(editing ? 'Meta atualizada.' : 'Meta definida.', 'success');
      setFormOpen(false);
      budgets.reload();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(item: BudgetItem) {
    setBusyId(item.id);
    try {
      await budgetsService.remove(item.id);
      show(`Meta de ${item.category} removida · lançamentos mantidos.`, 'success');
      budgets.reload();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setBusyId(null);
    }
  }

  const sheet = (
    <Sheet
      open={formOpen}
      title={editing ? 'Editar meta' : 'Nova meta'}
      subtitle={`${monthLabel(month)} · teto mensal por categoria`}
      onClose={() => setFormOpen(false)}
    >
      <BudgetForm
        key={editing?.id ?? 'new'}
        initial={editing}
        suggestions={suggestions.data ?? []}
        submitting={submitting}
        onSubmit={(payload) => void handleSubmit(payload)}
      />
    </Sheet>
  );

  // Na visão geral, sem metas cadastradas, fica só o atalho discreto.
  if (variant === 'dashboard' && items.length === 0) {
    return (
      <>
        <Button
          variant="quiet"
          size="sm"
          fullWidth
          onClick={openCreate}
          className="justify-start border border-dashed border-[#FFBE5A]/20 text-muted hover:border-[#FFB52E]/45 hover:text-[var(--text-primary)]"
        >
          <PlusIcon className="h-4 w-4" />
          Definir meta de gasto
        </Button>
        {sheet}
      </>
    );
  }

  return (
    <>
      <Surface className="p-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Metas do mês</h2>
            <p className="text-[11px] text-muted">
              {monthLabel(month)} · consumo de débito + cartão
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={openCreate}>
            <PlusIcon className="h-3.5 w-3.5" />
            {variant === 'report' ? 'Nova meta' : 'Nova'}
          </Button>
        </div>

        {budgets.loading && !budgets.data ? (
          <p className="py-6 text-center text-xs text-muted">Carregando metas…</p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">
            Nenhuma meta cadastrada. Defina um teto para acompanhar o consumo da categoria.
          </p>
        ) : (
          <BudgetProgressList
            items={items}
            busyId={busyId}
            onEdit={openEdit}
            onRemove={(item) => void handleRemove(item)}
          />
        )}

        {budgets.error ? (
          <p className="mt-2 text-[11px] text-coral-400">{budgets.error}</p>
        ) : null}
      </Surface>
      {sheet}
    </>
  );
}
