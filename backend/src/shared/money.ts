/**
 * Dinheiro é sempre inteiro em centavos. Nenhum float participa das contas.
 */

/**
 * REGRA 1 — Distribuição de centavos em parcelas (regra do resto).
 *
 * Divide `totalCents` por `parts` com divisão inteira e joga TODO o resto na
 * primeira parcela. Ex.: 10000 / 3 => [3334, 3333, 3333] (soma = 10000).
 * A soma do array é sempre exatamente igual ao total.
 */
export function splitCents(totalCents: number, parts: number): number[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new RangeError('totalCents deve ser um inteiro positivo.');
  }
  if (!Number.isInteger(parts) || parts < 1) {
    throw new RangeError('parts deve ser um inteiro maior ou igual a 1.');
  }

  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;

  return Array.from({ length: parts }, (_, index) => (index === 0 ? base + remainder : base));
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** 123456 => "1234,56" (formato numérico pt-BR, usado no CSV). */
export function centsToDecimalString(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const reais = Math.floor(absolute / 100);
  const centavos = absolute % 100;
  return `${sign}${reais},${String(centavos).padStart(2, '0')}`;
}
