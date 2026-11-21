/** Formatação e máscara monetária em centavos (sem float). */

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
});

/** 123456 => "R$ 1.234,56" */
export function formatBRL(cents: number): string {
  return brlFormatter.format(cents / 100);
}

/** Versão compacta para cards de resumo: 123456 => "1.234,56" */
export function formatAmount(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/**
 * Máscara de digitação: considera apenas os dígitos e os interpreta como
 * centavos, como o teclado numérico de um app bancário.
 * "R$ 1.234,5" (digitando) => 12345
 */
export function parseCurrencyInput(raw: string): number {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits ? Number.parseInt(digits, 10) : 0;
}

/** Valor inicial da máscara quando o campo está vazio. */
export function currencyInputValue(cents: number | null | undefined): string {
  return formatBRL(cents ?? 0);
}
