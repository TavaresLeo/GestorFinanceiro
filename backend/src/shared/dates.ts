/**
 * Utilitários de data/mês. Tudo em UTC e em texto ISO ('YYYY-MM-DD' / 'YYYY-MM'),
 * que é exatamente o formato gravado no SQLite — sem objetos Date trafegando.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function daysInMonth(year: number, month: number): number {
  // Dia 0 do mês seguinte = último dia do mês pedido.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidMonth(value: string): boolean {
  const match = MONTH_RE.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function isValidDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

export function parseMonth(value: string): { year: number; month: number } {
  const match = MONTH_RE.exec(value);
  if (!match || !match[1] || !match[2]) throw new RangeError(`Mês inválido: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]) };
}

export function formatMonth(year: number, month: number): string {
  // Normaliza meses fora de 1..12 (ex.: mês 13 => janeiro do ano seguinte).
  const normalizedYear = year + Math.floor((month - 1) / 12);
  const normalizedMonth = (((month - 1) % 12) + 12) % 12 + 1;
  return `${String(normalizedYear).padStart(4, '0')}-${String(normalizedMonth).padStart(2, '0')}`;
}

export function addMonths(month: string, delta: number): string {
  const { year, month: monthNumber } = parseMonth(month);
  return formatMonth(year, monthNumber + delta);
}

export function previousMonth(month: string): string {
  return addMonths(month, -1);
}

export function currentMonth(now: Date = new Date()): string {
  return formatMonth(now.getFullYear(), now.getMonth() + 1);
}

export function dayOf(isoDate: string): number {
  const match = DATE_RE.exec(isoDate);
  if (!match || !match[3]) throw new RangeError(`Data inválida: ${isoDate}`);
  return Number(match[3]);
}

export function monthOf(isoDate: string): string {
  const match = DATE_RE.exec(isoDate);
  if (!match || !match[1] || !match[2]) throw new RangeError(`Data inválida: ${isoDate}`);
  return `${match[1]}-${match[2]}`;
}

/** Monta 'YYYY-MM-DD' dentro do mês, limitando o dia ao último dia do mês. */
export function dateInMonth(month: string, day: number): string {
  const { year, month: monthNumber } = parseMonth(month);
  const safeDay = Math.min(Math.max(day, 1), daysInMonth(year, monthNumber));
  return `${month}-${String(safeDay).padStart(2, '0')}`;
}

/**
 * REGRA 2 — Virada de fechamento.
 * Se o dia da compra for MAIOR OU IGUAL ao dia de fechamento do cartão, a compra
 * entra na fatura do mês seguinte; caso contrário, na fatura do mês atual.
 * O chamador (service) pode sobrescrever com firstBillingMonth explícito.
 */
export function resolveFirstBillingMonth(purchasedOn: string, closingDay: number): string {
  const purchaseMonth = monthOf(purchasedOn);
  return dayOf(purchasedOn) >= closingDay ? addMonths(purchaseMonth, 1) : purchaseMonth;
}

/**
 * Vencimento de uma parcela: se o dia de vencimento é posterior ao fechamento,
 * ele cai no mesmo mês da fatura; senão, no mês seguinte.
 */
export function resolveDueDate(billingMonth: string, dueDay: number, closingDay: number): string {
  const targetMonth = dueDay > closingDay ? billingMonth : addMonths(billingMonth, 1);
  return dateInMonth(targetMonth, dueDay);
}
