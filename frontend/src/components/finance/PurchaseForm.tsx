import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../ui/Button';
import { MoneyInput } from '../ui/MoneyInput';
import { todayISO } from '../../lib/dates';
import type { PurchasePayload } from '../../services/cards.service';
import { cn } from '../../lib/cn';

type PurchaseFormProps = {
  cardName: string;
  closingDay: number;
  onSubmit: (payload: PurchasePayload) => void;
  submitting: boolean;
};

const CATEGORY_SUGGESTIONS = ['Mercado', 'Restaurante', 'Transporte', 'Assinaturas', 'Compras', 'Viagem', 'Saúde'];

/** Compra no cartão: parcelas, data e override opcional do mês da 1ª fatura. */
export function PurchaseForm({ cardName, closingDay, onSubmit, submitting }: PurchaseFormProps) {
  const [description, setDescription] = useState('');
  const [amountCents, setAmountCents] = useState(0);
  const [purchasedOn, setPurchasedOn] = useState(todayISO());
  const [installments, setInstallments] = useState(1);
  const [category, setCategory] = useState('');
  const [overrideMonth, setOverrideMonth] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!description.trim()) {
      setError('Informe a descrição da compra.');
      return;
    }
    if (amountCents <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }

    setError(null);
    onSubmit({
      description: description.trim(),
      totalCents: amountCents,
      purchasedOn,
      installments,
      category: category.trim() || null,
      firstBillingMonth: overrideMonth || null,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="rounded-xl border border-[#FFBE5A]/20 bg-white/[0.02] px-3.5 py-2.5 text-xs text-muted">
        Cartão <span className="font-semibold text-[var(--text-primary)]">{cardName}</span> · fecha dia {closingDay}
      </p>

      <div>
        <label className="field-label" htmlFor="purchase-description">
          Descrição
        </label>
        <input
          id="purchase-description"
          className="input"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Notebook, mercado, streaming"
          maxLength={120}
          autoFocus
        />
      </div>

      <div>
        <label className="field-label" htmlFor="purchase-amount">
          Valor total
        </label>
        <MoneyInput id="purchase-amount" value={amountCents} onChange={setAmountCents} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="purchase-date">
            Data da compra
          </label>
          <input
            id="purchase-date"
            type="date"
            className="input"
            value={purchasedOn}
            onChange={(event) => setPurchasedOn(event.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="purchase-category">
            Categoria
          </label>
          <input
            id="purchase-category"
            className="input"
            list="purchase-category-suggestions"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Opcional"
            maxLength={40}
          />
          <datalist id="purchase-category-suggestions">
            {CATEGORY_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        </div>
      </div>

      <div>
        <span className="field-label">Parcelas</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInstallments((value) => Math.max(1, value - 1))}
            aria-label="Menos parcelas"
            className="h-11 w-11 rounded-xl border border-[#FFBE5A]/20 bg-white/[0.03] text-lg text-[var(--text-primary)] transition hover:bg-[#3A2919]/80 active:scale-95"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={48}
            value={installments}
            onChange={(event) => {
              const parsed = Number.parseInt(event.target.value, 10);
              setInstallments(Number.isNaN(parsed) ? 1 : Math.min(48, Math.max(1, parsed)));
            }}
            className="input tabular text-center"
            aria-label="Número de parcelas"
          />
          <button
            type="button"
            onClick={() => setInstallments((value) => Math.min(48, value + 1))}
            aria-label="Mais parcelas"
            className="h-11 w-11 rounded-xl border border-[#FFBE5A]/20 bg-white/[0.03] text-lg text-[var(--text-primary)] transition hover:bg-[#3A2919]/80 active:scale-95"
          >
            +
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-muted">
          {installments === 1
            ? 'À vista (1 parcela)'
            : `Dividido em ${installments} parcelas. O resto de centavos vai para a 1ª.`}
        </p>
      </div>

      <div>
        <label className="field-label" htmlFor="purchase-first-month">
          Mês da 1ª fatura
        </label>
        <input
          id="purchase-first-month"
          type="month"
          className={cn('input', !overrideMonth && 'text-muted')}
          value={overrideMonth}
          onChange={(event) => setOverrideMonth(event.target.value)}
        />
        <p className="mt-1.5 text-[11px] text-muted">
          Deixe vazio para usar a virada de fechamento automática (dia {closingDay}).
        </p>
      </div>

      {error ? <p className="text-xs text-coral-400">{error}</p> : null}

      <Button type="submit" fullWidth disabled={submitting}>
        {submitting ? 'Lançando…' : 'Lançar compra'}
      </Button>
    </form>
  );
}
