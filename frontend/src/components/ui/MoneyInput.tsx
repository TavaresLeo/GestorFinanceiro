import type { InputHTMLAttributes } from 'react';
import { formatBRL, parseCurrencyInput } from '../../lib/money';
import { cn } from '../../lib/cn';

type MoneyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  /** Valor em centavos. */
  value: number;
  onChange: (cents: number) => void;
};

/**
 * Input monetário com máscara R$ 0,00: cada dígito entra como centavo.
 * `inputMode="decimal"` abre o teclado numérico no celular.
 */
export function MoneyInput({ value, onChange, className, ...props }: MoneyInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={formatBRL(value)}
      onChange={(event) => onChange(parseCurrencyInput(event.target.value))}
      className={cn('input tabular text-right text-lg font-medium', className)}
    />
  );
}
