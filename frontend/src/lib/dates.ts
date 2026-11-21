/** Datas e meses em texto ISO, sempre no fuso local do aparelho. */

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_NAMES_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 'YYYY-MM' do mês atual (local, não UTC — evita pular de mês à noite). */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/** 'YYYY-MM-DD' de hoje no fuso do aparelho. */
export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addMonths(month: string, delta: number): string {
  const [yearPart, monthPart] = month.split('-');
  const year = Number(yearPart);
  const monthNumber = Number(monthPart);

  const normalizedYear = year + Math.floor((monthNumber - 1 + delta) / 12);
  const normalizedMonth = ((((monthNumber - 1 + delta) % 12) + 12) % 12) + 1;

  return `${normalizedYear}-${pad(normalizedMonth)}`;
}

/** '2026-11' => "Novembro 2026" */
export function monthLabel(month: string): string {
  const [yearPart, monthPart] = month.split('-');
  const index = Number(monthPart) - 1;
  const name = MONTH_NAMES[index] ?? month;
  return `${name} ${yearPart}`;
}

/** '2026-11' => "nov/26" (usado em parcelas) */
export function monthLabelShort(month: string): string {
  const [yearPart, monthPart] = month.split('-');
  const index = Number(monthPart) - 1;
  return `${MONTH_NAMES_SHORT[index] ?? month}/${(yearPart ?? '').slice(2)}`;
}

/** '2026-11-05' => "05/11" */
export function formatDateBR(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  if (!month || !day) return isoDate;
  return `${day}/${month}`;
}

/** '2026-11-05' => "05 nov" */
export function formatDateBRShort(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  const index = Number(month) - 1;
  if (!month || !day) return isoDate;
  return `${day} ${MONTH_NAMES_SHORT[index] ?? month}`;
}
