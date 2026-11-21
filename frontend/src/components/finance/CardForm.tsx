import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';
import type { CardPayload } from '../../services/cards.service';

const COLOR_OPTIONS = [
  '#820AD1',
  '#EC7000',
  '#EC0000',
  '#FF7A00',
  '#111827',
  '#E5357C',
  '#00A8FF',
  '#4ADE80',
];

type CardFormProps = {
  onSubmit: (payload: CardPayload) => void;
  submitting: boolean;
};

/** Cadastro de cartão: identificação por nome, bandeira e cor. */
export function CardForm({ onSubmit, submitting }: CardFormProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [color, setColor] = useState(COLOR_OPTIONS[0] ?? '#4ADE80');
  const [closingDay, setClosingDay] = useState(5);
  const [dueDay, setDueDay] = useState(12);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!name.trim()) {
      setError('Informe o nome do cartão.');
      return;
    }
    if (closingDay < 1 || closingDay > 31 || dueDay < 1 || dueDay > 31) {
      setError('Fechamento e vencimento devem ser dias entre 1 e 31.');
      return;
    }

    setError(null);
    onSubmit({ name: name.trim(), brand: brand.trim() || null, color, closingDay, dueDay });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="field-label" htmlFor="card-name">
          Nome / bandeira
        </label>
        <input
          id="card-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Nubank, Itaú, Santander"
          maxLength={60}
          autoFocus
        />
      </div>

      <div>
        <label className="field-label" htmlFor="card-brand">
          Bandeira (opcional)
        </label>
        <input
          id="card-brand"
          className="input"
          value={brand}
          onChange={(event) => setBrand(event.target.value)}
          placeholder="Visa, Mastercard, Elo…"
          maxLength={30}
        />
      </div>

      <div>
        <span className="field-label">Cor de identificação</span>
        <div className="flex flex-wrap gap-2">
          {COLOR_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setColor(option)}
              aria-label={`Cor ${option}`}
              aria-pressed={color === option}
              className={cn(
                'h-9 w-9 rounded-full border-2 transition',
                color === option ? 'border-white/80 scale-105' : 'border-transparent',
              )}
              style={{ backgroundColor: option }}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="card-closing">
            Dia de fechamento
          </label>
          <input
            id="card-closing"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="input tabular text-center"
            value={closingDay}
            onChange={(event) => setClosingDay(Number.parseInt(event.target.value, 10) || 1)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="card-due">
            Dia de vencimento
          </label>
          <input
            id="card-due"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="input tabular text-center"
            value={dueDay}
            onChange={(event) => setDueDay(Number.parseInt(event.target.value, 10) || 1)}
          />
        </div>
      </div>

      {error ? <p className="text-xs text-coral-400">{error}</p> : null}

      <Button type="submit" fullWidth disabled={submitting}>
        {submitting ? 'Salvando…' : 'Salvar cartão'}
      </Button>
    </form>
  );
}
