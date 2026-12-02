import { useState } from 'react';
import type { FormEvent } from 'react';
import { MoneyInput } from '../ui/MoneyInput';
import { Button } from '../ui/Button';
import { todayISO } from '../../lib/dates';
import { cn } from '../../lib/cn';
import type { CreateTransactionPayload } from '../../services/transactions.service';
import type { TransactionStatus, TransactionType } from '../../types/api';

const CATEGORY_SUGGESTIONS = [
  'Salário',
  'Freela',
  'Rendimentos',
  'Faculdade',
  'Moradia',
  'Luz',
  'Água',
  'Internet',
  'Mercado',
  'Transporte',
  'Saúde',
  'Lazer',
  'Outros',
];

type TransactionFormProps = {
  onSubmit: (payload: CreateTransactionPayload) => void;
  submitting: boolean;
};

/** Formulário rápido de entrada/saída: valor mascarado e data já preenchida. */
export function TransactionForm({ onSubmit, submitting }: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [description, setDescription] = useState('');
  const [amountCents, setAmountCents] = useState(0);
  const [occurredOn, setOccurredOn] = useState(todayISO());
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [isFixed, setIsFixed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!description.trim()) {
      setError('Informe a descrição.');
      return;
    }
    if (amountCents <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }

    setError(null);
    onSubmit({
      type,
      description: description.trim(),
      amountCents,
      occurredOn,
      category: category.trim() || null,
      status,
      isFixed: type === 'expense' ? isFixed : false,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-full border border-[#FFBE5A]/20 bg-white/[0.02] p-1">
        {(
          [
            { value: 'income', label: 'Entrada' },
            { value: 'expense', label: 'Saída' },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setType(option.value)}
            className={cn(
              'rounded-full py-2.5 text-sm font-semibold tracking-tight transition',
              type === option.value
                ? option.value === 'income'
                  ? 'bg-[#2D2014]/75 text-[var(--text-primary)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]'
                  : 'bg-coral-500/15 text-[#F47791] shadow-[inset_0_0_0_1px_rgba(251,113,133,0.2)]'
                : 'text-muted hover:text-[var(--text-primary)]',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div>
        <label className="field-label" htmlFor="tx-description">
          Descrição
        </label>
        <input
          id="tx-description"
          className="input"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Salário, faculdade, mercado"
          maxLength={120}
          autoFocus
        />
      </div>

      <div>
        <label className="field-label" htmlFor="tx-amount">
          Valor
        </label>
        <MoneyInput id="tx-amount" value={amountCents} onChange={setAmountCents} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="tx-date">
            Data
          </label>
          <input
            id="tx-date"
            type="date"
            className="input"
            value={occurredOn}
            onChange={(event) => setOccurredOn(event.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="tx-category">
            Categoria
          </label>
          <input
            id="tx-category"
            className="input"
            list="category-suggestions"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Opcional"
            maxLength={40}
          />
          <datalist id="category-suggestions">
            {CATEGORY_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        </div>
      </div>

      <div>
        <span className="field-label">Situação</span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: 'paid', label: 'Pago' },
              { value: 'pending', label: 'Pendente' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setStatus(option.value)}
              className={cn(
                'rounded-xl border py-2.5 text-sm font-semibold tracking-tight transition',
                status === option.value
                  ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]'
                  : 'border-[#FFBE5A]/20 bg-white/[0.02] text-muted hover:text-[var(--text-primary)]',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {type === 'expense' ? (
        <label className="flex items-center gap-3 rounded-xl border border-[#FFBE5A]/20 bg-white/[0.02] px-3.5 py-3 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={isFixed}
            onChange={(event) => setIsFixed(event.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
          <span>
            Despesa fixa
            <span className="block text-[11px] text-muted">
              Aparece na importação do próximo mês
            </span>
          </span>
        </label>
      ) : null}

      {error ? <p className="text-xs text-coral-400">{error}</p> : null}

      <Button type="submit" fullWidth disabled={submitting}>
        {submitting ? 'Salvando…' : 'Salvar lançamento'}
      </Button>
    </form>
  );
}
