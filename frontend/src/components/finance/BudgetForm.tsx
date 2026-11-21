import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../ui/Button';
import { MoneyInput } from '../ui/MoneyInput';
import type { UpsertBudgetPayload } from '../../types/api';

type BudgetFormProps = {
  /** Meta em edição; `null`/ausente cria uma nova. */
  initial?: { category: string; limitCents: number } | null;
  suggestions: string[];
  submitting: boolean;
  onSubmit: (payload: UpsertBudgetPayload) => void;
};

/** Meta de gasto: categoria (com sugestões do histórico) + teto mensal. */
export function BudgetForm({ initial, suggestions, submitting, onSubmit }: BudgetFormProps) {
  const listId = useId();
  const [category, setCategory] = useState(initial?.category ?? '');
  const [limitCents, setLimitCents] = useState(initial?.limitCents ?? 0);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const trimmed = category.trim();
    if (!trimmed) {
      setError('Informe a categoria da meta.');
      return;
    }
    if (limitCents <= 0) {
      setError('Informe um teto maior que zero.');
      return;
    }

    setError(null);
    onSubmit({ category: trimmed, limitCents });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="field-label" htmlFor="budget-category">
          Categoria
        </label>
        <input
          id="budget-category"
          className="input"
          list={listId}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          placeholder="Ex.: Alimentação, Transporte"
          maxLength={40}
          autoComplete="off"
          autoFocus
        />
        <datalist id={listId}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
        <p className="mt-1.5 text-[11px] text-muted">
          Sugestões vêm das categorias já usadas nos seus lançamentos e compras.
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="budget-limit">
          Teto mensal
        </label>
        <MoneyInput id="budget-limit" value={limitCents} onChange={setLimitCents} />
        <p className="mt-1.5 text-[11px] text-muted">
          O mesmo teto vale para todos os meses; o consumo é recalculado mês a mês.
        </p>
      </div>

      {error ? <p className="text-xs text-coral-400">{error}</p> : null}

      <Button type="submit" fullWidth disabled={submitting}>
        {submitting ? 'Salvando…' : initial ? 'Salvar meta' : 'Definir meta'}
      </Button>
    </form>
  );
}
